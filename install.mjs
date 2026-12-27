/**
 * Install dsh-effort-slider into a DSH profile.
 *
 * Idempotent and additive: only creates the plugin link and adds the bundle
 * entry. Never removes anything it did not add. Backs up package.json once.
 *
 * Usage: node install.mjs [profileDir]
 *   default profileDir: %DSH_HOME%\profiles\desktop
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync, lstatSync, symlinkSync, copyFileSync, renameSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { homedir } from "node:os";

const PLUGIN_NAME = "dsh-effort-slider";

const here = dirname(fileURLToPath(import.meta.url));
const source = resolve(here, "plugin");
const home = process.env.DSH_HOME || join(homedir(), ".dsh");
const profile = resolve(process.argv[2] || join(home, "profiles", "desktop"));

console.log("plugin source : " + source);
console.log("profile       : " + profile);
console.log("");

if (!existsSync(join(profile, "package.json"))) {
  console.error("refusing: " + profile + " does not look like a DSH profile (no package.json)");
  process.exit(1);
}

// ── 1. node_modules link ───────────────────────────────────────────────────
const target = join(profile, "node_modules", PLUGIN_NAME);
mkdirSync(dirname(target), { recursive: true });

let linked = "created";
let stat;
try {
  stat = lstatSync(target);
} catch {
  stat = undefined;
}

if (stat !== undefined) {
  if (stat.isSymbolicLink()) {
    rmSync(target, { force: true });
    linked = "relinked";
  } else {
    const backup = target + ".bak-" + Date.now();
    console.log("note: " + target + " exists as a real directory; moving it to " + backup);
    rmSync(backup, { recursive: true, force: true });
    renameSync(target, backup);
    linked = "replaced-real-dir";
  }
}
// 'junction' needs no elevation on Windows and resolves like a real package.
try {
  symlinkSync(source, target, "junction");
} catch (error) {
  console.error("failed to link " + target + " -> " + source + ": " + error.message);
  process.exit(1);
}
console.log("[1/2] node_modules link " + linked + ": " + target + " -> " + source);

// ── 2. profile package.json ────────────────────────────────────────────────
const manifestPath = join(profile, "package.json");
const backupPath = manifestPath + ".bak-effort-slider";
if (!existsSync(backupPath)) copyFileSync(manifestPath, backupPath);
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));

manifest.dependencies = manifest.dependencies ?? {};
const spec = "link:" + source;
const hadDep = Object.hasOwn(manifest.dependencies, PLUGIN_NAME);
manifest.dependencies[PLUGIN_NAME] = spec;

manifest.dsh = manifest.dsh ?? {};
manifest.dsh.profile = manifest.dsh.profile ?? {};
const bundles = manifest.dsh.profile.bundles ?? [];
const hadBundle = bundles.includes(PLUGIN_NAME);
if (!hadBundle) bundles.push(PLUGIN_NAME);
manifest.dsh.profile.bundles = bundles;

writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n", "utf8");
console.log("[2/2] profile manifest updated (backup: " + backupPath + ")");
console.log("      dependencies." + PLUGIN_NAME + ": " + (hadDep ? "updated" : "added") + " -> " + spec);
console.log("      dsh.profile.bundles: " + (hadBundle ? "already listed" : "appended"));
console.log("");
console.log("bundles now: " + bundles.join(", "));
console.log("");
console.log("Restart DSH (desktop app or dsh web) for the bundle list to reload,");
console.log("then refresh the page - the client half loads on next page load.");
