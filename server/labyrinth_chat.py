"""The chat of Labyrinth's page: it sees what is on the screen and can change the city, with tools of its own.

    python server/labyrinth_page.py ...                         # the built-in pretend model
    python server/labyrinth_page.py ... --model-url http://127.0.0.1:8096/v1 --model-name qwen   # a local model

No Snippbot is involved, ever: the page's own server runs the talk and the tools in its own process. The browser
sends a message with what is on its screen; the server writes that down in words from checked parts (``read_seen``,
``City.looked``) and hands it to a model with exactly three tools:

- ``labyrinth_look``: what is on the screen now, with what the rules know of it.
- ``labyrinth_change``: an order for ``labyrinth_rules`` (close, open, mood, light, undo). It is drawn at once.
- ``labyrinth_show``: takes the person's view somewhere (a place, a home, the Kindling, a ride). The page flies there.

The model has no shell, files or web: the worst a bad text can do is close a link of the loop or order rain for two
days, and both can be undone. "Did" lines come from the tools' results, not from what the model says it did.

Two models: :class:`Pretend`, which reads plain orders by rule and needs nothing (the tests use it, and so does the page
by default), and :class:`Local`, an OpenAI-compatible server on this computer (``http://127.0.0.1:<port>``) that is
asked without streaming. A model elsewhere is refused. Standard library only.
"""

from __future__ import annotations

import base64
import contextlib
import json
import re
import threading
import time
import urllib.error
import urllib.request
from collections.abc import Callable, Iterator, Mapping
from pathlib import Path
from typing import Any, Protocol
from urllib.parse import urlsplit

KEEP = 80  # lines of the talk
LONGEST = 2000  # characters of a message
SEEN = 2_000_000  # bytes of what is on the screen
PICTURE = 700_000  # bytes
TOOLS = ("labyrinth_look", "labyrinth_change", "labyrinth_show")
WHAT = ("city", "outside", "inside")
RIDES = ("velamoth", "lift", "creeper", "runner", "laugh", "gondola", "drop", "wick")
CALLS = 6  # tool calls in one answer at most
TURN = 120.0  # seconds an answer may take
REDRAWN = 4.0  # seconds the page has to say what is there after a change

MANNER = (
    "You are the guide of Labyrinth, a made-up jungle city grown round a Tree of Life called Anwe, which the user is"
    " looking at on a page. With each message comes exactly what is on the user's screen, in words. Answer in one to"
    " three plain sentences, speaking of the city as a place. If the user asks for something in the city to be"
    " different, use labyrinth_change right away; to take them somewhere, use labyrinth_show. Say what the tool said"
    " it did, and never that something changed when it was refused."
)
FIELDS: dict[str, dict[str, str]] = {
    "labyrinth_look": {},
    "labyrinth_change": {
        "do": "close (a link of the glim loop, an arm, a station or a bough), open (it again, or 'all'), mood (the"
              " forest's mood), light (the hour the picture is lit as), undo (the last change).",
        "what": "For close and open: thirst, ripen, pour, dawn, dusk, lift, giving, work, use, chutes, beds, mulch, a"
                " station (choir, laddering, kitchen, looms, laugh, stage, steeps, seedhouse) or a bough"
                " (firstwater, song, elsewhere, tumble, barter, supper, hands).",
        "mood": "clear, rain, mist, bloom, spores, moult, or own.",
        "hours": "How many hours the mood stays, 1 to 48.",
        "hour": "An hour from 0 to 24, or dawn, noon, dusk, kindling, night, own.",
    },
    "labyrinth_show": {
        "where": "A place or home by name, 'kindling' for just before the Kindling, or 'city' for the whole view.",
        "ride": "Or a ride: velamoth, lift, creeper, runner, laugh, gondola, drop (follow one drop of glim), wick (get"
                " lost and be taken somewhere).",
    },
}  # fmt: skip
TOOL_WHAT = {
    "labyrinth_look": "Looks at what the user has on the screen in Labyrinth: the place or home, its floors and who is"
                      " there, and how the glim and the city stand. Use it when the words that came with the message"
                      " aren't enough, and after a change.",
    "labyrinth_change": "Changes Labyrinth: closes or opens a part of the glim loop and the economy of return, sets the"
                        " forest's mood, or the hour the picture is lit as. Drawn at once, saved, and can be undone.",
    "labyrinth_show": "Takes the user's view somewhere in Labyrinth: flies to a place or home, jumps to just before the"
                      " Kindling, or starts a ride.",
}  # fmt: skip


