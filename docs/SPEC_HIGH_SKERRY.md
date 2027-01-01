# High Skerry, as built

A silver city on a rock in the sky, above a town called Snippville. This is its design; change it with the code. Its interface is
the one of every city: [SPEC_CITY_INTERFACE.md](SPEC_CITY_INTERFACE.md).

## 1. What must stay true

- **Code decides.** Only code changes stock, snippbits or permissions. What citizens or agents say never does.
- **No model needed.** The city, its weather, its trade and its people's days run without one. A model writes
  only voices in a talk, and only when one is given. Running the city makes no paid call.
- **The same city gives the same answer.** Nothing is left to chance: weather follows from the seed, the hour and
  where the city heads; trade and names from the seed and what happened before.
- **Closed books.** Snippbits there = what it began with + what came up - what went down. Nothing makes or
  loses one on the way.
- **Rules and drawing agree.** Both have the same 750 buildings and 20 places, held together by tests.
- **It doesn't get slower**. Measured alone, the same machine and views as
  before: pictures a second not lower than before; at most 6 ms of the page's script a picture in the middle and 8 ms at
  the 95th percentile, over the whole city and close to Snailshell Oddments; start-up at most 10 % longer. The measure is
  `dev/sky-folk-street.mjs` "rate", and `inspect().spent` for the script's time.

## 2. Where things are

Rules: `server/cities/`, standard library only. Each uses only those before it.

| File | What |
|---|---|
| `skerry_sky.py` | Weather, forecast, the Stormglass and its force field |
| `skerry.py` | 20 places, their actions, stocks and refusals. Texts in `data/skerry.json` |
| `skerry_trade.py` | The 750 buildings as households and trades. `data/skerry_trades.json` |
| `skerry_days.py` | The 19 citizens' work, meals and evenings; the hour as a whole |
| `skerry_folk.py` | Who everybody is (people, name, age, build, trade, standing), the kin, where each is in any hour and why, and who is tied to each building and place. Words in `data/skerry_folk.json` |
| `skerry_hours.py` | The day for the page: the streets of an hour, or the floors of one building (section 12) |
| `skerry_truth.py` | Whether a spoken line fits the record |
| `skerry_rooms.py` | What somebody asked to be made different: rooms, furnishings, paint, light, sky (section 10) |
| `skerry_life.py` | The database, talks, and an agent's tools (`Hands`) |

Trial page and its chat: `server/skerry_page.py`, `server/skerry_chat.py`.

Drawing: `src/sky/`, TypeScript and three.js. Page: the one of every city (section 3).

| File | What |
|---|---|
| `plan.ts`, `register.ts`, `names.ts` | Where everything stands; the 750 buildings; their names |
| `kit.ts` | Solid shapes, one mesh for each material. `own()` marks which triangles are one building's |
| `city.ts`, `wonders.ts`, `train.ts` | Houses, wall, castle; the 20 places; the Thunderfoot |
| `alone.ts` | One building by itself, in a scene of its own, at the very place and size it has in the city |
| `move.ts` | The camera's springs and flights; laying one picture over another |
| `clear.ts` | How the eye stays over the ground, and where a drag takes the picture. Numbers only |
| `shape.ts`, `levels.ts` | The outline of a building's walls at any height, cut from its own drawing; where its floors lie |
| `shell.ts` | The outside as something that opens: walls, roofs and undersides that make way for the eye |
| `grow.ts` | Added rooms: a storey under the roof, with the roof lifted onto it |
| `layout.ts` | Rooms and stairs on a floor of any outline, and the ways one can walk |
| `floors.ts` | What each floor of a building is for |
| `inside.ts`, `upstairs.ts`, `furniture.ts` | All floors of a building and its stairs; the known room of every trade and place; 32 kinds of rooms over it; what stands in them |
| `figure.ts`, `stroll.ts`, `life.ts` | People: their bodies and faces; what they do in the streets; what they do in a house |
| `views.ts` | First-person: train, balloon, observatory |
| `air.ts`, `tempest.ts` | Sky and cloud; rain, snow, lightning, the crystal and its field |
| `mount.ts` | Renderer, camera, labels; what is drawn at a point |
| `plug.tsx`, `content.tsx`, `theme.css` | What High Skerry hands to the one interface |

## 3. Interface and controls

