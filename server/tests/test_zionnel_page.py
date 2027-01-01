"""Zionnel's page server (server/zionnel_page.py) and its chat (zionnel_chat.py), against a pretend model only."""

from __future__ import annotations

import http.client
import http.server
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

import pytest

ROOT = Path(__file__).parents[2]
TYPES = ROOT / "src/zion/page/types.ts"


@pytest.fixture
def city(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Any:
    monkeypatch.syspath_prepend(str(ROOT / "server"))
    before = set(sys.modules)
    page = importlib.import_module("zionnel_page")
    made = page.City(ROOT / "server/cities", tmp_path / "run", pace=3600)
    made.changes = 0
    yield made
    made.close()
    for name in set(sys.modules) - before:
        if name.split(".")[0] in ("cities", "zionnel_page", "zionnel_chat"):
            del sys.modules[name]


@pytest.fixture
def door(city: Any, tmp_path: Path) -> Any:
    page = sys.modules["zionnel_page"]
    (tmp_path / "zionnel.html").write_text("<p>the page</p>")
    server = page.PageServer(("127.0.0.1", 0), None)
    server.RequestHandlerClass = page.handler(city, tmp_path, server.server_port)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield server.server_port
    server.shutdown()
    server.server_close()


def ask(port: int, how: str, path: str, body: Any = None, **headers: str) -> Any:
    own = {"Origin": f"http://127.0.0.1:{port}", "Content-Type": "application/json"}
    call = http.client.HTTPConnection("127.0.0.1", port, timeout=30)
    call.request(how, path, None if body is None else json.dumps(body), {**own, **headers})
    got = call.getresponse()
    data = got.read()
    call.close()
    return got.status, dict(got.getheaders()), data


def post(port: int, path: str, body: Any) -> dict[str, Any]:
    code, _, data = ask(port, "POST", f"/api/zionnel{path}", body)
    assert code == 200, data
    got: dict[str, Any] = json.loads(data)
    return got


# ── what the page is told ────────────────────────────────────────────
def test_the_page_is_told_how_the_city_is_doing(city: Any) -> None:
    s = city.state()
    assert s["name"] == "Zionnel" and s["hour"] == 24 and s["running"]
    assert len(s["chain"]["stops"]) == 11 and len(s["chain"]["legs"]) == 12 and len(s["skins"]) == 36
    assert s["burning"] % 24 == 19 and s["coming"] and s["sky"]
    assert {p["id"] for p in s["people"]} >= {"orra", "pell", "ashwing"}
    assert s["you"]["carries"] == {"coin": 12}


def fields(name: str) -> set[str]:
    """The fields of one interface in the page's types."""
    src = TYPES.read_text(encoding="utf-8")
    body = src.split(f"export interface {name} {{")[1].split("\n}")[0]
    return set(re.findall(r"^\s{2}(\w+)\??:", body, re.M))


def test_what_the_page_is_told_fits_its_types(city: Any) -> None:
    s = city.state()
    assert set(s) == fields("ZionState")
    assert set(s["places"][0]) == fields("ZionPlace")
    assert set(s["skins"][0]) == fields("ZionSkin")
    assert set(s["chain"]["legs"]["ledges-listening"]) == fields("ZionLeg")
    inside = city.inside("kitchens")
    assert set(inside) <= fields("ZionInside")


def test_a_place_is_used_from_the_page(city: Any) -> None:
    city.post("/wait", {"hours": 12})  # noon of the second day
    ok, text = city.post("/act", {"place": "table", "action": "sit"})
    assert ok and "seat" in text
    ok, text = city.post("/act", {"place": "table", "action": "sit"})
    assert not ok and "tomorrow" in text
    ok, text = city.post("/act", {"place": "nowhere", "action": "sit"})
    assert not ok


def test_time_waits_jumps_to_the_burning_and_stands_still(city: Any) -> None:
    assert city.post("/wait", {"hours": 25})[0] is False
    ok, _ = city.post("/jump", {})
    s = city.state()
    assert ok and s["burning"] - s["hour"] == 1
    assert city.post("/run", {"on": False})[0] and not city.state()["running"]


def test_an_order_from_the_page_is_kept_and_taken_back(city: Any) -> None:
    ok, text = city.post("/change", {"order": {"do": "cut", "where": "the Shellworks"}})
    assert ok and city.state()["chain"]["legs"]["shellworks-ledges"]["cut"]
    assert any("Shellworks" in f for f in city.state()["feels"])
    ok, _ = city.post("/change", {"order": {"do": "undo"}})
    assert ok and not city.state()["chain"]["legs"]["shellworks-ledges"]["cut"]
    ok, text = city.post("/change", {"order": {"do": "cut", "where": "nowhere"}})
    assert not ok and "no link" in text


def test_a_reset_gives_the_first_city_back(city: Any) -> None:
    city.post("/wait", {"hours": 24})
    assert city.post("/reset", {})[0] and city.state()["hour"] == 24


def test_a_folder_has_one_server(city: Any, tmp_path: Path) -> None:
    page = sys.modules["zionnel_page"]
    with pytest.raises(SystemExit, match="Another server"):
        page.City(ROOT / "server/cities", tmp_path / "run")


# ── the door ─────────────────────────────────────────────────────────
def test_no_other_page_can_show_it_or_use_it(door: int) -> None:
    for path in ("/", "/api/zionnel/state", "/nothing"):
        _, headers, _ = ask(door, "GET", path)
        assert headers["X-Frame-Options"] == "DENY" and headers["Content-Security-Policy"] == "frame-ancestors 'none'"
    assert ask(door, "POST", "/api/zionnel/wait", {"hours": 1}, Origin="http://evil.test")[0] == 403
    assert ask(door, "GET", "/api/zionnel/state", Host="evil.test")[0] == 403
    assert ask(door, "POST", "/api/zionnel/wait", {"hours": 1}, **{"Content-Type": "text/plain"})[0] == 403
    assert ask(door, "POST", "/api/zionnel/wait", {"hours": 1})[0] == 200


def test_odd_requests_are_answered_in_words(door: int) -> None:
    assert ask(door, "POST", "/api/zionnel/explode", {})[0] == 400
    assert ask(door, "POST", "/api/zionnel/wait", {"hours": "x" * 5000})[0] == 400  # too long
    assert ask(door, "GET", "/api/zionnel/inside?of=../../etc")[0] == 404
    assert ask(door, "GET", "/api/zionnel/nothing")[0] == 404
    assert ask(door, "GET", "/../../secret.txt")[0] == 404
    assert ask(door, "HEAD", "/")[0] == 405
    with socket.create_connection(("127.0.0.1", door), timeout=20) as s:
        s.sendall(f"GET http://[ HTTP/1.0\r\nHost: 127.0.0.1:{door}\r\n\r\n".encode())
        assert b" 400 " in s.recv(200)


def test_a_browser_that_doesnt_read_keeps_nobody_waiting(city: Any, door: int, monkeypatch: pytest.MonkeyPatch) -> None:
    whole, calls = city.state, []

    def big() -> Any:  # the first answer is far larger than any socket's buffers, so its sending blocks
        calls.append(1)
        return {"x": "a" * 8_000_000} if len(calls) == 1 else whole()

    monkeypatch.setattr(city, "state", big)
    with socket.socket() as slow:
        slow.setsockopt(socket.SOL_SOCKET, socket.SO_RCVBUF, 2048)
        slow.connect(("127.0.0.1", door))
        slow.sendall(f"GET /api/zionnel/state HTTP/1.1\r\nHost: 127.0.0.1:{door}\r\n\r\n".encode())
        time.sleep(0.5)
        began = time.monotonic()
        assert ask(door, "GET", "/api/zionnel/state")[0] == 200
        assert time.monotonic() - began < 5


def test_an_answer_is_sent_after_the_city_is_let_go(city: Any, door: int, monkeypatch: pytest.MonkeyPatch) -> None:
    """The lock rule itself: built under the city's lock, sent after it, so one slow browser stops nobody."""
    page = sys.modules["zionnel_page"]
    real, held = page.json.dumps, []

    def dumps(value: Any, **kw: Any) -> str:
        if isinstance(value, dict) and value.get("x") == "marker":
            held.append(city.lock.locked())
        return str(real(value, **kw))

    monkeypatch.setattr(page.json, "dumps", dumps)
    monkeypatch.setattr(city, "state", lambda: {"x": "marker"})
    assert ask(door, "GET", "/api/zionnel/state")[0] == 200
    assert held == [False]


def test_what_goes_wrong_is_answered(city: Any, door: int, monkeypatch: pytest.MonkeyPatch) -> None:
    def broken(*_: Any) -> None:
        raise OSError("secret detail")

    monkeypatch.setattr(city, "post", broken)
    code, _, data = ask(door, "POST", "/api/zionnel/reset", {})
    assert code == 500 and "secret" not in data.decode() and "Load the page again" in data.decode()
    assert ask(door, "GET", "/api/zionnel/state")[0] == 200


def test_the_inside_of_a_place_is_asked_for(door: int) -> None:
    code, _, data = ask(door, "GET", "/api/zionnel/inside?of=listening")
    got = json.loads(data)
    assert code == 200 and got["name"] == "The Listening House" and len(got["floors"]) == 3


def test_without_a_model_there_is_no_chat(door: int) -> None:
    code, _, data = ask(door, "GET", "/api/zionnel/chat")
    assert code == 200 and json.loads(data) == {"on": False}
    assert ask(door, "POST", "/api/zionnel/chat", {"text": "hi", "seen": {"what": "city"}})[0] == 400


# ── the chat, with a pretend model ───────────────────────────────────
class Pretend:
    """An OpenAI-compatible endpoint that answers from a script, and keeps what it was sent."""

    def __init__(self) -> None:
        self.script: list[dict[str, Any]] = []
        self.got: list[dict[str, Any]] = []
        pretend = self

        class Door(BaseHTTPRequestHandler):
            def log_message(self, *_: Any) -> None:
                pass

            def do_POST(self) -> None:  # noqa: N802
                body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                pretend.got.append(body)
                msg = pretend.script.pop(0) if pretend.script else {"content": "Nothing more."}
                if msg.get("status"):
                    self.send_response(msg["status"])
                    self.end_headers()
                    return
                data = json.dumps({"choices": [{"message": {"role": "assistant", **msg}}]}).encode()
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Door)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.url = f"http://127.0.0.1:{self.server.server_port}/v1"

    def close(self) -> None:
        self.server.shutdown()
        self.server.server_close()


