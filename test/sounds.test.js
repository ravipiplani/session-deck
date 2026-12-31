import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { Sounds } from "../io.github.ravipiplani.session-deck.sdPlugin/bin/sounds.js";
import { MIN, tempDir } from "./helpers.js";

const T = 1e9;
const s = (key, state, more = {}) => ({ key, state, changed: 0, ...more });
function make(t) {
  const heard = [];
  const muteFile = path.join(tempDir(t), "muted");
  return { heard, muteFile, sounds: new Sounds({ play: (x) => heard.push(x), muteFile }) };
}

test("starts silent, then reminds once", (t) => {
  const { sounds, heard } = make(t);
  const now = [s("a", "done"), s("b", "attention", { since: T })];
  sounds.update(now, T);
  assert.deepEqual(heard, []);
  for (const m of [1, 2, 9]) sounds.update(now, T + m * MIN);
  assert.deepEqual(heard, ["needsYou"]);
});

test("only turns longer than a minute chime when they finish", (t) => {
  const { sounds, heard } = make(t);
  sounds.update([s("a", "working", { turn: T }), s("b", "working", { turn: T })], T);
  sounds.update([s("a", "done", { changed: T + 30_000 }), s("b", "working", { turn: T })], T + 30_000);
  assert.deepEqual(heard, []);
  sounds.update([s("b", "done", { changed: T + 2 * MIN })], T + 2 * MIN);
  assert.deepEqual(heard, ["done"]);
});

test("changes close together make one sound, and needing you wins", (t) => {
  const { sounds, heard } = make(t);
  sounds.update([s("a", "working", { turn: T }), s("b", "working", { turn: T })], T);
  sounds.update([s("a", "done", { changed: T + 2 * MIN }), s("b", "attention", { since: T + 2 * MIN })], T + 2 * MIN);
  assert.deepEqual(heard, ["needsYou"]);
});

test("mute is remembered", (t) => {
  const { sounds, heard, muteFile } = make(t);
  sounds.update([], T);
  sounds.toggle();
  sounds.update([s("a", "attention", { since: T })], T + 1);
  assert.deepEqual(heard, []);
  assert.equal(new Sounds({ muteFile }).muted, true);
  sounds.toggle();
  assert.deepEqual(heard, ["done"]);
  assert.equal(new Sounds({ muteFile }).muted, false);
});
