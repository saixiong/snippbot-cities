"""The way of the glim round Anwe, for the rules: a closed loop, and what each part of it gets.

The Thirst drinks the dark water of the Underglow by day and lifts it up the trunk; sun ripens it into glim in the
Thousand Cups. At dusk the highest cup tips (the Kindling): two thirds pour down into the Listening Bowl, one third is
held back to feed the creepers and lifting tendrils through the next day. The Bowl shares the pour into two arms.
Each arm first gives the boughs that are its to feed their share, then runs through its four stations, and both meet at
the Still Heart. What is left, violet and spent, slides over the lip of roots back into the water: the Giving Back.

Glim is counted twice: as a volume of liquid, which never leaves the loop (``books_right``), and as light, which the
stations take out of it one after the other. So the last station of an arm gets what the ones above it left, and a
station whose channel is closed lets the glim by and goes dark itself. Closing an arm darkens its whole side. The
drawing has the same order of runs (``src/laby/glim.ts``); ``labyrinth_stations.json`` hands its stations
over, and a test holds the two lists together. Standard library and this package only.
"""

from __future__ import annotations

from collections.abc import Collection, Mapping
from typing import Any

from . import labyrinth_moods as moods
from . import load_data

# ── the loop, link by link: what can be closed, in the order a drop of glim passes it ──
LINKS: dict[str, str] = {
    "thirst": "The Thirst, where the root mouths drink",
    "ripen": "The Thousand Cups, where sun ripens water into glim",
    "pour": "The Kindling, when the highest cup tips",
    "dawn": "The dawn arm",
    "dusk": "The dusk arm",
    "lift": "The creepers and lifting tendrils, fed from the held third",
    "giving": "The Giving Back, the lip of roots into the Underglow",
}
_STATIONS: dict[str, Any] = load_data("labyrinth_stations")
STATIONS: tuple[tuple[str, str, str], ...] = tuple((s[0], s[1], s[2]) for s in _STATIONS["stations"])
STATION_NAME = {s[0]: s[1] for s in STATIONS}
ARMS: dict[str, tuple[str, ...]] = {
    arm: tuple(s[0] for s in STATIONS if s[2] == arm) for arm in ("dawn", "dusk")
}
# The seven boughs in the drawing's order; the even ones are fed by the dawn arm, the odd ones by the dusk arm, and each
# spills from its tip onto the Great Cap below it.
BOUGHS: tuple[str, ...] = ("firstwater", "song", "elsewhere", "tumble", "barter", "supper", "hands")
BOUGH_ARM = {b: ("dawn" if k % 2 == 0 else "dusk") for k, b in enumerate(BOUGHS)}
CAP_OF = dict(zip(BOUGHS, ("mirror", "drumcap", "gills", "spill", "steeping", "saucer", "ward"), strict=True))
CHANNELS = (*ARMS["dawn"], *ARMS["dusk"], *BOUGHS)  # each can be closed by itself
CLOSABLE = (*LINKS, *CHANNELS)

# ── how much, in units of a cup ──
WATER_MAX = 10_000  # the Underglow holds so much; more spills over the far lip of the sinkhole
RAIN = 45  # an hour of great rain into the water
DRAW = 230  # an hour at noon, healthy roots and clear mouths
RISE_MAX = 600  # the trunk holds so much rising water
RIPEN = 240  # ripened at noon in clear sun
CUPS_MAX = 3000  # three days of glim: the city outlasts a day of rain
HELD = 3  # one part in three is held back at the Kindling
LIFT_NEED = 14  # an hour, for every creeper and lifting tendril of the city
STATION_NEED = 50  # light a day for each station
BOUGH_NEED = 22  # and for each bough, its homes and its cap
GIVE = 4  # one part in four of the spent glim slides back each hour
HUSH_BELOW = 80  # of a hundred: a pour that meets less of the need than this is the Hush
HUSH_HELD = 50  # and so is a held third that feeds less of the next day's lifts than this
NEED = STATION_NEED * len(ARMS["dawn"] + ARMS["dusk"]) + BOUGH_NEED * len(BOUGHS)
POUR_WANT = NEED * 6 // 5  # the cup tips no more than this; the rest waits for a poorer day
HELD_MAX = LIFT_NEED * 36  # the held third has no more room than for a day and a half
COLOURS = ((75, "white-gold"), (45, "turquoise"), (15, "violet"), (0, "dark"))


