import json
import shutil
from pathlib import Path
import numpy as np
import pytest
from fastapi.testclient import TestClient
from backend import assets, editing, media, rendering, worker
from backend.main import app
from backend.store import DATA, get, make_job, project_dir, put


@pytest.mark.parametrize(
    "bad", ["N/A", "", "NaN", "nan", "inf", "-inf", "Infinity", "nonsense"]
)
def test_progress_unmeasurable_then_number(bad):
    parser = media.ProgressParser()
    parser.feed(f"out_time_us={bad}\n".encode())
    assert parser.seconds is None
    parser.feed(b"out_time_")
    assert parser.seconds is None
    parser.feed(b"us=2500000\nprogress=continue\n")
    assert parser.seconds == 2.5


@pytest.mark.parametrize("duration", ["N/A", "", "NaN", "inf", None])
def test_probe_uses_stream_duration_not_invalid_container(
    tmp_path, monkeypatch, duration
):
    path = tmp_path / "media.mp4"
    path.touch()
    raw = {
        "format": {"duration": duration},
        "streams": [
            {
                "codec_type": "video",
                "index": 0,
                "width": 320,
                "height": 180,
                "duration": "2.5",
                "avg_frame_rate": "NaN/0",
                "r_frame_rate": "60/1",
            }
        ],
    }
    monkeypatch.setattr(media, "run", lambda *a, **kw: json.dumps(raw).encode())
    meta = media.probe(path)
    assert meta["duration"] == 2.5 and meta["fps"] == 60
    raw["streams"][0]["duration"] = "N/A"
    raw["streams"][0]["avg_frame_rate"] = "1/0"
    raw["streams"][0]["r_frame_rate"] = "inf"
    with pytest.raises(ValueError, match="Duração indeterminável"):
        media.probe(path)
    raw["streams"][0].update(duration_ts=240, time_base="1/60")
    assert media.probe(path)["duration"] == 4 and media.probe(path)["fps"] is None


def project(tmp_path):
    source = tmp_path / "source.mkv"
    media.ffmpeg(
        [
            "-f",
            "lavfi",
            "-i",
            "color=red:s=320x180:r=30:d=5",
            "-f",
            "lavfi",
            "-i",
            "sine=frequency=440:sample_rate=48000:duration=5",
            "-c:v",
            "libx264",
            "-c:a",
            "pcm_s16le",
            source,
        ]
    )
    p = dict(
        id="composition03",
        name="Synthetic 0.3",
        source=str(source),
        meta=media.probe(source),
        segments=[],
        suggestions=[],
        exports=[],
        audio_settings={"output_track": 1},
        assets=[],
    )
    return p


def cut():
    return dict(
        id="one",
        title="Sintético",
        start=1,
        end=4,
        status="approved",
        method="test",
        rationale="Fixture identificável",
    )


def pcm(path):
    return np.frombuffer(
        media.run(
            [
                media.binary("ffmpeg"),
                "-v",
                "error",
                "-i",
                str(path),
                "-vn",
                "-ac",
                "1",
                "-ar",
                "48000",
                "-f",
                "f32le",
                "-",
            ]
        ),
        np.float32,
    )


def rgb(path, at, width=54):
    height = round(width * 1920 / 1080)
    raw = media.run(
        [
            media.binary("ffmpeg"),
            "-v",
            "error",
            "-ss",
            str(at),
            "-i",
            str(path),
            "-frames:v",
            "1",
            "-vf",
            f"scale={width}:{height}",
            "-pix_fmt",
            "rgb24",
            "-f",
            "rawvideo",
            "-",
        ]
    )
    return np.frombuffer(raw, np.uint8).reshape(height, width, 3)


