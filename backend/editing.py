"""Versioned, non-destructive clip documents. Times always refer to original media."""

import json
import time

from pydantic import BaseModel, ConfigDict, Field, model_validator

from .store import connect, identifier


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class Region(Strict):
    x: float = Field(ge=0, le=1)
    y: float = Field(ge=0, le=1)
    w: float = Field(gt=0, le=1)
    h: float = Field(gt=0, le=1)
    fit: str = Field(default="cover", pattern="^(contain|cover)$")

    @model_validator(mode="after")
    def inside(self):
        if self.x + self.w > 1.00001 or self.y + self.h > 1.00001:
            raise ValueError("A região deve estar dentro do vídeo original.")
        return self


class Layout(Strict):
    kind: str = Field(
        default="fit", pattern="^(fit|fill|webcam-top|webcam-bottom|title)$"
    )
    background: str = Field(default="#10131A", pattern="^#[0-9a-fA-F]{6}$")
    split: float = Field(default=0.32, ge=0.15, le=0.7)
    zoom: float = Field(default=1, ge=1, le=4)
    pan_x: float = Field(default=0.5, ge=0, le=1)
    pan_y: float = Field(default=0.5, ge=0, le=1)
    webcam: Region | None = None
    gameplay: Region = Field(default_factory=lambda: Region(x=0, y=0, w=1, h=1))


class Word(Strict):
    start: float = Field(ge=0)
    end: float = Field(gt=0)
    word: str = Field(max_length=200)


class CameraPoint(Strict):
    id: str = Field(pattern=r"^[a-zA-Z0-9-]{1,80}$")
    at: float = Field(ge=0)
    transition: float = Field(default=0.6, ge=0, le=30)
    easing: str = Field(default="smooth", pattern="^(smooth|linear|cut)$")
    label: str = Field(default="Enquadramento", max_length=100)
    layout: Layout


class Block(Strict):
    id: str = Field(max_length=100)
    start: float = Field(ge=0)
    end: float = Field(gt=0)
    text: str = Field(max_length=1000)
    words: list[Word] = Field(default_factory=list, max_length=150)
    word_valid: bool = False


class CaptionStyle(Strict):
    font: str = Field(
        default="Arial", min_length=1, max_length=150, pattern=r"^[^,\r\n{}\\]+$"
    )
    background_opacity: float = Field(default=1, ge=0, le=1)
    size: int = Field(default=54, ge=20, le=100)
    color: str = Field(default="#FFFFFF", pattern="^#[0-9a-fA-F]{6}$")
    highlight: str = Field(default="#39D7E8", pattern="^#[0-9a-fA-F]{6}$")
    outline: int = Field(default=3, ge=0, le=8)
    outline_color: str = Field(default="#10131A", pattern="^#[0-9a-fA-F]{6}$")
    background: bool = False
    x: float = Field(default=0.5, ge=0.1, le=0.9)
    y: float = Field(default=0.82, ge=0.1, le=0.9)
    width: float = Field(default=0.8, ge=0.2, le=0.9)
    lines: int = Field(default=2, ge=1, le=2)
    margin: float = Field(default=0.05, ge=0.02, le=0.15)
    karaoke: bool = True
    animation: str = Field(default="none", pattern="^(none|fade|pop|rise)$")
    animation_in: str = Field(
        default="none", pattern="^(none|slide-left|slide-right|mask-left|mask-right)$"
    )
    animation_out: str = Field(
        default="none", pattern="^(none|slide-left|slide-right|mask-left|mask-right)$"
    )
    animation_distance: float = Field(default=100, ge=0, le=1080)
    opacity: float = Field(default=1, ge=0, le=1)
    animation_duration: float = Field(default=0.18, ge=0.05, le=0.6)
    animation_intensity: float = Field(default=0.5, ge=0, le=1)
    bold: bool = False
    italic: bool = False
    letter_spacing: float = Field(default=0, ge=-2, le=12)
    line_spacing: float = Field(default=1.2, ge=0.9, le=2)
    align: str = Field(default="center", pattern="^(left|center|right)$")
    box_kind: str = Field(default="none", pattern="^(none|rectangle|rounded|band)$")
    box_color: str = Field(default="#10131A", pattern="^#[0-9a-fA-F]{6}$")
    box_border_color: str = Field(default="#F4F0E8", pattern="^#[0-9a-fA-F]{6}$")
    box_border: float = Field(default=0, ge=0, le=12)
    padding_x: float = Field(default=14, ge=0, le=80)
    padding_y: float = Field(default=10, ge=0, le=80)
    radius: float = Field(default=18, ge=0, le=80)
    auto_size: bool = True
    min_size: int = Field(default=24, ge=12, le=100)

    @model_validator(mode="before")
    @classmethod
    def migrate_style(cls, value):
        if isinstance(value, dict):
            value = dict(value)
            value["lines"] = min(
                12 if cls.__name__ == "TitleLayer" else 2,
                value.get("lines", 4 if cls.__name__ == "TitleLayer" else 2),
            )
            if "box_kind" not in value:
                value["box_kind"] = "rectangle" if value.get("background") else "none"
        return value


