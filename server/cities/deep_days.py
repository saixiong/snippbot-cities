"""The days of the city under the mountain, with nobody watching.

:func:`live` lets hours pass. In each one the machines and the trade go on (:mod:`deep_trade`), the twenty-five
citizens do what their work and purse allow, by the same rules and out of the same stocks as a visitor, people of the
named buildings come to the great places, guests arrive by ship and over the bridges, and what the mountain does is
answered. What happened waits in ``news``, and what was said in ``chats``, until it is put in the record. No model
is asked for anything here. Standard library and this package only.
"""

from __future__ import annotations

from collections.abc import Callable, Mapping
from typing import Any

from . import TownError, deep, deep_talk
from . import deep_lava as lava
from . import deep_mood as moods
from . import deep_trade as trade
from .deep import GUESTS, KEEPER, MACHINES, NAMES, PEOPLE, PERSON, SPOTS, TOGETHER
from .deep_mood import dice
from .deep_trade import HOUSE, HOUSES

WAGE = 4
PUT_BY = 9  # what a citizen carries to work at most; the rest stays at home
OUT = 2  # hours somebody is out after work
PATIENCE = 12  # hours a keeper lets a machine stand that somebody shut
SPARE = 4  # bowls the crowd leaves in the pot
NEWS, CHATS = 400, 40
CREW = "The night crew"


def _next_door(place: str) -> int:
    x, z = SPOTS[place][:2]
    return min(HOUSES, key=lambda h: ((h.x - x) ** 2 + (h.z - z) ** 2, h.n)).n


DOOR = {p: _next_door(p) for p in deep.PLACE}


def live(state: Mapping[str, Any], hours: int = 1) -> dict[str, Any]:
    """The city by itself, an hour at a time, with its people in it."""
    s: dict[str, Any] = deep.copied(dict(state))
    for _ in range(hours):
        was = moods.mood(s)
        deep.begin_hour(s)
        if (now := moods.mood(s)) != was:
            told = moods.TURNS[now] + (" It is " + _ready(s, now) if now != "calm" else "")
            _tell(s, "clock", "mood", told)
        for at, told in trade.hour(s):
            _tell(s, at or "helm", "city", told)
        if s["hour"] % 24 == 5:
            for f in s["folk"].values():
                f["ate"] = False
        _answer(s)
        # First everybody goes where they are going, so that two who meet do meet.
        for p in PEOPLE:
            s["folk"][p["id"]]["at"] = _where(s, p["id"])
        s["folk_hour"] = s["hour"]
        _guests(s)
        for p in PEOPLE:
            _hour(s, p["id"])
        _pairs(s)
        _crowd(s)
        _chatter(s)
        s["news"], s["chats"] = s["news"][-NEWS:], s["chats"][-CHATS:]
    return s


def _ready(s: Mapping[str, Any], mood: str) -> str:
    """Whether the city has done what helps against it."""
    t = s["trade"]
    done = {
        "surge": t["choke"], "ash": t["fans"], "gas": t["fans"], "quake": t["props"] >= 50,
        "closed": t["food"] > trade.room(t, "food") // 2,
    }[mood]  # fmt: skip
    return "ready for it." if done else "not ready for it."


# ── doing ────────────────────────────────────────────────────────────


def _tell(s: dict[str, Any], place: str, action: str, told: str, *who: str) -> None:
    """Something happened, for the record."""
    told = deep.fill(told)
    for w, mark in zip(who, ("{who}", "{other}"), strict=False):
        told = told.replace(mark, deep.name_of(s, w))
        if w in s["folk"]:
            s["folk"][w]["deeds"] += 1
    s["news"].append(
        {"hour": s["hour"], "place": place, "action": action, "told": told, "who": list(who)}
    )


_HEAVY = ("news", "chats", "folk", "said", "patents", "rocks")  # no action changes these in place


