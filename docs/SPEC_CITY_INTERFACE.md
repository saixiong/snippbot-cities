# One interface for every city

Every city of this repository has the same page: the same buttons in the same places, the same mouse, keys and fingers, the
same panel. It comes from one module, `src/city/`. A city adds only what is its own: its drawing, its
content and its colours. Whoever has learned one city can use all of them.

**This is the one description.** Where another document says otherwise, this one counts. It holds for High Skerry,
Lavahold, Northhold, Zionnel and Labyrinth, and for every city after them.

Two rules carry it:

- **A name is its building.** Wherever a building's name is pressed (written on the picture, over it with "See Inside", in a
  list, in a sentence of the news), the same happens as when the building itself is pressed: one goes inside.
- **Same place, same word.** A control that a city has is where it is in every other city and says the same. One that it
  hasn't (sound, levels, a great event) leaves no gap and no grey button.

Contents: [1 The page](#1-the-page) · [2 Mouse, keys and fingers](#2-mouse-keys-and-fingers) ·
[3 What a click does](#3-what-a-click-does) · [4 The panel](#4-the-panel) · [5 On a phone](#5-on-a-phone) ·
[6 What is a city's own](#6-what-is-a-citys-own) · [7 A new city, step by step](#7-a-new-city-step-by-step) ·
[8 How it is checked](#8-how-it-is-checked) · [9 Results](#9-results)

## 1. The page

A bar on top, the picture under it, a list of floors or levels at the picture's left, the panel at its right. Nothing of the
bar covers the picture. The middle of the picture is always the middle of what the panel leaves free.

### The bar, first row: where one is

| Part | What it shows | Pressed |
|---|---|---|
| "↓ Leave", or the name of where one came from | Only when the page was opened from somewhere | Goes back there |
| Name of the city, and how many live there | On a small screen the city's day and hour instead of the people | |
| The weather, and a second line where the city has one | In the colour of a warning when something is wrong out there | Opens the City tab, and the panel with it when it is away |
| Day and hour | "Day 2, 14:00" | |
| Where one is | "The Copper Kettle, all 4 floors" ("both floors" for two), "Its outside.", or the ride with "Drag to look round." Empty in the city | |

### The bar, second row: what to do

In this order. It is always two rows on a screen narrower than 1840 pixels (but for a phone on its side, section 5), so nothing moves when a building opens. Where not
all of the buttons fit, their row is swiped (with a mouse: the wheel over it), and it fades on the side where it goes on. The
group View stays where it is, at the end.

| Button | When | What it does |
|---|---|---|
| **Whole city** | In the city | Shows all of it, on every level |
| **Back to the city** | In its place, while a building is open or on a ride | Out of the building or the ride. The city is seen from near what was open |
| **Exterior** / **See Inside** | While a building is open that has an inside | Its outside, and in again |
| **Rides ▾** | Where the city has rides | A menu with a line about each. One that doesn't go now is grey and says why. Under "Watch": the city's great event |
| **Light ▾** | Always | "City time", "Day", "Dusk", "Night", and a slider for any hour. It is only the light of the picture; the city's time goes on, and nobody goes anywhere for it. What stands where by the hour stays too, as the height of Zionnel's fog. (A show, and a ride by night, take the whole city to their hour until they end; another light chosen on such a ride changes the light alone.) The button says which light is on, and just "Light" at City time |
| **Names** | Always | Every name on the picture, on or off. On at the start; on a phone only in an open building, until somebody presses it |
| **Sound** | Where the city has sound | On or off. Off at the start |
| **End talk** | While a talk is played in the city | Ends it |
| **Let an hour pass** | Not in a recording | The city lives one hour. A longer wait is in the City tab |
| **Time runs by itself** | Where the city can | On or off |

At the end of the row, the group **View**: Zoom in `+`, Zoom out `−`, Turn left `⟲`, Turn right `⟳`, Look from higher `↥`,
Look from lower `↧`, Full picture `⛶`. "Full picture" puts the panel away and back.

### On the picture

| Part | What it is |
|---|---|
| Name and "See Inside" | Over the top of the building the pointer rests on. It goes with its building while the view moves. Pressing it, or up to 14 pixels beside it and 26 under it, is pressing the building. For one without rooms it is the name alone |
| Who somebody is | Beside the pointer that rests on them. After a click or tap it stays 9 seconds, or until the view moves |
| Ring | Where a point was pressed that is the middle now, for a second |
| All of these | Whole on the screen: near an edge the name or the sentence is moved in, never cut off |
| Names | At most 22, on a phone 8, the ones that matter most first; besides those every floor of an open building whose left end is in the picture, as far as there is room one over the other (about 17 in a picture 450 pixels high). Never one over another, never cut off or under a phone's sheet, and only of what can be seen, but for the agents below. While the view moves, a name may be late by a few looks where something comes to stand before it. Pressing a building's or a floor's is pressing what it is of; pressing somebody's tells who they are, also where all floors are open and a press on the small figure would open its floor. None on a ride |
| … in the city | The people within 75 units of the eye, the 8 nearest; the city's landmarks; then the buildings within 62. Where Snippbot agents walk about (High Skerry, Lavahold) their names come first, from any distance and also behind a house, so that one finds them. While one looks at a building from outside the names round it are there too, unless the city shows that building by itself (High Skerry, Lavahold) |
| … in an open building | While all floors are open: each floor and what it is for, to the left of it ("2nd floor: Gear room"; on a phone "Gear room"); of floors that lie close together one on the other, the lowest at the bottom, and under the top of the picture pushed down. And whoever one sees on the floors that are shown, over their heads: the name alone, what they are is told by a press. Somebody the city has no name for (whoever comes and goes in Labyrinth's places) has none there, and pointing at them says what they are. Where two stand close, one name goes up a step, with a line down to whose it is |
| Floors | At the left while a building with more than one floor is open: "All 4 floors" or "Both floors", then each floor with what it is for and how many people one can meet on it now, also those without a name, the highest on top |
| Levels | In the same place while one is in the city, for a city that has levels: "The whole city", then each level, the highest on top |
| This ride | For a ride that tells of itself: "2 of 9", what one sees, and "Back", "Pause" or "Go on", "Skip", and "See Inside" for the building it is at |
| Messages | At the top, 6 seconds; one that says something went wrong 8 |
| Card | While the drawing is made: the city's own words for it; after 45 seconds that it takes longer than it should. When it can't be made or stopped: which of the two, that everything is still in the panel, and "Try again". It goes with the first picture, not before. Where only a fresh page helps (a part didn't arrive, or it takes too long) the button is "Load the page again" |

## 2. Mouse, keys and fingers

| To do | Mouse and keyboard | Fingers |
|---|---|---|
| Turn the city | Drag to the side. Shift with the left or right arrow, `q` and `e`, or `⟲` `⟳` | One finger to the side |
| Move the picture up and down | Drag up or down | One finger up or down |
| Move the picture every way | Hold space and drag. Also: the right or the middle button, the arrow keys | Two fingers |
| Look from higher or lower | Hold shift and drag up or down, shift and an up or down arrow, or `↥` `↧` | `↥` `↧` |
| Nearer, further | Wheel, a pinch on a trackpad, `+` and `-`, or the buttons | Two fingers apart or together |
| Go into a building or place | Click it, once | Tap it |
| Make a point the middle | Click the ground, a street, a rock. The wheel goes nearer to it from then on | Tap it |
| Know who somebody is | Point at them, or click them | Tap them |
| Look at one floor | In an open building: click it, its button, or Page Up and Page Down | Tap it, or its button |
| Go back to the city | "Back to the city" or Escape | The same button |
| Look round on a ride | Drag, or the arrow keys: the ride goes on. A click looks there. Escape ends it | One finger, two fingers |
| Press what is in the middle, without a mouse | Enter | |

The rules behind them:

1. **The world goes with the hand**, at once and by as much as the hand moved. **A drag up or down moves the picture up or
   down, straight across. It never goes nearer or further, and straight up or down it never tilts.** That is what the wheel, a
   pinch, `+` and `-` and the buttons are for (and, for looking from higher or lower, shift). Up and down is not a way along the
   ground: to go on over the city, click where you want to go. A hand that slips to the side while it goes up or down turns the
   city by that little, and goes no nearer either. Only where that turn brings a house or a rock in the way does it look from
   higher, as any turn does there, and it comes down again (section 6, "Holding back the eye"). (On a ride a drag turns one's
   head, up and down too.)
2. A press that slipped up to 4 pixels (a finger: 9) is a click, further is a drag. The right button never clicks.
3. The second press of a double click means nothing, wherever it is: within half a second and 16 pixels of the first, and for
   half a second after the first picture of an opened building anywhere on it. So a double click does what a click does. What
   counts is when the hand pressed, not when a busy computer comes to it.
4. The keys are for the picture while it has the focus: after a press on it, or reached with Tab. Escape goes back from
   anywhere on the page; in the line of the chat it leaves that first, and the keys are the picture's again. A button that takes
   itself away (End talk, Try again) leaves the focus on the picture, or on the panel while there is no picture yet, never
   nowhere.
5. Space moves the picture only while the pointer is over it. In a text field it types a space; on a button that was
   reached with the keyboard it presses the button. Pressed in the middle of a drag, the drag goes on as a move.
6. A finger left over after two does nothing until it is set down again. A third changes nothing for the first two,
   put down, moved or lifted; when one of the two is lifted while a third rests, the two that are left lead from there on, with a
   new hold and without a jump. Where two fingers are is looked at once a picture. A screen feels for all fingers at
   once, but tells of one after the other, and a picture may fall in between. So each word has its time, and a word of one is taken
   together with the word of the other that is nearest to it in time; one that is ahead waits for the other's, a picture at most.
   So a move with both, each told of for every time it was felt, never goes nearer and back. When only one tells where it is, the
   picture goes there one picture later. When one is lifted nothing they told is lost; only of a single last word by one alone, when
   they weren't going apart or together already, nobody knows whether the other went along: the picture goes with it, no nearer.
7. A drag, space and the wheel go through "See Inside"; only a press is for it.
8. The page itself never scrolls or zooms under the picture.
9. With less motion asked for (`prefers-reduced-motion`) every move is there at once, without a flight. The drawing sees to it.
10. Only what is seen can be pressed: nothing behind rock, and nothing folded away.
11. In the middle of a flight (back to the whole city, to a building) a key, a button, the wheel or a press changes where the
    flight ends: it goes on, and ends that much nearer, further or to the side, however many of them come. **A hand on the
    picture ends the flight**: a drag or two fingers have the city as one sees it at that moment, from as far off, and there it
    stays. Were it to go on under the hand, a drag up would bring one nearer or further. (On the way back from a ride in High
    Skerry and Lavahold the last second or two goes on first.)

The numbers (`src/controls.ts`): a pixel turns 0.0055 and tilts 0.004 radians. An arrow key moves 70 pixels, `q` and `e`
turn 0.25 radians, shift and an arrow up or down looks from 0.15 radians higher or lower, `+` and `-` go 1.25 times nearer or
further. The buttons turn 0.22 radians, look from 0.15 higher or lower and go 1.35 times. The wheel goes nearer or further by
`exp(0.0014 × pixels)` (a line counts as 30 pixels), a pinch on a trackpad by `exp(0.01 × pixels)`, two fingers by as much as they
go apart. A finger's tap also means what is up to 8 pixels beside it, Enter what is up to 24 from the middle.

## 3. What a click does

One set of rules, in `src/city/desk.ts`. A tap and Enter do the same.

| Pressed | What happens |
|---|---|
| **A building or a place** | One goes inside at once, with all its floors open. No second press and no stop at the outside. Its page opens in the panel (unless the chat is open: then one goes on talking, about the new building). One without rooms is shown from outside: no "See Inside" is offered, and its page has "Exterior" in that place |
| The building itself, while one sees it from outside | The same: its name with "See Inside" shows over it, and one goes in. From the moment one is outside, also while its walls are still closing |
| Its name: written on the picture, over it, in a list, in the news, on a page | The same. A name on the picture counts before what is drawn behind it |
| With a mouse, where the pointer rests on a building | The building the pointer finds there at the press. That is the one whose name shows (while the view moves, a name may be a moment late). Also where the drawing's exact answer is the sky, the street or the next house: at an edge the two may differ by a few pixels. And also when the hand slips while it presses, by up to 4 pixels across and down together. Somebody who stands there and a floor of the open building come first. For a finger and for Enter the exact answer decides |
| **A floor of the open building**, while all are open | That floor alone |
| A point of the floor one is on | It becomes the middle |
| **Another building**, where the city stays in sight while one is open | That one opens |
| **Somebody** | Who they are and what they do, for 9 seconds. If they have a page, it opens (unless the chat is open) |
| The ground, a street, a rock, a thing in a room (ground that is a place itself, such as Labyrinth's great caps, is that place) | That very point becomes the middle, with a ring. One looks the same way and from as far off; where something would stand before the point from there, from higher up; and where that shows it no better, one stays where one is and turns to it |
| The sky | Nothing |
| Anything, on a ride | One looks there. The ride goes on |

"Back to the city" and Escape lead out of whatever is open: first a menu closes, then the building or the ride ends, then
"Full picture" does. Going to a ride leaves the building; opening a building leaves the ride.

A press made while a city can't yet say what is where (parts of it are still being made) is kept, the last one only, and done as
soon as it can. Not when one has gone elsewhere since.

## 4. The panel

Five tabs, in every city: **Places, People, City, News, Chat**. (A recording has no Chat.) Under every tab, where a Snippbot
is connected, the line to write to it, with where one is: "Snippbot sees The Copper Kettle, 2nd floor".

| Tab | What is in it |
|---|---|
| **Places** | What the city is. "Find a place or a building", which searches names, trades and streets. Then the city's places in groups. Each name opens its building |
| **People** | Those one can know, in groups, and visiting agents |
| **City** | How the city is doing: numbers, stores, weather to come, who is short of what, charts by day. At the end "Let time pass": 1 hour, 6 hours, 1 day |
| **News** | "The city by itself" and "You and visitors", the newest first. At the end "Put the city back", which asks once more |
| **Chat** | Questions to begin with, the talk, what was changed by asking, and "Undo the last change" |

**The page of a building or place** has this order in every city. What a city doesn't have isn't there, without a gap:
name and kind · what it is · where it is · how it stands now · "See Inside" (when it isn't open; "Exterior" for one without
rooms) · **What you can do here** ·
what is this city's own about it · **Who is here** · **What happened here** · **Close by** · "More of: …".

What one can do is a card with a button. What goes with it is chosen or typed right on the card, never in a box of the
browser's.

**The page of a person:** name and kind · what they do now · where they live and work (names that open) · facts · the city's own
· **Today**.

**When something doesn't answer.** The page asks how the city stands every 15 seconds and gives it 12 for the answer, and 30 for who is in a building; then
it stops asking for that one and asks anew. Without
one the panel keeps what it knew, says so, and asks again by itself. Where the panel is away (Full picture) or low (a phone),
it is said over the picture, and so is a city that doesn't open at all, with "Try again". Something that was done has a minute; then the buttons can be
pressed again, and the page asks how the city stands now. An answer that comes after a newer one changes nothing. A Snippbot that
hasn't said a word for two minutes isn't waited for; whatever it still says is in the talk later. When the page closes, whatever was
only being read ends with it; what was done stays done.

A question to the Snippbot has up to 2,000 letters, "Your words" for an act up to 160. A search lists 60 places at most, the chat the
last 40 changes.

## 5. On a phone

A screen under 760 pixels wide, or an upright one under 900.

- The city comes first: the panel is a sheet at the bottom, low at the start (17 % of the picture; half is 56 %, all 92 %). "▲" and
  "▼" make it bigger and smaller. While it is low the line to the Snippbot isn't there.
- The bar's second row is swiped, and fades on the side where it goes on. Where one is stands in it.
- Floors and levels are a row to swipe under the bar, the lowest at the left.
- The group View goes with the row, `↥` and `↧` first: fingers do the others by themselves. They are there all the same, for
  whoever can't use two fingers or has the screen read out. "Full picture" isn't needed.
- Opening a building brings the sheet down so that one sees it. A press on the picture never brings it up: who somebody is
  stands beside them, and their page is in the sheet when one brings it up.
- While a talk is played, "End talk" takes the place of "Let an hour pass" and "Time runs by itself".
- Whoever switched the names on or off keeps that when the screen is turned.

A phone on its side (a page lower than 480 pixels) has the bar in one row, with where one is among the buttons.

## 6. What is a city's own

| Its own | Where | What it may do |
|---|---|---|
| The drawing | The city's folder | Anything one sees. It answers questions and hears no mouse, key or finger |
| How the open building looks | The drawing | Alone on a dark ground (High Skerry, Lavahold) or where it stands (the others) |
| How the eye is held back | The drawing | See below |
| Content | `content.tsx` | Every word and number in the panel, as data |
| Colours, type, corners | `theme.css` | The variables at the top of `city.css`. A light page is `--city-scheme: light` |
| Rides, great event, sound, levels, hours of Day, Dusk and Night, what to ask first | `plug.tsx` | As many or few as it has |

**Holding back the eye.** A drag to the side goes over what is in the way, a drag down stops at the ground, and a turn looks
from higher where something is in the way, from as far off as before. It begins to rise before the obstacle and comes down
after it, never in a jump: all the way round one is back where one was. Only where no way of looking down is free from so far
off (a house under an overhang) may the eye come nearer, until it is out, and back again after it. One may look from as high as
1.35 radians over the city and 1.5 in an open building. `src/over.ts` has the rule in numbers.

Whatever lifted the view on the way to the side, a rock or an arrow key, **the next hand or key begins from what one sees**. Up
from there goes up and stays: it doesn't sink back onto the rock, also when the hand begins slantwise, slips to the side by a
pixel or turns a corner without a stop. Which way a hand goes is told by the last few pixels it went (`Way` in `src/over.ts`);
until that is plain nothing comes down for it but what it lifted itself. To the side and back is back where one was, as long as it
is one hand, also with a pause on the way, past the city's edge (`Ahead`), and where one has looked from higher or lower since. A
hand or a key that goes on to the side comes down behind what it went over. A turn that has to look down more steeply for
something looks as before behind it; once a hand or a key has moved the picture from there, the next turn begins from what one
sees. Along the edge one may go a little beyond it (`rim`), so that there is always a way up or down. In an open building the end of the way
stops the hand, and it goes back from there at once.

What has no way over it or round it stops a hand: the picture waits there until the hand is past it or comes back. The city stays under
the hand, so once a hand is high enough to pass what had stopped it, the view may go to the side by what was kept from it, and no
further. An arrow key goes 70 pixels at once, so it may come out behind something thinner than that. It never stays in it: where
nothing leads over it the eye goes through as fast as the key moves the picture, about a fifth of a second. A hand that turns a corner
needs up to 8 pixels before it is plain where it goes now. Beside a rock those may lift the view by 2.5 pixels each, and on a roof as
much of the way up is under what lifted it: 100 pixels up are then 88 to 120, and 95 to 105 everywhere else.

**What a city never does:** bind a pointer, wheel or key; draw a button or write a name of its own over the picture; give one of the controls
above another meaning; use another word for something in this document. A control that is missing is added to the module, for
every city. `tests/city-one-copy.test.ts` reads the folders and fails when a city does one of the first two, or when its theme
sets anything but the variables and what its own drawing writes on the picture.

## 7. A new city, step by step

Take [High Skerry](../src/sky/plug.tsx) as the example. All paths begin at the top of this repository.

1. **The server and how it is asked.** `server/<city>_page.py` keeps the city, lets its time pass and gives out the built
   page; it takes `--page`, `--run` and `--port`. `src/<city>.ts` asks it. What the interface needs of it is `CityClient`
   (`src/city/types.ts`), and only the first four are a must:

   | It gives | |
   |---|---|
   | `state()` | How all of the city stands now. Asked every 15 seconds, so it has to be quick |
   | `inside(id)` | Who and what is in one building or place |
   | `act(place, action, words)`, `wait(hours)` | Does it, and gives back whether it went, a sentence about it, and how the city stands after it |
   | `run(on)`, `undo()`, `reset()` | Time by itself, the last change taken back, the city as it was in the beginning. Without one its button isn't there |
   | `chat()`, `say(text, seen, shot, on)`, `look(seen)` | The guide: the talk so far, a question with what is on the screen in words and as a picture, and what is on the screen now. Without `chat` there is no Chat tab. `sees` in what `chat()` gives says whether the model can look at a picture; only then is one taken |

   What went wrong is thrown as a `TownError` with a sentence for the visitor. Any other error is told as "Something went wrong".
2. **The drawing**, `src/<city>/…`: a function that puts it on a canvas and gives back a `CityScene` (`src/city/types.ts`,
   where every line says what is asked). In short:

   | It answers | |
   |---|---|
   | `at(x, y, slack)` | What is drawn at this point: a building, somebody, a floor, the ground, or nothing (the sky). Exactly what one sees |
   | `over(x, y)` | The same, fast, for a pointer that only rests there (up to 12 times a second). It has to mean what `at` means: streets, slopes and rock hide what is behind them there, too. Where it finds a building at an edge and `at` does not, a press with the mouse opens that building (section 3). Leave it out if `at` is fast |
   | `top(id, still)`, `middle()`, `eye()` | Where a building's top is on the picture, the middle of the free part, and where the eye is. With `still` nothing is to be looked for that may hide it: it is asked with every picture |
   | `people()`, `near()`, `edge(floor)` | For the names, which only the interface writes: who stands on the floors one sees or near in the street, with the place over their head; which buildings are near; and where a floor's left end is. `nearest()` in `src/city/names.ts` says how near and how many. Only what can be seen: nothing behind a wall or a rock. Indoors `Sight` there asks that of as many each time as 8 thousandths of a second allow (4 while the view moves), for it can take long, and asks again after four seconds; the city only says how far off the first thing is that is drawn at a point. Zionnel asks for everybody at once: there one drawing answers for all |
   | `rooms(id)` | False for a building without rooms. Leave it out when all have some |
   | `seen()`, `shot(wide)` | What is on the screen, for the chat |

   | It does | |
   |---|---|
   | `turn`, `move`, `zoom`, `aim` | What the hand says. `move` is straight across the picture |
   | `grip()` | A hand takes hold of the picture (again): a flight ends where one is, and the next hand begins from what one sees |
   | `open(id, floor)`, `exterior(id)`, `leave()`, `whole()` | Goes in, out, back to the city, to all of it. `open` gives false for one without rooms |
   | `ride(id)`, `level(id)` | If it has any |
   | `hour(h)`, `inset(i)` | The light, and how much of the canvas the panel covers |

   And it tells: `onPicture` with every picture (the page is shown with the first), `onFloors`, `onRideOver`, `onFail`. A picture
   that breaks reaches nobody by itself, so its loop goes through `alive()` (`src/alive.ts`), and one the card took away for good
   is told, too. Whoever asked for less motion
   (`prefers-reduced-motion`) gets every move at once: the drawing's flights are its own, so it looks at that itself.
   Making it can't be called off; when one has left meanwhile it is ended as soon as it is there.
   It waits for the card with `compiled()` (`src/compiled.ts`), never with three's own `compileAsync`: with that, a second
   page in the same browser may never come up.
3. **The content**, `src/<city>/content.tsx`: a `Content`, worked out from what the server says. No asking and no drawing in it.
4. **The plug**, `src/<city>/plug.tsx`: `export function <city>(client): CityPlug`. It joins the server, the drawing, the
   content, the rides and the sound.
5. **The theme**, `src/<city>/theme.css`: one class `.city-<name>` with the variables. Every text must be readable on what is
   behind it (4.5 to 1).
6. **The page**, `dev/city/<city>.html` and `<city>.tsx`: five lines, `show(<city>(client))`. In an app:
   `<CityView city={plug} />` with `src/city/city.css` and the theme. The first plug with its `id` is kept, so it
   may be made anew with every render; for another server give the view another `key`.
7. **The checks:** `tests/<city>-plug.test.tsx` (the content for a real state, every name leads somewhere, every act and ride
   reaches the server), and a few lines for the city in `scripts/check-city-controls.mjs`. Then:

   ```bash
   pnpm city <city> <port>
   node scripts/check-city-controls.mjs <city> http://127.0.0.1:<port>/ pictures
   ```

   `pnpm city` finds `server/<city>_page.py` and `dev/city/<city>.html` by their name, builds the page and starts it.

It is finished when all of that passes, somebody has looked at the pictures on a wide screen and on a phone, and its own tests
for obstacles and for what can be pressed do. Its document points here for the interface and describes only what is its own.

### The module's files

| File | What it is |
|---|---|
| `src/controls.ts` | Mouse, keys and fingers on a canvas |
| `src/city/desk.ts` | What is open, looked at or ridden, and what every press does. No React and no drawing |
| `src/city/types.ts` | The contract: `CityScene`, `CityPlug`, `Content` |
| `src/city/CityView.tsx` | The page: bar, menus, floors, panel, messages, cards |
| `src/city/pages.tsx`, `lines.tsx`, `chat.tsx` | What is in the panel |
| `src/city/names.ts`, `words.ts`, `wait.ts` | Every name on the picture; how hours and numbers are said; how long is waited |
| `src/city/guard.ts` | A drawing that breaks over a press or a key shows the card with "Try again" instead of a page that does nothing |
| `src/city/city.css` | How all of it looks |
| `src/alive.ts`, `src/compiled.ts`, `src/over.ts` | For the drawings: a loop of pictures that says when it breaks, waiting for the card, and how a turn goes over what is in the way |

## 8. How it is checked

| What | How |
|---|---|
| Every control, press, button, menu, tab and message, with a pretended city | `tests/city-view.test.tsx`, `city-desk.test.ts`, `city-names.test.ts`, `city-pages.test.tsx`, `city-controls.test.ts` |
| A picture that breaks, or that the graphics card takes away, is told | `tests/alive.test.ts` |
| No city keeps its own copy | `tests/city-one-copy.test.ts`. A city that comes later is held to it by itself |
| Each city's content, server and drawing under the module | `tests/<city>-plug.test.tsx` |
| All of it in a real browser, with the same steps for every city | `scripts/check-city-controls.mjs <city> <url> <folder>` |
| Every building and place of a city, one after the other as the panel picks it: whether it is seen from outside or, with `inside`, whether it opens (on a graphics card up to an hour each) | `scripts/check-all-seen.mjs <city> <url> <folder> inside` |

The browser check moves the mouse, presses keys and taps as a visitor does, and asks the drawing where its eye is before and
after. What it has learned about cities, and why its steps are as they are: [SPEC_CITY_CONTROLS.md](SPEC_CITY_CONTROLS.md).

## 9. Results

As of 31 December 2026, on a computer with an RTX graphics card (Chromium, 1280 by 800, a phone's size, and the bar at widths from 764 to 1280),
each city on the shared module:

| City | The whole browser check | A drag up and down over the whole city, and from close by | The building that was clicked |
|---|---|---|---|
| High Skerry | 100 of 100 | up 17.74 and 9.09, nearer 0.00 | House Vesperhold opens |
| Lavahold | 100 of 100 | up 19.70 and 10.09, nearer 0.00 | The Dented Helm opens |
| Northhold | 104 of 104 | up 30.52 and 12.62, nearer 0.00 | a house of the Body opens |
| Zionnel | 103 of 103 | up 82.01 and 41.30, nearer 0.00 | The Late Orrin opens |
| Labyrinth | 107 of 107 | up 55.58 and 26.22, nearer 0.00 | The Spill opens |

(Up is how far the eye goes in the city's own units for the same drag; nearer is how much closer it comes, which has to be nothing.)

- **The check finds faults**: with a fault put back into Northhold on purpose, "pressed from outside, goes in as well" fails.
- **High Skerry's force field** (`scripts/check-sky-field.mjs`): 131 of 131, and **what its eye sees** (`scripts/check-sky-eye.mjs`): 26 of 26.
- **Tests**: all of them, of the page, the drawings, the rules and the servers, run on every change (`.github/workflows`).

Not covered: Safari, Firefox, a real phone, and the bar on a screen of 1840 pixels and more.
