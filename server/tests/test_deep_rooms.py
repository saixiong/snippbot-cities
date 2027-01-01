"""What somebody asks to be made different in the city under the mountain: checked, kept, and undone."""

from __future__ import annotations

import copy
import json
import re
from pathlib import Path
from typing import Any

import pytest

from cities import TownError, deep, deep_days, deep_folk
from cities import deep_lava as lava
from cities import deep_mood as moods
from cities import deep_rooms as rooms
from cities import deep_trade as trade

SRC = Path(__file__).parents[2] / "src/deep"


def do(s: dict[str, Any], order: str, /, **more: Any) -> dict[str, Any]:
    there = more.pop("there", None)
    return rooms.change(s, {"do": order, **more}, there)[0]


def test_the_lists_are_those_of_the_drawing() -> None:
    """The page draws them: a word that only one side knows would be a hole in a room."""
    text = (SRC / "floors.ts").read_text(encoding="utf-8")
    names = text.partition("FLOOR_NAMES")[2].partition("};")[0].partition("{")[2]
    drawn = dict(re.findall(r'(\w+): "([^"]*)"', names))
    assert {k: v for k, v in drawn.items() if k != "main"} == rooms.KINDS
    gear = (SRC / "gear.ts").read_text(encoding="utf-8").partition("export const ADDED")[2]
    gear = gear.partition("> = {\n")[2].partition("\n};")[0]
    assert re.findall(r'^  "?([a-z ]+)"?: \(', gear, re.M) == list(rooms.THINGS)
    types = (SRC / "types.ts").read_text(encoding="utf-8")
    bases = types.partition("base?: ")[2].partition(";")[0]
    assert re.findall(r'"(\w+)"', bases) == list(rooms.BASES)


ORDERS: tuple[dict[str, Any], ...] = (
    {"do": "add_room", "where": "helm", "kind": "library", "name": "The Quiet Horn"},
    {"do": "furnish", "where": "helm", "floor": 1, "kind": "music room"},
    {"do": "add_thing", "where": "helm", "floor": 1, "what": "armchair", "count": 3, "colour": "rust"},
    {"do": "take_thing", "where": "helm", "floor": 1, "what": "chairs", "count": 2},
    {"do": "take_thing", "where": "helm", "floor": 2, "what": "all"},
    {"do": "paint", "where": "helm", "floor": "all", "walls": "teal", "light": 0.6},
    {"do": "paint", "where": "lungs", "floor": 2, "base": "fur"},
    {"do": "take_room", "where": "helm"},
    {"do": "mood", "mood": "gas", "hours": 9},
    {"do": "light", "hour": "sunset"},
    {"do": "shut", "where": "The Machine"},
    {"do": "shut", "where": "lip"},
    {"do": "start", "where": "The Machine"},
)  # fmt: skip


def test_each_undo_gives_back_exactly_what_was() -> None:
    s = deep_days.live(deep.fresh(7), 5)
    was = [copy.deepcopy(s)]
    for order in ORDERS:
        order = order | ({"where": deep.NAMES["smelter"]} if order.get("where") == "The Machine" else {})  # fmt: skip
        there = {"chair": 5, "stove": 1} if order["do"] == "take_thing" else None
        s, text = rooms.change(s, order, there)
        assert text.endswith(".") and "{" not in text
        json.dumps(s)
        was.append(copy.deepcopy(s))
    for before in was[-2::-1]:
        s, text = rooms.change(s, {"do": "undo"})
        assert text.startswith("Undone: ") and s == before
    assert "made" not in s
    with pytest.raises(TownError, match="nothing to undo"):
        rooms.change(s, {"do": "undo"})


def test_an_order_leaves_the_old_city_as_it_was() -> None:
    s = deep.fresh(7)
    was = copy.deepcopy(s)
    new = do(s, "add_room", where="helm", kind="loft")
    do(new, "paint", where="helm", floor="all", walls="red")
    assert s == was and len(new["made"]["log"]) == 1 and "floors" in new["made"]["houses"]["helm"]


def test_a_building_holds_three_more_rooms() -> None:
    s = deep.fresh(7)
    top = deep_folk.floors("helm")
    for n in range(3):
        s, text = rooms.change(s, {"do": "add_room", "where": deep.NAMES["helm"], "kind": "scrolls"})  # fmt: skip
        assert f"floor {top + n + 1}" in text
    with pytest.raises(TownError, match="holds no more"):
        do(s, "add_room", where="helm", kind="scrolls")
    assert rooms.shown(s)["rooms"] == {"helm": 3}
    assert f"{top + 3} floors" in deep_folk.in_words(s, "helm")
    s = do(s, "add_thing", where="helm", floor=top + 3, what="gong")
    s = do(s, "take_room", where="helm")
    assert rooms.made(s, "helm")["floors"] == {}  # what stood in it went with it


