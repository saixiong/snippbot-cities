"""Who lives and works in each building of Northhold, by name, and where they are at this hour.

A household shares a family name of its people (humans, dwarves, gnomes, snow elves), and each person keeps the
same name for good: the key is ``"<building>.<i>"``. Names come from the seed by hash. Standard library only.
"""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

from . import load_data
from . import northhold_trade as trade
from .northhold import HOUSE, HOUSES, PEOPLE, PLACE, TIERS, dice, spot_name

# Who of the books walks the streets, and on what errand: written from the drawing (lane life's `errands.ts`, by
# `tests/hold-life-walkers.test.ts`). ``id -> [kind, from, to, first hour, last hour, how late they go in, words]``.
WALKERS: dict[str, list[Any]] = load_data("northhold_walkers")
# How many are out by night, as a share: an errand is out while its ``late`` is under this (as ``abroad`` in errands.ts).
_ABROAD = ((0, 0.5), (3, 0.42), (6, 0.65), (8, 1.0), (20, 1.0), (23, 0.48), (24, 0.5))


def abroad(hour: float) -> float:
    h = hour % 24
    for (h0, a0), (h1, a1) in zip(_ABROAD, _ABROAD[1:], strict=False):
        if h <= h1:
            return a0 + (a1 - a0) * (h - h0) / (h1 - h0)
    return 0.5


def errand_of(person: str, hour: int) -> str | None:
    """What somebody of the books is out doing in the streets at this hour, in the drawing's words, or None."""
    w = WALKERS.get(person)
    if not w:
        return None
    first, last, late, words = w[3], w[4], w[5], w[6]
    h = hour % 24
    if not ((first <= h < last) or (first <= h + 24 < last)) or late >= abroad(h):
        return None
    return str(words)

FIRST = {
    "human": ("Aske", "Bera", "Corwen", "Dagny", "Edric", "Freya", "Gunnar", "Hild", "Ivo", "Jorun", "Kell", "Liv",
              "Magnus", "Nessa", "Osric", "Runa", "Sten", "Thora", "Ulf", "Wenna"),
    "dwarf": ("Bofrin", "Dagna", "Durr", "Fenna", "Gorm", "Hulda", "Ironna", "Kazdun", "Marga", "Nurd", "Orvi",
              "Rundis", "Skar", "Tova", "Brom", "Helda", "Grun", "Vigga", "Thrain", "Ostra"),
    "gnome": ("Bix", "Dimble", "Fenwick", "Gilly", "Hob", "Jinx", "Kipper", "Lumi", "Mossy", "Nim", "Pip", "Quill",
              "Rook", "Sprocket", "Tansy", "Wick", "Zib", "Fidget", "Nettle", "Bramble"),
    "elf": ("Aelith", "Brisa", "Caelum", "Daerin", "Eluvie", "Faelan", "Gwyneth", "Hesper", "Isolde", "Lirien",
            "Maelis", "Nyra", "Orinel", "Saelis", "Thalen", "Ysolde", "Veyra", "Rilith", "Sorin", "Iriel"),
}  # fmt: skip
FAMILY = {
    "human": ("Ashford", "Blackmere", "Coldbrook", "Dunmore", "Felling", "Greyhame", "Holloway", "Kettle",
              "Larkin", "Marrow", "Northey", "Pike", "Ridley", "Stannard", "Thorne", "Wade"),
    "dwarf": ("Anvilbrow", "Boulderhand", "Copperkettle", "Deepdelver", "Flintbeard", "Granitefist", "Hammerfall",
              "Ironsides", "Oakenshield", "Rockjaw", "Stonebelly", "Tinderhorn", "Underhill", "Coalbeard"),
    "gnome": ("Brassbottom", "Cogsworth", "Fiddlestick", "Gearwhistle", "Hobnob", "Nimblefoot", "Pebblepocket",
              "Quickspring", "Sparkwheel", "Tumbleknot", "Wobblecog", "Fizzlegear"),
    "elf": ("Frostwhisper", "Glimmerfall", "Icemantle", "Moonrime", "Silverfrond", "Snowveil", "Starglade",
            "Winterbloom", "Palethorn", "Rimeshade", "Clearbrook", "Hoarsong"),
}  # fmt: skip


