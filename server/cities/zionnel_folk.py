"""Who lives in Zionnel, where everybody is at an hour, and what a place looks like from the inside.

The named citizens and creatures come from ``data/zionnel.json``: each has a home, a job, a shift, friends and a
grudge. The households are the drawn city's real homes (``zionnel.REAL``, written from the drawing's register): their
names, floors and who is on which floor at every hour come from there, so the page's panel says what the drawing shows.
Every floor has two or more people at every hour, each doing something with a thing that is there: in a home the
floor's own people of the drawing; at a stop, a skin and a place the floor's own of these rules (``kin``), four on each
floor of the great places. Where a citizen is follows from the hour and the job's shift, so nobody is in two places.
Standard library and this package.
"""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

from . import zionnel as z
from .zionnel_sky import dice

PEOPLE: tuple[dict[str, Any], ...] = tuple(z.DATA["people"])
PERSON: dict[str, dict[str, Any]] = {p["id"]: p for p in PEOPLE}
CREATURES: tuple[dict[str, Any], ...] = tuple(z.DATA["creatures"])
CREATURE: dict[str, dict[str, Any]] = {c["id"]: c for c in CREATURES}
PLACES: tuple[dict[str, Any], ...] = tuple(z.DATA["places"])
PLACE: dict[str, dict[str, Any]] = {p["id"]: p for p in PLACES}
FAMILIES: tuple[str, ...] = tuple(z.DATA["families"])
FIRSTS: tuple[str, ...] = tuple(z.DATA["firsts"])
SUPPER = (19, 21)  # when those off work eat at the Long Table


def home_id(i: int) -> str:
    return z.HOME_IDS[i]


def home_of(where: str) -> int | None:
    """The household of a home id, or None (also for a place of the register, which has no household)."""
    return z.HOME_AT.get(where)


def family(i: int) -> str:
    return str(z.REAL_AT[z.HOME_IDS[i]]["name"])


def home_name(i: int) -> str:
    return str(z.REAL_AT[z.HOME_IDS[i]]["name"])


def members(i: int) -> list[str]:
    return [str(p["name"]) for p in z._lives(z.REAL_AT[z.HOME_IDS[i]])]  # noqa: SLF001


def known(where: str) -> bool:
    return where in z.STOP or where in PLACE or where in z.SKIN or where in z.REAL_AT


def name_of(where: str) -> str:
    if where in z.STOP:
        return str(z.STOP[where]["name"])
    if where in PLACE:
        return str(PLACE[where]["name"])
    if where in z.SKIN:
        return z.SKINS[z.SKIN[where]][1]
    if where in z.REAL_AT:
        return str(z.REAL_AT[where]["name"])
    return {"fog": "the top of the fog", "home": "home"}.get(where, where)


_CALLED: dict[str, str] = {}
for _k in (*z.STOP, *PLACE, *z.SKIN):
    _CALLED[name_of(_k).lower().removeprefix("the ")] = _k
    _CALLED[_k] = _k


def find(words: str) -> str:
    """The id of a place, stop, skin or home, by its name or id. Unknown words stay as they are."""
    w = words.strip().lower().removeprefix("the ")
    return _CALLED.get(w, words.strip())


def _shift(p: Mapping[str, Any]) -> list[int]:
    shifts = z.JOBS[p["job"]]["shifts"]
    return list(shifts[PEOPLE.index(p) % len(shifts)])  # type: ignore[arg-type]


def _job_place(state: Mapping[str, Any], job: str, n: int) -> str:
    at = z.JOBS[job]["at"]
    if at in z.STOP or at == "fog":
        return str(at)
    if at in ("skins", "anchors"):
        return z.SKINS[(state["hour"] + n * 5) % len(z.SKINS)][0]
    if at == "cables":  # at the worst cable, on its mast
        worst = max(z.LEGS, key=lambda g: state["legs"][g["id"]]["wear"])
        return str(worst["from"])
    return "hesitation" if "hesitation" in PLACE else "vermeil"


