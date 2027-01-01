"""Northhold over many days: it lives 400 days by itself without anybody starving, going broke for ever, or a stock
growing without end; and each link of its chain matters: cut it and the city feels it, mend it and it finds back."""

from __future__ import annotations

import copy
from functools import cache
from typing import Any

import pytest

from cities import northhold as base
from cities import northhold_days as days
from cities import northhold_trade as trade

LONG = 400
BROKE = 20  # days a household may be without a coin
WARM = 30  # days of a new city before it is compared


def run(s: dict[str, Any], many: int) -> dict[str, Any]:
    for _ in range(many):
        s = days.live(s, 24)
    return s


@cache
def long_run(seed: int) -> tuple[dict[str, Any], ...]:
    s = base.fresh(seed)
    seen = []
    for _ in range(LONG):
        s = days.live(s, 24)
        assert trade.books_hold(s), s["hour"]
        seen.append(copy.deepcopy(s["trade"]["days"][-1]) if s["trade"]["days"] else {})
    return tuple(seen[1:])


@cache
def warmed(seed: int = 7) -> dict[str, Any]:
    return run(base.fresh(seed), WARM)


def test_four_hundred_days_without_anybody_starving() -> None:
    d = long_run(7)
    assert len(d) >= LONG - 2
    assert max(x["starving"] for x in d) == 0
    assert sum(x["hungry"] for x in d[WARM:]) / len(d[WARM:]) < 8


def test_four_hundred_days_without_anybody_broke_for_ever() -> None:
    d = long_run(7)
    assert max(x["broke"] for x in d) <= BROKE
    for k in ("crown", "exchange", "purse"):
        zero = run_of(d, lambda x, k=k: x[k] <= 0)
        assert zero <= 3, k


def run_of(d: tuple[dict[str, Any], ...], bad: Any) -> int:
    longest = now = 0
    for x in d:
        now = now + 1 if bad(x) else 0
        longest = max(longest, now)
    return longest


def test_four_hundred_days_without_a_stock_or_a_purse_growing_without_end() -> None:
    d = long_run(7)
    early, late = d[100:200], d[200:]
    for k in d[-1]["stocks"]:
        top = max(x["stocks"][k] for x in late)
        room = trade.CROWN_ROOM.get(k) or trade.EX_ROOM.get(k.removeprefix("x_")) or trade.PIT * 3
        assert top <= room, k
        assert top <= max(x["stocks"][k] for x in early) * 1.5 + 20, k
    for k in ("coin", "people", "crown", "exchange", "purse"):
        assert max(x[k] for x in late) <= max(x[k] for x in early) * 1.5 + 200, k
    assert max(x["people"] for x in d) <= sum(base.ROOM[min(h["tier"], 2)] for h in base.HOUSES)


def test_four_hundred_days_the_city_stays_content_working_and_warm() -> None:
    d = long_run(7)[WARM:]
    assert min(x["content"] for x in d) >= 50
    assert min(min(x["moods"]) for x in d) >= 40  # each class: labourers, artisans, nobles
    assert min(x["warmth"] for x in d) >= 45
    assert sum(x["dug"] for x in d) / len(d) > 100
    assert sum(x["caravans"] for x in d) >= len(d) * 0.4
    assert sum(x["boats"] for x in d) >= len(d) * 1.6
    assert min(x["cover"] for x in d) >= 90


# ── the links ──

MEASURE = {
    "mines": lambda x: x["sorted"],
    "mammoths": lambda x: x["sorted"] + x["wool"],
    "sorting": lambda x: x["stocks"]["iron"] + x["stocks"]["silver"] + x["stocks"]["gems"],
    "smithy": lambda x: x["stocks"]["tools"],
    "cutters": lambda x: x["stocks"]["x_cut"] + x["cut"],
    "mill": lambda x: x["cloth"] + x["stocks"]["cloth"],
    "caravans": lambda x: x["stocks"]["x_grain"],
    "boats": lambda x: x["stocks"]["x_wine"] + x["boats"] * 10,
    "trolley": lambda x: x["lifted"],
    "springs": lambda x: x["baths"],
    "crystals": lambda x: x["warmth"],
    "guards": lambda x: x["cover"],
    "bakers": lambda x: x["bread"],
    "exchange": lambda x: x["up"],
}
CUT = 20  # days a link stays cut
MEND = 30  # days after which the city must have found back


def test_every_link_has_a_measure() -> None:
    assert set(MEASURE) == set(trade.LINKS)


def mean(d: list[dict[str, Any]], f: Any) -> float:
    return sum(f(x) for x in d) / len(d)


@cache
def baseline() -> tuple[dict[str, Any], ...]:
    s = warmed()
    out = []
    for _ in range(CUT + MEND):
        s = days.live(s, 24)
        out.append(s["trade"]["days"][-1])
    return tuple(out)


@pytest.mark.parametrize("link", sorted(trade.LINKS))
def test_cut_one_link_and_the_city_feels_it_mend_it_and_it_finds_back(link: str) -> None:
    f = MEASURE[link]
    normal = list(baseline())
    s = copy.deepcopy(warmed())
    s["cut"][link] = True
    cut = []
    for _ in range(CUT):
        s = days.live(s, 24)
        cut.append(s["trade"]["days"][-1])
        assert trade.books_hold(s)
    del s["cut"][link]
    mended = []
    for _ in range(MEND):
        s = days.live(s, 24)
        mended.append(s["trade"]["days"][-1])
    was = mean(normal[CUT - 5 : CUT], f)
    assert was > 0, link
    assert mean(cut[-5:], f) <= was * 0.7, (link, mean(cut[-5:], f), was)
    assert mean(mended[-5:], f) >= mean(normal[-5:], f) * 0.75, (link, mean(mended[-5:], f), mean(normal[-5:], f))
    assert max(x["starving"] for x in mended[-10:]) == 0


def test_a_rule_that_doesnt_feel_its_link_is_caught(monkeypatch: pytest.MonkeyPatch) -> None:
    """The test above fails on a faulty version: here the mines dig on while they are shut."""
    real = trade.cut
    monkeypatch.setattr(trade, "cut", lambda s, link: False if link == "mines" else real(s, link))
    s = copy.deepcopy(warmed())
    s["cut"]["mines"] = True
    cut = []
    for _ in range(CUT):
        s = days.live(s, 24)
        cut.append(s["trade"]["days"][-1])
    was = mean(list(baseline())[CUT - 5 : CUT], MEASURE["mines"])
    assert mean(cut[-5:], MEASURE["mines"]) > was * 0.7  # so the real test's "it feels it" would fail
