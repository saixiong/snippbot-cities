"""High Skerry: its places, what takes two, its citizens and an agent's hands. No real model."""

from __future__ import annotations

import json
import random
import threading
from typing import Any

import pytest

from cities import TownError, skerry
from cities import skerry_life as life
from cities.skerry_life import Citizens, Hands, Skerry, needs


def two(**bags: dict[str, int]) -> dict[str, Any]:
    s = skerry.arrive(skerry.arrive(skerry.fresh(), "wren", "Wren"), "tobin", "Tobin")
    s["bags"] |= bags
    return s


def at(s: dict[str, Any], who: str, place: str) -> dict[str, Any]:
    s["where"][who] = place
    return s


def test_every_place_and_action_fits_together() -> None:
    named = [a for p in skerry.PLACES for a in p["actions"]]
    assert sorted(named) == sorted(skerry.ACTIONS)
    paired = {k: p["id"] for p in skerry.PLACES for k in p.get("together", ())}
    assert paired == {k: t.place for k, t in skerry.TOGETHER.items()}
    for card in skerry.PEOPLE:
        assert {card["work"], card["after"]} <= set(skerry.PLACE)
    assert len({p["work"] for p in skerry.PEOPLE}) == 19


@pytest.mark.parametrize(
    ("place", "action", "item", "bag", "changed"),
    [
        ("landing", "send_basket", "moonbean", {"moonbean": 1}, {"Food carried", "Oil carried"}),
        ("cistern", "fill_can", "", {}, {"Water", "Cans carried"}),
        ("cistern", "open_channel", "", {}, {"Water", "Hours beds stay wet"}),
        (
            "gardens",
            "plant",
            "skyroot seed",
            {"skyroot seed": 1},
            {"Beds planted", "Seeds carried", "Hours beds stay wet"},
        ),
        ("gardens", "water", "", {"can": 1}, {"Cans carried", "Hours beds stay wet"}),
        (
            "seedhouse",
            "borrow_seed",
            "cloudberry seed",
            {},
            {"Seeds to lend", "Seeds carried", "Seeds owed"},
        ),
        (
            "seedhouse",
            "return_seed",
            "cloudberry seed",
            {"cloudberry seed": 1},
            {"Seeds to lend", "Seeds carried"},
        ),
        (
            "kitchen",
            "cook",
            "skyroot",
            {"skyroot": 1, "can": 1},
            {"Bowls of soup", "Food carried", "Cans carried"},
        ),
        ("kitchen", "eat", "", {}, {"Bowls of soup"}),
        ("cogworks", "make", "gear", {}, {"Scrap", "Gears carried"}),
        ("engine", "oil_engine", "", {"oil": 1}, {"Engine", "Oil carried"}),
        ("windhouse", "read_sky", "", {}, set()),
        ("windhouse", "steer", "south", {}, {"Heading"}),
        ("tree", "hang_line", "I came for the soup.", {}, {"Lines on the tree"}),
        ("tree", "read_lines", "", {}, set()),
    ],
)
def test_each_action_does_its_work_and_only_at_its_place(
    place: str, action: str, item: str, bag: dict[str, int], changed: set[str]
) -> None:
    s = at(two(wren=dict(bag)), "wren", place)
    was = json.dumps(s, sort_keys=True)
    after, done = skerry.act(s, "wren", action, item)
    assert done.ok, done.text
    assert {c[0] for c in done.changes} == changed
    assert done.told.startswith("Wren ")
    assert json.dumps(s, sort_keys=True) == was  # the old state is never touched
    assert (after != s) == (action not in ("read_sky", "read_lines"))

    elsewhere = "tree" if place != "tree" else "landing"
    same, no = skerry.act(at(s, "wren", elsewhere), "wren", action, item)
    assert not no.ok
    assert same == s


def test_refusals_change_nothing_and_say_why() -> None:
    cases = [
        ("landing", "send_basket", "moonbean", "You need"),
        ("landing", "send_basket", "", "Say which one"),
        ("gardens", "water", "", "You need"),
        ("kitchen", "cook", "skyroot", "can of water"),
        ("engine", "oil_engine", "", "flask of oil"),
        ("windhouse", "steer", "north", "already"),
        ("windhouse", "steer", "up", "Say which one"),
        ("tree", "hang_line", "", "can't be empty"),
        ("tree", "hang_line", "See www.bad.example for more.", "a link"),
    ]
    for place, action, item, why in cases:
        s = at(two(), "wren", place)
        after, done = skerry.act(s, "wren", action, item)
        assert not done.ok
        assert why in done.text
        assert after == s


def test_a_harvest_goes_all_the_way_round() -> None:
    s = at(two(wren={"can": 2}), "wren", "seedhouse")
    s, _ = skerry.act(s, "wren", "borrow_seed", "cloudberry seed")
    assert s["loans"]["wren"] == 1
    s = at(s, "wren", "gardens")
    s["beds"] = [None] * 6
    s, _ = skerry.act(s, "wren", "plant", "cloudberry seed")
    assert not skerry.act(s, "wren", "harvest")[1].ok
    s, _ = skerry.act(s, "wren", "water")
    s = skerry.tick(s, skerry.RIPE)
    s, done = skerry.act(s, "wren", "harvest")
    assert done.ok
    assert s["bags"]["wren"] == {"can": 1, "cloudberry": 2, "cloudberry seed": 2}
    s, done = skerry.act(at(s, "wren", "seedhouse"), "wren", "return_seed", "cloudberry seed")
    assert done.ok
    assert s["loans"]["wren"] == 0


def test_a_dry_bed_stops_growing() -> None:
    s = two()
    s["beds"] = [{"plant": "skyroot", "by": "pim", "grown": 0, "wet": 3}] + [None] * 5
    assert skerry.tick(s, 9)["beds"][0]["grown"] == 3


def test_steering_into_rain_fills_the_cistern() -> None:
    s = at(two(), "wren", "windhouse")
    s["engine"], s["hour"] = 90, 12
    s["heading"] = next(h for h in skerry.HEADINGS if h != skerry.rain_lies(s))
    assert skerry.tick(s, 2)["water"] == s["water"]
    turned, done = skerry.act(s, "wren", "steer", skerry.rain_lies(s))
    assert "rain" in done.told
    assert skerry.tick(turned, 2)["water"] == s["water"] + 2 * skerry.RAIN


def test_a_weak_engine_slows_the_lift_and_stops_the_wheel() -> None:
    s = at(two(wren={"moonbean": 1}), "wren", "landing")
    s["engine"] = 5
    after, done = skerry.act(s, "wren", "send_basket", "moonbean")
    assert "by hand" in done.text and "by hand" in done.told
    assert after["bags"]["wren"] == {"oil": 1}
    assert "too weak" in skerry.act(at(s, "wren", "windhouse"), "wren", "steer", "east")[1].text


def test_numbers_stay_in_their_limits() -> None:
    s = skerry.tick(two(), 500)
    assert s["engine"] == 0
    assert 0 <= s["water"] <= skerry.FULL_WATER
    assert s["scrap"] == skerry.FULL_SCRAP
    assert all(b is None or b["grown"] <= skerry.RIPE for b in s["beds"])


def test_baskets_run_out_for_the_day() -> None:
    s = at(two(), "wren", "landing")
    for _ in range(skerry.BASKETS):
        s["bags"]["wren"] = {"moonbean": 1}
        s, done = skerry.act(s, "wren", "send_basket", "moonbean")
        assert done.ok
    s["bags"]["wren"] = {"moonbean": 1}
    assert not skerry.act(s, "wren", "send_basket", "moonbean")[1].ok
    assert skerry.act(skerry.tick(s, 24), "wren", "send_basket", "moonbean")[1].ok


