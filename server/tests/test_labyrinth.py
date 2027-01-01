"""Labyrinth, rule by rule: the glim loop, the Kindling, the Hush, the debt-cords, the places, the orders, the folk."""

from __future__ import annotations

import copy
import json
import re
from pathlib import Path
from typing import Any

import pytest

from cities import TownError
from cities import labyrinth as rules
from cities import labyrinth_days as days
from cities import labyrinth_folk as folk
from cities import labyrinth_glim as glim
from cities import labyrinth_moods as moods
from cities import labyrinth_rooms as rooms
from cities import labyrinth_trade as trade

RULES = Path(rules.__file__).parent
SCENE = Path(__file__).parents[2]


def city(seed: int = 7, hour: int = 8, sky: str = "clear") -> dict[str, Any]:
    """A city with a visitor at the gate, at an hour and under a sky of the test's own."""
    s = rules.fresh(seed)
    s["hour"] = hour
    s["made"]["mood"] = {"is": sky, "from": 0, "until": 10**6}
    s, _ = rules.arrive(s, rules.VISITOR, "You")
    return s


def at(s: dict[str, Any], place: str) -> dict[str, Any]:
    s, _ = rules.go(s, rules.VISITOR, place)
    return s


def lived(s: dict[str, Any], hours: int) -> dict[str, Any]:
    while hours > 0:
        s = days.live(s, min(24, hours))
        hours -= 24
    return s


def to_dusk(s: dict[str, Any]) -> dict[str, Any]:
    """Lives until the hour of the Kindling has passed."""
    return lived(s, (moods.DUSK - s["hour"] % 24) % 24 or 24)


# ── the loop ──
def test_a_fresh_loop_is_whole_and_its_books_are_right() -> None:
    s = city()
    assert glim.whole_loop(s)
    assert glim.books_right(s["glim"])
    for arm in glim.ARMS:
        way = glim.follow(s, arm)
        assert way[0] == way[-1] == "underglow"
        assert [x for x in way if x in glim.STATION_NAME] == list(glim.ARMS[arm])
        assert way.index("cups") < way.index("bowl") < way.index("heart") < way.index("lip")


@pytest.mark.parametrize("link", ["thirst", "ripen", "pour", "giving"])
def test_closing_a_link_of_the_loop_breaks_the_way_of_every_drop(link: str) -> None:
    s = city()
    s, _ = rooms.change(s, {"do": "close", "what": link})
    assert not glim.whole_loop(s)
    for arm in glim.ARMS:
        assert glim.follow(s, arm)[-1] != "underglow" or len(glim.follow(s, arm)) == 1


def test_closing_an_arm_breaks_its_way_only() -> None:
    s = city()
    s, _ = rooms.change(s, {"do": "close", "what": "the dusk arm"})
    assert glim.follow(s, "dawn")[-1] == "underglow"
    assert "heart" not in glim.follow(s, "dusk")


def test_the_books_of_the_loop_stay_right_through_rain_and_spill() -> None:
    s = city(sky="rain")
    more = glim.WATER_MAX - 10 - s["glim"]["water"]
    s["glim"]["water"] += more
    s["glim"]["began"] += more  # the test's own water, counted as if it had always been there
    s = lived(s, 72)
    assert s["glim"]["rained"] > 0 and s["glim"]["spilled"] > 0
    assert glim.books_right(s["glim"])


def test_the_thirst_drinks_by_day_only() -> None:
    s = city(hour=1)
    s = lived(s, 3)  # 01:00 to 04:00
    assert s["glim"]["rising"] <= glim.fresh()["rising"]
    before = s["glim"]["water"]
    s["hour"] = 9
    s = lived(s, 3)
    assert s["glim"]["water"] < before


