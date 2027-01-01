"""Checks on a long run of Zionnel: nobody starves, nobody is broke for ever, no stock grows without end, the books
hold, and every link of the chain matters. Each check gives a list of faults in words, empty when all is well, so
the tests and the planted-fault runner (``server/zionnel_faults.py``) read the same thing. Standard library only.
"""

from __future__ import annotations

from collections.abc import Callable, Mapping
from typing import Any

from . import zionnel as z

BROKE_FOR_EVER = 20  # days a household may be without a coin before it counts as broke for ever
# The stocks that must stay bounded, with the most each may ever reach. Those in TREND may not climb on steadily
# either; the others fill up to a limit the rules set (a box, the mint's target, the feast) and stop there.
TREND = ("birds", "lining", "wild", "eggs_waiting", "rope", "lean")
# Plain numbers, not the rules' own constants: a fault in a constant mustn't move the bound it is checked against.
STOCKS: dict[str, float] = {
    "birds": 900, "lining": 100, "coins": 70 * 850, "rope": 100, "plates_left": 5000, "wild": 2000,
    "eggs_waiting": 1000, "chest": 12 * 850 * 1.6, "lean": 20,
}
# What must keep happening, at least this much a day on average over the last sixty days.
BUSY: dict[str, float] = {
    "cracked": 20, "plates": 300, "served": 500, "brewed": 10, "potions": 30, "recipes": 3, "shells": 30,
    "lined": 30, "home": 20, "wages": 1500,
}


def run(
    seed: int = 7, days: int = 400, *, plan: Mapping[int, Callable[[dict[str, Any]], dict[str, Any]]] | None = None,
    live: Callable[[Mapping[str, Any], int], dict[str, Any]] | None = None,
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    """A city lived for so many days. ``plan`` changes it at the start of a day (to cut or mend a link). Gives the
    last state and one row a day, with the longest a household has been broke and whether the books held."""
    s = z.fresh(seed)
    rows: list[dict[str, Any]] = []
    books = True
    for d in range(days):
        if plan and d in plan:
            s = plan[d](s)
        for _ in range(24):
            if live:
                s = live(s, 1)
            else:
                z.step(s)  # in place: a copy an hour would take most of the time
            books = books and z.books_right(s)
        row = dict(s["days"][-1]) if s["days"] else {"day": d}
        row["longest_broke"] = max(h[4] for h in s["homes"])
        row["books"] = books
        rows.append(row)
    return s, rows


def problems(state: Mapping[str, Any], rows: list[dict[str, Any]]) -> list[str]:
    """What is wrong with a long run that nobody cut."""
    out = []
    starved = [r["day"] for r in rows if r.get("starving", 0) > 0]
    if starved:
        out.append(f"Households starved (two days or more without half their plates) on {len(starved)} days,"
                   f" first on day {starved[0]}.")  # fmt: skip
    # Short of plates without starving is still wrong in a city whose table always has a seat for a stranger: more than
    # one home a day on average (the drawn households, 27 Dec, eat well enough that the broke never starve outright).
    short = sum(r.get("short", 0) for r in rows)
    if short > len(rows):
        out.append(f"Homes went short of plates {short} times in {len(rows)} days.")
    broke = [r["day"] for r in rows if r["longest_broke"] >= BROKE_FOR_EVER]
    if broke:
        out.append(f"A household was broke for {BROKE_FOR_EVER} days or more, first on day {broke[0]}.")
    if not all(r["books"] for r in rows):
        first = next(r["day"] for r in rows if not r["books"])
        out.append(f"The books stopped adding up on day {first}.")
    for key, most in STOCKS.items():
        values = [r[key] for r in rows if key in r]
        if not values:
            out.append(f"{key} was never measured.")
            continue
        if max(values) > most:
            out.append(f"{key} reached {max(values)}, over its bound of {most}.")
        # Past the first tenth (the start), the last quarter may not climb over all that came before it.
        n = len(values)
        a, b = max(values[n // 10 : 3 * n // 4]), max(values[3 * n // 4 :])
        if key in TREND and b > a * 1.2 + 10:
            out.append(f"{key} keeps growing: at most {a} before the last quarter, {b} in it.")
    for key, least in BUSY.items():
        late = mean(rows[-60:], key)
        if late < least:
            out.append(f"Too little {key} in the last sixty days ({late:.0f} a day, at least {least}): a link has"
                       " stopped.")  # fmt: skip
    # What is carried from hour to hour must stay below one of what it counts towards.
    for key, most in (("quick_carry", 100), ("fish_carry", 2), ("recipe_carry", 3), ("spell_carry", 4)):
        if not 0 <= state.get(key, 0) < most:
            out.append(f"{key} is {state.get(key)}: a count that should run over has piled up.")
    for key in ("birds",):
        late = [r[key] for r in rows[-30:] if key in r]
        if late and min(late) < 150:
            out.append(f"The {key} dwindled to {min(late)}: the Slack.")
    return out


def mean(rows: list[dict[str, Any]], key: str) -> float:
    return sum(r.get(key, 0) for r in rows) / max(1, len(rows))


def felt(
    base: list[dict[str, Any]], cut: list[dict[str, Any]], key: str, first: int, last: int, *, rises: bool = False,
    by: float = 0.3,
) -> str:
    """Whether a cut between those days was felt in ``key``: it fell (or rose) by at least ``by`` of the uncut run."""
    a, b = mean(base[first:last], key), mean(cut[first:last], key)
    if rises:
        return "" if b >= a + max(by * 10, abs(a) * by) else f"{key} hardly rose: {a:.1f} uncut, {b:.1f} cut."
    if a <= 0:
        return f"{key} never happened, even uncut: a cut can't be felt in it."
    return "" if b <= a * (1 - by) else f"{key} hardly fell: {a:.1f} uncut, {b:.1f} cut."


def found_back(
    base: list[dict[str, Any]], cut: list[dict[str, Any]], key: str, first: int, last: int, *, rises: bool = False,
) -> str:
    """Whether the city found back after the mend: ``key`` near the uncut run again between those days."""
    a, b = mean(base[first:last], key), mean(cut[first:last], key)
    if rises:
        return "" if b <= a + max(3.0, abs(a) * 0.25) else f"{key} stayed high: {a:.1f} uncut, {b:.1f} after mend."
    return "" if b >= a * 0.75 else f"{key} did not come back: {a:.1f} uncut, {b:.1f} after the mend."


# What each link's cut is felt in first, and whether that rises rather than falls.
FELT_IN: dict[str, tuple[str, bool, float]] = {
    "ledges-listening": ("cracked", False, 0.5), "listening-candling": ("cracked", False, 0.5),
    "candling-exchange": ("cracked", False, 0.5), "exchange-kitchens": ("plates", False, 0.5),
    "kitchens-pans": ("plates", False, 0.5), "pans-table": ("plates", False, 0.5),
    "table-shellworks": ("shells", False, 0.4), "exchange-kettlery": ("brewed", False, 0.5),
    "kettlery-steps": ("potions", False, 0.5), "steps-spells": ("recipes", False, 0.5),
    "spells-shellworks": ("shells", False, 0.2), "shellworks-ledges": ("lined", False, 0.5),
    "riggers": ("wear", True, 0.3), "tuners": ("tuned", False, 0.3), "fishers": ("fed", False, 0.3),
    "hatchers": ("home", False, 0.5), "ferries": ("rope_in", False, 0.5), "poise": ("lean", True, 0.3),
}  # fmt: skip
