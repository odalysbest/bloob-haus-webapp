// Filter buttons for the marbles on a page (odalys theme).
//
// The note holds the choices, as a plain list a person could have typed:
//
//   ::: marble-filter
//   - discussion
//   - project
//   - misc
//   :::
//
// Each name but "misc" is a tag: a note tagged #discussion counts as a discussion. "misc" means
// none of the others. Under the kinds, every other tag the page's marbles carry becomes a chip;
// picking chips narrows to marbles with any of them. A section whose marbles are all filtered out
// hides with its heading.
//
// Which tags a page has comes from /graph.json (page → tag links). Links can switch the filter:
// [discussion posts](#filter=discussion), [maps](#filter=tag:cartography).
//
// Without script the block stays hidden and every marble shows.
(function () {
  "use strict";
  var box = document.querySelector("section.marble-filter");
  if (!box) return;

  var OBJECTS = ".room-object, .fp-marble, .fp-bubble, .fp-card, .folder-preview__item";
  var FEW_TAGS = 10;   // tags shown before "+ N more" (the most used first)
  var kinds = Array.prototype.map.call(box.querySelectorAll("li"), function (li) {
    return li.textContent.trim().replace(/^#/, "").toLowerCase();
  }).filter(Boolean);
  if (!kinds.length) kinds = ["discussion", "project", "misc"];
  var realKinds = kinds.filter(function (k) { return k !== "misc"; });

  var state = { kind: "all", tags: [] };
  var tagsOf = {};   // page url → [tag, ...]
  var items = [];

  function norm(url) {
    try { url = decodeURI(url); } catch (e) {}
    url = url.replace(/[?#].*$/, "");
    return url.endsWith("/") ? url : url + "/";
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; });
  }
  function label(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  function build() {
    items = Array.prototype.map.call(document.querySelectorAll(OBJECTS), function (el) {
      var a = el.matches("a") ? el : el.querySelector("a");
      var href = a && a.getAttribute("href");
      var tags = (href && tagsOf[norm(href)]) || [];
      return { el: el, tags: tags };
    }).filter(function (it) { return !box.contains(it.el); });

    var counts = {};
    items.forEach(function (it) {
      it.tags.forEach(function (t) { if (kinds.indexOf(t) < 0) counts[t] = (counts[t] || 0) + 1; });
    });
    var tagNames = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a] || a.localeCompare(b); });

    box.innerHTML =
      '<div class="mf-kinds" role="group" aria-label="Show">' +
        ["all"].concat(kinds).map(function (k) {
          return '<button type="button" data-kind="' + esc(k) + '">' + esc(label(k)) + "</button>";
        }).join("") +
      "</div>" +
      (tagNames.length
        ? '<div class="mf-tags" role="group" aria-label="Narrow by tag">' +
            tagNames.map(function (t, n) {
              return '<button type="button" data-tag="' + esc(t) + '"' + (n >= FEW_TAGS ? ' class="mf-more-tag"' : "") + ">#" + esc(t) + "</button>";
            }).join("") +
            (tagNames.length > FEW_TAGS
              ? '<button type="button" class="mf-toggle" aria-expanded="false">+ ' + (tagNames.length - FEW_TAGS) + " more</button>"
              : "") +
          "</div>"
        : "") +
      '<p class="mf-empty" hidden>Nothing here yet.</p>';
    box.classList.add("is-ready");
  }

  function fits(it) {
    var kindOk = state.kind === "all" ||
      (state.kind === "misc"
        ? !realKinds.some(function (k) { return it.tags.indexOf(k) >= 0; })
        : it.tags.indexOf(state.kind) >= 0);
    var tagOk = !state.tags.length || state.tags.some(function (t) { return it.tags.indexOf(t) >= 0; });
    return kindOk && tagOk;
  }

  // The block of the page an object sits in (a child of the page's own content), and the heading
  // just above it.
  function blockOf(el) {
    var b = el;
    while (b.parentElement && !b.parentElement.querySelector(":scope > h1, :scope > h2, :scope > h3")) b = b.parentElement;
    return b.parentElement ? b : null;
  }

  // A marble someone dragged keeps its offset from its own spot (the engine's room-play.js). When the
  // filter moves the marbles round, that offset would land it on a neighbour, so every dragged
  // marble glides back home first.
  function settleDragged() {
    items.forEach(function (it) {
      if (it.el.dataset.dx || it.el.dataset.dy) {
        delete it.el.dataset.dx;
        delete it.el.dataset.dy;
        it.el.style.transform = "";
      }
    });
  }

  function apply() {
    settleDragged();
    var shown = 0;
    var blocks = new Map();
    items.forEach(function (it) {
      var ok = fits(it);
      it.el.classList.toggle("is-filtered-out", !ok);
      if (ok) shown++;
      var b = blockOf(it.el);
      if (b) blocks.set(b, (blocks.get(b) || 0) + (ok ? 1 : 0));
    });
    var sections = [];
    blocks.forEach(function (count, b) {
      b.classList.toggle("is-filtered-out", !count);
      var h = b.previousElementSibling;
      h = h && /^H[1-6]$/.test(h.tagName) ? h : null;
      if (h) h.classList.toggle("is-filtered-out", !count);
      sections.push({ heading: h, block: b, count: count });
    });
    sortSections(sections);
    box.querySelectorAll("[data-kind]").forEach(function (btn) {
      btn.setAttribute("aria-pressed", String(btn.getAttribute("data-kind") === state.kind));
    });
    box.querySelectorAll("[data-tag]").forEach(function (btn) {
      btn.setAttribute("aria-pressed", String(state.tags.indexOf(btn.getAttribute("data-tag")) >= 0));
    });
    var empty = box.querySelector(".mf-empty");
    if (empty) empty.hidden = shown > 0;
    markLinks();
    // tell anything that lays the page out that what shows has changed
    document.dispatchEvent(new CustomEvent("marble-filter:change"));
  }

  // Sections with the most marbles showing come first (ties keep the note's order). Only the page's
  // order changes; the note is never touched.
  var order = null;
  function sortSections(sections) {
    // lily pads (lily-pads.js) do their own ordering: biggest pad closest to the profile
    if (!sections.length || document.querySelector(".lily-pads")) return;
    if (!order) {
      order = new Map(sections.map(function (s, i) { return [s.block, i]; }));
      var last = sections[sections.length - 1].block;
      order.anchor = last.nextSibling;
      order.parent = last.parentElement;
    }
    sections.slice().sort(function (a, b) {
      return b.count - a.count || order.get(a.block) - order.get(b.block);
    }).forEach(function (s) {
      if (s.heading) order.parent.insertBefore(s.heading, order.anchor);
      order.parent.insertBefore(s.block, order.anchor);
    });
  }

  function writeHash() {
    var parts = [];
    if (state.kind !== "all") parts.push(state.kind);
    state.tags.forEach(function (t) { parts.push("tag:" + t); });
    var hash = parts.length ? "#filter=" + parts.map(encodeURIComponent).join(",") : "";
    history.replaceState(null, "", location.pathname + location.search + hash);
  }

  // "#filter=discussion,tag:maps" → { kind, tags }
  function parseFilter(hash) {
    var m = /^#filter=(.*)$/.exec(hash || "");
    var out = { kind: "all", tags: [] };
    if (!m) return out;
    m[1].split(",").map(function (p) { try { return decodeURIComponent(p).toLowerCase(); } catch (e) { return ""; } }).forEach(function (p) {
      if (p.indexOf("tag:") === 0) out.tags.push(p.slice(4));
      else if (p === "all" || kinds.indexOf(p) >= 0) out.kind = p;
    });
    return out;
  }
  function same(a, b) {
    return a.kind === b.kind && a.tags.length === b.tags.length &&
      a.tags.every(function (t) { return b.tags.indexOf(t) >= 0; });
  }

  function readHash(scroll) {
    if (!/^#filter=/.test(location.hash)) return;
    state = parseFilter(location.hash);
    apply();
    if (scroll) box.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // Links on the page that set the filter (the interests in the bio, "discussion posts", ...):
  // the one that matches what's showing is marked current, and clicking it again shows everything.
  function markLinks() {
    document.querySelectorAll('a[href^="#filter="]').forEach(function (a) {
      if (same(parseFilter(a.getAttribute("href")), state) && (state.kind !== "all" || state.tags.length)) a.setAttribute("aria-current", "true");
      else a.removeAttribute("aria-current");
    });
  }
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#filter="]');
    if (!a || box.contains(a)) return;
    e.preventDefault();
    var wanted = parseFilter(a.getAttribute("href"));
    state = same(wanted, state) ? { kind: "all", tags: [] } : wanted;
    apply();
    writeHash();
    box.scrollIntoView({ behavior: "smooth", block: "nearest" });
  });

  box.addEventListener("click", function (e) {
    var more = e.target.closest(".mf-toggle");
    if (more) {
      var open = box.classList.toggle("is-showing-all-tags");
      more.setAttribute("aria-expanded", String(open));
      more.textContent = open ? "fewer" : "+ " + box.querySelectorAll(".mf-more-tag").length + " more";
      document.dispatchEvent(new CustomEvent("marble-filter:change"));
      return;
    }
    var k = e.target.closest("[data-kind]");
    var t = e.target.closest("[data-tag]");
    if (k) state.kind = k.getAttribute("data-kind");
    else if (t) {
      var name = t.getAttribute("data-tag"), i = state.tags.indexOf(name);
      if (i < 0) state.tags.push(name); else state.tags.splice(i, 1);
    } else return;
    apply();
    writeHash();
  });
  addEventListener("hashchange", function () { readHash(true); });

  fetch("/graph.json")
    .then(function (r) { return r.ok ? r.json() : { links: [], nodes: [] }; })
    .catch(function () { return { links: [], nodes: [] }; })
    .then(function (g) {
      var names = {};
      (g.nodes || []).forEach(function (n) {
        if (n.type === "tag") names[n.id] = String(n.title || n.id).replace(/^#/, "").toLowerCase();
      });
      (g.links || []).forEach(function (l) {
        var s = typeof l.source === "object" ? l.source.id : l.source;
        var t = typeof l.target === "object" ? l.target.id : l.target;
        var page = names[t] ? s : names[s] ? t : null;
        var tag = names[t] || names[s];
        if (!page || !tag) return;
        page = norm(page);
        (tagsOf[page] = tagsOf[page] || []).push(tag);
      });
      build();
      apply();
      readHash(!!location.hash);
    });
})();
