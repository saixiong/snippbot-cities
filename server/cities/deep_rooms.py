"""What somebody asked to be made different in the city under the mountain: rooms, furnishings, paint, light, the
mountain's mood, and which machines stand still.

The page draws every building with its own rooms. What was asked for on top of that is kept in the city's own state
under ``made``: a few words for each building and floor, never a drawing. :func:`change` is the only way in. It takes
one order, checks all of it, and gives back the new state and a sentence about it, or raises :class:`TownError` with
the reason. Every change has a line in the log and can be undone, the last one first; then the city's state is what it
was, to the letter. No order reaches outside the city. Standard library and this package only.
"""

from __future__ import annotations

import colorsys
import copy
import math
import re
from collections.abc import Callable, Iterable, Mapping
from typing import Any

from . import TownError, clean_text, deep, deep_folk, filters, known_keys
from . import deep_lava as lava
from . import deep_mood as moods
from . import deep_trade as trade
from .deep import MACHINES, NAMES

# What a floor or an added room can be, and what it is called. `floors.ts` has the same list.
KINDS = {
    "hall": "Way in", "cookpit": "Cook pit", "den": "Den", "bunks": "Sleeping room",
    "nest": "Little ones' nest", "tinker": "Tinkering corner", "scrub": "Scrub room", "loft": "Loft",
    "mess": "Mess table", "larder": "Larder", "casks": "Cask cellar", "stock": "Stockroom",
    "bench": "Workbench room", "boiler": "Boiler room", "gears": "Gear room", "plans": "Plan room",
    "ledger": "Counting room", "sick": "Sick room", "drying": "Drying room", "trophy": "Trophy room",
    "armoury": "Armoury", "fungus": "Mushroom beds", "lodge": "Lodgers' hammocks",
    "landing": "Window seat", "lesson": "Lesson room", "scrolls": "Scroll room", "vault": "Vault",
    "drums": "Drum room", "lookout": "Lookout",
}  # fmt: skip
# Other words for them, so that somebody who asks for a library gets one.
_ALSO = {
    "library": "scrolls", "study": "scrolls", "reading room": "scrolls", "archive": "scrolls",
    "kitchen": "cookpit", "bedroom": "bunks", "bedrooms": "bunks", "living room": "den",
    "sitting room": "den", "lounge": "den", "nursery": "nest", "playroom": "nest",
    "children's room": "nest", "workshop": "bench", "workroom": "bench", "lab": "tinker",
    "laboratory": "tinker", "bathroom": "scrub", "washroom": "scrub", "bath": "scrub",
    "attic": "loft", "dining room": "mess", "canteen": "mess", "pantry": "larder",
    "cellar": "casks", "wine cellar": "casks", "storage": "stock", "storeroom": "stock",
    "engine room": "gears", "machine room": "gears", "office": "ledger", "treasury": "vault",
    "drawing office": "plans", "infirmary": "sick", "ward": "sick", "museum": "trophy",
    "weapon room": "armoury", "mushroom room": "fungus", "garden": "fungus", "greenhouse": "fungus",
    "dormitory": "lodge", "hammocks": "lodge", "nook": "landing", "classroom": "lesson",
    "school room": "lesson", "music room": "drums", "observatory": "lookout", "entrance": "hall",
}  # fmt: skip
# What can be put into a room. `gear.ts` draws each of them (`ADDED`).
THINGS = (
    "table", "small table", "chair", "armchair", "stool", "bench", "sofa", "bed", "hammock", "locker", "chest",
    "shelves", "desk", "workbench", "rug", "standing lamp", "potted mushroom", "mushroom bed", "barrel",
    "crates", "stove", "fire pit", "tub", "forge", "anvil", "gear stand", "weapon rack", "armour stand",
    "banner", "plan board", "drums", "gong", "bell", "spyglass", "crystal", "trophy",
)  # fmt: skip
_CALLED = {
    "bookshelf": "shelves", "bookshelves": "shelves", "bookcase": "shelves", "shelf": "shelves",
    "couch": "sofa", "settee": "sofa", "lamp": "standing lamp", "carpet": "rug", "cupboard": "locker",
    "wardrobe": "locker", "trunk": "chest", "plant": "potted mushroom", "mushroom": "potted mushroom",
    "flowers": "potted mushroom", "bathtub": "tub", "bath": "tub", "crate": "crates", "box": "crates",
    "boxes": "crates", "coffee table": "small table", "round table": "small table", "hearth": "fire pit",
    "fireplace": "fire pit", "oven": "stove", "telescope": "spyglass", "gears": "gear stand",
    "cogs": "gear stand", "flag": "banner", "drum": "drums", "armour": "armour stand",
    "armor": "armour stand", "swords": "weapon rack", "weapons": "weapon rack", "map": "plan board",
    "gem": "crystal", "cup": "trophy",
}  # fmt: skip
_NAMED = re.compile(r"[a-z][a-z' -]{0,38}[a-z]")  # what a thing on a floor can be called
BASES = ("planks", "slabs", "plates", "hides")
_UNDERFOOT = {
    "wood": "planks", "wooden": "planks", "boards": "planks", "stone": "slabs", "stones": "slabs",
    "tiles": "slabs", "metal": "plates", "iron": "plates", "steel": "plates", "fur": "hides",
    "furs": "hides", "skins": "hides", "leather": "hides",
}  # fmt: skip
COLOURS = {
    "white": "#e9e4d8", "bone": "#d8cbb0", "grey": "#85868c", "black": "#26262b", "soot": "#3a3735",
    "red": "#a33a2e", "rust": "#a0562f", "orange": "#d07a30", "ochre": "#c08f3c", "yellow": "#d8b23f",
    "gold": "#c79a35", "brass": "#b08d4a", "copper": "#b4694a", "moss": "#6d7f45", "green": "#4f8757",
    "teal": "#357f7c", "blue": "#44699c", "navy": "#2a3a5e", "purple": "#6d4f91", "pink": "#c97f93",
    "brown": "#6f4d33",
}  # fmt: skip
MOST_ROOMS = 3  # on one building
MOST_THINGS = 12  # put on one floor
MOST_HOUSES = 200
KEPT = 40  # changes that can be undone
NAME = 40
LONGEST = 48  # hours a mood that was asked for stays


