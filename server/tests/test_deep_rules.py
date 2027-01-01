"""The city under the mountain, rule by rule: its lava, the mountain's moods, its places, its people, its words."""

from __future__ import annotations

import copy
import json
import re
import shutil
import subprocess
from pathlib import Path
from typing import Any

import pytest

from cities import TownError, deep, deep_days, deep_folk, deep_talk
from cities import deep_lava as lava
from cities import deep_mood as moods
from cities import deep_trade as trade

RULES = Path(deep.__file__).parent
SCENE = Path(__file__).parents[2]
SRC = SCENE / "src/deep"


def list_of(file: str, start: str, end: str) -> str:
    text = (SRC / file).read_text(encoding="utf-8")
    return text.partition(start)[2].partition(end)[0]


def city(seed: int = 7, hour: int = 8, mood: str = "calm") -> dict[str, Any]:
    """A city with a visitor in it, at an hour and in a mood of the test's own."""
    s = deep.fresh(seed)
    s["hour"] = hour
    s["made"] = {"houses": {}, "mood": {"is": mood, "from": 0, "until": 10**6}, "light": None,
                 "shut": [], "log": [], "n": 0}  # fmt: skip
    s, _ = deep.arrive(s, deep.VISITOR, "You")
    return s


def at(s: dict[str, Any], place: str, **carries: int) -> dict[str, Any]:
    """The visitor at a place, with these in the bag, and the books still right."""
    s["where"]["you"] = place
    had = s["bags"]["you"].get("coin", 0)
    s["bags"]["you"] = {"coin": had, **carries}
    s["trade"]["up"] += s["bags"]["you"]["coin"] - had
    return s


def keeper_hour(place: str) -> int:
    card = deep.KEEPER[place]
    return next(h for h in range(card["start"], card["end"]) if deep.citizen_at(card["id"], h) == place)  # fmt: skip


# ── the lava ─────────────────────────────────────────────────────────


def test_rules_and_drawing_have_the_same_lava() -> None:
    """``dark`` was made by the drawing's own ``hotRuns``, for every single node shut."""
    data = json.loads((RULES / "data/deep_lava.json").read_text(encoding="utf-8"))
    every = {r.id for r in lava.RUNS}
    dark = {n: set(runs) for n, runs in data["dark"]}
    assert lava.hot_runs() == every and set(lava.CATCHERS) == {"lip", "dipper-left", "dipper-right"}
    for node in lava.NODES:
        assert every - lava.hot_runs([node]) == dark.get(node, set()), node
    assert lava.hot_runs(lava.CATCHERS) < lava.hot_runs(["lip"])


def test_the_drawing_and_the_rules_give_every_machine_the_same_lava() -> None:
    data = json.loads((RULES / "data/deep_lava.json").read_text(encoding="utf-8"))
    assert len(data["got"]) == 10
    for shut, choked, got in data["got"]:
        s = deep.fresh(7)
        s["trade"]["choke"] = choked
        for m, much in got.items():
            if m in lava.MACHINES and m not in ("dippers", shut):
                assert lava.heat(s, m, [shut] if shut else []) == much, (shut, choked, m)


def test_the_drawing_has_not_changed_since() -> None:
    node = shutil.which("node")
    if not node or not (SCENE / "node_modules").exists():
        pytest.skip("node and the packages of this folder are needed to read the drawing")
    got = subprocess.run(  # noqa: S603
        [node, "dev/deep-lava.mjs", "--check"], cwd=SCENE, capture_output=True, text=True, timeout=120
    )  # fmt: skip
    assert got.returncode == 0, f"{got.stdout}{got.stderr}\nRun: node dev/deep-lava.mjs"


