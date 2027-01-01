"""The city under the mountain: its places, and what can be done there.

A place has actions. :func:`act` checks one and says what came of it, :func:`ask_together` and :func:`join_in`
do the same for what takes two. Each gives back a new state and a :class:`Done`, which is what gets recorded.
No model is asked for anything here: every number, stock and permission is code. What the city and its places are
called is said once, in ``names`` at the top of ``data/deep.json``; all other texts say ``{clock}`` and the like.
Standard library and this package only.
"""

from __future__ import annotations

import re
from collections.abc import Callable, Iterable, Mapping
from dataclasses import dataclass
from typing import Any

from . import TownError, clean_text, filters, load_data
from . import deep_lava as lava
from . import deep_mood as moods
from . import deep_trade as trade
from .deep_mood import dice
from .deep_trade import HOUSE, HOUSES, MONEY, House

NAMES: dict[str, str] = trade.NAMES
_HOLE = re.compile(r"\{(\w+)\}")


def _named(value: Any) -> Any:
    """The data with the names in it. Holes that aren't names, such as ``{who}``, stay."""
    if isinstance(value, str):
        return _HOLE.sub(lambda m: NAMES.get(m[1], m[0]), value)
    if isinstance(value, list):
        return [_named(x) for x in value]
    if isinstance(value, dict):
        return {k: _named(v) for k, v in value.items()}
    return value


_VERBS = {"has": "have", "is": "are", "stands": "stand", "stops": "stop"}


def fit(text: str, hole: str, key: str) -> str:
    """A place's name into somebody's line. A name for more than one thing takes another verb."""
    if key in DATA["several"]:
        text = re.sub(
            rf"\{{{hole}\}} ({'|'.join(_VERBS)})\b", lambda m: f"{{{hole}}} {_VERBS[m[1]]}", text
        )
    # In the middle of a sentence "The" gets small.
    name = NAMES[key]
    small = "the " + name[4:] if name.startswith("The ") else name
    return re.sub(
        rf"(^|[.!?] )?\{{{hole}\}}", lambda m: name if m[1] is None and not m.start() else
        (m[1] + name if m[1] is not None else small), text,
    )  # fmt: skip


DATA: dict[str, Any] = {k: _named(v) for k, v in load_data("deep").items() if k != "names"}
SPOTS: dict[str, list[Any]] = load_data("deep_spots")  # x, z, floors, people
MACHINES: dict[str, dict[str, str]] = DATA["machines"]
PLACES: tuple[dict[str, Any], ...] = tuple({"name": NAMES[p["id"]], **p} for p in DATA["places"])
PLACE: dict[str, dict[str, Any]] = {p["id"]: p for p in PLACES}
PEOPLE: tuple[dict[str, Any], ...] = tuple(DATA["people"])
PERSON: dict[str, dict[str, Any]] = {p["id"]: p for p in PEOPLE}
GUESTS: dict[str, dict[str, Any]] = {g["id"]: g for g in DATA["guests"]}
KEEPER = {p["work"]: p for p in PEOPLE}
VISITOR = "you"  # the person at the screen, who may use a place as well
GATE = "helm"  # where somebody comes in who comes over the bridge

THINGS = ("coin", "ore", "ingot", "part", "gizmo", "cap", "lamp", "grease")
PURSE, START, POCKET = 14, 4, 4
SLATE = 3  # bowls one can owe at the inn
PAID = 6  # what the city pays one pair of hands in an hour, at most
FULL_POT, FULL_LEDGE, POT_A_CAP = 30, 12, 4
LINE, NAME_LINE = 140, 28
MOST_LINES = 40
OPEN_FOR = 24  # hours a question to somebody else stays open
BEETLES = tuple(DATA["beetles"])
STOPS = ("dock", "ladder", "hoist", "scales", "helm")


@dataclass(frozen=True)
class Done:
    """What came of one action. ``text`` speaks to who did it, ``told`` is for the record."""

    ok: bool
    place: str
    action: str
    text: str
    told: str = ""
    changes: tuple[tuple[str, Any, Any], ...] = ()  # what, before, after
    who: tuple[str, ...] = ()


@dataclass(frozen=True)
class Action:
    name: str
    what: str
    run: Callable[..., tuple[str, str]]
    items: tuple[str, ...] = ()  # one of these goes with it
    words: bool = False  # or a line of text does
    kept: bool = False  # only while the one who runs the place is there


@dataclass(frozen=True)
class Together:
    name: str
    what: str
    place: str
    brings: tuple[
        tuple[str, ...], tuple[str, ...]
    ]  # what one may bring, and the other. Nothing is fine too
    run: Callable[..., str]


# ── the state ────────────────────────────────────────────────────────


def copied(value: Any) -> Any:
    """A copy of plain JSON, which is all the state is made of. ``deepcopy`` takes five times as long."""
    if isinstance(value, dict):
        return {k: copied(v) for k, v in value.items()}
    if isinstance(value, list):
        return [copied(x) for x in value]
    return value


def _homes() -> dict[str, str]:
    """Where each citizen sleeps: a home of their own people, near their work, that no other citizen has."""
    out: dict[str, str] = {}
    homes = [h for h in HOUSES if h.role == "home"]
    for p in PEOPLE:
        x, z = SPOTS[p["work"]][:2]
        free = [h for h in homes if h.id not in out.values()]
        own = [h for h in free if h.folk == p["folk"]] or free
        out[p["id"]] = min(own, key=lambda h: ((h.x - x) ** 2 + (h.z - z) ** 2, h.n)).id
    return out


HOME_OF = _homes()


def fresh(seed: int = 7) -> dict[str, Any]:
    """The city on the morning it is first seen. Everything in it is plain JSON."""
    s: dict[str, Any] = {
        "hour": 8,  # since the first midnight
        "seed": seed, "trade": trade.fresh(seed),
        "shut": {},  # machines somebody stopped at the place itself: who, and when
        "pot": 14, "ripe": 6, "rocks": [], "patents": [
            {"who": "dimity", "text": x, "ok": False, "origins": ["town"]} for x in DATA["patents"]
        ],
        "dummy": [41, 3], "bags": {}, "where": {}, "names": {}, "owes": {}, "paid": {}, "bets": {},
        "last": {}, "said": {}, "visits": {}, "asks": [], "next_ask": 1, "caravan": 0, "unloaded": {}, "news": [], "chats": [],
    }  # fmt: skip
    for p in PEOPLE:
        s["bags"][p["id"]] = {"coin": START}
    s["trade"]["began"] += purses(s)
    s["folk"] = {p["id"]: {"at": citizen_at(p["id"], 8), "ate": False, "last": [], "deeds": 0} for p in PEOPLE}  # fmt: skip
    s["folk_hour"] = s["hour"]
    return s


def purses(s: Mapping[str, Any]) -> int:
    return sum(b.get("coin", 0) for b in s["bags"].values())


def books_right(s: Mapping[str, Any]) -> bool:
    """No money came from nowhere, and none is lost."""
    return trade.books_right(s["trade"], purses(s))


def day(state: Mapping[str, Any]) -> int:
    return int(state["hour"]) // 24 + 1


def clock(state: Mapping[str, Any]) -> str:
    return f"{state['hour'] % 24:02d}:00"


def begin_hour(s: dict[str, Any]) -> None:
    """The clock goes on, and the small things of the places with it. ``deep_trade.hour`` does the rest."""
    s["hour"] += 1
    if s["hour"] % 2 == 0:
        s["ripe"] = min(FULL_LEDGE, s["ripe"] + 1)
    if s["pot"] < FULL_POT // 2:  # it has never been empty: there is always a turnip
        s["pot"] += 1
    if s["pot"] < FULL_POT and s["trade"]["food"] > trade.KEPT["food"] and s["hour"] % 4 == 0:
        s["trade"]["food"] -= 1
        s["pot"] = min(FULL_POT, s["pot"] + 6)
    for one in s["asks"]:
        if one["status"] == "open" and s["hour"] - one["hour"] >= OPEN_FOR:
            one["status"] = "lapsed"


# ── who is where ─────────────────────────────────────────────────────


def citizen_at(person_id: str, hour: int) -> str:
    """Where a citizen's card puts them. After work they go out, and then home."""
    card, h = PERSON[person_id], hour % 24
    if card["start"] <= h < card["end"]:
        return "helm" if h == LUNCH else str(card["work"])
    return HOME_OF[person_id]


LUNCH = 12


def where_is(state: Mapping[str, Any], person_id: str) -> str:
    """Where a citizen really is: a place, or a building."""
    if state["folk_hour"] == state["hour"]:
        return str(state["folk"][person_id]["at"])
    return citizen_at(person_id, state["hour"])


def here(state: Mapping[str, Any], place: str) -> list[str]:
    """Citizens and visitors at a place now."""
    folk = [p["id"] for p in PEOPLE if where_is(state, p["id"]) == place]
    return folk + [who for who, at in state["where"].items() if at == place]


