"""The economy of return: what the homes of Labyrinth make, eat and owe each other, hour by hour.

There is no coin. A favor ties a knot in two cords, the giver's and the taker's, and returning it unties both
(``tie``, ``untie``). Every home eats once a day, uses up goods, bathes, and in its free hours goes out to return the
oldest knot on its cord: it helps at the home it owes, whose craft then gets the extra hands ("whoever has eaten
stirs"). So knots are worked off, not paid, and cords stay as long as a home is needed.

The chain is closed: sun > glim > light and lift > gardens and workshops > food and goods > scraps > mushroom beds >
soil > roots > glim. ``labyrinth_glim`` is the first half, this file the second, and the roots it feeds decide how
much the Thirst drinks tomorrow. Each link here can be closed by an order as well (``LINKS``): what hangs on it gets
less, and when it opens the city finds its way back, because every stock has a way back from nothing that needs none
of the things that ran out (fish need no glim, wood falls by itself, roots are fed before gardens).

Homes and their kindreds are the drawing's (``labyrinth_homes.json``, written by ``dev/labyrinth-register.mjs``).
What a home does follows from its kindred and a hash of its id. Standard library and this package only.
"""

from __future__ import annotations

import hashlib
from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any

from . import labyrinth_glim as glim
from . import labyrinth_moods as moods
from . import load_data

LINKS: dict[str, str] = {
    "work": "The gardens and workshops",
    "use": "The saving of scraps",
    "chutes": "The scrap chutes down to the mushroom beds",
    "beds": "The mushroom beds",
    "mulch": "The feeding of the roots",
}


@dataclass(frozen=True)
class Home:
    id: str
    name: str
    kindred: str
    form: str
    district: str
    x: float
    y: float
    z: float
    uses: tuple[str, ...]
    line: str
    age: int


HOMES: tuple[Home, ...] = tuple(
    Home(r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], tuple(r[8]), r[9], r[10])
    for r in load_data("labyrinth_homes")
)
HOME: dict[str, int] = {h.id: n for n, h in enumerate(HOMES)}
KINDREDS = ("bole", "cap", "reed", "skein")
LAYERS = ("underglow", "roots", "walks", "caps", "boughs", "crown")
_LAYER_FROM = ((8, "underglow"), (30, "roots"), (70, "walks"), (130, "caps"), (290, "boughs"), (10_000, "crown"))


def layer_at(y: float) -> str:
    return next(name for most, name in _LAYER_FROM if y < most)


# ── what each kindred does: craft, its share of the kindred's homes, and which shift keeps it ──
CRAFTS: dict[str, tuple[str, int, str]] = {
    # craft: (kindred, share of a hundred, "day" | "night" | "either")
    "grower": ("bole", 40, "day"), "carver": ("bole", 20, "either"), "teacher": ("bole", 15, "day"),
    "keeper": ("bole", 25, "either"),
    "cook": ("cap", 35, "either"), "brewer": ("cap", 15, "either"), "healer": ("cap", 15, "either"),
    "bather": ("cap", 10, "either"), "bedkeeper": ("cap", 25, "either"),
    "fisher": ("reed", 40, "night"), "ferrier": ("reed", 25, "either"), "diver": ("reed", 15, "day"),
    "tender": ("reed", 20, "night"),
    "weaver": ("skein", 45, "day"), "messenger": ("skein", 30, "either"), "flyer": ("skein", 25, "either"),
}  # fmt: skip
SIZES = {"bole": (3, 6), "cap": (3, 7), "reed": (2, 5), "skein": (2, 4)}
DAY_HOURS = (7, 8, 9, 10, 11, 13, 14, 15, 16, 17)
NIGHT_HOURS = (19, 20, 21, 22, 23, 1, 2, 3, 4, 5)
MEAL = {"day": 19, "night": 7}  # a day's food, eaten together
FREE = {"day": (6, 12, 21), "night": (0, 9, 15)}  # hours a hand can go out to return a knot; 18 is for the Kindling


def _hash(*what: Any) -> int:
    """Of the home itself, not of the city: the same home is a weaver in every city that is begun."""
    key = " ".join(map(str, what)).encode()
    return int.from_bytes(hashlib.blake2b(key, digest_size=4).digest(), "big")


