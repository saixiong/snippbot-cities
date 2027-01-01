"""Labyrinth's page server (server/labyrinth_page.py) and its chat (labyrinth_chat.py), with pretend models only:
the routes, the safety of the door, the clock, and a guide that sees the screen and changes the city."""

from __future__ import annotations

import http.client
import http.server
import importlib
import json
import socket
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

import pytest

ROOT = Path(__file__).parents[2]
RULES = ROOT / "server/cities"


@pytest.fixture
def city(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Any:
    monkeypatch.syspath_prepend(str(ROOT / "server"))
    before = set(sys.modules)
    page = importlib.import_module("labyrinth_page")
    made = page.City(RULES, tmp_path)
    made.changes = 0  # the screens in these tests know of none
    made.talk = page.chat.Talk(page.chat.Pretend(made.folk.find), tmp_path / "chat.json")
    yield made
    made.close()
    for name in set(sys.modules) - before:
        if name.split(".")[0] in ("cities", "labyrinth_page", "labyrinth_chat"):
            del sys.modules[name]


@pytest.fixture
def door(city: Any, tmp_path: Path) -> Any:
    page = sys.modules["labyrinth_page"]
    built = tmp_path / "page"  # the built page: a folder of its own, apart from the city's files
    built.mkdir()
    (built / "labyrinth.html").write_text("<p>the page</p>")
    server = page.ThreadingHTTPServer(("127.0.0.1", 0), None)
    server.RequestHandlerClass = page.handler(city, built, server.server_port)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield server.server_port
    server.shutdown()
    server.server_close()


def ask(port: int, how: str, path: str, body: Any = None, **headers: str) -> tuple[int, dict[str, str], bytes]:
    own = {"Origin": f"http://127.0.0.1:{port}", "Content-Type": "application/json"}
    call = http.client.HTTPConnection("127.0.0.1", port, timeout=30)
    call.request(how, path, None if body is None else json.dumps(body), {**own, **headers})
    got = call.getresponse()
    data = got.read()
    call.close()
    return got.status, dict(got.getheaders()), data


SCREEN = {"what": "city", "id": "", "floor": "all", "floors": [], "near": [], "light": 12, "changes": 0}


def chat(port: int, text: str, seen: dict[str, Any] | None = None) -> list[dict[str, Any]]:
    code, _, data = ask(port, "POST", "/api/labyrinth/chat", {"text": text, "seen": seen or SCREEN})
    assert code == 200, data
    return [json.loads(x) for x in data.decode().splitlines() if x.strip()]


# ── what the page is told ──
def test_the_page_is_told_how_the_city_stands(city: Any) -> None:
    s = city.state()
    assert s["name"] == "Labyrinth" and s["running"]
    assert s["glim"]["loop"] and set(s["glim"]["power"]) == set(city.glim.CHANNELS)
    assert s["kindling"]["from"] == 18.35
    assert [c["in"] for c in s["coming"]] == [3, 6, 9, 12]
    assert {p["id"] for p in s["places"]} == set(city.rules.PLACE)
    assert len(s["people"]) == len(city.rules.PEOPLE)
    for p in s["people"]:
        assert city.known(p["at"]) and p["doing"] and "owes" in p["cord"]
    json.dumps(s)


def test_inside_every_place_and_some_homes(city: Any) -> None:
    for where in [*city.rules.PLACE, *[h.id for h in city.trade.HOMES[::97]]]:
        got = city.inside(where)
        assert got["name"], where


def test_the_page_answers_inside_for_every_place_of_the_drawing(door: int, city: Any) -> None:
    """The venues on the boughs (firstwater-0 ...) have no rules of their own; /inside still gives their levels."""
    spots = json.loads((RULES / "data/labyrinth_spots.json").read_text(encoding="utf-8"))
    assert len(spots) >= 60
    for r in spots:
        code, _, data = ask(door, "GET", f"/api/labyrinth/inside?of={r[0]}")
        assert code == 200, r[0]
        assert json.loads(data)["floors"] == r[8], r[0]
    assert ask(door, "GET", "/api/labyrinth/inside?of=nowhere")[0] == 404


def test_the_page_inside_check_fails_when_a_place_is_unknown(door: int, city: Any, monkeypatch: pytest.MonkeyPatch) -> None:
    """The check above, shown to fail: with known() as it was (rules' places and homes only)."""
    monkeypatch.setattr(city, "known", lambda where: where in city.rules.PLACE or where in city.trade.HOME)
    assert ask(door, "GET", "/api/labyrinth/inside?of=firstwater-0")[0] == 404


def test_an_action_from_the_page_walks_there_and_does_it_or_neither(city: Any) -> None:
    before = city.city.state()
    ok, text = city.post("/act", {"place": "kitchen", "action": "stir"})
    assert not ok and "bare" in text
    assert city.city.state()["where"] == before["where"]
    ok, _ = city.post("/act", {"place": "kitchen", "action": "eat"})
    assert ok and city.city.state()["where"]["you"] == "kitchen"
    assert city.post("/act", {"place": "nowhere", "action": "eat"})[0] is False


def test_waiting_running_changing_and_reset(city: Any) -> None:
    hour = city.state()["hour"]
    assert city.post("/wait", {"hours": 25})[0] is False
    assert city.post("/wait", {"hours": 6})[0]
    assert city.state()["hour"] == hour + 6
    assert city.post("/run", {"on": False})[0] and not city.state()["running"]
    ok, _ = city.post("/change", {"order": {"do": "close", "what": "dusk"}})
    assert ok and "dusk" in city.state()["glim"]["closed"]
    assert city.post("/change", {"order": {"do": "close", "what": "dusk"}})[0] is False
    city.post("/reset", {})
    s = city.state()
    assert s["hour"] == hour and not s["glim"]["closed"] and not s["running"]


def test_a_tour_lives_twenty_days_and_tells_each_hour(city: Any, monkeypatch: pytest.MonkeyPatch) -> None:
    page = sys.modules["labyrinth_page"]
    monkeypatch.setattr(page, "TOUR", 2)
    got = city.tour()
    assert len(got["hours"]) == 24
    assert got["hours"][-1]["hour"] == got["first"]["hour"] + 24
    json.dumps(got)


# ── the door ──
def test_no_other_page_can_show_it_or_use_it(door: int) -> None:
    for path in ("/", "/api/labyrinth/state", "/nothing", "/api/labyrinth/nothing"):
        _, headers, _ = ask(door, "GET", path)
        assert headers["X-Frame-Options"] == "DENY", path
        assert headers["Content-Security-Policy"] == "frame-ancestors 'none'"
    code, headers, _ = ask(door, "POST", "/api/labyrinth/wait", {"hours": 1}, Origin="http://evil.test")
    assert code == 403 and headers["X-Frame-Options"] == "DENY"
    assert ask(door, "GET", "/api/labyrinth/state", Host="evil.test")[0] == 403
    assert ask(door, "POST", "/api/labyrinth/wait", {"hours": 1}, **{"Content-Type": "text/plain"})[0] == 403
    assert ask(door, "POST", "/api/labyrinth/wait", {"hours": 1})[0] == 200


def test_big_and_broken_bodies_are_refused(door: int) -> None:
    assert ask(door, "POST", "/api/labyrinth/wait", {"hours": 1, "x": "a" * 5000})[0] == 400
    call = http.client.HTTPConnection("127.0.0.1", door, timeout=20)
    call.request("POST", "/api/labyrinth/wait", b"{not json", {"Origin": f"http://127.0.0.1:{door}",
                                                                "Content-Type": "application/json"})  # fmt: skip
    assert call.getresponse().status == 400
    assert ask(door, "POST", "/api/labyrinth/explode", {})[0] == 400
    assert ask(door, "HEAD", "/api/labyrinth/state")[0] == 405


def test_paths_out_of_the_page_folder_are_not_served(door: int, tmp_path: Path) -> None:
    (tmp_path / "secret.txt").write_text("no")
    for path in ("/../secret.txt", "/%2e%2e/secret.txt", "/labyrinth.db", "/../labyrinth.db"):
        code, _, data = ask(door, "GET", path)
        assert code == 404 and b"SQLite" not in data and data != b"no", path
    assert ask(door, "GET", "/labyrinth.html")[0] == 200


def test_a_browser_that_doesnt_read_keeps_nobody_waiting(door: int, city: Any, monkeypatch: pytest.MonkeyPatch) -> None:
    # An answer far bigger than any buffer between the two, so a browser that doesn't read holds its sender.
    big = {"x": "a" * 8_000_000}
    monkeypatch.setattr(city, "state", lambda: big)
    with socket.socket() as slow:
        slow.setsockopt(socket.SOL_SOCKET, socket.SO_RCVBUF, 2048)
        slow.connect(("127.0.0.1", door))
        slow.sendall(f"GET /api/labyrinth/state HTTP/1.1\r\nHost: 127.0.0.1:{door}\r\n\r\n".encode())
        time.sleep(0.5)
        began = time.monotonic()
        assert ask(door, "GET", "/api/labyrinth/state")[0] == 200
        assert time.monotonic() - began < 10


def test_answers_are_sent_after_the_city_is_let_go(door: int, city: Any, monkeypatch: pytest.MonkeyPatch) -> None:
    """Built under the lock, sent after it: no byte goes to a browser while the city is held."""
    import socketserver

    held: list[bool] = []
    real = socketserver._SocketWriter.write  # type: ignore[attr-defined]

    def write(self: Any, data: Any) -> Any:
        held.append(city.lock.locked())
        return real(self, data)

    monkeypatch.setattr(socketserver._SocketWriter, "write", write)  # type: ignore[attr-defined]
    for how, path, body in (("GET", "/api/labyrinth/state", None), ("POST", "/api/labyrinth/wait", {"hours": 1}),
                            ("GET", "/api/labyrinth/inside?of=kitchen", None)):  # fmt: skip
        assert ask(door, how, path, body)[0] == 200
    assert held and not any(held)


def test_what_goes_wrong_is_answered_in_plain_words(city: Any, door: int, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(city, "state", lambda: 1 / 0)
    code, _, data = ask(door, "GET", "/api/labyrinth/state")
    assert code == 500 and b"ZeroDivision" not in data and b"went wrong" in data


def test_the_inside_route_knows_homes_and_places_only(door: int, city: Any) -> None:
    assert ask(door, "GET", "/api/labyrinth/inside?of=kitchen")[0] == 200
    assert ask(door, "GET", f"/api/labyrinth/inside?of={city.trade.HOMES[5].id}")[0] == 200
    assert ask(door, "GET", "/api/labyrinth/inside?of=../etc")[0] == 404


# ── the chat ──
def test_the_guide_closes_an_arm_and_the_page_sees_it(door: int, city: Any) -> None:
    pieces = chat(door, "Close the dusk arm.")
    assert pieces[0]["t"] == "kept" and pieces[-1]["t"] == "end"
    did = [p for p in pieces if p["t"] == "did"]
    assert did and did[0]["ok"] and "dusk" in did[0]["text"]
    assert "dusk" in json.loads(ask(door, "GET", "/api/labyrinth/state")[2])["glim"]["closed"]
    pieces = chat(door, "undo")
    assert [p for p in pieces if p["t"] == "did"][0]["ok"]
    assert not city.state()["glim"]["closed"]


def test_the_guide_says_when_a_change_is_refused(door: int) -> None:
    pieces = chat(door, "Close the moon.")
    did = [p for p in pieces if p["t"] == "did"]
    assert did and not did[0]["ok"] and did[0]["text"].startswith("Not done")
    text = " ".join(p["text"] for p in pieces if p["t"] == "text")
    assert "Not done" in text


def test_the_guide_takes_the_view_somewhere(door: int) -> None:
    shows = [p for p in chat(door, "Take me to the Kitchen of a Hundred Hands") if p["t"] == "show"]
    assert shows == [{"t": "show", "where": "kitchen"}]
    shows = [p for p in chat(door, "Show me the Kindling") if p["t"] == "show"]
    assert shows == [{"t": "show", "where": "kindling"}]
    shows = [p for p in chat(door, "Ride the gondola") if p["t"] == "show"]
    assert shows == [{"t": "show", "ride": "gondola"}]


def test_the_guide_sees_what_is_on_the_screen(door: int, city: Any) -> None:
    home = city.trade.HOMES[3]
    seen = {"what": "inside", "id": home.id, "floor": 0, "changes": 0, "light": 10,
            "floors": [{"name": "hall", "use": "hall", "people": [{"name": "Orrin", "does": "<b>talking</b>", "out": False}]}]}  # fmt: skip
    looked = city.looked(city_seen(city, seen))
    assert home.name in looked and "Level 1" in looked and "<b>" not in looked
    pieces = chat(door, "What do I see?", seen)
    assert pieces[-1]["t"] == "end" and not [p for p in pieces if p["t"] == "error"]


def city_seen(city: Any, raw: dict[str, Any]) -> dict[str, Any]:
    return sys.modules["labyrinth_chat"].read_seen(raw, city.known)


def test_what_the_page_says_it_sees_is_checked(door: int) -> None:
    for bad in ({"what": "secret"}, "city", {"what": "inside", "id": "nowhere"}):
        code, _, _ = ask(door, "POST", "/api/labyrinth/chat", {"text": "hi", "seen": bad})
        assert code == 400
    assert ask(door, "POST", "/api/labyrinth/chat", {"text": "", "seen": SCREEN})[0] == 400
    assert ask(door, "POST", "/api/labyrinth/chat", {"text": "x" * 2001, "seen": SCREEN})[0] == 400


def test_the_talk_is_kept_and_shown(door: int) -> None:
    chat(door, "Make it rain for 3 hours.")
    shown = json.loads(ask(door, "GET", "/api/labyrinth/chat")[2])
    assert shown["on"] and shown["model"] == "pretend"
    assert [x["who"] for x in shown["lines"]] == ["you", "agent"]
    assert shown["lines"][1]["did"]


def test_one_answer_at_a_time(city: Any) -> None:
    assert city.talk.busy.acquire(blocking=False)
    try:
        pieces = list(city.talk.say("hi", dict(SCREEN, floor="all", near=[], **{"from": None}), lambda: "", city.tool))
        assert pieces[0] == {"t": "error", "text": "The last answer is still being written."}
        assert city.post("/reset", {})[0] is False
    finally:
        city.talk.busy.release()


def test_a_guide_that_can_look_gets_the_picture_and_another_only_the_words(city: Any) -> None:
    chat_ = sys.modules["labyrinth_chat"]
    said: list[Any] = []

    class Looks:
        name = "looks"

        def reply(self, messages: list[dict[str, Any]], _tools: list[dict[str, Any]]) -> dict[str, Any]:
            said.append(messages[-1]["content"])
            return {"text": "A tree.", "calls": []}

    seen = chat_.read_seen(SCREEN, city.known)
    picture = chat_.picture("data:image/jpeg;base64,/9j/4A==")
    assert picture
    for vision in (True, False):
        talk = chat_.Talk(Looks(), Path(city.work).with_name(f"looks-{vision}.json"), vision=vision)
        assert talk.shown()["sees"] is vision
        assert list(talk.say("What is this?", seen, lambda: "the whole city", city.tool, picture))[-1]["t"] == "end"
    with_it, without = said
    assert with_it[0]["text"] == without and "the whole city" in without
    assert with_it[1]["image_url"]["url"] == "data:image/jpeg;base64,/9j/4A=="


def test_a_guide_that_keeps_calling_tools_is_stopped(city: Any) -> None:
    chat_ = sys.modules["labyrinth_chat"]

    class Busy:
        name = "busy"
        n = 0

        def reply(self, _messages: list[dict[str, Any]], _tools: list[dict[str, Any]]) -> dict[str, Any]:
            type(self).n += 1
            return {"text": "", "calls": [{"id": "x", "name": "labyrinth_look", "args": {}}]}

    talk = chat_.Talk(Busy(), Path(city.work).with_name("busy.json"))
    seen = chat_.read_seen(SCREEN, city.known)
    city.talk = talk
    pieces = list(talk.say("look forever", seen, lambda: "", city.tool))
    assert pieces[-2]["t"] == "error" and "without answering" in pieces[-2]["text"]
    assert Busy.n <= chat_.CALLS + 1


def test_a_tool_that_does_not_exist_is_refused(city: Any) -> None:
    chat_ = sys.modules["labyrinth_chat"]

    class Sly:
        name = "sly"

        def __init__(self) -> None:
            self.n = 0

        def reply(self, _messages: list[dict[str, Any]], _tools: list[dict[str, Any]]) -> dict[str, Any]:
            self.n += 1
            if self.n == 1:
                return {"text": "", "calls": [{"id": "x", "name": "run_shell", "args": {"cmd": "rm -rf /"}}]}
            return {"text": "I can't.", "calls": []}

    talk = chat_.Talk(Sly(), Path(city.work).with_name("sly.json"))
    city.talk = talk
    pieces = list(talk.say("go on", chat_.read_seen(SCREEN, city.known), lambda: "", city.tool))
    did = [p for p in pieces if p["t"] == "did"]
    assert did and not did[0]["ok"] and "no tool" in did[0]["text"]


class _Pretend(BaseHTTPRequestHandler):
    """A pretend OpenAI-compatible model: first it closes the kitchen, then it says so."""

    asked: list[dict[str, Any]] = []

    def do_POST(self) -> None:  # noqa: N802
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        type(self).asked.append(body)
        if body["messages"][-1]["role"] == "tool":
            msg = {"role": "assistant", "content": "The Kitchen is closed now; its pots will go cold."}
        else:
            msg = {"role": "assistant", "content": None, "tool_calls": [{"id": "t1", "type": "function", "function": {
                "name": "labyrinth_change", "arguments": json.dumps({"do": "close", "what": "kitchen", "{{x}}": ""})}}]}
        data = json.dumps({"choices": [{"message": msg}]}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, *_: Any) -> None:
        pass


def test_a_local_model_gets_three_tools_and_the_screen(city: Any) -> None:
    chat_ = sys.modules["labyrinth_chat"]
    server = ThreadingHTTPServer(("127.0.0.1", 0), _Pretend)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        model = chat_.Local(f"http://127.0.0.1:{server.server_port}/v1", "pretend")
        city.talk = chat_.Talk(model, Path(city.work).with_name("local.json"))
        pieces = list(city.talk.say("Close the kitchen", chat_.read_seen(SCREEN, city.known),
                                    lambda: "The user sees the whole city.", city.tool))  # fmt: skip
    finally:
        server.shutdown()
        server.server_close()
    first = _Pretend.asked[0]
    assert sorted(t["function"]["name"] for t in first["tools"]) == sorted(chat_.TOOLS)
    assert "The user sees the whole city." in first["messages"][-1]["content"]
    assert [p["t"] for p in pieces] == ["kept", "did", "text", "end"]
    assert "kitchen" in city.state()["glim"]["closed"]


def test_a_model_elsewhere_or_a_snippbot_is_refused() -> None:
    chat_ = importlib.import_module("labyrinth_chat") if "labyrinth_chat" in sys.modules else None
    if chat_ is None:
        sys.path.insert(0, str(ROOT / "server"))
        chat_ = importlib.import_module("labyrinth_chat")
    for url in ("https://api.example.com/v1", "http://10.0.0.2:8096/v1", "http://127.0.0.1/v1",
                "http://127.0.0.1:18781/v1", "http://localhost:18801/v1"):  # fmt: skip
        with pytest.raises(chat_.ChatError):
            chat_.Local(url, "x")


def test_the_page_server_never_mentions_a_snippbot_sign_in() -> None:
    text = (ROOT / "server/labyrinth_page.py").read_text(encoding="utf-8")
    text += (ROOT / "server/labyrinth_chat.py").read_text(encoding="utf-8")
    assert "/api/auth/login" not in text and "PASSWORD" not in text


def _waiting(server_class: Any, n: int = 24) -> tuple[int, int]:
    """Return the requested backlog and the number of real connections admitted before accept."""
    import socket
    from http.server import SimpleHTTPRequestHandler
    from unittest.mock import Mock

    s = server_class(("127.0.0.1", 0), SimpleHTTPRequestHandler, bind_and_activate=False)
    got, socks = 0, []
    try:
        s.server_bind()
        # Observe the real listen call without changing the OS socket or its behavior.
        listener = Mock(wraps=s.socket)
        s.socket = listener
        s.server_activate()
        listener.listen.assert_called_once()
        backlog = listener.listen.call_args.args[0]
        for _ in range(n):
            c = socket.socket()
            c.settimeout(0.25)
            try:
                c.connect(("127.0.0.1", s.server_port))
                got += 1
            except OSError:
                pass
            socks.append(c)
    finally:
        for c in socks:
            c.close()
        s.server_close()
    return backlog, got


def test_the_page_server_lets_the_page_ask_for_its_modules_at_once(city: Any) -> None:
    """The page asks for some forty modules at once; with Python's queue of 5 waiting connections macOS reset the rest
    and the city wasn't drawn."""
    page = sys.modules["labyrinth_page"]
    assert page.PageServer.request_queue_size >= 128
    backlog, admitted = _waiting(page.PageServer)
    assert backlog >= 128
    assert admitted == 24

    # And all of them are answered, the last ones first: none has to wait for one that hasn't asked yet.
    with page.PageServer(("127.0.0.1", 0), http.server.SimpleHTTPRequestHandler) as server:
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        waiting = [socket.create_connection(server.server_address, timeout=5) for _ in range(24)]
        thread.start()
        try:
            for client in reversed(waiting):
                client.sendall(b"HEAD / HTTP/1.0\r\n\r\n")
                assert client.recv(64).startswith(b"HTTP/1.0 200")
        finally:
            for client in waiting:
                client.close()
            server.shutdown()
            thread.join(5)
