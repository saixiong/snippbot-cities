"""The trade of High Skerry: what its 750 named buildings make, sell, earn and need.

Every building is a household with a purse, and most have a trade (``data/skerry_trades.json``). Food,
scrap, parts, water and lamp oil lie in the city's stores. Silver only changes hands: what is in the
city is what it began with, plus what came up from Snippville, less what went down (:func:`silver`,
:func:`books_right`). One hour at a time, from :func:`hour`. No model is asked for anything here.
Standard library and this package only.
"""

from __future__ import annotations

import hashlib
import re
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from typing import Any

from . import load_data


@dataclass(frozen=True)
class House:
    """One building as the drawing has it, with what its trade does."""

    n: int
    id: str
    name: str
    kind: str
    part: str
    where: str
    x: int
    z: int
    role: str
    goods: str  # what it makes or offers, in words
    opens: int
    shuts: int  # may be past midnight, such as 28
    floors: int  # as many as its drawing has rows of windows


ROLES: dict[str, dict[str, str]] = {
    role: dict(entry.split("=") for entry in line.split("|"))  # type: ignore[misc]
    for role, line in load_data("skerry_trades")["roles"].items()
}
_ROLE_OF = {kind: role for role, kinds in ROLES.items() for kind in kinds}
_HOURS = {
    "meal": (7, 20), "fun": (11, 22), "care": (8, 20), "home": (0, 24), "noble": (0, 24),
    "guard": (0, 24), "aid": (0, 24), "bed": (0, 24),
}  # fmt: skip
_LATE = re.compile(r"\b(?:night|midnight|late|supper|tavern|wine)\b", re.I)


def _houses() -> tuple[House, ...]:
    out = []
    for n, (key, name, kind, part, where, x, z, floors) in enumerate(load_data("skerry_houses")):
        role = _ROLE_OF[kind]
        opens, shuts = _HOURS.get(role, (8, 18))
        if role == "meal" and _LATE.search(f"{name} {kind}"):
            opens, shuts = 16, 26
        out.append(
            House(
                n, key, name, kind, part, where, x, z, role, ROLES[role][kind], opens, shuts, floors
            )
        )
    return tuple(out)


HOUSES: tuple[House, ...] = _houses()
HOUSE: dict[str, House] = {h.id: h for h in HOUSES}
SELLS = ("meal", "ware", "care", "fun", "fix")  # to whoever comes in
MAKES = ("grow", "mill", "make", "catch", "pump")  # for the city's stores
SERVES = ("guard", "call", "learn", "office", "aid")  # paid by the city's chest
TRADES = (*SELLS, *MAKES, "store", "bed")  # these open and shut with how they do
PRICE = {"meal": 2, "ware": 5, "care": 2, "fun": 1, "fix": 3}
FLOUR = 120  # crates ground and waiting, at most
COST = {"food": 2, "scrap": 1, "parts": 3}  # what the stores pay; they ask one more
SHELF = {"meal": 24, "ware": 8, "care": 24, "fun": 24, "fix": 6}
FACILITIES = {
    "terrace": "a new garden terrace", "tank": "a deeper rain tank", "stores": "a bigger storehouse",
    "lift": "a stronger lift rope",
}  # fmt: skip
MOST_LEVEL = 4
LOAN, WAGE, STIPEND = 14, 4, 4
TAX, LEAN_TAX = 5, 4  # one in so many bits taken goes to the city's chest, more when it is low
LEAN = 300
PURSE = 26  # what a household keeps by; the rest it spends
PLENTY = 9  # silver for each person: beyond that, it goes down for silk and sugar
BROKE_DAYS = 4  # and then the shutters come down
WORK_COST, WORK_PARTS = 260, 20
NEW_BITS = 6  # what each newcomer brings
FEEDS = 10  # households one house of rest or shelter can feed in a day
HISTORY = 400  # days kept
# What bad weather does in an hour, when the force field isn't up
STRIKE, GALE, GUSTS = (
    45,
    8,
    10,
)  # wear where lightning hits, wear from the wind, and how many get it
SOAKED, WARMTH = 4, 2  # crates of food a storm spoils, and lamp oil the cold takes
LOST_DAY = 3  # hours of it, and the terraces bring in only half


def _pick(seed: int, *what: Any) -> int:
    """The same number for the same city, day and question."""
    key = " ".join(map(str, (seed, *what))).encode()
    return int.from_bytes(hashlib.blake2b(key, digest_size=4).digest(), "big")


def _near() -> dict[str, list[tuple[int, ...]]]:
    """For each trade that sells, every building's sellers from the nearest on."""
    out: dict[str, list[tuple[int, ...]]] = {}
    for role in SELLS:
        those = [h for h in HOUSES if h.role == role]
        out[role] = [
            tuple(
                o.n for o in sorted(those, key=lambda o: (o.x - h.x) ** 2 + (o.z - h.z) ** 2)[:24]
            )
            for h in HOUSES
        ]
    return out


NEAR = _near()
LANDLORD = [
    min((o for o in HOUSES if o.role == "noble"), key=lambda o: _pick(3, "rent", o.n, h.n)).n
    for h in HOUSES
]


# ── the state ────────────────────────────────────────────────────────
# A row for each building, in the order of HOUSES:
#   p people, t silver, g goods ready, w wear (0 to 100), c content (0 to 100), on open for trade,
#   low days without silver, job where a home works (-1 the garden terraces), wash and fun days since
#   the last, ate today, sold and made in all, d today and y yesterday: [made, sold, took, paid], and
#   k how many keepers there were before, once there was a new one.


