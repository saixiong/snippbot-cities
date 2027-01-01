# High Skerry's people, beside the code

Who lives on High Skerry, how many there are, what each is about, and which code makes them. Written 28 December
2026, when the city's people were done. The rules' side in full: section 12 of `docs/SPEC_HIGH_SKERRY.md`; how the bodies are made: `folk/README.md`; the rooms:
`rooms/README.md`.

**The rule behind it all:** everybody the page shows is somebody in the rules, with a people, a name, a trade, a place
in every hour and a reason for being there. The rules say who and why; the page only draws it. Nothing is stored,
drawn by chance or asked of a model: everything follows from the seed, a person's key and the city's books.

## Who they are

Three peoples (`folk`), from the key alone, so nobody changes when they move:

| | High Elves (`elf`) | Humans (`human`) | Fairies (`fairy`) |
|---|---|---|---|
| Share (seed 7, day 21) | 39 % | 36 % | 25 % |
| Height (`folk/types.ts` `HEIGHT`) | 2.2 | 1.85 | 0.8, with wings |
| Drawn at, outdoors / indoors | 0.8 / 0.93 of that (`STREET`, `INDOORS`) | | |
| Draws them | glass, books, music, law, maps, the castle, every great house | kitchens, forges, pumps, stores, baths, the wall, visitors | post, lamps, blossoms, tea, honey, buttons, the isles |
| Their way | long robes, circlets, crown hair, a slow stride; high desks, the harp | waistcoats, aprons, kerchiefs, beards; the stove, the anvil | petal skirts and bodices; fly from sill to lamp, work on tabletops, sleep in nests |

A household is of one people; one home in six is mixed; lodgers and newcomers are each their own (most newcomers come
up from Snippville and are human). Each person has a name of their people (elves and fairies have their own given and
family names), an age that fits the people (an elf is grown from 160 to 480), a life (child, young, grown, old), a
build and a trade (538 different trades in seed 7) with its standing.

## How many

| Who | How many | Made by |
|---|---|---|
| In the books (those who earn) | about 1,700: 2 to 4 a home, great house or lodging, 1 to 3 a business | `skerry_trade.py` |
| Kin (too young, too old or too new for the books) | about 7,200: two on every floor of a building, four on every floor of the twenty places, two more for each added room | `skerry_folk.py` |
| Goers (live here, work across the city) | about 2,000: one for every two floors | `skerry_folk.py` |
| The nineteen named citizens | 19, each with a history, a look made by hand and a work of their own | `skerry.json`, `skerry_days.py`; `folk/look-nineteen.ts`, `folk/body-nineteen.ts` |
| In all | about 10,900 | |
| Out in the streets (seed 7, day 20) | 1,690 at noon, 1,750 at 13, 720 at 19, 1,390 at 20, 580 at 22; at 3 the watch, bakers, stokers and dew catchers | `skerry_hours.py` (`GET /api/skerry/day?hour=`) |
| Drawn at once on the page | the nearest 70 of the street within 55 units as full bodies (35 on a small screen), in one crew of 95 with the nineteen; faces for the nearest 30 within 32 units (16 on a small screen); everybody else out as a small figure (up to 2,000, 900 on a small screen), fairies over the roofs with wings | `mount.ts` (`near_`, `FACES`, `NEARBY`) |

## What they are about

- **A day for everybody** (`skerry_folk.slot`): where they are each hour, what they do and why. The first of a home
  works and comes home for supper; the second keeps the house; children go to school; elders walk to the Alder or the
  baths; shopkeepers keep shop; lodgers do odd work for the city; kin work at their trade on their floor and go on
  one errand of it a day; goers cross the city to work. Indoors everybody's doing belongs to their trade or house,
  never only "rests".
- **Errands with a reason** (`skerry_hours.py`, 77 kinds of the books, each with words going and coming back and
  what is carried; on the page `folk/errands-kinds.ts`, at least 60 kinds over the three peoples, by hour and
  weather): the post at 10, 14 and 16, makers carrying to a store, kitchens fetching crates, the lamplighters at dusk.
  No kind is more than one in ten of those out.
