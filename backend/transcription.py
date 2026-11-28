import gc
import hashlib
import json
import wave
import time

from . import media
from .store import DATA, atomic_json, progress, project_dir

MODELS = {
    "tiny": "multilíngue, ~75 MB",
    "base": "multilíngue, ~145 MB",
    "small": "multilíngue, ~485 MB",
    "medium": "multilíngue, ~1,5 GB",
    "large-v3": "multilíngue, ~3 GB",
}


def shifted_segment(segment, offset, identifier):
    return dict(
        id=identifier,
        start=round(segment.start + offset, 3),
        end=round(segment.end + offset, 3),
        text=segment.text.strip(),
        words=[
            dict(
                start=round(w.start + offset, 3),
                end=round(w.end + offset, 3),
                word=w.word,
                probability=w.probability,
            )
            for w in (segment.words or [])
        ],
    )


def transcribe(project, config, job_id):
    from faster_whisper import WhisperModel

    model_name = config["model"]
    if model_name not in MODELS:
        raise ValueError("Modelo PT-BR não permitido")
    start, end = config["scope_start"], config["scope_end"]
    key = hashlib.sha256(
        json.dumps(
            {
                k: config[k]
                for k in ("model", "speech_track", "scope_start", "scope_end")
            },
            sort_keys=True,
        ).encode()
    ).hexdigest()[:20]
    cache = project_dir(project["id"]) / f"transcript-{key}.json"
    meta_cache = cache.with_suffix(".runtime.json")
    if cache.exists() and not config.get("benchmark"):
        project["transcription_runtime"] = (
            json.loads(meta_cache.read_text(encoding="utf-8"))
            if meta_cache.exists()
            else {
                "used": "cache legado",
                "requested": config.get("device", "auto"),
                "model": model_name,
            }
        )
        project["transcription_runtime"]["cache"] = True
        project["transcription_runtime"]["requested"] = config.get("device", "auto")
        project["transcription_runtime"]["cache_note"] = (
            "Cache reutilizado; nenhuma nova inferência. Dispositivo/precisão descrevem a execução que gerou o cache."
        )
        return json.loads(cache.read_text(encoding="utf-8")), "cache"
    wav = media.audio(project, config["speech_track"], start, end, job_id)
    root = DATA / "models"
    progress(job_id, "Carregando modelo local; download somente se autorizado")
    requested = config.get("device", "auto")
    hardware = DATA / "hardware.json"
    known = (
        json.loads(hardware.read_text(encoding="utf-8")) if hardware.exists() else {}
    )
    validated = bool(known.get("cuda_validated"))
    if requested == "auto" and validated:
        try:
            from .hardware import identity

            validated = known.get("device_identity") == identity()
        except Exception:
            validated = False
    device = (
        "cuda" if requested == "cuda" or requested == "auto" and validated else "cpu"
    )
    reason = (
        "GPU ainda não validada por inferência real; automático utilizou CPU."
        if requested == "auto" and device == "cpu"
        else ""
    )
    # Resolve the model separately: missing weights/network errors are not GPU errors.
    from faster_whisper.utils import download_model

    try:
        local = download_model(
            model_name,
            cache_dir=str(root),
            local_files_only=not config.get("allow_download", False),
        )
    except Exception as exc:
        raise RuntimeError(
            "Modelo ausente ou download indisponível. Autorize o download quando necessário e confira data/models. Detalhe: "
            + str(exc)[:250]
        ) from exc
    started = time.monotonic()
    for attempt in range(2):
        result = []
        model = None
        precision = (
            config.get("precision")
            if attempt == 0 and config.get("precision")
            else "int8"
            if device == "cpu"
            else "int8_float16"
        )
        try:
            if device == "cuda":
                import os, ctypes
                from .hardware import prepare_cuda

                prepare_cuda()
                if os.name == "nt":
                    # Fail in Python before native CUDA code can abort on a missing DLL.
                    ctypes.WinDLL("cublas64_12.dll")
                    ctypes.WinDLL("cudnn64_9.dll")
            model = WhisperModel(
                local, device=device, compute_type=precision, cpu_threads=6
            )
            segments, _ = model.transcribe(
                str(wav),
                language="pt",
                word_timestamps=True,
                vad_filter=True,
                vad_parameters={"min_silence_duration_ms": 600},
                beam_size=5,
            )
            for segment in segments:
                progress(
                    job_id,
                    "Transcrevendo em português",
                    round(min(99, segment.end / (end - start) * 100), 1),
                )
                result.append(shifted_segment(segment, start, len(result)))
            if device == "cuda":
                if not result:
                    raise RuntimeError(
                        "Trecho sem segmentos de fala: inferência GPU não comprovada. Teste outro trecho com fala."
                    )
                from .hardware import identity

                known.update(
                    device_identity=identity(),
                    cuda_validated=True,
                    model=model_name,
                    precision=precision,
                    tested_at=time.time(),
                )
                if known.get("cuda_error"):
                    known["previous_cuda_error"] = known.pop("cuda_error")
                atomic_json(hardware, known)
            break
        except InterruptedError:
            raise
        except Exception as exc:
            if device != "cuda":
                raise RuntimeError(
                    "Falha na inferência em CPU: " + str(exc)[:500]
                ) from exc
            reason = (
                "Falha de CUDA durante carregamento/iteração: "
                + str(exc)[:400]
                + ". Reprocessado em CPU int8."
            )
            known.update(
                cuda_validated=False, cuda_error=str(exc)[:500], tested_at=time.time()
            )
            atomic_json(hardware, known)
            device = "cpu"
            progress(job_id, "Fallback explícito: reprocessando em CPU")
        finally:
            del model
            gc.collect()
    project["transcription_runtime"] = dict(
        requested=requested,
        used=device,
        precision=precision,
        model=model_name,
        fallback_reason=reason,
        seconds=round(time.monotonic() - started, 3),
        cache=False,
    )
    atomic_json(cache, result)
    atomic_json(meta_cache, project["transcription_runtime"])
    return result, reason or f"Transcrição concluída: {device} / {precision}."


def energy(path, offset):
    import numpy as np

    values = []
    with wave.open(str(path), "rb") as wav:
        rate = wav.getframerate()
        second = 0
        while block := wav.readframes(rate):
            samples = np.frombuffer(block, dtype="<i2").astype("float32") / 32768
            values.append(
                dict(
                    time=offset + second, rms=float(np.sqrt(np.mean(samples * samples)))
                )
            )
            second += 1
    return values
