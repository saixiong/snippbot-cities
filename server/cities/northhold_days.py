"""Northhold's hours, in order: the sky, the trades, then where each named citizen is and what they do there.

``live(state, hours)`` gives a new state, at most a day at a time (the caller stores each day with its record).
The sixteen named citizens follow their cards (work from ``start`` to ``end``, then their ``after`` place, then
home), and each of their work hours is a deed of their trade that the rules can show: the words come from the
state by code, never from a model. Standard library and this package only.
"""

from __future__ import annotations

import copy
from collections.abc import Mapping
from typing import Any

from . import northhold_trade as trade
from .northhold import (
    HOUSES,
    PEOPLE,
    PERSON,
    PLACE,
    TIERS,
    clock,
    dice,
    kingsnight,
    next_kingsnight,
    spot_name,
    warmth,
    weather,
)  # fmt: skip

KEPT_NEWS = 400


def live(state: Mapping[str, Any], hours: int = 1) -> dict[str, Any]:
    """Hours pass: at most 24 in one go."""
    if not 0 < hours <= 24:
        raise ValueError("between one hour and a day at a time")
    s = copy.deepcopy(dict(state))
    s.setdefault("news", [])
    s.setdefault("chats", [])
    for _ in range(hours):
        was = weather(s)
        s["hour"] += 1
        trade.hour(s)
        _sky_news(s, was)
        _raw_news(s)
        for p in PEOPLE:
            _citizen(s, p)
        _talks(s)
    s["news"] = s["news"][-KEPT_NEWS:]
    return s


def _news(s: dict[str, Any], who: list[str], place: str, action: str, told: str) -> None:
    s["news"].append({"hour": s["hour"], "who": who, "place": place, "action": action, "told": told})


def _sky_news(s: dict[str, Any], was: str) -> None:
    now = weather(s)
    if now != was:
        _news(s, [], "frostspire", "sky", {
            "clear": "The sky outside cleared; the peaks stand white and sharp.",
            "cloud": "Cloud came down over the peaks.", "snow": "Snow began to fall outside the walls.",
            "frost": "A bitter frost set in outside; the wall crystals drink hard.",
            "blizzard": "A blizzard closed in. No caravan or flying boat moves in it.",
        }[now])  # fmt: skip
    if kingsnight(s) and s["hour"] % 24 == 18:
        _news(s, ["korvin"], "arena", "kingsnight", "Kingsnight began: the great games in the Pit, the ball in Northhead.")


def _raw_news(s: dict[str, Any]) -> None:
    for kind, n in s.pop("news_raw", []):
        h = HOUSES[n]
        where = f"{trade.ROLE_WORDS[h['role']]} in {TIERS[h['tier']]}"
        told = {
            "shut": f"{where.capitalize()} shut its doors; it had nothing left to sell and no coin to buy with.",
            "open": f"{where.capitalize()} opened again on a loan from the Deep Purse.",
            "left": f"Somebody left {where} for good, unhappy with the winter here.",
            "came": f"A newcomer off the caravan moved into {where}.",
        }[kind]
        _news(s, [], h["id"], kind, told)


# ── the citizens ──


def where_is(s: Mapping[str, Any], who: str) -> str:
    """The place a citizen is at now: work, their after-work place, or home (their tier's market or hall)."""
    p = PERSON[who]
    h = s["hour"] % 24
    if p["start"] <= h < p["end"]:
        return str(p["work"])
    if p["end"] <= h < p["end"] + 3 and weather(s) != "blizzard":
        return str(p["after"])
    if kingsnight(s) and p["tier"] >= 1:
        return "ballroom" if p["tier"] >= 2 else "arena"
    return "home"


def _citizen(s: dict[str, Any], p: Mapping[str, Any]) -> None:
    h = s["hour"] % 24
    if not p["start"] <= h < p["end"] or (h - p["start"]) % 3:
        return
    told = WORK[p["id"]](s, p)
    if told:
        _news(s, [p["id"]], p["work"], "work", told)


