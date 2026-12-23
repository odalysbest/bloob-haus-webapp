// Mermaid diagrams (odalys theme): a ```mermaid block, which Obsidian draws on its own, is drawn on
// the site too, in the theme's colours.
//
// - Drawn wherever it appears, also later: in a peek, the page's content arrives after load.
// - Legible in a reading column: a left-to-right flowchart that would have to shrink to fit is
//   drawn top to bottom instead (the note is never changed). Larger text, roomy rounded boxes.
// - "View full size" opens the diagram at its own size (as written, left to right, when it was
//   turned to fit); click or Esc closes it.
//
// Mermaid is loaded only once a page has a diagram, from the jsDelivr CDN at a fixed version. Until
// it loads (or if it can't), the block stays readable as the code it was written as.
(function () {
  "use strict";
  var MERMAID = "https://cdn.jsdelivr.net/npm/mermaid@11.4.1/dist/mermaid.esm.min.mjs";
  var SELECTOR = "pre > code.language-mermaid";
  var loading = null, count = 0;

  function token(name, fallback) {
    var v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || fallback;
  }

  function load() {
    if (loading) return loading;
    loading = import(MERMAID).then(function (mod) {
      setup(mod.default);
      return mod.default;
    });
    return loading;
  }

  // Mermaid writes the theme's colours into each drawing, so day and night each need their own.
  function setup(mermaid) {
      var accent = token("--accent-color", "#8a4b23");
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: "strict",
        theme: "base",
        flowchart: { curve: "basis", padding: 14, nodeSpacing: 34, rankSpacing: 46, htmlLabels: true, useMaxWidth: true },
        themeVariables: {
          fontFamily: token("--font-body", "serif"),
          fontSize: "16px",
          primaryColor: token("--card-bg", "#fbf8f1"),
          primaryTextColor: token("--text-color", "#2a2118"),
          primaryBorderColor: accent,
          lineColor: accent,
          textColor: token("--text-color", "#2a2118"),
          edgeLabelBackground: token("--card-bg", "#fbf8f1"),
        },
        themeCSS:
          ".node rect, .node polygon, .node circle { stroke-width: 1.6px; rx: 10px; ry: 10px; }" +
          ".node .label { line-height: 1.35; }" +
          ".edgeLabel { font-size: 13.5px; opacity: 0.92; }" +
          ".edgeLabel p, .edgeLabel span { padding: 1px 5px; border-radius: 6px; }" +
          ".flowchart-link { stroke-width: 1.6px; }",
      });
  }

  // A left-to-right (or right-to-left) flowchart, turned to run top to bottom.
  function turned(source) {
    var m = /^(\s*(?:flowchart|graph)\s+)(LR|RL)\b/m.exec(source);
    return m ? source.replace(m[0], m[1] + "TB") : null;
  }

  var figures = [];
  function draw(code) {
    if (code.dataset.mermaid) return;
    code.dataset.mermaid = "queued";
    var source = code.textContent;
    load().then(function (mermaid) {
      var pre = code.parentElement;
      var fig = document.createElement("figure");
      fig.className = "mermaid-figure";
      fig.innerHTML = '<div class="mermaid-figure__chart"></div>' +
        '<button type="button" class="mermaid-figure__full">View full size</button>';
      pre.replaceWith(fig);
      fig.querySelector(".mermaid-figure__full").addEventListener("click", function () { openFull(fig); });
      fig.source = source;
      figures.push(fig);
      return paint(mermaid, fig);
    }).catch(function (e) {
      code.dataset.mermaid = "failed";
      console.warn("[mermaid] could not draw the diagram, leaving it as text:", e && e.message);
    });
  }

  function paint(mermaid, fig) {
      var source = fig.source;
      var chart = fig.querySelector(".mermaid-figure__chart");
      var room = chart.clientWidth || fig.clientWidth || 600;
      fig.wideSvg = null;

      function render(src) {
        return mermaid.render("bh-mermaid-" + (++count), src).then(function (out) {
          chart.innerHTML = out.svg;
          return chart.querySelector("svg");
        });
      }
      return render(source).then(function (svg) {
        // too wide to read here: draw it top to bottom instead
        var vb = svg && svg.viewBox && svg.viewBox.baseVal;
        var alt = turned(source);
        if (alt && vb && vb.width > room * 1.15) {
          fig.wideSvg = svg; // the full-size view has room for it as written
          return render(alt);
        }
        return svg;
      });
  }

  // day ⇄ night: set Mermaid up with the new colours and redraw every diagram
  var redrawQueued = 0;
  function redraw() {
    clearTimeout(redrawQueued);
    redrawQueued = setTimeout(function () {
      if (!loading || !figures.length) return;
      loading.then(function (mermaid) {
        setup(mermaid);
        figures.forEach(function (fig) { if (fig.isConnected) paint(mermaid, fig); });
      });
    }, 80);
  }
  new MutationObserver(redraw).observe(document.documentElement, { attributes: true, attributeFilter: ["data-sky"] });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", redraw);

  // the diagram at its own size, above everything (also above a peek)
  function openFull(fig) {
    var svg = fig.wideSvg || fig.querySelector(".mermaid-figure__chart svg");
    if (!svg) return;
    var layer = document.createElement("div");
    layer.className = "mermaid-zoom";
    layer.setAttribute("role", "dialog");
    layer.setAttribute("aria-label", "Diagram, full size. Click or press Escape to close.");
    var copy = svg.cloneNode(true);
    copy.removeAttribute("style");
    copy.removeAttribute("width");
    var vb = copy.viewBox && copy.viewBox.baseVal;
    if (vb && vb.width) {
      var scale = Math.min(1.6, (innerWidth * 0.92) / vb.width, (innerHeight * 0.88) / vb.height);
      copy.setAttribute("width", Math.round(vb.width * Math.max(1, scale)));
    }
    layer.appendChild(copy);
    function close() { layer.remove(); removeEventListener("keydown", onKey, true); }
    function onKey(e) { if (e.key === "Escape") { e.stopPropagation(); close(); } }
    layer.addEventListener("click", close);
    addEventListener("keydown", onKey, true);
    document.body.appendChild(layer);
  }

  function scan(root) {
    if (!root.querySelectorAll) return;
    if (root.matches && root.matches(SELECTOR)) draw(root);
    Array.prototype.forEach.call(root.querySelectorAll(SELECTOR), draw);
  }
  scan(document);
  new MutationObserver(function (records) {
    records.forEach(function (r) { Array.prototype.forEach.call(r.addedNodes, function (n) { if (n.nodeType === 1) scan(n); }); });
  }).observe(document.body, { childList: true, subtree: true });
})();
