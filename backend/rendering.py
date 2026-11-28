"""Shared composition renderer. Only image streams are duplicated; audio is mapped once."""

import textwrap
from pathlib import Path

from . import editing, media, assets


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
        alpha = round(255 * (1 - st.get("background_opacity", 1)))
        outline_color = (
            f"&H{alpha:02X}1A1310"
            if style["background"]
            else ass_color(st["outline_color"])
        )
        header += f"Style: {name},{st['font']},{style['size']},{ass_color(style['color'])},{ass_color(st['highlight'])},{outline_color},&H{alpha:02X}1A1310,0,0,0,0,100,100,0,0,{3 if style['background'] else 1},{st['outline']},0,5,30,30,30,1\n"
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
        animation = ""
        if name == "Caption":
            mode = st.get("animation", "none")
            ms = min(
                round(st.get("animation_duration", 0.18) * 1000),
                max(1, round((b - a) * 500)),
            )
            intensity = st.get("animation_intensity", 0.5)
            if mode == "fade":
                animation = f"\\fad({ms},{ms})"
            elif mode == "pop":
                scale = round(100 - 15 * intensity)
                animation = f"\\fscx{scale}\\fscy{scale}\\t(0,{ms},\\fscx100\\fscy100)"
            elif mode == "rise":
                animation = f"\\move({round(x * 1080)},{round(y * 1920 + 50 * intensity)},{round(x * 1080)},{round(y * 1920)},0,{ms})"
        position = (
            ""
            if name == "Caption" and st.get("animation") == "rise"
            else f"\\pos({round(x * 1080)},{round(y * 1920)})"
        )
        pos = f"{{\\an5{position}{animation}}}"
        events.append(
            f"Dialogue: {1 if name == 'Title' else 0},{ass_time(a - start)},{ass_time(b - start)},{name},,0,0,0,,{pos}{text}\n"
        )

    for block in edit["captions"]:
        lines = wrap(block["text"], st)
        groups = [lines[i : i + st["lines"]] for i in range(0, len(lines), st["lines"])]
        karaoke = (
            st["karaoke"]
            and st.get("animation", "none") == "none"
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


def graph(
    project, edit, subtitles=None, width=1080, height=1920, extra_index=None, offset=0
):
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
    filters.append("[composed]setsar=1[squarepixels]")
    indices = (
        extra_index
        if isinstance(extra_index, dict)
        else ({"legacy": extra_index} if extra_index is not None else {})
    )
    tracks = {t["id"]: i for i, t in enumerate(edit.get("tracks", []))}
    layers = sorted(
        edit.get("elements", []), key=lambda e: tracks.get(e["track_id"], 0)
    )
    if not layers and edit.get("extra_video"):
        layers = [
            dict(edit["extra_video"], id="legacy", track_id="legacy", visible=True)
        ]
    visible_tracks = {t["id"]: t["visible"] for t in edit.get("tracks", [])}
    previous = "squarepixels"
    for i, layer in enumerate(layers):
        if (
            not layer.get("visible", True)
            or not visible_tracks.get(layer["track_id"], True)
            or layer["id"] not in indices
        ):
            continue
        index = indices[layer["id"]]
        w, h = even(width * layer["w"]), even(height * layer["h"])
        fit = layer["fit"]
        transform = f"format=rgba,scale={w}:{h}:force_original_aspect_ratio={'increase' if fit == 'cover' else 'decrease'}:force_divisible_by=2"
        transform += (
            f",crop={w}:{h}"
            if fit == "cover"
            else f",pad={w}:{h}:(ow-iw)/2:(oh-ih)/2:color=black@0"
        )
        begin = layer["clip_start"] - offset
        length = layer["duration"]
        filters.append(
            f"[{index}:v:0]trim=duration={length},setpts=PTS-STARTPTS+({begin})/TB,{transform},setsar=1[extra{i}]"
        )
        filters.append(
            f"[{previous}][extra{i}]overlay=x={round(layer['x'] * width)}:y={round(layer['y'] * height)}:enable='gte(t,{begin})*lt(t,{begin + length})':eof_action=pass:repeatlast=0[stack{i}]"
        )
        previous = f"stack{i}"
    filters.append(f"[{previous}]null[layered]")
    if subtitles:
        path = Path(subtitles).as_posix().replace(":", "\\:").replace("'", "'\\\\''")
        fontdir = (
            assets.font_file(project, edit["caption_style"]["font"])
            .parent.as_posix()
            .replace(":", "\\:")
            .replace("'", "'\\\\''")
        )
        filters.append(f"[layered]ass=filename='{path}':fontsdir='{fontdir}'[outv]")
    else:
        filters.append("[layered]null[outv]")
    return ";".join(filters)


def audio_graph(project, edit, track, inputs, duration, offset=0):
    filters = []
    labels = []
    settings = edit.get("source_audio", {"volume": 1, "muted": False})
    if track is not None:
        gain = 0 if settings["muted"] else settings["volume"]
        filters.append(
            f"[0:{track}]asetpts=PTS-STARTPTS,volume={gain},apad,atrim=duration={duration}[originalaudio]"
        )
        labels.append("[originalaudio]")
    for key, index in inputs.items():
        layer = (
            edit["music"]
            if key == "music"
            else next(e for e in edit.get("elements", []) if e["id"] == key)
        )
        entry = next(
            a for a in project.get("assets", []) if a["id"] == layer["asset_id"]
        )
        a, _ = assets.asset(project, layer["asset_id"], entry["kind"])
        if not a["meta"]["audio"] or key != "music" and not layer["audio_enabled"]:
            continue
        available = a["meta"]["duration"] - layer["source_start"]
        length = (
            layer["duration"]
            if layer.get("loop")
            else min(layer["duration"], available)
        )
        chain = f"[{index}:a:0]asetpts=PTS-STARTPTS,aresample=48000"
        if layer.get("loop"):
            chain += f",aloop=loop=-1:size={max(1, round(available * 48000))}"
        chain += f",atrim=duration={length},volume={layer['volume']}"
        if key == "music":
            fadein = min(layer["fade_in"], length)
            fadeout = min(layer["fade_out"], length)
            if fadein:
                chain += f",afade=t=in:st=0:d={fadein}"
            if fadeout:
                chain += f",afade=t=out:st={max(0, length - fadeout)}:d={fadeout}"
        chain += f",adelay={round(layer['clip_start'] * 1000)}:all=1,apad,atrim=start={offset}:duration={duration},asetpts=PTS-STARTPTS[a{index}audio]"
        filters.append(chain)
        labels.append(f"[a{index}audio]")
    if not labels:
        return "", False
    filters.append(
        "".join(labels)
        + f"amix=inputs={len(labels)}:duration=longest:normalize=0:dropout_transition=0,alimiter=limit=0.95:level=0:latency=1,atrim=duration={duration}[outa]"
    )
    return ";".join(filters), True


def render(
    project,
    cut,
    edit,
    path,
    job_id=None,
    short=False,
    burn=True,
    offset=0,
    horizontal=False,
):
    edit = editing.Edit.model_validate(edit).model_dump()
    assets.validate(project, edit, check_font=burn)
    offset = (
        max(0, min(offset, max(0, cut["end"] - cut["start"] - 0.1))) if short else 0
    )
    start, end = (
        cut["start"] + offset,
        min(cut["end"], cut["start"] + offset + 5) if short else cut["end"],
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
    ]
    inputs = {}
    visible_tracks = {t["id"]: t["visible"] for t in edit["tracks"]}
    layers = [("music", edit.get("music"))] + [
        (e["id"], e)
        for e in edit["elements"]
        if e["visible"] and visible_tracks.get(e["track_id"], True)
    ]
    for key, layer in layers:
        if layer:
            entry = next(
                a for a in project.get("assets", []) if a["id"] == layer["asset_id"]
            )
            _, source = assets.asset(project, layer["asset_id"], entry["kind"])
            inputs[key] = len(inputs) + 1
            if entry["kind"] == "image":
                args += ["-loop", "1", "-framerate", "25", "-i", source]
            else:
                args += ["-ss", layer["source_start"], "-i", source]
    width, height = (
        (even(project["meta"]["width"]), even(project["meta"]["height"]))
        if horizontal
        else (1080, 1920)
    )
    if horizontal:
        edit["layout"] = editing.Layout().model_dump()
    vf = graph(
        project,
        edit,
        ass if burn else None,
        width,
        height,
        {k: v for k, v in inputs.items() if k != "music"},
        offset,
    )
    af, has_audio = audio_graph(project, edit, track, inputs, end - start, offset)
    args += [
        "-t",
        end - start,
        "-filter_complex",
        vf + (";" + af if af else ""),
        "-map",
        "[outv]",
    ]
    args += ["-map", "[outa]", "-c:a", "aac", "-b:a", "192k"] if has_audio else ["-an"]
    media.ffmpeg(
        [
            *args,
            "-loglevel",
            "verbose",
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
        "Renderizando prévia fiel" if short else "Renderizando composição revisada",
    )
    return media.probe(path)
