"""Zionnel's rules (server/cities/zionnel*.py): the egg's closed chain, the money, the moods, the long run, every link."""

from __future__ import annotations

import re
from functools import cache
from pathlib import Path
from typing import Any

import pytest

from cities import TownError
from cities import zionnel as z
from cities import zionnel_act as act
from cities import zionnel_checks as checks
from cities import zionnel_folk as folk
from cities import zionnel_sky as sky
from cities.zionnel_life import Zionnel

ROOT = Path(__file__).parents[2]
ROPES = ROOT / "src/zion/ropes.ts"
CUT_FROM, CUT_FOR, AFTER = 30, 12, 30  # day of the cut, its days, days after the mend


@cache
def long_run(seed: int = 7, days: int = 400) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    return checks.run(seed, days)


@cache
def cut_run(link: str) -> list[dict[str, Any]]:
    plan = {CUT_FROM: lambda s: z.cut(s, link), CUT_FROM + CUT_FOR: lambda s: z.mend(s, link)}
    return checks.run(7, CUT_FROM + CUT_FOR + AFTER, plan=plan)[1]


def lived(hours: int, seed: int = 7) -> dict[str, Any]:
    s = z.fresh(seed)
    for _ in range(hours):
        z.step(s)
    return s


# ── the data agrees with the drawing ─────────────────────────────────
def test_the_stops_and_cables_are_the_drawings() -> None:
    src = ROPES.read_text(encoding="utf-8")
    stops = re.findall(r'\["(\w+)", "([^"]+)", -?\d+, -?\d+\]', src.split("STOPS_AT")[1].split("];")[0])
    assert [(s["id"], s["name"]) for s in z.STOPS] == stops
    legs = re.findall(r'\{ from: "(\w+)", to: "(\w+)"', src.split("export const LEGS")[1].split("];")[0])
    assert [(g["from"], g["to"]) for g in z.LEGS] == legs
    assert all(g["id"] == f"{g['from']}-{g['to']}" for g in z.LEGS)


def test_the_skins_are_the_drawings() -> None:
    src = (ROOT / "src/zion/plan.ts").read_text(encoding="utf-8")
    great = re.findall(r'\["(\w+)", "([^"]+)", "(\w+)", -?\d', src)
    others = re.findall(r'\["([A-Z][^"]+)", "(\w+)"\]', src.split("const OTHERS")[1].split("];")[0])
    drawn = great + [(re.sub(r"[^a-z]+", "-", n.lower()), n, u) for n, u in others]
    assert list(z.SKINS) == drawn and len(z.SKINS) == 36


def test_the_households_are_the_drawn_citys_homes_of_five_callings_one_in_four_in_another_callings_home() -> None:
    # data/zionnel_homes.json, from the drawing's register (test_zionnel_homes.py)
    assert len(z.HOMES) == len(z.HOME_IDS) > 700
    assert {h[1] for h in z.HOMES} == set(z.CALLINGS)
    other = sum(1 for h in z.HOMES if h[1] != h[2])
    assert 0.18 < other / len(z.HOMES) < 0.32


# ── the hour ─────────────────────────────────────────────────────────
def test_sixty_hours_at_once_are_sixty_single_hours() -> None:
    s = z.fresh(3)
    one = z.live(s, 60)
    many = s
    for _ in range(60):
        many = z.live(many, 1)
    assert one == many
    assert s == z.fresh(3)  # live doesn't touch what it was given


def test_the_books_hold_every_hour_and_money_only_moves() -> None:
    s = z.fresh(7)
    for _ in range(24 * 12):
        z.step(s)
        assert z.books_right(s), z.clock(s)
    assert s["books"]["minted"] > 0


def test_a_stolen_coin_breaks_the_books() -> None:
    s = lived(30)
    s["homes"][5][0] += 1
    assert not z.books_right(s)


def test_the_egg_goes_the_whole_way_and_its_shell_comes_back_as_dust() -> None:
    s = lived(24 * 6)
    t = {k: sum(r.get(k, 0) for r in s["days"]) for k in
         ("gathered", "quick", "still", "candled", "sold_hungry", "sold_clever", "cracked", "plates", "brewed",
          "potions", "recipes", "shells", "lined", "home")}  # fmt: skip
    assert all(v > 0 for v in t.values()), t
    assert t["quick"] / (t["quick"] + t["still"]) == pytest.approx(z.QUICK / 100, abs=0.01)