The page is the one of every city: every button, what the mouse, keys and fingers do, what a click does and what is in the
panel are in [SPEC_CITY_INTERFACE.md](SPEC_CITY_INTERFACE.md). High Skerry's part of it is `src/sky/plug.tsx`,
`content.tsx` and `theme.css`; its page is `dev/city/sky.html`. Below is only what is High Skerry's own.

**How the camera keeps over the ground** (`clear.ts`):

- Over the island the whole view is lifted, eye and middle by as much, so it looks the same way from as far off. It begins
  to rise before the edge and comes down after it, at most 1.2 up for each unit nearer to what is higher.
- What the hand did up and down and what the ground did stay two things. A drag begins from what one sees; past the edge
  the view comes down by all that the ground had lifted it, and only what the hand did is left.
- A drag moves the picture straight across from what one sees. It is a function of where the hand is and nothing else, and for
  each unit of the hand the eye goes 2.3 at most: there is no pixel at which it leaps, not beside a ridge, at the rim nor at
  the lowest.
- To the side and up it goes over the ground. Down it stops there when one looks along the ground (0.3 radians or less). The
  steeper one looks, the more a way down is a way over the city: then it goes on, and only what the ground lifts it on the
  way is taken off the hand's way.
- The picture's middle stays within 115 units of the island's, between 45 under it and 150 over it. At a limit it goes to
  the nearest place to the hand, so at the rim it slides along it.
- The eye stays over the ground on flights too, also on the one to a ride and back. When a building comes up by itself the
  lift goes little by little, from when one sees more of the building than of the city.

- On the flight to one building another can be clicked, until the city has half faded. A double click does what a click does. A building that is
  turned or moved by hand on the way stays as it was left.
- From afar the castle's towers are the castle. Near one, or after it was chosen in the panel, it is itself.
- Clicking a citizen one can know or an agent says who they are and opens their page. Somebody passing by says who they are.
- Clicking the crystal opens the Wind House, where it is worked.

## 4. A building by itself, and its inside

**Outside.** The building's own model, cut out of the city's drawing, on a dark ground and fitted to the free part of
the window. Wheels, sails and planets go on turning. A house without a shop front gets a door here, which would be too
small to see in the streets; noble houses (a portico) and gates get none. A building opens with its front to the eye.
Every one of the 770 (750 buildings and 20 places) can be looked at like this.

**Inside.** This is what a click opens: the whole house cut open, **with all its floors at once**. For a tower too tall
to read like that, the list of floors opens any one of them.

- **The rooms have the shape of the outside.** Their walls aren't designed apart: the building's own drawing is cut
  through at every floor, and the outline found there is the floor's. A round tower has round rooms, the teapot has the
  belly of a teapot, the castle its halls and towers. A test cuts every floor of all 770 and measures how far its edge is from a wall
  one sees outside: 0.12 is allowed, 0.075 the most there is, over 3,522 floors. With the four below that is 3,526.
- **Floors lie where the windows are.** Houses and towers have one for each row of windows (`ROW` in `plan.ts`), and a test
  counts the windows that are drawn. The 20 places are listed by hand in `levels.ts`, for each is built in its own way.
  Four floors have an outline said by hand, for no wall goes all the way round them: the first over the ground floor in
  the kitchen, the Seed Library and the Far Observatory, and the 11th over it in the Wind House. The rules know the numbers too
  (`House.floors`, `skerry_houses.json`), and tell agents.
- **What isn't a room isn't a floor:** steps, balconies, porticos and bridges.
- **Nothing stands before or hangs over a floor one looks at**, also no moving part such as the basin's water. With one floor open, every part of the outside between the eye and that
  floor's outline isn't drawn, from whatever side one looks; nor can it be clicked. Furniture always stays.
  With all floors open, only the walls that turn to the eye go, and what stands out from them on that side. The roof over the top floor stays.
- The room a trade or place is known for is on the ground floor, or on top where that is its sense (lighthouse, bell
  tower, observatory, station). Over it: work and store rooms, then the rooms of whoever lives there, then an attic. In towers
  a window seat comes between. Every floor is reached by a winding stair, but for the Upside-Down Supper House, which hangs: nobody climbs from its highest room to the way in.
  It stands at the side, and nothing is in it, in front of it or through a wall (tested for all 770).
