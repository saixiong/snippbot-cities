"""High Skerry's people: three peoples, names of their own, kin on every floor, and a day for everybody
that agrees with the city's books (``skerry_folk``, ``skerry_hours``)."""

from __future__ import annotations

import copy
import random
import re
from collections import Counter
from typing import Any

import pytest

from cities import TownError, skerry, skerry_days, skerry_folk, skerry_hours
from cities import skerry_trade as trade
from cities.skerry_folk import FOLK, HOUSES

PLACES = (*trade.HOUSE, *skerry.PLACE)


@pytest.fixture(scope="module")
def lived() -> dict[str, Any]:
    """A city that has lived for 20 days, at midnight."""
    return skerry_days.live(skerry.fresh(7), 24 * 20 - skerry.fresh(7)["hour"] % 24)


def at(s: dict[str, Any], hour: int) -> dict[str, Any]:
    return skerry_folk._at_hour(s, hour)


# ── who they are ─────────────────────────────────────────────────────

NINETEEN = {
    "elf": {"philippa", "ambrose", "isaura", "corvane", "celestine", "ysolde"},
    "fairy": {"oona", "hollis", "linnet"},
}


def test_the_nineteen_are_of_the_peoples_the_brief_names() -> None:
    for p in skerry.PEOPLE:
        want = next((f for f, who in NINETEEN.items() if p["id"] in who), "human")
        assert skerry_folk.folk_of(7, p["id"]) == p["folk"] == want, p["id"]
        assert skerry_folk.life_of(7, p["id"])[1] == p["age"] and p["build"] in skerry_folk.BUILDS
    assert sum(p["folk"] == "human" for p in skerry.PEOPLE) == 10


def test_the_city_is_two_fifths_elves_a_third_humans_and_a_quarter_fairies(lived: dict[str, Any]) -> None:
    everybody = [w for w in skerry_folk.everybody(lived) if w.role != "visitor"]
    share = Counter(skerry_folk.folk_of(7, w.key) for w in everybody)
    n = sum(share.values())
    assert 0.35 <= share["elf"] / n <= 0.45, share
    assert 0.30 <= share["human"] / n <= 0.40, share
    assert 0.20 <= share["fairy"] / n <= 0.30, share
    books = Counter(skerry_folk.folk_of(7, w.key) for w in everybody if w.role != "kin")
    assert min(books.values()) > 300, books


def test_the_great_houses_are_elves_and_a_trade_draws_its_own_people() -> None:
    for h in HOUSES:
        if h.role == "noble":
            assert skerry_folk.house_folk(7, h) == ("elf", "elf"), h.id
    posts = [h for h in HOUSES if re.search("Post|Pigeon|Parcel|Lamp|Lantern", h.kind)]
    forges = [h for h in HOUSES if re.search("Forge|Foundry|Kiln|Pump|Workshop", h.kind)]
    assert Counter(skerry_folk.house_folk(7, h)[0] for h in posts).most_common(1)[0][0] == "fairy"
    assert Counter(skerry_folk.house_folk(7, h)[0] for h in forges).most_common(1)[0][0] == "human"


def test_some_homes_are_mixed_and_a_household_is_otherwise_of_one_people() -> None:
    homes = [h for h in HOUSES if h.role == "home"]
    mixed = [h for h in homes if len(set(skerry_folk.house_folk(7, h))) > 1]
    assert 0.08 <= len(mixed) / len(homes) <= 0.28
    for h in homes:
        first, second = skerry_folk.house_folk(7, h)
        assert [skerry_folk.folk_of(7, f"{h.n}.{i}") for i in range(4)] == [first, second] * 2


def test_whoever_moves_stays_who_they_are(lived: dict[str, Any]) -> None:
    t = copy.deepcopy(lived)["trade"]
    shop = next(h.n for h in HOUSES if h.role == "meal" and t["rows"][h.n]["p"] >= 2)
    lodge = next(h.n for h in HOUSES if h.role == "bed" and t["rows"][h.n]["p"] >= 2)
    them = trade.folk(t, shop)
    before = {k: (skerry_folk._person(7, k), skerry_folk.folk_of(7, k), skerry_folk.life_of(7, k),
                  skerry_folk.build_of(7, k)) for k in them}  # fmt: skip
    trade._join(t, lodge, trade._leave(t, shop, len(them)))
    for k in them:
        assert k in trade.folk(t, lodge)
        after = (skerry_folk._person(7, k), skerry_folk.folk_of(7, k), skerry_folk.life_of(7, k),
                 skerry_folk.build_of(7, k))  # fmt: skip
        assert after == before[k]


