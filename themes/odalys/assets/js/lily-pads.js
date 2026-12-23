// Lily pads (odalys theme): on a page with a ::: profile block, each section (its heading and its
// marbles) floats on a lily pad, drawn as a dashed outline, and the pads gather round the profile.
//
// - A pad's shape is a slightly uneven circle with a notch, seeded from its heading, so each pad
//   has its own shape and keeps it on every visit.
// - The marbles sit across the pad in curved rows; a pad is as big as its marbles need.
// - Pads are placed biggest first, as close to the profile as they fit without touching. On a
//   narrow screen they gather below it.
// - Entering a pad sends a ripple out from its outline (water.js); hovering keeps a gentle pulse.
// - Filtering (marble-filter.js) hides empty pads, resizes the rest and gathers them again.
//
// Without script the page is a plain column: headings, then marbles. Only positions change here;
// the page's reading order stays the note's.
(function () {
  "use strict";
  var main = document.querySelector(".site-main");
  var profile = main && main.querySelector(":scope > section.profile");
  if (!profile) return;

  // sizes (CSS pixels); the marble sizes match main.css (.lily-pads .room-object)
  var GAP = 14;            // between marbles in a row, and between rows
  var PAD_IN = 26;         // space inside the outline
  var PAD_GAP = 26;        // space between pads, and around the profile
  var EDGE = 18;           // space from the screen's edges
  var NOTCH = 0.16;        // half-width of the notch, in radians
  var SIDE_REACH = 1.0;    // how far round to the sides pads may curve, in radians from straight down

  var ROUND = 2;           // pad shape: 2 = an ellipse, higher = squarer (4 is a rounded square)
  // On phones a pad can't grow wider than the screen, so a pad with many marbles, kept an
  // ellipse, grows into a long surfboard. Each pad starts as an ellipse and squares off only
  // as far as it takes to stay under TALL times as tall as it is wide.
  var NARROW_ROUNDS = [2, 2.5, 3, 3.5];
  var TALL = 1.5;
  var narrowNow = false;

  var filter = main.querySelector(":scope > section.marble-filter");
  var field, center, pads = [];

  // ---------- small helpers ----------
  function seeded(text) {
    var h = 2166136261;
    for (var i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
    return function () {
      h = (h + 0x6d2b79f5) | 0;
      var t = Math.imul(h ^ (h >>> 15), 1 | h);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function visible(el) { return !el.classList.contains("is-filtered-out"); }

  // ---------- build: wrap each section in a pad ----------
  function build() {
    field = document.createElement("div");
    field.className = "lily-pads";
    center = document.createElement("div");
    center.className = "lily-center";
    main.insertBefore(field, profile);
    field.appendChild(center);
    center.appendChild(profile);
    if (filter) center.appendChild(filter);

    var kids = Array.prototype.slice.call(main.children);
    var cur = null;
    kids.forEach(function (ch) {
      if (ch === field) return;
      if (/^H[1-6]$/.test(ch.tagName)) {
        cur = document.createElement("div");
        cur.className = "lily-pad";
        var id = "lp" + pads.length;
        cur.innerHTML =
          '<svg class="lily-pad__art" aria-hidden="true"><defs>' +
            '<radialGradient id="' + id + '-leaf" cx="46%" cy="42%" r="62%"><stop offset="0" class="lp-light"/><stop offset="0.75" class="lp-mid"/><stop offset="1" class="lp-dark"/></radialGradient>' +
            '<linearGradient id="' + id + '-sheen" x1="0" y1="0" x2="0.9" y2="1"><stop offset="0" class="lp-sheen"/><stop offset="0.55" class="lp-sheen" stop-opacity="0"/></linearGradient>' +
            '<filter id="' + id + '-blur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9"/></filter>' +
          '</defs>' +
          '<path class="lily-pad__shadow" filter="url(#' + id + '-blur)"/>' +
          '<path class="lily-pad__leaf" fill="url(#' + id + '-leaf)"/>' +
          '<path class="lily-pad__sheen" fill="url(#' + id + '-sheen)"/>' +
          '<path class="lily-pad__veins"/>' +
          '<path class="lily-pad__rim"/>' +
          '</svg>';
        field.appendChild(cur);
        cur.appendChild(ch);
        var rand = seeded(ch.textContent.trim());
        pads.push({
          el: cur, heading: ch,
          // the notch sits on a diagonal, where the rows of marbles leave room
          shape: { a: [rand(), rand(), rand()].map(function (r) { return r * Math.PI * 2; }), wob: 0.025 + rand() * 0.03, notch: (Math.floor(rand() * 4) + 0.5) * (Math.PI / 2) + (rand() - 0.5) * 0.3 },
        });
        return;
      }
      if (cur && ch.querySelector && ch.querySelector(".room-object, .fp-marble")) cur.appendChild(ch);
      else cur = null;
    });
  }

  // the outline's radius (as a share of the pad's size) at angle t
  function wobble(shape, t) {
    var a = shape.a;
    return 1 + shape.wob * (Math.sin(2 * t + a[0]) + 0.7 * Math.sin(3 * t + a[1]) + 0.4 * Math.sin(5 * t + a[2]));
  }
  // points round the outline, as [x, y] relative to the pad's centre
  function outline(pad, rx, ry, step) {
    var pts = [], n = pad.shape.notch, e = 2 / pad.round;
    for (var t = 0; t < Math.PI * 2; t += step) {
      var d = Math.atan2(Math.sin(t - n), Math.cos(t - n));
      // the notch: a V cut in toward the middle, a little under a third of the way
      var depth = Math.abs(d) < NOTCH ? 1 - 0.3 * (1 - Math.abs(d) / NOTCH) : 1;
      var c = Math.cos(t), sn = Math.sin(t), k = depth * wobble(pad.shape, t);
      pts.push([Math.sign(c) * Math.pow(Math.abs(c), e) * rx * k, Math.sign(sn) * Math.pow(Math.abs(sn), e) * ry * k]);
    }
    return pts;
  }

  // veins: gentle curves from the middle out toward the edge, leaving the notch clear
  function veins(pad, w, h) {
    var rand = seeded(pad.heading.textContent + "veins");
    var n = 11, d = "", e = 2 / pad.round;
    for (var i = 0; i < n; i++) {
      var t = pad.shape.notch + Math.PI / n + (i / n) * Math.PI * 2;
      var off = Math.atan2(Math.sin(t - pad.shape.notch), Math.cos(t - pad.shape.notch));
      if (Math.abs(off) < NOTCH * 1.6) continue;
      var c = Math.cos(t), sn = Math.sin(t), k = 0.9 * wobble(pad.shape, t);
      var ex = Math.sign(c) * Math.pow(Math.abs(c), e) * pad.rx * k, ey = Math.sign(sn) * Math.pow(Math.abs(sn), e) * pad.ry * k;
      var bend = (rand() - 0.5) * 0.35;
      var qx = ex * 0.5 - ey * bend, qy = ey * 0.5 + ex * bend;
      d += "M" + (w / 2).toFixed(1) + "," + (h / 2).toFixed(1) +
        "Q" + (w / 2 + qx).toFixed(1) + "," + (h / 2 + qy).toFixed(1) + " " + (w / 2 + ex).toFixed(1) + "," + (h / 2 + ey).toFixed(1);
    }
    return d;
  }

  // ---------- size one pad and place its marbles across it ----------
  function arrange(pad, maxRx) {
    var items = Array.prototype.filter.call(pad.el.querySelectorAll(".room-object, .fp-marble"), visible);
    pad.count = items.length;
    if (!items.length) return false;
    var hw = pad.heading.offsetWidth, hh = pad.heading.offsetHeight;
    var slotH = items.reduce(function (m, el) { return Math.max(m, el.offsetHeight); }, 0);
    var slotW = items.reduce(function (m, el) { return Math.max(m, el.offsetWidth); }, 0);

    // grow the pad until every marble fits in rows inside it (an ellipse once it can't get wider)
    function grow() {
      var rx = Math.min(maxRx, Math.max(130, Math.sqrt(items.length) * 95)), ry = rx;
      for (var tries = 0; tries < 200; tries++) {
        var plan = rows(items.length, rx, ry, hw, hh, slotW, slotH);
        if (plan) return { rx: rx, ry: ry, plan: plan };
        if (rx < maxRx) rx = Math.min(maxRx, rx + 10);
        ry += 10;
      }
      return null;
    }
    var fit = null;
    (narrowNow ? NARROW_ROUNDS : [2]).some(function (r) {
      ROUND = r;
      fit = grow();
      return fit && fit.ry <= TALL * fit.rx;
    });
    if (!fit) return false;
    pad.round = ROUND;
    var rx = fit.rx, ry = fit.ry, plan = fit.plan;
    pad.rx = rx + PAD_IN; pad.ry = ry + PAD_IN;
    var w = pad.rx * 2 * 1.08, h = pad.ry * 2 * 1.08;
    pad.w = w; pad.h = h;
    pad.el.style.width = w + "px";
    pad.el.style.height = h + "px";

    // heading at the top, marbles row by row, each row centred
    pad.heading.style.left = (w / 2 - hw / 2) + "px";
    pad.heading.style.top = (h / 2 + plan.headY - hh / 2) + "px";
    var i = 0;
    plan.rows.forEach(function (row) {
      var rowW = row.n * slotW + (row.n - 1) * GAP;
      for (var k = 0; k < row.n; k++, i++) {
        items[i].style.left = (w / 2 - rowW / 2 + k * (slotW + GAP)) + "px";
        items[i].style.top = (h / 2 + row.y - slotH / 2) + "px";
      }
    });

    // the outline, as an SVG path the size of the pad
    var pts = outline(pad, pad.rx, pad.ry, Math.PI / 90);
    var leaf = "M" + pts.map(function (p) { return (p[0] + w / 2).toFixed(1) + "," + (p[1] + h / 2).toFixed(1); }).join("L") + "Z";
    var svg = pad.el.querySelector(".lily-pad__art");
    svg.setAttribute("viewBox", "0 0 " + w.toFixed(1) + " " + h.toFixed(1));
    ["leaf", "sheen", "rim"].forEach(function (k) { svg.querySelector(".lily-pad__" + k).setAttribute("d", leaf); });
    var shadow = svg.querySelector(".lily-pad__shadow");
    shadow.setAttribute("d", leaf);
    shadow.setAttribute("transform", "translate(6 14)");
    svg.querySelector(".lily-pad__veins").setAttribute("d", veins(pad, w, h));
    return true;
  }

  // rows of marbles inside an ellipse (rx, ry): the heading first, then as many rows as needed,
  // stacked about the middle; each row as wide as the ellipse allows at its narrower edge
  function rows(n, rx, ry, hw, hh, slotW, slotH) {
    var heights = [hh];
    var count = Math.max(1, Math.ceil((2 * ry - hh) / (slotH + GAP)));
    for (var c = 1; c <= count; c++) {
      var total = hh + c * slotH + c * GAP;
      if (total > 2 * ry) break;
      var y = -total / 2, ok = true, plan = { rows: [], headY: y + hh / 2 };
      if (2 * halfWidth(rx, ry, y, y + hh) < hw) ok = false;
      y += hh + GAP;
      var left = n;
      for (var r = 0; r < c && ok; r++) {
        var fit = Math.floor((2 * halfWidth(rx, ry, y, y + slotH) + GAP) / (slotW + GAP));
        var take = Math.min(fit, Math.ceil(left / (c - r)));
        if (take < 1) { ok = false; break; }
        plan.rows.push({ y: y + slotH / 2, n: take });
        left -= take;
        y += slotH + GAP;
      }
      if (ok && left === 0) return plan;
    }
    return null;
  }
  function halfWidth(rx, ry, y0, y1) {
    var y = Math.max(Math.abs(y0), Math.abs(y1));
    if (y >= ry) return 0;
    return rx * Math.pow(1 - Math.pow(y / ry, ROUND), 1 / ROUND);
  }

  // ---------- gather the pads round the profile ----------
  function layout() {
    var W = field.clientWidth;
    var narrow = W < 760;
    field.classList.toggle("is-narrow", narrow);
    narrowNow = narrow;
    var maxRx = Math.max(110, W / 2 - EDGE - PAD_IN - 8);

    // Show every pad before measuring: a pad hidden by the last filter would measure its marbles
    // as zero-sized and lay them on top of each other. Empty pads are hidden again just below.
    pads.forEach(function (p) { p.el.classList.remove("is-filtered-out"); });
    var shown = pads.filter(function (p) {
      var ok = arrange(p, maxRx);
      p.el.classList.toggle("is-filtered-out", !ok);
      return ok;
    }).sort(function (a, b) { return b.count - a.count; });

    // the profile block in the middle (its own size), as a rectangle the pads keep clear of
    var cw = center.offsetWidth, ch = center.offsetHeight;
    var C = { x: W / 2, y: 0 };
    var keep = [{ x: C.x - cw / 2 - PAD_GAP, y: C.y - ch / 2 - PAD_GAP, w: cw + 2 * PAD_GAP, h: ch + 2 * PAD_GAP }];
    var placed = [];

    // below everything placed so far (phones, and any pad that doesn't fit round the profile)
    var floor = C.y + ch / 2 + PAD_GAP;
    function stack(p, R) {
      var y = Math.max.apply(null, [floor].concat(placed.map(function (q) { return q.y + q.p.h / 2 + PAD_GAP; }))) + p.h / 2;
      placed.push({ x: W / 2, y: y, R: R, p: p });
    }

    // Pads rising up beside the profile look right in pairs (one each side); a lone one looks
    // lopsided. So place once, and if an odd number rose, place again with the smallest of them
    // kept below the profile.
    var rises = function (q) { return q.y - q.p.h / 2 < floor; };
    var low = [];
    function place() {
      placed.length = 0;
      shown.forEach(function (p) {
        var R = Math.max(p.w, p.h) / 2, best = null;
        if (narrow) { stack(p, R); return; }
        // every free spot below and beside the profile, on a 12px grid; the pad takes the one
        // closest to the middle just under the profile, so pads settle side by side where there's
        // room and curve up the sides at most SIDE_REACH from straight down
        var A = { x: C.x, y: floor }, bestD = Infinity;
        for (var y = C.y; y < floor + 3000; y += 12) {
          if (y - p.h / 2 > floor + 3000) break;
          if (low.indexOf(p) >= 0 && y - p.h / 2 < floor) continue;
          var dy = y - A.y;
          if (dy * dy >= bestD) break;            // only further from here on down
          for (var x = EDGE + p.w / 2; x <= W - EDGE - p.w / 2; x += 12) {
            var d = (x - A.x) * (x - A.x) + dy * dy;
            if (d >= bestD) continue;
            if (Math.atan2(Math.abs(x - C.x), y - C.y) > SIDE_REACH) continue;
            var box = { x: x - p.w / 2, y: y - p.h / 2, w: p.w, h: p.h };
            if (keep.some(function (k) { return clash(box, k); })) continue;
            if (placed.some(function (q) { return Math.hypot(q.x - x, q.y - y) < q.R + R + PAD_GAP; })) continue;
            best = { x: x, y: y, R: R, p: p }; bestD = d;
          }
        }
        if (best) placed.push(best); else stack(p, R);
      });
    }
    // When every pad showing fits in one row under the profile (often, after filtering), lay them
    // out as one centred row: biggest in the middle, the others alternating either side, the
    // middle dipping a little lower, like a smile.
    function oneRow() {
      var total = shown.reduce(function (n, p) { return n + p.w; }, 0) + PAD_GAP * (shown.length - 1);
      if (narrow || shown.length < 2 || total > W - 2 * EDGE) return false;
      var order = [];
      shown.forEach(function (p, i) { if (i % 2) order.push(p); else order.unshift(p); });
      if (shown.length % 2 === 0) order.reverse();
      var x = W / 2 - total / 2, mid = (order.length - 1) / 2;
      placed.length = 0;
      order.forEach(function (p, i) {
        var dip = 28 * (1 - Math.min(1, Math.abs(i - mid) / Math.max(1, mid)));
        placed.push({ x: x + p.w / 2, y: floor + dip + p.h / 2, R: Math.max(p.w, p.h) / 2, p: p });
        x += p.w + PAD_GAP;
      });
      return true;
    }
    if (oneRow()) shown = [];
    else place();
    for (var tries = 0; tries < shown.length; tries++) {
      var risen = placed.filter(rises);
      if (risen.length % 2 === 0) break;
      low.push(risen[risen.length - 1].p);
      place();
    }

    // centre the pads as a group under the profile, as far as they can go without touching it
    if (!narrow && placed.length) {
      var minX = Math.min.apply(null, placed.map(function (q) { return q.x - q.p.w / 2; }));
      var maxX = Math.max.apply(null, placed.map(function (q) { return q.x + q.p.w / 2; }));
      var want = W / 2 - (minX + maxX) / 2;
      want = Math.max(EDGE - minX, Math.min(W - EDGE - maxX, want));
      [1, 0.75, 0.5, 0.25, 0].some(function (f) {
        var dx = want * f;
        var ok = placed.every(function (q) {
          var box = { x: q.x + dx - q.p.w / 2, y: q.y - q.p.h / 2, w: q.p.w, h: q.p.h };
          return !keep.some(function (k) { return clash(box, k); });
        });
        if (ok) placed.forEach(function (q) { q.x += dx; });
        return ok;
      });
    }

    // shift everything so the highest thing sits at the top of the field
    var top = Math.min(C.y - ch / 2, Math.min.apply(null, placed.map(function (q) { return q.y - q.p.h / 2; }).concat([Infinity])));
    var bottom = Math.max(C.y + ch / 2, Math.max.apply(null, placed.map(function (q) { return q.y + q.p.h / 2; }).concat([-Infinity])));
    var dy = EDGE - top;
    center.style.left = (C.x - cw / 2) + "px";
    center.style.top = (C.y - ch / 2 + dy) + "px";
    placed.forEach(function (q) {
      q.p.el.style.left = (q.x - q.p.w / 2) + "px";
      q.p.el.style.top = (q.y - q.p.h / 2 + dy) + "px";
    });
    field.style.height = (bottom - top + EDGE * 2) + "px";
  }
  function clash(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  // ---------- ripples from the pad's outline ----------
  function ripple(pad, strength) {
    if (!window.bloobWater || !pad.rx) return;
    var r = pad.el.getBoundingClientRect();
    var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    var step = 8 / Math.max(pad.rx, pad.ry);
    window.bloobWater.ripple(outline(pad, pad.rx, pad.ry, step).map(function (p) { return [cx + p[0], cy + p[1]]; }), strength);
  }
  function listen() {
    pads.forEach(function (pad) {
      var timer = null;
      pad.el.addEventListener("pointerenter", function (e) {
        if (e.pointerType !== "mouse") return;
        ripple(pad, 1);
        clearInterval(timer);
        timer = setInterval(function () { ripple(pad, 0.5); }, 1800);
      });
      pad.el.addEventListener("pointerleave", function () { clearInterval(timer); timer = null; });
      pad.el.addEventListener("pointerdown", function (e) { if (e.pointerType !== "mouse") ripple(pad, 1.2); });
    });
  }

  build();
  if (!pads.length) return;
  main.classList.add("has-lily-pads");
  listen();
  var queued = 0;
  function soon() { clearTimeout(queued); queued = setTimeout(layout, 60); }
  addEventListener("resize", soon);
  document.addEventListener("marble-filter:change", soon);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(soon);
  addEventListener("load", soon);
  layout();
})();
