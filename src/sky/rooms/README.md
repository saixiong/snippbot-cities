# High Skerry's rooms: who is on each floor, and what they do there

Built 27 and 28 December 2026, after Lavahold's `deep/life.ts`, `inside.ts` and
`upstairs.ts` (method, not looks). The bodies are the lead's (`../folk/`), the people the rules' (`skerry_folk.py`).

| File | Does |
|---|---|
| `uses.ts` | `USES`: what one does at each of the 50 kinds of thing (deeds, prop, what it gives and where that goes, who may), `SEATS`, `RESTS` (beds, cots, fairy nests and shelves), `LIES` (rugs and lamps), `SAID` (a deed in words) |
| `extras.ts` | what a floor gets besides its plan: scales, clockwork, sewing table, high desk, harp, oven, kneading table, tea urn, lectern, bookcase, wash tub by trade and kind of floor; a fairy shelf on every closed floor (three in a fairy household) and nests over the free floor of lived-in floors |
| `together.ts` | `SCENES`: lesson, reading, music, cooking, shop, game, care, fitting: who leads at which thing, what the others do and where |
| `folk.ts` | which people somebody is (the rules' `folk`, else `peopleOf`), who flies |
| `body.ts` | the one door to the bodies: deed to act, `roomPose`, walking and flying |
| `../life.ts` | the people in one building: spots for each people, ways on foot and in the air, sleep, scenes, the rules' words for the hour |
| `../inside.ts` | which floor each is on: the rules' `floor` first (the kin, two on every floor), then work and home; at night whoever the rules call asleep lies where a bed fits, else on a bedroll |

## Each people in its own way
- **Humans and elves** stand before a thing (`USES`), sit on seats, lie in beds. A high desk is for elves only;
  seats are 0.48 high (a human's knee; the bodies' `SEAT.human` is 0.5) and keep that height in narrow rooms, beds
  are as long as an elf (2.05, 2.3 in an elf's house) and grow at the foot, not into the wall. A cot is for children.
- **Fairies** never sit in chairs or lie in beds. They work on the tops of tables, desks and counters (sitting to
  sew, read and eat, standing to polish and sort), hover before the top drawers of tall things, sit on the top of a
  wardrobe or shelf where there is room under the ceiling, keep a shelf of their own high on a wall and sleep in a
  hanging nest or on their shelf. They fly between, over all that stands and under all that hangs; where the
  straight way is blocked they go round by one or two points to the side, and out of their own shelf or nest
  straight up. Nobody near the fire with wings.
- What is carried away from a thing goes to one of its `to` things on that floor, or to the stairs.
- **Together** every two seconds a floor may begin one scene if two are free; it lasts 30 to 60 s. Who leads is who
  works there; those who join (up to seven at a lesson or music, six at a reading) sit at the seats before it, stand
  two steps behind the lead, or perch near.
- **Sleep**: whoever the rules call asleep lies down; where the rules let people sleep (`skerry_folk.has_bed`) every
  floor has a nest for each fairy of the house and beds where the plan had none. A fairy with no nest left curls up on
  the top of a wardrobe or a table, never on the floor; an elf or a human with no bed left lies on a bedroll.
- **Labels** stand over each one's own head (`alone.ts` `stands`, scaled by their height).
- **The rules' words lead**: "Has lunch" eats at a table (any seat, a perch, or standing with a bowl when none is
  free), "Has a rest" sits, "Plays" plays; "Asleep" lies down.

## Checks, and what each caught when a fault was planted (28 December, `run/high-skerry/rooms/plant.py`)
`tests/sky-rooms.test.ts` opens all 770 buildings and places (3,526 floors) with the rules' people at 8, 20 and 3
(`dev/sky-rooms-folk.py`); about 6 minutes. `SKY_ROOMS_EVERY=10` runs every tenth building.

| Check | Planted fault | Caught |
|---|---|---|
| unused: every thing has a use | the globe's row renamed | yes |
| noPlace: two places for walkers on every floor | stand and seat spots dropped | yes |
| noFairyPlace: a fairy place on every closed floor | no spot for wings | yes |
| goesNowhere: what is carried has somewhere to go | a barrel's goods go to a "fountain" | yes |
| tooBig: seats, beds, perches fit every people allowed | fairies allowed on chairs | yes |
| onNothing: a perch rests on something | perches 0.3 over the tops | yes |
| standsInIt: nobody stands in furniture | spots ignore the floor's grid | yes |
| empty: two in on every floor | the rules' `floor` ignored | yes |
| notInBooks: only the people of the books | the first person dropped | yes |
| otherPeople: each of the rules' people | the rules' `folk` ignored | yes |
| notInBed: the asleep lie down | nobody put to bed | yes |
| sharedBed: one to a bed | taken beds not marked | yes |
| wrongBed: a bed made for them and long enough | any bed fits anybody | yes (the first try asked the rooms' own rule and missed it; the check now judges itself) |

`tests/sky-rooms-life.test.ts` lets 70 rooms of every trade live two minutes (about 90 s to run).

| Check | Planted fault | Caught |
|---|---|---|
| each people in its own way | high desks open to all | yes |
| sizes fit (hips on the seat, feet on the floor) | seats 0.4 higher in the pose | yes |
| a fairy's flight over what stands, under what hangs | cruise at a fixed height | yes |
| doing things together, facing who leads | nobody turns to the lead | yes |
| walking or flying to bed | they appear in bed | yes |
| what they do is what the rules say | the rules' words ignored | yes |

## Numbers
- 43 kinds of thing in the city before, 50 now with the fairies' own; every one has a use.
- In the 70-room sample, two minutes: about 130 lessons begun, 60 music, 40 games, 25 cooking, 16 sales, 7 readings, 7 fittings; over 200 flights.
- Floor areas for people by size: `dev/sky-rooms-areas.mjs` (505,000 square room units in all).
- Beds and nests per floor for the rules: `dev/sky-rooms-beds.mjs` (2,940 beds, 11,941 nests and fairy shelves before the beds of 28 December 01:50).

## Stage 2 (28 December): the tour, six sizes, forty pictures
- `fill.ts` + `space.ts`: while a round spot over 6 m across is empty on a floor, a group of what the floor is for
  (a round table with chairs, a long table, two armchairs, a bench between plants, bookcases back to back, crates,
  a workbench, a sick bed behind a screen ...) goes into its middle, a metre clear all round. Before: 962 of 3,526
  floors had such a spot; after: none (check `bare`).
- A noble house's forecourt and back yard (the plinth outside its walls, the "pale slab" of audit r9) are flagged,
  with a runner up to the porch, box in pots, two benches and two lamps (`Inside.court`, check `court`).
- On floors of 150 square units or more people take the post, seat or spot before a thing furthest from those already
  there, the first at one end; groups there are of a few (`life.ts` `gather`). Check `corner`.
- A basket for every forty square units hangs over a floor where fairies sleep; the other fairies of the house sleep
  on shelves of their own on the walls (a room under sixteen baskets was no room to look into).
- `tests/sky-rooms-sight.test.ts`: every floor of all 770 as the page shows it (camera of `mount.ts`, cut of
  `shell.ts`) in Node, four minutes: rays to the floor a metre over it (`wall`), the outline within the free part of
  the picture (`off`). Two floors looked at in the browser and kept: the orrery (its rings) and the gardens' top terrace.
- `dev/sky-rooms-tour.mjs`: the tour on the city's own page (hover until the name shows, click, every floor by its
  button, All floors, Exterior, See Inside, Back), "less motion" so camera moves end at once, restartable, TIME
  seconds per run, SHARD=1..3 with their own PORT and run folder. `dev/sky-rooms-sizes.mjs`: twelve buildings at one
  size; cut off, under another, under 12 px, a broken word, an ellipsis.

| Check | Planted fault | Caught |
|---|---|---|
| bare: no empty spot over 6 m | the fill left out | yes |
| corner: three awake are not in one corner of a big floor | no spreading | yes |
| court: a noble forecourt is flagged | no court | yes |
| wall: nothing of the outside before the open floor | walls that never open (shell.ts) | yes |
| off: the floor within the picture | the camera's fit too close (in the check's copy of it) | yes |
