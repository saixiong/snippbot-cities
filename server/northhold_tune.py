"""One line a day of Northhold living by itself: ``python server/northhold_tune.py [days] [seed] [cut:link:from:to ...]``.

For tuning the rules (``docs/world/tech-life.md``: look at each stock's longest run at zero, not its average).
Standard library only; set PYTHONPATH to this checkout's ``server``.
"""

from __future__ import annotations

import sys
import time

from cities import northhold as base
from cities import northhold_days as days
from cities import northhold_trade as trade


def main() -> None:
    many = int(sys.argv[1]) if len(sys.argv) > 1 else 40
    seed = int(sys.argv[2]) if len(sys.argv) > 2 else 7
    cuts = [a.split(":") for a in sys.argv[3:] if a.startswith("cut:")]
    s = base.fresh(seed)
    began = time.monotonic()
    keys = ("people", "coin", "crown", "exchange", "purse", "content", "warmth", "hungry", "starving", "broke",
            "open", "meals", "soup", "dug", "sorted", "wages", "unpaid", "tithe", "up", "down", "lifted", "cover")
    print("day " + " ".join(k[:7].rjust(7) for k in keys) + "  moods  stocks")
    for day in range(many):
        for _, link, a, b in cuts:
            s["cut"][link] = int(a) <= day < int(b)
        s = days.live(s, 24)
        assert trade.books_hold(s), day
        d = s["trade"]["days"][-1]
        st = d["stocks"]
        print(f"{d['day']:3d} " + " ".join(str(d[k]).rjust(7) for k in keys) + f"  {d['moods']}  "
              + " ".join(f"{k}={v}" for k, v in st.items()))  # fmt: skip
    print(f"{time.monotonic() - began:.1f} s", file=sys.stderr)


if __name__ == "__main__":
    main()
