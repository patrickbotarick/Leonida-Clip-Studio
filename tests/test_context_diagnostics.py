import httpx
import pytest
from backend import analysis, worker
from backend.store import get, put
from backend.main import app
from fastapi.testclient import TestClient


@pytest.mark.parametrize(
    "error,kind",
    [
        (httpx.ConnectError("offline"), "unavailable"),
        (httpx.ReadTimeout("slow"), "timeout"),
        (analysis.ContextFailure("model_missing", "Ausente"), "model_missing"),
        (ValueError("bad json"), "invalid_response"),
        (
            analysis.ContextFailure("validation_rejected", "Rejeitada", "IDs"),
            "validation_rejected",
        ),
    ],
)
def test_diagnostic_distinguishes_failure(error, kind):
    result = analysis.context_failure(error)
    assert result["kind"] == kind and result["message"]


def test_context_retry_reuses_candidates_and_never_transcribes(monkeypatch):
    config = dict(
        ollama_model="local-test",
        ollama_address="http://127.0.0.1:11434",
        count=3,
        scope_start=0,
        scope_end=60,
        minimum=2,
        maximum=60,
    )
    old = dict(
        id="keep",
        start=1,
        end=8,
        title="Revisado",
        status="approved",
        segment_ids=[1],
        score=50,
        method="signals",
        edit={"protected": True},
    )
    p = dict(
        id="contextretry",
        name="Teste",
        meta={"duration": 60},
        suggestions=[old],
        segments=[dict(id=1, start=1, end=8, text="Evidência original")],
        analysis_config=config,
        exports=[],
    )
    put("projects", p)
    called = []

    def unavailable(pool, segments, conf, job_id):
        called.append(pool)
        assert "edit" not in pool[0]
        raise httpx.ConnectError("offline")

    monkeypatch.setattr(analysis, "contextualize", unavailable)
    monkeypatch.setattr(
        worker.transcription,
        "transcribe",
        lambda *args: pytest.fail("Não pode retranscrever"),
    )
    r = TestClient(app).post(
        "/api/projects/contextretry/contextual", json={"model": "local-test"}
    )
    assert r.status_code == 200
    worker.execute(r.json()["id"])
    result = get("projects", p["id"])
    assert (
        called
        and result["segments"] == p["segments"]
        and result["suggestions"] == p["suggestions"]
    )
    assert result["analysis_diagnostic"]["kind"] == "unavailable"
    assert get("jobs", r.json()["id"])["status"] == "error"


def test_context_retry_rejects_no_evidence():
    put(
        "projects",
        dict(
            id="noevidence",
            segments=[dict(id=1, text="x")],
            suggestions=[],
            analysis_config={"ollama_model": "local"},
        ),
    )
    assert (
        TestClient(app).post("/api/projects/noevidence/contextual", json={}).status_code
        == 400
    )