def test_a_catcher_darkens_its_arm_and_a_machine_only_itself() -> None:
    s = city()
    s["made"]["shut"] = ["dippers"]
    assert lava.still(s) == ["dipper-left", "dipper-right", "dippers"]
    cold = {m for m in lava.MACHINES if not lava.runs(s, m)}
    assert "dippers" in cold and cold > {"dippers"} and "lungs" not in cold
    s["made"]["shut"] = ["lip"]
    assert {m for m in lava.MACHINES if not lava.runs(s, m)}.isdisjoint(cold - {"dippers"})
    assert not lava.runs(s, "lungs") and not lava.runs(s, "smelter")
    s["made"]["shut"] = ["highpot"]
    assert lava.heat(s, "smelter") == lava.UNSPREAD and lava.runs(s, "smelter")
    s["made"]["shut"] = ["smelter"]
    assert {m for m in lava.MACHINES if not lava.runs(s, m)} == {"smelter"}
    s["made"]["shut"] = []
    s["trade"]["broken"] = ["cutter"]
    assert lava.still(s) == ["cutter"] and "broke" in trade.why(s, "cutter")


def test_every_workshop_with_a_tap_has_a_trough() -> None:
    taps = [h.tap for h in trade.HOUSES if h.tap]
    assert taps and set(taps) <= set(lava.NODES)
    s = city(hour=12)
    s["made"]["shut"] = ["lip", "dippers"]
    assert all(trade.cold(s, h) for h in trade.HOUSES if h.tap)


# ── the mountain ─────────────────────────────────────────────────────


def test_what_is_foretold_comes() -> None:
    s, moved = deep.fresh(3), 0
    said = [moods.mood(s, n) for n in range(24 * 20)]
    for n in range(24 * 20):
        assert moods.mood({**s, "hour": s["hour"] + n}) == said[n]
        moved += n > 0 and said[n] != said[n - 1]
    assert moved > 10 and set(said) == set(moods.KINDS)
    # The words of the clock name the same hours.
    text = deep.forecast(s, 24)
    for n in range(1, 24):
        if said[n] != said[n - 1]:
            assert f"{moods.COMES[said[n]]} at {(s['hour'] + n) % 24:02d}:00" in text


def test_ships_land_when_the_drawing_says_and_never_through_a_closed_hole() -> None:
    raw = list_of("air.ts", "CALLS", ";").partition("=")[2]
    raw = re.sub(r"//.*|/\*.*?\*/|as const", "", raw)
    drawn = json.loads(re.sub(r",\s*\]", "]", raw))
    assert drawn == [[list(x) for x in calls] for calls in lava.CALLS]
    off = landed = 0
    s = deep.fresh(5)
    for hour in range(8, 24 * 60):
        s["hour"] = hour
        for x in moods.ships(s, 1):
            assert x["leaves"] - x["lands"] >= 2
            closed = moods.mood({**s, "hour": int(x["lands"])}) == "closed"
            assert x["off"] == closed
            off += x["off"]
            landed += not x["off"]
        assert not any(x["off"] for x in moods.moored(s))
    assert off and landed


def test_no_goods_come_by_ship_while_the_hole_is_closed() -> None:
    s = city(mood="closed")
    s = deep_days.live(s, 48)
    assert not [n for n in s["news"] if "tied up at" in n["told"]]
    assert sum(d["ships"] for d in s["trade"]["days"]) == 0
    s = deep_days.live(city(mood="calm"), 48)
    assert [n for n in s["news"] if "tied up at" in n["told"]]


@pytest.mark.parametrize(
    ("mood", "answer", "place", "worse"),
    [
        ("surge", "choke", "dippers", lambda s: sum(s["trade"]["wear"].values())),
        ("gas", "fans_full", "lungs", lambda s: -s["trade"]["air"]),
        ("ash", "fans_full", "lungs", lambda s: -s["trade"]["air"]),
        ("quake", "set_props", "foundry", lambda s: sum(r["w"] for r in s["trade"]["rows"])),
    ],
)
def test_each_mood_has_an_answer_that_helps(mood: str, answer: str, place: str, worse: Any) -> None:
    """The rules alone, without the citizens, who would do it themselves."""

    def after(s: dict[str, Any]) -> Any:
        for _ in range(6):
            s["hour"] += 1
            trade.hour(s)
        return worse(s)

    s = at(city(hour=17, mood=mood), place)
    s["trade"]["props"], s["trade"]["air"] = 0, 600
    helped = s
    for _ in range(3 if answer == "set_props" else 1):
        helped, done = deep.act(helped, "you", answer)
        assert done.ok, done.text
    assert after(copy.deepcopy(helped)) < after(copy.deepcopy(s))


