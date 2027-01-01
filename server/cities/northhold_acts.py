"""What a visitor can do in Northhold: walk to a place and use it, through the same stocks and purses as the city.

``act(state, who, action, item)`` gives ``(new state, Done)``. A refusal gives back the old state unchanged, says
why, who did it last and what would work. Every coin a visitor earns or spends moves from or to a purse of the city,
so the books hold. Standard library and this package only.
"""

from __future__ import annotations

import copy
from collections.abc import Callable, Mapping
from dataclasses import dataclass, field
from typing import Any

from . import northhold_trade as trade
from .northhold import MINES, PLACE, TIERS, dice, kingsnight, weather

BROUGHT = 12  # coin a visitor brings from outside
# What pays a visitor, or feeds one for nothing, can be done once an hour by each: a shift is an hour's work.
HOURLY = frozenset({"dig", "brush", "fetch_water", "tread", "sort", "spin", "load", "stand_watch", "meet_boat",
                    "pick", "eat"})  # fmt: skip


class _No(Exception):
    """A refusal, with the reason in words."""


@dataclass(frozen=True)
class Action:
    name: str
    what: str
    run: Callable[[dict[str, Any], str, str], tuple[str, str]]
    items: tuple[str, ...] = ()
    words: bool = False


@dataclass
class Done:
    ok: bool
    place: str
    action: str
    text: str
    told: str = ""
    changes: list[list[Any]] = field(default_factory=list)
    who: list[str] = field(default_factory=list)


THINGS = {"gem": ("a rough stone", "rough stones"), "cut": ("a cut stone", "cut stones"),
          "bread": ("a loaf", "loaves"), "pot": ("a pot", "pots"), "pick": ("a pick", "picks"),
          "orange": ("an orange", "oranges"), "mark": ("a guild mark", "guild marks"),
          "pass": ("a pass to Northhead", "passes to Northhead")}  # fmt: skip


def thing(key: str, n: int) -> str:
    one, many = THINGS.get(key, (key, key))
    return one if n == 1 else f"{n} {many}"


def _coin(s: dict[str, Any], who: str) -> int:
    return int(s["coin"].get(who, 0))


def _earn(s: dict[str, Any], who: str, frm: Any, n: int) -> None:
    if not trade.pay(s, frm, who, n):
        raise _No("Nobody here has the coin to pay you just now. Come back after the evening wages.")


def _spend(s: dict[str, Any], who: str, to: Any, n: int) -> None:
    if not trade.pay(s, who, to, n):
        raise _No(f"That costs {n} coin and you have {_coin(s, who)}. Work a shift in a mine or at the yard first.")


def _give(s: dict[str, Any], who: str, key: str, n: int = 1) -> None:
    bag = s["bags"].setdefault(who, {})
    bag[key] = bag.get(key, 0) + n


def _take(s: dict[str, Any], who: str, key: str) -> None:
    bag = s["bags"].setdefault(who, {})
    if bag.get(key, 0) <= 0:
        raise _No(f"You have no {THINGS.get(key, (key, key))[1]}.")
    bag[key] -= 1
    if not bag[key]:
        del bag[key]


def _did(s: dict[str, Any], action: str, who: str) -> None:
    s["last"][action] = [who, s["hour"]]


def _by(s: Mapping[str, Any], action: str) -> str:
    last = s["last"].get(action)
    if not last:
        return ""
    who, hour = last
    name = s["names"].get(who, who)
    return f" {name} did it last, at {hour % 24:02d}:00."


def _hour(s: Mapping[str, Any]) -> int:
    return int(s["hour"] % 24)


def _shop(s: dict[str, Any], role: str, tier: int) -> int:
    rows = [n for n in trade._rows_of(s, role, tier) if s["trade"]["rows"][n]["g"] > 0]
    if not rows:
        raise _No(f"No {trade.ROLE_WORDS[role].split(' ', 1)[1]} in {TIERS[tier]} has anything left today.")
    return rows[dice(s["seed"], "visit", role, s["hour"]) % len(rows)]


