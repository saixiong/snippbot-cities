"""Changes somebody asks for in Labyrinth: from its page, or through the chat's ``labyrinth_change`` tool.

The city's own rules stay a pure function of its state; an order is a thin layer above it in ``state['made']``:

| ``do``   | fields          | does |
|----------|-----------------|------|
| `close`  | what            | closes a link of the loop, an arm, a station's channel or a bough's share: what hangs on it goes dark |
| `open`   | what or `all`   | opens it again; the city finds its way back by itself |
| `mood`   | mood, hours     | the forest's mood for 1 to 48 hours (`own` ends it). It does the same as a mood of its own |
| `light`  | hour            | the hour the picture is lit as (0 to 24, dawn, noon, dusk, kindling, night, `own`); the clock goes on |
| `undo`   |                 | takes back the last change (40 are kept) |

Unknown words are refused with the list of known ones; close words are translated. A change that changes nothing is
refused with "It is like that already." Free, and not in the record of deeds: but a closed link or an ordered rain does
to the city what it would do by itself. Standard library and this package only.
"""

from __future__ import annotations

import copy
import re
from collections.abc import Mapping
from typing import Any

from . import TownError
from . import labyrinth_glim as glim
from . import labyrinth_moods as moods
from . import labyrinth_trade as trade

DOES = ("close", "open", "mood", "light", "undo")
FIELDS = {"close": ("what",), "open": ("what",), "mood": ("mood", "hours"), "light": ("hour",), "undo": ()}
CLOSABLE: tuple[str, ...] = (*glim.LINKS, *trade.LINKS, *glim.CHANNELS)
CALLED: dict[str, str] = {
    "the thirst": "thirst", "roots drinking": "thirst", "root mouths": "thirst", "drinking": "thirst",
    "the cups": "ripen", "thousand cups": "ripen", "the thousand cups": "ripen", "ripening": "ripen", "sun": "ripen",
    "kindling": "pour", "the kindling": "pour", "highest cup": "pour", "the pour": "pour",
    "dawn arm": "dawn", "the dawn arm": "dawn", "dusk arm": "dusk", "the dusk arm": "dusk",
    "lifts": "lift", "creepers": "lift", "lifting tendrils": "lift", "the lifts": "lift",
    "giving back": "giving", "the giving back": "giving", "lip": "giving", "the lip": "giving",
    "gardens": "work", "workshops": "work", "gardens and workshops": "work",
    "scraps": "use", "saving scraps": "use", "chutes": "chutes", "scrap chutes": "chutes", "the chutes": "chutes",
    "mushroom beds": "beds", "the beds": "beds", "compost": "beds", "mulch": "mulch", "feeding the roots": "mulch",
    "the slow choir": "choir", "slow choir": "choir", "the laddering": "laddering", "great lifts": "laddering",
    "kitchen": "kitchen", "the kitchen": "kitchen", "kitchen of a hundred hands": "kitchen",
    "the kitchen of a hundred hands": "kitchen", "looms": "looms", "the looms": "looms", "breathing looms": "looms",
    "the breathing looms": "looms", "long laugh": "laugh", "the long laugh": "laugh", "slide": "laugh",
    "turning stage": "stage", "the turning stage": "stage", "theater": "stage", "theatre": "stage", "seven steeps": "steeps",
    "the seven steeps": "steeps", "baths": "steeps", "the seedhouse": "seedhouse",
}  # fmt: skip
NAMED: dict[str, str] = {
    **glim.LINKS, **trade.LINKS,
    **glim.STATION_NAME, **{b: f"the bough {b.title()}" for b in glim.BOUGHS},
}  # fmt: skip
MOOD_WORDS = {"sunny": "clear", "sun": "clear", "fine": "clear", "storm": "rain", "great rain": "rain", "rainy": "rain",
              "fog": "mist", "foggy": "mist", "misty": "mist", "flowers": "bloom", "spore night": "spores",
              "spore": "spores", "moulting": "moult"}  # fmt: skip
HOURS = {"dawn": 6.0, "morning": 8.0, "noon": 12.0, "afternoon": 15.0, "dusk": 18.0, "kindling": 18.2,
         "evening": 20.0, "night": 23.0, "midnight": 0.0}  # fmt: skip
KEPT = 40


class Refused(TownError):
    pass


def _word(value: Any, label: str) -> str:
    if not isinstance(value, str) or not value.strip():
        raise Refused(f"{label} is missing.")
    return " ".join(re.sub(r"[^\w' -]", " ", value.lower()).split())


def closable(value: Any) -> str:
    """The id of something that can be closed, from its id, its name, or a close word."""
    w = _word(value, "What to close")
    w = w.removeprefix("the ") if w.removeprefix("the ") in CLOSABLE else w
    if w in CLOSABLE:
        return w
    if w in CALLED:
        return CALLED[w]
    for k, name in NAMED.items():
        if w == name.lower() or w == name.lower().removeprefix("the "):
            return k
    known = ", ".join(CLOSABLE)
    raise Refused(f"There is nothing called “{w[:40]}” that can be closed. Known: {known}.")