class ChatError(Exception):
    """The reason in words, for the person."""


def _line(value: Any, most: int = 80) -> str:
    if not isinstance(value, str):
        return ""
    return re.sub(r"[\x00-\x1f\x7f<>\ud800-\udfff]+", " ", value)[:most].strip()


def read_seen(raw: Any, known: Callable[[str], bool]) -> dict[str, Any]:
    """What the page says is on its screen, with nothing in it that isn't expected there."""
    if not isinstance(raw, dict) or raw.get("what") not in WHAT:
        raise ChatError("What is on the screen can't be read.")
    where = raw.get("id") if isinstance(raw.get("id"), str) and known(str(raw["id"])) else ""
    floors: list[dict[str, Any]] = []
    drawn: Any = raw.get("floors")
    for f in drawn[:24] if isinstance(drawn, list) else []:
        if not isinstance(f, dict):
            continue
        people = f.get("people") if isinstance(f.get("people"), list) else []
        floors.append({
            "name": _line(f.get("name")), "use": _line(f.get("use")),
            "people": [
                {"name": _line(x.get("name")), "does": _line(x.get("does")), "out": x.get("out") is True}
                for x in people[:40] if isinstance(x, dict)
            ],
        })  # fmt: skip
    at = raw.get("floor")
    floor = at if isinstance(at, int) and not isinstance(at, bool) and 0 <= at < len(floors) else "all"
    light, drawn_at = raw.get("light"), raw.get("changes")
    near: Any = raw.get("near")
    near = near if isinstance(near, list) else []
    return {
        "what": raw["what"], "id": where, "floor": floor, "floors": floors if where else [],
        "near": [x for x in (_line(n) for n in near[:24]) if x],
        "light": float(light) if isinstance(light, int | float) and not isinstance(light, bool) and 0 <= light <= 24
        else 12.0,
        "changes": drawn_at if isinstance(drawn_at, int) and not isinstance(drawn_at, bool) else None,
        "from": raw["from"] if raw.get("from") in RIDES else None,
    }  # fmt: skip


def picture(raw: Any) -> bytes | None:
    if not isinstance(raw, str) or not raw.startswith("data:image/jpeg;base64,"):
        return None
    with contextlib.suppress(ValueError):
        data = base64.b64decode(raw.partition(",")[2], validate=True)
        if data[:3] == b"\xff\xd8\xff" and len(data) <= PICTURE:
            return data
    return None


def order(args: Mapping[str, Any]) -> dict[str, Any]:
    """The order in a ``labyrinth_change`` call: only the fields its ``do`` has, and none left empty."""
    got = {k: str(v).strip() for k, v in args.items() if isinstance(v, str | int | float) and str(v).strip()}
    do = got.get("do", "")
    wanted = {"close": ("what",), "open": ("what",), "mood": ("mood", "hours"), "light": ("hour",), "undo": ()}
    return {"do": do} | {k: got[k] for k in wanted.get(do, ()) if k in got}


# ── models ──
class Model(Protocol):
    def reply(self, messages: list[dict[str, Any]], tools: list[dict[str, Any]]) -> dict[str, Any]:
        """One answer: ``{"text": str, "calls": [{"id", "name", "args"}]}``. Raises ChatError when it can't."""


_WHERE_WORDS = re.compile(r"\b(?:take me to|go to|fly to|show me|bring me to|visit)\s+(?:the\s+)?(.+?)[.!?]*$", re.I)


