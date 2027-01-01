"""Whether what somebody in High Skerry says about the city fits the city's record.

The model writes voices, and gets who did something, or when, wrong now and then. :func:`fault` reads
one line for what the record can settle: who did a deed, when it was, the weather, how a place stands,
and whether a building by that name exists. It gives back the reason, with what is true in it, so the
one who asked for the line can ask again. :func:`own` does the same for what an agent writes about
its own day. What the record says nothing about passes: this can't find an invented detail that
touches no rule. Standard library and this package only.
"""

from __future__ import annotations

import re
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass, field
from typing import Any

from . import skerry
from . import skerry_sky as sky
from . import skerry_trade as trade

BACK = 72  # hours of the record a citizen has in mind
REACH = 24 * 15  # and those a claim is held against

_PLANT = r"(?:(?:moon)?beans?|cloudberr(?:y|ies)|skyroots?|berries|roots|crop|bed|beds|harvest)"
_THING = r"(?:gear|cog|lantern|flask|oil|seed|can|scrap|(?:snipp)?bit|bunch|curio|(?:moon)?bean|berry|berries|root|skyroot|letter)(?:e?s)?"
# What was done, in the past: the verb, what it was done to, and the actions that are it.
_DEEDS: tuple[tuple[str, str, tuple[str, ...]], ...] = (
    ("oiled", r"(?:engine|old girl)", ("oil_engine",)),
    ("woke|woken", r"engine", ("wake_engine",)),
    ("wound", r"(?:orrery|rings|planets)", ("wind_orrery", "wind")),
    ("fed", r"(?:storm|jar|little one|thunderfoot)", ("feed_storm",)),
    ("harvested|picked|pulled|brought in|gathered", _PLANT, ("harvest",)),
    ("planted|sowed|sown", rf"(?:{_PLANT}|seeds?)", ("plant",)),
    ("watered", rf"(?:{_PLANT}|gardens?|terraces?)", ("water", "open_channel")),
    ("opened", r"channel", ("open_channel",)),
    ("cooked|made", r"soup", ("cook", "cook_supper")),
    ("cooked", r"supper", ("cook", "cook_supper")),
    ("brewed|made", r"tea", ("brew_tea",)),
    ("stoked", r"(?:boiler|fire|pipes)", ("stoke",)),
    ("steered", r"(?:city|us)", ("steer",)),
    ("turned", r"(?:the|our|whole) city", ("steer",)),
    ("hung", r"(?:line|sentence)", ("hang_line",)),
    ("lit|hung", r"lanterns?", ("light_lanterns",)),
    ("made|built|finished|crafted", r"(?:gear|cog)s?", ("make:gear",)),
    ("made|built|finished|crafted", r"lanterns?", ("make:lantern",)),
    ("sent", r"basket", ("send_basket",)),
    ("sold", r"gears?", ("sell_make:gear",)),
    ("sold", r"lanterns?", ("sell_make:lantern",)),
    ("climbed", r"(?:tower|castle|cloud)", ("climb_tower",)),
    ("rode", r"(?:thunderfoot|train)", ("ride",)),
    ("rode|took|flew|went up in", r"balloon", ("balloon_ride",)),
    ("raised|closed|called up", r"(?:force field|field|shield)", ("raise_field",)),
    ("lowered|dropped|took down", r"(?:force field|field|shield)", ("lower_field",)),
    ("charged", r"(?:stormglass|crystal)", ("charge_crystal",)),
    ("booked", r"table", ("book_table",)),
    ("borrowed", r"seeds?", ("borrow_seed",)),
    ("returned|brought back", r"seeds?", ("return_seed",)),
    ("filled|stocked|supplied", r"larder", ("supply_larder",)),
    ("gave|given|handed", _THING, (
        "give", "bring", "bring_gift", "supply_larder", "send_basket", "borrow_seed",
        "return_seed", "wind_orrery", "wind", "alms")),
)  # fmt: skip
# What only an agent is held to: its whole life up here is in the record, a citizen's meals aren't.
_OWN = (
    ("filled|drew", r"cans?", ("fill_can",)),
    ("ate|had|eaten", r"(?:bowl|soup)", ("eat", "eat_supper", "cook_supper")),
    ("drank|had", r"(?:cup|tea)", ("drink_tea",)),
    ("bought", r"(?:curio|pocket wind|bottle|map|jar)s?", ("buy_curio",)),
)
# Words that make it no claim: a wish, a rule, a doubt, a habit. They count only in the deed's own
# clause, or the bell in "When the bell rang Wren oiled the engine" would excuse any untruth.
_NOT = re.compile(
    r"\b(?:not|never|nobody|if|would|could|should|might|must|wish|want(?:s|ed)?|used to|when|"
    r"whenever|whoever|until|before|unless|can|will|let|please|once|always|often|usually|every|"
    r"whether|asked?|to have|to be|imagine|as if|suppose|maybe|perhaps|may)\b|n't\b",
    re.I,
)
_OFTEN = re.compile(
    r"\b(?:every|always|once|often|usually|years?|long ago|when (?:I|he|she|they|we) (?:was|were)|"
    r"in (?:my|those|the old) days?|as a (?:boy|girl|child)|back then)\b",
    re.I,
)
# Between a verb and what it was done to. With one of these it is something else: "turned to us".
_ELSE = re.compile(
    r"\b(?:to|about|at|for|from|with|and|but|that|which|who|over|into|by|on|near|off|like|than|"
    r"(?<!pot )(?<!cup )(?<!bowl )(?<!batch )(?<!lot )(?<!bunch )(?<!bunches )(?<!some )(?<!one )(?<!two )of)\b",
    re.I,
)
_THEN = r"(?! (?:turn|glow|work|shine|sing|hum|go|run|taste|smell|shop|maker|house|room)\b)"
_ME, _YOU = "me", "you"


