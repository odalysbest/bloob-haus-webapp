/**
 * Timeline visualizer: build-time transform.
 *
 * Replaces ```timeline code fences (the Obsidian Timeline plugin's syntax) with a vertical
 * timeline drawn by the pure renderer. A block with no events is left as the code block it
 * was, so nothing a person wrote disappears.
 */

import { parse } from "./parser.js";
import { render } from "./renderer.js";

export const type = "build-time";
export const name = "timeline";

function decodeHtmlEntities(str) {
  return str
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
}

export function transform(html) {
  return html.replace(/<pre><code class="language-timeline">([\s\S]*?)<\/code><\/pre>/gi, (match, raw) => {
    const out = render(parse(decodeHtmlEntities(raw)));
    if (!out) {
      console.warn("[timeline] No events found in a ```timeline block, leaving it as written.");
      return match;
    }
    return out;
  });
}