def fresh(seed: int) -> dict[str, Any]:
    rows: list[dict[str, Any]] = []
    for h in HOUSES:
        dice = _pick(seed, "start", h.n)
        # One trade in four stands shut and waits for a keeper.
        on = not (h.role in SELLS and dice % 4 == 0)
        people = (2 + dice % 3) if h.role in ("home", "noble", "bed") else 1 + dice % 3
        rows.append(
            {
                "p": people if on else 0, "t": (40 if h.role == "noble" else 12) if on else 0,
                "g": SHELF.get(h.role, 0) // 2 if on else 0, "w": dice % 40, "c": 55, "on": on,
                "low": 0, "job": -1, "wash": dice % 3, "fun": dice % 4, "ate": True, "sold": 0,
                "made": 0, "d": [0, 0, 0, 0], "y": [0, 0, 0, 0],
            }
        )  # fmt: skip
    t: dict[str, Any] = {
        "rows": rows, "food": 260, "scrap": 90, "parts": 80, "tank": 700, "oil": 60, "chest": 500,
        "flour": 40, "market": 400, "freight": 120, "up": 0, "down": 0, "levels": dict.fromkeys(FACILITIES, 0),
        "building": None, "unmet": dict.fromkeys(SELLS, 0), "missed": dict.fromkeys(SELLS, 0),
        "tally": _tally(), "days": [], "began": 0,
        "names": 2,  # how its people are named: ``skerry_folk.version``. Older cities have none, and keep theirs
    }  # fmt: skip
    _jobs(t, seed, 0)
    t["began"] = silver(t)
    return t


def _tally() -> dict[str, int]:
    """What is counted from one dawn to the next."""
    return dict.fromkeys(
        ("meals", "wares", "baths", "shows", "repairs", "grown", "ground", "crafted", "sent", "fed", "hungry",
         "lost", "came", "left", "opened", "shut", "rounds", "bells", "lessons", "stamps",
         "rough", "held", "harm"), 0,
    )  # fmt: skip


def upgrade(t: dict[str, Any]) -> None:
    """Trade that was saved before the city had weather, or knew its people one by one. Nothing of
    the weather was counted then. A new keeper was, as "k", and is a newcomer now."""
    for row in t["rows"]:
        if row.pop("k", 0) and "who" not in row:
            row["who"] = _born(t, row["p"])
    for row in (t["tally"], *t["days"]):
        for key in ("rough", "held", "harm"):
            row.setdefault(key, 0)


# ── who is who ───────────────────────────────────────────────────────
#
# A row's "p" says how many live in a building. Who they are is only written down ("who") where
# somebody has moved: everybody else is the household the building began with.


def folk(t: Mapping[str, Any], n: int) -> list[str]:
    """One key for each of a building's people, the same wherever they move."""
    row = t["rows"][n]
    who: list[str] = list(row.get("who", ()))[: row["p"]]
    return who + [f"{n}.{i}" for i in range(len(who), row["p"])]


def _leave(t: dict[str, Any], n: int, many: int, them: Iterable[str] = ()) -> list[str]:
    """``them``, or the last to come: whoever keeps the house stays longest."""
    row, who = t["rows"][n], folk(t, n)
    gone = list(them) or who[len(who) - many :]
    row["who"] = [k for k in who if k not in gone]
    row["p"] = len(row["who"])
    return gone


def _join(t: dict[str, Any], n: int, new: list[str]) -> None:
    row = t["rows"][n]
    row["who"] = folk(t, n) + new
    row["p"] += len(new)


def _born(t: dict[str, Any], many: int) -> list[str]:
    """People the city hasn't seen before."""
    was = t.get("new", 0)
    t["new"] = was + many
    return [f"new.{was + i}" for i in range(many)]


def silver(t: Mapping[str, Any]) -> int:
    """Every bit the buildings, the stores, the lift and the city hold."""
    return int(sum(r["t"] for r in t["rows"]) + t["chest"] + t["market"] + t["freight"])


def books_right(t: Mapping[str, Any], purses: int = 0) -> bool:
    """``purses``: what the citizens and visitors with a name carry."""
    return silver(t) + purses == t["began"] + t["up"] - t["down"]


def is_open(h: House, now: int) -> bool:
    return h.opens <= now < h.shuts or h.opens <= now + 24 < h.shuts


def room(t: Mapping[str, Any], what: str) -> int:
    """How much of one thing the stores can hold. Each store that is open adds to it."""
    if what == "tank":
        return 1200 + 300 * int(t["levels"]["tank"])
    stores = sum(1 for h in _BY["store"] if t["rows"][h.n]["on"] and t["rows"][h.n]["w"] < 90)
    return (
        {"food": 180, "scrap": 60, "parts": 60, "oil": 40}[what]
        + stores * (12 if what == "food" else 5)
        + 60 * int(t["levels"]["stores"])
    )


_BY: dict[str, tuple[House, ...]] = {
    role: tuple(h for h in HOUSES if h.role == role) for role in ROLES
}


# ── silver, always from one to another ───────────────────────────────


def _took(row: dict[str, Any], n: int, sold: int = 1) -> None:
    row["t"] += n
    row["d"][2] += n
    row["d"][1] += sold
    row["sold"] += sold