@dataclass(frozen=True)
class Known:
    """What a line is held against. ``rows``: the record, newest first."""

    state: Mapping[str, Any]
    rows: Sequence[Mapping[str, Any]]
    speaker: str
    listener: str = ""
    given: str = ""  # what code told the speaker, where a name may come from
    names: Mapping[str, str] = field(default_factory=dict)  # first and whole names, to ids
    heard: str = ""  # what was said to them, which makes nothing real
    since: int = 0  # the rows hold everything from this hour on


def names_of(state: Mapping[str, Any]) -> dict[str, str]:
    out: dict[str, str] = {}
    people = {p["id"]: str(p["name"]).removeprefix("Lady ") for p in skerry.PEOPLE}
    for who, name in {**people, **state["names"]}.items():
        if who != skerry.VISITOR:
            out[name.lower()] = who
            out.setdefault(name.split()[0].lower(), who)
    return out


# ── time in words ────────────────────────────────────────────────────


_COUNT = ("no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten")


def part_of(hour: int) -> str:
    h = hour % 24
    return (
        "night"
        if h < 5 or h >= 22
        else "morning"
        if h < 12
        else "afternoon"
        if h < 17
        else "evening"
    )


def when(hour: int, now: int) -> str:
    """When something was, so that nobody has to work it out: "this afternoon at 16:00, two hours ago"."""
    ago, days = now - hour, now // 24 - hour // 24
    at = f"{hour % 24:02d}:00"
    if ago < 1:
        return f"just now, at {at}"
    if days == 0:
        far = "an hour ago" if ago == 1 else f"{_COUNT[ago] if ago <= 10 else ago} hours ago"
        day = "tonight" if part_of(hour) == "night" and hour % 24 >= 22 else f"this {part_of(hour)}"
        return f"{'early this morning' if hour % 24 < 5 else day} at {at}, {far}"
    return f"yesterday at {at}" if days == 1 else f"{_COUNT[days] if days <= 10 else days} days ago"