# ── the actions ──


def _dig(s: dict[str, Any], who: str, place: str) -> tuple[str, str]:
    t = s["trade"]
    if trade.cut(s, "mines"):
        raise _No("The mine is barred. Somebody shut the mines; open them again in the chat.")
    if t["pits"][place] + 2 > trade.PIT:
        raise _No("The mouth is full of ore the thrums haven't carried off. Brush or feed a thrum at Tusk Yard.")
    _earn(s, who, "crown", 3)
    t["pits"][place] += 2
    found = dice(s["seed"], "find", who, s["hour"]) % 5 == 0
    if found:
        _give(s, who, "gem")
    _did(s, "dig", who)
    more = " In the rubble you found a rough stone and pocketed it." if found else ""
    return (f"You dug a shift in {PLACE[place]['name']}: two baskets of ore, three coin from the crown.{more}",
            f"{{who}} dug a shift in {PLACE[place]['name']}.")  # fmt: skip


def _feed(s: dict[str, Any], who: str, place: str) -> tuple[str, str]:
    t = s["trade"]
    if t["fed"] >= t["herd"]:
        raise _No("Every thrum has eaten today." + _by(s, "feed"))
    if t["store"]["hay"] <= 0:
        raise _No("There is no hay in the loft. It comes with the caravans.")
    _spend(s, who, "crown", 2)
    t["store"]["hay"] -= 1
    t["fed"] += 1
    _did(s, "feed", who)
    return "You bought a fork of hay and fed a hungry thrum. It rumbled at you.", "{who} fed a thrum at Tusk Yard."


def _brush(s: dict[str, Any], who: str, place: str) -> tuple[str, str]:
    t = s["trade"]
    if trade.cut(s, "mammoths"):
        raise _No("The thrums are kept in their stalls today; nobody may go near them.")
    if t["store"]["wool"] >= trade.CROWN_ROOM["wool"]:
        raise _No("The wool loft is full. The Wool Mill must spin first.")
    _earn(s, who, "crown", 1)
    t["store"]["wool"] += 1
    _did(s, "brush", who)
    return "You brushed a thrum; a bale of wool came off its flanks. One coin.", "{who} brushed a thrum."


def _buy_bread(s: dict[str, Any], who: str, place: str) -> tuple[str, str]:
    n = _shop(s, "bakery", 0)
    _spend(s, who, n, 1)
    s["trade"]["rows"][n]["g"] -= 1
    _give(s, who, "bread")
    return "You bought a loaf, still warm.", "{who} bought bread at Meltwater Market."


def _buy_ware(s: dict[str, Any], who: str, place: str) -> tuple[str, str]:
    n = _shop(s, "stall", 0)
    _spend(s, who, n, 3)
    s["trade"]["rows"][n]["g"] -= 1
    _give(s, who, "pot")
    return "You bought an iron pot from a stall.", "{who} bought a pot at Meltwater Market."


def _fetch_water(s: dict[str, Any], who: str, place: str) -> tuple[str, str]:
    if s["trade"]["flow"] < 30:
        raise _No("The basin is nearly dry: the hot springs run thin.")
    _earn(s, who, "crown", 1)
    _did(s, "fetch_water", who)
    return "You carried two buckets of hot spring water to the Ribhall's kitchen. One coin.", "{who} carried water."


def _eat(s: dict[str, Any], who: str, place: str) -> tuple[str, str]:
    t = s["trade"]
    if _coin(s, who) < 2:
        if t["ex"]["grain"] <= 0:
            raise _No("You have no coin and the soup pot is empty: no grain came in.")
        if not trade.pay(s, "crown", "exchange", trade.PRICE["grain"]):
            raise _No("You have no coin, and the crown can't pay for soup today.")
        t["ex"]["grain"] -= 1
        return "You had nothing to pay with, so the Ribhall gave you soup from the crown's grain.", "{who} had soup."
    n = _shop(s, "tavern", 0)
    _spend(s, who, n, 2)
    t["rows"][n]["g"] -= 1
    return "You ate a bowl of thrum-bone stew under the great ribs.", "{who} ate at the Ribhall."


