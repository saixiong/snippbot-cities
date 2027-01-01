"""What the citizens of the city under the mountain say to each other. No model writes any of it.

Their lines are in ``deep.json``: old jokes between two of them, and for each citizen something to say about the air,
the mountain, a machine that stands still, a ship, and their own past. :func:`compose` puts a short talk together of
what is true at this hour, and doesn't let anybody say the same again soon. What a citizen hides is in the data
as well, and never read here. Standard library and this package only.
"""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

from . import deep
from . import deep_lava as lava
from . import deep_mood as moods
from . import deep_trade as trade
from .deep_mood import dice

SAID = 8  # lines each of them remembers having said
PAIRS: tuple[dict[str, Any], ...] = tuple(deep.DATA["pairs"])
TALK: dict[str, dict[str, list[str]]] = deep.DATA["talk"]
# Most have something of their own to say about a quake only. These speak of other moods.
_OF_MOOD = {
    "tansy": ("gas", "ash"), "nubbin": ("gas",), "quillon": ("closed",), "brakka": ("surge", "quake"),
}  # fmt: skip


def _true(state: Mapping[str, Any], when: str) -> bool:
    if when == "air_low":
        return bool(state["trade"]["air"] < trade.STUFFY + 100)
    if when == "bad":
        return moods.mood(state) != "calm"
    return True


def _about(state: Mapping[str, Any]) -> list[tuple[str, str]]:
    """What there is to talk of now, the weightiest first: a subject, and the machine or ship it is about."""
    t, kind, out = state["trade"], moods.mood(state), []
    if t["air"] < trade.STUFFY:
        out.append(("air", ""))
    if kind != "calm":
        out.append(("mood", kind))
    out += [("still", m) for m in lava.still(state) if m in deep.MACHINES]
    if t["dark"]:
        out.append(("dark", ""))
    if t["food"] < trade.KEPT["food"]:
        out.append(("hungry", ""))
    out += [("ship", x["name"]) for x in moods.moored(state)]
    return out


def _lines(who: str, subject: str, what: str) -> list[str]:
    """All that somebody could say about a subject."""
    if who in deep.GUESTS:
        return list(deep.GUESTS[who]["says"])
    card = deep.PERSON[who]
    if subject == "says":
        return list(card["says"])
    own, folk = [], []
    if subject == "mood":
        if what in _OF_MOOD.get(who, ("quake",)):
            own = [card["talk"]["mood"]]
        folk = TALK[what][card["folk"]]
    elif subject in ("dark", "hungry", "calm"):
        folk = TALK[subject][card["folk"]]
    elif subject == "still":
        if what != card["work"]:  # about their own they say it at the place itself
            own = [deep.fit(card["talk"]["still"], "machine", what)]
    elif subject == "ship":
        own = [card["talk"]["ship"].replace("{ship}", what)]
    else:
        own = [card["talk"][subject]]
    return [*own, *folk]


def _say(state: dict[str, Any], who: str, subjects: list[tuple[str, str]]) -> str:
    """The first thing on one of the subjects that they haven't said lately."""
    said = state["said"].setdefault(who, [])
    for subject, what in subjects:
        some = _lines(who, subject, what)
        turn = dice(state["seed"], "line", who, subject, state["hour"]) % max(1, len(some))
        for line in some[turn:] + some[:turn]:
            # A few letters and the length tell two lines apart, and don't fill the city's file.
            mark = f"{line[:10]}{len(line)}"
            if mark not in said:
                state["said"][who] = [*said, mark][-SAID:]
                return line
    return ""


def compose(state: dict[str, Any], a: str, b: str) -> list[dict[str, Any]]:
    """A talk between two who are at the same place now, or nothing when they have nothing new to say."""
    for n, pair in enumerate(PAIRS):
        old = state["last"].get(f"pair {n}", [None, -999])[1]
        # An old joke is told again, but not in the same week.
        if set(pair["who"]) == {a, b} and state["hour"] - old > 168 and _true(state, pair["when"]):
            state["last"][f"pair {n}"] = [a, state["hour"]]
            return [{"who": who, "text": text, "stock": 1} for who, text in pair["lines"]]
    now = _about(state)
    rest = [("calm", "")] if moods.mood(state) == "calm" else []
    turn = dice(state["seed"], "talk", a, b, state["hour"])
    rest += [("says", ""), ("past", "")] if turn % 2 else [("past", ""), ("says", "")]
    out = []
    # What is wrong comes up first, but not in every talk, or there would be no other.
    first = now[turn // 2 % len(now) :] if now and turn % 5 else []
    if opening := _say(state, a, [*first, *rest]):
        out.append((a, opening))
        if answer := _say(state, b, [*first, *rest[::-1]]):
            out.append((b, answer))
            if turn % 3 == 0 and (more := _say(state, a, [("says", ""), *rest])):
                out.append((a, more))
    if len(out) < 2:
        return []
    return [{"who": who, "text": text, "stock": 1} for who, text in out]
