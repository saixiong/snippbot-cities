"""Who belongs to each building and place of the city under the mountain, and who is in there now.

How many live in a building, where a home works and which guild takes the rent is what the trade counts
(``deep_trade``). This gives those people names that fit their folk, always the same ones for the same city, and
says where they are at this hour: nobody is in two places. The twenty-five citizens of ``deep.json`` are named
there. Nothing here is stored and nothing is asked of a model. Standard library and this package only.
"""

from __future__ import annotations

import functools
import random
from collections.abc import Mapping
from typing import Any

from . import TownError, deep
from . import deep_trade as trade
from .deep_mood import dice
from .deep_trade import HOUSE, HOUSES, LANDLORD, House

_GIVEN = {
    "goblin": "Bixi Blip Bogsy Chizz Clink Dabble Dizzo Eekie Fidget Fizz Flick Gabby Gixie Glim Grub "
    "Hix Hobble Inkie Itch Jabber Jinx Kiki Kribbit Lixie Lug Mizzle Mopsy Muggin Nackle Nib Nixie "
    "Oddy Oink Pibbet Pox Quib Ratchet Rizzle Scamp Scrunk Skeet Slink Smudge Snick Sprocket Squib "
    "Tatty Tizz Twig Ugsy Vex Vim Wazzle Whisk Wiz Yikka Yob Zazz Zeek Zinnie",
    "gnome": "Aloysius Ambergris Ardith Balthazar Barnabas Bertrude Cadwallader Calliope Cordelius Cuthbert "
    "Dorothy Eglantine Elfrida Erasmus Ethelbert Euphemia Fennimora Ferdinand Gertrude Godfrey "
    "Griselda Gwendolyn Harriet Hieronymus Humphrey Ignatia Isambard Jemima Jeremiah Leonora Lettie "
    "Lionel Lucinda Marmaduke Mildred Mortimer Nathaniel Nettie Obadiah Ophelia Orlando Penelope "
    "Philomena Prudence Quincy Reginald Rosamund Rupert Septimus Sophronia Sylvester Theodora Tibalt "
    "Ursula Valentine Vernon Wilfred Winnifred Yolanda Zachary",
    "troll": "Arn Boll Borga Brud Bruna Clod Dag Dolma Dunt Ebba Eld Fjall Flint Garda Glum Gneiss Gorm Grey "
    "Groa Halla Hild Holm Hulda Inga Jord Karst Klint Knut Kolla Lava Loam Marl Mudd Mura Nub Olm "
    "Orm Pebb Ragna Rock Rolf Rubble Runa Schist Sigga Skarn Slab Slate Sten Stubb Sunna Thud Tora "
    "Torf Trygg Tuff Ulf Una Varg Yrsa",
    "orc": "Agra Azka Bagra Bolga Borda Brugha Burda Dakka Darga Drog Durka Dushka Fagra Ghazza Ghorda Gorda "
    "Grisha Grutta Gulda Hagra Harka Hroka Igra Jagga Karga Kazza Korga Kruk Lagra Lugda Magra Mazga "
    "Morga Muzga Nagra Narda Ogla Orga Ragash Rozga Rugga Sharga Shuga Skarga Snarka Targa Thrak "
    "Tugga Ugla Urzul Uzga Vagra Vorga Yagga Yazga Zagra Zarna Zogra Zug Zurga",
}
_FAMILY = {
    "goblin": "Backpocket Bagsworth Bargepole Bentspoon Bobblecap Boltnicker Brightspark Bucketfoot Candlenose "
    "Chinstrap Cogpinch Crookedhat Doorstopper Dustbin Eartug Fiddlesticks Finders Flapjack Fusewire "
    "Gadgetty Snaggletooth Halfasleep Hatfull Hotpotato Inkblot Jamjar Keyring Kneebuckle Lintpicker "
    "Longsleeve Loosebutton Loudpot Matchstick Mudlark Needlenose Noodlepot Oddsock Oldsaucer "
    "Papercut Picklejar Pocketful Quickstep Ragbundle Rattletrap Rustbucket Saltlick Scrapheap "
    "Seesaw Shortcut Sidedoor Sneezewort Splitpea Tackbox Teacosy Tinwhistle Tripwire "
    "Upsidedown Wagglehat Whatsit Zipperjaw",
    "gnome": "Abacus Astrolabe Barometer Bevelgear Brasswick Calipers Clockwarden Cogsworthy Compasspoint "
    "Crankshaft Dialwright Dovetail Drawingboard Escapement Everwind Featherweight Finetooth "
    "Flywheel Footnote Fulcrum Gaugemaster Gearhart Glasscutter Goodmeasure Gudgeonpin Handcrank "
    "Hairspring Inchworth Inkstand Jewelbearing Lathebury Leverage Mainspring Marginalia Micrometer "
    "Nibbs Notchwell Oilcan Pendulum Pinwheel Plumbline Quillfeather Ratchetworth Rivetson Setsquare "
    "Sextant Slidewell Spanner Spindleshanks Springett Steamwhistle Sumworth Tallyman Thimblewright "
    "Thumbscrew Tolerance Turnscrew Verdigris Whirligig Wingnut",
    "troll": "Asleepnow Belowstairs Bigfoot Bluntedge Boulderback Bridgekeeper Broadstep Cavewide Coldbrook "
    "Crackwall Damphollow Deeproot Dimlight Doorfiller Earthsworn Farbelow Fernbeard Flatstone "
    "Greylichen Heavyhand Highshoulder Hollowhill Kindlyrock Largely Lastlight Lintel Longsit "
    "Lowbridge Milestone Mossback Mossbeard Muchly Nightstone Notyet Oldmoss Pillar Quietfall "
    "Rainwarm Restwell Ridgeback Rootcellar Scree Shalebank Slowly Softground Standfast Stayput "
    "Stonebroth Strongdoor Sundown Thickset Thunderstep Tunnelwide Undercroft Underledge Waitabit "
    "Wallwarm Warmgravel Widelap Yesterday",
    "orc": "Anvilheart Ashenbrow Axegrinder Banneker Battlepie Beltbuckle Bloodorange Boneneedle Brokentusk "
    "Campfire Chainmender Cleaver Coalhand Drumfist Earlybird Embermouth Firstwatch Fistful Flamekin "
    "Forgeborn Goodcry Gravelvoice Grindstone Halfhelm Hammerfall Hearthguard Helmsplitter Hornblower "
    "Ironapron Ironladle Kettlehelm Lastwatch Leatherneck Longmarch Loudly Marrowbone Meatpie "
    "Oathkeeper Onemoretime Peppercorn Pikebender Quenchwater Redladle Roastwell Sentry Shieldwall "
    "Skullcap Sootlip Soupspoon Spearshaft Standard Steelneedle Stoutbread Tentpole Thirdhelping "
    "Tuskpolish Warcook Warmcloak Wellfought Whetstone",
}
GIVEN = {folk: tuple(words.split()) for folk, words in _GIVEN.items()}
FAMILY = {folk: tuple(words.split()) for folk, words in _FAMILY.items()}
FOLK = tuple(GIVEN)
CITY = "The city"
DAY = range(8, 18)  # when most work
MOST_SHOWN = 60
_AT_FIRST = 5  # more than a building ever begins with


