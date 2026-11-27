import json
import os
import socket
import sys
import threading
import urllib.request
import webbrowser
from pathlib import Path

from backend.store import ROOT


def main():
    os.chdir(ROOT)
    if not (ROOT / "frontend" / "dist" / "index.html").exists():
        raise SystemExit(
            "Interface nao compilada. Execute Configurar Leonida Clip Studio.bat."
        )
    runtime = ROOT / ".runtime"
    runtime.mkdir(exist_ok=True)
    lock = (runtime / "server.lock").open("a+b")
    lock.seek(0)
    lock.write(b"0")
    lock.flush()
    lock.seek(0)
    try:
        if os.name == "nt":
            import msvcrt

            msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
        else:
            import fcntl

            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        print("Este projeto ja esta aberto. Abrindo sua interface existente.")
        webbrowser.open("http://127.0.0.1:8765")
        return
    with socket.socket() as check:
        try:
            check.bind(("127.0.0.1", 8765))
        except OSError:
            raise SystemExit(
                "Porta 8765 ocupada. Nenhum processo foi encerrado. Feche a outra instancia/servico e tente novamente."
            )

    def open_when_ready():
        import time

        for _ in range(80):
            try:
                with urllib.request.urlopen(
                    "http://127.0.0.1:8765/api/health", timeout=1
                ) as response:
                    health = json.load(response)
                if Path(health["root"]).resolve() == ROOT:
                    if "--no-browser" not in sys.argv:
                        webbrowser.open("http://127.0.0.1:8765")
                    return
            except Exception:
                time.sleep(0.25)

    threading.Thread(target=open_when_ready, daemon=True).start()
    print(
        "Leonida Clip Studio: http://127.0.0.1:8765\nPara encerrar com seguranca, pressione Ctrl+C nesta janela."
    )
    import uvicorn

    if os.name == "nt":
        import asyncio

        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())

    uvicorn.run("backend.main:app", host="127.0.0.1", port=8765, access_log=False)
    lock.close()


if __name__ == "__main__":
    main()