def _fresh() -> dict[str, Any]:
    return {"houses": {}, "mood": None, "light": None, "shut": [], "log": [], "n": 0}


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
        "rooms": {k: len(h["rooms"]) for k, h in m["houses"].items() if h["rooms"]},
        "light": m["light"],
        "log": [{k: x[k] for k in ("n", "hour", "where", "text")} for x in reversed(m["log"])],
    }


def floors(state: Mapping[str, Any], where: str) -> int:
    """How many floors it has now, with the rooms that were added."""
    return deep_folk.floors(where) + len(made(state, where)["rooms"])


# ── reading an order ─────────────────────────────────────────────────


def _word(
    value: Any, what: str, known: Mapping[str, str] | Iterable[str], also: Mapping[str, str]
) -> str:
    """The one of ``known`` that somebody's word means."""
    said = re.sub(r"^(?:a|an|the|some) ", "", clean_text(value, what, NAME).lower())
    names = {v.lower(): k for k, v in known.items()} if isinstance(known, Mapping) else {}
    ids = tuple(known)
    for w in (said, said.removesuffix("s"), said.removesuffix("es"), f"{said}s"):
        for found in (w if w in ids else "", names.get(w, ""), also.get(w, "")):
            if found in ids and found:
                return found
    raise TownError(f"{what} can't be “{said}”. It can be: {', '.join(names or ids)}.", "unknown")


def _rgb(colour: str) -> tuple[int, ...]:
    return tuple(int(colour[i : i + 2], 16) for i in (1, 3, 5))


