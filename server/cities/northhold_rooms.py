"""Changes somebody asks for in Northhold, through the chat or the page: the only way in for an order.

``change(state, order, there)`` gives ``(new state, text)`` or raises ``TownError`` with the reason. Orders:

    shut / open    a link of the city's chain (``northhold_trade.LINKS``): the city feels it, and finds back
    sky            weather outside for some hours, or ``own``; it does what such weather does
    light          the hour the picture is lit as (the clock goes on as it was)
    add_thing      things on a floor of a building; take_thing takes them away; paint walls and brightness
    undo           takes back the last change

Every change is kept in ``state["made"]`` with what it replaced, so ``undo`` is exact. The drawing reads ``made``
over its own plan: the plan stays a pure function and changes are a thin layer above it. Standard library only.
"""

from __future__ import annotations

import copy
import re
from collections.abc import Mapping
from typing import Any

from . import TownError, known_keys
from .northhold import HOUSE, HOUSES, PLACE, WEATHER
from .northhold_trade import LINKS

KEPT = 40  # changes that can be undone
MOST_HOUSES = 200
THINGS = (
    "table", "chair", "bench", "bed", "chest", "shelves", "rug", "lamp", "stove", "barrel", "anvil", "loom",
    "crystal", "banner", "plant", "fur", "cauldron", "lever",
)  # fmt: skip
COLOURS = {
    "white": "#ece8e0", "black": "#1c1c22", "grey": "#7c7f88", "red": "#a8382c", "rust": "#9a4a26",
    "orange": "#d07a2a", "gold": "#c8a040", "yellow": "#d8c050", "green": "#4a7a44", "dark green": "#2a4a2c",
    "teal": "#2a7a78", "blue": "#3a5a9a", "ice": "#a8d8f0", "purple": "#6a4a8a", "rose": "#d88aa0",
    "brown": "#6a4a30", "copper": "#b06a3a", "basalt": "#2a2a30", "bone": "#d8ccb0",
}  # fmt: skip
_ALSO = {"close": "shut", "stop": "shut", "cut": "shut", "start": "open", "repair": "open", "mend": "open",
         "weather": "sky", "add": "add_thing", "remove": "take_thing", "take": "take_thing"}  # fmt: skip
_LINK_WORDS = {
    "mine": "mines", "deeplode": "mines", "coldvein": "mines", "starshaft": "mines", "thrums": "mammoths",
    "thrum": "mammoths", "mammoth": "mammoths", "yard": "mammoths", "sorting house": "sorting", "smithies": "smithy",
    "undersmithy": "smithy", "cutters' gallery": "cutters", "cutter": "cutters", "wool mill": "mill",
    "caravan": "caravans", "flying boats": "boats", "boat": "boats", "perch": "boats", "landing": "boats",
    "hot springs": "springs", "spring": "springs", "sluices": "springs", "crystal": "crystals",
    "wall crystals": "crystals", "watch": "guards", "guard": "guards", "gates": "guards", "bakeries": "bakers",
    "bakery": "bakers", "baker": "bakers", "the exchange": "exchange",
}  # fmt: skip
ORDERS: dict[str, tuple[str, ...]] = {
    "shut": ("do", "link"), "open": ("do", "link"), "sky": ("do", "weather", "hours"), "light": ("do", "hour"),
    "add_thing": ("do", "where", "floor", "what", "count", "colour"),
    "take_thing": ("do", "where", "floor", "what", "count"),
    "paint": ("do", "where", "floor", "walls", "light"), "undo": ("do",),
}  # fmt: skip
_HOURS = {"dawn": 6, "morning": 9, "noon": 12, "afternoon": 15, "sunset": 18, "evening": 20, "night": 23, "midnight": 0}


def link_of(word: Any) -> str:
    w = str(word or "").strip().lower().removeprefix("the ")
    w = _LINK_WORDS.get(w, w)
    if w in LINKS:
        return w
    raise TownError(f"There is no such link. Known: {', '.join(LINKS)}.")


def _floors(where: str) -> int:
    if where in HOUSE:
        return int(HOUSES[HOUSE[where]]["floors"])
    return 3 if where in PLACE else 0


def _where(order: Mapping[str, Any]) -> str:
    where = str(order.get("where", "")).strip()
    if where not in HOUSE and where not in PLACE:
        raise TownError("Which building? Name one, or look at it.")
    return where


def _floor(order: Mapping[str, Any], where: str) -> str:
    raw = str(order.get("floor", "1")).strip() or "1"
    if not re.fullmatch(r"[0-9]{1,2}", raw) or not 1 <= int(raw) <= _floors(where):
        raise TownError(f"It has floors 1 to {_floors(where)}.")
    return raw