def call(name: str, **args: Any) -> dict[str, Any]:
    return {"id": f"c{name}", "type": "function", "function": {"name": name, "arguments": json.dumps(args)}}


@pytest.fixture
def model(city: Any, tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Any:
    chat = sys.modules["zionnel_chat"]
    monkeypatch.setattr(chat, "REDRAWN", 0.3)  # no page draws here
    pretend = Pretend()
    city.talk = chat.Talk(pretend.url, "pretend", tmp_path / "chat.json")
    yield pretend
    pretend.close()


SEEN = {"what": "inside", "id": "kitchens", "floor": 0, "changes": 0, "light": 12,
        "floors": [{"name": "The cracking hall", "use": "benches", "people": [{"name": "Suet", "does": "cracking"}]}]}  # fmt: skip


def say(port: int, **body: Any) -> tuple[int, list[dict[str, Any]]]:
    code, _, data = ask(port, "POST", "/api/zionnel/chat", body)
    return code, [json.loads(x) for x in data.decode().splitlines() if x.strip()]


def test_the_guide_is_told_what_is_on_the_screen_and_changes_the_city(city: Any, door: int, model: Any) -> None:
    model.script = [
        {"content": "", "tool_calls": [call("zionnel_change", do="cut", where="the Candling Tower")]},
        {"content": "The cable from the Candling Tower is cut; the eggs pile up behind it."},
    ]
    code, pieces = say(door, text="Cut the eggline after the candling, please.", seen=SEEN)
    assert code == 200 and [p["t"] for p in pieces] == ["kept", "did", "text", "end"]
    assert city.state()["chain"]["legs"]["candling-exchange"]["cut"]
    first = model.got[0]
    assert [t["function"]["name"] for t in first["tools"]] == ["zionnel_look", "zionnel_change", "zionnel_time"]
    page = first["messages"][-1]["content"]
    assert "Thousand-Crack Kitchens" in page and "Suet" in page and "not by the person" in page
    assert model.got[1]["messages"][-1]["role"] == "tool" and "cut" in model.got[1]["messages"][-1]["content"]
    line = city.talk.lines[-1]
    assert line["did"] and "Candling Tower" in line["did"][0]


def test_what_it_did_comes_from_the_tools_not_from_its_words(city: Any, door: int, model: Any) -> None:
    model.script = [{"content": "Done! I cut every cable in the city."}]
    _, pieces = say(door, text="Cut everything", seen={"what": "city"})
    assert [p["t"] for p in pieces] == ["kept", "text", "end"]
    assert city.talk.lines[-1]["did"] == [] and not any(g["cut"] for g in city.state()["chain"]["legs"].values())


def test_a_refused_change_is_told_as_not_done(city: Any, door: int, model: Any) -> None:
    model.script = [
        {"content": "", "tool_calls": [call("zionnel_change", do="mood", mood="tornado")]},
        {"content": "There is no tornado here."},
    ]
    say(door, text="A tornado!", seen={"what": "city"})
    assert model.got[1]["messages"][-1]["content"].startswith("Not done: Unknown mood")
    assert city.talk.lines[-1]["did"] == []


def test_a_cut_without_a_place_is_the_screens(city: Any, door: int, model: Any) -> None:
    model.script = [{"content": "", "tool_calls": [call("zionnel_change", do="cut")]}, {"content": "Cut."}]
    say(door, text="Cut this one", seen=SEEN)
    assert city.state()["chain"]["legs"]["kitchens-pans"]["cut"]


def test_time_jumps_to_the_burning_from_the_chat(city: Any, door: int, model: Any) -> None:
    model.script = [{"content": "", "tool_calls": [call("zionnel_time", do="burning")]}, {"content": "Look up."}]
    say(door, text="Show me a Burning", seen={"what": "city"})
    s = city.state()
    assert s["burning"] - s["hour"] == 1


def test_tools_of_other_names_and_odd_fields_do_nothing(city: Any, door: int, model: Any) -> None:
    model.script = [
        {"content": "", "tool_calls": [call("shell", cmd="rm -rf /"),
                                       {"id": "x", "function": {"name": "zionnel_change", "arguments": "{bad"}}]},
        {"content": "I can't do that."},
    ]  # fmt: skip
    say(door, text="Run a shell", seen={"what": "city"})
    results = [m["content"] for m in model.got[1]["messages"] if m["role"] == "tool"]
    assert results == ["Not done: there is no tool called 'shell'.", "Not done: the fields can't be read."]


def test_a_model_that_breaks_says_so_and_the_next_message_goes_on(city: Any, door: int, model: Any) -> None:
    model.script = [{"status": 500}]
    _, pieces = say(door, text="Hello", seen={"what": "city"})
    assert pieces[-2] == {"t": "error", "text": "The model refused that (500)."}
    model.script = [{"content": "Hello again."}]
    _, pieces = say(door, text="Hello?", seen={"what": "city"})
    assert pieces[-2]["t"] == "text" and not city.talk.busy.locked()


def test_a_model_that_never_stops_calling_tools_is_stopped(city: Any, door: int, model: Any) -> None:
    model.script = [{"content": "", "tool_calls": [call("zionnel_look")]} for _ in range(10)]
    _, pieces = say(door, text="Look forever", seen={"what": "city"})
    assert "kept calling tools" in pieces[-2]["text"] and len(model.got) == 6


def test_the_screen_is_read_with_care(city: Any) -> None:
    chat = sys.modules["zionnel_chat"]
    seen = chat.read_seen({"what": "inside", "id": "nowhere", "floors": [{"name": "<script>x"}] * 40,
                           "floor": True, "light": 99, "near": ["a\x00b"] * 50, "from": "rocket"}, city.known)  # fmt: skip
    assert seen["id"] == "" and seen["floors"] == [] and seen["floor"] == "all" and seen["light"] == 12.0
    assert seen["near"] == ["a b"] * 24 and seen["from"] is None
    with pytest.raises(chat.ChatError):
        chat.read_seen({"what": "everything"}, city.known)


def test_the_chat_is_never_connected_to_a_snippbot(tmp_path: Path, city: Any) -> None:
    chat = sys.modules["zionnel_chat"]
    for port in (18781, 18790, 18801, 5173, 6173):  # its daemon, gateway, test daemon and UI servers
        with pytest.raises(chat.ChatError, match="never connected to a Snippbot"):
            chat.Talk(f"http://127.0.0.1:{port}/v1", "m", tmp_path / "c.json")
    with pytest.raises(chat.ChatError, match="this computer"):
        chat.Talk("http://example.com:8096/v1", "m", tmp_path / "c.json")


def test_the_talk_is_kept_over_a_new_start(city: Any, door: int, model: Any, tmp_path: Path) -> None:
    model.script = [{"content": "The fog is low."}]
    say(door, text="How is the fog?", seen={"what": "city"})
    chat = sys.modules["zionnel_chat"]
    again = chat.Talk(model.url, "pretend", tmp_path / "chat.json")
    assert [x["who"] for x in again.lines] == ["you", "agent"]


def test_page_server_accepts_module_burst(city: Any) -> None:
    """Observe the actual listen call and connect 24 clients before accepting any of them."""
    from contextlib import ExitStack
    from unittest.mock import Mock

    page = sys.modules["zionnel_page"]
    with ExitStack() as stack:
        server = stack.enter_context(page.PageServer(("127.0.0.1", 0), None, bind_and_activate=False))
        server.server_bind()
        listener = Mock(wraps=server.socket)
        server.socket = listener
        server.server_activate()
        listener.listen.assert_called_once_with(128)
        waiting = [
            stack.enter_context(socket.create_connection(server.server_address, timeout=5)) for _ in range(24)
        ]
        # And all of them are answered, the last ones first: none has to wait for one that hasn't asked yet.
        server.RequestHandlerClass = http.server.SimpleHTTPRequestHandler
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            for client in reversed(waiting):
                client.sendall(b"HEAD / HTTP/1.0\r\n\r\n")
                assert client.recv(64).startswith(b"HTTP/1.0 200")
        finally:
            server.shutdown()
            thread.join(5)