_SHADES = {"dark": 0, "deep": 0, "light": 255, "pale": 255}


def _shade(colour: str, to: int) -> str:
    return "#" + "".join(f"{round(v + (to - v) * 0.42):02x}" for v in _rgb(colour))


def _near(colour: str) -> str:
    """The word one would use for a colour. Its hue counts most: a very dark green is no black."""
    h, light, much = colorsys.rgb_to_hls(*(v / 255 for v in _rgb(colour)))
    if light > 0.93 and (much < 0.15 or light > 0.98):
        return "white"  # the palette's own white is a warm one, which counts as coloured
    best, least = "", math.inf
    for name, known in COLOURS.items():
        words = {name: known}
        if 0.3 < colorsys.rgb_to_hls(*(v / 255 for v in _rgb(known)))[1] < 0.75:
            words |= {f"{how} {name}": _shade(known, _SHADES[how]) for how in ("dark", "light")}
        for word, x in words.items():
            h2, light2, much2 = colorsys.rgb_to_hls(*(v / 255 for v in _rgb(x)))
            if (much < 0.15) != (much2 < 0.15):
                continue
            off = abs(h - h2)
            far = abs(light - light2) + (0 if much < 0.15 else 6 * min(off, 1 - off))
            if far < least:
                best, least = word, far
    return best


