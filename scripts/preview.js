// Writes docs/preview.svg from the plugin's own drawing code and made-up sessions. Convert it to PNG for the README.
import fs from "node:fs";
import path from "node:path";
import { answerKeys } from "../io.github.ravipiplani.session-deck.sdPlugin/bin/answer.js";
import { demoSessions, demoUsage } from "../io.github.ravipiplani.session-deck.sdPlugin/bin/demo.js";
import { buttons } from "../io.github.ravipiplani.session-deck.sdPlugin/bin/requests.js";
import { draw } from "../io.github.ravipiplani.session-deck.sdPlugin/bin/sessions.js";
import { drawStrip } from "../io.github.ravipiplani.session-deck.sdPlugin/bin/strip.js";

const now = new Date(2026, 0, 1, 10, 24).getTime();
const request = {
  tool: "Bash", input: { command: "python3 compare.py --old v1.pdf --new v2.pdf" },
  suggestions: [{ type: "addRules", behavior: "allow", rules: [{ toolName: "Bash", ruleContent: "python3 compare.py *" }] }],
};
const pages = [demoSessions(now).map((s) => draw(s, 0, now)), answerKeys(buttons(request), "Review contract", 8).map((k) => k.svg)];

let n = 0;
const place = (svg, x, y) => { n++; return svg.replace("<svg ", `<svg x="${x}" y="${y}" `).replace('id="g"', `id="g${n}"`).replace("url(#g)", `url(#g${n})`); };
const body = pages.map((keys, p) => keys.map((svg, i) => place(svg, 30 + p * 690 + (i % 4) * 160, 30 + (i >> 2) * 160)).join("")).join("");
const strip = place(drawStrip(demoSessions(now), demoUsage(now), now), 574, 360);
fs.writeFileSync(path.join(path.dirname(import.meta.dirname), "docs/preview.svg"), `<svg xmlns="http://www.w3.org/2000/svg" width="1374" height="440"><rect width="1374" height="440" fill="#24262B"/>${body}${strip}</svg>\n`);
