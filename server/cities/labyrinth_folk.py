"""The people of Labyrinth: who lives in each home, where everybody is at an hour, and what they are doing there.

Every home has its household, named from its kindred's names, and each person has a floor, a part in the home's
craft and shift, and an errand one can see: at work, eating together, returning a knot to the home they owe, asleep
behind drawn petals, or humming at the Kindling. The named citizens (``data/labyrinth.json``) have a home, a craft,
a shift, friends, a debt (their home's cord) and a grudge. Everything is a function of the state and the hour.
Standard library and this package only.
"""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

from . import labyrinth as rules
from . import labyrinth_glim as glim
from . import labyrinth_moods as moods
from . import labyrinth_trade as trade
from . import load_data

FIRST: dict[str, list[str]] = rules.DATA["first"]
# What a craft does at work, and where: places of the rules, so the page can fly there.
WORK: dict[str, tuple[str, str]] = {
    "grower": ("binding a young vine across a gap", "ward"),
    "carver": ("carving fallen wood", "hands-1"),
    "teacher": ("teaching children to read bark", "seedhouse"),
    "keeper": ("walking the maze, keeping two ways open from every door", "stair"),
    "cook": ("stirring a pot as tall as a person", "kitchen"),
    "brewer": ("brewing honey and dream-tea", "barter-3"),
    "healer": ("mixing a bitter cure", "mending"),
    "bather": ("tending the pools", "steeps"),
    "bedkeeper": ("raking scraps into the mushroom beds", "steeping"),
    "fisher": ("fishing the dark water", "saucer"),
    "ferrier": ("poling a gondola of scraps down the root canal", "thirst"),
    "diver": ("clearing silt from the root mouths", "thirst"),
    "tender": ("laying soil at the roots", "thirst"),
    "weaver": ("feeding silk to a breathing loom", "looms"),
    "messenger": ("carrying a message across a bridge", "post"),
    "flyer": ("coaxing a velamoth to its perch", "elsewhere-0"),
}
AT_HOME = {
    "kitchen": "cooking", "hall": "talking over the day", "sleep": "asleep behind drawn petals", "work": "mending nets",
    "store": "counting jars", "terrace": "sunning beans", "deck": "watching the water", "nursery": "minding the little ones",
    "study": "reading bark", "bath": "in the bath", "loft": "asleep in the loft",
}  # fmt: skip
# What each of the drawing's places has on its levels, lowest first (``labyrinth_spots.json``).
LEVELS: dict[str, list[str]] = {r[0]: list(r[8]) for r in load_data("labyrinth_spots")}
# Every place the drawing has, by id: name, part of the city, line (the venues on the boughs have no rules of their own).
SPOTS: dict[str, list[Any]] = {r[0]: r for r in load_data("labyrinth_spots")}
assert set(WORK) == set(trade.CRAFTS)
assert all(where in rules.PLACE for _, where in WORK.values())


def members(n: int) -> list[dict[str, Any]]:
    """Who lives in home ``n``: names of the kindred, the first ``hands`` of them working age."""
    h = trade.HOMES[n]
    names = FIRST[h.kindred]
    k0 = trade._hash(h.id, "names")
    out, used = [], set()
    for i in range(trade.SIZE[n]):
        k = (k0 + i * 7) % len(names)
        while names[k] in used:
            k = (k + 1) % len(names)
        used.add(names[k])
        age = "grown" if i < trade.HANDS[n] else ("elder" if trade._hash(h.id, i, "age") % 3 == 0 else "child")
        out.append({"name": names[k], "age": age})
    return out


