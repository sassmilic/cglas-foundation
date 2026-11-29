/* Small live tiles for Carrier Bag → Process, all from pattern.frag:
     data-heartbeat="off"     the shapes mutating, with no heartbeat (crisp, nothing else moves)
     data-heartbeat="on"      the same, with the heartbeat (melt, glow, ring, sway)
     data-heartbeat="colour"  with the heartbeat, black and white replaced by two random RGB colours
     data-heartbeat="whole"   a still: every shape drawn whole, untiled, in the window data-window="x y w h";
                              the triangle outlined, a white cast over what lies outside it
   Canvases with the same data-engine share one set of changing numbers, so the
   "off" and "on" tiles change in step and the heartbeat is the only difference.

   The mutations are a port of the build animation's endless phase (animate.js:
   targetFor, updateLive): every 2.2 s two to four of the shapes' numbers glide
   to new values over 1.4 s; a third of the time a number goes back home; positions
   move up to 6 units, sizes 0.5x-1.6x (at most 3 units), a triangle's corner a
   little. No zooming: each tile keeps pattern.frag's view of 2 x 2 tiles.
   Uses createRenderer, wrapShadertoy and fetchShader from renderer.js. */
(function () {
  var canvases = [].slice.call(document.querySelectorAll("canvas[data-heartbeat]"));
  if (!canvases.length) return;
  var BASE = document.currentScript.src;
  var MAX_DPR = 1.5;
  var MUTATE_EVERY = 2.2, MUTATE_DUR = 1.4, HOME = 0.35, MOVE = 6, TRI_MOVE = 1.5, TRI_EDGE = 9.5;
  var NUM = /(?<![\w.])(\d+\.\d*|\.\d+|\d+)(?![\w.])/g;

  // ---- the program: every number in a shape call becomes V[k] ----
  function template(src) {
    var meta = [], orig = [];
    var out = src.split("\n").map(function (line) {
      if (!/^\s*(add|cut)\(/.test(line)) return line;
      var shape = (line.match(/\b(circle|rect|tri)\(/) || [])[1];
      var j = 0;
      return line.replace(NUM, function (n, _g, at) {
        if (/melt \/ $/.test(line.slice(0, at))) return n;   // the ring's heartbeat stays a constant
        meta.push({ shape: shape, j: j++ });
        orig.push(Number(n));
        return "V[" + (orig.length - 1) + "]";
      });
    }).join("\n");
    return { src: "uniform float V[" + orig.length + "];\nuniform vec4 C0, C1;\n" + out, meta: meta, orig: orig };
  }
  function swap(src, re, by) {
    if (!re.test(src)) throw new Error("heartbeat.js: pattern.frag no longer has " + re);
    return src.replace(re, by);
  }
  function variant(src, kind) {
    if (kind === "off" || kind === "whole") {
      src = swap(src, /melt = \(.*?\) \* exp\(.*?\);/, "melt = 0.;");              // no melting
      src = swap(src, / \+ melt \/ 5\./, "");                                      // the ring doesn't swell
      src = swap(src, /16\. \+ \.4 \* sin\(iTime \* \.5\)/, "16.");                 // the seam doesn't sway
      src = swap(src, /o = vec4\(.*\);/, "o = vec4(vec3(clamp(.5 - D / max(fwidth(D), 1e-6), 0., 1.)), 1);");   // no glow
    }
    if (kind === "whole") {
      // every shape drawn whole, not tiled: a plain window onto the plane (WIN: x, y, width, height),
      // the triangle outlined, and a white cast over everything outside it (the part that is cut away)
      src = swap(src, /p = abs\(mod\(.*\);/, "p = WIN.xy + u / iResolution.xy * WIN.zw;");
      src = swap(src, /\n\s*p = min\(p, .*\);/, "");
      src = swap(src, /o = vec4\(.*\);/,
        "float a_ = clamp(.5 - D / max(fwidth(D), 1e-6), 0., 1.);\n" +
        "    float t_ = max(max(-p.x, -p.y), (p.x + p.y - 16.) * .7071);   // distance to the triangle's edge (inside < 0)\n" +
        "    vec3 c_ = mix(vec3(a_), vec3(1.), t_ > 0. ? .25 : 0.);\n" +
        "    c_ = mix(c_, vec3(1., .08, .58), clamp(1.6 - abs(t_) / fwidth(t_), 0., 1.));\n" +
        "    o = vec4(c_, 1);");
      src = "uniform vec4 WIN;\n" + src;
    } else if (kind === "colour") {
      src = swap(src, /o = vec4\(vec3\((.*)\), 1\);/, "float g_ = $1; o = vec4(mix(C0.rgb, C1.rgb, g_), 1.);");
    }
    return wrapShadertoy(src);
  }

  // ---- the changing numbers ----
  function makeEngine(seed, T, colour) {
    function rand() {                              // mulberry32, as in animate.js
      seed = (seed + 0x6D2B79F5) >>> 0;
      var t = seed;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    var between = function (a, b) { return a + (b - a) * rand(); };
    var round2 = function (v) { return Math.round(v * 100) / 100; };
    var smooth = function (a, b, x) { var t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
    var n = T.orig.length;
    // the shapes' numbers, then (for the colour tiles) two RGB colours
    var values = T.orig.concat(colour ? [rand(), rand(), rand(), rand(), rand(), rand()] : []);
    var tweens = [], next = 0;

    function targetFor(k) {
      var o = T.orig[k], m = T.meta[k];
      if (rand() < HOME) return o;
      if (m.shape === "tri") {
        if (m.j === 0) return Math.min(o + between(-TRI_MOVE, TRI_MOVE), TRI_EDGE - 0.5);   // the corner's x
      } else if (m.j < 2) return o + between(-MOVE, MOVE);                              // position
      return Math.max(0.1, Math.min(Math.max(o * between(0.5, 1.6), o - 3), o + 3));     // size
    }
    function apply(c) {
      tweens.forEach(function (tw) {
        if (tw.start <= c) values[tw.k] = tw.from + (tw.to - tw.from) * smooth(tw.start, tw.start + tw.dur, c);
      });
    }
    function update(clock) {
      while (clock >= next) {
        apply(next);
        var busy = {};
        tweens.forEach(function (tw) { if (tw.start + tw.dur > next) busy[tw.k] = true; });
        var keys = [];
        for (var k = 0; k < n; k++) if (!busy[k]) keys.push(k);
        var glide = function (k, to) { tweens.push({ k: k, from: values[k], to: to, start: next, dur: MUTATE_DUR }); };
        for (var c = 2 + Math.floor(rand() * 3); c > 0 && keys.length; c--) {
          var key = keys.splice(Math.floor(rand() * keys.length), 1)[0];
          glide(key, round2(targetFor(key)));
        }
        if (colour) for (var i = n; i < n + 6; i++) glide(i, rand());   // new colours at every change
        next += MUTATE_EVERY;
        tweens = tweens.filter(function (tw) { return next < tw.start + tw.dur + MUTATE_EVERY; });
      }
      apply(clock);
    }
    return {
      update: update,
      uniforms: function () {
        var u = { V: values.slice(0, n) };
        if (colour) { u.C0 = values.slice(n, n + 3).concat(1); u.C1 = values.slice(n + 3, n + 6).concat(1); }
        return u;
      }
    };
  }

  // ---- drawing: one clock, only the tiles on screen ----
  var t0 = null, looping = false, views = [];
  var clock = function () { return t0 === null ? 0 : (performance.now() - t0) / 1000; };

  function draw(v, c) {
    var u = v.engine.uniforms();
    u.iTime = v.still ? 0 : c;
    if (v.extra) for (var k in v.extra) u[k] = v.extra[k];
    v.r.draw(u);
  }
  function frame() {
    var c = clock(), engines = [], any = false;
    views.forEach(function (v) {
      if (!v.visible || v.still) return;
      if (engines.indexOf(v.engine) < 0) { v.engine.update(c); engines.push(v.engine); }
      draw(v, c);
      any = true;
    });
    looping = any;
    if (any) requestAnimationFrame(frame);
  }
  function loop() { if (!looping) { looping = true; requestAnimationFrame(frame); } }

  function size(v) {
    var w = v.canvas.clientWidth;
    if (!w) return;
    var px = Math.round(w * Math.min(window.devicePixelRatio || 1, MAX_DPR));
    if (v.canvas.width === px) return;
    v.canvas.width = px;
    v.canvas.height = Math.round(px * v.canvas.clientHeight / w);
    v.engine.update(clock());
    draw(v, clock());
  }

  fetchShader(new URL("pattern.frag", BASE).href).then(function (src) {
    var T = template(src), engines = {}, seeds = 0;
    canvases.forEach(function (canvas) {
      var kind = canvas.dataset.heartbeat;
      var name = canvas.dataset.engine || "e" + seeds;
      if (!engines[name]) engines[name] = makeEngine(1013 + 7919 * seeds++, T, kind === "colour");
      var v = { canvas: canvas, r: createRenderer(canvas), engine: engines[name], visible: false };
      var err = v.r.load(variant(T.src, kind));
      v.still = kind === "whole";
      if (v.still) {
        var win = canvas.dataset.window.split(/\s+/).map(Number);   // x y width height, in grid units
        canvas.style.aspectRatio = win[2] + " / " + win[3];
        v.extra = { WIN: win };
        v.engine = { update: function () {}, uniforms: function () { return { V: T.orig.slice() }; } };
      }
      if (err) { console.error("heartbeat.js (" + kind + "): " + err); return; }
      views.push(v);
      new ResizeObserver(function () { requestAnimationFrame(function () { size(v); }); }).observe(canvas);
      new IntersectionObserver(function (entries) {
        v.visible = entries[0].isIntersecting;
        if (v.visible) {
          if (v.still) { size(v); draw(v, 0); return; }
          if (t0 === null) t0 = performance.now();   // the clock starts the first time a tile is seen
          size(v); draw(v, clock()); loop();
        }
      }).observe(canvas);
    });
  }).catch(function (e) { console.error(e); });
})();
