/**
 * Export Published
 * Copies only what a site publishes out of a private vault, into a separate folder
 * that can be pushed to GitHub as the site's content repo. The private notes never
 * leave the computer.
 *
 * What lands in the folder:
 *   - every note the publish filter passes (the same filter the build uses)
 *   - the vault's `_bloob-*.md` settings files
 *   - the attachments those files name (the same rule as features.referenced_attachments_only)
 *   - `.obsidian/app.json` with only the two keys the builder reads
 *   - `.bloob/` (builder settings, e.g. graph.yaml), when the vault has one
 *
 * The folder is kept in step: files that are no longer published are removed. A marker
 * file (.bloob-export) is written on the first run, and a folder that is not empty and
 * has no marker is refused, so the script never deletes from a folder it did not make.
 *
 * Usage:
 *   node scripts/export-published.js --site=odalys "--content=/path/to/vault" [--out=/path] [--dry-run] [--push]
 *
 * --out defaults to a folder next to the vault named `<site>-published`.
 * --push: when the folder is a git repo, commit what changed and push it (the content
 *   repo the cloud build clones). Skipped on a dry run and when nothing changed.
 * --deploy=<owner/repo>:<workflow file>: after an upload, start that GitHub Actions workflow
 *   (e.g. odalysbest/bloob-haus-webapp:deploy-odalys.yml) with the GitHub CLI, using the
 *   computer's own `gh` login, so no extra token is needed. The repo is always named in full:
 *   in a fork, `gh` could otherwise pick the upstream repo.
 */

import fs from "fs-extra";
import path from "path";
import { glob } from "glob";
import { execFileSync } from "child_process";
import { isMainModule } from "./utils/is-main.js";
import { loadSiteConfig } from "./utils/config-loader.js";
import { filterPublishableFiles } from "./utils/publish-filter.js";
import { selectReferencedAttachments } from "./utils/attachment-resolver.js";

export const MARKER = ".bloob-export";

/** Extensions the build copies as attachments (keep in step with copyAttachments). */
export const ATTACHMENT_EXTENSIONS = ["jpg", "jpeg", "png", "gif", "webp", "svg", "pdf", "html", "mp4", "webm"];

/** Files in the export folder the sync leaves alone. */
const KEEP = new Set([MARKER, ".gitignore", "README.md"]);
const KEEP_DIRS = [".git/", ".github/"];

const GITIGNORE = `.obsidian/workspace*.json\n.trash/\n.DS_Store\n`;

const toPosix = (p) => p.split(path.sep).join("/");

/**
 * Is `child` the same as or inside `parent`?
 * @param {string} parent
 * @param {string} child
 */
