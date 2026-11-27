"""Shared composition renderer. Only image streams are duplicated; audio is mapped once."""

import textwrap
from pathlib import Path

from . import editing, media


def even(value):
    return max(2, int(value) // 2 * 2)


def wrap(text, style):
    # Width and font size use 1080x1920 design pixels in both renderer and browser.
    columns = max(3, int(1080 * style["width"] / style["size"]))
    lines = []
    for paragraph in text.split("\n"):
        lines.extend(
            textwrap.wrap(paragraph, width=columns, break_long_words=True) or [""]
        )
    # Never silently drop corrected text: overflow is split into timed events below.
    return lines


def ass_time(seconds):
    cs = max(0, round(seconds * 100))
    return f"{cs // 360000}:{cs // 6000 % 60:02}:{cs // 100 % 60:02}.{cs % 100:02}"


def ass_color(color):
    return "&H00" + color[5:7] + color[3:5] + color[1:3]


def escape(text):
    return (
        text.replace("\\", "\\\\")
        .replace("{", "\\{")
        .replace("}", "\\}")
        .replace("\n", "\\N")
    )


def ass_document(edit, start, end):
    st = edit["caption_style"]
    title = dict(edit["title_layer"])
    # Preserve all title text while fitting even deliberately narrow/large settings.
    while title["size"] > 20 and len(wrap(title["text"], title)) * title[
        "size"
    ] * 1.2 > 1920 * (1 - 2 * st["margin"]):
        title["size"] -= 1
    header = "[Script Info]\nScriptType: v4.00+\nPlayResX: 1080\nPlayResY: 1920\nWrapStyle: 2\nScaledBorderAndShadow: yes\n"
    header += "[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\n"
    for name, style in [
        ("Caption", st),
        ("Title", dict(st, **{k: title[k] for k in ("size", "color", "background")})),
    ]:
        header += f"Style: {name},{st['font']},{style['size']},{ass_color(style['color'])},{ass_color(st['highlight'])},{ass_color(st['outline_color'])},&H801A1310,-1,0,0,0,100,100,0,0,{3 if style['background'] else 1},{st['outline']},0,5,30,30,30,1\n"
    header += "[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n"
    events = []

    def event(a, b, name, text, style):
        a, b = max(a, start), min(b, end)
        if a >= b or not text.strip():
            return
        half = min(style["width"] / 2, 0.5 - st["margin"])
        x = max(st["margin"] + half, min(1 - st["margin"] - half, style["x"]))
        half_height = min(
            0.45, (text.count("\\N") + 1) * style["size"] * 1.2 / 2 / 1920
        )
        y = max(
            st["margin"] + half_height, min(1 - st["margin"] - half_height, style["y"])
        )
        pos = f"{{\\an5\\pos({round(x * 1080)},{round(y * 1920)})}}"
        events.append(
            f"Dialogue: {1 if name == 'Title' else 0},{ass_time(a - start)},{ass_time(b - start)},{name},,0,0,0,,{pos}{text}\n"
        )

    for block in edit["captions"]:
        lines = wrap(block["text"], st)
        groups = [lines[i : i + st["lines"]] for i in range(0, len(lines), st["lines"])]
        karaoke = (
            st["karaoke"]
            and block.get("word_valid")
            and block.get("words")
            and sum(len(line.split()) for line in lines) == len(block.get("words", []))
        )
        if karaoke:
            words = block["words"]
            boundaries = sorted(
                {max(start, block["start"]), min(end, block["end"])}
                | {w[k] for w in words for k in ("start", "end") if start < w[k] < end}
            )
            for a, b in zip(boundaries, boundaries[1:]):
                if a < block["start"] or b > block["end"]:
                    continue
                parts = []
                mid = (a + b) / 2
                active = max(
                    [i for i, w in enumerate(words) if w["start"] <= mid] or [0]
                )
                offset = 0
                chosen = groups[0]
                for group in groups:
                    length = sum(len(line.split()) for line in group)
                    if offset <= active < offset + length:
                        chosen = group
                        break
                    offset += length
                group_words = words[
                    offset : offset + sum(len(line.split()) for line in chosen)
                ]
                breaks = set()
                count = 0
                for line in chosen[:-1]:
                    count += len(line.split())
                    breaks.add(count)
                for index, w in enumerate(group_words):
                    color = (
                        st["highlight"]
                        if w["start"] <= (a + b) / 2 < w["end"]
                        else st["color"]
                    )
                    parts.append(
                        ("\\N" if index in breaks else " " if index else "")
                        + f"{{\\c{ass_color(color)}&}}"
                        + escape(w["word"].strip())
                    )
                # Word-preserving line wrapping is approximated in browser; render is authoritative.
                text = "".join(parts).strip()
                event(a, b, "Caption", text, st)
        else:
            for i, group in enumerate(groups):
                a = block["start"] + (block["end"] - block["start"]) * i / max(
                    1, len(groups)
                )
                b = block["start"] + (block["end"] - block["start"]) * (i + 1) / max(
                    1, len(groups)
                )
                event(a, b, "Caption", escape("\n".join(group)), st)
    if title["enabled"]:
        title_style = dict(st, **title)
        event(
            title["start"],
            title["end"],
            "Title",
            escape("\n".join(wrap(title["text"], title_style))),
            title_style,
        )
    return header + "".join(events)


def graph(project, edit, subtitles=None, width=1080, height=1920):
    layout = edit["layout"]
    boxes = editing.frames(layout)
    source = f"0:{project['meta']['video_index']}"
    filters = (
        [
            f"[{source}]split={len(boxes)}"
            + "".join(f"[src{i}]" for i in range(len(boxes)))
        ]
        if len(boxes) > 1
        else [f"[{source}]null[src0]"]
    )
    labels = []
    for i, (kind, box) in enumerate(boxes):
        region = layout.get(kind)
        if region is None:
            raise ValueError(
                "Selecione manualmente a região da webcam no vídeo original antes de renderizar este template."
            )
        sw, sh = project["meta"]["width"], project["meta"]["height"]
        x, y = (
            even(region["x"] * sw) if region["x"] else 0,
            even(region["y"] * sh) if region["y"] else 0,
        )
        cw, ch = even(region["w"] * sw), even(region["h"] * sh)
        cw, ch = min(cw, sw - x), min(ch, sh - y)
        fw, fh = even(box["w"] * width), even(box["h"] * height)
        fit = (
            "cover"
            if layout["kind"] == "fill"
            else "contain"
            if layout["kind"] in ("fit", "title")
            else region["fit"]
        )
        scale = f"scale={fw}:{fh}:force_original_aspect_ratio={'increase' if fit == 'cover' else 'decrease'}:force_divisible_by=2"
        if layout["kind"] == "fill":
            # Zoom first, then pan over all surplus pixels, identical to browser projection.
            scale += f",scale=trunc(iw*{layout['zoom']}/2)*2:trunc(ih*{layout['zoom']}/2)*2,crop={fw}:{fh}:(iw-ow)*{layout['pan_x']}:(ih-oh)*{layout['pan_y']}"
        elif fit == "cover":
            scale += f",crop={fw}:{fh}:(iw-ow)/2:(ih-oh)/2"
        else:
            scale += (
                f",pad={fw}:{fh}:(ow-iw)/2:(oh-ih)/2:color=0x{layout['background'][1:]}"
            )
        filters.append(f"[src{i}]crop={cw}:{ch}:{x}:{y},{scale},setsar=1[r{i}]")
        labels.append(f"[r{i}]")
    if len(boxes) > 1:
        # Frames cover the canvas exactly, with the even rounding remainder assigned below.
        filters.append(
            "".join(labels)
            + f"vstack=inputs={len(boxes)},scale={width}:{height}[composed]"
        )
    else:
        filters.append(
            "[r0]"
            + (
                f"pad={width}:{height}:0:{round(boxes[0][1]['y'] * height)}:color=0x{layout['background'][1:]}"
                if layout["kind"] == "title"
                else "null"
            )
            + "[composed]"
        )
    if subtitles:
        path = Path(subtitles).as_posix().replace(":", "\\:").replace("'", "'\\\\''")
        filters.append(f"[composed]ass=filename='{path}'[outv]")
    else:
        filters.append("[composed]null[outv]")
    return ";".join(filters)


def render(project, cut, edit, path, job_id=None, short=False, burn=True):
    start, end = (
        cut["start"],
        min(cut["end"], cut["start"] + 5) if short else cut["end"],
    )
    ass = Path(path).with_suffix(".ass")
    ass.write_text(ass_document(edit, start, end), encoding="utf-8")
    track = project.get("audio_settings", {}).get(
        "output_track", project.get("preview_track")
    )
    media.validate_track(project["meta"], track, optional=True)
    args = [
        "-ss",
        start,
        "-i",
        project["source"],
        "-t",
        end - start,
        "-filter_complex",
        graph(project, edit, ass if burn else None),
        "-map",
        "[outv]",
    ]
    args += (
        ["-map", f"0:{track}", "-c:a", "aac", "-b:a", "192k"]
        if track is not None
        else ["-an"]
    )
    media.ffmpeg(
        [
            *args,
            "-c:v",
            "libx264",
            "-preset",
            "veryfast" if short else "fast",
            "-crf",
            "22" if short else "20",
            "-pix_fmt",
            "yuv420p",
            "-movflags",
            "+faststart",
            path,
        ],
        job_id,
        end - start,
        "Renderizando prévia fiel" if short else "Exportando composição revisada",
    )
    return media.probe(path)
