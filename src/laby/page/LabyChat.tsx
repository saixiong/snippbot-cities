/** The chat window of Labyrinth's page: a guide that sees what is on the screen and can change the city. */
import { useEffect, useRef, useState } from "react";
import type { LabyChatState, LabyClient, LabyPiece, LabySeen } from "./types";

interface Line {
  who: "you" | "agent";
  text: string;
  did?: string[];
  error?: string;
}

export function LabyChat(props: {
  client: LabyClient;
  seen: () => LabySeen;
  onPiece: (p: LabyPiece) => void;
}) {
  const { client } = props;
  const [chat, setChat] = useState<LabyChatState | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [fault, setFault] = useState("");
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let live = true;
    client.chat().then(
      (c) => {
        if (!live) return;
        setChat(c);
        setLines((c.lines ?? []) as Line[]);
      },
      () => live && setChat({ on: false }),
    );
    return () => {
      live = false;
    };
  }, [client]);
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: "end" });
  }, [lines]);
  if (!chat) return <p className="laby-quiet">Asking whether there is a guide…</p>;
  if (!chat.on) return <p className="laby-quiet">The chat is off on this server.</p>;
  const send = async () => {
    const said = text.trim();
    if (!said || busy) return;
    setText("");
    setFault("");
    setBusy(true);
    const mine: Line = { who: "agent", text: "", did: [] };
    setLines((l) => [...l, { who: "you", text: said }, mine]);
    const update = () => setLines((l) => [...l.slice(0, -1), { ...mine, did: [...(mine.did ?? [])] }]);
    try {
      await client.say(said, props.seen(), (p) => {
        if (p.t === "text") mine.text += p.text;
        else if (p.t === "did" && p.ok) mine.did!.push(p.text);
        else if (p.t === "did") mine.did!.push(p.text);
        else if (p.t === "error") mine.error = p.text;
        update();
        props.onPiece(p);
      });
    } catch (e) {
      setFault(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="laby-chat">
      <div className="laby-chat-lines" aria-live="polite">
        {lines.length === 0 && (
          <p className="laby-quiet">
            Ask the guide about what you see, or to change it: “close the dusk arm”, “make it rain”, “take me to the
            Still Heart”, “show me the Kindling”.
            {chat.model === "pretend" && " This guide is a pretend one that reads plain orders."}
          </p>
        )}
        {lines.map((l, i) => (
          <div key={i} className={`laby-line laby-${l.who}`}>
            {l.text && <p>{l.text}</p>}
            {l.did?.map((d, k) => (
              <p key={k} className="laby-did">
                {d}
              </p>
            ))}
            {l.error && <p className="laby-error">{l.error}</p>}
            {l.who === "agent" && !l.text && !l.did?.length && !l.error && busy && i === lines.length - 1 && (
              <p className="laby-quiet">…</p>
            )}
          </div>
        ))}
        <div ref={end} />
      </div>
      {fault && <p className="laby-error">{fault}</p>}
      <form
        className="laby-chat-form"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <input
          aria-label="Message to the guide"
          value={text}
          maxLength={2000}
          placeholder="Ask the guide…"
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" disabled={busy || !text.trim()}>
          Send
        </button>
      </form>
    </div>
  );
}
