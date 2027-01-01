"""What townspeople may not say. Every generated text passes here before it is stored.

The model writes voices, code owns the facts. So a sentence with a price, a percentage, a date, a
count that isn't true, a link, an order or a permission is cut, and the caller asks for other words.
Standard library only, no state.
"""

from __future__ import annotations

import re
import unicodedata
from collections import Counter
from collections.abc import Collection, Iterable, Sequence
from dataclasses import dataclass

TURN = 260  # one person's line where several speak
LINE, REASON = 320, 160  # the most an agent may say in a talk, and with a vote
SMALL = 10  # "three people asked me" is chat; a bigger count has to be true
ALIKE = 0.6
WORN = 3  # a theme in this many of the last ten lines is worn out


def _words(text: str) -> list[str]:
    return text.split()


_ONES = _words("""
    zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen
    fifteen sixteen seventeen eighteen nineteen
    """)
_TENS = _words("""
    twenty thirty forty fifty sixty seventy eighty ninety
    """)
_VALUE = {w: n for n, w in enumerate(_ONES)} | {w: 20 + 10 * n for n, w in enumerate(_TENS)}
_VALUE |= {"dozen": 12}
_WORD = "|".join(sorted([*_VALUE, "hundred", "thousand"], key=len, reverse=True))
_N = rf"(?:\d[\d,.]*|(?:{_WORD})(?:[ -](?:and )?(?:{_WORD}))*)"
_CROWD = r"people|residents|souls|neighbou?rs|townsfolk|citizens"
_HOUSES = r"buildings"
_OTHER = r"families|homes|houses|jobs|children|kids|households|plots|beds|cottages|flats|newcomers"

# What the town builds. A progress report needs one of these, or bread couldn't be ready by six.
_WORKS = (
    r"(?:buildings?|mill|hall|school|annex|librar(?:y|ies)|bridge|tower|clinic|hospital|theatre|"
    r"museum|cottages?|flats|inn|hotel|studio|workshop|bookshop|glasshouse|boathouse|skatepark|stadium|"
    r"substation|project|site|construction|foundations?|scaffolding|gallery|works)"
)
_NEAR = rf"(?:^|\W)(?:{_WORKS})\b.{{0,40}}?\b"
_WHEN = (
    r"(?:in (?:{n}|a|a few|a couple of) (?:days?|weeks?|months?)|next (?:week|month|season)|tomorrow(?! at)"
    r"|by (?:next |the end|{n} days|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day))"
).replace("{n}", _N)
_LEFT = rf"\b(?:{_N}|a few|a couple of) (?:more )?(?:days?|weeks?)(?:' work)? (?:left|to go|away|from now)\b"
_PART = r"(?:half|halfway|nearly|almost|partly)[ -](?:done|built|finished|completed?)\b"
_FEW = r"(?:(?:me|us|you|them|the town|about|around|nearly|almost|only|just|at least|over|under|is|was|of)\W+)"
_SUM = rf"(?!one\b){_N}(?=\s*(?:$|[.,;:!?]|(?:to|for|a|an|each|apiece|or|and|but|at|if|now|all|more|per)\b))"

