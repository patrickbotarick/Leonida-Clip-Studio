"""Public, single-video yt-dlp imports; no browser cookies, login or shell input."""

import hashlib
import re
import shutil
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from . import media
from .store import get, progress, project_dir, put


def canonical_url(url):
    p = urlparse(url.strip())
    if (
        p.scheme not in ("https", "http")
        or p.username
        or p.password
        or p.port not in (None, 80, 443)
    ):
        raise ValueError("Use um link HTTP/HTTPS público do YouTube.")
    host = (p.hostname or "").lower()
    if host == "youtu.be":
        video = p.path.strip("/")
    elif host in ("youtube.com", "www.youtube.com", "m.youtube.com"):
        parts = p.path.strip("/").split("/")
        video = (
            parse_qs(p.query).get("v", [""])[0]
            if p.path == "/watch"
            else parts[1]
            if len(parts) == 2 and parts[0] in ("shorts", "live", "embed")
            else ""
        )
    else:
        raise ValueError("Somente URLs de vídeos individuais do YouTube são aceitas.")
    if not re.fullmatch(r"[A-Za-z0-9_-]{11}", video):
        raise ValueError(
            "O link não contém um ID de vídeo válido; playlists não são importadas."
        )
    return "https://www.youtube.com/watch?v=" + video, video


def options(quality="1080"):
    cap = f"[height<={quality}]" if quality in ("720", "1080") else ""
    return dict(
        noplaylist=True,
        quiet=True,
        no_warnings=True,
        socket_timeout=20,
        retries=2,
        js_runtimes={"node": {"path": shutil.which("node") or "node"}},
        remote_components=set(),
        format=f"bestvideo{cap}+bestaudio/best{cap}",
        merge_output_format="mkv",
        ffmpeg_location=media.binary("ffmpeg"),
        cachedir=False,
        restrictfilenames=True,
    )


def public_video(info):
    if info.get("is_live") or info.get("live_status") in ("is_live", "is_upcoming"):
        raise ValueError(
            "Lives em andamento ou agendadas não são suportadas; use vídeo público ou live encerrada."
        )
    if info.get("_type") in ("playlist", "multi_video") or not info.get("duration"):
        raise ValueError(
            "Não foi possível obter um vídeo individual com duração definida."
        )


def info(url, quality, job_id):
    import yt_dlp

    address, video_id = canonical_url(url)
    progress(job_id, "Consultando link")
    with yt_dlp.YoutubeDL(options(quality)) as downloader:
        data = downloader.extract_info(address, download=False)
    public_video(data)
    selected = data.get("requested_formats") or [data]
    sizes = [f.get("filesize") or f.get("filesize_approx") for f in selected]
    thumb = data.get("thumbnail", "")
    if urlparse(thumb).hostname not in ("i.ytimg.com", "img.youtube.com"):
        thumb = ""
    return dict(
        url=address,
        video_id=video_id,
        title=data.get("title", video_id),
        duration=data["duration"],
        channel=data.get("channel") or data.get("uploader"),
        thumbnail=thumb,
        quality=quality,
        estimated_bytes=sum(sizes) if all(sizes) else None,
    )


def digest(path):
    h = hashlib.sha256()
    with Path(path).open("rb") as handle:
        for chunk in iter(lambda: handle.read(4 * 1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def valid_cache(project, quality):
    cache = project.get("youtube_complete")
    if not cache or cache.get("quality") != quality:
        return None
    path = project_dir(project["id"]) / cache["name"]
    if (
        path.resolve().parent != project_dir(project["id"])
        or not path.is_file()
        or path.stat().st_size != cache["size"]
    ):
        return None
    if digest(path) != cache["sha256"]:
        return None
    media.probe(path)
    return path


def download(project, config, job_id, directory=None, persist=True):
    import yt_dlp

    quality = config["quality"]
    existing = valid_cache(project, quality)
    if existing:
        return existing
    url, _ = canonical_url(project["youtube_info"]["url"])
    directory = Path(directory) if directory is not None else project_dir(project["id"])
    directory.mkdir(parents=True, exist_ok=True)

    def hook(data):
        if get("jobs", job_id).get("cancel"):
            raise InterruptedError(
                "Download cancelado; arquivos parciais poderão ser retomados pelo yt-dlp."
            )
        total = data.get("total_bytes") or data.get("total_bytes_estimate")
        done = data.get("downloaded_bytes", 0)
        progress(
            job_id,
            "Baixando · arquivo atual"
            if data["status"] == "downloading"
            else "Unindo mídia",
            round(min(99, done / total * 100), 1)
            if total and data["status"] == "downloading"
            else None,
        )
        job = get("jobs", job_id)
        job.update(
            speed_bps=data.get("speed"),
            eta_seconds=data.get("eta"),
            downloaded_bytes=done,
            total_bytes=total,
        )
        put("jobs", job)
        if shutil.disk_usage(directory).free < 128 * 1024 * 1024:
            raise ValueError("Espaço insuficiente para completar o download.")

    opts = options(quality) | dict(
        outtmpl=str(directory / f"youtube-{quality}.%(ext)s"),
        progress_hooks=[hook],
        postprocessor_hooks=[lambda d: progress(job_id, "Unindo mídia")],
        continuedl=True,
        overwrites=False,
    )
    with yt_dlp.YoutubeDL(opts) as downloader:
        result = downloader.extract_info(url, download=True)
    public_video(result)
    # Merger can change container extension. Only accept a completed local file.
    paths = list(directory.glob(f"youtube-{quality}.*"))
    paths = [
        p
        for p in paths
        if p.suffix.lower() in (".mp4", ".mkv", ".webm", ".mov") and p.is_file()
    ]
    if not paths:
        raise ValueError("Download terminou sem um arquivo de vídeo completo.")
    path = max(paths, key=lambda p: p.stat().st_mtime)
    media.probe(path)
    project["youtube_complete"] = dict(
        name=path.name, size=path.stat().st_size, sha256=digest(path), quality=quality
    )
    if persist:
        put("projects", project)
    return path
