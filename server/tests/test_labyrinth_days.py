"""Labyrinth living by itself: 400 days without anybody starving, bound for ever or a stock growing without end, and
the closed chain: cut each link, the city feels it; open it, and it finds its way back."""

from __future__ import annotations

import copy
from typing import Any

import pytest

from cities import labyrinth as rules
from cities import labyrinth_days as days
from cities import labyrinth_glim as glim
from cities import labyrinth_rooms as rooms
from cities import labyrinth_trade as trade

YEAR = 400
STARVING = 2  # days in a row without food
BOUND = 30  # days in a row with a cord longer than trade.CORD_LONG


def lived(s: dict[str, Any], hours: int) -> dict[str, Any]:
    while hours > 0:
        s = days.live(s, min(24, hours))
        s["news"], s["chats"] = [], []  # the file takes these; here they would only grow
        hours -= 24
    return s


@pytest.fixture(scope="module")
def year() -> dict[str, Any]:
    """Seed 7, lived for 400 days, checking both sets of books at every midnight."""
    s = rules.fresh(7)
    for _ in range(YEAR):
        s = lived(s, 24)
        assert glim.books_right(s["glim"]), f"the loop's books are wrong on day {rules.day(s)}"
        assert trade.books_right(s["trade"]), f"the cords' books are wrong on day {rules.day(s)}"
    return s


def test_four_hundred_days_and_nobody_starves(year: dict[str, Any]) -> None:
    rows = year["trade"]["days"]
    assert len(rows) >= YEAR - 1
    assert max(r["starving"] for r in rows) < STARVING
    assert sum(r["hungry"] for r in rows) <= len(trade.HOMES)  # a missed meal now and then, no more


def test_four_hundred_days_and_nobody_is_bound_for_ever(year: dict[str, Any]) -> None:
    rows = year["trade"]["days"]
    assert max(r["bound"] for r in rows) < BOUND
    assert all(r["untied"] > 0 and r["tied"] > 0 for r in rows), "cords that never move"


def test_four_hundred_days_and_no_stock_grows_without_end(year: dict[str, Any]) -> None:
    rows = year["trade"]["days"]
    middle, last = rows[100:200], rows[-100:]
    for key in ("harvest", "food", "goods", "scraps", "beds", "soil", "wood", "knots", "water", "cups"):
        top = max(r[key] for r in last)
        assert top <= max(r[key] for r in middle) * 1.5 + 50, f"{key} keeps growing"
    for key, most in trade.MOST.items():
        assert max(r[key] for r in rows) <= most
    assert max(r["cups"] for r in rows) <= glim.CUPS_MAX
    assert max(r["water"] for r in rows) <= glim.WATER_MAX


def test_four_hundred_days_and_every_stock_keeps_moving(year: dict[str, Any]) -> None:
    rows = year["trade"]["days"]
    for key in ("made_harvest", "made_food", "made_goods", "eaten", "carried", "mulched"):
        longest = run = 0
        for r in rows:
            run = run + 1 if r[key] == 0 else 0
            longest = max(longest, run)
        assert longest <= 2, f"{key} stood still for {longest} days"


def test_four_hundred_days_and_the_hush_is_rare_and_short(year: dict[str, Any]) -> None:
    rows = year["trade"]["days"]
    hushed = [r["hush"] for r in rows]
    assert sum(hushed) < len(rows) * 0.12
    longest = run = 0
    for h in hushed:
        run = run + 1 if h else 0
        longest = max(longest, run)
    assert longest <= 6
    assert min(r["roots"] for r in rows[30:]) > 55


def test_four_hundred_days_and_the_city_stays_content(year: dict[str, Any]) -> None:
    rows = year["trade"]["days"]
    assert min(r["content"] for r in rows[20:]) >= 50
    assert sum(r["exported"] > 0 for r in rows[-1:]) == 1, "nothing ever left the valley"


@pytest.mark.parametrize("seed", [3, 11])
def test_other_seeds_hold_too(seed: int) -> None:
    s = rules.fresh(seed)
    s = lived(s, 24 * 120)
    rows = s["trade"]["days"]
    assert max(r["starving"] for r in rows) < STARVING
    assert max(r["bound"] for r in rows) < BOUND
    assert glim.books_right(s["glim"]) and trade.books_right(s["trade"])


