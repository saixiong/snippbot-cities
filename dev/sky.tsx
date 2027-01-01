/** High Skerry's old page. It comes from its own small server (server/skerry_page.py). &tab=people opens a tab. */
import { createRoot } from "react-dom/client";
import { SkyView, type SkyTab } from "../src/react/SkyView";
import { skyClient, type SkyHandle } from "../src/sky";
import "../src/town.css";

const q = new URLSearchParams(location.search);
const city = skyClient();

declare global {
  interface Window {
    sky: SkyHandle | null;
    /** for the checks: all buildings with a name */
    skyBuildings: string[];
  }
}
void import("../src/sky/register").then(
  ({ BUILDINGS }) => (window.skyBuildings = BUILDINGS.map((b) => b.id)),
);
createRoot(document.getElementById("root")!).render(
  <SkyView
    client={city}
    onDown={() => {}}
    initialTab={(q.get("tab") as SkyTab) ?? undefined}
    onSky={(s) => (window.sky = s)}
  />,
);