export function isInside(parent, child) {
  const rel = path.relative(path.resolve(parent), path.resolve(child));
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

/**
 * The publish options the build derives from the site config (see preprocess-content.js).
 * @param {Object} siteConfig
 */
export function publishOptionsFrom(siteConfig) {
  const c = siteConfig.content || {};
  return {
    ...(c.publish_mode && { publishMode: c.publish_mode }),
    ...(c.blocklist_tag && { blocklistTag: c.blocklist_tag }),
    ...(c.exclude_files && { excludeFiles: c.exclude_files }),
    ...(c.status_field && { statusField: c.status_field }),
    ...(c.publish_by_default !== undefined && { publishByDefault: c.publish_by_default }),
  };
}

/**
 * Works out which vault files belong in the export. Reads the vault; writes nothing.
 * @param {string} contentDir - the vault
 * @param {Object} siteConfig
 * @returns {Promise<{ notes: string[], settings: string[], attachments: string[], extras: string[], excludedCount: number }>}
 *   vault-relative posix paths
 */
export async function planExport(contentDir, siteConfig) {
  // The filter logs every private note's name; keep that out of the summary.
  const log = console.log;
  console.log = () => {};
  let result;
  try {
    result = await filterPublishableFiles(contentDir, publishOptionsFrom(siteConfig));
  } finally {
    console.log = log;
  }
  const notes = result.published.map((f) => toPosix(f.relativePath)).sort();

  const settings = (await glob("_bloob-*.md", { cwd: contentDir, nodir: true })).map(toPosix).sort();

  const corpusParts = [JSON.stringify(siteConfig)];
  for (const f of [...notes, ...settings]) corpusParts.push(await fs.readFile(path.join(contentDir, f), "utf-8"));
  const allAttachments = (
    await glob(`**/*.{${ATTACHMENT_EXTENSIONS.join(",")}}`, {
      cwd: contentDir,
      nodir: true,
      ignore: [".obsidian/**", "node_modules/**", ".git/**", ".trash/**"],
    })
  ).map(toPosix);
  const attachments = selectReferencedAttachments(allAttachments, corpusParts.join("\n"), {
    readText: (f) => fs.readFileSync(path.join(contentDir, f), "utf-8"),
  }).sort();

  const extras = (await glob(".bloob/**", { cwd: contentDir, nodir: true, dot: true })).map(toPosix).sort();

  return { notes, settings, attachments, extras, excludedCount: result.excluded.length };
}

/**
 * The builder reads only these keys of .obsidian/app.json; the rest is personal.
 * @param {string} contentDir
 */
export async function minimalObsidianConfig(contentDir) {
  const p = path.join(contentDir, ".obsidian", "app.json");
  if (!(await fs.pathExists(p))) return null;
  let cfg = {};
  try {
    cfg = await fs.readJson(p);
  } catch {
    return null;
  }
  const out = {};
  if (cfg.attachmentFolderPath !== undefined) out.attachmentFolderPath = cfg.attachmentFolderPath;
  if (cfg.useMarkdownLinks !== undefined) out.useMarkdownLinks = cfg.useMarkdownLinks;
  return JSON.stringify(out, null, 2) + "\n";
}

/**
 * Brings `outDir` in step with the plan: copies new and changed files, removes ones that
 * are no longer published. With dryRun, only reports.
 * @param {string} contentDir
 * @param {string} outDir
 * @param {string[]} files - vault-relative posix paths to copy as they are
 * @param {{ generated?: Record<string,string>, dryRun?: boolean }} [options]
 *   generated: export-relative path → text, written instead of copied
 * @returns {Promise<{ added: string[], changed: string[], removed: string[], unchanged: number }>}
 */
export async function syncExport(contentDir, outDir, files, { generated = {}, dryRun = false } = {}) {
  if (isInside(contentDir, outDir) || isInside(outDir, contentDir)) {
    throw new Error(`The export folder must be outside the vault (and not contain it): ${outDir}`);
  }
  if (await fs.pathExists(outDir)) {
    const entries = (await fs.readdir(outDir)).filter((e) => e !== ".git");
    if (entries.length > 0 && !(await fs.pathExists(path.join(outDir, MARKER)))) {
      throw new Error(
        `${outDir} is not empty and was not made by this script (no ${MARKER} file). ` +
          `Pick an empty or new folder.`,
      );
    }
  }

  const wanted = new Map(); // export path → { from?: abs, text?: string }
  for (const f of files) wanted.set(f, { from: path.join(contentDir, f) });
  for (const [p, text] of Object.entries(generated)) wanted.set(p, { text });

  const existing = (await fs.pathExists(outDir))
    ? (await glob("**/*", { cwd: outDir, nodir: true, dot: true })).map(toPosix)
    : [];

  const added = [];
  const changed = [];
  let unchanged = 0;
  for (const [rel, src] of wanted) {
    const dest = path.join(outDir, rel);
    const next = src.text !== undefined ? Buffer.from(src.text) : await fs.readFile(src.from);
    if (await fs.pathExists(dest)) {
      const cur = await fs.readFile(dest);
      if (cur.equals(next)) {
        unchanged++;
        continue;
      }
      changed.push(rel);
    } else {
      added.push(rel);
    }
    if (!dryRun) {
      await fs.ensureDir(path.dirname(dest));
      await fs.writeFile(dest, next);
    }
  }

  const removed = existing.filter(
    (rel) => !wanted.has(rel) && !KEEP.has(rel) && !KEEP_DIRS.some((d) => rel.startsWith(d)),
  );
  if (!dryRun) {
    for (const rel of removed) await fs.remove(path.join(outDir, rel));
    await removeEmptyDirs(outDir);
    await fs.writeFile(path.join(outDir, MARKER), "Made by bloob-haus-webapp scripts/export-published.js. Files here are replaced on every export.\n");
    if (!(await fs.pathExists(path.join(outDir, ".gitignore")))) await fs.writeFile(path.join(outDir, ".gitignore"), GITIGNORE);
  }
  return { added: added.sort(), changed: changed.sort(), removed: removed.sort(), unchanged };
}

async function removeEmptyDirs(dir, isRoot = true) {
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    if (e.isDirectory() && e.name !== ".git") await removeEmptyDirs(path.join(dir, e.name), false);
  }
  if (!isRoot && (await fs.readdir(dir)).length === 0) await fs.remove(dir);
}

