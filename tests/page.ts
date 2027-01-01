/** Counts listeners that are still on, by watching every add and remove. */
export function countListeners(...targets: EventTarget[]) {
  // jsdom adds its own two listeners for :hover at the first query.
  document.querySelector(".none:hover");
  let n = 0;
  for (const t of targets) {
    const [add, remove] = [
      t.addEventListener.bind(t),
      t.removeEventListener.bind(t),
    ];
    t.addEventListener = ((...a: Parameters<typeof add>) => (
      n++,
      add(...a)
    )) as never;
    t.removeEventListener = ((...a: Parameters<typeof remove>) => (
      n--,
      remove(...a)
    )) as never;
  }
  return () => n;
}
