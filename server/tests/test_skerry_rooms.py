"""What somebody asks to be made different in High Skerry: checked, kept, and undone."""

from __future__ import annotations

import json
import re
from pathlib import Path

import pytest

from cities import TownError, skerry, skerry_days, skerry_folk, skerry_life
from cities import skerry_rooms as rooms
from cities import skerry_sky as sky

SRC = Path(__file__).parents[2] / "src/sky"


def city() -> dict:
    return skerry_days.begin(skerry.fresh(7))


def do(s: dict, order: str, /, **more: object) -> dict:
    there = more.pop("there", None)
    return rooms.change(s, {"do": order, **more}, there)[0]


def test_a_room_goes_on_the_top_and_can_be_undone() -> None:
    s = city()
    before = rooms.floors(s, "teapot")
    new, text = rooms.change(
        s, {"do": "add_room", "where": "The Crooked Teapot", "kind": "greenhouse"}
    )
    assert rooms.floors(new, "teapot") == before + 1
    assert "Growing room" in text and f"floor {before + 1}" in text
    assert skerry_folk.inside(new, "teapot")["made"]["rooms"][0]["kind"] == "green"
    assert f"{before + 1} floors" in skerry_folk.in_words(new, "teapot")
    assert "made" not in s and "made" not in skerry_folk.inside(
        s, "teapot"
    )  # the old one is untouched
    back, told = rooms.change(new, {"do": "undo"})
    assert rooms.floors(back, "teapot") == before and told.startswith("Undone: ")
    assert back["made"]["houses"] == {}
    with pytest.raises(TownError, match="nothing to undo"):
        rooms.change(back, {"do": "undo"})


def test_a_building_holds_three_more_rooms() -> None:
    s = city()
    for _ in range(3):
        s = do(s, "add_room", where="castle", kind="library")
    with pytest.raises(TownError, match="holds no more"):
        do(s, "add_room", where="castle", kind="library")
    assert rooms.shown(s)["rooms"] == {"castle": 3}
    top = rooms.floors(s, "castle")
    s = do(s, "add_thing", where="castle", floor=top, what="piano")
    s = do(s, "take_room", where="castle")
    assert rooms.made(s, "castle")["floors"] == {}  # what stood in it went with it


def test_furniture_comes_and_goes() -> None:
    s = do(city(), "add_thing", where="teapot", floor=2, what="bookshelf", count=2, colour="red")
    s = do(s, "add_thing", where="teapot", floor="2", what="a chair")
    more = rooms.made(s, "teapot")["floors"]["1"]["more"]
    assert [x["what"] for x in more] == ["shelves", "shelves", "chair"]
    assert more[0]["colour"] == rooms.COLOURS["red"] and len({x["id"] for x in more}) == 3
    there = {"shelves": 4, "chair": 1, "crate": 1}
    # Without anybody who sees the floor, only what was added can go.
    with pytest.raises(TownError, match="only two shelves"):
        do(s, "take_thing", where="teapot", floor=2, what="shelves", count=3)
    with pytest.raises(TownError, match="on the screen"):
        do(s, "take_thing", where="teapot", floor=1, what="shelves")
    with pytest.raises(TownError, match="no piano on floor 2. There is: four shelves"):
        do(s, "take_thing", where="teapot", floor=2, what="piano", there={"shelves": 4})
    s = do(s, "take_thing", where="teapot", floor=2, what="bookshelf", count=3, there=there)
    row = rooms.made(s, "teapot")["floors"]["1"]
    assert [x["what"] for x in row["more"]] == ["chair"] and row["gone"] == ["shelves:1"]
    # "Crate" is a thing of the city's own, and crates are what one gets on asking for one.
    boxes = do(s, "add_thing", where="teapot", floor=1, what="crate")
    assert not rooms.made(do(boxes, "take_thing", where="teapot", floor=1, what="crate"), "teapot")[
        "floors"
    ].get("0")
    own = do(boxes, "take_thing", where="teapot", floor=1, what="crate", there=there)
    assert rooms.made(own, "teapot")["floors"]["0"]["gone"] == ["crate:1"]
    s = do(s, "furnish", where="teapot", floor=2, kind="Library")
    row = rooms.made(s, "teapot")["floors"]["1"]
    assert row["kind"] == "library" and "gone" not in row
    s = do(s, "take_thing", where="teapot", floor=2, what="everything")
    assert rooms.made(s, "teapot")["floors"]["1"]["gone"] == ["*"]
    assert any("library" in x for x in rooms.in_words(s, "teapot"))


def test_paint_on_one_floor_or_on_all() -> None:
    s = do(city(), "paint", where="teapot", floor="all", walls="blue", light=0.6)
    assert {r["wall"] for r in rooms.made(s, "teapot")["floors"].values()} == {
        rooms.COLOURS["blue"]
    }
    s = do(s, "paint", where="teapot", floor=1, base="tiles")
    assert rooms.made(s, "teapot")["floors"]["0"]["base"] == "tiles"
    with pytest.raises(TownError, match="like that already"):
        do(s, "paint", where="teapot", floor=1, base="tiles")


