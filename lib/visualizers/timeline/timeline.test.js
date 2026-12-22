import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { parse } from "./parser.js";
import { render, renderInline } from "./renderer.js";
import { transform } from "./index.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));

// The Obsidian Timeline plugin's syntax, as written in a real vault: an optional class line,
// then three `+` lines per event (date, title, body), events separated by blank lines or not.
const VAULT_BLOCK = [
  "[line-3, body-2]",
  "+ 600 BCE",
  "+ Earliest known world map - Imago Mundi",
  "+ Babylonian map made on a clay tablet.",
  "",
  "+ 240 BCE",
  "+ Greek Scholar Erathosthenes calculated circumference of the Earth ",
  "+ ---",
  "  ",
  "+ 1950 -1960",
  "+ Quantitative revolution",
  "+ from descriptive discipline to one that tries to explain phenomena.",
  "+ 1970s",
  "+ Humanistic geography (Yi-Fu Tuan, Anne Buttimer) ",
  "+ movement away from positivist science",
].join("\n");

describe("timeline parser", () => {
  it("reads the class line and groups `+` lines into events of three", () => {
    const { classes, events } = parse(VAULT_BLOCK);
    expect(classes).toEqual(["line-3", "body-2"]);
    expect(events).toHaveLength(4);
    expect(events[0]).toEqual({
      date: "600 BCE",
      title: "Earliest known world map - Imago Mundi",
      body: "Babylonian map made on a clay tablet.",
    });
  });

  it("does not need blank lines between events", () => {
    const { events } = parse(VAULT_BLOCK);
    expect(events[2].date).toBe("1950 -1960");
    expect(events[3].date).toBe("1970s");
  });

  it("treats a body of only dashes as no body", () => {
    expect(parse(VAULT_BLOCK).events[1].body).toBe("");
  });

  it("works without a class line, with CRLF, and with tabs before `+`", () => {
    const { classes, events } = parse("+ 1900\r\n+ A\r\n\t+ B");
    expect(classes).toEqual([]);
    expect(events).toEqual([{ date: "1900", title: "A", body: "B" }]);
  });

  it("keeps an unfinished last event instead of dropping it", () => {
    expect(parse("+ 1900\n+ Only a title").events).toEqual([{ date: "1900", title: "Only a title", body: "" }]);
  });

  it("joins a line without `+` onto the line before it", () => {
    expect(parse("+ 1900\n+ Title\n+ First half\nsecond half").events[0].body).toBe("First half second half");
  });

  it("gives no events for empty or unrelated text", () => {
    expect(parse("").events).toEqual([]);
    expect(parse("just some words").events).toEqual([]);
  });
});

describe("timeline renderer", () => {
  it("draws every event as real text in an ordered list", () => {
    const html = render(parse(VAULT_BLOCK));
    expect(html).toContain('<div class="timeline-visualizer">');
    expect(html).toContain('<ol class="timeline">');
    expect((html.match(/class="timeline__event"/g) || []).length).toBe(4);
    expect(html).toContain('<p class="timeline__date">600 BCE</p>');
    expect(html).toContain('<p class="timeline__title">Quantitative revolution</p>');
  });

  it("leaves out the body paragraph when there is no body", () => {
    const html = render({ classes: [], events: [{ date: "1", title: "T", body: "" }] });
    expect(html).not.toContain("timeline__body");
  });

  it("returns nothing when there are no events, so the block stays as written", () => {
    expect(render({ classes: [], events: [] })).toBe("");
  });

  it("escapes HTML so a note cannot inject markup", () => {
    const html = render({ classes: [], events: [{ date: "<b>", title: '"x"', body: "<script>alert(1)</script>" }] });
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;b&gt;");
  });

  it("holds no empty line, so markdown-it never splits it", () => {
    expect(render(parse(VAULT_BLOCK))).not.toMatch(/\n\s*\n/);
  });
});

describe("timeline inline markdown", () => {
  it("draws bold, italics and web links", () => {
    expect(renderInline("**a** _b_ *c*")).toBe("<strong>a</strong> <em>b</em> <em>c</em>");
    expect(renderInline("[site](https://example.org/x?a=1&b=2)")).toBe(
      '<a href="https://example.org/x?a=1&amp;b=2" rel="noopener">site</a>',
    );
  });

  it("shows a wiki link as its label, and a link that is not http(s) as its text", () => {
    expect(renderInline("see [[Some Note|the note]] and [[Other]]")).toBe("see the note and Other");
    expect(renderInline("[x](javascript:alert(1))")).toBe("x");
  });

  it("keeps underscores inside words", () => {
    expect(renderInline("snake_case_name")).toBe("snake_case_name");
  });
});

describe("timeline build-time transform", () => {
  it("replaces a ```timeline code block with the timeline", () => {
    const html = `<p>before</p>\n<pre><code class="language-timeline">+ 1900\n+ A &amp; B\n+ &quot;quoted&quot;\n</code></pre>\n<p>after</p>`;
    const out = transform(html);
    expect(out).not.toContain("language-timeline");
    expect(out).toContain('<p class="timeline__title">A &amp; B</p>');
    expect(out).toContain('<p class="timeline__body">&quot;quoted&quot;</p>');
    expect(out).toContain("<p>after</p>");
  });

  it("leaves a block it cannot read as the code block it was", () => {
    const html = `<pre><code class="language-timeline">not a timeline\n</code></pre>`;
    expect(transform(html)).toBe(html);
  });

  it("leaves other code blocks alone", () => {
    const html = `<pre><code class="language-js">+ 1\n+ 2\n+ 3</code></pre>`;
    expect(transform(html)).toBe(html);
  });
});

describe("timeline styles", () => {
  it("use theme tokens, never a written colour", () => {
    const css = readFileSync(path.join(HERE, "styles.css"), "utf-8");
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(css).toContain("var(--accent-color");
  });
});
