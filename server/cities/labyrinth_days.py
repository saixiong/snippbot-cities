"""Labyrinth's hours, one after the other: the loop, the homes, the Kindling, the moods, and the news of them.

:func:`live` takes a state and gives it back so many hours later (at most a day at a time, which ``news`` holds). Each
hour: the clock moves; the glim has its hour (``labyrinth_glim.hour``); the homes have theirs
(``labyrinth_trade.hour``); at dusk the Kindling is written down with how far its light came; a mood that turns, the
Hush that falls or lifts, and the named citizens' doings become news. Same seed, same hours: there is no free random.
Standard library and this package only.
"""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

from . import labyrinth as rules
from . import labyrinth_folk as folk
from . import labyrinth_glim as glim
from . import labyrinth_moods as moods
from . import labyrinth_trade as trade

LOOSENING = 300  # the day of the year when the whole city sits beneath the saplings of its dead
KEPT_KINDLINGS = 14


def _news(s: dict[str, Any], place: str, action: str, told: str, who: tuple[str, ...] = ()) -> None:
    s["news"].append({"hour": s["hour"], "place": place, "action": action, "who": list(who), "told": told})


def kindling_words(s: Mapping[str, Any]) -> str:
    """The Kindling of this dusk, in a sentence."""
    if "pour" in glim.closed(s):
        return "The highest cup was held tonight. No light came down the Tree, and the city stayed dark."
    lit = [x for x in rules.STATIONS if glim.station_power(s, x) > 0]
    dark = [glim.STATION_NAME[x] for x in rules.STATIONS if x not in lit]
    words = ("The highest cup tipped. Light ran down the Tree fold by fold, and the city hummed the note of each district"
             " until it reached them.")  # fmt: skip
    if not dark:
        return words + " Both arms were lit to the Still Heart."
    if len(dark) == len(rules.STATIONS):
        return words + " But no station was lit."
    return words + f" It didn't reach {', '.join(dark)}."


def _kindle(s: dict[str, Any]) -> None:
    g = s["glim"]
    entry = {
        "day": rules.day(s), "pour": g["pour"], "met": g["met"],
        "reached": [x for x in (*glim.BOUGHS, *rules.STATIONS) if glim.station_power(s, x) > 0],
        "colour": {x: glim.colour(s, x) for x in rules.STATIONS}, "hush": g["hush"],
    }  # fmt: skip
    s["kindled"] = [*s.get("kindled", []), entry][-KEPT_KINDLINGS:]
    _news(s, "cups", "kindling", kindling_words(s))


def _citizens(s: dict[str, Any], before: Mapping[str, str]) -> None:
    """What the named citizens did this hour that is worth telling: getting to work, and returning a knot."""
    for p in rules.PEOPLE:
        now = folk.where_is(s, p["id"])
        if now == before.get(p["id"]):
            continue
        if now == p["work"]:
            _news(s, now, "work", f"{{who}} began {folk.WORK[p['craft']][0]}.", (p["id"],))
        elif now in trade.HOME and now != p["home"]:
            _news(s, now, "return", f"{{who}} went to return a knot to {rules.spot_name(now)}.", (p["id"],))


def _talk(s: dict[str, Any]) -> None:
    """Two friends at one place say a line each, from what they always say: once an hour at most."""
    at: dict[str, list[str]] = {}
    for p in rules.PEOPLE:
        at.setdefault(folk.where_is(s, p["id"]), []).append(p["id"])
    for place, ids in at.items():
        pairs = [(a, b) for a in ids for b in ids if a < b and b in rules.PERSON[a]["friends"]]
        if not pairs or place in trade.HOME:
            continue
        a, b = pairs[moods.dice(s["seed"], "pair", s["hour"]) % len(pairs)]
        if moods.dice(s["seed"], "talk", s["hour"], a) % 4:
            continue
        lines = []
        for who in (a, b):
            says = rules.PERSON[who]["says"]
            lines.append({"who": who, "text": says[moods.dice(s["seed"], who, s["hour"]) % len(says)]})
        s["chats"].append({"a": a, "b": b, "place": place, "hour": s["hour"], "lines": lines})


def live(state: Mapping[str, Any], hours: int = 1) -> dict[str, Any]:
    """The city ``hours`` later (1 to 24)."""
    assert 1 <= hours <= 24
    s = rules.copied(state)
    for _ in range(hours):
        before = {p["id"]: folk.where_is(s, p["id"]) for p in rules.PEOPLE}
        was_mood, was_hush = moods.mood(s), s["glim"]["hush"]
        s["hour"] += 1
        glim.hour(s)
        for n in trade.hour(s):
            _news(s, n["place"], n["action"], n["told"])
        h = s["hour"] % 24
        if h == moods.DUSK:
            _kindle(s)
        if s["glim"]["hush"] and not was_hush:
            _news(s, "cups", "hush", "The Hush fell. The glim runs thin; lights are dim, lifts slow, and the frogs fell"
                  " silent. Nothing leaves the valley, and every spare hand feeds the roots.")  # fmt: skip
        elif was_hush and not s["glim"]["hush"]:
            _news(s, "cups", "hush", "The Hush lifted. The frogs sing again.")
        now = moods.mood(s)
        if now != was_mood and now != "hush" and h % moods.BLOCK == 5:
            _news(s, "cups", "mood", f"{moods.COMES.get(now, now).capitalize()} came over the city.")
        if h == 20 and rules.day(s) % 365 == LOOSENING:
            _news(s, "heart", "loosening", "The Loosening: the whole city sits beneath the saplings of its dead, eats well"
                  " and tells embarrassing stories about them.")  # fmt: skip
        _citizens(s, before)
        _talk(s)
    s["news"] = s["news"][-400:]
    return s


def upgrade(state: Mapping[str, Any]) -> dict[str, Any]:
    """An older save with what newer code expects."""
    s = rules.copied(state)
    s.setdefault("kindled", [])
    s.setdefault("lent", {})
    s.setdefault("blocked", {})
    return s
