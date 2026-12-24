/*
 * Frostlands art, drawn in code: the glacial frostlands you walk through (js/game/play/frost.js).
 *
 *   layers   sky(), clouds(), peaks(), glacier(), forest(), drifts(): the far things. All but the
 *            sky are TILE wide and wrap, so they scroll forever.
 *   trees    pine(seed), smallPine(seed), buried(seed) (only its top showing), deadTree(seed) (frozen, hung with
 *            icicles), bush(seed), stump()
 *   rock/ice iceRock(seed), boulder(seed) (snow on top), crystals(seed)
 *   snow     mound(seed), bank(seed) (a long drift), footSnow(w) (deep enough to cover feet), veil() (a sheet of it,
 *            driving past)
 *   remains  sled(), sign(), tusks() (something very big, frozen in long ago)
 *   moving   snowball(r, frame) (rolling: any size)
 *   marks    crater() (where the red blast set you down: the snow melted away round it),
 *            iceCliff(h) (the way you'd have come: a wall of ice)
 *   the cave cave() (a long way in, a heap of glacier ice with a way in at the foot of it; CAVE: its size, its mouth,
 *            where the light catches inside)
 *
 * Shadows go blue, lit faces go white. Everything is cached by its arguments where it gets asked for
 * more than once.
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer, Utils } = NT;
  const C = (h) => Color.toInt(h);
  const { clamp, TAU } = Utils;
  const bayer = PixelBuffer.bayer;

  const TILE = 1280;
  // snow, dark to light
  const SNOW = ['#5a6c96', '#7a8db8', '#9db0d6', '#c2d2ec', '#e2ebf8', '#ffffff'];
  const ICE = ['#23416e', '#355f98', '#4f86c0', '#7fb6e0', '#b8e0f6', '#effaff'];
  const PINE = ['#142430', '#1d3640', '#27494c', '#33604f', '#41745c'];
  const WOOD = ['#2e2228', '#4a3434', '#6a4c44', '#8a6a58'];
  const ROCK = ['#2c3040', '#454a60', '#636a82', '#868ea6', '#aab2c8'];
  const HAZE = '#d6dfeb';

  /** A ramp of colours as ints, pushed toward the haze by k (0-1). */
  const hazy = (cols, k) => cols.map((c) => C(Color.mix(c, HAZE, k)));
  /** Pick from a ramp by a level 0-1, dithered between neighbours. */
  function shadeAt(ramp, L, x, y) {
    const t = clamp(L, 0, 1) * (ramp.length - 1);
    let k = Math.floor(t);
    if (t - k > bayer(x, y)) k++;
    return ramp[Math.min(ramp.length - 1, k)];
  }

  /** Smooth value noise in two directions (0-1). */
  function noise2(x, y, seed = 0) {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const at = (a, b) => Utils.hash2(a + seed * 57, b + seed * 131);
    return (at(xi, yi) * (1 - u) + at(xi + 1, yi) * u) * (1 - v) + (at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u) * v;
  }

  // --- the far things ---------------------------------------------------------------------

  /** The sky in a snowstorm: low grey cloud, paler toward the horizon; then the white far off below it. */
  function sky(w, h, horizon) {
    const buf = new PixelBuffer(w, h);
    buf.gradientV(0, 0, w, horizon, ['#55607a', '#67728d', '#7f8ba6', '#9ba8bf', '#b9c4d6', '#d4dde9'].map(C), [0, 0.22, 0.46, 0.68, 0.86, 1]);
    buf.gradientV(0, horizon, w, h - horizon, ['#dde5ef', '#d0dbe9', '#c4d1e5'].map(C));
    return buf.toCanvas();
  }

  /** A TILE-wide bank of snow cloud: a lumpy underside, lit a little along its billows. */
  function clouds({ h, seed, colors }) {
    const buf = new PixelBuffer(TILE, h);
    const rng = new Utils.Random(seed);
    const col = colors.map(C);
    const waves = [[3, rng.range(0, TAU), h * 0.18], [7, rng.range(0, TAU), h * 0.12], [17, rng.range(0, TAU), h * 0.08], [31, rng.range(0, TAU), h * 0.05]];
    const under = (x) => h * 0.55 + waves.reduce((s, [k, ph, a]) => s + a * Math.sin((TAU * k * x) / TILE + ph), 0);
    for (let x = 0; x < TILE; x++) {
      const y0 = Math.round(under(x));
      for (let y = 0; y <= Math.min(h - 1, y0); y++) {
        const d = y0 - y; // how far up from the underside
        let L = d < 2 ? 0.1 : d < 5 ? 0.35 : 0.6 + 0.4 * (y / h < 0.3 ? 0 : 1) * 0.3;
        if (d >= 2 && d < 4 && Math.sin(x * 0.21) > 0.3) L += 0.25; // the billows catching light
        buf.set(x, y, shadeAt(col, L, x, y));
      }
    }
    return buf.toCanvas();
  }

  /**
   * A TILE-wide range of mountains, deep in snow: each one a ridge winding down from its summit (lit on its right,
   * in blue shade on its left) with spurs running off it, a little bare rock showing where it's too steep for snow
   * to lie, and blown snow hiding its foot (mist: below clear, 0-1 of the way down). The tall ones stand behind. colors: [rock in shade, rock, snow in
   * shade, half lit, lit, the ridges].
   */
  function peaks({ top, bottom, seed, colors, n, hmin = 0.42, rock = 0.2, mist, clear = 0.55, spur = 17 }) {
    const h = bottom - top;
    const buf = new PixelBuffer(TILE, h);
    const rng = new Utils.Random(seed);
    const fade = [0, 0.2, 0.4, 0.6, 0.8, 1].map((m) => colors.map((c) => C(Color.mix(c, mist, m)))); // (into the mist, a bit at a time)
    const list = [];
    for (let i = 0; i < n; i++) {
      list.push({ x: Math.round(((i + rng.range(0.05, 0.95)) / n) * TILE), hgt: h * rng.range(hmin, 0.98), sl: rng.range(0.62, 1.05), sr: rng.range(0.55, 0.95), ph: rng.range(0, TAU), spur: spur * rng.range(0.8, 1.3), seed: rng.int(1, 900) });
    }
    list.sort((a, b) => a.hgt - b.hgt); // (the near, low ones first: what's behind them is never painted)
    for (const p of list) {
      const y0 = h - p.hgt;
      for (let d = -Math.ceil(p.hgt / p.sl) - 6; d <= Math.ceil(p.hgt / p.sr) + 6; d++) {
        const xx = (((p.x + d) % TILE) + TILE) % TILE;
        const far = Math.min(1, Math.abs(d) / 12);
        const edge = y0 + Math.abs(d) * (d < 0 ? p.sl : p.sr) + (noise2(d * 0.13, 0, p.seed) - 0.5) * 11 * far + (noise2(d * 0.45, 3, p.seed) - 0.5) * 3 * far;
        const ys = Math.round(edge);
        for (let y = Math.max(0, ys); y < h; y++) {
          if (buf.get(xx, y)) continue;
          const v = y - y0;
          const side = d - Math.min(1, v / 12) * (4 * Math.sin(v * 0.12 + p.ph) + 3 * Math.sin(v * 0.043 + p.ph * 2)); // (the ridge winds)
          const lit = side > 0;
          // the spurs: long facets running down off the ridge, bigger the further down
          const q = (lit ? side : -side) - v * 0.6 + (noise2(v * 0.11, lit ? 1 : 2, p.seed) - 0.5) * 9;
          const fr = (((q / p.spur) % 1) + 1) % 1, cut = clamp((v - 7) / 24, 0, 1) * (0.55 + 0.9 * noise2(q * 0.045, v * 0.02, p.seed + 3));
          let k = lit ? 4 : 2;
          if (lit && fr < 0.42 * cut) k = fr < 0.3 * cut ? 2 : 3;
          else if (!lit && fr > 1 - 0.34 * cut) k = 3;
          // bare rock, in streaks down the steepest of it
          const steep = noise2(q * 0.3, v * 0.07, p.seed + 7);
          if (v > 5 && k <= 3 && steep > 1 - rock * 1.6 && bayer(xx, y) < (steep - 1 + rock * 1.6) * 7) k = lit ? 1 : 0;
          if (y - ys < 2 && (lit || y === ys)) k = lit ? 5 : 3; // the skyline catches the light
          // ...and its foot lost in blown snow
          const t = clamp((y - h * clear) / (h * (1 - clear)), 0, 1) * 5;
          buf.set(xx, y, fade[Math.min(5, Math.floor(t) + (t % 1 > bayer(xx, y) ? 1 : 0))][k]);
        }
      }
    }
    return buf.toCanvas();
  }

  /**
   * A TILE-wide run of glacier: walls of blue ice broken into columns, each with a deep cap of snow hanging over its
   * edge, snow caught on the ledges, and drifts heaped up their feet.
   */
  function glacier({ top, bottom, seed, haze = 0 }) {
    const h = bottom - top;
    const buf = new PixelBuffer(TILE, h);
    const rng = new Utils.Random(seed);
    const ice = hazy(ICE, haze), snow = hazy(SNOW, haze * 0.6);
    let x = rng.int(0, 40);
    while (x < TILE - 60) {
      const w = Math.min(TILE - x - 4, rng.int(90, 250)), hgt = rng.range(0.5, 0.92) * h;
      // the columns it's broken into
      for (let cx = 0; cx < w; ) {
        const cw = Math.min(w - cx, rng.int(9, 24));
        const mid = (cx + cw / 2) / w, worn = Math.round(Math.pow(Math.abs(mid * 2 - 1), 3) * hgt * 0.45); // (the ends worn down)
        const yTop = Math.round(h - hgt + worn + rng.int(0, 5)), cap = rng.int(5, 9), ledge = yTop + cap + rng.int(8, 22), shade = rng.range(-0.08, 0.1);
        for (let k = 0; k < cw; k++) {
          const xx = x + cx + k, t = k / Math.max(1, cw - 1);
          const dome = Math.round(Math.pow(Math.abs(t * 2 - 1), 2) * 2.4); // (the snow on it's rounded)
          const lip = cap + Math.round(1.6 * Math.sin(k * 0.9 + cx) + 1.2 * Math.sin(k * 0.37));
          for (let y = Math.max(0, yTop + dome); y < h; y++) {
            const d = y - yTop;
            let c;
            if (d < lip) c = d - dome < 1 ? snow[5] : d > lip - 2 ? snow[2] : t > 0.5 ? snow[5] : snow[4];
            else if (y >= ledge && y < ledge + 3 + (k % 5 === 0 ? 1 : 0) && t > 0.12 && t < 0.92) c = y === ledge ? snow[5] : snow[4]; // snow caught on a ledge
            else {
              let L = 0.5 + shade + t * 0.26 - (d / hgt) * 0.22;
              if (k === 0) L = 0.06; // the crack between one and the next
              else if (k === cw - 1) L += 0.18;
              if (noise2(xx * 0.5, y * 0.12, seed) > 0.76) L += 0.2;
              c = shadeAt(ice, L, xx, y);
            }
            buf.set(xx, y, c);
          }
          if (k % 5 === 2 && rng.chance(0.5)) buf.vline(xx, yTop + lip, yTop + lip + rng.int(2, 5), ice[5]);
        }
        cx += cw;
      }
      x += w + rng.int(30, 150);
    }
    // snow heaped against the foot of it all
    for (let xx = 0; xx < TILE; xx++) {
      const hh = Math.round(13 + 5 * Math.sin((TAU * 5 * xx) / TILE + seed) + 4 * Math.sin((TAU * 13 * xx) / TILE) + 2 * Math.sin((TAU * 29 * xx) / TILE + 1));
      for (let y = h - hh; y < h; y++) buf.set(xx, y, y === h - hh ? snow[5] : shadeAt(snow, 0.86 - (y - (h - hh)) * 0.014, xx, y));
    }
    return buf.toCanvas();
  }

  /** A TILE-wide band of fir trees, far off: white spires, the dark of the needles only showing under each tier. */
  function forest({ top, bottom, seed, haze = 0.3, gap = [6, 22], hmin = 18, hmax = 40 }) {
    const h = bottom - top;
    const buf = new PixelBuffer(TILE, h);
    const rng = new Utils.Random(seed);
    const pine = hazy(PINE, haze), snow = hazy(SNOW, haze * 0.5);
    let x = rng.int(0, 10);
    while (x < TILE) {
      const th = rng.int(hmin, hmax), tw = Math.round(th * rng.range(0.4, 0.54));
      const base = h - rng.int(0, 5);
      const tiers = Math.max(3, Math.round(th / 8));
      for (let y = base - th; y < base; y++) {
        const t = (y - (base - th)) / th; // 0 at the tip
        const tier = (t * tiers) % 1; // each tier widens, then steps in again
        const half = Math.max(0, Math.round((tw / 2) * (0.25 + 0.75 * t) * (0.5 + 0.5 * tier)));
        for (let k = -half; k <= half; k++) {
          const xx = (((x + k) % TILE) + TILE) % TILE;
          const lie = 0.66 + 0.16 * Math.sin(k * 1.7 + Math.floor(t * tiers) * 2 + x); // (the snow hangs off it in lumps)
          let c;
          if (tier < lie || t < 0.08) c = k > half * 0.1 ? snow[5] : k > -half * 0.5 ? snow[4] : snow[3];
          else c = k > 0 ? pine[2] : pine[1];
          if (tier >= lie - 0.14 && tier < lie && k < half * 0.5) c = snow[2]; // (its underside, in shade)
          buf.set(xx, y, c);
        }
      }
      x += rng.int(gap[0], gap[1]);
    }
    // snow drifted in among the trunks
    for (let xx = 0; xx < TILE; xx++) {
      const hh = Math.round(5 + 3 * Math.sin((TAU * 7 * xx) / TILE + seed) + 2 * Math.sin((TAU * 19 * xx) / TILE));
      for (let y = h - hh; y < h; y++) buf.set(xx, y, y === h - hh ? snow[5] : shadeAt(snow, 0.8, xx, y));
    }
    return buf.toCanvas();
  }

  /** A TILE-wide run of snowdrifts: soft waves, lit white on their right-hand faces, blue in the hollows. */
  function drifts({ top, bottom, base, waves, seed, tone = 1 }) {
    const h = bottom - top;
    const buf = new PixelBuffer(TILE, h);
    const rng = new Utils.Random(seed);
    const phases = waves.map(() => rng.range(0, TAU));
    const snow = hazy(SNOW, 1 - tone);
    const height = (x) => base - top - waves.reduce((s, [k, a], i) => s + a * Math.sin((TAU * k * x) / TILE + phases[i]), 0);
    for (let x = 0; x < TILE; x++) {
      const y0 = Math.round(height(x));
      const slope = height(x + 2) - height(x - 2);
      for (let y = Math.max(0, y0); y < h; y++) {
        const d = y - y0;
        let L = 0.62 + clamp(slope * 0.2, -0.4, 0.3) * Math.max(0, 1 - d / 12);
        L -= Math.min(0.22, d / 90);
        if (d === 0) L += 0.3;
        // wind-carved ridges (sastrugi) on the faces turned away
        if (slope < -0.2 && d > 2 && d < 10 && (x * 3 + d * 7) % 19 === 0) L -= 0.2;
        buf.set(x, y, shadeAt(snow, L, x, y));
      }
    }
    return buf.toCanvas();
  }

  const VEIL_SLOPE = 0.14; // (how far it comes down for each px it goes along)
  /**
   * A sheet of driving snow, TILE wide and h high (it wraps both ways): hundreds of long thin streaks of it coming down on a slant from the
   * right, bunched up in gusts (thick: how much of it there is). A blizzard is these going past.
   */
  function veil(seed, h, thick) {
    const buf = new PixelBuffer(TILE, h);
    const rng = new Utils.Random(seed);
    const full = new Float32Array(TILE * h);
    // the gusts it comes in (where the streaks bunch up)
    const gusts = [];
    for (let i = 0; i < 9; i++) gusts.push({ x: rng.range(0, TILE), y: rng.range(0, h) });
    for (let i = 0; i < Math.round(520 * thick); i++) {
      const g = rng.pick(gusts), loose = rng.chance(0.35);
      const x0 = loose ? rng.range(0, TILE) : g.x + rng.range(-150, 150) + rng.range(-120, 120), y0 = loose ? rng.range(0, h) : g.y + rng.range(-34, 34) + rng.range(-34, 34);
      const len = rng.int(40, 210), th = rng.range(0.8, 4.2), a = rng.range(0.12, 0.5), slope = VEIL_SLOPE + rng.range(-0.03, 0.03), ph = rng.range(0, TAU);
      for (let k = 0; k < len; k++) {
        const x = (((Math.round(x0) + k) % TILE) + TILE) % TILE, cy = y0 - k * slope + Math.sin(k * 0.03 + ph) * 2, w = a * Math.sin((k / len) * Math.PI);
        for (let y = Math.ceil(cy - th); y <= cy + th; y++) full[(((y % h) + h) % h) * TILE + x] += w * (1 - Math.abs(y - cy) / (th + 0.5));
      }
    }
    const white = C('#ffffff'), pale = C('#e6edf7');
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < TILE; x++) {
        const t = Math.min(0.9, full[y * TILE + x]), b = bayer(x, y);
        if (b < t * 0.85) buf.set(x, y, b < t * 0.5 ? white : pale);
      }
    }
    return buf.toCanvas();
  }

  // --- trees ------------------------------------------------------------------------------------

  /**
   * Snow heaped along the foot of something, from x0 to x1 (h: how high in the middle): the ground's own snow, so it
   * never gets an outline.
   */
  function heap(buf, x0, x1, y, h) {
    const snow = SNOW.map(C);
    for (let x = x0; x <= x1; x++) {
      const t = (x - x0) / Math.max(1, x1 - x0);
      const n = Math.max(1, Math.round(h * Math.pow(Math.sin(t * Math.PI), 0.8) + 0.5 * Math.sin(x * 1.3)));
      for (let k = 0; k < n; k++) buf.set(x, y - k, k === n - 1 ? snow[5] : snow[t < 0.25 ? 3 : 4]);
    }
  }

  /** A fir tree buried in snow: tiers of dark needles, each under a thick load of it hanging off in lumps. */
  function firTree(seed, H, W) {
    const rng = new Utils.Random(seed);
    const buf = new PixelBuffer(W, H + 1);
    const cx = Math.floor(W / 2);
    const trunkH = Math.max(3, Math.round(H * 0.11));
    buf.rect(cx - 1, H - trunkH - 3, 3, trunkH + 3, C(WOOD[1]));
    buf.vline(cx + 1, H - trunkH - 3, H - 1, C(WOOD[2]));
    const pine = PINE.map(C), snow = SNOW.map(C);
    const tiers = Math.max(3, Math.round(H / rng.range(9.5, 12))), crown = H - trunkH;
    for (let i = tiers - 1; i >= 0; i--) { // (from the bottom up: each lies over the one under it)
      const yTip = Math.max(1, Math.round((crown * i * 0.94) / tiers) - 2), yBot = Math.round((crown * (i + 1)) / tiers);
      const wide = (W / 2 - 2) * (0.3 + (0.7 * (i + 1)) / tiers);
      const ph = rng.range(0, TAU), lumps = rng.range(0.6, 0.85), tip = rng.range(-1, 1);
      for (let y = yTip; y <= yBot; y++) {
        const k = (y - yTip) / Math.max(1, yBot - yTip);
        const half = Math.max(0, Math.round(wide * (0.14 + 0.86 * Math.pow(k, 0.8))));
        for (let x = -half; x <= half; x++) {
          const side = x / Math.max(1, half);
          const lie = 0.78 + 0.11 * Math.sin(x * lumps + ph) + 0.06 * Math.sin(x * 1.9 + ph * 2) - Math.abs(side) * 0.04;
          let c;
          if (k < lie) {
            // the snow: rounded, white where the light is, blue down the other side and along its underside
            c = side > 0.1 ? snow[5] : side > -0.5 ? snow[4] : snow[3];
            if (k > lie - 0.15) c = side > 0.35 ? snow[3] : snow[2];
          } else {
            c = k > 0.94 ? pine[0] : side > 0.35 ? pine[3] : side > -0.3 ? pine[2] : pine[1];
            if ((x + i) % 3 === 0 && k > 0.86) continue; // (a ragged fringe of needles)
          }
          buf.set(cx + x + (k < 0.2 ? Math.round(tip) : 0), y, c);
        }
      }
    }
    buf.outline((n) => Color.darkenInt(n, 0.36));
    heap(buf, cx - Math.round(W * 0.3), cx + Math.round(W * 0.32), H, Math.max(2, Math.round(H * 0.07)));
    return buf.toCanvas();
  }

  function pine(seed) {
    const rng = new Utils.Random(1100 + seed);
    const H = rng.int(46, 70);
    return firTree(1100 + seed, H, Math.round(H * rng.range(0.48, 0.58)) | 1);
  }

  function smallPine(seed) {
    const rng = new Utils.Random(1200 + seed);
    const H = rng.int(18, 30);
    return firTree(1200 + seed, H, Math.round(H * 0.62) | 1);
  }

  /** The top of a fir sticking out of a drift that's buried the rest of it. */
  function buried(seed) {
    const rng = new Utils.Random(1250 + seed);
    const H = rng.int(26, 42), tree = firTree(1250 + seed, H, Math.round(H * 0.6) | 1), up = Math.round(H * rng.range(0.5, 0.68));
    const drift = mound(20 + seed, tree.width + rng.int(10, 22), rng.int(6, 9));
    const c = NT.Sprite.canvas(drift.width, up + 4), x = c.getContext('2d');
    x.drawImage(tree, 0, 0, tree.width, up, Math.round((c.width - tree.width) / 2), 0, tree.width, up);
    x.drawImage(drift, 0, c.height - drift.height);
    return c;
  }

  /** A dead tree, frozen solid: bare grey branches with snow along them, icicles hanging off. */
  function deadTree(seed) {
    const rng = new Utils.Random(1300 + seed);
    const W = 42, H = rng.int(36, 52);
    const buf = new PixelBuffer(W, H);
    const wood = ['#3c3640', '#5a5462', '#7c7686', '#a29cac'].map(C), snow = SNOW.map(C), ice = ICE.map(C);
    const lean = rng.pick([-1, 1]) * rng.range(0.08, 0.22);
    const top = rng.int(6, 12);
    const tx = (y) => 20 + (H - 1 - y) * lean + Math.sin(y * 0.25 + seed) * 1.2;
    for (let y = H - 1; y >= top; y--) {
      const t = (H - 1 - y) / (H - 1 - top);
      const w = Math.max(2, Math.round(5 - t * 3));
      const x = Math.round(tx(y) - w / 2);
      for (let k = 0; k < w; k++) buf.set(x + k, y, k === 0 ? wood[0] : k === w - 1 ? wood[3] : wood[2]);
    }
    const n = rng.int(3, 5);
    for (let i = 0; i < n; i++) {
      const y0 = Math.round(top + 2 + ((H - top - 12) * i) / n + rng.int(0, 3));
      const dir = i % 2 ? 1 : -1;
      const len = rng.int(7, 14), rise = rng.int(4, 10);
      const x0 = Math.round(tx(y0)), x1 = x0 + dir * len, y1 = y0 - rise;
      const mx = x0 + dir * Math.round(len * 0.55), my = y0 - Math.round(rise * 0.3);
      buf.line(x0, y0, mx, my, wood[1]);
      buf.line(mx, my, x1, y1, wood[2]);
      // snow along the top of the branch, and an icicle or two under it
      for (const up of [1, 2]) {
        buf.line(x0, y0 - up, mx, my - up, snow[up + 3]);
        buf.line(mx, my - up, x1, y1 - up, snow[up + 3]);
      }
      if (rng.chance(0.7)) buf.vline(mx, my + 1, my + rng.int(2, 4), ice[4]);
      if (rng.chance(0.5)) buf.vline(x0 + dir * 2, y0 + 1, y0 + rng.int(1, 3), ice[3]);
    }
    buf.line(Math.round(tx(top)), top, Math.round(tx(top)) + (lean > 0 ? 2 : -2), top - rng.int(3, 5), wood[2]);
    buf.outline((c) => Color.darkenInt(c, 0.45));
    heap(buf, Math.round(tx(H - 1)) - 9, Math.round(tx(H - 1)) + 10, H - 1, 5); // (drifted up round its foot)
    return buf.toCanvas();
  }

  /** A low bush buried in snow, its twigs poking out frosted. */
  function bush(seed) {
    const rng = new Utils.Random(1400 + seed);
    const W = 26, H = 17;
    const buf = new PixelBuffer(W, H);
    const snow = SNOW.map(C), twigs = ['#4e3f48', '#6b5660', '#857078'].map(C), red = C('#c8423c'), lit = C('#ff8a78');
    const tips = [], n = rng.int(7, 9);
    for (let i = 0; i < n; i++) {
      const a = -1.15 + (2.3 * (i + 0.5)) / n + rng.range(-0.1, 0.1), len = rng.range(8, 14);
      const x0 = 13 + Math.sin(a) * 2, x1 = Math.round(x0 + Math.sin(a) * len), y1 = Math.max(1, Math.round(H - 2 - Math.cos(a) * len));
      buf.line(Math.round(x0), H - 2, x1, y1, twigs[i % 3]);
      // a side twig off it
      const mx = Math.round((x0 + x1) / 2), my = Math.round((H - 2 + y1) / 2), side = rng.pick([-1, 1]);
      buf.line(mx, my, mx + side * 2, my - 2, twigs[(i + 1) % 3]);
      tips.push([x1, y1], [mx + side * 2, my - 2]);
    }
    // winter berries on some, snow caught on others
    for (const [x, y] of tips) {
      const r = rng.next();
      if (r < 0.34) {
        buf.rect(x, y, 2, 2, red);
        buf.set(x, y, lit);
      } else if (r < 0.75) {
        buf.hline(x - 1, x + 1, y, snow[5]);
        buf.set(x, y + 1, snow[3]);
      }
    }
    for (let x = 4; x < W - 4; x++) {
      const h = Math.round(1 + 3 * Math.sin(((x - 4) / (W - 8)) * Math.PI));
      for (let k = 0; k < h; k++) buf.set(x, H - 1 - k, snow[k === h - 1 ? 5 : 4]);
    }
    return buf.toCanvas();
  }

  // --- rock and ice -----------------------------------------------------------------------------

  /** A broken chunk of blue ice: flat faces, a bright edge, the light coming through. */
  function iceRock(seed) {
    const rng = new Utils.Random(1500 + seed);
    const w = rng.int(12, 24), h = rng.int(9, 16);
    const buf = new PixelBuffer(w + 2, h + 2);
    const ice = ICE.map(C);
    const pts = [[1, h + 1], [rng.int(1, 4), rng.int(3, h / 2)], [rng.int(w / 3, w / 2), 1], [w - rng.int(0, 3), rng.int(2, h / 2)], [w + 1, h + 1]];
    buf.poly(pts, ice[2]);
    const apex = pts[2];
    for (let y = 0; y < h + 2; y++) {
      for (let x = 0; x < w + 2; x++) {
        if (!buf.get(x, y)) continue;
        const right = x > apex[0] + (y - apex[1]) * 0.15;
        buf.set(x, y, right ? (y < h * 0.6 ? ice[4] : ice[3]) : y > h * 0.7 ? ice[1] : ice[2]);
      }
    }
    buf.line(apex[0], apex[1], apex[0] + Math.round(h * 0.15), h + 1, ice[5]); // the edge between the faces
    for (let i = 0; i < 3; i++) buf.set(rng.int(2, w - 1), rng.int(h / 2, h), ice[5]); // the light caught inside
    // snow lying along the top of it
    const snow = SNOW.map(C);
    for (let x = 1; x < w + 1; x++) {
      let top = 0;
      while (top < h + 2 && !buf.get(x, top)) top++;
      const n = 2 + (Utils.hash2(x, seed) < 0.45 ? 1 : 0);
      for (let k = 0; k < n && top + k < h; k++) buf.set(x, top + k, k === n - 1 ? snow[3] : snow[5]);
    }
    buf.outline((n) => Color.darkenInt(n, 0.4));
    heap(buf, 0, w + 1, h + 1, 3); // (and drifted against it)
    return buf.toCanvas();
  }

  /** A grey boulder under a great cap of snow, only its sides showing. */
  function boulder(seed) {
    const rng = new Utils.Random(1600 + seed);
    const w = rng.int(24, 46), h = rng.int(15, 27);
    const buf = new PixelBuffer(w + 2, h + 2);
    const r = ROCK.map(C), snow = SNOW.map(C);
    buf.ellipse(w / 2 + 1, h * 0.62 + 1, w / 2, h * 0.62, r[2]);
    for (let y = 0; y < h + 2; y++) {
      for (let x = 0; x < w + 2; x++) {
        if (!buf.get(x, y)) continue;
        const lx = x / (w + 2), ly = y / (h + 2);
        let c = lx > 0.55 ? r[3] : lx < 0.22 ? r[1] : r[2];
        if (ly > 0.82) c = lx > 0.6 ? r[1] : r[0];
        // the snow piled on it, hanging down over its sides in lumps
        const lie = 0.56 + 0.06 * Math.sin(x * 0.55 + seed) + 0.04 * Math.sin(x * 1.4) - Math.abs(lx - 0.5) * 0.22;
        if (ly < lie) {
          c = shadeAt(snow, 0.62 + (lx - ly * 0.3) * 0.7, x, y);
          if (ly > lie - 0.09) c = lx > 0.6 ? snow[3] : snow[2];
        }
        buf.set(x, y, c);
      }
    }
    buf.line(Math.round(w * 0.6), Math.round(h * 0.66), Math.round(w * 0.66), Math.round(h * 0.86), r[0]); // a crack
    buf.outline((n) => Color.darkenInt(n, 0.4));
    heap(buf, 0, w + 1, h + 1, 4);
    return buf.toCanvas();
  }

  /** A cluster of ice crystals growing out of the snow: long six-sided spikes, the light running down them. */
  function crystals(seed) {
    const rng = new Utils.Random(1700 + seed);
    const W = 32, H = rng.int(20, 30);
    const buf = new PixelBuffer(W, H + 1);
    const ice = ICE.map(C), snow = SNOW.map(C);
    // one shard: a prism leaning over, its left face in shade and its right face lit, a bright ridge between them
    const shard = (bx, len, w, lean) => {
      for (let k = 0; k < len; k++) {
        const t = k / len, y = H - k, cx = bx + lean * k;
        const hw = (w / 2) * (t < 0.7 ? 1 - t * 0.12 : (1 - t) / 0.3 * 0.92);
        const x0 = Math.round(cx - hw), x1 = Math.max(x0, Math.round(cx + hw) - 1), ridge = Math.round(cx - hw * 0.25);
        buf.set(x0 - 1, y, ice[0]); // (an edge of its own: they overlap)
        buf.set(x1 + 1, y, ice[0]);
        for (let x = x0; x <= x1; x++) buf.set(x, y, shadeAt(ice, (x < ridge ? 0.36 : 0.7) + t * 0.16, x, y));
        if (x1 - x0 > 1 && t < 0.9) buf.set(ridge, y, ice[t > 0.35 ? 5 : 4]);
      }
      const tip = Math.round(bx + lean * len);
      buf.set(tip, H - len, ice[5]);
    };
    const mid = W / 2;
    shard(mid - 5 - rng.int(0, 2), Math.round(H * rng.range(0.5, 0.72)), rng.int(5, 6), -rng.range(0.2, 0.38));
    shard(mid + 5 + rng.int(0, 2), Math.round(H * rng.range(0.42, 0.66)), rng.int(5, 6), rng.range(0.2, 0.38));
    shard(mid + rng.int(-1, 1), H - 1, rng.int(6, 8), rng.range(-0.07, 0.07));
    if (rng.chance(0.7)) shard(mid + rng.pick([-5, 5]), Math.round(H * 0.3), 4, rng.range(-0.1, 0.1));
    // drifted in at the foot (no outline: it's the same snow as the ground's)
    for (let x = 3; x < W - 3; x++) {
      const h = Math.round(1 + 2.4 * Math.sin(((x - 3) / (W - 6)) * Math.PI) + (x % 5 === 0 ? 1 : 0));
      for (let k = 0; k < h; k++) buf.set(x, H - k, snow[k === h - 1 ? 5 : 4]);
    }
    return buf.toCanvas();
  }

  /**
   * A soft mound of snow (any size asked for): no outline, only light and blue shade - it's the ground's own snow. The
   * wind's shaped it: a long slope up from the right, dropping off on the left.
   */
  function mound(seed, width, height) {
    const rng = new Utils.Random(1800 + seed);
    const w = width || rng.int(24, 48), h = height || rng.int(5, 9), at = rng.range(0.28, 0.44);
    const buf = new PixelBuffer(w, h + 1);
    const snow = SNOW.map(C), wob = rng.range(0, TAU);
    const rise = (t) => Math.pow(Math.sin(((t < at ? t / at : (1 - t) / (1 - at)) * Math.PI) / 2), t < at ? 1.1 : 1.5);
    for (let x = 0; x < w; x++) {
      const t = x / (w - 1), n = Math.round(h * rise(t) + 0.5 * Math.sin(x * 0.5 + wob) * rise(t));
      for (let k = 0; k <= n; k++) {
        const y = h - n + k;
        const up = 1 - k / Math.max(1, h); // (how near its top)
        const round = clamp((t - at - (1 - up) * 0.1) / 0.16 + 0.5, 0, 1); // (the light goes round it, a bit further along lower down)
        let L = 0.56 + 0.4 * round * round * (3 - 2 * round) - (1 - up) * 0.06;
        if (k === 0 && n > 0) L = t < at * 0.6 ? 0.8 : 1; // the edge catches the light
        if (k === n && bayer(x, y) < 0.5) continue; // (its foot goes into the ground's)
        buf.set(x, y, shadeAt(snow, L, x, y));
      }
    }
    return buf.toCanvas();
  }

  /** Deep snow: what comes up over the feet of something w px wide standing in it (the bottom two rows are the ground's). */
  function footSnow(w) {
    const buf = new PixelBuffer(w + 10, 5);
    const snow = SNOW.map(C);
    for (let x = 0; x < w + 10; x++) {
      const t = Math.abs(x - (w + 9) / 2) / ((w + 9) / 2); // 0 in the middle, 1 at the ends
      const n = t > 0.86 ? 1 : t > 0.6 ? 4 : Utils.hash2(x, w) < 0.4 ? 3 : 2; // (pushed up either side of it)
      for (let k = 0; k < n; k++) buf.set(x, 4 - k, k === n - 1 ? snow[5] : snow[4]);
    }
    return buf.toCanvas();
  }

  /** A great drift of snow, long and low, with the wind's ridges running along it. */
  function bank(seed) {
    const rng = new Utils.Random(1850 + seed);
    const w = rng.int(84, 150), h = rng.int(10, 15);
    const c = mound(40 + seed, w, h), x = c.getContext('2d');
    for (let i = 0; i < 4; i++) {
      const at = Math.round(w * rng.range(0.42, 0.66)), y = h - Math.round(h * rng.range(0.15, 0.6)), len = Math.round(w * rng.range(0.12, 0.2));
      x.fillStyle = SNOW[3];
      x.fillRect(at, y, len, 1);
      x.fillStyle = SNOW[5];
      x.fillRect(at + 2, y - 1, len - 5, 1);
    }
    return c;
  }

  /** A tree stump, sawn off flat, a cushion of snow on it and more round its foot. */
  function stump() {
    const buf = new PixelBuffer(20, 18);
    const wood = WOOD.map(C), snow = SNOW.map(C);
    buf.rect(5, 6, 10, 11, wood[1]);
    buf.vline(5, 6, 16, wood[0]);
    buf.vline(12, 7, 16, wood[2]);
    buf.vline(13, 7, 16, wood[3]);
    buf.vline(8, 9, 14, wood[0]);
    buf.ellipse(9.5, 4.6, 5.6, 3, snow[5]);
    buf.hline(5, 9, 6, snow[3]);
    buf.hline(10, 14, 7, snow[4]);
    buf.set(6, 7, snow[3]);
    buf.outline((c) => Color.darkenInt(c, 0.4));
    heap(buf, 0, 19, 17, 4);
    return buf.toCanvas();
  }

  // --- remains --------------------------------------------------------------------------------

  /** A wooden sled, half buried, one runner sticking up out of the snow. */
  function sled() {
    const buf = new PixelBuffer(34, 14);
    const wood = WOOD.map(C), snow = SNOW.map(C), iron = C('#6a6e80');
    buf.line(2, 11, 26, 6, wood[2]);
    buf.line(2, 12, 26, 7, wood[1]);
    for (const x of [7, 13, 19]) buf.line(x, 11 - Math.round((x - 2) * 0.2), x + 1, 6 - Math.round((x - 2) * 0.2), wood[3]);
    // the runner, curling up at the front
    buf.line(4, 13, 28, 8, iron);
    buf.line(28, 8, 31, 4, iron);
    buf.set(30, 3, iron);
    for (const x of [9, 15, 21]) buf.hline(x - 2, x + 2, 9 - Math.round((x - 2) * 0.2), snow[5]); // snow on its slats
    buf.outline((c) => Color.darkenInt(c, 0.45));
    heap(buf, 0, 24, 13, 6);
    return buf.toCanvas();
  }

  /** A signpost, leaning, its board blank with frost; snow on top of it. */
  function sign() {
    const buf = new PixelBuffer(24, 30);
    const wood = WOOD.map(C), snow = SNOW.map(C), frost = C('#c8d6ea');
    buf.line(11, 29, 12, 8, wood[1]);
    buf.line(12, 29, 13, 8, wood[2]);
    // the board, an arrow pointing on
    buf.poly([[4, 8], [18, 7], [22, 11], [18, 15], [4, 15]], wood[2]);
    buf.hline(5, 18, 8, wood[3]);
    buf.hline(5, 18, 14, wood[1]);
    for (const [x, y] of [[7, 10], [10, 12], [14, 10], [16, 12], [8, 13]]) buf.set(x, y, frost);
    buf.hline(6, 16, 4, snow[5]);
    buf.hline(4, 18, 5, snow[5]);
    buf.hline(3, 19, 6, snow[4]);
    buf.hline(4, 18, 7, snow[3]);
    for (const x of [6, 11, 17]) buf.set(x, 8, snow[3]);
    buf.outline((c) => Color.darkenInt(c, 0.45));
    heap(buf, 3, 21, 29, 4);
    return buf.toCanvas();
  }

  /** Two enormous curved tusks, frozen into the snow: something very big lies under here. */
  function tusks() {
    const buf = new PixelBuffer(46, 34);
    const bone = ['#9a8e78', '#c4b89c', '#e6dcc4', '#fbf4e2'].map(C), snow = SNOW.map(C);
    const tusk = (x0, dir, len, rise) => {
      for (let i = 0; i <= len; i++) {
        const t = i / len;
        const x = Math.round(x0 + dir * i), y = Math.round(31 - Math.sin(t * Math.PI * 0.75) * rise - t * 6);
        const w = Math.max(1, Math.round(4 * (1 - t) + 1));
        for (let k = 0; k < w; k++) buf.set(x, y + k, k === 0 ? bone[3] : k === w - 1 ? bone[0] : bone[2]);
      }
    };
    tusk(10, 1, 26, 22);
    tusk(18, 1, 22, 16);
    buf.outline((c) => Color.darkenInt(c, 0.45));
    heap(buf, 0, 34, 33, 6);
    return buf.toCanvas();
  }

  // --- moving things ----------------------------------------------------------------------------

  /** A big snowball rolling along (r: its radius; frame: how far round it's turned, of 8). */
  function snowball(r, frame) {
    const s = r * 2 + 3;
    const buf = new PixelBuffer(s, s);
    const snow = SNOW.map(C);
    const c = r + 1;
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        const dx = x + 0.5 - c, dy = y + 0.5 - c;
        const d = Math.hypot(dx, dy) / r;
        if (d > 1) continue;
        // lit from the upper right, blue round the lower left
        const L = 0.78 + (dx - dy) / r * 0.22 - d * d * 0.28;
        buf.set(x, y, shadeAt(snow, L, x, y));
      }
    }
    // clumps packed into it, turning as it rolls
    const rot = (frame / 8) * TAU;
    for (let i = 0; i < Math.round(r * 0.8); i++) {
      const a = (i * 2.4 + rot) % TAU, rr = r * (0.3 + ((i * 37) % 10) / 16);
      const x = Math.round(c + Math.cos(a) * rr), y = Math.round(c + Math.sin(a) * rr * 0.9);
      if (Math.hypot(x + 0.5 - c, y + 0.5 - c) > r - 1.5) continue;
      buf.set(x, y, snow[2]);
      buf.set(x + 1, y, snow[3]);
    }
    buf.outline((n) => Color.darkenInt(n, 0.35));
    return buf.toCanvas();
  }

  // --- marks ----------------------------------------------------------------------------------

  /**
   * Where the red blast set you down: the snow melted right back to the frozen dirt in the middle,
   * wet and dark; grey slush round it; a ring of snow thrown up round the edge.
   */
  function crater() {
    const w = 70, h = 14;
    const buf = new PixelBuffer(w, h);
    const dirt = ['#2c2426', '#3e3234', '#5a4a48'].map(C), slush = ['#6a7490', '#8a96b0', '#aab6cc'].map(C), snow = SNOW.map(C);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = (x + 0.5 - w / 2) / (w / 2), dy = (y + 0.5 - h / 2) / (h / 2);
        const d = Math.hypot(dx, dy) + (Utils.hash2(x, y) - 0.5) * 0.2;
        const b = bayer(x, y);
        if (d < 0.32) buf.set(x, y, dirt[b < 0.3 ? 0 : 1]);
        else if (d < 0.5) buf.set(x, y, b < (0.5 - d) / 0.18 ? dirt[2] : slush[0]);
        else if (d < 0.74) buf.set(x, y, b < (0.74 - d) / 0.24 ? slush[1] : slush[2]);
        else if (d < 0.92) buf.set(x, y, dy < 0 ? snow[5] : snow[4]); // the ring thrown up
        else if (d < 1 && b < (1 - d) / 0.08) buf.set(x, y, snow[3]);
      }
    }
    // puddles of melt in the middle, catching the sky
    for (const [x, y] of [[30, 6], [36, 7], [33, 8], [39, 6]]) buf.set(x, y, C('#8a9ab8'));
    return buf.toCanvas();
  }

  /**
   * The way back: a sheer wall of glacier ice, h tall - blue layers, cracks, a cornice of snow along the top
   * and icicles hanging off it, snow heaped at its foot. Its right-hand face is the edge you can't go past; it's
   * wide enough to fill the view behind you even standing right at it. (The last CLIFF_FOOT px of it are just the
   * snow heaped at its foot, tailing off.)
   */
  const CLIFF_FOOT = 44;
  function iceCliff(h) {
    const w = 384 + CLIFF_FOOT;
    const buf = new PixelBuffer(w, h);
    const rng = new Utils.Random(77);
    const ice = ICE.map(C), snow = SNOW.map(C);
    // the face juts out unevenly
    const face = (y) => w - CLIFF_FOOT - 6 - Math.round(4 + 3 * Math.sin(y * 0.07) + 2 * Math.sin(y * 0.19 + 1));
    for (let y = 0; y < h; y++) {
      const fx = face(y);
      for (let x = 0; x <= fx; x++) {
        const near = fx - x; // how far in from the face
        let L = 0.42 + (y / h) * -0.12 + (near < 4 ? 0.3 : near < 10 ? 0.12 : 0);
        L += 0.06 * Math.sin(x * 0.041 + Math.sin(y * 0.013) * 2) + 0.03 * Math.sin(x * 0.17 + y * 0.05); // (big facets: it isn't flat)
        L += clamp((noise2(x * 0.045 + y * 0.02, y * 0.03, 5) - 0.4 + (y / h) * 0.24) * 0.8, 0, 0.34); // (frost blown onto it, paler toward the bottom)
        if ((y + Math.round(x * 0.12)) % 13 === 0) L -= 0.16; // the layers
        buf.set(x, y, shadeAt(ice, L, x, y));
      }
      if (fx > 0) buf.set(fx, y, ice[5]);
    }
    // cracks running down it
    for (let i = 0; i < Math.round(w / 22); i++) {
      let x = rng.int(20, w - CLIFF_FOOT - 30), y = rng.int(10, h - 60);
      for (let k = 0; k < rng.int(20, 50); k++) {
        if (x < face(y)) buf.set(x, y, ice[0]);
        y++;
        x += rng.pick([-1, 0, 0, 1]);
      }
    }
    // snow lying thick along its ledges, hanging over the edge of them
    for (let row = 0; row < 8; row++) {
      for (let lx = rng.int(-40, 10); lx < w - CLIFF_FOOT; ) {
        const lw = rng.int(46, 150), ly = 34 + Math.round((h - 64) * (row / 8)) + rng.int(0, 16), deep = rng.range(3, 7);
        for (let x = Math.max(0, lx); x < lx + lw; x++) {
          const t = (x - lx) / lw, y0 = ly - Math.round(x * 0.07);
          if (x > face(y0) - 1) break;
          const n = Math.round(1 + deep * Math.pow(Math.sin(t * Math.PI), 0.7) + Math.sin(x * 0.31) * 0.8), lip = Math.round(1.2 + Math.sin(x * 0.45 + row) * 1.2);
          for (let k = -lip; k < n; k++) buf.set(x, y0 - k, k === n - 1 ? snow[5] : k < 1 - lip ? snow[2] : k < 1 ? snow[3] : snow[k > n * 0.5 ? 5 : 4]);
          if (x % 6 === 2 && rng.chance(0.55)) buf.vline(x, y0 + lip + 1, y0 + lip + rng.int(2, 7), ice[4]);
        }
        lx += lw + rng.int(16, 90);
      }
    }
    // the overhang of snow along the top, and icicles off it
    const end = face(8) + 9;
    for (let x = 0; x <= end; x++) {
      const round = Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, x - (end - 16)) / 16, 2))); // (it hangs out over the edge, and rounds off)
      const t = Math.round((15 + 5 * Math.sin(x * 0.07) + 3 * Math.sin(x * 0.23)) * round);
      for (let y = 0; y < t; y++) buf.set(x, y, y > t - 3 ? snow[2] : y > t - 6 ? snow[3] : shadeAt(snow, 0.94 - (y / t) * 0.1, x, y));
      if (x % 5 === 1 && t > 6) buf.vline(x, t, t + rng.int(2, 10), ice[4]);
    }
    // snow heaped against its foot
    for (let x = 0; x < w; x++) {
      const out = clamp((w - 1 - x) / (CLIFF_FOOT + 10), 0, 1); // (tailing off onto the flat)
      const t = Math.round((20 + 7 * Math.sin(x * 0.04) + 2 * Math.sin(x * 0.13)) * out * out * (3 - 2 * out));
      for (let y = h - t; y < h; y++) buf.set(x, y, y === h - t ? snow[5] : shadeAt(snow, 0.84 - (y - (h - t)) * 0.012, x, y));
    }
    return buf.toCanvas();
  }

  // --- the cave --------------------------------------------------------------------------------

  /**
   * The cave, a long way into the blizzard: a great heap of glacier ice standing back off the way, broken into columns
   * like the glacier's, under a deep cap of snow hanging over their edges, snow lying along its ledges and drifted up
   * round its foot - and at the foot of it a way in: an arch of clear blue ice with icicles hanging in it, going back
   * into the dark. CAVE: how big the picture is; mouth (x: the middle of it; w, h: the arch; its floor is the picture's
   * bottom row); glints (where the light catches, deep inside: [x, y, when]).
   */
  const CAVE = { w: 316, h: 152, mouth: { x: 150, w: 50, h: 62 }, glints: [[142, 125, 0], [159, 133, 2.2], [152, 114, 4.1]] };
  function cave() {
    const { w, h } = CAVE, M = CAVE.mouth;
    const buf = new PixelBuffer(w, h);
    const rng = new Utils.Random(905);
    const ice = ICE.map(C), snow = SNOW.map(C), isSnow = new Set(snow);
    const dark = ['#03060c', '#07101e', '#0d1a31', '#152846', '#1d375e'].map(C); // (deeper in: darker)
    const foot = h - 1;
    // the mouth: how far either side of its middle the arch reaches at y (-1: above it)
    const rx = M.w / 2, archTop = foot - M.h + 1, crown = rx * 0.95;
    const half = (y) => {
      const d = y - archTop;
      if (d < 0) return -1;
      if (d < crown) return rx * Math.sqrt(1 - Math.pow((crown - d) / crown, 2));
      return rx + (d - crown) * 0.06; // (opening out a little toward the floor)
    };
    const inMouth = (x, y) => Math.abs(x + 0.5 - M.x) <= half(y);
    /** The top of the way in, over column x (the first row of it that's inside). */
    const topAt = (x) => {
      let y = archTop;
      while (y < foot && !inMouth(x, y)) y++;
      return y;
    };
    // the heap: columns of ice, highest a little left of the middle, worn down to nothing at either end
    for (let x0 = 1; x0 < w - 1; ) {
      const cw = Math.min(w - 1 - x0, rng.int(8, 26));
      const t = (x0 + cw / 2 - 1) / (w - 2);
      const hump = Math.pow(Math.max(0, Math.sin(Math.pow(t, 0.92) * Math.PI)), 0.75);
      const hgt = Math.max(6, Math.round((h - 10) * hump * rng.range(0.9, 1)));
      const top = foot - hgt, cap = rng.int(6, 11), shade = rng.range(-0.07, 0.08), split = rng.chance(0.6);
      // (here and there a ledge, not quite level, with snow lying on it)
      const ledges = [];
      for (let ly = top + cap + rng.int(14, 40); ly < foot - 22; ly += rng.int(30, 60)) if (rng.chance(0.55)) ledges.push([ly, rng.range(-0.22, 0.22)]);
      for (let k = 0; k < cw; k++) {
        const x = x0 + k, u = k / Math.max(1, cw - 1);
        const dome = Math.round(Math.pow(Math.abs(u * 2 - 1), 2) * 2.4); // (the snow on it's rounded)
        const lip = cap + Math.round(1.6 * Math.sin(k * 0.9 + x0) + 1.2 * Math.sin(k * 0.37));
        const shelf = u > 0.08 && u < 0.94, on = ledges.map(([ly, slope]) => ly + Math.round((k - cw / 2) * slope));
        for (let y = Math.max(0, top + dome); y <= foot; y++) {
          const d = y - top;
          let c;
          if (d < lip) c = d - dome < 1 ? snow[5] : d > lip - 2 ? snow[2] : u > 0.5 ? snow[5] : snow[4];
          else if (shelf && on.some((ly) => y >= ly && y < ly + 3)) c = on.includes(y) ? snow[5] : snow[4]; // snow caught on a ledge
          else {
            let L = 0.5 + shade + u * 0.2 + (x / w - 0.5) * 0.12 - (d / hgt) * 0.2;
            if (k === 0) L = split ? 0.14 : L - 0.08; // (the crack between one column and the next, or just a seam)
            else if (k === cw - 1) L += 0.14;
            if (noise2(x * 0.5, y * 0.12, 9) > 0.76) L += 0.2;
            c = shadeAt(ice, L, x, y);
          }
          buf.set(x, y, c);
        }
        if (k % 5 === 2 && rng.chance(0.5)) buf.vline(x, top + lip, top + lip + rng.int(2, 5), ice[5]); // icicles off the cap...
        if (shelf && k % 6 === 3) for (const ly of on) if (rng.chance(0.45)) buf.vline(x, ly + 3, ly + 3 + rng.int(1, 4), ice[4]); // ...and the ledges
      }
      x0 += cw;
    }
    // ice crystals growing up out of the snow either side of the way in: long prisms, a shaded face and a lit one
    const prism = (bx, len, pw, lean) => {
      for (let k = 0; k < len; k++) {
        const t = k / len, y = foot - k, cx = bx + lean * k;
        const hw = (pw / 2) * (t < 0.7 ? 1 - t * 0.12 : ((1 - t) / 0.3) * 0.92);
        const x0 = Math.round(cx - hw), x1 = Math.max(x0, Math.round(cx + hw) - 1), ridge = Math.round(cx - hw * 0.25);
        buf.set(x0 - 1, y, ice[0]);
        buf.set(x1 + 1, y, ice[0]);
        for (let x = x0; x <= x1; x++) buf.set(x, y, shadeAt(ice, (x < ridge ? 0.42 : 0.76) + t * 0.14, x, y));
        if (x1 - x0 > 1 && t < 0.9) buf.set(ridge, y, ice[t > 0.35 ? 5 : 4]);
      }
      buf.set(Math.round(bx + lean * len), foot - len, ice[5]);
    };
    // cracks running down it
    for (let i = 0; i < 8; i++) {
      let x = rng.int(16, w - 16), y = rng.int(28, foot - 36);
      for (let k = rng.int(14, 34); k > 0; k--) {
        const c = buf.get(x, y);
        if (c && !isSnow.has(c) && !inMouth(x, y)) buf.set(x, y, ice[0]);
        y++;
        x += rng.pick([-1, 0, 0, 1]);
      }
    }
    for (const [bx, len, pw, lean] of [[M.x - rx - 15, 26, 7, -0.28], [M.x - rx - 7, 17, 6, -0.1], [M.x + rx + 9, 21, 6, 0.24], [M.x + rx + 17, 32, 8, 0.12], [M.x + rx + 25, 14, 5, 0.34]]) prism(bx, len, pw, lean);
    // the way in: the dark going back, lighter at the edge where the arch's own ice is; snow blown in over its floor
    const inside = [dark[0], dark[1], dark[2], dark[3], dark[4], ice[0], ice[1], ice[2], ice[3]];
    const floor = [dark[1], dark[3], ice[0], snow[0], snow[1], snow[2]];
    for (let y = archTop; y <= foot; y++) {
      for (let x = Math.floor(M.x - rx - 3); x <= Math.ceil(M.x + rx + 3); x++) {
        if (!inMouth(x, y)) continue;
        const e = Math.min(half(y) - Math.abs(x + 0.5 - M.x), y - topAt(x)); // (how far in from the arch's edge)
        const back = Math.hypot((x - (M.x + 4)) / 20, (y - (foot - 24)) / 22); // (the tunnel bends away, deepest just right of the middle)
        let L = clamp(1 - e / 12, 0, 1) * 0.92 - Math.max(0, 1 - back) * 0.12;
        const f = (y - (foot - 9)) / 9; // (the floor coming toward you)
        if (f > 0) L = Math.max(L, f * (0.95 - Math.abs(x + 0.5 - M.x) / half(y) * 0.25) * 0.98);
        buf.set(x, y, f > 0 && L > 0.3 ? shadeAt(floor, L, x, y) : shadeAt(inside, L, x, y));
      }
    }
    // icicles hanging in the arch (longest in the middle), and its rim catching the light
    for (let x = Math.round(M.x - rx + 5); x <= M.x + rx - 5; x += rng.int(3, 6)) {
      const top = topAt(x), mid = 1 - Math.abs(x - M.x) / rx;
      const len = Math.round(rng.int(3, 6) + mid * rng.int(2, 8));
      buf.vline(x, top, top + len - 1, ice[4]);
      buf.set(x, top, ice[5]);
      buf.set(x, top + len - 1, ice[3]);
      if (len > 6) buf.vline(x + 1, top, top + 1, ice[4]); // (thicker at the root)
    }
    for (let y = archTop - 1; y <= foot; y++) {
      const hw = Math.max(0, half(y));
      for (const s of [-1, 1]) {
        const x = Math.round(M.x - 0.5 + s * (hw + 1));
        if (!inMouth(x, y)) buf.set(x, y, y > foot - 8 ? ice[4] : ice[5]);
      }
    }
    for (let x = Math.round(M.x - rx); x <= M.x + rx; x++) {
      const top = topAt(x);
      if (top >= foot - 4) continue;
      buf.set(x, top - 1, ice[5]);
      // snow lying along the brow of it
      const n = 2 + (Utils.hash2(x, 905) < 0.4 ? 1 : 0);
      for (let k = 0; k < n; k++) buf.set(x, top - 3 - k, k === n - 1 ? snow[5] : snow[3]);
    }
    buf.outline((n) => Color.darkenInt(n, 0.4));
    // drifted up round its foot (the ground's own snow: no outline), either side of the way in
    heap(buf, 0, Math.round(M.x - rx - 4), foot, 12);
    heap(buf, Math.round(M.x + rx + 4), w - 1, foot, 15);
    return buf.toCanvas();
  }

  // --- cache -----------------------------------------------------------------------------------

  const cache = new Map();
  /** Wrap a painter so the same arguments give the same canvas back. */
  const kept = (name, make) => (...args) => {
    const key = name + '|' + args.join(',');
    let c = cache.get(key);
    if (!c) cache.set(key, (c = make(...args)));
    return c;
  };

  NT.FrostArt = {
    TILE, SNOW, ICE, PINE, HAZE, CLIFF_FOOT, VEIL_SLOPE, CAVE,
    sky: kept('sky', sky),
    clouds, peaks, glacier, forest, drifts, // (each caller keeps its own layers)
    veil: kept('veil', veil),
    pine: kept('pine', pine),
    smallPine: kept('smallPine', smallPine),
    buried: kept('buried', buried),
    deadTree: kept('deadTree', deadTree),
    bush: kept('bush', bush),
    iceRock: kept('iceRock', iceRock),
    boulder: kept('boulder', boulder),
    crystals: kept('crystals', crystals),
    mound: kept('mound', mound),
    bank: kept('bank', bank),
    footSnow: kept('footSnow', footSnow),
    stump: kept('stump', stump),
    sled: kept('sled', sled),
    sign: kept('sign', sign),
    tusks: kept('tusks', tusks),
    snowball: kept('snowball', snowball),
    crater: kept('crater', crater),
    iceCliff: kept('iceCliff', iceCliff),
    cave: kept('cave', cave),
  };
})(window.NT);