def _fits(phrase: str, hour: int, now: int) -> bool:
    """Whether words for a time can mean that hour."""
    p, ago, days, h = phrase.lower(), now - hour, now // 24 - hour // 24, hour % 24
    if "ago" in p:
        if "moment" in p or "minute" in p:
            return ago <= 1
        word = p.split()[0]
        n = _COUNT.index(word) if word in _COUNT else int(word) if word.isdecimal() else 1
        if "couple" in p:
            n = 2
        elif "few" in p:
            return 2 <= ago <= 7 if "hour" in p else 2 <= days <= 5
        return abs(ago - n) <= 1 if "hour" in p else days == n
    if "just" in p:
        return ago <= 2
    if "yesterday" in p or "day before" in p:
        if days != 1:
            return False
        return not any(x in p for x in ("morning", "afternoon", "evening")) or part_of(hour) in p
    if "last night" in p:
        return (days == 1 and h >= 17) or (days == 0 and h < 5)
    if "tonight" in p or "evening" in p:
        return days == 0 and h >= 17
    if "morning" in p or "dawn" in p or "sunrise" in p or "breakfast" in p:
        return days == 0 and h < 12 and (h >= 4 or "morning" in p)
    if "noon" in p and "after" not in p or "lunch" in p:
        return days == 0 and 11 <= h <= 14
    if "afternoon" in p:
        return days == 0 and 12 <= h < 18
    return days == 0  # today


_WHEN = re.compile(
    r"\b(?:yesterday(?: (?:morning|afternoon|evening))?|the day before|last night|tonight"
    r"|(?:earlier )?(?:this|at) (?:morning|afternoon|evening|dawn|noon|lunch|sunrise|breakfast)"
    r"|(?:an?|one|two|three|four|five|six|seven|eight|nine|ten|\d+|a few|a couple of) (?:hours?|days?|minutes?|moments?) ago"
    r"|just now|(?:has|have|'ve|'s) just|only just|earlier today|today)\b",
    re.I,
)
_NUMBER = "one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve"
_CLOCK = re.compile(
    rf"\b(?P<near>about|around|near|nearly|almost)? ?(?:at )?(?:about |around )?(?:(?P<h>[01]?\d|2[0-3]):[0-5]\d(?: ?(?P<half>[ap])\.?m\b)?"
    rf"|(?P<h2>1[0-2]|[1-9]|{_NUMBER}) ?(?:(?P<half2>[ap])\.?m\b|o'clock)|(?P<mid>midnight))",
    re.I,
)


def _at(m: re.Match[str], hour: int) -> bool:
    """Whether a time on the clock can be that hour."""
    word = (m["h"] or m["h2"] or "0").lower()
    n = _NUMBER.split("|").index(word) + 1 if word in _NUMBER.split("|") else int(word)
    if half := m["half"] or m["half2"]:
        n = n % 12 + 12 * (half.lower() == "p")
    round_ = 24 if m["h"] or half or m["mid"] else 12  # "six o'clock" may be either
    off = (hour - n) % round_
    return min(off, round_ - off) <= (
        1 if re.search(r"about|around|near|almost", m[0], re.I) else 0
    )


# ── one line ─────────────────────────────────────────────────────────


def _parts(text: str) -> list[str]:
    text = text.replace("\u2019", "'")
    return [
        p
        for p in re.split(
            r"(?<=[.!?;])\s+|, (?:and|but|so|while|then) (?=(?:I|you|he|she|they|we|[A-Z])\b)", text
        )
        if p
    ]


def _is(row: Mapping[str, Any], actions: Iterable[str]) -> bool:
    for one in actions:
        action, _, item = one.partition(":")
        if row["action"] == action and (not item or item in row["told"]):
            return True
    return False


@dataclass(frozen=True)
class _Claim:
    who: tuple[str, ...]  # ids, or "me" and "you". Empty: it isn't said who
    actions: tuple[str, ...]
    start: int
    end: int


