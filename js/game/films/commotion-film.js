/*
 * What you hear in the woods round the back of the castle, and what it is: a cutscene (js/game/states/film-state.js),
 * between the run away from the back gate (js/game/states/backwoods-state.js) and the talking (js/game/play/ambush.js).
 * Nobody says a word in it.
 *
 *   1  you, running flat out at the camera, the trees going away behind you; a look back over your shoulder. Then there's
 *      a noise, somewhere up ahead - it makes you jump - and you skid to a stop. What was that? Over there
 *   2  behind the nearest big tree, quick, your back up against it. A breath. Past the edge of the trunk, a long way off
 *      in the sun: somebody. Round you lean, to see
 *   3  over your shoulder, round the tree: two men in black, their backs to you, closing in from either side - and between
 *      them an elf, her arm out in front of a little girl
 *   4  their faces, or what there is to see of them: a side of the screen each
 *   5  elysia: her teeth gritted, looking from one of them to the other and back, ellia behind her arm, holding on to it.
 *      Then closer: just her face
 *   6  you, behind your tree. Your brows come down. Black
 *
 * They're js/art/elves/princess-film.js's and js/art/spy-film.js's; you're js/art/hero-film.js's; the forest's painted here
 * out of js/art/forest-art.js's leaves and light. The ground you run over is worked out a row at a time, every frame, from
 * a patch of it seen from above (turf), and what you run past gets smaller as it goes. It's all painted while the screen's
 * black at the start.
 */
