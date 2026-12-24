/*
 * The black fog that comes down on the greenever forest (js/game/play/dark-forest.js puts it together): great soft heaps of
 * it, black, with a bit of violet along whichever side of them there's still any light on. It's all noise (field): how thick
 * it is at each px - thin, and it's only dots of it; thick, and there's no seeing through it - lit by which way it gets thinner.
 *
 *   puff(size, dir, n)   one ragged heap of it, size px across (SIZES), lit from one of 16 ways (dir: 0 from the right, 4 from
 *                        below, 8 from the left, 12 from above); n: which (there are VARIETY of each). They're what the edge
 *                        of the clear patch round you is made of, so they're lit from the middle of it
 *   bank(which)          a bank of it lying on the ground, the forest's TILE wide (it wraps), wisps along the top of it, and as
 *                        solid as it gets at the bottom (BANKS: 'far' and 'mid' in among the trees - greyer, so what's in front
 *                        of them shows up against them - and 'near', over your feet)
 *   roof()               ...and one the other way up, coming down through the leaves
 *   wisps()              rags of it going by on their own, with nothing in between them (it wraps)
 *   smother()            fog and nothing else: what's past the edge of all that (it wraps)
 *
 * All of it's made once, the first time it's asked for: jobs() is the lot, one thing at a time, to do ahead of time.
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer, Utils } = NT;
  const TAU = Math.PI * 2;
  const TILE = NT.ForestArt.TILE;
  const C = (h) => Color.toInt(h);

  // black to as light as it ever gets
  const BLACK = ['#030206', '#07050c', '#0c0913', '#130f1d', '#1c1629', '#281f38', '#3a2f4e'].map(C);
  const GREY = ['#110e1a', '#191426', '#221b32', '#2c2440', '#382e50', '#473b62', '#5b4d78'].map(C);
  const FAR = ['#1a1528', '#221c34', '#2b2440', '#352c4e', '#41375e', '#50456f', '#625684'].map(C);

  const SIZES = [72, 124];
  const WAYS = 16, VARIETY = 3;
  const BANKS = {
    far: { h: 100, seed: 5, tones: FAR, cells: 15, tall: 26, lumpy: 1.5, light: 3 },
    mid: { h: 160, seed: 17, tones: GREY, cells: 13, tall: 38, lumpy: 1.35, light: 4 },
    near: { h: 130, seed: 29, tones: BLACK, cells: 14, tall: 32, lumpy: 1.4, light: 4 },
  };

  const kept = new Map();
  function keep(key, make) {
    let c = kept.get(key);
    if (!c) kept.set(key, (c = make()));
    return c;
  }

  const smooth = (t) => t * t * (3 - 2 * t);

  /**
   * How thick it is, a number (0-1) for every px of w by h: noise on noise, coming round again every w px. cells: lumps across it;
   * tall: px a lump's high; puffy: 0 (drifting) to 1 (billowing: every lump of it with a round top and a crease either side).
   */
  function field(w, h, { cells, tall, seed, octaves = 5, puffy = 0.5 }) {
    const out = new Float32Array(w * h), rng = new Utils.Random(seed);
    let amp = 1, total = 0;
    for (let o = 0; o < octaves; o++) {
      const nx = cells << o, high = tall / (1 << o), ny = Math.ceil(h / high) + 2, at = new Float32Array(nx * ny);
      for (let i = 0; i < at.length; i++) at[i] = rng.next();
      const shift = rng.next();
      const x0 = new Int32Array(w), x1 = new Int32Array(w), fx = new Float32Array(w);
      for (let x = 0; x < w; x++) {
        const f = (x / w) * nx, i = Math.floor(f);
        x0[x] = i % nx;
        x1[x] = (i + 1) % nx;
        fx[x] = smooth(f - i);
      }
      for (let y = 0; y < h; y++) {
        const f = y / high + shift, i = Math.min(ny - 2, Math.floor(f)), v = smooth(Math.min(1, f - i)), a = i * nx, b = a + nx, row = y * w;
        for (let x = 0; x < w; x++) {
          const u = fx[x], top = at[a + x0[x]] * (1 - u) + at[a + x1[x]] * u, low = at[b + x0[x]] * (1 - u) + at[b + x1[x]] * u;
          const n = top * (1 - v) + low * v;
          out[row + x] += amp * (n * (1 - puffy) + (1 - Math.abs(n * 2 - 1)) * puffy);
        }
      }
      total += amp;
      amp *= 0.52;
    }
    for (let i = 0; i < out.length; i++) out[i] /= total;
    return out;
  }

  /** The same in a square, every layer of it turned a bit further round (so there's no telling it's on a grid). */
  function patch(size, { lump, seed, octaves = 4, puffy = 0.75 }) {
    const out = new Float32Array(size * size);
    let amp = 1, total = 0;
    for (let o = 0; o < octaves; o++) {
      const a = 0.6 + o * 1.1, c = Math.cos(a) / (lump / (1 << o)), s = Math.sin(a) / (lump / (1 << o));
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const u = x * c - y * s + 500, v = x * s + y * c + 500, i = Math.floor(u), j = Math.floor(v), fu = smooth(u - i), fv = smooth(v - j);
          const at = (p, q) => Utils.hash2(p + o * 71, q + seed * 13);
          const n = (at(i, j) * (1 - fu) + at(i + 1, j) * fu) * (1 - fv) + (at(i, j + 1) * (1 - fu) + at(i + 1, j + 1) * fu) * fv;
          out[y * size + x] += amp * (n * (1 - puffy) + (1 - Math.abs(n * 2 - 1)) * puffy);
        }
      }
      total += amp;
      amp *= 0.52;
    }
    for (let i = 0; i < out.length; i++) out[i] /= total;
    return out;
  }

  /**
   * That, painted: D is how thick it is (under 0: not there at all; from 1 up: solid) and it's lit from (lx, ly), light px of
   * it at a time. tones: dark to light. deep(x, y): how dark it's gone there anyway (0-1: 1 is black). wrap: does it come round again?
   */
  function paint(buf, D, { tones, lx, ly, light, deep, wrap }) {
    const { w, h } = buf, top = tones.length - 1, sx = Math.round(lx * light), sy = Math.round(ly * light);
    for (let y = 0; y < h; y++) {
      const y2 = Math.max(0, Math.min(h - 1, y + sy));
      for (let x = 0; x < w; x++) {
        const d = D[y * w + x];
        if (d <= 0) continue;
        const dots = PixelBuffer.bayer(x, y);
        if (d < 1 && dots > d) continue;
        const x2 = wrap ? (x + sx + w) % w : Math.max(0, Math.min(w - 1, x + sx));
        // (thinner, toward the light: this side of it's lit)
        const lit = Math.max(0, d - D[y2 * w + x2]);
        const v = (0.16 + Math.min(1.1, lit * 1.5)) * (1 - deep(x, y));
        buf.data[y * w + x] = tones[Math.max(0, Math.min(top, Math.floor(v * top + dots * 0.9)))];
      }
    }
    return buf;
  }

  function puff(size, dir, n) {
    const way = ((dir % WAYS) + WAYS) % WAYS;
    return keep('puff' + size + ':' + way + ':' + n, () => {
      const a = (way / WAYS) * TAU, lx = Math.cos(a), ly = Math.sin(a), R = size / 2;
      const F = keep('puffs' + size + ':' + n, () => {
        // (round, more or less: ragged at the edge)
        const f = patch(size, { lump: size / 3.4, seed: 311 + n * 17 + size });
        for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) f[y * size + x] = (1 - Math.hypot(x + 0.5 - R, y + 0.5 - R) / R) * 3.4 - 0.25 + (f[y * size + x] - 0.6) * 3.6;
        return f;
      });
      // (only the side toward the light has any on it: the rest goes off into the dark behind)
      const deep = (x, y) => Math.max(0, Math.min(1, 0.5 - ((x - R) * lx + (y - R) * ly) / (R * 0.9)));
      return paint(new PixelBuffer(size, size), F, { tones: BLACK, lx, ly, light: 5, deep }).toCanvas();
    });
  }

  function bank(which) {
    return keep('bank' + which, () => {
      const B = BANKS[which], h = B.h, D = field(TILE, h, { cells: B.cells, tall: B.tall, seed: B.seed, puffy: 0.7 });
      // from nothing at the top of it to solid
      for (let y = 0; y < h; y++) for (let x = 0; x < TILE; x++) D[y * TILE + x] = (y / h) * 4.4 - 1.3 + (D[y * TILE + x] - 0.6) * 4.4 * B.lumpy;
      const buf = paint(new PixelBuffer(TILE, h), D, { tones: B.tones, lx: 0.45, ly: -0.9, light: B.light, wrap: true, deep: (x, y) => 0.8 * Math.min(1, y / (h * 0.9)) });
      for (let y = Math.round(h * 0.8); y < h; y++) for (let x = 0; x < TILE; x++) if (!buf.data[y * TILE + x]) buf.data[y * TILE + x] = B.tones[0];
      return buf.toCanvas();
    });
  }

  function roof() {
    return keep('roof', () => {
      const h = 130, D = field(TILE, h, { cells: 13, tall: 34, seed: 43, puffy: 0.7 });
      for (let y = 0; y < h; y++) for (let x = 0; x < TILE; x++) D[y * TILE + x] = (1 - y / h) * 4.4 - 1.3 + (D[y * TILE + x] - 0.6) * 6;
      return paint(new PixelBuffer(TILE, h), D, { tones: BLACK, lx: 0.3, ly: 0.95, light: 4, wrap: true, deep: (x, y) => 0.8 * Math.min(1, 1.1 - y / h) }).toCanvas();
    });
  }

  function wisps() {
    return keep('wisps', () => {
      const h = 120, D = field(TILE, h, { cells: 5, tall: 16, seed: 91, octaves: 5, puffy: 0.2 });
      for (let y = 0; y < h; y++) {
        const k = Math.sin((y / h) * Math.PI);
        for (let x = 0; x < TILE; x++) D[y * TILE + x] = Math.min(0.86, (D[y * TILE + x] - 0.5) * 4.6 * k - 0.16);
      }
      return paint(new PixelBuffer(TILE, h), D, { tones: BLACK, lx: 0.45, ly: -0.9, light: 3, wrap: true, deep: () => 0.1 }).toCanvas();
    });
  }

  const SMOTHER = { w: 640, h: 360 };
  function smother() {
    return keep('smother', () => {
      const { w, h } = SMOTHER, D = field(w, h, { cells: 5, tall: 74, seed: 71, puffy: 0.7 });
      for (let i = 0; i < D.length; i++) D[i] = 1 + D[i] * 1.6;
      return paint(new PixelBuffer(w, h), D, { tones: BLACK.slice(0, 4), lx: 0.4, ly: -0.9, light: 6, wrap: true, deep: () => 0.12 }).toCanvas();
    });
  }

  NT.GloomArt = {
    SIZES, WAYS, VARIETY, SMOTHER, BANKS, puff, bank, roof, wisps, smother,
    /** Everything there is to paint, one thing at a time: [fn, ...]. */
    jobs() {
      const out = [smother, roof, wisps].concat(Object.keys(BANKS).map((k) => () => bank(k)));
      for (const s of SIZES) for (let n = 0; n < VARIETY; n++) for (let d = 0; d < WAYS; d++) out.push(() => puff(s, d, n));
      return out;
    },
  };
})(window.NT);
