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
    db.execute(
        "CREATE TABLE IF NOT EXISTS caption_presets (id TEXT PRIMARY KEY, body TEXT NOT NULL)"
    )
    db.execute(
        "CREATE TABLE IF NOT EXISTS title_presets (id TEXT PRIMARY KEY, body TEXT NOT NULL)"
    )
    try:
        with db:
            yield db
    finally:
        db.close()


def merge_derived(project, kind):
    """Publish immutable-media derivatives without overwriting concurrent edits."""
    with connect() as db:
        db.execute('BEGIN IMMEDIATE')
        row=db.execute('SELECT body FROM projects WHERE id=?',(project['id'],)).fetchone()
        if not row:raise KeyError(project['id'])
        current=json.loads(row[0])
        if kind=='waveform':current['waveform']=project['waveform']
        elif kind=='filmstrip':
            frames={c['id']:c['filmstrip'] for c in project['suggestions'] if 'filmstrip' in c}
            for c in current['suggestions']:
                if c['id'] in frames:c['filmstrip']=frames[c['id']]
        else:raise ValueError('Derivado desconhecido')
        current['updated']=time.time()
        db.execute('UPDATE projects SET body=? WHERE id=?',(json.dumps(current,ensure_ascii=False),current['id']))


def put(table, obj):
    assert table in (
        "projects",
        "jobs",
        "templates",
        "caption_presets",
        "title_presets",
    )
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
    assert table in (
        "projects",
        "jobs",
        "templates",
        "caption_presets",
        "title_presets",
    )
    with connect() as db:
        row = db.execute(f"SELECT body FROM {table} WHERE id=?", (key,)).fetchone()
    if not row:
        raise KeyError(key)
    obj = json.loads(row[0])
    if table == "projects":
        from .library import migrate

        migrate(obj)
    return obj


def all_rows(table):
    assert table in (
        "projects",
        "jobs",
        "templates",
        "caption_presets",
        "title_presets",
    )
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


def make_job(project_id, kind, config, status="queued"):
    job = dict(
        id=identifier(),
        project_id=project_id,
        kind=kind,
        config=config,
        status=status,
        stage="Na fila" if status == "queued" else "Importando asset",
        progress=None,
        created=time.time(),
        cancel=False,
    )
    with connect() as db:
        db.execute("BEGIN IMMEDIATE")
        row = db.execute(
            "SELECT body FROM projects WHERE id=?", (project_id,)
        ).fetchone()
        if not row:
            raise KeyError(project_id)
        if json.loads(row[0]).get("organization") == "trash":
            raise ValueError("Restaure o projeto da lixeira antes de iniciar tarefas.")
        project = json.loads(row[0])
        selected = set(
            config.get("ids", []) + ([config["cut_id"]] if config.get("cut_id") else [])
        )
        job["cut_titles"] = [
            c["title"] for c in project.get("suggestions", []) if c["id"] in selected
        ]
        job["updated"] = time.time()
        db.execute(
            "INSERT INTO jobs VALUES (?, ?)",
            (job["id"], json.dumps(job, ensure_ascii=False)),
        )
    return job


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
            if job["kind"] == "export":
                interrupted_export(job, "interrupted")
    for project in all_rows("projects"):
        if project.get("status") == "uploading":
            project["status"] = "upload_interrupted"
            put("projects", project)


def interrupted_export(job, state="cancelled"):
    p = get("projects", job["project_id"])
    e = next((e for e in p.get("exports", []) if e["job_id"] == job["id"]), None)
    if e:
        e.update(outcome=state, complete=False)
        completed = {c["id"] for c in e.get("cuts", [])}
        failed = {c["cut_id"] for c in e.get("errors", [])}
        for c in p.get("suggestions", []):
            if c["id"] in job["config"]["ids"] and c["id"] not in completed | failed:
                e.setdefault("errors", []).append(
                    dict(
                        cut_id=c["id"],
                        title=c["title"],
                        error="Render cancelado/interrompido antes da validação.",
                    )
                )
        put("projects", p)
        manifest = project_dir(p["id"]) / "exports" / job["id"] / "projeto.json"
        if manifest.is_file():
            try:
                saved = json.loads(manifest.read_text(encoding="utf-8"))
                saved.update(
                    outcome=state, processing_finished=False, errors=e.get("errors", [])
                )
                atomic_json(manifest, saved)
            except (OSError, ValueError):
                # SQLite remains authoritative if the disk cannot update the optional manifest.
                pass
