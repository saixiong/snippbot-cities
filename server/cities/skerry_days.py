"""The days of High Skerry, with nobody watching: its citizens work, trade, eat and go out.

:func:`live` lets hours pass. In each one the city's machinery runs down a little
(:func:`skerry.tick`), the named buildings trade (:mod:`skerry_trade`), and the nineteen citizens do
what their work and purse allow, with the same rules and stocks a visitor meets. What they did waits
in ``news`` until it is put in the record. No model is asked for anything here, so it goes on whether
one is there or not. Standard library and this package only.
"""

from __future__ import annotations

import copy
from collections.abc import Callable, Mapping
from typing import Any

from . import TownError, load_data, skerry
from . import skerry_sky as sky
from . import skerry_trade as trade
from .skerry import CAN, CHANNEL, KEEPER, PEOPLE, PERSON, PLACE, PLANTS, PURSE, RIPE, SEEDS

SPOTS: dict[str, list[int]] = load_data("skerry_spots")
BEGIN_BITS, PAY = 5, 4
KEEPS = 7  # silver a citizen carries to work; the rest is put by at the bank
BANK = next(h for h in trade.HOUSES if h.kind == "Bank")
PIMS = 4  # of the six beds: the others are for whoever visits
SPARE = 1  # what citizens and the crowd leave in a pot or on a shelf, for a visitor
OUT = 2  # hours somebody is out after work
STAND_STILL = 24  # hours the orrery waits for two visitors before its keeper sees to it
LEAVES = tuple(skerry.DATA["leaves"])
MOST_LEAVES = 12
NEWS = 400
_CITY = frozenset(PERSON)


def _next_door(place: str) -> int:
    x, z, _ = SPOTS[place]
    return min(trade.HOUSES, key=lambda h: (h.x - x) ** 2 + (h.z - z) ** 2).n


DOOR = {p["id"]: _next_door(p["id"]) for p in skerry.PLACES}


def begin(state: Mapping[str, Any]) -> dict[str, Any]:
    """A city whose people begin to live, also one saved before they did. Nothing in it is lost."""
    s = copy.deepcopy(dict(state))
    if "trade" in s:
        s.setdefault("news", [])
        trade.upgrade(s["trade"])
        return s
    s["trade"] = trade.fresh(s["seed"])
    for p in PEOPLE:
        s["bags"].setdefault(p["id"], {}).setdefault("bit", BEGIN_BITS)
    s["trade"]["began"] += purses(s)
    s["folk"] = {
        p["id"]: {"at": skerry.citizen_at(p["id"], s["hour"]), "ate": False, "last": [], "deeds": 0}
        for p in PEOPLE
    }
    s["folk_hour"], s["news"] = s["hour"], []
    return s


def purses(s: Mapping[str, Any]) -> int:
    return sum(b.get("bit", 0) for b in s["bags"].values())


def books_right(s: Mapping[str, Any]) -> bool:
    """No bit of silver came from nowhere, and none is lost."""
    return trade.books_right(s["trade"], purses(s))


def live(state: Mapping[str, Any], hours: int = 1) -> dict[str, Any]:
    """The city by itself, an hour at a time, with its people in it."""
    s = begin(state)
    was = _sky_as_is(s)
    for _ in range(hours):
        fed = s["last"].get("fed")
        skerry.pass_hours(s, 1)
        if s["last"].get("fed") != fed:
            _tell(
                s,
                "station",
                "feed_storm",
                "{who} fed the storm in the Thunderfoot's jar.",
                "wystan",
            )
        for at, told in trade.hour(
            s["trade"],
            {
                "seed": s["seed"], "hour": s["hour"], "rain": skerry.raining(s),
                "lift": s["engine"] >= skerry.LIFTS, "train": s["storm"] >= skerry.RIDE,
                "rough": sky.rough(s),
                "held": sky.shielded(s) and sky.weather(s) in sky.ROUGH,
            },
        ):  # fmt: skip
            _tell(s, at or ("landing" if "lift" in told else "steps"), "city", told)
        _sky_news(s, was)
        if s["hour"] % 24 == 5:
            for f in s["folk"].values():
                f["ate"] = False
        # First everybody goes where they are going, so that two who meet do meet.
        for p in PEOPLE:
            s["folk"][p["id"]]["at"] = _where(s, p["id"])
        s["folk_hour"] = s["hour"]
        for p in PEOPLE:
            _hour(s, p["id"])
        _crowd(s)
        was = _sky_as_is(
            s
        )  # with what somebody steered or raised this hour, which was told already
        s["news"] = s["news"][-NEWS:]
    return s