def test_elves_and_fairies_have_names_of_their_own_and_nobody_shares_one(lived: dict[str, Any]) -> None:
    called: dict[str, str] = {}
    for w in skerry_folk.everybody(lived):
        if w.role in ("visitor", "citizen"):
            continue
        name = skerry_folk.name(lived, w.key)
        assert name not in called, (w.key, called.get(name), name)
        called[name] = w.key
        given, family = name.split(" ", 1)
        f = skerry_folk.folk_of(7, w.key)
        assert given in skerry_folk.GIVEN[f], (w.key, f, name)
        house = trade.HOUSE.get(w.home)
        n, _ = skerry_folk._book_key(w.key)
        began = HOUSES[n] if n >= 0 else house
        if f != "human" and not (began and began.role == "noble"):
            # their own people's family name, or the family's they married into
            ours = skerry_folk.house_folk(7, began)[0] if began else f
            assert family in skerry_folk.FAMILIES[f] or family in skerry_folk.FAMILIES[ours], (w.key, name)
    assert not {p["name"] for p in skerry.PEOPLE} & set(called)
    # Nobody's name tells another people's: an elf with a fairy's family name is a married-in one only.
    lists = [set(skerry_folk.FAMILIES[f]) for f in FOLK]
    assert not (lists[0] & lists[1] or lists[0] & lists[2] or lists[1] & lists[2])


def test_lodgers_are_no_family_and_a_home_is_one() -> None:
    for names in (1, 2):
        first, _ = skerry_folk._names(7, names)
        lodgings = [h for h in HOUSES if h.role == "bed"]
        apart = [len({first[f"{h.n}.{i}"].split(" ", 1)[1] for i in range(1, 6)}) for h in lodgings]
        assert min(apart) >= 3, names  # five lodgers, at least three families
        for h in [h for h in HOUSES if h.role == "home"][:200]:
            assert len({first[f"{h.n}.{i}"].split(" ", 1)[1] for i in range(4)}) == 1, h.id


def test_names_say_women_and_men_and_the_card_agrees(lived: dict[str, Any]) -> None:
    sexes = Counter()
    for w in list(skerry_folk.everybody(lived))[:3000]:
        if w.role == "visitor":
            continue
        c = skerry_folk.card(lived, w)
        sexes[c["sex"]] += 1
        if w.role != "citizen":
            first = skerry_folk.name(lived, w.key).split(" ")[0]
            assert skerry_folk.sex_of(first, c["folk"]) == c["sex"]
    assert 0.35 <= sexes["m"] / sum(sexes.values()) <= 0.65


def test_children_are_never_the_first_of_a_house_and_have_no_trade(lived: dict[str, Any]) -> None:
    for w in skerry_folk.everybody(lived):
        if w.role in ("visitor", "citizen"):
            continue
        c = skerry_folk.card(lived, w)
        lo, hi = skerry_folk.LIVES[c["folk"]][skerry_folk.AGES.index(c["life"])]
        assert lo <= c["age"] <= hi, (w.key, c)
        if c["life"] == "child":
            assert w.role in ("child", "kin", "house", "hand", "lodger", "keeper") or w.i, w
            assert w.role not in ("worker", "noble") and (w.role == "kin" or w.i >= 1), w
            if w.role in ("child", "kin"):
                assert c["work"] == "Too young for a trade" and c["trade"] == "child", (w.key, c)


# ── old cities keep their names ──────────────────────────────────────