def test_a_closed_hole_is_answered_with_a_caravan() -> None:
    s = at(city(mood="closed"), "scales")
    chest, food, down = (s["trade"][k] for k in ("chest", "food", "down"))
    s, done = deep.act(s, "you", "send_caravan")
    t = s["trade"]
    assert done.ok and t["food"] > food and t["chest"] < chest
    assert t["down"] - down == chest - t["chest"] and deep.books_right(s)
    assert not deep.act(s, "you", "send_caravan")[1].ok


# ── places and actions ───────────────────────────────────────────────

ITEMS = {"bet_beetle": "Gravy", "ride_lift": "dock", "mend": "part", "file_patent": "A hat for hats",
         "name_rock": "Old Wobbly"}  # fmt: skip


def ready(action: str, place: str) -> dict[str, Any]:
    """A city in which that can be done."""
    s = at(city(hour=keeper_hour(place)), place, coin=6, ore=2, ingot=2, part=2, gizmo=1, cap=1, lamp=1)  # fmt: skip
    t = s["trade"]
    t["air"], t["waste"], t["props"], t["food"], s["ripe"], s["pot"] = 500, 40, 0, 60, 5, 10
    t["wear"] = dict.fromkeys(t["wear"], 300)
    if action == "let_run":
        t["choke"] = True
    elif action == "fans_easy":
        t["fans"] = True
    elif action == "start":
        s["shut"][place] = ["you", s["hour"]]
    elif action == "ring_clock":
        s["made"]["mood"] |= {"is": "gas", "from": s["hour"] + 2}
    elif action == "unload_ship":
        s["hour"] = s["folk_hour"] = 8
    return s


def every_action() -> list[tuple[str, str]]:
    out = []
    for p in deep.PLACES:
        own = [*p["actions"], *(("shut", "start", "mend") if p["id"] in deep.MACHINES else ())]
        out += [(p["id"], a) for a in own]
    return out


@pytest.mark.parametrize(("place", "action"), every_action())
def test_every_action_works_and_a_refusal_changes_nothing(place: str, action: str) -> None:
    s = ready(action, place)
    was = copy.deepcopy(s)
    new, done = deep.act(s, "you", action, ITEMS.get(action, ""))
    assert done.ok, done.text
    assert s == was, "the old city was changed"
    assert "{" not in done.text + done.told and done.told
    assert deep.books_right(new)
    json.dumps(new)
    # Without anything in the bag, at night and with empty stores it works or it says why.
    bare = copy.deepcopy(was)
    bare["trade"]["up"] -= bare["bags"]["you"]["coin"]
    bare["bags"]["you"] = {}
    bare["hour"] = bare["folk_hour"] + 15
    for k in trade.STOCKS:
        bare["trade"][k] = 0
    same = copy.deepcopy(bare)
    after, done = deep.act(bare, "you", action, ITEMS.get(action, ""))
    assert done.text and (done.ok or after == same)


def test_there_are_enough_things_to_do() -> None:
    assert len(deep.PLACES) == 25 and len(deep.PEOPLE) == 25 and len(deep.TOGETHER) == 6
    own = [a for p in deep.PLACES for a in p["actions"]]
    assert len(own) == len(set(own)) >= 45
    assert all(1 <= len(p["actions"]) <= 3 for p in deep.PLACES)
    assert {t for p in deep.PLACES for t in p.get("together", ())} == set(deep.TOGETHER)


def test_somebody_shuts_a_machine_and_it_shows() -> None:
    s = at(city(hour=10), "lungs")
    assert "shut" in deep.actions_at(s, "lungs") and "start" not in deep.actions_at(s, "lungs")
    s, done = deep.act(s, "you", "shut")
    assert done.ok and deep.MACHINES["lungs"]["stops"] in done.text
    assert "lungs" in lava.still(s) and "Somebody shut it" in deep.place_now(s, "lungs")
    assert not deep.act(s, "you", "shut")[1].ok and "start" in deep.actions_at(s, "lungs")
    s, done = deep.act(s, "you", "start")
    assert done.ok and lava.still(s) == []


