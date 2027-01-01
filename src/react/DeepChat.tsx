/** The chat of the underground city: with an agent of one's own Snippbot, which knows what is on the screen. */
import { useCallback, useEffect, useRef, useState } from "react";
import type {
  DeepChanges,
  DeepChatState,
  DeepClient,
  DeepSaid,
  DeepSeen,
} from "../deep/types";
import { messageOf } from "./town";
import { Button, cx, Note, Section } from "./ui";

const LONGEST = 2000;
const WIDE = 1000; // pixels of the picture that goes along, for a model that can see
const CITY: DeepSeen = {
  ...{ what: "city", id: "", floor: "all", floors: [], near: [] },
  ...{ light: 12, from: null },
};
const ASKS = [
  "What am I looking at?",
  "Add a workshop at the top.",
  "Paint the walls copper here.",
  "Shut the hammers.",
];

export interface DeepChat {
  /** null until it was asked, or when there is no such thing here */
  state: DeepChatState | null;
  lines: DeepSaid[];
  /** an answer is being written */
  busy: boolean;
  words: string;
  write(words: string): void;
  say(words?: string): void;
  /** asks the server for the talk again */
  load(): void;
}
/** Holds the talk. `seen` and `shot` are asked when something is said, so they are of that very moment. */
export function useDeepChat(o: {
  client: DeepClient;
  seen(): DeepSeen | null;
  shot(wide: number): string;
  /** something was changed: the city is asked again, and drawn before this is over */
  changed(): Promise<void>;
}): DeepChat {
  const { client } = o;
  const [state, setState] = useState<DeepChatState | null>(null);
  const [lines, setLines] = useState<DeepSaid[]>([]);
  const [busy, setBusy] = useState(false);
  const [words, write] = useState("");
  const now = useRef(o);
  now.current = o;
  const mine = useRef(false); // this page is reading an answer
  const [tries, setTries] = useState(0);
  const load = useCallback(async () => {
    const got = await client.chat?.().catch(() => null);
    if (mine.current) return;
    if (!got) return setTries((n) => n + 1);
    setState(got);
    setLines(got.lines ?? []);
    setBusy(!!got.busy);
  }, [client]);
  useEffect(() => {
    void load();
  }, [load]);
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
    const seen = now.current.seen() ?? CITY;
    if (!text || busy || !client.say || !state?.on) return;
    mine.current = true;
    setBusy(true);
    write("");
    setLines((l) => [...l, { who: "you", text }, { who: "agent", text: "" }]);
    const last = (f: (x: DeepSaid) => DeepSaid) =>
      setLines((l) => [...l.slice(0, -1), f(l[l.length - 1])]);
    let kept = false;
    let why = "";
    try {
      const shot = state.sees ? now.current.shot(WIDE) : "";
      let work = Promise.resolve();
      await client.say(text, seen, shot, (p) => {
        if (p.t === "kept") kept = true;
        if (p.t === "error") why = p.text;
        if (p.t === "text") last((x) => ({ ...x, text: x.text + p.text }));
        if (p.t === "error") last((x) => ({ ...x, error: p.text }));
        if (p.t !== "did") return;
        // The agent may look again at what it did, so the server is told what is there now.
        work = work.then(async () => {
          await now.current.changed();
          const after = now.current.seen();
          if (after) await client.look?.(after);
        });
        work = work.catch(() => {});
      });
      await work;
    } catch (e) {
      why = messageOf(e);
      last((x) => ({ ...x, error: why }));
    }
    mine.current = false;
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

/** Where one is, and where one writes. It is there under every tab. */
export function ChatBar({
  chat,
  where,
  open,
}: {
  chat: DeepChat;
  /** the building and floor, or the city */
  where: string;
  /** shows the talk */
  open(): void;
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
      className="tv-say"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <p className="tv-at">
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
              e.currentTarget.blur();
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
  made,
  busy,
  undo,
  clock,
}: {
  chat: DeepChat;
  made?: DeepChanges;
  busy: boolean;
  undo(): void;
  clock(hour: number): string;
}) {
  const end = useRef<HTMLDivElement>(null);
  const { lines, state } = chat;
  const newest = lines[lines.length - 1];
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: "nearest" });
  }, [lines.length, newest?.text, newest?.error, newest?.did?.length]);
  const log = made?.log ?? [];
  return (
    <>
      {log.length > 0 && (
        <details className="tv-made">
          <summary>
            <b>
              {log.length === 1 ? "1 change" : `${log.length} changes`} to the
              city
            </b>
            <span>{log[0].text}</span>
          </summary>
          <ul>
            {log.slice(0, 40).map((x) => (
              <li key={x.n}>
                {x.text} <small>{clock(x.hour)}</small>
              </li>
            ))}
          </ul>
        </details>
      )}
      {log.length > 0 && (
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
        <div className="tv-asked" role="log" aria-label="Chat">
          {!lines.length && (
            <>
              <p>
                Ask about what you see, or say what should be different. A room,
                its furniture, the walls, the light and the contraptions can
                change.
              </p>
              <div className="tv-row tv-wrap">
                {ASKS.map((x) => (
                  <Button key={x} look="small" onClick={() => chat.say(x)}>
                    {x}
                  </Button>
                ))}
              </div>
            </>
          )}
          {lines.map((x, i) => (
            <div key={i} className={cx("tv-said", `tv-said-${x.who}`)}>
              {x.text ? (
                x.text
                  .split(/\n{2,}/)
                  .map((part, n) => <p key={n}>{plain(part)}</p>)
              ) : i === lines.length - 1 && chat.busy && !x.error ? (
                <p className="tv-thinks">Looking around…</p>
              ) : null}
              {x.did?.map((d, n) => (
                <p key={`d${n}`} className="tv-did">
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