def _craft(h: Home) -> str:
    n = _hash(h.id, "craft") % 100
    for craft, (kin, share, _) in CRAFTS.items():
        if kin != h.kindred:
            continue
        if n < share:
            return craft
        n -= share
    raise AssertionError(h.kindred)


def _shift(h: Home, craft: str) -> str:
    keeps = CRAFTS[craft][2]
    if keeps != "either":
        return keeps
    return "night" if _hash(h.id, "shift") % 2 else "day"


CRAFT: tuple[str, ...] = tuple(_craft(h) for h in HOMES)
SHIFT: tuple[str, ...] = tuple(_shift(h, c) for h, c in zip(HOMES, CRAFT, strict=True))
SIZE: tuple[int, ...] = tuple(
    SIZES[h.kindred][0] + _hash(h.id, "size") % (SIZES[h.kindred][1] - SIZES[h.kindred][0] + 1) for h in HOMES
)
HANDS: tuple[int, ...] = tuple((n + 1) // 2 for n in SIZE)
LAYER: tuple[str, ...] = tuple(layer_at(h.y) for h in HOMES)
PEOPLE = sum(SIZE)


def working(n: int, hour: int) -> bool:
    return hour % 24 in (DAY_HOURS if SHIFT[n] == "day" else NIGHT_HOURS)


def _hands_by_hour() -> dict[str, list[int]]:
    out = {c: [0] * 24 for c in CRAFTS}
    for n, c in enumerate(CRAFT):
        for h in DAY_HOURS if SHIFT[n] == "day" else NIGHT_HOURS:
            out[c][h] += HANDS[n]
    return out


AT_WORK = _hands_by_hour()  # craft -> hands at work in each hour of the day
OF_CRAFT: dict[str, tuple[int, ...]] = {c: tuple(n for n, x in enumerate(CRAFT) if x == c) for c in CRAFTS}
MEALS_AT: dict[int, tuple[int, ...]] = {
    h: tuple(n for n in range(len(HOMES)) if MEAL[SHIFT[n]] == h) for h in set(MEAL.values())
}
OUT_AT: dict[int, tuple[int, ...]] = {
    h: tuple(n for n in range(len(HOMES)) if h in FREE[SHIFT[n]]) for h in {x for f in FREE.values() for x in f}
}

# ── rates, an hour for each hand at work ──
GROW = 1.0  # harvest from the gardens
FISH = 0.6  # harvest from the dark water: needs no glim, no soil, no lift
MUSHROOM = 0.45  # harvest from the beds, when they are full
COOK = 2.0  # harvest a cook can turn into food
KITCHEN = 0.5  # more food from each harvest when the Kitchen of a Hundred Hands has its glim
BREW = 0.25  # goods (teas, honey, perfume) from half as much harvest
HEAL = 0.2  # goods (medicines) from half as much harvest
WEAVE = 0.3  # silk, rope and sails, with the looms fed
CARVE = 1.0  # goods from as much fallen wood
CARRY = {"ferrier": 8, "flyer": 10, "messenger": 4}  # scraps carried down to the beds
BATHS = 3  # homes a bath keeper can see to
MULCH = 3  # soil a tender lays at the roots
DIVE = 0.007  # mouths cleared of silt
KEEP = 0.001  # ways kept open
GARDEN_SOIL = 0.2  # soil a grower spreads in an hour
HELP = 0.5  # what a hand that returns a knot adds to the craft of the home it owes

# ── how much things hold, and how they go off ──
MOST = {"harvest": 6000, "food": 6000, "goods": 6000, "scraps": 4000, "beds": 4000, "soil": 1500, "wood": 3000}
SPOIL = {"harvest": 0.003, "food": 0.002, "goods": 0.0002}  # an hour, of what is kept; it goes to the scraps
ROT = 40  # hours for the beds to give a part of what they hold as soil
ROOT_DECAY = 0.0008  # of the roots, an hour: the Tree drinks, and its roots age
LITTER = 150  # soil from fallen leaves in a day: the way back for the roots that needs no scraps
ROOT_COST = 200  # soil for a point of root
SILT = 0.04  # of the mouths, an hour
WAYS_WEAR = 0.05  # an hour
SCRAP = 0.2  # of every food eaten
WORN = 0.5  # of every good used up
TWIGS = 60  # wood that falls by itself in a day
LIMB = 1_200  # wood from a great limb that comes down
LIMB_DAYS = 40  # about once in so many days
GOODS_KEEP = 2_000  # the rest can go to the rim when a ship is in
SHIP_DAY = 2  # of the week
SHIP_TAKES = 1_200
IMPORTS = {"iron": 100, "glass": 200, "salt": 60, "gems": 400, "crystals": 150}  # goods sent out for one
IMPORTS_MOST = 60
CORD_LONG = 30  # knots a home may owe before the city counts it as bound
RETURNS = 3  # knots a hand can return in a day
CORD_EASY = 6  # a home keeps so many knots on its cord without hurrying: a bare cord is not admired
FORAGE = 90  # of a hundred: a hungry home that goes into the forest comes back with enough
HUSH_ASKING = 85  # of a hundred: in the Hush, plants and animals say no more often
ASKING = 92  # and otherwise


def fresh(seed: int) -> dict[str, Any]:
    """The homes and their stores as on an ordinary evening: a little in every store, every cord a few knots long."""
    rows = [[0, 70, 1 + _hash(h.id, "goods") % 2, _hash(h.id, "bath") % 2, _hash(h.id, "fun") % 2] for h in HOMES]
    t: dict[str, Any] = {
        "harvest": 3000.0, "food": 4000.0, "goods": 2500.0, "scraps": 600.0, "beds": 1800.0, "soil": 1200.0,
        "wood": 800.0, "ways": 92.0, "skill": 1.0,
        "imports": {"iron": 20, "glass": 8, "salt": 30, "gems": 4, "crystals": 12},
        "homes": rows, "cords": {}, "owed": [0] * len(HOMES), "knots": 0, "bound": [0] * len(HOMES),
        "helping": {}, "helped": {}, "today": _new_day(), "days": [], "exported": 0, "limbs": 0, "mourning": -1,
    }  # fmt: skip
    # Every home owes a knot or two from yesterday to homes a little further on in the list, so nobody owes back the
    # home that owes it, and no cord is bare at the start.
    for n in range(len(HOMES)):
        for k in range(1 + _hash(seed, n, "knots") % 2):
            tie(t, str(n), (n + 1 + k * 3 + _hash(seed, n, k, "to") % 3) % len(HOMES))
    return t


def _new_day() -> dict[str, Any]:
    return {"harvest": 0.0, "food": 0.0, "goods": 0.0, "eaten": 0, "raw": 0, "hungry": 0, "tied": 0, "untied": 0,
            "baths": 0, "fun": 0, "carried": 0.0, "mulched": 0.0, "bathroom": 0, "funroom": 0, "woven": 0.0,
            "foraged": 0, "travel": 100}  # fmt: skip


# ── cords ──
def tie(t: dict[str, Any], taker: str, giver: int) -> None:
    """A favor: a knot in the taker's cord (it owes) and in the giver's (it is owed). ``taker`` is a home's number as
    text, or a visitor."""
    if taker == str(giver):
        return
    mine = t["cords"].setdefault(taker, {})
    # A knot the giver owes the taker is untied instead: the favor returns it.
    back = t["cords"].get(str(giver), {})
    if taker.isdigit() and back.get(taker):
        _drop(t, str(giver), taker)
        return
    mine[str(giver)] = mine.get(str(giver), 0) + 1
    t["owed"][giver] += 1
    t["knots"] += 1
    t["today"]["tied"] += 1


def _drop(t: dict[str, Any], debtor: str, creditor: str) -> None:
    cord = t["cords"][debtor]
    cord[creditor] -= 1
    if not cord[creditor]:
        del cord[creditor]
    if not cord:
        del t["cords"][debtor]
    t["owed"][int(creditor)] -= 1
    t["knots"] -= 1
    t["today"]["untied"] += 1


def owes(t: Mapping[str, Any], who: str) -> int:
    return sum(t["cords"].get(who, {}).values())


def oldest(t: Mapping[str, Any], who: str) -> int | None:
    """The home a debtor goes to first: the knot tied longest ago (dicts keep the order of the first knot)."""
    cord = t["cords"].get(who)
    return int(next(iter(cord))) if cord else None


def untie(t: dict[str, Any], who: str) -> int | None:
    """``who`` returns its oldest knot; the home it owed gets a helping hand. Gives that home, or None."""
    to = oldest(t, who)
    if to is None:
        return None
    _drop(t, who, str(to))
    t["helping"][CRAFT[to]] = t["helping"].get(CRAFT[to], 0) + HELP
    return to


def books_right(t: Mapping[str, Any]) -> bool:
    """Every knot is in two cords: as many owed as owing."""
    owing = sum(sum(c.values()) for c in t["cords"].values())
    return owing == sum(t["owed"]) == t["knots"]


# ── the hour ──
def _giver(state: Mapping[str, Any], craft: str, n: int) -> int:
    """Who does a home this favor today: one of the homes of that craft, the same for a day."""
    homes = OF_CRAFT[craft] or tuple(range(len(HOMES)))
    return homes[_hash(state["seed"], n, craft, state["hour"] // 24) % len(homes)]


def _put(t: dict[str, Any], what: str, n: float) -> float:
    """Into a store; what doesn't fit isn't made. Gives what went in."""
    room = MOST[what] - t[what]
    n = max(0.0, min(n, room))
    t[what] += n
    return n


def _take(t: dict[str, Any], what: str, n: float) -> float:
    n = max(0.0, min(n, t[what]))
    t[what] -= n
    return n


def asking(state: Mapping[str, Any]) -> int:
    """Of a hundred times a palm is rested on a plant or an animal, how often the answer is yes."""
    return HUSH_ASKING if glim.hushed(state) else ASKING


LATE = {7, 8, 19, 20}  # the first hours of the two shifts, which only the Slow Choir announces


def _hands(state: Mapping[str, Any], craft: str, h: int) -> float:
    """Hands at work in a craft this hour. Without the Slow Choir's song nobody knows the hour, and every shift
    begins two hours late."""
    if h in LATE and glim.power(state, "choir") < 20:
        return state["trade"]["helped"].get(craft, 0)
    return AT_WORK[craft][h] + state["trade"]["helped"].get(craft, 0)


def hour(state: dict[str, Any]) -> list[dict[str, Any]]:
    """One hour of the homes, after the loop has had its hour. Changes ``state['trade']`` in place and gives the news
    worth telling."""
    t, h, cut, news = state["trade"], state["hour"] % 24, glim.closed(state), []
    if h == 0:
        _midnight(state, news)
    # Who came to help last hour works this hour.
    t["helped"], t["helping"] = t["helping"], {}
    lift = glim.lift_power(state) / 100
    yes = asking(state) / 100
    skill = t["skill"]
    work = "work" not in cut
    # Gardens: the lifting tendrils carry the water up; soil makes them richer; bloom more so.
    if work:
        hands = _hands(state, "grower", h)
        soil = _take(t, "soil", hands * GARDEN_SOIL) / max(1e-9, hands * GARDEN_SOIL) if hands else 0
        seeds = 0.5 + 0.5 * glim.power(state, "seedhouse") / 100
        bloom = 1.15 if "bloom" in moods.day_moods(state) else 1.0
        got = hands * GROW * (0.5 + 0.5 * lift) * (0.7 + 0.3 * soil) * seeds * bloom * yes * skill
        _put(t, "harvest", got)
        t["today"]["harvest"] += got
    # The dark water: fish ask nothing of the Tree.
    fish = _hands(state, "fisher", h) * FISH * yes
    _put(t, "harvest", fish)
    t["today"]["harvest"] += fish
    # The beds: mushrooms, and the scraps that come down the chutes.
    full = min(1.0, t["beds"] / 1500)
    if "beds" not in cut:
        caps = _hands(state, "bedkeeper", h) * MUSHROOM * full * yes
        _put(t, "harvest", caps)
        t["today"]["harvest"] += caps
    if "chutes" not in cut:
        carry = sum(_hands(state, c, h) * k for c, k in CARRY.items() if not (c == "flyer" and _moult(state)))
        moved = _put(t, "beds", _take(t, "scraps", carry * (0.5 + 0.5 * lift)))
        t["today"]["carried"] += moved
    if "beds" not in cut:
        turners = min(1.0, (AT_WORK["bedkeeper"][h] + 1) / 30)
        rot = t["beds"] / ROT * (0.5 + 0.5 * turners) * (2 if "spores" in moods.day_moods(state) else 1)
        _put(t, "soil", _take(t, "beds", rot))
    # The roots are fed before the gardens get any more: the Tree first.
    roots = state["glim"]["roots"]
    if "mulch" not in cut:
        hands = _hands(state, "tender", h) + (AT_WORK["keeper"][(h + 12) % 24] if glim.hushed(state) else 0)
        want = max(0.0, (100 - roots) * ROOT_COST)
        laid = _take(t, "soil", min(hands * MULCH, want))
        state["glim"]["roots"] = min(100.0, roots + laid / ROOT_COST)
        t["today"]["mulched"] += laid
    state["glim"]["roots"] = max(0.0, state["glim"]["roots"] * (1 - ROOT_DECAY))
    g = state["glim"]
    # Divers and the tenders of the Thirst clear the root mouths; in the Hush the fishers who are off help them.
    clearing = _hands(state, "diver", h) + _hands(state, "tender", h)
    if glim.hushed(state):
        clearing += AT_WORK["fisher"][(h + 12) % 24]
    g["mouths"] = min(100.0, max(0.0, g["mouths"] - SILT + clearing * DIVE))
    t["ways"] = min(100.0, max(0.0, t["ways"] - WAYS_WEAR + _hands(state, "keeper", h) * KEEP))
    # Kitchens: food from harvest, more of it with the Kitchen's glim.
    if work:
        kitchen = 1.0 + KITCHEN * glim.power(state, "kitchen") / 100
        # Only as much as fits: without the Kitchen's glim the same food takes more harvest.
        cooked = _take(t, "harvest", min(_hands(state, "cook", h) * COOK, (MOST["food"] - t["food"]) / kitchen))
        t["today"]["food"] += _put(t, "food", cooked * kitchen)
        # Workshops.
        tools = 0.8 + 0.2 * (t["imports"]["iron"] > 0)
        # Teas and medicines only from what the kitchens won't need: food first.
        spare = max(0.0, t["harvest"] - PEOPLE / 2)
        brew = _take(t, "harvest", min(spare, _hands(state, "brewer", h) * BREW / 2)) * 2
        heal = _take(t, "harvest", min(max(0.0, spare - brew / 2), _hands(state, "healer", h) * HEAL / 2)) * 2
        looms = 0.3 + 0.7 * glim.power(state, "looms") / 100
        weave = _hands(state, "weaver", h) * WEAVE * looms * yes * tools
        carve = _take(t, "wood", _hands(state, "carver", h) * CARVE) * tools
        made = (brew + heal + weave + carve) * skill
        _put(t, "goods", made)
        t["today"]["goods"] += made
        t["today"]["woven"] += weave
    # What is kept goes off a little, into the scraps; salt keeps food longer.
    for what, part in SPOIL.items():
        part *= 0.5 if what == "food" and t["imports"]["salt"] > 0 else 1
        gone = t[what] * part
        t[what] -= gone
        _scraps(state, gone)
    _meals(state, h)
    if h == 12:
        t["today"]["travel"] = round(100 * travel(state))
    _out(state, h, news)
    if h == 12 and (state["hour"] // 24) % 7 == SHIP_DAY:
        _ship(state, news)
    return news


def _moult(state: Mapping[str, Any]) -> bool:
    return "moult" in moods.day_moods(state)


def _scraps(state: dict[str, Any], n: float) -> None:
    """Scraps are saved for the beds, unless their saving is closed: then they go into the water and are lost."""
    t = state["trade"]
    if "use" not in glim.closed(state):
        _put(t, "scraps", n)


def _meals(state: dict[str, Any], h: int) -> None:
    """A day's food for every home whose hour this is: cooked if there is, raw harvest if not."""
    t = state["trade"]
    for n in MEALS_AT.get(h, ()):
        row, size = t["homes"][n], SIZE[n]
        if t["food"] >= size:
            t["food"] -= size
            tie(t, str(n), _giver(state, "cook", n))
            row[0] = 0
            t["today"]["eaten"] += size
        elif t["harvest"] >= size:
            t["harvest"] -= size
            tie(t, str(n), _giver(state, "grower" if n % 2 else "fisher", n))
            row[0] = 0
            t["today"]["raw"] += size
        elif row[0] or _hash(state["seed"], n, state["hour"] // 24, "forage") % 100 < FORAGE * asking(state) // 100:
            # The way back from an empty larder that needs nothing of the city: the forest itself. And a home that went
            # hungry yesterday doesn't again: its neighbours carry soup across, and a knot goes into its cord.
            if row[0]:
                tie(t, str(n), (n + 1) % len(HOMES))
            row[0] = 0
            t["today"]["foraged"] += size
            continue
        else:
            row[0] += 1
            t["today"]["hungry"] += 1
            continue
        _scraps(state, size * SCRAP)
        # Goods are used up now and then, and a new one is asked for.
        if _hash(state["seed"], n, state["hour"] // 24, "wear") % 3 == 0 and row[2] > 0:
            row[2] -= 1
            _scraps(state, WORN)
        if row[2] == 0 and t["goods"] >= 1:
            t["goods"] -= 1
            row[2] = 1
            maker = ("weaver", "carver", "brewer", "healer")[_hash(n, state["hour"] // 24) % 4]
            tie(t, str(n), _giver(state, maker, n))
        # A bath every other day, where there is a bath keeper free and the Steeps have their glim.
        row[3] += 1
        if row[3] >= 2 and t["today"]["baths"] < t["today"]["bathroom"]:
            row[3] = 0
            t["today"]["baths"] += 1
            tie(t, str(n), _giver(state, "bather", n))
        row[4] += 1
        if row[4] >= 2 and t["today"]["fun"] < t["today"]["funroom"]:
            row[4] = 0
            t["today"]["fun"] += 1


def travel(state: Mapping[str, Any]) -> float:
    """How far a hand gets on an errand: the ways kept, the creepers fed, the velamoths flying, the rain."""
    t = state["trade"]
    # The creepers carry people along the busy ways, the great lifts of the Laddering between the layers.
    lifts = min(glim.lift_power(state), glim.power(state, "laddering")) / 100
    part = min(1.0, t["ways"] / 80) * (0.6 + 0.4 * lifts)
    if _moult(state):
        part *= 0.8
    if moods.raining(state):
        part *= 0.85
    return part


def _out(state: dict[str, Any], h: int, news: list[dict[str, Any]]) -> None:
    """Hands with a free hour go to return the oldest knot on their home's cord."""
    t = state["trade"]
    far = travel(state)
    day = state["hour"] // 24
    for n in OUT_AT.get(h, ()):
        if str(n) not in t["cords"]:
            continue
        # Three free hours a day: each hand returns a knot in each, as far as the ways let it.
        go = HANDS[n] * RETURNS * far / 3
        many = int(go) + (_hash(state["seed"], n, day, h, "go") % 1000 < (go % 1) * 1000)
        # A few knots are kept on purpose: they are what ties a home to its neighbours.
        many = min(many, max(0, owes(t, str(n)) - CORD_EASY))
        for _ in range(many):
            if untie(t, str(n)) is None:
                break


def _ship(state: dict[str, Any], news: list[dict[str, Any]]) -> None:
    """A ship from another city lies at the rim; the velamoths bring its goods in and take the city's out. Not in the
    Hush, when nothing leaves the valley, nor in the moult, when nothing flies."""
    t = state["trade"]
    if glim.hushed(state) or _moult(state) or t["goods"] <= GOODS_KEEP:
        return
    sent = min(t["goods"] - GOODS_KEEP, SHIP_TAKES)
    t["goods"] -= sent
    t["exported"] += int(sent)
    for what, per in IMPORTS.items():
        t["imports"][what] = min(IMPORTS_MOST, t["imports"][what] + int(sent // per))
    news.append({"place": "elsewhere", "action": "ship", "who": [],
                 "told": f"A ship at the rim took {int(sent)} loads of the city's goods and left iron, glass and salt."})  # fmt: skip


def _midnight(state: dict[str, Any], news: list[dict[str, Any]]) -> None:
    """A new day: the day before is counted, homes grow content or not, imports are used, wood falls."""
    t, g = state["trade"], state["glim"]
    day = state["hour"] // 24
    if state["hour"] > 0:
        _count(state)
    rows = t["homes"]
    hush = g["hush"]
    for n, row in enumerate(rows):
        knots = owes(t, str(n)) + t["owed"][n]
        aim = (25 + 35 * (row[0] == 0) + 10 * (row[2] > 0) + 10 * (row[3] < 3) + 10 * (row[4] < 3)
               + 10 * (0 < knots < CORD_LONG) - 15 * hush)  # fmt: skip
        row[1] += round((aim - row[1]) / 3)
        t["bound"][n] = t["bound"][n] + 1 if owes(t, str(n)) > CORD_LONG else 0
    im = t["imports"]
    for what, every in (("salt", 1), ("iron", 3), ("glass", 10), ("crystals", 2), ("gems", 20)):
        if day % every == 0 and im[what] > 0:
            im[what] -= 1
    _put(t, "wood", TWIGS)
    _put(t, "soil", LITTER)
    # Lessons of yesterday make every craft a little better.
    teachers = sum(AT_WORK["teacher"])
    t["skill"] = 1.0 + min(0.08, teachers / max(1, PEOPLE) * 0.6)
    # Room in the baths and the theatres today.
    steeps = glim.power(state, "steeps") / 100
    t["today"] = _new_day()
    t["today"]["bathroom"] = int(sum(AT_WORK["bather"]) * BATHS * steeps)
    t["today"]["funroom"] = int(len(HOMES) * (glim.power(state, "stage") + glim.power(state, "laugh")) / 200 * 0.7)
    # A great limb comes down now and then: the city mourns a day and trades for a month.
    if day > 2 and moods.dice(state["seed"], "limb", day) % LIMB_DAYS == 0:
        _put(t, "wood", LIMB)
        t["limbs"] += 1
        t["mourning"] = day
        where = glim.BOUGHS[moods.dice(state["seed"], "limb at", day) % len(glim.BOUGHS)]
        state.setdefault("blocked", {})[where] = state["hour"] + 30
        news.append({"place": "heart", "action": "limb", "who": [],
                     "told": f"A great limb came down over {where.title()} in the night. The city mourns today, and the"
                             " keepers are clearing the channel it lies across."})  # fmt: skip
    for x, until in list(state.get("blocked", {}).items()):
        if state["hour"] >= until:
            del state["blocked"][x]


def _count(state: dict[str, Any]) -> None:
    """One line for the day that ended, kept for 420 days: what the tests and the page's history read."""
    t, g, today = state["trade"], state["glim"], state["trade"]["today"]
    rows = t["homes"]
    t["days"].append({
        "day": state["hour"] // 24 - 1,
        "harvest": round(t["harvest"]), "food": round(t["food"]), "goods": round(t["goods"]),
        "scraps": round(t["scraps"]), "beds": round(t["beds"]), "soil": round(t["soil"]), "wood": round(t["wood"]),
        "made_harvest": round(today["harvest"]), "made_food": round(today["food"]), "made_goods": round(today["goods"]),
        "eaten": today["eaten"], "raw": today["raw"], "hungry": today["hungry"],
        "starving": max(r[0] for r in rows), "content": round(sum(r[1] for r in rows) / len(rows)),
        "knots": t["knots"], "most_owed": max(t["owed"]), "most_owes": max((sum(c.values()) for c in t["cords"].values()), default=0),
        "bound": max(t["bound"]), "tied": today["tied"], "untied": today["untied"],
        "roots": round(g["roots"], 1), "mouths": round(g["mouths"], 1), "ways": round(t["ways"], 1),
        "water": g["water"], "cups": g["cups"], "held": g["held"], "pour": g["pour"], "met": g["met"],
        "hush": g["hush"], "lift": g["lift"], "exported": t["exported"], "carried": round(today["carried"]),
        "mulched": round(today["mulched"]), "baths": today["baths"], "fun": today["fun"],
        "woven": round(today["woven"]), "foraged": today["foraged"], "travel": today["travel"],
    })  # fmt: skip
    t["days"] = t["days"][-420:]


def home_now(state: Mapping[str, Any], n: int) -> dict[str, Any]:
    """One home as the page shows it: its cord, whether it ate, how content it is, what it does at this hour."""
    t, row = state["trade"], state["trade"]["homes"][n]
    h = state["hour"] % 24
    return {
        "craft": CRAFT[n], "shift": SHIFT[n], "people": SIZE[n], "hands": HANDS[n], "layer": LAYER[n],
        "owes": owes(t, str(n)), "owed": t["owed"][n], "hungry": row[0], "content": row[1],
        "working": working(n, h), "kindling": h == moods.DUSK,
    }  # fmt: skip


def shown(state: Mapping[str, Any]) -> dict[str, Any]:
    """The stores and the chain, for the page."""
    t = state["trade"]
    last = t["days"][-1] if t["days"] else {}
    return {
        "stores": {k: round(t[k]) for k in MOST}, "ways": round(t["ways"]), "imports": dict(t["imports"]),
        "knots": t["knots"], "exported": t["exported"], "asking": asking(state), "travel": round(travel(state) * 100),
        "yesterday": last, "people": PEOPLE, "homes": len(HOMES),
    }  # fmt: skip
