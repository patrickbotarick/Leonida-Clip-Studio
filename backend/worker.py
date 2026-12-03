"""One short-lived process per heavy job: releases ASR memory before Ollama."""

import json
import hashlib
import sys
import traceback

from . import analysis, editing, exporting, media, transcription, youtube, rendering
from .store import DATA, atomic_json, get, make_job, progress, project_dir, put


def execute(job_id):
    job = get("jobs", job_id)
    project = get("projects", job["project_id"])
    config, kind = job["config"], job["kind"]
    if kind == "youtube-info":
        project["youtube_info"] = youtube.info(config["url"], config["quality"], job_id)
        project.update(
            name=project["youtube_info"]["title"], status="awaiting_download"
        )
    elif kind == "youtube-download":
        project["source"] = str(youtube.download(project, config, job_id))
        project["source_kind"] = "youtube"
        project["original_name"] = __import__("pathlib").Path(project["source"]).name
        project["meta"] = media.probe(project["source"])
        project["source_sha256"] = youtube.digest(project["source"])
        project["status"] = "ready"
        track = (
            project["meta"]["audio"][0]["index"] if project["meta"]["audio"] else None
        )
        project.update(
            preview_track=track,
            audio_settings=dict(speech_track=track, output_track=track, aux_tracks=[]),
        )
        project["preview"] = media.preview(project, track, job_id)
        continuation = config.get("continuation")
        if continuation and track is not None:
            t = continuation["transcribe"]
            duration = project["meta"]["duration"]
            t.update(speech_track=track, scope_start=0, scope_end=duration)
            a = continuation["analyze"]
            a.update(scope_start=0, scope_end=duration, aux_tracks=[track])
            t["next_analyze"] = a
            make_job(project["id"], "transcribe", t)
    elif kind == "restore-source":
        from .store import identifier
        from pathlib import Path

        stage_id = identifier()
        from .library import safe

        staging = project_dir(project["id"]) / "source-recovery" / stage_id
        if not safe(staging, project_dir(project["id"])):
            raise ValueError("Pasta de recuperação fora da área gerenciada")
        staged = dict(project, youtube_complete=None)
        source = youtube.download(
            staged, config, job_id, directory=staging, persist=False
        )
        meta = media.probe(source)
        old = project.get("meta", {})
        compatible = (
            abs(meta["duration"] - old.get("duration", 0)) < 0.1
            and all(
                meta.get(k) == old.get(k) for k in ("width", "height", "video_index")
            )
            and [(a["index"], a["channels"]) for a in meta["audio"]]
            == [(a["index"], a["channels"]) for a in old.get("audio", [])]
        )
        if not compatible:
            raise ValueError(
                "Fonte reimportada incompatível em duração, dimensões ou faixas. Edições preservadas; fonte não substituída."
            )
        destination = project_dir(project["id"]) / (
            "original-restored-" + stage_id + Path(source).suffix
        )
        Path(source).replace(destination)
        project.update(
            source=str(destination),
            original_name=project.get("original_name") or Path(source).name,
            source_sha256=youtube.digest(destination),
            youtube_complete={**staged["youtube_complete"], "name": destination.name},
        )
        project["preview"] = media.preview(
            project, project.get("preview_track"), job_id
        )
    elif kind == "inspect":
        progress(job_id, "Inspecionando")
        project["meta"] = media.probe(project["source"])
        project["source_sha256"] = youtube.digest(project["source"])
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
    elif kind == 'filmstrip':
        cut=next(c for c in project['suggestions'] if c['id']==config['cut_id'])
        frames=[]
        for i in range(10):
            at=config['start']+(config['end']-config['start'])*i/10
            name=f"filmstrip-{cut['id']}-{i}.jpg"
            media.ffmpeg(['-ss',at,'-i',project['source'],'-frames:v','1','-vf','scale=160:-2',project_dir(project['id'])/name],job_id)
            frames.append(dict(at=at,file=name))
        cut['filmstrip']=frames
    elif kind == 'waveform':
        import wave
        import numpy as np
        path=media.audio(project,config['track'],0,project['meta']['duration'],job_id)
        with wave.open(str(path),'rb') as wav:
            count=wav.getnframes();bins=min(1200,max(1,count));peaks=[]
            for i in range(bins):
                a,b=count*i//bins,count*(i+1)//bins
                wav.setpos(a)
                samples=np.frombuffer(wav.readframes(b-a),dtype='<i2')
                peaks.append(round(float(np.max(np.abs(samples.astype(np.int32))))/32768,5) if samples.size else 0)
        project['waveform']=dict(track=config['track'],duration=project['meta']['duration'],peaks=peaks)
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
        # Existing clip-specific edits/captions are independent of this transcript.
        if config.get("next_analyze"):
            make_job(project["id"], "analyze", config["next_analyze"])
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
                analysis_pool=cached.get("pool", cached["suggestions"]),
                analysis_diagnostic=cached.get("diagnostic"),
                suggestions=editing.merge_suggestions(project, cached["suggestions"]),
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
        project["analysis_pool"] = pool
        project["analysis_diagnostic"] = None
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
                    project["analysis_diagnostic"] = dict(
                        kind="success",
                        message=f"Avaliação contextual concluída: {len(reviewed)} recomendação(ões).",
                        detail="",
                        model=config["ollama_model"],
                    )
                else:
                    project["analysis_note"] = (
                        "Sem fala disponível para avaliação contextual; mantendo candidatos básicos por sinais de áudio."
                    )
            except InterruptedError:
                raise
            except Exception as exc:
                project["analysis_diagnostic"] = {
                    **analysis.context_failure(exc),
                    "model": config.get("ollama_model"),
                }
                project["analysis_note"] = (
                    project["analysis_diagnostic"]["message"]
                    + " Exibindo seleção por sinais de fala/áudio."
                )
        if not suggestions:
            project["analysis_note"] += (
                " Conteúdo insuficiente para cortes válidos com estes parâmetros; nenhum intervalo foi preenchido artificialmente."
            )
        project["suggestions"] = editing.merge_suggestions(project, suggestions)
        project["analysis_config"] = config
        # Do not cache a temporary Ollama failure as a successful contextual run.
        if not config.get("ollama_model") or "concluída" in project["analysis_note"]:
            atomic_json(
                cache_path,
                dict(
                    suggestions=suggestions,
                    note=project["analysis_note"],
                    pool=pool,
                    diagnostic=project.get("analysis_diagnostic"),
                ),
            )
    elif kind == "titles":
        from .revision import generate_titles

        generate_titles(project, config, job_id)
    elif kind == "contextual":
        pool = project.get("analysis_pool") or project.get("suggestions", [])
        fields = (
            "id",
            "start",
            "end",
            "title",
            "score",
            "segment_ids",
            "excerpt",
            "method",
            "rationale",
            "criteria",
        )
        pool = [{k: c[k] for k in fields if k in c} for c in pool]
        spoken = [c for c in pool if c.get("segment_ids")]
        if not spoken:
            raise ValueError(
                "Sem candidatos existentes com evidência de fala. Gere candidatos antes de avaliar o contexto."
            )
        try:
            reviewed = analysis.contextualize(
                spoken, project.get("segments", []), config, job_id
            )
            project["suggestions"] = editing.merge_suggestions(
                project,
                analysis.deduplicate(
                    reviewed + [c for c in pool if not c.get("segment_ids")],
                    config["count"],
                ),
            )
            project["analysis_diagnostic"] = dict(
                kind="success",
                message=f"Avaliação contextual concluída: {len(reviewed)} recomendação(ões).",
                detail="",
                model=config["ollama_model"],
            )
        except InterruptedError:
            raise
        except Exception as exc:
            project["analysis_diagnostic"] = {
                **analysis.context_failure(exc),
                "model": config["ollama_model"],
            }
        project["analysis_config"] = config
        project["analysis_note"] = (
            project["analysis_diagnostic"]["message"]
            + " Transcrição e cortes revisados preservados."
        )
    elif kind == "validate-export":
        result = exporting.validate_legacy(project, config["export_id"], job_id)
        job = get("jobs", job_id)
        job.update(
            status="done"
            if result["outcome"] == "success"
            else "partial"
            if result["cuts"]
            else "error",
            stage="Exportação antiga validada"
            if result["outcome"] == "success"
            else "Falha ao validar exportação antiga",
            progress=100 if result["outcome"] == "success" else None,
            error="; ".join(e["error"] for e in result["errors"]) or None,
        )
        put("jobs", job)
        return
    elif kind == "export":
        result = exporting.export(project, config, job_id)
        project.setdefault("exports", []).append(result)
        put("projects", project)
        job = get("jobs", job_id)
        outcome = result["outcome"]
        job.update(
            status="done"
            if outcome == "success"
            else "partial"
            if outcome == "partial"
            else "error",
            stage="Pronto para baixar"
            if outcome == "success"
            else "Alguns cortes exportados"
            if outcome == "partial"
            else "Nenhum corte exportado",
            progress=100 if outcome == "success" else None,
            error="; ".join(e["error"] for e in result["errors"])[:1800] or None,
        )
        put("jobs", job)
        return
    elif kind == "clip-preview":
        cut = next(c for c in project["suggestions"] if c["id"] == config["cut_id"])
        edit = editing.document(project, cut)
        offset = config.get("offset", 0)
        name = (
            f"clip-preview-v06-{cut['id']}-{edit['version']}-{round(offset * 1000)}.mp4"
        )
        path = project_dir(project["id"]) / name
        temp = path.with_suffix(".partial.mp4")
        meta = rendering.render(
            project, cut, edit, temp, job_id, short=True, burn=True, offset=offset
        )
        from . import assembly
        remaining = (assembly.duration(edit,cut) - assembly.source_to_output(
            assembly.spans(edit,cut),cut['start']+offset)) if edit.get('assembly') else cut['end']-cut['start']-offset
        media.validate_render(
            temp,
            min(5, remaining),
            (1080, 1920),
            bool(meta["audio"]),
            job_id,
        )
        temp.replace(path)
        cut.update(
            render_preview=name,
            render_preview_version=edit["version"],
            render_engine_version=9,
            render_preview_offset=offset,
        )
    elif kind == "clip-thumbnails":
        for c in project["suggestions"]:
            if c["id"] not in config["ids"]:
                continue
            name = f"thumb-{c['id']}-{round(c['start'] * 1000)}.jpg"
            target = project_dir(project["id"]) / name
            progress(job_id, "Preparando miniaturas sob demanda")
            if not target.exists():
                media.ffmpeg(
                    [
                        "-ss",
                        c["start"],
                        "-i",
                        project["source"],
                        "-frames:v",
                        "1",
                        "-vf",
                        "scale=480:-2",
                        target,
                    ],
                    job_id,
                )
            c["thumbnail"] = name
    elif kind == "poster":
        pass
    elif kind == "benchmark":
        reports = []
        for device in ("cpu", "cuda"):
            transcription.transcribe(
                project,
                {**config, "device": device, "benchmark": True, "precision": "float32"},
                job_id,
            )
            reports.append(dict(project["transcription_runtime"]))
        project["benchmark"] = reports
    else:
        raise ValueError("Tarefa desconhecida")
    if (
        kind in ("inspect", "youtube-download", "poster")
        and project.get("meta")
        and project.get("source")
        and not project.get("thumbnail")
    ):
        poster = project_dir(project["id"]) / "poster.jpg"
        media.ffmpeg(
            [
                "-ss",
                min(2, project["meta"]["duration"] / 2),
                "-i",
                project["source"],
                "-frames:v",
                "1",
                "-vf",
                "scale=480:-2",
                poster,
            ],
            job_id,
        )
        project["thumbnail"] = poster.name
    progress(job_id, "Salvando resultados")
    if kind in ('waveform','filmstrip'):
        from .store import merge_derived
        merge_derived(project,kind)
    else:
        put("projects", project)
    job = get("jobs", job_id)
    if kind == "contextual" and project["analysis_diagnostic"]["kind"] != "success":
        job.update(
            status="error",
            stage="Avaliação contextual não concluída",
            error=project["analysis_diagnostic"]["message"],
            progress=None,
        )
        put("jobs", job)
        return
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
        (logs / f"{key}.log").write_text(traceback.format_exc(), encoding="utf-8")
        sys.exit(1)
