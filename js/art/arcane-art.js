/*
 * Arcane dimension art, drawn in code: the place a mage ends up (js/game/play/arcane.js).
 *
 *   the sky     sky(h): purple, deep at the top and glowing pink down by the clouds, a smear of nebula across it,
 *               and stars. planet(): a big ringed one, hanging there. sigil(r, seed): a rune circle the size of a
 *               town, written across the sky (the place turns it: the bright marks going round are its own)
 *   far off     clouds({...}): the sea of cloud everything floats over (TILE wide: it wraps). spires({...}): crystals
 *               the size of mountains, coming up out of it. isle(seed, size, haze): a floating island - rock tapering
 *               to a point underneath, roots and crystals hanging off it, and on top grass, crystals, ruins, odd
 *               trees (its .top and .fall say where its grass is and where mana pours off it; .room is the space
 *               left over the top of it, for what's on it)
 *   underfoot   (the ground itself is painted by the place.) crystal(seed), rock(seed), stone(seed) (a standing stone
 *               with runes cut in it), arch(seed) (a broken one), pillar(seed), shroom(seed) (glowing), tree(seed) (a
 *               crystal tree), tuft(seed) (glowing grass), bloom(seed) (little lantern flowers), pebbles(seed) (they
 *               float), floater(seed, size) (a rock floating about, with a crystal in it). lip(): what's right by the
 *               camera, along the bottom
 *   marks       crater() (where the red blast set you down, still glowing)
 *   light       glow(r, colour): a soft round of it (draw it with 'lighter')
 *
 * The light comes from up on the right (the planet's side). The further off something is, the more of the purple
 * air is in front of it. Everything's cached by its arguments where it gets asked for more than once.
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer, Utils } = NT;
  const C = (h, a) => Color.toInt(h, a);
  const { clamp, TAU } = Utils;
  const bayer = PixelBuffer.bayer;

  const TILE = 1280;
  // dark to light
  const SKY = ['#08041a', '#10072a', '#1a0c3c', '#271250', '#381864', '#4b1f76', '#612886', '#7a3192', '#963d9c', '#b24ea4', '#cc63aa', '#e47eb2', '#f6a0c0'];
  const ROCK = ['#0d0817', '#170f26', '#221836', '#2f2348', '#3f305c', '#524172', '#6a5689', '#8670a2'];
  const MOSS = ['#0b2932', '#0f4144', '#145c56', '#1c7d6c', '#2aa384', '#4ccb9c', '#94f2c4'];
  const CLOUD = ['#2a1248', '#3b1a60', '#532476', '#70328c', '#94459e', '#b85cae', '#d878bc', '#f09ccc', '#ffc8e2'];
  const CRYSTAL = {
    violet: ['#1c0e3a', '#35206a', '#5634a4', '#8056d8', '#ac88fc', '#d8c4ff', '#ffffff'],
    cyan: ['#0a2842', '#104c76', '#1a7aa8', '#32aed4', '#78dcf2', '#c4f6ff', '#ffffff'],
    pink: ['#380b32', '#62185a', '#962a84', '#c84aae', '#f07ad0', '#ffc0ea', '#ffffff'],
    gold: ['#382210', '#664216', '#9c6c1e', '#d29e34', '#f4cc62', '#fff0b0', '#ffffff'],
  };
  const KINDS = ['violet', 'cyan', 'pink'];
  const HAZE = '#8a48a6'; // the air between here and anything far off: full of purple
  const BARK = ['#140a1c', '#22122c', '#331c3e', '#472852', '#5e3866'];
  const GLOW = { violet: '#b48cff', cyan: '#7ce4ff', pink: '#ff8ada', gold: '#ffd66a' };

  const ints = (cols) => cols.map((c) => C(c));
  /** A ramp of colours as ints, pushed toward the purple haze by k (0-1). */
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

  /** The same, coming round again every TILE px across: `cells` lumps over it, each `tall` px deep. */
  function wrapNoise(x, y, cells, tall, seed) {
    const fx = (((x % TILE) + TILE) % TILE / TILE) * cells, fy = y / tall;
    const xi = Math.floor(fx), yi = Math.floor(fy), tx = fx - xi, ty = fy - yi;
    const u = tx * tx * (3 - 2 * tx), v = ty * ty * (3 - 2 * ty);
    const at = (a, b) => Utils.hash2((a % cells) + seed * 57, b + seed * 131);
    return (at(xi, yi) * (1 - u) + at(xi + 1, yi) * u) * (1 - v) + (at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u) * v;
  }

  /** Put a pixel down, round the edge and back in the other side (in a layer that wraps). */
  function put(b, x, y, c) {
    y = Math.round(y);
    if (y < 0 || y >= b.h) return;
    x = Math.round(x) % b.w;
    b.data[y * b.w + (x < 0 ? x + b.w : x)] = c;
  }

  const cache = new Map();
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

  /**
   * One crystal: a prism `len` long and `w` wide standing up out of (bx, by) and leaning over, its left face in shade
   * and its right face lit, a bright ridge between them. (set: how to put a pixel down)
   */
  function prism(set, ramp, bx, by, len, w, lean, lit = 0) {
    for (let k = 0; k < len; k++) {
      const t = k / len, y = by - k, cx = bx + lean * k;
      const hw = (w / 2) * (t < 0.72 ? 1 - t * 0.14 : ((1 - t) / 0.28) * 0.9);
      const x0 = Math.round(cx - hw), x1 = Math.max(x0, Math.round(cx + hw) - 1), ridge = Math.round(cx - hw * 0.2);
      set(x0 - 1, y, ramp[0]);
      set(x1 + 1, y, ramp[0]);
      for (let x = x0; x <= x1; x++) set(x, y, shadeAt(ramp, (x < ridge ? 0.34 : 0.68) + t * 0.18 + lit, x, y));
      if (x1 - x0 > 1 && t < 0.92) set(ridge, y, ramp[t > 0.4 ? 5 : 4]);
    }
    set(Math.round(bx + lean * len), by - len, ramp[6]);
  }

  // little rune marks (for stones, the sky's circles), 3 wide and 4 high
  const GLYPHS = [
    ['###', '#..', '#..', '###'], ['#.#', '###', '#.#', '#.#'], ['.#.', '###', '.#.', '#.#'], ['##.', '#.#', '##.', '#..'],
    ['#.#', '.#.', '#.#', '.#.'], ['###', '.#.', '.#.', '#.#'], ['#..', '###', '..#', '###'], ['.##', '#..', '.#.', '##.'],
  ];
  function glyph(set, x, y, g, c) {
    const G = GLYPHS[((g % GLYPHS.length) + GLYPHS.length) % GLYPHS.length];
    for (let r = 0; r < 4; r++) for (let k = 0; k < 3; k++) if (G[r][k] === '#') set(x + k, y + r, c);
  }

  // --- the sky -------------------------------------------------------------------------------------------

  /** The sky, h high: from deep violet at the top to a glow over the clouds, then down into the dark under them. */
  function sky(h) {
    const w = NT.Config.width, b = new PixelBuffer(w, h);
    const cols = ints(SKY), HZ = 212;
    const teal = ints(['#1a2c62', '#1e4a80', '#28709a', '#3e98ae', '#72c4c4', '#b4ece0']);
    const pink = ints(['#3a1462', '#62227e', '#92349a', '#c44eac', '#ee78c0', '#ffb0d8']);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let L = y <= HZ ? Math.pow(y / HZ, 1.25) : 1 - Math.min(1, (y - HZ) / (h - HZ)) * 0.82;
        // the nebula: a smear of colour across the upper sky
        const band = Math.exp(-Math.pow((y - (64 + Math.sin(x / 130) * 26 + Math.sin(x / 47) * 6)) / 40, 2));
        const n = noise2(x / 60, y / 26, 3) * 0.6 + noise2(x / 21, y / 11, 4) * 0.4;
        const k = clamp((n - 0.42) * 2.6, 0, 1) * band;
        if (k > 0.06 && bayer(x, y) < k * 0.9) {
          const which = noise2(x / 110, y / 70, 9) > 0.5 ? teal : pink;
          b.set(x, y, shadeAt(which, 0.2 + k * 0.7 + L * 0.3, x, y));
        } else {
          b.set(x, y, shadeAt(cols, L, x, y));
        }
      }
    }
    // faint stars (the bright ones twinkle: the place draws those)
    const rng = new Utils.Random(77);
    const star = ints(['#a898d8', '#d8c8f8', '#ffd0ec', '#b8e4ff']);
    for (let i = 0; i < 230; i++) {
      const x = rng.int(0, w - 1), y = Math.floor(Math.pow(rng.next(), 1.6) * 196);
      if (y > 150 && rng.chance(0.5)) continue;
      b.set(x, y, star[rng.int(0, 3)]);
    }
    return b;
  }

  /** A big ringed planet, lit from the right: banded violet and teal, its rings round the front of it and behind. */
  function planet() {
    const R = 30, RX = 62, RY = 11, w = RX * 2 + 8, h = R * 2 + 14;
    const b = new PixelBuffer(w, h);
    const cx = w / 2, cy = h / 2;
    const body = ints(['#160c34', '#26174e', '#3c2a6c', '#5a438c', '#8064ac', '#ac92cc', '#dccaec']);
    const band = ints(['#142644', '#1a3e62', '#245c7e', '#3a8296', '#62aeb4', '#a0dcd4', '#e2fff4']);
    const ring = ints(['#3c2450', '#62406c', '#966a8c', '#c898a8', '#ecc8c4', '#fff0e4']);
    const tilt = -0.18, ct = Math.cos(tilt), st = Math.sin(tilt);
    const ringAt = (x, y) => {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
      const u = dx * ct - dy * st, v = dx * st + dy * ct;
      const r = Math.hypot(u / RX, v / RY);
      if (r < 0.6 || r > 1 || Math.abs(r - 0.82) < 0.028 || Math.abs(r - 0.69) < 0.02) return null;
      return { front: v > 0, L: 0.32 + (1 - Math.abs(r - 0.8) * 4) * 0.3 + (u / RX) * 0.3 };
    };
    const disc = (x, y) => {
      const dx = (x + 0.5 - cx) / R, dy = (y + 0.5 - cy) / R;
      return dx * dx + dy * dy <= 1 ? [dx, dy] : null;
    };
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const r = ringAt(x, y), d = disc(x, y);
        if (d) {
          const [dx, dy] = d, nz = Math.sqrt(Math.max(0, 1 - dx * dx - dy * dy));
          const lit = clamp(dx * 0.62 - dy * 0.38 + nz * 0.5, 0, 1);
          const lat = dy + (noise2(x * 0.09, y * 0.45, 4) - 0.5) * 0.22;
          const banded = Math.sin(lat * 8.5) > 0.3;
          let L = lit * 0.92 + 0.04;
          if (r && !r.front && dy < 0) L -= 0.12; // (the rings' shadow across it)
          b.set(x, y, shadeAt(banded ? band : body, L, x, y));
          if (r && r.front) b.set(x, y, shadeAt(ring, r.L, x, y));
        } else if (r) {
          b.set(x, y, shadeAt(ring, r.L - (r.front ? 0 : 0.18), x, y));
        }
      }
    }
    return b;
  }

  /** A rune circle r px round: two rings with runes between them, a dashed one inside, and a star in that. */
  function sigil(r, seed) {
    const s = r * 2 + 7, b = new PixelBuffer(s, s), c = s / 2;
    const ink = C('#ffe6b0'), ink2 = C('#ffb4ea'), set = (x, y, col) => b.set(x, y, col);
    const ring = (rr, col, dash) => {
      for (let a = 0; a < TAU; a += 0.45 / rr) {
        if (dash && Math.floor((a * rr) / 3) % 3 === 0) continue;
        b.set(c + Math.cos(a) * rr, c + Math.sin(a) * rr, col);
      }
    };
    ring(r, ink);
    ring(r - 8, ink);
    ring(r - 20, ink2, true);
    const rng = new Utils.Random(400 + seed), n = Math.round(r / 3.6);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      glyph(set, Math.round(c + Math.cos(a) * (r - 4) - 1), Math.round(c + Math.sin(a) * (r - 4) - 2), rng.int(0, 99), ink);
    }
    // a six-pointed star inside: two triangles
    const sr = r - 20;
    for (let k = 0; k < 2; k++) {
      for (let i = 0; i < 3; i++) {
        const a0 = -Math.PI / 2 + (i * TAU) / 3 + (k ? Math.PI : 0), a1 = a0 + TAU / 3;
        const x0 = c + Math.cos(a0) * sr, y0 = c + Math.sin(a0) * sr, x1 = c + Math.cos(a1) * sr, y1 = c + Math.sin(a1) * sr;
        const len = Math.hypot(x1 - x0, y1 - y0);
        for (let t = 0; t <= len; t += 0.8) b.set(x0 + ((x1 - x0) * t) / len, y0 + ((y1 - y0) * t) / len, ink2);
      }
    }
    return b;
  }

  // --- far off ---------------------------------------------------------------------------------------------

  /**
   * The sea of cloud everything floats over: a TILE-wide band h high, billowing along the top, lit pink on top and
   * violet underneath. haze: how far off (0-1).
   */
  function clouds({ h, seed, haze = 0, lift = 0 }) {
    const b = new PixelBuffer(TILE, h);
    const pal = hazy(CLOUD, haze);
    for (let x = 0; x < TILE; x++) {
      const crest = 3 + (1 - wrapNoise(x, 0, 30, 1, seed)) * h * 0.34 + (1 - wrapNoise(x, 4, 110, 1, seed + 1)) * 5;
      for (let y = Math.floor(crest); y < h; y++) {
        const d = y - crest;
        if (d < 1.2 && bayer(x, y) > 0.5) continue;
        const puff = wrapNoise(x, y, 150, 5, seed + 2), big = wrapNoise(x, y, 44, 12, seed + 3);
        const L = 0.92 + lift - (d / h) * 0.85 + (puff - 0.5) * 0.28 + (big - 0.5) * 0.22 + (d < 2 ? 0.12 : 0);
        b.set(x, y, shadeAt(pal, L, x, y));
      }
    }
    return b;
  }

  /** Crystals the size of mountains, standing up out of the clouds (TILE wide, h high, their feet near the bottom). */
  function spires({ h, seed, haze, n = 6, tall = [80, 190], wide = [12, 30] }) {
    const b = new PixelBuffer(TILE, h);
    const rng = new Utils.Random(600 + seed);
    const set = (x, y, c) => put(b, x, y, c);
    for (let i = 0; i < n; i++) {
      const x = (i + rng.range(0.1, 0.9)) * (TILE / n), kind = rng.pick(KINDS), pal = hazy(CRYSTAL[kind], haze);
      const len = rng.int(tall[0], tall[1]), w = rng.int(wide[0], wide[1]), lean = rng.range(-0.1, 0.1), foot = h - rng.int(2, 10);
      // a glow round it, in the air
      const glow = C(Color.mix(GLOW[kind], HAZE, haze * 0.6), 46);
      for (let k = 0; k < len; k += 1) {
        const cx = x + lean * k, spread = w * 0.9 + 6;
        for (let dx = -spread; dx <= spread; dx++) if (bayer(Math.round(cx + dx), foot - k) < 0.35 * (1 - Math.abs(dx) / spread)) put(b, cx + dx, foot - k, glow);
      }
      prism(set, pal, x, foot, len, w, lean);
      // smaller ones round its foot
      for (let k = 0; k < rng.int(1, 3); k++) prism(set, pal, x + rng.pick([-1, 1]) * rng.range(w * 0.6, w * 1.4), foot + rng.int(0, 4), Math.round(len * rng.range(0.18, 0.4)), Math.max(4, Math.round(w * rng.range(0.4, 0.7))), rng.range(-0.3, 0.3), -0.05);
    }
    return b;
  }

  /**
   * A floating island `size` wide: grass on a gentle dome, rock tapering to a jagged point underneath (in layers), roots
   * and crystals hanging off the bottom of it - and on top of it trees, crystals or ruins. haze: how far off (0-1).
   */
  function isle(seed, size, haze) {
    const rng = new Utils.Random(900 + seed);
    const room = Math.round(size * 0.62) + 12; // (over the top of it, for what's on it)
    const top = Math.max(8, Math.round(size * 0.3)) + room, under = Math.round(size * rng.range(0.45, 0.7));
    const w = size + 8, h = top + under + Math.round(size * 0.12) + 8;
    const b = new PixelBuffer(w, h);
    const rock = hazy(ROCK, haze), moss = hazy(MOSS, haze), crys = hazy(CRYSTAL[rng.pick(KINDS)], haze), bark = hazy(BARK, haze);
    const set = (x, y, c) => b.set(x, y, c);
    // the rock, and the grass along its top (hanging over the edges a little)
    const x0 = 4, x1 = 4 + size - 1;
    for (let x = x0; x <= x1; x++) {
      const t = ((x - x0) / (x1 - x0)) * 2 - 1;
      const depth = under * Math.pow(1 - Math.abs(t), 0.75) * (0.8 + noise2(x * 0.11, 1, seed) * 0.4) + (noise2(x * 0.6, 2, seed) - 0.5) * 3;
      const lip = top - Math.round((1 - t * t) * Math.max(2, size * 0.04) + noise2(x * 0.3, 5, seed) * 2);
      for (let y = lip; y < top + depth; y++) {
        const d = y - lip, strata = noise2(x * 0.04, y * 0.4, seed + 3);
        const grass = 2 + noise2(x * 0.4, 3, seed) * 3 + (Math.abs(t) > 0.85 ? 2 : 0);
        if (d < grass) b.set(x, y, shadeAt(moss, 0.62 + t * 0.18 - d * 0.1, x, y));
        else b.set(x, y, shadeAt(rock, 0.42 + t * 0.26 - ((y - top) / under) * 0.3 + (strata - 0.5) * 0.34, x, y));
      }
    }
    // hanging off the bottom: roots, and crystals
    for (let i = 0; i < Math.max(2, Math.round(size / 14)); i++) {
      const x = Math.round(x0 + size * rng.range(0.2, 0.8)), t = ((x - x0) / size) * 2 - 1;
      let y = Math.round(top + under * Math.pow(1 - Math.abs(t), 0.75) * 0.75);
      if (rng.chance(0.5)) {
        const n = rng.int(4, Math.max(5, Math.round(size * 0.2)));
        let xx = x;
        for (let k = 0; k < n; k++) {
          if (rng.chance(0.3)) xx += rng.pick([-1, 1]);
          b.set(xx, y + k, k === n - 1 ? moss[5] : bark[1]);
        }
      } else {
        const len = rng.int(3, Math.max(4, Math.round(size * 0.14)));
        for (let k = 0; k < len; k++) {
          const hw = Math.max(0, Math.round(((len - k) / len) * 1.5));
          for (let dx = -hw; dx <= hw; dx++) b.set(x + dx, y + k, crys[dx < 0 ? 2 : k > len - 3 ? 5 : 4]);
        }
      }
    }
    // on top
    const things = rng.int(1, Math.max(1, Math.round(size / 40)));
    for (let i = 0; i < things; i++) {
      const x = Math.round(x0 + size * rng.range(0.18, 0.82)), y = top - 2, what = rng.next();
      if (what < 0.4) {
        // a tree: a twisted trunk and a round glowing crown
        const th = Math.round(size * rng.range(0.16, 0.3)) + 4, r = Math.round(th * 0.5) + 2, leaf = hazy(CRYSTAL[rng.pick(['pink', 'cyan', 'violet'])], haze);
        for (let k = 0; k < th; k++) b.set(x + Math.round(Math.sin(k * 0.5 + seed) * 0.8), y - k, bark[k < 2 ? 1 : 2]);
        for (let dy = -r; dy <= r; dy++) {
          for (let dx = -r - 2; dx <= r + 2; dx++) {
            const d = Math.hypot(dx / (r + 2), dy / r);
            if (d > 1 || (d > 0.8 && bayer(x + dx, dy + 40) > 0.5)) continue;
            b.set(x + dx, y - th - r + 2 + dy, shadeAt(leaf, 0.75 - dy / r * 0.25 + dx / r * 0.15 - d * 0.25, x + dx, dy));
          }
        }
      } else if (what < 0.75) {
        // crystals
        prism(set, crys, x, y + 1, Math.round(size * rng.range(0.12, 0.26)) + 3, Math.max(3, Math.round(size * 0.05)), rng.range(-0.25, 0.25));
        if (size > 50) prism(set, crys, x + 4, y + 1, Math.round(size * 0.1) + 2, 3, 0.3);
      } else {
        // a ruin: a column or two, one broken
        const ch = Math.round(size * rng.range(0.14, 0.3)) + 4, stone = hazy(['#2a2040', '#40345c', '#5c507a', '#7c6e98', '#a092b6'], haze);
        for (let k = 0; k < 2; k++) {
          const cx = x + k * Math.max(5, Math.round(size * 0.12)), hh = k ? Math.round(ch * 0.6) : ch;
          for (let yy = 0; yy < hh; yy++) for (let dx = 0; dx < 3; dx++) b.set(cx + dx, y - yy, stone[dx === 2 ? 3 : dx === 1 ? 2 : 1]);
          b.set(cx - 1, y - hh, stone[4]);
          b.set(cx + 3, y - hh, stone[2]);
        }
      }
    }
    b.outline((n) => C(Color.mix(Color.intToHex(rim(n)), HAZE, haze * 0.7)));
    const c = b.toCanvas();
    c.top = top;
    c.room = room;
    c.fall = rng.chance(0.55) ? { x: rng.chance(0.5) ? x0 + 2 : x1 - 2, w: rng.int(2, Math.max(2, Math.round(size / 30))) } : null;
    return c;
  }

  // --- underfoot ---------------------------------------------------------------------------------------------

  /** A cluster of crystals growing out of the rock (violet, cyan, pink, now and then gold), a little rubble at its foot. small: a little one. */
  function crystalSprite(seed, small) {
    const rng = new Utils.Random(1700 + seed + (small ? 50 : 0));
    const kind = seed % 7 === 6 ? 'gold' : KINDS[seed % 3], pal = ints(CRYSTAL[kind]);
    const W = small ? 24 : 34, H = small ? rng.int(8, 13) : rng.int(16, 34);
    const b = new PixelBuffer(W, H + 2);
    const set = (x, y, c) => b.set(x, y, c), mid = W / 2;
    const s = small ? 0.6 : 1;
    prism(set, pal, mid - Math.round(6 * s) - rng.int(0, 2), H, Math.round(H * rng.range(0.45, 0.7)), Math.round(rng.int(5, 7) * s), -rng.range(0.18, 0.38));
    prism(set, pal, mid + Math.round(6 * s) + rng.int(0, 2), H, Math.round(H * rng.range(0.4, 0.62)), Math.round(rng.int(4, 6) * s), rng.range(0.18, 0.38));
    prism(set, pal, mid + rng.int(-1, 1), H, H - 1, Math.round(rng.int(6, 8) * s), rng.range(-0.08, 0.08));
    if (!small && rng.chance(0.6)) prism(set, pal, mid + rng.pick([-9, 9]), H, Math.round(H * 0.28), 4, rng.range(-0.35, 0.35));
    const rock = ints(ROCK);
    for (let x = 4; x < W - 4; x++) {
      const hh = Math.round(1 + 1.6 * Math.sin(((x - 4) / (W - 8)) * Math.PI) + (Utils.hash2(x, seed) > 0.7 ? 1 : 0));
      for (let k = 0; k < hh; k++) b.set(x, H + 1 - k, rock[k === hh - 1 ? 4 : 2]);
    }
    const c = b.toCanvas();
    c.glow = GLOW[kind];
    return c;
  }

  /** A rock: violet-grey, mossy on top, a crack of light across it. */
  function rockSprite(seed) {
    const rng = new Utils.Random(1300 + seed);
    const W = rng.int(18, 46), H = Math.round(W * rng.range(0.42, 0.62));
    const b = new PixelBuffer(W, H);
    const rock = ints(ROCK), moss = ints(MOSS), vein = ints(seed % 2 ? ['#36b4d8', '#9cf0ff'] : ['#d050b4', '#ffa8e4']);
    const tops = [];
    for (let x = 1; x < W - 1; x++) {
      const t = (x / (W - 1)) * 2 - 1;
      const top = H - Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(t), 2.2))) * (H - 2) + (noise2(x * 0.22, 1, seed) - 0.5) * 4;
      tops[x] = top;
      for (let y = Math.max(0, Math.round(top)); y < H; y++) {
        const d = y - top, facet = noise2(x * 0.12 + y * 0.05, y * 0.11, seed + 3) - 0.5;
        const mossy = d < 2 + noise2(x * 0.3, 5, seed) * 5 - 1.5;
        b.set(x, y, shadeAt(mossy ? moss : rock, mossy ? 0.68 + t * 0.16 - d * 0.06 : 0.5 + t * 0.24 - (d / H) * 0.45 + facet * 0.36, x, y));
      }
    }
    // a crack with light in it
    let x = Math.round(W * rng.range(0.3, 0.6)), y = Math.round(tops[x] || H / 2) + 3;
    for (let k = 0; k < Math.round(H * 0.6) && y < H - 1; k++) {
      b.paint(x, y, vein[k % 4 === 0 ? 1 : 0]);
      y++;
      if (rng.chance(0.45)) x += rng.pick([-1, 1]);
    }
    b.outline(rim);
    return b;
  }

  /** A standing stone, worn round at the top, with runes cut down it that glow. */
  function stoneSprite(seed) {
    const rng = new Utils.Random(2100 + seed);
    const W = rng.int(11, 16), H = rng.int(28, 44);
    const b = new PixelBuffer(W + 2, H + 1);
    const rock = ints(ROCK), moss = ints(MOSS), rune = C(rng.pick(['#ffe27a', '#7ee0f4', '#ff9ae0']));
    for (let y = 0; y < H; y++) {
      const t = y / H, half = (W / 2) * (0.82 + t * 0.18), round = y < 4 ? Math.sqrt(Math.max(0, 1 - Math.pow((4 - y) / 4.5, 2))) : 1;
      const lean = Math.round((1 - t) * rng.range(-0.6, 0.6) * 2);
      for (let x = Math.round(W / 2 + 1 - half * round) + lean; x <= Math.round(W / 2 + half * round) + lean; x++) {
        const u = (x - 1) / W, mossy = y > H - 4 - noise2(x * 0.5, 2, seed) * 5;
        b.set(x, y, shadeAt(mossy ? moss : rock, mossy ? 0.55 : 0.36 + u * 0.34 + (noise2(x * 0.3, y * 0.15, seed) - 0.5) * 0.3, x, y));
      }
    }
    for (let i = 0, y = 6; y < H - 10; i++, y += 6) glyph((x, yy, c) => b.paint(x, yy, c), Math.round(W / 2) - 1, y, rng.int(0, 99), rune);
    b.outline(rim);
    return b;
  }

  /** A broken arch: two pillars, the stones across the top half gone, one of them still hanging in the air. */
  function archSprite(seed) {
    const rng = new Utils.Random(2300 + seed);
    const W = 58, H = 64, b = new PixelBuffer(W, H);
    const stone = ints(['#1a1428', '#2c2440', '#40365a', '#584c76', '#746892', '#948aae']), moss = ints(MOSS);
    const block = (x, y, w, h, L) => {
      for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) b.set(x + xx, y + yy, shadeAt(stone, L + (xx / w) * 0.3 - (yy === h - 1 ? 0.15 : 0), x + xx, y + yy));
    };
    const pl = 6, pr = W - 16, ph = [rng.int(38, 46), rng.int(26, 36)];
    for (let y = H - 1, k = 0; y > H - ph[0]; y -= 6, k++) block(pl + (k % 2), y - 5, 10, 6, 0.4);
    for (let y = H - 1, k = 0; y > H - ph[1]; y -= 6, k++) block(pr + (k % 2), y - 5, 10, 6, 0.42);
    // what's left of the arch, over the left pillar
    for (let k = 0; k < 3; k++) block(pl + 4 + k * 8, H - ph[0] - 5 - k * 3, 9, 6, 0.48);
    // ...and one stone of it, hanging in the air on its own
    block(pr - 10, H - ph[0] - 10, 9, 6, 0.55);
    for (let x = 0; x < W; x++) if (Utils.hash2(x, seed) > 0.55) b.paint(x, H - 1, moss[3]);
    b.outline(rim);
    return b;
  }

  /** A broken column (fluted), with a crystal coming out of the break. */
  function pillarSprite(seed) {
    const rng = new Utils.Random(2500 + seed);
    const W = 14, H = rng.int(22, 40), b = new PixelBuffer(W + 6, H + 8);
    const stone = ints(['#1a1428', '#2c2440', '#40365a', '#584c76', '#746892', '#948aae']), pal = ints(CRYSTAL[KINDS[seed % 3]]);
    const x0 = 3, top = 8;
    for (let y = top; y < top + H; y++) {
      const broken = y - top < 3 && Utils.hash2(y, Math.floor((y - top) * 3) + seed) > 0.5;
      for (let x = x0; x < x0 + W; x++) {
        const edgeTop = top + Math.round((Utils.hash2(x, seed + 3) - 0.5) * 6);
        if (y < edgeTop || broken) continue;
        const flute = (x - x0) % 3 === 0;
        b.set(x, y, shadeAt(stone, 0.3 + ((x - x0) / W) * 0.45 - (flute ? 0.12 : 0) + (y > top + H - 4 ? -0.1 : 0), x, y));
      }
    }
    for (let x = x0 - 2; x < x0 + W + 2; x++) for (let y = top + H - 3; y < top + H; y++) b.set(x, y, shadeAt(stone, 0.35 + ((x - x0) / W) * 0.4, x, y));
    prism((x, y, c) => b.set(x, y, c), pal, x0 + W / 2 + 1, top + 3, rng.int(5, 9), 4, rng.range(-0.3, 0.3));
    b.outline(rim);
    return b;
  }

  /** Mushrooms that glow: one to three caps, pale stems, spots. */
  function shroomSprite(seed) {
    const rng = new Utils.Random(2700 + seed);
    const W = 28, H = 30, b = new PixelBuffer(W, H);
    const kind = seed % 2 ? 'cyan' : 'pink', cap = ints(CRYSTAL[kind]), stem = ints(['#5c5078', '#8a80a6', '#c4bedc', '#eeeaff']);
    const n = rng.int(1, 3);
    for (let i = 0; i < n; i++) {
      const x = Math.round(W / 2 + (i - (n - 1) / 2) * 9 + rng.int(-1, 1)), hgt = rng.int(8, i === 0 ? 22 : 15), r = rng.int(4, i === 0 ? 8 : 6);
      for (let k = 0; k < hgt; k++) for (let dx = -1; dx <= 1; dx++) b.set(x + dx, H - 1 - k, stem[dx < 0 ? 1 : dx > 0 ? 3 : 2]);
      const cy = H - hgt;
      for (let dy = -r; dy <= 1; dy++) {
        for (let dx = -r - 1; dx <= r + 1; dx++) {
          const d = Math.hypot(dx / (r + 1), dy / r);
          if (d > 1) continue;
          b.set(x + dx, cy + dy, shadeAt(cap, dy === 1 ? 0.3 : 0.55 - dy / r * 0.3 + dx / r * 0.18, x + dx, cy + dy));
        }
      }
      for (let k = 0; k < r; k++) b.set(x + rng.int(-r + 1, r - 1), cy - rng.int(1, r - 1), cap[6]);
    }
    b.outline(rim);
    const c = b.toCanvas();
    c.glow = GLOW[kind];
    return c;
  }

  /** A crystal tree: a black, twisted trunk with a crown of crystal leaves that catch the light. */
  function treeSprite(seed) {
    const rng = new Utils.Random(2900 + seed);
    const W = 52, H = rng.int(46, 66), b = new PixelBuffer(W, H);
    const bark = ints(BARK), kind = KINDS[(seed + 1) % 3], leaf = ints(CRYSTAL[kind]);
    let x = W / 2;
    const crownY = Math.round(H * 0.34);
    for (let y = H - 1; y > crownY; y--) {
      const t = (H - y) / H, w = Math.max(1, Math.round(3.4 - t * 2.4));
      x += Math.sin(y * 0.22 + seed) * 0.5;
      for (let dx = -w; dx <= w; dx++) b.set(Math.round(x) + dx, y, bark[dx < 0 ? 1 : dx === w ? 4 : 2 + (dx > 0 ? 1 : 0)]);
      if (y > H - 4) for (let dx = -w - 2; dx <= w + 2; dx++) b.set(Math.round(x) + dx, y, bark[1]);
    }
    // a branch or two
    for (let k = 0; k < 2; k++) {
      let bx = x, by = crownY + rng.int(4, 12);
      const dir = k ? 1 : -1;
      for (let i = 0; i < rng.int(6, 10); i++) {
        bx += dir;
        if (i % 2) by--;
        b.set(Math.round(bx), by, bark[2]);
      }
    }
    // the crown: flecks of crystal, the lit ones on top and to the right
    const cx = x, cy = crownY - 2, rx = rng.int(16, 22), ry = rng.int(11, 15), list = [];
    for (let i = 0; i < rx * ry * 1.4; i++) {
      const a = rng.range(0, TAU), r = Math.sqrt(rng.next());
      const nx = Math.cos(a) * r, ny = Math.sin(a) * r;
      list.push([cx + nx * rx, cy + ny * ry, 0.45 - ny * 0.35 + nx * 0.18 + rng.range(-0.15, 0.15)]);
    }
    list.sort((p, q) => p[2] - q[2]);
    for (const [px, py, L] of list) {
      const c = leaf[clamp(Math.round(L * 5) + 1, 0, 6)];
      b.set(Math.floor(px), Math.floor(py), c);
      b.set(Math.floor(px), Math.floor(py) + 1, c);
    }
    b.outline(rim);
    const c = b.toCanvas();
    c.glow = GLOW[kind];
    return c;
  }

  /** Grass that glows at the tips. */
  function tuftSprite(seed) {
    const rng = new Utils.Random(3100 + seed);
    const W = rng.int(6, 14), H = 9, b = new PixelBuffer(W, H);
    const moss = ints(MOSS);
    for (let i = 0; i < W * 0.8; i++) {
      const x = rng.int(0, W - 1), n = rng.int(2, H - 1), lean = rng.pick([-1, 0, 0, 1]);
      for (let k = 0; k < n; k++) b.set(x + (k > n / 2 ? lean : 0), H - 1 - k, k >= n - 1 ? moss[6] : moss[k > n / 2 ? 4 : 3]);
    }
    return b;
  }

  /** Little lantern flowers: thin stems, each with a glowing bulb hanging off it. */
  function bloomSprite(seed) {
    const rng = new Utils.Random(3300 + seed);
    const W = 16, H = 14, b = new PixelBuffer(W, H);
    const moss = ints(MOSS), kind = ['gold', 'pink', 'cyan'][seed % 3], bulb = ints(CRYSTAL[kind]);
    for (let i = 0; i < rng.int(2, 4); i++) {
      const x = rng.int(2, W - 3), n = rng.int(5, H - 3);
      for (let k = 0; k < n; k++) b.set(x, H - 1 - k, moss[2 + (k % 2)]);
      const d = rng.pick([-1, 1]), y = H - 1 - n;
      b.set(x + d, y, moss[3]);
      b.set(x + d, y + 1, bulb[4]);
      b.set(x + d, y + 2, bulb[5]);
      b.set(x + d + d, y + 1, bulb[3]);
      b.set(x + d + d, y + 2, bulb[4]);
    }
    return b;
  }

  /** A few pebbles, hovering (the place bobs them). */
  function pebblesSprite(seed) {
    const rng = new Utils.Random(3500 + seed);
    const W = 22, H = 16, b = new PixelBuffer(W, H);
    const rock = ints(ROCK);
    for (let i = 0; i < rng.int(3, 5); i++) {
      const x = rng.int(2, W - 5), y = rng.int(1, H - 5), r = rng.int(1, 2);
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r + 1; dx++) if (Math.hypot(dx / (r + 1), dy / r) <= 1.05) b.set(x + dx, y + dy, rock[dy < 0 ? 6 : dx > 0 ? 5 : 3]);
    }
    b.outline(rim);
    return b;
  }

  /**
   * A rock floating about on nothing: flat-ish on top (a bit of grass), coming to a point underneath, maybe a crystal
   * growing out of it. dark: a silhouette, for one right by the camera (0-1).
   */
  function floaterSprite(seed, size, dark = 0) {
    const rng = new Utils.Random(3700 + seed);
    const W = size + 6, top = Math.max(3, Math.round(size * 0.28)), under = Math.round(size * rng.range(0.45, 0.75)), H = top + under + 4;
    const b = new PixelBuffer(W, H);
    const shade = (cols) => cols.map((c) => C(Color.mix(c, '#0a0614', dark * 0.86)));
    const rock = shade(ROCK), moss = shade(MOSS), crys = shade(CRYSTAL[KINDS[seed % 3]]);
    for (let x = 3; x < W - 3; x++) {
      const t = ((x - 3) / (W - 7)) * 2 - 1;
      const depth = under * Math.pow(1 - Math.abs(t), 0.85) * (0.85 + noise2(x * 0.2, 1, seed) * 0.3);
      const lip = top - Math.round((1 - t * t) * Math.max(1, size * 0.06));
      for (let y = lip; y < top + depth; y++) {
        const d = y - lip;
        b.set(x, y, d < 2 ? shadeAt(moss, 0.65 + t * 0.15, x, y) : shadeAt(rock, 0.4 + t * 0.28 - ((y - top) / under) * 0.3 + (noise2(x * 0.15, y * 0.3, seed) - 0.5) * 0.3, x, y));
      }
    }
    if (size > 16 && rng.chance(0.6)) prism((x, y, c) => b.set(x, y, c), crys, Math.round(W * rng.range(0.35, 0.65)), top, Math.round(size * rng.range(0.2, 0.4)), Math.max(3, Math.round(size * 0.08)), rng.range(-0.3, 0.3));
    b.outline(rim);
    if (dark > 0) {
      // the light catching its top edge
      const lit = C(Color.mix('#d8a8ff', '#0a0614', dark * 0.3));
      for (let x = 0; x < W; x++) {
        for (let y = 0; y < H; y++) {
          if (b.get(x, y) !== 0) {
            if (x > W * 0.45) b.set(x, y, lit);
            break;
          }
        }
      }
    }
    return b;
  }

  /** What's right by the camera along the bottom: the dark tops of rocks and crystals, a rim of light on them (TILE wide). */
  function lip(h, seed) {
    const b = new PixelBuffer(TILE, h);
    const rng = new Utils.Random(4100 + seed);
    const dark = ints(['#07040e', '#0e0818', '#160d24', '#22163a']), lit = ints(['#5c3a8c', '#9a64d8']);
    let x = rng.int(0, 60);
    while (x < TILE) {
      const w = rng.int(30, 90), hh = rng.int(6, h - 4), crystal = rng.chance(0.3);
      for (let dx = 0; dx < w; dx++) {
        const t = (dx / (w - 1)) * 2 - 1, top = h - Math.sqrt(Math.max(0, 1 - t * t)) * hh + (noise2((x + dx) * 0.2, 1, seed) - 0.5) * 3;
        for (let y = Math.max(0, Math.round(top)); y < h; y++) put(b, x + dx, y, y - top < 1 && t > -0.3 ? lit[0] : dark[Math.min(3, Math.floor((y - top) / 5))]);
      }
      if (crystal) {
        const cx = x + w / 2, len = rng.int(8, h), pal = ints(CRYSTAL[rng.pick(KINDS)]).map((c, i) => (i < 4 ? dark[Math.min(3, i)] : c));
        prism((xx, yy, c) => put(b, xx, yy, c), pal, cx, h + 2, len, rng.int(5, 9), rng.range(-0.3, 0.3));
      }
      x += w + rng.int(-14, 40);
    }
    return b;
  }

  // --- marks, light -----------------------------------------------------------------------------------------

  /** Where the red blast set you down: the rock cracked open, the cracks still glowing. */
  function craterSprite() {
    const W = 104, H = 16, b = new PixelBuffer(W, H);
    const burnt = ints(['#0e0612', '#1c0c1e', '#2c1428', '#40203a']), hot = ints(['#ff6a4a', '#ff3a5a', '#ffb08a']);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const d = Math.hypot((x + 0.5 - W / 2) / (W / 2), (y + 0.5 - H / 2) / (H / 2)) + (noise2(x * 0.15, y * 0.35, 4) - 0.5) * 0.3;
        if (d > 1 || (d > 0.8 && bayer(x, y) > (1 - d) * 5)) continue;
        b.set(x, y, shadeAt(burnt, d * 0.85 + (noise2(x * 0.5, y, 9) - 0.5) * 0.3, x, y));
        const crack = Math.abs(noise2(x * 0.22, y * 0.5, 12) - 0.5) < 0.04;
        if (crack && d < 0.9) b.set(x, y, hot[(x + y) % 3]);
      }
    }
    return b;
  }

  /** A soft round of light, r px out, dithered away to nothing (draw it with 'lighter'). */
  function glowSprite(r, hex) {
    const s = r * 2 + 1, b = new PixelBuffer(s, s), c = C(hex);
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        const d = Math.hypot(x - r, y - r) / r;
        if (d < 1 && bayer(x, y) < Math.pow(1 - d, 1.7)) b.set(x, y, c);
      }
    }
    return b;
  }

  NT.ArcaneArt = {
    TILE,
    SKY,
    ROCK,
    MOSS,
    CRYSTAL,
    HAZE,
    GLOW,
    shadeAt,
    wrapNoise,
    put,
    prism,
    glyph,
    sky: (h) => kept('sky' + h, () => sky(h)),
    planet: () => kept('planet', planet),
    sigil: (r, s) => kept('sigil' + r + ',' + s, () => sigil(r, s)),
    clouds: (o) => clouds(o).toCanvas(),
    spires: (o) => spires(o).toCanvas(),
    isle: (s, size, haze) => kept('isle' + s + ',' + size + ',' + haze, () => isle(s, size, haze)),
    crystal: (s, small) => kept('crystal' + s + (small ? 's' : ''), () => crystalSprite(s, small)),
    rock: (s) => kept('rock' + s, () => rockSprite(s)),
    stone: (s) => kept('stone' + s, () => stoneSprite(s)),
    arch: (s) => kept('arch' + s, () => archSprite(s)),
    pillar: (s) => kept('pillar' + s, () => pillarSprite(s)),
    shroom: (s) => kept('shroom' + s, () => shroomSprite(s)),
    tree: (s) => kept('ctree' + s, () => treeSprite(s)),
    tuft: (s) => kept('tuft' + s, () => tuftSprite(s)),
    bloom: (s) => kept('bloom' + s, () => bloomSprite(s)),
    pebbles: (s) => kept('pebbles' + s, () => pebblesSprite(s)),
    floater: (s, size, dark = 0) => kept('floater' + s + ',' + size + ',' + dark, () => floaterSprite(s, size, dark)),
    lip: (h, s) => kept('lip' + h + ',' + s, () => lip(h, s)),
    crater: () => kept('crater', craterSprite),
    glow: (r, hex) => kept('glow' + r + hex, () => glowSprite(r, hex)),
  };
})(window.NT);
