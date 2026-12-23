<!--
  My onboarding journey log — tracked in git so it reaches the maintainer.
  My AI assistant appends dated entries here automatically as I hit friction
  (see CLAUDE.local.md). I can also write in it myself anytime.
-->

# odalys — Bloob Haus onboarding field notes

This is my running log of building my own Bloob Haus site: what I had to change, what confused me, what
didn't work, and what I wished "just worked." It's raw and append-only — **not** a polished doc. The
maintainer reads it to make onboarding smoother for the next person.

Newest entries at the top.

---

## 2026-12-23

**A faint box around marbles while scrolling on a phone.** Not reproducible on a computer. Two likely causes, both fixed for touch screens only (`@media (hover: none)` in the theme): Android's default tap highlight (Chrome paints a 40% blue box over a link as soon as a finger lands on it, even to scroll; nothing in the theme turned it off), and the marble's `filter: drop-shadow`, which phones draw as a square layer whose edge can show while scrolling. Leon's shared marble styles already drop that filter on small screens, which hints he met it too. The shadow is now a round box-shadow on touch screens; it looks the same. Shared shapes might want `-webkit-tap-highlight-color: transparent` on their links by default.

**Short marble names, full page titles.** Odalys wanted shorter names on marbles while each page keeps its long title. It already exists, but took digging to find: a label in the collection list (`[[Long Note|Short]]`) only wins over the page's title when the block also says `titles: link`. Without that line the label is silently ignored, which is confusing because Obsidian shows the label everywhere. Tested on a copy: the marble reads "Ontologies & Methods", the page keeps "Ontologies, Epistemologies, and Methods - Quantitative, Qualitative, and Geospatial".

## 2026-12-22

**Automatic rebuild without a second token.** The docs' route to "push notes → site rebuilds" is a workflow in the content repo plus a `WEBAPP_TRIGGER_TOKEN`. Because the export runs on Odalys's own computer, it can start the deploy itself instead: `export:odalys` now ends with `gh workflow run deploy-odalys.yml -R odalysbest/bloob-haus-webapp` using the computer's existing `gh` login (`--deploy=` in export-published.js). One less token to make and rotate. The repo is named in full because in a fork `gh` may default to the upstream repo.

**Lily pads looked square on phones.** That was my earlier choice: on narrow screens pads used a squarer curve so rows stayed wide. Now each pad starts as an oval and squares off only as far as needed to stay under 1.5x as tall as wide. The one-to-two-marble pads are round; Geography (8 marbles, two per row at phone width) still becomes a long, softly squared leaf, because a narrow screen can't fit it any other way.

**First successful deploy.** With `CONTENT_REPO_TOKEN` added and the fork pushed (100 commits), "Deploy Odalys" passed in about 1m20s (tests, build, Cloudflare) and odalys.bloob.haus serves the new site. One scare: checking with `curl` returned 403 "Attention Required | Cloudflare", which looks like a broken domain. It was only Cloudflare's bot check on command-line requests; a browser user agent gets 200. Worth a line in the deploy docs so the next person doesn't chase it.

**Content repo created: published notes only.** `odalysbest/odalys-published` (private) now holds the export folder: 15 notes, 7 pictures, settings. `sites/odalys.yaml` points at it. `npm run export:odalys` now copies and uploads in one step (`--push`: commit and push when something changed). Still to do before the first deploy: Odalys creates `CONTENT_REPO_TOKEN` (read-only Contents on that repo) as an Actions secret on the fork, then pushes the fork.

**Adopting the template's settings file safely.** Odalys wanted the template's fuller `_bloob-settings.md` (license CC BY-ND 4.0, AI search off). Pasting it as is would have silently changed the site, because vault settings win over `sites/odalys.yaml`: `theme: bloob-haus-26` would replace the theme, `publish_mode: blocklist` would publish every note not tagged private (235 of them), `url.case: lower` would change every address, and `visualizers: []` would turn visualizers off. I merged it with the site's real values instead and checked by building before and after: the same pages, with only the license line and robots.txt changed. The template might say which lines an existing site must change, or ship them commented out.

