// The Midnight look: near-black keys, colour only where it means something.
export const COLOR = { attention: "#FF4B42", done: "#3DD68C", stuck: "#F5B63C", working: "#5AA2F2", idle: "#6B707A" };
export const FONT = "Avenir Next";

export const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Glyphs are drawn in a 100 x 100 box.
const GLYPH = {
  attention: (c) => `<path d="M50 16 C34 16 29 29 29 42 L29 54 L21 67 L79 67 L71 54 L71 42 C71 29 66 16 50 16 Z" fill="${c}"/><circle cx="50" cy="76" r="7" fill="${c}"/>`,
  done: (c) => `<path d="M24 52 L43 70 L77 32" fill="none" stroke="${c}" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>`,
  stuck: (c) => `<circle cx="50" cy="50" r="31" fill="none" stroke="${c}" stroke-width="9"/><path d="M50 33 L50 51 L62 59" fill="none" stroke="${c}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>`,
  working: (c, frame) => [0, 1, 2].map((i) => `<circle cx="${26 + i * 24}" cy="50" r="9" fill="${c}" fill-opacity="${Math.floor(frame / 4) % 3 === i ? 1 : 0.35}"/>`).join(""),
  idle: (c) => `<path d="M62 20 A32 32 0 1 0 80 62 A26 26 0 0 1 62 20 Z" fill="${c}"/>`,
};
export const glyph = (state, x, y, size, frame = 0, color = COLOR[state]) => `<g transform="translate(${x},${y}) scale(${size / 100})">${GLYPH[state](color, frame)}</g>`;

// Rough text width, enough to stop long names running off a key.
export function textWidth(t, size) {
  let w = 0;
  for (const c of t) w += /[mwMW@%…]/.test(c) ? 0.92 : /[iljtfrI1 .,:'|!]/.test(c) ? 0.38 : /[A-Z0-9]/.test(c) ? 0.7 : 0.6;
  return w * size * 1.12;
}
export const text = (x, y, size, color, t, anchor = "start") => `<text x="${x}" y="${y}" font-family="${FONT}" font-size="${size}" font-weight="600" text-anchor="${anchor}" fill="${color}">${esc(t)}</text>`;

// Waiting for you: the whole key flashes red, once a second.
export const alarm = (frame) => `<rect width="144" height="144" fill="${frame % 4 < 2 ? "#E5231B" : "#4A0B09"}"/>`;

export const key = (body) => `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1B1D22"/><stop offset="1" stop-color="#0E0F12"/></linearGradient></defs><rect width="144" height="144" fill="url(#g)"/>${body}</svg>`;