def test_a_keeper_starts_it_again_after_a_while() -> None:
    s = at(city(hour=8), "glass")
    s, _ = deep.act(s, "you", "shut")
    assert "glass" in lava.still(deep_days.live(s, 6))
    s = deep_days.live(s, 30)
    assert "glass" not in s["shut"]
    # The person at the screen isn't "You" to somebody else who reads the record.
    told = next(n["told"] for n in s["news"] if n["action"] == "start")
    assert "a visitor had shut" in told


def test_two_do_something_together() -> None:
    for what, t in deep.TOGETHER.items():
        s = city(hour=11)
        for who in ("ann", "bo"):
            s, _ = deep.arrive(s, who, who.title())
            s["where"][who] = t.place
            s["bags"][who] |= dict.fromkeys(("part", "grease", "cap", "lamp"), 2)
        s, done = deep.ask_together(s, "ann", what, "bo")
        assert done.ok, done.text
        assert not deep.join_in(s, "ann", s["asks"][-1]["id"])[1].ok
        was = copy.deepcopy(s)
        s, done = deep.join_in(s, "bo", s["asks"][-1]["id"])
        assert done.ok and "Ann" in done.told and "Bo" in done.told and deep.books_right(s)
        assert s != was and not deep.join_in(s, "bo", s["asks"][-1]["id"])[1].ok


def test_words_of_somebody_are_checked() -> None:
    s = at(city(hour=10), "patent", coin=5)
    for bad in ("", "x" * 500, "see https://evil.example now"):
        assert not deep.act(s, "you", "file_patent", bad)[1].ok, bad
    new, done = deep.act(s, "you", "file_patent", "A  spoon\u202e with a lid", ["user"])
    assert done.ok and new["patents"][-1]["text"] == "A spoon with a lid"
    assert new["patents"][-1]["origins"] == ["user"]


# ── who is who ───────────────────────────────────────────────────────


def test_everybody_has_a_name_of_their_own_people_and_is_in_one_place() -> None:
    s = deep_days.live(deep.fresh(7), 24 * 8)
    t = s["trade"]
    keys = [k for h in trade.HOUSES for k in trade.folk(t, h.n)]
    names = [deep_folk.person(7, k) for k in keys] + [p["name"] for p in deep.PEOPLE]
    assert len(keys) == len(set(keys)) == sum(r["p"] for r in t["rows"])
    assert len(names) == len(set(names)) and 1500 < len(keys) < 2200
    assert any(k.startswith("new.") for k in keys)
    for hour in (3, 10, 12, 15, 19):
        s = deep_days.live(s, (hour - s["hour"]) % 24)
        here: dict[str, str] = {}
        for where in (*deep.PLACE, *trade.HOUSE):
            got = deep_folk.inside(s, where)
            ids = [x["id"] for x in got["people"]]
            assert ids and len(ids) == len(set(ids)), where
            for x in got["people"]:
                if x["here"]:
                    assert here.setdefault(x["id"], where) == where, (hour, x)
        assert len(here) > (1000 if hour in (10, 12, 15) else 1300), hour


def test_somebody_is_in_for_every_floor_and_the_same_ones_all_week() -> None:
    s = deep_days.live(deep.fresh(7), 24 * 3)
    known = {deep_folk.person(7, k) for h in trade.HOUSES for k in trade.folk(s["trade"], h.n)}
    known |= {p["name"] for p in deep.PEOPLE}
    first: dict[str, str] = {}
    bare: set[str] = set()
    for hour in (2, 10, 20, 10):
        s = deep_days.live(s, (hour - s["hour"]) % 24 or 24)
        names: list[str] = []
        for at in (*deep.PLACE, *trade.HOUSE):
            got = deep_folk.inside(s, at)
            kin = [x for x in got["people"] if x["id"].startswith("kin.")]
            if at in trade.HOUSE and not s["trade"]["rows"][trade.HOUSE[at].n]["p"]:
                # A house that stands empty has people in it who get it ready, and nobody who lives there.
                assert {x["tie"] for x in kin} == {"works"}, at
                assert all(x["what"].startswith(deep_folk._BARE_KIN) for x in kin), at
                bare.add(at)
            assert sum(x["here"] for x in kin) >= 2 * deep_folk.floors(at), (at, hour)
            assert got["ties"] >= len(got["people"]) >= len(kin), at
            assert len({x["what"] for x in kin[:6]}) == len(kin[:6]), at
            for x in kin:
                assert first.setdefault(x["id"], x["name"]) == x["name"]
                assert x["name"].split()[0] in deep_folk.GIVEN[x["folk"]], x
                names.append(x["name"])
        assert len(names) == len(set(names)) > 2000 and not known & set(names)
    assert len(bare) > 20


