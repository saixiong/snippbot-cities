"""The moods of the forest round Anwe, and the hours of the day.

The sky over the sinkhole is clear, rains hard, or lies in mist; on some days every flower opens at once (bloom), on
some nights the caps let their spores go (spore night), and now and then the velamoths moult and don't fly for three
days. The Hush is a mood as well, but nobody throws dice for it: it comes from the glim (``labyrinth_glim.hushed``).
Everything here is a function of the city's seed and the hour, so everybody who asks gets the same answer and the
forecast holds. A mood somebody ordered (``labyrinth_rooms``) stays for its hours.
Standard library only.
"""

from __future__ import annotations

import hashlib
import math
from collections.abc import Mapping
from typing import Any

SKIES = ("clear", "rain", "mist")
DAYS = ("bloom", "spores", "moult")
KINDS = (*SKIES, *DAYS, "hush")
ORDERED = ("clear", "rain", "mist", "bloom", "spores", "moult")  # what an order may ask for
RAIN, MIST = 17, 33  # of a hundred, for each block of six hours
BLOOM, SPORES, MOULT = 7, 12, 9  # of a hundred: a day of bloom, a spore night, three days of moult
QUIET = 48  # hours from the first midnight in which a new city has clear days, to be seen as it is
BLOCK = 6  # hours a sky stays; it turns at 5, 11, 17 and 23
DAWN, DUSK = 6, 18  # the sun is up from DAWN to DUSK; the Kindling is at DUSK
NIGHT_SPORES = (20, 5)  # a spore night lasts from 20:00 to 05:00
AHEAD = (3, 6, 9, 12)


def dice(seed: int, *what: Any) -> int:
    """The same number for the same city and question: never ``hash()``, which changes per process."""
    key = " ".join(map(str, (seed, *what))).encode()
    return int.from_bytes(hashlib.blake2b(key, digest_size=4).digest(), "big")


def _held(state: Mapping[str, Any], hour: int) -> str:
    held = (state.get("made") or {}).get("mood")
    if held and held["from"] <= hour < held["until"]:
        return str(held["is"])
    return ""


def sky(state: Mapping[str, Any], ahead: int = 0) -> str:
    """clear, rain or mist, now or so many hours ahead."""
    hour = state["hour"] + ahead
    held = _held(state, hour)
    if held in SKIES:
        return held
    if hour < QUIET:
        return "clear"
    n = dice(state["seed"], "sky", (hour + 1) // BLOCK) % 100
    return "rain" if n < RAIN else "mist" if n < MIST else "clear"


def day_moods(state: Mapping[str, Any], ahead: int = 0) -> list[str]:
    """Which of bloom, spores and moult hold at that hour."""
    hour = state["hour"] + ahead
    held = _held(state, hour)
    if held in DAYS:
        return [held]
    if hour < QUIET:
        return []
    seed, day, h = state["seed"], hour // 24, hour % 24
    out = []
    if dice(seed, "bloom", day) % 100 < BLOOM:
        out.append("bloom")
    # The night belongs to the day it began on.
    night = day if h >= NIGHT_SPORES[0] else day - 1
    if (h >= NIGHT_SPORES[0] or h < NIGHT_SPORES[1]) and dice(seed, "spores", night) % 100 < SPORES:
        out.append("spores")
    if dice(seed, "moult", day // 3) % 100 < MOULT:
        out.append("moult")
    return out


def mood(state: Mapping[str, Any], ahead: int = 0) -> str:
    """The one mood the page shows: the Hush first, then rain, a spore night, bloom, moult, mist, clear."""
    if ahead == 0 and state.get("glim", {}).get("hush"):
        return "hush"
    s, d = sky(state, ahead), day_moods(state, ahead)
    for kind in ("rain", "spores", "bloom", "moult", "mist"):
        if kind == s or kind in d:
            return kind
    return "clear"


def raining(state: Mapping[str, Any]) -> bool:
    return sky(state) == "rain"


def daylight(hour: int) -> float:
    """How high the sun stands in the middle of this hour, from 0 (night) to 1 (noon)."""
    h = hour % 24 + 0.5
    if not DAWN <= h <= DUSK:
        return 0.0
    return math.sin(math.pi * (h - DAWN) / (DUSK - DAWN))


def sun(state: Mapping[str, Any], ahead: int = 0) -> float:
    """How much sun reaches the leaves this hour, from 0 to about 1.15: clear sun, mist or rain, and bloom."""
    hour = state["hour"] + ahead
    part = {"clear": 1.0, "mist": 0.55, "rain": 0.3}[sky(state, ahead)]
    if "bloom" in day_moods(state, ahead):
        part *= 1.15
    return daylight(hour) * part


def night(hour: int) -> bool:
    return not DAWN <= hour % 24 < DUSK


_NOW = {
    "clear": "The sky over the sinkhole is clear, and the sun comes through the leaves in green-gold shafts.",
    "rain": "Great rain. Every gutter is a waterfall, and the slides run three times as fast.",
    "mist": "Mist lies on the rim like a lid and comes down between the trunks.",
    "bloom": "Bloom: every flower in the city opened at once.",
    "spores": "Spore-fall. The caps let their spores go, and they drift down like slow snow.",
    "moult": "The velamoths are moulting and don't fly. The city walks.",
    "hush": "The Hush. Glim runs thin, lights are dim, the lifts are slow, and the frogs have fallen silent.",
}
COMES = {
    "clear": "clear sky", "rain": "great rain", "mist": "mist", "bloom": "bloom", "spores": "a spore night",
    "moult": "the moult of the velamoths",
}  # fmt: skip


# the same moods after dark, where the day's words would be untrue ('the sun comes through the leaves' at
# midnight); a mood not here reads the same by day and by night
_NIGHT = {
    "clear": "The sky over the sinkhole is clear: stars over the rim, and the city's own lights below.",
    "spores": "A spore night. The caps let their spores go, and they fall like slow snow through the lights.",
}


def in_words(state: Mapping[str, Any]) -> str:
    m = mood(state)
    return _NIGHT.get(m, _NOW[m]) if night(state["hour"]) else _NOW[m]


def forecast(state: Mapping[str, Any]) -> list[dict[str, Any]]:
    """The sky and the day's moods in 3, 6, 9 and 12 hours. The Hush can't be foretold: it is the city's own doing."""
    return [{"in": n, "sky": sky(state, n), "moods": day_moods(state, n)} for n in AHEAD]
