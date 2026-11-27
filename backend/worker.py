"""One short-lived process per heavy job: releases ASR memory before Ollama."""

import json
import hashlib
import sys

from . import analysis, exporting, media, transcription
from .store import DATA, atomic_json, get, progress, project_dir, put


def execute(job_id):
    job = get("jobs", job_id)
    project = get("projects", job["project_id"])
    config, kind = job["config"], job["kind"]
    if kind == "inspect":
        progress(job_id, "Inspecionando")
        project["meta"] = media.probe(project["source"])
        project["status"] = "ready"
        # No role is inferred from the first track. It is only the initial preview.
        track = (
            project["meta"]["audio"][0]["index"] if project["meta"]["audio"] else None
        )
        project["preview_track"] = track
        project.setdefault(
            "audio_settings", dict(speech_track=None, output_track=track, aux_tracks=[])
        )
        put("projects", project)
        project["preview"] = media.preview(project, track, job_id)
    elif kind == "preview":
        project["preview"] = media.preview(project, config.get("track"), job_id)
        project["preview_track"] = config.get("track")
    elif kind == "sample":
        start = config.get("start", 0)
        path = media.audio(
            project,
            config["track"],
            start,
            min(start + 20, project["meta"]["duration"]),
            job_id,
        )
        project["sample"] = path.name
        project["sample_track"] = config["track"]
    elif kind == "transcribe":
        project["segments"], project["transcription_note"] = transcription.transcribe(
            project, config, job_id
        )
        project["transcription_config"] = config
        project["suggestions"] = []
    elif kind == "analyze":
        progress(job_id, "Gerando candidatos")
        cache_key = hashlib.sha256(
            json.dumps(
                dict(version=1, config=config, segments=project.get("segments", [])),
                sort_keys=True,
            ).encode()
        ).hexdigest()[:20]
        cache_path = project_dir(project["id"]) / f"analysis-{cache_key}.json"
        if cache_path.exists():
            cached = json.loads(cache_path.read_text(encoding="utf-8"))
            project.update(
                suggestions=cached["suggestions"],
                analysis_note=cached["note"] + " Resultado reutilizado do cache.",
                analysis_config=config,
            )
            put("projects", project)
            job = get("jobs", job_id)
            job.update(status="done", stage="Pronto para revisão (cache)", progress=100)
            put("jobs", job)
            return
        levels = []
        for track in dict.fromkeys(config["aux_tracks"]):
            wav = media.audio(
                project, track, config["scope_start"], config["scope_end"], job_id
            )
            levels.extend(transcription.energy(wav, config["scope_start"]))
        # Keep the maximum signal per second across explicitly selected auxiliaries.
        merged = {}
        for point in levels:
            merged[point["time"]] = max(merged.get(point["time"], 0), point["rms"])
        levels = [dict(time=t, rms=r) for t, r in sorted(merged.items())]
        segments = [
            s
            for s in project.get("segments", [])
            if s["start"] >= config["scope_start"] and s["end"] <= config["scope_end"]
        ]
        pool = analysis.candidates(segments, levels, config)
        project["analysis_note"] = (
            "Seleção básica por sinais de fala/áudio. Avaliação contextual desativada ou indisponível."
        )
        suggestions = analysis.deduplicate(pool, config["count"])
        if config.get("ollama_model") and pool:
            try:
                spoken = [c for c in pool if c["segment_ids"]]
                audio_only = [c for c in pool if not c["segment_ids"]]
                if spoken:
                    reviewed = analysis.contextualize(spoken, segments, config, job_id)
                    suggestions = analysis.deduplicate(
                        reviewed + audio_only, config["count"]
                    )
                    project["analysis_note"] = (
                        "Avaliação contextual local concluída. Respostas sem evidência ou limites válidos foram rejeitadas. Trechos sem fala, quando presentes, permanecem identificados como seleção por áudio."
                    )
                else:
                    project["analysis_note"] = (
                        "Sem fala disponível para avaliação contextual; mantendo candidatos básicos por sinais de áudio."
                    )
            except InterruptedError:
                raise
            except Exception:
                project["analysis_note"] = (
                    "Ollama indisponível ou resposta inválida; exibindo seleção básica por sinais de fala/áudio."
                )
        if not suggestions:
            project["analysis_note"] += (
                " Conteúdo insuficiente para cortes válidos com estes parâmetros; nenhum intervalo foi preenchido artificialmente."
            )
        project["suggestions"] = suggestions
        project["analysis_config"] = config
        # Do not cache a temporary Ollama failure as a successful contextual run.
        if not config.get("ollama_model") or "concluída" in project["analysis_note"]:
            atomic_json(
                cache_path, dict(suggestions=suggestions, note=project["analysis_note"])
            )
    elif kind == "export":
        result = exporting.export(project, config, job_id)
        project.setdefault("exports", []).append(result)
    else:
        raise ValueError("Tarefa desconhecida")
    progress(job_id, "Salvando resultados")
    put("projects", project)
    job = get("jobs", job_id)
    job.update(
        status="done",
        stage="Pronto para revisão" if kind == "analyze" else "Concluída",
        progress=100,
    )
    put("jobs", job)


if __name__ == "__main__":
    key = sys.argv[1]
    try:
        execute(key)
    except Exception as exc:
        job = get("jobs", key)
        job.update(
            status="cancelled" if isinstance(exc, InterruptedError) else "error",
            stage="Cancelada" if isinstance(exc, InterruptedError) else "Falha",
            error=str(exc)[:1800],
            progress=None,
        )
        put("jobs", job)
        logs = DATA / "logs"
        logs.mkdir(exist_ok=True)
        # Never record transcripts, request payloads or environment variables.
        (logs / f"{key}.log").write_text(
            type(exc).__name__ + ": " + str(exc)[:2000], encoding="utf-8"
        )
        sys.exit(1)