@functools.lru_cache(maxsize=4)
def _names(seed: int) -> dict[str, str]:
    """A name for everybody the city began with. No two are the same."""
    taken = {p["name"] for p in deep.PEOPLE}
    first: dict[str, str] = {}
    for h in HOUSES:
        given, family = GIVEN[h.folk], FAMILY[h.folk]
        for i in range(_AT_FIRST):
            apart = i if h.role == "bed" else 0  # lodgers are no family
            called = family[dice(seed, "family", h.n, apart) % len(family)]
            start = dice(seed, "given", h.n) + i * 7
            name = next(
                n for step in range(len(given) * len(family))
                if (n := f"{given[(start + step) % len(given)]} "
                         f"{family[(family.index(called) + step // len(given)) % len(family)]}")
                not in taken
            )  # fmt: skip
            taken.add(name)
            first[f"{h.n}.{i}"] = name
    return first


@functools.lru_cache(maxsize=4)
def _left(seed: int) -> dict[str, list[str]]:
    """By folk, the names left for whoever comes: nobody in the city has them, in the books or out of them."""
    taken = {p["name"] for p in deep.PEOPLE} | {*_names(seed).values()}
    taken |= {name for some in _kin(seed).values() for name, _ in some}
    left = {}
    for folk in FOLK:
        rest = [n for f in FAMILY[folk] for g in GIVEN[folk] if (n := f"{g} {f}") not in taken]
        random.Random(f"{seed} {folk}").shuffle(rest)  # noqa: S311
        left[folk] = rest
    return left


