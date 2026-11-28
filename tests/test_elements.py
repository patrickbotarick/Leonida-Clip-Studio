import copy
from pathlib import Path
import numpy as np
import pytest
from backend import editing, media, rendering
from backend.store import identifier, project_dir, put


def test_legacy_migration_is_stable_and_not_rendered_twice():
    old = editing.Edit().model_dump()
    old["extra_video"] = editing.ExtraVideo(
        asset_id="a" * 32,
        clip_start=1,
        source_start=2,
        duration=3,
        volume=0.7,
        audio_enabled=True,
        x=0.2,
    ).model_dump()
    migrated = editing.Edit.model_validate(old).model_dump()
    assert migrated["extra_video"] is None and len(migrated["elements"]) == 1
    assert (
        migrated["elements"][0]["clip_start"] == 1
        and migrated["elements"][0]["audio_enabled"]
    )
    assert editing.Edit.model_validate(migrated).model_dump() == migrated
    overlap = copy.deepcopy(migrated)
    overlap["elements"].append(dict(overlap["elements"][0], id="another"))
    with pytest.raises(ValueError, match="sobrepostos"):
        editing.Edit.model_validate(overlap)
    overlap["tracks"].append(dict(id="upper", name="Acima", visible=True))
    overlap["elements"][1]["track_id"] = "upper"
    assert len(editing.Edit.model_validate(overlap).elements) == 2


def test_animation_ass_preserves_srt_text_and_alignment():
    edit = editing.Edit().model_dump()
    edit["captions"] = [
        editing.Block(id="a", start=0, end=2, text="Texto corrigido").model_dump()
    ]
    for mode, tag in [
        ("none", "\\pos"),
        ("fade", "\\fad"),
        ("pop", "\\fscx"),
        ("rise", "\\move"),
    ]:
        edit["caption_style"]["animation"] = mode
        ass = rendering.ass_document(edit, 0, 2)
        assert tag in ass and "Texto" in ass
        assert edit["captions"][0]["text"] == "Texto corrigido"


