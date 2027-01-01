/** How the underground city is doing: its numbers now, and a line for each over the days it has lived. */
import { useId, useState } from "react";
import type { DeepDay, DeepDoing } from "../deep/types";
import { Note, Section } from "./ui";

type Key = keyof DeepDay;
interface Row {
  key: Key;
  name: string;
  unit?: string;
  of?: Key;
}
const ROWS: Row[] = [
  { key: "lava", name: "Lava caught", unit: "%" },
  { key: "air", name: "Air", unit: "%" },
  { key: "content", name: "Contentment", unit: "%" },
  { key: "people", name: "People living here" },
  { key: "busy", name: "Businesses that did something", of: "trading" },
  { key: "coin", name: "Snippbits in the city" },
  { key: "ore", name: "Ore in store" },
  { key: "metal", name: "Metal in store" },
  { key: "goods", name: "Goods on the shelves" },
  { key: "food", name: "Food in store" },
];
const MOST = 60; // days drawn
export const count = (n: number) => n.toLocaleString("en-US");
const words = (d: DeepDay, { key, of, unit = "" }: Row) =>
  `${count(d[key])}${of ? ` of ${count(d[of])}` : ""}${unit}`;

/** Bars stand on nothing, so half as high is half as much. One day is one bar. */
function Bars({ days, row }: { days: DeepDay[]; row: Row }) {
  const [at, setAt] = useState<number | null>(null);
  const [W, H] = [320, 40];
  const top = Math.max(1, ...days.map((d) => d[row.key]));
  const last = days.length - 1;
  // The city may have been put back since: then there are fewer days than there were.
  const on = Math.min(at ?? last, last);
  const d = days[on];
  const step = W / days.length;
  const move = (by: number) => setAt(Math.max(0, Math.min(last, on + by)));
  return (
    <figure className="dp-bars">
      <figcaption>
        <span className="tv-grow">{row.name}</span>
        <b>{words(d, row)}</b>
        <span className="tv-mute">day {d.day}</span>
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        role="slider"
        tabIndex={0}
        aria-label={`${row.name}, day by day`}
        aria-valuemin={days[0].day}
        aria-valuemax={days[last].day}
        aria-valuenow={d.day}
        aria-valuetext={`Day ${d.day}: ${words(d, row)}`}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const part = r.width ? (e.clientX - r.left) / r.width : 1;
          setAt(Math.max(0, Math.min(last, Math.floor(part * days.length))));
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
        {days.map((p, i) => {
          const high = Math.max(1, (p[row.key] / top) * (H - 2));
          return (
            <rect
              key={p.day}
              x={i * step + step * 0.1}
              width={step * 0.8}
              y={H - high}
              height={high}
              className={i === on ? "dp-bar-on" : undefined}
            />
          );
        })}
      </svg>
    </figure>
  );
}

export function Doing({ doing }: { doing: DeepDoing }) {
  const id = useId();
  const days = doing.days.slice(-MOST);
  const n = doing.now;
  return (
    <>
      <dl className="dp-sums">
        {(
          [
            ["People", count(n.people)],
            ["Keepers", `${n.open} of ${n.trading}`],
            ["Lava caught", `${n.lava}%`],
            ["Air", `${n.air}%`],
            ["Contentment", `${n.content}%`],
            ["Snippbits", count(n.coin)],
            ["In the chest", count(n.chest)],
            ["Metal", count(n.metal)],
            ["Food", count(n.food)],
          ] as const
        ).map(([what, much]) => (
          <div key={what}>
            <dt>{what}</dt>
            <dd>{much}</dd>
          </div>
        ))}
      </dl>
      <Section title="Day by day">
        {days.length < 2 ? (
          <Note>
            Bars for each number appear once the city has lived two days by
            itself.
          </Note>
        ) : (
          <>
            {ROWS.map((r) => (
              <Bars key={r.key} days={days} row={r} />
            ))}
            <details className="tv-table">
              <summary>The same as a table</summary>
              <div className="tv-wide" tabIndex={0} aria-labelledby={id}>
                <table>
                  <caption id={id}>Each day at its end</caption>
                  <thead>
                    <tr>
                      <th scope="col">Day</th>
                      {ROWS.map((r) => (
                        <th scope="col" key={r.key}>
                          {r.name}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {[...days].reverse().map((d) => (
                      <tr key={d.day}>
                        <th scope="row">{d.day}</th>
                        {ROWS.map((r) => (
                          <td key={r.key}>{words(d, r)}</td>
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
    </>
  );
}
