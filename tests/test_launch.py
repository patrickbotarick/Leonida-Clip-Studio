import argparse
import json
import socket

import pytest
from fastapi.testclient import TestClient

from scripts import launch


@pytest.mark.parametrize("value", ["0", "80", "65536", "abc", None])
def test_invalid_port(value):
    with pytest.raises(argparse.ArgumentTypeError):
        launch.port_number(value)


def test_prompt_retries_invalid_and_occupied_port(tmp_path, monkeypatch):
    busy = launch.reserve(0)
    port = busy.getsockname()[1]
    free = launch.reserve(0)
    available = free.getsockname()[1]
    free.close()
    entries = iter(["invalid", str(port), str(available)])
    monkeypatch.setattr("builtins.input", lambda _: next(entries))
    chosen, listener = launch.choose_listener(None, tmp_path, True)
    try:
        assert chosen == available
        with pytest.raises(OSError):
            launch.reserve(chosen)
        # The existing application's socket is still listening.
        assert busy.getsockopt(socket.SOL_SOCKET, socket.SO_ACCEPTCONN)
    finally:
        listener.close()
        busy.close()


def test_explicit_busy_port_fails_without_selecting_another(tmp_path):
    busy = launch.reserve(0)
    try:
        with pytest.raises(SystemExit, match="Escolha outra porta"):
            launch.choose_listener(busy.getsockname()[1], tmp_path, False)
    finally:
        busy.close()


def test_remembered_port_and_other_application_not_reopened(tmp_path, monkeypatch):
    (tmp_path / "launcher.json").write_text(json.dumps({"port": 9876}))
    entries = []
    monkeypatch.setattr("builtins.input", lambda prompt: entries.append(prompt) or "")
    sentinel = object()
    monkeypatch.setattr(launch, "reserve", lambda port: sentinel)
    assert launch.choose_listener(None, tmp_path, True) == (9876, sentinel)
    assert "9876" in entries[0]
    (tmp_path / "server.json").write_text(json.dumps({"port": 9876}))
    from io import BytesIO
    monkeypatch.setattr(launch.urllib.request, "urlopen", lambda *a, **k: BytesIO(b'{"name":"Other app","root":"C:/other"}'))
    assert launch.existing_url(tmp_path) is None


def test_same_origin_on_selected_port_and_foreign_origin_blocked():
    from backend.main import app
    client = TestClient(app, base_url="http://127.0.0.1:9876")
    assert client.post("/api/health", headers={"origin": "http://127.0.0.1:9876"}).status_code == 405
    assert client.post("/api/health", headers={"origin": "http://127.0.0.1:9877"}).status_code == 403
    assert client.post("/api/health", headers={"origin": "https://other.example"}).status_code == 403