def test_no_quick_egg_passes_the_listening_house() -> None:
    """With the hatchers stopped the quick eggs stay in the house, and once their door is full the sorting stops:
    the still door gets nothing more, and no quick egg went anywhere but home or the house."""
    s = z.cut(lived(24 * 3), "hatchers")
    for _ in range(24 * 4):
        z.step(s)
    box = s["stops"]["listening"]
    assert box["quick"] == z.BOXES["quick"]
    quick = sum(r.get("quick", 0) for r in s["days"]) + s["today"].get("quick", 0)
    home = sum(r.get("home", 0) for r in s["days"]) + s["today"].get("home", 0)
    assert quick == home + box["quick"]
    before = s["today"].get("still", 0)
    z.step(s)
    assert s["today"].get("still", 0) == before


def test_climbers_leave_the_last_third() -> None:
    s = z.fresh(7)
    s["wild"], s["laid"] = 90, [300] * 7
    for _ in range(12):
        z.step(s)
    assert s["wild"] >= 100  # a third of 300


def test_taking_too_many_eggs_brings_the_slack() -> None:
    s = lived(48)
    s["gathered"] = [600] * 7  # far more than a third of the laying was kept
    before = z.laying(s)
    for _ in range(4):
        z._birds_day(s)  # noqa: SLF001
    assert s["sulk"] > 0.4 and z.laying(s) < before * 0.85
    assert "slack" in z.slack_words(s)


# ── the sky ──────────────────────────────────────────────────────────
def test_the_fog_climbs_by_night_and_sinks_by_noon() -> None:
    s = z.fresh(7) | {"hour": 0}
    level = [sky.tide(s | {"hour": h}) for h in range(24)]  # a new city's first day is still
    assert level[0] == max(level) == 50 and level[12] == min(level) == 0  # the hours of the picture (src/zion/air.ts)
    held = s | {"made": {"mood": {"is": "high_fog", "from": 0, "until": 99}}}
    low = s | {"made": {"mood": {"is": "baring", "from": 0, "until": 99}}}
    assert sky.tide(held) > sky.tide(s) + 50 and sky.tide(low) < sky.tide(s) - 30


def test_moods_come_in_their_shares_and_the_baring_once_a_year() -> None:
    s = z.fresh(11)
    seen = [sky.mood_at(s, h) for h in range(0, 24 * 360, 3)]
    share = {k: seen.count(k) / len(seen) for k in sky.KINDS}
    assert 0.5 < share["still"] < 0.75 and 0.06 < share["gale"] < 0.18 and 0.05 < share["lightning"] < 0.12
    assert seen.count("baring") == 8  # one day of 24 hours, looked at every third hour
    assert len(list(sky.moulting_days(11, 0))) == 7


def test_a_burning_comes_every_two_to_five_days_at_dusk() -> None:
    days = sky.burning_days(7, 400)
    gaps = [b - a for a, b in zip(days, days[1:], strict=False)]
    assert min(gaps) >= 2 and max(gaps) <= 5
    s = z.fresh(7) | {"hour": 30}
    nxt = sky.next_burning(s)
    assert nxt % 24 == sky.DUSK and 0 <= nxt - 30 <= 5 * 24


def test_the_burning_drops_ash_and_keeps_its_phoenix() -> None:
    s = z.fresh(7)
    s["hour"] = sky.next_burning(s) - 1
    phoenixes = s["birds"]["phoenix"]
    z.step(s)
    assert s["burnings"] == 1 and s["stops"]["shellworks"]["ash"] > 0
    assert s["birds"]["phoenix"] == phoenixes and any(n["action"] == "burning" for n in s["news"])


def test_a_gale_stops_the_climbers_and_wears_the_cables() -> None:
    s = lived(24) | {"hour": 24 + 6}
    calm = z.copied(s)
    gale = z.copied(s) | {"made": {"mood": {"is": "gale", "from": 0, "until": 999}}}
    gale["wild"] = calm["wild"] = 300
    z.step(calm)
    z.step(gale)
    assert gale["today"].get("gathered", 0) == 0 < calm["today"].get("gathered", 0)
    assert sum(g["wear"] for g in gale["legs"].values()) > sum(g["wear"] for g in calm["legs"].values())


def test_a_cut_skin_sags_its_neighbours_tighten_and_tuners_come_running() -> None:
    s = lived(24 + 5)
    i = z.SKIN["sallowmere"]
    before = [x[0] for x in s["skins"][i - 1 : i + 2]]
    s = z.cut(s, "sallowmere")
    after = [x[0] for x in s["skins"][i - 1 : i + 2]]
    assert after[1] < before[1] - 20 and after[0] > before[0] and after[2] > before[2]
    assert "Sallowmere" in " ".join(z.feels(s))
    for _ in range(24):
        z.step(s)
    assert s["skins"][i][1] == 0  # spliced within the day


