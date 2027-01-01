"""Northhold's small server (server/northhold_page.py) and its chat (northhold_chat.py), with a pretend model only:
what it tells the page, its safety, its clock, and a chat that sees the screen and changes the city."""

from __future__ import annotations

import http.client
import importlib
import json
import socket
import sys
import threading
import time
from http.server import ThreadingHTTPServer
from pathlib import Path
from typing import Any

import pytest

ROOT = Path(__file__).parents[2]
RULES = ROOT / "server/cities"


@pytest.fixture
def mods(monkeypatch: pytest.MonkeyPatch) -> Any:
    monkeypatch.syspath_prepend(str(ROOT / "server"))
    before = set(sys.modules)
    page = importlib.import_module("northhold_page")
    chat = importlib.import_module("northhold_chat")
    yield page, chat
    for name in set(sys.modules) - before:
        if name.split(".")[0] in ("cities", "northhold_page", "northhold_chat"):
            del sys.modules[name]


@pytest.fixture
def city(mods: Any, tmp_path: Path) -> Any:
    page, _ = mods
    made = page.City(RULES, tmp_path / "run")
    made.changes = 0
    yield made
    made.close()


@pytest.fixture
def served(mods: Any, city: Any, tmp_path: Path) -> Any:
    page, _ = mods
    built = tmp_path / "built"
    built.mkdir()
    (built / "northhold.html").write_text("<!doctype html><title>Northhold</title>", encoding="utf-8")
    server = ThreadingHTTPServer(("127.0.0.1", 0), page.handler(city, built, 0))
    port = server.server_address[1]
    server.RequestHandlerClass = page.handler(city, built, port)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield port
    server.shutdown()
    server.server_close()


def ask(port: int, method: str, path: str, body: Any = None, **headers: str) -> tuple[int, dict[str, str], bytes]:
    c = http.client.HTTPConnection("127.0.0.1", port, timeout=60)
    data = None if body is None else (body if isinstance(body, bytes) else json.dumps(body).encode())
    h = {"Host": f"127.0.0.1:{port}"}
    if data is not None:
        h |= {"Content-Type": "application/json", "Origin": f"http://127.0.0.1:{port}"}
    h |= headers
    c.request(method, path, body=data, headers=h)
    r = c.getresponse()
    out = (r.status, {k.lower(): v for k, v in r.getheaders()}, r.read())
    c.close()
    return out


SEEN = {"what": "city", "id": "", "floor": "all", "floors": [], "near": [], "light": 12, "from": None}


# ── what the page is told ──


def test_the_page_is_told_how_the_city_stands(city: Any) -> None:
    s = city.state()
    assert s["name"] == "Northhold" and s["running"] and s["clock"].startswith("day 2")
    assert len(s["buildings"]) == len(city.base.HOUSES) and len(s["places"]) == len(city.base.PLACES)
    assert {link["id"] for link in s["links"]} == set(city.trade.LINKS)
    assert s["news"] and s["doing"]["days"]
    assert all("hides" not in p for p in s["people"])
    assert "hides" not in json.dumps(s)


def test_acting_walks_there_and_does_it_or_neither(city: Any) -> None:
    ok, text = city.post("/act", {"place": "deeplode", "action": "dig"})
    assert ok and "dug" in text
    assert city.city.state()["where"]["you"] == "deeplode"
    ok, text = city.post("/act", {"place": "castle", "action": "petition", "item": "more soup"})
    assert not ok and "pass" in text
    assert city.city.state()["where"]["you"] == "deeplode"  # a refusal: didn't walk either
    ok, _ = city.post("/act", {"place": "nowhere", "action": "dig"})
    assert not ok


def test_waiting_jumping_to_kingsnight_running_and_reset(city: Any) -> None:
    assert city.post("/wait", {"hours": 25}) == (False, "Between one hour and a day at a time.")
    assert city.post("/wait", {"hours": True})[0] is False
    ok, _ = city.post("/wait", {"hours": 3})
    assert ok and city.city.state()["hour"] == 27
    ok, text = city.post("/jump", {"to": "kingsnight"})
    s = city.city.state()
    assert ok and city.base.kingsnight(s) and s["hour"] % 24 == 18
    assert city.post("/jump", {"to": "kingsnight"})[0] is False  # it is on now
    ok, _ = city.post("/run", {"on": False})
    assert ok and not city.city.running
    ok, _ = city.post("/reset", {})
    assert ok and city.city.state()["hour"] == 24 and not city.city.running  # pause stays


def test_a_change_from_the_page_goes_through_the_rules(city: Any) -> None:
    ok, text = city.post("/change", {"order": {"do": "shut", "link": "trolley"}})
    assert ok and city.city.state()["cut"] == {"trolley": True}
    assert city.state()["trolley"]["runs"] is False
    ok, text = city.post("/change", {"order": {"do": "shut", "link": "nonsense"}})
    assert not ok and "no such link" in text