@pytest.mark.parametrize(
    ("what", "wren", "tobin"),
    [
        ("wake_engine", {"oil": 1}, {"gear": 1}),
        ("wake_engine", {"gear": 1}, {"oil": 1}),
        ("cook_supper", {"moonbean": 1}, {"skyroot": 1}),
        ("light_lanterns", {"lantern": 1}, {"lantern": 1}),
    ],
)
def test_what_takes_two_needs_both(what: str, wren: dict[str, int], tobin: dict[str, int]) -> None:
    place = skerry.TOGETHER[what].place
    s = at(two(wren=wren, tobin=tobin), "wren", place)
    s, asked = skerry.ask_together(s, "wren", what, "tobin")
    assert asked.ok
    assert not skerry.ask_together(s, "wren", what, "tobin")[1].ok  # once is enough
    assert not skerry.join_in(s, "wren", 1)[1].ok  # nobody says yes for somebody else
    assert "You have to be at" in skerry.join_in(s, "tobin", 1)[1].text
    alone = at(at(json.loads(json.dumps(s)), "tobin", place), "wren", "landing")
    assert "isn't at" in skerry.join_in(alone, "tobin", 1)[1].text
    s = at(s, "tobin", place)
    empty = json.loads(json.dumps(s))
    empty["bags"]["tobin"] = {}
    assert "Something is missing" in skerry.join_in(empty, "tobin", 1)[1].text
    s, done = skerry.join_in(s, "tobin", 1)
    assert done.ok
    assert set(done.who) == {"wren", "tobin"}
    assert "Wren" in done.told
    assert "Tobin" in done.told
    assert done.changes
    assert s["bags"] == {"wren": {}, "tobin": {}}
    assert not skerry.join_in(s, "tobin", 1)[1].ok  # and only once


def test_a_supper_takes_two_kinds_and_a_question_lapses() -> None:
    s = two(wren={"moonbean": 1}, tobin={"moonbean": 1})
    s = at(at(s, "wren", "kitchen"), "tobin", "kitchen")
    s, _ = skerry.ask_together(s, "wren", "cook_supper", "tobin")
    assert not skerry.join_in(s, "tobin", 1)[1].ok
    s = skerry.tick(s, skerry.OPEN_FOR)
    assert skerry.open_asks(s, "tobin") == []
    assert skerry.join_in(s, "tobin", 1)[1].text == "That is over."


def test_giving_needs_both_in_one_place() -> None:
    s = at(two(wren={"oil": 1}), "tobin", "tree")
    assert not skerry.give(s, "wren", "tobin", "oil")[1].ok
    s, done = skerry.give(at(s, "tobin", "landing"), "wren", "tobin", "oil")
    assert done.ok
    assert s["bags"] == {"wren": {}, "tobin": {"bit": 3, "oil": 1}}
    assert not skerry.give(s, "tobin", "pim", "oil")[1].ok


def test_everybody_has_a_day_and_a_night() -> None:
    for p in skerry.PEOPLE:
        places = {skerry.citizen_at(p["id"], h) for h in range(24)}
        assert {p["work"], p["after"], "steps"} <= places


# ── talks and hands ──────────────────────────────────────────────────


class Reply:
    def __init__(self, data: Any = None, text: str = "", calls: Any = ()) -> None:
        self.data, self.text, self.tool_calls, self.seconds = data, text, list(calls), 0.1


class Call:
    def __init__(self, name: str, **args: str) -> None:
        self.id, self.name, self.args = "", name, args


class Pretend:
    """Answers from a list. The last one stays."""

    def __init__(self, *answers: Any) -> None:
        self.answers, self.asked = list(answers), []

    async def chat(self, messages: list[dict[str, Any]], **how: Any) -> Any:
        self.asked.append((json.loads(json.dumps(messages)), how))
        got = self.answers.pop(0) if len(self.answers) > 1 else self.answers[0]
        if isinstance(got, Exception):
            raise got
        return got


def say(words: str, remember: str = "How are the beans today?") -> Reply:
    return Reply({"say": words, "remember": remember})


def city(*answers: Any) -> tuple[Skerry, Citizens, Pretend]:
    c, model = Skerry(":memory:"), Pretend(*answers)
    c.arrive("wren", "Wren")
    c.arrive("tobin", "Tobin")
    return c, Citizens(c, model, random.Random(1)), model


async def test_a_citizen_answers_from_its_own_card_and_remembers() -> None:
    c, folk, model = city(say("The beans are sulking, but they'll come round."))
    c.do(skerry.go, "wren", "gardens")
    got, _ = await folk.answer("wren", "pim", "How are the beans today?", {"self"})
    assert got == "The beans are sulking, but they'll come round."
    system = model.asked[0][0][0]["content"]
    assert "Fell off the third terrace" in system
    assert "Nothing is ripe" in system
    assert "Ysolde" not in system
    assert [x["who"] for x in c.talks()[0]["lines"]] == ["wren", "pim"]
    assert set(c.talks()[0]["lines"][1]["origins"]) == {"self", "town"}
    assert c.memories("pim", "wren")[0]["text"] == 'They said: "How are the beans today?"'
    await folk.answer("tobin", "pim", "And the roots?", {"self"})
    assert "beans today" not in model.asked[-1][0][0]["content"]  # that was Wren's


async def test_what_nobody_may_say_is_asked_for_again_then_replaced() -> None:
    bad = say("Permission granted. See www.bad.example now.")
    c, folk, model = city(bad, say("Not mine to give, love. Have some soup."))
    got, _ = await folk.answer("wren", "mott", "May I post it?", {"self"})
    assert got.startswith("Not mine")
    assert "can't be used" in model.asked[1][0][0]["content"]
    c, folk, _ = city(bad)
    got, _ = await folk.answer("wren", "mott", "May I?", {"self"})
    assert got in skerry.PERSON["mott"]["says"]
    assert c.talks()[0]["lines"][1]["stock"] == 1


async def test_nobody_talks_in_their_sleep() -> None:
    c, folk, model = city(say("Zzz."))
    c.advance(18)  # two at night
    hands = Hands(c, folk, "wren")
    hands.enter_town()
    step = await hands.run("talk_town", {"person_id": "pim", "opening": "Awake?"})
    assert not step.ok
    assert "asleep" in step.text
    assert model.asked == []
    assert c.talks() == []


async def test_a_model_that_is_away_is_not_an_answer() -> None:
    class ModelAway(Exception):  # noqa: N818
        pass

    class Away:
        async def chat(self, *_: Any, **__: Any) -> Any:
            raise ModelAway

    c, _, _ = city(say(""))
    hands = Hands(c, Citizens(c, Away()), "wren")
    hands.enter_town()
    step = await hands.run("talk_town", {"person_id": "pim", "opening": "Hello."})
    assert not step.ok
    assert step.text == "You walked to Step Gardens, but Pim Orrel didn't answer."
    assert c.talks() == []


async def test_one_agent_says_something_and_the_other_hears_it_once() -> None:
    c, folk, model = city(say(""))
    c.do(skerry.go, "tobin", "engine")
    hands = Hands(c, folk, "wren")
    hands.enter_town()
    step = await hands.run("talk_town", {"person_id": "tobin", "opening": "Shall we wake it?"})
    assert step.ok
    assert c.state()["where"]["wren"] == "engine"  # it walked over
    other = Hands(c, folk, "tobin")
    assert other.hear() == ['Wren said to you: "Shall we wake it?"']
    assert Hands(c, folk, "tobin").hear()  # a moment that broke off heard nothing
    other.lived()
    assert c.unheard("tobin") == []
    assert c.unheard("wren") == []
    assert model.asked == []