def test_real_task_export_validation_download_and_partial_denied(tmp_path, monkeypatch):
    p = project(tmp_path)
    c = cut()
    p["suggestions"] = [c]
    put("projects", p)
    config = dict(ids=["one"], output_track=1, mode="vertical-fit", burn_subtitles=True)
    j = make_job(p["id"], "export", config)
    # Inject malformed telemetry into the real incremental reader, while FFmpeg really runs.
    feed = media.ProgressParser.feed

    def noisy(self, data):
        if not hasattr(self, "injected"):
            self.injected = True
            feed(self, b"out_time_us=N/A\nout_time_us=\nout_time_us=NaN\nout_time_")
            feed(self, b"us=1000\n")
        feed(self, data)

    monkeypatch.setattr(media.ProgressParser, "feed", noisy)
    worker.execute(j["id"])
    assert get("jobs", j["id"])["stage"] == "Pronto para baixar"
    e = get("projects", p["id"])["exports"][-1]
    assert e["outcome"] == "success" and e["cuts"][0]["bytes"] > 256
    client = TestClient(app)
    base = f"/api/projects/{p['id']}/exports/{j['id']}/"
    response = client.get(base + "corte-01.mp4", headers={"Range": "bytes=0-1023"})
    assert response.status_code == 206 and len(response.content) == 1024
    assert (
        response.headers["content-type"] == "video/mp4"
        and "attachment" in response.headers["content-disposition"]
    )
    assert (
        "inline"
        in client.get(
            base + "corte-01.mp4?download=false", headers={"Range": "bytes=0-20"}
        ).headers["content-disposition"]
    )
    assert client.get(base + "corte-01.partial.mp4").status_code == 404
    downloaded = tmp_path / "downloaded.mp4"
    downloaded.write_bytes(client.get(base + "corte-01.mp4").content)
    media.validate_render(downloaded, 3, (1080, 1920), True)
    # v0.1 stored only filenames in SQLite; validate its manifest without rewriting media.
    saved = get("projects", p["id"])
    saved["exports"] = [dict(job_id=j["id"], files=e["files"])]
    put("projects", saved)
    assert client.get(base + "corte-01.mp4").status_code == 404
    validation = client.post(f"/api/projects/{p['id']}/exports/{j['id']}/validate")
    assert validation.status_code == 200
    worker.execute(validation.json()["id"])
    assert get("jobs", validation.json()["id"])["status"] == "done"
    assert client.get(base + "corte-01.mp4").content == downloaded.read_bytes()
    Path(e["cuts"][0]["path"]).unlink()
    assert "removido" in client.get(base + "corte-01.mp4").json()["detail"]


def test_failed_batch_is_error_and_retry_only_failed(tmp_path):
    p = project(tmp_path)
    c = cut()
    c["edit"] = editing.Edit(layout=editing.Layout(kind="webcam-top")).model_dump()
    p["suggestions"] = [c]
    put("projects", p)
    j = make_job(
        p["id"],
        "export",
        dict(ids=["one"], output_track=1, mode="vertical-fit", burn_subtitles=True),
    )
    worker.execute(j["id"])
    assert get("jobs", j["id"])["status"] == "error"
    e = get("projects", p["id"])["exports"][-1]
    assert (
        e["outcome"] == "failed"
        and not e["cuts"]
        and not any(f.endswith(".mp4") for f in e["files"])
    )
    r = TestClient(app).post(f"/api/projects/{p['id']}/exports/{j['id']}/retry")
    assert r.status_code == 200 and r.json()["config"]["ids"] == ["one"]


