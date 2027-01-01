"""What somebody asked to be made different in High Skerry: rooms, furnishings, paint, light and sky.

The city's page draws every building with its own rooms. What was asked for on top of that is kept in the
city's own state under ``made``: a few words for each building and floor, never a drawing. :func:`change` is
the only way in. It takes one order, checks all of it, and gives back the new state and a sentence about it,
or raises :class:`TownError` with the reason. Every change has a line in the log and can be undone, the
last one first. No order reaches outside the city. Standard library and this package only.
"""

from __future__ import annotations

import copy
import re
from collections.abc import Callable, Mapping
from typing import Any

from . import TownError, clean_text, filters, known_keys, skerry_folk
from . import skerry_sky as sky

# What a floor or an added room can be, and what it is called. `floors.ts` has the same list.
KINDS = {
    "entry": "Entrance hall", "kitchen": "Kitchen", "sitting": "Sitting room",
    "rooms": "Private rooms", "bedrooms": "Bedrooms", "nursery": "Playroom", "study": "Study",
    "washroom": "Washroom", "hobby": "Hobby room", "attic": "Attic", "dining": "Dining room",
    "pantry": "Pantry", "casks": "Cask store", "stock": "Stockroom", "workroom": "Workroom",
    "ward": "Ward", "linen": "Linen room", "drying": "Drying room", "gallery": "Gallery",
    "dressing": "Dressing room", "green": "Growing room", "dorm": "Lodgers' rooms",
    "bunks": "Bunk room", "armoury": "Armoury", "map": "Map room", "landing": "Window seat",
    "class": "Classroom", "library": "Library", "office": "Office", "tanks": "Tank room",
    "music": "Music room", "lookout": "Lookout",
}  # fmt: skip
# Other words for them, so that somebody who asks for a greenhouse gets one.
_ALSO = {
    "greenhouse": "green", "garden": "green", "conservatory": "green", "observatory": "lookout",
    "bedroom": "bedrooms", "guest room": "bedrooms", "lounge": "sitting", "living room": "sitting",
    "parlour": "sitting", "bathroom": "washroom", "bath": "washroom", "workshop": "workroom",
    "studio": "hobby", "art studio": "hobby", "storeroom": "stock", "storage": "stock",
    "wine cellar": "casks", "cellar": "casks", "schoolroom": "class", "children's room": "nursery",
    "reading room": "library", "concert hall": "music", "hall": "entry", "infirmary": "ward",
    "dormitory": "dorm", "wardrobe room": "dressing", "museum": "gallery", "nook": "landing",
}  # fmt: skip
# What can be put into a room. `inside.ts` can draw each of them (`ADDED`).
THINGS = (
    "table", "small table", "chair", "armchair", "stool", "bench", "bed", "wardrobe", "shelves",
    "desk", "rug", "standing lamp", "plant", "planter", "barrel", "crates", "stove", "fireplace",
    "pool", "telescope", "globe", "easel", "piano", "bell", "workbench", "chart board", "curiosity",
)  # fmt: skip
# What the city's own rooms have besides, which can only be taken away.
_ONLY_THERE = (
    "anvil", "counter", "crate", "forge", "great wheel", "hanging lamp", "lamp of the tower",
    "millstone", "notice board", "pigeonholes", "pipe", "rack", "round rug", "sack", "stage",
    "tank", "washing line",
    # what the rooms of the three peoples have had since 27 December 2026 (``furniture.ts``)
    "bookcase", "clockwork", "fairy nest", "fairy shelf", "harp", "high desk", "kneading table", "lectern",
    "cot", "oven", "scales", "sewing table", "tea urn", "wash tub", "screen",
)  # fmt: skip
CAN_GO = tuple(sorted((*THINGS, *_ONLY_THERE)))
_CALLED = {
    "bookshelf": "shelves", "bookshelves": "shelves", "shelf": "shelves",
    "sofa": "bench", "couch": "bench", "lamp": "standing lamp", "carpet": "rug", "flowers": "plant",
    "tree": "plant", "tub": "pool", "bathtub": "pool", "coffee table": "small table",
    "round table": "small table", "cupboard": "wardrobe", "crate": "crates", "box": "crates",
    "chandelier": "hanging lamp", "painting": "easel", "map": "chart board", "hearth": "fireplace",
}  # fmt: skip
BASES = ("planks", "tiles", "stone", "grass")
COLOURS = {
    "white": "#f1efe8", "cream": "#ead9b5", "grey": "#9a9ea8", "black": "#2b2d36", "red": "#a8393c",
    "pink": "#d98aa0", "orange": "#cf7a35", "yellow": "#d9b545", "gold": "#c99a3b",
    "green": "#5a8f5f", "mint": "#9fcfb4", "teal": "#3f8f8c", "blue": "#4a72b0", "navy": "#2c3f6b",
    "sky blue": "#8fbbe0", "purple": "#7a5aa6", "lilac": "#b9a4d4", "brown": "#7a5638",
    "silver": "#c3c8d2",
}  # fmt: skip
MOST_ROOMS = 3  # on one building
MOST_THINGS = 12  # put on one floor
MOST_HOUSES = 200
KEPT = 40  # changes that can be undone
NAME = 40
LONGEST = 48  # hours a sky that was asked for stays


