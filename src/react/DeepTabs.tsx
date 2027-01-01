/** What the panel of the underground city holds: its places, houses, people, visitors and news. */
import { useEffect, useState } from "react";
import type { DeepFloor } from "../deep/mount";
import type { Building } from "../deep/register";
import type { FirstPerson } from "../deep/views";
import type {
  DeepAction,
  DeepBusiness,
  DeepEvent,
  DeepInside,
  DeepMachine,
  DeepMood,
  DeepPerson,
  DeepPlace,
  DeepShip,
  DeepState,
  DeepTalk,
  DeepTied,
  DeepVisitor,
  People as Folk,
} from "../deep/types";
import { count, Doing } from "./DeepDoing";
import {
  Button,
  cx,
  Link,
  Note,
  Pill,
  Section,
  SelectField,
  TextField,
} from "./ui";

export type DeepTab =
  | "places"
  | "houses"
  | "people"
  | "visitors"
  | "news"
  | "chat";
/** An open part of the city, rather than a house, in the list of houses. */
export const PART = "part:";
/** The page about the whole city, among the places. */
export const DOING = "city:doing";
export const MOODS: Record<DeepMood, [string, string]> = {
  calm: ["Calm", "The mountain keeps to itself."],
  surge: ["Surge", "The fall runs higher and hotter than anybody ordered."],
  ash: ["Ash", "Ash comes down the hole, and lamps burn at noon."],
  gas: ["Gas", "Yellow gas climbs out of the bed. Canaries are on duty."],
  quake: ["Quake", "The mountain turns over in its sleep."],
  closed: ["Hole closed", "The hole is shut: no daylight, no ships."],
};
const FOLK: Record<Folk, string> = {
  ...{ goblin: "Goblin", gnome: "Gnome", troll: "Troll", orc: "Orc" },
  ...{ human: "Human", dwarf: "Dwarf" },
};
const TIES: Record<DeepTied["tie"], string> = {
  owns: "Owns it",
  keeps: "Keeps it",
  works: "Works here",
  lives: "Lives here",
  visits: "Came by",
};
/** "Day 2, 14:00" */
export const deepClock = (hour: number) =>
  `Day ${Math.floor(hour / 24) + 1}, ${String(Math.floor(hour) % 24).padStart(2, "0")}:00`;
/** What the city says in a few words, as a whole sentence. */
export const sentence = (s: string) => s.replace(/[.\s]*$/, ".");
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** What every tab needs. */
export interface Deep {
  s: DeepState;
  busy: boolean;
  tour: boolean;
  drawn: boolean;
  names(id: string): string;
  place(id: string): string;
  open(tab: DeepTab, id: string | null): void;
  /** to a place, or to a house */
  go(id: string): void;
  act(place: string, action: string, item: string): Promise<boolean>;
  play(t: DeepTalk): void;
  ride(from: FirstPerson): void;
  /** the house or place shown by itself now, and whether that is its inside */
  alone: string | null;
  within: boolean;
  /** who has a tie to the house or place that is open */
  tied: DeepInside | null;
  /** that couldn't be asked */
  lost: boolean;
  /** the floors of what is shown by itself, from the ground up */
  floors: DeepFloor[];
  show(id: string, inside: boolean): void;
}

function Row({
  to,
  name,
  note,
  tone,
}: {
  to: () => void;
  name: string;
  note?: string;
  tone?: "bad";
}) {
  return (
    <button type="button" onClick={to}>
      <span className="tv-grow">
        <b>{name}</b>
        {note && (
          <span className={tone === "bad" ? "dp-bad" : undefined}>{note}</span>
        )}
      </span>
      <span aria-hidden="true">›</span>
    </button>
  );
}

// ------------------------------------------------------------ places
const ORDER = [
  ...["dippers", "highpot", "hammers", "crusher", "smelter", "cutter"],
  ...["lungs", "hoist", "glass", "clock", "engine", "sluice"],
  ...["boiler", "spit", "lifts", "foundry"],
];
const works = (m: DeepMachine) =>
  m.runs ? "Runs" : m.shut ? "Shut" : m.worn >= 100 ? "Broken" : "Stands still";