def test_real_volume_music_fades_and_additional_layer(tmp_path):
    p = project(tmp_path)
    c = cut()
    doc = editing.document(p, c)
    baseline = tmp_path / "base.mp4"
    rendering.render(p, c, doc, baseline)
    base = pcm(baseline)
    doc["source_audio"]["volume"] = 0
    muted = tmp_path / "muted.mp4"
    rendering.render(p, c, doc, muted)
    assert np.max(np.abs(pcm(muted))) < 0.0001
    doc["source_audio"]["volume"] = 1
    music = project_dir(p["id"]) / ("asset-" + "a" * 32 + ".wav")
    media.ffmpeg(
        ["-f", "lavfi", "-i", "sine=frequency=880:sample_rate=48000:duration=3", music]
    )
    extra = project_dir(p["id"]) / ("asset-" + "b" * 32 + ".mp4")
    media.ffmpeg(
        [
            "-f",
            "lavfi",
            "-i",
            "color=green:s=320x180:r=30:d=3,drawbox=color=blue:t=fill:enable='gte(t,1)'",
            "-f",
            "lavfi",
            "-i",
            "sine=frequency=1320:sample_rate=48000:duration=3",
            "-c:v",
            "libx264",
            "-c:a",
            "aac",
            extra,
        ]
    )
    p["assets"] = [
        dict(id="a" * 32, kind="music", file=music.name, meta=media.probe(music, True)),
        dict(id="b" * 32, kind="video", file=extra.name, meta=media.probe(extra)),
    ]
    doc["music"] = editing.Music(
        asset_id="a" * 32,
        clip_start=0.5,
        duration=1.5,
        volume=1,
        fade_in=0.4,
        fade_out=0.4,
    ).model_dump()
    doc["extra_video"] = editing.ExtraVideo(
        asset_id="b" * 32,
        source_start=1,
        clip_start=0.5,
        duration=1.5,
        x=0,
        y=0,
        w=1,
        h=1,
    ).model_dump()
    doc["captions"] = [
        editing.Block(id="text", text="LEGENDA VISÍVEL", start=1.5, end=3).model_dump()
    ]
    doc["title_layer"].update(enabled=True, text="TÍTULO", start=1.5, end=3)
    output = tmp_path / "mixed.mp4"
    rendering.render(p, c, doc, output)
    media.validate_render(output, 3, (1080, 1920), True)
    audio = pcm(output)
    assert len(audio) / 48000 == pytest.approx(3, abs=0.03)

    def band(t):
        chunk = audio[int(t * 48000) : int((t + 0.08) * 48000)]
        return (
            abs(
                np.dot(chunk, np.exp(-2j * np.pi * 880 * np.arange(len(chunk)) / 48000))
            )
            / len(chunk)
            * 2
        )

    assert (
        band(0.2) < 0.005
        and band(0.55) < band(1) * 0.5
        and band(1.9) < band(1) * 0.5
        and band(2.3) < 0.005
    )
    assert np.max(np.abs(audio)) < 0.95
    assert np.max(np.abs(base)) == pytest.approx(0.125, abs=0.025)
    before, during, after = rgb(output, 0.2), rgb(output, 1), rgb(output, 2.5)
    assert before[40, 27, 0] > 180 and after[40, 27, 0] > 180
    assert during[40, 27, 2] > 180 and during[40, 27, 0] < 70
    assert np.count_nonzero(np.all(rgb(output, 1, 1080) > 200, axis=2)) > 100, (
        "Legenda/título devem ficar acima do vídeo adicional"
    )
    # Preview starting inside the overlay uses the same source trim/audio scheduling.
    preview = tmp_path / "preview.mp4"
    rendering.render(p, c, doc, preview, short=True, offset=1)
    assert rgb(preview, 0.1)[40, 27, 2] > 180

    def frequency(signal, time, frequency):
        chunk = signal[int(time * 48000) : int((time + 0.08) * 48000)]
        return (
            abs(
                np.dot(
                    chunk,
                    np.exp(-2j * np.pi * frequency * np.arange(len(chunk)) / 48000),
                )
            )
            / len(chunk)
            * 2
        )

    assert frequency(audio, 1, 1320) < 0.005, "Áudio adicional começa desligado"
    doc["extra_video"]["audio_enabled"] = True
    doc["extra_video"]["volume"] = 0.4
    doc["music"].update(
        source_start=2, duration=3, clip_start=0, loop=True, fade_in=0, fade_out=0
    )
    repeated = tmp_path / "repeat-enabled.mp4"
    rendering.render(p, c, doc, repeated)
    repeated_audio = pcm(repeated)
    assert len(repeated_audio) / 48000 == pytest.approx(3, abs=0.03)
    assert frequency(repeated_audio, 2.5, 880) > 0.08, (
        "Música repete o trecho disponível sem aumentar o vídeo"
    )
    assert (
        frequency(repeated_audio, 1, 1320) > 0.02
        and frequency(repeated_audio, 0.2, 1320) < 0.005
    )


def test_imported_font_used_and_missing_font_warns(tmp_path):
    p = project(tmp_path)
    c = cut()
    folder = project_dir(p["id"])
    aid = "f" * 32
    path = folder / f"asset-{aid}.ttf"
    shutil.copyfile(assets.font_file(p, "Verdana"), path)
    family = assets.import_font(path, aid)
    p["assets"] = [dict(id=aid, kind="font", file=path.name, family=family)]
    doc = editing.document(p, c)
    doc["caption_style"]["font"] = family
    doc["captions"] = [
        editing.Block(id="caption", text="FONTE IMPORTADA", start=1, end=4).model_dump()
    ]
    target = tmp_path / "font.mp4"
    put("projects", p)
    j = make_job(p["id"], "export", {})
    rendering.render(p, c, doc, target, j["id"])
    assert family in target.with_suffix(".ass").read_text(encoding="utf-8")
    assert np.count_nonzero(np.all(rgb(target, 1, 1080) > 200, axis=2)) > 100
    log = (DATA / "logs" / f"{j['id']}-media.log").read_text(encoding="utf-8")
    assert "fontselect" in log and "Leonida" in log
    path.unlink()
    with pytest.raises(ValueError, match="Fonte ausente"):
        rendering.render(p, c, doc, tmp_path / "missing.mp4")


def test_audio_bounds_and_legacy_history_defaults(tmp_path):
    p = project(tmp_path)
    c = cut()
    p["suggestions"] = [c]
    put("projects", p)
    d = editing.document(p, c)
    assert d["source_audio"] == dict(volume=1, muted=False) and d["music"] is None
    with pytest.raises(ValueError):
        editing.Edit(source_audio={"volume": 2.1})
    d["source_audio"]["muted"] = True
    editing.mutate(p["id"], c["id"], d)
    assert editing.document(
        get("projects", p["id"]), get("projects", p["id"])["suggestions"][0]
    )["source_audio"]["muted"]

    editing.mutate(p["id"], c["id"], action="undo")
    assert not editing.document(
        get("projects", p["id"]), get("projects", p["id"])["suggestions"][0]
    )["source_audio"]["muted"]
    editing.mutate(p["id"], c["id"], action="redo")
    assert editing.document(
        get("projects", p["id"]), get("projects", p["id"])["suggestions"][0]
    )["source_audio"]["muted"]


