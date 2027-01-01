"""The weather of High Skerry, the crystal's force field, the views from above, and who belongs to each
building. No model."""

from __future__ import annotations

import copy
import json
import sqlite3
from collections import Counter
from pathlib import Path
from typing import Any

import pytest

from cities import TownError, skerry, skerry_days, skerry_folk, skerry_truth
from cities import skerry_sky as sky
from cities import skerry_trade as trade
from cities.skerry_life import Citizens, Hands, Skerry, needs, tools


def when(kind: str, seed: int = 7, **more: Any) -> dict[str, Any]:
    """A living city with somebody in it, in the first hour that has this weather."""
    s = skerry_days.begin(skerry.arrive(skerry.fresh(seed), "wren", "Wren"))
    s["hour"] = next(h for h in range(24, 5000) if sky.weather({**s, "hour": h}) == kind)
    s["folk_hour"] = -1
    return s | more


def at(s: dict[str, Any], place: str, **bag: int) -> dict[str, Any]:
    s = copy.deepcopy(s)
    s["where"]["wren"] = place
    s["bags"]["wren"] = {k.replace("_", " "): n for k, n in bag.items()}
    return s


def up(s: dict[str, Any], charge: int = 100) -> dict[str, Any]:
    return {**copy.deepcopy(s), "field": {"on": True, "charge": charge}}


# ── the weather ──────────────────────────────────────────────────────


def test_the_sky_turns_and_has_all_of_it() -> None:
    for seed in range(1, 6):
        s = skerry.fresh(seed)
        days = [sky.weather({**s, "hour": h}) for h in range(24 * 60)]
        share = Counter(days)
        assert set(share) == set(sky.KINDS)
        assert all(share[k] >= 24 for k in sky.KINDS), share
        assert (
            sum(a != b for a, b in zip(days, days[1:], strict=False)) > 60
        )  # more than once a day
        assert (share["storm"] + share["snow"]) / len(days) < 0.35


def test_the_forecast_is_what_comes() -> None:
    s = skerry.fresh(3)
    for h in range(200):
        now = {**s, "hour": h}
        for ahead in (1, 6, 12):
            assert sky.weather(now, ahead) == sky.weather({**s, "hour": h + ahead})
    assert sky.rough_within(when("storm"), 0) == 0


def test_rain_and_a_storm_fill_the_cistern_and_snow_does_not() -> None:
    for kind, wet in (("rain", True), ("storm", True), ("snow", False), ("clear", False), ("cloud", False)):  # fmt: skip
        s = when(kind)
        assert skerry.raining(s) is wet
        after = skerry.tick(s)
        assert (after["water"] > s["water"]) is wet, kind


def test_the_field_holds_off_storm_and_snow_and_lets_rain_through() -> None:
    assert sky.rough(up(when("storm"))) == "" and not skerry.raining(up(when("storm")))
    assert sky.rough(up(when("snow"))) == ""
    assert skerry.raining(up(when("rain")))
    assert "force field" in sky.in_words(up(when("storm")))


def _hour(kind: str, field: bool, **row: Any) -> tuple[dict[str, Any], dict[str, Any]]:
    s = when(kind)
    s["trade"] |= row
    s = up(s) if field else s
    before = copy.deepcopy(s["trade"])
    trade.hour(s["trade"], {"seed": 7, "hour": s["hour"], "rain": skerry.raining(s), "lift": True,
                            "train": True, "rough": sky.rough(s),
                            "held": field and sky.weather(s) in sky.ROUGH})  # fmt: skip
    return before, s["trade"]


def test_a_storm_does_harm_and_the_field_blocks_all_of_it() -> None:
    was, now = _hour("storm", False)
    worn = [b["w"] - a["w"] for a, b in zip(was["rows"], now["rows"], strict=True)]
    assert max(worn) >= trade.STRIKE and sum(w > 0 for w in worn) > 3
    assert now["tally"]["harm"] == now["tally"]["rough"] == 1
    was, now = _hour("storm", True)
    worn = [b["w"] - a["w"] for a, b in zip(was["rows"], now["rows"], strict=True)]
    assert max(worn) == 0
    assert (now["tally"]["harm"], now["tally"]["rough"], now["tally"]["held"]) == (0, 0, 1)


