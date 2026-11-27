import json
import os
import shutil
import subprocess
import time
from pathlib import Path

from .store import ROOT, get, progress


def binary(name):
    if name == "ffmpeg":
        # Pinned wheel provides FFmpeg 7.1 on Windows. 9.1 reproduced a hang
        # encoding non-default AAC tracks; keep the tested processing engine.
        import imageio_ffmpeg

        return imageio_ffmpeg.get_ffmpeg_exe()
    local = ROOT / ".tools" / "ffmpeg" / "bin" / (name + ".exe")
    found = str(local) if local.exists() else shutil.which(name)
    if not found:
        raise RuntimeError(
            f"{name} ausente. Execute Configurar Leonida Clip Studio.bat."
        )
    return found


def run(args, job_id=None, duration=None, stage="Processando mídia"):
    """Only start/terminate our own subprocess, never a machine-wide name."""
    kwargs = {"creationflags": subprocess.CREATE_NO_WINDOW} if os.name == "nt" else {}
    import tempfile

    with tempfile.TemporaryFile() as out, tempfile.TemporaryFile() as err:
        proc = subprocess.Popen(args, stdout=out, stderr=err, **kwargs)
        last_mark = None
        last_advance = time.monotonic()
        try:
            while proc.poll() is None:
                if job_id:
                    if get("jobs", job_id).get("cancel"):
                        raise InterruptedError("Tarefa cancelada")
                    value = None
                    if duration:
                        out.seek(0)
                        content = out.read().decode("utf-8", errors="replace")
                        marks = [
                            s.split("=", 1)[1]
                            for s in content.splitlines()
                            if s.startswith("out_time_us=")
                        ]
                        if marks:
                            if marks[-1] != last_mark:
                                last_mark = marks[-1]
                                last_advance = time.monotonic()
                            value = min(
                                99, round(float(marks[-1]) / 1e6 / duration * 100, 1)
                            )
                    progress(job_id, stage, value)
                if time.monotonic() - last_advance > 180:
                    raise RuntimeError(
                        "Processamento de mídia sem avanço por 180 segundos. Verifique o codec e tente reprocessar."
                    )
                time.sleep(0.25)
            err.seek(0)
            if proc.returncode:
                detail = err.read().decode("utf-8", errors="replace")[-1600:]
                raise RuntimeError(
                    "Falha no FFmpeg/FFprobe. Verifique codec, arquivo e espaço em disco. "
                    + detail
                )
            out.seek(0)
            return out.read()
        finally:
            if proc.poll() is None:
                proc.terminate()
                try:
                    proc.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    proc.kill()
                    proc.wait()


def probe(path):
    if not Path(path).is_file():
        raise ValueError("Arquivo original removido ou importação incompleta.")
    info = json.loads(
        run(
            [
                binary("ffprobe"),
                "-v",
                "error",
                "-show_format",
                "-show_streams",
                "-of",
                "json",
                str(path),
            ]
        )
    )
    video = next((s for s in info["streams"] if s["codec_type"] == "video"), None)
    if not video:
        raise ValueError("O arquivo não possui vídeo decodificável.")
    duration = float(info.get("format", {}).get("duration", video.get("duration", 0)))
    if duration <= 0:
        raise ValueError("Não foi possível determinar a duração do vídeo.")
    n, d = video.get("avg_frame_rate", "0/1").split("/")
    return dict(
        duration=duration,
        width=video["width"],
        height=video["height"],
        fps=float(n) / max(float(d), 1),
        video_index=video["index"],
        audio=[
            dict(
                index=s["index"],
                codec=s.get("codec_name"),
                channels=s.get("channels"),
                sample_rate=s.get("sample_rate"),
                tags=s.get("tags", {}),
            )
            for s in info["streams"]
            if s["codec_type"] == "audio"
        ],
    )


def validate_track(meta, track, optional=False):
    if track is None and optional:
        return
    if track not in [s["index"] for s in meta["audio"]]:
        raise ValueError(
            "Escolha uma faixa de áudio existente; o número não indica sua função."
        )


def ffmpeg(args, job_id=None, duration=None, stage="Processando mídia"):
    return run(
        [
            binary("ffmpeg"),
            "-hide_banner",
            "-loglevel",
            "error",
            "-nostdin",
            "-y",
            "-progress",
            "pipe:1",
            *map(str, args),
        ],
        job_id,
        duration,
        stage,
    )


def audio(project, track, start, end, job_id):
    from .store import project_dir

    validate_track(project["meta"], track)
    path = project_dir(project["id"]) / f"audio-{track}-{start:.3f}-{end:.3f}.wav"
    if not path.exists():
        temp = path.with_suffix(".partial.wav")
        ffmpeg(
            [
                "-ss",
                start,
                "-i",
                project["source"],
                "-t",
                end - start,
                "-map",
                f"0:{track}",
                "-vn",
                "-ac",
                "1",
                "-ar",
                "16000",
                "-c:a",
                "pcm_s16le",
                temp,
            ],
            job_id,
            end - start,
            "Extraindo áudio",
        )
        temp.replace(path)
    return path


def preview(project, track, job_id):
    from .store import project_dir

    validate_track(project["meta"], track, optional=True)
    path = project_dir(project["id"]) / f"preview-{track}.mp4"
    if not path.exists():
        temp = path.with_suffix(".partial.mp4")
        args = ["-i", project["source"], "-map", f"0:{project['meta']['video_index']}"]
        args += (
            ["-map", f"0:{track}", "-c:a", "aac", "-b:a", "128k"]
            if track is not None
            else ["-an"]
        )
        ffmpeg(
            [
                *args,
                "-vf",
                "scale=w='min(1280,iw)':h=-2",
                "-c:v",
                "libx264",
                "-preset",
                "veryfast",
                "-crf",
                "26",
                "-pix_fmt",
                "yuv420p",
                "-movflags",
                "+faststart",
                temp,
            ],
            job_id,
            project["meta"]["duration"],
            "Preparando prévia local",
        )
        temp.replace(path)
    return path.name
