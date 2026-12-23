// Light moving through the water: the shifting web of bright lines (caustics) that sunlight makes
// under a moving surface. Strongest near the top, fading with depth.
//
// How: a small fragment shader of a few warped sine waves; where two wave layers cancel, a thin
// bright line. Drawn at a third of the screen's resolution and scaled up (the softness suits it),
// about 30 times a second, and only while the tab is visible. Colour and strength come from the
// theme's --caustic-color and --caustic-strength, so day and night each have their own.
//
// Off for reduced motion and without WebGL: the background is then the theme's, rays included.
(function () {
  "use strict";
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  var world = document.querySelector(".world");
  if (!world) return;

  var SCALE = 1 / 3;   // drawing resolution, relative to CSS pixels
  var FPS = 30;
  var SPEED = 0.35;    // how fast the light moves

  var canvas = document.createElement("canvas");
  canvas.className = "world__caustics";
  canvas.setAttribute("aria-hidden", "true");
  var gl = canvas.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: false });
  if (!gl) return;
  // under the rays, the ripples and the grain; above the colours
  var rays = world.querySelector(".world__rays");
  world.insertBefore(canvas, rays || world.querySelector(".world__grain"));

  var vs = "attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }";
  var fs = [
    "precision mediump float;",
    "uniform vec2 res;",
    "uniform float t;",
    "uniform vec3 tint;",
    "uniform float strength;",
    "float web(vec2 p, float t){",
    "  vec2 q = p;",
    "  q.x += 0.9 * sin(p.y * 0.8 + t * 0.9);",
    "  q.y += 0.9 * sin(p.x * 0.7 - t * 0.7);",
    "  float a = sin(q.x * 1.3 + t) * sin(q.y * 1.1 - t * 0.8);",
    "  vec2 r = mat2(0.8, -0.6, 0.6, 0.8) * p * 1.4;",
    "  r.x += 0.8 * sin(r.y * 0.9 - t * 1.1);",
    "  r.y += 0.8 * sin(r.x * 1.1 + t * 0.6);",
    "  float b = sin(r.x + t * 0.6) * sin(r.y * 1.2 + t);",
    "  return pow(1.0 - clamp(abs(a + b) * 0.9, 0.0, 1.0), 6.0);",
    "}",
    "void main(){",
    "  vec2 uv = gl_FragCoord.xy / res;",
    "  vec2 p = gl_FragCoord.xy / res.y * 7.0;",
    "  float c = web(p, t) * 0.7 + web(p * 1.9 + 3.1, t * 1.3) * 0.3;",
    "  float depth = smoothstep(0.0, 1.0, uv.y);",             // 1 at the top (surface), 0 at the bottom
    "  float a = c * strength * (0.25 + 0.75 * depth);",
    "  gl_FragColor = vec4(tint * a, a);",
    "}",
  ].join("\n");

  function compile(type, src) {
    var sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null;
  }
  var v = compile(gl.VERTEX_SHADER, vs), f = compile(gl.FRAGMENT_SHADER, fs);
  if (!v || !f) { canvas.remove(); return; }
  var prog = gl.createProgram();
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
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  var uRes = gl.getUniformLocation(prog, "res");
  var uT = gl.getUniformLocation(prog, "t");
  var uTint = gl.getUniformLocation(prog, "tint");
  var uStrength = gl.getUniformLocation(prog, "strength");

  // The theme's colour for the light, read again when the sky changes.
  function readTheme() {
    var css = getComputedStyle(document.documentElement);
    var rgb = (css.getPropertyValue("--caustic-color") || "255, 255, 245").split(",").map(function (n) { return (parseFloat(n) || 255) / 255; });
    var k = parseFloat(css.getPropertyValue("--caustic-strength"));
    gl.uniform3f(uTint, rgb[0], rgb[1], rgb[2]);
    gl.uniform1f(uStrength, isNaN(k) ? 0.15 : k);
  }
  readTheme();
  new MutationObserver(readTheme).observe(document.documentElement, { attributes: true, attributeFilter: ["data-sky", "class"] });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", readTheme);

  function size() {
    canvas.width = Math.max(16, Math.round(innerWidth * SCALE));
    canvas.height = Math.max(16, Math.round(innerHeight * SCALE));
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(uRes, canvas.width, canvas.height);
  }
  size();
  var resizeQueued = 0;
  addEventListener("resize", function () { clearTimeout(resizeQueued); resizeQueued = setTimeout(size, 150); });

  var start = performance.now(), lastDraw = 0;
  // While a peek is open the light stops (the page behind is blurred, and blurring a moving
  // background is the costly part); it carries on from the same moment when the peek closes.
  var html = document.documentElement, paused = false, pausedAt = 0;
  function peeking() { return html.classList.contains("bh-peeking"); }
  new MutationObserver(function () {
    if (paused && !peeking()) {
      paused = false;
      start += performance.now() - pausedAt;
      requestAnimationFrame(frame);
    }
  }).observe(html, { attributes: true, attributeFilter: ["class"] });

  function frame(now) {
    if (peeking()) { paused = true; pausedAt = now; return; }
    requestAnimationFrame(frame); // the browser pauses this by itself in a hidden tab
    if (now - lastDraw < 1000 / FPS) return;
    lastDraw = now;
    gl.uniform1f(uT, (now - start) / 1000 * SPEED);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  requestAnimationFrame(frame);
})();