def fresh() -> dict[str, Any]:
    """A loop that has run for a while: the cups half full, the held third enough for a day, the stations lit."""
    got = dict.fromkeys((*ARMS["dawn"], *ARMS["dusk"]), STATION_NEED) | dict.fromkeys(BOUGHS, BOUGH_NEED)
    colour = dict.fromkeys(got, "white-gold")
    s = {
        "water": 8_000, "rising": 120, "cups": 1_500, "held": LIFT_NEED * 24, "spent": 160,
        "roots": 82, "mouths": 88, "got": got, "colour": colour, "heart": 40, "pour": 720, "met": 100,
        "lift": 100, "hush": False, "hushed": 0, "rained": 0, "spilled": 0,
    }  # fmt: skip
    s["began"] = volume(s)
    return s


def volume(g: Mapping[str, Any]) -> int:
    """All the liquid of the loop, wherever it is."""
    return int(g["water"] + g["rising"] + g["cups"] + g["held"] + g["spent"])


def books_right(g: Mapping[str, Any]) -> bool:
    """Nothing comes into the loop but rain, and nothing leaves it but what spills over the far lip."""
    return volume(g) == g["began"] + g["rained"] - g["spilled"]


def closed(state: Mapping[str, Any]) -> frozenset[str]:
    """What is closed now: by an order (``labyrinth_rooms``), or because a fallen limb lies across a channel."""
    made = (state.get("made") or {}).get("cut") or ()
    return frozenset((*made, *state.get("blocked", {})))


def station_power(state: Mapping[str, Any], x: str, cut: Collection[str] | None = None) -> int:
    """How well a station or a bough is fed today, from 0 to 100: what it got at the last Kindling, unless its channel
    or its arm has been closed since."""
    cut = closed(state) if cut is None else cut
    arm = BOUGH_ARM.get(x) or next(a for a, xs in ARMS.items() if x in xs)
    if x in cut or arm in cut:
        return 0
    need = BOUGH_NEED if x in BOUGH_ARM else STATION_NEED
    return min(100, int(100 * state["glim"]["got"][x] / need))


def lift_power(state: Mapping[str, Any]) -> int:
    """How well the creepers and lifting tendrils go this hour, from 0 to 100."""
    if "lift" in closed(state):
        return 0
    return int(state["glim"]["lift"])


def power(state: Mapping[str, Any], x: str) -> int:
    """Of any machine: ``lift`` for the creepers and tendrils, a station, or a bough."""
    return lift_power(state) if x == "lift" else station_power(state, x)


