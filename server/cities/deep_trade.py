"""The trade of the city under the mountain: what its buildings make, sell, earn and need, and what its machines do.

Every building is a household with a purse, and most have a trade (``data/deep_trades.json``). Ore, gravel, metal,
parts, food, lamps, timber and cloth lie in the city's stores. The big machines work on them day and night, as well
as their lava and their wear allow, and one stock is felt by everybody: the air. Money only changes hands: what is
in the city is what it began with, plus what ships and visitors brought, less what went out (:func:`books_right`).
One hour at a time, from :func:`hour`. No model is asked for anything here. Standard library and this package only.

The chain is closed: ore, gravel, metal, parts, repairs, lava, power, air, miners, ore. Each link has a way
back from nothing that needs none of the others: picks and baskets, hammers in the hand, pots melted down, hand
pumps. Where the stores have no money to pay with, the chest helps out, and the hunters' catch costs nothing.
"""

from __future__ import annotations

import re
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from typing import Any

from . import deep_lava as lava
from . import deep_mood as moods
from . import load_data
from .deep_mood import dice as _pick


@dataclass(frozen=True)
class House:
    """One building as the drawing has it, with what its trade does."""

    n: int
    id: str
    name: str
    kind: str
    role: str
    folk: str
    part: str
    where: str
    x: int
    z: int
    floors: int
    tap: str  # the workshop's node in the way of the lava, or nothing
    goods: str  # what it makes or offers, in words
    opens: int
    shuts: int  # may be past midnight, such as 26


ROLES: dict[str, dict[str, Any]] = load_data("deep_trades")["roles"]
NAMES: dict[str, str] = load_data("deep")["names"]
MONEY = NAMES["money"]
_HOURS = {
    "home": (0, 24), "bed": (0, 24), "watch": (0, 24), "pump": (0, 24), "mine": (6, 18),
    "port": (6, 21), "cook": (6, 21), "brew": (11, 25), "show": (12, 24), "heal": (8, 20),
    "bath": (8, 21),
}  # fmt: skip


def _goods(role: str, name: str, kind: str) -> str:
    """What a house is about, by the first word in its kind or name that says so."""
    for text in (kind.lower(), name.lower()):
        for word, goods in ROLES[role]["words"].items():
            if re.search(rf"\b{word}", text):
                return str(goods)
    return str(ROLES[role]["does"])


def _houses() -> tuple[House, ...]:
    out = []
    for n, row in enumerate(load_data("deep_houses")):
        key, name, kind, role, folk, part, where, x, z, floors, tap = row
        opens, shuts = _HOURS.get(role, (8, 18))
        goods = _goods(role, name, kind)
        out.append(
            House(n, key, name, kind, role, folk, part, where, x, z, floors, tap, goods, opens, shuts)
        )  # fmt: skip
    return tuple(out)


HOUSES: tuple[House, ...] = _houses()
HOUSE: dict[str, House] = {h.id: h for h in HOUSES}

# What a workshop makes its goods of: the stock, how many of one, and what they cost over the counter.
MADE_OF = {
    "arms": ("metal", 2, 6), "gizmo": ("parts", 2, 7), "glass": ("crushed", 2, 4),
    "gem": ("ore", 1, 6), "kiln": ("crushed", 2, 3), "craft": ("timber", 2, 5),
    "cloth": ("cloth", 2, 5),
}  # fmt: skip
WARES = tuple(MADE_OF)
SERVES = ("cook", "brew", "bath", "heal", "show")  # used up on the spot
SELLS = (*WARES, *SERVES)  # to whoever comes in
MAKES = ("mine", "mill", "smelt", "forge", "farm")  # for the city's stores
KEEPS = ("pump", "port", "watch", "guild", "school")  # paid by the city's chest
TRADES = (*SELLS, *MAKES, *KEEPS, "store", "bed")
PRICE = {role: price for role, (_, _, price) in MADE_OF.items()} | {
    "cook": 2, "brew": 2, "bath": 2, "heal": 3, "show": 2,
}  # fmt: skip
SHELF = dict.fromkeys(WARES, 8) | dict.fromkeys(SERVES, 24)
# What stands still when a big machine does, and how one says it. The rest works by hand and hearth.
DRIVEN = {
    "bath": ("boiler", "It has no steam"), "cloth": ("boiler", "Its loom hangs on the line shaft"),
    "mill": ("boiler", "Its stones hang on the line shaft"),
    "gizmo": ("cutter", "Its lathes hang on the fine shaft"),
    "gem": ("cutter", "Its wheels hang on the fine shaft"),
    "forge": ("hammers", "It gets its iron beaten flat elsewhere"),
}  # fmt: skip

STOCKS = ("ore", "crushed", "metal", "parts", "food", "lamps", "timber", "cloth", "casts")
COST = {"ore": 1, "crushed": 1, "metal": 3, "parts": 4, "food": 1, "timber": 2, "cloth": 2, "lamps": 2, "casts": 6}  # fmt: skip
_ROOM = {
    "ore": 320, "crushed": 200, "metal": 160, "parts": 130, "food": 380, "lamps": 60,
    "timber": 80, "cloth": 80, "casts": 10,
}  # fmt: skip
# The last of it isn't for sale: repairs and households come before workshops.
KEPT = {"parts": 14, "metal": 10, "food": 60, "ore": 10, "crushed": 10}
PORTIONS = 2  # days one crate feeds a small household
FED_BY = 6  # households the city's pot feeds with one crate
MOST_FED = 200  # a day

FULL_AIR = 1000  # kept in tenths
STUFFY, BAD = 450, 250
MOST_WASTE = 100
RATE = {"crusher": 18, "smelter": 6, "hammers": 2, "cutter": 2, "glass": 1, "spit": 4}
# What people do by hand when the machine doesn't, in an hour of daylight.
BY_HAND = {"crusher": 5, "smelter": 1, "hammers": 1, "cutter": 1, "glass": 0, "spit": 0}
WEARS = 4  # tenths an hour
PART_MENDS, CAST_MENDS, BODGE = 200, 420, 60

WORKS = {
    "pits": "a deeper pit", "fans": "a new row of fans", "ledges": "a new ledge of mushrooms",
    "stores": "a bigger storehouse",
}  # fmt: skip
MOST_LEVEL = 4
WORK_COST, WORK_PARTS = 280, 24
LOAN, WAGE, STIPEND = 16, 4, 4
TAX, LEAN_TAX, LEAN = 5, 4, 300
PURSE = 26  # what a household keeps by; the rest it spends
PLENTY = 9  # money for each head: over that, it goes out for silk, pepper and lamp oil
QUIET_DAYS = 5  # a day without money counts for two
BRINGS = 6  # what each newcomer has in the pocket
HISTORY = 400

# Where a home's people work when it isn't in a house: down the pits, on the ledges, in the mending gang.
PITS, LEDGES, GANG = -1, -2, -3
JOB_AT = {PITS: "hoist", LEDGES: "mushrooms", GANG: "foundry"}
MOST_HANDS = {
    "cook": 1, "brew": 1, "bath": 1, "heal": 1, "farm": 2, "arms": 1, "gizmo": 1, "forge": 1,
    "smelt": 1, "mine": 2, "store": 1, "craft": 1, "cloth": 1,
}  # fmt: skip

_BY: dict[str, tuple[House, ...]] = {
    role: tuple(h for h in HOUSES if h.role == role) for role in ROLES
}
HOMES = _BY["home"]