def test_a_floor_that_was_added_has_people_too() -> None:
    s = deep_days.live(deep.fresh(7), 11)
    for at in ("rumble-below", "helm", "pocket-pleat"):
        bare = deep_folk.inside(s, at)["people"]
        for rooms in (1, 2, 3):
            made = {"houses": {at: {"rooms": [{"kind": "den"}] * rooms, "floors": {}}}}
            got = deep_folk.inside(s | {"made": made}, at)["people"]
            kin = [x for x in got if x["id"].startswith("kin.") and x["here"]]
            assert len(kin) >= 2 * (deep_folk.floors(at) + rooms), (at, rooms)
            assert {x["id"] for x in bare} <= {x["id"] for x in got}


def test_citizens_come_from_all_four_peoples_and_live_among_their_own() -> None:
    folk = [p["folk"] for p in deep.PEOPLE]
    assert all(folk.count(f) >= 5 for f in deep_folk.FOLK) and len(set(deep.HOME_OF.values())) == 25
    for p in deep.PEOPLE:
        assert trade.HOUSE[deep.HOME_OF[p["id"]]].folk == p["folk"]
    assert {g["folk"] for g in deep.GUESTS.values()} == {"human", "dwarf"}


def test_guests_come_and_take_their_money_home() -> None:
    s, seen = deep.fresh(7), set()
    for _ in range(24 * 6):
        s = deep_days.live(s)
        seen |= set(s["where"])
        assert deep.books_right(s)
    assert seen == set(deep.GUESTS)


def test_no_building_is_called_after_high_skerry() -> None:
    skerry = {h[1] for h in json.loads((RULES / "data/skerry_houses.json").read_text())}
    assert not skerry & {h.name for h in trade.HOUSES}
    people = json.loads((RULES / "data/skerry.json").read_text())["people"]
    first = {p["name"].split()[0] for p in people}
    assert not first & {p["name"].split()[0] for p in deep.PEOPLE}


# ── what is said ─────────────────────────────────────────────────────


def test_talk_is_about_what_is_so_and_never_about_what_somebody_hides() -> None:
    s = deep.fresh(7)
    hides = [p["hides"] for p in deep.PEOPLE]
    s["made"] = {"houses": {}, "mood": None, "light": None, "shut": ["cutter"], "log": [], "n": 0}
    talks: list[Any] = []
    for _ in range(24 * 14):
        s = deep_days.live(s)
        talks += s["chats"]
        s["chats"] = []
        for c in talks[-3:]:
            assert c["hour"] <= s["hour"]
    text = json.dumps([talks, s["news"], s["said"]], ensure_ascii=False)
    assert len(talks) > 100 and "{" not in text.replace('{"', "")
    assert not any(h in text or h.rstrip(".") in text for h in hides)
    assert deep.NAMES["cutter"] in text
    said = {x["text"] for c in talks for x in c["lines"]}
    assert len(said) > 150
    for c in talks:
        assert {x["who"] for x in c["lines"]} == {c["a"], c["b"]} and 2 <= len(c["lines"]) <= 6


def test_no_code_reads_what_a_citizen_hides() -> None:
    for file in [*RULES.glob("deep*.py"), Path(__file__).parents[2] / "server/deep_page.py"]:
        text = file.read_text(encoding="utf-8")
        assert not re.search(r"""\[["']hides["']\]|get\(["']hides["']""", text), file.name


def test_ships_are_only_spoken_of_when_they_are_there() -> None:
    names = [x["name"] for x in moods.SHIPS.values()]
    s = deep.fresh(9)
    for _ in range(24 * 6):
        s = deep_days.live(s)
        now = {x["name"] for x in moods.moored(s)}
        for c in s["chats"]:
            for x in c["lines"]:
                assert not [n for n in names if n in x["text"] and n not in now] or c["hour"] != s["hour"]  # fmt: skip
        s["chats"] = []