def _sky_as_is(s: Mapping[str, Any]) -> tuple[str, bool]:
    return sky.weather(s), sky.shielded(s)


_TURNS = {
    "storm": "A storm broke over the city.",
    "snow": "It began to snow on the city.",
    "rain": "It began to rain on the city.",
}


def _sky_news(s: dict[str, Any], was: tuple[str, bool]) -> None:
    """The sky turned, or the crystal was spent."""
    now = _sky_as_is(s)
    if spent := s.pop("spent", None):
        _tell(s, "windhouse", "weather", spent[1])
    if now[0] != was[0]:
        if now[0] in _TURNS:
            told = _TURNS[now[0]]
            if now[0] in sky.ROUGH and now[1]:
                told = sky.in_words(s)
        else:
            told = (
                "The sky cleared." if now[0] == "clear" else "The sky turned grey, and it is dry."
            )
        _tell(s, "windhouse", "weather", told)


# ── doing ────────────────────────────────────────────────────────────


def _tell(s: dict[str, Any], place: str, action: str, told: str, *who: str) -> None:
    """Something happened, for the record."""
    for w, mark in zip(who, ("{who}", "{other}"), strict=False):
        told = told.replace(mark, skerry.name_of(s, w))
        s["folk"][w]["deeds"] += 1
    s["news"].append(
        {"hour": s["hour"], "place": place, "action": action, "told": told, "who": list(who)}
    )


def _do(s: dict[str, Any], who: str, action: str, *item: Any) -> bool:
    """One action of the place a citizen is at, by the rules a visitor has. A refusal is no news."""
    at = s["folk"][who]["at"]
    if skerry.ACTIONS[action].kept and skerry.shut(s, at):
        return False
    was = {k: copy.deepcopy(s[k]) for k in s if k not in ("trade", "news", "folk")}
    chest = s["trade"]["chest"]
    try:
        _, told = skerry.ACTIONS[action].run(s, who, *item)
    except (skerry._No, TownError):
        s.update(was)
        s["trade"]["chest"] = chest
        return False
    _tell(s, at, action, told, who)
    return True


def _has(s: Mapping[str, Any], who: str, *items: str) -> str:
    """The first of these somebody carries."""
    return next((x for x in items if skerry._has(s, who, x)), "")


def _space(s: Mapping[str, Any], who: str, item: str) -> int:
    return skerry._room(item) - skerry._has(s, who, item)


def _hand(s: dict[str, Any], a: str, b: str, item: str, most: int) -> bool:
    """What one brought for the other, when they are at the same place."""
    n = min(most, skerry._has(s, a, item), _space(s, b, item))
    if n < 1 or s["folk"][a]["at"] != s["folk"][b]["at"]:
        return False
    skerry._take(s, a, item, n)
    skerry._put(s, b, item, n)
    _tell(
        s, s["folk"][a]["at"], "bring", f"{{who}} brought {{other}} {skerry.thing(item, n)}.", a, b
    )
    return True


def _draw(s: dict[str, Any], who: str, item: str, store: str, n: int, told: str) -> bool:
    """Something for the city's work, out of its stores."""
    n = min(n, s["trade"][store], _space(s, who, item))
    if n < 1:
        return False
    s["trade"][store] -= n
    skerry._put(s, who, item, n)
    _tell(s, s["folk"][who]["at"], "draw", told.replace("{what}", skerry.thing(item, n)), who)
    return True


# ── where to ─────────────────────────────────────────────────────────


def _dry(s: Mapping[str, Any]) -> int:
    return sum(1 for b in s["beds"] if b and b["grown"] < RIPE and b["wet"] <= 1)


