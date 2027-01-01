"""Writes the books of Northhold for the drawing: every building with its people, so that whoever walks the streets
is somebody the rules know.

    python server/northhold_books.py [--check]

Output: ``src/hold/life/books.data.ts``, one row per building:
``[id, role, tier, folk, people at the start, hands, job, [names for seed 7]]``. ``--check`` only says whether the
file is up to date (exit 1 if not). The rules are the one source: the drawing never makes up a person.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "packages" / "core" / "src"))

from cities import northhold, northhold_folk, northhold_trade  # noqa: E402

OUT = ROOT / "src" / "hold" / "life" / "books.data.ts"
SEED = 7


def rows() -> list[list[object]]:
    state = northhold.fresh(SEED)
    out: list[list[object]] = []
    for n, h in enumerate(northhold.HOUSES):
        r = state["trade"]["rows"][n]
        names = [northhold_folk.name_of(SEED, h["id"], i) for i in range(r["p"])]
        out.append([h["id"], h["role"], h["tier"], h["folk"], r["p"], northhold_trade.hands(n, r), r["job"], names])
    return out


def text() -> str:
    body = ",\n".join("  " + json.dumps(r, ensure_ascii=False) for r in rows())
    return (
        "/** Written by `server/northhold_books.py` from the rules. Don't edit: run it again. */\n"
        "/** id, role, tier, folk, people at the start, hands who work, job, their names in a city of seed 7 */\n"
        "export type BookRow = [string, string, number, string, number, number, string, string[]];\n"
        f"export const BOOKS: BookRow[] = [\n{body},\n];\n"
    )


def main() -> int:
    now = text()
    if "--check" in sys.argv:
        same = OUT.exists() and OUT.read_text(encoding="utf-8") == now
        print("books are up to date" if same else f"{OUT} is out of date: run server/northhold_books.py")
        return 0 if same else 1
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(now, encoding="utf-8")
    print(f"wrote {OUT} ({now.count(chr(10))} lines)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
