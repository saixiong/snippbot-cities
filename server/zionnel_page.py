"""Zionnel on this computer: its page, and the city behind it.

    python server/zionnel_page.py --page <built page> --run <a folder of its own> [--port 5281]
        [--model-url http://127.0.0.1:8096/v1 --model <name> [--vision]]

A trial server for one person. It answers this computer only, keeps the city in files of its own in ``--run`` (a new
one begins there if there is none) and lives it by the clock, an hour of the city each minute (``--pace``). Without
``--model-url`` there is no chat and no model is ever looked for; with it, the chat of ``zionnel_chat.py`` runs, never
connected to a Snippbot. Needs only Python 3.12 and the ``cities`` folder.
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
import zionnel_chat as chat

PACKAGE = cityrules.PACKAGE
BODY = 4096
SAID = chat.SEEN + 1_000_000
NEWS = 300
LOOK = 5.0
PAST = 8
WAIT = 20.0
JUMP = 6 * 24  # hours the page may jump at once
API = "/api/zionnel"


def _event(row: dict[str, Any]) -> dict[str, Any]:
    return {k: row[k] for k in ("id", "hour", "who", "place", "action", "told")}


class City:
    """The city's file, and what the page is told about it."""

    def __init__(self, package: Path, run: Path, work: Path | None = None, pace: float = 60.0, seed: int = 7) -> None:
        cityrules.load(package)
        self.z: Any = importlib.import_module("cities.zionnel")
        self.sky: Any = importlib.import_module("cities.zionnel_sky")
        self.folk: Any = importlib.import_module("cities.zionnel_folk")
        self.act: Any = importlib.import_module("cities.zionnel_act")
        self.life: Any = importlib.import_module("cities.zionnel_life")
        self.refused: Any = importlib.import_module("cities").TownError
        self.talk: chat.Talk | None = None
        self.pace, self.lock = pace, threading.Lock()
        self.changes = int(time.time())
        (work or run).mkdir(parents=True, exist_ok=True)
        self._mine = self._alone((work or run) / "zionnel-page.lock")
        self.first = run / "zionnel.db"
        if self.first.exists() and not self._fits():
            # A city of other households (the 850 stand-ins before the drawn homes): kept beside, a new one begun.
            self.first.replace(self.first.with_name(f"zionnel-before-{int(time.time())}.db"))
        if not self.first.exists():
            self._begin(seed)
        self.work = (work or run) / "zionnel-page.db"
        self.city: Any = None
        self.mark = (work or run) / "zionnel-page.from"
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
        """A new city, a day old. A half-written one never gets the name of a whole one."""
        new = self.first.with_suffix(".new")
        new.unlink(missing_ok=True)
        city = self.life.Zionnel(str(new), seed)
        city.advance(24)
        city.close()
        new.replace(self.first)

    def _fits(self) -> bool:
        """The city in the file has the households these rules have."""
        city = self.life.Zionnel(str(self.first))
        try:
            return len(city.state()["homes"]) == len(self.z.HOMES)
        finally:
            city.close()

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
                self.city = self.life.Zionnel(str(self.work))
        self.city.arrive(self.act.VISITOR, "You")
        if paused:
            self.city.run(False, time.time(), self.pace)

    def known(self, where: str) -> bool:
        return bool(self.folk.known(where))

    def state(self) -> dict[str, Any]:
        """What the page gets, field by field as ``src/zionnel.ts`` has it."""
        z, sky, folk, act = self.z, self.sky, self.folk, self.act
        s = self.city.state()
        you = act.VISITOR
        places = [*({"id": st["id"], "name": st["name"], "what": st["what"]} for st in z.STOPS),
                  *({"id": p["id"], "name": p["name"], "what": p["what"]} for p in folk.PLACES)]  # fmt: skip
        return {
            "changes": self.changes, "name": z.NAMES["city"], "about": z.DATA["about"],
            "hour": s["hour"], "clock": z.clock(s), "running": self.city.running,
            "mood": sky.mood(s), "sky": sky.sky_words(s, z.MOODS), "tide": sky.tide(s),
            "moulting": sky.moulting(s), "coming": sky.forecast(s), "burning": sky.next_burning(s),
            "light": act.light(s), "chain": z.chain(s), "feels": z.feels(s), "measures": z.measures(s),
            "birds": s["birds"], "lining": s["lining"], "laying": round(z.laying(s)),
            "skins": [
                {"id": sid, "name": name, "use": use, "tension": round(t, 1), "cut": c,
                 "note": folk.note_of(s, i)}
                for i, ((sid, name, use), (t, c)) in enumerate(zip(z.SKINS, s["skins"], strict=True))
            ],
            "places": [
                p | {"now": z.stop_words(s, p["id"]) if p["id"] in z.STOP else p["what"],
                     "past": [_event(x) for x in self.city.record(PAST, place=p["id"], folk=None)],
                     "actions": [{"id": a, "name": act.ACTIONS[a].name, "what": act.ACTIONS[a].what,
                                  "words": act.ACTIONS[a].words} for a in act.actions_at(p["id"])]}
                for p in places
            ],
            "people": folk.citizens(s),
            "you": {"at": s["where"].get(you, ""), "carries": s["bags"].get(you, {})},
            "news": [_event(x) for x in self.city.record(NEWS, folk=True)],
            "record": [_event(x) for x in self.city.record(200, folk=False)],
            "days": s["days"][-30:],
            "made": {k: v for k, v in s["made"].items() if k != "log"}
            | {"log": [x["text"] for x in s["made"].get("log", [])][-10:]},
        }  # fmt: skip

    def inside(self, where: str) -> dict[str, Any]:
        got: dict[str, Any] = self.folk.inside(self.city.state(), where)
        return got

    def make(self, order: Any) -> tuple[bool, str]:
        try:
            text = self.city.make(order)
            self.changes += 1
            return True, text
        except self.refused as e:
            return False, str(e)

    def jump(self) -> tuple[bool, str]:
        """To an hour before the next Burning."""
        s = self.city.state()
        due = self.sky.next_burning(s) - 1 - s["hour"]
        if due <= 0:
            return False, "The Burning is about to begin: look up."
        if due > JUMP:  # pragma: no cover - a Burning comes every five days at most
            return False, "No Burning is due within six days."
        self.city.advance(due)
        return True, f"It is {self.z.clock(self.city.state())}: dusk is near, and an old phoenix stirs on its roost."

    def looked(self, seen: dict[str, Any] | None) -> str:
        """What the person has on the screen, in words, with what the city knows of it."""
        z, sky = self.z, self.sky
        s = self.city.state()
        if not seen:
            return "Nobody has the page open."
        out = []
        where = seen["id"]
        if seen["what"] == "city":
            ways = {"phoenix": "from the back of a great phoenix", "clinger": "from a clinger on a sheer wall",
                    "swings": "from the Long Swings", "skiff": "from a fog-skiff", "drop": "falling, to be caught",
                    "socketing": "from a dragon in the Skull", "egg": "following one egg along the eggline"}  # fmt: skip
            out.append(f"The person sees the whole city {ways.get(seen['from'], 'from above')}.")
            if seen["near"]:
                out.append(f"Names on the picture: {', '.join(seen['near'])}.")
        if where:
            how = "its inside" if seen["what"] == "inside" else "its outside" if seen["what"] == "outside" else ""
            out.append(f"They picked {self.folk.name_of(where)}{', and see ' + how if how else ''}.")
            out.append(self.folk.in_words(s, where))
        for i, f in enumerate(seen["floors"]):
            if seen["floor"] not in ("all", i):
                continue
            folk = "; ".join(f"{p['name']} ({p['does']})" for p in f["people"]) or "nobody"
            out.append(f"Level {i + 1}, {f['name']}: {f['use']}. People: {folk}.")
        out.append(f"It is {z.clock(s)}, drawn as at {int(seen['light']):02d}:00. {sky.sky_words(s, z.MOODS)}")
        out += z.feels(s)
        return "\n".join(out)

    def tool(self, name: str, args: dict[str, Any], seen: dict[str, Any] | None) -> dict[str, Any]:
        """One of the chat's tools, run under the city's lock."""
        with self.lock:
            if name == "zionnel_look":
                return {"ok": True, "text": self.looked(seen)}
            if name == "zionnel_time":
                do = str(args.get("do", "")).strip().lower()
                if do == "burning":
                    ok, text = self.jump()
                elif do == "wait":
                    ok, text = self.post("/wait", {"hours": _whole(args.get("hours"))})
                else:
                    ok, text = False, "Time can wait some hours or jump to the Burning."
                if ok:
                    self.changes += 1
                return {"ok": ok, "text": text, "changes": self.changes if ok else None}
            ok, text = self.make(chat.order(args, seen))
            return {"ok": ok, "text": text, "changes": self.changes if ok else None}

    def post(self, path: str, body: dict[str, Any]) -> tuple[bool, str]:
        z, act, you = self.z, self.act, self.act.VISITOR
        if path == "/act":
            place = str(body.get("place", ""))
            if not self.known(place):
                return False, "There is no such place."

            def step(state: Any) -> Any:
                there, _ = act.go(state, you, place)
                new, done = act.act(there, you, str(body.get("action")), str(body.get("words", "")))
                return (new if done.ok else state), done

            done = self.city.do(step)
            return done.ok, done.text
        if path == "/wait":
            hours = body.get("hours")
            if not isinstance(hours, int) or isinstance(hours, bool) or not 1 <= hours <= 24:
                return False, "Between one hour and a day at a time."
            self.city.advance(hours)
            return True, f"It is {z.clock(self.city.state())}."
        if path == "/jump":
            return self.jump()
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


