// @ts-check
/**
 * timeline parser: pure. The text inside a ```timeline code fence in, events out.
 *
 * Reads the Obsidian Timeline plugin's syntax, so a note keeps working in Obsidian:
 *
 *   [line-3, body-2]          optional class line (kept, not drawn yet)
 *   + 600 BCE                 date
 *   + Earliest known map      title
 *   + A clay tablet...        body
 *
 * Every three `+` lines are one event. Blank lines between events are optional. A line
 * without `+` is joined onto the line before it. A body of only dashes (`---`) is no body.
 *
 * No DOM, no file system, no side effects.
 */

/**
 * @typedef {{ date: string, title: string, body: string }} TimelineEvent
 * @typedef {{ classes: string[], events: TimelineEvent[] }} Timeline
 */

const FIELDS = ["date", "title", "body"];

/**
 * @param {string} raw
 * @returns {Timeline}
 */
export function parse(raw) {
  /** @type {string[]} */
  let classes = [];
  /** @type {string[]} */
  const fields = [];
  let sawContent = false;

  for (const line of String(raw ?? "").split(/\r?\n/)) {
    const text = line.trim();
    if (!text) continue;

    if (!sawContent && /^\[.*\]$/.test(text)) {
      classes = text.slice(1, -1).split(",").map((c) => c.trim()).filter(Boolean);
      sawContent = true;
      continue;
    }
    sawContent = true;

    if (text.startsWith("+")) {
      fields.push(text.slice(1).trim());
    } else if (fields.length) {
      fields[fields.length - 1] = `${fields[fields.length - 1]} ${text}`.trim();
    }
  }

  /** @type {TimelineEvent[]} */
  const events = [];
  for (let i = 0; i < fields.length; i += FIELDS.length) {
    const [date = "", title = "", body = ""] = fields.slice(i, i + FIELDS.length);
    events.push({ date, title, body: /^-+$/.test(body) ? "" : body });
  }

  return { classes, events };
}
