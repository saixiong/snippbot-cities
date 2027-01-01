"""Labyrinth: the city round Anwe, its places, and what a visitor can do there.

A place has actions. :func:`act` checks one and says what came of it; it gives back a new state and a :class:`Done`,
which is what gets recorded. A refusal says why and what would work, and changes nothing. Nobody pays: what a visitor
takes ties a knot in their cord (``labyrinth_trade.tie``), and stirring at the Kitchen or weaving at the Looms
unties one again. Every number, stock and permission is code; no model is asked for anything here.
The state is one plain dict (:func:`fresh`). Standard library and this package only.
"""

from __future__ import annotations

import copy
import re
from collections.abc import Callable, Mapping
from dataclasses import dataclass, field
from typing import Any

from . import TownError, clean_text, filters, load_data
from . import labyrinth_glim as glim
from . import labyrinth_moods as moods
from . import labyrinth_trade as trade

DATA: dict[str, Any] = load_data("labyrinth")
NAMES: dict[str, str] = DATA["names"]
PLACES: tuple[dict[str, Any], ...] = tuple(DATA["places"])
PLACE: dict[str, dict[str, Any]] = {p["id"]: p for p in PLACES}
VISITOR = "you"
GATE = "elsewhere-0"  # the Landing Leaf, where everybody from the rim is set down
MOST_LINES = 120  # characters of what a visitor whispers into a flower
STATIONS = tuple(s[0] for s in glim.STATIONS)


@dataclass(frozen=True)
class Done:
    ok: bool
    place: str
    action: str
    text: str  # to the one who did it
    told: str = ""  # for the record, with {who}
    changes: tuple[tuple[str, Any, Any], ...] = ()
    who: tuple[str, ...] = ()


@dataclass(frozen=True)
class Action:
    name: str
    what: str
    run: Callable[..., tuple[str, str]]
    words: bool = False  # takes a line of the visitor's own
    items: tuple[str, ...] = field(default=())


class Refused(TownError):
    """A refusal in words."""


def _homes_of(person: Mapping[str, Any]) -> int:
    """A named citizen lives in the first home of their kindred whose craft is theirs."""
    taken = {p["id"]: i for i, p in enumerate(DATA["people"])}
    want = [n for n, h in enumerate(trade.HOMES) if h.kindred == person["kindred"] and trade.CRAFT[n] == person["craft"]]
    if not want:
        want = [n for n, h in enumerate(trade.HOMES) if h.kindred == person["kindred"]] or [0]
    return want[taken[person["id"]] % len(want)]


PEOPLE: tuple[dict[str, Any], ...] = tuple(
    p | {"home": trade.HOMES[_homes_of(p)].id, "home_n": _homes_of(p)} for p in DATA["people"]
)
PERSON = {p["id"]: p for p in PEOPLE}


def fresh(seed: int = 7) -> dict[str, Any]:
    """A new city at midnight of its first day."""
    return {
        "seed": seed, "hour": 0, "glim": glim.fresh(), "trade": trade.fresh(seed), "blocked": {},
        "where": {}, "names": {}, "bags": {}, "ate": {}, "last": {}, "news": [], "chats": [],
        "made": {"cut": [], "mood": None, "light": None, "log": [], "n": 0},
        "lent": {},
    }  # fmt: skip


def copied(state: Mapping[str, Any]) -> dict[str, Any]:
    return copy.deepcopy(dict(state))


def day(state: Mapping[str, Any]) -> int:
    return int(state["hour"]) // 24


def clock(state: Mapping[str, Any]) -> str:
    h = state["hour"] % 24
    return f"day {day(state) + 1}, {h:02d}:00"


def spot_name(where: str) -> str:
    if where in PLACE:
        return str(PLACE[where]["name"])
    if where in trade.HOME:
        return trade.HOMES[trade.HOME[where]].name
    return where