def name_of(state: Mapping[str, Any], who: str, reader: str = VISITOR) -> str:
    """The person at the screen is "You" only in what they read themselves."""
    if who in PERSON:
        return str(PERSON[who]["name"])
    if who in GUESTS:
        return str(GUESTS[who]["name"])
    if who == VISITOR:
        return "You" if reader == VISITOR else "a visitor"
    return str(state["names"].get(who, who))


def _in_line(state: Mapping[str, Any], who: str, reader: str = VISITOR) -> str:
    """The same name in the middle of a sentence."""
    return "you" if (name := name_of(state, who, reader)) == "You" else name


def _first(words: str) -> str:
    return words[:1].upper() + words[1:]


def spot_name(where: str) -> str:
    return str(NAMES[where] if where in PLACE else HOUSE[where].name)


def arrive(
    state: Mapping[str, Any], who: str, name: str, at: str = GATE, brings: int = START
) -> tuple[dict[str, Any], Done]:
    """Somebody comes into the city, with some money of their own."""
    if who in PERSON:
        raise TownError("That id belongs to a citizen.")
    s = copied(dict(state))
    s["names"][who] = clean_text(name, "The name", 40)
    if who in s["where"]:
        return s, Done(True, s["where"][who], "arrive", "You are here already.", who=(who,))
    come(s, who, at, brings)
    told = f"{name_of(s, who)} came into the city with {carried(s, who)}."
    return s, Done(True, at, "arrive", told, told, _changes(state, s), (who,))


def come(s: dict[str, Any], who: str, at: str, brings: int) -> None:
    """On a state that is one's own already."""
    s["where"][who] = at
    s["owes"].setdefault(who, 0)
    if who not in s["bags"]:
        s["bags"][who] = {"coin": brings}
        s["trade"]["up"] += brings


def leave(s: dict[str, Any], who: str) -> None:
    """Somebody goes home, and what they still have goes with them. On a state that is one's own already."""
    s["trade"]["down"] += s["bags"].pop(who, {}).get("coin", 0)
    for of in ("where", "names", "owes", "paid", "bets"):
        s[of].pop(who, None)


def _guest(state: Mapping[str, Any], who: str) -> None:
    if who not in state["where"]:
        raise TownError("They haven't come into the city.", "not_here")


_CALLED = {w: p["id"] for p in PLACES for w in (p["id"], p["name"].lower().removeprefix("the "))}
_A_PLACE = re.compile(rf"\b(?:{'|'.join(map(re.escape, sorted(_CALLED, key=len)[::-1]))})\b")


def places_in(words: str) -> list[str]:
    """The places somebody named in words of their own."""
    return list(dict.fromkeys(_CALLED[m[0]] for m in _A_PLACE.finditer(words.lower())))


def go(state: Mapping[str, Any], who: str, place: str) -> tuple[dict[str, Any], Done]:
    _guest(state, who)
    at = [place] if place in PLACE else places_in(place)
    if len(at) != 1:
        why = f"That names {len(at)} places. Go to one at a time." if at else ""
        why = why or f"There is no such place here. There is: {', '.join(PLACE)}."
        return dict(state), Done(False, state["where"][who], "go", why)
    s = copied(dict(state))
    if s["where"][who] == at[0]:
        return s, Done(False, at[0], "go", f"You are at {NAMES[at[0]]} already.")
    s["where"][who] = at[0]
    told = f"{name_of(s, who)} went to {NAMES[at[0]]}."
    return s, Done(True, at[0], "go", f"You are at {NAMES[at[0]]} now.", told, who=(who,))


# ── bags ─────────────────────────────────────────────────────────────


class Refused(Exception):  # noqa: N818 - a refusal in words, not a fault
    pass


_WORDS = {
    "coin": (f"a {MONEY}", f"{MONEY}s"), "ore": ("a lump of ore", "lumps of ore"),
    "ingot": ("a bar of metal", "bars of metal"), "part": ("a part", "parts"),
    "gizmo": ("a gizmo", "gizmos"), "cap": ("a glowing mushroom", "glowing mushrooms"),
    "lamp": ("a lamp", "lamps"), "grease": ("a pot of grease", "pots of grease"),
}  # fmt: skip


def thing(item: str, n: int = 1) -> str:
    """A thing in words."""
    return _WORDS[item][0] if n == 1 else f"{n} {_WORDS[item][1]}"


def item_id(words: str) -> str:
    """The id of a thing somebody named the way it is shown."""
    said = re.sub(r"^(?:\d+|an?|the|some|my) ", "", " ".join(words.split()).lower())
    for k, (one, many) in _WORDS.items():
        if said in (k, f"{k}s", one.split(" ", 1)[1], many):
            return k
    return said


def carried(state: Mapping[str, Any], who: str) -> str:
    return ", ".join(thing(k, n) for k, n in state["bags"].get(who, {}).items() if n) or "nothing"


def has(s: Mapping[str, Any], who: str, item: str) -> int:
    return int(s["bags"].get(who, {}).get(item, 0))


def space(s: Mapping[str, Any], who: str, item: str) -> int:
    return (PURSE if item == "coin" else POCKET) - has(s, who, item)


def put(s: dict[str, Any], who: str, item: str, n: int = 1) -> None:
    if space(s, who, item) < n:
        raise Refused(f"You can't carry more than {thing(item, PURSE if item == 'coin' else POCKET)}.")  # fmt: skip
    bag = s["bags"].setdefault(who, {})
    bag[item] = bag.get(item, 0) + n


def take(s: dict[str, Any], who: str, item: str, n: int = 1) -> None:
    have = has(s, who, item)
    if have < n:
        raise Refused(f"You need {thing(item, n)} for that, and you have {have or 'none'}.")
    s["bags"][who][item] = have - n
    if have == n:
        del s["bags"][who][item]


def give(state: Mapping[str, Any], who: str, to: str, item: str) -> tuple[dict[str, Any], Done]:
    """One thing from one visitor to another who is at the same place."""

    def run(s: dict[str, Any]) -> tuple[str, str]:
        if to == who or to not in s["where"]:
            raise Refused("You can hand things only to another visitor.")
        if s["where"][to] != s["where"][who]:
            raise Refused(f"{_first(name_of(s, to, who))} isn't here.")
        one = item_id(item)
        if one not in THINGS or not has(s, who, one):
            raise Refused(f"You don't carry that. You carry: {carried(s, who)}.")
        if space(s, to, one) < 1:
            raise Refused(f"{_first(name_of(s, to, who))} can't carry any more of that.")
        take(s, who, one)
        put(s, to, one)
        what = thing(one)
        return f"You gave {name_of(s, to, who)} {what}.", f"{{who}} gave {_in_line(s, to)} {what}."

    _guest(state, who)
    return _try(state, (who, to), "give", run)


# ── what can be done ─────────────────────────────────────────────────


def _did(s: dict[str, Any], what: str, who: str) -> None:
    s["last"][what] = [who, s["hour"]]


def _by(s: Mapping[str, Any], reader: str, what: str, did: str) -> str:
    """Who it was, for a refusal. Without it an agent guesses, and tells its person the guess."""
    if what not in s["last"]:
        return ""
    who, hour = s["last"][what]
    ago = s["hour"] // 24 - hour // 24
    when = "" if not ago else " the day before" if ago == 1 else f" on day {hour // 24 + 1}"
    return f" {_first(name_of(s, who, reader))} {did} at {hour % 24:02d}:00{when}."


def _pay(s: dict[str, Any], who: str, n: int) -> None:
    take(s, who, "coin", n)
    s["trade"]["chest"] += n


def _earn(s: dict[str, Any], who: str, n: int, purse: str = "chest") -> int:
    """The city pays for work, as long as it has any and the hour's pay isn't spent."""
    hour, had = s["paid"].get(who, [0, 0])
    had = had if hour == s["hour"] else 0
    n = max(0, min(n, PAID - had, s["trade"][purse], space(s, who, "coin")))
    if n:
        s["paid"][who] = [s["hour"], had + n]
        s["trade"][purse] -= n
        put(s, who, "coin", n)
    return n


def _paid(n: int) -> str:
    return f" That pays you {trade.money(n)}." if n else " Nobody has any money for it just now."


def _goes(s: Mapping[str, Any], m: str) -> None:
    if why := trade.why(s, m):
        raise Refused(f"Nothing moves at {NAMES[m]}. {why}")


def _rub(s: dict[str, Any], m: str, tenths: int) -> None:
    trade.mend(s, m, tenths)


def _choke(s: dict[str, Any], who: str) -> tuple[str, str]:
    t = s["trade"]
    if t["choke"]:
        raise Refused("The catchers are choked already." + _by(s, who, "choke", "did it"))
    if all(c in lava.still(s) for c in lava.CATCHERS):
        raise Refused("Nothing is being caught, so there is nothing to choke.")
    t["choke"] = True
    _did(s, "choke", who)
    return (
        "You turned the catchers half out of the fall. A surge can't hurt the machines now, but all of them get less.",
        "{who} choked the catchers, so the machines get less lava and wear less.",
    )