# ── safety ──


def test_every_answer_refuses_frames(served: int) -> None:
    for path in ("/api/northhold/state", "/", "/api/northhold/nothing"):
        _, h, _ = ask(served, "GET", path)
        assert h["x-frame-options"] == "DENY" and "frame-ancestors 'none'" in h["content-security-policy"]


def test_a_foreign_host_or_origin_is_refused(served: int) -> None:
    assert ask(served, "GET", "/api/northhold/state", Host="evil.example")[0] == 403
    assert ask(served, "POST", "/api/northhold/wait", {"hours": 1}, Origin="http://evil.example")[0] == 403
    assert ask(served, "POST", "/api/northhold/wait", {"hours": 1}, **{"Content-Type": "text/plain"})[0] == 403
    status, _, body = ask(served, "POST", "/api/northhold/wait", {"hours": 1})
    assert status == 200 and json.loads(body)["ok"]


def test_large_bodies_and_unknown_paths_are_refused(served: int) -> None:
    assert ask(served, "POST", "/api/northhold/wait", b"{" + b" " * 5000 + b"}")[0] == 400
    assert ask(served, "POST", "/api/northhold/explode", {"x": 1})[0] == 400
    assert ask(served, "GET", "/api/northhold/inside?of=nowhere")[0] == 404
    assert ask(served, "GET", "/../../etc/passwd")[0] == 404
    status, _, body = ask(served, "GET", "/api/northhold/inside?of=smithy")
    assert status == 200 and json.loads(body)["name"] == "The Undersmithy"
    assert ask(served, "HEAD", "/")[0] == 405


def test_there_is_no_tool_route_a_web_page_could_call(served: int) -> None:
    status, _, _ = ask(served, "POST", "/api/northhold/tool/northhold_change", {"do": "shut", "link": "mines"})
    assert status in (400, 403)


def test_a_slow_browser_keeps_nobody_waiting(served: int) -> None:
    """A client that sends half a request and waits: the city goes on answering others."""
    slow = socket.create_connection(("127.0.0.1", served))
    slow.sendall(f"POST /api/northhold/wait HTTP/1.1\r\nHost: 127.0.0.1:{served}\r\nContent-Length: 400\r\n".encode())
    began = time.monotonic()
    status, _, _ = ask(served, "GET", "/api/northhold/state")
    assert status == 200 and time.monotonic() - began < 15
    slow.close()


def test_two_servers_cant_open_one_city(mods: Any, city: Any, tmp_path: Path) -> None:
    page, _ = mods
    with pytest.raises(SystemExit, match="Another server"):
        page.City(RULES, tmp_path / "run")


# ── the chat, with a pretend model ──


@pytest.fixture
def talk(mods: Any, city: Any, tmp_path: Path) -> Any:
    _, chat = mods
    city.talk = chat.Talk(chat.PretendModel(), tmp_path / "chat.json")
    return city.talk


def said(city: Any, text: str, seen: dict[str, Any] | None = None) -> list[dict[str, Any]]:
    from northhold_chat import read_seen

    s = read_seen(seen or SEEN, city.known)
    return list(city.talk.say(text, s, lambda: city.looked(s), city.tool))


def test_the_chat_cuts_a_link_and_the_did_line_comes_from_the_rules(city: Any, talk: Any) -> None:
    pieces = said(city, "Please shut the mines.")
    assert [p["t"] for p in pieces][0] == "kept" and {"t": "did"} in pieces and pieces[-1] == {"t": "end"}
    assert city.city.state()["cut"] == {"mines": True}
    assert talk.lines[-1]["did"] == ["Shut: the mines are shut."]


def test_a_refused_change_is_said_to_be_refused(city: Any, talk: Any) -> None:
    pieces = said(city, "shut the dragons.")
    assert {"t": "did"} not in pieces
    text = "".join(p.get("text", "") for p in pieces if p["t"] == "text")
    assert "didn't work" in text and "no such link" in text
    assert city.city.state()["cut"] == {} and talk.lines[-1]["did"] == []


def test_the_chat_looks_at_the_screen_with_what_the_rules_know(city: Any, talk: Any) -> None:
    seen = SEEN | {"what": "outside", "id": "smithy"}
    pieces = said(city, "What am I looking at?", seen)
    text = "".join(p.get("text", "") for p in pieces if p["t"] == "text")
    assert "Undersmithy" in text
    first = talk.model.calls[0]
    assert "Undersmithy" in first[-1]["content"]  # the screen in words goes with the message


