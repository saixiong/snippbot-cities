"""Northhold: the fortress city cut into a frosty mountain. Its weather, its buildings and how a new city begins.

The rules of Northhold follow the method of High Skerry and Lavahold (``docs/world/tech-life.md``): the state is
one plain JSON dict, code decides everything, nothing is left to free chance (a hash of the seed and the question),
money only moves, and every need has a way back from nothing. The files import only earlier ones:

    northhold (this: weather, buildings, a new city) > northhold_trade (stocks, trades, money, the hour)
    > northhold_days (the hours in order, citizens, news) > northhold_acts (what a visitor can do)
    > northhold_rooms (changes asked for in the chat) > northhold_life (the city in a file)

Outside it snows; inside the crystal-lined walls it is mild, as long as the crystals are kept. Standard library
and this package only.
"""

from __future__ import annotations

import hashlib
from collections.abc import Mapping
from typing import Any

from . import load_data

DATA: dict[str, Any] = load_data("northhold")
TIERS: tuple[str, ...] = tuple(DATA["tiers"])
CLASSES: tuple[str, ...] = tuple(DATA["classes"])
PLACES: list[dict[str, Any]] = DATA["places"]
PLACE: dict[str, dict[str, Any]] = {p["id"]: p for p in PLACES}
PEOPLE: list[dict[str, Any]] = DATA["people"]
PERSON: dict[str, dict[str, Any]] = {p["id"]: p for p in PEOPLE}
MINES = ("deeplode", "coldvein", "starshaft")
VISITOR = "you"

# ── chance that isn't free ──


def dice(seed: int, *what: Any) -> int:
    """The same number for the same city and question, in every process."""
    key = " ".join(map(str, (seed, *what))).encode()
    return int.from_bytes(hashlib.blake2b(key, digest_size=4).digest(), "big")


# ── weather: outside it is winter; inside it is what the crystals make of it ──

WEATHER = ("clear", "cloud", "snow", "frost", "blizzard")
# Out of 100, by six-hour fronts: blizzard 7, frost 13, snow 25, cloud 25, clear 30.
SHARES = (("blizzard", 7), ("frost", 20), ("snow", 45), ("cloud", 70), ("clear", 100))
FRONT = 6  # hours a front stays; fronts turn at 3, 9, 15 and 21
QUIET = 30  # hours of a new city with clear skies, so that it can be seen as it is
AHEAD = (3, 6, 9, 12)
COLD = {"clear": 1, "cloud": 1, "snow": 2, "frost": 4, "blizzard": 3}  # what the crystals must drink against


