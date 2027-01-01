"""Northhold's trades: what is dug, sorted, made, carried, sold, eaten and paid, hour by hour.

The chain is closed, and each link is a thing that can be cut (``LINKS``):

    mines > ore at the mouths > thrums haul it > the Sorting House > iron, silver, gold, rough stones
    iron > smithies > picks for the mines (and pots and nails for homes)
    silver, gold, cut stones > forges, cutters, ateliers > fine goods for the nobles, and for the Exchange
    the Exchange sells to caravans (over the snow) and flying boats (from other cities) for coin from outside,
    and buys from them grain, hay, firewood and wine
    grain > bakeries, taverns, eateries > meals for everybody, above all for those who dig
    hay > thrums > they haul ore, carry goods up the ramps, and give wool > the Wool Mill > cloth > weavers
    hot springs > baths, the water trolley (it runs on spring water) and warmth
    rough stones > cutters > cut stones > new wall crystals > warmth inside while it snows outside
    guards by watch at twelve gates > tolls, and nothing stolen at night

Four classes need each other: labourers of Northfoot dig and haul for the crown's wages; artisans of Northleg turn
ore into goods and stand the watch; nobles of Northbod own the trades, buy the fine goods and keep the Deep Purse,
which lends to shops that failed; the court of Northhead taxes, pays the guard and keeps springs, crystals and
trolley. Money only moves: ``books`` holds what came in from outside and what went out. Standard library only.
"""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

from .northhold import (
    HOUSES,
    MINES,
    ROOM,
    VISITOR,
    _job,
    dice,
    kingsnight,
    people_of,
    warmth,
    weather,
)  # fmt: skip

LINKS: dict[str, str] = {
    "mines": "the mines are shut",
    "mammoths": "the thrums are kept in the yard and haul nothing",
    "sorting": "the Sorting House stands still",
    "smithy": "the smithies are cold",
    "cutters": "nobody cuts stones",
    "mill": "the Wool Mill stands still",
    "caravans": "no caravan comes over the snow",
    "boats": "no flying boat lands",
    "trolley": "the trolley stands still",
    "springs": "the sluices of the hot springs are shut",
    "crystals": "nobody tends the wall crystals",
    "guards": "nobody stands the watch",
    "bakers": "the bakeries are cold",
    "exchange": "the Exchange is shut",
}
# The ore of each mine, by twenty: iron, silver, gold, rough stones.
MIX = {"deeplode": (12, 6, 1, 1), "coldvein": (10, 4, 4, 2), "starshaft": (9, 3, 2, 6)}
METALS = ("iron", "silver", "gold", "gems")
PIT = 160  # ore each mine mouth has room for
ORE_ROOM = 240  # at the Sorting House
CROWN_ROOM = {"iron": 160, "silver": 100, "gold": 60, "gems": 80, "wool": 120, "cloth": 120, "tools": 60, "hay": 140}
EX_ROOM = {"grain": 2400, "wood": 240, "wine": 120, "wares": 240, "fine": 80, "cut": 120, "cloth": 120}
HERD = 24  # thrums of the city
LOAD = 8  # baskets a thrum carries in a shift
PRICE = {  # what one pays in the city
    "bread": 1, "meal": 2, "feast": 4, "ware": 3, "tool": 6, "fine": 12,
    "iron": 2, "silver": 4, "gold": 6, "gems": 3, "cloth": 2,
    "grain": 2, "hay": 2, "wood": 2, "wine": 5, "cut": 9,
}  # fmt: skip
SELL_OUT = {"wares": 4, "cloth": 5, "fine": 16, "cut": 13}  # what caravans and boats pay the Exchange
BUY_IN = {"grain": 1, "hay": 1, "wood": 1, "wine": 3}  # what the Exchange pays them
INGOT = {"silver": 8, "gold": 14}  # what the crown's ingots fetch abroad
TAKE_BACK = {"wares": 2, "fine": 9, "cut": 8}  # what the Exchange pays makers
WAGE = 3  # a day, for a hand of the crown's works, a guard or a keeper
GATES = (4, 6, 8)  # guards at each of the three gates of the outer wall, Northleg and Northbod
NEED_WATCH = 3 * sum(GATES)  # on each watch; Northhead's twelve a gate are the royal guard's
ROYAL = 3 * 3 * 12  # the royal guard: three gates, twelve a gate, three watches
TROLLEY_DAY = 560  # loads the trolley takes up in a day
RAMP_DAY = 140  # and the thrums up the ramps, when they are fed
CREW = 8  # of a caravan, for a night in an inn
GUESTS = 4  # of a flying boat
SHELF = {"bakery": 30, "tavern": 24, "inn": 20, "eatery": 18, "smithy": 10, "weaver": 10, "forge": 6, "cutter": 8,
         "atelier": 5, "stall": 12}  # fmt: skip
MAKERS = ("bakery", "tavern", "inn", "eatery", "smithy", "weaver", "forge", "cutter", "atelier", "stall")
FOOD = {"bakery": "bread", "tavern": "meal", "inn": "meal", "eatery": "feast"}
KEEP = 20  # coin a trade keeps when it pays its landlord
TITHE = 30  # coin anybody may have before the crown takes a fifth of the rest each evening
DAYS = 400  # kept of the days gone by

Row = dict[str, Any]


# ── a new city ──


