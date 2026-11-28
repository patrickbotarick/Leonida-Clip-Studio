import numpy as np
import pytest
from fastapi.testclient import TestClient

from backend import editing, media, rendering, youtube
from backend.main import app
from backend.store import get, project_dir, put
from scripts.fixture import generate


def old_project():
    p = dict(
        id="old",
        created=1,
        name="Projeto legado",
        source="unused",
        meta=dict(duration=60, width=640, height=360, audio=[]),
        segments=[
            dict(
                id=0,
                start=2.0,
                end=6.0,
                text="Uma fala válida",
                words=[
                    dict(start=2.0, end=3.0, word="Uma"),
                    dict(start=3.0, end=4.0, word=" fala"),
                    dict(start=4.0, end=6.0, word=" válida"),
                ],
            )
        ],
        suggestions=[
            dict(
                id="one",
                start=1.0,
                end=10.0,
                title="Título individual",
                status="pending",
                method="signals",
                score=50,
                rationale="Fala",
                excerpt="Uma fala válida",
            ),
            dict(
                id="two",
                start=15.0,
                end=25.0,
                title="Outro título",
                status="pending",
                method="signals",
                score=40,
                rationale="Fala",
                excerpt="Outro",
            ),
        ],
        exports=[],
    )
    put("projects", p)
    return p


def test_old_projects_edit_without_destructive_migration():
    p = old_project()
    d = editing.document(p, p["suggestions"][0])
    assert d["version"] == 0 and d["captions"][0]["word_valid"]
    assert d == editing.document(p, p["suggestions"][0]), (
        "IDs iniciais precisam ser estáveis"
    )
    assert "edit" not in get("projects", "old")["suggestions"][0]
    d["layout"]["kind"] = "fill"
    p = editing.mutate("old", "one", d, expected=0)
    assert p["suggestions"][0]["edit"]["captions"][0]["word_valid"]
    assert p["suggestions"][1]["title"] == "Outro título"


def test_caption_changes_invalidate_words_and_undo_recovers_them():
    p = old_project()
    d = editing.document(p, p["suggestions"][0])
    d["captions"][0]["text"] = "Texto corrigido\ncom quebra"
    p = editing.mutate("old", "one", d, expected=0)
    b = p["suggestions"][0]["edit"]["captions"][0]
    assert not b["word_valid"] and not b["words"]
    p = editing.mutate("old", "one", action="undo", expected=1)
    assert p["suggestions"][0]["edit"]["captions"][0]["word_valid"]
    p = editing.mutate("old", "one", action="redo", expected=2)
    assert p["suggestions"][0]["edit"]["captions"][0]["text"].endswith("com quebra")
    assert p["suggestions"][0]["edit"]["version"] == 3
    with pytest.raises(RuntimeError):
        editing.mutate("old", "one", d, expected=0)


@pytest.mark.parametrize(
    "region",
    [
        dict(x=-0.1, y=0, w=0.2, h=0.2),
        dict(x=0.9, y=0, w=0.2, h=0.2),
        dict(x=0, y=0, w=float("nan"), h=0.2),
    ],
)
def test_invalid_regions_rejected(region):
    with pytest.raises(ValueError):
        editing.Region(**region)


def test_batch_template_keeps_individual_text_and_captions():
    old_project()
    with TestClient(app) as client:
        doc = client.get("/api/projects/old/clips/one").json()
        doc["edit"]["captions"][0]["text"] = "Minha correção"
        assert (
            client.put(
                "/api/projects/old/clips/one",
                json=dict(edit=doc["edit"], start=1, end=10, title="Título individual"),
            ).status_code
            == 200
        )
        data = dict(ids=["one", "two"], template_id="builtin-title")
        assert (
            client.post("/api/projects/old/apply-template", json=data).status_code
            == 409
        )
        result = client.post(
            "/api/projects/old/apply-template",
            json=data | {"overwrite_confirmed": True},
        ).json()
        assert (
            result["suggestions"][0]["edit"]["captions"][0]["text"] == "Minha correção"
        )
        assert (
            result["suggestions"][0]["edit"]["title_layer"]["text"]
            == "Título individual"
        )
        assert result["suggestions"][1]["edit"]["title_layer"]["text"] == "Outro título"
        assert result["suggestions"][1]["edit"]["layout"]["kind"] == "title"


def test_reanalysis_preserves_work():
    p = old_project()
    p["suggestions"][0]["edit"] = editing.document(p, p["suggestions"][0])
    fresh = [
        dict(id="c1", start=1, end=10, score=55),
        dict(id="c2", start=30, end=40, score=60),
    ]
    merged = editing.merge_suggestions(p, fresh)
    assert merged[0]["id"] == "one" and merged[0]["edit"]["captions"]
    assert len(merged) == 2 and merged[1]["id"] != "c2"


@pytest.mark.parametrize(
    "url",
    [
        "https://youtu.be/BaW_jenozKc?t=2",
        "https://www.youtube.com/watch?v=BaW_jenozKc&list=abc",
        "https://www.youtube.com/shorts/BaW_jenozKc",
        "https://youtube.com/live/BaW_jenozKc",
    ],
)
def test_single_youtube_url(url):
    assert youtube.canonical_url(url) == (
        "https://www.youtube.com/watch?v=BaW_jenozKc",
        "BaW_jenozKc",
    )


