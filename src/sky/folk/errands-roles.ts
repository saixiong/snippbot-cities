/**
 * Which part each kind of building plays in the city's trade, as the rules have it (`skerry_trades.json`,
 * "roles"). Written from that file; `tests/sky-life-roles.test.ts` holds the two the same.
 */
export const ROLES: Readonly<Record<string, readonly string[]>> = {
  meal: ["Bakery", "Café", "Inn", "Pie shop", "Pastry shop", "Tavern", "Kitchen", "Shared kitchen", "Grocer", "Sweet shop", "Honey shop", "Tea room", "Drinks shop", "Jam shop", "Coffee roaster", "Pickle shop", "Fruit seller", "Biscuit shop", "Seed cakes", "Coffee bar", "Fruit stall", "Confectioner", "Soup house", "Dumpling house", "Noodle house", "Spice shop", "Wine room", "Toast shop", "Smokehouse", "Rice house", "Hot food", "Pancake house", "Shell supper", "Cider house", "Pudding shop", "Bread shop", "Butcher of roots", "Canteen", "Night café", "Supper club", "Wine tower", "Roof café", "Restaurant", "Banquet hall", "Tea stall", "Workers' tavern", "Workers' café", "Dairy", "Breakfast bar", "Bun shop", "Vegetable shop", "Greengrocer", "Mushroom seller", "Cider shop", "Tea garden", "Fruit shop", "Soup stall", "Water bar", "Dumpling shop", "Castle bakery"],
  ware: ["Glove shop", "Umbrella maker", "Button shop", "Clock shop", "Letter exchange", "Pocket maker", "Map shop", "Wool shop", "Mirror maker", "Ladder maker", "Hat maker", "Kitchenware", "Watch mender", "Paper folder", "Brush maker", "Shoemaker", "Music box maker", "Glass marbles", "Candle maker", "Spoon carver", "Stationer", "Door fittings", "Toy shop", "Piano seller", "Ribbon shop", "Knife grinder", "Fan maker", "Riddle shop", "Bookshop", "Metronome maker", "Bubble shop", "Spectacle maker", "Cushion shop", "Badge maker", "Air seller", "Postcards", "Potter", "Furniture maker", "Kite maker", "Drum maker", "Ink maker", "Rocking horses", "Frame maker", "Glass globes", "Ear candle seller", "Quill shop", "Rope and knots", "Remnant shop", "Pipe shop", "Shop for short people", "Souvenir stand", "Clock hospital", "Lamp seller", "China shop", "Stocking shop", "Perfume shop", "Print shop", "Hardware", "Tool shop", "Grand tailor", "Bell founder", "Telescope maker", "Paint shop", "Sock shop", "Sheet music", "Lamp shop", "Cloth dyer", "Clockwork maker", "Charm shop", "Parasol maker", "Pen shop", "Flag maker", "Cloak maker", "Costume store", "Lantern maker", "Oil shop", "Oil seller", "Soap shop", "Tailor", "Jeweller", "Clock house", "Spring maker", "Glass blower", "Gear dealer", "Rope shop", "Instrument maker", "Magnet shop", "Workwear", "Lamp works", "Limb maker", "Chain maker", "Sand seller", "Railway stores", "Scrap yard shop", "Spark shop", "Whistle maker", "Dressmaker", "Second-hand shop", "Broom shop", "Letter writer", "Mattress store", "Florist", "Herbalist", "Apothecary", "Garden shop", "Seedling shop", "Basket maker", "Bird seed shop", "Card shop", "Bait shop", "Lawn seller", "Plant shop", "Bath toys", "Towel shop", "Bath salts", "Sponge shop", "Robe maker", "Tile maker", "Bath oils", "Bathtub seller", "Swimwear", "Curiosity shop", "Umbrella shop", "Bath foam maker", "Comb shop", "Compost shop", "Auction rooms"],
  care: ["Bath house", "Laundry", "Surgery", "Barber", "Cold bath", "Massage", "Hospital", "Midwife", "Hairdresser", "Foot care", "Foot bath", "Mud bath", "Dog bath", "Steam tower", "Diving tower", "Castle laundry"],
  fun: ["Club", "Curiosity", "Museum", "Studio", "Fortune teller", "Rehearsal hall", "Peep show", "Picture show", "Puppet theatre", "Music house", "Play house", "Viewing room", "Storytellers' house", "Singing school", "Band house", "Theatre club", "Theatre", "Games hall", "Meeting room", "Betting shop", "Topiary", "Conservatory", "Garden", "Folly tower", "Stables", "Observatory", "Prayer tower", "Garden tower"],
  grow: ["Nursery", "Greenhouse", "Garden house"],
  make: ["Workshop", "Forge", "Foundry", "Kiln", "Rope works", "Timber yard", "Leg workshop", "Castle workshop"],
  mill: ["Mill"],
  fix: ["Mending shop", "Tin mender", "Tinsmith", "Wheelwright", "Bellows maker", "Repair shop", "Coppersmith", "Locksmith", "Shoe mender", "Drawing office"],
  store: ["Store", "Warehouse", "Ice house", "Wine store", "Armoury"],
  catch: ["Rim watch", "Lost property"],
  pump: ["Pump house", "Water works"],
  guard: ["Wall tower", "Watch tower", "City gate", "Watch house", "Fire house", "Beacon", "Lighthouse"],
  call: ["Bell tower", "Whistle tower", "Clock tower", "Post office", "Parcel office", "Pigeon house", "Town crier", "Billboard house", "Bird tower"],
  learn: ["School", "Library", "Reading room", "Archive", "Guild hall", "Guild tower"],
  office: ["City office", "Survey office", "Weigh house", "Notary", "Bank"],
  aid: ["Shelter", "Rest house", "Almshouse", "Children's home"],
  bed: ["Lodgings", "Boarding house", "Railway lodge", "Castle lodgings"],
  home: ["Home", "Castle home"],
  noble: ["Noble house", "Castle tower"],
};
/** The role of a kind of building, or "" for one the rules don't know. */
export const ROLE_OF: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(ROLES).flatMap(([role, kinds]) => kinds.map((k) => [k, role])),
);
