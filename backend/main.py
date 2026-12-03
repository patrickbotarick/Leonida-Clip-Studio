import asyncio
import os
import shutil
import time
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, model_validator

from . import analysis, exporting, media, transcription
from .jobs import Supervisor
from .store import DATA, ROOT, all_rows, get, identifier, make_job, project_dir, put

supervisor = Supervisor()


@asynccontextmanager
async def lifespan(app):
    supervisor.start()
    yield
    supervisor.close()


app = FastAPI(title="Leonida Clip Studio", lifespan=lifespan)


@app.middleware("http")
async def loopback_only(request: Request, call_next):
    host = request.headers.get("host", "").split(":")[0]
    origin = request.headers.get("origin")
    if host not in ("127.0.0.1", "localhost", "testserver"):
        return JSONResponse({"detail": "Host não permitido"}, status_code=403)
    if (
        request.method not in ("GET", "HEAD", "OPTIONS")
        and origin
        and origin
        not in (
            f"{request.url.scheme}://{request.url.netloc}",
            "http://127.0.0.1:5173",
            "http://localhost:5173",
        )
    ):
        return JSONResponse(
            {"detail": "Origem não permitida; abra pelo endereço local do aplicativo."},
            status_code=403,
        )
    return await call_next(request)


@app.exception_handler(KeyError)
async def missing(request, exc):
    return JSONResponse({"detail": "Projeto ou tarefa não encontrado"}, status_code=404)


@app.exception_handler(ValueError)
async def invalid(request, exc):
    return JSONResponse({"detail": str(exc)}, status_code=400)


@app.exception_handler(OSError)
async def file_error(request, exc):
    return JSONResponse(
        {
            "detail": "Falha ao ler/gravar arquivo. Confira espaço livre, permissão e se o arquivo ainda existe."
        },
        status_code=400,
    )


def idle(project_id):
    if any(
        j["project_id"] == project_id and j["status"] in ("running", "queued")
        for j in all_rows("jobs")
    ):
        raise HTTPException(
            409,
            "Aguarde ou cancele a tarefa deste projeto antes de editar ou iniciar outra.",
        )


class AnalyzeConfig(BaseModel):
    ollama_device: str = Field(default="auto", pattern="^(auto|cpu)$")
    profile: str = Field(default="Gameplay", pattern="^(Gameplay|Comentário|Geral)$")
    minimum: float = Field(default=30, ge=2, le=600)
    target: float = Field(default=60, ge=2, le=600)
    maximum: float = Field(default=90, ge=2, le=600)
    count: int = Field(default=5, ge=1, le=20)
    instruction: str = Field(
        default="Priorize reações engraçadas, conversas interessantes e momentos de tensão. Evite lobby e espera.",
        max_length=2000,
    )
    scope_start: float = Field(default=0, ge=0, allow_inf_nan=False)
    scope_end: float = Field(gt=0, allow_inf_nan=False)
    aux_tracks: list[int] = Field(default_factory=list, max_length=16)
    ollama_address: str = "http://127.0.0.1:11434"
    ollama_model: str = Field(default="", max_length=150)

    @model_validator(mode="after")
    def bounds(self):
        if (
            not self.minimum <= self.target <= self.maximum
            or self.scope_start >= self.scope_end
        ):
            raise ValueError("Use mínimo ≤ alvo ≤ máximo e início < fim.")
        analysis.local_ollama(self.ollama_address)
        return self


class TranscribeConfig(BaseModel):
    speech_track: int
    model: str = Field(default="base", pattern="^(tiny|base|small|medium|large-v3)$")
    device: str = Field(default="auto", pattern="^(auto|cpu|cuda)$")
    allow_download: bool = False
    scope_start: float = Field(default=0, ge=0, allow_inf_nan=False)
    scope_end: float = Field(gt=0, allow_inf_nan=False)


class TrackConfig(BaseModel):
    track: int | None = None
    start: float = Field(default=0, ge=0, allow_inf_nan=False)