def _who(before: str, after: str, names: Mapping[str, str]) -> tuple[tuple[str, ...], int]:
    """Who a deed is put down to, and where that begins: those named before the verb, or "by"
    somebody after it."""
    some = "|".join(re.escape(n) for n in sorted(names, key=len, reverse=True)) or r"(?!)"
    one = rf"(?:(?i:{some}|you|me)|I)\b(?!'s? (?!just|already))"
    more = rf"{one}(?:(?:,? and|,? &|,) {one})*"

    def ids(words: str) -> tuple[str, ...]:
        found = [m[0].lower() for m in re.finditer(rf"\b{one}", words)]
        if not re.search(r"\band\b|&", words):  # "Wren, you oiled it" is said to Wren
            found = found[-1:]
        return tuple({"i": _ME, "me": _ME, "you": _YOU}.get(w) or names[w] for w in found)

    if m := re.match(rf"[^.;,]{{0,30}}?\bby (?:old |our |young )?({more})", after):
        return ids(m[1]), len(before)
    if re.search(
        r"\b(?:he|she|they|it|somebody|someone|we|who|that|which)(?:'s|'ve|'d| has| have| had)?(?: \w+ly| just| also| already| even)* *$",
        before,
        re.I,
    ):
        return (), len(before)  # it isn't said who, or can't be told
    last = next(iter([*re.finditer(rf"\b{more}", before)][::-1]), None)
    # "Wren says the engine was oiled" isn't about what Wren did.
    if (
        last is None
        or len(before[last.end() :].split()) > 4
        # "Found Tamsin, and made a gear": made by whoever found her.
        or re.search(r"\b(?:was|were|been|got|and|but|then)\b", before[last.end() :])
    ):
        return (), len(before)
    return ids(last[0]), last.start()


def _claims(
    part: str, names: Mapping[str, str], deeds: Iterable[tuple[str, str, tuple[str, ...]]] = _DEEDS
) -> Iterable[_Claim]:
    """What a sentence says somebody did."""
    if part.rstrip().endswith("?"):
        return
    for verbs, thing, actions in deeds:
        for m in re.finditer(
            rf"\b(?:{verbs})\b(?P<mid>[^.;]{{0,40}}?)\b{thing}\b{_THEN}", part, re.I
        ):
            if not _ELSE.search(m["mid"]):
                who, start = _who(part[: m.start()], part[m.end() :], names)
                break
        else:
            m = re.search(
                rf"\b{thing}\b (?:was|were|got|has been|have been|had been|is|are)(?: \w+)? (?:{verbs})\b",
                part,
                re.I,
            )
            if not m:
                continue
            who, start = _who("", part[m.end() :], names)
            start = m.start()
        lead = " ".join(part[:start].split()[-3:])  # its own clause, no more
        if _NOT.search(f"{lead} {part[start : m.end()]}") or _OFTEN.search(part[m.end() :]):
            continue
        yield _Claim(who, actions, start, m.end())


def _times(part: str, claim: _Claim) -> list[re.Match[str]]:
    """The words for a time that belong to a deed: the nearest, and what stands right beside it."""
    found = [*_WHEN.finditer(part), *_CLOCK.finditer(part)]

    def far(a: tuple[int, int], b: tuple[int, int]) -> int:
        return max(0, a[0] - b[1], b[0] - a[1])

    if not found:
        return []
    near = [min(found, key=lambda m: far(m.span(), (claim.start, claim.end)))]
    for _ in found:
        near += [
            m for m in found if m not in near and any(far(m.span(), n.span()) <= 4 for n in near)
        ]
    return near


def _suits(m: re.Match[str], hour: int, now: int) -> bool:
    return _at(m, hour) if m.re is _CLOCK else _fits(m[0], hour, now)


