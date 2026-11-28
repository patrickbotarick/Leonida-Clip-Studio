"""Read-only quick checks. Detection and measured inference are distinct states."""

import ctypes
import importlib.metadata
import json
import os
import platform
import shutil
import subprocess
import sys
import time

from . import assets, media
from .store import DATA


def quick():
    items = []
    now = time.time()

    def add(name, state, result, action, detail="", tested=None):
        items.append(
            dict(
                name=name,
                state=state,
                result=result,
                action=action,
                detail=detail,
                tested_at=tested or now,
            )
        )

    try:
        if os.name == "nt":
            raw = subprocess.check_output(
                [
                    "powershell.exe",
                    "-NoProfile",
                    "-Command",
                    "@{cpu=(Get-CimInstance Win32_Processor).Name;ram=(Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory} | ConvertTo-Json -Compress",
                ],
                timeout=8,
                creationflags=subprocess.CREATE_NO_WINDOW,
            ).decode()
            machine = json.loads(raw)
        else:
            machine = dict(cpu=platform.processor(), ram=0)
        add(
            "CPU / RAM",
            "detected",
            f"{machine['cpu']} · {round(machine['ram'] / 1024**3, 1)} GiB RAM",
            "Use o teste real CPU/GPU para medir a transcrição.",
        )
    except Exception as exc:
        add(
            "CPU / RAM",
            "attention",
            platform.machine(),
            "Confira o sistema operacional.",
            str(exc),
        )
    add(
        "Python / ambiente virtual",
        "validated" if sys.prefix != sys.base_prefix else "attention",
        platform.python_version(),
        "Execute Configurar Leonida Clip Studio.bat para reconstruir o ambiente.",
        sys.executable,
    )
    add(
        "Armazenamento",
        "detected",
        f"{round(shutil.disk_usage(DATA).free / 1024**3, 1)} GiB livres",
        "Consulte o armazenamento nas ações de cada projeto.",
    )
    for tool in ("ffmpeg", "ffprobe"):
        try:
            result = (
                media.run([media.binary(tool), "-version"])
                .decode(errors="replace")
                .splitlines()[0]
            )
            add(
                tool,
                "validated",
                result,
                "Execute o configurador se precisar reparar.",
                media.binary(tool),
            )
        except Exception as exc:
            add(
                tool,
                "failed",
                "Indisponível",
                "Execute Configurar Leonida Clip Studio.bat.",
                str(exc),
            )
    try:
        filters = media.run([media.binary("ffmpeg"), "-filters"]).decode(
            errors="replace"
        )
        fonts = assets.system_fonts()
        add(
            "Fontes / legendas",
            "validated" if " ass " in filters and fonts else "attention",
            f"{len(fonts)} famílias verificadas · libass {'presente' if ' ass ' in filters else 'ausente'}",
            "Selecione ou importe uma fonte estática no editor.",
        )
    except Exception as exc:
        add(
            "Fontes / legendas",
            "failed",
            "Verificação falhou",
            "Execute o configurador.",
            str(exc),
        )
    installed = []
    from faster_whisper.utils import download_model
    from .transcription import MODELS

    for name in MODELS:
        try:
            download_model(name, cache_dir=str(DATA / "models"), local_files_only=True)
            installed.append(name)
        except Exception:
            pass
    add(
        "Whisper",
        "detected",
        f"faster-whisper {importlib.metadata.version('faster-whisper')} · modelos: {', '.join(installed) or 'nenhum'}",
        "Instale um modelo pela análise; teste real requer fala e autorização explícita.",
    )
    try:
        from .hardware import prepare_cuda, identity

        prepare_cuda()
        if os.name == "nt":
            ctypes.WinDLL("cublas64_12.dll")
            ctypes.WinDLL("cudnn64_9.dll")
        import ctranslate2

        count = ctranslate2.get_cuda_device_count()
        saved = (
            json.loads((DATA / "hardware.json").read_text(encoding="utf-8"))
            if (DATA / "hardware.json").exists()
            else {}
        )
        valid = (
            saved.get("cuda_validated") and saved.get("device_identity") == identity()
        )
        add(
            "CUDA / Whisper",
            "validated" if valid else "not_tested",
            f"{count} dispositivo(s) · bibliotecas disponíveis"
            + (
                " · inferência real confirmada"
                if valid
                else " · inferência não comprovada"
            ),
            "Execute o benchmark real com base já instalado.",
            json.dumps(saved, ensure_ascii=False) if saved else "Sem teste anterior",
            saved.get("tested_at") if valid else None,
        )
    except Exception as exc:
        add(
            "CUDA / Whisper",
            "optional_unavailable",
            "Bibliotecas CUDA indisponíveis",
            "Consulte INSTALACAO.md e scripts/setup-gpu.ps1. CPU permanece disponível.",
            str(exc),
        )
    try:
        from .hardware import identity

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
        add(
            "GPU / driver / VRAM",
            "detected",
            gpu,
            "A memória livre é momentânea; feche outros consumidores antes de testar.",
        )
    except Exception as exc:
        add(
            "GPU / driver / VRAM",
            "not_tested",
            "NVIDIA-SMI indisponível",
            "Use CPU.",
            str(exc),
        )
    try:
        from .analysis import available_models

        models = available_models("http://127.0.0.1:11434")
        report_path = DATA / "validation" / "context.json"
        report = (
            json.loads(report_path.read_text(encoding="utf-8"))
            if report_path.exists()
            else {}
        )
        validated = report.get("validated") and report.get("model") in models
        add(
            "Ollama",
            "validated" if validated else "detected",
            "Modelos: "
            + (", ".join(models) or "nenhum")
            + (
                f" · teste contextual {report.get('requested_device')} validado"
                if validated
                else " · teste contextual não validado"
            ),
            "Validação de estrutura/evidência não garante qualidade editorial. Escolha CPU se automático exceder tempo.",
            json.dumps(
                {
                    k: report.get(k)
                    for k in (
                        "model",
                        "validated",
                        "seconds",
                        "requested_device",
                        "error",
                    )
                },
                ensure_ascii=False,
            ),
            report.get("tested_at") if validated else None,
        )
    except Exception as exc:
        add(
            "Ollama",
            "optional_unavailable",
            "Servidor local indisponível",
            "Inicie seu Ollama ou consulte scripts/setup-ollama.ps1.",
            str(exc),
        )
    node = shutil.which("node")
    versions = [
        f"{n} {importlib.metadata.version(n)}" for n in ("yt-dlp", "yt-dlp-ejs")
    ]
    add(
        "YouTube / JavaScript",
        "detected" if node else "attention",
        ", ".join(versions),
        "Instale Node 22.12+ ou 24. Consulta e download requerem ação do usuário.",
        node or "Node ausente",
    )
    return items
