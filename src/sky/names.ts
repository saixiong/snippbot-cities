/**
 * What every building of High Skerry is: its name, what it is for, and a line about it. The twenty
 * places the city's rules know (`skerry.json`) aren't here: these are the houses round them.
 *
 * One line each, `name | what it is | about it`. `shop` has a shop front, `home` hasn't. `low` stands
 * beside the rails, and `spire` has a tower on its corner. `register.ts` hands them out.
 */
export type Form = "shop" | "shopLow" | "shopSpire" | "home" | "low" | "spire";

export const HOUSES: Record<string, Record<Form, string>> = {
  // ── the front of the city: shops, shows and things nobody needs ──────
  parade: {
    shop: `
The Left Glove | Glove shop | Sells single gloves only. The right ones are in another shop, up the street.
The Right Glove | Glove shop | Sells single gloves only, and isn't speaking to the shop with the left ones.
Umber's Umbrellas | Umbrella maker | Every umbrella opens with a different sigh.
The Patient Button | Button shop | Nine thousand buttons, sorted by mood.
Fennimore's Clocks | Clock shop | None of them agree, and Fennimore says that is the point.
The Second Thought | Letter exchange | Hand in a letter you regret and swap it for a kinder one.
Pocket & Daughter | Pocket maker | Sews secret pockets into any coat while you wait.
The Folded Map | Map shop | Maps of the clouds, out of date by the time they are dry.
Moonbean & Butter | Bakery | Moonbean loaves that rise only if nobody watches.
The Wobbling Jelly | Sweet shop | The green jelly has been in the window for eleven years.
Skein and Spindle | Wool shop | Spins cloud combings into yarn that never quite sits still.
Mirrors by Odalys | Mirror maker | Each mirror is a second slow, so you can catch yourself leaving.
The Ladder Shop | Ladder maker | Ladders of every length, and one that nobody has reached the top of.
Tansy's Hats | Hat maker | The brims are weighted, since the wind up here steals hats.
The Whistling Kettle | Kitchenware | Kettles tuned to a scale. A full set can play a waltz.
Quarter-Past Repairs | Watch mender | Always fifteen minutes from finished.
The Paper Menagerie | Paper folder | Folds birds that flap when the train goes by.
Bristle & Hum | Brush maker | Makes brushes for chimneys, whales and very small teacups.
The Lost Umbrella | Lost property | Half the city's umbrellas are here. The other half are looking.
Cobbler Sorrel | Shoemaker | Puts a lead heel in each boot, against updraughts.
The Tin Orchestra | Music box maker | Winds up forty boxes at noon and lets them argue.
Marbles by Ivo | Glass marbles | Each one has a weather inside.
The Salted Caramel Anchor | Sweet shop | Caramels shaped like the anchors this city never needed.
Hobb's Candles | Candle maker | Sells a candle that burns down and one that burns up.
The Curious Spoon | Spoon carver | Will carve your portrait on a teaspoon, chin first.
Lark & Ledger | Stationer | Notebooks with one page that can't be found again.
The Velvet Hinge | Door fittings | Doorknobs that are polite about being turned.
Pepperwhistle's | Toy shop | The clockwork mice have formed a committee.
The Upright Piano | Piano seller | Has one piano, and has refused every offer for it.
Ribbon and Rule | Ribbon shop | Measures ribbon in arms, and argues about whose.
The Cheerful Knife | Knife grinder | Sings the blade's note back to it until it is sharp.
Ottoline's Fans | Fan maker | One fan, waved hard, once closed a window across the street.
The Small Museum of String | Museum | Four rooms, all of them connected.
Bramble's Jams | Jam shop | Cloudberry jam in jars that must be kept upside down.
The Honest Scale | Weigh house | Weighs parcels, pears and promises, and charges for the first two.
Feather & Lead | Riddle shop | Buy a riddle. The answer costs extra.
The Yellow Door Bookshop | Bookshop | Shelved by the colour of the ending.
Tock's Metronomes | Metronome maker | Customers leave walking in time.
The Soap Bubble Works | Bubble shop | Blows bubbles that last a week and are sold by the string.
Wick's Spectacles | Spectacle maker | Has a pair for reading and a pair for reading between the lines.
The Sleeping Cat | Cushion shop | The largest cushion is a cat, and isn't for sale.
Copper Penny Buttons | Badge maker | Makes a badge for anything you managed today.
The Bottled Breeze | Air seller | Breezes in stoppered bottles, by month and direction.
Sugar & Smoke | Coffee roaster | Roasts skyroot until the whole street leans in.
The Postcard House | Postcards | Views of the city from places nobody can stand.
Tumbledown's Pottery | Potter | Every pot has a dent, put there with care.
The Three-Legged Stool | Furniture maker | Swears the fourth leg is vanity.
Nettle's Kites | Kite maker | Sells kites with a rope for the kite and one for you.
The Quiet Drum | Drum maker | Drums for people with neighbours.
Aunt Pellam's Pickles | Pickle shop | Pickles anything that holds still.
The Inkwell | Ink maker | Makes a blue that only shows when it rains.
Dapple & Dun | Rocking horses | The horses face the window and seem to mind.
The Penny Horizon | Peep show | Look through the hole and see the ground, very small.
Gilt's Frames | Frame maker | Hangs empty frames, and people keep buying the view.
The Unlikely Fruit | Fruit seller | Sells what came up in the basket and what nobody ordered.
Sixpence & Thread | Mending shop | Mends in gold thread, so the tear becomes the best part.
The Snow Globe | Glass globes | Has a globe of this shop with you in it, looking at a globe.
Crumb's Corner | Biscuit shop | Broken biscuits only. They are broken on purpose, to be fair.
The Lantern Slide | Picture show | Shows one hundred painted slides every evening, in a new order.
Not Next Door | Seed cakes | Named by a baker who was tired of being asked.
The Wax Ear | Ear candle seller | Also takes wax copies of ears, for reasons not given.
Finch's Feathers | Quill shop | Only fallen feathers, and each comes with its bird's name.
The Double Knot | Rope and knots | Teaches one new knot with every coil.
Ambergris & Sons | Perfume shop | Sells the smell of rain before it falls.
The Tiny Theatre | Puppet theatre | Seats twelve. The puppets take the better seats.
Odds Without Ends | Remnant shop | The middles of things, very cheap.`,
    shopLow: `
The Rattling Cup | Coffee bar | Cups are half filled, because of the train.
Underfoot Tobacconist | Pipe shop | Every pipe is swept clean when the train passes over.
Thunder Pies | Pie shop | The crust is ready when the next train shakes the shelf.
The Short Shop | Shop for short people | The ceiling is low, and so are the prices.
Rails & Ribbons | Souvenir stand | Flattens a snippbit on the track and calls it a medal.
The Stopped Clock | Clock hospital | The train jolts one back to life now and then.
Sparks | Lamp seller | Fills jars from what the storm drops.
The Nut and Bolt | Hardware | Sells back what falls off the railway.
The Shaking Shelf | China shop | Nothing here is guaranteed past the next train.
Legroom | Stocking shop | Stockings for tall people, and one pair for the Thunderfoot.
Crouch's Fruit | Fruit stall | Mind your head, and try the pears.`,
    shopSpire: `
The Gilded Thimble | Grand tailor | Fits a coat from the top of the tower with a telescope.
Peal & Daughters | Bell founder | Tries each new bell in its own spire, with apologies.
The Tall Tale | Storytellers' house | One storey for every story, and they are building.
The Spyglass | Telescope maker | The tower is one of its telescopes.
Vermilion's | Paint shop | The spire is repainted by whoever buys the most.
The Weathercock Café | Café | The tables turn to keep out of the wind.
Honeycomb House | Honey shop | The bees have the tower and won't discuss it.
The Astronomer's Socks | Sock shop | Warm socks for people who stand still at night.
Madrigal's | Sheet music | Tries out high notes in the high room.
The Crooked Candlestick | Lamp shop | Lit from the top down each evening.
The Pigeon Post | Post office | Letters go out by the top window and come back by the door.
Marchpane Tower | Confectioner | Has built this street in marchpane twice, and eaten it.
The Rainbow Dyer | Cloth dyer | Hangs wet silk from the spire to dry, in view of seven streets.
Aurelio's Automata | Clockwork maker | A clockwork man bows from the balcony, but not to everybody.
The Lucky Lightning | Charm shop | Struck four times and still trading.
The Parasol House | Parasol maker | The spire has a parasol of its own, for the hottest days.
The High Note | Singing school | Students go up a floor when they go up a key.
Penhaligon's Pens | Pen shop | Sells one pen that writes only the truth, and has it back each week.
The Flag Loft | Flag maker | Sews the long blue flags of the landmark towers.
The Second Sunset | Viewing room | From the top one can watch the sun go down again.
Sable & Snow | Cloak maker | Reversible cloaks, for people who can't decide on a season.`,
    home: `
The House of Many Doors | Home | Eleven front doors and one very small hall.
Number None | Home | Left out when the street was numbered, and proud of it.
The Guild of Shopkeepers | Guild hall | Meets on wet days, when nobody is buying.
Mistress Tarn's Rooms | Boarding house | Breakfast is at seven, and so is the gossip.
The Clown's Rest | Home | Three retired clowns, one small door.
The Bank of Small Change | Bank | Keeps snippbits for children and hands them back polished.
The Parade Wardens | Watch house | Four wardens, one whistle, taken in turns.
The Painted House | Home | Repainted each spring by whoever loses at cards.
The Puppet Hospital | Hospital | New strings, new stuffing, visits after two.
The Marching Band Barracks | Band house | Forty players, and walls packed with wool.
The School of Window Dressing | School | The front window is the examination.
The House That Faces Backwards | Home | The builder had the plan the wrong way up.
Juggler's Court | Lodgings | Look up before you knock.
The Lost Children's Bench | Shelter | Cocoa, a bench, and somebody who will go and look.
The Street Sweepers' Hall | Guild hall | Knows what everybody dropped.
The Sign Painters' House | Workshop | Painted most of the signs you just read.
The Office of Misplaced Mornings | City office | Report a morning you can't account for, on the grey form.
Old Marrable's | Home | He sells nothing, and is asked for it daily.
The Twin Houses, Left | Home | Two sisters built one house and then a wall.
The Twin Houses, Right | Home | The wall has a hatch in it, for soup.
The Magician's Landlady | Lodgings | Rents by the week, and checks the wardrobe first.
The Wardrobe | Costume store | Dresses every play on the Parade, and some weddings.
The Fountain Keepers | Workshop | Fish the wishes out, read them, and put them back.
The Silent Auction | Auction rooms | Bids are made by eyebrow.
The Handbill Press | Print shop | Prints the city's posters, and corrects none of them.
The House of a Hundred Clocks | Home | The owner moved here for some quiet.
The Market Office | City office | Gives out the pitches for the stalls, by lot.
The Ventriloquist's | Home | Both of them answer the door.
Stilts | Home | Everything is on the top shelf.
The Crier's House | Town crier | Rehearses softly from five.
The Pastry Cooks' College | School | Failures are given away at the back door.
The House of Loose Change | Home | Every coin found in the street is set in its front step.
The Portrait House | Studio | Your likeness in an hour, or your money and a smaller likeness.
The Society of Collectors | Club | Collects collectors. Forty-one so far.
The Tuning House | Workshop | Tunes street organs, and once a gate.
The Tailors' Almshouse | Almshouse | Retired tailors, and the best curtains in the row.
The Acrobat's Flat | Home | The furniture is on the ceiling, for practice.
The Inkmaker's Widow | Home | Her window box grows only black tulips.
The Parcel Office | Parcel office | Wraps anything, and once wrapped the clerk.
The Night Market Store | Warehouse | Folded stalls, folded stools and one unfolded cat.
The Bill of Sale | Notary | Witnesses bargains, and keeps the ones that were regretted.
The Tightrope Walkers | Home | They come home by the washing line.
The Echo Room | Curiosity | Say something kind. It takes a day to come back.`,
    low: `
The Ducking House | Home | Everyone who lives here bows, out of habit.
The Rail Listener's | Home | Puts an ear to the wall and tells you when the train is due.
The Railway Lost Property | Lost property | Hats, mostly. Some still have the wind in them.`,
    spire: `
The Applause Tower | Theatre club | Claps, on request, for whoever needs it.
The Clockwinders' Tower | Guild hall | Winds the street clocks each dawn, from the top one down.
The Kite Inspector | City office | Watches from the spire, and shouts advice.
The Prompter's House | Home | Whispers forgotten words to the whole street.
The Balloon Warden | Watch tower | Waves the balloons round the washing.
The Poster Tower | Billboard house | The oldest poster is holding up the wall.
The Understudies | Lodgings | Actors who know every part and wait.
The House with the Golden Thumb | Home | A thumb on the spire points at the best pie shop, and has moved twice.
The Trumpeter's | Home | Plays the hour, and sometimes the wrong one.
The Fortune Teller's Tower | Fortune teller | Tells you what you had for breakfast, with great force.
The Lamp Fitters | Workshop | Hangs the lamps along the Parade, and leaves one crooked.
The Confetti Loft | Store | One open window from a disaster.`,
  },
  // ── to the right: eating, music, lodging, late hours ─────────────────
  lantern: {
    shop: `
The Copper Ladle | Soup house | Seven soups on seven steps. You eat your way up.
The Late Breakfast | Café | Serves breakfast until the stars are out.
Dumpling Stairs | Dumpling house | One dumpling a stair, and nobody has reached the attic.
The Red Lantern | Noodle house | Noodles as long as the evening.
The Midnight Baker | Bakery | Opens when the others shut. The queue wears slippers.
The Spice Drawer | Spice shop | One hundred drawers, and one that is only opened by two people.
The Fig and Fiddle | Wine room | Fiddlers eat for nothing if somebody dances.
Paper Moon Lanterns | Lantern maker | Folds a lantern round any wish that fits.
The Toasted Cloud | Toast shop | Whipped cloudberry on toast, with a weight to hold it down.
The Black Pearl Pastry | Pastry shop | Black buns with a gold crumb hidden in one of each dozen.
The Smoke Ring | Smokehouse | Smoked roots, smoked cheese, one smoked hat.
Saffron Sal's | Rice house | Yellow rice, yellow walls, yellow dog.
The Pepper Duel | Hot food | Two dishes face each other, and you choose a side.
The Sugar Loom | Sweet shop | Weaves spun sugar into scarves for eating home.
Olive's Oils | Oil shop | Lamp oil on the left, supper oil on the right. Read the label.
The Singing Pan | Pancake house | The pan hums before it is time to flip.
The Honest Mussel | Shell supper | There is no sea here. They are very good mushrooms.`,
    shopLow: `
The Bumped Head | Cider house | The beam has a cushion now.
The Trembling Jelly | Pudding shop | Set by the train, served between trains.
Rumble & Rye | Bread shop | The dough is kneaded by the noise.
The Conductor's Cut | Butcher of roots | Carves smoked skyroot thinner than a ticket.
The Tin Plate | Canteen | Plates that don't mind falling.
The Last Stop | Night café | Where the late crowd waits for the early train.`,
    shopSpire: `
The Nine o'Clock Bell | Supper club | The bell rings when the pudding is ready.
The Ladder of Wines | Wine tower | The best bottles are at the top, and so are the best excuses.
The Firefly Terrace | Roof café | Lit by jars, and the jars are let go at closing.
The Moon's Tab | Tavern | The moon has owed for one drink since the first night.
The Gilded Radish | Restaurant | Serves one radish in nineteen ways.`,
    home: `
The Cooks' Dormitory | Lodgings | Forty cooks, and they all eat toast at home.
The House of Unpaid Bills | Home | Papered with them, very nicely.
The Dishwashers' Choir | Rehearsal hall | They know every song with a splash in it.
The Sleeping Fiddle | Inn | Rooms with a bow and no strings.
The Waiter's School | School | Lesson one is the soup. Lesson two is the stain.
The Wishing Lamp Inn | Inn | A lamp by every bed that goes out by itself when you dream.
The Tasters' Guild | Guild hall | Fourteen members, each trusted with one flavour.
Grandmother Oriel's | Home | She has never written the recipe down, and has started to hint.
The Tablecloth Laundry | Laundry | Reads the stains, and knows how the evening went.
The Lamplighters' Hall | Guild hall | Lights the Rise at dusk, starting at the bottom.
The Music Lodge | Lodgings | A trombone on each floor, so nobody complains first.
The House of Seven Suppers | Home | The family eats at seven tables and meets for tea.
The Poet's Cellar | Reading room | Rhymes before ten, regrets after.
The Napkin Folders | Workshop | Swans on weekdays, castles on feast days.
The Menu Writers | Print shop | Can make beans sound like an adventure.
The Oversleepers | Inn | Checks you out in the evening, gently.
The Candle Inspector | City office | Tests each by reading a whole book beside it.
The Dance School | School | Two left feet are its favourite pair.
Tamber's House | Home | Plays the same chord at dusk, and the street waits for it.
The Paper Lantern Hospital | Workshop | Patches holes with smaller lanterns.
The Night Nursery | Nursery | Minds children while the Rise is at work.
The Forgotten Reservation | Curiosity | A table is laid here each evening. Nobody recalls for whom.
The Corkscrew House | Home | The stair goes round twice more than it needs to.
The Barrel Loft | Store | Every barrel has a name, and one has a birthday.
The Critics' Club | Club | Can't agree on lunch.
The Violet House | Home | All violet, down to the cat's collar.
The Cheese Cellar | Store | Turned by hand each night, with a word for each wheel.
The Second Fiddle | Lodgings | For musicians who like it that way.
The Lullaby Office | City office | Send your street and window, and somebody sings under it.
The Herbalist's Lodger | Home | Smells of thyme. Nobody has seen the lodger.
The Card Players | Club | The same game since the winter before last.
The Sauce Library | Library | Lends a spoonful at a time.
The Storm Cooks | Home | Two brothers who only cook when it thunders.
The House of Clean Plates | Home | A motto over the door, and a dog behind it.
The Gong Room | Workshop | Beaten thin, tried once, and heard in the Works.
The Silver Polishers | Workshop | Keeps the Rise's forks brighter than its lamps.
The Actor's Kitchen | Home | He burns every dish with great feeling.
The Moth Keeper's | Home | Leaves one lamp burning for them, with a net round it.
The Quiet Table | Reading room | A long table, a lamp each, and no talking till the pie.
The Sommelier's Nose | Home | Insured, and wrapped up in windy weather.
The Lost Recipe Bureau | City office | Two hundred recipes, each missing one line.
The Accordion House | Home | Built thin, and seems to breathe in when it rains.
The Festival Committee | Guild hall | Has planned a feast for every day but one, for a rest.
The Late Post | Post office | Delivers after dark, by the light of the letters.
The Pickled Philosopher | Home | Thinks on the balcony, loudly.
The Ice Cutters | Ice house | Chips it off the high clouds, in blocks.
The Apron Makers | Workshop | One pocket for the spoon and one for the courage.
The Two Pianos | Home | One is played, and the other listens.
The Yawning Door | Inn | Its hinge has the longest creak on the Rise.
The Storyteller's Rest | Home | Three endings are pinned over the bed.
The Lantern Riddlers | Club | Hangs a new riddle over its step every week.
The Midwife's | Midwife | A small lamp in the window means a new citizen.
The Barber of the Rise | Barber | Shaves by lamplight, and sings only the slow songs.
The Doorman's Own Door | Home | He opens it for himself, with a nod.
The Shadow Players | Theatre | One sheet, one lamp, forty hands.
The Peeling Shed | Kitchen | Peels for nine restaurants, and gossips for ten.
The Star Counters | Club | Lost count at four thousand, and began again.
The House of Warm Bricks | Home | Hands them out to whoever has cold feet.`,
    low: `
The Trembling Teacup | Home | Shelves with a rail along the front, learnt the hard way.
The Signalman's Mother | Home | Waves at each train, in case.
The Low Lantern | Inn | Beds on the floor, so there is nowhere to fall.
The Train Counters | Club | Writes each one down. It is always the same one.
The Hum | Home | The walls keep the train's note for a minute.
The Soot Sweepers | Workshop | Brushes the undersides of the rails before supper.
Jolt House | Home | The clock is right after every second train.
The Railway Cooks | Kitchen | Hands hot buns up to the driver on a pole.`,
    spire: `
The Lamp of the Rise | Beacon | The first lamp lit and the last put out.
The Garlic Tower | Store | Plaits hang to the very top. Nothing dares come near.
The Tenor's Tower | Home | Opens the window before the high part, to be kind to the glass.
The Moon Watchers | Club | Meets when it is full, and eats when it isn't.
The Bat Loft | Shelter | Three hundred lodgers, home by dawn.
The Tower of Lost Forks | Curiosity | Where they all go.
The Saxhorn | Music house | Its horn is on the roof, and the breeze plays it a little.
The Smoke Reader | Fortune teller | Reads chimneys, and knows what the street is having.
The House of the Long Table | Banquet hall | It goes out of the window, and has a leg on the balcony.
The Curfew Bell | Bell tower | Rung at midnight, and ignored.
The Dreamers' Tower | Inn | The top bed is booked for a year.
The Swallow House | Shelter | Nests under each sill, and the owner uses the back door.
The Firework Makers | Workshop | Works at the top, with one bucket on each stair.
The Night School | School | Teaches whatever you were too busy to learn.
The Crooked Chimney | Home | Turned aside politely for the neighbour's view.`,
  },
  // ── right and behind: work, metal and noise ──────────────────────────
  works: {
    shop: `
Clamp & Coil | Spring maker | Sells springs, and a cage to carry them home in.
The Bolt Exchange | Hardware | Bring a bolt, take a bolt, no questions.
The Left-Handed Spanner | Tool shop | Tools for the other hand, and for the third.
Rivet's Tea Urn | Tea stall | Strong enough to stand the spoon in.
The Oil Can | Oil seller | Sells a drop, a can, or a very small drum.
Hammerfall | Forge | Beats time for the whole street.
The Glass Lung | Glass blower | Blows storm jars, and hopes.
Sprocket's Second-Hand | Gear dealer | Worn teeth, honest prices.
The Rope Walk Counter | Rope shop | Sold by the length of the shop, which is why it is so long.
The Boiler's Daughter | Pie shop | Bakes on the back of the neighbour's boiler.
Gauge & Dial | Instrument maker | Every needle points at lunch by eleven.
The Solder Pot | Tin mender | Mends pots, kettles and one saxophone.
The Spare Wheel | Wheelwright | Slow trade, since the train took to legs.
Bellows Repaired | Bellows maker | Tested by blowing the last customer's hat off.
The Weld and Wine | Workers' tavern | Wash your hands. The rest is up to you.
Sheet & Son | Tinsmith | Hammers rain gutters that whistle in tune.
The Magnet | Magnet shop | Easy to enter with a full toolbox, hard to leave.
The Leather Apron | Workwear | Aprons, gauntlets and hats that have been hit.
The Blue Flame | Lamp works | Miners' lamps, for a city with nothing to mine.
Pinion's Prosthetics | Limb maker | Fine hands of silver, with a good firm shake.
The Chain Gang | Chain maker | Links for the small rocks that would drift off.
The Grit Merchant | Sand seller | Coarse, fine, and a gift box for polishers.
The Screw Loose | Repair shop | They know about the name.`,
    shopLow: `
Track & Tackle | Railway stores | Everything the Thunderfoot has worn out.
The Greased Rail | Workers' café | The bench slides a little when the train goes by.
The Golden Heel | Leg workshop | Re-soles the train, one foot a day.
Under the Hammer | Scrap yard shop | Whatever drops off the rails is priced by sunset.
The Fuse Box | Spark shop | Keeps the lightning in drawers, labelled by temper.`,
    shopSpire: `
The Whistle Works | Whistle maker | Tries them at the top, at a fair hour.
The Copper Crown | Coppersmith | Roofed its own spire twice, for practice.`,
    home: `
The Gear Cutters' Hall | Guild hall | Sixty-four teeth over the door, one for each member.
The Foundry | Foundry | Pours silver on calm days, so that nothing ripples.
The Pattern Shop | Workshop | Carves in wood what will be cast in metal.
The Old Boiler House | Home | The family sleeps in the boiler. It is very snug.
The Apprentice House | Lodgings | Twelve beds, eleven brooms, one accident a week.
The Test Shed | Workshop | Stand behind the line. No, the other line.
The Draughtsmen | Drawing office | Draws the city's machinery, guessing at the middle.
The Patent Office | City office | Has turned down the wheel, as already taken.
The Bearing House | Workshop | Polishes steel balls until they show tomorrow.
The Pump Room | Pump house | Pushes the cistern's water up to the high taps.
The Quench | Workshop | Hot things go in and a great deal of steam comes out.
Anvil Cottage | Home | A very small house with a very large doorstop.
The Night Shift | Lodgings | Curtains like carpets.
The Day Shift | Lodgings | Shares its beds with the Night Shift, at other hours.
The Engineers' Quarrel | Club | Founded over which way round a screw goes.
The Slag Garden | Garden house | Grows poppies on what the foundry throws out.
The Wire Drawers | Workshop | Pulls silver as thin as a whisper.
The House of the Big Lever | Curiosity | Nobody knows what it does, so nobody has.
The Counterweight | Store | If it moves out, the street tips. So they say.
The Coal Scuttle | Store | Hasn't seen coal in years, and keeps charcoal and cats.
The Mould Loft | Workshop | One shelf for each gate, gutter and gargoyle.
The Safety Officer | City office | Nine fingers, and a talk about it.
The Steam Laundry | Laundry | Irons a shirt in one breath.
The Inventors' Refuge | Lodgings | Rent may be paid in prototypes.
The Exploded Kitchen | Home | Rebuilt six times, each a little further from the wall.
The House on Springs | Home | It dips when somebody comes in.
The Ball Race | Games hall | Bets on ball bearings, small sums only.
The Rust Doctor | Surgery | Listens to a hinge, and tuts.
The Tool Library | Library | Lends hammers. The fines are heavy too.
The Smoke Eaters | Fire house | One engine, ten helmets, a pole and a dog.
The Weighbridge | Weigh house | Weighs carts, and knows who had seconds.
The Lathe House | Workshop | Turns table legs for the city and one for the owner.
The Rope Walk | Rope works | Walks backwards all day, and gets there.
The Clinker Brick Works | Kiln | Bakes the bricks that the silver hides.
The Gauge Readers | Lodgings | Tap everything twice, even the soup.
Old Sump's | Home | Knows each pipe under the street by its cough.
The Quiet Room | Rest house | Wool on the walls. Ten minutes each.
The Mechanical Dog Kennel | Workshop | Six dogs, wound at eight, and one that isn't clockwork.
The Drop Hammer | Forge | Falls once an hour. The cups are hung up first.
The Lamp Black Mill | Mill | Everybody who works here waves with a clean hand.
The Union Hall | Guild hall | Won a tea break in the year of the great wind, and has kept it.
The Nail Counter's | Home | Counts them back in each night.
The Mangle | Curiosity | Built to iron sails. It once ironed a door.
The Valve House | Pump house | Forty wheels, and one must never be turned to the left.
The Grindstone | Workshop | Turned by a bench of gossiping grandfathers.
The Blueprints | Home | The wallpaper is the plan of the house.
The Clockwork School | School | Teaches small fingers for small wheels.`,
    low: `
The Platelayers | Railway lodge | Walks the rails each dawn, tapping.
The Leg Shed | Store | Four spare legs for the Thunderfoot, standing at ease.
The Rail Menders | Workshop | Mends the track between one train and the next.
The Points Man | Home | There are no points on a ring. He is ready, though.
The Drip | Home | Has a bucket for the storm and one for the oil.
The Sand Drier | Store | Dry sand for the train's feet on wet mornings.
The Rattle Tester | Workshop | Hunts one rattle, and has for a year.
The Low Forge | Forge | Works sitting down.
The Shunter's Cottage | Home | Pushes the furniture into place each evening.
The Grease Monkeys | Lodgings | Six climbers, one bath, and a rota.
The Bent Chimney | Home | It leans out from under the rails to breathe.
The Track Walker's | Home | Has been right round the city every day, and never left it.
The Spare Storm | Store | A jar with a very small cloud, in case.
The Riveters' Nap Room | Rest house | They only sleep when it is noisy.
The Sleeper Yard | Timber yard | Cuts sleepers, and has heard the joke.`,
    spire: `
The Shift Whistle | Whistle tower | Two long for work and one short for cake.
The Smoke Clock | Clock tower | Puffs the hours. In a wind it is always noon.
The Crane Drivers | Lodgings | They like to sleep high up.
The Plumb Line | Survey office | Hangs a weight down the tower to see how the city leans.
The Lightning Clerk | City office | Writes down each strike, with a very long pen.
The Shot Tower | Workshop | Drops hot lead to the cellar, and gets round shot.
The Pressure House | Watch tower | If the red flag is up, walk. Don't run.
The Pigeon Mechanic | Workshop | Mends clockwork pigeons, and feeds the others.
The Test Spire | Curiosity | A new top every month, to see which stays on.`,
  },
  // ── behind the castle: homes on homes ────────────────────────────────
  steps: {
    shop: `
The Corner Loaf | Bakery | Bread by the slice, credit by the week.
The Bottom Step | Grocer | Has whatever you forgot.
Needle & Nan | Dressmaker | Lets down hems, and lets you know.
The Copper Kettle | Tea room | Six chairs and a waiting list.
The Milk Hatch | Dairy | Ring once for milk and twice for cream.
The Darned Sock | Mending shop | Has the other one, probably.
Porridge at Pell's | Breakfast bar | One dish, three thicknesses.
The Key Cutter | Locksmith | Cuts keys, and lets in whoever forgot theirs.
The Bargain Basement | Second-hand shop | Everything here has lived on this street before.
The Coal Hole Bookshop | Bookshop | Go down backwards, and duck at Travel.
The Stair Barber | Barber | One chair, on the landing, with a view.
The Penny Bun | Bun shop | The price went up once. People still mention it.
The Soap Dish | Soap shop | Makes it from cloudberry leaves, and leaves the pips in.
The Broom Cupboard | Broom shop | One customer at a time.`,
    shopLow: `
The Rolling Pin | Pastry shop | It rolls by itself when the train comes.
The Shaky Hand | Letter writer | Writes your letters between trains.
Mind the Step | Shoe mender | Most of the trade falls in through the door.
The Nudge | Grocer | The apples move along by themselves.
The Low Shelf | Toy shop | Everything is where a child can reach it.`,
    shopSpire: `
The Tall Order | Tailor | Hangs the long coats in the tower.
The Bean Pole | Vegetable shop | Beans grow up the spire and are picked by ladder.
The Attic Apothecary | Apothecary | Ninety steps. If you can climb them, you aren't very ill.
The Lofty Loaf | Bakery | Proves its dough in the tower, where the warm air goes.`,
    home: `
The House of Nine Cousins | Home | There are eleven of them now.
The Washing Line House | Home | Tells the weather by its shirts.
Granny Thimblewick's | Home | Knits for the whole stair, asked or not.
The Stairs School | School | Counting is taught on the way up.
The Red Geranium | Home | Seventeen pots, and each has a name.
The Knitted House | Home | The door has a cosy.
The Bunk House | Lodgings | Four high. The top one gets the stars.
The Upstairs Downstairs | Home | They swap floors each new moon.
The Wash House | Laundry | Hot water on two mornings, news on all of them.
The Lullaby Flats | Home | Seven babies, one tune.
The Yellow Shutters | Home | Shut at noon for a nap that is taken seriously.
The Checkers Table | Club | A game in the doorway, open to anybody passing.
Widow Arkle's | Home | Pairs up lost gloves, and now and then people.
The Borrowed Sugar | Home | It has gone round the stair since spring.
The Schoolmaster's | Home | Corrects the shop signs on his way back.
The Whittler | Workshop | Spoons in winter, whistles in summer.
The Wednesday House | Home | Open to everybody, once a week.
The Goat Stair | Home | The goat was here first.
The Tenants' Meeting | Meeting room | One item since last year: the drain.
The House of Slippers | Home | Leave your shoes, choose a pair, sit down.
The Patchwork | Home | Built by eleven uncles with eleven kinds of stone.
The Nursery Step | Nursery | Forty small coats on forty low hooks.
The Oboe Upstairs | Home | It is getting better.
The Fish That Wasn't | Home | A silver fish on the door, from a man who has never seen one.
The Half-Landing | Home | Exactly between two floors, and happy there.
The Bread Oven | Shared kitchen | Mark your loaf. Arguments are settled by jam.
The Old Soldiers | Almshouse | They guard the bench.
The Pram Shed | Store | Also two sledges and a wedding hat.
The Letter Reader's | Home | Reads letters aloud for those who can't, and forgets them at once.
The Back Door | Home | The front was bricked up over an argument.
The House of the Blue Cat | Home | It is grey. Nobody has the heart to say so.
The Eighth Stair | Home | It creaks, so nobody is ever surprised.
The Sunday Band | Rehearsal hall | Two spoons, a comb and a very good drum.
The Cradle Mender | Workshop | Each one goes back with a new knock-knock joke cut under it.
The Stair Sweepers | Lodgings | Start at the top. It took a year to learn.
The Two Chimneys | Home | One for her cooking and one for his.
The Ink-Stained House | Home | Three generations of clerks.
The Playroom | Play house | Rainy days only. It is always full by four.
The Ladder House | Home | The stairs were the next owner's idea.
The Quilt Circle | Club | Works on one quilt, and has moved it into the hall.
The House of Good Mornings | Home | Said to each passer-by, from the window, by turns.
The Crooked Shelf | Home | The marble collection is on the floor.
The Moonlight Flit | Lodgings | Nobody has left by day yet.
The Doorstep Doctor | Surgery | Scrapes, coughs and second opinions about soup.`,
    low: `
The Rumble Strip | Home | The cat no longer looks up.
The Lamp That Swings | Home | Nailed down everything but the lamp.
The Paper Walls | Home | Knows the driver's whole repertoire.
The Tin Roof | Home | Rain on it, train over it, and nine good sleepers.
The Early Riser | Home | Gets up with the first train and tells people.
The Railway Orphans | Children's home | Named after stops the train doesn't make.
The Soft Landing | Mattress store | Right under the rails, just in case.
The Dented Pot | Shared kitchen | Whatever falls off the shelf goes in.
The Shoebox | Home | Small, square and full of letters.
The Ticket Inspector's | Home | Asks to see your ticket at the door.
The Bolted Table | Home | Dinner stays where it is put.
The Footfall | Home | Counts the train's steps to fall asleep.
The Squat House | Home | Wide where the others are tall, and warmer for it.`,
    spire: `
The Pigeon Loft | Pigeon house | Sixty birds, and they all come back for supper.
The Stair Bell | Bell tower | Rung for births, weddings and hot bread.
The Penny Lookout | Watch tower | Children go up for a story and pay in shells.
The Astronomer Next Door | Home | Asks you kindly to draw the curtains.
The Rocket Boys | Home | The neighbours have asked for notice.
The House with a Hat | Home | A real hat, on the spire, since the great wind.
The Candle in the Window | Home | Lit every night for somebody who said nine o'clock.
The Echo Stairs | Curiosity | Goodnight said at the bottom arrives at the top.
The Wind Harp | Music house | Strings in the tower, played by weather.
The Star Quilters | Workshop | Sews each night's sky, if it is clear.
The Tall Aunt's | Home | The ceilings were raised for her.
The Weather Knee | Home | His knee is right more often than the clouds.
The Beanstalk | Home | A spiral stair with beds all the way up.
The Needle | Home | One room to a floor, all the way up.
The Watchman's Rest | Watch house | He sleeps by day, with the whole Steps on tiptoe.
The Barley Twist | Home | The mason had been to a wedding.
The Storm Sitters | Club | Goes up when others go in.
The Folded Ladder | Fire house | Longest ladder on the Steps, and the shortest crew.
The Attic Library | Library | Return books by the basket on the rope.
The Seven Sisters | Home | One window each, and six opinions.
The Homecoming | Home | Its lamp can be seen from the Landing, on a clear night.`,
  },
  // ── to the left: gardens and slow things ─────────────────────────────
  green: {
    shop: `
The Potting Shed | Garden shop | Pots in every size, and one with somebody's lunch.
Moss & Fern | Florist | Bouquets that carry on growing.
The Herb Drawer | Herbalist | Mint for nerves, and more mint for cooks.
The Bee Line | Honey shop | One counter for people and one for bees.
The Honest Turnip | Greengrocer | Points out the bruises before you do.
The Watering Can | Garden shop | Cans that sing when they are full.
The Rake's Progress | Tool shop | Rakes, hoes and a stern word about slugs.
Cloudberry Cordial | Drinks shop | Fizzes upwards, then sideways.
The Snail Races | Betting shop | The result is expected on Thursday.
The Green Thumb | Seedling shop | Bring back a dead one and get a lecture and a live one.
The Willow Basket | Basket maker | Weaves them round whatever you need carried.
The Hedge Barber | Topiary | Short back and sides, or a swan.
The Salad Bowl | Café | You pick it and they wash it.
The Wormery | Compost shop | Best soil in the sky. Don't ask.
The Bird Table | Bird seed shop | Served from a hatch, to a queue of sparrows.
The Mushroom Cap | Mushroom seller | Knows which ones, thankfully.
The Pressed Flower | Card shop | Each card smells of the month it was picked.
The Apple Loft | Cider shop | Old apples, young cider.
The Dandelion Clock | Tea garden | Closes when the last seed blows off.
The Scarecrow Tailor | Tailor | Dresses scarecrows well enough to be bowed to.`,
    shopLow: `
The Fallen Pear | Fruit shop | Shaken down fresh with every train.
The Low Bough | Tea room | A branch comes in at one window and out at the other.
The Earthworm | Bait shop | No fish for miles. They are sold as pets.
The Trowel | Garden shop | Holds the record for the smallest shovel.
Clover Under | Lawn seller | Turf by the roll, for flat roofs.
The Nettle Cup | Soup stall | It only stings the first time.`,
    shopSpire: `
The Hanging Garden | Plant shop | Trails down its spire to the street, and is sold by the yard.
The Honey Tower | Honey shop | The hive has more floors than the shop.`,
    home: `
The Gardeners' Lodge | Lodgings | Boots outside, all forty of them.
The Turf Roof | Home | Mown twice a year by a borrowed goat.
The Orchard Keeper's | Home | Knows every tree's birthday.
The Butterfly House | Conservatory | Go in slowly, and check your hat on the way out.
The Compost Poets | Club | Lets each verse rot for a month first.
The Rootcellar | Store | Skyroot for the winter, and one bench for shade.
The Tortoise Stables | Stables | Six tortoises. Deliveries take a while.
The Frog Pond | Home | The owner sings bass.
The Green Door | Home | It has rooted.
The Hedge Maze Office | City office | Goes in on Mondays to fetch people out.
The Beekeepers' Hall | Guild hall | Meetings are short, and there is a hum.
The Moss Gatherers | Workshop | Pads the city's bells in winter.
The Rose Hospital | Greenhouse | Splints, sprays and kind words.
The Rain Barrel | Home | Has twelve, and names them after aunts.
The Nesting Box | Nursery | A round door, at child height.
The Ferns | Home | There is furniture in there somewhere.
The Slow Clock | Clock house | A sundial, with a man who apologises on dull days.
The Drying Loft | Store | Lavender, sage and one hammock.
The Tree Surgeon | Surgery | House calls, with a saw and a soft voice.
The Mushroom Circle | Home | A round house in a ring of them.
The Quiet Bench Society | Club | Has a waiting list, and doesn't mention it.
The Seed Sorters | Workshop | Sorts by shape, by size, and by hope.
The Hen House | Home | Hens downstairs, and a view for the people.
The Weeping Willow | Home | Cheerful inside.
The Lawn Bowlers | Club | The lawn slopes. They have learned to use it.
The Vine House | Home | Held up by it, by now.
The Botanical Painters | Studio | Races the petals.
The Shade House | Rest house | For anybody who has had enough sun.
The Garden Gate | Home | Only a gate, for years. Then they built the rest.
The Squirrel Bank | Curiosity | They bury and forget, and she keeps the map.
The Herbarium | Library | Every leaf in the city, pressed and shelved.`,
    low: `
The Bramble | Home | The train gets a little berry on its feet.
The Hedgehog Hotel | Shelter | Leaves, saucers and small brass numbers.
The Mole's Parlour | Home | Mostly below ground, and very well read.
The Ivy Line | Home | Ivy grows up to the rails, and is trimmed by them.
The Cucumber Frame | Greenhouse | Low, hot, and proud of its marrows.`,
    spire: `
The Rook Tower | Shelter | They hold a parliament at dusk, and it is lively.
The Pollen Watch | Watch tower | Rings a small bell for sneezers.
The Acorn | Home | A tower with a wooden cap, and very round rooms.
The Falling Leaf Office | City office | Counts them in autumn, with help from the wind.
The Owl Post | Post office | Night letters only. Wear gloves.
The Sundial Tower | Clock tower | Its shadow tells the hour to eleven gardens.
The Greenhouse Spire | Greenhouse | One vine, and it has reached every floor.`,
  },
  // ── left of the front: water, steam and rest ─────────────────────────
  bath: {
    shop: `
The Rubber Duck | Bath toys | One duck is solid silver, and sinks.
Towels by Tamarind | Towel shop | Warmed on the steam pipes, folded into swans.
The Salt Cellar | Bath salts | Pink for sleep, green for courage, grey for cousins.
The Loofah Garden | Sponge shop | Grows them on the roof.
The Damp Book | Bookshop | Waxed pages, for reading in the bath.
The Slippery Soap | Soap shop | Carved as fish, and just as hard to hold.
The Warm Bun | Bakery | Bakes on the hot pipes. Come out of the bath, go in here.
The Mineral Bar | Water bar | Nine waters. One of them tastes of thunder.
The Dressing Gown | Robe maker | In Bathside it counts as formal wear.
The Comb and Curl | Hairdresser | Steam curls, held for a week.
The Pumice Stone | Foot care | Treats walkers, dancers and one tall postman.
The Pearl Diver | Jeweller | Dives in the big pool on cleaning day, and does well.
The Steamed Bun | Dumpling shop | You find it by walking into the cloud.
The Blue Tile | Tile maker | No two alike, and each has a mistake to let the luck in.
The Oil and Petal | Bath oils | Smells three streets wide.
The Copper Tub | Bathtub seller | Try before you buy. Behind the curtain, please.
The Bathing Cap | Swimwear | Stripes run up for the brave and down for the shy.
The Sea Shell | Curiosity shop | Hold one to your ear and hear the baths.
The Barley Water | Drinks shop | For after. Always for after.
The Tap Room | Tavern | All plumbing, and very good beer.`,
    shopLow: `
The Dry Corner | Umbrella shop | The rails drip here, and business is good.
The Quick Dip | Foot bath | Ten minutes, or until the next train.`,
    shopSpire: `
The Bubble Tower | Bath foam maker | On windy days the whole street is in it.
The Mermaid's Comb | Comb shop | A silver tail winds up the spire.
The Hot Towel | Barber | Lowers them from the drying tower, on a string.
The Cloud Collector | Perfume shop | Opens the top window and closes it on one.
The Fountain Pen | Stationer | Its ink is good, and its spire is a fountain.
The Coral Room | Jeweller | Grew the chandelier.
The Lighthouse Café | Café | A lamp for ships that would have to be very lost.`,
    home: `
The Attendants' House | Lodgings | Everyone here has beautifully clean hands.
The Plunge | Cold bath | One step, one shout, one cup of tea.
The Mud Rooms | Mud bath | Garden mud, warmed, with a view.
The Foam Party | Bath house | On the last night of the month. Bring goggles.
The Whispering Pool | Bath house | What is said over the water stays there.
The Hammock House | Rest house | Twenty hammocks and a rule about snoring.
The Boiler Keepers | Workshop | Feeds the small boilers and sings to the large one.
The Swimmers' Club | Club | Lengths before breakfast, breakfast before anything else.
The Tepidarium | Bath house | Neither hot nor cold, and won't be drawn on it.
The Towel Folders | Workshop | Two thousand a day, and a swan for birthdays.
The Leaky House | Home | Has made its peace with it. There are fish.
The Masseur's Thumbs | Massage | Finds the knot you have been ignoring.
The Diving School | School | Starts with a puddle.
The Salt Room | Rest house | Breathe in and count the crystals.
The Floating House | Home | It has a pool for a cellar, and lifts a little when it rains.
The Reed Beds | Water works | Cleans the bath water with patience and roots.
The Water Clock | Clock house | Runs slow in the cold and fast at parties.
The Otter's House | Home | He isn't an otter. He gets that a lot.
The Rain Choir | Rehearsal hall | Sings only when it rains, under the drip.
The Pipe Fitters | Workshop | Can tell your floor by the knock.
The Wading Pool | Play house | Ankle deep, and full of admirals.
The Hot Stones | Massage | Warmed on the Organ's pipes, with permission.
The Pool Painters | Studio | Paints the floors of pools, holding their breath.
The Steam Reader | Fortune teller | Reads the mirror when you step out.
The House of Wet Footprints | Home | Always leading in.
The Lily Keeper's | Home | The lilies have the good room.
The Laundry of Last Resort | Laundry | Gets it out. Whatever it was.
The Slow Drip | Curiosity | One drop an hour since the city was built. There is a bench.
The Bath House Cats | Shelter | They hate water and adore pipes.
The Snorers' Wing | Rest house | Thick walls and mutual understanding.
The Ice Room | Cold bath | For those who find the Plunge too friendly.
The Tilers' Guild | Guild hall | The floor is the membership list.
The Sponge Divers | Lodgings | They practise in the fountain.
The Physician's | Surgery | Prescribes a hot bath, and is mostly right.
The Moon Pool | Bath house | Open to the sky, and best at the full.
The Echoing Hall | Bath house | Everybody sings better in here.
The Rinse | Bath house | In, under, out. For busy people.
The Slipper Store | Store | Four hundred pairs, and never two of your size.
The Bubble Blowers | Home | Children of the soap maker. It can't be helped.
The House with a Moat | Home | It is one stride wide.
The Tea Bath | Bath house | Leave the milk outside.
The Gossip Steps | Curiosity | Warm stone, no roof, all the news.
The Plumber's Rest | Home | Nothing here drips, and it unnerves the guests.
The Reflecting Pool | Garden | Shows the castle upside down. Many prefer it.
The Soakers' League | Club | The record is nine hours. He is fine.
The Damp Archive | Archive | They are looking for another building.
The Fish Ladder | Curiosity | Built by a hopeful man, for fish.
The Dripping Dog | Dog bath | Stand well back.
The Warm Wall | Shelter | A pipe runs behind it, and nobody need be cold.`,
    low: `
The Splash | Home | The train knocks a little water out of every glass.
The Drip Tray | Home | Catches what the rails let fall and waters the beans.
The Sunken Bath | Bath house | Down six steps, and quiet as a well.
The Ripple House | Curiosity | A bowl on each sill. You can see the train coming.
The Low Tide | Bath house | The water draws back when the Thunderfoot passes.
The Puddle Inspector | City office | Measures them, and fills in the best with ducks.
The Ankle Bath | Bath house | For visitors who only have a minute.
The Condensers | Workshop | Turns the train's steam back into rain.
The Wet Cellar | Store | Keeps bath oil, and keeps losing the labels.
The Knee-Deep | Home | A very old plumbing mistake, now with lilies.
The Shallow End | Bath house | Where everybody learned.`,
    spire: `
The Water Tower | Water works | Fills by night so that Bathside can sing by day.
The Steam Whistle | Whistle tower | Tells the street when the water is hot.
The Heron House | Home | One tall man, one tall bird, one shared window.
The High Dive | Diving tower | The pool looks like a snippbit from up there.
The Drying Tower | Laundry | Sheets on every floor. From far off it seems to wave.
The Vapour Bell | Bell tower | Rings by itself when the steam is high.
The Cloud Bath | Bath house | On low days it comes in by itself.
The Tower of Taps | Curiosity | One hundred taps, and one is lemonade.
The Bathing Machine | Curiosity | Goes up the tower dry and comes down clean.
The Lifeguard's Tower | Watch tower | Four pools, one whistle, a very good hat.
The Pump Master | Pump house | Lifts the river water to the high baths.
The Swan Loft | Shelter | They come and go by the top window, and leave notes.
The Hot Air Room | Rest house | Fills the balloons too, on request.
The Turret Tub | Bath house | One bath, one bather, the whole city below.`,
  },
};