**Built: export only what's published.** `scripts/export-published.js` (`npm run export:odalys`) runs the build's own publish filter and attachment picker on the local vault and copies the result to `~/Documents/odalys-published`: 15 notes, 1 settings file, 7 pictures and a two-key `.obsidian/app.json`; 235 notes stay home. Check: building the site from the export folder and from the full vault gave the same 289 files with identical contents (only the RSS build time differs). One thing to know: pages' "last modified" dates come from the content repo's git history, so on the export repo they'll be the dates of export commits, which is close but not the same as the vault's history.

**Didn't want the whole vault on GitHub.** Learning that publishing (Model 2) means pushing the *entire* Obsidian vault to a GitHub repo, private notes included, Odalys balked: "not the biggest fan that all my notes go into a vault." The publish filter keeps private notes off the website, but not off GitHub, and the docs don't offer a way around that. What they wanted: the filter runs on their own computer, and only the published notes (plus the pictures those notes use) go up. The pieces already exist (`filterPublishableFiles`, `selectReferencedAttachments`), so a "copy only what's published into the content repo" step would serve anyone who keeps a private vault.

**Vault template arrived after the vault.** Leon shared `LSanten/bloob-haus-vault-template` (a `.gitignore`, a `_bloob-settings.md` with every setting at its default, a `_bloob-shapes.md`). Odalys already had a working vault, so the question was "is this relevant to me?" It is partly: the `.gitignore` is exactly what's needed to put the vault on GitHub, and the settings file is a handy list of options (license, ai, show_in_search). But the template puts `subdomain`, `repo` and `theme` in the vault's settings, while this fork keeps them in `sites/odalys.yaml`, and it has nothing about deploying. A line in its README saying "already have a vault? copy the .gitignore, read the settings for ideas, you don't need to start over" would have answered it.

## 2026-12-22 — I edited the built `_site/index.html` by mistake and lost the edit
I added a paragraph with `vim index.html` in the repo, i.e. to the built page, not to my vault's
`index.md`. The next rebuild (and a cleanup that deleted `_site/`) wiped it; nothing kept a copy (`_site/`
is gitignored). Easy to retype, but easy to fall into. **Suggestion:** the builder could put a comment at
the top of every generated file, e.g. `<!-- built from index.md in your vault: edit that, not this -->`,
and the onboarding docs could say plainly that `_site/` and `src-*/` are throwaway.

## 2026-12-22 — "why are pages in the graph that aren't on my homepage?"
The graph view showed notes I didn't think were published. Three separate things were going on:
1. **A stale dev build.** I had already set six notes to `publish: false`, but the running dev server
   doesn't watch the vault, so it kept showing the old build until a restart.
2. **One note really was published** (`publish: true`, not on the homepage). `publish: true` gives a note
   its own page and graph node whether or not anything links to it; the homepage is just one page.
3. **Leftovers in the build folders.** `src-odalys/` keeps empty folders from older builds, and each
   still gets a generated folder page named after the folder (a private folder's name, on the site);
   `_site/` is never emptied, so July's pages were still there. A clean build (delete both) shows none
   of it, so a fresh deploy is fine, but locally it looked like a leak.
Also turned off `features.magic_machines`: Leon's tools were served at `/magic-machine/*` by default.
**Suggestions:** the dev server could clear `src-*/` and `_site/` at start; and a "what will be
published" list (pages, folder pages, tags, tools) printed at build time would have answered this at once.

## 2026-12-22 — lily pads, take two: below the profile, as real leaves
Moved the pads below the profile (biggest straight below, the rest curving out to the sides) and drew
them as leaves instead of dashed outlines: an SVG radial gradient, veins, a rim, a sheen and a blurred
shadow, all coloured from `--pad-*` tokens so day and night each have their own greens.

## 2026-12-21 — sections as lily pads round the profile
Each homepage section now floats on a lily pad: a dashed SVG outline (a wobbly circle with a notch,
seeded from the heading), with the marbles laid in rows inside it, sized to fit. Pads are packed round
the profile biggest-first; phones stack them. Ripples now start from a pad's outline (water.js got a
small `bloobWater.ripple(points)` hook) instead of from the marbles. All theme-local
(`themes/odalys/assets/js/lily-pads.js`), and the page is still a plain column without script.
Two traps worth knowing: a heading inside an absolutely-positioned box stretches to the box's width,
so measuring it and then sizing the box to it grows forever (`width: max-content` fixed it); and a pad's
square box blocked clicks on the filter until only the drawn shape took the cursor.

