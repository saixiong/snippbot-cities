"""The weather over High Skerry, and the crystal that holds the worst of it off.

The weather comes from the city's seed, the hour and the way it heads, so everybody who asks gets the
same answer, and it can be foretold. A storm or snow covers the whole sky; rain falls only where the
rain clouds lie, so the city has to steer into it. The Stormglass, a crystal over the highest tower, can
put a force field round the whole city. That holds off storms, lightning and snow and lets rain through,
because rain is all the water there is up here. Holding it up uses the crystal's charge.
Standard library only.
"""

from __future__ import annotations

import hashlib
from collections.abc import Mapping
from typing import Any

HEADINGS = ("north", "east", "south", "west")
KINDS = ("clear", "cloud", "rain", "storm", "snow")
ROUGH = ("storm", "snow")  # what does harm, and what the field holds off
LAST = 6  # hours the sky stays as it is
FRONTS = (("storm", 9), ("snow", 19), ("cloud", 48), ("clear", 100))  # in a hundred, added up

FULL_CHARGE = 100
HOLDS, IDLES = 8, 1  # charge an hour: against bad weather, and with nothing to hold
SUN = 2  # what an hour of clear daylight puts in, while the field is down
CHARGES = {"oil": 15, "lantern": 25, "jar of thunder": 50}  # what else feeds it


def fresh() -> dict[str, Any]:
    return {"on": False, "charge": 50}


def dice(state: Mapping[str, Any], what: str, sides: int) -> int:
    """The same answer for the same seed, hour and question."""
    key = f"{state['seed']} {what}".encode()
    return int.from_bytes(hashlib.sha256(key).digest()[:4], "big") % sides


def rain_lies(state: Mapping[str, Any], ahead: int = 0) -> str:
    """Which way the rain clouds are. They move every six hours."""
    return HEADINGS[dice(state, f"rain {(state['hour'] + ahead) // LAST}", 4)]


def weather(state: Mapping[str, Any], ahead: int = 0) -> str:
    """What the sky does, now or so many hours ahead if the city goes on as it heads: one of KINDS.
    The field changes nothing about it, only about what gets through."""
    # A sky that somebody asked for (``skerry_rooms``) stays for its hours.
    held = (state.get("made") or {}).get("sky")
    if held and held["from"] <= state["hour"] + ahead < held["until"]:
        return str(held["is"])
    # Half a turn after the rain clouds, so that the sky changes more often than either.
    n = dice(state, f"front {(state['hour'] + ahead + LAST // 2) // LAST}", 100)
    front = next(kind for kind, most in FRONTS if n < most)
    if front not in ROUGH and state["heading"] == rain_lies(state, ahead):
        return "rain"
    return front


def shielded(state: Mapping[str, Any]) -> bool:
    return bool(state["field"]["on"])


def rough(state: Mapping[str, Any]) -> str:
    """The bad weather that is on the city itself, or nothing."""
    kind = weather(state)
    return kind if kind in ROUGH and not shielded(state) else ""


def raining(state: Mapping[str, Any]) -> bool:
    """Whether water falls on the city. A storm brings some too, when nothing holds it off."""
    return weather(state) == "rain" or rough(state) == "storm"


def rough_within(state: Mapping[str, Any], hours: int) -> int:
    """In how many hours bad weather comes, or -1 when none does in that time."""
    return next((n for n in range(hours + 1) if weather(state, n) in ROUGH), -1)


def pass_hour(state: dict[str, Any]) -> str:
    """The crystal's hour. Gives back what is worth telling, or nothing."""
    field, kind = state["field"], weather(state)
    if field["on"]:
        field["charge"] = max(0, field["charge"] - (HOLDS if kind in ROUGH else IDLES))
        if not field["charge"]:
            field["on"] = False
            return "The Stormglass was spent, and the force field went out."
    elif kind == "clear" and 7 <= state["hour"] % 24 < 18:
        field["charge"] = min(FULL_CHARGE, field["charge"] + SUN)
    return ""


_NOW = {
    "clear": "The sky is clear.",
    "cloud": "The sky is grey, and dry.",
    "rain": "It is raining on the city.",
    "storm": "A storm is on the city, with lightning.",
    "snow": "It is snowing on the city.",
}
_HELD = {
    "storm": "A storm beats on the force field, and none of it comes through.",
    "snow": "Snow slides down the outside of the force field, and none of it comes through.",
}
_COMES = {
    "clear": "clear", "cloud": "grey and dry", "rain": "rain", "storm": "a storm", "snow": "snow",
}  # fmt: skip


def in_words(state: Mapping[str, Any]) -> str:
    """The weather now, as somebody in the city meets it."""
    kind = weather(state)
    return _HELD[kind] if shielded(state) and kind in _HELD else _NOW[kind]


def coming(state: Mapping[str, Any], ahead: int = LAST) -> str:
    """The sky so many hours ahead, as part of a sentence."""
    return _COMES[weather(state, ahead)]


def crystal(state: Mapping[str, Any]) -> str:
    """How the Stormglass stands, without numbers."""
    n = state["field"]["charge"]
    how = ("nearly dark", "dim", "bright", "blazing")[min(3, n * 4 // FULL_CHARGE)]
    up = "The force field is up" if shielded(state) else "The force field is down"
    return f"{up}, and the Stormglass is {how}."
