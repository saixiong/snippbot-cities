"""Northhold, rule by rule: its buildings and roles, weather and warmth, the books, what a visitor can do, the orders
of the chat, and the city in a file."""

from __future__ import annotations

import copy
import json
from collections import Counter
from pathlib import Path
from typing import Any

import pytest

from cities import TownError
from cities import northhold as base
from cities import northhold_acts as acts
from cities import northhold_days as days
from cities import northhold_folk as folk
from cities import northhold_rooms as rooms
from cities import northhold_trade as trade
from cities.northhold_life import Hold

DATA = Path(base.__file__).parent / "data"


@pytest.fixture(scope="module")
def day1() -> dict[str, Any]:
    return days.live(base.fresh(7), 24)


def city(hour: int = 0, seed: int = 7) -> dict[str, Any]:
    s = base.fresh(seed)
    if hour:
        for _ in range(hour // 24):
            s = days.live(s, 24)
        if hour % 24:
            s = days.live(s, hour % 24)
    s, _ = acts.arrive(s, base.VISITOR, "You")
    return s


# ── buildings ──


def test_every_building_of_the_register_is_in_the_rules_with_a_role() -> None:
    rows = json.loads((DATA / "northhold_houses.json").read_text(encoding="utf-8"))
    houses = [r for r in rows if r[1] != "place"]
    assert len(base.HOUSES) == len(houses) > 600
    assert {r[0] for r in rows if r[1] == "place"} <= set(base.PLACE)  # every drawn place has rules
    assert all(h["role"] in base.ROLES for h in base.HOUSES)


def test_each_building_has_the_trade_and_name_of_the_rooms_table() -> None:
    """Roles and names come from lane rooms' one table (``rooms/names.ts``), through the register's file."""
    rows = {r[0]: r for r in json.loads((DATA / "northhold_houses.json").read_text(encoding="utf-8"))}
    for h in base.HOUSES:
        assert h["role"] == rows[h["id"]][5] and base.spot_name(h["id"]) == rows[h["id"]][6]
    for p in base.PLACES:
        if p["id"].startswith("castle-"):
            assert p["name"] == rows[p["id"]][6] and p["tier"] == 3


@pytest.mark.parametrize("tier", [0, 1, 2])
def test_each_tier_can_eat_and_keep_house(tier: int) -> None:
    roles = Counter(h["role"] for h in base.HOUSES if h["tier"] == tier)
    assert sum(roles[r] for r in trade.FOOD) >= 6 and roles["home"] >= 20


def test_without_the_rooms_table_the_rules_give_their_own_shares(monkeypatch: pytest.MonkeyPatch) -> None:
    rows = json.loads((DATA / "northhold_houses.json").read_text(encoding="utf-8"))
    monkeypatch.setattr(base, "load_data", lambda name: [r[:5] for r in rows] if name == "northhold_houses" else None)
    houses = base._houses()
    for tier, share in enumerate(base.SHARE):
        mine = [h for h in houses if h["tier"] == tier and h["kind"] == "house"]
        roles = Counter(h["role"] for h in mine)
        for role, per in share.items():
            assert roles[role] == round(len(mine) * per / 100), role


def test_homes_of_northleg_keep_the_watch_and_northbod_the_nobles() -> None:
    s = base.fresh()
    jobs = Counter(
        (base.HOUSES[n]["tier"], r["job"]) for n, r in enumerate(s["trade"]["rows"]) if base.HOUSES[n]["role"] == "home"
    )
    assert max((j for (t, j) in jobs if t == 1), key=lambda j: jobs[(1, j)]) == "watch"
    assert max((j for (t, j) in jobs if t == 2), key=lambda j: jobs[(2, j)]) == "purse"
    assert {j for (t, j) in jobs if t == 0} >= {*base.MINES, "sorting", "yard", "wool", "goods"}


def test_guards_are_enough_for_every_gate_on_every_watch() -> None:
    s = base.fresh()
    assert s["trade"]["roster"]["watch"] // 3 >= trade.NEED_WATCH


# ── chance, weather, warmth, the great event ──


def test_the_same_seed_gives_the_same_city_and_another_seed_another() -> None:
    a = days.live(base.fresh(7), 24)
    b = days.live(base.fresh(7), 24)
    c = days.live(base.fresh(8), 24)
    assert a == b
    assert a["trade"] != c["trade"]


def test_weather_has_its_shares_and_a_quiet_start() -> None:
    s = base.fresh(3)
    assert all(base.weather(s, h) == "clear" for h in range(base.QUIET))
    seen = Counter(base.weather(s, h) for h in range(base.QUIET, base.QUIET + 6 * 4000))
    share = {k: v * 100 / sum(seen.values()) for k, v in seen.items()}
    assert 3 < share["blizzard"] < 11 and 9 < share["frost"] < 17 and 20 < share["snow"] < 30
    assert 25 < share["clear"] < 35


def test_the_forecast_is_what_comes() -> None:
    s = city(40)
    told = {n: base.weather(s, n) for n in (3, 6, 9, 12)}
    for n, w in told.items():
        assert base.weather(days.live(s, n)) == w


def test_it_is_mild_inside_while_it_snows_outside_and_cold_without_crystals() -> None:
    s = base.fresh()
    s["made"]["sky"] = {"is": "snow", "from": 0, "until": 999}
    snow = base.warmth(s)
    assert snow >= 60
    s["made"]["sky"]["is"] = "frost"
    assert base.warmth(s) < snow  # bitter frost leaves the crystals less to draw
    s["trade"]["crystals"] = 0
    assert base.warmth(s) < 40
    s["trade"]["crystals"], s["trade"]["flow"] = 90, 0
    assert base.warmth(s) < snow


def test_kingsnight_comes_every_seventh_day_in_the_evening() -> None:
    s = base.fresh()
    first = base.next_kingsnight(s)
    assert first == 6 * 24 + 18
    assert not base.kingsnight(s, first - 1) and base.kingsnight(s, first) and base.kingsnight(s, first + 5)
    assert not base.kingsnight(s, first + 6)
    s["hour"] = first + 2
    assert base.next_kingsnight(s) == first
    s["hour"] = first + 7
    assert base.next_kingsnight(s) == first + 7 * 24


# ── the books ──


@pytest.mark.parametrize("seed", [7, 11])
def test_money_only_moves_every_hour_for_ten_days(seed: int) -> None:
    s = base.fresh(seed)
    for _ in range(240):
        s = days.live(s, 1)
        assert trade.books_hold(s), s["hour"]


def test_a_coin_made_from_nothing_breaks_the_books() -> None:
    s = base.fresh()
    s["trade"]["rows"][0]["c"] += 1
    assert not trade.books_hold(s)


def test_a_day_in_one_go_is_a_day_hour_by_hour() -> None:
    s = base.fresh(5)
    a = days.live(s, 24)
    b = s
    for _ in range(24):
        b = days.live(b, 1)
    assert a["trade"] == b["trade"] and a["hour"] == b["hour"]


def test_live_refuses_more_than_a_day() -> None:
    with pytest.raises(ValueError):
        days.live(base.fresh(), 25)


# ── a visitor ──


def at(s: dict[str, Any], place: str) -> dict[str, Any]:
    s, done = acts.go(s, base.VISITOR, place)
    assert done.ok, done.text
    return s


def test_every_action_of_every_place_is_known_and_described() -> None:
    for p in base.PLACES:
        for a in p["actions"]:
            assert a in acts.ACTIONS, (p["id"], a)
            assert acts.ACTIONS[a].name and acts.ACTIONS[a].what


def test_digging_puts_ore_in_the_mouth_and_pays_from_the_crown(day1: dict[str, Any]) -> None:
    s, _ = acts.arrive(day1, "you", "You")
    s = at(s, "deeplode")
    new, done = acts.act(s, "you", "dig")
    assert done.ok
    assert new["trade"]["pits"]["deeplode"] == s["trade"]["pits"]["deeplode"] + 2
    assert new["coin"]["you"] == s["coin"]["you"] + 3 and new["trade"]["crown"] == s["trade"]["crown"] - 3
    assert trade.books_hold(new)
    assert ["pits", sum(s["trade"]["pits"].values()), sum(new["trade"]["pits"].values())] in done.changes


def test_a_refusal_changes_nothing_and_says_why(day1: dict[str, Any]) -> None:
    s, _ = acts.arrive(day1, "you", "You")
    s = at(s, "deeplode")
    s["trade"]["pits"]["deeplode"] = trade.PIT
    before = copy.deepcopy(s)
    new, done = acts.act(s, "you", "dig")
    assert not done.ok and "thrum" in done.text
    assert new == before


def test_a_shut_link_refuses_its_work() -> None:
    s = city(30)
    s["cut"]["mines"] = True
    _, done = acts.act(at(s, "starshaft"), "you", "dig")
    assert not done.ok and "barred" in done.text


def test_nobody_buys_without_coin() -> None:
    s = city(30)
    s["coin"]["you"] = 0
    _, done = acts.act(at(s, "yard"), "you", "feed")
    assert not done.ok and ("coin" in done.text or "eaten" in done.text)


def test_northhead_wants_a_pass_and_two_watches_give_one() -> None:
    s = city(30)
    _, done = acts.go(s, "you", "castle")
    assert not done.ok and "pass" in done.text
    s = at(s, "barracks")
    s, d1 = acts.act(s, "you", "stand_watch")
    s, again = acts.act(s, "you", "stand_watch")
    assert d1.ok and not again.ok  # not twice in one hour
    s = days.live(s, 1)
    s, d2 = acts.act(s, "you", "stand_watch")
    assert d2.ok and "pass" in d2.text and s["bags"]["you"]["pass"] == 1
    _, done = acts.go(s, "you", "castle")
    assert done.ok


@pytest.mark.parametrize("action", sorted(acts.HOURLY))
def test_what_pays_a_visitor_is_done_once_an_hour(action: str) -> None:
    """Audit A10: carrying water 900 times in one hour emptied the crown."""
    place = next(p["id"] for p in base.PLACES if action in p["actions"])
    s = city(40)
    s["bags"]["you"] = {"pass": 1}
    s["coin"]["you"] = 0 if action == "eat" else s["coin"]["you"]
    s = at(s, place)
    s["trade"]["pits"] = dict.fromkeys(base.MINES, 0)
    s["trade"]["ore"] = dict.fromkeys(base.MINES, 50)
    s["trade"]["fed"] = 0
    s["trade"]["store"].update(wool=10, iron=10, tools=0)
    s["hour"] = next(h for h in range(s["hour"], s["hour"] + 48) if base.weather(s, h - s["hour"]) != "blizzard"
                     and any(b["lands"] <= h < b["leaves"] for b in trade.boats_today({**s, "hour": h})))
    first, done = acts.act(s, "you", action)
    assert done.ok, (action, done.text)
    again, twice = acts.act(first, "you", action)
    assert not twice.ok and "this hour" in twice.text and again == first
    _, later = acts.act({**first, "hour": first["hour"] + 1}, "you", action)
    assert "this hour" not in later.text  # the next hour it may be done again


def test_an_action_of_another_place_is_refused_with_what_can_be_done() -> None:
    s = at(city(30), "market")
    _, done = acts.act(s, "you", "dig")
    assert not done.ok and "Buy bread" in done.text


def test_selling_a_cut_stone_pays_from_the_exchange_and_fills_its_store() -> None:
    s = at(city(30), "exchange")
    s["bags"]["you"] = {"cut": 1}
    new, done = acts.act(s, "you", "sell", "cut")
    assert done.ok and new["coin"]["you"] == s["coin"]["you"] + 8 and new["trade"]["ex"]["cut"] == s["trade"]["ex"]["cut"] + 1
    assert "cut" not in new["bags"]["you"] and trade.books_hold(new)


def test_kingsnight_lets_one_dance_and_not_before() -> None:
    s = city(30)
    s["bags"]["you"] = {"pass": 1}
    _, done = acts.act(at(s, "ballroom"), "you", "dance")
    assert not done.ok and "Kingsnight" in done.text
    s["hour"] = base.next_kingsnight(s) + 1
    _, done = acts.act(at(s, "ballroom"), "you", "dance")
    assert done.ok


# ── orders of the chat ──


def test_shut_and_open_a_link_and_undo() -> None:
    s = base.fresh()
    s, text = rooms.change(s, {"do": "shut", "link": "the thrums"})
    assert s["cut"] == {"mammoths": True} and "thrums" in text
    with pytest.raises(TownError, match="already"):
        rooms.change(s, {"do": "close", "link": "mammoths"})
    s2, _ = rooms.change(s, {"do": "open", "link": "mammoths"})
    assert s2["cut"] == {}
    s3, _ = rooms.change(s2, {"do": "undo"})
    assert s3["cut"] == {"mammoths": True}
    s4, _ = rooms.change(s3, {"do": "undo"})
    assert s4["cut"] == {} and not s4["made"]["log"]
    with pytest.raises(TownError, match="nothing to undo"):
        rooms.change(s4, {"do": "undo"})


def test_an_ordered_sky_holds_and_does_what_such_weather_does() -> None:
    s, text = rooms.change(base.fresh(), {"do": "sky", "weather": "blizzard", "hours": "48"})
    assert "48 hours" in text
    assert base.weather(s) == "blizzard" and base.weather(s, 47) == "blizzard" and base.weather(s, 48) != "blizzard"
    assert days.live(days.live(s, 24), 24)["trade"]["caravan"] is None  # the first caravan was held by the snow
    assert days.live(days.live(base.fresh(), 24), 24)["trade"]["caravan"] == 1


def test_unknown_words_and_keys_are_refused_with_the_known_ones() -> None:
    s = base.fresh()
    with pytest.raises(TownError, match="Known"):
        rooms.change(s, {"do": "explode"})
    with pytest.raises(TownError, match="don't know"):
        rooms.change(s, {"do": "shut", "link": "mines", "rm": "-rf"})
    with pytest.raises(TownError, match="no such link"):
        rooms.change(s, {"do": "shut", "link": "dragons"})
    with pytest.raises(TownError, match="Weather"):
        rooms.change(s, {"do": "sky", "weather": "lava"})


def test_things_on_a_floor_are_added_taken_and_painted_and_kept_within_limits() -> None:
    home = next(h["id"] for h in base.HOUSES if h["floors"] >= 2)
    s, text = rooms.change(base.fresh(), {"do": "add_thing", "where": home, "floor": "2", "what": "lamps", "count": "2", "colour": "copper"})
    assert "2 x lamp" in text
    f = s["made"]["houses"][home]["floors"]["2"]
    assert [m["what"] for m in f["more"]] == ["lamp", "lamp"] and f["more"][0]["colour"] == rooms.COLOURS["copper"]
    s, _ = rooms.change(s, {"do": "take_thing", "where": home, "floor": "2", "what": "lamp", "count": "1"})
    assert len(s["made"]["houses"][home]["floors"]["2"]["more"]) == 1
    s, _ = rooms.change(s, {"do": "paint", "where": home, "floor": "2", "walls": "#112233", "light": "1.5"})
    assert s["made"]["houses"][home]["floors"]["2"]["wall"] == "#112233"
    with pytest.raises(TownError, match="floors 1 to"):
        rooms.change(s, {"do": "add_thing", "where": home, "floor": "40", "what": "lamp"})
    with pytest.raises(TownError, match="0.4 to 1.8"):
        rooms.change(s, {"do": "paint", "where": home, "light": "9"})
    with pytest.raises(TownError, match="12 added"):
        for _ in range(3):
            s, _ = rooms.change(s, {"do": "add_thing", "where": home, "what": "chair", "count": "6"})
    with pytest.raises(TownError, match="no chair"):
        rooms.change(base.fresh(), {"do": "take_thing", "where": home, "what": "chair"}, {"chair": 0})


def test_light_changes_only_the_picture() -> None:
    s, _ = rooms.change(base.fresh(), {"do": "light", "hour": "night"})
    assert s["made"]["light"] == 23 and s["hour"] == 0
    s, _ = rooms.change(s, {"do": "light", "hour": "own"})
    assert s["made"]["light"] is None


# ── words and insides ──


def test_place_words_follow_the_state_without_numbers() -> None:
    s = city(30)
    for p in base.PLACES:
        text = days.place_now(s, p["id"])
        assert text and not any(ch.isdigit() for ch in text.replace("twelve", "")), (p["id"], text)
    s["cut"]["trolley"] = True
    assert "still" in days.place_now(s, "lowstation")


def test_inside_a_home_everybody_has_a_name_and_a_place_at_the_hour() -> None:
    s = city(30)
    home = next(h["id"] for h in base.HOUSES if h["role"] == "home" and h["tier"] == 0)
    got = folk.inside(s, home)
    assert got["people"] and all(p["name"] and p["what"] for p in got["people"])
    assert len({p["id"] for p in got["people"]}) == len(got["people"])
    place = folk.inside(s, "smithy")
    assert any(p["name"] == "Durgin Coalbrow" for p in place["people"])


def panel_faults(text: str, where: str) -> list[str]:
    """What is wrong with what the panel says about a building now: it must be whole sentences, say who keeps it."""
    out = []
    parts = [x for x in text.replace("; ", ", ").split(". ") if x]
    if not text.endswith("."):
        out.append(f"{where}: does not end a sentence: {text!r}")
    for p in parts:
        if not p[0].isupper() or len(p.split()) < 3:
            out.append(f"{where}: not a sentence: {p!r}")
    if len(parts) < 2:
        out.append(f"{where}: says less than who keeps it and what happens now: {text!r}")
    return out


def test_every_building_says_who_keeps_it_and_what_happens_there_now() -> None:
    s = city(30)
    wrong = []
    for hour in (3, 10, 15, 22):
        s["hour"] = (s["hour"] // 24) * 24 + hour
        for h in base.HOUSES:
            text = folk.in_words(s, h["id"])
            wrong += panel_faults(text, h["id"])
            if "Nobody" not in text and folk.name_of(s["seed"], h["id"], 0) not in text and "crown" not in text:
                wrong.append(f"{h['id']}: names nobody who keeps it: {text!r}")
        for p in base.PLACES:
            wrong += panel_faults(folk.in_words(s, p["id"]), p["id"])
    assert len(base.HOUSES) > 650 and len(base.PLACES) > 30
    assert wrong[:5] == []
    # Shown to fail on a fault: the old panel's "A hall in Northbod." with "home." after it.
    assert panel_faults("A hall in Northbod. home.", "x") and panel_faults("A home in Northfoot, 3 live here.", "x")


def keep_faults(day: str, night: str) -> list[str]:
    """A castle tower is a home and a court: by night it says who sleeps there and who keeps watch."""
    out = []
    if "sleep" not in night or not ("watch" in night or "guard" in night):
        out.append(f"the night doesn't say who sleeps and who watches: {night!r}")
    if day == night or len(day.split()) < 6:
        out.append(f"the day doesn't say who works there: {day!r}")
    return out


def test_every_castle_tower_says_who_sleeps_and_who_keeps_watch() -> None:
    s = city(30)
    keeps = [p["id"] for p in base.PLACES if str(p["id"]).startswith("castle-")]
    assert len(keeps) == 6
    wrong = []
    for k in keeps:
        s["hour"] = (s["hour"] // 24) * 24 + 15
        day = days.place_now(s, k)
        s["hour"] = (s["hour"] // 24) * 24 + 2
        wrong += [f"{k}: {x}" for x in keep_faults(day, days.place_now(s, k))]
    assert wrong == []
    # Shown to fail on what a tower said before.
    assert keep_faults("Open.", "Closed for the night.")


def test_nobody_in_the_page_hears_what_a_citizen_hides() -> None:
    assert all("hides" in p for p in base.PEOPLE)
    assert all(p["start"] < p["end"] and p["work"] in base.PLACE and p["after"] in base.PLACE for p in base.PEOPLE)
    assert {p["id"] for p in base.PEOPLE} == set(days.WORK)


# ── the city in a file ──


def test_the_file_keeps_state_and_record_together(tmp_path: Path) -> None:
    h = Hold(str(tmp_path / "n.db"))
    h.advance(30)
    h.arrive("you", "You")
    h.arrive("you", "You")  # not twice
    assert len([r for r in h.record(50, folk=False) if r["action"] == "arrive"]) == 1
    done = h.do(lambda s: acts.act(acts.go(s, "you", "deeplode")[0], "you", "dig"))
    assert done.ok
    h.close()
    again = Hold(str(tmp_path / "n.db"))
    assert again.state()["hour"] == 30 and again.state()["coin"]["you"] == acts.BROUGHT + 3
    assert again.record(1, folk=False)[0]["action"] == "dig"
    assert again.record(5, folk=True)
    again.close()


def test_the_clock_catches_up_a_day_at_a_time_and_pauses(tmp_path: Path) -> None:
    h = Hold(str(tmp_path / "n.db"))
    h.run(True, 0.0, 60)
    assert h.catch_up(60 * 30, 60) == 30 and h.state()["hour"] == 30
    h.run(False, 60 * 30 + 30, 60)
    assert h.catch_up(60 * 100, 60) == 0
    h.run(True, 60 * 100, 60)
    assert h.catch_up(60 * 100 + 31, 60) == 1  # the half hour from before the pause counts
    h.close()


def test_a_failed_order_leaves_the_file_as_it_was(tmp_path: Path) -> None:
    h = Hold(str(tmp_path / "n.db"))
    before = h.state()
    with pytest.raises(TownError):
        h.make({"do": "shut", "link": "dragons"})
    assert h.state() == before
    h.close()
