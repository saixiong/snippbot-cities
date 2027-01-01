/**
 * What the panel shows: the five tabs, the page of a building or place, and the page of a person. The order and the words
 * are the same in every city; what stands in them is the city's `Content`, which is data. See types.ts.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Button,
  cx,
  Link,
  Note,
  Pill,
  Section,
  SelectField,
  TextField,
} from "../react/ui";
import { Lines } from "./lines";
import type {
  Act,
  Block,
  Content,
  Event,
  PersonPage,
  PlacePage,
  Ref,
  Row,
  Tab,
  Talk,
  Use,
} from "./types";
import { clock } from "./words";

export const TABS: [Tab, string][] = [
  ["places", "Places"],
  ["people", "People"],
  ["city", "City"],
  ["news", "News"],
  ["chat", "Chat"],
];
/** What the panel stands at. `id`: a place, a person, or with `part` a part of the city; null: the tab's first page. */
export interface Page {
  tab: Tab;
  id: string | null;
  part?: boolean;
}
/** So many of what was found are listed. */
const MANY = 60;
const WAITS: [number, string][] = [
  [1, "1 hour"],
  [6, "6 hours"],
  [24, "1 day"],
];

export interface PagesProps<S, I> {
  content: Content<S, I>;
  s: S;
  inside: I | null;
  page: Page;
  use: Use;
  /** a recording: one can look, but not do anything */
  tour: boolean;
  /** the building that is open in the picture */
  open: string;
  /** false: it has no rooms, so there is nothing to go into */
  hasInside(id: string): boolean;
  /** who is in the place couldn't be asked */
  lost: boolean;
  words: string;
  look(words: string): void;
  act(place: string, act: string, words: string): Promise<boolean>;
  wait?(hours: number): void;
  reset?(): void;
}
export function Pages<S, I>(p: PagesProps<S, I>) {
  const { content: c, s, page, use } = p;
  if (page.tab === "places") {
    if (page.id && page.part) {
      const part = c.part?.(s, page.id);
      if (part)
        return (
          <>
            <Up to="places" use={use} />
            <h2 className="tv-h2">{part.name}</h2>
            {part.note && <p>{part.note}</p>}
            <Rows rows={part.rows} use={use} />
          </>
        );
    } else if (page.id) {
      const place = c.place(s, page.id, p.inside);
      if (place) return <Place {...p} key={page.id} place={place} />;
    }
    return <Places {...p} />;
  }
  if (page.tab === "people") {
    const who = page.id && c.person(s, page.id);
    if (who) return <Person who={who} use={use} />;
    return <Blocks blocks={c.people(s)} use={use} />;
  }
  if (page.tab === "city")
    return (
      <>
        <Blocks blocks={c.city(s, use)} use={use} />
        {p.wait && !p.tour && (
          <Section title="Let time pass">
            <div className="tv-row tv-wrap">
              {WAITS.map(([n, name]) => (
                <Button key={n} busy={use.busy} onClick={() => p.wait!(n)}>
                  {name}
                </Button>
              ))}
            </div>
          </Section>
        )}
      </>
    );
  return <News {...p} />;
}

const Up = ({ to, use }: { to: "places" | "people"; use: Use }) => (
  <Link onClick={() => use.go({ to: "tab", id: to })}>
    {to === "places" ? "All places" : "All people"}
  </Link>
);

