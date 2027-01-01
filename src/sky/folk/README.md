# High Skerry's three peoples: how the bodies are made

High Elves, Humans and Fairies (PEOPLE.md, 27 December 2026). The method is Lavahold's (`deep/walkers.ts`,
`deep/figure.ts`, NPC_GUIDE.md sections 1 and 2): bones and poses as pure sums, a look worked out from the id,
and one `Crew` that draws a crowd with one call for each kind of solid. The bones, gaits, faces, hair and clothes
are High Skerry's own.

| File | Does |
|---|---|
| `types.ts` | the peoples, their heights, seats, desks, beds, room, acts, props, `Who` (what the books say) |
| `body.ts` | bones (`buildOf`), poses (`poseOf`, 60 acts), gaits (`STEPS`, `walkOf`), flight (`flyOf`) |
| `bodies.ts` | the one door for the other lanes: `streetPose`, `roomPose` (world units in), `sizeOf`, `handsOf` |
| `look.ts` | `lookOf(who)`: people, age, build, colours, hair, clothes by trade and standing; `peopleOf`, `hashOf` |
| `look-nineteen.ts` | the nineteen named citizens dressed by hand from their histories |
| `body-crowd.ts` | life's crowd (`Out`) to looks and doings for `Crew.add` |
| `body-nineteen.ts` | what the nineteen do at their places (now kept by the life lane) |
| `../figure.ts` | `Crew`: the solids (`PARTS`), trunks and cut clothes (`TRUNKS`, `over`), hair (`hairdo`), wings |

## The three bodies (own lengths; a human is 1.85, the street draws them 0.8 of that)
| | Height | Hips | Shoulders (half) | Head (half high) | Stride | Strides a second | In words |
|---|---|---|---|---|---|---|---|
| High Elf | 2.20 (1.19 humans) | 1.20 | 0.170 | 0.165 | 1.36 | 0.70 | long and narrow, a long neck, glides, hands still |
| Human | 1.85 | 0.93 | 0.180 | 0.185 | 1.00 | 1.05 | the measure; quick, a little forward, arms that swing |
| Fairy | 0.80 (0.43 humans) | 0.41 | 0.072 | 0.083 | 0.42 | 1.38 | light, a big head and eyes; flies, walks only a few steps |

## How a look is made
- **Every choice is its own question of the id** (`hashOf(`${n}|${id}`)`, FNV-1a with an avalanche at the end). Plain
  FNV gave near twins for ids one letter apart ("elf 1", "elf 2": 23 looks for 40); the check `forty looks` caught it.
- **The books win**: `folk`, `life`, `build`, `sex`, `trade`, `standing` from the rules; the id only fills what they
  don't say. `age` from the rules is in years (above 1.5 it is read as years of that people).
- **Clothes by trade words** (`TRADES` in `look.ts`): bakers a kerchief and a white apron, smiths leather and tools,
  scholars spectacles and a satchel, orrery keepers a robe of stars, wardens a tabard.
- **Elves**: a robe cut over their own trunk, a standing collar, bell sleeves ending at the wrist, an over-robe open
  down the front for those of standing, a cloak, a circlet with a stone for the great houses, hair of locks to the
  waist. **Humans**: shirts, waistcoats, aprons that curve with the body, flat caps, kerchiefs, straw hats, beards,
  children in smocks, everybody standing their own way. **Fairies**: a bodice of leaves, two rings of petals, wings of
  four kinds (dragonfly, moth, leaf, glass) with veins painted in, that beat 8 to 11 times a second and shine through.
- **Hair is locks from the crown** (`hairdo` in `figure.ts`): 16 to 26 strips over the skull, each ending where the hair
  ends on that side (hairline, ears, nape), long hair falling on as one mass with a backing behind it.

## Cloth and limbs: what went wrong and the fix
| Fault | Fix |
|---|---|
| Knees through skirts while walking | the skirt hangs from the hips to between the feet, as deep as half the stride (at most 1.7) |
| A long robe standing out level from the lap when sitting | sitting, it goes from the hips over the knees towards the feet |
| A trouser leg showing to the hip under an open over-robe | no tunic under an over-robe; under a robe to the ground no thighs or shins are drawn while standing |
| Hands sunk in the robe | standing hands rest `front` before the hips: 1.9 bellies deep for those in robes or cloaks |
| Forearms through each other | folded arms one over the other; hands at rest side by side |
| Feet hanging at a chair as high as the knee | the thighs may slope to the knees before the feet leave the floor; children's still hang |
| A standing act given a seat (laugh, game) | `roomPose` turns it into its sitting kind |

## Cost (measured alone, `dev/sky-folk-street.mjs` "rate", `inspect().spent`)
- Bodies for the nearest 95 within 55 units (faces for the nearest 30), the nineteen in the same crew; beyond that a
  small person (legs, coat, head, hair) as one instanced mesh, and fairies' wings over the roofs.
- About 1.4 ms of script a picture for the bodies with the full crowd (1,500 out at 13:00).

## Checks (`tests/sky-folk-body.test.ts`), each shown to fail on a planted fault (`run/high-skerry/lead/plant.py`)
Heights and outline, each people's gait, no slide (the floor point of a foot stays put), legs keep their length, a
fairy's toes over the floor and wings that beat, soles down at a knee-high seat, forty looks of forty ids, the books'
build drawn, the nineteen all different; no hand over the head but to catch (a wave is by the head, look_up shades
the eyes), one who points holds what they carry low in the other hand, and nothing in the hands is drawn white (its
parts keep their colours). These last three were shown to fail on the code before them (12 waves, the elf's letter,
29 white things).

## Pages
`dev/sky-folk.html` (`dev/sky-folk-look.mjs`): rows of each people, the nineteen, every act (`?acts`), and the rows
standing in the real city (`?city&at=x,z&yaw=a`). `dev/sky-folk-street.mjs`: the real page at an hour: walkers seen from
in front, a visitor standing on a square, rooms, a press on somebody, speed.
