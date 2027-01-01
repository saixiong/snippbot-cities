/**
 * What everything is called. The user chose the names of the city and its places; they are said here and nowhere else.
 *
 * One building a line: `name | what it is | what the rules take it for | a line about it`. The keys are a people and
 * what a passer-by can tell: `works` have lava running in, a `shop` is open to the street, `home` is neither,
 * so a school or a mine can stand there, too. `register.ts` gives line i to stand i and counts them.
 * After a change here: `node dev/deep-houses.mjs`.
 */
export const CITY = { name: "", about: "" };
export const HOUSES: Record<string, Record<string, string>> = {
  // ── goblins and whoever trades with them: stalls, bargains, stolen spoons ──
  haggle: {
    "goblin works": `
Snik's Lava Fritters | Fritter kitchen | cook | Goes in raw on one side, gets fished out golden on the other. Mostly.
The Bubbling Boot | Hot cider house | brew | The first batch really was brewed in a boot, and regulars miss the taste.
Zibba's Drip Glass | Bottle blower | glass | Every bottle leans, so customers think they have had enough.
Your Ring, But Nicer | Gem setter | gem | Bring a ring you no longer love and leave with an earring you might.
Two Tongs Tavik | Skewer grill | cook | One tong turns the beetles, the other keeps hands off them.`,
    "goblin home": `
Grubba's Front Step | Home | home | Grubba has a word with everyone who walks past, and walks some of them home.
The Seventeen Morzes | Family den | home | All of them answer to Morz, so only the smell of soup sorts them out.
Nobody's In | Shy goblin's home | home | The sign has been answering the door for nine years.
Third Cousin House | Cousins' den | home | First and second cousins may visit, but must bring their own stool.
The Barrow Bench | Traders' guild | guild | Settles quarrels over barrow spots by the arm's length, and keeps a wooden arm for the short.
Fizzik's Half | Half a house | home | The other half was sold in a weak moment and is now a wall.
Old Yazzle's Teeth | Pensioner's home | home | Yazzle keeps every tooth in a labelled jar and is halfway to a full set.
The Counting Class | Sums school | school | Small goblins learn to add here, and to add a little extra.
Under the Awning | Home | home | They bought the awning first and built what they could afford beneath it.
Skrit and the Other Skrit | Shared lodgings | home | Two strangers with one name, one key and a great deal of mixed post.
What Fell Off | Unclaimed goods store | store | Crates that slid off passing carts wait here until someone describes them well.
Granny Plonk's Knees | Grandmother's rooms | home | Her left knee foretells tremors, and the right one disagrees out of spite.
The Borrowed House | Home | home | Lent for a weekend in spring, some eleven springs ago.
Wixa's Five Alarm Bells | Light sleeper's home | home | One bell is for breakfast, and the rest are for people at the biscuit tin.
The Handcart Yard | Porters' yard | port | Forty carts, thirty-one porters, and a race each morning for the good wheels.
Mumblin's Upstairs | Night trader's home | home | Sleeps through the day and bids on things without waking.
Pocket House | Pocket sewer's home | home | Every curtain has pockets, and nobody remembers which one has the spoons.
The Lucky Doorknob | Home | home | Passers-by rub it for luck, so it is the only clean thing on the wall.
Nobb's Second Mortgage | Home | home | The third is upstairs, and the fourth is an attic they can't go into.
The Eyes and Ears | Market watch | watch | Six goblins on tall stools, looking for short measures and shorter tempers.
Grizzet's Lodgers | Lodging rooms | home | Rent is paid in gossip, and stale news gets you the damp room.
A House, As Seen | Home | home | Bought without asking, down to the ghost and the good curtains.
The Long Nap | Tired trader's home | home | Krib shouted prices for forty years and now speaks to nobody before noon.
Tatter & Tot | Young family's den | home | The baby's first word was "less", and the street threw a party.
Slink's Back Way | Home with three exits | home | He owes nobody anything, but likes to know that he could leave.`,
    "goblin shop": `
The Honest Thumb | Scale maker | craft | Sells scales with a small dent where one's thumb would go.
Morz & Morz & Sued Morz | General store | store | The third partner lost the case but kept a shelf in the corner.
Hot Rocks, Cold Cash | Uncut gem stall | gem | Pick a dull stone, pay, and only then crack it open.
Beetle on a Stick | Beetle roaster | cook | The stick is free, and so are the legs.
Almost Gold | Brass jeweller | gem | Every chain comes with green neck powder and a sincere apology.
Rikka's Rag Mountain | Second-hand clothes | cloth | Dig from the top, please, since the mountain has buried two shoppers.
The Upside-Down Umbrella | Drip catchers | craft | Worn on the head under leaky ceilings, and handy for soup.
Zok's Pocket Watches | Gizmo stall | gizmo | They watch your pocket and scream if a hand goes in.
Grubs by the Scoop | Grub seller | farm | Bring your own bucket and keep a firm hold on the lid.
The Three-Coin Lunch | Soup counter | cook | One coin for the soup, one for the bowl, one to be told what it was.
Nizzle's Knots | String seller | craft | Untangled string costs double, because somebody had to sit there.
The Lopsided Hat | Hat stall | cloth | Made for heads with one ear up, though the other sort may browse.
Paste and Proud | Glass jeweller | gem | Nothing here is a real gem, and the sign says so in the largest glass letters in town.
Drubb's Dumplings | Dumpling cart with a roof | cook | One in every dozen has a bolt in it, and finders eat free.
The Loud Lamp | Gizmo pedlar | gizmo | A lamp that shouts when it is about to go out.
Buttons, Loose | Button heap | cloth | Sold by the fistful, so large-handed friends are often brought along.
Kreek's Ointment | Salve seller | heal | Good for burns, stings and boots, and it says nothing against sandwiches.
The Squeaky Barrow | Moss and greens stall | farm | Fresh moss each morning, and you will hear it coming.
Tickets to Elsewhere | Airship ticket seller | port | He has never flown, but can describe the snacks in great detail.
Bitter Bizza's | Root beer bar | brew | Bizza is lovely, and it is the beer that holds a grudge.
Old Keys, New Lies | Key stall | craft | Each key comes with a tale of the treasure it surely opens.
The Snapping Purse | Purse maker | cloth | The clasps have teeth and have learned to tell a stranger.
Greeb's Glitter | Bead seller | gem | Swept from the gem cutters' floors at night and strung by morning.
Fried Whatever | Late-night fryer | cook | Point at something, look away, and don't ask twice.
The Bent Spoon Exchange | Spoon swappers | store | Any spoon for any other spoon, and the queue is oddly tense.
Yipp's Yellow Sashes | Sash and belt stall | cloth | There was one big bolt of yellow, and it will be sold.
Pinch of Snarl | Spice stall | cook | Eleven peppers, sold from mildest to the one kept on a chain.
Dead Reckoning | Chance maps | port | Maps of the tunnels, drawn from memory by someone with none.
The Weasel's Word | Contract writer | craft | The small print is so small that it comes with a magnifying glass, sold apart.
Hook, Line & Sneaker | Boot patcher | cloth | One boot repaired while you hop, two while you sit and chat.
Snagga's Smalls | Pebble gems | gem | Gems too small for rings, but splendid on a beetle's harness.
Bang, Probably | Squib stall | gizmo | Sells sparkers, poppers, and a grey one that nobody will light.
Second Helping | Pie counter | cook | The first helping is sold by a brother across the way.
The Tooth Market | Curio dealer | store | Dragon teeth, cave-bear teeth, and a set that hums at supper.
The Jeering Puppet | Heckle theatre | show | The puppets insult the crowd, and tickets for the front row go fastest.
Ropey Jox | Rope coiler | craft | Tests each rope himself, which explains the limp and the cheerful mood.
Blunt But Cheap | Knife stall | arms | Perfect for butter, threats and children learning to whittle.
Mother Fizz | Fizz bar | brew | Shake the cup and you must wear whatever comes out.
Slime, Assorted | Snail farmer's stall | farm | Snails by the dozen, and their slime by the jar for squeaky hinges.
Ruby, Not For Sale | Gem dealer | gem | It is, of course, and he hopes you will argue.`,
    "orc shop": `
Gharrin's Plain Price | Axe seller | arms | One price, no haggling, and the goblins come just to stare at it.
The Sturdy Handle | Tool smithy | forge | Any head on any handle, and a grunt if you chose well.
Bruk's Bone Broth | Broth bar | cook | It simmered before Bruk was born, and he only stirs it.
The Knuckle Shop | Gauntlet maker | arms | Shake his hand on the way in and he has your size.
Shield Cloth & Cloak | Heavy cloak maker | cloth | Coats that stop sparks, draughts and most salespeople.
Drogga's Drums | War drum maker | craft | Now sold mainly for birthdays, and to parents with enemies.`,
    "troll shop": `
Big Muss Holds Things | Left goods store | store | Hand it to Muss and it will be exactly there when you return.
Heavy Stones, Nice Stones | Polished stone shop | gem | Rubs each one with a thumb for a week until it shines.
The Slow Pot | Stew kitchen | cook | Order today, eat tomorrow, dream of it for the rest of the week.
Dunna's Deep Shelf | Dry goods store | store | Goblins can't reach the top shelf, so that is where the honey is.
Lie Down Here | Travellers' stone beds | bed | The beds are rock, the blankets are thick, and complaints are heard kindly.
Lump | Amber seller | gem | Each lump has something in it, and Mudd can name them all.`,
    "gnome shop": `
Thistlecog's Fair Weights | Precision scales | gizmo | Weighs a sneeze to four places, and has ruined many a goblin's day.
The Sensible Lens | Magnifier shop | glass | Made for reading small print, and placed beside those who write it.
Pennifold Tweak, Mender | Clockwork mender | gizmo | Repairs market bargains, usually within the hour of their purchase.
Labels, Accurate | Label printer | craft | Business is slow here, but the few customers are truly dedicated.
The Folding Stocking | Travel tailor | cloth | A full suit that folds down to a matchbox, if nobody is wearing it.`,
    "gnome home": `
Quillaby Fernwhistle's Hats | Home | home | Wears three hats at once against the noise and still hums along.
The Spinsters Tallowby | Sisters' house | home | Four sisters who write complaint letters and win a prize for them yearly.
Number Eleven and a Quarter | Gnome's narrow home | home | Built in the gap left over by a measuring mistake, so he owns the mistake.
Professor Dibbley's Diet | Scholar's rooms | home | Studies goblin cooking from the inside, and has asked for a longer grant.`,
    "troll home": `
Mudd's Mother | Mother and son's home | home | Mudd sleeps in the doorway, so she always knows when he is in.
The Dent in the Street | Sunken home | home | The house sank a little when Old Borba sat down, and stayed.
Hush Now | Quiet home | home | Grund hears every coin that drops and tells nobody where it rolled.
The Big Chair | Doorman's home | home | There is one chair, and everything else was moved out to fit it.`,
    "orc home": `
Captain Vurga, Retired | Old soldier's home | home | Inspects the market stalls at dawn, and they have started to line up.
The Unhaggled House | Home | home | Paid for in full on the first asking, which the goblins still call showing off.`,
  },
  // ── gnomes, clocks, and the parts that fell out of clocks ──
  ticker: {
    "gnome works": `
Fennimor Quillwhistle's Glow | Lens furnace | glass | Molten glass poured by the minute, and by a very exact minute.
The Tempered Mainspring | Spring temperer | gizmo | Springs come out of the fire tense, and take a week to calm down.
Pipkin & Prewitt, Porcelain | Dial enameller | kiln | Fires white clock faces by the hundred and paints the sixes last.
Spillikin's Brass | Brass smelter | smelt | Two parts copper, one part zinc, and a pinch of something he won't discuss.
The Thousand Little Tubes | Glass tube drawer | glass | Pulls hot glass down the length of the street before breakfast.`,
    "goblin works": `
Tick Tock Toast | Toast works | cook | Bread rides past the lava on a chain and hops off when it is done.`,
    "troll works": `
Old Gomm's Hot Tubs | Bath house | bath | Gomm tests the water with an elbow, and nobody has questioned the elbow.`,
    "gnome home": `
Bettony Cogsworth-Plume | Clockmaker's home | home | Has forty clocks and arrives late, out of principle.
The House at Nine Sharp | Home | home | The door opens once a day, and guests practise in the street.
Wendolin's Eleven Aprons | Inventor's home | home | One apron for each sort of explosion she has met so far.
The Winders' Guild | Winding guild | guild | Members share one great key and a rota nobody may joke about.
Tobermory Finch-Sprocket | Bachelor's rooms | home | Dines with a machine that nods, and calls it a good listener.
The Quarter Hour | Punctual couple's home | home | They argue for fifteen minutes a day and then a small bell rings.
Mirabel Thrumble's Attempts | Tinkerer's home | home | The self-making bed works well, but will not let anyone in.
The Academy of Small Parts | Gizmo school | school | First-years learn to look for dropped screws, and some never finish.
Great-Aunt Isolde Nibbs | Great-aunt's home | home | Oils her knees each morning and dances the hinges off the kitchen.
House with a Handle | Home | home | Nobody has dared to turn it since the roof moved.
Barnaby Underwhisk | Kitchen inventor's home | home | His egg beater won, and has since asked for its own room.
The Oiled Stair | Shared lodgings | home | Quick to go down, quiet to come home by, and hard on parcels.
Calibration House | Instrument testers | gizmo | Rulers come here to find out whether they are as long as they say.
The Hummingtons | Family home | home | A family of nine who hum in tune, one note each, at supper.
Odelia Pinwhistle's Drawers | Sorter's home | home | Three hundred drawers, and she still can't find the scissors.
Jocelyn Fretwork, Twice | Twins' home | home | Both are called Jocelyn, because the form had only one line.
The Escapement | Home | home | The front door lets out one person at a time, with a click.
Dr. Lavinia Thimblecure | Splint and spring clinic | heal | Mends wrists that have wound too many clocks, and scolds them softly.
Peregrin Tuttle's Silence | Hermit's rooms | home | He stopped every clock in the house and now hears the neighbours'.
The Pendulum Bed | Rocker's home | home | It swings all night, so he sleeps in it and dreams of rowing.
Seven Spare Minutes | Home | home | Saved up over years by walking fast, and kept in a tin.
The Regulator | Air valve house | pump | One gnome, one wheel, and a street that breathes evenly because of her.
Hepzibah Cranksworth | Widow's rooms | home | Her late husband's alarm still rings at five, so she leaves it a cup.
Tightly Wound | Nervous gnome's home | home | Checks the lock eleven times, then the hinges, then the wall.
The Mouse Works | Toy tester's workshop | gizmo | Clockwork mice run a course here, and a real one often wins.
Philbert and the Parrot | Home | home | The parrot is brass, and is the better conversationalist.
The Folding Family | Tiny home | home | Beds, table and grandfather all fold into the wall by day.
Marigold Tinderwick | Fuse maker's home | home | Keeps her eyebrows in a drawer, for special days.
The Slow Hand | Retired clockwinder's home | home | He wound the great clock for sixty years and now winds noodles.
Ambrose Pettifer's Ceiling | Star mapper's home | home | Never saw the sky, so he painted it from other people's letters.`,
    "orc home": `
Garrok Loves Clocks | Home | home | Has fists like hams and the only watch in the street that is right.
The Quiet Orc | Reader's rooms | home | Urda moved here for the peace and brought nine hundred war stories.
Tharg's Tiny Tools | Hobbyist's home | home | Builds ships in bottles, using a hammer and very deep breaths.
Hrulla's Lodger | Shared home | home | The lodger is a gnome who opens the jars. Or so she lets him think.`,
    "goblin home": `
Fast Fazzi's | Errand runner's home | home | Delivers messages before they are finished, so endings may vary.
The Moss on the Clock | Rooftop moss garden | farm | The moss on the north wall ripens at ten past, so she picks it then.
Snozzle's Spare Room | Home | home | Everything in it is spare, starting with Snozzle's brother.`,
    "troll home": `
Dolm Stands Still | Troll's home | home | Neighbours set their watches by Dolm, who crosses the street once a day.`,
    "gnome shop": `
Whistledown & Daughters | Pocket watch shop | gizmo | Each daughter makes one part and refuses to say which is the best.
The Winding Key | Key and spring shop | gizmo | Has a key for every clockwork, and one for a clockwork nobody has met.
Cornelius Tock-Hathaway | Cuckoo clock maker | gizmo | Bats instead of cuckoos, for reasons of realism.
The Eager Kettle | Self-boiling kettles | gizmo | They boil when they think you look tired, and are seldom wrong.
Loupe & Squint | Eyeglass maker | glass | Ends each fitting by asking you to read the shop's rather long bill.
Primrose Pinderby's Pens | Self-writing pens | craft | They write what you meant, so read the letter before posting.
The Second Hand | Used clock shop | gizmo | Every clock here has been late for someone else first.
Humphrey Gimble's Legs | Walking stool shop | gizmo | The stools follow you about and sit down when you do.
The Sixty Biscuits | Biscuit bar | cook | One is eaten each minute, and at sixty the clerk is replaced.
Nettleby's Musical Hinges | Hinge maker | gizmo | Doors that play a tune, and the burglar's one is very loud.
The Tidy Toolbox | Tool case maker | craft | A place for each tool, and a small sigh if you use the wrong one.
Araminta Flux | Hand lamp shop | gizmo | Lamps that follow your eyes, best not worn by gossips.
The Measured Drop | Tonic bar | brew | Drinks poured by a dropper, so a round takes the evening.
Spindlewick's Automatic Cat | Clockwork pet shop | gizmo | It ignores you, just as advertised, and costs extra to purr.
Pocket & Pleat | Apron tailor | cloth | Forty pockets as standard, with a map of them sewn inside.
Gideon Flywheel, Late | Alarm clock shop | gizmo | He sells the clock that tips you out, and has never owned one.
The Balanced Shelf | Spirit level maker | craft | Every shelf in the shop is straight, and the street now looks wrong.
Eudora's Bubble Gauges | Glass gauge maker | glass | Tiny tubes with a bubble in each, and she has names for the bubbles.
The Perpetual Something | Motion machine seller | gizmo | It has run for a century, but someone does wind it at night.
Wimpole's Winders | Toy train maker | gizmo | Trains for children, tested for hours each day by nobody's children.`,
    "troll shop": `
Thumb Bread | Bakery | cook | Grauna presses one thumb in each loaf, and the butter pools there.
Bram Carries It Home | Crate maker | craft | Buy a crate for your clock and Bram walks behind it, tiptoeing.`,
    "goblin shop": `
It Still Goes | Mended gizmo stall | gizmo | Bought broken in the morning, sold ticking at noon, broken by supper.
Minute Noodles | Noodle bar | cook | The timer is a goblin with a gong and no patience.`,
    "orc shop": `
Ragna's Exact Edge | Fine dagger maker | arms | Measures the edge in hairs, and keeps a hair for the purpose.`,
  },
  // ── orcs: blades, armour, hinges, and what smiths do when they sit down ──
  anvil: {
    "orc works": `
Gharra Ironjaw's Pour | Blade steel smelter | smelt | She listens to the melt and says when, and it has never argued.
The Red Quench | Sword hardener | forge | Hot blade, cold oil, one long hiss, and everybody claps.
Three Brothers Crucible | Bronze smelter | smelt | Two pour and one shouts, and they swap when his voice goes.`,
    "troll works": `
Slagga's Second Melt | Scrap iron melter | smelt | Dented armour goes in, plain bars come out, and no one's defeat is mentioned.`,
    "orc home": `
Uthgar's Loud House | Smith's home | home | He took up hammering as a job so that he could rest at home. It failed.
Clan Vorrak | Clan house | home | Thirty orcs, one table, and a rule about elbows carved into it.
The Shield Wall | Home | home | Built from the shields of nine grandfathers, and it leaks at none of them.
Old Grashna Never Lost | Champion's home | home | Undefeated at arm wrestling, and still waiting for the postman to accept.
The Cooling Bench | Smiths' rest house | heal | Burnt fingers are dipped, wrapped and told a story about worse ones.
Morgha's Seven Sons | Family hall | home | She has seven sons, all smiths, and the only quiet hammer.
House of the Broken Sword | Home | home | The sword hangs above the hearth, and he will tell you, so sit down.
Krunn & the Kitten | Home | home | It turned up in a helmet, and the helmet has been its house ever since.
The Hammer Hands | Smiths' guild | guild | To join, one must drive a nail with a hand that hurts and not mention it.
Brogga Stonebrow | Veteran's home | home | She has eleven scars, and the best of them came from a cheese.
The Night Hammer | Night smith's home | home | Works while others sleep, and is thanked for it by nobody.
Two Doors, One Feud | Divided house | home | The sisters stopped speaking over a ladle and share every other meal.
The Grey Tub | Smiths' wash house | bath | Forty smiths climb in grey and climb out pink, and the water needs a day off.
Drakka's First House | Newlyweds' home | home | The wedding cake was iron, and they still use it as a step.
The Pit Below | Iron pit head | mine | The ladder starts in the kitchen, and miners must wipe their feet twice.
Ghorza Reads Aloud | Storyteller's home | home | Half the street sits on her steps at dusk, pretending to mend straps.
The Warm Side | Home | home | Shares a wall with a forge, so the socks are always dry.
Vaskar Six-Fingers | Harpist's home | home | The extra finger makes him the best harpist among the orcs. There are two.
House Without a Weapon | Home | home | A single blunt spoon hangs over the door, and it is respected.
Rukha's Roof Goats | Goat keeper | farm | The goats like the hot tiles, and the cheese comes out faintly smoked.
The Long Table | Clan house | home | Seats fifty, and the draught at the far end is reserved for sons-in-law.
Skarn & Skarn | Father and son's home | home | One snores in iron, the other in bronze, and the neighbours can tell.
The Yard of Beginners | Forge school | school | The first lesson is sweeping, and so are the next two hundred.
Bhurka's Bent Nails | Apprentice's home | home | She keeps all her mistakes in a barrel and has nearly filled it.
The Helmet Garden | Helmet fungus garden | farm | Fungus grows best in old helmets, above all in those from lost battles.
Orla Oakfist | Wrestler's home | home | Hugs are free, though a healer usually waits in the street.
The Ember Nursery | Family home | home | The children's lamp is a lava pebble, which is on its ninth child.
Gorm's Good Ear | Bell tester's home | home | The other ear went to a very large bell, and he bears it no malice.
House of the Three Belts | Home | home | He holds the belts for lifting, throwing and pancakes.
Bellows Boys' Bunk | Bellows crew's lodgings | home | Twelve in a room, all breathing in time out of habit.
The Hand Pump on Fuller | Air pump house | pump | When the great bellows rest, ten orcs keep the street breathing by singing.
Thokka Won't Sell | Home | home | Three swordsmiths want the house, and she likes telling them no.
Shorn Beard House | Home | home | Lost a bet, lost the beard, and found that everyone knew his mother's chin.
Granny Skullsplit | Grandmother's rooms | home | The name is from walnuts, which she still does with one hand.
The Soft Bed | Home | home | Nobody in the street may know about the feather mattress.
Vurmok's Unfinished Statue | Sculptor's home | home | It is him, but the arms keep coming out bigger.
The Coal Black Cat | Home | home | The cat is grey, in fact, and nobody has seen it washed.
Iron Rations | Smiths' storehouse | store | Dried sausage and hard bread for sieges, eaten mainly by children on dares.
Dargha's Drill Yard | Sergeant's home | home | Her tulips of tin stand in rows and have never been told to relax.
The Slow Barrel | Ale cellar | brew | The ale has rested since the brewer's wedding, and is the calmer of the two.
Haldra Greatspoon | Camp cook's home | home | She fed an army for ten years and can't cook for fewer than forty.
The Bad Knee | Miner's home | home | He gave it to the mountain, he says, and the mountain never wrote back.
Clan Orrush, Both Sides | Clan house | home | A chalk line runs down the hall, and the dog alone may cross it.
The Weeping Orc | Poet's home | home | He cries at weddings, at sunsets in books, and at well-made hinges.
Tuskpolish | Dandy's home | home | Zhurg shines both tusks each night and sleeps carefully on his back.
Red Lamp Shaft | Deep iron mine | mine | When the lamp is lit they have struck ore, and when it isn't they are cross.
The Empty Scabbard | Peacemaker's home | home | She swapped the sword for a goose, which wins more arguments.
Barrak's Extra Chair | Home | home | Kept free for a friend at sea, who may not know that he is invited.
The Singed Curtain | Home | home | On its ninth set of curtains, this home now simply calls them wicks.
Zugga's Triplets | Young family's home | home | Named First, Second and Oh, in that order.
The Arm Wrestlers' Order | Strong arms' guild | guild | All votes are settled by hand, and the minutes include a bandage list.
Rusk Who Was a Baker | Changed smith's home | home | His swords are poor, but they come in a paper bag and smell of bread.
Furrow and Forge | Slag-bed root garden | farm | The roots grow hot in warm slag and must be pulled with tongs.
The Big Boots | Home | home | They stand outside all day, so that people think he is in.
Khazga's Clean Hands | Home | home | The only clean hands in the quarter, and nobody trusts them.
Spark Catcher's | Fire warden's home | home | He sleeps in a wet coat with one eye on the neighbours' roofs.
The Pressure Gate | Lava pump house | pump | Four levers and four orcs, and a very firm chat if one of them yawns.
The Oath Stone | Clan house | home | Every child swears on it to do great things, and then the dishes.
The Cold Forge | Home and old smithy | forge | She lights it once a year to mend the neighbours' pans for nothing.`,
    "goblin home": `
Squib Lives Loudly | Home | home | Rented cheap because of the hammers, so he bought a trumpet.
The Rust Eaters | Scrap pickers' den | home | They follow the smiths home and live well on what drops.
Little Nik, Big Door | Home | home | It was an orc's house, and the handle is a two-goblin job.`,
    "gnome home": `
Theodric Bellweather's Plugs | Home | home | He invented the earplug in his first week here, out of pure need.
Lady Winifred Ampersand | Sword collector's home | home | Owns sixty swords and has cut herself on the envelope opener.
The Bellows Clerk | Air meter house | pump | He writes down every breath the street takes, and rounds up at holidays.
Osric Tumblethwaite | Metal taster's home | home | Tells steels apart with his tongue, and has only four teeth to spare.
Dampers | Home | home | The whole house rests on wool, and floats politely when hammers fall.
Constance Quibble's Ripples | Tea reader's home | home | Reads the future in the ripples, which is always "more hammering".`,
    "troll home": `
Dunt the Anvil Lifter | Troll's home | home | Smiths call him when they want to sweep underneath.
Humm | Home | home | A hammer song gets stuck in his head and comes out days later, deeper.
The Bottom Step Mine | Pick mine | mine | Old Kragg digs by hand, straight down, and waves when you shout.
Two Stones and a Pillow | Home | home | They had three stones, but one of them got married.`,
    "orc shop": `
Bhorgun's Big Axes | Axe smith | arms | There is also a small axe, hung high up where it can't be teased.
The Straight Sword | Swordsmith | arms | The curved ones are in the back, and are spoken of with regret.
Horseshoes for Anything | Shoeing smith | forge | He has shod mules, goats, a table, and one very patient lizard.
The Second Skin | Chain mail knitter | arms | Knits steel by the fire, one row plain, one row pain.
Hot Off The Block | Sausage forge | cook | Sausages are hammered flat, seared on an anvil and served on a shield.
Urgha Nailbiter | Nail smith | forge | Forty nails a minute, spat onto the block from between her teeth.
The Fist & Flagon | Smiths' beer hall | brew | Mugs are bolted to the table, and so is the table.
Shoulders by Skorr | Armour fitter | arms | Makes narrow orcs wide and wide orcs come through doors sideways.
Gatekeepers | Gate and grille smith | forge | Each gate is tested by the smith's mother-in-law at a run.
The Merry Mace | Mace maker | arms | The spikes come in star, flower and birthday patterns.
Pots for Giants | Cauldron smith | forge | The smallest feeds twelve, and the largest has a ladder and a lifebelt.
Dhulga's Knife School | Kitchen knife maker | arms | Every buyer must first slice an onion without weeping or boasting.
The Wrong End | Spear maker | arms | A red ribbon marks which end to hold, added after a long week.
Meat, Then More Meat | Roast house | cook | There is a turnip on the menu, but the waiter will ask if you are well.
Chains and Sons | Chain smith | forge | The sons are always linked to one job or another.
Hinge of Fate | Door ironwork | forge | A squeak can be ordered, for those who like warning of visitors.
The Soft Glove | Padding and lining shop | cloth | Sews the woolly side of armour, and is sworn to silence about it.
Battle-Worn, Barely | Used armour | arms | The hole in the back is explained freely and at length.
Ironjaw Junior | Children's smithy | forge | Wooden handles, dull hammers and real fire, with grandmothers looking on.
The Whetstone Song | Blade sharpener | arms | He sharpens to a tune, and dull knives get the slow verse.
Horn & Buckle | Helmet horn fitter | arms | The horns are glued on, and he would like that to stay between us.
Ploughshares | Farm tool smith | forge | He made swords until his daughter asked what they were for.
Stitch It Shut | Field medic | heal | The thread comes in heroic red or a brown that hides the soup.
Gulda's Black Pudding | Butcher's kitchen | cook | It is darker than the night shift and just as filling.
Bolts, All Of Them | Crossbow bolt seller | arms | Customers ask for a dozen and always come back one or two short.
Fire Irons by Ushka | Poker maker | forge | She sells the poker, the tongs, and a stern look for the shovel thief.
The Three Rivets | Boiler patcher | forge | The patches have patches, and the boilers have retired captains' faces.
Crossguard & Pommel | Sword hilt maker | arms | Will put anyone's face on the pommel, except the landlord's again.
The Anvil Shop | Anvil maker | forge | They sell one a month and deliver it in a year.
Shieldpainter Vol | Shield maker | arms | Dragons cost the most, and the ducks are the ones that people buy.
The Thirsty Tongs | Smiths' ale counter | brew | Pays its smiths in ale, so the pump handle is the finest in the street.
Grindle's Smoked Goat | Smokehouse | cook | It hangs in the forge flue for a month and nobody walks past slowly.
Stove Hulga | Stove maker | forge | Her stoves glower in the corner like an aunt, and are just as warm.
The Latch and Lock | Lock smith | forge | Burglars get a discount, provided they tell her how they did it.`,
    "goblin shop": `
Pokey Things | Fork and dart stall | arms | Everything has a point, although the seller is slow to reach his.
Sharp Snikkit | Throwing knives | arms | Mind the far wall, and the near one, and Snikkit.
Slop in a Helmet | Stew stand | cook | Bring back the helmet, since a guard is waiting for it.
Bits and Rivets | Scrap counter | store | Sweeps the smithies for nothing and sells them their own rivets on Friday.
Zap's Hammer Handles | Shaking hammers | gizmo | A hammer that hits by itself, and is still being talked down from the roof.
Crisped Newts | Newt fryer | cook | Served in a paper cone with salt, vinegar and very little newt.
The Little Bellows | Fire tool mender | forge | Mends tongs while the orcs are at lunch, and tells no one how they broke.`,
    "troll shop": `
Gorb Makes Big Hooks | Crane hook forge | forge | He bends the bar round his knee and says sorry to it.
The Bucket of Dark | Black beer cellar | brew | It is sold by the bucket, and the bucket is not the small one.`,
    "gnome shop": `
Aldous Finetrigger | Crossbow engineer | arms | It loads itself, aims itself, and asks twice if you are sure.
The Polite Bellows | Forge fan shop | gizmo | A fan that bows after each breath, which orc smiths secretly adore.`,
  },
  // ── gnomes who own the machines, and those who carry their bags ──
  crown: {
    "orc works": `
Torvak & Partner | Gear steel smelter | smelt | Torvak pours the steel. The partner is a gnome who signs for it.`,
    "troll works": `
Boulderby's Drop Forge | Axle forge | forge | The hammer is a rock, the rock is lifted by Hodd, and Hodd is paid well.`,
    "gnome works": `
Aurelius Goldwhisker's Alloy | Private smelter | smelt | Nobody knows what is in the alloy, least of all his lawyers.
Crumpet-on-the-Coil | Heated steps | bath | Gnomes sit here in towels, discussing money until their noses drip.
Seraphina Brightpane | Window glass works | glass | One pane a day, so clear that three customers have walked through it.
The Thornapple Steam Company | Steam pump house | pump | Sends hot water uphill to anyone with a brass tap and a good name.
Lucasta Pearl-Pembleton | Heat-made gems | gem | Squeezes soot until it sparkles, then squeezes the buyers.
Dudley Fairweather's Tiles | Roof tile kiln | kiln | Red tiles for the rich, and redder ones for the richer next door.
Bartholomew Brasshat & Heirs | Copper refiner | smelt | Three heirs, one furnace, and a will that melts if read too often.
The Glazed Monocle | Eyepiece foundry | glass | Turns out left lenses only, since two would look needy.
Everhot | Self-heating plates | gizmo | A plate that keeps supper warm for a year, whatever the supper thinks.`,
    "gnome home": `
Fotheringay Sprockett III | Inventor's mansion | home | The third in a line of men who all claim to have invented the button.
Villa Flywheel | Factory owner's home | home | The whole house turns to follow the light of the lava, billed by the inch.
The Late Mr. Popplewick | Widow's mansion | home | He is only late for dinner, but she enjoys the black hats.
Lady Cordelia Crankshaft | Heiress's home | home | Owns eleven mills and still turns the sugar tongs by hand.
Two Hundred Lawyers | Lawyers' chambers | guild | They share one door and have been suing each other over it since spring.
Thaddeus Pumpernickel-Gauge | Collector's home | home | Collects receipts and will show you the receipts for them.
Bubble Bath House | Rich gnome's home | home | A pipe of warm foam runs to each room, including the library, sadly.
The Self-Dusting Mansion | Home | home | The dusters have become proud and now refuse to do the stairs.
Ignatius Brindle's Regrets | Inventor's home | home | He sold the zipper for a sandwich and tells the story at every lunch.
The Butler Did Everything | Home | home | The master hasn't been seen for ten years, and the butler wears nice rings.
Philippa Quartermain-Cog | Engineer's home | home | Each stair is a lever, so going to bed also feeds the fish.
The Original Ideas Society | Inventors' guild | guild | New members present an idea, and then learn who had it first.
Horatio Glimmerstack | Chimney baron's home | home | He has forty chimneys and a single, rather small, fire.
Wisteria Lodge, Mechanical | Home | home | Its flowers are copper and are oiled, not watered, by a tearful maid.
Dowager Umberly Pins | Rich widow's home | home | Plays cards with four machines and has taught one of them to cheat.
Lamplit | Home | home | Nine hundred lamps burn here because Clarence Fipps met a mouse once.
Professor Oglethorpe Brill | Professor's home | home | Has proved that chairs don't exist and gives his lectures standing.
Finishing School for Heirs | Heirs' school | school | Teaches young gnomes to hold a fork, a grudge and a majority share.
The Golden Bathtub | Home | home | It is brass, but he hopes that you will write "golden" when you write.
Percival Tidewell's Tunnel | Banker's home | home | A private tunnel runs to his bank, and it is where the draught comes from.
Marchioness of Middle Gear | Home | home | The title came free with a machine, and she had cards printed that day.
Three Aunts and a Fortune | Aunts' home | home | Each aunt has a third of the map and none of them will go first.
The House That Answers | Home | home | Say hello to the horn by the door and it tells you to wipe your feet.
Ottokar Spindleshanks | Dancing master's home | home | His partner is a coat stand on wheels, and she leads.
Air by Subscription | Fan house | pump | Pays for itself in fresh air, and there is a scent on Sundays.
Crispin Havelock-Bolt | Bolt king's home | home | One bolt holds the entire house, and he won't say where.
The Folly | Home | home | The architect's bill was the only part that was finished on time.
Euphemia's Listening Room | Home | home | Through the brass ear on her roof she hears seven streets and all their secrets.
The Cog Museum, Private | Collector's home | home | Father, mother and four children live between the glass cases, and dust each other.
Barnabas Inkle, Millionaire | Home | home | It says so on the plate, the mat, the bell and the spoons.
The Paid Applause | Showman's home | home | A small machine claps whenever he comes downstairs.
Rosamund Tweedle-Ashby | Portrait sitter's home | home | Every wall holds her portrait, and the youngest ones hang nearest the door.
The Night Porters | Private watch house | watch | They guard rich doors by night and compare the leftovers at dawn.
Quintus Merriweather Plug | Tycoon's home | home | He made a fortune in bath plugs and let none of it run away.
Heirs, Unproven | Shared lodgings | home | Five gnomes each claim to be the lost son, and split the rent meanwhile.
The Velvet Boiler | Home | home | They dressed the boiler up for guests, and it sits at the table now.
Augusta Finch-Hatchet | Judge's home | home | She sentences the soup to be sent back, and it is carried out.
Clinic of Rich Complaints | Doctor's house | heal | Treats gold rash, throne back, and a fear of small change.
Leopold's Lift | Home | home | The lift only stops at his floor, whatever his wife has to say about it.
The Paper Mansion | Home | home | It was built from rejected plans and rustles whenever somebody is wrong.
Cuthbert & Cuthbert's Ghost | Home | home | The ghost is a clockwork he made to have someone to blame.
The Velvet Mushroom Room | Private truffle cellar | farm | One truffle a month grows here, and it has its own footman.
Beatrix Copperbottom | Pan heiress's home | home | Eats only toast, but from a different pan each day.
The Locked Library | Reader's home | home | He lost the key inside, and reads the spines through the hole.
House of the Eleven Bells | Home | home | One for each servant, though these days Miss Thackeray answers them herself.
Jasper Lumley's Leg | Adventurer's home | home | He lost a leg to a crab, and the replacement can dance and open wine.
The Model City | Model maker's home | home | A tiny city fills the hall, with a tiny hall in it, and so on down.
The Tutor's House | Private tutors' school | school | They teach sums by the hour and bill for the hour's sums.
Hot and Cold Running Butlers | Home | home | The machine that hands out butlers can't be switched off, so please take one.
Euryalus Grindlewick | Private pigment mill | mill | Grinds blue for one painter, who pays him in very blue paintings.
Oswin Lightfinger, Honest | Locksmith's home | home | He opened every safe in the street once, just to leave a card.
Cecily's Weather Room | Home | home | It rains there on Tuesdays, since she read about it and wanted some.
The Testing House | Machine testers | gizmo | They sit on new chairs until something happens, wearing helmets.
Wilberforce Nettlebank | Ex-inventor's home | home | He gave up after the soup cannon, but the neighbours still wear hats.
The Rented Ancestors | Home | home | The paintings go back on Friday, together with the family name.
Gwendoline Thrift | Miser's home | home | One lamp follows her about on a string to save the others.`,
    "goblin home": `
Snorri No Longer Poor | Lucky goblin's home | home | He found a diamond in a turnip and has eaten turnips ever since.
The Gold-Plated Shack | Home | home | He was fond of the shack, so when the money came he only had it dipped.
Fleeb the Heir | Home | home | A rich gnome left him everything by mistake, and he is learning to sit.
Under the Mansion | Cellar den | home | They live beneath a banker and eat whatever rolls.
Mimsa's Snail Terraces | Snail farm | farm | Fat snails for fine tables, walked twice a day.`,
    "troll home": `
Grauth the Gatepost | Doorman's home | home | A visitor hung a hat on him in his first week, and he has kept it.
Pebble Collection | Home | home | Olm has three pebbles, and people come from two streets away to hear about them.
Madam Thudd | Opera singer's home | home | When she practises, the neighbours take down their mirrors.
The Rich Seam | Private silver mine | mine | It begins behind the coats, and the family calls it "going to the bank".
Bolder's Bed | Piano mover's home | home | He sleeps on a piano nobody came back for, and sometimes it plays.
The House They Built Around | Home | home | Old Hurm was sitting here first, and he didn't mind the walls.`,
    "orc home": `
Colonel Brakka Steeltooth | Colonel's home | home | The steel tooth picks up faint music from passing machines.
The Bodyguard's Day Off | Bodyguard's home | home | On his day off he walks behind nobody and feels a little lost.
Hired Muscle, Upstairs | Movers' lodgings | home | Four orcs who can move your safe, and apologise to your stairs.
Yorgha's Good China | Home | home | A tea set of eggshell cups, held by hands that could bend a rail.
The Quiet Repair | Discreet smithy | forge | Straightens dented heirlooms before the grandmother is back from the baths.
Mirgul Wrote a Book | Author's home | home | It is called "I Hit It", and there will be a second one.
The Fencing Master | Fencer's home | home | Orvarg teaches rich gnomes to lose without falling over.`,
    "gnome shop": `
Marmaduke Whirligig's | Machine showroom | gizmo | Come in for a teaspoon, go home with a teaspoon that needs a boiler.
Pandora Fizzlewick | Party machines | gizmo | Throws confetti, pours punch, and sees the last guest out by the collar.
The Brass Bathroom | Tap and tub maker | craft | Swan taps, dragon taps, and a plain one kept under a cloth.
Isambard Tiddle, Hatter | Top hat maker | cloth | Hats with a chimney, for gnomes who think hard.
Velour & Valve | Upholsterer | cloth | Covers any engine in plush, if it will sit still.
The Third Prototype | Gadget shop | gizmo | The first two are why the ceiling is new.
Cornelia Butterworth-Bean | Cocoa room | cook | A cup takes nine machines and an hour, but the biscuit is by hand.
The Sapphire Screw | Watch jeweller | gem | Jewels for the inside of a watch, where only the mender sees them.
Digby's Doorbells | Doorbell maker | gizmo | One bell pretends you are out, which is the one that sells.
The Monogram | Initials engraver | craft | Puts your letters on anything, and has done a cat's bowl for the cat.
Finnegan Thrupp's Tailcoats | Coat tailor | cloth | The tails are wound up on Monday and swish until Friday.
The Reasonable Yacht | Airship seller | port | Small airships for one, with a bell, an anchor and a cushion for regret.
Ludmilla Prisk's Chandeliers | Chandelier maker | glass | Six hundred drops of glass, and she can hear if one is sulking.
The Unlikely Umbrella Stand | Hall furniture | craft | It takes your umbrella and, if treated well, gives it back.
Bertram Oakapple's Robots | Clockwork servants | gizmo | They bow, they pour, and they talk about you once the door shuts.
Caviar of the Deep | Cave fish eggs | cook | Three eggs on a cracker, under a lamp, with a violinist.
The Diamond Drill | Drill bit jeweller | gem | A bit for the miner, a ring for his wife, and both from the same stone.
Perkin's Personal Pistons | Lifting shoes | gizmo | Adds an inch for the evening, or a yard if you sneeze.
Tisane & Tubing | Cordial bar | brew | The drink goes round the room twice in glass pipes before it finds you.
Dr. Fabian Mendacott | Fashionable doctor | heal | Every illness here has a long name and a matching scarf.
Hortensia's Copper Curls | Wig maker | craft | Wigs wound from wire, guaranteed to outlast the head.
The Second Fortune | Banker's junk shop | store | Buy back what your father sold, at what your father would call a robbery.
The Portrait Machine | Drawing machine hall | show | Sit still for a minute and it draws you, a little kinder than you are.
Zebulon Sparrowhawk | Spyhole maker | glass | Door lenses that make any visitor look like a small, worried fish.
The Gilded Pillow | Grand guest rooms | bed | The bed reads to you, and turns its own page with a little cough.
Hercules Pym | Exercise machines | gizmo | The machine does the lifting while you watch it with a cool drink.
Lace by Lever | Lace mill shop | cloth | One gnome, one lever, nine yards of lace, and a very strong left arm.
Prudence Applecrank's Pantry | Labour-saving kitchens | gizmo | Peels an egg in under an hour, using only four servants.
The Marble Rinse | Beard and bath parlour | bath | Beards are washed, waxed and read aloud to under warm towels.
Ptolemy's Parlour Games | Game maker | craft | The rules fill two books, and the second is about the first.
Beauregard's Beautiful Teeth | Dentist | heal | Brass, copper or pearl, and one can order them a size too grand.
Nibs, Knobs and Finials | Knob maker | craft | He makes the round bit at the end of things, and only that.`,
    "goblin shop": `
Used Rich Things | Cast-off shop | store | Everything here was thrown out of a better window.
Skrimp's Skimpy Sandwiches | Sandwich counter | cook | Very small, very square, and the crusts are sold round the back.
Boffo the Unasked | Living room comic | show | Tells jokes in shop windows until he is paid to go next door.
The Sausage Under Glass | Fancy sausage bar | cook | An ordinary sausage with a silver lid, at nine times the price.
Nib's Velvet Offcuts | Trimmings seller | cloth | Half the street's cushions once belonged to the other half's curtains.`,
    "orc shop": `
Ogrim & Lace | Ornamental iron | forge | Railings with roses on them, made by a man who blushes if you notice.
The Ceremonial Sword | Dress sword maker | arms | Too pretty to fight with, too long to sit with, and never out of fashion.
Brazier Bragga | Fire bowl smith | forge | Her fire bowls glow in the best halls and scowl at the guests.`,
    "troll shop": `
Mossa's Good Mushrooms | Fine mushroom seller | farm | Sings to each one, low and slow, and charges extra for the verses.
Sleep Like a Stone | Rest house for the rich | bed | Bankers lie on warm slate here, and pay to be told nothing.`,
  },
  // ── trolls: stone, mushrooms, and things kept for later ──
  slab: {
    "troll works": `
Old Mossa's Melt | Copper smelter | smelt | She stirs the melt with a pillar and tastes the air, not the copper.
Big Brick | Brick kiln | kiln | Makes one brick at a time, each the size of a goblin's bedroom.
The Warm Hole | Mud bath | bath | You climb in tired. When you climb out is between you and the mud.
Durm Cooks Dirt | Clay pot kiln | kiln | He says it is only dirt until it is hot, and then it is a pot.
Tumble Iron | Iron smelter | smelt | Ore falls in by itself, so Guld mostly sits there and nods at it.`,
    "troll home": `
Dunt | Home | home | The house is called Dunt. So is the troll, and so was the hill.
Old Mudda's Roof | Mother's home | home | She pulled the roof up over herself one cold night and kept it.
The Three Boulders | Brothers' house | home | Only one of them is a boulder, but he's the tidy one.
Grumm Sits | Home | home | He sat down to tie a boot in his youth and found that he liked it.
North Face Quarry | Slate quarry | mine | They split slate with wedges, water and a great deal of waiting.
Moss Grows Here | Moss keeper's home | home | It grows on the walls, on the bed, and on Ulda if she naps.
The House With One Room | Home | home | It is a very big room, and everybody in it is pretending not to snore.
Big Ruk Blows | Hand-pumped air house | pump | Ruk works the pump with one foot and knits with the rest of himself.
Broad Ledge Mushrooms | Mushroom farm | farm | Caps grow wide as tables, and the pickers eat lunch off them.
Aunt Gravel | Aunt's home | home | Her voice can be used to sharpen knives, but her lullabies are famous.
The Slow Mill | Grain mill | mill | One troll walks round and round, and the flour tastes of patience.
Thumma's Nine Pillows | Home | home | Nine pillows, each stuffed with a different kind of gravel.
Where Stubb Was | Family home | home | Stubb moved across the street, and the sign has not been told.
Stone Upon Stone | Builder's home | home | Horg builds a wall each day, dislikes it, and starts over after supper.
Cave Bear, Friendly | Bear keeper's home | home | The bear lives upstairs and complains about the noise.
Cold Larder | Ice cave store | store | Butter for the whole city sleeps here, watched by a troll in mittens.
Little Hurga | Small troll's home | home | At nine feet she is the small one, and gets the bed by the fire.
Under the Big Stone | Home | home | It has nearly fallen every day for six hundred years.
Ma Quarry's Eleven | Family den | home | Eleven children, and a dinner bell that once called a whole village.
Marble Cut Seven | Marble quarry | mine | Cuts one to six were practice, and you can buy them as benches.
Olda Remembers | Old troll's home | home | She recalls the stone before the city, and thinks it was quieter.
The Leaning Uncle | Home | home | When he shifts his back, the wall shifts too, so visitors knock softly.
The Drip Farm | Dripstone nursery | farm | Grows white cave cress under one slow drip, and wouldn't hear of two.
Hurl and Catch | Two friends' home | home | They pass a rock back and forth and have not dropped it since they met.
The Flat Place | Home | home | The only level floor in the street, and people come just to stand on it.
Bara Knits Rope | Home | home | Her needles are fence posts, and the scarf reaches the corner.
Too Many Turnips | Turnip cellar | store | They only planted one. Nobody is sure what happened next.
The Weight Lifter's Mother | Home | home | She can lift him, still, and does so when he forgets his hat.
Rumble Below | Home | home | The noise is Grandfather's stomach, and has been reported as a quake twice.
The Granite Bite | Granite quarry | mine | Named after a foreman who bit the rock on a bet, and won.
Goor's Garden | Rock gardener's home | home | He planted nine stones in rows, and swears that one has come up.
Quiet Mountain | Home | home | Ask Thom a question in spring and you will have his answer by the thaw.
The Good Gravel | Gravel store | store | Four heaps: fine, coarse, very coarse, and one that Bem sleeps in.
Two Left Boots | Home | home | A cart delivered them by mistake, and both sisters found that they fit.
Mother of Bridges | Bridge builder's home | home | Karra laid the first stones of three bridges, and walks over them to check.
The Soup Hollow | Family home | home | The floor is a bowl, so the family eats from the middle.
Lodge of the Long Arm | Miners' lodge | mine | They reach into cracks and pull out ore, and once a surprised badger.
Beard Moss Barn | Goat and moss farm | farm | The goats eat the moss, and the moss is growing back on the goats.
Borr Has a Visitor | Home | home | A bird flew in last week, and Borr hasn't moved since, to be polite.
Slate Bed | Stonecutters' lodgings | home | They bring their own blankets and wake up with a slightly new shape.
Hulda's Big Laugh | Home | home | She laughs once a week, and shutters are fastened for it.
The Doorstep | Home | home | A splendid step, forty feet wide, with a rather small house at the back of it.
Chalk Mother | Chalk pit | mine | White from hair to heel, she leaves a clear picture of herself on every chair.
The Old Argument | Married couple's home | home | They began it at the wedding, and each has had two turns so far.
Mule and Mogg | Home | home | Mogg does the talking, and the mule is the one who is right.
Pillar House | Home | home | One pillar is a cousin who came to help and has stayed for the company.
Goblet Fungus Terrace | Fungus farm | farm | Each cup fills with dew at night, and the farm hands start with a toast.
The Big Kettle | Family home | home | It is both the kettle and the bath, in that order.
Lorm's Last House | Hill troll's home | home | He has outlived four houses and is being gentle with this one.
Stones for Grandfather | Home | home | They stack them up beside him, and he hands down the ones he doesn't like.
Brogan's Hollow | Shepherd's home | home | He counts sheep for a living and must do it standing, for safety.
Rubble Row Mill | Stone crusher | mill | Big stones go in at breakfast and gravel is out by supper, with a sigh.
Hamma's Handprints | Potter's home | home | She has pressed a hand in every wall, and children come to measure.
The Bottom of the Barrel | Barrel cellar home | home | The barrel was too large to move, so they put a door in it.
Yawning Pit Four | Salt quarry | mine | Blocks of white salt come up by sledge, licked only on the corners.
Night Moss House | Glow moss farm | farm | The moss gives off enough light to read by, provided the letters are large.`,
    "gnome home": `
Erasmus Stonecount | Rock scholar's home | home | He writes to a granite block each week and feels sure it is thinking it over.
The Trolls' Accountant | Home | home | Nobody here had lost a receipt before, for nobody had kept one.
Gwillim Archway's Ladders | Home | home | In a street built for trolls, the bell pull needs three ladders and a prayer.
The Drain Under Everything | Water pump house | pump | Miss Pottle pumps the quarries dry and collects lost boots.
Miss Tabitha Hush | Whisperer's home | home | She came to teach the trolls to whisper, and is now quite deaf.`,
    "goblin home": `
Between the Toes | Goblin den | home | It lies in the gap between two trolls' houses, where it is warm and dark.
Krikkit's High Shelf | Home | home | A troll lets him have the shelf, and he pays in jokes.
Fungus Feet | Barefoot farmer's plot | farm | Grizzle treads the beds by foot, and won't say what came up between them.
The Echo Renters | Home | home | Shout your rent into the quarry and it will come back as a receipt.
Pebble Pinchers | Family den | home | They take one small stone from the quarry a day and have built a whole kitchen.
Yikk's Safe Spot | Nervous goblin's home | home | It has been stepped on twice, which he calls a very good year.`,
    "orc home": `
Haruk the Rope Puller | Hauler's home | home | He pulled a block up the hill, liked the view, and stayed with it.
The Blasters' House | Powder crew's home | home | Five orcs who speak very loudly and count to ten very carefully.
Durgha's Donkeys | Donkey driver's home | home | The donkeys sleep inside, and Durgha says it is their house.
The Eighth Pickaxe | Miners' diggings | mine | The first seven are in the wall somewhere, and will be found.
Bragg Among Trolls | Home | home | At home he was the big one, and he is taking it well.
The Dust Coat | Quarryman's home | home | He shakes his coat out once a week, and that is where the path came from.
Karsha's Strong Soup | Home | home | The spoon stands up in it, and once it walked.
The Sledge Drivers | Shared lodgings | home | Six drivers live here with one brake, and they are not proud of last winter.
Mogrit's Bench | Stonemason's home | home | He carved the bench for his wife. She has asked for a cushion since.
The Wedge and Rope | Granite mine | mine | They argue with the mountain all day and take home whatever it drops.
House of Bandaged Thumbs | Chisel crew's home | home | The new ones have two bandages, and the old ones hold the chisel for them.
Rest Your Pick | Quarry inn | bed | Beds are long, breakfast is early, and the pick rack has a view.
Big Sister Vrenna | Sisters' home | home | She raised five sisters and a roof, the roof single-handed.`,
    "troll shop": `
Mushrooms, Yes | Mushroom stall | farm | Ask if there are any mushrooms, and the sign has already said it.
Stone Soup | Soup kitchen | cook | It really has a stone in it, and the same one since her grandmother.
Dobb Keeps It | Storage hall | store | Bring a thing. Dobb looks at it, nods, and never forgets it.
Gurd's Millstones | Millstone cutter | craft | Sold in pairs, since a lonely millstone rolls off to look for the other.
The Heavy Loaf | Rye mill and counter | mill | The flour is so dark and dense that sacks have to be rolled home.
Barrels of Barrels | Barrel store | store | The largest holds the others and there is a troll inside, counting.
Lump Bread | Bakery | cook | Half bread, half building material, and warm in either use.
Big Tomb, Little Tomb | Headstone cutter | craft | He leaves room for a joke at the bottom, if the family agrees.
Undermoss | Moss seller | farm | Moss for roofs, for pillows and for sulking on.
Drumm's Deep Beer | Beer cave | brew | Aged under a boulder until the boulder says so.
The Pantry of Hurn | Cheese vault | store | Some of the cheeses are older than the bridges, and a few have names.
Slab & Slab | Tabletop cutter | craft | Tables that outlive the house, and usually hold it up.
Crumb Rock | Feed mill | mill | Grinds oats for mules and bones for soil, and washes up in between.
Bones and Barley | Stew house | cook | The bowls are hollowed boulders, so please don't ask for takeaway.
Ground Ground | Clay grinder | mill | Mabba grinds the ground until it is ground, and laughs each time.
Sit | Sleeping hall | bed | One word on the sign, and it is most of the service.
Hanging Hams | Ham cellar | store | Two hundred hams overhead, and a hat lent to every visitor.
Warm Pots | Potter | kiln | Fat, brown, friendly pots that lean on each other like cousins.
Old Snorra's Lichen Beds | Lichen garden | farm | It grows a finger a year, so today's customers ordered as children.
Crag's Crowbars | Quarry tool smith | forge | He bends the bars by hand first, and then makes them straight for selling.
Good Clay, Bad Clay | Clay seller's kiln | kiln | The bad clay is made into gnomes for gardens, and they do look guilty.
The Mattress Quarry | Stone bed maker | bed | Try one for a night, and most people try it for a week.
Hodda's Healing Stones | Warm stone healer | heal | She puts a hot rock on the sore part and a cold one in your hand.
Bark and Beetle | Woodworm grub farm | farm | The grubs eat old timber all day, and are proud of their figures.
Slab Pie | Pie house | cook | The crust can be stood on, and at weddings somebody always does.
Tarpaulin Troll | Tent cloth weaver | cloth | Weaves cloth so thick that it stands by itself until it is sold.
The Rough Diamond | Quarry gem seller | gem | It means the gems. It might also mean Borga.
Heave | Block and pulley maker | craft | The shop was built with its own pulleys and can be raised for cleaning.
Mugwort Under Stone | Cave herb seller | farm | Bitter leaves tied in bundles by fingers thicker than the bundles.
Nut Cracker | Nut mill | mill | He cracks them in one fist, and the mill is there for the look of it.
Everything On the Floor | Floor-level store | store | Trolls sold off the shelves, and now shop with a rake.
The Pickling Cave | Pickled roots cellar | store | The jars reach the ceiling, and the oldest has begun to glow.
Heavy Doors | Stone door maker | forge | The hinges alone take a month, and slamming one takes two trolls.
Plates by Grobb | Stoneware kiln | kiln | Guaranteed not to break if dropped, although the floor isn't.
Sour Udd's Fermented Fish | Cave fish kitchen | cook | You smell it in the next street, and then find yourself in the queue.
Milk, Thick | Goat dairy | farm | It is sold by the slice, and the goats look rather smug.
The Bag of Holes | Net and sack store | store | Sold by weight, though there is a long quarrel about the holes.
Puffball Patch | Puffball farm | farm | They swell overnight, so the shop opens when the door gives way.
Chew Slowly | Dried toadstool kitchen | cook | Every bite takes a minute, and trolls call it fast food.
Sandstone Sal's | Sand and grit mill | mill | Six kinds of sand, all of them already in your shoes.
The Second Cellar | Root store | store | The first cellar is full. So is this one, but Mumm says to push.`,
    "goblin shop": `
Wart's Tiny Portions | Small plates counter | cook | Trolls order forty plates each, and Wart has bought a second hat.
Gravel, Fancy | Gravel painter | craft | Paints each pebble by hand and sells them as a handful of friends.
Nettle Nob | Nettle and weed stall | farm | He picks them barehanded, and swears in rhyme to pass the time.
Cracked On Purpose | Crackle glaze kiln | kiln | It began as an accident, and is now a style at double the money.
Bug Wrestling, Nightly | Beetle ring | show | The beetles wear small capes, and Thunder Clive is unbeaten.`,
    "orc shop": `
The Quarryman's Friend | Pickaxe maker | arms | For rock on weekdays, and for cave spiders if they start it.
Hrosk's Horseless Shoes | Boot iron smith | forge | Nails iron soles on boots, and you hear his customers from afar.
Ribs, Rack of | Rib grill | cook | One rack feeds an orc, or a gnome and his children for a month.`,
    "gnome shop": `
Dr. Clementine Plaster | Crushed toe clinic | heal | Working next to trolls has made her the greatest toe doctor alive.
Ephraim's Echo Boxes | Echo box maker | craft | Shout into the box at the quarry, and take the answer home.`,
  },
  // ── goblins, scrap, cheap suppers and noise ──
  rattle: {
    "goblin works": `
Snagrat's Scrap Pot | Scrap smelter | smelt | Yesterday it was a bedstead, by tonight it will be forty spoons.
Clank & Sons & Clank | Tin smelter | smelt | There are two Clanks and no sons, but the paint had been bought.
Bottles Reborn | Broken glass melter | glass | Bring in your smashed window and see it again as a pickle jar.
The Boiling Sock | Washing bath house | bath | One tub for goblins, one for socks, and a rope between them.
Hot Gob | Stew works | cook | Forty gallons at a time, stirred with an oar by whoever lost at cards.
Kettle Killer | Kettle melter | smelt | He gives each old kettle one last cup of tea before it goes in.
Mud Pies, Real | Chimney pot kiln | kiln | The faces on the pots are the neighbours', and some have stopped saying hello.
Wormwood Willa's Still | Fizz distillery | brew | The still is made from a trumpet, and the first glass plays a note.
The Last of the Spoons | Cutlery melter | smelt | Forks went in on Monday, so the street is eating with its hands.`,
    "gnome works": `
Lancelot Tinkle's Marbles | Marble glassworks | glass | He makes glass eyes too, and tries hard to keep the boxes apart.`,
    "troll works": `
Bung Melts It | Heavy scrap smelter | smelt | If two goblins can't lift it, Bung puts it in with one hand.`,
    "goblin home": `
The House That Clatters | Home | home | It is made of pan lids, and nobody inside has ever slept past dawn.
Nine in a Boiler | Family den | home | The hatch is the front door, and the whistle blows when supper is ready.
Fizgig's Fourth Attempt | Self-built home | home | The first three are the stairs.
Mama Scrounge | Mother's den | home | If it was yours and is now lost, she has probably put a blanket on it.
Rag, Tag and Bobtail | Shared lodgings | home | Tag pays the rent, Rag cooks, and Bobtail is a rat.
The Bent Gutter | Home | home | It catches rain that has never come, and hope springs from it.
Scrap Heap Number Six | Scrap store | store | It is sorted into useful, not useful, and Snotkin's.
Yowl's Drum Kit | Drummer's home | home | He has eleven pots and no lessons. The neighbours have chipped in for a cushion.
The House That Landed Wrong | Home | home | The lamps stand up, the beds hang down, and visitors must mind the rug overhead.
Zizzik & the Wall of Doors | Door collector's home | home | He has thirty-one doors. Only one opens, and it changes.
Bucket Street Theatre Folk | Actors' lodgings | home | Anyone who asks for sugar gets three acts and a death scene.
The Mushroom Under the Bed | Bedroom mushroom farm | farm | One was a surprise, two a hobby, and now they sleep standing.
Kludge's Own Invention | Tinker's home | home | A machine takes his boots off. He's working on one that gives them back.
Grandpa Snikker | Grandfather's den | home | He says he fought a dragon, then a goose, and the goose gets longer each year.
The Rattling Rooms | Lodging house | home | When a cart passes, everyone's bed moves one room to the left.
Gnaw & Gnash | Twins' den | home | The furniture has to be replaced quite often, and it is delicious.
Junk Shaft Nine | Old rubbish mine | mine | They dig up what the city threw away long ago and sell it to its grandchildren.
Poppet's Pram Garage | Young family's den | home | The pram has six wheels, a horn and a record for the street.
Below the Noise | Cellar den | home | They sleep under the loudest street of all, and only wake if it stops.
Half a Boat | Home | home | There is no water for miles, but she says she'd rather be asked than sorry.
The Tin Moon | Home | home | A dish lid on a string goes up at bedtime, and the children howl at it.
Slapdash House | Builder's home | home | He builds everyone's houses, so everyone is glad he lives in this one.
The Rat Race | Rat racing hall | show | The rats run for cheese, the crowd runs from the bookkeeper.
Jibber and Jabber | Couple's den | home | Both talk at once, and they agree on far more than they know.
Auntie Knuckle's Nook | Aunt's home | home | She pinches cheeks as a greeting, and has a bowl of ice for afterwards.
House of Lost Socks | Home | home | They have nine hundred, and will fight you for the match.
Cricket Loft | Cricket farm | farm | It sings all night, and by lunch some of the choir is crunchy.
Whizz Bang Widow | Widow's den | home | He left her a cellar of fireworks and a warning she has mislaid.
The Loose Tile | Home | home | It falls off at noon, and lunch lasts until somebody puts it back.
Pog's Private Puddle | Home | home | He swims in it daily, both strokes of it.
The Noisy Chimney | Home | home | It coughs, it hoots, and it once said "Gerald" very clearly.
Mill of Odds and Ends | Bark flour mill | mill | Grinds acorns, crusts and bark, and is honest about the crusts.
Sprocket Rats | Orphans' den | home | Eleven small goblins, one large hat, and a roast every Sunday from nowhere.
The Tilted Table | Home | home | Peas roll to the youngest here, so nobody hurries to grow up.
Yakka's Yard of Wheels | Cart wrecker's home | home | He has a hundred wheels and no cart. He is waiting for the right one.
Smudge | Chimney sweep's home | home | He came home clean once, and his wife wouldn't let him in.
The Pump That Squeals | Street water pump | pump | Three strokes for a bucket, and dogs three streets off join in.
Cardboard Castle | Den with a drawbridge | home | The drawbridge is a tray, and tea is served when it comes down.
Nib and Nibbler | Home | home | Nib writes long letters, and Nibbler eats them before the post goes.
The Snoring Contest | Shared lodgings | home | Held nightly without any planning, and won by the lady upstairs.
Barrel of Cousins | Family den | home | Tip it over and see who rolls out, then count to eighteen.
The Rust Garden | Home | home | She waters old iron each day and has grown a lovely orange gate.
Pipsqueak's Tall Tales | Storyteller's den | home | He is the tallest in all of them, and rides a wolf in most.
The Handmade Tunnel | Spoon-dug mine | mine | They dug it with spoons, found tin, and are now saving up for a shovel.
Boggart & Broom | Cleaner's home | home | He is the only sweeper in the quarter and is treated like a wizard.
Stickyfingers' Jam House | Home | home | It is only jam, he says, and holds up both hands to show you.
Ma Wheeze's Accordion | Musician's den | home | It has one key left, but she plays it with such feeling.
Knock Twice, Duck | Home | home | The doorbell is a boot on a string, and it has a long reach.
The Eel Bath | Home | home | The eels came with the tub, so everyone washes at the sink.
The Mouldy Corner | Blue mould cellar | farm | They grow blue mould on purpose for cheese, and everything else gets it free.
Bed, No Breakfast | Hammock house | bed | Forty hammocks on one rope, so everybody gets up when Vik does.
Cobweb Curtains | Spider keeper's home | home | The spiders make the curtains, and are now asking for a day off.
The Tinkers' Moot | Scrap pickers' guild | guild | Members meet weekly to vote on who saw it first.
Squeeze In | Very narrow home | home | They breathe in turns on feast days, when the uncles visit.
Plank by Plank | Home | home | It used to be a fence somewhere else, and that owner still comes by to look.
Gribble's Cog Mill | Rust and rag mill | mill | Rags one day, rust the next, and never again both before lunch.
The Bang Room | Homemade cannon theatre | show | A goblin in a cape is shot through a hoop, and nearly always through it.
What's That Smell | Home | home | It is only supper, and by the third visit you'll miss it.
The Spare Parts Locker | Odd bolts store | store | A bolt for each hole in the city, and no list of the holes.
Uncle Fidget | Uncle's den | home | He can't sit still, so the neighbours tied a churn to his foot.`,
    "troll home": `
Doza in the Alley | Home | home | It was an alley until Doza lay down. Now it is a home and a detour.
The Soft Spot | Home | home | Every stray cat in the quarter sleeps on Humber, who hasn't stretched since.
Clods | Family home | home | They say little and break plates often, and the goblins buy the pieces.
Big Bun's Bucket Hall | Bucket store | store | Two thousand buckets, and Bun knows which one is sad.
The Ear Plugger | Home | home | He came for the cheap rent, and wears two loaves tied round his head.
Mumma Moot | Home | home | Lost goblin children are kept on her shoulder until someone shouts the right name.
Stands Like a House | Home | home | Look twice, for the left-hand wall is Throd.`,
    "orc home": `
Shagra Can't Hear You | Retired cannoneer's home | home | Speak up, or better, wave, or best of all, bring cake.
The Wrong Barracks | Home | home | Four soldiers got lost on the way to duty and have made it very cosy.
Burzha's Backyard Brawls | Boxer's home | home | Opponents are bandaged by her mother and sent home with a pie.
Hand Over Hand | Rope pump house | pump | Two orcs haul buckets all day, singing a song with one word, which is "up".
The Ex-Wrestler's Budgies | Home | home | Forty small birds and one huge orc, who does all of their voices.
Hargul the Peacekeeper | Neighbour's home | home | He ends every fight in the street by joining it.
Grandma Warhorn | Grandmother's home | home | When the horn sounds, the whole block washes its hands for dinner.
The Dancing Orc | Dancer's home | home | The floor has been replaced twice, but have you seen him turn?`,
    "gnome home": `
Nathaniel Snodgrass, Lost | Home | home | He took one wrong turn in his youth and is too proud to ask about it.
Millicent's Noise Museum | Sound collector's home | home | Keeps bangs in jars, labelled, and only one of them has got out.
The Night School for Tinkers | Repair school | school | Lessons begin when something breaks, so there are few holidays.
Everard Bumblecog | Failed inventor's home | home | Nothing he makes works in his own street, so here he is a genius.
Wilhelmina Patch's Leaks | Pipe patcher's home | home | She has patched every pipe in the quarter, and sings to them by name.
Ferdinand Moth's Tin Lodger | Home | home | The lodger is a machine that came with the flat and won't pay either.`,
    "goblin shop": `
Slurp | Noodle counter | cook | There is one rule here, and it is the name of the place.
Glug's Cheap Cider | Cider cellar | brew | Two cups for a coin, and a bench to lie on is included.
Bits of Things | Spare bits shop | store | Bring a hole, and Fikk will find you something that was not made for it.
The Crispy Bat | Bat wing fryer | cook | They sell wings only, and the bats, being clockwork, grow new ones.
Bung It On the Pile | Junk yard counter | store | Bring one thing, take one thing, and mind the wobble.
Fungus On Toast | Toast bar | cook | You may have the fungus without toast, but the toast will be hurt.
Pansy Slagg's Tattoos | Ink and needle parlour | craft | No charge for the spelling mistakes, and no money back for them either.
Bangers | Loud sausage grill | cook | They really bang, and there are goggles by the mustard.
Wobble Juice | Jelly beer bar | brew | You need a fork for the first half and a friend for the second.
Patch Upon Patch | Trouser mender | cloth | The original trousers are long gone, but the patches hold hands.
The Bone Xylophone | Late music hall | show | Ribs from the kitchen, sticks from the bar, and three songs, all of them fast.
Snot-Green Paint Co. | Paint mixer | craft | There are other colours, but they all go green by the weekend.
Three-Legged Rats | Pie and mash counter | cook | The name is a joke. The pies are potato, and the rats are staff.
Bunks and Fleas | Cheap night beds | bed | The fleas are trained, and turn in at ten with everyone else.
Clatter Carts | Pull-along carts | craft | No two wheels match, and the clatter is how people know you are coming.
Rust Bucket's Rockets | Homemade rockets | gizmo | He guarantees that they go up, and will not speak about later.
The Soggy Pickle | Pickle and chip counter | cook | The pickles were crisp in the days of the old king.
Whose Boots | Lost boots stall | store | If they fit then they were yours, and if they pinch they were your brother's.
Gutter Greens | Pavement cress grower | farm | Everything here grew in a crack, and is all the braver for it.
Sharp-ish | Sword patcher | arms | Two broken swords make one long one, with a bend for corners.
Squash the Fly | Fairground arcade | show | Hit the fly, win a fly. The top prize is a swatter.
Grit in Your Teeth | Coarse flour mill | mill | Stone-ground, with much of the stone still in it.
The Wash and Growl | Barber and hot tub | bath | A trim, a scrub, and a mirror held up to growl at.
Dregs | Leftover beer cellar | brew | The ends of other barrels, mixed, and named after how you will feel.
Fall Asleep Here | Bench hotel | bed | You pay by the yawn, and heavy sleepers get a discount.
The Clothes Off My Back | Instant swap shop | cloth | Krump sells what he is wearing, so shoppers come early and blush late.
Leftover Lunch | Second-try diner | cook | It didn't sell at noon uptown, but Mags has put an egg on it.`,
    "orc shop": `
Hit It Again | Emergency smithy | forge | The first hit is a warning, and the second is the repair.
Clubs and Cudgels | Club maker | arms | Oak, ash or frozen fish, and the last must be used by Thursday.`,
    "troll shop": `
Cracked Pots, Cheap | Seconds kiln | kiln | Umma sat on the last batch. It is lovely as plates.
The Lap of Grumma | Crib and cot house | bed | Tired parents leave the baby with Grumma, and are found asleep beside it.`,
    "gnome shop": `
Tuppence Gearloose Mends | Junk gizmo mender | gizmo | Three wires, one spring, and suddenly the toaster can count.
Bartleby's Better Ears | Ear trumpet maker | craft | Sells a trumpet that turns shouting into whispering, and it has a waiting list.
Dorothea Plinth, Seamstress | Oilskin tailor | cloth | Her coats shed rust, soup and opinions.
Dr. Hamish Tourniquet | Patching clinic | heal | He sews neat rows and lets you choose the thread, the scar and the story.
Parcels, Probably | Parcel office | port | It will get there, he promises, and is wise enough not to say what.
Sixtus Pebblebrook's Signs | Sign painter | craft | He corrects spelling at no charge and has been chased for it.`,
  },
};
/** The fourteen that stand over the roofs. Each line has its own people: see `LANDMARKS` in `plan.ts`. */
export const TALL = `
The Stack of Beds | Tall inn | bed | Each floor is cheaper than the one below, and the top one pays you.
Snik's Uncle's Tower | Pedlars' guild | guild | He built it to look down on his brother, and then rented out the rest.
The Minute Flags | Clock signal watch | watch | Gnomes at the top wave flags each minute, so that nobody can say they didn't know.
The Tall Tables | School of numbers | school | Sums get harder as the stairs go up, and the roof is for long division.
Vorgha's Reach | Weaponsmiths' guild | guild | Young smiths carry an anvil to the top, and wiser ones ask for it back down.
The Red Eye | Fire watch tower | watch | One orc is always awake up there, with a bell, a bucket and strong tea.
Ampleforth Spire-Pinion | Investors' guild | guild | The lift is faster on the way down for those whose ideas were weak.
The Paper Pennant | Airship booking tower | port | Sells tickets, weighs trunks, and faints elegantly if you mention storms.
Tall Dunna's Larder | Tower granary | store | Dunna climbs up with a sack on each shoulder and hums on every landing.
Mushrooms All the Way Up | Tower mushroom farm | farm | The floors are kept dark, and the pickers know each other by cough.
The Shaky Ladder Show | Acrobats' tower | show | Nine floors of tumbling, and the audience is asked to hold the walls.
Hammock Heights | Stacked hammocks inn | bed | The top hammock swings as wide as the street, and is booked until autumn.
Thrum's Drop Mill | Tower mill | mill | Grain goes in at the roof and by the ground floor it is flour, and dizzy.
The Orcs Who Lift Water | Water tower pump | pump | Nine floors of buckets, and arms to match.`;
/** At the far ends of the bridges, two or one to each, in the order of `CLIFFS`: again a people to each line. */
export const CLIFF_HOUSES = `
Old Hogg at the End | Bridge troll's home | home | He never charged a toll, but people leave biscuits to be safe.
Snitch's Lookout | Goblin lookout | watch | Sees everyone who crosses the bridge, and their shopping.
The Far Shaft | Iron mine lodge | mine | Orcs go in singing and come out humming, and that is how shifts are told apart.
Zargha's Two Views | Hermit orc's home | home | One window shows the city and the other shows rock, and she prefers the rock.
Cosmo Bridgewater-Hush | Hermit scholar's home | home | He came to write one book in peace, and has sharpened some lovely pencils.
The Bat Census | Bat counter's hut | watch | Nobody asked for a count of the bats, but it is four thousand and six.
Gudd Wants Quiet | Hermit's cave | home | There is a mat outside, and it says "No".
Stub | Little home on the rock | home | Troll, chair, pot and pipe, in that order from the door.
The Lantern Lodge | Miners' lodge | mine | Every miner has a hook, and nobody goes to bed while one lamp is missing.
Fleck's Nest | Goblin's perch | home | He climbed up after a hat ten years ago and still has the hat.
Caravan Rest at Bridge Seven | Caravan yard | port | Mules are fed, wheels are greased, and the bragging is weighed as cargo.
Orrga Minds the Tunnel | Tunnel keeper's home | home | She sweeps the tunnel to the first bend and says the rest is not hers.
The Goblins' Tin Hole | Tin mine | mine | It is a small hole with a big sign, which was the larger expense.
Dangling Laundry | Family den | home | One dropped shirt takes a minute to land, and the children time it.
The Copper Vein | Copper mine | mine | Green walls, green beards, and very green sandwiches.
Hurk's Long Walk Home | Home | home | He works at the other end of the bridge, and has met every plank.
Euphrates Lull, Air Taster | Air gauge hut | pump | She sniffs the tunnel each hour, and nods, and the city breathes on.
Krabbit's Crow's Nest | Smugglers' lookout | home | He quit smuggling long ago, yet hides his cheese out of habit.
Little Observatory of Rock | Crack watcher's hut | watch | Measures one crack in the cavern wall, and has grown fond of it.
Grub Gully | Cliff grub farm | farm | The grubs enjoy the view, or in any case they all face the same way.
Thessaly Brook-Hammer | Prospector's home | home | She has been one day from a great find for thirty years.
The Crystal Pickers | Crystal mine | gem | They pick from ropes, wear felt slippers, and never, ever sneeze.
Uncle Alaric's Folly | Tiny cliff house | home | It has a grand staircase that leads to a very small bed.
Smoke Hole Lodge | Coal mine lodge | mine | They wash on the doorstep in rows, and then guess who is who.
The Rope Guide | Climber's den | port | For a coin Tibb leads you to the tunnels, and for two he brings you back.
Horace Winterbottom's Echo | Hermit's home | home | They play chess by shouting, and the echo is ahead.
Hold Fast | Bridge wardens' post | watch | Two orcs tighten the bolts each morning and stamp on every plate.
Thorn and Thistle | Ex-soldiers' home | home | They fought on opposite sides, and now they do so over the crossword.
The Snail Post | Letter snail stable | port | Slow, but no letter has yet been dropped, because it is stuck on.
The Echo Mine | Lead mine | mine | Shout "gold" down the shaft and it answers "lead", honest to the last.
Four Hammocks and a Goat | Shared den | home | The goat came up on her own, and nobody dares to ask her how.
The Deep Door | Troll mine | mine | Behind the door is a hole, and at the bottom is Bror, who says hello.
Lettice Farthingale's Ferns | Fern nursery | farm | She grows ferns in teapots, by the light of one very patient crystal.
Moor's Ledge Farm | Ledge moss farm | farm | He ploughs the ledge sideways, tied to a ring, whistling.
The Pebble Droppers | Three brothers' den | home | They drop a pebble each evening and listen, and then it is bedtime.
Skee's Last Stop | Hermit goblin's home | home | He once spoke to a crowd of four and has been resting up here since.
The Slow Bucket | Cliff well | pump | Down in the morning, up by evening, and Gam says that is the bucket's business.
Ignatia Holloway's Hum | Tunnel listener's hut | home | She writes down all that the mountain says at night. So far it is "mmm".
The Hole Truth | Diggers' claim | mine | Two goblins swear that there is silver here, and swear more each week.
Bridge Twenty-Five Halt | Travellers' inn | bed | The beds face the drop, so guests seldom roll over twice.
Boom, Then Quiet | Quarry blaster's home | home | Hulg was a blaster, and now she raises moths.
Granny Smithereens' Mine | Zinc mine | mine | She lost the map and found the zinc, both on the same afternoon.
The Boots by the Door | Prospectors' home | home | Three pairs, three prospectors, and three stories about who got up first.
The Long Drill | Drill crew's lodge | mine | They have drilled for eleven years and send home a bit of every layer.
Atticus Nightingale-Frost | Cliff painter's home | home | He paints the city every day, and is always one chimney behind.
Mudge Under the Ledge | Troll's home | home | When water drips on his head he moves the drip.
Mighty Small Mine | Garnet mine | mine | It fits one orc at a time, so they take turns to be the crew.
The White Mushroom Ledge | Pale mushroom farm | farm | They have never seen the light, and Hob won't tell them about it.
Boll Waves | Home at the bridge end | home | Boll waves to all who cross, and a tired few cross just for that.
Fuse and Candle | Tunnel blasting lodge | mine | The fuse box and the candle box look alike, so there is now a third box.
Pickle Jar Farm | Cave shrimp farm | farm | The shrimps live in nine big jars and Dorr reads them the news.
Knucklebone Inn | Caravan inn | bed | The dice are loaded, the soup is thin, and it is always full.
Philomena Dewdrop's Pump | Seep water pump | pump | She keeps a leak in the mountain from becoming a lake, one stroke at a time.
The Last Lamp Out | Caravan gate | port | Behind it is the long dark road, and Ushgar sells candles for it.`;
