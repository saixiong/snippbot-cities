"""Northhold on this computer: its page, and the city behind it.

    python server/northhold_page.py --page <built page> --run <a folder of its own> --port 5261 [--pretend]

A trial server for one person. It answers this computer only, keeps the city in files of its own in ``--run`` (a
new one begins there if there is none), and lives on by itself, an hour of the city each minute (``--pace``); of
what was missed while the server was off, at most the last 480 hours are caught up with (``MOST_AT_ONCE``), and the
news says how many were passed over. ``--pretend`` or ``--model-url`` add the chat
(``northhold_chat.py``); without them none is offered. It never connects to a Snippbot. Needs only Python 3.12 and
the ``cities`` folder.
"""

from __future__ import annotations

import argparse
import hashlib
import importlib
import importlib.util
import json
import shutil
import signal
import sqlite3
import sys
import threading
import time
from collections.abc import Callable
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlsplit

import cityrules
import northhold_chat

PACKAGE = cityrules.PACKAGE

BODY = 4096  # bytes
SAID = northhold_chat.SEEN + 1_000_000  # a message: the screen in words, and a picture of it
NEWS = 300
LOOK = 5.0  # seconds between looks at the clock
PAST = 8  # last things told of each place
WAIT = 20.0  # seconds a browser may keep the server waiting
API = "/api/northhold"


def _event(row: dict[str, Any]) -> dict[str, Any]:
    return {k: row[k] for k in ("id", "hour", "who", "place", "action", "told", "changes")}


