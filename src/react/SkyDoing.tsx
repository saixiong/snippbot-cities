/** How the floating city is doing: its numbers now, and a line for each over the days it has lived. */
import { useId, useState } from "react";
import type { SkyDay, SkyDoing } from "../sky/types";
import { Note, Section } from "./ui";

type Key = keyof SkyDay;
const LINES: { key: Key; name: string; unit?: string; of?: Key }[] = [
  { key: "people", name: "People living here" },
  { key: "busy", name: "Businesses that did something", of: "trading" },
  { key: "silver", name: "Snippbits in the city" },
  { key: "content", name: "Contentment", unit: "%" },
  { key: "goods", name: "Goods on the shelves" },
  { key: "meals", name: "Meals sold in a day" },
  { key: "food", name: "Crates of food in store" },
  { key: "oil", name: "Lamp oil in store" },
];
const MOST = 60; // days drawn
export const count = (n: number) => n.toLocaleString("en-US");

/** The scale starts at nothing, so half as high is half as much. */
function Line({
  days,
  k,
  name,
  unit = "",
  of,
}: {
  days: SkyDay[];
  k: Key;
  name: string;
  unit?: string;
  of?: Key;
}) {
  const [at, setAt] = useState<number | null>(null);
  const [W, H] = [320, 54];
  const top = Math.max(1, ...days.map((d) => d[k]));
  const x = (i: number) => 5 + (i / (days.length - 1)) * (W - 10);
  const y = (n: number) => H - 3 - (n / top) * (H - 9);
  const last = days.length - 1;
  // The city may have been put back since: then there are fewer days than there were.
  const on = Math.min(at ?? last, last);
  const d = days[on];
  const value = `${count(d[k])}${of ? ` of ${count(d[of])}` : ""}${unit}`;
  const move = (by: number) => setAt(Math.max(0, Math.min(last, on + by)));
  return (
    <figure className="tv-line">
      <figcaption>
        <span className="tv-grow">{name}</span>
        <b>{value}</b>
        <span className="tv-mute">day {d.day}</span>
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        role="slider"
        tabIndex={0}
        aria-label={`${name}, day by day`}
        aria-valuemin={days[0].day}
        aria-valuemax={days[last].day}
        aria-valuenow={d.day}
        aria-valuetext={`Day ${d.day}: ${value}`}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const part = r.width ? (e.clientX - r.left) / r.width : 1;
          setAt(Math.max(0, Math.min(last, Math.round(part * last))));
        }}
        onPointerLeave={() => setAt(null)}
        onBlur={() => setAt(null)}
        onKeyDown={(e) => {
          const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
          if (!by) return;
          e.preventDefault();
          move(by);
        }}
      >
        <line x1="0" x2={W} y1={H - 2.5} y2={H - 2.5} className="tv-base" />
        {at !== null && (
          <line x1={x(on)} x2={x(on)} y1="0" y2={H - 3} className="tv-cross" />
        )}
        <polyline
          points={days.map((p, i) => `${x(i)},${y(p[k])}`).join(" ")}
          className="tv-trace"
        />
        {/* A round dot, also where the picture is stretched. */}
        <line
          x1={x(on)}
          x2={x(on)}
          y1={y(d[k])}
          y2={y(d[k])}
          className="tv-dot"
        />
      </svg>
    </figure>
  );
}

export function Doing({ doing }: { doing: SkyDoing }) {
  const id = useId();
  const days = doing.days.slice(-MOST);
  const n = doing.now;
  const built = Object.entries(doing.built);
  return (
    <>
      <div className="tv-stats">
        <div>
          <b>{count(n.people)}</b>
          <span>People</span>
        </div>
        <div>
          <b>
            {n.open}/{n.trading}
          </b>
          <span>Businesses with a keeper</span>
        </div>
        <div>
          <b>{count(n.silver)}</b>
          <span>Snippbits</span>
        </div>
        <div>
          <b>{n.content}%</b>
          <span>Contentment</span>
        </div>
        <div>
          <b>
            {n.food}/{doing.rooms.food}
          </b>
          <span>Crates of food</span>
        </div>
        <div>
          <b>{count(n.chest)}</b>
          <span>In the city's chest</span>
        </div>
      </div>
      <Section title="Day by day">
        {days.length < 2 ? (
          <Note>
            A line for each number appears once the city has lived two days by
            itself.
          </Note>
        ) : (
          <>
            {LINES.map((l) => (
              <Line
                key={l.key}
                days={days}
                k={l.key}
                name={l.name}
                unit={l.unit}
                of={l.of}
              />
            ))}
            <details className="tv-table">
              <summary>The same as a table</summary>
              <div className="tv-wide" tabIndex={0} aria-labelledby={id}>
                <table>
                  <caption id={id}>Each day at its end</caption>
                  <thead>
                    <tr>
                      <th scope="col">Day</th>
                      {LINES.map((l) => (
                        <th scope="col" key={l.key}>
                          {l.name}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {[...days].reverse().map((d) => (
                      <tr key={d.day}>
                        <th scope="row">{d.day}</th>
                        {LINES.map((l) => (
                          <td key={l.key}>
                            {count(d[l.key])}
                            {l.of && ` of ${count(d[l.of])}`}
                            {l.unit}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </>
        )}
      </Section>
      <Section title="What the city built">
        {built.length ? (
          <ul className="tv-plain">
            {built.map(([what, times]) => (
              <li key={what}>
                {what[0].toUpperCase() + what.slice(1)}
                {times > 1 && `, ${times} times`}
              </li>
            ))}
          </ul>
        ) : (
          <Note>Nothing new yet.</Note>
        )}
        {doing.building && <Note>Being built now: {doing.building}.</Note>}
      </Section>
    </>
  );
}
