"""A day of High Skerry's streets, for pages that draw it without the city's server.

    python server/high_skerry_day.py [--seed 7] [--days 20] [--out dev/high-skerry.day.json]

Lives a city for some days, then writes ``skerry_hours.day`` for each of the 24 hours of the next one,
and everybody of a few buildings at 8, 13, 20 and 3. The same seed and days give the same file.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "server"))

from cities import skerry, skerry_days, skerry_hours, skerry_trade  # noqa: E402


def main() -> None:
    o = argparse.ArgumentParser(description=(__doc__ or "").splitlines()[0])
    o.add_argument("--seed", type=int, default=7)
    o.add_argument("--days", type=int, default=20)
    o.add_argument("--out", type=Path, default=ROOT / "dev/high-skerry.day.json")
    a = o.parse_args()
    s = skerry_days.live(skerry.fresh(a.seed), 24 * a.days)
    s = skerry_days.live(s, 24 - s["hour"] % 24)  # to the midnight that begins a day
    homes = [h.id for h in skerry_trade.HOUSES if h.role == "home"][:2]
    some = [*homes, "the-left-glove", "kitchen", "castle"]
    out = {
        "seed": a.seed, "day": s["hour"] // 24 + 1,
        "hours": [skerry_hours.day(s, h) for h in range(24)],
        "inside": {x: {str(h): skerry_hours.day(s, h, x) for h in (3, 8, 13, 20)} for x in some},
    }  # fmt: skip
    a.out.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(a.out, a.out.stat().st_size // 1000, "KB")


if __name__ == "__main__":
    main()