class City:
    """The city's file, and what the page is told about it."""

    def __init__(self, package: Path, run: Path, work: Path | None = None, pace: float = 60.0, seed: int = 7) -> None:
        cityrules.load(package)
        self.base: Any = importlib.import_module("cities.northhold")
        self.trade: Any = importlib.import_module("cities.northhold_trade")
        self.days: Any = importlib.import_module("cities.northhold_days")
        self.acts: Any = importlib.import_module("cities.northhold_acts")
        self.folk: Any = importlib.import_module("cities.northhold_folk")
        self.rooms: Any = importlib.import_module("cities.northhold_rooms")
        self.life: Any = importlib.import_module("cities.northhold_life")
        self.refused: Any = importlib.import_module("cities").TownError
        self.talk: northhold_chat.Talk | None = None
        self.pace, self.lock = pace, threading.Lock()
        self.changes = int(time.time())  # goes up with every change, also over a new start
        (work or run).mkdir(parents=True, exist_ok=True)
        self._mine = self._alone((work or run) / "northhold-page.lock")
        self.first = run / "northhold.db"  # how the city began; never written to
        if not self.first.exists():
            run.mkdir(parents=True, exist_ok=True)
            self._begin(seed)
        self.work = (work or run) / "northhold-page.db"
        self.city: Any = None
        self.mark = (work or run) / "northhold-page.from"
        same = self.work.exists() and self.mark.exists() and self.mark.read_text() == self._made()
        self.open(fresh=not same)

    @staticmethod
    def _alone(path: Path) -> sqlite3.Connection:
        """Two servers in one folder would take the city from under each other."""
        held = sqlite3.connect(path, timeout=0, isolation_level=None, check_same_thread=False)
        try:
            held.execute("BEGIN EXCLUSIVE")
        except sqlite3.OperationalError as e:
            held.close()
            raise SystemExit(f"Another server has the city in {path.parent} open.") from e
        return held

    def close(self) -> None:
        self.city.close()
        self._mine.close()

    def _begin(self, seed: int) -> None:
        new = self.first.with_suffix(".new")
        new.unlink(missing_ok=True)
        city = self.life.Hold(str(new), seed)
        city.advance(24)
        city.arrive(self.base.VISITOR, "You")
        city.close()
        new.replace(self.first)

    def _made(self) -> str:
        return hashlib.sha256(self.first.read_bytes()).hexdigest()

    def open(self, *, fresh: bool) -> None:
        new = self.work.with_suffix(".new")
        if fresh:
            shutil.copyfile(self.first, new)
        paused = self.city and not self.city.running
        if self.city:
            self.city.close()
        try:
            if fresh:
                for left in ("-journal", "-wal", "-shm"):
                    self.work.with_name(self.work.name + left).unlink(missing_ok=True)
                new.replace(self.work)
                made = self._made()
                if not self.mark.exists() or self.mark.read_text() != made:
                    mark = self.mark.with_suffix(".new")
                    mark.write_text(made)
                    mark.replace(self.mark)
        finally:
            if self.work.exists() or not self.city:
                self.city = self.life.Hold(str(self.work))
        self.city.arrive(self.base.VISITOR, "You")
        if paused:
            self.city.run(False, time.time(), self.pace)

    def state(self) -> dict[str, Any]:
        """What the page gets, field by field as ``src/hold/page/types.ts`` has it. Nobody's ``hides`` is in it."""
        b, s = self.base, self.city.state()
        folk = self.city.record(NEWS, folk=True)
        keep = ("id", "name", "folk", "tier", "job", "work", "start", "end", "traits", "history", "drive", "skills")
        names = {p["id"]: p["name"] for p in b.PLACES} | {p["id"]: p["name"] for p in b.PEOPLE}
        t = s["trade"]
        return {
            "changes": self.changes, "name": b.DATA["city"], "about": b.DATA["about"], "hour": s["hour"],
            "clock": b.clock(s), "weather": b.weather(s), "warmth": b.warmth(s), "sky": self.days.sky(s),
            "coming": b.coming(s), "running": self.city.running,
            "kingsnight": {"on": b.kingsnight(s), "next": b.next_kingsnight(s)},
            "names": names,
            "links": [{"id": k, "cut": bool(s["cut"].get(k)), "when": v} for k, v in self.trade.LINKS.items()],
            "watch": t["watch"], "trolley": {"runs": self.trade.trolley_runs(s), "worn": t["trolley"]},
            "boats": self.trade.boats_today(s), "doing": self.trade.stands(s), "buildings": self.trade.shown(s),
            "places": [
                {
                    "id": p["id"], "name": p["name"], "tier": p["tier"], "what": p["what"],
                    "now": self.days.place_now(s, p["id"]),
                    "past": [_event(x) for x in self.city.record(PAST, place=p["id"], but=("go",))],
                    "actions": [
                        {"id": a, "name": self.acts.ACTIONS[a].name, "what": self.acts.ACTIONS[a].what,
                         "items": list(self.acts.ACTIONS[a].items), "words": self.acts.ACTIONS[a].words}
                        for a in self.acts.actions_at(s, p["id"])
                    ],
                }
                for p in b.PLACES
            ],
            "people": [
                {k: p[k] for k in keep} | {"at": self.days.where_is(s, p["id"])} for p in b.PEOPLE
            ],
            "visitors": [
                {"id": who, "name": s["names"][who], "at": at, "coin": s["coin"].get(who, 0),
                 "carries": [self.acts.thing(k, n) for k, n in s["bags"].get(who, {}).items() if n]}
                for who, at in s["where"].items()
            ],
            "record": [_event(x) for x in self.city.record(200, folk=False)],
            "news": [_event(x) for x in folk], "talks": self.city.talks(60),
            "made": self.rooms.shown(s),
        }  # fmt: skip

    def inside(self, where: str) -> dict[str, Any]:
        got: dict[str, Any] = self.folk.inside(self.city.state(), where)
        return got

    def known(self, where: str) -> bool:
        return where in self.base.PLACE or where in self.base.HOUSE

    def make(self, order: Any, there: dict[str, int] | None = None) -> tuple[bool, str]:
        try:
            text = self.city.make(order, there)
            self.changes += 1
            return True, text
        except self.refused as e:
            return False, str(e)

    def looked(self, seen: dict[str, Any]) -> str:
        """What the person has on the screen, in words, with what the city knows of it."""
        b, s = self.base, self.city.state()
        where, out = seen["id"], []
        if seen["what"] == "city":
            ways = {"trolley": "from the water trolley", "boat": "from a flying boat", "caravan": "with a caravan",
                    "walk": "walking the streets"}  # fmt: skip
            level = f", looking at {b.TIERS[seen['level']]}" if seen.get("level") is not None else ""
            out.append(f"The user sees the whole city {ways.get(seen['from'] or '', 'from outside')}{level}.")
            if seen["near"]:
                out.append(f"Names on the picture: {', '.join(seen['near'])}.")
            if where:
                out.append(f"They picked {b.spot_name(where)}.")
        else:
            how = "its inside, cut open" if seen["what"] == "inside" else "its outside"
            out.append(f"The user is at {b.spot_name(where)} and sees {how}.")
        if where:
            out.append(self.folk.in_words(s, where))
            out += [f"Changed by the user: {x}" for x in self.rooms.in_words(s, where)]
        at = seen["floor"]
        for i, f in enumerate(seen["floors"]):
            if at not in ("all", i):
                out.append(f"Floor {i + 1}, {f['name']}: {f['use']}.")
                continue
            folk = "; ".join(f"{p['name']} ({'out now' if p['out'] else p['does']})" for p in f["people"])
            out.append(
                f"Floor {i + 1}, {f['name']}: {f['use']}. In it: {', '.join(f['things']) or 'nothing'}."
                f" People: {folk or 'nobody'}."
            )
        cut = [self.trade.LINKS[k] for k, v in s["cut"].items() if v]
        if cut:
            out.append("Cut by the user: " + "; ".join(cut) + ".")
        out.append(f"It is {b.clock(s)}, lit as at {int(seen['light']):02d}:00. {self.days.sky(s)}")
        return "\n".join(out)

    def tool(self, name: str, args: dict[str, Any]) -> dict[str, Any]:
        """One of the chat's two tools, called in this process by the talk. Waits for the page outside the lock."""
        talk = self.talk
        assert talk
        seen = talk.used(self.changes)
        with self.lock:
            seen = seen and northhold_chat.as_drawn(seen, self.changes)
            if name == "northhold_look":
                return {"ok": True, "text": self.looked(seen) if seen else "Nobody has the page open."}
            try:
                o = northhold_chat.order(args, seen, self.folk.find)
            except self.refused as e:
                return {"ok": False, "text": f"Not done: {e}"}
            ok, text = self.make(o, northhold_chat.there(o, seen))
        return {"ok": ok, "text": text if ok else f"Not done: {text}"}

    def post(self, path: str, body: dict[str, Any]) -> tuple[bool, str]:
        b, you = self.base, self.base.VISITOR
        if path == "/act":
            place = str(body.get("place", ""))
            if place not in b.PLACE:
                return False, "There is no such place."

            def step(state: Any) -> Any:
                """The way there is part of it, so a refusal changes nothing at all."""
                there, went = self.acts.go(state, you, place)
                if not went.ok:
                    return state, went
                new, done = self.acts.act(there, you, str(body.get("action")), str(body.get("item", ""))[:200])
                return (new if done.ok else state), done

            done = self.city.do(step)
            # What a visitor did changes the city: an open card is asked for again.
            if done.ok:
                self.changes += 1
            return done.ok, done.text
        if path == "/wait":
            hours = body.get("hours")
            if not isinstance(hours, int) or isinstance(hours, bool) or not 1 <= hours <= 24:
                return False, "Between one hour and a day at a time."
            self.city.advance(hours)
            return True, f"It is {b.clock(self.city.state())}."
        if path == "/jump":
            if body.get("to") != "kingsnight":
                return False, "One can jump to Kingsnight."
            s = self.city.state()
            if b.kingsnight(s):
                return False, "It is Kingsnight now."
            self.city.advance(b.next_kingsnight(s) - s["hour"])
            return True, "Kingsnight: the great games in the Pit, the ball in Northhead, boats with guests."
        if path == "/run":
            on = body.get("on")
            if not isinstance(on, bool):
                return False, "On or off."
            self.city.run(on, time.time(), self.pace)
            return True, "Time goes by itself again." if on else "Time stands still."
        if path == "/change":
            return self.make(body.get("order"))
        if self.talk and not self.talk.busy.acquire(blocking=False):
            return False, "The chat is still at work in the city. Put it back when it is done."
        try:
            self.changes += 1
            self.open(fresh=True)
            if self.talk:
                self.talk.forget()
        finally:
            if self.talk:
                self.talk.busy.release()
        return True, "The city is back to how it began."


