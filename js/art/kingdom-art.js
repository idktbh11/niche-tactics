/*
 * The elven kingdom, drawn in code (js/game/play/kingdom.js lays it out; the gate is js/art/gate-art.js).
 *
 *   houses     house(seed): one of theirs, face on to the street - plaster between dark timbers (the upper floor
 *              jutting out over the lower), a stone footing, windows (arched and shuttered, round, or tall and
 *              pointed: some lit, curtains in most), boxes of flowers, a door with a step and a lamp by it, and a
 *              roof of shingles with its eaves curling up at the ends - green, blue-grey, plum or copper, moss on it
 *              and the odd tile that doesn't match - a chimney, dormers, a weathervane on some, lanterns off the
 *              eaves of others, now and then a little round turret; ivy. Every seed its own. HOUSES: how many kinds
 *              there are; roofHalf: how far out a roof reaches (for what's sat on it)
 *   cover      what you can duck down behind: barrels(), crates(seed), hay(), cart(seed), planter(seed), well(),
 *              stall(kind) (an awning, a counter, what's sold on it), fountain() (the market's), statue(seed),
 *              topiary(seed). COVER: how wide each is and how tall (to be hidden, you're down behind it)
 *   about      lamp(), bench(), signpost(), banner(color), bunting(w) (strung across, flags on it), flowerbed(w),
 *              hedge(w) (a low one, along the front)
 *   the street cobbles(w) (a TILE-wide strip of them, it wraps), kerb
 *
 * Light comes from up on the right, through leaves. Everything's made once and kept.
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer, Utils } = NT;
  const C = (h) => Color.toInt(h);
  const { clamp, TAU } = Utils;
  const GA = () => NT.GateArt;
  const cache = new Map();
  const kept = (name, fn) => {
    let c = cache.get(name);
    if (!c) cache.set(name, (c = fn()));
    return c;
  };
  const ramp = (...a) => a.map(C);

  const TILE = 1280;
  // dark to light
  const PLASTERS = [
    ramp('#5e5548', '#8a7f6c', '#b6aa92', '#d8ceb4', '#ede6cf', '#faf6e7'), // cream
    ramp('#4c5548', '#74806c', '#9cab92', '#c0ceb2', '#dbe6cf', '#f1f7e6'), // sage
    ramp('#5e4a4a', '#8c7270', '#b89a94', '#d8bcb2', '#ecd8cc', '#faefe6'), // rose
    ramp('#4a5058', '#727a84', '#9aa4ae', '#bec7ce', '#dbe1e4', '#f2f5f5'), // pale blue
  ];
  const TIMBER = ramp('#140d0a', '#24170f', '#372316', '#4c311e', '#634127', '#7d5532');
  const ROOFS = [
    ramp('#0f2219', '#183626', '#244d33', '#346843', '#4c8656', '#72a872', '#a2cc98'), // green
    ramp('#141c28', '#1f2c3e', '#2d4058', '#405874', '#5b7690', '#8098b0', '#aec0d2'), // blue-grey
    ramp('#1c1024', '#2c1a38', '#40264e', '#583668', '#744c84', '#9670a4', '#bc9ec6'), // plum
    ramp('#11272a', '#1c3d39', '#2a584c', '#3f775f', '#5b9578', '#86b994', '#b8dcb4'), // copper
  ];
  const GLASS = ramp('#1c2a30', '#2c4448', '#4a6a68', '#7c9e8e', '#c4dcb4');
  const LIT = ramp('#5a2e0c', '#a2621a', '#e6a43a', '#ffd67a', '#fff4cc');
  const SHUTTERS = [ramp('#173826', '#22543a', '#33724c'), ramp('#2a2a48', '#3c3e6a', '#54588c'), ramp('#4a2420', '#6c3430', '#904842'), ramp('#2e4a4c', '#42686a', '#5c8c8a')];
  const PETALS = ['#e04a5a', '#f28a3a', '#f6d24a', '#e86ab0', '#ffffff', '#b06ae0', '#5a8ae8'].map(C);
  const LEAVES = ramp('#183a24', '#245632', '#357444', '#4c9450', '#72b45c');
  const SAND = ramp('#6a5434', '#8a7046', '#a88c5a', '#c4a872', '#dcc490');
  const COBBLE = ramp('#3e3a36', '#5c5650', '#7c766c', '#9c968a', '#bab4a6', '#d6d0c0');
  const CLOTHS = [ramp('#6a1c1c', '#a02c2a', '#d04a3e', '#f07a5e'), ramp('#1c3a6a', '#2a58a0', '#4a7ed0', '#7eaaf0'), ramp('#1c5a32', '#2a8048', '#46a862', '#78cc86'), ramp('#6a4a10', '#a8781c', '#d8a83a', '#f2d06a'), ramp('#4a1c5a', '#6e2a86', '#9446b0', '#ba76d4')];
  const CANVAS = ramp('#8a8270', '#b0a890', '#d4ccb0', '#eee8d2', '#fffbea');
  const CURTAINS = [ramp('#8a806c', '#b4aa92', '#d6ceb6'), ramp('#643a3e', '#8e5654', '#b07870'), ramp('#38543f', '#547658', '#7a9a76'), ramp('#6e5222', '#967434', '#b89652'), ramp('#38465e', '#526482', '#7488a4')];

  const shade = (r, L, x, y) => GA().shade(r, L, x, y);
  /** Clipped leaves (a hedge's, a topiary's), L light: little sprigs of them, two px by two, each lit along its top, dark under it. */
  const clipped = (L, x, y) => {
    const cx = x >> 1, v = y + (Utils.hash2(cx, 7) > 0.5 ? 1 : 0); // (staggered, or they'd make stripes)
    return LEAVES[clamp(Math.round((L + (Utils.hash2(cx, v >> 1) - 0.5) * 0.36 + (v & 1 ? -0.09 : 0.08) + (x & 1 ? 0.05 : -0.04)) * (LEAVES.length - 1)), 0, LEAVES.length - 1)];
  };

  // --- houses ----------------------------------------------------------------------------------------

  const HOUSES = 14;
  const STOREY = 56; // px, a floor
  const FOOT = 12; // the stone footing

  /** Plaster, lit from up on the right, a little uneven; stained low down. */
  function plaster(b, x0, y0, w, h, P, seed) {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
      let l = 0.62 + ((x - x0) / w) * 0.12 + (NT.ForestArt.noise2(x * 0.11, y * 0.11, seed) - 0.5) * 0.16 - Math.max(0, (y - (y0 + h - 14)) / 14) * 0.12;
      if (Utils.hash2(x, y + seed) > 0.985) l -= 0.18;
      b.set(x, y, shade(P, l, x, y));
    }
  }

  /** A beam of timber, lit along its top (or its right side, upright). */
  function timber(b, x, y, w, h, upright) {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
      let k = 3;
      if (upright) k = xx === x ? 1 : xx === x + w - 1 ? 5 : 3 + (Utils.hash2(xx, Math.floor(yy / 7)) > 0.8 ? -1 : 0);
      else k = yy === y ? 5 : yy === y + h - 1 ? 1 : 3 + (Utils.hash2(Math.floor(xx / 7), yy) > 0.8 ? -1 : 0);
      b.set(xx, yy, TIMBER[k]);
    }
  }

  /** A brace, corner to corner of a panel. */
  function brace(b, x0, y0, x1, y1) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let k = 0; k <= n; k++) {
      const x = Math.round(x0 + ((x1 - x0) * k) / n), y = Math.round(y0 + ((y1 - y0) * k) / n);
      b.set(x, y, TIMBER[4]);
      b.set(x + 1, y, TIMBER[2]);
      b.set(x - 1, y, TIMBER[3]);
    }
  }

  /** A window: style 'arch' (round top, shutters), 'round', or 'tall' (pointed); lit or not; a flower box under it, maybe. */
  function windowAt(b, cx, y, style, lit, shutter, box, rng) {
    const G = lit ? LIT : GLASS;
    const w = style === 'round' ? 12 : style === 'tall' ? 9 : 11, h = style === 'round' ? 12 : style === 'tall' ? 20 : 16;
    const x0 = Math.round(cx - w / 2);
    const inside = (x, yy) => {
      const u = x - x0 + 0.5, v = yy - y + 0.5;
      if (style === 'round') return Math.hypot(u - w / 2, v - h / 2) <= w / 2;
      if (style === 'tall') return v >= Math.abs(u - w / 2) * 1.5 || v > w * 0.75;
      return v >= w / 2 - Math.sqrt(Math.max(0, (w / 2) ** 2 - (u - w / 2) ** 2));
    };
    // the frame (pale stone), then the glass: panes, a glint
    for (let yy = y - 2; yy < y + h + 2; yy++) for (let x = x0 - 2; x < x0 + w + 2; x++) {
      let near = false;
      for (const [dx, dy] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2], [1, 1], [-1, -1], [1, -1], [-1, 1]]) if (inside(x + dx, yy + dy)) near = true;
      if (near && !inside(x, yy)) b.set(x, yy, GA().STONE[x > cx ? 6 : 4]);
    }
    for (let yy = y; yy < y + h; yy++) for (let x = x0; x < x0 + w; x++) {
      if (!inside(x, yy)) continue;
      let k = lit ? 2 + ((yy - y) / h > 0.4 ? 1 : 0) : 1 + ((x - x0 + (yy - y) * 0.6) % 9 < 2 ? 2 : 0);
      if (x === Math.round(cx) || yy === Math.round(y + h * 0.55)) k = lit ? 1 : 0; // (the leading)
      if (style === 'tall' && (yy - y) % 5 === 0 && yy > y + 4) k = lit ? 1 : 0;
      b.set(x, yy, G[k]);
    }
    if (lit) b.set(x0 + w - 3, y + 3, LIT[4]);
    else b.set(x0 + w - 3, y + Math.round(h / 2) - 2, GLASS[4]);
    // shutters, open, either side
    if (shutter && style === 'arch') {
      for (const sx of [x0 - 8, x0 + w + 2]) for (let yy = y + 3; yy < y + h; yy++) for (let x = sx; x < sx + 6; x++) {
        b.set(x, yy, shutter[x === sx ? 0 : (yy - y) % 4 === 0 ? 0 : x === sx + 5 ? 2 : 1]);
      }
    }
    // a box of flowers under it
    if (box) {
      const bx = x0 - 3, by = y + h + 2;
      for (let x = bx; x < bx + w + 6; x++) {
        for (let k = 0; k < 5; k++) b.set(x, by + k, TIMBER[k === 0 ? 5 : k === 4 ? 1 : 3]);
        for (let k = 1; k < 5; k++) if (rng.chance(0.75)) b.set(x, by - k, k > 2 && rng.chance(0.55) ? PETALS[rng.int(0, PETALS.length - 1)] : LEAVES[rng.int(1, 4)]);
      }
    }
  }

  /** Inside a door's arch (u, v: from its top left corner; w: its width)? */
  const archIn = (u0, v0, w) => {
    const u = u0 + 0.5, v = v0 + 0.5;
    return v >= w / 2 - Math.sqrt(Math.max(0, (w / 2) ** 2 - (u - w / 2) ** 2));
  };
  const INDOORS = ramp('#110c0a', '#21180f', '#30241a'); // (what's through an open door: dark, the floor just catching the light)

  /** A door's leaf: planks in the arch, the hinges on the left, the knocker on the right. */
  function leafAt(b, x0, y0, w, h, wood) {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
      if (!archIn(x - x0, y - y0, w)) continue;
      const inP = (x - x0) % 5;
      b.set(x, y, wood[inP === 0 ? 0 : inP === 4 ? 2 : 1]);
    }
    for (const hy of [y0 + 9, y0 + h - 7]) for (let x = x0; x < x0 + Math.round(w * 0.6); x++) b.set(x, hy, GA().IRON[x === x0 ? 2 : 3]);
    b.set(x0 + w - 4, y0 + Math.round(h * 0.55), GA().GOLD[4]);
    b.set(x0 + w - 4, y0 + Math.round(h * 0.55) + 1, GA().GOLD[2]);
  }

  /**
   * The front door: an arch of planks in a stone frame, iron hinges, a gold knocker, a step; a lamp beside it.
   * Returns { x (its middle), w, h, x0, y0 (its top left, on the canvas), leaf: [the leaf on its own, in shade, in
   * deeper shade] (to swing it open: js/game/play/kingdom.js), dark (the doorway with the door open) }.
   */
  function doorAt(b, cx, floor, rng, wide = false) {
    const w = wide ? 30 : 22, h = wide ? 46 : 38, x0 = Math.round(cx - w / 2), y0 = floor - h;
    const inArch = (x, y) => archIn(x - x0, y - y0, w);
    for (let y = y0 - 3; y < floor; y++) for (let x = x0 - 3; x < x0 + w + 3; x++) {
      let near = false;
      for (const [dx, dy] of [[3, 0], [-3, 0], [0, 3], [2, 2], [-2, 2]]) if (inArch(x + dx, y + dy) && y + dy < floor) near = true;
      if (near && !inArch(x, y)) b.set(x, y, GA().STONE[x > cx ? 5 : 3]);
    }
    const wood = rng.chance(0.5) ? TIMBER : SHUTTERS[rng.int(0, 3)].concat([TIMBER[4]]);
    leafAt(b, x0, y0, w, h, wood);
    for (let x = x0 - 4; x < x0 + w + 4; x++) {
      b.set(x, floor, GA().STONE[5]);
      b.set(x, floor + 1, GA().STONE[3]);
    }
    const L = new PixelBuffer(w, h), dark = new PixelBuffer(w, h);
    leafAt(L, 0, 0, w, h, wood);
    const shaded = (k) => {
      const c = new PixelBuffer(w, h);
      for (let i = 0; i < L.data.length; i++) if (L.data[i]) c.data[i] = Color.darkenInt(L.data[i], k);
      return c.toCanvas();
    };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (archIn(x, y, w)) dark.set(x, y, INDOORS[y >= h - 2 ? 2 : y >= h - 5 ? 1 : 0]);
    return { x: cx, w, h, x0, y0, leaf: [L.toCanvas(), shaded(0.74), shaded(0.52)], dark: dark.toCanvas() };
  }

  /** A lamp on a bracket, lit. */
  function wallLamp(b, x, y, d) {
    for (let k = 0; k < 6; k++) b.set(x + d * k, y - Math.round(k * 0.4), GA().IRON[3]);
    b.template(['.11.', '1221', '1341', '1341', '1221', '.11.'], { 1: GA().IRON[1], 2: GA().GOLD[2], 3: LIT[3], 4: LIT[4] }, x + d * 6 - 2, y - 2);
  }

  /** How far a roof reaches either side of its middle, at row y (base: its eaves; half, rh: how wide it is, and tall). */
  function roofHalf(base, half, rh, y) {
    const t = Math.max(0, (y - (base - rh)) / rh);
    return half * Math.pow(t, 0.82) + (t > 0.88 ? (t - 0.88) * 30 : 0);
  }

  /** A roof with its gable end to the street: shingles, the eaves sweeping up at the ends, a trim along its edges. */
  function gable(b, cx, base, half, rh, R) {
    for (let y = base - rh; y <= base; y++) {
      const hw = roofHalf(base, half, rh, y);
      const row = Math.floor((base - y) / 4), inRow = (base - y) % 4;
      for (let x = Math.floor(cx - hw); x <= Math.ceil(cx + hw); x++) {
        const u = (x - (cx - hw)) / (2 * hw + 0.01);
        let l = 0.34 + u * 0.36;
        const sc = ((x + row * 2) % 5) / 5;
        if (inRow === 0 || (inRow === 1 && Math.abs(sc - 0.5) > 0.34)) l -= 0.2;
        else if (inRow === 3) l += 0.07;
        b.set(x, y, shade(R, l, x, y));
      }
      // the trim along both edges
      b.set(Math.floor(cx - hw) - 1, y, TIMBER[1]);
      b.set(Math.floor(cx - hw), y, TIMBER[3]);
      b.set(Math.ceil(cx + hw), y, TIMBER[5]);
      b.set(Math.ceil(cx + hw) + 1, y, TIMBER[2]);
    }
    // gold curls where the eaves end, and a gold spike at the top
    for (const s of [-1, 1]) {
      const ex = Math.round(cx + s * (half + 3.6)), ey = base;
      b.set(ex, ey - 1, GA().GOLD[3]);
      b.set(ex + s, ey - 2, GA().GOLD[4]);
      b.set(ex + s, ey - 3, GA().GOLD[3]);
    }
    for (let y = base - rh - 8; y < base - rh + 1; y++) b.set(Math.round(cx), y, y < base - rh - 5 ? GA().GOLD[4] : GA().GOLD[2]);
    b.set(Math.round(cx) + 1, base - rh - 3, GA().GOLD[3]);
    b.set(Math.round(cx) - 1, base - rh - 3, GA().GOLD[1]);
  }

  /** A roof that's been up a good while: a shingle here and there that doesn't match, moss, tufts along the eaves. */
  function weather(b, cx, base, half, rh, R, rng) {
    const noise = NT.ForestArt.noise2, s = rng.int(1, 900), how = rng.range(0.6, 0.7);
    for (let y = base - rh + 4; y < base; y++) {
      const hw = roofHalf(base, half, rh, y) - 2, row = Math.floor((base - y) / 4), inRow = (base - y) % 4, t = 1 - (base - y) / rh;
      for (let x = Math.ceil(cx - hw); x <= cx + hw; x++) {
        const u = (x - cx + hw) / (2 * hw + 0.01), odd = Utils.hash2(Math.floor((x + row * 2) / 5) + s, row);
        const edge = inRow === 0 ? -0.2 : inRow === 3 ? 0.07 : 0;
        if (odd > 0.9) b.set(x, y, shade(R, 0.34 + u * 0.36 + edge + (odd > 0.96 ? 0.17 : -0.13), x, y));
        // the moss: mostly low down, and over on the side that's out of the sun
        const m = noise(x * 0.09, y * 0.12, s) + (t - 0.75) * 0.4 - u * 0.16 + (Utils.hash2(x * 3, y) - 0.5) * 0.16 - how;
        if (m > (inRow ? 0 : 0.06)) b.set(x, y, LEAVES[clamp(Math.round(0.6 + u * 1.6 + m * 5 + edge * 4 + (Utils.hash2(x, y * 3) - 0.5) * 1.8), 0, 4)]);
      }
    }
    for (let x = Math.round(cx - half); x < cx + half; x++) if (rng.chance(0.09)) for (let q = 0, n = rng.int(1, 3); q <= n; q++) b.set(x, base - 1 - q, LEAVES[1 + q]);
  }

  /** A dormer: a little window with a roof of its own, stood out of the slope (cx its middle, y1 its sill). */
  function dormer(b, cx, y1, P, R, lit) {
    const x0 = cx - 7, w = 15, h = 13, y0 = y1 - h, G = lit ? LIT : GLASS;
    for (let y = y0 - 3; y <= y1; y++) for (let x = x0 - 4; x < x0; x++) if (b.get(x, y)) b.set(x, y, Color.darkenInt(b.get(x, y), 0.72)); // (its shadow)
    plaster(b, x0, y0, w, h, P, cx);
    timber(b, x0, y0, 2, h, true);
    timber(b, x0 + w - 2, y0, 2, h, true);
    timber(b, x0 - 1, y1 - 1, w + 2, 2, false);
    for (let y = y0 + 1; y < y1 - 1; y++) for (let x = cx - 3; x <= cx + 3; x++) {
      const u = Math.abs(x - cx), v = y - y0 - 1;
      if (v === 0 && u > 1) continue;
      const frame = u === 3 || v === 0 || (v === 1 && u === 2);
      b.set(x, y, frame ? GA().STONE[x > cx ? 6 : 4] : G[x === cx || v === 6 ? (lit ? 1 : 0) : lit ? (v > 5 ? 3 : 2) : (x + v) % 4 === 0 ? 3 : 1]);
    }
    for (let k = 0; k < 10; k++) {
      const y = y0 - 8 + k, hw = Math.round(1 + k * 0.95);
      for (let x = cx - hw; x <= cx + hw; x++) b.set(x, y, x === cx - hw ? TIMBER[2] : x === cx + hw ? TIMBER[5] : shade(R, 0.42 + ((x - cx + hw) / (2 * hw)) * 0.36 - (k % 3 === 2 ? 0.2 : 0), x, y));
    }
    b.set(cx, y0 - 9, GA().GOLD[3]);
    b.set(cx, y0 - 10, GA().GOLD[4]);
  }

  /** A weathervane on the top of a roof (its spike's: x, y the top of the ridge): a gold cockerel, or a leaf, on an arrow. */
  function vane(b, x, y, leaf, d) {
    const I = GA().IRON, G = GA().GOLD;
    for (let q = 0; q < 12; q++) b.set(x, y - q, I[q % 4 === 0 ? 4 : 2]);
    for (let q = -5; q <= 5; q++) b.set(x + q, y - 7, I[q * d > 0 ? 4 : 3]);
    for (const q of [-1, 1]) b.set(x + d * 4, y - 7 + q, I[4]); // (the arrow's head, its flights)
    for (const q of [-1, 1]) b.set(x - d * 5, y - 7 + q, I[3]);
    b.set(x - 2, y - 4, I[3]);
    b.set(x + 2, y - 4, I[3]);
    if (leaf) return GA().leaf(b, x, y - 9, d * 0.5, -1, 8, G, 0.4);
    const rows = ['......r.', 'a....bbo', 'ab..bbb.', 'abbbbbb.', '.abbbb..', '..aab...'];
    rows.forEach((r, v) => {
      for (let u = 0; u < r.length; u++) if (r[u] !== '.') b.set(x + d * (u - 4), y - 14 + v, r[u] === 'a' ? G[2] : r[u] === 'b' ? G[4] : r[u] === 'o' ? G[1] : C('#d04a3e'));
    });
  }

  /** Curtains in a window (one of houseArt's: drawn back and tied, in cloth c); cat: one sat in between them. */
  function curtains(b, cx, y, style, c, cat) {
    if (style === 'round') return;
    const w = style === 'tall' ? 9 : 11, h = style === 'tall' ? 20 : 16, x0 = Math.round(cx - w / 2), panes = new Set(GLASS.concat(LIT));
    const put = (x, yy, k) => {
      if (panes.has(b.get(x, yy))) b.set(x, yy, k);
    };
    for (let yy = y; yy < y + h; yy++) {
      const t = (yy - y) / h, n = t < 0.4 ? 3 : t < 0.55 ? 2 : t < 0.62 ? 1 : 2;
      for (let q = 0; q < n; q++) {
        put(x0 + q, yy, c[q === n - 1 ? 0 : 1]);
        put(x0 + w - 1 - q, yy, c[q === n - 1 ? 1 : 2]);
      }
    }
    if (cat) ['a.a.', 'aaa.', '.aa.', '.aaa', '.aaa'].forEach((r, v) => {
      for (let u = 0; u < 4; u++) if (r[u] === 'a') put(x0 + 4 + u, y + h - 5 + v, TIMBER[0]);
    });
  }

  /**
   * A house, face on: { canvas, w, h, floor (its canvas row on the street), door (doorAt's: where it is, its leaf
   * and what's behind it), x0, wallW, chimney ({ x, y }: the top of it, or null), floors, wallTop, posts (the
   * timbers' x, along the front), doorBay (between which two of them the door is), windows ({ cx, y (its top), up:
   * upstairs }), turret, roof ({ cx, base, half, rh }: roofHalf's), flag ({ x, y }: the top of its turret, or null) }.
   * (All on its canvas.)
   */
  function houseArt(seed) {
    const rng = new Utils.Random(seed * 7919 + 17), rr = new Utils.Random(seed * 271 + 5); // (rr: what's on the roof, and in the windows)
    const P = PLASTERS[seed % PLASTERS.length], R = ROOFS[(seed * 3 + 1) % ROOFS.length];
    const w = 16 * rng.int(7, 10), floors = seed % 3 === 1 ? 1 : 2;
    const style = ['arch', 'round', 'tall'][seed % 3], shut = SHUTTERS[(seed + 2) % SHUTTERS.length];
    const bodyH = FOOT + floors * STOREY, rh = Math.round(w * (0.5 + rng.range(0, 0.14))), turret = seed % 4 === 2;
    const top = rh + 18 + (turret ? 30 : 0);
    const Wd = w + 30, Ht = top + bodyH + 2, floor = Ht - 2, x0 = 15, wallTop = floor - bodyH;
    const b = new PixelBuffer(Wd, Ht);
    // the walls: the ground floor, then the upper one jutting out a little over it
    plaster(b, x0, wallTop, w, bodyH - FOOT, P, seed);
    if (floors === 2) {
      plaster(b, x0 - 3, wallTop, w + 6, STOREY, P, seed + 1);
      timber(b, x0 - 4, wallTop + STOREY - 3, w + 8, 4, false); // the jetty beam
      for (let x = x0 + 4; x < x0 + w - 2; x += 14) b.template(['11', '21', '2.'], { 1: TIMBER[4], 2: TIMBER[2] }, x, wallTop + STOREY + 1); // corbels under it
    }
    GA().masonry(b, x0 - 1, floor - FOOT, w + 2, FOOT, () => 0.5, seed, 6, floor);
    // the timbers: posts at the corners and between, a beam along the top; braces in the upper panels
    const posts = [];
    const n = Math.round(w / 34);
    for (let i = 0; i <= n; i++) posts.push(Math.round(x0 + (i * (w - 4)) / n));
    for (let f = 0; f < floors; f++) {
      const fy0 = wallTop + f * STOREY, fx = f === 0 && floors === 2 ? -3 : 0;
      for (const px of posts) timber(b, px + (px === posts[0] ? fx : px === posts[posts.length - 1] ? -fx : 0), fy0, 4, STOREY - (f === floors - 1 ? FOOT : 0) - 1, true);
      timber(b, x0 + fx - 1, fy0, w - 2 * fx + 2, 4, false);
      if (f === 0 && floors === 2 && seed % 2 === 0) {
        for (let i = 0; i < posts.length - 1; i += 2) brace(b, posts[i] + 3, fy0 + 4, posts[i + 1], fy0 + STOREY - 4);
      }
    }
    // windows in each floor, between the posts (the door's bay on the ground floor left clear)
    const doorBay = rng.int(0, posts.length - 2), windows = [];
    for (let f = 0; f < floors; f++) {
      const fy0 = wallTop + f * STOREY;
      for (let i = 0; i < posts.length - 1; i++) {
        const cx = (posts[i] + posts[i + 1] + 4) / 2;
        if (f === floors - 1 && i === doorBay) continue;
        windowAt(b, cx, fy0 + 14, style, rng.chance(0.35), shut, rng.chance(0.55), rng);
        windows.push({ cx, y: fy0 + 14, up: f < floors - 1 });
      }
    }
    const cloth = CURTAINS[rr.int(0, CURTAINS.length - 1)];
    for (const v of windows) if (rr.chance(0.7)) curtains(b, v.cx, v.y, style, cloth, rr.chance(0.12));
    // the door, and a lamp by it
    const dcx = Math.round((posts[doorBay] + posts[doorBay + 1] + 4) / 2);
    const door = doorAt(b, dcx, floor - 1, rng);
    if (rng.chance(0.7)) wallLamp(b, dcx + (dcx > x0 + w / 2 ? -14 : 14), floor - 26, dcx > x0 + w / 2 ? -1 : 1);
    // the roof
    const roof = { cx: x0 + w / 2, base: wallTop, half: w / 2 + 6, rh };
    gable(b, roof.cx, wallTop, roof.half, rh, R);
    weather(b, roof.cx, wallTop, roof.half, rh, R, rr);
    // a little window up in the gable, round
    windowAt(b, x0 + w / 2, wallTop - Math.round(rh * 0.5), 'round', rng.chance(0.4), null, false, rng);
    // a chimney up through the roof on one side (chimney: the top of it, for the smoke)
    let chimney = null;
    if (!turret || rng.chance(0.5)) {
      const chx = Math.round(x0 + w * (seed % 2 ? 0.72 : 0.24)), cy = wallTop - Math.round(rh * 0.62);
      GA().masonry(b, chx, cy - 14, 10, 18, () => 0.55, seed + 4, 5, cy + 4);
      for (let x = chx - 1; x < chx + 11; x++) b.set(x, cy - 15, GA().STONE[5]);
      chimney = { x: chx + 5, y: cy - 16 };
    }
    // dormers in the slope of it: a pair, or one (not up against the chimney); a weathervane; lanterns off the eaves
    const pair = rr.next(), far = seed % 2 ? -1 : 1;
    for (const s of pair < 0.45 ? [-1, 1] : pair < 0.8 ? [far] : []) dormer(b, Math.round(roof.cx + s * w * 0.235), wallTop - Math.round(rh * 0.14), P, R, rr.chance(0.4));
    if (rr.chance(0.4)) vane(b, Math.round(roof.cx), wallTop - rh, rr.chance(0.5), rr.chance(0.5) ? 1 : -1);
    if (rr.chance(0.55)) for (const s of [-1, 1]) {
      const ex = Math.round(roof.cx + s * (roof.half + 3.6));
      b.set(ex, wallTop, GA().IRON[3]);
      b.set(ex, wallTop + 1, GA().IRON[2]);
      b.template(['.1.', '232', '343', '343', '232', '.1.'], { 1: GA().IRON[1], 2: GA().GOLD[2], 3: LIT[3], 4: LIT[4] }, ex - 1, wallTop + 2);
    }
    // a little round turret on one corner, a cone of a roof on it (flag: the tip of it)
    let flag = null;
    if (turret) {
      const tx = seed % 8 < 4 ? x0 - 6 : x0 + w - 20, tw = 26, ty = wallTop - 26;
      GA().masonry(b, tx, ty, tw, bodyH - FOOT + 26 - STOREY, (x) => GA().roundLit((x - tx + 0.5) / tw), seed + 7, 8, ty + bodyH - FOOT + 26 - STOREY);
      windowAt(b, tx + tw / 2, ty + 10, 'tall', true, null, false, rng);
      for (let y = ty - 34; y <= ty; y++) {
        const t = (y - (ty - 34)) / 34, hw = 2 + (tw / 2 + 3) * Math.pow(t, 0.9);
        for (let x = Math.floor(tx + tw / 2 - hw); x <= Math.ceil(tx + tw / 2 + hw); x++) b.set(x, y, shade(R, 0.3 + ((x - (tx + tw / 2 - hw)) / (2 * hw)) * 0.4 - ((ty - y) % 4 === 0 ? 0.15 : 0), x, y));
      }
      for (let y = ty - 42; y < ty - 33; y++) b.set(Math.round(tx + tw / 2), y, GA().GOLD[y < ty - 38 ? 4 : 2]);
      flag = { x: Math.round(tx + tw / 2), y: ty - 42 };
    }
    // ivy up a corner, now and then
    if (rng.chance(0.6)) GA().ivy(b, seed % 2 ? x0 + 4 : x0 + w - 6, floor - FOOT, rng.int(40, bodyH), 12, seed, 0.7);
    b.outline((c) => Color.darkenInt(c, 0.45));
    return { canvas: b.toCanvas(), w: Wd, h: Ht, floor, door, x0, wallW: w, chimney, floors, wallTop, posts, doorBay, windows, turret, roof, flag };
  }

  // --- what you can hide behind ------------------------------------------------------------------------

  // how wide each is (what you're hidden behind, either side of its middle), how tall
  const COVER = { barrels: [34, 30], crates: [40, 40], hay: [38, 32], cart: [64, 34], planter: [48, 30], well: [40, 34], stall: [62, 30], fountain: [120, 36], statue: [34, 36], topiary: [34, 38] };

  function barrelAt(b, x0, y1, h = 22) {
    const w = 16;
    for (let y = y1 - h; y < y1; y++) {
      const t = (y - (y1 - h)) / h, bulge = Math.round(Math.sin(t * Math.PI) * 2);
      for (let x = x0 - bulge; x < x0 + w + bulge; x++) {
        const u = (x - (x0 - bulge)) / (w + 2 * bulge);
        let l = 0.25 + Math.sin(u * Math.PI) * 0.45 + (u > 0.55 ? 0.12 : 0);
        if ((x - x0 + 16) % 4 === 0) l -= 0.15;
        b.set(x, y, shade(TIMBER.slice(1), l, x, y));
      }
    }
    for (const hy of [y1 - h + 2, y1 - h + Math.round(h * 0.35), y1 - Math.round(h * 0.3), y1 - 3]) for (let x = x0 - 2; x < x0 + w + 2; x++) {
      const t = (hy - (y1 - h)) / h, bulge = Math.round(Math.sin(t * Math.PI) * 2);
      if (x < x0 - bulge || x >= x0 + w + bulge) continue;
      b.set(x, hy, GA().IRON[x > x0 + w * 0.6 ? 4 : 2]);
    }
    for (let x = x0; x < x0 + w; x++) b.set(x, y1 - h, TIMBER[5]);
  }

  function barrels() {
    const [w, h] = COVER.barrels, b = new PixelBuffer(w + 6, h + 4);
    barrelAt(b, 2, h + 3, 22);
    barrelAt(b, 18, h + 3, 22);
    barrelAt(b, 10, h + 3 - 21, 12);
    b.outline((c) => Color.darkenInt(c, 0.45));
    return b.toCanvas();
  }

  function crateAt(b, x0, y1, s, rng) {
    for (let y = y1 - s; y < y1; y++) for (let x = x0; x < x0 + s; x++) {
      const edge = x === x0 || y === y1 - s || x === x0 + s - 1 || y === y1 - 1 || x < x0 + 3 || x > x0 + s - 4 || y < y1 - s + 3 || y > y1 - 4;
      let k = edge ? 4 : 3;
      if (!edge && (y - (y1 - s)) % 5 === 0) k = 2;
      if (x === x0 + s - 1 || y === y1 - 1) k = 1;
      b.set(x, y, TIMBER[k]);
    }
    for (let k = 3; k < s - 3; k++) b.set(x0 + k, y1 - 3 - k + (k > s - 6 ? 0 : 0), TIMBER[5]);
    if (rng.chance(0.5)) for (let k = 0; k < 4; k++) b.set(x0 + 5 + k, y1 - s + 7, GA().GOLD[2]);
  }

  function crates(seed) {
    const rng = new Utils.Random(seed + 301), [w, h] = COVER.crates, b = new PixelBuffer(w + 4, h + 4);
    crateAt(b, 2, h + 3, 20, rng);
    crateAt(b, 22, h + 3, 20, rng);
    crateAt(b, 10 + (seed % 2) * 6, h + 3 - 20, 20, rng);
    b.outline((c) => Color.darkenInt(c, 0.45));
    return b.toCanvas();
  }

  function hay() {
    const [w, h] = COVER.hay, b = new PixelBuffer(w + 4, h + 4), rng = new Utils.Random(77);
    const bale = (x0, y1, bw, bh) => {
      for (let y = y1 - bh; y < y1; y++) for (let x = x0; x < x0 + bw; x++) {
        let l = 0.5 + ((x - x0) / bw) * 0.25 + (rng.next() - 0.5) * 0.3 - (y === y1 - 1 ? 0.3 : 0);
        if ((x - x0) === 7 || (x - x0) === bw - 8) l = 0.15; // (the twine)
        b.set(x, y, shade(SAND, l, x, y));
      }
      for (let x = x0; x < x0 + bw; x += 2) if (rng.chance(0.6)) b.set(x, y1 - bh - 1, SAND[3]);
    };
    bale(2, h + 3, 34, 16);
    bale(6, h + 3 - 16, 28, 15);
    b.outline((c) => Color.darkenInt(c, 0.45));
    return b.toCanvas();
  }

  function cart(seed) {
    const rng = new Utils.Random(seed + 501), [w, h] = COVER.cart, b = new PixelBuffer(w + 20, h + 8);
    const bed = h - 8;
    // what's on it: sacks, or pumpkins and apples
    for (let i = 0; i < 4; i++) {
      const sx = 6 + i * 14, sh = rng.int(12, 18);
      for (let y = bed - sh; y < bed; y++) for (let x = sx; x < sx + 14; x++) {
        const u = (x - sx) / 14, v = (y - (bed - sh)) / sh;
        if (Math.hypot(u - 0.5, (v - 0.6) * 0.8) > 0.55) continue;
        b.set(x, y, shade(seed % 2 ? CANVAS : CLOTHS[3], 0.35 + u * 0.4 - v * 0.15, x, y));
      }
    }
    // the bed, its sides, the wheel, the shafts
    for (let y = bed; y < bed + 8; y++) for (let x = 2; x < w; x++) b.set(x, y, TIMBER[y === bed ? 5 : y === bed + 7 ? 1 : 3 + ((x % 9) === 0 ? -1 : 0)]);
    for (let x = w; x < w + 16; x++) b.set(x, bed + 3 - Math.round((x - w) * 0.25), TIMBER[4]);
    const wx = Math.round(w * 0.45), wy = h - 4, r = 10;
    for (let a = 0; a < TAU; a += 0.02) {
      b.set(Math.round(wx + Math.cos(a) * r), Math.round(wy + Math.sin(a) * r), TIMBER[1]);
      b.set(Math.round(wx + Math.cos(a) * (r - 1)), Math.round(wy + Math.sin(a) * (r - 1)), TIMBER[4]);
    }
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU;
      b.line(wx, wy, Math.round(wx + Math.cos(a) * (r - 1)), Math.round(wy + Math.sin(a) * (r - 1)), TIMBER[3]);
    }
    b.rect(wx - 1, wy - 1, 3, 3, GA().IRON[3]);
    b.outline((c) => Color.darkenInt(c, 0.45));
    return b.toCanvas();
  }

  function planter(seed) {
    const [w, h] = COVER.planter, b = new PixelBuffer(w + 4, h + 4), rng = new Utils.Random(seed + 601);
    GA().masonry(b, 2, h + 3 - 12, w, 12, () => 0.62, seed, 6, h + 3);
    for (let x = 1; x < w + 3; x++) b.set(x, h + 3 - 13, GA().STONE[6]);
    // a hedge in it, clipped square, flowers in it
    for (let y = 2; y < h + 3 - 13; y++) for (let x = 4; x < w; x++) {
      b.set(x, y, clipped(0.34 + ((x - 4) / w) * 0.26 + (y < 4 ? 0.3 : y < 6 ? 0.12 : 0) - (y > h - 13 ? 0.18 : 0), x, y));
      if (rng.chance(0.04)) b.set(x, y, PETALS[seed % PETALS.length]);
    }
    b.outline((c) => Color.darkenInt(c, 0.45));
    return b.toCanvas();
  }

  function well() {
    const [w, h] = COVER.well, b = new PixelBuffer(w + 8, h + 40);
    const F = h + 39;
    GA().masonry(b, 4, F - 24, w, 24, (x) => GA().roundLit((x - 4) / w), 5, 6, F);
    for (let x = 3; x < w + 5; x++) b.set(x, F - 25, GA().STONE[6]);
    // its little roof on two posts, a bucket on a rope
    timber(b, 7, F - 60, 3, 36, true);
    timber(b, w - 1, F - 60, 3, 36, true);
    for (let y = F - 72; y < F - 58; y++) {
      const t = (y - (F - 72)) / 14, hw = 4 + t * (w / 2 + 4);
      for (let x = Math.floor(w / 2 + 4 - hw); x <= Math.ceil(w / 2 + 4 + hw); x++) b.set(x, y, shade(ROOFS[0], 0.3 + (x / w) * 0.4 - ((F - 58 - y) % 3 === 0 ? 0.15 : 0), x, y));
    }
    b.line(10, F - 54, w - 1, F - 54, TIMBER[4]);
    b.line(w / 2 + 4, F - 54, w / 2 + 4, F - 40, CANVAS[1]);
    b.template(['1111', '1221', '1221', '.11.'], { 1: TIMBER[2], 2: TIMBER[4] }, w / 2 + 2, F - 40);
    b.outline((c) => Color.darkenInt(c, 0.45));
    return b.toCanvas();
  }

  // what's sold on a stall: [cloth (awning), the goods]
  const STALLS = ['fruit', 'bread', 'flowers', 'cloth', 'pots', 'fish'];
  function stall(kind) {
    const k = STALLS.indexOf(kind), [w, h] = COVER.stall, H = 76, b = new PixelBuffer(w + 10, H), F = H - 1, rng = new Utils.Random(k + 701);
    const cl = CLOTHS[k % CLOTHS.length];
    // the counter
    for (let y = F - h + 6; y < F; y++) for (let x = 5; x < w + 5; x++) {
      const inP = (x - 5) % 8;
      b.set(x, y, TIMBER[y === F - h + 6 ? 5 : inP === 0 ? 1 : inP === 7 ? 4 : 3]);
    }
    for (let x = 3; x < w + 7; x++) for (let y = F - h + 3; y < F - h + 6; y++) b.set(x, y, TIMBER[y === F - h + 3 ? 5 : 2]);
    // a cloth over the front of it, the stall's colour
    for (let y = F - h + 7; y < F - h + 16; y++) for (let x = 6; x < w + 4; x++) b.set(x, y, cl[((x >> 2) % 2) ? 2 : 1]);
    for (let x = 6; x < w + 4; x += 4) b.set(x + 2, F - h + 16, cl[1]);
    // the goods along the top of it
    const top = F - h + 3;
    for (let x = 8; x < w + 2; x += 1) {
      let c = null, hh = 0;
      if (kind === 'fruit') { c = [PETALS[0], PETALS[1], PETALS[2], C('#7ac04a')][Math.floor(x / 9) % 4]; hh = 3 + Math.round(Math.sin(x * 0.7) * 1.5 + 1.5); }
      else if (kind === 'bread') { c = SAND[(x % 7 < 2) ? 2 : 3]; hh = x % 12 < 9 ? 4 + (x % 12 > 2 && x % 12 < 7 ? 1 : 0) : 0; }
      else if (kind === 'flowers') { c = rng.chance(0.4) ? LEAVES[3] : PETALS[rng.int(0, 6)]; hh = rng.int(3, 8); }
      else if (kind === 'cloth') { c = CLOTHS[Math.floor(x / 10) % 5][2]; hh = 5 + (Math.floor(x / 10) % 2); }
      else if (kind === 'pots') { c = x % 13 < 10 ? C(['#a85a34', '#c8784a', '#6a8aa8'][Math.floor(x / 13) % 3]) : null; hh = c ? 6 + Math.round(Math.sin(((x % 13) / 10) * Math.PI) * 2) : 0; }
      else { c = x % 11 < 9 ? GA().STONE[5] : null; hh = c ? 2 + (x % 11 > 2 && x % 11 < 7 ? 1 : 0) : 0; }
      const lit = c ? C(Color.shade(Color.intToHex(c), 0.12)) : null;
      for (let k2 = 1; k2 <= hh; k2++) if (c) b.set(x, top - k2, k2 === hh && x % 3 === 0 ? lit : c);
    }
    // posts, and the awning: stripes, a scalloped edge
    timber(b, 6, 8, 3, F - h - 4, true);
    timber(b, w + 1, 8, 3, F - h - 4, true);
    for (let y = 2; y < 16; y++) for (let x = 1; x < w + 9; x++) {
      const stripe = Math.floor((x - 1) / 6) % 2, l = 0.4 + (x / w) * 0.3 - (y > 12 ? 0.15 : 0);
      b.set(x, y, stripe ? shade(cl, l, x, y) : shade(CANVAS, l + 0.1, x, y));
    }
    for (let x = 1; x < w + 9; x++) {
      const s = (x - 1) % 6, dip = s === 2 || s === 3 ? 3 : s === 1 || s === 4 ? 2 : 1;
      for (let k2 = 0; k2 < dip; k2++) b.set(x, 16 + k2, Math.floor((x - 1) / 6) % 2 ? cl[1] : CANVAS[2]);
    }
    b.outline((c) => Color.darkenInt(c, 0.45));
    return b.toCanvas();
  }

  /** The market's fountain: a wide stone basin, a column in the middle, a bowl up top, an elf with a leaf pouring. */
  function fountain() {
    const [w] = COVER.fountain, H = 104, b = new PixelBuffer(w + 8, H), F = H - 1, S = GA().STONE;
    // the basin
    for (let y = F - 26; y < F; y++) for (let x = 4; x < w + 4; x++) {
      const u = (x - 4) / w;
      b.set(x, y, shade(S, 0.35 + Math.sin(u * Math.PI) * 0.35 + (u > 0.5 ? 0.1 : 0) - (y > F - 4 ? 0.2 : 0), x, y));
    }
    for (let x = 2; x < w + 6; x++) {
      b.set(x, F - 27, S[6]);
      b.set(x, F - 26, S[4]);
    }
    for (let x = 8; x < w; x += 16) for (let y = F - 22; y < F - 6; y++) b.set(x, y, S[2]);
    // the column, the bowl
    const cx = Math.round(w / 2 + 4);
    for (let y = F - 64; y < F - 26; y++) for (let x = cx - 5; x <= cx + 5; x++) b.set(x, y, S[x === cx - 5 ? 2 : x > cx + 2 ? 5 : 4]);
    for (let y = F - 70; y < F - 62; y++) {
      const hw = 22 - (y - (F - 70)) * 2;
      for (let x = cx - hw; x <= cx + hw; x++) b.set(x, y, S[y === F - 70 ? 6 : x > cx + hw / 3 ? 5 : 3]);
    }
    // the statue on top: a figure with a leaf held up (gold), water from the leaf
    for (let y = F - 96; y < F - 70; y++) {
      const t = (y - (F - 96)) / 26, hw = t < 0.25 ? 3 : 3 + t * 3;
      for (let x = Math.round(cx - hw); x <= Math.round(cx + hw); x++) b.set(x, y, S[x > cx ? 6 : 4]);
    }
    b.rect(cx - 2, F - 101, 5, 5, S[5]);
    GA().leaf(b, cx + 4, F - 98, 1, -1, 9, GA().GOLD, 0.4);
    // the water: in the bowl and the basin, falling from the bowl's edge
    const water = ramp('#3a7a9a', '#5aa6c4', '#8ad0e4', '#d8f4fa');
    for (let x = 8; x < w; x++) for (let y = F - 29; y < F - 27; y++) b.set(x, y, water[(x + y) % 5 === 0 ? 3 : 2]);
    for (const s of [-1, 1]) for (let y = F - 64; y < F - 28; y++) {
      const x = Math.round(cx + s * (22 + (y - (F - 64)) * 0.25));
      b.set(x, y, water[(y % 3) ? 2 : 3]);
    }
    b.outline((c) => Color.darkenInt(c, 0.45));
    return b.toCanvas();
  }

  /** A statue on a plinth (the castle district): an elf in a long robe, a hand raised; pale marble. */
  function statue(seed) {
    const [w, h] = COVER.statue, H = h + 64, b = new PixelBuffer(w + 6, H), F = H - 1, S = GA().STONE;
    GA().masonry(b, 3, F - h, w, h, (x) => 0.45 + ((x - 3) / w) * 0.3, seed, 9, F);
    for (let x = 1; x < w + 5; x++) {
      b.set(x, F - h - 1, S[6]);
      b.set(x, F - h, S[4]);
    }
    const cx = Math.round(w / 2 + 3);
    for (let y = F - h - 52; y < F - h - 1; y++) {
      const t = (y - (F - h - 52)) / 51, hw = t < 0.14 ? 3 : 3 + t * 6;
      for (let x = Math.round(cx - hw); x <= Math.round(cx + hw); x++) b.set(x, y, S[clamp(Math.round(3 + ((x - (cx - hw)) / (2 * hw)) * 3 - (Math.abs(x - cx) < 1 && t > 0.3 ? 1 : 0)), 0, 6)]);
    }
    b.rect(cx - 2, F - h - 58, 5, 6, S[5]);
    b.set(cx - 3, F - h - 56, S[5]); // (the ear)
    b.set(cx - 4, F - h - 58, S[5]);
    const d = seed % 2 ? 1 : -1;
    b.line(cx + d * 3, F - h - 44, cx + d * 9, F - h - 60, S[5]);
    b.line(cx + d * 4, F - h - 44, cx + d * 10, F - h - 60, S[4]);
    b.outline((c) => Color.darkenInt(c, 0.45));
    return b.toCanvas();
  }

  /** A topiary: a round bush on a cone, or a spiral cone, in a stone pot. */
  function topiary(seed) {
    const [w, h] = COVER.topiary, b = new PixelBuffer(w + 4, h + 20), F = h + 19, rng = new Utils.Random(seed + 901);
    GA().masonry(b, 8, F - 10, w - 12, 10, () => 0.6, seed, 5, F);
    for (let x = 7; x < w - 3; x++) b.set(x, F - 11, GA().STONE[6]);
    const cx = (w + 4) / 2;
    for (let y = 0; y < F - 11; y++) for (let x = 0; x < w + 4; x++) {
      const u = (x - cx) / (w / 2), v = y / (F - 11); // (how far across it, and down)
      const inside = seed % 2 ? Math.abs(u) < v * 1.02 && v > 0.04 : Math.hypot(u, (v - 0.55) * 2.1) < 0.98;
      if (!inside) continue;
      b.set(x, y, clipped(0.24 + (u + 1) * 0.2 + (0.5 - v) * 0.34 - (seed % 2 && (y + Math.round(u * 6)) % 9 < 2 ? 0.34 : 0), x, y));
    }
    b.outline((c) => Color.darkenInt(c, 0.45));
    return b.toCanvas();
  }

  // --- about the place ---------------------------------------------------------------------------------

  /** A lamp post: a curled iron post, a lantern hanging off it like a leaf. */
  function lamp() {
    const b = new PixelBuffer(22, 76), F = 75, I = GA().IRON;
    for (let y = 14; y < F; y++) for (let x = 9; x < 12; x++) b.set(x, y, I[x === 9 ? 1 : x === 11 ? 4 : 2]);
    for (let x = 6; x < 15; x++) for (let y = F - 4; y < F; y++) b.set(x, y, I[y === F - 4 ? 4 : 2]);
    // the crook at the top, curling over
    GA().curve(b, [[10, 16], [11, 8], [15, 4], [19, 7], [18, 12]], I[3], 2);
    b.template(['.1.', '121', '1341', '1341', '1221', '.11.'].map((r) => r.padEnd(4, '.')), { 1: I[1], 2: GA().GOLD[2], 3: LIT[3], 4: LIT[4] }, 16, 12);
    b.outline((c) => Color.darkenInt(c, 0.45));
    return b.toCanvas();
  }

  function bench() {
    const b = new PixelBuffer(36, 18), F = 17;
    for (let x = 2; x < 34; x++) {
      for (const [y, k] of [[F - 9, 5], [F - 8, 3], [F - 14, 4], [F - 13, 2]]) b.set(x, y, TIMBER[k]);
    }
    for (const x of [4, 30]) {
      for (let y = F - 15; y < F; y++) b.set(x, y, GA().IRON[2]);
      b.set(x + 1, F - 1, GA().IRON[2]);
      b.set(x - 1, F - 1, GA().IRON[2]);
    }
    b.outline((c) => Color.darkenInt(c, 0.45));
    return b.toCanvas();
  }

  /** A long banner hanging from a pole: the kingdom's green and a gold leaf, or another colour. */
  function banner(colorIx = 2) {
    const b = new PixelBuffer(20, 64), cl = CLOTHS[colorIx];
    for (let x = 1; x < 19; x++) b.set(x, 2, GA().IRON[3]);
    for (let y = 3; y < 60; y++) for (let x = 3; x < 17; x++) {
      const v = y - 3;
      if (y > 50 && Math.abs(x - 10) < (y - 50) * 0.8) continue; // (cut in a point at the bottom)
      b.set(x, y, cl[x === 3 ? 0 : x > 13 ? 2 : 1 + (v % 14 === 0 ? 1 : 0)]);
    }
    for (let y = 4; y < 58; y++) {
      b.set(4, y, GA().GOLD[2]);
      b.set(15, y, GA().GOLD[2]);
    }
    GA().leaf(b, 10, 32, 0, -1, 14, GA().GOLD, 0.4);
    b.outline((c) => Color.darkenInt(c, 0.45));
    return b.toCanvas();
  }

  /** Bunting strung across, w wide: the line sagging, little flags of every colour. */
  function bunting(w) {
    const b = new PixelBuffer(w, 22), rng = new Utils.Random(w);
    for (let x = 0; x < w; x++) {
      const y = Math.round(3 + Math.sin((x / w) * Math.PI) * 10);
      b.set(x, y, TIMBER[2]);
      if (x % 10 === 2) {
        const cl = CLOTHS[rng.int(0, CLOTHS.length - 1)];
        for (let k = 0; k < 6; k++) for (let j = -3 + Math.ceil(k / 2); j <= 3 - Math.ceil(k / 2); j++) b.set(x + 3 + j, y + 1 + k, cl[j > 0 ? 3 : 2]);
      }
    }
    return b.toCanvas();
  }

  /** A low hedge along the front (w wide), clipped, flowers in it here and there. */
  function hedge(w, seed = 1) {
    const h = 16, b = new PixelBuffer(w, h + 2), rng = new Utils.Random(seed + 1101);
    for (let x = 0; x < w; x++) {
      const top = 2 + Math.round(Math.sin(x * 0.3 + seed) * 0.8 + rng.next());
      for (let y = top; y < h + 2; y++) {
        const d = y - top;
        b.set(x, y, clipped(d < 2 ? 0.86 : d < 4 ? 0.62 : 0.5 - (d / h) * 0.34, x, y));
        if (rng.chance(0.012)) b.set(x, y, PETALS[rng.int(0, 6)]);
      }
    }
    return b.toCanvas();
  }

  /** A bed of flowers, w wide. */
  function flowerbed(w, seed = 1) {
    const b = new PixelBuffer(w, 12), rng = new Utils.Random(seed + 1201);
    for (let x = 0; x < w; x++) {
      for (let y = 6; y < 12; y++) b.set(x, y, shade(LEAVES, 0.2 + (rng.next() * 0.4), x, y));
      if (rng.chance(0.6)) {
        const hh = rng.int(2, 6);
        for (let k = 0; k < hh; k++) b.set(x, 11 - k - 3, LEAVES[2]);
        b.set(x, 11 - hh - 3, PETALS[rng.int(0, 6)]);
      }
    }
    return b.toCanvas();
  }

  // --- the street --------------------------------------------------------------------------------------

  /** Cobbles: a TILE-wide strip of them, h tall (it wraps): rounded stones, lit on top, dark between. */
  function cobbles(h, seed = 1) {
    const b = new PixelBuffer(TILE, h), rng = new Utils.Random(seed + 1301);
    for (let y = 0; y < h; y++) for (let x = 0; x < TILE; x++) b.set(x, y, COBBLE[0]);
    for (let row = 0, y = 0; y < h; row++) {
      const rh = 4 + Math.floor((y / h) * 4);
      let x = (row % 2) * 5;
      while (x < TILE) {
        const sw = rng.int(6, 10) + Math.floor((y / h) * 3);
        const tone = 2 + rng.range(-0.8, 0.8);
        for (let yy = y; yy < Math.min(h, y + rh - 1); yy++) for (let xx = x; xx < x + sw - 1; xx++) {
          const u = (xx - x) / (sw - 1), v = (yy - y) / (rh - 1);
          if ((u < 0.12 || u > 0.88) && (v < 0.2 || v > 0.8)) continue;
          b.set(xx % TILE, yy, COBBLE[clamp(Math.round(tone + (v < 0.35 ? 1 : v > 0.75 ? -1 : 0) + (u > 0.6 ? 0.5 : 0) - (y / h) * 0.6), 0, 5)]);
        }
        x += sw;
      }
      y += rh;
    }
    return b.toCanvas();
  }

  NT.KingdomArt = {
    TILE, HOUSES, STOREY, FOOT, COVER, STALLS, PLASTERS, TIMBER, ROOFS, GLASS, LIT, LEAVES, PETALS, SAND, COBBLE, CLOTHS, CANVAS, SHUTTERS,
    plaster, timber, brace, windowAt, doorAt, wallLamp, roofHalf, barrelAt, crateAt,
    house: (s) => kept('house' + s, () => houseArt(s)),
    barrels: () => kept('barrels', barrels),
    crates: (s = 0) => kept('crates' + s, () => crates(s)),
    hay: () => kept('hay', hay),
    cart: (s = 0) => kept('cart' + s, () => cart(s)),
    planter: (s = 0) => kept('planter' + s, () => planter(s)),
    well: () => kept('well', well),
    stall: (k) => kept('stall' + k, () => stall(k)),
    fountain: () => kept('fountain', fountain),
    statue: (s = 0) => kept('statue' + s, () => statue(s)),
    topiary: (s = 0) => kept('topiary' + s, () => topiary(s)),
    lamp: () => kept('lamp', lamp),
    bench: () => kept('bench', bench),
    banner: (c = 2) => kept('banner' + c, () => banner(c)),
    bunting: (w) => kept('bunting' + w, () => bunting(w)),
    hedge: (w, s = 1) => kept('hedge' + w + '.' + s, () => hedge(w, s)),
    flowerbed: (w, s = 1) => kept('flowerbed' + w + '.' + s, () => flowerbed(w, s)),
    cobbles: (h, s = 1) => kept('cobbles' + h + '.' + s, () => cobbles(h, s)),
  };
})(window.NT);
