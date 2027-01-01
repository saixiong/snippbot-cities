"""Zionnel: the city of red towers over the fog, and how it lives by itself.

The city lives by the way of the egg, a closed chain: nests lay, climbers gather, the Listening House sends every
quick egg home and the still ones on, the Candling Tower grades them, the Shell Exchange sells them to the hungry arm
(kitchens, Slow Pans, Long Table) and the clever arm (Kettlery, Apothecary Steps, House of Unfinished Spells), both
send their shells to the Shellworks, which cuts coin and sends the dust home to line the nests. Coin buys rope, feed
and repairs, which keep the ledges safe and the birds laying.

Every link is a cable (``legs``) or a service. A cable carries only while it is whole and the box at its far end has
room; a stop works only while its people are on shift and its outputs have room. So a cut stops what is behind it as
well as what is in front: the city feels it. Mend it and the goods flow again.

State is one plain JSON dict. :func:`live` lives one hour of it. No model is asked for anything: every number is code,
and nothing is random but a hash of the seed and the question. Money only moves; the Shellworks' mint and the coins
worn out are its only doors, and :func:`books_right` checks them. Standard library and this package only.
"""

from __future__ import annotations

import math
from collections.abc import Mapping
from typing import Any

from . import load_data
from . import zionnel_sky as sky
from .zionnel_sky import dice

DATA: dict[str, Any] = load_data("zionnel")
NAMES: dict[str, str] = DATA["names"]
STOPS: tuple[dict[str, Any], ...] = tuple(DATA["stops"])
STOP: dict[str, dict[str, Any]] = {s["id"]: s for s in STOPS}
LEGS: tuple[dict[str, Any], ...] = tuple(DATA["legs"])
LEG: dict[str, dict[str, Any]] = {g["id"]: g for g in LEGS}
SERVICES: dict[str, dict[str, Any]] = {s["id"]: s for s in DATA["services"]}
JOBS: dict[str, dict[str, Any]] = DATA["jobs"]
CALLINGS: dict[str, dict[str, Any]] = DATA["callings"]
SKINS: tuple[tuple[str, str, str], ...] = tuple(tuple(x) for x in DATA["skins"])  # type: ignore[misc]
SKIN: dict[str, int] = {s[0]: i for i, s in enumerate(SKINS)}
BIRDS: dict[str, list[str]] = DATA["birds"]
EGGS: dict[str, dict[str, Any]] = DATA["eggs"]
MOODS: dict[str, str] = DATA["moods"]
LINKS = (*LEG, *SERVICES)  # all that can be cut

# ── numbers ──────────────────────────────────────────────────────────
QUICK = 35  # in a hundred gathered eggs, so many have a life in them
LAY = 0.55  # eggs a nesting bird lays in a day, in the best of times
NESTS = 900  # room on the ledges for nesting birds
GROWN = 0.15  # of the quick eggs that hatch, so many come back to nest
HATCH_DAYS = 12
TURNOVER = 0.02  # of the birds, so many fly off to other canyons each day
FEED = 8  # birds one fish feeds for a day
BATTER = 24  # plates in a cracked egg
YARD = 4  # plates in a yard kettle egg
TUNE = 78  # tension at which a skin rings its proper note
BOX = 400
BOXES = {"eggs": 120, "still": 200, "candled": 200, "to_kitchens": 60, "to_kettlery": 40, "batter": 2400,
         "plates": 5000, "base": 400, "potions": 400, "for_spells": 100, "quick": 120, "shell": 150}  # fmt: skip
STORE = 300  # export units the chest keeps
ROPE, LENS = 80, 100
WAGE = 4  # coins a working home gets in a day
PURSE_FLOOR, PURSE_CAP = 300, 1500  # what a workplace keeps at least and at most; the chest makes up and takes the rest
CHEST = 12 * 850  # coins the chest keeps; what is over is shared out at a feast (850: the households it was set for)
SPILL = 60  # coins a household keeps before it spends on seats in the Skull, bridge birthdays and tolls
TARGET = 70  # coins a home, all purses together, beyond which the Shellworks makes glaze instead
MINT = 3  # coins cut from one shell
PLATE, POTION, RECIPE, FISH_PAIR = 1, 4, 4, 1  # prices; a pair of fish is a coin
BREW = 4  # bottles of potion base in one egg
TAX = 5  # one in so many coins of the Exchange goes to the chest
WEAR_BROKEN, WEAR_SLOW = 90, 60
RATE = {"ledges": 0.45, "listening": 1.0, "candling": 1.0, "exchange": 1.0, "kitchens": 0.4, "pans": 16.0,
        "kettlery": 0.3, "steps": 2.0, "spells": 1.0, "shellworks": 0.25, "rigging": 0.15, "tuning": 0.6,
        "fishing": 1.5, "hatchers": 10.0, "masons": 0.05}  # fmt: skip
PAYER = {job: j["pays"] for job, j in JOBS.items()}
PURSES = ("chest", "hungry", "clever", "exchange", "sales")
STARTED = {"chest": 8000, "hungry": 800, "clever": 500, "exchange": 500, "sales": 0}
HOME_COIN = 55


REAL: dict[str, Any] = load_data("zionnel_homes")
"""The city's real homes, written from the drawing's register by tests/zion-rooms-export.test.ts: each
home's household, floors, the floor's own people and who is on which floor at every hour."""
_CALLING = {"carver": "carvers", "rigger": "riggers", "wingfolk": "wingfolk", "kettler": "kettlers", "fogfolk": "fogfolk"}


def _lives(h: Mapping[str, Any]) -> list[Mapping[str, Any]]:
    """A home's own household: its people but the floor's own and those who come in."""
    return [p for p in h["people"] if "kin" not in p and not p.get("visitor")]