def _whole(value: Any) -> int:
    try:
        return int(str(value).strip())
    except ValueError:
        return 0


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
                    return self.send(404, {"error": "There is no such place."})
                return self.answer(lambda: city.inside(where))
            if url.path.startswith("/api/"):
                return self.send(404, {"error": "There is no such question."})
            if url.path == "/":
                self.path = "/zionnel.html"
            super().do_GET()

        def _drain(self) -> None:
            """A small body is read before a refusal, or the refusal may never arrive (the line is reset)."""
            try:
                size = int(self.headers.get("Content-Length", "0"))
                if 0 < size <= BODY:
                    self.rfile.read(size)
            except (ValueError, OSError):
                pass

        def do_HEAD(self) -> None:  # noqa: N802
            self.send(405, {"error": "Only the page itself asks here."})

        def say(self, body: dict[str, Any]) -> None:
            talk, text = city.talk, body.get("text")
            if not talk:
                return self.send(400, {"error": "No guide is connected."})
            text = text.encode("utf-8", "ignore").decode().strip() if isinstance(text, str) else ""
            if not text or len(text) > chat.LONGEST:
                return self.send(400, {"error": f"A message has 1 to {chat.LONGEST} characters."})
            try:
                seen = chat.read_seen(body.get("seen"), city.known)
            except chat.ChatError as e:
                return self.send(400, {"error": str(e)})

            def look(now: dict[str, Any] | None) -> str:
                with city.lock:
                    return city.looked(now)

            self.send_response(200)
            self.send_header("Content-Type", "application/x-ndjson; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            gone = False
            for piece in talk.say(text, seen, look, chat.picture(body.get("shot")), city.tool):
                if not gone:
                    try:
                        self.wfile.write(json.dumps(piece).encode() + b"\n")
                        self.wfile.flush()
                    except OSError:
                        gone = True

        def do_POST(self) -> None:  # noqa: N802
            origin = self.headers.get("Origin", "")
            kind = self.headers.get("Content-Type", "").split(";")[0]
            if self.headers.get("Host") not in own or origin.removeprefix("http://") not in own or (
                kind != "application/json"
            ):
                self._drain()
                return self.send(403, {"error": "This page is for this computer only."})
            path = self.path.removeprefix(API) if self.path.startswith(API + "/") else ""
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
            if path not in ("/act", "/wait", "/jump", "/run", "/reset", "/change") or not isinstance(body, dict):
                return self.send(400, {"error": "That can't be read."})

            def done() -> dict[str, Any]:
                ok, text = city.post(path, body)
                return {"ok": ok, "text": text, "state": city.state()}

            self.answer(done)

    return Page


class PageServer(ThreadingHTTPServer):
    """Allow the browser to fetch the city modules together on first load."""

    request_queue_size = 128


def main() -> None:
    parser = argparse.ArgumentParser(description=(__doc__ or "").splitlines()[0])
    parser.add_argument("--page", type=Path, required=True, help="the built page")
    parser.add_argument("--run", type=Path, required=True, help="the city's own folder")
    parser.add_argument("--seed", type=int, default=7)
    parser.add_argument("--port", type=int, default=5281)
    parser.add_argument("--pace", type=float, default=60.0, help="seconds to an hour of the city")
    parser.add_argument("--package", type=Path, default=PACKAGE)
    parser.add_argument("--model-url", default="", help="an OpenAI-compatible model on this computer, for the chat")
    parser.add_argument("--model", default="", help="its model name")
    parser.add_argument("--vision", action="store_true", help="that model can see pictures")
    o = parser.parse_args()
    if o.pace < 1:
        parser.error("--pace: a second or more")
    city = City(o.package, o.run, pace=o.pace, seed=o.seed)
    if o.model_url:
        try:
            city.talk = chat.Talk(o.model_url, o.model, o.run / "zionnel-chat.json", vision=o.vision)
        except chat.ChatError as e:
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
    server = PageServer(("127.0.0.1", o.port), handler(city, o.page, o.port))
    print(f"http://127.0.0.1:{o.port}/", flush=True)
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))
    cityrules.serve(server)


if __name__ == "__main__":
    main()
