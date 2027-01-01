/**
 * The chat of a city, with an agent of one's own Snippbot that knows what is on the screen: the talk under its tab, and
 * the line to write in under every tab. The same in every city; what to ask first and what was changed come from the city.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { messageOf } from "../react/town";
import { Button, cx, Note, Section } from "../react/ui";
import { clock } from "./words";
import type { ChatLine, ChatState, CityClient, Piece, Seen } from "./types";
import { answered, asked as reads, Late } from "./wait";

const LONGEST = 2000;
/** pixels of the picture that goes along, for a model that can see */
const WIDE = 1000;
/** So long the server has to give the talk. */
const LONG = 12_000;
/** After so long without a word from it the answer isn't waited for here any more: whether it still comes, the talk says. */
const QUIET = 120_000;
const NOWHERE: Seen = { what: "city", id: "", floor: "all" };

export interface CityChat {
  /** null until it was asked, or when there is no such thing here */
  state: ChatState | null;
  lines: ChatLine[];
  /** an answer is being written */
  busy: boolean;
  words: string;
  write(words: string): void;
  say(words?: string): void;
  /** asks the server for the talk again */
  load(): void;
}
/** Holds the talk. `seen` and `shot` are asked when something is said, so they are of that very moment. */
export function useCityChat(o: {
  client: Pick<CityClient<unknown, unknown>, "chat" | "say" | "look">;
  seen(): Seen | null;
  shot(wide: number): string;
  /** something was changed: the city is asked again, and drawn before this is over */
  changed(): Promise<void>;
  /** what is open or ridden, in a word: whoever has gone elsewhere since they asked isn't fetched back */
  where(): string;
  /** the guide shows a place or a ride */
  show(p: Extract<Piece, { t: "show" }>): void;
}): CityChat {
  const { client } = o;
  const [state, setState] = useState<ChatState | null>(null);
  const [lines, setLines] = useState<ChatLine[]>([]);
  const [busy, setBusy] = useState(false);
  const [words, write] = useState("");
  const now = useRef(o);
  now.current = o;
  const mine = useRef(false); // this page is reading an answer
  const page = useRef<AbortController>(undefined); // aborted when the page has closed: nobody waits for an answer
  useEffect(() => {
    const here = (page.current = new AbortController());
    return () => here.abort();
  }, []);
  const gone = () => !!page.current?.signal.aborted;
  const asked = useRef([0, 0]); // the last time the talk was asked for, and the last that still counts
  const [tries, setTries] = useState(0);
  const load = useCallback(async () => {
    if (gone()) return;
    const n = ++asked.current[0];
    const got = client.chat
      ? await reads(
          (on) => client.chat!(on),
          LONG,
          "",
          page.current?.signal,
        ).catch(() => null)
      : null;
    if (mine.current || n < asked.current[1]) return;
    if (got) asked.current[1] = n;
    if (!got) return setTries((n) => n + 1);
    setState(got);
    setLines(got.lines ?? []);
    setBusy(!!got.busy);
  }, [client]);
  useEffect(() => {
    if (client.chat) void load();
  }, [client, load]);
  // A server that wasn't there yet is asked again.
  const known = !!state;
  useEffect(() => {
    if (!tries || known) return;
    const t = setTimeout(() => void load(), 3000);
    return () => clearTimeout(t);
  }, [tries, known, load]);
  // An answer that was begun before the page was loaded again is read when it is done.
  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => !mine.current && void load(), 2000);
    return () => clearInterval(t);
  }, [busy, load]);

  const say = async (said = words) => {
    const text = said.trim();
    // Without a drawing there is still the city to talk about.
    const seen = now.current.seen() ?? NOWHERE;
    if (!text || busy || !client.say || !state?.on) return;
    mine.current = true;
    setBusy(true);
    write((w) => (w === said ? "" : w)); // what one was writing beside a suggestion stays
    let from = now.current.where();
    setLines((l) => [...l, { who: "you", text }, { who: "agent", text: "" }]);
    const last = (f: (x: ChatLine) => ChatLine) =>
      setLines((l) => [...l.slice(0, -1), f(l[l.length - 1])]);
    let kept = false;
    let why = "";
    try {
      const shot = state.sees ? now.current.shot(WIDE) : "";
      let work = Promise.resolve();
      const stop = new AbortController();
      page.current?.signal.addEventListener("abort", () => stop.abort());
      let heard = () => {};
      const quiet = new Promise<never>((_, no) => {
        let t: ReturnType<typeof setTimeout> | undefined;
        heard = () => {
          clearTimeout(t);
          t = setTimeout(() => no(new Late(SILENT)), QUIET);
        };
        stop.signal.addEventListener("abort", () => clearTimeout(t));
      });
      heard();
      const hear = (p: Piece) => {
        if (gone() || stop.signal.aborted) return;
        heard();
        if (p.t === "kept") kept = true;
        if (p.t === "show" && from === now.current.where()) {
          now.current.show(p);
          from = now.current.where();
        }
        if (p.t === "error") why = p.text;
        if (p.t === "text") last((x) => ({ ...x, text: x.text + p.text }));
        if (p.t === "error") last((x) => ({ ...x, error: p.text }));
        if (p.t !== "did") return;
        // The agent may look again at what it did, so the server is told what is there now.
        work = work.then(async () => {
          await now.current.changed();
          const after = now.current.seen();
          if (after && client.look)
            await answered(client.look(after), LONG, "", page.current?.signal);
        });
        work = work.catch(() => {});
      };
      await Promise.race([
        client.say(text, seen, shot, hear, stop.signal),
        quiet,
      ]).finally(() => stop.abort());
      await work;
    } catch (e) {
      why = messageOf(e);
      last((x) => ({ ...x, error: why }));
    }
    mine.current = false;
    asked.current[1] = asked.current[0] + 1; // what was asked before knows nothing of this
    setBusy(false);
    // What it changed comes from the server, in its own words.
    await load();
    if (kept || !why) return;
    // It never got there: one has one's words back, and is told why.
    write((w) => w || text);
    setLines((l) => {
      const rest = l[l.length - 1]?.error === why ? l.slice(0, -2) : l;
      return [...rest, { who: "agent", text: "", error: why }];
    });
  };
  return {
    state,
    lines,
    busy,
    words,
    write,
    say: (w) => void say(w),
    load: () => void load(),
  };
}

