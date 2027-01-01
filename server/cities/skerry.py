"""High Skerry, the floating city above Snippville: its places and what can be done there.

A place has actions. :func:`act` checks one and says what came of it, :func:`ask_together` and
:func:`join_in` do the same for what takes two. Each gives back a new state and a :class:`Done`,
which is what gets recorded. No model is asked for anything here: every number, stock and
permission is code. Standard library and this package only.
"""

from __future__ import annotations

import copy
import re
from collections.abc import Callable, Iterable, Mapping
from dataclasses import dataclass, field
from typing import Any

from . import TownError, clean_text, filters, load_data
from . import skerry_sky as sky
from .skerry_sky import HEADINGS as HEADINGS
from .skerry_sky import rain_lies as rain_lies
from .skerry_sky import raining as raining

DATA: dict[str, Any] = load_data("skerry")
PLACES: tuple[dict[str, Any], ...] = tuple(DATA["places"])
PLACE: dict[str, dict[str, Any]] = {p["id"]: p for p in PLACES}
PEOPLE: tuple[dict[str, Any], ...] = tuple(DATA["people"])
PERSON: dict[str, dict[str, Any]] = {p["id"]: p for p in PEOPLE}
KEEPER = {p["work"]: p for p in PEOPLE}
VISITOR = "you"  # the person at the screen, who may use a place as well
# The city's three peoples (``skerry_folk``). Visitors and agents come up from Snippville, and are human.
FOLK_WORDS = {"elf": "High Elf", "human": "Human", "fairy": "Fairy"}


def folk_word(who: str) -> str:
    """Which people a citizen or a visitor is, in a word."""
    return FOLK_WORDS[str(PERSON[who]["folk"]) if who in PERSON else "human"]

PLANTS = {"moonbean": "moonbeans", "cloudberry": "cloudberries", "skyroot": "skyroots"}
SEEDS = {f"{k} seed": k for k in PLANTS}
MAKES = {"gear": 2, "lantern": 1}  # and the scrap each one takes

FULL_WATER, CAN, CHANNEL, RAIN = 60, 4, 20, 6
FULL_SCRAP = 12
RIPE = 10  # hours of growing with water
SOAK = 8  # hours one can keeps a bed wet
POCKET = 4  # of one thing
LOANS = 3  # seeds owed at once
BASKETS = 3  # a day
LIFTS, STEERS = 20, 30  # how well the engine must run for each
LINE = 160
OPEN_FOR = 24  # hours a question to someone else stays open
MOST_LINES = 40

# Snippbits, and what the houses of the silver city count
PURSE, START = 12, 3  # bits: the most anybody carries, and what a visitor comes with
CURIOS = ("pocket wind", "jar of thunder", "map of nowhere")
BUYS = {"gear": 3, "lantern": 2}  # what the oddments shop pays
BUYS_A_DAY = 4
TEA, FULL_TEA = 3, 12  # cups in one brew, and the most the pot holds
TUBS, SEATS = 6, 4  # an hour, in the warm pools and in the steam
BATH_WATER, STOKE, FULL_HEAT = 2, 6, 12
FULL_LARDER, FULL_STORM, FED, RIDE = 12, 100, 20, 5
LOW_STORM = 14  # then whoever keeps the station feeds it: enough to last the night
FLOORS = {"first": (1, 4), "fifth": (2, 2), "ninth": (3, 1)}  # bits, and tables a day
PLATES, SUPPER = 6, 2  # a day under the edge, and what one costs
FAVOURS, WOUND = 2, 48
BALLOON = 1  # what a ride costs
STOPS = ("baths", "ninefold", "gardens", "engine", "steps")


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
    brings: tuple[tuple[str, ...], tuple[str, ...]]  # what one may bring, and the other
    run: Callable[..., str]
    differ: bool = False


# ── the state ────────────────────────────────────────────────────────


def fresh(seed: int = 7) -> dict[str, Any]:
    """The city on the morning it is first seen. Everything in it is plain JSON."""
    return {
        "hour": 8,  # since the first midnight
        "seed": seed,
        "water": 34,
        "engine": 46,
        "heading": "north",
        "scrap": 8,
        "pot": 2,
        "seeds": dict.fromkeys(PLANTS, 4),
        "beds": [
            {"plant": "moonbean", "by": "pim", "grown": 9, "wet": 4},
            {"plant": "skyroot", "by": "pim", "grown": 5, "wet": 2},
            None,
            None,
            None,
            None,
        ],
        "loans": {},
        "bags": {},
        "where": {},
        "names": {},
        "lines": [{"who": "oona", "text": "Whoever reads this: it was windy, and I stayed."}],
        "lanterns": 0,
        "suppers": 0,
        "asks": [],
        "next_ask": 1,
        "baskets": [1, 0],  # the day, and how many went down
        **_silver(),
    }


def _silver() -> dict[str, Any]:
    """What the houses of the silver city keep count of."""
    return {
        "tea": 3, "curios": dict.fromkeys(CURIOS, 1), "bought": [1, 0],
        "tubs": [0, 0], "steam": [0, 0], "heat": 5, "larder": 5, "tables": {}, "dined": 0,
        "plates": [1, 0], "storm": 45, "wound": 0, "favours": {}, "letters": [], "passes": [],
        "last": {},  # who last did what, so a refusal can say so
        "field": sky.fresh(),
    }  # fmt: skip


def upgrade(state: Mapping[str, Any]) -> dict[str, Any]:
    """A city that was saved before the silver houses were built, or before it had weather. Nothing
    in it is lost."""
    s = dict(state)
    if "storm" not in s:
        s = copy.deepcopy(s) | _silver()
        for who in s["where"]:
            s["bags"].setdefault(who, {}).setdefault("bit", START)
    if "field" not in s:
        s["field"] = sky.fresh()
    return s


def day(state: Mapping[str, Any]) -> int:
    return int(state["hour"]) // 24 + 1


def clock(state: Mapping[str, Any]) -> str:
    return f"{state['hour'] % 24:02d}:00"


def tick(state: Mapping[str, Any], hours: int = 1) -> dict[str, Any]:
    """The city by itself, an hour at a time."""
    return pass_hours(copy.deepcopy(dict(state)), hours)


def pass_hours(s: dict[str, Any], hours: int) -> dict[str, Any]:
    """The same on a city that is somebody's own already."""
    for _ in range(hours):
        if raining(s):
            s["water"] = min(FULL_WATER, s["water"] + RAIN)
            s["rained"] = s["hour"]  # so nobody has to guess how long it has been dry
        rough = sky.rough(s)
        for bed in s["beds"]:
            if bed and rough == "storm" and bed["grown"] < RIPE:
                bed["grown"] = max(0, bed["grown"] - 1)  # beaten down
            elif bed and bed["wet"] > 0 and not rough:  # nothing grows under snow
                bed["wet"] -= 1
                bed["grown"] = min(RIPE, bed["grown"] + 1)
        if told := sky.pass_hour(s):
            s["spent"] = [s["hour"], told]
        s["hour"] += 1
        s["engine"] = max(0, s["engine"] - 1)
        if s["hour"] % 3 == 0:
            s["scrap"] = min(FULL_SCRAP, s["scrap"] + 1)
        if s["hour"] % 6 == 0:
            s["larder"] = min(FULL_LARDER, s["larder"] + 1)
        # More finds wash up on the edge. In a city that lives, its dealer sees to the shelf.
        if s["hour"] % 24 == 6 and "trade" not in s:
            s["curios"] = {k: min(2, n + 1) for k, n in s["curios"].items()}
        if s["hour"] % 2 == 0:
            s["heat"] = max(0, s["heat"] - 1)
        s["storm"] = max(0, s["storm"] - 1)
        keeper = KEEPER["station"]["id"]
        if (
            s["storm"] < LOW_STORM
            and s["water"] >= CAN
            and citizen_at(keeper, s["hour"]) == "station"
        ):
            s["water"] -= CAN  # the train doesn't stand still for want of a visitor
            s["storm"] += FED
            _did(s, "fed", keeper)
        s["wound"] = max(0, s["wound"] - 1)
        for one in s["asks"]:
            if one["status"] == "open" and s["hour"] - one["hour"] >= OPEN_FOR:
                one["status"] = "lapsed"
    return s


