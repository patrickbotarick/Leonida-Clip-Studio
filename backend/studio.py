import copy
import time
from pathlib import Path

from fastapi import APIRouter, HTTPException, Request
from starlette.concurrency import run_in_threadpool
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel, Field

from . import editing, exporting, youtube, assets, media
from .store import all_rows, get, identifier, make_job, project_dir, put
from . import editorial

router = APIRouter(prefix="/api")


@router.get('/mcp/config')
def mcp_config():
    import sys
    from .store import ROOT
    from scripts.mcp_server import TOOLS
    # Literal TOML strings preserve Windows paths without escaping backslashes.
    config = ("[mcp_servers.leonida]\ncommand = '" + sys.executable +
              "'\nargs = ['-m', 'scripts.mcp_server']\ncwd = '" + str(ROOT) + "'\n")
    return dict(config=config, tools=[t['name'] for t in TOOLS], transport='stdio')


class ContextRetry(BaseModel):
    model: str | None = Field(default=None, max_length=150)
    device: str = Field(default="auto", pattern="^(auto|cpu)$")


@router.post("/projects/{key}/ready-clip")
def ready_clip(key: str):
    idle(key)
    p = get("projects", key)
    if not p.get("meta") or not p.get("preview"):
        raise ValueError("Aguarde a preparação da mídia.")
    cut = next((c for c in p.get("suggestions", []) if c.get("method") == "direct"), None)
    if cut is None:
        cut = dict(id=identifier(), title=p["name"][:160], start=0,
                   end=p["meta"]["duration"], status="pending", method="direct",
                   score=0, rationale="Vídeo aberto diretamente para edição.",
                   criteria="Seleção manual; sem avaliação automática.", excerpt="")
        p.setdefault("suggestions", []).append(cut)
        put("projects", p)
    return dict(cut_id=cut["id"])


class QuickStart(BaseModel):
    ollama_model: str = Field(default='', max_length=150)
    speech_track: int | None = None
    model: str = Field(default="base", pattern="^(tiny|base|small|medium|large-v3)$")
    profile: str = Field(default="Gameplay", pattern="^(Gameplay|Comentário|Geral)$")
    count: int = Field(default=5, ge=1, le=20)
    target: float = Field(default=60, ge=10, le=180)


@router.post('/projects/{key}/waveform')
def waveform(key:str):
    idle(key)
    p=get('projects',key)
    track=p.get('audio_settings',{}).get('output_track')
    media.validate_track(p['meta'],track)
    return make_job(key,'waveform',dict(track=track))


@router.post('/projects/{key}/clips/{cut_id}/filmstrip')
def filmstrip(key:str,cut_id:str):
    idle(key)
    p,c=find(key,cut_id)
    return make_job(key,'filmstrip',dict(cut_id=cut_id,start=c['start'],end=c['end']))


@router.post("/projects/{key}/quick-start")
def quick_start(key: str, data: QuickStart):
    idle(key)
    p = get("projects", key)
    if not p.get("meta"):
        raise ValueError("Aguarde a inspeção do vídeo.")
    media.validate_track(p["meta"], data.speech_track, optional=True)
    config = dict(profile=data.profile, count=data.count, minimum=max(2, data.target/2),
                  target=data.target, maximum=min(600, data.target*1.5),
                  instruction="", scope_start=0, scope_end=p["meta"]["duration"],
                  aux_tracks=[data.speech_track] if data.speech_track is not None else [],
                  ollama_address="http://127.0.0.1:11434", ollama_model=data.ollama_model)
    if p.get("segments"):
        return make_job(key, "analyze", config)
    if data.speech_track is None:
        raise ValueError("Escolha a faixa de fala após ouvi-la, ou use o modo completo para análise por áudio.")
    p["audio_settings"] = dict(speech_track=data.speech_track, output_track=data.speech_track, aux_tracks=[])
    put("projects", p)
    return make_job(key, "transcribe", dict(speech_track=data.speech_track, model=data.model,
                    device="auto", allow_download=False, scope_start=0,
                    scope_end=p["meta"]["duration"], next_analyze=config))


@router.post("/projects/{key}/contextual")
def retry_context(key: str, data: ContextRetry):
    idle(key)
    p = get("projects", key)
    config = dict(p.get("analysis_config") or {})
    if not config or not p.get("segments"):
        raise ValueError(
            "Este projeto ainda não tem transcrição e configuração de análise salvas."
        )
    if not any(
        c.get("segment_ids") for c in p.get("analysis_pool") or p.get("suggestions", [])
    ):
        raise ValueError("Nenhum candidato com evidência de fala disponível.")
    config.update(
        ollama_model=data.model or config.get("ollama_model", ""),
        ollama_device=data.device,
    )
    if not config["ollama_model"]:
        raise ValueError(
            "Escolha um modelo instalado no Ollama para reavaliar os candidatos."
        )
    return make_job(key, "contextual", config)


