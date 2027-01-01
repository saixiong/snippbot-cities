"""What a visitor can do in Zionnel, and what can be made different in it.

:func:`act` checks one action at a place and gives a new state and a :class:`Done`; a refusal gives the old state and
says why and what would work. :func:`change` is the only way in for an ordered change (from the page or its chat):
cutting and mending a link of the chain, the canyon's mood for some hours, the light the city is drawn in, and undo.
Every order is checked here, whoever sends it. Standard library and this package only.
"""

from __future__ import annotations

from collections.abc import Callable, Mapping
from dataclasses import dataclass
from typing import Any

from . import TownError, clean_text, known_keys
from . import zionnel as z
from . import zionnel_folk as folk
from . import zionnel_sky as sky

VISITOR = "you"
ARRIVE_WITH = 12  # shell coins on a string
LINE = 140
UNDO = 40  # orders kept to take back
MOOD_HOURS = 48


@dataclass(frozen=True)
class Done:
    ok: bool
    place: str
    action: str
    text: str
    told: str = ""
    changes: tuple[tuple[str, Any, Any], ...] = ()
    who: tuple[str, ...] = ()


@dataclass(frozen=True)
class Action:
    name: str
    what: str
    run: Callable[..., tuple[str, str]]
    words: bool = False


class No(Exception):  # noqa: N818 - a refusal in words
    pass


def _bag(s: dict[str, Any], who: str) -> dict[str, int]:
    return s["bags"].setdefault(who, {})  # type: ignore[no-any-return]


def _once(s: dict[str, Any], who: str, what: str, why: str) -> None:
    last = s["last"].get(f"{what}:{who}")
    if last is not None and last // 24 == z.day(s):
        raise No(why)
    s["last"][f"{what}:{who}"] = s["hour"]


def _pay(s: dict[str, Any], who: str, n: int, to: str) -> None:
    bag = _bag(s, who)
    if bag.get("coin", 0) < n:
        raise No(f"That takes {n} shell coins, and you have {bag.get('coin', 0)}.")
    bag["coin"] -= n
    s["purses"][to] += n


def _earn(s: dict[str, Any], who: str, n: int, frm: str) -> int:
    n = min(n, s["purses"][frm])
    s["purses"][frm] -= n
    bag = _bag(s, who)
    bag["coin"] = bag.get("coin", 0) + n
    return n


def _on_shift(s: Mapping[str, Any], stop: str) -> bool:
    return z.hands(s, z.STOP[stop]["job"]) > 0