(function (NT) {
  'use strict';

  const { Ease, clamp, lerp, hash2 } = NT.Utils;
  const { Color, PixelBuffer } = NT;
  const bayer = PixelBuffer.bayer;
  const HF = NT.HeroFilm, PF = NT.PrincessFilm, SF = NT.SpyFilm;
  const { ints, q, noise2, shadeAt, tinted, Bits } = NT.FilmKit;
  const FA = () => NT.ForestArt;

  // painted once, kept till it's over
  const kept = new Map();
  function keep(key, make) {
    let v = kept.get(key);
    if (!v) kept.set(key, (v = make()));
    return v;
  }
  const { bloom, shaft, corners } = NT.FilmKit.daylight(keep);

  // --- the forest --------------------------------------------------------------------------------------------------------

  const GREEN = ints(['#16382f', '#1f5236', '#2f7039', '#48923d', '#6cb544', '#9bd554', '#d3f285']);
  const SHADY = ints(['#0c211f', '#143329', '#1e4a31', '#2f6638', '#4a8a40', '#74b04c', '#a9d468']);
  const HAZE = '#cfe9a4', SUNLIT = '#fff3dc';
  const canvas = (w, h) => {
    const c = NT.Sprite.canvas(w, h);
    c.g = c.getContext('2d');
    c.g.imageSmoothingEnabled = false;
    return c;
  };

  // the trees a way off with the light between them, furthest first: what to paint, how far across it goes. Their feet are about row 214
  const RANKS = [
    [(F) => F.light(900, 420), 0],
    [(F) => F.trunks({ h: 420, base: 209, seed: 41, w: [7, 13], gap: [26, 60], haze: 0.62, glare: 0.5, branches: 0.5, under: 9, fill: '#b8dc90' }), 0],
    [(F) => F.trunks({ h: 420, base: 218, seed: 17, w: [15, 27], gap: [84, 160], haze: 0.4, glare: 0.4, branches: 0.9, under: 13, fill: '#9ed076' }), -60],
    [(F) => F.canopy({ h: 120, seed: 31, haze: 0.42, holes: 0.34, size: 18, sky: 4 }), -200],
  ];
  const rank = (i) => keep('rank' + i, () => RANKS[i][0](FA()));
  const woods = () => keep('woods', () => {
    const c = canvas(900, 420);
    RANKS.forEach(([, x], i) => c.g.drawImage(rank(i), x, 0));
    return c;
  });

  const TOP = 40; // (its first row of it is this far down the canvas: the blades stand up over that)
  /**
   * Grass, running away from you, w x h: a haze of it a long way off, a blade at a time close to. cols: dark to light;
   * back, near: how long the blades are at the far edge of it, and how much longer at the near one; rough: how uneven the
   * ground is, along that far edge.
   */
  function grass(w, h, seed, cols, { back = 2.4, near = 12, thick = 1, rough = 2 } = {}) {
    return keep('grass' + [w, h, seed, back, near], () => {
      const b = new PixelBuffer(w, h + TOP), rng = new NT.Utils.Random(seed);
      const lit = (x, y) => 0.5 + (noise2(x * 0.011, y * 0.03, seed) - 0.5) * 0.7 + (noise2(x * 0.05, y * 0.13, seed + 3) - 0.5) * 0.3;
      const lie = (x) => (noise2(x * 0.018, 2, seed + 11) * 0.7 + noise2(x * 0.09, 5, seed + 12) * 0.3) * rough * 2 - rough;
      for (let x = 0; x < w; x++) for (let y = Math.round(lie(x)); y < h; y++) b.set(x, y + TOP, shadeAt(cols, lit(x, y) - 0.12 - (y / h) * 0.12, x, y));
      for (let y = 0; y < h + near; y += 1.4 + (y / h) * 2.2) {
        const k = y / h, step = 2.2 + k * 2.4, up = Math.max(0, 1 - y / (rough * 3 + 1));
        for (let x = rng.range(0, step); x < w; x += rng.range(0.5, 1.5) * step / thick) {
          const len = (back + k * near) * rng.range(0.5, 1.25), bend = rng.range(-0.5, 0.5) * (0.4 + k + back * 0.03), l = lit(x, y) + rng.range(-0.2, 0.2), wide = (k > 0.62 || back > 8) && rng.chance(0.5) ? 2 : 1, y0 = y + TOP + lie(x) * up;
          for (let j = 0; j < len; j++) {
            const t = j / len, c = shadeAt(cols, l - 0.22 + t * 0.42, Math.floor(x), Math.floor(y) - j), px = Math.round(x + bend * t * t * len * 0.7);
            for (let i = 0; i < (t < 0.6 ? wide : 1); i++) b.set(px + i, Math.round(y0 - j), c);
          }
        }
        // (a flower, here and there)
        if (rng.chance(0.5)) {
          const x = rng.int(4, w - 5), fy = Math.round(y + TOP - (back + k * near) * 0.9), c = ints(['#ffffff', '#ffe27a', '#f4a6d8'])[rng.int(0, 2)], r = k < 0.35 ? 0 : 1;
          for (const [dx, dy] of [[-r, 0], [r, 0], [0, -r], [0, r]]) b.set(x + dx, fy + dy, c);
          if (r) b.set(x, fy, GREEN[1]);
        }
      }
      return b.toCanvas();
    });
  }
  const leaves = () => keep('leaves', () => FA().fringe(70, 5)); // (hanging down in front of it all, along the top)
  const meadow = () => grass(900, 220, 7, GREEN), verge = () => grass(900, 130, 21, SHADY, { back: 11, near: 20, thick: 0.8, rough: 9 }); // (out in the open; and right by the camera, in the shade)

  const BARK = ints(['#1d1618', '#2e2222', '#44322a', '#5e4833', '#7c6340', '#9c8052', '#c2a26a']), MOSS = ints(['#1f4530', '#2f6335', '#4a853a', '#6fa844', '#a0cf56']);
  /**
   * A great trunk, w x h: its middle at c, half as wide as `half`, its foot on row `foot`; bark in long broken ridges, moss
   * up the shaded side, ivy, the light on its right-hand edge.
   */
  function bole(w, h, c, half, foot, seed) {
    return keep('bole' + [w, h, c, half, foot, seed], () => {
      const b = new PixelBuffer(w, h), rng = new NT.Utils.Random(900 + seed), k = half / 60; // (k: how big its bark is)
      const wide = (y) => half * (0.95 + 0.05 * Math.sin((y / k) * 0.021 + seed)) + ((noise2((y / k) * 0.026, 3, seed) - 0.5) * 15 + (noise2((y / k) * 0.13, 9, seed) - 0.5) * 5) * k + Math.exp(-(foot - y) / (24 * k)) * half * 0.75;
      for (let y = 0; y < Math.min(h, foot + 6 * k); y++) {
        const hw = wide(y), m = c + Math.sin((y / k) * 0.013 + seed) * 3 * k;
        for (let x = Math.max(0, Math.round(m - hw)); x < Math.min(w, m + hw); x++) {
          const u = (x - (m - hw)) / (hw * 2), X = x / k, Y = y / k;
          const turn = u * 8.5 + noise2(X * 0.035, Y * 0.014, seed) * 3.2, ridge = Math.abs((((turn % 1) + 1) % 1) - 0.5) * 2; // (1: down in a crack)
          const plate = noise2(turn * 1.1, Y * 0.075, seed + 7); // (the ridges broken across)
          let L = 0.16 + Math.pow(u, 1.15) * 0.52 - Math.pow(ridge, 4) * 0.42 + (noise2(X * 0.55, Y * 0.09, seed + 2) - 0.5) * 0.24 - (plate < 0.2 ? 0.22 : 0);
          if (ridge < 0.34 && ridge > 0.2) L += 0.09; // (the lit lip of each)
          if (u > 0.955) L += 0.34; else if (u > 0.9) L += 0.12;
          if (u < 0.06) L -= 0.1;
          const mossy = noise2(X * 0.06, Y * 0.027, seed + 5) + (1 - u) * 0.32 + Math.max(0, 1 - (foot - y) / (70 * k)) * 0.42 + (noise2(X * 0.42, Y * 0.3, seed + 30) - 0.5) * 0.34;
          b.set(x, y, mossy > 0.86 ? shadeAt(MOSS, L * 0.95 + 0.06 + (mossy < 0.92 ? -0.12 : 0.06), x, y) : shadeAt(BARK, L, x, y));
        }
      }
      // ivy, up and round it; fungus on one side; plants round its foot
      for (const [s, k0] of [[rng.range(0, 6), 0.02], [rng.range(0, 6), 0.031]]) for (let y = 0; y < foot; y += 6 * k) {
        const x = c + Math.sin((y / k) * k0 + s) * half * 0.8;
        if (noise2(y * 0.05, s, seed) > 0.36) FA().clump(b, x, y, rng.range(5, 9) * k, rng.range(4, 6) * k, SHADY, rng, { lit: 0.02 + ((x - c) / half) * 0.14 });
      }
      for (let i = 0; i < 4; i++) {
        const y = foot * rng.range(0.04 + i * 0.2, 0.16 + i * 0.2);
        for (let j = 0; j < 4; j++) FA().clump(b, c + wide(y + j * 7 * k) - (3 + (j & 1) * 3) * k, y + j * 7 * k, rng.range(4, 6) * k, rng.range(4, 6) * k, GREEN, rng, { lit: 0.08 }); // (and some up its edge, in the sun)
      }
      let fy = rng.range(0.42, 0.6) * foot;
      for (let i = 0; i < 3; i++, fy += rng.range(9, 13) * k) {
        const x = c - wide(fy) + 2 * k, r = rng.range(6, 10) * k;
        for (let dx = -r; dx <= r * 0.4; dx++) for (let j = 0; j <= Math.sqrt(Math.max(0, 1 - (dx / r) ** 2)) * 4 * k; j++) b.set(Math.round(x + dx), Math.round(fy - j), ints(['#a87840', '#d8b478', '#f2e0b0'])[j < 1 ? 0 : j > 2.6 * k ? 2 : 1]);
      }
      for (let i = 0; i < 16; i++) FA().clump(b, c + ((i + 0.5) / 8 - 1) * half * 1.7, foot + rng.range(0, 6) * k, rng.range(8, 14) * k, rng.range(5, 9) * k, SHADY, rng, { lit: 0.04 });
      return b.toCanvas();
    });
  }

  /** What's behind them, close to: the trees, the bushes under them, the grass - at half size. */
  const behindHer = () => keep('behind her', () => {
    const c = canvas(900, 420), F = FA(), haze = (k) => {
      c.g.fillStyle = `rgba(207, 233, 164, ${k})`;
      c.g.fillRect(0, 0, 900, 420);
    };
    c.g.drawImage(woods(), 0, 0);
    for (const [what, i, x, y] of [['sapling', 2, 300, 230], ['bush', 2, 262, 234], ['bush', 5, 350, 232], ['fern', 3, 392, 233], ['bush', 1, 432, 236], ['sapling', 5, 474, 231], ['bush', 7, 506, 233], ['fern', 6, 548, 234], ['bush', 2, 590, 235], ['bush', 5, 206, 234]]) {
      const s = F[what](i);
      c.g.drawImage(s, x - (s.width >> 1), y - s.height);
    }
    haze(0.28);
    c.g.drawImage(meadow(), 0, 222 - TOP);
    haze(0.12);
    return c;
  });
  /** Her bow, down in the grass where it was knocked out of her hand, and two of her arrows. */
  const bow = () => keep('bow', () => {
    const w = 84, h = 32, b = new PixelBuffer(w, h), rng = new NT.Utils.Random(5), WOOD = ints(['#4a2c18', '#8a5a2a', '#c08a40', '#f0cc7c']), INK = Color.toInt('#2a1c1a'), at = [];
    for (let i = 0; i <= 160; i++) {
      const a = i / 80 - 1, n = Math.abs(a);
      at.push([w / 2 + a * 34, 7 + (1 - n ** 2.1) * 13 - (n > 0.84 ? (n - 0.84) * -26 : 0), 1.5 - n * 0.6]);
    }
    for (const [x, y, r] of at) for (let j = -r - 1; j <= r + 1; j++) b.set(Math.round(x), Math.round(y + j), INK);
    for (let x = 10; x < w - 10; x++) b.set(x, Math.round(11 + Math.sin(x * 0.2) * 0.4), Color.toInt('#efe6c8')); // (its string)
    at.forEach(([x, y, r], i) => { for (let j = -r; j <= r; j++) b.set(Math.round(x), Math.round(y + j), Math.abs(i - 80) < 11 ? ints(['#1f5a3a', '#3f9a5c'])[j < 0 ? 1 : 0] : WOOD[clamp(Math.round(1.6 - j), 0, 3)]); });
    for (const [x0, y0, k] of [[8, 25, 0.1], [36, 28, -0.16]]) for (let i = 0; i < 30; i++) {
      const y = Math.round(y0 + i * k);
      b.set(x0 + i, y + 1, INK);
      b.set(x0 + i, y, i > 26 ? Color.toInt('#cfd8dc') : WOOD[2]);
      if (i < 7) for (const s of [-1, 1]) b.set(x0 + i, y + s * (i % 5 ? 1 : 2), Color.toInt('#f4f0f4'));
    }
    // (the grass, up through it)
    for (let i = 0; i < 34; i++) {
      const x = rng.range(0, w), y = rng.range(20, h), len = rng.range(4, 10), l = rng.range(0.3, 0.7), bend = rng.range(-0.3, 0.3);
      for (let j = 0; j < len; j++) b.set(x + bend * j, y - j, shadeAt(GREEN, l + (j / len) * 0.3, Math.floor(x), j));
    }
    return b.toCanvas();
  });

  // --- 1: the ground going away under you, and what you run past ------------------------------------------------------------

  const TW = 256, TH = 512, HY = 74, DROP = 108, FAR = 11; // (that patch of ground; the row it all goes away to; how far below that a thing one off is; where things are lost to sight)
  /** The forest's floor, straight down on it (it wraps): eight of them, plainer and hazier for further and further off. */
  const turf = () => keep('turf', () => {
    const b = new PixelBuffer(TW, TH), rng = new NT.Utils.Random(88), EARTH = ints(['#4a4028', '#66552f', '#847040', '#a48c54', '#c4ac70']);
    const cells = (x, y, nx, ny, seed) => {
      const u = (x / TW) * nx, v = (y / TH) * ny, xi = Math.floor(u), yi = Math.floor(v), fx = u - xi, fy = v - yi, a = fx * fx * (3 - 2 * fx), c = fy * fy * (3 - 2 * fy), at = (i, j) => hash2((i % nx) + seed * 57, (j % ny) + seed * 131);
      return (at(xi, yi) * (1 - a) + at(xi + 1, yi) * a) * (1 - c) + (at(xi, yi + 1) * (1 - a) + at(xi + 1, yi + 1) * a) * c;
    };
    const put = (x, y, c) => b.set(((Math.round(x) % TW) + TW) % TW, ((Math.round(y) % TH) + TH) % TH, c);
    for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
      const big = cells(x, y, 6, 12, 1), fine = cells(x, y, 50, 100, 2), worn = 1 - (Math.abs(x - TW / 2 - (cells(0, y, 1, 9, 5) - 0.5) * 26) - 15 - big * 14) / 14; // (somebody's come this way before you)
      b.set(x, y, worn > 0.2 + bayer(x, y) * 0.8 ? shadeAt(EARTH, 0.34 + big * 0.24 + fine * 0.34, x, y) : shadeAt(GREEN, 0.2 + big * 0.42 + fine * 0.26, x, y));
    }
    for (let i = 0; i < 7600; i++) {
      const x = rng.range(0, TW), y = rng.range(0, TH), n = rng.int(3, 9), l = 0.24 + cells(Math.floor(x), Math.floor(y), 6, 12, 1) * 0.5, bend = rng.range(-0.3, 0.3);
      if (Math.abs(x - TW / 2) < 22 && rng.chance(0.86)) continue;
      for (let j = 0; j < n; j++) put(x + bend * j, y - j, shadeAt(GREEN, l + (j / n) * 0.4, Math.floor(x), Math.floor(y) - j));
    }
    for (let i = 0; i < 420; i++) {
      const x = rng.int(0, TW), y = rng.int(0, TH), c = ints(['#e0b04c', '#c8863a', '#b8d860', '#8e6a34'])[i & 3];
      for (const [dx, dy] of [[0, 0], [1, 0], [2, 0], [1, 1], [1, -1]].slice(0, rng.int(2, 5))) put(x + dx, y + dy, c);
    }
    for (let i = 0; i < 150; i++) {
      const x = rng.int(0, TW), y = rng.int(0, TH), c = ints(['#ffffff', '#ffe27a', '#f4a6d8'])[i % 3];
      if (Math.abs(x - TW / 2) < 26) continue;
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) put(x + dx, y + dy * 2, c);
      put(x, y, GREEN[2]);
    }
    /** The same, n x n of it at a time evened out, k of the way into the haze. */
    const away = (n, k) => {
      const out = new Uint32Array(TW * TH), H = Color.toInt('#b4da8c');
      for (let y = 0; y < TH; y += n) for (let x = 0; x < TW; x += n) {
        let r = 0, g = 0, l = 0;
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
          const c = b.data[(y + j) * TW + x + i];
          r += c & 255; g += (c >> 8) & 255; l += (c >> 16) & 255;
        }
        const mix = (v, s) => Math.round(lerp(v / (n * n), (H >>> s) & 255, k)), c = ((255 << 24) | (mix(l, 16) << 16) | (mix(g, 8) << 8) | mix(r, 0)) >>> 0;
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) out[(y + j) * TW + x + i] = c;
      }
      return out;
    };
    return [away(1, 0), away(1, 0.08), away(2, 0.18), away(2, 0.3), away(4, 0.44), away(4, 0.58), away(8, 0.74), away(8, 0.9)];
  });
  const BANDS = [1.5, 2.2, 3.1, 4.3, 5.8, 7.8, 11];

  /** The ground, from row HY down (on a canvas w x h, half size), `gone` of it gone by, the middle of it at cx. */
  function ground(ctx, w, h, cx, gone) {
    const n = h - HY, G = keep('ground', () => {
      const img = new ImageData(w, n);
      return { img, px: new Uint32Array(img.data.buffer) };
    }), T = turf();
    for (let j = 0; j < n; j++) {
      const z = DROP / (j + 0.5), band = BANDS.findIndex((v) => z < v), tex = T[band < 0 ? 7 : band], row = (((Math.floor(z * 150 - gone) % TH) + TH) % TH) * TW, dx = z * 0.66;
      for (let x = 0, tx = TW / 2 - cx * dx, i = j * w; x < w; x++, i++, tx += dx) G.px[i] = tex[row + (Math.floor(tx) & (TW - 1))];
    }
    ctx.putImageData(G.img, 0, HY);
  }

  /** Something to run past, as it looks from further and further off: 9 of it, each 0.76 the size of the last, deeper in the haze. */
  function going(name, make) {
    return keep('going ' + name, () => {
      const src = make(), out = [];
      for (let i = 0; i < 9; i++) {
        const k = 0.76 ** i, c = canvas(Math.max(1, Math.round(src.width * k)), Math.max(1, Math.round(src.height * k)));
        c.g.imageSmoothingEnabled = i > 0;
        c.g.imageSmoothingQuality = 'high';
        c.g.drawImage(src, 0, 0, c.width, c.height);
        c.g.globalCompositeOperation = 'source-atop';
        c.g.globalAlpha = Math.min(0.82, i * 0.1);
        c.g.fillStyle = HAZE;
        c.g.fillRect(0, 0, c.width, c.height);
        out.push(c);
      }
      return out;
    });
  }
  /** Low things: a bush, long grass, ferns, flowers - as big as they are right in front of you. */
  function plant(kind, seed) {
    const rng = new NT.Utils.Random(seed * 31 + kind.length * 7), [w, h] = { bush: [150, 92], blades: [90, 58], fern: [116, 66], flowers: [96, 50] }[kind], b = new PixelBuffer(w, h);
    const blade = (x, len, bend, l) => {
      for (let j = 0; j < len; j++) for (let i = 0; i < (j < len * 0.55 ? 2 : 1); i++) b.set(Math.round(x + bend * (j / len) ** 2 * len * 0.6) + i, h - 1 - j, shadeAt(GREEN, l + (j / len) * 0.4, Math.floor(x) + i, j));
    };
    if (kind === 'bush') {
      for (const [x, y, rx, ry, l] of [[0.5, 0.62, 0.34, 0.34, -0.12], [0.26, 0.68, 0.22, 0.26, -0.06], [0.74, 0.66, 0.22, 0.27, 0], [0.42, 0.42, 0.22, 0.28, 0.02], [0.62, 0.44, 0.2, 0.24, 0.08]]) FA().clump(b, w * x, h * y, w * rx, h * ry, GREEN, rng, { lit: l, flat: h - 1 });
    } else if (kind === 'fern') {
      for (let i = 0; i < 9; i++) {
        const a = -Math.PI / 2 + ((i + 0.5) / 9 - 0.5) * 2.5, len = rng.range(0.7, 1) * 56, l = rng.range(0.24, 0.42);
        for (let j = 0; j < len; j++) {
          const t = j / len, x = w / 2 + Math.cos(a) * j, y = h - 2 + Math.sin(a) * j * (1 - t * 0.35) + t * t * 14, leaf = Math.sin(Math.PI * Math.min(1, t * 1.05)) * 8;
          b.set(x, y, GREEN[2]);
          if (j % 3 === 0) for (const s of [-1, 1]) for (let e = 1; e < leaf; e++) b.set(x - Math.sin(a) * s * e + e * 0.3 * Math.cos(a), y + Math.cos(a) * s * e + e * 0.35, shadeAt(GREEN, l + t * 0.3 + (s > 0 ? 0.12 : 0), Math.floor(x), e));
        }
      }
    }
    for (let i = 0; i < { bush: 26, blades: 58, fern: 16, flowers: 40 }[kind]; i++) blade(rng.range(4, w - 6), rng.range(0.4, 1) * { bush: 24, blades: 52, fern: 20, flowers: 28 }[kind], rng.range(-0.7, 0.7), rng.range(0.16, 0.5));
    if (kind === 'flowers') for (let i = 0; i < 9; i++) {
      const x = rng.range(10, w - 10), y = rng.range(8, 28), c = ints(['#ffffff', '#ffe27a', '#f4a6d8'])[(seed + i) % 3];
      for (let j = y; j < h; j++) b.set(x, j, GREEN[3]);
      for (const [dx, dy] of [[-3, 0], [3, 0], [0, -3], [0, 3], [-2, -2], [2, -2], [-2, 2], [2, 2]]) b.ellipse(x + dx, y + dy, 1.7, 1.7, c);
      b.ellipse(x, y, 1.6, 1.6, GREEN[c === GREEN[6] ? 1 : 0] && ints(['#e8922a'])[0]);
    }
    return b.toCanvas();
  }
  /** A whole tree: that great trunk, going up out of sight, and its boughs, with their leaves on. */
  function tree(i) {
    const W = 400, H = 650, rng = new NT.Utils.Random(640 + i), back = new PixelBuffer(W, H), over = new PixelBuffer(W, H), trunk = bole(230, 330, 115, 58, 318, 11 + i), c = canvas(W, H);
    for (let n = 0; n < 9; n++) {
      const side = n % 2 ? 1 : -1, y = H - 150 - n * 48 - rng.range(0, 24), len = rng.range(78, 132), rise = rng.range(12, 40), on = n % 3 === 2 ? over : back;
      for (let t = 0; t <= 1; t += 0.006) {
        const x = W / 2 + side * (30 + len * t), v = y - rise * Math.pow(t, 0.7) + Math.sin(t * 7 + n) * 3, r = 7 * (1 - t) + 2;
        for (let j = -r; j <= r; j++) on.set(x, v + j, shadeAt(BARK, 0.5 - (j / r) * 0.34 + (hash2(Math.floor(t * 60), Math.floor(j)) - 0.5) * 0.2, Math.floor(x), Math.floor(v + j)));
      }
      for (let k = 0; k < 6; k++) {
        const t = rng.range(0.42, 1.08), lit = rng.range(-0.02, 0.1) + (side > 0 ? 0.06 : 0);
        FA().clump(on, W / 2 + side * (30 + len * t), y - rise * Math.pow(Math.min(1, t), 0.7) - rng.range(-10, 18), rng.range(20, 34), rng.range(12, 19), GREEN, rng, { lit });
      }
    }
    c.g.drawImage(back.toCanvas(), 0, 0);
    c.g.drawImage(trunk, (W - 230) / 2, H - 330);
    c.g.setTransform(1, 0, 0, -1, 0, H - 330); // (the rest of it, up out of sight: the same again, on its head)
    c.g.drawImage(trunk, 0, 0, 230, 318, (W - 230) / 2, 0, 230, 318);
    c.g.setTransform(1, 0, 0, 1, 0, 0);
    c.g.drawImage(over.toCanvas(), 0, 0);
    return c;
  }
  // [what, how many, out from the middle: from, to (you're 90 tall)]
  const PAST = [['tree', 14, 190, 640], ['bush', 12, 120, 520], ['fern', 12, 92, 420], ['blades', 26, 62, 460], ['flowers', 12, 74, 380]];
  const passing = (kind, i) => going(kind + i, () => (kind === 'tree' ? tree(i) : plant(kind, i + 1)));

  // --- the light on you ----------------------------------------------------------------------------------------------------------

  const LIGHT = {
    front: { ambient: 0.3, lights: [{ x: 70, y: -150, z: 80, power: 0.74 }, { x: -50, y: -50, z: 60, power: 0.12 }] },
    back: { ambient: 0.34, lights: [{ rim: true, power: 1.1, sharp: 1.7, dir: [0.8, -0.8], bias: 0.7 }, { x: 80, y: -130, z: 40, power: 0.4 }] }, // (from behind you: the clearing's bright, and you're in the shade)
  };
  // your brows: up clear of your eyes (any lower, the bit of you in between them looks like a glint)
  const BROWS = Object.assign({}, HF.BROWS, { serious: [[0.9, 1], [0.9, 1]], knit: [[1.5, 1.9], [1.5, 1.9]], raiseL: [[2.2, -0.3], [0.9, 1.1]], raiseR: [[0.9, 1.1], [2.2, -0.3]] });
  const RUN = 1.35, HIDE = 1.55, PEEK = 1.9; // (your size, on the half-size canvases: running, against the tree, from behind)
  const WIDE = { scale: 0.64, tint: SUNLIT }, MID = { scale: 1.25, tint: SUNLIT }, CLOSE = { scale: 2.35, tint: SUNLIT, crop: [-70, -44, 76, 44] };

  NT.Films.commotion = {
    create(film) {
      const g = film.game, look = HF.look(film.hero, true), S = {}, bits = new Bits(), motes = new Bits();
      const tw = (props, sec, ease = Ease.inOutSine, obj = S) => g.tweens.to(obj, props, sec, { ease });

      // --- your face, and the rest of you ---------------------------------------------------------------------------------------
      const brows = (name) => {
        const b = BROWS[name];
        return { l0: b[0][0], l1: b[0][1], r0: b[1][0], r1: b[1][1] };
      };
      const browsTo = (name, sec = 0.2) => {
        g.tweens.kill(S.brow);
        return g.tweens.to(S.brow, brows(name), sec, { ease: Ease.outQuad });
      };
      const TURN = Math.PI * 2, STEPS = 12;
      const face = (b = S.brow, eyes = S.eyes) => Object.assign({ eyes, brows: [[q(b.l0, 0.4), q(b.l1, 0.4)], [q(b.r0, 0.4), q(b.r1, 0.4)]] }, S.lines ? { lines: true } : null, S.sweat ? { sweat: true } : null);
      const stride = () => q((Math.round(((S.phase % TURN) / TURN) * STEPS) % STEPS) * (TURN / STEPS), 0.01);
      const body = () => (S.run > 0.05 ? { run: q(S.run, 0.5), phase: stride(), turn: q(S.turn, 0.25) } : { flat: q(S.flat, 0.5), breath: q(S.breath, 0.5), startle: q(S.startle, 0.17), turn: q(S.turn, 0.25) });
      const you = (scale) => HF.front(look, Object.assign(body(), face()), { scale, light: LIGHT.front });
      const behind = (turn = 0) => HF.front(look, { flat: 0.5, turn }, { scale: PEEK, light: LIGHT.back, back: true });

      // --- them ---------------------------------------------------------------------------------------------------------------------
      const her = (more) => Object.assign({ look: q(S.look, 0.5), breath: S.breath2 > 0.5 ? 1 : 0, wind: Math.sin(film.t * 1.5) * 0.7 + Math.sin(film.t * 3.7) * 0.25, l: { look: S.little, mouth: S.gasp ? 'gasp' : 'shut' } }, more);
      const mens = { one: { scale: 1.05, tint: SUNLIT }, two: { scale: 1.05, tint: SUNLIT } };
      const looming = (who) => SF.back(who, {}, { scale: 1.9, crop: [-52, -34, 52, 66], tint: '#8c98a0' });
      const mask = (who, k) => SF.face(who, { look: who === 'one' ? 0.5 : -0.5, brow: k ? 1 : 0.4, lid: k > 1 ? 0.76 : 1 }, { scale: 2.2 });

      // --- what's to be painted before it's wanted --------------------------------------------------------------------------------------
      const W1 = 400, H1 = 200, W2 = 420, H2 = 220;
      const first = [...RANKS.map((_, i) => () => rank(i)), woods, turf, bloom, corners, meadow, verge, behindHer, bow, () => bole(W2, H2, 150, 62, 206, 4), () => bole(200, 230, 62, 66, 260, 9), leaves];
      const KINDS = { tree: 4, bush: 3, fern: 3, blades: 4, flowers: 3 };
      for (const k in KINDS) for (let i = 0; i < KINDS[k]; i++) first.push(() => passing(k, i));
      for (const [w, h, seed] of [[60, 420, 3], [110, 420, 7], [46, 420, 9]]) first.push(() => shaft(w, h, seed));
      for (let i = 0; i < STEPS; i++) for (const turn of [0, -0.75]) first.push(() => HF.front(look, Object.assign({ run: 1, phase: q((i * TURN) / STEPS, 0.01), turn }, face(brows('serious'), 'open')), { scale: RUN, light: LIGHT.front }));
      for (const turn of [0, 0.5, 1]) first.push(() => behind(turn));
      for (const who of ['one', 'two']) first.push(() => SF.back(who, { sway: 0 }, mens[who]), () => SF.back(who, { sway: 1 }, mens[who]), () => looming(who), () => mask(who, 0), () => mask(who, 1), () => mask(who, 2));
      for (const o of [WIDE, MID, CLOSE]) {
        for (const look2 of [-1, -0.5, 0, 0.5, 1]) first.push(() => PF.parts({ look: look2, l: { look: -1, mouth: 'shut' } }, o));
        if (o !== WIDE) first.push(() => PF.parts({ look: 0, breath: 1, l: { look: -1, mouth: 'shut' } }, o));
        if (o === MID) for (const [l, mouth] of [[1, 'shut'], [1, 'gasp'], [-1, 'gasp']]) first.push(() => PF.parts({ look: 0, l: { look: l, mouth } }, o));
      }

      // --- 1: you, running ----------------------------------------------------------------------------------------------------------------

      const past = [];
      {
        const rng = new NT.Utils.Random(2024);
        for (const [kind, n, from, to] of PAST) for (let i = 0; i < n; i++) past.push({ kind, i: i % KINDS[kind], x: (i % 2 ? 1 : -1) * rng.range(from, to), z: 0.9 + ((i + rng.next() * 0.8) / n) * (FAR - 0.9), from, to });
      }
      const shot1 = {
        w: W1 * 2, h: H1 * 2, cam0: { x: W1, y: 222 },
        layers: [
          { depth: 0.12, ox: -50, oy: HY * 2 - 212, image: woods },
          { depth: 0.6, px: 2, w: W1, h: H1, draw: (ctx) => {
            const cx = W1 / 2;
            ground(ctx, W1, H1, cx, S.gone);
            past.sort((a, b) => b.z - a.z);
            for (const p of past) {
              const k = 1.5 / p.z, s = (p.kind === 'tree' ? 1.35 : 1.25) / p.z;
              const set = passing(p.kind, p.i), i = clamp(Math.floor(Math.log(s) / Math.log(0.76)), 0, 8), c = set[i], m = s / 0.76 ** i, w = c.width * m, h = c.height * m;
              const x = cx + p.x * k - w / 2, y = HY + DROP / p.z - h * (p.kind === 'tree' ? 0.98 : 0.97);
              if (x > W1 || x + w < 0) continue;
              ctx.globalAlpha = clamp((FAR - p.z) / 2.2, 0, 1);
              ctx.drawImage(c, Math.round(x), Math.round(y), Math.round(w), Math.round(h));
            }
            ctx.globalAlpha = 1;
          } },
          { depth: 0.5, blend: 'lighter', w: 900, h: 420, ox: -40, oy: -30, draw: (ctx) => beams(ctx, [[90, 60, 3], [430, 110, 7], [690, 46, 9]], 0.15) },
          { depth: 1, px: 2, w: W1, h: H1, draw: (ctx) => {
            const f = you(RUN);
            ctx.drawImage(tinted(f.canvas, SUNLIT), Math.round(W1 / 2 + S.side - f.ax), Math.round(182 - S.hop * 9 - f.ay));
          } },
          { depth: 1.15, h: 420, draw: (ctx) => bits.draw(ctx) },
          { screen: true, blend: 'multiply', image: corners },
          { screen: true, blend: 'lighter', alpha: 0.2, image: bloom },
        ],
        update(dt) {
          bits.update(dt);
          const v = S.speed * dt;
          S.gone += v * 150;
          for (const p of past) {
            p.z += v;
            if (p.z > FAR) {
              p.z -= FAR - 0.85;
              p.x = Math.sign(p.x) * lerp(p.from, p.to, Math.random());
            }
          }
          // your feet
          const was = Math.floor(S.phase / Math.PI);
          if (S.run > 0.4) S.phase += dt * 9.6 * Math.min(1, S.speed / 1.5);
          if (Math.floor(S.phase / Math.PI) !== was) {
            film.sound('grassStep', { volume: 0.8 });
            for (let i = 0; i < 4; i++) bits.add({ x: W1 + (Math.random() - 0.5) * 90, y: 356, vx: (Math.random() - 0.5) * 120, vy: -60 - Math.random() * 90, ay: 340, life: 0.5, size: 2, color: Math.random() < 0.5 ? '#7fbc4c' : '#c9e680', alpha: 0.9, fadeIn: 0.02 });
          }
          if (Math.random() < dt * 5) bits.add({ x: W1 + (Math.random() < 0.5 ? -1 : 1) * (110 + Math.random() * 230), y: 60, vx: -20, vy: 40 + Math.random() * 30, wob: 26, life: 4, size: 3, color: Math.random() < 0.5 ? '#8ec85a' : '#e0c050', alpha: 0.9 });
        },
      };
      /** The light coming down through it all. */
      const beams = (ctx, list, k) => {
        list.forEach(([x, w, seed], i) => {
          ctx.globalAlpha = k + 0.06 * Math.sin(film.t * 0.7 + i * 1.7);
          ctx.drawImage(shaft(w, 420, seed), x, 0);
        });
        ctx.globalAlpha = 1;
      };
      const dust = (dt, w, h, rate = 9) => {
        motes.update(dt);
        if (Math.random() < dt * rate) motes.add({ x: Math.random() * w, y: 50 + Math.random() * h, vx: -6 + Math.random() * 12, vy: -4 + Math.random() * 12, life: 3 + Math.random() * 2, fadeIn: 0.8, size: Math.random() < 0.3 ? 2 : 1, color: Math.random() < 0.5 ? '#f6ffc0' : '#d8f49a', alpha: 0.6, wob: 6 });
      };

      // --- 2 and 6: behind the tree -----------------------------------------------------------------------------------------------------------

      /** Them, from a long way off: just as they are in the forest. */
      const specks = (ctx) => {
        const put = (key, rig, anim, x, face2) => {
          const c = keep('speck ' + key, () => {
            const s = canvas(70, 60);
            rig.drawFrame(s.g, rig.frame(anim, 0, face2), 35, 56);
            s.g.globalCompositeOperation = 'source-atop';
            s.g.fillStyle = 'rgba(207, 233, 164, 0.24)';
            s.g.fillRect(0, 0, 70, 60);
            return s;
          });
          ctx.drawImage(c, x - 35, 252 - 56);
        };
        const near = Math.round(S.close * 5);
        put('one', NT.Spies.rig('one'), 'idle', 566 + near, 1);
        put('ellia', NT.Princesses.rig('ellia'), 'cling', 628, -1);
        put('elysia', NT.Princesses.rig('elysia'), 'guard', 614, -1);
        put('two', NT.Spies.rig('two'), 'idle', 668 - near, -1);
      };
      const shot2 = {
        w: W2 * 2, h: H2 * 2, cam0: { x: 400, y: 190 },
        layers: [
          { depth: 0.3, ox: -30, oy: -6, image: woods },
          { depth: 0.55, ox: -20, oy: 208 - TOP, image: meadow },
          { depth: 0.55, h: 300, draw: specks, hidden: () => !S.far },
          { depth: 0.6, blend: 'lighter', w: 900, h: 420, ox: -40, oy: -20, draw: (ctx) => beams(ctx, [[480, 110, 7], [420, 60, 3], [80, 46, 9]], 0.2) },
          { depth: 0.8, draw: (ctx) => motes.draw(ctx) },
          { depth: 1, px: 2, w: W2, h: H2, draw: (ctx) => {
            ctx.drawImage(tinted(bole(W2, H2, 150, 62, 206, 4), '#b4c4b0'), Math.round(S.jolt * 1.2), 0);
            const f = you(HIDE), x = Math.round(S.x), y = Math.round(192 - f.ay + S.jolt);
            // (your shadow: on the bark, not in the air)
            ctx.globalCompositeOperation = 'source-atop';
            ctx.globalAlpha = 0.4;
            ctx.drawImage(NT.FilmKit.silhouette(f.canvas, '#1a1c22'), x - f.ax - 6, y + 5);
            ctx.globalCompositeOperation = 'source-over';
            ctx.globalAlpha = 1;
            ctx.drawImage(tinted(f.canvas, '#eef0dc'), x - f.ax, y);
          } },
          { depth: 1.1, h: 440, draw: (ctx) => bits.draw(ctx) },
          { depth: 1.3, ox: -40, oy: 280 - TOP, image: verge },
          { depth: 1.4, ox: -330, oy: 44, image: leaves, hidden: () => !S.far },
          { screen: true, blend: 'multiply', image: corners },
          { screen: true, blend: 'lighter', alpha: 0.24, image: bloom },
        ],
        update(dt) {
          bits.update(dt);
          dust(dt, 840, 260);
          S.jolt = Math.max(0, S.jolt - dt * 7);
          if (S.run > 0.4) S.phase += dt * 11;
        },
      };

      // --- 3: round the edge of it ---------------------------------------------------------------------------------------------------------------

      const HERS = { x: 486, y: 188 }; // (elysia's face)
      const ring = () => keep('ring', () => {
        // the trees and bushes round the clearing
        const c = canvas(900, 330), F = FA();
        for (const [what, i, x, y] of [['tree', 1, 250, 236], ['tree', 4, 690, 234], ['tree', 2, 846, 242], ['sapling', 2, 410, 228], ['sapling', 5, 590, 230], ['bush', 2, 340, 236], ['bush', 5, 560, 232], ['bush', 1, 760, 240], ['fern', 3, 640, 236], ['fern', 6, 300, 242], ['bush', 7, 460, 230], ['stump', 1, 800, 246], ['fern', 1, 510, 236]]) {
          const s = F[what](i);
          c.g.drawImage(s, x - (s.width >> 1), y - s.height);
        }
        c.g.globalCompositeOperation = 'source-atop';
        c.g.fillStyle = 'rgba(207, 233, 164, 0.3)';
        c.g.fillRect(0, 0, 900, 330);
        return c;
      });
      first.push(ring);
      const shot3 = {
        w: 900, h: 440, cam0: { x: 430, y: 190 },
        layers: [
          { depth: 0.3, ox: 0, oy: -4, image: woods },
          { depth: 0.5, ox: 0, oy: 0, image: ring },
          { depth: 0.75, ox: 0, oy: 224 - TOP, image: meadow },
          { depth: 0.7, blend: 'lighter', w: 900, h: 420, ox: 0, oy: -20, draw: (ctx) => beams(ctx, [[360, 110, 7], [250, 60, 3], [560, 46, 9]], 0.24) },
          { depth: 0.85, draw: (ctx) => {
            // the light they're stood in; her bow, where it was knocked out of her hand
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = 0.34;
            ctx.drawImage(FA().pool(300), HERS.x - 130, 284);
            ctx.globalCompositeOperation = 'source-over';
            ctx.globalAlpha = 0.34;
            ctx.fillStyle = '#17382c';
            ctx.beginPath();
            ctx.ellipse(HERS.x + 12, 304, 52, 7, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
            ctx.drawImage(bow(), HERS.x - 104, 290);
          } },
          { depth: 0.9, draw: (ctx) => {
            PF.draw(ctx, HERS.x, HERS.y, her(), WIDE);
          } },
          { depth: 0.95, draw: (ctx) => motes.draw(ctx) },
          { depth: 1.1, draw: (ctx) => {
            for (const [who, x, to] of [['one', 342, 1], ['two', 640, -1]]) {
              const f = SF.back(who, { sway: S.stepIn ? 1 : 0 }, mens[who]);
              ctx.drawImage(f.canvas, Math.round(x + to * S.close * 22 - f.ox), Math.round(176 - S.close * 3 - f.oy + (S.stepIn ? 2 : 0)));
            }
          } },
          { depth: 1.35, px: 2, ox: -40, oy: -20, w: 200, h: 230, draw: (ctx) => {
            ctx.drawImage(tinted(bole(200, 230, 62, 66, 260, 9), '#5a6c6c'), 0, 0);
          } },
          { depth: 1.5, px: 2, ox: -40, oy: 0, w: 220, h: 230, draw: (ctx) => {
            const f = behind(S.peek > 0.8 ? 1 : S.peek > 0.4 ? 0.5 : 0);
            ctx.drawImage(tinted(f.canvas, '#d6e0d0'), Math.round(94 + S.peek * 28 - f.ax), Math.round(232 - S.peek * 3 - f.ay));
          } },
          { depth: 1.45, ox: -120, oy: 44, image: leaves },
          { depth: 1.7, ox: -60, oy: 322 - TOP, image: () => tinted(verge(), '#8ea8a0') },
          { screen: true, blend: 'multiply', image: corners },
          { screen: true, blend: 'lighter', alpha: 0.22, image: bloom },
        ],
        update(dt) {
          dust(dt, 900, 260, 12);
        },
      };

      // --- 4: what there is to see of them -----------------------------------------------------------------------------------------------------------

      const EDGE = [184, 136]; // (where the line between them is, along the top and along the bottom)
      const half = (ctx, side, x, who) => {
        const off = side * S.split * 200, f = mask(who, S.hard);
        ctx.save();
        ctx.translate(Math.round(off), 0);
        ctx.beginPath();
        if (side < 0) [[-220, 0], [EDGE[0] - 1, 0], [EDGE[1] - 1, 180], [-220, 180]].forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b)));
        else [[EDGE[0] + 1, 0], [540, 0], [540, 180], [EDGE[1] + 1, 180]].forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b)));
        ctx.closePath();
        ctx.clip();
        ctx.fillStyle = side < 0 ? '#22382e' : '#1b2f33';
        ctx.fillRect(-220, 0, 760, 180);
        for (let i = 0; i < 26; i++) {
          // (streaks, going by behind him)
          const y = Math.floor(hash2(i, 7 + side) * 180), len = 30 + hash2(i, 3) * 90, v = 260 + hash2(i, 5) * 320, u = ((film.t * v + hash2(i, 9) * 520) % 520) - 100;
          ctx.fillStyle = i % 3 ? (side < 0 ? '#2e4c3a' : '#264248') : side < 0 ? '#4a7050' : '#3c626a';
          ctx.fillRect(Math.round(side < 0 ? 340 - u : u), y, Math.round(len), i % 4 ? 1 : 2);
        }
        ctx.drawImage(f.canvas, Math.round(x - side * S.near * 5 - f.ox), Math.round(94 - f.oy));
        ctx.restore();
      };
      const shot4 = {
        w: 640, h: 360, cam0: { x: 320, y: 180 },
        layers: [
          { screen: true, image: () => keep('dark', () => { const c = canvas(640, 360); c.g.fillStyle = '#0c1512'; c.g.fillRect(0, 0, 640, 360); return c; }) },
          { depth: 1, px: 2, w: 320, h: 180, draw: (ctx) => {
            half(ctx, -1, 74, 'one');
            half(ctx, 1, 246, 'two');
            if (S.split < 0.02) {
              ctx.fillStyle = '#f4f6e8';
              for (let y = 0; y < 180; y++) ctx.fillRect(Math.round(lerp(EDGE[0], EDGE[1], y / 180)) - 1, y, 2, 1);
            }
          } },
        ],
      };

      // --- 5: her ----------------------------------------------------------------------------------------------------------------------------------

      const shot5 = {
        w: W2 * 2, h: H2 * 2, cam0: { x: 400, y: 196 },
        layers: [
          { depth: 0.3, px: 2, ox: -330, oy: -172, image: behindHer },
          { depth: 0.45, blend: 'lighter', w: 900, h: 420, ox: -40, oy: -10, draw: (ctx) => beams(ctx, [[330, 110, 7], [120, 60, 3], [620, 46, 9]], 0.22) },
          { depth: 0.8, draw: (ctx) => motes.draw(ctx) },
          { depth: 1, px: 2, w: W2, h: H2, draw: (ctx) => {
            // (ellia, further down behind that arm: only she moves)
            const pose = her({ hide: S.hide });
            PF.draw(ctx, 168, 74, pose, MID);
          } },
          { depth: 1.5, px: 2, w: W2 + 80, h: H2 + 40, ox: -80, oy: -20, draw: (ctx) => {
            for (const [who, x, y, to] of [['one', 82, 122, 1], ['two', 402, 112, -1]]) {
              const f = looming(who);
              ctx.drawImage(f.canvas, Math.round(x + to * S.close * 9 - f.ox), Math.round(y + Math.sin(film.t * 1.3 + x) * 1.4 - f.oy));
            }
          } },
          { screen: true, blend: 'multiply', image: corners },
          { screen: true, blend: 'lighter', alpha: 0.26, image: bloom },
        ],
        update: (dt) => dust(dt, 840, 260),
      };
      const shot5b = {
        w: 720, h: 420, cam0: { x: 340, y: 196 },
        layers: [
          { depth: 0.3, px: 2, ox: -760, oy: -230, image: behindHer },
          { depth: 0.45, blend: 'lighter', w: 900, h: 420, ox: -140, oy: -10, draw: (ctx) => beams(ctx, [[330, 110, 7], [120, 60, 3], [620, 46, 9]], 0.22) },
          { depth: 0.8, draw: (ctx) => motes.draw(ctx) },
          { depth: 1, px: 2, w: 360, h: 210, draw: (ctx) => PF.draw(ctx, 166, 102, her({ hide: 6 }), CLOSE) },
          { screen: true, blend: 'multiply', image: corners },
          { screen: true, blend: 'lighter', alpha: 0.26, image: bloom },
        ],
        update: (dt) => dust(dt, 720, 260),
      };

      // --- how it goes ---------------------------------------------------------------------------------------------------------------------------------

      /** She looks at the other one, quick: her head goes round. */
      const lookTo = (to, sec = 0.2) => {
        film.sound('clothShift', { volume: 0.4 });
        return tw({ look: to }, sec, Ease.inOutQuad);
      };

      return {
        *play() {
          Object.assign(S, {
            run: 1, phase: 0, speed: 1.75, gone: 0, side: 0, hop: 0, turn: 0, startle: 0, breath: 0, flat: 0, eyes: 'open', brow: brows('serious'), lines: false, sweat: false,
            x: -60, jolt: 0, far: true, close: 0, peek: 0, stepIn: false, look: 0, little: -1, gasp: false, breath2: 0, hide: 0, split: 1, hard: 0, near: 0,
          });
          film.prepare(first);
          yield film.ready();
          film.clock();
          film.drift = 2.4;
          g.audio.ambient(true, 'forest');

          // 1: away, as fast as you can go
          film.cut(shot1);
          film.fadeTo(0, 0.35);
          film.move({ zoom: 1.06 }, 2.2, Ease.inOutSine);
          yield 0.75;
          tw({ turn: -0.75 }, 0.16); // (a look back)
          yield 0.55;
          tw({ turn: 0 }, 0.16);
          yield 0.6;
          // ...what was that?
          film.sound('commotion', { group: 'noise' });
          yield 0.14;
          S.eyes = 'wide';
          S.lines = true;
          browsTo('startle', 0.06);
          film.sound('startle', { volume: 0.7 });
          film.sound('grassScrape');
          film.shake(0.35);
          S.run = 0;
          tw({ speed: 0 }, 0.5, Ease.outQuad);
          tw({ startle: 0.68 }, 0.09, Ease.outQuad);
          const jump = tw({ hop: 1 }, 0.11, Ease.outQuad);
          for (let i = 0; i < 22; i++) bits.add({ x: W1 + (Math.random() - 0.5) * 220, y: 358, vx: (Math.random() - 0.5) * 300, vy: -90 - Math.random() * 170, ay: 420, life: 0.7 + Math.random() * 0.3, size: 2 + Math.round(Math.random()), color: ['#7fbc4c', '#c9e680', '#a48c54'][i % 3], alpha: 0.95, fadeIn: 0.02 });
          yield () => jump.done;
          tw({ hop: 0 }, 0.12, Ease.inQuad);
          yield 0.24;
          S.sweat = true;
          tw({ startle: 0 }, 0.35);
          yield 0.4;
          S.lines = false;
          S.eyes = 'open';
          browsTo('raiseL', 0.25);
          tw({ turn: 1 }, 0.22);
          film.move({ zoom: 1.4, y: 178 }, 0.9, Ease.inOutSine);
          yield 0.62;
          browsTo('serious', 0.18);
          S.eyes = 'serious';
          yield 0.5;

          // 2: behind a tree, quick
          bits.list = [];
          Object.assign(S, { sweat: false, run: 1, phase: 1, turn: 0.5, x: -40, eyes: 'open', brow: brows('serious'), flat: 0 });
          film.sound('bushRustle');
          film.cut(shot2);
          film.cam.x = 352;
          const dash = tw({ x: 150 }, 0.3, Ease.outQuad);
          yield () => dash.done;
          Object.assign(S, { run: 0, flat: 1, jolt: 2, turn: 0 });
          film.sound('grassLand');
          film.shake(0.22);
          for (let i = 0; i < 12; i++) bits.add({ x: i % 2 ? 160 + Math.random() * 50 : 392 + Math.random() * 56, y: 50 + Math.random() * 30, vx: -20 + Math.random() * 30, vy: 40 + Math.random() * 50, wob: 30, life: 2.6, size: 3, color: ['#8ec85a', '#5ea04a', '#e0c050'][i % 3], alpha: 0.95 });
          yield 0.22;
          S.eyes = 'shut';
          browsTo('calm', 0.2);
          film.sound('breath');
          tw({ breath: 1 }, 0.3);
          yield 0.42;
          tw({ breath: 0 }, 0.35);
          yield 0.3;
          S.eyes = 'open';
          yield 0.25;
          film.sound('commotion', { group: 'noise', near: true, volume: 0.8 });
          tw({ turn: 0.5 }, 0.12);
          browsTo('raiseR', 0.2);
          yield 0.4;
          // (round you go: as far as it takes)
          film.sound('clothShift');
          tw({ x: 184, flat: 0.5 }, 0.8, Ease.inOutSine);
          tw({ turn: 1 }, 0.3);
          film.move({ x: 432, zoom: 1.12 }, 1.5, Ease.inOutSine);
          tw({ close: 0.4 }, 2);
          yield 1.05;
          browsTo('knit', 0.2);
          S.eyes = 'serious';
          yield 0.6;

          // 3: and there they are
          Object.assign(S, { close: 0, peek: 0, look: -1, little: -1 });
          film.sound('standoff', { group: 'bed', dur: 40, volume: 0.8 });
          film.cut(shot3);
          film.cam.zoom = 1.02;
          tw({ peek: 1 }, 0.7, Ease.outCubic);
          film.move({ zoom: 1.34, x: 500, y: 200 }, 4.6, Ease.inOutSine);
          yield 0.95;
          lookTo(1);
          yield 0.7;
          for (let i = 0; i < 2; i++) {
            // (a step in, the both of them)
            S.stepIn = true;
            film.sound('grassStep', { pitch: 0.8 });
            tw({ close: 0.5 + i * 0.5 }, 0.42, Ease.inOutQuad);
            yield 0.24;
            S.stepIn = false;
            film.sound('grassStep', { pitch: 0.74 });
            yield 0.32;
            lookTo(i ? 1 : -1);
            yield 0.44;
          }
          yield 0.35;

          // 4: them
          film.sound('swish');
          film.sound('dread', { volume: 0.8 });
          film.cut(shot4);
          const shut = tw({ split: 0 }, 0.18, Ease.outCubic);
          tw({ near: 1 }, 1.8, Ease.linear);
          yield () => shut.done;
          film.shake(0.2);
          yield 0.42;
          S.hard = 1;
          yield 0.42;
          S.hard = 2;
          yield 0.6;

          // 5: her, and her sister
          Object.assign(S, { look: -1, little: -1, close: 0, hide: 0 });
          film.cut(shot5);
          film.move({ zoom: 1.08 }, 3.9, Ease.inOutSine);
          tw({ close: 1 }, 3.6, Ease.linear);
          tw({ breath2: 1 }, 0.5);
          yield 0.85;
          lookTo(1);
          yield 0.3;
          S.little = 1;
          S.gasp = true;
          film.sound('gasp', { pitch: 1.4, volume: 0.6 });
          tw({ hide: 1 }, 0.16, Ease.outQuad);
          tw({ breath2: 0 }, 0.4);
          yield 0.75;
          lookTo(-1);
          S.gasp = false;
          tw({ breath2: 1 }, 0.4);
          yield 0.35;
          S.little = -1;
          yield 0.75;
          // (closer)
          S.look = -1;
          film.cut(shot5b);
          film.move({ zoom: 1.12 }, 2.7, Ease.inOutSine);
          film.sound('heartbeat', { group: 'heart', volume: 0.7 });
          yield 0.62;
          lookTo(1, 0.16);
          yield 0.78;
          lookTo(-1, 0.16);
          tw({ breath2: 0 }, 0.4);
          yield 0.6;
          lookTo(1, 0.14);
          yield 0.7;

          // 6: right, then
          Object.assign(S, { far: false, run: 0, flat: 0.5, x: 184, turn: 1, eyes: 'wide', brow: brows('up'), close: 0.6, breath: 0, startle: 0, jolt: 0 });
          film.cut(shot2);
          film.cam.x = 392;
          film.cam.y = 138;
          film.cam.zoom = 1.5;
          film.move({ zoom: 1.72 }, 2.2, Ease.inOutSine);
          yield 0.55;
          S.eyes = 'shut';
          yield 0.11;
          S.eyes = 'serious';
          browsTo('knit', 0.16);
          film.sound('clothShift');
          yield 0.85;
          const out = film.fadeTo(1, 0.5);
          yield () => out.done;
          yield 0.15;
        },
        exit() {
          kept.clear();
          PF.clear();
          SF.clear();
          HF.clear();
        },
      };
    },
  };
})(window.NT);
