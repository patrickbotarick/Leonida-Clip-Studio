"""DLL search directories are scoped to the current process, never global PATH."""

import os
import sys
from pathlib import Path

_handles = []


def prepare_cuda():
    if os.name != "nt":
        return
    for name in ("cublas", "cudnn"):
        directory = Path(sys.prefix) / "Lib" / "site-packages" / "nvidia" / name / "bin"
        if directory.is_dir():
            _handles.append(os.add_dll_directory(str(directory)))
            os.environ["PATH"] = (
                str(directory) + os.pathsep + os.environ.get("PATH", "")
            )


def identity():
    import subprocess

    return (
        subprocess.check_output(
            [
                "nvidia-smi",
                "--query-gpu=uuid,name,memory.total,driver_version",
                "--format=csv,noheader",
            ],
            timeout=4,
            creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0,
        )
        .decode()
        .strip()
    )