def _old_names(seed: int) -> tuple[dict[str, str], list[str]]:
    """``skerry_folk._names`` as it was on 27 December 2026 (b37ec9566), before the peoples."""
    first_l, family_l = skerry_folk.FIRST, skerry_folk.FAMILY
    taken = {p["name"] for p in skerry.PEOPLE}
    first: dict[str, str] = {}
    for h in HOUSES:
        for again in range(100):
            called: list[str] = []
            for i in range(12):
                more = (again,) if again else ()
                if h.role == "noble" and h.name.startswith("House "):
                    family = h.name.removeprefix("House ")
                else:
                    apart = i if h.role == "bed" else 0
                    family = family_l[trade._pick(seed, "family", h.n, 0, apart, *more) % len(family_l)]
                f = (trade._pick(seed, "first", h.n, 0, *more) + i * 7) % len(first_l)
                called += next(
                    ([n] for step in range(len(first_l))
                     if (n := f"{first_l[(f + step) % len(first_l)]} {family}") not in taken and n not in called),
                    [],
                )  # fmt: skip
            if len(called) == 12:
                break
        taken.update(called)
        first.update((f"{h.n}.{i}", name) for i, name in enumerate(called))
    left = [n for f in first_l for family in family_l if (n := f"{f} {family}") not in taken]
    random.Random(seed).shuffle(left)  # noqa: S311
    return first, left


def test_a_city_saved_before_the_peoples_keeps_every_name() -> None:
    s = skerry_days.live(skerry.fresh(11), 24 * 6)
    del s["trade"]["names"]  # as a city saved before 27 December 2026 is
    s = skerry_days.begin(s)
    assert skerry_folk.version(s) == 1
    first, left = _old_names(11)
    for h in HOUSES:
        for key in trade.folk(s["trade"], h.n):
            want = first[key] if key in first else left[int(key.removeprefix("new."))]
            assert skerry_folk.name(s, key) == want, key
    for n in range(0, 400, 7):
        assert skerry_folk.name(s, f"new.{n}") == left[n]
    # and the kin it never had are named so that no newcomer to come will be called the same
    kin = {skerry_folk.name(s, w.key) for w in skerry_folk.everybody(s) if w.role == "kin"}
    assert not kin & set(left[:2000]) and not kin & set(first.values())
    # what an agent is told names everybody's people all the same
    assert "High Elf" in skerry_folk.in_words(s, "court") or "Human" in skerry_folk.in_words(s, "court")


def test_a_new_city_names_its_people_anew() -> None:
    s = skerry_days.begin(skerry.fresh(11))
    assert skerry_folk.version(s) == skerry_folk.NAMES_NOW == 2


# ── the kin: two on every floor ──────────────────────────────────────


def test_each_floor_has_its_kin_and_an_added_room_two_more(lived: dict[str, Any]) -> None:
    for where in PLACES:
        each = 4 if where in skerry.PLACE else 2
        kin = [w for w in skerry_folk.kins(lived, where) if not skerry_folk.is_goer(w.key)]
        goers = [w for w in skerry_folk.kins(lived, where) if skerry_folk.is_goer(w.key)]
        assert len(kin) == skerry_folk.floors(where) * each, where
        assert Counter(w.floor for w in kin) == dict.fromkeys(range(skerry_folk.floors(where)), each)
        # and one who works across the city for every two floors
        assert [w.floor for w in goers] == list(range(0, skerry_folk.floors(where), 2)), where
    s = copy.deepcopy(lived)
    s.setdefault("made", {}).setdefault("houses", {})["the-left-glove"] = {"rooms": [{}, {}], "floors": {}}
    floors = skerry_folk.floors("the-left-glove")
    assert len(skerry_folk.kins(s, "the-left-glove")) == (floors + 2) * 2 + (floors + 1) // 2


