"""Everybody inside each of High Skerry's 770 buildings and places at some hours of the first day, as the city's
rules say it: ``python dev/sky-rooms-folk.py 8 20 3 > out.json``. The page's checks of the rooms
(``tests/sky-rooms-people.test.ts``) read it, so that the people on every floor are those of the books.
Run with ``PYTHONPATH=server`` from the repository's root. Reads only; stores nothing."""

from __future__ import annotations

import json
import sys

from cities import skerry, skerry_days, skerry_folk, skerry_trade


def main(hours: list[int]) -> None:
    city = skerry_days.begin(skerry.fresh(5))
    ids = [*skerry.PLACE, *skerry_trade.HOUSE]
    out: dict[str, dict[str, list[dict]]] = {}
    for hour in hours:
        out[str(hour)] = {}
        for where in ids:
            got = skerry_folk.inside(city, where, hour)
            # Who is shut at that hour has nobody sitting up: its people are marked so on the first of them.
            out[str(hour)][where] = [{**p, "shut": bool(got.get("shut"))} for p in got["people"]]
    json.dump(out, sys.stdout, separators=(",", ":"))


if __name__ == "__main__":
    main([int(h) for h in sys.argv[1:]] or [8, 20, 3])