// ------------------------------------------------------------ places
function Places<S, I>({ content: c, s, use, words, look }: PagesProps<S, I>) {
  const want = words.trim();
  const found = want ? c.find(s, want) : [];
  const { about, blocks } = c.places(s);
  return (
    <>
      <p>{about}</p>
      <TextField
        label="Find a place or a building"
        value={words}
        onChange={look}
        placeholder="A name, a trade or a street"
      />
      {want ? (
        <>
          <p className="tv-note" role="status">
            {found.length === 0
              ? `Nothing by that name. Try ${c.tryWords}.`
              : `${found.length} found${found.length > MANY ? `, the first ${MANY} shown` : ""}.`}
          </p>
          <Rows rows={found.slice(0, MANY)} use={use} />
        </>
      ) : (
        <Blocks blocks={blocks} use={use} />
      )}
    </>
  );
}
function Place<S, I>(p: PagesProps<S, I> & { place: PlacePage }) {
  const { place: x, use } = p;
  return (
    <>
      <Up to="places" use={use} />
      <h2 className="tv-h2">
        {x.name} {x.kind && <small>{x.kind}</small>}
      </h2>
      {x.about && <p>{x.about}</p>}
      {x.where && <p className="cv-soft">{x.where}</p>}
      {x.now && <p className="cv-now">{x.now}</p>}
      {use.drawn && p.open !== x.id && (
        <Button look="main" onClick={() => use.go({ to: "place", id: x.id })}>
          {p.hasInside(x.id) ? "See Inside" : "Exterior"}
        </Button>
      )}
      {!!x.acts?.length && (
        <Section title="What you can do here">
          {p.tour ? (
            <Note>
              This is a recorded tour, so places can only be looked at.
            </Note>
          ) : (
            x.carry !== undefined && <Note>{x.carry}</Note>
          )}
          <div className="cv-cards">
            {x.acts.map((a) => (
              <Do
                key={a.id}
                a={a}
                tour={p.tour}
                busy={use.busy}
                act={(words) => p.act(x.id, a.id, words)}
              />
            ))}
          </div>
        </Section>
      )}
      <Blocks blocks={x.own ?? []} use={use} />
      {(x.people || p.lost) && (
        <Section title="Who is here">
          {x.people?.length ? (
            <Rows rows={x.people} use={use} />
          ) : (
            // (somebody is there, only not by name: then `more` says so)
            (p.lost || !x.more) && (
              <Note>
                {p.lost
                  ? "The city didn't say who is here. Trying again."
                  : "Nobody right now."}
              </Note>
            )
          )}
          {x.more && <Note>{x.more}</Note>}
        </Section>
      )}
      {x.past && (
        <Section title="What happened here">
          {x.past.length ? (
            <Events list={x.past} use={use} />
          ) : (
            <Note>Nothing yet.</Note>
          )}
        </Section>
      )}
      {!!x.near?.length && (
        <Section title="Close by">
          <Rows rows={x.near} use={use} />
        </Section>
      )}
      {x.part && (
        <Link onClick={() => use.go({ to: "part", id: x.part!.id })}>
          More of: {x.part.name}
        </Link>
      )}
    </>
  );
}
/** Something one can do. What goes with it is chosen or typed right here, never in a box of the browser's. */
function Do({
  a,
  tour,
  busy,
  act,
}: {
  a: Act;
  tour: boolean;
  busy: boolean;
  act(words: string): Promise<boolean>;
}) {
  const [item, setItem] = useState(a.items?.[0] ?? "");
  // What was chosen may be gone when the city has moved on.
  const one = a.items && !a.items.includes(item) ? (a.items[0] ?? "") : item;
  if (tour)
    return (
      <div className="cv-card">
        <b>{a.name}</b>
        <p>{a.what}</p>
      </div>
    );
  return (
    <div className="cv-card">
      <p>{a.what}</p>
      {!!a.items && a.items.length > 1 && (
        <SelectField
          label="Which one"
          value={one}
          onChange={setItem}
          options={a.items.map((x) => ({
            id: x,
            name: x[0].toUpperCase() + x.slice(1),
          }))}
        />
      )}
      {a.words && (
        <TextField
          label="Your words"
          value={item}
          onChange={setItem}
          limit={160}
        />
      )}
      <Button
        busy={busy}
        disabled={a.words && !item.trim()}
        onClick={() =>
          void act(a.words ? item.trim() : one).then(
            (ok) => ok && a.words && setItem(""),
          )
        }
      >
        {a.name}
      </Button>
    </div>
  );
}

// ------------------------------------------------------------ people
function Person({ who: x, use }: { who: PersonPage; use: Use }) {
  return (
    <>
      <Up to="people" use={use} />
      <h2 className="tv-h2">
        {x.name} {x.kind && <small>{x.kind}</small>}
      </h2>
      {x.now && <p className="cv-now">{x.now}</p>}
      {!!x.places?.length && <Rows rows={x.places} use={use} />}
      {x.facts.length > 0 && <Facts facts={x.facts} />}
      <Blocks blocks={x.blocks ?? []} use={use} />
      {x.past && (
        <Section title="Today">
          {x.past.length ? (
            <Events list={x.past} use={use} />
          ) : (
            <Note>Nothing yet today.</Note>
          )}
        </Section>
      )}
    </>
  );
}

// ------------------------------------------------------------ news
function News<S, I>({ content: c, s, use, tour, reset }: PagesProps<S, I>) {
  const [whose, setWhose] = useState<"city" | "you">("city");
  const [sure, setSure] = useState(false);
  // The buttons take each other's place, so the focus goes along: to the question, and back to where it was asked.
  const ask = useRef<HTMLDivElement>(null);
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current !== sure)
      (sure ? ask.current : ask.current?.querySelector("button"))?.focus();
    asked.current = sure;
  }, [sure]);
  const list = c.news(s)[whose];
  return (
    <>
      <div className="tv-row" role="group" aria-label="Whose news">
        <Button pressed={whose === "city"} onClick={() => setWhose("city")}>
          The city by itself
        </Button>
        <Button pressed={whose === "you"} onClick={() => setWhose("you")}>
          You and visitors
        </Button>
      </div>
      {list.length ? (
        <Events list={list} use={use} />
      ) : (
        <Note>
          {whose === "you"
            ? "You haven't done anything here yet. Open a place to see what you can do there."
            : "Nothing has happened yet."}
        </Note>
      )}
      {reset && !tour && (
        <Section title="Begin again">
          <Note>
            Puts the city back to how it was in the beginning. What you did here
            is gone then.
          </Note>
          <div
            ref={ask}
            className="tv-row"
            role={sure ? "group" : undefined}
            aria-label={sure ? "Are you sure?" : undefined}
            tabIndex={-1}
          >
            {sure ? (
              <>
                <Button
                  look="danger"
                  busy={use.busy}
                  onClick={() => {
                    setSure(false);
                    reset();
                  }}
                >
                  Yes, erase what I did
                </Button>
                <Button onClick={() => setSure(false)}>Keep it</Button>
              </>
            ) : (
              <Button onClick={() => setSure(true)} busy={use.busy}>
                Put the city back
              </Button>
            )}
          </div>
        </Section>
      )}
    </>
  );
}