def _colour(value: Any) -> tuple[str, str]:
    """A colour, and the words for it: nobody wants to read #0b3d1e."""
    said = clean_text(value, "The colour", 20).lower().replace("gray", "grey")
    if said in COLOURS:
        return COLOURS[said], said
    if re.fullmatch(r"#[0-9a-f]{6}", said):
        return said, f"a shade near {_near(said)}"
    how, _, name = said.partition(" ")
    if how in _SHADES and name in COLOURS:
        return _shade(COLOURS[name], _SHADES[how]), said
    raise TownError(
        f"There is no colour “{said}” here. There is {', '.join(COLOURS)}, or each of them dark or light, or one like #a1b2c3.",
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


def _machine(value: Any) -> str:
    """The contraption somebody means. The beak over the hole counts as one."""
    said = clean_text(value, "The machine", 80).lower()
    if said in ("lip", "the lip", "beak", "the beak"):
        return "lip"
    if said in ("mountain", "all", "everything"):
        raise TownError("One machine at a time.")
    where = deep_folk.find(said)
    if where not in MACHINES:
        raise TownError(
            f"{deep.spot_name(where)} is no machine. There is: {', '.join(NAMES[m] for m in MACHINES)}.",
            "unknown",
        )
    return where


def _called(m: str) -> str:
    return "the beak over the hole" if m == "lip" else NAMES[m]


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
        return deep.spot_name(self.where)

    def floor(self) -> tuple[int, dict[str, Any], str]:
        """Which floor, counted from 0, what is different on it, and how one says it."""
        many = floors(self.s, self.where)
        n = int(_number(self.raw.get("floor"), "The floor", 1, many)) - 1
        row: dict[str, Any] = self.house()["floors"].setdefault(str(n), {})
        own = deep_folk.floors(self.where)
        at = f"in the {self.house()['rooms'][n - own]['name']}" if n >= own else f"on floor {n + 1}"
        return n, row, at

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
        house["floors"].pop(str(floors(self.s, self.where) - 1), None)  # the highest goes with it
        gone = house["rooms"].pop()
        return f"{gone['name']} was taken off {self.title()}."

    def furnish(self) -> str:
        n, row, at = self.floor()
        kind = _word(self.raw.get("kind"), "The room", KINDS, _ALSO)
        own = deep_folk.floors(self.where)
        if n >= own:
            room = self.house()["rooms"][n - own]
            if room["name"] == KINDS[room["kind"]]:
                room["name"] = KINDS[kind]
            room["kind"] = kind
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
        colour, words = {}, ""
        if self.raw.get("colour"):
            colour["colour"], words = _colour(self.raw["colour"])
        more += [{"id": f"t{self.m['n']}.{i}", "what": what} | colour for i in range(many)]
        shade = words.startswith("a shade")
        said = _count(many, what if shade or not words else f"{words} {what}")
        return f"Added {said}{f', in {words},' if shade else ''} {at} of {self.title()}."

    def take_thing(self) -> str:
        """What was added goes first, then what the city had there. ``all`` empties the floor."""
        _, row, at = self.floor()
        if str(self.raw.get("what", "")).strip().lower() in ("all", "everything"):
            row["gone"], row["more"] = ["*"], []
            return f"Everything was cleared away {at} of {self.title()}."
        more = row.get("more", [])
        there: dict[str, int] = {}
        if self.there is None:  # nobody told what the city has there: only what was added is known
            for x in more:
                there[x["what"]] = there.get(x["what"], 0) + 1
        else:
            # The words come from the page, and are told on: none that nobody may say here.
            there = {
                k: n for k, n in self.there.items()
                if n > 0 and _NAMED.fullmatch(k) and not filters.unsayable(k)
            }  # fmt: skip
        try:
            what = _word(self.raw.get("what"), "The thing", tuple(there), _CALLED)
        except TownError:
            said = clean_text(self.raw.get("what"), "The thing", NAME)
            if self.there is None:
                raise TownError(
                    f"What stands {at} of {self.title()} is only known while it is on the screen, open. Only what was"
                    " added can be taken from here, or everything.", "not_seen",
                ) from None  # fmt: skip
            names = ", ".join(_count(n, k) for k, n in there.items()) or "nothing"
            raise TownError(f"There is no “{said}” {at}. There is: {names}.", "not_there") from None
        have = there[what]
        every = str(self.raw.get("count", 1)).strip().lower() == "all"
        many = have if every else int(_number(self.raw.get("count", 1), "How many", 1, 20))
        if many > have:
            raise TownError(
                f"There {'is' if have == 1 else 'are'} only {_count(have, what)} {at}.", "not_there"
            )
        mine = [x for x in more if x["what"] == what][-many:]
        row["more"] = [x for x in more if x not in mine]
        if (left := many - len(mine)) and "*" not in row.get("gone", []):
            # So many of that name, from the first on. The page knows which stand there.
            had = {k: int(n) for k, n in (x.rsplit(":", 1) for x in row.get("gone", []))}
            had[what] = min(99, had.get(what, 0) + left)
            row["gone"] = [f"{k}:{n}" for k, n in sorted(had.items())]
        return (
            f"Took away {'every ' + what if every else _count(many, what)} {at} of {self.title()}."
        )

    def paint(self) -> str:
        """The walls, what one walks on, and how light it is, on one floor or on all."""
        new: dict[str, Any] = {}
        told = []
        if self.raw.get("walls"):
            new["wall"], words = _colour(self.raw["walls"])
            told.append(f"walls {'in ' if words.startswith('a shade') else ''}{words}")
        if self.raw.get("base"):
            new["base"] = _word(self.raw["base"], "The floor", BASES, _UNDERFOOT)
            told.append(f"a floor of {new['base']}")
        if self.raw.get("light") is not None:
            new["light"] = _number(self.raw["light"], "The light", 0.4, 1.8, whole=False)
            how = "dimmed" if new["light"] < 1 else "brighter" if new["light"] > 1 else "as it was"
            told.append(f"light {how}")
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
    def mood(self) -> str:
        kind = str(self.raw.get("mood", "")).strip().lower()
        kind = {"quiet": "calm", "earthquake": "quake", "storm": "closed", "fog": "gas"}.get(kind, kind)  # fmt: skip
        if kind in ("own", "normal", "natural"):
            self.m["mood"] = None
            return "The mountain has its own moods again. " + moods.in_words(self.s)
        if kind not in moods.KINDS:
            raise TownError(
                f"The mountain can be {', '.join(moods.KINDS)}, or its own again.", "unknown"
            )
        hours = int(_number(self.raw.get("hours", 6), "The hours", 1, LONGEST))
        self.m["mood"] = {"is": kind, "from": self.s["hour"], "until": self.s["hour"] + hours}
        return f"{moods.in_words(self.s)} It stays so for {'an hour' if hours == 1 else f'{hours} hours'}."

    def light(self) -> str:
        said = str(self.raw.get("hour", "")).strip().lower()
        if said in ("own", "city", "normal"):
            self.m["light"] = None
            return "The light is that of the city's own hour again."
        named = {"dawn": 6.5, "morning": 9, "noon": 12, "day": 12, "afternoon": 15.5, "sunset": 18.4,
                 "dusk": 19.2, "evening": 19.2, "night": 23, "midnight": 0}  # fmt: skip
        hour = named[said] if said in named else _number(self.raw.get("hour"), "The hour", 0, 24, whole=False)  # fmt: skip
        self.m["light"] = float(hour) % 24
        minutes = round(self.m["light"] * 60) % 1440
        return f"The city is lit as at {minutes // 60:02d}:{minutes % 60:02d}. Its clock goes on as before."

    def shut(self) -> str:
        """Stands until it is started by an order again: no keeper touches it."""
        m = self.where
        if m in lava.shut_by(self.s):
            raise TownError(f"Nothing moves at {_called(m)} already.", "same")
        self.m["shut"] = sorted([*self.m["shut"], m])
        ends = "Both arms go dark" if m == "lip" else MACHINES[m]["stops"]
        return f"{_called(m)[0].upper()}{_called(m)[1:]} was shut. {ends}."

    def start(self) -> str:
        m = self.where
        if m not in lava.shut_by(self.s):
            broken = m in self.s["trade"]["broken"]
            raise TownError(
                f"Nobody shut {_called(m)}." + (" It is broken, and wants mending." if broken else ""), "same"
            )  # fmt: skip
        self.m["shut"] = [x for x in self.m["shut"] if x != m]
        self.s["shut"] = {k: v for k, v in self.s["shut"].items() if k != m}
        said = f"{_called(m)[0].upper()}{_called(m)[1:]} was let go again."
        if m in MACHINES and not lava.runs(self.s, m):
            return f"{said} It doesn't run yet. {trade.why(self.s, m)}"
        # What was seen before the order says otherwise, and whoever gave it would tell that.
        return f"{said} {deep.lava_now(self.s)}"


_COUNT = ("no", "one", "two", "three", "four", "five", "six")


def _count(n: int, what: str) -> str:
    some = what.endswith("s") and not what.endswith("ss")
    if n == 1:
        return what if some else f"{'an' if what[0] in 'aeiou' else 'a'} {what}"
    ends = "" if some else "es" if what.endswith(("ch", "x", "ss")) else "s"
    return f"{_COUNT[n] if n < len(_COUNT) else n} {what}{ends}"


_FIELDS = {
    "add_room": ("kind", "name"), "take_room": (), "furnish": ("floor", "kind"),
    "add_thing": ("floor", "what", "count", "colour"), "take_thing": ("floor", "what", "count"),
    "paint": ("floor", "walls", "base", "light"), "mood": ("mood", "hours"), "light": ("hour",),
    "shut": (), "start": (),
}  # fmt: skip
ORDERS = (*_FIELDS, "undo")
_CITYWIDE = ("mood", "light")
_LEVERS = ("shut", "start")


def _trimmed(m: dict[str, Any]) -> None:
    """Nothing is kept of floors and buildings that are as the city has them."""
    for where, house in list(m["houses"].items()):
        house["floors"] = {
            n: kept
            for n, row in house["floors"].items()
            if (kept := {k: v for k, v in row.items() if v})
        }
        if not house["rooms"] and not house["floors"]:
            del m["houses"][where]


def _as_is(s: Mapping[str, Any], do: str, where: str) -> Any:
    """The part of the city that an order can change."""
    m = s["made"]
    if do in _LEVERS:
        return {"made": m["shut"], "place": {k: v for k, v in s["shut"].items() if k == where}}
    return m[do] if do in _CITYWIDE else m["houses"].get(where)


def change(
    state: Mapping[str, Any], order: Any, there: Mapping[str, int] | None = None
) -> tuple[dict[str, Any], str]:
    """Carries out one order: ``{"do": "add_room", "where": "helm", "kind": "scrolls"}``. ``there`` is how many of
    each thing stand on that floor now, if somebody sees it: the city's own furnishings are only known to the page
    that draws them."""
    if not isinstance(order, dict) or order.get("do") not in ORDERS:
        raise TownError(f"An order is one of {', '.join(ORDERS)}.", "unknown")
    do = order["do"]
    s = copy.copy(dict(state))
    s["made"] = m = copy.deepcopy(_of(state))
    if do == "undo":
        known_keys(order, ("do",), "This")
        return s, _undo(s)
    here = () if do in _CITYWIDE else ("where",)
    known_keys(order, ("do", *here, *_FIELDS[do]), "This")
    m["n"] += 1
    it = _Order(s, order, there)
    if do in _LEVERS:
        it.where = _machine(order.get("where"))
    elif here:
        it.where = deep_folk.find(clean_text(order.get("where"), "The building", 80))
    was = copy.deepcopy(_as_is(s, do, it.where))
    act: Callable[[], str] = getattr(it, do)
    text = act()
    _trimmed(m)
    if was == _as_is(s, do, it.where):
        raise TownError("It is like that already.", "same")
    where = "highpot" if it.where == "lip" else it.where
    m["log"] = [
        *m["log"], {"n": m["n"], "hour": s["hour"], "do": do, "where": where, "was": was, "text": text}
    ][-KEPT:]  # fmt: skip
    return s, text


def _undo(s: dict[str, Any]) -> str:
    m = s["made"]
    if not m["log"]:
        raise TownError("There is nothing to undo.", "nothing")
    last = m["log"].pop()
    if last["do"] in _LEVERS:
        # Every other machine that was shut or let go in the meantime is somebody else's.
        m["shut"] = last["was"]["made"]
        if last["do"] == "start":
            s["shut"] = {**last["was"]["place"], **s["shut"]}
    elif last["do"] in _CITYWIDE:
        m[last["do"]] = last["was"]
    elif last["was"] is None:
        m["houses"].pop(last["where"], None)
    else:
        m["houses"][last["where"]] = last["was"]
    m["n"] = last["n"] - 1
    if m == _fresh():  # nothing was ever changed, as far as anybody can tell
        del s["made"]
    return f"Undone: {last['text']}"


def in_words(state: Mapping[str, Any], where: str) -> list[str]:
    """What was made different in a building, a line each."""
    got, own = made(state, where), deep_folk.floors(where)
    out = [f"Added at the top, floor {own + i + 1}: {r['name']}." for i, r in enumerate(got["rooms"])]  # fmt: skip
    for n, row in sorted(got["floors"].items(), key=lambda x: int(x[0])):
        told = [f"furnished as {KINDS[row['kind']].lower()}"] if row.get("kind") else []
        told += [f"with {x['what']}" for x in row.get("more", [])]
        told += [f"without {'its old things' if x == '*' else x.split(':')[0]}" for x in row.get("gone", [])]  # fmt: skip
        told += [f"{k} changed" for k in ("wall", "base", "light") if k in row]
        out.append(f"Floor {int(n) + 1}: {', '.join(told)}.")
    if where in MACHINES and where in _of(state)["shut"]:
        out.append("It was shut by an order, and stays so.")
    return out


assert set(_ALSO.values()) <= set(KINDS) and set(_CALLED.values()) <= set(THINGS)