class TitleLayer(CaptionStyle):
    enabled: bool = False
    lines: int = Field(default=4, ge=1, le=12)
    karaoke: bool = False
    text: str = Field(default="", max_length=1000)
    start: float = Field(default=0, ge=0)
    end: float = Field(default=3, gt=0)
    x: float = Field(default=0.5, ge=0.1, le=0.9)
    y: float = Field(default=0.12, ge=0.05, le=0.9)
    width: float = Field(default=0.85, ge=0.2, le=0.9)
    size: int = Field(default=62, ge=20, le=100)
    color: str = Field(default="#F4F0E8", pattern="^#[0-9a-fA-F]{6}$")
    background: bool = True


class SourceAudio(Strict):
    volume: float = Field(default=1, ge=0, le=2)
    muted: bool = False


class TextLayer(TitleLayer):
    id: str = Field(pattern=r"^[a-zA-Z0-9-]{1,80}$")


class SourceSpan(Strict):
    id: str = Field(pattern=r"^[a-zA-Z0-9-]{1,80}$")
    start: float = Field(ge=0)
    end: float = Field(gt=0)

    @model_validator(mode="after")
    def interval(self):
        if self.end-self.start < .05:
            raise ValueError("Trecho deve ter ao menos 0,05 segundo.")
        return self


class TimedAsset(Strict):
    asset_id: str = Field(pattern=r"^[a-f0-9]{32}$")
    source_start: float = Field(default=0, ge=0)
    clip_start: float = Field(default=0, ge=0)
    duration: float = Field(gt=0)
    volume: float = Field(default=0.2, ge=0, le=2)


class Music(TimedAsset):
    fade_in: float = Field(default=0, ge=0, le=60)
    fade_out: float = Field(default=0, ge=0, le=60)
    loop: bool = False


class ExtraVideo(TimedAsset):
    x: float = Field(default=0.55, ge=0, le=1)
    y: float = Field(default=0.55, ge=0, le=1)
    w: float = Field(default=0.4, gt=0, le=1)
    h: float = Field(default=0.3, gt=0, le=1)
    fit: str = Field(default="contain", pattern="^(contain|cover)$")
    audio_enabled: bool = False

    @model_validator(mode="after")
    def bounds(self):
        if self.x + self.w > 1.00001 or self.y + self.h > 1.00001:
            raise ValueError("A camada adicional deve permanecer dentro do canvas.")
        return self


