"""Plants faults in a copy of Zionnel's rules and shows that the checks catch each one.

    python server/zionnel_faults.py [--days 240] [--only name]

Each fault is a small change to the source of ``server/cities/zionnel*.py`` in a temporary copy: a coin minted without
being booked, quick eggs sent on, cuts that cut nothing, nobody mending, birds that never leave, wages never paid and
so on. The copy is loaded as the package ``cities`` and the same checks the tests use (``zionnel_checks``) are
run on it. A fault that no check finds is a check missing: the script ends with an error then. Standard library only.
"""

from __future__ import annotations

import argparse
import importlib
import importlib.util
import shutil
import sys
import tempfile
from collections.abc import Callable
from pathlib import Path
from typing import Any

PACKAGE = Path(__file__).resolve().parents[1] / "server/cities"


def load(folder: Path) -> Any:
    for name in [n for n in sys.modules if n == "cities" or n.startswith("cities.")]:
        del sys.modules[name]
    spec = importlib.util.spec_from_file_location(
        "cities", folder / "__init__.py", submodule_search_locations=[str(folder)]
    )
    assert spec and spec.loader
    package = importlib.util.module_from_spec(spec)
    sys.modules["cities"] = package
    spec.loader.exec_module(package)
    return importlib.import_module("cities.zionnel_checks")


def long_run(days: int = 0) -> Callable[[Any, int], list[str]]:
    """The long run's checks, over its own days or the run's."""

    def check(checks: Any, most: int) -> list[str]:
        s, rows = checks.run(7, days or most)
        return list(checks.problems(s, rows))

    return check


def felt(link: str) -> Callable[[Any, int], list[str]]:
    def check(checks: Any, _: int) -> list[str]:
        z = checks.z
        key, rises, by = checks.FELT_IN[link]
        _, base = checks.run(7, 44)
        _, cut = checks.run(7, 44, plan={30: lambda s: z.cut(s, link)})
        fault = checks.felt(base, cut, key, 32, 42, rises=rises, by=by)
        return [fault] if fault else []

    return check


def quick_eggs(checks: Any, _: int) -> list[str]:
    """The test's own check: with the hatchers stopped, no quick egg leaves the Listening House but home."""
    z = checks.z
    s = z.fresh(7)
    for _ in range(72):
        z.step(s)
    s = z.cut(s, "hatchers")
    for _ in range(96):
        z.step(s)
    quick = sum(r.get("quick", 0) for r in s["days"]) + s["today"].get("quick", 0)
    home = sum(r.get("home", 0) for r in s["days"]) + s["today"].get("home", 0)
    box = s["stops"]["listening"].get("quick", 0)
    return [] if quick == home + box and box == z.BOXES["quick"] else [f"quick {quick}, home {home}, waiting {box}"]


# name, file, the text as it is, the text with the fault, the check that must find it
FAULTS: list[tuple[str, str, Any, Any, Callable[[Any, int], list[str]]]] = [
    ("a coin minted and not booked", "zionnel.py", 's["books"]["minted"] += MINT', "pass", long_run(20)),
    ("plates that never spoil or fill", "zionnel.py", ['"plates": 5000,', "table[\"plates\"] = min(table.get(\"plates\", 0), PEOPLE * 3 // 2)"],
     ['"plates": 10**9,', "pass"], long_run()),
    ("wages never paid", "zionnel.py", "    if h == 20:\n        _wages(s)", "    if h == 20:\n        pass",
     long_run()),
    ("birds that never leave and nests without end", "zionnel.py", "leave = TURNOVER + 0.04 * s[\"sulk\"]",
     "leave = -0.01", long_run()),
    ("riggers who never mend", "zionnel.py", "    _riggers(s, h)\n", "", long_run()),
    ("birds never fed", "zionnel.py", "    got = min(need, s[\"fish\"])", "    got = 0", long_run()),
    ("quick eggs sent on as still", "zionnel.py", '_add(s, "listening", "quick", quick)',
     '_add(s, "listening", "still", quick)', quick_eggs),
    ("a cut cable that still carries", "zionnel.py", 'return bool(g["cut"]) or g["wear"] >= WEAR_BROKEN',
     'return g["wear"] >= WEAR_BROKEN', felt("candling-exchange")),
    ("stopped tuners that still tune", "zionnel.py",
     'tuners = hands(s, "tuning", h) * RATE["tuning"] if working(s, "tuners") else 0.0',
     'tuners = hands(s, "tuning", h) * RATE["tuning"]', felt("tuners")),
    ("dust that never lines the nests", "zionnel.py", "    if h == 21:\n        _line_nests(s)",
     "    if h == 21:\n        s['stops']['ledges']['dust'] = 0", felt("shellworks-ledges")),
    ("no seat at the Long Table for the broke", "zionnel.py",
     "if got < need and home[0] < PLATE and table.get(\"plates\", 0):", "if False:", long_run()),
]


def main() -> None:
    parser = argparse.ArgumentParser(description=(__doc__ or "").splitlines()[0])
    parser.add_argument("--days", type=int, default=240, help="of a long run")
    parser.add_argument("--only", default="")
    o = parser.parse_args()
    missed = []
    good = load(PACKAGE)
    s, rows = good.run(7, o.days)
    clean = good.problems(s, rows)
    print(f"unchanged rules, {o.days} days: {clean or 'no problems'}", flush=True)
    if clean:
        raise SystemExit("The unchanged rules fail their own checks; plant nothing until they pass.")
    for name, file, before, after, check in FAULTS:
        if o.only and o.only not in name:
            continue
        with tempfile.TemporaryDirectory() as tmp:
            copy = Path(tmp) / "cities"
            shutil.copytree(PACKAGE, copy, ignore=shutil.ignore_patterns("__pycache__"))
            src = (copy / file).read_text(encoding="utf-8")
            pairs = zip(before, after, strict=True) if isinstance(before, list) else [(before, after)]
            for was, now in pairs:
                if was not in src:
                    raise SystemExit(f"{name}: the text to change is no longer in {file}: {was[:60]}")
                src = src.replace(was, now, 1)
            (copy / file).write_text(src, encoding="utf-8")
            checks = load(copy)
            found = check(checks, o.days)
        print(f"{'caught' if found else 'MISSED'}: {name}" + (f" -> {found[0]}" if found else ""), flush=True)
        if not found:
            missed.append(name)
    load(PACKAGE)
    if missed:
        raise SystemExit(f"{len(missed)} planted faults were not caught: {', '.join(missed)}")


if __name__ == "__main__":
    main()