class Pretend:
    """A model that needs nothing: it reads plain orders by rule. For the tests, and for a page without a model."""

    name = "pretend"

    def __init__(self, places: Callable[[str], str] | None = None) -> None:
        self.places = places or (lambda w: w)

    def reply(self, messages: list[dict[str, Any]], tools: list[dict[str, Any]]) -> dict[str, Any]:  # noqa: ARG002 - as a real model is asked
        last = messages[-1]
        if last["role"] == "tool":
            # After its tools: say in one sentence what they said.
            done = [json.loads(m["content"]) for m in messages[messages_start(messages):] if m["role"] == "tool"]
            refused = [d["text"] for d in done if not d.get("ok")]
            if refused:
                return {"text": " ".join(refused), "calls": []}
            last_call = next(m for m in reversed(messages) if m["role"] == "assistant")["tool_calls"][-1]["function"]["name"]
            if last_call == "labyrinth_look":
                return {"text": done[-1].get("text", "").split("\n")[0], "calls": []}
            return {"text": "Here you are." if last_call == "labyrinth_show" else "Done.", "calls": []}
        text = str(last["content"]).split("\n\n[What is on the screen]")[0].strip()
        call = self._call(text)
        if call:
            return {"text": "", "calls": [{"id": "c1", **call}]}
        return {"text": "I am a pretend guide and only know plain orders: close or open a part of the loop, make it"
                " rain, light it as at dusk, undo, take me to a place, or ask what you see.", "calls": []}  # fmt: skip

    def _call(self, text: str) -> dict[str, Any] | None:
        w = text.lower().strip()
        if re.search(r"\b(what|who) (do i see|is (here|there|this)|am i looking at)\b|\bwhere am i\b", w):
            return {"name": "labyrinth_look", "args": {}}
        if re.fullmatch(r"(please )?undo( that| the last change)?[.!]?", w):
            return {"name": "labyrinth_change", "args": {"do": "undo"}}
        if m := re.match(r"(?:please )?(?:close|shut|stop|cut|block)\s+(?:the\s+)?(.+?)[.!]*$", w):
            return {"name": "labyrinth_change", "args": {"do": "close", "what": m[1]}}
        if m := re.match(r"(?:please )?(?:open|reopen|mend|repair|restart)\s+(?:the\s+)?(.+?)(?:\s+again)?[.!]*$", w):
            return {"name": "labyrinth_change", "args": {"do": "open", "what": m[1]}}
        for word, mood in (("rain", "rain"), ("mist", "mist"), ("fog", "mist"), ("bloom", "bloom"),
                           ("spore", "spores"), ("moult", "moult"), ("clear", "clear"), ("sun", "clear")):  # fmt: skip
            if re.search(rf"\b(make it|let it|bring|order)\b.*\b{word}", w):
                hours = re.search(r"\b(\d{1,2}) hours?\b", w)
                return {"name": "labyrinth_change", "args": {"do": "mood", "mood": mood} | ({"hours": hours[1]} if hours else {})}
        if m := re.search(r"\b(?:light it|show it lit|make it look) as (?:at |in )?(?:the )?(\w+)", w):
            return {"name": "labyrinth_change", "args": {"do": "light", "hour": m[1]}}
        if re.search(r"\b(kindling)\b", w) and re.search(r"\b(show|jump|take|see|watch)\b", w):
            return {"name": "labyrinth_show", "args": {"where": "kindling"}}
        if m := re.search(r"\bride (?:the |a )?(\w+)", w):
            return {"name": "labyrinth_show", "args": {"ride": m[1]}}
        if m := _WHERE_WORDS.search(w):
            return {"name": "labyrinth_show", "args": {"where": m[1]}}
        return None


def messages_start(messages: list[dict[str, Any]]) -> int:
    """Where the last message of the user is: the tool results after it belong to this answer."""
    return max(i for i, m in enumerate(messages) if m["role"] == "user")


class _Stay(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *_: Any) -> None:
        return None


_HERE = urllib.request.build_opener(urllib.request.ProxyHandler({}), _Stay())


