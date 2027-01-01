"""Northhold, audit r26, the rules' part: Kingsnight counted by the calendar day (A18), hours passed over said so (A19),
an act that worked asks for the open card again (A20), the visitor's own rows pruned (A21)."""

from __future__ import annotations

import importlib
import sys
from pathlib import Path
from typing import Any

import pytest

from cities import northhold as base
from cities import northhold_days as days
from cities import northhold_life as life

ROOT = Path(__file__).resolve().parents[2]
RULES = ROOT / "server/cities"


def test_a18_kingsnight_is_counted_by_the_calendar_day() -> None:
    s = base.fresh(7)
    first = base.next_kingsnight(s)
    # The evening before: 22 hours to go, but it is tomorrow; the morning of the day itself: tonight.
    s["hour"] = first - 22
    assert days._until(s) == "tomorrow"
    s["hour"] = first - 10
    assert days._until(s) == "tonight"
    s["hour"] = first - 24 * 3 - 4
    assert days._until(s) == "in three days"
    s["hour"] = first - 24 * 2 + 3
    assert days._until(s) == "in two days"


def test_a19_hours_passed_over_after_a_long_time_off_are_said(tmp_path: Path) -> None:
    hold = life.Hold(str(tmp_path / "c.db"))
    try:
        hold.run(True, 0.0, 60.0)
        # A long time off: 600 hours on the wall, of which only the last 480 are lived.
        passed = hold.catch_up(600 * 60.0, 60.0)
        assert passed == life.MOST_AT_ONCE
        told = [r["told"] for r in hold.record(100_000, folk=True)]
        assert any("120 hours" in t and "passed over" in t for t in told), told[:3]
    finally:
        hold.close()
    assert "at most" in (ROOT / "server/northhold_page.py").read_text(encoding="utf-8").split('"""')[1]


def test_a21_the_visitors_own_rows_are_pruned(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(life, "KEPT_VISITOR", 5)
    hold = life.Hold(str(tmp_path / "c.db"))
    try:
        from cities import northhold_acts as acts

        hold.arrive("you", "You")
        for _ in range(9):
            hold.do(acts.go, "you", "market")
            hold.do(acts.go, "you", "yard")
        mine = hold.record(1000, folk=False, ok=False)
        assert len(mine) <= 5
        # The newest are the ones kept.
        assert mine[0]["place"] == "yard"
    finally:
        hold.close()


@pytest.fixture
def city(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> Any:
    monkeypatch.syspath_prepend(str(ROOT / "server"))
    before = set(sys.modules)
    page = importlib.import_module("northhold_page")
    made = page.City(RULES, tmp_path / "run")
    made.changes = 0
    yield made
    made.close()
    for name in set(sys.modules) - before:
        if name.split(".")[0] in ("cities", "northhold_page", "northhold_chat"):
            del sys.modules[name]


def test_a20_an_act_that_worked_asks_for_the_card_again(city: Any) -> None:
    was = city.state()["changes"]
    ok, _ = city.post("/act", {"place": "deeplode", "action": "dig"})
    assert ok and city.state()["changes"] > was
    # A refusal changes nothing, so nothing need be asked again.
    was = city.state()["changes"]
    ok, _ = city.post("/act", {"place": "castle", "action": "petition", "item": "more soup"})
    assert not ok and city.state()["changes"] == was


def test_nobody_in_the_books_only_is_at_home() -> None:
    """Lead's review 10: every line says what somebody does there at that hour, with a thing that is there."""
    from cities import northhold_folk as folk

    s = base.fresh(7)
    bland = {"is at home", "is at home upstairs", "keeps house"}
    said = set()
    for hour in range(24):
        s["hour"] = 24 + hour
        for h in base.HOUSES[::7]:
            for p in folk.inside(s, h["id"])["people"]:
                said.add(p["what"])
    assert not (said & bland), sorted(said & bland)
    assert len(said) > 30