def test_the_sky_that_was_asked_for_stays_its_hours() -> None:
    s = city()
    own = [sky.weather(s, n) for n in range(12)]
    kind = next(k for k in ("snow", "storm") if k != own[0])
    new = do(s, "sky", weather=kind, hours=4)
    assert [sky.weather(new, n) for n in range(12)] == [kind] * 4 + own[4:]
    assert [sky.weather(do(new, "undo"), n) for n in range(12)] == own
    lit = do(s, "light", hour="sunset")
    assert rooms.shown(lit)["light"] == 18.4
    assert rooms.shown(do(lit, "light", hour="own"))["light"] is None


@pytest.mark.parametrize(
    "order",
    [
        None,
        {},
        {"do": "sing"},
        {"do": "add_room"},
        {"do": "add_room", "where": "nowhere at all", "kind": "library"},
        {"do": "add_room", "where": "teapot", "kind": "dungeon"},
        {"do": "add_room", "where": "teapot", "kind": "library", "price": 0},
        {"do": "add_room", "where": "teapot", "kind": "library", "name": "x" * 41},
        {"do": "add_room", "where": "teapot", "kind": "library", "name": "see https://x.example"},
        {"do": "furnish", "where": "teapot", "floor": 0, "kind": "library"},
        {"do": "furnish", "where": "teapot", "floor": 99, "kind": "library"},
        {"do": "furnish", "where": "teapot", "floor": True, "kind": "library"},
        {"do": "add_thing", "where": "teapot", "floor": 1, "what": "cannon"},
        {"do": "add_thing", "where": "teapot", "floor": 1, "what": "chair", "count": 7},
        {"do": "add_thing", "where": "teapot", "floor": 1, "what": "chair", "colour": "url(x)"},
        {"do": "paint", "where": "teapot", "floor": 1},
        {"do": "paint", "where": "teapot", "floor": 1, "light": float("nan")},
        {"do": "take_room", "where": "teapot"},
        {"do": "sky", "weather": "frogs"},
        {"do": "sky", "weather": "snow", "hours": 1000},
        {"do": "light", "hour": 25},
    ],
)
def test_what_cannot_be_is_refused(order: object) -> None:
    with pytest.raises(TownError):
        rooms.change(city(), order)


def test_a_floor_holds_so_many_things_and_the_log_so_many_changes() -> None:
    s = city()
    for _ in range(2):
        s = do(s, "add_thing", where="teapot", floor=1, what="stool", count=6)
    with pytest.raises(TownError, match="12 things"):
        do(s, "add_thing", where="teapot", floor=1, what="stool")
    for n in range(rooms.KEPT + 5):
        s = do(s, "light", hour=n % 24)
    assert len(rooms.shown(s)["log"]) == rooms.KEPT


def test_it_is_still_there_when_the_city_is_opened_again(tmp_path: Path) -> None:
    path = str(tmp_path / "city.db")
    one = skerry_life.Skerry(path)
    one.make({"do": "add_room", "where": "teapot", "kind": "observatory", "name": "Star room"})
    with pytest.raises(TownError):
        one.make({"do": "add_room", "where": "teapot", "kind": "dungeon"})
    one.advance(30)
    one.close()
    two = skerry_life.Skerry(path)
    assert rooms.made(two.state(), "teapot")["rooms"][0]["name"] == "Star room"
    assert two.make({"do": "undo"}).startswith("Undone")
    assert rooms.made(two.state(), "teapot")["rooms"] == []
    json.dumps(two.state())
    two.close()


def test_the_page_can_draw_all_of_it() -> None:
    """The lists in the drawing and in the rules are the same."""
    floors = (SRC / "floors.ts").read_text(encoding="utf-8")
    names = floors.split("FLOOR_NAMES", 1)[1].split("};", 1)[0]
    found = dict(re.findall(r'(\w+): "([^"]*)"', names))
    assert found.pop("main") == ""
    assert found == rooms.KINDS
    inside = (SRC / "inside.ts").read_text(encoding="utf-8")
    added = inside.split("export const ADDED", 1)[1].split("\n};", 1)[0]
    assert re.findall(r'^  "?([a-z ]+)"?: \(', added, re.M) == list(rooms.THINGS)
    things = re.findall(
        r'\bthing\(\s*"([a-z ]+)"', (SRC / "furniture.ts").read_text(encoding="utf-8")
    )
    assert sorted(things) == sorted(rooms.CAN_GO)


def test_the_light_is_told_in_whole_minutes() -> None:
    _, text = rooms.change(city(), {"do": "light", "hour": 6.999})
    assert "07:00" in text
    _, text = rooms.change(city(), {"do": "light", "hour": 23.999})
    assert "00:00" in text