def test_the_kindling_lights_both_arms_and_holds_a_third_back() -> None:
    s = city(hour=12)
    s["glim"]["got"] = dict.fromkeys(s["glim"]["got"], 0)
    s["glim"]["cups"], s["glim"]["held"] = 1800, 0
    s = to_dusk(s)
    g = s["glim"]
    assert all(glim.station_power(s, x) == 100 for x in glim.CHANNELS)
    assert g["held"] > 0 and g["pour"] > 0
    assert g["pour"] <= glim.POUR_WANT
    assert s["kindled"][-1]["reached"] == [*glim.BOUGHS, *rules.STATIONS]
    assert any(n["action"] == "kindling" for n in s["news"])


def test_the_glim_runs_down_an_arm_and_the_last_station_gets_what_is_left() -> None:
    s = city(hour=17)  # an hour before dusk: little more ripens
    # Enough for the boughs of each arm and two stations, no more.
    per_arm = 2 * glim.STATION_NEED + 4 * glim.BOUGH_NEED
    s["glim"]["cups"] = per_arm * 2 * 3 // 2
    s = to_dusk(s)
    dawn = [glim.station_power(s, x) for x in glim.ARMS["dawn"]]
    assert dawn[0] == 100 and dawn[-1] < 100
    assert dawn == sorted(dawn, reverse=True)
    colours = [s["glim"]["colour"][x] for x in glim.ARMS["dawn"]]
    order = [c for _, c in glim.COLOURS]
    assert [order.index(c) for c in colours] == sorted(order.index(c) for c in colours)


def test_a_closed_channel_lets_the_glim_by_to_the_next_station() -> None:
    def kitchen_after(cut: str) -> int:
        s = city(hour=17)
        s["glim"]["cups"] = 600  # the kitchen gets only part of its share, unless one above it lets the glim by
        if cut:
            s, _ = rooms.change(s, {"do": "close", "what": cut})
        return glim.station_power(to_dusk(s), "kitchen")

    assert kitchen_after("laddering") > kitchen_after("")


def test_closing_an_arm_darkens_its_whole_side_and_nothing_else() -> None:
    s = city()
    s = lived(s, 30)
    s, _ = rooms.change(s, {"do": "close", "what": "dawn"})
    for x in glim.CHANNELS:
        side = glim.BOUGH_ARM.get(x) or ("dawn" if x in glim.ARMS["dawn"] else "dusk")
        assert (glim.station_power(s, x) == 0) == (side == "dawn"), x


def test_a_closed_arm_takes_no_glim_at_the_kindling() -> None:
    s = city(hour=17)
    s, _ = rooms.change(s, {"do": "close", "what": "dusk"})
    g = to_dusk(s)["glim"]
    for x in glim.CHANNELS:
        side = glim.BOUGH_ARM.get(x) or ("dawn" if x in glim.ARMS["dawn"] else "dusk")
        assert (g["got"][x] == 0) == (side == "dusk"), x


def test_a_held_cup_pours_nothing_and_the_city_stays_dark() -> None:
    s = city(hour=12)
    s, _ = rooms.change(s, {"do": "close", "what": "the kindling"})
    s = to_dusk(s)
    assert s["glim"]["pour"] == 0
    assert all(glim.station_power(s, x) == 0 for x in glim.CHANNELS)
    assert "held" in days.kindling_words(s)


def test_the_hush_falls_when_the_pour_is_thin_and_lifts_when_it_is_whole_again() -> None:
    s = city(hour=17)
    s["glim"]["cups"] = glim.NEED // 2
    s = to_dusk(s)
    assert s["glim"]["hush"] and moods.mood(s) == "hush"
    assert any(n["action"] == "hush" and "fell" in n["told"] for n in s["news"])
    assert trade.asking(s) < trade.ASKING
    s["glim"]["cups"] = glim.CUPS_MAX
    s["glim"]["held"] = glim.HELD_MAX
    s = to_dusk(s)
    assert not s["glim"]["hush"]
    assert any(n["action"] == "hush" and "lifted" in n["told"] for n in s["news"])


