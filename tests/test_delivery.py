import json
import subprocess

import pytest

from backend import editing, exporting, media, youtube
from backend.store import ROOT, get, make_job, project_dir, put
from scripts.fixture import generate


def test_youtube_cancel_does_not_publish_partial_as_complete(monkeypatch):
    import yt_dlp

    project = dict(
        id="ytcancel", youtube_info=dict(url="https://youtube.com/watch?v=jNQXAC9IVRw")
    )
    put("projects", project)
    job = make_job(project["id"], "youtube-download", {})
    job["cancel"] = True
    put("jobs", job)

    class Downloader:
        def __init__(self, options):
            self.options = options

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def extract_info(self, *args, **kwargs):
            assert (
                self.options["noplaylist"]
                and self.options["remote_components"] == set()
            )
            assert "cookiesfrombrowser" not in self.options
            self.options["progress_hooks"][0](
                dict(status="downloading", downloaded_bytes=5, total_bytes=100)
            )

    monkeypatch.setattr(yt_dlp, "YoutubeDL", Downloader)
    with pytest.raises(InterruptedError):
        youtube.download(project, dict(quality="720"), job["id"])
    assert "youtube_complete" not in get("projects", project["id"])


def test_batch_failure_keeps_completed_clips(tmp_path):
    source = generate(tmp_path / "batch.mkv")
    p = dict(
        id="batch",
        created=1,
        name="Batch",
        source=str(source),
        meta=media.probe(source),
        segments=[],
        exports=[],
        audio_settings=dict(output_track=2),
    )
    bad = dict(
        id="bad",
        start=1,
        end=2,
        title="Sem região",
        status="approved",
        method="test",
        rationale="Teste",
        score=1,
    )
    good = dict(
        id="good",
        start=5,
        end=6,
        title="Completo",
        status="approved",
        method="test",
        rationale="Teste",
        score=1,
    )
    bad["edit"] = editing.Edit(layout=editing.Layout(kind="webcam-top")).model_dump()
    good["edit"] = editing.Edit(
        captions=[
            editing.Block(id="caption", start=5, end=5.8, text="Legenda corrigida")
        ]
    ).model_dump()
    p["suggestions"] = [bad, good]
    put("projects", p)
    job = make_job(p["id"], "export", {})
    result = exporting.export(
        p,
        dict(
            ids=["bad", "good"],
            output_track=2,
            mode="vertical-fit",
            burn_subtitles=True,
        ),
        job["id"],
    )
    assert (
        result["complete"] and len(result["errors"]) == 1 and len(result["cuts"]) == 1
    )
    assert "corte-02.mp4" in result["files"] and "corte-01.mp4" not in result["files"]
    assert get("projects", "batch")["exports"][0]["cuts"][0]["id"] == "good"
    assert "Legenda corrigida" in (
        project_dir("batch") / "exports" / job["id"] / "corte-02.srt"
    ).read_text("utf-8")


def test_browser_and_renderer_share_normalized_frame_definitions():
    module = (ROOT / "frontend" / "src" / "domain.ts").as_uri()
    script = f"import {{frames,defaultLayout}} from '{module}'; console.log(JSON.stringify(['fit','fill','webcam-top','webcam-bottom','title'].map(kind=>frames({{...defaultLayout,kind,split:0.37}}))));"
    values = json.loads(
        subprocess.check_output(
            ["node", "--experimental-strip-types", "--input-type=module", "-e", script],
            text=True,
        )
    )
    for kind, actual in zip(
        ("fit", "fill", "webcam-top", "webcam-bottom", "title"), values
    ):
        expected = [
            dict(name=name, box=box)
            for name, box in editing.frames(
                editing.Layout(kind=kind, split=0.37).model_dump()
            )
        ]
        assert expected == actual


@pytest.mark.parametrize('kind',['fit','fill','title'])
def test_other_templates_render_real_video(tmp_path,kind):
    from backend import rendering
    source=generate(tmp_path/'templates.mkv')
    project=dict(id='templates',source=str(source),meta=media.probe(source),audio_settings=dict(output_track=1))
    edit=editing.Edit(layout=editing.Layout(kind=kind,zoom=1.5,pan_x=.8),
        title_layer=editing.TitleLayer(enabled=kind=='title',text='Título de teste',start=0,end=1),
        captions=[editing.Block(id='b',start=0,end=1,text='Legenda de teste')]).model_dump()
    meta=rendering.render(project,dict(start=0,end=1.5,title='Teste'),edit,tmp_path/'out.mp4')
    assert meta['width']==1080 and meta['height']==1920 and len(meta['audio'])==1
    assert abs(meta['duration']-1.5)<.12