def where_is(state: Mapping[str, Any], who: str) -> str:
    """Where a citizen or creature is now."""
    if who in CREATURE:
        return str(CREATURE[who]["perch"])
    p = PERSON[who]
    h = state["hour"] % 24
    if z._on(_shift(p), h):  # noqa: SLF001 - one rule for households and citizens
        return _job_place(state, p["job"], PEOPLE.index(p))
    if SUPPER[0] <= h < SUPPER[1]:
        return "table"
    return "home"


def doing(state: Mapping[str, Any], who: str) -> str:
    if who in CREATURE:
        return str(CREATURE[who]["habit"])
    at = where_is(state, who)
    if at == "table":
        return "eating at the Long Table"
    if at == "home":
        return "asleep at home" if not 6 <= state["hour"] % 24 < 22 else "at home"
    return str(z.JOBS[PERSON[who]["job"]]["does"])


def here(state: Mapping[str, Any], where: str) -> list[str]:
    return [p["id"] for p in PEOPLE if where_is(state, p["id"]) == where] + [
        c["id"] for c in CREATURES if c["perch"] == where
    ]


def citizens(state: Mapping[str, Any]) -> list[dict[str, Any]]:
    """The named citizens as the page shows them. Nothing hidden is in it."""
    return [
        {
            "id": p["id"], "name": p["name"], "calling": p["calling"], "job": p["job"], "home": p["home"],
            "friends": p["friends"], "grudge": p["grudge"], "look": p["look"], "shift": _shift(p),
            "at": where_is(state, p["id"]), "does": doing(state, p["id"]),
        }
        for p in PEOPLE
    ] + [
        {"id": c["id"], "name": c["name"], "kind": c["kind"], "at": c["perch"], "does": c["habit"],
         "grudge": c["grudge"]}
        for c in CREATURES
    ]  # fmt: skip


def _named(state: Mapping[str, Any], where: str) -> list[dict[str, Any]]:
    out = []
    for who in here(state, where):
        name = PERSON[who]["name"] if who in PERSON else f"{CREATURE[who]['name']}, a {CREATURE[who]['kind'].lower()}"
        out.append({"name": name, "does": doing(state, who), "out": False})
    return out


