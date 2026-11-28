"""Mocked failure paths, distinct from the real CPU/GPU benchmark in the app."""

from types import SimpleNamespace

from backend import media, transcription
from backend.store import make_job


def test_cuda_failure_during_iteration_is_reported_and_restarts_on_cpu(
    monkeypatch, tmp_path
):
    import faster_whisper
    import faster_whisper.utils
    import ctypes
    from backend import hardware

    monkeypatch.setattr(hardware, "prepare_cuda", lambda: None)
    monkeypatch.setattr(ctypes, "WinDLL", lambda name: object())
    monkeypatch.setattr(media, "audio", lambda *a: tmp_path / "audio.wav")
    monkeypatch.setattr(
        faster_whisper.utils, "download_model", lambda *a, **k: "local-test"
    )
    calls = []

    class Model:
        def __init__(self, local, device, **kwargs):
            self.device = device
            calls.append(device)

        def transcribe(self, *args, **kwargs):
            def stream():
                if self.device == "cuda":
                    raise RuntimeError("CUDA sem memória durante encoder")
                yield SimpleNamespace(
                    start=0, end=1, text=" Fala real controlada", words=[]
                )

            return stream(), None

    monkeypatch.setattr(faster_whisper, "WhisperModel", Model)
    p = dict(id="fallback", meta=dict(audio=[dict(index=1)]))
    from backend.store import put

    put("projects", p)
    job = make_job("fallback", "transcribe", {})
    result, note = transcription.transcribe(
        p,
        dict(
            model="tiny",
            speech_track=1,
            scope_start=7,
            scope_end=9,
            device="cuda",
            allow_download=False,
        ),
        job["id"],
    )
    assert calls == ["cuda", "cpu"] and result[0]["start"] == 7
    assert (
        p["transcription_runtime"]["requested"] == "cuda"
        and p["transcription_runtime"]["used"] == "cpu"
    )
    assert "durante encoder" in note


def test_missing_model_is_not_misreported_as_cuda_error(monkeypatch, tmp_path):
    import pytest
    import faster_whisper.utils

    monkeypatch.setattr(media, "audio", lambda *a: tmp_path / "audio.wav")

    def missing(*args, **kwargs):
        raise OSError("Pesos não estão no cache")

    monkeypatch.setattr(faster_whisper.utils, "download_model", missing)
    from backend.store import put

    put("projects", {"id": "missing"})
    job = make_job("missing", "transcribe", {})
    with pytest.raises(RuntimeError, match="Modelo ausente ou download"):
        transcription.transcribe(
            dict(id="missing"),
            dict(
                model="tiny",
                speech_track=1,
                scope_start=0,
                scope_end=1,
                device="cuda",
                allow_download=False,
            ),
            job["id"],
        )
