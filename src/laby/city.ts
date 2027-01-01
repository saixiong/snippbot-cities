/** The whole city: the outside (world.ts) with what the lanes draw into it. Build a World from here, not from world.ts. */
import { life } from "./life";
import { rooms } from "./rooms";
import { cutSkin } from "./rooms/cut";
import { LANES } from "./world";

if (!LANES.some((l) => l.name === "life")) LANES.push({ name: "life", make: life }, { name: "rooms", make: rooms, skins: (m) => void cutSkin(m) });
export { FIRST_VIEW, LANES, World } from "./world";
