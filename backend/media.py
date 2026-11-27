import json
import os
import shutil
import subprocess
import time
import math
import threading
import queue
import traceback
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


def finite(value):
    try:
        number = float(value)
        return number if math.isfinite(number) else None
    except (TypeError, ValueError, OverflowError):
        return None


class ProgressParser:
    """Incremental protocol reader; incomplete/non-numeric telemetry is harmless."""

    def __init__(self):
        self.pending = ""
        self.seconds = None

    def feed(self, chunk):
        self.pending += chunk.decode("utf-8", errors="replace")
        while "\n" in self.pending:
            line, self.pending = self.pending.split("\n", 1)
            key, sep, value = line.strip().partition("=")
            if key == "out_time_us" and sep:
                mark = finite(value)
                self.seconds = max(0, mark / 1e6) if mark is not None else None
        # Malformed unbounded lines must not exhaust the worker.
        self.pending = self.pending[-65536:]


def run(args, job_id=None, duration=None, stage="Processando mídia"):
    """Only start/terminate our own subprocess, never a machine-wide name."""
    kwargs = {"creationflags": subprocess.CREATE_NO_WINDOW} if os.name == "nt" else {}
    import tempfile

    log = None
    if job_id:
        from .store import DATA

        (DATA / "logs").mkdir(exist_ok=True)
        log = (DATA / "logs" / f"{job_id}-media.log").open("a", encoding="utf-8")
        log.write(
            "COMMAND " + json.dumps(list(map(str, args)), ensure_ascii=False) + "\n"
        )
        log.flush()
    with tempfile.TemporaryFile() as err:
        proc = subprocess.Popen(args, stdout=subprocess.PIPE, stderr=err, **kwargs)
        chunks = queue.Queue()
        output = []

        def read_output():
            while chunk := proc.stdout.read1(4096):
                chunks.put(chunk)
            proc.stdout.close()

        reader = threading.Thread(target=read_output, daemon=True)
        reader.start()
        parser = ProgressParser()
        last_activity = time.monotonic()
        signature = None

        def drain():
            while True:
                try:
                    chunk = chunks.get_nowait()
                except queue.Empty:
                    break
                output.append(chunk)
                parser.feed(chunk)
                if log:
                    log.write(chunk.decode("utf-8", errors="replace"))

        try:
            while proc.poll() is None:
                drain()
                # Liveness uses output/file growth, never the availability of timestamps.
                target = Path(str(args[-1]))
                current = (
                    sum(map(len, output)),
                    os.fstat(err.fileno()).st_size,
                    target.stat().st_size if target.is_file() else 0,
                )
                if current != signature:
                    signature, last_activity = current, time.monotonic()
                if job_id:
                    if get("jobs", job_id).get("cancel"):
                        raise InterruptedError("Tarefa cancelada")
                    value = None
                    if finite(duration) and duration > 0 and parser.seconds is not None:
                        value = min(99, round(parser.seconds / duration * 100, 1))
                    progress(job_id, stage, value)
                if time.monotonic() - last_activity > 900:
                    raise RuntimeError(
                        "Processo sem saída ou crescimento de arquivo por 15 minutos. Reprocesse ou confira codec/disco."
                    )
                time.sleep(0.25)
            reader.join(timeout=5)
            drain()
            err.seek(0)
            detail = err.read().decode("utf-8", errors="replace")[-8000:]
            if log:
                log.write(f"\nEXIT {proc.returncode}\nSTDERR {detail}\n")
            if proc.returncode:
                raise RuntimeError(
                    "Falha no FFmpeg/FFprobe. Verifique codec, arquivo e espaço em disco. "
                    + detail
                )
            return b"".join(output)
        except Exception:
            if log:
                log.write(traceback.format_exc())
            raise
        finally:
            if proc.poll() is None:
                proc.terminate()
                try:
                    proc.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    proc.kill()
                    proc.wait()
            if log:
                log.close()


def probe(path, audio_only=False):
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
    if not video and not audio_only:
        raise ValueError("O arquivo não possui vídeo decodificável.")
    streams = info.get("streams", [])
    primary = (video if not audio_only else None) or next(
        (s for s in streams if s.get("codec_type") == "audio"), {}
    )
    candidates = [info.get("format", {}).get("duration"), primary.get("duration")]
    tick, base = finite(primary.get("duration_ts")), ratio(primary.get("time_base"))
    candidates.append(tick * base if tick is not None and base else None)
    tag = primary.get("tags", {}).get("DURATION", "")
    try:
        h, m, s = tag.split(":")
        candidates.append(float(h) * 3600 + float(m) * 60 + float(s))
    except (ValueError, TypeError):
        pass
    duration = next(
        (v for c in candidates if (v := finite(c)) is not None and v > 0), None
    )
    if duration is None:
        raise ValueError(
            "Duração indeterminável: FFprobe não forneceu duração válida do contêiner/stream. Mídia pode estar incompleta ou corrompida."
        )
    fps = ratio(primary.get("avg_frame_rate")) or ratio(primary.get("r_frame_rate"))
    return dict(
        duration=duration,
        width=primary.get("width"),
        height=primary.get("height"),
        fps=fps,
        video_index=video["index"] if video else None,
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


def ratio(value):
    try:
        pieces = str(value).split("/")
        if len(pieces) > 2:
            return None
        n = finite(pieces[0])
        d = finite(pieces[1]) if len(pieces) == 2 else 1
        result = n / d if n is not None and d else None
        return (
            result
            if result is not None and math.isfinite(result) and result > 0
            else None
        )
    except (ValueError, ZeroDivisionError):
        return None


def validate_render(path, duration, size, audio_expected, job_id=None):
    if not Path(path).is_file() or Path(path).stat().st_size < 256:
        raise ValueError("Render ausente ou incompleto.")
    if job_id:
        progress(job_id, "Validando vídeo e áudio")
    meta = probe(path)
    if (
        abs(meta["duration"] - duration) > 0.25
        or (meta["width"], meta["height"]) != size
    ):
        raise ValueError("Render com duração ou resolução inesperada.")
    if len(meta["audio"]) != int(audio_expected):
        raise ValueError("Render com quantidade inesperada de faixas de áudio.")
    ffmpeg(
        [
            "-xerror",
            "-i",
            path,
            "-map",
            "0:v:0",
            *(["-map", "0:a:0"] if audio_expected else []),
            "-f",
            "null",
            "-",
        ],
        job_id,
        duration,
        "Validando decodificação completa",
    )
    return meta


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