class Local:
    """An OpenAI-compatible model on this computer, asked without streaming. Nothing else is ever asked."""

    def __init__(self, url: str, name: str, timeout: float = 90.0) -> None:
        u = urlsplit(url)
        if u.scheme != "http" or u.hostname not in ("127.0.0.1", "localhost") or not u.port:
            raise ChatError("The model has to be on this computer: http://127.0.0.1:8096/v1, for example.")
        if u.port in (18781, 18801, 5173, 6173):  # a Snippbot's own ports
            raise ChatError("That is a Snippbot's port. This chat never talks to a Snippbot.")
        self.url, self.name, self.timeout = url.rstrip("/"), name, timeout

    def reply(self, messages: list[dict[str, Any]], tools: list[dict[str, Any]]) -> dict[str, Any]:
        body = {"model": self.name, "messages": messages, "tools": tools, "temperature": 0.3, "stream": False}
        ask = urllib.request.Request(self.url + "/chat/completions", data=json.dumps(body).encode(), method="POST")
        ask.add_header("Content-Type", "application/json")
        try:
            with _HERE.open(ask, timeout=self.timeout) as r:
                got = json.loads(r.read())
        except urllib.error.HTTPError as e:
            raise ChatError(f"The model refused that ({e.code}).") from e
        except (OSError, ValueError) as e:
            raise ChatError("The model can't be reached.") from e
        try:
            msg = got["choices"][0]["message"]
        except (KeyError, IndexError, TypeError) as e:
            raise ChatError("The model's answer can't be read.") from e
        calls = []
        for c in msg.get("tool_calls") or []:
            with contextlib.suppress(KeyError, TypeError, ValueError):
                args = c["function"].get("arguments") or "{}"
                calls.append({"id": str(c.get("id") or f"c{len(calls)}"), "name": str(c["function"]["name"]),
                              "args": json.loads(args) if isinstance(args, str) else dict(args)})  # fmt: skip
        return {"text": str(msg.get("content") or ""), "calls": calls}


def tool_list() -> list[dict[str, Any]]:
    """The three tools, as an OpenAI-compatible list."""
    return [
        {"type": "function", "function": {
            "name": name, "description": TOOL_WHAT[name],
            "parameters": {"type": "object", "properties": {k: {"type": "string", "description": v}
                                                            for k, v in FIELDS[name].items()},
                           "required": ["do"] if name == "labyrinth_change" else []},
        }}
        for name in TOOLS
    ]  # fmt: skip


