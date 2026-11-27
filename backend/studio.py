import copy
import time
from pathlib import Path

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel, Field

from . import editing, exporting, youtube
from .store import all_rows, get, identifier, make_job, project_dir, put

router = APIRouter(prefix="/api")


class Benchmark(BaseModel):
    model: str = Field(default="tiny", pattern="^(tiny|base|small)$")
    speech_track: int


@router.post("/projects/{key}/benchmark")
def benchmark(key: str, data: Benchmark):
    from .media import validate_track

    idle(key)
    p = get("projects", key)
    validate_track(p["meta"], data.speech_track)
    return make_job(
        key,
        "benchmark",
        dict(
            model=data.model,
            speech_track=data.speech_track,
            scope_start=0,
            scope_end=min(20, p["meta"]["duration"]),
            allow_download=False,
        ),
    )


def idle(key):
    if any(
        j["project_id"] == key and j["status"] in ("queued", "running")
        for j in all_rows("jobs")
    ):
        raise HTTPException(
            409, "Aguarde ou cancele a tarefa deste projeto para editar."
        )


def find(key, cut_id):
    p = get("projects", key)
    c = next((c for c in p.get("suggestions", []) if c["id"] == cut_id), None)
    if c is None:
        raise HTTPException(404, "Corte não encontrado")
    return p, c


class Link(BaseModel):
    url: str = Field(max_length=2000)
    quality: str = Field(default="1080", pattern="^(720|1080|best)$")


@router.post("/youtube/info")
def lookup(config: Link):
    url, video_id = youtube.canonical_url(config.url)
    key = identifier()
    p = dict(
        id=key,
        name="Consulta YouTube · " + video_id,
        source="",
        workspace=str(project_dir(key)),
        status="consulting",
        created=time.time(),
        segments=[],
        suggestions=[],
        exports=[],
        source_kind="youtube",
    )
    put("projects", p)
    return dict(
        project_id=key,
        job=make_job(key, "youtube-info", dict(url=url, quality=config.quality)),
    )


class Download(BaseModel):
    quality: str = Field(default="1080", pattern="^(720|1080|best)$")
    confirmed: bool = False
    continue_from: str | None = None


@router.post("/projects/{key}/youtube/download")
def download(key: str, config: Download):
    idle(key)
    p = get("projects", key)
    if not config.confirmed or not p.get("youtube_info"):
        raise ValueError("Consulte os dados e confirme o download antes de continuar.")
    data = config.model_dump()
    if config.continue_from:
        old = get("projects", config.continue_from)
        t, a = old.get("transcription_config"), old.get("analysis_config")
        if not t or not a:
            raise ValueError(
                "O projeto escolhido ainda não tem configurações confirmadas de transcrição e análise."
            )
        data["continuation"] = dict(
            transcribe={
                **t,
                "device": t.get("device", "auto"),
                "allow_download": False,
            },
            analyze=a,
        )
    return make_job(key, "youtube-download", data)


@router.get("/projects/{key}/clips/{cut_id}")
def clip(key: str, cut_id: str):
    p, c = find(key, cut_id)
    return dict(
        cut={**c, "history": {k: len(v) for k, v in c.get("history", {}).items()}},
        edit=editing.document(p, c),
    )


class Save(BaseModel):
    edit: editing.Edit
    start: float = Field(ge=0, allow_inf_nan=False)
    end: float = Field(gt=0, allow_inf_nan=False)
    title: str = Field(max_length=160)


@router.put("/projects/{key}/clips/{cut_id}")
def save(key: str, cut_id: str, data: Save):
    idle(key)
    try:
        editing.mutate(
            key,
            cut_id,
            data.edit.model_dump(),
            expected=data.edit.version,
            changes=data.model_dump(),
        )
    except RuntimeError as exc:
        raise HTTPException(409, str(exc))
    return clip(key, cut_id)


class Version(BaseModel):
    version: int = Field(ge=0)


@router.post("/projects/{key}/clips/{cut_id}/history/{action}")
def history(key: str, cut_id: str, action: str, data: Version):
    idle(key)
    if action not in ("undo", "redo"):
        raise HTTPException(404)
    try:
        editing.mutate(key, cut_id, action=action, expected=data.version)
    except RuntimeError as exc:
        raise HTTPException(409, str(exc))
    return clip(key, cut_id)


class Feedback(BaseModel):
    value: str = Field(pattern="^(useful|adjust|uninteresting|none)$")
    note: str = Field(default="", max_length=1000)


