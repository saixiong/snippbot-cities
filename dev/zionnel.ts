/**
 * Zionnel's page. It comes from its own small server (server/zionnel_page.py, port 5281); with ?fake it runs on
 * made-up answers, &chat gives the made-up city a guide.
 */
import { mountZionPage, zionClient, type ZionPageHandle } from "../src/zionnel";
import "../src/zionnel.css";
import { fakeZion } from "./zionnel-fake";

const q = new URLSearchParams(location.search);
const client = q.has("fake") ? fakeZion({ chat: q.has("chat"), hour: q.has("hour") ? Number(q.get("hour")) : undefined, mood: (q.get("mood") ?? undefined) as never }) : zionClient();

declare global {
  interface Window {
    zion: ZionPageHandle;
  }
}
window.zion = mountZionPage(document.getElementById("root")!, client);
