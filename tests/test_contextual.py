"""Simulated provider failures: these tests do not claim real LLM quality."""

import pytest

from backend import analysis
from backend.jobs import Supervisor
from backend.store import put, make_job, get
from backend.worker import execute


def test_ollama_unavailable_still_produces_honest_basic_candidates(monkeypatch):
    project = dict(
        id="offline",
        created=1,
        name="controlado",
        source="unused",
        meta=dict(duration=90, audio=[]),
        segments=[
            dict(id=i, start=i * 10, end=i * 10 + 9, text="Fala controlada.", words=[])
            for i in range(9)
        ],
        suggestions=[],
    )
    put("projects", project)
    config = dict(
        scope_start=0,
        scope_end=90,
        minimum=30,
        target=45,
        maximum=60,
        count=2,
        aux_tracks=[],
        profile="Geral",
        instruction="Teste",
        ollama_address="http://127.0.0.1:11434",
        ollama_model="offline",
    )

    def offline(address):
        raise ConnectionError("Provider de teste indisponivel")

    monkeypatch.setattr(analysis, "available_models", offline)
    job = make_job("offline", "analyze", config)
    execute(job["id"])
    result = get("projects", "offline")
    assert result["suggestions"]
    assert all(c["method"] == "signals" for c in result["suggestions"])
    assert "indisponível" in result["analysis_note"]


def test_cannot_start_two_workers_for_same_database():
    first, second = Supervisor(), Supervisor()
    first.start()
    try:
        with pytest.raises(RuntimeError, match="serviço ativo"):
            second.start()
    finally:
        first.close()


def test_context_does_not_discard_audio_event_without_speech(monkeypatch):
    from backend import media, transcription

    put(
        "projects",
        dict(
            id="silent",
            created=1,
            name="sem fala",
            source="unused",
            meta=dict(duration=90, audio=[dict(index=1)]),
            segments=[],
            suggestions=[],
        ),
    )
    monkeypatch.setattr(media, "audio", lambda *args: "unused.wav")
    monkeypatch.setattr(
        transcription,
        "energy",
        lambda *args: [dict(time=t, rms=0.8 if t == 30 else 0.001) for t in range(90)],
    )

    def forbidden(*args, **kwargs):
        raise AssertionError("Não enviar áudio sem transcrição ao modelo de texto")

    monkeypatch.setattr(analysis, "contextualize", forbidden)
    config = dict(
        scope_start=0,
        scope_end=90,
        minimum=10,
        target=20,
        maximum=30,
        count=2,
        aux_tracks=[1],
        profile="Gameplay",
        instruction="Teste",
        ollama_address="http://127.0.0.1:11434",
        ollama_model="local",
    )
    job = make_job("silent", "analyze", config)
    execute(job["id"])
    result = get("projects", "silent")
    assert result["suggestions"] and result["suggestions"][0]["method"] == "signals"
    assert "Sem fala" in result["analysis_note"]
