/* ─────────────────────────────────────────────────────────────
   main.js — boots the yard and keeps one clock for all of it.
   ───────────────────────────────────────────────────────────── */
(function (root) {
  'use strict';

  const U = root.U, $ = U.$;
  const els = {
    body: document.body,
    plaque: $('#plaque'),
    dhan: $('#statDhan'), bhus: $('#statBhus'), muthi: $('#statMuthi'),
    windFill: $('#windFill'), windGust: $('#windGust'),
    hint: $('#hint'), gate: $('#gate'), start: $('#btnStart'),
    help: $('#help'), btnHelp: $('#btnHelp'), btnHelpClose: $('#btnHelpClose'),
    btnSound: $('#btnSound'), icoSound: $('#icoSound'), lblSound: $('#lblSound'),
    credit: $('#credit')
  };

  let started = false, last = 0, tossedOnce = false, pouredOnce = false;

  /* ── layout ────────────────────────────────────────────── */
  function layout() {
    U.measureScene();
    const r = U.sRect(U.LM.plaque.x, U.LM.plaque.y, U.LM.plaque.w, U.LM.plaque.h);
    const w = U.clamp(r.w, 300, 900);
    const p = els.plaque.style;
    p.left = (r.x + (r.w - w) / 2) + 'px';
    p.top = r.y + 'px';
    p.width = w + 'px';
    p.height = Math.max(r.h, 130) + 'px';
  }

  /* ── hud ───────────────────────────────────────────────── */
  function bump(el, v) {
    el.textContent = v;
    el.classList.remove('bump');
    void el.offsetWidth;
    el.classList.add('bump');
  }

  function say(text, sticky) {
    els.hint.innerHTML = text;
    els.hint.classList.remove('gone');
    clearTimeout(say._t);
    if (!sticky) say._t = setTimeout(() => els.hint.classList.add('gone'), 5200);
  }

  /* ── progression ───────────────────────────────────────── */
  function progress() {
    const loads = root.Nanglo.stats.loads;
    root.Poppers.intensity = U.clamp(loads / 6, 0, 1);
    if (loads >= 1 && !progress.cats) { progress.cats = true; root.Poppers.enableCats(); }
    if (loads >= 4) els.body.classList.add('golden');
  }

  /* ── boot ──────────────────────────────────────────────── */
  function boot() {
    layout();
    root.Nanglo.init($('#fxLayer'));
    root.Birds.init($('#birdLayer'));
    root.Poppers.init($('#poppers'));
    root.Chroma.init();
    U.on(root, 'resize', layout);

    U.bus('kept', e => bump(els.dhan, e.n));
    U.bus('blown', e => bump(els.bhus, e.n));
    U.bus('pour', () => {
      bump(els.muthi, root.Nanglo.stats.loads);
      progress();
      if (!pouredOnce) {
        pouredOnce = true;
        say('सफा भयो — <em>a clean load, poured into the भकारी. Again.</em>');
      }
    });
    U.bus('toss', () => {
      if (!tossedOnce) {
        tossedOnce = true;
        say('अब झोक्का पर्खनुहोस् — <em>watch the wind bar. Toss on a gust and the भुस goes further.</em>');
      }
    });
    U.bus('audiofail', () => {
      els.credit.innerHTML =
        'Music could not load — the yard still works. ' +
        '<a href="https://www.youtube.com/watch?v=vt-nvTza4nY" target="_blank" rel="noopener">' +
        'Play the song on YouTube</a> alongside it.';
      els.btnSound.classList.add('off');
      els.lblSound.textContent = 'No audio';
    });

    els.start.addEventListener('click', begin);
    els.btnHelp.addEventListener('click', () => toggleHelp(true));
    els.btnHelpClose.addEventListener('click', () => toggleHelp(false));
    els.btnSound.addEventListener('click', () => {
      const muted = root.Beat.toggleMute();
      els.btnSound.classList.toggle('off', muted);
      els.icoSound.textContent = muted ? '✕' : '♪';
      els.lblSound.textContent = muted ? 'Sound off' : 'Sound on';
    });

    U.on(root, 'keydown', e => {
      if (e.key === 'Escape') return toggleHelp(false);
      if (!started) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); begin(); } return; }
      if (e.key === ' ') { e.preventDefault(); root.Nanglo.toss(); }
      else if (e.key === 'b' || e.key === 'B') {
        say('ताल: <em>' + root.Beat.tap() + ' bpm</em>');
      } else if (e.key === '?') toggleHelp(true);
    });

    els.body.classList.add('gate-up');
    requestAnimationFrame(frame);
  }

  function toggleHelp(on) {
    els.help.hidden = !on;
  }

  function begin() {
    if (started) return;
    started = true;
    els.gate.classList.add('hide');
    els.body.classList.remove('gate-up');
    els.body.classList.add('playing');

    root.Beat.load();
    root.Beat.play();
    root.Nanglo.start();
    root.Birds.live = true;
    root.Poppers.start();
    root.Chroma.start();

    say('नाङ्लो माथि उफार्नुहोस् — <em>flick the tray upward, or click</em>', true);
    setTimeout(() => { if (!tossedOnce) say('माथि उफार्नुहोस् — <em>flick up. or just click.</em>', true); }, 8000);
  }

  /* ── the one loop ──────────────────────────────────────── */
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000 || 0, 1 / 24);
    last = now;

    if (started) root.Beat.tick(now);
    root.Chroma.update(now);

    root.Nanglo.update(now, dt);
    root.Birds.update(now, dt);
    root.Poppers.update(now, dt);

    root.Nanglo.draw(now);
    root.Birds.draw(now);

    if (started) {
      const w = root.Nanglo.wind;
      const pct = U.clamp(Math.abs(w) / 880, 0, 1) * 50;
      els.windFill.style.width = pct + '%';
      els.windFill.style.left = w >= 0 ? '50%' : (50 - pct) + '%';
      els.windGust.classList.toggle('on', !!root.Nanglo.gusting);
    }
  }

  if (document.readyState === 'loading') U.on(document, 'DOMContentLoaded', boot);
  else boot();

})(window);