def _ale(s: dict[str, Any], who: str, place: str) -> tuple[str, str]:
    n = _shop(s, "tavern", 0)
    _spend(s, who, n, 1)
    return "You drank a mug of dark ale by the fire.", "{who} had an ale at the Ribhall."


def _tread(s: dict[str, Any], who: str, place: str) -> tuple[str, str]:
    t = s["trade"]
    if trade.cut(s, "smithy"):
        raise _No("The Undersmithy is cold; there is no wheel to walk.")
    if t["store"]["iron"] <= 0:
        raise _No("No iron came from the Sorting House; the hammers have nothing to beat.")
    if t["store"]["tools"] >= trade.CROWN_ROOM["tools"]:
        raise _No("The pick rack is full.")
    _earn(s, who, "crown", 2)
    t["store"]["iron"] -= 1
    t["store"]["tools"] += 1
    _did(s, "tread", who)
    return "You walked the great wheel; the hammers drew out a new pick for the mines. Two coin.", "{who} walked the wheel."


def _buy_tool(s: dict[str, Any], who: str, place: str) -> tuple[str, str]:
    t = s["trade"]
    if t["store"]["tools"] <= 0:
        raise _No("Not a pick left: the miners have them all. Walk the wheel to make one.")
    _spend(s, who, "crown", 6)
    t["store"]["tools"] -= 1
    _give(s, who, "pick")
    return "You bought a pick with a larch handle.", "{who} bought a pick at the Undersmithy."


def _sort(s: dict[str, Any], who: str, place: str) -> tuple[str, str]:
    t = s["trade"]
    if trade.cut(s, "sorting"):
        raise _No("The Sorting House is shut.")
    m = max(MINES, key=lambda x: t["ore"][x])
    if t["ore"][m] < 4:
        raise _No("There's no ore on the tables. The thrums bring it from the mouths.")
    _earn(s, who, "crown", 2)
    t["ore"][m] -= 4
    t["store"]["iron"] = min(trade.CROWN_ROOM["iron"], t["store"]["iron"] + 2)
    t["store"]["silver"] = min(trade.CROWN_ROOM["silver"], t["store"]["silver"] + 1)
    _did(s, "sort", who)
    return "You sorted four baskets: iron to the left, silver to the right. Two coin.", "{who} sorted ore."


def _spin(s: dict[str, Any], who: str, place: str) -> tuple[str, str]:
    t = s["trade"]
    if trade.cut(s, "mill"):
        raise _No("The Wool Mill stands still.")
    if t["store"]["wool"] <= 0:
        raise _No("There is no wool to spin. It comes off the thrums at Tusk Yard.")
    _earn(s, who, "crown", 1)
    t["store"]["wool"] -= 1
    t["store"]["cloth"] = min(trade.CROWN_ROOM["cloth"], t["store"]["cloth"] + 1)
    return "You spun a bale of thrum wool into cloth. One coin.", "{who} spun wool."


def _ride(s: dict[str, Any], who: str, place: str) -> tuple[str, str]:
    if not trade.trolley_runs(s):
        raise _No("The trolley stands still: " + ("the springs run thin." if s["trade"]["flow"] < 30 else "it is stopped."))
    _spend(s, who, "crown", 1)
    s["where"][who] = "exchange"
    return "You rode the water trolley up to Northleg and stepped off by the Exchange.", "{who} rode the trolley up."


