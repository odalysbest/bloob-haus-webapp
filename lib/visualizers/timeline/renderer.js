// @ts-check
/**
 * timeline renderer: pure. Parsed events in, one HTML string out.
 *
 * Every event is real text in an ordered list, so the timeline is there without script and
 * search engines read it. The output holds no empty line (markdown-it would end an HTML
 * block there). No DOM, no file system, no imports from outside this folder.
 */

/** @typedef {import("./parser.js").Timeline} Timeline */

/** @param {string} s */
function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * The little markdown a timeline line uses: **bold**, _italic_ / *italic*, web links, and
 * wiki links (shown as their label: a timeline cannot look up the note they point to).
 * Escapes first, so nothing in the note becomes markup it did not ask for.
 *
 * @param {string} text
 * @returns {string}
 */
export function renderInline(text) {
  /** @type {string[]} */
  const links = [];
  const hold = (/** @type {string} */ html) => `\u0000${links.push(html) - 1}\u0000`;

  let s = String(text)
    // [[target|label]] and [[target]] → the words a reader sees
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, target, label) => hold(escapeHtml(label ?? target)))
    // [label](url): a link only for http(s); anything else shows its label
    .replace(/\[([^\]]+)\]\(([^()\s]*(?:\([^()\s]*\)[^()\s]*)*)\)/g, (_, label, url) =>
      hold(
        /^https?:\/\//i.test(url)
          ? `<a href="${escapeHtml(url)}" rel="noopener">${escapeHtml(label)}</a>`
          : escapeHtml(label),
      ),
    );

  s = escapeHtml(s)
    .replace(/\*\*(?=\S)(.+?)(?<=\S)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^\w*])\*(?=\S)(.+?)(?<=\S)\*(?![\w*])/g, "$1<em>$2</em>")
    .replace(/(^|[^\w])_(?=\S)(.+?)(?<=\S)_(?!\w)/g, "$1<em>$2</em>");

  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => links[Number(i)]);
}

/**
 * @param {Timeline} timeline
 * @returns {string} the timeline's HTML, or "" when it has no events
 */
export function render({ events }) {
  if (!events?.length) return "";

  const items = events.map(({ date, title, body }) => {
    const parts = [
      `<li class="timeline__event">`,
      date ? `<p class="timeline__date">${renderInline(date)}</p>` : "",
      title ? `<p class="timeline__title">${renderInline(title)}</p>` : "",
      body ? `<p class="timeline__body">${renderInline(body)}</p>` : "",
      `</li>`,
    ];
    return parts.filter(Boolean).join("");
  });

  return `<div class="timeline-visualizer">\n<ol class="timeline">\n${items.join("\n")}\n</ol>\n</div>`;
}