def weather(state: Mapping[str, Any], ahead: int = 0) -> str:
    """What the sky does outside the walls, now or so many hours ahead: one of WEATHER. A sky that was asked for
    (``northhold_rooms``) holds for its hours."""
    hour = state["hour"] + ahead
    held = (state.get("made") or {}).get("sky")
    if held and held["from"] <= hour < held["until"]:
        return str(held["is"])
    if hour < QUIET:
        return "clear"
    n = dice(state["seed"], "front", (hour + 3) // FRONT) % 100
    return next(kind for kind, most in SHARES if n < most)


def coming(state: Mapping[str, Any]) -> list[dict[str, Any]]:
    return [{"in": n, "is": weather(state, n)} for n in AHEAD]


def warmth(state: Mapping[str, Any]) -> int:
    """How warm it is inside the walls, 0 to 100. 60 and more is mild; under 40 people feel the cold. The crystals
    draw the heat; the hot springs add to it; bitter frost outside leaves them less to draw."""
    t = state["trade"]
    crystals = t["crystals"]  # 0 to 100: how well the wall crystals are kept
    springs = t["flow"]  # 0 to 100: how much hot water runs
    return max(0, min(100, crystals * 7 // 10 + springs * 3 // 10 - 4 * COLD[weather(state)] + 8))


# ── great event ──

KINGSNIGHT = 7  # every seventh day, from 18 to 24: the great games in the Pit, the ball, boats with guests
KINGS_HOURS = (18, 24)


def kingsnight(state: Mapping[str, Any], hour: int | None = None) -> bool:
    h = state["hour"] if hour is None else hour
    return (h // 24) % KINGSNIGHT == KINGSNIGHT - 1 and KINGS_HOURS[0] <= h % 24 < KINGS_HOURS[1]


def next_kingsnight(state: Mapping[str, Any]) -> int:
    """The hour the next great event begins (now, if it is on)."""
    h = state["hour"]
    if kingsnight(state):
        return h - (h % 24 - KINGS_HOURS[0])
    day = h // 24
    first = day + (KINGSNIGHT - 1 - day % KINGSNIGHT)
    at = first * 24 + KINGS_HOURS[0]
    return at if at > h else at + 24 * KINGSNIGHT


# ── the buildings ──

ROLES = (
    "home", "tavern", "inn", "bakery", "stall", "smithy", "weaver", "forge", "cutter", "merchant", "eatery",
    "atelier", "hall",
)  # fmt: skip
# Of every hundred houses of a tier, so many have this trade; the rest are homes. Landmarks are halls.
SHARE: tuple[dict[str, int], ...] = (
    {"bakery": 7, "tavern": 6, "inn": 4, "stall": 9, "smithy": 6, "weaver": 4},
    {"bakery": 4, "eatery": 5, "stall": 6, "forge": 6, "cutter": 6, "weaver": 5, "merchant": 6},
    {"bakery": 5, "eatery": 10, "inn": 5, "atelier": 9, "merchant": 6},
)
LIKES: dict[str, tuple[str, ...]] = {  # who mostly keeps such a trade; others may too
    "smithy": ("dwarf",), "forge": ("dwarf", "human"), "cutter": ("elf",), "weaver": ("human", "elf"),
    "merchant": ("human", "gnome"), "atelier": ("elf", "gnome"), "tavern": ("human", "dwarf"),
    "inn": ("human",), "eatery": ("gnome", "human"), "bakery": (), "stall": ("gnome", "human"),
}  # fmt: skip
# Where the people of a home work, by tier: so many of every hundred homes.
JOBS: tuple[tuple[tuple[str, int], ...], ...] = (
    (("deeplode", 13), ("coldvein", 11), ("starshaft", 13), ("sorting", 15), ("yard", 13), ("wool", 9),
     ("goods", 13), ("springs", 7), ("watch", 6)),
    (("watch", 62), ("crystals", 16), ("exchange", 12), ("trolley", 10)),
    (("purse", 54), ("springs", 16), ("landing", 18), ("watch", 12)),
)  # fmt: skip
ROOM = (7, 6, 6)  # most people a house of a tier holds


def _houses() -> list[dict[str, Any]]:
    """Every building of the drawing's register (``src/hold/register.ts``, written to
    ``northhold_houses.json`` by ``dev/northhold-houses.mjs``) that isn't one of the named places, with its trade."""
    try:
        rows = load_data("northhold_houses")
    except FileNotFoundError:
        rows = []
    out = [
        {"id": r[0], "kind": r[1], "tier": int(r[2]), "folk": r[3], "floors": max(1, int(r[4]))}
        | ({"role": r[5]} if len(r) > 5 and r[5] in ROLES else {})
        | ({"name": r[6]} if len(r) > 6 and r[6] else {})
        for r in rows
        if r[1] != "place"
    ]
    # The trade of each building comes from lane rooms' table of names (``rooms/names.ts``), written into the file.
    # Only a register without it gets the rules' own shares.
    if any("role" in h for h in out):
        for h in out:
            h.setdefault("role", "hall" if h["kind"] == "landmark" else "home")
        return out
    for tier, share in enumerate(SHARE):
        mine = [h for h in out if h["tier"] == tier and h["kind"] == "house"]
        free = sorted(mine, key=lambda h: dice(0, "house", h["id"]))
        for role, per in share.items():
            want = round(len(mine) * per / 100)
            likes = LIKES.get(role, ())
            # Those of its people first; an inn wants a tall house.
            free.sort(key=lambda h: (h["folk"] not in likes, role == "inn" and -h["floors"]))
            for h in free[:want]:
                h["role"] = role
            free = free[want:]
    for h in out:
        h.setdefault("role", "hall" if h["kind"] == "landmark" else "home")
    return out


HOUSES: list[dict[str, Any]] = _houses()


def _keeps() -> None:
    """The castle's keeps and spires that the drawing opens by themselves (``castle-<keep>``) are part of the Cloven
    Keep for the rules: places of Northhead with the name the rooms table gives them."""
    try:
        rows = load_data("northhold_houses")
    except FileNotFoundError:
        return
    for r in rows:
        if r[1] == "place" and r[0] not in PLACE and str(r[0]).startswith("castle-"):
            p = {"id": r[0], "name": (r[6] if len(r) > 6 and r[6] else r[0]), "tier": 3,
                 "what": "A keep of the Cloven Keep, joined to the others by bridges.", "actions": [], "part": "castle"}
            PLACES.append(p)
            PLACE[p["id"]] = p


_keeps()
HOUSE: dict[str, int] = {h["id"]: n for n, h in enumerate(HOUSES)}


def _job(n: int, h: Mapping[str, Any]) -> str:
    if h["role"] != "home":
        return h["id"]
    if h["tier"] >= len(JOBS):
        return ""
    pick, total = dice(0, "job", h["id"]) % 100, 0
    for job, per in JOBS[h["tier"]]:
        total += per
        if pick < total:
            return job
    return JOBS[h["tier"]][-1][0]


def people_of(h: Mapping[str, Any]) -> int:
    """How many live there at the start."""
    tier, floors = h["tier"], h["floors"]
    if h["role"] == "hall":
        return 0
    base = 2 + floors
    return min(ROOM[min(tier, 2)], base - (dice(0, "few", h["id"]) % 2))


def spot_name(where: str) -> str:
    """A place's name, or a building's id when the names table of the drawing has none here."""
    if where in PLACE:
        return str(PLACE[where]["name"])
    if where in HOUSE:
        h = HOUSES[HOUSE[where]]
        if h.get("name"):
            return str(h["name"])
        return f"a {h['role']} in {TIERS[h['tier']]}" if h["role"] != "home" else f"a home in {TIERS[h['tier']]}"
    return where


def clock(state: Mapping[str, Any]) -> str:
    h = state["hour"]
    return f"day {h // 24 + 1}, {h % 24:02d}:00"


def fresh(seed: int = 7) -> dict[str, Any]:
    """A new city at midnight of its first day. ``northhold_trade.begin`` adds its trades."""
    from . import northhold_trade  # the next file down: it knows the stocks

    state: dict[str, Any] = {
        "seed": seed, "hour": 0, "where": {}, "names": {}, "bags": {}, "coin": {}, "last": {}, "passes": [],
        "cut": {}, "made": {},
    }  # fmt: skip
    northhold_trade.begin(state)
    return state