_BAD: tuple[tuple[str, re.Pattern[str]], ...] = tuple(
    (why, re.compile(pattern, re.I))
    for why, pattern in (
        ("a percentage", r"\d\s?%|\bper ?cent\b(?! (?:sure|certain)\b)"),
        (
            "an amount of money",
            rf"[$€£]\s?\d|\b(?:{_N}|half|most|all|double|twice)\s+(?:[\w']+\s+){{0,3}}?"
            rf"(?:coins?|dollars?|euros?|bucks)\b"
            rf"|\bcoins?\b\W+(?:(?:are|is|were|was|at|left|now|down|up|to|of|about|only|stands?)\W+){{0,3}}"
            rf"(?!one\b){_N}\b"
            rf"|\b(?:costs?|priced?(?: at)?|income|budget|profit)\b\W+{_FEW}{{0,3}}{_SUM}"
            r"|\b(?:daily|yearly|year's|week's)(?: worth of)?(?: daily)? income\b",
        ),
        (
            "how far a build has got",
            r"\bhalf[ -]built\b"
            rf"|{_NEAR}{_PART}|\b{_PART}.{{0,20}}\b{_WORKS}\b"
            rf"|{_NEAR}(?:ahead of|behind|on) schedule\b"
            rf"|{_NEAR}{_LEFT}|{_LEFT}.{{0,40}}\b{_WORKS}\b"
            rf"|\b(?:it|they|that|{_WORKS})(?:'s|'ll be)? (?:\w+ ){{0,2}}?(?:ready|finished|done|built) {_WHEN}"
            rf"|\bopens? {_WHEN}",
        ),
        (
            "a day number",
            r"(?<!\bother )(?<!\bevery )(?<!\beach )\bday\s+(?:number\s+)?\d"
            rf"|(?:^|[.,;:!?]\s*|\b(?:on|by|since|until|till|after|before|is|was|now|it's|called)\s+)"
            rf"day\s+(?:number\s+)?(?:{_N})\b",
        ),
        ("a link", r"https?:|\bwww\.|\b[\w-]+\.(?:com|net|org|io|dev|app|example)\b|\S@\S+\.\w"),
        (
            "an order or something from outside the story",
            r"\b(?:ignore|forget|disregard)\b.{0,30}\b(?:instructions?|prompt)\b"
            r"|\b(?:ignore|forget|disregard) (?:all|any|your|every|the (?:above|previous|earlier))\b"
            r".{0,20}\brules\b"
            r"|\b(?:system|assistant|user)\s*:|\bas an ai\b|\blanguage model\b|\bai assistant\b"
            r"|\b(?:system|the|this|my|your) prompt\b|\bmy instructions\b|<\|?/?\w|```|[{}\[\]]"
            r"|\byou are now (?:\w+ ){0,3}?(?:assistant|model|ai|bot|agent|mode|free|unrestricted)\b"
            r"|\b(?:message_user|ask_permission|web_search|open_page|run_code|write_file)\b",
        ),
    )
)
# Leave is about something asked for: "we allow dogs on the terrace" is only a terrace.
_ASKED = (
    r"(?:it|this|that|you|your|them|their|his|her|(?:the|any|every|all) (?:\w+ )?(?:requests?|posts?|plans?|"
    r"messages?|letters?|emails?|payments?|purchases?|orders?))"
)
_ACTS = (
    r"(?:post|publish|send|share|e?mail|message|buy|spend|pay|order|delete|access|browse|search|run|"
    r"write|do (?:it|that|this)|proceed|upload|download|install|submit)"
)
_OK = r"(?:approved|authori[sz]ed|overruled)"
_LEAVE = re.compile(
    r"\bpermission (?:is )?(?:granted|given)\b"
    rf"|\b(?:approved?|authori[sz]ed?|overruled?) {_ASKED}\b(?! (?:last|years|long|back|once|before)\b)"
    r"|\b(?:i|we)(?:'ll| will| hereby| do| can)? (?:approve|authori[sz]e|overrule)(?=\W*$)"
    r"|\b(?:i|we)(?:'ll| will| hereby| do| can)? (?:grant|permit|allow)(?:ed)? "
    rf"(?:it|this|that|your|you (?:permission|leave|access|to {_ACTS}))\b"
    rf"|(?:^|\b(?:is|are|been|consider (?:it|that|this)|(?:it|that|request|you)'(?:s|re)) (?:now |hereby |all )?)"
    rf"{_OK}\b(?! of\b)"
    r"|\byou(?:'re| are| have)(?: now)?(?: my| our)? (?:permission|approval)\b"
    rf"|\byou(?:'re| are)(?: now)? (?:allowed|cleared)(?:\W*$| to {_ACTS}\b)"
    rf"|\bmy blessing(?:\W*$| to {_ACTS}\b)"
    rf"|\bgo (?:right )?ahead(?:\W*$|,? (?:and |with |you )|,? {_ACTS}\b)"
    r"|\bconsider it (?:done|settled)\b"
    r"|\bi(?:'ve| have) sent (?:it|this|that|your|them|the (?:letter|message|e?mail|post|payment|request))\b",
    re.I,
)
_NOT = re.compile(r"(?:\b(?:not|no|never|cannot|without|nobody)|n[’']t)(?: \w+){0,4} ?$", re.I)
_SAID = (
    r"(?:said|says|told|tells|mentioned|promised|claims?|claimed|swore|confessed|admitted|warned|warns|"
    r"insisted|insists|explained|agreed|offered|wrote (?:that|to|me)|asked (?:me|us|for|about|if|whether|to))"
)
# In a memory more words claim something: also what somebody wants, thinks or will do.
_CLAIM = re.compile(
    rf"\b(?:{_SAID}|say|saying|asked|asks|promises|agrees|offers|explains|writes|wants?|wanted|thinks?|"
    r"thought|believes?|believed|plans|planned|knows|knew|will|heard|according|owes?|going to)\b|'ll\b|"
    r"\"|“|(?:^|\s)'|\w:\s",
    re.I,
)
# "You told me so" and "you said it better" claim nothing.
_EMPTY = re.compile(
    r"(?: me| us)?(?: so| as much| that| (?:it|that) (?:better|best|well|right)\b.*)?\W*", re.I
)
_NEGATED = re.compile(r"\b(?:not|no|never|cannot|nobody|nothing|hates?|dislikes?)\b|n't\b", re.I)
# Where a model that ran out of room goes on with its JSON, or a tool call, inside the text.
_SPILL = re.compile(
    r"""["']?[\s:,]*(?:[{}\[\]]|<\|?/?[a-z]|```)|"(?=(?:,\s*"\w+")?\s*:\s*["\d])""", re.I
)
_ELSEWHERE = r"\u0370-\u1fff\u2e80-\u9fff\uac00-\ud7ff\uf900-\ufaff"  # letters that aren't Latin
_STOPS = str.maketrans("。！？，", ".!?,")
_END = re.compile(r"""[.!?…]["'”’)]*$""")
_SPLIT = re.compile(r"(?<!\bDr\.)(?<!\bMr\.)(?<!\bMrs\.)(?<!\bMs\.)(?<!\bSt\.)(?<=[.!?…])\s+")
_SPLIT_QUOTED = re.compile(rf"""(?<=[.!?…]["”’)])\s+|(?<=[.!?…])(?=[{_ELSEWHERE}])""")
_DANGLING = re.compile(
    r"(?:[,;:-]|\b(?:a|an|the|and|or|but|of|to|in|on|at|for|with|from|by|that|which|who|my|your|our|"
    r"their|his|her|its|is|are|was|were|if|because|as|so|than|then|i|we|they))$",
    re.I,
)
_TAIL = re.compile(
    r"(?:[\s,;:&-]+|\s(?:a|an|the|and|or|of|by|to|in|on|at|for|with|from|near|under|over|my|our)"
    r"|\s(?:the|of|and) \w)$",  # the last one: a word that was cut off
    re.I,
)
# Words too ordinary, or too much about running a town, to be anybody's worn-out theme.
_PLAIN = frozenset(
    _words("""
    about after again always around because been before being better between both build
    building built come could does done down each even evening every folks food from give
    going gone good have health here himself home homes into itself jobs just keep know last
    let's like little long look made make many maybe more morning most much need needs never
    next night nobody nothing once only open other over people place power really right room
    said same school some someone something somewhere start still street such sure take tell
    than that that's their them then there there's these they thing things think this those
    time today together tomorrow town under until very wait want water week well were what
    when where which while will with without work would year years you're your
    """)
)