@router.put("/projects/{key}/clips/{cut_id}/feedback")
def feedback(key: str, cut_id: str, data: Feedback):
    idle(key)
    p, c = find(key, cut_id)
    c["feedback"] = data.model_dump()
    put("projects", p)
    return c["feedback"]


@router.get("/projects/{key}/clips/{cut_id}/captions.srt")
def captions(key: str, cut_id: str):
    p, c = find(key, cut_id)
    return Response(
        exporting.srt(editing.document(p, c)["captions"], c["start"], c["end"]),
        media_type="application/x-subrip",
        headers={
            "Content-Disposition": 'attachment; filename="legendas-corrigidas.srt"'
        },
    )


@router.post("/projects/{key}/clips/{cut_id}/render-preview")
def preview(key: str, cut_id: str):
    idle(key)
    p, c = find(key, cut_id)
    return make_job(
        key,
        "clip-preview",
        dict(cut_id=cut_id, version=editing.document(p, c)["version"]),
    )


@router.get("/projects/{key}/assets/{name}")
def asset(key: str, name: str):
    p = get("projects", key)
    allowed = {p.get("thumbnail")}
    allowed.update(c.get("render_preview") for c in p.get("suggestions", []))
    allowed.update(c.get("thumbnail") for c in p.get("suggestions", []))
    if name not in allowed or Path(name).name != name:
        raise HTTPException(404)
    path = project_dir(key) / name
    if not path.is_file():
        raise HTTPException(404)
    return FileResponse(path)


class Template(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    layout: editing.Layout
    caption_style: editing.CaptionStyle
    title_layer: editing.TitleLayer


@router.get("/templates")
def templates():
    kinds = {
        "fit": "Quadro completo",
        "fill": "Preencher vertical",
        "webcam-top": "Webcam acima",
        "webcam-bottom": "Webcam abaixo",
        "title": "Faixa de título",
    }
    built = []
    for kind, name in kinds.items():
        default = editing.Edit().model_dump()
        title = default["title_layer"]
        title = {k: v for k, v in title.items() if k not in ("text", "start", "end")}
        title["enabled"] = kind == "title"
        built.append(
            dict(
                id="builtin-" + kind,
                name=name,
                layout=editing.Layout(kind=kind).model_dump(),
                caption_style=default["caption_style"],
                title_layer=title,
            )
        )
    return built + all_rows("templates")


@router.post("/templates")
def save_template(data: Template):
    # Title text/times always remain individual to a clip.
    body = data.model_dump()
    body["title_layer"].pop("text")
    body["title_layer"].pop("start")
    body["title_layer"].pop("end")
    return put("templates", dict(id=identifier(), created=time.time(), **body))


class BatchTemplate(BaseModel):
    ids: list[str] = Field(min_length=1, max_length=100)
    template_id: str
    overwrite_confirmed: bool = False


@router.post("/projects/{key}/apply-template")
def apply_template(key: str, data: BatchTemplate):
    idle(key)
    p = get("projects", key)
    template = next((t for t in templates() if t["id"] == data.template_id), None)
    if template is None:
        raise KeyError(data.template_id)
    chosen = [c for c in p.get("suggestions", []) if c["id"] in data.ids]
    if len(chosen) != len(set(data.ids)):
        raise ValueError("Seleção contém cortes inexistentes.")
    if any(c.get("edit") for c in chosen) and not data.overwrite_confirmed:
        raise HTTPException(
            409,
            "Há edições existentes. Confirme antes de substituir layout e estilo; legendas/textos serão preservados.",
        )
    for c in chosen:
        edit = editing.document(p, c)
        template = copy.deepcopy(template)
        if data.template_id.startswith("builtin-"):
            template["layout"].update(
                webcam=edit["layout"]["webcam"], gameplay=edit["layout"]["gameplay"]
            )
        edit.update(
            layout=copy.deepcopy(template["layout"]),
            caption_style=copy.deepcopy(template["caption_style"]),
        )
        edit["title_layer"].update(template["title_layer"])
        editing.mutate(key, c["id"], edit, expected=edit["version"])
    return get("projects", key)


@router.post("/projects/{key}/poster")
def poster(key: str):
    idle(key)
    return make_job(key, "poster", {})


class Thumbnails(BaseModel):
    ids: list[str] = Field(min_length=1, max_length=8)


@router.post("/projects/{key}/clip-thumbnails")
def thumbnails(key: str, data: Thumbnails):
    idle(key)
    p = get("projects", key)
    if not set(data.ids) <= {c["id"] for c in p.get("suggestions", [])}:
        raise ValueError("Corte inexistente")
    return make_job(key, "clip-thumbnails", data.model_dump())
