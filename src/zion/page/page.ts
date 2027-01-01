/**
 * Zionnel's page, in plain DOM around the drawn city: a time bar (a slider that moves the light and the fog tide
 * smoothly, play and pause, a few hours on, and a jump to just before the next Burning), a panel with the picked
 * place (its actions, "See Inside", its levels and "Exterior"), the egg's chain with cut and mend, the city's mood and
 * news, the rides, sound, and the chat. It talks to the city only through a `ZionClient`, and to the drawing only
 * through `scene.ts`.
 */
import { cityControls, PACE, BUTTON, NEAR_MIDDLE } from "../../controls";
import { makeScene, RIDES, type RideName, type ZionScene } from "./scene";
import { Sound } from "./sound";
import { easeHour, stepHour } from "./hours";
import type { ZionClient, ZionInside, ZionPiece, ZionSeen, ZionState } from "./types";

export interface ZionPageHandle {
  scene: ZionScene;
  /** picks a place as a click on it would */
  pick(id: string | null): void;
  state(): ZionState | null;
  seen(): ZionSeen;
  destroy(): void;
}

type Tab = "place" | "chain" | "city" | "chat";
const REFRESH = 15000;
const MOODS: Record<string, string> = {
  still: "Still", gale: "The Gale", high_fog: "High fog", ash: "Ash-fall", lightning: "Dry lightning", baring: "The Baring",
};