@pytest.mark.parametrize("hour", [8, 20, 3])
def test_two_are_in_on_every_floor_at_eight_twenty_and_three(lived: dict[str, Any], hour: int) -> None:
    """PEOPLE.md 6: at least two on every floor at 8, 20 and 3, unless a rule says the building is shut."""
    empty = []
    night = (lived["hour"] // 24 * 24 + hour + 2) // 24
    shut = 0
    for where in PLACES:
        if hour == 3 and skerry_folk.shut_at_night(lived, where, night):
            house = trade.HOUSE.get(where)
            assert not house or house.role not in ("home", "noble", "bed", "guard", "aid"), where
            shut += 1
            continue
        got = skerry_folk.inside(lived, where, hour)
        on = Counter(p["floor"] for p in got["people"] if p.get("floor") is not None and p["here"])
        empty += [(where, f) for f in range(skerry_folk.floors(where)) if on[f] < 2]
    assert not empty, empty[:10]
    # and in a city that has just begun (the rooms' check, seed 5)
    young = skerry_days.begin(skerry.fresh(5))
    for where in PLACES:
        got = skerry_folk.inside(young, where, hour)
        if not got["shut"]:
            on = Counter(p["floor"] for p in got["people"] if p.get("floor") is not None and p["here"])
            empty += [(5, where, f) for f in range(skerry_folk.floors(where)) if on[f] < 2]
    assert not empty, empty[:10]
    assert shut < len(PLACES) * 0.75  # homes, lodgings, great houses, the watch never shut


@pytest.mark.parametrize("hour", [3, 23])
def test_nobody_sleeps_where_there_is_no_bed(lived: dict[str, Any], hour: int) -> None:
    """And never more on a floor than it has beds (elves, humans) or nests (fairies): rooms, 28 December."""
    for where in PLACES:
        room = skerry_folk.places_to_sleep(lived, where)
        lying = Counter(
            (p["floor"], p["folk"] == "fairy")
            for p in skerry_folk.inside(lived, where, hour)["people"]
            if p["asleep"] and p.get("floor") is not None
        )
        for (floor, fairy), n in lying.items():
            assert n <= room[floor][fairy], (where, floor, fairy, n, room[floor])
    """Audit A12: kin on a dining floor were "asleep" with no bed to lie in."""
    for where in PLACES:
        assert len(skerry_folk.FLOOR_KINDS[where]) == skerry_folk.floors(where), where
        for p in skerry_folk.inside(lived, where, hour)["people"]:
            if p["asleep"] and p.get("floor") is not None:
                assert skerry_folk.has_bed(lived, where, p["floor"]), (where, p["floor"], p["name"])
            if p.get("kin") and p["here"] and not p["asleep"] and hour == 3:
                assert p["doing"] and p["why"], p
    awake = [p for p in skerry_folk.inside(lived, "ninefold", 3)["people"] if p.get("kin")]
    assert awake and not any(p["asleep"] for p in awake)
    assert any(p["asleep"] for p in skerry_folk.inside(lived, "steps", 3)["people"] if p.get("kin"))


def test_who_keeps_a_floor_without_a_bed_takes_turns_and_everybody_sleeps(lived: dict[str, Any]) -> None:
    """Audit A17: the kin kept up on bedless floors never slept."""
    slept: dict[str, bool] = {}
    for hour in range(24):
        s = at(lived, hour)
        for w in skerry_folk.everybody(s):
            if w.role == "kin":
                slept[w.key] = slept.get(w.key, False) or skerry_folk.slot(s, w).asleep
    assert sum(not x for x in slept.values()) / len(slept) < 0.07
    # and not the same ones each night
    turns = kept = 0
    for house in [h.id for h in HOUSES if h.role == "home"][:150]:
        watch = [{k for k, (_, w) in skerry_folk._nights(lived, house, n).items() if w} for n in (30, 31, 32)]
        if any(watch):
            kept += 1
            turns += watch[0] != watch[1] or watch[1] != watch[2]
    assert kept and turns >= kept / 2, (turns, kept)  # most don't put the same ones up every night


def test_shops_and_tea_rooms_have_customers_by_day_and_none_at_night(lived: dict[str, Any]) -> None:
    """Review 8: a big room with four people in it looks empty. Those at home go to buy and sit near by."""
    def customers(where: str, hour: int) -> list[dict[str, Any]]:
        return [p for p in skerry_folk.inside(lived, where, hour)["people"] if p["tie"] == "visits" and p.get("kin")]

    day = sum(len(customers(h.id, 11)) for h in HOUSES if h.role in dict(skerry_folk.SHOPS))
    assert day >= 200
    assert len(customers("kitchen", 11)) >= 10 and customers("baths", 11)
    for p in customers("kitchen", 11):
        assert p["here"] and p["floor"] == skerry_folk.main_floor("kitchen") and p["doing"].endswith("At Hearth Kitchen.")
    assert not any(customers(h.id, 22) for h in HOUSES[:200] if h.role in dict(skerry_folk.SHOPS))
    assert max(skerry_folk.inside(lived, w, 11)["ties"] for w in PLACES) <= 80  # the page draws 90 at most


def test_an_empty_house_has_kin_who_get_it_ready(lived: dict[str, Any]) -> None:
    s = copy.deepcopy(lived)
    h = next(h for h in HOUSES if h.role == "home")
    s["trade"]["rows"][h.n]["p"] = 0
    kin = [p for p in skerry_folk.inside(s, h.id)["people"] if p.get("kin")]
    assert len(kin) >= 2 and all(p["what"].endswith(tuple(skerry_folk.DATA["kin"]["bare"])) for p in kin)


# ── a day for everybody ──────────────────────────────────────────────


@pytest.mark.parametrize("hour", [0, 3, 7, 9, 12, 13, 17, 19, 21])
def test_nobody_is_in_two_places_and_whoever_sleeps_is_at_home(lived: dict[str, Any], hour: int) -> None:
    seen: dict[str, str] = {}
    for where in PLACES:
        for p in skerry_folk.inside(lived, where, hour)["people"]:
            if p["here"]:
                assert seen.setdefault(p["id"], where) == where, p
            if p["asleep"]:
                assert p["here"], p
    for w in skerry_folk.everybody(at(lived, hour)):
        sl = skerry_folk.slot(at(lived, hour), w)
        assert not (sl.asleep and sl.walk), w
        if sl.asleep and w.role != "citizen":
            # at home, or at the lodgings near a house that has no bed in it at all
            assert sl.at == w.home or not skerry_folk._bed_floors(lived, w.home) and trade.HOUSE[sl.at].role == "bed", (w, sl)


def test_the_street_is_full_by_day_busy_morning_and_evening_and_thin_at_night(lived: dict[str, Any]) -> None:
    noon, night = skerry_hours.day(lived, 12), skerry_hours.day(lived, 3)
    assert len(noon["out"]) >= 600 and noon["count"]["walking"]["fairy"] >= 150, noon["count"]
    assert 60 <= len(night["out"]) <= len(noon["out"]) / 2
    # morning and evening are not night (audit A8, review 8: 450 at 8, 350 at 20, 60 at 3)
    assert len(skerry_hours.day(lived, 8)["out"]) >= 450
    # review 13: evening is when people meet
    for hour, most in ((19, 700), (20, 500), (22, 300)):
        assert len(skerry_hours.day(lived, hour)["out"]) >= most, hour
    for row in noon["out"] + night["out"]:
        key, a, b, kind, f = row
        assert a in PLACES and b in PLACES and a != b, row
        assert kind in skerry_folk.KINDS and f in FOLK
        assert noon["who"].get(key) or night["who"].get(key)


def test_what_is_said_of_an_errand_is_true_both_ways() -> None:
    for code, k in skerry_folk.KINDS.items():
        assert "{b}" in k["go"], code
        if k["both"]:
            assert k["back"] and ("{a}" in k["back"] or "{b}" in k["back"]), code
            assert bool(k["out"]) == bool(k["home"]), code  # what goes out comes back, as itself or changed
        else:
            assert not k["back"], code
    for folk, rows in skerry_folk.TRADES.items():
        for code, noun, _, kind, to, a, b in rows:
            assert noun and noun == noun.lower(), (folk, code)
            assert kind in skerry_folk.KINDS and 0 <= a <= b < 24, (folk, code)
            assert to in skerry.PLACE or to in trade.ROLES, (folk, code)


def test_what_the_books_say_happens_is_somebody_in_the_street(lived: dict[str, Any]) -> None:
    t, day = lived["trade"], lived["hour"] // 24
    for hour in (10, 14):
        rows = skerry_hours.day(lived, hour)["out"]
        froms = {(r[1], r[3].split(".")[0]) for r in rows}
        # every household's hour out, as `skerry_trade.hour` has it
        going = [h for h in HOUSES if t["rows"][h.n]["p"] and skerry_folk._outing_hour(7, h.n, day) == hour]
        assert going
        for h in going:
            if len(trade.folk(t, h.n)) == 1 and skerry_folk._errand(at(lived, hour), h, hour)[0]:
                continue  # alone, and carrying for the trade this very hour
            assert any(r[0] in trade.folk(t, h.n) and r[3] in ("aid",) or r[3].startswith("shop.")
                       and r[0] in trade.folk(t, h.n) for r in rows), h.id  # fmt: skip
        # what goes down the goods lift
        for n in skerry_folk._lifted(at(lived, hour), hour):
            assert (HOUSES[n].id, "lift") in froms, HOUSES[n].id
        # what the makers bring to the stores, twice a day
        for h in HOUSES:
            works = h.role in ("grow", "mill", "make", "catch") and t["rows"][h.n]["on"] and t["rows"][h.n]["p"]
            if works and hour in skerry_folk._make_hours(h):
                assert (h.id, "deliver") in froms, h.id


def test_errands_are_spread_over_trades_and_fairies_pull_no_carts(lived: dict[str, Any]) -> None:
    """Audit A18: two thirds of everybody out by day pulled handcarts, fairies too."""
    for hour in (10, 11, 12, 13, 14, 15, 16, 20):  # review 10: no errand for more than one in ten out
        rows = skerry_hours.day(lived, hour)["out"]
        kinds = Counter(r[3] for r in rows)
        assert kinds.most_common(1)[0][1] / len(rows) <= 0.1, (hour, kinds.most_common(3))
        assert sum(1 for r in rows if r[4] == "fairy" and r[3] == "cart") == 0
        hauling = sum(1 for r in rows if r[4] == "fairy" and r[3] in skerry_folk.HEAVY)
        assert hauling <= len(rows) / 50, hauling  # only where a house of fairies has nobody bigger


@pytest.mark.parametrize("hour", [12, 13, 20])
def test_the_squares_draw_the_crowd(lived: dict[str, Any], hour: int) -> None:
    """PEOPLE.md 6, audit A19, review 12: at noon and at 20 at least 40 whose errand ends at each square."""
    ends = Counter(r[2] for r in skerry_hours.day(lived, hour)["out"])
    for square in skerry_folk.SQUARES:
        assert ends[square] >= 40, (square, ends[square])


def _groups(lived: dict[str, Any], hour: int, kinds: tuple[str, ...], roles: tuple[str, ...]) -> list[int]:
    sizes = []
    for h in HOUSES:
        if h.role not in roles:
            continue
        floors = [i for i, k in enumerate(skerry_folk.FLOOR_KINDS[h.id]) if k in kinds]
        if not floors:
            continue
        people = skerry_folk.inside(lived, h.id, hour)["people"]
        sizes += [sum(1 for p in people if p["here"] and p.get("floor") == i) for i in floors]
    return sizes


@pytest.mark.parametrize(
    ("hour", "kinds", "roles", "share"),
    [
        (21, ("sitting",), ("home",), 0.6),
        (16, ("sitting",), ("home",), 0.4),
        (19, ("kitchen",), ("home",), 0.6),
        (11, ("class", "library", "gallery", "study"), ("learn",), 0.4),
    ],
)
def test_rooms_made_for_company_have_four_to_eight(
    lived: dict[str, Any], hour: int, kinds: tuple[str, ...], roles: tuple[str, ...], share: float
) -> None:
    """Review 11 and 12: a class, a sitting room, a kitchen, four to eight at a time who do one thing."""
    sizes = _groups(lived, hour, kinds, roles)
    assert sum(1 for n in sizes if 4 <= n <= 8) >= share * len(sizes), sorted(sizes)


def test_the_taverns_have_company_in_the_evening(lived: dict[str, Any]) -> None:
    taverns = sorted({t for h in HOUSES for t in skerry_folk._taverns(h.id)})
    sizes = []
    for x in taverns:
        floor = skerry_folk.main_floor(x)
        sizes.append(sum(1 for p in skerry_folk.inside(lived, x, 19)["people"] if p["here"] and p.get("floor") == floor))
    assert sorted(sizes)[len(sizes) // 2] >= 4, sizes


def test_workers_go_to_work_and_come_home(lived: dict[str, Any]) -> None:
    t = lived["trade"]
    morning = {r[0]: r for h in (7, 8) for r in skerry_hours.day(lived, h)["out"] if r[3] == "work"}
    evening = {r[0]: r for r in skerry_hours.day(lived, 19)["out"] if r[3] == "home"}
    homes = [h for h in HOUSES if h.role == "home" and t["rows"][h.n]["p"]]
    for h in homes:
        key = trade.folk(t, h.n)[0]
        job = t["rows"][h.n]["job"]
        place = HOUSES[job].id if job >= 0 else "gardens"
        if skerry_folk._outing_hour(7, h.n, lived["hour"] // 24) in (7, 8, 19):
            continue
        assert morning[key][1:3] == [h.id, place] and evening[key][1:3] == [place, h.id], h.id


def test_the_same_city_has_the_same_day(lived: dict[str, Any]) -> None:
    assert skerry_hours.day(lived, 12) == skerry_hours.day(copy.deepcopy(lived), 12)


def test_a_wrong_hour_or_building_is_refused(lived: dict[str, Any]) -> None:
    for hour in (-1, 24, True, "3"):
        with pytest.raises(TownError):
            skerry_hours.day(lived, hour)  # type: ignore[arg-type]
    with pytest.raises(TownError):
        skerry_hours.day(lived, 12, "no-such-house")
    assert skerry_hours.day(lived, 12, "kitchen")["hour"] == 12


# ── what one is told ─────────────────────────────────────────────────


@pytest.mark.parametrize("hour", [8, 11, 12, 13, 14, 20])
def test_indoors_everybody_does_something_and_not_all_the_same(lived: dict[str, Any], hour: int) -> None:
    """Audit A14: at 13 nearly everybody "had lunch", at 8 and 20 half "rested"."""
    doing: Counter[str] = Counter()
    for where in PLACES:
        for p in skerry_folk.inside(lived, where, hour)["people"]:
            if p["here"] and p["id"] != skerry.VISITOR:
                doing[p["doing"]] += 1
                assert p["doing"] not in ("Rests at home.", "At home.", "Has a rest."), p
    n = sum(doing.values())
    assert doing.most_common(1)[0][1] / n < 0.35, doing.most_common(3)
    assert doing["Has lunch."] / n <= 0.25 and len(doing) > 60  # review 9: at most a quarter at once


def test_what_a_kin_is_said_to_be_is_their_trade(lived: dict[str, Any]) -> None:
    """Audit A15: the trade said "night watch" and the line "Counts the stock"."""
    for where in PLACES:
        for p in skerry_folk.inside(lived, where, 12)["people"]:
            if not p.get("kin") or p["life"] in ("child", "old") or p["tie"] == "visits":
                continue
            role = skerry_folk._kin_role(where)
            house = trade.HOUSE.get(where)
            if house and not lived["trade"]["rows"][house.n]["p"] and role == "shop":
                continue  # a shut shop: they get it ready for a new keeper
            if skerry_folk.is_goer(p["id"]):
                assert p["trade"] in p["what"] or p["what"].startswith(p["work"]), p
            elif role in ("home", "bed"):
                assert p["what"].startswith(p["work"]), p
            elif role == "shop":
                assert p["work"].startswith("Helps at ") and p["trade"] == skerry_folk._noun(trade.HOUSE[where], False), p
            else:
                assert p["trade"] == f"{where} hand", p


def test_a_trade_is_a_plain_word_and_a_standing_a_number(lived: dict[str, Any]) -> None:
    seen = Counter()
    for w in skerry_folk.everybody(lived):
        c = skerry_folk.card(lived, w)
        assert c["trade"] == c["trade"].lower() and c["trade"] and c["work"], (w, c)
        assert 0 <= c["standing"] <= 1 and c["standing"] == skerry_folk.STANDING[c["rank"]]
        seen[c["trade"]] += 1
    assert len(seen) > 120  # not "worker" for everybody
    assert {"baker", "lamplighter", "post fairy", "glassblower", "head of a great house"} <= set(seen)


def test_everybody_in_a_building_is_somebody(lived: dict[str, Any]) -> None:
    for where in ("kitchen", "castle", "the-left-glove", next(h.id for h in HOUSES if h.role == "home")):
        for p in skerry_folk.inside(lived, where, 12)["people"]:
            if p["id"] == skerry.VISITOR:
                continue
            assert p["folk"] in FOLK and p["trade"] and p["doing"] and p["why"], p
            assert p["life"] in skerry_folk.AGES and p["build"] in skerry_folk.BUILDS, p


def test_an_agent_is_told_the_people_of_whoever_is_there(lived: dict[str, Any]) -> None:
    words = skerry_folk.in_words(lived, "castle")
    assert "High Elf" in words and re.search(r"\d+ years old", words) and "Now: " in words
    assert re.search(r"And \d+ more \(", words)
    s = skerry.arrive(skerry_days.live(lived, 13), "agent-1", "Wren")  # lunch at the long table
    s, _ = skerry.go(s, "agent-1", "kitchen")
    assert re.search(r"\(\w+, (High Elf|Human|Fairy)\)", skerry.look(s, "agent-1"))