def _load(s: dict[str, Any], who: str, place: str) -> tuple[str, str]:
    if not trade.trolley_runs(s):
        raise _No("The goods cars stand still; there is nothing to load.")
    _earn(s, who, "crown", 2)
    s["trade"]["lift"] += 20
    _did(s, "load", who)
    return "You loaded a goods car with flour and nails. Two coin.", "{who} loaded the goods cars."


def _stand_watch(s: dict[str, Any], who: str, place: str) -> tuple[str, str]:
    t = s["trade"]
    if s["last"].get("stand_watch", [None, -99]) == [who, s["hour"]]:
        raise _No("You are on this watch already.")
    _earn(s, who, "crown", 3)
    w = t["watch"]
    w["on"] += 1
    w["cover"] = min(100, w["on"] * 100 // max(1, w["need"]))
    watches = s.setdefault("watches", {})
    watches[who] = watches.get(who, 0) + 1
    _did(s, "stand_watch", who)
    more = ""
    if watches[who] == 2 and not s["bags"].get(who, {}).get("pass"):
        _give(s, who, "pass")
        more = " Captain Garrow wrote you a pass to Northhead."
    return f"You stood a watch at a gate of Northleg. Three coin.{more}", "{who} stood a watch."


def _sell(s: dict[str, Any], who: str, place: str, item: str = "") -> tuple[str, str]:
    t = s["trade"]
    if trade.cut(s, "exchange"):
        raise _No("The Exchange is shut.")
    price = {"cut": 8, "gem": 3, "pot": 2, "orange": 1}
    key = item or next((k for k in price if s["bags"].get(who, {}).get(k)), "")
    if key not in price:
        raise _No("The Exchange buys cut stones, rough stones, pots and oranges. You have none of those.")
    _take(s, who, key)
    _earn(s, who, "exchange", price[key])
    if key in ("cut", "pot"):
        k = "cut" if key == "cut" else "wares"
        t["ex"][k] = min(trade.EX_ROOM[k], t["ex"][k] + 1)
    return f"You sold {thing(key, 1)} to a merchant house for {price[key]} coin.", "{who} sold at the Exchange."


def _show_work(s: dict[str, Any], who: str, place: str) -> tuple[str, str]:
    bag = s["bags"].get(who, {})
    if not (bag.get("cut") or bag.get("pot")):
        raise _No("Bring something you made: a cut stone from the Cutters' Gallery will do.")
    if bag.get("mark"):
        raise _No("You have the guild's mark already.")
    _give(s, who, "mark")
    return "A master turned your work in the light and gave you the guild's mark.", "{who} was given a guild mark."


def _ticket(price: int, hours: tuple[int, int], text: str, told: str, spring: bool = False) -> Callable[..., tuple[str, str]]:
    def run(s: dict[str, Any], who: str, place: str) -> tuple[str, str]:
        if spring and s["trade"]["flow"] < 30:
            raise _No("The pools are drained: the hot springs run thin.")
        if not (hours[0] <= _hour(s) < hours[1] or kingsnight(s)):
            raise _No(f"It is open from {hours[0]:02d}:00 to {hours[1] % 24:02d}:00.")
        _spend(s, who, "crown", price)
        return text, told

    return run


def _cut(s: dict[str, Any], who: str, place: str) -> tuple[str, str]:
    if trade.cut(s, "cutters"):
        raise _No("The laps stand still.")
    if not s["bags"].get(who, {}).get("gem"):
        raise _No("Bring a rough stone. They turn up in the mines.")
    n = _shop(s, "cutter", 1) if any(s["trade"]["rows"][m]["g"] for m in trade._rows_of(s, "cutter", 1)) else "crown"
    _spend(s, who, n, 1)
    _take(s, who, "gem")
    _give(s, who, "cut")
    return "Ilsa's journeyman cut your rough stone along its grain. It glows rose in the lamp.", "{who} had a stone cut."


def _meet_boat(s: dict[str, Any], who: str, place: str) -> tuple[str, str]:
    h = s["hour"]
    down = [b for b in trade.boats_today(s) if b["lands"] <= h < b["leaves"] and not b["off"]]
    if not down:
        when = [f"{b['lands'] % 24:02d}:00" for b in trade.boats_today(s) if b["lands"] > h and not b["off"]]
        raise _No("No boat is on the decks." + (f" The next comes at {when[0]}." if when else " None flies today."))
    _earn(s, who, "exchange", 3)
    return f"You helped unload {down[0]['name']} from {down[0]['from']}. Three coin.", "{who} unloaded a flying boat."


def _send_letter(s: dict[str, Any], who: str, place: str, text: str = "") -> tuple[str, str]:
    if weather(s) == "blizzard":
        raise _No("No boat flies in a blizzard. Your letter would wait in a bag.")
    _spend(s, who, "exchange", 1)
    return "Your letter is in the bag for the next boat.", "{who} sent a letter by flying boat."


def _dine(s: dict[str, Any], who: str, place: str) -> tuple[str, str]:
    n = _shop(s, "eatery", 2)
    _spend(s, who, n, 6)
    s["trade"]["rows"][n]["g"] -= 1
    return "You dined on a turning platform; a lever brought the dish to your plate.", "{who} dined at the House of Levers."


def _deposit(s: dict[str, Any], who: str, place: str) -> tuple[str, str]:
    _spend(s, who, "purse", 5)
    kept = s.setdefault("deposits", {})
    kept[who] = kept.get(who, 0) + 5
    return f"The Deep Purse holds {kept[who]} coin of yours now.", "{who} put coin in the Deep Purse."


def _withdraw(s: dict[str, Any], who: str, place: str) -> tuple[str, str]:
    kept = s.setdefault("deposits", {})
    if not kept.get(who):
        raise _No("The Deep Purse holds nothing of yours.")
    n = min(5, kept[who])
    _earn(s, who, "purse", n)
    kept[who] -= n
    return f"You took {n} coin out of the Deep Purse.", "{who} took coin out of the Deep Purse."


def _pick(s: dict[str, Any], who: str, place: str) -> tuple[str, str]:
    if s["trade"]["flow"] < 30:
        raise _No("The glass is fogged and cold: without spring water the trees rest.")
    if s["last"].get("pick", [None, -99])[1] == s["hour"]:
        raise _No("The gardener lets one pick an hour." + _by(s, "pick"))
    _earn(s, who, "crown", 2)
    _give(s, who, "orange")
    _did(s, "pick", who)
    return "You picked oranges under the glass and kept one. Two coin.", "{who} picked oranges in the Winter Garden."


def _petition(s: dict[str, Any], who: str, place: str, text: str = "") -> tuple[str, str]:
    text = " ".join(str(text).split())[:200]
    if not text:
        raise _No("Say what you ask of the court.")
    s["petitions"] = [*s.get("petitions", []), {"who": who, "hour": s["hour"], "text": text}][-20:]
    return "A clerk wrote your petition into the court's book.", "{who} brought a petition to the court."


def _dance(s: dict[str, Any], who: str, place: str) -> tuple[str, str]:
    if not kingsnight(s):
        raise _No("The court dances only on Kingsnight.")
    _did(s, "dance", who)
    return "You danced a round in the Rime Ballroom under the crystal lamps.", "{who} danced at the Kingsnight ball."


def _royal_bath(s: dict[str, Any], who: str, place: str) -> tuple[str, str]:
    return _ticket(4, (6, 23), "You soaked in the hottest springs of the mountain.", "{who} bathed in the Royal Baths.", True)(s, who, place)


def _train(s: dict[str, Any], who: str, place: str) -> tuple[str, str]:
    skill = s.setdefault("skill", {})
    if skill.get(who, 0) >= 5:
        raise _No("The master says you have learned what this court can teach.")
    skill[who] = skill.get(who, 0) + 1
    return "You drilled with the royal guard until your arms shook.", "{who} trained with the royal guard."


def _look_out(s: dict[str, Any], who: str, place: str) -> tuple[str, str]:
    ahead = ", ".join(f"{weather(s, n)} in {n} hours" for n in (6, 12, 24))
    return f"The keeper let you look through the lens: {ahead}.", "{who} looked through the lens."


ACTIONS: dict[str, Action] = {
    "dig": Action("Dig a shift", "Two baskets of ore into the mouth. The crown pays three.", _dig),
    "feed": Action("Feed a thrum", "A fork of hay for a hungry thrum. Costs two.", _feed),
    "brush": Action("Brush a thrum", "Combs a bale of wool off its flanks. The crown pays one.", _brush),
    "buy_bread": Action("Buy bread", "A loaf from a baker. Costs one.", _buy_bread),
    "buy_ware": Action("Buy a pot", "An iron pot from a stall. Costs three.", _buy_ware),
    "fetch_water": Action("Carry water", "Hot spring water to the Ribhall. The crown pays one.", _fetch_water),
    "eat": Action("Eat", "A bowl of stew for two; soup if you have nothing.", _eat),
    "ale": Action("Have an ale", "Costs one.", _ale),
    "tread": Action("Walk the wheel", "Turns the hammers: iron becomes a pick. The crown pays two.", _tread),
    "buy_tool": Action("Buy a pick", "Costs six.", _buy_tool),
    "sort": Action("Sort ore", "Four baskets into iron and silver. The crown pays two.", _sort),
    "spin": Action("Spin wool", "A bale of wool into cloth. The crown pays one.", _spin),
    "ride": Action("Ride the trolley up", "To Northleg, on spring water. Costs one.", _ride),
    "load": Action("Load the goods cars", "The crown pays two.", _load),
    "stand_watch": Action("Stand a watch", "At a gate. The crown pays three; two watches earn a pass to Northhead.", _stand_watch),
    "sell": Action("Sell", "Cut stones, rough stones, pots or oranges to a merchant house.", _sell, ("cut", "gem", "pot", "orange")),
    "show_work": Action("Show your work", "A master judges it and may give you the guild's mark.", _show_work),
    "see_play": Action("See the play", "Costs two.", _ticket(2, (14, 23), "Wound figures acted a winter tale; the two live players stole it.", "{who} saw the clockwork play.")),
    "cut": Action("Have a stone cut", "A rough stone becomes a cut one. Costs one.", _cut),
    "soak": Action("Soak", "In hot spring water. Costs two.", _ticket(2, (6, 24), "You soaked until the cold left your bones.", "{who} soaked at the Warmhouse.", True)),
    "watch_games": Action("Watch the games", "Costs three.", _ticket(3, (14, 20), "You shouted with the crowd in the Pit.", "{who} watched the games.")),
    "bathe": Action("Bathe", "In the Steaming Halls. Costs three.", _ticket(3, (7, 24), "You bathed under vaults of steam.", "{who} bathed in the Steaming Halls.", True)),
    "meet_boat": Action("Unload a boat", "When one is down. The Exchange pays three.", _meet_boat),
    "send_letter": Action("Send a letter", "By the next flying boat. Costs one.", _send_letter, words=True),
    "dine": Action("Dine", "On a turning platform. Costs six.", _dine),
    "deposit": Action("Put in five", "The Deep Purse keeps it for you.", _deposit),
    "withdraw": Action("Take out five", "From what the Deep Purse keeps for you.", _withdraw),
    "listen": Action("Hear the opera", "Costs four.", _ticket(4, (17, 24), "The glacier sang in three voices.", "{who} heard the Singing Glacier.")),
    "pick": Action("Pick oranges", "The crown pays two, and you keep one.", _pick),
    "petition": Action("Petition the court", "Say what you ask of it.", _petition, words=True),
    "dance": Action("Dance", "On Kingsnight only.", _dance),
    "royal_bath": Action("Bathe royally", "Costs four.", _royal_bath),
    "train": Action("Train", "With the royal guard.", _train),
    "look_out": Action("Look through the lens", "It reads the weather to come.", _look_out),
}


def actions_at(state: Mapping[str, Any], place: str) -> list[str]:
    return [a for a in PLACE[place]["actions"] if a in ACTIONS] if place in PLACE else []


def arrive(state: Mapping[str, Any], who: str, name: str) -> tuple[dict[str, Any], Done]:
    s = copy.deepcopy(dict(state))
    s["where"][who] = "market"
    s["names"][who] = name
    trade._up(s, who, BROUGHT)
    return s, Done(True, "market", "arrive", f"You came in through the Main Gate with {BROUGHT} coin.",
                   f"{name} came in through the Main Gate.", [["coin", 0, BROUGHT]], [who])  # fmt: skip


def go(state: Mapping[str, Any], who: str, place: str) -> tuple[dict[str, Any], Done]:
    """Walks there. Northhead lets in only those with a pass."""
    s = copy.deepcopy(dict(state))
    if place not in PLACE:
        return dict(state), Done(False, place, "go", "There is no such place.")
    if PLACE[place]["tier"] == 3 and not s["bags"].get(who, {}).get("pass") and not kingsnight(s):
        return dict(state), Done(False, place, "go", "The royal guard turns you back: Northhead wants a pass. "
                                 "Stand two watches at the Long Barracks and the captain writes you one.")  # fmt: skip
    s["where"][who] = place
    return s, Done(True, place, "go", f"You walked to {PLACE[place]['name']}.", "", [], [who])


def _counts(s: Mapping[str, Any], who: str) -> dict[str, Any]:
    t = s["trade"]
    return {
        "coin": s["coin"].get(who, 0), **{f"bag {k}": v for k, v in s["bags"].get(who, {}).items()},
        **{f"store {k}": v for k, v in t["store"].items()}, **{f"exchange {k}": v for k, v in t["ex"].items()},
        "fed thrums": t["fed"], "cover": t["watch"]["cover"], "pits": sum(t["pits"].values()),
        "ore": sum(t["ore"].values()),
    }  # fmt: skip


def act(state: Mapping[str, Any], who: str, action: str, item: str = "",
        origins: Any = ()) -> tuple[dict[str, Any], Done]:  # fmt: skip
    """Does it at the place where ``who`` stands."""
    place = state["where"].get(who, "")
    if who not in state["where"]:
        return dict(state), Done(False, place, action, "You aren't in the city.")
    a = ACTIONS.get(action)
    if not a or action not in actions_at(state, place):
        known = ", ".join(ACTIONS[x].name for x in actions_at(state, place)) or "nothing"
        return dict(state), Done(False, place, action, f"That can't be done here. Here one can: {known}.")
    hourly = f"{who} {action}"
    if action in HOURLY and state.get("hourly", {}).get(hourly) == state["hour"]:
        return dict(state), Done(False, place, action, f"You did that this hour already. Come back after {(state['hour'] + 1) % 24:02d}:00.")
    s = copy.deepcopy(dict(state))
    before = _counts(s, who)
    try:
        if a.items or a.words:
            text, told = a.run(s, who, place, item)  # type: ignore[call-arg]
        else:
            text, told = a.run(s, who, place)
    except _No as e:
        return dict(state), Done(False, place, action, str(e))
    if action in HOURLY:
        s["hourly"] = {k: v for k, v in s.get("hourly", {}).items() if v == s["hour"]} | {hourly: s["hour"]}
    after = _counts(s, who)
    changes = [[k, before.get(k, 0), after.get(k, 0)] for k in sorted(before.keys() | after.keys())
               if before.get(k, 0) != after.get(k, 0)]  # fmt: skip
    name = s["names"].get(who, who)
    return s, Done(True, place, action, text, told.format(who=name), changes, [who])
