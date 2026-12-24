/*
 * The elven kingdom's green, drawn in code: the grass behind the houses, and everything growing (and stood about) in it.
 * js/game/play/kingdom-street.js puts it all in; the town itself is js/art/kingdom-town.js.
 *
 *   the grass    rows(): what's between the street's houses and the next street's, laid down in strips from the far end
 *                of it to the near (ROWS: base, the row on the screen it starts at; f, how fast it goes by; haze, how
 *                far off it is) - each a TILE wide (they wrap), its grass drawn a blade at a time (long and dark close
 *                to, short and pale far off; daisies and buttercups in drifts) and what's stood in it: hedges and
 *                fences and little front gardens at the feet of the far houses, the lane between, with its lamps; back
 *                gardens this side of that - apple trees, hay, a shed, beehives, cabbages, somebody's washing. Each is
 *                { canvas, y (its top on the screen), f, base }. verge(w, seed): long grass, some of it in seed,
 *                growing out over the edge of the cobbles wherever it comes down to the street. What's near enough to
 *                see is made of blade()s, one at a time
 *   gaps         gap(kind, w, seed): what's across the gap between two houses (GAPS: a wicket gate, a fence, a low
 *                wall with pots on it, stepping stones between bushes, a rose arch, somebody's woodpile)
 *   gardens      the pieces of the open ones along the street, near enough to have a good look at: fence(w, kind, h),
 *                fruitTree(kind, seed), hives(), sunflowers(w, seed), patch(w, kind, seed) (a bed of cabbages,
 *                carrots, pumpkins or leeks), scarecrow(), barrow(), dovecote(), pond(w), hedge(w, h), and oak(),
 *                which has a swing on it (OAK: where its bough is, and its foot; the swing's the street's: renderSwing)
 *   alive        walker(look, f): one of the elves going by in the next street, a long way off; hen(look, f)
 *                (0-1 stood, looking about; 2 pecking); duck(f)
 *
 * Light comes from up on the right. Everything's made once and kept.
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer, Utils } = NT;
  const C = (h) => Color.toInt(h);
  const { clamp, lerp, TAU } = Utils;
  const K = () => NT.KingdomArt, GA = () => NT.GateArt, FA = () => NT.ForestArt;
  const cache = new Map();
  const kept = (name, fn) => {
    let c = cache.get(name);
    if (!c) {
      c = fn();
      if (c instanceof PixelBuffer) c = c.toCanvas();
      cache.set(name, c);
    }
    return c;
  };
  const ramp = (...a) => a.map(C);
  const rim = (c) => Color.darkenInt(c, 0.45);
  const TILE = 1280;
  const HAZE = '#d8ecb4';
  const hazy = (r, k) => (k ? r.map((c) => C(Color.mix(Color.intToHex(c), HAZE, k))) : r);
  const at = (r, L) => r[clamp(Math.round(L * (r.length - 1)), 0, r.length - 1)];

  // dark to light
  const GRASS = ramp('#1d4a2e', '#2c6535', '#3f8039', '#589a3e', '#77b447', '#9ccc5a', '#c8e57e');
  const LEAF = ramp('#17402c', '#225634', '#33743b', '#4c9140', '#6fae47', '#9acc5a', '#cbe887');
  const EARTH = ramp('#33261a', '#4a3826', '#665036', '#836a48', '#a2875f');
  const HAY = ramp('#6b4d1e', '#95702c', '#bd9440', '#dcb75c', '#f3da8c');
  const PATH = ramp('#7d7460', '#9f967e', '#bfb69c', '#dcd4ba', '#f1ebd6');
  const WHITE = ramp('#7c8078', '#a4a89c', '#c9ccbf', '#e6e8dc', '#fbfcf4');
  const APPLE = ramp('#8a2222', '#c43a30', '#ee6a50');
  const PEAR = ramp('#9a8a24', '#d0be3c', '#f4ea84');
  const PINK = ramp('#8a4566', '#bd6890', '#e494b4', '#f6bfd2', '#fde4ec');
  const FLOWERS = [['#ffffff', '#ffd84a'], ['#ffe04a', '#e89a2a'], ['#ffffff', '#ffe27a'], ['#e8504a', '#3a1a1a'], ['#b88af0', '#fff0a0'], ['#7ab0ff', '#ffffff']].map((p) => p.map(C));

  // --- the grass itself ------------------------------------------------------------------------------

  /** Smooth noise that comes round to where it started (0-1): across a TILE, no join. */
  function round2(x, y, sx, sy, seed) {
    const n = FA().noise2, w = clamp((x - (TILE - 96)) / 96, 0, 1), k = w * w * (3 - 2 * w);
    const a = n(x * sx, y * sy, seed);
    return k ? lerp(a, n((x - TILE) * sx, y * sy, seed), k) : a;
  }

  /**
   * One blade of grass, near enough to see: up from (x, y), len tall, bending over to one side toward its tip (lean, -1
   * to 1); dark at the root, lit at the tip (L: how light it is); the longer ones thicker at the bottom, and the dark
   * between it and the next one down its left side.
   */
  function blade(px, x, y, len, lean, R, L) {
    for (let q = 0; q < len; q++) {
      const t = q / Math.max(1, len - 1), X = Math.round(x + lean * t * t * len * 0.6);
      if (t < 0.6) px(X - 1, y - q, at(R, L - 0.3));
      if (len > 7 && t < 0.35) px(X + 1, y - q, at(R, L - 0.05 + t * 0.3));
      px(X, y - q, at(R, L - 0.12 + t * 0.44));
    }
  }

  /**
   * Grass, from row y0 of b down to y1 (px(x, y, c) puts a pixel down): the ground of it first, in long and short
   * patches, then blade by blade, back to front - the ones along the top standing up over whatever's behind. o: R (its
   * colours), near (0, a long way off - 1, right here), seed, w (how wide), smooth (how far across the noise goes: a
   * TILE's wraps), thin (fewer blades)
   */
  function grass(px, y0, y1, o) {
    const { R, near, seed } = o, w = o.w || TILE, rng = new Utils.Random(seed * 77 + 5);
    const noise = o.w ? (x, y, sx, sy, s) => FA().noise2(x * sx, y * sy, s) : round2;
    const tone = (x, y) => 0.47 + (noise(x, y, 0.014, 0.06, seed) - 0.5) * 0.42 + (noise(x, y, 0.075, 0.16, seed + 1) - 0.5) * 0.24;
    const grain = 2 + Math.round(near * 2);
    for (let y = y0; y < y1; y++) for (let x = 0; x < w; x++) {
      // (the light goes from one colour to the next in little upright strokes, not a mesh)
      const t = clamp(tone(x, y), 0, 1) * (R.length - 1), k = Math.floor(t);
      px(x, y, R[Math.min(R.length - 1, t - k > Utils.hash2(x, Math.floor((y + Utils.hash2(x, seed) * grain) / grain)) ? k + 1 : k)]);
    }
    // the blades: a row of them at a time, each over the last
    const step = near > 0.55 ? 2 : 1, tall = 1.6 + near * 4.4;
    for (let y = y0; y < y1 + 1; y += step) {
      const n = Math.round(w * (0.16 + near * 0.1) * (o.thin || 1));
      for (let i = 0; i < n; i++) {
        const x = rng.int(0, w - 1), L = tone(x, y) + rng.range(-0.2, 0.2), len = Math.max(1, Math.round(tall * rng.range(0.45, 1.1) * (0.7 + noise(x, y, 0.05, 0.1, seed + 2) * 0.7)));
        if (near > 0.4) blade(px, x, y, len + 1, rng.range(-0.8, 0.8), R, L);
        else for (let q = 0; q < len; q++) px(x, y - q, at(R, L + (q / len) * 0.26 - 0.06));
      }
    }
  }

  /** A tuft of it: longer blades, fanned out from one spot, the dark ones at the back. */
  function tuft(px, cx, F, r, h, R, rng) {
    const n = Math.round(r * 1.7);
    for (const back of [true, false]) for (let i = 0; i < n; i++) {
      const u = ((i + rng.range(0.1, 0.9)) / n) * 2 - 1, len = Math.max(3, Math.round(h * (1 - u * u * 0.4) * rng.range(0.7, 1.05) * (back ? 1 : 0.74)));
      blade(px, Math.round(cx + u * r * 0.6), Math.round(F), len, clamp(u * 1.1 + rng.range(-0.2, 0.2), -1, 1), R, (back ? 0.32 : 0.5) + (u + 1) * 0.07);
    }
  }

  /** A drift of flowers over (cx, y), rx by ry: near enough and each one's four petals round a middle; further off, a speck. */
  function drift(px, cx, y, rx, ry, n, kind, near, k, rng) {
    const [petal, eye] = hazy(FLOWERS[kind % FLOWERS.length], k * 0.8), stem = hazy(GRASS, k)[2];
    const list = [];
    for (let i = 0; i < n; i++) {
      const a = rng.range(0, TAU), d = Math.sqrt(rng.next());
      list.push([Math.round(cx + Math.cos(a) * d * rx), Math.round(y + Math.sin(a) * d * ry)]);
    }
    list.sort((p, q) => p[1] - q[1]);
    for (const [x, yy] of list) {
      const up = Math.round(1 + near * rng.range(2, 5));
      for (let q = 0; q < up; q++) px(x, yy - q, stem);
      if (near > 0.7) {
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) px(x + dx, yy - up + dy, petal);
        px(x, yy - up, eye);
      } else {
        px(x, yy - up, petal);
        if (near > 0.35) px(x + 1, yy - up, rng.chance(0.5) ? petal : eye);
      }
    }
  }

  // --- what's stood in it ------------------------------------------------------------------------------

  /** The colours of everything, k off in the haze. */
  const pals = new Map();
  function pal(k) {
    let p = pals.get(k);
    if (!p) {
      const A = K();
      p = {
        k, grass: hazy(GRASS, k), leaf: hazy(LEAF, k), wood: hazy(A.TIMBER, k), hay: hazy(HAY, k), earth: hazy(EARTH, k), path: hazy(PATH, k), white: hazy(WHITE, k),
        stone: hazy(GA().STONE, k), iron: hazy(GA().IRON, k), gold: hazy(GA().GOLD, k), apple: hazy(APPLE, k), pear: hazy(PEAR, k), pink: hazy(PINK, k), lit: hazy(A.LIT, k * 0.4),
        petals: hazy(A.PETALS, k * 0.7), cloths: A.CLOTHS.map((r) => hazy(r, k)), canvas: hazy(A.CANVAS, k), roofs: A.ROOFS.map((r) => hazy(r, k)), bark: hazy(ramp('#2a1f18', '#46342a', '#66503c', '#8a7052'), k),
      };
      pals.set(k, p);
    }
    return p;
  }

  /** Shade on the grass, under something w wide stood at (cx, F). */
  function under(px, cx, F, w, P) {
    for (let x = Math.round(cx - w / 2); x < cx + w / 2; x++) {
      px(x, F, P.grass[0]);
      if (Math.abs(x - cx) < w * 0.36) px(x, F + 1, P.grass[1]);
    }
  }

  /** Leaves in a clump, cut off flat along F. */
  function leaves(px, cx, cy, rx, ry, R, rng, F, o = {}) {
    const n = Math.round(rx * ry * (o.n || 1.5)), list = [];
    for (let i = 0; i < n; i++) {
      const a = rng.range(0, TAU), r = Math.sqrt(rng.next()) * 1.03, nx = Math.cos(a) * r, ny = Math.sin(a) * r;
      list.push([Math.floor(cx + nx * rx), Math.floor(cy + ny * ry), 0.46 - ny * 0.36 + nx * 0.17 + rng.range(-0.15, 0.15) + (o.lit || 0)]);
    }
    list.sort((p, q) => p[2] - q[2]);
    for (const [x, y, L] of list) {
      if (y > F) continue;
      const c = at(R, L);
      px(x, y, c);
      px(x + 1, y, c);
      if (y < F) px(x, y + 1, c);
    }
  }

  function bush(px, cx, F, r, P, rng, bloom) {
    under(px, cx, F, r * 2.3, P);
    leaves(px, cx - r * 0.45, F - r * 0.5, r * 0.75, r * 0.6, P.leaf, rng, F);
    leaves(px, cx + r * 0.4, F - r * 0.62, r * 0.8, r * 0.7, P.leaf, rng, F, { lit: 0.05 });
    if (bloom !== undefined) for (let i = 0; i < r * 1.1; i++) px(Math.round(cx + rng.range(-r, r)), Math.round(F - rng.range(1, r * 1.05)), P.petals[bloom]);
  }

  /** A clipped hedge, w long from x0, h tall: square, its top in the light. */
  function hedgeRow(px, x0, w, F, h, P, rng) {
    for (let y = F - h; y <= F; y++) for (let x = x0; x < x0 + w; x++) {
      const e = Math.min(x - x0, x0 + w - 1 - x), d = y - (F - h);
      if (e + d < 2) continue;
      let L = 0.46 + (d < 2 ? 0.24 : 0) - (d / h) * 0.22 + ((x - x0) / w) * 0.06 + (Utils.hash2(x, y + x0) - 0.5) * 0.3;
      if (e === 0) L -= 0.12;
      px(x, y, at(P.leaf, L));
    }
    for (let x = x0 + 1; x < x0 + w - 1; x++) if (rng.chance(0.35)) px(x, F - h - 1, P.leaf[5]);
    for (let x = x0; x < x0 + w; x++) px(x, F + 1, P.grass[1]);
  }

  /** A fence, w long from x0, h tall: 'picket' (painted, points along the top), 'rail' (posts, two bars) or 'wattle' (woven). */
  function fenceRow(px, x0, w, F, h, kind, P) {
    if (kind === 'picket') {
      const R = P.white;
      for (const ry of [F - Math.round(h * 0.68), F - Math.round(h * 0.24)]) for (let x = x0; x < x0 + w; x++) px(x, ry, R[1]);
      const wide = h > 11 ? 3 : 2, gap = h > 11 ? 5 : 3;
      for (let x = x0; x + wide <= x0 + w; x += gap) for (let q = 0; q <= h; q++) for (let s = 0; s < wide; s++) {
        if (q === h && wide === 3 && s !== 1) continue; // (the point)
        px(x + s, F - q, R[s === wide - 1 ? 4 : s === 0 ? 2 : 3]);
      }
    } else if (kind === 'rail') {
      const R = P.wood;
      for (const ry of [F - Math.round(h * 0.82), F - Math.round(h * 0.4)]) for (let x = x0; x < x0 + w; x++) {
        px(x, ry, R[5]);
        px(x, ry + 1, R[2]);
      }
      const n = Math.max(1, Math.round(w / 15));
      for (let i = 0; i <= n; i++) for (let q = 0; q <= h; q++) for (let s = 0; s < 2; s++) px(x0 + Math.round((i * (w - 2)) / n) + s, F - q, R[s ? 5 : 3]);
    } else {
      const R = P.hay;
      for (let y = F - h; y <= F; y++) for (let x = x0; x < x0 + w; x++) {
        const over = (Math.floor((x - x0) / 4) + ((y - F + h) >> 1)) % 2;
        px(x, y, P.wood[(x - x0) % 8 === 0 ? 2 : over ? 5 : 3]);
        if (over && (y - F + h) % 2 === 0) px(x, y, R[1]);
      }
      for (let x = x0; x < x0 + w; x += 8) px(x, F - h - 1, P.wood[4]);
    }
    for (let x = x0; x < x0 + w; x++) if (Utils.hash2(x, x0) > 0.35) px(x, F, P.grass[2 + (x % 3)]); // (grass round the feet of it)
  }

  /** A tree, its crown r across the middle: 'apple', 'pear', 'blossom' or 'green'. */
  function orchard(px, cx, F, r, kind, P, rng) {
    const th = Math.round(r * 1.05), half = Math.max(1, r * 0.13);
    under(px, cx, F, r * 1.9, P);
    for (let q = 0; q < th + r * 0.5; q++) for (let x = Math.round(cx - half - (q < 2 ? 1 : 0)); x < Math.round(cx + half + (q < 2 ? 1 : 0)); x++) px(x, F - q, P.bark[x >= cx ? 3 : 1]);
    for (const s of [-1, 1]) for (let q = 0; q < r * 0.6; q++) px(Math.round(cx + s * q), Math.round(F - th + 1 - q * 0.7), P.bark[s > 0 ? 2 : 1]);
    const R = kind === 'blossom' ? P.pink : P.leaf, cy = F - th - r * 0.6;
    leaves(px, cx - r * 0.42, cy + r * 0.2, r * 0.62, r * 0.5, R, rng, F - th * 0.55);
    leaves(px, cx + r * 0.42, cy + r * 0.14, r * 0.62, r * 0.52, R, rng, F - th * 0.55, { lit: 0.05 });
    leaves(px, cx, cy - r * 0.22, r * 0.74, r * 0.58, R, rng, F - th * 0.55, { lit: 0.07 });
    if (kind === 'apple' || kind === 'pear') {
      const A = kind === 'apple' ? P.apple : P.pear;
      for (let i = 0; i < r * 0.9; i++) {
        const a = rng.range(0, TAU), d = Math.sqrt(rng.next()) * 0.86, x = Math.round(cx + Math.cos(a) * d * r), y = Math.round(cy + Math.sin(a) * d * r * 0.7);
        px(x, y, A[1]);
        if (r > 9) px(x + 1, y, A[2]);
        if (r > 13) {
          px(x, y + 1, A[0]);
          px(x + 1, y + 1, A[1]);
        }
      }
      for (let i = 0; i < 3; i++) px(Math.round(cx + rng.range(-r, r)), F + 1, A[1]);
    } else if (kind === 'blossom') for (let i = 0; i < r; i++) px(Math.round(cx + rng.range(-r * 1.2, r * 1.2)), F + rng.int(0, 2), P.pink[3]);
  }

  /** Hay, stacked: a rounded cone of it. */
  function haystack(px, cx, F, w, h, P, rng) {
    under(px, cx, F, w * 1.1, P);
    for (let y = F - h; y <= F; y++) {
      const t = (y - (F - h)) / h, hw = (w / 2) * Math.pow(t, 0.55);
      for (let x = Math.round(cx - hw); x < Math.round(cx + hw); x++) px(x, y, at(P.hay, 0.3 + ((x - cx + hw) / (2 * hw + 0.01)) * 0.45 + (Utils.hash2(x, Math.floor((y + x * 2) / 3)) - 0.5) * 0.4 - (t > 0.9 ? 0.2 : 0)));
    }
    for (let q = 0; q < 3; q++) px(cx, F - h - q, P.wood[3]);
    for (let i = 0; i < w * 0.4; i++) px(Math.round(cx + rng.range(-w * 0.7, w * 0.7)), F + rng.int(0, 1), P.hay[3]);
  }

  /** A shed, w wide: planks, a mossy roof, a door ajar, a little window. */
  function shed(px, cx, F, w, h, P, rng) {
    const x0 = Math.round(cx - w / 2), R = P.roofs[3], rh = Math.round(w * 0.36);
    under(px, cx, F, w + 4, P);
    for (let y = F - h; y <= F; y++) for (let x = x0; x < x0 + w; x++) px(x, y, P.wood[(x - x0) % 4 === 0 ? 2 : Utils.hash2(x >> 2, y >> 3) > 0.7 ? 5 : 4]);
    const dx = x0 + Math.round(w * 0.2);
    for (let y = F - Math.round(h * 0.75); y <= F; y++) for (let x = dx; x < dx + Math.round(w * 0.26); x++) px(x, y, P.wood[x === dx ? 0 : 1]);
    const wx = x0 + Math.round(w * 0.62);
    for (let y = F - Math.round(h * 0.7); y < F - Math.round(h * 0.35); y++) for (let x = wx; x < wx + Math.round(w * 0.24); x++) px(x, y, P.lit[(x === wx + Math.round(w * 0.12)) ? 1 : 2]);
    for (let y = F - h - rh; y <= F - h + 1; y++) {
      const t = (y - (F - h - rh)) / (rh + 1), hw = (w / 2 + 2) * t;
      for (let x = Math.floor(cx - hw); x <= Math.ceil(cx + hw); x++) px(x, y, rng.chance(0.24) ? P.leaf[3 + (x % 2)] : at(R, 0.32 + ((x - cx + hw) / (2 * hw + 0.01)) * 0.4 - ((F - y) % 3 === 0 ? 0.14 : 0)));
    }
  }

  /** A straw beehive on its stand. */
  function hive(px, cx, F, s, P) {
    const h = Math.round(7 * s), w = Math.round(8 * s), leg = Math.round(3 * s);
    for (let q = 0; q < leg; q++) for (const x of [cx - Math.round(w * 0.36), cx + Math.round(w * 0.3)]) px(x, F - q, P.wood[3]);
    for (let x = Math.round(cx - w * 0.6); x < cx + w * 0.6; x++) px(x, F - leg, P.wood[5]);
    for (let y = F - leg - h; y < F - leg; y++) {
      const t = (y - (F - leg - h)) / h, hw = (w / 2) * Math.sqrt(Math.min(1, t * 1.5 + 0.12));
      for (let x = Math.round(cx - hw); x < Math.round(cx + hw); x++) px(x, y, at(P.hay, 0.36 + ((x - cx + hw) / (2 * hw)) * 0.5 - ((F - y) % 2 ? 0 : 0.2)));
    }
    px(cx, F - leg - 1, P.wood[0]);
    px(cx - 1, F - leg - 1, P.wood[0]);
  }

  /** Somebody's washing, on a line between two posts, w long. */
  function washing(px, x0, w, F, h, P, rng) {
    for (const x of [x0, x0 + w]) for (let q = 0; q <= h; q++) {
      px(x, F - q, P.wood[4]);
      px(x + 1, F - q, P.wood[2]);
    }
    const sag = (x) => F - h + 1 + Math.round(Math.sin(((x - x0) / w) * Math.PI) * 2);
    for (let x = x0 + 1; x < x0 + w; x++) px(x, sag(x), P.canvas[1]);
    for (let x = x0 + 4; x < x0 + w - 7;) {
      const cw = rng.int(Math.round(h * 0.3), Math.round(h * 0.6)), ch = rng.int(Math.round(h * 0.34), Math.round(h * 0.62)), R = rng.chance(0.45) ? P.canvas : P.cloths[rng.int(0, 4)];
      for (let q = 0; q < cw; q++) for (let j = 1; j <= ch; j++) px(x + q, sag(x + q) + j + (j === ch && q % 3 === 0 ? 1 : 0), R[clamp(1 + (q > cw * 0.55 ? 1 : 0) + (q % 4 === 1 ? 1 : 0), 0, R.length - 1)]);
      x += cw + rng.int(2, 4);
    }
  }

  /** Sunflowers, n of them from x0, up to h tall: their faces to the light. */
  function sunflower(px, x, F, h, P) {
    for (let q = 0; q < h; q++) {
      px(x, F - q, P.leaf[3]);
      if (q % 4 === 2) px(x + ((q >> 2) % 2 ? 1 : -1), F - q, P.leaf[4]);
      if (h > 14 && q % 4 === 3) px(x + ((q >> 2) % 2 ? 2 : -2), F - q, P.leaf[5]);
    }
    const y = F - h;
    if (h > 14) {
      for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2], [-1, -1], [1, -1], [-1, 1], [1, 1], [-2, -1], [2, -1], [-2, 1], [2, 1], [-1, -2], [1, -2], [-1, 2], [1, 2]]) px(x + dx, y + dy, P.petals[2]);
      for (const [dx, dy] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) px(x + dx, y + dy, P.wood[2]);
    } else {
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, -1], [-1, -1]]) px(x + dx, y + dy, P.petals[2]);
      px(x, y, P.wood[2]);
    }
  }

  /** A bed dug in the grass, w long from x0, and a row of something growing in it: 'cabbage', 'carrot', 'pumpkin' or 'leek'. s: how big. */
  function bed(px, x0, w, F, kind, s, P, rng) {
    const d = Math.max(2, Math.round(4 * s));
    for (let y = F - d + 1; y <= F + 1; y++) for (let x = x0 + (y === F - d + 1 ? 1 : 0); x < x0 + w - (y === F + 1 ? 1 : 0); x++) px(x, y, at(P.earth, 0.36 + (Utils.hash2(x, y) - 0.5) * 0.4 + (y === F - d + 1 ? 0.22 : 0)));
    const every = Math.round((kind === 'pumpkin' ? 12 : kind === 'cabbage' ? 9 : 5) * Math.max(0.6, s));
    for (let x = x0 + Math.round(every * 0.6); x < x0 + w - 2; x += every) {
      const y = F - 1;
      if (kind === 'cabbage') {
        const r = Math.max(1.6, 3.8 * s);
        for (let yy = Math.floor(y - r * 1.5); yy <= y; yy++) for (let xx = Math.floor(x - r); xx <= x + r; xx++) {
          const q = Math.hypot((xx - x) / r, (yy - (y - r * 0.7)) / (r * 0.82));
          if (q <= 1) px(xx, yy, at(P.leaf, 0.86 - q * 0.36 + (xx - x) * 0.05 + ((xx + yy) % 3 === 0 ? 0.12 : 0)));
        }
      } else if (kind === 'pumpkin') {
        const r = Math.max(1.8, 4 * s), O = [P.petals[1], P.hay[1]];
        for (let yy = Math.floor(y - r * 1.4); yy <= y; yy++) for (let xx = Math.floor(x - r); xx <= x + r; xx++) {
          const q = Math.hypot((xx - x) / r, (yy - (y - r * 0.7)) / (r * 0.75));
          if (q <= 1) px(xx, yy, (xx - Math.floor(x)) % 3 === 0 || q > 0.86 ? O[1] : O[0]);
        }
        px(x, Math.floor(y - r * 1.4) - 1, P.leaf[3]);
        px(x + Math.round(r) + 1, y - 1, P.leaf[4]);
        px(x + Math.round(r) + 2, y - 2, P.leaf[5]);
      } else {
        const h = Math.round((kind === 'leek' ? 8 : 5) * s + rng.range(0, 1.5));
        for (let q = 0; q < h; q++) for (const dx of [-1, 0, 1]) px(Math.round(x + dx * (q / h) * (kind === 'leek' ? 1.6 : 2.2)), y - q, kind === 'leek' && q < 2 ? P.white[3] : at(P.leaf, 0.45 + (q / h) * 0.4 + dx * 0.1));
        if (kind === 'carrot') px(x, y, P.petals[1]);
      }
    }
  }

  /** A lamp-post in the next street: lit, all of 17 px tall. */
  function farLamp(px, x, F, P) {
    for (let q = 0; q < 14; q++) px(x, F - q, P.iron[2]);
    px(x + 1, F, P.iron[2]);
    px(x - 1, F, P.iron[2]);
    px(x, F - 16, P.iron[1]);
    for (const [dx, dy, c] of [[-1, 14, 3], [0, 14, 4], [1, 14, 3], [-1, 15, 2], [0, 15, 3], [1, 15, 2]]) px(x + dx, F - dy, P.lit[c]);
  }

  // --- the rows of it ------------------------------------------------------------------------------------

  // base: the row on the screen its grass starts at (what's stood in it stands there, or a little nearer); f: how fast
  // it goes by; up: how far above that the tallest thing in it gets; haze
  const ROWS = [
    { base: 242, f: 0.5, up: 22, haze: 0.34, near: 0 },
    { base: 250, f: 0.57, up: 20, haze: 0.28, near: 0.1 },
    { base: 257, f: 0.65, up: 36, haze: 0.2, near: 0.25 },
    { base: 267, f: 0.75, up: 30, haze: 0.12, near: 0.45 },
    { base: 278, f: 0.87, up: 18, haze: 0.05, near: 0.7 },
    { base: 289, f: 1, up: 14, haze: 0, near: 1 },
  ];
  const FOOT = 300; // (the last of it: under the street's edge)
  const LANE = 1; // the row the next street's in

  /** One of the rows. */
  function rowArt(i) {
    const D = ROWS[i], to = i + 1 < ROWS.length ? ROWS[i + 1].base + 3 : FOOT;
    const b = new PixelBuffer(TILE, D.up + to - D.base), F0 = D.up, rng = new Utils.Random(500 + i * 37), P = pal(D.haze);
    const px = (x, y, c) => {
      if (y < 0 || y >= b.h) return;
      b.data[(y | 0) * TILE + ((((x | 0) % TILE) + TILE) % TILE)] = c;
    };
    grass(px, F0, b.h, { R: P.grass, near: D.near, seed: 11 + i });
    if (i === LANE) {
      // the lane: pale stone, worn; grass growing in over both edges of it
      for (let y = F0 + 1; y < F0 + 6; y++) for (let x = 0; x < TILE; x++) px(x, y, at(P.path, 0.6 + (Utils.hash2((x + (y & 1) * 2) >> 2, y) - 0.5) * 0.36 - (y === F0 + 1 ? 0.2 : 0)));
      for (let x = 0; x < TILE; x++) {
        if (rng.chance(0.4)) px(x, F0 + 1, P.grass[3]);
        if (rng.chance(0.45)) px(x, F0 + 5, P.grass[4]);
      }
    }
    // flowers, in drifts
    for (let n = [10, 5, 12, 14, 16, 18][i]; n > 0; n--) drift(px, rng.int(0, TILE), rng.int(F0 + 2, b.h - 3), rng.range(6, 20), rng.range(1, 3), rng.int(5, 12), rng.int(0, FLOWERS.length - 1), D.near, D.haze, rng);
    // what's stood in it, all the way along (fill: [how likely, how wide (or a range), what draws it])
    const along = (fill, gap) => {
      const total = fill.reduce((s, f) => s + f[0], 0);
      for (let x = rng.int(0, 12); x < TILE - 14;) {
        let r = rng.range(0, total), it = fill[0];
        for (const f of fill) if ((r -= f[0]) <= 0) { it = f; break; }
        const w = Math.min(TILE - 6 - x, Array.isArray(it[1]) ? rng.int(it[1][0], it[1][1]) : it[1]);
        if (it[2]) it[2](x, w, F0 + rng.int(1, 3));
        x += w + rng.int(gap[0], gap[1]);
      }
    };
    const fence = (kind, h) => (x, w, F) => fenceRow(px, x, w, F, h, kind, P);
    const tree = (kind) => (x, w, F) => orchard(px, x + w / 2, F, w / 2, kind, P, rng);
    const shrub = (x, w, F) => bush(px, x + w / 2, F, w / 2.2, P, rng, rng.chance(0.5) ? rng.int(0, 6) : undefined);
    const beds = (kind, s) => (x, w, F) => bed(px, x, w, F, kind, s, P, rng);
    if (i === 0) along([
      [3, [16, 46], (x, w, F) => hedgeRow(px, x, w, F, rng.int(5, 8), P, rng)], [3, [9, 18], shrub], [2, [18, 40], fence('picket', 7)], [1.4, [14, 20], tree('green')], [0.8, [14, 18], tree('blossom')],
      [1.4, [12, 26], (x, w, F) => drift(px, x + w / 2, F, w / 2, 1.5, Math.round(w * 0.8), rng.int(0, 5), 0.3, D.haze, rng)], [1, [20, 40], fence('rail', 7)],
    ], [0, 7]);
    else if (i === LANE) along([[1, 4, (x) => farLamp(px, x + 2, F0 + 1, P)], [2, [20, 60], null], [0.7, [8, 13], (x, w) => bush(px, x + w / 2, F0 + 1, w / 2.2, P, rng)]], [30, 70]);
    else if (i === 2) along([
      [2.4, [20, 27], tree('apple')], [1.2, [20, 26], tree('green')], [1, [18, 24], tree('pear')], [0.8, [20, 26], tree('blossom')], [2, [26, 60], fence('rail', 9)], [1.6, [20, 48], (x, w, F) => hedgeRow(px, x, w, F, rng.int(8, 11), P, rng)],
      [1, 22, (x, w, F) => haystack(px, x + 11, F, 20, 17, P, rng)], [0.7, 26, (x, w, F) => shed(px, x + 13, F, 24, 15, P, rng)], [1.8, [12, 22], shrub],
    ], [2, 16]);
    else if (i === 3) along([
      [1.6, [34, 62], beds('cabbage', 0.7)], [1.2, [34, 62], beds('leek', 0.75)], [1, [36, 60], beds('pumpkin', 0.7)], [1.2, [38, 58], (x, w, F) => washing(px, x, w, F, 17, P, rng)], [1.4, [28, 56], fence('picket', 10)],
      [1, 32, (x, w, F) => [5, 16, 27].forEach((q) => hive(px, x + q, F, 1, P))], [1.2, [16, 30], (x, w, F) => { for (let q = 1; q < w; q += 5) sunflower(px, x + q, F, rng.int(11, 15), P); }], [2, [14, 26], shrub], [0.8, [24, 28], tree('apple')], [0.8, [20, 40], fence('wattle', 8)],
    ], [4, 20]);
    else if (i === 4) along([
      [2, [16, 30], shrub], [4, [6, 12], (x, w, F) => tuft(px, x + w / 2, F + rng.int(0, 5), w / 2, rng.int(7, 11), P.grass, rng)], [1, [30, 60], fence('picket', 12)], [1.4, [40, 70], beds('carrot', 0.9)], [1.2, [30, 56], null],
      [0.8, [12, 18], (x, w, F) => { // (a stone or two)
        for (let y = F - 5; y <= F; y++) for (let xx = x; xx < x + w; xx++) if (Math.hypot((xx - x - w / 2) / (w / 2), (y - F) / 5.5) <= 1) px(xx, y, at(P.stone, 0.42 + ((xx - x) / w) * 0.4 - (F - y < 1 ? 0.2 : 0)));
      }],
    ], [6, 26]);
    else along([[5, [6, 13], (x, w, F) => tuft(px, x + w / 2, F + rng.int(0, 7), w / 2, rng.int(8, 13), P.grass, rng)], [1.4, [14, 26], shrub], [2, [16, 40], null]], [4, 22]);
    return { canvas: b.toCanvas(), y: D.base - D.up, f: D.f, base: D.base };
  }

  // --- close to -------------------------------------------------------------------------------------------

  /** A canvas w by h, and a way of putting pixels on it. */
  function sheet(w, h) {
    const b = new PixelBuffer(w, h);
    return { b, px: (x, y, c) => b.set(x | 0, y | 0, c), F: h - 1 };
  }

  /** Grass growing out over the edge of the cobbles, w along: blades, a tuft here and there, the odd flower. */
  function vergeArt(w, seed) {
    const { b, px, F } = sheet(w + 8, 20), P = pal(0), G = P.grass, rng = new Utils.Random(seed * 13 + w), noise = FA().noise2;
    const edge = (x) => F - 3 + Math.round((noise(x * 0.16, 1, seed) - 0.5) * 5), thick = (x) => 0.55 + noise(x * 0.09, 4, seed) * 0.75; // (where it stops; how long it's grown there)
    const end = (x) => Math.min(1, Math.min(x, w + 7 - x) / 5); // (it thins out at the ends)
    for (let x = 2; x < w + 6; x++) for (let y = edge(x) - Math.round(6 * thick(x) * end(x)); y < edge(x); y++) px(x, y, G[Utils.hash2(x, seed) > 0.5 ? 1 : 2]); // (down among the roots of it: dark)
    // the blades: long dark ones at the back, then shorter and lighter, the last of them out over the cobbles
    for (const [n, tall, back, L] of [[0.42, 11, 4, 0.34], [0.46, 9, 2, 0.46], [0.42, 6, 0, 0.6]]) for (let x = 2; x < w + 6; x++) {
      if (!rng.chance(n)) continue;
      const len = Math.round(tall * thick(x) * (0.45 + end(x) * 0.55) * rng.range(0.7, 1.15));
      if (len > 1) blade(px, x, edge(x) - back + rng.int(-1, 1), len, rng.range(-0.9, 0.9), G, L + rng.range(-0.08, 0.1));
    }
    // ...a few bent right over the edge, a taller tuft here and there, some of it in seed; flowers in it
    for (let x = 4; x < w + 3; x++) if (rng.chance(0.16)) {
      const d = rng.chance(0.5) ? 1 : -1, y = edge(x) - 1;
      [[0, 0], [d, -1], [d * 2, -1], [d * 3, 0], [d * 3, 1]].forEach(([u, v], q) => px(x + u, y + v, G[q > 2 ? 5 : 3]));
    }
    for (let x = rng.int(4, 18); x < w; x += rng.int(16, 40)) tuft(px, x, edge(x) - 1, rng.range(3, 5), rng.int(9, 13), G, rng);
    for (let x = rng.int(3, 10); x < w + 2; x += rng.int(9, 26)) {
      const len = rng.int(9, 14), lean = rng.range(-2, 2), y = edge(x) - 2;
      for (let q = 0; q < len; q++) px(Math.round(x + lean * (q / len) ** 2), y - q, q > len - 4 ? P.hay[q % 2 ? 4 : 3] : G[q > len * 0.5 ? 5 : 4]);
    }
    for (let i = Math.round(w / 15); i > 0; i--) {
      const x = rng.int(6, w);
      drift(px, x, edge(x) - 2, 5, 1.5, 3, rng.int(0, 5), 0.9, 0, rng);
    }
    return b;
  }

  const GAPS = ['gate', 'fence', 'wall', 'stones', 'roses', 'logs', 'bush'];

  /** What's across the gap between two houses, w wide (it stands on the bottom row): see the top. */
  function gapArt(kind, w, seed) {
    const rng = new Utils.Random(seed * 41 + w), P = pal(0), h = kind === 'roses' ? 52 : 34, { b, px, F } = sheet(w, h);
    if (kind === 'gate') {
      // two posts, a wicket gate with a curve to its top
      const g0 = 2, g1 = w - 3;
      for (const x of [g0 - 2, g1]) for (let q = 0; q < 24; q++) for (let s = 0; s < 3; s++) px(x + s, F - q, P.wood[s === 2 ? 5 : s ? 4 : 2]);
      for (const x of [g0 - 2, g1]) for (let s = 0; s < 3; s++) px(x + s, F - 24, P.gold[s === 1 ? 4 : 2]);
      for (let x = g0 + 1; x < g1; x++) {
        const u = (x - g0 - 1) / Math.max(1, g1 - g0 - 2), top = 15 + Math.round(Math.sin(u * Math.PI) * 4);
        if ((x - g0) % 3 !== 0) for (let q = 1; q < top; q++) px(x, F - q, P.wood[(x - g0) % 3 === 1 ? 3 : 5]);
        for (const r of [5, 12]) px(x, F - r, P.wood[4]);
        px(x, F - top, P.wood[5]);
      }
      px(g1 - 2, F - 10, P.gold[4]);
    } else if (kind === 'fence') {
      fenceRow(px, 0, w, F, 16, 'picket', P);
      for (let x = rng.int(1, 4); x < w; x += rng.int(5, 9)) sunflower(px, x, F - 1, rng.int(15, 26), P);
    } else if (kind === 'wall') {
      GA().masonry(b, 0, F - 13, w, 14, () => 0.6, seed, 5, F + 1);
      for (let x = 0; x < w; x++) {
        px(x, F - 14, P.stone[6]);
        if (Utils.hash2(x, seed) > 0.55) px(x, F - 14 + (x % 3 === 0 ? 1 : 0), P.leaf[3 + (x % 3)]); // (moss)
      }
      for (let x = rng.int(3, 6); x < w - 3; x += 9) { // (pots along the top)
        for (let q = 0; q < 4; q++) for (let s = -2; s <= 1; s++) px(x + s, F - 15 - q, C(s > 0 ? '#cc7a44' : q === 3 ? '#e8a46a' : '#a8562e'));
        for (let i = 0; i < 10; i++) px(x + rng.int(-3, 2), F - 19 - rng.int(0, 4), rng.chance(0.4) ? P.petals[(seed + x) % 7] : P.leaf[rng.int(3, 5)]);
      }
    } else if (kind === 'stones') {
      // stepping stones going back, bushes either side
      for (let k = 0; k < 4; k++) {
        const y = F - 1 - k * 5, sw = Math.max(3, Math.round(w * 0.42 - k * 1.5)), x0 = Math.round(w / 2 - sw / 2 + (k % 2 ? 1 : -1));
        for (let yy = y - 2 + (k > 1 ? 1 : 0); yy <= y; yy++) for (let x = x0; x < x0 + sw; x++) px(x, yy, yy === y ? P.stone[2] : P.stone[x > x0 + sw * 0.6 ? 6 : 5]);
      }
      bush(px, 2, F, 7, P, rng, seed % 7);
      bush(px, w - 2, F, 8, P, rng);
    } else if (kind === 'roses') {
      // an arch, roses all over it
      const r = w / 2 - 2, cy = F - 30;
      for (const x of [1, w - 3]) for (let y = cy; y <= F; y++) for (let s = 0; s < 2; s++) px(x + s, y, P.white[s ? 4 : 2]);
      for (let a = Math.PI; a <= TAU; a += 0.02) for (let s = 0; s < 2; s++) px(Math.round(w / 2 - 0.5 + Math.cos(a) * (r - s)), Math.round(cy + Math.sin(a) * (r - s)), P.white[s ? 2 : 4]);
      const vine = (x, y) => {
        leaves(px, x, y, 3.4, 3, P.leaf, rng, F, { n: 2.2 });
        if (rng.chance(0.75)) {
          const c = P.pink, rx = Math.round(x + rng.range(-2, 2)), ry = Math.round(y + rng.range(-2, 2));
          for (const [dx, dy, k] of [[0, 0, 1], [1, 0, 3], [0, 1, 2], [1, 1, 2], [-1, 0, 3]]) px(rx + dx, ry + dy, c[k]);
        }
      };
      for (let y = F; y > cy; y -= 5) for (const x of [2, w - 3]) vine(x, y);
      for (let a = Math.PI; a <= TAU; a += 0.3) vine(w / 2 + Math.cos(a) * r, cy + Math.sin(a) * r);
    } else if (kind === 'logs') {
      for (let r = 0; r < 4; r++) for (let x = 3 + (r % 2) * 3; x < w - 2; x += 6) {
        const cy = F - 3 - r * 5;
        for (let yy = cy - 3; yy <= cy + 2; yy++) for (let xx = x - 3; xx <= x + 2; xx++) {
          const d = Math.hypot(xx + 0.5 - x, yy + 0.5 - cy);
          if (d <= 3) px(xx, yy, d > 2.3 ? P.wood[2] : d > 1.3 ? P.hay[2] : P.hay[3]);
        }
      }
      for (let x = 0; x < w; x++) {
        px(x, F - 24 - Math.round(x * 0.12), P.wood[5]);
        px(x, F - 23 - Math.round(x * 0.12), P.wood[2]);
      }
      for (const x of [0, w - 2]) for (let y = F - 24; y <= F; y++) px(x + 1, y, P.wood[3]);
    } else {
      bush(px, w * 0.35, F, w * 0.42 + 3, P, rng, seed % 7);
      bush(px, w * 0.8, F, w * 0.34 + 2, P, rng, (seed + 3) % 7);
    }
    b.outline(rim);
    return b;
  }

  /** A fence along the front of a garden, w long: 'picket', 'rail' or 'wattle', h tall. */
  function fenceArt(w, kind, h) {
    const { b, px, F } = sheet(w, h + 3);
    fenceRow(px, 0, w, F, h, kind, pal(0));
    b.outline(rim);
    return b;
  }

  /** One of the gardens' own trees, close to: 'apple' or 'pear', full of them. */
  function fruitTree(kind, seed) {
    const { b, px, F } = sheet(92, 92), rng = new Utils.Random(seed * 23 + 9);
    orchard(px, 46, F - 1, 31, kind, pal(0), rng);
    return b;
  }

  /** Three beehives on a plank. */
  function hivesArt() {
    const { b, px, F } = sheet(54, 22), P = pal(0);
    for (const x of [9, 27, 45]) hive(px, x, F, 1.9, P);
    b.outline(rim);
    return b;
  }

  function sunflowersArt(w, seed) {
    const { b, px, F } = sheet(w, 44), P = pal(0), rng = new Utils.Random(seed + 70);
    for (let x = 4; x < w - 3; x += rng.int(6, 10)) sunflower(px, x, F, rng.int(22, 38), P);
    return b;
  }

  /** A bed of something, w long (see bed()). */
  function patchArt(w, kind, seed) {
    const { b, px, F } = sheet(w, 18);
    bed(px, 0, w, F - 1, kind, 1.1, pal(0), new Utils.Random(seed + 40));
    return b;
  }

  /** A scarecrow, in somebody's old coat: his arms out, a crow on one of them. */
  function scarecrowArt() {
    const { b, px, F } = sheet(40, 50), P = pal(0), coat = P.cloths[1], hat = P.wood, face = P.canvas;
    for (let y = F - 20; y <= F; y++) for (const s of [0, 1]) px(19 + s, y, P.wood[s ? 5 : 3]);
    for (let x = 3; x < 37; x++) for (const s of [0, 1]) px(x, F - 31 + s, P.wood[s ? 2 : 5]);
    for (let y = F - 33; y < F - 13; y++) { // (the coat)
      const t = (y - (F - 33)) / 20, hw = 5 + t * 3.4;
      for (let x = Math.round(20 - hw); x < Math.round(20 + hw); x++) if (y < F - 15 || (x + y) % 3) px(x, y, coat[clamp(Math.round(((x - 20 + hw) / (2 * hw)) * 2.6), 0, 3)]);
    }
    for (const s of [-1, 1]) for (let q = 5; q < 15; q++) for (let j = 0; j < 5 - (q > 12 ? 1 : 0); j++) px(20 + s * q, F - 33 + j, coat[s > 0 ? 2 : j > 3 ? 0 : 1]); // (its sleeves, straw out of the ends)
    for (const s of [-1, 1]) for (let j = 0; j < 5; j++) px(20 + s * (15 + (j % 3)), F - 33 + j, P.hay[3]);
    for (let q = 0; q < 6; q++) px(20, F - 30 + q * 2, P.gold[3]);
    for (let y = F - 43; y < F - 33; y++) for (let x = 14; x < 26; x++) if (Math.hypot((x + 0.5 - 20) / 5.4, (y + 0.5 - (F - 38)) / 5.2) <= 1) px(x, y, face[x > 21 ? 3 : 2]);
    for (const x of [18, 22]) px(x, F - 39, P.wood[0]);
    for (let x = 18; x < 23; x++) px(x, F - 36 + (x === 18 || x === 22 ? -1 : 0), P.wood[1]);
    for (let x = 12; x < 28; x++) px(x, F - 42, hat[4]);
    for (let y = F - 48; y < F - 42; y++) for (let x = 16 + Math.max(0, F - 46 - y); x < 24; x++) px(x, y, y === F - 43 ? P.cloths[0][2] : hat[x > 21 ? 5 : 3]);
    b.template(['.aa...', 'baaa..', '.aaaaa', '..aa..', '..a...'], { a: C('#1c1e26'), b: C('#e8a23a') }, 3, F - 36); // (the crow)
    b.outline(rim);
    return b;
  }

  /** A wheelbarrow, full of what's been dug up. */
  function barrowArt() {
    const { b, px, F } = sheet(40, 22), P = pal(0);
    for (let y = F - 13; y < F - 4; y++) for (let x = 9 + Math.round((y - (F - 13)) * 0.6); x < 31 - Math.round((y - (F - 13)) * 0.5); x++) px(x, y, P.wood[(y - (F - 13)) % 3 === 0 ? 2 : x > 24 ? 5 : 4]);
    for (let x = 11; x < 29; x++) for (let q = 0; q < 3 + Math.round(Math.sin(((x - 11) / 18) * Math.PI) * 3); q++) px(x, F - 14 - q, (x * 3 + q) % 5 === 0 ? P.petals[1] : P.leaf[2 + ((x + q) % 4)]);
    for (let q = 0; q < 12; q++) px(29 + q, F - 9 - Math.round(q * 0.35), P.wood[4]); // (its handles)
    for (let q = 0; q < 7; q++) px(27, F - q, P.wood[3]);
    for (let y = F - 8; y <= F; y++) for (let x = 2; x <= 10; x++) {
      const d = Math.hypot(x - 6, y - (F - 4));
      if (d <= 4.4 && (d > 2.9 || x === 6 || y === F - 4)) px(x, y, d > 2.9 ? P.iron[2] : P.wood[4]);
    }
    b.outline(rim);
    return b;
  }

  /** A dovecote: a little white house on a post, doves on it. */
  function dovecoteArt() {
    const { b, px, F } = sheet(30, 66), P = pal(0), R = P.roofs[0];
    for (let y = F - 40; y <= F; y++) for (let s = 0; s < 3; s++) px(13 + s, y, P.white[s === 2 ? 4 : s ? 3 : 1]);
    for (let y = F - 52; y < F - 38; y++) for (let x = 6; x < 24; x++) px(x, y, P.white[clamp(1 + Math.round(((x - 6) / 18) * 3), 0, 4)]);
    for (const [x, y] of [[9, F - 48], [15, F - 48], [20, F - 48], [12, F - 43], [18, F - 43]]) {
      px(x, y, P.wood[0]);
      px(x, y + 1, P.wood[0]);
      px(x + 1, y + 1, P.wood[0]);
      for (let q = -1; q <= 2; q++) px(x + q, y + 2, P.wood[4]);
    }
    for (let y = F - 63; y <= F - 52; y++) {
      const hw = 1 + (y - (F - 63)) * 0.95;
      for (let x = Math.round(15 - hw); x < Math.round(15 + hw); x++) px(x, y, at(R, 0.3 + ((x - 15 + hw) / (2 * hw)) * 0.45 - ((F - y) % 3 === 0 ? 0.14 : 0)));
    }
    px(15, F - 64, P.gold[4]);
    for (const [x, y, s] of [[4, F - 40, 1], [24, F - 53, -1], [11, F - 60, 1]]) { // (the doves)
      for (const [dx, dy, c] of [[0, 0, 4], [1, 0, 4], [2, 0, 3], [3, -1, 2], [-1, -1, 4], [0, -1, 4], [1, -1, 3]]) px(x + dx * s, y + dy, P.white[c]);
      px(x - 2 * s, y - 1, P.petals[1]);
    }
    b.outline(rim);
    return b;
  }

  /** A pond, w across: the sky in it, reeds round the back, lilies. */
  function pondArt(w) {
    const { b, px, F } = sheet(w, 34), P = pal(0), rng = new Utils.Random(w + 3), cy = F - 7, rx = w / 2 - 3, ry = 6.5;
    const water = ramp('#3c6a70', '#558a8a', '#7fb0a4', '#b4d6ba', '#e8f6dc');
    for (let x = 4; x < w - 4; x += rng.int(2, 5)) { // (the reeds)
      const u = (x - w / 2) / rx, y = cy - Math.sqrt(Math.max(0, 1 - u * u)) * ry + 1, len = rng.int(7, 17);
      if (Math.abs(u) < 0.42 && rng.chance(0.6)) continue;
      for (let q = 0; q < len; q++) px(x + (q > len * 0.6 ? Math.sign(u) : 0), y - q, P.leaf[q > len * 0.5 ? 4 : 2]);
      if (rng.chance(0.45)) for (let q = 0; q < 4; q++) px(x, y - len - q + 1, P.wood[q === 0 ? 3 : 4]);
    }
    for (let y = Math.floor(cy - ry - 1); y <= cy + ry + 1; y++) for (let x = 0; x < w; x++) {
      const d = Math.hypot((x + 0.5 - w / 2) / rx, (y + 0.5 - cy) / ry);
      if (d > 1.12) continue;
      if (d > 1) px(x, y, y > cy ? P.grass[5] : P.stone[2 + (x % 3)]); // (its edge)
      else px(x, y, at(water, 0.22 + (1 - d) * 0.3 + (y < cy ? 0 : 0.14) + ((y + (x >> 4)) % 3 === 0 ? 0.16 : 0)));
    }
    for (const [dx, dy] of [[-0.45, 0.2], [-0.3, -0.1], [0.38, 0.3], [0.55, -0.05]]) { // (lilies)
      const x = Math.round(w / 2 + dx * rx), y = Math.round(cy + dy * ry);
      for (let q = -2; q <= 2; q++) px(x + q, y, P.leaf[4]);
      for (let q = -1; q <= 1; q++) px(x + q, y + 1, P.leaf[3]);
      px(x, y - 1, P.pink[4]);
      px(x + 1, y - 1, P.pink[3]);
    }
    return b;
  }

  /** The old oak the swing hangs from: its bough out to the right, rope at BOUGH on it. */
  const OAK = { w: 150, h: 150, bough: [112, 74], foot: 52 };
  function oakArt() {
    const { b, px, F } = sheet(OAK.w, OAK.h), P = pal(0), rng = new Utils.Random(77), cx = OAK.foot, n2 = FA().noise2;
    under(px, cx, F, 34, P);
    for (let y = F - 88; y <= F; y++) {
      const up = F - y, half = 8 + Math.exp(-up / 7) * 7 - up * 0.02, x0 = cx + Math.sin(up * 0.03) * 3;
      for (let x = Math.round(x0 - half); x < Math.round(x0 + half); x++) px(x, y, at(P.bark, ((x - x0 + half) / (2 * half)) * 0.8 + (n2(x * 0.6, y * 0.07, 4) - 0.5) * 0.7));
    }
    const limb = (x0, y0, x1, y1, th) => {
      const n = Math.hypot(x1 - x0, y1 - y0);
      for (let q = 0; q <= n; q++) {
        const t = q / n, x = lerp(x0, x1, t), y = lerp(y0, y1, t) - Math.sin(t * Math.PI) * 5, w = Math.max(1, th * (1 - t * 0.6));
        for (let j = 0; j < w; j++) px(x, y + j, P.bark[j === 0 ? 3 : j > w - 2 ? 0 : 1]);
      }
    };
    limb(cx + 6, F - 66, OAK.bough[0] + 12, OAK.bough[1], 6);
    limb(cx - 4, F - 72, 16, F - 98, 5);
    limb(cx + 2, F - 80, cx + 26, F - 116, 5);
    const crown = [[22, F - 100, 24, 17], [cx - 6, F - 116, 30, 21], [cx + 30, F - 112, 30, 20], [cx + 58, F - 92, 26, 15], [cx + 12, F - 96, 34, 16], [cx + 76, F - 82, 16, 9]];
    for (const [x, y, rx, ry] of crown) leaves(px, x, y, rx, ry, P.leaf, rng, F - 60, { n: 1.1, lit: -0.05 });
    for (const [x, y, rx, ry] of crown) leaves(px, x + 4, y - 4, rx * 0.62, ry * 0.56, P.leaf, rng, F - 60, { n: 1.2, lit: 0.1 });
    // a door in the foot of it, and a little lit window (somebody very small lives here)
    for (let y = F - 9; y <= F; y++) for (let x = cx - 3; x <= cx + 2; x++) if (y > F - 9 || (x > cx - 3 && x < cx + 2)) px(x, y, P.cloths[0][x === cx - 3 ? 0 : x === cx + 2 ? 2 : 1]);
    px(cx + 1, F - 4, P.gold[4]);
    for (const [dx, dy, c] of [[0, 0, 3], [1, 0, 3], [0, 1, 2], [1, 1, 2]]) px(cx + 3 + dx, F - 20 + dy, P.lit[c]);
    return b;
  }

  // --- alive -------------------------------------------------------------------------------------------------

  /** Somebody in the next street, 11 px tall, facing right: f 0-3, walking. */
  function walkerArt(look, f) {
    const { b, px, F } = sheet(9, 13), P = pal(0.22), rng = new Utils.Random(look * 17 + 2);
    const skin = hazy(ramp('#f2c8a0', '#c08a5c', '#8a5a3a'), 0.2)[look % 3], hair = hazy(ramp('#e8c860', '#6a3a1c', '#2a2020', '#c0532a', '#e8e4dc'), 0.2)[look % 5], R = P.cloths[look % 5], skirt = look % 2 === 0;
    const bob = f % 2, y0 = F - 11 + bob;
    for (let y = 0; y < 3; y++) for (let x = 3; x < 6; x++) px(x, y0 + y, y === 0 || x === 3 ? hair : skin);
    px(2, y0 + 1, skin); // (an ear)
    if (look % 4 < 2) px(3, y0 + 3, hair);
    for (let y = 3; y < 7; y++) for (let x = 3; x < 6; x++) px(x, y0 + y, R[x === 5 ? 3 : x === 3 ? 1 : 2]);
    px(6 - (f === 2 ? 3 : 0), y0 + 5, skin);
    if (skirt) for (let y = 7; y < 10; y++) for (let x = 3 - (y > 7 ? 1 : 0); x < 6 + (y > 8 ? 1 : 0); x++) px(x, y0 + y, R[x > 4 ? 2 : 1]);
    const step = [[3, 5], [4, 4], [5, 3], [4, 4]][f];
    for (let y = skirt ? F - 1 : F - 4 + bob; y <= F; y++) step.forEach((x, k) => px(x, y, P.wood[k ? 1 : 3]));
    if (look % 3 === 0) { // (a basket)
      px(7, y0 + 6, P.hay[2]);
      px(7, y0 + 7, P.hay[3]);
      px(6, y0 + 7, P.hay[1]);
    }
    return b;
  }

  /** A hen, facing left: f 0 stood, 1 looking up, 2 pecking. */
  function henArt(look, f) {
    const b = new PixelBuffer(14, 13), R = [ramp('#7a3a1a', '#a8562a', '#d08048', '#f0b078'), ramp('#a8a498', '#cfccc0', '#ecebe2', '#ffffff'), ramp('#22242a', '#383c46', '#565c68', '#808896')][look % 3], red = C('#d8382e'), beak = C('#f0a83a');
    for (let y = 4; y < 11; y++) for (let x = 3; x < 12; x++) if (Math.hypot((x + 0.5 - 7.6) / 4, (y + 0.5 - 7.4) / 3) <= 1) b.set(x, y, R[clamp(Math.round(1.6 + (x - 7) * 0.22 - (y - 7) * 0.3), 0, 3)]);
    b.template(['..a', '.aa', 'aa.'], { a: R[1] }, 10, 3); // (the tail)
    if (f === 2) {
      for (const [x, y] of [[3, 8], [2, 9], [2, 10], [3, 9]]) b.set(x, y, R[2]);
      b.set(1, 11, beak);
      b.set(3, 10, red);
    } else {
      const y = f ? 1 : 2;
      for (let q = y; q < 7; q++) for (const x of [3, 4]) b.set(x, q, R[2]);
      b.set(2, y, R[2]);
      b.set(1, y + 1, beak);
      b.set(2, y + 1, C('#141018'));
      b.set(3, y - 1, red);
      b.set(4, y - 1, red);
      b.set(2, y + 2, red);
    }
    b.set(6, 11, beak);
    b.set(8, 11, beak);
    b.outline(rim);
    return b;
  }

  /** A duck on the water, facing left: f 0-1, bobbing. */
  function duckArt(f) {
    const b = new PixelBuffer(13, 10), W = ramp('#a8a498', '#d8d6ca', '#ffffff'), y = f;
    b.template(['.aa......', 'eaa......', '.bb....b.', '.cbbbbbbb', '.bccccbb.', '..aaaaa..'], { a: C('#2a7a52'), b: W[1], c: W[2], e: C('#f0a83a') }, 1, 1 + y);
    b.template(['ddddddd'], { d: C('#d8f0e4') }, 2, 7 + y);
    b.outline(rim);
    return b;
  }

  NT.KingdomGreen = {
    ROWS, LANE, GAPS, OAK,
    rows: () => kept('rows', () => ROWS.map((_, i) => rowArt(i))),
    verge: (w, seed = 0) => kept('verge' + w + '.' + seed, () => vergeArt(w, seed)),
    gap: (kind, w, seed = 0) => kept('gap' + kind + w + '.' + seed, () => gapArt(kind, w, seed)),
    fence: (w, kind, h = 18) => kept('fence' + w + kind + h, () => fenceArt(w, kind, h)),
    fruitTree: (kind, seed = 0) => kept('fruit' + kind + seed, () => fruitTree(kind, seed)),
    hives: () => kept('hives', hivesArt),
    sunflowers: (w, seed = 0) => kept('sun' + w + '.' + seed, () => sunflowersArt(w, seed)),
    patch: (w, kind, seed = 0) => kept('patch' + w + kind + seed, () => patchArt(w, kind, seed)),
    scarecrow: () => kept('scarecrow', scarecrowArt),
    barrow: () => kept('barrow', barrowArt),
    dovecote: () => kept('dovecote', dovecoteArt),
    pond: (w) => kept('pond' + w, () => pondArt(w)),
    oak: () => kept('oak', oakArt),
    hedge: (w, h) => kept('hedge' + w + '.' + h, () => {
      const { b, px, F } = sheet(w, h + 4);
      hedgeRow(px, 0, w, F - 1, h, pal(0), new Utils.Random(w * 3 + h));
      b.outline(rim);
      return b;
    }),
    walker: (look, f) => kept('walker' + look + f, () => walkerArt(look, f)),
    hen: (look, f) => kept('hen' + look + f, () => henArt(look, f)),
    duck: (f) => kept('duck' + f, () => duckArt(f)),
  };
})(window.NT);