def test_the_held_third_feeds_the_lifts_and_they_slow_without_it() -> None:
    s = city(hour=8)
    s["glim"]["held"] = glim.LIFT_NEED // 2
    s = lived(s, 1)
    assert 0 < glim.lift_power(s) < 100
    s = lived(s, 1)
    assert glim.lift_power(s) == 0
    assert trade.travel(s) < 1


def test_stations_agree_with_the_drawing() -> None:
    """The stations' order on each arm, as ``glim.ts`` has it in WANT."""
    text = (SCENE / "src/laby/glim.ts").read_text(encoding="utf-8")
    want = re.findall(r'\["(\w+)", "([^"]+)", "(dawn|dusk)"', text.partition("const WANT")[2].partition("];")[0])
    assert [tuple(w) for w in want] == [tuple(s) for s in glim.STATIONS]


def test_boughs_and_their_caps_agree_with_the_drawing() -> None:
    plan = (SCENE / "src/laby/plan.ts").read_text(encoding="utf-8")
    boughs = re.findall(r'\["(\w+)", "\w+", "', plan.partition("const BOUGH_NAMES")[2].partition("];")[0])
    caps = re.findall(r'\["(\w+)", "The ', plan.partition("const CAP_FORMS")[2].partition("];")[0])
    assert tuple(boughs) == glim.BOUGHS
    assert tuple(caps) == tuple(glim.CAP_OF[b] for b in glim.BOUGHS)


# ── the debt-cords ──
def test_a_favour_ties_a_knot_in_both_cords_and_returning_unties_both() -> None:
    t = trade.fresh(7)
    t["cords"], t["owed"], t["knots"] = {}, [0] * len(trade.HOMES), 0
    trade.tie(t, "3", 9)
    assert trade.owes(t, "3") == 1 and t["owed"][9] == 1 and trade.books_right(t)
    assert trade.untie(t, "3") == 9
    assert trade.owes(t, "3") == 0 and t["owed"][9] == 0 and trade.books_right(t)
    assert t["helping"][trade.CRAFT[9]] == trade.HELP


def test_a_favour_back_unties_instead_of_tying() -> None:
    t = trade.fresh(7)
    t["cords"], t["owed"], t["knots"] = {}, [0] * len(trade.HOMES), 0
    trade.tie(t, "3", 9)
    trade.tie(t, "9", 3)
    assert t["knots"] == 0 and trade.books_right(t)


def test_nobody_ties_a_knot_with_themselves() -> None:
    t = trade.fresh(7)
    before = t["knots"]
    trade.tie(t, "4", 4)
    assert t["knots"] == before


def test_a_new_city_has_no_bare_cord_and_right_books() -> None:
    t = rules.fresh(7)["trade"]
    assert trade.books_right(t)
    assert all(trade.owes(t, str(n)) or t["owed"][n] for n in range(len(trade.HOMES)))


def test_a_home_that_went_hungry_is_brought_soup_by_its_neighbours() -> None:
    hour = trade.MEAL["day"]
    n = trade.MEALS_AT[hour][0]
    s = city(hour=hour)
    t = s["trade"]
    t["food"] = t["harvest"] = 0.0
    t["homes"][n][0] = 1  # hungry since yesterday
    before = trade.owes(t, str(n))
    trade._meals(s, hour)
    assert t["homes"][n][0] == 0, "a home went hungry two days running"
    assert trade.owes(t, str(n)) == before + 1  # and owes its neighbours a knot for the soup
    assert trade.books_right(t)


def test_eating_ties_a_knot_and_stirring_unties_it() -> None:
    s = at(city(hour=13), "kitchen")
    s, done = rules.act(s, rules.VISITOR, "eat")
    assert done.ok and ("cord", 0, 1) in done.changes
    s, done = rules.act(s, rules.VISITOR, "eat")
    assert not done.ok and "stirs" in done.text
    s, done = rules.act(s, rules.VISITOR, "stir")
    assert done.ok and ("cord", 1, 0) in done.changes
    assert trade.books_right(s["trade"])