def _pour(g: dict[str, Any], cut: Collection[str]) -> None:
    """The Kindling: the highest cup tips, and the light runs down both arms."""
    whole = g["cups"]
    if "pour" in cut or whole <= 0:
        # The cup that doesn't tip keeps its glim; nothing comes down tonight.
        g["got"] = dict.fromkeys(g["got"], 0)
        g["colour"] = dict.fromkeys(g["colour"], "dark")
        g["pour"], g["heart"], g["met"] = 0, 0, 0
        return
    keep = min(whole // HELD, max(0, HELD_MAX - g["held"]))
    poured = min(whole - whole // HELD, POUR_WANT)
    g["cups"], g["held"] = whole - keep - poured, g["held"] + keep
    g["pour"], g["spent"] = poured, g["spent"] + poured  # the volume all comes down to the Heart in the end
    left_at_heart = 0
    for arm, stations in ARMS.items():
        light = poured // 2 if arm == "dawn" else poured - poured // 2
        start = max(1, light)
        boughs = [b for b in BOUGHS if BOUGH_ARM[b] == arm]
        for x in (*boughs, *stations):
            need = BOUGH_NEED if x in BOUGH_ARM else STATION_NEED
            g["colour"][x] = next(c for most, c in COLOURS if light * 100 >= most * start) if light else "dark"
            if arm in cut or x in cut:
                g["got"][x] = 0  # the closed channel lets it by
                continue
            got = min(light, need)
            g["got"][x], light = got, light - got
        if arm not in cut:
            left_at_heart += light
    g["heart"] = left_at_heart
    g["met"] = min(100, 100 * sum(g["got"].values()) // NEED)


def hour(state: dict[str, Any]) -> None:
    """One hour of the loop, after the clock has moved on. Changes ``state['glim']`` in place."""
    g, h, cut = state["glim"], state["hour"] % 24, closed(state)
    sun = moods.sun(state)
    if moods.raining(state):
        g["water"] += RAIN
        g["rained"] += RAIN
        g["mouths"] = max(0, g["mouths"] - 0.25)  # rain washes silt into the root mouths
    # 1. The Thirst, while the sun pulls.
    if "thirst" not in cut and sun > 0:
        drink = DRAW * g["roots"] * g["mouths"] * sun / 10_000
        drink = int(min(drink, g["water"] - 1000, RISE_MAX - g["rising"]))
        if drink > 0:
            g["water"] -= drink
            g["rising"] += drink
    # 2. The Thousand Cups ripen it.
    if "ripen" not in cut and sun > 0:
        ripe = int(min(g["rising"], RIPEN * sun, CUPS_MAX - g["cups"]))
        g["rising"] -= ripe
        g["cups"] += ripe
    # 3. The held third feeds the creepers and lifting tendrils; spent, it runs on down.
    if "lift" in cut:
        g["lift"] = 0
    else:
        use = min(g["held"], LIFT_NEED)
        g["held"] -= use
        g["spent"] += use
        g["lift"] = 100 * use // LIFT_NEED
    # 4. The Kindling.
    if h == moods.DUSK:
        _pour(g, cut)
        hush = g["met"] < HUSH_BELOW or g["held"] < LIFT_NEED * 24 * HUSH_HELD // 100
        g["hush"] = hush
    if g["hush"]:
        g["hushed"] += 1
    # 5. The Giving Back.
    if "giving" not in cut and g["spent"] > 0:
        back = max(1, g["spent"] // GIVE) if g["spent"] > 3 else g["spent"]
        g["spent"] -= back
        g["water"] += back
    if g["water"] > WATER_MAX:
        g["spilled"] += g["water"] - WATER_MAX
        g["water"] = WATER_MAX


def follow(state: Mapping[str, Any], arm: str = "dawn") -> list[str]:
    """The way of one drop round the loop, from the dark water up and back to it, down one arm. It ends where something
    is closed; a whole loop ends with ``underglow`` again."""
    cut = closed(state)
    way = ["underglow"]
    for link, then in (("thirst", "trunk"), ("ripen", "cups"), ("pour", "bowl"), (arm, f"{arm} arm")):
        if link in cut:
            return way
        way.append(then)
    for b in (b for b in BOUGHS if BOUGH_ARM[b] == arm):
        way.append(f"past {b}")
    for x in ARMS[arm]:
        way.append(x if x not in cut else f"past {x}")
    way.append("heart")
    if "giving" in cut:
        return way
    return [*way, "lip", "underglow"]


def whole_loop(state: Mapping[str, Any]) -> bool:
    return all(follow(state, arm)[-1] == "underglow" and len(follow(state, arm)) > 2 for arm in ARMS)


def hushed(state: Mapping[str, Any]) -> bool:
    return bool(state["glim"]["hush"])


def colour(state: Mapping[str, Any], x: str) -> str:
    """The colour of the glim as it reaches a station or bough at the Kindling: white-gold, turquoise, violet, dark."""
    if station_power(state, x) == 0:
        return "dark"
    return str(state["glim"]["colour"][x])


def shown(state: Mapping[str, Any]) -> dict[str, Any]:
    """What the drawing needs of the loop: how strongly each part glows, and what is closed."""
    g, cut = state["glim"], closed(state)
    return {
        "water": g["water"], "rising": g["rising"], "cups": g["cups"], "held": g["held"], "spent": g["spent"],
        "pour": g["pour"], "met": g["met"], "heart": g["heart"], "roots": round(g["roots"]),
        "mouths": round(g["mouths"]), "hush": g["hush"], "lift": lift_power(state),
        "power": {x: station_power(state, x, cut) for x in CHANNELS},
        "colour": {x: colour(state, x) for x in CHANNELS}, "closed": sorted(cut),
        "blocked": sorted(state.get("blocked", {})), "loop": whole_loop(state),
    }  # fmt: skip