class ExportConfig(BaseModel):
    use_edit: bool = True
    ids: list[str] = Field(min_length=1, max_length=20)
    output_track: int | None = None
    mode: str = Field(
        default="horizontal", pattern="^(horizontal|vertical-fit|vertical-crop)$"
    )
    crop_x: float = Field(default=0.5, ge=0, le=1, allow_inf_nan=False)
    burn_subtitles: bool = False


@app.get("/api/health")
def health():
    return {"name": "Leonida Clip Studio", "root": str(ROOT), "pid": os.getpid()}


@app.get("/api/diagnostics")
def diagnostics():
    tools = {}
    for name in ("ffmpeg", "ffprobe"):
        try:
            tools[name] = media.binary(name)
        except RuntimeError as exc:
            tools[name] = str(exc)
    import json, subprocess

    try:
        gpu = (
            subprocess.check_output(
                [
                    "nvidia-smi",
                    "--query-gpu=name,memory.total,memory.free,driver_version",
                    "--format=csv,noheader",
                ],
                timeout=4,
                creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0,
            )
            .decode()
            .strip()
        )
    except Exception:
        gpu = "NVIDIA-SMI indisponível"
    hardware = (
        json.loads((DATA / "hardware.json").read_text(encoding="utf-8"))
        if (DATA / "hardware.json").exists()
        else {"cuda_validated": False}
    )
    try:
        import httpx

        with httpx.Client(timeout=2, trust_env=False) as client:
            ollama_runtime = (
                client.get("http://127.0.0.1:11434/api/ps").json().get("models", [])
            )
    except Exception:
        ollama_runtime = []
    from .diagnostics import quick

    return dict(
        checks=quick(),
        ollama_runtime=[
            dict(name=m.get("name"), size_vram=m.get("size_vram"), size=m.get("size"))
            for m in ollama_runtime
        ],
        gpu=gpu,
        hardware=hardware,
        tools=tools,
        models=transcription.MODELS,
        model_dir=str(DATA / "models"),
        free_gb=round(shutil.disk_usage(DATA).free / 1024**3, 1),
        data_dir=str(DATA),
        recommendation="CPU int8 e base/small inicialmente. CUDA requer cuBLAS/cuDNN compatíveis; há fallback para CPU.",
    )


@app.get("/api/help/installation")
def installation_help():
    return Response(
        (ROOT / "INSTALACAO.md").read_text(encoding="utf-8"),
        media_type="text/plain; charset=utf-8",
    )


@app.get("/api/ollama")
def ollama(address: str = "http://127.0.0.1:11434"):
    try:
        return dict(available=True, models=analysis.available_models(address))
    except Exception as exc:
        return dict(
            available=False,
            models=[],
            message=analysis.context_failure(exc)["message"],
            diagnostic=analysis.context_failure(exc),
        )


@app.get("/api/projects")
def projects():
    from .library import summary

    tasks = all_rows("jobs")
    return [summary(p, tasks) for p in all_rows("projects")]


@app.post("/api/import")
async def import_video(request: Request, filename: str, entry_mode: str = "long"):
    if entry_mode not in ("long", "clip"):
        raise ValueError("Escolha vídeo longo ou corte pronto.")
    name = Path(filename.replace("\\", "/")).name
    ext = Path(name).suffix.lower()
    if ext not in (".mp4", ".mkv", ".mov"):
        raise ValueError("Escolha MP4, MKV ou MOV.")
    key = identifier()
    directory = project_dir(key)
    source = directory / ("original" + ext)
    project = dict(
        id=key,
        name=name[:240],
        original_name=name,
        source_kind="file",
        entry_mode=entry_mode,
        source=str(source),
        workspace=str(directory),
        status="uploading",
        created=time.time(),
        segments=[],
        suggestions=[],
        exports=[],
    )
    put("projects", project)
    temp = source.with_suffix(".upload")
    try:
        with temp.open("wb") as handle:
            async for chunk in request.stream():
                if shutil.disk_usage(directory).free < len(chunk) + 64 * 1024 * 1024:
                    raise ValueError("Espaço insuficiente para importar o vídeo.")
                await asyncio.to_thread(handle.write, chunk)
        temp.replace(source)
        project["status"] = "imported"
        put("projects", project)
        return dict(project_id=key, job=make_job(key, "inspect", {}))
    except Exception:
        temp.unlink(missing_ok=True)
        project["status"] = "upload_interrupted"
        put("projects", project)
        raise


