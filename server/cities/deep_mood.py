"""The mountain's moods, and the hours of the airships.

Under a mountain there is no weather. The mountain has moods: it lies calm, or the fall swells, ash comes down,
gas rises from the bed, the ground shakes, or a storm outside closes the hole in the roof. The mood comes from the
city's seed and the hour, so everybody who asks gets the same answer and the clock can foretell it. Every bad mood
has an answer that costs something: the catchers can be choked, the fans put at full, props set, a caravan sent.
Standard library and this package only.
"""

from __future__ import annotations

import hashlib
import math
from collections.abc import Mapping
from typing import Any

from . import load_data
from .deep_lava import CALLS

KINDS = ("calm", "surge", "ash", "gas", "quake", "closed")
BAD = KINDS[1:]
SHARES = (("quake", 4), ("gas", 11), ("surge", 20), ("ash", 29), ("closed", 36), ("calm", 100))
QUIET = 41  # hours from the first midnight in which a new city has peace, to be seen as it is
LAST = 6  # hours a mood stays; it turns at 5, 11, 17 and 23
AHEAD = (3, 6, 9, 12)
SHIPS: dict[tuple[int, int], dict[str, Any]] = {
    (s["berth"], s["call"]): s for s in load_data("deep")["ships"]
}


def dice(seed: int, *what: Any) -> int:
    """The same number for the same city and question."""
    key = " ".join(map(str, (seed, *what))).encode()
    return int.from_bytes(hashlib.blake2b(key, digest_size=4).digest(), "big")


def _at(state: Mapping[str, Any], hour: int) -> str:
    # A mood that somebody asked for (``deep_rooms``) stays for its hours.
    held = (state.get("made") or {}).get("mood")
    if held and held["from"] <= hour < held["until"]:
        return str(held["is"])
    if hour < QUIET:
        return "calm"
    n = dice(state["seed"], "mood", (hour + 1) // LAST) % 100
    return next(kind for kind, most in SHARES if n < most)


def mood(state: Mapping[str, Any], ahead: int = 0) -> str:
    """What the mountain does, now or so many hours ahead: one of KINDS."""
    return _at(state, state["hour"] + ahead)


def begins(state: Mapping[str, Any]) -> bool:
    """Whether the mood turned with this hour."""
    return mood(state) != mood(state, -1) or (state["hour"] + 1) % LAST == 0


def within(state: Mapping[str, Any], kinds: tuple[str, ...], hours: int) -> int:
    """In how many hours one of these comes, or -1 when none does in that time."""
    return next((n for n in range(hours + 1) if mood(state, n) in kinds), -1)


def ships(state: Mapping[str, Any], days: int = 2) -> list[dict[str, Any]]:
    """The airships of today and the days after, by when they land. One that would come while the hole is
    closed turns back. The drawing lets them down at the same hours."""
    first = state["hour"] // 24
    out = []
    for day in range(first, first + days):
        for berth, calls in enumerate(CALLS):
            for call, (a, b) in enumerate(calls):
                s = SHIPS[berth, call]
                lands = day * 24 + a
                out.append(
                    {
                        "id": f"d{day}.{berth}.{call}", "name": s["name"], "lands": lands,
                        "leaves": day * 24 + b, "brings": s["brings"], "takes": s["takes"],
                        "off": _at(state, math.floor(lands)) == "closed",
                    }
                )  # fmt: skip
    return sorted(out, key=lambda x: (x["lands"], x["id"]))


def moored(state: Mapping[str, Any]) -> list[dict[str, Any]]:
    """The ships at the mast in this hour. Before the hole closes they cast off, and the drawing shows none
    either; who still has time comes back when it opens."""
    now = state["hour"]
    if _at(state, now) == "closed":
        return []
    return [
        x for x in ships(state, 1) if not x["off"] and x["lands"] < now + 1 and x["leaves"] > now
    ]


_NOW = {
    "calm": "The mountain is quiet.",
    "surge": "The fall has swollen. There is more lava than anybody asked for, and sparks fly.",
    "ash": "Ash is coming down over the city.",
    "gas": "A yellow gas rises from the bed of lava.",
    "quake": "The mountain shakes.",
    "closed": "A storm outside has closed the hole in the roof. There is no daylight, and no airship comes.",
}
COMES = {
    "calm": "a quiet spell", "surge": "a surge in the fall", "ash": "ash", "gas": "gas from the bed",
    "quake": "a quake", "closed": "a storm over the hole",
}  # fmt: skip
TURNS = {
    "calm": "The mountain grew quiet again.",
    "surge": "The fall swelled, and sparks flew over the hole.",
    "ash": "Ash began to come down over the city.",
    "gas": "Yellow gas began to rise from the bed of lava.",
    "quake": "The mountain shook.",
    "closed": "A storm outside closed the hole in the roof.",
}


def in_words(state: Mapping[str, Any]) -> str:
    return _NOW[mood(state)]


assert set(SHIPS) == {(b, c) for b, calls in enumerate(CALLS) for c, _ in enumerate(calls)}