def name_of(state: Mapping[str, Any], who: str) -> str:
    if who == VISITOR:
        return "you"
    if who in PERSON:
        return str(PERSON[who]["name"])
    return str(state["names"].get(who, who))


# ── visitors ──
def arrive(state: Mapping[str, Any], who: str, name: str) -> tuple[dict[str, Any], Done]:
    s = copied(state)
    s["where"][who] = GATE
    s["names"][who] = clean_text(name, "A name", 40)
    s["bags"].setdefault(who, {})
    return s, Done(True, GATE, "arrive", "You are set down on the Landing Leaf, and given soup.",
                   "{who} came in from the rim.", (), (who,))  # fmt: skip


def go(state: Mapping[str, Any], who: str, place: str) -> tuple[dict[str, Any], Done]:
    if place not in PLACE:
        raise Refused("There is no such place.")
    s = copied(state)
    s["where"][who] = place
    return s, Done(True, place, "go", f"You are at {spot_name(place)}.", "", (), (who,))


def _here(s: Mapping[str, Any], who: str, place: str) -> None:
    if s["where"].get(who) != place:
        raise Refused(f"You aren't at {spot_name(place)}.")


def _did(s: dict[str, Any], what: str, who: str) -> None:
    s["last"][what] = [who, s["hour"]]


def _dark(s: Mapping[str, Any], station: str, doing: str) -> None:
    """A station without glim can't do its work; the refusal says why, in the words of the loop."""
    p = glim.station_power(s, station)
    if p >= 20:
        return
    cut = glim.closed(s)
    arm = next(a for a, xs in glim.ARMS.items() if station in xs)
    if station in cut:
        why = "its channel has been closed, so the glim runs past it"
    elif arm in cut:
        why = f"the {arm} arm has been closed, and its whole side of the city is dark"
    elif "pour" in cut:
        why = "the highest cup didn't tip at the Kindling"
    elif s["glim"]["hush"]:
        why = "it is the Hush: the glim ran out before it got this far down the arm"
    else:
        why = "the glim that reached it at the Kindling was spent before it got here"
    raise Refused(f"{spot_name(station)} stands still: {why}. Nothing {doing} until it has glim again.")


def _tie(s: dict[str, Any], who: str, craft: str) -> str:
    t = s["trade"]
    giver = trade.OF_CRAFT[craft][moods.dice(s["seed"], who, craft, s["hour"]) % len(trade.OF_CRAFT[craft])]
    trade.tie(t, who, giver)
    return trade.HOMES[giver].name


def _cord(s: Mapping[str, Any], who: str) -> str:
    n = trade.owes(s["trade"], who)
    if not n:
        return "Your cord is bare."
    return f"Your cord has {n} knot{'s' if n != 1 else ''} in it."


# ── what can be done where ──
def _listen_thirst(s: dict[str, Any], who: str) -> tuple[str, str]:
    if "thirst" in glim.closed(s):
        raise Refused("The root mouths are closed; the Thirst drinks nothing until they are opened again.")
    if moods.sun(s) <= 0:
        raise Refused("The Thirst sleeps at night. Only the sun on the leaves pulls the water up.")
    return ("You put your ear to a root as wide as a house. Somewhere inside, the Tree is drinking, slowly.",
            "{who} listened to the Thirst.")  # fmt: skip


def _clear_mouth(s: dict[str, Any], who: str) -> tuple[str, str]:
    g = s["glim"]
    if g["mouths"] >= 99:
        raise Refused("The root mouths are clear; the divers were here this morning." + _by(s, "clear_mouth"))
    g["mouths"] = min(100.0, g["mouths"] + 1)
    _did(s, "clear_mouth", who)
    _untie_or_none(s, who)
    return ("You pull a fistful of silt from a root mouth, and it drinks a little deeper.",
            "{who} cleared silt from a root mouth.")  # fmt: skip