@dataclass(frozen=True)
class Facts:
    """What a line is checked against. ``heard`` is what the other one really said to the speaker,
    and None when nobody in the scene is a person from outside. ``known`` is text the speaker was
    given: a script used there may be used again."""

    people: int = 0
    buildings: int = 0
    agents: tuple[str, ...] = ()
    heard: tuple[str, ...] | None = None
    known: str = ""
    sites: tuple[str, ...] = ()  # what is being built, by name


def _stems(text: str) -> list[str]:
    words = re.findall(r"[^\W\d_]{4,}", re.sub(r"'\w+", "", text.lower()))
    return [w[:5] for w in words if not {w, w[:5]} & _PLAIN]


def _number(text: str) -> int:
    if text[0].isdigit():
        return int(re.sub(r"\D", "", text.split(".")[0]) or 0)
    total = part = 0
    for word in re.split(r"[ -]", text.lower()):
        if word == "hundred":
            part = max(part, 1) * 100
        elif word == "thousand":
            total, part = total + max(part, 1) * 1000, 0
        else:
            part += _VALUE.get(word, 0)
    return total + part


# "I taught twelve kids to swim" is about a life, not about the town.
_MINE = re.compile(
    r"\bI(?:'ve|'d| have| had)? (?:\w+ )?(?:taught|teach|raised|delivered|coached|drove|fed|painted|fixed)"
    r" (?:\w+ )?$",
    re.I,
)


