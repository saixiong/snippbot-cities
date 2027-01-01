"""High Skerry's day, hour by hour, for the page that draws it: who walks where in the streets, and who
is on which floor of a building.

One function, :func:`day`, behind one route (``GET /api/skerry/day?hour=<h>[&of=<id>]``). Without
``of`` it gives the streets of that hour of today: everybody who walks from one door to another, with
the kind of errand (``skerry_folk.KINDS``), so that what the books say happens (a delivery, an outing,
the lift, the watch) is somebody one can see. With ``of`` it gives everybody tied to that building or
place at that hour, as ``skerry_folk.inside`` does now. Rows are short lists, so that a whole hour of
the city is small enough for a page. Nothing here is stored or asked of a model. Standard library and
this package only.
"""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

from . import TownError, skerry
from . import skerry_folk as folk
from . import skerry_trade as trade

COLUMNS = ("key", "from", "to", "kind", "folk")
WHO = ("name", "sex", "life", "build", "trade", "standing")  # of each who walks, for the label and the body


def street(state: Mapping[str, Any], hour: int | None = None) -> dict[str, Any]:
    """Everybody who is out in an hour of today, and where they come from and go to."""
    s = state if hour is None else folk._at_hour(state, hour)
    seed = s["seed"]
    out: list[list[str]] = []
    who_: dict[str, list[Any]] = {}
    count = {"people": 0, "out": 0, "asleep": 0, "in": 0}
    by_folk = dict.fromkeys(folk.FOLK, 0)
    for who in folk.everybody(s):
        if who.role == "visitor":
            continue
        sl = folk.slot(s, who)
        count["people"] += 1
        count["asleep"] += sl.asleep
        if sl.walk:
            mine = folk.folk_of(seed, who.key)
            out.append([who.key, sl.walk[0], sl.walk[1], sl.walk[2], mine])
            c = folk.card(s, who)
            who_[who.key] = [folk.name(s, who.key), c.get("sex", ""), c["life"], c["build"], c["trade"], c["standing"]]
            by_folk[mine] += 1
        if sl.at:
            count["in"] += 1
        else:
            count["out"] += 1
    used = sorted({row[3] for row in out})
    return {
        "hour": s["hour"] % 24, "day": s["hour"] // 24 + 1, "columns": list(COLUMNS),
        "kinds": {k: folk.KINDS[k] for k in used}, "out": out, "who_columns": list(WHO), "who": who_,
        "count": count | {"walking": by_folk},
    }  # fmt: skip


def day(state: Mapping[str, Any], hour: int, of: str = "") -> dict[str, Any]:
    """The streets in an hour of today, or everybody of one building or place then."""
    if not isinstance(hour, int) or isinstance(hour, bool) or not 0 <= hour < 24:
        raise TownError("An hour is 0 to 23.", "bad_hour")
    if of:
        if of not in trade.HOUSE and of not in skerry.PLACE:
            raise TownError("There is no such building.", "no_such_place")
        return folk.inside(state, of, hour)
    return street(state, hour)
