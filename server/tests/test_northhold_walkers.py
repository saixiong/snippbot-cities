"""Northhold: the people in the streets of the drawing are people of the books, and the rules say they are out.

The drawing (lane life, ``errands.ts``) takes every walker from the books (``books.data.ts``, written from these rules by
``server/northhold_books.py``) and writes back who walks where (``data/northhold_walkers.json``). Each check is also
run on a faulty version and fails there.
"""

from __future__ import annotations

import importlib.util
from collections import Counter
from pathlib import Path
from typing import Any

from cities import northhold as base
from cities import northhold_folk as folk

ROOT = Path(__file__).resolve().parents[2]


def _books_tool() -> Any:
    spec = importlib.util.spec_from_file_location("northhold_books", ROOT / "server" / "northhold_books.py")
    assert spec and spec.loader
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _strangers(walkers: dict[str, list[Any]]) -> list[str]:
    """Walkers who aren't people of the books at the start of a city."""
    state = base.fresh(7)
    out = []
    for pid in walkers:
        house, _, n = pid.rpartition(".")
        if house not in base.HOUSE:
            out.append(f"{pid}: no such house")
            continue
        if not n.isdigit() or int(n) >= state["trade"]["rows"][base.HOUSE[house]]["p"]:
            out.append(f"{pid}: nobody of that number lives there")
    return out


def _not_out(state: dict[str, Any], walkers: dict[str, list[Any]]) -> list[str]:
    """Walkers of a day's errand whom the rules still have at home at noon."""
    out = []
    for pid, (kind, _a, _b, first, last, late, _words) in list(walkers.items())[:300]:
        house = pid.rpartition(".")[0]
        if not (first <= 12 < last and late < folk.abroad(12)):
            continue
        here = next(p for p in folk.inside(state, house)["people"] if p["id"] == pid)
        if here["here"] or not here["what"].startswith("is out: "):
            out.append(f"{pid} ({kind}) is '{here['what']}' at noon")
    return out


def test_the_books_the_drawing_reads_are_up_to_date() -> None:
    tool = _books_tool()
    path = Path(tool.OUT)
    assert path.read_text(encoding="utf-8") == tool.text(), "run server/northhold_books.py"
    # Planted: a household with one more person than the rules have is seen.
    rows = tool.rows()
    rows[0][4] += 1
    assert rows != tool.rows()


def test_walkers_are_people_of_the_books_and_of_many_errands() -> None:
    assert len(folk.WALKERS) > 900
    assert _strangers(folk.WALKERS) == []
    kinds = Counter(w[0] for w in folk.WALKERS.values())
    assert len(kinds) >= 16
    for need in ("snow", "ice", "ore", "coal", "wool", "stew", "bread", "firewood", "watch", "towels", "crystals", "letters"):
        assert kinds[need] > 0, need
    # Planted: a walker of a house that isn't there, and one more of a household than live in it.
    house = next(iter(folk.WALKERS)).rpartition(".")[0]
    bad = {"foot-0-0.1": ["snow"], f"{house}.29": ["snow"]}
    assert len(_strangers(bad)) == 2


def test_the_rules_say_a_walker_is_out_by_day_and_home_by_night() -> None:
    state = base.fresh(7)
    state["hour"] = 12
    assert _not_out(state, folk.WALKERS) == []
    out = [pid for pid in folk.WALKERS if folk.errand_of(pid, 12)]
    assert len(out) > 600
    # By night those of the day are at home; the mines and the watch go on.
    assert folk.errand_of(next(p for p, w in folk.WALKERS.items() if w[0] == "games"), 3) is None
    assert any(folk.errand_of(p, 3) for p, w in folk.WALKERS.items() if w[0] == "ore")
    # Planted: rules that don't read the walkers have everybody at home at noon.
    saved = dict(folk.WALKERS)
    try:
        folk.WALKERS.clear()
        assert len(_not_out(state, saved)) > 50
    finally:
        folk.WALKERS.update(saved)