def test_upload_assets_font_catalog_and_persistence(tmp_path):
    p = project(tmp_path)
    c = cut()
    p["suggestions"] = [c]
    put("projects", p)
    client = TestClient(app)
    music = tmp_path / "tone.wav"
    media.ffmpeg(["-f", "lavfi", "-i", "sine=duration=2", music])
    url = f"/api/projects/{p['id']}/media-assets"
    uploaded = client.post(
        url + "?kind=music&filename=tone.wav", content=music.read_bytes()
    )
    assert uploaded.status_code == 200
    a = uploaded.json()
    assert (
        client.get(f"/api/projects/{p['id']}/media-assets/{a['id']}").status_code == 200
    )
    video = client.post(
        url + "?kind=video&filename=source.mkv", content=Path(p["source"]).read_bytes()
    )
    assert video.status_code == 200
    font = client.post(
        url + "?kind=font&filename=local.ttf",
        content=assets.font_file(p, "Verdana").read_bytes(),
    )
    assert font.status_code == 200
    family = font.json()["family"]
    listed = client.get(f"/api/projects/{p['id']}/fonts").json()
    imported = next(f for f in listed if f["family"] == family)
    assert (
        imported["imported"]
        and client.get(f"/api/projects/{p['id']}/fonts/{imported['id']}").status_code
        == 200
    )
    d = editing.document(p, c)
    d["music"] = editing.Music(asset_id=a["id"], duration=2).model_dump()
    d["extra_video"] = editing.ExtraVideo(
        asset_id=video.json()["id"], duration=2
    ).model_dump()
    d["caption_style"]["font"] = family
    endpoint = f"/api/projects/{p['id']}/clips/one"
    response = client.put(endpoint, json=dict(edit=d, start=1, end=4, title=c["title"]))
    assert response.status_code == 200
    restored = client.get(endpoint).json()["edit"]
    assert (
        restored["music"] == d["music"]
        and restored["extra_video"] is None
        and all(restored["elements"][0][k] == v for k, v in d["extra_video"].items())
        and restored["elements"][0]["id"].startswith("legacy-")
        and restored["caption_style"]["font"] == family
    )
    assert (
        client.post(
            endpoint + "/history/undo", json={"version": restored["version"]}
        ).status_code
        == 200
    )
    assert client.get(endpoint).json()["edit"]["music"] is None
    version = client.get(endpoint).json()["edit"]["version"]
    client.post(endpoint + "/history/redo", json={"version": version})
    assert client.get(endpoint).json()["edit"]["music"]["asset_id"] == a["id"]
    d = client.get(endpoint).json()["edit"]
    d["caption_style"]["font"] = "Fonte ausente de teste"
    assert (
        "Fonte ausente"
        in client.put(
            endpoint, json=dict(edit=d, start=1, end=4, title=c["title"])
        ).json()["detail"]
    )


def test_real_cancel_stops_only_own_media_process():
    p = dict(id="canceltest", name="Cancelamento")
    put("projects", p)
    put("projects", p)
    j = make_job(p["id"], "export", {})
    j["cancel"] = True
    put("jobs", j)
    with pytest.raises(InterruptedError):
        media.ffmpeg(
            ["-re", "-f", "lavfi", "-i", "color=d=30:s=64x64", "-f", "null", "-"],
            j["id"],
            30,
        )


def test_partial_job_state_preserves_success_on_recovery(tmp_path):
    from backend.store import interrupted_export

    p = project(tmp_path)
    good = cut()
    bad = {
        **cut(),
        "id": "bad",
        "edit": editing.Edit(layout=editing.Layout(kind="webcam-top")).model_dump(),
    }
    p["suggestions"] = [good, bad]
    put("projects", p)
    j = make_job(
        p["id"],
        "export",
        dict(
            ids=["one", "bad"], output_track=1, mode="vertical-fit", burn_subtitles=True
        ),
    )
    worker.execute(j["id"])
    assert get("jobs", j["id"])["status"] == "partial"
    e = get("projects", p["id"])["exports"][-1]
    assert (
        e["outcome"] == "partial"
        and len(e["cuts"]) == 1
        and Path(e["cuts"][0]["path"]).is_file()
    )
    interrupted_export(j)
    e = get("projects", p["id"])["exports"][-1]
    assert e["outcome"] == "cancelled" and len(e["cuts"]) == 1
    assert [e["cut_id"] for e in e["errors"]] == ["bad"]