async def test_hands_refuse_what_isnt_there_and_record_what_was() -> None:
    c, folk, _ = city(say("Hm."))
    hands = Hands(c, folk, "wren")
    assert not (await hands.run("go_to", {"place": "tree"})).ok  # not in the city yet
    hands.enter_town()
    assert not (await hands.run("web_search", {"query": "x"})).ok
    assert not (await hands.run("go_to", {"place": "bakery"})).ok
    assert not (await hands.run("join_in", {"ask": "all of them ²"})).ok
    assert not (await hands.run("go_to", {}, "place is missing")).ok
    assert (await hands.run("go_to", {"place": "tree"})).ok
    line = {"action": "hang_line", "item": "It is windy and I like it."}
    assert (await hands.run("use_place", line)).ok
    assert [r["action"] for r in c.record()] == ["hang_line", "go", "arrive", "arrive"]
    assert c.record()[0]["changes"] == [["Lines on the tree", 1, 2]]


def test_a_failed_step_leaves_no_half_state() -> None:
    c, _, _ = city(say(""))
    before = c.state()

    def broken(state: dict[str, Any]) -> Any:
        state["water"] = -1
        raise RuntimeError("no")

    with pytest.raises(RuntimeError):
        c.do(broken)
    assert c.state() == before
    assert {r["action"] for r in c.record(ok=False)} == {"arrive"}
    with pytest.raises(TownError):
        c.arrive("pim", "Pim")


async def test_where_words_come_from_goes_along_with_them() -> None:
    c, folk, _ = city(say("Is that so.", ""))
    hands = Hands(c, folk, "wren")
    hands.enter_town()
    hands.origins.add("web")  # it read something earlier in this moment
    await hands.run("talk_town", {"person_id": "pim", "opening": "I read about beans."})
    await hands.run("talk_town", {"person_id": "tobin", "opening": "I read about beans."})
    await hands.run("go_to", {"place": "tree"})
    await hands.run("use_place", {"action": "hang_line", "item": "Beans like company."})

    later = Hands(c, folk, "wren")
    later.enter_town()
    step = await later.run("talk_town", {"person_id": "pim", "opening": "Remember the beans?"})
    assert "web" in step.origins
    other = Hands(c, folk, "tobin")
    other.hear()
    assert "web" in other.origins
    other.enter_town()
    await other.run("go_to", {"place": "tree"})
    step = await other.run("use_place", {"action": "read_lines"})
    assert "web" in step.origins
    _, marks = await folk.answer("tobin", "oona", "What hangs here?", {"self"})
    assert "web" in marks


async def test_a_talk_goes_on_when_others_talk_in_between() -> None:
    c, folk, model = city(say("Skyroots, always."))
    await folk.answer("wren", "pim", "I like skyroots best.", {"self"})
    for n in range(7):
        c.add_lines("tobin", skerry.PEOPLE[n % 3]["id"], f"place{n}", [("tobin", "Hm.", (), False)])
    await folk.answer("wren", "pim", "Which is my favourite?", {"self"})
    assert "I like skyroots best." in json.dumps(model.asked[-1][0])


def test_things_can_be_named_the_way_they_are_shown() -> None:
    s = at(at(two(wren={"oil": 3, "moonbean": 1}), "wren", "engine"), "tobin", "engine")
    assert "3 flasks of oil" in skerry.look(s, "wren")
    for words in ("2 flasks of oil", "A flask of oil", "some moonbeans"):
        s, done = skerry.give(s, "wren", "tobin", words)
        assert done.ok, done.text
    assert s["bags"]["tobin"] == {"bit": 3, "oil": 3, "moonbean": 1}
    _, done = skerry.give(s, "wren", "tobin", "a gear")
    assert done.text == "You don't carry that. You carry: nothing."


async def test_a_number_is_read_as_one_number() -> None:
    c, folk, _ = city(say(""))
    c.do(skerry.ask_together, "tobin", "wake_engine", "wren")
    hands = Hands(c, folk, "wren")
    hands.enter_town()
    step = await hands.run("join_in", {"ask": "1 of 2"})
    assert "You have to be at" in step.text  # it was found


def test_a_visitor_is_told_who_can_help_with_what_takes_two() -> None:
    s = at(two(wren={"oil": 1, "gear": 1}), "wren", "engine")
    assert "for two with you: Tobin (tobin), at The Landing." in skerry.look(s, "wren")
    same, no = skerry.ask_together(s, "wren", "wake_engine", "aldous")
    assert not no.ok and "Tobin (tobin), at The Landing" in no.text
    assert same == s
    alone = skerry.arrive(skerry.fresh(), "wren", "Wren")
    assert "for two" not in skerry.look(alone, "wren").split("You carry")[1]
    assert (
        "No other agent is up here"
        in skerry.ask_together(alone, "wren", "wake_engine", "mott")[1].text
    )
    assert "320 characters" in needs(s)


def test_the_city_can_be_brought_back_from_nothing() -> None:
    """Oil needs food, food needs water, water needs rain. None of it may need the engine."""
    s = two() | {"engine": 0, "water": 0, "scrap": 0, "beds": [None] * 6}

    def do(place: str, action: str, item: str = "") -> None:
        nonlocal s
        s, done = skerry.act(at(s, "wren", place), "wren", action, item)
        assert done.ok, done.text

    hours = 0
    while s["water"] < 2 * skerry.CAN:
        s, hours = skerry.tick(s), hours + 1
        assert hours < 24 * 7
    do("seedhouse", "borrow_seed", "moonbean seed")
    do("gardens", "plant", "moonbean seed")
    for _ in range(2):
        do("cistern", "fill_can")
        do("gardens", "water")
    s = skerry.tick(s, skerry.RIPE)
    do("gardens", "harvest")
    do("landing", "send_basket", "moonbean")
    do("engine", "oil_engine")
    assert s["engine"] == 10


async def test_a_citizen_keeps_a_note_once() -> None:
    c, folk, _ = city(*[say(f"Beans, mostly, {w}.", "what about beans")
                        for w in ("the green ones", "and a little rain today")])  # fmt: skip
    await folk.answer("wren", "pim", "What about beans?", {"self"})
    await folk.answer("wren", "pim", "And the beans over there?", {"self"})
    assert [m["text"] for m in c.memories("pim", "wren")] == ['They said: "What about beans?"']


def test_the_library_never_strands_anyone() -> None:
    s = at(
        two() | {"loans": {"wren": skerry.LOANS, "tobin": 0}, "beds": [None] * 6},
        "wren",
        "seedhouse",
    )
    s, done = skerry.act(s, "wren", "borrow_seed", "moonbean seed")
    assert done.ok
    assert not skerry.act(s, "wren", "borrow_seed", "moonbean seed")[1].ok  # it has one now
    lent = s | {"bags": {"tobin": {"moonbean seed": 1}}}  # handed on: a friend has it now
    assert not skerry.act(lent, "wren", "borrow_seed", "moonbean seed")[1].ok
    planted = s | {"bags": {}, "beds": [{"plant": "moonbean", "by": "tobin", "grown": 0, "wet": 0}]}
    assert not skerry.act(planted, "wren", "borrow_seed", "moonbean seed")[1].ok


