"""Northhold in a file: how it stands, the record of what happened, and what its citizens said.

:class:`Hold` keeps it all in one SQLite file. Everything somebody does goes through :meth:`Hold.do`, which stores
the new state and the record of it together, or neither. Hours pass in :meth:`Hold.advance` (``northhold_days``),
and :meth:`Hold.catch_up` lets them pass by the clock on the wall, at most a day in one transaction with the clock,
so a stop can't live an hour twice. No model is asked for anything here. Standard library and this package only.
"""

from __future__ import annotations

import json
import sqlite3
import threading
from collections.abc import Callable, Iterable, Iterator, Mapping
from contextlib import contextmanager
from typing import Any

from . import northhold, northhold_acts, northhold_days, northhold_rooms

PACE = 60.0  # seconds on the wall for an hour of the city
MOST_AT_ONCE = 480  # hours caught up with after a long time off
SET_BACK = 3600.0  # seconds: a clock set back by less is waited for
KEPT_ROWS = 12_000
KEPT_TALKS = 2_000
KEPT_VISITOR = 2_000  # the visitor's own rows: the newest are kept

_SCHEMA = """
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS record (
    id INTEGER PRIMARY KEY AUTOINCREMENT, hour INTEGER NOT NULL, who_json TEXT NOT NULL,
    place TEXT NOT NULL, action TEXT NOT NULL, ok INTEGER NOT NULL, text TEXT NOT NULL,
    told TEXT NOT NULL, changes_json TEXT NOT NULL, folk INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS record_folk ON record (folk, id);
CREATE TABLE IF NOT EXISTS talks (
    id INTEGER PRIMARY KEY AUTOINCREMENT, a TEXT NOT NULL, b TEXT NOT NULL,
    place TEXT NOT NULL, hour INTEGER NOT NULL, lines_json TEXT NOT NULL);
"""


def _dump(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False, sort_keys=True)