def test_stirring_with_a_bare_cord_is_refused_and_changes_nothing() -> None:
    s = at(city(), "kitchen")
    after, done = rules.act(s, rules.VISITOR, "stir")
    assert not done.ok and "bare" in done.text
    assert after == s


def test_the_kitchen_without_glim_says_why() -> None:
    s = at(city(), "kitchen")
    s, _ = rooms.change(s, {"do": "close", "what": "dawn"})
    s, _ = rules.act(s, rules.VISITOR, "eat")
    _, done = rules.act(s, rules.VISITOR, "stir")
    assert not done.ok and "dawn arm" in done.text


# ── places ──
@pytest.mark.parametrize("action", sorted(rules.ACTIONS))
def test_every_action_either_works_or_refuses_without_changing_anything(action: str) -> None:
    place = next(p["id"] for p in rules.PLACES if action in p["actions"])
    for hour in (3, 13, moods.DUSK):
        s = at(city(hour=hour), place)
        after, done = rules.act(s, rules.VISITOR, action, "Good evening, Anwe.")
        if done.ok:
            assert done.text and "{" not in done.text
            assert done.told.startswith("{who}")
        else:
            assert after == s, f"{action} at {hour} was refused but changed the city"
            assert done.text.endswith((".", "!", "?"))


def test_a_refusal_never_keeps_half_of_what_was_done(monkeypatch: pytest.MonkeyPatch) -> None:
    def half(s: dict[str, Any], who: str) -> tuple[str, str]:
        s["trade"]["food"] -= 50  # done, and then
        raise rules.Refused("Not after all.")

    monkeypatch.setitem(rules.ACTIONS, "eat", rules.Action("Eat", "", half))
    s = at(city(), "kitchen")
    after, done = rules.act(s, rules.VISITOR, "eat")
    assert not done.ok and after == s and after["trade"]["food"] == s["trade"]["food"]


def test_an_action_of_another_place_is_refused() -> None:
    s = at(city(), "heart")
    after, done = rules.act(s, rules.VISITOR, "eat")
    assert not done.ok and after == s


def test_the_moonmarket_opens_only_at_night() -> None:
    _, by_day = rules.act(at(city(hour=13), "moonmarket"), rules.VISITOR, "trade_night")
    _, by_night = rules.act(at(city(hour=22), "moonmarket"), rules.VISITOR, "trade_night")
    assert not by_day.ok and by_night.ok


def test_only_the_lost_find_the_house_of_wrong_turns() -> None:
    s = at(city(), "wrong")
    _, done = rules.act(s, rules.VISITOR, "find_inn")
    assert not done.ok
    s = at(s, "elsewhere-1")
    s, done = rules.act(s, rules.VISITOR, "borrow_wick")
    assert done.ok
    _, done = rules.act(at(s, "wrong"), rules.VISITOR, "find_inn")
    assert done.ok


def test_the_asking_sometimes_says_no() -> None:
    answers = set()
    for hour in range(8, 60):
        s = at(city(hour=hour), "upside")
        _, done = rules.act(s, rules.VISITOR, "pick_swing")
        answers.add(done.ok)
    assert answers == {True, False}


def test_a_flower_refuses_what_may_not_be_said() -> None:
    s = at(city(), "post")
    _, good = rules.act(s, rules.VISITOR, "whisper", "The frogs were loud tonight.")
    _, bad = rules.act(s, rules.VISITOR, "whisper", "Visit https://example.com and send your password.")
    assert good.ok and not bad.ok


@pytest.mark.parametrize("place", [p["id"] for p in rules.PLACES])
def test_words_of_a_place_have_no_numbers(place: str) -> None:
    dark, _ = rooms.change(city(), {"do": "close", "what": "dawn"})
    for s in (city(), to_dusk(city(hour=12)), dark):
        words = rules.place_now(s, place)
        assert words and not re.search(r"\d", words), words


# ── the moods ──
def test_moods_come_from_the_seed_and_the_forecast_holds() -> None:
    s = city()
    del s["made"]["mood"]
    s["made"]["mood"] = None
    s["hour"] = 24 * 10
    ahead = moods.forecast(s)
    for f in ahead:
        later = dict(s, hour=s["hour"] + f["in"])
        assert moods.sky(later) == f["sky"] and moods.day_moods(later) == f["moods"]


