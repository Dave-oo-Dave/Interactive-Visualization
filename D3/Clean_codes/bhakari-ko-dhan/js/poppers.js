/* ─────────────────────────────────────────────────────────────
   poppers.js — everything that keeps arriving uninvited.

   Framed pictures, baskets, glossary cards, shouted words, and the
   chroma-keyed cats. Each one bounces in, drifts, tilts on the beat —
   and the moment the nanglo comes near it, it takes off. That is the
   whole rule of the yard: nothing here waits around to be touched.
   ───────────────────────────────────────────────────────────── */
(function (root) {
  'use strict';

  const U = root.U;
  const P = root.Poppers = { intensity: 0, live: false };

  let host, items = [], nextAt = 0, catsOn = false;

  /* Words worth knowing before the tray gets heavy. */
  const WORDS = [
    ['नाङ्लो', 'nanglo', 'The flat bamboo tray in your hand. Toss with it; the wind does the sorting.'],
    ['धान', 'dhan', 'Unhusked rice — heavy, dense, and stubbornly indifferent to a breeze.'],
    ['भुस', 'bhus', 'Chaff. All surface, almost no weight, so it goes wherever the air is going.'],
    ['भकारी', 'bhakari', 'The tall woven granary a household measures its year by.'],
    ['बतास', 'batas', 'The breeze. No gust, no winnowing — you simply wait for it.'],
    ['डोको', 'doko', 'The carrying basket, hauled by a strap across the forehead.'],
    ['खलो', 'khalo', 'The threshing yard where the whole village ends up at harvest.'],
    ['तीज', 'Teej', 'The festival this song belongs to: red saris, drums, and singing in a circle.']
  ];

  const SHOUTS = [
    ['हावा चल्यो!', 'the wind picked up'],
    ['भुस उड्यो!', 'the chaff is gone'],
    ['धान भित्रियो!', 'grain in the granary'],
    ['नाङ्लो नाच्यो!', 'the tray is dancing'],
    ['शुभ तीज!', 'happy teej']
  ];

  P.init = function (el) {
    host = el;
    U.bus('pour', e => {
      spawn('shout');
      if (catsOn && Math.random() < 0.7) spawn('cat');
    });
    U.bus('beat', b => { if (b.downbeat) beatKick(); });
  };

  P.start = function () { P.live = true; nextAt = performance.now() + 1400; };
  P.enableCats = function () { catsOn = true; root.Chroma.start(); spawn('cat'); };

  /* ── spawning ──────────────────────────────────────────── */
  function weights() {
    const i = P.intensity;
    return [
      ['word', 3.0],
      ['basket', 1.6],
      ['frame-bhakari', 1.1],
      ['frame-ama', 1.0],
      ['shout', 0.7 + i * 1.4],
      ['cat', catsOn ? 1.4 + i * 2.2 : 0]
    ];
  }

  function pickKind() {
    const w = weights();
    let total = 0;
    for (const [, n] of w) total += n;
    let r = Math.random() * total;
    for (const [k, n] of w) { r -= n; if (r <= 0) return k; }
    return 'word';
  }

  /* Anything that lands under the nanglo is gone before you can look at
     it, so a spot has to earn its place: far from the tray first, then
     clear of the scoreboard scroll and of whatever is already on screen. */
  function freeSpot(w, h) {
    const vw = root.innerWidth, vh = root.innerHeight;
    const tray = root.Nanglo.tray;
    const pq = U.sRect(U.LM.plaque.x, U.LM.plaque.y, U.LM.plaque.w, U.LM.plaque.h);
    const clear = Math.max(w, h) * 0.5 + 210;
    let best = { x: 16, y: 78 }, bestScore = -Infinity;
    for (let i = 0; i < 26; i++) {
      const x = U.rand(16, Math.max(20, vw - w - 16));
      const y = U.rand(78, Math.max(90, vh - h - 90));
      const cx = x + w / 2, cy = y + h / 2;
      const fromTray = Math.hypot(cx - tray.x, cy - tray.y);
      let s = fromTray;
      if (fromTray < clear) s -= 1200;
      if (cx > pq.x && cx < pq.x + pq.w && cy > pq.y && cy < pq.y + pq.h) s -= 900;
      for (const it of items) s = Math.min(s, Math.hypot(cx - (it.x + it.w / 2), cy - (it.y + it.h / 2)) * 1.4);
      if (s > bestScore) { bestScore = s; best = { x, y }; }
      if (s > 340) break;
    }
    return best;
  }

  function spawn(kind) {
    if (!P.live || items.length > 9) return;
    kind = kind || pickKind();
    const built = build(kind);
    if (!built) return;
    const { el, w, h, life } = built;
    const at = freeSpot(w, h);
    if (!at) return;

    const it = {
      el, kind, w, h,
      x: at.x, y: at.y, vx: 0, vy: 0, rot: 0, vrot: 0, scale: 1,
      born: performance.now(), safeUntil: performance.now() + 850,
      life: life || U.rand(8200, 13500),
      phase: Math.random() * U.TAU, bobA: U.rand(4, 11), tilt: U.rand(-0.05, 0.05),
      state: 'in', canvas: built.canvas, crop: built.crop
    };
    items.push(it);
    host.appendChild(el);

    // the estimates above are guesses; text wraps and clamped fonts do
    // what they like, so take the real box and pull it back on-screen
    const box = el.getBoundingClientRect();
    if (box.width) { it.w = box.width; it.h = box.height; }
    it.x = U.clamp(it.x, 12, Math.max(12, root.innerWidth - it.w - 12));
    it.y = U.clamp(it.y, 70, Math.max(70, root.innerHeight - it.h - 26));
    place(it, performance.now());

    el.addEventListener('pointerenter', () => {
      if (performance.now() > it.safeUntil) flee(it);
    });
  }
  P.spawn = spawn;

  /* ── the shapes they take ──────────────────────────────── */
  function shell(cls) {
    const el = document.createElement('div');
    el.className = 'pop';
    const inner = document.createElement('div');
    inner.className = 'pop-in ' + cls;
    el.appendChild(inner);
    return { el, inner };
  }

  function build(kind) {
    const small = root.innerWidth < 720;

    if (kind === 'word') {
      const [dev, rom, gloss] = U.pick(WORDS);
      const { el, inner } = shell('pop-word');
      inner.innerHTML =
        '<div class="dev"></div><div class="rom"></div><div class="gloss"></div>';
      inner.querySelector('.dev').textContent = dev;
      inner.querySelector('.rom').textContent = rom;
      inner.querySelector('.gloss').textContent = gloss;
      return { el, w: small ? 190 : 230, h: small ? 130 : 145 };
    }

    if (kind === 'shout') {
      const [dev, rom] = U.pick(SHOUTS);
      const { el, inner } = shell('pop-shout');
      inner.innerHTML = '<span></span><small></small>';
      inner.querySelector('span').textContent = dev;
      inner.querySelector('small').textContent = rom;
      return { el, w: small ? 210 : 330, h: small ? 70 : 100, life: U.rand(2600, 3800) };
    }

    if (kind === 'basket') {
      const { el, inner } = shell('pop-cut');
      const w = small ? 96 : U.rand(120, 190) | 0;
      inner.innerHTML = '<img src="assets/basket_trim.png" alt="" style="width:' + w + 'px">';
      return { el, w, h: w * 500 / 420 };
    }

    if (kind === 'frame-bhakari') {
      const { el, inner } = shell('pop-frame');
      const w = small ? 108 : 150;
      inner.innerHTML = '<img src="assets/bhakari_trim.png" alt="" style="width:' + w +
        'px"><figcaption>भकारी · the granary</figcaption>';
      return { el, w: w + 18, h: w * 880 / 700 + 46 };
    }

    if (kind === 'frame-ama') {
      const { el, inner } = shell('pop-frame');
      const w = small ? 168 : 250;
      inner.innerHTML = '<img src="assets/ama.png" alt="" style="width:' + w +
        'px"><figcaption>आमा नाङ्लो चलाउँदै</figcaption>';
      return { el, w: w + 18, h: w * 1114 / 1411 + 46 };
    }

    if (kind === 'cat') {
      if (!root.Chroma.ready) return null;
      const crop = Math.random() < 0.45 ? 'pair' : (Math.random() < 0.5 ? 'left' : 'right');
      const { el, inner } = shell('pop-cat');
      const h = small ? 165 : U.rand(215, 300) | 0;
      const w = Math.round(h * root.Chroma.aspect(crop));
      const cvs = document.createElement('canvas');
      const dpr = Math.min(root.devicePixelRatio || 1, 2);
      cvs.width = w * dpr; cvs.height = h * dpr;
      cvs.style.width = w + 'px'; cvs.style.height = h + 'px';
      inner.appendChild(cvs);
      const disc = document.createElement('div');
      disc.className = 'disc';
      inner.appendChild(disc);
      return { el, w, h, canvas: cvs, crop, life: U.rand(7000, 12000) };
    }
    return null;
  }

  /* ── behaviour ─────────────────────────────────────────── */
  function flee(it) {
    if (it.state === 'gone') return;
    it.state = 'gone';
    const tray = root.Nanglo.tray;
    const cx = it.x + it.w / 2, cy = it.y + it.h / 2;
    let dx = cx - tray.x, dy = cy - tray.y;
    const d = Math.hypot(dx, dy) || 1;
    dx /= d; dy /= d;
    it.vx = dx * U.rand(680, 1200) + U.rand(-90, 90);
    it.vy = dy * U.rand(420, 800) - U.rand(260, 520);
    it.vrot = U.rand(-7, 7);
    it.el.style.pointerEvents = 'none';
    root.Nanglo.burst(cx, cy, 16, it.kind === 'cat' ? 'chaff' : 'grain');
  }

  function beatKick() {
    for (const it of items) if (it.state !== 'gone') it.kick = 1;
  }

  function place(it, now) {
    const bob = it.state === 'gone' ? 0
      : Math.sin(now / 900 + it.phase) * it.bobA;
    const sway = it.state === 'gone' ? 0
      : Math.sin(now / 1400 + it.phase * 1.7) * it.bobA * 0.5;
    const s = it.scale * (1 + (it.kick || 0) * 0.07);
    it.el.style.transform =
      'translate3d(' + (it.x + sway).toFixed(1) + 'px,' + (it.y + bob).toFixed(1) + 'px,0)' +
      ' rotate(' + (it.rot + it.tilt + (it.kick || 0) * 0.03).toFixed(3) + 'rad)' +
      ' scale(' + s.toFixed(3) + ')';
  }

  P.update = function (now, dt) {
    if (!P.live) return;

    if (now > nextAt) {
      spawn();
      const gap = U.lerp(4200, 1500, P.intensity);
      nextAt = now + U.rand(gap * 0.7, gap * 1.3);
    }

    const tray = root.Nanglo.tray;
    const beat = root.Beat;

    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      it.kick = Math.max(0, (it.kick || 0) - dt * 3.4);

      if (it.state === 'gone') {
        it.vy += 620 * dt;
        it.vx += root.Nanglo.wind * 0.5 * dt;
        it.x += it.vx * dt; it.y += it.vy * dt;
        it.rot += it.vrot * dt;
        it.scale = Math.max(0.2, it.scale - dt * 0.35);
        place(it, now);
        if (it.y > root.innerHeight + 320 || it.x < -520 || it.x > root.innerWidth + 520
            || now - it.born > 24000) {
          it.el.remove(); items.splice(i, 1);
        }
        continue;
      }

      // the nanglo's own reach — sturdier than waiting for pointerenter
      const cx = it.x + it.w / 2, cy = it.y + it.h / 2;
      const reach = Math.max(it.w, it.h) * 0.5 + 92;
      if (now > it.safeUntil && Math.hypot(cx - tray.x, cy - tray.y) < reach) {
        flee(it); continue;
      }

      if (now - it.born > it.life) {           // outstayed its welcome
        it.state = 'gone';
        it.vx = U.rand(-160, 160); it.vy = -U.rand(180, 340);
        it.vrot = U.rand(-3, 3);
        continue;
      }

      // cats keep time with the tune
      if (it.canvas && root.Chroma.ready) {
        const c = it.canvas.getContext('2d');
        const dpr = Math.min(root.devicePixelRatio || 1, 2);
        c.setTransform(dpr, 0, 0, dpr, 0, 0);
        const w = it.canvas.width / dpr, h = it.canvas.height / dpr;
        c.clearRect(0, 0, w, h);
        const p = beat.pulse(now, 2.4);
        const sy = 1 + p * 0.09, sx = 1 - p * 0.05;
        c.save();
        c.translate(w / 2, h);
        c.rotate(Math.sin(beat.beats(now) * Math.PI) * 0.045);
        c.scale(sx, sy);
        root.Chroma.blit(c, it.crop, -w / 2, -h, w, h);
        c.restore();
      }

      place(it, now);
    }
  };

})(window);