## 2026-12-21 — "In this post" legends, and same-page heading links don't work on the site
Added a short legend (an `> [!abstract] In this post` callout listing each section with one line) to the
top of my seven geography discussion posts. I wanted each entry to link to its section, but same-page
heading links don't survive the build: the wiki-link pattern needs a note name before `#`, so
`[[#Heading]]` is left as literal text, and rendered headings have no `id` to jump to anyway. So the
legends are plain text. **Suggestion:** support `[[#Heading]]` (and give headings ids) — Obsidian users
write these all the time.

## 2026-12-21 — back to a centred column; dragged marbles overlapped after filtering
After trying the profile in the upper right with rings, rows, and curved rows, I went back to a simple
centred column: profile, then filter, then sections (sorted by marble count, which I kept). Bug found on
the way: marbles in a room can be dragged (`lib/visualizers/_engine/room-play.js`), and a dragged marble
keeps its offset forever (`data-dx`/`data-dy` + a transform). Filtering moves the marbles into new slots,
so a dragged one lands on a neighbour. My filter now sends dragged marbles home before it re-flows.
**Suggestion:** anything that re-lays-out a room (filtering, sorting, a resize that changes columns)
probably wants the same reset, so it might belong in room-play itself.

## 2026-12-20 — homepage in rings, a book review with a Mermaid figure, and a dollar-sign surprise
Moved the profile + filter to the upper right and laid the sections out in rings around it
(`radial-layout.js`, wide screens only; later swapped for "smart rows": the profile floats right with
`shape-outside: ellipse()`, and the marbles are inline, so each row stops at the curve — an arc with no
script. Gotcha: `.fp-seo-wrapper` is `display:flex`, and a flex box steps aside from a float for its whole
height, so it had to become a block for the rows to wrap the curve). Then: sections sorted by marble count (in `marble-filter.js`, page only), and rows
justified so they reach the profile's edge — which needed a space between marbles (the built HTML has
none, and justify only stretches spaces) and the last row of a multi-row section justified too. Fitting a long section on one ring took a few rounds; the fix
that worked is a "snake": rings alternate direction so a section that runs over carries on where it
stopped. Made my book review a marble; its figure is a ```` ```mermaid ```` flowchart, which Obsidian
draws natively but the builder had no support for, so the theme now loads Mermaid from a CDN on pages
that need it. **Surprise:** "$30 to $50 million" in the review renders as KaTeX maths. The `latex`
visualizer pairs any two `$` signs; Obsidian only treats `$...$` as maths when there's no space just
inside the dollars. **Suggestion:** match Obsidian's rule in `lib/visualizers/latex/` (note-first: the
site should read a note the way Obsidian does).

## 2026-12-20 — profile + caption on the homepage, and filter buttons for the marbles
Wanted a profile picture with a caption at the top, and filter buttons like Leon's site (Discussion /
Project / Misc, plus tags). I couldn't see what Leon's filter is: leons.bloob.haus blocks automated
fetches, and I found no filter-buttons feature for marbles in the repo (the `search` shape has tag chips,
but for search results). So it's built in my theme: a `::: profile` block (pure CSS: first image becomes
a round avatar) and a `::: marble-filter` block that `marble-filter.js` turns into buttons, reading each
page's tags from `/graph.json`. Kinds are just tags (`#discussion`, `#project`); misc = neither.
**Two things worth knowing for others:** graph.json nodes carry no `tags` field (the page→tag links are
there instead), so `collection`'s `data-fp-tags` is empty on most sites; and an unknown `::: name` block
renders as `<section class="name">`, which makes it an easy, note-first hook for theme-only features.