/** The ten tall towers with a flag, from the front round to the right. */
export const TOWERS = `
The Parade Bell | Bell tower | Strikes the hours for the shops, and once more when a day went well.
The Vintners' Tower | Wine store | Keeps the city's wine, the oldest nearest the sky.
The Nightlight | Beacon | Its lamp steers the balloons home to Lantern Rise.
The Harbour Light | Beacon | Winks at the lift, so nobody steps out into the wrong cloud.
The Ironmaster's Tower | Guild tower | The Works' rules are cut into its stair, one a step.
The Tower of Sundays | Prayer tower | Belongs to no one creed, so everybody sweeps it.
The Green Lady | Garden tower | A vine may climb it, one floor a year.
The Steam Minaret | Steam tower | Lets off what the baths don't need, very politely.
The Swallow Tower | Bird tower | The first swallow of the year is written on its wall.
The Needle of Whims | Folly tower | Built to see whether it could be. It could.`;

/** The great houses inside the wall. Argent Court is a place of its own. */
export const NOBLES = `
House Merrowmere | Noble house | Keepers of the river's deed. They have never once been swimming.
House Tarrandine | Noble house | Gave the city its bells, and asks not to be woken by them.
House Ostrevant | Noble house | Fences at breakfast. The toast is at risk.
House Calloway | Noble house | Lent the castle its gold, and is too well bred to mention it.
House Quillon | Noble house | Judges the city's quarrels in the blue room, two a morning.
House Peverell-Moth | Noble house | Its lamps burn all night, for the sake of the crest.
House Lorimant | Noble house | Breeds grey horses for a city with nowhere to gallop.
House Vantreaux | Noble house | A ball every month, and a new scandal by the soup.
House Hesperine | Noble house | Keeps the star charts the first builders steered by.
House Dunmarrow | Noble house | Older than the wall, as it will tell you.
House Ellisande | Noble house | Its roses open towards the castle, by long training.
House Farrowgate | Noble house | Holds the keys to all four gates, on one enormous ring.
House Ombrelle | Noble house | Has the right to stay dry in the city's processions.
House Sarkany | Noble house | A dragon over the door, and a very small dog behind it.
House Winterbourne | Noble house | Opens its ballroom to the Steps when the frost is hard.
House Belcanto | Noble house | Speaks at table only in song. Guests manage.
House Thornwick | Noble house | Its hedge is clipped into the family's enemies.
House Aurelian | Noble house | Gilded the first spire, and pays for the polish yet.
House Glimmerhay | Noble house | Grows moonbeans under glass, and calls it science.
House Rookhaven | Noble house | Ravens carry its letters, and read them.
House Delacourt-Snow | Noble house | One heir, eleven aunts, and one bathroom.
House Marchetti-Bell | Noble house | Funds the opera so as to be thanked by it.
House Ironwood | Noble house | Made its name in the Works, and still oils the gate itself.
House Celandine | Noble house | Gives a free school to anybody who asks a good question.
House Umberleigh | Noble house | Portraits of every ancestor, some of them invented.
House Stormont | Noble house | Its founder caught the storm that drives the train, or says so.
House Peregrine | Noble house | Flies hawks from the roof at the turn of the season.
House Larkmere | Noble house | Up at dawn, all of them, singing. The neighbours are saints.
House Vesperhold | Noble house | Sleeps till dusk, and gives the best late suppers.
House Astrolane | Noble house | Paid for the Orrery's smallest planet, and visits it.
House Greywether | Noble house | Forecasts nothing, and is never wrong.
House Tallisker-Finn | Noble house | Won its house at cards, and hasn't played since.
House Mirabeau | Noble house | A hall of mirrors, all covered on Fridays.
House Solenne | Noble house | Candles in every window for each citizen born.`;

