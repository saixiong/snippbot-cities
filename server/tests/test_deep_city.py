"""The city under the mountain over weeks: its money, its stores, its machines, and whether it gets back on its feet."""

from __future__ import annotations

import copy
import functools
from collections import Counter
from typing import Any

import pytest

from cities import deep, deep_days
from cities import deep_lava as lava
from cities import deep_trade as trade

BUSINESS = [h for h in trade.HOUSES if h.role != "home"]
OFFICE = range(9, 18)  # when most doors are open


def sound(s: dict[str, Any]) -> None:
    """Money is only moved, and nothing is ever less than nothing."""
    t = s["trade"]
    assert deep.books_right(s), s["hour"]
    assert min(t[k] for k in (*trade.STOCKS, "air", "waste", "props", "chest", "market", "freight")) >= 0  # fmt: skip
    for r in t["rows"]:
        assert min(r["t"], r["g"], r["p"], r["l"]) >= 0 and 0 <= r["c"] <= 100
    assert all(n >= 0 for bag in s["bags"].values() for n in bag.values())
    assert min(s["pot"], s["ripe"]) >= 0
    for what in trade.STOCKS:
        assert t[what] <= trade.room(t, what) + 60, (
            what
        )  # a storehouse that shuts leaves its crates


def lived(s: dict[str, Any], days: int, shut: tuple[str, ...] = ()) -> dict[str, Any]:
    """Days of the city. ``shut`` holds machines by an order, so that no keeper starts them."""
    if shut:
        s = {**s, "made": {"houses": {}, "mood": None, "light": None, "shut": list(shut), "log": [], "n": 0}}  # fmt: skip
    s = deep_days.live(s, 24 * days)
    s.pop("made", None)
    return s


@functools.lru_cache(maxsize=1)
def twenty_days() -> dict[str, Any]:
    return deep_days.live(deep.fresh(5), 24 * 20)


def after_twenty_days() -> dict[str, Any]:
    return copy.deepcopy(twenty_days())


def last(s: dict[str, Any], days: int = 3) -> dict[str, float]:
    rows = s["trade"]["days"][-days:]
    return {k: sum(d[k] for d in rows) / len(rows) for k in rows[0]}


def test_sixty_days_and_no_clink_comes_from_nowhere(capsys: pytest.CaptureFixture[str]) -> None:
    s, acts = deep.fresh(7), Counter[str]()
    for _ in range(24 * 60):
        s = deep_days.live(s)
        sound(s)
        acts.update(n["action"] for n in s["news"])
        s["news"], s["chats"] = [], []
    days = s["trade"]["days"]
    with capsys.disabled():
        keys = ("day", "people", "coin", "chest", "air", "food", "ore", "metal", "parts", "content", "open", "busy")  # fmt: skip
        print("\n" + " ".join(f"{k:>7}" for k in keys) + f"   of {len(BUSINESS)}")
        for d in days:
            if d["day"] in (1, 2) or d["day"] % 5 == 0:
                print(" ".join(f"{d[k]:>7}" for k in keys))
    assert len(days) == 60
    # The citizens use what a visitor can use, not only a corner of it.
    assert len(set(acts) & set(deep.ACTIONS)) >= 35 and len(set(acts) & set(deep.TOGETHER)) >= 4
    assert max(d["coin"] for d in days[40:]) < 1.2 * min(d["coin"] for d in days[40:])


@pytest.mark.parametrize("seed", [1, 2, 3, 4, 5])
def test_a_hundred_and_twenty_days_without_a_spiral(seed: int) -> None:
    s, doors, air = deep.fresh(seed), [], []
    for _ in range(24 * 120):
        s = deep_days.live(s)
        s["news"], s["chats"] = [], []
        now = s["hour"] % 24
        air.append(s["trade"]["air"])
        if now in OFFICE:
            going = {m: lava.runs(s, m) for m in lava.MACHINES}
            rows = [h for h in BUSINESS if trade.is_open(h, now)]
            doors.append(sum(trade.is_now(s, h, going) == "open" for h in rows) / len(rows))
    sound(s)
    days = s["trade"]["days"][1:]
    assert min(d["content"] for d in days) >= 60 and max(d["content"] for d in days) <= 99
    assert min(d["food"] for d in days) >= 150 and max(d["hungry"] for d in days) <= 40
    assert min(air) >= 200 and sum(air) / len(air) >= 700
    assert min(d["people"] for d in days) >= 1600 and max(d["people"] for d in days) <= 2400
    assert min(d["coin"] for d in days) > 8000 and max(d["coin"] for d in days) < 30000
    assert min(doors) >= 0.6 and max(doors) <= 0.95, (min(doors), max(doors))