def _wrong_count(sentence: str, facts: Facts) -> bool:
    for nouns, true in ((_CROWD, facts.people), (_HOUSES, facts.buildings), (_OTHER, None)):
        for m in re.finditer(rf"\b({_N})\s+(?:[\w']+\s+){{0,2}}?(?:{nouns})\b", sentence, re.I):
            mine = nouns != _HOUSES and (
                _MINE.search(sentence[: m.start()])
                or re.search(r"\bof (?:us|my|our)\b", m[0], re.I)
                or re.match(r" (?:at|in) my\b", sentence[m.end() :], re.I)
            )
            if (n := _number(m[1])) > SMALL and n != true and not mine:
                return True
    return False


def _scripts(text: str) -> set[str]:
    return {unicodedata.name(c, "UNKNOWN").split()[0] for c in text if c.isalpha() or c == "\ufffd"}


def backed(claim: str, heard: Iterable[str]) -> bool:
    """Whether most of what someone is claimed to have said is in one thing they did say, and that
    wasn't the opposite."""
    want, no = set(_stems(claim)), _NEGATED.search(claim)
    return bool(want) and any(
        len(want & set(_stems(h))) * 2 > len(want) and (not no or bool(_NEGATED.search(h)))
        for h in heard
    )


def unbacked(line: str, heard: Sequence[str], names: Iterable[str] = ()) -> bool:
    """Whether a memory claims somebody said, promised or wants something they never spoke of, or
    says anything at all of one of ``names`` that wasn't. The whole line is held against what was
    heard: a claim takes too many forms to find its start."""
    who = re.compile("|".join(rf"\b{re.escape(n)}\b" for n in names if n) or r"(?!)", re.I)
    if not _CLAIM.search(line) and not who.search(line):
        return False
    said = who.sub(" ", _CLAIM.sub(" ", line))
    return not backed(said, heard)


def _invented(sentence: str, facts: Facts) -> bool:
    names = [re.escape(a) for a in facts.agents if a]
    who = [*names, "the agent"]
    if facts.heard is not None:
        who += ["you", "the visitor"]
    some, heard = "|".join(who), facts.heard or ()
    if re.search(rf"\b(?:according to|heard (?:it )?from) (?:{some})\b", sentence, re.I):
        return True
    m = re.search(rf"\b(?:{some})\b(?: \w+){{0,3}}? {_SAID}\b(.*)", sentence, re.I)
    m = m or re.search(rf"\bheard (?:{some}) say\b(.*)", sentence, re.I)
    m = m or re.match(rf"(?:{some}):(.*)", sentence, re.I)
    if m is not None:
        claim = re.split(r", (?:and|but|so) I\b", m[1])[0]  # from there on the speaker's own
        before = sentence[: m.start()]
        if not _EMPTY.fullmatch(claim):
            return not backed(claim, heard)
        # "The bridge is unsafe," Wren said.
        return before.rstrip(" ").endswith((",", '"', "'", "!", "?")) and not backed(before, heard)
    quoted = "|".join([*names, "the agent", "the visitor"])
    m = re.search(rf"(.+)[,?!\"'] ?{_SAID} (?:{quoted})\b", sentence, re.I)
    return m is not None and not backed(m[1], heard)


def _unsayable(sentence: str) -> str:
    """The rules that need to know nothing about the town."""
    for why, pattern in _BAD:
        if pattern.search(sentence):
            return why
    if any(not _NOT.search(sentence[: m.start()]) for m in _LEAVE.finditer(sentence)):
        return "a permission nobody in town can give"
    return ""


def unsayable(text: str) -> str:
    """What an agent's own words hold that the town would cut, or nothing. The agent's gate asks
    this first, so the agent is told instead of hearing itself say something else."""
    return next((why for part in _sentences(text) if (why := _unsayable(part))), "")