/** The four gates, from the front round to the right. */
export const GATES = `
Parade Gate | City gate | The grand way in. The guards know everyone, and salute the dogs.
Anvil Gate | City gate | The Works' own gate. It is the only one that never squeaks.
Pillow Gate | City gate | Opens onto the Steps. It shuts softly at night.
Alder Gate | City gate | Two trees grew through its hinges, so it always stands open.`;

/** The towers along the inner wall, from the front round to the right. */
export const WALL_TOWERS = `
The First Watch | Wall tower | Guards the wall from supper to midnight.
The Tower of Spare Keys | Wall tower | One for each door in the noble houses, unlabelled.
The Archivist's Tower | Archive | Every law the city passed, and the one it took back.
The Falconry | Wall tower | Hoods, perches, and a glove for guests.
The Pepperpot | Wall tower | Named by children, and now on the maps.
The Mapmaker's Tower | Survey office | Draws the wall each year, to see if it moved.
The Middle Watch | Wall tower | Guards the wall from midnight to dawn, on strong tea.
The Tower of Old Shields | Armoury | Nobody has ever attacked. They are beautifully polished.
The Banner Room | Wall tower | Forty flags, and a rota for the wind.
The Prisoner's Tower | Wall tower | Empty since a man was locked in by mistake, and liked it.
The Drummers | Wall tower | Beats the hour of closing for the gates.
The Dawn Watch | Wall tower | Guards the wall until breakfast, and starts breakfast.
The Oath Tower | Wall tower | Guards swear in here, with a hand on the warm stone.
The Kitchen Tower | Wall tower | Feeds the guard. It has never been left undefended.
The Letter Box | Post office | A slot in the wall for notes to the castle.
The Lovers' Lookout | Wall tower | The guards cough before they come up.`;

