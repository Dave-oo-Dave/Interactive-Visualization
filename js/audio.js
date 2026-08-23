/* ─────────────────────────────────────────────────────────────
   audio.js — the song, and the beat clock everything dances to.

   The track streams from its own YouTube upload (hidden IFrame
   player), so the artist keeps their play count and nothing is
   re-hosted here. Because that audio lives cross-origin we cannot
   run an AnalyserNode over it, so the pulse is a free-running
   clock at a set tempo — tap `B` a few times to phase-lock it.
   ───────────────────────────────────────────────────────────── */
(function (root) {
  'use strict';

  const VIDEO_ID = 'vt-nvTza4nY';
  const DEFAULT_BPM = 118;

  const A = root.Beat = {
    bpm: DEFAULT_BPM,
    t0: 0,            // performance.now() of beat zero
    ready: false,
    playing: false,
    muted: false
  };

  let player = null, apiReady = false, wantPlay = false;

  /* ── beat maths ────────────────────────────────────────── */
  const period = () => 60000 / A.bpm;

  // continuous beat number, e.g. 12.37
  A.beats = now => (now - A.t0) / period();
  // 0 → 1 across the current beat
  A.phase = now => { const b = A.beats(now); return b - Math.floor(b); };
  // 1 on the beat, decaying to 0 — the thing you multiply a scale by
  A.pulse = (now, sharp) => Math.pow(1 - A.phase(now), sharp || 3);
  // which beat of the bar (0-3)
  A.barBeat = now => ((Math.floor(A.beats(now)) % 4) + 4) % 4;

  let lastWhole = -1;
  A.tick = function (now) {
    const b = Math.floor(A.beats(now));
    if (b !== lastWhole) {
      lastWhole = b;
      root.U.emit('beat', { n: b, bar: ((b % 4) + 4) % 4, downbeat: ((b % 4) + 4) % 4 === 0 });
    }
  };

  /* ── tap tempo ─────────────────────────────────────────── */
  const taps = [];
  A.tap = function () {
    const now = performance.now();
    if (taps.length && now - taps[taps.length - 1] > 2200) taps.length = 0;
    taps.push(now);
    if (taps.length > 6) taps.shift();
    if (taps.length >= 2) {
      let sum = 0;
      for (let i = 1; i < taps.length; i++) sum += taps[i] - taps[i - 1];
      const avg = sum / (taps.length - 1);
      if (avg > 250 && avg < 1400) A.bpm = Math.round(60000 / avg);
    }
    A.t0 = now;          // re-phase on every tap, even the first
    lastWhole = -1;
    return A.bpm;
  };

  /* ── youtube iframe player ─────────────────────────────── */
  function build() {
    player = new root.YT.Player('ytPlayer', {
      videoId: VIDEO_ID,
      playerVars: {
        autoplay: 0, controls: 0, disablekb: 1, fs: 0,
        modestbranding: 1, playsinline: 1, rel: 0, loop: 1,
        playlist: VIDEO_ID
      },
      events: {
        onReady: () => {
          A.ready = true;
          player.setVolume(72);
          if (wantPlay) A.play();
        },
        onStateChange: e => {
          A.playing = e.data === root.YT.PlayerState.PLAYING;
          if (A.playing && !A.t0) A.t0 = performance.now();
          if (e.data === root.YT.PlayerState.ENDED) { try { player.seekTo(0); player.playVideo(); } catch (_) {} }
        },
        onError: () => { A.ready = false; root.U.emit('audiofail'); }
      }
    });
  }

  root.onYouTubeIframeAPIReady = function () { apiReady = true; build(); };

  A.load = function () {
    if (apiReady || document.getElementById('ytapi')) return;
    const s = document.createElement('script');
    s.id = 'ytapi';
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => root.U.emit('audiofail');
    document.head.appendChild(s);
  };

  A.play = function () {
    A.t0 = A.t0 || performance.now();
    wantPlay = true;
    if (!A.ready || !player) return false;
    try { player.unMute(); player.playVideo(); A.muted = false; } catch (_) { return false; }
    return true;
  };

  A.toggleMute = function () {
    A.muted = !A.muted;
    if (player && A.ready) { try { A.muted ? player.mute() : player.unMute(); } catch (_) {} }
    return A.muted;
  };

})(window);
