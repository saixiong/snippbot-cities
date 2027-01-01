/**
 * Where the page's camera goes and what it is looking at, without a canvas: the flights to a building, opening and
 * closing, the levels, the rides, turning and zooming by mouse, finger and key. `mountScreen` (`./world.ts`) draws what
 * this decides; tests drive it directly.
 */
import * as THREE from "three";
import { PACE, TILT, TURN } from "../../controls";
import { Ahead, needed, rim, rise, Way } from "../../over";
import { along, pick, ridePath, viewOf, viewOfTier, OVERVIEW, MIDDLE, type Box, type Ride, type Shot, type View } from "./world";

/** What the steering needs of the drawing: opening and closing a building, and a better view of one if it knows it. */
export interface Drawer {
  open(id: string | null, floor: number | "all"): void;
  aim?(id: string, floor: number | "all" | "out", aspect: number): Shot | null;
  /** how bad a view of a building from outside is: 0 clear (the eye in the open, the lens not filled with stone) */
  judge?(id: string, shot: Shot, aspect: number): number;
}
/** How far down and up the middle of the picture goes: over the castle there is only sky, under the lake only rock. */
const [LOWEST, HIGHEST] = [-20, 190];
/** so many seconds without a move, and the picture has come to rest under the hand */
const RESTS = 0.15;
export class Steer {
  want: Shot = { eye: OVERVIEW, to: MIDDLE };
  view: View = { what: "city", id: "", floor: "all", level: null, from: null };
  riding: { path: Shot[]; t: number; kind: Ride; trip?: { secs: number; at(t: number): Shot } } | null = null;
  /** reduced motion: a ride goes from view to view in steps, no flight between */
  calm = false;
  /** how fast the drawn eye follows: with the hand at once, on a flight in its own time (`controls.ts`) */
  pace: number = PACE.flight;
  /** on a ride one turns one's head (to the side, up) and looks closer (under 1); it begins straight ahead */
  gaze: [number, number] = [0, 0];
  lens = 1;
  /** no further off than this; a narrow picture needs more for the whole city */
  most = 520;
  /** how far a move went up over what was in its way: the next one comes down again as soon as it can */
  private lifted = 0;
  /** which way the hand goes: when up or down, nothing brings it down again from there (over.ts) */
  private way = new Way();
  private ahead = new Ahead();
  /** how far it was lifted when it wasn't known yet which way the hand goes */
  private before = 0;
  private idle = 0;
  /** how much more steeply one looks down than asked, because rock was in the way of a turn: it goes back after it */
  private raised = 0;
  /** the side a turn began from (over.ts): all the way round one is back there, as steep as before */
  private began: number | null = null;
  /** the hand that is on the picture has turned it. One that only moves it, or a key, forgets the turn before it: the next one
   * begins from what one sees then, and doesn't look from lower for a rock that isn't there any more. */
  private turns = false;
  /** a point over the rock that a flight goes by, for the view it was worked out for */
  private via: { for: Shot; at: THREE.Vector3 | null } | null = null;
  constructor(
    private all: readonly Box[],
    private d: Drawer,
    private tell: (v: View) => void,
    private screen: { aspect(): number; narrow(): boolean } = { aspect: () => 1.6, narrow: () => false },
    /** how far along a ray the first solid thing is (rock, ground, a building), or null: the eye never goes into one */
    private solid?: (o: THREE.Vector3, d: THREE.Vector3, far: number) => number | null,
  ) {}
  private byId(id: string) {
    return this.all.find((b) => b.id === id);
  }
  private say() {
    this.pace = PACE.flight;
    this.lifted = this.raised = 0;
    this.began = null;
    this.tell({ ...this.view });
  }
  /** A ride ends: by itself, or because somebody took the camera. Nothing stays chosen that isn't going on. */
  private endRide() {
    if (!this.riding && !this.view.from) return;
    this.riding = null;
    if (this.view.from) {
      this.view = { ...this.view, from: null };
      this.say();
    }
  }
  /** Flies to a building or place. Whatever is open closes first; the open one itself stays open. */
  focus(id: string) {
    const b = this.byId(id);
    if (!b) return;
    if (this.view.what === "inside" && this.view.id === id) return;
    if (this.view.what === "inside") this.d.open(null, "all");
    this.riding = null;
    this.want = this.from(b);
    this.view = { ...this.view, what: "outside", id, floor: "all", level: this.levelOf(b), from: null };
    this.say();
  }
  /** Where one sees a building or place from outside best: picked, or left by "Exterior". */
  from(b: Box): Shot {
    const id = b.id;
    let want = viewOf(b);
    // When another building stands before it from there, the camera goes round to where it can be seen and pointed at.
    const e = new THREE.Vector3(...want.eye);
    const mid = new THREE.Vector3(b.x, b.y + Math.max(1, b.high) * 0.5, b.z);
    // On a narrow screen too: the panel fills its lower half, and the plain view puts the building under it.
    if (this.screen.narrow() || pick(e, mid.clone().sub(e).normalize(), this.all, null) !== id) want = this.d.aim?.(id, "out", this.screen.aspect()) ?? want;
    // Still another before it (a small house in a tight row): from over its roof, where nothing stands between.
    const e2 = new THREE.Vector3(...want.eye);
    const up = Math.max(14, Math.max(b.w, b.d, b.high) * 2.2);
    const roof: Shot = { eye: [b.x + Math.sin(b.face) * up * 0.25, b.y + b.high + up, b.z + Math.cos(b.face) * up * 0.25], to: [b.x, b.y + b.high * 0.5, b.z] };
    if (pick(e2, mid.clone().sub(e2).normalize(), this.all, null) !== id) want = roof;
    // today's view stays where it is clear. Where the eye isn't in the open, or stone fills the lens before the
    // building (rock, the terraces' columns, a tower, the castle, the trolley: things the houses' boxes don't know), the
    // drawing's own view is taken; when that isn't clear either, whichever of the three sees most.
    const judge = this.d.judge;
    if (judge) {
      const aspect = this.screen.aspect();
      let bad = judge(id, want, aspect);
      if (bad > 0) {
        for (const other of [this.d.aim?.(id, "out", aspect) ?? null, viewOf(b), roof]) {
          if (!other) continue;
          const b2 = judge(id, other, aspect);
          if (b2 < bad) [want, bad] = [other, b2];
          if (bad === 0) break;
        }
      }
    }
    // A clear lens can still point through a taller neighbour. Try lower
    // approaches as well when the roof sits under the next terrace.
    if (judge && (b.kind === "house" || id.startsWith("castle-"))) {
      const reaches = (shot: Shot) => {
        const eye = new THREE.Vector3(...shot.eye);
        return pick(eye, mid.clone().sub(eye).normalize(), this.all, null) === id;
      };
      const aspect = this.screen.aspect();
      let score = reaches(want) ? judge(id, want, aspect) : Infinity;
      for (const [height, offset] of [[1, 0.25], [0.6, 0.7], [0.15, 0.6], [0.1, 0.3]]) {
        if (!score) break;
        for (let side = 0; side < 12; side++) {
          const yaw = b.face + side * Math.PI / 6;
          const distance = up * offset;
          const candidate: Shot = {
            eye: [b.x + Math.sin(yaw) * distance, b.y + b.high + up * height, b.z + Math.cos(yaw) * distance],
            to: roof.to,
          };
          if (!reaches(candidate)) continue;
          const cost = judge(id, candidate, aspect);
          if (cost < score) [want, score] = [candidate, cost];
          if (!score) break;
        }
      }
    }
    return want;
  }
  /** The level that was chosen stays chosen only for its own buildings. */
  private levelOf(b: Box) {
    return b.tier === this.view.level ? this.view.level : null;
  }
  show(id: string, floor: number | "all") {
    const b = this.byId(id);
    if (!b) return;
    this.riding = null;
    this.d.open(id, floor);
    this.want = this.d.aim?.(id, floor, this.screen.aspect()) ?? viewOf(b, true);
    this.view = { ...this.view, what: "inside", id, floor, level: this.levelOf(b), from: null };
    this.say();
  }
  exterior() {
    this.d.open(null, "all");
    const b = this.byId(this.view.id);
    if (b) this.want = this.from(b);
    this.view = { ...this.view, what: this.view.id ? "outside" : "city", floor: "all" };
    this.say();
  }
  level(tier: number | null) {
    this.riding = null;
    this.d.open(null, "all");
    this.want = viewOfTier(this.all, tier);
    this.view = { what: "city", id: "", floor: "all", level: tier, from: null };
    this.say();
  }
  ride(kind: Ride | null) {
    this.d.open(null, "all");
    if (!kind) {
      this.riding = null;
      this.want = viewOfTier(this.all, this.view.level);
    } else this.riding = { path: ridePath(kind, this.all), t: 0, kind };
    [this.gaze, this.lens] = [[0, 0], 1];
    this.view = { what: "city", id: "", floor: "all", level: null, from: kind };
    this.say();
  }
  /** A hand takes hold of the city in the middle of a flight, or of a key's way: from here on the view is meant to be as one sees
   * it. The flight ends there. */
  hold(eye: THREE.Vector3, to: THREE.Vector3) {
    if (this.pace >= PACE.hand || this.riding) return;
    this.pace = PACE.hand;
    const off = eye.distanceTo(new THREE.Vector3(...this.want.eye)) + to.distanceTo(new THREE.Vector3(...this.want.to));
    if (off < eye.distanceTo(to) * 0.0015) return;
    this.want = { eye: [eye.x, eye.y, eye.z], to: [to.x, to.y, to.z] };
    this.lifted = this.raised = 0;
    this.began = null;
  }
  /** A hand takes hold: from here on the city goes with it from where one sees it. */
  grip() {
    this.turns = false;
    this.way.anew();
    this.ahead.none();
    if (this.hangs()) this.lifted = 0;
    this.before = this.lifted;
  }
  /** Whether it hangs higher than it has to: one looked from elsewhere since a rock lifted it, or went up by a key. It is where
   * one put it then, and the next move to the side doesn't bring it down from there. */
  private hangs() {
    if (!this.solid || !this.lifted) return false;
    const e = new THREE.Vector3(...this.want.eye);
    const d = new THREE.Vector3(...this.want.to).sub(e).normalize();
    const up = new THREE.Vector3(0, 1, 0).projectOnPlane(d).normalize();
    for (let k = 2; k <= this.lifted; k += 2) if (this.solid(e.clone().addScaledVector(up, -k), d, 0.05) !== 0) return true;
    return false;
  }
  /** On a ride: the head turns, and the city goes with the hand. */
  look(yaw: number, pitch: number, closer = 1) {
    this.gaze = [this.gaze[0] + yaw, THREE.MathUtils.clamp(this.gaze[1] + pitch, -1.2, 1.2)];
    this.lens = THREE.MathUtils.clamp(this.lens * closer, 0.35, 1.5);
  }
  /** The eye and what it looks at go together by `by`, never into the rock or a house: there they go over it. */
  private shift(by: THREE.Vector3, most = 160, keep = false): boolean {
    const [e, t] = [new THREE.Vector3(...this.want.eye).add(by), new THREE.Vector3(...this.want.to).add(by)];
    const d = t.clone().sub(e).normalize();
    const within = () => !!this.solid && this.solid(e, d, 0.05) === 0;
    const vertical = new THREE.Vector3(0, 1, 0).projectOnPlane(d).normalize();
    let up = 0;
    while (within() && up < most) {
      if (keep) e.y += 2;
      else {
        e.addScaledVector(vertical, 2);
        t.addScaledVector(vertical, 2);
      } // a pressed point stays the middle: one looks down on it more steeply
      up += 2;
    }
    if (within() || (!keep && this.view.what !== "inside" && !this.near(t))) return false;
    this.lifted = keep ? 0 : up;
    this.want = { eye: [e.x, e.y, e.z], to: [t.x, t.y, t.z] };
    return true;
  }
  /** May the middle of the picture go there: not away from the city. */
  private near = (t: THREE.Vector3) => rim([this.want.to[0] - MIDDLE[0], this.want.to[2] - MIDDLE[2]], [t.x - MIDDLE[0], t.z - MIDDLE[2]], 240);
  /** The picture moves with the hand, by pixels on a screen `tall` pixels high: to the side over the ground, up and down
   * straight across the screen, so that the city never comes nearer for it. In an open house every way across the
   * screen, so far that the house is still there. */
  move(dx: number, dy: number, tall: number, pace: number = PACE.hand) {
    this.endRide();
    this.idle = 0;
    const hand = pace === PACE.hand;
    if (!hand || !this.turns) {
      this.raised = 0;
      this.began = null;
    }
    const anew = !hand || this.way.upright(dx, dy);
    if (anew && (hand || this.hangs())) this.lifted = 0;
    if (anew) this.ahead.none();
    dx = this.ahead.left(dx);
    let goes = 1; // so much of the way to the side
    // (as long as it isn't told which way the hand goes, a slip to the side brings nothing down but what it lifted itself)
    const held = hand && !this.way.told ? Math.min(this.before, this.lifted) : 0;
    const off = new THREE.Vector3(...this.want.to).sub(new THREE.Vector3(...this.want.eye));
    const unit = (2 * Math.tan(THREE.MathUtils.degToRad(20)) * off.length()) / Math.max(1, tall);
    const ahead = new THREE.Vector3(off.x, 0, off.z).normalize();
    const right = new THREE.Vector3(-ahead.z, 0, ahead.x);
    const by = right.clone().multiplyScalar(-dx * unit);
    const t = new THREE.Vector3(...this.want.to);
    const b = this.view.what === "inside" ? this.byId(this.view.id) : undefined;
    if (b) {
      const up = right.clone().cross(off).normalize();
      by.addScaledVector(up, dy * unit);
      const mid = new THREE.Vector3(b.x, b.y + b.high / 2, b.z);
      const start = t.clone().sub(mid);
      const radius = Math.max(Math.max(b.w, b.d) * 0.75 + b.high, start.length());
      // Intersect the screen-plane drag with the permitted sphere along the drag itself.
      if (by.lengthSq() && start.clone().add(by).length() > radius) {
        const along = start.dot(by);
        const disc = along * along + by.lengthSq() * Math.max(0, radius * radius - start.lengthSq());
        by.multiplyScalar((Math.sqrt(disc) - along) / by.lengthSq());
      }
      by.addScaledVector(up, held - this.lifted); // down again after what it went over
    } else {
      // Stop at the edge along the requested direction. Radial clamping changes depth.
      const near = (k: number) => this.near(t.clone().addScaledVector(by, k));
      if (!near(1)) {
        let [low, high] = [0, 1];
        for (let i = 0; i < 12; i++) {
          const mid = (low + high) / 2;
          if (near(mid)) low = mid;
          else high = mid;
        }
        by.multiplyScalar((goes = low));
      }
      const up = right.clone().cross(off).normalize();
      if (dx) by.addScaledVector(up, held - this.lifted);
    }
    if (b || dx) {
      if (this.shift(by, b ? 20 : 160)) {
        this.lifted += held;
        this.pace = pace;
      } else goes = 0;
      if (hand && !b) this.ahead.missed(dx * (1 - goes));
    }
    if (!b && dy && this.climbBy(right.clone().cross(off).normalize().multiplyScalar(dy * unit))) this.pace = pace;
  }
  /** Up or down across the screen, as far as something of the city is still to be seen and the eye is in the open: what
   * is in the way stops it, it doesn't go over it or nearer. */
  private climbBy(by: THREE.Vector3): boolean {
    const [e0, t0] = [new THREE.Vector3(...this.want.eye), new THREE.Vector3(...this.want.to)];
    const d = t0.clone().sub(e0).normalize();
    const [low, high] = [Math.min(LOWEST, t0.y), Math.max(HIGHEST, t0.y)];
    const shut = (e: THREE.Vector3) => !!this.solid && this.solid(e, d, 0.05) === 0;
    // An eye that is in something already (a building's own view may stand close against a neighbour) may leave it.
    const closed = (e: THREE.Vector3) => shut(e) && !shut(e0);
    for (const k of [1, 0.5, 0.25, 0.1]) {
      const [e, t] = [e0.clone().addScaledVector(by, k), t0.clone().addScaledVector(by, k)];
      if (t.y < low || t.y > high || !this.near(t) || closed(e)) continue;
      this.want = { eye: [e.x, e.y, e.z], to: [t.x, t.y, t.z] };
      // whoever takes the picture down has come down from what a move went over
      if (t.y < t0.y) this.lifted = Math.max(0, this.lifted - by.length() * k);
      return true;
    }
    return false;
  }
  /** What was pressed becomes the middle of the picture, and the wheel goes nearer to it from now on. */
  aimAt(p: THREE.Vector3) {
    this.endRide();
    this.raised = 0;
    this.began = null;
    if (this.shift(p.clone().sub(new THREE.Vector3(...this.want.to)), this.view.what === "inside" ? 20 : 160, true)) this.pace = PACE.aim;
  }
  /** A floor up or down in the open house; under the lowest and over the highest is the whole house. */
  climb(by: number, floors: number): boolean {
    if (this.view.what !== "inside" || floors < 2) return false;
    const f = this.view.floor;
    const to = f === "all" ? (by > 0 ? 0 : floors - 1) : f + by;
    this.show(this.view.id, to < 0 || to >= floors ? "all" : to);
    return true;
  }
  /** Back to the city, seen from near what was open last, with the streets round it. False when one is there already. */
  back(): boolean {
    if (this.riding || this.view.from) {
      this.ride(null);
      return true;
    }
    const b = this.byId(this.view.id);
    if (this.view.what === "city" || !b) return false;
    this.exterior();
    const { eye, to } = this.want;
    // Further off, with the streets round it, as far as that view is as clear and the eye is in the open.
    const aspect = this.screen.aspect();
    const bad = this.d.judge?.(b.id, this.want, aspect) ?? 0;
    for (const k of [1.8, 1.5, 1.25]) {
      const far: Shot = { eye: [0, 1, 2].map((i) => to[i] + (eye[i] - to[i]) * k) as Shot["eye"], to };
      const at = new THREE.Vector3(...far.eye);
      if (this.solid?.(at, new THREE.Vector3(...to).sub(at).normalize(), 0.05) === 0 || (this.d.judge?.(b.id, far, aspect) ?? 0) > bad) continue;
      this.want = far;
      break;
    }
    this.view = { ...this.view, what: "city", id: "" };
    this.say();
    return true;
  }
  /** Turns round what it looks at (dx, dy in pixels) and goes nearer or further (`zoom` under 1 is nearer). */
  turn(dx: number, dy: number, zoom = 1) {
    const eye0 = new THREE.Vector3(...this.want.eye);
    let t = new THREE.Vector3(...this.want.to);
    // Going nearer goes towards what the middle of the picture shows: where the line of sight first meets something,
    // never through it to a point behind the rock (the first view looks at a point inside the mountain).
    // Into an open house one may come down near the floor looked at; elsewhere no nearer than a house's breadth.
    // (Three units off it: over the heads of those at work there and their furniture, audit A46.)
    let least = this.view.what === "inside" ? 3 : 6;
    // In an open house the floor looked at is the goal: the view to it was worked out clear (rooms' aim).
    if (zoom < 1 && this.solid && this.view.what !== "inside") {
      const d = t.clone().sub(eye0);
      const far = d.length();
      // A little beyond the point looked at as well: what stands just behind it is what fills the picture up close.
      // Moved out over lower ground, the point looked at hangs in the air: then it is what the line meets beyond it.
      const hit = this.solid(eye0, d.normalize(), far + 4) ?? this.solid(eye0, d, 600);
      // Something right before the eye is not what is looked at, or the eye would stand on its own goal: then it goes on
      // towards the goal it had, as far as that brings it out in the open (below).
      if (hit !== null && hit >= 2.5) {
        const at = eye0.clone().addScaledVector(d, hit);
        // Half a stride this side of it, in the open air, so that turning round it never swings the eye into it.
        if (hit < far || hit > far + 4) t = eye0.clone().addScaledVector(d, Math.max(0, hit - 0.6));
        // A steep face of bare rock (a cliff, the terraces' columns, a wall, the castle's flanks): no nearer than a street's
        // breadth and more, or the picture is one slab of stone. A house, a street or a square one may come up to.
        const house = this.all.some((b) => {
          if (b.kind === "place" || at.y > b.y + b.high + 1.5 || at.y < b.y - 1) return false;
          // In the house's own frame: within a stride and a half of its walls.
          const [c, si] = [Math.cos(-b.face), Math.sin(-b.face)];
          const [px, pz] = [at.x - b.x, at.z - b.z];
          return Math.max(Math.abs(px * c + pz * si) - b.w / 2, Math.abs(-px * si + pz * c) - b.d / 2) < 1.5;
        });
        // Steep only where the line went in under the top of what it met (a face); on a top one can stand on, 6.
        const steep = this.solid(at.clone().add(new THREE.Vector3(0, 2, 0)), new THREE.Vector3(0, -1, 0), 3) === 0;
        if (!house && steep) least = 18;
      }
    }
    const off = eye0.clone().sub(t);
    const r = THREE.MathUtils.clamp(off.length() * zoom, Math.min(least, off.length()), this.most);
    const side = Math.atan2(off.x, off.z);
    const yaw = side - dx * TURN;
    if (dx || dy) this.turns = true;
    const steep = this.view.what === "inside" ? 1.5 : 1.35;
    if (zoom !== 1) {
      this.raised = 0;
      this.began = null;
    }
    // Who looks from higher or lower begins from what one sees, also over a rock; a hand that only trembles doesn't.
    if (Math.abs(dy * TILT) > Math.abs(dx * TURN)) this.raised = 0;
    const pitch = THREE.MathUtils.clamp(Math.asin(off.y / Math.max(1e-6, off.length())) + dy * TILT - this.raised, 0.03, steep);
    const at = (y: number, p: number) => new THREE.Vector3(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)).multiplyScalar(r).add(t);
    let e = at(yaw, pitch);
    // Round at a fixed distance, over what is in the way (over.ts).
    if (this.solid && zoom === 1) {
      const shut = (p: THREE.Vector3) => this.solid!(p, t.clone().sub(p).normalize(), 0.05) === 0;
      if (!dx && dy < 0 && shut(e)) return this.endRide(); // down to the ground, not over it
      this.began ??= side;
      const inside = shut(eye0);
      let up = rise({ inside, yaw, by: -dx * TURN, from: this.began, pitch, up: this.raised, most: steep, free: (y, p) => !shut(at(y, p)) });
      e = at(yaw, pitch + up);
      if (shut(e) && !inside) {
        // a second rock over the first: down to the open place under it (the drawn eye goes there in its own time)
        up = needed((p) => !shut(at(yaw, p)), pitch, steep);
        e = at(yaw, pitch + up);
        if (shut(e)) return this.endRide(); // nowhere open on that side
      }
      this.raised = up;
    }
    // The eye is never inside the rock or a house: where it would be, it comes nearer along its line of sight until it is
    // out in the open; when there is no open air this side of what it looks at, the view stays as it was.
    const inward = t.clone().sub(e).normalize();
    const within = (p: THREE.Vector3) => !!this.solid && this.solid(p, inward, 0.05) === 0;
    if (zoom !== 1 && this.solid && !within(eye0)) {
      let k = 0;
      while (k < r - 1.5 && within(e.clone().addScaledVector(inward, k))) k += 0.5;
      if (within(e.clone().addScaledVector(inward, k))) return this.endRide();
      e = e.addScaledVector(inward, k);
    } else if (zoom !== 1 && this.solid && within(e)) {
      // An eye already in something by the solid world's rough reckoning (one put close beside a tall neighbour by the
      // open house's aim) may go only to somewhere free, or nearer to the floor it looks at in the open house.
      const nearer = this.view.what === "inside" && e.distanceTo(t) < eye0.distanceTo(t);
      if (!nearer) return this.endRide();
    }
    this.endRide();
    if (zoom !== 1) this.lifted = 0; // another distance: how high a move went before means nothing now
    this.want = { eye: [e.x, e.y, e.z], to: [t.x, t.y, t.z] };
  }
  /**
   * Where the drawn eye heads next: straight to the view, unless the rock or a house stands between; then first to a
   * point above the middle of the way, raised until both halves are clear. Reached, it heads on to the view.
   */
  goal(eye: THREE.Vector3): THREE.Vector3 {
    const want = new THREE.Vector3(...this.want.eye);
    if (!this.solid || this.riding) return want;
    if (this.via?.for !== this.want) {
      this.via = null;
      const solid = this.solid;
      const clear = (a: THREE.Vector3, b: THREE.Vector3) => {
        const d = b.clone().sub(a);
        const far = d.length();
        // (The last stride and a half to the view is its own business: the view may stand close beside something.)
        return far < 2 || solid(a, d.normalize(), far - 1.5) === null;
      };
      const inside = (p: THREE.Vector3) => solid(p, new THREE.Vector3(0, 1, 0), 0.05) === 0;
      // An eye that starts inside something (the house that has just closed round it) leaves it the short way: the
      // flight is judged from where it comes out, straight towards the view or straight up, whichever is nearer.
      let from = eye;
      if (inside(eye)) {
        const exit = (dir: THREE.Vector3, most: number) => {
          for (let k = 0.5; k <= most; k += 0.5) if (!inside(eye.clone().addScaledVector(dir, k))) return k;
          return Infinity;
        };
        const toward = want.clone().sub(eye);
        const far = toward.length();
        const [a, b] = [exit(toward.normalize(), far), exit(new THREE.Vector3(0, 1, 0), 40)];
        from = a <= b ? eye.clone().addScaledVector(toward, a) : eye.clone().add(new THREE.Vector3(0, b, 0));
        if (!Number.isFinite(Math.min(a, b))) from = want;
      }
      let at: THREE.Vector3 | null = null;
      // Something only at the very start of the way (the walls of the house the eye was just in, by the solid world's
      // rough reckoning): the short way out is straight on, through it, when the rest of the way is clear.
      const ahead = want.clone().sub(from).normalize();
      let through = false;
      for (let k = 0.5; k <= 12 && !through; k += 0.5) if (solid(from, ahead, k) !== null && clear(from.clone().addScaledVector(ahead, k), want)) through = solid(from, ahead, 0.6) !== null;
      if (!through && !clear(from, want)) {
        // Over the rock: raised a little at a time, only as high as needed; with no clear way, straight on.
        // Over the middle of the way, or up from where it is, or over the view and down to it: the lowest that is clear.
        const mid = from.clone().add(want).multiplyScalar(0.5);
        const base = Math.max(from.y, want.y);
        for (let up = 4; up <= 160 && !at; up += 4)
          for (const q of [mid, from, want]) {
            const p = new THREE.Vector3(q.x, base + up, q.z);
            if (clear(from, p) && clear(p, want)) {
              at = p;
              break;
            }
          }
      }
      // Out of the house first when it started inside, then on as above.
      if (from !== eye && from !== want && !at) at = from;
      this.via = { for: this.want, at };
    }
    if (this.via.at && eye.distanceTo(this.via.at) < 3) this.via.at = null;
    return this.via.at ? this.via.at.clone() : want;
  }

  /** One frame of a ride: along its path, and when it has arrived, it is over. */
  tick(dt: number) {
    if ((this.idle += dt) >= RESTS && this.way.rest()) this.before = this.lifted;
    if (!this.riding) return;
    const { path, trip } = this.riding;
    this.riding.t = Math.min(1, this.riding.t + dt / (trip && !this.calm ? trip.secs : path.length * 2.2));
    const { t } = this.riding;
    this.want = this.calm ? path[Math.min(path.length - 1, Math.floor(t * path.length))] : trip ? trip.at(t) : along(path, t);
    if (this.gaze[0] || this.gaze[1]) {
      const { eye, to } = this.want;
      const d = new THREE.Vector3(...to).sub(new THREE.Vector3(...eye));
      const far = Math.max(1e-6, d.length());
      const yaw = Math.atan2(d.x, d.z) + this.gaze[0];
      const pitch = THREE.MathUtils.clamp(Math.asin(d.y / far) + this.gaze[1], -1.4, 1.4);
      this.want = { eye, to: [eye[0] + Math.sin(yaw) * Math.cos(pitch) * far, eye[1] + Math.sin(pitch) * far, eye[2] + Math.cos(yaw) * Math.cos(pitch) * far] };
    }
    if (this.riding.t >= 1) this.endRide();
  }
}