class Hold:
    """The city in a file. One lock and one transaction for each change."""

    def __init__(self, path: str, seed: int = 7) -> None:
        self._lock = threading.RLock()
        self._db = sqlite3.connect(path, check_same_thread=False, isolation_level=None)
        self._db.row_factory = sqlite3.Row
        self._db.executescript(_SCHEMA)
        if not self._meta("state"):
            with self._change():
                self._set_meta("state", _dump(northhold.fresh(seed)))

    def close(self) -> None:
        self._db.close()

    @contextmanager
    def _change(self) -> Iterator[None]:
        with self._lock:
            self._db.execute("BEGIN IMMEDIATE")
            try:
                yield
                self._db.execute("COMMIT")
            except BaseException:
                if self._db.in_transaction:
                    self._db.execute("ROLLBACK")
                raise

    def _rows(self, sql: str, *args: Any) -> list[dict[str, Any]]:
        with self._lock:
            rows = [dict(r) for r in self._db.execute(sql, args)]
        for row in rows:
            for key in [k for k in row if k.endswith("_json")]:
                row[key[:-5]] = json.loads(row.pop(key))
        return rows

    def state(self) -> dict[str, Any]:
        state: dict[str, Any] = json.loads(self._meta("state"))
        return state

    def _save(self, state: Mapping[str, Any]) -> None:
        self._set_meta("state", _dump(state))

    # -- what happens
    def do(self, step: Callable[..., tuple[dict[str, Any], northhold_acts.Done]], *args: Any) -> northhold_acts.Done:
        """Runs one step on the city as it is now, and records what came of it."""
        with self._change():
            state, done = step(self.state(), *args)
            self._save(state)
            self._db.execute(
                "INSERT INTO record (hour, who_json, place, action, ok, text, told, changes_json)"
                " VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                (state["hour"], _dump(done.who), done.place, done.action, done.ok, done.text, done.told,
                 _dump(done.changes)),
            )  # fmt: skip
            self._db.execute(
                "DELETE FROM record WHERE folk = 0 AND id <= (SELECT id FROM record WHERE folk = 0"
                " ORDER BY id DESC LIMIT 1 OFFSET ?)", (KEPT_VISITOR,),
            )  # fmt: skip
        return done

    def make(self, order: Any, there: Mapping[str, int] | None = None) -> str:
        """Makes something different (``northhold_rooms``), or raises with the reason."""
        with self._change():
            state, text = northhold_rooms.change(self.state(), order, there)
            self._save(state)
        return text

    def arrive(self, who: str, name: str) -> None:
        if who not in self.state()["where"]:
            self.do(northhold_acts.arrive, who, name)

    def advance(self, hours: int = 1) -> None:
        while hours > 0:
            now = min(hours, 24)
            with self._change():
                self._live(now)
            hours -= now

    def _live(self, hours: int) -> None:
        state = northhold_days.live(self.state(), hours)
        news, chats = state["news"], state["chats"]
        state["news"], state["chats"] = [], []
        self._save(state)
        self._db.executemany(
            "INSERT INTO record (hour, who_json, place, action, ok, text, told, changes_json, folk)"
            " VALUES (?, ?, ?, ?, 1, '', ?, '[]', 1)",
            [(n["hour"], _dump(n["who"]), n["place"], n["action"], n["told"]) for n in news],
        )
        self._db.executemany(
            "INSERT INTO talks (a, b, place, hour, lines_json) VALUES (?, ?, ?, ?, ?)",
            [(c["a"], c["b"], c["place"], c["hour"], _dump(c["lines"])) for c in chats],
        )
        self._db.execute(
            "DELETE FROM record WHERE folk = 1 AND id <= (SELECT id FROM record WHERE folk = 1"
            " ORDER BY id DESC LIMIT 1 OFFSET ?)", (KEPT_ROWS,),
        )  # fmt: skip
        self._db.execute(
            "DELETE FROM talks WHERE id <= (SELECT id FROM talks ORDER BY id DESC LIMIT 1 OFFSET ?)", (KEPT_TALKS,)
        )

    # -- the clock on the wall
    def _meta(self, key: str) -> str:
        rows = self._rows("SELECT value FROM meta WHERE key = ?", key)
        return str(rows[0]["value"]) if rows else ""

    def _set_meta(self, key: str, value: str) -> None:
        self._db.execute("INSERT OR REPLACE INTO meta VALUES (?, ?)", (key, value))

    @property
    def running(self) -> bool:
        return self._meta("running") != "no"

    def run(self, on: bool, now: float, pace: float = PACE) -> None:
        self.catch_up(now, pace)
        with self._change():
            if on == self.running:
                return
            if on:
                self._set_meta("clock", repr(now - float(self._meta("part") or 0)))
            else:
                part = now - float(self._meta("clock") or now)
                self._set_meta("part", repr(max(0.0, part)))
            self._set_meta("running", "yes" if on else "no")

    def catch_up(self, now: float, pace: float = PACE) -> int:
        passed = 0
        while passed < MOST_AT_ONCE and (n := self.catch_up_a_day(now, pace)):
            passed += n
        return passed

    def catch_up_a_day(self, now: float, pace: float = PACE) -> int:
        with self._change():
            if not self.running:
                return 0
            was = float(self._meta("clock") or now)
            if was - now > SET_BACK:
                was = now
            due = max(0, int((now - was) // pace))
            if due > MOST_AT_ONCE:
                # Longer off than is caught up with: the hours before the last MOST_AT_ONCE are passed over, and said so.
                over = due - MOST_AT_ONCE
                was += over * pace
                due = MOST_AT_ONCE
                self._db.execute(
                    "INSERT INTO record (hour, who_json, place, action, ok, text, told, changes_json, folk)"
                    " VALUES (?, '[]', '', 'slept', 1, '', ?, '[]', 1)",
                    (self.state()["hour"], f"Nobody watched the city for a long time: {over} hours were passed over, "
                     f"and only the last {MOST_AT_ONCE} were lived."),
                )  # fmt: skip
            n = min(due, 24)
            if n:
                self._live(n)
            self._set_meta("clock", repr(was + n * pace))
        return n

    # -- what is asked about it
    def record(
        self, limit: int = 200, *, place: str = "", ok: bool = True, folk: bool | None = None,
        but: Iterable[str] = (),
    ) -> list[dict[str, Any]]:  # fmt: skip
        out = ",".join(but)
        return self._rows(
            "SELECT * FROM record WHERE ok >= ? AND (? = '' OR place = ?) AND ? IN (-1, folk)"
            " AND instr(',' || ? || ',', ',' || action || ',') = 0 ORDER BY id DESC LIMIT ?",
            int(ok), place, place, -1 if folk is None else int(folk), out, limit,
        )  # fmt: skip

    def talks(self, limit: int = 100) -> list[dict[str, Any]]:
        return self._rows("SELECT * FROM talks ORDER BY id DESC LIMIT ?", limit)