def _fresh() -> dict[str, Any]:
    return {"houses": {}, "sky": None, "light": None, "log": [], "n": 0}


def _of(state: Mapping[str, Any]) -> dict[str, Any]:
    got: dict[str, Any] = state.get("made") or _fresh()
    return got


def made(state: Mapping[str, Any], where: str) -> dict[str, Any]:
    """What is different in one building: its added rooms, and its floors by number from 0."""
    house = _of(state)["houses"].get(where) or {}
    return {"rooms": house.get("rooms", []), "floors": house.get("floors", {})}


def shown(state: Mapping[str, Any]) -> dict[str, Any]:
    """What the page is told with the city: which buildings are higher, the light, and the log."""
    m = _of(state)
    return {
        "rooms": {k: len(h["rooms"]) for k, h in m["houses"].items() if h.get("rooms")},
        "light": m["light"],
        "log": [{k: x[k] for k in ("n", "hour", "where", "text")} for x in reversed(m["log"])],
    }


def floors(state: Mapping[str, Any], where: str) -> int:
    """How many floors it has now, with the rooms that were added."""
    return skerry_folk.floors(where) + len(made(state, where)["rooms"])


# ── reading an order ─────────────────────────────────────────────────


def _word(
    value: Any, what: str, known: Mapping[str, str] | tuple[str, ...], also: Mapping[str, str]
) -> str:
    """The one of ``known`` that somebody's word means."""
    said = clean_text(value, what, NAME).lower()
    said = re.sub(r"^(?:a|an|the|some) ", "", said)
    names = {v.lower(): k for k, v in known.items()} if isinstance(known, Mapping) else {}
    for w in (said, said.removesuffix("s"), said.removesuffix("es"), f"{said}s"):
        if w in known:
            return w
        if w in names:
            return names[w]
        if w in also:
            return also[w]
    raise TownError(f"{what} can't be “{said}”. It can be: {', '.join(names or known)}.", "unknown")


def _colour(value: Any) -> str:
    said = clean_text(value, "The colour", 20).lower()
    if said in COLOURS:
        return COLOURS[said]
    if re.fullmatch(r"#[0-9a-f]{6}", said):
        return said
    raise TownError(
        f"There is no colour “{said}” here. There is {', '.join(COLOURS)}, or one like #a1b2c3.",
        "unknown",
    )


def _number(value: Any, what: str, low: float, high: float, *, whole: bool = True) -> float:
    if isinstance(value, str) and re.fullmatch(r"\s*-?\d{1,4}(?:\.\d{1,3})?\s*", value):
        value = float(value)
    if (
        isinstance(value, bool)
        or not isinstance(value, int | float)
        or not low <= value <= high
        or (whole and value != int(value))
    ):
        raise TownError(f"{what} is {'a whole number ' if whole else ''}from {low:g} to {high:g}.")
    return int(value) if whole else float(value)


def _name(value: Any, what: str) -> str:
    text = filters.tidy(clean_text(value, what, NAME))
    if why := filters.unsayable(text):
        raise TownError(f"{what} can't have that in it: {why}.")
    return text


# ── the orders ───────────────────────────────────────────────────────