def _talks(s: dict[str, Any]) -> None:
    """Two citizens at the same after-work place pass the time with a few words of their own."""
    at: dict[str, list[str]] = {}
    for p in PEOPLE:
        place = where_is(s, p["id"])
        if place != "home" and place != p["work"]:
            at.setdefault(place, []).append(p["id"])
    for place, who in at.items():
        if len(who) < 2 or dice(s["seed"], "talk", place, s["hour"]) % 3:
            continue
        a, b = who[0], who[1]
        lines = [
            {"who": x, "text": PERSON[x]["says"][dice(s["seed"], "say", x, s["hour"]) % len(PERSON[x]["says"])],
             "stock": 1}
            for x in (a, b)
        ]  # fmt: skip
        s["chats"].append({"a": a, "b": b, "place": place, "hour": s["hour"], "lines": lines})


def _name(p: Mapping[str, Any]) -> str:
    return str(p["name"])


def _miner(s: dict[str, Any], p: Mapping[str, Any]) -> str:
    t = s["trade"]
    m = p["work"]
    if trade.cut(s, "mines"):
        return f"{_name(p)} found {PLACE[m]['name']} barred and sat on the spoil heap waiting."
    if t["pits"][m] >= trade.PIT:
        return f"{_name(p)} could dig no more: the mouth of {PLACE[m]['name']} is full and the thrums haven't come."
    tool = "a fresh pick" if t["store"]["tools"] > 0 else "a blunt old pick, for want of a new one"
    return f"{_name(p)} dug a shift in {PLACE[m]['name']} with {tool}."


def _keeper(s: dict[str, Any], p: Mapping[str, Any]) -> str:
    t = s["trade"]
    if trade.cut(s, "mammoths"):
        return f"{_name(p)} kept the thrums in their stalls, as ordered, and brushed them for nothing."
    if t["fed"] < t["herd"]:
        return f"{_name(p)} shared out the last hay; {t['herd'] - t['fed']} thrums went hungry today."
    return f"{_name(p)} loaded a thrum with ore baskets for the Sorting House."


def _loader(s: dict[str, Any], p: Mapping[str, Any]) -> str:
    if not trade.trolley_runs(s):
        why = "the springs run thin" if s["trade"]["flow"] < 30 else "it is worn out" if s["trade"]["trolley"] >= 100 else "it was stopped"
        return f"{_name(p)} waited by the goods cars: the trolley stands still, {why}."
    return f"{_name(p)} loaded the goods cars level, and the water car took them up."


def _sorter(s: dict[str, Any], p: Mapping[str, Any]) -> str:
    if trade.cut(s, "sorting"):
        return f"{_name(p)} found the Sorting House shut."
    if not sum(s["trade"]["ore"].values()):
        return f"{_name(p)} had nothing to sort: no ore came down from the mouths."
    return f"{_name(p)} sorted ore at the long table: iron, silver, a little gold, and the rough stones apart."


def _smith(s: dict[str, Any], p: Mapping[str, Any]) -> str:
    if trade.cut(s, "smithy"):
        return f"{_name(p)} sat by a cold forge."
    if s["trade"]["store"]["iron"] <= 0:
        return f"{_name(p)} had no iron to work: the Sorting House sent none."
    return f"{_name(p)} drew out picks for the mines while two walked the wheel."


def _captain(s: dict[str, Any], p: Mapping[str, Any]) -> str:
    w = s["trade"]["watch"]
    if w["cover"] >= 100:
        return f"{_name(p)} walked the gates: every post manned, more at each the higher one goes."
    return f"{_name(p)} found the gates short of guards: {w['on']} on this watch where {w['need']} are wanted."


def _cutter(s: dict[str, Any], p: Mapping[str, Any]) -> str:
    if trade.cut(s, "cutters"):
        return f"{_name(p)} left the laps still."
    if s["trade"]["store"]["gems"] <= 0:
        return f"{_name(p)} waited for rough stones from the Sorting House."
    return f"{_name(p)} cut a rough stone along its grain; it may end in a wall crystal or on a flying boat."


def _clerk(s: dict[str, Any], p: Mapping[str, Any]) -> str:
    if trade.cut(s, "exchange"):
        return f"{_name(p)} counted the coin of a shut Exchange."
    ex = s["trade"]["ex"]
    low = [k for k, room in (("grain", 120), ("wood", 20)) if ex[k] < room]
    if low:
        return f"{_name(p)} wrote that the Exchange runs low on {' and '.join(low)} and waits for a caravan."
    return f"{_name(p)} booked cut stones for the boats and grain off the caravans."


def _bath(s: dict[str, Any], p: Mapping[str, Any]) -> str:
    if s["trade"]["flow"] < 30:
        return f"{_name(p)} turned bathers away: the spring water runs thin and cool."
    return f"{_name(p)} skimmed the pools and let in fresh hot water from the springs."