def folk_of(seed: int, key: str) -> str:
    """Which of the peoples somebody belongs to. A child is of the folk of the house it was born in."""
    if key.startswith("new."):
        return FOLK[dice(seed, "folk", key) % len(FOLK)]
    return HOUSES[int(key.partition(".")[0])].folk


@functools.lru_cache(maxsize=8192)
def person(seed: int, key: str) -> str:
    """The name behind one of ``deep_trade.folk``'s keys. Whoever moves keeps it."""
    first = _names(seed)
    if key in first:
        return first[key]
    names = _left(seed)[folk_of(seed, key)]
    # With so many names to so many newcomers the turn is their number: no two of them get the same.
    turn, n = divmod(int(key.removeprefix("new.")), len(names))
    return names[n] + (f" the {turn + 1}{('nd', 'rd')[turn - 1] if turn < 3 else 'th'}" if turn else "")  # fmt: skip


def _one(
    seed: int, key: str, tie: str, words: str, here: bool, name: str = "", folk: str = "", **more: Any
) -> dict[str, Any]:  # fmt: skip
    """``tie``: owns, keeps, works, lives or visits. ``here``: whether they are in there now."""
    return {
        "id": key, "name": name or person(seed, key), "folk": folk or folk_of(seed, key), "tie": tie,
        "what": words, "here": here, **more,
    }  # fmt: skip


def head(state: Mapping[str, Any], n: int) -> str:
    """Who speaks for a building."""
    who = trade.folk(state["trade"], n)
    return person(state["seed"], who[0]) if who else ""


# ── who works the machines ───────────────────────────────────────────

HANDS = 9  # homes that may send somebody to a machine or a place
SHIFTS = (range(6, 18), range(6, 18), (*range(18, 24), *range(6)))  # lava doesn't stop at night


def _hands() -> dict[int, tuple[str, int]]:
    """For each home that sends its third to a machine or another place: which one, and the shift. The places take
    turns at the nearest home still free. Where a whole trade works already (``deep_trade.JOB_AT``) nobody is sent.
    """
    places = [p for p in deep.PLACE if p not in trade.JOB_AT.values()]
    free, out = list(trade.HOMES), {}
    for turn in range(HANDS):
        for at in places:
            x, z = deep.SPOTS[at][:2]
            h = min(free, key=lambda h: ((h.x - x) ** 2 + (h.z - z) ** 2, h.n))
            free.remove(h)
            out[h.n] = (at, turn % len(SHIFTS))
    return out


HAND = _hands()


def on_shift(state: Mapping[str, Any], n: int) -> bool:
    return n in HAND and state["hour"] % 24 in SHIFTS[HAND[n][1]]


# ── where everybody is ───────────────────────────────────────────────


def _out_at(state: Mapping[str, Any], h: House) -> int:
    """Where somebody of a household went this hour, if it is their hour to go out: a building's number, or -1.
    One of them goes for all."""
    t, row = state["trade"], state["trade"]["rows"][h.n]
    if not row["p"] or trade.outing_hour(state, h.n) != state["hour"] % 24:
        return -1
    for turn in range(2):
        what = ("cook", "ware", "brew", "bath", "show")[
            (dice(state["seed"], "to", h.n, state["hour"]) + turn) % 5
        ]
        if (at := trade.shop(t, h.n, what, state["hour"], state["seed"], wide=8)) >= 0:
            return at
    return -1