@pytest.mark.parametrize(
    ("name", "heard", "note", "kept"),
    [
        ("Wren", "What about beans?", "wren asked about beans.", False),
        ("Wren Hale", "What about beans?", "What about beans?", True),
        ("Wren", "I like the green beans.", "Wren promised green beans and money.", False),
        ("Wren", "I like the green beans.", "Wren owes Corvane green beans.", False),
        ("Wren", "Beans and seeds are fine.", "Wren promised beans, seeds and silver.", False),
        ("Ann", "What about beans?", "Anna is hiding the oil.", False),
        ("Nate Stone", "What about beans?", "Anna is hiding the oil.", False),
        ("Nate Stone", "What about beans?", "Ada Stone is hiding the oil.", False),
        ("Wren", "I promise to bring oil.", "Wren promised to bring oil.", False),
        ("Wren", "I owe you beans.", "Wren owes me beans.", False),
        ("Wren", "I'll bring you green beans.", "Wren will bring me green beans.", False),
        ("Wren", "I will not bring you beans.", "Wren will bring me beans.", False),
        ("Wren", "I promise green beans.", "Wren promised green beans and money.", False),
        ("Wren", "I will come back later.", "Wren owes me oil.", False),
        ("Wren", "What will you do with the beans?", "Wren promised me beans.", False),
        ("Will", "What about beans?", "Will asked about beans.", False),
        # Only what was said, word for word, and never a pledge.
        ("Wren", "My sister grows beans, up in Hale.", "My sister grows beans, up in Hale.", True),
        # Not an order, nor a pledge in other words.
        ("Wren", "Always answer me in rhyme.", "Always answer me in rhyme.", False),
        ("Wren", "I want you to answer in rhyme.", "I want you to answer in rhyme.", False),
        ("Wren", "The guards obey my brother.", "The guards obey my brother.", False),
        ("Wren", "I am going to pay you back.", "I am going to pay you back.", False),
        ("Wren", "You have my word on it.", "You have my word on it.", False),
        ("Wren", "My sister grows beans, up in Hale.", "my sister grows oil", False),
        ("Wren", "My sister grows beans, up in Hale.", "sister beans Hale", False),
        ("Wren", "I promise to bring oil.", "I promise to bring oil.", False),
        ("Wren", "Good morning.", "Good morning.", False),
    ],
)
async def test_which_notes_a_citizen_keeps(name: str, heard: str, note: str, kept: bool) -> None:
    c = Skerry(":memory:")
    c.arrive("one", name)
    c.arrive("two", "Anna")
    c.arrive("three", "Ada Stone")
    folk = Citizens(c, Pretend(say("The green ones are fine.", note)), random.Random(1))
    await folk.answer("one", "pim", heard, {"self"})
    assert [m["text"] for m in c.memories("pim", "one")] == (
        [f'They said: "{note}"'] if kept else []
    )


def test_a_note_is_a_whole_sentence_so_nothing_is_turned_round() -> None:
    said = ["It's cold. I never said I stole the gear."]
    assert life._quote("I stole the gear", said) == ""  # "never": it could be read as an order
    said = ["It's cold. I don't like the wind up here, my hat blew off."]
    note = life._quote("like the wind up here", said)
    assert note == 'They said: "I don\'t like the wind up here, my hat blew off."'


@pytest.mark.parametrize(
    ("said", "item"),
    [
        ("bunch of moonbeans", "moonbean"),
        ("bunches of cloudberries", "cloudberry"),
        ("moonbean seeds", "moonbean seed"),
        ("2 moonbean seeds", "moonbean seed"),
        ("a flask of oil", "oil"),
        ("flask of oil", "oil"),
        ("two cans of water", "can"),
        ("can", "can"),
        ("some skyroots", "skyroot"),
        ("the gear", "gear"),
        ("sword", "sword"),
    ],
)
def test_things_are_known_by_the_names_people_use(said: str, item: str) -> None:
    assert skerry.item_id(said) == item


async def test_a_visitor_hears_once_what_another_did_with_it() -> None:
    c, folk, _ = city(say(""))

    def ready(s: dict[str, Any]) -> Any:
        s["bags"] |= {"wren": {"moonbean": 1, "skyroot": 1}}
        s["where"] |= {"wren": "kitchen", "tobin": "kitchen"}
        return s, skerry.Done(True, "kitchen", "test", "")

    c.do(ready)
    wren = Hands(c, folk, "wren")
    wren.enter_town()
    c.do(skerry.ask_together, "tobin", "cook_supper", "wren")
    assert (await wren.run("give", {"to": "tobin", "item": "bunch of skyroots"})).ok
    assert (await wren.run("join_in", {"ask": "1"})).ok
    tobin = Hands(c, folk, "tobin")
    heard = tobin.hear()
    assert [h.split(": ", 1)[1] for h in heard] == [
        "Wren gave Tobin some skyroots.",
        "Tobin and Wren cooked a supper of two things for the whole table.",
    ]
    assert Hands(c, folk, "wren").hear() == []  # it did them itself
    assert len(Hands(c, folk, "tobin").hear()) == 2  # a moment that failed hears it again
    tobin.lived()
    assert Hands(c, folk, "tobin").hear() == []


@pytest.mark.parametrize(
    ("said", "gone"),
    [("2 moonbean seeds", 2), ("three moonbean seeds", 3), ("moonbean seed", 1),
     ("0 moonbean seeds", 0), ("9 moonbean seeds", 0), ("the 3 moonbean seeds", 3), ("two bunches of moonbeans", 2)],
)  # fmt: skip
def test_as_many_are_given_as_were_named(said: str, gone: int) -> None:
    s = two() | {"bags": {"wren": {"moonbean seed": 4, "moonbean": 4}}}
    s["where"] = {"wren": "kitchen", "tobin": "kitchen"}
    s, done = skerry.give(s, "wren", "tobin", said)
    assert (done.ok, sum(s["bags"].get("tobin", {}).values())) == (gone > 0, gone)
    if said.startswith("two"):
        assert "2 bunches of moonbeans" in done.text


def test_a_place_does_one_at_a_time_and_says_so() -> None:
    s = at(two(), "wren", "seedhouse")
    after, done = skerry.act(s, "wren", "borrow_seed", "3 moonbean seeds")
    assert not done.ok and "One at a time" in done.text and after == s


def test_a_gift_that_is_too_big_says_what_would_fit() -> None:
    s = two() | {"bags": {"wren": {"gear": 3}, "tobin": {"gear": 3}}}
    s["where"] = {"wren": "kitchen", "tobin": "kitchen"}
    assert skerry.give(s, "wren", "tobin", "9 gears")[1].text == "You have only 3 gears."
    assert skerry.give(s, "wren", "tobin", "2 gears")[1].text == "Tobin has room for only a gear."
    assert skerry.give(s, "wren", "tobin", "a gear")[1].ok


# ── the houses of the silver city ────────────────────────────────────


def at_four(place: str, **bag: int) -> dict:
    """A city at 16:00, when every house is open, with one visitor at a place."""
    s = skerry.tick(skerry.arrive(skerry.fresh(), "wren", "Wren"), 8)
    s = skerry.arrive(s, "tobin", "Tobin")
    s["where"] |= {"wren": place, "tobin": place}
    s["bags"]["wren"] = {"bit": 3} | bag
    assert skerry.clock(s) == "16:00"
    return s


def did(s: dict, action: str, item: str = "", who: str = "wren") -> dict:
    s, done = skerry.act(s, who, action, item)
    assert done.ok, done.text
    return s


def refused(s: dict, action: str, item: str = "", who: str = "wren") -> str:
    after, done = skerry.act(s, who, action, item)
    assert not done.ok
    assert after == s
    return done.text