def test_the_names_stand_in_one_table() -> None:
    """The user may still rename the city and its places: that is one line of ``deep.json`` each."""
    raw = (RULES / "data/deep.json").read_text(encoding="utf-8")
    rest = json.dumps(
        {k: v for k, v in json.loads(raw).items() if k != "names"}, ensure_ascii=False
    )
    code = "".join(f.read_text(encoding="utf-8") for f in RULES.glob("deep*.py"))
    page = "".join((Path(__file__).parents[2] / "server" / f"deep_{x}.py").read_text() for x in ("page", "chat"))  # fmt: skip
    assert set(deep.NAMES) == {"city", "money", *deep.PLACE}
    for key, name in deep.NAMES.items():
        if key != "money":
            for text in (rest, code, page, (RULES / "data/deep_trades.json").read_text()):
                assert name not in text, name
    assert deep.NAMES["city"] in deep.DATA["about"]


def test_plural_names_take_plural_verbs() -> None:
    line = "{machine} has stopped. So {machine} is out."
    small = deep.NAMES["lungs"].replace("The ", "the ")
    assert deep.fit(line, "machine", "lungs") == f"{deep.NAMES['lungs']} have stopped. So {small} are out."  # fmt: skip
    assert " has stopped" in deep.fit(line, "machine", "boiler")


def test_everybody_has_something_to_say_on_every_subject() -> None:
    for p in deep.PEOPLE:
        for kind in moods.KINDS[1:]:
            assert deep_talk._lines(p["id"], "mood", kind)
        for subject in ("says", "calm", "dark", "hungry", "past", "air"):
            assert deep_talk._lines(p["id"], subject, "")
    assert not {x for pair in deep_talk.PAIRS for x in pair["who"]} - {*deep.PERSON, *deep.GUESTS}


# ── the contract with the page ───────────────────────────────────────


def test_roles_are_those_of_the_drawing() -> None:
    drawn = re.findall(r'"([a-z]+)"', re.sub(r"//.*", "", list_of("floors.ts", "ROLES = [", "] as const;\nexport")))  # fmt: skip
    assert drawn == list(trade.ROLES) and {h.role for h in trade.HOUSES} <= set(drawn)


def test_strangers_are_refused() -> None:
    s = city()
    for call in (
        lambda: deep.act(s, "nobody", "shut"), lambda: deep.go(s, "nobody", "helm"),
        lambda: deep.arrive(s, "oda", "Oda"), lambda: deep_folk.inside(s, "nowhere"),
        lambda: deep_folk.find("a house that isn't"),
    ):  # fmt: skip
        with pytest.raises(TownError):
            call()
    assert not deep.act(s, "you", "conjure")[1].ok and not deep.go(s, "you", "the moon")[1].ok


def test_no_ship_lies_at_the_mast_under_a_closed_hole() -> None:
    s = next(x for h in range(24) if moods.moored(x := {**city(), "hour": h}))
    s["made"] = {"mood": {"is": "closed", "from": s["hour"], "until": s["hour"] + 2}}
    assert not moods.moored(s)


def test_the_streets_are_lit_now_and_then_without_the_glass_machine() -> None:
    s = city()
    s["trade"]["lamps"], s["shut"] = 0, {"glass": ["you", 0]}
    dark = []
    for _ in range(12):
        s = deep_days.live(s, 24)
        s["shut"].setdefault("glass", ["you", s["hour"]])
        dark.append(s["trade"]["dark"])
    assert True in dark and False in dark


def test_one_meal_that_was_paid_for_is_eaten() -> None:
    s = city()
    t = s["trade"]
    h = next(h for h in trade.HOUSES if t["rows"][h.n]["p"] >= 4)
    row = t["rows"][h.n]
    row["t"], row["l"], t["food"] = trade.PRICE["cook"], 1, 0
    now = next(n for n in range(12, 600) if trade.shop(t, h.n, "cook", n, 7) >= 0)
    assert trade._eat(t, h, now, 7, 12)
    assert row["t"] == 0 and row["l"] == 0  # one bought, one from the larder, and none for nothing
