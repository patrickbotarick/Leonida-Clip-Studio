"""Project lifecycle and conservative managed-file maintenance.

Filesystem operations hold the same SQLite write lock as job creation. Never walk
through reparse points, accept client paths, or remove another project's references.
"""

import json
import os
import stat
import time
from pathlib import Path

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field, ConfigDict

from .store import DATA, connect, get

router = APIRouter(prefix="/api")


def migrate(p):
    p.setdefault("organization", "active")
    p.setdefault(
        "editorial",
        "in_review"
        if any(c.get("edit") or c.get("edited_at") for c in p.get("suggestions", []))
        else "pending",
    )
    p.setdefault("description", "")
    p.setdefault("tags", [])
    p.setdefault(
        "original_name",
        p.get("name")
        if Path(p.get("name", "")).suffix.lower() in (".mp4", ".mkv", ".mov", ".webm")
        else Path(p.get("source", "")).name or None,
    )
    p.setdefault("source_kind", "file")
    p["schema_version"] = 5
    return p


def processing(p, jobs):
    own = sorted(
        (j for j in jobs if j["project_id"] == p["id"]),
        key=lambda j: j.get("created", 0),
        reverse=True,
    )
    if any(j["status"] in ("queued", "running") for j in own):
        return (
            "importing"
            if any(
                j["kind"] in ("inspect", "youtube-info", "youtube-download")
                and j["status"] in ("queued", "running")
                for j in own
            )
            else "processing"
        )
    if p.get("status") == "uploading":
        return "importing"
    if own and own[0]["status"] in ("error", "partial"):
        return "failed"
    if (
        own
        and own[0]["status"] in ("interrupted", "cancelled")
        or p.get("status") == "upload_interrupted"
    ):
        return "interrupted"
    return "ready" if p.get("meta") else "pending"


def summary(p, jobs):
    p = migrate(p)
    fields = (
        "id",
        "name",
        "created",
        "updated",
        "status",
        "meta",
        "organization",
        "editorial",
        "description",
        "tags",
        "trashed_at",
        "thumbnail",
        "source_kind",
        "original_name",
        "deletion_error",
    )
    return {
        **{k: p.get(k) for k in fields},
        "processing": processing(p, jobs),
        "cut_count": len(p.get("suggestions", [])),
        "export_count": sum(len(e.get("cuts", [])) for e in p.get("exports", [])),
        "processing_error": next(
            (
                j.get("error")
                for j in sorted(jobs, key=lambda j: j.get("created", 0), reverse=True)
                if j["project_id"] == p["id"]
            ),
            None,
        ),
    }


def rows(db, table):
    return [json.loads(r[0]) for r in db.execute(f"SELECT body FROM {table}")]


def save(db, p):
    db.execute(
        "UPDATE projects SET body=? WHERE id=?",
        (json.dumps(p, ensure_ascii=False), p["id"]),
    )


def locked_project(db, key):
    row = db.execute("SELECT body FROM projects WHERE id=?", (key,)).fetchone()
    if not row:
        raise KeyError(key)
    return migrate(json.loads(row[0]))


def assert_idle(db, p):
    if p.get("status") == "uploading" or any(
        j["project_id"] == p["id"] and j["status"] in ("queued", "running")
        for j in rows(db, "jobs")
    ):
        raise HTTPException(
            409,
            "Há tarefa ativa. Cancele-a em Tarefas e aguarde seu encerramento antes de continuar.",
        )


def safe(path, root):
    """Check every component, including junctions on Windows, before any IO."""
    path, root = Path(os.path.abspath(path)), Path(os.path.abspath(root))
    if not path.is_relative_to(root):
        return False
    for component in (
        root,
        *reversed(path.parents[: len(path.parts) - len(root.parts) - 1]),
        path,
    ):
        try:
            info = component.lstat()
        except FileNotFoundError:
            continue
        if stat.S_ISLNK(info.st_mode) or getattr(info, "st_file_attributes", 0) & 0x400:
            return False
    return path.resolve().is_relative_to(root.resolve())


def root_for(key):
    if not key.isalnum():
        raise ValueError("Identificador inválido")
    root = DATA / "projects" / key
    if not safe(root, DATA):
        raise ValueError("Área gerenciada contém link ou caminho não autorizado.")
    return root


def strings(value):
    if isinstance(value, str):
        yield value
    elif isinstance(value, dict):
        for v in value.values():
            yield from strings(v)
    elif isinstance(value, list):
        for v in value:
            yield from strings(v)


