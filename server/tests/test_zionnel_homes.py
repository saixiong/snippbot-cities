"""Zionnel's households are the drawn city's homes, and every floor has people (NPC_GUIDE sections 4 and 6).

``data/zionnel_homes.json`` is written from the drawing's register (``tests/zion-rooms-export.test.ts``, which
also checks the file is what the drawing makes). Here: the rules read exactly those homes, and two or more people are on
every floor of every home, stop, skin and place at 8, 20 and 3, each doing something with a thing that is there. Each
check is shown to fail on a planted fault first.
"""

from __future__ import annotations

import importlib.util
import json
import re
import sqlite3
import sys
from collections.abc import Mapping
from pathlib import Path
from typing import Any

from cities import zionnel as z
from cities import zionnel_folk as folk

ROOT = Path(__file__).parents[2]
HOURS = (8, 20, 3)
CALLING = {"carver": "carvers", "rigger": "riggers", "wingfolk": "wingfolk", "kettler": "kettlers", "fogfolk": "fogfolk"}


def _households(real: Mapping[str, Any]) -> list[str]:
    return [h["id"] for h in real["homes"] if any("kin" not in p and not p.get("visitor") for p in h["people"])]


def test_the_rules_read_exactly_the_drawn_homes() -> None:
    assert _households(z.REAL) == list(z.HOME_IDS)
    for i, hid in enumerate(z.HOME_IDS):
        h = z.REAL_AT[hid]
        assert z.HOMES[i][3] == len(folk.members(i)) >= 1
        assert (z.HOMES[i][1], z.HOMES[i][2]) == (CALLING[h["calling"]], CALLING[h["built"]])
        assert folk.home_name(i) == h["name"] and folk.known(hid)
    # every job has hands, in its share of the city (data/zionnel.json's homes out of 850)
    whole = sum(j["homes"] for j in z.JOBS.values())
    for job, j in z.JOBS.items():
        assert abs(len(z.BY_JOB[job]) - j["homes"] * len(z.HOMES) / whole) <= 1, job
    # Planted: a stand-in household that isn't a drawn home is told apart.
    more = {"homes": [*z.REAL["homes"], {"id": "home-850", "people": [{"name": "Nobody"}]}]}
    assert _households(more) != list(z.HOME_IDS)


def test_the_register_ids_are_the_drawings() -> None:
    src = (ROOT / "src/zion/homes.ts").read_text(encoding="utf-8")
    for prefix in ("home:", "bone:", "tent:", "place:", "stall:"):
        assert prefix in src
        assert any(h["id"].startswith(prefix) for h in z.REAL["homes"]), prefix
    assert len({h["id"] for h in z.REAL["homes"]}) == len(z.REAL["homes"])
    assert "place:skull" in z.REAL_AT


def busy_faults(state: dict[str, Any], where: str, got: Mapping[str, Any] | None = None) -> list[str]:
    """Floors with fewer than two people in, each doing something with a thing (the words name it: a, an, the)."""
    got = got or folk.inside(state, where)
    out = []
    for k, f in enumerate(got["floors"]):
        busy = [p for p in f["people"] if not p.get("out") and re.search(r"\b(the|a|an)\b", p["does"])]
        if len(busy) < 2:
            out.append(f"{where} floor {k} at {state['hour'] % 24}: {len(busy)}")
        said = [p["does"] for p in f["people"] if not p.get("out")]
        if len(set(said)) < len(said):
            out.append(f"{where} floor {k} at {state['hour'] % 24}: two do the same")
    return out


def test_two_or_more_on_every_floor_at_8_20_and_3() -> None:
    s = z.fresh(7)
    # Planted: the floor's own left out of a stop at night, and out of a home.
    s["hour"] = 3
    stop = folk.inside(s, "kettlery")
    assert busy_faults(s, "kettlery", {"floors": [{**f, "people": f["people"][:1]} for f in stop["floors"]]})
    skin = folk.inside(s, "uncle-brack")
    assert busy_faults(s, "uncle-brack", {"floors": [{**f, "people": [p for p in f["people"] if "who" not in p]} for f in skin["floors"]]})
    same = [{**f, "people": [{**p, "does": "watching a vessel simmer over the roost"} for p in f["people"]]} for f in stop["floors"]]
    assert busy_faults(s, "kettlery", {"floors": same})
    planted = 0
    for hid in z.HOME_IDS[:60]:
        own = {p["name"] for p in z.REAL_AT[hid]["people"] if "kin" in p}
        home = folk.inside(s, hid)
        planted += len(busy_faults(s, hid, {"floors": [{**f, "people": [p for p in f["people"] if p["name"] not in own]} for f in home["floors"]]}))
    assert planted
    faults: list[str] = []
    for h in HOURS:
        s["hour"] = 24 + h
        for where in (*z.STOP, *folk.PLACE, *z.SKIN, *z.REAL_AT):
            faults += busy_faults(s, where)
    assert faults[:20] == []


def test_the_page_server_begins_anew_on_a_city_of_other_households(tmp_path: Path) -> None:
    sys.path.insert(0, str(ROOT / "server"))
    spec = importlib.util.spec_from_file_location("zionnel_page_for_homes", ROOT / "server/zionnel_page.py")
    assert spec and spec.loader
    page = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(page)
    package = ROOT / "server/cities"
    city = page.City(package, tmp_path, pace=60.0)
    assert len(city.city.state()["homes"]) == len(z.HOMES)
    city.close()
    # Planted: the city's file holds the old 850 stand-in households; the server keeps it beside and begins anew.
    db = sqlite3.connect(tmp_path / "zionnel.db")
    state = json.loads(db.execute("SELECT value FROM meta WHERE key = 'state'").fetchone()[0])
    state["homes"] = [[55, 0, 70, 1, 0, -99]] * 850
    db.execute("UPDATE meta SET value = ? WHERE key = 'state'", (json.dumps(state),))
    db.commit()
    db.close()
    city = page.City(package, tmp_path, pace=60.0)
    try:
        assert len(city.city.state()["homes"]) == len(z.HOMES)
        assert list(tmp_path.glob("zionnel-before-*.db"))
    finally:
        city.close()
