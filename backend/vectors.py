"""ASS vector paths in canvas pixels, shared shape semantics with the browser."""


def shape_path(w, h, kind="rectangle", radius=0):
    r = min(max(0, radius), w / 2, h / 2)
    if kind == "circle":
        r = min(w, h) / 2
    k = 0.55228475
    if kind == "circle":
        x, y = w / 2, h / 2
        return f"m {x} 0 b {x + k * x} 0 {w} {y - k * y} {w} {y} b {w} {y + k * y} {x + k * x} {h} {x} {h} b {x - k * x} {h} 0 {y + k * y} 0 {y} b 0 {y - k * y} {x - k * x} 0 {x} 0"
    if not r:
        return f"m 0 0 l {w} 0 {w} {h} 0 {h}"
    return f"m {r} 0 l {w - r} 0 b {w - r + k * r} 0 {w} {r - k * r} {w} {r} l {w} {h - r} b {w} {h - r + k * r} {w - r + k * r} {h} {w - r} {h} l {r} {h} b {r - k * r} {h} 0 {h - r + k * r} 0 {h - r} l 0 {r} b 0 {r - k * r} {r - k * r} 0 {r} 0"


def shape_ass(item, begin):
    from .rendering import ass_time, ass_color

    path = shape_path(item["w"] * 1080, item["h"] * 1920, item["kind"], item["radius"])
    alpha = round(255 * (1 - item["opacity"]))
    head = "[Script Info]\nScriptType: v4.00+\nPlayResX: 1080\nPlayResY: 1920\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Default,Arial,20,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n"
    if begin + item["duration"] <= 0:
        return head
    tag = f"{{\\an7\\pos({item['x'] * 1080},{item['y'] * 1920})\\p1\\bord{item['border_width']}\\shad0\\1c{ass_color(item['color'])}&\\3c{ass_color(item['border_color'])}&\\1a&H{alpha:02X}&\\3a&H{alpha:02X}&}}"
    return (
        head
        + f"Dialogue: 0,{ass_time(max(0, begin))},{ass_time(begin + item['duration'])},Default,,0,0,0,,{tag}{path}{{\\p0}}\n"
    )