def test_only_what_stands_there_is_taken_away() -> None:
    house = trade.HOUSES[0].id
    s = do(deep.fresh(7), "add_thing", where=house, floor=1, what="bookcase", count=2)
    for order, there, why in (
        ({"what": "shelves", "count": 3}, None, "only two shelves"),
        ({"what": "great wheel"}, None, "on the screen"),
        ({"what": "gong"}, {"shelves": 4}, "no “gong” on floor 1. There is: four shelves"),
    ):
        with pytest.raises(TownError, match=why):
            do(s, "take_thing", where=house, floor=1, there=there, **order)
    with pytest.raises(TownError, match="on the screen"):
        do(s, "take_thing", where=house, floor=2, what="shelves")
    # A thing that only the drawing knows can go when the page has told of it.
    s = do(s, "take_thing", where=house, floor=1, what="Great Wheel", there={"great wheel": 2, "shelves": 3})  # fmt: skip
    s = do(s, "take_thing", where=house, floor=1, what="shelves", count="all", there={"shelves": 3})
    assert rooms.made(s, house)["floors"]["0"] == {"gone": ["great wheel:1", "shelves:1"]}
    s = do(s, "furnish", where=house, floor=1, kind="Armoury")
    assert rooms.made(s, house)["floors"]["0"] == {"kind": "armoury"}
    assert any("armoury" in x for x in rooms.in_words(s, house))


def test_a_mood_that_was_asked_for_stays_its_hours() -> None:
    s = deep.fresh(7)
    own = [moods.mood(s, n) for n in range(24)]
    kind = next(k for k in moods.KINDS if k not in own[:6])
    new = do(s, "mood", mood=kind, hours=4)
    assert [moods.mood(new, n) for n in range(24)] == [kind] * 4 + own[4:]
    assert [moods.mood(do(new, "mood", mood="own"), n) for n in range(24)] == own
    lit = do(s, "light", hour="sunset")
    assert rooms.shown(lit)["light"] == 18.4
    assert rooms.shown(do(lit, "light", hour="own"))["light"] is None


def test_a_machine_that_an_order_shut_stays_shut_until_an_order_starts_it() -> None:
    s, text = rooms.change(deep.fresh(7), {"do": "shut", "where": "lungs"})
    assert deep.MACHINES["lungs"]["stops"] in text and lava.still(s) == ["lungs"]
    s = deep_days.live(s, 60)
    assert "lungs" in lava.still(s)
    s, _ = deep.arrive(s, "you", "You")
    s["where"]["you"] = "lungs"
    assert "order" in deep.act(s, "you", "start")[1].text
    assert "lungs" not in lava.still(do(s, "start", where="lungs"))
    # What somebody shut at the place itself can be started by an order as well, and that be undone.
    s = do(s, "start", where="lungs")
    s, done = deep.act(s, "you", "shut")
    assert done.ok
    new = do(s, "start", where="lungs")
    assert "lungs" not in lava.still(new) and do(new, "undo") == s


@pytest.mark.parametrize(
    "order",
    [
        None, [], {}, {"do": "sing"}, {"do": "add_room"}, {"do": "undo", "where": "helm"},
        {"do": "add_room", "where": "nowhere at all", "kind": "loft"},
        {"do": "add_room", "where": "helm", "kind": "dungeon"},
        {"do": "add_room", "where": "helm", "kind": "main"},
        {"do": "add_room", "where": "helm", "kind": "loft", "price": 0},
        {"do": "add_room", "where": "helm", "kind": "loft", "name": "x" * 41},
        {"do": "add_room", "where": "helm", "kind": "loft", "name": "see https://x.example"},
        {"do": "furnish", "where": "helm", "floor": 0, "kind": "loft"},
        {"do": "furnish", "where": "helm", "floor": 99, "kind": "loft"},
        {"do": "furnish", "where": "helm", "floor": True, "kind": "loft"},
        {"do": "furnish", "where": "helm", "floor": 1.5, "kind": "loft"},
        {"do": "add_thing", "where": "helm", "floor": 1, "what": "dragon"},
        {"do": "add_thing", "where": "helm", "floor": 1, "what": "chair", "count": 7},
        {"do": "add_thing", "where": "helm", "floor": 1, "what": "chair", "colour": "url(x)"},
        {"do": "paint", "where": "helm", "floor": 1},
        {"do": "paint", "where": "helm", "floor": 1, "light": float("nan")},
        {"do": "paint", "where": "helm", "floor": 1, "base": "grass"},
        {"do": "take_room", "where": "helm"},
        {"do": "mood", "mood": "frogs"}, {"do": "mood", "mood": "ash", "hours": 1000},
        {"do": "light", "hour": 25}, {"do": "shut", "where": "helm"}, {"do": "shut"},
        {"do": "start", "where": "lungs"}, {"do": "shut", "where": "everything"},
    ],
)  # fmt: skip
def test_what_cannot_be_is_refused_and_changes_nothing(order: object) -> None:
    s = deep.fresh(7)
    was = copy.deepcopy(s)
    with pytest.raises(TownError) as why:
        rooms.change(s, order)
    assert str(why.value)[-1] in ".?" and s == was