/**
 * Commits everything in `outDir` and pushes it. Returns false when there was nothing to commit.
 * @param {string} outDir - a git working tree with a remote set up
 */
export function commitAndPush(outDir) {
  const git = (...args) => execFileSync("git", args, { cwd: outDir, encoding: "utf-8" });
  git("add", "-A");
  if (git("status", "--porcelain").trim() === "") return false;
  git("commit", "-q", "-m", `Export ${new Date().toISOString().slice(0, 10)}`);
  execFileSync("git", ["push", "-q"], { cwd: outDir, stdio: "inherit" });
  return true;
}

/**
 * Reads `--deploy=owner/repo:workflow.yml`.
 * @param {string|null} value
 * @returns {{ repo: string, workflow: string } | null}
 */
export function parseDeployTarget(value) {
  if (!value) return null;
  const m = /^([\w.-]+\/[\w.-]+):([\w.-]+\.ya?ml)$/.exec(value.trim());
  if (!m) throw new Error(`--deploy must look like owner/repo:workflow.yml, got "${value}"`);
  return { repo: m[1], workflow: m[2] };
}

/** Starts a workflow run with the GitHub CLI. */
export function startDeploy({ repo, workflow }) {
  execFileSync("gh", ["workflow", "run", workflow, "-R", repo, "--ref", "main"], { stdio: "inherit" });
}

function argValue(name) {
  const a = process.argv.find((x) => x.startsWith(`--${name}=`));
  return a ? a.slice(name.length + 3) : null;
}

async function main() {
  const site = argValue("site");
  const content = argValue("content");
  if (!site || !content) {
    console.error('Usage: node scripts/export-published.js --site=<name> "--content=<vault path>" [--out=<path>] [--dry-run]');
    process.exit(1);
  }
  const contentDir = path.resolve(content);
  const outDir = path.resolve(argValue("out") || path.join(path.dirname(contentDir), `${site}-published`));
  const dryRun = process.argv.includes("--dry-run");
  const push = process.argv.includes("--push");
  const deploy = parseDeployTarget(argValue("deploy"));

  const siteConfig = await loadSiteConfig(site, { contentDir });
  const plan = await planExport(contentDir, siteConfig);
  const appJson = await minimalObsidianConfig(contentDir);
  const generated = appJson ? { ".obsidian/app.json": appJson } : {};
  const files = [...plan.notes, ...plan.settings, ...plan.attachments, ...plan.extras];

  const res = await syncExport(contentDir, outDir, files, { generated, dryRun });

  console.log(`\nExport ${dryRun ? "(dry run, nothing written) " : ""}→ ${outDir}`);
  console.log(`  Notes published:   ${plan.notes.length}   (kept private: ${plan.excludedCount})`);
  console.log(`  Settings files:    ${plan.settings.length}`);
  console.log(`  Attachments used:  ${plan.attachments.length}`);
  if (plan.extras.length) console.log(`  .bloob files:      ${plan.extras.length}`);
  console.log(`  Added ${res.added.length}, changed ${res.changed.length}, removed ${res.removed.length}, unchanged ${res.unchanged}`);
  const show = (label, list) => {
    if (!list.length) return;
    console.log(`\n${label}:`);
    for (const f of list) console.log(`  ${f}`);
  };
  show("Added", res.added);
  show("Changed", res.changed);
  show("Removed", res.removed);

  if (push && !dryRun) {
    if (!(await fs.pathExists(path.join(outDir, ".git")))) {
      console.log(`\n--push: ${outDir} is not a git repo yet; nothing uploaded.`);
    } else if (commitAndPush(outDir)) {
      if (deploy) {
        startDeploy(deploy);
        console.log(`\nUploaded, and started ${deploy.workflow} on ${deploy.repo}.`);
        console.log(`The site is live in about 2 minutes: https://github.com/${deploy.repo}/actions`);
      } else {
        console.log(`\nUploaded. The site rebuilds once the fork's deploy runs.`);
      }
    } else {
      console.log(`\nNothing changed since the last upload.`);
    }
  }
}

if (isMainModule(import.meta.url)) {
  main().catch((err) => {
    console.error(`\n[export] ${err.message}`);
    process.exit(1);
  });
}
