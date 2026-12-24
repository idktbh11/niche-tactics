/*
 * Forest art, drawn in code: the greenever forest you walk through (js/game/play/forest.js).
 *
 *   far off    light(): the bright haze between the trees. trunks(): a TILE-wide rank of them, running straight up
 *              out of sight into the light, with the undergrowth round their feet. canopy(): leaves overhead, with
 *              the sky only just showing through. (TILE wide: they wrap, so they scroll forever)
 *   trees      tree(seed): one of the big ones, close up - roots, moss, vines, toadstools up the bark, and no top
 *              to it that you can see. sapling(seed), stump(seed), log(seed). foreTree(seed): one right by the
 *              camera, in the dark, going past in front of you. giant(h): one as wide as a house (the way back)
 *   low down   bush(seed), fern(seed), tuft(seed) (long grass), flowers(seed), toadstools(seed), rock(seed),
 *              oldArrow(seed) (somebody else's, stuck in the ground). lip(): the plants right by the camera.
 *              fringe(): leaves hanging in front of it, along the top
 *   sunlight   beam(w, h, seed): a shaft of it, slanting down through the leaves. pool(w): where it lands. (Both are
 *              light, not paint: draw them with 'lighter')
 *   marks      scorch() (where the red blast set you down)
 *   moving     leaf(kind, frame) (falling), butterfly(kind, frame), bird(frame), acorn()
 *
 * Light comes down from the right. Lit leaves go yellow, shaded ones go blue-green; the further off something is, the
 * more of the bright haze there is in front of it. Everything's cached by its arguments where it gets asked for more
 * than once.
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer, Utils } = NT;
  const C = (h) => Color.toInt(h);
  const { clamp, lerp, TAU } = Utils;
  const bayer = PixelBuffer.bayer;

  const TILE = 1280;
  // dark to light
  const LEAF = ['#16382f', '#1f5236', '#2f7039', '#48923d', '#6cb544', '#9bd554', '#d3f285'];
  const BARK = ['#231b1c', '#392b26', '#54402f', '#735a3c', '#95784b', '#b99b62'];
  const MOSS = ['#25502f', '#397235', '#56953c', '#7fba48', '#b3dc62'];
  const ROCK = ['#26342f', '#3f5148', '#617362', '#8a9a80', '#b9c6a2'];
  const EARTH = ['#3d3222', '#57482c', '#746139', '#937d49', '#b39d60'];
  const DARK = ['#0c1a18', '#122620', '#193529', '#24492f', '#3a6a35'];
  const HAZE = '#cfe9a4'; // the air between the trees, full of light
  const SUN = '#f8fcdc'; // ...and up where the light's coming from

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

  /** The same for bark: between two colours it goes in long upright fibres, not a mesh. */
  function grainAt(ramp, L, x, y) {
    const t = clamp(L, 0, 1) * (ramp.length - 1), k = Math.floor(t);
    return ramp[Math.min(ramp.length - 1, t - k > Utils.hash2(x, Math.floor((y + x * 5.3) / 9)) * 0.8 + 0.1 ? k + 1 : k)];
  }
  /** Moss grows in tufts: how ragged its edge is at (x, y) (added to how mossy it is there). */
  const ragged = (x, y, seed) => (noise2(x * 0.42, y * 0.3, seed + 30) - 0.5) * 0.34 + (Utils.hash2(x, y + seed) - 0.5) * 0.14;

  /** Put a pixel down, round the edge and back in the other side (in a layer that wraps). */
  function put(b, x, y, c) {
    y = Math.round(y);
    if (y < 0 || y >= b.h) return;
    x = Math.round(x) % b.w;
    b.data[y * b.w + (x < 0 ? x + b.w : x)] = c;
  }

  // --- leaves -------------------------------------------------------------------------------------

  // one leaf, a few ways round (big: close up, small: further off)
  const LEAVES = [
    [[0, 0], [1, 0], [1, 1]], [[0, 0], [1, 0], [0, 1]], [[0, 1], [1, 0], [1, 1]], [[0, 0], [1, 1], [0, 1]],
    [[0, 0], [1, 0], [2, 0], [1, 1]], [[0, 1], [1, 0], [2, 0], [1, 1]], [[0, 0], [0, 1], [1, 1], [1, 2]],
  ];
  const SPECKS = [[[0, 0]], [[0, 0], [1, 0]], [[0, 0], [0, 1]]];

  /**
   * A clump of leaves, rx by ry round (cx, cy): hundreds of them, the shaded ones at the back and underneath, the lit
   * ones on top. ramp: dark to light. o: { n (how thick: 1), lit (added to how light it is), small, flat (cut off below this row) }
   */
  function clump(b, cx, cy, rx, ry, ramp, rng, o = {}) {
    const shapes = o.small ? SPECKS : LEAVES;
    const n = Math.round(rx * ry * (o.small ? 1.7 : 0.95) * (o.n || 1));
    const list = [];
    for (let i = 0; i < n; i++) {
      const a = rng.range(0, TAU), r = Math.sqrt(rng.next()) * 1.04;
      const nx = Math.cos(a) * r, ny = Math.sin(a) * r;
      list.push([cx + nx * rx, cy + ny * ry, 0.47 - ny * 0.36 + nx * 0.15 + rng.range(-0.17, 0.17) + (o.lit || 0), rng.int(0, shapes.length - 1)]);
    }
    list.sort((p, q) => p[2] - q[2]);
    for (const [x, y, L, s] of list) {
      if (o.flat !== undefined && y > o.flat) continue;
      const c = ramp[clamp(Math.round(L * (ramp.length - 1)), 0, ramp.length - 1)];
      for (const [dx, dy] of shapes[s]) put(b, Math.floor(x) + dx, Math.floor(y) + dy, c);
    }
  }

  // --- far off --------------------------------------------------------------------------------------

  /** What's between the trees: light. Blazing where it comes in overhead, green and soft further down. */
  function light(w, h) {
    const buf = new PixelBuffer(w, h);
    const cols = ['#f9fdea', '#eef8c4', '#d9eea6', '#bfdf90', '#a6cf80'], at = [0, 0.24, 0.52, 0.8, 1], fine = [], pos = [];
    for (let i = 0; i < 4; i++) {
      for (let k = 0; k < 6; k++) { // (in small steps, so you don't see the joins)
        fine.push(C(Color.mix(cols[i], cols[i + 1], k / 6)));
        pos.push(lerp(at[i], at[i + 1], k / 6));
      }
    }
    buf.gradientV(0, 0, w, h, fine, pos);
    // the sky, what there is of it: a little blue right at the top
    const sky = C('#d6f1f8'), white = C('#ffffff');
    const rng = new Utils.Random(5);
    for (let i = 0; i < 26; i++) {
      const cx = rng.range(0, w), cy = rng.range(-4, 26), rx = rng.range(8, 34), ry = rng.range(4, 11);
      for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
        for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
          const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
          if (d < 1 && bayer(x, y) < (1 - d) * 1.1) buf.set(x, y, i % 3 ? white : sky);
        }
      }
    }
    return buf.toCanvas();
  }

  /**
   * A TILE-wide rank of trees (h high, their feet round row `base`): trunks `w` wide every `gap` px, running up out of
   * the top into the light, with undergrowth along the bottom. haze: how far off they are (0-1). glare: how much of the
   * light up there is in front of them. branches: how many of them have one, leafy, low enough to see. fill: the ground
   * at their feet (a colour), under the undergrowth.
   */
  function trunks({ h, base, seed, w, gap, haze, glare, branches = 0, under = 10, fill }) {
    const buf = new PixelBuffer(TILE, h);
    const rng = new Utils.Random(seed);
    const bark = hazy(['#2c3a2c', '#41523a', '#5e6b45', '#808a55', '#a3aa6c'], haze);
    const moss = hazy(MOSS, haze), leaf = hazy(LEAF, haze * 0.92);
    // (the light in front of them, up there: the same colours, washed out a step at a time)
    const wash = (cols) => [0, 0.2, 0.4, 0.6, 0.8, 1].map((k) => cols.map((c) => mixInt(c, C(SUN), k)));
    const barks = wash(bark), mosses = wash(moss), leaves = wash(leaf);
    const washAt = (y, x) => {
      const t = clamp(glare * Math.pow(Math.max(0, 1 - y / (h * 0.82)), 1.25), 0, 1) * 5;
      return Math.min(5, Math.floor(t) + (t % 1 > bayer(x, y) ? 1 : 0));
    };
    // where they stand: all the way along, uneven
    const at = [];
    let x = rng.range(0, gap[0]);
    while (x < TILE - gap[0] * 0.6) {
      at.push(x);
      x += rng.range(gap[0], gap[1]);
    }
    const list = at.map((tx) => ({ x: tx, w: rng.range(w[0], w[1]), lean: rng.range(-0.035, 0.035), ph: rng.range(0, TAU), foot: base + rng.int(-3, 3), seed: rng.int(1, 999), branch: rng.chance(branches) }));
    list.sort((p, q) => p.foot - q.foot);
    for (const t of list) {
      for (let y = 0; y < Math.min(h, t.foot); y++) {
        const up = t.foot - y;
        const half = (t.w / 2) * (0.88 + 0.75 * Math.exp(-up / (t.w * 0.75))) + (noise2(y * 0.06, 2, t.seed) - 0.5) * t.w * 0.12;
        const cx = t.x + t.lean * up + Math.sin(up * 0.013 + t.ph) * t.w * 0.16;
        const x0 = Math.round(cx - half), x1 = Math.round(cx + half);
        for (let xx = x0; xx < x1; xx++) {
          const u = (xx - x0 + 0.5) / Math.max(1, x1 - x0);
          const k = washAt(y, xx);
          // moss up the shaded side of it, and round its foot
          const mossy = noise2(xx * 0.22, y * 0.045, t.seed + 4) + (1 - u) * 0.3 + Math.max(0, 1 - up / 40) * 0.3 + (t.w > 9 ? ragged(xx, y, t.seed) : 0);
          let L = 0.14 + u * 0.66 + (noise2(xx * 0.7, y * 0.06, t.seed) - 0.5) * 0.42;
          if (u > 0.86) L += 0.12;
          put(buf, xx, y, mossy > 0.84 ? shadeAt(mosses[k], L, xx, y) : grainAt(barks[k], L, xx, y));
        }
      }
      if (t.branch) {
        // a branch or two off it, leafy at the end
        for (let i = rng.int(1, 2); i > 0; i--) {
          const by = rng.range(h * 0.1, h * 0.5), dir = rng.chance(0.5) ? 1 : -1, len = t.w * rng.range(1.4, 2.6);
          const bx = t.x + t.lean * (t.foot - by) + (dir * t.w) / 2;
          for (let s = 0; s < len; s++) {
            const yy = by - s * 0.42 - Math.sin((s / len) * 2) * 2, k = washAt(Math.max(0, yy), 0);
            const th = Math.max(1, Math.round(t.w * 0.16 * (1 - s / len) + 0.6));
            for (let j = 0; j < th; j++) put(buf, bx + dir * s, yy + j, barks[k][j === 0 ? 3 : 1]);
          }
          const ex = bx + dir * len, ey = by - len * 0.42 - 2;
          clump(buf, ex, ey, t.w * 0.95 + 3, t.w * 0.5 + 2, leaves[washAt(Math.max(0, ey), 1)], rng, { small: t.w < 13 });
        }
      }
    }
    // the ground at their feet, and the undergrowth: bushes and ferns in a ragged line, lit along their tops
    const ground = C(fill);
    for (let xx = 0; xx < TILE; xx++) for (let y = base; y < h; y++) put(buf, xx, y, ground);
    for (let bx = 0; bx < TILE; bx += rng.range(under * 0.7, under * 1.9)) {
      const r = under * rng.range(0.55, 1.25);
      clump(buf, bx, base + 2 - r * 0.2, r * 1.25, r * 0.72, leaf, rng, { small: under < 12, lit: 0.04 });
    }
    return buf.toCanvas();
  }

  /** Two colours (ints) mixed. */
  function mixInt(a, b, k) {
    const f = (s) => Math.round(lerp((a >>> s) & 255, (b >>> s) & 255, k));
    return ((255 << 24) | (f(16) << 16) | (f(8) << 8) | f(0)) >>> 0;
  }

  /**
   * Leaves overhead, TILE wide and h deep: boughs of them hanging down out of the top, thick in some places and open in
   * others (that's where the light comes in). haze: how far up they are. holes: how open it is (0-1).
   */
  function canopy({ h, seed, haze, holes = 0.3, size = 18, lit = 0, sky = 0 }) {
    const buf = new PixelBuffer(TILE, h);
    const rng = new Utils.Random(seed);
    const leaf = hazy(LEAF, haze), twig = hazy(BARK, haze);
    const deep = (x) => {
      // (how far down they hang here: gaps, and great low boughs. Wraps)
      const a = (TAU * x) / TILE;
      const v = 0.5 + 0.3 * Math.sin(a * 3 + seed) + 0.22 * Math.sin(a * 7 + seed * 2.3) + 0.16 * Math.sin(a * 13 + seed * 0.7);
      return clamp((v - holes) / (1 - holes), 0, 1);
    };
    for (let x = 0; x < TILE; x += size * 0.5) {
      const d = deep(x);
      if (d < 0.03) continue;
      const to = h * (0.25 + 0.68 * d);
      for (let y = -size * 0.3; y < to - size * 0.35; y += size * 0.46) {
        const r = size * rng.range(0.5, 0.95) * (0.55 + 0.45 * d);
        clump(buf, x + rng.range(-size, size) * 0.5, y + rng.range(-3, 3), r * 1.25, r * 0.66, leaf, rng, { lit: lit + (y / h) * 0.14, small: size < 13 });
      }
      // a sprig hanging down under it
      if (rng.chance(0.4 * d)) {
        const len = rng.int(5, Math.max(6, Math.round(size * 0.9)));
        for (let k = 0; k < len; k++) {
          const yy = to - size * 0.3 + k;
          put(buf, x + Math.sin(k * 0.5) * 1.2, yy, twig[2]);
          if (k % 2) for (const s of [-1, 1]) put(buf, x + s * (1 + (k % 3)), yy, leaf[clamp(3 + rng.int(-1, 2), 0, 6)]);
        }
      }
    }
    // the sky, what you can see of it: a chink here and there, the leaves round it lit right through
    const blue = ['#ffffff', '#eafaff', '#c6ecfb'].map(C), bright = hazy(['#b9e860', '#e2f79a'], haze * 0.5);
    for (let i = 0; i < sky; i++) {
      const x = rng.int(0, TILE - 1), d = deep(x);
      if (d < 0.12) continue;
      const y = rng.range(1, h * (0.2 + 0.5 * d)), n = rng.int(2, 8);
      let px = x, py = y;
      const spots = [];
      for (let k = 0; k < n; k++) {
        spots.push([px, py]);
        px += rng.int(-1, 2);
        py += rng.int(-1, 1);
      }
      for (const [a, b] of spots) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1]]) if (rng.chance(0.7)) put(buf, a + dx, b + dy, bright[rng.int(0, 1)]);
      for (const [a, b] of spots) put(buf, a, b, rng.pick(blue));
    }
    return buf.toCanvas();
  }

  // --- sprites ------------------------------------------------------------------------------------------

  const cache = new Map();
  /** A sprite painted once (and then kept). */
  function kept(name, make) {
    let c = cache.get(name);
    if (!c) {
      c = make();
      if (c instanceof PixelBuffer) c = c.toCanvas();
      cache.set(name, c);
    }
    return c;
  }

  const rim = (n) => Color.darkenInt(n, 0.42);

  /** A vine hanging from (x, y), n px long, with a leaf out of it every few. */
  function vine(b, x, y, n, rng, ramp) {
    const ph = rng.range(0, TAU);
    for (let k = 0; k < n; k++) {
      const xx = x + Math.sin(k * 0.09 + ph) * 2.2;
      b.set(xx, y + k, ramp[1]);
      if (k % 4 === 1) {
        const s = (k >> 2) % 2 ? 1 : -1, c = ramp[rng.int(3, 5)];
        b.set(xx + s, y + k, c);
        b.set(xx + s * 2, y + k, c);
        b.set(xx + s, y + k + 1, ramp[2]);
      }
    }
  }

  const TREE = { w: 190, h: 300 };
  /**
   * One of the big trees, close up (its foot on the canvas's bottom row but FOOT; x: the middle): bark in ridges, moss down
   * its shaded side, roots out over the ground - and it goes straight up out of the top of the screen.
   */
  function bigTree(seed) {
    const rng = new Utils.Random(400 + seed);
    const W = TREE.w, H = TREE.h;
    const b = new PixelBuffer(W, H);
    const bark = BARK.map(C), moss = MOSS.map(C), leaf = LEAF.map(C);
    const w0 = rng.range(32, 50), cx = W / 2, foot = H - 9, lean = rng.range(-0.02, 0.02), ph = rng.range(0, TAU);
    const mid = (y) => cx + lean * (foot - y) + Math.sin((foot - y) * 0.012 + ph) * 2.6;
    const half = (y) => (w0 / 2) * (0.86 + 0.14 * Math.min(1, (y + 60) / H) + 0.8 * Math.exp(-(foot - y) / 17)) + (noise2(y * 0.045, 1, seed) - 0.5) * 4;
    // the roots first: out from the foot of it and down into the ground, knuckled
    const roots = [];
    const n = rng.int(5, 7);
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1, out = Math.min(W * 0.36, rng.range(0.9, 1.6) * w0 * (i < 2 ? 1 : 0.75));
      roots.push({ side, out, th: rng.range(8, 13) * (i < 2 ? 1.1 : 0.8), up: rng.range(12, 24), drop: rng.range(0, 7), ph: rng.range(0, TAU) });
    }
    for (const r of roots) {
      const x0 = cx + r.side * w0 * 0.3;
      for (let k = 0; k <= r.out; k++) {
        const t = k / r.out;
        const yy = foot - r.up * (1 - t) * (1 - t) + r.drop * t + Math.sin(k * 0.23 + r.ph) * 1.3, th = Math.max(1.4, r.th * (1 - t * 0.85));
        for (let j = -th / 2; j <= th / 2 + 1; j++) {
          const v = (j + th / 2) / th; // 0 along its top
          const x = x0 + r.side * k, y = yy + j;
          const L = 0.72 - v * 0.62 + (r.side > 0 ? 0.08 : -0.06);
          const mossy = v < 0.5 + ragged(x, y, seed) && noise2(x * 0.16, 3, seed + 9) > 0.42;
          b.set(x, y, shadeAt(mossy ? moss : bark, mossy ? L + 0.08 : L, Math.floor(x), Math.floor(y)));
        }
      }
    }
    // the trunk
    for (let y = 0; y <= foot; y++) {
      const m = mid(y), hw = half(y), up = foot - y;
      for (let x = Math.round(m - hw); x < Math.round(m + hw); x++) {
        const u = (x - (m - hw)) / (hw * 2);
        // bark: long ridges, winding a little on the way up, with dark cracks between them
        const twist = u * 6.5 + noise2(x * 0.05, y * 0.018, seed) * 2.4;
        const ridge = Math.abs((twist % 1) - 0.5) * 2; // 0 in the middle of a ridge... 1 in a crack
        let L = 0.15 + Math.pow(u, 0.85) * 0.62 - Math.pow(ridge, 3) * 0.36 + (noise2(x * 0.5, y * 0.07, seed + 2) - 0.5) * 0.24;
        if (u > 0.9) L += 0.1;
        if (u < 0.07) L -= 0.1;
        L += Math.max(0, 1 - y / 130) * 0.2; // (brighter, up where the light is)
        const mossy = noise2(x * 0.11, y * 0.035, seed + 5) + (1 - u) * 0.36 + Math.max(0, 1 - up / 46) * 0.26 + ragged(x, y, seed);
        if (mossy > 0.86) b.set(x, y, shadeAt(moss, L * 0.9 + 0.1 + (mossy < 0.92 ? -0.14 : 0.04), x, y)); // (darker at its edge: it's thick)
        else b.set(x, y, grainAt(bark, L, x, y));
      }
    }
    // a knot, or a hollow
    if (rng.chance(0.6)) {
      const ky = rng.range(110, 225), kx = mid(ky) + rng.range(-0.1, 0.35) * w0 * 0.5, rx = rng.range(3, 5.5), ry = rx * rng.range(1.2, 1.7);
      b.ellipse(kx, ky, rx + 1.6, ry + 1.6, bark[3]);
      b.ellipse(kx - 0.6, ky + 0.4, rx + 0.6, ry + 0.6, bark[1]);
      b.ellipse(kx - 0.4, ky + 0.4, rx - 0.6, ry - 0.8, C('#150f14'));
    }
    // shelves of fungus up one side
    if (rng.chance(0.7)) {
      const side = rng.chance(0.5) ? 1 : -1;
      let y = rng.range(130, 200);
      const cap = rng.pick([['#e8c88a', '#c08a4a', '#f6e6bc'], ['#e88a4a', '#b4562a', '#f8c084']]).map(C);
      for (let i = rng.int(2, 4); i > 0; i--) {
        const rx = rng.range(4, 7), ex = mid(y) + side * half(y);
        for (let k = -rx; k <= rx; k++) {
          const t = Math.sqrt(Math.max(0, 1 - (k / rx) ** 2)) * 3;
          for (let j = 0; j <= t; j++) b.set(ex + k * 0.9, y - j, j > t - 1.2 ? cap[2] : cap[0]);
          b.set(ex + k * 0.9, y + 1, cap[1]);
        }
        y += rng.range(7, 13);
      }
    }
    b.outline(rim);
    // a low bough, leafy
    for (let i = rng.int(0, 2); i > 0; i--) {
      const by = rng.range(44, 120), dir = i % 2 ? 1 : -1, len = rng.range(26, 46), x0 = mid(by) + dir * half(by) * 0.8;
      for (let s = 0; s < len; s++) {
        const yy = by - s * 0.5 + Math.sin(s * 0.15) * 2, th = Math.max(1, Math.round(5 * (1 - s / len) + 1));
        for (let j = 0; j < th; j++) b.set(x0 + dir * s, yy + j, j === 0 ? bark[4] : j === th - 1 ? bark[0] : bark[2]);
      }
      const ex = x0 + dir * len, ey = by - len * 0.5;
      for (const [dx, dy, r] of [[-dir * 10, 5, 11], [dir * 4, 3, 12], [-dir * 2, -5, 13]]) clump(b, ex + dx, ey + dy, r * 1.2, r * 0.75, leaf, rng);
    }
    // vines
    for (let i = rng.int(1, 3); i > 0; i--) {
      const vx = cx + rng.range(-0.5, 0.5) * w0 * 0.9;
      vine(b, vx, 0, rng.int(60, 190), rng, leaf);
    }
    // ferns and grass round its feet
    for (let i = 0; i < 15; i++) {
      const gx = cx + ((i + rng.next()) / 7.5 - 1) * w0 * 1.15;
      clump(b, gx, foot + rng.range(0, 5), rng.range(5, 9), rng.range(2.6, 5), leaf, rng, { lit: 0.03, flat: H - 2 });
    }
    return b;
  }

  /** A young tree: a thin stem, a few tufts of leaves. */
  function saplingTree(seed) {
    const rng = new Utils.Random(700 + seed);
    const H = rng.int(44, 78), W = 46;
    const b = new PixelBuffer(W, H);
    const bark = BARK.map(C), leaf = LEAF.map(C);
    const cx = W / 2, lean = rng.range(-0.12, 0.12);
    const at = (y) => cx + lean * (H - y) + Math.sin(y * 0.09 + seed) * 1.2;
    for (let y = 10; y < H; y++) {
      b.set(at(y), y, bark[2]);
      b.set(at(y) + 1, y, bark[4]);
      if (y > H * 0.6) b.set(at(y) - 1, y, bark[1]);
    }
    for (let i = rng.int(4, 6); i > 0; i--) {
      const y = rng.range(8, H * 0.62), s = i % 2 ? 1 : -1, len = rng.range(4, 12);
      b.line(at(y), y + 4, at(y) + s * len, y, bark[2]);
      clump(b, at(y) + s * len, y - 1, rng.range(6, 9), rng.range(3.5, 5.5), leaf, rng, { lit: 0.04 });
    }
    clump(b, at(8), 8, 9, 6, leaf, rng, { lit: 0.1 });
    return b;
  }

  function bushSprite(seed) {
    const rng = new Utils.Random(800 + seed);
    const W = rng.int(34, 62), H = Math.round(W * rng.range(0.46, 0.6));
    const b = new PixelBuffer(W, H);
    const leaf = LEAF.map(C);
    const n = rng.int(3, 5), clumps = [];
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, r = H * rng.range(0.4, 0.54) * (1 - Math.abs(t - 0.5) * 0.5);
      const at = [W * (0.12 + 0.76 * t), H - r * 0.82, Math.min(r * 1.35, W * 0.3), r];
      clump(b, at[0], at[1] - 1, at[2] + 1.2, at[3] + 0.8, leaf.slice(0, 3), rng, { flat: H - 2, n: 0.6 });
      clumps.push(at);
    }
    for (const at of clumps) clump(b, ...at, leaf, rng, { flat: H - 2 });
    // berries, or blossom
    const kind = seed % 4;
    if (kind < 2) {
      const cols = kind ? ['#ff6a6a', '#c8283c'] : ['#ffffff', '#ffe27a'];
      for (let i = 0; i < 9; i++) {
        const x = rng.int(5, W - 6), y = rng.int(4, H - 6);
        if (!b.get(x, y)) continue;
        b.set(x, y, C(cols[0]));
        b.set(x + 1, y, C(cols[kind ? 1 : 0]));
        b.set(x, y + 1, C(cols[1]));
      }
    }
    return b;
  }

  function fernSprite(seed) {
    const rng = new Utils.Random(900 + seed);
    const W = 44, H = rng.int(18, 27);
    const b = new PixelBuffer(W, H);
    const leaf = LEAF.map(C);
    const n = rng.int(6, 8);
    for (let i = 0; i < n; i++) {
      // a frond: up, over, and down again, a leaflet off it on both sides at every other step
      const t = n === 1 ? 0.5 : i / (n - 1), a = lerp(-1, 1, t), len = rng.range(0.8, 1.05) * H * (1.1 - Math.abs(a) * 0.1);
      const back = i % 2 === 0;
      for (let k = 0; k < len; k++) {
        const q = k / len;
        const x = W / 2 + a * (k * 0.72 + q * q * 5), y = H - 2 - (Math.sin(Math.min(1, q * 1.1) * 1.85) * len * 0.82 * (1 - Math.abs(a) * 0.32));
        const c = leaf[back ? 3 : q > 0.45 ? 6 : 5];
        b.set(x, y, leaf[back ? 2 : 4]);
        if (k % 2 === 0 && k > 2) {
          const lf = Math.max(1, Math.round(3.4 * (1 - q)));
          for (let j = 1; j <= lf; j++) {
            b.set(x + j * 0.5 * Math.sign(a || 1), y - j * 0.5 - 0.5, c);
            b.set(x - j * 0.3 * Math.sign(a || 1), y + j * 0.8, leaf[back ? 2 : 4]);
          }
        }
      }
    }
    return b;
  }

  /** Long grass: a tuft of blades. */
  function tuftSprite(seed) {
    const rng = new Utils.Random(1000 + seed);
    const W = rng.int(14, 26), H = rng.int(8, 15);
    const b = new PixelBuffer(W, H);
    const leaf = LEAF.map(C);
    for (let i = 0; i < W * 0.7; i++) {
      const x = rng.range(2, W - 3), len = rng.range(0.4, 1) * (H - 1), bend = rng.range(-0.3, 0.3) + (x / W - 0.5) * 0.4, c = leaf[rng.int(2, 5)];
      for (let k = 0; k < len; k++) b.set(x + bend * k * (k / len), H - 1 - k, k > len - 2 ? leaf[6] : c);
    }
    return b;
  }

  const PETALS = [['#ffffff', '#ffd84a'], ['#ffe27a', '#e8922a'], ['#f4a6d8', '#ffe8a0'], ['#a6c8ff', '#ffffff'], ['#ff8a7a', '#ffe27a']];
  function flowersSprite(seed) {
    const rng = new Utils.Random(1100 + seed);
    const W = 26, H = 16;
    const b = new PixelBuffer(W, H);
    const leaf = LEAF.map(C), [petal, eye] = PETALS[seed % PETALS.length].map(C);
    for (let i = 0; i < 12; i++) {
      const x = rng.int(1, W - 2);
      for (let k = rng.int(2, 5); k > 0; k--) b.set(x + (k > 2 ? 1 : 0), H - k, leaf[rng.int(2, 4)]);
    }
    for (let i = rng.int(4, 6); i > 0; i--) {
      const x = rng.int(4, W - 5), y = rng.int(3, 9);
      b.vline(x, y, H - 1, leaf[3]);
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) b.set(x + dx, y + dy, petal);
      b.set(x, y, eye);
    }
    return b;
  }

  function toadstoolsSprite(seed) {
    const rng = new Utils.Random(1200 + seed);
    const W = 30, H = 20;
    const b = new PixelBuffer(W, H);
    const red = seed % 2 === 0;
    const cap = (red ? ['#8e1f2c', '#d03a36', '#f2705a'] : ['#7a4a2a', '#b07a44', '#dcae74']).map(C), stem = ['#c8b896', '#f2ead2'].map(C), spot = C('#fff8ea');
    for (let i = rng.int(2, 4); i > 0; i--) {
      const r = rng.range(2.6, 5.4), x = rng.range(r + 2, W - r - 3), y = H - rng.range(5, 12);
      b.rect(x - 1, y, 3, H - y, stem[1]);
      b.vline(x - 1, y, H - 1, stem[0]);
      for (let k = -r; k <= r; k++) {
        const t = Math.sqrt(Math.max(0, 1 - (k / r) ** 2)) * r * 0.85;
        for (let j = 0; j <= t; j++) b.set(x + k, y - j, j > t - 1.3 ? cap[2] : k < -r * 0.3 ? cap[0] : cap[1]);
        b.set(x + k, y + 1, cap[0]);
      }
      if (red) for (const [dx, dy] of [[-r * 0.5, -1], [r * 0.3, -r * 0.5], [r * 0.6, -1]]) b.set(x + dx, y + dy, spot);
    }
    b.outline(rim);
    return b;
  }

  function rockSprite(seed) {
    const rng = new Utils.Random(1300 + seed);
    const W = rng.int(26, 52), H = Math.round(W * rng.range(0.42, 0.58));
    const b = new PixelBuffer(W, H);
    const rock = ROCK.map(C), moss = MOSS.map(C);
    for (let x = 1; x < W - 1; x++) {
      const t = (x / (W - 1)) * 2 - 1;
      const top = H - Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(t), 2.4))) * (H - 2) + (noise2(x * 0.2, 1, seed) - 0.5) * 4;
      for (let y = Math.max(0, Math.round(top)); y < H; y++) {
        const d = y - top;
        const facet = noise2(x * 0.11 + y * 0.05, y * 0.1, seed + 3) - 0.5;
        const L = 0.6 + t * 0.22 - (d / H) * 0.5 + facet * 0.34;
        const mossy = d < 3 + noise2(x * 0.25, 5, seed) * 9 - 2;
        b.set(x, y, shadeAt(mossy ? moss : rock, mossy ? 0.72 + t * 0.16 - d * 0.05 : L, x, y));
      }
    }
    b.outline(rim);
    return b;
  }

  function stumpSprite(seed) {
    const rng = new Utils.Random(1400 + seed);
    const W = 52, H = 30;
    const b = new PixelBuffer(W, H);
    const bark = BARK.map(C), moss = MOSS.map(C), leaf = LEAF.map(C);
    const cx = W / 2, w0 = rng.range(11, 14), top = rng.int(7, 11);
    for (let y = top; y < H; y++) {
      const hw = w0 * (1 + 0.8 * Math.exp(-(H - y) / 5)) + (noise2(y * 0.3, 1, seed) - 0.5) * 2;
      for (let x = Math.round(cx - hw); x <= Math.round(cx + hw); x++) {
        const u = (x - (cx - hw)) / (hw * 2), ridge = Math.abs(((u * 6 + noise2(x * 0.1, y * 0.06, seed)) % 1) - 0.5);
        const mossy = noise2(x * 0.15, y * 0.12, seed + 2) + (1 - u) * 0.3 > 0.82;
        b.set(x, y, shadeAt(mossy ? moss : bark, 0.16 + u * 0.6 - ridge * 0.3 + (mossy ? 0.2 : 0), x, y));
      }
    }
    // the cut top of it, ring in ring
    b.ellipse(cx, top, w0 + 1, 4, bark[3]);
    b.ellipse(cx, top, w0 - 1, 3, C('#d8b87c'));
    b.ellipse(cx, top, w0 - 4, 2, C('#b8924e'));
    b.ellipse(cx, top, w0 - 7, 1, C('#d8b87c'));
    b.outline(rim);
    for (let i = 0; i < 4; i++) clump(b, cx + rng.range(-1.4, 1.4) * w0, H - 3, 6, 3.4, leaf, rng, { lit: 0.05, flat: H - 2 });
    return b;
  }

  function logSprite(seed) {
    const rng = new Utils.Random(1500 + seed);
    const W = rng.int(76, 104), H = 28, r = rng.range(7, 9);
    const b = new PixelBuffer(W, H);
    const bark = BARK.map(C), moss = MOSS.map(C), leaf = LEAF.map(C);
    const cy = H - r - 3;
    for (let x = 8; x < W - 4; x++) {
      const rr = r * (1 - 0.12 * (x / W)) + (noise2(x * 0.12, 1, seed) - 0.5) * 1.6;
      for (let y = Math.round(cy - rr); y <= cy + rr; y++) {
        const v = (y - (cy - rr)) / (rr * 2);
        const mossy = v < 0.5 && noise2(x * 0.09, y * 0.1, seed + 4) > 0.36;
        const ridge = Math.abs(((v * 4 + noise2(x * 0.03, y * 0.2, seed)) % 1) - 0.5);
        b.set(x, y, shadeAt(mossy ? moss : bark, 0.78 - v * 0.7 - ridge * 0.16, x, y));
      }
    }
    // its broken end
    b.ellipse(9, cy, 4.6, r, bark[2]);
    b.ellipse(9, cy, 3.4, r - 1.6, C('#c8a468'));
    b.ellipse(8.6, cy, 2.2, r - 3.6, C('#8a6636'));
    b.outline(rim);
    for (let i = 0; i < 7; i++) clump(b, rng.range(12, W - 12), rng.chance(0.4) ? cy - r : H - 3, rng.range(4, 7), rng.range(2, 3.6), leaf, rng, { lit: 0.06, flat: H - 2 });
    return b;
  }

  // --- right by the camera ------------------------------------------------------------------------------

  const FORE = { w: 150, h: 372 };
  /** A tree right by the camera: nearly all in the dark, a thread of light down its lit edge, ivy up it. It goes by in front of you. */
  function foreSprite(seed) {
    const rng = new Utils.Random(1600 + seed);
    const W = FORE.w, H = FORE.h;
    const b = new PixelBuffer(W, H);
    const dark = DARK.map(C), bark = ['#141316', '#1e1b1c', '#2b2623', '#3d352b', '#5c5136', '#87794a'].map(C);
    const w0 = rng.range(52, 74), cx = W / 2, ph = rng.range(0, TAU), lean = rng.range(-0.03, 0.03);
    for (let y = 0; y < H; y++) {
      const m = cx + lean * (H - y) + Math.sin(y * 0.011 + ph) * 4, hw = (w0 / 2) * (0.92 + 0.5 * Math.exp(-(H - y) / 34)) + (noise2(y * 0.03, 1, seed) - 0.5) * 5;
      for (let x = Math.round(m - hw); x < m + hw; x++) {
        const u = (x - (m - hw)) / (hw * 2);
        const twist = u * 5.5 + noise2(x * 0.03, y * 0.012, seed) * 2.2, ridge = Math.abs((twist % 1) - 0.5) * 2;
        let L = 0.1 + u * 0.36 - ridge * ridge * 0.16 + (noise2(x * 0.3, y * 0.05, seed + 2) - 0.5) * 0.14;
        if (u > 0.93) L += 0.42;
        else if (u > 0.86) L += 0.16;
        const mossy = noise2(x * 0.06, y * 0.022, seed + 5) + (1 - u) * 0.24 + ragged(x, y, seed) > 0.82;
        b.set(x, y, mossy ? shadeAt(dark, L * 1.25, x, y) : grainAt(bark, L, x, y));
      }
    }
    // ivy, up and round it
    for (let i = rng.int(1, 2); i > 0; i--) {
      const s = rng.range(0, TAU), k0 = rng.range(0.018, 0.03);
      for (let y = 0; y < H; y += 5) {
        const x = cx + Math.sin(y * k0 + s) * w0 * 0.42;
        clump(b, x, y, rng.range(3, 6), rng.range(2.4, 4), dark, rng, { lit: 0.08 });
      }
    }
    // ferns at its foot
    for (let i = 0; i < 9; i++) clump(b, cx + rng.range(-1, 1) * 62, H - rng.range(4, 18), rng.range(9, 16), rng.range(5, 9), dark, rng);
    return b;
  }

  /** The plants right by the camera, along the bottom: TILE wide, h high, nearly black. */
  function lip(h, seed) {
    const buf = new PixelBuffer(TILE, h);
    const rng = new Utils.Random(seed);
    const dark = DARK.map(C);
    const top = (x) => {
      const a = (TAU * x) / TILE;
      return h * (0.62 - 0.22 * Math.sin(a * 4 + seed) - 0.16 * Math.sin(a * 9 + 1) - 0.08 * Math.sin(a * 17));
    };
    for (let x = 0; x < TILE; x += 6) {
      const y = top(x), r = rng.range(8, 15);
      for (let yy = y; yy < h + 6; yy += 6) clump(buf, x, yy + 5, r, r * 0.6, dark, rng, { lit: yy === y ? 0.12 : -0.16 });
      // blades, and the odd frond standing up out of it
      if (rng.chance(0.5)) {
        const len = rng.int(6, 15), bend = rng.range(-0.5, 0.5), c = dark[rng.int(2, 4)];
        for (let k = 0; k < len; k++) put(buf, x + bend * k * (k / len), y + 3 - k, c);
      }
    }
    return buf.toCanvas();
  }

  /** Leaves hanging in front of the camera, along the top: TILE wide, h deep, dark, with light caught in their edges. */
  function fringe(h, seed) {
    const buf = new PixelBuffer(TILE, h);
    const rng = new Utils.Random(seed);
    const dark = ['#0f231d', '#173526', '#23502f', '#37743a', '#62a441', '#a9d85a'].map(C);
    const deep = (x) => {
      const a = (TAU * x) / TILE;
      return clamp(0.3 + 0.42 * Math.sin(a * 3 + seed) + 0.3 * Math.sin(a * 7 + 2) + 0.16 * Math.sin(a * 15), 0, 1);
    };
    for (let x = 0; x < TILE; x += 8) {
      const d = deep(x);
      if (d < 0.06) continue;
      for (let y = -4; y < h * d * 0.8; y += 7) clump(buf, x + rng.range(-5, 5), y, rng.range(8, 13), rng.range(5, 7), dark, rng, { lit: -0.06 + (y / h) * 0.1 });
      if (d > 0.5 && rng.chance(0.3)) {
        const n = Math.round(h * d * 0.8 + rng.range(4, 14));
        for (let k = 0; k < n; k++) {
          put(buf, x + Math.sin(k * 0.2) * 1.4, k, dark[1]);
          if (k % 4 === 0) for (const s of [-1, 1]) { put(buf, x + s, k, dark[3]); put(buf, x + s * 2, k + 1, dark[2]); }
        }
      }
    }
    return buf.toCanvas();
  }

  /** The way you'd have come: one tree, as wide as a house. Its edge (EDGE px in from the right of the canvas), and bark all the way back. */
  const GIANT = { w: 470, edge: 46 };
  function giantSprite(h) {
    const W = GIANT.w;
    const b = new PixelBuffer(W, h);
    const bark = BARK.map(C), moss = MOSS.map(C), leaf = LEAF.map(C);
    const rng = new Utils.Random(77);
    const edge = (y) => W - GIANT.edge + 30 * Math.exp(-(h - y) / 15) + (noise2(y * 0.03, 1, 8) - 0.5) * 7;
    for (let y = 0; y < h; y++) {
      const e = edge(y);
      for (let x = 0; x < e; x++) {
        const out = e - x; // how far in from its edge
        const turn = Math.exp(-out / 70); // (it's round: the bark turns away from you toward the edge, and catches the light)
        const twist = x * lerp(0.05, 0.14, turn) + noise2(x * 0.016, y * 0.01, 5) * 4;
        const ridge = Math.abs((((twist % 1) + 1) % 1) - 0.5) * 2;
        let L = 0.22 + turn * 0.46 - ridge * ridge * 0.3 + (noise2(x * 0.25, y * 0.06, 3) - 0.5) * 0.28;
        if (out < 3) L -= 0.25;
        const mossy = noise2(x * 0.035, y * 0.018, 12) + Math.max(0, 1 - (h - y) / 70) * 0.35 + (1 - turn) * 0.1 + ragged(x, y, 6);
        b.set(x, y, mossy > 0.72 ? shadeAt(moss, L + (mossy < 0.78 ? -0.06 : 0.12), x, y) : grainAt(bark, L, x, y));
      }
    }
    for (let i = 0; i < 12; i++) vine(b, rng.range(20, W - 60), 0, rng.int(60, h - 40), rng, leaf);
    for (let i = 0; i < 46; i++) clump(b, rng.range(0, W - 8), h - rng.range(1, 8), rng.range(8, 14), rng.range(4, 8), leaf, rng, { flat: h - 2 });
    return b;
  }

  // --- sunlight -------------------------------------------------------------------------------------------

  const SLANT = 0.46; // how far across a beam goes for every px it comes down (toward the left)
  /** The colour of the light at strength k (0-1), to add to what's there. */
  const glowInt = (k, r = 255, g = 240, b = 150) => ((255 << 24) | (Math.round(b * k) << 16) | (Math.round(g * k) << 8) | Math.round(r * k)) >>> 0;

  /** A shaft of sunlight, w px wide where it lands, coming down h px at a slant from the right: rays within rays, its edges soft (dithered). */
  function beamSprite(w, h, seed) {
    const W = Math.ceil(w + h * SLANT) + 4;
    const b = new PixelBuffer(W, h);
    for (let y = 0; y < h; y++) {
      const t = y / h, ww = w * (0.62 + 0.38 * t), x0 = (h - y) * SLANT + (w - ww) / 2;
      for (let x = 0; x < ww; x++) {
        const u = x / ww;
        const rays = 0.55 + 0.45 * noise2(u * 6, 0.3, seed) + 0.25 * (noise2(u * 17, 1.7, seed) - 0.5);
        const k = Math.pow(Math.sin(u * Math.PI), 0.7) * rays * (0.85 - 0.35 * t);
        // (in steps, dithered from one to the next)
        const s = k * 6, L = Math.floor(s) + (s % 1 > bayer(Math.floor(x0 + x), y) ? 1 : 0);
        if (L > 0) b.set(x0 + x, y, glowInt(Math.min(1, L / 6)));
      }
    }
    return b;
  }

  /** Where one lands: a patch of light on the ground. */
  function poolSprite(w) {
    const h = Math.max(5, Math.round(w * 0.17));
    const b = new PixelBuffer(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const d = Math.hypot((x + 0.5 - w / 2) / (w / 2), (y + 0.5 - h / 2) / (h / 2)) + (noise2(x * 0.16, y * 0.4, w) - 0.5) * 0.5;
        const s = clamp((1 - d) * 1.9, 0, 1) * 4, L = Math.floor(s) + (s % 1 > bayer(x, y) ? 1 : 0);
        if (L > 0) b.set(x, y, glowInt(Math.min(1, L / 4), 235, 250, 130));
      }
    }
    return b;
  }

  // --- marks --------------------------------------------------------------------------------------------------

  /** Where the red blast set you down: the moss burnt away, the earth under it black and cracked, its edge still glowing. */
  function scorchSprite() {
    const W = 112, H = 17;
    const b = new PixelBuffer(W, H);
    const burnt = ['#17110f', '#2a1d17', '#43301f', '#5e4a2c'].map(C), ember = ['#ff9a3a', '#e2483c'].map(C);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const d = Math.hypot((x + 0.5 - W / 2) / (W / 2), (y + 0.5 - H / 2) / (H / 2)) + (noise2(x * 0.15, y * 0.35, 4) - 0.5) * 0.3;
        if (d > 1) continue;
        if (d > 0.8 && bayer(x, y) > (1 - d) * 5) continue;
        b.set(x, y, shadeAt(burnt, d * 0.85 + (noise2(x * 0.5, y, 9) - 0.5) * 0.3, x, y));
        if (d > 0.68 && d < 0.9 && noise2(x * 0.6, y * 1.2, 6) > 0.8) b.set(x, y, ember[(x + y) % 2]);
      }
    }
    return b;
  }

  /** Somebody else's arrow, stuck in the ground a long time (moss on its shaft). */
  function oldArrow(seed) {
    const b = new PixelBuffer(14, 20);
    const lean = [0.25, -0.2, 0.4][seed % 3];
    for (let k = 0; k < 16; k++) b.set(7 + lean * k * 0.6, 19 - k, C(k < 5 ? '#4f7a3a' : k % 5 === 0 ? '#8a6a44' : '#a98a5c'));
    for (let k = 11; k < 17; k++) for (const s of [-1, 1]) b.set(7 + lean * k * 0.6 + s, 19 - k, C(k % 2 ? '#c8ccd4' : '#8e94a4'));
    b.outline(rim);
    return b;
  }

  // --- moving things ----------------------------------------------------------------------------------------------

  const FALL = [['#9bd554', '#5c9a3c'], ['#e8c84a', '#b4862c'], ['#d88a3a', '#9a5626'], ['#6cb544', '#3c7a36']];
  const FALLING = [[[0, 1], [1, 0], [2, 0], [1, 1]], [[0, 0], [1, 0], [2, 0]], [[0, 0], [1, 0], [1, 1], [2, 1]], [[1, 0], [1, 1], [1, 2]]];
  function leafSprite(kind, f) {
    const b = new PixelBuffer(3, 3);
    FALLING[f % 4].forEach(([x, y], i) => b.set(x, y, C(FALL[kind % 4][i === 0 ? 1 : 0])));
    return b;
  }

  const WINGS = [['#ffd84a', '#e8922a'], ['#8ad0ff', '#3a7ac8'], ['#ffffff', '#c8d0e8'], ['#ff9a7a', '#c8483c']];
  /** A butterfly, its wings open (0), half (1) or shut (2). */
  function butterflySprite(kind, f) {
    const b = new PixelBuffer(7, 6);
    const [a, d] = WINGS[kind % 4].map(C), ink = C('#2a2024');
    const w = [3, 2, 1][f % 3];
    for (let k = 1; k <= w; k++) {
      b.set(3 - k, 1, a); b.set(3 + k, 1, a);
      b.set(3 - k, 2, a); b.set(3 + k, 2, a);
      if (k < w) { b.set(3 - k, 3, d); b.set(3 + k, 3, d); }
    }
    b.vline(3, 1, 4, ink);
    return b;
  }

  /** A bird, far off: wings up, level, down. */
  function birdSprite(f) {
    const b = new PixelBuffer(11, 7);
    const c = C('#3c5a44'), y = [-2, 0, 2][f % 3];
    b.hline(4, 6, 3, c);
    b.line(4, 3, 1, 3 + y, c); b.line(6, 3, 9, 3 + y, c);
    b.set(0, 3 + y, c); b.set(10, 3 + y, c);
    return b;
  }

  function acornSprite() {
    const b = new PixelBuffer(7, 8);
    b.ellipse(3.5, 4.6, 2.6, 2.8, C('#b4762e'));
    b.vline(2, 4, 5, C('#e0a85a'));
    b.rect(1, 2, 5, 2, C('#6a4426'));
    b.set(2, 2, C('#8e6238')); b.set(4, 2, C('#8e6238'));
    b.set(3, 1, C('#4a2e1a'));
    b.outline(rim);
    return b;
  }

  NT.ForestArt = {
    TILE, LEAF, BARK, MOSS, EARTH, HAZE, SUN, SLANT, TREE, FORE, GIANT,
    light, trunks, canopy, lip, fringe, noise2, shadeAt, clump, put, mixInt,
    tree: (s) => kept('tree' + s, () => bigTree(s)),
    sapling: (s) => kept('sapling' + s, () => saplingTree(s)),
    bush: (s) => kept('bush' + s, () => bushSprite(s)),
    fern: (s) => kept('fern' + s, () => fernSprite(s)),
    tuft: (s) => kept('tuft' + s, () => tuftSprite(s)),
    flowers: (s) => kept('flowers' + s, () => flowersSprite(s)),
    toadstools: (s) => kept('toadstools' + s, () => toadstoolsSprite(s)),
    rock: (s) => kept('rock' + s, () => rockSprite(s)),
    stump: (s) => kept('stump' + s, () => stumpSprite(s)),
    log: (s) => kept('log' + s, () => logSprite(s)),
    foreTree: (s) => kept('fore' + s, () => foreSprite(s)),
    giant: (h) => kept('giant' + h, () => giantSprite(h)),
    beam: (w, h, s) => kept('beam' + w + ',' + h + ',' + s, () => beamSprite(w, h, s)),
    pool: (w) => kept('pool' + w, () => poolSprite(w)),
    scorch: () => kept('scorch', scorchSprite),
    oldArrow: (s) => kept('oldArrow' + (s % 3), () => oldArrow(s)),
    leaf: (kind, f) => kept('leaf' + (kind % 4) + (f % 4), () => leafSprite(kind, f)),
    butterfly: (kind, f) => kept('butterfly' + (kind % 4) + (f % 3), () => butterflySprite(kind, f)),
    bird: (f) => kept('bird' + (f % 3), () => birdSprite(f)),
    acorn: () => kept('acorn', acornSprite),
  };
})(window.NT);