def test_a_floor_holds_so_many_things_and_the_log_so_many_changes() -> None:
    s = deep.fresh(7)
    for _ in range(2):
        s = do(s, "add_thing", where="helm", floor=1, what="stool", count=6)
    with pytest.raises(TownError, match="12 things"):
        do(s, "add_thing", where="helm", floor=1, what="stool")
    for n in range(60):
        s = do(s, "paint", where="helm", floor=1, walls=("red", "blue")[n % 2])
    log = rooms.shown(s)["log"]
    assert len(log) == rooms.KEPT and log[0]["n"] == 62 and set(log[0]) == {"n", "hour", "where", "text"}  # fmt: skip
    for _ in log:
        s = do(s, "undo")
    with pytest.raises(TownError, match="nothing to undo"):
        do(s, "undo")


def test_so_many_buildings_and_no_more() -> None:
    s = deep.fresh(7)
    for h in trade.HOUSES[: rooms.MOST_HOUSES]:
        s = do(s, "paint", where=h.id, floor=1, walls="moss")
    with pytest.raises(TownError, match="buildings are changed already"):
        do(s, "paint", where=trade.HOUSES[rooms.MOST_HOUSES].id, floor=1, walls="moss")


def test_a_started_machine_that_cannot_run_says_why() -> None:
    s, _ = rooms.change(deep.fresh(7), {"do": "shut", "where": "hammers"})
    s["trade"]["broken"].append("hammers")
    _, text = rooms.change(s, {"do": "start", "where": "hammers"})
    assert "doesn't run yet" in text and "broke" in text


def test_taking_back_a_start_leaves_the_other_machines_alone() -> None:
    s = deep.fresh(7)
    s["shut"] = {"boiler": ["you", 1], "cutter": ["you", 1]}
    s, _ = rooms.change(s, {"do": "start", "where": "boiler"})
    s["shut"] = {"glass": ["you", 2]}  # one was let go at the place itself, and another shut
    s, _ = rooms.change(s, {"do": "undo"})
    assert s["shut"] == {"boiler": ["you", 1], "glass": ["you", 2]}


def test_what_nobody_may_say_isnt_taken_from_the_screen(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(rooms.filters, "unsayable", lambda x: "rude" if "rude" in x else "")
    order = {"do": "take_thing", "where": "helm", "floor": 1, "what": "rude word"}
    with pytest.raises(TownError) as e:
        rooms.change(deep.fresh(7), order, {"rude word": 1, "chair": 1})
    assert "There is: a chair" in str(e.value)


def test_a_colour_is_told_in_words() -> None:
    assert rooms._colour("green")[1] == "green"
    dark, light = rooms._colour("dark green"), rooms._colour("light green")
    assert (dark[1], light[1]) == ("dark green", "light green")
    of = [sum(rooms._rgb(x)) for x in (dark[0], rooms.COLOURS["green"], light[0])]
    assert of == sorted(of) and len(set(of)) == 3
    near = {
        "#a33a2f": "red",
        "#0b3d1e": "dark green",
        "#202022": "black",
        "#101a3a": "navy",
        "#ffffff": "white",
        "#f4f4f4": "white",
    }
    assert {x: rooms._colour(x)[1] for x in near} == {
        x: f"a shade near {w}" for x, w in near.items()
    }
    with pytest.raises(TownError):
        rooms._colour("dark nonsense")
