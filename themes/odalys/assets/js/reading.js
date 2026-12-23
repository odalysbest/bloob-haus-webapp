// A roomier reading design (odalys theme), for a page whose frontmatter says `reading: spacious`.
// It never changes a word; it only marks the text so main.css can set it out:
//
// - each top-level section (from one # or ## heading to the next) becomes a <section>, so sections
//   can sit on alternating soft panels;
// - the first real paragraph is the lead, set a little larger;
// - a paragraph that starts "Figure 1." (or "Fig." / "Table") is a caption;
// - a References / Literature / Bibliography section is set smaller, each entry hanging.
//
// It works on the page itself (html[data-reading]) and in a peek: when a peek opens over another
// page, the peeked page is checked for `reading: spacious` and, if so, the peek gets the design too.
//
// Without script the page keeps the larger type and spacing, just not the panels.
(function () {
  "use strict";

  function enhance(scope) {
    scope.querySelectorAll(".article-body").forEach(function (body) {
      if (body.dataset.readingDone) return;
      body.dataset.readingDone = "1";

      // sections, from one top-level heading to the next
      var kids = Array.prototype.slice.call(body.children), section = null, n = 0;
      kids.forEach(function (el) {
        if (/^H[12]$/.test(el.tagName)) {
          section = document.createElement("section");
          section.className = "read-section read-section--" + (n++ % 2 ? "b" : "a");
          if (/^(references|literature|works cited|bibliography)\b/i.test(el.textContent.trim())) section.classList.add("read-refs");
          body.insertBefore(section, el);
        }
        if (section && el !== section) section.appendChild(el);
      });

      // captions
      body.querySelectorAll("p").forEach(function (p) {
        if (/^\s*(figure|fig\.|table)\s*\d+[.:]/i.test(p.textContent)) p.classList.add("read-caption");
      });

      // the lead: the first paragraph of real writing (not tags, a caption, a quote, a callout, or a
      // note set wholly in italics like "Note: This was written…")
      var lead = Array.prototype.find.call(body.querySelectorAll("p"), function (p) {
        if (p.classList.contains("read-caption") || p.closest(".read-refs, blockquote, .callout")) return false;
        var text = p.textContent.trim();
        var italic = Array.prototype.filter.call(p.querySelectorAll("em, i"), function (e) { return e.parentElement === p; })
          .reduce(function (n, e) { return n + e.textContent.trim().length; }, 0);
        if (italic >= text.length * 0.9) return false;
        return text.length > 160;
      });
      if (lead) lead.classList.add("read-lead");
    });
  }

  // this page
  if (document.documentElement.hasAttribute("data-reading")) enhance(document);

  // a peek: ask the peeked page (already in the browser's cache) whether it reads spacious
  function onPeek(peek) {
    var card = peek.querySelector(".bloob-peek__card");
    var go = peek.querySelector(".bloob-peek__go");
    if (!card || !go) return;
    fetch(go.getAttribute("href"))
      .then(function (r) { return r.ok ? r.text() : ""; })
      .then(function (html) {
        var m = /<html[^>]*\sdata-reading="([^"]+)"/i.exec(html);
        if (!m || !card.isConnected) return;
        card.setAttribute("data-reading", m[1]);
        enhance(card);
      })
      .catch(function () {});
  }
  new MutationObserver(function (records) {
    records.forEach(function (r) {
      Array.prototype.forEach.call(r.addedNodes, function (n) {
        if (n.nodeType === 1 && n.classList.contains("bloob-peek")) onPeek(n);
      });
    });
  }).observe(document.body, { childList: true });
})();