class _Order:
    """One order on a city that is its own already."""

    def __init__(
        self, state: dict[str, Any], raw: Mapping[str, Any], there: Mapping[str, int] | None
    ) -> None:
        self.s, self.raw, self.m = state, raw, state["made"]
        self.there = there
        self.where = ""

    def house(self) -> dict[str, Any]:
        houses = self.m["houses"]
        if self.where not in houses and len(houses) >= MOST_HOUSES:
            raise TownError(
                f"{MOST_HOUSES} buildings are changed already. Undo some first.", "full"
            )
        got: dict[str, Any] = houses.setdefault(self.where, {"rooms": [], "floors": {}})
        return got

    def title(self) -> str:
        return str(skerry_folk.name_of(self.where))

    def floor(self) -> tuple[int, dict[str, Any], str]:
        """Which floor, counted from 0, what is different on it, and how one says it."""
        many = floors(self.s, self.where)
        n = int(_number(self.raw.get("floor"), "The floor", 1, many)) - 1
        row: dict[str, Any] = self.house()["floors"].setdefault(str(n), {})
        return n, row, self.says(n)

    def says(self, n: int) -> str:
        own = skerry_folk.floors(self.where)
        if n >= own:
            return f"in the {self.house()['rooms'][n - own]['name']}"
        return f"on floor {n + 1}"

    # -- the building
    def add_room(self) -> str:
        rooms = self.house()["rooms"]
        if len(rooms) >= MOST_ROOMS:
            raise TownError(
                f"{self.title()} has {MOST_ROOMS} added rooms, and holds no more.", "full"
            )
        kind = _word(self.raw.get("kind"), "The room", KINDS, _ALSO)
        name = _name(self.raw["name"], "The name") if self.raw.get("name") else KINDS[kind]
        rooms.append({"id": f"r{self.m['n']}", "kind": kind, "name": name})
        return f"{self.title()} has a new room at the top: {name}. It is floor {floors(self.s, self.where)}."

    def take_room(self) -> str:
        house = self.house()
        if not house["rooms"]:
            raise TownError(f"{self.title()} has no added room.")
        gone = house["rooms"].pop()
        house["floors"].pop(str(floors(self.s, self.where)), None)  # the highest went with it
        return f"{gone['name']} was taken off {self.title()}."

    def furnish(self) -> str:
        n, row, at = self.floor()
        kind = _word(self.raw.get("kind"), "The room", KINDS, _ALSO)
        own = skerry_folk.floors(self.where)
        if n >= own:
            room = self.house()["rooms"][n - own]
            was = KINDS[room["kind"]]
            room["kind"] = kind
            if room["name"] == was:
                room["name"] = KINDS[kind]
        else:
            row["kind"] = kind
        row.pop("gone", None)  # it was about what stood there before
        return f"{KINDS[kind]} furnished {at} of {self.title()}."

    def add_thing(self) -> str:
        _, row, at = self.floor()
        what = _word(self.raw.get("what"), "The thing", THINGS, _CALLED)
        many = int(_number(self.raw.get("count", 1), "How many", 1, 6))
        more = row.setdefault("more", [])
        if len(more) + many > MOST_THINGS:
            raise TownError(
                f"{MOST_THINGS} things can be added {at}, and there are {len(more)}.", "full"
            )
        colour = {"colour": _colour(self.raw["colour"])} if self.raw.get("colour") else {}
        more += [{"id": f"t{self.m['n']}.{i}", "what": what} | colour for i in range(many)]
        return f"Added {_count(many, what)} {at} of {self.title()}."

    def take_thing(self) -> str:
        """What was added goes first, then what the city had there. ``all`` empties the floor."""
        _, row, at = self.floor()
        if str(self.raw.get("what", "")).strip().lower() in ("all", "everything"):
            row["gone"], row["more"] = ["*"], []
            return f"Everything was cleared away {at} of {self.title()}."
        more = row.get("more", [])
        there = self.there
        if there is None:  # nobody told what the city has there: only what was added is known
            there = {}
            for x in more:
                there[x["what"]] = there.get(x["what"], 0) + 1
        said = self.raw.get("what")
        what = _word(said, "The thing", CAN_GO, _CALLED)
        # "Crate" is a thing of its own and also a word for crates: what stands there decides.
        other = _CALLED.get(what, what)
        if not there.get(what) and there.get(other):
            what = other
        have = there.get(what, 0)
        every = str(self.raw.get("count", 1)).strip().lower() == "all"
        many = have if every else int(_number(self.raw.get("count", 1), "How many", 1, 20))
        if not have and self.there is None:
            raise TownError(
                f"What stands {at} of {self.title()} is only known while it is on the screen, open. Only"
                " what was added can be taken from here, or everything.",
                "not_seen",
            )
        if not have or many > have:
            names = ", ".join(_count(n, k) for k, n in there.items() if n) or "nothing"
            raise TownError(
                f"There is {'only ' + _count(have, what) if have else 'no ' + what} {at}."
                f" There is: {names}.",
                "not_there",
            )
        mine = [x for x in more if x["what"] == what][-many:]
        row["more"] = [x for x in more if x not in mine]
        if left := many - len(mine):
            # So many of that name, from the first on. The page knows which stand there.
            had = {
                k: int(n) for k, n in (x.rsplit(":", 1) for x in row.get("gone", []) if ":" in x)
            }
            had[what] = min(99, had.get(what, 0) + left)
            if "*" not in row.get("gone", []):
                row["gone"] = [f"{k}:{n}" for k, n in sorted(had.items())]
        return (
            f"Took away {'every ' + what if every else _count(many, what)} {at} of {self.title()}."
        )

    def paint(self) -> str:
        """The walls, what one walks on, and how light it is, on one floor or on all."""
        new: dict[str, Any] = {}
        told = []
        if self.raw.get("walls"):
            new["wall"] = _colour(self.raw["walls"])
            told.append(f"walls {self.raw['walls']}")
        if self.raw.get("base"):
            new["base"] = _word(
                self.raw["base"], "The floor", BASES, {"wood": "planks", "wooden": "planks"}
            )
            told.append(f"a floor of {new['base']}")
        if self.raw.get("light") is not None:
            new["light"] = _number(self.raw["light"], "The light", 0.4, 1.8, whole=False)
            told.append(
                "light "
                + (
                    "dimmed"
                    if new["light"] < 1
                    else "brighter"
                    if new["light"] > 1
                    else "as it was"
                )
            )
        if not new:
            raise TownError("Say what to change: walls, base or light.")
        if str(self.raw.get("floor", "")).strip().lower() in ("all", "every"):
            rows = self.house()["floors"]
            for n in range(floors(self.s, self.where)):
                rows.setdefault(str(n), {}).update(new)
            at = "on every floor"
        else:
            _, row, at = self.floor()
            row.update(new)
        return f"{', '.join(told).capitalize()} {at} of {self.title()}."

    # -- the city
    def sky(self) -> str:
        kind = str(self.raw.get("weather", "")).strip().lower()
        kind = {"rainy": "rain", "snowy": "snow", "stormy": "storm", "cloudy": "cloud", "sunny": "clear"}.get(kind, kind)  # fmt: skip
        if kind in ("own", "normal", "natural"):
            self.m["sky"] = None
            return "The weather goes its own way again. " + sky.in_words(self.s)
        if kind not in sky.KINDS:
            raise TownError(f"The weather can be {', '.join(sky.KINDS)}, or own again.", "unknown")
        hours = int(_number(self.raw.get("hours", 6), "The hours", 1, LONGEST))
        self.m["sky"] = {"is": kind, "from": self.s["hour"], "until": self.s["hour"] + hours}
        return f"{sky.in_words(self.s)} It stays so for {hours} hours."

    def light(self) -> str:
        said = str(self.raw.get("hour", "")).strip().lower()
        if said in ("own", "city", "normal"):
            self.m["light"] = None
            return "The light is that of the city's own hour again."
        named = {"dawn": 6.5, "morning": 9, "noon": 12, "day": 12, "afternoon": 15.5, "sunset": 18.4, "dusk": 19.2, "evening": 19.2, "night": 23, "midnight": 0}  # fmt: skip
        hour = (
            named[said]
            if said in named
            else _number(self.raw.get("hour"), "The hour", 0, 24, whole=False)
        )
        self.m["light"] = float(hour) % 24
        minutes = round(self.m["light"] * 60) % 1440
        return f"The city is lit as at {minutes // 60:02d}:{minutes % 60:02d}. Its clock goes on as before."


