/*
 * The marifad desert, as a place you walk through: flat sand underfoot (the
 * physics), and everything you see. Painted with NT.DesertArt, the same as the
 * menu's desert background, so it's the same desert.
 *
 *   far off     sky, the sun, a few clouds, pyramids on the horizon, buttes, rock
 *               spires and an arch, dunes - each further one slower - wobbling in
 *               the heat, a mirage shimmering at the horizon, vultures circling
 *   the ground  bands of sand running away from you: the nearer a band, the
 *               faster it slides by (yours, the walking line, moves with you)
 *   on it       cactus, rock, boulders, dead trees, ocotillo, tufts of grass,
 *               bones, and what's left of older things (broken columns, an
 *               obelisk, a stone head, a wagon wheel); lizards on the rocks;
 *               tumbleweeds blowing through; sand blowing past; your footprints;
 *               the scorch mark where you landed
 *   water holes now and then, a little way in: holes in the sand full of water
 *               (you can jump in, and swim; the ground's solids go round them),
 *               seen cut away in front of you, crabs and all
 *   the storm   (storm: 0-1) the sky gone brown, the sun a smudge, everything
 *               far off lost in blown sand, sand streaming past, the edges of
 *               the view closing in
 *
 * It doesn't end (to the right): the bands are tiles that wrap, and what's on
 * them comes from the stretch of desert it's in (the same every time you pass).
 * To the left, a little past where the red blast set you down, it's too hot to
 * go on (minX: js/game/states/desert-state.js has you refuse).
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer, Utils, DesertArt: A } = NT;
  const C = (h) => Color.toInt(h);
  const { rand, pick, clamp, TAU } = Utils;
  const W = NT.Config.width, H = NT.Config.height;
  const TILE = A.TILE;

  const FLOOR = 274; // the walking line: where your feet are
  const HORIZON = 156;
  const GROUND = 238; // the far edge of the sand you walk on
  const START = 1000; // where the red blast sets you down
  const WALL = START - 70; // as far back that way as you'll go (it's too hot)
  const MASK_AT = START + 360; // far enough along: the mask goes on
  const STORM_AT = MASK_AT + 4400; // a long way out: from here on the wind is a sandstorm
  const REVEAL_X = STORM_AT + 1500; // far into it: the wall comes into sight (and the storm gets worse)
  const BARRIER_X = STORM_AT + 2500; // the wall: as far as the desert goes
  const HOUSE_X = BARRIER_X - 560; // the metal barn's door, a way back from the wall
  const KEY_X = BARRIER_X - 52; // the strange key, in the sand at the foot of the wall
  const CLAWS_X = HOUSE_X + 150; // the wall-climbing claws, half buried outside the barn
  const ODD = { f: 0.33, y: 214, chunk: 600 }; // the strange things in the storm: their parallax, the line they stand on
  const CHUNK = 480; // the desert is made a stretch this wide at a time
  // water holes: one in most stretches this wide, from a little way past the mask on
  const POOLS = { from: MASK_AT + 900, every: 1150, chance: 0.8, w: [118, 176], depth: [58, 66] };
  const HAZE = '#efd9b0';
  const SUN = { x: 548, y: 46 };

  /** How fast something on the ground at screen row y slides past, compared to the walking line. */
  const rowFactor = (y) => Math.max(0.86, 1 + (y - FLOOR) * 0.0036);

  // the bands of ground, far to near: [top, bottom); the walking line's band moves exactly with you
  const BANDS = [238, 242, 246, 251, 256, 262, 268, 281, 289, 298, 308, 319, 331, 345, 360];

  // what can turn up on each row of the ground, and how often ([kind, weight])
  const ROWS = [
    { id: 'far', y: [243, 252], gap: [24, 70], haze: 0.42, kinds: [['smallSaguaro', 5], ['rock', 3], ['bush', 2], ['tuft', 3], ['barrel', 1], ['boulder', 1], ['pillar', 0.6], ['obelisk', 0.4]] },
    { id: 'back', y: [257, 267], gap: [40, 110], clear: 84, kinds: [['saguaro', 8], ['boulder', 4], ['rock', 6], ['deadTree', 3], ['barrel', 3], ['pear', 3], ['bush', 3], ['tuft', 4], ['skull', 1], ['ribs', 1], ['ocotillo', 2], ['pillar', 0.8], ['fallenColumn', 0.7], ['statue', 0.35], ['obelisk', 0.35], ['wheel', 0.4]] },
    { id: 'front', y: [287, 300], gap: [60, 160], clear: 70, front: true, kinds: [['rock', 5], ['pebbles', 4], ['tuft', 5], ['bones', 2], ['skull', 1], ['barrel', 1], ['pear', 1], ['bush', 2]] },
    { id: 'near', y: [312, 330], gap: [220, 520], clear: 60, front: true, kinds: [['rock', 3], ['tuft', 3], ['pebbles', 2]] },
  ];
  const SPRITES = {
    saguaro: (r) => A.saguaro(r.int(0, 7)),
    smallSaguaro: (r) => A.smallSaguaro(r.int(0, 5)),
    barrel: () => A.barrel(),
    pear: () => A.pear(),
    bush: () => A.bush(),
    deadTree: (r) => A.deadTree(r.int(0, 4)),
    tuft: (r) => A.tuft(r.int(0, 5)),
    rock: (r) => A.rock(r.int(0, 5)),
    boulder: (r) => A.boulder(r.int(0, 3)),
    pebbles: (r) => A.pebbles(r.int(0, 3)),
    skull: () => A.skull(),
    ribs: () => A.ribs(),
    bones: (r) => A.bones(r.int(0, 2)),
    ocotillo: (r) => A.ocotillo(r.int(0, 4)),
    pillar: (r) => A.pillar(r.int(0, 4)),
    fallenColumn: (r) => A.fallenColumn(r.int(0, 2)),
    statue: () => A.statue(),
    obelisk: (r) => A.obelisk(r.int(0, 2)),
    wheel: () => A.wheel(),
  };
  const TALL = { saguaro: true, deadTree: true, boulder: true, ribs: true, ocotillo: true, pillar: true, obelisk: true, statue: true };

  // sand kicked up off the ground (for NT.VFX's dust and quakes, out here)
  const DUST = ['#f2d7a2', '#d9b07a', '#b08456'];
  const DEBRIS = ['#f6d79c', '#dca464', '#a8703e'];

  /** A sprite pushed back into the haze (for the far row). */
  const hazeCache = new WeakMap();
  function hazed(canvas, k) {
    let c = hazeCache.get(canvas);
    if (c) return c;
    c = NT.Sprite.tinted(canvas, HAZE, k);
    hazeCache.set(canvas, c);
    return c;
  }

  /** A whole number for a stretch of desert (so each stretch always comes out the same). */
  const stretchSeed = (row, n) => ((Math.imul(n | 0, 0x9e3779b1) ^ Math.imul(row + 1, 0x85ebca6b)) >>> 0) || 1;

  class Desert {
    constructor(game) {
      this.game = game;
      this.floor = FLOOR;
      this.minX = WALL;
      this.maxX = BARRIER_X; // (the wall)
      this.width = Infinity;
      // the sand under your feet, all the way (with holes for the water: see updateSolids), and the wall
      this.solids = [{ x: -1e9, y: FLOOR, w: 2e9, h: 200 }, { x: BARRIER_X, y: -2000, w: 4000, h: 4000 }];
      this.odd = new Map(); // the storm's strange things, by stretch
      // the barn's door: how far open (0-1), locked, shaking (tried), a key in the lock, the padlock falling
      this.houseDoor = { open: 0, locked: true, shake: 0, key: 0, drop: null };
      this.solidsKey = '';
      this.pools = new Map();
      this.storm = 0; // the sandstorm (0-1), set by the desert state
      this.platforms = [];
      this.time = 0;
      this.particles = new NT.ParticleSystem(500);
      this.chunks = ROWS.map(() => new Map());
      this.footprints = [];
      this.stepAcc = 0;
      this.stepSide = 0;
      this.lastX = null;
      this.tumbles = [];
      this.nextTumble = rand(5, 9);
      this.gust = 0;
      this.nextGust = rand(6, 12);
      this.scorched = false; // the mark where you landed (set by the landing)
      this.heat = 0; // ...still glowing from the blast (1 = just now)
      this.smoke = 0;
      this.paint();
    }

    get quality() {
      return this.game.quality;
    }

    // --- painting (once) ---------------------------------------------------------------------

    paint() {
      this.sky = A.sky(W, 300, HORIZON);
      this.sun = A.sun();
      this.pyramids = { canvas: A.pyramids({ h: 34, seed: 17 }), y: HORIZON - 30, factor: 0.03 };
      this.layers = [
        { canvas: A.mesas({ top: 76, bottom: HORIZON + 4, colors: ['#9d7f9e', '#b293ae', '#c6a6bb', '#d8bcc6'], minH: 22, maxH: 58, seed: 3, gap: [30, 120] }), y: 76, factor: 0.04 },
        { canvas: A.mesas({ top: 98, bottom: 180, colors: ['#8a3e34', '#a85238', '#c46a44', '#e08a5a', '#f0a874'], minH: 26, maxH: 66, seed: 8, gap: [140, 360], strata: true }), y: 98, factor: 0.1 },
        { canvas: A.spires({ top: 104, bottom: 214, seed: 23 }), y: 104, factor: 0.17 },
        { canvas: A.dunes({ top: 154, bottom: 258, base: 190, waves: [[2, 7], [5, 4], [11, 2]], seed: 5, tone: 0.88 }), y: 154, factor: 0.25 },
      ];
      this.nearDunes = { canvas: A.dunes({ top: 186, bottom: 270, base: 226, waves: [[3, 10], [7, 5], [13, 2]], seed: 9, tone: 0.95 }), y: 186, factor: 0.5 };
      this.lip = A.dunes({ top: 330, bottom: 360, base: 347, waves: [[4, 5], [9, 3]], seed: 13, tone: 0.78 });
      this.ground = this.paintGround();
      this.bands = BANDS.slice(0, -1).map((y0, i) => {
        const y1 = BANDS[i + 1];
        return { y0, y1, f: y0 <= FLOOR && FLOOR < y1 ? 1 : rowFactor((y0 + y1) / 2) };
      });
      this.hazeBuf = NT.Sprite.canvas(W, GROUND);
      this.scorchCool = this.paintScorchCool();
      this.clouds = [
        { x: 60, y: 22, v: 2.2, c: NT.Props.cloud(84, 16, 1, { light: '#ffffff', mid: '#fbf3e4', shade: '#efdcc4', dark: '#e2c8b0' }) },
        { x: 360, y: 44, v: 1.6, c: NT.Props.cloud(56, 12, 2, { light: '#ffffff', mid: '#fbf3e4', shade: '#efdcc4', dark: '#e2c8b0' }) },
        { x: 600, y: 66, v: 1.2, c: NT.Props.cloud(40, 10, 3, { light: '#ffffff', mid: '#fbf3e4', shade: '#efdcc4', dark: '#e2c8b0' }) },
      ];
      this.vultures = [0, 1].map((i) => ({ a: i * Math.PI, r: 30 + i * 14, cx: 430 + i * 30, cy: 76 - i * 12, speed: 0.45 - i * 0.08 }));
    }

    /**
     * The ground: a band at a time, each its own strip of sand (they slide at different speeds,
     * so nothing crosses from one into the next) - pale with haze far off, deeper close up,
     * with wind ripples, grains, and pebbles in the near ones.
     */
    paintGround() {
      const h = H - GROUND;
      const buf = new PixelBuffer(TILE, h);
      const rng = new Utils.Random(31);
      const near = BANDS.length - 2;
      for (let b = 0; b < BANDS.length - 1; b++) {
        const y0 = BANDS[b] - GROUND, y1 = BANDS[b + 1] - GROUND;
        const far = Math.max(0, (FLOOR - BANDS[b + 1]) / (FLOOR - GROUND)); // 1 at the far edge, 0 by the walking line
        const pal = A.SAND.map((c) => C(Color.mix(c, HAZE, far * 0.55)));
        for (let y = y0; y < y1; y++) {
          const sy = y + GROUND;
          const base = sy < FLOOR ? 0.62 + far * 0.18 : 0.6 - (sy - FLOOR) * 0.0016;
          for (let x = 0; x < TILE; x++) {
            let L = base + 0.035 * Math.sin((TAU * 3 * x) / TILE + b * 1.3) + 0.028 * Math.sin((TAU * 8 * x) / TILE + b * 0.7) + (Utils.hash2(x, sy) - 0.5) * 0.04;
            if (y === y0 && b > 0) L += 0.04; // each band's near-side lip catches the light
            const t = clamp(L, 0, 1) * (pal.length - 1);
            let k = Math.floor(t);
            if (t - k > PixelBuffer.bayer(x, sy)) k++;
            buf.set(x, y, pal[Math.min(pal.length - 1, k)]);
          }
        }
        // wind ripples: a dark line, the lit crest under it (longer and bolder close up)
        const bh = y1 - y0;
        if (bh >= 5) {
          const n = Math.round((TILE / 150) * (0.5 + b / near));
          for (let r = 0; r < n; r++) {
            const len = rng.int(26, 44 + b * 8), x0 = rng.int(0, TILE - 1);
            const yy = y0 + 1 + rng.int(0, bh - 4);
            const amp = bh > 8 ? 1.2 : 0.6, ph = rng.range(0, TAU);
            for (let k = 0; k < len; k++) {
              const x = (x0 + k) % TILE, y = yy + Math.round(Math.sin(k * 0.28 + ph) * amp);
              if (y < y0 || y + 1 >= y1) continue;
              buf.set(x, y, pal[2]);
              buf.set(x, y + 1, pal[4]);
            }
          }
        }
        // grains, and in the near bands a few pebbles
        for (let i = 0; i < 40 + b * 18; i++) {
          const x = rng.int(0, TILE - 1), y = y0 + rng.int(0, Math.max(0, bh - 1));
          buf.set(x, y, pal[rng.chance(0.5) ? 1 : 5]);
          if (b > 8 && rng.chance(0.25)) {
            buf.set(x, y, C('#8a6a54'));
            buf.set((x + 1) % TILE, y, C('#c8a888'));
          }
        }
      }
      return buf.toCanvas();
    }

    /** The scorch mark once it's cooled: its red-hot cracks gone dark. */
    paintScorchCool() {
      const src = A.scorch();
      const c = NT.Sprite.canvas(src.width, src.height);
      const ctx = c.getContext('2d');
      ctx.drawImage(src, 0, 0);
      const img = ctx.getImageData(0, 0, c.width, c.height), d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i] > 150 && d[i + 1] < 120) { d[i] = 0x3a; d[i + 1] = 0x24; d[i + 2] = 0x1c; } // the cracks, cooled
      }
      ctx.putImageData(img, 0, 0);
      return c;
    }

    // --- water holes ---------------------------------------------------------------------------

    /** The water hole in stretch n of the desert (or null): { id, x0, x1, w, surface, bottom, seed }. */
    pool(n) {
      if (this.pools.has(n)) return this.pools.get(n);
      let P = null;
      if (n * POOLS.every >= POOLS.from) {
        const rng = new Utils.Random(stretchSeed(9, n));
        if (rng.chance(POOLS.chance)) {
          const w = rng.int(POOLS.w[0], POOLS.w[1]);
          const x0 = n * POOLS.every + rng.int(220, POOLS.every - w - 220);
          P = { id: n, x0, x1: x0 + w, w, surface: FLOOR + 3, bottom: FLOOR + rng.int(POOLS.depth[0], POOLS.depth[1]), seed: rng.int(0, 999) };
          if (P.x1 > REVEAL_X - 700) P = null; // (none up by the wall and the barn)
          else if (P.x1 > STORM_AT - 260 && P.x0 < STORM_AT + 260) P = null; // (nor right where the wind gets up)
        }
      }
      this.pools.set(n, P);
      return P;
    }

    /** Every water hole that overlaps [a, b]. */
    poolsIn(a, b) {
      const out = [];
      for (let n = Math.floor(a / POOLS.every); n <= Math.floor(b / POOLS.every); n++) {
        const P = this.pool(n);
        if (P && P.x1 > a && P.x0 < b) out.push(P);
      }
      return out;
    }

    /** The water hole at x (or null). */
    poolAt(x) {
      const P = this.pool(Math.floor(x / POOLS.every));
      return P && x >= P.x0 && x <= P.x1 ? P : null;
    }

    /** The stretch of dry sand x is on, between water holes: { x0, x1 } (in one: the hole itself). */
    groundSpan(x) {
      const wet = this.poolAt(x);
      if (wet) return { x0: wet.x0, x1: wet.x1, wet: true };
      let x0 = this.minX, x1 = 1e9;
      const n = Math.floor(x / POOLS.every);
      for (let k = n - 1; k <= n + 1; k++) {
        const P = this.pool(k);
        if (!P) continue;
        if (P.x1 <= x) x0 = Math.max(x0, P.x1);
        if (P.x0 >= x) x1 = Math.min(x1, P.x0);
      }
      return { x0, x1 };
    }

    /** The ground's solids round where you are: sand, with a hole (walls, a bottom) for each water hole near. */
    updateSolids(camX) {
      const near = this.poolsIn(camX - 1500, camX + W + 1500);
      const key = near.map((P) => P.id).join(',');
      if (key === this.solidsKey) return;
      this.solidsKey = key;
      const solids = [];
      let x = -1e9;
      for (const P of near) {
        solids.push({ x, y: FLOOR, w: P.x0 - x, h: 200 });
        solids.push({ x: P.x0, y: P.bottom, w: P.w, h: 200 });
        x = P.x1;
      }
      solids.push({ x, y: FLOOR, w: 2e9, h: 200 });
      solids.push({ x: BARRIER_X, y: -2000, w: 4000, h: 4000 }); // the wall
      this.solids = solids;
    }

    // --- the storm's strange things ------------------------------------------------------------

    /**
     * The odd things standing out in the storm in stretch n of their layer (they're a long way off, so they
     * scroll slowly): none before you're well into the storm, more and more the closer you get to the wall.
     * Each: { L (where on the layer), kind, seed, canvas }.
     */
    oddStretch(n) {
      let list = this.odd.get(n);
      if (list) return list;
      list = [];
      const rng = new Utils.Random(stretchSeed(11, n));
      const kinds = NT.StormArt.ODDITIES;
      let L = n * ODD.chunk + rng.int(0, 120);
      while (L < (n + 1) * ODD.chunk) {
        const kind = rng.chance(0.18) ? 'factory' : kinds[rng.int(0, kinds.length - 1)], seed = rng.int(0, 99), roll = rng.next();
        const at = (L - W / 2) / ODD.f + W / 2 - 36; // (where you'd be standing when it's in the middle of the view)
        const k = clamp((at - (STORM_AT + 300)) / 1100, 0.3, 0.92);
        if (at > STORM_AT + 300 && at < BARRIER_X + 300 && roll < k) list.push({ L, kind, seed, canvas: NT.StormArt.oddity(kind, seed) });
        L += rng.int(150, 330);
      }
      this.odd.set(n, list);
      return list;
    }

    /** Into the far buffer: the strange things in view, faded in with the storm (a radio mast's light blinking). */
    drawOddities(h, camX, S) {
      const view = camX * ODD.f;
      h.save();
      h.globalAlpha = Math.min(1, S * 1.4);
      for (let n = Math.floor((view - 140) / ODD.chunk); n <= Math.floor((view + W + 140) / ODD.chunk); n++) {
        for (const o of this.oddStretch(n)) {
          const c = o.canvas, x = Math.round(o.L - view - c.width / 2), y = ODD.y - c.height;
          if (x > W || x + c.width < 0) continue;
          h.drawImage(c, x, y);
          if (o.kind === 'radioMast' && Math.floor(this.time * 1.4 + o.seed * 0.37) % 2 === 0) {
            const R = NT.StormArt.RADIO_LIGHT;
            h.fillStyle = 'rgba(255, 90, 60, 0.35)';
            h.fillRect(x + R.x - 3, y + R.y - 2, 6, 6);
            h.fillStyle = '#ff4a32';
            h.fillRect(x + R.x - 1, y + R.y, 2, 2);
          }
        }
      }
      h.restore();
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
        list.push({ kind, x, y, sprite, lizard: (kind === 'rock' || kind === 'boulder') && !row.front && !row.haze && rng.chance(0.2), seed: rng.int(0, 999) });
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
      // keep it bare round the spot you landed on: the middle of nowhere
      const landed = row.clear ? W / 2 + (START - W / 2) * f : null;
      const out = [];
      for (let n = Math.floor((view - 80) / CHUNK); n <= Math.floor((view + W + 80) / CHUNK); n++) {
        for (const o of this.stretch(r, n)) {
          if (landed !== null && Math.abs(o.x - landed) < row.clear) continue;
          const sx = Math.round(o.x - view);
          if (sx < -70 || sx > W + 70) continue;
          out.push({ o, sx });
        }
      }
      return out;
    }

    // --- the loop ----------------------------------------------------------------------------

    update(dt, camX, player) {
      this.time += dt;
      const D = this.houseDoor;
      D.shake = Math.max(0, D.shake - dt);
      if (D.drop && D.drop.y < 30) {
        D.drop.vy += 600 * dt;
        D.drop.y = Math.min(30, D.drop.y + D.drop.vy * dt);
        D.drop.x += D.drop.vx * dt;
      }
      this.updateSolids(camX);
      this.particles.density = this.quality.particleDensity;
      this.particles.update(dt);
      this.heat = Math.max(0, this.heat - dt / 9);
      for (const v of this.vultures) v.a += dt * v.speed;
      for (const c of this.clouds) {
        c.x -= dt * c.v;
        if (c.x < -c.c.width - 60) c.x += W + c.c.width + 140;
      }
      if (player) this.trackSteps(player);
      for (const f of this.footprints) f.age += dt;
      this.footprints = this.footprints.filter((f) => f.age < 14);
      this.updateTumbles(dt, camX);
      // blowing sand: a steady drift, thicker in the gusts
      this.nextGust -= dt;
      if (this.nextGust <= 0) {
        this.gust = rand(1.6, 2.6);
        this.nextGust = rand(9, 16);
      }
      this.gust = Math.max(0, this.gust - dt);
      if (this.quality.ambient) {
        const rate = (this.gust > 0 ? 70 : 16) * (1 + this.storm * 3);
        if (Math.random() < dt * rate) {
          const y = rand(GROUND + 4, H);
          const k = rowFactor(y);
          this.particles.spawn({ x: camX + W + 6, y, vx: -rand(80, 150) * k, vy: rand(-8, 4), life: rand(2.5, 5), colors: [A.SAND[5], A.SAND[4], A.SAND[3]], layer: y > FLOOR ? 1 : 0, wobble: 1, wobbleSpeed: rand(3, 6) });
        }
        // the storm: sand streaming past, in front of everything and behind
        if (this.storm > 0) {
          const n = dt * (150 * Math.min(1, this.storm) + 280 * clamp((this.storm - 1) / 0.6, 0, 1));
          for (let i = 0; i < Math.floor(n) + (Math.random() < n % 1 ? 1 : 0); i++) {
            const y = rand(0, H);
            this.particles.spawn({ x: camX + W + rand(4, 40), y, vx: -rand(380, 640), vy: rand(-25, 35), life: rand(1.6, 2.6), colors: ['#f2dcb0', '#e2c08a', '#c89a62'], w: Math.round(rand(3, 10)), h: 1, layer: y > FLOOR - 40 && Math.random() < 0.6 ? 1 : 0, force: true });
          }
        }
        if (this.gust > 0 && Math.random() < dt * 30) {
          this.particles.spawn({ x: camX + W + 6, y: rand(GROUND - 30, FLOOR), vx: -rand(140, 220), vy: rand(-20, 0), life: rand(2, 3.5), color: A.SAND[5], w: 2, h: 1, layer: 0 });
        }
      }
      // the scorch mark smoking, for a while after the landing
      if (this.smoke > 0) {
        this.smoke -= dt;
        if (Math.random() < dt * 14 * Math.min(1, this.smoke / 2)) {
          this.particles.spawn({ x: START + rand(-14, 14), y: FLOOR - 1, vx: rand(-6, 6) - 8, vy: -rand(10, 26), drag: 0.4, life: rand(1.2, 2.2), colors: ['#6a5a58', '#8a7a74', '#b8aaa0'], size: 2, layer: 0, force: true });
        }
      }
    }

    /** Footprints: one each time you've gone a stride along the ground. */
    trackSteps(p) {
      if (this.lastX === null) this.lastX = p.x;
      const moved = Math.abs(p.x - this.lastX);
      this.lastX = p.x;
      if (!p.onGround || moved <= 0 || moved > 20 || p.state === 'dash' || p.water || p.y > FLOOR + 1) return;
      this.stepAcc += moved;
      const stride = Math.abs(p.body.vx) > 70 ? 9 : 6;
      if (this.stepAcc < stride) return;
      this.stepAcc = 0;
      this.stepSide ^= 1;
      this.footprints.push({ x: Math.round(p.x - 2 + this.stepSide * 2), y: FLOOR - 1 + this.stepSide, age: 0 });
      if (this.footprints.length > 120) this.footprints.shift();
    }

    updateTumbles(dt, camX) {
      this.nextTumble -= dt;
      if (this.nextTumble <= 0) {
        this.nextTumble = rand(9, 20);
        const r = pick([1, 1, 2]); // behind you, or in front
        const f = rowFactor((ROWS[r].y[0] + ROWS[r].y[1]) / 2);
        this.tumbles.push({ r, f, x: camX * f + W + 30, y: 0, vy: 0, base: rand(ROWS[r].y[0], ROWS[r].y[1]), speed: rand(55, 95), roll: 0 });
      }
      for (const t of this.tumbles) {
        t.x -= t.speed * dt;
        t.roll += t.speed * dt;
        t.vy += 320 * dt;
        t.y += t.vy * dt;
        if (t.y > 0) {
          t.y = 0;
          t.vy = -rand(50, 105);
          const sx = t.x - camX * t.f;
          if (sx > -10 && sx < W + 10) this.game.audio.play('tumble');
        }
      }
      this.tumbles = this.tumbles.filter((t) => t.x - camX * t.f > -60);
    }

    // --- drawing -----------------------------------------------------------------------------

    /** A TILE-wide layer at a parallax factor (it wraps). */
    drawWrapped(ctx, canvas, f, y, camX, ox, oy) {
      const off = Math.round(((camX * f) % TILE + TILE) % TILE);
      ctx.drawImage(canvas, -off + ox, y + oy);
      if (TILE - off < W + 2) ctx.drawImage(canvas, TILE - off + ox, y + oy);
    }

    /** Behind you: sky to the ground, and everything on the rows behind the walking line. */
    renderBack(ctx, camX, ox, oy) {
      const fx = this.quality.effects;
      // the far things go through a buffer, so the heat can wobble them
      const hb = this.hazeBuf, h = hb.getContext('2d'), S = Math.min(1, this.storm), G = clamp((this.storm - 1) / 0.6, 0, 1);
      h.drawImage(this.sky, 0, 0);
      if (S > 0) {
        // the sky gone brown with dust (and darker still in the gale)
        h.fillStyle = 'rgba(' + Math.round(168 - 40 * G) + ', ' + Math.round(112 - 30 * G) + ', ' + Math.round(64 - 16 * G) + ', ' + (0.5 * S + 0.3 * G).toFixed(3) + ')';
        h.fillRect(0, 0, W, GROUND);
      }
      h.save();
      h.globalAlpha = (1 - 0.85 * S) * (1 - G);
      h.drawImage(this.sun, SUN.x - 46, SUN.y - 46);
      h.globalAlpha = 1 - S;
      for (const c of this.clouds) {
        const x = ((Math.round(c.x - camX * 0.015) % (W + 200)) + W + 200) % (W + 200) - 120;
        h.drawImage(c.c, x, c.y);
      }
      h.restore();
      this.drawWrapped(h, this.pyramids.canvas, this.pyramids.factor, this.pyramids.y, camX, 0, 0);
      this.drawWrapped(h, this.layers[0].canvas, this.layers[0].factor, this.layers[0].y, camX, 0, 0);
      if (S < 0.5) this.drawMirage(h);
      for (const l of this.layers.slice(1)) this.drawWrapped(h, l.canvas, l.factor, l.y, camX, 0, 0);
      if (S > 0) {
        // and everything far off lost in it; then, out of it, the things that shouldn't be out here
        h.fillStyle = 'rgba(214, 170, 112, ' + Math.min(0.92, 0.62 * S + 0.24 * G).toFixed(3) + ')';
        h.fillRect(0, 0, W, GROUND);
        this.drawOddities(h, camX, S);
      }
      if (fx) {
        ctx.drawImage(hb, 0, 0, W, 112, ox, oy, W, 112);
        for (let y = 112; y < GROUND; y += 2) {
          const dx = Math.round(Math.sin(y * 0.45 + this.time * 5) * (y > 146 && y < 210 ? 1.4 : 0.6));
          ctx.drawImage(hb, 0, y, W, 2, dx + ox, y + oy, W, 2);
          if (dx > 0) ctx.drawImage(hb, 0, y, 1, 2, ox, y + oy, dx, 2);
          else if (dx < 0) ctx.drawImage(hb, W - 1, y, 1, 2, W + dx + ox, y + oy, -dx, 2);
        }
      } else {
        ctx.drawImage(hb, ox, oy);
      }
      if (S < 0.6) this.drawVultures(ctx, camX, ox, oy);
      this.drawWrapped(ctx, this.nearDunes.canvas, this.nearDunes.factor, this.nearDunes.y, camX, ox, oy);
      if (S > 0) {
        ctx.fillStyle = 'rgba(214, 170, 112, ' + Math.min(0.85, 0.42 * S + 0.3 * G).toFixed(3) + ')';
        ctx.fillRect(0, 150 + oy, W, GROUND - 150);
      }
      // the ground, band by band
      for (const b of this.bands) {
        const off = Math.round(((camX * b.f) % TILE + TILE) % TILE);
        const sy = b.y0 - GROUND, hh = b.y1 - b.y0;
        const first = Math.min(W, TILE - off);
        ctx.drawImage(this.ground, off, sy, first, hh, ox, b.y0 + oy, first, hh);
        if (first < W) ctx.drawImage(this.ground, 0, sy, W - first + 2, hh, first + ox, b.y0 + oy, W - first + 2, hh);
      }
      for (let r = 0; r < ROWS.length; r++) if (!ROWS[r].front) this.drawRow(ctx, r, camX, ox, oy);
      this.drawTumbles(ctx, camX, ox, oy, false);
      this.drawHouse(ctx, camX, ox, oy);
      // the walking line: where you landed, and where you've been
      if (this.scorched) this.drawScorch(ctx, camX, ox, oy);
      this.drawFootprints(ctx, camX, ox, oy);
      this.particles.render(ctx, ox - Math.round(camX), oy, 0);
    }

    /** The rows in front of the walking line (low things: nothing on them stands up as far as you). */
    renderFrontRows(ctx, camX, ox, oy) {
      const pools = this.poolsIn(camX - 40, camX + W + 40);
      if (pools.length) {
        // (not over a water hole's cut: nothing's standing there)
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, W, H);
        for (const P of pools) ctx.rect(Math.round(P.x0 - camX + ox) - 7, FLOOR - 1 + oy, P.w + 14, H);
        ctx.clip('evenodd');
      }
      for (let r = 0; r < ROWS.length; r++) if (ROWS[r].front) this.drawRow(ctx, r, camX, ox, oy);
      this.drawTumbles(ctx, camX, ox, oy, true);
      if (pools.length) ctx.restore();
    }

    /** Over everything: blowing sand, the lip of a dune right by the camera, the glare, the storm. */
    renderOverlay(ctx, camX, ox, oy) {
      this.particles.render(ctx, ox - Math.round(camX), oy, 1);
      this.drawWrapped(ctx, this.lip, 1.4, 330, camX, ox, oy);
      if (this.quality.effects) {
        // the sun's warm glare over everything
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.06 + Math.sin(this.time * 0.7) * 0.015;
        ctx.fillStyle = '#ffcf80';
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }
      if (this.storm > 0) {
        // sand in the air over everything, and the view closing in at its edges (in the gale, right in)
        const S = Math.min(1, this.storm), G = clamp((this.storm - 1) / 0.6, 0, 1);
        ctx.fillStyle = 'rgba(206, 160, 104, ' + (0.2 * S + 0.16 * G).toFixed(3) + ')';
        ctx.fillRect(0, 0, W, H);
        ctx.save();
        ctx.globalAlpha = S;
        ctx.drawImage(this.vignette(), 0, 0);
        if (G > 0) {
          ctx.globalAlpha = G;
          ctx.drawImage(this.vignette(0.42, 0.5), 0, 0);
        }
        ctx.restore();
      }
    }

    /** The edges of the view thick with sand: dithered, densest in the corners (made once; `from`: how far in it starts). */
    vignette(from = 0.62, over = 0.55) {
      this.vigs = this.vigs || {};
      const key = from + '|' + over;
      if (this.vigs[key]) return this.vigs[key];
      const buf = new PixelBuffer(W, H);
      const dark = C('#7a5232'), mid = C('#a87a4a');
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const dx = (x - W / 2) / (W / 2), dy = (y - H / 2) / (H / 2);
          const d = Math.sqrt(dx * dx * 0.8 + dy * dy * 1.1);
          const k = clamp((d - from) / over, 0, 1);
          const b = PixelBuffer.bayer(x, y);
          if (b < k * 0.75) buf.set(x, y, b < k * 0.35 ? dark : mid);
        }
      }
      this.vigs[key] = buf.toCanvas();
      return this.vigs[key];
    }

    // --- the end of the desert: the barn, the wall ----------------------------------------------

    /** The metal barn, part of the scenery behind the walking line; its door (shut, open, shaking) and its padlock. */
    drawHouse(ctx, camX, ox, oy) {
      const A = NT.StormArt, Hs = A.HOUSE, c = A.house();
      const x = Math.round(HOUSE_X - 62 - camX + ox), y = FLOOR - 2 - (Hs.h - 1) + oy;
      if (x > W || x + c.width < 0) return;
      ctx.drawImage(c, x, y);
      const D = this.houseDoor, Dd = Hs.door;
      const jig = D.shake > 0 ? Math.round(Math.sin(this.time * 70)) : 0;
      ctx.drawImage(A.door(D.open), x + Dd.x + jig, y + Dd.y);
      if (D.key > 0 && D.locked) {
        // the key, in the lock
        ctx.fillStyle = '#d0a058';
        ctx.fillRect(x + Hs.lock.x + 1 + jig, y + Hs.lock.y + 5, 4, 1);
        ctx.fillStyle = '#d6abff';
        ctx.fillRect(x + Hs.lock.x + 5 + jig, y + Hs.lock.y + 4, 2, 2);
      }
      if (D.locked) ctx.drawImage(A.padlock(), x + Hs.lock.x + jig, y + Hs.lock.y);
      else if (D.drop && D.drop.y < 30) ctx.drawImage(A.padlock(), x + Hs.lock.x + Math.round(D.drop.x), y + Hs.lock.y + Math.round(D.drop.y));
    }

    /** The wall, where it stands: its face, its top lost in the storm, its lamps lit and throwing light down, the beacon. */
    renderBarrier(ctx, camX, ox, oy) {
      const A = NT.StormArt, B = A.BARRIER, c = A.barrier();
      const x = Math.round(BARRIER_X - camX + ox), y = FLOOR - B.floor + oy;
      if (x > W + 4 || x + c.width < 0) return;
      ctx.drawImage(c, x, y);
      const S = Math.min(1, this.storm), G = clamp((this.storm - 1) / 0.6, 0, 1), t = this.time;
      // the lamps on the gantry: cones of light down through the blowing sand
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const L of B.lamps) {
        const lx = x + L.x, ly = y + L.y;
        if (lx < -60 || lx > W + 60) continue;
        const k = 0.13 + 0.05 * S + 0.03 * Math.sin(t * 9 + L.x);
        for (let yy = ly + 1; yy < FLOOR + oy; yy += 2) {
          const u = (yy - ly) / (FLOOR + oy - ly), half = 3 + u * 30;
          ctx.fillStyle = 'rgba(255, 236, 180, ' + (k * (1 - u * 0.6)).toFixed(3) + ')';
          ctx.fillRect(Math.round(lx - half), yy, Math.round(half * 2), 2);
        }
        ctx.fillStyle = 'rgba(255, 248, 220, 0.8)';
        ctx.fillRect(lx - 4, ly, 8, 1);
      }
      // the beacon: a slow red pulse
      const on = Math.floor(t * 1.6) % 2 === 0;
      if (on) {
        const bx = x + B.beacon.x, by = y + B.beacon.y;
        ctx.fillStyle = 'rgba(255, 60, 40, 0.28)';
        ctx.fillRect(bx - 7, by - 6, 15, 14);
        ctx.fillStyle = 'rgba(255, 90, 60, 0.5)';
        ctx.fillRect(bx - 4, by - 3, 9, 8);
      }
      ctx.restore();
      if (on) {
        ctx.fillStyle = '#ff5a40';
        ctx.fillRect(x + B.beacon.x - 2, y + B.beacon.y - 1, 5, 4);
      }
      // the camera's little red light
      if (Math.floor(t * 2.2) % 3 === 0) {
        ctx.fillStyle = '#ff3a2a';
        ctx.fillRect(x + B.camera.x + 3, y + B.camera.y - 3, 1, 1);
      }
      // its top: up into the storm, where you can't see it end
      const top = Math.min(1, 0.55 + 0.35 * S + 0.1 * G);
      for (let yy = 0; yy < 150; yy += 2) {
        const style = NT.Transitions.ditherStyle(ctx, top * (1 - yy / 150), '#c99a64');
        if (!style) continue;
        ctx.fillStyle = style;
        ctx.fillRect(Math.max(0, x), yy + oy, Math.min(W, x + c.width) - Math.max(0, x), 2);
      }
    }

    /** Both, for anything that just wants the front drawn. */
    renderFront(ctx, camX, ox, oy) {
      this.renderFrontRows(ctx, camX, ox, oy);
      this.renderOverlay(ctx, camX, ox, oy);
    }

    // --- water holes, drawn ------------------------------------------------------------------

    /**
     * A water hole, cut away in front of you: the damp sand round it in layers, its far rim and the
     * water's surface seen from just above, then the water, down through it, light at the top and
     * dark at the bottom, light rippling on it, weed on the bottom. (What's in it is drawn next, then
     * renderPoolsFront puts the water over them.)
     */
    renderPoolsBack(ctx, camX, ox, oy) {
      const t = this.time;
      for (const P of this.poolsIn(camX - 40, camX + W + 40)) {
        const x0 = Math.round(P.x0 - camX + ox), x1 = Math.round(P.x1 - camX + ox), w = x1 - x0;
        const F = FLOOR + oy, top = P.surface + oy, bottom = P.bottom + oy;
        // the sand round it, cut through: damp, in layers
        const strata = ['#ae7840', '#9e6a3a', '#8e5e34', '#7e5230'];
        for (let y = F - 1; y < H + oy; y++) {
          ctx.fillStyle = strata[Math.min(3, Math.floor((y - F) / 4) % 4)];
          ctx.fillRect(x0 - 7, y, w + 14, 1);
        }
        // the far rim, damp and dark, and the water's top seen from just above it
        ctx.fillStyle = '#946238';
        ctx.fillRect(x0 - 6, F - 5, w + 12, 5);
        ctx.fillRect(x0 - 9, F - 3, w + 18, 3);
        ctx.fillStyle = '#58b0d8';
        ctx.fillRect(x0 + 1, F - 4, w - 2, 4);
        ctx.fillStyle = '#8fd0ea';
        ctx.fillRect(x0 + 3, F - 3, w - 6, 1);
        ctx.fillStyle = '#e8f8ff';
        for (let i = 0; i < 6; i++) {
          const sx = x0 + 4 + ((i * 37 + Math.floor(t * 9) * 7 + P.seed) % Math.max(1, w - 8));
          ctx.fillRect(sx, F - 2 - (i % 2), 2, 1);
        }
        // the water, down through it
        const bands = ['#5ab6de', '#47a0cc', '#358ab8', '#2a74a2', '#215e8a', '#194a70'];
        const depth = bottom - top;
        for (let y = top; y < bottom; y++) {
          const k = Math.min(bands.length - 1, Math.floor(((y - top) / depth) * bands.length));
          ctx.fillStyle = bands[k];
          ctx.fillRect(x0, y, w, 1);
          // a dithered row between bands
          if (k < bands.length - 1 && Math.floor(((y + 1 - top) / depth) * bands.length) > k) {
            ctx.fillStyle = NT.Transitions.ditherStyle(ctx, 0.5, bands[k + 1]) || bands[k + 1];
            ctx.fillRect(x0, y, w, 1);
          }
        }
        // light coming down through it in slanting bars, and rippling over the bottom
        ctx.save();
        ctx.globalAlpha = 0.16;
        ctx.fillStyle = '#d8f4ff';
        for (let i = 0; i < 3; i++) {
          const bx = (i * 53 + P.seed + Math.floor(t * 6)) % Math.max(1, w);
          for (let y = top; y < bottom; y += 2) ctx.fillRect(x0 + ((bx + Math.round((y - top) * 0.45)) % Math.max(1, w - 3)), y, 3, 2);
        }
        ctx.restore();
        for (let x = 0; x < w; x += 2) {
          const yy = Math.round(top + 3 + Math.sin(x * 0.21 + t * 2.2 + P.seed) * 1.6);
          if ((x + Math.floor(t * 8)) % 6 < 2) {
            ctx.fillStyle = '#9fdcf2';
            ctx.fillRect(x0 + x, yy, 2, 1);
          }
        }
        // the bottom: wet sand, stones, weed swaying
        ctx.fillStyle = '#7a5a3e';
        ctx.fillRect(x0, bottom, w, H + oy - bottom);
        ctx.fillStyle = '#5e4430';
        for (let i = 0; i < w; i += 9) ctx.fillRect(x0 + i + ((P.seed + i) % 5), bottom + 1 + (i % 3), 3, 1);
        for (const side of [0, 1]) {
          for (let j = 0; j < 3; j++) {
            const wx = side ? x1 - 6 - j * 4 : x0 + 4 + j * 4, len = 12 + ((P.seed + j * 7) % 10);
            for (let k = 0; k < len; k++) {
              ctx.fillStyle = k % 3 ? '#2e7a4a' : '#4aa060';
              ctx.fillRect(Math.round(wx + Math.sin(t * 1.8 + k * 0.4 + j) * (k / len) * 2), bottom - k, 1, 1);
            }
          }
        }
        // reeds on the near edges, up out of the damp sand
        for (const ex of [x0 - 6, x1 + 3]) {
          for (let j = 0; j < 4; j++) {
            const rx = ex + j, len = 6 + ((P.seed + j * 3) % 6);
            for (let k = 0; k < len; k++) {
              ctx.fillStyle = k === len - 1 ? '#c8a050' : j % 2 ? '#5a7a32' : '#7a9a40';
              ctx.fillRect(Math.round(rx + Math.sin(t * 2 + j) * (k / len) * 1.5), F - 4 - k, 1, 1);
            }
          }
        }
      }
    }

    /** The water over whatever's in it: a see-through blue, the surface line rippling, bubbles. */
    renderPoolsFront(ctx, camX, ox, oy) {
      const t = this.time;
      for (const P of this.poolsIn(camX - 40, camX + W + 40)) {
        const x0 = Math.round(P.x0 - camX + ox), x1 = Math.round(P.x1 - camX + ox), w = x1 - x0;
        const top = P.surface + oy, bottom = P.bottom + oy;
        ctx.fillStyle = NT.Transitions.ditherStyle(ctx, 0.38, '#2a74a2') || '#2a74a2';
        ctx.fillRect(x0, top + 1, w, bottom - top - 1);
        for (let x = 0; x < w; x++) {
          const yy = top + Math.round(Math.sin(x * 0.3 + t * 3.1 + P.seed) * 0.8);
          ctx.fillStyle = (x + Math.floor(t * 10)) % 9 === 0 ? '#ffffff' : '#c8eefa';
          ctx.fillRect(x0 + x, yy, 1, 1);
        }
        // bubbles rising
        for (let i = 0; i < 5; i++) {
          const u = ((t * 0.35 + i * 0.21 + P.seed * 0.001) % 1);
          const bx = x0 + ((i * 41 + P.seed) % Math.max(1, w - 6)) + 3 + Math.round(Math.sin(t * 3 + i) * 1.5);
          const by = Math.round(bottom - 2 - u * (bottom - top - 4));
          ctx.fillStyle = '#d8f4ff';
          ctx.fillRect(bx, by, 1, 1);
          if (i % 2) ctx.fillRect(bx + 1, by - 1, 1, 1);
        }
      }
    }

    /** The far ground shimmering like water (it isn't). */
    drawMirage(h) {
      if (!this.quality.effects) return;
      const t = this.time;
      for (let x = 0; x < W; x++) {
        const n = Utils.noise1(x * 0.018 + t * 0.12, 3);
        if (n < 0.55) continue;
        const k = Math.min(1, (n - 0.55) / 0.3);
        for (let r = 0; r < 3; r++) {
          const y = HORIZON + 5 + r;
          if (PixelBuffer.bayer(x + Math.floor(t * 3), y) > k * (1 - r * 0.3)) continue;
          h.fillStyle = r < 1 ? '#c4e0ec' : '#dcebe6';
          h.fillRect(x, y, 1, 1);
        }
      }
    }

    drawVultures(ctx, camX, ox, oy) {
      const vul = NT.Critters.vulture();
      for (const v of this.vultures) {
        const cx = ((Math.round(v.cx - camX * 0.02) % (W + 240)) + W + 240) % (W + 240) - 120;
        const x = Math.round(cx + Math.cos(v.a) * v.r * 1.6), y = Math.round(v.cy + Math.sin(v.a) * v.r * 0.45);
        const glide = Math.sin(v.a * 3) > -0.7;
        const frame = glide ? vul.fly.right[1] : vul.fly.right[Math.floor(this.time * 6) % 2];
        ctx.drawImage(frame, x - 9 + ox, y - 3 + oy);
      }
    }

    drawRow(ctx, r, camX, ox, oy) {
      const shadowStyle = NT.Transitions.ditherStyle(ctx, 0.55, '#8a5832');
      for (const { o, sx } of this.visible(r, camX).sort((a, b) => a.o.y - b.o.y)) {
        const s = o.sprite;
        const x = sx - Math.floor(s.width / 2) + ox, y = o.y - s.height + 1 + oy;
        // a hard shadow, cast left (the sun's up to the right); a long one for tall things
        if (!ROWS[r].haze && shadowStyle) {
          ctx.fillStyle = shadowStyle;
          const reach = TALL[o.kind] ? Math.round(s.height * 0.55) : Math.round(s.width * 0.4);
          ctx.fillRect(x - reach, o.y - 1 + oy, reach + Math.round(s.width * 0.75), 2);
          ctx.fillRect(x - Math.round(reach * 0.5), o.y + 1 + oy, Math.round(reach * 0.5 + s.width * 0.5), 1);
        }
        ctx.drawImage(s, x, y);
        if (o.lizard) {
          // a lizard on top of it, doing push-ups in the sun
          const lz = NT.Critters.lizard(), up = Math.floor(this.time * 2.5 + o.seed) % 3 === 0;
          const set = up ? lz.pushup : lz.idle;
          ctx.drawImage(set[o.seed % 2 ? 'left' : 'right'][0], sx - 7 + ox, y - 3 + oy - (up ? 1 : 0));
        }
      }
    }

    drawTumbles(ctx, camX, ox, oy, front) {
      for (const t of this.tumbles) {
        if (!!ROWS[t.r].front !== front) continue;
        const sx = Math.round(t.x - camX * t.f), by = Math.round(t.base);
        if (sx < -20 || sx > W + 20) continue;
        ctx.fillStyle = NT.Transitions.ditherStyle(ctx, 0.5, '#8a5832') || '#8a5832';
        const lift = Math.min(1, -t.y / 30);
        ctx.fillRect(sx - 5 + Math.round(lift * 2) + ox, by + oy, Math.round(10 - lift * 4), 2);
        const fr = A.tumbleweed(Math.floor(t.roll / 6) % 4);
        ctx.drawImage(fr, sx - 7 + ox, Math.round(by + t.y) - 14 + oy);
      }
    }

    drawScorch(ctx, camX, ox, oy) {
      const cool = this.scorchCool, x = Math.round(START - camX - cool.width / 2 + ox), y = FLOOR - 7 + oy;
      ctx.drawImage(cool, x, y);
      if (this.heat > 0) {
        // still glowing: the red-hot cracks, fading
        ctx.save();
        ctx.globalAlpha = Math.min(1, this.heat * 1.4);
        ctx.drawImage(A.scorch(), x, y);
        ctx.restore();
      }
    }

    drawFootprints(ctx, camX, ox, oy) {
      for (const f of this.footprints) {
        const sx = Math.round(f.x - camX);
        if (sx < -4 || sx > W) continue;
        if (f.age > 9 && PixelBuffer.bayer(sx, f.y) < (f.age - 9) / 5) continue;
        ctx.fillStyle = '#b07c48';
        ctx.fillRect(sx + ox, f.y + oy, 3, 1);
        ctx.fillStyle = '#f6d79c';
        ctx.fillRect(sx + ox, f.y + 1 + oy, 3, 1);
      }
    }
  }

  Desert.FLOOR = FLOOR;
  Desert.START = START;
  Desert.WALL = WALL;
  Desert.MASK_AT = MASK_AT;
  Desert.STORM_AT = STORM_AT;
  Desert.REVEAL_X = REVEAL_X;
  Desert.BARRIER_X = BARRIER_X;
  Desert.HOUSE_X = HOUSE_X;
  Desert.KEY_X = KEY_X;
  Desert.CLAWS_X = CLAWS_X;
  Desert.ODD = ODD;
  Desert.GROUND = GROUND;
  Desert.HORIZON = HORIZON;
  Desert.DUST = DUST;
  Desert.DEBRIS = DEBRIS;
  Desert.ROWS = ROWS;
  NT.Desert = Desert;
})(window.NT);