def handler(city: City, page: Path, port: int) -> type[SimpleHTTPRequestHandler]:
    own = {f"127.0.0.1:{port}", f"localhost:{port}"}

    class Page(SimpleHTTPRequestHandler):
        extensions_map = {**SimpleHTTPRequestHandler.extensions_map, **cityrules.TYPES}
        def __init__(self, *args: Any, **kw: Any) -> None:
            super().__init__(*args, directory=str(page), **kw)

        def setup(self) -> None:
            self.timeout = WAIT
            super().setup()

        def end_headers(self) -> None:
            self.send_header("X-Frame-Options", "DENY")
            self.send_header("Content-Security-Policy", "frame-ancestors 'none'")
            self.send_header("X-Content-Type-Options", "nosniff")
            super().end_headers()

        def log_message(self, format: str, *args: Any) -> None:
            pass

        def send(self, code: int, value: Any) -> None:
            data = json.dumps(value, ensure_ascii=False).encode()
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(data)

        def answer(self, make: Callable[[], Any]) -> None:
            """Made under the lock and sent after it: a slow browser keeps nobody else waiting."""
            try:
                with city.lock:
                    value = make()
            except Exception as e:
                print(f"{self.path}: {e!r}", flush=True)
                return self.send(500, {"error": "That went wrong here. Load the page again."})
            self.send(200, value)

        def do_GET(self) -> None:  # noqa: N802
            if self.headers.get("Host") not in own:
                return self.send(403, {"error": "This page is for this computer only."})
            try:
                url = urlsplit(self.path)
            except ValueError:
                return self.send(400, {"error": "That can't be read."})
            if url.path == f"{API}/state":
                return self.answer(lambda: city.state())
            if url.path == f"{API}/chat":
                return self.send(200, {"on": False} if not city.talk else {"on": True, **city.talk.shown()})
            if url.path == f"{API}/inside":
                where = parse_qs(url.query).get("of", [""])[0]
                if not city.known(where):
                    return self.send(404, {"error": "There is no such building."})
                return self.answer(lambda: city.inside(where))
            if url.path.startswith(API):
                return self.send(404, {"error": "There is no such thing here."})
            if url.path == "/":
                self.path = "/northhold.html"
            super().do_GET()

        def do_HEAD(self) -> None:  # noqa: N802
            self.send(405, {"error": "Only the page itself asks here."})

        def say(self, body: dict[str, Any]) -> None:
            talk, text = city.talk, body.get("text")
            if not talk:
                return self.send(400, {"error": "No chat is set up."})
            text = text.encode("utf-8", "ignore").decode().strip() if isinstance(text, str) else ""
            if not text or len(text) > northhold_chat.LONGEST:
                return self.send(400, {"error": f"A message has 1 to {northhold_chat.LONGEST} characters."})
            try:
                seen = northhold_chat.read_seen(body.get("seen"), city.known)
                if seen["what"] != "city" and not seen["id"]:
                    raise northhold_chat.ChatError("There is no such building.")
            except northhold_chat.ChatError as e:
                return self.send(400, {"error": str(e)})

            def look() -> str:
                with city.lock:
                    return city.looked(northhold_chat.as_drawn(seen, city.changes))

            self.send_response(200)
            self.send_header("Content-Type", "application/x-ndjson; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            gone = False
            for piece in talk.say(text, seen, look, city.tool, northhold_chat.picture(body.get("shot"))):
                if not gone:
                    try:
                        self.wfile.write(json.dumps(piece).encode() + b"\n")
                        self.wfile.flush()
                    except OSError:
                        gone = True

        def do_POST(self) -> None:  # noqa: N802
            origin = self.headers.get("Origin", "")
            kind = self.headers.get("Content-Type", "").split(";")[0].strip()
            if (
                self.headers.get("Host") not in own
                or origin.removeprefix("http://") not in own
                or kind != "application/json"
            ):
                return self.send(403, {"error": "This page is for this computer only."})
            path = self.path.removeprefix(API) if self.path.startswith(API + "/") else ""
            try:
                size = int(self.headers.get("Content-Length", ""))
                most = {"/chat": SAID, "/seen": northhold_chat.SEEN}.get(path, BODY)
                body = json.loads(self.rfile.read(size)) if 0 < size <= most else None
            except (ValueError, RecursionError, OSError):
                body = None
            if path == "/chat" and isinstance(body, dict):
                return self.say(body)
            if path == "/seen" and isinstance(body, dict):
                try:
                    seen = northhold_chat.read_seen(body.get("seen"), city.known)
                except northhold_chat.ChatError as e:
                    return self.send(400, {"error": str(e)})
                if city.talk and (seen["id"] or seen["what"] == "city"):
                    city.talk.tell(seen)
                return self.send(200, {})
            if path not in ("/act", "/wait", "/jump", "/run", "/reset", "/change") or not isinstance(body, dict):
                return self.send(400, {"error": "That can't be read."})

            def done() -> dict[str, Any]:
                ok, text = city.post(path, body)
                return {"ok": ok, "text": text, "state": city.state()}

            self.answer(done)

    return Page


def main() -> None:
    parser = argparse.ArgumentParser(description=(__doc__ or "").splitlines()[0])
    parser.add_argument("--page", type=Path, required=True, help="the built page")
    parser.add_argument("--run", type=Path, required=True, help="the city's own folder")
    parser.add_argument("--seed", type=int, default=7, help="of a new city")
    parser.add_argument("--port", type=int, default=5261)
    parser.add_argument("--pace", type=float, default=60.0, help="seconds to an hour of the city")
    parser.add_argument("--package", type=Path, default=PACKAGE)
    parser.add_argument("--pretend", action="store_true", help="a chat with a pretend model made of rules")
    parser.add_argument("--model-url", default="", help="an OpenAI-compatible model on this computer")
    parser.add_argument("--model", default="", help="its model id")
    parser.add_argument("--vision", action="store_true", help="that model can see pictures")
    o = parser.parse_args()
    if o.pace < 1:
        parser.error("--pace: a second or more")
    city = City(o.package, o.run, pace=o.pace, seed=o.seed)
    try:
        if o.model_url:
            model: Any = northhold_chat.LocalModel(o.model_url, o.model, sees=o.vision)
            city.talk = northhold_chat.Talk(model, o.run / "northhold-chat.json")
        elif o.pretend:
            city.talk = northhold_chat.Talk(northhold_chat.PretendModel(), o.run / "northhold-chat.json")
    except northhold_chat.ChatError as e:
        parser.error(str(e))

    def clock() -> None:
        while True:
            try:
                more = 1
                while more:
                    with city.lock:
                        more = city.city.catch_up_a_day(time.time(), o.pace)
            except Exception as e:
                print(f"clock: {e!r}", flush=True)
            time.sleep(LOOK)

    threading.Thread(target=clock, daemon=True).start()
    server = Server(("127.0.0.1", o.port), handler(city, o.page, o.port))
    print(f"http://127.0.0.1:{o.port}/", flush=True)
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))
    cityrules.serve(server)


class Server(ThreadingHTTPServer):
    """The page server. A browser opens many connections at once (the page's modules): with socketserver's listen queue
    of 5 the rest were reset and a module went missing, so the queue takes 128."""

    request_queue_size = 128
    daemon_threads = True


if __name__ == "__main__":
    main()
