import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { cardSince, lastActivity } from "../io.github.ravipiplani.session-deck.sdPlugin/bin/activity.js";
import { Tracker } from "../io.github.ravipiplani.session-deck.sdPlugin/bin/sessions.js";
import { tempDir, writeSession } from "./helpers.js";

const CARD = "mcp__computer-use__request_access";
const line = (o) => `${JSON.stringify(o)}\n`;
const use = (id, name, at) => line({ type: "assistant", timestamp: new Date(at).toISOString(), message: { content: [{ type: "tool_use", id, name, input: {} }] } });

test("activity includes subagents and ignores unsafe ids", (t) => {
  const root = tempDir(t);
  fs.mkdirSync(path.join(root, "p/act/subagents"), { recursive: true });
  fs.writeFileSync(path.join(root, "p/act.jsonl"), "");
  fs.utimesSync(path.join(root, "p/act.jsonl"), 1e6, 1e6);
  assert.equal(lastActivity("act", root), 1e9);
  fs.writeFileSync(path.join(root, "p/act/subagents/a.jsonl"), "");
  assert.ok(lastActivity("act", root) > 1e9);
  assert.equal(lastActivity("../act", root), 0);
});

test("an unanswered access card counts as waiting for you", (t) => {
  const root = tempDir(t);
  const at = Date.now() - 10_000;
  const file = path.join(root, "p/card.jsonl");
  fs.mkdirSync(path.join(root, "p"));
  fs.mkdirSync(path.join(root, "s"));
  fs.writeFileSync(file, `${"x".repeat(700_000)}\n${use("a", "Bash", at)}`);
  assert.equal(cardSince("card", root), 0);
  // Bookkeeping lines repeat the id with no answer in them.
  fs.appendFileSync(file, use("b", CARD, at) + line({ type: "records", records: [{ tool_name: CARD, tool_use_id: "b" }] }));
  assert.equal(cardSince("card", root), at);

  const tr = new Tracker({ dir: path.join(root, "s"), isAlive: () => true, folderExists: () => true, listed: () => true, activity: () => Date.now(), card: (id) => cardSince(id, root) });
  writeSession(path.join(root, "s"), 1, { sessionId: "card", hostSessionId: "local_x", status: "busy", promptedAt: at - 5000, statusUpdatedAt: at });
  assert.equal(tr.poll()[0].state, "attention");
  assert.equal(tr.poll(at + 500)[0].state, "working", "access given at once doesn't flash");

  fs.appendFileSync(file, line({ type: "user", message: { content: [{ type: "tool_result", tool_use_id: "b", content: "ok" }] } }));
  assert.equal(tr.poll()[0].state, "working");
});
