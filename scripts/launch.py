"""Local launcher with a selectable, reserved port and one server per project."""
import argparse
import json
import os
import socket
import sys
import threading
import time
import urllib.request
import webbrowser
from pathlib import Path

from backend.store import ROOT

HOST = "127.0.0.1"


def port_number(value):
    try:
        port = int(value)
    except (ValueError, TypeError):
        raise argparse.ArgumentTypeError("Informe uma porta entre 1024 e 65535.")
    if not 1024 <= port <= 65535:
        raise argparse.ArgumentTypeError("Informe uma porta entre 1024 e 65535.")
    return port


def reserve(port):
    listener = socket.socket()
    try:
        if os.name == "nt":
            listener.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        listener.bind((HOST, port))
        listener.listen(128)
        return listener
    except OSError:
        listener.close()
        raise


def read_json(path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def existing_url(runtime):
    """Never reopen another application's page just because its port is occupied."""
    state = read_json(runtime / "server.json")
    try:
        port = port_number(state.get("port"))
        url = f"http://{HOST}:{port}"
        with urllib.request.urlopen(url + "/api/health", timeout=2) as response:
            health = json.load(response)
        if health.get("name") == "Leonida Clip Studio" and Path(health["root"]).resolve() == ROOT:
            return url
    except (OSError, ValueError, KeyError, TypeError, argparse.ArgumentTypeError):
        pass
    return None


def choose_listener(requested, runtime, interactive):
    try:
        preferred = port_number(read_json(runtime / "launcher.json").get("port", 8765))
    except argparse.ArgumentTypeError:
        preferred = 8765
    while True:
        try:
            if requested is not None:
                port = requested
            elif interactive:
                value = input(f"Porta do Leonida [{preferred}] (1024-65535): ").strip()
                port = port_number(value or preferred)
            else:
                port = preferred
            return port, reserve(port)
        except argparse.ArgumentTypeError as exc:
            print(exc)
        except OSError:
            print(f"Porta {port} ocupada ou indisponivel. Nenhum processo foi encerrado.")
            if requested is not None or not interactive:
                raise SystemExit("Escolha outra porta: Abrir Leonida Clip Studio.bat --port 8766")
            preferred = min(port + 1, 65535)


def main(argv=None):
    parser = argparse.ArgumentParser(description="Iniciar Leonida em uma porta local escolhida.")
    parser.add_argument("--port", type=port_number, default=os.environ.get("LEONIDA_PORT"))
    parser.add_argument("--no-browser", action="store_true")
    args = parser.parse_args(argv)
    os.chdir(ROOT)
    if not (ROOT / "frontend" / "dist" / "index.html").exists():
        raise SystemExit("Interface nao compilada. Execute Configurar Leonida Clip Studio.bat.")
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
        lock.close()
        url = existing_url(runtime)
        if not url:
            raise SystemExit("Este projeto esta iniciando ou encerrando. Aguarde e tente novamente.")
        print(f"Este projeto ja esta aberto: {url}. Encerre-o com Ctrl+C para trocar a porta.")
        if not args.no_browser:
            webbrowser.open(url)
        return
    listener = None
    try:
        port, listener = choose_listener(args.port, runtime, sys.stdin.isatty())
        url = f"http://{HOST}:{port}"
        (runtime / "launcher.json").write_text(json.dumps({"port": port}), encoding="utf-8")
        (runtime / "server.json").write_text(json.dumps({"port": port, "pid": os.getpid()}), encoding="utf-8")

        def open_when_ready():
            for _ in range(80):
                if existing_url(runtime) == url:
                    if not args.no_browser:
                        webbrowser.open(url)
                    return
                time.sleep(0.25)

        threading.Thread(target=open_when_ready, daemon=True).start()
        print(f"Leonida Clip Studio: {url}\nPara encerrar com seguranca, pressione Ctrl+C nesta janela.")
        import uvicorn
        if os.name == "nt":
            import asyncio
            asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
        config = uvicorn.Config("backend.main:app", host=HOST, port=port, access_log=False)
        uvicorn.Server(config).run(sockets=[listener])
    finally:
        if listener:
            listener.close()
        if read_json(runtime / "server.json").get("pid") == os.getpid():
            (runtime / "server.json").unlink(missing_ok=True)
        lock.close()


if __name__ == "__main__":
    main()