# ── the long run ─────────────────────────────────────────────────────
def test_four_hundred_days_without_starving_going_broke_for_ever_or_a_stock_without_end() -> None:
    s, rows = long_run()
    assert checks.problems(s, rows) == []
    assert len(rows) == 400 and s["burnings"] > 80


@pytest.mark.parametrize("seed", [3, 19])
def test_other_seeds_hold_too(seed: int) -> None:
    s, rows = checks.run(seed, 160)
    assert checks.problems(s, rows) == []


def test_the_city_is_content_and_busy_in_the_long_run() -> None:
    _, rows = long_run()
    late = rows[200:]
    assert checks.mean(late, "content") > 60
    assert checks.mean(late, "hungry") < 20
    assert checks.mean(late, "cracked") > 50 and checks.mean(late, "brewed") > 20


# ── every link ───────────────────────────────────────────────────────
@pytest.mark.parametrize("link", list(checks.FELT_IN))
def test_cutting_each_link_is_felt_and_mending_it_finds_back(link: str) -> None:
    key, rises, by = checks.FELT_IN[link]
    _, base = long_run()
    cut = cut_run(link)
    assert checks.felt(base, cut, key, CUT_FROM + 2, CUT_FROM + CUT_FOR, rises=rises, by=by) == ""
    end = CUT_FROM + CUT_FOR + AFTER
    assert checks.found_back(base, cut, key, end - 10, end, rises=rises) == ""


def test_every_link_has_a_check() -> None:
    assert set(checks.FELT_IN) == set(z.LINKS)


def test_a_cut_cable_backs_up_what_is_behind_it() -> None:
    cut = cut_run("table-shellworks")
    day = CUT_FROM + CUT_FOR - 1
    _, base = long_run()
    assert cut[day].get("cracked", 0) < base[day]["cracked"] * 0.5  # the shells filled the table, the pans, the kitchens


# ── visitors ─────────────────────────────────────────────────────────
def visitor(hour: int, place: str) -> dict[str, Any]:
    s = lived(hour)
    s, done = act.arrive(s, act.VISITOR, "You")
    assert done.ok
    s, done = act.go(s, act.VISITOR, place)
    assert done.ok
    return s


def test_a_refusal_says_why_and_changes_nothing() -> None:
    s = visitor(24 + 2, "exchange")  # two at night
    new, done = act.act(s, act.VISITOR, "bid")
    assert not done.ok and "ten to four" in done.text and new == s
    new, done = act.act(s, act.VISITOR, "climb")
    assert not done.ok and "can't be done here" in done.text and new == s


def test_buying_an_egg_cracking_it_and_bringing_the_shell() -> None:
    s = visitor(24 + 11, "exchange")
    s["stops"]["exchange"]["candled"] = 3
    s, done = act.act(s, act.VISITOR, "bid")
    assert done.ok and s["bags"]["you"]["egg"] == 1 and z.books_right(s)
    s, _ = act.go(s, act.VISITOR, "kitchens")
    s, done = act.act(s, act.VISITOR, "crack")
    assert done.ok and s["bags"]["you"]["shell"] == 1
    s, _ = act.go(s, act.VISITOR, "shellworks")
    shells = s["stops"]["shellworks"].get("shell", 0)
    s, done = act.act(s, act.VISITOR, "sell_shell")
    assert done.ok and s["stops"]["shellworks"]["shell"] == shells + 1 and z.books_right(s)


def test_nobody_cracks_an_egg_alone() -> None:
    s = visitor(24 + 3, "kitchens")
    s["bags"]["you"]["egg"] = 1
    _, done = act.act(s, act.VISITOR, "crack")
    assert not done.ok and "alone" in done.text


def test_the_long_table_keeps_a_seat_once_a_day() -> None:
    s = visitor(24 + 12, "table")
    s, done = act.act(s, act.VISITOR, "sit")
    assert done.ok
    _, done = act.act(s, act.VISITOR, "sit")
    assert not done.ok and "tomorrow" in done.text


def test_every_action_is_known_at_some_place() -> None:
    placed = {a for acts in act.AT.values() for a in acts}
    assert placed == set(act.ACTIONS)