# ── the floor's own people (NPC_GUIDE section 4) ─────────────────────
GREAT_SKINS = ("vermeil", "bellyful", "cousin", "asa", "hush", "apron", "thunder")
"""What the floor's own do where the drawing has no house with people of its own (the Shell Exchange, the Long Table,
the skins and the places): four jobs by day and four by night, each its own and written for that floor (reviews 9, 10).
The other stops' houses are drawn, and their panel lists who the drawing has there."""
KIN_WORK: dict[str, tuple[tuple[str, str, str, str], tuple[str, str, str, str]]] = {
    "The silent floor": (
        ("setting the bidders' benches in straight rows", "chalking today's opening price on the board",
         "carrying round the water jug between bids", "practising a very small raised eyebrow"),
        ("sweeping shell grit from under the benches", "asleep upright on the back bench",
         "counting the benches twice to be sure", "rehearsing tomorrow's prices to the empty benches")),
    "The tally loft": (
        ("adding up the tally boards column by column", "copying yesterday's sales into the ledger",
         "clicking through the abacus for the third time", "sharpening a stub of chalk with a knife"),
        ("checking the ledger against the boards by lamplight", "dozing with their head on the ledger",
         "wiping the tally boards clean for morning", "keeping the loft lamp trimmed")),
    "The coin vault": (
        ("threading shell coin onto the strings, fifty to a string", "weighing a string of coin against the brass weight",
         "oiling the vault's three locks", "writing the count on the vault door's slate"),
        ("sitting with their back against the vault door", "asleep on the coin chests, a key round the neck",
         "walking the vault with a shuttered lantern", "counting the strings again, quietly")),
    "The table on the rib": (
        ("wiping the Long Table down from end to end", "laying out the bread baskets",
         "straightening the benches along the rib", "lighting the candles in their shell cups"),
        ("scraping wax off the table", "asleep on the bench at the table's far end",
         "keeping a pot of broth warm for anyone who comes late", "shaking crumbs off the cloths over the rail")),
    "The servers' walk": (
        ("pushing the plate trolley along the walk", "trimming the lamps along the walk",
         "sweeping the walk with a long broom", "tying a loose length of the railing"),
        ("stacking the trolleys at the walk's end", "dozing on an upturned crate",
         "mopping up a spilt jug of fog tea", "keeping the walk lamps lit")),
    "The stranger's seat": (
        ("plumping the stranger's cushion", "filling the stranger's bowl from the pot",
         "feeding the little brazier by the seat", "polishing the seat's brass plate"),
        ("keeping the stranger's seat warm by the brazier", "asleep in the chair beside the seat",
         "reheating the stranger's bowl, just in case", "watching the stair for a late guest")),
    "On the skin": (
        ("tightening a guy rope at the hide's rim", "patching a worn spot on the hide",
         "turning the tuning winch a quarter turn", "chalking the day's stalls on the hide"),
        ("walking the hide's rim with a lantern", "asleep on a coil of rope by the winch",
         "listening to the hide hum in the night wind", "sitting by the winch, keeping it from slipping")),
    "Under the skin": (
        ("checking the goods slung in the nets", "mending a rope rib with a marlinspike",
         "sorting the hide patches by colour", "hauling a net of sacks up to the hide"),
        ("swinging gently in a hammock between the ribs", "asleep with one hand on a net",
         "re-tying a knot that slipped at dusk", "counting the slung sacks by lamplight")),
    "vermeil": (
        ("sweeping between the market stalls", "lacing up a torn awning",
         "tuning the news drum's skin", "testing the market scales with the brass weights"),
        ("watching the shut stalls with a lantern", "asleep under a stall's counter",
         "drumming the night's news softly", "chasing a fog-cat out of the fish stall")),
    "apron": (
        ("chalking fresh landing marks on the ground", "trimming the landing lamps",
         "writing the ferries' times on the board", "coiling tether ropes at the posts"),
        ("lighting the landing lamps for a night ferry", "asleep in the shelter by the posts",
         "waving a lantern to a skydray coming in", "rubbing down a tired ferry dragon")),
    "skull": (
        ("raking the fighting skin smooth", "sweeping the lowest tier",
         "oiling the gate's great hinges", "counting the seat tokens into a box"),
        ("walking the tiers with a lantern", "asleep in the ticket booth",
         "trimming the lamps in the eye sockets", "patching a scuff in the fighting skin")),
    "hush": (
        ("warming stones for the cots", "making up a cot with fresh straw",
         "sorting bottles on the healers' shelves", "rocking a basket of new hatchlings"),
        ("sitting up with the newly hatched", "asleep on a cot by the door",
         "turning the warm stones", "humming to a hatchling that won't settle")),
    "hesitation": (
        ("rolling ballast along the rail by the plumb line", "reading the plumb line and calling it out",
         "writing the morning's weights in the Book of Weights", "greasing the ballast rails"),
        ("watching the plumb line through the night", "asleep beside the Book of Weights",
         "nudging a ballast cart a hand's width", "noting a sway in the Book of Weights")),
}
_DEFAULT_WORK = (
    ("sweeping the floor", "filling the lamps with oil", "mending a stool", "oiling the door's hinges"),
    ("keeping the lamp lit", "asleep on a bench by the wall", "checking the door is barred", "dozing in a chair by the stair"),
)
_KIN_WHO = (
    "Lodges here and isn't in the books, because the form is lost.",
    "Keeps this floor day and night, in turns.",
    "Sleeps here between shifts; nobody remembers hiring them.",
    "A cousin of somebody's who came for one Burning and stayed.",
)


def kin_many(where: str) -> int:
    """Two of the floor's own on each floor; four in the great places (the stops, the places, the great skins)."""
    return 4 if where in z.STOP or where in PLACE or where in GREAT_SKINS else 2