def _safely(s: dict[str, Any], run: Callable[[], Any]) -> Any:
    """Runs one action on the city as it is. After a refusal, which is no news, all is as before."""
    t = s["trade"]
    was = {k: v if k in _HEAVY else deep.copied(v) for k, v in s.items() if k != "trade"}
    books = {k: v if k in ("rows", "days") else deep.copied(v) for k, v in t.items()}
    try:
        return run()
    except (deep.Refused, TownError):
        s.update(was)
        t.update(books)
        return None


def _at(s: Mapping[str, Any], who: str) -> str:
    return str(s["where"][who] if who in GUESTS else s["folk"][who]["at"])


def _do(s: dict[str, Any], who: str, action: str, *item: Any) -> bool:
    """One action of the place a citizen or a guest is at, by the rules a visitor has."""
    at, a = _at(s, who), deep.ACTIONS[action]
    if a.kept and deep.closed(s, at):
        return False
    got = _safely(s, lambda: a.run(s, who, *item))
    if got is None:
        return False
    _tell(s, at, action, got[1], who)
    return True


def _hand(s: dict[str, Any], a: str, b: str, item: str, most: int = 2) -> bool:
    """What one brought for the other, when they are at the same place."""
    n = min(most, deep.has(s, a, item), deep.space(s, b, item))
    if n < 1 or _at(s, a) != _at(s, b):
        return False
    deep.take(s, a, item, n)
    deep.put(s, b, item, n)
    _tell(s, _at(s, a), "bring", f"{{who}} brought {{other}} {deep.thing(item, n)}.", a, b)
    return True


def _two(s: dict[str, Any], what: str, a: str, b: str) -> bool:
    """Something for two, when both are there and have what it takes."""
    t = TOGETHER[what]
    parts = deep.split(s, t, a, b)
    if parts is None or not _at(s, a) == _at(s, b) == t.place:
        return False
    for who, item in ((a, parts[0]), (b, parts[1])):
        if item:
            deep.take(s, who, item)
            s["trade"]["chest"] += item == "coin"
    _tell(s, t.place, what, t.run(s, deep.name_of(s, a), deep.name_of(s, b)), a, b)
    return True


# ── what the mountain does, and what is done about it ────────────────


def _answer(s: dict[str, Any]) -> None:
    """There are standing orders for each mood. Whoever is on duty sees to them, also at night. While the clock
    goes they are ready in time; without it, only when it has begun."""
    t = s["trade"]
    ahead = 1 if lava.runs(s, "clock") else 0
    # The bell first: with a warning, everybody closes their own shutters.
    if ahead and moods.within(s, moods.BAD, 2) >= 0:
        _order(s, "mirka", "ring_clock")
    if moods.within(s, ("surge",), ahead) >= 0:
        if not t["choke"] and _city_may(s, "let"):
            _order(s, "oda", "choke")
    elif t["choke"] and _city_may(s, "choke"):
        _order(s, "oda", "let_run")
    foul = moods.within(s, ("gas", "ash"), ahead) >= 0
    if foul or t["air"] < trade.STUFFY:
        if not t["fans"] and t["metal"] >= 12 and _city_may(s, "easy"):
            _order(s, "tansy", "fans_full")
    elif t["fans"] and t["air"] > 700 and _city_may(s, "fans"):
        _order(s, "tansy", "fans_easy")
    if t["props"] < 45 and t["metal"] >= 20 and (ahead and moods.within(s, ("quake",), 6) >= 0):
        _order(s, "rukha", "set_props")
    if t["food"] < trade.room(t, "food") // 4:
        _order(s, "tibbs", "send_caravan")


def _city_may(s: Mapping[str, Any], what: str) -> bool:
    """What a visitor did by hand stays so for a while."""
    who, hour = s["last"].get(what, ["", 0])
    return who in PERSON or not who or s["hour"] - hour >= 6


def _order(s: dict[str, Any], who: str, action: str) -> None:
    """``who`` does it if they are at work, or else the night crew does."""
    place = PERSON[who]["work"]
    got = _safely(s, lambda: deep.ACTIONS[action].run(s, who))
    if got is None:
        return
    if s["folk"][who]["at"] == place:
        _tell(s, place, action, got[1], who)
    else:
        _tell(s, place, action, got[1].replace("{who}", CREW))


