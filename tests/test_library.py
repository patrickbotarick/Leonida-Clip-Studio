import json
import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend import library, media
from backend.main import app
from backend.store import DATA, get, make_job, project_dir, put, recover, identifier

client = TestClient(app)


def project(key=None):
    key = key or identifier()
    root = project_dir(key)
    source = root / "original.mp4"
    source.write_bytes(b"managed source")
    p = dict(
        id=key,
        name="Descartável",
        source=str(source),
        created=1234,
        status="ready",
        meta=dict(duration=4, width=160, height=90),
        suggestions=[dict(id="cut", title="Corte", start=1, end=3)],
        assets=[],
        exports=[],
    )
    put("projects", p)
    return p


def test_information_migration_and_lifecycle_survive_reload():
    p = project()
    url = f"/api/projects/{p['id']}"
    r = client.patch(
        url + "/info",
        json=dict(name="Outro título", description="Observação", tags=["Ação", "Ação"]),
    )
    assert r.status_code == 200
    fresh = get("projects", p["id"])
    assert fresh["name"] == "Outro título" and fresh["tags"] == ["Ação"]
    assert fresh["source"] == p["source"] and fresh["suggestions"] == p["suggestions"]
    assert fresh["created"] == 1234 and fresh["editorial"] == "pending"
    for action, expected in [("archive", "archived"), ("trash", "trash")]:
        assert (
            client.post(url + "/lifecycle", json=dict(action=action)).json()[
                "organization"
            ]
            == expected
        )
    recover()
    assert get("projects", p["id"])["organization"] == "trash"
    assert (
        client.post(url + "/lifecycle", json=dict(action="restore")).json()[
            "organization"
        ]
        == "archived"
    )
    assert (
        client.post(url + "/lifecycle", json=dict(action="restore")).json()[
            "organization"
        ]
        == "active"
    )
    assert Path(p["source"]).is_file()
    assert (
        client.patch(url + "/info", json=dict(editorial="completed")).json()[
            "editorial"
        ]
        == "completed"
    )
    assert (
        client.patch(url + "/info", json=dict(editorial="in_review")).json()[
            "editorial"
        ]
        == "in_review"
    )


def test_processing_interruption_error_and_no_fabricated_dates():
    p = project()
    q = dict(id="legacy", name="Legado", status="uploading")
    put("projects", q)
    recover()
    rows = client.get("/api/projects").json()
    legacy = next(p for p in rows if p["id"] == "legacy")
    assert legacy["processing"] == "interrupted" and legacy["created"] is None
    j = make_job(p["id"], "inspect", {})
    assert (
        next(
            p for p in client.get("/api/projects").json() if p["id"] == j["project_id"]
        )["processing"]
        == "importing"
    )
    j.update(status="error", error="Consulta falhou")
    put("jobs", j)
    listed = next(
        p for p in client.get("/api/projects").json() if p["id"] == j["project_id"]
    )
    assert listed["processing"] == "failed" and listed["editorial"] == "pending"


def test_delete_preserves_external_and_shared_and_requires_trash(tmp_path):
    p = project()
    root = project_dir(p["id"])
    external = tmp_path / "external.mp4"
    external.write_bytes(b"never remove")
    shared = root / "shared.mp4"
    shared.write_bytes(b"shared")
    put("projects", dict(id="other", name="Outro", source=str(shared)))
    other_storage = client.get("/api/projects/other/storage").json()
    assert other_storage["categories"]["original"] == 6
    assert (
        other_storage["shared_bytes"] == 6 and other_storage["reclaimable_bytes"] == 0
    )
    p["external_backup"] = str(external)
    put("projects", p)
    url = f"/api/projects/{p['id']}"
    assert (
        client.post(
            url + "/delete-permanently", json=dict(confirmed=True, name=p["name"])
        ).status_code
        == 409
    )
    client.post(url + "/lifecycle", json=dict(action="trash"))
    estimate = client.get(url + "/storage").json()
    assert estimate["shared_bytes"] == 6 and estimate["reclaimable_bytes"] == 14
    result = client.post(
        url + "/delete-permanently", json=dict(confirmed=True, name=p["name"])
    ).json()
    assert result["deleted"] and result["released_bytes"] == 14
    assert external.read_bytes() == b"never remove" and shared.read_bytes() == b"shared"
    assert client.get(url).status_code == 404


def test_jobs_block_delete_cache_and_lifecycle():
    p = project()
    url = f"/api/projects/{p['id']}"
    client.post(url + "/lifecycle", json=dict(action="trash"))
    j = dict(
        id="active", project_id=p["id"], status="running", kind="export", created=1
    )
    put("jobs", j)
    assert (
        client.post(
            url + "/delete-permanently", json=dict(confirmed=True, name=p["name"])
        ).status_code
        == 409
    )
    assert client.post(url + "/clean-cache", json={}).status_code == 409
    assert (
        client.post(url + "/lifecycle", json=dict(action="restore")).status_code == 409
    )
    j["status"] = "cancelled"
    put("jobs", j)
    with pytest.raises(ValueError, match="lixeira"):
        make_job(p["id"], "inspect", {})


def test_partial_delete_can_retry(monkeypatch):
    p = project()
    url = f"/api/projects/{p['id']}"
    client.post(url + "/lifecycle", json=dict(action="trash"))
    original_unlink = Path.unlink

    def fail(path, *a, **k):
        if path.name == "original.mp4":
            raise PermissionError("Arquivo em uso")
        return original_unlink(path, *a, **k)

    with monkeypatch.context() as m:
        m.setattr(Path, "unlink", fail)
        r = client.post(
            url + "/delete-permanently", json=dict(confirmed=True, name=p["name"])
        ).json()
    assert (
        not r["deleted"]
        and not r["released_bytes"]
        and get("projects", p["id"])["deletion_error"]
    )
    assert client.post(
        url + "/delete-permanently", json=dict(confirmed=True, name=p["name"])
    ).json()["deleted"]


