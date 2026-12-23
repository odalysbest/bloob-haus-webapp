import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs-extra";
import os from "os";
import path from "path";
import { execFileSync } from "child_process";
import { planExport, syncExport, minimalObsidianConfig, isInside, commitAndPush, parseDeployTarget, MARKER } from "../scripts/export-published.js";

let tmp, vault, out;
const write = (p, s) => fs.outputFile(path.join(vault, p), s);
const allowlist = { content: { publish_mode: "allowlist" } };

beforeEach(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), "export-published-"));
  vault = path.join(tmp, "vault");
  out = path.join(tmp, "out");
  await write("index.md", "---\npublish: true\n---\n[[Public]]\n");
  await write("notes/Public.md", "---\npublish: true\n---\n![[shared.png]]\n![](Pasted%20image%201.png)\n");
  await write("Private.md", "---\npublish: false\n---\nsecret ![[secret.png]]\n");
  await write("NoFrontmatter.md", "just a thought\n");
  await write("Tagged.md", "---\npublish: true\ntags: [private]\n---\nhidden\n");
  await write("_bloob-settings.md", "---\nname: X\nlogo: \"[[logo.png]]\"\n---\n");
  await write("media/shared.png", "s");
  await write("media/Pasted image 1.png", "p");
  await write("media/secret.png", "x");
  await write("media/logo.png", "l");
  await write(".obsidian/app.json", JSON.stringify({ attachmentFolderPath: "media", theme: "dark", recent: ["Private.md"] }));
  await write(".obsidian/workspace.json", "{}");
});

afterEach(() => fs.remove(tmp));

describe("planExport", () => {
  it("takes only published notes and the attachments they or the settings name", async () => {
    const plan = await planExport(vault, allowlist);
    expect(plan.notes).toEqual(["index.md", "notes/Public.md"]);
    expect(plan.settings).toEqual(["_bloob-settings.md"]);
    expect(plan.attachments).toEqual(["media/Pasted image 1.png", "media/logo.png", "media/shared.png"]);
    expect(plan.excludedCount).toBe(3);
  });
});

describe("minimalObsidianConfig", () => {
  it("keeps only the keys the builder reads", async () => {
    expect(JSON.parse(await minimalObsidianConfig(vault))).toEqual({ attachmentFolderPath: "media" });
  });
});

describe("syncExport", () => {
  it("copies the plan, then removes what is no longer published, keeping .git", async () => {
    await syncExport(vault, out, ["index.md", "notes/Public.md", "media/shared.png"]);
    expect(await fs.pathExists(path.join(out, MARKER))).toBe(true);
    expect(await fs.pathExists(path.join(out, ".gitignore"))).toBe(true);
    await fs.outputFile(path.join(out, ".git/HEAD"), "ref");

    const res = await syncExport(vault, out, ["index.md"]);
    expect(res.removed).toEqual(["media/shared.png", "notes/Public.md"]);
    expect(res.unchanged).toBe(1);
    expect(await fs.pathExists(path.join(out, "notes"))).toBe(false);
    expect(await fs.pathExists(path.join(out, ".git/HEAD"))).toBe(true);
  });

  it("reports changes without writing on a dry run", async () => {
    const res = await syncExport(vault, out, ["index.md"], { dryRun: true });
    expect(res.added).toEqual(["index.md"]);
    expect(await fs.pathExists(out)).toBe(false);
  });

  it("refuses a non-empty folder it did not make", async () => {
    await fs.outputFile(path.join(out, "mine.txt"), "keep me");
    await expect(syncExport(vault, out, ["index.md"])).rejects.toThrow(/not made by this script/);
    expect(await fs.pathExists(path.join(out, "mine.txt"))).toBe(true);
  });

  it("refuses a folder inside the vault", async () => {
    await expect(syncExport(vault, path.join(vault, "export"), ["index.md"])).rejects.toThrow(/outside the vault/);
    expect(isInside(vault, path.join(vault, "a"))).toBe(true);
    expect(isInside(vault, out)).toBe(false);
  });
});

describe("commitAndPush", () => {
  it("commits and pushes changes, and reports when there are none", async () => {
    const remote = path.join(tmp, "remote.git");
    const git = (cwd, ...a) => execFileSync("git", a, { cwd, encoding: "utf-8" });
    git(tmp, "init", "-q", "--bare", "-b", "main", remote);
    await syncExport(vault, out, ["index.md"]);
    git(out, "init", "-q", "-b", "main");
    git(out, "config", "user.email", "t@example.com");
    git(out, "config", "user.name", "t");
    git(out, "remote", "add", "origin", remote);
    git(out, "commit", "-q", "--allow-empty", "-m", "start");
    git(out, "push", "-q", "-u", "origin", "main");

    expect(commitAndPush(out)).toBe(true);
    expect(git(remote, "ls-tree", "-r", "--name-only", "main")).toContain("index.md");
    expect(commitAndPush(out)).toBe(false);
  });
});

describe("parseDeployTarget", () => {
  it("reads owner/repo:workflow and rejects anything else", () => {
    expect(parseDeployTarget("odalysbest/bloob-haus-webapp:deploy-odalys.yml")).toEqual({
      repo: "odalysbest/bloob-haus-webapp",
      workflow: "deploy-odalys.yml",
    });
    expect(parseDeployTarget(null)).toBe(null);
    expect(() => parseDeployTarget("deploy-odalys.yml")).toThrow(/owner\/repo:workflow/);
    expect(() => parseDeployTarget("odalysbest/x:run me")).toThrow();
  });
});