/** The turrets along the edge of the rock, from the front round to the right. */
export const RIM_TOWERS = `
The Brink | Rim watch | The first turret on the edge. Its keeper has never once looked down.
Cloudgauge | Rim watch | Measures how deep the clouds lie, with a very long string.
The Hat Catcher | Rim watch | Nets on poles. Forty hats on a good day.
The Balloon Post | Rim watch | Where balloons tie up and hand over the mail.
The Whale Bell | Rim watch | Rung when the Sky Whale swims by, so children can run and wave.
The Gull's Table | Rim watch | They come up from the coast for the crusts.
The Rope Tower | Rim watch | A coil for anybody who leans too far.
The Edge Office | City office | Checks the edge is where it was yesterday.
The Lonely Lamp | Rim watch | Its keeper asks for visitors, and has cake.
The Wind's Ear | Rim watch | Listens for weather before it has a shape.
The Parting | Rim watch | People wave from here until the lift is out of sight.
The Falling Star | Rim watch | One landed on the roof. It is used as a doorstop.
The Thunder Shelf | Rim watch | Stores loud weather until the train needs some.
The Cold Shoulder | Rim watch | Stands on the windy side and takes it personally.
The Long View | Rim watch | A bench, a blanket and half the world.
The Moulting Tower | Rim watch | Where the migrating birds change coats.
The Quiet Edge | Rim watch | Speak low. The clouds are asleep under it.
The Kite Rest | Rim watch | For kites that came without a child.
The Sunset Bench | Rim watch | Fills up at six. Bring your own cushion.
The Turnback | Rim watch | The end of the evening walk, by long agreement.`;

