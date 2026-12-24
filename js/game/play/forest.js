/*
 * The greenever forest, as a place you walk through: flat moss underfoot (the physics), and everything
 * you see. Painted with NT.ForestArt.
 *
 *   far off     light, and trees in it: rank behind rank of them, each further one thinner, paler and
 *               slower, with gaps to see the next one through. They all run straight up out of sight
 *   overhead    leaves, at three depths, with a little sky in the gaps. The sun comes down through them in
 *               long slanting beams (beams: some far off, some right here) and lands in pools on the ground
 *   the ground  bands of it running away from you: the nearer a band, the faster it slides by (yours,
 *               the walking line, moves with you, and has a faint trail along it)
 *   on it       the big trees, bushes, ferns, flowers, toadstools, mossy rocks, stumps, fallen logs,
 *               saplings - and the burnt patch where you landed. The grass comes up over your feet
 *   up close    trees right by the camera, that go past in front of you as you walk (you can see through
 *               one while there's something behind it you'd want to see: this.watch), ferns, hanging leaves
 *   in the air  leaves coming down, pollen in the light, butterflies (up out of your way as you pass), birds
 *   the bushes  any of them can rustle (rustle): that's all you ever see of whatever it is
 *
 *   the gate    a long way further on still (GATE_AT), a wall in the trees - off behind the nearest of them,
 *               a round tower at the end of it - and in it a gate, right across your way, so tall it goes up
 *               out of sight (js/art/gate-art.js; what happens there is js/game/play/forest-gate.js). As far
 *               as you can go (maxX): there's no getting round it. (The forest round the back of the kingdom,
 *               outside its other gate, is this painting too - js/game/play/backwoods.js - with no wall off
 *               in the trees: walled)
 *
 * Up to the gate it's endless: the bands are tiles that wrap, and what's on them comes from the stretch
 * it's in (the same every time you pass). To the left, a little way behind where you landed, the trunk of
 * one tree as wide as a house (minX). lift: how far the view's looking up (the gate's; px) - the leaves
 * coming down stay where they are on the screen, and the big trees go on up past the tops of their sprites
 * (trunkUp), through a bough of their own leaves (roofUp: the roof's, upside down on top of it).
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer, Utils, ForestArt: A } = NT;
  const C = (h) => Color.toInt(h);
  const { rand, pick, clamp, damp, TAU } = Utils;
  const W = NT.Config.width, H = NT.Config.height;
  const TILE = A.TILE;

  const FLOOR = 274; // the walking line: where your feet are
  const GROUND = 230; // the far edge of the ground you walk on
  const START = 1000; // where the red blast sets you down
  const EDGE = START - 80; // the giant tree behind you: as far back as you can go
  const GUARD_AT = START + 360; // far enough along: you go on your guard
  const RUSTLE_AT = GUARD_AT + 7200; // a long, long way in (further than the desert is long): the bushes
  const GATE_AT = RUSTLE_AT + 3000; // further on still: the middle of the gate (it's 360 px across)
  // the wall the gate's in: further back than the gate (it slides by at f), its foot at y; it runs off
  // `long` px to the left of the gate to a round tower (and on, to the right, out of sight)
  const WALL = { f: 0.914, y: 250, long: 560, haze: 0.14 };
  const CHUNK = 480; // the forest's made a stretch this wide at a time
  const SEEN = 130; // how far past the edges of the screen things are still drawn (the widest of them's half as wide)

  /** How fast something on the ground at screen row y slides past, compared to the walking line. */
  const rowFactor = (y) => Math.max(0.86, 1 + (y - FLOOR) * 0.0036);

  // the bands of ground, far to near: [top, bottom); the walking line's band moves exactly with you
  const BANDS = [230, 234, 239, 244, 250, 257, 266, 281, 289, 298, 308, 319, 331, 345, 360];
  const GRASS = ['#173b33', '#215039', '#2f6a3d', '#428441', '#5da048', '#84bf52', '#b4de68'];

  // what can turn up on each row of the ground, and how often ([kind, weight])
  const ROWS = [
    { id: 'far', y: [235, 244], gap: [14, 46], haze: 0.3, kinds: [['bush', 6], ['fern', 3], ['sapling', 3], ['rock', 1], ['tuft', 3], ['tree', 1.1]] },
    { id: 'trees', y: [249, 256], gap: [170, 360], kinds: [['tree', 1]] },
    { id: 'back', y: [256, 267], gap: [16, 60], clear: 46, kinds: [['bush', 5], ['fern', 7], ['tuft', 8], ['flowers', 4], ['toadstools', 1.6], ['rock', 1.5], ['stump', 0.7], ['log', 0.6], ['sapling', 1.6], ['oldArrow', 0.3]] },
    { id: 'front', y: [287, 300], gap: [26, 84], clear: 60, front: true, kinds: [['tuft', 8], ['fern', 5], ['flowers', 5], ['toadstools', 1.5], ['rock', 1], ['lowBush', 1.5]] },
    { id: 'near', y: [312, 334], gap: [60, 190], clear: 60, front: true, kinds: [['fern', 5], ['tuft', 5], ['lowBush', 3], ['flowers', 3], ['rock', 1], ['log', 0.4]] },
  ];
  const SPRITES = {
    tree: (r) => A.tree(r.int(0, 9)),
    sapling: (r) => A.sapling(r.int(0, 7)),
    bush: (r) => A.bush(r.int(0, 11)),
    lowBush: (r) => A.bush(r.int(12, 16)),
    fern: (r) => A.fern(r.int(0, 6)),
    tuft: (r) => A.tuft(r.int(0, 8)),
    flowers: (r) => A.flowers(r.int(0, 9)),
    toadstools: (r) => A.toadstools(r.int(0, 5)),
    rock: (r) => A.rock(r.int(0, 6)),
    stump: (r) => A.stump(r.int(0, 3)),
    log: (r) => A.log(r.int(0, 3)),
    oldArrow: (r) => A.oldArrow(r.int(0, 2)),
  };
  // (they cast a shadow: how wide, next to the sprite)
  const SHADOW = { tree: 0.42, bush: 0.86, lowBush: 0.86, rock: 0.9, stump: 0.7, log: 0.9, sapling: 0.3 };

  // where things happen: it's bare round there (and no tree goes past in front) - in this forest; the bit of it round the
  // back of the elven kingdom has its own (js/game/play/backwoods.js: this.scenes). The bushes that rustle are always there
  const SCENES = [START, GUARD_AT, RUSTLE_AT, GATE_AT];
  const RUSTLERS = [{ at: RUSTLE_AT, dx: -150, seed: 1 }, { at: RUSTLE_AT, dx: -84, seed: 4 }];
  /** Where a row has something that's to be dx px from x, with the view on x. */
  const rowX = (x, f, dx = 0) => W / 2 + (x - W / 2) * f + dx;

  // the trees right by the camera: how fast they go past, and how far apart they are (as they go past)
  const FORE = { f: 1.8, every: 1150, spread: 520 };
  // sunbeams: far off (behind the nearest rank of trees), and right here
  const BEAMS = [
    { f: 0.3, every: 150, w: [26, 44, 64], foot: [196, 226], alpha: [0.2, 0.36] },
    { f: 1, every: 190, w: [20, 34, 52], foot: [258, 300], alpha: [0.3, 0.52] },
  ];

  // moss and leaves kicked up off the ground (for NT.VFX's dust and quakes, out here)
  const DUST = ['#cfe58a', '#8fb85a', '#5f8a48'];
  const DEBRIS = ['#8cc152', '#5d8f43', '#735a3c', '#4a3a2c'];
  const LEAFY = ['#9bd554', '#6cb544', '#48923d', '#d3f285'];

  /** A sprite pushed back into the haze (for the far row). */
  const hazeCache = new WeakMap();
  function hazed(canvas, k) {
    let c = hazeCache.get(canvas);
    if (c) return c;
    c = NT.Sprite.tinted(canvas, A.HAZE, k);
    hazeCache.set(canvas, c);
    return c;
  }

  /** A canvas, upside down. */
  function flipped(c) {
    const out = NT.Sprite.canvas(c.width, c.height), x = out.getContext('2d');
    x.translate(0, c.height);
    x.scale(1, -1);
    x.drawImage(c, 0, 0);
    return out;
  }

  // a big tree going on up past the top of its sprite (looking up the gate): its top few rows - just the trunk -
  // over and over, every other time upside down (so they meet); UP px of it
  const UP = { h: 400, band: 24 };
  const upCache = new WeakMap();
  function trunkUp(s) {
    let up = upCache.get(s);
    if (up) return up;
    const d = s.getContext('2d').getImageData(0, 0, s.width, 1).data;
    let a = s.width, b = -1;
    for (let k = 0; k < s.width; k++) if (d[k * 4 + 3] > 0) { a = Math.min(a, k); b = k; }
    const w = Math.max(1, b - a + 1), c = NT.Sprite.canvas(w, UP.h), x = c.getContext('2d');
    for (let k = 0; k * UP.band < UP.h; k++) {
      const y = UP.h - (k + 1) * UP.band;
      x.save();
      if (k % 2 === 0) {
        x.translate(0, y + UP.band);
        x.scale(1, -1);
        x.drawImage(s, a, 0, w, UP.band, 0, 0, w, UP.band);
      } else x.drawImage(s, a, 0, w, UP.band, 0, y, w, UP.band);
      x.restore();
    }
    up = { canvas: c, x: a };
    upCache.set(s, up);
    return up;
  }

  /** A whole number for a stretch (so each stretch always comes out the same). */
  const stretchSeed = (row, n) => ((Math.imul(n | 0, 0x9e3779b1) ^ Math.imul(row + 7, 0x85ebca6b)) >>> 0) || 1;

  /** Smooth noise (0-1) that comes round again every TILE px: `cells` lumps across it, each `tall` px deep. */
  function wrapNoise(x, y, cells, tall, seed) {
    const fx = (x / TILE) * cells, fy = y / tall;
    const xi = Math.floor(fx), yi = Math.floor(fy), tx = fx - xi, ty = fy - yi;
    const u = tx * tx * (3 - 2 * tx), v = ty * ty * (3 - 2 * ty);
    const at = (a, b) => Utils.hash2((a % cells) + seed * 57, b + seed * 131);
    return (at(xi, yi) * (1 - u) + at(xi + 1, yi) * u) * (1 - v) + (at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u) * v;
  }

  let painted = null; // everything painted for it (the first time you land here, then kept)
  // what's painted the first time it's seen: the big ones are done ahead of time instead, one a frame (it'd stutter)
  const ahead = [];
  for (let i = 0; i < 10; i++) ahead.push(() => A.tree(i));
  for (let i = 0; i < 4; i++) ahead.push(() => A.foreTree(i), () => A.log(i), () => A.stump(i));
  for (let i = 0; i < 17; i++) ahead.push(() => A.bush(i));
  for (let i = 0; i < 8; i++) ahead.push(() => A.sapling(i), () => A.rock(i % 7));
  for (const w of BEAMS[1].w.concat(BEAMS[0].w)) for (let i = 0; i < 3; i++) ahead.push(() => A.beam(w, 300, i));

  class Forest {
    constructor(game) {
      this.game = game;
      this.floor = FLOOR;
      this.minX = EDGE + 14; // (you stop with your back to the tree)
      this.maxX = GATE_AT + 90; // (the gate)
      this.width = Infinity;
      this.lift = 0; // how far up the view's looking (px)
      this.sun = 1; // how much sun there is (0-1)
      this.gloom = null; // the black fog, where there is any (js/game/play/dark-forest.js)
      this.scenes = SCENES; // (where it's bare)
      this.walled = true; // (the kingdom's wall in the trees, near the gate: not when this is just the forest outside its back gate)
      // the moss under your feet, all the way; the giant tree behind you
      this.solids = [{ x: -1e9, y: FLOOR, w: 2e9, h: 200 }, { x: EDGE - 4000, y: -2000, w: 4000, h: 4000 }];
      this.platforms = [];
      this.time = 0;
      this.particles = new NT.ParticleSystem(260);
      this.chunks = ROWS.map(() => new Map());
      this.light = BEAMS.map(() => new Map());
      this.lastX = null;
      this.stepAcc = 0;
      this.birds = []; // startled out of the trees, or just passing
      this.nextBirds = rand(6, 14);
      this.scorched = false; // the burnt patch where you landed (set by the landing)
      this.smoke = 0; // ...smoking from the blast (seconds left)
      this.you = -1e9; // where you are
      this.watch = []; // where there's something you'd want to see (x): the trees in front thin out over it
      this.veil = new Map(); // how see-through each of those is just now
      if (!painted) painted = this.paint();
      Object.assign(this, painted);
    }

    get quality() {
      return this.game.quality;
    }

    // --- painting (once) ---------------------------------------------------------------------

    paint() {
      const out = {};
      const h = GROUND + 6;
      out.sky = A.light(W, h);
      // far to near: each rank of trees with the next one showing between them
      out.far = [
        { canvas: A.trunks({ h, base: 194, seed: 3, w: [3, 6], gap: [12, 34], haze: 0.72, glare: 0.95, under: 6, fill: '#b5d88c' }), y: 0, f: 0.06 },
        { canvas: A.canopy({ h: 62, seed: 2, haze: 0.62, holes: 0.16, size: 13, sky: 130 }), y: 0, f: 0.09 },
        { canvas: A.trunks({ h, base: 201, seed: 8, w: [6, 10], gap: [24, 64], haze: 0.54, glare: 0.8, branches: 0.25, under: 8, fill: '#9acb78' }), y: 0, f: 0.14 },
        { canvas: A.canopy({ h: 74, seed: 5, haze: 0.42, holes: 0.26, size: 16, sky: 110 }), y: 0, f: 0.2 },
        { canvas: A.trunks({ h, base: 210, seed: 14, w: [10, 16], gap: [46, 108], haze: 0.36, glare: 0.62, branches: 0.4, under: 11, fill: '#7cb762' }), y: 0, f: 0.27 },
        'beams',
        { canvas: A.trunks({ h, base: 222, seed: 21, w: [17, 27], gap: [86, 190], haze: 0.19, glare: 0.42, branches: 0.5, under: 14, fill: '#5b9c50' }), y: 0, f: 0.45 },
        { canvas: A.canopy({ h: 66, seed: 9, haze: 0.2, holes: 0.34, size: 19, sky: 90 }), y: 0, f: 0.6 },
      ];
      out.roof = A.canopy({ h: 58, seed: 12, haze: 0, holes: 0.36, size: 21, sky: 60 }); // (the big trees' own)
      // ...and the same leaves upside down (no sky in them), on top of those: looking up the gate, they're a bough
      // the trunks go up through, not a line across the screen
      out.roofUp = flipped(A.canopy({ h: 58, seed: 12, haze: 0, holes: 0.36, size: 21, sky: 0 }));
      out.ground = this.paintGround();
      out.bands = BANDS.slice(0, -1).map((y0, i) => {
        const y1 = BANDS[i + 1];
        return { y0, y1, f: y0 <= FLOOR && FLOOR < y1 ? 1 : rowFactor((y0 + y1) / 2) };
      });
      out.blades = this.paintBlades();
      out.giant = A.giant(FLOOR + 6);
      out.lip = A.lip(44, 4);
      out.fringe = A.fringe(50, 3);
      out.farBuf = NT.Sprite.canvas(W, h);
      return out;
    }

    /**
     * The ground: a band at a time, each its own strip of moss and grass (they slide at different speeds) - hazy far off,
     * in the shade close up, with sun coming through on it here and there, dead leaves, and a trail along the walking line.
     */
    paintGround() {
      const h = H - GROUND;
      const buf = new PixelBuffer(TILE, h);
      const rng = new Utils.Random(41);
      const litter = ['#8f7a3a', '#b4862c', '#6e4c2a', '#a2602c', '#c8b04a'].map(C);
      for (let b = 0; b < BANDS.length - 1; b++) {
        const y0 = BANDS[b] - GROUND, y1 = BANDS[b + 1] - GROUND, bh = y1 - y0;
        const far = Math.max(0, (FLOOR - BANDS[b + 1]) / (FLOOR - GROUND)); // 1 at the far edge, 0 by the walking line
        const near = Math.max(0, (BANDS[b] - FLOOR) / (H - FLOOR));
        const pal = GRASS.map((c) => C(Color.mix(c, A.HAZE, far * 0.3)));
        const dirt = A.EARTH.map((c) => C(Color.mix(c, A.HAZE, far * 0.3)));
        for (let y = y0; y < y1; y++) {
          const sy = y + GROUND;
          const trail = 1 - Math.abs(sy - (FLOOR + 1)) / 9; // (worn down the middle)
          const in2 = Math.min(1, (Math.min(y - y0, y1 - 1 - y) + 0.6) / (bh * 0.42)), amp = 0.3 + 0.7 * in2; // (plainer toward its edges: they don't line up with the next band's)
          for (let x = 0; x < TILE; x++) {
            const lump = wrapNoise(x, sy, 46, 6 + b * 0.5, b), fine = wrapNoise(x, sy, 260, 2, b + 20);
            const sun = wrapNoise(x, sy * 1.6, 30, 11, 77);
            let L = 0.47 - near * 0.2 + ((lump - 0.5) * 0.36 + (fine - 0.5) * 0.3) * amp;
            if (sun > 0.6) L += Math.min(0.3, (sun - 0.6) * 2.4) * amp; // (dappled: the sun gets through here and there)
            if (trail > 0 && trail * 0.75 + (lump - 0.5) * 1.1 + (fine - 0.5) * 0.7 > 0.42) buf.set(x, y, A.shadeAt(dirt, L + 0.1, x, sy));
            else buf.set(x, y, A.shadeAt(pal, L, x, sy));
          }
        }
        // blades of grass standing up in it
        for (let i = 0; i < TILE / (5.5 - b * 0.14); i++) {
          const x = rng.int(0, TILE - 1), y = y0 + rng.int(1, Math.max(1, bh - 1)), n = Math.min(y - y0, rng.int(1, 2 + Math.round(b * 0.22)));
          const c = pal[rng.pick([1, 2, 4, 5, 5, 6])];
          for (let k = 0; k <= n; k++) A.put(buf, x, y - k, c);
        }
        // dead leaves
        for (let i = 0; i < 16 + b * 9; i++) {
          const x = rng.int(0, TILE - 1), y = y0 + rng.int(0, bh - 1), c = rng.pick(litter);
          A.put(buf, x, y, c);
          if (b > 4) A.put(buf, x + 1, y, c);
          if (b > 8 && y + 1 < y1) A.put(buf, x, y + 1, c);
        }
      }
      return buf.toCanvas();
    }

    /** The grass along the walking line that your feet are in (drawn over them). */
    paintBlades() {
      const buf = new PixelBuffer(TILE, 8);
      const rng = new Utils.Random(52);
      const pal = GRASS.map(C);
      for (let x = 0; x < TILE; x++) {
        const thick = wrapNoise(x, 3, 70, 9, 31);
        if (thick < 0.4 || !rng.chance(0.5)) continue;
        const n = rng.int(1, 2 + Math.round((thick - 0.4) * 6)), c = pal[rng.pick([2, 3, 4, 5])], lean = rng.chance(0.3) ? rng.pick([-1, 1]) : 0;
        for (let k = 0; k < n; k++) A.put(buf, x + (k === n - 1 ? lean : 0), 7 - k, k === n - 1 && n > 2 ? pal[6] : c);
      }
      return buf.toCanvas();
    }

    // --- what's out there --------------------------------------------------------------------

    /** The things on a row of ground in one stretch of it (made the first time it's needed, then kept). */
    stretch(r, n) {
      const map = this.chunks[r];
      let list = map.get(n);
      if (list) return list;
      const row = ROWS[r];
      const rng = new Utils.Random(stretchSeed(r, n));
      const total = row.kinds.reduce((s, k) => s + k[1], 0);
      let trees = 0;
      list = [];
      let x = n * CHUNK + rng.int(0, row.gap[0]);
      while (x < (n + 1) * CHUNK) {
        let roll = rng.next() * total, kind = row.kinds[0][0];
        for (const [k, w] of row.kinds) {
          if ((roll -= w) < 0) {
            kind = k;
            break;
          }
        }
        const y = rng.int(row.y[0], row.y[1]);
        // (the big trees go round in turn: never the same one twice in a row)
        let sprite = kind === 'tree' ? A.tree((((n * 3 + r * 5 + trees++) % 10) + 10) % 10) : SPRITES[kind](rng);
        if (row.haze) sprite = hazed(sprite, row.haze);
        list.push({ kind, x, y, sprite, until: 0 }); // (until: rustling until then)
        x += rng.int(row.gap[0], row.gap[1]);
      }
      if (row.id === 'back') {
        const f = rowFactor((row.y[0] + row.y[1]) / 2);
        for (const b of RUSTLERS) {
          const bx = Math.round(rowX(b.at, f, b.dx));
          if (Math.floor(bx / CHUNK) !== n) continue;
          list = list.filter((o) => Math.abs(o.x - bx) > 34);
          list.push({ kind: 'bush', x: bx, y: row.y[1] - 3, sprite: A.bush(b.seed), until: 0 });
        }
      }
      map.set(n, list);
      return list;
    }

    /** Everything on a row that's on screen now, with where it is on screen. */
    visible(r, camX) {
      const row = ROWS[r];
      const f = rowFactor((row.y[0] + row.y[1]) / 2);
      const view = camX * f;
      const bare = row.clear ? this.scenes.map((x) => rowX(x, f)) : [];
      const wall = rowX(EDGE, f);
      const out = [];
      for (let n = Math.floor((view - SEEN) / CHUNK); n <= Math.floor((view + W + SEEN) / CHUNK); n++) {
        for (const o of this.stretch(r, n)) {
          if (bare.some((x) => Math.abs(o.x - x) < row.clear)) continue;
          if (!row.haze && !row.front && o.x < wall + 24) continue;
          const sx = Math.round(o.x - view);
          if (sx < -SEEN || sx > W + SEEN) continue;
          out.push({ o, sx });
        }
      }
      return out;
    }

    /** The sunbeams in a stretch of one depth of them (made the first time they're needed, then kept). */
    beams(i, n) {
      const map = this.light[i];
      let b = map.get(n);
      if (b) return b;
      const B = BEAMS[i], rng = new Utils.Random(stretchSeed(60 + i, n));
      b = { x: (n + rng.range(0.05, 0.85)) * B.every, w: rng.pick(B.w), seed: rng.int(0, 2), foot: rng.int(B.foot[0], B.foot[1]), alpha: rng.range(B.alpha[0], B.alpha[1]), ph: rng.range(0, TAU), on: rng.chance(0.82) };
      map.set(n, b);
      return b;
    }

    /** The bush nearest to x (on the screen, behind the walking line) rustles: it shakes, and leaves come off it. hard: 0-1. */
    rustle(x, camX, hard = 1) {
      let best = null, bd = 1e9;
      const r = ROWS.findIndex((row) => row.id === 'back');
      for (const v of this.visible(r, camX)) {
        if (v.o.kind !== 'bush') continue;
        const d = Math.abs(v.sx + camX - x);
        if (d < bd) {
          bd = d;
          best = v;
        }
      }
      if (!best || bd > 220) return null;
      const o = best.o, wx = best.sx + camX, top = o.y - o.sprite.height;
      o.until = this.time + 0.6 + hard * 0.5;
      o.hard = hard;
      for (let i = 0; i < 8 + hard * 18; i++) {
        this.particles.spawn({ x: wx + rand(-0.4, 0.4) * o.sprite.width, y: top + rand(0, o.sprite.height * 0.5), vx: rand(-60, 60), vy: -rand(40, 150) * (0.4 + hard * 0.6), ay: 190, drag: 1.2, life: rand(0.8, 1.6), colors: ['#f6ffb8', '#d3f285', '#9bd554'], size: pick([1, 2]), sprite: i % 2 ? A.leaf(pick([0, 1, 3]), i) : null, wobble: 2, floor: o.y, layer: 0, force: true });
      }
      return { x: wx, y: o.y, top };
    }

    /** Birds going up out of the trees round x (startled), or a few passing over, far off. */
    startle(camX, n = 9) {
      for (let i = 0; i < n; i++) this.birds.push({ x: rand(0.15, 0.85) * W, y: rand(60, 170), vx: rand(30, 90) * (Math.random() < 0.5 ? -1 : 1), vy: -rand(34, 80), t: rand(0, 1), wait: rand(0, 0.5) });
    }

    // --- the loop ----------------------------------------------------------------------------

    update(dt, camX, player) {
      this.time += dt;
      if (ahead.length) ahead.shift()();
      this.particles.density = this.quality.particleDensity;
      this.particles.update(dt);
      if (player) this.trackSteps(player);
      this.you = player ? player.x : -1e9;
      // pollen, hanging in the light
      if (this.quality.ambient && Math.random() < dt * 9 * this.sun) {
        this.particles.spawn({ x: camX + rand(-20, W + 20), y: rand(70, 300), vx: rand(-9, 2), vy: rand(-5, 6), life: rand(4, 8), colors: ['#ffffe0', '#f6f2a0', '#d8e87a', '#f6f2a0'], size: 1, wobble: 5, wobbleSpeed: rand(0.6, 1.4), layer: Math.random() < 0.4 ? 1 : 0 });
      }
      // what's burnt goes on smoking, for a while after the landing
      if (this.smoke > 0) {
        this.smoke -= dt;
        if (Math.random() < dt * 14 * Math.min(1, this.smoke / 3)) {
          this.particles.spawn({ x: START + rand(-22, 22), y: FLOOR - 1, vx: rand(-5, 5), vy: -rand(14, 30), drag: 0.4, life: rand(1.4, 2.8), colors: ['#6e7668', '#8c9684', '#b4bea4'], size: 2, layer: 0, force: true });
        }
      }
      for (const b of this.birds) {
        if ((b.wait -= dt) > 0) continue;
        b.t += dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
      }
      for (const { n, sx } of this.fore(camX)) {
        const hides = this.watch.some((x) => Math.abs(x - camX - sx) < 46), k = this.veil.get(n);
        this.veil.set(n, damp(k === undefined ? 1 : k, hides ? 0.42 : 1, 7, dt));
      }
      this.birds = this.birds.filter((b) => b.y > -12 && b.x > -60 && b.x < W + 60);
      if (this.quality.ambient && this.sun > 0.6 && (this.nextBirds -= dt) <= 0) {
        this.nextBirds = rand(9, 20);
        const dir = Math.random() < 0.5 ? 1 : -1, y = rand(70, 130);
        for (let i = 0; i < pick([2, 3, 5]); i++) this.birds.push({ x: dir > 0 ? -10 - i * rand(9, 16) : W + 10 + i * rand(9, 16), y: y + rand(-9, 9), vx: dir * 46, vy: rand(-3, 1), t: rand(0, 1), wait: 0 });
      }
    }

    /** Walking through it kicks up a leaf or two. */
    trackSteps(p) {
      if (this.lastX === null) this.lastX = p.x;
      const moved = Math.abs(p.x - this.lastX);
      this.lastX = p.x;
      if (!p.onGround || moved <= 0 || moved > 20) return;
      this.stepAcc += moved;
      if (this.stepAcc < 26) return;
      this.stepAcc = 0;
      this.particles.spawn({ x: p.x - p.facing * 3, y: FLOOR - 1, vx: -p.facing * rand(4, 22), vy: -rand(14, 34), ay: 120, life: rand(0.35, 0.6), colors: pick([LEAFY, ['#b4862c', '#8f7a3a']]), size: 1, floor: FLOOR, layer: 0 });
    }

    // --- drawing -----------------------------------------------------------------------------

    /** A TILE-wide layer at a parallax factor (it wraps). */
    drawWrapped(ctx, canvas, f, y, camX, ox, oy) {
      const x = -Math.round((((camX * f) % TILE) + TILE) % TILE);
      ctx.drawImage(canvas, x + ox, y + oy);
      if (x + TILE < W + 8) ctx.drawImage(canvas, x + TILE + ox, y + oy);
    }

    /** Behind you: the light and the trees in it, the ground, and everything on the rows behind the walking line. */
    renderBack(ctx, camX, ox, oy) {
      const fb = this.farBuf, h = fb.getContext('2d');
      h.drawImage(this.sky, 0, 0);
      this.far.forEach((l, i) => {
        if (l === 'beams') this.drawBeams(h, 0, camX, 0, 0);
        else this.drawWrapped(h, l.canvas, l.f, l.y, camX, 0, 0);
        if (i === 2) this.drawBirds(h);
        if (this.gloom) this.gloom.far(h, i, camX);
      });
      ctx.drawImage(fb, ox, oy);
      // the ground, band by band
      for (const b of this.bands) {
        const off = Math.round((((camX * b.f) % TILE) + TILE) % TILE);
        const sy = b.y0 - GROUND, hh = b.y1 - b.y0, first = Math.min(W, TILE - off);
        ctx.drawImage(this.ground, off, sy, first, hh, ox, b.y0 + oy, first, hh);
        if (first < W) ctx.drawImage(this.ground, 0, sy, W - first + 2, hh, first + ox, b.y0 + oy, W - first + 2, hh);
      }
      this.drawPools(ctx, camX, ox, oy);
      for (let r = 0; r < ROWS.length; r++) {
        if (ROWS[r].front) continue;
        this.drawRow(ctx, r, camX, ox, oy);
        if (ROWS[r].id === 'far') this.drawWall(ctx, camX, ox, oy); // (the trees are in front of it)
        if (ROWS[r].id === 'trees') {
          if (this.lift > 0) this.drawTrunksUp(ctx, r, camX, ox, oy); // (looking up the gate: they go on up)
          this.drawWrapped(ctx, this.roof, rowFactor(252), 0, camX, ox, oy); // (up into their own leaves)
          if (this.lift > 0) this.drawWrapped(ctx, this.roofUp, rowFactor(252), -this.roofUp.height, camX, ox, oy);
        }
      }
      // the walking line: the giant tree, where you landed; the gate
      this.drawGiant(ctx, camX, ox, oy);
      this.drawGate(ctx, camX, ox, oy);
      if (this.scorched) ctx.drawImage(A.scorch(), Math.round(START - camX - A.scorch().width / 2 + ox), FLOOR - 8 + oy);
      if (this.quality.ambient && this.sun > 0.5) this.drawButterflies(ctx, camX, ox, oy);
      this.particles.render(ctx, ox - Math.round(camX), oy, 0);
    }

    /** In front of you, low down: the grass your feet are in, the sunbeams you're standing in, the rows this side of the walking line. */
    renderFrontRows(ctx, camX, ox, oy) {
      this.drawWrapped(ctx, this.blades, 1, FLOOR - 5, camX, ox, oy);
      this.drawBeams(ctx, 1, camX, ox, oy);
      for (let r = 0; r < ROWS.length; r++) if (ROWS[r].front) this.drawRow(ctx, r, camX, ox, oy);
    }

    /** Over everything: leaves coming down, what's right by the camera. */
    renderOverlay(ctx, camX, ox, oy) {
      this.particles.render(ctx, ox - Math.round(camX), oy, 1);
      this.drawLeaves(ctx, camX, ox, oy);
      this.drawFore(ctx, camX, ox, oy);
      this.drawWrapped(ctx, this.lip, 1.5, H - 34, camX, ox, oy);
      this.drawWrapped(ctx, this.fringe, 1.45, 0, camX, ox, oy - this.lift); // (over the camera: it stays at the top)
    }

    /** One depth of sunbeams (0 far off, 1 right here): each slowly brightening and dimming as the leaves move. */
    drawBeams(ctx, i, camX, ox, oy) {
      if (this.sun <= 0.01) return;
      const B = BEAMS[i], view = camX * B.f;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let n = Math.floor((view - 340) / B.every); n <= Math.floor((view + W + 80) / B.every); n++) {
        const b = this.beams(i, n);
        if (!b.on) continue;
        const s = A.beam(b.w, 300, b.seed), x = Math.round(b.x - view - b.w / 2);
        if (x > W || x + s.width < 0) continue;
        ctx.globalAlpha = this.sun * b.alpha * (0.78 + 0.22 * Math.sin(this.time * 0.5 + b.ph));
        ctx.drawImage(s, x + ox, b.foot - 300 + oy);
      }
      ctx.restore();
    }

    /** Where the ones right here land. */
    drawPools(ctx, camX, ox, oy) {
      if (this.sun <= 0.01) return;
      const B = BEAMS[1];
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let n = Math.floor((camX - 80) / B.every); n <= Math.floor((camX + W + 80) / B.every); n++) {
        const b = this.beams(1, n);
        if (!b.on) continue;
        const s = A.pool(Math.round(b.w * 1.9));
        ctx.globalAlpha = this.sun * Math.min(1, b.alpha * 1.5) * (0.78 + 0.22 * Math.sin(this.time * 0.5 + b.ph));
        ctx.drawImage(s, Math.round(b.x - camX - s.width / 2) + ox, b.foot - (s.height >> 1) + oy);
      }
      ctx.restore();
    }

    drawRow(ctx, r, camX, ox, oy) {
      const shadow = NT.Transitions.ditherStyle(ctx, 0.5, '#12302c');
      for (const { o, sx } of this.visible(r, camX).sort((a, b) => a.o.y - b.o.y)) {
        const s = o.sprite, x = sx - (s.width >> 1) + ox, y = o.y - s.height + 1 + oy;
        // (the light's from up on the right: their shadows lie to the left)
        if (!ROWS[r].haze && SHADOW[o.kind] && shadow) {
          const w = Math.round(s.width * SHADOW[o.kind]);
          ctx.fillStyle = shadow;
          ctx.fillRect(sx - Math.round(w * 0.62) + ox, o.y - 1 + oy, w, 3);
        }
        if (o.until > this.time) this.drawShaking(ctx, o, x, y);
        else ctx.drawImage(s, x, y);
      }
    }

    /** Looking up the gate: the big trees' trunks, on up past the tops of their sprites (trunkUp). */
    drawTrunksUp(ctx, r, camX, ox, oy) {
      for (const { o, sx } of this.visible(r, camX)) {
        const s = o.sprite, top = o.y - s.height + 1 + oy;
        if (top <= 0) continue; // (its top's still off the top of the screen)
        const up = trunkUp(s);
        ctx.drawImage(up.canvas, sx - (s.width >> 1) + up.x + ox, top - up.canvas.height);
      }
    }

    /** A bush with something in it: the top of it thrashes about, the bottom doesn't move. */
    drawShaking(ctx, o, x, y) {
      const s = o.sprite, strips = 6, h = Math.ceil(s.height / strips);
      const amp = Math.min(1, (o.until - this.time) * 2.5) * (2 + o.hard * 2);
      for (let k = strips - 1; k >= 0; k--) {
        const hh = Math.min(h, s.height - k * h);
        if (hh <= 0) continue;
        ctx.drawImage(s, 0, k * h, s.width, hh, x + Math.round(Math.sin(this.time * 34 + k * 0.7) * amp * (1 - k / strips)), y + k * h, s.width, hh);
      }
    }

    /** The tree behind you, its edge right where you stop. */
    drawGiant(ctx, camX, ox, oy) {
      const c = this.giant, x = Math.round(EDGE - camX - c.width + A.GIANT.edge + ox);
      if (x + c.width < 0 || x > W) return;
      ctx.drawImage(c, x, FLOOR + 6 - c.height + oy);
    }

    /**
     * The kingdom's wall, in the trees either side of the gate: further back than the gate, so it slides by a little
     * slower (laid out to be right where the view stops, at the gate; it goes in behind the gate's towers).
     */
    drawWall(ctx, camX, ox, oy) {
      if (!this.walled) return;
      const G = NT.GateArt, stop = GATE_AT + G.GATE.w / 2 + 6 - W;
      const x0 = Math.round(GATE_AT - G.GATE.w / 2 - WALL.long - camX + (camX - stop) * (1 - WALL.f)) + ox;
      if (x0 > W + 60) return;
      const tile = hazed(G.wall(), WALL.haze), y = WALL.y - G.WALL.floor + oy;
      for (let x = x0; x < W; x += tile.width) if (x + tile.width > 0) ctx.drawImage(tile, x, y);
      const t = hazed(G.turret(), WALL.haze);
      if (x0 + t.width / 2 > 0) ctx.drawImage(t, x0 - (t.width >> 1), WALL.y + 2 - G.TURRET.floor + oy);
    }

    /** The gate, right across the way: so tall it goes up out of sight. */
    drawGate(ctx, camX, ox, oy) {
      const G = NT.GateArt.GATE, x = Math.round(GATE_AT - G.w / 2 - camX) + ox;
      if (x > W || x + G.w < 0) return;
      ctx.drawImage(NT.GateArt.gate(), x, FLOOR - G.floor + oy);
    }

    drawBirds(ctx) {
      for (const b of this.birds) if (b.wait <= 0) ctx.drawImage(A.bird(Math.floor(b.t * 9) % 4 === 3 ? 1 : Math.floor(b.t * 9) % 4), Math.round(b.x), Math.round(b.y));
    }

    /** Butterflies, here and there: they go about their business, and up out of your way when you come past. */
    drawButterflies(ctx, camX, ox, oy) {
      const t = this.time, every = 320;
      for (let n = Math.floor((camX - 60) / every); n <= Math.floor((camX + W + 60) / every); n++) {
        if (Utils.hash2(n, 71) < 0.45) continue;
        const a = Utils.hash2(n, 72) * TAU;
        const x = (n + Utils.hash2(n, 73)) * every + Math.sin(t * 0.34 + a) * 44 + Math.sin(t * 1.3 + a * 2) * 12;
        const near = clamp(1 - Math.abs(x - this.you) / 52, 0, 1);
        const y = 224 + Math.sin(t * 0.6 + a) * 16 + Math.sin(t * 5.2 + a) * 2.5 - near * 40;
        ctx.drawImage(A.butterfly(n & 3, [0, 1, 2, 1][Math.floor(t * (near > 0 ? 18 : 10) + n) % 4]), Math.round(x - camX - 3 + ox), Math.round(y + oy));
      }
    }

    /** Leaves coming down, turning over as they go (worked out from the time: no leaves to keep track of). */
    drawLeaves(ctx, camX, ox, oy) {
      const n = this.quality.ambient ? 16 : 6, t = this.time, span = W + 60;
      for (let i = 0; i < n; i++) {
        const a = Utils.hash2(i, 1), b = Utils.hash2(i, 2), sp = 0.7 + Utils.hash2(i, 3) * 0.7, f = 0.8 + Utils.hash2(i, 4) * 0.6;
        const x = (((a * span - camX * f - t * 9 * sp + Math.sin(t * 1.1 * sp + i) * 16) % span) + span) % span - 30;
        const y = ((b * 420 + t * 26 * sp) % 420) - 30;
        ctx.drawImage(A.leaf(i, Math.floor(t * 3.4 * sp + i)), Math.round(x) + ox, Math.round(y) + oy - this.lift);
      }
    }

    /** The trees right by the camera that are on screen now: [{ n (which), sx }]. (None in the way of where things happen) */
    fore(camX) {
      const view = camX * FORE.f, out = [];
      for (let n = Math.floor((view - FORE.every) / FORE.every); n <= Math.floor((view + W + 100) / FORE.every); n++) {
        const at = n * FORE.every + Utils.hash2(n, 91) * FORE.spread, sx = Math.round(at - view);
        if (sx < -90 || sx > W + 90 || this.scenes.some((x) => Math.abs(at - rowX(x, FORE.f)) < 210)) continue;
        out.push({ n, sx });
      }
      return out;
    }

    /** Them going past, see-through where there's something behind them you'd want to see. */
    drawFore(ctx, camX, ox, oy) {
      for (const { n, sx } of this.fore(camX)) {
        const s = A.foreTree(((n % 4) + 4) % 4), k = this.veil.get(n);
        ctx.save();
        ctx.globalAlpha = k === undefined ? 1 : k;
        ctx.drawImage(s, sx - (s.width >> 1) + ox, H - s.height + 6 + oy);
        ctx.restore();
      }
    }
  }

  Forest.FLOOR = FLOOR;
  Forest.GROUND = GROUND;
  Forest.START = START;
  Forest.EDGE = EDGE;
  Forest.GUARD_AT = GUARD_AT;
  Forest.RUSTLE_AT = RUSTLE_AT;
  Forest.GATE_AT = GATE_AT;
  Forest.WALL = WALL;
  Forest.DUST = DUST;
  Forest.DEBRIS = DEBRIS;
  Forest.LEAFY = LEAFY;
  Forest.ROWS = ROWS;
  Forest.rowFactor = rowFactor;
  NT.Forest = Forest;
})(window.NT);