- The list of floors says what each is for and how many people are on it.
- Looking at one floor lifts those over it away, and they can't be clicked from then on.
- The same building is always furnished the same, but for what somebody had changed.
- Who keeps, owns or works there is where the trade is; who lives there is on a floor one lives on. Nobody stands in
  furniture or in somebody else (tested for all 770). The panel says which floor.

**The way there and back is one move.** City, building and inside have one camera and one place in the world, so
nothing is cut: the camera flies over the roofs to the building, the city fades when it is nearly there, the building turns
its front to the eye, and the outside goes from the roof down to the foot, with the floors behind it. A move can be
changed at any moment and goes on from where it is. Going into a first-person view and back is a flight too, round
the city with the eyes on it. Whoever asked for less motion gets each picture at once.
`scripts/check-sky-alone.mjs` measures this picture by picture.

**What people do.** Everybody has a face, arms and legs, of their own people (section 12). In a house they work at what stands there, sit down, carry something over and
talk with one another, and walk round the furniture. In the streets they walk, stop, wave and talk; those far off are
drawn simpler, since a face can't be seen there. With less motion asked for they stand still.

**The people** are those the rules tie to it (`GET /api/skerry/inside?of=<id>`, `skerry_folk.inside`; any hour of
today: `GET /api/skerry/day?hour=<h>&of=<id>`). Who they are and what they do is section 12.

| Tie | Who |
|---|---|
| keeps | Runs it. A gold ring over the head |
| owns | The noble house that takes the rent, or whose house it is |
| works | Has work there |
| lives | Lives there |
| visits | Came by this hour: a citizen, an agent, or the person at the screen |

- Somebody who is out now is drawn pale and the label says "out now". With more than nine people the labels are names only.
- 19 citizens have names and lives written by hand. Everybody else has a name of their own, made from the seed and
  from where the city found them or when they came up. They **keep it when they move**: a lodger who takes over a shop is
  the same person there. Whoever failed with a shop isn't its next keeper. How many people a
  building has is the trade's own count.
- Nobody is in two buildings at once, at any hour: `skerry_folk.slot` says where each is (section 12).
- A shut shop shows the noble house that owns it. A home or another building with nobody left in it shows the neighbour
  who has its key.
- A castle-owned or public place has no private owner: it says "The city".

## 5. First-person views

| View | From | For an agent |
|---|---|---|
| Ride the train | The Thunderfoot's roof | `ride` at the station |
| Balloon ride | A basket that rises from The Landing and flies round the city | `balloon_ride` at The Landing, 1 snippbit. Told in words: weather, train, and how four places stand |
| Observatory | The Far Observatory's glass, which looks into a mirror hung high above it | `observatory` at The Landing, free, with a place to look at. Told in words: that place now, and the sky in 3, 6 and 12 hours |

The Rides menu only looks, and costs nothing. Doing it at The Landing is an act: it is paid, recorded, and
starts the same view. No balloon goes up for money in a storm or snow, unless the force field is up.

## 6. Money

The currency is the **snippbit**. In the code a purse still
counts `bit`. "Silver city" is the colour of its stone and stays.

## 7. Weather

`clear`, `cloud`, `rain`, `storm`, `snow`. It comes from the seed and the hour, changes about every six hours, and can
be foretold: the page shows 3, 6, 9 and 12 hours ahead.

- Out of 100 six-hour blocks, about 9 are storm, 10 snow, 29 cloud and 52 clear, before the next line.
- **Rain lies in one direction.** It falls when the city heads that way, instead of cloud or clear sky. So steering
  matters, and rain is wanted: it is the city's water.

What an hour of bad weather does when nothing holds it off:

| | Storm | Snow |
|---|---|---|
| Stores | 4 crates of food spoil | 2 flasks of lamp oil go for warmth |
| Buildings | Lightning hits one (45 of 100 wear), wind wears others in ten blows (8 each; one can be hit twice) | |
| Gardens | Unripe beds are beaten back an hour | Nothing grows |
| Water | It rains into the cistern and the tank | |
| People | After supper citizens go home; the crowd stays away from the great places | The same |
| Balloon | Doesn't go up | Doesn't go up |

After three such hours in a day, the terraces bring in half. The numbers are at the top of `skerry_trade.py`.

**Drawn:** darker light and closed cloud, rain, snow that lies on roofs and melts, lightning at least five seconds
apart. With less motion asked for there is no flash and nothing falls.