def _near() -> dict[str, list[tuple[int, ...]]]:
    """For each thing one goes out for, every building's sellers from the nearest on."""
    groups = {role: _BY[role] for role in SERVES} | {
        "ware": tuple(h for h in HOUSES if h.role in WARES)
    }
    return {
        what: [
            tuple(o.n for o in sorted(those, key=lambda o: (o.x - h.x) ** 2 + (o.z - h.z) ** 2)[:24])
            for h in HOUSES
        ]
        for what, those in groups.items()
    }  # fmt: skip


NEAR = _near()
_ALL = {what: tuple(sorted({n for row in rows for n in row})) for what, rows in NEAR.items()}
# The guilds own the trade houses and let them out. A city without any owns them itself.
LANDLORD = [
    min(_BY["guild"], key=lambda o: _pick(3, "rent", o.n, h.n)).n if _BY["guild"] else -1
    for h in HOUSES
]


# ── the state ────────────────────────────────────────────────────────
# A row for each building, in the order of HOUSES:
#   p people, t money, g goods ready, w wear (0 to 100), c content (0 to 100), l portions in a home's larder,
#   on open for trade, low days without money, job where a home works (a house, or one of JOB_AT), wash, fun and
#   ill days since the last, ate today, sold and made in all, d today and y yesterday: [made, sold, took, paid].


def fresh(seed: int) -> dict[str, Any]:
    rows: list[dict[str, Any]] = []
    for h in HOUSES:
        n = _pick(seed, "start", h.n)
        on = not (h.role in SELLS and n % 5 == 0)  # some stand shut and wait for a keeper
        people = 2 + n % 3 if h.role in ("home", "bed") else 1 + n % 3
        rows.append(
            {
                "p": people if on else 0, "t": 12 if on else 0,
                "g": SHELF.get(h.role, 0) // 2 if on else 0, "w": n % 40, "c": 58, "l": n % 4,
                "on": on, "low": 0, "job": -1 - n % 3, "wash": n % 3, "fun": n % 4, "ill": 0,
                "ate": True, "sold": 0, "made": 0, "d": [0, 0, 0, 0], "y": [0, 0, 0, 0],
            }
        )  # fmt: skip
    t: dict[str, Any] = {
        "rows": rows, "ore": 170, "crushed": 90, "metal": 70, "parts": 60, "food": 260, "lamps": 36,
        "timber": 40, "cloth": 40, "casts": 4, "air": 830, "waste": 20, "props": 40, "dark": False,
        "wear": {m: 100 + _pick(seed, "wear", m) % 300 for m in lava.MACHINES}, "broken": [],
        "choke": False, "fans": False, "stoked": 0, "set": {}, "warned": 0, "acc": {},
        "chest": 600, "market": 400, "freight": 120, "up": 0, "down": 0, "began": 0,
        "levels": dict.fromkeys(WORKS, 0), "building": None, "unmet": {}, "tally": _tally(),
        "days": [], "new": 0,
    }  # fmt: skip
    _jobs(t, seed, 0)
    t["began"] = coin(t)
    return t


def _tally() -> dict[str, int]:
    """What is counted from one dawn to the next."""
    return dict.fromkeys(
        ("meals", "wares", "baths", "shows", "mugs", "cures", "mended", "dug", "grown", "crushed",
         "smelted", "parts", "lamps", "shipped", "ships", "guests", "fed", "hungry", "cold", "cracks",
         "came", "left", "opened", "shut", "rounds", "stamps", "lessons", "pumped", "rough", "gasped"), 0,
    )  # fmt: skip


# ── who is who ───────────────────────────────────────────────────────
#
# A row's "p" says how many live in a building. Who they are is only written down ("who") where somebody has
# moved: everybody else is the household the building began with.


def folk(t: Mapping[str, Any], n: int) -> list[str]:
    """One key for each of a building's people, the same wherever they move."""
    row = t["rows"][n]
    who: list[str] = list(row.get("who", ()))[: row["p"]]
    return who + [f"{n}.{i}" for i in range(len(who), row["p"])]


def _leave(t: dict[str, Any], n: int, many: int, them: Iterable[str] = ()) -> list[str]:
    """``them``, or the last to come: whoever keeps the house stays longest."""
    row, who = t["rows"][n], folk(t, n)
    gone = list(them) or who[len(who) - many :]
    row["who"] = [k for k in who if k not in gone]
    row["p"] = len(row["who"])
    return gone


def _join(t: dict[str, Any], n: int, new: list[str]) -> None:
    row = t["rows"][n]
    row["who"] = folk(t, n) + new
    row["p"] += len(new)


def _born(t: dict[str, Any], many: int) -> list[str]:
    """People the city hasn't seen before."""
    was = t["new"]
    t["new"] = was + many
    return [f"new.{was + i}" for i in range(many)]


# ── money, always from one to another ────────────────────────────────


def coin(t: Mapping[str, Any]) -> int:
    """All that the buildings, the stores, the dock and the city hold."""
    return int(sum(r["t"] for r in t["rows"]) + t["chest"] + t["market"] + t["freight"])


def books_right(t: Mapping[str, Any], purses: int = 0) -> bool:
    """``purses``: what the citizens and visitors with a name carry."""
    return bool(coin(t) + purses == t["began"] + t["up"] - t["down"])


def _took(row: dict[str, Any], n: int, sold: int = 1) -> None:
    row["t"] += n
    row["d"][2] += n
    row["d"][1] += sold
    row["sold"] += sold


def _spend(row: dict[str, Any], n: int) -> None:
    row["t"] -= n
    row["d"][3] += n


def _taxed(t: dict[str, Any], row: dict[str, Any], n: int, sold: int = 1) -> None:
    """Takings, less the city's part. The guilds' clerks see to it: with none at work, half is never asked for."""
    part = LEAN_TAX if t["chest"] < LEAN else TAX
    due = (row["d"][2] + n) // part - row["d"][2] // part
    _took(row, n, sold)
    if due and (t["tally"]["stamps"] or row["d"][2] % 2):
        row["t"] -= due
        t["chest"] += due


def price(t: Mapping[str, Any], what: str) -> int:
    """What the stores pay for one: more when it is short, less when they are full. They ask one more."""
    full = room(t, what)
    have: int = t[what]
    short, much = have < full // 6, have > full * 9 // 10
    return max(1, COST[what] + short - (much and COST[what] > 1))


def room(t: Mapping[str, Any], what: str) -> int:
    """How much of one thing the stores can hold. Each storehouse that is open adds to it."""
    stores = sum(1 for h in _BY["store"] if t["rows"][h.n]["on"] and t["rows"][h.n]["w"] < 90)
    each = {"food": 8, "ore": 6, "lamps": 0, "casts": 0}.get(what, 3)
    more = 0 if what in ("lamps", "casts") else 60 * int(t["levels"]["stores"])
    return _ROOM[what] + stores * each + more