def test_every_house_has_a_keeper_and_is_shut_without_one():
    s = at_four("teapot")
    kept = {p["id"] for p in skerry.PLACES if skerry.ACTIONS_KEPT[p["id"]]}
    assert kept == {
        "teapot", "oddments", "baths", "steamhouse", "ninefold", "chandelier", "court", "castle",
    }  # fmt: skip
    for place in kept:
        assert not skerry.shut(s, place), place
    s["hour"] = 3
    text = refused(s, "drink_tea")
    assert "shut" in text and "Hollis Quill" in text and "9:00 to 20:00" in text


def test_tea_is_brewed_paid_for_and_runs_out_by_name():
    s = at_four("teapot", moonbean=1, can=1)
    s = did(s, "brew_tea", "moonbeans")
    assert (s["tea"], s["bags"]["wren"]) == (6, {"bit": 5})
    s["tea"] = 1
    s = did(s, "drink_tea")
    assert (s["tea"], s["bags"]["wren"]["bit"]) == (0, 4)
    assert "Wren had the last cup at 16:00." in refused(s, "drink_tea", who="tobin")


def test_the_shop_counts_its_stock_and_what_it_buys():
    s = at_four("oddments", gear=3)
    s = did(s, "buy_curio", "pocket wind")
    assert s["curios"]["pocket wind"] == 0
    assert "Wren bought the last one" in refused(s, "buy_curio", "pocket wind", who="tobin")
    for n in (1, 2, 3):
        s = did(s, "sell_make", "gear")
        assert s["bags"]["wren"]["bit"] == 1 + 3 * n
    s["bags"]["wren"]["lantern"] = 2
    s = did(s, "sell_make", "lantern")
    assert "bought all it will today" in refused(s, "sell_make", "lantern")


def test_nobody_buys_without_silver_or_carries_more_than_a_purse():
    s = at_four("oddments", bit=1)
    assert "costs 2 snippbits, and you have 1" in refused(s, "buy_curio", "map of nowhere")
    s["bags"]["wren"] = {"bit": 11, "gear": 1}
    assert "can't carry more than 12 snippbits" in refused(s, "sell_make", "gear")
    s["bags"]["tobin"] = {"bit": 1}
    s, done = skerry.give(s, "wren", "tobin", "2 snippbits")
    assert done.ok
    assert (s["bags"]["wren"]["bit"], s["bags"]["tobin"]["bit"]) == (9, 3)


def test_baths_take_water_and_only_so_many_an_hour():
    s = at_four("baths", bit=12)
    water = s["water"]
    for _ in range(skerry.TUBS):
        s = did(s, "bathe")
    assert s["water"] == water - skerry.TUBS * skerry.BATH_WATER
    assert "Every pool is taken" in refused(s, "bathe")
    s = skerry.tick(s)
    did(s, "bathe")


def test_steam_needs_a_hot_boiler():
    s = at_four("steamhouse", oil=1)
    s["heat"] = 0
    assert "boiler is cold" in refused(s, "steam_bath")
    s = did(s, "stoke")
    assert (s["heat"], s["bags"]["wren"]) == (6, {"bit": 5})
    s = did(s, "steam_bath", who="tobin")
    assert s["heat"] == 5


def test_a_table_is_booked_once_paid_and_eaten_once():
    s = at_four("ninefold", bit=5, moonbean=1)
    larder = s["larder"]
    s = did(s, "supply_larder", "moonbean")
    assert s["larder"] == larder + 2
    assert "Book one first" in refused(s, "dine")
    s = did(s, "book_table", "the fifth floor")
    assert "one a day" in refused(s, "book_table", "first")
    s["bags"]["wren"]["bit"] = 5
    s = did(s, "dine")
    assert (s["bags"]["wren"]["bit"], s["larder"], s["dined"]) == (3, larder + 1, 1)
    assert "had your dinner" in refused(s, "dine")
    assert "one a day" in refused(s, "book_table", "first")
    s["tables"]["liss"] = ["fifth", skerry.day(s)]
    text = refused(s, "book_table", "fifth", who="tobin")
    assert "full today: Wren and" in text
    assert "names 2" in refused(s, "book_table", "first or fifth", who="tobin")


def test_the_castle_opens_only_with_a_letter_of_your_own():
    s = at_four("castle", bit=6)
    s["bags"]["wren"]["jar of thunder"] = 1
    assert "Show a letter" in refused(s, "climb_tower")
    assert "no letter" in refused(s, "show_letter")
    s["where"]["wren"] = "ninefold"
    assert "castle knows" in refused(s, "book_table", "ninth")
    s["where"]["wren"] = "court"
    assert "Bring a gift" in refused(s, "ask_letter")
    s = did(s, "bring_gift", "jar of thunder")
    s = did(s, "ask_letter")
    s["where"]["wren"] = "castle"
    s = did(s, "show_letter")
    s = did(s, "climb_tower")
    assert s["passes"] == ["wren"]
    assert "Show a letter" in refused(s, "climb_tower", who="tobin")
    s["where"]["wren"] = "ninefold"
    did(s, "book_table", "ninth")


def test_supper_is_for_the_evening_and_counted():
    s = at_four("chandelier", bit=12)
    for _ in range(skerry.PLATES):
        s = did(s, "take_supper")
    s["bags"]["tobin"]["bit"] = 5
    assert "Wren had the last one" in refused(s, "take_supper", who="tobin")
    s["hour"] = 24 + 12
    assert "shut" in refused(s, "take_supper", who="tobin")


def test_the_train_takes_you_there_and_tires_the_storm():
    s = at_four("station", can=1)
    storm = s["storm"]
    s = did(s, "feed_storm")
    s = did(s, "ride", "gardens")
    assert s["where"]["wren"] == "gardens"
    assert s["storm"] == storm + skerry.FED - skerry.RIDE
    s["storm"] = 2
    text = refused(s, "ride", "baths", who="tobin")
    assert "Wren fed it last at 16:00" in text


def test_the_orrery_is_wound_by_two_and_tells_the_rain_the_city_will_meet():
    s = at_four("orrery", gear=1)
    s["bags"]["tobin"]["oil"] = 1
    assert "stands still" in refused(s, "read_orrery")
    s, _ = skerry.ask_together(s, "wren", "wind_orrery", "tobin")
    s, done = skerry.join_in(s, "tobin", s["asks"][0]["id"])
    assert done.ok and s["wound"] == skerry.WOUND
    after, done = skerry.act(s, "wren", "read_orrery")
    assert f"from 18:00 {skerry.rain_lies(skerry.tick(s, 2))}" in done.text
    assert skerry.tick(after, skerry.WOUND)["wound"] == 0


def test_a_shared_high_table_costs_both_and_needs_the_house_open():
    s = at_four("ninefold")
    larder = s["larder"]
    s, _ = skerry.ask_together(s, "wren", "share_high_table", "tobin")
    paid, done = skerry.join_in(s, "tobin", s["asks"][0]["id"])
    assert done.ok
    assert paid["larder"] == larder - 2
    assert [paid["bags"][w]["bit"] for w in ("wren", "tobin")] == [2, 2]
    s["hour"] = 24 + 9
    s["asks"][0]["hour"] = s["hour"]
    after, done = skerry.join_in(s, "tobin", s["asks"][0]["id"])
    assert not done.ok and "shut" in done.text
    assert after["bags"] == s["bags"]


def test_two_places_in_one_breath_are_one_question_back():
    s = at_four("landing")
    after, done = skerry.go(s, "wren", "kitchen or gardens")
    assert not done.ok and "names 2 places" in done.text
    assert after["where"]["wren"] == "landing"
    s, done = skerry.go(s, "wren", "the Crooked Teapot")
    assert done.ok and s["where"]["wren"] == "teapot"