def begin(s: dict[str, Any]) -> None:
    rows: list[Row] = []
    for n, h in enumerate(HOUSES):
        p = people_of(h)
        rows.append({
            "p": p, "c": 6 + p * 2 + (20 if h["role"] not in ("home", "hall") else 0) + (30 if h["tier"] == 2 else 0),
            "g": SHELF.get(h["role"], 0) // 2, "w": dice(s["seed"], "wear", n) % 30, "k": 62, "on": True,
            "low": 0, "h": 0, "got": p, "wash": 0, "fun": 0, "kit": dice(s["seed"], "kit", n) % 5, "fine": 0,
            "b": 0, "job": _job(n, h), "d": [0, 0, 0, 0], "y": [0, 0, 0, 0], "owe": 0,
        })  # fmt: skip
    s["trade"] = t = {
        "rows": rows,
        "crown": 3000, "exchange": 1000, "purse": 2000,
        "store": {"iron": 40, "silver": 20, "gold": 8, "gems": 12, "wool": 20, "cloth": 20, "tools": 30, "hay": 60},
        "pits": dict.fromkeys(MINES, 20), "ore": dict.fromkeys(MINES, 10), "mixed": dict.fromkeys(MINES, 0),
        "ex": {"grain": 1600, "wood": 80, "wine": 30, "wares": 40, "fine": 10, "cut": 20, "cloth": 10},
        "herd": HERD, "fed": HERD, "flow": 100, "crystals": 90, "trolley": 0, "lift": TROLLEY_DAY + RAMP_DAY,
        "worn_tools": 0, "roster": {}, "watch": {"on": 0, "need": NEED_WATCH, "cover": 100}, "unsafe": 0,
        "debt": {"crown": 0, "exchange": 0}, "unmet": {}, "caravan": None, "boats": [], "seen": 0,
        "books": {"began": 0, "up": 0, "down": 0}, "today": _today(), "days": [], "n": 0,
    }  # fmt: skip
    t["books"]["began"] = money(s)
    _roster(s)


def _today() -> dict[str, int]:
    return dict.fromkeys((
        "dug", "hauled", "sorted", "made", "meals", "short", "soup", "sold", "tools", "wool", "cloth", "cut",
        "fine", "up", "down", "stolen", "tolls", "caravans", "boats", "lifted", "unlifted", "baths", "fun",
        "upper_meals", "wages", "unpaid", "crystals", "tithe", "ingots", "bread",
    ), 0)  # fmt: skip


def money(s: Mapping[str, Any]) -> int:
    t = s["trade"]
    return sum(r["c"] for r in t["rows"]) + t["crown"] + t["exchange"] + t["purse"] + sum(s["coin"].values())


def books_hold(s: Mapping[str, Any]) -> bool:
    b = s["trade"]["books"]
    return money(s) == b["began"] + b["up"] - b["down"]


# ── money moves ──


def _purse(s: dict[str, Any], who: Any) -> tuple[dict[str, Any], Any]:
    t = s["trade"]
    if isinstance(who, int):
        return t["rows"][who], "c"
    if who in ("crown", "exchange", "purse"):
        return t, who
    return s["coin"], who


def coin_of(s: dict[str, Any], who: Any) -> int:
    box, key = _purse(s, who)
    return int(box.get(key, 0))


def pay(s: dict[str, Any], frm: Any, to: Any, n: int) -> bool:
    """Moves ``n`` coin, or nothing when there isn't so much."""
    if n <= 0:
        return n == 0
    a, ka = _purse(s, frm)
    if a.get(ka, 0) < n:
        return False
    b, kb = _purse(s, to)
    a[ka] -= n
    b[kb] = b.get(kb, 0) + n
    return True


def _up(s: dict[str, Any], to: Any, n: int) -> None:
    """Coin from outside: a caravan, a boat, a newcomer."""
    b, kb = _purse(s, to)
    b[kb] = b.get(kb, 0) + n
    s["trade"]["books"]["up"] += n
    s["trade"]["today"]["up"] += n


def _down(s: dict[str, Any], frm: Any, n: int) -> int:
    """Coin that leaves for good: what is bought from away, what leavers take."""
    a, ka = _purse(s, frm)
    n = max(0, min(n, a.get(ka, 0)))
    a[ka] -= n
    s["trade"]["books"]["down"] += n
    s["trade"]["today"]["down"] += n
    return n


# ── helpers ──


def cut(s: Mapping[str, Any], link: str) -> bool:
    return bool(s["cut"].get(link))


BY: dict[tuple[str, int | None], list[int]] = {}
for _n, _h in enumerate(HOUSES):
    BY.setdefault((_h["role"], _h["tier"]), []).append(_n)
    BY.setdefault((_h["role"], None), []).append(_n)
NOBLES = BY.get(("home", 2), [])


def _rows_of(s: Mapping[str, Any], role: str, tier: int | None = None) -> list[int]:
    rows = s["trade"]["rows"]
    return [n for n in BY.get((role, tier), ()) if rows[n]["on"]]


