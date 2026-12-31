// Packs the plugin into dist/, stamped with the version from package.json. The source manifest stays at 0.0.0.0.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const root = path.dirname(import.meta.dirname);
const id = "io.github.ravipiplani.session-deck";
const { version } = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const stage = fs.mkdtempSync(path.join(os.tmpdir(), "session-deck-"));
const dir = path.join(stage, `${id}.sdPlugin`);
try {
  fs.cpSync(path.join(root, `${id}.sdPlugin`), dir, { recursive: true });
  execFileSync(path.join(root, "node_modules/.bin/streamdeck"), ["pack", dir, "--output", path.join(root, "dist"), "--version", `${version}.0`, "--force"], { stdio: "inherit" });
} finally {
  fs.rmSync(stage, { recursive: true, force: true });
}