@app.get("/api/projects/{key}")
def project(key: str):
    p = get("projects", key)
    from .library import safe

    for a in p.get("assets", []):
        path = project_dir(key) / a.get("file", "__missing__")
        a["available"] = safe(path, DATA) and path.is_file()
    for c in p.get("suggestions", []):
        if c.get("edit"):
            from .editing import document

            c["edit"] = document(p, c)
        if "history" in c:
            c["history"] = {k: len(v) for k, v in c["history"].items()}
    return p


class AudioSettings(BaseModel):
    speech_track: int | None = None
    output_track: int | None = None
    aux_tracks: list[int] = Field(default_factory=list, max_length=16)


@app.patch("/api/projects/{key}/settings")
def audio_settings(key: str, config: AudioSettings):
    idle(key)
    p = get("projects", key)
    for track in (config.speech_track, config.output_track, *config.aux_tracks):
        media.validate_track(p["meta"], track, optional=True)
    p["audio_settings"] = config.model_dump()
    return put("projects", p)


def scope(project, config):
    if (
        not 0
        <= config.scope_start
        < config.scope_end
        <= project["meta"]["duration"] + 0.001
    ):
        raise ValueError("Intervalo de processamento fora dos limites do vídeo.")


@app.post("/api/projects/{key}/transcribe")
def transcribe(key: str, config: TranscribeConfig):
    idle(key)
    p = get("projects", key)
    scope(p, config)
    media.validate_track(p["meta"], config.speech_track)
    return make_job(key, "transcribe", config.model_dump())


@app.post("/api/projects/{key}/analyze")
def analyze(key: str, config: AnalyzeConfig):
    idle(key)
    p = get("projects", key)
    scope(p, config)
    for track in config.aux_tracks:
        media.validate_track(p["meta"], track)
    return make_job(key, "analyze", config.model_dump())


@app.post("/api/projects/{key}/media/{kind}")
def media_job(key: str, kind: str, config: TrackConfig):
    if kind not in ("sample", "preview"):
        raise HTTPException(404)
    idle(key)
    p = get("projects", key)
    media.validate_track(p["meta"], config.track, optional=kind == "preview")
    if config.start >= p["meta"]["duration"]:
        raise ValueError("Início da amostra fora do vídeo")
    return make_job(key, kind, config.model_dump())


@app.post("/api/projects/{key}/export")
def export(key: str, config: ExportConfig):
    idle(key)
    p = get("projects", key)
    media.validate_track(p["meta"], config.output_track, optional=True)
    valid = {s["id"] for s in p.get("suggestions", []) if s["status"] == "approved"}
    if not set(config.ids) <= valid:
        raise ValueError("Somente cortes aprovados podem ser exportados.")
    return make_job(key, "export", config.model_dump())


class Review(BaseModel):
    title: str = Field(max_length=160)
    start: float = Field(ge=0, allow_inf_nan=False)
    end: float = Field(gt=0, allow_inf_nan=False)
    status: str = Field(pattern="^(pending|approved|discarded)$")


@app.patch("/api/projects/{key}/suggestions/{cut_id}")
def review(key: str, cut_id: str, edit: Review):
    idle(key)
    p = get("projects", key)
    if not edit.start < edit.end <= p["meta"]["duration"]:
        raise ValueError("Limites do corte inválidos")
    cut = next((s for s in p["suggestions"] if s["id"] == cut_id), None)
    if not cut:
        raise HTTPException(404)
    if cut["title"] != edit.title:
        cut["title_origin"] = "manual"
    cut.update(edit.model_dump())
    if p.get("editorial") != "completed":
        p["editorial"] = "in_review"
    return put("projects", p)


class Caption(BaseModel):
    text: str = Field(max_length=3000)


@app.patch("/api/projects/{key}/segments/{segment_id}")
def caption(key: str, segment_id: int, edit: Caption):
    idle(key)
    p = get("projects", key)
    segment = next((s for s in p["segments"] if s["id"] == segment_id), None)
    if not segment:
        raise HTTPException(404)
    segment.update(text=edit.text, edited=True)
    return put("projects", p)