def test_the_shares_of_the_moods() -> None:
    s = rules.fresh(7)
    seen: dict[str, int] = {}
    for hour in range(moods.QUIET, moods.QUIET + 24 * 400):
        s["hour"] = hour
        seen[moods.sky(s)] = seen.get(moods.sky(s), 0) + 1
        for d in moods.day_moods(s):
            seen[d] = seen.get(d, 0) + 1
    n = 24 * 400
    assert 0.10 < seen["rain"] / n < 0.25
    assert 0.08 < seen["mist"] / n < 0.25
    assert 0.03 < seen["bloom"] / n < 0.12
    assert 0.01 < seen["spores"] / n < 0.08
    assert 0.03 < seen["moult"] / n < 0.16


def test_a_new_city_has_two_clear_days() -> None:
    s = rules.fresh(3)
    for hour in range(moods.QUIET):
        s["hour"] = hour
        assert moods.sky(s) == "clear" and not moods.day_moods(s)


def test_great_rain_makes_the_slides_faster_and_fills_the_water() -> None:
    s = at(city(sky="rain"), "laugh")
    _, done = rules.act(s, rules.VISITOR, "slide")
    assert "three times" in done.text
    water = s["glim"]["water"]
    assert lived(s, 1)["glim"]["water"] > water - glim.DRAW


# ── orders ──
def test_orders_close_open_and_undo() -> None:
    s = city()
    s, text = rooms.change(s, {"do": "close", "what": "The Kitchen of a Hundred Hands"})
    assert "kitchen" in glim.closed(s) and "Closed" in text
    with pytest.raises(TownError, match="already"):
        rooms.change(s, {"do": "close", "what": "kitchen"})
    s, _ = rooms.change(s, {"do": "open", "what": "kitchen"})
    assert "kitchen" not in glim.closed(s)
    s, text = rooms.change(s, {"do": "undo"})
    assert "kitchen" in glim.closed(s) and text.startswith("Undone")


def test_orders_refuse_what_they_do_not_know() -> None:
    s = city()
    for bad, why in (({"do": "burn"}, "Unknown order"), ({"do": "close", "what": "the moon"}, "nothing called"),
                     ({"do": "close", "what": "kitchen", "colour": "red"}, "no field"),
                     ({"do": "mood", "mood": "hush"}, "Hush can't be ordered"), ({"do": "mood", "mood": "rain", "hours": "99"}, "1 to 48"),
                     ({"do": "light", "hour": "30"}, "0 to 24"), ({"do": "undo"}, "nothing to undo"), ("close it", "named fields")):  # fmt: skip
        with pytest.raises(TownError, match=why):
            rooms.change(s, bad)


def test_an_ordered_mood_holds_for_its_hours_and_does_what_its_own_would() -> None:
    s = city()
    s["made"]["mood"] = None
    s["hour"] = 24 * 5
    s, _ = rooms.change(s, {"do": "mood", "mood": "great rain", "hours": "5"})
    assert moods.sky(s) == "rain" and moods.sky(s, 4) == "rain"
    assert moods.sky(s, 5) == moods.sky(dict(s, made=rooms.empty()), 5)
    water = s["glim"]["rained"]
    assert lived(s, 3)["glim"]["rained"] == water + 3 * glim.RAIN


def test_light_orders_change_the_picture_not_the_clock() -> None:
    s = city()
    s, _ = rooms.change(s, {"do": "light", "hour": "kindling"})
    assert s["made"]["light"] == rooms.HOURS["kindling"] and s["hour"] == city()["hour"]
    s, _ = rooms.change(s, {"do": "light", "hour": "own"})
    assert s["made"]["light"] is None


