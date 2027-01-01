/**
 * Northhold's page. It comes from its own small server (server/northhold_page.py); with ?fake it runs on made-up
 * answers (&chat gives it a chat), and with ?stand it draws the stand-in city instead of the real one.
 */
import { createRoot } from "react-dom/client";
import { northholdClient } from "../src/northhold";
import { HoldView } from "../src/hold/page/HoldView";
import type { Screen } from "../src/hold/page/world";
import "../src/northhold.css";
import { fakeHold } from "./northhold-fake";

const q = new URLSearchParams(location.search);
const client = q.has("fake") ? fakeHold({ chat: q.has("chat") }) : northholdClient();

declare global {
  interface Window {
    /** for the checks in a real browser */
    hold: Screen | null;
  }
}
createRoot(document.getElementById("root")!).render(<HoldView client={client} onScreen={(s) => (window.hold = s)} />);