## 2026-12-16 — copied bloob-haus-26 into my own theme, and added water
Copied `themes/bloob-haus-26` over my old melt copy in `themes/odalys/` to experiment. This time I
wrote the commit it was copied from into `theme.yaml` as a comment, so `git diff <commit> --
themes/bloob-haus-26` shows what Leon changed later (the fix for the drift from my melt fork). Then added
`assets/js/water.js`: a small ripple simulation drawn with WebGL into the `.world` background, so
hovering a marble leaves ripples. bloob-haus-26's layered `.world` background made this easy: one more
layer, no template changes beyond a script tag.

## 2026-12-16 — two notes titled "Literature", and Obsidian Timeline blocks show as raw text
After turning my geography notes into marbles, two of them were labeled "Literature". With no `title:`
in the frontmatter, the builder uses the note's first `#`/`##` heading, and those two notes start with
`# Literature` (my class notes put the reading list first). Obsidian shows the filename as the title, so
I never noticed. Fixed by adding `title:` to both. **Suggestion:** for a note with no `title:`, maybe
prefer the filename the way Obsidian does, or at least say "title comes from the first heading"
somewhere a new person will see it.

Separately, my notes use the Obsidian Timeline plugin (` ```timeline ` blocks with `+ date` / `+ title` /
`+ body` lines). Bloob Haus has no timeline shape, so they render as a raw code block. It worked in
Obsidian, so I assumed it would work on the site.
**Update, same day:** built a `timeline` shape (`lib/visualizers/timeline/`) that reads the plugin's
syntax as-is, so the notes didn't change at all. Following the shape docs was smooth: a code-fence
shape with a pure parser and renderer, copying `quotes-stack`'s wiring. Four docs to read first
(~3,300 lines) is a lot for a small shape, though; a one-page "add a code-fence shape" checklist would
have been enough here.

## 2026-12-16 — floating marbles on my homepage, and the dev server doesn't watch the vault
Wanted the floating bubbles from leons.bloob.haus instead of plain text links. They're the `collection`
shape: wrap the links in `:::collection` with `display: marbles` (or `bubbles`). It worked first try
on my Geography list. The surprise: after saving `index.md`, nothing changed at localhost:8080. The
`npm run dev:<site>` server watches theme files (and that watcher crashes on Node 18 anyway), but it
never watches the vault, so every note edit needs a full stop-and-restart. **Suggestion:** say this in
the onboarding docs, or have dev-local re-run preprocess when a vault file changes. Editing notes and
seeing them is the main loop for someone building their site.

## 2026-12-16 — switching to `bloob-haus-26` breaks the build because my homepage names melt's layout
After pulling upstream, I switched `sites/odalys.yaml` from my melt fork to Leon's `bloob-haus-26`
(used directly, so his theme updates arrive with each pull). The build failed with `You're trying to use
a layout that does not exist: layouts/home.njk`. My vault's `index.md` has `layout: layouts/home.njk` in
its frontmatter, which melt provides and bloob-haus-26 doesn't (its `base.njk` draws the homepage itself
when `page.url == "/"`). So a note in my vault was tied to one theme, and changing themes meant editing
my notes. **Suggestion:** when a note asks for a layout the theme doesn't have, warn and fall back to the
theme's default instead of failing the whole build. Also, the docs never said how to switch a site to
bloob-haus-26, only that it's "the base every haus starts from".

## 2026-11-19 — attachments fix (PR), and one typo in a note kills the whole build
Built `features.referenced_attachments_only` (default off) and opened it as a PR. On my vault it
copies 14 of 239 attachments, exactly the images my published notes show, and 0 links break. It's
turned on in `sites/odalys.yaml`.

While testing, the build died with only `❌ Dev failed: can not read a block mapping entry; a multiline
key may not be an implicit key at line 5, column 1`. **No filename.** The cause was a missing space
in my homepage's frontmatter (`subtitle:work in progress.`). Finding it took a script that parsed every
note. Two suggestions: (1) the YAML error should name the note, and (2) for a *private* note, a
parse error probably shouldn't stop the build at all. Warning and skipping would be safer, and
skipping is also the safe direction in allowlist mode.

## 2026-11-18 — `npm run dev:odalys` dies with EMFILE (Linux inotify instance cap)
The dev server failed with only `❌ Dev failed: Command failed: npx concurrently ...`. The real
cause was buried hundreds of lines up: `EMFILE: too many open files, watch ...` from Eleventy's
chokidar watcher. It was **not** the open-file ulimit (1M) and not the watch count (360 / 65536). It was
Linux's `fs.inotify.max_user_instances`, which defaults to **128**, and my desktop apps (Obsidian, KDE,
Signal, Zoom...) already held 124. Fix: `sudo sysctl fs.inotify.max_user_instances=1024` (persisted in
`/etc/sysctl.d/`). Separately, the `[watch]` theme watcher still crashes on Node 18 (entry below,
08-10), which adds noise. **Suggestion:** `dev-local.js` could catch EMFILE/ENOSPC and print the sysctl
hint instead of the generic "Command failed". Linux-only, so it's probably invisible on macOS.

## 2026-11-18 — second upstream pull (170 commits), theme-fork drift, two publish-safety surprises
Merged `upstream/main` again (7 ahead / 170 behind). Zero merge conflicts, deploy workflow survived.
Afterward 2 tests failed, and both were exactly the drift the August fork note predicted: upstream moved
every theme's `head.njk` onto shared `seo-meta.njk` / `robots-meta.njk` partials, but `themes/odalys/`
is a `cp` of an old melt, so it was missed. I'd never customized those files, so I re-copied
`head.njk`, `footer.njk`, and `main.css` from melt and all 1631 tests passed. The tests did catch it,
which is good. **Suggestion:** a forked theme needs a "what changed in my parent theme since I forked"
step (record the fork commit in `theme.yaml`, plus a script that diffs against it).

Switched the vault to `publish_mode: allowlist` and rewrote `index.md` as the homepage nav. The filter
behaves (19 of ~30 notes published, 0 broken links). Two things surprised me:

1. **Stale build dirs become public folder pages.** `src-odalys/` only gets its `.md` files cleaned
   between builds, not its directories. Empty dirs from August's publish-everything build
   (`Collective-Livelihood-Garden/`, `Untitled/`, `Untitled-1/`) got auto-generated folder-index stubs,
   so the names of folders that are now private showed up as pages. Running `rm -rf src-odalys` fixed it,
   and CI is safe because it builds from a fresh clone. But it's a local-preview trap, and
   preprocess could prune empty dirs before Step 9.5.
2. **Attachments are published regardless of publish status.** `copyAttachments`
   (`scripts/utils/attachment-resolver.js`) globs *every* image/PDF in the vault into `_site`. They're
   not linked from anywhere, but they can be reached by URL, and Obsidian's `Pasted image <timestamp>.png`
   names are guessable. In allowlist mode, "private by default" doesn't hold for media. Example: a 7 MB
   screenshot that belongs to an unpublished note gets deployed. **Suggestion (shared infra, PR
   candidate):** in allowlist mode, copy only the attachments that published notes reference.

## 2026-08-10 — upstream pull (103 commits) + theme fork, both clean
Synced the fork with `upstream/main` — it was 2 ahead / 103 behind. The merge auto-resolved with
**zero conflicts** (223 files, +16.7k/-3.9k), and all 851 tests passed after `npm install`. Two things
that made it smooth and are worth keeping: (1) `sites/odalys.yaml` was byte-identical on both sides
(upstream had independently added it), so no conflict; (2) the `.gitattributes merge=ours` rule for
`.github/workflows/**` protected `deploy-odalys.yml` — but the driver was NOT configured on this clone,
so I had to run `git config merge.ours.driver true` first. **Suggestion:** the onboarding could mention
that the `ours` driver must be enabled per-clone *before the first merge*, not just eventually — it's
easy to merge once without it and not notice.

Then forked the theme: `cp -r themes/melt themes/odalys` + set `theme: "odalys"`. Minor friction —
the copied `theme.yaml` still said `name: melt` and "Built for melt.bloob.haus (Whitney & Vicki)", so
a fresh fork silently identifies as the client's theme until you edit it by hand. A `cp`-based fork
leaves those stale; a tiny "rename your theme" helper (or a note in the doc) would help. Forked theme
builds and serves fine (`Theme: odalys`, 12 pages, 0 broken links).
Ran `dev-local.js --site=odalys` against my real vault (29 notes). It built and served at
`localhost:8080` — individual note pages render great. Three things a first-timer hits:

1. **Theme watcher crashes on Linux / Node 18.** `scripts/watch-themes.js` uses recursive `fs.watch`,
   which throws `ERR_FEATURE_UNAVAILABLE_ON_PLATFORM` here (recursive watch on Linux needs Node 20+).
   Eleventy's own server still runs and hot-reloads *content* edits, but *theme-file* edits won't
   auto-rebuild until I restart the dev server. Almost certainly invisible on macOS (where Leon dev's,
   recursive watch works there). Shared-infra bug → candidate for an upstream PR (chokidar or a
   graceful non-recursive fallback).

2. **A fresh vault has no homepage — `/` returns 404** ("not found"). With no root `index.md`, the
   site has no landing page even though all 29 note pages work. Obsidian's default new-note is
   `Welcome.md`, which lands at `/Welcome/`, not `/`. A first-timer reasonably expects *something* at
   the root. Fix is easy (add `index.md`) but it isn't obvious, and nothing in the build warned me.

3. **Publish-mode logging is misleading when unconfigured.** With no `_bloob-settings.md` and no
   `publish_mode` in the site yaml, the filter logged `Mode: undefined` then `Allowlist: publish: true`
   — but actually behaved as blocklist-publish-everything (all 29 notes published, including private
   ones like `car insurance`). Fine for a localhost preview, but the log contradicts the behavior, and
   for a safety-critical filter that's exactly where you don't want ambiguity. Reinforced that I need
   an explicit publish mode set before any deploy.

4. **Stopping the dev server needs to kill the whole subtree, not just `dev-local.js`.** The CLAUDE.md
   "Dev Server Rule" says to stop it with `pkill -f "dev-local.js"`, but `dev-local.js` spawns
   `concurrently` → `eleventy --serve` via `execSync`, and killing only the parent orphans that
   subtree. Result: the old eleventy kept holding port 8080, so a restart silently bumped to 8081 and
   I briefly had two servers running. Reliable stop needs the eleventy/concurrently children too (or a
   process-group kill). Worth updating the documented stop command. **Working stop that avoids
   orphans:** `kill -TERM -$(ps -o pgid= -p $(lsof -ti :8080) | tr -d ' ')` — kills the whole process
   group of the port-8080 listener in one shot.

5. **A fresh site has no automatic homepage navigation.** After publishing several notes, nothing on
   the homepage links to them — `melt`'s `nav.njk` is a breadcrumb bar (only shows on non-home pages),
   and `home.njk` is built around a `bubble-nav` visualizer that isn't built yet (its comment says it
   falls back to a link list). So the homepage nav has to be hand-authored as a markdown list in the
   vault's `index.md`. It works well (wiki-links resolve cleanly, 0 broken), but it's manual — a
   first-timer expects *some* default index/nav of published pages, and has to discover that they must
   build it themselves. The auto-generated folder-index pages (`/quotes/`, etc.) DO auto-list their
   contents via `folder-preview`, so a lighter default homepage could reuse that.

## 2026-07-29 — first session: clone → install → local dev
Cloned the pre-staged `odalysbest/bloob-haus-webapp` fork. `sites/odalys.yaml`, the deploy workflow, and
`collaborating.md` were already filled in by Leon, which made the start smooth. `npm install` ran clean on
Node 18.19.1 (some npm audit warnings, nothing blocking). Next: pointing local dev at my own vault folder
to see the site render for the first time.