def _let_run(s: dict[str, Any], who: str) -> tuple[str, str]:
    if not s["trade"]["choke"]:
        raise Refused("The catchers take all they can already." + _by(s, who, "let", "opened them"))
    s["trade"]["choke"] = False
    _did(s, "let", who)
    return "You turned the catchers back into the fall.", "{who} opened the catchers again."


def _ride_wheel(s: dict[str, Any], who: str) -> tuple[str, str]:
    _goes(s, "dippers")
    _pay(s, who, 1)
    if moods.mood(s) in ("surge", "quake"):
        raise Refused(f"Not now. {moods.in_words(s)}")
    return (
        "You went once round in the empty basket between two full ones. At the top there was daylight on your face, and at the bottom you could have toasted bread.",
        "{who} rode once round on the bucket wheel.",
    )


def _stir(s: dict[str, Any], who: str) -> tuple[str, str]:
    if s["trade"]["wear"]["highpot"] < 40:
        raise Refused("There is no crust on it at all." + _by(s, who, "stir", "stirred it"))
    _rub(s, "highpot", 45)
    _did(s, "stir", who)
    got = _earn(s, who, 1)
    return f"You broke the crust and stirred until it ran smooth.{_paid(got)}", "{who} stirred {highpot} and broke its crust."  # fmt: skip


def _lip(s: dict[str, Any], who: str) -> tuple[str, str]:
    if "lip" in s["shut"]:
        del s["shut"]["lip"]
        return "You pushed the beak back into the fall, and the pot began to fill.", "{who} pushed the beak over the hole back into the fall."  # fmt: skip
    if "lip" in lava.still(s):
        raise Refused("The beak was drawn back by an order for the whole city, so it stays there.")
    s["shut"]["lip"] = [who, s["hour"]]
    return (
        "You drew the beak out of the fall. The pot ran empty, and one after the other all the machines on both arms went dark.",
        "{who} drew the beak out of the fall, and both arms went dark.",
    )


def _beat(s: dict[str, Any], who: str) -> tuple[str, str]:
    _goes(s, "hammers")
    take(s, who, "ingot")
    put(s, who, "part")
    return "You held the bar, the hammers nodded, and it was a part.", "{who} had a part beaten at {hammers}."  # fmt: skip


def _time(s: dict[str, Any], who: str) -> tuple[str, str]:
    _goes(s, "hammers")
    t = s["trade"]
    if dice(s["seed"], "beat", who, s["hour"]) % 3 == 0 or t["metal"] < 1 or not trade.enough(t, "parts"):  # fmt: skip
        return "You called the beat, and came in on five. All six hammers stopped and looked at you.", "{who} called the beat at {hammers} and lost it."  # fmt: skip
    t["metal"] -= 1
    t["parts"] += 1
    return "You called the beat, and they followed. It was good for one part more than usual.", "{who} called the beat at {hammers}, and they made one part more."  # fmt: skip


def _feed(s: dict[str, Any], who: str) -> tuple[str, str]:
    _goes(s, "crusher")
    take(s, who, "ore")
    trade.put_by(s["trade"], "crushed", 2)
    got = _earn(s, who, 1)
    return f"It chewed twice and swallowed.{_paid(got)}", "{who} fed a lump of ore to {crusher}."


def _words(value: str, what: str, limit: int) -> str:
    text = filters.tidy(clean_text(value, what, limit))
    if why := filters.unsayable(text):
        raise Refused(f"{what} can't have that in it: {why}.")
    return text


def _rock(s: dict[str, Any], who: str, line: str, marks: Iterable[str]) -> tuple[str, str]:
    name = _words(line, "The name", NAME_LINE).rstrip(".")
    trade.put_by(s["trade"], "crushed", 1)
    s["rocks"] = [*s["rocks"], {"who": who, "text": name, "origins": sorted(marks) or ["user"]}][-MOST_LINES:]  # fmt: skip
    return f"“Goodbye, {name}.” The jaws closed.", f"{{who}} named a rock {name}, and it went into {{crusher}}."  # fmt: skip


def _pour(s: dict[str, Any], who: str) -> tuple[str, str]:
    _goes(s, "smelter")
    take(s, who, "ore", 2)
    put(s, who, "ingot")
    return "Two lumps went in at the mouth, and a bar of metal ran out at the chin.", "{who} had a bar of metal poured at {smelter}."  # fmt: skip


def _gizmo(s: dict[str, Any], who: str) -> tuple[str, str]:
    _goes(s, "cutter")
    take(s, who, "part", 2)
    put(s, who, "gizmo")
    return "You have a gizmo. It has a handle. It isn't clear yet what for.", "{who} cut a gizmo at {cutter}."  # fmt: skip


def _pump(s: dict[str, Any], who: str) -> tuple[str, str]:
    t = s["trade"]
    if t["air"] > 940:
        raise Refused("The air is as good as it gets, so pumping would only move it about.")
    t["air"] = min(trade.FULL_AIR, t["air"] + 16)
    got = _earn(s, who, 1)
    return f"You trod the hand pump until your knees sang. Somebody down the street breathes better now.{_paid(got)}", "{who} worked the hand pump at {lungs}."  # fmt: skip


def _fans(s: dict[str, Any], who: str) -> tuple[str, str]:
    _goes(s, "lungs")
    t = s["trade"]
    if t["fans"]:
        raise Refused("They go at full already." + _by(s, who, "fans", "turned them up"))
    if t["metal"] < 6:
        raise Refused("At full they eat metal, and there is hardly any in the stores.")
    t["fans"] = True
    _did(s, "fans", who)
    return (
        "The bellows go at full. They take the steam, so the baths will be half cold, and they eat a bar of metal every two hours.",
        "{who} put the bellows of {lungs} at full.",
    )


def _easy(s: dict[str, Any], who: str) -> tuple[str, str]:
    if not s["trade"]["fans"]:
        raise Refused("They breathe quietly already." + _by(s, who, "easy", "turned them down"))
    s["trade"]["fans"] = False
    _did(s, "easy", who)
    return "The bellows sank back to a quiet breath.", "{who} let {lungs} breathe quietly again."


def _dig(s: dict[str, Any], who: str) -> tuple[str, str]:
    if moods.mood(s) == "quake":
        raise Refused("Nobody goes down in a quake. Everybody comes up.")
    put(s, who, "ore")
    return "You went down with a pick and came up with a lump of ore and a black face.", "{who} dug a lump of ore."  # fmt: skip


def _ride_hoist(s: dict[str, Any], who: str) -> tuple[str, str]:
    _goes(s, "hoist")
    _pay(s, who, 1)
    n = trade.crews(s["trade"]).get(trade.PITS, 0)
    seen = "a great many lamps" if n > 60 else "a string of lamps" if n > 20 else "hardly a lamp"
    return f"You rode down in a basket and up in another. At the bottom there was {seen}, and somebody singing.", "{who} rode {hoist} down and up again."  # fmt: skip


def _lamp(s: dict[str, Any], who: str) -> tuple[str, str]:
    _goes(s, "glass")
    take(s, who, "ore")
    put(s, who, "lamp")
    return "Ore, heat, and all the breath you had. It's a lamp, and it only leans a little.", "{who} blew a lamp at {glass}."  # fmt: skip


def _bubble(s: dict[str, Any], who: str) -> tuple[str, str]:
    _goes(s, "glass")
    shapes = DATA["bubbles"]
    out = shapes[dice(s["seed"], "bubble", who, s["hour"]) % len(shapes)]
    return f"You blew a shape for fun. {out}", f"{{who}} blew a shape at {{glass}}. {out}"


def _ring(s: dict[str, Any], who: str) -> tuple[str, str]:
    _goes(s, "clock")
    t = s["trade"]
    bad = moods.BAD
    comes = moods.within(s, bad, moods.LAST)
    if comes < 0:
        raise Refused("There is nothing to warn of for hours. A bell that rings for nothing is a bell nobody hears.")  # fmt: skip
    if t["warned"] > s["hour"] + comes:
        raise Refused("The city is warned already." + _by(s, who, "ring", "rang"))
    t["warned"] = s["hour"] + comes + moods.LAST
    _did(s, "ring", who)
    what = moods.COMES[moods.mood(s, comes)]
    return f"You rang for {what}. Shutters closed all the way up the street, and pots came off shelves.", f"{{who}} rang the bell of {{clock}} for {what}."  # fmt: skip


def forecast(state: Mapping[str, Any], hours: int = 24) -> str:
    """The next day of the mountain in words."""
    now, out = moods.mood(state), []
    for n in range(1, hours + 1):
        if (kind := moods.mood(state, n)) != now:
            out.append(f"{moods.COMES[kind]} at {(state['hour'] + n) % 24:02d}:00")
            now = kind
    return f"After {moods.COMES[moods.mood(state)]}: {', then '.join(out)}." if out else f"All day: {moods.COMES[now]}."  # fmt: skip


def _drips(s: dict[str, Any], who: str) -> tuple[str, str]:
    _goes(s, "clock")
    return f"You counted drops with your eyes on the cups. {forecast(s)}", "{who} read the drops at {clock}."  # fmt: skip