def test_snow_takes_lamp_oil_unless_the_field_is_up() -> None:
    was, now = _hour("snow", False, oil=1000)  # so much that the lift brings none
    assert now["oil"] <= was["oil"] - trade.WARMTH
    was, now = _hour("snow", True, oil=1000)
    assert now["oil"] > was["oil"] - trade.WARMTH


def test_beds_wait_under_snow_and_are_beaten_down_by_a_storm() -> None:
    bed = {"plant": "moonbean", "by": "pim", "grown": 5, "wet": 5}
    for kind, field, grown in (("snow", 0, 5), ("storm", 0, 4), ("snow", 1, 6), ("storm", 1, 6), ("clear", 0, 6)):  # fmt: skip
        s = when(kind, beds=[dict(bed), None])
        s = up(s) if field else s
        assert skerry.tick(s)["beds"][0]["grown"] == grown, (kind, field)


# ── the crystal ──────────────────────────────────────────────────────


def test_the_field_is_raised_lowered_and_charged_at_the_wind_house() -> None:
    s = at(when("storm"), "windhouse", oil=1, lantern=1, jar_of_thunder=1)
    s["field"] = {"on": False, "charge": 0}
    s, done = skerry.act(s, "wren", "raise_field")
    assert not done.ok and "too dark" in done.text
    for item in ("oil", "lantern", "jar of thunder"):
        before = s["field"]["charge"]
        s, done = skerry.act(s, "wren", "charge_crystal", item)
        assert done.ok and s["field"]["charge"] == before + sky.CHARGES[item]
        assert ("Stormglass", before, before + sky.CHARGES[item]) in done.changes
    s, done = skerry.act(s, "wren", "raise_field")
    assert done.ok and s["field"]["on"] and ("Force field", "down", "up") in done.changes
    assert not skerry.act(s, "wren", "raise_field")[1].ok
    s, done = skerry.act(s, "wren", "lower_field")
    assert done.ok and not s["field"]["on"]
    assert not skerry.act(s, "wren", "lower_field")[1].ok
    s["bags"]["wren"]["oil"], s["field"]["charge"] = 1, sky.FULL_CHARGE
    assert not skerry.act(s, "wren", "charge_crystal", "oil")[1].ok
    assert s["bags"]["wren"]["oil"] == 1


def test_holding_a_storm_costs_more_and_a_spent_crystal_lets_go() -> None:
    for kind, cost in (("storm", sky.HOLDS), ("snow", sky.HOLDS), ("rain", sky.IDLES)):
        assert skerry.tick(up(when(kind)))["field"]["charge"] == 100 - cost
    after = skerry_days.live(up(when("storm"), charge=3))
    assert after["field"] == {"on": False, "charge": 0}
    assert any("force field went out" in n["told"] for n in after["news"])


def test_a_clear_day_charges_it() -> None:
    s = skerry.fresh(7)
    s["field"]["charge"] = 0
    s["hour"] = next(
        h for h in range(2000) if h % 24 == 10 and sky.weather({**s, "hour": h}) == "clear"
    )
    assert skerry.tick(s)["field"]["charge"] == sky.SUN


def test_the_city_looks_after_its_field_by_itself() -> None:
    s, told, blocked, hit = skerry.fresh(7), Counter(), 0, 0
    for _ in range(24 * 30):
        s = skerry_days.live(s)
        told.update(n["action"] for n in s["news"])
        s["news"] = []
        assert skerry_days.books_right(s) and 0 <= s["field"]["charge"] <= 100
        blocked += sky.shielded(s) and sky.weather(s) in sky.ROUGH
        hit += bool(sky.rough(s))
    assert min(told[k] for k in ("raise_field", "lower_field", "charge_crystal", "weather")) >= 3
    assert blocked and hit  # neither never on, nor so good that weather doesn't matter


