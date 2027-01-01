"""Who the people of High Skerry are, and what each of them does at every hour of the day.

How many live in a building, where a home works and which great house takes the rent is what the trade
of the city counts (``skerry_trade``). This gives those people names, a people (High Elf, Human or
Fairy) that never changes, an age, a build, a trade and a standing, always the same for the same city.
Beside those the books count there are the kin: two for each floor of every building and four for each
floor of the twenty places, who are too young, too old or too new for the books, so that no floor is
ever empty. :func:`slot` says where anybody is in any hour of the day and why; ``skerry_hours`` makes
the street and the floors of that for the page. The nineteen citizens of ``skerry.json`` are named
there. Nothing here is stored and nothing is asked of a model. Standard library and this package only.
"""

from __future__ import annotations

import functools
import json
import random
from collections.abc import Iterator, Mapping
from dataclasses import dataclass
from typing import Any

from . import TownError, load_data, skerry
from . import skerry_days as days
from . import skerry_trade as trade
from .skerry_trade import HOUSES, LANDLORD, House

_FIRST = (
    "Abel Ada Agnes Alba Alder Alma Amos Ansel Arlo Astrid Avis Barnaby Basil Beatrix Benno Bertil "
    "Bess Birdie Blythe Bruno Cato Cecily Clement Clio Constance Cora Cosmo Cyril Dagny Dahlia Delphine "
    "Dexter Dora Edda Edgar Effie Eleanor Elias Elspeth Emeric Enid Ephraim Esme Ezra Fabian Fern Fidelia "
    "Finch Flora Florian Freya Gideon Gilda Greta Gwen Hattie Hazel Hector Hester Hilda Horace Hugo Ida "
    "Ignatius Imogen Ines Ingrid Iris Ivo Jasper Jessamy Jonah Josephine Juniper Kaspar Kit Lavinia Leopold "
    "Lettice Linus Lorna Lucian Ludo Mabel Magnus Maida Malachi Marigold Matilda Maude Maxim Meriel Milo "
    "Minna Mungo Myrtle Nell Nestor Noor Octavia Odette Olive Orla Oscar Oswin Otto Pascal Pearl Percy "
    "Perpetua Phoebe Piers Posy Quentin Quilla Ralf Reuben Rhoda Roland Rosalind Rowan Rufus Sabine Saskia "
    "Selby Seth Sibyl Silas Solveig Stellan Sunniva Tabitha Thaddeus Theo Tilda Tobias Ulla Una Valentin "
    "Vera Verity Viola Walter Wilhelmina Willa Winifred Xanthe Yarrow Yvette Zelda"
)
FIRST = tuple(_FIRST.split())
_FAMILY = (
    "Abernathy Ackroyd Amberley Ashdown Aspinall Banbury Barrow Bellweather Birdwhistle Blackthorn Bobbin "
    "Bracken Bramble Bridgewater Brindle Broom Bunting Burdock Calloway Candler Cartwheel Catchpole Chime "
    "Clearwater Clutterbuck Cobbold Copperpot Crabtree Crispin Crowther Dabney Dapple Dewhurst Dimity Dove "
    "Dunmore Eaves Elderkin Emberley Fairweather Farthing Fennimore Fiddler Finchley Firkin Flint Foxglove "
    "Gable Gallowglass Garnet Goodfellow Gossamer Grindle Grove Gullick Halfpenny Hammersmith Harebell "
    "Hathersage Hawthorn Heddle Hobnail Holloway Honeycutt Hopper Inkpen Ironside Jellicoe Kestrel Kettle "
    "Lacewing Lampwick Larkspur Latchford Leadbetter Linden Lockhart Lovelace Mallow Marchbanks Merriweather "
    "Millstone Mistlethwaite Moorcroft Nettle Nightingale Nimble Oakes Oddy Osgood Overhill Parsley Partridge "
    "Peabody Pennywhistle Pettigrew Pikestaff Plume Pomfret Puddifoot Quickley Rafter Ramsbottom Redfern "
    "Ridgeway Rookwood Rushmere Saddler Sallow Scrimshaw Shuttleworth Silverlock Skylark Snowdrop Sparrow "
    "Spindle Starling Stitch Summerscale Swift Tallow Tanager Thimble Thistlewood Thornbury Tinker Topsail "
    "Treadwell Truelove Tumble Twelvetrees Underhill Vetch Waddilove Wainwright Wavertree Weatherby Whistler "
    "Whitlock Wickes Windle Winterbourne Woodruff Wren Yardley Yarwood"
)
FAMILY = tuple(_FAMILY.split())
# Of the old list, those that are men's names. Kit, Rowan and their like are taken as one or the other.
_MEN = frozenset(
    "Abel Alder Amos Ansel Arlo Barnaby Basil Benno Bertil Bruno Cato Clement Cosmo Cyril Dexter Edgar "  # noqa: SIM905 - a list of names is read more easily as words
    "Elias Emeric Ephraim Ezra Fabian Finch Florian Gideon Hector Horace Hugo Ignatius Ivo Jasper Jonah "
    "Kaspar Kit Leopold Linus Lucian Ludo Magnus Malachi Maxim Milo Mungo Nestor Oscar Oswin Otto Pascal "
    "Percy Piers Quentin Ralf Reuben Roland Rowan Rufus Selby Seth Silas Stellan Thaddeus Theo Tobias "
    "Valentin Walter Yarrow".split()
)

DATA: dict[str, Any] = load_data("skerry_folk")
FOLK = ("elf", "human", "fairy")
WORDS: dict[str, tuple[str, str]] = {k: (v[0], v[1]) for k, v in DATA["words"].items()}
_GIVEN_SEX: dict[str, dict[str, str]] = {
    folk: {name: sex for sex in ("f", "m") for name in DATA["given"][folk][sex].split()}
    for folk in ("elf", "fairy")
}
_GIVEN_SEX["human"] = {n: "m" if n in _MEN else "f" for n in FIRST}
GIVEN: dict[str, tuple[str, ...]] = {
    "human": FIRST,
    # Women and men taken in turns, so that a household's step through the list is both.
    **{
        folk: tuple(
            x
            for pair in zip(
                DATA["given"][folk]["f"].split(), DATA["given"][folk]["m"].split(), strict=False
            )
            for x in pair
        )
        for folk in ("elf", "fairy")
    },
}
FAMILIES: dict[str, tuple[str, ...]] = {
    "human": FAMILY,
    **{
        folk: tuple(a + b for a in halves[0].split() for b in halves[1].split())
        for folk, halves in DATA["family"].items()
    },
}
NAMES_NOW = 2  # how a new city names its people. A city saved before the peoples keeps 1: the old names
CITY = "The city"
DAY = range(7, 19)
MOST_SHOWN = 160
MOST_IN = 80  # at most in a building or place at once
MOST_ROOMS = 12  # as many as a building ever has (``skerry_trade._bed``)
ADDED = 3  # rooms somebody may add on a building (``skerry_rooms``), each with two more kin
KIN = 2  # for each floor of a building
KIN_PLACE = 4  # for each floor of one of the twenty places
POST_HOUSES = ("Post office", "Parcel office", "Pigeon house", "Bird tower")  # bells and clocks carry no post
QUIET = (3, 8, 20)  # hours when every floor has its two in, whatever their trade

# A trade row: code, the plain word, words, the errand it sends somebody on, where to (a role or a place), first and last hour.
TRADES: dict[str, tuple[tuple[str, str, str, str, str, int, int], ...]] = {
    folk: tuple((c, noun, w, k, to, a, b) for c, noun, w, k, to, (a, b) in rows)
    for folk, rows in DATA["trades"].items()
}

# What one does in a building, by the words in its kind: each people keeps some trades more than others.
_KEEPS = {
    "elf": (
        "glass", "book", "librar", "archive", "reading", "music", "harp", "sing", "notary", "office",
        "map", "star", "clock", "mirror", "lens", "museum", "gallery", "studio", "school", "guild",
        "letter", "paper", "ink", "perfume", "silk", "survey", "bank", "noble", "castle", "picture",
        "play", "storyteller", "viewing", "curiosit", "fortune", "watch mender", "tower",
    ),
    "human": (
        "kitchen", "bakery", "inn", "tavern", "pie", "grocer", "forge", "foundry", "workshop", "kiln",
        "rope", "timber", "mill", "pump", "water", "store", "warehouse", "ice", "wheel", "tinsmith",
        "locksmith", "shoe", "bath", "laundry", "barber", "surgery", "hospital", "railway", "lodg",
        "wall", "gate", "fire", "weigh", "armoury", "mend", "copper", "bellows", "café", "boarding",
        "shelter", "alms", "rim watch", "lost", "hairdress", "massage", "midwife", "foot",
    ),
    "fairy": (
        "post", "parcel", "pigeon", "bird", "lamp", "lantern", "window", "blossom", "flower", "honey",
        "seed", "nursery", "greenhouse", "garden", "dew", "tea", "sweet", "jam", "button", "thimble",
        "needle", "lace", "bell", "beacon", "wind", "kite", "feather", "umbrella", "whistle", "puppet",
        "cordial", "pastry", "glove", "pocket", "wool", "billboard", "crier", "children",
    ),
}  # fmt: skip
_BY_PART = {
    "noble": {"elf": 6.0}, "castle": {"elf": 5.0}, "works": {"human": 3.0},
    "green": {"fairy": 2.2, "human": 1.4}, "lantern": {"fairy": 1.6, "elf": 1.4},
    "edge": {"fairy": 1.6}, "isles": {"fairy": 2.0, "elf": 1.4}, "bath": {"human": 1.5},
    "steps": {"human": 1.3, "fairy": 1.2}, "wall": {"human": 1.8},
}  # fmt: skip
_BASE = {"elf": 34.0, "human": 28.0, "fairy": 29.0}
LIVES = {
    # years at each age, by people: child, young, grown, old
    "human": ((4, 14), (16, 29), (30, 59), (60, 86)),
    "elf": ((8, 60), (70, 150), (160, 480), (500, 900)),
    "fairy": ((2, 11), (12, 28), (29, 80), (81, 140)),
}
AGES = ("child", "young", "grown", "old")
BUILDS = ("slight", "slender", "lean", "sturdy", "broad", "stout")
_BUILD = {
    "elf": (25, 50, 20, 5, 0, 0),
    "human": (8, 10, 26, 26, 16, 14),
    "fairy": (40, 30, 15, 10, 0, 5),
}


def _pick(seed: int, *what: Any) -> int:
    return trade._pick(seed, "folk", *what)


def _weighted(dice: int, weights: Mapping[str, float]) -> str:
    total = sum(weights.values())
    at = (dice % 10_000) / 10_000 * total
    for folk in FOLK:
        at -= weights.get(folk, 0)
        if at < 0:
            return folk
    return FOLK[-1]


@functools.lru_cache(maxsize=1024)
def _weights(at: str) -> dict[str, float]:
    """How likely each people is to keep a building, from its kind and the part of the city it is in."""
    h = trade.HOUSE.get(at)
    if not h:  # one of the twenty places: those who work there are mostly of its keeper's people
        out = dict.fromkeys(FOLK, 1.0)
        out[str(skerry.KEEPER[at]["folk"]) if at in skerry.KEEPER else "human"] = 4.0
        return out
    out = dict(_BASE)
    kind = f"{h.kind} {h.name}".lower()
    for folk, words in _KEEPS.items():
        if any(w in kind for w in words):
            out[folk] *= 4
    for folk, more in _BY_PART.get(h.part, {}).items():
        out[folk] *= more
    return out


def house_folk(seed: int, h: House) -> tuple[str, str]:
    """The people of a household, and of the one who married into it: the same in most homes. The
    great houses are all of the High Elves."""
    if h.role == "noble":
        return "elf", "elf"
    first = _weighted(_pick(seed, "house", h.n), _weights(h.id))
    if h.role == "home" and _pick(seed, "mixed", h.n) % 6 == 0:  # one home in six is mixed
        other = [f for f in FOLK if f != first]
        return first, other[_pick(seed, "other", h.n) % 2]
    return first, first


@functools.lru_cache(maxsize=65536)
def folk_of(seed: int, key: str) -> str:
    """Somebody's people, from who they are alone. It never changes, wherever they move."""
    if key in skerry.PERSON:
        return str(skerry.PERSON[key]["folk"])
    if key.startswith("kin."):
        return _kin_one(seed, key)[1]
    if key.startswith("new."):  # most who come up the lift are from Snippville below
        return _weighted(_pick(seed, "new", key), {"human": 48, "elf": 28, "fairy": 24})
    n, i = _book_key(key)
    if n < 0:
        return "human"  # the person at the screen, an agent: they came up from below
    h = HOUSES[n]
    if h.role == "bed" and i:  # lodgers are no family
        return _weighted(_pick(seed, "lodger", key), {"human": 44, "elf": 30, "fairy": 26})
    first, second = house_folk(seed, h)
    return second if i % 2 else first


def _book_key(key: str) -> tuple[int, int]:
    """The house and place in it that one the city began with began in, or (-1, -1)."""
    n, _, i = key.partition(".")
    if n.isdigit() and i.isdigit() and int(n) < len(HOUSES):
        return int(n), int(i)
    return -1, -1


# ── names ────────────────────────────────────────────────────────────


def version(state: Mapping[str, Any]) -> int:
    """How this city names its people: 1 if it was saved before the peoples, and keeps its names."""
    return int(state["trade"].get("names", 1)) if "trade" in state else NAMES_NOW


