/**
 * Copies this checkout into the folder Lumiverse loads the extension from, so a local change can be tried in the app
 * without committing or pushing. Run through `bun run deploy` (builds first).
 *
 * Copies every tracked file plus untracked, non-ignored files (`git ls-files -co --exclude-standard`). It never deletes
 * anything in the target. The target defaults to the sibling Lumiverse checkout; set INLAY_LUMIVERSE_REPO to override.
 * After it runs, reload the extension in Lumiverse.
 *
 * Do not point a junction/symlink from Lumiverse at this checkout instead: Lumiverse's extension Update runs
 * `git checkout .` + `git clean -fd` in that folder, which would wipe uncommitted work here.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const root = resolve(import.meta.dir, "../..");
const target = resolve(process.env.INLAY_LUMIVERSE_REPO || join(root, "../Lumiverse/data/extensions/inlay_illustrator/repo"));

function identifierOf(dir: string): string | null {
  const manifest = join(dir, "spindle.json");
  if (!existsSync(manifest)) return null;
  try {
    return String(JSON.parse(readFileSync(manifest, "utf8")).identifier ?? "") || null;
  } catch {
    return null;
  }
}

const ownId = identifierOf(root);
const targetId = identifierOf(target);
if (!ownId) throw new Error(`No spindle.json identifier in ${root}`);
if (targetId !== ownId) {
  throw new Error(`Target ${target} is not an installed "${ownId}" extension (found ${targetId ?? "no spindle.json"}). Set INLAY_LUMIVERSE_REPO.`);
}
if (target === root) throw new Error("Target is this checkout itself.");

const list = Bun.spawnSync(["git", "ls-files", "-co", "--exclude-standard", "-z"], { cwd: root });
if (list.exitCode !== 0) throw new Error(`git ls-files failed: ${list.stderr.toString()}`);
const files = list.stdout.toString().split("\0").filter(Boolean);

let copied = 0;
for (const rel of files) {
  const from = join(root, rel);
  if (!existsSync(from)) continue; // tracked but deleted locally
  const to = join(target, rel);
  // Leave identical files alone (keeps the target's git status free of no-op rewrites).
  if (existsSync(to) && readFileSync(from).equals(readFileSync(to))) continue;
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(from, to);
  copied++;
}
console.log(`Deployed ${copied} changed file(s) to ${target}. Reload the extension in Lumiverse.`);