def _month(field: bool | None) -> dict[str, float]:
    s = skerry.fresh(2)
    for _ in range(24 * 30):
        if field is not None:
            s["field"] = {"on": field, "charge": 100 if field else 0}
        s = skerry_days.live(s)
        s["news"] = []
    assert skerry_days.books_right(s)
    days = s["trade"]["days"][10:]
    return {k: sum(d[k] for d in days) / len(days) for k in ("content", "people", "harm", "hungry")}


def test_a_month_with_the_field_is_better_than_one_without() -> None:
    held, bare = _month(True), _month(False)
    assert held["harm"] == 0 < bare["harm"]
    assert held["content"] > bare["content"] + 3
    assert bare["people"] > 1000 and bare["hungry"] < 20  # and without it the city still lives


def test_hours_one_by_one_are_the_same_as_all_at_once() -> None:
    s = skerry.fresh(5)
    a, b = skerry_days.live(s, 200), s
    for _ in range(200):
        b = skerry_days.live(b)
    assert a == b


# ── from above ───────────────────────────────────────────────────────


def test_a_balloon_ride_costs_a_bit_and_shows_the_city_as_it_is() -> None:
    s = at(when("clear"), "landing", bit=2)
    chest = s["trade"]["chest"]
    after, done = skerry.act(s, "wren", "balloon_ride")
    assert done.ok and after["bags"]["wren"]["bit"] == 1 and after["trade"]["chest"] == chest + 1
    assert after["where"]["wren"] == "landing"
    seen = [
        p["id"]
        for p in skerry.PLACES
        if f"{p['name']}: {skerry.place_now(after, p['id'])}" in done.text
    ]
    assert len(seen) == 4 and sky.in_words(s) in done.text
    assert not skerry.act(at(s, "landing"), "wren", "balloon_ride")[1].ok


def test_every_place_comes_under_the_balloon_in_time() -> None:
    s, seen = at(when("clear"), "landing", bit=1), set()
    for hour in range(80):
        text = skerry._balloon(
            copy.deepcopy(s) | {"hour": hour, "field": {"on": True, "charge": 99}}, "wren"
        )[0]
        seen |= {p["id"] for p in skerry.PLACES if f"{p['name']}: " in text}
    assert seen == set(skerry.PLACE) - {"landing", "steps", "castle"}


def test_no_balloon_in_a_storm_unless_the_field_is_up() -> None:
    for kind in sky.ROUGH:
        s = at(when(kind), "landing", bit=1)
        _, done = skerry.act(s, "wren", "balloon_ride")
        assert not done.ok and "No balloon goes up" in done.text
        assert skerry.act(up(s), "wren", "balloon_ride")[1].ok


def test_the_observatory_shows_a_place_who_is_there_and_the_sky_to_come() -> None:
    s = at(when("clear"), "landing")
    s = skerry.arrive(s, "tobin", "Tobin")
    s["where"]["tobin"] = "engine"
    _, done = skerry.act(s, "wren", "observatory", "Engine Hall")
    assert done.ok and "Tobin" in done.text and skerry.place_now(s, "engine") in done.text
    assert f"In 6 hours: {sky.coming(s, 6)}." in done.text
    assert not skerry.act(s, "wren", "observatory", "")[1].ok


def test_whoever_looks_around_is_told_the_weather() -> None:
    s = at(when("snow"), "tree")
    assert "It is snowing on the city." in skerry.look(s, "wren")
    assert "It is snowing on the city." in needs(s)


# ── who belongs where ────────────────────────────────────────────────


@pytest.fixture(scope="module")
def lived() -> dict[str, Any]:
    return skerry_days.live(skerry.fresh(7), 24 * 20 + 6)


