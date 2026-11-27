"""Opt-in real local model checks, separate from deterministic pytest tests.

Downloads tiny (~75 MB) into data/models when absent. Never downloads Ollama.
"""

import json
import time

from fastapi.testclient import TestClient

from backend import analysis, media
from backend.main import app
from backend.store import DATA


def wait(client, key, limit=600):
    deadline = time.monotonic() + limit
    stage = None
    while time.monotonic() < deadline:
        job = next(j for j in client.get("/api/jobs").json() if j["id"] == key)
        if stage != job["stage"]:
            print(job["stage"], flush=True)
            stage = job["stage"]
        if job["status"] not in ("queued", "running"):
            if job["status"] != "done":
                raise RuntimeError(job)
            return job
        time.sleep(1)
    raise TimeoutError(
        "Modelo excedeu limite de validacao; cancele/reprocesse na interface."
    )


def main():
    fixture = DATA / "fixtures" / "fala-portugues.wav"
    if not fixture.is_file():
        raise SystemExit(
            "Execute scripts/speech-fixture.ps1 no Windows PowerShell antes deste teste."
        )
    source = DATA / "fixtures" / "Teste sintetico PT-BR.mp4"
    media.ffmpeg(
        [
            "-f",
            "lavfi",
            "-i",
            "testsrc2=size=640x360:rate=25",
            "-i",
            fixture,
            "-map",
            "0:v",
            "-map",
            "1:a",
            "-shortest",
            "-c:v",
            "libx264",
            "-preset",
            "ultrafast",
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            source,
        ]
    )
    report = {
        "fixture": "Fala SAPI sintetica pt-BR e testsrc2, sem gameplay real",
        "asr_model": "tiny",
        "asr_device": "cpu/int8",
    }
    with TestClient(app) as client:
        with source.open("rb") as handle:
            imported = client.post(
                "/api/import?filename=Teste%20sintetico%20PT-BR.mp4", content=handle
            ).json()
        key = imported["project_id"]
        report["project_id"] = key
        wait(client, imported["job"]["id"])
        project = client.get("/api/projects/" + key).json()
        started = time.monotonic()
        job = client.post(
            f"/api/projects/{key}/transcribe",
            json=dict(
                speech_track=1,
                model="tiny",
                device="cpu",
                allow_download=True,
                scope_start=3,
                scope_end=min(35, project["meta"]["duration"]),
            ),
        ).json()
        wait(client, job["id"])
        project = client.get("/api/projects/" + key).json()
        report["asr_seconds_with_download_if_needed"] = round(
            time.monotonic() - started, 2
        )
        report["segments"] = len(project["segments"])
        report["words"] = sum(len(s["words"]) for s in project["segments"])
        assert report["segments"] > 0 and report["words"] > 0, (
            "Modelo real nao produziu palavras"
        )
        assert all(
            s["start"] >= 3 and all(w["start"] >= 3 for w in s["words"])
            for s in project["segments"]
        ), "Offset original incorreto"
        report["recognized_text"] = " ".join(s["text"] for s in project["segments"])
        # One actual cached rerun must preserve timing and avoid another download.
        job = client.post(
            f"/api/projects/{key}/transcribe",
            json=dict(
                speech_track=1,
                model="tiny",
                device="cpu",
                allow_download=False,
                scope_start=3,
                scope_end=min(35, project["meta"]["duration"]),
            ),
        ).json()
        wait(client, job["id"])
        assert (
            client.get("/api/projects/" + key).json()["transcription_note"] == "cache"
        )
        config = dict(
            profile="Gameplay",
            minimum=5,
            target=12,
            maximum=20,
            count=2,
            instruction="Priorize sustos e desfechos.",
            scope_start=3,
            scope_end=min(35, project["meta"]["duration"]),
            aux_tracks=[1],
            ollama_address="http://127.0.0.1:11434",
            ollama_model="",
        )
        job = client.post(f"/api/projects/{key}/analyze", json=config).json()
        wait(client, job["id"])
        project = client.get("/api/projects/" + key).json()
        report["signals_suggestions"] = len(project["suggestions"])
        assert project["suggestions"], "Nenhum candidato de sinais na fala sintetica"
    controlled = [
        dict(id=i, start=i * 8.0, end=(i + 1) * 8.0 - 0.3, text=text, words=[])
        for i, text in enumerate(
            [
                "Eu achei que essa partida estava perdida. So tinha uma chance de escapar.",
                "O adversario veio correndo pelo corredor e eu fiquei escondido atras da parede.",
                "Esperei ele passar, fechei a porta e sai pela janela no ultimo segundo.",
                "Meu coracao disparou. Eu nunca tinha conseguido escapar dessa forma!",
                "O melhor foi ouvir meu amigo dizendo que eu ja estava eliminado.",
                "Agora ele esta rindo porque percebeu que eu sobrevivi. Que susto engraçado!",
                "Na proxima partida vou tentar essa estrategia outra vez.",
                "A partida terminou e voltamos ao menu para configurar o controle.",
            ]
        )
    ]
    config = dict(
        profile="Gameplay",
        minimum=20,
        target=45,
        maximum=64,
        count=2,
        instruction="Priorize a fuga e a reacao engracada, evite menu.",
        scope_start=0,
        scope_end=64,
        ollama_address="http://127.0.0.1:11434",
        ollama_model="llama3.2:latest",
    )
    pool = [
        dict(
            id="controlled",
            start=0,
            end=64,
            title="Fuga e reacao",
            rationale="Candidato de teste controlado",
            excerpt=" ".join(s["text"] for s in controlled),
            segment_ids=list(range(8)),
            method="signals",
            score=1,
            status="pending",
        )
    ]
    started = time.monotonic()
    print("Avaliando transcricao controlada com llama3.2 real (CPU)...", flush=True)
    audit = []
    reviews = analysis.contextualize(pool, controlled, config, audit=audit)
    report["context_audit"] = audit
    report["ollama_seconds"] = round(time.monotonic() - started, 2)
    report["ollama_model"] = config["ollama_model"]
    report["controlled_reviews"] = reviews
    report["context_validated"] = bool(reviews)
    target = DATA / "validation"
    target.mkdir(exist_ok=True)
    (target / "models.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(json.dumps(report, ensure_ascii=False, indent=2), flush=True)
    if not reviews:
        raise SystemExit(
            "Modelo respondeu mas nenhum intervalo passou nos validadores; registrar limitacao."
        )


if __name__ == "__main__":
    main()
