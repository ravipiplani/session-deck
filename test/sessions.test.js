import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { Tracker, draw, elapsed, layout, summarize, wrap } from "../io.github.ravipiplani.session-deck.sdPlugin/bin/sessions.js";
import { stillListed } from "../io.github.ravipiplani.session-deck.sdPlugin/bin/desktop.js";
import { MIN, tempDir, writeSession } from "./helpers.js";

const T = 1e12;
const tracker = (dir, options) => new Tracker({ dir, isAlive: () => true, folderExists: () => true, listed: () => true, activity: () => T, card: () => 0, ...options });
const states = (t, now) => Object.fromEntries(t.poll(now).map((s) => [s.key, s.state]));

test("reads each session's state and skips dead or broken files", (t) => {
  const dir = tempDir(t);
  const live = new Set([1, 2, 3, 4, 5]);
  const tr = tracker(dir, { isAlive: (p) => live.has(p) });
  writeSession(dir, 1, { startedAt: T, status: "busy", statusUpdatedAt: T + 9000 });
  writeSession(dir, 2, { startedAt: T, status: "waiting", statusUpdatedAt: T + 9000 });
  writeSession(dir, 3, { startedAt: T, status: "idle", statusUpdatedAt: T + 100 });
  writeSession(dir, 4, { startedAt: T, status: "idle", promptedAt: T, statusUpdatedAt: T + 9000, hostSessionId: "local_a" });
  writeSession(dir, 9, { startedAt: T, status: "busy" });
  fs.writeFileSync(path.join(dir, "5.json"), "{bad");
  assert.deepEqual(states(tr, T + 10_000), { s1: "working", s2: "attention", s3: "idle", local_a: "done" });
});

test("a finished session stays done until it is opened, and after its app closes the process", (t) => {
  const dir = tempDir(t);
  let alive = true;
  let listed = true;
  const tr = tracker(dir, { isAlive: () => alive, listed: () => listed });
  writeSession(dir, 1, { hostSessionId: "local_a", status: "idle", promptedAt: T, statusUpdatedAt: T });
  assert.deepEqual(states(tr, T + 1), { local_a: "done" });
  alive = false;
  assert.deepEqual(states(tr, T + 2), { local_a: "done" });
  listed = false;
  assert.deepEqual(states(tr, T + 3), {});
  alive = listed = true;
  tr.markSeen({ key: "local_a" }, T + 4);
  assert.deepEqual(states(tr, T + 5), { local_a: "idle" });
});

test("a long or silent turn is stuck, and a pause for permission keeps its start time", (t) => {
  const dir = tempDir(t);
  let activity = T;
  const tr = tracker(dir, { activity: () => activity });
  const at = (m) => tr.poll(T + m * MIN)[0];
  writeSession(dir, 1, { status: "busy", promptedAt: T, statusUpdatedAt: T });
  assert.equal(at(5).state, "working");
  assert.equal(at(11).state, "stuck");
  activity = T + 10 * MIN;
  assert.equal(at(11).state, "working");
  writeSession(dir, 1, { status: "waiting", promptedAt: T, statusUpdatedAt: T + 12 * MIN });
  assert.equal(at(14).since, T + 12 * MIN);
  activity = T + 31 * MIN;
  writeSession(dir, 1, { status: "busy", statusUpdatedAt: T + 15 * MIN });
  assert.equal(at(16).since, T);
  assert.equal(at(31).state, "stuck");
});

test("finished sessions disappear with their folder", (t) => {
  const dir = tempDir(t);
  const ws = path.join(dir, "ws");
  fs.mkdirSync(ws);
  const tr = tracker(dir, { folderExists: fs.existsSync });
  writeSession(dir, 1, { cwd: ws, status: "idle", entrypoint: "sdk-ts" });
  writeSession(dir, 2, { cwd: ws, status: "waiting", entrypoint: "sdk-ts" });
  writeSession(dir, 3, { cwd: ws, status: "busy", entrypoint: "cli", statusUpdatedAt: T });
  assert.equal(tr.poll(T).length, 3);
  fs.rmdirSync(ws);
  assert.deepEqual(tr.poll(T).map((s) => s.key), ["s3"]);
});

test("knows which sessions the desktop app still lists", (t) => {
  const dir = tempDir(t);
  const d = path.join(dir, "a/b");
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, "local_1.json"), '{"isArchived":false}');
  fs.writeFileSync(path.join(d, "local_2.json"), '{"isArchived":true}');
  assert.deepEqual(["local_1", "local_2", "local_3"].map((i) => stillListed(i, dir)), [true, false, false]);
});

test("the most important sessions get a key and keep their order", () => {
  const all = [..."abcdefghij"].map((key, i) => ({ key, state: i === 9 ? "attention" : i === 0 ? "working" : "idle", started: i, changed: i }));
  const shown = layout(all, 8);
  assert.equal(shown.length, 8);
  assert.equal(shown[0].key, "a");
  assert.equal(shown.at(-1).key, "j");
});

test("the alert key picks the most urgent session that has waited longest", () => {
  const s = (key, state, changed) => ({ key, state, changed });
  const sum = summarize([s("a", "working", 1), s("b", "attention", 9), s("c", "attention", 5), s("d", "done", 2)]);
  assert.deepEqual([sum.state, sum.count, sum.target.key], ["attention", 2, "c"]);
  assert.equal(summarize([s("a", "working", 1)]).target, undefined);
  assert.equal(summarize([]).state, "idle");
});

test("names wrap and are escaped; times are short", () => {
  assert.deepEqual(wrap("connect-to-stream-deck"), ["connect to", "stream deck"]);
  assert.ok(draw({ state: "idle", name: "a<b&" }).includes("&#60;"));
  assert.deepEqual([0, 59_000, MIN, 59 * MIN, 125 * MIN].map(elapsed), ["<1m", "<1m", "1m", "59m", "2h 5m"]);
});