class Talk:
    """One conversation, kept in a file of its own. One answer at a time."""

    def __init__(self, model: Model, keep: Path, *, vision: bool = False) -> None:
        self.model, self.keep, self.vision = model, keep, vision
        self.busy = threading.Lock()
        self._told = threading.Condition()
        self.seen: dict[str, Any] | None = None
        self.lines: list[dict[str, Any]] = []
        self.history: list[dict[str, Any]] = []  # what the model is given back of the earlier turns
        with contextlib.suppress(OSError, ValueError, KeyError, TypeError):
            kept = json.loads(keep.read_text(encoding="utf-8"))
            self.lines = list(kept["lines"])[-KEEP:]
            if self.lines and self.lines[-1]["who"] == "you":  # the server was stopped in between
                self.lines.append({"who": "agent", "text": "", "did": [], "error": "The answer broke off."})

    def shown(self) -> dict[str, Any]:
        return {"lines": self.lines, "busy": self.busy.locked(), "sees": self.vision,
                "model": getattr(self.model, "name", "local")}  # fmt: skip

    def _keep_line(self, **line: Any) -> None:
        for k in line.keys() & {"text", "error"}:
            line[k] = line[k].encode("utf-16", "surrogatepass").decode("utf-16", "replace")
        self.lines = [*self.lines, line][-KEEP:]
        new = self.keep.with_suffix(".new")
        try:
            new.write_text(json.dumps({"lines": self.lines}, ensure_ascii=False), encoding="utf-8")
            new.replace(self.keep)
        except OSError as e:
            print(f"chat: {e!r}", flush=True)

    def forget(self) -> None:
        self.lines, self.history = [], []
        self.keep.unlink(missing_ok=True)

    def tell(self, seen: dict[str, Any]) -> None:
        """What the page shows now that something was changed or shown."""
        with self._told:
            if not self.busy.locked() or not self.seen:
                return
            if (seen["changes"] or 0) < (self.seen["changes"] or 0):
                return
            self.seen = seen
            self._told.notify_all()

    def used(self, changes: int) -> dict[str, Any] | None:
        """What is on the screen, once the page has drawn the city's last change, which has this number."""
        with self._told:
            if self.seen and self.seen["changes"] is not None:
                self._told.wait_for(lambda: bool(self.seen and (self.seen["changes"] or 0) >= changes), REDRAWN)
            return self.seen

    def say(
        self, text: str, seen: dict[str, Any], look: Callable[[], str],
        use: Callable[[str, dict[str, Any]], dict[str, Any]], shot: bytes | None = None,
    ) -> Iterator[dict[str, Any]]:  # fmt: skip
        """One message and its answer, piece by piece: ``kept``, ``text``, ``did``, ``show``, ``error``, ``end``.
        ``look`` puts the screen in words; ``use`` runs a tool and gives ``{ok, text, show?}``; ``shot`` is the picture
        itself, for a model that can look at one."""
        if not self.busy.acquire(blocking=False):
            yield {"t": "error", "text": "The last answer is still being written."}
            yield {"t": "end"}
            return
        said, why, did = "", "", []
        try:
            with self._told:
                self.seen = seen
            self._keep_line(who="you", text=text)
            yield {"t": "kept"}
            content: Any = f"{text}\n\n[What is on the screen]\n{look()}"
            if shot and self.vision:
                url = f"data:image/jpeg;base64,{base64.b64encode(shot).decode()}"
                content = [{"type": "text", "text": content}, {"type": "image_url", "image_url": {"url": url}}]
            messages = [
                {"role": "system", "content": MANNER}, *self.history[-12:], {"role": "user", "content": content},
            ]  # fmt: skip
            until = time.monotonic() + TURN
            for _ in range(CALLS + 1):
                if time.monotonic() > until:
                    why = "The answer took too long."
                    break
                got = self.model.reply(messages, tool_list())
                if not got["calls"]:
                    said = got["text"].strip()
                    if said:
                        yield {"t": "text", "text": said}
                    break
                messages.append({"role": "assistant", "content": got["text"] or "",
                                 "tool_calls": [{"id": c["id"], "type": "function", "function": {
                                     "name": c["name"], "arguments": json.dumps(c["args"])}} for c in got["calls"]]})  # fmt: skip
                for c in got["calls"]:
                    if c["name"] not in TOOLS:
                        result = {"ok": False, "text": f"There is no tool called {_line(c['name'], 40)}."}
                    else:
                        result = use(c["name"], c["args"] if isinstance(c["args"], dict) else {})
                    if c["name"] != "labyrinth_look":
                        did.append(result)
                        yield {"t": "did", "ok": result["ok"], "text": result["text"]}
                        if result.get("show"):
                            yield {"t": "show", **result["show"]}
                    messages.append({"role": "tool", "tool_call_id": c["id"], "content": json.dumps(
                        {"ok": result["ok"], "text": result["text"]})})  # fmt: skip
            else:
                why = "The guide kept using its tools without answering."
        except ChatError as e:
            why = str(e)
        except Exception as e:  # whatever it was: the page is told, and the next message has its turn
            print(f"chat: {e!r}", flush=True)
            why = "The talk broke off."
        finally:
            try:
                ok = [d["text"] for d in did if d["ok"]]
                if not said and not why and not ok:
                    why = "The guide gave no answer."
                self._keep_line(who="agent", text=said, did=ok, **({"error": why} if why else {}))
                self.history = [*self.history, {"role": "user", "content": text},
                                {"role": "assistant", "content": said or "; ".join(ok)}][-24:]  # fmt: skip
            finally:
                self.busy.release()
        if why:
            yield {"t": "error", "text": why}
        yield {"t": "end"}