def _silver(s: dict[str, Any], p: Mapping[str, Any]) -> str:
    if s["trade"]["store"]["silver"] <= 0:
        return f"{_name(p)} complained in the Masters' Hall that no silver came up."
    return f"{_name(p)} raised a silver bowl for a noble house of Northbod."


def _purse(s: dict[str, Any], p: Mapping[str, Any]) -> str:
    shut = sum(1 for n, h in enumerate(HOUSES) if h["role"] in trade.MAKERS and not s["trade"]["rows"][n]["on"])
    if shut:
        return f"{_name(p)} weighed loans for {shut} shut shops."
    return f"{_name(p)} found no shop in Northhold shut, and lent nothing."


def _levers(s: dict[str, Any], p: Mapping[str, Any]) -> str:
    if s["trade"]["ex"]["wine"] <= 0:
        return f"{_name(p)} served without wine: no flying boat brought any."
    return f"{_name(p)} sent a dish round on the turning platforms."


def _perch(s: dict[str, Any], p: Mapping[str, Any]) -> str:
    h = s["hour"]
    for b in trade.boats_today(s):
        if b["lands"] - 2 <= h <= b["leaves"]:
            if b["off"]:
                return f"{_name(p)} kept the decks clear: {b['name']} from {b['from']} won't fly today."
            return f"{_name(p)} waved {b['name']} from {b['from']} down onto the decks."
    return f"{_name(p)} checked the deck chains and the wind on the spires."


def _games(s: dict[str, Any], p: Mapping[str, Any]) -> str:
    if kingsnight(s, s["hour"] + 4):
        return f"{_name(p)} drilled the fighters for Kingsnight."
    return f"{_name(p)} ran the afternoon games in the Pit."


def _royal(s: dict[str, Any], p: Mapping[str, Any]) -> str:
    return f"{_name(p)} stood at a gate of Northhead, one of twelve."


def _spire(s: dict[str, Any], p: Mapping[str, Any]) -> str:
    ahead = weather(s, 12)
    return f"{_name(p)} turned the great lens: it shows {ahead} outside in twelve hours."


WORK = {
    "brannoc": _miner, "hesk": _keeper, "pim": _loader, "orla": _sorter, "durgin": _smith, "garrow": _captain,
    "ilsa": _cutter, "tobbin": _clerk, "maren": _bath, "cass": _silver, "selvara": _purse, "fizz": _levers,
    "ragna": _perch, "korvin": _games, "aldric": _royal, "eira": _spire,
}  # fmt: skip


# ── in words, without numbers where a person would feel them ──


def sky(s: Mapping[str, Any]) -> str:
    out = {
        "clear": "Outside the walls the sky is clear and the snow glitters.",
        "cloud": "Cloud hangs low over the peaks outside.",
        "snow": "Snow is falling outside the walls.",
        "frost": "A bitter frost grips the mountain outside.",
        "blizzard": "A blizzard howls outside; nothing comes or goes.",
    }[weather(s)]
    w = warmth(s)
    inside = "Inside it is mild" if w >= 60 else "Inside it is cool" if w >= 40 else "Inside it is cold"
    why = "" if w >= 60 else ": the wall crystals are tired" if s["trade"]["crystals"] < 50 else ": the springs run thin"
    return f"{out} {inside}{why}."


_KEEP_NOW = {
    "castle-herald": ("The herald stands at the head of the stairs and calls each guest by name; a clerk writes them down.",
                      "The herald sleeps on the floor below the hall; a guard keeps watch at the stair door."),
    "castle-queen": ("The queen hears petitions in her rooms while her ladies sew at the great window.",
                     "The queen sleeps in the top rooms; two of the royal guard keep watch on the landing."),
    "castle-raven": ("The raven keeper sends and takes the realm's letters at the top of the tower.",
                     "The ravens roost under the roof and the keeper sleeps below them; a guard watches the bridge."),
    "castle-star": ("The astronomers sleep off the night's work; a clerk copies their charts of the sky.",
                    "The astronomers watch the sky from the top while the pages sleep below; a guard keeps the stair."),
    "castle-king": ("The king sits with his council in the warm rooms by the crystal.",
                    "The king sleeps by the warm crystal; the royal guard keeps watch at his door."),
    "castle-warden": ("The captain drills the royal guard on the bridges between the towers.",
                      "Half the royal guard sleeps here in bunks; the captain keeps the night watch at the door."),
}  # fmt: skip