## 8. The Stormglass and the force field

A crystal in gold rings over the castle's highest tower, worked from the Wind House. It closes a force field round the
whole city, chained rocks and all.

- **It is one clear dome of glass** (`glass.ts`), and what is drawn is the light on it, nothing else: no line, net or
  edge. The light of the sun or the moon lies on it as a long glint down one whole side, from the crown to the foot,
  with subtle changes in brightness across the glass and no visible seams. The rest of the dome stays clear. The glint goes round as one goes
  round the city, and it never lies before the middle of the city. Looked down on, the dome clears nearly altogether, so
  the streets are read, and from close by it steps back. It is all in the picture from every direction, also in a phone's narrow one: there
  the glint is narrower, and from nearer by weaker. It is on one side only: with the light right behind one or right
  ahead it stays where it was, and goes over in about a second once the light is clearly on the other. By night it has a
  fifth of its strength, or it would lie on the dark city like milk. Behind a storm the glint is dimmer, and lightning lights up the shards round where it strikes.
- **That it is up** is said in the bar, and by the crystal: it is brighter, with a glow that rises from it and is lost in
  the air. With little charge the crystal and the glint turn amber.
- **It holds off** storm, lightning and snow, with every effect in section 7. **It lets rain through**, since rain is the
  water. The sky outside stays as it is.
- **Charge** 0 to 100, begins at 50. An hour against bad weather costs 8, any other hour 1. At 0 the field goes out.
- **It is charged by** an hour of clear daylight with the field down (2), a flask of oil (15), a lantern (25) or a jar of
  thunder (50).
- **Raise, lower, charge:** `raise_field`, `lower_field`, `charge_crystal`. Anybody there may, a person or an agent.
- **By itself:** Linnet Voss, who keeps the Wind House, charges it, raises it before bad weather and lowers it after.
  With nobody watching the city still guards itself, as long as there is oil.

## 9. What an agent sees and can do

The same as a person, in words, from the same state: the weather, the forecast, the field and its charge, who is in a
building (`look_inside`: each with their people, age, what they do there and what they do now; past 14 people the rest
are counted by people), who else is at a place (`look`: "Mott Darrow (mott, Human)"), and every action of a place.
A citizen in a talk is told their own people and age, and that the one they talk with is human. An agent that lives in the city can't change weather or give itself anything; the one in the chat can, for whoever asks it (section 10). The
truth check knows the weather, the field and everybody's work, so an untrue line about them is sent back.

## 10. Having it changed, and the chat

**What can change** (`skerry_rooms.change`, the only way in):

| Order | What |
|---|---|
| `add_room`, `take_room` | A storey under the roof, inside and outside; at most 3 on a building |
| `furnish` | Makes a floor one of 32 other kinds of room |
| `add_thing`, `take_thing` | Puts furniture on a floor (27 things, at most 12 put on one floor), or takes it away |
| `paint` | Walls, floor and brightness of a floor or a whole building |
| `sky`, `light` | The weather over the city for up to 48 hours; the hour it is lit as |
| `undo` | Takes back the last change; 40 are kept |

- It is kept in the city's own state under `made`, as a few words for each floor and never as a drawing. It is
  still there after a reload or a restart. Each change has a line in the log on the Chat tab, with "Undo the last change".
- An order is checked whole before anything happens, and refused with a reason. What isn't on a floor can't be taken away.
- Changes cost no snippbits, and a room doesn't change the trade: a kitchen furnished as a library still sells soup.
  A weather that was asked for is real, though: a storm spoils food and wears houses like any other (section 7).

**The chat** is with an agent of the user's own Snippbot; the city has none of its own. The page sends each message with
what is on the screen, in words (building, floor, furniture, who does what, light, weather) and as a picture. So
"here" and "this floor" mean what one looks at. A building that is named wins over the one on the screen.

- **Two tools and no others:** `skerry_look` and `skerry_change`. They lead back to the page's server with a key made
  anew at each start.
- The browser never gets the sign-in or the key. The server answers this computer only.
- What the page says is outside content to Snippbot, guarded like any web page.
- A message that didn't arrive goes back into the box, with the reason. One answer is written at a time.
- The server refuses the Snippbot in daily use (port 18781) unless it is started with `--live`. A recording of the city has no chat.