def enough(t: Mapping[str, Any], what: str) -> int:
    """How much more anybody makes for the stores: they stop before the roof is reached, for the ships."""
    return int(max(0, room(t, what) * 3 // 4 - t[what]))


def put_by(t: dict[str, Any], what: str, n: int) -> int:
    """Into the stores, as far as there is room. Gives back how much went in."""
    n = max(0, min(n, room(t, what) - t[what]))
    t[what] += n
    return n


def _deliver(t: dict[str, Any], row: dict[str, Any], what: str, n: int) -> int:
    """Somebody brings goods to the stores and is paid."""
    pays = price(t, what)
    n = put_by(t, what, min(n, t["market"] // pays, enough(t, what)))
    if n:
        t["market"] -= n * pays
        _took(row, n * pays, n)
    return n


def _fetch(t: dict[str, Any], row: dict[str, Any], what: str, n: int, keep: int = 0) -> int:
    """A house buys from the stores."""
    asks = price(t, what) + 1
    n = max(0, min(n, t[what] - keep, row["t"] // asks))
    if n:
        t[what] -= n
        t["market"] += n * asks
        _spend(row, n * asks)
    return n


def pay_out(t: dict[str, Any], row: dict[str, Any], n: int) -> int:
    n = max(0, min(n, t["chest"]))
    t["chest"] -= n
    row["t"] += n
    row["d"][2] += n
    return n


# ── what holds a trade up ────────────────────────────────────────────


def cold(state: Mapping[str, Any], h: House, going: Mapping[str, bool] | None = None) -> str:
    """Why a workshop can't work though it is open, in words, or nothing."""
    if h.tap and not lava.reached(h.tap, lava.still(state)):
        return "Its trough is dark: no lava comes down to it."
    if h.role in DRIVEN:
        machine, words = DRIVEN[h.role]
        if not (going[machine] if going else lava.runs(state, machine)):
            return f"{words}, and nothing moves at {NAMES[machine]}."
    return ""


def is_open(h: House, now: int) -> bool:
    return h.opens <= now < h.shuts or h.opens <= now + 24 < h.shuts


def crews(t: Mapping[str, Any]) -> dict[int, int]:
    """How many homes work in each building, and at each of JOB_AT."""
    out: dict[int, int] = {}
    for h in HOMES:
        row = t["rows"][h.n]
        if row["p"]:
            out[row["job"]] = out.get(row["job"], 0) + 1
    return out


def _skill(t: Mapping[str, Any]) -> int:
    """What the schools add: one more in so many, from none to a quarter."""
    return min(4, int(t["days"][-1]["lessons"]) // 40) if t["days"] else 2


def breath(t: Mapping[str, Any]) -> int:
    """How much of their strength people have in this air, of a hundred."""
    return 100 if t["air"] >= STUFFY else 75 if t["air"] >= BAD else 55


# ── the machines ─────────────────────────────────────────────────────


def _acc(t: dict[str, Any], key: str, n: int) -> int:
    """Whole ones out of hundredths, with the rest kept for the next hour."""
    out, t["acc"][key] = divmod(t["acc"].get(key, 0) + n, 100)
    return int(out)


def _turn(t: dict[str, Any], state: Mapping[str, Any], machine: str) -> int:
    """How much a machine gets through in this hour, or people in its place."""
    n = _acc(t, machine, RATE[machine] * lava.power(state, machine))
    if 7 <= state["hour"] % 24 < 18:
        n = max(n, BY_HAND[machine])
    return n


def _machines(state: dict[str, Any], now: int) -> None:
    t, tally = state["trade"], state["trade"]["tally"]
    n = min(_turn(t, state, "crusher"), t["ore"], enough(t, "crushed"))
    t["ore"] -= n
    t["crushed"] += n
    tally["crushed"] += n
    turn = _turn(t, state, "smelter")
    n = min(turn, max(0, t["crushed"] - KEPT["crushed"]) // 2, enough(t, "metal"))
    t["crushed"] -= n * 2
    if not n and t["metal"] < KEPT["metal"] and 7 <= now < 18:
        n = 1  # old pots, bent nails and a spoon
        t["metal"] += 1
    else:
        t["metal"] += n
    tally["smelted"] += n
    for m in ("hammers", "cutter"):
        n = min(_turn(t, state, m), t["metal"], enough(t, "parts"))
        t["metal"] -= n
        t["parts"] += n
        tally["parts"] += n
    n = min(_turn(t, state, "glass"), t["crushed"], room(t, "lamps") - t["lamps"])
    t["crushed"] -= n
    t["lamps"] += n
    tally["lamps"] += n
    # Hunters bring their catch to the spit, and what is roasted keeps.
    tally["grown"] += put_by(t, "food", _turn(t, state, "spit"))
    if t["casts"] < 6 and t["metal"] >= KEPT["metal"] + 2 and _acc(t, "foundry", lava.power(state, "foundry") // 3):  # fmt: skip
        t["metal"] -= 2
        t["casts"] += 1


def _wear(state: dict[str, Any]) -> list[tuple[str, str]]:
    """Whatever turns wears, more of it in a surge or in muck. At the end of it a machine breaks."""
    t, news = state["trade"], []
    kind = moods.mood(state)
    going = [m for m in lava.MACHINES if lava.runs(state, m)]
    t["waste"] += _acc(t, "muck", 38 * len(going))
    drained = 8 * lava.power(state, "sluice")
    if 7 <= state["hour"] % 24 < 18 and t["waste"] > 60:
        drained = max(drained, 200)  # shovels
    t["waste"] = max(0, min(MOST_WASTE, t["waste"] - _acc(t, "drain", drained)))
    for m in going:
        n = WEARS + _pick(state["seed"], "wear", m, state["hour"]) % 3
        if kind == "surge" and not t["choke"]:
            n *= 4
        if t["choke"]:
            n = n * 2 // 3
        if t["waste"] > 60:
            n *= 2
        if m == "lungs" and t["fans"]:
            n *= 2
        t["wear"][m] = min(lava.FULL, t["wear"][m] + n)
        if t["wear"][m] >= lava.FULL and m not in t["broken"]:
            t["broken"].append(m)
            news.append(
                (m, f"Something broke at {NAMES[m]}. Nothing moves there until somebody mends it.")
            )
    return news


def mend(state: dict[str, Any], machine: str, tenths: int) -> bool:
    """Takes wear off. Gives back whether something that was broken goes again."""
    t = state["trade"]
    t["wear"][machine] = max(0, t["wear"][machine] - tenths)
    if machine in t["broken"] and t["wear"][machine] < lava.MENDED:
        t["broken"].remove(machine)
        return True
    return False


BADLY = 290  # worn so far, a machine wants a casting and not only a part


def _gang(state: dict[str, Any], homes: int) -> list[tuple[str, str]]:
    """The mending gang goes to the worst machine first, with a part, a casting, or wire and good will."""
    t = state["trade"]
    for _ in range(1 + homes // 25):
        worst = max(lava.MACHINES, key=lambda m: (m in t["broken"], t["wear"][m], m))
        if t["wear"][worst] < 280:
            break
        if t["wear"][worst] >= BADLY and t["casts"]:
            t["casts"] -= 1
            much = CAST_MENDS
        elif t["parts"]:
            t["parts"] -= 1
            # Without fresh castings a badly worn machine takes twice as long.
            bad = t["wear"][worst] >= BADLY and not lava.runs(state, "foundry")
            much = PART_MENDS // 2 if bad else PART_MENDS
        else:
            much = BODGE
        t["tally"]["mended"] += 1
        if mend(state, worst, much * breath(t) // 100):
            return [(worst, f"The mending gang got {NAMES[worst]} going again.")]
    return []


def _air(state: dict[str, Any], hands: Mapping[int, int]) -> None:
    """The one stock everybody feels. The bellows make it, and people and fires use it."""
    t, now, kind = state["trade"], state["hour"] % 24, moods.mood(state)
    made = 112 * lava.power(state, "lungs") // 100 + 4 * t["levels"]["fans"]
    if t["fans"] and lava.runs(state, "lungs"):
        made += 70
    made += 6 if kind == "closed" else 32  # what falls in through the hole by itself
    if t["air"] < 400:  # then everybody with an arm to spare is at the hand pumps
        n = 40 + min(25, hands.get(GANG, 0) // 2) + min(15, t["tally"]["pumped"] // 4)
        made += n
        t["tally"]["gasped"] += 1
    used = sum(r["p"] for r in t["rows"]) // 36
    fires = 14 + 22 * (7 <= now < 20)
    used += fires if t["air"] > 200 else fires // 2  # a fire without air is a small fire
    used += {"ash": 45, "gas": 95}.get(kind, 0) + (15 if t["waste"] > 90 else 0)
    used += 70 * t["air"] // FULL_AIR  # and the more there is, the more of it leaks away
    t["air"] = max(0, min(FULL_AIR, t["air"] + made - used))


def _mountain(state: dict[str, Any]) -> list[tuple[str, str]]:
    """What an hour of a bad mood does. Props, choked catchers and a warning in time make it less."""
    t, kind, seed, hour = state["trade"], moods.mood(state), state["seed"], state["hour"]
    if t["fans"]:  # bellows at full eat a bar of metal in two hours
        if t["metal"] and lava.runs(state, "lungs"):
            t["metal"] -= hour % 2
        else:
            t["fans"] = False
    if kind == "calm":
        return []
    t["tally"]["rough"] += 1
    rows, ready = t["rows"], t["warned"] > hour

    def hurt(what: str, many: int, wear: int) -> House | None:
        last = None
        for i in range(many // 2 if ready else many):
            h = HOUSES[_pick(seed, what, hour, i) % len(HOUSES)]
            rows[h.n]["w"] = min(100, rows[h.n]["w"] + wear)
            last = h
        return last

    if kind == "surge" and not t["choke"]:
        h = hurt("sparks", 2, 30)
        return [(h.id, f"Sparks from the fall burned a hole in the roof of {h.name}.")] if h else []
    if kind == "ash":
        hurt("ash", 8, 4)
        if hour % 2:
            t["lamps"] = max(0, t["lamps"] - 1)
    if kind == "closed" and hour % 3 == 0:
        t["lamps"] = max(0, t["lamps"] - 1)
    if kind != "quake":
        return []
    first = moods.begins(state)
    hold = 100 - t["props"] * 3 // 4  # props take most of it
    h = hurt("quake", (16 if first else 2) * hold // 100, 45)
    for m in lava.MACHINES if first else ():
        t["wear"][m] = min(lava.FULL - 1, t["wear"][m] + 90 * hold // 100)
    if first:
        t["props"] = max(0, t["props"] - 25)
        told = (
            "and the props held most of it"
            if t["props"] >= 25
            else "and there were hardly any props to hold it"
        )
        return [(h.id if h else "", f"A quake went through the city, {told}.")]
    return []


# ── one building's work ──────────────────────────────────────────────


_KEPT_COUNTS = {"pump": "pumped", "watch": "rounds", "guild": "stamps", "school": "lessons"}


def _make(state: dict[str, Any], h: House, hands: int, going: Mapping[str, bool]) -> None:
    """Half a day's work."""
    t = state["trade"]
    row, tally = t["rows"][h.n], t["tally"]
    if row["w"] >= 90:  # too broken to work in, until somebody mends it
        return
    if cold(state, h, going):
        tally["cold"] += 1
        return
    able = (3 + 3 * hands) * (16 + _skill(t)) * breath(t) // 1600
    made = 0
    if h.role in MADE_OF:
        what, each, _ = MADE_OF[h.role]
        want = max(0, min(able, SHELF[h.role] - row["g"])) // each
        if not going["lifts"]:  # what isn't sent up has to be carried up
            want = (want + 1) // 2
        made = _fetch(t, row, what, want, KEPT.get(what, 0)) * each
        row["g"] += made
    elif h.role in ("cook", "brew"):
        want = max(0, min(able * 2, SHELF[h.role] + 8 * hands - row["g"])) // 6
        keep = KEPT["food"] * (2 if h.role == "brew" else 1)  # bread goes before ale
        made = _fetch(t, row, "food", want, keep) * 6
        row["g"] += made
    elif h.role in ("bath", "heal", "show"):
        full = SHELF[h.role] // (
            2 if h.role == "bath" and t["fans"] else 1
        )  # the fans take the steam
        made = max(0, min(able * 3, full - row["g"]))
        row["g"] += made
    elif h.role == "mine":
        dug = able * 2 if going["hoist"] else able // 2
        made = _deliver(t, row, "ore", dug)
        tally["dug"] += made
    elif h.role == "mill":  # paid for the work: the ore is the stores' own
        made = max(0, min(able * 3, t["ore"] - KEPT["ore"], enough(t, "crushed")))
        made = min(made, t["market"] * 2)
        t["ore"] -= made
        t["crushed"] += made
        t["market"] -= made // 2
        _took(row, made // 2, made)
        tally["crushed"] += made
    elif h.role in ("smelt", "forge"):
        a, b, need, pays = ("crushed", "metal", 2, 4) if h.role == "smelt" else ("metal", "parts", 1, 4)  # fmt: skip
        made = min(able, 2, max(0, t[a] - KEPT[a]) // need, enough(t, b), t["market"] // pays)
        made = max(0, made)
        t[a] -= made * need
        t[b] += made
        t["market"] -= made * pays
        _took(row, made * pays, made)
        tally["smelted" if b == "metal" else "parts"] += made
    elif h.role == "farm":
        made = _deliver(t, row, "food", able)
        tally["grown"] += made
    elif h.role == "store":
        # Whoever keeps the stores is paid out of what they earn over what they paid.
        pay = min(4, max(0, t["market"] - 200))
        t["market"] -= pay
        _took(row, pay, 0)
        # What lies there is counted, not added up: the same crates are kept all day.
        kept = sum(t[k] for k in STOCKS) // max(1, len(_BY["store"]))
        row["d"][0] = row["d"][1] = kept
        row["sold"] += kept
        row["made"] += kept
        return
    elif h.role in KEEPS:
        made = 2 + hands
        if h.role in _KEPT_COUNTS:
            tally[_KEPT_COUNTS[h.role]] += made
        row["d"][1] += made
        row["sold"] += made
    row["d"][0] += made
    row["made"] += made


# ── going out to buy ─────────────────────────────────────────────────


def shop(t: Mapping[str, Any], who: int, what: str, now: int, seed: int, *, wide: int = 12) -> int:
    """The number of a building near ``who`` that is open and has some, or -1. Nothing is sold yet."""
    near = [n for n in NEAR[what][who][:wide] if n != who]
    n = _pick(seed, "shop", who, what, now)
    turn = n % 3
    if n % 12 == 0 and _ALL[what]:  # now and then somebody goes right across the city for something
        far = _ALL[what]
        near, turn = [far[(n // 12 + i) % len(far)] for i in range(4)] + near, 0
    for one in near[turn:] + near[:turn]:  # mostly the nearest, not always the same
        row = t["rows"][one]
        if one != who and row["on"] and row["g"] > 0 and row["w"] < 90 and is_open(HOUSES[one], now % 24):  # fmt: skip
            return one
    return -1


_COUNTS = {"cook": "meals", "brew": "mugs", "bath": "baths", "heal": "cures", "show": "shows"}


def sell(t: dict[str, Any], seller: int) -> None:
    """One of what a building sells goes over its counter. Whoever bought it has paid already."""
    row, role = t["rows"][seller], HOUSES[seller].role
    row["g"] -= 1
    _taxed(t, row, PRICE[role])
    t["tally"][_COUNTS.get(role, "wares")] += 1


def _buy(t: dict[str, Any], who: int, what: str, now: int, seed: int, wide: int) -> int:
    n = shop(t, who, what, now, seed, wide=wide)
    if n < 0:
        t["unmet"][what] = t["unmet"].get(what, 0) + 1
        return -1
    cost = PRICE[HOUSES[n].role]
    if t["rows"][who]["t"] < cost:
        return -1
    _spend(t["rows"][who], cost)
    sell(t, n)
    return n


def _eat(t: dict[str, Any], h: House, now: int, seed: int, wide: int) -> bool:
    """Out of the larder at home, or at a cook's when there is money or nothing in it; else at the city's pot."""
    row = t["rows"][h.n]
    need = 1 + (row["p"] >= 4)
    out = row["t"] >= 6 and _pick(seed, "out for a meal", h.n, now) % 5 < 2
    # A meal that was paid for is eaten, also when there is no second one.
    while out and need and _buy(t, h.n, "cook", now, seed, wide) >= 0:
        need -= 1
    if not need:
        return True
    if row["l"] < need and _fetch(t, row, "food", 1):
        row["l"] += PORTIONS
    if row["l"] >= need:
        row["l"] -= need
        return True
    while not out and need and _buy(t, h.n, "cook", now, seed, wide) >= 0:
        need -= 1
    if row["l"] >= need:  # with one from the cook the last of the larder may do for the other
        row["l"] -= need
        return True
    return _fed(t)


def _fed(t: dict[str, Any]) -> bool:
    """Whoever can't buy a meal gets one from the city's pot, while there is something to put into it."""
    tally = t["tally"]
    if tally["fed"] >= MOST_FED:
        return False
    if tally["fed"] % FED_BY == 0:
        if t["food"] < 1:
            return False
        t["food"] -= 1
        if t["chest"]:
            t["chest"] -= 1
            t["market"] += 1
    tally["fed"] += 1
    return True


def _outing(state: dict[str, Any], h: House, now: int, going: Mapping[str, bool]) -> None:
    """A household's hour in the streets."""
    t, seed = state["trade"], state["seed"]
    row, kind = t["rows"][h.n], moods.mood(state)
    wide = 14 if going["lifts"] else 8  # other levels are a long climb
    hard = kind in ("gas", "quake") or t["air"] < BAD
    if hard:  # only as far as the next open door, for something to eat
        wide = 6
    row["ate"] = _eat(t, h, now, seed, wide)
    t["tally"]["hungry"] += not row["ate"]
    if (t["air"] < STUFFY or kind == "gas") and row["ill"] < 9:
        row["ill"] += 1
    if row["ill"] >= 2 and _buy(t, h.n, "heal", now, seed, 24) >= 0:
        row["ill"] = 0
    if hard:
        return
    if row["w"] >= 45 and _fetch(t, row, "parts", 1):  # a part and a free evening mend most houses
        row["w"] = 0
    if row["wash"] >= 2 and _buy(t, h.n, "bath", now, seed, wide) >= 0:
        row["wash"] = 0
    if row["fun"] >= 2 and row["t"] >= 5:
        first = ("brew", "show")[_pick(seed, "fun", h.n, now) % 2]
        for what in (first, "show" if first == "brew" else "brew"):
            if _buy(t, h.n, what, now, seed, wide) >= 0:
                row["fun"] = 0
                break
    if row["t"] >= 9 and _pick(seed, now, h.n, "treat") % 3 == 0:
        _treat(t, h.n, now, seed)
    for _ in range(4):  # nobody down here sits on their money
        if row["t"] <= PURSE or not _treat(t, h.n, now, seed):
            break
    if row["t"] > PURSE * 2:  # what is still left is given to the city, a part of it each day
        n = (row["t"] - PURSE) // 4
        _spend(row, n)
        t["chest"] += n


def _treat(t: dict[str, Any], who: int, now: int, seed: int) -> bool:
    if _buy(t, who, "ware", now, seed, 24) < 0:
        return False
    t["rows"][who]["c"] = min(100, t["rows"][who]["c"] + 4)
    return True


# ── the day ──────────────────────────────────────────────────────────


def _jobs(t: dict[str, Any], seed: int, day: int) -> None:
    """Homes without a master go where the city needs them: down the pits, on the ledges, or to the gang. The
    workshops hire from them, but not all."""
    hands, rows = crews(t), t["rows"]
    lived = [h for h in HOMES if rows[h.n]["p"]]
    free = [
        h.n for role, n in MOST_HANDS.items() for h in _BY[role]
        if rows[h.n]["on"] and rows[h.n]["t"] >= 10 for _ in range(n - hands.get(h.n, 0))
    ]  # fmt: skip
    free.sort(key=lambda n: _pick(seed, "job", n, day))
    idle = [h for h in lived if rows[h.n]["job"] < 0]
    for h in idle[: max(0, len(idle) - len(lived) * 11 // 20)]:
        if not free:
            break
        rows[h.n]["job"] = free.pop()
    idle = [h for h in lived if rows[h.n]["job"] < 0]
    if not idle:
        return
    # How short each is decides how many go there. A few change over each day.
    worst = sum(sorted(t["wear"].values())[-5:]) / 5 / lava.FULL
    need = {
        PITS: 0.7 + 7 * (1 - t["ore"] / room(t, "ore")),
        LEDGES: 0.7 + 8 * (1 - t["food"] / room(t, "food")),
        GANG: 1.5 + 3 * worst + 2 * (t["air"] < STUFFY),
    }
    whole = sum(need.values())
    want = {job: round(len(idle) * n / whole) for job, n in need.items()}
    have = {job: [h for h in idle if rows[h.n]["job"] == job] for job in need}
    moves = max(3, len(idle) // 5)
    while moves:
        most = max(need, key=lambda j: len(have[j]) - want[j])
        least = min(need, key=lambda j: len(have[j]) - want[j])
        if len(have[most]) - want[most] < 1 or most == least:
            break
        h = have[most].pop(_pick(seed, "change", day, moves) % len(have[most]))
        rows[h.n]["job"] = least
        have[least].append(h)
        moves -= 1


def _shift(state: dict[str, Any], going: Mapping[str, bool]) -> None:
    """In the afternoon those who work for the city bring what they dug and picked."""
    t = state["trade"]
    strong, skilled = breath(t), _skill(t) >= 3
    dug = (2 + skilled + t["levels"]["pits"] // 2) * strong // 100 if going["hoist"] else 1
    grew = (2 + skilled + t["levels"]["ledges"] // 2) * strong // 100
    first = state["hour"] // 24 * 31 % max(1, len(HOMES))  # so nobody is always the last one there
    for h in HOMES[first:] + HOMES[:first]:
        row = t["rows"][h.n]
        if row["job"] >= 0 or not row["p"]:
            continue
        if row["job"] == GANG:
            pay_out(t, row, STIPEND)
            row["d"][1] += 1
            row["sold"] += 1
            continue
        what, n = ("ore", dug) if row["job"] == PITS else ("food", grew)
        got = _deliver(t, row, what, max(1, n))
        t["tally"]["dug" if what == "ore" else "grown"] += got
        row["d"][0] += got
        row["made"] += got
        if row["d"][2] < 3:  # the stores are full, or it was a poor day: they sweep streets instead
            pay_out(t, row, 3 - row["d"][2])
            row["d"][1] += not got
            row["sold"] += not got


def _wages(state: dict[str, Any]) -> None:
    """In the evening whoever worked is paid by whom they worked for, and the houses pay their rent."""
    t = state["trade"]
    for h in HOMES:
        row = t["rows"][h.n]
        if row["job"] < 0 or not row["p"]:
            continue
        boss = t["rows"][row["job"]]
        if not boss["on"] or boss["t"] < WAGE:
            row["job"] = PITS  # there is always room in the pits
            continue
        pay = max(WAGE, (boss["t"] - PURSE) // 6)  # a good day is a good day for all of them
        _spend(boss, pay)
        row["t"] += pay
        row["d"][2] += pay
        row["d"][1] += 1
        row["sold"] += 1
    owed = [h for role in KEEPS for h in _BY[role]]
    for h in sorted(owed, key=lambda h: _pick(state["seed"], "pay", state["hour"], h.n)):
        if t["rows"][h.n]["t"] < 40:
            pay_out(t, t["rows"][h.n], STIPEND)
    for h in HOUSES:
        row, lord = t["rows"][h.n], LANDLORD[h.n]
        if h.role in ("home", "guild") or not row["on"] or row["t"] < 14:
            continue
        _spend(row, 1)
        if lord < 0:
            t["chest"] += 1
        else:
            _took(t["rows"][lord], 1, 0)


def _spenders(state: dict[str, Any], what: str, many: int) -> int:
    """People from elsewhere go through the shops with money of their own."""
    t, seed, hour = state["trade"], state["seed"], state["hour"]
    got = 0
    for i in range(many):
        n = _pick(seed, "guest", what, hour, i)
        for turn, kind in enumerate(("ware", "cook", "show" if n % 2 else "brew")):
            seller = shop(t, n % len(HOUSES), kind, hour, seed + i * 3 + turn, wide=24)
            if seller >= 0:
                t["up"] += PRICE[HOUSES[seller].role]
                sell(t, seller)
                got += 1
    t["tally"]["guests"] += many
    return got


def bought(t: dict[str, Any], purse: str, what: str, n: int, cost: int) -> int:
    """Bought from outside, for the stores. The money leaves the city."""
    n = put_by(t, what, max(0, min(n, t[purse] // cost)))
    t[purse] -= n * cost
    t["down"] += n * cost
    return n


def _ship(state: dict[str, Any], ship: Mapping[str, Any], going: Mapping[str, bool]) -> list[tuple[str, str]]:  # fmt: skip
    """A ship has tied up: goods go out for money, and food, timber and cloth come in."""
    t, seed = state["trade"], state["seed"]
    t["tally"]["ships"] += 1
    load = (12 if going["lifts"] else 4) + min(4, len(_BY["port"]) // 4) + t["acc"].pop("crates", 0)  # fmt: skip
    those = [h for h in HOUSES if h.role in WARES]
    first = _pick(seed, "load", ship["id"]) % max(1, len(those))
    sent = 0
    for h in those[first:] + those[:first]:
        row = t["rows"][h.n]
        while load and row["on"] and row["g"] >= 4:
            row["g"] -= 1
            pays = PRICE[h.role]
            t["up"] += pays
            t["freight"] += 1
            _taxed(t, row, pays - 1)
            load -= 1
            sent += 1
        if not load:
            break
    for what in ("metal", "lamps"):
        spare = min(12 if going["lifts"] else 4, t[what] - room(t, what) * 2 // 3)
        if spare > 0:
            t[what] -= spare
            t["up"] += spare * (COST[what] + 1)
            t["market"] += spare * COST[what]
            t["freight"] += spare
            sent += spare
    t["tally"]["shipped"] += sent
    carry = 1 if going["lifts"] else 2
    if t["food"] < room(t, "food") * 3 // 5:
        bought(t, "freight", "food", 36 // carry, 2)
    for what in ("timber", "cloth"):
        if t[what] < room(t, what) // 2:
            bought(t, "freight", what, 18 // carry, 2)
    _spenders(state, str(ship["id"]), 2 + _pick(seed, "off", ship["id"]) % 4)
    return [("dock", f"{ship['name']} came down through the hole and tied up at {NAMES['dock']}.")]


def _caravan(state: dict[str, Any]) -> None:
    """Over the bridges, twice a day, whatever the hole in the roof does: a little ore, and people who spend."""
    t = state["trade"]
    if moods.mood(state) == "quake":
        return
    for what, n in (("ore", 14), ("food", 14)):
        if t[what] < room(t, what) // 3:
            bought(t, "freight" if t["freight"] >= 40 else "market", what, n, 2)
    for what in ("timber", "cloth"):
        if t[what] < 12:  # pit props and spider thread
            bought(t, "freight", what, 5, 2)
    if t["lamps"] < 9:  # a few old ones, so that it isn't dark every night while no glass is blown
        bought(t, "freight", "lamps", 2, 3)
    _spenders(state, "caravan", 1 + _pick(state["seed"], "caravan", state["hour"]) % 3)


def _dawn(state: dict[str, Any]) -> list[tuple[str, str]]:
    """A day is counted, and the city takes stock. Gives back what is worth telling."""
    t, seed, day = state["trade"], state["seed"], state["hour"] // 24 + 1
    rows, tally = t["rows"], t["tally"]
    news: list[tuple[str, str]] = []
    going = {m: lava.runs(state, m) for m in lava.MACHINES}
    # Things break. The watch sees most of it in time, and more goes wrong in the dark.
    risk = max(4, 20 - tally["rounds"] // 8) + 6 * t["dark"]
    air = max(-22, min(8, (t["air"] - 550) // 25))
    mood = air + 4 * (not t["dark"]) + 4 * going["lifts"] + 6 * going["engine"] + 3 * going["clock"]
    mood += 5 * going["spit"] - min(8, tally["rough"] // 2)  # a roast now and then
    for h in HOUSES:
        row = rows[h.n]
        row["w"] = min(100, row["w"] + 1)
        if _pick(seed, "crack", day, h.n) % 1000 < risk:
            row["w"] = min(100, row["w"] + 50)
            tally["cracks"] += 1
        if not row["p"]:
            continue
        if row["w"] >= 90 and day % 2:  # the worst of it they patch up themselves
            row["w"] = 80
        aim = (
            30 * row["ate"] + 12 * (row["wash"] <= 4) + 10 * (row["fun"] <= 4)
            + 8 * (row["w"] < 50) + 8 * (row["t"] >= 8) - 3 * min(4, row["ill"]) + mood
        )  # fmt: skip
        row["c"] = max(0, min(100, row["c"] + round((aim - row["c"]) / 3)))
        row["wash"] += 1
        row["fun"] += 1
        if t["air"] >= STUFFY:
            row["ill"] = max(0, row["ill"] - 1)
    t["props"] = max(0, t["props"] - 1)
    t["food"] -= t["food"] // 14  # what keeps too long feeds the mushrooms
    t["ore"] -= t["ore"] // 20  # and some of every heap rolls away
    news += _doors(t, seed, day)
    news += _people(t, seed, day)
    news += _works(t)
    _jobs(t, seed, day)
    t["days"] = [*t["days"], _count(state, day)][-HISTORY:]
    t["unmet"], t["tally"] = {}, _tally()
    for row in rows:
        row["d"], row["y"] = [0, 0, 0, 0], row["d"]
    return news


def _doors(t: dict[str, Any], seed: int, day: int) -> list[tuple[str, str]]:
    """Trades that can't go on shut, and empty ones find a keeper."""
    news = []
    for h in HOUSES:
        row = t["rows"][h.n]
        if h.role not in SELLS or not row["on"]:
            continue
        # Broke, or nobody has come in for days: either way the shutters come down in the end.
        broke, quiet = row["t"] < 3 and row["g"] < 2, row["d"][1] < 4
        row["low"] = row["low"] + 1 + broke if broke or quiet else max(0, row["low"] - 1)
        if row["low"] < QUIET_DAYS:
            continue
        row["on"], row["low"] = False, 0
        gone = row["was"] = _leave(t, h.n, row["p"])
        beds = _bed(t, len(gone))
        if beds >= 0:
            _join(t, beds, gone)
        else:
            t["tally"]["left"] += len(gone)
        t["chest"] += row["t"]
        row["t"] = 0
        t["tally"]["shut"] += 1
        news.append((h.id, f"{h.name} put its shutters up. It waits for a new keeper."))
    shut = [h for h in HOUSES if h.role in SELLS and not t["rows"][h.n]["on"]]
    # What people looked for in vain comes first.
    asked = t["unmet"]
    shut.sort(
        key=lambda h: (
            -asked.get("ware" if h.role in WARES else h.role, 0),
            _pick(seed, "open", day, h.n),
        )
    )
    # A few dozen shops always stand empty. The more there are, the more people dare it.
    for h in shut[: max(int(day % 4 == 0), (len(shut) - 24) // 12)]:
        if t["chest"] < LOAN * 2:
            break
        row = t["rows"][h.n]
        keepers = _keepers(t, row.get("was", ()))
        if not keepers:
            continue
        _join(t, h.n, keepers)
        row["was"] = []
        row.update(on=True, w=min(row["w"], 20), c=65, low=0, g=0, l=3, ate=True, ill=0)
        t["chest"] -= LOAN
        row["t"] += LOAN
        t["tally"]["opened"] += 1
        news.append((h.id, f"{h.name} opened its doors again, with a new keeper."))
    return news


def _keepers(t: dict[str, Any], but: Iterable[str]) -> list[str]:
    """Two who would like a shop of their own: lodgers, or grown children from a full home. Not whoever failed
    with this very one, nor who keeps the lodging."""
    for h in (*_BY["bed"], *HOMES):
        if h.role == "home" and t["rows"][h.n]["p"] < 4:
            continue
        free = [k for k in folk(t, h.n)[1:] if k not in but][-2:]
        if len(free) == 2:
            return _leave(t, h.n, 2, free)
    return []


BEDS = 12  # in a lodging


def _bed(t: Mapping[str, Any], people: int) -> int:
    for h in _BY["bed"]:
        row = t["rows"][h.n]
        if row["on"] and row["w"] < 90 and row["p"] + people <= BEDS:
            return h.n
    return -1


def _people(t: dict[str, Any], seed: int, day: int) -> list[tuple[str, str]]:
    """People come over the bridges where life is good and there is a bed, and leave where it isn't."""
    mood, came = content(t), 0
    for i in range(0 if mood < 60 else 1 + (mood - 60) // 20):
        n = 1 + _pick(seed, "came", day, i) % 3
        bed = _bed(t, n)
        if bed < 0:
            break
        _join(t, bed, _born(t, n))
        t["rows"][bed]["t"] += n * BRINGS
        t["up"] += n * BRINGS
        came += n
    t["tally"]["came"] += came
    # From the lodgings to a home with a hammock free, once there is no shop to take over.
    homes = [h for h in HOMES if 0 < t["rows"][h.n]["p"] < 4 and t["rows"][h.n]["c"] >= 60]
    homes += [h for h in HOMES if not t["rows"][h.n]["p"]]
    homes.sort(key=lambda h: _pick(seed, "move", day, h.n))
    for b in _BY["bed"]:
        if t["rows"][b.n]["p"] > 6 and homes:
            _join(t, homes.pop().n, _leave(t, b.n, 1))
    for h in HOUSES:
        row = t["rows"][h.n]
        # Most who go are unhappy, and now and then one only wants to see the sky.
        n = _pick(seed, "left", day, h.n)
        if row["p"] > 1 and (n % 300 == 0 or (row["c"] < 25 and n % 6 == 0)):
            _leave(t, h.n, 1)
            t["tally"]["left"] += 1
    return [("", f"{came} people came over the bridges to live here.")] if came >= 4 else []


def _works(t: dict[str, Any]) -> list[tuple[str, str]]:
    """What the chest can spare goes into the city, and the money to those who build."""
    if t["building"]:
        what = t["building"]
        t["building"] = None
        t["levels"][what] += 1
        return [("", f"The city finished {WORKS[what]}.")]
    what = min(WORKS, key=lambda k: t["levels"][k])
    if t["levels"][what] < MOST_LEVEL and t["chest"] >= WORK_COST * 2 and t["parts"] >= WORK_PARTS + 30:  # fmt: skip
        t["parts"] -= WORK_PARTS
        t["market"] += WORK_PARTS * COST["parts"]
        t["chest"] -= WORK_PARTS * COST["parts"]
        _share(t, WORK_COST - WORK_PARTS * COST["parts"])
        t["building"] = what
        return []
    if t["chest"] > 2400:  # more than it can use: a feast, and everybody gets a little
        n = _share(t, t["chest"] - 1200)
        return [("helm", f"The city gave a feast, and 2 {MONEY}s each to {n} houses.")]
    return []


def _share(t: dict[str, Any], n: int) -> int:
    """From the chest to whoever lives here, the poorest first, two each. Gives back how many got them."""
    got = 0
    for h in sorted(HOUSES, key=lambda h: t["rows"][h.n]["t"]):
        if not t["rows"][h.n]["p"]:
            continue
        if n < 2:
            break
        n -= pay_out(t, t["rows"][h.n], 2)
        got += 1
    return got


def _help(t: dict[str, Any]) -> None:
    """Neither the stores nor the dock nor the chest stands still for want of money: each helps the other out."""
    for purse, least in (("freight", 160), ("market", 360)):
        if t[purse] < least and t["chest"] > 100:
            n = min(least - t[purse], t["chest"] - 100)
            t[purse] += n
            t["chest"] -= n
    for purse, most in (("market", 800), ("freight", 320)):
        if t[purse] > most:
            t["chest"] += t[purse] - most
            t[purse] = most
    if t["chest"] < 100 and t["market"] > 200:
        t["market"] -= 60
        t["chest"] += 60
    spare = coin(t) - PLENTY * sum(r["p"] for r in t["rows"])
    n = max(0, min(spare // 10, t["chest"] - 2 * LEAN))
    t["chest"] -= n
    t["down"] += n


def _beds(t: dict[str, Any]) -> None:
    """Who lodges pays for the night, out of what they earned that day by odd work for the city."""
    for h in _BY["bed"]:
        row = t["rows"][h.n]
        if row["t"] < 60:
            pay_out(t, row, min(row["p"], 4))
        row["d"][1] += row["p"]
        row["d"][0] += row["p"]
        row["sold"] += row["p"]
        row["made"] += row["p"]


def _lamps(t: dict[str, Any]) -> None:
    """In the evening new lamps go up in the streets. With too few of them it is dark until there are more."""
    need = 9
    t["dark"] = t["lamps"] < need
    if not t["dark"]:
        t["lamps"] -= need


def outing_hour(state: Mapping[str, Any], n: int) -> int:
    """Each household has an hour of its own to go out, another one each day."""
    return 9 + _pick(state["seed"], "out", n, state["hour"] // 24) % 11


def hour(state: dict[str, Any]) -> list[tuple[str, str]]:
    """One hour, the one the city's clock shows. Changes ``state``, and gives back what is worth telling: the
    building or place it was at, or nothing, and the words."""
    t, now = state["trade"], state["hour"] % 24
    news = _dawn(state) if now == 5 else []
    news += _mountain(state)
    hands = crews(t)
    _machines(state, now)
    news += _wear(state)
    if 7 <= now < 18:
        news += _gang(state, hands.get(GANG, 0))
    _air(state, hands)
    going = {m: lava.runs(state, m) for m in lava.MACHINES}
    for ship in moods.moored(state):
        if state["hour"] <= ship["lands"] < state["hour"] + 1:
            news += _ship(state, ship, going)
    for h in HOUSES:
        row = t["rows"][h.n]
        if row["on"] and h.role not in ("home", "bed"):
            start = max(7, h.opens) + h.n % 2
            late = 0
            if not going["clock"] and _pick(state["seed"], "late", h.n, state["hour"] // 24) % 3 == 0:  # fmt: skip
                late = 3  # nobody rang, so a third of the city oversleeps and does one shift
            if now == start + late or (now == start + 5 and not late):
                _make(state, h, hands.get(h.n, 0), going)
        if row["p"] and now == outing_hour(state, h.n):
            _outing(state, h, now, going)
    if now in (8, 14):
        _caravan(state)
    if now == 16:
        _shift(state, going)
    if now == 18:
        _lamps(t)
    if now == 19:
        _wages(state)
    if now == 20:
        _beds(t)
    if now == 21:
        _help(t)
    return news


# ── how it is doing ──────────────────────────────────────────────────


def content(t: Mapping[str, Any]) -> int:
    folk: list[tuple[int, int]] = [(r["c"], r["p"]) for r in t["rows"] if r["p"]]
    return round(sum(c * p for c, p in folk) / max(1, sum(p for _, p in folk)))


def _count(state: Mapping[str, Any], day: int) -> dict[str, int]:
    """One line of the city's history, at dawn, about the day before."""
    t = state["trade"]
    rows = t["rows"]
    trading = [h for h in HOUSES if h.role != "home"]
    return {
        "day": day - 1, "people": sum(r["p"] for r in rows), "coin": coin(t), "chest": t["chest"],
        "ore": t["ore"], "metal": t["metal"],
        "goods": sum(rows[h.n]["g"] for h in HOUSES if h.role in (*WARES, "cook")),
        "food": t["food"], "air": t["air"] // 10, "lava": lava.caught(state), "content": content(t),
        "open": sum(1 for h in trading if rows[h.n]["on"]),
        "busy": sum(1 for h in trading if rows[h.n]["d"][1] > 0), "trading": len(trading),
        **t["tally"], "parts": t["parts"], "meals": sum(1 for r in rows if r["p"] and r["ate"]),
        "beaten": t["tally"]["parts"],
    }  # fmt: skip


SHOWN = ("people", "coin", "chest", "ore", "metal", "parts", "goods", "food", "air", "lava", "content",
         "open", "busy", "trading", "meals")  # fmt: skip


def stands(state: Mapping[str, Any]) -> dict[str, Any]:
    """How the whole city is doing now, in numbers, beside the days before."""
    t = state["trade"]
    now = _count(state, 1)
    roles: dict[str, int] = {}
    for role, those in _BY.items():
        roles[role] = sum(t["rows"][h.n]["p"] for h in those)
        roles[f"{role} houses"] = len(those)
    # The day it began in was half over, so its numbers would make any other look good.
    days = t["days"][len(t["days"]) < HISTORY :]
    return {
        "now": {k: now[k] for k in SHOWN},
        "days": [{k: d[k] for k in ("day", *SHOWN)} for d in days],
        "roles": roles,
    }


def money(n: int) -> str:
    return f"a {MONEY}" if n == 1 else f"{n} {MONEY}s" if n else "nothing"


def day_of(state: Mapping[str, Any], h: House, which: str = "d") -> str:
    """What a building did that day, in words written by code. The goods come first, so that a number never has
    to fit the word after it."""
    row = state["trade"]["rows"][h.n]
    made, sold, took, paid = row[which]
    if h.role == "home":
        if not row["p"]:
            return "Nobody lives here now."
        return f"Earned {money(took)} and spent {money(paid)}."
    if h.role in SELLS and not row["on"]:
        return "Shut. It waits for a new keeper."
    why = cold(state, h) if which == "d" else ""
    if h.role in WARES or h.role == "cook":
        line = f"{h.goods}: {made} made, {sold} sold."
    elif h.role in MAKES:
        line = f"{h.goods}: {made}, for the city's stores."
    elif h.role == "store":
        line = f"{h.goods}: {sold} crates kept."
    else:
        line = f"{h.goods}: {sold}."
    return f"{why} {line}".strip() + (f" Took {money(took)}." if took else "")


def works_at(t: Mapping[str, Any], h: House) -> str:
    """Where a home's people work, by its id."""
    job = t["rows"][h.n]["job"]
    return HOUSES[job].id if job >= 0 else JOB_AT[job]


def stock_of(h: House, row: Mapping[str, Any]) -> str:
    """What stands ready to be sold. A song or a bath is no stock."""
    return f"{h.goods}: {row['g']}" if h.role in (*WARES, "cook") and row["on"] else ""


def is_now(state: Mapping[str, Any], h: House, going: Mapping[str, bool] | None = None) -> str:
    row = state["trade"]["rows"][h.n]
    if h.role == "home":
        return "home"
    if not row["on"]:
        return "shut"
    if row["w"] >= 90:
        return "broken"
    if cold(state, h, going):
        return "cold"
    return "open" if is_open(h, state["hour"] % 24) else "closed"


def shown(state: Mapping[str, Any]) -> dict[str, dict[str, Any]]:
    """Every building's business as it is, for whoever looks at the city."""
    t = state["trade"]
    hands, going = crews(t), {m: lava.runs(state, m) for m in lava.MACHINES}
    return {
        h.id: {
            "is": is_now(state, h, going), "people": row["p"], "coin": row["t"],
            "worn": min(100, row["w"]), "hands": hands.get(h.n, 0), "stock": stock_of(h, row),
            "job": works_at(t, h) if h.role == "home" and row["p"] else "",
            "today": day_of(state, h), "before": day_of(state, h, "y") if t["days"] else "",
        }
        for h, row in zip(HOUSES, t["rows"], strict=True)
    }  # fmt: skip


_FROM = {
    "lip": "the beak over the hole is drawn back", "dipper-left": "the left wheel stands still",
    "dipper-right": "the right wheel stands still",
}  # fmt: skip


def why(state: Mapping[str, Any], machine: str) -> str:
    """Why a machine stands still, in words, or nothing when it runs."""
    shut = lava.shut_by(state)
    if machine in shut:
        return "Somebody shut it."
    if machine in lava.OWNS and all(c in shut for c in lava.OWNS[machine]):
        return "Both of its wheels are shut."
    if machine in state["trade"]["broken"]:
        return "It is worn out and broke. The mending gang is on its way."
    if not lava.runs(state, machine):
        return f"No lava comes: {_FROM.get(lava.arm(machine), 'its trough is dark')}."
    return ""


def machine(state: Mapping[str, Any], m: str, job: str) -> dict[str, Any]:
    """One contraption, as the page is told of it."""
    return {
        "job": job, "shut": m in lava.shut_by(state), "worn": min(100, state["trade"]["wear"][m] // 10),
        "heat": lava.heat(state, m), "runs": lava.runs(state, m), "why": why(state, m),
    }  # fmt: skip


def find(words: str, near: tuple[int, int] = (0, 0), most: int = 3) -> list[House]:
    """The buildings somebody's words are about, by name, trade or goods, the nearest first."""
    said = set(re.findall(r"[a-z']{3,}", words.lower())) - {"the", "and", "house", "shop"}
    out = []
    for h in HOUSES:
        named = h.name.lower().removeprefix("the ") in words.lower()
        own = set(re.findall(r"[a-z']{3,}", f"{h.name} {h.kind} {h.goods}".lower()))
        if named or said & own:
            far = (h.x - near[0]) ** 2 + (h.z - near[1]) ** 2
            out.append((-9 * named - len(said & own), far, h.n, h))
    return [h for *_, h in sorted(out, key=lambda x: x[:3])][:most]
