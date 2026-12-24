/*
 * The castle's training grounds, drawn in code (js/game/play/castle.js puts them together, and has what moves). Out the
 * back of the hall, in the open: sand, and the castle standing over the whole length of it. Left to right:
 *
 *   the keep     the back of it, going up out of sight; the door you come out of (GROUNDS.door), a bit of the hall
 *                through it once it's off its hinges
 *   the armoury  a covered walk along the foot of the castle's wing, lamps lit in it: shields, spears, helmets on
 *                shelves, suits of armour, a stair. Racks and barrels out in front of it, a grindstone
 *   the ring     a circle marked in the sand, a green leaf in coloured sand in the middle of it, a rope along the back;
 *                the royal box over it - thrones under a striped awning, green cloths over the rail, the kingdom's tree
 *                in gold on the wall behind; the great hall's copper roof over that
 *   the butts    targets, a straw stag, bales stacked behind them; more of the covered walk; benches to watch from
 *   the gate     the outer wall, old and mossy, two piers in it with nothing between them but the gate (GROUNDS.gate:
 *                js/art/kingdom-views.js has it): the forest through it, and over the top
 *
 * Round towers with copper roofs all along it (TOWERS). What's over the wall is left clear: the sky, the great trees and
 * the city are the town's own (js/game/play/kingdom.js), going by behind it.
 *
 * NT.CastleGrounds: GROUNDS (where everything is), art() (all of that), and what stands about on the sand: rack(kind)
 * ('swords' 'spears' 'bows' 'helms'), dummy(k), target(k), stag(), bales(k), barrel(k), grind(), brazier(),
 * coals(f), gong(), drum(), climb(), quintain(f), bags(f), stand(), spout(f), barrow(), pole(f, c), rope(w),
 * arrow(k), near(kind) (close up, along the bottom)
 *
 * Light comes from up on the right. Everything's made once and kept.
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer, Utils } = NT;
  const C = (h) => Color.toInt(h);
  const { clamp, TAU, hash2 } = Utils;
  const H = NT.Config.height;
  const GA = () => NT.GateArt, FA = () => NT.ForestArt, K = () => NT.KingdomArt;
  const { shade, mix, pointed, ribbon, model, CREAM, VERD, GOLD, WINE, VELVET, OAK, STEEL, IRON, LEAF, PAPER } = NT.CastleHall.tools;
  const ramp = (...a) => a.map(C);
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
  const rim = (c) => Color.darkenInt(c, 0.42);

  // where it all is: the line you run along, the foot of the wall behind it, the door in from the hall, the gate out
  const GROUNDS = { w: 1440, floor: 300, wall: 288, door: 60, gate: 1350 };
  const { w: W, wall: WB } = GROUNDS;
  const TOWERS = [[150, 44, 116], [478, 40, 132], [864, 40, 128], [1204, 44, 120]]; // [its left edge, how wide, where its roof starts]
  const TOP = 108; // the wing's: its battlements stand on this
  const EAVE = 192; // the line between its two storeys
  const BOX = 691; // the middle of the royal box (and the ring)
  GROUNDS.box = BOX;
  GROUNDS.lamps = []; // (the lamps in the covered walk: where, for their light)

  const SAND = ramp('#5e4a2e', '#846a42', '#a68a58', '#c6aa72', '#dfc791', '#f0dfb2', '#fbf1d2');
  const STRAW = ramp('#4e3a1a', '#7c5c26', '#ab8438', '#d2ae54', '#edd480', '#fbeeb0');
  const INSIDE = ramp('#110e0d', '#1f1916', '#332a23', '#4e4133', '#726048', '#9f8a68', '#d2bd92');
  const SACK = ramp('#4a3a28', '#71593a', '#987b52', '#bd9f70', '#dcc496');
  const LACQUER = ramp('#2a0a0c', '#5a1416', '#8e2420', '#c23e2c', '#e8744a');

  const dapple = (x, y) => {
    const n = FA().noise2(x * 0.024 + y * 0.014, y * 0.034, 77);
    return n > 0.62 ? 0.11 : n > 0.56 ? 0.05 : n < 0.34 ? -0.07 : 0;
  };

  /** A canvas, copied in at (x0, y0), k times the size; how(c, x, y): each of its colours, on the way. */
  function paste(b, canvas, x0, y0, how, k = 1) {
    const { width: w, height: h } = canvas, d = canvas.getContext('2d').getImageData(0, 0, w, h).data;
    for (let y = 0; y < Math.floor(h * k); y++) for (let x = 0; x < Math.floor(w * k); x++) {
      const i = (Math.floor(y / k) * w + Math.floor(x / k)) * 4;
      if (d[i + 3] < 128) continue;
      const c = ((255 << 24) | (d[i + 2] << 16) | (d[i + 1] << 8) | d[i]) >>> 0;
      b.set(x0 + x, y0 + y, how ? how(c, x0 + x, y0 + y) : c);
    }
  }

  /** Leaves by the hundred: n clumps of them, r px across, wherever where() says; the light on the right of each. */
  function foliage(b, n, r, R, rng, where) {
    for (let i = 0; i < n; i++) {
      const [cx, cy, up] = where(i);
      for (let k = 0; k < r * 7; k++) {
        const a = rng.range(0, TAU), q = Math.sqrt(rng.next()) * r, dx = Math.cos(a) * q, dy = Math.sin(a) * q * 0.72, x = Math.round(cx + dx), y = Math.round(cy + dy);
        const l = clamp(0.4 + (dx * 0.5 - dy * 0.9) / r * 0.4 + (up || 0) + rng.range(-0.12, 0.12), 0, 1), c = R[Math.round(l * (R.length - 1))], d = R[Math.max(0, Math.round(l * (R.length - 1)) - 1)];
        b.set(x, y, c);
        b.set(x + (k % 2 ? 1 : -1), y, c);
        b.set(x, y + 1, d);
      }
    }
  }

  // --- the castle, along the back -------------------------------------------------------------------------------

  /** A band of moulded stone along a wall, a line of gold in it. */
  function course(b, x0, x1, y, L) {
    for (let x = x0; x < x1; x++) for (let k = 0; k < 7; k++) b.set(x, y + k, shade(k === 3 ? GOLD : GA().STONE, [0.95, 0.86, 0.6, 0.66, 0.7, 0.4, 0.2][k] + L(x, y) * 0.5, x, y + k));
  }

  /** A window of two pointed lights, a round one over them (cx: its middle; y: its top; lit: a lamp on inside). */
  function lancets(b, cx, y, h, lit) {
    const S = GA().STONE, dark = ramp('#16262c', '#234048', '#3a626a', '#6a9a9c', '#b4d8cc'), warm = K().LIT;
    for (let v = 0; v < h; v++) for (let u = -14; u <= 14; u++) {
      const x = cx + u, yy = y + v;
      if (v < pointed(u, 14, 17)) continue;
      if (Math.abs(u) > 11 || v < 3 + pointed(u, 11, 14)) {
        b.set(x, yy, shade(S, 0.84 + (u > 0 ? 0.08 : -0.16), x, yy));
        continue;
      }
      const s = u < 0 ? -1 : 1, q = u - s * 5.6, light = Math.abs(q) <= 4.2 && v >= 15 + pointed(q, 4.2, 6), eye = Math.hypot(u, v - 12) < 3.6;
      if (!light && !eye) b.set(x, yy, shade(S, 0.72, x, yy));
      else if (light && (v % 8 === 0 || Math.abs(q) < 0.6)) b.set(x, yy, lit ? warm[1] : dark[0]);
      else b.set(x, yy, lit ? shade(warm, 0.62 + (1 - v / h) * 0.3, x, yy) : shade(dark, 0.24 + ((x + yy) % 19 < 5 ? 0.42 : 0) + (1 - v / h) * 0.24, x, yy));
    }
    for (let u = -17; u <= 17; u++) for (let k = 0; k < 4; k++) b.set(cx + u, y + h + k, shade(S, [0.96, 0.7, 0.45, 0.24][k], cx + u, y + h + k));
  }

  /** A long banner down a wall: green, gold down its edges, the leaf. */
  function banner(b, cx, y0, w, h, r = VELVET) {
    const half = w >> 1;
    for (let x = -half - 3; x <= half + 3; x++) for (let k = 0; k < 2; k++) b.set(cx + x, y0 - 2 + k, GOLD[k ? 2 : 5]);
    for (let y = 0; y < h; y++) for (let x = -half; x <= half; x++) {
      const tail = h - 10, cut = y > tail ? half - (y - tail) * (half / 10) : half + 1;
      if (Math.abs(x) > cut) continue;
      const wave = Math.sin(y * 0.09 + cx) * 0.07 + Math.sin(x * 0.7 + cx) * 0.06;
      b.set(cx + x, y0 + y, Math.abs(x) >= Math.min(half, cut) - 1.4 || y === 2 ? GOLD[x > 0 ? 4 : 3] : shade(r, 0.56 + wave - (y < 3 ? 0.2 : 0), cx + x, y0 + y));
    }
    GA().leaf(b, cx, y0 + h * 0.66, 0, -1, Math.round(w * 0.9), GOLD, 0.38);
    for (const s of [-1, 1]) GA().leaf(b, cx, y0 + h * 0.68, s, -0.6, Math.round(w * 0.36), GOLD, 0.42);
  }

  /** What's in an arch of the covered walk (kind), painted into its opening: inside(x, y) says where that is. */
  function within(b, cx, kind, inside) {
    const top = EAVE + 12, lamp = [cx + (kind === 'armour' ? -17 : 0), top + (kind === 'armour' ? 26 : 21)], foot = WB - 9;
    const lit = (x, y) => 0.12 + 0.62 * Math.exp(-((x - lamp[0]) ** 2 + (y - lamp[1]) ** 2) / 900);
    const put = (x, y, r, l) => inside(Math.round(x), Math.round(y)) && b.set(Math.round(x), Math.round(y), shade(r, l, Math.round(x), Math.round(y)));
    for (let y = top - 4; y < WB; y++) for (let x = cx - 34; x <= cx + 34; x++) {
      if (!inside(x, y)) continue;
      if (y >= foot) { // (its floor: flags, running back)
        const v = (y - foot) / 9, sx = Math.floor((x - cx) / (9 + v * 5) + 40);
        b.set(x, y, shade(INSIDE, 0.34 + v * 0.3 + (sx % 2 ? 0.1 : 0) + lit(x, y) * 0.3 - (y === foot ? 0.2 : 0), x, y));
      } else {
        const row = Math.floor((y - top) / 8), off = (row % 2) * 7;
        b.set(x, y, shade(INSIDE, lit(x, y) - ((y - top) % 8 === 0 || (x - cx + off + 70) % 14 === 0 ? 0.12 : 0), x, y));
      }
    }
    const box = (x0, y0, w, h, r, l = 0.5) => {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) put(x0 + x, y0 + y, r, l + (y === 0 ? 0.24 : 0) + (x === w - 1 ? 0.12 : x === 0 ? -0.14 : 0) - 0.24 + lit(x0 + x, y0 + y) * 0.7);
    };
    const shield = (x0, y0, r, tall) => {
      for (let y = -8; y <= (tall ? 11 : 8); y++) for (let x = -8; x <= 8; x++) {
        const d = tall ? (y < 0 ? Math.abs(x) / 7 : Math.hypot(x / 7, y / 11)) : Math.hypot(x, y) / 7.6;
        if (d > 1 || (tall && y < -7)) continue;
        put(x0 + x, y0 + y, d > 0.78 || Math.hypot(x, y) < 1.8 ? GOLD : r, 0.3 + lit(x0 + x, y0 + y) * 0.7 + (x - y) * 0.018);
      }
    };
    if (kind === 'shields') {
      for (const [dx, dy, r, t] of [[-17, 38, WINE, 0], [0, 34, VELVET, 1], [17, 38, STEEL, 0], [-9, 60, STEEL, 0], [9, 60, WINE, 0]]) shield(cx + dx, top + dy, r, t);
    } else if (kind === 'spears') {
      for (let i = 0; i < 9; i++) {
        const x = cx - 24 + i * 6;
        for (let y = top + 24 + (i % 3) * 2; y < foot; y++) put(x, y, y < top + 34 + (i % 3) * 2 ? STEEL : OAK, 0.4 + lit(x, y) * 0.6);
        put(x - 1, top + 30 + (i % 3) * 2, STEEL, 0.5);
        put(x + 1, top + 30 + (i % 3) * 2, STEEL, 0.9);
      }
      box(cx - 28, foot - 22, 56, 3, OAK);
    } else if (kind === 'shelves') {
      for (let k = 0; k < 3; k++) {
        const y = top + 36 + k * 16;
        box(cx - 26, y, 52, 2, OAK, 0.7);
        for (let i = 0; i < 5; i++) {
          const x = cx - 21 + i * 10.5;
          if (k === 2 || (i + k) % 3 === 2) box(x - 3, y - 6, 7, 6, [WINE, VELVET, SACK, PAPER][(i + k) % 4]);
          else for (let v = -4; v <= 4; v++) for (let u = -4; u <= 4; u++) if (Math.hypot(u, v) < 4.4 && v < 4) put(x + u, y - 5 + v, v === 0 && u > -1 ? IRON : STEEL, v === 0 && u > -1 ? 0 : 0.36 + lit(x, y) * 0.5 + (u - v) * 0.05);
        }
      }
    } else if (kind === 'armour') {
      paste(b, NT.CastleHall.armour(), cx - 9, WB - 80, (c, x, y) => (inside(x, y) ? mix(c, INSIDE[1], clamp(0.6 - lit(x, y) * 0.7, 0.05, 0.6)) : b.get(x, y)), 0.8);
      shield(cx - 17, top + 54, WINE, 1);
    } else if (kind === 'stair') {
      for (let k = 0; k < 9; k++) box(cx - 22 + k * 5, foot - 6 - k * 6, 60, 6 + k * 6, INSIDE, 0.62);
    } else if (kind === 'door') {
      for (let y = top + 26; y < foot; y++) for (let x = -13; x <= 13; x++) {
        if (y - top - 26 < pointed(x, 13, 15)) continue;
        const edge = Math.abs(x) > 10 || y - top - 29 < pointed(x, 10, 12);
        put(cx + x, y, edge ? CREAM : OAK, (edge ? 0.3 : 0.24) + lit(cx + x, y) * 0.6 - (!edge && (x + 40) % 5 === 0 ? 0.2 : 0));
      }
      for (const y of [top + 44, top + 60]) box(cx - 10, y, 21, 2, IRON, 0.8);
    } else { // a bench along the back, cloaks on pegs over it
      box(cx - 26, foot - 12, 52, 3, OAK, 0.8);
      for (const x of [-23, -1, 21]) box(cx + x, foot - 9, 3, 9, OAK);
      for (const [x, r] of [[-20, VELVET], [-7, WINE], [6, VELVET], [19, SACK]]) for (let y = 0; y < 26; y++) for (let u = -3 - (y >> 3); u <= 3 + (y >> 3); u++) put(cx + x + u, top + 32 + y, r, 0.3 + lit(cx + x, top + 40) * 0.6 + Math.sin(u * 1.4) * 0.14);
    }
    // the lamp, on its chain
    for (let y = top - 2; y < lamp[1] - 5; y++) put(lamp[0], y, IRON, 0.7);
    for (let y = -5; y <= 4; y++) for (let x = -3; x <= 3; x++) if (Math.abs(x) <= (y < -3 ? 1 : y > 2 ? 2 : 3)) put(lamp[0] + x, lamp[1] + y, Math.abs(x) === 3 || y < -3 || y > 2 ? GOLD : K().LIT, Math.abs(x) === 3 || y < -3 || y > 2 ? 0.6 : 0.96);
    GROUNDS.lamps.push(lamp);
  }

  /** The covered walk: arches from x0 to x1, a pier between each and the next, what's in each (kinds). */
  function arcade(b, x0, x1, kinds, L) {
    const n = kinds.length, wide = (x1 - x0) / n, S = GA().STONE;
    kinds.forEach((kind, i) => {
      const cx = Math.round(x0 + wide * (i + 0.5)), hw = wide / 2 - 7, top = EAVE + 12;
      const open = (x, y, d = 0) => Math.abs(x + 0.5 - cx) <= hw - d && y >= top + d + pointed(x + 0.5 - cx, hw - d, 26);
      within(b, cx, kind, (x, y) => open(x, y, 3));
      for (let y = top - 4; y < WB; y++) for (let x = Math.floor(cx - hw - 4); x <= cx + hw + 4; x++) {
        if (open(x, y, 3) || !open(x, y, -4)) continue; // (the arch, moulded)
        const d = open(x, y, 1) ? 2 : open(x, y, -1) ? 1 : 0;
        b.set(x, y, shade(S, [0.9, 0.7, 0.42][d] + (x > cx ? 0.06 : -0.08) + L(x, y) * 0.5, x, y));
      }
    });
    for (let i = 0; i <= n; i++) { // the piers: a shaft in front of each, a gold band, a leaf
      const px = Math.round(x0 + wide * i);
      for (let y = EAVE + 34; y < WB; y++) for (let x = -5; x <= 5; x++) {
        const base = y > WB - 9, cap = y < EAVE + 41, w = base || cap ? 5 : 4;
        if (Math.abs(x) > w) continue;
        b.set(px + x, y, shade(cap && y > EAVE + 38 ? GOLD : S, 0.4 + 0.46 * Math.sqrt(1 - (x / 5.6) ** 2) + x * 0.03 - (y === WB - 9 ? -0.16 : 0) + L(px, y) * 0.5, px + x, y));
      }
      GA().leaf(b, px, EAVE + 30, 0, -1, 14, GOLD, 0.4);
    }
  }

  /** The royal box, over the ring: steps, a rail hung with cloths, thrones, a striped awning; the tree on the wall behind. */
  function royalBox(b, cx, L) {
    const S = GA().STONE;
    // the niche: green marble, the kingdom's tree on it in gold
    for (let y = 118; y < 252; y++) for (let x = -46; x <= 46; x++) {
      const v = y - 118;
      if (v < pointed(x, 46, 44)) continue;
      const edge = Math.abs(x) > 41 || v < 5 + pointed(x, 41, 39), gold = !edge && (Math.abs(x) > 39 || v < 7 + pointed(x, 39, 37));
      b.set(cx + x, y, edge ? shade(S, 0.86 + (x > 0 ? 0.08 : -0.14), cx + x, y) : gold ? GOLD[x > 0 ? 5 : 3] : shade(VERD, 0.3 + FA().noise2(x * 0.06, y * 0.09, 5) * 0.34, cx + x, y));
    }
    ribbon(b, [[cx, 250], [cx - 1, 214], [cx + 1, 176], [cx, 140]], 2, (c) => GOLD[c > 0.5 ? 5 : c < -0.5 ? 2 : 3]);
    for (const s of [-1, 1]) for (const [y, len, up] of [[206, 30, 14], [190, 32, 22], [172, 25, 22], [156, 14, 14]]) {
      ribbon(b, [[cx, y], [cx + s * len * 0.5, y - up * 0.3], [cx + s * len, y - up]], 1, (c) => GOLD[c > 0 ? 3 : 5]);
      for (const [t, dy] of [[1, 0], [0.72, 1], [0.72, -1], [0.44, 1], [0.44, -1]]) GA().leaf(b, cx + s * len * t, y - up * Math.pow(t, 1.4) + dy, s * 0.7, dy > 0 ? 0.5 : -1, 9, GOLD, 0.42);
    }
    GA().leaf(b, cx, 142, 0, -1, 14, GOLD, 0.4);
    // the platform, steps up to it either side
    for (let y = 244; y < WB; y++) for (let x = -92; x <= 92; x++) {
      const u = (x + 92) % 23;
      b.set(cx + x, y, shade(S, (y < 247 ? 0.95 : u === 0 ? 0.3 : u === 1 ? 0.86 : y > WB - 6 ? 0.42 : 0.66) + L(cx + x, y) * 0.6, cx + x, y));
    }
    for (const s of [-1, 1]) for (let k = 0; k < 5; k++) for (let y = 252 + k * 7; y < WB; y++) for (let x = 0; x < 7; x++) b.set(cx + s * (93 + k * 6 + x), y, shade(S, (y === 252 + k * 7 ? 0.98 : 0.6 - (y - 252 - k * 7) * 0.012) + (s > 0 ? 0.06 : -0.06), x, y));
    // the thrones
    const throne = (x0, top, w, r) => {
      for (let y = top; y < 246; y++) for (let x = -w; x <= w; x++) {
        const v = y - top, arch = v < pointed(x, w, 9);
        if (arch) continue;
        const edge = Math.abs(x) > w - 2 || v < 3 + pointed(x, w - 2, 7);
        b.set(cx + x0 + x, y, edge ? shade(GOLD, x > 0 ? 0.9 : 0.5, x, y) : shade(r, 0.5 + (((x + y) % 6 === 0 || (x - y + 60) % 6 === 0) ? -0.16 : 0) + x * 0.014, x, y));
      }
      for (const s of [-1, 1]) GA().leaf(b, cx + x0 + s * (w - 1), top + 9, s * 0.4, -1, 8, GOLD, 0.4);
      GA().leaf(b, cx + x0, top + 3, 0, -1, 11, GOLD, 0.42);
    };
    throne(-34, 212, 9, WINE);
    throne(34, 212, 9, WINE);
    throne(0, 198, 12, VELVET);
    // the rail, cloths hung over it
    for (let x = -92; x <= 92; x++) for (let y = 230; y < 246; y++) {
      const v = y - 230, u = (x + 92) % 7;
      if (v < 3) b.set(cx + x, y, shade(v === 1 ? GOLD : S, [1, 0.8, 0.5][v], cx + x, y));
      else if (v > 13) b.set(cx + x, y, S[5]);
      else if (u < 4 && !((u === 0 || u === 3) && (v === 4 || v === 12))) b.set(cx + x, y, shade(S, [0.5, 0.9, 0.96, 0.64][u], cx + x, y));
    }
    for (const x0 of [-74, -37, 0, 37, 74]) {
      const big = x0 === 0, w = big ? 14 : 11, long = big ? 45 : 36;
      for (let y = 0; y < long; y++) for (let x = -w; x <= w; x++) {
        if (y > long - 8 && Math.abs(x) > w - (y - long + 8) * (w / 9)) continue;
        const e = Math.abs(x) > w - 2 || y < 2 || (y > long - 8 && Math.abs(x) > w - 2 - (y - long + 8) * (w / 9));
        b.set(cx + x0 + x, 229 + y, e ? GOLD[x > 0 ? 5 : 3] : shade(big ? WINE : VELVET, 0.6 + Math.sin(x * 0.8 + x0) * 0.08 - y * 0.004, x, y));
      }
      GA().leaf(b, cx + x0, 229 + long * 0.7, 0, -1, big ? 20 : 15, GOLD, 0.4);
    }
    // the awning, on gold poles
    for (const x of [-88, -50, 50, 88]) for (let y = 176; y < 244; y++) for (let k = -1; k <= 1; k++) b.set(cx + x + k, y, shade(GOLD, 0.5 + k * 0.28 + (y % 12 === 0 ? 0.2 : 0), k, y));
    const stripe = (u) => (Math.floor((u + 1) * 7) % 2 ? VELVET : CREAM);
    for (let y = 152; y < 190; y++) {
      const v = (y - 152) / 26, half = 74 + 28 * Math.min(1, Math.pow(v, 0.8));
      for (let x = -Math.round(half); x <= half; x++) {
        const u = x / half, scallop = 178 + 9 * Math.abs(Math.sin((u + 1) * 7 * Math.PI)) ** 0.6;
        if (y > scallop) continue;
        const fringe = y > scallop - 2;
        b.set(cx + x, y, y === 152 || fringe ? GOLD[fringe ? 3 : 5] : shade(stripe(u), (stripe(u) === CREAM ? 0.9 : 0.72) - (y > 177 ? 0.22 : v * 0.16) + u * 0.06, cx + x, y));
      }
    }
    for (const x of [-74, 0, 74]) {
      GA().leaf(b, cx + x, 153, 0, -1, x ? 10 : 15, GOLD, 0.42);
    }
    for (const s of [-1, 1]) paste(b, NT.CastleHall.urn(1), cx + s * 82 - 20, 244 - 71 + 26, (c, x, y) => (y < 246 ? c : b.get(x, y)));
  }

  /** The great hall's roof, up behind the wall over the ring: green copper in scales, gold along the top; dormers, a lantern on it. */
  function greatRoof(b, x0, x1) {
    const R = GA().COPPER, y0 = 30, y1 = TOP - 6, cx = (x0 + x1) >> 1;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const t = (y - y0) / (y1 - y0), inset = (1 - t) * 26;
      if (x < x0 + inset || x > x1 - inset) continue;
      const row = Math.floor(y / 6), in6 = y % 6, sc = ((x + row * 4) % 8) / 8;
      let l = 0.62 - t * 0.16 + dapple(x, y) * 1.4 + (hash2(Math.floor((x + row * 4) / 8), row) - 0.5) * 0.12;
      if (in6 === 0 || (in6 === 1 && Math.abs(sc - 0.5) > 0.34)) l -= 0.2;
      else if (in6 === 5) l += 0.08;
      b.set(x, y, shade(R, l, x, y));
    }
    for (let x = x0 + 26; x <= x1 - 26; x++) for (let k = 0; k < 3; k++) b.set(x, y0 - 1 + k, GOLD[[5, 3, 1][k]]);
    for (let x = x0 + 32; x < x1 - 28; x += 12) GA().leaf(b, x, y0, 0, -1, 8, GOLD, 0.36);
    for (const dx of [-104, -52, 52, 104]) { // (the dormers)
      const x = cx + dx, y = 92;
      for (let v = -24; v < 0; v++) for (let u = -11; u <= 11; u++) {
        const roof = v < -10 && v < -24 + Math.abs(u) * 1.15;
        if (roof) continue;
        const pane = Math.abs(u) < 5 && v > -14 + pointed(u, 5, 6);
        b.set(x + u, y + v, v < -21 + Math.abs(u) * 1.15 ? R[u > 0 ? 5 : 2] : pane ? (u === 0 || v === -5 ? K().LIT[1] : K().LIT[3]) : shade(GA().STONE, 0.72 + u * 0.02, x + u, y + v));
      }
      GA().leaf(b, x, y - 23, 0, -1, 7, GOLD, 0.4);
    }
    // the lantern in the middle: eight sides, windows all round it, a cap, a gold leaf on the point
    for (let y = 2; y < 40; y++) for (let u = -13; u <= 13; u++) {
      const post = Math.abs(u) > 11 || Math.abs(Math.abs(u) - 4.5) < 1.2 || y < 6 || y > 32;
      b.set(cx + u, y, post ? shade(CREAM, 0.72 + u * 0.018 - (y > 36 ? 0.2 : 0), cx + u, y) : shade(K().LIT, 0.64 + (1 - y / 40) * 0.3, cx + u, y));
    }
    for (let x = -16; x <= 16; x++) for (const [y, c] of [[2, 5], [3, 2], [36, 5], [37, 3], [38, 1]]) b.set(cx + x, y, GOLD[c]);
  }

  /** All of it, on the sand: clear above the walls. */
  function courtArt() {
    const b = new PixelBuffer(W, H), S = GA().STONE, noise = FA().noise2, rng = new Utils.Random(6060);
    GROUNDS.lamps.length = 0;
    // (light from up on the right: a bit of shade down the left of every tower, and under everything that sticks out)
    const L = (x, y) => {
      let l = dapple(x, y);
      for (const [tx] of TOWERS) if (x < tx && x > tx - 18) l -= 0.18 * (1 - (tx - x) / 18) + 0.05;
      return l;
    };
    greatRoof(b, 512, 872);
    // --- the wing: two storeys of pale stone, battlements
    GA().masonry(b, 140, TOP, 1080, WB - TOP, (x, y) => 0.62 + L(x, y) - (y < TOP + 9 ? 0.2 : 0) - (y > EAVE + 7 && y < EAVE + 13 ? 0.14 : 0), 707, 11, WB);
    for (let m = 140; m < 1220; m += 20) for (let y = TOP - 13; y < TOP; y++) for (let x = m + 3; x < m + 15; x++) b.set(x, y, shade(S, (y === TOP - 13 ? 0.96 : y === TOP - 12 ? 0.8 : 0.64) + (x === m + 14 ? 0.12 : x === m + 3 ? -0.2 : 0) + L(x, y), x, y));
    course(b, 140, 1220, TOP, L);
    course(b, 140, 1220, EAVE, L);
    // upstairs: windows, a banner between each and the next
    for (const [x0, x1] of [[196, 478], [906, 1204]]) {
      const n = 4, wide = (x1 - x0) / n;
      for (let i = 0; i < n; i++) lancets(b, Math.round(x0 + wide * (i + 0.5)), TOP + 16, 52, (i + (x0 > 500 ? 1 : 0)) % 3 === 0);
      for (let i = 1; i < n; i++) banner(b, Math.round(x0 + wide * i), TOP + 14, 17, 58, i % 2 ? VELVET : WINE);
    }
    for (const x of [546, 836]) lancets(b, x, TOP + 16, 52, x > 600);
    for (const x of [580, 802]) banner(b, x, TOP + 14, 17, 62, WINE);
    // downstairs: the covered walk, either side of the ring
    arcade(b, 200, 474, ['shields', 'shelves', 'armour', 'spears'], L);
    arcade(b, 910, 1200, ['door', 'bench', 'spears', 'stair'], L);
    royalBox(b, BOX, L);
    // on the wall either side of the box: shields hung up in rows; who's won what, chalked on a board
    for (const [i, [x, y]] of [[534, 218], [554, 218], [544, 236], [564, 236], [534, 254], [554, 254]].entries()) for (let v = -8; v <= 8; v++) for (let u = -8; u <= 8; u++) {
      const d = Math.hypot(u, v), r = [WINE, VELVET, STEEL][i % 3];
      if (d < 8.4) b.set(x + u, y + v, d > 6.4 ? shade(GOLD, 0.56 + (u - v) * 0.05, u, v) : d < 2 ? GOLD[5] : shade(r, 0.5 + (u - v) * 0.03 + ((Math.floor((Math.atan2(v, u) / TAU) * 8 + 8) % 2) ? 0.14 : 0), u, v));
      else if (d < 9.6 && u - v < 0) b.set(x + u, y + v, mix(b.get(x + u, y + v), S[0], 0.5));
    }
    for (let y = 212; y < 254; y++) for (let x = 806; x < 854; x++) {
      const d = Math.min(x - 806, y - 212, 853 - x, 253 - y);
      b.set(x, y, d < 3 ? shade(OAK, [0.4, 0.9, 0.6][d], x, y) : shade(ramp('#141c1c', '#1e2a28', '#2a3a36'), 0.4 + noise(x * 0.1, y * 0.1, 3) * 0.6, x, y));
    }
    for (const [col, x0] of [[0, 812], [1, 833]]) for (let row = 0; row < 5; row++) {
      const n = [7, 3, 5, 9, 2, 4, 6, 8, 1, 5][row * 2 + col], y = 219 + row * 6;
      for (let i = 0; i < n; i++) if (i % 5 === 4) b.line(x0 + (i - 4) * 2 - 1, y + 3, x0 + (i - 4) * 2 + 7, y, C('#d8dcd0'));
      else for (let k = 0; k < 4; k++) b.set(x0 + i * 2, y + k, C('#e8ece0'));
    }
    // --- the keep's back, at the left: up and out of sight
    GA().masonry(b, 0, 0, 142, WB, (x, y) => 0.58 + (x / 142) * 0.1 + dapple(x, y), 73, 12, WB);
    for (let y = 0; y < WB; y++) for (let x = 142; x < 152; x++) b.set(x, y, shade(S, 0.92 - (x - 142) * 0.075 - (y % 24 === 0 ? 0.2 : 0), x, y));
    course(b, 0, 152, 40, dapple);
    course(b, 0, 152, 172, dapple);
    for (const [x, y, lit] of [[28, 60, 1], [92, 60, 0], [28, -30, 0], [92, -30, 1]]) lancets(b, x, y, 66, lit);
    banner(b, 60, 62, 25, 96);
    banner(b, 124, 62, 15, 74, WINE);
    // the door's arch, and (once it's off its hinges) what's through it: the hall, a long way in, its lamps, its carpet
    const dx = GROUNDS.door;
    for (let y = WB - 86; y < WB; y++) for (let x = dx - 32; x <= dx + 32; x++) {
      const u = x + 0.5 - dx, at = (h, d) => Math.abs(u) <= h && y >= WB - 74 - d + pointed(u, h, 26 + d * 0.6);
      if (!at(31, 9)) continue;
      if (at(22, 0)) {
        const v = y - (WB - 74), floor = v > 58, carpet = floor && Math.abs(u) < 5 + (v - 58) * 0.5;
        b.set(x, y, shade(carpet ? WINE : floor ? CREAM : INSIDE, carpet ? 0.5 : floor ? 0.34 : 0.2 + 0.6 * Math.exp(-((Math.abs(u) - 9) ** 2 + (v - 34) ** 2) / 90), x, y));
        continue;
      }
      const k = at(24, 2) ? 3 : at(26, 4) ? 2 : at(29, 7) ? 1 : 0;
      b.set(x, y, shade(k === 2 ? GOLD : S, [0.6, 0.96, 0.7, 0.3][k] + (u > 0 ? 0.06 : -0.12) + (k === 1 && (Math.floor(Math.atan2(y - WB + 48, u) * 5) % 2) ? -0.12 : 0), x, y));
    }
    GA().leaf(b, dx, WB - 78, 0, -1, 17, GOLD, 0.42);
    // --- the towers
    TOWERS.forEach(([x, w, top], i) => {
      GA().tower(b, x, w, top, WB, 81 + i * 2, [top + 58, top + 112]);
      for (let y = WB - 3; y < WB; y++) for (let q = x - 5; q < x + w + 5; q++) b.set(q, y, shade(S, 0.3 + ((q - x) / w) * 0.3, q, y));
    });
    // --- the outer wall, old and green; the piers of the gate; the forest between them
    const G0 = GROUNDS.gate - 44, G1 = GROUNDS.gate + 44, wt = 142;
    const wood = ramp('#16301e', '#234a28', '#356a34', '#548c42', '#80b254', '#b2d472', '#dcee9c');
    const glow = (x, y) => Math.exp(-((x - GROUNDS.gate - 6) ** 2 / 800 + (y - 214) ** 2 / 2600));
    for (let y = 120; y < WB + 8; y++) for (let x = 1246; x < W; x++) { // (deep in it: light, through leaves)
      if (y < 126 + noise(x * 0.06, 3, 5) * 12) continue;
      b.set(x, y, shade(wood, (noise(x * 0.07, y * 0.08, 9) * 0.6 + noise(x * 0.2, y * 0.22, 4) * 0.4) * 0.6 + glow(x, y) * 0.56 - (y > 262 ? 0.1 : 0), x, y));
    }
    for (const [x, w, k] of [[1262, 10, 0], [G0 + 6, 8, 1], [G0 + 28, 4, 3], [G0 + 41, 3, 4], [G0 + 56, 5, 3], [G0 + 72, 10, 0], [1412, 12, 1]]) for (let y = 128; y < WB; y++) for (let u = 0; u < w; u++) b.set(x + u + Math.round(Math.sin(y * 0.03 + x) * 1.5), y, wood[clamp(k + (u > w * 0.6 ? 1 : 0) - (u === 0 ? 1 : 0), 0, 6)]);
    foliage(b, 60, 13, wood.slice(0, 6), rng, () => [rng.int(1250, W), rng.int(112, 158), -0.06]);
    foliage(b, 34, 10, wood.slice(1), rng, () => [rng.int(1250, W), rng.int(104, 128), 0.08]);
    foliage(b, 22, 9, wood, rng, (i) => [i % 2 ? rng.int(G0 - 4, G0 + 22) : rng.int(G1 - 22, G1 + 4), rng.int(150, 268), -0.14]);
    foliage(b, 12, 8, wood.slice(1), rng, () => [rng.int(G0 + 14, G1 - 14), rng.int(140, 176), 0.12]);
    for (let y = 268; y < WB + 13; y++) for (let x = G0; x < G1; x++) { // (the path, off into it)
      const v = (y - 268) / 32, half = 8 + v * 26, u = x - GROUNDS.gate - (1 - v) * 9;
      b.set(x, y, Math.abs(u) < half ? shade(SAND, 0.56 + noise(x * 0.12, y * 0.3, 6) * 0.3 - (Math.abs(u) > half - 3 ? 0.2 : 0), x, y) : shade(LEAF, 0.4 + (hash2(x, y >> 1) - 0.5) * 0.5, x, y));
    }
    for (const [x0, x1] of [[1240, G0 - 20], [G1 + 20, W]]) {
      if (x1 <= x0) continue;
      GA().masonry(b, x0, wt, x1 - x0, WB + 2 - wt, (x, y) => 0.5 + dapple(x, y) - (y < wt + 7 ? 0.14 : 0), 717, 13, WB + 2);
      for (let m = x0; m < x1; m += 20) for (let y = wt - 14; y < wt; y++) for (let x = m + 2; x < Math.min(x1, m + 14); x++) b.set(x, y, shade(S, y === wt - 14 ? 0.86 : 0.56, x, y));
      for (let x = x0; x < x1; x++) for (let k = 0; k < 4; k++) b.set(x, wt + k, shade(S, [0.92, 0.7, 0.4, 0.2][k], x, wt + k));
      GA().moss(b, x0, x1, WB + 2, 13, 13);
    }
    for (const x0 of [G0 - 22, G1]) { // (the piers: square, a cap, a stone leaf on it - in gold)
      GA().masonry(b, x0, 196, 22, 105, (x) => 0.52 + ((x - x0) / 22) * 0.26, x0, 12, 301);
      for (let y = 188; y < 197; y++) for (let x = x0 - 3; x < x0 + 25; x++) b.set(x, y, shade(S, [0.98, 0.9, 0.78, 0.66, 0.56, 0.8, 0.5, 0.34, 0.2][y - 188], x, y));
      for (let y = 176; y < 188; y++) for (let x = -11 + Math.round((188 - y) * 0.8); x <= 11 - Math.round((188 - y) * 0.8); x++) b.set(x0 + 11 + x, y, shade(S, 0.62 + x * 0.03, x, y));
      GA().leaf(b, x0 + 11, 180, 0, -1, 19, GOLD, 0.36);
      for (const s of [-1, 1]) GA().leaf(b, x0 + 11, 181, s, -0.9, 9, GOLD, 0.4);
      for (let x = x0; x < x0 + 22; x++) for (let k = 0; k < 3; k++) b.set(x, 222 + k, GOLD[[5, 3, 1][k]]);
      GA().leaf(b, x0 + 11, 260, 0, -1, 22, GOLD, 0.32);
      GA().moss(b, x0, x0 + 22, 301, 7, x0);
    }
    // --- ivy, up what's oldest; grass along the foot of it all
    for (const [x, up, spread, seed, how] of [[8, 150, 16, 5, 0.9], [138, 112, 10, 7, 0.7], [197, 120, 10, 9, 0.6], [476, 130, 12, 11, 0.7], [524, 90, 12, 13, 0.5], [862, 120, 12, 15, 0.7], [908, 90, 9, 17, 0.5], [1200, 170, 12, 19, 0.8], [1262, 150, 24, 21, 1], [1290, 110, 16, 23, 0.9], [1436, 140, 18, 25, 0.9]]) GA().ivy(b, x, WB, up, spread, seed, how);
    // --- the sand: raked, trodden, dappled with light; flagstones along the foot of the wall
    for (let y = WB; y < H; y++) for (let x = 0; x < W; x++) {
      const v = (y - WB) / (H - WB);
      if (x > G0 - 1 && x < G1 && y < WB + 13) continue; // (the path out)
      if (x >= G0 - 22 && x < G1 + 22 && y < 301) continue; // (the piers)
      if (y < WB + 6) { // (the flags)
        const u = (x + (y < WB + 3 ? 0 : 9)) % 19;
        b.set(x, y, shade(S, (y === WB || y === WB + 3 ? 0.5 : 0.7) - (u === 0 ? 0.26 : 0) + dapple(x, y * 2), x, y));
        continue;
      }
      let l = 0.7 - v * 0.14 + (noise(x * 0.045, y * 0.17, 4) - 0.5) * 0.22 + dapple(x * 0.8, y * 2.4) * 1.1;
      const rake = Math.sin((y + Math.sin(x * 0.017) * 4 + noise(x * 0.01, y * 0.02, 8) * 12) * 1.7);
      if (rake > 0.86) l -= 0.09;
      else if (rake < -0.9) l += 0.05;
      const g = hash2(x, y);
      if (g > 0.988) l -= 0.24;
      else if (g > 0.976) l += 0.16;
      if (y === WB + 6) l -= 0.3;
      b.set(x, y, shade(SAND, l, x, y));
    }
    // the ring: a line of white stones round it, the leaf in the middle in coloured sand
    const cy = 325, rx = 172, ry = 25;
    for (let y = cy - ry - 2; y <= cy + ry + 2; y++) for (let x = BOX - rx - 3; x <= BOX + rx + 3; x++) {
      const d = Math.hypot((x - BOX) / rx, (y - cy) / ry), u = (x - BOX) / 58, w = (y - cy) / 10.4;
      if (d > 0.955 && d < 1.012) b.set(x, y, (Math.floor(Math.atan2((y - cy) / ry, (x - BOX) / rx) * 46) % 4) ? shade(ramp('#a49878', '#d8ceb0', '#f8f0da', '#ffffff'), 0.6 + (hash2(x >> 2, y) - 0.5) * 0.5, x, y) : SAND[1]);
      else if (d >= 1.012 && d < 1.05 && y > cy) b.set(x, y, SAND[1]);
      else if (d > 0.62 && d < 0.64) b.set(x, y, SAND[(x + y) % 3 ? 1 : 2]);
      const e = Math.hypot(u, w);
      if (e < 1 && hash2(x, y) > 0.05) {
        const leaf = Math.abs(w) < 0.62 * Math.sin(Math.PI * clamp((u + 0.78) / 1.56, 0, 1)) && Math.abs(u) < 0.78;
        b.set(x, y, e > 0.9 ? GOLD[4] : leaf ? (Math.abs(w) < 0.07 || Math.abs((Math.abs(w) * 1.1 + u * 1.2 + 4) % 0.3) < 0.05 ? GOLD[2] : GOLD[w < 0 ? 5 : 4]) : shade(LEAF, 0.36 + (hash2(y, x) - 0.5) * 0.2, x, y));
      }
    }
    // footprints, in ones and twos; scuffs; a stone here and there
    for (let i = 0; i < 26; i++) {
      let x = rng.int(20, W - 160), y = rng.int(300, 352);
      const dir = rng.range(-0.16, 0.16), n = rng.int(5, 14);
      for (let k = 0; k < n; k++) {
        const px = Math.round(x), py = Math.round(y + (k % 2 ? 2 : 0));
        for (const [ax, ay] of [[0, 0], [1, 0], [2, 0], [4, 0]]) if (b.get(px + ax, py + ay)) b.set(px + ax, py + ay, SAND[ax === 4 ? 2 : 1]);
        b.set(px + 1, py + 1, SAND[5]);
        x += 8;
        y += dir * 8;
      }
    }
    for (let i = 0; i < 46; i++) {
      const x = rng.int(0, W), y = rng.int(297, 356), w = rng.int(1, 3);
      if ((x > G0 - 24 && x < G1 + 24) || Math.abs(x - BOX) < 180) continue;
      b.ellipse(x, y, w, 1.4, S[3 + (i % 3)]);
      b.set(x + 1, y - 1, S[6]);
      for (let k = -w; k <= w; k++) b.set(x + k, y + 2, SAND[1]);
    }
    for (let x = 0; x < W; x++) { // (grass, along the wall)
      if (x > G0 - 22 && x < G1 + 22) continue;
      const n = noise(x * 0.06, 2, 12);
      if (n < 0.5 || hash2(x, 8) < 0.35) continue;
      const h = Math.round(2 + (n - 0.5) * 18 * hash2(x, 6));
      for (let k = 0; k < h; k++) b.set(x + (k > h * 0.6 ? (hash2(x, 9) > 0.5 ? 1 : -1) : 0), WB + 2 - k, LEAF[clamp(1 + Math.round((k / h) * 3 + hash2(x, 4)), 0, 5)]);
    }
    return b.toCanvas();
  }

  // --- what's on the sand ---------------------------------------------------------------------------------------------

  /** A rack of whatever they're learning (there's money here for gold on the practice swords). */
  function rackArt(kind) {
    if (kind === 'helms') return model(58, 46, (R, M) => {
      const st = M('s', STEEL, { shine: 0.5, gloss: 14 }), g = M('g', GOLD, { shine: 0.4 }), o = M('o', OAK), v = M('v', WINE), d = M('d', IRON);
      R.poly([[2, 24], [56, 24], [56, 28], [2, 28]], o, 'flat', [0.1, -0.5]);
      R.poly([[2, 41], [56, 41], [56, 44], [2, 44]], o, 'flat', [0.1, -0.5]);
      for (const x of [5, 53]) R.limb(x, 26, x, 45, 1.8, 1.8, o);
      for (const [x, k] of [[13, 0], [29, 1], [45, 2]]) {
        R.sphere(x, 14, 6.4, 7.4, st);
        R.poly([[x - 5, 17], [x + 6, 17], [x + 4, 24], [x - 4, 24]], st, 'cyl');
        for (let q = -1; q < 7; q += 0.5) for (const j of [0, 1]) R.fix(x + q, 14 + j, C('#0a0c12'));
        if (k === 0) R.poly([[x - 1, 7], [x + 1, -2], [x + 3, 7]], g, 'cyl');
        else if (k === 1) for (let q = 0; q < 6; q++) R.sphere(x - 3 - q, 5 + q * 1.6, 2.6, 2.2, v);
        else R.limb(x - 5, 9, x + 6, 9, 1.2, 1.2, g);
      }
      for (const x of [14, 24, 36, 46]) {
        R.limb(x, 40, x, 35, 2, 2.4, st);
        R.sphere(x, 33, 2.4, 2.6, d);
      }
    });
    const b = new PixelBuffer(60, 60), F = 59;
    const post = (x) => {
      for (let y = 10; y < F; y++) for (let k = 0; k < 3; k++) b.set(x + k, y, OAK[[2, 5, 3][k]]);
      for (let k = -1; k < 4; k++) for (const y of [8, 9]) b.set(x + k, y, GOLD[y === 8 ? 5 : 2]);
      for (let k = -3; k < 6; k++) b.set(x + k, F - 1, OAK[1 + (k > 1 ? 2 : 0)]);
    };
    const rail = (y) => {
      for (let x = 2; x < 58; x++) for (let k = 0; k < 3; k++) b.set(x, y + k, OAK[[5, 3, 1][k]]);
    };
    if (kind === 'swords') {
      post(3);
      post(54);
      rail(40);
      for (let i = 0; i < 7; i++) {
        if (i === 4) continue; // (somebody's got that one)
        const x = 11 + i * 6.4 | 0, tip = 44 + (i % 3) * 3;
        for (let y = 20; y < tip; y++) for (let k = -1; k <= 1; k++) if (y < tip - 2 || k === 0) b.set(x + k, y, STEEL[[3, 7, 5][k + 1]]);
        for (let k = -3; k <= 3; k++) b.set(x + k, 19, GOLD[k > 0 ? 5 : 3]);
        for (let k = -3; k <= 3; k += 6) b.set(x + k, 18, GOLD[4]);
        for (let y = 13; y < 19; y++) for (let k = 0; k < 2; k++) b.set(x + k, y, (i % 2 ? WINE : VELVET)[(y % 2) + 2 + k]);
        for (const [q, y] of [[0, 11], [1, 11], [0, 12], [1, 12]]) b.set(x + q, y, GOLD[y === 11 ? 5 : 3]);
      }
      rail(22);
    } else if (kind === 'spears') {
      post(3);
      post(54);
      for (let i = 0; i < 8; i++) {
        const x = 10 + i * 5.7 | 0, up = (i * 5) % 7;
        for (let y = 8 + up; y < F - 1; y++) for (let k = 0; k < 2; k++) b.set(x + k, y, OAK[k ? 5 : 3]);
        GA().leaf(b, x + 0.5, 11 + up, 0, -1, 11, STEEL.slice(2), 0.24);
        for (let k = -1; k < 3; k++) b.set(x + k, 12 + up, GOLD[4]);
        if (i % 3 === 1) for (let q = 0; q < 9; q++) for (let k = 0; k < 6 - q * 0.6; k++) b.set(x + 2 + q, 14 + up + k + Math.round(Math.sin(q * 0.7)), VELVET[k === 0 ? 4 : 3]);
      }
      rail(28);
      rail(46);
    } else if (kind === 'bows') {
      post(3);
      post(54);
      rail(16);
      for (let i = 0; i < 4; i++) {
        const x = 12 + i * 9;
        for (let y = 12; y < 52; y++) {
          const t = (y - 12) / 40, out = Math.sin(t * Math.PI) * 5 - Math.sin(t * Math.PI * 3) * 0.8;
          b.set(Math.round(x + out), y, OAK[5]);
          b.set(Math.round(x + out) + 1, y, OAK[i % 2 ? 6 : 3]);
          b.set(x - 1, y, C('#f0ead8'));
        }
        for (let y = 29; y < 35; y++) for (const k of [5, 6]) b.set(x + k, y, GOLD[y % 2 ? 4 : 2]);
      }
      for (let y = 26; y < 52; y++) for (let k = 0; k < 7; k++) b.set(47 + k, y, y === 27 || y === 48 ? GOLD[4] : WINE[[1, 2, 3, 4, 4, 3, 2][k]]); // (a quiver)
      for (let k = 0; k < 7; k++) for (let y = 16 + (k * 3) % 5; y < 26; y++) b.set(47 + k, y, y < 22 + (k % 2) ? C(['#ffffff', '#e8584a', '#5ab86a', '#ffd84a'][k % 4]) : OAK[5]);
    }
    b.outline(rim);
    return b;
  }

  /** An arrow stuck in something: its shaft going off up and out (dx, dy) from where it went in. */
  function shaftIn(b, x, y, dx, dy, k) {
    const f = [['#ffffff', '#c8d0dc'], ['#ee6a56', '#b03a30'], ['#6cc47a', '#3a8a4a']][k % 3].map(C);
    for (let t = 0; t < 10; t += 0.5) b.set(Math.round(x + dx * t), Math.round(y + dy * t), t < 6.5 ? OAK[4 + (t % 2 < 1 ? 1 : 0)] : f[0]);
    for (let t = 6.5; t < 10; t += 0.5) {
      b.set(Math.round(x + dx * t), Math.round(y + dy * t) - 1, f[0]);
      b.set(Math.round(x + dx * t), Math.round(y + dy * t) + 1, f[1]);
    }
  }

  /** Someone to hit: straw on a post. 0 a helmet and a shield; 1 a sack for a head, a ring on its front, arrows in it;
   *  2 a breastplate, a sword left in it; 3 a turnip for a head, cross. */
  function dummyArt(k) {
    const b = new PixelBuffer(46, 66), F = 65, cx = 22, rng = new Utils.Random(k + 41);
    const straw = (x0, y0, x1, y1, r0, r1) => {
      const n = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / n, uy = (y1 - y0) / n;
      for (let t = 0; t <= n; t += 0.5) for (let s = -1; s <= 1; s += 0.08) {
        const r = r0 + (r1 - r0) * (t / n), x = Math.round(x0 + ux * t - uy * s * r), y = Math.round(y0 + uy * t + ux * s * r);
        b.set(x, y, shade(STRAW, 0.5 + (x - cx) * 0.012 + (uy ? s * -0.3 : -s * 0.34) + (hash2(uy ? x : x >> 2, uy ? y >> 2 : y) - 0.5) * 0.34, x, y));
      }
    };
    const tie = (x0, y0, x1) => { for (let x = x0; x <= x1; x++) for (const q of [0, 1]) if (b.get(x, y0 + q)) b.set(x, y0 + q, SACK[q ? 1 : 3]); };
    for (let y = 40; y < F; y++) for (let q = -2; q <= 1; q++) b.set(cx + q, y, OAK[[2, 4, 5, 3][q + 2]]);
    for (const s of [-1, 1]) b.limb(cx, F - 8, cx + s * 10, F - 1, 2.4, [OAK[2], OAK[3], OAK[4]]);
    b.limb(3, 26, 41, 26, 3, [OAK[2], OAK[4], OAK[5]]);
    straw(6, 26, 38, 26, 3.4, 3.4);
    straw(cx, 21, cx, 47, 8.6, 6.6);
    for (let i = 0; i < 16; i++) { // (bits of it sticking out)
      const s = i % 2 ? 1 : -1, y = i < 8 ? 26 + rng.int(-3, 3) : 47 + rng.int(-1, 2), x = i < 8 ? cx + s * rng.int(15, 17) : cx + rng.int(-6, 6);
      b.line(x, y, x + (i < 8 ? s * 3 : rng.int(-1, 1)), y + (i < 8 ? rng.int(-1, 2) : 4), STRAW[rng.int(2, 5)]);
    }
    tie(cx - 9, 33, cx + 9);
    tie(cx - 9, 43, cx + 9);
    for (const x of [9, 34]) for (let y = 22; y < 31; y++) if (b.get(x, y)) b.set(x, y, SACK[2]);
    const head = (r, flat = 1) => {
      for (let y = -8; y <= 8; y++) for (let x = -7; x <= 7; x++) if (Math.hypot(x / 7, y / (8 * flat)) <= 1) b.set(cx + x, 11 + y, shade(r, 0.54 + x * 0.04 - y * 0.03 + (hash2(x, y >> 1) - 0.5) * 0.12, x, y));
    };
    if (k === 0) {
      head(STRAW);
      for (let y = 1; y < 13; y++) for (let x = -8; x <= 8; x++) if (Math.hypot(x / 8, (y - 12) / 11) <= 1) b.set(cx + x, y, shade(STEEL, 0.44 + x * 0.05 - (y - 6) * 0.02, x, y));
      for (let x = -9; x <= 9; x++) for (const q of [0, 1]) b.set(cx + x, 13 + q, GOLD[q ? 2 : x > 2 ? 5 : 4]);
      for (let y = 2; y < 13; y++) b.set(cx + 1, y, STEEL[6]);
      for (let v = -9; v <= 9; v++) for (let u = -9; u <= 9; u++) { // (its shield)
        const d = Math.hypot(u, v);
        if (d < 9.4) b.set(8 + u, 31 + v, d > 7.4 ? IRON[u > v ? 4 : 2] : d < 2.4 ? GOLD[4] : (Math.floor((Math.atan2(v, u) / TAU) * 4 + 4) % 2) ? shade(WINE, 0.56 + (u - v) * 0.02, u, v) : shade(PAPER, 0.7 + (u - v) * 0.02, u, v));
      }
      b.limb(38, 27, 43, 9, 2.6, [OAK[3], OAK[5], OAK[6]]);
      b.line(35, 23, 43, 25, OAK[2]);
    } else if (k === 1) {
      head(SACK);
      for (const s of [-1, 1]) for (const q of [-1, 0, 1]) { // (crosses for eyes)
        b.set(cx + s * 3 + q, 10 + q, C('#2a1c14'));
        b.set(cx + s * 3 - q, 10 + q, C('#2a1c14'));
      }
      for (let x = -3; x <= 3; x++) b.set(cx + x, 15 + (x % 2 ? 1 : 0), C('#2a1c14'));
      for (let x = -4; x <= 4; x++) b.set(cx + x, 19, SACK[1]);
      for (let v = -7; v <= 7; v++) for (let u = -7; u <= 7; u++) {
        const d = Math.hypot(u, v);
        if (d < 7.4) b.set(cx + u, 32 + v, d < 2 ? C('#f2c84a') : d < 4.6 ? C('#d8483a') : C('#f4ecd8'));
      }
      shaftIn(b, cx + 1, 31, 0.9, -0.5, 1);
      shaftIn(b, cx - 3, 35, 0.95, -0.24, 0);
      shaftIn(b, cx + 3, 9, 0.9, -0.42, 2);
      shaftIn(b, 33, 27, 0.8, -0.6, 0);
    } else if (k === 2) {
      head(STRAW);
      for (let y = -2; y <= 3; y++) for (let x = -7; x <= 7; x++) if (Math.abs(x) < 7.4 - Math.abs(y - 1) * 0.4) b.set(cx + x, 9 + y, WINE[y < 0 ? 4 : 3]); // (a band round its head)
      b.limb(cx - 7, 12, cx - 13, 17, 2, [WINE[2], WINE[3], WINE[4]]);
      for (let y = 21; y < 42; y++) for (let x = -9; x <= 9; x++) {
        const half = y < 25 ? 9 : 9 - (y - 25) * 0.16;
        if (Math.abs(x) > half || (y < 24 && Math.abs(x) < 4)) continue;
        b.set(cx + x, y, y === 41 || Math.abs(x) > half - 1 ? GOLD[x > 0 ? 4 : 2] : shade(STEEL, 0.44 + Math.sin((x + 3) * 0.3) * 0.24 - (x === 0 ? 0.2 : 0) + (x === 1 ? 0.16 : 0), x, y));
      }
      for (let t = 0; t < 21; t++) for (const q of [0, 1]) b.set(cx + 4 + Math.round(t * 0.86), 34 - Math.round(t * 0.5) + q, t > 14 ? (q ? WINE[2] : WINE[4]) : STEEL[q ? 4 : 7]); // (a sword, left in it)
      for (const [x, y] of [[15, 20], [16, 22], [17, 24], [18, 26], [16, 21], [17, 23], [17, 28], [18, 28]]) b.set(cx + x, y + 2, GOLD[4]);
    } else {
      head(ramp('#6a4a6a', '#a07a98', '#d8bcc4', '#f4e8da', '#fffaf0'), 0.92);
      for (let i = -3; i <= 3; i++) GA().leaf(b, cx + i, 5, i * 0.34, -1, 8 - Math.abs(i), LEAF, 0.26);
      for (const s of [-1, 1]) {
        b.line(cx + s * 5, 7, cx + s * 2, 9, C('#3a2430'));
        b.rect(cx + s * 3 - (s < 0 ? 1 : 0), 10, 2, 2, C('#3a2430'));
      }
      for (let x = -3; x <= 3; x++) b.set(cx + x, 16 - (Math.abs(x) < 2 ? 1 : 0), C('#3a2430'));
      for (let y = 24; y < 40; y++) for (let x = -5; x <= 5; x++) if (Math.abs(x) + Math.abs(y - 32) * 0.5 < 6) b.set(cx + x, y, (x + y) % 4 ? VELVET[3] : VELVET[4]); // (an old waistcoat)
      b.limb(37, 27, 42, 44, 2.4, [OAK[3], OAK[5], OAK[6]]);
    }
    b.outline(rim);
    return b;
  }

  /** A target: a boss of straw as thick as your arm, a face on it, on three legs (k: how many arrows, where). */
  function targetArt(k) {
    const b = new PixelBuffer(54, 66), F = 65, cx = 25, cy = 24;
    for (const [x0, x1] of [[cx - 4, cx - 17], [cx + 4, cx + 17], [cx + 1, cx + 5]]) b.limb(x0, 10, x1, F - 1, 3, [OAK[2], OAK[4], OAK[5]]);
    for (let y = -21; y <= 21; y++) for (let x = -25; x <= 21; x++) {
      const face = Math.hypot(x, y), side = Math.hypot(x + 4, y);
      if (face <= 20.4) {
        const ring = Math.floor(face / 3.5), c = [C('#ffdc58'), C('#e8c03a'), C('#d8463a'), C('#3f74c4'), C('#2c2f3c'), C('#f2ead6')][Math.min(5, ring)];
        b.set(cx + x, cy + y, mix(c, C('#2a1c10'), clamp(0.12 - (x - y) * 0.006 + ((x * 3 + y * 5) % 7 === 0 ? 0.08 : 0) + (face % 3.5 < 0.7 ? 0.16 : 0), 0, 0.4)));
      } else if (side <= 20.8) b.set(cx + x, cy + y, shade(STRAW, 0.4 + ((x + y + 60) % 4 === 0 ? -0.2 : 0) - y * 0.008, x, y));
    }
    for (const [x, y, dx, dy, c] of [[[3, -2, 0.95, -0.3, 1], [-5, 6, 0.92, -0.36, 0]], [[-1, 1, 0.94, -0.32, 2], [2, -3, 0.9, -0.44, 2], [9, 8, 0.96, -0.2, 1]], [[-8, -9, 0.94, -0.34, 0], [6, -6, 0.9, -0.4, 1], [1, 2, 0.95, -0.26, 0], [12, 10, 0.9, -0.4, 2]]][k % 3]) shaftIn(b, cx + x, cy + y, dx, dy, c);
    b.outline(rim);
    return b;
  }

  /** A stag, of straw, for shooting at. */
  function stagArt() {
    const b = new PixelBuffer(72, 72), F = 71;
    const st = (x0, y0, x1, y1, w0, w1) => {
      const n = Math.max(1, Math.hypot(x1 - x0, y1 - y0));
      for (let t = 0; t <= n; t += 0.5) for (let s = -1; s <= 1; s += 0.1) {
        const w = w0 + (w1 - w0) * (t / n), x = Math.round(x0 + ((x1 - x0) * t) / n - ((y1 - y0) / n) * s * w), y = Math.round(y0 + ((y1 - y0) * t) / n + ((x1 - x0) / n) * s * w);
        b.set(x, y, shade(STRAW, 0.5 - (y - (y0 + y1) / 2) * 0.03 + (hash2(x >> 1, y) - 0.5) * 0.36, x, y));
      }
    };
    for (const x of [16, 48]) {
      for (let y = 46; y < F; y++) for (let q = 0; q < 3; q++) b.set(x + q, y, OAK[[2, 5, 3][q]]);
      for (let q = -5; q < 8; q++) b.set(x + q, F - 1, OAK[3]);
    }
    for (const x of [14, 22, 43, 51]) st(x, 44, x + (x < 30 ? -2 : 2), 62, 2.6, 1.8);
    st(13, 38, 52, 37, 9, 9.4);
    st(50, 34, 58, 18, 6.4, 4.4);
    st(56, 16, 68, 20, 4.4, 2.4);
    st(10, 34, 7, 29, 2.4, 1.4);
    for (const s of [0, 5]) { // (branches, for horns)
      ribbon(b, [[56 + s, 13], [52 + s * 1.8, 6], [54 + s * 2.4, 0]], 0.8, () => OAK[s ? 5 : 4]);
      ribbon(b, [[54 + s * 1.4, 9], [48 + s * 3.4, 4]], 0.5, () => OAK[s ? 5 : 4]);
    }
    b.rect(60, 15, 2, 2, C('#1c140c'));
    for (const x of [20, 32, 44]) for (let y = 26; y < 50; y++) if (b.get(x, y)) b.set(x, y, SACK[1 + (y % 2)]);
    for (let v = -6; v <= 6; v++) for (let u = -6; u <= 6; u++) { // (where you want to hit it)
      const d = Math.hypot(u, v);
      if (d < 6.4) b.set(46 + u, 36 + v, d < 1.8 ? C('#ffd84a') : d < 4 ? C('#d8463a') : C('#f4ecd8'));
    }
    shaftIn(b, 45, 37, 0.8, -0.6, 0);
    shaftIn(b, 27, 34, 0.86, -0.5, 1);
    shaftIn(b, 11, 36, 0.7, -0.7, 2);
    b.outline(rim);
    return b;
  }

  /** Bales of straw, stacked (k: how). */
  function balesArt(k) {
    const w = k ? 104 : 64, b = new PixelBuffer(w, 58), F = 57;
    const bale = (x0, y0) => {
      for (let y = 0; y < 18; y++) for (let x = 0; x < 32; x++) {
        const edge = x > 27, n = hash2((x + x0) >> 1, y + y0);
        b.set(x0 + x, y0 + y, shade(STRAW, 0.56 + (n - 0.5) * 0.36 - y * 0.012 + (y < 2 ? 0.24 : 0) + (edge ? 0.14 : 0), x, y));
      }
      for (const x of [8, 21]) for (let y = 0; y < 18; y++) b.set(x0 + x, y0 + y, SACK[y < 2 ? 3 : 1]);
    };
    const rows = k ? [[2, 35, 68], [18, 52], [34]] : [[0, 32], [15]];
    rows.forEach((r, i) => r.forEach((x) => bale(x, F - 18 * (i + 1))));
    for (let i = 0; i < 20; i++) b.line((i * 37) % w, F, ((i * 37) % w) + (i % 3) - 1, F - 4 - (i % 3), STRAW[2 + (i % 4)]);
    b.outline(rim);
    return b;
  }

  /** A barrel of something: 0 wooden swords, 1 staves, 2 arrows by the hundred. */
  function barrelArt(k) {
    const b = new PixelBuffer(34, 62), F = 61, cx = 17;
    for (let i = 0; i < (k === 2 ? 22 : 7); i++) {
      const x = cx - 8 + (k === 2 ? (i * 7) % 17 : i * 2.7), lean = (x - cx) * 0.24, top = k === 2 ? 22 + (i * 5) % 7 : 4 + ((i * 11) % 12);
      if (k === 2) {
        const f = C(['#ffffff', '#ee6a56', '#6cc47a', '#ffd84a'][i % 4]);
        b.line(x, 36, x + lean, top, OAK[5]);
        for (let q = 0; q < 6; q++) for (const u of [-1, 0, 1]) if (u || q % 2) b.set(Math.round(x + lean + u), top + q, u < 0 ? mix(f, C('#30343c'), 0.3) : f);
      } else {
        b.limb(x, 36, x + lean, top, k ? 2.2 : 3, [OAK[2], OAK[4], OAK[6]]);
        if (!k) for (let u = -3; u <= 3; u++) b.set(Math.round(x + lean * 0.7 + u), top + 9, OAK[u > 0 ? 6 : 3]);
        else for (const q of [0, 1, 2]) b.set(Math.round(x + lean), top + q, GOLD[4]);
      }
    }
    for (let y = 33; y < F; y++) {
      const half = 10 + 3 * Math.sin(((y - 33) / 28) * Math.PI), hoop = [36, 44, 53, 59].some((h) => y === h || y === h + 1);
      for (let x = -Math.round(half); x <= half; x++) {
        const u = x / half, l = 0.34 + 0.4 * Math.sqrt(1 - u * u * 0.95) + u * 0.18;
        b.set(cx + x, y, hoop ? shade(IRON, l + 0.2, x, y) : shade(OAK, l + 0.1 - (Math.floor((Math.asin(clamp(u, -1, 1)) + 1.6) * 5.4) % 2 ? 0.1 : 0), x, y));
      }
    }
    b.outline(rim);
    return b;
  }

  /** A grindstone on its frame, a crank, a pail hung over it. */
  const grindArt = () => model(50, 48, (R, M) => {
    const s = M('s', ramp('#2c3034', '#50565a', '#7c8280', '#aaaea4', '#d6d6c8')), o = M('o', OAK), i = M('i', IRON, { shine: 0.4 }), e = M('e', STEEL, { shine: 0.5 });
    for (const [x0, x1] of [[13, 6], [35, 42]]) R.limb(x0, 20, x1, 47, 2.2, 2.4, o);
    R.sphere(24, 24, 15, 15, s, 0.85);
    for (let a = 0; a < TAU; a += 0.04) R.shade(24 + Math.cos(a) * 12, 24 + Math.sin(a) * 12, 0.72);
    R.sphere(24, 24, 3, 3, i);
    R.limb(8, 22, 40, 22, 1.8, 1.8, o);
    R.limb(24, 24, 40, 24, 1.1, 1.1, i);
    R.limb(40, 24, 43, 34, 1.2, 1.2, i);
    R.limb(43, 34, 48, 34, 1.6, 1.6, o);
    R.poly([[9, 5], [14, 4], [22, 11], [19, 13]], e, 'flat', [0.2, -0.4]); // (what's being sharpened)
    R.limb(9, 5, 3, 0, 1.4, 1.4, o);
    R.poly([[38, 40], [48, 40], [47, 47], [39, 47]], o, 'cyl');
    R.limb(38, 41, 48, 41, 0.8, 0.8, i);
  });

  /** An iron basket of coals on three legs (its fire: coals(f)). */
  const brazierArt = () => model(30, 44, (R, M) => {
    const i = M('i', IRON.concat([C('#aab4c0')]), { shine: 0.3 }), g = M('g', GOLD, { shine: 0.4 });
    for (const [x0, x1] of [[8, 4], [15, 15], [22, 26]]) R.limb(x0, 16, x1, 43, 1.6, 1.4, i);
    R.limb(7, 30, 23, 30, 1, 1, i);
    R.sphere(15, 11, 13, 8, i, 0.2);
    R.limb(2, 6, 28, 6, 1.6, 1.6, g);
    for (let x = 4; x < 27; x += 4) for (let y = 8; y < 16; y++) R.shade(x, y, 0.5);
  });

  /** The brazier's fire (f: 0-7), its foot at the bottom, in the middle. */
  function coalsArt(f) {
    const w = 26, h = 24, b = new PixelBuffer(w, h), t = (f / 8) * TAU, R = ramp('#a8320e', '#e0701e', '#ffb43c', '#ffe27a', '#fffbe0'), noise = FA().noise2;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = (x + 0.5 - w / 2) / (w / 2), v = 1 - y / h, heat = (0.6 + 0.24 * Math.sin(u * 6 + Math.sin(t) * 1.4) + (noise(x * 0.3, y * 0.2 + f * 4, 9) - 0.5) * 0.4) * (1 - u * u) * 1.1 - v;
      if (heat > 0) b.set(x, y, shade(R, 0.08 + heat * 2 - v * 0.24, x, y));
    }
    return b;
  }

  /** A gong in a red frame, the leaf beaten into it, its hammer hung by it. */
  const gongArt = () => model(56, 64, (R, M) => {
    const r = M('r', LACQUER, { shine: 0.3 }), g = M('g', GOLD, { shine: 0.5, gloss: 10 }), o = M('o', OAK);
    for (const x of [6, 48]) {
      R.limb(x, 8, x, 60, 2.6, 2.6, r);
      R.limb(x - 6, 61, x + 6, 61, 2, 2, r);
      R.sphere(x, 5, 3, 2.6, g);
    }
    R.limb(2, 10, 52, 10, 2.6, 2.6, r);
    for (const x of [16, 38]) R.limb(x, 12, x + (x < 27 ? 1 : -1), 20, 0.8, 0.8, o);
    R.sphere(27, 34, 17, 17, g, 0.86);
    for (let a = 0; a < TAU; a += 0.04) for (const q of [14, 9]) R.shade(27 + Math.cos(a) * q, 34 + Math.sin(a) * q, 0.62);
    R.sphere(27, 34, 5.4, 5.4, g);
    R.limb(52, 24, 52, 42, 1, 1, o);
    R.sphere(52, 45, 3, 3.6, M('w', WINE));
  });

  /** A big drum on a stand, two sticks across it. */
  const drumArt = () => model(46, 48, (R, M) => {
    const r = M('r', LACQUER, { shine: 0.2 }), s = M('s', PAPER.concat([C('#fffaf0')])), g = M('g', GOLD, { shine: 0.5 }), o = M('o', OAK);
    for (const [a, z] of [[8, 38], [38, 8]]) R.limb(a, 30, z, 47, 2, 2, o);
    R.poly([[6, 8], [40, 8], [42, 20], [40, 34], [6, 34], [4, 20]], r, 'cyl');
    for (const y of [9, 33]) R.limb(6, y, 40, y, 1.6, 1.6, g);
    for (let x = 8; x < 40; x += 5) R.sphere(x, 13, 1.2, 1.2, g);
    for (let x = 8; x < 40; x += 5) R.sphere(x, 29, 1.2, 1.2, g);
    R.sphere(23, 8, 17, 4.6, s, 0.8);
    for (const [a, z] of [[10, 30], [34, 14]]) R.limb(a, 3, z, 9, 1, 1.4, o);
  });

  /** The climbing wall: planks, pegs in all colours, a knotted rope, a flag at the top to prove you were there. */
  function climbArt() {
    const w = 92, h = 132, b = new PixelBuffer(w, h), F = h - 1;
    for (const x of [6, 80]) b.limb(x, 30, x + (x < 40 ? -5 : 6), F - 1, 3.4, [OAK[1], OAK[3], OAK[4]]);
    for (let y = 24; y < F; y++) for (let x = 10; x < 80; x++) {
      const row = Math.floor((y - 24) / 9), inR = (y - 24) % 9, l = 0.56 + (hash2(row, x < 30 + (row * 23) % 34 ? 1 : 2) - 0.5) * 0.2 + (FA().noise2(x * 0.06, y * 0.6, 3) - 0.5) * 0.24;
      b.set(x, y, shade(OAK, inR === 0 ? 0.08 : inR === 8 ? l + 0.12 : x === 30 + (row * 23) % 34 ? 0.12 : l, x, y));
    }
    for (const x of [10, 77]) for (let y = 18; y < F; y++) for (let k = 0; k < 3; k++) b.set(x + k, y, OAK[[2, 5, 3][k]]);
    for (let x = 7; x < 83; x++) for (let k = 0; k < 4; k++) b.set(x, 20 + k, OAK[[6, 5, 3, 1][k]]);
    for (let i = 0; i < 24; i++) {
      const x = 17 + (i * 29) % 56, y = 32 + Math.floor(i * 4.1), r = ramp('#e85a4a', '#5a8ae0', '#f2c84a', '#6cc46a', '#b87ad8')[i % 5];
      b.ellipse(x + 0.5, y + 1.5, 2.6, 2, IRON[0]);
      b.ellipse(x, y, 2.6, 2, r);
      b.set(x + 1, y - 1, mix(r, C('#ffffff'), 0.6));
    }
    for (const [x, len] of [[36, 92], [63, 74]]) for (let y = 22; y < 22 + len; y++) {
      const kn = (y - 22) % 14 > 10, q = Math.round(Math.sin(y * 0.05 + x) * 1.4);
      for (let k = kn ? -2 : -1; k <= (kn ? 2 : 1); k++) b.set(x + q + k, y, shade(SACK, 0.6 + k * 0.16 - ((y + k) % 3 === 0 ? 0.24 : 0), x, y));
    }
    for (let y = 0; y < 21; y++) b.set(74, y, OAK[5]);
    for (let u = 0; u < 13; u++) for (let v = 0; v < 8 - u * 0.4; v++) b.set(75 + u, 1 + v + Math.round(Math.sin(u * 0.5)), v < 1 ? WINE[5] : WINE[4]);
    b.outline(rim);
    return b;
  }

  /** The quintain: a shield one end of an arm, a sack of sand the other, turning on a post (f: 0-7, how far round). */
  function quintainArt(f) {
    const b = new PixelBuffer(84, 78), F = 77, cx = 42, a = (f / 8) * TAU, c = Math.cos(a), near = Math.sin(a);
    for (let y = 16; y < F; y++) for (let k = -2; k <= 1; k++) b.set(cx + k, y, OAK[[2, 5, 4, 3][k + 2]]);
    for (const s of [-1, 1]) b.limb(cx, F - 12, cx + s * 13, F - 1, 3, [OAK[2], OAK[3], OAK[4]]);
    const y0 = 17, arm = (s) => [cx + c * s * 33, y0 + near * s * 3.4];
    const bag = () => {
      const [x, y] = arm(-1);
      b.line(x, y, x, y + 10, SACK[1]);
      for (let v = 0; v < 17; v++) for (let u = -6; u <= 6; u++) {
        const half = 6 * Math.sqrt(Math.max(0, 1 - ((v - 10) / 9.4) ** 2)) + (v < 2 ? 1.4 : 0);
        if (Math.abs(u) <= half) b.set(Math.round(x + u), Math.round(y + 10 + v), v === 2 ? OAK[2] : shade(SACK, 0.5 + u * 0.06 - (v - 8) * 0.016, u, v));
      }
    };
    const shield = () => {
      const [x, y] = arm(1), sq = 0.3 + 0.7 * Math.abs(near);
      for (let v = -11; v <= 13; v++) for (let u = -10; u <= 10; u++) {
        const d = v < 0 ? Math.max(Math.abs(u) / 9, -v / 11) : Math.hypot(u / 9, v / 13);
        if (d <= 1) b.set(Math.round(x + u * sq), Math.round(y + 6 + v), d > 0.8 ? GOLD[u > 0 ? 5 : 3] : shade((u > 0) !== (v > 0) ? WINE : PAPER, 0.62 + u * 0.02 - v * 0.01, u, v));
      }
    };
    const [ax, ay] = arm(-1), [zx, zy] = arm(1);
    if (near > 0) bag();
    else shield();
    b.limb(ax, ay, zx, zy, 3.4, [OAK[2], OAK[4], OAK[6]]);
    for (let k = -3; k <= 3; k++) for (let y = 12; y < 22; y++) if (Math.abs(k) < 3 || (y > 13 && y < 20)) b.set(cx + k, y, IRON[k > 1 ? 4 : k < -1 ? 1 : 3]);
    b.ellipse(cx, 10.5, 3, 2.6, GOLD[4]);
    if (near > 0) shield();
    else bag();
    b.outline(rim);
    return b;
  }

  /** Two sacks of sand hung off a beam, for hitting (f -2 to 2: how they're swinging). */
  function bagsArt(f) {
    const b = new PixelBuffer(74, 78), F = 77;
    for (const x of [6, 66]) {
      b.limb(x, 8, x, F - 1, 4, [OAK[2], OAK[4], OAK[5]]);
      b.limb(x - 5, F - 1, x + 5, F - 1, 3, [OAK[1], OAK[3], OAK[4]]);
    }
    b.limb(2, 9, 71, 9, 4.6, [OAK[2], OAK[4], OAK[6]]);
    for (const [x0, s, r] of [[24, 1, SACK], [48, -1, WINE]]) for (let y = 11; y < 62; y++) {
      const q = x0 + Math.round((f * s * (y - 11)) / 26);
      if (y < 24) {
        b.set(q, y, IRON[y % 2 ? 3 : 4]);
        continue;
      }
      const v = (y - 24) / 38, half = 7.4 * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(v * 2 - 1), 5)));
      for (let u = -Math.round(half); u <= half; u++) b.set(q + u, y, y === 28 || y === 57 ? OAK[2] : shade(r, 0.52 + u * 0.05 - (Math.abs(v - 0.5) < 0.12 && Math.abs(u) < 5 ? 0.12 : 0), u, y));
    }
    b.outline(rim);
    return b;
  }

  /** Benches in steps, under a striped awning: somewhere to sit and shout advice from. */
  function standArt() {
    const w = 124, h = 96, b = new PixelBuffer(w, h), F = h - 1;
    for (const x of [8, 60, 113]) for (let y = 14; y < F; y++) for (let k = 0; k < 3; k++) b.set(x + k, y, OAK[[2, 5, 3][k]]);
    for (let s = 2; s >= 0; s--) {
      const y0 = F - 13 - s * 13;
      for (let y = y0; y < F; y++) for (let x = 6; x < w - 6; x++) b.set(x, y, y < y0 + 3 ? shade(OAK, [0.95, 0.8, 0.6][y - y0], x, y) : shade(OAK, (x % 22 < 2 ? 0.3 : 0.42) - (y === y0 + 3 ? 0.3 : 0), x, y));
      for (let i = 0; i < 6; i++) {
        if ((i + s) % 4 === 2) continue;
        const r = [WINE, VELVET, GOLD][(i + s) % 3];
        for (let y = 0; y < 4; y++) for (let x = 0; x < 13; x++) if (!((y === 0 || y === 3) && (x === 0 || x === 12))) b.set(11 + i * 18 + x, y0 - 3 + y, shade(r, 0.74 - y * 0.13, x, y));
      }
    }
    for (let y = 0; y < 26; y++) {
      const v = y / 20, half = 52 + 9 * Math.min(1, v);
      for (let x = -Math.round(half); x <= half; x++) {
        const u = x / half, n = 13, low = 19 + 6 * Math.abs(Math.sin(((u + 1) / 2) * n * Math.PI)) ** 0.6, cloth = Math.floor(((u + 1) / 2) * n) % 2 ? CREAM : WINE;
        if (y > low) continue;
        b.set(62 + x, y, y > low - 2 || y === 0 ? GOLD[y ? 3 : 5] : shade(cloth, (cloth === CREAM ? 0.9 : 0.64) - (y > 18 ? 0.2 : v * 0.14), x, y));
      }
    }
    b.outline(rim);
    return b;
  }

  /** Water: out of a gold lion's mouth in the wall, into a stone basin (f: 0-2, how it's running). */
  function spoutArt(f) {
    const b = new PixelBuffer(46, 62), F = 61, S = GA().STONE, wet = ramp('#3a6a78', '#5e9aa4', '#92c8cc', '#d2f0ea', '#ffffff');
    for (let y = 0; y < 48; y++) for (let x = -14; x <= 14; x++) if (y >= pointed(x, 14, 14)) b.set(23 + x, y, Math.abs(x) > 11 || y < 3 + pointed(x, 11, 12) ? shade(S, 0.84 + (x > 0 ? 0.08 : -0.1), x, y) : shade(VERD, 0.4 + ((x + y) % 9 === 0 ? 0.14 : 0), x, y));
    for (let a = 0; a < TAU; a += 0.5) GA().leaf(b, 23, 20, Math.cos(a), Math.sin(a), 9, GOLD, 0.3); // (its mane)
    b.ellipse(23, 20, 5, 5.4, GOLD[3]);
    b.ellipse(23, 22.5, 3.4, 2.6, GOLD[4]);
    for (const s of [-1, 1]) b.rect(23 + s * 3 - (s < 0 ? 1 : 0), 18, 2, 1, GOLD[0]);
    b.rect(22, 21, 3, 1, GOLD[1]);
    b.rect(21, 24, 4, 2, GOLD[0]);
    for (let y = 26; y < 48; y++) for (let k = -1; k <= 1; k++) b.set(23 + k, y, wet[clamp(2 + k + ((y + f * 2) % 6 < 2 ? 1 : 0), 0, 4)]);
    for (let y = 44; y < F; y++) for (let x = -20; x <= 20; x++) {
      const half = y < 49 ? 20 : y < 56 ? 19 - (y - 49) * 1.2 : 13;
      if (Math.abs(x) > half) continue;
      b.set(23 + x, y, y < 46 && Math.abs(x) < 17 ? wet[(x + f * 3 + y * 2 + 60) % 7 < 2 ? 4 : 2] : shade(S, 0.5 + (x / half) * 0.26 + (y < 46 ? 0.3 : y === 49 ? -0.2 : 0), x, y));
    }
    for (const [x, y] of [[[-4, 43], [5, 42]], [[-3, 41], [6, 43]], [[-6, 43], [3, 41]]][f % 3]) b.set(23 + x, y, wet[4]);
    b.outline(rim);
    return b;
  }

  /** A barrow of straw, a fork in it. */
  function barrowArt() {
    const b = new PixelBuffer(66, 44), F = 43, rng = new Utils.Random(4);
    for (let i = 0; i < 150; i++) {
      const x = rng.range(10, 46), top = 18 - Math.sin(((x - 10) / 36) * Math.PI) * 11, y = rng.range(top, 24);
      b.line(x, y, x + rng.range(-4, 4), y + rng.range(-3, 2), STRAW[rng.int(1, 5)]);
    }
    b.limb(30, 16, 44, 1, 1.8, [OAK[3], OAK[5], OAK[6]]);
    b.limb(18, 30, 64, 24, 3, [OAK[2], OAK[4], OAK[5]]);
    b.limb(48, 29, 50, F, 2.4, [OAK[2], OAK[3], OAK[4]]);
    b.poly([[6, 20], [50, 20], [44, 34], [14, 34]], OAK[3]);
    for (let y = 21; y < 34; y++) for (let x = 6; x < 50; x++) if (b.get(x, y) === OAK[3]) b.set(x, y, shade(OAK, (y - 20) % 5 === 0 ? 0.24 : 0.6 + (x - 28) * 0.004, x, y));
    for (let a = 0; a < TAU; a += 0.06) for (const r of [8, 7]) b.set(Math.round(11 + Math.cos(a) * r), Math.round(35 + Math.sin(a) * r), r === 8 ? IRON[3] : OAK[4]);
    for (let a = 0; a < TAU; a += TAU / 6) b.line(11, 35, 11 + Math.cos(a) * 6, 35 + Math.sin(a) * 6, OAK[5]);
    b.rect(10, 34, 3, 3, GOLD[3]);
    b.outline(rim);
    return b;
  }

  /** A tall pole, a long flag off it (f 0-3: how it's blowing). */
  function poleArt(f, r = VELVET) {
    const b = new PixelBuffer(46, 146), F = 145;
    for (let y = 8; y < F; y++) for (let k = 0; k < 3; k++) b.set(6 + k, y, y % 26 < 2 ? GOLD[4] : OAK[[2, 6, 4][k]]);
    for (let k = -4; k < 7; k++) b.set(6 + k, F - 1, OAK[2]);
    GA().leaf(b, 7, 10, 0, -1, 11, GOLD, 0.4);
    for (let x = 9; x < 38; x++) for (let k = 0; k < 2; k++) b.set(x, 13 + k, OAK[k ? 3 : 6]);
    for (let y = 0; y < 72; y++) {
      const sway = Math.sin(y * 0.07 - (f * TAU) / 4) * (y / 72) * 3.4, w = y > 60 ? 13 - (y - 60) * 0.9 : 13;
      for (let x = -13; x <= 13; x++) {
        if (y > 60 && Math.abs(x) < 13 - w) continue; // (a swallow's tail)
        const px = Math.round(23 + x + sway), fold = Math.sin(x * 0.36 + y * 0.05 - (f * TAU) / 4) * 0.16;
        b.set(px, 15 + y, Math.abs(x) > 11 || y < 2 ? GOLD[x > 0 ? 4 : 3] : shade(r, 0.54 + fold, px, y));
      }
      if (y === 44) GA().leaf(b, 23 + sway, 15 + y, sway * 0.03, -1, 26, GOLD, 0.36);
    }
    b.outline(rim);
    return b;
  }

  /** The rope along the back of the ring, w px of it: posts with gold tops, two lines, little flags. */
  function ropeArt(w) {
    const b = new PixelBuffer(w + 8, 34), F = 33, n = Math.round(w / 46), every = w / n;
    for (const [y0, sag] of [[9, 4], [18, 4]]) for (let x = 0; x <= w; x++) {
      const t = (x % every) / every, y = Math.round(y0 + Math.sin(t * Math.PI) * sag);
      for (let k = 0; k < 2; k++) b.set(4 + x, y + k, shade(k ? WINE : PAPER, 0.6 + ((x + k) % 4 === 0 ? -0.24 : 0.1), x, y));
      if (y0 === 9 && x % 11 === 5) for (let v = 0; v < 6; v++) for (let u = -Math.round((5 - v) * 0.6); u <= (5 - v) * 0.6; u++) b.set(4 + x + u, y + 2 + v, [WINE[4], GOLD[4], VELVET[4], PAPER[3]][Math.floor(x / 11) % 4]);
    }
    for (let i = 0; i <= n; i++) {
      const x = Math.round(4 + i * every);
      for (let y = 5; y < F; y++) for (let k = -1; k <= 1; k++) b.set(x + k, y, OAK[[2, 6, 4][k + 1]]);
      b.ellipse(x + 0.5, 3.5, 2.6, 2.4, GOLD[4]);
      b.set(x + 1, 2, GOLD[6]);
    }
    b.outline(rim);
    return b;
  }

  /** An arrow that missed: stuck in the sand (k: which way it's leaning, its feathers). */
  function arrowArt(k) {
    const b = new PixelBuffer(14, 17), lean = k % 2 ? 1 : -1;
    shaftIn(b, 7 - lean * 4, 15, lean * 0.62, -1.2, k);
    b.outline(rim);
    return b;
  }

  // --- close up, along the bottom ------------------------------------------------------------------------------------------

  /** Something nearer than you, in shade: 'fence', 'bale', 'barrel' (spears in it), 'grass', 'helm' (on a post). */
  const NEAR = { fence: [168, 46], bale: [92, 40], barrel: [52, 66], grass: [104, 34], helm: [34, 56] };
  function nearArt(kind) {
    const [w, h] = NEAR[kind], b = new PixelBuffer(w, h), rng = new Utils.Random(9 + w);
    const dim = (r, k = 0.5) => r.map((c) => mix(c, C('#12140e'), k)), o = dim(OAK), g = dim(LEAF, 0.42), s = dim(STRAW), st = dim(STEEL), au = dim(GOLD, 0.3);
    if (kind === 'fence') {
      for (const [y0, sag] of [[14, 2], [28, -1]]) for (let x = 0; x < w; x++) for (let k = 0; k < 5; k++) b.set(x, Math.round(y0 + Math.sin(x * 0.04) * sag) + k, shade(o, [0.95, 0.74, 0.6, 0.46, 0.2][k] + (FA().noise2(x * 0.08, k, 2) - 0.5) * 0.3, x, k));
      for (const x of [14, 80, 146]) {
        for (let y = 4; y < h; y++) for (let k = -4; k <= 4; k++) b.set(x + k, y, shade(o, 0.5 + k * 0.09 + (FA().noise2(k * 0.4, y * 0.1, x) - 0.5) * 0.3, k, y));
        for (let k = -4; k <= 4; k++) for (let q = 0; q < 3; q++) b.set(x + k, 1 + q + Math.round(Math.abs(k) * 0.3), o[6 - q]);
        for (let y = 13; y < 21; y++) for (let k = -5; k <= 5; k++) b.set(x + k, y, shade(dim(SACK), 0.5 + ((y + k) % 3 === 0 ? -0.2 : 0.1) + k * 0.05, k, y)); // (lashed)
      }
    } else if (kind === 'bale') {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!(y < 3 && (x < 3 || x > w - 4))) b.set(x, y, shade(s, 0.6 + (hash2(x >> 1, y) - 0.5) * 0.36 - y * 0.008 + (y < 4 ? 0.2 : 0), x, y));
      for (const x of [22, 64]) for (let y = 0; y < h; y++) for (let k = 0; k < 2; k++) b.set(x + k, y, o[k ? 4 : 1]);
      for (let i = 0; i < 26; i++) b.line(rng.int(0, w), 3, rng.int(0, w - 1), 1, s[0]);
    } else if (kind === 'barrel') {
      for (let i = 0; i < 6; i++) {
        const x = 12 + i * 5.4, top = 4 + ((i * 7) % 11), lean = (x - 26) * 0.2;
        b.limb(x, 34, x + lean, top + 6, 2, [o[2], o[4], o[5]]);
        GA().leaf(b, x + lean, top + 9, lean * 0.03, -1, 12, st.slice(2), 0.26);
      }
      for (let y = 32; y < h; y++) {
        const half = 17 + 4 * Math.sin(((y - 32) / 40) * Math.PI), hoop = (y > 36 && y < 40) || (y > 52 && y < 56);
        for (let x = -Math.round(half); x <= half; x++) b.set(26 + x, y, shade(hoop ? st : o, 0.34 + 0.36 * Math.sqrt(1 - (x / half) ** 2 * 0.96) + (x / half) * 0.16 - (!hoop && (x + 60) % 7 === 0 ? 0.16 : 0), x, y));
      }
    } else if (kind === 'helm') {
      for (let y = 26; y < h; y++) for (let k = -3; k <= 3; k++) b.set(17 + k, y, shade(o, 0.5 + k * 0.1, k, y));
      for (let y = 2; y < 30; y++) for (let x = -13; x <= 13; x++) {
        const d = y < 16 ? Math.hypot(x / 12, (y - 16) / 13) : Math.abs(x) / (12 - (y - 16) * 0.12);
        if (d <= 1) b.set(17 + x, y, y > 26 || Math.abs(x + 1) < 1.2 ? au[x > 0 ? 5 : 3] : y > 15 && y < 19 && x > -3 ? C('#08090c') : shade(st, 0.5 + x * 0.03 - (y - 12) * 0.012, x, y));
      }
    } else {
      for (let i = 0; i < 150; i++) {
        const x0 = rng.range(4, w - 4), len = rng.range(8, 30) * (1 - Math.abs(x0 / w - 0.5) * 0.9), a = rng.range(-0.6, 0.6);
        ribbon(b, [[x0, h + 1], [x0 + a * len * 0.4, h - len * 0.6], [x0 + a * len, h - len]], 0.5, () => g[1 + (i % 4)]);
      }
      for (let i = 0; i < 9; i++) b.ellipse(rng.int(10, w - 10), rng.int(10, 24), 1.8, 1.6, dim(ramp('#f2d66a', '#f4f0e0', '#e88aa0'), 0.25)[i % 3]);
    }
    b.outline((c) => Color.darkenInt(c, 0.4));
    return b;
  }

  NT.CastleGrounds = {
    GROUNDS, TOWERS, TOP,
    art: () => kept('court', courtArt),
    rack: (k) => kept('rack' + k, () => rackArt(k)),
    dummy: (k) => kept('dummy' + k, () => dummyArt(k)),
    target: (k) => kept('target' + k, () => targetArt(k)),
    stag: () => kept('stag', stagArt),
    bales: (k) => kept('bales' + k, () => balesArt(k)),
    barrel: (k) => kept('barrel' + k, () => barrelArt(k)),
    grind: () => kept('grind', grindArt),
    brazier: () => kept('brazier', brazierArt),
    coals: (f) => kept('coals' + (f & 7), () => coalsArt(f & 7)),
    gong: () => kept('gong', gongArt),
    drum: () => kept('drum', drumArt),
    climb: () => kept('climb', climbArt),
    quintain: (f) => kept('quintain' + (f & 7), () => quintainArt(f & 7)),
    bags: (f) => kept('bags' + f, () => bagsArt(f)),
    stand: () => kept('stand', standArt),
    spout: (f) => kept('spout' + (f % 3), () => spoutArt(f % 3)),
    barrow: () => kept('barrow', barrowArt),
    pole: (f, c) => kept('pole' + (f & 3) + (c ? 'r' : ''), () => poleArt(f & 3, c ? WINE : VELVET)),
    rope: (w) => kept('rope' + w, () => ropeArt(w)),
    arrow: (k) => kept('arrow' + (k % 6), () => arrowArt(k % 6)),
    near: (kind) => kept('near' + kind, () => nearArt(kind)),
    tools: { foliage, banner, lancets, paste }, // (js/art/castle-view.js paints with them too)
  };
})(window.NT);