def _homes() -> tuple[tuple[tuple[str, str, str, int, int], ...], tuple[str, ...]]:
    """Every household of the drawn city (a home with people of its own): (job, calling of who lives there, the calling
    its home was built for, people, shift), and the home's id. Each household earns at one job of the rules: the jobs
    keep their shares of the city (``homes`` in data/zionnel.json, out of 850), filled first from households of the
    job's own calling, then from the rest (a rigger family may cut coin at the Shellworks)."""
    lived = [h for h in REAL["homes"] if _lives(h)]
    n = len(lived)
    whole = sum(j["homes"] for j in JOBS.values())
    share = {job: j["homes"] * n / whole for job, j in JOBS.items()}
    quota = {job: max(1, int(v)) for job, v in share.items()}
    for job in sorted(share, key=lambda k: share[k] - int(share[k]), reverse=True)[: n - sum(quota.values())]:
        quota[job] += 1
    left = dict(quota)
    job_of: list[str | None] = [None] * n
    for i, h in enumerate(lived):  # first the job's own calling, the job with most room first
        mine = [j for j in JOBS if JOBS[j]["calling"] == _CALLING[h["calling"]] and left[j] > 0]
        if mine:
            job_of[i] = max(mine, key=lambda j: (left[j] / quota[j], -list(JOBS).index(j)))
            left[job_of[i]] -= 1  # type: ignore[index]
    for i in range(n):
        if job_of[i] is None:
            job_of[i] = max(JOBS, key=lambda j: (left[j], -list(JOBS).index(j)))
            left[job_of[i]] -= 1  # type: ignore[index]
    rows, ids, seen = [], [], dict.fromkeys(JOBS, 0)
    for h, job in zip(lived, job_of, strict=True):
        assert job is not None
        k = seen[job]
        seen[job] += 1
        rows.append((job, _CALLING[h["calling"]], _CALLING[h["built"]], len(_lives(h)), k % len(JOBS[job]["shifts"])))
        ids.append(h["id"])
    return tuple(rows), tuple(ids)


HOMES, HOME_IDS = _homes()
HOME_AT: dict[str, int] = {h: i for i, h in enumerate(HOME_IDS)}
REAL_AT: dict[str, dict[str, Any]] = {h["id"]: h for h in REAL["homes"]}
BY_JOB: dict[str, list[int]] = {job: [i for i, h in enumerate(HOMES) if h[0] == job] for job in JOBS}
GROUPS = tuple(tuple(i for i in range(len(HOMES)) if i % 10 == j) for j in range(10))


def _on(shift: list[int], h: int) -> bool:
    a, b = shift
    return a <= h < b if a < b else h >= a or h < b


def _hands() -> dict[str, tuple[int, ...]]:
    out = {}
    for job, j in JOBS.items():
        homes = BY_JOB[job]
        out[job] = tuple(
            sum(1 for k, _ in enumerate(homes) if _on(j["shifts"][k % len(j["shifts"])], h)) for h in range(24)
        )
    return out


HANDS = _hands()
PEOPLE = sum(h[3] for h in HOMES)


# ── the state ────────────────────────────────────────────────────────
def copied(value: Any) -> Any:
    """A copy of plain JSON, which is all the state is made of."""
    if isinstance(value, dict):
        return {k: copied(v) for k, v in value.items()}
    if isinstance(value, list):
        return [copied(v) for v in value]
    return value


def fresh(seed: int = 7) -> dict[str, Any]:
    stops = {s["id"]: {} for s in STOPS}
    stops["ledges"].update(eggs=0, dust=0, ash=0)
    stops["candling"]["lens"] = LENS
    stops["table"]["plates"] = 1500
    homes = [[HOME_COIN, 0, 70, 1, 0, -99] for _ in HOMES]  # purse, hungry days, content, yard eggs, broke days, potion
    s: dict[str, Any] = {
        "seed": seed, "hour": 0, "v": 1,
        "birds": {"phoenix": 220, "dragon": 170, "wyrm": 80, "glass": 30},
        "hatching": [], "wild": 150, "lay_carry": 0.0, "grow_carry": 0.0, "quick_carry": 0, "fish_carry": 0,
        "laid": [300] * 7, "gathered": [190] * 7, "lining": 70.0, "fed": 1.0, "sulk": 0.0, "fish": 0,
        "stops": stops,
        "legs": {g["id"]: {"wear": 10.0 + dice(seed, "wear", g["id"]) % 20, "cut": False} for g in LEGS},
        "services": dict.fromkeys(SERVICES, False),  # cut or not
        "purses": dict(STARTED),
        "store": {"rope": 50, "recipes": 0, "glaze": 0, "ash": 0},
        "skins": [[float(TUNE), 0] for _ in SKINS],  # tension, cut cables
        "homes": homes,
        "books": {"began": sum(STARTED.values()) + HOME_COIN * len(HOMES), "minted": 0, "ground": 0, "up": 0,
                  "down": 0},
        "turn": 0,  # whose turn at the Exchange
        "lean": 0.0,  # how far the Nods have drifted from their poise
        "recipe_carry": 0, "spell_carry": 0,
        "today": {}, "days": [], "news": [], "burnings": 0, "elder_until": -1,
        "where": {}, "names": {}, "bags": {}, "last": {}, "made": {},
    }  # fmt: skip
    return s


def day(state: Mapping[str, Any]) -> int:
    return int(state["hour"]) // 24


def clock(state: Mapping[str, Any]) -> str:
    h = state["hour"]
    return f"day {h // 24 + 1}, {h % 24:02d}:00"


def coins(s: Mapping[str, Any]) -> int:
    """Every coin in the city: purses, homes and what visitors carry."""
    return (
        sum(s["purses"].values())
        + sum(h[0] for h in s["homes"])
        + sum(b.get("coin", 0) for b in s["bags"].values())
    )


def books_right(s: Mapping[str, Any]) -> bool:
    b = s["books"]
    return coins(s) == b["began"] + b["minted"] - b["ground"] + b["up"] - b["down"]


def _count(s: dict[str, Any], what: str, n: float = 1) -> None:
    t = s["today"]
    t[what] = t.get(what, 0) + n


def _news(s: dict[str, Any], place: str, told: str, action: str = "city", who: tuple[str, ...] = ()) -> None:
    s["news"].append({"hour": s["hour"], "place": place, "action": action, "told": told, "who": list(who)})