def _spend(row: dict[str, Any], n: int) -> None:
    row["t"] -= n
    row["d"][3] += n


def _taxed(t: dict[str, Any], row: dict[str, Any], n: int, sold: int = 1) -> None:
    """Takings, less the city's part. Parts of a bit are settled by how much was sold in all."""
    part = LEAN_TAX if t["chest"] < LEAN else TAX
    due = (row["d"][2] + n) // part - row["d"][2] // part
    _took(row, n, sold)
    # The clerks of the city's offices see to it. With none at work, half is never asked for.
    if due and (t["tally"]["stamps"] or row["d"][2] % 2):
        row["t"] -= due
        t["chest"] += due


def _deliver(t: dict[str, Any], row: dict[str, Any], what: str, n: int) -> int:
    """A maker brings goods to the stores and is paid. Gives back how many were taken."""
    n = min(n, room(t, what) - t[what], t["market"] // COST[what])
    if n <= 0:
        return 0
    t[what] += n
    t["market"] -= n * COST[what]
    _took(row, n * COST[what], n)
    return n


def _fetch(t: dict[str, Any], row: dict[str, Any], what: str, n: int) -> int:
    """A house buys from the stores."""
    n = min(n, t[what], row["t"] // (COST[what] + 1))
    if n <= 0:
        return 0
    t[what] -= n
    t["market"] += n * (COST[what] + 1)
    _spend(row, n * (COST[what] + 1))
    return n


def pay_out(t: dict[str, Any], row: dict[str, Any], n: int) -> int:
    n = max(0, min(n, t["chest"]))
    t["chest"] -= n
    row["t"] += n
    row["d"][2] += n
    return n


# ── one building's work ──────────────────────────────────────────────


def _hands(t: Mapping[str, Any]) -> dict[int, int]:
    """How many homes work in each building."""
    out: dict[int, int] = {}
    for h in _BY["home"]:
        job = t["rows"][h.n]["job"]
        if job >= 0:
            out[job] = out.get(job, 0) + 1
    return out


def _skill(t: Mapping[str, Any]) -> int:
    """What the schools and libraries add: one more in so many, from none to a quarter."""
    return min(4, int(t["days"][-1]["lessons"]) // 40) if t["days"] else 2


def _make(t: dict[str, Any], h: House, hands: int, city: Mapping[str, Any]) -> None:
    """Half a day's work."""
    row, tally = t["rows"][h.n], t["tally"]
    if row["w"] >= 90:  # too broken to work in, until somebody mends it
        return
    able = (3 + 3 * hands) * (16 + _skill(t)) // 16
    made = 0
    if h.role == "meal":
        want = min(able * 2, SHELF["meal"] + 8 * hands - row["g"]) // 4
        if want > 0 and t["tank"] >= want:
            got = _fetch(t, row, "food", want)
            t["tank"] -= got
            fine = min(got, t["flour"])  # with flour a crate makes five plates, not four
            t["flour"] -= fine
            made = got * 4 + fine
            row["g"] += made
    elif h.role in ("ware", "fix"):
        want = min(able, SHELF[h.role] - row["g"]) // 2
        got = _fetch(t, row, "parts", want)
        made = got * 2
        row["g"] += made
    elif h.role == "care":
        want = min(able * 3, SHELF["care"] - row["g"], t["tank"])
        # The pipes are warmed with lamp oil. Without it only half the pools are.
        if t["oil"] < 1:
            want //= 2
        elif want > 3:
            t["oil"] -= 1
        made = max(0, want)
        t["tank"] -= made
        row["g"] += made
    elif h.role == "fun":
        made = SHELF["fun"] - row["g"]
        row["g"] += made
    elif h.role == "grow":
        made = min(able * 2, max(0, t["tank"] - 100))  # the kitchens come first
        made = _deliver(t, row, "food", made)
        t["tank"] -= made
        tally["grown"] += made
    elif h.role == "mill":  # the stores pay to have the kitchens' crates ground
        made = max(0, min(able * 5, 24, t["food"], FLOUR - t["flour"]))
        fee = min(made // 2, t["market"])
        t["flour"] += made
        t["market"] -= fee
        _took(row, fee, made)
        tally["ground"] += made
    elif h.role == "make":
        # The scrap is on account: a maker is paid what the part is worth over it.
        made = min(able, 5, t["scrap"], room(t, "parts") - t["parts"], t["market"] // 2)
        if made > 0:
            t["scrap"] -= made
            t["parts"] += made
            t["market"] -= made * (COST["parts"] - COST["scrap"])
            _took(row, made * (COST["parts"] - COST["scrap"]), made)
        made = max(0, made)
        tally["crafted"] += made
    elif h.role == "catch":
        made = _deliver(t, row, "scrap", 5 + _pick(city["seed"], city["hour"], h.n) % 3)
    elif h.role == "pump":
        made = max(0, min(24, room(t, "tank") - t["tank"]))
        t["tank"] += made
    elif h.role == "store":
        # Keeping the stores is paid out of what they earn over what they paid.
        pay = min(3, max(0, t["market"] - 300))
        t["market"] -= pay
        _took(row, pay, 0)
        # What lies there is counted, not added up: the same crates are kept all day.
        kept = t["food"] // max(1, len(_BY["store"]))
        row["d"][0] = row["d"][1] = kept
        row["sold"] += kept
        row["made"] += kept
        return
    elif h.role in SERVES:
        made = 2 + hands
        key = {"guard": "rounds", "call": "bells", "learn": "lessons", "office": "stamps"}.get(
            h.role
        )
        if key:
            tally[key] += made
        else:  # shelter and rest: a bed or a bowl for whoever has nothing
            made = 0
    if h.role not in SELLS and h.role not in ("grow", "mill", "make", "catch"):
        row["d"][1] += made
        row["sold"] += made
    row["d"][0] += made
    row["made"] += made


# ── going out to buy ─────────────────────────────────────────────────


def shop(t: dict[str, Any], who: int, role: str, now: int, seed: int, *, wide: int = 12) -> int:
    """The number of a building near ``who`` that is open and has some, or -1. Nothing is sold yet."""
    near = [n for n in NEAR[role][who][:wide] if n != who]
    dice = _pick(seed, "shop", who, role, now)
    turn = dice % 3
    if dice % 14 == 0:  # now and then somebody goes right across the city for something
        far = _BY[role]
        near, turn = [far[(dice // 14 + i) % len(far)].n for i in range(4)] + near, 0
    # Mostly the nearest, not always the same.
    for n in near[turn:] + near[:turn]:
        row = t["rows"][n]
        if (
            n != who
            and row["on"]
            and row["g"] > 0
            and row["w"] < 90
            and is_open(HOUSES[n], now % 24)
        ):
            return n
    return -1


def sell(t: dict[str, Any], seller: int, role: str) -> None:
    """One of what a building sells goes over its counter. Whoever bought it has paid already."""
    row = t["rows"][seller]
    row["g"] -= 1
    _taxed(t, row, PRICE[role])
    t["tally"][
        {"meal": "meals", "ware": "wares", "care": "baths", "fun": "shows", "fix": "repairs"}[role]
    ] += 1


def _buy(t: dict[str, Any], who: int, role: str, now: int, seed: int, wide: int) -> int:
    row = t["rows"][who]
    if row["t"] < PRICE[role]:
        return -1
    n = shop(t, who, role, now, seed, wide=wide)
    if n < 0:
        t["unmet"][role] += 1
        return -1
    _spend(row, PRICE[role])
    sell(t, n, role)
    return n


def _outing(t: dict[str, Any], h: House, now: int, city: Mapping[str, Any]) -> None:
    """A household's hour in the streets."""
    row, seed = t["rows"][h.n], city["seed"]
    # Bells, posters and the post say who has what; the train brings far shops near.
    wide = 8 + (4 if city["train"] else 0) + min(12, t["tally"]["bells"] // 6)
    if city.get("rough"):  # only as far as the next open door, for something to eat
        wide = 6
    ate = True
    for _ in range(1 + (row["p"] >= 4)):
        ate = _buy(t, h.n, "meal", now, seed, wide) >= 0 and ate
    if not ate:
        ate = _fed(t)
    t["tally"]["hungry"] += not ate
    row["ate"] = ate
    if city.get("rough"):
        return
    if row["wash"] >= 2 and _buy(t, h.n, "care", now, seed, wide) >= 0:
        row["wash"] = 0
    if row["w"] >= 45 and _buy(t, h.n, "fix", now, seed, 24) >= 0:
        row["w"] = 0
    if row["fun"] >= 2 and row["t"] >= 5 and _buy(t, h.n, "fun", now, seed, wide) >= 0:
        row["fun"] = 0
    if row["t"] >= 9 and _pick(seed, now, h.n, "treat") % 3 == 0:
        _treat(t, h.n, now, seed)
    for _ in range(4):  # nobody up here sits on silver
        if row["t"] <= PURSE or not _treat(t, h.n, now, seed):
            break
    if row["t"] > PURSE * 2:  # what is still left is given to the city, a part of it each day
        n = (row["t"] - PURSE) // 4
        _spend(row, n)
        t["chest"] += n


def _treat(t: dict[str, Any], who: int, now: int, seed: int) -> bool:
    row = t["rows"][who]
    if _buy(t, who, "ware", now, seed, 24) < 0:
        return False
    row["c"] = min(100, row["c"] + 4)
    return True


def _fed(t: dict[str, Any]) -> bool:
    """Whoever can't buy a meal is given one, at the city's cost, while there is a table free."""
    if t["food"] < 1 or t["chest"] < 1:
        return False
    turn = t["tally"]["fed"] % len(_BY["aid"])
    for h in _BY["aid"][turn:] + _BY["aid"][:turn]:
        row = t["rows"][h.n]
        if row["d"][1] < FEEDS and row["w"] < 90:
            t["food"] -= 1
            t["chest"] -= 1
            t["market"] += 1
            row["d"][0] += 1
            row["made"] += 1
            row["d"][1] += 1
            row["sold"] += 1
            t["tally"]["fed"] += 1
            return True
    return False


# ── the day ──────────────────────────────────────────────────────────


def _jobs(t: dict[str, Any], seed: int, day: int) -> None:
    """A home without work finds some. Where nobody hires, there is always the garden terrace."""
    hands = _hands(t)
    most = {"meal": 1, "care": 2, "grow": 3, "fix": 1}
    free = [
        h.n for role, n in most.items() for h in _BY[role]
        if t["rows"][h.n]["on"] and t["rows"][h.n]["t"] >= 10 for _ in range(n - hands.get(h.n, 0))
    ]  # fmt: skip
    free.sort(key=lambda n: _pick(seed, "job", n, day))
    # Somebody has to stay in the gardens: the city eats before it is waited on.
    keep = len(_BY["home"]) * 2 // 5
    idle = [h for h in _BY["home"] if t["rows"][h.n]["job"] < 0]
    for h in idle[: max(0, len(idle) - keep)]:
        if not free:
            break
        t["rows"][h.n]["job"] = free.pop()


def _wages(t: dict[str, Any], city: Mapping[str, Any]) -> None:
    """In the evening whoever worked is paid, by whom they worked for."""
    for h in _BY["home"]:
        row = t["rows"][h.n]
        job = row["job"]
        if job < 0 or not row["p"]:
            continue
        boss = t["rows"][job]
        if not boss["on"] or boss["t"] < WAGE:
            row["job"] = -1
            continue
        pay = max(WAGE, (boss["t"] - PURSE) // 6)  # a good day is a good day for all of them
        _spend(boss, pay)
        row["t"] += pay
        row["d"][2] += pay
        row["d"][1] += 1
        row["sold"] += 1
    owed = [h for role in SERVES for h in _BY[role]] + list(_BY["pump"])
    for h in sorted(owed, key=lambda h: _pick(city["seed"], "pay", city["hour"], h.n)):
        if t["rows"][h.n]["t"] < 40:
            pay_out(t, t["rows"][h.n], STIPEND)
    for h in HOUSES:  # rent, for the great houses
        row = t["rows"][h.n]
        if h.role in TRADES and row["on"] and row["t"] >= 14:
            _spend(row, 1)
            _took(t["rows"][LANDLORD[h.n]], 1)


def _terraces(t: dict[str, Any], city: Mapping[str, Any]) -> None:
    """The homes that work the garden terraces bring what grew."""
    each = 3 + t["levels"]["terrace"] // 2 + (_skill(t) >= 3)
    if t["tally"]["rough"] >= LOST_DAY:
        each = (each + 1) // 2
    homes = _BY["home"]
    first = city["hour"] // 24 * 31 % len(homes)  # so nobody is always the last one there
    for h in homes[first:] + homes[:first]:
        row = t["rows"][h.n]
        if row["job"] >= 0 or not row["p"]:
            continue
        got = _deliver(t, row, "food", min(each, max(0, t["tank"] - 100)))
        t["tank"] -= got
        t["tally"]["grown"] += got
        row["d"][0] += got
        row["made"] += got
        if not got:  # the stores are full, or the ground is dry: they mend walls and paths instead
            pay_out(t, row, 2)
            row["d"][1] += 1
            row["sold"] += 1


def _lift(t: dict[str, Any], city: Mapping[str, Any]) -> None:
    """An hour of the goods lift: wares go down for silver, oil comes up, and food when it is short."""
    most = (7 + 2 * t["levels"]["lift"]) if city["lift"] and not city.get("rough") else 2
    those = _BY["ware"]
    start = _pick(city["seed"], "lift", city["hour"]) % len(those)
    for i in range(len(those)):
        if most < 1:
            break
        row = t["rows"][those[(start + i) % len(those)].n]
        if row["on"] and row["g"] >= 4:
            row["g"] -= 1
            t["freight"] += 4  # paid below, and then the maker is
            t["freight"] -= 3
            _taxed(t, row, 3)
            t["up"] += 4
            t["tally"]["sent"] += 1
            most -= 1
    while t["oil"] < room(t, "oil") // 2 and t["freight"] >= 20:
        t["oil"] += 5
        t["freight"] -= 10
        t["down"] += 10
    if t["food"] < 60 and t["freight"] >= 40:
        t["food"] += 10
        t["freight"] -= 30
        t["down"] += 30
    if t["tank"] < 60 and t["freight"] >= 10:  # river water, in barrels
        t["tank"] += 60
        t["freight"] -= 10
        t["down"] += 10
    if t["freight"] > 160:
        t["chest"] += t["freight"] - 160
        t["freight"] = 160


def _dawn(t: dict[str, Any], city: Mapping[str, Any]) -> list[tuple[str, str]]:
    """A day is counted, and the city takes stock. Gives back what is worth telling."""
    seed, day = city["seed"], city["hour"] // 24 + 1
    news: list[tuple[str, str]] = []
    rows, tally = t["rows"], t["tally"]
    # Things break. The watch sees most of it in time.
    risk = max(4, 22 - tally["rounds"] // 8)
    for h in HOUSES:
        row = rows[h.n]
        row["w"] = min(100, row["w"] + 1)
        if _pick(seed, "crack", day, h.n) % 1000 < risk:
            row["w"] = min(100, row["w"] + 50)
            tally["lost"] += 1
        if not row["p"]:
            continue
        if row["w"] >= 90 and day % 2:  # the worst of it they patch up themselves
            row["w"] = 80
        aim = (
            20 + 35 * row["ate"] + 15 * (row["wash"] <= 4) + 12 * (row["fun"] <= 4)
            + 10 * (row["w"] < 50) + 8 * (row["t"] >= 8) - min(20, 3 * tally["rough"])
        )  # fmt: skip
        row["c"] += round((aim - row["c"]) / 3)
        row["wash"] += 1
        row["fun"] += 1
    news += _doors(t, seed, day)
    news += _people(t, seed, day)
    news += _works(t)
    _jobs(t, seed, day)
    t["days"] = [*t["days"], _count(t, day)][-HISTORY:]
    t["missed"], t["unmet"] = t["unmet"], dict.fromkeys(SELLS, 0)
    t["tally"] = _tally()
    for row in rows:
        row["d"], row["y"] = [0, 0, 0, 0], row["d"]
    return news


def _doors(t: dict[str, Any], seed: int, day: int) -> list[tuple[str, str]]:
    """Trades that can't go on shut, and empty ones find a keeper."""
    news = []
    for h in HOUSES:
        row = t["rows"][h.n]
        if h.role not in SELLS or not row["on"]:
            continue
        row["low"] = row["low"] + 1 if row["t"] < 3 and row["g"] < 2 else 0
        if row["low"] >= BROKE_DAYS:
            row["on"], row["low"] = False, 0
            beds = _bed(t, row["p"])
            gone = row["was"] = _leave(t, h.n, row["p"])
            if beds >= 0:
                _join(t, beds, gone)
            else:
                t["tally"]["left"] += len(gone)
            t["chest"] += row["t"]
            row["t"] = 0
            t["tally"]["shut"] += 1
            news.append((h.id, f"{h.name} put its shutters up. It is waiting for a new keeper."))
    shut = [h for h in HOUSES if h.role in SELLS and not t["rows"][h.n]["on"]]
    # What people looked for in vain comes first.
    shut.sort(key=lambda h: (-t["unmet"][h.role], _pick(seed, "open", day, h.n)))
    for h in shut[: 5 if t["chest"] >= LEAN else 1]:
        if t["chest"] < LOAN * 2:
            break
        row = t["rows"][h.n]
        # Two lodgers, but not whoever failed with this very shop, nor who keeps the lodging.
        for b in _BY["bed"]:
            free = [k for k in folk(t, b.n)[1:] if k not in row.get("was", ())][-2:]
            if len(free) == 2:
                break
        else:
            continue
        _leave(t, b.n, 2, free)
        _join(t, h.n, free)
        row["was"] = []
        row.update(on=True, w=0, c=65, low=0, g=0, ate=True)
        t["chest"] -= LOAN
        row["t"] += LOAN
        t["tally"]["opened"] += 1
        news.append((h.id, f"{h.name} opened its doors again, with a new keeper."))
    return news


def _bed(t: Mapping[str, Any], people: int) -> int:
    for h in _BY["bed"]:
        row = t["rows"][h.n]
        if row["on"] and row["w"] < 90 and row["p"] + people <= 12:
            return h.n
    return -1


def _people(t: dict[str, Any], seed: int, day: int) -> list[tuple[str, str]]:
    """People come up where life is good and there is a bed, and leave where it isn't."""
    mood, came = content(t), 0
    for i in range(0 if mood < 60 else 1 + (mood - 60) // 6):
        n = 1 + _pick(seed, "came", day, i) % 3
        bed = _bed(t, n)
        if bed < 0:
            break
        _join(t, bed, _born(t, n))
        t["rows"][bed]["t"] += n * NEW_BITS
        t["up"] += n * NEW_BITS
        came += n
    t["tally"]["came"] += came
    # From the lodgings to a home with a room free, once there is no shop to take over.
    homes = [h for h in _BY["home"] if t["rows"][h.n]["p"] < 5 and t["rows"][h.n]["c"] >= 60]
    homes.sort(key=lambda h: _pick(seed, "move", day, h.n))
    for b in _BY["bed"]:
        if t["rows"][b.n]["p"] > 6 and homes:
            _join(t, homes.pop().n, _leave(t, b.n, 1))
    for h in HOUSES:
        row = t["rows"][h.n]
        if row["p"] > 1 and row["c"] < 25 and _pick(seed, "left", day, h.n) % 5 == 0:
            _leave(t, h.n, 1)
            t["tally"]["left"] += 1
    return [("", f"{came} people came up with the lift to live here.")] if came >= 4 else []


def _works(t: dict[str, Any]) -> list[tuple[str, str]]:
    """What the chest can spare goes into the city, and the silver to those who build."""
    if t["building"]:
        what = t["building"]
        t["building"] = None
        t["levels"][what] += 1
        return [("", f"The city finished {FACILITIES[what]}.")]
    what = min(FACILITIES, key=lambda k: t["levels"][k])
    if t["levels"][what] >= MOST_LEVEL or t["chest"] < WORK_COST * 2 or t["parts"] < WORK_PARTS:
        if t["chest"] > 2400:  # more than it can use: a feast day, and everybody gets a little
            n = _share(t, t["chest"] - 1200)
            return [("", f"The city gave a feast day, and 2 snippbits each to {n} houses.")]
        return []
    t["parts"] -= WORK_PARTS
    t["market"] += WORK_PARTS * COST["parts"]
    t["chest"] -= WORK_PARTS * COST["parts"]
    _share(t, WORK_COST - WORK_PARTS * COST["parts"])
    t["building"] = what
    return []


def _share(t: dict[str, Any], n: int) -> int:
    """Silver from the chest to whoever lives here, the poorest first, two bits each. Gives
    back how many got them."""
    got = 0
    for h in sorted(HOUSES, key=lambda h: t["rows"][h.n]["t"]):
        if not t["rows"][h.n]["p"]:
            continue
        if n < 2:
            break
        n -= pay_out(t, t["rows"][h.n], 2)
        got += 1
    return got


def _help(t: dict[str, Any]) -> None:
    """The stores never stand still for want of silver, nor the chest: each helps the other out."""
    if t["freight"] < 100 and t["chest"] > 200:
        n = min(100 - t["freight"], t["chest"] - 200)
        t["freight"] += n
        t["chest"] -= n
    if t["market"] < 300 and t["chest"] > 100:
        n = min(300 - t["market"], t["chest"] - 100)
        t["market"] += n
        t["chest"] -= n
    if spare := silver(t) - PLENTY * sum(r["p"] for r in t["rows"]):
        n = max(0, min(spare // 10, t["chest"] - 2 * LEAN))
        t["chest"] -= n
        t["down"] += n
    if t["market"] > 700:
        t["chest"] += t["market"] - 700
        t["market"] = 700


def hour(t: dict[str, Any], city: Mapping[str, Any]) -> list[tuple[str, str]]:
    """One hour. ``city``: seed, hour (the one that begins), rain, lift and train. Changes ``t``, and
    gives back what is worth telling: the building it was at, or nothing, and the words."""
    now = city["hour"] % 24
    if city["rain"]:
        t["tank"] = min(room(t, "tank"), t["tank"] + 110)
    news = _dawn(t, city) if now == 5 else []
    news += _weather(t, city)
    hands = _hands(t) if now in (*range(7, 18),) else {}
    for h in HOUSES:
        row = t["rows"][h.n]
        if row["on"] and h.role not in ("home", "noble", "bed"):
            start = max(7, h.opens) + h.n % 2
            if now in (start, start + 5):
                _make(t, h, hands.get(h.n, 0), city)
        # Each household has an hour of its own to go out, another one each day.
        if row["p"] and now == 9 + _pick(city["seed"], "out", h.n, city["hour"] // 24) % 11:
            _outing(t, h, now, city)
    if now == 16:
        _terraces(t, city)
    if 9 <= now < 18:
        _lift(t, city)
    if now == 19:
        _wages(t, city)
        t["oil"] = max(0, t["oil"] - 6)  # the street lamps
    if now == 20:
        _beds(t)
    if now == 21:
        _help(t)
    return news


def _weather(t: dict[str, Any], city: Mapping[str, Any]) -> list[tuple[str, str]]:
    """What an hour of bad weather does. ``rough`` is storm or snow that is on the city itself, and
    ``held`` the same when the force field keeps it out."""
    if city.get("held"):
        t["tally"]["held"] += 1
    rough = city.get("rough")
    if not rough:
        return []
    t["tally"]["rough"] += 1
    if rough == "snow":
        t["oil"] = max(0, t["oil"] - WARMTH)
        return []
    t["food"] -= min(t["food"], SOAKED)
    seed, now = city["seed"], city["hour"]
    for i in range(GUSTS):
        row = t["rows"][_pick(seed, "gale", now, i) % len(HOUSES)]
        row["w"] = min(100, row["w"] + GALE)
    hit = HOUSES[_pick(seed, "lightning", now) % len(HOUSES)]
    t["rows"][hit.n]["w"] = min(100, t["rows"][hit.n]["w"] + STRIKE)
    t["tally"]["harm"] += 1
    return [(hit.id, f"Lightning struck {hit.name}.")]


def _beds(t: dict[str, Any]) -> None:
    """Who lodges pays for the night, out of what they earned that day by odd work for the city."""
    for h in _BY["bed"]:
        row = t["rows"][h.n]
        if row["t"] < 60:
            pay_out(t, row, min(row["p"], 4))
        row["d"][1] += row["p"]
        row["d"][0] += row["p"]
        row["sold"] += row["p"]
        row["made"] += row["p"]


# ── how it is doing ──────────────────────────────────────────────────


def content(t: Mapping[str, Any]) -> int:
    folk = [(r["c"], r["p"]) for r in t["rows"] if r["p"]]
    return round(sum(c * p for c, p in folk) / max(1, sum(p for _, p in folk)))


def _count(t: Mapping[str, Any], day: int) -> dict[str, int]:
    """One line of the city's history, at dawn, about the day before."""
    rows = t["rows"]
    trading = [h for h in HOUSES if h.role not in ("home", "noble")]
    return {
        "day": day - 1, "people": sum(r["p"] for r in rows), "silver": silver(t),
        "chest": t["chest"], "goods": sum(r["g"] for h, r in zip(HOUSES, rows, strict=True) if h.role in ("meal", "ware", "fix")),
        "food": t["food"], "parts": t["parts"], "scrap": t["scrap"], "oil": t["oil"],
        "tank": t["tank"], "content": content(t),
        "open": sum(1 for h in trading if rows[h.n]["on"]),
        "busy": sum(1 for h in trading if rows[h.n]["d"][1] > 0), "trading": len(trading),
        "levels": sum(t["levels"].values()), **t["tally"],
    }  # fmt: skip


# The goods come first, so that a number never has to fit the word after it.
_DID = {
    "meal": "{Goods}: {made} made, {sold} sold.",
    "ware": "{Goods}: {made} made, {sold} sold.",
    "grow": "{Goods}: {made}, for the city's stores.",
    "mill": "{Goods}: {made}, ground for the kitchens.",
    "make": "{Goods}: {made}, made out of scrap for the city's stores.",
    "catch": "{Goods}: {made}, sold to the city's stores.",
    "pump": "{Goods}: {made}, pumped into the city's tank.",
}


def bits(n: int) -> str:
    return "a snippbit" if n == 1 else f"{n} snippbits" if n else "nothing"


def day_of(h: House, row: Mapping[str, Any], which: str = "d") -> str:
    """What a building did that day, in words written by code."""
    made, sold, took, paid = row[which]
    if h.role in ("home", "noble"):
        if not row["p"]:
            return "Nobody lives here now."
        if h.role == "noble":
            return f"Took {bits(took)} in rent and shares, and spent {bits(paid)}."
        return f"Earned {bits(took)} and spent {bits(paid)}."
    if h.role in SELLS and not row["on"]:
        return "Shut. It is waiting for a new keeper."
    line = _DID.get(h.role, "{Goods}: {sold}.")
    goods = h.goods[0].upper() + h.goods[1:]
    return line.format(made=made, sold=sold, Goods=goods) + (f" Took {bits(took)}." if took else "")


def works_at(t: Mapping[str, Any], h: House) -> str:
    """Where a home's people work."""
    job = t["rows"][h.n]["job"]
    return HOUSES[job].name if job >= 0 else "the garden terraces"


def find(words: str, near: tuple[int, int] = (0, 0), most: int = 3) -> list[House]:
    """The buildings somebody's words are about, by trade or goods, the nearest first."""
    said = {w.removesuffix("s") for w in re.findall(r"[a-z']{3,}", words.lower())} - _COMMON
    out = []
    for h in HOUSES:
        if h.role in ("home", "noble"):
            continue
        named = h.name.lower().removeprefix("the ") in words.lower()
        if named or said & _WORDS[h.id]:
            # What it is counts for more than what it sells: a bakery before a cake stall.
            kind = {w.removesuffix("s") for w in h.kind.lower().split()}
            out.append((-9 * named - 2 * len(said & kind) - len(said & _WORDS[h.id]), h))
    far = lambda h: (h.x - near[0]) ** 2 + (h.z - near[1]) ** 2  # noqa: E731
    return [h for _, h in sorted(out, key=lambda x: (x[0], far(x[1])))][:most]


def at(h: House) -> str:
    """Where a building is, as part of a sentence."""
    inside = h.where.split(" ")[0] in (
        "On",
        "In",
        "Inside",
        "At",
        "Under",
        "Below",
        "Outside",
        "Above",
    )
    return h.where[0].lower() + h.where[1:] if inside else f"on {h.where}"


_COMMON = frozenset(
    [
        "the",
        "and",
        "shop",
        "maker",
        "seller",
        "house",
        "city",
        "good",
        "water",
        "food",
        "oil",
        "thing",
        "work",
        "made",
        "from",
        "with",
        "visitor",
        "room",
        "castle",
        "guild",
        "office",
        "tower",
        "look",
        "hour",
        "evening",
        "day",
        "free",
        "time",
        "can",
        "could",
        "where",
        "what",
        "who",
        "how",
        "when",
        "why",
        "find",
        "get",
        "buy",
        "there",
        "here",
        "near",
        "any",
        "you",
        "your",
        "are",
        "have",
        "has",
        "for",
        "from",
        "out",
        "want",
        "need",
        "like",
        "some",
        "good",
        "place",
        "way",
        "more",
    ]
)
_WORDS = {
    h.id: frozenset(
        w.removesuffix("s") for w in re.findall(r"[a-z']{3,}", f"{h.kind} {h.goods}".lower())
    )
    - _COMMON
    for h in HOUSES
}


def names(ids: Iterable[int]) -> list[str]:
    return [HOUSES[n].name for n in ids]


# ── for the page ─────────────────────────────────────────────────────


def stock_of(h: House, row: Mapping[str, Any]) -> str:
    """What stands ready to be sold. A show or a bath is no stock."""
    return f"{h.goods}: {row['g']}" if h.role in ("meal", "ware") and row["on"] else ""


def shown(t: Mapping[str, Any], hour: int) -> dict[str, dict[str, Any]]:
    """Every building's business as it is, for whoever looks at the city."""
    hands = _hands(t)
    out = {}
    for h in HOUSES:
        row = t["rows"][h.n]
        lived = h.role in ("home", "noble", "bed")
        on = (
            "home"
            if lived
            else "shut"
            if not row["on"]
            else "open"
            if is_open(h, hour % 24)
            else "closed"
        )
        if not lived and row["w"] >= 90:
            on = "broken"
        job = row["job"] if h.role == "home" and row["p"] else -2
        out[h.id] = {
            "is": on, "people": row["p"], "silver": row["t"], "worn": min(100, row["w"]),
            "hands": hands.get(h.n, 0), "stock": stock_of(h, row),
            "job": HOUSES[job].id if job >= 0 else "terraces" if job == -1 else "",
            "today": day_of(h, row), "before": day_of(h, row, "y") if t["days"] else "",
        }  # fmt: skip
    return out


def stands(t: Mapping[str, Any]) -> dict[str, Any]:
    """How the whole city is doing now, in numbers, beside the days before."""
    now = _count(t, 1)
    del now["day"]
    return {
        # The day it began in was half over, so its numbers would make any other look good.
        "now": now, "days": t["days"][len(t["days"]) < HISTORY :],
        "rooms": {k: room(t, k) for k in ("food", "scrap", "parts", "oil", "tank")},
        "built": {FACILITIES[k]: n for k, n in t["levels"].items() if n},
        "building": FACILITIES[t["building"]] if t["building"] else "",
    }  # fmt: skip
