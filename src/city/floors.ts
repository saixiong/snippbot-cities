/** The floors of an open building as a drawing tells them for the list of floors, from its rooms and who belongs in them. */
export interface KnownFloor {
  name: string;
  /** what it is for */
  use: string;
  /** the ids of those who belong there */
  people: string[];
  /** how many of them are there now */
  here: number;
}
export const floorsOf = (
  storeys: readonly { name: string; use: string }[],
  folk: readonly { id: string; floor: number; here: boolean }[],
): KnownFloor[] =>
  storeys.map(({ name, use }, i) => {
    const on = folk.filter((x) => x.floor === i);
    const here = on.filter((x) => x.here).length;
    return { name, use, people: on.map((x) => x.id), here };
  });
