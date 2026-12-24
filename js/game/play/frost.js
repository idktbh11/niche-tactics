/*
 * The glacial frostlands, as a place you walk through: flat snow underfoot (the physics), and
 * everything you see. Painted with NT.FrostArt.
 *
 *   far off     a low grey sky with banks of snow cloud blowing over, two ranges of mountains
 *               deep in snow, walls of glacier ice, white fir forests, drifts - each further one
 *               slower
 *   the ground  bands of snow running away from you: the nearer a band, the faster it slides
 *               by (yours, the walking line, moves with you)
 *   on it       firs bent under the snow (some buried to their tops), drifts and mounds, frozen
 *               dead trees, ice rocks and crystals, boulders, stumps, and now and then something
 *               left out here (a sled, a signpost, a pair of huge tusks); your footprints; the
 *               crater where you landed (steaming for a while after). It's deep: it comes up over
 *               the feet of whatever's standing in it
 *   the storm   a blizzard's already blowing when you land: driving snow, in four depths, coming in
 *               from up ahead, sheets of it going past, and gusts. It only gets worse from there
 *               (storm: how bad, by where you are - stormAt): thicker and faster, everything far off
 *               lost in it, the view closing in round you. Snowballs roll by in the distance.
 *   the cave    a long way in (CAVE_AT), a great heap of glacier ice standing back off the way, with a way
 *               in at the foot of it (behind the walking line, its mouth just behind your feet: you go in
 *               at it - js/game/play/frost-end.js). Past it the snow's a wall of white (WHITE_FROM, thicker
 *               the further on: white), and at WALL_AT there's no going any further at all (maxX)...
 *   past it     ...until vuka's told you the way on (story.vuka: the frost state moves maxX on). Then the white's
 *               no wall: walk into it and it's all round you instead (the view closed right in round you), and
 *               from WALL_AT the storm shoves you back (js/game/play/frost-end.js) - and the further you shove on,
 *               the more the white comes down over everything, you too (blind), until at END_AT it's all there
 *               is. Out there, the black soul (js/game/play/frost-soul.js: drawn into the white with the hooks
 *               renderOverlay takes); where its beam comes down, the snow's melted to the dirt (melt).
 *
 * The bands are tiles that wrap, and what's on them comes from the stretch it's in (the same every time
 * you pass). To the left, a little way behind where you landed, a sheer wall of glacier ice (minX).
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer, Utils, FrostArt: A } = NT;
  const C = (h) => Color.toInt(h);
  const { rand, pick, clamp, lerp, damp, TAU } = Utils;
  const W = NT.Config.width, H = NT.Config.height;
  const TILE = A.TILE;

  const FLOOR = 274; // the walking line: where your feet are
  const HORIZON = 150;
  const GROUND = 238; // the far edge of the snow you walk on
  const START = 1000; // where the red blast sets you down
  const EDGE = START - 80; // the face of the ice wall behind you: as far back as you can go
  const BLANKET_AT = START + 380; // far enough along: the blanket comes out
  const DEEP_AT = BLANKET_AT + 3400; // a long way in (a save that got this far continues from here)
  const CAVE_AT = DEEP_AT + 1500; // the middle of the cave's mouth: the only way on
  const WHITE_FROM = CAVE_AT + 60; // past it, the snow's a wall of white, thicker and thicker...
  const WALL_AT = CAVE_AT + 340; // ...until there's no going any further at all (till vuka's told you the way on: then the storm shoves you back from here)
  const END_AT = WALL_AT + 480; // (...and shoving on into it this far, the white's come down over everything)
  const CHUNK = 480; // the frostlands are made a stretch this wide at a time

  /** How bad the blizzard is at x: 0 where you land (it's a blizzard already), and worse the further in, always (toward 1). */
  const stormAt = (x) => 1 - Math.exp(-Math.max(0, x - BLANKET_AT) / 2600);
  /** Past the cave, how far into the white you are at x (0 short of it, 1 at the very end). */
  const whiteAt = (x) => clamp((x - WHITE_FROM) / (WALL_AT - WHITE_FROM), 0, 1);

  /** How fast something on the ground at screen row y slides past, compared to the walking line. */
  const rowFactor = (y) => Math.max(0.86, 1 + (y - FLOOR) * 0.0036);

  // the bands of ground, far to near: [top, bottom); the walking line's band moves exactly with you
  const BANDS = [238, 242, 246, 251, 256, 262, 268, 281, 289, 298, 308, 319, 331, 345, 360];

  // what can turn up on each row of the ground, and how often ([kind, weight])
  const ROWS = [
    { id: 'far', y: [243, 252], gap: [18, 58], haze: 0.4, kinds: [['smallPine', 5], ['pine', 4], ['buried', 4], ['iceRock', 1.5], ['mound', 4], ['crystals', 1], ['deadTree', 1]] },
    { id: 'back', y: [257, 267], gap: [32, 92], clear: 90, kinds: [['pine', 8], ['smallPine', 4], ['buried', 5], ['bank', 5], ['deadTree', 3], ['boulder', 3], ['iceRock', 3], ['crystals', 3], ['mound', 4], ['bush', 2], ['stump', 1.5], ['sign', 0.4], ['sled', 0.5], ['tusks', 0.35]] },
    { id: 'front', y: [287, 300], gap: [50, 130], clear: 76, front: true, kinds: [['mound', 6], ['bank', 5], ['bush', 2.5], ['iceRock', 2.5], ['crystals', 2], ['stump', 1]] },
    { id: 'near', y: [312, 330], gap: [130, 320], clear: 60, front: true, kinds: [['bank', 6], ['mound', 4], ['bush', 1.5], ['iceRock', 1]] },
  ];
  const SPRITES = {
    pine: (r) => A.pine(r.int(0, 7)),
    smallPine: (r) => A.smallPine(r.int(0, 5)),
    buried: (r) => A.buried(r.int(0, 5)),
    deadTree: (r) => A.deadTree(r.int(0, 4)),
    bush: (r) => A.bush(r.int(0, 4)),
    iceRock: (r) => A.iceRock(r.int(0, 5)),
    boulder: (r) => A.boulder(r.int(0, 3)),
    crystals: (r) => A.crystals(r.int(0, 4)),
    mound: (r) => A.mound(r.int(0, 6)),
    bank: (r) => A.bank(r.int(0, 5)),
    stump: () => A.stump(),
    sled: () => A.sled(),
    sign: () => A.sign(),
    tusks: () => A.tusks(),
  };
  const TALL = { pine: true, deadTree: true, sign: true, tusks: true, crystals: true };
  const SNOWY = { mound: true, bank: true, buried: true }; // (nothing but the ground's own snow at the foot of it: no shadow)

  // snow kicked up off the ground (for NT.VFX's dust and quakes, out here)
  const DUST = ['#ffffff', '#e2ebf8', '#b8c8e4'];
  const DEBRIS = ['#ffffff', '#d6e2f4', '#9db0d6'];

  /** A sprite pushed back into the haze (for the far row). */
  const hazeCache = new WeakMap();
  function hazed(canvas, k) {
    let c = hazeCache.get(canvas);
    if (c) return c;
    c = NT.Sprite.tinted(canvas, A.HAZE, k);
    hazeCache.set(canvas, c);
    return c;
  }

  /** A whole number for a stretch (so each stretch always comes out the same). */
  const stretchSeed = (row, n) => ((Math.imul(n | 0, 0x9e3779b1) ^ Math.imul(row + 7, 0x85ebca6b)) >>> 0) || 1;

  // the driving snow, in four depths (far: small and slow; near: big and fast). Each pair is [where you land, at its
  // very worst]: how many flakes, how fast they fall and blow, how long a streak (or trail) each one has; f: how far
  // they shift as you walk (parallax); trail, under: the near ones' trails, and the shade on their undersides
  const FLAKES = [
    { n: [290, 340], fall: [40, 48], blow: [170, 220], long: [2, 2], f: 0.3, size: 1, colors: ['#e4ebf4', '#ffffff'] },
    { n: [250, 310], fall: [60, 70], blow: [280, 360], long: [3, 4], f: 0.7, size: 1, colors: ['#f2f6fb', '#ffffff'] },
    { n: [130, 170], fall: [90, 104], blow: [410, 540], long: [5, 7], f: 1.15, size: 2, colors: ['#ffffff'], trail: '#eaf0f9', under: '#a9bbd8' },
    { n: [22, 34], fall: [124, 140], blow: [570, 720], long: [8, 12], f: 1.6, size: 4, colors: ['#ffffff'], trail: '#eaf0f9', under: '#b4c4de' },
  ];
  // the sheets of it going past: one behind you, one in front; how fast, and how thick [where you land, at its worst]
  const VEILS = [
    { seed: 3, thick: 0.9, blow: [320, 430], alpha: [0.85, 0.95], f: 0.5 },
    { seed: 8, thick: 1.1, blow: [560, 740], alpha: [0.65, 1], f: 1.2 },
  ];
  // what the air's full of, far off: a blue-grey murk (so the snow blowing through it shows up white)
  const MURK = [188, 200, 217];
  const murk = (k) => 'rgba(' + MURK.join(', ') + ', ' + clamp(k, 0, 1).toFixed(3) + ')';
  // the white past the cave: how wide a piece of it at its thickest is kept (it's drawn over and over to the end of the
  // view), and how much more of it there is above and below the screen (for when the camera shakes)
  const SOLID = 64, WHITE_PAD = 12;

  let painted = null; // everything painted for it (the first time you land here, then kept)

  class Frost {
    constructor(game) {
      this.game = game;
      this.floor = FLOOR;
      this.minX = EDGE - 6; // (you stop with your back to the ice)
      this.maxX = WALL_AT; // (and in the white past the cave, at the end of it)
      this.width = Infinity;
      // the snow under your feet, all the way; the ice wall behind you
      this.solids = [{ x: -1e9, y: FLOOR, w: 2e9, h: 200 }, { x: EDGE - 4000, y: -2000, w: 4000, h: 4000 }];
      this.platforms = [];
      this.storm = 0; // how bad the blizzard is (0-1: stormAt), set by the frost state
      this.white = 0; // past the cave, how far into the white you are (0-1: whiteAt) - set by the frost state...
      this.whiteK = 0.45; // ...how thick it is (once the storm's got worse, all the way)...
      this.focus = null; // ...and where the clear patch in the snow is (x), while a beat has the camera (null: round you)
      this.close = 0; // the white closed right in round you (0-1: in the white past the cave, once you can go on into it)
      this.blind = 0; // the white over everything, you too (0-1: at the end of the push past the cave, all of it)
      this.melt = null; // where the black soul's beam came down: the snow melted to the dirt ({ x })
      this.steamAt = START; // (where the steam's coming up from: the crater you landed in, or the melt)
      this.time = 0;
      this.particles = new NT.ParticleSystem(400);
      this.chunks = ROWS.map(() => new Map());
      this.footprints = [];
      this.stepAcc = 0;
      this.stepSide = 0;
      this.lastX = null;
      this.rollers = []; // snowballs rolling past far off (just to look at)...
      this.nextRoller = rand(4, 8);
      this.rolling = true; // ...or not (on the way on past the cave, none: set by the frost state)
      this.gust = 0;
      this.nextGust = rand(3, 7);
      this.wind = 1; // how hard it's blowing just now (a gust: harder)
      this.carried = FLAKES.map(() => ({ x: rand(0, 4000), y: rand(0, 4000) })); // how far it's blown each depth of snow so far...
      this.flakeAt = new Int32Array(1000); // (where the flakes are, while they're drawn)
      this.driven = VEILS.map(() => ({ x: rand(0, TILE), y: rand(0, H) })); // ...and each sheet of it
      this.cratered = false; // the crater where you landed (set by the landing)
      this.steam = 0; // ...steaming from the blast (seconds left)
      if (!painted) painted = this.paint();
      Object.assign(this, painted);
      if (!this.vigs.white) {
        // (the cave and the white past it, painted now - not the moment they come into view)
        A.cave();
        this.whiteRamp();
        this.vignette(30, 110);
        this.vignette(24, 92, 1);
      }
    }

    get quality() {
      return this.game.quality;
    }

    // --- painting (once) ---------------------------------------------------------------------

    paint() {
      const out = { vigs: {} };
      out.sky = A.sky(W, 300, HORIZON);
      out.cloudBanks = [
        { canvas: A.clouds({ h: 44, seed: 3, colors: ['#4e5872', '#5d6884', '#6e7a96'] }), y: 0, factor: 0.02, drift: 9 },
        { canvas: A.clouds({ h: 34, seed: 9, colors: ['#66718c', '#7a86a0', '#909cb4'] }), y: 30, factor: 0.035, drift: 17 },
      ];
      const mist = '#cdd8e6';
      // the far things, and how much of the murk lies in front of each [where you land, at the storm's worst]
      out.layers = [
        { canvas: A.peaks({ top: 50, bottom: 168, seed: 4, n: 17, colors: ['#98a6c0', '#a9b6cd', '#b4c1d6', '#cbd6e6', '#e0e8f2', '#f2f6fb'], rock: 0.12, mist, spur: 14 }), y: 50, factor: 0.03, murk: [0.32, 0.62] },
        { canvas: A.peaks({ top: 72, bottom: 208, seed: 12, n: 11, colors: ['#5c6c8e', '#7787a8', '#9fb2d2', '#c3d1e8', '#eaf0f9', '#ffffff'], rock: 0.18, mist, clear: 0.6, spur: 20 }), y: 72, factor: 0.07, murk: [0.26, 0.57] },
        { canvas: A.glacier({ top: 144, bottom: 214, seed: 21, haze: 0.25 }), y: 144, factor: 0.13, murk: [0.2, 0.46] },
        { canvas: A.forest({ top: 168, bottom: 224, seed: 31, haze: 0.28, gap: [5, 15], hmin: 18, hmax: 40 }), y: 168, factor: 0.2, murk: [0.15, 0.41] },
        { canvas: A.drifts({ top: 192, bottom: 240, base: 216, waves: [[4, 8], [9, 4], [17, 2]], seed: 23, tone: 0.9 }), y: 192, factor: 0.26, murk: [0.06, 0.21] },
        { canvas: A.forest({ top: 168, bottom: 244, seed: 37, haze: 0.1, gap: [8, 30], hmin: 28, hmax: 64 }), y: 168, factor: 0.32, murk: [0.16, 0.46] },
        { canvas: A.drifts({ top: 194, bottom: 270, base: 230, waves: [[3, 11], [7, 5], [13, 3]], seed: 9, tone: 0.95 }), y: 194, factor: 0.5, murk: [0.09, 0.31] },
      ];
      out.lip = A.drifts({ top: 322, bottom: 360, base: 345, waves: [[4, 8], [9, 4], [15, 2]], seed: 13, tone: 0.95 });
      out.ground = this.paintGround();
      out.bands = BANDS.slice(0, -1).map((y0, i) => {
        const y1 = BANDS[i + 1];
        return { y0, y1, f: y0 <= FLOOR && FLOOR < y1 ? 1 : rowFactor((y0 + y1) / 2) };
      });
      out.farBuf = NT.Sprite.canvas(W, GROUND);
      out.cliff = A.iceCliff(FLOOR + 6);
      out.veils = VEILS.map((v) => A.veil(v.seed, H, v.thick));
      out.groundMurk = this.paintGroundMurk();
      return out;
    }

    /**
     * The ground: a band at a time, each its own strip of snow (they slide at different speeds) - pale with
     * the haze far off, bluer in the hollows close up, with wind-cut ridges and glints of ice in it.
     */
    paintGround() {
      const h = H - GROUND;
      const buf = new PixelBuffer(TILE, h);
      const rng = new Utils.Random(41);
      for (let b = 0; b < BANDS.length - 1; b++) {
        const y0 = BANDS[b] - GROUND, y1 = BANDS[b + 1] - GROUND;
        const far = Math.max(0, (FLOOR - BANDS[b + 1]) / (FLOOR - GROUND)); // 1 at the far edge, 0 by the walking line
        const pal = A.SNOW.map((c) => C(Color.mix(c, A.HAZE, far * 0.5)));
        for (let y = y0; y < y1; y++) {
          const sy = y + GROUND;
          const base = sy < FLOOR ? 0.86 + far * 0.05 : 0.83 - (sy - FLOOR) * 0.0018;
          for (let x = 0; x < TILE; x++) {
            let L = base + 0.05 * Math.sin((TAU * 4 * x) / TILE + b * 1.1) + 0.035 * Math.sin((TAU * 11 * x) / TILE + b * 0.5) + (Utils.hash2(x, sy) - 0.5) * 0.03;
            if (y === y0 && b > 0) L += 0.06; // each band's near-side lip catches the light
            const t = clamp(L, 0, 1) * (pal.length - 1);
            let k = Math.floor(t);
            if (t - k > PixelBuffer.bayer(x, sy)) k++;
            buf.set(x, y, pal[Math.min(pal.length - 1, k)]);
          }
        }
        // wind-cut ridges in the snow: a blue shadow line with a white crest over it
        const bh = y1 - y0;
        if (bh >= 5) {
          const n = Math.round((TILE / 130) * (0.5 + b / (BANDS.length - 2)));
          for (let r = 0; r < n; r++) {
            const len = rng.int(20, 40 + b * 7), x0 = rng.int(0, TILE - 1);
            const yy = y0 + 1 + rng.int(0, bh - 4);
            const amp = bh > 8 ? 1 : 0.5, ph = rng.range(0, TAU);
            for (let k = 0; k < len; k++) {
              const x = (x0 + k) % TILE, y = yy + Math.round(Math.sin(k * 0.22 + ph) * amp);
              if (y < y0 || y + 1 >= y1) continue;
              buf.set(x, y, pal[5]);
              buf.set(x, y + 1, pal[3]);
            }
          }
        }
        // glints of ice in it
        for (let i = 0; i < 26 + b * 12; i++) {
          const x = rng.int(0, TILE - 1), y = y0 + rng.int(0, Math.max(0, bh - 1));
          buf.set(x, y, rng.chance(0.6) ? pal[5] : C('#dff4ff'));
        }
      }
      return buf.toCanvas();
    }

    /** The murk lying over the far side of the ground, thinning out toward you. */
    paintGroundMurk() {
      const h = FLOOR - 8 - GROUND, c = NT.Sprite.canvas(W + 8, h), x = c.getContext('2d');
      for (let y = 0; y < h; y++) {
        x.fillStyle = murk(Math.pow(1 - y / h, 1.3));
        x.fillRect(0, y, W + 8, 1);
      }
      return c;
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
        list.push({ kind, x, y, sprite, seed: rng.int(0, 999) });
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
      // keep it bare round where you landed, round where the black soul finds you (past the push: you, diving out from
      // under its beam - nothing behind you to get lost against, close up), and in front of the ice wall
      const landed = row.clear ? W / 2 + (START - W / 2) * f : null;
      const found = row.clear ? W / 2 + (END_AT + 30 - W / 2) * f : null;
      const wall = W / 2 + (EDGE - W / 2) * f;
      const out = [];
      for (let n = Math.floor((view - 80) / CHUNK); n <= Math.floor((view + W + 80) / CHUNK); n++) {
        for (const o of this.stretch(r, n)) {
          if (landed !== null && Math.abs(o.x - landed) < row.clear) continue;
          if (found !== null && Math.abs(o.x - found) < row.clear + 30) continue;
          if (!row.haze && o.x < wall + 30) continue;
          const sx = Math.round(o.x - view);
          if (sx < -80 || sx > W + 80) continue;
          out.push({ o, sx });
        }
      }
      return out;
    }

    // --- the loop ----------------------------------------------------------------------------

    update(dt, camX, player) {
      this.time += dt;
      this.particles.density = this.quality.particleDensity;
      this.particles.update(dt);
      if (player) this.trackSteps(player);
      for (const f of this.footprints) f.age += dt;
      this.footprints = this.footprints.filter((f) => f.age < 12);
      this.updateRollers(dt, camX);
      this.updateWind(dt);
      if (this.quality.ambient) {
        // snow blowing along the ground
        const rate = (this.gust > 0 ? 130 : 60) * (1 + this.storm * 0.8);
        if (Math.random() < dt * rate) {
          const y = rand(GROUND + 2, H);
          const k = rowFactor(y);
          this.particles.spawn({ x: camX + W + 6, y, vx: -rand(130, 240) * k * this.wind, vy: rand(-10, 4), life: rand(2.5, 4.5), colors: ['#ffffff', '#e2ebf8'], w: pick([1, 2, 3, 5]), h: 1, layer: y > FLOOR ? 1 : 0, wobble: 1, wobbleSpeed: rand(4, 8) });
        }
      }
      // the crater steaming, for a while after the landing (or the beam)
      if (this.steam > 0) {
        this.steam -= dt;
        if (Math.random() < dt * 16 * Math.min(1, this.steam / 3)) {
          this.particles.spawn({ x: this.steamAt + rand(-16, 16), y: FLOOR - 1, vx: rand(-6, 6) - 14, vy: -rand(14, 30), drag: 0.4, life: rand(1.4, 2.6), colors: ['#f4f8ff', '#dfe7f2', '#c4d0e2'], size: 2, layer: 0, force: true });
        }
      }
    }

    /**
     * The wind: every so often (more often, further in) it gets up even more for a couple of seconds. How far it's carried
     * the snow is added up as it goes, so the snow speeds up and slows down with it.
     */
    updateWind(dt) {
      const S = this.storm;
      this.nextGust -= dt;
      if (this.nextGust <= 0) {
        this.gust = rand(1.6, 2.8);
        this.nextGust = rand(5, 10) * (1 - S * 0.45);
      }
      this.gust = Math.max(0, this.gust - dt);
      this.wind = damp(this.wind, this.gust > 0 ? 1.6 : 1, 2.5, dt);
      FLAKES.forEach((L, i) => {
        this.carried[i].x += lerp(L.blow[0], L.blow[1], S) * this.wind * dt;
        this.carried[i].y += lerp(L.fall[0], L.fall[1], S) * dt;
      });
      VEILS.forEach((v, i) => {
        const d = lerp(v.blow[0], v.blow[1], S) * this.wind * dt;
        this.driven[i].x += d;
        this.driven[i].y += d * A.VEIL_SLOPE; // (it comes down the way its streaks lie)
      });
    }

    /** Footprints: one each time you've gone a stride along the ground (deep ones: it's soft). */
    trackSteps(p) {
      if (this.lastX === null) this.lastX = p.x;
      const moved = Math.abs(p.x - this.lastX);
      this.lastX = p.x;
      if (!p.onGround || moved <= 0 || moved > 20 || p.state === 'dash' || p.y > FLOOR + 1) return;
      this.stepAcc += moved;
      const stride = Math.abs(p.body.vx) > 70 ? 9 : 6;
      if (this.stepAcc < stride) return;
      this.stepAcc = 0;
      this.stepSide ^= 1;
      this.footprints.push({ x: Math.round(p.x - 2 + this.stepSide * 2), y: FLOOR - 1 + this.stepSide, age: 0 });
      if (this.footprints.length > 140) this.footprints.shift();
    }

    /** Snowballs rolling by far off, now and then (further in, more of them; none on the way on: this.rolling). Just to look at. */
    updateRollers(dt, camX) {
      this.nextRoller -= dt * (0.4 + this.storm);
      if (this.nextRoller <= 0 && this.rolling) {
        this.nextRoller = rand(4, 9);
        const r = 0; // (the far row)
        const f = rowFactor((ROWS[r].y[0] + ROWS[r].y[1]) / 2);
        this.rollers.push({ r, f, x: camX * f + W + 30, base: rand(ROWS[r].y[0], ROWS[r].y[1]), speed: rand(60, 110), roll: 0, size: pick([4, 5, 6]), bounce: 0 });
      }
      for (const t of this.rollers) {
        t.x -= t.speed * dt;
        t.roll += t.speed * dt;
      }
      this.rollers = this.rollers.filter((t) => t.x - camX * t.f > -60);
    }

    // --- drawing -----------------------------------------------------------------------------

    /** A TILE-wide layer at a parallax factor (it wraps). */
    drawWrapped(ctx, canvas, f, y, camX, ox, oy, shift = 0) {
      const off = Math.round((((camX * f + shift) % TILE) + TILE) % TILE);
      ctx.drawImage(canvas, -off + ox, y + oy);
      if (TILE - off < W + 2) ctx.drawImage(canvas, TILE - off + ox, y + oy);
    }

    /** Behind you: sky to the ground, and everything on the rows behind the walking line. */
    renderBack(ctx, camX, ox, oy) {
      const S = this.storm;
      const fb = this.farBuf, h = fb.getContext('2d');
      h.drawImage(this.sky, 0, 0);
      for (const c of this.cloudBanks) this.drawWrapped(h, c.canvas, c.factor, c.y, camX, 0, 0, this.time * c.drift);
      // (the murk's in front of each layer in turn: the further off something is, the more of it there is in the way)
      for (const l of this.layers) {
        this.drawWrapped(h, l.canvas, l.factor, l.y, camX, 0, 0);
        h.fillStyle = murk(lerp(l.murk[0], l.murk[1], S));
        h.fillRect(0, 0, W, GROUND);
      }
      ctx.drawImage(fb, ox, oy);
      // the ground, band by band
      for (const b of this.bands) {
        const off = Math.round(((camX * b.f) % TILE + TILE) % TILE);
        const sy = b.y0 - GROUND, hh = b.y1 - b.y0;
        const first = Math.min(W, TILE - off);
        ctx.drawImage(this.ground, off, sy, first, hh, ox, b.y0 + oy, first, hh);
        if (first < W) ctx.drawImage(this.ground, 0, sy, W - first + 2, hh, first + ox, b.y0 + oy, W - first + 2, hh);
      }
      ctx.save();
      ctx.globalAlpha = 0.6 + 0.35 * S;
      ctx.drawImage(this.groundMurk, ox - 4, GROUND + oy);
      ctx.restore();
      this.drawVeil(ctx, 0, camX, ox, oy);
      this.drawSnowfall(ctx, camX, ox, oy, 0);
      for (let r = 0; r < ROWS.length; r++) if (!ROWS[r].front) this.drawRow(ctx, r, camX, ox, oy);
      this.drawRollers(ctx, camX, ox, oy);
      // the cave, and past it the white (down to the walking line: the rest of it's drawn over the front rows)
      this.drawCave(ctx, camX, ox, oy);
      this.drawWhite(ctx, camX, ox, oy, -WHITE_PAD, FLOOR + 3);
      // the walking line: the ice wall, where you landed, and where you've been
      this.drawCliff(ctx, camX, ox, oy);
      if (this.cratered) this.drawCrater(ctx, START, camX, ox, oy);
      if (this.melt) this.drawCrater(ctx, this.melt.x, camX, ox, oy);
      this.drawFootprints(ctx, camX, ox, oy);
      this.particles.render(ctx, ox - Math.round(camX), oy, 0);
    }

    /** The rows in front of the walking line (low things: nothing on them stands up as far as you). */
    renderFrontRows(ctx, camX, ox, oy) {
      for (let r = 0; r < ROWS.length; r++) if (ROWS[r].front) this.drawRow(ctx, r, camX, ox, oy);
    }

    /**
     * Over everything: snow blowing past, the lip of a drift right by the camera, the view closing in - and at the end
     * of the push, the white over all of it. hook (optional): { under(ctx), over(ctx) }, drawn into it: under, in the
     * storm (the white's thinned off it: you can see it out there); over, over the white too (it shines through).
     */
    renderOverlay(ctx, camX, ox, oy, hook) {
      const S = this.storm;
      this.particles.render(ctx, ox - Math.round(camX), oy, 1);
      this.drawSnowfall(ctx, camX, ox, oy, 1);
      this.drawWrapped(ctx, this.lip, 1.4, 322, camX, ox, oy);
      this.drawWhite(ctx, camX, ox, oy, FLOOR + 3, H + WHITE_PAD);
      // the cold: a blue-white wash over everything
      ctx.fillStyle = 'rgba(214, 225, 240, ' + (0.1 + 0.08 * S).toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H);
      // you can see so far round you, and no further: less, the worse it gets - and in the white, next to nothing (once
      // you can go on into it, nothing at all past a stride or two of you: close)
      const fx = this.focus !== null ? this.focus : this.lastX === null ? camX + W / 2 : this.lastX;
      const x = Math.round(fx - camX + ox), y = FLOOR - 40 + oy;
      ctx.save();
      for (const [r, over, alpha, cap] of [[270, 190, 0.8 + 0.2 * S], [84, 176, Math.pow(S, 1.3)], [30, 110, this.white], [24, 92, this.close, 1]]) {
        if (alpha < 0.01) continue;
        const v = this.vignette(r, over, cap);
        ctx.globalAlpha = alpha;
        ctx.drawImage(v, x - (v.width >> 1), y - (v.height >> 1));
      }
      ctx.restore();
      this.drawVeil(ctx, 1, camX, ox, oy);
      if (hook) hook.under(ctx);
      if (this.blind > 0.004) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, this.blind);
        ctx.fillStyle = '#e8eef6';
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }
      if (hook) hook.over(ctx);
      this.drawSnowfall(ctx, camX, ox, oy, 2);
      this.drawSnowfall(ctx, camX, ox, oy, 3);
    }

    /** The air thick with snow, all but a clear patch in the middle: dithered, from r px out, thick by `over` px further - as thick as cap at most (made once). */
    vignette(r, over, cap = 0.88) {
      const key = r + '|' + over + '|' + cap;
      if (this.vigs[key]) return this.vigs[key];
      const w = W + 420, h = H + 120; // (big enough to cover the view with you at either side of it)
      const buf = new PixelBuffer(w, h);
      const white = C('#e2e9f3'), blue = C('#bccadd');
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const d = Math.hypot(x - w / 2, (y - h / 2) * 1.25);
          const k = clamp((d - r) / over, 0, 1);
          const b = PixelBuffer.bayer(x, y);
          if (b < k * cap) buf.set(x, y, b < k * 0.4 ? white : blue);
        }
      }
      this.vigs[key] = buf.toCanvas();
      return this.vigs[key];
    }

    /**
     * The white past the cave, as a dither: from nothing at WHITE_FROM to solid at WALL_AT, then SOLID px of it solid
     * (made once). Its rows are the screen's, WHITE_PAD over at the top and bottom.
     */
    whiteRamp() {
      if (this.vigs.white) return this.vigs.white;
      const R = WALL_AT - WHITE_FROM, w = R + SOLID, h = H + WHITE_PAD * 2;
      const buf = new PixelBuffer(w, h);
      const white = C('#e6ecf5'), blue = C('#c2cfe1');
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const k = Math.pow(Math.min(1, x / R), 0.85), b = PixelBuffer.bayer(x, y);
          if (b < k) buf.set(x, y, b < k * 0.62 ? white : blue);
        }
      }
      this.vigs.white = buf.toCanvas();
      return this.vigs.white;
    }

    /**
     * The driving snow, one depth of it (0 far ... 3 right by the camera): flakes that fall and blow in from up ahead, worked
     * out from how far the wind's carried it (no flakes to keep track of), shifting as you walk. The far ones are streaks; the
     * near ones are flakes with a trail behind them, longer the faster they go.
     */
    drawSnowfall(ctx, camX, ox, oy, depth) {
      const L = FLAKES[depth], S = this.storm, to = this.carried[depth], t = this.time, span = W + 40;
      const n = Math.round(lerp(L.n[0], L.n[1], S) * (this.quality.ambient ? 1 : 0.45));
      const long = Math.round(lerp(L.long[0], L.long[1], S) * this.wind);
      const at = this.flakeAt; // (x, y, x, y...)
      for (let i = 0; i < n; i++) {
        const a = Utils.hash2(i, depth * 31 + 1), b = Utils.hash2(i, depth * 31 + 2), sp = 0.75 + Utils.hash2(i, depth * 31 + 3) * 0.5;
        at[i * 2] = Math.round((((a * span - to.x * sp - camX * L.f + Math.sin(t * 1.3 + i) * 3) % span) + span) % span) - 20 + ox;
        at[i * 2 + 1] = Math.round((b * H + to.y * sp) % H) + oy;
      }
      /** The same part of every flake (or every other one), a colour at a time. */
      const each = (color, from, every, dx, dy, w, h) => {
        ctx.fillStyle = color;
        for (let i = from; i < n; i += every) ctx.fillRect(at[i * 2] + dx, at[i * 2 + 1] + dy, w, h);
      };
      const z = L.size;
      if (z === 1) {
        for (const k of [0, 1]) each(L.colors[k], k, 2, 0, 0, long, 1);
        return;
      }
      each(L.under, 0, 1, 0, z, z, 1); // (its underside: it shows up against the snow)
      each(L.trail, 0, 1, z, 0, long, 1);
      if (z === 2) {
        each(L.colors[0], 0, 1, 0, 0, 2, 2);
      } else {
        each(L.colors[0], 0, 1, 0, 1, z, z - 2);
        each(L.colors[0], 0, 1, 1, 0, z - 2, z);
      }
    }

    /** A sheet of driving snow going past (0 behind you, 1 in front): thicker in a gust, and the further in you are. */
    drawVeil(ctx, i, camX, ox, oy) {
      const V = VEILS[i], to = this.driven[i], c = this.veils[i];
      const x = Math.round((((camX * V.f + to.x) % TILE) + TILE) % TILE), y = Math.round(to.y % H);
      ctx.save();
      ctx.globalAlpha = clamp(lerp(V.alpha[0], V.alpha[1], this.storm) * (0.7 + 0.3 * this.wind), 0, 1);
      for (const yy of [y - H, y]) {
        ctx.drawImage(c, ox - x, yy + oy);
        if (TILE - x < W + 2) ctx.drawImage(c, TILE - x + ox, yy + oy);
      }
      ctx.restore();
    }

    drawRow(ctx, r, camX, ox, oy) {
      const shadowStyle = NT.Transitions.ditherStyle(ctx, 0.4, '#7a8db8');
      for (const { o, sx } of this.visible(r, camX).sort((a, b) => a.o.y - b.o.y)) {
        const s = o.sprite;
        const x = sx - Math.floor(s.width / 2) + ox, y = o.y - s.height + 1 + oy;
        // a soft blue shadow under it (the light's flat under all this cloud)
        if (!ROWS[r].haze && !SNOWY[o.kind] && shadowStyle) {
          ctx.fillStyle = shadowStyle;
          const w = Math.round(s.width * (TALL[o.kind] ? 0.7 : 0.9));
          ctx.fillRect(sx - Math.round(w / 2) + ox, o.y - 1 + oy, w, 2);
        }
        ctx.drawImage(s, x, y);
      }
    }

    drawRollers(ctx, camX, ox, oy) {
      for (const t of this.rollers) {
        const sx = Math.round(t.x - camX * t.f), by = Math.round(t.base);
        if (sx < -20 || sx > W + 20) continue;
        const fr = A.snowball(t.size, Math.floor(t.roll / 4) % 8);
        ctx.save();
        ctx.globalAlpha = 0.75 * (1 - this.storm * 0.4);
        ctx.drawImage(fr, sx - (fr.width >> 1) + ox, by - fr.height + 1 + oy);
        ctx.restore();
      }
    }

    /** Deep snow: it comes up over the feet of whatever's standing at x (w px wide) on the walking line. Not in a crater: that's melted. */
    drawFootSnow(ctx, x, w, ox, oy) {
      if (this.cratered && Math.abs(x - START) < 32) return;
      if (this.melt && Math.abs(x - this.melt.x) < 32) return;
      const s = A.footSnow(w);
      ctx.drawImage(s, Math.round(x - s.width / 2) + ox, FLOOR - 3 + oy);
    }

    /** The ice wall behind you, its face right where you stop. */
    drawCliff(ctx, camX, ox, oy) {
      const c = this.cliff, x = Math.round(EDGE - camX - c.width + A.CLIFF_FOOT + 6 + ox);
      if (x + c.width < 0 || x > W) return;
      ctx.drawImage(c, x, FLOOR + 6 - c.height + oy);
    }

    /** The cave, standing back off the way (the floor of its mouth just behind your feet), and the light catching now and then deep in it. */
    drawCave(ctx, camX, ox, oy) {
      const K = A.CAVE, c = A.cave();
      const x = Math.round(CAVE_AT - K.mouth.x - camX + ox), y = FLOOR - 2 - (K.h - 1) + oy;
      if (x > W || x + c.width < 0) return;
      ctx.drawImage(c, x, y);
      for (const [gx, gy, at] of K.glints) {
        const k = Math.sin(this.time * 1.3 + at);
        if (k < 0.6) continue;
        ctx.fillStyle = '#4f86c0';
        ctx.fillRect(x + gx, y + gy, 1, 1);
        if (k < 0.9) continue;
        ctx.fillRect(x + gx - 1, y + gy, 3, 1);
        ctx.fillRect(x + gx, y + gy - 1, 1, 3);
        ctx.fillStyle = '#effaff';
        ctx.fillRect(x + gx, y + gy, 1, 1);
      }
    }

    /** The white past the cave, from screen row y0 to y1 (behind the walking line; then, over the front rows, the rest). */
    drawWhite(ctx, camX, ox, oy, y0, y1) {
      const x = Math.round(WHITE_FROM - camX + ox);
      if (x >= W || this.whiteK <= 0) return;
      const c = this.whiteRamp(), R = WALL_AT - WHITE_FROM, sy = y0 + WHITE_PAD, hh = y1 - y0;
      ctx.save();
      ctx.globalAlpha = this.whiteK;
      ctx.drawImage(c, 0, sy, c.width, hh, x, y0 + oy, c.width, hh);
      for (let xx = x + c.width; xx < W; xx += SOLID) ctx.drawImage(c, R, sy, SOLID, hh, xx, y0 + oy, SOLID, hh);
      ctx.restore();
    }

    /** A crater melted down to the dirt, at x (where you landed; where the beam came down). */
    drawCrater(ctx, at, camX, ox, oy) {
      const c = A.crater(), x = Math.round(at - camX - c.width / 2 + ox), y = FLOOR - 7 + oy;
      if (x > W || x + c.width < 0) return;
      ctx.drawImage(c, x, y);
    }

    drawFootprints(ctx, camX, ox, oy) {
      for (const f of this.footprints) {
        const sx = Math.round(f.x - camX);
        if (sx < -4 || sx > W) continue;
        if (f.age > 7 && PixelBuffer.bayer(sx, f.y) < (f.age - 7) / 5) continue; // (filling back in with snow)
        ctx.fillStyle = '#8a9cc4';
        ctx.fillRect(sx + ox, f.y + oy, 3, 1);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(sx + ox, f.y + 1 + oy, 3, 1);
      }
    }
  }

  Frost.FLOOR = FLOOR;
  Frost.START = START;
  Frost.EDGE = EDGE;
  Frost.BLANKET_AT = BLANKET_AT;
  Frost.DEEP_AT = DEEP_AT;
  Frost.CAVE_AT = CAVE_AT;
  Frost.WHITE_FROM = WHITE_FROM;
  Frost.WALL_AT = WALL_AT;
  Frost.END_AT = END_AT;
  Frost.GROUND = GROUND;
  Frost.HORIZON = HORIZON;
  Frost.DUST = DUST;
  Frost.DEBRIS = DEBRIS;
  Frost.ROWS = ROWS;
  Frost.rowFactor = rowFactor;
  Frost.stormAt = stormAt;
  Frost.whiteAt = whiteAt;
  NT.Frost = Frost;
})(window.NT);
