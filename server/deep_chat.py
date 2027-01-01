"""A chat about the city under the mountain with an agent of a Snippbot: the go-between of the page's own server.

    DEEP_CHAT_USER=… DEEP_CHAT_PASSWORD=… python server/deep_page.py … --snippbot http://127.0.0.1:18801

The browser never sees the way into Snippbot. It sends a message with what is on its screen, in words and as
a picture; this file passes them on as the page the message came from and hands the answer back as it is
written. The agent gets two tools, one to look and one to change. Both come back to this server with a key
that is made anew at each start, and a change goes through ``deep_rooms`` like any other. The Snippbot has to be
named: there is no address it would try by itself. The one in daily use (port 18781) is refused unless ``live`` says
that its owner allowed it. The go-between is the same as in ``skerry_chat.py``. Standard library only.
"""

from __future__ import annotations

import base64
import contextlib
import http.client
import json
import re
import secrets
import threading
import time
import urllib.error
import urllib.request
import uuid
from collections.abc import Callable, Iterator, Mapping
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

LIVE = (18781, 5173, 6173)  # the daemon, and the page server for work on the UI, which leads to it
KEEP = 80  # lines of the talk
LONGEST = 2000  # characters of a message
SEEN = 2_000_000  # bytes of what is on the screen: more than read_seen keeps of it
PICTURE = 700_000  # bytes
KEY = "X-Deep-Key"
TOOLS = ("deep_look", "deep_change")
WHAT = ("city", "outside", "inside")
REDRAWN = 4.0  # seconds the page has to say what is there after a change
TURN = 300.0  # seconds an answer may take while it is being written
SILENT = 240.0  # and how long nothing at all may come
ENDING = 10.0  # and how long one that was given up may take to end

# How to answer here. It goes with every message, for a chat has no place of its own for it.
MANNER = (
    "(Sent from the page of a small made-up city under a mountain that I look after. The page that comes with this"
    " message says exactly what is on my screen now, and the picture, if there is one, shows it. Exact format, please:"
    " one to three plain sentences as talk, with no headings, lists, summary, next steps or State line. Speak of the"
    " city as a place, not of the page. If I ask for something to be different, do it with deep_change right away and"
    " say what it did. If it can't be done, say so and what could be done instead.)"
)
_FIELDS = {
    "do": (
        "What to do. add_room: a new room on top (kind, name). take_room: takes the highest added room off. furnish:"
        " makes a floor another kind of room (floor, kind). add_thing: puts things on a floor (floor, what, count,"
        " colour). take_thing: takes things away (floor, what or 'all', count or 'all'). paint: walls, floor and"
        " brightness (floor or 'all', walls, base, light). shut: stops one of the big machines, and with it all that"
        " it drives (where). start: lets it go again (where). mood: what the mountain does (mood, hours). light: the"
        " hour the city is lit as (hour). undo: takes back the last change."
    ),
    "where": "The building, place or machine, by name. Leave it out for the one the user is looking at.",
    "floor": "The floor as the user counts it: 1 is the lowest. Leave it out for the one looked at.",
    "kind": "Which room: den, cookpit (a kitchen), bunks, tinker, scrolls (a library), fungus (mushroom beds),"
    " armoury, trophy, drums, vault, lookout and so on.",
    "name": "A name for the new room, if the user gave one.",
    "what": "Which thing: table, chair, armchair, hammock, bed, chest, shelves, rug, standing lamp, potted mushroom,"
    " fire pit, gear stand, armour stand, crystal, gong and so on.",
    "count": "How many.",
    "colour": "A plain colour word such as rust, teal or dark green, or #rrggbb.",
    "walls": "The colour of the walls.",
    "base": "What one walks on: planks, slabs, plates or hides.",
    "light": "How bright the floor is: 1 is as always, 0.4 dim, 1.8 bright.",
    "mood": "calm, surge (too much lava), ash, gas, quake, closed (no daylight and no ships), or own for the"
    " mountain's own moods.",
    "hours": "How many hours the mood stays.",
    "hour": "An hour from 0 to 24, or dawn, noon, sunset, night, or own for the city's own hour.",
}


class ChatError(Exception):
    """The reason in words, for the person."""

    def __init__(self, text: str, code: int = 0) -> None:
        super().__init__(text)
        self.code = code  # what Snippbot answered with, if it did