def _move(s: dict[str, Any], frm: str, to: str, n: int) -> int:
    """Coins from one purse to another, as many as there are."""
    n = max(0, min(n, s["purses"][frm]))
    s["purses"][frm] -= n
    s["purses"][to] += n
    return n


def _box(s: Mapping[str, Any], stop: str, good: str) -> int:
    return int(s["stops"][stop].get(good, 0))


def _room(s: Mapping[str, Any], stop: str, good: str) -> int:
    return max(0, BOXES.get(good, BOX) - _box(s, stop, good))


def _add(s: dict[str, Any], stop: str, good: str, n: int) -> None:
    box = s["stops"][stop]
    box[good] = box.get(good, 0) + n


def broken(s: Mapping[str, Any], leg: str) -> bool:
    g = s["legs"][leg]
    return bool(g["cut"]) or g["wear"] >= WEAR_BROKEN


def _carries(s: Mapping[str, Any], leg: str) -> float:
    """How much of its load a cable can carry now."""
    if broken(s, leg):
        return 0.0
    w = s["legs"][leg]["wear"]
    return 1.0 if w < WEAR_SLOW else (WEAR_BROKEN - w) / (WEAR_BROKEN - WEAR_SLOW)


def working(s: Mapping[str, Any], job: str) -> bool:
    """A service that wasn't cut."""
    return not s["services"].get(job, False)


def hands(s: Mapping[str, Any], job: str, h: int | None = None) -> int:
    h = s["hour"] % 24 if h is None else h
    if sky.mood(s) == "baring" and h == 12:  # the hour everybody looks down in silence
        return 0
    return HANDS[job][h]


def birds(s: Mapping[str, Any]) -> int:
    return int(sum(s["birds"].values()))


def warm(s: Mapping[str, Any]) -> float:
    """The warm air the great phoenixes make, which riggers and riders climb on."""
    return min(1.0, s["birds"]["phoenix"] / 160)


def laying(s: Mapping[str, Any]) -> float:
    """Eggs the nests lay in a day now."""
    lining = 0.55 + 0.45 * s["lining"] / 100
    fed = 0.45 + 0.55 * s["fed"]
    return birds(s) * LAY * lining * fed * (1 - 0.5 * s["sulk"])


# ── the stops ────────────────────────────────────────────────────────
def _ledges(s: dict[str, Any], able: float) -> None:
    kind = sky.mood(s)
    if kind == "gale":
        return
    able *= {"high_fog": 0.5, "lightning": 0.7}.get(kind, 1.0)
    keep = math.ceil(s["laid"][-1] / 3)  # the law: never take the last third of a day's laying
    n = int(min(able, s["wild"] - keep, _room(s, "ledges", "eggs")))
    if n > 0:
        s["wild"] -= n
        _add(s, "ledges", "eggs", n)
        _count(s, "gathered", n)