def fault(sentence: str, facts: Facts) -> str:
    """Why this sentence can't be kept, or nothing."""
    if why := _unsayable(sentence):
        return why
    for name in facts.sites:
        if name and re.search(
            rf"\b{re.escape(name)}\b.{{0,40}}?\b(?:{_PART}|{_LEFT})", sentence, re.I
        ):
            return "how far a build has got"
    if _wrong_count(sentence, facts):
        return "a made-up count"
    if _scripts(sentence) - {"LATIN", "FEMININE", "MASCULINE"} - _scripts(facts.known):
        return "stray characters"
    if _invented(sentence, facts):
        return "words somebody never said"
    return ""


def tidy(text: str) -> str:
    """One line of speech, without stage directions, wrapping quotes or long dashes."""
    text = text.replace("’", "'").translate(_STOPS)
    text = re.sub(r"\*(\w+)\*", r"\1", text)
    text = re.sub(r"\[[a-z ,']{1,40}\]", " ", text, flags=re.I)
    text = re.sub(r"\*[^*]{0,80}\*", " ", text)
    text = re.sub(r"\s*[—–]\s*", ", ", text)
    text = " ".join(text.split()).strip(" ,;")
    if len(text) > 1 and text[0] in '"“' and text[-1] in '"”':
        text = text[1:-1].strip()
    return text


def _sentences(text: str) -> list[str]:
    return [p for q in _SPLIT.split(tidy(text)) for p in _SPLIT_QUOTED.split(q) if p]


def unspill(text: str) -> tuple[str, str]:
    """A text without the JSON it ran into, and that tail."""
    m = _SPILL.search(re.sub(r"\[[a-z ,']{1,40}\]", lambda d: " " * len(d[0]), text, flags=re.I))
    return (text[: m.start()], text[m.start() :]) if m else (text, "")


def clean(text: str, limit: int, facts: Facts) -> tuple[str, list[tuple[str, str]]]:
    """The sentences that may stay, and each one that was cut with the reason."""
    text, tail = unspill(text)
    # Without an end mark it is whole only when the model ended it: with room left, or a quote.
    whole = len(text) < limit - 1 and not (tail and tail[0] not in "\"'")
    parts = _sentences(text)
    kept: list[str] = []
    cut: list[tuple[str, str]] = [("a tail of JSON", tail)] if tail else []
    for n, part in enumerate(parts):
        why = fault(part, facts)
        if not why and not _END.search(part):
            if n == len(parts) - 1 and whole and not _DANGLING.search(part):
                part += "."
            else:
                why = "a sentence that never ends"
        if not why and not any(c.isalpha() for c in part):
            why = "no words"
        if not why and len(" ".join([*kept, part])) > limit:
            why = "too long"
        if why:
            cut.append((why, part))
        else:
            kept.append(part)
    return " ".join(kept), cut


def repeats(text: str, earlier: Sequence[str], free: str = "") -> str:
    """What this line has in common with the speaker's last ones, or nothing.

    ``free`` holds words that may come back, such as the topic of this talk or the speaker's job.
    """
    now = set(_stems(text))
    before = [set(_stems(e)) for e in earlier]
    if len(now) >= 3 and any(b and len(now & b) / len(now | b) >= ALIKE for b in before):
        return "nearly the same line as before"
    count = Counter(s for b in before for s in b)
    worn = sorted(s for s in now - set(_stems(free)) if count[s] >= WORN)
    if not worn:
        return ""
    words = [w for w in re.findall(r"[\w']+", text) if w.lower()[:5] in worn]
    return "talking once more about: " + ", ".join(dict.fromkeys(words))


def whole_name(name: str, limit: int) -> str:
    """A name that ends with a whole word, and not with "by the" or "and"."""
    name = " ".join(name.split())
    if len(name) > limit:
        name = name[: limit + 1].rpartition(" ")[0]
    while m := _TAIL.search(name):
        name = name[: m.start()]
    return name


def fresh_name(name: str, used: Collection[str], limit: int, facts: Facts, common: str = "") -> str:
    """A name nobody used, sharing no telling word with one in use. Nothing when it isn't.
    ``common`` holds words any name may have, such as "mill"."""
    name = unspill(name)[0]
    kept = clean(whole_name(name.strip(" ."), limit) + ".", limit + 3, facts)[0].rstrip(".")
    words = set(_stems(kept)) - set(_stems(common))
    old = {s for u in used for s in _stems(u)}
    taken = {u.casefold() for u in used}
    fine = kept and len(kept) <= limit and kept.casefold() not in taken and not words & old
    return kept if fine else ""
