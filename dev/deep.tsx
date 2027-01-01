/**
 * The page of the underground city. It comes from its own small server (server/deep_page.py); with ?fake it runs on
 * made-up answers. &tab=people opens a tab, &mood=ash and &hour=20 set the made-up city, &chat gives it a chat.
 */
import { createRoot } from "react-dom/client";
import { deepClient, type DeepHandle, type DeepMood } from "../src/deep";
import { DeepView } from "../src/react/DeepView";
import type { DeepTab } from "../src/react/DeepTabs";
import "../src/town.css";
import "../src/deep.css";
import { fakeDeep } from "./deep-fake";

const q = new URLSearchParams(location.search);
const client = q.has("fake")
  ? fakeDeep({
      mood: (q.get("mood") as DeepMood) ?? undefined,
      hour: q.has("hour") ? Number(q.get("hour")) : undefined,
      chat: q.has("chat"),
      still: q.get("still")?.split(","),
    })
  : deepClient();

declare global {
  interface Window {
    deep: DeepHandle | null;
    /** for the checks: all houses with a name */
    deepBuildings: string[];
  }
}
void import("../src/deep/register").then(
  ({ BUILDINGS }) => (window.deepBuildings = BUILDINGS.map((b) => b.id)),
);
createRoot(document.getElementById("root")!).render(
  <DeepView
    client={client}
    initialTab={(q.get("tab") as DeepTab) ?? undefined}
    onDeep={(d) => (window.deep = d)}
  />,
);