def kin(where: str, floor: int, floor_name: str, hour: int) -> list[dict[str, Any]]:
    """The floor's own people of a stop, skin or place: always in, each with a thing that is there."""
    night = not 6 <= hour < 21
    day, dark = KIN_WORK.get(where if where in PLACE and where not in z.SKIN else floor_name) or KIN_WORK.get(floor_name) or _DEFAULT_WORK
    out = []
    for n in range(kin_many(where)):
        name = f"{FIRSTS[dice(0, 'kin', where, floor, n) % len(FIRSTS)]} {FAMILIES[dice(0, 'kinfam', where, floor, n) % len(FAMILIES)]}"
        # each a job of their own, turning with the hour so the same person isn't always at the same thing
        k = (n + hour // 4) % 4
        does = dark[k] if night else day[k]
        out.append({"id": f"kin.{where}.{floor}.{n}", "name": name, "does": does,
                    "who": _KIN_WHO[dice(0, "kinwho", where, floor, n) % len(_KIN_WHO)], "out": False})  # fmt: skip
    return out


_B62 = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"


def _real_inside(state: Mapping[str, Any], where: str) -> list[dict[str, Any]]:
    """A home of the drawing: its floors and who is on each at this hour, as the drawing has them."""
    h = z.REAL_AT[where]
    hour = state["hour"] % 24
    acts = z.REAL["acts"]
    floors: list[dict[str, Any]] = [{"name": f["name"], "use": f["use"], "people": []} for f in h["floors"]]
    i = home_of(where)
    on = i is not None and z._on(z.JOBS[z.HOMES[i][0]]["shifts"][z.HOMES[i][4]], hour)  # noqa: SLF001
    for p in h["people"]:
        at = p["day"][hour * 4 : hour * 4 + 4]
        if at == "----":
            continue
        f, a, t = int(at[0], 36), at[1], at[2:]
        things = h["floors"][f]["things"]
        k = -1 if t == "--" else _B62.find(t[0]) * 62 + _B62.find(t[1])
        verbs = z.REAL.get("verbs", {})
        does = f"{verbs.get(things[k], acts[a][0])} the {things[k]}" if 0 <= k < len(things) else acts[a][1]
        # Two on a floor never do the same (review 9): a second at the same thing does something more with it.
        said = [x["does"].split(",")[0] for x in floors[f]["people"]]
        extra = z.REAL.get("more", {}).get(things[k]) if 0 <= k < len(things) else None
        extra = extra or acts[a][2]  # the thing's own extras (a bather floats, never mends a sock), else the act's
        if (twice := said.count(does)) and extra:
            does = f"{does}, {extra[(twice - 1) % len(extra)]}"
        floors[f]["people"].append({"name": p["name"], "does": does, "out": False})
    if i is not None:  # who is drawn out of the house: at work on their shift, or out in the city
        home = {x["name"] for f in floors for x in f["people"]}
        for name in members(i):
            if name not in home:
                floors[0]["people"].append({"name": name, "does": z.JOBS[z.HOMES[i][0]]["does"] if on else "out in the city", "out": True})
                on = False  # one earner
    return floors


def note_of(state: Mapping[str, Any], i: int) -> str:
    """How a skin rings now."""
    t, cut = state["skins"][i]
    return (
        "sagging: a cable is cut" if cut else "rings its proper note" if abs(t - z.TUNE) <= 6
        else "rings flat" if t < z.TUNE else "rings sharp"
    )  # fmt: skip


def _purse_words(n: int) -> str:
    return "has no coin at all" if n <= 0 else "is short of coin" if n < 10 else (
        "gets by" if n < 40 else "is comfortable")  # fmt: skip


_AS_WELL = ("while humming", "talking about the fog", "with a child watching", "slowly and carefully", "in a hurry",
            "arguing about the price of rope", "with a cup of broth to hand", "telling a joke", "half asleep", "whistling",
            "with a dragon feather in their hat", "for the third time today")  # fmt: skip


def _distinct(got: dict[str, Any]) -> dict[str, Any]:
    """Two on a floor never do the same (review 9): whoever repeats another's words does it their own way."""
    for f in got["floors"]:
        seen: set[str] = set()
        for k, p in enumerate(f["people"]):
            does, n = p["does"], 0
            while does in seen:
                a, b = _AS_WELL[(k + n) % len(_AS_WELL)], _AS_WELL[(k * 5 + n * 7 + 3) % len(_AS_WELL)]
                does = f"{p['does']}, {a}" if n < len(_AS_WELL) else f"{p['does']}, {a}, {b}"
                n += 1
            seen.add(does)
            p["does"] = does
    return got


def inside(state: Mapping[str, Any], where: str) -> dict[str, Any]:
    """A stop, place, skin or home from the inside: its floors, and who is on each (each doing a thing of their own)."""
    return _distinct(_inside(state, where))


def _inside(state: Mapping[str, Any], where: str) -> dict[str, Any]:
    """A stop, place, skin or home from the inside: its floors, and who is on each."""
    h = state["hour"] % 24
    if where in z.STOP:
        st = z.STOP[where]
        n = z.hands(state, st["job"], h)
        calling = z.CALLINGS[z.JOBS[st["job"]]["calling"]]["name"].lower()
        crew = [{"name": f"{n} {calling}", "does": z.JOBS[st["job"]]["does"], "out": False}] if n else []
        named = _named(state, where)
        # The stop's house in the drawing (homes.ts `stop:<id>`): its people on each floor are who the page shows there.
        house = f"stop:{where}"
        drawn = _real_inside(state, house) if house in z.REAL_AT else []
        floors = []
        for k, (name, use) in enumerate(st["floors"]):
            own = drawn[k]["people"] if len(drawn) == len(st["floors"]) else kin(where, k, name, h)
            floors.append({"name": name, "use": use, "people": own + ((named + crew) if k == 0 else [])})
        return {"id": where, "name": st["name"], "what": st["what"], "now": z.stop_words(state, where),
                "floors": floors}  # fmt: skip
    if where in z.SKIN:  # some skins are places as well: Old Vermeil is the market
        i = z.SKIN[where]
        sid, name, use = z.SKINS[i]
        note = note_of(state, i)
        what = PLACE[where]["what"] if where in PLACE else f"The shed skin of {name}, stretched for {use}."
        return {"id": where, "name": name, "what": what, "now": f"{name} {note}.", "note": note,
                "floors": [{"name": "On the skin", "use": use,
                            "people": kin(where, 0, "On the skin", h) + _named(state, where)},
                           {"name": "Under the skin", "use": "Ribs of rope, patches and goods slung in nets",
                            "people": kin(where, 1, "Under the skin", h)}]}  # fmt: skip
    if where in PLACE:
        p = PLACE[where]
        return {"id": where, "name": p["name"], "what": p["what"], "now": p["what"],
                "floors": [{"name": p["name"], "use": p["what"],
                            "people": kin(where, 0, p["name"], h) + _named(state, where)}]}  # fmt: skip
    if where not in z.REAL_AT:
        raise KeyError(where)
    real = z.REAL_AT[where]
    floors = _real_inside(state, where)
    i = home_of(where)
    if i is None:  # a place of the register (no household): its keepers and who comes in
        return {"id": where, "name": real["name"], "what": f"{real['name']}, a {real['build']} of the {real['calling']}s.",
                "now": "Open." if any(p for f in floors for p in f["people"]) else "Shut.", "floors": floors}  # fmt: skip
    job, calling, look, n, shift = z.HOMES[i]
    purse, hungry, content = state["homes"][i][:3]
    built = z.CALLINGS[look]["home"]
    return {
        "id": where, "name": home_name(i),
        "what": f"A household of {z.CALLINGS[calling]['name'].lower()} in {built}"
                + ("" if look == calling else f", built for {z.CALLINGS[look]['name'].lower()}") + ".",
        "now": f"The household {_purse_words(purse)}" + (" and went short of plates." if hungry else "."),
        "floors": floors,
        "content": content,
    }  # fmt: skip


def in_words(state: Mapping[str, Any], where: str) -> str:
    got = inside(state, where)
    folk = [p["name"] for f in got["floors"] for p in f["people"]]
    return f"{got['now']} People there: {', '.join(folk) if folk else 'nobody just now'}."
