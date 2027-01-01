/**
 * Audit (lane audit, overall lead 15:34): the city's page server answers a browser that opens many connections at once.
 * With the listen queue of Python's `socketserver` (5), a Mac resets the browser's other connections and a module is
 * missing (seen with Labyrinth on the user's Mac). The real `server/northhold_page.py` is started (pretend, no model)
 * on a page of its own, sixty connections are opened at the same moment and each asks for the page: every one must be
 * answered with 200.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PYTHON } from "./python";

const ROOT = join(import.meta.dirname, "..");
const PORT = 5279;
let server: ChildProcess;
let log = "";

beforeAll(async () => {
  const dir = mkdtempSync(join(tmpdir(), "hold-audit-server-"));
  const page = join(dir, "page");
  mkdirSync(page);
  writeFileSync(join(page, "northhold.html"), "<!doctype html><title>Northhold</title>");
  server = spawn(PYTHON, [process.env.AUDIT_PAGE_SERVER ?? join(ROOT, "server/northhold_page.py"), "--page", page, "--run", join(dir, "city"), "--port", String(PORT), "--pretend"], {
    env: { ...process.env, PYTHONPATH: join(ROOT, "server") },
  });
  server.stdout?.on("data", (d) => (log += d));
  server.stderr?.on("data", (d) => (log += d));
  let failed = "";
  server.on("error", (e) => (failed = e.message));
  for (let i = 0; i < 120; i++) {
    if (failed) throw new Error(`the page server can't be started: ${failed}`);
    const up = await fetch(`http://127.0.0.1:${PORT}/northhold.html`).then((r) => r.ok, () => false);
    if (up) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`the page server didn't start: ${log.slice(-400)}`);
}, 120_000);
afterAll(() => {
  server?.kill();
});

/** Opens `n` connections at the same moment, then asks on each for the page: how many answered 200. */
const many = (n: number) =>
  new Promise<{ ok: number; reset: number; other: string[] }>((done) => {
    let [ok, reset, left] = [0, 0, n];
    const other: string[] = [];
    const end = () => --left === 0 && done({ ok, reset, other });
    const sockets = Array.from({ length: n }, () => connect(PORT, "127.0.0.1"));
    for (const s of sockets) {
      let got = "";
      let ended = false;
      const finish = () => {
        if (ended) return;
        ended = true;
        if (/^HTTP\/1\.[01] 200/.test(got)) ok++;
        else other.push(got.slice(0, 40) || "nothing");
        end();
      };
      s.setTimeout(15_000, () => (s.destroy(), finish()));
      s.on("data", (d) => (got += d));
      s.on("error", (e: NodeJS.ErrnoException) => {
        if (ended) return;
        ended = true;
        if (e.code === "ECONNRESET" || e.code === "ECONNREFUSED") reset++;
        else other.push(String(e.code));
        end();
      });
      s.on("end", finish);
      s.on("close", finish);
    }
    // All open first, then every one asks.
    setTimeout(() => sockets.forEach((s) => s.writable && s.write(`GET /northhold.html HTTP/1.1\r\nHost: 127.0.0.1:${PORT}\r\nConnection: close\r\n\r\n`)), 50);
  });

describe("audit: the page server and a browser's many connections", () => {
  it("sixty connections at once are all answered", async () => {
    const r = await many(60);
    expect({ ...r, other: r.other.slice(0, 3) }).toEqual({ ok: 60, reset: 0, other: [] });
  }, 60_000);
});