def test_cleanup_only_regenerable_files():
    p = project()
    root = project_dir(p["id"])
    for name in [
        "preview-1.mp4",
        "clip-preview-test.mp4",
        "asset-abc.mp4",
        "transcript-cache.json",
        "edit.json",
    ]:
        (root / name).write_bytes(b"keep or cache")
    p.update(
        preview="preview-1.mp4",
        assets=[dict(id="abc", file="asset-abc.mp4", kind="video")],
    )
    put("projects", p)
    r = client.post(f"/api/projects/{p['id']}/clean-cache", json={}).json()
    assert r["removed"] == 2 and not r["errors"]
    assert (
        Path(p["source"]).exists()
        and (root / "edit.json").exists()
        and (root / "asset-abc.mp4").exists()
    )
    assert "preview" not in get("projects", p["id"])


def test_download_original_bytes_range_and_real_decode(tmp_path):
    p = project()
    source = Path(p["source"])
    media.ffmpeg(
        [
            "-f",
            "lavfi",
            "-i",
            "testsrc2=size=160x90:rate=10:duration=1",
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            source,
        ]
    )
    response = client.get(f"/api/projects/{p['id']}/original")
    assert response.status_code == 200 and response.content == source.read_bytes()
    assert "attachment" in response.headers["content-disposition"]
    assert (
        client.get(
            f"/api/projects/{p['id']}/original", headers={"Range": "bytes=0-99"}
        ).content
        == source.read_bytes()[:100]
    )
    delivered = tmp_path / "download.mp4"
    delivered.write_bytes(response.content)
    assert media.probe(delivered)["width"] == 160
    media.ffmpeg(["-xerror", "-i", delivered, "-f", "null", "-"])
    source.unlink()
    assert client.get(f"/api/projects/{p['id']}/original").status_code == 404


def test_path_guard_rejects_escape_and_junction(tmp_path):
    assert not library.safe(tmp_path / "outside", DATA)
    p = project()
    root = project_dir(p["id"])
    link = root / "escape"
    try:
        if os.name == "nt":
            import subprocess

            subprocess.run(
                ["cmd.exe", "/c", "mklink", "/J", str(link), str(tmp_path)],
                check=True,
                capture_output=True,
            )
        else:
            link.symlink_to(tmp_path, target_is_directory=True)
    except OSError:
        pytest.skip("Link creation unavailable")
    assert not library.safe(link / "file.mp4", root)
    external = tmp_path / "file.mp4"
    external.write_bytes(b"protected")
    url = f"/api/projects/{p['id']}"
    client.post(url + "/lifecycle", json=dict(action="trash"))
    assert client.post(
        url + "/delete-permanently", json=dict(confirmed=True, name=p["name"])
    ).json()["deleted"]
    assert external.read_bytes() == b"protected"


def test_many_projects_summary_counts_and_unique_names():
    for i in range(45):
        put(
            "projects",
            dict(
                id=f"p{i}",
                name="Mesmo nome",
                created=i,
                status="ready",
                suggestions=[dict(id="a")],
                exports=[dict(cuts=[dict(id="a")])],
            ),
        )
    values = client.get("/api/projects").json()
    assert len(values) == 45 and len({p["id"] for p in values}) == 45
    assert all(p["cut_count"] == 1 and p["export_count"] == 1 for p in values)


@pytest.mark.parametrize("compatible", [True, False])
def test_source_recovery_preserves_edits_and_does_not_create_second_project(
    monkeypatch, compatible
):
    from backend import worker, youtube
    from backend.store import all_rows

    p = project()
    source = Path(p["source"])
    media.ffmpeg(
        [
            "-f",
            "lavfi",
            "-i",
            "color=c=blue:s=160x90:r=10:d=1",
            "-c:v",
            "libx264",
            source,
        ]
    )
    p.update(
        meta=media.probe(source),
        source_kind="youtube",
        youtube_info=dict(
            url="https://www.youtube.com/watch?v=jNQXAC9IVRw", quality="1080"
        ),
        original_name="nome-publicado.mp4",
    )
    if not compatible:
        p["meta"]["duration"] = 12
    original_bytes = source.read_bytes()
    source.unlink()
    put("projects", p)

    def download(staged, config, job_id, *, directory, persist):
        assert not persist and directory.is_relative_to(project_dir(p["id"]))
        directory.mkdir(parents=True)
        path = directory / "youtube-1080.mp4"
        path.write_bytes(original_bytes)
        staged["youtube_complete"] = dict(
            name=path.name,
            size=len(original_bytes),
            sha256=youtube.digest(path),
            quality="1080",
        )
        return path

    monkeypatch.setattr(youtube, "download", download)
    monkeypatch.setattr(media, "preview", lambda *args: "preview-1.mp4")
    response = client.post(
        f"/api/projects/{p['id']}/restore-source", json={"confirmed": True}
    )
    assert response.status_code == 200
    job = response.json()
    if compatible:
        worker.execute(job["id"])
        after = get("projects", p["id"])
        assert Path(after["source"]).read_bytes() == original_bytes
        assert after["original_name"] == "nome-publicado.mp4"
    else:
        with pytest.raises(ValueError, match="incompatível"):
            worker.execute(job["id"])
        after = get("projects", p["id"])
        assert after["source"] == p["source"]
    assert after["suggestions"] == p["suggestions"]
    assert len(all_rows("projects")) == 1