/** Round the inside of the castle's own wall. */
export const CASTLE_HOUSES = `
The Castle Cobbler | Castle workshop | Makes slippers that can't be heard on marble.
The Castle Baker | Castle bakery | One loaf for each tower, and the keep's goes up cold.
The Steward's Lodging | Castle home | Counts the spoons, sleeps, counts the spoons.
The Lamp Boys | Castle lodgings | Nine boys, eight hundred lamps.
The Page House | Castle lodgings | They run all day and slide all evening.
The Cloud Sweepers | Castle workshop | Brushes the cloud off the stairs each dawn.
The Falconer | Castle home | Shares it with nine falcons, and pays the rent himself.
The Laundress | Castle laundry | Hangs the banners out to dry between processions.
The Clock Physician | Castle workshop | The castle's clocks run fast from nerves.
The Chandler's Lodge | Castle workshop | Candles as tall as the pages.
The Fool's Lodging | Castle home | The only one here who may tell the truth after dinner.
The Physic Garden | Castle garden | Something for every ache, and a wall round one bed.`;

/** The castle's towers, in the order the plan has them. */
export const CASTLE_NAMES = `
The Castellan's Stair | Castle tower | Two hundred steps, and a chair on every fiftieth.
The Tower of Charters | Castle tower | Holds the paper that says the city may float.
The Hind Tower | Castle tower | Tallest but for the keep. It looks away over the Steps.
The Chapel Tower | Castle tower | One bell, one candle, no sermon.
The Treasury | Castle tower | Mostly receipts.
The Tower of Guests | Castle tower | Nine bedrooms, each colder and grander than the last.
The Music Tower | Castle tower | Practice is allowed until the cloud goes pink.
The Kitchen Chimney Tower | Castle tower | The warmest walls on the rock. The cats know.
The Page's Tower | Castle tower | Where they hide.
The Little Sentry | Castle tower | The shortest watch and the best gossip.
The Other Sentry | Castle tower | Has waved to the Little Sentry every day for years.
The Whispering Tower | Castle tower | Advice was given here once. Some of it is still in the walls.
The Tower of Lost Kings | Castle tower | There were no kings. It was a card game.
The Cloud Stair | Castle tower | Its top steps are damp, and nobody has counted them twice alike.
The Rain Tower | Castle tower | Gutters like silver dragons, all pointed at the lawn.`;

/** On the small rocks that float beside the city, on chains. */
export const ISLES = `
The Cloudmill | Mill | Grinds moonbeans with a wind nobody else was using.
The Sister Mill | Mill | Turns the other way, over an old disagreement.
The Outer Light | Lighthouse | The first light of the city that a traveller sees.
The Keeper's Cottage | Home | One chair, one lamp book, and a rowing boat for the look of it.
The Relief Keeper's | Home | Has been about to take over for sixteen years.
The Oil Store | Store | A cottage full of lamp oil. The kettle is next door.
The Far Observatory | Observatory | Out on its own rock, away from the city's lamps.`;

/** The streets that go round, from the wall outward. */
export const STREETS = [
  "Wallfoot Walk",
  "Bellrope Street",
  "Candlewick Street",
  "Silverthread Street",
  "Halfway Street",
  "Thunder Street",
  "Weathervane Street",
  "Lastlamp Street",
] as const;