def order(
    args: Mapping[str, str], seen: Mapping[str, Any] | None, find: Callable[[str], str]
) -> dict[str, Any]:
    """The order in a tool call. What was left out is filled in from what the person looks at.
    ``find`` turns the name of a building into its id."""
    # Snippbot leaves the holes in the address of what the agent didn't say.
    got = {
        k: v.strip() for k, v in args.items() if v.strip() and not re.fullmatch(r"\{\{.*\}\}", v)
    }
    do = got.get("do", "")
    if do not in ("mood", "light", "undo"):
        if not got.get("where") and seen and seen["id"]:
            got["where"] = seen["id"]
        elif got.get("where") and do not in ("shut", "start"):  # machines have names of their own
            got["where"] = find(got["where"])
        here = seen if seen and seen["id"] == got.get("where") else None
        if do in ("furnish", "add_thing", "take_thing", "paint") and not got.get("floor") and here:
            one = (
                here["floor"] if here["floor"] != "all" else 0 if len(here["floors"]) == 1 else None
            )
            if one is not None:
                got["floor"] = str(int(one) + 1)
    wanted: dict[str, tuple[str, ...]] = {
        "add_room": ("where", "kind", "name"), "take_room": ("where",),
        "furnish": ("where", "floor", "kind"),
        "add_thing": ("where", "floor", "what", "count", "colour"),
        "take_thing": ("where", "floor", "what", "count"),
        "paint": ("where", "floor", "walls", "base", "light"),
        "shut": ("where",), "start": ("where",), "mood": ("mood", "hours"), "light": ("hour",),
        "undo": (),
    }  # fmt: skip
    return {"do": do} | {k: got[k] for k in wanted.get(do, ()) if k in got}


def _line(value: Any, most: int = 80) -> str:
    """One line without marks, and without half a character, which can't be written down or sent on."""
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
        rows = {
            k: f[k] if isinstance(f.get(k), list) else [] for k in ("rooms", "things", "people")
        }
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
    floor = (
        at if isinstance(at, int) and not isinstance(at, bool) and 0 <= at < len(floors) else "all"
    )
    light, drawn_at = raw.get("light"), raw.get("changes")
    near: Any = raw.get("near")
    near = near if isinstance(near, list) else []
    return {
        "what": raw["what"], "id": where, "floor": floor, "floors": floors if where else [],
        "near": [x for x in (_line(n) for n in near[:24]) if x],
        "light": float(light) if isinstance(light, int | float) and 0 <= light <= 24 else 12.0,
        # None: nothing is drawn there, so nobody need wait for it.
        "changes": drawn_at if isinstance(drawn_at, int) and not isinstance(drawn_at, bool) else None,
        "from": raw["from"] if raw.get("from") in ("lift", "cart", "ship", "lava") else None,
    }  # fmt: skip


_NUMBER = re.compile(r"[0-9]{1,4}")  # isdigit() takes more than int() does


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
    """What stands on the floor of an order, if the page drew that floor and told."""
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


class _Stay(urllib.request.HTTPRedirectHandler):
    """Nobody is sent on to another address: the sign-in would go with it."""

    def redirect_request(self, *_: Any) -> None:
        return None


# Straight to this computer: a proxy that is set for the web never sees the sign-in.
_HERE = urllib.request.build_opener(urllib.request.ProxyHandler({}), _Stay())


