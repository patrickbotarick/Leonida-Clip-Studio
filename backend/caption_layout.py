"""Versioned typography plan shared by browser and ASS. No character-count wrapping."""

import hashlib
import json
import re
from functools import lru_cache

from PIL import ImageFont
from . import assets

VERSION = 4


def plan(project, edit):
    style = edit["caption_style"]
    path = assets.styled_font(project, style)
    key = json.dumps(
        dict(style=style, blocks=edit["captions"]), ensure_ascii=False, sort_keys=True
    )
    result = dict(_plan(str(path), path.stat().st_mtime_ns, key))
    title = edit["title_layer"]
    result["title_pages"] = []
    if title["enabled"] and title["text"].strip():
        title_path = assets.styled_font(project, title)
        title_key = json.dumps(
            dict(
                style=title,
                full=True,
                blocks=[
                    dict(
                        id="title",
                        start=title["start"],
                        end=title["end"],
                        text=title["text"],
                        words=[],
                        word_valid=False,
                    )
                ],
            ),
            ensure_ascii=False,
            sort_keys=True,
        )
        planned = _plan(str(title_path), title_path.stat().st_mtime_ns, title_key)
        result["key"] = hashlib.sha256(
            (result["key"] + planned["key"]).encode()
        ).hexdigest()
        result["title_pages"] = planned["pages"]
        result["warnings"] = result["warnings"] + planned["warnings"]
    result['text_pages']=[]
    for text in edit.get('texts',[]):
        if not text['enabled'] or not text['text'].strip():continue
        text_path=assets.styled_font(project,text)
        text_key=json.dumps(dict(style=text,full=True,blocks=[dict(id='text:'+text['id'],start=text['start'],end=text['end'],text=text['text'],words=[],word_valid=False)]),ensure_ascii=False,sort_keys=True)
        planned=_plan(str(text_path),text_path.stat().st_mtime_ns,text_key)
        result['key']=hashlib.sha256((result['key']+planned['key']).encode()).hexdigest()
        result['text_pages'] += [dict(p,style=text) for p in planned['pages']]
        result['warnings']=result['warnings']+planned['warnings']
    return result