class Element(ExtraVideo):
    asset_id: str = Field(default="", pattern=r"^([a-f0-9]{32})?$")
    id: str = Field(pattern=r"^[a-zA-Z0-9-]{1,80}$")
    track_id: str = Field(default="extra1", pattern=r"^[a-zA-Z0-9-]{1,80}$")
    visible: bool = True
    kind: str = Field(default="media", pattern="^(media|rectangle|square|circle)$")
    color: str = Field(default="#FFFFFF", pattern="^#[0-9a-fA-F]{6}$")
    opacity: float = Field(default=1, ge=0, le=1)
    border_color: str = Field(default="#10131A", pattern="^#[0-9a-fA-F]{6}$")
    border_width: float = Field(default=0, ge=0, le=30)
    radius: float = Field(default=0, ge=0, le=200)

    @model_validator(mode="after")
    def shape_ratio(self):
        if self.kind == "media" and not self.asset_id:
            raise ValueError("Escolha o asset do elemento.")
        if self.kind in ("square", "circle"):
            if abs(self.w * 1080 - self.h * 1920) > 2:
                raise ValueError(
                    "Círculo/quadrado precisam da mesma dimensão em pixels."
                )
        return self


class Track(Strict):
    id: str = Field(pattern=r"^[a-zA-Z0-9-]{1,80}$")
    name: str = Field(default="Adicionais", min_length=1, max_length=80)
    visible: bool = True


class Publication(Strict):
    title: str = Field(default='', max_length=160)
    hook: str = Field(default='', max_length=300)
    description: str = Field(default='', max_length=5000)
    hashtags: str = Field(default='', max_length=1000)


class Edit(Strict):
    version: int = Field(default=0, ge=0)
    publication: Publication = Field(default_factory=Publication)
    layout: Layout = Field(default_factory=Layout)
    camera: list[CameraPoint] = Field(default_factory=list, max_length=200)
    assembly: list[SourceSpan] = Field(default_factory=list, max_length=200)
    texts: list[TextLayer] = Field(default_factory=list, max_length=100)
    captions: list[Block] = Field(default_factory=list, max_length=2000)
    caption_style: CaptionStyle = Field(default_factory=CaptionStyle)
    title_layer: TitleLayer = Field(default_factory=TitleLayer)
    source_audio: SourceAudio = Field(default_factory=SourceAudio)
    music: Music | None = None
    extra_video: ExtraVideo | None = None
    elements: list[Element] = Field(default_factory=list, max_length=100)
    tracks: list[Track] = Field(
        default_factory=lambda: [Track(id="extra1")], max_length=20
    )

    @model_validator(mode="before")
    @classmethod
    def migrate_layers(cls, value):
        if (
            isinstance(value, dict)
            and isinstance(value.get("title_layer"), dict)
            and "font" not in value["title_layer"]
        ):
            value = dict(value)
            caption = CaptionStyle.model_validate(
                value.get("caption_style", {})
            ).model_dump()
            original = value["title_layer"]
            value["title_layer"] = {
                **caption,
                **original,
                "lines": 4,
                "karaoke": False,
                "animation": "none",
                "box_kind": "rectangle" if original.get("background", True) else "none",
            }
        if isinstance(value, dict) and value.get("extra_video"):
            value = dict(value)
            if not value.get("elements"):
                layer = dict(value["extra_video"])
                value["elements"] = [
                    dict(
                        layer,
                        id="legacy-" + layer["asset_id"],
                        track_id="extra1",
                        visible=True,
                    )
                ]
                value.setdefault(
                    "tracks", [dict(id="extra1", name="Adicionais", visible=True)]
                )
            value["extra_video"] = None
        return value

    @model_validator(mode="after")
    def check_tracks(self):
        ordered=sorted(self.assembly,key=lambda p:p.start)
        if any(b.start<a.end-.001 for a,b in zip(ordered,ordered[1:])):
            raise ValueError('Trechos da montagem não podem se sobrepor no original.')
        for collection in (self.assembly,self.texts):
            if len({p.id for p in collection}) != len(collection):
                raise ValueError("IDs de trechos/textos devem ser únicos.")
        for text in self.texts:
            if text.end<=text.start:
                raise ValueError("Intervalo do texto inválido.")
        if len({p.id for p in self.camera}) != len(self.camera):
            raise ValueError("IDs dos pontos de câmera devem ser únicos.")
        times = sorted(p.at for p in self.camera)
        if any(b-a < 0.001 for a,b in zip(times, times[1:])):
            raise ValueError("Use momentos diferentes para os pontos de câmera.")
        tids = [t.id for t in self.tracks]
        if len(tids) != len(set(tids)) or len({e.id for e in self.elements}) != len(
            self.elements
        ):
            raise ValueError("IDs de faixas e elementos devem ser únicos.")
        for e in self.elements:
            if e.track_id not in tids:
                raise ValueError("Elemento aponta para faixa ausente.")
        for i, a in enumerate(self.elements):
            if any(
                a.track_id == b.track_id
                and max(a.clip_start, b.clip_start)
                < min(a.clip_start + a.duration, b.clip_start + b.duration) - 0.001
                for b in self.elements[i + 1 :]
            ):
                raise ValueError(
                    "Elementos sobrepostos na mesma faixa. Mova para outra faixa ou ajuste seus tempos."
                )
        return self