def test_the_same_seed_lives_the_same_days() -> None:
    a = lived(rules.fresh(5), 60)
    s = rules.fresh(5)
    for _ in range(60):
        s = days.live(s, 1)
    s["news"], s["chats"] = [], []
    assert a == s


# ── the closed chain ──
CUT, BACK = 12, 45  # days


@pytest.fixture(scope="module")
def settled() -> dict[str, Any]:
    """A city of seed 7 after 30 days by itself: the twin every cut is held against."""
    return lived(rules.fresh(7), 24 * 30)


def twin(s: dict[str, Any], cut: str, n: int) -> tuple[dict[str, Any], dict[str, Any]]:
    """The same city lived ``n`` days twice, once with ``cut`` closed."""
    a = lived(copy.deepcopy(s), 24 * n)
    b, _ = rooms.change(copy.deepcopy(s), {"do": "close", "what": cut})
    return a, lived(b, 24 * n)


def mean(s: dict[str, Any], key: str, last: int) -> float:
    rows = s["trade"]["days"][-last:]
    return sum(r[key] for r in rows) / len(rows)


# What each link feeds, and how the city feels it within the days it stays closed.
FELT: dict[str, list[tuple[str, str]]] = {
    "thirst": [("cups", "less"), ("pour", "less")],
    "ripen": [("cups", "less"), ("pour", "less")],
    "pour": [("pour", "less"), ("made_food", "less"), ("made_goods", "less")],
    "dawn": [("made_food", "less"), ("made_goods", "less")],
    "dusk": [("baths", "less"), ("fun", "less")],
    "lift": [("made_harvest", "less"), ("lift", "less")],
    "giving": [("water", "less"), ("cups", "less")],
    "work": [("made_food", "less"), ("made_goods", "less"), ("food", "less")],
    "use": [("scraps", "less"), ("beds", "less")],
    "chutes": [("beds", "less"), ("scraps", "more")],
    "beds": [("soil", "less"), ("beds", "more")],
    "mulch": [("roots", "less"), ("mulched", "less")],
    "kitchen": [("made_food", "less")],
    "looms": [("made_goods", "less")],
    "steeps": [("baths", "less")],
    "laddering": [],  # the great lifts carry visitors; the city's freight goes by the creepers
}


@pytest.mark.parametrize("link", sorted(FELT))
def test_cutting_a_link_is_felt_and_opening_it_the_city_finds_back(settled: dict[str, Any], link: str) -> None:
    a, b = twin(settled, link, CUT)
    for key, way in FELT[link]:
        x, y = mean(a, key, 4), mean(b, key, 4)
        if way == "less":
            assert y < x * 0.85 or (x > 0 and y == 0) or y < x - 5, f"closing {link}: {key} {x:.0f} -> {y:.0f}"
        else:
            assert y > x * 1.15, f"closing {link}: {key} {x:.0f} -> {y:.0f}"
    # Open again, and live on beside the twin that was never closed.
    b, _ = rooms.change(b, {"do": "open", "what": link})
    a, b = lived(a, 24 * BACK), lived(b, 24 * BACK)
    rows = b["trade"]["days"][-BACK:]
    assert max(r["starving"] for r in rows) < STARVING, f"after {link}: somebody starved"
    for key in ("made_food", "made_goods", "made_harvest", "content", "roots", "pour", "met"):
        x, y = mean(a, key, 7), mean(b, key, 7)
        assert abs(y - x) <= max(0.12 * abs(x), 3), f"after {link}: {key} {y:.0f}, never cut {x:.0f}"
    assert not b["glim"]["hush"] or a["glim"]["hush"]
    assert glim.books_right(b["glim"]) and trade.books_right(b["trade"])


def test_every_link_of_the_chain_is_cut_by_a_test() -> None:
    assert set(glim.LINKS) | set(trade.LINKS) <= set(FELT)


def test_a_great_limb_blocks_a_channel_and_the_keepers_clear_it() -> None:
    s = rules.fresh(7)
    for _ in range(24 * 200):
        s = days.live(s, 1)
        if s["blocked"]:
            break
    assert s["blocked"], "no limb fell in 200 days"
    where = next(iter(s["blocked"]))
    s["news"] = []
    assert glim.station_power(s, where) == 0
    s = lived(s, 48)
    assert not s["blocked"]
