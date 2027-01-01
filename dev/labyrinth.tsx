/**
 * Labyrinth's page. It comes from its own small server (server/labyrinth_page.py); with ?fake it runs on made-up
 * answers and needs no server. &tab=glim opens a tab. With &still the city is not drawn (for checks of the page alone).
 */
import { createRoot } from "react-dom/client";
import { labyrinthClient } from "../src/labyrinth";
import type { LabyScene } from "../src/laby/page/scene";
import { LabyView, type LabyTab } from "../src/laby/page/LabyView";
import "../src/labyrinth.css";
import { fakeLabyrinth } from "./labyrinth-fake";

const q = new URLSearchParams(location.search);
const client = q.has("fake") ? fakeLabyrinth({ hour: q.has("hour") ? Number(q.get("hour")) : undefined }) : labyrinthClient();
declare global {
  interface Window {
    laby: LabyScene | null;
  }
}
const still = (): LabyScene => {
  const nothing = () => {};
  return {
    ready: Promise.resolve(), hour: nothing, fly: nothing, overview: nothing, inside: () => true, level: nothing,
    exterior: nothing, ride: nothing, near: () => [], names: () => [], floors: () => [], closed: nothing,
    ear: () => ({ district: "", note: 0, night: 0, kindle: 0, water: 0 }), fps: () => 0, dispose: nothing,
    zoom: nothing, turn: nothing, weather: nothing, calm: nothing, back: () => false,
    camera: () => ({ eye: [0, 0, 1], to: [0, 0, 0], lens: 1 }), seen: () => ({ what: "city", id: "", floor: "all", floors: [], from: null }),
  };
};
createRoot(document.getElementById("root")!).render(
  <LabyView
    client={client}
    initialTab={(q.get("tab") as LabyTab) ?? undefined}
    mount={q.has("still") ? still : undefined}
    onScene={(s) => (window.laby = s)}
  />,
);