def test_integrated_render_multiple_elements_image_music_and_animation(tmp_path):
    key = identifier()
    folder = project_dir(key)
    source = folder / "original.mp4"
    media.ffmpeg(
        [
            "-f",
            "lavfi",
            "-i",
            "color=c=blue:s=640x360:r=20:d=5",
            "-f",
            "lavfi",
            "-i",
            "sine=frequency=440:duration=5",
            "-vf",
            "drawbox=x=0:y=0:w=160:h=180:color=red:t=fill",
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            source,
        ]
    )
    p = dict(
        id=key,
        source=str(source),
        name="Descartável integrado",
        meta=media.probe(source),
        audio_settings=dict(output_track=1),
        assets=[],
    )
    ids = []
    for i, color in enumerate(["yellow", "lime"]):
        aid = identifier()
        path = folder / f"asset-{aid}.mp4"
        ids.append(aid)
        media.ffmpeg(
            [
                "-f",
                "lavfi",
                "-i",
                f"color=c={color}:s=120x120:r=20:d=1.5",
                "-f",
                "lavfi",
                "-i",
                "sine=frequency=1800:duration=1.5",
                "-c:v",
                "libx264",
                "-c:a",
                "aac",
                "-shortest",
                path,
            ]
        )
        p["assets"].append(
            dict(
                id=aid, kind="video", name=color, file=path.name, meta=media.probe(path)
            )
        )
    aid = identifier()
    image = folder / f"asset-{aid}.png"
    media.ffmpeg(
        [
            "-f",
            "lavfi",
            "-i",
            "color=c=black@0:s=80x80,format=rgba,drawbox=x=20:y=20:w=40:h=40:color=0xFF3FA4:t=fill:replace=1",
            "-frames:v",
            "1",
            image,
        ]
    )
    p["assets"].append(
        dict(
            id=aid,
            kind="image",
            file=image.name,
            meta=dict(width=80, height=80, duration=0, audio=[]),
        )
    )
    music = identifier()
    wav = folder / f"asset-{music}.wav"
    media.ffmpeg(["-f", "lavfi", "-i", "sine=frequency=220:duration=5", wav])
    p["assets"].append(
        dict(id=music, kind="music", file=wav.name, meta=media.probe(wav, True))
    )
    edit = editing.Edit().model_dump()
    edit["layout"].update(
        kind="webcam-top",
        webcam=dict(x=0, y=0, w=0.25, h=0.5, fit="cover"),
        gameplay=dict(x=0.25, y=0, w=0.75, h=1, fit="cover"),
    )
    edit["source_audio"]["volume"] = 0.5
    edit["music"] = editing.Music(
        asset_id=music, duration=4, volume=0.15, fade_in=0.1, fade_out=0.2
    ).model_dump()
    edit["tracks"] = [
        dict(id="band", name="Faixa branca", visible=True),
        dict(id="memes", name="Memes", visible=True),
        dict(id="image", name="Imagem", visible=True),
    ]
    edit["elements"] = [
        editing.Element(
            id=f"v{i}",
            asset_id=asset,
            track_id="memes",
            clip_start=i * 2,
            duration=1.5,
            x=0.1,
            y=0.5,
            w=0.4,
            h=0.2,
            audio_enabled=False,
        ).model_dump()
        for i, asset in enumerate(ids)
    ]
    edit["elements"].append(
        editing.Element(
            id="band",
            kind="rectangle",
            track_id="band",
            clip_start=0,
            duration=4,
            x=0,
            y=0.30,
            w=1,
            h=0.08,
            color="#FFFFFF",
        ).model_dump()
    )
    edit["elements"].append(
        editing.Element(
            id="png",
            asset_id=aid,
            track_id="image",
            clip_start=0.5,
            duration=3,
            x=0.3,
            y=0.55,
            w=0.2,
            h=0.15,
        ).model_dump()
    )
    edit["caption_style"].update(
        animation="pop", karaoke=False, color="#10131A", outline=0, y=0.34, size=48
    )
    edit["captions"] = [
        editing.Block(id="caption", start=0, end=4, text="LEGENDA ANIMADA").model_dump()
    ]
    edit["title_layer"].update(enabled=True, text="TESTE INTEGRADO", start=0, end=4)
    cut = dict(id="cut", title="Teste", start=0, end=4)
    p["suggestions"] = [dict(cut, edit=edit)]
    put("projects", p)
    target = tmp_path / "integrated.mp4"
    result = rendering.render(p, cut, edit, target, burn=True)
    assert (result["width"], result["height"]) == (1080, 1920)
    assert abs(result["duration"] - 4) < 0.15 and len(result["audio"]) == 1
    media.ffmpeg(["-xerror", "-i", target, "-f", "null", "-"])

    def frame(at):
        raw = media.run(
            [
                media.binary("ffmpeg"),
                "-ss",
                str(at),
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
        return np.frombuffer(raw, dtype=np.uint8).reshape(1920, 1080, 3)

    first, second = frame(1), frame(2.7)
    assert first[1000, 150, 0] > 180 and first[1000, 150, 1] > 180  # first yellow video
    assert (
        second[1000, 150, 1] > 180 and second[1000, 150, 0] < 70
    )  # second green video
    assert (
        first[1150, 430, 0] > 180 and second[1150, 430, 0] > 180
    )  # simultaneous pink PNG above videos
    assert (
        first[1080, 340, 1] > 180 and second[1080, 340, 1] > 180
    )  # transparent corner reveals underlying video
    assert first[150, 500, 0] > 180 and first[150, 500, 2] < 70  # camera red
    assert min(first[600, 20]) > 230  # native strip between webcam and gameplay
    # Native final stream actually contains original 440Hz, music 220Hz; opt-in video audio 1800Hz absent.
    audio = np.frombuffer(
        media.run(
            [
                media.binary("ffmpeg"),
                "-i",
                str(target),
                "-vn",
                "-ac",
                "1",
                "-ar",
                "8000",
                "-f",
                "f32le",
                "-",
            ]
        ),
        dtype=np.float32,
    )
    spectrum = abs(np.fft.rfft(audio[8000:16000]))
    assert spectrum[440] > spectrum[1800] * 10 and spectrum[220] > spectrum[1800] * 10
    early = frame(0.02)
    settled = frame(0.4)
    assert (
        np.abs(early[600:710].astype(float) - settled[600:710].astype(float)).sum()
        > 1000
    )  # animation is burned into pixels
    assert "\\fscx" in target.with_suffix(".ass").read_text(encoding="utf-8")