def normalize_text(text):
    return " ".join(text.split()).casefold()


def initial_blocks(project, cut):
    blocks = []
    for segment in project.get("segments", []):
        start, end = (
            max(cut["start"], segment["start"]),
            min(cut["end"], segment["end"]),
        )
        if start >= end:
            continue
        words = [
            dict(start=w["start"], end=w["end"], word=w["word"])
            for w in segment.get("words", [])
            if start <= w["start"] < w["end"] <= end
        ]
        valid = (
            bool(words)
            and not segment.get("edited")
            and normalize_text("".join(w["word"] for w in words))
            == normalize_text(segment["text"])
        )
        if valid:
            for offset in range(0, len(words), 6):
                group = words[offset : offset + 6]
                blocks.append(
                    dict(
                        id=f"s{segment['id']}-{offset}",
                        start=group[0]["start"],
                        end=group[-1]["end"],
                        text="".join(w["word"] for w in group).strip(),
                        words=group,
                        word_valid=True,
                    )
                )
        else:
            # No invented word alignment: split long blocks with proportional block timing.
            tokens = segment["text"].split()
            groups = [tokens[i : i + 8] for i in range(0, len(tokens), 8)]
            for i, group in enumerate(groups):
                blocks.append(
                    dict(
                        id=f"s{segment['id']}-b{i}",
                        start=start + (end - start) * i / len(groups),
                        end=start + (end - start) * (i + 1) / len(groups),
                        text=" ".join(group),
                        words=[],
                        word_valid=False,
                    )
                )
    return blocks


def document(project, cut):
    if cut.get("edit"):
        return Edit.model_validate(cut["edit"]).model_dump()
    return Edit(
        captions=initial_blocks(project, cut),
        title_layer=TitleLayer(
            text=cut["title"], start=cut["start"], end=min(cut["end"], cut["start"] + 3)
        ),
    ).model_dump()


def validate_edit(payload, old, cut, duration):
    edit = Edit.model_validate(payload).model_dump()
    if any(p["at"] > duration for p in edit["camera"]):
        raise ValueError("Ponto de câmera fora da duração do original.")
    if any(p['end']>duration for p in edit['assembly']+edit['texts']):
        raise ValueError("Trecho/texto fora da duração do original.")
    ids = set()
    previous = {b["id"]: b for b in old.get("captions", [])}
    for block in edit["captions"]:
        if block["id"] in ids or not 0 <= block["start"] < block["end"] <= duration:
            raise ValueError("Bloco duplicado ou fora da duração do vídeo original.")
        ids.add(block["id"])
        prior = previous.get(block["id"])
        # Clients cannot manufacture new word timing by setting a flag.
        unchanged = (
            prior
            and prior.get("word_valid")
            and all(block[k] == prior[k] for k in ("text", "start", "end", "words"))
        )
        if not unchanged:
            block.update(words=[], word_valid=False)
    title = edit["title_layer"]
    if title["end"] <= title["start"] or title["end"] > duration:
        raise ValueError("Intervalo do título fora do vídeo.")
    return edit


