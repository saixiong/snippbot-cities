"""High Skerry by itself: its trade, its citizens' days, its clock, and whether what is said of it
is so. No model."""

from __future__ import annotations

import copy
import functools
import json
import random
import re
import sqlite3
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

import pytest

from cities import skerry, skerry_days, skerry_folk, skerry_truth
from cities import skerry_life as life
from cities import skerry_trade as trade
from cities.skerry_life import Citizens, Hands, Skerry

DAYS = 20
STOCKS = ("food", "scrap", "parts", "tank", "oil", "chest", "market", "freight")
# Pay, meals and pleasure show that somebody lives, not that they work.
WORK = {"draw", "bring", "fill_can", "open_channel", "borrow_seed", "return_seed", "seeds", "plant",
        "write_off", "water", "harvest", "cook", "brew_tea", "supply_larder", "treat", "steer",
        "hold_course", "lesson", "wind", "stoke", "oil_engine", "feed_storm", "mend", "make",
        "sell_make", "hang_line", "stock", "alms", "bath"}  # fmt: skip


def works(who: str, action: str) -> bool:
    return action in WORK or (who, action) == ("oona", "read_lines")


class Lived:
    """What was seen, hour by hour, of a city nobody touched."""

    def __init__(self, seed: int, days: int) -> None:
        s = skerry.fresh(seed)
        self.deeds: dict[str, set[int]] = defaultdict(set)  # work, by day
        self.went: dict[str, dict[int, set[str]]] = defaultdict(lambda: defaultdict(set))
        self.places: dict[str, set[str]] = defaultdict(set)
        self.actions: Counter[str] = Counter()
        self.acted: dict[str, set[int]] = defaultdict(set)
        self.low: dict[str, int] = {}
        self.empty: Counter[str] = Counter()  # hours in a row a stock is at nothing, now
        self.longest: Counter[str] = Counter()
        for _ in range(days * 24):
            s = skerry_days.live(s)
            assert skerry_days.books_right(s), s["hour"]
            t = s["trade"]
            now = {k: t[k] for k in STOCKS} | {
                k: s[k]
                for k in ("water", "engine", "scrap", "pot", "tea", "heat", "larder", "storm")
            }
            assert min(now.values()) >= 0, now
            assert min(r["t"] for r in t["rows"]) >= 0 and min(r["g"] for r in t["rows"]) >= 0
            for k, n in now.items():
                self.empty[k] = 0 if n else self.empty[k] + 1
                self.longest[k] = max(self.longest[k], self.empty[k])
            for p in skerry.PERSON:
                self.places[p].add(skerry.where_is(s, p))
                self.went[p][s["hour"] // 24].add(skerry.where_is(s, p))
            for n in s["news"]:
                self.actions[n["action"]] += 1
                self.acted[n["action"]].add(n["hour"] // 24)
                for w in (w for w in n["who"] if works(w, n["action"])):
                    self.deeds[w].add(n["hour"] // 24)
            s["news"] = []
        self.state = s
        self.days = s["trade"]["days"]


@functools.cache
def lived(seed: int = 7, days: int = DAYS) -> Lived:
    return Lived(seed, days)


# ── twenty days alone ────────────────────────────────────────────────


@pytest.mark.parametrize("seed", [7, 1, 4])
def test_everybody_works_trades_and_goes_about_for_twenty_days(seed: int) -> None:
    v = lived(seed)
    for who in skerry.PERSON:
        # The first morning is half over when the city begins.
        assert len(v.deeds[who]) >= DAYS - 1, (who, sorted(v.deeds[who]))
        assert len(v.places[who]) >= 6, who
        assert all(len(v.went[who][d]) >= 2 for d in range(1, DAYS)), who
    # Work, meals, shopping, travel and pleasure all go on into the last days.
    for action in ("harvest", "plant", "cook", "oil_engine", "stoke", "make", "sell_make", "bring",
                   "meal", "ware", "ride", "steer", "pay", "supply_larder", "brew_tea", "wind"):  # fmt: skip
        assert v.acted[action], action
        assert max(v.acted[action]) >= DAYS - 5, action


@pytest.mark.parametrize("seed", [7, 1, 4])
def test_nothing_runs_out_for_good(seed: int) -> None:
    v = lived(seed)
    for what, hours in v.longest.items():
        assert hours <= 30, (what, hours)
    s = v.state
    assert s["engine"] >= skerry.LIFTS and s["storm"] >= skerry.RIDE
    assert min(s["seeds"].values()) >= 1
    assert sum(1 for b in s["beds"] if b) >= 3


@pytest.mark.parametrize("seed", [7, 1, 4])
def test_the_city_does_better_at_the_end_than_at_the_beginning(seed: int) -> None:
    days = lived(seed).days
    first, last = days[0], days[-1]
    for what in ("people", "silver", "content", "open", "goods", "wares"):
        assert last[what] > first[what], what
    assert last["busy"] >= 450
    assert all(d["hungry"] <= 5 for d in days)
    assert min(d["content"] for d in days) >= 60
    assert last["levels"] >= 3  # new terraces, tanks and stores were built


def test_nearly_every_building_did_something() -> None:
    rows = lived().state["trade"]["rows"]
    idle = [h.name for h, r in zip(trade.HOUSES, rows, strict=True) if not r["sold"]]
    assert len(idle) <= 8, idle


def test_a_hundred_days_neither_die_nor_run_away() -> None:
    """The whole city, with the sky, the lift and the train as they really go."""
    v = lived(11, 100)
    t = v.state["trade"]
    assert max(v.longest.values()) <= 72, v.longest
    assert all(max(days) >= 98 for days in v.deeds.values())
    fifty, last = t["days"][49], t["days"][-1]
    assert last["busy"] >= 450 and last["content"] >= 70 and last["hungry"] <= 5
    assert last["silver"] <= trade.PLENTY * last["people"] * 1.2
    assert last["people"] <= fifty["people"] * 1.25
    for what in ("food", "scrap", "parts", "oil"):
        assert 0 < last[what] <= trade.room(t, what)


# ── bad starts ───────────────────────────────────────────────────────


def _nothing_left(s: dict[str, Any]) -> None:
    s |= {"engine": 0, "water": 0, "scrap": 0, "beds": [None] * 6, "pot": 0, "tea": 0, "heat": 0,
          "larder": 0, "storm": 0}  # fmt: skip


def _stores_empty(s: dict[str, Any]) -> None:
    s["trade"] |= dict.fromkeys(("food", "scrap", "parts", "tank", "oil"), 0)
    for row in s["trade"]["rows"]:
        row["g"] = 0


def _all_broken(s: dict[str, Any]) -> None:
    for row in s["trade"]["rows"]:
        row["w"] = 95


def _no_seeds(s: dict[str, Any]) -> None:
    s["seeds"], s["beds"] = dict.fromkeys(skerry.PLANTS, 0), [None] * 6
    s["loans"]["pim"] = skerry.LOANS  # and Pim, who fetches new ones, may borrow no more


@pytest.mark.parametrize("hit", [_nothing_left, _stores_empty, _all_broken, _no_seeds])
def test_it_gets_up_again(hit: Any) -> None:
    s = skerry_days.begin(skerry.fresh(5))
    hit(s)
    s = skerry_days.live(s, 24 * DAYS)
    last = s["trade"]["days"][-1]
    assert s["engine"] >= skerry.LIFTS and s["storm"] and any(s["beds"])
    assert last["busy"] >= 400 and last["hungry"] <= 20 and last["content"] >= 65


# ── a trade does what it says ────────────────────────────────────────


def _alone(shut: set[str], days: int = 12) -> list[dict[str, Any]]:
    """The trade of a city where some kinds of building never open."""
    t = trade.fresh(3)
    for hour in range(9, 9 + 24 * days):
        for h in trade.HOUSES:
            if h.role in shut:
                t["rows"][h.n]["on"], t["rows"][h.n]["g"] = False, 0
        rain = trade._pick(3, "sky", hour // 6) % 5 == 0
        trade.hour(t, {"seed": 3, "hour": hour, "rain": rain, "lift": True, "train": True})
    return list(t["days"])


def _sum(days: list[dict[str, Any]], what: str) -> int:
    return sum(d[what] for d in days)


@functools.cache
def _whole() -> tuple[dict[str, Any], ...]:
    return tuple(_alone(set()))


@pytest.mark.parametrize(
    ("role", "less"),
    [
        ("meal", "meals"), ("ware", "wares"), ("care", "baths"), ("fun", "shows"),
        ("fix", "repairs"), ("make", "crafted"), ("mill", "ground"), ("catch", "scrap"),
        ("pump", "tank"), ("store", "food"), ("guard", "rounds"), ("call", "bells"),
        ("learn", "lessons"), ("office", "chest"), ("grow", "grown"), ("bed", "people"),
    ],
)  # fmt: skip
def test_without_a_trade_the_city_has_less_of_it(role: str, less: str) -> None:
    assert _sum(_alone({role}), less) < _sum(list(_whole()), less)


def test_a_kitchen_gets_more_out_of_a_crate_with_flour() -> None:
    def crates_a_meal(days: list[dict[str, Any]]) -> float:
        return (_sum(days, "grown") - days[-1]["food"]) / _sum(days, "meals")

    assert crates_a_meal(_alone({"mill"})) > crates_a_meal(list(_whole())) * 1.03


def test_without_the_watch_more_breaks_and_without_shelter_people_go_hungry() -> None:
    assert _sum(_alone({"guard"}), "lost") > _sum(list(_whole()), "lost")
    t = trade.fresh(3)
    before = t["food"], t["chest"]
    assert trade._fed(t)
    assert (t["food"], t["chest"]) == (before[0] - 1, before[1] - 1)
    for h in trade.HOUSES:
        if h.role == "aid":
            t["rows"][h.n]["w"] = 95
    assert not trade._fed(t)


def test_what_is_taught_makes_every_hand_worth_more() -> None:
    made = []
    for lessons in (0, 160):
        t = trade.fresh(3)
        t["days"] = [{"lessons": lessons}]
        h = next(h for h in trade.HOUSES if h.role == "grow")
        t["rows"][h.n].update(on=True, w=0)
        t["tank"], t["food"], t["market"] = 400, 0, 400
        trade._make(t, h, 3, {"seed": 3, "hour": 10})
        made.append(t["food"])
    assert made[1] > made[0] > 0


def test_the_bells_bring_people_to_a_kitchen_further_off() -> None:
    home = next(h for h in trade.HOUSES if h.role == "home")
    far = trade.NEAR["meal"][home.n][14]
    ate = []
    for bells in (0, 72):
        t = trade.fresh(3)
        for h in trade.HOUSES:
            if h.role == "meal":
                t["rows"][h.n].update(on=h.n == far, g=9, w=0)
        t["rows"][home.n].update(p=1, t=20)
        t["tally"]["bells"] = bells
        hour = next(h for h in range(24, 48) if trade.is_open(trade.HOUSES[far], h % 24))
        trade._outing(t, home, hour, {"seed": 3, "hour": hour, "train": False})
        ate.append(t["rows"][far]["d"][1])
    assert ate == [0, 1]


def test_a_store_counts_its_crates_and_never_adds_them_up() -> None:
    t = trade.fresh(3)
    h = next(h for h in trade.HOUSES if h.role == "store")
    kept = t["food"] // sum(1 for x in trade.HOUSES if x.role == "store")
    for t["market"] in (900, 0):  # paid for it or not
        trade._make(t, h, 1, {"seed": 3, "hour": 10})
        assert t["rows"][h.n]["d"][:2] == [kept, kept] and kept


def test_a_feast_says_how_many_houses_got_something() -> None:
    t = trade.fresh(3)
    before = [r["t"] for r in t["rows"]]
    n = trade._share(t, 100)
    assert n == sum(a["t"] > b for a, b in zip(t["rows"], before, strict=True)) == 50


# ── what those without a trade of their own do ────────────────────


def _at_work(who: str, **state: Any) -> dict[str, Any]:
    s = skerry_days.begin(skerry.fresh(5))
    s |= {"hour": 24 + skerry.PERSON[who]["start"] + 1, "water": 60, "news": [], **state}
    s["trade"]["chest"] += 200
    s["trade"]["market"] -= 200
    return s


def test_each_of_the_seven_changes_something_in_the_city() -> None:
    def work(who: str, s: dict[str, Any]) -> dict[str, Any]:
        was = copy.deepcopy(s)
        skerry_days._WORK[who](s, skerry.PERSON[who]["work"])
        assert skerry_days.books_right(s) == skerry_days.books_right(was)
        assert [n["who"] for n in s["news"]] == [[who]]
        return was

    s = _at_work("philippa")
    was = work("philippa", s)
    got = [n for n, r in enumerate(s["trade"]["rows"]) if r["t"] != was["trade"]["rows"][n]["t"]]
    assert len(got) == 1 and trade.HOUSES[got[0]].name in s["news"][0]["told"]
    assert was["trade"]["rows"][got[0]]["t"] == min(r["t"] for r in was["trade"]["rows"] if r["p"])

    s = _at_work("ambrose")
    s["trade"]["rows"][40]["w"] = 99
    was = work("ambrose", s)
    assert s["trade"]["rows"][40]["w"] == 0 and s["trade"]["parts"] == was["trade"]["parts"] - 1

    s = _at_work("nerida")
    n = next(h.n for h in trade.HOUSES if s["trade"]["rows"][h.n]["p"])
    s["trade"]["rows"][n]["wash"] = 9
    work("nerida", s)
    assert s["trade"]["rows"][n]["wash"] == 0 and s["water"] == 58

    s = _at_work("marrow")
    item = next(iter(s["curios"]))
    s["curios"][item] = 0
    was = work("marrow", s)
    assert s["curios"][item] == 1 and s["trade"]["market"] == was["trade"]["market"]
    sold = [n for n, r in enumerate(s["trade"]["rows"]) if r["g"] < was["trade"]["rows"][n]["g"]]
    assert [trade.HOUSES[n].role for n in sold] == ["ware"]
    assert s["trade"]["chest"] < was["trade"]["chest"]

    s = _at_work("isaura")
    was = work("isaura", s)
    assert s["trade"]["tally"]["lessons"] == was["trade"]["tally"]["lessons"] + 4

    s = _at_work("celestine", larder=12)
    s["trade"]["rows"][n]["c"] = 5
    work("celestine", s)
    assert s["trade"]["rows"][n]["c"] == 15 and s["larder"] == 11

    s = _at_work("dorian")
    was = work("dorian", s)
    assert s["trade"]["food"] == was["trade"]["food"] - 2


def test_nobodys_work_throws_food_away_when_the_stores_are_over_full() -> None:
    s = skerry_days.live(skerry.fresh(5), 30)
    s["trade"]["food"] = trade.room(s["trade"], "food") + 12  # a storehouse just shut
    for _ in range(24):
        before = s["trade"]["food"]
        for who in skerry_days._WORK:
            at = skerry.PERSON[who]["work"]
            eats = who in ("dorian", "mott", "bramwick")
            skerry_days._WORK[who](s, at)
            assert eats or s["trade"]["food"] >= before - 2, who
            before = s["trade"]["food"]
        s["hour"] += 1


def test_oona_never_takes_down_a_visitors_line() -> None:
    s = _at_work("oona", hour=24 * 2 + 10)
    s["lines"] = [{"who": "wren", "text": f"line {i}", "hour": 1} for i in range(skerry.MOST_LINES)]
    s["folk"]["oona"]["at"] = "tree"
    lines = copy.deepcopy(s["lines"])
    skerry_days._WORK["oona"](s, "tree")
    assert s["lines"] == lines


def test_a_bakery_turns_food_into_loaves_and_loaves_into_silver() -> None:
    t = trade.fresh(3)
    h = trade.HOUSE["the-midnight-baker"]
    row = t["rows"][h.n]
    row.update(on=True, g=0, t=20, p=2, w=0)
    t["flour"] = 0
    food, market = t["food"], t["market"]
    trade._make(t, h, 1, {"seed": 3, "hour": 10})
    crates = food - t["food"]
    assert crates > 0 and row["g"] == crates * 4
    assert t["market"] - market == 20 - row["t"] == crates * (trade.COST["food"] + 1)
    trade.sell(t, h.n, "meal")
    assert row["g"] == crates * 4 - 1 and row["d"][1] == 1 and row["d"][2] == trade.PRICE["meal"]
    said = trade.day_of(h, row)
    assert f": {crates * 4} made, 1 sold. Took 2 snippbits." in said


def test_every_trade_is_known_and_says_what_it_did() -> None:
    assert len(trade.HOUSES) == 750
    assert {h.kind for h in trade.HOUSES} == {k for kinds in trade.ROLES.values() for k in kinds}
    for h, row in zip(trade.HOUSES, lived().state["trade"]["rows"], strict=True):
        for which in ("d", "y"):
            said = trade.day_of(h, row, which)
            assert said.endswith(".") and "{" not in said


def test_the_page_is_shown_each_building_as_it_is() -> None:
    t = lived().state["trade"]
    all_ = trade.shown(t, lived().state["hour"])
    assert list(all_) == [h.id for h in trade.HOUSES]
    assert sum(b["people"] for b in all_.values()) == trade.stands(t)["now"]["people"]
    for h, row in zip(trade.HOUSES, t["rows"], strict=True):
        b = all_[h.id]
        assert (b["silver"], b["people"]) == (row["t"], row["p"])
        if h.role == "home":
            assert b["is"] == "home" and b["job"] in (*trade.HOUSE, "terraces")
        elif h.role in trade.SELLS:
            assert (b["is"] == "shut") is (not row["on"])
    baker = trade.HOUSE["the-midnight-baker"]
    t = copy.deepcopy(t)
    t["rows"][baker.n].update(on=True, w=0)
    assert trade.shown(t, 24 + 12)[baker.id]["is"] != "shut"
    t["rows"][baker.n]["w"] = 95
    assert trade.shown(t, 36)[baker.id]["is"] == "broken"


# ── a visitor in a living city ───────────────────────────────────────


def test_what_a_visitor_pays_goes_to_the_city_and_back() -> None:
    s = skerry.arrive(skerry_days.live(skerry.fresh(), 4), "wren", "Wren")
    assert skerry_days.books_right(s)
    s["where"]["wren"], s["tea"] = "teapot", 3
    chest = s["trade"]["chest"]
    s, done = skerry.act(s, "wren", "drink_tea")
    assert done.ok and s["trade"]["chest"] == chest + 1 and skerry_days.books_right(s)
    s["bags"]["wren"] |= {"moonbean": 1, "can": 1}
    s, done = skerry.act(s, "wren", "brew_tea", "moonbean")
    assert done.ok and s["trade"]["chest"] == chest - 1 and skerry_days.books_right(s)
    s["trade"]["chest"], s["trade"]["market"] = 0, s["trade"]["market"] + s["trade"]["chest"]
    s["bags"]["wren"] |= {"moonbean": 1, "can": 1}
    same, no = skerry.act(s, "wren", "brew_tea", "moonbean")
    assert not no.ok and "chest is empty" in no.text and same == s


def test_visitors_find_something_left_for_them() -> None:
    """The citizens and the crowd leave a bed, a basket and a bowl, on most days."""
    s, found = skerry_days.live(skerry.fresh(2), 24), Counter()
    for _ in range(24 * 10):
        s = skerry_days.live(s)
        if s["hour"] % 24 == 15:
            found["bed"] += any(b is None for b in s["beds"])
            found["basket"] += s["baskets"][0] != skerry.day(s) or s["baskets"][1] < skerry.BASKETS
            found["bowl"] += s["pot"] > 0
            found["tea"] += s["tea"] > 0
            found["scrap"] += s["scrap"] >= 2
            found["seed"] += sum(s["seeds"].values()) > 0
            found["plate"] += s["plates"][0] != skerry.day(s) or s["plates"][1] < skerry.PLATES
    assert min(found.values()) >= 8, found
    assert len(found) == 7


def test_a_city_saved_before_it_lived_begins_to_and_loses_nothing() -> None:
    old = skerry.arrive(skerry.fresh(), "wren", "Wren")
    old["bags"]["wren"]["gear"] = 2
    new = skerry_days.live(old)
    assert new["bags"]["wren"] == {"bit": 3, "gear": 2}
    assert "trade" not in old
    assert skerry_days.books_right(new)


def test_the_same_seed_lives_the_same_days() -> None:
    a, b = (skerry_days.live(skerry.fresh(9), 60) for _ in range(2))
    assert a == b
    step = skerry.fresh(9)
    for _ in range(60):
        step = skerry_days.live(step)
    assert step == a
    assert json.loads(json.dumps(a)) == a


# ── storing it, and the clock on the wall ────────────────────────────


def test_what_citizens_did_is_recorded_and_never_hides_a_visitor() -> None:
    c = Skerry(":memory:")
    c.arrive("wren", "Wren")
    c.do(skerry.go, "wren", "tree")
    c.advance(24 * 5)
    assert c.state()["news"] == []
    folk = c.record(5000, folk=True)
    assert len(folk) > 200 and all("wren" not in r["who"] for r in folk)
    assert [r["action"] for r in c.record(10, folk=False)] == ["go", "arrive"]
    assert c.shared("wren") == []
    assert {r["hour"] // 24 for r in c.record(5000, folk=True, who="pim")} >= {1, 2, 3, 4}


def test_an_old_file_opens_and_lives_on(tmp_path: Any) -> None:
    import sqlite3

    path = str(tmp_path / "old.db")
    db = sqlite3.connect(path)
    db.executescript(life._SCHEMA)
    db.execute("INSERT INTO meta VALUES ('state', ?)", (json.dumps(skerry.fresh()),))
    db.execute(
        "INSERT INTO record (hour, who_json, place, action, ok, text, told, changes_json)"
        " VALUES (8, '[\"wren\"]', 'tree', 'go', 1, '', 'Wren went.', '[]')"
    )
    db.commit()
    db.close()
    c = Skerry(path)
    c.advance(3)
    assert c.record(5, folk=False)[0]["told"] == "Wren went."
    assert c.record(5, folk=True)
    c.close()
    Skerry(path).close()  # and again, with the column there


def test_hours_pass_by_the_clock_on_the_wall() -> None:
    c = Skerry(":memory:")
    assert c.catch_up(1000.0, 60) == 0  # the first look only starts the clock
    assert c.catch_up(1059.0, 60) == 0
    assert c.catch_up(1061.0, 60) == 1
    assert c.catch_up(1119.0, 60) == 0
    assert c.catch_up(1120.0, 60) == 1  # and no part of an hour was lost
    assert c.state()["hour"] == 10
    assert c.catch_up(500.0, 60) == 0  # set back a little: it is waited for
    assert c.catch_up(1120.0, 60) == 0  # and put right again: nothing is lived twice
    assert c.catch_up(1180.0, 60) == 1
    assert c.catch_up(-9000.0, 60) == 0  # set back for good: it goes on from there
    assert c.catch_up(-8940.0, 60) == 1


def test_a_long_time_off_is_caught_up_with_and_a_paused_city_waits() -> None:
    c = Skerry(":memory:")
    c.catch_up(0.0, 1)
    assert c.catch_up(30.0, 1) == 30
    c.run(False, 30.0)
    assert not c.running and c.catch_up(5000.0, 1) == 0
    c.run(True, 5000.0)
    assert c.catch_up(5002.0, 1) == 2  # the pause isn't made up for
    assert c.catch_up(5002.0 + 10**6, 1) == life.MOST_AT_ONCE
    assert c.catch_up(5002.0 + 10**6 + 1, 1) == 1


def test_a_pause_loses_no_hour_and_no_part_of_one() -> None:
    c = Skerry(":memory:")
    c.catch_up(0.0, 60)
    c.run(False, 630.0, 60)  # ten hours were due, and half of one had gone by
    assert c.state()["hour"] == 18
    c.run(False, 700.0, 60)
    c.run(True, 9000.0, 60)
    c.run(True, 9010.0, 60)  # asked twice: no difference
    assert c.catch_up(9029.0, 60) == 0
    assert c.catch_up(9030.0, 60) == 1


def test_a_day_that_fails_is_lived_later(monkeypatch: pytest.MonkeyPatch) -> None:
    c = Skerry(":memory:")
    c.catch_up(0.0, 60)
    real, calls = skerry_days.live, []

    def fails(*a: Any) -> Any:
        calls.append(a)
        if len(calls) == 2:
            raise OSError("the disk is full")
        return real(*a)

    monkeypatch.setattr(skerry_days, "live", fails)
    with pytest.raises(OSError):
        c.catch_up(48 * 60.0, 60)
    assert c.state()["hour"] == 8 + 24  # the first day is there, and its clock with it
    assert c.catch_up(48 * 60.0, 60) == 24
    assert c.state()["hour"] == 8 + 48


def test_others_get_their_turn_while_it_catches_up() -> None:
    c = Skerry(":memory:")
    c.catch_up(0.0, 1)
    assert [c.catch_up_a_day(60.0, 1) for _ in range(4)] == [24, 24, 12, 0]


# ── what is said ─────────────────────────────────────────────────────


def _known(
    rows: list[tuple[str, str, int, str]], hour: int = 42, speaker: str = "pim", **state: Any
) -> skerry_truth.Known:
    s = skerry.arrive(skerry.arrive(skerry.fresh(), "wren", "Wren"), "tobin", "Tobin")
    s |= {"hour": hour, "rained": 30, "heading": "north", **state}
    if "heading" not in state:  # dry
        s["heading"] = next(h for h in skerry.HEADINGS if h != skerry.rain_lies(s))
    made = [{"who": [w], "action": a, "hour": h, "told": t} for w, a, h, t in rows]
    return skerry_truth.Known(s, made, speaker, "wren", "", skerry_truth.names_of(s))


OILED = [("tobin", "oil_engine", 40, "Tobin oiled the old engine.")]


@pytest.mark.parametrize(
    ("line", "so"),
    [
        # who (run 3: Wren credited Aldous with Tobin's oiling)
        ("Aldous oiled the engine.", False),
        ("Tobin oiled the engine this afternoon.", True),
        ("The engine was oiled by Aldous.", False),
        ("The engine was oiled by Tobin.", True),
        ("You oiled the engine, didn't you say?", True),  # a question claims nothing
        ("You oiled the engine today.", False),
        ("Aldous has always oiled the engine.", True),  # a habit, not a deed
        ("If Aldous oiled the engine, she would hum.", True),
        ("Aldous never oiled the engine.", True),
        ("Someone oiled the engine this afternoon.", True),
        # when (run 7: "this morning" for something at 16:00)
        ("Tobin oiled the engine this morning.", False),
        ("Tobin oiled the engine two hours ago.", True),
        ("Tobin oiled the engine yesterday.", False),
        ("The engine was oiled last night.", False),
        ("Tobin has just oiled the engine.", True),
        # what the record can't settle passes
        ("Aldous loves that engine.", True),
        ("I oiled the engine once, years ago.", True),
        ("A cable slipped in the night.", True),
        # what somebody else did today isn't the speaker's (the speaker is Pim)
        ("I oiled the engine.", False),
        ("I oiled the engine when I was a boy.", True),
        # the time on the clock
        ("Tobin oiled the engine this afternoon at 16:00.", True),
        ("Tobin oiled the engine this afternoon, at 13:00.", False),
        ("Tobin oiled the engine at four o'clock.", True),
        ("Tobin oiled the engine at six o'clock.", False),
        ("Tobin oiled the engine around 5 pm.", True),
        ("Tobin oiled the engine at 4 am.", False),
        # words of another clause excuse nothing
        ("When the bell rang Aldous oiled the engine.", False),
        ("Whoever asks, it's plain that Aldous oiled the engine.", False),
        ("When Aldous oiled the engine she hummed.", True),
        # everybody named
        ("Aldous and Tobin oiled the engine.", False),
        ("Tobin and I oiled the engine.", False),
        ("The engine was oiled by Tobin and Aldous.", False),
        ("Aldous, Tobin oiled the engine.", True),  # said to Aldous
        # the time that goes with the deed
        ("This morning I heard Tobin oiled the engine two hours ago.", True),
        ("Yesterday it creaked, but Tobin oiled the engine this afternoon.", True),
        # something else altogether
        ("Mott turned to us and smiled.", True),
        ("Oona made a joke about the lantern.", True),
        ("Linnet turned the city.", False),
        ("Mott made a pot of tea.", False),
        ("Corvane gave Mott beans.", False),
        ("Aldous gave us a look.", True),
        ("Walked over, found Tamsin Reck, and oiled the engine.", True),
    ],
)
def test_who_did_it_and_when(line: str, so: bool) -> None:
    why = skerry_truth.fault(line, _known(OILED))
    assert (why == "") is so, why


def test_an_older_deed_is_as_true_as_a_new_one() -> None:
    rows = [("wren", "oil_engine", 200, "Wren oiled the old engine.")]
    k = _known(rows, hour=320)
    assert skerry_truth.fault("Wren oiled the engine five days ago.", k) == ""
    assert skerry_truth.fault("Wren oiled the engine two days ago.", k)
    # Before what the rows hold nothing can be said about it.
    k = _known(rows, hour=700)
    late = skerry_truth.Known(k.state, [], "pim", "wren", "", k.names, since=600)
    assert skerry_truth.fault("Wren oiled the engine nine days ago.", late) == ""
    assert skerry_truth.fault("Wren oiled the engine yesterday.", late)


def test_a_fault_says_how_it_was() -> None:
    assert skerry_truth.fault("Aldous oiled the engine.", _known(OILED)) == (
        "that was Tobin, this afternoon at 16:00, two hours ago, not Aldous Wray"
    )


@pytest.mark.parametrize(
    ("line", "dry_says", "wet_says"),
    [
        ("Such a dry spell we are having.", True, False),
        ("It's raining again.", False, True),
        ("This rain will do the beans good.", False, True),
        ("After a dry spell the roots sulk.", True, True),
        ("I like rain.", True, True),
        ("The rain's making everything sway.", False, True),  # said on a dry day, in the live run
        ("The rain is over.", True, True),
        ("It's dry out today.", True, False),
        ("It isn't raining.", True, False),
        ("The bread is dry.", True, True),
        ("It's dry in the cellar.", True, True),
        ("It rained yesterday.", True, True),
        ("It rained this evening.", False, True),
        ("If it rained yesterday, the beds are wet.", True, True),
    ],
)
def test_the_weather_is_the_city_s(line: str, dry_says: bool, wet_says: bool) -> None:
    dry = _known([], rained=10)
    s = dict(dry.state)
    wet = _known([], heading=skerry.rain_lies(s))
    assert not skerry.raining(dry.state) and skerry.raining(wet.state)
    assert (skerry_truth.fault(line, dry) == "") is dry_says
    assert (skerry_truth.fault(line, wet) == "") is wet_says


@pytest.mark.parametrize(
    ("line", "grown", "so"),
    [
        ("The moonbeans aren't ripe yet.", 10, False),  # run 7
        ("The moonbeans aren't ripe yet.", 4, True),
        ("The beans are ripe.", 10, True),
        ("The beans are ripe.", 4, False),
        ("The beans are nearly ripe.", 4, True),
        ("When the beans are ripe, come back.", 4, True),
    ],
)
def test_ripe_is_what_the_beds_say(line: str, grown: int, so: bool) -> None:
    bed = {"plant": "moonbean", "by": "pim", "grown": grown, "wet": 1}
    assert (skerry_truth.fault(line, _known([], beds=[bed])) == "") is so


@pytest.mark.parametrize(
    ("line", "so"),
    [
        ("Try The Tiny Theatre.", True),
        ("Go to The Golden Whisk for buns.", False),
        ("Ask at Snailshell Oddments.", True),
        ("Mott Darrow makes soup.", True),
        ("It is on Candlewick Street.", True),
        # the model's own words, in earlier runs
        ("I stood by the rail at Engine Hall with Tobin.", True),
        ("Walked over to Engine Hall and Cogworks, both empty.", True),
        ("Headed to the Grand Orrery for Tobin.", True),
        ("I sat at the Golden Whisk with Tobin.", False),
    ],
)
def test_only_buildings_that_exist_are_named(line: str, so: bool) -> None:
    assert (skerry_truth.fault(line, _known([])) == "") is so


def test_a_visitor_makes_no_building_real_by_naming_it() -> None:
    k = _known([])
    k = skerry_truth.Known(
        k.state, [], "pim", "wren", "", k.names, heard="Where is the Crystal Palace Hotel?"
    )
    assert skerry_truth.fault("You will find the Crystal Palace Hotel by the stairs.", k)
    assert skerry_truth.fault("Go to the Crystal Palace Hotel.", k)
    for fine in ("I never heard of a Crystal Palace Hotel.", "The Crystal Palace Hotel? No."):
        assert skerry_truth.fault(fine, k) == ""


def test_times_in_words() -> None:
    assert skerry_truth.when(40, 42) == "this afternoon at 16:00, two hours ago"
    assert skerry_truth.when(42, 42) == "just now, at 18:00"
    assert skerry_truth.when(16, 42) == "yesterday at 16:00"
    assert skerry_truth.when(1, 73) == "three days ago"
    for hour in range(24, 72):
        for now in range(hour, 72):
            words = skerry_truth.when(hour, now)
            if m := skerry_truth._WHEN.search(words):
                assert skerry_truth._fits(m[0], hour, now), (words, hour, now)


def test_a_diary_keeps_to_what_was_done() -> None:
    k = _known([("tobin", "make", 40, "Tobin made a gear at the Cogworks.")], speaker="tobin")
    text = "The light was soft. I made a lantern for the tree. I made a gear."
    kept, cut = skerry_truth.own(text, k)
    assert kept == "The light was soft. I made a gear."
    assert [part for _, part in cut] == ["I made a lantern for the tree."]
    for fine in ("I want to make a lantern.", "I haven't made a lantern.", "Pim made me laugh."):
        assert skerry_truth.own(fine, k) == (fine, [])


def test_a_diary_with_nothing_true_in_it_says_what_was_done() -> None:
    c = Skerry(":memory:")
    c.arrive("tobin", "Tobin")
    c.do(skerry.go, "tobin", "cogworks")
    assert c.do(skerry.act, "tobin", "make", "gear").ok
    hands = Hands(c, Citizens(c, None), "tobin")
    assert "I made a gear at the Cogworks." in hands.honest("I made two lanterns today.")
    assert hands.honest("It was quiet.") == "It was quiet."
    assert hands.honest("") == ""


def test_a_diary_vouches_for_nothing_itself() -> None:
    c = Skerry(":memory:")
    c.arrive("tobin", "Tobin")
    hands = Hands(c, Citizens(c, None), "tobin")
    text = "It was quiet. I sat outside the Crystal Palace Hotel."
    assert hands.honest(text) == "It was quiet."
    for claim in ("I gave Pim a gear.", "The engine was oiled by me.", "I had a bowl of soup."):
        assert hands.honest(f"It was quiet. {claim}") == "It was quiet.", claim


def test_what_the_citizens_do_never_hides_an_agents_own_deed() -> None:
    c = _oiled_city()
    with c._change():
        c._db.executemany(
            "INSERT INTO record (hour, who_json, place, action, ok, text, told, changes_json, folk)"
            " VALUES (8, '[\"pim\"]', 'gardens', 'water', 1, '', 'x', '[]', ?)",
            [(1,)] * 6000,
        )
    hands = Hands(c, Citizens(c, None), "tobin")
    assert hands.honest("I oiled the engine.") == "I oiled the engine."
    assert c.evidence("aldous")[0][-1]["who"] == ["wren"]


class Says:
    def __init__(self, *lines: str) -> None:
        self.lines, self.asked = list(lines), []

    async def chat(self, messages: list[dict[str, Any]], **_: Any) -> Any:
        self.asked.append(copy.deepcopy(messages))
        words = self.lines.pop(0) if len(self.lines) > 1 else self.lines[0]
        return type("R", (), {"data": {"say": words, "remember": ""}})()


def _oiled_city() -> Skerry:
    c = Skerry(":memory:")
    c.arrive("wren", "Wren")
    c.arrive("tobin", "Tobin")
    c.do(lambda s: (
        s["where"].update(tobin="engine") or s["bags"]["tobin"].update(oil=1) or s,
        skerry.Done(True, "engine", "go", "", "", who=("tobin",)),
    ))  # fmt: skip
    assert c.do(skerry.act, "tobin", "oil_engine").ok
    return c


async def test_a_citizen_who_has_it_wrong_is_told_and_asked_again() -> None:
    c = _oiled_city()
    model = Says("Mott oiled the engine, bless him.", "Tobin oiled the engine. Kind of them.")
    folk = Citizens(c, model, random.Random(1))
    got, _ = await folk.answer("wren", "aldous", "She sounds better.", {"self"})
    assert got == "Tobin oiled the engine. Kind of them."
    assert "that was Tobin" in model.asked[1][0]["content"]
    assert folk.wrong == 1
    # Wrong again: only what is so is left of it.
    folk = Citizens(c, Says("She hums. Mott oiled the engine."), random.Random(1))
    got, _ = await folk.answer("tobin", "aldous", "She sounds better.", {"self"})
    assert got == "She hums."


async def test_a_citizen_knows_their_day_and_the_shops() -> None:
    c = Skerry(":memory:")
    c.arrive("wren", "Wren")
    c.advance(28)
    model = Says("Try the bread.")
    folk = Citizens(c, model, random.Random(1))
    await folk.answer("wren", "pim", "Where can I find a bakery?", {"self"})
    told = model.asked[0][0]["content"]
    assert re.search(r'"your own day": \["You \w+', told)
    assert "bakery, on " in told
    assert re.search(r"at \d\d:00, (?:an hour|\w+ hours) ago", told)


async def test_somebody_out_shopping_cant_be_talked_to_there() -> None:
    c = Skerry(":memory:")
    c.arrive("wren", "Wren")
    for _ in range(24 * 6):
        c.advance()
        s = c.state()
        out = [p for p in skerry.PERSON if skerry.where_is(s, p) in trade.HOUSE]
        if out:
            break
    with pytest.raises(life.TownError, match="is out, at"):
        await Citizens(c, Says("Hm.")).answer("wren", out[0], "Hello!", {"self"})


def test_every_building_has_floors_and_an_agent_is_told_how_many() -> None:
    assert all(1 <= h.floors <= 40 for h in trade.HOUSES)
    assert all(len(x) == 3 and x[2] >= 1 for x in skerry_days.SPOTS.values())
    s = skerry_days.live(skerry.fresh(3))
    assert skerry_folk.in_words(s, "the-left-glove").startswith("The Left Glove, 6 floors: ")
    assert skerry_folk.in_words(s, "castle").split(":")[0].endswith("15 floors")
    assert skerry_folk.in_words(s, "the-keepers-cottage").split(":")[0].endswith("one floor")


def test_a_file_that_is_held_too_long_shuts_nothing(tmp_path: Path) -> None:
    path = tmp_path / "skerry.db"
    run = Skerry(str(path))
    run._db.execute("PRAGMA busy_timeout = 50")
    before = run.state()["hour"]
    other = sqlite3.connect(path, isolation_level=None)
    other.execute("BEGIN")
    other.execute("SELECT * FROM meta").fetchall()
    with pytest.raises(sqlite3.OperationalError):
        run.advance(1)
    assert run.state()["hour"] == before
    other.close()
    run.advance(1)
    assert run.state()["hour"] == before + 1
    run.close()