@router.get("/projects/{key}/fonts")
def fonts(key: str):
    return [
        {k: v for k, v in f.items() if k != "path"}
        for f in assets.font_catalog(get("projects", key))
    ]


@router.get("/projects/{key}/fonts/{font_id}")
def font_download(key: str, font_id: str):
    found = next(
        (f for f in assets.font_catalog(get("projects", key)) if f["id"] == font_id),
        None,
    )
    if not found:
        raise HTTPException(404, "Fonte não está disponível neste computador/projeto.")
    return FileResponse(
        found["path"],
        media_type="font/otf" if Path(found["path"]).suffix == ".otf" else "font/ttf",
    )


@router.get("/projects/{key}/media-assets/{asset_id}")
def additional_file(key: str, asset_id: str, poster: bool = False):
    p = get("projects", key)
    a = next(
        (
            v
            for v in p.get("assets", [])
            if v["id"] == asset_id and v["kind"] in ("music", "video", "image")
        ),
        None,
    )
    if not a:
        raise HTTPException(404, "Arquivo adicional não encontrado.")
    _, path = assets.asset(p, asset_id, a["kind"])
    served = project_dir(key) / (
        a.get("thumbnail", a["file"]) if poster else a.get("preview", a["file"])
    )
    from .library import safe

    if not safe(served, project_dir(key)) or not served.is_file():
        raise HTTPException(404, "Arquivo adicional removido. Importe novamente.")
    return FileResponse(served)


@router.post("/projects/{key}/media-assets")
async def import_additional(key: str, request: Request, kind: str, filename: str):
    idle(key)
    get("projects", key)
    suffix = Path(filename).suffix.lower()
    allowed = {
        "music": (".mp3", ".wav", ".m4a"),
        "video": (".mp4", ".mkv", ".mov", ".webm"),
        "font": (".ttf", ".otf"),
        "image": (".png", ".jpg", ".jpeg"),
    }
    if kind not in allowed or suffix not in allowed[kind]:
        raise HTTPException(400, "Tipo de arquivo adicional não suportado.")
    aid = identifier()
    folder = project_dir(key)
    target = folder / f"asset-{aid}{suffix}"
    temp = folder / f"asset-{aid}.partial{suffix}"
    length = 0
    task = make_job(key, "asset-import", {}, status="running")
    completed = False
    try:
        with temp.open("wb") as handle:
            async for chunk in request.stream():
                if get("jobs", task["id"]).get("cancel"):
                    raise ValueError("Importação adicional cancelada.")
                length += len(chunk)
                if length > (30 * 1024**2 if kind == "font" else 2 * 1024**3):
                    raise HTTPException(
                        413,
                        "Arquivo excede o limite de importação (fonte 30 MiB; mídia 2 GiB).",
                    )
                handle.write(chunk)
        data = dict(
            id=aid, kind=kind, name=Path(filename).name, file=target.name, bytes=length
        )
        if kind == "font":
            data["display_family"] = await run_in_threadpool(assets.font_info, temp)
            data["family"] = await run_in_threadpool(assets.import_font, temp, aid)
        elif kind == "image":
            # Decode image once without rewriting the managed original (PNG alpha retained).
            import json

            info = json.loads(
                await run_in_threadpool(
                    media.run,
                    [
                        media.binary("ffprobe"),
                        "-v",
                        "error",
                        "-show_streams",
                        "-of",
                        "json",
                        str(temp),
                    ],
                )
            )
            stream = next(v for v in info["streams"] if v.get("codec_type") == "video")
            data["meta"] = dict(
                width=stream["width"], height=stream["height"], duration=0, audio=[]
            )
            await run_in_threadpool(
                media.ffmpeg,
                ["-xerror", "-i", temp, "-frames:v", "1", "-f", "null", "-"],
            )
        else:
            data["meta"] = await run_in_threadpool(media.probe, temp, kind == "music")
            if kind == "music" and not data["meta"]["audio"]:
                raise ValueError("Arquivo sem áudio utilizável.")
            # Decode before publishing; video proxy also guarantees a browser-compatible preview.
            if kind == "video":
                proxy = folder / f"asset-{aid}-preview.mp4"
                await run_in_threadpool(
                    media.ffmpeg,
                    [
                        "-i",
                        temp,
                        "-map",
                        "0:v:0",
                        "-map",
                        "0:a:0?",
                        "-vf",
                        "scale=960:960:force_original_aspect_ratio=decrease:force_divisible_by=2",
                        "-c:v",
                        "libx264",
                        "-preset",
                        "veryfast",
                        "-crf",
                        "26",
                        "-c:a",
                        "aac",
                        "-pix_fmt",
                        "yuv420p",
                        "-movflags",
                        "+faststart",
                        proxy,
                    ],
                )
                data["preview"] = proxy.name
                thumbnail = folder / f"asset-{aid}-thumb.jpg"
                await run_in_threadpool(
                    media.ffmpeg,
                    ["-i", proxy, "-frames:v", "1", "-vf", "scale=200:-2", thumbnail],
                )
                data["thumbnail"] = thumbnail.name
            else:
                await run_in_threadpool(
                    media.ffmpeg,
                    ["-xerror", "-i", temp, "-t", "2", "-vn", "-f", "null", "-"],
                )
        temp.replace(target)
        current = get("projects", key)
        current.setdefault("assets", []).append(data)
        put("projects", current)
        completed = True
        return data
    finally:
        task = get("jobs", task["id"])
        task.update(
            status="done"
            if completed
            else "cancelled"
            if task.get("cancel")
            else "error",
            stage="Asset importado"
            if completed
            else "Importação adicional interrompida",
        )
        put("jobs", task)
        if temp.exists():
            temp.unlink()


