# Timeline

Draws a list of dated events as a vertical timeline: a line down the side, a dot per event,
the date, a title and a few words for each.

It reads the syntax of the Obsidian **Timeline** community plugin, so a note keeps drawing as a
timeline inside Obsidian too. Without the plugin, Obsidian shows the block as a plain code block,
which still reads.

## Activation

A code fence named `timeline`:

````markdown
```timeline
[line-3, body-2]
+ 600 BCE
+ Earliest known world map
+ A Babylonian map on a clay tablet, with Babylon at the center.

+ 240 BCE
+ Eratosthenes measures the Earth
+ ---
```
````

## Fence format

| Line | Meaning |
|---|---|
| `[a, b]` | Optional, first line only. The plugin's style classes (`line-3`, `body-2`). Read and kept, **not drawn yet**: the theme's accent colour is used instead. |
| `+ text` | One field of an event. Every three `+` lines make one event, in order: **date**, **title**, **body**. |
| a line without `+` | Joined onto the line before it, so a long body can wrap. |
| a blank line | Ignored. Blank lines between events are optional. |

### Parsing rules

- Events are counted in threes of `+` lines; blank lines never end an event early.
- A body of only dashes (`---`, `----`) means "no body", as people write it in the plugin.
- An unfinished last event (only a date, or a date and title) is still drawn.
- Indentation before `+` (spaces or tabs) is ignored. Windows line endings are fine.
- A block with no `+` lines at all is left exactly as written (a code block), with a build warning.

### Inline markdown in a line

`**bold**`, `_italic_` / `*italic*`, and web links `[label](https://…)`. A wiki link
`[[Note|label]]` shows as its label (or the note's name): the timeline does not look up the note.
A link that is not `http(s)` shows only its label. Everything else is plain text; HTML is escaped.

## Settings

None yet.

## What goes inside / content policy

Only its own events. It holds no other shapes, so there is no container-contents policy to declare.

## Width

`prose` (the reading column).

## Closed state

None of its own. A timeline is a helper inside a note, like a callout or a fold; the note it sits
in has the outside (core rule 3).

## Placement

Flow: events are drawn in the order they are written. Nothing is sorted by date, because dates
like "600 BCE", "18th century" and "1950 - 1960" do not sort as text.

## Rendering

Pure `parser.js` + `renderer.js`, run at build time by `index.js` on the rendered page (the
````` ```timeline ````` block arrives as `<pre><code class="language-timeline">`). The output is an
`<ol>` of real text, so it is there without script and search engines read it. `styles.css` uses
theme tokens only (`--accent-color`, `--bg-color`, `--text-color`, `--text-light`, `--font-heading`,
`--font-body`). No `browser.js`.

## Authors

- odalys
