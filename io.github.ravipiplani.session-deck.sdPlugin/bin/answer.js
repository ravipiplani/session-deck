// Turns the session keys into answer buttons: choices first, then what is being asked, Back on the last key.
import { key, text, textWidth } from "./theme.js";

const STYLE = { allow: "#1F9D57", always: "#2F6FD0", deny: "#C93434", option: "#2A2E37" };
const clean = (t) => String(t).replace(/\s+/g, " ").replace(/\p{C}/gu, "\uFFFD").trim(); // hidden characters stay visible as such

// Wraps to real width and splits long paths instead of hiding them.
export function flow(t, size, width, max) {
  const out = [""];
  for (const word of clean(t).split(" ")) {
    let w = word;
    const cur = out[out.length - 1];
    if (cur && textWidth(`${cur} ${w}`, size) <= width) { out[out.length - 1] = `${cur} ${w}`; continue; }
    if (cur) out.push("");
    while (textWidth(w, size) > width) {
      let n = w.length;
      while (n > 1 && textWidth(w.slice(0, n), size) > width) n--;
      out[out.length - 1] = w.slice(0, n); out.push(""); w = w.slice(n);
    }
    out[out.length - 1] = w;
  }
  if (out.length > max) { out.length = max; out[max - 1] = `${out[max - 1].slice(0, -2)}…`; }
  return out;
}
const lines = (ls, x, y, size, gap, color, anchor) => ls.map((l, i) => text(x, y + i * gap, size, color, l, anchor)).join("");

export function drawChoice({ style, label, note }) {
  const size = [28, 24, 20, 17].find((z) => flow(label, z, 118, 9).length <= (z > 20 ? 2 : 4) && clean(label).split(" ").every((w) => textWidth(w, z) <= 118)) || 17;
  const ls = flow(label, size, 118, 5);
  const gap = size * 1.15;
  const mid = note ? 56 : 72;
  const extra = note ? lines(flow(note, 15, 118, 3), 72, 88, 15, 18, "#DCE7FA", "middle") : "";
  return key(`<rect x="6" y="6" width="132" height="132" rx="18" fill="${STYLE[style]}"/>${lines(ls, 72, mid + size * 0.35 - ((ls.length - 1) * gap) / 2, size, gap, "#FFFFFF", "middle")}${extra}`);
}
const drawHead = (title, name) => key(`${lines(flow(name, 16, 122, 2), 11, 30, 16, 19, "#8B9099")}${lines(flow(title, 23, 122, 3), 11, 82, 23, 26, "#FFFFFF")}`);
const drawText = (ls) => key(lines(ls, 9, 28, 17, 22, "#FFFFFF"));
const drawBack = () => key(`<path d="M86 42 L56 72 L86 102" fill="none" stroke="#8B9099" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>`);

export function answerKeys(view, name, slots) {
  const n = view.choices.length;
  if (slots < n + 2) return null; // no room to show both the choices and what they are about
  const out = view.choices.map((c) => ({ svg: drawChoice(c), choice: c }));
  const text0 = Math.max(n, slots > 7 ? 4 : n); // on a full page, choices get the top row to themselves
  while (out.length < text0) out.push({ svg: key("") });
  const room = slots - 1 - out.length;
  if (room > 1) out.push({ svg: drawHead(view.title, name) });
  const left = slots - 1 - out.length;
  const ls = flow(view.body, 17, 126, left * 5);
  for (let i = 0; i < left; i++) out.push({ svg: drawText(ls.slice(i * 5, i * 5 + 5)) });
  out.push({ svg: drawBack(), back: true });
  return out;
}
