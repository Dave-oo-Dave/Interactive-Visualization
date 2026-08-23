# भकारीको धान — Bhakari ko Dhaan

An interactive winnowing yard built around the Teej song
[*Bhakari ka dhan mera badure*](https://www.youtube.com/watch?v=vt-nvTza4nY) (PR Drama).

You hold a **नाङ्लो** — the flat bamboo winnowing tray — and it follows your hand,
leaning into every swing. Flick it upward and the whole load goes into the air,
where drag does the sorting: chaff snaps to whatever the wind is doing and rides
off, while grain barely notices the breeze and drops back into the tray. Clear a
load of chaff completely and the tray pours itself into the भकारी.

Meanwhile the yard refuses to sit still. Sparrows startle off the granary rim in
a ripple, framed pictures and glossary cards bounce in, and chroma-keyed cats
dance on the beat. **Hover anything and it takes flight.**

## Run it

```bash
python3 -m http.server 8945 --directory bhakari-ko-dhan
```

Then open <http://localhost:8945>. It must be served over HTTP, not opened as a
`file://` path — the green-screen removal reads video pixels off a canvas, which
a `file://` origin taints.

## Controls

| | |
|---|---|
| move | the nanglo follows your hand |
| flick up / click / <kbd>space</kbd> | toss the load |
| <kbd>B</kbd> | tap along to re-sync the beat |
| <kbd>?</kbd> / <kbd>Esc</kbd> | help on, help off |

## How it is put together

| file | what it does |
|---|---|
| `js/util.js` | maths, hi-dpi canvas, and the **scene map** |
| `js/audio.js` | hidden YouTube player + the beat clock |
| `js/chroma.js` | live green-screen removal for the cat clip |
| `js/nanglo.js` | the tray, the load, the wind, the physics |
| `js/birds.js` | perching, startling, flocking, landing |
| `js/poppers.js` | everything that bounces in and flies away |
| `js/main.js` | one clock driving all of the above |

A few decisions worth knowing about:

**The scene map.** The backdrop is a fixed 1920×1080 painting shown with
`object-fit: cover`. Every landmark in it — the granary mouth, the ground line,
the blank scroll on the floor — is addressed in those original pixel coordinates
and projected to the screen in `util.js`. That is why the scoreboard sits exactly
on the painted scroll at every window shape, and why grain pours into the actual
granary rather than at a guessed screen position.

**Winnowing is one physics constant.** Both grain and chaff get the same
gravity-plus-linear-drag integration; the entire difference is that chaff has
~20× the drag and ~40% the effective weight. That alone reproduces the real
behaviour — chaff matches the wind almost instantly and hangs up there while it
does, grain ignores the breeze and drops. Gusts land on the downbeat, so the
song is telling you when to throw.

**You cannot throw a load that is still airborne.** Without that guard the tray
re-throws on every twitch of the hand and the whole load ends up on the floor.

**The beat is a free-running clock,** not an analyser. The audio streams
cross-origin from YouTube, so its samples are unreadable by design. Tempo is set
in `audio.js` (`DEFAULT_BPM`); tapping <kbd>B</kbd> phase-locks it by ear.

**Contrast against a woven backdrop.** The courtyard, the granary and the tray
are all bamboo in the same ochre palette, so an unmodified sprite disappears into
it. The tray gets a cast shadow and a rim light; every grain gets a dark backing
ellipse that reads as its own shadow.

## Assets & credits

Music streams from the artist's own upload via the YouTube IFrame player — nothing
is re-hosted, and the channel keeps its play count. The site contains no lyrics;
the Devanagari on it is vocabulary and a few short exclamations written for this
page.

Artwork and the cat clip came from the project's asset folder. The tray sprite was
cut out of `asset.png` (the pouch and strap masked off), and the backdrop is
`clean_plate.png`. The cat clip is keyed live rather than pre-processed, and its
editor watermark is cropped at draw time.

Two supplied images were **left out**: photorealistic composites of named, living
Nepali politicians holding a nanglo of gold and cash. Fabricated photo-real
imagery of real identifiable people reads as evidence rather than as a joke once
it is off your screen, so they are not wired into the page. The satirical beat
itself is easy to keep if you want it — a golden-nanglo prop, or a drawn figure
rather than a photographic one, works in the same slot.