def keeper_of(seed: int, where: str) -> str:
    """The name of whoever keeps a place that no citizen of the books keeps, of the place's own people."""
    folk = PLACE[where].get("folk", "human")
    folk = folk if folk in FIRST else "human"
    return f"{FIRST[folk][dice(seed, 'first', where, 0) % len(FIRST[folk])]} {FAMILY[folk][dice(seed, 'family', where) % len(FAMILY[folk])]}"


def name_of(seed: int, where: str, i: int) -> str:
    n = HOUSE[where]
    folk = HOUSES[n]["folk"] if HOUSES[n]["folk"] in FIRST else "human"
    first = FIRST[folk][dice(seed, "first", where, i) % len(FIRST[folk])]
    family = FAMILY[folk][dice(seed, "family", where) % len(FAMILY[folk])]
    return f"{first} {family}"


def _here(state: Mapping[str, Any], n: int, i: int) -> tuple[bool, str]:
    """Whether the i-th of a household is in at this hour, and what they do."""
    h = state["hour"] % 24
    r = state["trade"]["rows"][n]
    house = HOUSES[n]
    # Out in the streets on an errand one can see in the drawing: that is where they are.
    out = errand_of(f"{house['id']}.{i}", h)
    if out:
        return False, "is out: " + out[0].lower() + out[1:]
    works = i < trade.hands(n, r)
    if house["role"] != "home":
        if works and 7 <= h < 21:
            return True, f"works in the {trade.ROLE_WORDS[house['role']].split(' ', 1)[1]}"
        if h >= 21 or h < 7:
            # Over the shop: asleep in the small hours, else at the hearth or table of the rooms upstairs.
            return True, "sleeps upstairs" if (h >= 22 or h < 6) else at_home(state["seed"], house["id"], i, h) + " upstairs"
        return False, "is out"
    job = r["job"]
    if works and job and job != "purse":
        if job == "watch":
            on = (dice(state["seed"], "watch", house["id"], i) % 3) * 8
            if on <= h < on + 8:
                return False, "stands a watch at a gate"
            return True, "sleeps off a watch" if (h - on) % 24 < 16 else at_home(state["seed"], house["id"], i, h)
        if 7 <= h < 17:
            return False, f"works at {trade.JOB_WORDS.get(job, job)}"
    if h >= 22 or h < 6:
        return True, "sleeps"
    return True, at_home(state["seed"], house["id"], i, h)


# At home by day, everybody is at something the rooms show in every home: the hearth, the oven, the table, the bench
# by the window, the beds. What changes with the hour and the person, so a household isn't all doing one thing.
_AT_HOME = {
    "morning": ("lays the fire in the hearth", "bakes the day's bread at the oven", "fills the kettle and sets it on the fire",
                "airs the beds and sweeps the floor", "eats porridge at the table"),
    "day": ("cooks a stew over the hearth", "mends a coat on the bench by the window", "scrubs the table and the pots",
            "spins wool by the fire", "darns stockings by the window", "splits kindling by the hearth"),
    "evening": ("sets the table for supper", "eats supper at the table", "tells stories by the fire",
                "reads by the lamp at the table", "warms the beds with a pan of embers"),
}  # fmt: skip


def at_home(seed: int, where: str, i: int, hour: int) -> str:
    """What the i-th of a household does at home at this hour (by day; at night they sleep)."""
    part = "morning" if hour < 10 else "day" if hour < 17 else "evening"
    words = _AT_HOME[part]
    return words[dice(seed, "home", where, i, hour) % len(words)]


