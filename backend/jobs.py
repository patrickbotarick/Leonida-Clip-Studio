import os
import subprocess
import sys
import threading
import time

from .store import ROOT, all_rows, get, put, recover


def terminate_tree(process):
    if process.poll() is not None:
        return
    if os.name == "nt":
        subprocess.run(
            ["taskkill", "/PID", str(process.pid), "/T", "/F"],
            capture_output=True,
            creationflags=subprocess.CREATE_NO_WINDOW,
        )
    else:
        import signal

        os.killpg(process.pid, signal.SIGTERM)
    process.wait(timeout=15)


class Supervisor:
    def __init__(self):
        self.stop = threading.Event()
        self.process = None
        self.thread = None
        self.lock = None

    def start(self):
        from .store import DATA

        DATA.mkdir(parents=True, exist_ok=True)
        self.lock = (DATA / "worker.lock").open("a+b")
        self.lock.seek(0)
        self.lock.write(b"0")
        self.lock.flush()
        self.lock.seek(0)
        try:
            if os.name == "nt":
                import msvcrt

                msvcrt.locking(self.lock.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl

                fcntl.flock(self.lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            self.lock.close()
            self.lock = None
            raise RuntimeError(
                "Esta área de dados já possui um serviço ativo. Encerre-o antes de executar outro serviço ou teste de modelos."
            )
        self.stop.clear()
        recover()
        self.thread = threading.Thread(target=self.loop, daemon=True)
        self.thread.start()

    def loop(self):
        while not self.stop.wait(0.3):
            queued = [j for j in all_rows("jobs") if j["status"] == "queued"]
            if not queued:
                continue
            job = min(queued, key=lambda j: j["created"])
            if job.get("cancel"):
                job.update(status="cancelled", stage="Cancelada")
                put("jobs", job)
                continue
            job.update(status="running", stage="Iniciando processo", progress=None)
            put("jobs", job)
            kwargs = (
                {"creationflags": subprocess.CREATE_NO_WINDOW}
                if os.name == "nt"
                else {"start_new_session": True}
            )
            self.process = subprocess.Popen(
                [sys.executable, "-m", "backend.worker", job["id"]], cwd=ROOT, **kwargs
            )
            while self.process.poll() is None:
                current = get("jobs", job["id"])
                if self.stop.is_set() or current.get("cancel"):
                    terminate_tree(self.process)
                    current.update(
                        status="interrupted" if self.stop.is_set() else "cancelled",
                        stage="Interrompida" if self.stop.is_set() else "Cancelada",
                        progress=None,
                    )
                    put("jobs", current)
                    if job["kind"] == "export":
                        from .store import interrupted_export

                        interrupted_export(
                            current,
                            "interrupted" if self.stop.is_set() else "cancelled",
                        )
                    break
                time.sleep(0.3)
            current = get("jobs", job["id"])
            if current["status"] == "running":
                current.update(
                    status="error",
                    stage="Processo terminou sem resultado. Reprocesse.",
                    progress=None,
                )
                put("jobs", current)
            self.process = None

    def close(self):
        self.stop.set()
        if self.thread:
            self.thread.join(timeout=20)
        if self.lock:
            self.lock.close()
            self.lock = None
