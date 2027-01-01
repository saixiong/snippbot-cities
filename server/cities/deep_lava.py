"""The way of the lava under the mountain, for the rules: what it reaches, and what stands still.

The drawing keeps the list (``src/deep/lava.ts``). ``dev/deep-lava.mjs`` hands it over in
``deep_lava.json``, so what is drawn is what drives things. A shut machine lets the lava by and only stops what
it drives itself. A shut catcher takes nothing out of the fall, and all that hangs on it goes dark.
Standard library and this package only.
"""

from __future__ import annotations

import functools
from collections.abc import Collection, Mapping
from dataclasses import dataclass
from typing import Any

from . import load_data


@dataclass(frozen=True)
class Run:
    id: str
    kind: str
    start: str
    end: str
    of: str  # the machine it goes through


_DATA: dict[str, Any] = load_data("deep_lava")
NODES: dict[str, str] = dict(_DATA["nodes"])  # what each node is
RUNS: tuple[Run, ...] = tuple(Run(*r) for r in _DATA["runs"])
CALLS: tuple[tuple[tuple[float, float], ...], ...] = tuple(
    tuple((float(a), float(b)) for a, b in calls) for calls in _DATA["calls"]
)  # for each berth of the dock, from when to when a ship lies there
CATCHERS = tuple(n for n, kind in NODES.items() if kind == "catch")
OWNS = {"dippers": ("dipper-left", "dipper-right")}  # catchers that go with a place
MACHINES = ("dippers", *(n for n, kind in NODES.items() if kind == "machine"))
FULL = 1000  # wear is kept in tenths of a hundredth: here a thing breaks
MENDED = 800  # and under this it goes again
CHOKED = 60  # of a hundred: what gets by when the catchers are choked
UNSPREAD = 55  # what the arms get when nobody shares it out
SHARES = {"lip": 60, "dipper-left": 20, "dipper-right": 20}  # of all the lava that is used


@functools.lru_cache(maxsize=512)
def _hot(stops: frozenset[str]) -> frozenset[str]:
    reached, hot = {"fall"}, set()
    grew = True
    while grew:
        grew = False
        for r in RUNS:
            if r.id in hot or r.start not in reached or r.end in stops:
                continue
            hot.add(r.id)
            reached.add(r.end)
            grew = True
    return frozenset(hot)


def hot_runs(shut: Collection[str] = ()) -> frozenset[str]:
    """Which runs are hot when these stand still: the same answer as ``hotRuns`` of the drawing."""
    return _hot(frozenset(n for n in shut if NODES.get(n) == "catch"))


_INTO: dict[str, tuple[str, ...]] = {
    n: tuple(r.id for r in RUNS if r.end == n and r.start != n) for n in NODES
}


@functools.lru_cache(maxsize=1)
def _arms() -> dict[str, str]:
    """For each node the catcher that its lava comes from."""
    whole = hot_runs()
    out = {}
    for c in CATCHERS:
        dark = whole - hot_runs([c])
        out.update({n: c for n in NODES if set(_INTO[n]) & dark and NODES[n] != "bed"})
    return out


def arm(node: str) -> str:
    return _arms().get(node, "")


def reached(node: str, shut: Collection[str]) -> bool:
    """Whether lava gets to a node at all."""
    return node == "dippers" or bool(set(_INTO.get(node, ())) & hot_runs(shut))


def shut_by(state: Mapping[str, Any]) -> dict[str, str]:
    """What somebody shut, and who: at the place itself, or by an order for the city (``deep_rooms``)."""
    out = {k: str(v[0]) for k, v in state["shut"].items()}
    out.update(dict.fromkeys((state.get("made") or {}).get("shut") or (), ""))
    return out


def still(state: Mapping[str, Any]) -> list[str]:
    """All that stands still now, shut or broken. A place that has catchers of its own brings them along."""
    ids = {*shut_by(state), *state["trade"]["broken"]}
    for place, own in OWNS.items():
        if place in ids:
            ids.update(own)
        elif ids.issuperset(own):
            ids.add(place)
    return sorted(ids)


def heat(state: Mapping[str, Any], node: str, shut: Collection[str] | None = None) -> int:
    """How much of the lava it needs gets to a machine or a workshop, from 0 to 100."""
    shut = still(state) if shut is None else shut
    if not reached(node, shut):
        return 0
    if node == "dippers":
        return 100
    part = CHOKED if state["trade"]["choke"] else 100
    if "highpot" in shut and arm(node) == "lip" and node not in ("lip", "highpot"):
        part = part * UNSPREAD // 100
    return part


def caught(state: Mapping[str, Any]) -> int:
    """How much of what the city could take out of the fall it takes, from 0 to 100."""
    shut = still(state)
    part = sum(n for c, n in SHARES.items() if c not in shut)
    return part * (CHOKED if state["trade"]["choke"] else 100) // 100


def runs(state: Mapping[str, Any], machine: str) -> bool:
    shut = still(state)
    if machine in shut:
        return False
    # Steam is steam, whatever makes it: with wood under it the boiler does without the lava for a while.
    if machine == "boiler" and state["trade"]["stoked"] > state["hour"]:
        return True
    return heat(state, machine, shut) > 0


def power(state: Mapping[str, Any], machine: str) -> int:
    """How well a machine does its work, from 0 to 100."""
    if not runs(state, machine):
        return 0
    worn: int = state["trade"]["wear"][machine] // 10
    got = heat(state, machine)
    if machine == "boiler" and state["trade"]["stoked"] > state["hour"]:
        got = max(got, 70)
    return max(10, got * (100 - max(0, worn - 50)) // 100)