_COUNT = ("no", "one", "two", "three", "four", "five", "six")


def _count(n: int, what: str) -> str:
    if n == 1:
        return (
            f"{'an' if what[0] in 'aeiou' else 'a'} {what}"
            if what not in ("shelves", "crates")
            else what
        )
    ends = "" if what.endswith("s") else "es" if what.endswith("ch") else "s"
    return f"{_COUNT[n] if n < len(_COUNT) else n} {what}{ends}"


_FIELDS = {
    "add_room": ("kind", "name"), "take_room": (), "furnish": ("floor", "kind"),
    "add_thing": ("floor", "what", "count", "colour"), "take_thing": ("floor", "what", "count"),
    "paint": ("floor", "walls", "base", "light"), "sky": ("weather", "hours"), "light": ("hour",),
}  # fmt: skip
ORDERS = (*_FIELDS, "undo")
_CITYWIDE = ("sky", "light")


def _trimmed(made: dict[str, Any]) -> None:
    """Nothing is kept of floors and buildings that are as the city has them."""
    for where, house in list(made["houses"].items()):
        house["floors"] = {
            n: kept
            for n, row in house["floors"].items()
            if (kept := {k: v for k, v in row.items() if v})
        }
        if not house["rooms"] and not house["floors"]:
            del made["houses"][where]