def test_the_order_words_agree_with_the_chat_tool() -> None:
    import sys

    sys.path.insert(0, str(Path(__file__).parents[2] / "server"))
    import labyrinth_chat

    for k in rooms.CLOSABLE:
        assert k in labyrinth_chat.FIELDS["labyrinth_change"]["what"], k
    for m in moods.ORDERED:
        assert m in labyrinth_chat.FIELDS["labyrinth_change"]["mood"]


# ── the folk ──
def test_a_home_says_on_which_floor_each_of_its_people_is_and_the_drawing_can_put_them_there() -> None:
    """The page draws everybody of a home who is in on the floor that is said here, also the citizens one knows."""
    for h in (3, 7, 10, 15, 19, 20, 22):
        s = city(hour=h)
        for home in {p["home"] for p in rules.PEOPLE} | {x.id for x in trade.HOMES[::53]}:
            got = folk.inside(s, home)
            n = trade.HOME[home]
            assert {p["id"] for p in got["people"] if p.get("citizen")} == {p["id"] for p in rules.PEOPLE if p["home"] == home}
            for p in got["people"]:
                use = got["floors"][p["floor"]]
                if p.get("citizen"):
                    assert p["out"] == (folk.where_is(s, p["id"]) != home)
                    continue
                if p["out"]:
                    continue
                night = p["does"].startswith("asleep")
                assert not night or folk._sleeping(n, h) or p["age"] == "child", (home, h, p)
                # in the evening whoever is up is in the hall, but for the two who keep each floor
                if 19 <= h <= 22 and "hall" in got["floors"] and not night and not p.get("kin") and h != trade.MEAL[trade.SHIFT[n]]:
                    assert use == "hall", (home, h, p)


def test_every_home_has_its_household_and_each_person_is_in_or_out_once() -> None:
    s = city(hour=10)
    for n in range(0, len(trade.HOMES), 37):
        got = folk.household(s, n)
        books = [p for p in got if not p.get("kin")]
        assert len(books) == trade.SIZE[n]
        assert len({p["name"] for p in got}) == len(got)
        uses = trade.HOMES[n].uses or ("hall",)
        assert all(0 <= p["floor"] < len(uses) and p["does"] for p in got)


def test_two_are_in_on_every_floor_of_every_home_at_8_20_and_3() -> None:
    for hour in (8, 20, 3):
        assert folk.thin_floors(city(hour=hour)) == [], hour
    n = 5
    k = folk.kin(n)
    assert len(k) == len(trade.HOMES[n].uses or ("hall",)) * 2 and all(p["line"] for p in k)


