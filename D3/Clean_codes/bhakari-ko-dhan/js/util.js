/* ─────────────────────────────────────────────────────────────
   util.js — maths, canvas plumbing, and the scene coordinate map
   ───────────────────────────────────────────────────────────── */
(function (root) {
  'use strict';

  const U = root.U = {};

  /* ── maths ─────────────────────────────────────────────── */
  U.clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  U.lerp = (a, b, t) => a + (b - a) * t;
  U.rand = (a, b) => a + Math.random() * (b - a);
  U.randInt = (a, b) => Math.floor(U.rand(a, b + 1));
  U.pick = arr => arr[(Math.random() * arr.length) | 0];
  U.TAU = Math.PI * 2;

  // frame-rate independent approach — "move `t` of the way there each 60th"
  U.approach = (cur, target, t, dt) => cur + (target - cur) * (1 - Math.pow(1 - t, dt * 60));

  U.smoothstep = (e0, e1, x) => {
    const t = U.clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  };

  /* ── high-dpi canvas ───────────────────────────────────── */
  U.fitCanvas = function (cv) {
    const dpr = Math.min(root.devicePixelRatio || 1, 2);
    const w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== (w * dpr | 0) || cv.height !== (h * dpr | 0)) {
      cv.width = w * dpr | 0;
      cv.height = h * dpr | 0;
    }
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  };

  /* ── scene map ─────────────────────────────────────────────
     The backdrop is a 1920×1080 painting shown with object-fit:cover.
     Everything interesting in the artwork is addressed in those
     original pixel coordinates and projected to the screen here, so
     the granary, the baskets and the blank scroll stay put at every
     window shape.
     ───────────────────────────────────────────────────────── */
  const SW = 1920, SH = 1080;
  const map = U.scene = { scale: 1, ox: 0, oy: 0, w: SW, h: SH };

  U.measureScene = function () {
    const vw = root.innerWidth, vh = root.innerHeight;
    const s = Math.max(vw / SW, vh / SH);   // cover
    map.scale = s;
    map.ox = (vw - SW * s) / 2;
    map.oy = (vh - SH * s) / 2;
    map.vw = vw; map.vh = vh;
    return map;
  };

  U.sx = x => map.ox + x * map.scale;
  U.sy = y => map.oy + y * map.scale;
  U.ss = n => n * map.scale;                // scalar length
  U.sPt = (x, y) => ({ x: U.sx(x), y: U.sy(y) });
  U.sRect = (x, y, w, h) => ({
    x: U.sx(x), y: U.sy(y), w: U.ss(w), h: U.ss(h)
  });

  /* Landmarks measured off the artwork, in 1920×1080 space. */
  U.LM = {
    bhakariMouth: { x: 960, y: 150 },                 // the granary's open top
    bhakariBody:  { x: 640, y: 96, w: 655, h: 600 },
    plaque:       { x: 496, y: 676, w: 946, h: 362 }, // the blank scroll on the floor
    groundY: 1010,
    catchBasket:  { x: 118, y: 700, r: 150 },         // basket at lower-left
    perches: [
      { x: 62, y: 300 }, { x: 152, y: 288 }, { x: 246, y: 302 }, { x: 120, y: 432 },
      { x: 700, y: 104 }, { x: 838, y: 78 }, { x: 1002, y: 74 }, { x: 1148, y: 98 },
      { x: 1560, y: 300 }, { x: 1664, y: 286 }, { x: 1770, y: 302 },
      { x: 1300, y: 424 }, { x: 300, y: 588 }, { x: 92, y: 560 },
      { x: 604, y: 936 }, { x: 764, y: 986 }, { x: 1512, y: 902 }
    ]
  };

  /* ── misc ──────────────────────────────────────────────── */
  U.prefersReduced = root.matchMedia('(prefers-reduced-motion: reduce)').matches;

  U.on = (el, ev, fn, opt) => el.addEventListener(ev, fn, opt);
  U.$ = sel => document.querySelector(sel);

  // A tiny event bus so the four systems can nudge each other without
  // holding references to one another.
  const subs = {};
  U.emit = (name, data) => (subs[name] || []).forEach(fn => fn(data));
  U.bus = (name, fn) => ((subs[name] || (subs[name] = [])).push(fn), fn);

})(window);