// ------------------------------------------------------------ what pages are made of
export function Blocks({ blocks, use }: { blocks: Block[]; use: Use }) {
  return blocks.map((b) => {
    const none =
      b.empty !== undefined &&
      ![b.rows, b.events, b.talks, b.stats, b.facts].some((x) => x?.length) &&
      !b.text &&
      !b.lines &&
      !b.body;
    const all: ReactNode = (
      <>
        {b.text && <p>{b.text}</p>}
        {!!b.stats?.length && (
          <div className="cv-stats">
            {b.stats.map(([v, name]) => (
              <div key={name}>
                <b>{v}</b>
                <span>{name}</span>
              </div>
            ))}
          </div>
        )}
        {!!b.facts?.length && <Facts facts={b.facts} />}
        {b.lines && <Lines {...b.lines} />}
        {!!b.rows?.length && <Rows rows={b.rows} use={use} />}
        {!!b.events?.length && <Events list={b.events} use={use} />}
        {b.talks?.map((t) => (
          <Said key={t.id} t={t} use={use} />
        ))}
        {b.body}
        {none && <Note>{b.empty}</Note>}
        {b.note && <Note>{b.note}</Note>}
      </>
    );
    return b.folded ? (
      <details key={b.key} className="cv-fold">
        <summary>{b.title}</summary>
        {all}
      </details>
    ) : (
      <Section key={b.key} title={b.title}>
        {all}
      </Section>
    );
  });
}
const Facts = ({ facts }: { facts: [string, ReactNode][] }) => (
  <dl className="cv-facts">
    {facts.map(([name, v]) => (
      <div key={name}>
        <dt>{name}</dt>
        <dd>{v}</dd>
      </div>
    ))}
  </dl>
);
/** Whether there is something to show: nought is. */
const given = (x: ReactNode) => !!x || x === 0;
/** Names to press. A name of a building opens it, as a press on the building does. */
export function Rows({ rows, use }: { rows: Row[]; use: Use }) {
  return (
    <ul className="cv-rows">
      {rows.map((r) => {
        const words = (
          <>
            <span className="tv-grow">
              <b>{r.name}</b>
              {given(r.line) && <span>{r.line}</span>}
            </span>
            {given(r.side) && <span className="cv-side">{r.side}</span>}
          </>
        );
        const to: Ref | undefined = r.go;
        return (
          <li key={r.key}>
            {to ? (
              <button type="button" title={r.title} onClick={() => use.go(to)}>
                {words}
              </button>
            ) : (
              <div title={r.title}>{words}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
export function Events({ list, use }: { list: Event[]; use: Use }) {
  return (
    <div className="cv-cards">
      {list.map((e) => (
        <div key={e.id} className={cx("cv-card", e.mark && "cv-card-on")}>
          <p className="cv-when">
            <time>{clock(e.hour)}</time>
            {e.place && (
              <Link onClick={() => use.go({ to: "place", id: e.place!.id })}>
                {e.place.name}
              </Link>
            )}
            {e.who?.map((w, i) =>
              w.id ? (
                <Link
                  key={i}
                  onClick={() => use.go({ to: "person", id: w.id! })}
                >
                  {w.name}
                </Link>
              ) : (
                <span key={i}>{w.name}</span>
              ),
            )}
          </p>
          <p>{e.text}</p>
          {(e.mark || !!e.changes?.length) && (
            <div className="cv-pills">
              {e.mark && <Pill tone="teal">{e.mark}</Pill>}
              {e.changes?.map((x) => (
                <Pill key={x}>{x}</Pill>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
function Said({ t, use }: { t: Talk; use: Use }) {
  return (
    <div className="cv-card">
      <div className="tv-row">
        <span className="tv-grow cv-soft">
          {clock(t.hour)}, {t.place.name}
        </span>
        {use.drawn && use.play && (
          <Button look="small" onClick={() => use.play!(t.place.id, t.lines)}>
            Play in the city
          </Button>
        )}
      </div>
      {t.lines.map((l, i) => (
        <p key={i} className={l.agent ? "cv-agent" : undefined}>
          <strong>{l.name.split(" ")[0]}:</strong> {l.text}
          {l.note && <span className="cv-soft"> ({l.note})</span>}
        </p>
      ))}
    </div>
  );
}
