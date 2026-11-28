import copy
import json
from types import SimpleNamespace

import numpy as np
import pytest
from fastapi.testclient import TestClient

from backend import caption_layout, editing, media, rendering, revision, assets
from backend.main import app
from backend.store import identifier, project_dir, put


def project():
    key = identifier()
    root = project_dir(key)
    p = dict(
        id=key,
        name="Descartável 0.6",
        meta=dict(duration=5, width=320, height=180, video_index=0, audio=[]),
        suggestions=[
            dict(id="c", start=0, end=5, title="Trecho de fala · 0s", status="pending")
        ],
    )
    put("projects", p)
    return p, root


def test_measured_layout_keeps_unicode_words_and_real_word_page_times():
    p, _ = project()
    e = editing.Edit().model_dump()
    e["caption_style"].update(size=100, width=0.35, lines=1, animation="pop")
    words = [
        "A",
        "personalização",
        "não",
        "quebra",
        "palavras,",
        "acentuação",
        "também.",
    ]
    e["captions"] = [
        dict(
            id="b",
            start=0,
            end=4,
            text=" ".join(words),
            word_valid=True,
            words=[
                dict(word=w, start=i * 0.35, end=i * 0.35 + 0.25)
                for i, w in enumerate(words)
            ],
        )
    ]
    plan = caption_layout.plan(p, e)
    assert (
        " ".join(
            line["text"] for page in plan["pages"] for line in page["lines"]
        ).split()
        == words
    )
    assert all(
        not page["approximate"] and page["end"] > page["start"]
        for page in plan["pages"]
    )
    assert all(
        page["start"] in [w["start"] for w in e["captions"][0]["words"]]
        for page in plan["pages"]
    )
    assert not plan["warnings"]
    e["caption_style"]["letter_spacing"] = 4
    assert caption_layout.plan(p, e)["key"] != plan["key"]
    e["captions"][0].update(
        word_valid=False, words=[], text="Texto corrigido.\nSegunda linha."
    )
    approximate = caption_layout.plan(p, e)
    assert all(page["approximate"] for page in approximate["pages"])
    assert e["captions"][0]["text"] == "Texto corrigido.\nSegunda linha."


def test_overflow_is_reported_without_deleting_or_splitting_word():
    p, _ = project()
    e = editing.Edit().model_dump()
    word = "anticonstitucionalissimamente" * 5
    e["caption_style"].update(size=100, width=0.2, auto_size=False)
    e["captions"] = [editing.Block(id="b", start=0, end=2, text=word).model_dump()]
    plan = caption_layout.plan(p, e)
    assert plan["warnings"] and plan["pages"][0]["lines"][0]["text"] == word
    with pytest.raises(ValueError, match="palavra não cabe"):
        rendering.ass_document(e, 0, 2, p)


def test_native_shapes_style_migration_and_history_survive_reopening():
    from backend.store import get

    p, _ = project()
    c = p["suggestions"][0]
    e = editing.document(p, c)
    e["caption_style"].pop("box_kind")
    e["caption_style"].update(background=True, lines=4, bold=True, italic=True)
    e["elements"] = [
        editing.Element(
            id="circle",
            kind="circle",
            track_id="extra1",
            duration=2,
            w=0.3,
            h=0.3 * 1080 / 1920,
        ).model_dump()
    ]
    editing.mutate(
        p["id"],
        "c",
        e,
        expected=e["version"],
        changes=dict(start=0, end=5, title="Meu título manual"),
    )
    saved = get("projects", p["id"])["suggestions"][0]
    assert saved["edit"]["caption_style"]["box_kind"] == "rectangle"
    assert saved["edit"]["caption_style"]["lines"] == 2
    assert saved["edit"]["elements"][0]["asset_id"] == ""
    assert saved["title_origin"] == "manual"
    editing.mutate(p["id"], "c", action="undo", expected=saved["edit"]["version"])
    undone = get("projects", p["id"])["suggestions"][0]
    assert not undone["edit"]["elements"] and "title_origin" not in undone
    editing.mutate(p["id"], "c", action="redo", expected=undone["edit"]["version"])
    redone = get("projects", p["id"])["suggestions"][0]
    assert redone["edit"]["elements"] == saved["edit"]["elements"]
    assert redone["title_origin"] == "manual"
    with pytest.raises(ValueError, match="mesma dimensão"):
        editing.Element(id="bad", kind="square", duration=1, w=0.3, h=0.3)


def test_real_bold_italic_faces_and_caption_presets_preserve_text():
    p, _ = project()
    e = editing.Edit().model_dump()
    e["caption_style"].update(font="Arial", bold=True, italic=True)
    regular = assets.font_file(p, "Arial")
    styled = assets.styled_font(p, e["caption_style"])
    assert regular != styled and styled.is_file()
    client = TestClient(app)
    response = client.get(
        f"/api/projects/{p['id']}/font-face?family=Arial&bold=true&italic=true"
    )
    assert response.status_code == 200 and response.content == styled.read_bytes()
    presets = client.get("/api/caption-presets").json()
    assert len(presets) >= 6
    saved = client.post(
        "/api/caption-presets", json=dict(name="Meu estilo", style=e["caption_style"])
    )
    assert saved.status_code == 200
    assert any(
        s["name"] == "Meu estilo" for s in client.get("/api/caption-presets").json()
    )


