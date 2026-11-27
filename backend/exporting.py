import csv
import json
import math

from . import media, editing, rendering
from .store import project_dir, put, get, progress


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
        c
        for c in project.get("suggestions", [])
        if c["id"] in config["ids"] and c["status"] == "approved"
    ]
    if not chosen or len(chosen) != len(set(config["ids"])):
        raise ValueError("Selecione somente cortes aprovados existentes.")
    track = config.get("output_track")
    media.validate_track(project["meta"], track, optional=True)
    folder = project_dir(project["id"]) / "exports" / job_id
    folder.mkdir(parents=True, exist_ok=True)
    result = dict(job_id=job_id, files=[], cuts=[], errors=[], complete=False)

    def publish():
        result["files"] = [
            p.name
            for p in folder.iterdir()
            if p.is_file() and ".partial." not in p.name
        ]
        (folder / "projeto.json").write_text(
            json.dumps(
                dict(
                    project=project["name"],
                    project_id=project["id"],
                    output_track=track,
                    mode=config["mode"],
                    cuts=result["cuts"],
                    errors=result["errors"],
                ),
                ensure_ascii=False,
                indent=2,
            ),
            encoding="utf-8",
        )
        if "projeto.json" not in result["files"]:
            result["files"].append("projeto.json")
        saved = get("projects", project["id"])
        saved["exports"] = [
            e for e in saved.get("exports", []) if e["job_id"] != job_id
        ] + [result]
        put("projects", saved)

    try:
        for number, cut in enumerate(chosen, 1):
            progress(job_id, f"Exportando clipe {number}/{len(chosen)}")
            stem = f"corte-{number:02}"
            try:
                start, end = cut["start"], cut["end"]
                if (
                    not all(math.isfinite(v) for v in (start, end))
                    or not 0 <= start < end <= project["meta"]["duration"]
                ):
                    raise ValueError("Limites revisados inválidos.")
                edit = editing.document(project, cut)
                sub = folder / (stem + ".srt")
                captions = edit['captions'] if config.get('use_edit',True) else project.get('segments',[])
                sub.write_text(srt(captions, start, end), encoding="utf-8")
                temp = folder / (stem + ".partial.mp4")
                if (
                    config.get("use_edit", True)
                    and config["mode"] != "horizontal"
                ):
                    if not cut.get('edit') and config['mode']=='vertical-crop':
                        edit['layout'].update(kind='fill',pan_x=config.get('crop_x',.5))
                    output_project = {
                        **project,
                        "audio_settings": {
                            **project.get("audio_settings", {}),
                            "output_track": track,
                        },
                    }
                    meta = rendering.render(
                        output_project,
                        cut,
                        edit,
                        temp,
                        job_id,
                        burn=config.get("burn_subtitles", True),
                    )
                else:
                    vf = video_filter(config["mode"], config.get("crop_x", 0.5))
                    if config.get("burn_subtitles"):
                        path = (
                            sub.as_posix().replace(":", "\\:").replace("'", "'\\\\''")
                        )
                        vf += f",subtitles=filename='{path}':force_style='FontName=Arial,FontSize=18,PrimaryColour=&H00FFFFFF,OutlineColour=&H001A1310,BorderStyle=3,Outline=1,MarginV=60'"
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
                        f"Exportando clipe {number}/{len(chosen)}",
                    )
                    meta = media.probe(temp)
                if abs(meta["duration"] - (end - start)) > 0.2 or len(
                    meta["audio"]
                ) != (0 if track is None else 1):
                    raise ValueError(
                        "Render não passou na validação de duração/faixa única."
                    )
                if config["mode"] != "horizontal" and (
                    meta["width"],
                    meta["height"],
                ) != (1080, 1920):
                    raise ValueError(
                        "Render não passou na validação de resolução vertical."
                    )
                temp.replace(folder / (stem + ".mp4"))
                ass = temp.with_suffix(".ass")
                if ass.exists():
                    ass.replace(folder / (stem + ".ass"))
                result["cuts"].append(
                    {k: v for k, v in cut.items() if k != "history"}
                    | dict(
                        duration=end - start,
                        mp4=stem + ".mp4",
                        srt=stem + ".srt",
                        edit=edit,
                        status="success",
                    )
                )
            except InterruptedError:
                raise
            except Exception as exc:
                result["errors"].append(
                    dict(cut_id=cut["id"], title=cut["title"], error=str(exc)[:1500])
                )
            finally:
                publish()
        with (folder / "intervalos.csv").open(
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

            def safe(value):
                text = str(value)
                return (
                    "'" + text
                    if text.lstrip().startswith(("=", "+", "-", "@"))
                    else text
                )

            for c in result["cuts"]:
                writer.writerow(
                    [
                        safe(c["title"]),
                        c["start"],
                        c["end"],
                        c["duration"],
                        c["method"],
                        safe(c["rationale"]),
                    ]
                )
        result["complete"] = True
    finally:
        publish()
    return result
