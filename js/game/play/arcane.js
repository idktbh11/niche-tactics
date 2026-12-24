/*
 * The arcane dimension, as a place you walk through: flat rock underfoot (the physics), and everything you see.
 * Painted with NT.ArcaneArt.
 *
 *   the sky     purple, glowing pink down where the clouds are, a smear of nebula, stars that twinkle, a ringed
 *               planet hanging there, rune circles the size of towns turning slowly, and ribbons of light (mana)
 *               waving across it
 *   far off     a sea of cloud a long way down, crystals the size of mountains standing up out of it, and floating
 *               islands at three depths (mana pouring off the edge of some of them), rocks drifting nearer in. All
 *               of it bobs, very slowly
 *   the ground  the top of the island you're on: violet rock in bands running away from you (the nearer a band, the
 *               faster it slides by), glowing moss in patches, cracks with light in them. Its far edge is where the
 *               island stops
 *   on it       crystals (they glow), rocks, standing stones with runes, broken arches and columns, glowing
 *               mushrooms, crystal trees, lantern flowers, glowing grass, pebbles that float - and the crater you made
 *   up close    rocks drifting past right by the camera, high up; dark rocks and crystals along the bottom
 *   in the air  motes of mana, rising - more of them the further in you are (deep)
 *
 * The sky barely moves, so it's painted into a canvas of its own (skyBuf) twenty times a second, not every frame.
 *
 * It doesn't end (to the right): the bands are tiles that wrap, and what's on them comes from the stretch it's in (the
 * same every time you pass). To the left, a little way behind where you landed, the island stops (EDGE): past that
 * there's nothing but sky, all the way down.
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer, Utils, ArcaneArt: A } = NT;
  const C = (h) => Color.toInt(h);
  const { rand, pick, clamp, TAU } = Utils;
  const W = NT.Config.width, H = NT.Config.height;
  const TILE = A.TILE;

  const FLOOR = 274; // the walking line: where your feet are
  const GROUND = 238; // the far edge of the ground you walk on (and of the island)
  const START = 1000; // where the red blast sets you down
  const EDGE = START - 80; // the island stops: as far back as you can go
  const RADIATION_AT = START + 130; // a few steps on: your hands are fizzing
  const BARRIER_AT = START + 390; // ...and further on, no further without a barrier
  const RATTLE_AT = BARRIER_AT + 4800; // a long way in: the barrier starts to rattle
  const CHUNK = 480; // the ground's made a stretch this wide at a time
  const SEEN = 130; // how far past the edges of the screen things are still drawn
  const EDGE_AT = 42; // (where the ground starts, across the edge's sprite)

  /** How bad the radiation is at x (0 where the barrier went up - 1, a very long way in). */
  const radAt = (x) => 1 - Math.exp(-Math.max(0, x - BARRIER_AT) / 6000);

  /** How fast something on the ground at screen row y slides past, compared to the walking line. */
  const rowFactor = (y) => Math.max(0.86, 1 + (y - FLOOR) * 0.0036);

  // the bands of ground, far to near: [top, bottom); the walking line's band moves exactly with you
  const BANDS = [238, 242, 247, 253, 259, 266, 281, 289, 298, 308, 319, 331, 345, 360];

  // what can turn up on each row of the ground, and how often ([kind, weight])
  const ROWS = [
    { id: 'far', y: [242, 249], gap: [16, 50], haze: 0.34, kinds: [['crystal', 4], ['rock', 3], ['tuft', 3], ['stone', 1], ['shroom', 1.2], ['pillar', 0.6]] },
    { id: 'big', y: [254, 259], gap: [190, 420], kinds: [['tree', 3], ['arch', 1.2], ['stone', 2], ['crystal', 2.4], ['pillar', 1]] },
    { id: 'back', y: [260, 268], gap: [16, 60], clear: 46, kinds: [['crystal', 5], ['rock', 4], ['tuft', 8], ['bloom', 4], ['shroom', 2.4], ['stone', 0.8], ['pillar', 0.8], ['pebbles', 1.4]] },
    { id: 'front', y: [287, 300], gap: [26, 84], clear: 60, front: true, kinds: [['tuft', 8], ['bloom', 5], ['shard', 2], ['rock', 1.2], ['pebbles', 1.2]] },
    { id: 'near', y: [312, 334], gap: [60, 190], clear: 60, front: true, kinds: [['tuft', 5], ['rock', 1.4], ['shard', 2], ['bloom', 3]] },
  ];
  const SPRITES = {
    crystal: (r) => A.crystal(r.int(0, 13)),
    shard: (r) => A.crystal(r.int(0, 8), true),
    rock: (r) => A.rock(r.int(0, 7)),
    stone: (r) => A.stone(r.int(0, 5)),
    arch: (r) => A.arch(r.int(0, 2)),
    pillar: (r) => A.pillar(r.int(0, 5)),
    shroom: (r) => A.shroom(r.int(0, 5)),
    tree: (r) => A.tree(r.int(0, 5)),
    tuft: (r) => A.tuft(r.int(0, 8)),
    bloom: (r) => A.bloom(r.int(0, 8)),
    pebbles: (r) => A.pebbles(r.int(0, 5)),
  };
  // (they cast a shadow: how wide, next to the sprite)
  const SHADOW = { crystal: 0.7, rock: 0.9, stone: 0.9, arch: 0.8, pillar: 0.9, shroom: 0.6, tree: 0.4 };

  // where things happen: it's bare round there (and nothing goes past in front)
  const SCENES = [START, RADIATION_AT, BARRIER_AT, RATTLE_AT];
  const rowX = (x, f, dx = 0) => W / 2 + (x - W / 2) * f + dx;

  // floating islands, far to near: how fast they go by, how far apart, how big, how high, how far off; each depth
  // has a set of them that it picks from (so there's only so many to paint)
  const ISLES = [
    { f: 0.06, every: 240, size: [3, 7], y: [118, 178], haze: 0.62, chance: 0.75, set: 6 },
    { f: 0.14, every: 430, size: [8, 14], y: [78, 150], haze: 0.4, chance: 0.82, set: 6 },
    { f: 0.27, every: 760, size: [11, 17], y: [30, 100], haze: 0.2, chance: 0.6, set: 4 },
  ];
  ISLES.forEach((L, i) => {
    const rng = new Utils.Random(500 + i);
    L.kinds = [];
    for (let k = 0; k < L.set; k++) L.kinds.push({ seed: i * 10 + k, size: rng.int(L.size[0], L.size[1]) * 8 });
  });
  // rocks drifting about, nearer in (and the big dark ones going past right by the camera)
  const FLOATS = [
    { f: 0.36, every: 260, size: [12, 26], y: [70, 200], chance: 0.6 },
    { f: 0.56, every: 380, size: [18, 40], y: [46, 190], chance: 0.55 },
  ];
  const FORE = { f: 1.7, every: 1500, spread: 600, size: [70, 110], y: [-20, 50] };
  // the rune circles in the sky, and the ribbons of light
  const SIGILS = [{ r: 58, seed: 1, x: 140, y: 64, spin: 0.05 }, { r: 40, seed: 2, x: 560, y: 120, spin: -0.08 }];
  const RIBBONS = [
    { y: 52, amp: 14, len: 0.011, speed: 0.35, cols: ['#63f0d8', '#3ab4c8', '#2a6e9a'], thick: 26, alpha: 0.28 },
    { y: 96, amp: 18, len: 0.008, speed: -0.24, cols: ['#ff8ad8', '#c04ab0', '#6a2a8a'], thick: 22, alpha: 0.24 },
  ];

  // bits of rock and moss kicked up (for NT.VFX's dust and quakes, out here)
  const DUST = ['#8670a2', '#6a5689', '#4ccb9c'];
  const DEBRIS = ['#524172', '#3f305c', '#2aa384', '#8670a2'];
  const SPARKS = ['#ffffff', '#d8c4ff', '#ac88fc', '#78dcf2', '#f07ad0'];

  /** A sprite pushed back into the purple (for the far row). */
  const hazeCache = new WeakMap();
  function hazed(canvas, k) {
    let c = hazeCache.get(canvas);
    if (c) return c;
    c = NT.Sprite.tinted(canvas, A.HAZE, k);
    c.glow = canvas.glow;
    hazeCache.set(canvas, c);
    return c;
  }

  /** The colours of a band of ground (b: which, far to near): hazier far off, darker close up. */
  function bandLook(b) {
    const far = Math.max(0, (FLOOR - BANDS[b + 1]) / (FLOOR - GROUND));
    const near = Math.max(0, (BANDS[b] - FLOOR) / (H - FLOOR));
    const mix = (cols, k) => cols.map((c) => C(Color.mix(c, A.HAZE, far * k)));
    return { far, near, rock: mix(A.ROCK, 0.35), moss: mix(A.MOSS, 0.35), cyan: mix(['#36b4d8', '#9cf0ff'], 0.3), pink: mix(['#d050b4', '#ffa8e4'], 0.3) };
  }

  /** One pixel of the ground: x along the tile, sy down the screen, in band b (look: bandLook(b)). */
  function groundAt(x, sy, b, look) {
    const N = A.wrapNoise, y0 = BANDS[b], bh = BANDS[b + 1] - y0, y = sy - y0;
    const trail = 1 - Math.abs(sy - (FLOOR + 1)) / 8; // (worn smooth down the middle)
    const amp = 0.3 + 0.7 * Math.min(1, (Math.min(y, bh - 1 - y) + 0.6) / (bh * 0.42)); // (smoother where the bands meet)
    const lump = N(x, sy, 52, 6 + b * 0.5, b), fine = N(x, sy, 300, 2, b + 20);
    const mossy = N(x, sy * 1.5, 34, 10, 77) + (fine - 0.5) * 0.2;
    if (mossy > 0.7 && trail < 0.5) return A.shadeAt(look.moss, 0.28 + (mossy - 0.7) * 1.7 + (fine - 0.5) * 0.24 - look.near * 0.2, x, sy);
    let L = 0.5 - look.near * 0.24 + ((lump - 0.5) * 0.4 + (fine - 0.5) * 0.3) * amp;
    if (trail > 0) L += trail * 0.08 - (fine - 0.5) * 0.15 * trail;
    return A.shadeAt(look.rock, L, x, sy);
  }

  /** A whole number for a stretch (so each stretch always comes out the same). */
  const stretchSeed = (row, n) => ((Math.imul(n | 0, 0x9e3779b1) ^ Math.imul(row + 7, 0x85ebca6b)) >>> 0) || 1;

  let painted = null; // everything painted for it (the first time you land here, then kept)
  // what's painted the first time it's seen: the big ones are done ahead of time instead, one a frame (it'd stutter)
  const ahead = [];
  ISLES.forEach((L) => L.kinds.forEach((k) => ahead.push(() => A.isle(k.seed, k.size, L.haze))));
  for (let i = 0; i < 6; i++) ahead.push(() => A.tree(i), () => A.stone(i), () => A.shroom(i), () => A.pillar(i));
  for (let i = 0; i < 14; i++) ahead.push(() => A.crystal(i));
  for (let i = 0; i < 9; i++) ahead.push(() => A.crystal(i, true), () => A.tuft(i), () => A.bloom(i));
  for (let i = 0; i < 8; i++) ahead.push(() => A.rock(i));
  for (let i = 0; i < 3; i++) ahead.push(() => A.arch(i));

  class Arcane {
    constructor(game) {
      this.game = game;
      this.floor = FLOOR;
      this.minX = EDGE + 30; // (you stop short of the edge)
      this.maxX = Infinity;
      this.width = Infinity;
      this.solids = [{ x: -1e9, y: FLOOR, w: 2e9, h: 200 }];
      this.platforms = [];
      this.time = 0;
      this.particles = new NT.ParticleSystem(280);
      this.chunks = ROWS.map(() => new Map());
      this.lastX = null;
      this.stepAcc = 0;
      this.cratered = false; // where you landed (set by the landing)
      this.smoke = 0; // ...smoking from the blast (seconds left)
      this.deep = 0; // how bad the radiation is where you are (0-1): more motes
      this.skyAt = -1; // (when the sky was last drawn)
      if (!painted) painted = this.paint();
      Object.assign(this, painted);
    }

    get quality() {
      return this.game.quality;
    }

    // --- painting (once) ---------------------------------------------------------------------

    paint() {
      const out = {};
      out.sky = A.sky(H);
      out.planet = A.planet();
      out.sigils = SIGILS.map((s) => A.sigil(s.r, s.seed));
      out.ribbons = RIBBONS.map((R) => this.paintRibbon(R));
      out.cloudsFar = A.clouds({ h: 52, seed: 3, haze: 0.45, lift: 0.04 });
      out.spiresFar = A.spires({ h: 200, seed: 1, haze: 0.56, n: 7, tall: [60, 150], wide: [8, 18] });
      out.cloudsNear = A.clouds({ h: 46, seed: 8, haze: 0.18 });
      out.spiresNear = A.spires({ h: 236, seed: 4, haze: 0.32, n: 4, tall: [110, 200], wide: [16, 30] });
      out.ground = this.paintGround();
      out.bands = BANDS.slice(0, -1).map((y0, i) => {
        const y1 = BANDS[i + 1];
        return { y0, y1, f: y0 <= FLOOR && FLOOR < y1 ? 1 : rowFactor((y0 + y1) / 2) };
      });
      out.blades = this.paintBlades();
      out.edge = this.paintEdge();
      out.cloudsDeep = A.clouds({ h: 70, seed: 12, haze: 0.55, lift: -0.32 });
      out.lipStrip = A.lip(30, 4);
      out.stars = this.paintStars();
      out.skyBuf = NT.Sprite.canvas(W, H);
      return out;
    }

    /** One ribbon of light: a short strip, bright through the middle, fading off at both edges (it's drawn waving). */
    paintRibbon(R) {
      const b = new PixelBuffer(2, R.thick);
      const cols = R.cols.map((c) => C(c));
      for (let y = 0; y < R.thick; y++) {
        const d = Math.abs(y - R.thick / 2) / (R.thick / 2);
        for (let x = 0; x < 2; x++) if (PixelBuffer.bayer(x, y) < Math.pow(1 - d, 1.4)) b.set(x, y, cols[d < 0.25 ? 0 : d < 0.6 ? 1 : 2]);
      }
      return b.toCanvas();
    }

    /** The bright stars (the faint ones are painted into the sky): where they are, and how they twinkle. */
    paintStars() {
      const rng = new Utils.Random(88), out = [];
      for (let i = 0; i < 46; i++) out.push({ x: rng.int(0, W - 1), y: Math.floor(Math.pow(rng.next(), 1.5) * 170), ph: rng.range(0, TAU), sp: rng.range(1.2, 3.4), big: rng.chance(0.2), c: rng.pick(['#ffffff', '#ffe0f6', '#d0f0ff']) });
      return out;
    }

    /**
     * The ground: a band at a time, each its own strip of rock (they slide at different speeds) - hazy far off, darker
     * close up - in slabs with dark cracks between them, glowing moss here and there, now and then a crack with light
     * in it, and a smoother way worn along the walking line.
     */
    paintGround() {
      const h = H - GROUND;
      const buf = new PixelBuffer(TILE, h);
      const rng = new Utils.Random(43);
      const specks = ['#78dcf2', '#ac88fc', '#f07ad0', '#c4f6ff'].map((c) => C(c));
      for (let b = 0; b < BANDS.length - 1; b++) {
        const y0 = BANDS[b] - GROUND, y1 = BANDS[b + 1] - GROUND, bh = y1 - y0, look = bandLook(b);
        for (let y = y0; y < y1; y++) for (let x = 0; x < TILE; x++) buf.set(x, y, groundAt(x, y + GROUND, b, look));
        // the cracks between the slabs (a lighter edge along the near side of them, close up)
        const walk = (len, fn) => {
          let x = rng.int(0, TILE - 1), y = y0 + rng.int(0, Math.max(0, bh - 2));
          for (let k = 0; k < len; k++) {
            fn(x, y, k);
            x++;
            if (rng.chance(0.22)) y = clamp(y + rng.pick([-1, 1]), y0, y1 - 1);
          }
        };
        for (let i = 0; i < 3 + b; i++) {
          walk(rng.int(10, 26 + b * 6), (x, y) => {
            if (Math.abs(y + GROUND - FLOOR - 1) < 4) return; // (not on the way you walk)
            A.put(buf, x, y, look.rock[1]);
            if (b > 5 && y + 1 < y1 && rng.chance(0.6)) A.put(buf, x, y + 1, look.rock[4]);
          });
        }
        // ...and now and then one with light down in it
        if (b >= 2) {
          for (let i = 0; i < (b > 8 ? 2 : 1); i++) {
            const lit = rng.chance(0.5) ? look.cyan : look.pink;
            walk(rng.int(14, 34), (x, y, k) => {
              if (Math.abs(y + GROUND - FLOOR - 1) < 4) return;
              A.put(buf, x, y, lit[k % 5 === 2 ? 1 : 0]);
            });
          }
        }
        // grit, and a few little crystals catching the light
        for (let i = 0; i < 8 + b * 4; i++) {
          const x = rng.int(0, TILE - 1), y = y0 + rng.int(0, bh - 1);
          A.put(buf, x, y, rng.chance(0.07) ? specks[rng.int(0, 3)] : look.rock[rng.int(4, 6)]);
          if (b > 6 && rng.chance(0.5)) A.put(buf, x + 1, y, look.rock[3]);
        }
      }
      // the far edge of it, against the sky: a line of light along the island's rim
      const lit = C(Color.mix('#94f2c4', A.HAZE, 0.3)), lit2 = C(Color.mix('#4ccb9c', A.HAZE, 0.4));
      for (let x = 0; x < TILE; x++) {
        buf.set(x, 0, A.wrapNoise(x, 0, 200, 1, 3) > 0.35 ? lit : lit2);
        if (A.wrapNoise(x, 1, 120, 1, 4) > 0.6) buf.set(x, 1, lit2);
      }
      return buf.toCanvas();
    }

    /**
     * Where the island stops: the ground's broken edge (the ground going on from it, fading into the real thing), a
     * sliver of the rock face catching the light, crystals sticking out of it, roots hanging off it far off. It's
     * drawn with its x = EDGE_AT across where the ground starts.
     */
    paintEdge() {
      const w = 64, h = H - GROUND, buf = new PixelBuffer(w, h);
      const rng = new Utils.Random(4300), bayer = PixelBuffer.bayer;
      const looks = BANDS.slice(0, -1).map((_, b) => bandLook(b));
      const bandOf = (sy) => BANDS.findIndex((y, i) => sy >= y && sy < BANDS[i + 1]);
      const at = (y) => 26 + (A.wrapNoise(7, y, 1, 9, 11) - 0.5) * 12 + (A.wrapNoise(7, y, 1, 3, 12) - 0.5) * 5 + Math.max(0, 6 - y) * 0.8;
      for (let y = 0; y < h; y++) {
        const sy = y + GROUND, b = bandOf(sy), look = looks[b], from = Math.round(at(y));
        for (let x = from; x < w; x++) {
          let c = groundAt(x + 400, sy, b, look);
          if (x < from + 2) c = look.rock[x === from ? (y % 3 ? 3 : 5) : 2]; // (the rock face, end on)
          if (y < 2) c = y ? look.moss[4] : C(Color.mix('#94f2c4', A.HAZE, 0.3)); // (the rim of light along the top)
          buf.set(x, y, c);
        }
      }
      // crystals growing out of it, a few together (bigger, nearer in)
      for (let i = 0; i < 3; i++) {
        const y = rng.int(16 + i * 36, 34 + i * 36), b = bandOf(y + GROUND), haze = looks[b].far * 0.4, x = Math.round(at(y)) + 3;
        const pal = A.CRYSTAL[['cyan', 'violet', 'pink'][i]].map((c) => C(Color.mix(c, A.HAZE, haze)));
        const set = (xx, yy, c) => buf.set(xx, yy, c), s = 1 + i * 0.35;
        A.prism(set, pal, x, y, Math.round(rng.int(6, 8) * s), Math.round(4 * s), -rng.range(0.55, 0.8));
        A.prism(set, pal, x + 1, y + 2, Math.round(rng.int(3, 5) * s), Math.round(3 * s), -rng.range(1, 1.3));
      }
      // roots hanging off it, far off (small)
      for (let i = 0; i < 4; i++) {
        let x = Math.round(at(1)) + rng.int(0, 2);
        const n = rng.int(4, 12), root = C(Color.mix('#331c3e', A.HAZE, 0.3)), tip = looks[0].moss[5];
        for (let k = 0; k < n; k++) {
          if (rng.chance(0.3)) x -= 1;
          buf.set(x, 2 + k, k === n - 1 ? tip : root);
        }
      }
      buf.outline((n) => Color.darkenInt(n, 0.42));
      // (and into the ground, which goes on from here)
      for (let y = 0; y < h; y++) for (let x = w - 14; x < w; x++) if (bayer(x, y) < (x - (w - 15)) / 14) buf.data[y * w + x] = 0;
      return buf.toCanvas();
    }

    /** Glowing grass along the walking line, that your feet are in (drawn over them). */
    paintBlades() {
      const buf = new PixelBuffer(TILE, 8);
      const rng = new Utils.Random(54);
      const moss = A.MOSS.map((c) => C(c));
      for (let x = 0; x < TILE; x++) {
        const thick = A.wrapNoise(x, 3, 60, 9, 31);
        if (thick < 0.52 || !rng.chance(0.4)) continue;
        const n = rng.int(1, 2 + Math.round((thick - 0.52) * 7)), lean = rng.chance(0.3) ? rng.pick([-1, 1]) : 0;
        for (let k = 0; k < n; k++) A.put(buf, x + (k === n - 1 ? lean : 0), 7 - k, k === n - 1 && n > 1 ? moss[6] : moss[rng.pick([2, 3, 4])]);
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
        let sprite = SPRITES[kind](rng);
        if (row.haze) sprite = hazed(sprite, row.haze);
        list.push({ kind, x, y, sprite, ph: rng.range(0, TAU) });
        x += rng.int(row.gap[0], row.gap[1]);
      }
      map.set(n, list);
      return list;
    }

    /** Everything on a row that's on screen now, with where it is on screen. */
    visible(r, camX) {
      const row = ROWS[r];
      const f = rowFactor((row.y[0] + row.y[1]) / 2);
      const view = camX * f;
      const bare = row.clear ? SCENES.map((x) => rowX(x, f)) : [];
      const edge = EDGE - camX + 22; // (nothing past the edge of the island)
      const out = [];
      for (let n = Math.floor((view - SEEN) / CHUNK); n <= Math.floor((view + W + SEEN) / CHUNK); n++) {
        for (const o of this.stretch(r, n)) {
          if (bare.some((x) => Math.abs(o.x - x) < row.clear)) continue;
          const sx = Math.round(o.x - view);
          if (sx < -SEEN || sx > W + SEEN || sx - (o.sprite.width >> 1) < edge) continue;
          out.push({ o, sx });
        }
      }
      return out;
    }

    /** The islands in a stretch of one depth of them (worked out from where it is: always the same). */
    isle(i, n) {
      const L = ISLES[i];
      if (Utils.hash2(n, 300 + i) > L.chance) return null;
      const k = L.kinds[Math.floor(Utils.hash2(n, 301 + i) * L.kinds.length)];
      return { x: (n + 0.1 + Utils.hash2(n, 302 + i) * 0.8) * L.every, y: L.y[0] + Utils.hash2(n, 303 + i) * (L.y[1] - L.y[0]), k, ph: Utils.hash2(n, 304 + i) * TAU };
    }

    // --- the loop ----------------------------------------------------------------------------

    update(dt, camX, player) {
      this.time += dt;
      if (ahead.length) ahead.shift()();
      this.particles.density = this.quality.particleDensity;
      this.particles.update(dt);
      if (player) this.trackSteps(player);
      // motes of mana, drifting up through the air (more of them the further in)
      if (this.quality.ambient && Math.random() < dt * (7 + this.deep * 14)) {
        this.particles.spawn({ x: camX + rand(-20, W + 20), y: rand(120, 330), vx: rand(-6, 6), vy: -rand(6, 22), life: rand(3, 6), colors: pick([['#ffffff', '#d8c4ff', '#ac88fc'], ['#c4f6ff', '#78dcf2'], ['#ffc0ea', '#f07ad0']]), size: 1, wobble: 4, wobbleSpeed: rand(0.6, 1.6), layer: Math.random() < 0.4 ? 1 : 0 });
      }
      // the crater goes on smoking for a while after the landing
      if (this.smoke > 0) {
        this.smoke -= dt;
        if (Math.random() < dt * 14 * Math.min(1, this.smoke / 3)) {
          this.particles.spawn({ x: START + rand(-22, 22), y: FLOOR - 1, vx: rand(-5, 5), vy: -rand(14, 30), drag: 0.4, life: rand(1.4, 2.8), colors: ['#5a4a6e', '#7a6a8e', '#a898b4'], size: 2, layer: 0, force: true });
        }
      }
    }

    /** Walking on it kicks up a bit of grit (and now and then a spark of something). */
    trackSteps(p) {
      if (this.lastX === null) this.lastX = p.x;
      const moved = Math.abs(p.x - this.lastX);
      this.lastX = p.x;
      if (!p.onGround || moved <= 0 || moved > 20) return;
      this.stepAcc += moved;
      if (this.stepAcc < 26) return;
      this.stepAcc = 0;
      this.particles.spawn({ x: p.x - p.facing * 3, y: FLOOR - 1, vx: -p.facing * rand(4, 22), vy: -rand(14, 34), ay: 200, life: rand(0.3, 0.5), colors: Math.random() < 0.2 ? SPARKS : DEBRIS, size: 1, floor: FLOOR, layer: 0 });
    }

    // --- drawing -----------------------------------------------------------------------------

    /** A TILE-wide layer at a parallax factor (it wraps). */
    drawWrapped(ctx, canvas, f, y, camX, ox, oy) {
      const x = -Math.round((((camX * f) % TILE) + TILE) % TILE);
      ctx.drawImage(canvas, x + ox, y + oy);
      if (x + TILE < W + 8) ctx.drawImage(canvas, x + TILE + ox, y + oy);
    }

    /** Behind you: the sky and everything floating in it, the ground (as far as the edge), and the rows behind you. */
    renderBack(ctx, camX, ox, oy) {
      // the sky (it hardly moves: it's drawn again only a few times a second)
      if (this.time - this.skyAt >= 0.05) this.paintSky(camX);
      ctx.drawImage(this.skyBuf, ox, oy);
      // (past the edge, down under everything: more cloud, a long way down)
      const cut = Math.max(0, EDGE + 16 - camX);
      if (cut > 0) this.drawWrapped(ctx, this.cloudsDeep, 0.05, 292, camX + this.time * 4, ox, oy);
      this.drawWrapped(ctx, this.cloudsFar, 0.03, 184, camX + this.time * 6, ox, oy);
      this.drawWrapped(ctx, this.spiresFar, 0.05, 24, camX, ox, oy);
      this.drawIsles(ctx, 0, camX, ox, oy);
      this.drawWrapped(ctx, this.cloudsNear, 0.09, 200, camX + this.time * 10, ox, oy);
      this.drawWrapped(ctx, this.spiresNear, 0.12, 6, camX, ox, oy);
      this.drawIsles(ctx, 1, camX, ox, oy);
      this.drawFloats(ctx, 0, camX, ox, oy);
      this.drawIsles(ctx, 2, camX, ox, oy);
      this.drawFloats(ctx, 1, camX, ox, oy);
      // the ground, band by band (as far back as the edge)
      for (const b of this.bands) {
        if (cut >= W) break;
        const off = Math.round((((camX * b.f) % TILE) + TILE) % TILE);
        const sy = b.y0 - GROUND, hh = b.y1 - b.y0;
        // (from where the cut is, across: the tile's from that far along it)
        const start = (off + cut) % TILE, first = Math.min(W - cut, TILE - start);
        ctx.drawImage(this.ground, start, sy, first, hh, cut + ox, b.y0 + oy, first, hh);
        if (cut + first < W) ctx.drawImage(this.ground, 0, sy, W - cut - first + 2, hh, cut + first + ox, b.y0 + oy, W - cut - first + 2, hh);
      }
      this.drawEdge(ctx, camX, ox, oy);
      for (let r = 0; r < ROWS.length; r++) if (!ROWS[r].front) this.drawRow(ctx, r, camX, ox, oy);
      if (this.cratered) ctx.drawImage(A.crater(), Math.round(START - camX - A.crater().width / 2 + ox), FLOOR - 8 + oy);
      this.particles.render(ctx, ox - Math.round(camX), oy, 0);
    }

    /** In front of you, low down: the grass your feet are in, and the rows this side of the walking line. */
    renderFrontRows(ctx, camX, ox, oy) {
      const cut = EDGE + 18 - camX;
      if (cut > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(cut + ox, 0, W, H);
        ctx.clip();
        this.drawWrapped(ctx, this.blades, 1, FLOOR - 5, camX, ox, oy);
        ctx.restore();
      } else {
        this.drawWrapped(ctx, this.blades, 1, FLOOR - 5, camX, ox, oy);
      }
      for (let r = 0; r < ROWS.length; r++) if (ROWS[r].front) this.drawRow(ctx, r, camX, ox, oy);
    }

    /** Over everything: motes, the rocks drifting past right by the camera, the dark along the bottom. */
    renderOverlay(ctx, camX, ox, oy) {
      this.particles.render(ctx, ox - Math.round(camX), oy, 1);
      this.drawFore(ctx, camX, ox, oy);
      const cut = Math.max(0, EDGE - camX - 30);
      if (cut < W) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(cut + ox, 0, W, H);
        ctx.clip();
        this.drawWrapped(ctx, this.lipStrip, 1.5, H - 26, camX, ox, oy);
        ctx.restore();
      }
    }

    /** The sky, into this.skyBuf: the faint stars and the bright ones, the rune circles, the planet, the ribbons of light. */
    paintSky(camX) {
      const h = this.skyBuf.getContext('2d');
      this.skyAt = this.time;
      h.drawImage(this.sky, 0, 0);
      this.drawStars(h);
      this.drawSigils(h, camX);
      const px = ((((470 - (camX - START) * 0.012) % (W + 260)) + W + 260) % (W + 260)) - 130;
      h.drawImage(this.planet, Math.round(px - this.planet.width / 2), 22);
      this.drawRibbons(h, camX);
    }

    drawStars(ctx) {
      const t = this.time;
      for (const s of this.stars) {
        const k = 0.5 + 0.5 * Math.sin(t * s.sp + s.ph);
        if (k < 0.15) continue;
        ctx.fillStyle = s.c;
        ctx.globalAlpha = 0.35 + k * 0.65;
        ctx.fillRect(s.x, s.y, 1, 1);
        if (s.big && k > 0.6) {
          ctx.globalAlpha = (k - 0.6) * 1.6;
          ctx.fillRect(s.x - 1, s.y, 3, 1);
          ctx.fillRect(s.x, s.y - 1, 1, 3);
        }
      }
      ctx.globalAlpha = 1;
    }

    /** The rune circles: faint, with bright marks going round them. */
    drawSigils(ctx, camX) {
      SIGILS.forEach((S, i) => {
        const c = this.sigils[i], period = W + 400;
        const x = ((((S.x - camX * 0.02) % period) + period) % period) - 200, y = S.y;
        ctx.globalAlpha = 0.2 + 0.06 * Math.sin(this.time * 0.7 + i);
        ctx.drawImage(c, Math.round(x - c.width / 2), Math.round(y - c.height / 2));
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = i ? '#ffd0f2' : '#fff0c8';
        for (let k = 0; k < 6; k++) {
          const a = this.time * S.spin * TAU + (k * TAU) / 6;
          ctx.fillRect(Math.round(x + Math.cos(a) * (S.r - 4)) - 1, Math.round(y + Math.sin(a) * (S.r - 4)), 2, 1);
        }
      });
      ctx.globalAlpha = 1;
    }

    /** Ribbons of light waving across the sky (a strip drawn a column at a time, each where the wave has it). */
    drawRibbons(ctx, camX) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      RIBBONS.forEach((R, i) => {
        const s = this.ribbons[i], t = this.time, x0 = camX * 0.015;
        ctx.globalAlpha = R.alpha;
        for (let x = 0; x < W; x += 2) {
          const u = x + x0;
          const y = R.y + Math.sin(u * R.len + t * R.speed) * R.amp + Math.sin(u * R.len * 2.7 - t * R.speed * 1.6) * R.amp * 0.35;
          const fade = Math.min(1, Math.sin((u * 0.0042 + i) % Math.PI) * 1.6);
          if (fade <= 0.05) continue;
          ctx.globalAlpha = R.alpha * fade;
          ctx.drawImage(s, x, Math.round(y - R.thick / 2));
        }
      });
      ctx.restore();
    }

    /** One depth of floating islands, bobbing (and mana pouring off the edge of some of them). */
    drawIsles(ctx, i, camX, ox, oy) {
      const L = ISLES[i], view = camX * L.f;
      for (let n = Math.floor((view - 260) / L.every); n <= Math.floor((view + W + 60) / L.every); n++) {
        const o = this.isle(i, n);
        if (!o) continue;
        const s = A.isle(o.k.seed, o.k.size, L.haze);
        const x = Math.round(o.x - view - s.width / 2), y = Math.round(o.y + Math.sin(this.time * 0.4 + o.ph) * (2 + i)) - s.room;
        if (x > W || x + s.width < 0) continue;
        if (s.fall) this.drawFall(ctx, x + s.fall.x + ox, y + s.top + oy, s.fall.w, 222 - (y + s.top), i);
        ctx.drawImage(s, x + ox, y + oy);
      }
    }

    /** Mana pouring off an island: a thin column of light, running down, fading out before it reaches the clouds. */
    drawFall(ctx, x, y, w, len, i) {
      if (len <= 4) return;
      const t = this.time * (30 + i * 16);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let k = 0; k < len; k += 2) {
        const fade = 1 - k / len;
        const on = (Math.floor((k - t) / 3) & 3) !== 0;
        ctx.globalAlpha = (on ? 0.5 : 0.22) * fade * (0.5 + i * 0.25);
        ctx.fillStyle = on ? '#e8d8ff' : '#9a7ae0';
        ctx.fillRect(x, y + k, w, 2);
      }
      ctx.restore();
    }

    /** Rocks drifting about at one depth, bobbing. */
    drawFloats(ctx, i, camX, ox, oy) {
      const L = FLOATS[i], view = camX * L.f;
      for (let n = Math.floor((view - 80) / L.every); n <= Math.floor((view + W + 40) / L.every); n++) {
        if (Utils.hash2(n, 400 + i) > L.chance) continue;
        const size = Math.round((L.size[0] + Utils.hash2(n, 401 + i) * (L.size[1] - L.size[0])) / 4) * 4;
        const s = A.floater(n & 7, size), ph = Utils.hash2(n, 403 + i) * TAU;
        const x = Math.round((n + 0.1 + Utils.hash2(n, 402 + i) * 0.8) * L.every - view - s.width / 2);
        const y = Math.round(L.y[0] + Utils.hash2(n, 404 + i) * (L.y[1] - L.y[0]) + Math.sin(this.time * 0.7 + ph) * 3);
        if (x > W || x + s.width < 0) continue;
        ctx.drawImage(s, x + ox, y + oy);
      }
    }

    drawRow(ctx, r, camX, ox, oy) {
      const shadow = NT.Transitions.ditherStyle(ctx, 0.45, '#0a0614');
      const list = this.visible(r, camX).sort((a, b) => a.o.y - b.o.y);
      for (const { o, sx } of list) {
        const s = o.sprite, bob = o.kind === 'pebbles' ? Math.round(Math.sin(this.time * 1.6 + o.ph) * 2) - 3 : 0;
        const x = sx - (s.width >> 1) + ox, y = o.y - s.height + 1 + oy + bob;
        if (!ROWS[r].haze && SHADOW[o.kind] && shadow) {
          const w = Math.round(s.width * SHADOW[o.kind]);
          ctx.fillStyle = shadow;
          ctx.fillRect(sx - Math.round(w * 0.62) + ox, o.y - 1 + oy, w, 3);
        }
        ctx.drawImage(s, x, y);
      }
      // what glows, glowing (slowly brighter and dimmer)
      if (!this.quality.ambient) return;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const { o, sx } of list) {
        const s = o.sprite;
        if (!s.glow) continue;
        const r0 = Math.min(30, Math.max(8, Math.round(s.height * 0.55)));
        const g = A.glow(r0 - (r0 % 2), s.glow);
        ctx.globalAlpha = (ROWS[r].haze ? 0.12 : 0.2) * (0.75 + 0.25 * Math.sin(this.time * 1.3 + o.ph));
        ctx.drawImage(g, sx - (g.width >> 1) + ox, o.y - Math.round(s.height * 0.55) - (g.height >> 1) + oy);
      }
      ctx.restore();
    }

    /** Where the island stops: its broken edge, and nothing past it. */
    drawEdge(ctx, camX, ox, oy) {
      const c = this.edge, x = Math.round(EDGE + 16 - camX - EDGE_AT + ox);
      if (x + c.width < 0 || x > W) return;
      ctx.drawImage(c, x, GROUND + oy);
    }

    /** The big dark rocks drifting past right by the camera (high up, out of the way). None in the way of where things happen. */
    drawFore(ctx, camX, ox, oy) {
      const view = camX * FORE.f;
      for (let n = Math.floor((view - FORE.every) / FORE.every); n <= Math.floor((view + W + 120) / FORE.every); n++) {
        const at = n * FORE.every + Utils.hash2(n, 91) * FORE.spread, sx = Math.round(at - view);
        if (SCENES.some((x) => Math.abs(at - rowX(x, FORE.f)) < 260)) continue;
        const size = Math.round((FORE.size[0] + Utils.hash2(n, 92) * (FORE.size[1] - FORE.size[0])) / 10) * 10;
        const s = A.floater((n & 3) + 20, size, 0.82);
        if (sx + s.width < 0 || sx - s.width > W) continue;
        const y = Math.round(FORE.y[0] + Utils.hash2(n, 93) * (FORE.y[1] - FORE.y[0]) + Math.sin(this.time * 0.5 + n) * 4);
        ctx.drawImage(s, sx - (s.width >> 1) + ox, y + oy);
      }
    }
  }

  Arcane.FLOOR = FLOOR;
  Arcane.GROUND = GROUND;
  Arcane.START = START;
  Arcane.EDGE = EDGE;
  Arcane.RADIATION_AT = RADIATION_AT;
  Arcane.BARRIER_AT = BARRIER_AT;
  Arcane.RATTLE_AT = RATTLE_AT;
  Arcane.radAt = radAt;
  Arcane.DUST = DUST;
  Arcane.DEBRIS = DEBRIS;
  Arcane.SPARKS = SPARKS;
  Arcane.ROWS = ROWS;
  Arcane.rowFactor = rowFactor;
  NT.Arcane = Arcane;
})(window.NT);
