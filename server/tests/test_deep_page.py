"""The small server of the city under the mountain (server/deep_page.py): what it tells the page, and its clock."""

from __future__ import annotations

import http.client
import importlib
import json
import re
import socket
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import urlencode

import pytest

from cities import deep_trade as trade
from cities.deep_life import Deep

ROOT = Path(__file__).parents[2]


@pytest.fixture
def city(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Any:
    monkeypatch.syspath_prepend(str(ROOT / "server"))
    before = set(sys.modules)
    page = importlib.import_module("deep_page")
    run = Deep(str(tmp_path / "deep.db"))
    run.arrive("wren", "Wren")
    run.close()
    made = page.City(ROOT / "server/cities", tmp_path)
    made.changes = 0  # the screens in these tests know of none
    yield made
    made.close()
    for name in set(sys.modules) - before:  # its own copy of the rules
        if name.split(".")[0] in (
            "cities",
            "deep_page",
            "deep_chat",
            "cityrules",
        ):
            del sys.modules[name]


def test_the_page_is_told_how_the_city_is_doing(city: Any) -> None:
    first = city.state()  # also of a run made before the city lived
    assert (
        first["running"]
        and first["news"] == []
        and len(first["buildings"]) == len(trade.HOUSES) == 748
    )
    ok, _ = city.post("/wait", {"hours": 24})
    city.post("/wait", {"hours": 24})
    s = city.state()
    assert ok and s["news"] and s["doing"]["days"]
    known = {p["id"] for p in s["people"]} | set(city.rules.GUESTS)
    assert {x for n in s["news"] for x in n["who"]} <= known
    assert {x for t in s["talks"] for x in (t["a"], t["b"])} <= known
    # A guest who left still has a name for the page.
    assert all(s["names"][x] == g["name"] for x, g in city.rules.GUESTS.items())
    assert all(r["who"] in (["wren"], ["you"]) for r in s["record"])
    places = {p["id"] for p in s["places"]}
    for where in [p["at"] for p in s["people"]] + [n["place"] for n in s["news"]]:
        assert where in places or s["names"][where] == trade.HOUSE[where].name
    json.dumps(s)


def test_the_page_is_told_the_mood_and_who_is_inside(city: Any) -> None:
    s = city.state()
    assert s["mood"] in city.moods.KINDS and s["sky"] and s["still"] == []
    assert [c["in"] for c in s["coming"]] == [3, 6, 9, 12]
    for where in [p["id"] for p in s["places"]] + list(s["buildings"]):
        assert city.inside(where)["people"], where


def test_a_machine_is_worked_from_the_page(city: Any) -> None:
    ok, text = city.post("/act", {"place": "lungs", "action": "shut"})
    s = city.state()
    assert ok and text and s["still"] == ["lungs"]
    assert s["machines"]["lungs"]["shut"] and not s["machines"]["lungs"]["runs"]
    assert s["machines"]["lungs"]["why"]
    assert city.post("/act", {"place": "clock", "action": "shut"})[0]
    assert city.state()["coming"] == []  # nobody foretells anything without the clock
    assert city.post("/act", {"place": "lungs", "action": "start"})[0]
    assert city.state()["still"] == ["clock"]


# ── the contract with the page ──
def fields(name: str) -> dict[str, bool]:
    """The fields of an interface in types.ts, and whether each may be missing."""
    text = (ROOT / "src/deep/types.ts").read_text(encoding="utf-8")
    text = re.sub(r"/\*.*?\*/", "", text, flags=re.S)
    body = text.partition(f"export interface {name} {{\n")[2].partition("\n}")[0]
    assert body, name
    return {k: bool(q) for k, q in re.findall(r"^  (\w+)(\??):", body, re.M)}


def fits(name: str, rows: Any, never: tuple[str, ...] = ()) -> None:
    want = fields(name)
    rows = list(rows)
    assert rows, name
    for row in rows:
        assert set(row) <= set(want) - set(never), (name, set(row) - set(want))
        assert {k for k, may in want.items() if not may} <= set(row), (name, want.keys() - row)


def test_what_the_page_is_told_fits_its_types(city: Any) -> None:
    city.city.advance(24 * 3)
    assert city.post("/act", {"place": "lungs", "action": "shut"})[0]
    assert city.make({"do": "add_room", "where": "helm", "kind": "den"})[0]
    assert city.make({"do": "add_thing", "where": "helm", "floor": 1, "what": "rug"})[0]
    s = json.loads(json.dumps(city.state()))
    fits("DeepState", [s])
    fits("DeepPerson", s["people"], ("hides",))
    fits("DeepPlace", s["places"])
    fits("DeepAction", [a for p in s["places"] for a in p["actions"]])
    fits("DeepEvent", [*s["record"], *s["news"], *(e for p in s["places"] for e in p["past"])])
    fits("DeepMachine", s["machines"].values())
    fits("DeepBusiness", s["buildings"].values())
    fits("DeepDoing", [s["doing"]])
    # Beside what the page asks for, a day may tell more; that it leaves lie.
    day = {k for k, may in fields("DeepDay").items() if not may}
    assert s["doing"]["days"] and all(day <= set(d) for d in s["doing"]["days"])
    assert day - {"day"} <= set(s["doing"]["now"])
    fits("DeepShip", s["ships"])
    fits("DeepVisitor", s["visitors"])
    fits("DeepTalk", s["talks"])
    fits("DeepLine", [x for t in s["talks"] for x in t["lines"]])
    fits("DeepChanges", [s["made"]])
    assert set(s["made"]["log"][0]) == {"n", "hour", "where", "text"}
    within = [city.inside(x) for x in (*(p["id"] for p in s["places"]), *s["buildings"])]
    fits("DeepInside", within)
    fits("DeepTied", [x for w in within for x in w["people"]])
    fits("DeepMade", [w["made"] for w in within if "made" in w])
    assert len(s["people"]) == len(s["places"]) == 25 and len(s["machines"]) == 16
    assert {t["tie"] for w in within for t in w["people"]} <= {
        "owns", "keeps", "works", "lives", "visits",
    }  # fmt: skip


def test_no_secret_leaves_the_data(city: Any) -> None:
    city.city.advance(24 * 5)
    told = json.dumps([city.state(), city._all_inside()], ensure_ascii=False)
    told += city.looked({"what": "inside", "id": "helm", "floor": "all", "floors": [], "near": [],
                         "light": 12, "from": None})  # fmt: skip
    for p in city.rules.PEOPLE:
        assert p["hides"] and p["hides"] not in told, p["id"]
    assert '"hides"' not in told


def test_a_folder_without_a_city_gets_one(city: Any, tmp_path: Path) -> None:
    page = sys.modules["deep_page"]
    new = page.City(ROOT / "server/cities", tmp_path / "new", seed=3)
    assert new.state()["hour"] >= 0 and (tmp_path / "new/deep.db").exists()
    began = (tmp_path / "new/deep.db").read_bytes()
    new.post("/wait", {"hours": 9})
    assert (tmp_path / "new/deep.db").read_bytes() == began  # what is done is done to a copy
    new.city.close()


def test_time_is_stopped_and_stays_so(city: Any) -> None:
    assert city.post("/run", {"on": "yes"})[0] is False
    assert city.post("/run", {"on": False})[0]
    assert not city.state()["running"]
    city.post("/reset", {})
    assert not city.state()["running"]
    assert city.post("/run", {"on": True})[0]
    city.post("/reset", {})
    assert city.state()["running"]


def test_each_place_keeps_what_was_last_told_of_it(city: Any) -> None:
    for _ in range(5):
        city.post("/wait", {"hours": 24})
    s = city.state()
    oldest = min(n["hour"] for n in s["news"])
    assert all(len(p["past"]) <= 8 for p in s["places"])
    dull = sys.modules["deep_page"].DULL
    quiet = {p["id"] for p in s["places"] if not p["past"]}
    assert quiet == {
        p["id"] for p in s["places"] if not city.city.record(5, place=p["id"], but=dull)
    }
    assert len(quiet) <= 3, quiet
    assert all(x["place"] == p["id"] and x["told"] for p in s["places"] for x in p["past"])
    # A quiet place keeps what is older than the newest rows of the whole city.
    assert min(x["hour"] for p in s["places"] for x in p["past"]) < oldest


def test_a_reset_that_fails_leaves_a_city_that_works(
    city: Any, monkeypatch: pytest.MonkeyPatch
) -> None:
    city.post("/wait", {"hours": 5})
    hour = city.state()["hour"]

    def full(*_: Any) -> None:
        raise OSError("the disk is full")

    with monkeypatch.context() as m:
        m.setattr(Path, "replace", full)
        with pytest.raises(OSError):
            city.post("/reset", {})
    assert city.state()["hour"] == hour  # what was there is still there
    city.post("/reset", {})
    assert city.state()["hour"] < hour


@pytest.fixture
def door(city: Any, tmp_path: Path) -> Any:
    """The server itself, on a port of its own."""
    page = sys.modules["deep_page"]
    (tmp_path / "deep.html").write_text("<p>the page</p>")
    server = page.PageServer(("127.0.0.1", 0), None)
    server.RequestHandlerClass = page.handler(city, tmp_path, server.server_port)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield server.server_port
    server.shutdown()
    server.server_close()


def ask(port: int, how: str, path: str, body: Any = None, **headers: str) -> Any:
    own = {"Origin": f"http://127.0.0.1:{port}", "Content-Type": "application/json"}
    call = http.client.HTTPConnection("127.0.0.1", port, timeout=20)
    call.request(how, path, None if body is None else json.dumps(body), {**own, **headers})
    got = call.getresponse()
    data = got.read()
    call.close()
    return got.status, dict(got.getheaders()), data


def test_an_address_that_is_none_is_refused(door: int) -> None:
    with socket.create_connection(("127.0.0.1", door), timeout=20) as s:
        s.sendall(f"GET http://[ HTTP/1.0\r\nHost: 127.0.0.1:{door}\r\n\r\n".encode())
        assert b" 400 " in s.recv(200)


def test_no_other_page_can_show_it_or_use_it(door: int) -> None:
    for path in ("/", "/api/deep/state", "/nothing"):
        _, headers, _ = ask(door, "GET", path)
        assert headers["X-Frame-Options"] == "DENY", path
        assert headers["Content-Security-Policy"] == "frame-ancestors 'none'"
    code, headers, _ = ask(door, "POST", "/api/deep/wait", {"hours": 1}, Origin="http://evil.test")
    assert code == 403 and headers["X-Frame-Options"] == "DENY"
    assert ask(door, "GET", "/api/deep/state", Host="evil.test")[0] == 403
    assert ask(door, "POST", "/api/deep/wait", {"hours": 1})[0] == 200


def test_a_browser_that_doesnt_read_keeps_nobody_waiting(city: Any, door: int) -> None:
    city.post("/wait", {"hours": 24})
    with socket.socket() as slow:
        slow.setsockopt(socket.SOL_SOCKET, socket.SO_RCVBUF, 2048)
        slow.connect(("127.0.0.1", door))
        slow.sendall(f"GET /api/deep/state HTTP/1.1\r\nHost: 127.0.0.1:{door}\r\n\r\n".encode())
        time.sleep(0.5)  # its answer is made, and stuck
        began = time.monotonic()
        assert ask(door, "GET", "/api/deep/state")[0] == 200
        assert time.monotonic() - began < 5


def test_what_goes_wrong_is_answered(city: Any, door: int, monkeypatch: pytest.MonkeyPatch) -> None:
    def broken(*_: Any) -> None:
        raise OSError("no")

    monkeypatch.setattr(city, "post", broken)
    code, _, data = ask(door, "POST", "/api/deep/reset", {})
    assert code == 500 and "Load the page again" in json.loads(data)["error"]
    assert ask(door, "GET", "/api/deep/state")[0] == 200


def test_the_tour_shows_a_city_that_has_lived(city: Any) -> None:
    tape = city.tour()
    assert len(tape["first"]["doing"]["days"]) == 19 and len(tape["hours"]) == 24
    now = dict(tape["first"]["buildings"])
    for h in tape["hours"]:
        now |= h["buildings"]
        assert sum(b["people"] for b in now.values()) == h["doing"]["now"]["people"]


# ── what somebody asked to be different, and the chat ──
SEEN = {
    "what": "inside", "id": "helm", "floor": 1, "near": [], "light": 12, "from": None,
    "floors": [
        {"name": "Ground floor", "use": "Drinking", "rooms": [], "things": ["3 x table"], "people": []},
        {"name": "First floor", "use": "Kitchen", "rooms": [], "things": ["2 x chair", "stove"],
         "people": [{"name": "Pim", "does": "stirs a pot", "out": False}]},
    ],
}  # fmt: skip


def test_a_change_is_kept_and_taken_back(city: Any, door: int) -> None:
    def change(**order: str) -> Any:
        code, _, data = ask(door, "POST", "/api/deep/change", {"order": order})
        assert code == 200
        return json.loads(data)

    was = city.state()["made"]
    got = change(do="add_room", where="helm", kind="scrolls", name="The Quiet Horn")
    assert got["ok"] and got["state"]["made"]["rooms"] == {"helm": 1}
    assert city.inside("helm")["made"]["rooms"][0]["name"] == "The Quiet Horn"
    city.open(fresh=False)  # the server starts again
    assert city.state()["made"]["rooms"] == {"helm": 1}
    assert change(do="undo")["state"]["made"]["rooms"] == was["rooms"]
    assert not change(do="burn", where="helm")["ok"]


@pytest.fixture
def snippbot(city: Any) -> Any:
    """Something that answers as a Snippbot does, and writes down what it was asked."""
    asked: list[tuple[str, str, Any]] = []
    tools: dict[str, Any] = {
        "old": {"id": "old", "name": "deep_look"},
        "x": {"id": "x", "name": "other"},
    }
    plan: dict[str, Any] = {"events": [("content_delta", {"delta": "Done."}), ("turn_done", {})]}

    class Fake(BaseHTTPRequestHandler):
        def log_message(self, format: str, *args: Any) -> None:
            pass

        def go(self) -> None:
            raw = self.rfile.read(int(self.headers.get("Content-Length") or 0))
            is_json = self.headers.get("Content-Type") == "application/json"
            body = json.loads(raw) if raw and is_json else raw
            asked.append((self.command, self.path, body))
            if plan.pop("signed_out", False) or (
                self.path != "/api/auth/login" and self.headers.get("Authorization") != "Bearer t"
            ):
                self.send_response(401)
                self.end_headers()
                return
            if (self.path.endswith("/stream") and plan.pop("gone", False)) or (
                self.path.endswith("/execution-mode") and plan.pop("no_mode", False)
            ):
                self.send_response(404 if self.path.endswith("/stream") else 500)
                self.end_headers()
                return
            self.send_response(200)
            self.end_headers()
            if self.path == "/api/chat/messages/stream":
                if plan.get("during"):
                    plan["during"](tools)
                for name, data in plan["events"]:
                    self.wfile.write(f"event: {name}\ndata: {json.dumps(data)}\n\n".encode())
                return
            out: Any = {"id": f"n{len(asked)}", "token": "t"}
            if self.path.endswith("/turn/stop"):
                out = {"already_done": not plan.get("goes_on")}
            if self.path.endswith("/turn"):
                out = {"turn": None}
            if self.path == "/api/agents/all":
                out = [{"id": "snipp"}]
            if self.path == "/api/settings/skills/custom":
                if self.command == "GET":
                    out = list(tools.values())
                else:
                    tools[out["id"]] = {**body, "id": out["id"]}
            if self.command == "DELETE":
                tools.pop(self.path.rpartition("/")[2], None)
            self.wfile.write(json.dumps(out).encode())

        do_GET = do_POST = do_PUT = do_DELETE = go  # noqa: N815

    server = ThreadingHTTPServer(("127.0.0.1", 0), Fake)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{server.server_port}", asked, tools, plan
    server.shutdown()
    server.server_close()


@pytest.fixture
def talk(city: Any, door: int, snippbot: Any, tmp_path: Path) -> Any:
    chat = sys.modules["deep_chat"]
    city.talk = chat.Talk(
        snippbot[0], "u", "p", f"http://127.0.0.1:{door}", tmp_path / "chat.json", vision=True
    )
    return city.talk


def say(port: int, **body: Any) -> tuple[int, list[dict[str, Any]]]:
    code, _, data = ask(port, "POST", "/api/deep/chat", {"seen": SEEN, **body})
    got = [json.loads(x) for x in data.splitlines()]
    # Whether it was written down: if not, the page gives one one's words back.
    assert [x.get("t") for x in got].count("kept") == int(
        code == 200 and "still" not in str(got[0])
    )
    return code, [x for x in got if x.get("t") != "kept"]


def test_the_agent_is_told_what_is_on_the_screen_and_changes_it(
    city: Any, door: int, talk: Any, snippbot: Any
) -> None:
    _, asked, tools, plan = snippbot
    answers: list[Any] = []

    def calls(tools: dict[str, Any]) -> None:
        """As Snippbot does: the address of the tool, with what wasn't said left as it is."""
        tool = next(t for t in tools.values() if t["name"] == "deep_change")
        how = tool["execution_config"]
        path = how["url"].partition(f":{door}")[2]
        path = path.replace("{{do}}", "add_thing").replace("{{what}}", "rug")
        path = path.replace("{", "%7B").replace("}", "%7D")
        answers.append(ask(door, "POST", path, None, Origin="", **how["headers"]))

    plan["during"] = calls
    plan["events"].insert(1, ("tool_result", {}))
    shot = "data:image/jpeg;base64,/9j/4AAQ"
    code, got = say(door, text="Add a rug", shot=shot)
    assert code == 200 and [g["t"] for g in got] == ["text", "did", "end"]
    assert json.loads(answers[0][2])["ok"], answers
    # Its floor is the one that is looked at.
    assert [t["what"] for t in city.inside("helm")["made"]["floors"]["1"]["more"]] == ["rug"]
    sent = next(b for _, p, b in asked if p == "/api/chat/messages/stream")
    page = sent["page_context"]["text"]
    assert city.rules.NAMES["helm"] in page and "floor 2 of 3" in page
    assert "Pim (stirs a pot)" in page and "2 x chair" in page
    assert sent["attachment_ids"] and sent["content"].startswith("Add a rug")
    # Only its two tools, and the one of an earlier start is gone.
    made = next(b for m, p, b in asked if p == "/api/chat/conversations")
    assert made["metadata"]["tool_profile_override"] == {
        "mode": "allowlist", "tools": ["deep_look", "deep_change"], "include_core": False,
    }  # fmt: skip
    assert "old" not in tools and "x" in tools
    shown = json.loads(ask(door, "GET", "/api/deep/chat")[2])
    assert shown["on"] and not shown["busy"] and shown["lines"][-1]["text"] == "Done."
    assert len(shown["lines"][-1]["did"]) == 1
    assert "key" not in shown and talk.key not in json.dumps(shown)
    again = type(talk)(talk.base, "u", "p", talk.here, talk.keep)
    assert again.lines == shown["lines"]
    talk.close()
    assert list(tools) == ["x"]


def test_the_way_in_of_the_agent_is_shut_to_everybody_else(city: Any, door: int, talk: Any) -> None:
    path = "/api/deep/tool/deep_change?do=light&hour=noon"
    key = {"X-Deep-Key": talk.key}
    assert ask(door, "POST", path, None, Origin="")[0] == 403
    assert ask(door, "POST", path, None, Origin="", **{"X-Deep-Key": "wrong"})[0] == 403
    assert ask(door, "POST", path, None, **key)[0] == 403  # a page in a browser
    assert ask(door, "POST", path, None, Origin="", Host="evil.test", **key)[0] == 403
    assert city.state()["made"]["light"] is None
    assert ask(door, "POST", "/api/deep/tool/other", None, Origin="", **key)[0] == 400
    # A call that comes when nobody is being answered is too late, and changes nothing.
    late = json.loads(ask(door, "POST", path, None, Origin="", **key)[2])
    assert not late["ok"] and "nobody" in late["text"] and city.state()["made"]["light"] is None
    talk.answer = 1
    assert ask(door, "POST", path, None, Origin="", **key)[0] == 200
    assert city.state()["made"]["light"] == 12
    city.talk = None
    assert ask(door, "POST", path, None, Origin="", **key)[0] == 403


def test_a_talk_that_goes_wrong_says_so_and_goes_on(
    city: Any, door: int, talk: Any, snippbot: Any
) -> None:
    plan = snippbot[3]
    fine = plan["events"]
    plan["events"] = [("error", {"error": "No credit"}), ("turn_done", {})]
    assert say(door, text="Hello")[1][0] == {"t": "error", "text": "No credit"}
    plan["events"] = [("turn_done", {})]
    assert say(door, text="Hello")[1][0]["text"] == "Snippbot gave no answer."
    plan["events"] = fine
    talk._chat, plan["signed_out"] = "", True  # its sign-in ran out
    assert [g["t"] for g in say(door, text="Hello")[1]] == ["text", "end"]
    with talk.busy:
        assert "still being written" in say(door, text="Hello")[1][0]["text"]
    assert say(door, text=" ")[0] == 400
    assert say(door, text="x" * 2001)[0] == 400
    assert say(door, text="Hello", seen={"what": "inside", "id": "nowhere"})[0] == 400
    talk.base = "http://127.0.0.1:9"
    talk._token = ""
    assert say(door, text="Hello")[1][0]["text"] == "Snippbot can't be reached."
    city.talk = None
    assert say(door, text="Hello")[0] == 400
    assert json.loads(ask(door, "GET", "/api/deep/chat")[2]) == {"on": False}


def test_the_snippbot_in_daily_use_is_left_alone(city: Any, tmp_path: Path) -> None:
    chat = sys.modules["deep_chat"]
    for base in (
        "http://127.0.0.1:18781",
        "http://localhost:5173",
        "http://example.com:80",
        "https://127.0.0.1:1",
        "http://localhost",
    ):
        with pytest.raises(chat.ChatError):
            chat.Talk(base, "u", "p", "http://127.0.0.1:1", tmp_path / "c.json")
    chat.Talk(
        "http://localhost:18781", "u", "p", "http://127.0.0.1:1", tmp_path / "c.json", live=True
    )


def test_an_order_is_filled_in_from_the_screen(city: Any) -> None:
    chat = sys.modules["deep_chat"]
    seen, find = chat.read_seen(SEEN, city.known), city.folk.find
    rug = {"do": "add_thing", "what": "rug", "where": "{{where}}", "junk": "x"}
    assert chat.order(rug, seen, find) == {
        "do": "add_thing", "where": "helm", "floor": "2", "what": "rug",
    }  # fmt: skip
    # With all floors open none of them is meant more than another.
    assert "floor" not in chat.order(rug, seen | {"floor": "all"}, find)
    assert chat.order(rug | {"where": city.rules.NAMES["clock"]}, seen, find) == {
        "do": "add_thing",
        "where": "clock",
        "what": "rug",
    }
    assert chat.order({"do": "undo", "where": "clock"}, seen, find) == {"do": "undo"}
    took = {"do": "take_thing", "where": "helm", "floor": "2", "what": "chairs"}
    assert chat.there(took, seen) == {"chair": 2, "stove": 1}
    assert chat.there(took | {"where": "clock"}, seen) is None
    assert chat.there(took | {"floor": "9"}, seen) is None


def test_what_the_page_says_is_on_the_screen_is_read_with_care(city: Any) -> None:
    chat = sys.modules["deep_chat"]
    odd = chat.read_seen(
        {
            "what": "inside", "id": "helm", "floor": 7, "light": "no", "from": "moon", "near": [1, "<b>x"],
            "floors": [{"name": "a\nb", "things": "x", "people": [3, {"name": None}]}, 4],
        },
        city.known,
    )  # fmt: skip
    assert odd["floor"] == "all" and odd["light"] == 12 and odd["from"] is None
    assert odd["near"] == ["b x"] and len(odd["floors"]) == 1
    assert odd["floors"][0]["name"] == "a b" and odd["floors"][0]["things"] == []
    for bad in (None, [], {"what": "moon"}):
        with pytest.raises(chat.ChatError):
            chat.read_seen(bad, city.known)
    assert chat.picture("data:image/png;base64,/9j/") is None
    assert chat.picture("data:image/jpeg;base64,AAAA") is None
    assert chat.picture("data:image/jpeg;base64,/9j/") == b"\xff\xd8\xff"


def tool(door: int, talk: Any, **args: str) -> Any:
    _, _, data = ask(
        door, "POST", f"/api/deep/tool/deep_change?{urlencode(args)}", None, Origin="",
        **{"X-Deep-Key": talk.key},
    )  # fmt: skip
    return json.loads(data)


def test_an_answer_stays_with_the_building_it_was_asked_in(
    city: Any, door: int, talk: Any, snippbot: Any, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(sys.modules["deep_chat"], "REDRAWN", 0.3)
    clock = SEEN | {"id": "clock", "floor": 0}
    got: list[Any] = []

    def during(_: Any) -> None:
        got.append(tool(door, talk, do="add_thing", what="gong"))
        # The person went on to the clock, and somebody writes in another window.
        ask(door, "POST", "/api/deep/seen", {"seen": clock})
        assert "still being written" in say(door, text="And me?", seen=clock)[1][0]["text"]
        got.append(tool(door, talk, do="paint", walls="teal"))
        # The page didn't say what stands there now: only what was added is known.
        got.append(tool(door, talk, do="take_thing", what="stove"))
        got.append(tool(door, talk, do="take_thing", what="gong"))
        assert not city.post("/reset", {})[0]

    snippbot[3]["during"] = during
    say(door, text="A gong and teal walls")
    assert [g["ok"] for g in got] == [True, True, False, True], got
    assert "on the screen" in got[2]["text"]
    made = city.inside("helm")["made"]["floors"]["1"]
    assert made == {"wall": "#357f7c"}
    assert "made" not in city.inside("clock")


def test_only_what_stands_there_is_taken_away(
    city: Any, door: int, talk: Any, snippbot: Any
) -> None:
    got: list[Any] = []

    def during(_: Any) -> None:
        for what, count in (("chair", "3"), ("gong", "1"), ("the chairs", "all")):
            got.append(tool(door, talk, do="take_thing", what=what, count=count))
            ask(door, "POST", "/api/deep/seen", {"seen": SEEN | {"changes": city.changes}})

    snippbot[3]["during"] = during
    say(door, text="Away with them")
    assert [g["ok"] for g in got] == [False, False, True]
    assert "two chairs" in got[0]["text"] and "no “gong”" in got[1]["text"]
    assert city.inside("helm")["made"]["floors"]["1"] == {"gone": ["chair:2"]}


def test_the_talk_mends_itself(
    city: Any, door: int, talk: Any, snippbot: Any, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    _, asked, _, plan = snippbot
    assert [g["t"] for g in say(door, text="Hello")[1]] == ["text", "end"]
    plan["signed_out"] = True  # in the middle of a talk
    assert [g["t"] for g in say(door, text="Hello")[1]] == ["text", "end"]
    # A stream that ends before the answer does isn't an answer.
    plan["events"] = [
        ("content_delta", {"delta": "It is \ud83d"}),
        ("content_delta", {"delta": "\ude00 so"}),
    ]
    got = say(door, text="Hello \ud800")[1]
    assert got[-2] == {"t": "error", "text": "The answer broke off."}
    shown = json.loads(ask(door, "GET", "/api/deep/chat")[2])
    assert shown["lines"][-1] == {
        "who": "agent", "text": "It is \U0001f600 so", "did": [], "error": "The answer broke off.",
    }  # fmt: skip
    assert shown["lines"][-2]["text"] == "Hello" and not shown["busy"]
    # A full disk loses the copy and not the talk.
    talk.keep = tmp_path / "none" / "chat.json"
    say(door, text="Hello")
    assert not talk.busy.locked()
    plan["events"] = [("approval_required", {})]
    assert "wants a yes" in say(door, text="Hello")[1][0]["text"]
    # A conversation that was deleted there is begun anew, and a half-made one isn't used.
    before = sum(p == "/api/chat/conversations" for _, p, _ in asked)
    plan["events"] = [("content_delta", {"delta": "Hi."}), ("turn_done", {})]
    plan["gone"] = True
    assert [g["t"] for g in say(door, text="Hello")[1]] == ["text", "end"]
    assert sum(p == "/api/chat/conversations" for _, p, _ in asked) == before + 1
    talk._chat, plan["no_mode"] = "", True
    assert "refused" in say(door, text="Hello")[1][0]["text"] and not talk._chat
    assert [g["t"] for g in say(door, text="Hello")[1]] == ["text", "end"]


def test_an_answer_that_was_given_up_is_stopped_there_too(
    door: int, talk: Any, snippbot: Any
) -> None:
    _, asked, _, plan = snippbot
    begun = ("turn_start", {"turn_id": "t9"})
    plan["events"] = [begun, ("approval_required", {})]
    say(door, text="Hello")
    stops = [b for _, p, b in asked if p.endswith("/turn/stop")]
    assert stops == [{"turn_id": "t9"}]
    # One that ended by itself isn't stopped: that could hit the next one.
    plan["events"] = [begun, ("content_delta", {"delta": "Hi."}), ("turn_done", {})]
    say(door, text="Hello")
    assert len([p for _, p, _ in asked if p.endswith("/turn/stop")]) == 1


def test_what_the_screen_says_is_not_called_clean(door: int, talk: Any, snippbot: Any) -> None:
    say(door, text="Hello")
    sent = next(b for _, p, b in snippbot[1] if p == "/api/chat/messages/stream")
    assert sent["page_context"]["scan"]["level"] != "clean"


def test_odd_answers_leave_nothing_shut(door: int, talk: Any, snippbot: Any) -> None:
    plan = snippbot[3]
    plan["events"] = [("error", {"error": "\ud83d"}), ("turn_done", {})]
    assert say(door, text="Hello")[1][-1] == {"t": "end"}
    # Nothing, a list and a word where a piece belongs are passed over.
    plan["events"] = [
        ("content_delta", x) for x in (None, [1], "x", {"delta": None}, {"delta": "Hi."})
    ]
    plan["events"].append(("turn_done", {}))
    assert say(door, text="Hello")[1] == [{"t": "text", "text": "Hi."}, {"t": "end"}]
    talk._chat, talk._ask = "", lambda *_, **__: None  # it answers, but not with what was asked for
    assert "broke off" in say(door, text="Hello")[1][0]["text"]
    assert not talk.busy.locked() and ask(door, "GET", "/api/deep/chat")[0] == 200


def test_nobody_is_sent_on_with_the_sign_in(
    door: int, talk: Any, monkeypatch: pytest.MonkeyPatch
) -> None:
    came: list[Any] = []

    class Other(BaseHTTPRequestHandler):
        def do_GET(self) -> None:  # noqa: N802
            came.append(self.headers.get("Authorization"))
            self.send_response(302 if self.path == "/first" else 200)
            self.send_header("Location", f"http://127.0.0.1:{self.server.server_address[1]}/on")
            self.end_headers()

        def log_message(self, format: str, *args: Any) -> None:
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), Other)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    talk.base, talk._token = f"http://127.0.0.1:{server.server_port}", "t"
    with pytest.raises(sys.modules["deep_chat"].ChatError):
        talk._ask("GET", "/first")
    server.shutdown()
    server.server_close()
    assert came == ["Bearer t"]


def test_the_talk_goes_on_after_a_new_start(door: int, talk: Any, snippbot: Any) -> None:
    say(door, text="Hello")
    again = type(talk)(talk.base, "u", "p", talk.here, talk.keep)
    assert again._chat == talk._chat != "" and again.lines == talk.lines
    assert not type(talk)(talk.base, "u", "p", talk.here, talk.keep, model="other")._chat
    # The server was stopped while an answer was being written.
    talk._keep_line(who="you", text="And now?")
    again = type(talk)(talk.base, "u", "p", talk.here, talk.keep)
    assert again.lines[-1]["error"] and again.lines[-2]["text"] == "And now?"


def test_only_what_was_drawn_after_the_last_change_counts(
    city: Any, door: int, talk: Any, snippbot: Any, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(sys.modules["deep_chat"], "REDRAWN", 0.3)
    got: list[Any] = []

    def during(_: Any) -> None:
        for _i in range(3):  # told three times before anything was drawn anew
            ask(door, "POST", "/api/deep/seen", {"seen": SEEN})
        got.append(tool(door, talk, do="furnish", kind="bunks"))
        ask(door, "POST", "/api/deep/seen", {"seen": SEEN | {"changes": city.changes - 1}})
        got.append(tool(door, talk, do="take_thing", what="stove"))
        ask(door, "POST", "/api/deep/seen", {"seen": SEEN | {"changes": city.changes}})
        got.append(tool(door, talk, do="take_thing", what="stove"))

    snippbot[3]["during"] = during
    say(door, text="Bunks, and no stove", seen=SEEN | {"changes": city.changes})
    assert [g["ok"] for g in got] == [True, False, True], got


def test_half_a_character_on_the_screen_is_left_out(
    city: Any, door: int, talk: Any, snippbot: Any
) -> None:
    got: list[Any] = []
    path = "/api/deep/tool/deep_look"

    def during(_: Any) -> None:
        got.append(ask(door, "POST", path, None, Origin="", **{"X-Deep-Key": talk.key}))

    snippbot[3]["during"] = during
    say(door, text="Hello", seen={"what": "city", "near": ["\ud800 Lane"]})
    assert got[0][0] == 200 and "Lane" in json.loads(got[0][2])["text"]


def test_a_folder_has_one_server(city: Any, tmp_path: Path) -> None:
    page = sys.modules["deep_page"]
    with pytest.raises(SystemExit, match="Another server"):
        page.City(ROOT / "server/cities", tmp_path)
    assert city.state()["hour"] >= 0


def test_a_reset_and_a_message_never_meet(
    city: Any, door: int, talk: Any, monkeypatch: pytest.MonkeyPatch
) -> None:
    whole = city.open
    got: list[Any] = []

    def slow(**kw: Any) -> None:
        got.append(say(door, text="Hello")[1][0]["text"])
        whole(**kw)

    monkeypatch.setattr(city, "open", slow)
    monkeypatch.setattr(city, "looked", lambda _: "")
    # Not through the door: the message has to come while the lock of the city is free.
    assert city.post("/reset", {})[0]
    assert "still being written" in got[0] and not talk.lines and not talk.busy.locked()


def test_a_body_that_stops_short_is_answered(
    city: Any, door: int, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(sys.modules["deep_page"], "WAIT", 0.3)
    with socket.create_connection(("127.0.0.1", door), timeout=30) as s:
        s.settimeout(30)
        s.sendall(
            f"POST /api/deep/act HTTP/1.1\r\nHost: 127.0.0.1:{door}\r\nOrigin: http://127.0.0.1:{door}\r\n"
            "Content-Type: application/json\r\nContent-Length: 100\r\n\r\n{}".encode()
        )
        assert b" 400 " in s.recv(200).partition(b"\r\n")[0]


def _late(door: int, key: str, do: str = "do=light&hour=noon") -> Any:
    path = f"/api/deep/tool/deep_change?{do}"
    return ask(door, "POST", path, None, Origin="", **{"X-Deep-Key": key})


def test_a_call_of_a_given_up_answer_is_refused_in_the_next_one(
    city: Any, door: int, talk: Any, snippbot: Any
) -> None:
    plan, keys, got = snippbot[3], [talk.key], []
    plan["events"] = [("content_delta", {"delta": "Hm"})]  # and there it breaks off
    say(door, text="First")
    plan["during"] = lambda _: got.extend([_late(door, keys[0])[0], _late(door, talk.key)[0]])
    plan["events"] = [("turn_done", {})]
    say(door, text="Second")
    assert got == [403, 200] and len(talk.lines[-1]["did"]) == 1


def test_a_call_that_waited_past_the_end_changes_nothing(
    city: Any, door: int, talk: Any, snippbot: Any
) -> None:
    got: list[Any] = []
    calls: list[threading.Thread] = []

    def during(_: Any) -> None:
        city.lock.acquire()  # the call is let in, and waits for the city until its answer is over
        calls.append(threading.Thread(target=lambda: got.append(_late(door, talk.key))))
        calls[0].start()
        time.sleep(0.3)

    snippbot[3]["during"] = during
    try:
        said = say(door, text="Hello")
    finally:
        city.lock.release()
    calls[0].join(20)
    assert said[1][-1] == {"t": "end"}
    assert not json.loads(got[0][2])["ok"] and city.state()["made"]["light"] is None


@pytest.mark.parametrize("piece", [b": ping\n", b"x"])  # a line, and none at all
def test_what_says_nothing_doesnt_stop_the_clock(
    piece: bytes, door: int, talk: Any, monkeypatch: pytest.MonkeyPatch
) -> None:
    class Pings:
        def __enter__(self) -> Any:
            return self

        def __exit__(self, *_: Any) -> None:
            pass

        def read1(self, _: int) -> bytes:
            time.sleep(0.02)
            return piece

    whole = talk._open
    monkeypatch.setattr(sys.modules["deep_chat"], "TURN", 0.2)
    monkeypatch.setattr(
        talk,
        "_open",
        lambda m, p, *a, **k: Pings() if p.endswith("/stream") else whole(m, p, *a, **k),
    )
    began = time.monotonic()
    assert "too long" in say(door, text="Hello")[1][0]["text"]
    assert time.monotonic() - began < 3 and not talk.busy.locked()


def test_calls_at_once_dont_trust_what_the_first_changed(
    city: Any, door: int, talk: Any, snippbot: Any
) -> None:
    got: list[Any] = []

    def during(_: Any) -> None:
        do = "do=take_thing&what=stove"
        both = [
            threading.Thread(target=lambda: got.append(json.loads(_late(door, talk.key, do)[2])))
            for _i in range(2)
        ]
        with city.lock:
            for x in both:
                x.start()
            time.sleep(0.5)
        for x in both:
            x.join(20)

    snippbot[3]["during"] = during
    say(door, text="Away with it")
    assert sorted(g["ok"] for g in got) == [False, True], got


def test_a_message_from_an_old_drawing_lists_no_things(
    city: Any, door: int, talk: Any, snippbot: Any
) -> None:
    city.changes = 5
    say(door, text="Hello")
    sent = next(b for _, p, b in snippbot[1] if p == "/api/chat/messages/stream")
    page = sent["page_context"]["text"]
    assert "chair" not in page and "being drawn anew" in page


def test_a_reset_just_before_a_message_is_told_as_it_is(
    city: Any, door: int, talk: Any, snippbot: Any, monkeypatch: pytest.MonkeyPatch
) -> None:
    city.post("/change", {"order": {"do": "light", "hour": "noon"}})
    whole = talk.say

    def first_reset(*a: Any) -> Any:
        assert city.post("/reset", {})[0]
        return whole(*a)

    monkeypatch.setattr(talk, "say", first_reset)
    say(door, text="Hello", seen=SEEN | {"changes": city.changes})
    sent = next(b for _, p, b in snippbot[1] if p == "/api/chat/messages/stream")
    assert "being drawn anew" in sent["page_context"]["text"]


def test_a_reset_doesnt_write_the_mark_again(
    city: Any, door: int, monkeypatch: pytest.MonkeyPatch
) -> None:
    def full(*_: Any, **__: Any) -> None:
        raise OSError("no room")

    monkeypatch.setattr(Path, "write_text", full)
    was = city.changes
    assert city.post("/reset", {})[0] and city.changes == was + 1


def test_without_a_drawing_nobody_is_waited_for(
    city: Any, door: int, talk: Any, snippbot: Any
) -> None:
    city.changes = 5
    took: list[float] = []

    def during(_: Any) -> None:
        began = time.monotonic()
        _late(door, talk.key)
        took.append(time.monotonic() - began)

    snippbot[3]["during"] = during
    say(door, text="Hello", seen={"what": "city"})
    assert took[0] < 2


def test_a_number_that_isnt_one_is_refused_in_words(city: Any) -> None:
    chat = sys.modules["deep_chat"]
    seen = chat.read_seen(SEEN, city.known)
    assert chat.there({"where": "helm", "floor": "\u00b2"}, seen) is None
    assert chat._counted(["\u00b2 x table"]) == {"\u00b2 x table": 1}


def test_an_answer_ends_after_the_change_it_asked_for(
    city: Any, door: int, talk: Any, snippbot: Any, monkeypatch: pytest.MonkeyPatch
) -> None:
    whole, calls = city.make, []

    def slow(*a: Any) -> Any:
        time.sleep(1)  # the answer is over long before
        return whole(*a)

    def during(_: Any) -> None:
        calls.append(threading.Thread(target=lambda: _late(door, talk.key)))
        calls[0].start()
        time.sleep(0.3)

    monkeypatch.setattr(city, "make", slow)
    snippbot[3]["during"] = during
    say(door, text="Light, please")
    calls[0].join(20)
    assert city.state()["made"]["light"] == 12 and len(talk.lines[-1]["did"]) == 1


def test_a_call_that_waits_for_the_page_past_its_answer_isnt_the_next_ones(
    city: Any, door: int, talk: Any, snippbot: Any
) -> None:
    got: list[Any] = []
    wait = threading.Event()
    calls: list[threading.Thread] = []
    whole = talk.used

    def used(changes: int) -> Any:
        wait.wait(20)
        return whole(changes)

    def first(_: Any) -> None:
        talk.used = used
        calls.append(threading.Thread(target=lambda: got.append(_late(door, talk.key))))
        calls[0].start()
        time.sleep(0.3)

    def second(_: Any) -> None:
        wait.set()
        calls[0].join(20)

    for hook in (first, second):  # both end as they should
        snippbot[3]["during"] = hook
        say(door, text="Hello")
    assert not json.loads(got[0][2])["ok"] and city.state()["made"]["light"] is None


def test_the_conversation_is_known_before_its_first_answer(
    door: int, talk: Any, snippbot: Any
) -> None:
    kept: list[Any] = []
    snippbot[3]["during"] = lambda _: kept.append(json.loads(talk.keep.read_text())["chat"])
    say(door, text="Hello")
    assert kept == [talk._chat] != [""]


def test_a_server_that_ends_stops_the_answer_too(door: int, talk: Any, snippbot: Any) -> None:
    say(door, text="Hello")
    talk.answer, talk._turn_id = 7, "t7"
    talk.close()
    assert [b for _, p, b in snippbot[1] if p.endswith("/turn/stop")] == [{"turn_id": "t7"}]


def test_a_large_building_is_told_again_too(city: Any, door: int, talk: Any) -> None:
    long = "\u00e4" * 80  # as much as is read of it, and in the longest writing
    floor = {
        "name": long, "use": long, "rooms": [long] * 12, "things": [long] * 40,
        "people": [{"name": long, "does": long, "out": False}] * 40,
    }  # fmt: skip
    big = SEEN | {"floors": [floor] * 24}
    assert ask(door, "POST", "/api/deep/seen", {"seen": big})[0] == 200


def test_an_answer_without_a_number_is_asked_for_it(door: int, talk: Any, snippbot: Any) -> None:
    whole = talk._ask

    def asks(how: str, path: str, *a: Any, **kw: Any) -> Any:
        got = whole(how, path, *a, **kw)
        return {"turn": {"turn_id": "t3"}} if how == "GET" and path.endswith("/turn") else got

    talk._ask = asks
    snippbot[3]["events"] = []
    say(door, text="Hello")
    assert [b for _, p, b in snippbot[1] if p.endswith("/turn/stop")] == [{"turn_id": "t3"}]


def test_a_call_that_is_let_in_as_its_answer_breaks_off_isnt_the_next_ones(
    city: Any, door: int, talk: Any, snippbot: Any, monkeypatch: pytest.MonkeyPatch
) -> None:
    """The next answer begins between the look at the key and the change."""
    page, old = sys.modules["deep_page"], talk.key
    talk.answer = 1
    whole = page.hmac.compare_digest

    def slow(*a: Any) -> bool:
        good = bool(whole(*a))
        with talk.hands:
            talk.answer = 2
        return good

    monkeypatch.setattr(page.hmac, "compare_digest", slow)
    late = json.loads(_late(door, old)[2])
    assert not late["ok"] and city.state()["made"]["light"] is None


def test_a_reset_that_fails_late_makes_the_old_drawing_old(
    city: Any, monkeypatch: pytest.MonkeyPatch
) -> None:
    was = city.changes

    def full(*_: Any) -> None:
        raise OSError("no")

    with monkeypatch.context() as m:
        m.setattr(city.life.Deep, "arrive", full)  # the city is another one by then
        with pytest.raises(OSError):
            city.post("/reset", {})
    assert city.changes > was and city.state()["hour"] >= 0


def test_the_next_message_waits_until_a_given_up_answer_is_over(
    city: Any, door: int, talk: Any, snippbot: Any, monkeypatch: pytest.MonkeyPatch
) -> None:
    """It could still call the tools, which have the new key by then."""
    monkeypatch.setattr(sys.modules["deep_chat"], "ENDING", 0.3)
    _, asked, tools, plan = snippbot
    fine, plan["events"] = plan["events"], [("turn_start", {"turn_id": "t9"})]
    plan["goes_on"] = True
    old = talk.key
    say(door, text="First")
    plan["events"] = fine
    assert "still being stopped" in say(door, text="Second")[1][0]["text"]
    keys = [
        t["execution_config"]["headers"]["X-Deep-Key"]
        for t in tools.values()
        if t["id"] not in ("x", "old")
    ]
    assert set(keys) == {old} != {talk.key}  # nothing was given the new one
    city.post("/reset", {})  # which doesn't forget that
    assert "still being stopped" in say(door, text="Third")[1][0]["text"]
    plan["goes_on"] = False
    assert [g["t"] for g in say(door, text="Fourth")[1]] == ["text", "end"]
    assert {b["turn_id"] for _, p, b in asked if p.endswith("/turn/stop")} == {"t9"}


def test_a_server_that_was_killed_stops_the_answer_it_left(
    door: int, talk: Any, snippbot: Any
) -> None:
    say(door, text="Hello")
    talk._keep_line(who="you", text="And now?")
    again = type(talk)(talk.base, "u", "p", talk.here, talk.keep)
    assert again._left == (talk._chat, "") and talk._left is None


def test_a_call_of_an_answer_with_a_fault_is_refused_in_the_next_one(
    door: int, talk: Any, snippbot: Any
) -> None:
    plan, old, got = snippbot[3], talk.key, []
    plan["events"] = [("error", {"error": "No credit"}), ("turn_done", {})]
    say(door, text="First")
    plan["during"] = lambda _: got.append(_late(door, old)[0])
    say(door, text="Second")
    assert got == [403]


def test_a_floor_that_is_gone_isnt_looked_at(city: Any) -> None:
    chat = sys.modules["deep_chat"]
    seen = chat.read_seen(SEEN | {"floors": SEEN["floors"] * 8, "floor": 15}, city.known)
    told = city.looked(chat.as_drawn(seen, 1))
    assert "floor 16" not in told and "all 3 floors" in told


def test_a_last_piece_without_a_line_end_is_read(talk: Any) -> None:
    import io

    raw = io.BufferedReader(io.BytesIO(b'event: turn_done\ndata: {"turn_id": "t1"}'))
    got = [x for x in talk._events(raw) if x[0]]
    assert got == [("turn_done", {"turn_id": "t1"})]
