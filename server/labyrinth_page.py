"""Labyrinth on this computer: its page, and the city behind it.

    python server/labyrinth_page.py --page <built page> --run <a folder of its own> --port 5271

A trial server for one person. It answers this computer only, keeps the city in files of its own in ``--run`` (a new
one begins there if there is none), and lives it on by the clock on the wall: an hour of the city each four minutes
(``--pace``; at one a minute the people walked four times too fast), with what was missed while it was off caught up with. The chat (``labyrinth_chat.py``) runs here too: a
pretend model by default, or ``--model-url`` for an OpenAI-compatible model on this computer. It never connects to a
Snippbot. Needs only Python 3.12 and the ``cities`` folder.
"""

from __future__ import annotations

import argparse
import hashlib
import importlib
import json
import shutil
import signal
import sqlite3
import sys
import tempfile
import threading
import time
from collections.abc import Callable
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlsplit

import cityrules
import labyrinth_chat as chat

PACKAGE = cityrules.PACKAGE
BODY = 4096  # bytes
SAID = chat.SEEN + 1_000_000  # bytes of a message: the screen in words, and a picture of it
NEWS = 300
TOUR = 20  # days
LOOK = 5.0  # seconds from one look at the clock to the next
PAST = 8
WAIT = 20.0  # seconds a browser may keep the server waiting
BASE = "/api/labyrinth"


class PageServer(ThreadingHTTPServer):
    """The page asks for some forty modules at once: with Python's queue of 5 waiting connections macOS reset the rest
    (ERR_CONNECTION_RESET) and the city wasn't drawn."""

    request_queue_size = 128
    daemon_threads = True


def _event(row: dict[str, Any]) -> dict[str, Any]:
    return {k: row[k] for k in ("id", "hour", "who", "place", "action", "told", "changes")}


