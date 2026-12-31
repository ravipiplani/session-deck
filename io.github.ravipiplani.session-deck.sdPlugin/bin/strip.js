// The Neo's small screen: sessions on the first line; time and Claude usage on the second.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { COLOR, text, textWidth } from "./theme.js";

const STALE = 60 * 60 * 1000; // usage older than this is dimmed

// Claude Code keeps its last usage reading in ~/.claude.json. Only that part is used.
export class Usage {
  constructor(file = path.join(os.homedir(), ".claude.json")) { this.file = file; this.next = 0; this.mtime = 0; this.value = null; }
  get(now = Date.now()) {
    if (now >= this.next) {
      this.next = now + 15000;
      try {
        const { mtimeMs } = fs.statSync(this.file);
        if (mtimeMs !== this.mtime) {
          const c = JSON.parse(fs.readFileSync(this.file, "utf8")).cachedUsageUtilization;
          this.value = c?.utilization ? { at: c.fetchedAtMs || 0, five: c.utilization.five_hour, week: c.utilization.seven_day } : null;
          this.mtime = mtimeMs;
        }
      } catch { /* missing, or being written: keep the last reading */ }
    }
    return this.value;
  }
}

// A reading from before the limit reset says nothing about the current window.
export function reading(w, at, now) {
  if (typeof w?.utilization !== "number") return { text: "–", color: "#7C8088" };
  if (w.resets_at && Date.parse(w.resets_at) <= now) return { text: "–", color: "#7C8088" };
  const p = Math.round(w.utilization);
  return { percent: p, text: `${p}%`, color: now - at > STALE ? "#7C8088" : p >= 90 ? "#FF6B5E" : p >= 75 ? "#F5B63C" : "#FFFFFF" };
}

const SAY = { attention: (n) => `${n} need${n === 1 ? "s" : ""} you`, done: (n) => `${n} done`, stuck: (n) => `${n} slow`, working: (n) => `${n} working` };

// The most urgent state in words; up to two others as a coloured dot and a count.
export function headline(sessions) {
  const parts = Object.keys(SAY).map((state) => ({ state, n: sessions.filter((s) => s.state === state).length })).filter((p) => p.n);
  if (!parts.length) return { color: COLOR.idle, text: "All quiet", rest: [] };
  return { color: COLOR[parts[0].state], text: SAY[parts[0].state](parts[0].n), rest: parts.slice(1, 3).map((p) => ({ color: COLOR[p.state], n: p.n })) };
}

const HOUR = 60 * 60 * 1000;
const FIVE = { label: "5h", bar: 21, length: 5 * HOUR, soon: HOUR / 2 };
const WEEK = { label: "wk", bar: 26, length: 7 * 24 * HOUR, soon: 12 * HOUR };

// Time to the reset in at most four characters or so: 23m, 1h23, 14h, 2d.
export function countdown(ms) {
  const m = Math.max(1, Math.ceil(ms / 60000));
  if (m < 60) return `${m}m`;
  if (m < 600) return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}`;
  return m < 2880 ? `${Math.floor(m / 60)}h` : `${Math.floor(m / 1440)}d`;
}

// How far through its window a limit is, and how long until it resets.
export function reset(w, limit, now) {
  const left = Date.parse(w?.resets_at) - now;
  if (!(left > 0)) return null;
  return { passed: Math.min(1, Math.max(0, 1 - left / limit.length)), text: countdown(left), soon: left <= limit.soon };
}

function meter(x, limit, w, at, now) {
  const r = reading(w, at, now), t = reset(w, limit, now), bar = x + limit.bar, width = 75 - limit.bar;
  let out = text(x, 45, 13, "#9AA0AB", limit.label) + `<rect x="${bar}" y="37" width="${width}" height="6" rx="3" fill="#2B2E35"/>`;
  if (r.percent !== undefined) out += `<rect x="${bar}" y="37" width="${Math.max(6, (width * Math.min(100, r.percent)) / 100).toFixed(1)}" height="6" rx="3" fill="${r.color === "#FFFFFF" ? COLOR.working : r.color}"/>`;
  if (t) out += `<rect x="${(bar + t.passed * (width - 2)).toFixed(1)}" y="33" width="2" height="14" fill="#FFFFFF"/>` + text(x + 109, 45, 12, t.soon ? "#FFFFFF" : "#9AA0AB", t.text, "end");
  return out;
}

export function drawStrip(sessions, usage, now = Date.now()) {
  const h = headline(sessions);
  const time = new Date(now).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(/\s*[AP]M$/, "");
  let x = 22 + textWidth(h.text, 16) + 12;
  const limit = 229 - textWidth(time, 15) - 4;
  const rest = h.rest.map((p) => { const at = x; const end = at + 8 + textWidth(String(p.n), 14); x = end + 12; if (end > limit) return ""; return `<circle cx="${at.toFixed(1)}" cy="15" r="4" fill="${p.color}"/>${text((at + 8).toFixed(1), 20, 14, "#C9CCD2", p.n)}`; }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="232" height="50"><rect width="232" height="50" fill="#0E0F12"/>` +
    `<circle cx="9" cy="15" r="5" fill="${h.color}"/>${text(21, 21, 16, "#FFFFFF", h.text)}${rest}${text(229, 21, 15, "#9AA0AB", time, "end")}` +
    `${meter(3, FIVE, usage?.five, usage?.at, now)}${meter(120, WEEK, usage?.week, usage?.at, now)}</svg>`;
}