def _lever(s: dict[str, Any], who: str) -> tuple[str, str]:
    """Something happens. It really does, too. It is only never of any use to know which lever did it."""
    _goes(s, "engine")
    t, n = s["trade"], dice(s["seed"], "lever", who, s["hour"]) % 6
    if n == 0 and t["lamps"]:
        t["lamps"] -= 1
        out = "Somewhere in the city a lamp went out."
    elif n == 1:
        t["air"] = min(trade.FULL_AIR, t["air"] + 10)
        out = "It sighed, and the air smelled of rain for a moment."
    elif n == 2:
        t["waste"] = max(0, t["waste"] - 2)
        out = "A drain gurgled, three streets away, as if somebody had said thank you."
    elif n == 3:
        t["wear"]["engine"] = min(lava.FULL - 1, t["wear"]["engine"] + 10)
        out = "A small wheel fell off and rolled under a cupboard."
    elif n == 4:
        h = HOUSES[dice(s["seed"], "lever at", s["hour"]) % len(HOUSES)]
        t["rows"][h.n]["c"] = min(100, t["rows"][h.n]["c"] + 5)
        out = f"At {h.name} everybody laughed at the same moment, and nobody knew why."
    else:
        out = "It clicked."
    return f"You pulled a lever. {out}", f"{{who}} pulled a lever of {{engine}}. {out}"


def _dust(s: dict[str, Any], who: str) -> tuple[str, str]:
    if s["trade"]["wear"]["engine"] < 30:
        raise Refused("There isn't a speck on it." + _by(s, who, "dust", "dusted it"))
    _rub(s, "engine", 40)
    _did(s, "dust", who)
    got = _earn(s, who, 1)
    return f"You dusted nine levers and a hundred wheels, and one of them turned toward you.{_paid(got)}", "{who} dusted {engine}."  # fmt: skip


def _skim(s: dict[str, Any], who: str) -> tuple[str, str]:
    t = s["trade"]
    if t["waste"] < 2:
        raise Refused("It runs clean today. There is nothing to skim.")
    put(s, who, "grease")
    t["waste"] -= 2
    return "You skimmed a pot of grease off the muck. It smells of everybody.", "{who} skimmed grease at {sluice}."  # fmt: skip


def _rake(s: dict[str, Any], who: str) -> tuple[str, str]:
    t = s["trade"]
    if t["waste"] < 5:
        raise Refused("The grate is clear." + _by(s, who, "rake", "raked it"))
    t["waste"] -= min(t["waste"], 8)
    _did(s, "rake", who)
    got = _earn(s, who, 2)
    return f"You raked the grate free. There was a boot in it, a left one.{_paid(got)}", "{who} raked the grate at {sluice}."  # fmt: skip


def _soak(s: dict[str, Any], who: str) -> tuple[str, str]:
    _goes(s, "boiler")
    if s["trade"]["fans"]:
        raise Refused("The bellows have the steam today, and the water is stone cold.")
    _pay(s, who, 1)
    s["trade"]["tally"]["baths"] += 1
    return "You lay in hot water up to the ears, and the city went on without you.", "{who} had a hot bath at {boiler}."  # fmt: skip


def _stoke(s: dict[str, Any], who: str) -> tuple[str, str]:
    t = s["trade"]
    if t["stoked"] > s["hour"] + 1:
        raise Refused("There is wood enough under it." + _by(s, who, "stoke", "put it there"))
    if t["timber"] < 2:
        raise Refused("There isn't a stick of timber in the stores. A ship has to bring some.")
    t["timber"] -= 2
    t["stoked"] = s["hour"] + 4
    _did(s, "stoke", who)
    got = _earn(s, who, 1)
    return f"You fed it two old pit props. For four hours there is steam, whatever the lava does.{_paid(got)}", "{who} stoked {boiler} with old timber."  # fmt: skip


def _turn_spit(s: dict[str, Any], who: str) -> tuple[str, str]:
    _goes(s, "spit")
    trade.put_by(s["trade"], "food", 1)
    got = _earn(s, who, 1)
    return f"You took the chain for a while. All eleven went round, and your arms went long.{_paid(got)}", "{who} took a turn at {spit}."  # fmt: skip


def _slice(s: dict[str, Any], who: str) -> tuple[str, str]:
    t = s["trade"]
    if t["food"] < 1:
        raise Refused("The bar is bare. There isn't a crate of food in the whole city.")
    _pay(s, who, 1)
    t["acc"]["slices"] = t["acc"].get("slices", 0) + 1
    if t["acc"]["slices"] >= 6:
        t["acc"]["slices"] = 0
        t["food"] -= 1
    return "You got the crust. That is an honour here, and also the best bit.", "{who} ate a slice at {spit}."  # fmt: skip


def _lift(s: dict[str, Any], who: str, item: str) -> tuple[str, str]:
    _goes(s, "lifts")
    if moods.mood(s) == "quake":
        raise Refused("The cages stay down while the ground shakes.")
    _pay(s, who, 1)
    if who in s["where"]:
        s["where"][who] = item
    return f"The cage rattled, a voice said something polite, and you were at {NAMES[item]}.", f"{{who}} rode {{lifts}} to {NAMES[item]}."  # fmt: skip


def _crates(s: dict[str, Any], who: str) -> tuple[str, str]:
    _goes(s, "lifts")
    acc = s["trade"]["acc"]
    if acc.get("crates", 0) >= 8:
        raise Refused("The platform is full. The next ship has to come first.")
    acc["crates"] = acc.get("crates", 0) + 2
    got = _earn(s, who, 1)
    return f"You shifted crates onto the long cage. The next ship can take a little more.{_paid(got)}", "{who} shifted crates at {lifts}, for the next ship."  # fmt: skip


def _cast(s: dict[str, Any], who: str) -> tuple[str, str]:
    _goes(s, "foundry")
    t = s["trade"]
    if t["casts"] >= trade.room(t, "casts"):
        raise Refused("The yard is full of castings.")
    take(s, who, "ingot", 2)
    t["casts"] += 1
    got = _earn(s, who, 4)
    return f"The sand held, and the crane didn't drop it. There is one more big part for the gang.{_paid(got)}", "{who} cast a big part at {foundry}."  # fmt: skip


def _props(s: dict[str, Any], who: str) -> tuple[str, str]:
    t = s["trade"]
    if t["props"] > 75:
        raise Refused("There is a prop under everything that could fall." + _by(s, who, "props", "had them set"))  # fmt: skip
    if t["metal"] < 6:
        raise Refused("Props take six bars of metal out of the stores, and there aren't six.")
    t["metal"] -= 6
    t["props"] = min(100, t["props"] + 30)
    _did(s, "props", who)
    return "You had props cast and set under the worst of the roof. The next quake will take less.", "{who} had props set against the next quake."  # fmt: skip


def _unload(s: dict[str, Any], who: str) -> tuple[str, str]:
    here_now = moods.moored(s)
    if not here_now:
        raise Refused(f"There is no ship at the mast. {board(s, 1)}")
    ship = here_now[0]
    done = s["unloaded"].get(ship["id"], [])
    if who in done:
        raise Refused(f"You did your share on {ship['name']}. Leave some for the others.")
    s["unloaded"] = {x["id"]: s["unloaded"].get(x["id"], []) for x in here_now}
    s["unloaded"][ship["id"]] = [*done, who]
    trade.bought(s["trade"], "freight", "food", 2, 2)
    got = _earn(s, who, 2)
    return f"You carried two sacks off {ship['name']}, and somebody gave you an apple.{_paid(got)}", f"{{who}} helped to unload {ship['name']}."  # fmt: skip