def empty() -> dict[str, Any]:
    return {"cut": [], "mood": None, "light": None, "log": [], "n": 0}


def change(state: Mapping[str, Any], order: Any, there: Mapping[str, int] | None = None) -> tuple[dict[str, Any], str]:
    """``order`` done to ``state``, or a refusal. ``there`` is for orders about what stands in a room; Labyrinth's
    orders are about the city, so it is not used."""
    del there
    if not isinstance(order, dict):
        raise Refused("An order is a list of named fields.")
    do = order.get("do")
    if do not in DOES:
        raise Refused(f"Unknown order. Known: {', '.join(DOES)}.")
    extra = sorted(set(order) - {"do", *FIELDS[do]})
    if extra:
        raise Refused(f"An order to {do} has no field {', '.join(extra)}.")
    s = copy.deepcopy(dict(state))
    made = s.setdefault("made", empty())
    for k, v in empty().items():
        made.setdefault(k, v)
    if do == "undo":
        if not made["log"]:
            raise Refused("There is nothing to undo.")
        last = made["log"].pop()
        made[last["key"]] = last["was"]
        return s, f"Undone: {last['text']}"
    key, was = {"close": "cut", "open": "cut", "mood": "mood", "light": "light"}[do], copy.deepcopy(made.get(
        {"close": "cut", "open": "cut", "mood": "mood", "light": "light"}[do]))  # fmt: skip
    if do == "close":
        what = closable(order.get("what"))
        if what in made["cut"]:
            raise Refused("It is like that already.")
        made["cut"] = sorted({*made["cut"], what})
        text = f"Closed {NAMED.get(what, what)}. What hangs on it goes dark; open it again and the city finds its way back."
    elif do == "open":
        raw = order.get("what")
        if isinstance(raw, str) and raw.strip().lower() == "all":
            if not made["cut"]:
                raise Refused("It is like that already: nothing is closed.")
            made["cut"] = []
            text = "Opened everything that was closed."
        else:
            what = closable(raw)
            if what not in made["cut"]:
                raise Refused("It is like that already: that isn't closed.")
            made["cut"] = [x for x in made["cut"] if x != what]
            text = f"Opened {NAMED.get(what, what)} again."
    elif do == "mood":
        w = _word(order.get("mood"), "The mood")
        w = MOOD_WORDS.get(w, w)
        if w == "own":
            if not made["mood"]:
                raise Refused("It is like that already: the forest has its own moods.")
            made["mood"] = None
            text = "The forest has its own moods again."
        else:
            if w not in moods.ORDERED:
                raise Refused(f"Unknown mood. Known: {', '.join(moods.ORDERED)}, own. The Hush can't be ordered: it comes"
                              " from the glim.")  # fmt: skip
            hours = _hours(order.get("hours"))
            made["mood"] = {"is": w, "from": s["hour"], "until": s["hour"] + hours}
            text = f"{moods.COMES[w].capitalize()} for {hours} hours."
    else:
        made["light"] = _light(order.get("hour"))
        text = "The picture is lit by the city's own hour again." if made["light"] is None else (
            f"The picture is lit as at {int(made['light']):02d}:{int(made['light'] % 1 * 60):02d}.")  # fmt: skip
    if made[key] == was:
        raise Refused("It is like that already.")
    made["log"] = [*made["log"], {"key": key, "was": was, "text": text}][-KEPT:]
    made["n"] += 1
    return s, text


def _hours(value: Any) -> int:
    if value in (None, ""):
        return 6
    try:
        n = int(str(value).strip())
    except ValueError as e:
        raise Refused("Hours is a whole number from 1 to 48.") from e
    if not 1 <= n <= 48:
        raise Refused("Hours is a whole number from 1 to 48.")
    return n


def _light(value: Any) -> float | None:
    if isinstance(value, int | float) and not isinstance(value, bool):
        n = float(value)
    else:
        w = _word(value, "The hour")
        if w == "own":
            return None
        if w in HOURS:
            return HOURS[w]
        try:
            n = float(w.replace(":", "."))
        except ValueError as e:
            raise Refused(f"Unknown hour. An hour from 0 to 24, or {', '.join(HOURS)}, own.") from e
    if not 0 <= n <= 24:
        raise Refused("An hour from 0 to 24.")
    return n


def shown(state: Mapping[str, Any]) -> dict[str, Any]:
    made = state.get("made") or empty()
    return {"closed": list(made.get("cut") or []), "mood": made.get("mood"), "light": made.get("light"),
            "log": [x["text"] for x in made.get("log") or []][-10:], "n": made.get("n", 0)}  # fmt: skip


def in_words(state: Mapping[str, Any]) -> list[str]:
    made = state.get("made") or empty()
    out = [f"{NAMED.get(x, x)} is closed by the user." for x in made.get("cut") or []]
    m = made.get("mood")
    if m and m["from"] <= state["hour"] < m["until"]:
        out.append(f"The user ordered {moods.COMES[m['is']]} until {m['until'] % 24:02d}:00.")
    if made.get("light") is not None:
        out.append(f"The picture is lit as at hour {made['light']:g}, by the user's order.")
    return out
