"""What all page servers share: the cities' rules (the ``cities`` folder beside this file) loaded, the types of the page's
files, and an end by Ctrl-C. Standard library only."""

from __future__ import annotations

import importlib.util
import sys
from http.server import HTTPServer
from pathlib import Path

PACKAGE = Path(__file__).resolve().parent / "cities"
# Said here and not asked of the system: on some Windows computers other software has ``.js`` down as plain text, and a
# browser runs no such file.
TYPES = {".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".json": "application/json"}


def serve(server: HTTPServer) -> None:
    """Until somebody presses Ctrl-C."""
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("The city rests.", flush=True)


def load(folder: Path = PACKAGE) -> None:
    """The rules as the package ``cities``, from any folder: a changed copy can be tried without installing it. Those of
    this folder that are there already stay."""
    if not (folder / "__init__.py").is_file():
        raise SystemExit(f"No cities package in {folder}")
    there = sys.modules.get("cities")
    if there and Path(str(there.__file__)).parent.resolve() == folder.resolve():
        return
    for name in [n for n in sys.modules if n == "cities" or n.startswith("cities.")]:
        del sys.modules[name]
    spec = importlib.util.spec_from_file_location(
        "cities", folder / "__init__.py", submodule_search_locations=[str(folder)]
    )
    assert spec and spec.loader
    package = importlib.util.module_from_spec(spec)
    sys.modules["cities"] = package
    spec.loader.exec_module(package)
