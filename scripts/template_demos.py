"""Build lightweight original synthetic previews through the same composition/ASS graph.

No third-party footage. Regenerate explicitly; never runs on opening the library.
"""

import copy
from pathlib import Path
from backend import editing, media, rendering
from backend.store import ROOT
from backend.studio import templates


def main():
    folder = ROOT / "frontend" / "public" / "demos"
    folder.mkdir(parents=True, exist_ok=True)
    work = ROOT / ".cache" / "template-demos"
    work.mkdir(parents=True, exist_ok=True)
    source = work / "synthetic.mp4"
    media.ffmpeg(
        [
            "-f",
            "lavfi",
            "-i",
            "testsrc2=size=640x360:rate=20:duration=3",
            "-vf",
            "drawbox=x=0:y=0:w=160:h=180:color=0xFF3FA4:t=fill,drawbox=x=20:y=20:w=120:h=140:color=0x172A46:t=fill,drawbox=x=50:y=50:w=60:h=60:color=0xFFC857:t=fill",
            "-c:v",
            "libx264",
            "-crf",
            "28",
            "-pix_fmt",
            "yuv420p",
            source,
        ]
    )
    p = dict(id="demo", source=str(source), meta=media.probe(source))
    for t in templates():
        if not t["id"].startswith("builtin-"):
            continue
        edit = editing.Edit().model_dump()
        edit.update(layout=copy.deepcopy(t["layout"]), caption_style=t["caption_style"])
        edit["layout"].update(
            webcam=dict(x=0, y=0, w=0.25, h=0.5, fit="contain"),
            gameplay=dict(x=0.25, y=0, w=0.75, h=1, fit="contain"),
        )
        edit["captions"] = [
            editing.Block(
                id="demo", start=0, end=3, text="SEU MOMENTO. SEU CORTE."
            ).model_dump()
        ]
        edit["title_layer"].update(
            enabled=True, text="CÓDIGO LEONIDA", start=0, end=3, size=58
        )
        ass = work / (t["id"] + ".ass")
        ass.write_text(rendering.ass_document(edit, 0, 3), encoding="utf-8")
        graph = rendering.graph(p, edit, ass, width=360, height=640)
        target = folder / (t["id"] + ".mp4")
        media.ffmpeg(
            [
                "-i",
                source,
                "-filter_complex",
                graph,
                "-map",
                "[outv]",
                "-an",
                "-c:v",
                "libx264",
                "-preset",
                "veryfast",
                "-crf",
                "30",
                "-pix_fmt",
                "yuv420p",
                "-movflags",
                "+faststart",
                target,
            ]
        )
        media.ffmpeg(
            ["-ss", "1", "-i", target, "-frames:v", "1", folder / (t["id"] + ".jpg")]
        )
        print(t["id"], target.stat().st_size, flush=True)


if __name__ == "__main__":
    main()
