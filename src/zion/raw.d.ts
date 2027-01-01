/** Files read as text by the bundler (`import text from "./x.json?raw"`), as bake.ts reads its baked JSON. */
declare module "*?raw" {
  const text: string;
  export default text;
}
/** A worker's script, built as the bundler builds workers, by its address (`import url from "./w.ts?worker&url"`). */
declare module "*?worker&url" {
  const url: string;
  export default url;
}