def _listening(s: dict[str, Any], able: float) -> None:
    box = s["stops"]["listening"]
    n = int(min(able, box.get("eggs", 0)))
    # Neither door may be full: a quick egg never goes on, so a full home door stops the sorting.
    n = min(n, _room(s, "listening", "still") * 100 // (100 - QUICK), _room(s, "listening", "quick") * 100 // QUICK)
    if n <= 0:
        return
    s["quick_carry"] += n * QUICK
    quick = s["quick_carry"] // 100
    s["quick_carry"] %= 100
    box["eggs"] -= n
    _add(s, "listening", "quick", quick)
    _add(s, "listening", "still", n - quick)
    _count(s, "quick", quick)
    _count(s, "still", n - quick)


def _hatchers(s: dict[str, Any], able: float) -> None:
    if not working(s, "hatchers"):
        return
    n = int(min(able, _box(s, "listening", "quick")))
    if n > 0:
        s["stops"]["listening"]["quick"] -= n
        d = day(s) + HATCH_DAYS
        if s["hatching"] and s["hatching"][-1][0] == d:
            s["hatching"][-1][1] += n
        else:
            s["hatching"].append([d, n])
        _count(s, "home", n)


def _candling(s: dict[str, Any], able: float) -> None:
    box = s["stops"]["candling"]
    lens = box.get("lens", 0)
    if lens <= 0:
        return
    if lens < 20:
        able /= 2
    n = int(min(able, box.get("still", 0), _room(s, "candling", "candled")))
    if n > 0:
        box["still"] -= n
        _add(s, "candling", "candled", n)
        box["lens_carry"] = box.get("lens_carry", 0) + n
        box["lens"] = max(0, lens - box["lens_carry"] // 30)
        box["lens_carry"] %= 30
        _count(s, "candled", n)


def price(s: Mapping[str, Any]) -> int:
    """What a candled egg fetches: the mix of what the birds lay."""
    total = birds(s) or 1
    return round(sum(s["birds"][b] * EGGS[BIRDS[b][1]]["price"] for b in BIRDS) / total)


def _exchange(s: dict[str, Any], able: float) -> None:
    box = s["stops"]["exchange"]
    p = price(s)
    for _ in range(int(min(able, box.get("candled", 0)))):
        # Two of every three to the hungry arm, while it can pay and has room; else to the other. When the Long
        # Table runs low, food comes first: three of every four.
        low = _box(s, "table", "plates") < PEOPLE // 2
        order = ("hungry", "clever") if s["turn"] % (4 if low else 3) else ("clever", "hungry")
        for arm in order:
            out = "to_kitchens" if arm == "hungry" else "to_kettlery"
            if s["purses"][arm] >= p and _room(s, "exchange", out):
                _move(s, arm, "exchange", p)
                _move(s, "exchange", "chest", p // TAX)
                box["candled"] -= 1
                _add(s, "exchange", out, 1)
                _count(s, f"sold_{arm}")
                s["turn"] += 1
                break
        else:
            return


def _kitchens(s: dict[str, Any], able: float) -> None:
    box = s["stops"]["kitchens"]
    want = able + box.get("frac", 0)
    n = int(min(want, box.get("eggs", 0), _room(s, "kitchens", "batter") // BATTER,
                _room(s, "kitchens", "shell")))  # fmt: skip
    box["frac"] = round(want - n, 3) if n == int(want) else 0.0  # what is left of the hour counts in the next  # a slow hour adds to the next
    if n > 0:
        box["eggs"] -= n
        _add(s, "kitchens", "batter", n * BATTER)
        _add(s, "kitchens", "shell", n)
        _count(s, "cracked", n)


def _pans(s: dict[str, Any], able: float) -> None:
    box = s["stops"]["pans"]
    n = int(min(able, box.get("batter", 0), _room(s, "pans", "plates")))
    if n > 0:
        box["batter"] -= n
        _add(s, "pans", "plates", n)
        _count(s, "plates", n)


def _kettlery(s: dict[str, Any], able: float) -> None:
    box = s["stops"]["kettlery"]
    want = able + box.get("frac", 0)
    n = int(min(want, box.get("eggs", 0), _room(s, "kettlery", "base") // BREW,
                _room(s, "kettlery", "shell")))  # fmt: skip
    box["frac"] = round(want - n, 3) if n == int(want) else 0.0  # what is left of the hour counts in the next
    if n > 0:
        box["eggs"] -= n
        _add(s, "kettlery", "base", BREW * n)
        _add(s, "kettlery", "shell", n)
        _count(s, "brewed", n)


def _steps(s: dict[str, Any], able: float) -> None:
    box = s["stops"]["steps"]
    n = int(min(able, box.get("base", 0), _room(s, "steps", "potions")))
    if n <= 0:
        return
    box["base"] -= n
    # One in four goes up to the House of Unfinished Spells, while it has room for them.
    s["spell_carry"] += n
    up = min(s["spell_carry"] // 4, _room(s, "steps", "for_spells"))
    s["spell_carry"] -= up * 4 if up else 0
    s["spell_carry"] = min(s["spell_carry"], 3)
    _add(s, "steps", "for_spells", up)
    _add(s, "steps", "potions", n - up)
    _count(s, "potions", n)


def _spells(s: dict[str, Any], able: float) -> None:
    box = s["stops"]["spells"]
    n = int(min(able, box.get("potions", 0)))
    if n <= 0:
        return
    made = (s["recipe_carry"] + n) // 3
    if made and s["store"]["recipes"] + made > STORE:
        return  # nobody to sell them to: the trials wait, and nothing is counted
    box["potions"] -= n
    s["recipe_carry"] = (s["recipe_carry"] + n) % 3
    s["store"]["recipes"] += made
    _move(s, "chest", "clever", made * RECIPE)
    _count(s, "recipes", made)


def total_target() -> int:
    return TARGET * len(HOMES)


def _shellworks(s: dict[str, Any], able: float) -> None:
    box = s["stops"]["shellworks"]
    want = able + box.get("frac", 0)
    n = int(min(want, box.get("shell", 0), _room(s, "shellworks", "dust")))
    box["frac"] = round(want - n, 3) if n == int(want) else 0.0
    if n <= 0:
        return
    box["shell"] -= n
    _add(s, "shellworks", "dust", n)
    _count(s, "shells", n)
    total = coins(s)
    for _ in range(n):
        if total + MINT <= total_target():
            s["purses"]["chest"] += MINT
            s["books"]["minted"] += MINT
            total += MINT
            _count(s, "minted", MINT)
        elif s["store"]["glaze"] < STORE:
            s["store"]["glaze"] += 1
        else:
            _add(s, "shellworks", "dust", 1)  # ground fine, for the nests


WORK = {
    "ledges": _ledges, "listening": _listening, "candling": _candling, "exchange": _exchange,
    "kitchens": _kitchens, "pans": _pans, "kettlery": _kettlery, "steps": _steps, "spells": _spells,
    "shellworks": _shellworks,
}  # fmt: skip


def _legs(s: dict[str, Any]) -> None:
    for g in LEGS:
        k = _carries(s, g["id"])
        if not k:
            continue
        left = int(g["per_hour"] * k)
        for frm, to in g["carry"]:
            n = min(left, _box(s, g["from"], frm), max(0, BOXES.get(to, BOX) - _box(s, g["to"], to)))
            if n > 0:
                s["stops"][g["from"]][frm] -= n
                _add(s, g["to"], to, n)
                left -= n


# ── services ─────────────────────────────────────────────────────────
def _riggers(s: dict[str, Any], h: int) -> None:
    if not working(s, "riggers"):
        return
    able = hands(s, "rigging", h) * RATE["rigging"] * (0.4 + 0.6 * warm(s))
    while able > 0.01:
        worst = max(LEGS, key=lambda g: (not s["legs"][g["id"]]["cut"], s["legs"][g["id"]]["wear"]))
        g = s["legs"][worst["id"]]
        if g["cut"] or g["wear"] <= 5:
            return
        if s["store"]["rope"] <= 0:
            return
        before = g["wear"]
        fix = min(able, before - 5, 10.0)
        g["wear"] = round(before - fix, 2)
        able -= fix
        s["store"]["rope_used"] = s["store"].get("rope_used", 0.0) + fix / 10
        if s["store"]["rope_used"] >= 1:
            s["store"]["rope"] -= 1
            s["store"]["rope_used"] -= 1
        if before >= WEAR_BROKEN > g["wear"]:
            _news(s, worst["from"], f"Riggers spliced the cable from {_stop_name(worst['from'])} to"
                  f" {_stop_name(worst['to'])}; baskets glide on it again.", "mended")  # fmt: skip


def _stop_name(stop: str) -> str:
    return str(STOP[stop]["name"]) if stop in STOP else stop


def _wear(s: dict[str, Any], h: int) -> None:
    kind = sky.mood(s)
    for g in LEGS:
        w = s["legs"][g["id"]]
        before = w["wear"]
        w["wear"] = round(min(100.0, w["wear"] + 0.045 + (0.35 if kind == "gale" else 0)), 3)
        if before < WEAR_BROKEN <= w["wear"]:
            _news(s, g["from"], f"The cable from {_stop_name(g['from'])} to {_stop_name(g['to'])} frayed through."
                  " Baskets stop at its mast.", "frayed")  # fmt: skip
    if kind == "lightning" and dice(s["seed"], "strike", s["hour"]) % 3 == 0:
        g = LEGS[dice(s["seed"], "struck", s["hour"]) % len(LEGS)]
        s["legs"][g["id"]]["wear"] = min(100.0, s["legs"][g["id"]]["wear"] + 8)
        _news(s, g["from"], f"Dry lightning ran along the cable from {_stop_name(g['from'])} to"
              f" {_stop_name(g['to'])}.", "lightning")  # fmt: skip


def _skins(s: dict[str, Any], h: int) -> None:
    level, kind = sky.tide(s), sky.mood(s)
    tuners = hands(s, "tuning", h) * RATE["tuning"] if working(s, "tuners") else 0.0
    menders = hands(s, "masons", h) * RATE["masons"]
    for i, skin in enumerate(s["skins"]):
        t, cut = skin
        if level > 30:
            t -= 0.5  # fog slackens
        if 10 <= h < 16 and kind != "high_fog":
            t += 0.45  # sun tightens
        if kind == "gale":
            t += 0.3 if (i + h) % 2 else -0.3
        if tuners:
            t += max(-4.0, min(4.0, TUNE - t)) * min(1.0, tuners / 30)
        most = TUNE - 14 * cut if cut else 100.0  # a cut cable lets it sag, whatever the winches do
        skin[0] = round(max(20.0 if cut else 40.0, min(most, t)), 2)
        if cut and (tuners or menders) and s["store"]["rope"] >= 2 and (h + i) % 3 == 0:
            skin[1] -= 1
            s["store"]["rope"] -= 2
            _news(s, "vermeil", f"Tuners came running and spliced a cable of {SKINS[i][1]}.", "spliced")


def _fishers(s: dict[str, Any], h: int) -> None:
    if not working(s, "fishers"):
        return
    level = sky.tide(s)
    k = 1.6 if level > 60 else 1.0 if level > 0 else 0.6  # the higher the fog, the nearer what lives in it
    n = int(hands(s, "fishing", h) * RATE["fishing"] * k)
    s["fish"] = min(1500, s["fish"] + n)
    _count(s, "fish", n)


def _feed(s: dict[str, Any]) -> None:
    """At six the birds are fed first, the chest paying; what is left goes to the Long Table."""
    need = max(1, birds(s) // FEED)
    got = min(need, s["fish"])
    s["fish"] -= got
    s["fed"] = round(got / need, 3)
    _sell_fish(s, "chest", got)
    plates = min(s["fish"], BOXES["plates"] - _box(s, "table", "plates"))
    plates = min(plates, s["purses"]["hungry"] * 2)
    s["fish"] -= plates
    _add(s, "table", "plates", plates)
    _sell_fish(s, "hungry", plates)
    s["fish"] = 0  # what nobody took goes back to the fog
    _count(s, "fed_fish", got)


def _sell_fish(s: dict[str, Any], buyer: str, n: int) -> None:
    s["fish_carry"] += n
    pairs = s["fish_carry"] // 2
    s["fish_carry"] %= 2
    _move(s, buyer, "sales", pairs * FISH_PAIR)


def _ferries(s: dict[str, Any]) -> None:
    if not working(s, "ferries") or sky.mood(s) == "gale":
        return
    st = s["store"]
    goods = ("recipes", "glaze", "ash")
    have = sum(st[k] for k in goods)
    if have <= 0:
        return
    want_rope = max(0, ROPE - st["rope"])
    lens = s["stops"]["candling"].get("lens", 0)
    units = min(have, 40)
    spent = 0
    rope = min(want_rope, units // 2)
    spent += rope * 2
    st["rope"] += rope
    if lens < 60 and units - spent >= 5:
        s["stops"]["candling"]["lens"] = min(LENS, lens + 40)
        spent += 5
    spent = max(spent, min(units, 10))  # what is left of a load is sold for goodwill
    for k in goods:
        n = min(st[k], spent)
        st[k] -= n
        spent -= n
    _count(s, "rope_in", rope)


def _hatch(s: dict[str, Any]) -> None:
    d = day(s)
    due = sum(n for when, n in s["hatching"] if when <= d)
    s["hatching"] = [x for x in s["hatching"] if x[0] > d]
    s["grow_carry"] += due * GROWN
    n = int(s["grow_carry"])
    s["grow_carry"] -= n
    room = max(0, NESTS - birds(s))
    n = min(n, room)
    total = birds(s) or 1
    shares = [(b, s["birds"][b] / total) for b in BIRDS]
    given = 0
    for b, share in shares[1:]:
        k = int(n * share)
        s["birds"][b] += k
        given += k
    s["birds"]["phoenix"] += n - given
    _count(s, "fledged", n)


def _birds_day(s: dict[str, Any]) -> None:
    """At five: some birds fly off, more when unfed or sulking; the nests' lining wears; the Slack is measured."""
    took = sum(s["gathered"]) * (100 - QUICK) / 100
    laid = sum(s["laid"]) or 1
    over = max(0.0, took / laid - 0.6) * 4  # taking more than six in ten of what is laid
    hungry = max(0.0, 0.6 - s["fed"]) * 2
    s["sulk"] = round(min(1.0, 0.7 * s["sulk"] + 0.3 * min(1.0, over + hungry)), 3)
    leave = TURNOVER + 0.04 * s["sulk"]
    for b in BIRDS:
        s["birds"][b] = max(2, round(s["birds"][b] * (1 - leave)))
    s["lining"] = round(s["lining"] * 0.94, 2)


def _line_nests(s: dict[str, Any]) -> None:
    box = s["stops"]["ledges"]
    dust, ash = box.get("dust", 0), box.get("ash", 0)
    s["lining"] = round(min(100.0, s["lining"] + 0.035 * dust + 0.08 * ash), 2)
    box["dust"] = box["ash"] = 0
    _count(s, "lined", dust + ash)


def _lay(s: dict[str, Any]) -> None:
    s["lay_carry"] += laying(s) / 24
    n = int(s["lay_carry"])
    s["lay_carry"] -= n
    s["wild"] += n
    _count(s, "laid", n)
    most = int(laying(s) * 1.2) + 10
    if s["wild"] > most:  # eggs nobody may take go cold, or hatch where they lie
        s["wild"] = most


# ── households ───────────────────────────────────────────────────────
def _outing(s: dict[str, Any], i: int) -> None:
    home = s["homes"][i]
    need = HOMES[i][3]
    got = 0
    while home[3] and got < need:
        home[3] -= 1
        got += YARD
    table = s["stops"]["table"]
    buy = max(0, min(need - got, table.get("plates", 0), home[0] // PLATE))
    if buy:
        table["plates"] -= buy
        home[0] -= buy * PLATE
        s["purses"]["hungry"] += buy * PLATE
        got += buy
        _count(s, "served", buy)
    if got < need and home[0] < PLATE and table.get("plates", 0):  # a stranger always has a seat
        free = min(need - got, table["plates"])
        table["plates"] -= free
        got += free
        _move(s, "chest", "hungry", free * PLATE)
        _count(s, "served", free)
        _count(s, "seats", free)
    home[1] = 0 if got * 2 >= need else home[1] + 1
    if got < need:
        _count(s, "short", 1)
    d = day(s)
    steps = s["stops"]["steps"]
    if home[0] >= 2 * POTION and d - home[5] >= 4 and steps.get("potions", 0):
        steps["potions"] -= 1
        home[0] -= POTION
        s["purses"]["clever"] += POTION
        home[5] = d
        _count(s, "drunk", 1)
    if home[0] > SPILL:
        spend = (home[0] - SPILL) // 3
        home[0] -= spend
        s["purses"]["chest"] += spend
        _count(s, "spent", spend)


def _wages(s: dict[str, Any]) -> None:
    d = day(s)
    for job, homes in BY_JOB.items():
        payer = PAYER[job]
        if payer == "sales":
            continue
        if job in SERVICE_OF and not working(s, SERVICE_OF[job]):
            continue  # a service that was stopped pays nobody: the chest keeps it for the odd work
        # A short purse is shared evenly, the odd coins going round from day to day.
        paid = min(WAGE * len(homes), s["purses"][payer])
        _share(s, homes, paid, payer, d)
        _count(s, "wages", paid)
    # The fishers share what their catch fetched.
    _share(s, BY_JOB["fishing"], s["purses"]["sales"], "sales", d)


def _share(s: dict[str, Any], homes: list[int], pool: int, purse: str, d: int) -> None:
    each, rest = divmod(pool, len(homes))
    s["purses"][purse] -= pool
    for k, i in enumerate(homes):
        n = each + (1 if (k + d) % len(homes) < rest else 0)
        s["homes"][i][0] += n
        if n:
            s["homes"][i][4] = 0  # an income: not broke any more


SERVICE_OF = {"rigging": "riggers", "tuning": "tuners", "fishing": "fishers", "hatchers": "hatchers", "poise": "poise"}


def _help(s: dict[str, Any]) -> None:
    """At nine at night the purses balance: a workplace is never left without the means to buy, and what it has over
    goes to the chest."""
    for p in ("hungry", "clever", "exchange"):
        if s["purses"][p] < PURSE_FLOOR:
            _move(s, "chest", p, PURSE_FLOOR - s["purses"][p])
        elif s["purses"][p] > PURSE_CAP:
            _move(s, p, "chest", s["purses"][p] - PURSE_CAP)


def _dawn(s: dict[str, Any]) -> None:
    d = day(s)
    for i, home in enumerate(s["homes"]):
        if home[3] < 2 and dice(s["seed"], "yard", i, d) % 3 == 0:
            home[3] += 1
        if home[0] <= 0:  # days on end without a coin, until some comes in
            home[4] += 1
        if home[4] >= 2 and home[0] <= 0:  # odd work for whoever is broke: ballast to roll, cracks to staple
            home[0] += _move_out(s, 3)
    _birds_day(s)
    # Without poise-keepers rolling ballast the Nods lean a little more each day; with them, back they come.
    s["lean"] = round(max(0.0, s["lean"] - 2.0) if working(s, "poise") else min(20.0, s["lean"] + 1.0), 2)
    # A chest fuller than it needs gives a feast on Bellyful: half of what is over goes to every home alike.
    over = s["purses"]["chest"] - CHEST
    if over > 0:
        _share(s, list(range(len(HOMES))), over // 2, "chest", d)
        _count(s, "feast", over // 2)
    # Worn coins come back to the Shellworks and are ground to dust.
    worn = s["purses"]["chest"] // 250
    s["purses"]["chest"] -= worn
    s["books"]["ground"] += worn
    _add(s, "shellworks", "dust", min(worn, _room(s, "shellworks", "dust")))
    lens = s["stops"]["candling"]
    if lens.get("lens", 0) < 30:
        lens["lens"] = lens.get("lens", 0) + 1  # carvers polish the old one, slowly
    if s["store"]["rope"] <= 0:
        s["store"]["rope"] = 1  # riggers splice a rope out of old tent cloth
    _content(s)


def _move_out(s: dict[str, Any], n: int) -> int:
    n = max(0, min(n, s["purses"]["chest"]))
    s["purses"]["chest"] -= n
    return n


def tuned(s: Mapping[str, Any]) -> float:
    """The share of skins that ring their proper note."""
    return sum(1 for t, _ in s["skins"] if abs(t - TUNE) <= 6) / len(s["skins"])


def _content(s: dict[str, Any]) -> None:
    whole = sum(1 for g in LEGS if not broken(s, g["id"])) / len(LEGS)
    common = 10 * tuned(s) + 10 * whole + (5 if s["elder_until"] >= day(s) else 0) - 10 * s["sulk"] - s["lean"]
    d = day(s)
    for home in s["homes"]:
        aim = 25 + 30 * (home[1] == 0) + 10 * (home[0] >= 10) + 10 * (d - home[5] <= 6) + common
        home[2] = round(home[2] + (aim - home[2]) / 3, 1)


def _burning(s: dict[str, Any]) -> None:
    if s["birds"]["phoenix"] <= 0:
        return
    s["burnings"] += 1
    _add(s, "shellworks", "ash", min(30, _room(s, "shellworks", "ash")))
    s["store"]["ash"] = min(STORE, s["store"]["ash"] + 10)
    _news(s, "vermeil", "At dusk an old phoenix climbed until it was a spark, folded its wings and burst over the"
          " canyon in a silent bloom of gold. The drums stopped. Warm ash drifted down over the tents, and a rider"
          " caught the glowing egg in a silk net: a quick egg, the same bird.", "burning")  # fmt: skip


def _moult(s: dict[str, Any]) -> None:
    rope = min(20, s["store"]["rope"] - 1)
    s["store"]["rope"] -= max(0, rope)
    _news(s, "apron", "Moulting week began: forty dragons and a thousand people carried a new skin in.", "moult")


def _new_day(s: dict[str, Any]) -> None:
    t = s["today"]
    if s["hour"] > 0:
        s["laid"] = [*s["laid"][1:], int(t.get("laid", 0))]
        s["gathered"] = [*s["gathered"][1:], int(t.get("gathered", 0))]
        row = {"day": day(s) - 1} | {k: (round(v, 2) if isinstance(v, float) else v) for k, v in t.items()}
        row |= measures(s)
        s["days"] = [*s["days"][-399:], row]
        _news(s, "vermeil", day_line(row, sky.mood_at(s, s["hour"] - 12)), "day")
    s["today"] = {}


DAY_MOOD = {"still": "A still day.", "gale": "A day of the Gale: every cable sang.",
            "high_fog": "A day of high fog: people visited by bell.", "ash": "A day of ash-fall.",
            "lightning": "A day of dry lightning.", "baring": "The day of the Baring: everybody looked down."}  # fmt: skip


def day_line(row: Mapping[str, Any], kind: str = "still") -> str:
    """Yesterday in a line of drum-talk, from the counts and the canyon's mood at noon, without numbers."""
    laid = row.get("laid", 0) / max(1, row.get("birds", 1) * LAY)
    nests = "The nests laid well" if laid > 0.8 else "The nests laid fairly" if laid > 0.5 else "The nests laid little"
    food = (
        "and every home ate." if not row.get("hungry") else
        "and a few homes went short of plates." if row["hungry"] < len(HOMES) // 20 else
        "and many homes went short of plates."
    )  # fmt: skip
    more = []
    if row.get("feast"):
        more.append("The chest gave a feast on Bellyful.")
    if row.get("broken"):
        more.append("A cable of the eggline is down.")
    pans = row.get("plates", 0) > 1500
    middle = ", the Slow Pans ran till sunset" if pans else ", the pans were half idle"
    return " ".join([DAY_MOOD.get(kind, ""), f"{nests}{middle}, {food}", *more]).strip()


def measures(s: Mapping[str, Any]) -> dict[str, Any]:
    homes = s["homes"]
    return {
        "birds": birds(s), "lining": s["lining"], "fed": s["fed"], "sulk": s["sulk"],
        "hungry": sum(1 for h in homes if h[1] >= 1), "starving": sum(1 for h in homes if h[1] >= 2),
        "broke": sum(1 for h in homes if h[0] <= 0), "content": round(sum(h[2] for h in homes) / len(homes), 1),
        "coins": coins(s), "chest": s["purses"]["chest"], "rope": s["store"]["rope"], "tuned": round(tuned(s), 2),
        "plates_left": _box(s, "table", "plates"), "wild": s["wild"],
        "broken": sum(1 for g in LEGS if broken(s, g["id"])), "lean": s["lean"],
        "lens": s["stops"]["candling"].get("lens", 0),
        "wear": round(sum(s["legs"][g["id"]]["wear"] for g in LEGS) / len(LEGS), 1),
        "eggs_waiting": sum(v for st in s["stops"].values() for k, v in st.items() if k in ("eggs", "still",
                                                                                        "candled", "quick")),
    }  # fmt: skip


# ── the hour ─────────────────────────────────────────────────────────
def live(state: Mapping[str, Any], hours: int = 1) -> dict[str, Any]:
    """The city after so many hours by itself."""
    s = copied(state)
    for _ in range(hours):
        _hour(s)
    return s


def step(s: dict[str, Any]) -> None:
    """One hour, lived in place on a state nobody else holds."""
    _hour(s)


def _hour(s: dict[str, Any]) -> None:
    s["hour"] += 1
    h, d = s["hour"] % 24, day(s)
    if h == 0:
        _new_day(s)
    if h == 5:
        _dawn(s)
    if h == 6:
        _hatch(s)
        _feed(s)
    _lay(s)
    for stop in ("ledges", "listening", "candling", "exchange", "kitchens", "pans", "kettlery", "steps",
                 "spells", "shellworks"):  # fmt: skip
        n = hands(s, stop, h)
        if n:
            WORK[stop](s, n * RATE[stop])
    if n := hands(s, "hatchers", h):
        _hatchers(s, n * RATE["hatchers"])
    _legs(s)
    _riggers(s, h)
    _wear(s, h)
    _skins(s, h)
    _fishers(s, h)
    if h == 21:
        _line_nests(s)
        _help(s)
    if h == 12:
        _ferries(s)
    if h == 20:
        _wages(s)
    if 10 <= h < 20:
        j = (3 * ((h - 10) - 3 * d - s["seed"])) % 10
        for i in GROUPS[j]:
            _outing(s, i)
    if h == 4:  # plates over a day and a half of eating go to the kettle-drakes
        table = s["stops"]["table"]
        table["plates"] = min(table.get("plates", 0), PEOPLE * 3 // 2)
    if h == sky.DUSK and sky.burns_on(s["seed"], d):
        _burning(s)
    if h == 10 and sky.moulting(s) and not sky.moulting(s, -24):
        _moult(s)
    if h == 12 and d == elder_day(s["seed"], d // (2 * sky.YEAR)):
        s["elder_until"] = d + sky.YEAR
        _news(s, "listening", "The Listeners heard an Elder egg, big as a cart, black with stars: still. The city"
              " will share it, a spoon each.", "elder")  # fmt: skip


def elder_day(seed: int, generation: int) -> int:
    """One still egg in a generation is an Elder egg."""
    return generation * 2 * sky.YEAR + 60 + dice(seed, "elder", generation) % (2 * sky.YEAR - 120)


# ── cutting and mending ──────────────────────────────────────────────
def cut(state: Mapping[str, Any], link: str) -> dict[str, Any]:
    s = copied(state)
    if link in LEG:
        s["legs"][link]["cut"] = True
    elif link in SERVICES:
        s["services"][link] = True
    elif link in SKIN:
        i = SKIN[link]
        s["skins"][i][1] += 1
        s["skins"][i][0] = max(20.0, s["skins"][i][0] - 30)
        for k in (i - 1, i + 1):  # its neighbours take the pull
            if 0 <= k < len(SKINS):
                s["skins"][k][0] = min(100.0, s["skins"][k][0] + 10)
    else:
        raise KeyError(link)
    return s


def mend(state: Mapping[str, Any], link: str) -> dict[str, Any]:
    s = copied(state)
    if link in LEG:
        s["legs"][link]["cut"] = False
        s["legs"][link]["wear"] = min(s["legs"][link]["wear"], 40.0)
    elif link in SERVICES:
        s["services"][link] = False
    elif link in SKIN:
        s["skins"][SKIN[link]][1] = 0
    else:
        raise KeyError(link)
    return s


def is_cut(s: Mapping[str, Any], link: str) -> bool:
    if link in LEG:
        return bool(s["legs"][link]["cut"])
    if link in SERVICES:
        return bool(s["services"][link])
    return bool(s["skins"][SKIN[link]][1])


# ── in words ─────────────────────────────────────────────────────────
def _level(n: float, words: tuple[str, ...], cuts: tuple[float, ...]) -> str:
    return next((w for w, c in zip(words, cuts, strict=False) if n < c), words[-1])


def slack_words(s: Mapping[str, Any]) -> str:
    """What an old person feels with a thumb on a cable."""
    if s["sulk"] > 0.4:
        return "The cables are slack: the birds are sulking, the roosts are cooling."
    if s["sulk"] > 0.12 or s["fed"] < 0.7:
        return "The cables give a little more than they should."
    return "The cables are taut. The birds are laying."


def stop_words(s: Mapping[str, Any], stop: str) -> str:
    box = s["stops"][stop]
    h = s["hour"] % 24
    job = STOP[stop]["job"]
    on = hands(s, job, h) > 0
    into = [g for g in LEGS if g["to"] == stop]
    outof = [g for g in LEGS if g["from"] == stop]
    parts = [f"{STOP[stop]['name']} is {'at work' if on else 'between shifts'}."]
    if any(broken(s, g["id"]) for g in into):
        parts.append("Nothing comes in: its cable is down.")
    if any(broken(s, g["id"]) for g in outof):
        parts.append("Nothing goes out: the cable onward is down, and the baskets pile up.")
    if stop == "ledges":
        parts.append(_level(s["wild"], ("The nests are nearly bare.", "A few eggs lie in the nests.",
                                        "The nests are full of eggs."), (20, 120)))  # fmt: skip
        parts.append(slack_words(s))
    elif stop == "listening" and box.get("quick", 0) >= BOXES["quick"]:
        parts.append("Quick eggs wait for the hatchers, so the Listeners have stopped.")
    elif stop == "candling" and box.get("lens", 0) < 20:
        parts.append("The lens is scratched and dim.")
    elif stop == "table":
        parts.append(_level(box.get("plates", 0), ("The table is bare.", "Plates are running short.",
                                                   "Plates crowd the table."), (40, 600)))  # fmt: skip
    elif stop == "shellworks":
        parts.append("New coin rings on the cutting benches." if s["today"].get("minted") else
                     "The benches grind shell into glaze and dust.")  # fmt: skip
    return " ".join(parts)


def chain(s: Mapping[str, Any]) -> dict[str, Any]:
    """The way of the egg, as the page draws it: each stop, each cable, and what is on its way."""
    h = s["hour"] % 24
    return {
        "stops": {
            st["id"]: {
                "on": hands(s, st["job"], h) > 0,
                "has": {k: (round(v) if isinstance(v, float) else v) for k, v in s["stops"][st["id"]].items()
                        if k not in ("frac", "lens_carry")},
                "words": stop_words(s, st["id"]),
            }
            for st in STOPS
        },
        "legs": {
            g["id"]: {"from": g["from"], "to": g["to"], "wear": round(s["legs"][g["id"]]["wear"]),
                      "cut": s["legs"][g["id"]]["cut"], "carries": round(_carries(s, g["id"]), 2)}
            for g in LEGS
        },
        "services": {k: {"name": v["name"], "cut": s["services"][k]} for k, v in SERVICES.items()},
    }  # fmt: skip


def feels(s: Mapping[str, Any]) -> list[str]:
    """What the city feels now: one sentence for each thing that is wrong."""
    out = []
    for g in LEGS:
        if broken(s, g["id"]):
            how = "was cut" if s["legs"][g["id"]]["cut"] else "has frayed through"
            out.append(f"The cable from {_stop_name(g['from'])} to {_stop_name(g['to'])} {how}.")
    for k, v in SERVICES.items():
        if s["services"][k]:
            out.append(f"{v['name']} have stopped work.")
    flat = [SKINS[i][1] for i, (t, c) in enumerate(s["skins"]) if c or abs(t - TUNE) > 12]
    if flat:
        out.append(f"{', '.join(flat[:3])}{' and others' if len(flat) > 3 else ''} ring flat.")
    m = measures(s)
    if m["hungry"] > len(HOMES) // 20:
        out.append("Many homes went short of plates today.")
    if s["sulk"] > 0.12 or s["fed"] < 0.7:
        out.append(slack_words(s))
    if s["lean"] >= 3:
        out.append("The Nods lean: families in the Hesitation sleep on the uphill side.")
    return out