STANDS: dict[str, Any] = {
    # a machine: what is less (or more) after five days without it, as today's numbers
    "dippers": lambda a, b: a["cold"] >= b["cold"] + 20 and a["lava"] < b["lava"],
    "highpot": lambda a, b: a["air"] < b["air"] - 15 and a["metal"] < b["metal"] / 2,
    "hammers": lambda a, b: a["beaten"] < b["beaten"] * 0.8 or a["parts"] < b["parts"] / 2,
    "crusher": lambda a, b: a["crushed"] < b["crushed"] * 0.7 and a["metal"] < b["metal"] / 2,
    "smelter": lambda a, b: a["smelted"] < b["smelted"] * 0.7 and a["metal"] < b["metal"] / 2,
    "cutter": lambda a, b: a["cold"] >= b["cold"] + 40,
    "lungs": lambda a, b: a["air"] < 45 and a["content"] < b["content"] - 8,
    "hoist": lambda a, b: a["ore"] < b["ore"] / 2 and a["dug"] < b["dug"],
    "glass": lambda a, b: a["lamps"] < b["lamps"] / 2,
    "clock": lambda a, b: a["content"] < b["content"],
    "engine": lambda a, b: a["content"] <= b["content"] - 3,
    "sluice": lambda a, b: a["waste"] > b["waste"] + 50,
    "boiler": lambda a, b: a["cold"] >= b["cold"] + 40 and a["baths"] < b["baths"] / 2,
    "spit": lambda a, b: a["food"] < b["food"] - 20 and a["content"] < b["content"],
    "lifts": lambda a, b: a["shipped"] < b["shipped"] * 0.7,
    "foundry": lambda a, b: a["casts"] == 0 < b["casts"],
    "lip": lambda a, b: a["air"] < 45 and a["metal"] < b["metal"] / 2 and a["cold"] > b["cold"] + 40,
}  # fmt: skip


def numbers(s: dict[str, Any]) -> dict[str, float]:
    t = s["trade"]
    return last(s) | {"waste": t["waste"], "casts": t["casts"], "lamps": t["lamps"]}


@pytest.mark.parametrize("machine", STANDS)
def test_what_a_machine_powers_stops_with_it_and_comes_back(machine: str) -> None:
    ever = numbers(lived(after_twenty_days(), 5))
    s = lived(after_twenty_days(), 5, (machine,))
    sound(s)
    gone = numbers(s)
    assert STANDS[machine](gone, ever), {k: (gone[k], ever[k]) for k in ever if gone[k] != ever[k]}
    back = lived(s, 12)
    sound(back)
    got, ever = numbers(back), numbers(lived(after_twenty_days(), 17))
    assert got["content"] >= ever["content"] - 6 and got["air"] >= 60
    assert got["food"] >= ever["food"] * 0.7 and got["metal"] >= ever["metal"] * 0.4
    assert got["open"] >= ever["open"] * 0.9 and not back["trade"]["broken"]


def test_every_machine_is_tried() -> None:
    assert set(STANDS) == {*lava.MACHINES, "lip"}


EMPTY = (*trade.STOCKS, "air", "chest", "market", "freight", "households", "pockets", "all", "broken", "worn")  # fmt: skip


@pytest.mark.parametrize("what", EMPTY)
def test_the_city_gets_up_again_from_nothing(what: str) -> None:
    s = after_twenty_days()
    t = s["trade"]
    if what in ("chest", "market", "freight"):
        t["down"] += t[what]
        t[what] = 0
    elif what == "households":
        for r in t["rows"]:
            t["down"] += r["t"]
            r["t"] = r["g"] = r["l"] = 0
    elif what == "pockets":
        t["down"] += deep.purses(s)
        s["bags"] = {k: {} for k in s["bags"]}
        s["pot"] = s["ripe"] = 0
    elif what == "all":
        for k in (*trade.STOCKS, "air"):
            t[k] = 0
    elif what == "broken":
        t["wear"] = dict.fromkeys(t["wear"], lava.FULL)
        t["broken"] = list(t["wear"])
    elif what == "worn":
        for r in t["rows"]:
            r["w"] = 95
    else:
        t[what] = 0
    s = lived(s, 15)
    sound(s)
    got, t = last(s), s["trade"]
    assert got["content"] >= 75 and got["air"] >= 60 and got["hungry"] <= 10
    for k in ("ore", "metal", "parts", "food"):
        assert got[k] >= 0.3 * last(twenty_days())[k], k
    for k in ("crushed", "lamps", "timber", "cloth", "casts"):
        assert t[k] > 0, k
    assert got["open"] >= 0.7 * len(BUSINESS) and got["coin"] >= 9000
    assert not t["broken"]
    # Now and then somebody has spent their last clink, but it is never many of them.
    assert sum(not deep.has(s, p["id"], "coin") for p in deep.PEOPLE) <= 3


def test_time_can_pass_in_any_steps() -> None:
    one, other = deep.fresh(2), deep_days.live(deep.fresh(2), 30)
    for n in (7, 1, 22):
        one = deep_days.live(one, n)
    assert one == other
    assert deep_days.live(deep.fresh(3), 30) != other


def test_a_whole_house_of_books_is_told_in_words() -> None:
    s = deep_days.live(deep.fresh(7), 28)
    got = trade.shown(s)
    assert len(got) == len(trade.HOUSES) and {b["is"] for b in got.values()} >= {
        "home",
        "open",
        "shut",
    }
    for b in got.values():
        assert b["today"].endswith(".") and b["before"] and "{" not in b["today"]
    assert trade.shown(deep.fresh(7))[trade.HOUSES[0].id]["before"] == ""