class City:
    """The city's file, and what the page is told about it."""

    def __init__(self, package: Path, run: Path, work: Path | None = None, pace: float = 240.0, seed: int = 7) -> None:
        cityrules.load(package)
        m = importlib.import_module
        self.rules: Any = m("cities.labyrinth")
        self.glim: Any = m("cities.labyrinth_glim")
        self.moods: Any = m("cities.labyrinth_moods")
        self.trade: Any = m("cities.labyrinth_trade")
        self.folk: Any = m("cities.labyrinth_folk")
        self.days: Any = m("cities.labyrinth_days")
        self.rooms: Any = m("cities.labyrinth_rooms")
        self.life: Any = m("cities.labyrinth_life")
        self.refused: Any = m("cities").TownError
        self.talk: chat.Talk | None = None
        self.pace, self.lock = pace, threading.Lock()
        self.changes = int(time.time())  # goes up with every change, also over a new start
        (work or run).mkdir(parents=True, exist_ok=True)
        self._mine = self._alone((work or run) / "labyrinth-page.lock")
        self.first = run / "labyrinth.db"
        if not self.first.exists():
            run.mkdir(parents=True, exist_ok=True)
            self._begin(seed)
        self.work = (work or run) / "labyrinth-page.db"
        self.city: Any = None
        self.mark = (work or run) / "labyrinth-page.from"
        same = self.work.exists() and self.mark.exists() and self.mark.read_text() == self._made()
        self.open(fresh=not same)

    @staticmethod
    def _alone(path: Path) -> sqlite3.Connection:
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
        """A new city, a day old, so that its people have something to tell."""
        new = self.first.with_suffix(".new")
        new.unlink(missing_ok=True)
        city = self.life.Labyrinth(str(new), seed)
        city.advance(24)
        city.arrive(self.rules.VISITOR, "You")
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
                self.city = self.life.Labyrinth(str(self.work))
        self.city.arrive(self.rules.VISITOR, "You")
        if paused:
            self.city.run(False, time.time(), self.pace)

    # ── what the page gets ──
    def state(self) -> dict[str, Any]:
        """Everything the page draws, field by field as ``src/laby/page/types.ts`` has it."""
        r, s = self.rules, self.city.state()
        folk = self.city.record(NEWS, folk=True)
        return {
            "changes": self.changes, "name": r.NAMES["city"], "about": r.DATA["about"], "hour": s["hour"],
            "clock": r.clock(s), "mood": self.moods.mood(s), "words": self.moods.in_words(s),
            "sky": self.moods.sky(s), "moods": self.moods.day_moods(s), "running": self.city.running,
            "coming": self.moods.forecast(s), "light": (s.get("made") or {}).get("light"),
            "kindling": {"from": self.glim._STATIONS["kindling"]["from"], "long": self.glim._STATIONS["kindling"]["long"],
                         "last": s.get("kindled", [])[-1:]},
            "glim": self.glim.shown(s), "trade": self.trade.shown(s),
            "places": [
                {
                    "id": p["id"], "name": p["name"], "sort": p["sort"], "what": p["what"],
                    "now": r.place_now(s, p["id"]),
                    "past": [_event(x) for x in self.city.record(PAST, place=p["id"], but=("go",))],
                    "actions": [{"id": a, "name": r.ACTIONS[a].name, "what": r.ACTIONS[a].what,
                                 "words": r.ACTIONS[a].words} for a in r.actions_at(s, p["id"])],
                }
                for p in r.PLACES
            ],
            "people": [
                {k: p[k] for k in ("id", "name", "kindred", "craft", "shift", "home", "work", "friends", "grudge", "look")}
                | {"at": self.folk.where_is(s, p["id"]), "doing": self.folk.doing(s, p["id"]),
                   "cord": self.folk.cord_of(s, p["id"])}
                for p in r.PEOPLE
            ],
            "visitors": [
                {"id": who, "name": s["names"].get(who, who), "at": at,
                 "carries": sorted(k for k, n in s["bags"].get(who, {}).items() if n),
                 "owes": self.trade.owes(s["trade"], who)}
                for who, at in s["where"].items()
            ],
            "crowds": self.folk.crowds(s),
            "record": [_event(x) for x in self.city.record(200, folk=False)],
            "news": [_event(x) for x in folk], "talks": self.city.talks(60),
            "made": self.rooms.shown(s),
        }  # fmt: skip

    def inside(self, where: str) -> dict[str, Any]:
        got: dict[str, Any] = self.folk.inside(self.city.state(), where)
        return got

    def known(self, where: str) -> bool:
        # every place of the drawing (the venues on the boughs have no rules of their own) and every home
        return where in self.rules.PLACE or where in self.trade.HOME or where in self.folk.SPOTS

    def tour(self) -> dict[str, Any]:
        """The city after ``TOUR`` days by itself, and each of the 24 hours after, for a page in one file."""
        self.open(fresh=True)
        self.city.advance(24 * TOUR)
        first, hours = self.state(), []
        for _ in range(24):
            self.city.advance(1)
            s = self.state()
            hours.append({k: s[k] for k in ("hour", "clock", "mood", "words", "sky", "moods", "coming", "glim",
                                            "trade", "people", "crowds", "kindling")}
                         | {"news": [n for n in s["news"] if n["hour"] == s["hour"]]})  # fmt: skip
        self.open(fresh=True)
        return {"first": first, "hours": hours}

    def make(self, order: Any) -> tuple[bool, str]:
        try:
            text = self.city.make(order)
            self.changes += 1
            return True, text
        except self.refused as e:
            return False, str(e)

    def looked(self, seen: dict[str, Any]) -> str:
        """What the person has on the screen, in words, with what the city knows of it."""
        s, r = self.city.state(), self.rules
        where, out = seen["id"], []
        if seen["what"] == "city":
            rides = {"velamoth": "from a velamoth", "lift": "from a stem lift", "creeper": "riding a creeper",
                     "runner": "from a runner pod", "laugh": "sliding the Long Laugh", "gondola": "from a root-canal gondola",
                     "drop": "following one drop of glim", "wick": "lost, following a wick"}  # fmt: skip
            out.append(f"The user sees the whole city {rides.get(seen['from'] or '', 'from above')}.")
            if seen["near"]:
                out.append(f"Names on the picture: {', '.join(seen['near'])}.")
            if where:
                out.append(f"They picked {r.spot_name(where)}.")
        else:
            how = "its inside, opened level by level" if seen["what"] == "inside" else "its outside"
            out.append(f"The user is at {r.spot_name(where)} and sees {how}.")
        if where:
            out.append(self.folk.in_words(s, where))
        for i, f in enumerate(seen["floors"]):
            if seen["floor"] not in ("all", i):
                continue
            folk = "; ".join(f"{p['name']} ({'out now' if p['out'] else p['does']})" for p in f["people"])
            out.append(f"Level {i + 1}, {f['name']}: {f['use']}. People: {folk or 'nobody'}.")
        g = self.glim.shown(s)
        dark = [self.glim.STATION_NAME[x] for x in r.STATIONS if g["power"][x] == 0]
        out.append(f"It is {r.clock(s)}, lit as at {int(seen['light']):02d}:{int(seen['light'] % 1 * 60):02d}."
                   f" {self.moods.in_words(s)}")  # fmt: skip
        out.append("The glim loop is whole." if g["loop"] else "The glim loop is broken.")
        if dark:
            out.append(f"Dark stations: {', '.join(dark)}.")
        out += self.rooms.in_words(s)
        return "\n".join(out)

    def show(self, args: dict[str, Any]) -> dict[str, Any]:
        """Where the chat wants the view to go: a place, a home, the Kindling, the city, or a ride."""
        ride = str(args.get("ride") or "").strip().lower()
        if ride:
            ride = {"gondola": "gondola", "canal": "gondola", "boat": "gondola", "moth": "velamoth", "bus": "velamoth",
                    "slide": "laugh", "long laugh": "laugh", "elevator": "lift", "basket": "lift",
                    "glim": "drop", "drop of glim": "drop", "beetle": "wick", "lost": "wick"}.get(ride, ride)  # fmt: skip
            if ride not in chat.RIDES:
                return {"ok": False, "text": f"There is no such ride. Rides: {', '.join(chat.RIDES)}."}
            return {"ok": True, "text": f"Started the ride: {ride}.", "show": {"ride": ride}}
        where = str(args.get("where") or "").strip()
        if where.lower() in ("kindling", "the kindling", "dusk"):
            return {"ok": True, "text": "Jumped to just before the Kindling.", "show": {"where": "kindling"}}
        if where.lower() in ("city", "the city", "outside", "everything", "exterior"):
            return {"ok": True, "text": "Back to the whole city.", "show": {"where": "city"}}
        found = self.folk.find(where)
        if not self.known(found):
            return {"ok": False, "text": f"There is no place or home called “{chat._line(where, 40)}”."}
        return {"ok": True, "text": f"Went to {self.rules.spot_name(found)}.", "show": {"where": found}}

    def tool(self, name: str, args: dict[str, Any]) -> dict[str, Any]:
        """One of the chat's tools. Runs in this process; only an answer that is being written can call one."""
        talk = self.talk
        assert talk
        seen = talk.used(self.changes)
        with self.lock:
            if name == "labyrinth_look":
                return {"ok": True, "text": self.looked(seen) if seen else "Nobody has the page open."}
            if name == "labyrinth_show":
                return self.show(args)
            ok, text = self.make(chat.order(args))
            return {"ok": ok, "text": text if ok else f"Not done: {text}"}

    def post(self, path: str, body: dict[str, Any]) -> tuple[bool, str]:
        r, you = self.rules, self.rules.VISITOR
        if path == "/act":
            place = str(body.get("place", ""))
            if place not in r.PLACE:
                return False, "There is no such place."
            line = body.get("item", "")

            def step(state: Any) -> Any:
                """The way there is part of it, so a refusal changes nothing at all."""
                there, _ = r.go(state, you, place)
                new, done = r.act(there, you, str(body.get("action")), line if isinstance(line, str) else "")
                return (new if done.ok else state), done

            done = self.city.do(step)
            return done.ok, done.text
        if path == "/wait":
            hours = body.get("hours")
            if not isinstance(hours, int) or isinstance(hours, bool) or not 1 <= hours <= 24:
                return False, "Between one hour and a day at a time."
            self.city.advance(hours)
            return True, f"It is {r.clock(self.city.state())}."
        if path == "/run":
            on = body.get("on")
            if not isinstance(on, bool):
                return False, "On or off."
            self.city.run(on, time.time(), self.pace)
            return True, "Time goes by itself again." if on else "Time stands still."
        if path == "/change":
            return self.make(body.get("order"))
        if self.talk and not self.talk.busy.acquire(blocking=False):
            return False, "The guide is still answering. Put the city back when it is done."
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
            # No other page may show this one inside itself and lure a click onto it.
            self.send_header("X-Frame-Options", "DENY")
            self.send_header("Content-Security-Policy", "frame-ancestors 'none'")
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
            if self.path == f"{BASE}/state":
                return self.answer(lambda: city.state())
            try:
                url = urlsplit(self.path)
            except ValueError:
                return self.send(400, {"error": "That can't be read."})
            if url.path == f"{BASE}/chat":
                return self.send(200, {"on": False} if not city.talk else {"on": True, **city.talk.shown()})
            if url.path == f"{BASE}/inside":
                where = parse_qs(url.query).get("of", [""])[0]
                if not city.known(where):
                    return self.send(404, {"error": "There is no such home or place."})
                return self.answer(lambda: city.inside(where))
            if url.path.startswith("/api/"):
                return self.send(404, {"error": "There is nothing here."})
            if self.path.split("?")[0] == "/":
                self.path = "/labyrinth.html" + (f"?{url.query}" if url.query else "")
            super().do_GET()

        def do_HEAD(self) -> None:  # noqa: N802
            self.send(405, {"error": "Only the page itself asks here."})

        def say(self, body: dict[str, Any]) -> None:
            talk, text = city.talk, body.get("text")
            if not talk:
                return self.send(400, {"error": "The chat is off."})
            text = text.encode("utf-8", "ignore").decode().strip() if isinstance(text, str) else ""
            if not text or len(text) > chat.LONGEST:
                return self.send(400, {"error": f"A message has 1 to {chat.LONGEST} characters."})
            try:
                seen = chat.read_seen(body.get("seen"), city.known)
                if seen["what"] != "city" and not seen["id"]:
                    raise chat.ChatError("There is no such home or place.")
            except chat.ChatError as e:
                return self.send(400, {"error": str(e)})

            def look() -> str:
                with city.lock:
                    return city.looked(seen)

            self.send_response(200)
            self.send_header("Content-Type", "application/x-ndjson; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            gone = False
            for piece in talk.say(text, seen, look, city.tool, chat.picture(body.get("shot"))):
                if not gone:
                    try:
                        self.wfile.write(json.dumps(piece).encode() + b"\n")
                        self.wfile.flush()
                    except OSError:
                        gone = True

        def do_POST(self) -> None:  # noqa: N802
            # Another web page open in the same browser can't use the city.
            origin = self.headers.get("Origin", "")
            kind = self.headers.get("Content-Type", "").split(";")[0]
            if self.headers.get("Host") not in own or origin.removeprefix("http://") not in own or kind != "application/json":
                return self.send(403, {"error": "This page is for this computer only."})
            path = self.path.removeprefix(BASE)
            try:
                size = int(self.headers.get("Content-Length", ""))
                most = {"/chat": SAID, "/seen": chat.SEEN}.get(path, BODY)
                body = json.loads(self.rfile.read(size)) if 0 < size <= most else None
            except (ValueError, RecursionError, OSError):
                body = None
            if path == "/chat" and isinstance(body, dict):
                return self.say(body)
            if path == "/seen" and isinstance(body, dict):
                try:
                    seen = chat.read_seen(body.get("seen"), city.known)
                except chat.ChatError as e:
                    return self.send(400, {"error": str(e)})
                if city.talk:
                    city.talk.tell(seen)
                return self.send(200, {})
            if path not in ("/act", "/wait", "/run", "/reset", "/change") or not isinstance(body, dict):
                return self.send(400, {"error": "That can't be read."})

            def done() -> dict[str, Any]:
                ok, text = city.post(path, body)
                return {"ok": ok, "text": text, "state": city.state()}

            self.answer(done)

    return Page


def main() -> None:
    parser = argparse.ArgumentParser(description=(__doc__ or "").splitlines()[0])
    parser.add_argument("--page", type=Path, help="the built page")
    parser.add_argument("--tour", type=Path, help="write the recorded city there, and stop")
    parser.add_argument("--run", type=Path, required=True, help="the city's own folder")
    parser.add_argument("--seed", type=int, default=7)
    parser.add_argument("--port", type=int, default=5271)
    parser.add_argument("--pace", type=float, default=240.0, help="seconds to an hour of the city (four minutes: people walk at their own pace)")
    parser.add_argument("--package", type=Path, default=PACKAGE)
    parser.add_argument("--no-chat", action="store_true", help="no chat at all")
    parser.add_argument("--model-url", default="", help="an OpenAI-compatible model on this computer, else the pretend one")
    parser.add_argument("--model-name", default="local")
    parser.add_argument("--vision", action="store_true", help="that model can see pictures")
    o = parser.parse_args()
    if o.tour:
        with tempfile.TemporaryDirectory() as apart:
            city = City(o.package, o.run, Path(apart), seed=o.seed)
            o.tour.write_text(json.dumps(city.tour(), ensure_ascii=False), encoding="utf-8")
            city.close()
        return
    if not o.page:
        parser.error("--page or --tour")
    if o.pace < 1:
        parser.error("--pace: a second or more")
    city = City(o.package, o.run, pace=o.pace, seed=o.seed)
    if not o.no_chat:
        try:
            model: chat.Model = chat.Local(o.model_url, o.model_name) if o.model_url else chat.Pretend(city.folk.find)
        except chat.ChatError as e:
            parser.error(str(e))
        city.talk = chat.Talk(model, o.run / "labyrinth-chat.json", vision=o.vision)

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
    server = PageServer(("127.0.0.1", o.port), handler(city, o.page, o.port))
    print(f"http://127.0.0.1:{o.port}/", flush=True)
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))
    cityrules.serve(server)


if __name__ == "__main__":
    main()