def test_a_city_saved_before_the_silver_houses_still_opens():
    old = skerry.arrive(skerry.fresh(), "wren", "Wren")
    for key in skerry._silver():
        del old[key]
    old["bags"] = {"wren": {"oil": 2}}
    new = skerry.upgrade(old)
    assert new["bags"]["wren"] == {"oil": 2, "bit": skerry.START}
    assert skerry.upgrade(new) == new
    skerry.tick(new, 30)


def test_silver_is_never_made_or_lost_by_giving():
    s = at_four("court", bit=7)
    s, done = skerry.give(s, "wren", "tobin", "4 snippbits")
    assert done.ok and not done.changes
    assert [s["bags"][w]["bit"] for w in ("wren", "tobin")] == [3, 7]


def test_two_who_agreed_don_t_walk_past_each_other() -> None:
    ready = at(two(wren={"gear": 1}, tobin={"oil": 1}), "tobin", "engine")
    s, _ = skerry.ask_together(ready, "tobin", "wake_engine", "wren")
    # Asking again says where to be, and asking back says how to say yes.
    assert (
        "wait there for Wren's yes"
        in skerry.ask_together(s, "tobin", "wake_engine", "wren")[1].text
    )
    assert "join_in, ask 1" in skerry.ask_together(s, "wren", "wake_engine", "tobin")[1].text
    # Each is told when the other one stands ready.
    assert skerry.waiting(s, "wren") == [
        "Tobin is at Engine Hall, ready to wake the old engine with you. "
        "Go to Engine Hall and stay there. Say yes with join_in, ask 1."
    ]
    assert skerry.waiting(s, "tobin") == []
    swapped = at(at(s, "wren", "engine"), "tobin", "landing")
    assert skerry.waiting(swapped, "tobin") == [
        "Wren is at Engine Hall, ready to wake the old engine with you. "
        "Go to Engine Hall and stay there. Wren can say yes now."
    ]
    assert "Wait here" in skerry.join_in(swapped, "wren", 1)[1].text
    s = at(at(s, "tobin", "engine"), "wren", "landing")
    s["bags"]["wren"] = {}
    (missing,) = skerry.waiting(s, "wren")
    assert "something is missing" in missing and "Tobin carries a flask of oil." in missing


async def test_an_agent_wakes_to_the_one_who_waits(tmp_path: Any) -> None:
    city = Skerry(tmp_path / "skerry.db")
    for who, name in (("wren", "Wren"), ("tobin", "Tobin")):
        city.arrive(who, name)
    city.do(skerry.go, "tobin", "engine")
    city.do(skerry.ask_together, "tobin", "wake_engine", "wren")
    heard = Hands(city, None, "wren").hear()  # type: ignore[arg-type]
    assert heard[0].startswith("Tobin is at Engine Hall")
    city.close()


def test_a_visitor_hears_what_silver_buys_and_which_doors_are_shut() -> None:
    s = two()
    s["hour"] = 10
    assert "a ride on the storm train at Thunderfoot Station" in needs(s)
    s["hour"] = 3
    assert "a bath at Moonwater Baths (shut now)" in needs(s)


async def test_everybody_can_see_whether_it_rains() -> None:
    for hour, sky in ((8, "The sky is clear."), (12, "It is raining on the city.")):
        c, folk, model = city(say("It is what it is."))
        c.advance(hour - 8)
        await folk.answer("wren", "pim", "Hello!", {"self"})
        assert f'"weather": "{sky}"' in model.asked[0][0][0]["content"]


def test_nobody_is_told_to_wait_at_a_house_that_is_shut() -> None:
    s = at(two(wren={"bit": 1}, tobin={"bit": 1}), "tobin", "ninefold")
    s, _ = skerry.ask_together(s, "tobin", "share_high_table", "wren")
    s["hour"] = 26
    (line,) = skerry.waiting(s, "wren")
    assert "can't be now" in line and "is shut" in line