def shared_files(db, key):
    result = set()
    for p in rows(db, "projects"):
        if p["id"] == key:
            continue
        base = DATA / "projects" / p["id"]
        for s in strings(p):
            # Relative references are interpreted against their owning project.
            path = Path(s)
            try:
                result.add(
                    os.path.normcase(
                        str((path if path.is_absolute() else base / path).resolve())
                    )
                )
            except (OSError, ValueError):
                pass
    return result


def inventory(db, p):
    root = root_for(p["id"])
    shared = shared_files(db, p["id"])
    sources = (
        {os.path.normcase(str(Path(p["source"]).resolve()))}
        if p.get("source")
        else set()
    )
    originals = set(sources)
    asset_paths = {a.get("file") for a in p.get("assets", [])}
    result = []
    if root.exists():
        for folder, dirs, files in os.walk(root, followlinks=False):
            dirs[:] = [d for d in dirs if safe(Path(folder) / d, root)]
            for name in files:
                path = Path(folder) / name
                if not safe(path, root) or not path.is_file():
                    continue
                rel = path.relative_to(root)
                normalized = os.path.normcase(str(path.resolve()))
                category = (
                    "original"
                    if normalized in sources or name.startswith("original.")
                    else "exports"
                    if rel.parts[0] == "exports"
                    else "assets"
                    if str(rel) in asset_paths
                    else "cache"
                    if name.startswith(
                        (
                            "preview-",
                            "clip-preview-",
                            "thumb-",
                            "audio-",
                            "pcm-",
                            "sample-",
                        )
                    )
                    and (name not in asset_paths)
                    or name == "poster.jpg"
                    else "other"
                )
                result.append(
                    dict(
                        path=path,
                        bytes=path.stat().st_size,
                        category=category,
                        shared=normalized in shared or path.stat().st_nlink > 1,
                    )
                )
    # A legacy project can reference a source in another managed project folder.
    # Include that usage in its panel, but never treat the foreign file as owned.
    if p.get("source"):
        source = Path(p["source"])
        if (
            safe(source, DATA)
            and source.is_file()
            and not source.resolve().is_relative_to(root.resolve())
        ):
            result.append(
                dict(
                    path=source,
                    bytes=source.stat().st_size,
                    category="original",
                    shared=True,
                )
            )
    return result, originals


def storage_result(db, p):
    files, _ = inventory(db, p)
    categories = {
        k: sum(f["bytes"] for f in files if f["category"] == k)
        for k in ("original", "assets", "cache", "exports", "other")
    }
    return dict(
        categories=categories,
        total_bytes=sum(categories.values()),
        reclaimable_bytes=sum(f["bytes"] for f in files if not f["shared"]),
        shared_bytes=sum(f["bytes"] for f in files if f["shared"]),
        cache_bytes=sum(
            f["bytes"] for f in files if f["category"] == "cache" and not f["shared"]
        ),
        managed_original_removed=any(
            f["category"] == "original" and not f["shared"] for f in files
        ),
    )