@app.get("/api/projects/{key}/transcript.srt")
def transcript(key: str):
    p = get("projects", key)
    return Response(
        exporting.srt(p.get("segments", []), 0, p["meta"]["duration"]),
        media_type="application/x-subrip",
        headers={"Content-Disposition": 'attachment; filename="transcricao.srt"'},
    )


@app.get("/api/projects/{key}/files/{name}")
def project_file(key: str, name: str):
    p = get("projects", key)
    if name not in (p.get("preview"), p.get("sample")):
        raise HTTPException(404)
    path = project_dir(key) / name
    if not path.is_file():
        raise HTTPException(
            404, "Arquivo gerado removido; reprocesse a prévia/amostra."
        )
    return FileResponse(path)


@app.get("/api/projects/{key}/exports/{job_id}/{name}")
def export_file(key: str, job_id: str, name: str, download: bool = True):
    p = get("projects", key)
    result = next((e for e in p.get("exports", []) if e["job_id"] == job_id), None)
    if (
        not result
        or name not in result["files"]
        or Path(name).name != name
        or not job_id.isalnum()
        or ".partial" in name
    ):
        raise HTTPException(404)
    folder = (project_dir(key) / "exports" / job_id).resolve()
    path = (folder / name).resolve()
    if path.parent != folder or not path.is_file():
        raise HTTPException(
            404,
            "Arquivo exportado removido ou indisponível. Exporte novamente o corte.",
        )
    if path.suffix == ".mp4" and name not in [
        c.get("mp4") for c in result.get("cuts", []) if c.get("status") == "success"
    ]:
        raise HTTPException(404, "Vídeo ainda não validado como resultado final.")
    return FileResponse(
        path,
        filename=name,
        content_disposition_type="attachment" if download else "inline",
        media_type="video/mp4" if path.suffix == ".mp4" else None,
    )


@app.get("/api/projects/{key}/exports/{job_id}/{name}/poster")
def export_poster(key: str, job_id: str, name: str):
    response = export_file(key, job_id, name, False)
    path = Path(response.path)
    if path.suffix != ".mp4":
        raise HTTPException(400, "Poster requer vídeo validado.")
    import hashlib

    signature = hashlib.sha256(
        f"{name}:{path.stat().st_size}:{path.stat().st_mtime_ns}".encode()
    ).hexdigest()[:24]
    poster = path.parent / f"poster-{signature}.jpg"
    if not poster.exists():
        media.ffmpeg(
            ["-ss", "0", "-i", path, "-frames:v", "1", "-vf", "scale=360:-2", poster]
        )
    return FileResponse(poster, media_type="image/jpeg")


@app.get("/api/jobs")
def jobs():
    return all_rows("jobs")[:200]


@app.post("/api/jobs/{key}/cancel")
def cancel(key: str):
    j = get("jobs", key)
    if j["status"] in ("queued", "running"):
        j["cancel"] = True
        put("jobs", j)
    return j


@app.post("/api/jobs/{key}/resume")
def resume(key: str):
    j = get("jobs", key)
    if j["status"] not in ("error", "cancelled", "interrupted"):
        raise ValueError("Esta tarefa não precisa ser retomada")
    idle(j["project_id"])
    config = dict(j["config"])
    if j["kind"] == "export":
        p = get("projects", j["project_id"])
        prior = next((e for e in p.get("exports", []) if e["job_id"] == key), {})
        done = {c["id"] for c in prior.get("cuts", [])}
        config["ids"] = [cid for cid in config["ids"] if cid not in done]
        if not config["ids"]:
            raise ValueError("Todos os vídeos desta tentativa já foram validados.")
    return make_job(j["project_id"], j["kind"], config)


from .studio import router as studio_router

app.include_router(studio_router)
from .library import router as library_router

app.include_router(library_router)
from .revision import router as revision_router

app.include_router(revision_router)

if (ROOT / "frontend" / "dist").is_dir():
    app.mount(
        "/", StaticFiles(directory=ROOT / "frontend" / "dist", html=True), name="ui"
    )
