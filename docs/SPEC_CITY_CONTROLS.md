# The controls of the cities: how they are checked, and what was found

**What each control does is written down in one place: [SPEC_CITY_INTERFACE.md](SPEC_CITY_INTERFACE.md).** This file keeps
two things beside it: what the browser check has learned, and what was wrong in which city before all of them had the same
controls. Where the two files seem to differ, that one counts.

## What the browser check has learned

- `node scripts/check-city-controls.mjs <city> <url> <folder> one` does the same steps in a real browser for each city, on
  the page of the one interface. Without `one` it checks a city's own older page, as long as there is one (55 steps, two
  fewer in High Skerry and Lavahold, which show a building alone, and one more in Labyrinth). What it learned, and why each
  of these is in it:
  - The first 50 steps passed in Labyrinth while one couldn't open buildings one could see, and while the view jumped by up
    to 47.6 degrees where a turn passed a trunk. Every drag in them went dead straight. So now a hand that trembles by a
    pixel turns the city all the way round at five places, and moves it to the side and back: it ends where it began,
    never leaps, and never tilts or goes nearer where it only moves.
  - Those steps passed once on a page that had stopped for good. So the view must be seen to turn the whole way, and
    something must have been in its way (a trunk, a roof, the island's edge), or the step fails.
  - A step that found nothing in its way says so and fails. Zionnel's did when nothing was wrong with the city: from none of
    the views it began in did a hand to the side meet a rock. A city with tall things needs two or three views of its own
    between them (`close` in the script); all of those are tried, whatever the others met.
  - Where a hand that comes after another one begins is a step of its own ("one hand after another"): it looks for a place where a
    rock, a trunk or a roof lifts the view, and tries there what a visitor does next: up, there and back, round a corner. In
    every city but High Skerry that found faults that single drags hadn't.
  - Faults of the check itself look like faults of a city. An arrow key goes by the view as it is drawn, so a key waits until a
    zoom has ended. A hand needs a few pixels before it is plain where it turns to: they are measured apart. What stops a hand
    has to stop the next one too, or it was no wall. A window 764 pixels wide is a phone's when it is higher than wide. While a
    city's programs are compiled the browser may have no picture to give.
  - At 1280 x 800 with the server answering all was well, and an audit still found 16 faults: on a phone, in a narrow or low
    window, and when the server or the graphics card failed. So the script also goes through other sizes of the page, and
    looks at a phone whose server doesn't answer.
  - A press on the ground makes that point the middle. Where a city can say what is drawn at a point (Zionnel, Labyrinth),
    that very point must be there, and still after Enter; elsewhere Enter must change next to nothing.
  - Whether what the picture says is there really is: in Labyrinth a step compares it with the triangles; Zionnel has
    `dev/zion-depth.mjs` for it.
- The jump is measured with normal motion, by the page itself at every picture. Up or down by at most 3.6 degrees for each
  sixtieth of a second that the picture took, up to three of them, so 10.8 in a picture of a slow computer; in Labyrinth 3.6
  in any picture. The eye goes at most 6 % of the way across the round for each sixtieth. High Skerry lifts the whole
  view without tilting it, so there the eye itself is watched: at most 3 %, and 2 % up or down, with a sixth round from low
  outside the island, where it is lifted. With less motion asked for the view is there at once.
- What the script does not see, a city tests on its own ground, against what is drawn (Labyrinth: `laby-steer.test.ts`,
  `laby-clicks.test.ts`): the eye out of rock, wood and ground, also with a building open; what is hidden can't be pressed, what is
  seen can. Rough outlines made for flyers or walkers are not what one sees: check a rule for clicks against the drawing.
  A click on somebody passing by is not in the script. Touch steps use an emulated phone, not a real one.
- A page that waits for the graphics card draws nothing meanwhile, and a browser may then keep the card's answer to itself:
  Labyrinth stood still for good in about one start of three. Wait with `src/compiled.ts`, never with three's own
  `compileAsync` alone.

## What was found in each city (29 to 31 December 2026)

The rows say how the cities' own older pages were and became. On the page of the one interface all of them come from the same
code. "As in High Skerry" was written when High Skerry's page was the standard; the standard is the one description now.

| Where | Gap or contradiction | Now |
|---|---|---|
| All documents | The controls were written down only in High Skerry's spec. Northhold's plan said "as in the other cities: hover, click, See Inside", without which way; Zionnel's and Labyrinth's say nothing | One description, [SPEC_CITY_INTERFACE.md](SPEC_CITY_INTERFACE.md). All five cities' documents point to it |
| Northhold | The city couldn't be moved at all, by mouse, keys or fingers | Moves as in High Skerry |
| Northhold | A click flew to the outside; the inside took a second press | A click opens it |
| Northhold | The arrow keys turned; in High Skerry they move. `q`, `e`, Page Up and Down, Escape, Enter and space did nothing | As in High Skerry |
| Northhold | The picture came after the hand slowly (at a flight's pace) | It stays with the hand |
| Northhold | The wheel went one step whatever it was turned by; a pinch on a trackpad was the same step | By as much as it is turned |
| Northhold | With a level chosen, buildings of the others were to be seen and couldn't be pressed | Everything in sight can |
| Northhold | "×" on the panel flew to the whole level | Back to the city, near the building. "All" is now "Whole city", as in High Skerry |
| Northhold | A click on the ground or on somebody did nothing; a drag ended a ride | As in High Skerry |
| Northhold | A click on bare rock opened the building behind it | The rock is what was clicked |
| High Skerry's spec | Didn't say that Enter presses what is in the middle, that a click on a passer-by tells who they are, nor what the right button does | Said in the one description |
| High Skerry, Northhold | Up and down in a move was a way over the ground: the camera drove 63 units into the city for 150 pixels. A plain drag up sank it before the wall, which looks the same | Straight across the picture, 0.00 nearer. Looking from higher or lower has shift and two buttons now; shift and drag was only one more way to move |
| Lavahold | An upward drag tilted the camera and moved it 13 units nearer; Shift and drag moved the picture; the tilt buttons were missing | As in High Skerry (`deep/camera.ts` `across`). To the side the picture slips lower where the roof comes down |
| Lavahold | At the roof one pixel to the side threw the view back to where the drag had begun, and on a turn or a slant one pixel could move the picture by 300; a view that a roof had lifted tilted by up to 29 degrees when it was moved; Enter looked at two different middles | It always goes the same way: up or down first, then to the side or round, a little at a time. To the side it goes over a house and lower under the roof, and stops at the edge, the fall and a wall too steep to go over. To the side, up, down and on a turn it never leaps; on a slant past a wall or the fall it still can (12 of 1,600 drags, up to 272 pixels). What is moved is moved as it is drawn. One middle, of what the panel leaves free |
| Labyrinth | A house on a landing couldn't be pressed; then ground beside a house, and a cap or a bough over it, were taken for the house (at 11 of 100 points without one) | The triangles drawn at a point say whose they are. What most of the nine pixels in the middle show is meant, else most of the 9 x 9 round them: right at 99 of 100 houses, a house named at 1 in 900 points without one, none of 6,117 hidden houses can be pressed |
| Labyrinth | Beside a trunk the view went up by as much as 47.6 degrees in one picture, 10.7 after the first correction (the check's hand, 60 pictures a second); at 20 a second still 9.5, after a key 10.1 | At most 3.4 at 60, 30 and 20 pictures a second, after a key 2.9. Where the eye isn't high enough yet, the turn waits for it. Past a trunk that 1.35 radians don't clear it looks down at up to 1.45 |
| Labyrinth | A pointer that stopped after a last small move, or under which the view went on, kept the old name | While the view goes, the name goes with its building; when it stands, the pointer is asked for again |
| Labyrinth | Only the first leaving of the page stopped its growing | Every leaving does, until the page is shown again |
| Labyrinth, High Skerry | While the page waited for the graphics card it drew nothing, and in about one start of three the browser never passed the card's answer on: Labyrinth stood still for good, High Skerry's first picture waited 20 seconds | It asks what the card has to answer (`src/compiled.ts`): 20 of 20 starts went on |
| Northhold | With a building open the names of the others didn't show, though they could be pressed | They show, with See Inside |
| High Skerry | At a low angle the view was lifted over the ground at once, by up to 52 units for one pixel at a line round the island. A drag that ended a pixel off level kept the lift for good (up to 74 units), a diagonal one could leap (102 times the hand's way), and the flight back from the train went up to 5.9 units under the ground | It rises along a slope before the edge and comes down after it, whatever the hand did. For each unit of the hand the eye goes 2.3 at most. On flights it stays over the ground |
| High Skerry | A key and its button go differently far (1.25 and 1.35; 0.25 and 0.22) | Kept: it is the standard, and the same everywhere now |
| Labyrinth | It had its own handling: arrows turned, space, `q`, `e`, floors by key and the view's buttons were missing, a click took a second press for the inside, a plain drag up and down tilted, the wheel on a ride ended it | As in High Skerry (`laby/page/steer.ts`). Against a trunk the eye glides along it, never nearer |
| Labyrinth | A building behind the Tree or an Elder could be pressed; the wheel went nearer to a point inside the Tree | Only what is seen; nearer to what the middle shows |
| Labyrinth | The forest is dense: a point that was pressed could be hidden once it was the middle | Seen from higher where something would stand before it, else from where it was pressed |
| Zionnel | Dragging vertically tilted the camera. Floors and keyboard navigation differed. Opening a building required a second press | The shared controls drive the canyon camera (`zion/page/steer.ts`). One press opens all floors. The time slider, fog and Burning stay Zionnel's own |
| Zionnel | A press on the ground moved the view, but another point became the middle: the wheel then went past what was pressed | What is drawn at that point is asked of the picture, and becomes the middle of what the panel leaves free |
| Zionnel | Buildings behind rock could be pressed; a stall or home on a hide couldn't, the hide took the press; so did the bare rock under a tent, and bare rock over a roof opened the house | What the drawn point lies in is meant, the smallest first: tents and the Skull by their own shape, a house by its rooms with their walls and by all that its front draws (crest, gable, awning). Bare rock over, under or before it is rock. A name follows the same rule, and shows where one points when the building's middle is hidden |
| Zionnel | Nothing kept the camera out of rock and ground, and it could look up from under the ground | Held back as in Northhold and Labyrinth (`over.ts`, `zion/page/air.ts`), by time and not by pictures: out of what is in the way within a tenth of a second at 20, 60 and 120 pictures a second. Nearer only where no way of looking down is free from as far off. Coming down again it may brush a branch or a deck for a tenth of a second |
| Zionnel | One pixel to the side beside a rock threw the picture up by 23, and the hand's way to the side was lost meanwhile | Up by at most 2.5 pixels for each pixel of the hand, on after it, and down again behind the rock; back it goes the way it came, so there and back ends where it began, also past a rock that leans out on its other side. Before a rock with no way over it the picture waits for the hand |
| Zionnel | No other building could be pressed while one was open; nobody passing by said who they are; "Back to the city" went out to the whole city; on a ride a button turned the head in one picture | As in the other cities |
| All five | A drag in the middle of a flight only made the flight faster, so a drag up or down brought one nearer or further | A hand has the city as one sees it at that moment. A key changes where the flight ends |
| Zionnel, Labyrinth, Northhold | Up from where a rock, a trunk or a key had lifted the view it sank back, by itself or with the next pixel to the side (in Northhold 12 pixels up for 100 of the hand) | The next hand begins from what one sees (`Way` in `over.ts`), also when it begins slantwise, slips or turns a corner |
| Labyrinth, Zionnel, Northhold | After a turn that had to look down more steeply over something, and a move away from there, the next turn tilted the view back at once: 3.2 degrees and 57 of 100 pixels lost in Labyrinth's view between the trunks | A hand that only moves the picture, or a key, forgets the turn before it |
| Lavahold | After a roof had lifted the view, up did nothing until the hand was as high as the roof had lifted it (50 to 84 of 100 pixels) | It goes on from what one sees |
| Labyrinth | A hand to the side and back that began against a trunk, or rested before one, left the view 18 to 669 pixels too high (5 of 120 such drags) | Within 0.8 pixels of where it was |
| Labyrinth | To the side past a trunk the view could tilt by 43 degrees and jump 73 pixels in one picture; the way back could end 270 pixels off | The eye and what it looks at go round or over the trunk together, a little ahead of the hand. One that is higher than the picture stops it, and before a place that nothing leads to it waits |
| Zionnel | Past a rock: a hand that trembled tilted the view for good, one that turned back in the middle of a deck went on from above it, beside a rock that leans out the view stayed up, and on the way back it looked from higher for a moment | Back where it was, and level (thirty such drags, at 60 and 20 pictures a second). Before a roof of rock the hand stops; an arrow key's longer step may come out behind it |
| Labyrinth, Northhold | At the city's edge the least bit outwards was refused, so the view could go neither up nor down there | One may go along the edge and a little beyond (`rim`) |
| Northhold | "Exterior" showed the neighbour that stands before the house, for 71 houses | It chooses the view as a press on the house does |
| All five | Names were drawn by each city in its own way: in High Skerry and Lavahold on a canvas of their own, in an open house of the other three not at all | One part writes them all (`city/names.ts`): buildings, the floors of an open house, people. Pressing one is pressing what it is of |
| High Skerry, Lavahold | "Great hall, 6 people" counted who belongs there, also those who were out | Those who are there |