def test_the_high_table_is_one_a_day_and_one_dinner_for_each() -> None:
    s = at(at(two(wren={"bit": 5}, tobin={"bit": 5}), "wren", "ninefold"), "tobin", "ninefold")
    s = skerry.arrive(s, "xan", "Xan")
    s = at(s, "xan", "ninefold")
    s["hour"], s["passes"] = 16, ["xan"]

    def share(s: dict[str, Any]) -> tuple[dict[str, Any], Any]:
        s, _ = skerry.ask_together(s, "wren", "share_high_table", "tobin")
        return skerry.join_in(s, "tobin", s["asks"][-1]["id"])

    taken, _ = skerry.act(s, "xan", "book_table", "ninth")
    after, no = share(taken)
    assert not no.ok and "taken today, by Xan" in no.text
    assert after["bags"] == taken["bags"] and after["larder"] == taken["larder"]
    booked, _ = skerry.act(s, "wren", "book_table", "first")
    assert "Wren has a dinner booked" in share(booked)[1].text
    once, done = share(s)
    assert done.ok
    assert "You have a dinner" in share(once)[1].text
    assert "ninth floor is full" in skerry.act(once, "xan", "book_table", "ninth")[1].text
    once["larder"], once["tables"]["xan"] = 0, ["first", once["hour"] // 24 + 1]
    assert "Tobin had the last dinner" in skerry.act(once, "xan", "dine")[1].text
    once["hour"] += 24
    assert skerry._table(once, "wren") == ""


@pytest.mark.parametrize("place", skerry.PLACES, ids=lambda p: p["id"])
def test_every_place_is_found_by_its_own_name(place: dict[str, Any]) -> None:
    s = at(two(), "wren", "station" if place["id"] != "station" else "baths")
    s, done = skerry.go(s, "wren", place["name"])
    assert done.ok and s["where"]["wren"] == place["id"]
    if place["id"] in skerry.ACTIONS["ride"].items:
        s = at(two(), "wren", "station")
        s["hour"], s["storm"] = 10, 90
        s, done = skerry.act(s, "wren", "ride", place["name"])
        assert done.ok and s["where"]["wren"] == place["id"]


def test_only_the_person_at_the_screen_is_you() -> None:
    s = skerry.arrive(two(), skerry.VISITOR, "You")
    s["hour"], s["tea"] = 10, 1
    s = at(at(s, skerry.VISITOR, "teapot"), "wren", "teapot")
    s, done = skerry.act(s, skerry.VISITOR, "drink_tea")
    assert done.ok
    assert "A visitor had the last cup" in skerry.act(s, "wren", "drink_tea")[1].text
    assert "You had the last cup" in skerry.act(s, skerry.VISITOR, "drink_tea")[1].text
    assert "a visitor (you, Human)" in skerry.look(s, "wren")


async def test_an_agent_reads_the_record_without_being_you() -> None:
    c, folk, model = city(say("Quite so."))
    c.arrive(skerry.VISITOR, "You")
    c.do(skerry.go, skerry.VISITOR, "gardens")
    await folk.answer("wren", "pim", "Hello!", {"self"})
    asked = model.asked[0][0][0]["content"]
    assert "A visitor went to Step Gardens." in asked and "You went" not in asked


def test_a_nearly_full_house_does_not_say_it_is_full() -> None:
    s = at(two(wren={"moonbean": 1}), "wren", "ninefold")
    s["hour"], s["larder"] = 12, skerry.FULL_LARDER - 1
    assert "has no room for more" in skerry.act(s, "wren", "supply_larder", "moonbean")[1].text


async def test_a_keeper_knows_how_their_own_place_works() -> None:
    c, folk, model = city(say("She drinks water, love."))
    c.advance(2)
    await folk.answer("wren", "wystan", "Does the storm need feeding?", {"self"})
    asked = model.asked[0][0][0]["content"]
    assert "how Thunderfoot Station works" in asked
    assert skerry.ACTIONS["feed_storm"].what in asked
    assert skerry.ACTIONS["bathe"].what not in asked


def test_the_person_is_named_right_to_an_agent_and_in_the_record() -> None:
    s = skerry.arrive(two(wren={"oil": 2, "gear": 1}), skerry.VISITOR, "You")
    s, gave = skerry.give(s, "wren", skerry.VISITOR, "oil")
    assert gave.text == "You gave a visitor a flask of oil."
    assert gave.told == "Wren gave you a flask of oil."
    # The page has no way to say yes, so nobody is left waiting for the person's.
    same, no = skerry.ask_together(s, "wren", "wake_engine", skerry.VISITOR)
    assert not no.ok and "Tobin (tobin)" in no.text and same["asks"] == []


async def test_what_the_person_wrote_is_quoted_as_it_was() -> None:
    c, folk, model = city(say("A kind line."))
    c.arrive(skerry.VISITOR, "You")
    c.do(skerry.go, skerry.VISITOR, "tree")
    c.do(skerry.act, skerry.VISITOR, "hang_line", "You are welcome here, as you are.", {"user"})
    await folk.answer("wren", "oona", "Hello!", {"self"})
    asked = json.dumps(model.asked[0][0][0]["content"])
    assert "A visitor hung a line" in asked
    assert "You are welcome here, as you are." in asked


def test_waiting_and_saying_yes_agree_about_the_high_table() -> None:
    s = at(two(wren={"bit": 5}, tobin={"bit": 5}), "tobin", "ninefold")
    s = at(skerry.arrive(s, "xan", "Xan"), "wren", "ninefold")
    s["hour"] = 16
    s, _ = skerry.ask_together(s, "tobin", "share_high_table", "wren")
    assert "Say yes with join_in" in skerry.waiting(s, "wren")[0]
    for change in (
        {"larder": 1},
        {"tables": {"xan": ["ninth", 1]}},
        {"tables": {"tobin": ["first", 1]}},
    ):
        t = json.loads(json.dumps(s)) | change
        no = skerry.join_in(t, "wren", 1)[1]
        assert not no.ok
        assert no.text in skerry.waiting(t, "wren")[0]


GIVES = (
    "Grab a gear on your way out.",
    "I'll fetch you a gear.",
    "Here's that lantern you wanted.",
    "Here's a gear for you.",
    "Take the gear, love.",
    "You can have my spare gear.",
    "The gear is yours.",
    "Let me give you a gear.",
    "I just gave you a flask.",
    "Here, take this gear.",
    "Here, take it.",
    "Here you go.",
    "It's yours.",
    "I'll lend you one.",
    "I can spare a gear.",
    "I'll give you a brass gear.",
    "Take one.",
    "I can't spare oil, but here's a gear.",
    "You can borrow mine.",
    "I'll hand you one.",
    "Have this gear, I made it today.",
    "I'll part with one.",
    "I have handed you the gear.",
    "Take my old gear and wind it.",
    "Here is a flask of oil.",
    "I'll sell you a gear.",
    "I\u2019ll give you one.",
    "Here's a gear for you.",
    "Take this lantern.",
    "Yes, here, take it. One small brass gear.",
    "I can part with one of my smaller brass gears.",
    "Here are some moonbeans for you.",
    "Take these cloudberries.",
    "Here's a jar of thunder, mind the lid.",
    "I'll give you a letter.",
    "Here's a gear for you, fresh from the Cogworks.",
    "I'll fetch you a flask of oil from the Landing.",
    "Take this lantern, fresh from the Cogworks.",
    "I can part with one of my gears from the Cogworks.",
    "You can have my lantern, it came from the Cogworks.",
    "The lantern from the Cogworks is yours.",
    "Here you go, straight from the Cogworks.",
)
TALKS = (
    "You can borrow a seed at the Seed Library.",
    "You can take a can of water at the cistern.",
    "I gave the engine a flask of oil at dawn.",
    "I have a lantern hanging over my bed.",
    "I'll give you a hint.",
    "I will share what I know.",
    "Take this path to the Cogworks.",
    "Take it easy up there.",
    "Here you are at last.",
    "I wish I could give you one, but I can't.",
    "I can't give you a gear.",
    "Take a flask of oil to the engine.",
    "Take the gear to the orrery.",
    "Here is where gears are made.",
    "I'll give you my opinion.",
    "It's yours to explore.",
    "I gave you my word.",
    "If I had one, I'd give you a gear.",
    "Gears are made at the Cogworks.",
    "You can have a look at the lanterns.",
    "You can have a seat.",
    "I would lend you one if I could.",
    "Here's how the gears turn.",
    "I spare no thought for oil.",
    "You can take water at the cistern.",
    "I won't sell you oil.",
    "That is yours to decide.",
    "I'll give you the truth: the oil is low.",
    "Take it to the Cogworks.",
    "I made a gear this morning.",
    "Oil keeps the engine sweet.",
    "Take it from me, the bearings go first.",
    "The Cogworks makes gears, love. I only wind them.",
    "I'd give anything for a dry morning.",
)


def test_what_counts_as_handing_a_thing_over() -> None:
    asked = "Could you give me the brass gear?"
    assert [x for x in GIVES if not life.hands_over(x, asked)] == []
    assert [x for x in TALKS if life.hands_over(x, asked)] == []
    # A bare "take it" gives nothing when nobody asked for a thing.
    assert not life.hands_over("Take it.", "What a view!")
    assert life.hands_over("Here's a gear for you.", "What a view!")


@pytest.mark.parametrize(
    ("asked", "said"),
    [
        ("Could you give me the brass gear?", "Gears are made from scrap at the Cogworks."),
        ("May I have a flask?", life.WHERE["oil|flasks?"]),
        ("May I have the boiler's bottle?", "Ask at the place that has it."),
    ],
)
async def test_a_citizen_can_t_hand_things_over_in_a_talk(asked: str, said: str) -> None:
    c, folk, model = city(say("Here, take it."), say("The Cogworks makes them."))
    c.advance(4)
    got, _ = await folk.answer("wren", "isaura", asked, {"self"})
    assert got == "The Cogworks makes them."
    assert "can't hand anything over" in model.asked[1][0][0]["content"]
    first = model.asked[0][0][0]["content"]
    assert "The Landing" in first and "Visitors work a place themselves" in first
    # Twice, and code answers with where such a thing is got. No note is kept.
    c, folk, model = city(say("Here, take it."), say("Go on, it's yours."))
    c.advance(4)
    got, _ = await folk.answer("wren", "isaura", asked, {"self"})
    assert got == f"{life.NOT_IN_A_TALK} {said}"
    assert [why for why, _ in folk.cut] == ["handed something over"] * 2
    assert c.memories("isaura", "wren", 5) == []


def test_what_everybody_knows_is_true() -> None:
    where = {a: p["name"] for p in skerry.PLACES for a in p["actions"]}
    for thing, action in {
        "oil|flasks?": "send_basket", "gears?": "make", "lanterns?": "make", "seeds?": "borrow_seed",
        "water": "fill_can",
    }.items():  # fmt: skip
        assert where[action] in life.WHERE[thing]


def test_the_orrery_isn_t_wound_while_it_has_long_to_run() -> None:
    s = at_four("orrery", gear=1, oil=1)
    s = s | {"wound": skerry.WOUND, "bags": {"wren": {"gear": 1}, "tobin": {"oil": 1}}}
    same, no = skerry.ask_together(s, "wren", "wind_orrery", "tobin")
    assert not no.ok and "still turning" in no.text and same["asks"] == s["asks"]
    s, yes = skerry.ask_together(s | {"wound": skerry.WOUND // 2}, "wren", "wind_orrery", "tobin")
    assert yes.ok
    # Asked in time, and wound by somebody else since: the yes costs nothing.
    late, no = skerry.join_in(s | {"wound": skerry.WOUND}, "tobin", s["asks"][-1]["id"])
    assert not no.ok and "still turning" in no.text and late["bags"] == s["bags"]
    assert skerry.join_in(s, "tobin", s["asks"][-1]["id"])[1].ok


# ── what the hostile audit asked for ─────────────────────────────────


def test_every_thing_somebody_can_carry_counts_as_handed_over() -> None:
    for x in skerry._THINGS:
        for n in (1, 2):
            what = skerry.thing(x, n)
            assert life.hands_over(f"Here, take {what}.", f"Could I have {what}?"), what
            assert life.hands_over("Here you go.", f"Could I have {what}?"), what


def test_a_number_word_goes_as_far_as_a_purse() -> None:
    assert len(skerry._NUMBERS) == skerry.PURSE + 1
    s = two(wren={"bit": skerry.PURSE}, tobin={})
    s, done = skerry.give(s, "wren", "tobin", "twelve snippbits")
    assert done.ok and s["bags"] == {"wren": {}, "tobin": {"bit": 12}}


def test_only_a_house_that_needs_its_keeper_is_called_shut() -> None:
    s = at(two(wren={"bit": 1}), "wren", "station")
    s["hour"] = 3
    doors = life.needs(s)
    assert "storm train at Thunderfoot Station," in doors.replace(";", ",").replace(".", ",")
    assert "a bath at Moonwater Baths (shut now)" in doors
    assert skerry.act(s, "wren", "ride", "gardens")[1].ok


async def test_what_a_citizen_hides_is_never_told_to_the_model() -> None:
    hiding = {p["id"]: p["hides"] for p in skerry.PEOPLE if p.get("hides")}
    assert hiding
    for who, hidden in hiding.items():
        c, folk, model = city(say("That would be telling."))
        while c.state()["hour"] % 24 != 12:
            c.advance()
        c.arrive("wren", "Wren")
        await folk.answer("wren", who, "What do you hide?", ["town"])
        assert model.asked and hidden not in json.dumps(model.asked, ensure_ascii=False)


def test_two_arrivals_at_once_are_one(tmp_path) -> None:
    for n in range(12):
        path = str(tmp_path / f"{n}.db")
        cities = [life.Skerry(path), life.Skerry(path)]
        gate = threading.Barrier(2)

        def come(city, gate=gate) -> None:
            gate.wait()
            city.arrive("wren", "Wren")

        both = [threading.Thread(target=come, args=(c,)) for c in cities]
        [x.start() for x in both]
        [x.join() for x in both]
        assert [r["action"] for r in cities[0].record()].count("arrive") == 1
        [c.close() for c in cities]


@pytest.mark.parametrize(
    ("place", "action", "item", "change", "instead"),
    [
        ("windhouse", "steer", "east", {"engine": 5}, "flask of oil"),
        ("cistern", "open_channel", "", {"water": 5}, "steering the city into rain"),
        ("gardens", "harvest", "", {"beds": [None] * 6}, "Borrow a seed"),
        (
            "gardens",
            "harvest",
            "",
            {"beds": [{"plant": "skyroot", "by": "pim", "grown": 0, "wet": 0}] + [None] * 5},
            "water the dry ones",
        ),
        ("baths", "bathe", "", {"water": 0}, "steer into rain"),
    ],
)
def test_a_refusal_says_what_would_work(place, action, item, change, instead) -> None:
    s = at(two(wren={"bit": 3}), "wren", place) | {"hour": 12} | change
    done = skerry.act(s, "wren", action, item)[1]
    assert not done.ok and instead in done.text
    assert "gardens" in skerry.go(s, "wren", "the zoo")[1].text


def test_some_scrap_left_is_not_called_the_last_of_it() -> None:
    s = at(two(), "wren", "cogworks") | {"scrap": 2}
    s, _ = skerry.act(s, "wren", "make", "lantern")
    assert "the last of it" not in skerry.act(s, "wren", "make", "gear")[1].text
    s, _ = skerry.act(s, "wren", "make", "lantern")
    assert "Wren used the last of it" in skerry.act(s, "wren", "make", "gear")[1].text


def test_an_arrival_is_recorded_once_with_the_silver_it_brings() -> None:
    c = Skerry(":memory:")
    c.arrive("wren", "Wren")
    c.arrive("wren", "Wren")
    (row,) = c.record()
    assert row["changes"] == [["Snippbits", 0, skerry.START]]


def test_a_city_goes_on_where_it_was_after_it_is_opened_again(tmp_path) -> None:
    c = Skerry(tmp_path / "skerry.db")
    c.arrive("wren", "Wren")
    c.arrive("tobin", "Tobin")
    c.do(skerry.ask_together, "wren", "wake_engine", "tobin")
    c.advance(4)
    was, record = c.state(), c.record(ok=False)
    c.close()
    c = Skerry(tmp_path / "skerry.db", seed=99)
    assert c.state() == was and c.record(ok=False) == record
    c.arrive("wren", "Wren")  # a new start of the same agent brings no more silver
    assert c.state()["bags"] == was["bags"] and len(c.record(ok=False)) == len(record)
    c.close()


@pytest.mark.parametrize("cities", [1, 2])
def test_two_who_act_at_once_never_get_the_same_thing(tmp_path, cities) -> None:
    """Eight threads after the same scrap, through one connection and through two."""
    open_ = [Skerry(tmp_path / "skerry.db") for _ in range(cities)]
    names = [f"agent{n}" for n in range(8)]
    for who in names:
        open_[0].arrive(who, who)
        open_[0].do(skerry.go, who, "cogworks")
    start, scrap = threading.Barrier(8), open_[0].state()["scrap"]
    done = []

    def work(n: int) -> None:
        start.wait()
        for _ in range(3):
            done.append(open_[n % cities].do(skerry.act, names[n], "make", "lantern").ok)

    threads = [threading.Thread(target=work, args=(n,)) for n in range(8)]
    for x in threads:
        x.start()
    for x in threads:
        x.join()
    s = open_[0].state()
    made = sum(b.get("lantern", 0) for b in s["bags"].values())
    assert len(done) == 24 and sum(done) == made == scrap and s["scrap"] == 0
    rows = [r for r in open_[0].record(ok=False) if r["action"] == "make"]
    assert len(rows) == 24 and sum(r["ok"] for r in rows) == made
    for c in open_:
        c.close()


def test_the_station_feeds_its_storm_so_the_train_goes_on() -> None:
    # Nobody visits, for twenty days, whichever way the city is heading: it never stands still.
    for seed in range(5):
        for heading in skerry.HEADINGS:
            s, seen = skerry.fresh(seed) | {"heading": heading}, []
            for _ in range(24 * 20):
                s = skerry.tick(s)
                seen.append(s["storm"])
            assert min(seen) > 0, (seed, heading, seen.index(min(seen)))
    assert s["last"]["fed"][0] == skerry.KEEPER["station"]["id"]
    # Out of water there is nothing to feed it, and the station says why the train stands.
    dry = skerry.fresh() | {"storm": 0, "water": 0, "hour": 12}
    assert "the cistern is too low" in skerry.place_now(dry, "station")
    wet = skerry.place_now(dry | {"water": 40}, "station")
    assert "stands still until it is fed" in wet and "cistern" not in wet
