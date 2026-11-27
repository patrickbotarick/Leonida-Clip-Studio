"""Synthetic engineering fixture: visual flash and two distinguishable audio tracks."""

from pathlib import Path

from backend.media import ffmpeg


def generate(path):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    ffmpeg(
        [
            "-f",
            "lavfi",
            "-i",
            "color=c=black:s=320x180:r=30:d=12,drawbox=x=0:y=0:w=iw:h=ih:color=white:t=fill:enable='between(t,5,5.4)'",
            "-f",
            "lavfi",
            "-i",
            r"aevalsrc=if(between(t\,5\,5.4)\,0.6*sin(2*PI*440*t)\,0):s=48000:d=12",
            "-f",
            "lavfi",
            "-i",
            r"aevalsrc=if(between(t\,5\,5.4)\,0.3*sin(2*PI*880*t)\,0):s=48000:d=12",
            "-map",
            "0:v",
            "-map",
            "1:a",
            "-map",
            "2:a",
            "-metadata:s:a:0",
            "title=Sinal A 440 Hz",
            "-metadata:s:a:1",
            "title=Sinal B 880 Hz",
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            path,
        ]
    )
    return path


if __name__ == "__main__":
    from backend.store import DATA

    print(generate(DATA / "fixtures" / "sincronismo.mkv"))
