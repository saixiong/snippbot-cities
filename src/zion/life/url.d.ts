/** Vite's `?url` imports: where the file is served (the big errands bake is fetched, not bundled). */
declare module "*?url" {
  const url: string;
  export default url;
}