# Those outside the books (NPC_GUIDE section 4): two on every floor of every home, always in, so that no floor is
# ever empty. They earn nothing the trade counts; each has a line on who they are. The rooms lane draws everybody of a home
# who is in, on the floor that is said here (src/laby/rooms/people.ts), so the page and the rules agree.
KIN_PER_FLOOR = 2
KIN_LINES = (
    "Lodges here; isn't in the books, because the knot that would tie them was never tied.",
    "An aunt from another branch, who came for one season and stayed for eleven.",
    "Mends what breaks on this floor, and is paid in soup.",
    "Waits for a cord to be untied before taking up a craft of their own.",
    "Keeps the floor's lamps of glim and knows every creak of it.",
    "A cousin who lost a home in the wet years; the floor took them in.",
    "Too old for the shifts, too young to stop: sorts seeds and gossip.",
    "Learns the home's craft from the others, and is not counted until they can.",
)
BEDS = ("sleep", "loft")  # a nursery is minded through the night


def kin(n: int) -> list[dict[str, Any]]:
    """Those outside the books in home ``n``: KIN_PER_FLOOR for each floor, with a name the household doesn't use."""
    h = trade.HOMES[n]
    uses = h.uses or ("hall",)
    names = FIRST[h.kindred]
    used = {m["name"] for m in members(n)}
    k = trade._hash(h.id, "kin") % len(names)
    out = []
    for j in range(len(uses) * KIN_PER_FLOOR):
        for _ in range(len(names)):
            if names[k] not in used:
                break
            k = (k + 1) % len(names)
        name = names[k] if names[k] not in used else f"{names[k]} the younger"
        used.add(name)
        line = KIN_LINES[trade._hash(h.id, j, "line") % len(KIN_LINES)]
        out.append({"id": f"{h.id}/kin{j}", "name": name, "floor": j // KIN_PER_FLOOR, "line": line})
    return out


def _floor_for(uses: tuple[str, ...], want: tuple[str, ...], i: int) -> int:
    for k, u in enumerate(uses):
        if u in want:
            return k
    return i % max(1, len(uses))


def _sleeping(n: int, h: int) -> bool:
    return (8 <= h <= 14) if trade.SHIFT[n] == "night" else (h >= 23 or h <= 5)


def household(state: Mapping[str, Any], n: int) -> list[dict[str, Any]]:
    """Everybody of a home at this hour: name, what they do, on which floor, and whether they are out."""
    h, home, t = state["hour"] % 24, trade.HOMES[n], state["trade"]
    craft, uses = trade.CRAFT[n], home.uses or ("hall",)
    owed_to = trade.oldest(t, str(n))
    out = []
    for i, m in enumerate(members(n)):
        does, out_now, floor = "", False, _floor_for(uses, ("hall", "kitchen", "deck", "terrace"), i)
        if h == moods.DUSK:
            does = f"humming the note of {home.district.title()} until the light of the Kindling reaches them"
            out_now = m["age"] == "grown" and i == 0
        elif m["age"] == "grown" and trade.working(n, h):
            does, where = WORK[craft]
            does, out_now = f"{does} at {rules.spot_name(where)}", True
        elif h == trade.MEAL[trade.SHIFT[n]]:
            does = "eating together"
            floor = _floor_for(uses, ("kitchen", "hall", "table"), i)
        elif m["age"] == "grown" and i == 0 and h in trade.FREE[trade.SHIFT[n]] and owed_to is not None:
            does = f"returning a knot to {trade.HOMES[owed_to].name}"
            out_now = True
        elif _sleeping(n, h) or (m["age"] == "child" and (h >= 21 or h <= 6)):
            floor = _floor_for(uses, ("sleep", "loft"), i)
            does = AT_HOME.get(uses[floor], "asleep")
            if "asleep" not in does:
                does = "asleep"
        elif moods.DUSK < h <= 22 and "hall" in uses:
            # in the evening a home comes together in its hall
            floor = uses.index("hall")
            does = "playing" if m["age"] == "child" else AT_HOME["hall"]
        else:
            floor = (i + h) % len(uses)
            does = "playing" if m["age"] == "child" else AT_HOME.get(uses[floor], "at home")
            if does.startswith("asleep"):
                # awake on a floor of beds
                does = "keeping the floor"
        if glim.hushed(state) and not out_now and does not in ("asleep",) and m["age"] != "child":
            does += ", and worrying about the Hush"
        out.append({"name": m["name"], "age": m["age"], "does": does, "floor": floor, "out": out_now})
    for k in kin(n):
        use = uses[k["floor"]]
        if h == moods.DUSK:
            does = f"humming the note of {home.district.title()} on their floor"
        elif _sleeping(n, h) and use in BEDS:
            does = "asleep"
        else:
            # a floor without beds is kept by its two through the night as well
            does = AT_HOME.get(use, "keeping the floor")
            if does.startswith("asleep"):
                does = "keeping the floor"
        if glim.hushed(state) and does != "asleep":
            does += ", and worrying about the Hush"
        out.append({"id": k["id"], "name": k["name"], "age": "kin", "does": does, "floor": k["floor"], "out": False, "kin": True, "line": k["line"]})
    return out


def thin_floors(state: Mapping[str, Any], least: int = KIN_PER_FLOOR) -> list[tuple[str, int, int]]:
    """Floors of homes with fewer than ``least`` people in at this hour: (home, floor, how many). Should be none."""
    out = []
    for n, home in enumerate(trade.HOMES):
        uses = home.uses or ("hall",)
        count = [0] * len(uses)
        for p in household(state, n):
            if not p["out"]:
                count[p["floor"]] += 1
        out += [(home.id, f, c) for f, c in enumerate(count) if c < least]
    return out


def where_is(state: Mapping[str, Any], person_id: str) -> str:
    """Where a named citizen is at this hour: a place, or a home's id."""
    p = rules.PERSON[person_id]
    h, n = state["hour"] % 24, p["home_n"]
    shift = p["shift"] if p["shift"] != "either" else trade.SHIFT[n]
    hours = trade.DAY_HOURS if shift == "day" else trade.NIGHT_HOURS
    if h == moods.DUSK:
        return str(p["work"]) if p["work"] in glim.STATION_NAME else p["home"]
    if h in hours:
        return str(p["work"])
    if h == trade.MEAL[shift]:
        return "kitchen"
    owed = trade.oldest(state["trade"], str(n))
    if h in trade.FREE[shift] and owed is not None:
        return trade.HOMES[owed].id
    return str(p["home"])


def doing(state: Mapping[str, Any], person_id: str) -> str:
    p = rules.PERSON[person_id]
    at, h = where_is(state, person_id), state["hour"] % 24
    if h == moods.DUSK:
        return "humming at the Kindling"
    if at == p["work"]:
        return WORK[p["craft"]][0]
    if at == "kitchen":
        return "eating together"
    if at in trade.HOME and at != p["home"]:
        return f"returning a knot to {rules.spot_name(at)}"
    return "asleep" if _sleeping(p["home_n"], h) else "at home"


def cord_of(state: Mapping[str, Any], person_id: str) -> dict[str, Any]:
    n = rules.PERSON[person_id]["home_n"]
    t = state["trade"]
    to = trade.oldest(t, str(n))
    return {"owes": trade.owes(t, str(n)), "owed": t["owed"][n],
            "oldest": trade.HOMES[to].name if to is not None else ""}  # fmt: skip


def citizens_of(state: Mapping[str, Any], n: int) -> list[dict[str, Any]]:
    """The named citizens who live in home ``n``, as ``household`` has the others: in or out, on which floor and at what."""
    uses = trade.HOMES[n].uses or ("hall",)
    out = []
    for p in rules.PEOPLE:
        if p["home_n"] != n:
            continue
        does, away = doing(state, p["id"]), where_is(state, p["id"]) != p["home"]
        want = ("sleep", "loft") if does == "asleep" else ("hall", "kitchen", "deck", "terrace")
        out.append({"id": p["id"], "name": p["name"], "age": "grown", "does": does, "floor": _floor_for(uses, want, 0),
                    "out": away, "citizen": True, "craft": p["craft"]})  # fmt: skip
    return out


def crowds(state: Mapping[str, Any]) -> dict[str, int]:
    """How many are at work at each place this hour, besides the named citizens and visitors."""
    h = state["hour"] % 24
    out: dict[str, int] = {}
    if h == moods.DUSK:
        return out
    for craft, (_, where) in WORK.items():
        n = trade.AT_WORK[craft][h]
        if n:
            out[where] = out.get(where, 0) + n
    return out


def inside(state: Mapping[str, Any], where: str) -> dict[str, Any]:
    """A home or a place from the inside, with everybody in it now."""
    if where in trade.HOME:
        n = trade.HOME[where]
        home = trade.HOMES[n]
        known = [p["id"] for p in rules.PEOPLE if p["home"] == where]
        return {
            "id": where, "name": home.name, "what": home.line, "kindred": home.kindred, "form": home.form,
            "district": home.district, "floors": list(home.uses), "people": [*citizens_of(state, n), *household(state, n)],
            "home": trade.home_now(state, n), "citizens": known, "age": home.age,
        }  # fmt: skip
    if where not in rules.PLACE:
        # a venue on a bough or another of the drawing's places: its levels as drawn, and who is there
        r = SPOTS[where]
        here = [state["names"].get(w, w) for w, at in state["where"].items() if at == where]
        return {
            "id": where, "name": r[1], "what": r[9], "now": f"{r[1]}, {r[2]} of {r[3].capitalize()}.",
            "district": r[4], "floors": LEVELS.get(where, []), "citizens": [], "visitors": here,
            "crowd": crowds(state).get(where, 0),
        }  # fmt: skip
    place = rules.PLACE[where]
    named = [
        {"id": p["id"], "name": p["name"], "does": doing(state, p["id"])}
        for p in rules.PEOPLE if where_is(state, p["id"]) == where
    ]  # fmt: skip
    visitors = [state["names"].get(w, w) for w, at in state["where"].items() if at == where]
    return {
        "id": where, "name": place["name"], "what": place["what"], "now": rules.place_now(state, where),
        "floors": LEVELS.get(where, []),
        "citizens": named, "visitors": visitors, "crowd": crowds(state).get(where, 0),
    }  # fmt: skip


def in_words(state: Mapping[str, Any], where: str) -> str:
    """Who is there now, in a sentence or two, for the chat."""
    got = inside(state, where)
    if where in trade.HOME:
        home = got["home"]
        out = [p for p in got["people"] if p["out"]]
        inn = [p for p in got["people"] if not p["out"]]
        parts = [f"A {got['kindred']} home ({got['form']}) of {home['people']}, {home['craft']}s on the {home['shift']} shift."]
        if inn:
            parts.append("In: " + "; ".join(f"{p['name']} ({p['does']})" for p in inn) + ".")
        if out:
            parts.append("Out: " + "; ".join(f"{p['name']} ({p['does']})" for p in out) + ".")
        parts.append(f"Its cord: owes {home['owes']} knots, is owed {home['owed']}.")
        return " ".join(parts)
    parts = [got["now"]]
    if got["citizens"]:
        parts.append("Here: " + "; ".join(f"{c['name']} ({c['does']})" for c in got["citizens"]) + ".")
    if got["crowd"]:
        parts.append(f"About {got['crowd']} others are at work here.")
    return " ".join(parts)


def find(name: str) -> str:
    """The id of a place or a home by its name, or what was given."""
    key = name.strip().lower().removeprefix("the ")
    for p in rules.PLACES:
        if key in (p["id"], p["name"].lower().removeprefix("the ")):
            return str(p["id"])
    for h in trade.HOMES:
        if key in (h.id, h.name.lower()):
            return h.id
    return name.strip()
