"""The floating city on this computer: its page, and the city behind it.

    python server/skerry_page.py --page <built page> --run <a folder of its own> --port 5231

A trial server for one person. It answers this computer only, keeps the city in files of its own in ``--run``
(a new one begins there if there is none), and has no model: places can be used, but nobody new is talked to. Time goes by itself, an
hour of the city each minute (``--pace``), and what was missed while the server was off is caught up
with. ``--snippbot`` adds a chat with an agent of a Snippbot (``skerry_chat.py``). Needs only Python 3.12 and the ``cities`` folder.
"""

from __future__ import annotations

import argparse
import hashlib
import hmac
import importlib
import json
import os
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

import skerry_chat
import cityrules

BODY = 4096  # bytes
SAID = skerry_chat.SEEN + 1_000_000  # bytes of a message: the screen in words, and a picture of it
NEWS = 300  # rows of the citizens' own doings
TOUR = 20  # days
LOOK = 5.0  # seconds from one look at the clock to the next
PAST = 8  # last things told of each place
MOVED = ("here", "asleep", "doing", "why", "floor")  # what of somebody inside a recording keeps hour by hour
WAIT = 20.0  # seconds a browser may keep the server waiting


class City:
    """The working copy, and what the page is told about it."""

    def __init__(
        self, package: Path, run: Path, work: Path | None = None, pace: float = 60.0, seed: int = 7
    ) -> None:
        cityrules.load(package)
        self.rules: Any = importlib.import_module("cities.skerry")
        self.life: Any = importlib.import_module("cities.skerry_life")
        self.days: Any = importlib.import_module("cities.skerry_days")
        self.trade: Any = importlib.import_module("cities.skerry_trade")
        self.folk: Any = importlib.import_module("cities.skerry_folk")
        self.hours: Any = importlib.import_module("cities.skerry_hours")
        self.sky: Any = importlib.import_module("cities.skerry_sky")
        self.rooms: Any = importlib.import_module("cities.skerry_rooms")
        self.refused: Any = importlib.import_module("cities").TownError
        self.talk: skerry_chat.Talk | None = None
        self.run, self.pace, self.lock = run, pace, threading.Lock()
        # Goes up with every change that was asked for, also over a new start, so the page can say what it drew.
        self.changes = int(time.time())
        (work or run).mkdir(parents=True, exist_ok=True)
        self._mine = self._alone((work or run) / "page.lock")
        if not (run / "skerry.db").exists():
            self._begin(run, seed)
        self.work = (work or run) / "page.db"
        self.city: Any = None
        # Another run in the folder takes the place of the working copy.
        self.mark = (work or run) / "page.from"
        made = hashlib.sha256((run / "skerry.db").read_bytes()).hexdigest()
        same = self.work.exists() and self.mark.exists() and self.mark.read_text() == made
        self.open(fresh=not same)

    @staticmethod
    def _alone(path: Path) -> sqlite3.Connection:
        """Two servers in one folder would take the city from under each other. The lock ends with the process,
        however it ends."""
        held = sqlite3.connect(path, timeout=0, isolation_level=None, check_same_thread=False)
        try:
            held.execute("BEGIN EXCLUSIVE")
        except sqlite3.OperationalError as e:
            held.close()
            raise SystemExit(f"Another server has the city in {path.parent} open.") from e
        return held

    def _begin(self, run: Path, seed: int) -> None:
        """A new city, a day old: then its people have something to tell. A half-written one never gets the name of
        a whole one."""
        run.mkdir(parents=True, exist_ok=True)
        new = run / "skerry.begun"
        new.unlink(missing_ok=True)
        city = self.life.Skerry(str(new), seed)
        city.advance(24)
        city.close()
        new.replace(run / "skerry.db")

    def close(self) -> None:
        self.city.close()
        self._mine.close()

    def open(self, *, fresh: bool) -> None:
        new = self.work.with_suffix(".new")
        if fresh:
            shutil.copyfile(self.run / "skerry.db", new)  # first, so a failure changes nothing
        paused = self.city and not self.city.running
        if self.city:
            self.city.close()
        try:
            if fresh:
                made = hashlib.sha256(new.read_bytes()).hexdigest()
                for left in ("-journal", "-wal", "-shm"):  # of a server that was killed
                    self.work.with_name(self.work.name + left).unlink(missing_ok=True)
                new.replace(self.work)
                if not self.mark.exists() or self.mark.read_text() != made:
                    mark = self.mark.with_suffix(".half")  # never half a one
                    mark.write_text(made)
                    mark.replace(self.mark)
        finally:  # whichever copy is there now, so that the server goes on
            if self.work.exists() or not self.city:
                self.city = self.life.Skerry(str(self.work))
        if self.rules.VISITOR not in self.city.state()["where"]:
            self.city.arrive(self.rules.VISITOR, "You")
        if paused:
            self.city.run(False, time.time(), self.pace)

    def _spot(self, where: str) -> str:
        """The name of a place or a building."""
        house = self.trade.HOUSE.get(where)
        return str(house.name if house else self.rules.PLACE[where]["name"])

    def state(self) -> dict[str, Any]:
        r, s = self.rules, self.days.begin(self.city.state())
        folk = self.city.record(NEWS, folk=True)
        spots = {p["id"]: r.where_is(s, p["id"]) for p in r.PEOPLE}
        named = {*spots.values(), *(n["place"] for n in folk)}
        keep = ("id", "name", "job", "look", "traits", "hides", "history", "drive", "skills", "work",
                "start", "end", "folk", "sex", "age", "build")  # fmt: skip
        return {
            "changes": self.changes, "name": r.DATA["name"], "about": r.DATA["about"], "hour": s["hour"],
            "raining": r.raining(s), "running": self.city.running,
            "weather": self.sky.weather(s), "field": s["field"], "sky": self.sky.in_words(s),
            "coming": [{"in": n, "is": self.sky.weather(s, n)} for n in (3, 6, 9, 12)],
            "names": {x: self._spot(x) for x in sorted(named) if x in self.trade.HOUSE},
            "doing": self.trade.stands(s["trade"]),
            "buildings": self.trade.shown(s["trade"], s["hour"]),
            "city": {k: s[k] for k in ("water", "engine", "heading", "scrap", "pot", "lanterns",
                                       "suppers", "beds", "lines", "tea", "curios",
                                       "heat", "larder", "dined", "storm", "wound")},
            "places": [
                {
                    "id": p["id"], "name": p["name"], "what": p["what"],
                    "now": r.place_now(s, p["id"]),
                    "past": [
                        x for x in self.city.record(PAST * 5, place=p["id"])
                        if x["told"] and x["action"] != "go"
                    ][:PAST],
                    "actions": [
                        {"id": a, "name": r.ACTIONS[a].name, "what": r.ACTIONS[a].what,
                         "items": list(r.ACTIONS[a].items), "words": r.ACTIONS[a].words}
                        for a in p["actions"]
                    ],
                    "together": [
                        {"id": t, "name": r.TOGETHER[t].name, "what": r.TOGETHER[t].what}
                        for t in p.get("together", ())
                    ],
                }
                for p in r.PLACES
            ],
            "people": [
                {k: p[k] for k in keep if k in p} | {
                    "at": spots[p["id"]],
                    "carries": [r.thing(k, n) for k, n in s["bags"][p["id"]].items() if n],
                }
                for p in r.PEOPLE
            ],
            "visitors": [
                {
                    "id": who, "name": s["names"][who], "at": at,
                    "carries": [r.thing(k, n) for k, n in s["bags"].get(who, {}).items() if n],
                    "owes": s["loans"].get(who, 0),
                }
                for who, at in s["where"].items()
            ],
            "record": self.city.record(1000, folk=False), "news": folk, "talks": self.city.talks(100),
            "moments": self.city.moments(limit=100), "made": self.rooms.shown(s),
        }  # fmt: skip

    def inside(self, where: str) -> dict[str, Any]:
        """A building or a place from the inside, with everybody tied to it."""
        got: dict[str, Any] = self.folk.inside(self.days.begin(self.city.state()), where)
        return got

    def day(self, hour: int, of: str = "") -> dict[str, Any]:
        """The streets in an hour of today, or everybody of one building then (``skerry_hours.day``)."""
        got: dict[str, Any] = self.hours.day(self.days.begin(self.city.state()), hour, of)
        return got

    def _all_inside(self) -> dict[str, Any]:
        s = self.days.begin(self.city.state())
        return {x: self.folk.inside(s, x) for x in (*self.rules.PLACE, *self.trade.HOUSE)}

    def tour(self) -> dict[str, Any]:
        """The city after ``TOUR`` days by itself, and how it stands in each of the 24 hours after,
        for a page in one file."""
        self.open(fresh=True)
        self.city.advance(24 * TOUR)
        first, hours = self.state(), []
        was = first["buildings"]
        within = first["inside"] = self._all_inside()
        for _ in range(24):
            self.city.advance(1)
            s = self.state()
            changed = {k: b for k, b in s["buildings"].items() if b != was[k]}
            was, before, within = s["buildings"], within, self._all_inside()
            full, moved = self._moved(before, within)
            hours.append({k: s[k] for k in ("hour", "raining", "city", "names", "doing", "weather",
                                            "field", "sky", "coming")}
                         | {"inside": full, "moved": moved}
                         | {"buildings": changed, "news": [n for n in s["news"] if n["hour"] == s["hour"]],
                            "carries": {p["id"]: p["carries"] for p in s["people"]},
                            "now": {p["id"]: p["now"] for p in s["places"]},
                            "at": {p["id"]: p["at"] for p in s["people"]}})  # fmt: skip
        self.open(fresh=True)
        return {"first": first, "hours": hours}

    @staticmethod
    def _moved(before: dict[str, Any], within: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
        """What changed inside the buildings in an hour: whole where everybody is new, else what it says of
        itself (``top``), the new list where somebody came or went (``list``: the number of who was there
        before, or the new one whole), and who is in, asleep and what they do (``rows``, ``MOVED``). Most people only do
        something else, and the whole of all 770 is some megabytes."""
        full, moved = {}, {}
        for k, x in within.items():
            b = before[k]
            if x == b:
                continue
            was = {p["id"]: i for i, p in enumerate(b["people"])}
            if not any(p["id"] in was for p in x["people"]):
                full[k] = x
                continue
            m: dict[str, Any] = {"top": {f: v for f, v in x.items() if f != "people" and v != b.get(f)}}
            if [p["id"] for p in x["people"]] != list(was):  # some came in or went: the rest by number
                m["list"] = [was.get(p["id"], p) for p in x["people"]]
            m["rows"] = [
                [i, *(p.get(f) for f in MOVED)]
                for i, p in enumerate(x["people"])
                if p["id"] in was and any(p.get(f) != b["people"][was[p["id"]]].get(f) for f in MOVED)
            ]
            moved[k] = m
        return full, moved

    def known(self, where: str) -> bool:
        return where in self.rules.PLACE or where in self.trade.HOUSE

    def make(self, order: Any, there: dict[str, int] | None = None) -> tuple[bool, str]:
        """Something is made different in the city, or the reason why not."""
        try:
            text = self.city.make(order, there)
            self.changes += 1
            return True, text
        except self.refused as e:
            return False, str(e)

    def looked(self, seen: dict[str, Any]) -> str:
        """What the person has on the screen, in words, with what the city knows of it."""
        s = self.days.begin(self.city.state())
        where, out = seen["id"], []
        if seen["what"] == "city":
            views = {
                "train": "from the train",
                "balloon": "from a balloon",
                "observatory": "from the observatory",
            }
            out.append(f"The user sees the whole city {views.get(seen['from'], 'from outside')}.")
            if seen["near"]:
                out.append(f"Names on the picture: {', '.join(seen['near'])}.")
            if where:
                out.append(f"They picked {self._spot(where)}, which the page tells about.")
        else:
            how = "its inside, cut open" if seen["what"] == "inside" else "its outside"
            out.append(f"The user is at {self._spot(where)} and sees {how}.")
        at = seen["floor"]
        if where:
            if not seen["floors"] and seen["what"] == "inside":
                out.append(
                    "Its rooms are being drawn anew just now, so what stands in them isn't listed."
                )
            many = self.rooms.floors(s, where)
            if at != "all" and at >= many:  # it was taken off since
                at = "all"
            what = self.folk.inside(s, where)["what"]
            out += [f"What it is: {what}", self.folk.in_words(s, where)]
            if seen["what"] == "inside":
                out.append(
                    f"They see all {many} floors at once." if at == "all" and many > 1
                    else f"They look at floor {(0 if at == 'all' else at) + 1} of {many}."
                )  # fmt: skip
            out += [f"Changed by the user: {x}" for x in self.rooms.in_words(s, where)]
        for i, f in enumerate(seen["floors"]):
            if at not in ("all", i):
                out.append(f"Floor {i + 1}, {f['name']}: {f['use']}.")
                continue
            folk = "; ".join(
                f"{p['name']} ({'out now' if p['out'] else p['does']})" for p in f["people"]
            )
            also = f" Rooms: {', '.join(f['rooms'])}." if len(f["rooms"]) > 1 else ""
            out.append(
                f"Floor {i + 1}, {f['name']}: {f['use']}.{also} In it: {', '.join(f['things']) or 'nothing'}."
                f" People: {folk or 'nobody'}."
            )
        out.append(
            f"It is {self.rules.clock(s)}, lit as at {int(seen['light']):02d}:{int(seen['light'] % 1 * 60):02d}. {self.sky.in_words(s)}"
        )
        return "\n".join(out)

    def tool(self, name: str, args: dict[str, str], mine: int) -> dict[str, Any]:
        """One of the two tools of the agent in the chat, for the answer with the number ``mine``."""
        talk = self.talk
        assert talk
        seen = talk.used(self.changes)  # may wait for the page, so nothing is locked yet
        with self.lock, talk.hands:
            if not mine or mine != talk.answer:  # a call that comes after its answer was over
                return {"ok": False, "text": "Not done: nobody is being answered now."}
            seen = seen and skerry_chat.as_drawn(seen, self.changes)  # another may have been first
            if name == "skerry_look":
                return {
                    "ok": True,
                    "text": self.looked(seen) if seen else "Nobody has the page open.",
                }
            try:
                order = skerry_chat.order(args, seen, self.folk.find)
            except self.refused as e:
                return {"ok": False, "text": f"Not done: {e}"}
            ok, text = self.make(order, skerry_chat.there(order, seen))
            talk.did.append({"ok": ok, "text": text})
        return {"ok": ok, "text": text if ok else f"Not done: {text}"}

    def post(self, path: str, body: dict[str, Any]) -> tuple[bool, str]:
        r, you = self.rules, self.rules.VISITOR
        if path == "/act":
            place = str(body.get("place", ""))
            if place not in r.PLACE:
                return False, "There is no such place."

            def step(state: Any) -> Any:
                """The way there is part of it, so a refusal changes nothing at all."""
                there, _ = r.go(state, you, place)
                new, done = r.act(there, you, str(body.get("action")), str(body.get("item", "")),
                                  {"user"})  # fmt: skip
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
            return False, "Snippbot is still at work in the city. Put it back when it is done."
        try:
            self.changes += 1  # first: it can be another city also when this fails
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
            if self.path == "/api/skerry/state":
                return self.answer(lambda: city.state())
            try:
                url = urlsplit(self.path)
            except ValueError:
                return self.send(400, {"error": "That can't be read."})
            if url.path == "/api/skerry/chat":
                return self.send(
                    200, {"on": False} if not city.talk else {"on": True, **city.talk.shown()}
                )
            if url.path == "/api/skerry/inside":
                where = parse_qs(url.query).get("of", [""])[0]
                if not city.known(where):
                    return self.send(404, {"error": "There is no such building."})
                return self.answer(lambda: city.inside(where))
            if url.path == "/api/skerry/day":
                q = parse_qs(url.query)
                hour, of = q.get("hour", [""])[0], q.get("of", [""])[0]
                if not hour.isdecimal() or not 0 <= int(hour) < 24:
                    return self.send(400, {"error": "An hour is 0 to 23."})
                if of and not city.known(of):
                    return self.send(404, {"error": "There is no such building."})
                return self.answer(lambda: city.day(int(hour), of))
            if self.path.split("?")[0] == "/":
                self.path = "/sky.html"
            super().do_GET()

        def do_HEAD(self) -> None:  # noqa: N802
            self.send(405, {"error": "Only the page itself asks here."})

        def tool(self) -> None:
            """The agent's own way in. It has the key of this start; no browser does."""
            url = urlsplit(self.path)
            name = url.path.rpartition("/")[2]
            key = self.headers.get(skerry_chat.KEY, "")
            # Before the look at the key: an answer that is given up takes its key along.
            mine = city.talk.answer if city.talk else 0
            if (
                not city.talk
                or self.headers.get("Host") not in own
                or self.headers.get("Origin")
                or not hmac.compare_digest(key.encode(), city.talk.key.encode())
            ):
                return self.send(403, {"error": "This is for the city's own chat."})
            if name not in skerry_chat.TOOLS or len(url.query) > BODY:
                return self.send(400, {"error": "That can't be read."})
            args = {k: v[0] for k, v in parse_qs(url.query).items()}
            try:
                value = city.tool(name, args, mine)
            except Exception as e:
                print(f"{url.path}: {e!r}", flush=True)
                return self.send(500, {"error": "That went wrong here."})
            self.send(200, value)

        def say(self, body: dict[str, Any]) -> None:
            """A message to the agent. Its answer goes out line by line as it is written."""
            talk, text = city.talk, body.get("text")
            if not talk:
                return self.send(400, {"error": "No Snippbot is connected."})
            # Half a character from a broken paste can't be stored or sent on.
            text = text.encode("utf-8", "ignore").decode().strip() if isinstance(text, str) else ""
            if not text or len(text) > skerry_chat.LONGEST:
                return self.send(
                    400, {"error": f"A message has 1 to {skerry_chat.LONGEST} characters."}
                )
            try:
                seen = skerry_chat.read_seen(body.get("seen"), city.known)
                if seen["what"] != "city" and not seen["id"]:
                    raise skerry_chat.ChatError("There is no such building.")
            except skerry_chat.ChatError as e:
                return self.send(400, {"error": str(e)})

            def look() -> str:
                with city.lock:
                    return city.looked(skerry_chat.as_drawn(seen, city.changes))

            self.send_response(200)
            self.send_header("Content-Type", "application/x-ndjson; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            gone = False
            # Read to its end also when the page was closed, so that the answer is there the next time.
            for piece in talk.say(text, seen, look, skerry_chat.picture(body.get("shot"))):
                if not gone:
                    try:
                        self.wfile.write(json.dumps(piece).encode() + b"\n")
                        self.wfile.flush()
                    except OSError:
                        gone = True

        def do_POST(self) -> None:  # noqa: N802
            if self.path.startswith("/api/skerry/tool/"):
                return self.tool()
            # Another web page open in the same browser can't use the city.
            origin = self.headers.get("Origin", "")
            kind = self.headers.get("Content-Type", "").split(";")[0]
            if (
                self.headers.get("Host") not in own
                or origin.removeprefix("http://") not in own
                or kind != "application/json"
            ):
                return self.send(403, {"error": "This page is for this computer only."})
            path = self.path.removeprefix("/api/skerry")
            try:
                size = int(self.headers.get("Content-Length", ""))
                most = {"/chat": SAID, "/seen": skerry_chat.SEEN}.get(path, BODY)
                body = json.loads(self.rfile.read(size)) if 0 < size <= most else None
            except (ValueError, RecursionError, OSError):  # or less came than was said
                body = None
            if path == "/chat" and isinstance(body, dict):
                return self.say(body)
            if path == "/seen" and isinstance(
                body, dict
            ):  # after a change, so that the agent sees it too
                try:
                    seen = skerry_chat.read_seen(body.get("seen"), city.known)
                except skerry_chat.ChatError as e:
                    return self.send(400, {"error": str(e)})
                if city.talk and (seen["id"] or seen["what"] == "city"):
                    city.talk.tell(seen)
                return self.send(200, {})
            if path not in ("/act", "/wait", "/run", "/reset", "/change") or not isinstance(
                body, dict
            ):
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
    parser.add_argument("--page", type=Path, help="the built page")
    parser.add_argument("--tour", type=Path, help="write the recorded city there, and stop")
    parser.add_argument("--run", type=Path, required=True, help="the city's own folder")
    parser.add_argument("--seed", type=int, default=7, help="of a new city")
    parser.add_argument("--port", type=int, default=5231)
    parser.add_argument("--pace", type=float, default=60.0, help="seconds to an hour of the city")
    parser.add_argument("--package", type=Path, default=cityrules.PACKAGE)
    parser.add_argument("--snippbot", help="a Snippbot on this computer to chat with; its sign-in is in "
                        "SKERRY_CHAT_USER and SKERRY_CHAT_PASSWORD")  # fmt: skip
    parser.add_argument("--agent", default="", help="which of its agents; its first one otherwise")
    parser.add_argument("--model", default="", help="provider:model, if not the agent's own")
    parser.add_argument("--vision", action="store_true", help="that model can see pictures")
    parser.add_argument("--live", action="store_true", help="allow the Snippbot in daily use")
    o = parser.parse_args()
    if o.tour:
        # A copy of its own: what somebody did on the page stays.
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
    if o.snippbot:
        try:
            city.talk = skerry_chat.Talk(
                o.snippbot, os.environ.pop("SKERRY_CHAT_USER", ""),
                os.environ.pop("SKERRY_CHAT_PASSWORD", ""), f"http://127.0.0.1:{o.port}",
                o.run / "chat.json", model=o.model, agent=o.agent, vision=o.vision, live=o.live,
            )  # fmt: skip
        except skerry_chat.ChatError as e:
            parser.error(str(e))

    def clock() -> None:
        while True:
            try:
                more = 1
                while more:  # a day at a time, so that the page gets its turn in between
                    with city.lock:
                        more = city.city.catch_up_a_day(time.time(), o.pace)
            except Exception as e:  # the next look tries again
                print(f"clock: {e!r}", flush=True)
            time.sleep(LOOK)

    threading.Thread(target=clock, daemon=True).start()
    server = PageServer(("127.0.0.1", o.port), handler(city, o.page, o.port))
    print(f"http://127.0.0.1:{o.port}/", flush=True)
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))
    try:
        cityrules.serve(server)
    finally:
        if city.talk:
            city.talk.close()


if __name__ == "__main__":
    main()