# ── where to ─────────────────────────────────────────────────────────


def _has(s: Mapping[str, Any], who: str, item: str) -> int:
    return deep.has(s, who, item)


# For an hour in between: who goes where, and only when there is a reason to.
_ERRANDS: dict[tuple[str, int], tuple[str, Callable[[Mapping[str, Any]], Any]]] = {
    ("nubbin", 14): ("crusher", lambda s: s["trade"]["wear"]["crusher"] > 420),
    ("corwick", 15): ("lungs", lambda s: s["trade"]["air"] < 800),
    ("vashka", 15): ("helm", lambda s: s["pot"] < 10 and _has(s, "vashka", "cap")),
    ("mirka", 14): ("engine", lambda s: s["hour"] // 24 % 3 == 0),
    ("tibbs", 17): ("bazaar", lambda s: s["hour"] // 24 % 4 == 1 and _has(s, "tibbs", "coin")),
    ("osk", 21): ("dangle", lambda s: _has(s, "osk", "lamp") and _has(s, "fenk", "lamp")),
    ("osk", 11): ("glass", lambda s: not _has(s, "osk", "lamp")),
    ("fenk", 11): ("glass", lambda s: not _has(s, "fenk", "lamp")),
    ("karsh", 11): ("smelter", lambda s: not _has(s, "karsh", "ingot")),
    ("dimity", 11): ("engine", lambda s: s["hour"] // 24 % 5 == 2),
    ("rukha", 14): ("lungs", lambda s: s["trade"]["wear"]["lungs"] > 600),
    ("oda", 15): ("scales", lambda s: s["hour"] // 24 % 6 == 4),
    ("zibb", 15): ("bazaar", lambda s: s["hour"] // 24 % 3 == 2 and _has(s, "zibb", "lamp")),
    ("quillon", 16): ("clock", lambda s: s["hour"] // 24 % 4 == 3),
    ("grund", 15): ("crusher", lambda s: _has(s, "grund", "ore") > 1),
}


def _where(s: dict[str, Any], who: str) -> str:
    card, h = PERSON[who], s["hour"] % 24
    base = deep.citizen_at(who, h)
    if moods.mood(s) == "quake":  # nobody strolls: at work, or at home
        return str(card["work"]) if card["start"] <= h < card["end"] else base
    if (go := _ERRANDS.get((who, h))) and go[1](s):
        return go[0]
    if h in _free(card):
        return _evening(s, who)
    return base


def _free(card: Mapping[str, Any]) -> range:
    """When somebody is out for themselves: after work, or before it for those who work late."""
    if card["end"] < 22:
        return range(card["end"], card["end"] + OUT)
    return range(card["start"] - 1 - OUT, card["start"] - 1)


def _evening(s: dict[str, Any], who: str) -> str:
    """Somewhere to go after work: first to eat, then for pleasure, and not where it was last."""
    f, coins, t = s["folk"][who], _has(s, who, "coin"), s["trade"]
    near, hour = DOOR[PERSON[who]["work"]], s["hour"]

    def house(role: str, more: int = 0) -> str:
        n = trade.shop(t, near, role, hour, s["seed"] + sum(map(ord, who)) + more, wide=24)
        return HOUSES[n].id if n >= 0 and coins >= trade.PRICE[HOUSES[n].role] else ""

    def kept(place: str) -> str:
        return "" if coins < 1 or deep.closed({**s, "folk_hour": -1}, place) else place

    if not f["ate"]:
        some = [kept("helm") if s["pot"] > SPARE else "", kept("spit"), house("cook")]
    elif moods.mood(s) == "gas":
        return deep.HOME_OF[who]
    else:
        some = [
            "bazaar" if coins else "", kept("dangle"), "edges", "engine", "patent", "ladder",
            house("brew"), house("bath"), house("show"), house("ware"), house("ware", 5),
        ]  # fmt: skip
    can = [x for x in some if x and x != PERSON[who]["work"]] or [deep.HOME_OF[who]]
    new = [x for x in can if x not in f["last"]] or can
    go = new[dice(s["seed"], "evening", who, hour) % len(new)]
    f["last"] = [*f["last"], go][-4:]
    return go


# ── an hour of somebody's ────────────────────────────────────────────


def _hour(s: dict[str, Any], who: str) -> None:
    card, h, at = PERSON[who], s["hour"] % 24, s["folk"][who]["at"]
    if h == card["end"]:
        _paid(s, who)
    if at == deep.HOME_OF[who]:
        return
    if h in _free(card):
        _go_out(s, who, at)
    elif card["start"] <= h < card["end"]:
        if h == card["start"] and (over := _has(s, who, "coin") - PUT_BY) > 0:
            deep.take(s, who, "coin", over)
            s["trade"]["rows"][HOUSE[deep.HOME_OF[who]].n]["t"] += over
        if h == deep.LUNCH and at == "helm":
            _lunch(s, who)
        elif at == card["work"]:
            if at in MACHINES:
                _look_after(s, who, at)
            _WORK[who](s, h)


def _paid(s: dict[str, Any], who: str) -> None:
    n = min(WAGE, deep.space(s, who, "coin"), s["trade"]["chest"])
    if n > 0:
        s["trade"]["chest"] -= n
        deep.put(s, who, "coin", n)
        _tell(s, PERSON[who]["work"], "pay", f"{{who}} finished work and was paid {trade.money(n)}.", who)  # fmt: skip


_GOT = {
    "cook": "ate at", "ware": "bought something at", "brew": "had a mug at", "bath": "had a bath at",
    "show": "spent an hour at",
}  # fmt: skip


def _go_out(s: dict[str, Any], who: str, at: str) -> None:
    f = s["folk"][who]
    if at in HOUSE:
        h, row = HOUSE[at], s["trade"]["rows"][HOUSE[at].n]
        cost = trade.PRICE.get(h.role, 0)
        if not cost or _has(s, who, "coin") < cost or row["g"] < 1 or not row["on"]:
            return
        deep.take(s, who, "coin", cost)
        trade.sell(s["trade"], h.n)
        f["ate"] = f["ate"] or h.role == "cook"
        of = f" ({h.goods})" if h.role in trade.WARES else ""
        _tell(s, at, h.role, f"{{who}} {_GOT.get(h.role, _GOT['ware'])} {h.name}{of}.", who)
        return
    if at == "helm":
        f["ate"] = _do(s, who, "taste_stew") or f["ate"]
        if f["ate"] and dice(s["seed"], "arms", who, s["hour"]) % 3 == 0:
            _do(s, who, "arm_wrestle")
    elif at == "spit":
        f["ate"] = _do(s, who, "eat_slice") or f["ate"]
    elif at == "bazaar":
        some = deep.BEETLES
        _do(s, who, "bet_beetle", some[dice(s["seed"], "bet", who, s["hour"]) % len(some)])
    elif does := {
        "dangle": "hear_tale", "edges": "dare_dummy", "engine": "pull_lever", "patent": "read_patents",
        "ladder": "climb_ladder",
    }.get(at):  # fmt: skip
        _do(s, who, does)


# At noon things change hands: who brings what to whom.
_BRINGS: dict[str, tuple[tuple[str, str, int], ...]] = {
    "grund": (("gethra", "ore", 2), ("mossa", "ore", 1), ("zibb", "ore", 1)),
    "gethra": (("dorrug", "ingot", 1), ("rukha", "ingot", 2)),
    "dorrug": (("pindle", "part", 2),),
    "pindle": (("razzle", "gizmo", 1),),
    "moll": (("nanna", "cap", 2), ("vashka", "cap", 1)),
    "nubbin": (("oda", "grease", 1), ("tansy", "grease", 1), ("hurm", "grease", 1)),
}


def _lunch(s: dict[str, Any], who: str) -> None:
    """Noon at the inn."""
    for to, item, n in _BRINGS.get(who, ()):
        # What nubbin and dorrug need for a machine they keep.
        if _has(s, who, item) > (item in ("grease", "part") and to != "pindle"):
            _hand(s, who, to, item, n)
    f = s["folk"][who]
    if not f["ate"] and s["pot"] > 1 and _has(s, who, "coin"):
        f["ate"] = _do(s, who, "taste_stew")


def _look_after(s: dict[str, Any], who: str, m: str) -> None:
    """Whoever keeps a machine starts it again when it has stood long enough, and mends it a little each day."""
    t = s["trade"]
    for what in ("lip", m) if m == "highpot" else (m,):
        by, since = s["shut"].get(what, ["", 0])
        if by and s["hour"] - since >= PATIENCE:
            del s["shut"][what]
            of = f" that {deep.name_of(s, by, m)} had shut" if by != who else ""
            thing = "the beak over the hole" if what == "lip" else NAMES[m]
            _tell(s, m, "start", f"{{who}} started {thing}{of or ' again'}. It had stood long enough.".replace("You", "a visitor"), who)  # fmt: skip
    if t["wear"][m] < 300 or not _once(s, who, "mend", 2):
        return
    for item in ("part", "grease"):
        if _has(s, who, item) and _do(s, who, "mend", item):
            return
    if t["parts"] > trade.KEPT["parts"] and deep.space(s, who, "part"):
        t["parts"] -= 1
        deep.put(s, who, "part")
        _do(s, who, "mend", "part")


def _once(s: Mapping[str, Any], who: str, what: str, after: int = 1) -> bool:
    """The hour for what somebody does once a day."""
    return bool(s["hour"] % 24 == PERSON[who]["start"] + after)


def _some(s: Mapping[str, Any], who: str, one_in: int) -> bool:
    return dice(s["seed"], "some", who, s["hour"]) % one_in == 0


def _oda(s: dict[str, Any], h: int) -> None:
    if _once(s, "oda", "count") and lava.runs(s, "dippers"):
        n = 1 + dice(s["seed"], "step", s["hour"]) % 3
        _tell(s, "dippers", "count", f"{{who}} counted buckets. The left wheel is ahead of the right one by {('one', 'two', 'three')[n - 1]}.", "oda")  # fmt: skip


def _brakka(s: dict[str, Any], h: int) -> None:
    if s["trade"]["wear"]["highpot"] >= 150 and h % 3 == 0:
        _do(s, "brakka", "stir_pot")


def _dorrug(s: dict[str, Any], h: int) -> None:
    if _has(s, "dorrug", "ingot") and _has(s, "dorrug", "part") < 3:
        _do(s, "dorrug", "beat_part")
    elif _once(s, "dorrug", "time"):
        _do(s, "dorrug", "keep_time")


_ROCKS = ("Prudence", "Old Wobbly", "Little Sister", "Doorstop", "Sir Lumpsalot", "The Quiet One", "Marjoram", "Tuesday")  # fmt: skip


def _mossa(s: dict[str, Any], h: int) -> None:
    if _has(s, "mossa", "ore"):
        _do(s, "mossa", "feed_crusher")
    elif _once(s, "mossa", "name"):
        _do(s, "mossa", "name_rock", _ROCKS[deep.day(s) % len(_ROCKS)], {"town"})


def _gethra(s: dict[str, Any], h: int) -> None:
    if _has(s, "gethra", "ore") >= 2 and _has(s, "gethra", "ingot") < 3:
        _do(s, "gethra", "pour_ingot")


def _pindle(s: dict[str, Any], h: int) -> None:
    if _has(s, "pindle", "part") >= 2 and _has(s, "pindle", "gizmo") < 2:
        _do(s, "pindle", "cut_gizmo")


def _tansy(s: dict[str, Any], h: int) -> None:
    if s["trade"]["air"] < 700:
        _do(s, "tansy", "pump_by_hand")


def _grund(s: dict[str, Any], h: int) -> None:
    if _has(s, "grund", "ore") < 4 and h % 2 == 0:
        _do(s, "grund", "dig_ore")


def _zibb(s: dict[str, Any], h: int) -> None:
    if _has(s, "zibb", "ore") and _has(s, "zibb", "lamp") < 3:
        _do(s, "zibb", "blow_lamp")
    elif _some(s, "zibb", 6):
        _do(s, "zibb", "blow_shape")


def _mirka(s: dict[str, Any], h: int) -> None:
    if _once(s, "mirka", "read"):
        _do(s, "mirka", "read_drips")


def _ulma(s: dict[str, Any], h: int) -> None:
    if _once(s, "ulma", "dust"):
        _do(s, "ulma", "dust_engine")


def _nubbin(s: dict[str, Any], h: int) -> None:
    if s["trade"]["waste"] >= 30 and h % 2:
        _do(s, "nubbin", "rake_sluice")
    elif _has(s, "nubbin", "grease") < 3 and s["trade"]["waste"] >= 2:
        _do(s, "nubbin", "skim_grease")


def _hurm(s: dict[str, Any], h: int) -> None:
    if not lava.runs(s, "boiler") and s["trade"]["timber"] >= 8:
        _do(s, "hurm", "stoke_boiler")


def _vashka(s: dict[str, Any], h: int) -> None:
    if h % 4 == 1:
        _do(s, "vashka", "turn_spit")


def _corwick(s: dict[str, Any], h: int) -> None:
    if moods.moored(s) or h % 4 == 2:
        _do(s, "corwick", "shift_crates")


def _rukha(s: dict[str, Any], h: int) -> None:
    if _has(s, "rukha", "ingot") >= 2:
        _do(s, "rukha", "cast_big")
    elif s["trade"]["props"] < 30 and s["trade"]["metal"] > 60:
        _do(s, "rukha", "set_props")


def _quillon(s: dict[str, Any], h: int) -> None:
    if any("quillon" not in s["unloaded"].get(x["id"], []) for x in moods.moored(s)[:1]):
        _do(s, "quillon", "unload_ship")


def _tibbs(s: dict[str, Any], h: int) -> None:
    if _once(s, "tibbs", "price"):
        n = trade.price(s["trade"], "ore")
        how = "dear" if n > trade.COST["ore"] else "at its usual price"
        _tell(s, "scales", "price", f"{{who}} wrote on the door that ore is {how} today.", "tibbs")


def _karsh(s: dict[str, Any], h: int) -> None:
    if _has(s, "karsh", "ingot"):
        _do(s, "karsh", "sharpen")


def _nanna(s: dict[str, Any], h: int) -> None:
    if s["pot"] < 24 and _has(s, "nanna", "cap") > (s["pot"] >= 10):
        _do(s, "nanna", "bring_stew")
    elif _once(s, "nanna", "treat", 6):  # the household that has it hardest gets a pot sent round
        h_ = deep.saddest(s)
        row = s["trade"]["rows"][h_.n]
        row["c"], row["ate"] = min(100, row["c"] + 10), True
        _tell(s, "helm", "treat", f"{{who}} sent a pot of stew to {h_.name}, because they looked as if they needed one.", "nanna")  # fmt: skip


def _dimity(s: dict[str, Any], h: int) -> None:
    if _once(s, "dimity", "file"):
        some = deep.DATA["refusals"]
        why = some[dice(s["seed"], "why", deep.day(s)) % len(some)]
        s["trade"]["tally"]["stamps"] += 3
        _tell(s, "patent", "refuse", f"{{who}} turned down an invention, because {why}.", "dimity")


def _razzle(s: dict[str, Any], h: int) -> None:
    if _has(s, "razzle", "gizmo"):
        _do(s, "razzle", "sell_gizmo")


def _moll(s: dict[str, Any], h: int) -> None:
    if s["ripe"] > 2 and _has(s, "moll", "cap") < 4:
        _do(s, "moll", "pick_cap")
    elif s["ripe"] < 6 and s["trade"]["waste"] >= 12:
        _do(s, "moll", "muck_beds")


def _osk(s: dict[str, Any], h: int) -> None:
    if _has(s, "osk", "lamp") > 1 or (_has(s, "osk", "lamp") and s["trade"]["dark"]):
        _do(s, "osk", "hang_lamp")
    elif _once(s, "osk", "climb", 3):
        _do(s, "osk", "climb_ladder")


def _fenk(s: dict[str, Any], h: int) -> None:
    if _once(s, "fenk", "nets"):
        s["trade"]["props"] = min(100, s["trade"]["props"] + 1)
        _tell(s, "dangle", "nets", "{who} mended the nets, and took two socks and a hen out of them.", "fenk")  # fmt: skip


_WORK: dict[str, Callable[[dict[str, Any], int], None]] = {
    "oda": _oda, "brakka": _brakka, "dorrug": _dorrug, "mossa": _mossa, "gethra": _gethra,
    "pindle": _pindle, "tansy": _tansy, "grund": _grund, "zibb": _zibb, "mirka": _mirka,
    "ulma": _ulma, "nubbin": _nubbin, "hurm": _hurm, "vashka": _vashka, "corwick": _corwick,
    "rukha": _rukha, "quillon": _quillon, "tibbs": _tibbs, "karsh": _karsh, "nanna": _nanna,
    "dimity": _dimity, "razzle": _razzle, "moll": _moll, "osk": _osk, "fenk": _fenk,
}  # fmt: skip


def _pairs(s: dict[str, Any]) -> None:
    """What takes two, and what is fetched at somebody's place."""
    for a, b, item in (("zibb", "osk", "lamp"), ("zibb", "fenk", "lamp"), ("gethra", "karsh", "ingot")):  # fmt: skip
        if s["hour"] % 24 == 11 and not _has(s, b, item):
            _hand(s, a, b, item, 1)
    if _at(s, "nubbin") == "crusher":
        _hold(s, "mossa", "part")
        _two(s, "free_jaw", "mossa", "nubbin")
    if _at(s, "corwick") == "lungs":
        _two(s, "big_treadle", "tansy", "corwick")
    if _at(s, "vashka") == "helm" and s["hour"] % 24 == 15:
        _two(s, "long_stew", "nanna", "vashka")
    if _at(s, "mirka") == "engine" and s["hour"] % 24 == 14 and lava.runs(s, "engine"):
        _two(s, "both_levers", "ulma", "mirka")
    if _at(s, "tibbs") == "bazaar" and s["hour"] % 24 == 17:
        _two(s, "beetle_duel", "razzle", "tibbs")
    if _at(s, "osk") == "dangle" and s["hour"] % 24 == 21:
        _two(s, "under_lamps", "fenk", "osk")


def _hold(s: dict[str, Any], who: str, item: str) -> None:
    """Something for the city's work, out of its stores."""
    if not _has(s, who, item) and s["trade"]["parts"] > trade.KEPT["parts"]:
        s["trade"]["parts"] -= 1
        deep.put(s, who, item)


# ── guests, and the crowd ────────────────────────────────────────────

_GUEST_DOES = {
    ("stroud", "dock"): "read_board", ("stroud", "helm"): "taste_stew", ("stroud", "spit"): "eat_slice",
    ("stroud", "bazaar"): "buy_grease", ("bolgur", "helm"): "arm_wrestle", ("bolgur", "hoist"): "ride_hoist",
    ("bolgur", "edges"): "dare_dummy", ("hettie", "engine"): "pull_lever", ("hettie", "ladder"): "climb_ladder",
    ("hettie", "dangle"): "hear_tale", ("hettie", "helm"): "taste_stew", ("orsik", "helm"): "taste_stew",
    ("orsik", "dippers"): "ride_wheel",
}  # fmt: skip


def _guests(s: dict[str, Any]) -> None:
    """Four who come back again and again, with money of their own, and go home in the evening."""
    h, day = s["hour"] % 24, s["hour"] // 24
    for g in GUESTS.values():
        who = g["id"]
        if who in s["where"]:
            n = h - g["start"]
            if h >= g["end"] or n < 0:
                _tell(s, "dock" if g["comes"] == "ship" else "helm", "leave",
                      f"{{who}} left the city, with {deep.carried(s, who)}.", who)  # fmt: skip
                deep.leave(s, who)
                continue
            s["where"][who] = g["goes"][n // 2 % len(g["goes"])]
            if n % 2:
                at = s["where"][who]
                if (who, at) == ("bolgur", "scales"):
                    n = trade.bought(s["trade"], "market", "ore", 8, 2)
                    if n:
                        _tell(s, at, "trade", f"{{who}} sold {deep.thing('ore', n)} to the city's stores.", who)  # fmt: skip
                elif (who, at) == ("orsik", "crusher"):
                    s["trade"]["props"] = min(100, s["trade"]["props"] + 2)
                    _tell(s, at, "inspect", "{who} asked for a railing, and got one, made of three spoons and a door.", who)  # fmt: skip
                elif does := _GUEST_DOES.get((who, at)):
                    _do(s, who, does)
        elif h == g["start"] and day % g["every"] == g["from"] % g["every"]:
            mood = moods.mood(s)
            if mood == "quake" or (g["comes"] == "ship" and mood == "closed"):
                continue
            s["names"][who] = g["name"]
            deep.come(s, who, "dock" if g["comes"] == "ship" else deep.GATE, g["purse"])
            how = "came down on a ship" if g["comes"] == "ship" else "came in over the long bridge"
            _tell(s, s["where"][who], "arrive", f"{{who}} {how}.", who)


def _crowd(s: dict[str, Any]) -> None:
    """People of the named buildings come to the great places too, and pay the city there. They leave enough for a
    visitor."""
    t, hour = s["trade"], s["hour"]
    if moods.mood(s) in ("quake", "gas"):
        return
    for place, cost, there, item in (
        ("helm", 1, s["pot"] > SPARE + 4, "pot"), ("spit", 1, t["food"] > trade.KEPT["food"], "food"),
        ("boiler", 1, lava.runs(s, "boiler") and not t["fans"], ""), ("bazaar", 1, True, ""),
        ("dangle", 1, True, ""),
    ):  # fmt: skip
        if not there or deep.closed(s, place):
            continue
        for i in range(3):
            n = dice(s["seed"], "crowd", place, hour, i)
            row = t["rows"][n // 2 % len(HOUSES)]
            if n % 2 or not row["p"] or row["t"] < cost + 4:
                continue
            row["t"] -= cost
            row["d"][3] += cost
            t["chest"] += cost
            s["visits"][place] = s["visits"].get(place, 0) + 1
            if item == "pot":
                s["pot"] -= 1
            elif item == "food" and s["visits"][place] % 6 == 0:
                t["food"] -= 1


def _chatter(s: dict[str, Any]) -> None:
    """Where two of them are together, they talk now and then."""
    rooms: dict[str, list[str]] = {}
    for who in [*PERSON, *(g for g in GUESTS if g in s["where"])]:
        if (at := _at(s, who)) in deep.PLACE or (at in HOUSE and who in PERSON and at != deep.HOME_OF[who]):  # fmt: skip
            rooms.setdefault(at, []).append(who)
    for at, folk in sorted(rooms.items()):
        for turn in range(1 + len(folk) // 6):
            n = dice(s["seed"], "chat", at, s["hour"], turn)
            if len(folk) < 2 or (n % 3 == 0 and len(folk) < 6):
                continue
            a = folk[n // 3 % len(folk)]
            b = [x for x in folk if x != a][n // 97 % (len(folk) - 1)]
            if lines := deep_talk.compose(s, a, b):
                s["chats"].append({"a": a, "b": b, "place": at, "hour": s["hour"], "lines": lines})


assert set(_WORK) == set(PERSON) and set(KEEPER) == set(SPOTS)