export function Places({ v, id }: { v: Deep; id: string | null }) {
  const { s } = v;
  const p = s.places.find((x) => x.id === id);
  if (id === DOING)
    return (
      <>
        <Link onClick={() => v.open("places", null)}>All places</Link>
        <h2 className="tv-h2">How the city is doing</h2>
        <p>
          It lives by itself: its people work, buy, eat and move about without
          an agent or a language model. Code counts all of it.
        </p>
        <Doing doing={s.doing} />
      </>
    );
  if (p) return <Place key={p.id} p={p} v={v} />;
  const n = s.doing.now;
  const hot = ORDER.filter((x) => s.machines[x]);
  const rest = s.places.filter((x) => !s.machines[x.id]);
  const named = (x: string) => v.place(x);
  return (
    <>
      <p>{s.about}</p>
      <div className="tv-rows">
        <Row
          to={() => v.open("places", DOING)}
          name="How the city is doing"
          note={`${count(n.people)} people, ${n.open} of ${n.trading} businesses with a keeper, contentment ${n.content}%`}
        />
      </div>
      <Section
        title="The way of the lava"
        side={
          v.drawn && (
            <Button look="small" onClick={() => v.ride("lava")}>
              Follow it
            </Button>
          )
        }
      >
        <p>{s.sky}</p>
        <ol className="dp-way">
          {hot.map((x) => {
            const m = s.machines[x];
            return (
              <li key={x}>
                <button type="button" onClick={() => v.open("places", x)}>
                  <i
                    className={cx("dp-heat", !m.runs && "dp-cold")}
                    aria-hidden="true"
                  />
                  <b>{named(x)}</b>
                  <span className={m.runs ? undefined : "dp-bad"}>
                    {works(m)}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </Section>
      <Section title="What the seers expect">
        {s.coming.length ? (
          <dl className="dp-coming">
            {s.coming.map((x) => (
              <div key={x.in}>
                <dt>In {x.in === 1 ? "an hour" : `${x.in} hours`}</dt>
                <dd>{MOODS[x.is][0]}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <Note>They are not saying.</Note>
        )}
      </Section>
      <Section title="Ships">
        <Ships ships={s.ships} hour={s.hour} shut={s.mood === "closed"} />
      </Section>
      <Section title="The other places">
        <div className="tv-rows">
          {rest.map((x) => (
            <Row
              key={x.id}
              to={() => v.open("places", x.id)}
              name={x.name}
              note={x.now}
            />
          ))}
        </div>
      </Section>
    </>
  );
}
function Ships({
  ships,
  hour,
  shut,
}: {
  ships: DeepShip[];
  hour: number;
  shut: boolean;
}) {
  if (!ships.length) return <Note>None is expected.</Note>;
  return (
    <div className="tv-rows">
      {ships.slice(0, 6).map((x) => (
        <div key={x.id} className="tv-tied">
          <span className="tv-grow">
            <b>{x.name}</b>
            <span>
              Brings {x.brings}, takes {x.takes}.
            </span>
          </span>
          <span>
            {x.off
              ? "Turned back"
              : x.leaves <= hour
                ? "Gone"
                : x.lands <= hour
                  ? shut
                    ? "Cast off"
                    : "At the dock"
                  : deepClock(x.lands).split(", ")[1]}
          </span>
        </div>
      ))}
    </div>
  );
}
/** One contraption: what it does, how it stands, and what the city goes without while it stands still. */
function Machine({ m, name }: { m: DeepMachine; name: string }) {
  return (
    <Section title="The contraption">
      <dl className="dp-gauges">
        {(
          [
            ["Lava", m.heat, m.heat < 30],
            ["Wear", m.worn, m.worn > 70],
          ] as const
        ).map(([what, much, bad]) => (
          <div key={what}>
            <dt>{what}</dt>
            <dd>
              <i aria-hidden="true">
                <u
                  className={bad ? "dp-low" : undefined}
                  style={{ width: `${Math.max(0, Math.min(100, much))}%` }}
                />
              </i>
              {much}%
            </dd>
          </div>
        ))}
      </dl>
      <p>
        <b>Its job:</b> {sentence(m.job)}
      </p>
      {m.runs ? (
        <Note>
          If somebody shuts it, the city goes without that until it is opened
          again.
        </Note>
      ) : (
        <div className="dp-stopped" role="status">
          <b>
            {name}: {m.shut ? "shut" : "standing still"}
          </b>
          {m.why && <p>{sentence(cap(m.why))}</p>}
          <p>What stops with it: {sentence(m.job)}</p>
        </div>
      )}
    </Section>
  );
}
function Place({ p, v }: { p: DeepPlace; v: Deep }) {
  const { s } = v;
  const m = s.machines[p.id];
  const here = [
    ...s.people
      .filter((x) => x.at === p.id)
      .map((x) => ({ x, to: "people" as const, note: x.job })),
    ...s.visitors
      .filter((x) => x.at === p.id && x.id !== "you")
      .map((x) => ({ x, to: "visitors" as const, note: "Visitor" })),
  ];
  // The lists hold the newest of the whole city. What the place itself keeps may be older.
  const past = [
    ...new Map(
      [...p.past, ...s.record, ...s.news].map((r) => [r.id, r] as const),
    ).values(),
  ]
    .filter((r) => r.place === p.id && r.told && r.action !== "go")
    .sort((a, b) => b.hour - a.hour || b.id - a.id)
    .slice(0, 8);
  const you = s.visitors.find((x) => x.id === "you");
  return (
    <>
      <Link onClick={() => v.open("places", null)}>All places</Link>
      <h2 className="tv-h2">{p.name}</h2>
      <p>{p.what}</p>
      <p className="tv-now">{p.now}</p>
      <Show v={v} id={p.id} />
      {m && <Machine m={m} name={p.name} />}
      {p.actions.length > 0 && (
        <Section title="What you can do here">
          <Note>
            {v.tour
              ? "This is a recorded tour, so places can only be looked at."
              : `You carry: ${you?.carries.length ? you.carries.join(", ") : "nothing"}.`}
          </Note>
          <div className="tv-layers">
            {p.actions.map((a) => (
              <Do key={a.id} a={a} v={v} place={p.id} />
            ))}
          </div>
        </Section>
      )}
      {p.together.map((x) => (
        <Section key={x.id} title="Takes two">
          <div className="tv-layer tv-layer-o">
            <p>
              <strong>{x.name}.</strong> {x.what}
            </p>
          </div>
        </Section>
      ))}
      <Section title="Here now">
        {here.length ? (
          <div className="tv-rows">
            {here.map(({ x, to, note }) => (
              <Row
                key={x.id}
                to={() => v.open(to, x.id)}
                name={x.name}
                note={`${FOLK[x.folk]}. ${note}`}
              />
            ))}
          </div>
        ) : (
          <Note>Nobody you know by name.</Note>
        )}
      </Section>
      <Tied v={v} id={p.id} />
      <Section title="What happened here">
        {past.length ? <Events list={past} v={v} /> : <Note>Nothing yet.</Note>}
      </Section>
    </>
  );
}
/** By itself and from the inside, for those who don't press it in the drawing. */
function Show({ v, id }: { v: Deep; id: string }) {
  if (!v.drawn) return null;
  const now = v.alone === id;
  return (
    <div className="tv-row tv-wrap" role="group" aria-label="How to see it">
      <Button pressed={now && v.within} onClick={() => v.show(id, true)}>
        See Inside
      </Button>
      <Button pressed={now && !v.within} onClick={() => v.show(id, false)}>
        Exterior
      </Button>
    </div>
  );
}
/** Who owns, keeps, works in or lives in it, by the city's own books. */
function Tied({ v, id }: { v: Deep; id: string }) {
  const x = v.tied;
  if (x?.id !== id)
    return v.lost ? (
      <Note>The city didn't say who belongs to it. Trying again.</Note>
    ) : null;
  return (
    <Section title="Who belongs to it">
      <div className="tv-rows">
        {x.people.map((p) => {
          const on =
            v.floors.length > 1 &&
            v.floors.find((f) => f.people.includes(p.id));
          const words = (
            <span className="tv-grow">
              <b>{p.name}</b>
              <span>
                {FOLK[p.folk]}. {p.what}
                {!p.here && !/ now\.$/.test(p.what) && " Out now."}
                {on && ` ${on.name}.`}
              </span>
            </span>
          );
          const to = p.citizen
            ? () => v.open("people", p.id)
            : p.home && p.home !== id
              ? () => v.go(p.home!)
              : null;
          return to ? (
            <button key={p.id} type="button" onClick={to}>
              {words}
              <span>{TIES[p.tie]}</span>
            </button>
          ) : (
            <div key={p.id} className="tv-tied">
              {words}
              <span>{TIES[p.tie]}</span>
            </div>
          );
        })}
      </div>
      {!x.people.length && <Note>Nobody has a tie to it now.</Note>}
    </Section>
  );
}
function Do({ a, v, place }: { a: DeepAction; v: Deep; place: string }) {
  const [item, setItem] = useState(a.items[0] ?? "");
  // What can be had here changes, and what was chosen may be gone.
  const has = a.words || !a.items.length || a.items.includes(item);
  const now = has ? item : a.items[0];
  if (v.tour)
    return (
      <div className="tv-layer">
        <b>{a.name}</b>
        <p>{a.what}</p>
      </div>
    );
  return (
    <div className="tv-layer">
      <p>{a.what}</p>
      {a.items.length > 1 && (
        <SelectField
          label="Which one"
          value={now}
          onChange={setItem}
          options={a.items.map((x) => ({ id: x, name: cap(x) }))}
        />
      )}
      {a.words && (
        <TextField
          label="Your line"
          value={now}
          onChange={setItem}
          limit={160}
        />
      )}
      <Button
        busy={v.busy}
        disabled={a.words && !now.trim()}
        onClick={() =>
          void v
            .act(place, a.id, now)
            .then((ok) => ok && a.words && setItem(""))
        }
      >
        {a.name}
      </Button>
    </div>
  );
}

// ------------------------------------------------------------ houses
type Register = typeof import("../deep/register");
const MANY = 60;
const IS: Record<DeepBusiness["is"], string> = {
  home: "",
  open: "Open now.",
  closed: "Closed at this hour.",
  shut: "Shut. It waits for a new keeper.",
  broken: "Too worn to work in. It waits to be mended.",
  cold: "Cold: its lava or its shaft stands still, so nothing gets made.",
};
/** Every house has a name. The list comes with the drawing's plan of the city, so it is fetched on its own. */
export function Houses({
  v,
  id,
  words,
  look,
}: {
  v: Deep;
  id: string | null;
  words: string;
  look: (x: string) => void;
}) {
  const [r, setR] = useState<Register | "away" | null>(null);
  useEffect(() => {
    let gone = false;
    import("../deep/register").then(
      (x) => gone || setR(x),
      () => gone || setR("away"),
    );
    return () => {
      gone = true;
    };
  }, []);
  if (r === "away")
    return (
      <div role="alert">
        <p>The register of houses didn't load.</p>
        <Button onClick={() => location.reload()}>Load the page again</Button>
      </div>
    );
  if (!r) return <p role="status">Opening the register of houses.</p>;
  const row = (b: Building) => {
    const is = v.s.buildings[b.id]?.is;
    const off = is === "shut" || is === "cold" || is === "broken";
    return (
      <Row
        key={b.id}
        to={() => v.open("houses", b.id)}
        name={b.name}
        note={`${b.kind}${off ? `, ${is}` : ""}`}
      />
    );
  };
  const part = r.PARTS.find((x) => PART + x.id === id);
  if (part) {
    const list = r.BUILDINGS.filter((b) => b.part === part.id);
    return (
      <>
        <Link onClick={() => v.open("houses", null)}>All houses</Link>
        <h2 className="tv-h2">
          {part.name} <small>{list.length} houses</small>
        </h2>
        <div className="tv-rows">{list.map(row)}</div>
      </>
    );
  }
  const b = id ? r.BUILDING[id] : undefined;
  if (b) {
    const of = r.PARTS.find((x) => x.id === b.part)!;
    return (
      <>
        <Link onClick={() => v.open("houses", null)}>All houses</Link>
        <h2 className="tv-h2">
          {b.name} <small>{b.kind}</small>
        </h2>
        <p>{b.about}</p>
        <p className="tv-now">
          {b.where}. {b.floors === 1 ? "One floor" : `${b.floors} floors`},
          built by {FOLK[b.folk].toLowerCase()}s.
          {b.tap && " Lava from the trough beside it heats its hearth."}
        </p>
        <Show v={v} id={b.id} />
        <Tied v={v} id={b.id} />
        <Business b={b} v={v} work={(x) => r.BUILDING[x]?.name ?? v.place(x)} />
        <Section title="Close by">
          <div className="tv-rows">{r.nextTo(b).map(row)}</div>
        </Section>
        <Link onClick={() => v.open("houses", PART + of.id)}>
          More of: {of.name}
        </Link>
      </>
    );
  }
  const found = r.find(words);
  const want = r.plain(words);
  const places = want
    ? v.s.places.filter((p) =>
        want
          .split(" ")
          .every((x) => r.plain(`${p.name} ${p.what}`).includes(x)),
      )
    : [];
  const all = found.length + places.length;
  return (
    <>
      <p>
        {r.BUILDINGS.length} houses stand round the {v.s.places.length} places,
        and each has a name and a use. Pick one in the city, or find it here.
      </p>
      <TextField
        label="Find a house or a place"
        value={words}
        onChange={look}
        placeholder="A name, a trade, a people or a street"
      />
      {want ? (
        <>
          <p className="tv-note" role="status">
            {all === 0
              ? "Nothing by that name. Try a trade, such as baker."
              : `${all} found${found.length > MANY ? `, the first ${MANY} shown` : ""}.`}
          </p>
          <div className="tv-rows">
            {places.map((p) => (
              <Row
                key={p.id}
                to={() => v.open("places", p.id)}
                name={p.name}
                note="A place you can use"
              />
            ))}
            {found.slice(0, MANY).map(row)}
          </div>
        </>
      ) : (
        <Section title="By part of the city">
          <div className="tv-rows">
            {r.PARTS.map((x) => (
              <Row
                key={x.id}
                to={() => v.open("houses", PART + x.id)}
                name={x.name}
                note={`${r.BUILDINGS.filter((y) => y.part === x.id).length} houses`}
              />
            ))}
          </div>
        </Section>
      )}
      <Note>
        Each does its trade by itself, and the citizens buy there. You and the
        other visitors can use only the {v.s.places.length} places.
      </Note>
    </>
  );
}
/** What a house did, by the city's own books. */
function Business({
  b,
  v,
  work,
}: {
  b: Building;
  v: Deep;
  /** the name of where its people work */
  work: (id: string) => string;
}) {
  const x = v.s.buildings[b.id];
  if (!x) return null;
  const here = v.s.people.filter((p) => p.at === b.id);
  return (
    <Section title={x.is === "home" ? "Who lives here" : "Its business"}>
      {IS[x.is] && <p>{IS[x.is]}</p>}
      <dl className="tv-facts">
        <dt>{x.is === "home" ? "People" : "Runs it"}</dt>
        <dd>
          {x.people === 1 ? "1 person" : `${x.people} people`}
          {x.hands > 0 &&
            `, and ${x.hands === 1 ? "1 household works" : `${x.hands} households work`} here`}
        </dd>
        {x.job && (
          <>
            <dt>Work at</dt>
            <dd>
              <Link onClick={() => v.go(x.job)}>{work(x.job)}</Link>
            </dd>
          </>
        )}
        {x.stock && (
          <>
            <dt>In stock</dt>
            <dd>{cap(x.stock)}</dd>
          </>
        )}
        <dt>Snippbits</dt>
        <dd>{count(x.coin)}</dd>
        <dt>Today</dt>
        <dd>{x.today}</dd>
        {x.before && (
          <>
            <dt>Yesterday</dt>
            <dd>{x.before}</dd>
          </>
        )}
        <dt>Wear</dt>
        <dd>{x.worn}%</dd>
      </dl>
      {here.length > 0 && (
        <div className="tv-rows">
          {here.map((p) => (
            <Row
              key={p.id}
              to={() => v.open("people", p.id)}
              name={p.name}
              note="Is here now"
            />
          ))}
        </div>
      )}
    </Section>
  );
}

// ------------------------------------------------------------ citizens
export function People({ v, id }: { v: Deep; id: string | null }) {
  const p = v.s.people.find((x) => x.id === id);
  if (p) return <Person key={p.id} p={p} v={v} />;
  return (
    <>
      <p>
        They live down here and aren't your agents. Each has a job, a history
        and a way of speaking of their own.
      </p>
      <div className="tv-rows">
        {v.s.people.map((x) => (
          <Row
            key={x.id}
            to={() => v.open("people", x.id)}
            name={x.name}
            note={`${FOLK[x.folk]}. ${x.job}, at ${v.place(x.at)}`}
          />
        ))}
      </div>
    </>
  );
}
function Person({ p, v }: { p: DeepPerson; v: Deep }) {
  const talks = v.s.talks.filter((t) => t.a === p.id || t.b === p.id);
  const did = v.s.news
    .filter(
      (r) =>
        r.told &&
        r.action !== "go" &&
        r.who.includes(p.id) &&
        Math.floor(r.hour / 24) === Math.floor(v.s.hour / 24),
    )
    .slice(0, 12);
  return (
    <>
      <Link onClick={() => v.open("people", null)}>All citizens</Link>
      <h2 className="tv-h2">
        {p.name}{" "}
        <small>
          {FOLK[p.folk]}, {p.job}
        </small>
      </h2>
      <p className="tv-now">
        At <Link onClick={() => v.go(p.at)}>{v.place(p.at)}</Link>, carrying{" "}
        {p.carries.join(", ") || "nothing"}.
      </p>
      <dl className="tv-facts">
        <dt>Is</dt>
        <dd>{p.traits}</dd>
        <dt>Before</dt>
        <dd>{p.history}</dd>
        {p.hides && (
          <>
            <dt>Hides</dt>
            <dd>{p.hides}</dd>
          </>
        )}
        <dt>Wants</dt>
        <dd>{p.drive}</dd>
        <dt>Good at</dt>
        <dd>{p.skills}</dd>
        <dt>Works</dt>
        <dd>
          {v.place(p.work)}, {p.start}:00 to {p.end}:00
        </dd>
      </dl>
      <Section title="Today">
        {did.length ? (
          <Events list={did} v={v} />
        ) : (
          <Note>Nothing yet today.</Note>
        )}
      </Section>
      <Section title="Talks">
        {talks.length ? (
          talks.map((t) => <Talk key={t.id} t={t} v={v} />)
        ) : (
          <Note>Nobody has talked with {p.name.split(" ")[0]} yet.</Note>
        )}
      </Section>
    </>
  );
}
function Talk({ t, v }: { t: DeepTalk; v: Deep }) {
  const guest = (id: string) => v.s.visitors.some((x) => x.id === id);
  return (
    <div className="tv-card">
      <div className="tv-row">
        <span className="tv-grow tv-mute">
          {deepClock(t.hour)}, {v.place(t.place)}
        </span>
        {v.drawn && (
          <Button look="small" onClick={() => v.play(t)}>
            Play in the city
          </Button>
        )}
      </div>
      <div className="tv-talk tv-long">
        {t.lines.map((l, i) => (
          <p key={i} className={guest(l.who) ? "tv-agent" : undefined}>
            <strong>{v.names(l.who).split(" ")[0]}:</strong> {l.text}
            {!!l.stock && <span className="tv-mute"> (a set answer)</span>}
          </p>
        ))}
      </div>
    </div>
  );
}

// ------------------------------------------------------------ visitors
export function Visitors({ v, id }: { v: Deep; id: string | null }) {
  const all = v.s.visitors.filter((x) => x.id !== "you");
  const a = all.find((x) => x.id === id);
  if (a) return <Visitor key={a.id} a={a} v={v} />;
  return (
    <>
      <p>
        They come down by ship or over a bridge. Whoever visits can use the
        places, carries what they were given, and pays their debts, or not.
      </p>
      {all.length ? (
        <div className="tv-rows">
          {all.map((x) => (
            <Row
              key={x.id}
              to={() => v.open("visitors", x.id)}
              name={x.name}
              note={`${FOLK[x.folk]}, at ${v.place(x.at)}`}
            />
          ))}
        </div>
      ) : (
        <Note>Nobody is visiting now.</Note>
      )}
    </>
  );
}
function Visitor({ a, v }: { a: DeepVisitor; v: Deep }) {
  const talks = v.s.talks.filter((t) => t.a === a.id || t.b === a.id);
  const did = v.s.record.filter(
    (r) => r.told && r.action !== "go" && r.who.includes(a.id),
  );
  return (
    <>
      <Link onClick={() => v.open("visitors", null)}>All visitors</Link>
      <h2 className="tv-h2">
        {a.name} <small>{FOLK[a.folk]}, visiting</small>
      </h2>
      <p className="tv-now">
        At <Link onClick={() => v.go(a.at)}>{v.place(a.at)}</Link>, carrying{" "}
        {a.carries.join(", ") || "nothing"}
        {a.owes > 0 && `, and owes ${count(a.owes)} snippbits`}.
      </p>
      <Section title="What they did">
        {did.length ? (
          <Events list={did.slice(0, 12)} v={v} />
        ) : (
          <Note>Nothing yet.</Note>
        )}
      </Section>
      <Section title="Talks">
        {talks.length ? (
          talks.map((t) => <Talk key={t.id} t={t} v={v} />)
        ) : (
          <Note>None yet.</Note>
        )}
      </Section>
    </>
  );
}

// ------------------------------------------------------------ news
export function News({ v, reset }: { v: Deep; reset: () => void }) {
  const [whose, setWhose] = useState<"city" | "visitors">("city");
  const [sure, setSure] = useState(false);
  const list = (whose === "city" ? v.s.news : v.s.record).filter(
    (r) => r.told && r.action !== "go",
  );
  return (
    <>
      <div className="tv-row" role="group" aria-label="Whose news">
        <Button pressed={whose === "city"} onClick={() => setWhose("city")}>
          The city
        </Button>
        <Button
          pressed={whose === "visitors"}
          onClick={() => setWhose("visitors")}
        >
          You and visitors
        </Button>
      </div>
      <p>
        {whose === "city"
          ? "What the city did without anybody asking it to, the newest first."
          : "What visitors did, written down as it happened, the newest first. Numbers show what it changed."}
      </p>
      {list.length ? (
        <Events list={list.slice(0, 120)} v={v} />
      ) : (
        <Note>Nothing has happened yet.</Note>
      )}
      {!v.tour && (
        <Section title="This trial copy">
          <Note>
            Undo everything you did here. The city goes back to how it was
            recorded.
          </Note>
          {sure ? (
            <div className="tv-row" role="group" aria-label="Are you sure?">
              <Button
                look="danger"
                busy={v.busy}
                onClick={() => {
                  setSure(false);
                  reset();
                }}
              >
                Yes, erase what I did
              </Button>
              <Button onClick={() => setSure(false)}>Keep it</Button>
            </div>
          ) : (
            <Button onClick={() => setSure(true)} busy={v.busy}>
              Put the city back
            </Button>
          )}
        </Section>
      )}
    </>
  );
}
function Events({ list, v }: { list: DeepEvent[]; v: Deep }) {
  const joint = (r: DeepEvent) =>
    v.s.places.some((p) => p.together.some((t) => t.id === r.action));
  return (
    <div className="tv-layers">
      {list.map((r) => (
        <div key={r.id} className={cx("tv-layer", joint(r) && "tv-layer-o")}>
          <b>
            {deepClock(r.hour)}, {v.place(r.place)}
          </b>
          <p>{r.told}</p>
          {(r.changes.length > 0 || joint(r)) && (
            <div className="tv-pills">
              {joint(r) && <Pill tone="amber">Together</Pill>}
              {r.changes.map(([k, a, b]) => (
                <Pill key={k}>
                  {k}: {a} to {b}
                </Pill>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