/** The fog's height at a drawn hour, as the picture and the rules have it: 50 more at midnight, sunk at noon. */
export const tideAt = (hour: number, mood: string) =>
  25 + 25 * Math.cos((2 * Math.PI * hour) / 24) + (mood === "high_fog" ? 60 : mood === "baring" ? -40 : 0);

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text = "") => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};
const button = (text: string, on: () => void, cls = "zion-btn") => {
  const b = el("button", cls, text);
  b.type = "button";
  b.addEventListener("click", on);
  return b;
};
const hh = (h: number) => {
  const m = Math.round((((h % 24) + 24) % 24) * 60);
  return `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

export function mountZionPage(root: HTMLElement, client: ZionClient, opts: { small?: boolean } = {}): ZionPageHandle {
  root.classList.add("zion-root");
  root.replaceChildren();
  const canvas = el("canvas", "zion-canvas");
  canvas.setAttribute("aria-label", "Zionnel, drawn");
  const small = opts.small ?? (globalThis.innerWidth ?? 1200) < 700;
  canvas.tabIndex = 0;
  const scene = makeScene(canvas, small);
  const sound = new Sound();

  // ── the bar ──
  const bar = el("header", "zion-bar");
  const title = el("h1", "zion-title", "Zionnel");
  const clock = el("span", "zion-clock");
  const mood = el("span", "zion-mood");
  const slider = el("input", "zion-slider");
  Object.assign(slider, { type: "range", min: "0", max: "24", step: "0.05", value: "12" });
  slider.setAttribute("aria-label", "Hour drawn");
  const play = button("Pause", () => void send(() => client.run(!state?.running)));
  const now = button("Now", () => {
    view = null;
    sweep = null;
  });
  const later = button("+6 h", () => void send(() => client.wait(6)));
  const burn = button("Next Burning", () => void toBurning(), "zion-btn zion-burn");
  const ridesBtn = button("Rides", () => rides.classList.toggle("open"));
  const soundBtn = button("Sound off", () => (soundBtn.textContent = sound.toggle() ? "Sound on" : "Sound off"));
  const panelBtn = button("Panel", () => root.classList.toggle("zion-folded"), "zion-btn zion-fold");
  bar.append(title, clock, mood, slider, now, play, later, burn, ridesBtn, soundBtn, panelBtn);

  // ── the rides ──
  const rides = el("nav", "zion-rides");
  rides.setAttribute("aria-label", "Rides");
  for (const r of RIDES) {
    const b = button(r.name, () => startRide(r.id), "zion-ride");
    b.title = r.what;
    rides.append(b);
  }
  const stopRide = button("Stop the ride", () => scene.stopRide(), "zion-btn zion-stop");
  stopRide.hidden = true;

  // ── the panel ──
  const panel = el("aside", "zion-panel");
  const tabs = el("div", "zion-tabs");
  tabs.setAttribute("role", "tablist");
  const bodies: Record<Tab, HTMLElement> = { place: el("section"), chain: el("section"), city: el("section"), chat: el("section") };
  const names: Record<Tab, string> = { place: "Place", chain: "The egg's way", city: "The canyon", chat: "Guide" };
  let tab: Tab = "city";
  const tabButtons = (Object.keys(bodies) as Tab[]).map((t) => {
    const b = button(names[t], () => show(t), "zion-tab");
    b.setAttribute("role", "tab");
    b.dataset.tab = t;
    return b;
  });
  tabs.append(...tabButtons);
  panel.append(tabs, ...Object.values(bodies));
  const tip = el("div", "zion-tip");
  tip.hidden = true;
  // somebody who was pressed: their words stay where they stood until the view moves
  const told = el("div", "zion-tip zion-told");
  told.setAttribute("role", "status");
  told.hidden = true;
  const toast = el("div", "zion-toast");
  toast.setAttribute("role", "status");
  root.append(canvas, bar, rides, stopRide, panel, tip, told, toast);

  let state: ZionState | null = null;
  let turn = 0;
  let picked: string | null = null;
  let inside: ZionInside | null = null;
  let level: number | "all" = "all";
  let open = false;
  let view: number | null = null; // the hour the slider holds, or the city's own
  let sweep: { from: number; to: number; t0: number; ms: number } | null = null;
  let shown = 12;
  let drawnChanges = 0;
  let gone = false;

  const nameOf = (id: string) =>
    state?.places.find((p) => p.id === id)?.name ?? state?.skins.find((s) => s.id === id)?.name ?? scene.name?.(id) ?? id;

  const say = (text: string) => {
    toast.textContent = text;
    toast.classList.add("on");
    setTimeout(() => toast.classList.remove("on"), 6000);
  };

  function show(t: Tab) {
    tab = t;
    for (const b of tabButtons) b.setAttribute("aria-selected", String(b.dataset.tab === t));
    for (const [k, v] of Object.entries(bodies)) v.hidden = k !== t;
    render();
  }

  async function send(make: () => Promise<{ ok: boolean; text: string; state: ZionState }>) {
    const mine = ++turn;
    try {
      const got = await make();
      say(got.text);
      if (mine === turn) take(got.state);
      return got.ok;
    } catch (e) {
      say((e as Error).message);
      return false;
    }
  }

  function take(s: ZionState) {
    state = s;
    drawnChanges = s.changes;
    render();
  }

  async function refresh() {
    const mine = ++turn;
    try {
      const s = await client.state();
      if (mine === turn && !gone) take(s);
    } catch (e) {
      say((e as Error).message);
    }
  }

  // ── picking ──
  let selection = 0;
  let over: string | null = null;
  /** `from`: back to the city from there, to see it from near by */
  function pick(id: string | null, from: string | null = null) {
    const request = ++selection;
    tip.hidden = told.hidden = true;
    over = null;
    picked = id;
    open = false;
    inside = null;
    level = "all";
    const count = id ? scene.levels?.(id) : 0;
    if (id && count) {
      open = true;
      scene.open(id, "all", count);
    } else if (!id && from && scene.away) scene.away(from);
    else scene.focus(id);
    if (id) {
      root.classList.remove("zion-folded");
      show("place");
      const building = scene.buildingId?.(id);
      void client.inside(id).then(
        async (got) => {
          if (gone || request !== selection || picked !== id) return;
          // Keep the place description and actions. Its drawn building can have
          // different floors (the Skull is one place containing five levels).
          if (building && building !== id && count && got.floors.length !== count) {
            const detail = await client.inside(building).catch(() => null);
            if (detail?.floors.length === count) got = { ...got, floors: detail.floors };
          }
          if (!gone && request === selection && picked === id) {
            inside = got;
            if (count === undefined && got.floors.length) seeInside("all");
            render();
          }
        },
        () => undefined,
      );
    } else render();
  }

  const back = () => {
    if (scene.from()) { scene.stopRide(); return true; }
    if (!picked) return false;
    pick(null, picked);
    return true;
  };
  const esc = (e: KeyboardEvent) => {
    if (e.key === "Escape" && !e.defaultPrevented && back()) e.preventDefault();
  };
  window.addEventListener("keydown", esc);
  let openedAt = -Infinity;
  /** the second press of a double click means nothing: as long after the first as Windows and a Mac wait for it */
  const DOUBLE = 500;
  const onTag = (x: number, y: number) => {
    if (tip.hidden) return false;
    const rect = tip.getBoundingClientRect();
    return x >= rect.left - 8 && x <= rect.right + 8 && y >= rect.top - 8 && y <= rect.bottom + 16;
  };
  /** How much of the canvas's width the panel leaves free. */
  const free = () => (scene.middle ? 2 * scene.middle()[0] : canvas.clientWidth);
  /** Words by a point of the canvas, held inside the picture. */
  const beside = (tag: HTMLElement, x: number, y: number) => {
    tag.style.left = `${Math.max(4, Math.min(free() - tag.offsetWidth - 4, x - tag.offsetWidth / 2))}px`;
    tag.style.top = `${Math.max(4, y - tag.offsetHeight - 14)}px`;
  };
  const spotOf = (id: string) => (scene.tagAt ? scene.tagAt(id) : scene.where(id));
  const position = () => {
    const point = over && spotOf(over);
    tip.hidden = !point;
    if (!point) return;
    tip.style.left = Math.max(4, Math.min(free() - tip.offsetWidth - 4, point[0] - tip.offsetWidth / 2)) + "px";
    tip.style.top = Math.max(4, point[1] - tip.offsetHeight - 6) + "px";
  };
  const floors = () => (picked ? scene.levels?.(picked) : 0) ?? inside?.floors.length ?? 0;
  /** The building under a point, or a little beside it. The one that stands open isn't another one to go into. */
  const under = (x: number, y: number, slack = 0) => {
    const own = open && picked ? (scene.buildingId?.(picked) ?? picked) : null;
    for (const [dx, dy] of [[0, 0], [slack, 0], [-slack, 0], [0, slack], [0, -slack]]) {
      const id = scene.pick(x + dx, y + dy);
      if (id && (!own || (id !== picked && (scene.buildingId?.(id) ?? id) !== own))) return id;
      if (!slack) break;
    }
    return null;
  };
  /** The view goes: whoever told something is somewhere else in the picture now. */
  const going = <A extends unknown[]>(go: ((...args: A) => void) | undefined) => (...args: A) => {
    told.hidden = true;
    if (!over) tip.hidden = true; // (a building's name goes with it, somebody's doesn't)
    go?.apply(scene, args);
  };
  const enter = (id: string) => {
    openedAt = performance.now();
    pick(id);
  };
  const grip = () => scene.grip?.();
  canvas.addEventListener("pointerdown", grip);
  const unbind = cityControls(canvas, {
    turn: (...args) => going(scene.turn)(...args),
    move: (...args) => going(scene.move)(...args),
    zoom: (...args) => going(scene.zoom)(...args),
    riding: () => !!scene.from(),
    back,
    climb(by) {
      if (!open || floors() < 2) return false;
      const next = typeof level === "number" ? level + by : by > 0 ? 0 : floors() - 1;
      seeInside(next < 0 || next >= floors() ? "all" : next);
      return true;
    },
    hover(at) {
      if (at && over && onTag(...at)) return true;
      const box = canvas.getBoundingClientRect();
      const spot = at && !scene.from() ? ([at[0] - box.left, at[1] - box.top] as const) : null;
      // on a floor of the open house the floor is meant, not what stands behind it
      const floor = spot && open ? (scene.floorAt?.(...spot) ?? null) : null;
      const who = spot && floor === null ? (scene.person?.(...spot) ?? null) : null;
      const was = over;
      over = spot && floor === null && !who ? under(...spot) : null;
      if (over && (over !== was || !spotOf(over))) scene.tag?.(over, ...spot!);
      tip.hidden = !over && !who;
      if (who) {
        tip.classList.remove("zion-way");
        tip.replaceChildren(el("span", "", who));
        beside(tip, ...spot!);
        return true;
      }
      if (!over) return false;
      tip.replaceChildren(el("span", "", nameOf(over)));
      const canOpen = scene.levels?.(over) !== 0;
      tip.classList.toggle("zion-way", canOpen);
      if (canOpen) tip.append(el("b", "", "See Inside"));
      position();
      return !tip.hidden;
    },
    press(x, y, slack) {
      if (scene.from() || performance.now() - openedAt < DOUBLE) return;
      const box = canvas.getBoundingClientRect();
      // Enter presses the middle of the picture, which the open panel moves to the side
      const [px, py] = (slack === NEAR_MIDDLE && scene.middle?.()) || [x - box.left, y - box.top];
      if (over && slack !== NEAR_MIDDLE && onTag(x, y) && spotOf(over)) return enter(over);
      told.hidden = true;
      if (open) {
        const n = scene.floorAt?.(px, py) ?? null;
        if (n !== null) return level === "all" && floors() > 1 ? seeInside(n) : scene.aim?.(px, py);
      }
      const who = scene.person?.(px, py);
      if (who) {
        tip.hidden = true;
        told.textContent = who;
        told.hidden = false;
        return beside(told, px, py);
      }
      const id = under(px, py, slack);
      if (id) return enter(id);
      scene.aim?.(px, py);
    },
  });
  const turns = el("div", "zion-turns");
  const control = (name: string, glyph: string, act: () => void) => {
    const b = button(glyph, act);
    b.setAttribute("aria-label", name);
    b.title = name;
    turns.append(b);
  };
  control("Zoom in", "+", () => going(scene.zoom)(1 / BUTTON.nearer, PACE.wheel));
  control("Zoom out", "−", () => going(scene.zoom)(BUTTON.nearer, PACE.wheel));
  control("Turn left", "↶", () => going(scene.turn)(-BUTTON.turn, 0, PACE.turn));
  control("Turn right", "↷", () => going(scene.turn)(BUTTON.turn, 0, PACE.turn));
  control("Look from higher", "↥", () => going(scene.turn)(0, BUTTON.lean, PACE.turn));
  control("Look from lower", "↧", () => going(scene.turn)(0, -BUTTON.lean, PACE.turn));
  root.append(turns);

  function seeInside(at: number | "all") {
    if (!picked || !floors()) return;
    open = true;
    level = at;
    scene.open(picked, at, floors());
    render();
  }

  function exterior() {
    open = false;
    scene.close();
    render();
  }

  // ── time ──
  slider.addEventListener("input", () => {
    view = Number(slider.value);
    sweep = null;
  });

  async function toBurning() {
    const ok = await send(() => client.jump());
    if (!ok || !state) return;
    // From an hour before dusk to after the bloom, slowly, and the Burning at dusk.
    sweep = { from: 18, to: 19.7, t0: performance.now(), ms: 18000 };
    setTimeout(() => {
      scene.burning();
      sound.hush(14);
      show("city");
    }, 9000);
    setTimeout(() => void send(() => client.wait(1)).then(() => (view = null)), 18500);
  }

  function startRide(id: RideName) {
    told.hidden = true;
    rides.classList.remove("open");
    stopRide.hidden = false;
    if (id === "skiff") view = 22;
    scene.ride(id, () => {
      stopRide.hidden = true;
      if (id === "skiff") view = null;
    });
  }

  const own = () => (state ? (state.made.light ?? state.hour % 24) : 12);
  const tick = setInterval(() => {
    if (!state) return;
    let target = view ?? own();
    if (sweep) {
      const t = Math.min(1, (performance.now() - sweep.t0) / sweep.ms);
      target = sweep.from + (sweep.to - sweep.from) * t;
      if (t >= 1) {
        view = sweep.to; // held there until the city's clock has caught up
        sweep = null;
      }
      // the sweep too, step by step under the limit
      shown = stepHour(shown, target);
    } else shown = easeHour(shown, target);
    if (view === null && document.activeElement !== slider) slider.value = String(shown.toFixed(2));
    clock.textContent = `${state.clock.replace(/, \d\d:\d\d$/, "")} · ${hh(shown)}`;
    if (over && !tip.hidden) position();
    scene.show({ ...state, tide: tideAt(shown, state.mood) }, shown);
    const skin = Math.max(0, state.skins.findIndex((s) => s.id === picked));
    sound.follow(state, skin, shown);
  }, 50);
  const poll = setInterval(() => void refresh(), REFRESH);

  // ── what the panel says ──
  function render() {
    if (!state) return;
    const s = state;
    mood.textContent = `${MOODS[s.mood] ?? s.mood}${s.moulting ? " · moulting week" : ""}`;
    play.textContent = s.running ? "Pause" : "Play";
    const toB = s.burning - s.hour;
    burn.title = `Next Burning in ${toB} hour${toB === 1 ? "" : "s"}`;
    for (const b of tabButtons) b.setAttribute("aria-selected", String(b.dataset.tab === tab));
    if (tab === "place") renderPlace(s);
    if (tab === "chain") renderChain(s);
    if (tab === "city") renderCity(s);
    if (tab === "chat") void renderChat();
  }

  function renderPlace(s: ZionState) {
    const box = bodies.place;
    box.replaceChildren();
    if (!picked) {
      box.append(el("p", "zion-hint", "Point at a tower, a skin or a stop of the eggline to see its name; click to go in. Click somebody to hear who they are."));
      return;
    }
    const place = s.places.find((p) => p.id === picked);
    box.append(el("h2", "", nameOf(picked)));
    const description = (inside?.what ?? place?.what ?? "").trim();
    const activity = (inside?.now ?? place?.now ?? "").trim();
    if (description) box.append(el("p", "zion-what", description));
    if (activity && activity !== description) box.append(el("p", "zion-now", activity));
    const row = el("div", "zion-row");
    if (!open && floors()) row.append(button("See Inside", () => seeInside("all"), "zion-btn zion-inside"));
    else if (open) {
      row.append(button("All floors", () => seeInside("all"), `zion-btn${level === "all" ? " on" : ""}`));
      Array.from({ length: floors() }, (_, i) => row.append(button(`Level ${i + 1}`, () => seeInside(i), `zion-btn${level === i ? " on" : ""}`)));
      row.append(button("Exterior", exterior, "zion-btn zion-exterior"));
    }
    row.append(button("Back to the city", back), button("Whole city", () => pick(null)));
    box.append(row);
    if (open && inside) {
      inside.floors.slice(0, floors()).forEach((f, i) => {
        if (level !== "all" && level !== i) return;
        const fl = el("div", "zion-floor");
        fl.append(el("h3", "", `Level ${i + 1}: ${f.name}`), el("p", "", f.use));
        const ul = el("ul");
        for (const p of f.people) ul.append(el("li", "", `${p.name}: ${p.does}`));
        if (!f.people.length) ul.append(el("li", "zion-empty", f.why ?? "Nobody here just now."));
        fl.append(ul);
        box.append(fl);
      });
    }
    if (place?.actions.length) {
      const acts = el("div", "zion-row");
      for (const a of place.actions) {
        const b = button(a.name, async () => {
          const words = a.words ? (globalThis.prompt?.("What do you drum?") ?? "") : "";
          if (a.words && !words) return;
          await send(() => client.act(place.id, a.id, words));
        });
        b.title = a.what;
        acts.append(b);
      }
      box.append(el("h3", "", "Do something here"), acts);
    }
    const past = place?.past ?? [];
    if (past.length) {
      const ul = el("ul", "zion-past");
      for (const e of past.slice(0, 5)) ul.append(el("li", "", e.told));
      box.append(el("h3", "", "Lately"), ul);
    }
  }

  function renderChain(s: ZionState) {
    const box = bodies.chain;
    box.replaceChildren(el("p", "zion-hint", "Follow an egg from nest to kitchen and its shell back to the nest. Cut a cable and see what piles up behind it."));
    const ul = el("ul", "zion-chain");
    for (const [id, st] of Object.entries(s.chain.stops)) {
      const li = el("li", st.on ? "on" : "");
      li.append(button(nameOf(id), () => pick(id), "zion-link"), el("span", "", st.words));
      ul.append(li);
    }
    box.append(ul, el("h3", "", "Cables"));
    const legs = el("ul", "zion-legs");
    for (const [id, g] of Object.entries(s.chain.legs)) {
      const li = el("li", g.cut ? "cut" : g.carries < 1 ? "worn" : "");
      const wear = el("meter");
      Object.assign(wear, { min: 0, max: 100, value: g.wear, high: 60, optimum: 0 });
      li.append(el("span", "", `${nameOf(g.from)} → ${nameOf(g.to)}`), wear);
      li.append(button(g.cut ? "Mend" : "Cut", () => void send(() => client.change({ do: g.cut ? "mend" : "cut", where: id }))));
      legs.append(li);
    }
    box.append(legs, el("h3", "", "Services"));
    const sv = el("ul", "zion-legs");
    for (const [id, v] of Object.entries(s.chain.services)) {
      const li = el("li", v.cut ? "cut" : "");
      li.append(el("span", "", v.name), button(v.cut ? "Back to work" : "Stop", () => void send(() => client.change({ do: v.cut ? "mend" : "cut", where: id }))));
      sv.append(li);
    }
    box.append(sv);
    if (s.made.log.length) box.append(button("Undo the last change", () => void send(() => client.change({ do: "undo" }))));
  }

  function renderCity(s: ZionState) {
    const box = bodies.city;
    box.replaceChildren(el("p", "zion-sky", s.sky));
    if (s.feels.length) {
      const ul = el("ul", "zion-feels");
      for (const f of s.feels) ul.append(el("li", "", f));
      box.append(el("h3", "", "The city feels"), ul);
    }
    const coming = el("p", "zion-coming", "Coming: " + s.coming.map((c) => `in ${c.in} h ${MOODS[c.is] ?? c.is}`).join(", ") + ".");
    const toB = s.burning - s.hour;
    box.append(coming, el("p", "", `The next Burning is at dusk, in ${toB} hour${toB === 1 ? "" : "s"}.`));
    const m = s.measures;
    box.append(el("p", "", `${m.birds} nesting birds lay about ${s.laying} eggs a day. ${m.hungry ? `${m.hungry} homes went short today.` : "Every home ate."}`));
    const ul = el("ul", "zion-news");
    for (const n of s.news.slice(0, 12)) ul.append(el("li", "", n.told));
    box.append(el("h3", "", "News by drum-talk"), ul);
  }

  let chatOn: boolean | null = null;
  const chatLines = el("div", "zion-lines");
  const chatForm = el("form", "zion-say");
  const chatInput = el("input");
  chatInput.placeholder = "Ask the guide, or ask for a change";
  chatInput.maxLength = 2000;
  chatForm.append(chatInput, button("Send", () => undefined));
  (chatForm.lastChild as HTMLButtonElement).type = "submit";
  chatForm.addEventListener("submit", (e) => {
    e.preventDefault();
    void talk(chatInput.value.trim());
  });

  async function renderChat() {
    const box = bodies.chat;
    if (chatOn === null) {
      try {
        const c = await client.chat();
        chatOn = c.on;
        chatLines.replaceChildren();
        for (const l of c.lines ?? []) line(l.who, [l.text, ...(l.did ?? []).map((d) => `✓ ${d}`), l.error ? `! ${l.error}` : ""].filter(Boolean).join("\n"));
      } catch {
        chatOn = false;
      }
    }
    if (!box.contains(chatLines)) {
      box.replaceChildren();
      if (chatOn) box.append(chatLines, chatForm);
      else box.append(el("p", "zion-hint", "No guide is connected. Start the page server with --model-url to talk to one."));
    }
  }

  function line(who: string, text: string) {
    const p = el("p", `zion-line ${who}`, text);
    chatLines.append(p);
    chatLines.scrollTop = chatLines.scrollHeight;
    return p;
  }

  async function talk(text: string) {
    if (!text) return;
    chatInput.value = "";
    line("you", text);
    const answer = line("agent", "…");
    let words = "";
    try {
      await client.say(text, seen(), scene.shot(), (p: ZionPiece) => {
        if (p.t === "text") answer.textContent = words += p.text;
        else if (p.t === "did") {
          line("did", `✓ ${p.text}`);
          void refresh().then(() => setTimeout(() => void client.look(seen()).catch(() => undefined), 900));
        } else if (p.t === "error") line("error", `! ${p.text}`);
      });
      if (!words) answer.remove();
    } catch (e) {
      line("error", `! ${(e as Error).message}`);
    }
  }

  function seen(): ZionSeen {
    return {
      what: open ? "inside" : picked ? "outside" : "city",
      id: picked ?? "",
      floor: level,
      floors: open && inside ? inside.floors.map((f) => ({ name: f.name, use: f.use, people: f.people.map((p) => ({ name: p.name, does: p.does })) })) : [],
      near: scene.near().map(nameOf),
      light: Math.round(shown * 100) / 100,
      changes: drawnChanges,
      from: scene.from(),
    };
  }

  show("city");
  void refresh();
  return {
    scene,
    pick,
    state: () => state,
    seen,
    destroy() {
      gone = true;
      clearInterval(tick);
      clearInterval(poll);
      unbind();
      canvas.removeEventListener("pointerdown", grip);
      window.removeEventListener("keydown", esc);
      scene.destroy();
      root.replaceChildren();
    },
  };
}
