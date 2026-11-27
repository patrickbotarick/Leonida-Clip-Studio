import csv
import json
import math

from . import media
from .store import project_dir


def timestamp(seconds):
    ms = max(0, round(seconds * 1000))
    return (
        f"{ms // 3600000:02}:{ms // 60000 % 60:02}:{ms // 1000 % 60:02},{ms % 1000:03}"
    )


def srt(segments, start, end):
    output = []
    for s in segments:
        left, right = max(start, s["start"]), min(end, s["end"])
        if left < right and s["text"].strip():
            # Cropped segments use words when original text has not been edited.
            text = s["text"]
            if (
                (s["start"] < start or s["end"] > end)
                and s.get("words")
                and not s.get("edited")
            ):
                text = "".join(
                    w["word"]
                    for w in s["words"]
                    if w["end"] > start and w["start"] < end
                ).strip()
            output.append(
                f"{len(output) + 1}\n{timestamp(left - start)} --> {timestamp(right - start)}\n{text.strip()}\n"
            )
    return "\n".join(output)


def video_filter(mode, crop_x=0.5):
    if mode == "horizontal":
        return "scale=trunc(iw/2)*2:trunc(ih/2)*2,setsar=1"
    if mode == "vertical-fit":
        return "scale=1080:1920:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=1080:1920:(ow-iw)/2:(oh-ih)/2:color=0x10131A,setsar=1"
    if mode == "vertical-crop":
        return f"scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920:(iw-ow)*{crop_x}:((ih-oh)/2),setsar=1"
    raise ValueError("Formato de exportação inválido")


def export(project, config, job_id):
    chosen = [
        s
        for s in project.get("suggestions", [])
        if s["id"] in config["ids"] and s["status"] == "approved"
    ]
    if not chosen or len(chosen) != len(set(config["ids"])):
        raise ValueError("Selecione somente cortes aprovados existentes.")
    track = config.get("output_track")
    media.validate_track(project["meta"], track, optional=True)
    directory = project_dir(project["id"]) / "exports" / job_id
    directory.mkdir(parents=True, exist_ok=True)
    manifest = []
    for n, cut in enumerate(chosen, 1):
        start, end = cut["start"], cut["end"]
        if (
            not all(math.isfinite(v) for v in (start, end))
            or not 0 <= start < end <= project["meta"]["duration"]
        ):
            raise ValueError("Limites revisados inválidos")
        stem = f"corte-{n:02}"
        sub = directory / (stem + ".srt")
        sub.write_text(srt(project.get("segments", []), start, end), encoding="utf-8")
        vf = video_filter(config["mode"], config.get("crop_x", 0.5))
        if config.get("burn_subtitles"):
            filters = media.run(
                [media.binary("ffmpeg"), "-hide_banner", "-filters"]
            ).decode(errors="replace")
            if "subtitles" not in filters:
                raise ValueError(
                    "Este FFmpeg não oferece libass/subtitles; desmarque legenda incorporada."
                )
            # FFmpeg filter grammar differs from command-line argument escaping.
            escaped = (
                sub.as_posix()
                .replace("\\", "/")
                .replace(":", "\\:")
                .replace("'", "'\\\\''")
            )
            vf += f",subtitles=filename='{escaped}':force_style='FontName=Arial,FontSize=18,PrimaryColour=&H00FFFFFF,OutlineColour=&H001A1310,BorderStyle=3,Outline=1,Shadow=0,MarginV=60,MarginL=50,MarginR=50'"
        args = [
            "-ss",
            start,
            "-i",
            project["source"],
            "-t",
            end - start,
            "-map",
            f"0:{project['meta']['video_index']}",
        ]
        args += (
            ["-map", f"0:{track}", "-c:a", "aac", "-b:a", "192k"]
            if track is not None
            else ["-an"]
        )
        temp = directory / (stem + ".partial.mp4")
        media.ffmpeg(
            [
                *args,
                "-vf",
                vf,
                "-c:v",
                "libx264",
                "-preset",
                "fast",
                "-crf",
                "20",
                "-pix_fmt",
                "yuv420p",
                "-movflags",
                "+faststart",
                temp,
            ],
            job_id,
            end - start,
            f"Exportando corte {n}/{len(chosen)}",
        )
        temp.replace(directory / (stem + ".mp4"))
        manifest.append(
            {**cut, "duration": end - start, "mp4": stem + ".mp4", "srt": stem + ".srt"}
        )
    (directory / "projeto.json").write_text(
        json.dumps(
            dict(
                project=project["name"],
                project_id=project["id"],
                output_track=track,
                mode=config["mode"],
                crop_x=config.get("crop_x"),
                cuts=manifest,
            ),
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )
    with (directory / "intervalos.csv").open(
        "w", newline="", encoding="utf-8-sig"
    ) as handle:
        writer = csv.writer(handle)
        writer.writerow(
            [
                "titulo",
                "inicio_original_s",
                "fim_original_s",
                "duracao_s",
                "metodo",
                "justificativa",
            ]
        )
        for cut in manifest:
            # Prevent spreadsheet formula execution in user/model supplied text.
            def safe(value):
                text = str(value)
                return (
                    "'" + text
                    if text.lstrip().startswith(("=", "+", "-", "@"))
                    else text
                )

            writer.writerow(
                [
                    safe(cut["title"]),
                    cut["start"],
                    cut["end"],
                    cut["duration"],
                    cut["method"],
                    safe(cut["rationale"]),
                ]
            )
    return dict(
        job_id=job_id,
        files=[
            p.name
            for p in directory.iterdir()
            if p.is_file() and ".partial." not in p.name
        ],
    )
