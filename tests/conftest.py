import os
import tempfile

# Isolate even child workers from the user's actual projects.
os.environ["LEONIDA_DATA"] = tempfile.mkdtemp(prefix="leonida-tests-")

import pytest


@pytest.fixture(autouse=True)
def clean_database():
    from backend.store import connect

    with connect() as db:
        db.execute("DELETE FROM projects")
        db.execute("DELETE FROM jobs")