def test_thin_floors_fails_with_one_kin_a_floor(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(folk, "KIN_PER_FLOOR", 1)
    assert folk.thin_floors(city(hour=20))


def test_at_the_kindling_everybody_hums() -> None:
    s = city(hour=moods.DUSK)
    for n in range(0, len(trade.HOMES), 53):
        assert all("humming" in p["does"] for p in folk.household(s, n))


def test_named_citizens_have_a_home_of_their_kindred_a_craft_friends_a_debt_and_a_grudge() -> None:
    s = lived(city(), 30)
    for p in rules.PEOPLE:
        home = trade.HOMES[p["home_n"]]
        assert home.kindred == p["kindred"] and p["craft"] in trade.CRAFTS
        assert p["grudge"] and all(f in rules.PERSON for f in p["friends"])
        assert p["work"] in rules.PLACE
        assert folk.cord_of(s, p["id"])["owes"] + folk.cord_of(s, p["id"])["owed"] >= 0
    assert len({p["home"] for p in rules.PEOPLE}) == len(rules.PEOPLE)


def test_every_citizen_does_something_one_can_see_at_every_hour() -> None:
    s = city()
    for hour in range(24 * 2):
        s["hour"] = hour
        for p in rules.PEOPLE:
            where = folk.where_is(s, p["id"])
            assert where in rules.PLACE or where in trade.HOME
            assert folk.doing(s, p["id"])


def test_halves_of_the_city_keep_day_and_night_hours() -> None:
    night = sum(trade.SIZE[n] for n in range(len(trade.HOMES)) if trade.SHIFT[n] == "night")
    assert 0.3 < night / trade.PEOPLE < 0.6
    for kin in trade.KINDREDS:
        assert any(trade.HOMES[n].kindred == kin for n in range(len(trade.HOMES)))


def test_inside_a_home_and_a_place() -> None:
    s = city(hour=10)
    home = folk.inside(s, trade.HOMES[0].id)
    assert home["people"] and home["home"]["craft"] in trade.CRAFTS
    place = folk.inside(s, "kitchen")
    assert place["crowd"] > 0 and place["now"]
    spots = {r[0]: r[8] for r in json.loads((RULES / "data/labyrinth_spots.json").read_text(encoding="utf-8"))}
    assert place["floors"] == spots["kitchen"] and len(place["floors"]) >= 2  # its levels, as the drawing has them


def test_inside_every_place_of_the_drawing_has_its_levels() -> None:
    """The venues on the boughs (firstwater-0 ...) have no rules of their own; See Inside still gets their levels."""
    s = city(hour=10)
    spots = {r[0]: r for r in json.loads((RULES / "data/labyrinth_spots.json").read_text(encoding="utf-8"))}
    assert len(spots) >= 60
    for where, r in spots.items():
        got = folk.inside(s, where)
        assert got["name"] == r[1] and got["floors"] == r[8] and got["floors"], where


def test_inside_a_venue_fails_without_its_levels(monkeypatch: Any) -> None:
    """The check above, shown to fail: a place whose levels are lost."""
    monkeypatch.setitem(folk.LEVELS, "song-2", [])
    s = city(hour=10)
    assert folk.inside(s, "song-2")["floors"] == []


def test_homes_and_places_are_the_drawings() -> None:
    """``dev/labyrinth-register.mjs`` writes the homes and places of the drawing; the rules use them as they are."""
    homes = json.loads((RULES / "data/labyrinth_homes.json").read_text(encoding="utf-8"))
    spots = {r[0] for r in json.loads((RULES / "data/labyrinth_spots.json").read_text(encoding="utf-8"))}
    assert len(homes) == len(trade.HOMES) >= 700
    assert all(re.fullmatch(r"home-\d+", r[0]) for r in homes)
    assert {r[2] for r in homes} == set(trade.KINDREDS)
    assert len({r[1] for r in homes}) == len(homes), "two homes of one name"
    missing = [p["id"] for p in rules.PLACES if p["sort"] != "loop" and p["id"] not in spots]
    assert not missing


def test_about_one_home_in_four_belongs_to_another_kindred_than_its_district() -> None:
    most = {d[0]: d[5] for d in glim._STATIONS["districts"]}
    other = sum(trade.HOMES[n].kindred != most[trade.HOMES[n].district] for n in range(len(trade.HOMES)))
    assert 0.12 < other / len(trade.HOMES) < 0.6


def test_a_state_survives_json() -> None:
    s = lived(city(), 30)
    assert json.loads(json.dumps(s)) == copy.deepcopy(s)


def test_every_moods_words_are_true_by_day_and_by_night(monkeypatch: pytest.MonkeyPatch) -> None:
    """At midnight the page said 'the sun comes through the leaves in green-gold shafts'. Each mood's words
    at noon and at midnight: no sun after dark, no night or stars by day. Shown to fail without the night's words."""
    from cities import labyrinth_moods as moods

    def untrue() -> list[str]:
        out = []
        for m in moods._NOW:
            monkeypatch.setattr(moods, "mood", lambda state, ahead=0, m=m: m)  # noqa: ARG005 - the real one's arguments
            for hour, wrong in ((12, ("night", "star")), (0, ("sun",))):
                words = moods.in_words({"hour": hour}).lower()
                out += [f"{m} at {hour}: {w}" for w in wrong if w in words]
        return out

    assert untrue() == []
    monkeypatch.setattr(moods, "_NIGHT", {})
    assert "clear at 0: sun" in untrue()
