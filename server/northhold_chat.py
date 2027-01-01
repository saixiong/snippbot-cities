"""The chat about Northhold: a model that sees what is on the screen and can change the city, with two tools.

    python server/northhold_page.py ... --pretend                 # a pretend model, for trying the page
    python server/northhold_page.py ... --model-url http://127.0.0.1:8096/v1 --model <id>

The chat is run by the page's own server, not by a Snippbot: the model's tool calls come back to this file as
calls, not over the network, so there is no tool route a web page could reach and no key to steal. The tools are
``northhold_look`` (what is on the screen, in words, with what the rules know of it) and ``northhold_change`` (an
order that goes through ``northhold_rooms`` like any other). A model on the network is only allowed on this
computer (http, 127.0.0.1 or localhost, a port), and nothing is ever paid for. Tests use :class:`PretendModel`.
Standard library only.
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
SEEN = 2_000_000  # bytes of what is on the screen: more than read_seen keeps of it
PICTURE = 700_000  # bytes
TOOLS = ("northhold_look", "northhold_change")
WHAT = ("city", "outside", "inside")
FROM = ("trolley", "boat", "caravan", "walk")
REDRAWN = 4.0  # seconds the page has to say what is there after a change
TURN = 300.0  # seconds an answer may take
STEPS = 8  # tool calls in one answer

MANNER = (
    "You look after Northhold, a made-up fortress city cut into a frosty mountain, for the user, who sees it on a"
    " page. What is on their screen comes with each message. Answer in one to three plain sentences. If they ask"
    " for something to be different, call northhold_change at once and say what it did; never say something"
    " changed when the tool refused it. Use northhold_look when you need to know more of what is on the screen."
)
FIELDS = {
    "do": (
        "What to do. shut: cuts a link of the city's chain (link). open: mends it again (link). sky: the weather"
        " outside (weather, hours). light: the hour the picture is lit as (hour). add_thing: things on a floor"
        " (where, floor, what, count, colour). take_thing: takes them away (where, floor, what or 'all', count)."
        " paint: walls and brightness of a floor (where, floor, walls, light). undo: takes back the last change."
    ),
    "link": "mines, mammoths, sorting, smithy, cutters, mill, caravans, boats, trolley, springs, crystals,"
    " guards, bakers or exchange.",
    "weather": "clear, cloud, snow, frost, blizzard, or own for the mountain's own weather.",
    "hours": "How many hours the weather stays, 1 to 48.",
    "hour": "An hour from 0 to 24, or dawn, noon, sunset, night, or own.",
    "where": "The building or place by name. Leave it out for the one the user is looking at.",
    "floor": "The floor as the user counts it: 1 is the lowest. Leave it out for the one looked at.",
    "what": "table, chair, bench, bed, chest, shelves, rug, lamp, stove, barrel, anvil, loom, crystal, banner,"
    " plant, fur, cauldron or lever.",
    "count": "How many.",
    "colour": "A colour word such as rust, ice, copper or dark green, or #rrggbb.",
    "walls": "The colour of the walls.",
    "light": "How bright the floor is: 1 is as always, 0.4 dim, 1.8 bright.",
}
WANTED: dict[str, tuple[str, ...]] = {
    "shut": ("link",), "open": ("link",), "sky": ("weather", "hours"), "light": ("hour",),
    "add_thing": ("where", "floor", "what", "count", "colour"), "take_thing": ("where", "floor", "what", "count"),
    "paint": ("where", "floor", "walls", "light"), "undo": (),
}  # fmt: skip


class ChatError(Exception):
    """The reason in words, for the person."""


def tool_specs() -> list[dict[str, Any]]:
    """The two tools, as an OpenAI-style list of functions."""
    return [
        {"type": "function", "function": {
            "name": "northhold_look", "parameters": {"type": "object", "properties": {}},
            "description": "Looks at what the user has on the screen in Northhold: the building or place, its floors,"
            " what stands there and who is there, with what the city's rules know of it.",
        }},
        {"type": "function", "function": {
            "name": "northhold_change",
            "description": "Changes Northhold as the user asks: cuts or mends a link of its chain, the weather, the"
            " light, things on a floor, paint. It is drawn at once, is saved, and can be undone.",
            "parameters": {"type": "object", "required": ["do"],
                           "properties": {k: {"type": "string", "description": v} for k, v in FIELDS.items()}},
        }},
    ]  # fmt: skip


def order(args: Mapping[str, Any], seen: Mapping[str, Any] | None, find: Callable[[str], str]) -> dict[str, Any]:
    """The order in a tool call. What was left out is filled in from what the person looks at."""
    got = {
        str(k): str(v).strip() for k, v in args.items()
        if isinstance(v, str | int | float) and str(v).strip() and not re.fullmatch(r"\{\{.*\}\}", str(v))
    }  # fmt: skip
    do = got.get("do", "")
    if do in ("add_thing", "take_thing", "paint"):
        if not got.get("where") and seen and seen["id"]:
            got["where"] = seen["id"]
        elif got.get("where"):
            got["where"] = find(got["where"])
        here = seen if seen and seen["id"] == got.get("where") else None
        if not got.get("floor") and here:
            one = here["floor"] if here["floor"] != "all" else 0 if len(here["floors"]) == 1 else None
            if one is not None:
                got["floor"] = str(int(one) + 1)
    return {"do": do} | {k: got[k] for k in WANTED.get(do, ()) if k in got}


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
        rows = {k: f[k] if isinstance(f.get(k), list) else [] for k in ("rooms", "things", "people")}
        floors.append({
            "name": _line(f.get("name")), "use": _line(f.get("use")),
            "rooms": [_line(x) for x in rows["rooms"][:12]],
            "things": [_line(x) for x in rows["things"][:40]],
            "people": [
                {"name": _line(x.get("name")), "does": _line(x.get("does")), "out": x.get("out") is True}
                for x in rows["people"][:40] if isinstance(x, dict)
            ],
        })  # fmt: skip
    at = raw.get("floor")
    floor = at if isinstance(at, int) and not isinstance(at, bool) and 0 <= at < len(floors) else "all"
    light, drawn_at, level = raw.get("light"), raw.get("changes"), raw.get("level")
    near: Any = raw.get("near")
    near = near if isinstance(near, list) else []
    return {
        "what": raw["what"], "id": where, "floor": floor, "floors": floors if where else [],
        "near": [x for x in (_line(n) for n in near[:24]) if x],
        "light": float(light) if isinstance(light, int | float) and 0 <= light <= 24 else 12.0,
        "changes": drawn_at if isinstance(drawn_at, int) and not isinstance(drawn_at, bool) else None,
        "level": level if isinstance(level, int) and not isinstance(level, bool) and 0 <= level <= 3 else None,
        "from": raw["from"] if raw.get("from") in FROM else None,
    }  # fmt: skip


_NUMBER = re.compile(r"[0-9]{1,4}")


def _counted(things: list[str]) -> dict[str, int]:
    out: dict[str, int] = {}
    for t in things:
        n, sep, name = t.partition(" x ")
        many, name = (int(n), name) if sep and _NUMBER.fullmatch(n) else (1, t)
        out[name] = out.get(name, 0) + many
    return out


def as_drawn(seen: dict[str, Any], changes: int) -> dict[str, Any]:
    """What is on the screen, without what stands there if that was drawn before the last change."""
    return seen if (seen["changes"] or 0) >= changes else seen | {"floors": []}


def there(o: Mapping[str, Any], seen: Mapping[str, Any] | None) -> dict[str, int] | None:
    n = str(o.get("floor", ""))
    if not seen or seen["id"] != o.get("where") or not _NUMBER.fullmatch(n):
        return None
    if not 1 <= int(n) <= len(seen["floors"]):
        return None
    return _counted(seen["floors"][int(n) - 1]["things"])


def picture(raw: Any) -> bytes | None:
    """A JPEG from the page, or nothing."""
    if not isinstance(raw, str) or not raw.startswith("data:image/jpeg;base64,"):
        return None
    with contextlib.suppress(ValueError):
        data = base64.b64decode(raw.partition(",")[2], validate=True)
        if data[:3] == b"\xff\xd8\xff" and len(data) <= PICTURE:
            return data
    return None


# ── models ──


class Model(Protocol):
    """Gives the next step of an answer: words, and tool calls. ``messages`` are OpenAI-style."""

    sees: bool

    def step(self, messages: list[dict[str, Any]], tools: list[dict[str, Any]]) -> dict[str, Any]:
        """``{"text": str, "calls": [{"id", "name", "args"}]}``."""
        ...


class PretendModel:
    """A model made of rules, for tests and for trying the page without any model. It never goes on the network.

    It reads plain requests: "shut the mines", "open the trolley", "make it snow for 6 hours", "light it as at
    night", "add two lamps", "take the chairs away", "paint the walls copper", "undo", and anything else is
    answered after a look. ``script`` replaces the rules with steps given in advance (for tests)."""

    sees = False

    def __init__(self, script: list[dict[str, Any]] | None = None) -> None:
        self.script = list(script) if script is not None else None
        self.calls: list[list[dict[str, Any]]] = []

    def step(self, messages: list[dict[str, Any]], tools: list[dict[str, Any]]) -> dict[str, Any]:  # noqa: ARG002 - as a real model is asked
        self.calls.append(messages)
        if self.script is not None:
            return self.script.pop(0) if self.script else {"text": "", "calls": []}
        last = messages[-1]
        if last["role"] == "tool":
            result = json.loads(last["content"])
            if last.get("name") == "northhold_look":
                first = result["text"].split("\n")[0]
                return {"text": first, "calls": []}
            return {"text": result["text"] if result["ok"] else f"That didn't work: {result['text']}", "calls": []}
        text = str(last["content"]).split("\n\n")[0].lower()
        args = self._read(text)
        if args is None:
            return {"text": "", "calls": [{"id": "look", "name": "northhold_look", "args": {}}]}
        return {"text": "", "calls": [{"id": "change", "name": "northhold_change", "args": args}]}

    @staticmethod
    def _read(text: str) -> dict[str, str] | None:
        words = {"one": "1", "a": "1", "an": "1", "two": "2", "three": "3", "four": "4", "five": "5", "six": "6"}
        if re.search(r"\bundo\b|take (that|it) back", text):
            return {"do": "undo"}
        m = re.search(r"\b(shut|close|stop|cut|open|repair|mend|start)\b(?: down)? (?:the )?([a-z' ]+?)(?:\.|!|$| again)", text)
        if m:
            return {"do": "shut" if m.group(1) in ("shut", "close", "stop", "cut") else "open", "link": m.group(2).strip()}
        m = re.search(r"\b(clear|cloud|snow|frost|blizzard)\w*\b(?:.*?(\d+) hours?)?", text)
        if m and re.search(r"\b(make|let|bring|weather|sky)\b", text):
            return {"do": "sky", "weather": m.group(1), "hours": m.group(2) or "6"}
        m = re.search(r"\blight\w* (?:it )?(?:as )?(?:at )?(dawn|noon|sunset|night|evening|morning|own|\d{1,2})", text)
        if m:
            return {"do": "light", "hour": m.group(1)}
        m = re.search(r"\badd (\w+) (\w+?)s?\b", text)
        if m:
            return {"do": "add_thing", "count": words.get(m.group(1), m.group(1)), "what": m.group(2)}
        m = re.search(r"\btake (?:the |all the )?(\w+?)s? away\b", text)
        if m:
            return {"do": "take_thing", "what": m.group(1), "count": "all"}
        m = re.search(r"\bpaint (?:the walls )?([a-z #0-9]+)", text)
        if m:
            return {"do": "paint", "walls": m.group(1).strip()}
        return None


class LocalModel:
    """An OpenAI-compatible model on this computer only. Nothing it is sent leaves the machine, and nothing costs."""

    def __init__(self, url: str, model: str, *, sees: bool = False) -> None:
        u = urlsplit(url)
        if u.scheme != "http" or u.hostname not in ("127.0.0.1", "localhost") or not u.port:
            raise ChatError("The model has to be on this computer: http://127.0.0.1:8096/v1, for example.")
        if u.port in (18781, 18801, 5173, 6173):
            raise ChatError("That is a Snippbot's port. The chat doesn't connect to any Snippbot.")
        self.url, self.model, self.sees = url.rstrip("/"), model, sees
        self._open = urllib.request.build_opener(urllib.request.ProxyHandler({}))

    def step(self, messages: list[dict[str, Any]], tools: list[dict[str, Any]]) -> dict[str, Any]:
        body = {"model": self.model, "messages": messages, "tools": tools, "stream": False}
        ask = urllib.request.Request(f"{self.url}/chat/completions", data=json.dumps(body).encode(), method="POST")
        ask.add_header("Content-Type", "application/json")
        try:
            with self._open.open(ask, timeout=TURN) as r:
                got = json.loads(r.read())
        except (OSError, ValueError, urllib.error.HTTPError) as e:
            raise ChatError("The model can't be reached.") from e
        msg = (got.get("choices") or [{}])[0].get("message") or {}
        calls = []
        for c in msg.get("tool_calls") or []:
            f = c.get("function") or {}
            with contextlib.suppress(ValueError, TypeError):
                args = json.loads(f.get("arguments") or "{}")
                calls.append({"id": str(c.get("id", "")), "name": str(f.get("name", "")),
                              "args": args if isinstance(args, dict) else {}})  # fmt: skip
        return {"text": str(msg.get("content") or ""), "calls": calls}


# ── the talk ──


class Talk:
    """One conversation about the city, kept in ``keep`` (lines only)."""

    def __init__(self, model: Model, keep: Path, *, name: str = "Northhold") -> None:
        self.model, self.keep, self.name = model, keep, name
        self.seen: dict[str, Any] | None = None
        self._told = threading.Condition()
        self.busy = threading.Lock()
        self.did: list[dict[str, Any]] = []
        self.lines: list[dict[str, Any]] = []
        with contextlib.suppress(OSError, ValueError, KeyError, TypeError):
            self.lines = json.loads(keep.read_text(encoding="utf-8"))["lines"][-KEEP:]
            if self.lines and self.lines[-1]["who"] == "you":  # the server was stopped in between
                self.lines.append({"who": "agent", "text": "", "did": [], "error": "The answer broke off."})

    def shown(self) -> dict[str, Any]:
        return {"lines": self.lines, "busy": self.busy.locked(), "sees": bool(self.model.sees)}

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
        self.lines = []
        self.keep.unlink(missing_ok=True)

    def tell(self, seen: dict[str, Any]) -> None:
        """What the page shows now that something was changed."""
        with self._told:
            if not self.busy.locked() or not self.seen or seen["id"] != self.seen["id"]:
                return
            if (seen["changes"] or 0) < (self.seen["changes"] or 0):
                return
            at = self.seen["floor"]
            self.seen = seen | {"floor": at if at != "all" and at < len(seen["floors"]) else "all"}
            self._told.notify_all()

    def used(self, changes: int) -> dict[str, Any] | None:
        """What is on the screen, once the page has drawn the city's last change."""
        with self._told:
            if self.seen and self.seen["changes"] is not None:
                self._told.wait_for(lambda: bool(self.seen and (self.seen["changes"] or 0) >= changes), REDRAWN)
            return self.seen and as_drawn(self.seen, changes)

    def say(
        self, text: str, seen: dict[str, Any], look: Callable[[], str],
        tool: Callable[[str, dict[str, Any]], dict[str, Any]], shot: bytes | None = None,
    ) -> Iterator[dict[str, Any]]:  # fmt: skip
        """One message and its answer, piece by piece: ``kept``, ``text``, ``did``, ``error`` and ``end``.
        ``tool(name, args)`` runs a tool call on the city."""
        if not self.busy.acquire(blocking=False):
            yield {"t": "error", "text": "The last answer is still being written."}
            yield {"t": "end"}
            return
        said, why = "", ""
        self.did = []
        try:
            with self._told:
                self.seen = seen
            self._keep_line(who="you", text=text)
            yield {"t": "kept"}
            page = look()
            content: Any = f"{text}\n\nOn the screen now:\n{page}"
            if shot and self.model.sees:
                url = "data:image/jpeg;base64," + base64.b64encode(shot).decode()
                content = [{"type": "text", "text": content}, {"type": "image_url", "image_url": {"url": url}}]
            history = [
                {"role": "user" if x["who"] == "you" else "assistant", "content": x["text"]}
                for x in self.lines[-9:-1] if x.get("text")
            ]  # fmt: skip
            messages: list[dict[str, Any]] = [
                {"role": "system", "content": MANNER}, *history, {"role": "user", "content": content},
            ]
            until = time.monotonic() + TURN
            for _ in range(STEPS):
                if time.monotonic() > until:
                    why = "The answer took too long."
                    break
                step = self.model.step(messages, tool_specs())
                if step.get("text"):
                    said += step["text"]
                    yield {"t": "text", "text": step["text"]}
                calls = [c for c in step.get("calls") or [] if isinstance(c, dict)]
                if not calls:
                    break
                messages.append({"role": "assistant", "content": step.get("text") or "", "tool_calls": [
                    {"id": c.get("id", ""), "type": "function",
                     "function": {"name": c.get("name", ""), "arguments": json.dumps(c.get("args") or {})}}
                    for c in calls
                ]})  # fmt: skip
                for c in calls:
                    name = str(c.get("name", ""))
                    if name not in TOOLS:
                        result = {"ok": False, "text": f"There is no tool {name[:40]}. Use {' or '.join(TOOLS)}."}
                    else:
                        args = c.get("args") if isinstance(c.get("args"), dict) else {}
                        result = tool(name, args)
                    if name == "northhold_change":
                        self.did.append(result)
                        if result.get("ok"):
                            yield {"t": "did"}
                    messages.append({"role": "tool", "tool_call_id": c.get("id", ""), "name": name,
                                     "content": json.dumps(result, ensure_ascii=False)})  # fmt: skip
            else:
                why = why or "The answer used too many steps."
        except ChatError as e:
            why = str(e)
        except Exception as e:  # whatever it was: the page is told, and the next message has its turn
            print(f"chat: {e!r}", flush=True)
            why = "The talk broke off."
        finally:
            try:
                did = [d["text"] for d in self.did if d.get("ok")]
                if not said.strip() and not why and not did:
                    why = "No answer came."
                self._keep_line(who="agent", text=said.strip(), did=did, **({"error": why} if why else {}))
            finally:
                self.busy.release()
        if why:
            yield {"t": "error", "text": why}
        yield {"t": "end"}
