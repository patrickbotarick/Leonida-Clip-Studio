import gc
import hashlib
import json
import wave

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
    if cache.exists():
        return json.loads(cache.read_text(encoding="utf-8")), "cache"
    wav = media.audio(project, config["speech_track"], start, end, job_id)
    root = DATA / "models"
    progress(job_id, "Carregando modelo local; download somente se autorizado")
    device = config.get("device", "cpu")
    warning = ""
    try:
        model = WhisperModel(
            model_name,
            device=device,
            compute_type="int8" if device == "cpu" else "int8_float16",
            download_root=str(root),
            local_files_only=not config.get("allow_download", False),
            cpu_threads=6,
        )
    except Exception as error:
        if device != "cuda":
            raise RuntimeError(
                "Modelo indisponível. Autorize o primeiro download ou confira a conexão e o cache em data/models."
            ) from error
        model = WhisperModel(
            model_name,
            device="cpu",
            compute_type="int8",
            download_root=str(root),
            local_files_only=not config.get("allow_download", False),
            cpu_threads=6,
        )
        warning = "GPU indisponível; transcrição executada em CPU int8."
    result = []
    try:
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
    except RuntimeError:
        if device == "cuda":
            del model
            gc.collect()
            return transcribe(project, {**config, "device": "cpu"}, job_id)
        raise
    finally:
        if "model" in locals():
            del model
        gc.collect()
    atomic_json(cache, result)
    return result, warning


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