@pytest.mark.parametrize(
    "url",
    [
        "file:///video.mp4",
        "http://127.0.0.1:11434/",
        "https://youtube.com.evil.test/watch?v=BaW_jenozKc",
        "https://u:p@youtube.com/watch?v=BaW_jenozKc",
        "https://youtube.com/playlist?list=abc",
    ],
)
def test_unsafe_youtube_urls_rejected(url):
    with pytest.raises(ValueError):
        youtube.canonical_url(url)


def test_youtube_live_and_missing_duration_rejected():
    for data in (
        dict(is_live=True, duration=10),
        dict(live_status="is_upcoming"),
        dict(_type="playlist", duration=10),
        {},
    ):
        with pytest.raises(ValueError):
            youtube.public_video(data)


def test_youtube_cache_integrity(tmp_path):
    source = generate(tmp_path / "source.mkv")
    folder = project_dir("cache")
    path = folder / "youtube-720.mkv"
    path.write_bytes(source.read_bytes())
    p = dict(
        id="cache",
        youtube_complete=dict(
            name=path.name,
            size=path.stat().st_size,
            sha256=youtube.digest(path),
            quality="720",
        ),
    )
    assert youtube.valid_cache(p, "720") == path
    assert youtube.valid_cache(p, "1080") is None
    data = bytearray(path.read_bytes())
    data[10] ^= 1
    path.write_bytes(data)
    assert youtube.valid_cache(p, "720") is None


def test_real_two_region_render_sync_single_audio_and_geometry(tmp_path):
    # Red left half and blue right half distinguish independently cropped regions.
    source = tmp_path / "composition.mkv"
    media.ffmpeg(
        [
            "-f",
            "lavfi",
            "-i",
            "color=red:s=320x180:r=30:d=4,drawbox=x=160:y=0:w=160:h=180:color=blue:t=fill",
            "-f",
            "lavfi",
            "-i",
            "sine=frequency=880:sample_rate=48000:duration=4",
            "-map",
            "0:v",
            "-map",
            "1:a",
            "-c:v",
            "libx264",
            "-c:a",
            "aac",
            source,
        ]
    )
    meta = media.probe(source)
    p = dict(
        id="render", source=str(source), meta=meta, audio_settings=dict(output_track=1)
    )
    cut = dict(start=0.5, end=2.5, title="Duas regiões")
    doc = editing.Edit(
        layout=editing.Layout(
            kind="webcam-top",
            split=0.3,
            webcam=editing.Region(x=0, y=0, w=0.5, h=1),
            gameplay=editing.Region(x=0.5, y=0, w=0.5, h=1),
        )
    ).model_dump()
    for kind in ("webcam-top", "webcam-bottom"):
        doc["layout"]["kind"] = kind
        target = tmp_path / (kind + ".mp4")
        result = rendering.render(p, cut, doc, target)
        assert (result["width"], result["height"]) == (1080, 1920)
        assert len(result["audio"]) == 1 and abs(result["duration"] - 2) < 0.12
        raw = media.run(
            [
                media.binary("ffmpeg"),
                "-v",
                "error",
                "-ss",
                "1",
                "-i",
                str(target),
                "-frames:v",
                "1",
                "-vf",
                "scale=10:20",
                "-pix_fmt",
                "rgb24",
                "-f",
                "rawvideo",
                "-",
            ]
        )
        pixels = np.frombuffer(raw, np.uint8).reshape(20, 10, 3)
        webcam_pixel = pixels[2 if kind == "webcam-top" else 18, 5]
        game_pixel = pixels[15 if kind == "webcam-top" else 2, 5]
        assert webcam_pixel[0] > 200 and webcam_pixel[2] < 50
        assert game_pixel[2] > 200 and game_pixel[0] < 50
        pcm = np.frombuffer(
            media.run(
                [
                    media.binary("ffmpeg"),
                    "-v",
                    "error",
                    "-i",
                    str(target),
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
        assert 0.09 < np.max(np.abs(pcm)) < 0.16, (
            "O áudio não pode ser somado duas vezes"
        )


def test_ass_corrected_text_and_word_highlight():
    doc = editing.Edit(
        captions=[
            editing.Block(id="b", start=12, end=14, text="Texto corrigido\nlinha dois")
        ]
    ).model_dump()
    ass = rendering.ass_document(doc, 10, 15)
    assert "0:00:02.00" in ass and "Texto corrigido" in ass and "linha dois" in ass
    # Lines now have explicit measured positions, rather than relying on libass newline metrics.
    assert ass.count("Dialogue: 11,") == 2


def test_backend_exposes_clip_feedback_and_original_times():
    old_project()
    with TestClient(app) as client:
        assert (
            client.put(
                "/api/projects/old/clips/one/feedback",
                json=dict(value="adjust", note="Mais contexto"),
            ).status_code
            == 200
        )
        doc = client.get("/api/projects/old/clips/one").json()
        assert doc["edit"]["captions"][0]["start"] == 2
        assert doc["cut"]["feedback"]["note"] == "Mais contexto"