## 11. Proof

| What | Where |
|---|---|
| Rules of weather, field, names, rename | `server/tests/test_skerry_sky.py` |
| The rest of the city's rules | `test_skerry.py`, `test_skerry_days.py` |
| The people: peoples, names, old saves, kin, two on every floor at 8, 20 and 3, the day, the street, what agents are told | `server/tests/test_skerry_folk.py` |
| The people on the page: panel, labels, the sentence for somebody in the street, the day route | `tests/sky-folk-page.test.tsx`, `test_skerry_page.py` |
| Every building has its own model; everybody in a room stands on its floor and in nobody else | `tests/alone.test.ts` |
| Every floor ends at the walls seen from outside, and has walls to stand in | `tests/shape.test.ts` |
| Added rooms on every building; what was changed is drawn | `tests/grow.test.ts`, `tests/alone.test.ts` |
| Rules for changes; the page's server and the chat, against a pretend Snippbot | `test_skerry_rooms.py`, `test_skerry_page.py` |
| The page and its chat | `tests/sky.test.tsx` |
| The bar at six sizes; hover, See Inside, click, Exterior and back on all 770; faces and movement | `scripts/check-sky-ways.mjs` |
| The eye under a hand: over the ground on a turn, a drag, a flight and while zooming; never nearer, never tilted, no leap in 2,500 drags; the lift comes down past the edge | `tests/sky-steer.test.ts` |
| The same as the page draws it, on every flight, picture by picture | `scripts/check-sky-eye.mjs` |
| The glass, asked of its own shaders without a graphics card (`tests/glsl.ts`): the glint on the light's side, whole and in the picture, one and no second, over to the other side in about a second; a phone's shards | `tests/sky-glass.test.ts` |
| The force field in a browser, each view by itself: from 32 views on a desktop (24 from the side, 8 from above) and 16 on a phone, by day, at night and in rain: no line, no step, no edge, no second stripe, the city read through it. From the side also: one side only, one piece from top to bottom, all in the picture, 2.5 degrees at a time all the way round, and the change of sides in motion | `scripts/check-sky-field.mjs` |
| That each of these measures finds the fault it is for | `tests/sky-field-check.test.ts` |
| All 770 opened alone and inside in a real browser, people compared with the rules; controls, views, weather, field, phone | `scripts/check-sky-alone.mjs` |
| The city as a whole in a real browser | `scripts/check-sky.mjs` |

## 12. The people: how they are made and what they do

Nothing here is stored, drawn by chance or asked of a model. Everything follows from the seed, a person's key and the
city's books.

