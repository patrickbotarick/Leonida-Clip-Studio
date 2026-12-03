"""Shared composition renderer. Only image streams are duplicated; audio is mapped once."""

import copy
from . import caption_layout
from pathlib import Path

from . import editing, media, assets


def even(value):
    return max(2, int(value) // 2 * 2)


def wrap(text, style):
    from PIL import ImageFont

    font = ImageFont.truetype(
        str(
            assets.styled_font(
                {},
                dict(
                    font=style.get("font", "Arial"),
                    bold=style.get("bold", False),
                    italic=style.get("italic", False),
                ),
            )
        ),
        style["size"],
    )
    limit = 1080 * style["width"] - 2 * (
        style.get("padding_x", 14) + style.get("outline", 3) + 3
    )
    result = []
    for paragraph in text.split("\n"):
        line = ""
        for word in paragraph.split():
            candidate = (line + " " + word).strip()
            if line and font.getlength(candidate) > limit:
                result.append(line)
                line = word
            else:
                line = candidate
        if line:
            result.append(line)
    return result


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


def ass_document(edit, start, end, project=None):
    edit = editing.Edit.model_validate(edit).model_dump()
    st = edit["caption_style"]
    title = dict(edit["title_layer"])
    header = "[Script Info]\nScriptType: v4.00+\nPlayResX: 1080\nPlayResY: 1920\nWrapStyle: 2\nScaledBorderAndShadow: yes\n"
    header += "[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\n"
    for name, style in [
        ("Caption", st),
        ("Title", dict(st, **{k: title[k] for k in ("size", "color", "background")})),
    ]:
        alpha = round(255 * (1 - st.get("background_opacity", 1)))
        title_box = name == "Title" and style["background"]
        outline_color = (
            f"&H{alpha:02X}1A1310" if title_box else ass_color(st["outline_color"])
        )
        header += f"Style: {name},{st['font']},{style['size']},{ass_color(style['color'])},{ass_color(st['highlight'])},{outline_color},&H{alpha:02X}1A1310,0,0,0,0,100,100,0,0,{3 if title_box else 1},{st['outline']},0,5,30,30,30,1\n"
    header += "[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n"
    events = []

    planned = caption_layout.plan(project or {}, edit)
    if planned["warnings"]:
        raise ValueError(" ".join(planned["warnings"]))

    def drawing(
        a,
        b,
        path,
        x,
        y,
        color,
        opacity=1,
        border=0,
        border_color="#10131A",
        layer=0,
        animation="",
    ):
        a, b = max(a, start), min(b, end)
        if a >= b:
            return
        alpha = round(255 * (1 - opacity))
        tag = f"{{\\an7\\pos({x:.3f},{y:.3f})\\p1\\bord{border}\\shad0\\1c{ass_color(color)}&\\3c{ass_color(border_color)}&\\1a&H{alpha:02X}&\\3a&H{alpha:02X}&{animation}}}"
        tag = motion(tag[:-1], x, y, box, phase, st, b - a) + "}"
        events.append(
            f"Dialogue: {layer},{ass_time(a - start)},{ass_time(b - start)},Caption,,0,0,0,,{tag}{path}{{\\p0}}\n"
        )

    def motion(tag, x, y, box, phase, style, duration):
        effect = (
            style.get("animation_in" if phase == "in" else "animation_out", "none")
            if phase != "middle"
            else "none"
        )
        ms = max(1, round(duration * 1000))
        if effect.startswith("slide"):
            dx = style.get("animation_distance", 100) * (
                -1 if effect == "slide-left" else 1
            )
            left, right = (x + dx, x) if phase == "in" else (x, x + dx)
            import re

            tag = re.sub(
                r"\\pos\([^)]*\)",
                lambda _: f"\\move({left:.3f},{y:.3f},{right:.3f},{y:.3f},0,{ms})",
                tag,
            )
        if effect.startswith("mask"):
            l, t, r, b = (
                box["x"] - 16,
                box["y"] - 16,
                box["x"] + box["w"] + 16,
                box["y"] + box["h"] + 16,
            )
            full = f"{l:.3f},{t:.3f},{r:.3f},{b:.3f}"
            edge = l if effect == "mask-left" else r
            empty = f"{edge:.3f},{t:.3f},{edge:.3f},{b:.3f}"
            first, last = (empty, full) if phase == "in" else (full, empty)
            tag += f"\\clip({first})\\t(0,{ms},\\clip({last}))"
        return tag

    from .vectors import shape_path

    phases = []
    text_styles={'text:'+t['id']:t for t in edit.get('texts',[])}
    def page_style(page):
        return text_styles.get(page['block_id'], title if page['block_id']=='title' else edit['caption_style'])
    for original in planned["pages"] + planned.get("title_pages", []) + planned.get('text_pages',[]):
        style = page_style(original)
        if (
            style.get("animation_in", "none") != "none"
            or style.get("animation_out", "none") != "none"
        ):
            d = min(
                style["animation_duration"], (original["end"] - original["start"]) / 2
            )
            for a, b, phase in [
                (original["start"], original["start"] + d, "in"),
                (original["start"] + d, original["end"] - d, "middle"),
                (original["end"] - d, original["end"], "out"),
            ]:
                if b > a:
                    phases.append((dict(original, start=a, end=b), phase))
        else:
            phases.append((original, "middle"))
    for page, phase in phases:
        st = page_style(page)
        a, b = page["start"], page["end"]
        if b <= start or a >= end:
            continue
        box = page["box"]
        mode = st["animation"]
        ms = min(round(st["animation_duration"] * 1000), round((b - a) * 500))
        animation = f"\\fad({ms},{ms})" if mode == "fade" else ""
        kind = st["box_kind"]
        if kind != "none":
            drawing(
                a,
                b,
                shape_path(
                    box["w"],
                    box["h"],
                    "rectangle",
                    st["radius"] if kind == "rounded" else 0,
                ),
                box["x"],
                box["y"],
                st["box_color"],
                st["background_opacity"],
                st["box_border"],
                st["box_border_color"],
                10,
                animation,
            )
        for row, line in enumerate(page["lines"]):
            top = (
                box["y"]
                + box["h"] / 2
                + (row - (len(page["lines"]) - 1) / 2) * page["line_height"]
                - page["font_size"] * 0.6
            )
            boundaries = (
                sorted(
                    {a, b}
                    | {
                        w[k]
                        for w in line["words"]
                        for k in ("start", "end")
                        if a < w[k] < b
                    }
                )
                if st["karaoke"]
                and mode == "none"
                and st.get("animation_in", "none") == "none"
                and st.get("animation_out", "none") == "none"
                and not page["approximate"]
                else [a, b]
            )
            for left, right in zip(boundaries, boundaries[1:]):
                if right <= start or left >= end:
                    continue
                text = escape(line["text"])
                if len(boundaries) > 2:
                    text = " ".join(
                        f"{{\\c{ass_color(st['highlight'] if w['start'] <= (left + right) / 2 < w['end'] else st['color'])}&}}"
                        + escape(w["text"])
                        for w in line["words"]
                    )
                tag = f"\\fn{st['font']}\\c{ass_color(st['color'])}&\\an7\\pos({line['x']:.3f},{top:.3f})\\fs{page['font_size']}\\fsp{st['letter_spacing']}\\b{-1 if st['bold'] else 0}\\i{-1 if st['italic'] else 0}\\bord{st['outline']}\\3c{ass_color(st['outline_color'])}&"
                if mode == "pop":
                    scale = 100 - 15 * st["animation_intensity"]
                    tag += f"\\fscx{scale}\\fscy{scale}\\t(0,{ms},\\fscx100\\fscy100)"
                if mode == "rise":
                    tag = tag.replace(
                        f"\\pos({line['x']:.3f},{top:.3f})",
                        f"\\move({line['x']:.3f},{top + 50 * st['animation_intensity']:.3f},{line['x']:.3f},{top:.3f},0,{ms})",
                    )
                tag = motion(tag, line["x"], top, box, phase, st, b - a)
                tag += f"\\alpha&H{round(255 * (1 - st.get('opacity', 1))):02X}&"
                events.append(
                    f"Dialogue: 11,{ass_time(max(left, start) - start)},{ass_time(min(right, end) - start)},Caption,,0,0,0,,{{{tag}{animation}}}{text}\n"
                )
    return header + "".join(events)


def graph(
    project, edit, subtitles=None, width=1080, height=1920, extra_index=None, offset=0,
    start=0, end=None, command_directory=None
):
    if edit.get("camera"):
        from .camera_render import compose
        filters = compose(project, edit, start, end or project["meta"]["duration"], width, height, command_directory or Path(subtitles).parent)
    else:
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
        if not layer.get("visible", True) or not visible_tracks.get(
            layer["track_id"], True
        ):
            continue
        if layer.get("kind", "media") != "media":
            from .vectors import shape_ass

            if not subtitles:
                raise ValueError("Documento de render necessário para formas")
            shape_file = Path(subtitles).with_name(f"shape-{layer['id']}.ass")
            shape_file.write_text(
                shape_ass(layer, layer["clip_start"] - offset), encoding="utf-8"
            )
            escaped = shape_file.as_posix().replace(":", "\\:")
            filters.append(f"[{previous}]ass=filename='{escaped}'[stack{i}]")
            previous = f"stack{i}"
            continue
        if layer["id"] not in indices:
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
            assets.render_font_directory(project, edit)
            .as_posix()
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
    source_window=None,
):
    edit = editing.Edit.model_validate(edit).model_dump()
    assets.validate(project, edit, check_font=burn)
    if edit.get('assembly'):
        from .assembly import render as render_assembly
        return render_assembly(project,cut,edit,path,job_id,short,burn,offset,horizontal)
    offset = (
        max(0, min(offset, max(0, cut["end"] - cut["start"] - 0.1))) if short else 0
    )
    start, end = (
        cut["start"] + offset,
        min(cut["end"], cut["start"] + offset + 5) if short else cut["end"],
    )
    if source_window is not None:
        start,end=source_window
        if not cut['start']<=start<end<=cut['end']:
            raise ValueError('Janela de render fora do corte.')
        offset=start-cut['start']
    ass = Path(path).with_suffix(".ass")
    ass_edit = copy.deepcopy(edit)
    if not burn:
        ass_edit["captions"] = []
        ass_edit["title_layer"]["enabled"] = False
    ass.write_text(ass_document(ass_edit, start, end, project), encoding="utf-8")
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
        if e.get("kind", "media") == "media"
        and e["visible"]
        and visible_tracks.get(e["track_id"], True)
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
        edit["camera"] = []
    vf = graph(
        project,
        edit,
        ass
        if burn or edit.get('texts') or any(e.get("kind", "media") != "media" for e in edit["elements"])
        else None,
        width,
        height,
        {k: v for k, v in inputs.items() if k != "music"},
        offset,
        start=start,
        end=end,
        command_directory=ass.parent,
    )
    af, has_audio = audio_graph(project, edit, track, inputs, end - start, offset)
    filter_graph = vf + (";" + af if af else "")
    filter_option = ["-filter_complex", filter_graph]
    if len(filter_graph) > 7000:
        script = Path(path).with_suffix(".filters")
        script.write_text(filter_graph, encoding="utf-8")
        filter_option = ["-filter_complex_script", str(script)]
    args += [
        "-t",
        end - start,
        *filter_option,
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