- **Squares that draw a crowd** (`SQUARES`, `AT_SQUARE`): meeting the lift at the Landing, the Thunderfoot at the
  station (up the round stairs to the platforms), petitions at the castle, planting at the gardens, haggling at
  Snailshell Oddments, the band at Argent Court, the Steps, the planets at the orrery.
- **Company**: a home sits together at 16 and 21 and eats together; lessons, music, cooking, a sale over the counter,
  a game, a fitting (`rooms/together.ts`); outdoors at least 15 kinds of doing things together
  (`folk/errands-together.ts`).
- **Sleep where there is a bed**: elves and humans in beds, fairies in nests; on a floor without a bed two keep watch.
  Indoors an elf or a human with no bed left lies on a bedroll, a fairy with no nest curls up on a wardrobe or a table
  (`rooms/README.md`).
- **Who finds no way**: in the street a person for whom no way is found between their two doors stays in that hour
  (counted in `Crowd.lost`), as does a fairy that finds no free moment in the air and isn't near enough to walk;
  indoors, while nobody looks at a house, whoever changes floor is put there at once, and while it is looked at they
  walk to the stair and up or down it (A33, `life.ts`).
- **Nobody waves at nothing**: every act a body makes has a purpose (`folk/body.ts`, checked by
  `tests/sky-folk-body.test.ts`): a wave is a greeting by the head, one who looks up shades the eyes, one who points
  holds what they carry low.

## Which code makes them

| Part | Code | Owner while it was built |
|---|---|---|
| Who everybody is, their day, the street's books, who is on each floor | `server/cities/skerry_folk.py`, `skerry_hours.py`, `skerry_trade.py`, `skerry_days.py`, `data/skerry_folk.json` | rules |
| The panel and labels: name, people, trade, doing and why | `src/react/Sky*`, `page/folk.ts` (`labelOf`) | rules |
| Bodies: bones and poses in body lengths, gait, wings that beat, sitting and lying | `folk/body.ts`, `folk/bodies.ts`, `folk/types.ts` | lead |
| Looks: faces, hair, clothes cut over each people's trunk, by trade and standing, from the key | `folk/look.ts`, `folk/look-nineteen.ts`, `figure.ts` (`Crew`, instanced) | lead |
| The street: ways on what is really drawn, errands, flight from perch to perch, the station's platforms | `folk/crowd.ts`, `folk/errands*.ts`, `folk/flight.ts`, `stroll.ts` | life |
| The street planned beside the page, so everybody is out when the city shows | `folk/crowd-worker.ts`, `folk/crowd-engine.ts`, `folk/crowd-early.ts` | rules |
| The nineteen at their places, at their own work | `folk/body-nineteen.ts`, their part of `mount.ts` | lead, then life |
| Inside: every floor furnished, who is on it and what they do with each thing | `life.ts`, `inside.ts`, `upstairs.ts`, `furniture.ts`, `rooms/` | rooms |
| Drawing them all, near and far; a press on somebody says who and their errand | `mount.ts` (`Crew`, the far figures, `passerAt`, the who bubble) | lead |

## Checks

Each was shown to fail on a planted fault: `tests/sky-folk-body.test.ts` (bodies, hands, colours), `sky-life*.test.ts`
(the street and the nineteen), `sky-street-early.test.ts` and `sky-street-speed.test.ts` (the worker, nobody vanishes
when the hour turns), `sky-rooms*.test.ts` (all 770 buildings, 3,526 floors), `sky-audit*.test.ts` (the audit's own),
and the six skerry Python test files in `server/tests`.

**Speed and start-up**, measured alone against the page before the people (`b37ec9566`): frames a second within 10 %
(28.2 against 28.2 in the whole city, 28.2 against 28.6 in Oddments Row right after a move, 28 Dec 13:57); script a
picture 4.8 / 4.9 ms in the middle and 7.2 / 6.6 ms at 95 %; the first picture +8.8 % over eight pairs, with 1,502 of
1,504 of the street out in it (the street planned in the worker, the shaders compiled side by side). Details:
`progress/lead-speed-12.md` in the handoff repository.