# ── who is where ─────────────────────────────────────────────────────


def where_is(state: Mapping[str, Any], person_id: str) -> str:
    """Where a citizen really is: a place, or a building they went to. In a city whose days nobody
    has lived (``skerry_days``) that is what their card says."""
    if state.get("folk_hour") == state["hour"]:
        return str(state["folk"][person_id]["at"])
    return citizen_at(person_id, state["hour"])


def citizen_at(person_id: str, hour: int) -> str:
    """Where a citizen's card puts them, or ``steps``, where they sleep and can't be talked to."""
    card, h = PERSON[person_id], hour % 24
    if card["start"] <= h < card["end"]:
        return "kitchen" if h == card.get("lunch", 13) else str(card["work"])
    return str(card["after"]) if card["end"] <= h < card["end"] + 2 else "steps"


def here(state: Mapping[str, Any], place: str) -> list[str]:
    """Citizens and visitors at a place now."""
    folk = [p["id"] for p in PEOPLE if where_is(state, p["id"]) == place]
    return folk + [who for who, at in state["where"].items() if at == place]


def name_of(state: Mapping[str, Any], who: str, reader: str = VISITOR) -> str:
    """The person at the screen is "You" only in what they read themselves."""
    if who in PERSON:
        return str(PERSON[who]["name"])
    if who == VISITOR:
        return "You" if reader == VISITOR else "a visitor"
    return str(state["names"].get(who, who))


def _in_line(state: Mapping[str, Any], who: str, reader: str = VISITOR) -> str:
    """The same name in the middle of a sentence."""
    return "you" if (name := name_of(state, who, reader)) == "You" else name


def _first(words: str) -> str:
    return words[:1].upper() + words[1:]


def arrive(state: Mapping[str, Any], who: str, name: str) -> dict[str, Any]:
    """Someone comes up with the lift."""
    if who in PERSON:
        raise TownError("That id belongs to a citizen.")
    s = copy.deepcopy(dict(state))
    s["names"][who] = clean_text(name, "The name", 40)
    s["where"].setdefault(who, "landing")
    if who not in s["bags"]:
        s["bags"][who] = {"bit": START}
        if "trade" in s:
            s["trade"]["up"] += START
    s["loans"].setdefault(who, 0)
    return s


def come_up(state: Mapping[str, Any], who: str, name: str) -> tuple[dict[str, Any], Done]:
    """The first time somebody arrives, with what they bring."""
    s = arrive(state, who, name)
    told = f"{name_of(s, who)} came up to the city with {carried(s, who)}."
    return s, Done(True, s["where"][who], "arrive", told, told, _changes(state, s), (who,))


def _guest(state: Mapping[str, Any], who: str) -> None:
    if who not in state["where"]:
        raise TownError("They haven't come up to the city.", "not_here")


_CALLED = {
    word: p["id"] for p in PLACES for word in (p["id"], p["name"].lower().removeprefix("the "))
}
# The longest first: "the Organ Baths" is one place, and not the baths.
_A_PLACE = re.compile(rf"\b(?:{'|'.join(map(re.escape, sorted(_CALLED, key=len)[::-1]))})\b")


def _named(words: str) -> list[str]:
    """The places somebody named in words of their own."""
    return list(dict.fromkeys(_CALLED[m[0]] for m in _A_PLACE.finditer(words.lower())))


def go(state: Mapping[str, Any], who: str, place: str) -> tuple[dict[str, Any], Done]:
    _guest(state, who)
    named = [place] if place in PLACE else _named(place)
    if len(named) != 1:
        why = f"That names {len(named)} places. Go to one at a time." if named else ""
        return dict(state), Done(
            False, state["where"][who], "go",
            why or f"There is no such place here. There is: {', '.join(PLACE)}.",
        )  # fmt: skip
    place = named[0]
    s, name = copy.deepcopy(dict(state)), PLACE[place]["name"]
    was = s["where"][who]
    if was == place:
        return s, Done(False, place, "go", f"You are at {name} already.")
    s["where"][who] = place
    told = f"{name_of(s, who)} went to {name}."
    return s, Done(True, place, "go", f"You are at {name} now.", told, who=(who,))


# ── bags ─────────────────────────────────────────────────────────────


class _No(Exception):  # noqa: N818 - a refusal in words, not a fault
    pass


def thing(item: str, n: int = 1) -> str:
    """A thing in words."""
    word = PLANTS.get(item, item) if n != 1 or item in PLANTS else item
    if item == "oil":
        return "a flask of oil" if n == 1 else f"{n} flasks of oil"
    if item == "can":
        return "a can of water" if n == 1 else f"{n} cans of water"
    if item == "bit":
        return "a snippbit" if n == 1 else f"{n} snippbits"
    if item in ("jar of thunder", "map of nowhere"):
        first, rest = item.split(" ", 1)
        return f"a {item}" if n == 1 else f"{n} {first}s {rest}"
    if item in PLANTS:
        return f"some {word}" if n == 1 else f"{n} bunches of {word}"
    return f"a {word}" if n == 1 else f"{n} {word}s"


_THINGS = (*PLANTS, *SEEDS, *MAKES, "oil", "can", "bit", *CURIOS)
_SHOWN = {thing(x, n): x for x in _THINGS for n in range(1, PURSE + 1)} | {
    word: plant for plant, word in PLANTS.items()
}


_NUMBERS = (
    "no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven",
    "twelve",
)  # fmt: skip  # up to what a purse holds
_MANY = re.compile(
    r"^(?:(?:an?|the|some|my) )?(?:(?:\d+|"
    + "|".join(_NUMBERS)
    + r") )?(?:(?:bunch|bunches|flasks?) of |silver )?"
)


def item_id(words: str) -> str:
    """The id of a thing somebody named the way :func:`look` shows it."""
    said = " ".join(words.split()).lower()
    if said in _SHOWN:
        return _SHOWN[said]
    # "silver bit" is what it was called once, and somebody may still say so.
    bare = _MANY.sub("", said).removesuffix(" of water").replace("snippbit", "bit")
    return next((x for x in (bare, bare.removesuffix("s")) if x in _THINGS), _SHOWN.get(bare, bare))


def how_many(words: str) -> int:
    """How many of a thing somebody named. No number means one."""
    said = [w for w in words.lower().split() if w not in ("the", "my", "some", "a", "an")][:1]
    if said and said[0].isdecimal():
        return int(said[0][:4])
    return _NUMBERS.index(said[0]) if said and said[0] in _NUMBERS else 1


def carried(state: Mapping[str, Any], who: str) -> str:
    bag = state["bags"].get(who, {})
    return ", ".join(thing(k, n) for k, n in bag.items()) or "nothing"


def _has(s: Mapping[str, Any], who: str, item: str) -> int:
    return int(s["bags"].get(who, {}).get(item, 0))


def _room(item: str) -> int:
    return PURSE if item == "bit" else POCKET


def _put(s: dict[str, Any], who: str, item: str, n: int = 1) -> None:
    have = _has(s, who, item)
    if have + n > _room(item):
        raise _No(f"You can't carry more than {thing(item, _room(item))}.")
    s["bags"].setdefault(who, {})[item] = have + n


def _take(s: dict[str, Any], who: str, item: str, n: int = 1) -> None:
    have = _has(s, who, item)
    if have < n:
        raise _No(f"You need {thing(item, n)} for that, and you have {have or 'none'}.")
    s["bags"][who][item] = have - n
    if have == n:
        del s["bags"][who][item]