def place_now(s: Mapping[str, Any], where: str) -> str:
    t = s["trade"]
    if where in t["pits"]:
        if trade.cut(s, "mines"):
            return "The mine is barred, and nobody digs."
        full = t["pits"][where] * 100 // trade.PIT
        return "Its mouth is piled with ore waiting for the thrums." if full > 70 else "Picks ring inside; the ore baskets fill."
    if where == "yard":
        if trade.cut(s, "mammoths"):
            return "The thrums stand in their stalls and haul nothing."
        return "The thrums are fed and at work." if t["fed"] >= t["herd"] else "Some thrums go hungry: the hay is short."
    if where == "sorting":
        return "The sorting house is shut." if trade.cut(s, "sorting") else "The sorters are busy at the long tables." if sum(t["ore"].values()) else "The sorters stand idle: no ore came."
    if where == "smithy":
        return "The forge is cold and the hammers are still." if trade.cut(s, "smithy") else "The wheel turns and the hammers fall." if t["store"]["iron"] else "The smiths wait: there is no iron."
    if where == "wool":
        return "The mill stands still." if trade.cut(s, "mill") else "The drums comb and the wheels spin." if t["store"]["wool"] else "The mill waits for wool."
    if where in ("lowstation", "goods"):
        return "The trolley runs on spring water." if trade.trolley_runs(s) else "The trolley stands still."
    if where == "barracks":
        c = t["watch"]["cover"]
        return "Every gate is held." if c >= 100 else "The gates are short of guards." if c >= 50 else "The gates stand nearly empty."
    if where == "exchange":
        return "The exchange is shut." if trade.cut(s, "exchange") else "The traders shout over the last of the grain." if t["ex"]["grain"] < 120 else "The traders deal briskly across the floor."
    if where == "cutters":
        return "The laps stand still." if trade.cut(s, "cutters") else "The cutters bend over their turning laps."
    if where in ("warmhouse", "baths", "royalbaths"):
        return "The pools are hot and full of bathers." if t["flow"] >= 60 else "The pools are only lukewarm." if t["flow"] >= 30 else "The pools are drained: the springs run thin."
    if where == "landing":
        off = [b for b in trade.boats_today(s) if b["off"]]
        return "No boat flies today." if off and len(off) == len(trade.boats_today(s)) else "Boats come and go."
    if where == "arena":
        return "It is Kingsnight, and the great games fill every row." if kingsnight(s) else "The afternoon's games are on and the rows are full." if 14 <= s["hour"] % 24 < 20 else "The sand lies empty; the games begin in the afternoon."
    if where == "ballroom":
        # Which floor: the dance is on the ballroom floor at the foot; over it they dress and keep watch.
        return ("The court dances on the ballroom floor under the crystal lamps; upstairs the dancers dress and the watch looks down."
                if kingsnight(s) else f"It is being made ready for Kingsnight, {_until(s)}.")
    if where in ("frostspire", "emberspire"):
        return f"The lens shows {weather(s, 12)} in twelve hours."
    if where == "vault":
        return "The bankers are lending against gold and good names." if t["purse"] >= 200 else "Its coffers are thin, and it lends to nobody."
    h = s["hour"] % 24
    # The castle's towers are homes and the court's rooms: by day who works there, by night who sleeps and who watches.
    if where in _KEEP_NOW:
        day, night = _KEEP_NOW[where]
        return day if 7 <= h < 21 else night
    # Before the doors open the household is already at work inside (the rooms show them): say so.
    return "It is open, and people come and go." if 8 <= h < 22 else "It opens at eight; the household is up and at work." if 6 <= h < 8 else "It is closed for the night."


_WORDS = ("no", "one", "two", "three", "four", "five", "six", "seven")


def _until(s: Mapping[str, Any]) -> str:
    """How long until Kingsnight, by the calendar: at eight the evening before it is "tomorrow", not "tonight"."""
    days = next_kingsnight(s) // 24 - s["hour"] // 24
    return f"in {_WORDS[min(7, days)]} days" if days >= 2 else "tomorrow" if days == 1 else "tonight"


def headline(s: Mapping[str, Any]) -> str:
    return f"{clock(s)}. {sky(s)}"


__all__ = ["live", "place_now", "sky", "where_is", "spot_name", "headline"]
