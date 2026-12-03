from fastapi.testclient import TestClient
from backend.main import app
from backend.store import put, get

client = TestClient(app)


def project():
    p = dict(id="workflow", name="Fixture", source="unused", created=1,
             meta=dict(duration=60,width=640,height=360,audio=[dict(index=1,channels=1)]),
             preview="preview.mp4", segments=[], suggestions=[], exports=[])
    put("projects", p)
    return p


def test_direct_edit_is_idempotent_and_does_not_run_inference():
    p = project()
    first = client.post("/api/projects/workflow/ready-clip", json={})
    second = client.post("/api/projects/workflow/ready-clip", json={})
    assert first.status_code == 200 and first.json() == second.json()
    saved = get("projects", p["id"])
    assert len(saved["suggestions"]) == 1
    assert saved["suggestions"][0]["end"] == 60
    assert saved["segments"] == []


def test_quick_mode_requires_explicit_track_and_never_authorizes_download():
    project()
    assert client.post("/api/projects/workflow/quick-start", json={}).status_code == 400
    result = client.post("/api/projects/workflow/quick-start", json={"speech_track":1,"target":30})
    assert result.status_code == 200
    config = result.json()["config"]
    assert config["allow_download"] is False
    assert config["next_analyze"]["target"] == 30
    assert config["next_analyze"]["scope_end"] == 60


def test_quick_mode_reuses_transcript_and_keeps_reviewed_cuts():
    p = project()
    p["segments"] = [dict(id=0,start=0,end=3,text="Uma fala")]
    p["suggestions"] = [dict(id="kept",status="approved",title="Manual")]
    put("projects", p)
    result = client.post("/api/projects/workflow/quick-start", json={})
    assert result.status_code == 200 and result.json()["kind"] == "analyze"
    assert get("projects", p["id"])["suggestions"] == p["suggestions"]
