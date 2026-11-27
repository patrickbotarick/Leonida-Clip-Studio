import importlib.metadata
import json
import platform
import shutil
import sys

from backend import analysis, media
from backend.store import DATA, ROOT, connect


def main():
    with connect():
        pass
    result = {
        "project": str(ROOT),
        "os": platform.platform(),
        "python": sys.version,
        "data": str(DATA),
        "free_gb": round(shutil.disk_usage(DATA).free / 1024**3, 1),
    }
    ok = True
    for tool in ("ffmpeg", "ffprobe"):
        try:
            result[tool] = (
                media.run([media.binary(tool), "-version"])
                .decode(errors="replace")
                .splitlines()[0]
            )
        except Exception as exc:
            result[tool] = str(exc)
            ok = False
    for package in ("fastapi", "faster-whisper", "ctranslate2", "uvicorn"):
        result[package] = importlib.metadata.version(package)
    try:
        result["ollama_models"] = analysis.available_models("http://127.0.0.1:11434")
    except Exception:
        result["ollama"] = "Indisponivel; selecao basica habilitada."
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