def test_things_are_put_where_the_user_looks(city: Any, talk: Any) -> None:
    home = next(h["id"] for h in city.base.HOUSES if h["floors"] >= 2)
    seen = SEEN | {"what": "inside", "id": home, "floor": 1,
                   "floors": [{"name": "a", "use": "b", "rooms": [], "things": [], "people": []}] * 2}  # fmt: skip
    said(city, "add two lamps", seen)
    floors = city.city.state()["made"]["houses"][home]["floors"]
    assert [m["what"] for m in floors["2"]["more"]] == ["lamp", "lamp"]


def test_only_its_two_tools_run_and_a_strange_call_is_refused(mods: Any, city: Any, tmp_path: Path) -> None:
    _, chat = mods
    model = chat.PretendModel([
        {"text": "", "calls": [{"id": "1", "name": "shell", "args": {"cmd": "rm -rf /"}}]},
        {"text": "I can't do that.", "calls": []},
    ])
    city.talk = chat.Talk(model, tmp_path / "c.json")
    pieces = said(city, "run a shell")
    assert "There is no tool shell" in model.calls[1][-1]["content"]
    assert {"t": "did"} not in pieces
    assert [t["function"]["name"] for t in chat.tool_specs()] == ["northhold_look", "northhold_change"]


def test_an_answer_that_never_ends_is_stopped(mods: Any, city: Any, tmp_path: Path) -> None:
    _, chat = mods
    loop = [{"text": "", "calls": [{"id": str(i), "name": "northhold_look", "args": {}}]} for i in range(20)]
    city.talk = chat.Talk(chat.PretendModel(loop), tmp_path / "c.json")
    pieces = said(city, "look forever")
    assert pieces[-2] == {"t": "error", "text": "The answer used too many steps."}
    assert not city.talk.busy.locked()


def test_one_answer_at_a_time(city: Any, talk: Any) -> None:
    talk.busy.acquire()
    try:
        pieces = said(city, "hello")
    finally:
        talk.busy.release()
    assert pieces == [{"t": "error", "text": "The last answer is still being written."}, {"t": "end"}]


def test_the_chat_streams_over_the_server(served: int, city: Any, talk: Any) -> None:
    status, h, body = ask(served, "POST", "/api/northhold/chat", {"text": "shut the trolley", "seen": SEEN})
    lines = [json.loads(x) for x in body.decode().splitlines() if x.strip()]
    assert status == 200 and h["content-type"].startswith("application/x-ndjson")
    assert {"t": "did"} in lines and lines[-1] == {"t": "end"}
    status, _, body = ask(served, "GET", "/api/northhold/chat")
    assert json.loads(body)["lines"][-1]["did"]
    assert ask(served, "POST", "/api/northhold/chat", {"text": "", "seen": SEEN})[0] == 400
    assert ask(served, "POST", "/api/northhold/chat", {"text": "hi", "seen": {"what": "moon"}})[0] == 400


def test_what_the_page_says_is_on_screen_is_cleaned(mods: Any, city: Any) -> None:
    _, chat = mods
    raw = {"what": "inside", "id": "smithy", "floor": 99, "from": "rocket", "light": 99,
           "floors": [{"name": "<script>x</script>" + "a" * 200, "things": ["1 x anvil"] * 90, "people": [{"name": 5}]}],
           "near": ["\x00bad"] * 50}  # fmt: skip
    s = chat.read_seen(raw, city.known)
    assert s["floor"] == "all" and s["from"] is None and s["light"] == 12.0
    assert "<" not in s["floors"][0]["name"] and len(s["floors"][0]["name"]) <= 80
    assert len(s["floors"][0]["things"]) == 40 and len(s["near"]) == 24
    assert chat.read_seen({"what": "city", "id": "nowhere"}, city.known)["id"] == ""


def test_a_model_on_the_network_must_be_on_this_computer_and_never_a_snippbot(mods: Any) -> None:
    _, chat = mods
    for url in ("https://api.example.com/v1", "http://10.0.0.5:8096/v1", "http://127.0.0.1/v1",
                "http://127.0.0.1:18781/v1", "http://127.0.0.1:18801/v1"):  # fmt: skip
        with pytest.raises(chat.ChatError):
            chat.LocalModel(url, "m")
    assert chat.LocalModel("http://127.0.0.1:8096/v1", "m").url.endswith("/v1")


def test_the_page_and_the_server_agree_on_every_field(city: Any) -> None:
    """The fields of ``HoldState`` in ``src/hold/page/types.ts`` are exactly those the server sends."""
    import re

    text = (ROOT / "src/hold/page/types.ts").read_text(encoding="utf-8")
    body = text.partition("export interface HoldState {")[2].partition("\n}")[0]
    fields = set(re.findall(r"^  (\w+)\??:", body, re.M))
    assert fields == set(city.state())
    business = text.partition("export interface HoldBusiness {")[2].partition("\n}")[0]
    some = next(iter(city.state()["buildings"].values()))
    assert set(re.findall(r"^  (\w+)\??:", business, re.M)) == set(some)
