// Session state, layout and drawing. No Stream Deck code here, so it can be tested alone.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { cardSince, lastActivity } from "./activity.js";
import { stillListed } from "./desktop.js";
import { COLOR, alarm, glyph, key, text, textWidth } from "./theme.js";

const DONE_FOR = 2 * 60 * 60 * 1000; // a finished session stays green this long unless opened
const LONG_TURN = 30 * 60 * 1000; // working this long turns the key amber
const QUIET = 10 * 60 * 1000;     // so does working with nothing new for this long
const CARD_WAIT = 2000;           // ignore access requests that are answered this fast
const RANK = { attention: 0, done: 1, stuck: 2, working: 3, idle: 4 };

function alive(pid) {
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; }
}

// Only a definite "not there" counts: a folder we aren't allowed to read still exists.
function exists(dir) {
  try { fs.statSync(dir); return true; } catch (e) { return e.code !== "ENOENT"; }
}

export class Tracker {
  constructor({ dir = path.join(os.homedir(), ".claude/sessions"), isAlive = alive, activity = lastActivity, card = cardSince, folderExists = exists, listed = stillListed } = {}) {
    this.listed = listed;
    this.card = card;
    this.folderExists = folderExists;
    this.dir = dir; this.isAlive = isAlive; this.activity = activity;
    this.seen = new Map();  // session key -> time its finished turn was opened
    this.prev = new Map();  // session key -> last known session
  }

  read() {
    let files = [];
    try { files = fs.readdirSync(this.dir).filter((f) => /^\d+\.json$/.test(f)); } catch { return []; }
    const out = [];
    for (const f of files) {
      try {
        const d = JSON.parse(fs.readFileSync(path.join(this.dir, f), "utf8"));
        if (d.sessionId && d.pid && this.isAlive(d.pid)) out.push(d);
      } catch { /* being written right now: the next poll reads it */ }
    }
    return out;
  }

  poll(now = Date.now()) {
    const cur = new Map();
    for (const d of this.read()) {
      const key = d.hostSessionId || d.sessionId;
      const s = {
        key, id: d.sessionId, cwd: d.cwd, pid: d.pid, host: d.hostSessionId, entry: d.entrypoint, started: d.startedAt || 0,
        name: d.name || path.basename(d.cwd || "") || "Session",
        changed: d.statusUpdatedAt || d.updatedAt || d.startedAt || 0, why: d.waitingFor,
      };
      if (d.status === "waiting") s.state = "attention";
      else if (d.status !== "idle") s.state = d.status ? "working" : "idle";
      else {
        const ranATurn = Boolean(d.promptedAt) || s.changed - s.started > 5000;
        const unseen = (this.seen.get(key) || 0) < s.changed;
        s.state = ranATurn && unseen && now - s.changed < DONE_FOR ? "done" : "idle";
      }
      if (s.state === "attention") s.since = s.changed;
      if (s.state === "working" && s.host) {
        const at = this.card(d.sessionId);
        // Access already given is confirmed at once; only a card that stays up needs you.
        if (at && at >= (d.promptedAt || 0) && now - at > CARD_WAIT) { s.state = "attention"; s.since = at; }
      }
      if (s.state === "attention" || s.state === "working") {
        // A turn keeps its start time while it pauses for permission and carries on.
        s.turn = this.prev.get(key)?.turn || d.promptedAt || s.changed;
      }
      if (s.state === "working") {
        s.since = s.turn;
        const active = Math.max(this.activity(d.sessionId), s.changed);
        if (now - s.turn >= LONG_TURN || now - active >= QUIET) s.state = "stuck";
      }
      // Conductor can leave Claude running after a workspace is archived and its folder deleted.
      // Other apps' sessions stay visible while they are still busy or asking for something.
      const over = s.state === "idle" || s.state === "done" || s.entry === "sdk-ts";
      if (over && d.cwd && !this.folderExists(d.cwd)) continue;
      const other = cur.get(key);
      if (!other || other.changed < s.changed) cur.set(key, s);
    }
    // The desktop app may close a finished session's process. Keep showing its result until opened.
    for (const [key, s] of this.prev) {
      if (!cur.has(key) && s.host && s.state === "done" && (this.seen.get(key) || 0) < s.changed && now - s.changed < DONE_FOR && (!s.cwd || this.folderExists(s.cwd)) && this.listed(s.host)) cur.set(key, s);
    }
    this.prev = cur;
    return [...cur.values()];
  }

  markSeen(s, now = Date.now()) { this.seen.set(s.key, now); }
}

// Most important sessions win a key; keys then stay in start order so they don't jump around.
export function layout(sessions, slots) {
  return [...sessions]
    .sort((a, b) => RANK[a.state] - RANK[b.state] || b.changed - a.changed)
    .slice(0, slots)
    .sort((a, b) => a.started - b.started || (a.key < b.key ? -1 : 1));
}

export function wrap(name, width = 11, lines = 3) {
  const words = name.replace(/[-_/]+/g, " ").trim().split(/\s+/);
  const out = [""];
  for (let w of words) {
    if (w.length > width) w = w.slice(0, width - 1) + "…";
    const l = out[out.length - 1];
    if (!l) out[out.length - 1] = w;
    else if (l.length + 1 + w.length <= width) out[out.length - 1] = `${l} ${w}`;
    else out.push(w);
  }
  if (out.length > lines) { out.length = lines; out[lines - 1] = out[lines - 1].slice(0, width - 1) + "…"; }
  return out;
}

export function elapsed(ms) {
  const m = Math.floor(Math.max(0, ms) / 60000);
  if (m < 1) return "<1m";
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`;
}

export function draw(s, frame = 0, now = Date.now()) {
  if (!s) return `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144"><rect width="144" height="144" fill="#000000"/></svg>`;
  const waiting = s.state === "attention";
  const color = waiting ? "#FFFFFF" : COLOR[s.state];
  const lines = wrap(s.name);
  const size = Math.min(21, ...lines.map((l) => (21 * 118) / textWidth(l, 21)));
  const top = 94 - (lines.length - 1) * 11.5;
  const name = lines.map((l, i) => text(14, top + i * 23, size.toFixed(1), s.state === "idle" ? "#8B9099" : "#FFFFFF", l)).join("");
  const time = s.since ? text(131, 37, 20, color, elapsed(now - s.since), "end") : "";
  const bar = `<rect x="14" y="128" width="116" height="5" rx="2.5" fill="${color}" fill-opacity="${s.state === "idle" ? 0.3 : 1}"/>`;
  return key(`${waiting ? alarm(frame) : bar}${glyph(s.state, 10, 10, 38, frame, color)}${time}${name}`);
}

// One key for everything: the most urgent state, how many sessions are in it, and which to open.
export function summarize(sessions) {
  for (const state of ["attention", "done", "stuck", "working"]) {
    const hit = sessions.filter((s) => s.state === state).sort((a, b) => a.changed - b.changed);
    if (hit.length) return { state, count: hit.length, target: state === "working" ? undefined : hit[0] };
  }
  return { state: "idle", count: 0, target: undefined };
}

export function drawAlert({ state, count }, frame = 0) {
  if (!count) return key(glyph("idle", 37, 37, 70));
  return key(`${state === "attention" ? alarm(frame) : ""}${glyph(state, 36, 14, 72, frame, state === "attention" ? "#FFFFFF" : COLOR[state])}${text(72, 122, 34, "#FFFFFF", count, "middle")}`);
}
