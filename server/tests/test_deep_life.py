"""The file the city under the mountain is kept in: all of a change or nothing, and hours by the clock on the wall."""

from __future__ import annotations

import sqlite3
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest

from cities import TownError, deep, deep_life
from cities.deep_life import Deep


@pytest.fixture
def city(tmp_path: Path) -> Iterator[Deep]:
    made = Deep(str(tmp_path / "deep.db"))
    made.arrive("you", "You")
    yield made
    made.close()


def test_a_step_that_fails_leaves_nothing_behind(city: Deep) -> None:
    was, rows = city.state(), city.record()

    def half(state: dict[str, Any]) -> Any:
        state["hour"] += 5
        raise RuntimeError("in the middle")

    with pytest.raises(RuntimeError):
        city.do(half)
    with pytest.raises(TownError):
        city.make({"do": "add_room", "where": "helm", "kind": "dungeon"})
    assert city.state() == was and city.record() == rows


def test_hours_and_their_clock_are_stored_together(
    city: Deep, monkeypatch: pytest.MonkeyPatch
) -> None:
    city.catch_up(1000, 60)
    was = city.state()
    with monkeypatch.context() as m:
        m.setattr(deep_life.deep_days, "live", lambda *_: 1 / 0)
        with pytest.raises(ZeroDivisionError):
            city.catch_up(1000 + 180, 60)
    assert city.state() == was
    assert city.catch_up(1000 + 180, 60) == 3 and city.catch_up(1000 + 190, 60) == 0


def test_the_city_is_the_same_after_a_restart(city: Deep, tmp_path: Path) -> None:
    city.do(deep.go, "you", "helm")
    city.advance(30)
    was = city.state(), city.record(), city.talks()
    again = Deep(str(tmp_path / "deep.db"), seed=99)
    assert (again.state(), again.record(), again.talks()) == was
    again.close()


def test_time_stops_and_goes_on_with_the_part_that_had_gone_by(city: Deep) -> None:
    city.catch_up(0, 60)
    began = city.state()["hour"]
    city.run(False, 150, 60)  # two hours and a half are lived first
    assert not city.running and city.state()["hour"] == began + 2
    assert city.catch_up(9000, 60) == 0
    city.run(True, 9000, 60)
    assert city.catch_up(9029, 60) == 0 and city.catch_up(9031, 60) == 1


def test_a_long_time_off_is_lived_in_part_and_a_clock_set_back_is_waited_for(city: Deep) -> None:
    city.catch_up(0, 60)
    assert city.catch_up(60 * 10_000, 60) == deep_life.MOST_AT_ONCE
    assert city.catch_up(60 * 10_000 - 600, 60) == 0  # no hour is lived twice
    assert city.catch_up(60 * 10_000 + 60, 60) == 1
    assert city.catch_up(60 * 5_000, 60) == 0  # set back for good
    assert city.catch_up(60 * 5_001, 60) == 1


def test_old_doings_are_dropped_and_those_of_visitors_kept(
    city: Deep, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(deep_life, "KEPT_ROWS", 50)
    monkeypatch.setattr(deep_life, "KEPT_TALKS", 5)
    city.advance(72)
    assert len(city.record(1000, folk=True)) == 50 and len(city.talks()) == 5
    assert [r["action"] for r in city.record(1000, folk=False)]
    assert all("hides" not in r for r in city.record())


def test_no_doing_of_a_day_is_lost_between_the_rules_and_the_file(city: Deep) -> None:
    """The rules hand over a day at a time. What a day brings has to fit in what they hold."""
    most = 0
    for _ in range(20):
        before = len(city.record(100_000, folk=True))
        city.advance(24)
        most = max(most, len(city.record(100_000, folk=True)) - before)
    assert most < 390


def test_a_file_that_is_held_too_long_shuts_nothing(tmp_path: Path) -> None:
    path = tmp_path / "deep.db"
    run = Deep(str(path))
    run._db.execute("PRAGMA busy_timeout = 50")
    before = run.state()["hour"]
    other = sqlite3.connect(path, isolation_level=None)
    other.execute("BEGIN")
    other.execute("SELECT * FROM meta").fetchall()
    with pytest.raises(sqlite3.OperationalError):
        run.advance(1)
    assert run.state()["hour"] == before
    other.close()
    run.advance(1)
    assert run.state()["hour"] == before + 1
    run.close()