def _count(raw: Any, most: int, *, all_ok: bool = False) -> int:
    text = str(raw if raw not in (None, "") else "1").strip().lower()
    if all_ok and text == "all":
        return 999
    if not re.fullmatch(r"[0-9]{1,3}", text) or not 1 <= int(text) <= most:
        raise TownError(f"How many: 1 to {most}.")
    return int(text)


def _colour(raw: Any) -> str | None:
    if raw in (None, ""):
        return None
    text = str(raw).strip().lower()
    if re.fullmatch(r"#[0-9a-f]{6}", text):
        return text
    if text in COLOURS:
        return COLOURS[text]
    raise TownError(f"Colours: {', '.join(COLOURS)}, or #rrggbb.")


def change(state: Mapping[str, Any], order: Any, there: Mapping[str, int] | None = None) -> tuple[dict[str, Any], str]:
    """One order. ``there``: what stands on the floor of the order, as the page drew it, if known."""
    if not isinstance(order, dict):
        raise TownError("An order is a list of named settings.")
    do = _ALSO.get(str(order.get("do", "")).strip().lower(), str(order.get("do", "")).strip().lower())
    if do not in ORDERS:
        raise TownError(f"Unknown order. Known: {', '.join(ORDERS)}.")
    order = known_keys({**order, "do": do}, ORDERS[do], "The order")
    s = copy.deepcopy(dict(state))
    made = s.setdefault("made", {})
    made.setdefault("houses", {})
    made.setdefault("log", [])
    made.setdefault("n", 0)
    if do == "undo":
        if not made["log"]:
            raise TownError("There is nothing to undo.")
        last = made["log"].pop()
        for key, was in last["was"].items():
            _put(s, key, was)
        return s, f"Undone: {last['text']}"
    _apply(s, do, order, there)
    return s, s["made"]["log"][-1]["text"]


def _get(s: Mapping[str, Any], key: str) -> Any:
    kind, _, rest = key.partition(":")
    if kind == "cut":
        return s["cut"].get(rest)
    if kind == "made":
        return copy.deepcopy(s["made"].get(rest))
    return copy.deepcopy(s["made"]["houses"].get(rest))


def _put(s: dict[str, Any], key: str, value: Any) -> None:
    kind, _, rest = key.partition(":")
    box = s["cut"] if kind == "cut" else s["made"] if kind == "made" else s["made"]["houses"]
    if value in (None, False):
        box.pop(rest, None)
    else:
        box[rest] = value


def _keep(s: dict[str, Any], keys: list[str], text: str) -> None:
    made = s["made"]
    made["n"] += 1
    made["log"] = [*made["log"], {"n": made["n"], "hour": s["hour"], "text": text, "where": "", "was": {}}][-KEPT:]
    made["log"][-1]["was"] = s.pop("_was")