def give(state: Mapping[str, Any], who: str, to: str, item: str) -> tuple[dict[str, Any], Done]:
    """One thing from one visitor to another who is at the same place."""

    def run(s: dict[str, Any]) -> tuple[str, str]:
        if to == who or to not in s["where"]:
            raise _No("You can hand things only to another visitor.")
        if s["where"][to] != s["where"][who]:
            raise _No(f"{_first(name_of(s, to, who))} isn't here.")
        one = item_id(item)
        if not _has(s, who, one):
            raise _No(f"You don't carry that. You carry: {carried(s, who)}.")
        n = how_many(item)
        if not n:
            raise _No("Say how many: one or more.")
        have, room = _has(s, who, one), _room(one) - _has(s, to, one)
        if have < n:
            raise _No(f"You have only {thing(one, have)}.")
        if 0 < room < n:
            raise _No(f"{_first(name_of(s, to, who))} has room for only {thing(one, room)}.")
        _take(s, who, one, n)
        try:
            _put(s, to, one, n)
        except _No:
            raise _No(f"{_first(name_of(s, to, who))} can't carry any more of that.") from None
        what = thing(one, n)
        return (
            f"You gave {name_of(s, to, who)} {what}.",
            f"{{who}} gave {_in_line(s, to)} {what}.",
        )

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
    when = (
        ""
        if hour // 24 == s["hour"] // 24
        else " the day before"
        if (hour // 24 == s["hour"] // 24 - 1)
        else f" on day {hour // 24 + 1}"
    )
    return f" {_first(name_of(s, who, reader))} {did} at {hour % 24:02d}:00{when}."


def _send_basket(s: dict[str, Any], who: str, item: str) -> tuple[str, str]:
    if s["baskets"][0] != day(s):
        s["baskets"] = [day(s), 0]
    if s["baskets"][1] >= BASKETS:
        raise _No("The last basket of the day has gone down." + _by(s, who, "basket", "sent it"))
    _take(s, who, item)
    # Oil comes only this way and the engine needs oil, so a weak engine mustn't end the trade.
    by_hand = s["engine"] < LIFTS
    _put(s, who, "oil", 1 if by_hand else 2)
    s["baskets"][1] += 1
    _did(s, "basket", who)
    what = PLANTS[item]
    if by_hand:
        return (
            f"The lift stands still, so the basket went down by hand with your {what}. That is "
            "slow work, and one flask of oil came back.",
            f"{{who}} wound {what} down to Snippville by hand and got a flask of oil back.",
        )
    return (
        f"The basket went down with your {what} and came back with two flasks of oil.",
        f"{{who}} sent {what} down to Snippville and got two flasks of oil back.",
    )


def _fill_can(s: dict[str, Any], who: str) -> tuple[str, str]:
    if s["water"] < CAN:
        raise _No("The cistern is too low. The city has to steer into rain first.")
    _put(s, who, "can")
    s["water"] -= CAN
    return "You filled a can with rainwater.", "{who} filled a can at the cistern."


def _open_channel(s: dict[str, Any], who: str) -> tuple[str, str]:
    beds = [b for b in s["beds"] if b]
    if not beds:
        raise _No(
            "Nothing is planted, so the water would only run off the edge. Plant a seed first."
        )
    if s["water"] < CHANNEL:
        raise _No(
            "There isn't enough water in the cistern to open the channel. A can waters one bed, and "
            "steering the city into rain fills the cistern."
        )
    s["water"] -= CHANNEL
    for bed in beds:
        bed["wet"] = max(bed["wet"], SOAK)
    return (
        "You opened the channel, and water ran down to every planted bed.",
        "{who} opened the channel and watered every planted bed.",
    )


def _plant(s: dict[str, Any], who: str, item: str) -> tuple[str, str]:
    free = next((n for n, b in enumerate(s["beds"]) if b is None), None)
    if free is None:
        them = sorted({name_of(s, b["by"], who) for b in s["beds"]})
        raise _No(f"Every bed is planted, by {' and '.join(them)}. Harvest one first.")
    _take(s, who, item)
    s["beds"][free] = {"plant": SEEDS[item], "by": who, "grown": 0, "wet": 2}
    what = PLANTS[SEEDS[item]]
    return (
        f"You planted {what} in bed {free + 1}. They need water to grow.",
        f"{{who}} planted {what} in the gardens.",
    )


def _water(s: dict[str, Any], who: str) -> tuple[str, str]:
    dry = [b for b in s["beds"] if b and b["grown"] < RIPE]
    if not dry:
        raise _No("No bed needs water right now." + _by(s, who, "watered", "watered one last"))
    _take(s, who, "can")
    _did(s, "watered", who)
    bed = min(dry, key=lambda b: b["wet"])
    bed["wet"] = min(2 * SOAK, bed["wet"] + SOAK)
    what = PLANTS[bed["plant"]]
    return f"You watered the {what}, the driest bed.", f"{{who}} watered the {what}."


def _harvest(s: dict[str, Any], who: str, whose: Iterable[str] | None = None) -> tuple[str, str]:
    ripe = next(
        (
            n for n, b in enumerate(s["beds"])
            if b and b["grown"] >= RIPE and (whose is None or b["by"] in whose)
        ),
        None,
    )  # fmt: skip
    if not any(s["beds"]):
        raise _No("Nothing is planted. Borrow a seed at the Seed Library and plant it here.")
    if ripe is None:
        raise _No("Nothing is ripe yet. Beds grow while they are wet, so water the dry ones.")
    plant = s["beds"][ripe]["plant"]
    _put(s, who, plant, 2)
    _put(s, who, f"{plant} seed", 2)
    s["beds"][ripe] = None
    what = PLANTS[plant]
    return (
        f"You harvested two bunches of {what}, and kept two seeds.",
        f"{{who}} harvested the {what}.",
    )


def _borrow(s: dict[str, Any], who: str, item: str) -> tuple[str, str]:
    # With no seed in any bag or bed nobody could ever bring one back, so the library still lends.
    stuck = not any(s["beds"]) and not any(
        _has(s, w, x) for w in s["bags"] if w not in PERSON for x in SEEDS
    )
    if s["loans"].get(who, 0) >= LOANS and not stuck:
        raise _No("You owe the library too many seeds. Bring some back first.")
    if s["seeds"][SEEDS[item]] < 1:
        raise _No(
            "There are none of those left to lend." + _by(s, who, item, "borrowed the last one")
        )
    _put(s, who, item)
    _did(s, item, who)
    s["seeds"][SEEDS[item]] -= 1
    s["loans"][who] = s["loans"].get(who, 0) + 1
    return f"You borrowed a {item}. The library expects one back.", f"{{who}} borrowed a {item}."


def _return(s: dict[str, Any], who: str, item: str) -> tuple[str, str]:
    _take(s, who, item)
    s["seeds"][SEEDS[item]] += 1
    owed = s["loans"].get(who, 0)
    s["loans"][who] = max(0, owed - 1)
    said = "That is one less to owe." if owed else "You owed nothing, so it is a gift."
    return f"You gave the library a {item}. {said}", f"{{who}} brought a {item} to the library."


def _cook(s: dict[str, Any], who: str, item: str) -> tuple[str, str]:
    if not _has(s, who, "can"):
        raise _No("You need a can of water for soup.")
    _take(s, who, item)
    _take(s, who, "can")
    s["pot"] += 2
    what = PLANTS[item]
    return (
        f"You made soup from {what}. There are two more bowls in the pot for anyone.",
        f"{{who}} cooked soup from {what} for whoever comes by.",
    )


def _eat(s: dict[str, Any], who: str) -> tuple[str, str]:
    if s["pot"] < 1:
        raise _No(
            "The pot is empty. Somebody has to cook." + _by(s, who, "bowl", "had the last bowl")
        )
    s["pot"] -= 1
    _did(s, "bowl", who)
    return "You had a bowl of soup at the long table.", "{who} ate a bowl of soup."


def _make(s: dict[str, Any], who: str, item: str) -> tuple[str, str]:
    if s["scrap"] < MAKES[item]:
        raise _No(
            "There isn't enough scrap for that. More turns up every few hours."
            + (_by(s, who, "scrap", "used the last of it") if not s["scrap"] else "")
        )
    _put(s, who, item)
    _did(s, "scrap", who)
    s["scrap"] -= MAKES[item]
    return f"You made a {item} out of scrap.", f"{{who}} made a {item} at the Cogworks."


def _oil(s: dict[str, Any], who: str) -> tuple[str, str]:
    if s["engine"] >= 100:
        raise _No("The engine runs as well as it can.")
    _take(s, who, "oil")
    s["engine"] = min(100, s["engine"] + 10)
    return "You oiled the engine, and it runs a little better.", "{who} oiled the old engine."


def _read_sky(s: dict[str, Any], who: str) -> tuple[str, str]:
    now, later = rain_lies(s), rain_lies(s, 6)
    text = f"The city is heading {s['heading']}. The rain clouds lie {now}"
    text += ", so it is raining on the city now." if sky.weather(s) == "rain" else "."
    text += f" In six hours they will lie {later}. {sky.in_words(s)}"
    n = sky.rough_within(s, 12)
    if n > 0:
        when = "in an hour" if n == 1 else f"in {n} hours"
        text += f" {_first(sky.coming(s, n))} comes {when}."
    elif n < 0:
        text += " No storm or snow comes in the next twelve hours."
    return f"{text} {sky.crystal(s)}", "{who} read the sky from the Wind House."


def _charge(s: dict[str, Any], who: str, item: str) -> tuple[str, str]:
    field = s["field"]
    if field["charge"] >= sky.FULL_CHARGE:
        raise _No("The Stormglass holds all it can." + _by(s, who, "charged", "charged it"))
    _take(s, who, item)
    field["charge"] = min(sky.FULL_CHARGE, field["charge"] + sky.CHARGES[item])
    _did(s, "charged", who)
    what = thing(item)
    return (
        f"The Stormglass drank the light out of {what}, and burned brighter.",
        f"{{who}} charged the Stormglass with {what}.",
    )


def _raise_field(s: dict[str, Any], who: str) -> tuple[str, str]:
    field = s["field"]
    if field["on"]:
        raise _No("The force field is up already." + _by(s, who, "raised", "raised it"))
    if field["charge"] < sky.HOLDS:
        raise _No(
            "The Stormglass is too dark to hold a field. A flask of oil, a lantern or a jar of "
            "thunder charges it, and so does a clear day."
        )
    field["on"] = True
    _did(s, "raised", who)
    held = f" {sky.in_words(s)}" if sky.weather(s) in sky.ROUGH else ""
    return (
        f"The Stormglass sang one high note, and a force field closed round the whole city.{held}",
        "{who} raised the force field round the city.",
    )


def _lower_field(s: dict[str, Any], who: str) -> tuple[str, str]:
    if not s["field"]["on"]:
        raise _No("The force field is down already." + _by(s, who, "lowered", "lowered it"))
    s["field"]["on"] = False
    _did(s, "lowered", who)
    return (
        f"The field opened from the top like a flower, and was gone. {sky.in_words(s)}",
        "{who} lowered the force field.",
    )


# -- seeing it all from above


def _seen(s: Mapping[str, Any], place: str, who: str) -> str:
    """One place from far off: how it stands, and who can be made out there."""
    them = [_in_line(s, x, who) for x in here(s, place) if x != who]
    folk = f" You can make out {', '.join(them)}." if them and place != "steps" else ""
    return f"{PLACE[place]['name']}: {place_now(s, place)}{folk}"


def _balloon(s: dict[str, Any], who: str) -> tuple[str, str]:
    if rough := sky.rough(s):
        raise _No(f"No balloon goes up in {'a storm' if rough == 'storm' else 'snow'}. It waits for "
                  "better weather, or for the force field.")  # fmt: skip
    _pay(s, who, BALLOON)
    # Another part of the city every hour: the wind turns the basket.
    some = [p["id"] for p in PLACES if p["id"] not in ("landing", "steps", "castle")]
    first = s["hour"] * 5 % len(some)
    below = " ".join(_seen(s, some[(first + n * 4) % len(some)], who) for n in range(4))
    train = "walks over the roofs" if s["storm"] >= RIDE else "stands still on its rails"
    return (
        f"You rose in the basket until the whole city lay under you, with the castle in its cloud "
        f"at the middle. {sky.in_words(s)} The Thunderfoot {train}. {below} Then the balloon "
        "brought you back to The Landing.",
        "{who} went up in a hot-air balloon and saw the whole city from above.",
    )


def _observe(s: dict[str, Any], who: str, item: str) -> tuple[str, str]:
    place = PLACE[item]
    ahead = " ".join(f"In {n} hours: {sky.coming(s, n)}." for n in (3, 6, 12))
    return (
        "The chair on the chain took you out to The Far Observatory. Through the long glass you see "
        f"{_seen(s, item, who)} {place['what']} Then you turn the glass to the sky. "
        f"{sky.in_words(s)} {ahead} The chair brought you back to The Landing.",
        f"{{who}} looked at {place['name']} through the glass of The Far Observatory.",
    )


def _steer(s: dict[str, Any], who: str, item: str) -> tuple[str, str]:
    if s["engine"] < STEERS:
        raise _No(
            "The engine is too weak to turn the city. A flask of oil helps it a little, and two "
            "visitors can wake it."
        )
    if s["heading"] == item:
        raise _No(f"The city is heading {item} already.")
    s["heading"] = item
    rain = " It began to rain on the city." if raining(s) else ""
    return (
        f"You turned the city {item}. The whole floor leaned a little.{rain}",
        f"{{who}} steered the city {item}.{rain}",
    )


def _hang(s: dict[str, Any], who: str, words: str, marks: Iterable[str] = ()) -> tuple[str, str]:
    line = clean_text(words, "The line", LINE)
    if why := filters.unsayable(line):
        raise _No(f"That line can't hang here ({why}). Say it another way.")
    if any(x["who"] == who and x["text"] == line for x in s["lines"]):
        raise _No("That line of yours hangs there already.")
    row = {"who": who, "text": line, "origins": sorted({"town", *marks})}
    s["lines"] = [*s["lines"], row][-MOST_LINES:]
    return "You hung your line on a branch.", f'{{who}} hung a line on the Alder: "{line}"'


def _read(s: dict[str, Any], who: str) -> tuple[str, str]:
    last = [f'{name_of(s, x["who"], who)}: "{x["text"]}"' for x in s["lines"][-5:]]
    return "On the branches: " + " ".join(last), "{who} read the lines on the Alder."


def line_marks(state: Mapping[str, Any]) -> set[str]:
    """Where the words on the tree come from: whoever reads them has these marks too."""
    return {"town", *(o for x in state["lines"] for o in x.get("origins", ()))}


# -- the houses of the silver city


def _pay(s: dict[str, Any], who: str, n: int) -> None:
    have = _has(s, who, "bit")
    if have < n:
        raise _No(
            f"That costs {thing('bit', n)}, and you have {have or 'none'}. The tea house, the "
            "Ninefold Table and the oddments shop pay for what you bring them."
        )
    _take(s, who, "bit", n)
    _chest(s, n)


def _chest(s: dict[str, Any], n: int) -> None:
    """What is paid at a place goes to the city, which pays out of the same chest."""
    if "trade" in s:
        s["trade"]["chest"] += n


def _earn(s: dict[str, Any], who: str, n: int) -> None:
    if "trade" in s and s["trade"]["chest"] < n:
        raise _No("The city's chest is empty today, so nobody can be paid.")
    _put(s, who, "bit", n)
    _chest(s, -n)


def _today(s: dict[str, Any], what: str, now: int, most: int, full: str) -> None:
    """Counts one more against so many a day, or an hour."""
    if s[what][0] != now:
        s[what] = [now, 0]
    if s[what][1] >= most:
        raise _No(full)
    s[what][1] += 1


def _brew(s: dict[str, Any], who: str, item: str) -> tuple[str, str]:
    if s["tea"] + TEA > FULL_TEA:
        raise _No("The pot has no room for three more cups." + _by(s, who, "tea", "brewed last"))
    if not _has(s, who, "can"):
        raise _No("You need a can of water for tea.")
    _take(s, who, item)
    _take(s, who, "can")
    _earn(s, who, 2)
    s["tea"] += TEA
    _did(s, "tea", who)
    what = PLANTS[item]
    return (
        f"You brewed {what} tea, three cups of it, and were paid two snippbits.",
        f"{{who}} brewed {what} tea at the Crooked Teapot.",
    )


def _drink(s: dict[str, Any], who: str) -> tuple[str, str]:
    if s["tea"] < 1:
        raise _No("The teapot is empty." + _by(s, who, "cup", "had the last cup"))
    _pay(s, who, 1)
    s["tea"] -= 1
    _did(s, "cup", who)
    return "You had tea, sitting in a cup.", "{who} had tea at the Crooked Teapot."


def _buy(s: dict[str, Any], who: str, item: str) -> tuple[str, str]:
    if s["curios"][item] < 1:
        raise _No(f"There is no {item} left." + _by(s, who, item, "bought the last one"))
    _pay(s, who, 2)
    _put(s, who, item)
    s["curios"][item] -= 1
    _did(s, item, who)
    return f"You bought {thing(item)} for two snippbits.", f"{{who}} bought {thing(item)}."


def _sell(s: dict[str, Any], who: str, item: str) -> tuple[str, str]:
    _today(
        s,
        "bought",
        day(s),
        BUYS_A_DAY,
        "The shop has bought all it will today." + _by(s, who, "sold", "sold it the last thing"),
    )
    _take(s, who, item)
    _earn(s, who, BUYS[item])
    _did(s, "sold", who)
    paid = thing("bit", BUYS[item])
    return f"You sold a {item} for {paid}.", f"{{who}} sold the shop a {item} for {paid}."


def _read_orrery(s: dict[str, Any], who: str) -> tuple[str, str]:
    if not s["wound"]:
        raise _No(
            "The orrery stands still. Two visitors can wind it: one brings a gear, the "
            "other a flask of oil." + _by(s, who, "wound", "helped to wind it last")
        )
    first = 6 - s["hour"] % 6
    parts = [f"until {(s['hour'] + first) % 24:02d}:00 {rain_lies(s)}"] + [
        f"from {(s['hour'] + first + 6 * n) % 24:02d}:00 {rain_lies(s, first + 6 * n)}"
        for n in range(3)
    ]
    return (
        f"The rings show where the rain clouds lie: {', '.join(parts)}.",
        "{who} read the coming rain from the Grand Orrery.",
    )


def _bathe(s: dict[str, Any], who: str) -> tuple[str, str]:
    if s["water"] < BATH_WATER:
        raise _No("The cistern is too low to fill a pool. The city has to steer into rain first.")
    _today(s, "tubs", s["hour"], TUBS, "Every pool is taken this hour. Come back in the next one.")
    _pay(s, who, 1)
    s["water"] -= BATH_WATER
    return "You lay in warm water until the day felt far off.", "{who} bathed at Moonwater Baths."


def _steam_bath(s: dict[str, Any], who: str) -> tuple[str, str]:
    if s["heat"] < 1:
        raise _No(
            "The boiler is cold. It takes a flask of oil to stoke it."
            + _by(s, who, "stoked", "stoked it last")
        )
    _today(
        s, "steam", s["hour"], SEATS, "Every bench is taken this hour. Come back in the next one."
    )
    _pay(s, who, 1)
    s["heat"] -= 1
    return (
        "You sat in the steam while the pipes breathed over you, low notes first.",
        "{who} took a steam bath at the Organ Baths.",
    )


def _stoke(s: dict[str, Any], who: str) -> tuple[str, str]:
    if s["heat"] + STOKE > FULL_HEAT:
        raise _No("The boiler is hot enough." + _by(s, who, "stoked", "stoked it"))
    _take(s, who, "oil")
    _earn(s, who, 2)
    s["heat"] += STOKE
    _did(s, "stoked", who)
    return (
        "You stoked the boiler, every pipe sighed, and you were paid two snippbits.",
        "{who} stoked the boiler at the Organ Baths.",
    )


def _supply(s: dict[str, Any], who: str, item: str) -> tuple[str, str]:
    if s["larder"] + 2 > FULL_LARDER:
        raise _No("The larder has no room for more." + _by(s, who, "larder", "brought food last"))
    _take(s, who, item)
    _earn(s, who, 2)
    s["larder"] += 2
    _did(s, "larder", who)
    what = PLANTS[item]
    return (
        f"The Ninefold Table bought your {what} for two snippbits.",
        f"{{who}} sold {what} to the Ninefold Table.",
    )


def _table(s: Mapping[str, Any], who: str) -> str:
    """The floor somebody has a table on today, or nothing."""
    floor, when = s["tables"].get(who, ("", 0))
    return str(floor) if when == day(s) else ""


def _book(s: dict[str, Any], who: str, item: str) -> tuple[str, str]:
    if mine := _table(s, who):
        mine = mine.split(",")[0]
        raise _No(f"You booked a table on the {mine} floor today, and it is one a day.")
    if item == "ninth" and who not in s["passes"]:
        raise _No("The ninth floor is for guests the castle knows. Show a letter there first.")
    taken = [
        w for w, (f, when) in s["tables"].items() if when == day(s) and f.split(",")[0] == item
    ]
    if len(taken) >= FLOORS[item][1]:
        them = " and ".join(name_of(s, w, who) for w in taken)
        raise _No(f"The {item} floor is full today: {them} booked it.")
    s["tables"][who] = [item, day(s)]
    cost = thing("bit", FLOORS[item][0])
    return (
        f"You have a table on the {item} floor today. Dinner there costs {cost}.",
        f"{{who}} booked a table on the {item} floor of the Ninefold Table.",
    )


def _dine(s: dict[str, Any], who: str) -> tuple[str, str]:
    floor = _table(s, who)
    if not floor:
        raise _No("You have no table today. Book one first.")
    if floor not in FLOORS:
        raise _No("You had your dinner here today.")
    if s["larder"] < 1:
        raise _No(
            "The larder is empty. Somebody has to bring food."
            + _by(s, who, "plate", "had the last dinner")
        )
    _pay(s, who, FLOORS[floor][0])
    s["larder"] -= 1
    s["dined"] += 1
    _did(s, "plate", who)
    # The booking stays, eaten or not, so nobody takes two tables in a day.
    s["tables"][who] = [f"{floor}, eaten", day(s)]
    return (
        f"You had dinner on the {floor} floor while the city turned round you.",
        f"{{who}} dined on the {floor} floor of the Ninefold Table.",
    )


def _take_supper(s: dict[str, Any], who: str) -> tuple[str, str]:
    _today(
        s,
        "plates",
        day(s),
        PLATES,
        "Every plate has gone out tonight." + _by(s, who, "supper", "had the last one"),
    )
    _pay(s, who, SUPPER)
    _did(s, "supper", who)
    return (
        "You had supper under the edge of the city, with the clouds below your chair.",
        "{who} had supper at the Upside-Down Supper House.",
    )


def _ride(s: dict[str, Any], who: str, item: str) -> tuple[str, str]:
    if s["storm"] < RIDE:
        raise _No(
            "The storm in the jar is too tired to take passengers. A can of water feeds it."
            + _by(s, who, "fed", "fed it last")
        )
    _pay(s, who, 1)
    s["storm"] -= RIDE
    s["where"][who] = item
    name = PLACE[item]["name"]
    return (
        f"You rode over the rooftops on golden legs, and got off at {name}. You are there now.",
        f"{{who}} rode the Thunderfoot to {name}.",
    )


def _feed(s: dict[str, Any], who: str) -> tuple[str, str]:
    if s["storm"] >= FULL_STORM:
        raise _No("The storm has had all it can drink." + _by(s, who, "fed", "fed it"))
    _take(s, who, "can")
    s["storm"] = min(FULL_STORM, s["storm"] + FED)
    _did(s, "fed", who)
    return (
        "You poured the water into the jar. The storm rumbled, and the legs stamped.",
        "{who} fed the storm in the Thunderfoot's jar.",
    )


def _gift(s: dict[str, Any], who: str, item: str) -> tuple[str, str]:
    _take(s, who, item)
    s["favours"][who] = s["favours"].get(who, 0) + (2 if item in CURIOS else 1)
    enough = s["favours"][who] >= FAVOURS and who not in s["letters"]
    more = " You may ask for a letter now." if enough else ""
    return (
        f"Argent Court took {thing(item)} from you with real pleasure.{more}",
        f"{{who}} brought Argent Court {thing(item)}.",
    )


def _letter(s: dict[str, Any], who: str) -> tuple[str, str]:
    if who in s["letters"]:
        raise _No("You have a letter from here already.")
    if s["favours"].get(who, 0) < FAVOURS:
        raise _No("They don't know you well enough yet. Bring a gift: one curio, or food twice.")
    s["letters"] = [*s["letters"], who]
    return (
        "You were given a letter with your name on it. It opens the castle, for you alone.",
        "{who} got a letter to the castle.",
    )


def _show(s: dict[str, Any], who: str) -> tuple[str, str]:
    if who in s["passes"]:
        raise _No("The castle knows you already. You may climb.")
    if who not in s["letters"]:
        raise _No("You have no letter. Argent Court gives them to those it knows.")
    s["passes"] = [*s["passes"], who]
    return (
        "Your letter was read twice, and the gate was opened. The castle knows you now.",
        "{who} showed the letter and walked into Cloudcrown Castle.",
    )


def _climb(s: dict[str, Any], who: str) -> tuple[str, str]:
    if who not in s["passes"]:
        raise _No("Only those the castle knows may climb. Show a letter first.")
    rain = "Rain ran down the gold." if raining(s) else "The air was dry and very bright."
    if sky.weather(s) in sky.ROUGH:
        rain = sky.in_words(s)
    return (
        f"You climbed into the cloud, and out of the top of it. {rain} The whole city lay "
        f"below, heading {s['heading']}.",
        "{who} climbed into the cloud on the castle's tallest tower.",
    )


ACTIONS: dict[str, Action] = {
    "send_basket": Action(
        "Send a basket down", "Trade a bunch of food for two flasks of oil, or one while the lift stands "
        "still.", _send_basket,
        tuple(PLANTS),
    ),
    "fill_can": Action("Fill a can", "Take a can of water from the cistern.", _fill_can),
    "open_channel": Action(
        "Open the channel", "Water every planted bed at once. Takes a lot of water.",
        _open_channel,
    ),
    "plant": Action("Plant a seed", "Put a seed in a free bed.", _plant, tuple(SEEDS)),
    "water": Action("Water a bed", "Use a can of water on the driest bed.", _water),
    "harvest": Action("Harvest", "Take what is ripe: two bunches and two seeds.", _harvest),
    "borrow_seed": Action("Borrow a seed", "Bring one back later.", _borrow, tuple(SEEDS)),
    "return_seed": Action("Bring a seed back", "Pays off what you owe.", _return, tuple(SEEDS)),
    "cook": Action(
        "Cook soup", "One bunch of food and a can of water make two bowls.", _cook, tuple(PLANTS)
    ),
    "eat": Action("Have a bowl", "Eat from the pot.", _eat),
    "make": Action("Make something", "A gear or a lantern, from scrap.", _make, tuple(MAKES)),
    "oil_engine": Action("Oil the engine", "Takes a flask of oil. It runs better.", _oil),
    "read_sky": Action("Read the sky", "Where the rain is now, and in six hours.", _read_sky),
    "steer": Action("Steer the city", "Turn it, for instance into rain.", _steer, HEADINGS),
    "raise_field": Action(
        "Raise the force field", "The Stormglass closes a field round the whole city. It holds off "
        "storms, lightning and snow, lets rain through, and uses the crystal's charge.", _raise_field,
    ),
    "lower_field": Action(
        "Lower the force field", "Saves the crystal's charge.", _lower_field,
    ),
    "charge_crystal": Action(
        "Charge the Stormglass", "With a flask of oil, a lantern, or a jar of thunder, which gives the "
        "most.", _charge, tuple(sky.CHARGES),
    ),
    "balloon_ride": Action(
        "Go up in the balloon", "Costs one snippbit. You see the whole city from above. Not in a storm "
        "or snow, unless the force field is up.", _balloon,
    ),
    "observatory": Action(
        "Look from the observatory", "A chair on a chain takes you to The Far Observatory and back. "
        "Look at one place through its glass, and at the sky.", _observe,
        tuple(p["id"] for p in PLACES if p["id"] != "landing"),
    ),
    "hang_line": Action("Hang a line", "One written sentence for the tree.", _hang, words=True),
    "read_lines": Action("Read the lines", "The last ones people hung.", _read),
    "brew_tea": Action(
        "Brew tea", "One bunch of food and a can of water make three cups. Pays two snippbits.",
        _brew, tuple(PLANTS), kept=True,
    ),
    "drink_tea": Action("Have tea", "Costs one snippbit.", _drink, kept=True),
    "buy_curio": Action("Buy a curio", "Costs two snippbits.", _buy, CURIOS, kept=True),
    "sell_make": Action(
        "Sell something you made", "Pays three snippbits for a gear, two for a lantern.",
        _sell, tuple(BUYS), kept=True,
    ),
    "read_orrery": Action(
        "Read the rings", "Where the rain will be for the next day, while it is wound.",
        _read_orrery,
    ),
    "bathe": Action("Bathe", "Costs one snippbit, and some of the city's water.", _bathe, kept=True),
    "steam_bath": Action("Take a steam bath", "Costs one snippbit.", _steam_bath, kept=True),
    "stoke": Action(
        "Stoke the boiler", "Takes a flask of oil. Pays two snippbits.", _stoke, kept=True
    ),
    "supply_larder": Action(
        "Sell food to the kitchen", "One bunch. Pays two snippbits.", _supply, tuple(PLANTS),
        kept=True,
    ),
    "book_table": Action(
        "Book a table", "For today. The first floor costs one snippbit, the fifth two, the ninth "
        "three. The ninth is only for guests the castle knows.", _book, tuple(FLOORS), kept=True,
    ),
    "dine": Action("Have dinner", "At the table you booked.", _dine, kept=True),
    "take_supper": Action("Have supper", "Costs two snippbits.", _take_supper, kept=True),
    "ride": Action(
        "Ride the Thunderfoot", "Costs one snippbit. It takes you to another place.", _ride, STOPS
    ),
    "feed_storm": Action("Feed the storm", "Takes a can of water.", _feed),
    "bring_gift": Action(
        "Bring a gift", "A curio, or food. They remember who brings what.", _gift,
        (*CURIOS, *PLANTS), kept=True,
    ),
    "ask_letter": Action("Ask for a letter", "It opens the castle to you.", _letter, kept=True),
    "show_letter": Action("Show your letter", "So the castle knows you.", _show, kept=True),
    "climb_tower": Action("Climb into the cloud", "For those the castle knows.", _climb, kept=True),
}  # fmt: skip


def _changes(a: Mapping[str, Any], b: Mapping[str, Any]) -> tuple[tuple[str, Any, Any], ...]:
    """What an action changed in the city, for the record."""

    def look(s: Mapping[str, Any]) -> dict[str, Any]:
        beds = [x for x in s["beds"] if x]

        def held(*items: str) -> int:
            return sum(b.get(x, 0) for b in s["bags"].values() for x in items)

        return {
            "Water": s["water"], "Engine": s["engine"], "Heading": s["heading"],
            "Scrap": s["scrap"], "Bowls of soup": s["pot"], "Beds planted": len(beds),
            "Seeds to lend": sum(s["seeds"].values()), "Lanterns": s["lanterns"],
            "Lines on the tree": len(s["lines"]), "Suppers": s["suppers"], "Cups of tea": s["tea"],
            "Curios in the shop": sum(s["curios"].values()), "Boiler": s["heat"],
            "Larder": s["larder"], "Dinners": s["dined"], "Storm": s["storm"],
            "Orrery wound for": s["wound"], "Castle guests": len(s["passes"]),
            "Snippbits": held("bit"), "Stormglass": s["field"]["charge"],
            "Force field": "up" if s["field"]["on"] else "down", "Food carried": held(*PLANTS), "Oil carried": held("oil"),
            "Cans carried": held("can"), "Seeds carried": held(*SEEDS),
            "Gears carried": held("gear"), "Lanterns carried": held("lantern"),
            "Curios carried": held(*CURIOS), "Hours beds stay wet": sum(b["wet"] for b in beds),
            "Seeds owed": sum(s["loans"].values()), "Favours": sum(s["favours"].values()),
            "Letters": len(s["letters"]),
        }  # fmt: skip

    old, new = look(a), look(b)
    return tuple((k, old[k], new[k]) for k in old if old[k] != new[k])


def _try(
    state: Mapping[str, Any], who: tuple[str, ...], action: str, run: Callable[..., Any]
) -> tuple[dict[str, Any], Done]:
    """Run on a copy. After a refusal nothing has changed."""
    place = state["where"][who[0]]
    s = copy.deepcopy(dict(state))
    try:
        text, told = run(s)
    except (_No, TownError) as why:
        return copy.deepcopy(dict(state)), Done(False, place, action, str(why), who=who)
    told = told.replace("{who}", name_of(s, who[0]))
    return s, Done(True, place, action, text, told, _changes(state, s), who)


def act(
    state: Mapping[str, Any], who: str, action: str, item: str = "", marks: Iterable[str] = ()
) -> tuple[dict[str, Any], Done]:
    """One action at the place someone is at. ``marks``: where the words of a line come from."""
    _guest(state, who)
    place = PLACE[state["where"][who]]

    def run(s: dict[str, Any]) -> Any:
        a = ACTIONS.get(action)
        if a is None or action not in place["actions"]:
            can = ", ".join(place["actions"]) or "nothing"
            raise _No(f"That can't be done at {place['name']}. Here you can: {can}.")
        if a.kept and (why := shut(s, place["id"])):
            raise _No(why)
        if a.words:
            return a.run(s, who, item, marks)
        if not a.items:
            return a.run(s, who)
        one = item if item in a.items else item_id(item)
        if one not in a.items and not set(a.items) & set(_THINGS):
            said = [x for x in a.items if re.search(rf"\b{x}\b", item.lower())]
            if set(a.items) <= set(PLACE):
                said = [x for x in _named(item) if x in a.items]
            if len(said) > 1:
                raise _No(f"That names {len(said)}: {', '.join(said)}. Say just one.")
            one = said[0] if said else one
        if one not in a.items:
            raise _No(f"Say which one: {', '.join(a.items)}.")
        if one in _THINGS and item not in a.items and how_many(item) != 1:
            raise _No(f"One at a time. Say just: {one}.")
        return a.run(s, who, one)

    return _try(state, (who,), action, run)


def shut(state: Mapping[str, Any], place: str) -> str:
    """Why a house is closed now, or nothing. It is open while the one who runs it is there."""
    card = KEEPER.get(place)
    if card is None or where_is(state, card["id"]) == place:
        return ""
    if card["start"] <= state["hour"] % 24 < card["end"]:
        return f"{PLACE[place]['name']} is shut for an hour. {card['name']} is out."
    return (
        f"{PLACE[place]['name']} is shut. {card['name']} is there from {card['start']}:00 to "
        f"{card['end']}:00, and it is {clock(state)}."
    )


# ── what takes two ───────────────────────────────────────────────────


def others(state: Mapping[str, Any], who: str) -> str:
    """The other visitors in words, with their ids and where they are."""
    return ", ".join(
        f"{name_of(state, x)} ({x}), at {PLACE[at]['name']}"
        for x, at in state["where"].items()
        if x not in (who, VISITOR)
    )


def _wake(s: dict[str, Any], a: str, b: str) -> str:
    s["engine"] = min(100, s["engine"] + 45)
    return f"{a} held the brake and {b} turned the crank, and the old engine woke with a deep hum."


def _supper(s: dict[str, Any], a: str, b: str) -> str:
    s["pot"] += 6
    s["suppers"] += 1
    return f"{a} and {b} cooked a supper of two things for the whole table."


def _lanterns(s: dict[str, Any], a: str, b: str) -> str:
    s["lanterns"] += 2
    return f"{a} and {b} hung two lanterns in the Old Alder and lit them together."


def _wind(s: dict[str, Any], a: str, b: str) -> str:
    s["wound"] = WOUND
    return f"{a} and {b} wound the Grand Orrery, and every planet began to move."


def _high_table(s: dict[str, Any], a: str, b: str) -> str:
    s["larder"] -= 2
    s["dined"] += 2
    return f"{a} and {b} shared the one table on the ninth floor, over the whole city."


def _not_now(s: Mapping[str, Any], what: str, two: tuple[str, str], reader: str) -> str:
    """Why these two can't do it now even with what it takes, or nothing. The orrery isn't wound
    while it has long to run. The high table is counted: one a day, and one dinner a guest."""
    if what == "wind_orrery" and s["wound"] > WOUND // 2:
        return "The orrery is still turning, so it doesn't need winding yet."
    if what != "share_high_table":
        return ""
    if why := shut(s, "ninefold"):
        return why
    today = {w: f.split(",")[0] for w, (f, when) in s["tables"].items() if when == day(s)}
    for x in sorted(two, key=lambda x: x != reader):
        if x in today:
            has = "You have" if x == reader else f"{_first(name_of(s, x, reader))} has"
            return f"{has} a dinner booked or eaten here today, and it is one a day."
    if taken := [w for w, floor in today.items() if floor == "ninth"]:
        them = _in_line(s, taken[0], reader)
        return f"The one table on the ninth floor is taken today, by {them}."
    if s["larder"] < 2:
        return "The larder can't feed two. Somebody has to bring food."
    return ""


_FOOD = tuple(PLANTS)
TOGETHER: dict[str, Together] = {
    "wake_engine": Together(
        "Wake the old engine", "One brings a flask of oil, the other a gear.",
        "engine", (("oil",), ("gear",)), _wake,
    ),
    "cook_supper": Together(
        "Cook a supper", "Each brings a bunch of food, and not the same kind.",
        "kitchen", (_FOOD, _FOOD), _supper, differ=True,
    ),
    "light_lanterns": Together(
        "Light the lanterns", "Each brings a lantern.",
        "tree", (("lantern",), ("lantern",)), _lanterns,
    ),
    "wind_orrery": Together(
        "Wind the Grand Orrery", "One brings a gear, the other a flask of oil.",
        "orrery", (("gear",), ("oil",)), _wind,
    ),
    "share_high_table": Together(
        "Share the high table", "Each brings a snippbit. A shared table needs no letter.",
        "ninefold", (("bit",), ("bit",)), _high_table,
    ),
}  # fmt: skip


def _split(s: Mapping[str, Any], what: Together, a: str, b: str) -> tuple[str, str] | None:
    """What each of the two puts in, or None while something is missing."""
    one, other = what.brings
    for left, right in ((one, other), (other, one)):
        for x in left:
            for y in right:
                if _has(s, a, x) and _has(s, b, y) and not (what.differ and x == y):
                    return x, y
    return None


def ask_together(
    state: Mapping[str, Any], who: str, what: str, other: str
) -> tuple[dict[str, Any], Done]:
    """Ask another visitor to do something that takes two. They have to say yes themselves."""

    def run(s: dict[str, Any]) -> tuple[str, str]:
        t = TOGETHER.get(what)
        if t is None:
            raise _No(f"That isn't something for two. There is: {', '.join(TOGETHER)}.")
        if other in (who, VISITOR) or other not in s["where"]:
            them = others(s, who)
            raise _No(  # the person at the screen has no way to say yes
                "Only another visiting agent can say yes to that. "
                + (f"There is {them}." if them else "No other agent is up here now.")
            )
        their, place = _first(name_of(s, other, who)), PLACE[t.place]["name"]
        if what == "wind_orrery" and (why := _not_now(s, what, (who, other), who)):
            raise _No(why)
        for x in s["asks"]:
            if x["status"] != "open" or x["what"] != what:
                continue
            if (x["by"], x["with"]) == (who, other):
                raise _No(f"You already asked. Be at {place}, and wait there for {their}'s yes.")
            if (x["by"], x["with"]) == (other, who):
                raise _No(f"{their} already asked you that. Say yes with join_in, ask {x['id']}.")
        row = {
            "id": s["next_ask"], "what": what, "by": who, "with": other,
            "hour": s["hour"], "status": "open",
        }  # fmt: skip
        s["asks"], s["next_ask"] = [*s["asks"], row][-60:], s["next_ask"] + 1
        return (
            f"You asked {name_of(s, other, who)}. {t.what} You both have to be at {place}, and {name_of(s, other, who)} joins in.",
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
            raise _No("Nobody asked you that.")
        if one["status"] != "open":
            raise _No("That is over.")
        t, by = TOGETHER[one["what"]], one["by"]
        place, their = PLACE[t.place]["name"], _first(name_of(s, by, who))
        if s["where"][who] != t.place:
            raise _No(f"You have to be at {place} for that.")
        if s["where"][by] != t.place:
            raise _No(f"{their} isn't at {place} yet. Wait here: {their} is told that you do.")
        parts = _split(s, t, by, who)
        if parts is None:
            raise _No(f"Something is missing. {t.what}")
        if why := _not_now(s, one["what"], (by, who), who):
            raise _No(why)
        _take(s, by, parts[0])
        _take(s, who, parts[1])
        _chest(s, parts.count("bit"))
        one["status"] = "done"
        told = t.run(s, name_of(s, by), _in_line(s, who))
        if one["what"] == "share_high_table":
            for x in (by, who):
                s["tables"][x] = ["ninth, eaten", day(s)]
            _did(s, "plate", who)
        if one["what"] == "wind_orrery":
            _did(s, "wound", who)
        return f"It worked. {told}", told

    others = (row["by"],) if row and row["by"] != who else ()
    s, done = _try(state, (who, *others), row["what"] if row else "join_in", run)
    return s, done


def open_asks(state: Mapping[str, Any], who: str) -> list[dict[str, Any]]:
    """What others asked this visitor and still wait for."""
    return [x for x in state["asks"] if x["with"] == who and x["status"] == "open"]


# ── the city in words ────────────────────────────────────────────────


def _level(n: float, words: tuple[str, ...]) -> str:
    return words[min(len(words) - 1, int(n * len(words)))]


ACTIONS_KEPT = {p["id"]: any(ACTIONS[a].kept for a in p["actions"]) for p in PLACES}


def _silver_now(s: Mapping[str, Any], place: str) -> str:
    if place == "teapot":
        return "There is tea in the pot." if s["tea"] else "The pot is empty."
    if place == "oddments":
        left = [k for k, n in s["curios"].items() if n]
        return f"On the shelf: {', '.join(left)}." if left else "The shelves are empty."
    if place == "orrery":
        return "The planets are moving." if s["wound"] else "The planets stand still."
    if place == "baths":
        low = s["water"] < BATH_WATER
        return "The pools are empty." if low else "The pools are warm."
    if place == "steamhouse":
        return "The boiler is hot." if s["heat"] else "The boiler is cold."
    if place == "ninefold":
        return "The larder has food in it." if s["larder"] else "The larder is empty."
    if place == "chandelier":
        gone = s["plates"][0] == day(s) and s["plates"][1] >= PLATES
        return "Every plate has gone out today." if gone else "The tables sway a little."
    if place == "station":
        if not s["storm"]:
            why = "" if s["water"] >= CAN else " That takes water, and the cistern is too low."
            return (
                f"The storm in the jar is asleep, and the train stands still until it is fed.{why}"
            )
        how = ("nearly asleep", "drowsy", "lively", "wild")
        return f"The storm in the jar is {_level(s['storm'] / FULL_STORM, how)}."
    if place == "court":
        return "The gates stand open."
    if place == "castle":
        return "Its towers are in the cloud."
    return ""


def place_now(state: Mapping[str, Any], place: str) -> str:
    """How a place stands, without numbers, so nobody can get one wrong."""
    if place == "cistern":
        how = ("nearly dry", "low", "about half full", "nearly full")
        rain = " Rain is coming in." if raining(state) else ""
        return f"The cistern is {_level(state['water'] / FULL_WATER, how)}.{rain}"
    if place == "gardens":
        beds = [b for b in state["beds"] if b]
        ripe = sorted({PLANTS[b["plant"]] for b in beds if b["grown"] >= RIPE})
        dry = sorted({PLANTS[b["plant"]] for b in beds if b["grown"] < RIPE and not b["wet"]})
        fine = sorted({PLANTS[b["plant"]] for b in beds if b["grown"] < RIPE and b["wet"]})
        parts = [
            f"Ripe: {', '.join(ripe)}." if ripe else "Nothing is ripe.",
            f"Too dry to grow: {', '.join(dry)}." if dry else "",
            f"Growing: {', '.join(fine)}." if fine else "",
            "There are free beds." if len(beds) < len(state["beds"]) else "Every bed is planted.",
        ]
        return " ".join(p for p in parts if p)
    if place == "engine":
        how = ("barely turning", "tired and uneven", "steady", "strong")
        return f"The engine is {_level(state['engine'] / 100, how)}."
    if place == "kitchen":
        return "There is soup in the pot." if state["pot"] else "The pot is empty."
    if place == "cogworks":
        n = state["scrap"]
        return "The scrap bins are empty." if n < 1 else "There is scrap to work with."
    if place == "seedhouse":
        left = [PLANTS[k] for k, n in state["seeds"].items() if n]
        return f"Seeds to lend: {', '.join(left)}." if left else "Every seed is lent out."
    if place == "windhouse":
        return f"The city is heading {state['heading']}. {sky.in_words(state)} {sky.crystal(state)}"
    if place == "tree":
        lit = "Lanterns burn in the branches." if state["lanterns"] else "No lantern hangs there."
        return f"Lines of paper turn on the branches. {lit}"
    if words := _silver_now(state, place):
        closed = shut(state, place)
        return f"{words} {closed}".strip() if ACTIONS_KEPT[place] else words
    if place == "landing":
        return (
            "The lift runs."
            if state["engine"] >= LIFTS
            else ("The lift stands still, but a basket can be wound down by hand.")
        )
    return "The houses are quiet."


@dataclass
class Guide:
    """What a visitor sees from where they stand. Written by code."""

    lines: list[str] = field(default_factory=list)

    def __str__(self) -> str:
        return "\n".join(self.lines)


def waiting(state: Mapping[str, Any], who: str) -> list[str]:
    """Who stands ready for something for two, so the two don't walk past each other."""
    out = []
    for x in state["asks"]:
        if x["status"] != "open" or who not in (x["by"], x["with"]):
            continue
        t, asked = TOGETHER[x["what"]], x["by"] == who
        other = x["with"] if asked else x["by"]
        if state["where"].get(other) != t.place:
            continue
        their, place = _first(name_of(state, other, who)), PLACE[t.place]["name"]
        if why := _not_now(state, x["what"], (x["by"], x["with"]), who):
            out.append(f"{their} waits to {t.name.lower()} with you, but it can't be now. {why}")
            continue
        if _split(state, t, x["by"], x["with"]) is None:
            out.append(
                f"{their} is at {place} to {t.name.lower()} with you, but something is missing. "
                f"{t.what} You carry {carried(state, who)}. {their} carries {carried(state, other)}."
            )
            continue
        come = "" if state["where"][who] == t.place else f" Go to {place} and stay there."
        yes = f"{their} can say yes now." if asked else f"Say yes with join_in, ask {x['id']}."
        out.append(f"{their} is at {place}, ready to {t.name.lower()} with you.{come} {yes}")
    return out


def look(state: Mapping[str, Any], who: str) -> str:
    """The place someone is at, who is there, what can be done and what they carry."""
    _guest(state, who)
    at = PLACE[state["where"][who]]
    out = Guide([f"You are at {at['name']}. {at['what']} {place_now(state, at['id'])}"])
    out.lines.append(f"The weather: {sky.in_words(state)} {sky.crystal(state)}")
    folk = [x for x in here(state, at["id"]) if x != who]
    out.lines.append(
        "Here: "
        + (", ".join(f"{name_of(state, x, who)} ({x}, {folk_word(x)})" for x in folk) or "nobody else")
        + "."
    )
    for key in at["actions"]:
        a = ACTIONS[key]
        which = f" Item: {', '.join(a.items)}." if a.items else " Item: your line." * a.words
        out.lines.append(f"- {key}: {a.what}{which}")
    for key in at.get("together", ()):
        out.lines.append(f"- together, {key}: {TOGETHER[key].what}")
    out.lines.append(f"You carry: {carried(state, who)}")
    if them := others(state, who):
        out.lines.append(f"Other visitors, who can do things for two with you: {them}.")
    for x in open_asks(state, who):
        t = TOGETHER[x["what"]]
        out.lines.append(
            f"{name_of(state, x['by'], who)} asked you to {t.name.lower()} together (ask {x['id']}). "
            f"{t.what} At {PLACE[t.place]['name']}."
        )
    return str(out)
