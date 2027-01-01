/** Names nobody else has: the same home always gets the same one. */
import { dice } from "./base";
import type { District, Kindred } from "./plan";

const FIRST: Record<Kindred, string[]> = {
  bole: ["Slowring", "Heartwood", "Nine Ring", "Oldsap", "Deepgrain", "Broadlap", "Kindknot", "Warmbark", "Patient", "Stillroot", "Hollow", "Longshade", "Mossback's", "Low Burr", "Tallgrain", "Quiet Ring", "Sapling", "Bent Knee", "Thrush", "Greyburl", "Second Leaf", "Honeyseam", "Leanwell", "Fernlap", "Underbark", "Wintergreen", "Acorn", "Gentle Lean", "Knotted", "Evergood"],
  cap: ["Butterbrim", "Loud Ladle", "Saffron", "Tumblebun", "Morel", "Sporeworthy", "Bellgill", "Plumcap", "Ruddy", "Dripping", "Second Helping", "Gillsong", "Pepperspot", "Round", "Good Broth", "Puffball", "Merry Rib", "Crumb", "Ambercap", "Overboil", "Damp Hat", "Velvet", "Coralbrim", "Ninepudding", "Toadlap", "Big Spoon", "Steamy", "Chanter", "Fatwick", "Sweetrot"],
  reed: ["Dry Joke", "Silt", "Slack Water", "Heron", "Lilyheel", "Mudwise", "Eel", "Underlap", "Drift", "Webfoot", "Cold Toe", "Damselfly", "Low Tide", "Still Float", "Rushlight", "Otter", "Newt", "Paddle", "Blackwater", "Bulrush", "Lantern Carp", "Moorhen", "Two Oar", "Sinker", "Glassfloor", "Lean Fish", "Ripple", "Wet Sleeve", "Long Pole", "Pike"],
  skein: ["Highloop", "Thimble", "Swift", "Gossamer", "Loose End", "Featherknot", "Nine Thread", "Swaying", "Windlace", "Cloudstitch", "Quickspool", "Skyhook", "Tassel", "Moth", "Slipknot", "Dangle", "Bobbin", "Loft", "Silkhour", "Updraft", "Wren", "Dropstitch", "Ravel", "Kite", "Nimble", "Frayed", "Far Needle", "Whisper", "Tangle", "Wing"],
};
const LAST: Record<Kindred, string[]> = {
  bole: ["Hollow", "Hearth", "Gallery", "Rooms", "Trunk", "Lodge", "Burl", "Ringhouse", "Landing", "Knothole", "Stair", "Shelter"],
  cap: ["Cap", "Kitchen", "Parasol", "Brim", "Gillhall", "Toadstool", "Roundhouse", "Cellar", "Table", "Steam", "Pantry", "Umbrella"],
  reed: ["Pod", "Raft", "Mooring", "Float", "Hull", "Lily", "Boathouse", "Husk", "Eddy", "Jetty", "Seedpod", "Landing"],
  skein: ["Nest", "Tent", "Sling", "Loft", "Cradle", "Web", "Perch", "Hammock", "Spool", "Swing", "Cocoon", "Line"],
};
const LINES: Record<Kindred, string[]> = {
  bole: ["Five generations have each added a landing and disagreed about the last.", "The oldest room was asked for by a grandmother nobody here has met.", "One room closed itself in the wet years. They set a cup before its door.", "Growers live here. The left-hand wall is still being persuaded.", "A carver of fallen wood keeps the core open for long pieces.", "The stair is a step longer than last spring.", "They teach children to read bark, one ring at a time.", "The family keeps three hours of silence and one of drums.", "Its porch is where the neighbors settle who had the shade first.", "A keeper of the maze sleeps here by day and will not say which way is out."],
  cap: ["The pot has not been empty since the roof was knee-high.", "Healers. The bitter smell is the cure, the sweet one is lunch.", "They brew under the gills and test it on the terrace, loudly.", "Everyone is asked to stay, and most do.", "The roof is good for sunning beans and grandparents.", "A bath keeper lives here and is never quite dry.", "Two brothers cook here. Only one of them admits to the soup.", "Its cellar is all spores and secrets.", "They measure flour by the hug.", "The hall was grown for forty and holds sixty when it rains."],
  reed: ["The floor is clear, so that breakfast can be chosen from it.", "Divers. The lid stays open on nights when the frogs sing.", "They ferry anyone, and remark on how they sit.", "A tender of the Thirst lives here and can hear it drink.", "It has been moored to the same root through four floods and a wedding.", "The nets hang indoors, because the otters read.", "Someone here nearly landed Uncle. It is best not to ask.", "It turns with the current. So does the bed.", "Quiet people. The joke arrives on the next day.", "They mend other people's boats and leave their own for later."],
  skein: ["It sways with the hour, and those within sway against it.", "Weavers. The loom faces the wind and uses it.", "A messenger sleeps here, boots on.", "Two darts roost on the line and choose who may leave.", "Every wall was a sail once.", "They have never owned anything heavier than a kettle.", "The children learn to fall before they learn to walk.", "The floor is new silk. The knots are older than the Hush.", "Somebody here speaks to moths and is answered.", "It is let down on ropes when an aunt comes to visit."],
};
const used = new Set<string>();
const WHERE: Record<District, string> = {
  firstwater: "by the Springs", song: "under Song", elsewhere: "of the Arrivals", tumble: "below Tumble", barter: "off Barter",
  supper: "under Supper", hands: "of the Workshops", underglow: "on the Dark Water", crown: "in the Crown",
};
export const nameFor = (n: number, kindred: Kindred, district: District) => {
  const [a, b] = [FIRST[kindred], LAST[kindred]];
  const all = a.length * b.length;
  let k = Math.floor(dice(n * 1.37 + 2) * all);
  let name = "";
  // When every pair is given, the district tells two of the same name apart, then a second house of it.
  for (let tries = 0; ; tries++) {
    const base = `${a[k % a.length]} ${b[Math.floor(k / a.length) % b.length]}`;
    name = tries < all ? base : tries < all * 2 ? `${base} ${WHERE[district]}` : `Second ${base} ${WHERE[district]}`;
    k++;
    if (!used.has(name) || tries > all * 3) break;
  }
  used.add(name);
  return { name, line: LINES[kindred][Math.floor(dice(n * 2.11 + 4) * LINES[kindred].length)] };
};