def _long_ago(times: Iterable[re.Match[str]], k: Known) -> bool:
    """Whether a time lies before what the rows hold."""
    now = k.state["hour"]
    old = [m for m in times if m.re is _WHEN and "day" in m[0].lower()]
    return (
        any(not any(_fits(m[0], h, now) for h in range(max(0, k.since), now + 1)) for m in old)
        and k.since > 0
    )


def _name(k: Known, who: str) -> str:
    return "you yourself" if who == k.speaker else skerry._in_line(k.state, who, k.listener)


def _deed(part: str, k: Known) -> str:
    now = k.state["hour"]
    for claim in _claims(part, k.names):
        times = _times(part, claim)
        said = " ".join(m[0].strip().lower() for m in sorted(times, key=lambda m: m.start()))
        rows = [r for r in k.rows if _is(r, claim.actions)]
        if _long_ago(times, k):
            continue
        for one in claim.who or ("",):
            who = {_ME: k.speaker, _YOU: k.listener}.get(one, one)
            mine = [r for r in rows if who in r["who"]] if who else rows
            if who and not mine:
                # A life has a longer past than the record. But what somebody else did today isn't
                # theirs to claim.
                today = bool(rows) and now - rows[0]["hour"] <= 24
                if who == k.speaker and not times and not today:
                    continue
                if not rows:
                    return f"the record knows nothing of {_name(k, who)} having done that lately"
                last = rows[0]
                them = " and ".join(_name(k, w) for w in last["who"]) or "somebody else"
                return f"that was {them}, {when(last['hour'], now)}, not {_name(k, who)}"
            fits = any(all(_suits(m, r["hour"], now) for m in times) for r in mine)
            if times and mine and not fits:
                return f"that was {when(mine[0]['hour'], now)}, not {said}"
            if times and not mine and not who:
                return "the record knows nothing of that being done lately"
    return ""


_DRY = re.compile(
    r"\bdry (?:spell|day|days|weather|week|stretch)\b|\b(?:it|the rain) (?:hasn't|has not) (?:rained|come)\b"
    r"|\b(?:it's|it is|weather's|weather is|sky's|sky is) (?:so |still |very |all |bone |nice and )?dry\b(?! (?:in|under|inside|enough|as|down|work|wit|humou?r))"
    r"|\b(?:isn't|is not|it's not|not|stopped) raining\b"
    r"|\bno rain (?:today|all day|for|in|since|yet|lately)\b|\bwaiting (?:for|on) (?:the )?rain\b|\bneed(?:s)? rain\b", re.I)  # fmt: skip
_WET = re.compile(
    r"\b(?:it's|it is) (?:still )?(?:raining|pouring|drizzling|wet out)\b|\b(?:this|today's) (?:rain|drizzle|downpour)\b"
    r"|\bthe rain(?:'s| is) (?!gone|over|late|away|due|far|not|done|what|a |my |the )\w+", re.I)  # fmt: skip


_NOW = r"\b(?:it's|it is|there's|there is) (?:still |now )?(?:an? )?"
_CLAIMS_ROUGH = {
    "storm": re.compile(
        _NOW + r"(?:big |bad |great )?(?:storm|storming|thunderstorm|thundering|lightning)\b(?! (?:in|train|glass|jar))"
        r"|\b(?:this|tonight's|today's) (?:storm|thunder|lightning)\b(?! (?:in|train|glass|jar))", re.I),
    "snow": re.compile(_NOW + r"snow(?:ing|y)?\b|\b(?:this|today's) snow\b", re.I),
}  # fmt: skip
_FIELD = re.compile(
    r"\b(?:force )?(?:field|shield)(?:'s| is) (?:still |now |already )?(?P<how>up|on|raised|down|off|lowered)\b", re.I)  # fmt: skip