**Who is counted.** The books (`skerry_trade`) count those who earn: 2 to 4 in each home, great house and lodging, 1
to 3 in each business, about 1,700 in all. Each has a key that never changes, `<house>.<n>` for those the city began
with and `new.<n>` for those who came up later. Beside them are the **kin**, who are too young, too old or too new for
the books: `kin.<house or place>.<n>`, **two for each floor of a building, four for each floor of the twenty places,
two more for each added room**, each on their own floor (`floor` = n // 2, n // 4 in a place), and **one more for
every two floors who works across the city** (a "goer", `is_goer`, on floors 0, 2, 4 ...). About 7,200 kin and 2,000
goers. With the nineteen citizens, about 10,900 people.

**Three peoples** (`folk`): High Elves (`elf`), Humans (`human`), Fairies (`fairy`). From the key alone, so it never
changes, wherever somebody moves:
- A household is of one people, picked by the kind of its building and the part of the city: glass, books, music, law,
  maps, the castle and the great houses draw elves; kitchens, forges, pumps, stores, baths and the wall draw humans;
  post, lamps, blossoms, tea, honey, buttons and the isles draw fairies. Every great house is of the elves.
- One home in six is mixed: the second, fourth ... of it are of another people.
- Lodgers and newcomers are each their own (newcomers: 48 % human, 28 % elf, 24 % fairy: most come from Snippville).
- Kin are of their house's people, four in five; the rest from anywhere.
- The nineteen are as `skerry.json` says: elves Philippa, Ambrose, Isaura, Corvane, Celestine, Ysolde; fairies
  Oona, Hollis, Linnet; the other ten humans. Each has an age and a build written by hand.
- Visitors and agents are human: they come up the lift.
- In all (seed 7, day 21): 39 % elves, 36 % humans, 25 % fairies.

**Names.** Humans keep the city's old lists. Elves and fairies have their own: 60 women's and 60 men's given names
each, and family names made of two halves (elves 20 × 16, "Silverbough"; fairies 16 × 12, "Dewdrop"). A household
shares its family name, also whoever married in; a great house's family name is the house's; lodgers have their own.
Kin share their house's name two times in three. Nobody shares a name with anybody, books, kin or citizens.
**A city saved before the peoples keeps every name** (`trade["names"]` is missing there, `skerry_folk.version` = 1):
its people get a people but keep their old names, its newcomers are named from the old list as before, and its new
kin take names that no newcomer will reach. A new city has `names: 2`.

**Age, build, sex.** `life` is child, young, grown or old, with years that fit the people (an elf is grown from 160 to
480, a fairy from 29 to 80). Children are only ever the third or later of a home or great house, or kin (one in four
in a home, one in ten in a shop, one in thirteen in a lodging, never in a place); goers are grown. `build` is slight, slender, lean, sturdy, broad or stout, weighted by people (no broad elves). `sex`
follows the given name.

**Trade and standing.** `trade` is a plain word for the page's tailor (baker, glassblower, lamplighter, post fairy,
star chart copyist, terrace gardener, head of a great house: 538 different ones in seed 7); `work` the same as a
sentence ("Keeps The Left Glove, a glove shop"); `rank` the standing in words (noble, master, journeyman, hand,
labourer, apprentice, lodger, of the household, child of the house, elder of the house); `standing` 0 (a hand) to 1 (a
great house). Kin of homes and lodgings, and goers, have the trades of their people (`data/skerry_folk.json`,
`trades`: 12 for elves and humans, 10 for fairies), each with the errand it sends them on, where to and between which
hours; their line says that trade first ("Blows glass for lamps and windows. A cousin who came up for one summer").
Kin of a shop learn its trade (its hand), kin of a place are its hands.

**A day for everybody** (`skerry_folk.slot(state, who, hour)`): where they are (a building or place, or out in the
streets), what they do, the way they walk in that hour (from, to, kind of errand) and whether they sleep.