@router.post("/projects/{key}/exports/{job_id}/retry")
def retry_export(key: str, job_id: str):
    idle(key)
    p = get("projects", key)
    prior = next((e for e in p.get("exports", []) if e["job_id"] == job_id), None)
    if not prior or not prior.get("errors"):
        raise HTTPException(400, "Esta exportação não tem cortes com falha.")
    config = dict(get("jobs", job_id)["config"])
    config["ids"] = list(dict.fromkeys(e["cut_id"] for e in prior["errors"]))
    return make_job(key, "export", config)


@router.post("/projects/{key}/exports/{export_id}/validate")
def validate_old_export(key: str, export_id: str):
    idle(key)
    p = get("projects", key)
    if not export_id.isalnum() or not any(
        e["job_id"] == export_id for e in p.get("exports", [])
    ):
        raise HTTPException(404, "Exportação antiga não encontrada.")
    return make_job(key, "validate-export", dict(export_id=export_id))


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


def idle(key, allow_derived=False):
    if any(
        j["project_id"] == key and j["status"] in ("queued", "running")
        and not (allow_derived and j['kind'] in ('waveform','filmstrip'))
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


@router.get('/projects/{key}/clips/{cut_id}/story-context')
def story_context(key:str,cut_id:str):
    p,c=find(key,cut_id)
    return editorial.context(p,c)


@router.post('/projects/{key}/editorial-proposals')
def editorial_proposals(key:str,data:editorial.Proposal):
    idle(key)
    try:
        return editorial.add_proposals(key,data)
    except RuntimeError as exc:
        raise HTTPException(409,str(exc))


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
        source_url=url,
        source_id=video_id,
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
    idle(key, allow_derived=True)
    assets.validate(get("projects", key), data.edit.model_dump())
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
    idle(key, allow_derived=True)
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
    from . import assembly
    edit=editing.document(p,c)
    blocks=edit['captions']
    if edit.get('assembly'):
        blocks=assembly.subtitles(blocks,edit,c)
    return Response(
        exporting.srt(blocks,0,assembly.duration(edit,c)) if edit.get('assembly') else exporting.srt(blocks,c['start'],c['end']),
        media_type="application/x-subrip",
        headers={
            "Content-Disposition": 'attachment; filename="legendas-corrigidas.srt"'
        },
    )


@router.post("/projects/{key}/clips/{cut_id}/render-preview")
def preview(key: str, cut_id: str, offset: float = 0):
    idle(key)
    p, c = find(key, cut_id)
    return make_job(
        key,
        "clip-preview",
        dict(
            cut_id=cut_id,
            version=editing.document(p, c)["version"],
            offset=max(0, min(offset, max(0, c["end"] - c["start"] - 0.1))),
        ),
    )


@router.get("/projects/{key}/assets/{name}")
def asset(key: str, name: str):
    p = get("projects", key)
    allowed = {p.get("thumbnail")}
    allowed.update(c.get("render_preview") for c in p.get("suggestions", []))
    allowed.update(c.get("thumbnail") for c in p.get("suggestions", []))
    allowed.update(frame['file'] for c in p.get('suggestions',[]) for frame in c.get('filmstrip',[]))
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
    import copy

    clean = copy.deepcopy(built[0])
    clean.update(id="builtin-clean", name="Clean")
    clean["caption_style"].update(size=44, karaoke=False, animation="fade", outline=1)
    neon = copy.deepcopy(built[4])
    neon.update(id="builtin-neon", name="Neon Código Leonida")
    neon["caption_style"].update(
        color="#39D7E8", highlight="#FF3FA4", outline_color="#172A46", animation="pop"
    )
    neon["layout"].update(background="#172A46", kind="webcam-top")
    neon["caption_style"].update(color="#FFFFFF", highlight="#FFC857")
    built += [clean, neon]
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
    assets.font_file(p, template["caption_style"]["font"])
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
