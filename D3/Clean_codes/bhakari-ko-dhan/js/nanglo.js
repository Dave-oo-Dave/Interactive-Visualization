/* ─────────────────────────────────────────────────────────────
   nanglo.js — the winnowing yard.

   You hold the tray; the tray holds a load of धान mixed with भुस.
   Flick upward and the whole load goes into the air, where the only
   thing telling the two apart is drag. Chaff has a huge surface for
   its weight, so it snaps to whatever the wind is doing and rides
   off. Grain barely notices the breeze and drops straight back into
   the tray. That difference *is* the game — time your toss to a
   झोक्का (gust) and the yard clears in a few throws.
   ───────────────────────────────────────────────────────────── */
(function (root) {
  'use strict';

  const U = root.U;
  const GRAV = 1500;              // px/s²
  const TOSS_VY = -1450;          // flick speed that trips a toss
  const TOSS_COOLDOWN = 520;

  const KIND = {
    // drag is the whole story: grain ignores the wind and drops, chaff
    // matches the wind almost instantly and hangs up there while it does
    dhan: { drag: 0.30, grav: 1.00, len: 9.0, wid: 4.2, spin: 6 },
    bhus: { drag: 6.20, grav: 0.42, len: 13.0, wid: 1.7, spin: 22 }
  };

  const N = root.Nanglo = {
    tray: { x: 0, y: 0, vx: 0, vy: 0, angle: 0, w: 230, h: 324 },
    stats: { dhan: 0, bhus: 0, loads: 0 },
    counts: { restDhan: 0, restBhus: 0, air: 0 },
    wind: 140,
    live: false
  };

  let cv, ctx, img, grains = [], puffs = [], streaks = [];
  let ptr = { x: 0, y: 0, has: false };
  let lastToss = -1e9, refillAt = 0, pouring = false, tossed = false;
  let gustUntil = 0, gustPower = 0, groundY = 0;
  let loadIndex = 0;

  const scaleFor = () => root.innerWidth < 720 ? 172 : 262;

  /* ── setup ─────────────────────────────────────────────── */
  N.init = function (canvas) {
    cv = canvas;
    N._grains = grains;
    img = document.getElementById('nanglo');
    resize();
    ptr.x = root.innerWidth * 0.5;
    ptr.y = root.innerHeight * 0.46;
    N.tray.x = ptr.x; N.tray.y = ptr.y;

    U.on(root, 'pointermove', e => { ptr.x = e.clientX; ptr.y = e.clientY; ptr.has = true; }, { passive: true });
    U.on(root, 'pointerdown', e => {
      ptr.x = e.clientX; ptr.y = e.clientY; ptr.has = true;
      if (N.live && !e.target.closest('button, a')) toss(true);
    });
    U.on(root, 'resize', resize);

    U.bus('beat', b => {
      // a gust lands on the downbeat of most bars — winnow in time
      if (b.downbeat && Math.random() < 0.72) gust(U.rand(620, 1020), U.rand(760, 1180));
      else if (Math.random() < 0.10) gust(U.rand(380, 560), 500);
    });

    for (let i = 0; i < 26; i++) streaks.push(newStreak(true));
  };

  function resize() {
    ctx = U.fitCanvas(cv);
    const w = scaleFor();
    N.tray.w = w;
    N.tray.h = w * 677 / 480;
    groundY = Math.min(U.sy(U.LM.groundY), root.innerHeight - 16);
  }

  N.start = function () {
    N.live = true;
    refill();
  };

  function gust(power, ms) {
    gustPower = power; gustUntil = performance.now() + ms;
  }

  /* ── the load ──────────────────────────────────────────── */
  function refill() {
    const soft = U.prefersReduced ? 0.5 : 1;
    const nd = Math.round(112 * soft);
    const nb = Math.round(Math.min(44 + loadIndex * 6, 88) * soft);
    for (let i = 0; i < nd; i++) grains.push(newGrain('dhan'));
    for (let i = 0; i < nb; i++) grains.push(newGrain('bhus'));
    loadIndex++;
    pouring = false;
    U.emit('refill', { load: loadIndex });
  }

  function newGrain(type) {
    // rest inside the belly of the tray, in tray-local units (-1..1)
    const a = Math.random() * U.TAU, r = Math.sqrt(Math.random());
    return {
      type, k: KIND[type], state: 'rest',
      u: Math.cos(a) * r * 0.62,
      v: Math.sin(a) * r * 0.44 + 0.16,
      x: 0, y: 0, vx: 0, vy: 0,
      rot: Math.random() * U.TAU,
      vrot: U.rand(-1, 1) * KIND[type].spin,
      born: performance.now(), noCatch: 0,
      tone: U.rand(0, 1)
    };
  }

  /* ── tray frame maths ──────────────────────────────────── */
  const RX = 0.455, RY = 0.462;     // catch ellipse, as a fraction of the sprite

  function toWorld(g, t) {
    const rx = t.w * RX, ry = t.h * RY;
    const c = Math.cos(t.angle), s = Math.sin(t.angle);
    const lx = g.u * rx, ly = g.v * ry;
    return { x: t.x + lx * c - ly * s, y: t.y + lx * s + ly * c };
  }

  function toLocal(x, y, t) {
    const rx = t.w * RX, ry = t.h * RY;
    const c = Math.cos(-t.angle), s = Math.sin(-t.angle);
    const dx = x - t.x, dy = y - t.y;
    return { u: (dx * c - dy * s) / rx, v: (dx * s + dy * c) / ry };
  }

  /* ── toss ──────────────────────────────────────────────── */
  function toss(manual) {
    const now = performance.now();
    if (!N.live || pouring || now - lastToss < TOSS_COOLDOWN) return;
    // You cannot throw a load that is still in the air. Without this the
    // tray re-throws on every twitch of the hand and the whole load ends
    // up on the floor — which is also true of a real nanglo.
    if (N.counts.air > 0) return;
    const t = N.tray;
    let any = false;
    for (const g of grains) {
      if (g.state !== 'rest') continue;
      any = true;
      const p = toWorld(g, t);
      g.state = 'air'; g.x = p.x; g.y = p.y;
      // barely any of your sideways swing carries into the throw — a
      // winnower tosses straight up and lets the breeze do the rest
      const lift = manual ? U.rand(660, 900) : U.rand(560, 860);
      g.vx = U.clamp(t.vx * 0.16, -170, 170) + U.rand(-24, 24);
      g.vy = U.clamp(t.vy * 0.42, -560, 0) - lift;
      g.noCatch = now + 230;
      g.vrot = U.rand(-1, 1) * g.k.spin;
    }
    if (!any) return;
    lastToss = now;
    tossed = true;
    for (let i = 0; i < 14; i++) puff(t.x + U.rand(-60, 60), t.y + U.rand(-40, 20), 'dust');
    U.emit('toss', { x: t.x, y: t.y });
  }
  N.toss = () => toss(true);

  /* ── pour ──────────────────────────────────────────────── */
  function pour() {
    pouring = true;
    const t = N.tray;
    const mouth = { x: U.sx(U.LM.bhakariMouth.x), y: U.sy(U.LM.bhakariMouth.y) };
    let kept = 0;
    for (const g of grains) {
      if (g.state !== 'rest') continue;
      const p = toWorld(g, t);
      g.state = 'pour'; g.x = p.x; g.y = p.y;
      const dx = mouth.x - p.x, dy = mouth.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      g.vx = dx / d * U.rand(520, 900) + U.rand(-60, 60);
      g.vy = dy / d * U.rand(520, 900) - U.rand(180, 380);
      g.target = mouth;
      kept++;
    }
    N.stats.loads++;
    U.emit('pour', { kept: kept, load: N.stats.loads, x: t.x, y: t.y, to: mouth });
    refillAt = performance.now() + 1150;
  }

  /* ── little effects ────────────────────────────────────── */
  function puff(x, y, kind) {
    puffs.push({
      x, y, vx: U.rand(-70, 70), vy: U.rand(-110, -20),
      r: U.rand(3, 11), life: 1, kind: kind || 'dust'
    });
  }
  N.burst = function (x, y, n, kind) {
    for (let i = 0; i < (n || 12); i++) puff(x + U.rand(-14, 14), y + U.rand(-14, 14), kind);
  };

  function newStreak(seed) {
    return {
      x: seed ? U.rand(-200, root.innerWidth) : U.rand(-420, -60),
      y: U.rand(0, root.innerHeight),
      len: U.rand(40, 170), a: U.rand(0.05, 0.2), sp: U.rand(0.7, 1.5)
    };
  }

  /* ── frame ─────────────────────────────────────────────── */
  N.update = function (now, dt) {
    const t = N.tray;

    /* wind: a lazy braid of sines, plus the beat's gusts */
    const base = 155 + 66 * Math.sin(now / 2600) + 38 * Math.sin(now / 910 + 1.4);
    const g = now < gustUntil
      ? gustPower * Math.sin(Math.PI * U.clamp(1 - (gustUntil - now) / 900, 0, 1))
      : 0;
    N.wind = base + g + U.clamp(t.vx * 0.08, -80, 260);
    N.gusting = g > 260;

    /* the tray lags your hand a little, and leans into the swing */
    if (ptr.has) {
      const px = ptr.x, py = ptr.y + t.h * 0.06;
      const nx = U.approach(t.x, px, 0.30, dt);
      const ny = U.approach(t.y, py, 0.30, dt);
      t.vx = dt > 0 ? (nx - t.x) / dt : 0;
      t.vy = dt > 0 ? (ny - t.y) / dt : 0;
      t.x = nx; t.y = ny;
    }
    const lean = U.clamp(t.vx * 0.00030, -0.46, 0.46) + U.clamp(t.vy * 0.00012, -0.18, 0.18);
    t.angle = U.approach(t.angle, lean, 0.16, dt);

    if (N.live && t.vy < TOSS_VY && N.counts.air === 0) toss(false);

    /* grains */
    const W = N.wind;
    let restBhus = 0, restAny = 0, airAny = 0;

    for (let i = grains.length - 1; i >= 0; i--) {
      const gr = grains[i];

      if (gr.state === 'rest') {
        restAny++;
        if (gr.type === 'bhus') restBhus++;
        // chaff sitting in the tray still shivers in a strong gust
        if (gr.type === 'bhus' && N.gusting) {
          gr.u += U.rand(-0.4, 0.4) * dt;
          gr.v += U.rand(-0.3, 0.3) * dt;
        }
        continue;
      }

      if (gr.state === 'pour') {
        const dx = gr.target.x - gr.x, dy = gr.target.y - gr.y;
        const d = Math.hypot(dx, dy) || 1;
        gr.vx += dx / d * 3400 * dt;
        gr.vy += dy / d * 3400 * dt + GRAV * 0.25 * dt;
        gr.x += gr.vx * dt; gr.y += gr.vy * dt;
        gr.rot += gr.vrot * dt;
        if (d < 34) {
          grains.splice(i, 1);
          N.stats.dhan++;
          U.emit('kept', { n: N.stats.dhan });
        }
        continue;
      }

      /* airborne: gravity plus linear drag toward the wind vector */
      airAny++;
      const k = gr.k.drag;
      gr.vx += k * (W - gr.vx) * dt;
      gr.vy += (GRAV * gr.k.grav - k * gr.vy) * dt;
      gr.x += gr.vx * dt;
      gr.y += gr.vy * dt;
      gr.rot += gr.vrot * dt;

      /* back into the tray? */
      if (gr.vy > 0 && now > gr.noCatch) {
        const l = toLocal(gr.x, gr.y, t);
        const d2 = l.u * l.u + l.v * l.v;
        // The tray reads as a funnel: falling grain drifts toward the
        // middle of it. You are steering a wide bamboo dish with your
        // whole arm, not threading a needle — and chaff, being the
        // thing you are trying to lose, gets none of this help.
        if (gr.type === 'dhan' && d2 < 4.0) {
          const pull = 7.5 * (1 - d2 / 4.0);
          gr.vx += (t.x - gr.x) * pull * dt;
        }
        if (d2 < 1.0) {
          // grain settles back in — and so does chaff you failed to
          // catch the wind for, which is exactly why you toss again
          gr.state = 'rest';
          gr.u = U.clamp(l.u, -0.7, 0.7);
          gr.v = U.clamp(l.v, -0.5, 0.55);
          continue;
        }
      }

      /* gone off the sides — that is the chaff doing what chaff does */
      if (gr.x < -140 || gr.x > root.innerWidth + 140) {
        if (gr.type === 'bhus') { N.stats.bhus++; U.emit('blown', { n: N.stats.bhus }); }
        grains.splice(i, 1);
        continue;
      }

      /* hit the yard floor */
      if (gr.y > groundY) {
        puff(gr.x, groundY, gr.type === 'dhan' ? 'grain' : 'chaff');
        if (gr.type === 'bhus') { N.stats.bhus++; U.emit('blown', { n: N.stats.bhus }); }
        grains.splice(i, 1);
      }
    }

    N.counts.restDhan = restAny - restBhus;
    N.counts.restBhus = restBhus;
    N.counts.air = airAny;

    /* a load is clean when no chaff is left anywhere */
    if (N.live && !pouring && tossed && restAny > 0 && restBhus === 0 && airAny === 0
        && !grains.some(x => x.type === 'bhus')) {
      pour();
    }
    if (refillAt && now > refillAt && !grains.some(x => x.state === 'rest')) {
      refillAt = 0; refill();
    }
    // spilled the whole load on the floor? the yard hands you another
    if (N.live && !refillAt && grains.length === 0) refill();

    /* dust puffs */
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i];
      p.vy += 240 * dt; p.vx += (W - p.vx) * 1.6 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.life -= dt * 1.5;
      if (p.life <= 0) puffs.splice(i, 1);
    }

    /* wind streaks */
    const sp = 40 + Math.abs(W) * 1.15;
    for (const s of streaks) {
      s.x += sp * s.sp * dt;
      if (s.x > root.innerWidth + 240) Object.assign(s, newStreak(false));
    }
  };

  /* ── draw ──────────────────────────────────────────────── */
  N.draw = function (now) {
    if (!ctx) return;
    const w = root.innerWidth, h = root.innerHeight;
    ctx.clearRect(0, 0, w, h);
    const t = N.tray;

    /* wind, as pale streaks combing across the yard */
    const gustAmt = U.clamp((Math.abs(N.wind) - 180) / 700, 0, 1);
    if (gustAmt > 0.02) {
      ctx.save();
      ctx.strokeStyle = '#fff3d4';
      ctx.lineCap = 'round';
      for (const s of streaks) {
        ctx.globalAlpha = s.a * gustAmt;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x + s.len * (0.4 + gustAmt), s.y - 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    /* airborne + pouring grains sit behind the tray you are holding */
    for (const g of grains) {
      if (g.state === 'rest') continue;
      drawGrain(g.x, g.y, g.rot, g.type, g.tone, 1);
    }

    /* dust */
    for (const p of puffs) {
      ctx.globalAlpha = U.clamp(p.life, 0, 1) * (p.kind === 'chaff' ? 0.34 : 0.44);
      ctx.fillStyle = p.kind === 'grain' ? '#dcb26a' : '#f0e0bd';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * (1.6 - p.life * 0.6), 0, U.TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (!N.live || !img || !img.complete) return;

    /* The backdrop is woven bamboo in exactly the tray's palette, so a
       plain sprite vanishes into it. A soft cast shadow underneath and
       a warm rim on top keep the thing in your hand legible anywhere. */
    ctx.save();
    ctx.translate(t.x, t.y + t.h * 0.10);
    ctx.rotate(t.angle);
    const halo = ctx.createRadialGradient(0, 0, t.w * 0.12, 0, 0, t.w * 0.86);
    halo.addColorStop(0, 'rgba(38,20,6,.42)');
    halo.addColorStop(0.62, 'rgba(38,20,6,.20)');
    halo.addColorStop(1, 'rgba(38,20,6,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.ellipse(0, 0, t.w * 0.86, t.h * 0.66, 0, 0, U.TAU);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(t.x, t.y);
    ctx.rotate(t.angle);
    ctx.shadowColor = 'rgba(30,14,2,.7)';
    ctx.shadowBlur = 30; ctx.shadowOffsetY = 16;
    ctx.drawImage(img, -t.w / 2, -t.h / 2, t.w, t.h);
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    // warm key light across the rim
    ctx.globalCompositeOperation = 'overlay';
    ctx.globalAlpha = 0.5;
    const lit = ctx.createLinearGradient(-t.w / 2, -t.h / 2, t.w / 2, t.h / 2);
    lit.addColorStop(0, 'rgba(255,238,196,.95)');
    lit.addColorStop(0.55, 'rgba(255,220,150,0)');
    lit.addColorStop(1, 'rgba(70,34,8,.55)');
    ctx.fillStyle = lit;
    ctx.beginPath();
    ctx.ellipse(0, t.h * 0.015, t.w * 0.455, t.h * 0.462, 0, 0, U.TAU);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;

    /* grains resting in the belly of it, drawn in tray space */
    const rx = t.w * RX, ry = t.h * RY;
    for (const g of grains) {
      if (g.state !== 'rest') continue;
      drawGrain(g.u * rx, g.v * ry, g.rot, g.type, g.tone, 1);
    }
    ctx.restore();
  };

  /* Both the tray and the granary behind it are woven straw, so a
     straw-coloured grain is invisible on either. Every grain gets a
     dark backing ellipse — it reads as its own shadow, and it is what
     keeps the load legible whatever it happens to be flying over. */
  function drawGrain(x, y, rot, type, tone, alpha) {
    const k = KIND[type];
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);

    ctx.globalAlpha = alpha * (type === 'bhus' ? 0.34 : 0.6);
    ctx.fillStyle = '#3a1f06';
    ctx.beginPath();
    ctx.ellipse(0.5, 0.6, k.len / 2 + 1.1, k.wid / 2 + 1.1, 0, 0, U.TAU);
    ctx.fill();

    ctx.globalAlpha = alpha * (type === 'bhus' ? 0.88 : 1);
    if (type === 'dhan') {
      ctx.fillStyle = tone > 0.6 ? '#d99b1e' : tone > 0.3 ? '#c07f14' : '#a9690f';
    } else {
      ctx.fillStyle = tone > 0.5 ? '#fbf3de' : '#efe2c2';
    }
    ctx.beginPath();
    ctx.ellipse(0, 0, k.len / 2, k.wid / 2, 0, 0, U.TAU);
    ctx.fill();

    if (type === 'dhan') {
      ctx.globalAlpha = alpha * 0.8;
      ctx.fillStyle = '#f7dc93';
      ctx.beginPath();
      ctx.ellipse(-k.len * 0.16, -k.wid * 0.2, k.len * 0.2, k.wid * 0.2, 0, 0, U.TAU);
      ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

})(window);