def _climb(s: dict[str, Any], who: str) -> tuple[str, str]:
    if sky.mood(s) == "gale":
        raise No("Nobody climbs the Wild Ledges in a gale. Wait for the wind to drop.")
    if not _on_shift(s, "ledges"):
        raise No("The climbers go up between five and noon. Come back then.")
    _once(s, who, "climb", "You climbed today already. The birds want to see a face only once a day.")
    keep = -(-s["laid"][-1] // 3)
    n = max(0, min(3, s["wild"] - keep, z._room(s, "ledges", "eggs")))  # noqa: SLF001
    if not n:
        raise No("The nests hold only the third the law leaves them. The climbers came down with empty baskets.")
    s["wild"] -= n
    z._add(s, "ledges", "eggs", n)  # noqa: SLF001
    paid = _earn(s, who, 1, "exchange")
    return (f"You climbed barefoot, left a shiny thing on the gift shelf and waited. The birds let you near, and you"
            f" brought down {n} eggs in a padded basket{' and a coin for it' if paid else ''}.",
            f"{{who}} climbed the Wild Ledges and brought down {n} eggs.")  # fmt: skip


def _listen(s: dict[str, Any], who: str) -> tuple[str, str]:
    box = s["stops"]["listening"]
    if not box.get("eggs"):
        raise No("No egg waits in the silent cave just now. The baskets come up from the Wild Ledges.")
    quick = (s["quick_carry"] + z.QUICK) >= 100
    return ("You pressed an ear to the shell. " + ("Something moved in it, small and sure: a quick egg. It goes home"
            " to its nest today." if quick else "Nothing, like a closed door: a still egg. It goes on to the"
            " Candling Tower."), "{who} listened to an egg at the Listening House.")  # fmt: skip


def _candle(s: dict[str, Any], who: str) -> tuple[str, str]:
    box = s["stops"]["candling"]
    if not _on_shift(s, "candling") or not box.get("still"):
        raise No("No egg is in the light now. The candlers turn eggs from eight to five.")
    kinds = [b for b in z.BIRDS if s["birds"][b]]
    egg = z.EGGS[z.BIRDS[kinds[s["hour"] % len(kinds)]][1]]["name"]
    return (f"An {egg.lower()} turned in the phoenix's light, and its yolk's shadow stood ten stories high on the"
            " cliff opposite, storms and all. The whole city judged it good.",
            "{who} watched the candling.")  # fmt: skip


def _bid(s: dict[str, Any], who: str) -> tuple[str, str]:
    box = s["stops"]["exchange"]
    if not _on_shift(s, "exchange"):
        raise No("The Shell Exchange sits from ten to four, in total silence.")
    if not box.get("candled"):
        raise No("No candled egg is on the floor. The candlers send them down the cable.")
    p = z.price(s)
    _pay(s, who, p, "exchange")
    z._move(s, "exchange", "chest", p // z.TAX)  # noqa: SLF001
    box["candled"] -= 1
    bag = _bag(s, who)
    bag["egg"] = bag.get("egg", 0) + 1
    return (f"You raised one eyebrow and held it. Nobody sneezed. A still egg is yours for {p} shell coins.",
            "{who} bought an egg at the Shell Exchange by eyebrow.")  # fmt: skip


def _crack(s: dict[str, Any], who: str) -> tuple[str, str]:
    bag = _bag(s, who)
    if not bag.get("egg"):
        raise No("You have no egg to crack. Buy one at the Shell Exchange.")
    if not _on_shift(s, "kitchens"):
        raise No("No one cracks an egg alone, and the kitchens are empty between shifts. Come back from five.")
    bag["egg"] -= 1
    bag["shell"] = bag.get("shell", 0) + 1
    return ("A cook put two hands on the egg beside yours, and you cracked it together. It fed the bench, and you"
            " kept the shell.", "{who} cracked an egg at the Thousand-Crack Kitchens with a cook.")  # fmt: skip


def _sit(s: dict[str, Any], who: str) -> tuple[str, str]:
    table = s["stops"]["table"]
    if not table.get("plates"):
        raise No("The Long Table is bare until the Slow Pans send more. There is a seat for you all the same.")
    _once(s, who, "sit", "You ate at the Long Table today. They'll keep your seat for tomorrow.")
    table["plates"] -= 1
    return ("A stranger always has a seat. Somebody passed you a plate of omelette that had cooked since noon, and"
            " tugged your lifeline twice: glad you came.", "{who} ate at the Long Table.")  # fmt: skip


def _potion(s: dict[str, Any], who: str) -> tuple[str, str]:
    steps = s["stops"]["steps"]
    if not _on_shift(s, "steps"):
        raise No("The Apothecary Steps open from nine to five.")
    if not steps.get("potions"):
        raise No("Every shelf on the Steps is empty. The Kettlery sends its brews down the cable.")
    _pay(s, who, z.POTION, "clever")
    steps["potions"] -= 1
    bag = _bag(s, who)
    bag["potion"] = bag.get("potion", 0) + 1
    return (f"Wick's cousin corked a bottle of something green for {z.POTION} shell coins. Read the label twice.",
            "{who} bought a potion on the Apothecary Steps.")  # fmt: skip


def _volunteer(s: dict[str, Any], who: str) -> tuple[str, str]:
    if not _on_shift(s, "spells"):
        raise No("The House of Unfinished Spells tests from ten to six.")
    _once(s, who, "volunteer", "One trial a day. The waiver says so, in small letters.")
    paid = _earn(s, who, 3, "clever")
    return (f"You signed the waiver, they tied a rope round your waist, and for a minute your hair stood up and you"
            f" spoke in rhymes. They paid {paid} shell coins.",
            "{who} volunteered at the House of Unfinished Spells.")  # fmt: skip


def _sell_shell(s: dict[str, Any], who: str) -> tuple[str, str]:
    bag = _bag(s, who)
    if not bag.get("shell"):
        raise No("You carry no shell. Crack an egg at the kitchens with a cook, and keep the shell.")
    if not z._room(s, "shellworks", "shell"):  # noqa: SLF001
        raise No("The Shellworks' racks are full. Its cutters are behind.")
    bag["shell"] -= 1
    z._add(s, "shellworks", "shell", 1)  # noqa: SLF001
    paid = _earn(s, who, 1, "chest")
    return (f"The Shellworks took your shell{' for a coin' if paid else ''}. It will be coin, glaze or dust by"
            " evening.", "{who} brought a shell to the Shellworks.")  # fmt: skip


def _drum(s: dict[str, Any], who: str, line: str) -> tuple[str, str]:
    said = clean_text(line, "What you drum", LINE)
    return (f"You drummed it out with your feet on Old Vermeil, and the news crossed the city faster than any"
            f" flyer: “{said}”", f"{{who}} drummed news across Old Vermeil: “{said}”")


def _press(s: dict[str, Any], who: str) -> tuple[str, str]:
    return (f"You pressed your thumb to a cable, as the old people do every morning. {z.slack_words(s)}",
            "{who} pressed a thumb to a cable on Old Vermeil.")


def _ferries(s: dict[str, Any], who: str) -> tuple[str, str]:
    if not z.working(s, "ferries"):
        raise No("No skydray has come in: the ferries have stopped.")
    if sky.mood(s) == "gale":
        raise No("The skydrays wait out the gale on far mesas.")
    return ("A skydray came in low over the Apron, its long cabin swinging, and riggers unloaded rope from Labyrinth"
            " and crates of crystal lenses.", "{who} watched the ferries on the Apron.")  # fmt: skip


def _seat(s: dict[str, Any], who: str) -> tuple[str, str]:
    _pay(s, who, 2, "chest")
    return ("Two coins bought a seat in the Guest's skull. Teams on dragons raced in one eye socket and out the"
            " other after a burning ball, and the whole bone hummed.", "{who} bought a seat in the Skull.")


def _hatchlings(s: dict[str, Any], who: str) -> tuple[str, str]:
    due = sum(n for _, n in s["hatching"])
    return (f"In the Warm Halls under the Hush the baskets are warm. {'Many quick eggs' if due > 300 else 'Some quick eggs' if due else 'No quick eggs'}"
            " wait to hatch in their own nests.", "{who} visited the Warm Halls.")  # fmt: skip


def _poise(s: dict[str, Any], who: str) -> tuple[str, str]:
    if not z.hands(s, "poise"):
        raise No("The poise-keepers walk from six in the morning to ten at night.")
    return ("A poise-keeper read the plumb line, wrote in the Book of Weights and rolled one barrel a hand's width to"
            " the west. The Hesitation stayed where it was.", "{who} watched the poise-keepers at the Hesitation.")


ACTIONS: dict[str, Action] = {
    "climb": Action("Climb to the nests", "Barefoot, with a gift. Brings down a few eggs if the law allows.", _climb),
    "listen": Action("Listen to an egg", "Press an ear to a shell: quick or still.", _listen),
    "watch_candling": Action("Watch the candling", "An egg in the phoenix's light.", _candle),
    "bid": Action("Bid by eyebrow", "Buy one still egg for shell coins. Do not sneeze.", _bid),
    "crack": Action("Crack your egg", "With a cook: no one cracks an egg alone.", _crack),
    "sit": Action("Sit at the Long Table", "A stranger always has a seat.", _sit),
    "buy_potion": Action("Buy a potion", f"{z.POTION} shell coins.", _potion),
    "volunteer": Action("Volunteer for a trial", "Sign the waiver; they pay three coins.", _volunteer),
    "sell_shell": Action("Bring a shell", "The Shellworks pays a coin.", _sell_shell),
    "drum_talk": Action("Drum the news", "Every footstep is a drumbeat.", _drum, words=True),
    "press_cable": Action("Press a thumb to a cable", "Feel for the Slack.", _press),
    "watch_ferries": Action("Watch the ferries", "Skydrays with long cabins.", _ferries),
    "buy_seat": Action("Buy a seat in the Skull", "Two coins.", _seat),
    "visit_hatchlings": Action("Visit the Warm Halls", "Quick eggs waiting to hatch.", _hatchlings),
    "watch_poise": Action("Watch the poise-keepers", "Plumb lines and ballast.", _poise),
}
AT: dict[str, tuple[str, ...]] = {
    "ledges": ("climb",), "listening": ("listen",), "candling": ("watch_candling",), "exchange": ("bid",),
    "kitchens": ("crack",), "table": ("sit",), "steps": ("buy_potion",), "spells": ("volunteer",),
    "shellworks": ("sell_shell",), "pans": (), "kettlery": (),
} | {p["id"]: tuple(p["actions"]) for p in folk.PLACES}  # fmt: skip


def actions_at(place: str) -> tuple[str, ...]:
    return AT.get(place, ())


def arrive(state: Mapping[str, Any], who: str, name: str) -> tuple[dict[str, Any], Done]:
    s = z.copied(state)
    if who in s["where"]:
        return s, Done(False, s["where"][who], "arrive", "You are in the city already.")
    s["where"][who] = "vermeil"
    s["names"][who] = clean_text(name, "A name", 40)
    s["bags"][who] = {"coin": ARRIVE_WITH}
    s["books"]["up"] += ARRIVE_WITH
    return s, Done(True, "vermeil", "arrive", "You arrived on Old Vermeil with a string of twelve shell coins.",
                   "{who} arrived on Old Vermeil.", who=(who,))  # fmt: skip


def go(state: Mapping[str, Any], who: str, place: str) -> tuple[dict[str, Any], Done]:
    s = z.copied(state)
    if who not in s["where"]:
        return s, Done(False, "", "go", "You aren't in the city.")
    if not folk.known(place):
        return s, Done(False, s["where"][who], "go", "There is no such place.")
    s["where"][who] = place
    return s, Done(True, place, "go", f"You went to {folk.name_of(place)}.", who=(who,))


def act(state: Mapping[str, Any], who: str, action: str, words: str = "") -> tuple[dict[str, Any], Done]:
    """One action where ``who`` stands. The old state on a refusal."""
    if who not in state["where"]:
        return z.copied(state), Done(False, "", action, "You aren't in the city.")
    place = state["where"][who]
    if action not in actions_at(place):
        can = ", ".join(ACTIONS[a].name.lower() for a in actions_at(place)) or "nothing but look"
        return z.copied(state), Done(False, place, action, f"That can't be done here. Here you can {can}.")
    s = z.copied(state)
    a = ACTIONS[action]
    try:
        text, told = a.run(s, who, words) if a.words else a.run(s, who)
    except (No, TownError) as e:
        return z.copied(state), Done(False, place, action, str(e))
    if not z.books_right(s):  # pragma: no cover - would be a fault in an action
        raise AssertionError(f"{action} lost coins")
    name = s["names"].get(who, who)
    return s, Done(True, place, action, text, told.replace("{who}", name), _changes(state, s), (who,))


def _changes(a: Mapping[str, Any], b: Mapping[str, Any]) -> tuple[tuple[str, Any, Any], ...]:
    out = []
    for stop in z.STOP:
        for k in set(a["stops"][stop]) | set(b["stops"][stop]):
            x, y = a["stops"][stop].get(k, 0), b["stops"][stop].get(k, 0)
            if x != y and k not in ("frac", "lens_carry"):
                out.append((f"{stop}.{k}", x, y))
    for p in z.PURSES:
        if a["purses"][p] != b["purses"][p]:
            out.append((f"purse.{p}", a["purses"][p], b["purses"][p]))
    if a["wild"] != b["wild"]:
        out.append(("wild", a["wild"], b["wild"]))
    return tuple(out)


# ── ordered changes ──────────────────────────────────────────────────
ORDERS: dict[str, tuple[str, ...]] = {
    "cut": ("where",), "mend": ("where",), "mood": ("mood", "hours"), "light": ("hour",), "undo": (),
}
HOURS = {"dawn": 6, "morning": 9, "noon": 12, "afternoon": 15, "dusk": 19, "sunset": 19, "evening": 20,
         "night": 23, "midnight": 0}  # fmt: skip
_MOOD_ALSO = {"wind": "gale", "storm": "gale", "fog": "high_fog", "high fog": "high_fog", "calm": "still",
              "ashfall": "ash", "ash-fall": "ash", "lightning": "lightning", "dry lightning": "lightning",
              "bare": "baring", "low fog": "baring"}  # fmt: skip


def link_of(words: str) -> str:
    """A link of the chain by id or name: a cable (``ledges-listening``, or the stop it leaves), a service, a skin."""
    w = words.strip().lower().removeprefix("the ")
    if w in z.LEG or w in z.SERVICES:
        return w
    for k, v in z.SERVICES.items():
        if v["name"].lower().removeprefix("the ") == w or k.rstrip("s") == w.rstrip("s"):
            return k
    found = folk.find(words)
    if found in z.SKIN:
        return found
    if found in z.STOP:  # the cable that leaves it
        return next(g["id"] for g in z.LEGS if g["from"] == found)
    raise TownError(f"There is no link called {words.strip()[:40]!r}. Cut or mend a cable of the eggline (named by"
                    " the stop it leaves, such as the Candling Tower), a skin, or one of: "
                    + ", ".join(v["name"].lower() for v in z.SERVICES.values()) + ".")  # fmt: skip


def _hour_of(raw: str) -> int | None:
    w = raw.strip().lower()
    if w == "own":
        return None
    if w in HOURS:
        return HOURS[w]
    if w.isdigit() and 0 <= int(w) <= 24:
        return int(w) % 24
    raise TownError("An hour is 0 to 24, or dawn, noon, dusk, night, or own for the city's own hour.")


def change(state: Mapping[str, Any], order: Any) -> tuple[dict[str, Any], str]:
    """One ordered change, checked; or a TownError with the reason and what would work."""
    if not isinstance(order, dict):
        raise TownError("An order is a list of named fields.")
    do = order.get("do")
    if do not in ORDERS:
        raise TownError(f"Unknown order. Known: {', '.join(ORDERS)}.")
    known_keys(order, {"do", *ORDERS[do]}, "The order")
    s = z.copied(state)
    made = s["made"]
    log = made.setdefault("log", [])
    if do == "undo":
        if not log:
            raise TownError("There is nothing to take back.")
        last = log.pop()
        return _undo(s, last), f"Taken back: {last['text']}"
    if do in ("cut", "mend"):
        link = link_of(clean_text(str(order.get("where", "")), "Where", 60))
        if do == "cut" and z.is_cut(s, link) and link not in z.SKIN:
            raise TownError("It is cut already.")
        if do == "mend" and not z.is_cut(s, link):
            raise TownError("It is whole already.")
        was = _snapshot(s, link)
        s = z.cut(s, link) if do == "cut" else z.mend(s, link)
        text = _link_text(link, do)
        entry = {"do": do, "link": link, "was": was, "text": text}
    elif do == "mood":
        raw = clean_text(str(order.get("mood", "")), "The mood", 30).lower()
        kind = _MOOD_ALSO.get(raw, raw.replace(" ", "_"))
        if kind == "own":
            if not made.get("mood"):
                raise TownError("The canyon keeps its own moods already.")
            entry = {"do": "mood", "was": made.get("mood"), "text": "The canyon went back to its own moods."}
            made.pop("mood", None)
        else:
            if kind not in sky.KINDS:
                raise TownError(f"Unknown mood. Known: {', '.join(sky.KINDS)}, or own.")
            hours = order.get("hours", 6)
            try:
                hours = int(str(hours).strip())
            except ValueError as e:
                raise TownError("Hours is a whole number from 1 to 48.") from e
            if not 1 <= hours <= MOOD_HOURS:
                raise TownError("Hours is a whole number from 1 to 48.")
            entry = {"do": "mood", "was": made.get("mood"), "text": f"{z.MOODS[kind]} For {hours} hours."}
            made["mood"] = {"is": kind, "from": s["hour"], "until": s["hour"] + hours}
    else:
        hour = _hour_of(str(order.get("hour", "")))
        if hour is None and "light" not in made:
            raise TownError("The city is lit by its own hour already.")
        entry = {"do": "light", "was": made.get("light"),
                 "text": "Lit by the city's own hour again." if hour is None else
                 f"The city is drawn as at {hour:02d}:00; its clock goes on as it was."}  # fmt: skip
        if hour is None:
            made.pop("light", None)
        else:
            made["light"] = hour
    log = s["made"].setdefault("log", [])  # of the new state: cutting made a copy
    log.append(entry)
    del log[:-UNDO]
    return s, str(entry["text"])


def _snapshot(s: Mapping[str, Any], link: str) -> Any:
    if link in z.LEG:
        return dict(s["legs"][link])
    if link in z.SERVICES:
        return s["services"][link]
    i = z.SKIN[link]
    return {"i": i, "skins": [list(x) for x in s["skins"][max(0, i - 1): i + 2]]}


def _undo(s: dict[str, Any], last: Mapping[str, Any]) -> dict[str, Any]:
    if last["do"] in ("cut", "mend"):
        link, was = last["link"], last["was"]
        if link in z.LEG:
            s["legs"][link] = dict(was)
        elif link in z.SERVICES:
            s["services"][link] = was
        else:
            i = was["i"]
            for k, skin in enumerate(was["skins"]):
                s["skins"][max(0, i - 1) + k] = list(skin)
    elif last["do"] == "mood":
        if last["was"]:
            s["made"]["mood"] = last["was"]
        else:
            s["made"].pop("mood", None)
    elif last["was"] is None:
        s["made"].pop("light", None)
    else:
        s["made"]["light"] = last["was"]
    return s


def _link_text(link: str, do: str) -> str:
    if link in z.LEG:
        g = z.LEG[link]
        a, b = z.STOP[g["from"]]["name"], z.STOP[g["to"]]["name"]
        return (f"The cable from {a} to {b} was cut. Baskets stop at its mast, and what is behind it piles up."
                if do == "cut" else f"The cable from {a} to {b} was mended. Baskets glide on it again.")
    if link in z.SERVICES:
        name = z.SERVICES[link]["name"]
        return f"{name} stopped work." if do == "cut" else f"{name} went back to work."
    name = z.SKINS[z.SKIN[link]][1]
    return (f"A cable of {name} was cut: the skin sags, its neighbours tighten, a note goes flat, and Tuners come"
            " running." if do == "cut" else f"The cut cables of {name} were spliced.")  # fmt: skip


def light(state: Mapping[str, Any]) -> float:
    """The hour the city is drawn in: its own, unless somebody asked for another."""
    held = state["made"].get("light")
    return float(state["hour"] % 24 if held is None else held)