def test_every_building_and_place_has_its_people(lived: dict[str, Any]) -> None:
    rows = lived["trade"]["rows"]
    for h in trade.HOUSES:
        got = skerry_folk.inside(lived, h.id)
        folk = got["people"]
        assert folk, h.id
        assert len({p["name"] for p in folk}) == len(folk) == len({p["id"] for p in folk}), h.id
        mine = trade.folk(lived["trade"], h.n)
        assert [p["id"] for p in folk[: len(mine)]] == mine and len(mine) == rows[h.n]["p"], h.id
        staff = {p["home"] for p in folk if p["tie"] == "works" and "home" in p}
        assert staff == {
            trade.HOUSES[i].id for i, r in enumerate(rows) if r["job"] == h.n and r["p"]
        }
        lords = [p for p in folk if p["tie"] == "owns" and p.get("home")]
        assert [p["home"] for p in lords] == (
            [trade.HOUSES[trade.LANDLORD[h.n]].id] if h.role in trade.TRADES else []
        )
    for place in skerry.PLACE:
        folk = {p["id"] for p in skerry_folk.inside(lived, place)["people"]}
        assert folk >= {skerry.KEEPER[place]["id"]} if place in skerry.KEEPER else len(folk) >= 19
        assert folk >= set(skerry.here(lived, place))


def test_a_person_has_one_name_everywhere(lived: dict[str, Any]) -> None:
    names: dict[str, set[str]] = {}
    for h in trade.HOUSES:
        for p in skerry_folk.inside(lived, h.id)["people"]:
            names.setdefault(p["id"], set()).add(p["name"])
    assert all(len(x) == 1 for x in names.values())
    citizens = {p["name"] for p in skerry.PEOPLE}
    assert not citizens & {n for k, x in names.items() if k not in skerry.PERSON for n in x}


def test_an_empty_house_has_somebody_with_the_key(lived: dict[str, Any]) -> None:
    s = copy.deepcopy(lived)
    for h in (next(h for h in trade.HOUSES if h.role == r) for r in ("home", "noble", "guard")):
        s["trade"]["rows"][h.n]["p"] = 0
        folk = skerry_folk.inside(s, h.id)["people"]
        assert folk and folk[0]["name"], h.id
    shop = next(h for h in trade.HOUSES if h.role == "meal")
    lord = trade.HOUSES[trade.LANDLORD[shop.n]]
    s["trade"]["rows"][lord.n]["p"] = 0
    owner = next(p for p in skerry_folk.inside(s, shop.id)["people"] if p["tie"] == "owns")
    assert (owner["id"], owner["name"]) == (lord.id, lord.name)