def _where(s: dict[str, Any], who: str) -> str:
    card, h = PERSON[who], s["hour"] % 24
    base = skerry.citizen_at(who, h)
    if (go := _ERRANDS.get((who, h))) and go[1](s):
        return go[0]
    if who == "pim" and base == "gardens":
        if _dry(s) and not _has(s, who, "can") and s["water"] >= CAN * 2:
            return "cistern"
        borrows = _free(s) and not _has(s, who, *SEEDS) and s["folk"][who]["at"] != "seedhouse"
        if borrows and sum(s["seeds"].values()) and s["loans"].get(who, 0) < skerry.LOANS:
            return "seedhouse"
    if h in _free_hours(card):
        return _evening(s, who)
    return base


def _free_hours(card: Mapping[str, Any]) -> range:
    """When somebody is out for themselves: after work, or before it for those who work late."""
    if card["end"] < 22:
        return range(card["end"], card["end"] + OUT)
    return range(card["start"] - 1 - OUT, card["start"] - 1)


def _free(s: Mapping[str, Any]) -> bool:
    mine = sum(1 for b in s["beds"] if b and b["by"] in _CITY)
    return mine < PIMS and any(b is None for b in s["beds"])


def _still(s: Mapping[str, Any]) -> bool:
    """The orrery stands, and has for a while."""
    last = s["last"].get("wound", [None, 0])[1]
    return not s["wound"] and s["hour"] - (last + skerry.WOUND if last else 0) >= STAND_STILL


# Before work, or for an hour in between: who goes where, and only when there is a reason to.
_ERRANDS: dict[tuple[str, int], tuple[str, Callable[[Mapping[str, Any]], Any]]] = {
    ("hollis", 7): ("cistern", lambda s: s["tea"] <= 6 and not _has(s, "hollis", "can")),
    ("hollis", 8): ("gardens", lambda s: s["tea"] <= 6 and not _has(s, "hollis", *PLANTS)),
    ("brom", 9): ("landing", lambda s: not _has(s, "brom", "oil")),
    ("celestine", 10): ("gardens", lambda s: s["larder"] <= 8),
    ("isaura", 10): ("landing", lambda s: _still(s) and not _has(s, "isaura", "oil")),
    ("tamsin", 19): (
        "orrery",
        lambda s: _still(s) and _has(s, "tamsin", "gear") and _has(s, "isaura", "oil"),
    ),
    ("tamsin", 18): ("oddments", lambda s: _has(s, "tamsin", "gear", "lantern")),
    ("corvane", 11): ("the-seed-sorters", lambda s: min(s["seeds"].values()) < 1),
    ("mott", 9): ("cistern", lambda s: s["pot"] < 8 and not _has(s, "mott", "can")),
    ("mott", 10): ("gardens", lambda s: s["pot"] < 8 and not _has(s, "mott", *PLANTS)),
}


def _evening(s: dict[str, Any], who: str) -> str:
    """Somewhere to go after work: first to eat, then for pleasure, and not where it was last."""
    f, bits, t = s["folk"][who], skerry._has(s, who, "bit"), s["trade"]
    near = DOOR[PERSON[who]["work"]]
    now = s["hour"]

    def house(role: str) -> str:
        n = trade.shop(t, near, role, now, s["seed"] + sum(map(ord, who)), wide=24)
        return trade.HOUSES[n].id if n >= 0 else ""

    def up(place: str) -> bool:
        return not skerry.shut({**s, "folk_hour": -1}, place)

    if sky.rough(s) and f["ate"]:
        return "steps"  # nobody strolls in a storm: home, once they have eaten
    if not f["ate"]:
        some = [
            ("kitchen", s["pot"] > SPARE),
            ("ninefold", bits >= 1 and s["larder"] > SPARE and up("ninefold")),
            ("chandelier", bits >= 4 and up("chandelier")),
            (house("meal"), bits >= trade.PRICE["meal"]),
        ]
    else:
        some = [
            ("teapot", bits >= 1 and s["tea"] > SPARE and up("teapot")),
            ("baths", bits >= 1 and s["water"] >= 20 and up("baths")),
            ("steamhouse", bits >= 1 and s["heat"] > SPARE and up("steamhouse")),
            (
                "oddments",
                bits >= 5
                and not _has(s, who, *skerry.CURIOS)
                and max(s["curios"].values()) > SPARE
                and up("oddments"),
            ),
            ("station", bits >= 1 and s["storm"] >= 40),
            ("court", up("court") and _has(s, who, *skerry.CURIOS)),
            ("tree", True),
            (house("ware"), bits >= trade.PRICE["ware"] + 1),
            (house("ware"), bits >= trade.PRICE["ware"] + 3),
            (house("fun"), bits >= trade.PRICE["fun"]),
        ]
    can = [place for place, ok in some if ok and place] or ["kitchen" if not f["ate"] else "tree"]
    new = [p for p in can if p not in f["last"]] or can
    go = new[trade._pick(s["seed"], "evening", who, now) % len(new)]
    f["last"] = [*f["last"], go][-3:]
    return go