| Who | Day |
|---|---|
| First of a home | Breakfast 6 or 7, walks to work at 7 or 8 (the home's `job`, or the garden terraces), works till 19, lunch at 11 to 14 (out at a kitchen near work two days in three), home at 19 for supper, one evening in three at friends 20 to 22, sleeps 22 |
| Second of a home, adults | Keeps the house, a chore for each hour; goes out at the household's hour; a call at 16 one day in three; out for the evening at 20 one day in two |
| Children | School 9 to 13 or 14 in a room of one of the three nearest schools (kin's children two days in five), play at 15 one day in two, sleep at 20 (kin's at 21) |
| Elders | A walk to the Alder, the teapot, the baths, the gardens or the court at 10 one day in two; sleep at 21 |
| Head of a great house | At home; at 11 to one of the houses it owns, for the rent |
| Family of a great house | Every other one spends 10 to 17 at the court, the orrery, the Ninefold Table, the gardens, the Seed Library or the teapot |
| Who keeps a business, and helps | In it, working while it is open; sleeps 23 to 6 (late houses 3 to 10). The watch and the shelters by turns, day and night |
| Lodgers | Odd work for the city 9 to 17 at the Landing, the gardens, the station, the cistern, the engine or the Cogworks; out for the evening at 20 one day in two |
| Kin | On their floor at their trade (or a chore at its hour); one errand of their trade a day four days in five (fairies two), never at 3, 8 or 20; the night watch sleeps by day. Kin of a business go out on its trade's errand (`SHOP_ERRANDS`: parcels, calls, notices, mending, deliveries, the lift), kin of a place on the place's (`PLACE_ERRANDS`); a fairy never hauls a load (`HEAVY`). Grown kin of homes, lodgings and great houses spend up to three hours a day, 9 to 18, in a shop or tea room near by |
| Goers | To work across the city at 7, 8 or 9, home at 17 or 18, out at 20 one evening in three (lamplighters every evening); bakers, stokers, dew catchers and the watch are out at 3 and sleep 9 to 16 |
| Citizens | `skerry_days`, as before |

An evening out (grown kin at 19, one in three; goers and the books' adults at 20, two in three and one in two) is one of
thirteen (`_EVENINGS`: a show, supper or a concert at a tavern, a cup, a walk, a look, a dance, the band, the stalls or
the Thunderfoot at a square, friends, the post). No kind of errand is more than one in ten of those out at 10 to 16 and at 20 (tested); at 7 to 9 and 17
to 19 most walk to work or home.

**The squares.** Eight squares draw the crowd (`SQUARES`): Snailshell Oddments, the station, the Landing, the gardens,
Argent Court, the Steps, the castle and the orrery, each with its own reason (`AT_SQUARE`): meeting the lift at the
Landing, the Thunderfoot at the station, petitions at the castle, planting and picking in the gardens, haggling at the
stalls of the Oddments, the band at the court, watching the crowd on the Steps, the planets at the orrery. Half of the
shopping hours of those at home go to a square, goers eat their lunch at one, and five evenings out in thirteen end at
one. Seed 7, day 20: 49 to 114 end at each square at noon, 57 to 100 at 13, 68 to 95 at 20 (tested: 40 or more at 12, 13
and 20; audit A19, review 12 and 13). No building or place holds more than 80 at once (`MOST_IN`); who comes after that
waits outside.

**Company.** A home sits together in its sitting room at 16 and at 21 and eats in its kitchen at each one's meal hours;
the children go to the nearest of three schools with a room for lessons (the books' every day, the kin's two days in
five), each in one room of it; supper out is at an inn, a tavern or a late kitchen. Tested: four to eight in at least
60 % of the sitting rooms at 21 and of the kitchens at 19, 40 % of the sitting rooms at 16 and of the lesson rooms at
11; a median of four or more at the taverns at 19 (review 11 and 12).

**Customers.** Who is in a shop or tea room for an hour is listed there (`tie` "visits", `kin`, `floor` = the main
floor, "Came in from The House of Many Doors for an hour."), and is out of their own house then. Seed 7 at 11: about 350
in the shops, a median of 32 square units a person on a shop's main floor (`skerry_floor_areas.json`), the Hearth
Kitchen 28 in 164, the baths 21 in 268. No building has more than 80 at once.

Meals come at each one's own hours, so that never more than a quarter have lunch at once. Indoors everybody's `doing`
belongs to their trade or house ("Stitches a torn book back together", "Makes and sells gloves at The Left Glove", "Plays
cards with the family"), never only "rests".

**Nobody is asleep where there is no bed.** `data/skerry_floors.json` says what each floor is for, from `floors.ts`
(`dev/high-skerry-floors.mjs` writes it; a page test compares it with `floorsOf`); bedrooms, lodgers' rooms, bunks,
playrooms (cots) and attics have beds, in a home also the kitchen (a settle bed), the sitting room and the study (a
daybed), and the main room of homes, lodgings and shelters. Such a floor has a bed for every 10 square units and a nest
for every 4 (`places_to_sleep`, from `skerry_floor_areas.json`, which the rooms' `dev/sky-rooms-areas.mjs` writes), at
least two of each, and never more sleep on it: elves and humans in beds, fairies in nests. The page furnishes as many as
sleep there. At night (`_nights`):
- On a floor without a bed two keep watch, taken by turns among the grown kin of the whole house (a different two each
  night); the rest sleep in the beds upstairs, as many on each floor as make two, and who watched sleeps the morning off.
- A building that a rule shuts at 3 (a shop or workplace out of its hours, a place whose keeper is away) needs nobody up.
- In a house with no bed at all, its kin sleep at the lodgings near by and walk there and back; where somebody must be
  in it (the watch), they keep it by night and sleep at the lodgings by day.
- The books' people take their beds first; kin and goers sleep on their own floor while there is room, then on the
  emptiest; whoever finds none sits up on their own floor. Goers out before dawn don't count among a floor's two.
Of 9,194 kin, 481 don't sleep in a day (seed 7, day 21), and 1,739 are up at 3: watch towers, small houses, full ones.

**What the books say happens is somebody in the street.** The household's hour out is the trade's own
(`9 + pick(seed, "out", house, day) % 11`) and goes to the shop `skerry_trade.shop` would pick. Makers carry to a store
twice a day at the hours they make, kitchens fetch crates then, the ware shops `_lift` picks carry to the Landing, the
watch walks every other hour, the post goes round at 10, 14 and 16. Whoever carries for a business then isn't the one
who goes shopping, if there is another.

**The street** (`skerry_hours.day(state, hour)`, `GET /api/skerry/day?hour=<h>`): one row for each who walks in that
hour, `[key, from, to, kind, folk]`, the words of each kind (`KINDS`: 77, each with `go`, `back`, what is carried out
and home, and whether they come back in the same hour), and of each walker name, sex, age, build, trade and standing.
Every kind also has `like`, the nearest code of the page's table of errands (`folk/errands-kinds.ts`), and `props`,
what is carried in that table's words. Seed 7, day 20: 1,690 walk at noon, 1,750 at 13, 720 at 19, 1,390 at 20, 580 at 22 (to the lodgings); at 3 o'clock
the watch, bakers, stokers and dew catchers. Noon is about 300 KB. Tested: 450 or more at 8, 700 at 19, 500 at 20, 300
at 22, 600 at noon with 150 fairies, 60 to half of noon at 3.

**The street when the page opens, and when an hour passes** (A24). The street's worker (`folk/crowd-worker.ts`) is
begun by the page as soon as it opens (`warmCrowd` in `SkyView.tsx`, from `folk/crowd-engine.ts`) and starts by
itself: it asks the city's server for the hour and that hour's street, reads life's map of the outdoors worked out
ahead (`folk/errands-baked.ts`) and plans everybody with life's `Crowd`. The page's crowd is `EarlyCrowd`
(`folk/crowd-early.ts`, the same calls as `Crowd`), which shows that plan. Whatever needs the page's own thread waits
while the city's start-up holds it (from about 1 s until ready): a fetch made at 0.7 s was read only at ready, and a
worker that waited for a message began only then; so the worker waits for nothing from the page. Measured on a
loaded machine: worker begun at 0.85 s, the hour planned at 10.6 s, ready at 12.7 s, 1,506 of 1,509 out at ready
(life's crowd alone: 90 % out 14 to 17 s after ready, alone). When an hour passes the worker plans the next while
the last hour's people stay out; then whoever goes on with the same errand goes on, whoever isn't sent out any more
walks on until they stand at one of their doors (20 minutes at most), and whoever has a new errand sets off on it
once in: nobody vanishes, and the squares stay as full as they were (`tests/sky-street-early.test.ts`: 839 on their
way in, none vanished). Without workers, or where the map was made for another drawing, life's `Crowd` plans on the
page as before. Planning an hour takes 6.5 s of a computer's time (vitest, 13:00): the fairies' times are counted
for runs of moments at one point at once (`Spacer.count`, 12.7 s before), and no search is begun between two pieces
of ground or air that don't hang together (`piecesOf`); `tests/sky-street-speed.test.ts` holds both to the slow ways.
`dev/high-skerry.fill.mjs` measures start-up, those out at ready and an hour that passes.

**Two on every floor at 8, 20 and 3**, in the rules: the kin are in then whatever their trade, so every floor of all 770
has at least two who are in, with their floor, at those hours, but for buildings a rule shuts at 3 (tested; `inside`
says `shut`). Whoever sleeps is in a bed, at home or at the lodgings.

**What a person shows** (each entry of `inside`): `folk`, `age`, `life`, `build`, `sex`, `trade`, `work`, `rank`,
`standing`, `doing` and `why` (words written by code), `asleep`, `floor` (kin and customers; at night the bed's floor),
`kin`; and of the building `shut`, `ties` and `hour`. `people` is cut at 160; `ties`
says how many there are. The panel shows "High Elf, glassblower, 259 years", what they do now, why (on hover) and
whether they are out; the citizens' list and pages show their people and age. Labels: `labelOf` in `src/sky/page/folk.ts`
("Aranel Lightbrook, High Elf, glassblower, out now"), for the drawing to use.

**The recording** keeps each building whole once and then, hour by hour, only who came or went, fell asleep or does
something else (`moved`), so that 10,900 people over 24 hours stay a file of some megabytes.

## 13. Open

- As in a doll's house, some pieces of the castle's roofs hang over its open floors, and low domes in front of a floor
  are cut where they stand in the way.
- No real phone has opened it, only a phone-sized window.
- The rooms are made by role and trade from one library, so two shops of one trade look alike.
- From the observatory some places in front of the castle are partly hidden by what stands before them.
