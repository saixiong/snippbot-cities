"""Zionnel's sky: the moods of the canyon, the fog tide and the days of the Burnings.

None of it is a process. Each answer is a function of the city's seed and the hour, so the clock can foretell it and
everybody who asks gets the same answer. A mood somebody asked for (``made["mood"]``) holds for its hours and then the
canyon's own moods come back. Standard library and this package only.
"""

from __future__ import annotations

import hashlib
import math
from collections.abc import Mapping
from functools import lru_cache
from typing import Any

KINDS = ("still", "gale", "high_fog", "ash", "lightning", "baring")
WEATHER = KINDS[:5]  # those that come by themselves in a block of hours; the Baring has its own day
SHARES = (("gale", 12), ("high_fog", 24), ("ash", 30), ("lightning", 38), ("still", 100))
BLOCK = 6  # hours a mood holds; they turn at 3, 9, 15 and 21
QUIET = 30  # hours from the first midnight in which a new city is still, to be seen as it is
YEAR = 360  # days
DUSK = 19  # the hour of a Burning
TIDE_LOW, TIDE_HIGH = 0.0, 50.0  # units above the lowest fog of a common day
AHEAD = (3, 6, 9, 12)


def dice(seed: int, *what: Any) -> int:
    """The same number for the same city and question."""
    key = " ".join(map(str, (seed, *what))).encode()
    return int.from_bytes(hashlib.blake2b(key, digest_size=4).digest(), "big")


def day_of(hour: int) -> int:
    return hour // 24


def baring_day(seed: int, year: int) -> int:
    """The one day of each year when the fog sinks lower than it should. Never in the first ten days."""
    return year * YEAR + 10 + dice(seed, "baring", year) % (YEAR - 20)


def moulting_days(seed: int, year: int) -> range:
    """Moulting week: a new skin is carried in by forty dragons and a thousand people."""
    first = year * YEAR + 20 + dice(seed, "moult", year) % (YEAR - 40)
    return range(first, first + 7)


def moulting(state: Mapping[str, Any], ahead: int = 0) -> bool:
    d = day_of(state["hour"] + ahead)
    return d in moulting_days(state["seed"], d // YEAR)


def _own(seed: int, hour: int) -> str:
    d = day_of(hour)
    if d == baring_day(seed, d // YEAR):
        return "baring"
    if hour < QUIET:
        return "still"
    n = dice(seed, "mood", (hour + 3) // BLOCK) % 100
    return next(kind for kind, most in SHARES if n < most)


def mood_at(state: Mapping[str, Any], hour: int) -> str:
    held = (state.get("made") or {}).get("mood")
    if held and held["from"] <= hour < held["until"]:
        return str(held["is"])
    return _own(state["seed"], hour)


def mood(state: Mapping[str, Any], ahead: int = 0) -> str:
    """What the canyon does now, or so many hours ahead: one of KINDS."""
    return mood_at(state, state["hour"] + ahead)


def tide(state: Mapping[str, Any], ahead: int = 0) -> float:
    """How high the fog stands, in units above a common noon: 50 more at midnight, as it is drawn. High fog lifts
    it to the crowns, the Baring drops it below where anybody has seen it."""
    hour = state["hour"] + ahead
    h = hour % 24
    level = 25.0 + 25.0 * math.cos(2 * math.pi * h / 24)
    kind = mood_at(state, hour)
    if kind == "high_fog":
        level += 60.0
    elif kind == "baring":
        level -= 40.0
    return round(level, 1)


@lru_cache(maxsize=64)
def _burnings(seed: int, upto: int) -> tuple[int, ...]:
    """Days with a Burning, up to ``upto`` (a multiple of 64): every two to five days, by dice."""
    days, last = [], -2
    for d in range(1, upto):
        gap = d - last
        if gap >= 5 or (gap >= 2 and dice(seed, "burn", d) % 3 == 0):
            days.append(d)
            last = d
    return tuple(days)


def burning_days(seed: int, upto: int) -> tuple[int, ...]:
    return _burnings(seed, (upto // 64 + 1) * 64)


def burns_on(seed: int, day: int) -> bool:
    return day in burning_days(seed, day + 1)


def next_burning(state: Mapping[str, Any]) -> int:
    """The hour of the next Burning from now on (now included)."""
    hour = state["hour"]
    d = day_of(hour) if hour % 24 <= DUSK else day_of(hour) + 1
    for day in burning_days(state["seed"], d + 8):
        if day >= d:
            return day * 24 + DUSK
    raise AssertionError("a Burning comes every five days at most")  # pragma: no cover


def forecast(state: Mapping[str, Any]) -> list[dict[str, Any]]:
    return [{"in": n, "is": mood(state, n), "tide": tide(state, n)} for n in AHEAD]


def sky_words(state: Mapping[str, Any], moods: Mapping[str, str]) -> str:
    """The canyon now, in a sentence or two, without numbers."""
    kind = mood(state)
    level = tide(state)
    fog = (
        "The fog stands at the crowns." if level > 70 else
        "The fog has climbed high; the lower streets are under it." if level > 38 else
        "The fog lies at its middle mark." if level > 14 else
        "The fog has sunk; the lower streets stand clear and wet." if level > -5 else
        "The fog lies lower than anybody remembers."
    )  # fmt: skip
    out = f"{moods[kind]} {fog}"
    if moulting(state):
        out += " It is moulting week: a new skin is being carried in."
    return out
