// Photo mode: made-up sessions, on while ~/.claude-deck-demo exists and is under two hours old.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const LIMIT = 2 * 60 * 60 * 1000;
const SAMPLE = [ // in key order: name, state, minutes
  ["Market research", "working", 12], ["Fix login bug", "done"], ["Review contract", "attention", 2], ["Pitch deck", "working", 8],
  ["Q1 budget", "working", 21], ["Plan Japan trip", "done"], ["Data migration", "stuck", 34], ["Podcast script", "idle"],
];

export function demoOn(now = Date.now(), file = path.join(os.homedir(), ".claude-deck-demo")) {
  try { return now - fs.statSync(file).mtimeMs < LIMIT; } catch { return false; }
}
export const demoSessions = (now = Date.now()) => SAMPLE.map(([name, state, min], i) => ({ key: `demo${i}`, demo: true, name, state, started: i, changed: i, since: min ? now - min * 60000 : undefined }));
export const demoUsage = (now = Date.now()) => ({ at: now, five: { utilization: 42, resets_at: new Date(now + 83 * 60000).toISOString() }, week: { utilization: 61, resets_at: new Date(now + 50 * 3600000).toISOString() } });