def frames(layout):
    """Normalized output boxes; browser uses the identical definitions."""
    full = dict(x=0, y=0, w=1, h=1)
    if layout["kind"] == "webcam-top":
        return [
            ("webcam", dict(x=0, y=0, w=1, h=layout["split"])),
            ("gameplay", dict(x=0, y=layout["split"], w=1, h=1 - layout["split"])),
        ]
    if layout["kind"] == "webcam-bottom":
        return [
            ("gameplay", dict(x=0, y=0, w=1, h=1 - layout["split"])),
            ("webcam", dict(x=0, y=1 - layout["split"], w=1, h=layout["split"])),
        ]
    if layout["kind"] == "title":
        return [("gameplay", dict(x=0, y=0.22, w=1, h=0.7))]
    return [("gameplay", full)]


def mutate(
    project_id, cut_id, payload=None, action="save", expected=None, changes=None
):
    """Atomic project update with optimistic revisions and durable undo/redo."""
    with connect() as db:
        db.execute("BEGIN IMMEDIATE")
        row = db.execute(
            "SELECT body FROM projects WHERE id=?", (project_id,)
        ).fetchone()
        if not row:
            raise KeyError(project_id)
        p = json.loads(row[0])
        c = next((c for c in p.get("suggestions", []) if c["id"] == cut_id), None)
        if not c:
            raise KeyError(cut_id)
        current = document(p, c)
        if expected is not None and expected != current["version"]:
            raise RuntimeError(
                "A edição mudou em outra janela. Recarregue o corte antes de salvar."
            )
        history = c.setdefault("history", {"undo": [], "redo": []})
        snapshot = dict(
            edit=current,
            start=c["start"],
            end=c["end"],
            title=c["title"],
            title_origin=c.get("title_origin"),
        )
        if action in ("undo", "redo"):
            source = history[action]
            if not source:
                return p
            target = source.pop()
            history["redo" if action == "undo" else "undo"].append(snapshot)
            edit = target["edit"]
            c.update({k: target[k] for k in ("start", "end", "title")})
            if "title_origin" in target:
                if target["title_origin"] is None:
                    c.pop("title_origin", None)
                else:
                    c["title_origin"] = target["title_origin"]
        else:
            edit = validate_edit(payload, current, c, p["meta"]["duration"])
            history["undo"] = (history["undo"] + [snapshot])[-50:]
            history["redo"] = []
            if changes:
                if not 0 <= changes["start"] < changes["end"] <= p["meta"]["duration"]:
                    raise ValueError("Limites do corte fora do original.")
                if changes["title"] != c["title"]:
                    c["title_origin"] = "manual"
                c.update({k: changes[k] for k in ("start", "end", "title")})
        if edit.get('assembly'):
            from .assembly import spans
            spans(edit,c)
        edit["version"] = current["version"] + 1
        c.update(edit=edit, edited_at=time.time())
        if p.get("editorial") != "completed":
            p["editorial"] = "in_review"
        p["updated"] = time.time()
        db.execute(
            "UPDATE projects SET body=? WHERE id=?",
            (json.dumps(p, ensure_ascii=False), project_id),
        )
        return p


def merge_suggestions(project, generated):
    """Keep reviewed work and captions; new analyses never erase manual edits."""
    existing = project.get("suggestions", [])
    preserved = [
        c
        for c in existing
        if c.get("title_origin") == "manual"
        or c.get("edit")
        or c.get("edited_at")
        or c.get("feedback")
        or c.get("status") in ("approved", "discarded")
    ]
    from .analysis import overlap

    fresh = []
    for item in generated:
        if any(overlap(item, old) > 0.7 for old in preserved):
            continue
        item["id"] = identifier()
        fresh.append(item)
    return preserved + fresh