def _household(seed: int, h: House, i: int, again: int, given: tuple[str, ...], family: tuple[str, ...]) -> tuple[int, str]:  # fmt: skip
    """Which first name, and the family name, of one the city began with."""
    more = (again,) if again else ()
    if h.role == "noble" and h.name.startswith("House "):
        name = h.name.removeprefix("House ")
    else:
        apart = i if h.role == "bed" else 0  # lodgers are no family
        name = family[trade._pick(seed, "family", h.n, 0, apart, *more) % len(family)]
    # Steps from a first name, so that no two of a household are called the same.
    return (trade._pick(seed, "first", h.n, 0, *more) + i * 7) % len(given), name


def _old_names(seed: int, taken: set[str]) -> dict[str, str]:
    """As the city named everybody before it knew the peoples, from one list for all."""
    first: dict[str, str] = {}
    for h in HOUSES:
        for again in range(100):  # until a family has enough names left
            called: list[str] = []
            for i in range(MOST_ROOMS):
                f, family = _household(seed, h, i, again, FIRST, FAMILY)
                called += next(
                    (
                        [n]
                        for step in range(len(FIRST))
                        if (n := f"{FIRST[(f + step) % len(FIRST)]} {family}") not in taken
                        and n not in called
                    ),
                    [],
                )
            if len(called) == MOST_ROOMS:
                break
        taken.update(called)
        first.update((f"{h.n}.{i}", name) for i, name in enumerate(called))
    return first


def _new_names(seed: int, taken: set[str]) -> dict[str, str]:
    """Each with a name of their own people. A household shares its family name, also the one who married
    in; lodgers don't."""
    first: dict[str, str] = {}
    for h in HOUSES:
        for again in range(100):
            called: list[str] = []
            for i in range(MOST_ROOMS):
                key = f"{h.n}.{i}"
                mine = folk_of(seed, key)
                ours = mine if h.role == "bed" and i else house_folk(seed, h)[0]
                given = GIVEN[mine]
                f, family = _household(seed, h, i, again, given, FAMILIES[ours])
                called += next(
                    (
                        [n]
                        for step in range(len(given))
                        if (n := f"{given[(f + step) % len(given)]} {family}") not in taken
                        and n not in called
                    ),
                    [],
                )
            if len(called) == MOST_ROOMS:
                break
        taken.update(called)
        first.update((f"{h.n}.{i}", name) for i, name in enumerate(called))
    return first


@functools.lru_cache(maxsize=4)
def _names(seed: int, names: int = NAMES_NOW) -> tuple[dict[str, str], dict[str, list[str]]]:
    """A name for everybody the city began with and for every kin, and for each people those left over
    for whoever comes. No two people share one, wherever they move."""
    taken = {p["name"] for p in skerry.PEOPLE}
    first = (_old_names if names < 2 else _new_names)(seed, taken)
    kin = _kin_names(seed, names, taken, first)
    first |= kin
    if names < 2:
        # As it always was, so that nobody who came up before is called anew. The kin take theirs from the
        # end of it, newcomers from the beginning.
        left = [n for f in FIRST for family in FAMILY if (n := f"{f} {family}") not in taken - set(kin.values())]  # fmt: skip
        random.Random(seed).shuffle(left)  # noqa: S311
        return first, dict.fromkeys(FOLK, left)
    out: dict[str, list[str]] = {}
    for folk in FOLK:
        rest = [n for g in GIVEN[folk] for fam in FAMILIES[folk] if (n := f"{g} {fam}") not in taken]
        random.Random(f"{seed} {folk}").shuffle(rest)  # noqa: S311
        out[folk] = rest
    return first, out


def _person(seed: int, key: str, names: int = NAMES_NOW) -> str:
    """The name behind one of ``skerry_trade.folk``'s keys, or of a kin. Whoever moves keeps their name."""
    first, left = _names(seed, names)
    if key in first:
        return first[key]
    those = left[folk_of(seed, key) if names >= 2 else "human"]
    turn, n = divmod(int(key.removeprefix("new.")), len(those))
    # After some ten thousand newcomers the names begin again, as those of a second.
    return those[n] + (
        f" the {turn + 1}{('nd', 'rd')[turn - 1] if turn < 3 else 'th'}" if turn else ""
    )


def name(state: Mapping[str, Any], key: str) -> str:
    """Anybody's name: a citizen's, a visitor's, or one of the books' or a kin's."""
    if key in skerry.PERSON or key in state.get("names", {}) or key == skerry.VISITOR:
        return skerry.name_of(state, key)
    return _person(state["seed"], key, version(state))


def sex_of(given: str, folk: str) -> str:
    return _GIVEN_SEX.get(folk, {}).get(given) or _GIVEN_SEX["human"].get(given, "f")


# ── the kin: those the books don't count ─────────────────────────────


def floors(where: str) -> int:
    """How many floors it has, as it is drawn."""
    return trade.HOUSE[where].floors if where in trade.HOUSE else days.SPOTS[where][2]


def _per_floor(where: str) -> int:
    return KIN_PLACE if where in skerry.PLACE else KIN


def kin_of(state: Mapping[str, Any], where: str) -> list[str]:
    """The keys of a building's or a place's kin: two for each floor (four in a place), and two more for
    each room somebody added."""
    added = len(((state.get("made") or {}).get("houses", {}).get(where) or {}).get("rooms", ()))
    many = (floors(where) + min(ADDED, added)) * _per_floor(where)
    first = _reserved(where)
    return [f"kin.{where}.{j}" for j in range(many)] + [
        f"kin.{where}.{first + g}" for g in range(_goers(where))
    ]


def _reserved(where: str) -> int:
    """Where the goers' numbers begin: after the most kin a building can ever have on its floors."""
    return (floors(where) + ADDED) * _per_floor(where)


def _goers(where: str) -> int:
    """One more for every two floors, who lives there and works across the city: the one who is out in the
    morning, the evening and the night, while the floor's two stay in."""
    return (floors(where) + 1) // 2


def is_goer(key: str) -> bool:
    _, where, j = key.split(".", 2)
    return int(j) >= _reserved(where)


def _kin_role(where: str) -> str:
    h = trade.HOUSE.get(where)
    if not h:
        return "place"
    return h.role if h.role in ("home", "bed") else "home" if h.role == "noble" else "shop"


