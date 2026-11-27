import json
import os
import sqlite3
import time
import uuid
from contextlib import contextmanager
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = Path(os.environ.get("LEONIDA_DATA", ROOT / "data")).resolve()


@contextmanager
def connect():
    DATA.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(DATA / "studio.sqlite3", timeout=30)
    db.execute("PRAGMA journal_mode=WAL")
    db.execute(
        "CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, body TEXT NOT NULL)"
    )
    db.execute(
        "CREATE TABLE IF NOT EXISTS jobs (id TEXT PRIMARY KEY, body TEXT NOT NULL)"
    )
    db.execute(
        "CREATE TABLE IF NOT EXISTS templates (id TEXT PRIMARY KEY, body TEXT NOT NULL)"
    )
    try:
        with db:
            yield db
    finally:
        db.close()


def put(table, obj):
    assert table in ("projects", "jobs", "templates")
    obj["updated"] = time.time()
    with connect() as db:
        if table == "jobs":
            db.execute("BEGIN IMMEDIATE")
            existing = db.execute(
                "SELECT body FROM jobs WHERE id=?", (obj["id"],)
            ).fetchone()
            if existing:
                obj["cancel"] = obj.get("cancel", False) or json.loads(existing[0]).get(
                    "cancel", False
                )
        db.execute(
            f"INSERT OR REPLACE INTO {table} VALUES (?, ?)",
            (obj["id"], json.dumps(obj, ensure_ascii=False)),
        )
    return obj


def get(table, key):
    assert table in ("projects", "jobs", "templates")
    with connect() as db:
        row = db.execute(f"SELECT body FROM {table} WHERE id=?", (key,)).fetchone()
    if not row:
        raise KeyError(key)
    return json.loads(row[0])


def all_rows(table):
    assert table in ("projects", "jobs", "templates")
    with connect() as db:
        rows = db.execute(f"SELECT body FROM {table}").fetchall()
    return sorted(
        (json.loads(r[0]) for r in rows),
        key=lambda r: r.get("created", 0),
        reverse=True,
    )


def identifier():
    return uuid.uuid4().hex


def atomic_json(path, value):
    temporary = path.with_suffix(path.suffix + ".partial")
    temporary.write_text(json.dumps(value, ensure_ascii=False), encoding="utf-8")
    temporary.replace(path)


def project_dir(project_id):
    if not project_id.isalnum():
        raise ValueError("Identificador inválido")
    path = DATA / "projects" / project_id
    path.mkdir(parents=True, exist_ok=True)
    return path


def make_job(project_id, kind, config):
    job = dict(
        id=identifier(),
        project_id=project_id,
        kind=kind,
        config=config,
        status="queued",
        stage="Na fila",
        progress=None,
        created=time.time(),
        cancel=False,
    )
    return put("jobs", job)


def progress(job_id, stage, value=None):
    job = get("jobs", job_id)
    if job.get("cancel"):
        raise InterruptedError("Tarefa cancelada")
    job.update(stage=stage, progress=value)
    put("jobs", job)


def recover():
    for job in all_rows("jobs"):
        if job["status"] in ("running", "queued"):
            job.update(
                status="interrupted",
                stage="Interrompida ao encerrar; retome ou reprocesse.",
                progress=None,
            )
            put("jobs", job)
    for project in all_rows("projects"):
        if project.get("status") == "uploading":
            project["status"] = "upload_interrupted"
            put("projects", project)
