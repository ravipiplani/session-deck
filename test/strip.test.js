import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { Usage, countdown, drawStrip, headline, reading, reset } from "../io.github.ravipiplani.session-deck.sdPlugin/bin/strip.js";
import { HOUR, MIN, tempDir } from "./helpers.js";

const N = Date.UTC(2026, 0, 1);
const limit = (utilization, left = HOUR) => ({ utilization, resets_at: new Date(N + left).toISOString() });
const sessions = (...states) => states.map((state) => ({ state }));

test("the headline names the most urgent state", () => {
  assert.equal(headline([]).text, "All quiet");
  assert.equal(headline(sessions("working", "attention", "done")).text, "1 needs you");
  assert.equal(headline(sessions("attention", "attention")).text, "2 need you");
});

test("usage from before a reset, or missing, is not shown", () => {
  assert.equal(reading(limit(7), N, N).text, "7%");
  assert.equal(reading(limit(95, -1), N, N).text, "–");
  assert.equal(reading(undefined, 0, N).text, "–");
  drawStrip([], null, N);
});

test("countdowns stay short", () => {
  assert.deepEqual([1, 59 * MIN, HOUR, 83 * MIN, 14 * HOUR, 48 * HOUR].map(countdown), ["1m", "59m", "1h00", "1h23", "14h", "2d"]);
  const five = { length: 5 * HOUR, soon: HOUR / 2 };
  assert.equal(reset(limit(1, 20 * MIN), five, N).soon, true);
  assert.equal(reset(limit(1, 2 * HOUR), five, N).soon, false);
  assert.equal(reset(limit(1, -1), five, N), null);
});

test("usage survives a file that is being written or removed", (t) => {
  const file = path.join(tempDir(t), "claude.json");
  fs.writeFileSync(file, JSON.stringify({ cachedUsageUtilization: { fetchedAtMs: 5, utilization: { five_hour: limit(3), seven_day: limit(4) } } }));
  const usage = new Usage(file);
  assert.equal(usage.get(N).five.utilization, 3);
  fs.writeFileSync(file, "{bad");
  assert.equal(usage.get(N + 20_000).five.utilization, 3);
  fs.rmSync(file);
  assert.equal(usage.get(N + 40_000).week.utilization, 4);
});