def _rough(part: str, k: Known) -> str:
    """What a line says of storm, snow and the force field, now."""
    if re.search(
        r"\b(?:if|when|once|until|was|were|like|as if|no|not|never|coming)\b|n't\b|\?", part, re.I
    ):
        return ""
    for kind, claim in _CLAIMS_ROUGH.items():
        if claim.search(part) and sky.weather(k.state) != kind:
            return f"there is no {kind} now: {sky.in_words(k.state)}"
    m = _FIELD.search(part)
    if m and (m["how"].lower() in ("up", "on", "raised")) != sky.shielded(k.state):
        return sky.crystal(k.state)
    return ""


def _weather(part: str, k: Known) -> str:
    wet, last = skerry.raining(k.state), k.state.get("rained")
    now = k.state["hour"]
    if (m := re.search(r"\bit rained\b", part, re.I)) and not _NOT.search(part[: m.end()]):
        # Only the last rain is known, so only a claim of a later one can be wrong.
        last = now if wet else last
        then = _WHEN.search(part, m.end())
        if then and not any(_fits(then[0], h, now) for h in range((last or 0) + 1)):
            return (
                "it is long since it rained"
                if last is None
                else f"it last rained {when(last, now)}"
            )
    if why := _rough(part, k):
        return why
    m = _DRY.search(part)
    then = r"\b(?:if|after|when|was|were|remember|once|that)\b"  # it isn't about today
    if m and not re.search(then, part[: m.start()], re.I):
        if wet:
            return "it is raining on the city now"
        lately = last is not None and k.state["hour"] - last < 12
        if lately and not re.search(r"need|wait", m[0], re.I):
            return f"it rained {when(last, k.state['hour'])}"
    if (
        _WET.search(part)
        and not wet
        and not re.search(r"\b(?:if|when|feels like|as if)\b", part, re.I)
    ):
        return "it is dry on the city now"
    return ""


def _stands(part: str, k: Known) -> str:
    s = k.state
    if re.search(
        r"\b(?:if|when|until|once|after|was|were|will|would|used to|soon|\?)\b|\?", part, re.I
    ):
        return ""
    no = re.search(r"\b(?:not|no|never|nothing|none)\b|n't\b", part, re.I)
    for plant, word in skerry.PLANTS.items():
        kind = {
            "moonbean": r"(?:moon)?beans?",
            "cloudberry": r"(?:cloud)?berr(?:y|ies)",
            "skyroot": r"(?:sky)?roots?",
        }[plant]
        if re.search(rf"\b{kind}\b[^.;]{{0,25}}\b(?:ripe|ready to (?:pick|harvest))\b", part, re.I):
            ripe = any(b and b["plant"] == plant and b["grown"] >= skerry.RIPE for b in s["beds"])
            if ripe and no:
                return f"there are ripe {word} in the gardens now"
            if (
                not ripe
                and not no
                and not re.search(r"\b(?:nearly|almost|not yet|before)\b", part, re.I)
            ):
                return f"no {word} are ripe in the gardens now"
    for what, empty, full, have in (
        ("soup pot", r"\b(?:pot(?:'s| is) empty|no soup|soup(?:'s| is) (?:gone|all gone|finished))\b", r"\b(?:there(?:'s| is)|we have) (?:\w+ )?soup\b", s["pot"]),
        ("boiler", r"\bboiler(?:'s| is) (?:\w+ )?(?:cold|out)\b", r"\bboiler(?:'s| is) (?:\w+ )?hot\b", s["heat"]),
        ("engine", r"\bengine(?:'s| is| has) (?:\w+ )?(?:stopped|dead|silent)\b", r"(?!)", s["engine"]),
        ("orrery", r"\b(?:orrery|planets)(?:'s| is| are| stands?) (?:\w+ )?still\b(?! (?:mov|turn|run|wound))", r"\b(?:orrery|planets)(?:'s| is| are) (?:\w+ )?(?:moving|turning|running)\b", s["wound"]),
    ):  # fmt: skip
        if re.search(empty, part, re.I) and have and not no_twice(part, no):
            return f"the {what} isn't: {skerry.place_now(s, _AT[what])}"
        if re.search(full, part, re.I) and not have and not no:
            return f"the {what} isn't: {skerry.place_now(s, _AT[what])}"
    return ""