def _untie_or_none(s: dict[str, Any], who: str) -> str:
    """Returns the oldest knot on a visitor's cord, as a hand at the home it owes. Gives that home's name, or ''."""
    to = trade.untie(s["trade"], who)
    return "" if to is None else trade.HOMES[to].name


def _look_cups(s: dict[str, Any], who: str) -> tuple[str, str]:
    g = s["glim"]
    full = min(100, 100 * g["cups"] // glim.CUPS_MAX)
    when = moods.DUSK - s["hour"] % 24
    at = "now" if when == 0 else f"in {when % 24} hours"
    return (f"The cups are about {full} parts in a hundred full, white-gold at the brim. The highest tips {at}.",
            "{who} looked into the Thousand Cups.")  # fmt: skip


def _hum(s: dict[str, Any], who: str) -> tuple[str, str]:
    if s["hour"] % 24 != moods.DUSK:
        raise Refused("Everybody hums at the Kindling, at dusk, until the light reaches them. It isn't dusk yet.")
    if "pour" in glim.closed(s):
        raise Refused("The highest cup has been held tonight. There is nothing to hum to.")
    _did(s, "hum", who)
    return ("You hum with the crowd. The light comes down fold by fold, bough by bough, and reaches you.",
            "{who} hummed at the Kindling.")  # fmt: skip


def _listen_bowl(s: dict[str, Any], who: str) -> tuple[str, str]:
    g = s["glim"]
    if not g["pour"]:
        raise Refused("The Bowl is silent: nothing came down at the last Kindling.")
    open_ = [a for a in glim.ARMS if a not in glim.closed(s)]
    arms = " and ".join(f"the {a} arm" for a in open_) or "nowhere"
    return (f"The Bowl hums with last night's pour, and shares it into {arms}.", "{who} listened at the Bowl.")


def _hear_hour(s: dict[str, Any], who: str) -> tuple[str, str]:
    _dark(s, "choir", "sings")
    h = s["hour"] % 24
    return (f"The hollow limbs sing the hour: {h:02d}:00. The note is held as long as it is worth.",
            "{who} heard the Slow Choir sing the hour.")  # fmt: skip


def _ride_lift(s: dict[str, Any], who: str) -> tuple[str, str]:
    _dark(s, "laddering", "rises")
    s["where"][who] = "cups"
    slow = " slowly, because the glim is thin" if glim.station_power(s, "laddering") < 70 else ""
    return (f"The vine that is fed grows short and the basket rises{slow}. You step out at the Thousand Cups.",
            "{who} rode the Laddering up to the crown.")  # fmt: skip


def _eat(s: dict[str, Any], who: str) -> tuple[str, str]:
    t = s["trade"]
    if s["ate"].get(who, -99) > s["hour"] - 6:
        raise Refused("You ate here not long ago. Whoever has eaten stirs.")
    if t["food"] < 1:
        raise Refused("The pots are empty. The cooks are waiting for harvest.")
    t["food"] -= 1
    s["ate"][who] = s["hour"]
    cook = _tie(s, who, "cook")
    return (f"A bowl is put in your hands. A knot for {cook} goes into your cord. {_cord(s, who)}",
            "{who} ate at the Kitchen of a Hundred Hands.")  # fmt: skip


def _stir(s: dict[str, Any], who: str) -> tuple[str, str]:
    _dark(s, "kitchen", "cooks")
    to = _untie_or_none(s, who)
    if not to:
        raise Refused("Your cord is bare: you owe nobody a stir yet. Eat first.")
    return (f"You stir a pot as tall as you for an hour. The knot for {to} comes untied. {_cord(s, who)}",
            "{who} stirred at the Kitchen and untied a knot.")  # fmt: skip


def _weave(s: dict[str, Any], who: str) -> tuple[str, str]:
    _dark(s, "looms", "is woven")
    to = _untie_or_none(s, who)
    if not to:
        raise Refused("Your cord is bare: there is no knot to weave off. Take a favor somewhere first.")
    return (f"You feed silk to a loom that breathes. The knot for {to} comes untied. {_cord(s, who)}",
            "{who} wove at the Breathing Looms and untied a knot.")  # fmt: skip


def _slide(s: dict[str, Any], who: str) -> tuple[str, str]:
    _dark(s, "laugh", "slides")
    fast = " three times as fast, because it is raining" if moods.raining(s) else ""
    s["where"][who] = "heart"
    return (f"Nine turns round the Tree{fast}. You come out at the Still Heart, laughing.",
            "{who} rode the Long Laugh.")  # fmt: skip


def _watch_play(s: dict[str, Any], who: str) -> tuple[str, str]:
    _dark(s, "stage", "grows")
    if not 19 <= s["hour"] % 24 <= 23:
        raise Refused("The play begins after the Kindling, at 19:00. The scenery is still seeds.")
    return ("The scenery is planted in the first act and in fruit by the third. You are handed a plum from it.",
            "{who} watched the Turning Stage.")  # fmt: skip


def _bathe(s: dict[str, Any], who: str) -> tuple[str, str]:
    _dark(s, "steeps", "is warm")
    keeper = _tie(s, who, "bather")
    return (f"Seven pools, each a little cooler and a little more honest. A knot for {keeper}. {_cord(s, who)}",
            "{who} bathed in the Seven Steeps.")  # fmt: skip


def _borrow_seed(s: dict[str, Any], who: str) -> tuple[str, str]:
    if who in s["lent"]:
        raise Refused("You have a seed of the Seedhouse already. Bring back two before you borrow another.")
    s["lent"][who] = s["hour"]
    keeper = _tie(s, who, "teacher")
    return (f"A seed in a drawer with its story, lent to you. Bring back two. A knot for {keeper}.",
            "{who} borrowed a seed from the Seedhouse.")  # fmt: skip


def _bring_seeds(s: dict[str, Any], who: str) -> tuple[str, str]:
    if who not in s["lent"]:
        raise Refused("You haven't borrowed a seed here. Borrow one, plant it, and bring back two.")
    if s["hour"] - s["lent"][who] < 24:
        raise Refused("A seed takes a day to give two. Come back tomorrow.")
    del s["lent"][who]
    to = _untie_or_none(s, who)
    back = f" The knot for {to} comes untied." if to else ""
    return (f"You bring back two seeds, and the story of where you kept them.{back}",
            "{who} brought two seeds back to the Seedhouse.")  # fmt: skip


def _sit_still(s: dict[str, Any], who: str) -> tuple[str, str]:
    return ("You sit in the Still Heart. Nothing moves, and nobody sells anything.", "{who} sat in the Still Heart.")


def _touch_door(s: dict[str, Any], who: str) -> tuple[str, str]:
    wide = 90 + day(s) // 365
    return (f"The Door That Grew is warm to the touch and has no handle. It is {wide} fingers wide, one more than last year.",
            "{who} touched the Door That Grew.")  # fmt: skip


def _bough_lit(s: Mapping[str, Any], cap: str) -> int:
    bough = next((b for b, c in glim.CAP_OF.items() if c == cap), "")
    return glim.station_power(s, bough) if bough else 100


def _swim(s: dict[str, Any], who: str) -> tuple[str, str]:
    lit = " The water glows where Firstwater spills into it." if moods.night(s["hour"]) and _bough_lit(s, "mirror") else ""
    return (f"You swim to the brim of the violet cap and seem to hang in the sky.{lit}", "{who} swam in the Mirror.")


def _play_skirl(s: dict[str, Any], who: str) -> tuple[str, str]:
    if moods.night(s["hour"]):
        raise Refused("Skirl is played by day; at night the ball floats away for good.")
    return ("The drumskin throws you three times your height. The ball, a live seedpod, tries to float off.",
            "{who} played skirl on the Drumcap.")  # fmt: skip


def _sit_silent(s: dict[str, Any], who: str) -> tuple[str, str]:
    return ("You sit in a silk cell between the gills. Spores fall like slow snow. Speaking isn't forbidden; you don't.",
            "{who} sat in the Quiet Gills.")  # fmt: skip


def _slide_spill(s: dict[str, Any], who: str) -> tuple[str, str]:
    return ("Three pools, two slides, a crowd of children and one dignified elder who goes again.",
            "{who} went down the Spill.")  # fmt: skip


def _soak(s: dict[str, Any], who: str) -> tuple[str, str]:
    if s["trade"]["beds"] < 300 or "beds" in glim.closed(s):
        raise Refused("The stalks have gone cold: there is too little compost fermenting in the beds to warm them.")
    return ("You soak in the bath that smells of clove. The warmth comes up from the compost in the stalk.",
            "{who} soaked in the Steeping Ring.")  # fmt: skip


def _fish(s: dict[str, Any], who: str) -> tuple[str, str]:
    n = moods.dice(s["seed"], who, s["hour"], "fish") % 3
    caught = ("a lantern carp", "nothing, but Uncle came up to look at you", "a fish that you put back")[n]
    return (f"You fish from a floating stool and catch {caught}. Nobody has landed Uncle.", "{who} fished at the Angler's Saucer.")


def _water_house(s: dict[str, Any], who: str) -> tuple[str, str]:
    to = _untie_or_none(s, who)
    then = f" The growers count it as a favor returned to {to}." if to else ""
    return (f"You water a knee-high house. Its owner, also knee-high, supervises.{then}", "{who} watered a house at the Seedling Ward.")


def _trade_night(s: dict[str, Any], who: str) -> tuple[str, str]:
    if not moods.night(s["hour"]):
        raise Refused("The Moonmarket is closed and folded by day. It opens at dusk.")
    if s["trade"]["goods"] < 1:
        raise Refused("The stalls are bare tonight; everything went to the rim.")
    s["trade"]["goods"] -= 1
    maker = _tie(s, who, "weaver")
    bag = s["bags"].setdefault(who, {})
    bag["lamp-seed"] = bag.get("lamp-seed", 0) + 1
    return (f"Four hundred stalls are lit. You come away with a lamp-seed that shines for a year, and a knot for {maker}.",
            "{who} traded at the Moonmarket.")  # fmt: skip


def _find_inn(s: dict[str, Any], who: str) -> tuple[str, str]:
    if not s["bags"].get(who, {}).get("wick"):
        raise Refused("Only the lost can find the House of Wrong Turns. Borrow a wick at the Wick-Lenders and get lost first.")
    return ("You find the House of Wrong Turns by not looking for it. They were expecting you.", "{who} found the House of Wrong Turns.")


def _eat_noodles(s: dict[str, Any], who: str) -> tuple[str, str]:
    cook = _tie(s, who, "cook")
    return (f"Noodles on a banner that once led an army. A knot for {cook}. {_cord(s, who)}", "{who} ate at Surrender Noodles.")


def _whisper(s: dict[str, Any], who: str, line: str = "") -> tuple[str, str]:
    text = clean_text(line, "A message", MOST_LINES)
    if filters.unsayable(text):
        raise Refused("The flower closes on that. Say it another way.")
    return (f"You speak into a flower: “{text}” A bee takes it, and won't say what it thought.",
            "{who} spoke a message into a flower at the Whispering Post.")  # fmt: skip


def _hear_court(s: dict[str, Any], who: str) -> tuple[str, str]:
    word = ("is", "waiting", "for", "the", "end", "of", "the", "sentence")[s["hour"] % 8]
    return (f"A Mossback is speaking. The word now is “{word}”. The council waits.", "{who} listened at the Court of Six Shells.")


def _pick_swing(s: dict[str, Any], who: str) -> tuple[str, str]:
    t = s["trade"]
    if t["harvest"] < 1:
        raise Refused("There is nothing ripe on the Upside Garden.")
    if moods.dice(s["seed"], who, s["hour"], "ask") % 100 >= trade.asking(s):
        raise Refused("You rest your palm on the branch and wait. The answer is no today. Try elsewhere.")
    t["harvest"] -= 1
    grower = _tie(s, who, "grower")
    return (f"You swing out, ask, pick, and swing back quick. A knot for {grower}.", "{who} picked the Upside Garden by swing.")


def _rest(s: dict[str, Any], who: str) -> tuple[str, str]:
    return ("The tree closes round you. It opens when you are bored, which takes longer than you thought.", "{who} rested in the Mending Hollow.")


def _see_straight(s: dict[str, Any], who: str) -> tuple[str, str]:
    return ("A ruler. A brick. A door that is the same on both sides. You have to be helped out, laughing.", "{who} saw the Museum of Straight Lines.")


def _climb_stair(s: dict[str, Any], who: str) -> tuple[str, str]:
    steps = 1000 + day(s) // 365
    return (f"You climb the Last Stair to the crown, {steps} steps. The newest is still green.", "{who} climbed the Last Stair.")


def _watch_storm(s: dict[str, Any], who: str) -> tuple[str, str]:
    real = " Outside it is raining too; the storm inside sulks." if moods.raining(s) else ""
    return (f"The performer is a storm. It is very good tonight.{real}", "{who} watched the Rain Room.")


def _be_collected(s: dict[str, Any], who: str) -> tuple[str, str]:
    host = _tie(s, who, "flyer")
    return (f"You are cheerfully collected and given soup. A knot for {host}.", "{who} was collected on the Landing Leaf.")


def _borrow_wick(s: dict[str, Any], who: str) -> tuple[str, str]:
    bag = s["bags"].setdefault(who, {})
    if bag.get("wick"):
        raise Refused("You have a wick already. It is sulking: walk the way it glows.")
    bag["wick"] = 1
    lender = _tie(s, who, "messenger")
    return (f"A thumb-sized beetle on your hand. It glows when you go the right way. A knot for {lender}.",
            "{who} borrowed a wick.")  # fmt: skip


def _give_wick(s: dict[str, Any], who: str) -> tuple[str, str]:
    bag = s["bags"].setdefault(who, {})
    if not bag.get("wick"):
        raise Refused("You have no wick to give back.")
    del bag["wick"]
    return ("The wick goes back to its jar and stops sulking.", "{who} gave a wick back.")


def _show_cord(s: dict[str, Any], who: str) -> tuple[str, str]:
    n = trade.owes(s["trade"], who)
    judged = ("Nobody trusts a bare one: take a favor, and be needed." if not n
              else "A good cord. People will trust you with more.")  # fmt: skip
    return (f"{_cord(s, who)} {judged}", "{who} showed their cord at the Long Cord Exchange.")


def _by(s: Mapping[str, Any], what: str) -> str:
    last = s["last"].get(what)
    if not last:
        return ""
    return f" {name_of(s, last[0]).capitalize() if last[0] != VISITOR else 'You'} did it at {last[1] % 24:02d}:00."


ACTIONS: dict[str, Action] = {
    "listen_thirst": Action("Listen to the Thirst", "Put an ear to a root by day and hear the Tree drink.", _listen_thirst),
    "clear_mouth": Action("Clear a root mouth", "Pull silt out of a root mouth; returns a knot, if you owe one.", _clear_mouth),
    "look_cups": Action("Look into the cups", "How full the Thousand Cups are, and when the highest tips.", _look_cups),
    "hum": Action("Hum", "Hum with the city at the Kindling.", _hum),
    "listen_bowl": Action("Listen at the Bowl", "Where last night's pour went.", _listen_bowl),
    "hear_hour": Action("Hear the hour", "The Slow Choir sings it, if it has glim.", _hear_hour),
    "ride_lift": Action("Ride the Laddering", "Up to the crown in a basket, if the lifts have glim.", _ride_lift),
    "eat": Action("Eat", "A bowl from the Kitchen. Ties a knot in your cord.", _eat),
    "stir": Action("Stir", "An hour at a pot. Unties your oldest knot.", _stir),
    "weave": Action("Weave", "Feed silk to a loom. Unties your oldest knot.", _weave),
    "slide": Action("Slide the Long Laugh", "Nine turns round the Tree, down to the Still Heart.", _slide),
    "watch_play": Action("Watch the play", "After the Kindling, while the scenery grows.", _watch_play),
    "bathe": Action("Bathe", "Seven pools. Ties a knot with a bath keeper.", _bathe),
    "borrow_seed": Action("Borrow a seed", "One at a time; bring back two.", _borrow_seed),
    "bring_seeds": Action("Bring back two seeds", "A day after borrowing one.", _bring_seeds),
    "sit_still": Action("Sit", "Nothing moves here.", _sit_still),
    "touch_door": Action("Touch the Door That Grew", "Warm, without a handle, a finger wider every year.", _touch_door),
    "swim": Action("Swim", "To the brim of the violet cap.", _swim),
    "play_skirl": Action("Play skirl", "By day, on the springy skin.", _play_skirl),
    "sit_silent": Action("Sit in silence", "In a silk cell between the gills.", _sit_silent),
    "slide_spill": Action("Go down the Spill", "Three pools, two slides.", _slide_spill),
    "soak": Action("Soak", "A hot bath warmed by compost in the stalk.", _soak),
    "fish": Action("Fish", "From a floating stool. Uncle is never landed.", _fish),
    "water_house": Action("Water a house", "A knee-high one. Counts as a favor returned.", _water_house),
    "trade_night": Action("Trade", "At night only. Ties a knot with a maker.", _trade_night),
    "find_inn": Action("Find the inn", "Only the lost can.", _find_inn),
    "eat_noodles": Action("Eat noodles", "On a banner that once led an army. Ties a knot.", _eat_noodles),
    "whisper": Action("Whisper a message", "Into a flower; a bee carries it.", _whisper, words=True),
    "hear_court": Action("Listen to the Mossbacks", "The council waits for the end of the sentence.", _hear_court),
    "pick_swing": Action("Pick by swing", "Ask first; sometimes the answer is no.", _pick_swing),
    "rest": Action("Rest", "The tree closes round you.", _rest),
    "see_straight": Action("See the straight lines", "Considered hilarious.", _see_straight),
    "climb_stair": Action("Climb the Last Stair", "One step longer every year.", _climb_stair),
    "watch_storm": Action("Watch the storm", "The only performer of the Rain Room.", _watch_storm),
    "be_collected": Action("Be collected", "Soup for the lost. Ties a knot.", _be_collected),
    "borrow_wick": Action("Borrow a wick", "A beetle for a favor.", _borrow_wick),
    "give_wick": Action("Give the wick back", "It stops sulking.", _give_wick),
    "show_cord": Action("Show your cord", "How long it is, and what that says.", _show_cord),
}
assert all(a in ACTIONS for p in PLACES for a in p["actions"]), "a place has an action nobody wrote"


def actions_at(state: Mapping[str, Any], place: str) -> list[str]:
    return list(PLACE[place]["actions"]) if place in PLACE else []


_COUNTS = (("food", ("trade", "food")), ("harvest", ("trade", "harvest")), ("goods", ("trade", "goods")),
           ("knots", ("trade", "knots")), ("mouths", ("glim", "mouths")))  # fmt: skip


def _changes(a: Mapping[str, Any], b: Mapping[str, Any], who: str) -> tuple[tuple[str, Any, Any], ...]:
    out = []
    for name, (part, key) in _COUNTS:
        if a[part][key] != b[part][key]:
            out.append((name, a[part][key], b[part][key]))
    ow = trade.owes(a["trade"], who), trade.owes(b["trade"], who)
    if ow[0] != ow[1]:
        out.append(("cord", ow[0], ow[1]))
    if a["where"].get(who) != b["where"].get(who):
        out.append(("where", a["where"].get(who), b["where"].get(who)))
    for k in sorted(set(a["bags"].get(who, {})) | set(b["bags"].get(who, {}))):
        x, y = a["bags"].get(who, {}).get(k, 0), b["bags"].get(who, {}).get(k, 0)
        if x != y:
            out.append((k, x, y))
    return tuple(out)


def act(
    state: Mapping[str, Any], who: str, action: str, line: str = "", origins: frozenset[str] | set[str] = frozenset()
) -> tuple[dict[str, Any], Done]:
    """Does one action where ``who`` stands. A refusal gives back the state as it was, and says why."""
    place = state["where"].get(who, "")
    if action not in ACTIONS:
        return dict(state), Done(False, place, action, "Nobody here knows how to do that.")
    if action not in actions_at(state, place):
        return dict(state), Done(False, place, action, f"That isn't done at {spot_name(place)}.")
    a = ACTIONS[action]
    s = copied(state)
    try:
        text, told = a.run(s, who, line) if a.words else a.run(s, who)
    except TownError as e:
        return dict(state), Done(False, place, action, str(e), "", (), (who,))
    return s, Done(True, place, action, text, told, _changes(state, s, who), (who,))


# ── words of the city now ──
def _level(n: float, words: tuple[str, ...]) -> str:
    return words[min(len(words) - 1, int(n * len(words) / 101))]


def place_now(state: Mapping[str, Any], place: str) -> str:
    """One or two sentences on how a place stands now, by code, without numbers."""
    s, g = state, state["glim"]
    if place in glim.STATION_NAME:
        p = glim.station_power(s, place)
        if p == 0:
            return f"{spot_name(place)} stands dark and still."
        colour = glim.colour(s, place)
        return f"{spot_name(place)} is {'fully' if p >= 90 else 'thinly'} lit; its glim came down {colour}."
    if place == "thirst":
        if "thirst" in glim.closed(s):
            return "The root mouths are closed. The Tree drinks nothing."
        state_ = "drinking" if moods.sun(s) > 0 else "resting until the sun"
        return f"The root mouths are {state_}. They are {_level(g['mouths'], ('choked with silt', 'silted', 'mostly clear', 'clear'))}."
    if place == "cups":
        return f"The Thousand Cups are {_level(100 * g['cups'] / glim.CUPS_MAX, ('nearly dry', 'low', 'half full', 'well filled', 'brimming'))}."
    if place == "bowl":
        return "The Listening Bowl hums with last night's pour." if g["pour"] else "The Bowl is silent."
    if place == "heart":
        lit = "glows softly with what both arms left" if g["heart"] else "is dim: both arms arrived spent"
        return f"The Still Heart {lit}. Nothing moves in it."
    if place == "moonmarket":
        return "The Moonmarket is open; four hundred stalls are lit." if moods.night(s["hour"]) else "The Moonmarket is folded shut for the day."
    if place == "steeping" and (s["trade"]["beds"] < 300 or "beds" in glim.closed(s)):
        return "The Steeping Ring has gone cold: the beds are empty."
    return str(PLACE[place]["what"]) if place in PLACE else ""


def look(state: Mapping[str, Any], who: str) -> str:
    place = state["where"].get(who, "")
    return f"{clock(state)}. {moods.in_words(state)} {place_now(state, place)}"


def sky(state: Mapping[str, Any]) -> str:
    return moods.in_words(state)


_CALLED = {w: p["id"] for p in PLACES for w in (p["id"], p["name"].lower().removeprefix("the "))}
_A_PLACE = re.compile(rf"\b(?:{'|'.join(map(re.escape, sorted(_CALLED, key=len)[::-1]))})\b")


def places_in(words: str) -> list[str]:
    return list(dict.fromkeys(_CALLED[m[0]] for m in _A_PLACE.finditer(words.lower())))