# ── an hour of somebody's ────────────────────────────────────────────


def _hour(s: dict[str, Any], who: str) -> None:
    card, h, at = PERSON[who], s["hour"] % 24, s["folk"][who]["at"]
    if at == "steps":
        return
    if h == card["end"]:
        _paid(s, who)
    if h in _free_hours(card):
        _go_out(s, who, at)
        return
    if h >= card["end"]:
        return
    if h == card["start"] and (over := skerry._has(s, who, "bit") - KEEPS) > 0:
        skerry._take(s, who, "bit", over)
        s["trade"]["rows"][BANK.n]["t"] += over
    if h == 13 and at == "kitchen":
        _lunch(s, who)
        return
    if work := _WORK.get(who):
        work(s, at)


def _paid(s: dict[str, Any], who: str) -> None:
    n = min(PAY, PURSE - skerry._has(s, who, "bit"), s["trade"]["chest"])
    if n > 0:
        s["trade"]["chest"] -= n
        skerry._put(s, who, "bit", n)
        _tell(
            s,
            PERSON[who]["work"],
            "pay",
            f"{{who}} finished work and was paid {skerry.thing('bit', n)}.",
            who,
        )


def _go_out(s: dict[str, Any], who: str, at: str) -> None:
    f = s["folk"][who]
    if at in trade.HOUSE:
        h = trade.HOUSE[at]
        cost = trade.PRICE[h.role]
        if skerry._has(s, who, "bit") < cost or s["trade"]["rows"][h.n]["g"] < 1:
            return
        skerry._take(s, who, "bit", cost)
        trade.sell(s["trade"], h.n, h.role)
        f["ate"] = f["ate"] or h.role == "meal"
        got = {"meal": "ate at", "ware": "bought something at", "fun": "spent an hour at"}[h.role]
        of = "" if h.role == "fun" else f" ({h.goods})"
        _tell(s, at, h.role, f"{{who}} {got} {h.name}{of}.", who)
        return
    if at == "ninefold" and not f["ate"]:
        booked = skerry._table(s, who) or _do(s, who, "book_table", "first")
        f["ate"] = bool(booked) and _do(s, who, "dine")
    elif at == "chandelier":
        f["ate"] = _do(s, who, "take_supper") or f["ate"]
    elif at == "kitchen":
        f["ate"] = _do(s, who, "eat") or f["ate"]
    elif at == "station":
        stops = skerry.STOPS
        _ride(s, who, stops[trade._pick(s["seed"], "stop", who, s["hour"]) % len(stops)])
    elif at == "oddments":
        most = max(s["curios"], key=lambda k: s["curios"][k])
        _do(s, who, "buy_curio", most)
    elif at == "court":
        _do(s, who, "bring_gift", _has(s, who, *skerry.CURIOS))
    elif does := {
        "teapot": "drink_tea",
        "baths": "bathe",
        "steamhouse": "steam_bath",
        "tree": "read_lines",
    }.get(at):
        _do(s, who, does)


def _ride(s: dict[str, Any], who: str, stop: str) -> None:
    if s["storm"] < 40 or skerry._has(s, who, "bit") < 1:
        return
    skerry._take(s, who, "bit")
    s["trade"]["chest"] += 1
    s["storm"] -= skerry.RIDE
    _tell(s, "station", "ride", f"{{who}} rode the Thunderfoot to {PLACE[stop]['name']}.", who)
    if stop != "steps":
        s["folk"][who]["at"] = stop