@lru_cache(maxsize=64)
def _plan(path, stamp, key):
    data = json.loads(key)
    style = data["style"]
    pages = []
    warnings = []
    safe_width = 1080 * (1 - 2 * style["margin"])
    width = min(1080 * style["width"], safe_width)
    padding = 2 * (
        style.get("padding_x", 14) + style.get("box_border", 0) + style["outline"] + 3
    )
    available = max(20, width - padding)
    for block in data["blocks"]:
        tokens = re.findall(r"\S+", block["text"])
        if not tokens or block["end"] <= block["start"]:
            continue
        size = style["size"]

        def font_at(n):
            return ImageFont.truetype(path, n)

        def measure(text, font):
            box = font.getbbox(text, stroke_width=style["outline"])
            return max(font.getlength(text), box[2] - box[0]) + max(
                0, len(text) - 1
            ) * style.get("letter_spacing", 0)

        font = font_at(size)
        if style.get("auto_size", True):
            while size > min(style.get("min_size", 24), style["size"]) and any(
                measure(t, font) > available for t in tokens
            ):
                size -= 1
                font = font_at(size)
        overflow = any(measure(t, font) > available for t in tokens)
        if overflow:
            warnings.append(
                f"Bloco {block['id']}: palavra não cabe. Aumente a largura ou reduza o tamanho/limite mínimo; nenhuma palavra será partida."
            )
        matches = list(re.finditer(r"\S+", block["text"]))
        forced = {
            i
            for i in range(1, len(matches))
            if "\n" in block["text"][matches[i - 1].end() : matches[i].start()]
        }
        lines = []
        current = []
        for i, token in enumerate(tokens):
            if current and (
                i in forced
                or measure(" ".join(tokens[j] for j in current) + " " + token, font)
                > available
            ):
                lines.append(current)
                current = []
            current.append(i)
            if (
                re.search(r"[.!?;:]$", token)
                and measure(" ".join(tokens[j] for j in current), font)
                > available * 0.5
            ):
                lines.append(current)
                current = []
        if current:
            lines.append(current)
        words = block.get("words", [])
        valid = bool(
            block.get("word_valid")
            and len(words) == len(tokens)
            and all(w["word"].strip() == t for w, t in zip(words, tokens))
            and all(
                block["start"] - 0.001 <= w["start"] < w["end"] <= block["end"] + 0.001
                for w in words
            )
            and all(a["end"] <= b["start"] + 0.001 for a, b in zip(words, words[1:]))
        )
        if data.get("full"):
            if len(lines) > style["lines"] or len(lines) * size * style.get(
                "line_spacing", 1.2
            ) > 1920 * (1 - 2 * style["margin"]):
                if style.get("auto_size") and size > style["min_size"]:
                    smaller = dict(data, style=dict(style, size=size - 1))
                    return _plan(
                        path,
                        stamp,
                        json.dumps(smaller, ensure_ascii=False, sort_keys=True),
                    )
                warnings.append(
                    "Título completo não cabe no limite de linhas/altura. Aumente a caixa ou reduza o tamanho mínimo."
                )
        chunks = (
            [lines]
            if data.get("full")
            else [
                lines[i : i + style["lines"]]
                for i in range(0, len(lines), style["lines"])
            ]
        )
        weights = [
            sum(len(tokens[j]) for line in chunk for j in line) for chunk in chunks
        ]
        total = sum(weights)
        used = 0
        for n, chunk in enumerate(chunks):
            indices = [i for line in chunk for i in line]
            a = (
                words[indices[0]]["start"]
                if valid
                else block["start"] + (block["end"] - block["start"]) * used / total
            )
            used += weights[n]
            b = (
                (
                    words[chunks[n + 1][0][0]]["start"]
                    if n + 1 < len(chunks)
                    else block["end"]
                )
                if valid
                else block["start"] + (block["end"] - block["start"]) * used / total
            )
            if b <= a:
                raise ValueError(
                    "Página com intervalo inválido; ajuste o bloco na timeline."
                )
            line_height = size * style.get("line_spacing", 1.2)
            height = line_height * len(chunk) + 2 * (
                style.get("padding_y", 10)
                + style.get("box_border", 0)
                + style["outline"]
                + 3
            )
            cx = max(
                style["margin"] * 1080 + width / 2,
                min(1080 * (1 - style["margin"]) - width / 2, style["x"] * 1080),
            )
            cy = max(
                style["margin"] * 1920 + height / 2,
                min(1920 * (1 - style["margin"]) - height / 2, style["y"] * 1920),
            )
            rendered = []
            for line in chunk:
                text = " ".join(tokens[i] for i in line)
                w = measure(text, font)
                align = style.get("align", "center")
                x = (
                    cx - w / 2
                    if align == "center"
                    else cx - width / 2 + padding / 2
                    if align == "left"
                    else cx + width / 2 - padding / 2 - w
                )
                rendered.append(
                    dict(
                        text=text,
                        width=w,
                        x=x,
                        words=[
                            dict(
                                text=tokens[i],
                                start=words[i]["start"],
                                end=words[i]["end"],
                                offset=font.getlength(
                                    " ".join(tokens[j] for j in line if j < i)
                                    + (" " if i != line[0] else "")
                                )
                                + max(
                                    0,
                                    len(
                                        " ".join(tokens[j] for j in line if j < i)
                                        + (" " if i != line[0] else "")
                                    ),
                                )
                                * style.get("letter_spacing", 0),
                            )
                            for i in line
                        ]
                        if valid
                        else [],
                    )
                )
            box_width = width
            if style.get("box_kind") in ("rectangle", "rounded"):
                box_width = min(
                    width, max(line["width"] for line in rendered) + padding
                )
                for line in rendered:
                    if style.get("align") == "left":
                        line["x"] = cx - box_width / 2 + padding / 2
                    elif style.get("align") == "right":
                        line["x"] = cx + box_width / 2 - padding / 2 - line["width"]
            pages.append(
                dict(
                    id=f"{block['id']}:{n}",
                    block_id=block["id"],
                    start=a,
                    end=b,
                    lines=rendered,
                    font_size=size,
                    line_height=line_height,
                    box=dict(
                        x=cx - box_width / 2, y=cy - height / 2, w=box_width, h=height
                    ),
                    approximate=False if data.get("full") else not valid,
                    overflow=overflow,
                )
            )
    return dict(
        version=VERSION,
        key=hashlib.sha256(
            (str(VERSION) + path + str(stamp) + key).encode()
        ).hexdigest(),
        pages=pages,
        warnings=warnings,
        font_path=path,
    )
