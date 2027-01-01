/** The rides one can take over Zionnel, as every page names them. */
export type RideName = "phoenix" | "clinger" | "swings" | "skiff" | "drop" | "socketing" | "egg";

export const RIDES: { id: RideName; name: string; what: string }[] = [
  { id: "phoenix", name: "Great phoenix", what: "Four padded seats on a white-gold back, over the whole canyon." },
  { id: "clinger", name: "Clinger up a wall", what: "A swivelling seat on a sticky-footed beast, straight up the rock." },
  { id: "swings", name: "The Long Swings", what: "Pendulum baskets that meet in mid-air. Step off, step on." },
  { id: "skiff", name: "Fog-skiff at night", what: "A warm-breath boat behind a wyrm, with a lantern and a bell." },
  { id: "drop", name: "Drop-and-catch", what: "Yellow flag up, step off a ledge, a cliff dragon collects you." },
  { id: "socketing", name: "A lap of Socketing", what: "In one eye of the Skull and out the other, after a burning ball." },
  { id: "egg", name: "Follow one egg", what: "From the nest to the Long Table, and its shell back to the nest." },
];