def change(
    state: Mapping[str, Any], order: Any, there: Mapping[str, int] | None = None
) -> tuple[dict[str, Any], str]:
    """Carries out one order: ``{"do": "add_room", "where": "teapot", "kind": "library"}``.
    ``there`` is how many of each thing stand on that floor now, if somebody sees it: the city's own
    furnishings are only known to the page that draws them."""
    if not isinstance(order, dict) or order.get("do") not in ORDERS:
        raise TownError(f"An order is one of {', '.join(ORDERS)}.", "unknown")
    do = order["do"]
    s = copy.copy(dict(state))
    s["made"] = m = copy.deepcopy(_of(state))
    if do == "undo":
        known_keys(order, ("do",), "This")
        return s, _undo(m)
    here = () if do in _CITYWIDE else ("where",)
    known_keys(order, ("do", *here, *_FIELDS[do]), "This")
    m["n"] += 1
    it = _Order(s, order, there)
    if here:
        it.where = skerry_folk.find(clean_text(order.get("where"), "The building", 80))
    was = copy.deepcopy(m["houses"].get(it.where) if here else m[do])
    act: Callable[[], str] = getattr(it, do)
    text = act()
    _trimmed(m)
    if was == (m["houses"].get(it.where) if here else m[do]):
        raise TownError("It is like that already.", "same")
    m["log"] = [
        *m["log"], {"n": m["n"], "hour": s["hour"], "do": do, "where": it.where, "was": was, "text": text}
    ][-KEPT:]  # fmt: skip
    return s, text


def _undo(m: dict[str, Any]) -> str:
    if not m["log"]:
        raise TownError("There is nothing to undo.", "nothing")
    last = m["log"].pop()
    if last["do"] in _CITYWIDE:
        m[last["do"]] = last["was"]
    elif last["was"] is None:
        m["houses"].pop(last["where"], None)
    else:
        m["houses"][last["where"]] = last["was"]
    return f"Undone: {last['text']}"


def in_words(state: Mapping[str, Any], where: str) -> list[str]:
    """What was made different in a building, a line each."""
    got, own = made(state, where), skerry_folk.floors(where)
    out = [
        f"Added at the top, floor {own + i + 1}: {r['name']}." for i, r in enumerate(got["rooms"])
    ]
    for n, row in sorted(got["floors"].items(), key=lambda x: int(x[0])):
        told = [f"furnished as {KINDS[row['kind']].lower()}"] if row.get("kind") else []
        told += [f"with {x['what']}" for x in row.get("more", [])]
        told += [
            f"without {x.split(':')[0] if x != '*' else 'its old things'}"
            for x in row.get("gone", [])
        ]
        told += [f"{k} changed" for k in ("wall", "base", "light") if k in row]
        out.append(f"Floor {int(n) + 1}: {', '.join(told)}.")
    return out