def _lunch(s: dict[str, Any], who: str) -> None:
    """One o'clock at the long table, where things change hands."""
    f = s["folk"][who]
    if who == "pim":
        for to, n in (("mott", 2), ("bramwick", 2)):
            for plant in sorted(PLANTS, key=lambda x: -skerry._has(s, "pim", x)):
                if _hand(s, "pim", to, plant, n):
                    break
        for seed in SEEDS:
            if skerry._has(s, "pim", seed) > 1:
                _hand(s, "pim", "corvane", seed, 1)
    elif who == "bramwick":
        _hand(s, "bramwick", "aldous", "oil", 3)
    elif who == "ysolde":
        _hand(s, "ysolde", "mott", "can", 2)
    if not f["ate"] and s["pot"] > SPARE:
        f["ate"] = _do(s, who, "eat")


def _bramwick(s: dict[str, Any], at: str) -> None:
    if skerry._has(s, "bramwick", "oil") < 3:
        _draw(s, "bramwick", "oil", "oil", 3, "{who} took {what} off the goods lift.")
    sent = s["baskets"][1] if s["baskets"][0] == skerry.day(s) else 0
    if sent < 2 and (food := _has(s, "bramwick", *PLANTS)) and _space(s, "bramwick", "oil") >= 2:
        _do(s, "bramwick", "send_basket", food)


def _ysolde(s: dict[str, Any], at: str) -> None:
    if _dry(s) >= 2 and s["water"] >= CHANNEL + CAN * 3:
        _do(s, "ysolde", "open_channel")
    elif s["water"] >= CAN * 4 and skerry._has(s, "ysolde", "can") < 2:
        _do(s, "ysolde", "fill_can")


def _pim(s: dict[str, Any], at: str) -> None:
    if at == "cistern":
        for _ in range(2):
            _do(s, "pim", "fill_can")
    elif at == "seedhouse":
        most = max(s["seeds"], key=lambda k: s["seeds"][k])
        _do(s, "pim", "borrow_seed", f"{most} seed")
    elif at == "gardens":
        _do(s, "pim", "harvest", _CITY)
        if _free(s) and (
            seed := _has(s, "pim", *sorted(SEEDS, key=lambda x: _beds_of(s, SEEDS[x])))
        ):
            _do(s, "pim", "plant", seed)
        if _dry(s) and _has(s, "pim", "can"):
            _do(s, "pim", "water")


def _beds_of(s: Mapping[str, Any], plant: str) -> int:
    return sum(1 for b in s["beds"] if b and b["plant"] == plant)


def _corvane(s: dict[str, Any], at: str) -> None:
    if at == "the-seed-sorters":
        for plant, n in s["seeds"].items():
            if n < 1:
                s["seeds"][plant] = 2
                _tell(
                    s,
                    at,
                    "seeds",
                    f"{{who}} got two {plant} seeds for the library from the Seed Sorters.",
                    "corvane",
                )
        return
    for plant, n in s["seeds"].items():
        if n > 8:  # more than anybody borrows: they are sown on the city's terraces
            s["seeds"][plant] -= 4
            space = trade.room(s["trade"], "food") - s["trade"]["food"]
            s["trade"]["food"] += max(0, min(4, space))
            _tell(
                s,
                at,
                "seeds",
                f"{{who}} sent four {plant} seeds from the library to the garden terraces.",
                "corvane",
            )
            return
    for seed in SEEDS:
        if skerry._has(s, "corvane", seed):
            # They are the ones Pim brought, so it is Pim who owes less.
            if _do(s, "corvane", "return_seed", seed) and s["loans"].get("pim", 0) > 0:
                s["loans"]["pim"] -= 1
            return
    # A gardener who owes too much and has nothing in the ground could never bring one back.
    owes = s["loans"].get("pim", 0) >= skerry.LOANS
    if owes and not _has(s, "pim", *SEEDS) and not any(b and b["by"] in _CITY for b in s["beds"]):
        s["loans"]["pim"] = 0
        told = "{who} crossed out what {other} owed the library, so that something is sown again."
        _tell(s, at, "write_off", told, "corvane", "pim")


