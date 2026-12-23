// Water behind the haus: moving the cursor over a marble leaves a wake of ripples on the background.
//
// How: a height field on a coarse grid (about one cell per 4 CSS pixels), stepped with the classic
// wave rule (each cell moves toward the average of its neighbours, minus where it was, a little
// damped). Its slopes go to a small texture; a WebGL shader draws glints and soft shade from them
// over the theme's own background, lit from the theme's light (top right). Nothing is drawn while
// the water is calm, and the loop sleeps until the next touch.
//
// Off when the visitor asks for reduced motion, and quietly absent without WebGL: the background
// is then exactly the theme's.
(function () {
  "use strict";
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  var world = document.querySelector(".world");
  if (!world) return;

  var MARBLES = ".room-object--marble, .fp-marble, .marble-ball, .bloob-object--marble";
  var CELL = 4;            // CSS pixels per simulation cell
  var DAMPING = 0.992;     // how long ripples last (closer to 1 = longer)
  var WAVE_SPEED = 0.12;   // how fast ripples spread: 0.5 = fastest (the old speed), 0.12 = about half; keep ≤ 0.5
  var CALM = 0.02;         // below this the water counts as still and the loop sleeps

  var canvas = document.createElement("canvas");
  canvas.className = "world__water";
  canvas.setAttribute("aria-hidden", "true");
  var gl = canvas.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: false });
  if (!gl) return;
  world.insertBefore(canvas, world.querySelector(".world__grain"));

  // ---------- the shader: slopes in, light out ----------
  var vs = "attribute vec2 p; varying vec2 uv; void main(){ uv = p * 0.5 + 0.5; uv.y = 1.0 - uv.y; gl_Position = vec4(p, 0.0, 1.0); }";
  var fs = [
    "precision mediump float;",
    "varying vec2 uv;",
    "uniform sampler2D slopes;",
    "uniform vec3 light;",       // direction toward the light
    "uniform vec3 glint;",       // colour of the highlights
    "uniform vec3 shade;",       // colour of the troughs
    "void main(){",
    "  vec2 s = (texture2D(slopes, uv).rg - 0.5) * 2.0;",
    "  vec3 n = normalize(vec3(-s.x, -s.y, 0.5));",
    "  float diff = dot(n, light) - light.z;",                       // brighter or darker than flat water
    "  float spec = pow(max(dot(reflect(-light, n), vec3(0.0, 0.0, 1.0)), 0.0), 90.0);",
    "  float up = clamp(diff * 1.2, 0.0, 1.0) * 0.22 + spec * 0.5;",
    "  float down = clamp(-diff * 1.2, 0.0, 1.0) * 0.12;",
    "  float a = clamp(up + down, 0.0, 0.6);",
    "  vec3 c = (glint * up + shade * down);",                       // premultiplied
    "  gl_FragColor = vec4(c, a);",
    "}",
  ].join("\n");

  function compile(type, src) {
    var sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null;
  }
  var prog = gl.createProgram();
  var v = compile(gl.VERTEX_SHADER, vs), f = compile(gl.FRAGMENT_SHADER, fs);
  if (!v || !f) { canvas.remove(); return; }
  gl.attachShader(prog, v);
  gl.attachShader(prog, f);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { canvas.remove(); return; }
  gl.useProgram(prog);

  var buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  var loc = gl.getAttribLocation(prog, "p");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  var tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

  var uLight = gl.getUniformLocation(prog, "light");
  var uGlint = gl.getUniformLocation(prog, "glint");
  var uShade = gl.getUniformLocation(prog, "shade");
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  // Day: white glints, blue-grey shade. Night: warm lamp glints, deep shade.
  function paintLight() {
    var html = document.documentElement;
    var sky = html.getAttribute("data-sky");
    var night = sky === "night" || (sky !== "day" && matchMedia("(prefers-color-scheme: dark)").matches);
    var l = [0.55, 0.55, 0.63]; // from the top right, like the theme's sun and lamp
    var len = Math.hypot(l[0], l[1], l[2]);
    gl.uniform3f(uLight, l[0] / len, l[1] / len, l[2] / len);
    if (night) { gl.uniform3f(uGlint, 1.0, 0.82, 0.6); gl.uniform3f(uShade, 0.02, 0.03, 0.08); }
    else { gl.uniform3f(uGlint, 1.0, 1.0, 1.0); gl.uniform3f(uShade, 0.18, 0.3, 0.42); }
  }
  paintLight();
  new MutationObserver(paintLight).observe(document.documentElement, { attributes: true, attributeFilter: ["data-sky"] });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", paintLight);

  // ---------- the water itself ----------
  var cols, rows, cur, prev, bytes;
  function size() {
    var w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    cols = Math.max(8, Math.ceil(w / CELL));
    rows = Math.max(8, Math.ceil(h / CELL));
    cur = new Float32Array(cols * rows);
    prev = new Float32Array(cols * rows);
    bytes = new Uint8Array(cols * rows * 2);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }
  size();
  var resizeQueued = 0;
  addEventListener("resize", function () { clearTimeout(resizeQueued); resizeQueued = setTimeout(size, 150); });

  // A soft round push into the water at (x, y) in CSS pixels.
  function drop(x, y, radius, strength) {
    var cx = x / CELL, cy = y / CELL, r = radius / CELL;
    var x0 = Math.max(1, Math.floor(cx - r)), x1 = Math.min(cols - 2, Math.ceil(cx + r));
    var y0 = Math.max(1, Math.floor(cy - r)), y1 = Math.min(rows - 2, Math.ceil(cy + r));
    for (var j = y0; j <= y1; j++) {
      for (var i = x0; i <= x1; i++) {
        var d = Math.hypot(i - cx, j - cy) / r;
        if (d < 1) cur[j * cols + i] -= strength * 0.5 * (1 + Math.cos(Math.PI * d));
      }
    }
    wake();
  }

  function step() {
    var energy = 0;
    for (var j = 1; j < rows - 1; j++) {
      for (var i = 1; i < cols - 1; i++) {
        var k = j * cols + i;
        var around = cur[k - 1] + cur[k + 1] + cur[k - cols] + cur[k + cols] - 4 * cur[k];
        var next = (2 * cur[k] - prev[k] + WAVE_SPEED * around) * DAMPING;
        prev[k] = next;
        energy += next < 0 ? -next : next;
      }
    }
    var t = cur; cur = prev; prev = t;
    return energy / (cols * rows);
  }

  function upload() {
    for (var j = 0; j < rows; j++) {
      for (var i = 0; i < cols; i++) {
        var k = j * cols + i;
        var dx = (i > 0 && i < cols - 1) ? cur[k + 1] - cur[k - 1] : 0;
        var dy = (j > 0 && j < rows - 1) ? cur[k + cols] - cur[k - cols] : 0;
        bytes[k * 2] = Math.max(0, Math.min(255, 128 + dx * 36));
        bytes[k * 2 + 1] = Math.max(0, Math.min(255, 128 + dy * 36));
      }
    }
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE_ALPHA, cols, rows, 0, gl.LUMINANCE_ALPHA, gl.UNSIGNED_BYTE, bytes);
  }

  var running = false;
  function frame() {
    // a hidden tab, or a peek open over the page: sleep (the next touch wakes it)
    if (document.hidden || document.documentElement.classList.contains("bh-peeking")) { running = false; return; }
    var energy = step();
    upload();
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (energy < CALM * 0.01) {
      cur.fill(0); prev.fill(0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      running = false;
      return;
    }
    requestAnimationFrame(frame);
  }
  function wake() {
    if (!running) { running = true; requestAnimationFrame(frame); }
  }
  document.addEventListener("visibilitychange", function () { if (!document.hidden) wake(); });

  // ---------- ripples from a shape (lily-pads.js) ----------
  // A ring of small pushes along an outline makes a ripple in that outline's shape.
  // points: [[x, y], ...] in viewport pixels.
  window.bloobWater = {
    ripple: function (points, strength) {
      var k = strength == null ? 1 : strength;
      for (var i = 0; i < points.length; i++) drop(points[i][0], points[i][1], 12, 0.22 * k);
    },
  };

  // ---------- touching the marbles ----------
  // On a page of lily pads the pads make the ripples, not the marbles.
  var last = null;
  function overMarble(e) {
    if (document.querySelector(".lily-pad")) return false;
    var t = e.target;
    return t && t.closest && t.closest(MARBLES);
  }
  addEventListener("pointermove", function (e) {
    if (e.pointerType !== "mouse" || !overMarble(e)) { last = null; return; }
    var x = e.clientX, y = e.clientY;
    if (last) {
      var dist = Math.hypot(x - last.x, y - last.y);
      var steps = Math.min(12, Math.ceil(dist / (CELL * 2)));
      var strength = Math.min(1.8, 0.4 + dist * 0.03);
      for (var s = 1; s <= steps; s++) {
        drop(last.x + (x - last.x) * s / steps, last.y + (y - last.y) * s / steps, 20, strength / steps * 1.5);
      }
    } else {
      drop(x, y, 26, 1.6); // a first touch: one rounder ring
    }
    last = { x: x, y: y };
  }, { passive: true });
  addEventListener("pointerdown", function (e) {
    if (overMarble(e)) drop(e.clientX, e.clientY, 28, 2.2);
  }, { passive: true });
})();