const SILENT = "Your Snippbot hasn't said anything for two minutes.";

/** Where one is, and where one writes. It is there under every tab. */
export function ChatBar({
  chat,
  where,
  open,
  leave,
}: {
  chat: CityChat;
  /** the building and floor, or the city */
  where: string;
  /** shows the talk */
  open(): void;
  /** out of the box: the keys are the picture's again */
  leave(): void;
}) {
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const e = box.current;
    if (!e) return;
    e.style.height = "auto";
    e.style.height = `${Math.min(e.scrollHeight + 2, 110)}px`;
  }, [chat.words]);
  const send = () => {
    if (!chat.words.trim() || chat.busy) return;
    open();
    chat.say();
  };
  return (
    <form
      className="cv-say"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <p className="cv-at">
        <span>Snippbot sees </span>
        <b>{where}</b>
      </p>
      <div className="tv-row">
        <textarea
          ref={box}
          className="tv-input"
          rows={1}
          maxLength={LONGEST}
          aria-label={`Ask about ${where}, or for something to be different`}
          placeholder="Ask, or change something here"
          value={chat.words}
          onChange={(e) => chat.write(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              // It leaves the box, and not the building.
              e.stopPropagation();
              leave();
            }
            if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing)
              return;
            e.preventDefault();
            send();
          }}
        />
        <Button
          look="main"
          submit
          disabled={!chat.words.trim()}
          busy={chat.busy}
        >
          Send
        </Button>
      </div>
    </form>
  );
}

/** The talk, and everything that was made different, with the way back. */
export function ChatTab({
  chat,
  asks,
  made,
  busy,
  undo,
}: {
  chat: CityChat;
  /** what to ask, to begin with */
  asks: string[];
  /** what changed by asking, the newest first */
  made: { text: string; hour?: number }[];
  busy: boolean;
  undo?(): void;
}) {
  const end = useRef<HTMLDivElement>(null);
  const { lines, state } = chat;
  const newest = lines[lines.length - 1];
  useEffect(() => {
    if (lines.length) end.current?.scrollIntoView?.({ block: "nearest" });
  }, [lines.length, newest?.text, newest?.error, newest?.did?.length]);
  return (
    <>
      {made.length > 0 && (
        <details className="cv-made">
          <summary>
            <b>
              {made.length === 1 ? "1 change" : `${made.length} changes`} to the
              city
            </b>
            <span>{made[0].text}</span>
          </summary>
          <ul>
            {made.slice(0, 40).map((x, i) => (
              <li key={made.length - i}>
                {x.text}{" "}
                {x.hour !== undefined && <small>{clock(x.hour)}</small>}
              </li>
            ))}
          </ul>
        </details>
      )}
      {made.length > 0 && undo && (
        <Button look="small" busy={busy} onClick={undo}>
          Undo the last change
        </Button>
      )}
      {!state ? (
        <Note>Looking for your Snippbot.</Note>
      ) : !state.on ? (
        <Section title="No Snippbot is connected">
          <p>
            Here you can ask about what is on the screen and have it changed.
            That takes a Snippbot on this computer, and this page has none yet.
          </p>
        </Section>
      ) : (
        <div className="cv-asked" role="log" aria-label="Chat">
          {!lines.length && (
            <>
              <p>Ask about what you see, or say what should be different.</p>
              <div className="tv-row tv-wrap">
                {asks.map((x) => (
                  <Button key={x} look="small" onClick={() => chat.say(x)}>
                    {x}
                  </Button>
                ))}
              </div>
            </>
          )}
          {lines.map((x, i) => (
            <div key={i} className={cx("cv-said", `cv-said-${x.who}`)}>
              {x.text ? (
                x.text
                  .split(/\n{2,}/)
                  .map((part, n) => <p key={n}>{plain(part)}</p>)
              ) : i === lines.length - 1 && chat.busy && !x.error ? (
                <p className="cv-soft">Looking around…</p>
              ) : null}
              {x.did?.map((d, n) => (
                <p key={`d${n}`} className="cv-did">
                  {d}
                </p>
              ))}
              {x.error && <Note tone="bad">{x.error}</Note>}
            </div>
          ))}
          <div ref={end} />
        </div>
      )}
    </>
  );
}
/** A model likes stars and hashes, which are only noise in two short sentences. */
const plain = (s: string) =>
  s.replace(/\*\*(.+?)\*\*/g, "$1").replace(/^#+ /gm, "");