def _apply(s: dict[str, Any], do: str, order: Mapping[str, Any], there: Mapping[str, int] | None) -> tuple[Any, str]:
    def before(*keys: str) -> None:
        s["_was"] = {k: _get(s, k) for k in keys}

    if do in ("shut", "open"):
        link = link_of(order.get("link"))
        on = do == "shut"
        if bool(s["cut"].get(link)) == on:
            raise TownError("It is like that already.")
        before(f"cut:{link}")
        _put(s, f"cut:{link}", on or None)
        text = f"Shut: {LINKS[link]}." if on else f"Open again: {link}. The city will find back."
    elif do == "sky":
        w = str(order.get("weather", "")).strip().lower()
        if w not in (*WEATHER, "own"):
            raise TownError(f"Weather: {', '.join(WEATHER)}, or own.")
        hours = _count(order.get("hours") or 6, 48)
        before("made:sky")
        if w == "own":
            if not s["made"].get("sky"):
                raise TownError("It is like that already.")
            _put(s, "made:sky", None)
            text = "The mountain has its own weather again."
        else:
            _put(s, "made:sky", {"is": w, "from": s["hour"], "until": s["hour"] + hours})
            text = f"{w.capitalize()} outside for {hours} hours."
    elif do == "light":
        raw = str(order.get("hour", "")).strip().lower()
        hour = None if raw == "own" else _HOURS.get(raw)
        if hour is None and raw != "own":
            if not re.fullmatch(r"[0-9]{1,2}", raw) or not 0 <= int(raw) <= 24:
                raise TownError("An hour from 0 to 24, or dawn, noon, sunset, night, or own.")
            hour = int(raw) % 24
        if s["made"].get("light") == hour:
            raise TownError("It is like that already.")
        before("made:light")
        _put(s, "made:light", hour)
        s["made"]["light"] = hour  # None stays as a key: lit by the clock
        text = "Lit by the clock again." if hour is None else f"Lit as at {hour:02d}:00."
    else:
        where = _where(order)
        if where not in s["made"]["houses"] and len(s["made"]["houses"]) >= MOST_HOUSES:
            raise TownError(f"Changes are kept for {MOST_HOUSES} buildings at most.")
        floor = _floor(order, where)
        before(f"house:{where}")
        house = s["made"]["houses"].setdefault(where, {"floors": {}})
        f = house["floors"].setdefault(floor, {})
        if do == "add_thing":
            what = str(order.get("what", "")).strip().lower().rstrip("s") if order.get("what") else ""
            what = "shelves" if what == "shelve" else what
            if what not in THINGS:
                raise TownError(f"Things: {', '.join(THINGS)}.")
            many = _count(order.get("count"), 6)
            more = f.setdefault("more", [])
            if len(more) + many > 12:
                raise TownError("A floor takes 12 added things at most.")
            colour = _colour(order.get("colour"))
            for _ in range(many):
                more.append({"id": f"m{s['made']['n'] + 1}.{len(more)}", "what": what, **({"colour": colour} if colour else {})})
            text = f"Added {many} x {what} on floor {floor}."
        elif do == "take_thing":
            what = str(order.get("what", "")).strip().lower()
            many = _count(order.get("count"), 20, all_ok=True)
            gone = f.setdefault("gone", [])
            if what == "all":
                if "*" in gone:
                    raise TownError("It is like that already.")
                gone.append("*")
                f.pop("more", None)
                text = f"Cleared floor {floor}."
            else:
                what = what.rstrip("s") if what not in ("shelves",) else what
                if what not in THINGS:
                    raise TownError(f"Things: {', '.join(THINGS)}, or all.")
                added = [m for m in f.get("more", []) if m["what"] == what]
                stands = (there or {}).get(what, 0) if there is not None else None
                if not added and stands == 0:
                    raise TownError(f"There is no {what} on floor {floor}.")
                drop = min(many, len(added)) if added else many
                for m in added[:drop]:
                    f["more"].remove(m)
                left = many - drop if added else many
                if left > 0 and (not added or stands):
                    gone.append(f"{what}:{min(left, stands or left)}")
                text = f"Took away {'all' if many == 999 else many} x {what} on floor {floor}."
        else:  # paint
            colour = _colour(order.get("walls"))
            light = order.get("light")
            if colour is None and light in (None, ""):
                raise TownError("Say the colour of the walls, or how bright: 0.4 to 1.8.")
            if colour:
                f["wall"] = colour
            if light not in (None, ""):
                try:
                    value = float(str(light))
                except ValueError as e:
                    raise TownError("How bright: 0.4 to 1.8.") from e
                if not 0.4 <= value <= 1.8:
                    raise TownError("How bright: 0.4 to 1.8.")
                f["light"] = round(value, 2)
            text = f"Painted floor {floor}."
        for k in [k for k, v in f.items() if not v]:
            del f[k]
        if not f:
            del house["floors"][floor]
        if not house["floors"]:
            del s["made"]["houses"][where]
        text = f"{text[:-1]} of {_name(where)}."
    _keep(s, [], text)
    s["made"]["log"][-1]["where"] = str(order.get("where", order.get("link", "")))
    return None, text


def _name(where: str) -> str:
    from .northhold import spot_name

    return spot_name(where)


def shown(state: Mapping[str, Any]) -> dict[str, Any]:
    """What the page draws of the changes, and the log, the newest first."""
    made = state.get("made") or {}
    return {
        "houses": made.get("houses", {}), "light": made.get("light"), "sky": made.get("sky"),
        "cut": sorted(k for k, v in state.get("cut", {}).items() if v),
        "log": [{k: e[k] for k in ("n", "hour", "where", "text")} for e in reversed(made.get("log", []))],
    }  # fmt: skip


def in_words(state: Mapping[str, Any], where: str) -> list[str]:
    house = ((state.get("made") or {}).get("houses") or {}).get(where)
    if not house:
        return []
    out = []
    for floor, f in sorted(house["floors"].items()):
        bits = []
        if f.get("more"):
            counts: dict[str, int] = {}
            for m in f["more"]:
                counts[m["what"]] = counts.get(m["what"], 0) + 1
            bits.append("added " + ", ".join(f"{n} x {w}" for w, n in counts.items()))
        if f.get("gone"):
            bits.append("taken away " + ", ".join("everything" if g == "*" else g.replace(":", " x ") for g in f["gone"]))
        if f.get("wall"):
            bits.append(f"walls {f['wall']}")
        if f.get("light"):
            bits.append(f"light {f['light']}")
        out.append(f"floor {floor}: " + "; ".join(bits))
    return out