def hands(n: int, r: Mapping[str, Any]) -> int:
    h = HOUSES[n]
    if r["p"] <= 0:
        return 0
    if r["job"] == "watch":
        return max(1, r["p"] - 1)
    return max(1, r["p"] // 2) if h["role"] == "home" else max(1, (r["p"] + 1) // 2)


def _roster(s: dict[str, Any]) -> None:
    """Who works where today: hands by job."""
    t = s["trade"]
    roster: dict[str, int] = {}
    for n, r in enumerate(t["rows"]):
        if HOUSES[n]["role"] == "home" or not r["on"]:
            job = r["job"] if HOUSES[n]["role"] == "home" else "goods"  # a shut trade's people haul
            roster[job] = roster.get(job, 0) + hands(n, r)
    t["roster"] = roster


def _lift(s: dict[str, Any], tier: int, n: int) -> int:
    """How much of ``n`` loads can go up to ``tier`` today, and takes it from the day's carrying."""
    if tier == 0 or n <= 0:
        return n
    t = s["trade"]
    got = min(n, t["lift"])
    t["lift"] -= got
    t["today"]["lifted"] += got
    t["today"]["unlifted"] += n - got
    return got


def _chill(s: Mapping[str, Any]) -> bool:
    return warmth(s) < 40


def _cap(n: int, s: Mapping[str, Any]) -> int:
    """Cold hands do three quarters."""
    return n * 3 // 4 if _chill(s) else n


# ── the hour ──


def hour(s: dict[str, Any]) -> None:
    """One hour of trade, after ``s["hour"]`` went up."""
    h = s["hour"] % 24
    t = s["trade"]
    if weather(s) == "frost" and not cut(s, "crystals"):
        t["crystals"] = max(0, t["crystals"] - 1 if s["hour"] % 3 == 0 else t["crystals"])
    if h == 5:
        _dawn(s)
    if h in (0, 8, 16):
        _watch(s, h)
    if h in (7, 13):
        _shift(s)
    if 11 <= h <= 17:
        _caravan(s)
    if h in (10, 16) or (h == 18 and kingsnight(s)):
        _boat(s, h)
    if 9 <= h < 20:
        _outings(s, h)
    if h == 18 and kingsnight(s):
        _kingsnight(s)
    if h == 19:  # after the last outing, before the wages empty the crown's chest
        _soup(s)
        _evening(s)
    if h == 20:
        _beds(s)
    if h == 21:
        _help(s)


def _dawn(s: dict[str, Any]) -> None:
    t = s["trade"]
    t["days"] = [*t["days"], _count(s)][-DAYS:]
    day = s["hour"] // 24
    t["today"] = _today()
    for n, r in enumerate(t["rows"]):
        h = HOUSES[n]
        r["y"], r["d"] = r["d"], [0, 0, 0, 0]
        if h["role"] == "hall":
            continue
        r["w"] = min(100, r["w"] + (1 if dice(s["seed"], "wear", n, day) % 2 else 0))
        r["wash"] += 1
        r["fun"] += 1
        r["kit"] += 1
        r["fine"] += 1
        _content(s, r)
        r["b"] = r["b"] + 1 if r["c"] <= 0 else 0
        if h["role"] in MAKERS and r["on"]:
            # Four days without coin, and with nothing left to sell or nothing sold: it shuts.
            r["low"] = r["low"] + 1 if r["c"] < 3 and (r["g"] < 2 or not r["y"][1]) else 0
            if r["low"] >= 4:
                r["on"], r["low"] = False, 0
                s.setdefault("news_raw", []).append(("shut", n))
        r["got"] = 0
    _mend(s)
    _reopen(s)
    _come_and_go(s, day)
    # The thrums eat first; then they can work and be brushed.
    fed = min(t["herd"], t["store"]["hay"])
    t["store"]["hay"] -= fed
    t["fed"] = fed
    if not cut(s, "mammoths"):
        wool = min(fed // 2, CROWN_ROOM["wool"] - t["store"]["wool"])
        t["store"]["wool"] += max(0, wool)
        t["today"]["wool"] += max(0, wool)
    _roster(s)
    r = t["roster"]
    # Springs: their keepers break the crust that grows in the channels.
    if cut(s, "springs"):
        t["flow"] = max(0, t["flow"] - 40)
    else:
        aim = min(100, r.get("springs", 0) * 100 // 20)
        t["flow"] = min(aim, t["flow"] + 25) if t["flow"] < aim else max(aim, t["flow"] - 5)
    # Crystals: they tire, and their keepers tune them, with a new cut stone now and then.
    cold = 2 + sum(1 for a in range(0, 24, 6) if weather(s, a) in ("frost", "blizzard"))
    t["crystals"] = max(0, t["crystals"] - cold)
    if not cut(s, "crystals"):
        keepers = r.get("crystals", 0)
        stones = min(2, t["ex"]["cut"])
        if stones and pay(s, "crown", "exchange", stones * TAKE_BACK["cut"]):
            t["ex"]["cut"] -= stones
            t["today"]["crystals"] += stones
        else:
            stones = 0
        gain = min(keepers // 6, 6) + stones * 2
        t["crystals"] = min(100, t["crystals"] + gain)
    # The trolley wears; its crew mends it with crown iron.
    t["trolley"] = min(100, t["trolley"] + 3)
    if t["trolley"] >= 20 and t["store"]["iron"] >= 2 and r.get("trolley", 0) + r.get("goods", 0) >= 10:
        t["store"]["iron"] -= 2
        t["trolley"] = max(0, t["trolley"] - 12)
    t["lift"] = (TROLLEY_DAY if trolley_runs(s) else 0) + (RAMP_DAY if fed and not cut(s, "mammoths") else 0)
    if t["unsafe"]:
        t["unsafe"] -= 1


def trolley_runs(s: Mapping[str, Any]) -> bool:
    t = s["trade"]
    return not cut(s, "trolley") and t["flow"] >= 30 and t["trolley"] < 100


def _content(s: dict[str, Any], r: Row) -> None:
    t = s["trade"]
    ate = r["got"] >= r["p"]
    aim = (
        15 + 30 * ate + 12 * (warmth(s) >= 50) + 10 * (r["wash"] <= 2) + 10 * (r["fun"] <= 3)
        + 8 * (r["c"] >= 6) + 10 * (not t["unsafe"]) + 5 * (r["w"] < 60) - 10 * (r["h"] >= 2)
    )  # fmt: skip
    r["k"] += (aim - r["k"]) // 3 if aim < r["k"] else -((r["k"] - aim) // 3)


def _mend(s: dict[str, Any]) -> None:
    """The crown's masons mend the most worn houses, as far as its coin goes, and pay labourers for it."""
    t = s["trade"]
    worn = sorted((r["w"], n) for n, r in enumerate(t["rows"]) if r["w"] >= 70)
    for _, n in reversed(worn[-8:]):
        if t["crown"] < 200:
            break
        goods = [m for m in _rows_of(s, "home", 0) if t["rows"][m]["c"] < 20]
        if not goods:
            goods = _rows_of(s, "home", 0)
        to = goods[dice(s["seed"], "mend", n, s["hour"]) % len(goods)] if goods else "purse"
        pay(s, "crown", to, 6)
        t["rows"][n]["w"] = 20


def _reopen(s: dict[str, Any]) -> None:
    """Trades that are missed most open again in shut houses, with a loan from the Deep Purse."""
    t = s["trade"]
    for role, _ in sorted(t["unmet"].items(), key=lambda x: -x[1])[:3]:
        shut = [n for n, h in enumerate(HOUSES) if h["role"] == role and not t["rows"][n]["on"]]
        if not shut or t["purse"] < 40:
            continue
        n = shut[0]
        r = t["rows"][n]
        if pay(s, "purse", n, 15):
            r["owe"] += 15
            r["on"], r["low"], r["g"] = True, 0, 0
            s.setdefault("news_raw", []).append(("open", n))
    t["unmet"] = {}
    # Shut trades the city doesn't miss open again after a while all the same, when the Purse can lend.
    for n, h in enumerate(HOUSES):
        r = t["rows"][n]
        again = h["role"] in MAKERS and not r["on"] and dice(s["seed"], "again", n, s["hour"]) % 10 == 0
        if again and t["purse"] >= 200 and pay(s, "purse", n, 15):
            r["owe"] += 15
            r["on"], r["low"] = True, 0
            s.setdefault("news_raw", []).append(("open", n))


def _come_and_go(s: dict[str, Any], day: int) -> None:
    t = s["trade"]
    for n, r in enumerate(t["rows"]):
        if r["p"] > 1 and r["k"] < 25 and dice(s["seed"], "leave", n, day) % 4 == 0:
            share = r["c"] // r["p"]
            _down(s, n, share)
            r["p"] -= 1
            s.setdefault("news_raw", []).append(("left", n))


# ── the watch ──


def _watch(s: dict[str, Any], h: int) -> None:
    """The watch changes at 0, 8 and 16. Each guard stands one of the three."""
    t = s["trade"]
    guards = 0 if cut(s, "guards") else t["roster"].get("watch", 0)
    on = guards // 3 + (guards % 3 if h == 8 else 0)
    need = NEED_WATCH * 3 // 2 if kingsnight(s, s["hour"] + 2) else NEED_WATCH
    cover = min(100, on * 100 // max(1, need))
    t["watch"] = {"on": on, "need": need, "cover": cover}
    if h == 0 and cover < 70:
        # Thieves come at night where the gates and lanes are thin.
        lost = 0
        for k in ("wares", "fine", "cut", "grain", "wine"):
            n = t["ex"][k] * (100 - cover) // 400
            t["ex"][k] -= n
            lost += n
        t["today"]["stolen"] += lost
        t["unsafe"] = 3


# ── the shifts ──


def _shift(s: dict[str, Any]) -> None:
    t = s["trade"]
    r, store = t["roster"], t["store"]
    # The mines: two baskets a miner with a good pick, one without. Picks wear out.
    for m in MINES:
        miners = 0 if cut(s, "mines") else r.get(m, 0)
        rate = 2 if store["tools"] > 0 else 1
        dug = max(0, min(PIT - t["pits"][m], _cap(miners * rate, s)))
        t["pits"][m] += dug
        t["today"]["dug"] += dug
        if store["tools"] > 0:
            t["worn_tools"] += miners
            while t["worn_tools"] >= 12 and store["tools"] > 0:
                t["worn_tools"] -= 12
                store["tools"] -= 1
    # The thrums haul from the mouths to the Sorting House; a keeper leads three.
    if not cut(s, "mammoths"):
        strong = min(t["fed"], r.get("yard", 0) // 2 * 3)
        room = ORE_ROOM - sum(t["ore"].values())
        for i, m in enumerate(MINES):
            go = min(t["pits"][m], strong * LOAD // 3 + (1 if i == 0 else 0), max(0, room))
            t["pits"][m] -= go
            t["ore"][m] += go
            room -= go
            t["today"]["hauled"] += go
    # The Sorting House: five baskets a sorter, each mine's ore by its own mix.
    if not cut(s, "sorting"):
        can = _cap(r.get("sorting", 0) * 5, s)
        for m in MINES:
            take = min(t["ore"][m], can // 3 + 1)
            t["ore"][m] -= take
            before = t["mixed"][m]
            t["mixed"][m] += take
            for k, share in zip(METALS, MIX[m], strict=True):
                got = t["mixed"][m] * share // 20 - before * share // 20
                store[k] = min(CROWN_ROOM[k], store[k] + got)
            t["today"]["sorted"] += take
    # The Wool Mill: two bales of cloth a hand, a bale of wool each.
    if not cut(s, "mill"):
        spun = min(store["wool"], _cap(r.get("wool", 0) * 2, s), CROWN_ROOM["cloth"] - store["cloth"])
        store["wool"] -= max(0, spun)
        store["cloth"] += max(0, spun)
        t["today"]["cloth"] += max(0, spun)
    for n, h in enumerate(HOUSES):
        row = t["rows"][n]
        if h["role"] in MAKERS and row["on"] and row["w"] < 90:
            _make(s, n, h, row)


def _buy(s: dict[str, Any], n: int, tier: int, box: dict[str, int], key: str, want: int, price: int,
         to: str) -> int:  # fmt: skip
    """A trade buys its stuff from the crown's store or the Exchange, as far as coin and carrying go."""
    if want <= 0 or (to == "exchange" and cut(s, "exchange")):
        return 0
    row = s["trade"]["rows"][n]
    want = min(want, box.get(key, 0), row["c"] // price)
    want = _lift(s, tier, want)
    if want > 0 and pay(s, n, to, want * price):
        box[key] -= want
        row["d"][2] += want * price
        return want
    return 0


def _make(s: dict[str, Any], n: int, h: Mapping[str, Any], row: Row) -> None:
    t = s["trade"]
    role, tier = h["role"], h["tier"]
    hand = hands(n, row)
    room = SHELF[role] + 2 * hand - row["g"]
    if room <= 0:
        return
    store, ex = t["store"], t["ex"]
    made = 0
    if role in FOOD:
        if role == "bakery" and cut(s, "bakers"):
            return
        per = {"bakery": 4, "tavern": 3, "inn": 3, "eatery": 3}[role]
        can = min(room, _cap(hand * {"bakery": 8, "tavern": 6, "inn": 5, "eatery": 5}[role], s))
        grain = _buy(s, n, tier, ex, "grain", -(-can // per), PRICE["grain"], "exchange")
        made = min(can, grain * per)
        if role == "bakery":
            t["today"]["bread"] += made
        if role == "eatery":
            wine = _buy(s, n, tier, ex, "wine", -(-made // 6), PRICE["wine"], "exchange")
            made = min(made, max(made // 2, wine * 6))
    elif role == "smithy":
        if cut(s, "smithy"):
            return
        iron = _buy(s, n, tier, store, "iron", min(hand * 2, room), PRICE["iron"], "crown")
        # Picks for the mines first, while the crown has few; the rest for homes.
        tools = min(iron, max(0, 40 - store["tools"]))
        if tools and pay(s, "crown", n, tools * PRICE["tool"]):
            store["tools"] += tools
            t["today"]["tools"] += tools
            row["d"][1] += tools * PRICE["tool"]
        else:
            tools = 0
        made = iron - tools
    elif role == "weaver":
        cloth = _buy(s, n, tier, store, "cloth", min(hand, -(-room // 2)), PRICE["cloth"], "crown")
        made = min(room, cloth * 2)
    elif role == "forge":
        made = _buy(s, n, tier, store, "silver", min(hand, room), PRICE["silver"], "crown")
        t["today"]["fine"] += made
    elif role == "cutter":
        if cut(s, "cutters"):
            return
        made = _buy(s, n, tier, store, "gems", min(hand * 2, room), PRICE["gems"], "crown")
        t["today"]["cut"] += made
    elif role == "atelier":
        gold = _buy(s, n, tier, store, "gold", min(hand, room), PRICE["gold"], "crown")
        stones = _buy(s, n, tier, ex, "cut", gold, PRICE["cut"], "exchange")
        made = gold + stones
        t["today"]["fine"] += made
    elif role == "stall":
        made = _buy(s, n, tier, ex, "wares", min(room, hand * 4), TAKE_BACK["wares"] + 1, "exchange")
    row["g"] += made
    row["d"][0] += made
    t["today"]["made"] += made


# ── caravans and boats ──


def _caravan(s: dict[str, Any]) -> None:
    """Every day a caravan of thrums comes over the snow at eleven, or later when a blizzard holds it."""
    t = s["trade"]
    day = s["hour"] // 24
    if t["caravan"] == day or cut(s, "caravans") or weather(s) == "blizzard":
        return
    t["caravan"] = day
    t["today"]["caravans"] += 1
    ex = t["ex"]
    shut = cut(s, "exchange")
    # Toll at the gate, if the gate is held.
    if t["watch"]["cover"] >= 50:
        _up(s, "crown", 10)
        t["today"]["tolls"] += 10
    if not shut:
        for k, most in (("grain", 1300), ("hay", 30), ("wood", 30)):
            box = t["store"] if k == "hay" else ex
            room = (CROWN_ROOM if k == "hay" else EX_ROOM)[k] - box[k]
            n = max(0, min(most, room, t["exchange"] // BUY_IN[k]))
            if k == "hay":  # for the crown's thrums: the Exchange buys it and the crown pays for it
                n = min(n, t["crown"] // PRICE["hay"])
                if n:
                    _down(s, "exchange", n * BUY_IN[k])
                    pay(s, "crown", "exchange", n * PRICE["hay"])
            elif n:
                _down(s, "exchange", n * BUY_IN[k])
            box[k] += n
        for k, most in (("wares", 40), ("cloth", 20), ("fine", 3)):
            n = min(most, ex[k])
            ex[k] -= n
            _up(s, "exchange", n * SELL_OUT[k])
        # Cloth the crown has over what weavers use goes along, and silver ingots from the royal mines.
        _ingots(s, "cloth", 40, 3, 40)
        _ingots(s, "silver", 40, INGOT["silver"], 60)
    _arrive(s, day)
    t["crew"] = CREW


def _arrive(s: dict[str, Any], day: int) -> None:
    """Newcomers come with a caravan when the city is content, has work and bread, and a house has room."""
    t = s["trade"]
    rows = t["rows"]
    folk = sum(r["p"] for r in rows)
    content = sum(r["k"] * r["p"] for r in rows) // max(1, folk)
    last = t["days"][-1] if t["days"] else {}
    # Only to a content city that paid every wage and fed itself without much soup yesterday: work and bread.
    if content < 60 or last.get("unpaid", 0) or last.get("soup", 0) * 4 > folk:
        return
    many = 1 + dice(s["seed"], "come", day) % 3
    room = [n for n, h in enumerate(HOUSES) if h["tier"] == 0 and h["role"] == "home" and rows[n]["p"] < ROOM[0] - 1]
    for i in range(min(many, len(room))):
        n = room[dice(s["seed"], "newcomer", day, i) % len(room)]
        rows[n]["p"] += 1
        _up(s, n, 6)
        s.setdefault("news_raw", []).append(("came", n))


def _ingots(s: dict[str, Any], k: str, keep: int, price: int, most: int) -> None:
    """The crown sells what its store has over ``keep`` abroad, ``most`` at a time: coin from outside."""
    t = s["trade"]
    spare = min(most, max(0, t["store"][k] - keep))
    if spare:
        t["store"][k] -= spare
        _up(s, "crown", spare * price)
        t["today"]["ingots"] += spare


def boats_today(s: Mapping[str, Any]) -> list[dict[str, Any]]:
    """The flying boats of the day: two land at the Perch, and a third with guests on Kingsnight."""
    from .northhold import DATA

    day = s["hour"] // 24
    out = []
    for h in (10, 16, 18):
        at = day * 24 + h
        if h == 18 and not kingsnight(s, at):
            continue
        b = DATA["boats"][dice(s["seed"], "boat", day, h) % len(DATA["boats"])]
        out.append({
            "id": f"b{day}.{h}", "name": b["name"], "from": b["from"], "lands": at, "leaves": at + 3,
            "off": weather(s, at - s["hour"]) == "blizzard" or cut(s, "boats"),
        })  # fmt: skip
    return out


def _boat(s: dict[str, Any], h: int) -> None:
    t = s["trade"]
    if cut(s, "boats") or weather(s) == "blizzard":
        return
    t["today"]["boats"] += 1
    t["guests"] = t.get("guests", 0) + (GUESTS * 3 if h == 18 else GUESTS)
    if cut(s, "exchange"):
        return
    ex = t["ex"]
    n = max(0, min(14, EX_ROOM["wine"] - ex["wine"], t["exchange"] // BUY_IN["wine"]))
    _down(s, "exchange", n * BUY_IN["wine"])
    ex["wine"] += n
    for k, most in (("cut", 18), ("fine", 8)):
        m = min(most, ex[k])
        ex[k] -= m
        _up(s, "exchange", m * SELL_OUT[k])
    _ingots(s, "gold", 20, INGOT["gold"], 25)
    # The Perch's crews unload and are paid by the Exchange.
    crews = [n for n in _rows_of(s, "home", 2) if t["rows"][n]["job"] == "landing"]
    for c in crews:
        pay(s, "exchange", c, 1)


# ── households ──


def _sellers(s: dict[str, Any], roles: tuple[str, ...], tier: int, key: Any) -> list[int]:
    t = s["trade"]
    out: list[int] = []
    for role in roles:
        mine = [n for n in _rows_of(s, role, tier) if t["rows"][n]["g"] > 0 and t["rows"][n]["w"] < 90]
        if mine:
            first = dice(s["seed"], "shop", key, role) % len(mine)
            out += mine[first:] + mine[:first]
    return out


def _outings(s: dict[str, Any], h: int) -> None:
    """Each household goes out once a day, at an hour that changes from day to day."""
    t = s["trade"]
    day = s["hour"] // 24
    for n, row in enumerate(t["rows"]):
        if row["p"] <= 0 or 9 + (n * 7 + day) % 11 != h:
            continue
        tier = HOUSES[n]["tier"]
        _eat(s, n, row, tier, day)
        _wash(s, n, row, tier)
        _fun(s, n, row, tier)
        _wares(s, n, row, tier, day)
        if tier == 2 and row["job"] == "purse":
            _fine(s, n, row, day)
        wood = _chill(s) and not cut(s, "exchange") and t["ex"]["wood"] and _lift(s, tier, 1)
        if wood and pay(s, n, "exchange", PRICE["wood"]):
            t["ex"]["wood"] -= 1


def _sell(s: dict[str, Any], buyer: int, seller: int, many: int, price: int) -> int:
    t = s["trade"]
    r = t["rows"][seller]
    many = min(many, r["g"], t["rows"][buyer]["c"] // price if buyer != seller else r["g"])
    if many <= 0:
        return 0
    if buyer != seller and not pay(s, buyer, seller, many * price):
        return 0
    r["g"] -= many
    r["d"][1] += many * price if buyer != seller else 0
    t["today"]["sold"] += many * price if buyer != seller else 0
    return many


def _eat(s: dict[str, Any], n: int, row: Row, tier: int, day: int) -> None:
    t = s["trade"]
    want = row["p"]
    # The cheapest first below, the finest first above; and from the tier below when its own has nothing left.
    order = {0: ("bakery", "tavern", "inn", "eatery"), 1: ("bakery", "tavern", "eatery", "inn"),
             2: ("eatery", "inn", "tavern", "bakery")}[min(tier, 2)]  # fmt: skip
    got = 0
    if HOUSES[n]["role"] in FOOD and row["on"]:  # a baker's or innkeeper's family eats from its own shelf
        got += _sell(s, n, n, want, 0)
    near = _sellers(s, order, tier, (n, day))[:5]
    if tier:
        near += _sellers(s, order, tier - 1, (n, day, "below"))[:3]
    for m in near:
        if got >= want:
            break
        if HOUSES[m]["tier"] < tier and not _lift(s, tier, min(want - got, t["rows"][m]["g"])):
            continue
        role = HOUSES[m]["role"]
        price = PRICE[FOOD[role]]
        if m == n:  # a baker's own family eats from its shelf
            got += _sell(s, n, n, want - got, price)
            continue
        got += _sell(s, n, m, want - got, price)
    if got < want:
        for role in order:
            t["unmet"][role] = t["unmet"].get(role, 0) + 1
    row["got"] += got
    t["today"]["meals"] += got
    if tier > 0:
        t["today"]["upper_meals"] += got
    if row["got"] < want:
        t["today"]["short"] += 1
    row["h"] = row["h"] + 1 if row["got"] * 2 < want else 0


def _wash(s: dict[str, Any], n: int, row: Row, tier: int) -> None:
    t = s["trade"]
    if row["wash"] < 2 or t["flow"] < 30:
        return
    # Hot water from the springs, fetched home; the others pay at the Warmhouse and the Steaming Halls.
    if tier == 0 or pay(s, n, "crown", 1 + tier):
        row["wash"] = 0
        t["today"]["baths"] += 1


def _fun(s: dict[str, Any], n: int, row: Row, tier: int) -> None:
    t = s["trade"]
    if row["fun"] < 2:
        return
    if tier == 0:
        if pay(s, n, _first(s, "tavern", 0, n), 1) or _rows_of(s, "hall", 0):
            row["fun"] = 0
    elif pay(s, n, "crown", 1 + tier):  # the playhouse; the Pit and the Singing Glacier
        row["fun"] = 0
    if row["fun"] == 0:
        t["today"]["fun"] += 1


def _first(s: dict[str, Any], role: str, tier: int, key: Any) -> Any:
    rows = _rows_of(s, role, tier)
    return rows[dice(s["seed"], "first", key, s["hour"] // 24) % len(rows)] if rows else "nobody"


def _wares(s: dict[str, Any], n: int, row: Row, tier: int, day: int) -> None:
    t = s["trade"]
    if row["kit"] < 5 or row["c"] < 8:
        return
    at = min(tier, 1)
    for m in _sellers(s, ("stall", "smithy", "weaver"), at, (n, day, "w"))[:4]:
        if m == n or not _lift(s, tier if tier > at else 0, 1):
            continue
        if _sell(s, n, m, 1, PRICE["ware"]):
            row["kit"] = 0
            return
    t["unmet"]["stall"] = t["unmet"].get("stall", 0) + 1


def _fine(s: dict[str, Any], n: int, row: Row, day: int) -> None:
    """A noble house buys fine work every few days, and goods from away when it has plenty."""
    if row["fine"] >= 3 and row["c"] >= 30:
        for tier, role in ((2, "atelier"), (1, "forge")):
            sellers = _sellers(s, (role,), tier, (n, day, "f"))
            if sellers and _lift(s, 2 if tier == 1 else 0, 1) and _sell(s, n, sellers[0], 1, PRICE["fine"]):
                row["fine"] = 0
                break
    if row["c"] > 90:
        _down(s, n, (row["c"] - 60) // 3)  # from the boats: wine, silk, books from the south


def _soup(s: dict[str, Any]) -> None:
    """After the last outing the Ribhall feeds those who couldn't buy enough today, with grain the crown pays for."""
    t = s["trade"]
    if cut(s, "exchange"):
        return
    for row in t["rows"]:
        short = row["p"] - row["got"]
        if short <= 0 or row["p"] <= 0:
            continue
        grain = -(-short // 3)
        if t["ex"]["grain"] >= grain and pay(s, "crown", "exchange", grain * PRICE["grain"]):
            t["ex"]["grain"] -= grain
            row["got"] = row["p"]
            row["h"] = 0
            t["today"]["soup"] += short


def _kingsnight(s: dict[str, Any]) -> None:
    """The great games in the Pit and the ball: the nobles pay for their seats, and the crown feasts Northfoot."""
    t = s["trade"]
    for n in _rows_of(s, "home", 2):
        pay(s, n, "crown", 3)
    if t["crown"] > 600:
        for n in _rows_of(s, "home", 0):
            pay(s, "crown", n, 2)


def _evening(s: dict[str, Any]) -> None:
    """Wages of the crown's works and the watch, tax and rent of the trades, the Exchange's share for its clerks."""
    t = s["trade"]
    # The crown's works, the watch, and the court offices the noble houses hold.
    works = {*MINES, "sorting", "yard", "wool", "goods", "trolley", "crystals", "springs", "watch", "purse"}
    rows = t["rows"]
    first = dice(s["seed"], "payday", s["hour"] // 24) % len(rows) if rows else 0
    for n in [*range(first, len(rows)), *range(first)]:  # a short chest is shared, not always the same last ones
        row, h = rows[n], HOUSES[n]
        job = row["job"] if h["role"] == "home" else ("goods" if not row["on"] else "")
        if job in works:
            due = hands(n, row) * WAGE
            if pay(s, "crown", n, due):
                t["today"]["wages"] += due
                row["d"][3] += due
            else:
                t["today"]["unpaid"] += 1
        elif job == "exchange" or h["role"] == "merchant":  # the merchant houses' clerks and porters
            pay(s, "exchange", n, hands(n, row) * WAGE)
        if h["role"] in MAKERS:
            # Makers sell what is left over to the Exchange, which sends it out with caravans and boats.
            over = row["g"] - SHELF[h["role"]] // 2
            k = {"smithy": "wares", "weaver": "wares", "forge": "fine", "atelier": "fine", "cutter": "cut"}.get(
                h["role"]
            )
            if k and over > 0 and not cut(s, "exchange"):
                many = min(over, EX_ROOM[k] - t["ex"][k], t["exchange"] // TAKE_BACK[k])
                if h["role"] == "cutter":
                    many = min(row["g"], EX_ROOM[k] - t["ex"][k], t["exchange"] // TAKE_BACK[k])
                if many > 0 and pay(s, "exchange", n, many * TAKE_BACK[k]):
                    row["g"] -= many
                    t["ex"][k] += many
            # A quarter of what a trade has over its keep goes to the noble house that owns it.
            if row["c"] > KEEP:
                pay(s, n, landlord(n), max(1, (row["c"] - KEEP) // 4))
            if row["owe"] and row["c"] > KEEP + 5:
                back = min(row["owe"], 3)
                if pay(s, n, "purse", back):
                    row["owe"] -= back
        elif row["job"] == "purse" and row["c"] > 120:
            pay(s, n, "purse", (row["c"] - 100) // 2)
        # The crown's tithe: a fifth of what anybody has over thirty.
        if row["c"] > TITHE:
            t["today"]["tithe"] += (row["c"] - TITHE) // 5
            pay(s, n, "crown", (row["c"] - TITHE) // 5)


def landlord(n: int) -> Any:
    """The noble house that owns a trade: one of Northbod's, by a hash of the house."""
    return NOBLES[dice(0, "landlord", HOUSES[n]["id"]) % len(NOBLES)] if NOBLES else "purse"


def _beds(s: dict[str, Any]) -> None:
    """Caravan folk sleep in Northfoot's inns, boat guests in Northbod's."""
    t = s["trade"]
    for tier, key, price in ((0, "crew", 2), (2, "guests", 3)):
        many = t.pop(key, 0)
        inns = _rows_of(s, "inn", tier)
        for i in range(many if inns else 0):
            _up(s, inns[(i + s["hour"]) % len(inns)], price)


def _help(s: dict[str, Any]) -> None:
    """Purses hold each other up; what is far over plenty buys from away."""
    t = s["trade"]
    for who in ("crown", "exchange"):
        if t[who] < 150 and t["purse"] >= 250:
            pay(s, "purse", who, 100)
            t["debt"][who] += 100
        elif t[who] > 900 and t["debt"][who]:
            back = min(t["debt"][who], 100)
            pay(s, who, "purse", back)
            t["debt"][who] -= back
    if t["purse"] < 300:
        for n in _rows_of(s, "home", 2):
            if t["rows"][n]["c"] > 50:
                pay(s, n, "purse", 10)
    # The Exchange pays the crown its customs: a third of what it has over six hundred.
    if t["exchange"] > 600:
        pay(s, "exchange", "crown", (t["exchange"] - 600) // 3)
    # What is far over plenty buys from away: silk, spice, marble, books from the south.
    for who, top in (("crown", 6000), ("exchange", 3000), ("purse", 5000)):
        if t[who] > top:
            _down(s, who, (t[who] - top) // 10 + 1)
    for n, row in enumerate(t["rows"]):
        if row["c"] > 150:
            _down(s, n, (row["c"] - 150) // 10 + 1)


# ── what is told about it ──


def _count(s: Mapping[str, Any]) -> dict[str, Any]:
    """One line for the day that ended."""
    t = s["trade"]
    rows = t["rows"]
    folk = sum(r["p"] for r in rows)
    by_tier = [0, 0, 0]
    content = [0, 0, 0]
    for n, r in enumerate(rows):
        tier = min(2, HOUSES[n]["tier"])
        by_tier[tier] += r["p"]
        content[tier] += r["k"] * r["p"]
    return {
        "day": s["hour"] // 24, "people": folk, "coin": money(s), "crown": t["crown"], "exchange": t["exchange"],
        "purse": t["purse"], "warmth": warmth(s), "flow": t["flow"], "crystals": t["crystals"],
        "content": sum(content) // max(1, folk),
        "moods": [c // max(1, p) for c, p in zip(content, by_tier, strict=True)],
        "open": sum(1 for n, r in enumerate(rows) if r["on"] and HOUSES[n]["role"] not in ("home", "hall")),
        "hungry": sum(1 for r in rows if r["h"] >= 1), "starving": sum(1 for r in rows if r["h"] >= 3),
        "broke": max((r["b"] for r in rows), default=0), "cover": t["watch"]["cover"],
        "stocks": {**t["store"], **{f"x_{k}": v for k, v in t["ex"].items()},
                   "pits": sum(t["pits"].values()), "ore": sum(t["ore"].values())},
        **t["today"],
    }  # fmt: skip


def stands(s: Mapping[str, Any]) -> dict[str, Any]:
    """How the city stands now, and its days, for the page."""
    now = _count(s)
    now.pop("day")
    return {"now": now, "days": s["trade"]["days"][-60:]}


ROLE_WORDS = {
    "home": "a home", "tavern": "a tavern", "inn": "an inn", "bakery": "a bakery", "stall": "a shop",
    "smithy": "a smithy", "weaver": "a weaver's", "forge": "a silver forge", "cutter": "a gem cutter's",
    "merchant": "a merchant house", "eatery": "an eating house", "atelier": "a goldsmith's atelier", "hall": "a hall",
}  # fmt: skip
GOODS = {"bakery": "loaves", "tavern": "bowls", "inn": "suppers", "eatery": "dishes", "smithy": "pots and nails", "weaver": "coats",
         "forge": "silver plates", "cutter": "cut stones", "atelier": "jewels", "stall": "wares"}  # fmt: skip
JOB_WORDS = {
    "deeplode": "Deeplode", "coldvein": "Coldvein", "starshaft": "Starshaft", "sorting": "the Sorting House",
    "yard": "Tusk Yard", "wool": "the Wool Mill", "goods": "the Goods Station", "watch": "the watch at the gates",
    "crystals": "the wall crystals", "exchange": "the Exchange", "trolley": "the trolley", "purse": "their own estates",
    "springs": "the hot springs", "landing": "the Perch",
}  # fmt: skip


def shown(s: Mapping[str, Any]) -> dict[str, dict[str, Any]]:
    """What each building is doing, for the page."""
    t = s["trade"]
    h24 = s["hour"] % 24
    out = {}
    for n, h in enumerate(HOUSES):
        r = t["rows"][n]
        role = h["role"]
        if role in ("home", "hall"):
            is_ = "home"
        elif not r["on"]:
            is_ = "shut"
        elif r["w"] >= 90:
            is_ = "broken"
        else:
            is_ = "open" if 7 <= h24 < 21 or role in ("inn", "tavern") else "closed"
        stock = f"{r['g']} {GOODS[role]}" if role in GOODS else ""
        out[h["id"]] = {
            "is": is_, "role": role, "people": r["p"], "coin": r["c"], "worn": r["w"], "hands": hands(n, r),
            "content": r["k"], "stock": stock, "job": JOB_WORDS.get(r["job"], "") if role == "home" else "",
            "today": _deeds(r["d"]), "before": _deeds(r["y"]),
        }  # fmt: skip
    return out


def _deeds(d: list[int]) -> str:
    made, sold, bought, paid = d
    bits = [f"made {made}" if made else "", f"took {sold} coin" if sold else "",
            f"spent {bought} on stock" if bought else "", f"was paid {paid}" if paid else ""]  # fmt: skip
    return ", ".join(b for b in bits if b) or "nothing yet"


__all__ = ["LINKS", "begin", "books_hold", "hour", "money", "pay", "shown", "stands", "VISITOR"]