def _food(s: dict[str, Any], who: str, n: int) -> None:
    """From Pim in the gardens, or out of the city's stores when Pim has none to spare."""
    for plant in PLANTS:
        if skerry._has(s, "pim", plant) and _hand(s, "pim", who, plant, n):
            return
    plant = tuple(PLANTS)[s["hour"] // 24 % 3]
    _draw(
        s,
        who,
        plant,
        "food",
        n,
        "{who} fetched {what} out of the city's stores, by way of the gardens.",
    )


def _mott(s: dict[str, Any], at: str) -> None:
    if at == "cistern":
        for _ in range(2):
            _do(s, "mott", "fill_can")
    elif at == "gardens":
        _food(s, "mott", 2)
    elif s["pot"] < 10 and (food := _has(s, "mott", *PLANTS)) and _has(s, "mott", "can"):
        _do(s, "mott", "cook", food)


def _tamsin(s: dict[str, Any], at: str) -> None:
    if at == "oddments":
        for item in ("lantern", "gear"):
            # One gear stays in the pocket for the orrery.
            if skerry._has(s, "tamsin", item) > (item == "gear"):
                _do(s, "tamsin", "sell_make", item)
    elif at == "orrery":
        for who, item in (("tamsin", "gear"), ("isaura", "oil")):
            skerry._take(s, who, item)
        s["wound"] = skerry.WOUND
        skerry._did(s, "wound", "isaura")
        _tell(s, at, "wind", "{who} and {other} wound the Grand Orrery.", "tamsin", "isaura")
    elif at == "cogworks" and s["scrap"] >= 5 and s["hour"] % 3 == 0:
        item = "gear" if skerry._has(s, "tamsin", "gear") < 2 else "lantern"
        if skerry._has(s, "tamsin", item) < 2:
            _do(s, "tamsin", "make", item)


def _aldous(s: dict[str, Any], at: str) -> None:
    if s["engine"] <= 60 and _has(s, "aldous", "oil"):
        _do(s, "aldous", "oil_engine")


def _linnet(s: dict[str, Any], at: str) -> None:
    if at == "windhouse" and _keep_the_field(s):
        return
    low = s["water"] < 36 or s["trade"]["tank"] < trade.room(s["trade"], "tank") // 2
    dry = at == "windhouse" and low and not skerry.raining(s)
    if dry and _do(s, "linnet", "steer", skerry.rain_lies(s)):
        return
    if _morning(s, "linnet", at):
        got = max(0, min(3, trade.room(s["trade"], "scrap") - s["trade"]["scrap"]))
        s["trade"]["scrap"] += got
        told = "{who} held the city beside a drift of wreckage for the scrap catchers."
        _tell(s, at, "hold_course", told, "linnet")


def _keep_the_field(s: dict[str, Any]) -> bool:
    """Whoever reads the sky raises the field before bad weather, and takes it down after."""
    soon = sky.rough_within(s, sky.LAST)
    if sky.shielded(s):
        return soon < 0 and _do(s, "linnet", "lower_field")
    if s["field"]["charge"] < 60:
        _draw(s, "linnet", "oil", "oil", 1, "{who} fetched {what} for the Stormglass.")
        if _has(s, "linnet", "oil") and _do(s, "linnet", "charge_crystal", "oil"):
            return True
    # Just before it comes, or at the end of her day for what comes while she sleeps.
    late = s["hour"] % 24 == PERSON["linnet"]["end"] - 1
    return 0 <= soon <= (sky.LAST if late else 1) and _do(s, "linnet", "raise_field")


def _oona(s: dict[str, Any], at: str) -> None:
    if at != "tree" or s["hour"] % 24 != 10:
        return
    line = LEAVES[skerry.day(s) // 2 % len(LEAVES)]
    mine = [x for x in s["lines"] if x["who"] in _CITY]
    # A visitor's line is never taken down for one of the city's.
    full = len(s["lines"]) >= skerry.MOST_LINES and not mine
    if skerry.day(s) % 2 or full or any(x["text"] == line for x in s["lines"]):
        _do(s, "oona", "read_lines")
        return
    if len(mine) >= MOST_LEAVES or len(s["lines"]) >= skerry.MOST_LINES:
        s["lines"].remove(mine[0])
    _do(s, "oona", "hang_line", line)


def _hollis(s: dict[str, Any], at: str) -> None:
    if at == "cistern":
        _do(s, "hollis", "fill_can")
    elif at == "gardens":
        _food(s, "hollis", 2)
    elif s["tea"] <= 6 and (food := _has(s, "hollis", *PLANTS)):
        _do(s, "hollis", "brew_tea", food)


def _brom(s: dict[str, Any], at: str) -> None:
    if at == "landing":
        _hand(s, "bramwick", "brom", "oil", 2)
    elif s["heat"] <= 5 and _has(s, "brom", "oil"):
        _do(s, "brom", "stoke")


def _wystan(s: dict[str, Any], at: str) -> None:
    if at == "station" and s["storm"] < 50 and s["water"] >= 24:
        s["water"] -= CAN
        s["storm"] += skerry.FED
        skerry._did(s, "fed", "wystan")
        _tell(s, at, "feed_storm", "{who} fed the storm in the Thunderfoot's jar.", "wystan")


def _isaura(s: dict[str, Any], at: str) -> None:
    if at == "landing":
        _hand(s, "bramwick", "isaura", "oil", 1)
    elif _morning(s, "isaura", at):  # what is learned makes tomorrow's work go further
        s["trade"]["tally"]["lessons"] += 4
        told = "{who} showed a class from the city's schools how the Grand Orrery counts the days."
        _tell(s, at, "lesson", told, "isaura")


def _celestine(s: dict[str, Any], at: str) -> None:
    if at == "gardens":
        _food(s, "celestine", 3)
    elif s["larder"] <= 10 and (food := _has(s, "celestine", *PLANTS)):
        _do(s, "celestine", "supply_larder", food)
    elif _morning(s, "celestine", at) and s["larder"] > 3:
        rows = s["trade"]["rows"]
        lived = [h for h in trade.HOUSES if rows[h.n]["p"]]
        sad = min(lived, key=lambda h: (rows[h.n]["c"], h.n))
        s["larder"] -= 1
        rows[sad.n]["c"] = min(100, rows[sad.n]["c"] + 10)
        rows[sad.n]["ate"] = True
        told = f"{{who}} gave the people of {sad.name} a table, because they needed cheering up."
        _tell(s, at, "treat", told, "celestine")


def _morning(s: dict[str, Any], who: str, at: str) -> bool:
    """The hour for what somebody does once a day."""
    card = PERSON[who]
    hour = card["start"] + 1
    hour += hour == card.get("lunch", 13)
    return at == card["work"] and s["hour"] % 24 == hour


def _philippa(s: dict[str, Any], at: str) -> None:
    t = s["trade"]
    if not _morning(s, "philippa", at) or t["chest"] < 3:
        return
    lived = [h for h in trade.HOUSES if t["rows"][h.n]["p"]]
    poor = min(lived, key=lambda h: (t["rows"][h.n]["t"], t["rows"][h.n]["c"], h.n))
    trade.pay_out(t, t["rows"][poor.n], 3)
    told = f"{{who}} sent 3 snippbits from the city's chest to {poor.name}, which had the least."
    _tell(s, at, "alms", told, "philippa")


def _ambrose(s: dict[str, Any], at: str) -> None:
    t = s["trade"]
    cost = trade.COST["parts"] + 1
    if not _morning(s, "ambrose", at) or t["parts"] < 1 or t["chest"] < cost:
        return
    worst = max(trade.HOUSES, key=lambda h: (t["rows"][h.n]["w"], -h.n))
    t["parts"] -= 1
    t["chest"] -= cost
    t["market"] += cost
    t["rows"][worst.n]["w"] = 0
    told = f"{{who}} had {worst.name} mended, with a part out of the city's stores."
    _tell(s, at, "mend", told, "ambrose")


def _nerida(s: dict[str, Any], at: str) -> None:
    if not _morning(s, "nerida", at) or s["water"] < CAN * 4:
        return
    rows = s["trade"]["rows"]
    lived = [h for h in trade.HOUSES if rows[h.n]["p"]]
    due = max(lived, key=lambda h: (rows[h.n]["wash"], -rows[h.n]["t"], -h.n))
    s["water"] -= 2
    rows[due.n]["wash"] = 0
    told = f"{{who}} gave the people of {due.name} a bath and asked nothing for it."
    _tell(s, at, "bath", told, "nerida")


def _marrow(s: dict[str, Any], at: str) -> None:
    """The shelf of curios is filled from the city's own shops."""
    t = s["trade"]
    if not _morning(s, "marrow", at):
        return
    for _ in range(2):
        item = min(s["curios"], key=lambda k: s["curios"][k])
        if s["curios"][item] >= 2:
            break
        shops = [h for h in trade.HOUSES if h.role == "ware" and t["rows"][h.n]["on"]]
        shop = max(shops, key=lambda h: (t["rows"][h.n]["g"], -h.n), default=None)
        price = trade.PRICE["ware"]
        if shop and t["rows"][shop.n]["g"] and t["chest"] >= price:
            t["chest"] -= price
            trade.sell(t, shop.n, "ware")
            told = f"{{who}} got {skerry.thing(item, 1)} for the shelf, by way of {shop.name}."
        else:  # as in poorer days
            told = f"{{who}} found {skerry.thing(item, 1)} on the edge, for the shelf."
        s["curios"][item] += 1
        _tell(s, at, "stock", told, "marrow")
        return
    _tell(s, at, "stock", "{who} polished every curio on the shelf. None was missing.", "marrow")


def _dorian(s: dict[str, Any], at: str) -> None:
    t, cost = s["trade"], 2 * (trade.COST["food"] + 1)
    if not _morning(s, "dorian", at) or t["food"] < 2 or t["chest"] < cost:
        return
    t["food"] -= 2
    t["chest"] -= cost
    t["market"] += cost
    told = "{who} fetched two crates of food out of the city's stores for the suppers."
    _tell(s, at, "draw", told, "dorian")


_WORK: dict[str, Callable[[dict[str, Any], str], None]] = {
    "bramwick": _bramwick, "ysolde": _ysolde, "pim": _pim, "corvane": _corvane, "mott": _mott,
    "tamsin": _tamsin, "aldous": _aldous, "linnet": _linnet, "oona": _oona, "hollis": _hollis,
    "brom": _brom, "wystan": _wystan, "isaura": _isaura, "celestine": _celestine,
    "philippa": _philippa, "ambrose": _ambrose, "nerida": _nerida, "marrow": _marrow,
    "dorian": _dorian,
}  # fmt: skip


# ── the crowd, at the places with a keeper ───────────────────────────


def _crowd(s: dict[str, Any]) -> None:
    """People of the named buildings come to the great places too, and pay the city there. They leave
    enough for a visitor."""
    if sky.rough(s):
        return
    h, day, t = s["hour"], skerry.day(s), s["trade"]
    plates = s["plates"][1] if s["plates"][0] == day else 0
    tubs = s["tubs"][1] if s["tubs"][0] == h else 0
    steam = s["steam"][1] if s["steam"][0] == h else 0
    # the place, what one costs, whether there is one, and what it takes
    for place, cost, there, take in (
        ("teapot", 1, s["tea"] > SPARE, lambda: s.update(tea=s["tea"] - 1)),
        ("baths", 1, s["water"] >= 30 and tubs < 3, lambda: s.update(water=s["water"] - 2, tubs=[h, tubs + 1])),
        ("steamhouse", 1, s["heat"] > 3 and steam < 2, lambda: s.update(heat=s["heat"] - 1, steam=[h, steam + 1])),
        ("ninefold", 2, s["larder"] > 4, lambda: s.update(larder=s["larder"] - 1, dined=s["dined"] + 1)),
        ("chandelier", 2, plates < 3, lambda: s.update(plates=[day, plates + 1])),
        ("station", 1, s["storm"] >= 40, lambda: s.update(storm=s["storm"] - skerry.RIDE)),
        ("oddments", 2, max(s["curios"].values()) > SPARE, lambda: _sold(s)),
    ):  # fmt: skip
        dice = trade._pick(s["seed"], "crowd", place, h)
        if not there or dice % 3 or skerry.shut(s, place):
            continue
        who = trade.HOUSES[dice // 3 % len(trade.HOUSES)]
        row = t["rows"][who.n]
        if not row["p"] or row["t"] < cost + 2:
            continue
        trade._spend(row, cost)
        t["chest"] += cost
        take()
        visits = s.setdefault("crowd", {})
        visits[place] = visits.get(place, 0) + 1


def _sold(s: dict[str, Any]) -> None:
    most = max(s["curios"], key=lambda k: s["curios"][k])
    s["curios"][most] -= 1


assert set(KEEPER) <= set(SPOTS)