def inside(state: Mapping[str, Any], where: str) -> dict[str, Any]:
    """A building or place from the inside, with everybody tied to it."""
    from .northhold_days import where_is

    if where in PLACE:
        p = PLACE[where]
        people = [
            {"id": c["id"], "name": c["name"], "folk": c["folk"], "tie": "works", "what": c["job"],
             "here": where_is(state, c["id"]) == where, "citizen": True}
            for c in PEOPLE if c["work"] == where or c["after"] == where
        ]  # fmt: skip
        return {"id": where, "name": p["name"], "kind": "place", "role": where, "what": p["what"],
                "now": in_words(state, where), "owner": "the crown", "people": people, "tier": TIERS[p["tier"]]}  # fmt: skip
    n = HOUSE[where]
    h = HOUSES[n]
    r = state["trade"]["rows"][n]
    people = []
    for i in range(r["p"]):
        here, does = _here(state, n, i)
        people.append({"id": f"{where}.{i}", "name": name_of(state["seed"], where, i), "folk": h["folk"],
                       "tie": "lives" if i else ("owns" if h["role"] != "home" else "lives"), "what": does,
                       "here": here})  # fmt: skip
    b = trade.shown(state)[where]
    owner = trade.landlord(n)
    return {
        "id": where, "name": spot_name(where), "kind": trade.ROLE_WORDS[h["role"]], "role": h["role"],
        "what": b["stock"] or b["job"] or "", "now": in_words(state, where), "tier": TIERS[h["tier"]],
        "owner": name_of(state["seed"], HOUSES[owner]["id"], 0) if isinstance(owner, int) else "the Deep Purse",
        "people": people, "floors": h["floors"],
    }  # fmt: skip


_COUNT = ("no one", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve")


def _count(n: int) -> str:
    return _COUNT[n] if 0 <= n < len(_COUNT) else str(n)


def in_words(state: Mapping[str, Any], where: str) -> str:
    """What the panel and the chat say about a building now, in full sentences: who runs it, and what happens there."""
    if where in PLACE:
        from .northhold_days import place_now

        # Who keeps it: the citizen whose work it is, or the crown's own people in the castle's towers.
        master = next((c for c in PEOPLE if c["work"] == where), None)
        if master:
            who = f"{master['name']}, {master['job'][0].lower()}{master['job'][1:]}, keeps it."
        elif where.startswith("castle") or PLACE[where].get("part") == "castle":
            who = "The crown keeps it."
        else:
            who = f"{keeper_of(state['seed'], where)} keeps it for the city."
        return f"{who} {place_now(state, where)}"
    n = HOUSE[where]
    h = HOUSES[n]
    r = state["trade"]["rows"][n]
    b = trade.shown(state)[where]
    hour = state["hour"] % 24
    head = name_of(state["seed"], where, 0)
    many = r["p"]
    out: list[str] = []
    if h["role"] == "home":
        out.append(f"The home of {head}'s household, {_count(many)} in all." if many else "Nobody lives here now.")
        if many:
            here = sum(_here(state, n, i)[0] for i in range(many))
            out.append(
                "All of them are in." if here == many
                else "Nobody is in at this hour: they are at work or on errands." if not here
                else f"{_count(here).capitalize()} of them {'is' if here == 1 else 'are'} in; the others are at work or on errands."
            )  # fmt: skip
    elif h["role"] == "hall":
        out.append(f"{head} keeps it for the city." if many else "The crown keeps it for the city.")
        out.append("Its doors are open to anyone now." if 8 <= hour < 20 else "It is shut for the night; only the keeper is in.")
    else:
        owner = trade.landlord(n)
        lord = name_of(state["seed"], HOUSES[owner]["id"], 0) if isinstance(owner, int) else "the Deep Purse"
        out.append(f"{head} runs it on a lease from {lord}." if many else f"Nobody runs it now; it belongs to {lord}.")
        stock = f": on the shelf, {b['stock']}" if b["stock"] else ""
        out.append({"home": "It stands empty.", "open": f"It is open now{stock}.", "closed": "It is closed for the night.",
                    "shut": "It is shut: it waits for a loan.", "broken": "It is too worn to work in."}[b["is"]])  # fmt: skip
    if many and b["job"] and h["role"] == "home":
        out.append(f"They work at {b['job']}.")
    if r["h"] >= 1:
        out.append("They went short of food.")
    if r["k"] < 40:
        out.append("They are unhappy.")
    return " ".join(out)


def find(name: str) -> str:
    """A building or place by its name or id, for orders that name one."""
    text = name.strip().lower().removeprefix("the ")
    for p in PLACE.values():
        if text in (p["id"], p["name"].lower(), p["name"].lower().removeprefix("the ")):
            return str(p["id"])
    if text in HOUSE:
        return text
    return name
