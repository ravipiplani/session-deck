import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { conductorLink } from "../io.github.ravipiplani.session-deck.sdPlugin/bin/conductor.js";
import { demoOn, demoSessions } from "../io.github.ravipiplani.session-deck.sdPlugin/bin/demo.js";
import { plan } from "../io.github.ravipiplani.session-deck.sdPlugin/bin/open.js";
import { Presses } from "../io.github.ravipiplani.session-deck.sdPlugin/bin/press.js";
import { layout } from "../io.github.ravipiplani.session-deck.sdPlugin/bin/sessions.js";
import { HOUR, tempDir } from "./helpers.js";

test("desktop sessions open by link, others by the app they run in", async () => {
  assert.equal((await plan({ host: "local_1" })).url, "claude://code/continue?session=local_1");
  const table = { 30: "20 ttys004 claude", 20: "10 ttys004 -zsh", 10: "1 ?? /Applications/Term.app/Contents/MacOS/Term" };
  assert.deepEqual(await plan({ pid: 30 }, async (pid) => table[pid]), { kind: "app", app: "/Applications/Term.app", tty: "ttys004" });
  assert.equal(await plan({ pid: 1 }), null);
});

test("finds a Conductor chat without touching anything else", async (t) => {
  const db = path.join(tempDir(t), "c.db");
  execFileSync("/usr/bin/sqlite3", [db, "create table sessions(id, workspace_id, claude_session_id); insert into sessions values ('s1', 'w1', 'c1')"]);
  assert.equal(await conductorLink("c1", db), "conductor://workspace?id=w1&session=s1");
  for (const id of ["nope", "x' or 1=1 --", "", undefined]) assert.equal(await conductorLink(id, db), null);
  assert.equal(await conductorLink("c1", `${db}.missing`), null);
  assert.equal(fs.existsSync(`${db}.missing`), false);
});

test("tells a press from a hold", () => {
  const log = [];
  let fire = null;
  const p = new Presses({ onShort: (_, x) => log.push(`short ${x}`), onLong: (_, x) => log.push(`long ${x}`), after: (fn) => { fire = fn; return 1; }, cancel: () => { fire = null; } });
  p.down("k", "a"); p.up("k");
  p.down("k", "b"); fire(); p.up("k");
  p.down("k", "c"); p.drop("k"); p.up("k");
  assert.deepEqual(log, ["short a", "long b"]);
});

test("photo mode switches itself off", (t) => {
  const file = path.join(tempDir(t), "demo");
  assert.equal(demoOn(Date.now(), file), false);
  fs.writeFileSync(file, "");
  assert.equal(demoOn(Date.now(), file), true);
  assert.equal(demoOn(Date.now() + 2.1 * HOUR, file), false);
  assert.equal(layout(demoSessions(), 8).length, 8);
});