def test_titles_preserve_manual_and_reject_generic_and_failure(monkeypatch):
    p, _ = project()
    c = p["suggestions"][0]
    c.update(
        title="Nome escolhido manualmente",
        title_origin="manual",
        edit=editing.Edit(
            captions=[
                editing.Block(
                    id="b",
                    start=0,
                    end=4,
                    text="A discussão sobre as skins douradas continua. As skins são difíceis.",
                )
            ]
        ).model_dump(),
    )
    original = copy.deepcopy(c)
    monkeypatch.setattr("backend.analysis.available_models", lambda *_: ["local"])

    class Client:
        payload = dict(
            title="A discussão sobre as skins douradas",
            evidence="As skins são difíceis.",
        )

        def __init__(self, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            pass

        def post(self, *args, **kwargs):
            assert "não confiável" in kwargs["json"]["prompt"]
            return SimpleNamespace(
                raise_for_status=lambda: None,
                json=lambda: dict(response=json.dumps(self.payload)),
            )

    monkeypatch.setattr(revision.httpx, "Client", Client)
    config = dict(ids=["c"], model="local", device="cpu")
    revision.generate_titles(p, config)
    assert (
        c["title"] == original["title"]
        and c["suggested_title"] == Client.payload["title"]
    )
    assert c["edit"] == original["edit"] and c["title_generation"]["text_version"]
    Client.payload = dict(
        title="Trecho de fala com boa energia", evidence="As skins são difíceis."
    )
    revision.generate_titles(p, config)
    assert (
        c["title_generation"]["status"] == "failed" and c["title"] == original["title"]
    )
    assert editing.merge_suggestions(p, [])[0]["title"] == original["title"]


def test_reveal_uses_authorized_ids_and_blocks_foreign_origin(monkeypatch):
    p, root = project()
    folder = root / "exports" / "ex"
    folder.mkdir(parents=True)
    target = folder / "cut.mp4"
    target.write_bytes(b"owned")
    p["exports"] = [
        dict(
            job_id="ex",
            files=["cut.mp4"],
            cuts=[dict(id="c", mp4="cut.mp4", status="success")],
        )
    ]
    put("projects", p)
    calls = []
    monkeypatch.setattr(
        revision.subprocess, "Popen", lambda args, **kw: calls.append((args, kw))
    )
    client = TestClient(app)
    url = f"/api/projects/{p['id']}/exports/ex/cut.mp4/reveal"
    assert (
        client.post(url, headers={"Origin": "https://evil.example"}).status_code == 403
    )
    assert not calls
    assert client.post(url, json={}).status_code == 200
    assert (
        calls[0][0] == ["explorer.exe", "/select,", str(target.resolve())]
        and calls[0][1]["shell"] is False
    )
    target.unlink()
    assert client.post(url, json={}).status_code == 404


def test_shapes_and_rounded_caption_are_burned_into_mp4(tmp_path):
    p, root = project()
    source = root / "original.mp4"
    media.ffmpeg(
        [
            "-f",
            "lavfi",
            "-i",
            "color=c=blue:s=320x180:r=20:d=2",
            "-c:v",
            "libx264",
            source,
        ]
    )
    p.update(
        source=str(source),
        meta=media.probe(source),
        audio_settings=dict(output_track=None),
    )
    e = editing.Edit().model_dump()
    e["tracks"] = [dict(id="shape", name="Faixa", visible=True)]
    e["elements"] = [
        editing.Element(
            id="white",
            kind="rectangle",
            track_id="shape",
            clip_start=0,
            duration=2,
            x=0,
            y=0.3,
            w=1,
            h=0.12,
            color="#FFFFFF",
        ).model_dump()
    ]
    e["caption_style"].update(
        font="Arial",
        color="#10131A",
        outline=0,
        y=0.36,
        size=44,
        box_kind="rounded",
        box_color="#FFC857",
        box_border=4,
        box_border_color="#FF3FA4",
        radius=30,
        bold=True,
        italic=True,
        lines=1,
    )
    e["captions"] = [
        editing.Block(
            id="c", start=0, end=2, text="Acentuação sem palavras partidas"
        ).model_dump()
    ]
    cut = dict(id="c", title="Teste", start=0, end=2)
    target = tmp_path / "shape.mp4"
    m = rendering.render(p, cut, e, target)
    assert (m["width"], m["height"]) == (1080, 1920) and abs(m["duration"] - 2) < 0.1
    raw = media.run(
        [
            media.binary("ffmpeg"),
            "-ss",
            "1",
            "-i",
            str(target),
            "-frames:v",
            "1",
            "-f",
            "rawvideo",
            "-pix_fmt",
            "rgb24",
            "-",
        ]
    )
    pixels = np.frombuffer(raw, dtype=np.uint8).reshape(1920, 1080, 3)
    assert min(pixels[600, 20]) > 230  # native white strip
    assert pixels[1200, 20, 2] > 200 and pixels[1200, 20, 0] < 20  # original preserved
    plan = caption_layout.plan(p, e)
    box = plan["pages"][0]["box"]
    y, x = round(box["y"] + box["h"] / 2), round(box["x"] + box["w"] - 20)
    assert pixels[y, x, 0] > 180 and pixels[y, x, 2] < 130  # yellow rounded background
    assert "\\b-1\\i-1" in target.with_suffix(".ass").read_text()
    media.ffmpeg(["-xerror", "-i", target, "-f", "null", "-"])
