/* ─────────────────────────────────────────────────────────────
   birds.js — the sparrows on the granary rim.

   Bring the nanglo near and they go. The point is the *chain*: one
   bird spooks, and a beat later its neighbours spook off it, so the
   whole rim empties in a ripple rather than all at once. Then they
   circle, lose interest, and drift back down onto free perches.
   ───────────────────────────────────────────────────────────── */
(function (root) {
  'use strict';

  const U = root.U;
  const COUNT = U.prefersReduced ? 7 : 15;
  const SCARE_R = 155;          // how close the tray gets before they bolt
  const CHAIN_R = 230;

  const B = root.Birds = { live: false };
  let cv, ctx, flock = [], perches = [];

  B.init = function (canvas) {
    cv = canvas;
    ctx = U.fitCanvas(cv);
    layout();
    for (let i = 0; i < COUNT; i++) flock.push(makeBird(i));
    U.on(root, 'resize', () => { ctx = U.fitCanvas(cv); layout(); });
    U.bus('toss', e => scareNear(e.x, e.y, 340));
    U.bus('pour', e => scareNear(e.to.x, e.to.y, 520));
  };

  function layout() {
    perches = U.LM.perches.map(p => ({ x: U.sx(p.x), y: U.sy(p.y), taken: false }));
  }

  function freePerch(avoid) {
    const open = perches.filter(p => !p.taken && (!avoid || Math.hypot(p.x - avoid.x, p.y - avoid.y) > 60));
    return open.length ? U.pick(open) : U.pick(perches);
  }

  function makeBird(i) {
    const p = perches[i % perches.length];
    p.taken = true;
    return {
      x: p.x, y: p.y, vx: 0, vy: 0,
      perch: p, state: 'perch',
      size: U.rand(0.82, 1.28),
      flap: Math.random() * U.TAU,
      flapRate: U.rand(11, 16),
      hop: 0, timer: U.rand(1, 5), face: Math.random() < 0.5 ? -1 : 1,
      startleAt: 0, tone: Math.random()
    };
  }

  function scare(b, now, fromX, fromY) {
    if (b.state !== 'perch') return false;
    b.state = 'fly';
    if (b.perch) b.perch.taken = false;
    b.perch = null;
    const dx = b.x - fromX, dy = b.y - fromY;
    const d = Math.hypot(dx, dy) || 1;
    b.vx = dx / d * U.rand(160, 300) + U.rand(-40, 40);
    b.vy = dy / d * U.rand(60, 140) - U.rand(180, 320);
    b.face = b.vx < 0 ? -1 : 1;
    b.timer = U.rand(3.4, 6.6);
    b.flapRate = U.rand(17, 23);
    b.startleAt = now;
    return true;
  }

  function scareNear(x, y, r) {
    const now = performance.now();
    for (const b of flock) if (Math.hypot(b.x - x, b.y - y) < r) scare(b, now, x, y);
  }
  B.scareAll = () => scareNear(root.innerWidth / 2, root.innerHeight / 2, 1e5);

  B.update = function (now, dt) {
    if (!B.live) return;
    const tray = root.Nanglo && root.Nanglo.tray;
    const px = tray ? tray.x : -1e5, py = tray ? tray.y : -1e5;

    // flock centre, for the loose cohesion while airborne
    let cx = 0, cy = 0, n = 0;
    for (const b of flock) if (b.state === 'fly') { cx += b.x; cy += b.y; n++; }
    if (n) { cx /= n; cy /= n; }

    for (const b of flock) {
      b.flap += b.flapRate * dt;

      if (b.state === 'perch') {
        b.x = U.approach(b.x, b.perch.x, 0.2, dt);
        b.y = U.approach(b.y, b.perch.y - Math.abs(Math.sin(b.hop)) * 7 * b.size, 0.25, dt);
        b.hop = Math.max(0, b.hop - dt * 7);
        b.timer -= dt;
        if (b.timer <= 0) {                 // idle fidget
          b.timer = U.rand(1.6, 5.5);
          if (Math.random() < 0.45) b.hop = Math.PI;
          if (Math.random() < 0.35) b.face *= -1;
        }
        if (Math.hypot(b.x - px, b.y - py) < SCARE_R * b.size) scare(b, now, px, py);
        continue;
      }

      if (b.state === 'fly') {
        // keep running from the tray
        const dx = b.x - px, dy = b.y - py, d = Math.hypot(dx, dy);
        if (d < 260) {
          b.vx += dx / (d || 1) * 900 * dt;
          b.vy += dy / (d || 1) * 620 * dt;
        }
        if (n > 1) {                        // loose cohesion
          b.vx += (cx - b.x) * 0.5 * dt;
          b.vy += (cy - b.y) * 0.5 * dt;
        }
        for (const o of flock) {            // and a little personal space
          if (o === b) continue;
          const ox = b.x - o.x, oy = b.y - o.y, od = Math.hypot(ox, oy);
          if (od > 0.001 && od < 34) { b.vx += ox / od * 240 * dt; b.vy += oy / od * 240 * dt; }
        }
        b.vx += Math.sin(now / 700 + b.tone * 9) * 90 * dt;
        b.vy += (Math.sin(now / 520 + b.tone * 5) * 70 - 34) * dt;   // stay aloft
        b.vx *= Math.pow(0.62, dt); b.vy *= Math.pow(0.62, dt);
        b.vx = U.clamp(b.vx, -430, 430); b.vy = U.clamp(b.vy, -330, 330);
        b.x += b.vx * dt; b.y += b.vy * dt;

        // soft walls
        const m = 40, w = root.innerWidth, h = root.innerHeight;
        if (b.x < m) b.vx += 700 * dt; if (b.x > w - m) b.vx -= 700 * dt;
        if (b.y < m) b.vy += 800 * dt; if (b.y > h - m * 3) b.vy -= 800 * dt;
        if (b.vx < -8) b.face = -1; else if (b.vx > 8) b.face = 1;

        // startle the neighbours a heartbeat later — the ripple
        if (b.startleAt && now - b.startleAt > 90) {
          b.startleAt = 0;
          for (const o of flock) {
            if (o.state === 'perch' && Math.hypot(o.x - b.x, o.y - b.y) < CHAIN_R) {
              setTimeout(() => scare(o, performance.now(), b.x, b.y), U.rand(30, 190));
            }
          }
        }

        b.timer -= dt;
        if (b.timer <= 0 && Math.hypot(b.x - px, b.y - py) > 300) {
          b.perch = freePerch({ x: px, y: py });
          b.perch.taken = true;
          b.state = 'land';
          b.flapRate = U.rand(8, 12);
        }
        continue;
      }

      /* landing glide */
      const tx = b.perch.x, ty = b.perch.y;
      b.x = U.approach(b.x, tx, 0.06, dt);
      b.y = U.approach(b.y, ty, 0.055, dt);
      b.face = tx < b.x ? -1 : 1;
      if (Math.hypot(b.x - px, b.y - py) < SCARE_R * b.size) {
        b.perch.taken = false; b.state = 'fly'; b.perch = null;
        scareFallback(b, now, px, py);
        continue;
      }
      if (Math.abs(b.x - tx) < 3 && Math.abs(b.y - ty) < 3) {
        b.state = 'perch'; b.timer = U.rand(1, 4); b.flapRate = U.rand(11, 16);
      }
    }
  };

  function scareFallback(b, now, fx, fy) {
    const dx = b.x - fx, dy = b.y - fy, d = Math.hypot(dx, dy) || 1;
    b.vx = dx / d * 280; b.vy = dy / d * 90 - 240;
    b.timer = U.rand(3, 5.5); b.flapRate = 20;
  }

  B.draw = function () {
    if (!ctx) return;
    ctx.clearRect(0, 0, root.innerWidth, root.innerHeight);
    if (!B.live) return;
    for (const b of flock) {
      const s = b.size * (root.innerWidth < 720 ? 0.78 : 1);
      const flying = b.state !== 'perch';
      // wings: fully spread mid-flap, folded on the perch
      const beat = flying ? Math.sin(b.flap) : Math.sin(b.flap) * 0.16;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.scale(b.face * s, s);
      if (flying) ctx.rotate(U.clamp(b.vy / 900, -0.35, 0.35) * b.face);

      ctx.fillStyle = b.tone > 0.6 ? '#4a2c12' : b.tone > 0.3 ? '#3a2210' : '#5a3718';

      // far wing
      ctx.globalAlpha = 0.72;
      wing(-beat * 13 - 3);
      ctx.globalAlpha = 1;

      // body + head + tail
      ctx.beginPath();
      ctx.ellipse(0, 0, 8.4, 5.4, -0.12, 0, U.TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(7.2, -3.4, 3.5, 0, U.TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-6, -1); ctx.lineTo(-15.5, flying ? -4.5 : -6.5); ctx.lineTo(-6, 2.6);
      ctx.closePath(); ctx.fill();
      // beak
      ctx.fillStyle = '#c78a2c';
      ctx.beginPath();
      ctx.moveTo(10.2, -3.6); ctx.lineTo(14.4, -2.6); ctx.lineTo(10.2, -1.6);
      ctx.closePath(); ctx.fill();

      // near wing
      ctx.fillStyle = b.tone > 0.6 ? '#5c391a' : '#452a12';
      wing(beat * 15);
      ctx.restore();
    }
    function wing(lift) {
      ctx.beginPath();
      ctx.moveTo(1.5, -1.5);
      ctx.quadraticCurveTo(-5, -6 - lift, -12.5, -2 - lift * 1.15);
      ctx.quadraticCurveTo(-6, 1.6 - lift * 0.3, 1.5, 2);
      ctx.closePath();
      ctx.fill();
    }
  };

})(window);