def where(state: Mapping[str, Any], h: House, i: int) -> str:
    """Where the ``i``-th of a building's people is now: a building, one of the places, or "" for the streets."""
    t, now = state["trade"], state["hour"] % 24
    row = t["rows"][h.n]
    if h.role == "home" and i == 0 and now in DAY:
        return trade.works_at(t, h)
    # Who goes out is the second, or whoever is alone and off work.
    if i == (1 if row["p"] > 1 else 0) and trade.outing_hour(state, h.n) == now:
        at = _out_at(state, h)
        return HOUSES[at].id if at >= 0 else ""
    if i == 2 and on_shift(state, h.n):
        return HAND[h.n][0]
    if h.role in ("home", "bed") and i > 1 and now in DAY and (i + state["hour"] // 3) % 3 == 0:
        return ""  # children, grandparents and lodgers are seldom all at home
    return h.id


def _spot(at: str) -> str:
    return deep.spot_name(at) if at else "out in the streets"


def _own(state: Mapping[str, Any], h: House) -> list[dict[str, Any]]:
    """The people whose building it is."""
    t, seed, out = state["trade"], state["seed"], []
    for i, key in enumerate(trade.folk(t, h.n)):
        at = where(state, h, i)
        here = at == h.id
        gone = "" if here else f" Is {'at ' * bool(at)}{_spot(at)} now."
        if h.role == "home":
            job = trade.works_at(t, h) if i == 0 else HAND[h.n][0] if i == 2 and h.n in HAND else ""
            tie, words = (
                "lives",
                f"Lives here, and works at {_spot(job)}." if job else "Lives here.",
            )
            if job and at == job:
                gone = " Is at work now."
        elif h.role == "bed":
            tie = "keeps" if i == 0 else "lives"
            words = "Keeps the house, and has a hammock in it." if i == 0 else "Lodges here."
        else:
            tie = "keeps" if i == 0 else "works"
            words = f"Keeps {h.name}." if i == 0 else f"Helps to keep {h.name}."
        out.append(_one(seed, key, tie, words + gone, here))
    return out


# ── who is not in the books ──────────────────────────────────────────

# The trade counts those who earn. A house has more people than that: whoever is too small, too old or too new to
# be counted. There are two for each floor, so that no floor with a lamp in it is empty and nobody in it alone, and they
# are always the same.
_HOME_KIN = (
    "The youngest. Too small for the city's books, and says so to everybody.",
    "The oldest in the house. Was in the books twice, and has had enough of it.",
    "Lodges here. Isn't in the books yet, because the form is lost.",
    "A cousin who came for a weekend in spring.",
    "Minds the little ones and is paid in soup, which the books don't count.",
    "Next to youngest. Knows where everything is, because of having put it there.",
    "Mends what the others break. Can't keep up.",
    "Learns to be a grown-up here. It goes slowly.",
    "A great-aunt or a great-uncle. Nobody has dared to ask.",
    "Plays the drum. Has been asked to play it elsewhere.",
    "Waters the mushrooms and talks to them. They grow better for it.",
    "Between two jobs. The gap is comfortable.",
    "Keeps the stove going and everybody away from the pot.",
)
_SHOP_KIN = (
    "Learns the trade here, and sleeps over it. In the books from next year.",
    "Grew up over the shop. Too small for the city's books.",
    "Fetches, carries and sweeps for a bed and three soups.",
    "Kept the shop before. Gave up the work, but not the chair.",
    "Counts the stock. Gets another number every time.",
    "Was asked to wait here a moment, years ago. Helps out.",
    "Second year of learning. Is allowed to touch things now.",
    "Lodges here, and pays by being useful now and then.",
    "Packs what is sold, and draws a face on the parcel.",
    "Tests the goods. Somebody has to.",
    "Writes the price tags. Has a view on every price.",
    "Repairs what comes back. It mostly comes back.",
)
_BED_KIN = (
    "Lodges here until the money comes. It is on its way.",
    "Works on the late shift and lives in the hammock.",
    "Came for one night. That was in the last flood.",
    "Travels in buttons. Hasn't left yet.",
    "Snores. The others drew lots, and lost.",
    "Makes the beds here, and tests them.",
    "Writes a guide to the city's inns. This is the first.",
    "Waits for a caravan that left yesterday.",
    "Plays cards for socks. Has many socks.",
    "Warms the beds of late guests, for a small fee.",
    "Tells everybody's fortune. Is never wrong about soup.",
    "Has the bed by the pipe, and won't give it up.",
)
_PLACE_KIN = (
    "Learns to work the machine. May look at the big lever.",
    "Has a hammock upstairs, and is on call when it rattles.",
    "Oils whatever squeaks, day and night by turns.",
    "Writes down what the machine does. It did it again.",
    "Cooks for the crew.",
    "Second to the one in charge, and says so.",
    "Carries messages from floor to floor. There is one stair too many.",
    "Sweeps under the machine while it is in a good mood.",
    "Keeps the spare parts, and doesn't like to part with them.",
    "Listens to the bearings with a spoon at the ear.",
    "Draws the machine as it should be. It is a long list.",
    "Shows visitors round, and counts them again at the end.",
    "Heats the rivets, and the lunch on the same shovel.",
)
# Those who get a house ready that has nobody of its own now.
_BARE_KIN = (
    "Sweeps the house out while it waits for new people.",
    "Measures up for new shelves. Holds the stick the wrong way round.",
    "Knocks on the walls to hear which are hollow.",
    "Minds the lamps, so that the street doesn't look sad.",
    "Would like to take the house. Tries how it is to stand in it.",
    "Mends the stairs before somebody new falls down them.",
    "Counts what was left behind: eleven hooks and a hat.",
    "Airs the rooms. The last ones cooked with onions.",
    "Scrapes the old sign, and keeps the letters that are still good.",
    "Was told to wait here for the new people. Brought a lunch.",
    "Sweeps the chimney while nobody complains about it.",
)
# Family names that only they have, so that there are enough for all of them: each first half with each second.
_KIN_FAMILY = {
    folk: [a + b for a in first.split() for b in second.split()]
    for folk, first, second in (
        ("goblin", "Rust Soot Spark Grease Scrap Bolt Tin", "nose pocket boot button whistle ear kettle"),
        ("gnome", "Cog Spring Dial Lens Quill Brass Thimble", "whirl twist wick tick bright snap fiddle"),
        ("troll", "Moss Gravel Slate Boulder Lichen Pebble Cairn", "back foot brow lap sleep hum step"),
        ("orc", "Anvil Iron Ember Shield Drum Tusk Axe", "song hand heart watch bearer born stride"),
    )
}  # fmt: skip
_MORE_KIN = 3  # and for so many rooms that somebody has added: `deep_rooms.MOST_ROOMS`


def _more_kin(at: str, high: int) -> int:
    """How many beside the first on each floor: the great machines have halls, and one person is lost in those."""
    return high * (3 if at in deep.PLACE else 1)


def _kin_words(role: str) -> tuple[str, ...]:
    if role == "bare":
        return _BARE_KIN
    if role == "home":
        return _HOME_KIN
    return _BED_KIN if role == "bed" else _PLACE_KIN if role in deep.PLACE else _SHOP_KIN


@functools.lru_cache(maxsize=4)
def _kin(seed: int) -> dict[str, tuple[tuple[str, str], ...]]:
    """For each building and place the names and folk of those the books leave out. None of them is a name in the books."""
    first = _names(seed)
    taken = {*first.values(), *(p["name"] for p in deep.PEOPLE)}
    out: dict[str, tuple[tuple[str, str], ...]] = {}
    for n, at in enumerate((*HOUSE, *deep.PLACE)):
        house = HOUSE.get(at)
        own = house.folk if house else str(deep.KEEPER[at]["folk"])
        ours = first[f"{house.n}.0"].rpartition(" ")[2] if house and house.role != "bed" else ""
        some = []
        many = floors(at) + 1 + _MORE_KIN
        for i in range(many + _more_kin(at, floors(at) + _MORE_KIN)):
            d = dice(seed, "kin", at, i)
            # Mostly their own. Lodgers and apprentices come from everywhere.
            folk = FOLK[d % len(FOLK)] if d % 5 == 0 and i else own
            family = FAMILY[folk] if i < many else _KIN_FAMILY[folk]
            called = family.index(ours) if ours in family and i % 3 != 2 else d // 7 % len(family)
            given = GIVEN[folk]
            name = next(
                x for step in range(len(given) * len(family))
                if (x := f"{given[(d // 3 + n + step) % len(given)]} "
                         f"{family[(called + step // len(given)) % len(family)]}") not in taken
            )  # fmt: skip
            taken.add(name)
            some.append((name, folk))
        out[at] = tuple(some)
    return out


def _uncounted(state: Mapping[str, Any], at: str, role: str) -> list[dict[str, Any]]:
    """Two for each floor who are always in, and in some houses one more who goes out by day."""
    seed, now = state["seed"], state["hour"] % 24
    all_ = _kin(seed)[at]
    many = floors(at) + min(_MORE_KIN, len((state.get("made") or {}).get("houses", {}).get(at, {}).get("rooms", ())))  # fmt: skip
    words, start = _kin_words(role), dice(seed, "kin words", at)
    out = []
    more = floors(at) + 1 + _MORE_KIN  # where the second ones begin
    for i in (*range(many + start % 2), *range(more, more + _more_kin(at, many))):
        gone = i == many and now in DAY and (now + start) % 4 < 2
        tie = "lives" if role != "bare" and (role in ("home", "bed") or i % 2) else "works"
        name, folk = all_[i]
        said = words[(start + len(out)) % len(words)] + (
            " Is out on an errand now." if gone else ""
        )
        out.append(_one(seed, f"kin.{at}.{i}", tie, said, not gone, name, folk))
    return out


def _staff(state: Mapping[str, Any], job: int, at: str) -> list[dict[str, Any]]:
    """The homes that work there. One of each goes."""
    t, out = state["trade"], []
    for home in trade.HOMES:
        row = t["rows"][home.n]
        if row["job"] != job or not row["p"]:
            continue
        key = trade.folk(t, home.n)[0]
        words = f"{_DOES.get(job, 'Works here')}, and lives at {home.name}."
        out.append(
            _one(state["seed"], key, "works", words, where(state, home, 0) == at, home=home.id)
        )
    # Those who are there first, so that a long list says who can be met.
    return sorted(out, key=lambda x: not x["here"])


_DOES = {
    trade.PITS: "Digs down the pits", trade.LEDGES: "Picks on the ledges",
    trade.GANG: "Is one of the mending gang",
}  # fmt: skip


def _guests(state: Mapping[str, Any], h: House) -> list[dict[str, Any]]:
    """Who has come in this hour, out of other houses."""
    out = []
    for o in HOUSES:
        if o.n == h.n or _out_at(state, o) != h.n:
            continue
        who = trade.folk(state["trade"], o.n)
        i = 1 if len(who) > 1 else 0
        if where(state, o, i) == h.id:
            words = f"Lives at {o.name}. Came in just now."
            out.append(_one(state["seed"], who[i], "visits", words, True, home=o.id))
    return out


def _named(state: Mapping[str, Any], at: str, but: str = "") -> list[dict[str, Any]]:
    """Citizens and visitors who are there now."""
    out = []
    for who in deep.here(state, at):
        if who == but:
            continue
        card = deep.PERSON.get(who) or deep.GUESTS.get(who)
        words = f"{card['job']}. Came by." if card else "Visits the city."
        out.append(
            _one(0, who, "visits", words, True, deep.name_of(state, who), card["folk"] if card else "human",
                 citizen=who in deep.PERSON)
        )  # fmt: skip
    return out


def _building(state: Mapping[str, Any], h: House) -> list[dict[str, Any]]:
    seed = state["seed"]
    out = _own(state, h)
    ready = [] if out else _uncounted(state, h.id, "bare")  # it stands empty: they get it ready
    if out:
        out += _uncounted(state, h.id, h.role)
    out += _staff(state, h.n, h.id)
    citizens = [p for p in deep.PEOPLE if deep.HOME_OF[p["id"]] == h.id]
    out += [
        _one(seed, p["id"], "lives", f"{p['job']}. Has the best room here.",
             deep.where_is(state, p["id"]) == h.id, p["name"], p["folk"], citizen=True)
        for p in citizens
    ]  # fmt: skip
    if h.role in trade.TRADES and h.role != "guild" and LANDLORD[h.n] >= 0:
        lord = HOUSES[LANDLORD[h.n]]
        if who := trade.folk(state["trade"], lord.n):
            words = f"Of {lord.name}, which owns this house and takes its rent."
            out.append(_one(seed, who[0], "owns", words, False, home=lord.id))
    mine = {p["id"] for p in citizens}
    come = [x for x in _named(state, h.id) if x["id"] not in mine] + _guests(state, h)
    return (out or _key(state, h)) + ready + come


def _key(state: Mapping[str, Any], h: House) -> list[dict[str, Any]]:
    """Nobody lives in it now, so the nearest household looks after it."""
    rows = state["trade"]["rows"]
    near = [o for o in HOUSES if rows[o.n]["p"] and o.n != h.n]
    if not near:
        return []
    o = min(near, key=lambda o: ((o.x - h.x) ** 2 + (o.z - h.z) ** 2, o.n))
    words = f"Of {o.name}. Has the key while it stands empty."
    return [
        _one(state["seed"], trade.folk(state["trade"], o.n)[0], "keeps", words, False, home=o.id)
    ]


def _crew(state: Mapping[str, Any], place: str) -> list[dict[str, Any]]:
    """Who keeps a machine or a place going, by day and by night."""
    out = []
    for n, (at, shift) in HAND.items():
        who = trade.folk(state["trade"], n)
        if at != place or len(who) < 3:
            continue
        when = "by night" if shift == 2 else "by day"
        words = f"Works here {when}, and lives at {HOUSES[n].name}."
        here = where(state, HOUSES[n], 2) == place
        out.append(_one(state["seed"], who[2], "works", words, here, home=HOUSES[n].id))
    return sorted(out, key=lambda x: not x["here"])


def _place(state: Mapping[str, Any], place: str) -> list[dict[str, Any]]:
    card = deep.KEEPER[place]
    here = deep.where_is(state, card["id"])
    gone = "" if here == place else f" Is at {_spot(here)} now."
    out = [
        _one(0, card["id"], "keeps", f"{card['job']}. Runs this place.{gone}", here == place, card["name"],
             card["folk"], home=deep.HOME_OF[card["id"]], citizen=True)
    ]  # fmt: skip
    out += _uncounted(state, place, place)
    crew = [job for job, at in trade.JOB_AT.items() if at == place]
    out += _named(state, place, card["id"]) + _crew(state, place)
    for job in crew:
        out += _staff(state, job, place)
    return out


def _shown(folk: list[dict[str, Any]]) -> dict[str, Any]:
    """The first of them, and how many there are in all."""
    return {"people": folk[:MOST_SHOWN], "ties": len(folk)}


def inside(state: Mapping[str, Any], at: str) -> dict[str, Any]:
    """A building or a place from the inside: what it is, and everybody tied to it."""
    if at in deep.PLACE:
        p = deep.PLACE[at]
        return {
            "id": at, "name": p["name"], "kind": "place", "role": at, "what": p["what"],
            "now": deep.place_now(state, at), "owner": CITY, **_shown(_place(state, at)),
        } | _made(state, at)  # fmt: skip
    h = HOUSE.get(at)
    if h is None:
        raise TownError("There is no such building.", "no_such_place")
    folk = _building(state, h)
    lord = next((x["name"] for x in folk if x["tie"] == "owns"), "")
    if h.role in ("home", "guild"):
        lord = head(state, h.n)
    return {
        "id": h.id, "name": h.name, "kind": h.kind, "role": h.role, "what": h.goods,
        "now": trade.day_of(state, h), "owner": lord or CITY, **_shown(folk),
    } | _made(state, h.id)  # fmt: skip


def _made(state: Mapping[str, Any], at: str) -> dict[str, Any]:
    """What somebody asked to be different in it (``deep_rooms``), if anything is."""
    got = (state.get("made") or {}).get("houses", {}).get(at)
    return {"made": got} if got else {}


def floors(at: str) -> int:
    """How many floors it has, as it is drawn."""
    return HOUSE[at].floors if at in HOUSE else int(deep.SPOTS[at][2])


def in_words(state: Mapping[str, Any], at: str) -> str:
    """The same for an agent, who reads it."""
    got = inside(state, at)
    high = floors(at) + len(got.get("made", {}).get("rooms", []))
    owner = "the city" if got["owner"] == CITY else got["owner"]
    lines = [
        f"{got['name']}, {'one floor' if high == 1 else f'{high} floors'}: {got['now']} Owned by {owner}."
    ]
    for x in got["people"]:
        away = "" if x["here"] or " now." in x["what"] else " Not here now."
        lines.append(f"- {x['name']}, {x['folk']}: {x['what']}{away}")
    return "\n".join(lines)


def find(words: str) -> str:
    """The id of the one building or place somebody's words name, or a refusal."""
    said = " ".join(words.lower().replace("\u2019", "'").split())
    if said in deep.PLACE or said in HOUSE:
        return said
    bare = said.removeprefix("the ")
    got = [h.id for h in HOUSES if h.name.lower().removeprefix("the ") == bare]
    if len(got) == 1:
        return got[0]
    if len(named := deep.places_in(said)) == 1:
        return named[0]
    some = trade.find(said) if said else []
    hint = f" Perhaps {', '.join(h.name for h in some)}?" if some else ""
    raise TownError(f"No building or place is called that.{hint}", "no_such_place")