# ── ordered changes ──────────────────────────────────────────────────
def test_orders_cut_mend_mood_light_and_undo() -> None:
    s = lived(30)
    s, text = act.change(s, {"do": "cut", "where": "the Candling Tower"})
    assert s["legs"]["candling-exchange"]["cut"] and "Candling Tower" in text
    with pytest.raises(TownError, match="cut already"):
        act.change(s, {"do": "cut", "where": "candling-exchange"})
    s, _ = act.change(s, {"do": "undo"})
    assert not s["legs"]["candling-exchange"]["cut"]
    s, _ = act.change(s, {"do": "mood", "mood": "gale", "hours": "5"})
    assert sky.mood(s) == "gale" and sky.mood(s, 4) == "gale"
    assert s["made"]["mood"]["until"] == s["hour"] + 5
    s, _ = act.change(s, {"do": "light", "hour": "dusk"})
    assert act.light(s) == 19
    s, _ = act.change(s, {"do": "cut", "where": "fog fishers"})
    assert s["services"]["fishers"]
    s, _ = act.change(s, {"do": "mend", "where": "fishers"})
    assert not s["services"]["fishers"]


@pytest.mark.parametrize("order, why", [
    ({"do": "explode"}, "Unknown order"),
    ({"do": "cut", "where": "the moon"}, "no link called"),
    ({"do": "cut", "where": "ledges-listening", "extra": 1}, "something I don't know"),
    ({"do": "mood", "mood": "tornado"}, "Unknown mood"),
    ({"do": "mood", "mood": "gale", "hours": "99"}, "1 to 48"),
    ({"do": "light", "hour": "teatime"}, "An hour is"),
    ({"do": "mend", "where": "riggers"}, "whole already"),
    ({"do": "undo"}, "nothing to take back"),
    ("cut it all", "named fields"),
])  # fmt: skip
def test_orders_are_refused_with_the_reason(order: Any, why: str) -> None:
    s = lived(30)
    with pytest.raises(TownError, match=why):
        act.change(s, order)


# ── people ───────────────────────────────────────────────────────────
def test_citizens_have_a_home_a_job_a_shift_friends_and_a_grudge_some_across_species() -> None:
    ids = set(folk.PERSON) | set(folk.CREATURE)
    for p in folk.PEOPLE:
        assert p["job"] in z.JOBS and p["home"] and p["friends"] and p["grudge"] in ids
        assert set(p["friends"]) <= set(folk.PERSON)
    assert any(p["grudge"] in folk.CREATURE for p in folk.PEOPLE)
    assert all(c["grudge"] in folk.PERSON for c in folk.CREATURES)


def test_a_citizen_is_at_work_on_shift_and_at_supper_or_home_otherwise() -> None:
    s = z.fresh(7)
    for h in range(24):
        s["hour"] = 24 + h
        for p in folk.PEOPLE:
            at = folk.where_is(s, p["id"])
            assert at == "home" or at == "table" or folk.known(at) or at == "fog", (p["id"], h, at)


def test_inside_every_stop_place_skin_and_home() -> None:
    s = lived(24 + 11)
    for where in (*z.STOP, *folk.PLACE, *z.SKIN, z.HOME_IDS[0], z.HOME_IDS[-1]):
        got = folk.inside(s, where)
        assert got["name"] and got["floors"] and all("people" in f for f in got["floors"])
    work = folk.inside(s, "kitchens")
    assert work["floors"][0]["people"]  # cooks on shift


# ── the file ─────────────────────────────────────────────────────────
def test_the_city_in_a_file_records_what_was_done_and_lives_by_the_clock(tmp_path: Path) -> None:
    city = Zionnel(str(tmp_path / "z.db"))
    city.arrive("you", "You")
    city.advance(30)
    assert city.state()["hour"] == 30
    done = city.do(lambda s: act.act(s, "you", "press_cable"))
    assert done.ok and city.record(5, folk=False)[0]["action"] == "press_cable"
    assert city.make({"do": "cut", "where": "tuners"}).endswith("stopped work.")
    city.run(True, 1000.0, 60)
    assert city.catch_up_a_day(1000.0 + 60 * 5, 60) == 5
    city.close()
    again = Zionnel(str(tmp_path / "z.db"))
    assert again.state()["hour"] == 35 and again.state()["services"]["tuners"]
    again.close()


# ── the checks themselves ────────────────────────────────────────────
def test_every_planted_fault_is_caught(monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]) -> None:
    """server/zionnel_faults.py: each small fault in a copy of the rules fails one of these checks."""
    import importlib
    import sys

    monkeypatch.syspath_prepend(str(ROOT / "server"))
    monkeypatch.setattr(sys, "argv", ["zionnel_faults.py", "--days", "200"])
    faults = importlib.import_module("zionnel_faults")
    try:
        faults.main()
    finally:
        for name in [n for n in sys.modules if n == "cities" or n.startswith("cities.")]:
            del sys.modules[name]
    out = capsys.readouterr().out
    with capsys.disabled():  # with -s, the list is shown
        print(out)
    assert "MISSED" not in out and out.count("caught:") == len(faults.FAULTS), out
