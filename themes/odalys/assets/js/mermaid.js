// Mermaid diagrams (odalys theme): a ```mermaid block, which Obsidian draws on its own, is drawn on
// the site too. Mermaid is loaded only on a page that has such a block, from the jsDelivr CDN at a
// fixed version, and coloured with the theme's tokens. Until it loads (or if it can't), the block
// stays readable as the code it was written as.
(function () {
  "use strict";
  var blocks = document.querySelectorAll("pre > code.language-mermaid");
  if (!blocks.length) return;

  var MERMAID = "https://cdn.jsdelivr.net/npm/mermaid@11.4.1/dist/mermaid.esm.min.mjs";

  function token(name, fallback) {
    var v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || fallback;
  }

  import(MERMAID).then(function (mod) {
    var mermaid = mod.default;
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "strict",
      theme: "base",
      themeVariables: {
        fontFamily: token("--font-body", "serif"),
        primaryColor: token("--card-bg", "#fbf8f1"),
        primaryTextColor: token("--text-color", "#2a2118"),
        primaryBorderColor: token("--accent-color", "#8a4b23"),
        lineColor: token("--accent-color", "#8a4b23"),
        textColor: token("--text-color", "#2a2118"),
        edgeLabelBackground: token("--bg-color", "#f3efe7"),
      },
    });
    var nodes = [];
    Array.prototype.forEach.call(blocks, function (code) {
      var fig = document.createElement("div");
      fig.className = "mermaid-figure";
      var target = document.createElement("div");
      target.className = "mermaid";
      target.textContent = code.textContent;
      fig.appendChild(target);
      code.parentElement.replaceWith(fig);
      nodes.push(target);
    });
    return mermaid.run({ nodes: nodes }).then(function () {
      // a wide diagram is small inside the column: a click opens it full size
      nodes.forEach(function (target) {
        var fig = target.parentElement;
        fig.setAttribute("role", "button");
        fig.setAttribute("tabindex", "0");
        fig.setAttribute("aria-label", "Open the diagram full size");
        function open() {
          var svg = target.querySelector("svg");
          if (!svg) return;
          var layer = document.createElement("div");
          layer.className = "mermaid-zoom";
          layer.setAttribute("role", "dialog");
          layer.setAttribute("aria-label", "Diagram, full size. Click or press Escape to close.");
          var copy = svg.cloneNode(true);
          copy.removeAttribute("style");
          var vb = svg.viewBox && svg.viewBox.baseVal;
          if (vb && vb.width) copy.setAttribute("width", Math.round(vb.width * 1.4));
          layer.appendChild(copy);
          function close() { layer.remove(); removeEventListener("keydown", onKey); fig.focus(); }
          function onKey(e) { if (e.key === "Escape") close(); }
          layer.addEventListener("click", close);
          addEventListener("keydown", onKey);
          document.body.appendChild(layer);
        }
        fig.addEventListener("click", open);
        fig.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } });
      });
    });
  }).catch(function (e) {
    console.warn("[mermaid] could not draw the diagram, leaving it as text:", e && e.message);
  });
})();
