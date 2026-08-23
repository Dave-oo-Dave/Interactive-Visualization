/* ─────────────────────────────────────────────────────────────
   chroma.js — pulls the green out of the dancing-cat clip live,
   in the browser, one shared key per frame.

   The clip is a flat, well-lit green screen, so a green-dominance
   key (how far green runs ahead of the brighter of red/blue) beats
   an RGB-distance key: it survives the shadows between the cats and
   the soft fur edges. Two soft thresholds give a feathered matte,
   and the spill pass pulls the green fringe out of the white fur.
   ───────────────────────────────────────────────────────────── */
(function (root) {
  'use strict';

  const KEY_IN = 26;    // green-dominance below this stays fully opaque
  const KEY_OUT = 88;   // above this is fully transparent
  const CROP_BOTTOM = 0.905;  // trims the editor watermark off the bottom
  const WORK_W = 300;
  const FPS = 30;

  const C = root.Chroma = { ready: false, w: 0, h: 0 };

  let video, work, wctx, out, octx, last = 0, started = false;

  // Normalised windows onto the keyed frame, measured off the matte
  // itself. The cats dance around inside the shot, so each window
  // carries a little slack rather than hugging the fur.
  C.CROPS = {
    pair:  { x: 0.26, y: 0.28, w: 0.60, h: 0.60 },
    left:  { x: 0.27, y: 0.29, w: 0.34, h: 0.55 },
    right: { x: 0.54, y: 0.36, w: 0.32, h: 0.52 }
  };

  C.init = function () {
    video = document.getElementById('catSrc');
    if (!video) return;
    video.addEventListener('loadedmetadata', size, { once: true });
    if (video.videoWidth) size();
  };

  function size() {
    const vw = video.videoWidth, vh = video.videoHeight * CROP_BOTTOM;
    C.w = WORK_W;
    C.h = Math.round(WORK_W * vh / vw);
    work = document.createElement('canvas'); work.width = C.w; work.height = C.h;
    wctx = work.getContext('2d', { willReadFrequently: true });
    out = document.createElement('canvas'); out.width = C.w; out.height = C.h;
    octx = out.getContext('2d');
    C.canvas = out;
    C.ready = true;
  }

  C.start = function () {
    if (!video || started) return;
    started = true;
    video.play().catch(() => { started = false; });
  };

  C.update = function (now) {
    if (!C.ready || video.readyState < 2 || video.paused) return;
    if (now - last < 1000 / FPS) return;
    last = now;

    wctx.drawImage(video,
      0, 0, video.videoWidth, video.videoHeight * CROP_BOTTOM,
      0, 0, C.w, C.h);

    const img = wctx.getImageData(0, 0, C.w, C.h);
    const d = img.data;
    const span = KEY_OUT - KEY_IN;

    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const dom = g - (r > b ? r : b);          // how green is it, really

      if (dom <= KEY_IN) continue;              // solid subject, leave alone
      if (dom >= KEY_OUT) { d[i + 3] = 0; continue; }

      let t = (dom - KEY_IN) / span;
      t = t * t * (3 - 2 * t);                  // smoothstep the edge
      d[i + 3] = 255 - (t * 255) | 0;

      // de-spill: cap green at the neutral of its neighbours so the
      // surviving fringe reads as fur, not lime.
      const cap = (r + b) * 0.5 + 8;
      if (g > cap) d[i + 1] = cap | 0;
    }

    wctx.putImageData(img, 0, 0);
    octx.clearRect(0, 0, C.w, C.h);
    octx.drawImage(work, 0, 0);
  };

  /* Draw one of the named crops into a destination context. */
  C.blit = function (ctx, cropName, dx, dy, dw, dh) {
    if (!C.ready) return false;
    const c = C.CROPS[cropName] || C.CROPS.pair;
    ctx.drawImage(out,
      c.x * C.w, c.y * C.h, c.w * C.w, c.h * C.h,
      dx, dy, dw, dh);
    return true;
  };

  C.aspect = function (cropName) {
    const c = C.CROPS[cropName] || C.CROPS.pair;
    return (c.w * C.w) / (c.h * C.h);
  };

})(window);