_AT = {"soup pot": "kitchen", "boiler": "steamhouse", "engine": "engine", "orrery": "orrery"}


def no_twice(part: str, no: re.Match[str] | None) -> bool:
    """ "The boiler isn't cold" says it is hot, and "no soup" is one no, not two."""
    return bool(no) and not re.search(r"\bno soup\b", part, re.I)


_CALLED = re.compile(
    r"(?<![.!?] )(?<!^)\b((?:The )?[A-Z][\w'&-]+(?:(?: (?:of|and|the|&|for|in|with|under))* [A-Z][\w'&-]+)+)"
)
_REAL = " | ".join(
    [
        *(p["name"] for p in skerry.PLACES), *(p["name"] for p in skerry.PEOPLE),
        *(f"{h.name} {h.kind} {h.where}" for h in trade.HOUSES), "High Skerry",
    ]
).lower().replace("\u2019", "'")  # fmt: skip


_THERE = re.compile(
    r"\b(?:at|to|in|into|by|near|beside|behind|outside|inside|opposite|past|from|under|above|below|"
    r"find|try|visit|called)(?: (?:the|old|our|a))* *$",
    re.I,
)


def _no_such(part: str, k: Known, own: bool = False) -> str:
    """A name in capitals that nothing in the city has. What was only heard may be spoken of, but
    nobody can be sent there. A diary may use capitals as it likes, except for where it has been."""
    given, heard = (x.lower().replace("\u2019", "'") for x in (k.given, k.heard))
    for m in _CALLED.finditer(part):
        name = re.sub(r"'s$", "", m[1]).lower().removeprefix("the ")
        if name in _REAL or name in given:
            continue
        # "Engine Hall with Tobin" is two names, not one.
        apart = re.split(r" (?:and|with|for|in|under|of|&)(?: the)? ", name)
        if len(apart) > 1 and all(x in _REAL or x in given or x in k.names for x in apart):
            continue
        before = part[: m.start()]
        there = _THERE.search(before) and not re.search(r"\b(?:no|not|never)\b|n't\b", before, re.I)
        if there or not (own or name in heard):
            return f"there is nothing called {m[1]} in the city"
    return ""


def fault(line: str, k: Known, own: bool = False) -> str:
    """Why a line doesn't fit the record, with what is so, or nothing."""
    for p in _parts(line):
        why = _deed(p, k) or _weather(p, k) or _stands(p, k) or _no_such(p, k, own)
        if why:
            return why
    return ""


def keep(line: str, k: Known) -> tuple[str, list[tuple[str, str]]]:
    """The sentences that fit the record, and the others with the reason."""
    kept, cut = [], []
    for sentence in re.split(r"(?<=[.!?])\s+", line):
        if why := fault(sentence, k):
            cut.append((why, sentence))
        elif sentence:
            kept.append(sentence)
    return " ".join(kept), cut


def own(text: str, k: Known) -> tuple[str, list[tuple[str, str]]]:
    """An agent's own diary or memory, without the sentences that claim a deed the record doesn't
    have. Here "I" needs no time to be held to: an agent's whole life up here is in the record."""
    kept, cut = [], []
    for sentence in re.split(r"(?<=[.!?])\s+", text):
        why = fault(sentence, k, own=True)
        for part in _parts(sentence) if not why else ():
            for claim in _claims(part, k.names, (*_DEEDS, *_OWN)):
                we = re.search(r"\b(?:we|my)\b", part[max(0, claim.start - 30) : claim.end], re.I)
                mine = _ME in claim.who or k.speaker in claim.who or (not claim.who and we)
                did = any(_is(r, claim.actions) and k.speaker in r["who"] for r in k.rows)
                if mine and not did:
                    why = "the record knows nothing of you having done that"
        if why:
            cut.append((why, sentence))
        elif sentence:
            kept.append(sentence)
    return " ".join(kept), cut