def board(state: Mapping[str, Any], many: int = 3) -> str:
    """The next ships in words."""
    out = []
    for x in moods.ships(state):
        if x["lands"] < state["hour"]:
            continue
        minutes = round(x["lands"] % 1 * 60)
        when = f"{int(x['lands']) % 24:02d}:{minutes:02d}" + (" tomorrow" if x["lands"] // 24 > state["hour"] // 24 else "")  # fmt: skip
        out.append(f"{x['name']} at {when}" + (", if the hole were open" if x["off"] else ""))
        if len(out) == many:
            break
    return f"Next: {'; '.join(out)}."


def _board(s: dict[str, Any], who: str) -> tuple[str, str]:
    now = [x["name"] for x in moods.moored(s)]
    tied = f"At the mast: {' and '.join(now)}. " if now else ""
    return f"{tied}{board(s)}", "{who} read the board at {dock}."


def _sell_ore(s: dict[str, Any], who: str) -> tuple[str, str]:
    t = s["trade"]
    pays = trade.price(t, "ore") + 1  # hand-picked
    if t["market"] < pays or trade.room(t, "ore") <= t["ore"]:
        raise Refused("The stores take no ore just now.")
    take(s, who, "ore")
    t["ore"] += 1
    _earn(s, who, pays, "market")
    return f"She put it on the pan, looked at your thumb until you moved it, and paid {trade.money(pays)}.", "{who} sold a lump of ore at {scales}."  # fmt: skip


def _caravan(s: dict[str, Any], who: str) -> tuple[str, str]:
    t = s["trade"]
    if s["caravan"] == day(s):
        raise Refused("One caravan has gone out today." + _by(s, who, "caravan", "sent it"))
    if t["food"] >= trade.room(t, "food") // 2 and moods.mood(s) != "closed":
        raise Refused(
            "There is food enough, and ships are coming. It would be money down the hole."
        )
    if t["chest"] < 80:
        raise Refused("The city's chest can't pay a caravan just now.")
    n = trade.bought(t, "chest", "food", 24, 2)
    s["caravan"] = day(s)
    _did(s, "caravan", who)
    return f"A caravan went out over the long bridge with the city's money, and came back with {n} crates of food.", "{who} sent a caravan over the bridge for food, out of the city's chest."  # fmt: skip


def _sharpen(s: dict[str, Any], who: str) -> tuple[str, str]:
    take(s, who, "ingot")
    rows = s["trade"]["rows"]
    shops = [h for h in HOUSES if h.role == "arms" and rows[h.n]["on"]]
    x, z = SPOTS["edges"][:2]
    if shops:
        h = min(shops, key=lambda h: (rows[h.n]["g"], (h.x - x) ** 2 + (h.z - z) ** 2, h.n))
        rows[h.n]["g"] += 1
        at = f" It went to {h.name}."
    else:
        at = ""
    got = _earn(s, who, 3)
    return f"You ground an edge on a bar of metal until it sang.{at}{_paid(got)}", f"{{who}} ground a blade at {{edges}}.{at}"  # fmt: skip


def _dummy(s: dict[str, Any], who: str) -> tuple[str, str]:
    won = dice(s["seed"], "dummy", who, s["hour"]) % 5 == 0
    s["dummy"][1 if won else 0] += 1
    if won:
        return "You beat the straw dummy. Nobody spoke. Then somebody brought you a chair.", "{who} beat the straw dummy at {edges}."  # fmt: skip
    return "It swung round on its post and got you behind the knees. It doesn't gloat.", "{who} lost to the straw dummy at {edges}."  # fmt: skip


def _stew(s: dict[str, Any], who: str) -> tuple[str, str]:
    if s["pot"] < 1:
        raise Refused("The ladle scrapes the bottom. Give it an hour, or bring something for it.")
    if has(s, who, "coin"):
        _pay(s, who, 1)
        how = ""
    elif s["owes"].get(who, 0) < SLATE and who not in PERSON:
        s["owes"][who] = s["owes"].get(who, 0) + 1
        how = " You had no money, so it went on the slate."
    else:
        raise Refused(
            "The slate is full. Bring a mushroom for the pot, and a bowl is wiped off it."
        )
    s["pot"] -= 1
    s["trade"]["tally"]["meals"] += 1
    tastes = ("onion, mostly", "something that had been to sea", "a mushroom you would like to meet again", "pepper, and a hint of helmet")  # fmt: skip
    return f"Today it tasted of {tastes[dice(s['seed'], 'stew', s['hour'] // 6) % len(tastes)]}.{how}", "{who} had a bowl of stew at {helm}."  # fmt: skip


def _bring_stew(s: dict[str, Any], who: str) -> tuple[str, str]:
    if s["pot"] >= FULL_POT:
        raise Refused("The pot is full to the brim.")
    take(s, who, "cap")
    s["pot"] = min(FULL_POT, s["pot"] + POT_A_CAP)
    if s["owes"].get(who, 0):
        s["owes"][who] -= 1
        end = " One bowl was wiped off your slate."
    else:
        end = _paid(_earn(s, who, 1))
    return f"In it went, and the whole pot glowed for a moment.{end}", "{who} brought a mushroom for the stew at {helm}."  # fmt: skip


def _once(s: dict[str, Any], who: str, what: str) -> None:
    """A game can be played once an hour, or one would wait beside it for luck."""
    if s["bets"].get(who, {}).get(what) == s["hour"]:
        raise Refused("Once an hour. That's the rule, and it's a kind one.")
    s["bets"].setdefault(who, {})[what] = s["hour"]


def _game(s: dict[str, Any], who: str, won: bool, prize: int) -> bool:
    """The stake goes to the city, and so does the risk."""
    if s["trade"]["chest"] < prize:
        raise Refused("Nobody can pay out a prize today.")
    if space(s, who, "coin") < prize:
        raise Refused("Your purse is so full that you'd have to lose. Spend some first.")
    _pay(s, who, 1)
    if won:
        s["trade"]["chest"] -= prize
        put(s, who, "coin", prize)
    return won


def _wrestle(s: dict[str, Any], who: str) -> tuple[str, str]:
    _once(s, who, "arm")
    if _game(s, who, dice(s["seed"], "arm", who, s["hour"]) % 5 < 2, 2):
        return f"The table creaked, and it was the other arm that went down. You won {trade.money(2)}.", "{who} won at arm wrestling at {helm}."  # fmt: skip
    return "You held it for a good while. Then you held the table.", "{who} lost at arm wrestling at {helm}."  # fmt: skip


def _patent(s: dict[str, Any], who: str, line: str, marks: Iterable[str]) -> tuple[str, str]:
    text = _words(line, "The invention", LINE)
    _pay(s, who, 1)
    ok = dice(s["seed"], "patent", who, s["hour"], len(s["patents"])) % 6 == 0
    s["patents"] = [*s["patents"], {"who": who, "text": text, "ok": ok, "origins": sorted(marks) or ["user"]}][-MOST_LINES:]  # fmt: skip
    if ok:
        return "She read it twice, went out, came back, and stamped it. Granted. She had to sit down.", "{who} filed an invention at {patent}, and it was granted."  # fmt: skip
    why = DATA["refusals"][dice(s["seed"], "no", s["hour"]) % len(DATA["refusals"])]
    return f"Refused, because {why}. But nicely drawn.", f"{{who}} filed an invention at {{patent}}. It was refused, because {why}."  # fmt: skip


def _read_patents(s: dict[str, Any], who: str) -> tuple[str, str]:
    last = s["patents"][-4:]
    said = " ".join(
        f"“{x['text']}”: {'granted' if x['ok'] else 'refused'}." for x in reversed(last)
    )
    return f"The newest drawer: {said}", "{who} read in the drawers of {patent}."


def _bet(s: dict[str, Any], who: str, item: str) -> tuple[str, str]:
    _once(s, who, "beetle")
    first = BEETLES[dice(s["seed"], "race", s["hour"]) % len(BEETLES)]
    if _game(s, who, item == first, 3):
        return f"{first} came in first by a feeler. You won {trade.money(3)}.", f"{{who}} bet on {first} at {{bazaar}}, and won."  # fmt: skip
    return f"{first} won. {item} is still on the way, and happy.", f"{{who}} bet on {item} at {{bazaar}}, and {first} won."  # fmt: skip


def _buy_grease(s: dict[str, Any], who: str) -> tuple[str, str]:
    put(s, who, "grease")
    _pay(s, who, 1)
    return "A pot of grease, nearly new.", "{who} bought a pot of grease at {bazaar}."


def _sell_gizmo(s: dict[str, Any], who: str) -> tuple[str, str]:
    t = s["trade"]
    if t["market"] < 5:
        raise Refused("Nobody at the stalls has money for a gizmo.")
    take(s, who, "gizmo")
    shops = [h for h in HOUSES if h.role == "gizmo" and t["rows"][h.n]["on"]]
    if shops:
        t["rows"][min(shops, key=lambda h: (t["rows"][h.n]["g"], h.n)).n]["g"] += 1
    got = _earn(s, who, 5, "market")
    return f"“What does it do?” “It has a handle.” “Sold!”{_paid(got)}", "{who} sold a gizmo at {bazaar}."  # fmt: skip


def _pick(s: dict[str, Any], who: str) -> tuple[str, str]:
    if s["ripe"] < 1:
        raise Refused("Not one is ripe. They need a few hours, and somebody to talk to.")
    put(s, who, "cap")
    s["ripe"] -= 1
    return "You picked one, and it went on glowing in your pocket.", "{who} picked a mushroom at {mushrooms}."  # fmt: skip


def _muck(s: dict[str, Any], who: str) -> tuple[str, str]:
    t = s["trade"]
    if s["ripe"] >= FULL_LEDGE:
        raise Refused("The ledges are full. They need picking, not feeding.")
    if t["waste"] < 4:
        raise Refused("There is no muck to be had. The city is too clean today.")
    t["waste"] -= 4
    s["ripe"] = min(FULL_LEDGE, s["ripe"] + 2)
    got = _earn(s, who, 1)
    return f"You spread two barrows of the best. Behind you something popped up, and then another.{_paid(got)}", "{who} spread muck on the ledges of {mushrooms}."  # fmt: skip


def _hang(s: dict[str, Any], who: str) -> tuple[str, str]:
    take(s, who, "lamp")
    t = s["trade"]
    trade.put_by(t, "lamps", 2)
    if t["dark"] and t["lamps"] >= 5:
        t["dark"] = False
    got = _earn(s, who, 2)
    return f"You hung it where two streets were dark. Somebody waved from a window.{_paid(got)}", "{who} hung a lamp from {ladder}."  # fmt: skip


PARTS_OF_CITY = tuple(dict.fromkeys(h.part for h in HOUSES))


def saddest(state: Mapping[str, Any]) -> House:
    """The household that has it hardest."""
    rows = state["trade"]["rows"]
    return min((h for h in HOUSES if rows[h.n]["p"]), key=lambda h: (rows[h.n]["c"], h.n))


def _climb(s: dict[str, Any], who: str) -> tuple[str, str]:
    if moods.mood(s) == "quake":
        raise Refused("The ladder is swinging. Nobody goes up.")
    rows = s["trade"]["rows"]

    def mood_of(part: str) -> float:
        those = [int(rows[h.n]["c"]) for h in HOUSES if h.part == part and rows[h.n]["p"]]
        return sum(those) / max(1, len(those))

    low = min(PARTS_OF_CITY, key=mood_of)
    street = next(h.where for h in HOUSES if h.part == low)
    where = street.split(", ")[-1]
    return f"Nine hundred and four rungs, and the last one is loose. From up there the whole city is one machine with lamps on it. The windows look saddest in one part: {where}.", "{who} climbed {ladder}."  # fmt: skip


def _catwalk(s: dict[str, Any], who: str) -> tuple[str, str]:
    if moods.mood(s) in ("quake", "gas"):
        raise Refused(f"Not even the keeper goes out there now. {moods.in_words(s)}")
    n = dice(s["seed"], "catwalk", who, s["hour"]) % 6
    if n == 0:
        loose = next((k for k in THINGS if k != "coin" and has(s, who, k)), "")
        if loose:
            take(s, who, loose)
            return f"You slipped, and the net had you. Your {_WORDS[loose][0].split(' ', 1)[1]} went on without you.", f"{{who}} slipped on the catwalk under {{dangle}} and lost {thing(loose)}."  # fmt: skip
        return "You slipped, and the net had you. It smells of socks.", "{who} slipped on the catwalk under {dangle}, and the net held."  # fmt: skip
    return "You went out to the last plank and back, and looked down once, properly. That's it done.", "{who} dared the catwalk under {dangle}."  # fmt: skip


def _tale(s: dict[str, Any], who: str) -> tuple[str, str]:
    tales = DATA["tales"]
    return tales[
        dice(s["seed"], "tale", s["hour"] // 3) % len(tales)
    ], "{who} heard a tale at {dangle}."


def _shut(s: dict[str, Any], who: str) -> tuple[str, str]:
    m = _at(s, who)
    if m in lava.still(s):
        raise Refused(f"It stands still already. {trade.why(s, m)}")
    s["shut"][m] = [who, s["hour"]]
    return f"You threw the big lever, and {NAMES[m]} stopped. {MACHINES[m]['stops']}.", f"{{who}} shut {NAMES[m]}."  # fmt: skip


def _start(s: dict[str, Any], who: str) -> tuple[str, str]:
    m = _at(s, who)
    if m in s["shut"]:
        del s["shut"][m]
        why = trade.why(s, m)
        return f"You pulled the lever back. {why or 'It coughed, and turned.'}", f"{{who}} started {NAMES[m]} again."  # fmt: skip
    if m in lava.shut_by(s):
        raise Refused("It was shut by an order for the whole city, so it stays shut until that is taken back.")  # fmt: skip
    if m in s["trade"]["broken"]:
        raise Refused("The lever isn't the trouble. It is broken, and wants mending.")
    raise Refused(trade.why(s, m) or "It is going already.")


def _mend(s: dict[str, Any], who: str, item: str) -> tuple[str, str]:
    m = _at(s, who)
    if s["trade"]["wear"][m] < 100:
        raise Refused(f"There is hardly any wear on it. Keep your {'part' if item == 'part' else 'grease'}.")  # fmt: skip
    take(s, who, item)
    goes = trade.mend(s, m, trade.PART_MENDS if item == "part" else 80)
    got = _earn(s, who, 3 if item == "part" else 1)
    how = "You fitted the part" if item == "part" else "You greased every joint you could reach"
    return f"{how}, and it runs {'again' if goes else 'better'}.{_paid(got)}", f"{{who}} {'mended' if item == 'part' else 'greased'} {NAMES[m]}."  # fmt: skip


def _at(s: Mapping[str, Any], who: str) -> str:
    return str(s["where"][who] if who in s["where"] else s["folk"][who]["at"])


ACTIONS: dict[str, Action] = {
    "choke": Action("Choke the catchers", "Turns them half out of the fall. The machines get less, and a surge can't hurt them.", _choke),
    "let_run": Action("Open the catchers", "Lets them take all they can again.", _let_run),
    "ride_wheel": Action("Ride the wheel", f"Costs one {MONEY}. Once round, between two buckets.", _ride_wheel),
    "stir_pot": Action("Stir the pot", "Breaks the crust, so it wears less.", _stir),
    "draw_lip": Action("Move the beak", "Draws the beak out of the fall, and all the machines on both arms go dark. Or pushes it back.", _lip, kept=True),
    "beat_part": Action("Beat a part", "Takes a bar of metal and makes a part.", _beat),
    "keep_time": Action("Call the beat", "Shout in time for six hammers. If they follow you, there is a part more.", _time),
    "feed_crusher": Action("Feed the jaws", "Takes a lump of ore.", _feed),
    "name_rock": Action("Name a rock", "A few words of goodbye before it goes in.", _rock, words=True),
    "pour_ingot": Action("Pour a bar", "Two lumps of ore make a bar of metal.", _pour),
    "cut_gizmo": Action("Cut a gizmo", "Takes two parts.", _gizmo),
    "pump_by_hand": Action("Pump by hand", "Hard work, and a little air for everybody.", _pump),
    "fans_full": Action("Bellows at full", "Much more air. They eat metal, and take the steam from the baths.", _fans),
    "fans_easy": Action("Bellows at ease", "Saves metal and steam.", _easy),
    "dig_ore": Action("Dig ore", "A lump of ore to carry off.", _dig),
    "ride_hoist": Action("Ride a basket", f"Costs one {MONEY}. Down and up again.", _ride_hoist),
    "blow_lamp": Action("Blow a lamp", "Takes a lump of ore.", _lamp),
    "blow_shape": Action("Blow a shape", "For fun. It won't be what you meant.", _bubble),
    "ring_clock": Action("Ring the bell", "Warns the city of what the mountain will do, so that it does less harm.", _ring),
    "read_drips": Action("Read the drops", "What the mountain will do in the next day.", _drips),
    "pull_lever": Action("Pull a lever", "Something happens. Nobody knows what for.", _lever),
    "dust_engine": Action("Dust it", "It seems to like that.", _dust),
    "skim_grease": Action("Skim grease", "A pot of grease off the muck.", _skim),
    "rake_sluice": Action("Rake the grate", "Lets the muck of the city out.", _rake),
    "soak": Action("Have a bath", f"Costs one {MONEY}. Hot, unless the bellows have the steam.", _soak, kept=True),
    "stoke_boiler": Action("Stoke with wood", "Burns two timbers out of the stores. Four hours of steam, even without lava.", _stoke),
    "turn_spit": Action("Turn the spit", "Take the chain for a while.", _turn_spit),
    "eat_slice": Action("Eat a slice", f"Costs one {MONEY}.", _slice, kept=True),
    "ride_lift": Action("Ride the lift", f"Costs one {MONEY}. It takes you to another place.", _lift, STOPS),
    "shift_crates": Action("Shift crates", "So that the next ship can take more.", _crates),
    "cast_big": Action("Cast a big part", "Takes two bars of metal. The gang mends the worst machines with it.", _cast),
    "set_props": Action("Set props", "Takes six bars of metal out of the stores. A quake does less harm.", _props),
    "unload_ship": Action("Unload a ship", "When there is one at the mast.", _unload),
    "read_board": Action("Read the board", "Which ships come, and when.", _board),
    "sell_ore": Action("Sell ore", "One lump, at the price of the day.", _sell_ore, kept=True),
    "send_caravan": Action("Send a caravan", "The city's chest buys food over the bridge. For when no ships come.", _caravan),
    "sharpen": Action("Grind a blade", "Takes a bar of metal. The blade goes to a shop.", _sharpen),
    "dare_dummy": Action("Fight the dummy", "It is only straw.", _dummy),
    "taste_stew": Action("Have stew", f"Costs one {MONEY}. Three bowls can go on the slate.", _stew, kept=True),
    "bring_stew": Action("Bring something for the pot", "A mushroom.", _bring_stew),
    "arm_wrestle": Action("Wrestle arms", f"Stake one {MONEY}, and win two or none.", _wrestle, kept=True),
    "file_patent": Action("File an invention", f"One written line. Costs one {MONEY}, and is nearly always refused.", _patent, words=True, kept=True),
    "read_patents": Action("Read the drawers", "The newest inventions.", _read_patents),
    "bet_beetle": Action("Bet on a beetle", f"Stake one {MONEY}. The right one pays three.", _bet, BEETLES),
    "buy_grease": Action("Buy grease", f"Costs one {MONEY}.", _buy_grease),
    "sell_gizmo": Action("Sell a gizmo", f"Pays five {MONEY}s.", _sell_gizmo, kept=True),
    "pick_cap": Action("Pick a mushroom", "A glowing one, to eat or for the stew.", _pick),
    "muck_beds": Action("Muck the ledges", "Takes muck from the drains, and they grow faster.", _muck),
    "hang_lamp": Action("Hang a lamp", "Takes a lamp.", _hang),
    "climb_ladder": Action("Climb the ladder", "All the way up to the crystals.", _climb),
    "dare_catwalk": Action("Dare the catwalk", "Out to the last plank. Hold on to what you carry.", _catwalk),
    "hear_tale": Action("Hear a tale", "One of the old ones.", _tale, kept=True),
    "shut": Action("Shut it down", "Stops the machine, and all that it drives. The lava goes round it.", _shut),
    "start": Action("Start it again", "Pulls the lever back.", _start),
    "mend": Action("Mend it", "With a part, or at least with grease.", _mend, ("part", "grease")),
}  # fmt: skip


def actions_at(state: Mapping[str, Any], place: str) -> list[str]:
    """What can be done there: its own things, and at a machine also its lever and a spanner."""
    own = list(PLACE[place]["actions"])
    if place not in MACHINES:
        return own
    return [*own, "start" if place in lava.shut_by(state) else "shut", "mend"]


def _changes(a: Mapping[str, Any], b: Mapping[str, Any]) -> tuple[tuple[str, Any, Any], ...]:
    """What an action changed in the city, for the record."""

    def look(s: Mapping[str, Any]) -> dict[str, Any]:
        t = s["trade"]

        def held(item: str) -> int:
            return sum(b.get(item, 0) for b in s["bags"].values())

        return {
            "Ore": t["ore"], "Crushed ore": t["crushed"], "Metal": t["metal"], "Parts": t["parts"],
            "Food": t["food"], "Lamps": t["lamps"], "Timber": t["timber"], "Castings": t["casts"],
            "Air": t["air"] / 10, "Muck": t["waste"], "Props": t["props"],
            "Catchers": "choked" if t["choke"] else "open", "Bellows": "at full" if t["fans"] else "at ease",
            "Standing still": len(lava.still(s)), "Wear of all machines": sum(t["wear"].values()) / 10,
            "City's chest": t["chest"], "Stores' money": t["market"], "Stew": s["pot"], "Ripe mushrooms": s["ripe"],
            "Inventions": len(s["patents"]), "Named rocks": len(s["rocks"]), "On the slate": sum(s["owes"].values()),
            "Money carried": held("coin"), "Ore carried": held("ore"), "Bars carried": held("ingot"),
            "Parts carried": held("part"), "Gizmos carried": held("gizmo"), "Mushrooms carried": held("cap"),
            "Lamps carried": held("lamp"), "Grease carried": held("grease"),
            "Crates for the next ship": t["acc"].get("crates", 0), "Warned until": t["warned"],
            "Boiler stoked until": t["stoked"],
        }  # fmt: skip

    old, new = look(a), look(b)
    return tuple((k, old[k], new[k]) for k in old if old[k] != new[k])


def fill(told: str) -> str:
    """The names of places into a line. ``{who}`` stays."""
    return str(_named(told))


def _try(
    state: Mapping[str, Any], who: tuple[str, ...], action: str, run: Callable[..., Any]
) -> tuple[dict[str, Any], Done]:
    """Run on a copy. After a refusal nothing has changed."""
    place = state["where"][who[0]]
    s = copied(dict(state))
    try:
        text, told = run(s)
    except (Refused, TownError) as why:
        return copied(dict(state)), Done(False, place, action, str(why), who=who)
    told = fill(told).replace("{who}", name_of(s, who[0]))
    return s, Done(True, place, action, text, told, _changes(state, s), who)


def act(
    state: Mapping[str, Any], who: str, action: str, item: str = "", marks: Iterable[str] = ()
) -> tuple[dict[str, Any], Done]:
    """One action at the place someone is at. ``marks``: where the words of a line come from."""
    _guest(state, who)
    place = PLACE[state["where"][who]]

    def run(s: dict[str, Any]) -> Any:
        a = ACTIONS.get(action)
        can = actions_at(s, place["id"])
        if a is None or (action not in can and not (action in ("shut", "start") and place["id"] in MACHINES)):  # fmt: skip
            raise Refused(f"That can't be done at {place['name']}. Here you can: {', '.join(can)}.")
        if a.kept and (why := closed(s, place["id"])):
            raise Refused(why)
        if a.words:
            return a.run(s, who, item, marks)
        if not a.items:
            return a.run(s, who)
        one = item if item in a.items else item_id(item)
        if one not in a.items:
            said = [x for x in a.items if x.lower() in item.lower() or (x in PLACE and x in places_in(item))]  # fmt: skip
            one = said[0] if len(said) == 1 else one
        if one not in a.items:
            raise Refused(f"Say which one: {', '.join(a.items)}.")
        return a.run(s, who, one)

    return _try(state, (who,), action, run)


def closed(state: Mapping[str, Any], place: str) -> str:
    """Why nobody serves one there now, or nothing. A place is kept while the one who runs it is there."""
    card = KEEPER[place]
    if where_is(state, card["id"]) == place:
        return ""
    if card["start"] <= state["hour"] % 24 < card["end"]:
        return f"Nobody serves you at {NAMES[place]} just now. {card['name']} is out for an hour."
    return (
        f"Nobody serves you at {NAMES[place]} at this hour. {card['name']} is there from "
        f"{card['start']}:00 to {card['end']}:00, and it is {clock(state)}."
    )


# ── what takes two ───────────────────────────────────────────────────


def _jaw(s: dict[str, Any], a: str, b: str) -> str:
    trade.mend(s, "crusher", 450)
    return f"{a} held the jaws open and {b} reached in, and out came the thing that had been stuck in {NAMES['crusher']} since spring."


def _treadle(s: dict[str, Any], a: str, b: str) -> str:
    s["trade"]["air"] = min(trade.FULL_AIR, s["trade"]["air"] + 70)
    return f"{a} and {b} trod the big treadle together, and a whole street opened its windows."


def _levers(s: dict[str, Any], a: str, b: str) -> str:
    t = s["trade"]
    for h in HOUSES:
        if t["rows"][h.n]["p"] and h.n % 3 == s["hour"] % 3:
            t["rows"][h.n]["c"] = min(100, t["rows"][h.n]["c"] + 2)
    trade.mend(s, "engine", 60)
    return f"{a} pulled the red lever and {b} the blue one in the same moment. The whole engine held its breath, and then it hummed a tune. People stopped in the streets to listen."


def _long_stew(s: dict[str, Any], a: str, b: str) -> str:
    s["pot"] = min(FULL_POT, s["pot"] + 12)
    return f"{a} chopped and {b} stirred, and there was stew for everybody who came by."


def _duel(s: dict[str, Any], a: str, b: str) -> str:
    return f"{a} and {b} each backed a beetle, and the two beetles fell in love halfway. The stakes went into a ring for them, by way of the city's chest."


def _under(s: dict[str, Any], a: str, b: str) -> str:
    trade.put_by(s["trade"], "lamps", 4)
    s["trade"]["dark"] = False
    return f"{a} held the rope and {b} hung two lamps under the edge, further down than anybody had before. From across the bridges it looks as if the city had grown two stars."


TOGETHER: dict[str, Together] = {
    "free_jaw": Together("Free the jaws", "One brings a part, the other a pot of grease.", "crusher", (("part",), ("grease",)), _jaw),
    "big_treadle": Together("Tread the big treadle", "It takes two, and nothing but legs.", "lungs", ((), ()), _treadle),
    "both_levers": Together("Pull both levers", "The red one and the blue one, in the same moment. Bring nothing.", "engine", ((), ()), _levers),
    "long_stew": Together("Cook for everybody", "Each brings a mushroom.", "helm", (("cap",), ("cap",)), _long_stew),
    "beetle_duel": Together("Race two beetles", f"Each brings a {MONEY}.", "bazaar", (("coin",), ("coin",)), _duel),
    "under_lamps": Together("Hang lamps under the edge", "Each brings a lamp.", "dangle", (("lamp",), ("lamp",)), _under),
}  # fmt: skip


def split(s: Mapping[str, Any], t: Together, a: str, b: str) -> tuple[str, str] | None:
    """What each of the two puts in, or None while something is missing."""
    one, other = t.brings
    if not one and not other:
        return "", ""
    for left, right in ((one, other), (other, one)):
        for x in left:
            for y in right:
                if has(s, a, x) and has(s, b, y):
                    return x, y
    return None


def ask_together(state: Mapping[str, Any], who: str, what: str, other: str) -> tuple[dict[str, Any], Done]:  # fmt: skip
    """Ask another visitor to do something that takes two. They have to say yes themselves."""

    def run(s: dict[str, Any]) -> tuple[str, str]:
        t = TOGETHER.get(what)
        if t is None:
            raise Refused(f"That isn't something for two. There is: {', '.join(TOGETHER)}.")
        if other in (who, VISITOR) or other not in s["where"] or other in GUESTS:
            raise Refused("Only another visiting agent can say yes to that.")
        their = _first(name_of(s, other, who))
        for x in s["asks"]:
            if x["status"] != "open" or x["what"] != what:
                continue
            if (x["by"], x["with"]) == (who, other):
                raise Refused(f"You already asked. Be at {NAMES[t.place]}, and wait there for {their}'s yes.")  # fmt: skip
            if (x["by"], x["with"]) == (other, who):
                raise Refused(f"{their} already asked you that. Say yes with join_in, ask {x['id']}.")  # fmt: skip
        row = {"id": s["next_ask"], "what": what, "by": who, "with": other, "hour": s["hour"], "status": "open"}  # fmt: skip
        s["asks"], s["next_ask"] = [*s["asks"], row][-60:], s["next_ask"] + 1
        return (
            f"You asked {name_of(s, other, who)}. {t.what} You both have to be at {NAMES[t.place]}.",
            f"{{who}} asked {_in_line(s, other)}: {t.name.lower()} together?",
        )

    _guest(state, who)
    return _try(state, (who, other), "ask_together", run)


def join_in(state: Mapping[str, Any], who: str, ask_id: int) -> tuple[dict[str, Any], Done]:
    """The yes. It happens now, if both are there and bring what it takes."""
    _guest(state, who)
    row = next((x for x in state["asks"] if x["id"] == ask_id), None)

    def run(s: dict[str, Any]) -> tuple[str, str]:
        one = next((x for x in s["asks"] if x["id"] == ask_id), None)
        if one is None or one["with"] != who:
            raise Refused("Nobody asked you that.")
        if one["status"] != "open":
            raise Refused("That is over.")
        t, by = TOGETHER[one["what"]], one["by"]
        if s["where"][who] != t.place:
            raise Refused(f"You have to be at {NAMES[t.place]} for that.")
        if s["where"].get(by) != t.place:
            raise Refused(
                f"{_first(name_of(s, by, who))} isn't at {NAMES[t.place]} yet. Wait here."
            )
        parts = split(s, t, by, who)
        if parts is None:
            raise Refused(f"Something is missing. {t.what}")
        for x, item in ((by, parts[0]), (who, parts[1])):
            if item == "coin":
                _pay(s, x, 1)
            elif item:
                take(s, x, item)
        one["status"] = "done"
        told = t.run(s, name_of(s, by), _in_line(s, who))
        return f"It worked. {told}", told

    others = (row["by"],) if row and row["by"] in state["where"] and row["by"] != who else ()
    return _try(state, (who, *others), row["what"] if row else "join_in", run)


def open_asks(state: Mapping[str, Any], who: str) -> list[dict[str, Any]]:
    """What others asked this visitor and still wait for."""
    return [x for x in state["asks"] if x["with"] == who and x["status"] == "open"]


# ── the city in words ────────────────────────────────────────────────


def _level(n: float, words: tuple[str, ...]) -> str:
    return words[max(0, min(len(words) - 1, int(n * len(words))))]


def air_now(state: Mapping[str, Any]) -> str:
    how = ("The air is bad enough to taste.", "The air is thin and stale.", "The air is a little stuffy.", "The air is good.")  # fmt: skip
    return _level(state["trade"]["air"] / trade.FULL_AIR, how)


def lava_now(state: Mapping[str, Any]) -> str:
    n = lava.caught(state)
    if not n:
        return "No lava is caught at all."
    if state["trade"]["choke"]:
        return "The catchers are choked, so all machines get less."
    return "The lava runs full." if n == 100 else "Only a part of the lava is caught."


def sky(state: Mapping[str, Any]) -> str:
    """The mood, the air and the lava in words, for the page and for whoever is asked."""
    return f"{moods.in_words(state)} {air_now(state)} {lava_now(state)}"


def _own_now(s: Mapping[str, Any], place: str) -> str:
    t = s["trade"]
    if place == "dippers":
        return "The buckets go by half empty." if t["choke"] else "The buckets come round full."
    if place == "lungs":
        return ("The bellows go at full. " if t["fans"] else "The bellows breathe quietly. ") + air_now(s)  # fmt: skip
    if place == "hoist":
        return f"The ore heap is {_level(t['ore'] / trade.room(t, 'ore'), ('nearly gone', 'low', 'fair', 'high'))}."
    if place == "crusher":
        return "There is ore to chew." if t["ore"] > 5 else "It chews on nothing. There is no ore."
    if place == "smelter":
        return f"The metal in the stores is {_level(t['metal'] / trade.room(t, 'metal'), ('nearly gone', 'low', 'enough', 'plenty'))}."
    if place in ("hammers", "cutter"):
        return "There are parts in every tray." if t["parts"] > trade.KEPT["parts"] else "The trays are empty."  # fmt: skip
    if place == "glass":
        return "New lamps stand on the shelf." if t["lamps"] > 8 else "There are hardly any lamps left."  # fmt: skip
    if place == "clock":
        return forecast(s, 12)
    if place == "engine":
        return "It turns. It gives no reason."
    if place == "sluice":
        return f"The grate is {_level(t['waste'] / 101, ('clear', 'a little full', 'half choked', 'choked with muck'))}."
    if place == "boiler":
        return "The bellows have the steam, so the baths are cold." if t["fans"] else "The baths are hot."  # fmt: skip
    if place == "spit":
        return "All eleven are turning." if t["food"] else "The bar is bare."
    if place == "lifts":
        return "The cages go up and down."
    if place == "foundry":
        props = _level(t["props"] / 101, ("hardly a prop stands", "a few props stand", "good props stand", "props stand"))  # fmt: skip
        return f"Under the roof {props}. " + ("There are big castings in the yard." if t["casts"] else "The yard is empty.")  # fmt: skip
    if place == "highpot":
        return "It simmers." if t["wear"]["highpot"] < 500 else "It has a crust."
    return ""


def place_now(state: Mapping[str, Any], place: str) -> str:
    """How a place stands, without numbers, so that nobody can get one wrong."""
    t = state["trade"]
    if place in MACHINES:
        if why := trade.why(state, place):
            return f"It stands still. {why}"
        worn = " It rattles, and wants mending." if t["wear"][place] >= 650 else ""
        return _own_now(state, place) + worn
    if place == "dock":
        tied = [x["name"] for x in moods.moored(state)]
        return (
            f"At the mast: {' and '.join(tied)}." if tied else f"No ship is in. {board(state, 1)}"
        )
    if place == "scales":
        n = trade.price(t, "ore")
        return "Ore is dear today." if n > trade.COST["ore"] else "Ore is worth what it always is."
    if place == "edges":
        return "The straw dummy is ahead."
    if place == "helm":
        return (
            "The pot is full and slow." if state["pot"] > 8 else "The ladle finds the bottom."
        ) + (f" {why}" if (why := closed(state, place)) else "")
    if place == "patent":
        last = state["patents"][-1]
        return f"The last one, “{last['text']}”, was {'granted' if last['ok'] else 'refused'}."
    if place == "bazaar":
        return f"In the last race {BEETLES[dice(state['seed'], 'race', state['hour'] - 1) % len(BEETLES)]} came in first."
    if place == "mushrooms":
        return "Plenty are ripe." if state["ripe"] > 4 else "A few are ripe." if state["ripe"] else "Nothing is ripe yet."  # fmt: skip
    if place == "ladder":
        return (
            "Too many street lamps are out." if t["dark"] else "The lamps of all the streets burn."
        )
    return "The ropes hold. " + ("Nobody should be out there now." if moods.mood(state) in ("quake", "gas") else "It sways a little.")  # fmt: skip


def look(state: Mapping[str, Any], who: str) -> str:
    """The place someone is at, who is there, what can be done and what they carry."""
    _guest(state, who)
    at = PLACE[state["where"][who]]
    folk = [x for x in here(state, at["id"]) if x != who]
    out = [
        f"You are at {at['name']}. {at['what']} {place_now(state, at['id'])}",
        f"The mountain: {sky(state)}",
        "Here: " + (", ".join(f"{name_of(state, x, who)} ({x})" for x in folk) or "nobody else") + ".",
    ]  # fmt: skip
    for key in actions_at(state, at["id"]):
        a = ACTIONS[key]
        which = f" Item: {', '.join(a.items)}." if a.items else " Item: your line." * a.words
        out.append(f"- {key}: {a.what}{which}")
    out += [f"- together, {k}: {TOGETHER[k].what}" for k in at.get("together", ())]
    out.append(f"You carry: {carried(state, who)}")
    for x in open_asks(state, who):
        t = TOGETHER[x["what"]]
        out.append(f"{name_of(state, x['by'], who)} asked you to {t.name.lower()} together (ask {x['id']}). {t.what} At {NAMES[t.place]}.")  # fmt: skip
    return "\n".join(out)


assert set(PLACE) == set(SPOTS) == set(KEEPER) and set(MACHINES) == set(lava.MACHINES)
assert {a for p in PLACES for a in p["actions"]} | {"shut", "start", "mend"} == set(ACTIONS)
