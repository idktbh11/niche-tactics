/*
 * On top of the great desert wall (js/game/play/walltop.js draws the turning parts every frame;
 * this is what doesn't turn):
 *
 *   sky()        the sky up there: still dusty with the storm, but you can see further than down below
 *   deckTile()   a stretch of the walkway's concrete (it repeats), sand drifted along its edges
 *   parapet()    the low wall along the outer edge, in front of you: its merlons and the gaps between them,
 *                lamps on posts, hazard paint, sand (it repeats)
 *   rubble()     where the walkway's caved in at the ends (as far as you can go each way)
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer, Utils } = NT;
  const C = (h) => Color.toInt(h);
  const W = NT.Config.width;

  const CON = ['#3e3a34', '#524c44', '#665f55', '#7a7266', '#8e8676', '#a8a090'].map(C);
  const SAND = ['#a8784a', '#c0905a', '#d6aa70', '#e8c088'].map(C);
  const HAZ = [C('#d8a82e'), C('#262220')];
  const STEEL = ['#262a30', '#363c44', '#4a525c', '#626c78', '#8590a0'].map(C);

  /** Sky, top to bottom: a brown haze, lighter toward the horizon (which you can see from up here). */
  function sky(h) {
    const b = new PixelBuffer(W, h);
    b.gradientV(0, 0, W, h, ['#8a6248', '#a8785a', '#c4936a', '#d8ac80', '#e2bc8e'].map(C), [0, 0.3, 0.6, 0.85, 1]);
    return b.toCanvas();
  }

  const TILE = 256;

  /** The walkway's top, TILE wide, rows from the far edge (top) to the near (bottom): concrete slabs, worn. */
  function deckTile(h) {
    const b = new PixelBuffer(TILE, h);
    const rng = new Utils.Random(8100);
    for (let y = 0; y < h; y++) {
      const k = y < 2 ? 1 : y < h * 0.4 ? 2 : 3; // lighter as it comes toward you
      for (let x = 0; x < TILE; x++) b.set(x, y, CON[k]);
    }
    for (let i = 0; i < 300; i++) b.set(rng.int(0, TILE - 1), rng.int(2, h - 1), CON[rng.int(1, 4)]);
    b.hline(0, TILE - 1, 0, CON[0]);
    b.hline(0, TILE - 1, 1, CON[4]);
    // sand along the far edge, in ripples
    for (let x = 0; x < TILE; x++) {
      const d = Math.max(0, Math.round(1 + Math.sin(x * 0.11) * 1.5 + Math.sin(x * 0.37) * 0.8));
      for (let y = 2; y < 2 + d; y++) b.set(x, y, SAND[1 + (y % 2)]);
    }
    return b.toCanvas();
  }

  /** The parapet in front of you, TILE wide: a low wall, merlons, lamp posts, hazard paint. Its top row is the top of the merlons. */
  function parapet(h) {
    const b = new PixelBuffer(TILE, h);
    const rng = new Utils.Random(8200);
    const top = 0, wallTop = 12;
    // the wall
    for (let y = wallTop; y < h; y++) for (let x = 0; x < TILE; x++) b.set(x, y, y === wallTop ? CON[5] : y < wallTop + 3 ? CON[4] : (x + y) % 37 === 0 ? CON[2] : CON[3]);
    for (let x = 0; x < TILE; x += 64) b.vline(x, wallTop + 1, h - 1, CON[1]);
    // merlons: blocks standing up off it, gaps between
    for (let x = 8; x < TILE; x += 64) {
      b.rect(x, top, 28, wallTop, CON[3]);
      b.hline(x, x + 27, top, CON[5]);
      b.vline(x, top, wallTop, CON[4]);
      b.vline(x + 27, top, wallTop, CON[1]);
      for (let i = 0; i < 8; i++) b.set(x + rng.int(1, 26), rng.int(1, wallTop - 1), CON[2]);
    }
    // hazard paint along it, worn through
    for (let x = 0; x < TILE; x++) for (let y = wallTop + 6; y < wallTop + 10; y++) if (PixelBuffer.bayer(x, y) < 0.8) b.set(x, y, Math.floor((x - y) / 5) % 2 ? HAZ[0] : HAZ[1]);
    // a lamp post on it
    const lx = 50;
    b.rect(lx, top - 0, 3, wallTop, STEEL[2]);
    b.rect(lx - 2, top, 7, 3, STEEL[1]);
    b.hline(lx - 1, lx + 3, top + 2, C('#fff2c8'));
    // sand blown up against it
    for (let x = 0; x < TILE; x++) {
      const d = Math.max(0, Math.round(3 + Math.sin(x * 0.07 + 1) * 3));
      for (let y = h - d; y < h; y++) b.set(x, y, SAND[(y + x) % 3]);
    }
    return b.toCanvas();
  }

  /** Where the walkway's fallen in: broken slabs, rebar, a gap you're not getting over. */
  function rubble() {
    const b = new PixelBuffer(70, 60);
    const rng = new Utils.Random(8300);
    for (let i = 0; i < 9; i++) {
      const x = rng.int(0, 52), y = rng.int(20, 50), w = rng.int(10, 20), h = rng.int(6, 12);
      b.poly([[x, y + h], [x + 2, y], [x + w, y + rng.int(0, 3)], [x + w - 1, y + h]], CON[rng.int(2, 4)]);
      b.hline(x + 2, x + w - 1, y, CON[5]);
    }
    for (let i = 0; i < 5; i++) b.line(rng.int(10, 60), rng.int(10, 40), rng.int(10, 60), rng.int(30, 58), C('#6a4a32'));
    b.rect(0, 52, 70, 8, CON[1]);
    b.outline((c) => Color.darkenInt(c, 0.4));
    return b.toCanvas();
  }

  const keep = (fn) => {
    const cache = new Map();
    return (...a) => {
      const k = a.join(',');
      if (!cache.has(k)) cache.set(k, fn(...a));
      return cache.get(k);
    };
  };

  NT.WallTopArt = { TILE, CON, STEEL, SAND, sky: keep(sky), deckTile: keep(deckTile), parapet: keep(parapet), rubble: keep(rubble) };
})(window.NT);
