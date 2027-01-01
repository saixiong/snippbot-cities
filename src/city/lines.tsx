/** Numbers of the city over the days it has lived: a line for each, and the same as a table. */
import { useId, useState } from "react";
import { Note } from "../react/ui";
import type { Line } from "./types";

const MOST = 60; // days drawn
const said = (n: number) => n.toLocaleString("en-US");
const at = (l: Line, i: number) =>
  `${said(l.values[i])}${l.of ? ` of ${said(l.of[i])}` : ""}${l.unit ?? ""}`;

export function Lines({ days: all, lines }: { days: number[]; lines: Line[] }) {
  const id = useId();
  if (all.length < 2)
    return (
      <Note>
        A line for each number appears once the city has lived two days by
        itself.
      </Note>
    );
  const from = Math.max(0, all.length - MOST);
  const days = all.slice(from);
  const cut = lines.map((l) => ({
    ...l,
    values: l.values.slice(from),
    of: l.of?.slice(from),
  }));
  return (
    <>
      {cut.map((l) => (
        <One key={l.name} days={days} l={l} />
      ))}
      <details className="cv-fold">
        <summary>The same as a table</summary>
        <div className="cv-wide" tabIndex={0} aria-labelledby={id}>
          <table>
            <caption id={id}>Each day at its end</caption>
            <thead>
              <tr>
                <th scope="col">Day</th>
                {cut.map((l) => (
                  <th scope="col" key={l.name}>
                    {l.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {days
                .map((d, i) => (
                  <tr key={d}>
                    <th scope="row">{d}</th>
                    {cut.map((l) => (
                      <td key={l.name}>{at(l, i)}</td>
                    ))}
                  </tr>
                ))
                .reverse()}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}
/** The scale starts at nothing, so half as high is half as much. */
function One({ days, l }: { days: number[]; l: Line }) {
  const [here, setHere] = useState<number | null>(null);
  const [W, H] = [320, 54];
  const top = Math.max(1, ...l.values);
  const last = days.length - 1;
  const x = (i: number) => 5 + (i / last) * (W - 10);
  const y = (n: number) => H - 3 - (n / top) * (H - 9);
  // The city may have been put back since: then there are fewer days than there were.
  const on = Math.min(here ?? last, last);
  const value = at(l, on);
  return (
    <figure className="cv-line">
      <figcaption>
        <span className="tv-grow">{l.name}</span>
        <b>{value}</b>
        <span className="cv-soft">day {days[on]}</span>
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        role="slider"
        tabIndex={0}
        aria-label={`${l.name}, day by day`}
        aria-valuemin={days[0]}
        aria-valuemax={days[last]}
        aria-valuenow={days[on]}
        aria-valuetext={`Day ${days[on]}: ${value}`}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const part = r.width ? (e.clientX - r.left) / r.width : 1;
          setHere(Math.max(0, Math.min(last, Math.round(part * last))));
        }}
        onPointerLeave={() => setHere(null)}
        onBlur={() => setHere(null)}
        onKeyDown={(e) => {
          const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
          if (!by) return;
          e.preventDefault();
          setHere(Math.max(0, Math.min(last, on + by)));
        }}
      >
        <line x1="0" x2={W} y1={H - 2.5} y2={H - 2.5} className="cv-ground" />
        {here !== null && (
          <line x1={x(on)} x2={x(on)} y1="0" y2={H - 3} className="cv-cross" />
        )}
        <polyline
          points={l.values.map((n, i) => `${x(i)},${y(n)}`).join(" ")}
          className="cv-trace"
        />
        {/* A round dot, also where the picture is stretched. */}
        <line
          x1={x(on)}
          x2={x(on)}
          y1={y(l.values[on])}
          y2={y(l.values[on])}
          className="cv-dot"
        />
      </svg>
    </figure>
  );
}