@functools.lru_cache(maxsize=4)
def _kin_all(seed: int) -> dict[str, tuple[tuple[str, int], ...]]:
    """For every building and place, its kin's people and trade (an index in ``TRADES``), the most it
    can ever have."""
    out: dict[str, tuple[tuple[str, int], ...]] = {}
    for where in (*trade.HOUSE, *skerry.PLACE):
        h = trade.HOUSE.get(where)
        own = house_folk(seed, h) if h else (_weighted(_pick(seed, "place", where), _weights(where)),) * 2
        some = []
        for j in range(_reserved(where) + _goers(where)):
            d = _pick(seed, "kin", where, j)
            # Mostly of the house's own people. Lodgers and apprentices come from everywhere.
            folk = _weighted(d // 7, _weights(where)) if d % 5 == 0 and j else own[j % 2]
            some.append((folk, (d // 11) % len(TRADES[folk])))
        out[where] = tuple(some)
    return out


@functools.lru_cache(maxsize=65536)
def _kin_one(seed: int, key: str) -> tuple[str, str, int]:
    """Where a kin belongs, their people, and their trade."""
    _, where, j = key.split(".", 2)
    folk, job = _kin_all(seed)[where][int(j)]
    return where, folk, job


def _kin_names(seed: int, names: int, taken: set[str], books: Mapping[str, str]) -> dict[str, str]:
    """Kin of the house's own people share its family name, two of three of them. In a city that was
    named before the peoples, its human kin take names from the end of the old leftover list instead,
    which no newcomer will reach."""
    out: dict[str, str] = {}
    old_left: list[str] = []
    if names < 2:
        old_left = [n for f in FIRST for fam in FAMILY if (n := f"{f} {fam}") not in taken]
        random.Random(seed).shuffle(old_left)  # noqa: S311
    back = 0
    # The two of each floor first, then the goers, so that one kind never renames the other.
    every = [(where, j, folk) for goers in (False, True) for where, those in _kin_all(seed).items()
             for j, (folk, _) in enumerate(those) if (j >= _reserved(where)) == goers]  # fmt: skip
    for where, j, folk in every:
        if True:
            h = trade.HOUSE.get(where)
            ours = books.get(f"{h.n}.0", "").rpartition(" ")[2] if h and h.role != "bed" else ""
            key = f"kin.{where}.{j}"
            if names < 2 and folk == "human":
                while True:
                    back += 1
                    got = old_left[-back]
                    if got not in taken:
                        break
                taken.add(got)
                out[key] = got
                continue
            given, family = GIVEN[folk], FAMILIES[folk]
            d = _pick(seed, "kin name", where, j)
            called = family.index(ours) if ours in family and j % 3 != 2 else d // 7 % len(family)
            got = next(
                x for step in range(len(given) * len(family))
                if (x := f"{given[(d // 3 + step) % len(given)]} {family[(called + step // len(given)) % len(family)]}") not in taken
            )  # fmt: skip
            taken.add(got)
            out[key] = got
    return out


@functools.lru_cache(maxsize=65536)
def _kin_line(seed: int, key: str, empty: bool) -> str:
    where, folk, job = _kin_one(seed, key)
    j = int(key.rpartition(".")[2])
    turn = _pick(seed, "kin words", where) + j
    if empty:  # the house waits for its people: they get it ready, beside their own work
        bare = str(DATA["kin"]["bare"][turn % len(DATA["kin"]["bare"])])
        if is_goer(key) or _kin_role(where) in ("home", "bed") and _kin_group(seed, key) == "adult":
            return f"{TRADES[folk][job][2]}. {bare}"
        return bare
    if is_goer(key):
        words = DATA["kin"]["goer"]
        return str(words[turn % len(words)]).format(trade=TRADES[folk][job][1])
    role, group = _kin_role(where), _kin_group(seed, key)
    words = DATA["kin"][role][group]
    line = str(words[turn % len(words)])
    if group == "adult" and role in ("home", "bed"):  # their own trade, then who they are to the house
        return f"{TRADES[folk][job][2]}. {line}"
    return line


@functools.lru_cache(maxsize=65536)
def _kin_group(seed: int, key: str) -> str:
    """Whether a kin is a child, old, or of working age: by the house they are of, never by chance alone."""
    _, where, j = key.split(".", 2)
    if is_goer(key):
        return "adult"
    role, d = _kin_role(where), _pick(seed, "kin age", where, j)
    chances = {"home": (8, 2, 1), "shop": (10, 1, 1), "bed": (13, 1, 2), "place": (9, 0, 1)}[role]
    every, child, old = chances
    lines = DATA["kin"][role]
    if d % every < child and lines["child"]:
        return "child"
    if child <= d % every < child + old and lines["old"]:
        return "old"
    return "adult"


# ── who somebody is ──────────────────────────────────────────────────


@dataclass(frozen=True)
class Who:
    """Somebody, and where they belong: the building or place they live or work in, and in what way."""

    key: str
    home: str  # building or place id; "steps" for the citizens, where they have a room
    role: str  # worker, house, child, elder, noble, family, keeper, hand, lodger, kin, citizen, visitor
    n: int = -1  # the house's number, if it is a building
    i: int = 0  # the place in the house, or the kin's number
    floor: int | None = None


@functools.lru_cache(maxsize=65536)
def life_of(seed: int, key: str) -> tuple[str, int]:
    """How old somebody is: an age and years. From who they are alone, so it is the same wherever they
    move. Children are only ever the third or later of a home or a great house, or kin who say so."""
    folk = folk_of(seed, key)
    d = _pick(seed, "age", key)
    if key in skerry.PERSON:
        years = int(skerry.PERSON[key]["age"])
        spans = LIVES[folk]
        return next((AGES[k] for k in range(3, -1, -1) if years >= spans[k][0]), "child"), years
    stage: str
    if key.startswith("kin."):
        group = _kin_group(seed, key)
        stage = group if group != "adult" else ("young", "grown", "grown")[d % 3]
    else:
        n, i = _book_key(key)
        role = HOUSES[n].role if n >= 0 else ""
        if role in ("home", "noble") and i >= 2:
            stage = ("child", "child", "child", "old", "young")[d % 5]
        elif role == "noble" and i == 0:
            stage = ("grown", "old")[d % 2]
        elif n >= 0 and i == 0:
            stage = ("young", "grown", "grown", "grown", "old")[d % 5]
        else:
            stage = ("young", "young", "grown", "grown", "old")[d % 5]
    lo, hi = LIVES[folk][AGES.index(stage)]
    return stage, lo + (d // 5) % (hi - lo + 1)


@functools.lru_cache(maxsize=65536)
def build_of(seed: int, key: str) -> str:
    if key in skerry.PERSON:
        return str(skerry.PERSON[key]["build"])
    folk, d = folk_of(seed, key), _pick(seed, "build", key)
    weights = _BUILD[folk]
    at = d % sum(weights)
    for b, w in zip(BUILDS, weights, strict=True):
        at -= w
        if at < 0:
            return b
    return BUILDS[0]


def _role(seed: int, h: House, i: int, key: str) -> str:
    stage = life_of(seed, key)[0]
    if h.role == "home":
        if i == 0:
            return "worker"
        return {"child": "child", "old": "elder"}.get(stage, "house")
    if h.role == "noble":
        return "noble" if i == 0 else "child" if stage == "child" else "family"
    if h.role == "bed":
        return "lodger" if i else "keeper"
    return "keeper" if i == 0 else "hand"


def everybody(state: Mapping[str, Any]) -> Iterator[Who]:
    """All the people of the city now: the books', the kin, the citizens and the visitors."""
    t, seed = state["trade"], state["seed"]
    for h in HOUSES:
        for i, key in enumerate(trade.folk(t, h.n)):
            yield Who(key, h.id, _role(seed, h, i, key), h.n, i)
    for where in (*trade.HOUSE, *skerry.PLACE):
        yield from kins(state, where)
    for p in skerry.PEOPLE:
        yield Who(p["id"], "steps", "citizen")
    for who in state["where"]:
        yield Who(who, str(state["where"][who]), "visitor")


def kins(state: Mapping[str, Any], where: str) -> list[Who]:
    each, first, n = _per_floor(where), _reserved(where), trade.HOUSE[where].n if where in trade.HOUSE else -1
    out = []
    for key in kin_of(state, where):
        j = int(key.rpartition(".")[2])
        out.append(Who(key, where, "kin", n, j, 2 * (j - first) if j >= first else j // each))
    return out


# What a rank is worth, from a hand (0) to a great house (1): the page dresses them by it.
STANDING = {
    "noble": 1.0, "officer of the castle": 0.85, "in the city's service": 0.6, "master": 0.6,
    "elder of the house": 0.45, "of the household": 0.4, "journeyman": 0.4, "child of the house": 0.35,
    "hand": 0.25, "apprentice": 0.25, "labourer": 0.15, "lodger": 0.1, "visitor": 0.5,
}  # fmt: skip
# The plain word for who works in a kind of building, where it isn't "<kind> keeper".
_NOUN = {
    "Bakery": "baker", "Kitchen": "cook", "Shared kitchen": "cook", "Inn": "innkeeper", "Grocer": "grocer",
    "Laundry": "laundry washer", "Surgery": "doctor", "Hospital": "nurse", "Barber": "barber",
    "Hairdresser": "hairdresser", "Midwife": "midwife", "Forge": "smith", "Foundry": "founder",
    "Kiln": "potter", "Rope works": "rope maker", "Timber yard": "carpenter", "Workshop": "mechanic",
    "Mill": "miller", "Nursery": "grower", "Greenhouse": "grower", "Garden house": "gardener",
    "Rim watch": "rim watcher", "School": "teacher", "Library": "librarian", "Reading room": "librarian",
    "Archive": "archivist", "Guild hall": "guild teacher", "Guild tower": "guild teacher",
    "City office": "clerk", "Survey office": "surveyor", "Weigh house": "weigher", "Notary": "notary",
    "Bank": "banker", "Post office": "post carrier", "Parcel office": "parcel carrier",
    "Pigeon house": "pigeon keeper", "Bird tower": "bird keeper", "Bell tower": "bell ringer",
    "Clock tower": "clock keeper", "Whistle tower": "whistle blower", "Town crier": "town crier",
    "Wall tower": "wall guard", "Watch tower": "watchman", "City gate": "gate guard",
    "Watch house": "watchman", "Fire house": "fire warden", "Beacon": "beacon keeper",
    "Lighthouse": "lighthouse keeper", "Pump house": "pump engineer", "Water works": "pump engineer",
    "Store": "storekeeper", "Warehouse": "storekeeper", "Ice house": "storekeeper",
    "Shelter": "carer", "Rest house": "carer", "Almshouse": "carer", "Children's home": "carer",
}  # fmt: skip
_ODD = {
    "landing": "lift porter", "gardens": "terrace gardener", "station": "station hand",
    "cistern": "water carrier", "engine": "engine stoker", "cogworks": "cog sorter",
}  # fmt: skip


def _noun(h: House, keeper: bool) -> str:
    kind = h.kind
    if kind in _NOUN:
        return _NOUN[kind]
    low = kind.lower()
    if low.endswith(("maker", "mender", "smith", "wright", "folder", "teller", "seller")):
        return low
    if low.endswith(" shop"):
        return low.removesuffix(" shop") + (" seller" if keeper else " shop hand")
    return f"{low} keeper" if keeper else f"{low} hand"


def trade_of(state: Mapping[str, Any], who: Who) -> dict[str, Any]:
    """What somebody does for a living: ``trade``, a plain word (baker, lamplighter, scholar), ``work``,
    the same as a sentence, ``rank``, their standing in words, and ``standing`` from a hand (0) to a great
    house (1)."""
    t, seed = state["trade"], state["seed"]

    def made(noun: str, work: str, rank: str) -> dict[str, Any]:
        return {"trade": noun, "work": work, "rank": rank, "standing": STANDING[rank]}

    if who.role == "citizen":
        card = skerry.PERSON[who.key]
        rank = {"philippa": "noble", "ambrose": "officer of the castle"}.get(who.key, "in the city's service")
        return made(str(card["job"]).lower(), str(card["job"]), rank)
    if who.role == "visitor":
        return made("visitor", "Visits the city", "visitor")
    if who.role == "kin":
        _, folk, job = _kin_one(seed, who.key)
        stage = life_of(seed, who.key)[0]
        if stage == "child":
            return made("child", "Too young for a trade", "child of the house")
        if stage == "old" and _kin_role(who.home) != "place":
            return made("retired", "Has given up work", "elder of the house")
        rank = {"home": "of the household", "shop": "apprentice", "bed": "lodger", "place": "hand"}
        role = _kin_role(who.home)
        if role == "shop" and not is_goer(who.key):  # learns the trade of the house
            h = trade.HOUSE[who.home]
            return made(_noun(h, False), f"Helps at {h.name}, {_a(h.kind.lower())}", rank[role])
        if role == "place" and not is_goer(who.key):
            return made(f"{who.home} hand", f"Works at {name_of(who.home)}", rank[role])
        row = TRADES[folk][job]
        return made(row[1], row[2], rank[role] if not is_goer(who.key) else "journeyman")
    h = HOUSES[who.n]
    if who.role == "worker":
        job = t["rows"][h.n]["job"]
        if job < 0:
            return made("terrace gardener", "Works the garden terraces", "labourer")
        return made(_noun(HOUSES[job], False), f"Works at {HOUSES[job].name}, {_a(HOUSES[job].kind.lower())}", "hand")
    if who.role == "house":
        return made("householder", "Keeps the house", "of the household")
    if who.role == "child":
        return made("child", "Too young for a trade", "child of the house")
    if who.role == "elder":
        return made("retired", "Has given up work", "elder of the house")
    if who.role == "noble":
        return made("head of a great house", f"Head of {h.name}", "noble")
    if who.role == "family":
        return made("of a great house", f"Of {h.name}", "noble")
    if who.role == "lodger":
        odd = ("landing", "gardens", "station", "cistern", "engine", "cogworks")[_pick(seed, "odd", who.key) % 6]
        return made(_ODD[odd], f"Does odd work for the city at {name_of(odd)}", "lodger")
    if who.role == "keeper":
        return made(_noun(h, True), f"Keeps {h.name}, {_a(h.kind.lower())}", "master")
    return made(_noun(h, False), f"Works at {h.name}, {_a(h.kind.lower())}", "journeyman")


def _a(words: str) -> str:
    return ("an " if words[:1] in "aeiou" else "a ") + words


def card(state: Mapping[str, Any], who: Who) -> dict[str, Any]:
    """Who somebody is, for the page and an agent: never changes but for their trade."""
    seed = state["seed"]
    folk = folk_of(seed, who.key)
    called = name(state, who.key)
    stage, years = life_of(seed, who.key) if who.role != "visitor" else ("grown", 0)
    out = {
        "folk": folk, "life": stage,
        "build": build_of(seed, who.key) if who.role != "visitor" else "lean",
    } | trade_of(state, who)  # fmt: skip
    if years:
        out["age"] = years
    if who.role != "visitor":
        out["sex"] = _sex(state, who.key, called, folk)
    return out


def _sex(state: Mapping[str, Any], key: str, called: str, folk: str) -> str:
    if key in skerry.PERSON:
        return str(skerry.PERSON[key]["sex"])
    first = called.split(" ")[0]
    return sex_of(first, folk) if first in _GIVEN_SEX.get(folk, {}) or first in FIRST else "f"


# ── where somebody is, hour by hour ──────────────────────────────────


@dataclass(frozen=True)
class Slot:
    """An hour of somebody's: where they are (``""`` while out on an errand), what they do, and the way
    they walk in it: from, to, and the kind of errand (``KINDS``)."""

    at: str
    act: str
    walk: tuple[str, str, str] | None = None
    asleep: bool = False
    floor: int | None = None  # where in the building, when it isn't their own floor (a bed upstairs)


# What an errand is, in words that are true both ways: {a} where it begins, {b} where it goes.
# both: they come back in the same hour. Otherwise they stay where they went. like: the nearest of the codes the
# page's table of errands knows (``folk/errands-kinds.ts``), for how it is seen; props: what is seen carried there
# and back, in that table's words (``PROPS``). The words of the sentence are always these.
KINDS: dict[str, dict[str, Any]] = {
    "work": {"go": "Goes to work at {b}", "back": "", "out": "", "home": "", "both": False, "like": "work", "props": [None, None]},
    "home": {"go": "Goes home to {b}", "back": "", "out": "", "home": "", "both": False, "like": "home", "props": [None, None]},
    "from school": {"go": "Comes home to {b} from school at {a}", "back": "", "out": "a satchel", "home": "a satchel", "both": False, "like": "school", "props": ["satchel", "satchel"]},
    "school": {"go": "Goes to school at {b}", "back": "", "out": "a satchel", "home": "a satchel", "both": False, "like": "school", "props": ["satchel", "satchel"]},
    "visit": {"go": "Goes to see friends at {b}", "back": "", "out": "", "home": "", "both": False, "like": "visit", "props": [None, None]},
    "stroll": {"go": "Takes the air at {b}", "back": "Comes back from {b} to {a}", "out": "a stick", "home": "a stick", "both": True, "like": "visit", "props": [None, None]},
    "play": {"go": "Runs to play at {b}", "back": "Runs home from {b}", "out": "a ball", "home": "a ball", "both": True, "like": "visit", "props": [None, None]},
    "citizen": {"go": "Goes from {a} to {b}", "back": "", "out": "", "home": "", "both": False, "like": "visit", "props": [None, None]},
    "shop.meal": {"go": "Takes a basket from {a} to {b} for the household's food", "back": "Brings food home from {b} to {a}", "out": "an empty basket", "home": "a full basket", "both": True, "like": "shop.meal", "props": ["basket", "basket"]},
    "shop.ware": {"go": "Goes to {b} to buy something nice", "back": "Comes back from {b} with a parcel", "out": "a purse", "home": "a parcel", "both": True, "like": "shop.ware", "props": ["bag", "parcel"]},
    "shop.care": {"go": "Goes to {b} for a wash", "back": "Comes back clean from {b}", "out": "a towel", "home": "a towel", "both": True, "like": "shop.care", "props": ["towel", "towel"]},
    "shop.fix": {"go": "Takes something broken to {b}", "back": "Brings it back mended from {b}", "out": "something broken", "home": "something mended", "both": True, "like": "shop.fix", "props": ["box", "box"]},
    "shop.fun": {"go": "Goes to {b} for an hour's fun", "back": "Comes back from {b} to {a}", "out": "", "home": "", "both": True, "like": "shop.fun", "props": [None, None]},
    "aid": {"go": "Goes to {b} for a free meal", "back": "Comes back fed from {b}", "out": "", "home": "", "both": True, "like": "shop.meal", "props": [None, None]},
    "deliver": {"go": "Carries what {a} made to the city's stores at {b}", "back": "Comes back from {b} with an empty barrow", "out": "a loaded barrow", "home": "an empty barrow", "both": True, "like": "deliver", "props": ["barrow", "barrow"]},
    "fetch": {"go": "Goes to the stores at {b} for crates of food", "back": "Brings crates from {b} to the kitchen at {a}", "out": "an empty handcart", "home": "crates of food", "both": True, "like": "fetch", "props": ["barrow", "crate"]},
    "accounts": {"go": "Takes the accounts to {b}", "back": "Comes back from {b} with the household's purse", "out": "a ledger", "home": "a ledger and a purse", "both": True, "like": "post", "props": ["book", "bag"]},
    "parcel": {"go": "Takes a parcel from {a} to {b}", "back": "Comes back to {a} with the money for it", "out": "a parcel", "home": "a purse", "both": True, "like": "post", "props": ["parcel", "bag"]},
    "call": {"go": "Calls on somebody at {b} who couldn't come to {a}", "back": "Comes back to {a} from {b}", "out": "a bag", "home": "a bag", "both": True, "like": "visit", "props": ["bag", "bag"]},
    "notices": {"go": "Puts up notices of the next show, from {a} to {b}", "back": "Comes back to {a} with the paste pot empty", "out": "notices and a paste pot", "home": "an empty paste pot", "both": True, "like": "post", "props": ["scroll", "jar"]},
    "collect": {"go": "Fetches something broken from {b}", "back": "Brings it to {a} to be mended", "out": "an empty box", "home": "something broken in a box", "both": True, "like": "shop.fix", "props": ["box", "box"]},
    "walk": {"go": "Takes an evening walk to {b}", "back": "Walks home to {a} from {b}", "out": "", "home": "", "both": True, "like": "visit", "props": [None, None]},
    "friends": {"go": "Goes to see friends at {b}", "back": "Comes home to {a} from friends at {b}", "out": "a jar of jam", "home": "an empty jar", "both": True, "like": "visit", "props": ["jar", "jar"]},
    "concert": {"go": "Goes to hear the music at {b}", "back": "Comes home from {b}, humming", "out": "", "home": "", "both": True, "like": "shop.fun", "props": [None, None]},
    "dance": {"go": "Goes dancing at {b}", "back": "Comes home from {b}, tired and happy", "out": "", "home": "", "both": True, "like": "shop.fun", "props": [None, None]},
    "supper": {"go": "Goes out to supper at {b}", "back": "Comes home to {a} after supper at {b}", "out": "", "home": "", "both": True, "like": "shop.meal", "props": [None, None]},
    "bath": {"go": "Goes for an evening bath at {b}", "back": "Comes home clean from {b}", "out": "a towel", "home": "a towel", "both": True, "like": "shop.care", "props": ["towel", "towel"]},
    "letter": {"go": "Takes a letter to the post at {b}", "back": "Comes home to {a} from {b} with the house's letters", "out": "a letter", "home": "the house's letters", "both": True, "like": "post", "props": ["letter", "letter"]},
    "cafe": {"go": "Goes from {a} to {b} for a bite and a talk", "back": "Comes home to {a} from {b}", "out": "", "home": "", "both": True, "like": "shop.meal", "props": [None, None]},
    "greet": {"go": "Goes to {b} to meet whoever comes up with the lift", "back": "Comes home to {a} from {b}", "out": "", "home": "", "both": True, "like": "visit", "props": [None, None]},
    "train": {"go": "Goes to {b} to see the Thunderfoot come in", "back": "Comes home to {a} from {b}", "out": "", "home": "", "both": True, "like": "visit", "props": [None, None]},
    "petition": {"go": "Takes a petition to {b}", "back": "Comes home to {a} with an answer, or none", "out": "a petition", "home": "a reply", "both": True, "like": "post", "props": ["scroll", "letter"]},
    "guards": {"go": "Goes to watch the guard change at {b}", "back": "Comes home to {a} from {b}", "out": "", "home": "", "both": True, "like": "visit", "props": [None, None]},
    "courting": {"go": "Walks out with a sweetheart to {b}", "back": "Walks home to {a} from {b}, slowly", "out": "", "home": "", "both": True, "like": "visit", "props": [None, None]},
    "picking": {"go": "Goes to help plant and pick at {b}", "back": "Comes home from {b} with a share of what was picked", "out": "a trowel", "home": "a basket of greens", "both": True, "like": "visit", "props": ["shovel", "basket"]},
    "picnic": {"go": "Takes a picnic to {b}", "back": "Comes home to {a} with an empty basket", "out": "a picnic basket", "home": "an empty basket", "both": True, "like": "visit", "props": ["basket", "basket"]},
    "stalls": {"go": "Goes to the stalls at {b}", "back": "Comes home from {b} with a find", "out": "a purse", "home": "a small find", "both": True, "like": "market", "props": ["bag", "parcel"]},
    "listen": {"go": "Goes to hear the band at {b}", "back": "Comes home from {b}, humming", "out": "", "home": "", "both": True, "like": "shop.fun", "props": [None, None]},
    "planets": {"go": "Goes to watch the planets turn at {b}", "back": "Comes home to {a} from {b}", "out": "", "home": "", "both": True, "like": "visit", "props": [None, None]},
    "look": {"go": "Goes to see what is going on at {b}", "back": "Comes home to {a} from {b}", "out": "", "home": "", "both": True, "like": "visit", "props": [None, None]},
    "browse": {"go": "Goes to look round {b}", "back": "Comes home from {b} with a small parcel", "out": "a purse", "home": "a small parcel", "both": True, "like": "shop.ware", "props": ["bag", "parcel"]},
    "tea": {"go": "Goes to {b} for a cup and the news", "back": "Comes home to {a} from {b}", "out": "", "home": "", "both": True, "like": "shop.fun", "props": [None, None]},
    "lunch": {"go": "Goes from {a} to {b} for lunch", "back": "Goes back to work at {a} after lunch", "out": "", "home": "", "both": True, "like": "shop.meal", "props": [None, None]},
    "lift": {"go": "Takes wares from {a} to the goods lift at {b}", "back": "Comes back from {b} with the lift's silver", "out": "a crate of wares", "home": "a purse of snippbits", "both": True, "like": "lift", "props": ["crate", "bag"]},
    "rent": {"go": "Goes to {b} for the rent", "back": "Comes back from {b} with the rent", "out": "a ledger", "home": "a ledger and a purse", "both": True, "like": "visit", "props": ["book", "book"]},
    "round": {"go": "Walks the watch from {a} to {b}", "back": "Walks the watch back from {b} to {a}", "out": "a lantern", "home": "a lantern", "both": True, "like": "round", "props": ["lantern", "lantern"]},
    "post": {"go": "Carries the post from {a} to {b}", "back": "Comes back to {a} with letters to send", "out": "a bag of letters", "home": "letters to send", "both": True, "like": "post", "props": ["letter", "letter"]},
    "message": {"go": "Carries a message from {a} to {b}", "back": "Brings the answer back from {b}", "out": "a sealed letter", "home": "an answer", "both": True, "like": "post", "props": ["letter", "letter"]},
    "lamps": {"go": "Lights the street lamps on the way from {a} to {b}", "back": "Comes back to {a} past the lit lamps", "out": "a lighting pole and oil", "home": "an empty oil can", "both": True, "like": "lamps", "props": ["lamp_pole", "oil_can"]},
    "windows": {"go": "Flies to {b} to polish its high windows", "back": "Comes back from {b} with a damp cloth", "out": "a cloth and a pail", "home": "a damp cloth", "both": True, "like": "water", "props": ["bucket", "rag"]},
    "gutters": {"go": "Flies to {b} to mend its gutter", "back": "Comes back from {b}", "out": "a bag of tools", "home": "a bag of tools", "both": True, "like": "work", "props": ["hammer", "hammer"]},
    "blossoms": {"go": "Tends the blossoms at {b}", "back": "Comes back from {b} smelling of flowers", "out": "a watering thimble", "home": "a watering thimble", "both": True, "like": "water", "props": ["watering_can", "watering_can"]},
    "pollen": {"go": "Carries pollen to the beds at {b}", "back": "Comes back from {b} dusted with pollen", "out": "a pouch of pollen", "home": "an empty pouch", "both": True, "like": "post", "props": ["bag", "bag"]},
    "dew": {"go": "Catches dew on the way to {b}", "back": "Comes back from {b}, the dew delivered", "out": "a glass flask", "home": "an empty flask", "both": True, "like": "water", "props": ["dew_flask", "dew_flask"]},
    "seeds": {"go": "Takes sorted seeds to {b}", "back": "Comes back from {b} with seeds to sort", "out": "a box of seeds", "home": "a box of seeds", "both": True, "like": "deliver", "props": ["box", "box"]},
    "orrery": {"go": "Goes to {b} to tend the planets", "back": "Comes back from {b}", "out": "a soft brush", "home": "a soft brush", "both": True, "like": "work", "props": ["rag", "rag"]},
    "charts": {"go": "Takes star charts to {b}", "back": "Comes back from {b} with the night's sums", "out": "rolled charts", "home": "sheets of sums", "both": True, "like": "post", "props": ["scroll", "scroll"]},
    "music": {"go": "Goes to play the harp at {b}", "back": "Comes back from {b}", "out": "a harp", "home": "a harp", "both": True, "like": "shop.fun", "props": ["harp", "harp"]},
    "glass": {"go": "Takes new glass to {b}", "back": "Comes back from {b} with broken glass to melt", "out": "glass in straw", "home": "a box of shards", "both": True, "like": "deliver", "props": ["glass_pane", "box"]},
    "books": {"go": "Takes mended books back to {b}", "back": "Comes back from {b} with torn books", "out": "a stack of books", "home": "torn books", "both": True, "like": "deliver", "props": ["books", "books"]},
    "teach": {"go": "Goes to teach at {b}", "back": "Comes back from {b} with copybooks to mark", "out": "a slate", "home": "copybooks", "both": True, "like": "school", "props": ["chalk", "books"]},
    "maps": {"go": "Takes a map to {b}", "back": "Comes back from {b} with the measurements", "out": "a rolled map", "home": "notes", "both": True, "like": "post", "props": ["scroll", "scroll"]},
    "law": {"go": "Goes to {b} to settle a contract", "back": "Comes back from {b} with signed papers", "out": "papers", "home": "signed papers", "both": True, "like": "post", "props": ["scroll", "scroll"]},
    "lenses": {"go": "Takes ground lenses to {b}", "back": "Comes back from {b} with glass to grind", "out": "a box of lenses", "home": "raw glass", "both": True, "like": "deliver", "props": ["box", "box"]},
    "choir": {"go": "Goes to sing at {b}", "back": "Comes back from {b}, humming", "out": "a songbook", "home": "a songbook", "both": True, "like": "shop.fun", "props": ["book", "book"]},
    "silk": {"go": "Takes woven silk to {b}", "back": "Comes back from {b} with thread", "out": "a bolt of silk", "home": "spools of thread", "both": True, "like": "deliver", "props": ["bundle", "thread"]},
    "garden": {"go": "Goes to tend the gardens at {b}", "back": "Comes back from {b} with cuttings", "out": "shears", "home": "cuttings", "both": True, "like": "water", "props": ["pruners", "seedlings"]},
    "bread": {"go": "Goes to bake at {b} before dawn", "back": "Brings warm loaves home from {b}", "out": "an apron", "home": "warm loaves", "both": True, "like": "fetch", "props": [None, "bread"]},
    "shoes": {"go": "Takes mended shoes to {b}", "back": "Comes back from {b} with worn ones", "out": "a pair of mended boots", "home": "worn shoes", "both": True, "like": "shop.fix", "props": ["shoes", "shoes"]},
    "market": {"go": "Takes goods to sell at {b}", "back": "Comes back from {b} with what didn't sell", "out": "a tray of goods", "home": "a lighter tray", "both": True, "like": "market", "props": ["tray", "tray"]},
    "cart": {"go": "Pulls a handcart from {a} to {b}", "back": "Pulls it back empty from {b}", "out": "a loaded handcart", "home": "an empty handcart", "both": True, "like": "deliver", "props": ["barrow", "barrow"]},
    "trains": {"go": "Goes to scrub the carriages at {b}", "back": "Comes back from {b} with wet sleeves", "out": "a bucket and brush", "home": "a bucket and brush", "both": True, "like": "water", "props": ["bucket", "bucket"]},
    "sweep": {"go": "Goes to sweep the chimney of {b}", "back": "Comes back from {b} black with soot", "out": "brushes on a pole", "home": "a sack of soot", "both": True, "like": "work", "props": ["broom", "sack"]},
    "engine": {"go": "Goes to feed the fires at {b}", "back": "Comes back from {b}", "out": "a coal shovel", "home": "a coal shovel", "both": True, "like": "work", "props": ["shovel", "shovel"]},
    "wash": {"go": "Takes washing to {b}", "back": "Brings clean linen back from {b}", "out": "a bundle of washing", "home": "folded linen", "both": True, "like": "shop.care", "props": ["bundle", "bundle"]},
    "water": {"go": "Fetches water at {b}", "back": "Carries water home from {b}", "out": "empty buckets", "home": "full buckets", "both": True, "like": "water", "props": ["bucket", "bucket"]},
    "mend": {"go": "Goes to mend the steps by {b}", "back": "Comes back from {b} with the tools", "out": "a bag of tools", "home": "a bag of tools", "both": True, "like": "work", "props": ["hammer", "hammer"]},
}  # fmt: skip


@functools.lru_cache(maxsize=8192)
def _near(where: str, role: str) -> tuple[str, ...]:
    """The six nearest buildings of a role, or the place itself."""
    if role in skerry.PLACE:
        return (role,)
    h = trade.HOUSE.get(where)
    x, z = (h.x, h.z) if h else days.SPOTS[where][:2]
    those = [o for o in HOUSES if o.role == role and o.id != where] or [o for o in HOUSES if o.role == "home" and o.id != where]
    return tuple(o.id for o in sorted(those, key=lambda o: ((o.x - x) ** 2 + (o.z - z) ** 2, o.n))[:6])


def _one_of(seed: int, where: str, role: str, *why: Any) -> str:
    near = _near(where, role)
    return near[_pick(seed, "to", *why) % len(near)]


def _outing_hour(seed: int, n: int, day: int) -> int:
    """The hour a household goes out, as the trade has it (``skerry_trade.hour``)."""
    return 9 + trade._pick(seed, "out", n, day) % 11


def _goes_out(s: Mapping[str, Any], h: House) -> str:
    """Who of a household goes out at its hour: not the one at work, nor one who carries for the trade
    then, if there is anybody else."""
    t, seed = s["trade"], s["seed"]
    keys = trade.folk(t, h.n)
    busy = _errand(s, h, s["hour"] % 24)
    for i, key in enumerate(keys):
        if i and life_of(seed, key)[0] != "child" and key != busy[0]:
            return key
    return keys[0] if keys and keys[0] != busy[0] else ""


def _errand(s: Mapping[str, Any], house: House, h: int) -> tuple[str, str, str]:
    """Who of a business carries for it this hour, where to and why, as the books have it: what the makers
    bring to the stores, what a kitchen fetches, wares for the goods lift, the watch and the post."""
    t, seed = s["trade"], s["seed"]
    row = t["rows"][house.n]
    keys = trade.folk(t, house.n)
    if not row["on"] or not keys or house.role in ("home", "noble", "bed"):
        return "", "", ""
    runner = keys[1] if len(keys) > 1 else keys[0]
    if folk_of(seed, runner) == "fairy":  # crates and barrows go to somebody bigger, if the house has one
        runner = next((k for k in [*keys[1:], keys[0]] if folk_of(seed, k) != "fairy"), runner)
    if h in _make_hours(house) and house.role in ("grow", "mill", "make", "catch"):
        return runner, _store(seed, house), "deliver"
    if h in _make_hours(house) and house.role == "meal":
        return runner, _store(seed, house), "fetch"
    if house.n in _lifted(s, h):
        return runner, "landing", "lift"
    if house.role == "guard" and h % 2 == house.n % 2:
        return runner, _one_of(seed, house.id, "guard", house.n, h), "round"
    if house.role == "call" and h in (10, 14, 16) and house.kind in POST_HOUSES:
        return runner, _one_of(seed, house.id, "home", house.n, s["hour"]), "post"
    return "", "", ""


def _shop_for(state: Mapping[str, Any], h: House, hour: int) -> tuple[str, str]:
    """Where a household's outing goes, as the trade would send it now (``skerry_trade.shop``)."""
    t, seed = state["trade"], state["seed"]
    n = trade.shop(t, h.n, "meal", hour, seed, wide=12)
    if n >= 0:
        return trade.HOUSES[n].id, "shop.meal"
    row = t["rows"][h.n]
    for role in ("care", "fix", "fun", "ware"):
        if role == "care" and row["wash"] < 2 or role == "fix" and row["w"] < 45:
            continue
        n = trade.shop(t, h.n, role, hour, seed, wide=24)
        if n >= 0:
            return trade.HOUSES[n].id, f"shop.{role}"
    return _one_of(seed, h.id, "aid", h.n, hour), "aid"


def _store(seed: int, h: House) -> str:
    return _one_of(seed, h.id, "store", h.n)


def _make_hours(h: House) -> tuple[int, int]:
    start = max(7, h.opens) + h.n % 2
    return start, start + 5


def _lifted(state: Mapping[str, Any], hour: int) -> set[int]:
    """The ware shops that send something down the goods lift this hour, as ``skerry_trade._lift`` picks
    them, from what they have now."""
    if not 9 <= hour % 24 < 18:
        return set()
    t = state["trade"]
    ok = state.get("engine", 99) >= skerry.LIFTS and not state.get("rough")
    most = (7 + 2 * t["levels"]["lift"]) if ok else 2
    those = trade._BY["ware"]
    start = trade._pick(state["seed"], "lift", state["hour"] // 24 * 24 + hour % 24) % len(those)
    out: set[int] = set()
    for i in range(len(those)):
        if len(out) >= most:
            break
        h = those[(start + i) % len(those)]
        row = t["rows"][h.n]
        if row["on"] and row["g"] >= 4:
            out.add(h.n)
    return out


# An evening out: a show, supper at a kitchen, a cup at a tea room, a walk, or friends.
_EVENINGS = (
    ("fun", "shop.fun"), ("tavern", "cafe"), ("tea", "tea"), ("square", "walk"), ("home", "friends"),
    ("square", "look"), ("square", "dance"), ("tavern", "supper"), ("square", "listen"), ("square", "stalls"),
    ("tavern", "concert"), ("call", "letter"), ("square", "train"),
)  # fmt: skip


def _evening_out(seed: int, home: str, key: str, day: int) -> tuple[str, str, str]:
    role, kind = _EVENINGS[_pick(seed, "evening what", key, day) % len(_EVENINGS)]
    if role == "tea":
        near = _tea_near(home)
        role = near[_pick(seed, "tea", key, day) % len(near)] if near else "teapot"
    if role == "square":  # to one of the squares, for what is on there in the evening
        role = SQUARE_PICK[_pick(seed, "walk to", key, day) % len(SQUARE_PICK)]
        kind = EVENING_AT[role] if _pick(seed, "evening kind", key, day) % 2 else kind
    if role == "tavern":  # supper out: at an inn or a tavern, where the company is
        near = _taverns(home)
        return home, near[_pick(seed, "tavern", key, day) % len(near)], kind
    to = _one_of(seed, home, role, key, day, "evening")
    return home, to, kind


# Evenings out where one stays the hour and is listed there: shows, suppers, cups, concerts, dances, baths, walks.
_STAYS = frozenset(
    ("shop.fun", "cafe", "tea", "concert", "dance", "supper", "bath", "walk", "listen", "stalls", "look", "guards",
     "courting", "train", "planets")
)  # fmt: skip


@functools.lru_cache(maxsize=1024)
def _taverns(where: str) -> tuple[str, ...]:
    """The two nearest inns, taverns and late kitchens: where one has supper out."""
    h = trade.HOUSE.get(where)
    x, z = (h.x, h.z) if h else days.SPOTS[where][:2]
    those = [o for o in HOUSES if o.role == "meal" and (o.shuts > 24 or o.kind in ("Inn", "Tavern"))]
    return tuple(o.id for o in sorted(those, key=lambda o: ((o.x - x) ** 2 + (o.z - z) ** 2, o.n))[:2])


def _out_for_the_evening(seed: int, home: str, key: str, day: int) -> Slot:
    walk = _evening_out(seed, home, key, day)
    if walk[2] in _STAYS:
        return Slot(walk[1], "shop", walk, False, main_floor(walk[1]))
    return Slot("", "out", walk)


def _friend(seed: int, h_id: str, key: str, day: int) -> str:
    return _one_of(seed, h_id, "home", key, day, "friend")


def _at_hour(state: Mapping[str, Any], hour: int) -> dict[str, Any]:
    """The city at another hour of the same day, for who is where. Its books are those of now."""
    s = dict(state)
    s["hour"] = state["hour"] // 24 * 24 + hour % 24
    return s


def slot(state: Mapping[str, Any], who: Who, hour: int | None = None) -> Slot:
    """Where somebody is in an hour of today, what they do and the way they walk then. From the books,
    the citizens' days and the hour, never by chance: the same city gives the same answer."""
    s = state if hour is None else _at_hour(state, hour)
    h, seed, day, t = s["hour"] % 24, s["seed"], s["hour"] // 24, s["trade"]
    home = who.home
    if who.role == "citizen":
        at = skerry.where_is(s, who.key)
        was = skerry.citizen_at(who.key, s["hour"] - 1)  # their card: where they were is not kept
        walk = (was, at, "citizen") if was != at else None
        card = skerry.PERSON[who.key]
        asleep = at == "steps" and not walk and not card["start"] - 1 <= h < card["end"] + 2
        return Slot(at, "sleep" if asleep else "citizen", walk, asleep)
    if who.role == "visitor":
        return Slot(home, "visit")
    if who.role == "kin":
        return _kin_slot(s, who, h, seed, day)
    house = HOUSES[who.n]
    out_hour = _outing_hour(seed, house.n, day)
    if h == out_hour and who.key == _goes_out(s, house):
        to, kind = _shop_for(s, house, s["hour"])
        job = t["rows"][house.n]["job"]
        start = (HOUSES[job].id if job >= 0 else "gardens") if who.role == "worker" else home
        return Slot("", "out", (start, to, kind))
    if who.role == "worker":
        job = t["rows"][house.n]["job"]
        at = HOUSES[job].id if job >= 0 else "gardens"
        start = DAY.start + _pick(seed, "starts", who.key) % 2  # half begin at seven, half at eight
        if h in DAY and h < start:
            return Slot(home, "eat")
        if h in DAY:
            lunch = 11 + _pick(seed, "lunch", who.key) % 4
            if h == lunch and _pick(seed, "eats out", who.key, day) % 3:
                return Slot("", "out", (at, _one_of(seed, at, "meal", who.key, day), "lunch"))
            walk = (home, at, "work") if h == start else None
            return Slot(at, "eat" if h == lunch else "work", walk)
        if h == DAY.stop:
            return Slot(home, "eat", (at, home, "home"))
        return _evening(seed, who, h, day, sleep_at=22)
    if who.role in ("house", "elder"):
        if who.role == "elder" and h == 10 and _pick(seed, "stroll", who.key, day) % 2 == 0:
            to = ("tree", "teapot", "baths", "gardens", "court")[_pick(seed, "where", who.key, day) % 5]
            return Slot("", "out", (home, to, "stroll"))
        if h == 16 and who.role == "house" and _pick(seed, "call", who.key, day) % 3 == 0:
            return Slot("", "out", (home, _friend(seed, home, who.key, day), "stroll"))
        if h == 20 and who.role == "house" and _pick(seed, "evening", who.key, day) % 3:
            return Slot("", "out", _evening_out(seed, home, who.key, day))
        return _at_home(who, h, sleep_at=21 if who.role == "elder" else 22)
    if who.role == "child":
        out = 13 + _pick(seed, "school out", who.key) % 2
        if 9 <= h < out:
            school = _school(seed, home, who.key)
            return Slot(school, "learn", (home, school, "school") if h == 9 else None, False, _lesson(seed, school, who.key))
        if h == out:
            school = _school(seed, home, who.key)
            return Slot(home, "home", (school, home, "from school"))
        if h == 15 and _pick(seed, "play", who.key, day) % 2 == 0:
            return Slot("", "out", (home, _friend(seed, home, who.key, day), "play"))
        return _at_home(who, h, sleep_at=20)
    if who.role == "noble":
        if h == 11:
            owned = [o.id for o in HOUSES if LANDLORD[o.n] == house.n and o.role in trade.TRADES]
            if owned:
                return Slot("", "out", (home, owned[_pick(seed, "rent", day) % len(owned)], "rent"))
        return _at_home(who, h, sleep_at=23, wake=8)
    if who.role == "family":
        to = ("court", "orrery", "ninefold", "gardens", "seedhouse", "teapot")[_pick(seed, "goes", who.key, day) % 6]
        if who.i % 2 and 10 <= h < 17:
            return Slot(to, "visit", (home, to, "visit") if h == 10 else None)
        if who.i % 2 and h == 17:
            return Slot(home, "home", (to, home, "home"))
        return _at_home(who, h, sleep_at=23, wake=8)
    if who.role == "lodger":
        to = ("landing", "gardens", "station", "cistern", "engine", "cogworks")[_pick(seed, "odd", who.key) % 6]
        if 9 <= h < 17:
            return Slot(to, "work", (home, to, "work") if h == 9 else None)
        if h == 17:
            return Slot(home, "home", (to, home, "home"))
        if h == 20 and _pick(seed, "evening", who.key, day) % 2 == 0:  # an evening out, half of them
            return Slot("", "out", _evening_out(seed, home, who.key, day))
        return _at_home(who, h, sleep_at=22)
    return _trade_slot(s, who, house, h, seed)


def _evening(seed: int, who: Who, h: int, day: int, sleep_at: int) -> Slot:
    """After supper: one evening in three with friends from 20 to 22, otherwise at home."""
    if _pick(seed, "visit", who.key, day) % 3 == 0 and h in (20, 21, 22):
        friend = _friend(seed, who.home, who.key, day)
        if h == 20:
            return Slot(friend, "visit", (who.home, friend, "visit"))
        if h == 21:
            return Slot(friend, "visit")
        return Slot(who.home, "rest", (friend, who.home, "home"))
    return _at_home(who, h, sleep_at=sleep_at)


def _meal(key: str, h: int) -> bool:
    """Whether it is one of somebody's three meals: breakfast at 6 or 7, lunch at 11, 12, 13 or 14, supper
    at 18 or 19. Never more than a quarter at lunch at once."""
    d = _pick(0, "meals", key)
    return h in (6 + d % 2, 11 + d // 2 % 4, 18 + d // 8 % 2)


def _at_home(who: Who, h: int, sleep_at: int, wake: int = 6) -> Slot:
    if h >= sleep_at or h < wake:
        return Slot(who.home, "sleep", None, True)
    if h == wake and wake > 7 or _meal(who.key, h):
        return Slot(who.home, "eat")
    return Slot(who.home, {"child": "play", "elder": "rest"}.get(who.role, "house" if who.role == "house" else "rest"))


def _trade_slot(s: Mapping[str, Any], who: Who, house: House, h: int, seed: int) -> Slot:
    """Who keeps a business lives in it, and works there while it is open."""
    t, home = s["trade"], who.home
    row = t["rows"][house.n]
    runner, to, kind = _errand(s, house, h)
    if who.key == runner and to != home:
        return Slot("", "out", (home, to, kind))
    if house.role in ("guard", "aid"):  # by turns: the first by day, the others by night
        day_turn = 6 <= h < 18
        if day_turn == (who.i == 0):
            return Slot(home, "work")
        asleep = (h >= 22 or h < 6) if who.i == 0 else 9 <= h < 17
        return Slot(home, "sleep", None, True) if asleep else Slot(home, "rest")
    if row["on"] and trade.is_open(house, h):
        return Slot(home, "work")
    late = house.shuts > 24
    if (3 <= h < 10) if late else (h >= 23 or h < 6):
        return Slot(home, "sleep", None, True)
    return Slot(home, "eat" if _meal(who.key, h) else "rest")


def _kin_slot(s: Mapping[str, Any], who: Who, h: int, seed: int, day: int) -> Slot:
    """The kin are in, on their own floor. Some go out on their trade's errand once a day, never at 3, 8
    or 20. Those who work by night sleep by day."""
    _, folk, job = _kin_one(seed, who.key)
    _, _, _, kind, to, a, b = TRADES[folk][job]
    stage = life_of(seed, who.key)[0]
    if is_goer(who.key):
        return _goer_slot(s, who, h, seed, day, kind, to, a)
    role = _kin_role(who.home)
    if role == "shop":  # the errand of the house's own trade
        kind, to = SHOP_ERRANDS.get(trade.HOUSE[who.home].role, ("cart", "store"))
        if kind == "parcel" and who.i % 2:  # and the other half take wares down by the lift
            kind, to = "lift", "landing"
        if folk == "fairy" and kind in HEAVY:  # a fairy carries no handcart: letters or a message instead
            kind, to = ("message", "home") if who.i % 2 else ("post", "home")
        a, b = 10, 16
    elif role == "place":
        kind, to = PLACE_ERRANDS.get(who.home, ("message", "home"))
        if folk == "fairy" and kind in HEAVY:
            kind, to = ("message", "home") if who.i % 2 else ("windows", "home")
        a, b = 10, 16
    night = a < 4 and stage not in ("child", "old")  # the night watch, who are grown
    if stage not in ("child", "old") and _pick(seed, "kin day", who.key, day) % 5:
        for turn in range(2 if folk == "fairy" else 1):  # quick on the wing: twice a day
            hour = a + _pick(seed, "kin hour", who.key, day, turn) % (b - a + 1)
            if hour in QUIET:
                hour = hour + 1 if hour + 1 <= b else hour - 1
            if h == hour and h not in QUIET:
                dest = _one_of(seed, who.home, to, who.key, day, turn)
                if dest != who.home:
                    return Slot("", "out", (who.home, dest, kind))
    if stage == "child" and role in ("home", "bed") and 9 <= h <= 14 and _pick(seed, "school day", who.key, day) % 5 < 2:
        school = _school(seed, who.home, who.key)
        out = 13 + _pick(seed, "school out", who.key) % 2
        if h < out:
            return Slot(school, "learn", (who.home, school, "school") if h == 9 else None, False, _lesson(seed, school, who.key))
        if h == out:
            return Slot(who.home, "rest", (school, who.home, "from school"))
    if stage != "child" and role in ("home", "bed") and not night and h == 19 and _pick(seed, "kin evening", who.key, day) % 3 == 0:
        return _out_for_the_evening(seed, who.home, who.key, day)
    if stage != "child" and role in ("home", "bed") and (shop := _shopping(s, who, h, seed, day)):
        return Slot(shop[0], "shop", (who.home, shop[0], shop[1]), False, main_floor(shop[0]))
    sleep = (10 <= h < 17) if night else (h >= (21 if stage == "child" else 23) or h < (5 if a <= 6 else 6))
    turn = _nights(s, who.home, (s["hour"] + 2) // 24).get(who.key)
    if sleep and not night and turn is not None:
        floor, watch = turn
        if watch:  # their night to keep a floor without a bed
            return Slot(who.home, "night", None, False, floor)
        return Slot(who.home, "sleep", None, True, floor)
    if not night and not _bed_floors(s, who.home):
        # No bed in the whole house. When it is shut they sleep at the lodgings near by; when somebody has to
        # be in it they keep it by night and sleep there by day. They walk there and back.
        bed = _one_of(seed, who.home, "bed", who.key)
        n = (s["hour"] + 2) // 24
        d = _pick(seed, "lodging", who.key)
        if shut_at_night(s, who.home, n):
            leave, back = (21 if stage == "child" else 21 + d % 2), 6 + d // 2 % 2
            if h == leave:
                return Slot(bed, "home", (who.home, bed, "home"))
            if h > leave or h < back:
                return Slot(bed, "sleep", None, True)
            if h == back:
                return Slot(who.home, "eat", (bed, who.home, "work"))
        elif stage not in ("child", "old"):
            if h == 10:
                return Slot(bed, "home", (who.home, bed, "home"))
            if 10 < h < 16:
                return Slot(bed, "sleep", None, True)
            if h == 16:
                return Slot(who.home, "eat", (bed, who.home, "work"))
    if sleep and not has_bed(s, who.home, who.floor or 0):
        # No bed anywhere in the house, and somebody has to be in it: they keep it through the night
        return Slot(who.home, "rest" if night else "night")
    if sleep:
        return Slot(who.home, "sleep", None, True)
    if role in ("home", "bed") and not night:
        if _meal(who.key, h) and (room := _room_of(who.home, ("kitchen", "dining"))) is not None:
            return Slot(who.home, "eat", None, False, room)
        room = _room_of(who.home, ("sitting",)) if h in GATHER and stage != "child" else None
        if room is not None and (h == 16 or _pick(seed, "gathers", who.key, day) % 3):  # most of the house, not all of it
            return Slot(who.home, "gather", None, False, room)
    if turn is not None and turn[1] and 9 <= h < 13 and not night:  # who watched sleeps the morning off
        beds = _bed_floors(s, who.home)
        if beds:
            return Slot(who.home, "sleep", None, True, beds[_pick(seed, "day bed", who.key) % len(beds)])
    return Slot(who.home, "eat" if _meal(who.key, h) else "work" if stage not in ("child", "old") else "rest")


def _goer_slot(s: Mapping[str, Any], who: Who, h: int, seed: int, day: int, kind: str, to: str, a: int) -> Slot:
    """Who lives on a floor and works across the city: out to work in the morning and home in the evening,
    out for the evening one day in three (fairies who light the lamps every evening), and at 3 o'clock
    those whose work is before dawn (bakers, stokers, dew catchers, the watch)."""
    home = who.home
    at = _one_of(seed, home, to, who.key)  # where they work: always the same
    early = a <= 5
    turn = _nights(s, home, (s["hour"] + 2) // 24).get(who.key)
    bed = bool(turn) and not turn[1]
    up = turn[0] if turn else None
    if early:
        if h == 3:
            return Slot("", "out", (home, at, kind)) if at != home else Slot(home, "work")
        if 9 <= h < 16:
            return Slot(home, "sleep", None, True, up) if bed else Slot(home, "rest", None, False, up)
        if h >= 22 or h < 3:
            return Slot(home, "sleep", None, True, up) if bed else Slot(home, "night", None, False, up)
        return Slot(home, "eat" if h in (7, 19) else "work")
    start, end = 7 + _pick(seed, "goes", who.key) % 3, 17 + _pick(seed, "back", who.key) % 2
    if at != home and start < h < end and _meal(who.key, h) and h < 15 and _pick(seed, "lunch out", who.key, day) % 2:
        square = SQUARES[_pick(seed, "lunch where", who.key, day) % len(SQUARES)]
        if square != at:  # lunch at one of the squares, and whatever is on there
            return Slot("", "out", (at, square, AT_SQUARE[square]))
    if at != home and start <= h < end:
        return Slot(at, "work", (home, at, "work") if h == start else None)
    if at != home and h == end:
        return Slot(home, "eat", (at, home, "home"))
    if h == 20 and kind == "lamps":
        return Slot("", "out", (home, _one_of(seed, home, "home", who.key, day), "lamps"))
    if h == 20 and _pick(seed, "evening out", who.key, day) % 3:
        return _out_for_the_evening(seed, home, who.key, day)
    if h >= 23 or h < 6:
        return Slot(home, "sleep", None, True, up) if bed else Slot(home, "night", None, False, up)
    return Slot(home, "eat" if h in (6, 19) else "rest")


# What each floor is for, as the drawing has it (``floors.ts``; ``dev/high-skerry-floors.mjs`` writes it), and
# which of those have beds to sleep in.
FLOOR_KINDS: dict[str, list[str]] = load_data("skerry_floors")
BEDS = frozenset(("bedrooms", "dorm", "bunks", "nursery", "attic"))  # a cot in a playroom, a pallet under the roof
# In a home the kitchen has a settle bed and the sitting room and study a daybed, as old houses do.
HOME_BEDS = frozenset(("kitchen", "sitting", "study"))
_BED_MAIN = frozenset(("home", "bed", "aid"))  # whose main room has beds


def _bed_floors(state: Mapping[str, Any], where: str) -> list[int]:
    """The floors with a bed or a nest on them."""
    return [f for f, (b, n) in enumerate(places_to_sleep(state, where)) if b + n]


def _nights(state: Mapping[str, Any], where: str, night: int) -> dict[str, tuple[int, bool]]:
    """Who of a house's kin and goers sleeps on which floor that night, and who keeps watch (``True``).
    Nobody sleeps where there is no bed for them (a nest for a fairy), never more on a floor than it has; a
    floor with neither keeps two awake, taken by turns among the house's grown kin; every floor has two at
    3 o'clock, unless a rule shuts the building. Empty for a house with no bed or nest at all."""
    made = (state.get("made") or {}).get("houses", {}).get(where)
    closed = shut_at_night(state, where, night)
    h = trade.HOUSE.get(where)
    if h:
        living = [folk_of(state["seed"], k) for k in trade.folk(state["trade"], h.n)] if "trade" in state else []
    else:
        living = [str(p["folk"]) for p in skerry.PEOPLE] if where == "steps" else []
    lying = (sum(1 for f in living if f != "fairy"), sum(1 for f in living if f == "fairy"))
    return dict(_nights_of(state["seed"], where, night, json.dumps(made, sort_keys=True) if made else "", closed, lying))


FLOOR_AREAS: dict[str, list[int]] = load_data("skerry_floor_areas")  # square room units, from the page
BED_AREA, NEST_AREA = 10, 4  # room units a bed and a nest take, with the way to them


def places_to_sleep(state: Mapping[str, Any], where: str) -> list[list[int]]:
    """How many beds (for elves and humans) and nests (for fairies) each floor has: on a floor one sleeps on
    (``has_bed``), one bed for each 10 square units of it and a nest for each 4, at least two of each; none
    elsewhere. The page furnishes as many (``sky-rooms``): the rules say who sleeps where, so they say how
    many beds there are."""
    made = (state.get("made") or {}).get("houses", {}).get(where) or {}
    areas = FLOOR_AREAS.get(where, [])
    many = floors(where) + len(made.get("rooms") or [])
    out = []
    for f in range(many):
        area = areas[f] if f < len(areas) else (areas[-1] if areas else 60)  # an added room is as the floor under it
        out.append([max(2, area // BED_AREA), max(2, area // NEST_AREA)] if has_bed(state, where, f) else [0, 0])
    return out


@functools.lru_cache(maxsize=8192)
def _nights_of(
    seed: int, where: str, night: int, made: str, closed: bool, lying: tuple[int, int]
) -> tuple[tuple[str, tuple[int, bool]], ...]:
    state = {"seed": seed, "made": {"houses": {where: json.loads(made)}} if made else {}}
    room = places_to_sleep(state, where)
    if not any(b + n for b, n in room):
        return ()
    everybody = kins(state, where)
    fairy = {w.key: folk_of(seed, w.key) == "fairy" for w in everybody}
    # Those the books count sleep first, in the floors with the most room.
    left = [list(x) for x in room]
    for k, many in ((0, lying[0]), (1, lying[1])):
        for _ in range(many):
            f = max(range(len(left)), key=lambda f: (left[f][k], -f))
            if left[f][k]:
                left[f][k] -= 1
    out: dict[str, tuple[int, bool]] = {}
    # Goers whose work is before dawn are out at 3: they have a bed, but don't count among the floor's two.
    away = {w.key for w in everybody if is_goer(w.key) and TRADES[_kin_one(seed, w.key)[1]][_kin_one(seed, w.key)[2]][5] <= 5}

    def present(f: int) -> int:
        return sum(1 for k, (g, _) in out.items() if g == f and k not in away)

    def night_watch(w: Who) -> bool:  # the night watch is up anyway, on its own floor
        _, folk, job = _kin_one(seed, w.key)
        return not is_goer(w.key) and _kin_role(where) in ("home", "bed") and TRADES[folk][job][5] < 4

    for w in everybody:
        if _kin_group(seed, w.key) == "adult" and night_watch(w):
            out[w.key] = (w.floor or 0, True)
    bare = [f for f, (b, n) in enumerate(room) if not b + n]
    grown = [w for w in everybody if _kin_group(seed, w.key) == "adult" and w.key not in out and not is_goer(w.key)]
    seats = [] if closed else [f for f in bare for _ in range(max(0, 2 - present(f)))]
    start = night * len(seats) % len(grown) if seats and grown else 0
    for i, f in enumerate(seats[: len(grown)]):
        out[grown[(start + i) % len(grown)].key] = (f, True)
    # The rest sleep: on their own floor if there is a bed for them, else where there is one, the emptiest first.
    rest = [w for w in everybody if w.key not in out]
    for w in rest:
        k = 1 if fairy[w.key] else 0
        f = w.floor or 0
        if f < len(left) and left[f][k]:
            left[f][k] -= 1
            out[w.key] = (f, False)
    for w in rest:
        if w.key in out:
            continue
        k = 1 if fairy[w.key] else 0
        free = [f for f in range(len(left)) if left[f][k]]
        if free:
            f = min(free, key=lambda f: (present(f), f))
            left[f][k] -= 1
            out[w.key] = (f, False)
        else:  # no bed left for them in the house: they sit up on their own floor
            out[w.key] = (w.floor or 0, True)
    # A floor that came out with fewer than two gets somebody who sits up there with a book.
    if not closed:
        for f in range(len(room)):
            while present(f) < 2:
                spare = [k for k, (g, _) in out.items() if present(g) > 2 and k not in away]
                if not spare:
                    break
                k = max(spare, key=lambda k: (present(out[k][0]), k))
                was, asleep = out[k][0], not out[k][1]
                if asleep:
                    left[was][1 if fairy[k] else 0] += 1
                out[k] = (f, True)
    return tuple(out.items())


def shut_now(state: Mapping[str, Any], where: str) -> bool:
    """Whether a rule shuts it this hour: a business out of its hours or without a keeper, a place whose keeper
    is away. Then its floors needn't have two in (PEOPLE.md 6)."""
    h = trade.HOUSE.get(where)
    if h:
        if h.role in ("home", "noble", "bed", "guard", "aid"):
            return False
        row = state["trade"]["rows"][h.n]
        return not (row["on"] and trade.is_open(h, state["hour"] % 24))
    return bool(skerry.shut(state, where)) if where in skerry.KEEPER else False


def shut_at_night(state: Mapping[str, Any], where: str, night: int) -> bool:
    """Whether a rule shuts the building at 3 o'clock that night: a shop or a workplace out of its hours, or a
    place whose keeper isn't there. Homes, lodgings, great houses, the watch and the shelters never are. Nobody
    needs to sit up on the floors of a shut building."""
    h = trade.HOUSE.get(where)
    if h:
        if h.role in ("home", "noble", "bed", "guard", "aid"):
            return False
        return not trade.is_open(h, 3) or not state["trade"]["rows"][h.n]["on"] if "trade" in state else True
    if where not in skerry.KEEPER:
        return False
    s = {**state, "hour": night * 24 + 3}
    return bool(skerry.shut(s, where)) if "where" in state else False


def has_bed(state: Mapping[str, Any], where: str, floor: int) -> bool:
    """Whether somebody can sleep on that floor, also after it was furnished anew or added."""
    made = ((state.get("made") or {}).get("houses", {}).get(where) or {})
    born = FLOOR_KINDS.get(where, [])
    if floor < len(born):
        kind = ((made.get("floors") or {}).get(str(floor)) or (made.get("floors") or {}).get(floor) or {}).get("kind") or born[floor]
    else:
        rooms = made.get("rooms") or []
        kind = (rooms[floor - len(born)] or {}).get("kind", "landing") if floor - len(born) < len(rooms) else "landing"
    h = trade.HOUSE.get(where)
    role = h.role if h else where
    return (
        kind in BEDS
        or kind in HOME_BEDS and role == "home"
        or kind == "main" and (role in _BED_MAIN or where == "steps")
    )


def say(state: Mapping[str, Any], who: Who, sl: Slot) -> tuple[str, str]:
    """What somebody does, and why, in words written by code."""
    h = state["hour"] % 24
    work = trade_of(state, who)["work"]
    if sl.walk and sl.at == "":
        a, b = (name_of(x) for x in sl.walk[:2])
        why = _why_out(who, sl.walk[2], work)
        return KINDS[sl.walk[2]]["go"].format(a=a, b=b) + ".", why
    if sl.walk and sl.walk[2] in ("work", "home", "school", "from school", "visit", "citizen"):
        a, b = (name_of(x) for x in sl.walk[:2])
        return KINDS[sl.walk[2]]["go"].format(a=a, b=b) + ".", _why_walk(who, sl.walk[2], h)
    here = name_of(sl.at) if sl.at else "the streets"
    if sl.asleep:
        return "Asleep.", ("Walks the watch by night." if who.role == "kin" and "watch" in work else "It is night.")
    meal = "breakfast" if h < 11 else "lunch" if h < 16 else "supper"
    pick = _pick(0, "doing", who.key, state["hour"])
    evening = str(DATA["evenings"][pick % len(DATA["evenings"])])
    words = {
        "eat": (f"Has {meal}.", f"It is time for {meal}, and the others eat at their own hours."),
        "work": (_work_doing(state, who, sl, h, pick), f"{work}." if who.role != "kin" else _kin_why(state, who)),
        "rest": (f"{evening}.", "The work of the day is done." if h >= 17 else "Has the hour to themselves."),
        "house": (f"{DATA['chores'].get(str(h), 'Keeps the house')}.", "Somebody has to, while the others are at work."),
        "learn": (f"At school at {here}.", "Too young to work, so learns letters and sums."),
        "shop": (_shop_doing(sl, here, pick), "Has an hour for it today, and it is open."),
        "gather": (
            ("Plays cards with the family.", "Takes tea with the others.", "Listens to a story with the others.",
             "Sings with the family.", "Plays draughts by the fire.")[pick % 5],
            "The house sits together in the afternoon and the evening.",
        ),
        "play": (f"{DATA['play'][pick % len(DATA['play'])]}.", "Too young for work."),
        "visit": (f"Is at {here}.", "Spends the day out, as the great houses do." if who.role == "family" else "Visits the city."),
        "home": (f"At home at {here}.", "Back from the day."),
        "night": (_night_doing(who, here), "Nobody sleeps on this floor, which has no bed: its two keep it through the night."),
        "citizen": (f"Is at {here}.", f"{work}."),
    }
    return words.get(sl.act, (f"Is at {here}.", f"{work}."))


# What the kin of a business go out for, by its trade: where to, and the kind of errand.
SHOP_ERRANDS = {
    "meal": ("fetch", "store"), "ware": ("parcel", "home"), "care": ("call", "home"), "fun": ("notices", "home"),
    "fix": ("collect", "home"), "grow": ("deliver", "store"), "mill": ("deliver", "store"),
    "make": ("deliver", "store"), "catch": ("deliver", "store"), "store": ("cart", "store"),
    "guard": ("round", "guard"), "call": ("post", "home"), "learn": ("books", "learn"),
    "office": ("law", "home"), "aid": ("water", "pump"), "pump": ("water", "home"),
}  # fmt: skip
HEAVY = frozenset(("cart", "fetch", "deliver", "water", "lift", "engine"))  # too heavy for a fairy
# And those of the twenty places, by place: the work of that place takes them out.
PLACE_ERRANDS = {
    "landing": ("lift", "landing"), "gardens": ("garden", "gardens"), "kitchen": ("fetch", "store"),
    "station": ("trains", "station"), "orrery": ("charts", "learn"), "teapot": ("dew", "gardens"),
    "cistern": ("water", "home"), "engine": ("engine", "engine"), "cogworks": ("deliver", "store"),
    "seedhouse": ("seeds", "gardens"), "tree": ("blossoms", "gardens"), "baths": ("wash", "care"),
    "steamhouse": ("wash", "care"), "oddments": ("market", "landing"), "ninefold": ("fetch", "store"),
    "chandelier": ("fetch", "store"), "court": ("message", "noble"), "castle": ("message", "castle"),
    "windhouse": ("message", "castle"), "steps": ("water", "pump"),
}  # fmt: skip


# Where those at home go to buy, eat or sit for an hour, and stay it: shops by role, and the tea rooms
# among the places. Their customers fill the big rooms by day (review 8: about one in 12 square units).
SHOPS = (("meal", 3), ("ware", 3), ("care", 2), ("fun", 2), ("fix", 1))
TEA_ROOMS = ("teapot", "kitchen", "oddments", "baths", "ninefold")
# The squares where the crowd is thickest (PEOPLE.md 6): people go to look round them, by day and evening.
SQUARES = ("landing", "station", "castle", "gardens", "oddments", "court", "steps", "orrery")
NEAR_SQUARE = 90
SQUARE_PICK = SQUARES
# And in the evening: the late market, the guard changing, courting in the gardens, the band, a dance on the Steps.
EVENING_AT = {
    "landing": "look", "station": "train", "castle": "guards", "gardens": "courting", "oddments": "stalls",
    "court": "listen", "steps": "dance", "orrery": "planets",
}  # fmt: skip
# What one goes to a square for, by day.
AT_SQUARE = {
    "landing": "greet", "station": "train", "castle": "petition", "gardens": "picking", "oddments": "stalls",
    "court": "listen", "steps": "look", "orrery": "planets",
}  # fmt: skip
NEAR_TEA = 45  # units a home may be from a tea room for it to be theirs


def _shopping(s: Mapping[str, Any], who: Who, h: int, seed: int, day: int) -> tuple[str, str] | None:
    """Up to four hours a day a grown kin of a home or lodging spends in a shop, a tea room or a square, 9 to 18 and
    never at 3, 8 or 20, if one is open then."""
    if not 9 <= h <= 18 or h in QUIET:
        return None
    hours = {9 + _pick(seed, "shop hour", who.key, day, k) % 10 for k in range(5)}
    if h not in hours:
        return None
    d = _pick(seed, "shop what", who.key, day, h)
    if d % 2:  # to one of the squares: the market, the Landing, the station, the castle, the gardens ...
        square = SQUARE_PICK[d // 2 % len(SQUARE_PICK)]
        return square, AT_SQUARE[square]
    tea = _tea_near(who.home)
    if tea and d % 3 == 0:
        place = tea[d // 3 % len(tea)]
        return (place, "tea") if not skerry.shut(s, place) else None
    role = [r for r, n in SHOPS for _ in range(n)][d // 5 % 11]
    t = s["trade"]
    near = [x for x in _near(who.home, role) if _open_shop(t, x, h)]
    walk = {"meal": "cafe", "ware": "browse"}.get(role, f"shop.{role}")
    return (near[d // 55 % len(near)], walk) if near else None


def _open_shop(t: Mapping[str, Any], where: str, h: int) -> bool:
    house = trade.HOUSE[where]
    row = t["rows"][house.n]
    return bool(row["on"] and row["p"] and row["w"] < 90 and trade.is_open(house, h))


@functools.lru_cache(maxsize=1024)
def _tea_near(where: str) -> tuple[str, ...]:
    h = trade.HOUSE.get(where)
    if not h:
        return ()
    return tuple(p for p in TEA_ROOMS if (days.SPOTS[p][0] - h.x) ** 2 + (days.SPOTS[p][1] - h.z) ** 2 <= NEAR_TEA**2)


@functools.lru_cache(maxsize=1024)
def _squares_near(where: str) -> tuple[str, ...]:
    h = trade.HOUSE.get(where)
    if not h:
        return ()
    return tuple(p for p in SQUARES if (days.SPOTS[p][0] - h.x) ** 2 + (days.SPOTS[p][1] - h.z) ** 2 <= NEAR_SQUARE**2)


@functools.lru_cache(maxsize=1024)
def _comes_from(where: str) -> tuple[str, ...]:
    """The homes and lodgings whose people may come to a shop or tea room to buy or sit."""
    out = []
    for o in HOUSES:
        if o.role not in ("home", "bed", "noble"):
            continue
        there = where in skerry.PLACE and (where in _tea_near(o.id) or where in SQUARES)
        if there or (where in trade.HOUSE and any(where in _near(o.id, r) for r, _ in SHOPS)):
            out.append(o.id)
    return tuple(out)


GATHER = (16, 21)  # tea in the afternoon and the evening, together in the sitting room


@functools.lru_cache(maxsize=4096)
def _room_of(where: str, kinds: tuple[str, ...]) -> int | None:
    found = [i for i, k in enumerate(FLOOR_KINDS.get(where, [])) if k in kinds]
    return found[0] if found else None


@functools.lru_cache(maxsize=1024)
def _schools(where: str) -> tuple[str, ...]:
    """The three nearest houses of learning with a room for lessons (a classroom, a library, a gallery, a study)."""
    h = trade.HOUSE.get(where)
    x, z = (h.x, h.z) if h else days.SPOTS[where][:2]
    rooms = ("class", "library", "gallery", "study")
    those = [o for o in HOUSES if o.role == "learn" and any(k in rooms for k in FLOOR_KINDS.get(o.id, []))]
    return tuple(o.id for o in sorted(those, key=lambda o: ((o.x - x) ** 2 + (o.z - z) ** 2, o.n))[:3])


def _school(seed: int, home: str, key: str) -> str:
    near = _schools(home)
    return near[_pick(seed, "school", key) % len(near)] if near else _one_of(seed, home, "learn", key)


def _lesson(seed: int, school: str, key: str) -> int:
    """Which room of the school, so that each class is a group: the classroom, the library, the gallery."""
    rooms = [i for i, k in enumerate(FLOOR_KINDS.get(school, [])) if k in ("class", "library", "gallery", "study")]
    return rooms[_pick(seed, "lesson", key) % len(rooms)] if rooms else main_floor(school)


def class_floor(where: str) -> int | None:
    """Where the lessons are: its classroom, or its main room."""
    kinds = FLOOR_KINDS.get(where, [])
    return kinds.index("class") if "class" in kinds else main_floor(where)


def main_floor(where: str) -> int:
    """The floor its trade is known for, where those who come in are."""
    kinds = FLOOR_KINDS.get(where, [])
    return kinds.index("main") if "main" in kinds else 0


@functools.lru_cache(maxsize=1024)
def _pupils_from(where: str) -> tuple[str, ...]:
    """The homes and lodgings whose children may come to this school."""
    return tuple(o.id for o in HOUSES if o.role in ("home", "bed", "noble") and where in _schools(o.id))


def _pupils(state: Mapping[str, Any], where: str) -> list[dict[str, Any]]:
    """The children at lessons here this hour, the books' and the kin's, in their classrooms."""
    out = []
    t, seed = state["trade"], state["seed"]
    for home in _pupils_from(where):
        h = trade.HOUSE[home]
        those = [Who(k, home, _role(seed, h, i, k), h.n, i) for i, k in enumerate(trade.folk(t, h.n))]
        for who in [*those, *kins(state, home)]:
            if who.role not in ("child", "kin") or life_of(seed, who.key)[0] != "child":
                continue
            sl = slot(state, who)
            if sl.at == where and sl.act == "learn":
                words = f"Comes to lessons from {name_of(home)}."
                out.append(_person_of(state, who, where, "visits", words, home=home) | {"here": True})
    return out


def _customers(state: Mapping[str, Any], where: str) -> list[dict[str, Any]]:
    """Who came in from the homes near by this hour, to buy or sit."""
    out = []
    for home in _comes_from(where):
        for who in kins(state, home):
            sl = slot(state, who)
            if sl.at == where and sl.act == "shop":
                words = f"Came in from {name_of(home)} for an hour."
                out.append(_person_of(state, who, where, "visits", words, home=home) | {"here": True})
    return out


def _night_doing(who: Who, here: str) -> str:
    return {
        "home": "Sits up through the night and keeps the house safe.",
        "bed": "Sits up for the late guests.",
        "shop": f"Keeps watch over {here} through the night.",
    }.get(_kin_role(who.home), f"Keeps {here} through the night: the lamps, the doors, the fire.")


def _shop_doing(sl: Slot, here: str, pick: int) -> str:
    kind = {"cafe": "shop.meal", "browse": "shop.ware"}.get(sl.walk[2], sl.walk[2]) if sl.walk else ""
    if sl.at in SQUARES and kind == "look":
        return ("Looks at what came up with the lift.", "Watches the crowd.", "Haggles over something small.")[pick % 3] + f" At {here}."
    if sl.at in skerry.PLACE:
        return ("Sits with a cup and talks.", "Has a cup and reads the news sheet.", "Waits for a friend.")[pick % 3] + f" At {here}."
    return {
        "shop.meal": f"Buys food at {here}, and chats at the counter.",
        "shop.ware": f"Looks at everything at {here}, and buys one thing.",
        "shop.care": f"Is seen to at {here}.",
        "shop.fun": f"Watches the show at {here}.",
        "shop.fix": f"Waits at {here} while something is mended.",
    }.get(kind, f"Is in {here}.")


def _work_doing(state: Mapping[str, Any], who: Who, sl: Slot, h: int, pick: int) -> str:
    """What somebody at work does there: their own trade at home, a chore at its hour now and then, or the
    work of the house they are in."""
    at = trade.HOUSE.get(sl.at)
    if who.role == "kin" and _kin_role(who.home) in ("home", "bed") and not is_goer(who.key):
        if pick % 4 == 0 and str(h) in DATA["chores"]:
            return f"{DATA['chores'][str(h)]}."
        _, folk, job = _kin_one(state["seed"], who.key)
        return f"{DATA['at_home'][TRADES[folk][job][0]]}."
    role = at.role if at else "place"
    said = DATA["role_work"].get(role, "Works at {b}")
    return said.format(b=name_of(sl.at), goods=at.goods if at else "") + "."


def _kin_why(state: Mapping[str, Any], who: Who) -> str:
    row = trade.HOUSE.get(who.home)
    empty = bool(row) and not state["trade"]["rows"][row.n]["p"]
    return _kin_line(state["seed"], who.key, empty)


def _why_out(who: Who, kind: str, work: str) -> str:
    if kind.startswith("shop.") or kind == "aid":
        return "It is the household's hour to go out and buy what it needs."
    return {
        "deliver": "What is made goes to the city's stores, which pay for it.",
        "fetch": "The kitchen cooks from the city's stores.",
        "lift": "Wares go down to Snippville by the goods lift, for silver.",
        "rent": "The great house owns it, and takes its rent.",
        "stroll": "Has the hour free, and likes company.",
        "play": "School is over.",
        "round": "The watch walks the streets so that little breaks unseen.",
        "post": "The post goes round three times a day.",
    }.get(kind, f"{work}.")


def _why_walk(who: Who, kind: str, h: int) -> str:
    return {
        "work": "Work begins at seven.",
        "home": "School is over." if who.role == "child" else "The day's work is done.",
        "school": "School begins at nine.",
        "from school": "School is over.",
        "visit": "Friends eat and talk in the evening." if h >= 19 else "Spends the day out.",
        "citizen": "It is in their day.",
    }[kind]


def name_of(where: str) -> str:
    return str(trade.HOUSE[where].name if where in trade.HOUSE else skerry.PLACE[where]["name"])


# ── a building or place from the inside ──────────────────────────────


def _one(key: str, name_: str, tie: str, words: str, here: bool, **more: Any) -> dict[str, Any]:
    """``tie``: owns, keeps, works, lives or visits. ``here``: whether they are in there now."""
    return {"id": key, "name": name_, "tie": tie, "what": words, "here": here, **more}


def _person_of(state: Mapping[str, Any], who: Who, where: str, tie: str, words: str, **more: Any) -> dict[str, Any]:  # fmt: skip
    """One entry, with who they are and what they do now."""
    sl = slot(state, who)
    doing, why = say(state, who, sl)
    out = _one(who.key, name(state, who.key), tie, words, sl.at == where, **more) | card(state, who)
    out |= {"doing": doing, "why": why, "asleep": sl.asleep and sl.at == where}
    if sl.floor is not None or who.floor is not None:
        out["floor"] = sl.floor if sl.floor is not None else who.floor
    if who.role == "kin":
        out["kin"] = True
    return out


def head(t: Mapping[str, Any], seed: int, n: int, names: int = NAMES_NOW) -> str:
    """Who speaks for a building."""
    who = trade.folk(t, n)
    return _person(seed, who[0], names) if who else ""


def _staff(state: Mapping[str, Any], h: House) -> list[dict[str, Any]]:
    """The homes that work there. One of each goes."""
    t, seed = state["trade"], state["seed"]
    out = []
    for home in trade._BY["home"]:
        row = t["rows"][home.n]
        if row["job"] == h.n and row["p"]:
            key = trade.folk(t, home.n)[0]
            who = Who(key, home.id, _role(seed, home, 0, key), home.n, 0)
            out.append(_person_of(state, who, h.id, "works", f"Works here, and lives at {home.name}.", home=home.id))  # fmt: skip
    return out


def _citizens(state: Mapping[str, Any], where: str, but: str = "") -> list[dict[str, Any]]:
    """Citizens and visitors who are there now."""
    out = []
    for key in skerry.here(state, where):
        if key == but:
            continue
        c = skerry.PERSON.get(key)
        who = Who(key, "steps" if c else where, "citizen" if c else "visitor")
        words = f"{c['job']}. Came by." if c else "Visits the city."
        out.append(_person_of(state, who, where, "visits", words, citizen=bool(c)) | {"here": True})
    return out


def _kin(state: Mapping[str, Any], where: str) -> list[dict[str, Any]]:
    h = trade.HOUSE.get(where)
    empty = bool(h) and not state["trade"]["rows"][h.n]["p"]
    tie = "lives" if (h and h.role in ("home", "bed", "noble")) else "works"
    return [
        _person_of(state, who, where, tie, _kin_line(state["seed"], who.key, empty))
        for who in kins(state, where)
    ]


def _building(state: Mapping[str, Any], h: House) -> list[dict[str, Any]]:
    t, seed = state["trade"], state["seed"]
    out: list[dict[str, Any]] = []
    for i, key in enumerate(trade.folk(t, h.n)):
        who = Who(key, h.id, _role(seed, h, i, key), h.n, i)
        if h.role == "noble":
            if i == 0:
                n = sum(1 for o in HOUSES if LANDLORD[o.n] == h.n and o.role in trade.TRADES)
                out.append(_person_of(state, who, h.id, "owns", f"Owns this house, and {n} others in the city."))  # fmt: skip
            else:
                out.append(_person_of(state, who, h.id, "lives", "One of the family."))
        elif h.role == "home":
            at = trade.works_at(t, h) if i == 0 else ""
            words = f"Lives here, and works at {at}." if at else "Lives here."
            out.append(_person_of(state, who, h.id, "lives", words))
        elif h.role == "bed":
            words = "Keeps the house, and has a room in it." if i == 0 else "Lodges here."
            out.append(_person_of(state, who, h.id, "keeps" if i == 0 else "lives", words))
        else:
            words = f"Keeps {h.name}." if i == 0 else f"Helps to keep {h.name}."
            out.append(_person_of(state, who, h.id, "keeps" if i == 0 else "works", words))
    out += _staff(state, h)
    if h.role in trade.TRADES:
        lord = HOUSES[LANDLORD[h.n]]
        key = next(iter(trade.folk(t, lord.n)), "")  # nobody lives there: the house itself owns
        words = f"Of {lord.name}, which owns this house and takes its rent."
        if key:
            who = Who(key, lord.id, "noble", lord.n, 0)
            out.append(_person_of(state, who, h.id, "owns", words, home=lord.id) | {"here": False})
        else:
            out.append(_one(lord.id, lord.name, "owns", words, False, home=lord.id))
    shoppers = _customers(state, h.id) if h.role in dict(SHOPS) else _pupils(state, h.id) if h.role == "learn" else []
    return (out or _key(state, h)) + _kin(state, h.id) + shoppers + _citizens(state, h.id)


def _key(state: Mapping[str, Any], h: House) -> list[dict[str, Any]]:
    """Nobody lives in it now, so the nearest household looks after it."""
    rows = state["trade"]["rows"]
    near = [o for o in HOUSES if rows[o.n]["p"] and o.n != h.n]
    if not near:
        return []
    o = min(near, key=lambda o: ((o.x - h.x) ** 2 + (o.z - h.z) ** 2, o.n))
    key = trade.folk(state["trade"], o.n)[0]
    who = Who(key, o.id, _role(state["seed"], o, 0, key), o.n, 0)
    words = f"Of {o.name}. Has the key while it stands empty."
    return [_person_of(state, who, h.id, "keeps", words, home=o.id) | {"here": False}]


# Who has work of their own at a place somebody else keeps, from the errands of their day.
_COMES: dict[str, list[str]] = {}
for (_who, _hour), (_at, _reason) in days._ERRANDS.items():
    _COMES.setdefault(_at, [])
    if _who not in _COMES[_at]:
        _COMES[_at].append(_who)


def _place(state: Mapping[str, Any], place: str) -> list[dict[str, Any]]:
    out, card_ = [], skerry.KEEPER.get(place)

    def citizen(p: Mapping[str, Any], tie: str, words: str) -> dict[str, Any]:
        who = Who(str(p["id"]), "steps", "citizen")
        return _person_of(state, who, place, tie, words, citizen=True)

    if place == "steps":
        return (
            [citizen(p, "lives", f"{p['job']}. Has a room here.") for p in skerry.PEOPLE]
            + _kin(state, place)
            + [x for x in _citizens(state, place) if not x.get("citizen")]
        )
    if card_:
        out.append(citizen(card_, "keeps", f"{card_['job']}. Runs this place."))
    there = _citizens(state, place, card_["id"] if card_ else "")
    seen = {x["id"] for x in there}
    out += [
        citizen(skerry.PERSON[who], "works", f"{skerry.PERSON[who]['job']}. Comes here for work.") | {"here": False}
        for who in _COMES.get(place, []) if who not in seen
    ]  # fmt: skip
    out += _kin(state, place)
    come = _customers(state, place) if place in (*TEA_ROOMS, *SQUARES) else []
    # No place holds more than MOST_IN at once; those who came last wait outside (the page draws 90).
    return out + come[: max(0, MOST_IN - len(out) - len(there))] + there


def inside(state: Mapping[str, Any], where: str, hour: int | None = None) -> dict[str, Any]:
    """A building or a place from the inside: what it is, and everybody tied to it, at an hour of today
    (now, if none is given). ``state`` is a city whose people live (``skerry_days.begin``)."""
    if hour is not None:
        state = _at_hour(state, hour)
    if where in skerry.PLACE:
        p, folk = skerry.PLACE[where], _place(state, where)
        return {
            "id": where, "name": p["name"], "kind": "place", "role": where, "what": p["what"],
            "now": skerry.place_now(state, where), "owner": CITY, "people": folk[:MOST_SHOWN],
            "ties": len(folk), "hour": state["hour"] % 24, "shut": shut_now(state, where),
        } | _made(state, where)  # fmt: skip
    h = trade.HOUSE.get(where)
    if h is None:
        raise TownError("There is no such building.", "no_such_place")
    row = state["trade"]["rows"][h.n]
    folk = _building(state, h)
    lord = next((x["name"] for x in folk if x["tie"] == "owns"), "")
    if h.role == "home":
        lord = head(state["trade"], state["seed"], h.n, version(state)) if row["p"] else ""
    return {
        "id": h.id, "name": h.name, "kind": h.kind, "role": h.role, "what": h.goods,
        "now": trade.day_of(h, row), "owner": lord or CITY, "people": folk[:MOST_SHOWN],
        "ties": len(folk), "hour": state["hour"] % 24, "shut": shut_now(state, h.id),
    } | _made(state, h.id)  # fmt: skip


def _made(state: Mapping[str, Any], where: str) -> dict[str, Any]:
    """What somebody asked to be different in it (``skerry_rooms``), if anything is."""
    got = (state.get("made") or {}).get("houses", {}).get(where)
    return {"made": got} if got else {}


SHOWN_TO_AGENTS = 14  # people named one by one to an agent; the rest are counted by people


def in_words(state: Mapping[str, Any], where: str) -> str:
    """The same for an agent, who reads it: everybody with their people, trade and what they do now."""
    got = inside(state, where)
    high = floors(where) + len(got.get("made", {}).get("rooms", []))
    owner = got["owner"][0].lower() + got["owner"][1:] if got["owner"] == CITY else got["owner"]
    lines = [f"{got['name']}, {'one floor' if high == 1 else f'{high} floors'}: {got['now']} Owned by {owner}."]
    folk = [x for x in got["people"] if not x.get("kin")]
    kin = [x for x in got["people"] if x.get("kin")]
    for x in (folk + kin)[:SHOWN_TO_AGENTS]:
        lines.append(_in_line(x))
    rest = (folk + kin)[SHOWN_TO_AGENTS:]
    if rest:
        many = {f: sum(1 for x in rest if x.get("folk") == f) for f in FOLK}
        said = ", ".join(f"{n} {WORDS[f][1 if n > 1 else 0]}" for f, n in many.items() if n)
        lines.append(f"- And {len(rest)} more ({said}), on every floor.")
    if len(lines) == 1:
        lines.append("- Nobody has a tie to it now.")
    return "\n".join(lines)


def _in_line(x: Mapping[str, Any]) -> str:
    who = WORDS[x["folk"]][0] if x.get("folk") else ""
    age = f", {x['age']} years old" if x.get("age") else ""
    floor = f" On floor {x['floor'] + 1}." if x.get("floor") is not None and x["here"] else ""
    now = f" Now: {x['doing']}" if x["here"] and x.get("doing") else ""
    away = "" if x["here"] else f" Not here now: {x['doing'][0].lower() + x['doing'][1:]}" if x.get("doing") else " Not here now."
    return f"- {x['name']}, {who}{age}: {x['what']}{floor}{now}{away}"


def find(words: str) -> str:
    """The id of the one building or place somebody's words name, or a refusal."""
    said = " ".join(words.lower().replace("’", "'").split())
    if said in skerry.PLACE or said in trade.HOUSE:
        return said
    if len(named := skerry._named(said)) == 1:
        return named[0]
    bare = said.removeprefix("the ")
    got = [h.id for h in HOUSES if h.name.lower().removeprefix("the ") == bare]
    if len(got) == 1:
        return got[0]
    some = trade.find(said) if said else []
    hint = f" Perhaps {', '.join(h.name for h in some)}?" if some else ""
    raise TownError(f"No building or place is called that.{hint}", "no_such_place")