class Talk:
    """One conversation in one Snippbot."""

    def __init__(
        self, base: str, user: str, password: str, here: str, keep: Path,
        *, name: str = "The underground city", model: str = "", agent: str = "", vision: bool = False,
        live: bool = False,
    ) -> None:  # fmt: skip
        url = urlsplit(base)
        if url.scheme != "http" or url.hostname not in ("127.0.0.1", "localhost") or not url.port:
            raise ChatError(
                "Snippbot has to be on this computer: http://127.0.0.1:18801, for example."
            )
        if url.port in LIVE and not live:
            raise ChatError("That is the Snippbot in daily use. It is only connected with --live.")
        self.base, self.here, self.keep = base.rstrip("/"), here.rstrip("/"), keep
        self._user, self._password = user, password
        self.name, self.model, self.agent, self.vision = name, model, agent, vision
        self.key = secrets.token_urlsafe(32)
        # What the message that is being answered was sent from. It stays that building, also when the
        # person goes on to another; what stands in it is told anew after each change.
        self.seen: dict[str, Any] | None = None
        self._told = threading.Condition()
        self.did: list[dict[str, Any]] = []  # by its tools, in the answer that is being written
        self.busy = threading.Lock()
        # Held while a tool changes the city, and while an answer ends: a change belongs to an answer or isn't made.
        self.hands = threading.Lock()
        self._answers = 0
        self.answer = 0  # the number of the one its tools may work for now, or none
        self._turn_id = ""  # and what Snippbot calls it
        self._left: tuple[str, str] | None = (
            None  # the conversation and turn of one that was given up
        )
        self._token = self._chat = ""
        self._tools = False
        self.lines: list[dict[str, Any]] = []
        with contextlib.suppress(OSError, ValueError, KeyError, TypeError):
            kept = json.loads(keep.read_text(encoding="utf-8"))
            self.lines = kept["lines"][-KEEP:]
            if (
                kept.get("model") == model
            ):  # it goes on where it was, unless another one is asked for
                self._chat = str(kept.get("chat") or "")
            if self.lines and self.lines[-1]["who"] == "you":  # the server was stopped in between
                self.lines.append(
                    {"who": "agent", "text": "", "did": [], "error": "The answer broke off."}
                )
                self._left = (self._chat, "") if self._chat else None

    # ── Snippbot ──
    def _open(self, method: str, path: str, body: Any = None, *, kind: str = "application/json",
              timeout: float = 30) -> Any:  # fmt: skip
        data = (
            body if isinstance(body, bytes) else None if body is None else json.dumps(body).encode()
        )
        ask = urllib.request.Request(self.base + path, data=data, method=method)
        if data is not None:
            ask.add_header("Content-Type", kind)
        if self._token:
            ask.add_header("Authorization", f"Bearer {self._token}")
        try:
            return _HERE.open(ask, timeout=timeout)
        except urllib.error.HTTPError as e:
            if e.code == 401:
                self._token = ""
            raise ChatError(f"Snippbot refused that ({e.code}).", e.code) from e
        except OSError as e:
            raise ChatError("Snippbot can't be reached.") from e

    def _ask(self, method: str, path: str, body: Any = None, **kw: Any) -> Any:
        with self._open(method, path, body, **kw) as r:
            return json.loads(r.read() or b"null")

    def _ready(self) -> None:
        """Signed in, with the two tools and a conversation that has only those."""
        if not self._token:
            self._token = self._ask(
                "POST", "/api/auth/login", {"username": self._user, "password": self._password}
            )["token"]
        until = time.monotonic() + ENDING
        while not self._over():  # it would find the tools with their new key
            if time.monotonic() > until:
                raise ChatError("The last answer is still being stopped. Try again in a moment.")
            time.sleep(0.2)
        if not self._tools:
            self._drop_tools()
            for name in TOOLS:
                self._ask("POST", "/api/settings/skills/custom", self._tool(name))
            self._tools = True
        if self._chat:
            return
        agent = self.agent
        if not agent:
            agent = self._ask("GET", "/api/agents/all")[0]["id"]
        only = {"mode": "allowlist", "tools": list(TOOLS), "include_core": False}
        made = self._ask("POST", "/api/chat/conversations", {
            "agent_id": agent, "title": self.name, "metadata": {"tool_profile_override": only},
        })  # fmt: skip
        here = f"/api/chat/conversations/{made['id']}"
        try:
            if self.model:
                self._ask("PUT", here, {"model_override": self.model})
            self._ask("PUT", f"{here}/execution-mode", {"mode": "auto_edit"})
        except ChatError:  # it is ready, or it isn't there
            with contextlib.suppress(ChatError, ValueError):
                self._ask("DELETE", here)
            raise
        self._chat = str(made["id"])
        self._write()  # so a server that is stopped now goes on in it

    def _tool(self, name: str) -> dict[str, Any]:
        if name == "deep_look":
            what, fields = (
                f"Looks at what the user has on the screen in {self.name}, the city under the mountain: the building or"
                " place, its floors, what stands on them and who is there. Use it when you need to know more than the"
                " page that came with the message says, and after a change.",
                {},
            )
        else:
            what, fields = (
                f"Changes {self.name}, the city under the mountain the user is looking at: rooms, furnishings, paint, the"
                " mountain's mood, the light, and which machines stand still. Use it whenever the user asks for"
                " something in the city or a building to be different. It is drawn at once, is saved, and can be"
                " undone. Call it once for each change. Answer the user in one or two short sentences with what it"
                " says it did; never say something changed when it was refused.",
                _FIELDS,
            )
        holes = "&".join(f"{k}={{{{{k}}}}}" for k in fields)
        return {
            "name": name, "description": what,
            "input_schema": {
                "type": "object",
                "properties": {k: {"type": "string", "description": v} for k, v in fields.items()},
                "required": ["do"] if fields else [],
            },
            "execution_type": "http",
            "execution_config": {
                "method": "POST", "url": f"{self.here}/api/deep/tool/{name}" + (f"?{holes}" if holes else ""),
                "headers": {KEY: self.key}, "timeout": 30,
            },
        }  # fmt: skip

    def _drop_tools(self) -> None:
        """Those of an earlier start have an old key."""
        for t in self._ask("GET", "/api/settings/skills/custom"):
            if t.get("name") in TOOLS:
                self._ask("DELETE", f"/api/settings/skills/custom/{t['id']}")

    # ── the talk ──
    def shown(self) -> dict[str, Any]:
        return {"lines": self.lines, "busy": self.busy.locked(), "sees": self.vision}

    def _keep_line(self, **line: Any) -> None:
        # The two halves of a character can come in two pieces.
        for k in line.keys() & {"text", "error"}:
            line[k] = line[k].encode("utf-16", "surrogatepass").decode("utf-16", "replace")
        self.lines = [*self.lines, line][-KEEP:]
        self._write()

    def _write(self) -> None:
        new = self.keep.with_suffix(".new")
        try:
            kept = {"chat": self._chat, "model": self.model, "lines": self.lines}
            new.write_text(json.dumps(kept, ensure_ascii=False), encoding="utf-8")
            new.replace(self.keep)
        except OSError as e:  # the talk goes on without a copy
            print(f"chat: {e!r}", flush=True)

    def forget(self) -> None:
        self.lines, self._chat = [], ""
        self.keep.unlink(missing_ok=True)

    def tell(self, seen: dict[str, Any]) -> None:
        """What the page shows now that something was changed."""
        with self._told:
            if not self.busy.locked() or not self.seen or seen["id"] != self.seen["id"]:
                return
            if (seen["changes"] or 0) < (self.seen["changes"] or 0):  # it was long on its way
                return
            at = self.seen["floor"]
            self.seen = seen | {"floor": at if at != "all" and at < len(seen["floors"]) else "all"}
            self._told.notify_all()

    def used(self, changes: int) -> dict[str, Any] | None:
        """A tool begins: what is on the screen, once the page has drawn the city's last change, which has this
        number. If the page doesn't say so, what stands in the building isn't known."""
        with self._told:
            if self.seen and self.seen["changes"] is not None:
                self._told.wait_for(
                    lambda: bool(self.seen and (self.seen["changes"] or 0) >= changes), REDRAWN
                )
            return self.seen and as_drawn(self.seen, changes)

    def _over(self) -> bool:
        """Whether the answer that was given up is over in Snippbot as well; it is told to be. By its number:
        a stop without one could hit the next."""
        if not self._left:
            return True
        chat, turn = self._left
        here = f"/api/chat/conversations/{chat}/turn"
        try:
            if not turn:  # it broke off before Snippbot said it
                now = self._ask("GET", here, timeout=10)["turn"]
                turn = str(now["turn_id"]) if now else ""
                self._left = (chat, turn)
            over = not turn or self._ask("POST", f"{here}/stop", {"turn_id": turn}, timeout=10)["already_done"]  # fmt: skip
        except ChatError as e:
            if e.code != 404:
                raise
            over = True  # with its conversation
        if over:
            self._left = None
        return bool(over)

    def _stop(self) -> None:
        """The first word of it. Whether it is over is asked before the next message."""
        self._left, self._turn_id = (self._chat, self._turn_id), ""
        with contextlib.suppress(
            ChatError, OSError, ValueError, KeyError, TypeError, http.client.HTTPException
        ):
            self._over()

    def _new_key(self) -> None:
        """An answer that went wrong can still have calls on their way. They have the old key, and the next
        message gives the tools a new one."""
        with self.hands:
            self.answer, self.key, self._tools = 0, secrets.token_urlsafe(32), False

    def say(
        self, text: str, seen: dict[str, Any], look: Callable[[], str], shot: bytes | None
    ) -> Iterator[dict[str, Any]]:
        """One message and its answer, piece by piece: ``kept`` (it was written down), ``text``, ``did``, ``error`` and
        ``end``. ``look`` puts the screen in words; it is asked once nobody can put the city back any more."""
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
            for again in (False, True):
                try:
                    self._ready()
                    for kind, value in self._turn(text, page, shot):
                        if kind == "text":
                            said += value
                            yield {"t": "text", "text": value}
                        elif kind == "did":
                            yield {"t": "did"}
                        else:
                            why = value
                    break
                except ChatError as e:
                    # The sign-in ran out, or somebody deleted the conversation: once more from the start.
                    if again or said or self.did or e.code not in (401, 404):
                        raise
                    if e.code == 404:
                        self._chat = ""
        except ChatError as e:
            why = str(e)
        except (
            Exception
        ) as e:  # whatever it was: the page is told, and the next message has its turn
            print(f"chat: {e!r}", flush=True)
            why = "The talk with Snippbot broke off."
        finally:
            try:
                with self.hands:
                    self.answer = 0
                    did = [d["text"] for d in self.did if d["ok"]]
                if not said.strip() and not why:
                    why = "" if did else "Snippbot gave no answer."
                if said.strip() or did or why:
                    self._keep_line(
                        who="agent", text=said.strip(), did=did, **({"error": why} if why else {})
                    )
            finally:
                self.busy.release()
        if why:
            yield {"t": "error", "text": why}
        yield {"t": "end"}

    def _turn(self, text: str, page: str, shot: bytes | None) -> Iterator[tuple[str, str]]:
        files = []
        if shot and self.vision:
            mark = uuid.uuid4().hex
            head = (
                f'--{mark}\r\nContent-Disposition: form-data; name="file"; filename="screen.jpg"\r\n'
                "Content-Type: image/jpeg\r\n\r\n"
            )
            whole = head.encode() + shot + f"\r\n--{mark}--\r\n".encode()
            got = self._ask(
                "POST", "/api/files/upload", whole, kind=f"multipart/form-data; boundary={mark}"
            )
            files = [str(got["id"])]
        body = {
            "conversation_id": self._chat, "content": f"{text}\n\n{MANNER}", "agentic": True, "attachment_ids": files,
            "page_context": {
                "url": f"{self.here}/", "title": f"{self.name}, a city under a mountain", "text": page,
                # Nobody looked through these words for traps, so they aren't called clean.
                "scan": {"level": "caution", "choice": "none", "findings": []}, "lookahead": False,
            },
        }  # fmt: skip
        until = time.monotonic() + TURN
        over = fault = False
        with self.hands:
            self._answers += 1
            self.answer, self._turn_id = self._answers, ""
        try:
            with self._open("POST", "/api/chat/messages/stream", body, timeout=SILENT) as stream:
                for name, data in self._events(stream):
                    self._turn_id = str(data.get("turn_id") or self._turn_id)
                    if time.monotonic() > until:
                        yield "error", "Snippbot took too long."
                        return
                    if name == "content_delta" and data.get("delta"):
                        yield "text", str(data["delta"])
                    elif name == "tool_result":
                        yield "did", ""
                    elif name == "approval_required":
                        # Waiting for it here would keep everybody else from writing.
                        yield "error", "Snippbot wants a yes in its own chat before it goes on."
                        return
                    elif name == "error":
                        fault = True
                        yield (
                            "error",
                            _line(data.get("error") or data.get("message"), 300)
                            or "Snippbot had a fault.",
                        )
                    elif name == "turn_done":
                        over, self._turn_id = True, ""
                        return
            yield "error", "The answer broke off."
        finally:
            if fault or not over:
                self._new_key()
            if not over:
                self._stop()

    @staticmethod
    def _events(stream: Any) -> Iterator[tuple[str, dict[str, Any]]]:
        """What comes, and nothing for each piece that says nothing, so that the time is looked at."""
        kind, rest, piece = "", b"", b"-"
        while piece:
            piece = stream.read1(65536)
            yield "", {}
            # At the end what is left is a line as well, also without its mark.
            *lines, rest = (rest + (piece or b"\n")).split(b"\n")
            for raw in lines:
                line = raw.decode("utf-8", "replace").rstrip("\r")
                if line.startswith("event:"):
                    kind = line[6:].strip()
                data = None
                if line.startswith("data:"):
                    with contextlib.suppress(ValueError):
                        data = json.loads(line[5:])
                if isinstance(data, dict):
                    yield kind or str(data.get("type", "")), data

    def close(self) -> None:
        with contextlib.suppress(ChatError, KeyError, ValueError):
            if self._token and self.answer:  # the server ends in the middle of one
                self._stop()
            if self._token:
                self._drop_tools()