@pytest.mark.parametrize("hour", range(24))
def test_nobody_is_in_two_buildings_at_once(lived: dict[str, Any], hour: int) -> None:
    s = {**lived, "hour": lived["hour"] // 24 * 24 + hour, "folk_hour": -1}
    seen: dict[str, str] = {}
    for where in (*trade.HOUSE, *skerry.PLACE):
        for p in skerry_folk.inside(s, where)["people"]:
            if p["here"]:
                assert seen.setdefault(p["id"], where) == where, p


def _names(t: dict[str, Any], n: int) -> list[str]:
    return [skerry_folk._person(7, key) for key in trade.folk(t, n)]


def test_whoever_moves_keeps_their_name(lived: dict[str, Any]) -> None:
    t = copy.deepcopy(lived)["trade"]
    shop = next(h.n for h in trade.HOUSES if h.role == "meal" and t["rows"][h.n]["p"])
    lodge = next(h.n for h in trade.HOUSES if h.role == "bed" and t["rows"][h.n]["p"] >= 3)
    keepers, lodgers = _names(t, shop), _names(t, lodge)
    trade._join(t, lodge, trade._leave(t, shop, t["rows"][shop]["p"]))
    assert _names(t, shop) == [] and _names(t, lodge) == lodgers + keepers
    trade._join(t, shop, trade._leave(t, lodge, 1))
    assert _names(t, shop) == keepers[-1:]


def test_whoever_failed_with_a_shop_is_not_its_next_keeper(lived: dict[str, Any]) -> None:
    t = copy.deepcopy(lived)["trade"]
    n = next(h.n for h in trade.HOUSES if h.role == "meal" and t["rows"][h.n]["p"])
    old, sum_ = trade.folk(t, n), sum(r["p"] for r in t["rows"])
    t["rows"][n].update(t=0, g=0, low=trade.BROKE_DAYS)
    t["unmet"]["meal"], t["chest"] = 999, 5000
    news = trade._doors(t, 7, 30)
    assert "shutters" in news[0][1] and any("opened" in x for w, x in news if "again" in x)
    new = trade.folk(t, n)
    assert len(new) == 2 and not set(new) & set(old), (old, new)
    assert (
        sum(r["p"] for r in t["rows"])
        == sum_ - t["tally"]["left"] + lived["trade"]["tally"]["left"]
    )


@pytest.mark.parametrize("seed", [1, 7, 42, 2026])
def test_no_two_people_share_a_name(seed: int) -> None:
    first, lefts = skerry_folk._names(seed)
    left = [n for f in skerry_folk.FOLK for n in lefts[f]]  # each people has its own
    every = [*first.values(), *left, *(p["name"] for p in skerry.PEOPLE)]
    assert len(every) == len(set(every)) and min(map(len, lefts.values())) > 10_000
    later = [skerry_folk._person(seed, f"new.{i}") for i in range(3 * min(map(len, lefts.values())))]
    assert len({*later, *first.values()}) == len(later) + len(first)
    books = [k for k in first if not k.startswith("kin.")]
    assert len(books) == len(trade.HOUSES) * skerry_folk.MOST_ROOMS


def test_a_city_that_counted_its_keepers_lives_on() -> None:
    s = skerry_days.live(skerry.fresh(7), 24)
    s["trade"].pop("new", None)
    for i, row in enumerate(s["trade"]["rows"]):
        row.pop("who", None), row.pop("was", None)
        if row["p"] and trade.HOUSES[i].role == "meal":
            row["k"] = 2
    s = skerry_days.live(skerry.upgrade(json.loads(json.dumps(s))), 24 * 15)
    now = [k for h in trade.HOUSES for k in trade.folk(s["trade"], h.n)]
    assert len(now) == len(set(now)) == sum(r["p"] for r in s["trade"]["rows"])
    assert skerry_days.books_right(s) and s["trade"]["new"]
    names = [skerry_folk._person(7, k) for k in now]
    assert len(names) == len(set(names)) and not any("k" in r for r in s["trade"]["rows"])
    assert all(skerry_folk.inside(s, h.id)["people"] for h in trade.HOUSES)


def test_the_people_stay_themselves_through_the_years() -> None:
    s = skerry_days.begin(skerry.fresh(7))
    everybody = lambda: [k for h in trade.HOUSES for k in trade.folk(s["trade"], h.n)]  # noqa: E731
    before = seen = set(everybody())
    gone: set[str] = set()
    for _ in range(40):
        s = skerry_days.live(s, 24)
        now = everybody()
        assert len(now) == len(set(now)) == sum(r["p"] for r in s["trade"]["rows"])
        # Nobody turns up who neither lived here nor came up with the lift, and nobody returns.
        assert all(k in before or k.startswith("new.") for k in now)
        assert not gone & set(now)
        gone |= (before | seen) - set(now)
        seen |= set(now)
    assert s["trade"]["new"] and any("who" in r for r in s["trade"]["rows"])


async def test_an_agent_can_look_inside(tmp_path: Path) -> None:
    city = Skerry(str(tmp_path / "skerry.db"))
    city.arrive("wren", "Wren")
    hands = Hands(city, Citizens(city, None), "wren")
    hands.enter_town()
    assert "look_inside" in {t["function"]["name"] for t in tools()}
    step = await hands.run("look_inside", {"where": "The Pigeon Post"})
    assert step.ok and "Keeps The Pigeon Post" in step.text and not step.changed
    assert (await hands.run("look_inside", {"where": "wind house"})).text.count("Linnet Voss")
    refused = await hands.run("look_inside", {"where": "The Moon Bank"})
    assert not refused.ok and "called that" in refused.text
    city.close()
    with pytest.raises(TownError):
        skerry_folk.inside(skerry_days.begin(skerry.fresh()), "nowhere")


# ── the money's name, and older cities ───────────────────────────────


def test_money_has_one_name_and_the_old_one_is_still_understood() -> None:
    assert (skerry.thing("bit"), skerry.thing("bit", 3)) == ("a snippbit", "3 snippbits")
    for said in ("a snippbit", "3 snippbits", "bits", "silver bit", "two silver bits", "Snippbit"):
        assert skerry.item_id(said) == "bit", said
    words = json.dumps(skerry.DATA) + "".join(a.what for a in skerry.ACTIONS.values())
    words += json.dumps(tools()) + needs(skerry.fresh()) + trade.bits(2)
    assert "silver bit" not in words.lower() and "snippbit" in words


def test_what_was_written_before_is_told_in_the_new_word(tmp_path: Path) -> None:
    path = str(tmp_path / "skerry.db")
    city = Skerry(path)
    city.arrive("wren", "Wren")
    city.remember("pim", "wren", "They owe two silver bits", {"town"})
    city.close()
    db = sqlite3.connect(path)
    state = json.loads(db.execute("SELECT value FROM meta WHERE key='state'").fetchone()[0])
    del state["field"]
    db.execute("UPDATE meta SET value=? WHERE key='state'", (json.dumps(state),))
    # Also a city whose first renaming missed some of it.
    db.execute("UPDATE meta SET value='snippbit' WHERE key='money'")
    db.execute(
        "UPDATE record SET told='Paid 3 SILVER BITS, or Silver Bits. A silver bite.', changes_json='[[\"Silver bits\", 0, 3]]'"
    )
    db.commit()
    db.close()
    city = Skerry(path)
    (row,) = city.record()
    assert row["told"] == "Paid 3 Snippbits, or Snippbits. A silver bite." and row["changes"] == [
        ["Snippbits", 0, 3]
    ]
    assert city.memories("pim")[0]["text"] == "They owe two snippbits"
    assert (
        city.state()["field"] == sky.fresh() and city.state()["bags"]["wren"]["bit"] == skerry.START
    )
    city.close()


def test_a_city_from_before_the_weather_lives_on() -> None:
    s = skerry_days.live(skerry.fresh(7), 60)
    del s["field"]
    for row in (s["trade"]["tally"], *s["trade"]["days"]):
        for key in ("rough", "held", "harm"):
            del row[key]
    after = skerry_days.live(skerry.upgrade(s), 48)
    assert skerry_days.books_right(after) and "rough" in after["trade"]["days"][0]


# ── what is said of it ───────────────────────────────────────────────


@pytest.mark.parametrize(
    ("kind", "field", "line", "true"),
    [
        ("storm", False, "There's a storm over us.", True),
        ("clear", False, "There's a storm over us.", False),
        ("clear", False, "It's snowing.", False),
        ("snow", False, "It's snowing.", True),
        ("snow", False, "It is raining now.", False),
        ("clear", False, "There's a storm in the jar.", True),
        ("clear", False, "When there's a storm we stay in.", True),
        ("storm", True, "The force field is up.", True),
        ("clear", False, "The force field is up.", False),
        ("storm", True, "The shield is down.", False),
        ("clear", False, "I raised the force field this morning.", False),
    ],
)  # fmt: skip
def test_what_is_said_of_the_sky_is_held_to_it(
    kind: str, field: bool, line: str, true: bool
) -> None:
    s = when(kind)
    k = skerry_truth.Known(
        up(s) if field else s, [], "linnet", "wren", "", skerry_truth.names_of(s)
    )
    assert (skerry_truth.fault(line, k) == "") is true, skerry_truth.fault(line, k)