class Info(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str | None = Field(default=None, min_length=1, max_length=240)
    description: str | None = Field(default=None, max_length=10000)
    tags: list[str] | None = Field(default=None, max_length=30)
    editorial: str | None = Field(
        default=None, pattern="^(pending|in_review|completed)$"
    )


@router.patch("/projects/{key}/info")
def edit_info(key: str, data: Info):
    with connect() as db:
        db.execute("BEGIN IMMEDIATE")
        p = locked_project(db, key)
        assert_idle(db, p)
        patch = data.model_dump(exclude_none=True)
        if "name" in patch:
            patch["name"] = patch["name"].strip()
            if not patch["name"]:
                raise ValueError("Informe um nome para o projeto.")
        if "tags" in patch:
            patch["tags"] = list(
                dict.fromkeys(t.strip()[:80] for t in patch["tags"] if t.strip())
            )
        p.update(patch, updated=time.time())
        save(db, p)
    return p


class Lifecycle(BaseModel):
    action: str = Field(pattern="^(archive|trash|restore)$")


@router.post("/projects/{key}/lifecycle")
def lifecycle(key: str, data: Lifecycle):
    with connect() as db:
        db.execute("BEGIN IMMEDIATE")
        p = locked_project(db, key)
        assert_idle(db, p)
        state = p["organization"]
        if data.action == "trash":
            if state != "trash":
                p.update(
                    before_trash=state, organization="trash", trashed_at=time.time()
                )
        elif data.action == "archive":
            if state == "trash":
                raise ValueError("Restaure o projeto da lixeira primeiro.")
            p["organization"] = "archived"
        else:
            p["organization"] = (
                p.get("before_trash", "active") if state == "trash" else "active"
            )
            p.pop("trashed_at", None)
        p["updated"] = time.time()
        save(db, p)
    return p


@router.get("/projects/{key}/storage")
def storage(key: str):
    with connect() as db:
        return storage_result(db, locked_project(db, key))


@router.get("/projects/{key}/original-info")
def original_info(key: str):
    p = get("projects", key)
    source = Path(p.get("source") or "__missing__")
    available = safe(source, DATA) and source.is_file()
    return dict(
        available=available,
        name=p.get("original_name") or source.name,
        bytes=source.stat().st_size if available else None,
        width=p.get("meta", {}).get("width"),
        height=p.get("meta", {}).get("height"),
        source_kind=p.get("source_kind", "file"),
    )


@router.get("/projects/{key}/original")
def original(key: str, download: bool = True):
    p = get("projects", key)
    if not original_info(key)["available"]:
        raise HTTPException(
            404,
            "Vídeo original gerenciado ausente ou fora da área autorizada. Nenhum novo download foi iniciado.",
        )
    from .youtube import digest

    expected = p.get("source_sha256") or p.get("youtube_complete", {}).get("sha256")
    if expected and digest(p["source"]) != expected:
        raise HTTPException(
            409,
            "A integridade do vídeo armazenado divergiu. Fonte não entregue; confira o arquivo.",
        )
    return FileResponse(
        p["source"],
        filename=p.get("original_name") or Path(p["source"]).name,
        content_disposition_type="attachment" if download else "inline",
    )


class RestoreSource(BaseModel):
    confirmed: bool = False


@router.post("/projects/{key}/restore-source")
def restore_source(key: str, data: RestoreSource):
    from .store import make_job

    with connect() as db:
        db.execute("BEGIN IMMEDIATE")
        p = locked_project(db, key)
        assert_idle(db, p)
        if (
            not data.confirmed
            or p.get("source_kind") != "youtube"
            or not p.get("youtube_info")
        ):
            raise ValueError(
                "Confirme uma nova importação da origem YouTube deste projeto."
            )
        if original_info(key)["available"]:
            raise ValueError(
                "Já há um arquivo gerenciado disponível. Nenhum novo download foi iniciado."
            )
    return make_job(key, "restore-source", dict(quality=p["youtube_info"]["quality"]))


@router.post("/projects/{key}/clean-cache")
def clean_cache(key: str):
    with connect() as db:
        db.execute("BEGIN IMMEDIATE")
        p = locked_project(db, key)
        assert_idle(db, p)
        files, _ = inventory(db, p)
        removed, errors = [], []
        for f in files:
            if f["category"] != "cache" or f["shared"]:
                continue
            try:
                if not safe(f["path"], root_for(key)):
                    raise ValueError("Caminho deixou de ser autorizado")
                f["path"].unlink()
                removed.append(f["path"].name)
            except (OSError, ValueError) as exc:
                errors.append(str(exc))
        for name in ("preview", "sample", "thumbnail"):
            if p.get(name) in removed:
                p.pop(name, None)
        for c in p.get("suggestions", []):
            for name in ("thumbnail", "render_preview"):
                if c.get(name) in removed:
                    c.pop(name, None)
        # Asset video proxies are retained: their regeneration is not an explicit job yet.
        save(db, p)
    return dict(removed=len(removed), errors=errors)


class Delete(BaseModel):
    confirmed: bool = False
    name: str


@router.post("/projects/{key}/delete-permanently")
def delete_permanently(key: str, data: Delete):
    errors, released = [], 0
    with connect() as db:
        db.execute("BEGIN IMMEDIATE")
        p = locked_project(db, key)
        assert_idle(db, p)
        if p["organization"] != "trash" or not data.confirmed or data.name != p["name"]:
            raise HTTPException(
                409,
                "Exclusão permanente exige projeto na lixeira e confirmação explícita do nome.",
            )
        files, _ = inventory(db, p)
        for f in files:
            if f["shared"]:
                continue
            try:
                if not safe(f["path"], root_for(key)):
                    raise ValueError("Caminho deixou de ser autorizado")
                f["path"].unlink()
                released += f["bytes"]
            except (OSError, ValueError) as exc:
                errors.append(f"{f['path'].name}: {exc}")
        if errors:
            p["deletion_error"] = errors
            save(db, p)
        else:
            db.execute("DELETE FROM projects WHERE id=?", (key,))
            for j in rows(db, "jobs"):
                if j["project_id"] == key:
                    db.execute("DELETE FROM jobs WHERE id=?", (j["id"],))
    return dict(deleted=not errors, released_bytes=released, errors=errors)
