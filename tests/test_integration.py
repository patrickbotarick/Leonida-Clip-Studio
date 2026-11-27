import json
import subprocess
import time

import numpy as np
import pytest
from fastapi.testclient import TestClient

from backend import media
from backend.main import app
from backend.store import project_dir, put
from scripts.fixture import generate


def wait(client, job_id):
    deadline = time.time() + 120
    while time.time() < deadline:
        job = next(j for j in client.get("/api/jobs").json() if j["id"] == job_id)
        if job["status"] not in ("queued", "running"):
            assert job["status"] == "done", job
            return job
        time.sleep(0.2)
    pytest.fail("Worker excedeu 120 s")


def decode(path, args):
    return subprocess.check_output(
        [media.binary("ffmpeg"), "-v", "error", "-i", str(path), *args]
    )


def test_import_review_export_duration_sync_and_single_audio(tmp_path):
    fixture = generate(tmp_path / "marcadores.mkv")
    with TestClient(app) as client:
        with fixture.open("rb") as handle:
            result = client.post(
                "/api/import?filename=marcadores.mkv", content=handle
            ).json()
        key = result["project_id"]
        wait(client, result["job"]["id"])
        p = client.get("/api/projects/" + key).json()
        assert len(p["meta"]["audio"]) == 2
        assert (
            client.get(
                f"/api/projects/{key}/files/{p['preview']}",
                headers={"Range": "bytes=0-99"},
            ).status_code
            == 206
        )
        p["segments"] = [dict(id=0, start=5, end=5.4, text="Pulso e clarão", words=[])]
        # Controlled interval tests editing/encoding, never editorial intelligence.
        p["suggestions"] = [
            dict(
                id="test",
                start=3,
                end=9,
                title="=Teste",
                status="pending",
                method="engineering-test",
                score=0,
                rationale="Sinal conhecido",
                criteria="Teste de engenharia",
                excerpt="Pulso",
            )
        ]
        put("projects", p)
        assert (
            client.post(
                f"/api/projects/{key}/export",
                json=dict(ids=["test"], mode="horizontal", output_track=2),
            ).status_code
            == 400
        )
        result = client.patch(
            f"/api/projects/{key}/suggestions/test",
            json=dict(title="=Teste", start=3, end=9, status="approved"),
        )
        assert result.status_code == 200
        assert (
            client.patch(
                f"/api/projects/{key}/settings",
                json=dict(speech_track=1, output_track=2, aux_tracks=[1]),
            ).status_code
            == 200
        )
        result = client.post(
            f"/api/projects/{key}/export",
            json=dict(ids=["test"], mode="horizontal", output_track=2),
        ).json()
        wait(client, result["id"])
        folder = project_dir(key) / "exports" / result["id"]
        output = folder / "corte-01.mp4"
        meta = media.probe(output)
        assert abs(meta["duration"] - 6) < 0.12
        assert len(meta["audio"]) == 1
        frames = (
            np.frombuffer(
                decode(
                    output,
                    ["-vf", "scale=1:1", "-pix_fmt", "rgb24", "-f", "rawvideo", "-"],
                ),
                np.uint8,
            )
            .reshape(-1, 3)
            .mean(axis=1)
        )
        visual = np.where(frames > 200)[0][0] / 30
        pcm = np.frombuffer(
            decode(output, ["-vn", "-ac", "1", "-ar", "48000", "-f", "f32le", "-"]),
            np.float32,
        )
        audible = np.where(np.abs(pcm) > 0.06)[0][0] / 48000
        assert abs(visual - 2) < 0.06
        assert abs(audible - visual) < 0.06
        window = pcm[int(2.1 * 48000) : int(2.3 * 48000)]
        frequency = np.argmax(np.abs(np.fft.rfft(window))) * 48000 / len(window)
        assert abs(frequency - 880) < 10, "Faixa errada ou mix duplicado"
        assert 0.18 < np.max(np.abs(window)) < 0.4
        assert "00:00:02,000 --> 00:00:02,400" in (folder / "corte-01.srt").read_text(
            "utf-8"
        )
        assert "'=Teste" in (folder / "intervalos.csv").read_text("utf-8-sig")
        assert (
            json.loads((folder / "projeto.json").read_text("utf-8"))["output_track"]
            == 2
        )
        for mode in ("vertical-fit", "vertical-crop"):
            result = client.post(
                f"/api/projects/{key}/export",
                json=dict(
                    ids=["test"],
                    mode=mode,
                    output_track=None,
                    crop_x=0.2,
                    burn_subtitles=mode == "vertical-fit",
                ),
            ).json()
            wait(client, result["id"])
            meta = media.probe(
                project_dir(key) / "exports" / result["id"] / "corte-01.mp4"
            )
            assert (meta["width"], meta["height"]) == (1080, 1920)
            assert meta["audio"] == []
            assert abs(meta["duration"] - 6) < 0.12
        assert (
            client.patch(
                f"/api/projects/{key}/suggestions/test",
                json=dict(title="x", start=8, end=7, status="approved"),
            ).status_code
            == 400
        )
        assert (
            client.post("/api/import?filename=bad.exe", content=b"no").status_code
            == 400
        )
        assert (
            client.post(
                "/api/import?filename=bad.mp4",
                content=b"no",
                headers={"Origin": "https://untrusted.example"},
            ).status_code
            == 403
        )
        assert (
            client.get("/api/health", headers={"Host": "untrusted.example"}).status_code
            == 403
        )
    # Restart the service; project and completed exports remain in SQLite.
    with TestClient(app) as client:
        restored = client.get("/api/projects/" + key).json()
        assert restored["suggestions"][0]["status"] == "approved"
        assert len(restored["exports"]) == 3
        assert restored["audio_settings"]["output_track"] == 2


def test_cancel_and_resume_import_job(tmp_path):
    fixture = generate(tmp_path / "cancel.mkv")
    with TestClient(app) as client:
        with fixture.open("rb") as handle:
            imported = client.post(
                "/api/import?filename=cancel.mkv", content=handle
            ).json()
        job = imported["job"]["id"]
        client.post("/api/jobs/" + job + "/cancel", json={})
        deadline = time.time() + 10
        while time.time() < deadline:
            current = next(j for j in client.get("/api/jobs").json() if j["id"] == job)
            if current["status"] == "cancelled":
                break
            time.sleep(0.1)
        assert current["status"] == "cancelled"
        resumed = client.post("/api/jobs/" + job + "/resume", json={}).json()
        wait(client, resumed["id"])
        assert client.get("/api/projects/" + imported["project_id"]).json()["preview"]
