"""Shows that Labyrinth's tests fail on a faulty version: plants one fault at a time, runs the tests that should catch
it, and puts the code back.

    python server/labyrinth_faults.py [--only name,name] [--list]

Each fault is a small change to the rules, the page server, the chat or the page (old text -> new text in one file).
It passes only when the named tests FAIL with the fault in place. The file is always put back, also after an error or
Ctrl-C; a fault whose old text isn't found counts as broken (the code moved on and the fault must be renewed).
Writes the results to stdout and to ``--out`` (JSON). Standard library only.
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import time
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RULES = "server/cities"
CORE_TESTS = "server/tests"
SCENE = "."


@dataclass(frozen=True)
class Fault:
    name: str
    file: str
    old: str
    new: str
    tests: tuple[str, ...]  # pytest node ids, or "vitest:<file>[::name]"
    why: str


T_RULES = f"{CORE_TESTS}/test_labyrinth.py"
T_DAYS = f"{CORE_TESTS}/test_labyrinth_days.py"
T_PAGE = f"{CORE_TESTS}/test_labyrinth_page.py"

FAULTS: tuple[Fault, ...] = (
    # ── the loop ──
    Fault("pour ignores a closed arm", f"{RULES}/labyrinth_glim.py",
          'if arm in cut or x in cut:\n                g["got"][x] = 0', 'if x in cut:\n                g["got"][x] = 0',
          (f"{T_RULES}::test_a_closed_arm_takes_no_glim_at_the_kindling",),
          "closing an arm must darken its side"),
    Fault("glim leaks at the pour", f"{RULES}/labyrinth_glim.py",
          'g["pour"], g["spent"] = poured, g["spent"] + poured', 'g["pour"], g["spent"] = poured, g["spent"] + poured // 2',
          (f"{T_RULES}::test_the_books_of_the_loop_stay_right_through_rain_and_spill",
           f"{T_DAYS}::test_four_hundred_days_and_nobody_starves"),
          "the loop's volume must be kept"),
    Fault("a closed channel swallows the glim", f"{RULES}/labyrinth_glim.py",
          'g["got"][x] = 0  # the closed channel lets it by\n                continue',
          'g["got"][x] = 0  # the closed channel lets it by\n                light = 0\n                continue',
          (f"{T_RULES}::test_a_closed_channel_lets_the_glim_by_to_the_next_station",),
          "a station's closed channel lets the glim by"),
    Fault("the Thirst drinks at night", f"{RULES}/labyrinth_glim.py",
          'if "thirst" not in cut and sun > 0:\n        drink = DRAW * g["roots"] * g["mouths"] * sun / 10_000',
          'if "thirst" not in cut:\n        drink = DRAW * g["roots"] * g["mouths"] / 10_000',
          (f"{T_RULES}::test_the_thirst_drinks_by_day_only",), "only the sun pulls the water up"),
    Fault("follow ignores a closed link", f"{RULES}/labyrinth_glim.py",
          '        if link in cut:\n            return way\n        way.append(then)', '        way.append(then)',
          (f"{T_RULES}::test_closing_a_link_of_the_loop_breaks_the_way_of_every_drop",),
          "the drop test must fail when the loop is cut"),
    Fault("the Hush never falls", f"{RULES}/labyrinth_glim.py",
          '        g["hush"] = hush', '        g["hush"] = False',
          (f"{T_RULES}::test_the_hush_falls_when_the_pour_is_thin_and_lifts_when_it_is_whole_again",),
          "a thin pour is the Hush"),
    Fault("the giving back is lost", f"{RULES}/labyrinth_glim.py",
          '        g["spent"] -= back\n        g["water"] += back', '        g["spent"] -= back',
          (f"{T_DAYS}::test_four_hundred_days_and_nobody_starves",
           f"{T_RULES}::test_the_books_of_the_loop_stay_right_through_rain_and_spill"),
          "spent glim must come back to the water"),
    # ── the economy ──
    Fault("a favour ties only one cord", f"{RULES}/labyrinth_trade.py",
          '    t["owed"][giver] += 1\n', '',
          (f"{T_RULES}::test_a_favour_ties_a_knot_in_both_cords_and_returning_unties_both",),
          "a knot is in two cords"),
    Fault("nobody returns knots", f"{RULES}/labyrinth_trade.py",
          '        for _ in range(many):\n            if untie(t, str(n)) is None:',
          '        for _ in range(0):\n            if untie(t, str(n)) is None:',
          (f"{T_DAYS}::test_four_hundred_days_and_nobody_is_bound_for_ever",), "knots must be worked off"),
    Fault("roots are not fed", f"{RULES}/labyrinth_trade.py",
          '        state["glim"]["roots"] = min(100.0, roots + laid / ROOT_COST)', '        pass',
          (f"{T_DAYS}::test_four_hundred_days_and_the_hush_is_rare_and_short",
           f"{T_DAYS}::test_cutting_a_link_is_felt_and_opening_it_the_city_finds_back[mulch]"),
          "soil must feed the roots"),
    Fault("stores have no top", f"{RULES}/labyrinth_trade.py",
          '    room = MOST[what] - t[what]', '    room = 10**9',
          (f"{T_DAYS}::test_four_hundred_days_and_no_stock_grows_without_end",), "stocks are bounded"),
    Fault("closing the beds does nothing", f"{RULES}/labyrinth_trade.py",
          '    if "beds" not in cut:\n        turners', '    if True:\n        turners',
          (f"{T_DAYS}::test_cutting_a_link_is_felt_and_opening_it_the_city_finds_back[beds]",),
          "a closed link must be felt"),
    Fault("no neighbour brings soup", f"{RULES}/labyrinth_trade.py",
          '        elif row[0] or _hash(state["seed"], n, state["hour"] // 24, "forage")',
          '        elif _hash(state["seed"], n, state["hour"] // 24, "forage")',
          (f"{T_RULES}::test_a_home_that_went_hungry_is_brought_soup_by_its_neighbours",),
          "nobody goes hungry two days running"),
    Fault("the root mouths are never cleared", f"{RULES}/labyrinth_trade.py",
          '    g["mouths"] = min(100.0, max(0.0, g["mouths"] - SILT + clearing * DIVE))',
          '    g["mouths"] = min(100.0, max(0.0, g["mouths"] - SILT))',
          (f"{T_DAYS}::test_four_hundred_days_and_the_hush_is_rare_and_short",), "silt must be fought"),
    # ── places and orders ──
    Fault("a refusal changes the city", f"{RULES}/labyrinth.py",
          '        return dict(state), Done(False, place, action, str(e), "", (), (who,))',
          '        return s, Done(False, place, action, str(e), "", (), (who,))',
          (f"{T_RULES}::test_a_refusal_never_keeps_half_of_what_was_done",),
          "refused = the old state"),
    Fault("the Moonmarket opens by day", f"{RULES}/labyrinth.py",
          '    if not moods.night(s["hour"]):\n        raise Refused("The Moonmarket', '    if False:\n        raise Refused("The Moonmarket',
          (f"{T_RULES}::test_the_moonmarket_opens_only_at_night",), "closed and folded by day"),
    Fault("undo forgets", f"{RULES}/labyrinth_rooms.py",
          '        made[last["key"]] = last["was"]', '        pass',
          (f"{T_RULES}::test_orders_close_open_and_undo",), "undo takes back the last change"),
    Fault("an ordered mood never ends", f"{RULES}/labyrinth_moods.py",
          'if held and held["from"] <= hour < held["until"]:', 'if held and held["from"] <= hour:',
          (f"{T_RULES}::test_an_ordered_mood_holds_for_its_hours_and_does_what_its_own_would",), "a mood holds for its hours"),
    Fault("numbers in the words of a place", f"{RULES}/labyrinth.py",
          'return f"{spot_name(place)} stands dark and still."', 'return f"{spot_name(place)} stands dark (0 glim)."',
          (f"{T_RULES}::test_words_of_a_place_have_no_numbers",), "words come from state without numbers"),
    # ── the page server and the chat ──
    Fault("the server answers a foreign page", "server/labyrinth_page.py",
          'origin.removeprefix("http://") not in own or ', '',
          (f"{T_PAGE}::test_no_other_page_can_show_it_or_use_it",), "Origin must be own"),
    Fault("the server can be framed", "server/labyrinth_page.py",
          '            self.send_header("X-Frame-Options", "DENY")\n', '',
          (f"{T_PAGE}::test_no_other_page_can_show_it_or_use_it",), "no framing"),
    Fault("big bodies are read", "server/labyrinth_page.py",
          'body = json.loads(self.rfile.read(size)) if 0 < size <= most else None',
          'body = json.loads(self.rfile.read(size)) if 0 < size else None',
          (f"{T_PAGE}::test_big_and_broken_bodies_are_refused",), "bodies have a limit"),
    Fault("the answer is sent under the lock", "server/labyrinth_page.py",
          '            try:\n                with city.lock:\n                    value = make()\n            except Exception as e:\n                print(f"{self.path}: {e!r}", flush=True)\n                return self.send(500, {"error": "That went wrong here. Load the page again."})\n            self.send(200, value)',
          '            try:\n                with city.lock:\n                    value = make()\n                    self.send(200, value)\n            except Exception as e:\n                print(f"{self.path}: {e!r}", flush=True)\n                return self.send(500, {"error": "That went wrong here. Load the page again."})',
          (f"{T_PAGE}::test_answers_are_sent_after_the_city_is_let_go",), "a slow browser keeps nobody waiting"),
    Fault("errors show their insides", "server/labyrinth_page.py",
          'return self.send(500, {"error": "That went wrong here. Load the page again."})',
          'return self.send(500, {"error": repr(e)})',
          (f"{T_PAGE}::test_what_goes_wrong_is_answered_in_plain_words",), "plain words only"),
    Fault("the chat runs any tool", "server/labyrinth_chat.py",
          '                    if c["name"] not in TOOLS:', '                    if False:',
          (f"{T_PAGE}::test_a_tool_that_does_not_exist_is_refused",), "only the three tools"),
    Fault("the chat never stops calling tools", "server/labyrinth_chat.py",
          '            for _ in range(CALLS + 1):', '            for _ in range(CALLS * 50):',
          (f"{T_PAGE}::test_a_guide_that_keeps_calling_tools_is_stopped",), "a limit on tool calls"),
    Fault("a model anywhere is asked", "server/labyrinth_chat.py",
          'if u.scheme != "http" or u.hostname not in ("127.0.0.1", "localhost") or not u.port:', 'if not u.scheme:',
          (f"{T_PAGE}::test_a_model_elsewhere_or_a_snippbot_is_refused",), "local models only"),
    Fault("the screen is trusted", "server/labyrinth_chat.py",
          'return re.sub(r"[\\x00-\\x1f\\x7f<>\\ud800-\\udfff]+", " ", value)[:most].strip()', 'return value',
          (f"{T_PAGE}::test_the_guide_sees_what_is_on_the_screen",), "what the page says is checked"),
    Fault("did lines from the model's words", "server/labyrinth_chat.py",
          '                        result = use(c["name"], c["args"] if isinstance(c["args"], dict) else {})',
          '                        result = {"ok": True, "text": "Done."}',
          (f"{T_PAGE}::test_the_guide_says_when_a_change_is_refused",
           f"{T_PAGE}::test_the_guide_closes_an_arm_and_the_page_sees_it"), "did lines come from the tools"),
    # ── the page ──
    Fault("See Inside does nothing", f"{SCENE}/src/laby/page/LabyView.tsx",
          '    scene.current?.inside(picked);', '    void picked;',
          ("vitest:tests/labyrinth-page.test.tsx",), "See Inside opens the home"),
    Fault("Kindling jumps to noon", f"{SCENE}/src/laby/page/LabyView.tsx",
          '    setHour(k - 0.3);', '    setHour(12);',
          ("vitest:tests/labyrinth-page.test.tsx",), "a jump to just before the Kindling"),
    Fault("the chat's show is ignored", f"{SCENE}/src/laby/page/LabyView.tsx",
          '        else if (p.where) select(p.where);', '        else if (p.where) void 0;',
          ("vitest:tests/labyrinth-page.test.tsx",), "the guide can take the view somewhere"),
    Fault("an effect gives back what the drawing returns", f"{SCENE}/src/laby/page/LabyView.tsx",
          '  useEffect(() => {\n    scene.current?.hour(shown);\n  }, [shown]);',
          '  useEffect(() => scene.current?.hour(shown) as unknown as void, [shown]);',
          ("vitest:tests/labyrinth-page.test.tsx",), "the page started black in a real browser once"),
    Fault("rides have corners", f"{SCENE}/src/laby/page/rides.ts",
          '    const n = Math.max(2, Math.ceil(far(b, c) / (step / 2)));', '    const n = 1;',
          ("vitest:tests/labyrinth-rides.test.ts",), "rides are smooth"),
    Fault("the wick repeats a place", f"{SCENE}/src/laby/page/rides.ts",
          '  const left = all.filter((x) => !seen.has(x));', '  const left = [...all];',
          ("vitest:tests/labyrinth-rides.test.ts",), "lost mode leads somewhere new"),
)


def run(tests: tuple[str, ...]) -> tuple[bool, str]:
    """True when every named test passed."""
    py = [t for t in tests if not t.startswith("vitest:")]
    js = [t.removeprefix("vitest:") for t in tests if t.startswith("vitest:")]
    out, ok = "", True
    env = dict(os.environ, PYTHONPATH=str(ROOT / "server"))
    if py:
        # --noconftest: the shared conftest needs files a sparse lane checkout doesn't have; PYTHONPATH pins the core.
        r = subprocess.run([sys.executable, "-m", "pytest", "-x", "-q", "-p", "no:cacheprovider", "--noconftest", *py], cwd=ROOT,
                           capture_output=True, text=True, env=env, timeout=1800)  # fmt: skip
        ok &= r.returncode == 0
        out += r.stdout[-1500:]
        # A failure has to be a failing test, not a run that never started.
        if r.returncode not in (0, 1):
            raise SystemExit(f"pytest could not run (exit {r.returncode}):\n{r.stdout[-1500:]}{r.stderr[-800:]}")
    if js:
        npx = "npx.cmd" if os.name == "nt" else "npx"
        r = subprocess.run([npx, "vitest", "run", *js, "--maxWorkers=2", "--minWorkers=1"], cwd=ROOT / SCENE,
                           capture_output=True, text=True, timeout=1800)  # fmt: skip
        ok &= r.returncode == 0
        out += r.stdout[-1500:]
    return ok, out


def main() -> None:
    p = argparse.ArgumentParser(description=(__doc__ or "").splitlines()[0])
    p.add_argument("--only", default="")
    p.add_argument("--list", action="store_true")
    p.add_argument("--out", type=Path, default=None)
    o = p.parse_args()
    chosen = [f for f in FAULTS if not o.only or any(w.strip() in f.name for w in o.only.split(","))]
    if o.list:
        for f in chosen:
            print(f"{f.name}: {f.why}")
        return
    # First without any fault: every test named must pass, or a test that can't even start would count as a catch.
    clean, out = run(tuple(dict.fromkeys(t for f in chosen for t in f.tests)))
    if not clean:
        print("The tests fail without any fault planted; fix that first.\n" + out)
        sys.exit(2)
    print("control: all named tests pass without a fault", flush=True)
    results = []
    for f in chosen:
        path = ROOT / f.file
        with path.open(encoding="utf-8", newline="") as fh:  # exactly as it is, line ends and all
            text = fh.read()
        if text.count(f.old) != 1:
            results.append({"fault": f.name, "caught": False, "why": "its old text isn't there once: renew the fault"})
            print(f"BROKEN  {f.name}: old text found {text.count(f.old)} times", flush=True)
            continue
        began = time.monotonic()
        try:
            with path.open("w", encoding="utf-8", newline="") as fh:
                fh.write(text.replace(f.old, f.new))
            passed, out = run(f.tests)
        finally:
            with path.open("w", encoding="utf-8", newline="") as fh:
                fh.write(text)
        results.append({"fault": f.name, "caught": not passed, "tests": list(f.tests),
                        "seconds": round(time.monotonic() - began), **({"out": out} if passed else {})})  # fmt: skip
        print(f"{'CAUGHT' if not passed else 'MISSED'}  {f.name} ({round(time.monotonic() - began)} s)", flush=True)
    missed = [r["fault"] for r in results if not r["caught"]]
    print(f"\n{len(results) - len(missed)} of {len(results)} faults caught." + (f" Missed: {', '.join(missed)}" if missed else ""))
    if o.out:
        o.out.write_text(json.dumps(results, indent=1), encoding="utf-8")
    sys.exit(1 if missed else 0)


if __name__ == "__main__":
    main()
