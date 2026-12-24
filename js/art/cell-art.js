/*
 * Inside the goblins' cell at the back of the frostlands' cave, from the side (what happens in it:
 * js/game/states/cell-state.js; the cutscene before it looks down the same cell from its door: js/game/films/cell-film.js).
 *
 *   room()       the whole view, painted as if lit (the state multiplies the dark over it): on the left, the cave
 *                outside, through the cell's bars - the doorway in them where the door was, and the door itself
 *                lying flat just inside, where it went over; the cell's back wall (rough-cut blocks, ice glazed down
 *                them), its rock roof (icicles), its floor (stone flags, frost in the cracks, old straw, a bucket);
 *                and at the right the far wall, glacier ice, with the iron ring in it she's chained to.
 *   torches      the sconces are the cave's own (NT.CaveArt.torch(), their flames NT.CaveArt.flame()): at ROOM.torches
 *   knife()      a throwing knife in the air, point first (to the right); stuck(): one in the ice, its point in
 *   held         NT.Characters.ITEMS.dagger: one in your hand, back over your shoulder, about to go
 *
 * Everything is cached.
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer, Utils } = NT;
  const C = (h) => Color.toInt(h);
  const { clamp, hash2 } = Utils;
  const bayer = PixelBuffer.bayer;
  const CA = NT.CaveArt;
  const W = NT.Config.width, H = NT.Config.height;

  const FLOOR = 262; // the floor's line (the dialogue box comes up to 282: you can see everyone's feet)
  const ROOM = {
    bars: 150, // the middle of the bars: the cell's front, seen end on (a few bars deep), the cave on the other side
    barsHalf: 8, // (how far either side of that they go)
    doorTop: FLOOR - 62, // the top of the doorway in them (the door's lying flat inside it, where it fell)
    wall: 520, // the face of the far wall (ice)
    roof: 112, // the underside of the rock over the cell
    ring: { x: 517, y: FLOOR - 50 }, // the iron ring in the far wall (its middle): she hangs from it by two chains
    torches: [244, 364, 484], // the sconces on the back wall (where their flames are)
    outTorch: 64, // ...and one out in the cave
    torchY: 170, // (the bottom of the flames: as high up as the cave's)
  };

  const ROCK = ['#0c1018', '#161c28', '#222a3a', '#30394e', '#434e68', '#5a6884', '#7688a6'];
  const STONE = ['#10141e', '#1a202e', '#262e40', '#343e54', '#465270', '#5c6a8a', '#7a8aa8'];
  const DEEP = ['#0a1224', '#101d38', '#182a4e', '#213a66', '#2d4e82', '#3f68a2', '#5c8ac2'];
  const FROST = ['#2c4466', '#46648e', '#6a8cb8', '#9cbcde', '#d0e6fa', '#f2faff'];
  const SNOW = ['#4a6488', '#6a86ac', '#90aacc', '#bcd0e8', '#e0ecf8', '#f8fcff'];
  const STRAW = ['#2e2418', '#4a3a24', '#6a5432', '#8c7044', '#ae8e58', '#cbb074'];
  const WOOD = ['#1e1416', '#322226', '#4a342e', '#664a3a', '#86644a', '#a47e5c'];
  const IRON = CA.IRON;
  const ints = (r) => r.map(C);

  /** Pick from a ramp by a level 0-1, dithered between neighbours. */
  function shadeAt(ramp, L, x, y) {
    const t = clamp(L, 0, 1) * (ramp.length - 1);
    let k = Math.floor(t);
    if (t - k > bayer(x, y)) k++;
    return ramp[Math.min(ramp.length - 1, k)];
  }
  /** Smooth value noise (0-1). */
  function noise2(x, y, seed = 0) {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const at = (a, b) => hash2(a + seed * 57, b + seed * 131);
    return (at(xi, yi) * (1 - u) + at(xi + 1, yi) * u) * (1 - v) + (at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u) * v;
  }

  // --- the room --------------------------------------------------------------------------------------------------

  function room() {
    const buf = new PixelBuffer(W, H);
    const rock = ints(ROCK), stone = ints(STONE), deep = ints(DEEP), frost = ints(FROST), snow = ints(SNOW), iron = ints(IRON);
    const straw = ints(STRAW), wood = ints(WOOD);
    const R = ROOM, x0 = R.bars - R.barsHalf, x1 = R.bars + R.barsHalf; // (the bars, end on)
    const roofAt = (x) => R.roof + Math.round(5 * noise2(x * 0.05, 1.5, 3) + 3 * Math.sin(x * 0.021));
    const caveTop = (x) => 64 + Math.round(18 * noise2(x * 0.03, 0.5, 9)); // (the cave's roof, outside: higher)
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        let c;
        if (x <= x1 && y >= FLOOR) {
          // the floor out there, and under the bars: rock, a drift of snow blown in along it
          const L = 0.26 + (noise2(x * 0.1, y * 0.4, 5) - 0.5) * 0.16 - (y - FLOOR) * 0.005;
          const drift = y < FLOOR + 2 + Math.round(3 * noise2(x * 0.07, 3.3, 6));
          c = y === FLOOR ? snow[3] : drift ? shadeAt(snow, 0.25 + noise2(x * 0.2, y * 0.3, 7) * 0.3, x, y) : shadeAt(stone, L, x, y);
        } else if (x < x0 || (x <= x1 && y >= R.doorTop)) {
          // the cave outside (through the doorway, too): bare rock, rough and cracked, going off into the dark
          if (y < caveTop(x)) c = shadeAt(rock, 0.1 + noise2(x * 0.06, y * 0.06, 2) * 0.1, x, y);
          else {
            const n = noise2(x * 0.045, y * 0.06, 4) * 0.6 + noise2(x * 0.15, y * 0.2, 5) * 0.4;
            const crack = Math.abs(noise2(x * 0.03, y * 0.05, 12) - 0.5) < 0.022;
            c = crack ? rock[0] : shadeAt(rock, 0.16 + n * 0.3 + Math.max(0, (y - FLOOR + 30) / 30) * 0.06, x, y);
          }
        } else if (x <= x1) {
          // behind the bars, over the doorway: the dark of the cave beyond (the bars go on it after)
          c = y < roofAt(x) ? shadeAt(rock, 0.3 + noise2(x * 0.04, y * 0.05, 11) * 0.2, x, y) : shadeAt(rock, 0.14, x, y);
        } else if (x >= R.wall) {
          // the far wall: glacier ice, cracked, frost on it
          const crack = noise2(x * 0.3, y * 0.08, 8) > 0.82 ? 0.25 : 0;
          const L = 0.42 + noise2(x * 0.05, y * 0.03, 7) * 0.3 + (x - R.wall < 2 ? 0.18 : 0) + crack;
          c = shadeAt(deep, L - (y >= FLOOR ? 0.22 : 0), x, y);
        } else if (y < roofAt(x)) {
          // the rock over the cell (its underside catching the light from below)
          const edge = roofAt(x) - y;
          c = edge === 1 ? rock[4] : shadeAt(rock, 0.32 + noise2(x * 0.04, y * 0.05, 11) * 0.26 - Math.min(0.15, (edge - 2) * 0.004), x, y);
        } else if (y >= FLOOR) {
          // the floor: stone flags, frost in the cracks between them
          const row = Math.floor((y - FLOOR) / 7), off = (row % 2) * 13;
          const L = 0.36 + hash2(Math.floor((x + off) / 26), row) * 0.18 - (y - FLOOR) * 0.008;
          const seam = (x + off) % 26 === 0 || (y - FLOOR) % 7 === 6;
          c = y === FLOOR ? stone[4] : seam ? frost[1] : shadeAt(stone, L, x, y);
        } else {
          // the back wall: big rough-cut blocks, darker up under the roof - and ice run down them from it in places,
          // frozen in drips
          const row = Math.floor((FLOOR - y) / 18), off = (row % 2) * 17;
          const L = 0.3 + hash2(Math.floor((x + off) / 34), row + 40) * 0.16 - Math.max(0, (R.roof + 40 - y) / 40) * 0.12;
          const seam = (x + off) % 34 === 0 || (FLOOR - y) % 18 === 0;
          const run = noise2(x * 0.11, 0.5, 19), top = roofAt(x);
          const bottom = run > 0.6 ? top + 6 + ((run - 0.6) / 0.4) * 60 + noise2(x * 0.6, 1.1, 22) * 9 : 0;
          if (y < bottom) {
            const k = (y - top) / (bottom - top);
            c = bottom - y < 1.5 ? frost[3] : shadeAt(deep, 0.5 - k * 0.2 + noise2(x * 0.4, y * 0.05, 20) * 0.16, x, y);
          } else c = seam ? stone[0] : shadeAt(stone, L, x, y);
        }
        buf.set(x, y, c);
      }
    }
    // icicles off the roof; frost along the foot of the back wall
    for (let x = x1 + 6; x < R.wall - 4; x += 5 + Math.floor(hash2(x, 3) * 9)) {
      const len = 3 + Math.floor(hash2(x, 4) * 9), top = roofAt(x);
      for (let k = 0; k < len; k++) buf.set(x, top + k, k < len - 2 ? frost[2] : frost[4]);
      if (len > 6) buf.set(x + 1, top, frost[1]);
    }
    for (let x = x1 + 1; x < R.wall; x++) {
      const n = Math.round(1 + 2 * noise2(x * 0.12, 7.5, 21));
      for (let k = 0; k < n; k++) buf.set(x, FLOOR - 1 - k, k === n - 1 ? frost[3] : frost[2]);
    }
    // the far wall's edge (where the light catches it), frost down its face; the ring's staple, and the ring
    for (let y = roofAt(R.wall - 1); y < FLOOR; y++) buf.set(R.wall, y, deep[5]);
    for (let y = R.roof + 4; y < FLOOR; y += 3) if (hash2(y, 9) > 0.5) buf.set(R.wall + 1, y, frost[3]);
    const rx = R.ring.x, ry = R.ring.y;
    buf.rect(rx + 1, ry - 4, 3, 2, iron[2]); // (the staple, into the ice)
    buf.set(rx + 3, ry - 4, iron[4]);
    for (const [dx, dy, k] of [[-1, -2, 5], [0, -3, 6], [1, -3, 5], [2, -2, 4], [2, -1, 4], [2, 0, 3], [1, 1, 3], [0, 1, 4], [-1, 1, 4], [-2, 0, 5], [-2, -1, 5]]) buf.set(rx + dx, ry + dy, iron[k]);
    // a bucket in the corner by the ice; old straw scattered about, more of it along the back
    buf.rect(R.wall - 34, FLOOR - 9, 9, 9, wood[2]);
    buf.vline(R.wall - 26, FLOOR - 9, FLOOR - 1, wood[1]);
    buf.hline(R.wall - 35, R.wall - 25, FLOOR - 9, wood[4]);
    buf.hline(R.wall - 34, R.wall - 26, FLOOR - 6, iron[3]);
    buf.hline(R.wall - 34, R.wall - 26, FLOOR - 3, iron[2]);
    for (let i = 0; i < 90; i++) {
      const x = x1 + 30 + Math.floor(hash2(i, 31) * (R.wall - x1 - 60)), y = FLOOR - 1 + Math.floor(hash2(i, 32) * 4);
      const len = 2 + Math.floor(hash2(i, 33) * 4), up = hash2(i, 34) > 0.5;
      for (let k = 0; k < len; k++) buf.set(x + k, y - (up ? Math.floor(k / 2) : 0), straw[2 + Math.floor(hash2(i, k) * 3)]);
    }
    // the bars: four deep, up from the doorway into the rock (frost on them); the iron over the doorway, and a rail
    // along the bottom where it isn't
    for (let x = x0 + 1; x < x1; x += 4) {
      const top = roofAt(x) - 6, bottom = R.doorTop - 2;
      buf.vline(x, top, bottom, iron[3]);
      buf.vline(x + 1, top, bottom, iron[4]);
      for (let y = top + 6; y < bottom - 2; y += 9) if (hash2(x, y) < 0.45) buf.set(x + 1, y, frost[5]);
    }
    buf.rect(x0, R.doorTop - 4, x1 - x0 + 1, 4, iron[3]);
    buf.hline(x0, x1, R.doorTop - 4, iron[5]);
    buf.hline(x0, x1, R.doorTop - 1, iron[1]);
    buf.rect(x0, roofAt(x0) - 2, x1 - x0 + 1, 3, iron[2]); // (where they go into the rock)
    // ...the doorway's hinges, torn (the door went over, off them)
    buf.rect(x1 - 1, R.doorTop + 4, 3, 3, iron[4]);
    buf.set(x1 + 1, R.doorTop + 7, iron[2]);
    buf.rect(x1 - 1, FLOOR - 14, 3, 3, iron[4]);
    buf.set(x1 + 2, FLOOR - 12, iron[2]);
    // the door, flat on its back across the floor inside: its frame on edge, the ends of its bars, its hasp
    const d0 = x1 + 3, d1 = x1 + 3 + 60;
    buf.rect(d0, FLOOR - 3, d1 - d0, 3, iron[2]);
    buf.hline(d0, d1 - 1, FLOOR - 3, iron[4]);
    for (let x = d0 + 3; x < d1 - 2; x += 5) buf.set(x, FLOOR - 2, iron[0]);
    buf.rect(d1 - 3, FLOOR - 5, 4, 2, iron[3]);
    buf.set(d1 - 3, FLOOR - 5, iron[5]);
    for (let i = 0; i < 8; i++) buf.set(d0 + Math.floor(hash2(i, 41) * 60), FLOOR - 4, frost[3 + (i % 2)]); // (ice knocked off it)
    return buf.toCanvas();
  }

  // --- the knives ----------------------------------------------------------------------------------------------

  const KNIFE_MAP = { K: '#c8d2e4', k: '#7a8498', w: '#f2f6ff', G: '#c09a4a', B: '#5a3a22', b: '#3a2414' };

  /** A throwing knife in the air, point first to the right (its point at the right end of the middle row). */
  function knife() {
    return NT.Sprite.fromTemplate(`
      .....KK.
      bBGkKKKw
    `, KNIFE_MAP);
  }

  /** One stuck in the ice: its point in (to the right), its grip and guard sticking out. Its right edge is the ice's face. */
  function stuck() {
    return NT.Sprite.fromTemplate(`
      ....K
      bBGkK
    `, KNIFE_MAP);
  }

  // in your hand: back over your shoulder, point up, about to go (your fist round its grip)
  NT.Characters.ITEMS.dagger = { ax: 1, ay: 5, rows: NT.Sprite.rows(`
    .w
    kK
    kK
    kK
    GG
  `), map: KNIFE_MAP };

  // --- cache -------------------------------------------------------------------------------------------------------

  const cache = new Map();
  const kept = (name, make) => () => {
    let c = cache.get(name);
    if (!c) cache.set(name, (c = make()));
    return c;
  };

  NT.CellArt = {
    FLOOR, ROOM, IRON,
    room: kept('room', room),
    knife: kept('knife', knife),
    stuck: kept('stuck', stuck),
  };
})(window.NT);
