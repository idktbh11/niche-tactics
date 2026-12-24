/*
 * The record room, drawn in code: the cellar right under the main menu that its music's been coming from all along
 * (js/world/record-room.js has it going; js/game/states/ost-state.js takes you there).
 *
 *   overhead     the last of the rock, a slab of concrete, then the ceiling: boards, joists, a copper pipe, wires
 *   the wall     old brick; in the middle of it, slats of walnut with two ledges for the sleeves, lit from above. On the
 *                left the neon (its glass: it lights up in the song's colour) over a shelf of records and things brought
 *                back from all over; on the right a window with a view (it's a cellar: the view's dirt), posters
 *   the floor    boards, a round rug, and on it the deck in its cabinet (the platter, a mixer with two needles, a lit
 *                display along the front) between two speakers as tall as it is; a crate of records and a plant, up close
 *
 * What moves in it, or has something go behind it, is js/art/record-room-bits.js.
 *
 * NT.RecordRoomArt: ROOM (where everything is), build() (a generator: a bit of the painting each step, all of it once and
 * kept), art() (that, as a canvas: its first ROOM.cap rows are above the screen), neon(colour) (the sign, lit)
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer, Utils } = NT;
  const C = (h) => Color.toInt(h);
  const { clamp, TAU, hash1, hash2 } = Utils;
  const bayer = PixelBuffer.bayer;
  const ramp = (...a) => a.map(C);
  const cache = new Map();
  const kept = (name, fn) => {
    let c = cache.get(name);
    if (!c) cache.set(name, (c = fn()));
    return c;
  };

  const W = NT.Config.width, H = NT.Config.height;

  // where it all is
  const ROOM = {
    w: W, h: H,
    cap: 56, // how much there is of it above the screen: rock, then the slab
    ceil: 22, foot: 232, // the bottom of the ceiling, the foot of the back wall
    rows: [44, 122], // the tops of the two rows of sleeves
    wall: { x0: 118, x1: 522, y0: 30, y1: 199 }, // the slats behind them
    deck: { x: 290, y: 232, rx: 46, ry: 22, pivot: [350, 214] }, // the record on it, the arm's pivot
    needles: [[364, 209], [393, 209]], // the two on the mixer (their top left corners)
    lamps: [362, 243], // the row of little lamps under those
    display: { x: 226, y: 267, w: 188, h: 30 },
    speakers: [{ x: 140, y: 206 }, { x: 434, y: 206 }], // their top left corners (SPEAKER.w by .h)
    neon: { x: 14, y: 36 },
    window: { x: 547, y: 50, w: 70, h: 54 }, // the glass
    chair: { x: 584, y: 360 },
    cat: { x: 200, y: 336 }, // on the rug, in the warm
    ball: { x: 320, y: 25, r: 9 },
    lava: { x: 96, y: 139 }, // the bottom of the lamp's glass, its left side
    hole: { x: 567, y: 88 }, // the worm's
  };
  const SPEAKER = { w: 66, h: 112, woofer: [33, 73, 23], tweeter: [33, 27, 11] };

  // dark to light
  const BRICK = ramp('#120b18', '#23151f', '#3a2129', '#573237', '#774a42', '#996a54', '#bd9270', '#dcbc94');
  const MORTAR = ramp('#0c0812', '#17101a', '#271b25', '#3b2a33', '#564146');
  const WALNUT = ramp('#130a0a', '#271611', '#412619', '#603a24', '#835434', '#a87448', '#cf9f69', '#eccb98');
  const BOARD = ramp('#170d10', '#2a1917', '#44291f', '#623f2a', '#83593a', '#a87d52', '#cba676');
  const BRASS = ramp('#3a2508', '#684410', '#9c701d', '#cc9a36', '#eccb68', '#fbeaa4', '#fffbe4');
  const BLACK = ramp('#07060b', '#100e16', '#1b1824', '#2b2737', '#423d52', '#665f7a', '#9790aa');
  const ROCK = ramp('#17151d', '#201e27', '#28262f', '#34323e', '#44424f');
  const CONCRETE = ramp('#2a2830', '#3e3b45', '#55525c', '#706d76', '#8e8b92', '#aba8ab');
  const PAPER = ramp('#5c4e42', '#92805f', '#c8b68c', '#eadcb8', '#fbf4de');
  const LEAF = ramp('#0a1c18', '#123226', '#1f5036', '#357445', '#5a9c52', '#94c86c');
  const STEEL = ramp('#1a1c26', '#343846', '#565c6e', '#848c9e', '#b8c0cc', '#e8eef2', '#ffffff');

  const shade = (r, L, x, y) => NT.RecordArt.shade(r, L, x, y);
  const F = () => NT.FilmKit;

  // --- the light in it ---------------------------------------------------------------------------------------

  // what lights the place ([x, y, how far, how much]): the strips over the sleeves, the bulbs along the ceiling, the
  // display and the needles, the lamp by the window
  const LIGHTS = [];
  for (let x = 150; x <= 490; x += 34) LIGHTS.push([x, 40, 40, 0.17], [x, 116, 40, 0.15]);
  for (const x of [24, 78, 566, 620]) LIGHTS.push([x, 26, 46, 0.2]);
  LIGHTS.push([320, 262, 92, 0.2], [320, 330, 150, 0.16], [60, 66, 62, 0.12], [596, 214, 70, 0.14], [56, 170, 66, 0.1]);
  let lum = null;
  function light() {
    if (!lum) {
      lum = F().coarse(W, H + 8, 5, (x, y) => {
        let l = 0.16;
        for (const [lx, ly, r, k] of LIGHTS) {
          const d = ((x - lx) ** 2 + (y - ly) ** 2) / (r * r);
          if (d < 7) l += k * Math.exp(-d);
        }
        return l - Math.max(0, Math.abs(x - 320) - 250) * 0.0012 - Math.max(0, y - 316) * 0.0022;
      });
    }
    return lum;
  }

  /** A box with light on it: its front (a ramp, how lit), a lit top edge, a dark foot and sides. */
  function box(b, x, y, w, h, r, l = 0.5, grain = 0) {
    const L = light();
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) {
      let v = L(i, j) * 0.9 + l - 0.3;
      if (j === y) v += 0.26;
      else if (j === y + h - 1) v -= 0.2;
      if (i === x) v += 0.08;
      else if (i === x + w - 1) v -= 0.16;
      if (grain) v += (hash2(j * 3.1 + Math.floor((i + hash1(j) * 40) / 17), j) - 0.5) * grain;
      b.set(i, j, shade(r, v, i, j));
    }
  }

  // --- overhead ----------------------------------------------------------------------------------------------

  /** The rock it's dug out of, the slab over it (b's rows 0 to cap), and the ceiling below that. */
  function overhead(b) {
    const cap = ROOM.cap;
    for (let y = 0; y < cap - 15; y++) for (let x = 0; x < W; x++) {
      const n = F().noise2(x * 0.05, y * 0.11, 31), edge = 7 + n * 9;
      if (y < edge - 3 && y < 6) { b.set(x, y, 0); continue; } // (the ground above shows through, along the top)
      b.set(x, y, shade(ROCK, 0.5 + (n - 0.5) * 0.5 - y * 0.007 + (hash2(x, y) > 0.985 ? 0.4 : 0), x, y));
    }
    for (let y = cap - 15; y < cap; y++) for (let x = 0; x < W; x++) {
      const k = y - (cap - 15), pit = hash2(x >> 1, y) > 0.965 ? -0.24 : 0, joint = x % 128 === 40 ? -0.3 : 0;
      b.set(x, y, shade(CONCRETE, (k === 0 ? 0.74 : k === 14 ? 0.1 : 0.46 - k * 0.012) + (F().noise2(x * 0.09, y * 0.3, 7) - 0.5) * 0.34 + pit + joint, x, y));
    }
    // (iron through the slab, its ends showing)
    for (let x = 22; x < W; x += 74) {
      b.rect(x, cap - 9, 3, 3, C('#6a4030'));
      b.set(x, cap - 9, C('#a06a4a'));
    }
  }

  function ceiling(b, oy) {
    const L = light(), cx = W / 2;
    for (let y = 0; y < ROOM.ceil; y++) for (let x = 0; x < W; x++) {
      // boards going away from you, toward the middle
      const u = cx + (x - cx) * (1 - (ROOM.ceil - y) * 0.004), n = Math.floor(u / 13), seam = u - n * 13 < 1;
      b.set(x, oy + y, shade(WALNUT, 0.05 + L(x, y) * 0.42 + (y / ROOM.ceil) * 0.12 + (hash1(n) - 0.5) * 0.1 - (seam ? 0.14 : 0), x, y));
    }
    // the joists, end on, and the shadow under each
    for (let x = 34; x < W; x += 95) {
      for (let y = 2; y < ROOM.ceil + 1; y++) for (let i = 0; i < 17; i++) {
        const e = i === 0 || y === 2 ? 0.2 : i === 16 || y === ROOM.ceil ? -0.18 : 0, ring = Math.sin(Math.hypot(i - 11, y - 20) * 1.5) * 0.06;
        b.set(x + i, oy + y, shade(WALNUT, 0.3 + L(x, 20) * 0.36 + e + ring, x + i, y));
      }
      b.set(x + 4, oy + 8, BLACK[1]);
      b.set(x + 12, oy + 15, BLACK[1]);
      for (let i = 0; i < 17; i++) b.set(x + i, oy + ROOM.ceil + 1, BLACK[0]);
    }
    // a copper pipe the length of it, strapped up, with a valve on it; two wires clipped along beside it
    const COPPER = ramp('#2a1010', '#5a2618', '#9a4c2a', '#d07c46', '#f4b684');
    for (let x = 0; x < W; x++) {
      for (let k = 0; k < 4; k++) b.set(x, oy + 5 + k, shade(COPPER, [0.72, 0.9, 0.5, 0.18][k] * (0.55 + L(x, 10) * 0.7), x, k));
      b.set(x, oy + 12 + Math.round(Math.sin(x * 0.066) * 1.1), BLACK[1]);
      b.set(x, oy + 14 + Math.round(Math.sin(x * 0.066 + 0.7) * 1.1), C('#5a1c22'));
    }
    for (let x = 18; x < W; x += 95) b.rect(x, oy + 4, 3, 6, STEEL[2]);
    b.rect(452, oy + 3, 8, 8, COPPER[2]);
    b.rect(453, oy + 3, 6, 1, COPPER[4]);
    b.rect(455, oy, 2, 3, COPPER[1]);
    b.rect(451, oy, 10, 1, C('#c03a34'));
    for (let x = 0; x < W; x++) {
      b.set(x, oy + ROOM.ceil, b.get(x, oy + ROOM.ceil) || BLACK[0]);
      for (let k = 1; k < 7; k++) if (bayer(x, k) < 0.7 - k * 0.1) b.paint(x, oy + ROOM.ceil + k, BLACK[0]);
    }
  }

  /** The string of bulbs: nailed to the joists, sagging between them. Where each one hangs: [x, y]. */
  const BULBS = [];
  const sag = (x) => {
    const u = (((x - 42) % 95) + 95) % 95;
    return 24 + Math.sin((u / 95) * Math.PI) * 6;
  };
  for (let x = 9; x < W; x += 19) BULBS.push([x, Math.round(sag(x))]);
  ROOM.bulbs = BULBS;

  function wires(b, oy) {
    for (let x = 0; x < W; x++) {
      b.set(x, oy + Math.round(sag(x)) - 1, BLACK[0]);
      b.set(x, oy + Math.round(sag(x + 5)) - 2, bayer(x, 0) > 0.5 ? BLACK[2] : BLACK[1]);
    }
    for (const [x, y] of BULBS) b.rect(x - 1, oy + y - 1, 3, 2, BLACK[1]);
  }

  // --- the back wall -----------------------------------------------------------------------------------------

  function* bricks(b, oy) {
    const L = light();
    for (let y = ROOM.ceil; y < ROOM.foot; y++) {
      const row = Math.floor((y - ROOM.ceil) / 7), v = (y - ROOM.ceil) % 7;
      for (let x = 0; x < W; x++) {
        const { x0, x1, y0, y1 } = ROOM.wall;
        if (x > x0 + 2 && x < x1 - 3 && y > y0 + 2 && y < y1 - 3) continue; // (behind the slats)
        const u0 = x + (row % 2) * 8, col = Math.floor(u0 / 16), u = u0 - col * 16;
        const l = L(x, y), t = hash2(col * 1.7, row * 2.3);
        if (v === 6 || u === 15) {
          b.set(x, oy + y, shade(MORTAR, 0.06 + l * 1.15 + (hash2(x, y) - 0.5) * 0.2, x, y));
          continue;
        }
        // each brick its own shade, rough, the light on its top edge; the odd one knocked about, or painted over once
        let k = 0.02 + l * 1.12 + (t - 0.5) * 0.26 + (hash2(x >> 1, y) - 0.5) * 0.12;
        if (v === 0) k += 0.1;
        if (v === 5 || u === 14) k -= 0.09;
        if (t > 0.9 && F().noise2(x * 0.4, y * 0.6, 3) > 0.62) k -= 0.2;
        b.set(x, oy + y, shade(BRICK, k, x, y));
      }
      if (y % 42 === 0) yield null;
    }
    // where the plaster's never come all the way off
    for (const [px, py, rx, ry] of [[104, 206, 20, 9], [536, 128, 13, 22], [16, 100, 15, 8], [630, 190, 14, 18]]) {
      for (let y = py - ry; y <= py + ry; y++) for (let x = px - rx; x <= px + rx; x++) {
        const d = ((x - px) / rx) ** 2 + ((y - py) / ry) ** 2 + (F().noise2(x * 0.2, y * 0.2, 17) - 0.5) * 1.1;
        if (d < 0.8 && y > ROOM.ceil && y < ROOM.foot && x >= 0 && x < W) b.set(x, oy + y, shade(MORTAR.concat(ramp('#7e6860', '#a68c7c')), 0.2 + L(x, y) * 1.1 + (d > 0.62 ? -0.12 : 0) + (hash2(x, y) - 0.5) * 0.1, x, y));
      }
    }
    // the skirting
    for (let y = ROOM.foot - 9; y < ROOM.foot; y++) for (let x = 0; x < W; x++) {
      const k = y - (ROOM.foot - 9);
      b.set(x, oy + y, shade(WALNUT, [0.62, 0.42, 0.36, 0.36, 0.34, 0.34, 0.24, 0.42, 0.12][k] * (0.5 + L(x, y) * 1.1), x, y));
    }
  }

  /** The slats the sleeves stand against, the two ledges, and the strips of light over them. */
  function slats(b, oy) {
    const { x0, x1, y0, y1 } = ROOM.wall, L = light();
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const u = (x - x0) % 6, n = Math.floor((x - x0) / 6), edge = x < x0 + 3 || x >= x1 - 3 || y < y0 + 3 || y >= y1 - 3;
      const l = L(x, y);
      if (edge) {
        b.set(x, oy + y, shade(WALNUT, 0.18 + l * 0.62 + (y === y0 || x === x0 ? 0.16 : 0) - (y === y1 - 1 || x === x1 - 1 ? 0.2 : 0), x, y));
        continue;
      }
      const g = (hash2(n, Math.floor((y + hash1(n) * 30) / 9)) - 0.5) * 0.12 + (hash1(n + 9) - 0.5) * 0.1;
      b.set(x, oy + y, u > 3 ? shade(BLACK, 0.06 + l * 0.12, x, y) : shade(WALNUT, 0.02 + l * 0.82 + g + (u === 0 ? 0.1 : u === 3 ? -0.08 : 0), x, y));
    }
    for (const top of ROOM.rows) {
      // the strip: a brass tube on two arms, its light on the slats under it (LIGHTS)
      for (let x = x0 + 10; x < x1 - 10; x++) {
        b.set(x, oy + top - 8, shade(BRASS, 0.8, x, 0));
        b.set(x, oy + top - 7, shade(BRASS, 0.42, x, 1));
        b.set(x, oy + top - 6, C('#fff4cc'));
      }
      for (const x of [x0 + 9, 319, x1 - 11]) b.rect(x, oy + top - 9, 2, 4, BRASS[2]);
      // the ledge: a lip along its front, brackets, its shadow
      const y = top + 48;
      for (let x = x0 + 5; x < x1 - 5; x++) {
        b.set(x, oy + y - 1, shade(WALNUT, 0.5 + L(x, y) * 0.5, x, y));
        for (let k = 0; k < 5; k++) b.set(x, oy + y + k, shade(WALNUT, [0.96, 0.66, 0.6, 0.5, 0.2][k] * (0.62 + L(x, y) * 0.62) + (hash2(Math.floor(x / 23), k) - 0.5) * 0.06, x, y + k));
        for (let k = 5; k < 9; k++) if (bayer(x, k) < 0.9 - (k - 5) * 0.2) b.set(x, oy + y + k, BLACK[0]);
      }
    }
  }

  /** The glass of the neon, unlit, on its wire, and the socket it's plugged into. */
  const NEON = [
    [[10, 24], [12, 15], [19, 12], [27, 15], [29, 24], [26, 33], [19, 36], [12, 33], [10, 24]], // o
    [[52, 16], [46, 12], [39, 13], [37, 19], [42, 24], [50, 27], [52, 32], [46, 36], [37, 34]], // s
    [[66, 3], [65, 14], [65, 28], [68, 35], [76, 34]], // t
    [[57, 14], [66, 13], [77, 13]],
  ];
  const UNDER = [[8, 47], [30, 43], [56, 43], [80, 46]]; // (and a stroke under it)
  const SIGN = { w: 88, h: 56 };
  const neonField = () => kept('field', () => {
    // how far each pixel is from the glass
    const { w, h } = SIGN, smooth = NT.CastleHall.tools.smooth, near = (paths) => {
      const pts = [].concat(...paths.map((p) => smooth(p, 18))), d = new Float32Array(w * h).fill(99), R = 7;
      for (const [px, py] of pts) for (let y = Math.max(0, Math.floor(py - R)); y < Math.min(h, py + R); y++) for (let x = Math.max(0, Math.floor(px - R)); x < Math.min(w, px + R); x++) {
        d[y * w + x] = Math.min(d[y * w + x], Math.hypot(px - x, py - y));
      }
      return d;
    };
    return { word: near(NEON), line: near([UNDER]) };
  });

  function neonGlass(b, oy) {
    const { word, line } = neonField(), { w, h } = SIGN, { x: X, y: Y } = ROOM.neon;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const d = Math.min(word[y * w + x], line[y * w + x]);
      if (d < 1.6) b.set(X + x, oy + Y + y, d < 0.7 ? C('#7a6c84') : C('#40364a'));
      else if (d < 2.6 && b.get(X + x + 1, oy + Y + y)) b.set(X + x + 2, oy + Y + y + 2, BRICK[0]);
    }
    // its wire: down the wall and in behind the shelf
    for (const [x0, y0, x1, y1] of [[24, 47, 20, 56], [20, 56, 23, 72]]) b.line(X + x0, oy + Y + y0, X + x1, oy + Y + y1, BLACK[0]);
  }

  /** The neon, lit: a colour for the word, warm white under it. (Drawn over the glass; the glow round it's the room's.) */
  const neon = (hex) => kept('neon' + hex, () => {
    const { word, line } = neonField(), { w, h } = SIGN, b = new PixelBuffer(w, h);
    const tube = (d, col, x, y) => {
      if (d < 0.75) return C(Color.mix(col, '#ffffff', 0.86));
      if (d < 1.7) return C(Color.mix(col, '#ffffff', 0.25));
      if (d < 2.5) return C(Color.mix(col, '#140a18', 0.38));
      return d < 6 && bayer(x, y) < 0.52 - (d - 2.5) * 0.15 ? C(Color.mix(col, '#1c1020', 0.66)) : 0;
    };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const c = tube(line[y * w + x], '#ffd9a0', x, y) || 0, k = tube(word[y * w + x], hex, x, y);
      if (k || c) b.set(x, y, k || c);
    }
    return b.toCanvas();
  });

  // --- the shelf on the left -----------------------------------------------------------------------------------

  const SPINES = ['#c8503c', '#e0a03c', '#e8d8b0', '#3c7a70', '#2c4a7c', '#7a3c6a', '#8c9a4c', '#d87a4c', '#4a3a5c', '#b8b0a0', '#a8344a', '#5a8cb0', '#24202e', '#f0e4c4', '#6a4a34'];

  /** A row of records on their ends, from x to x1, standing on y: all their spines, no two the same. */
  function spines(b, oy, x, x1, y, h, seed) {
    const L = light();
    let i = seed;
    while (x < x1) {
      const w = 1 + Math.floor(hash1(i * 1.7) * 2.6), c = SPINES[Math.floor(hash1(i * 3.3 + 1) * SPINES.length)], tall = h - Math.floor(hash1(i * 5.1) ** 2 * 5);
      const r = Color.ramp(c, 3, 1, 0.09).map(C), band = Math.floor(hash1(i * 7.7) * 3);
      for (let u = 0; u < w && x + u < x1; u++) for (let k = 0; k < tall; k++) {
        const yy = y - k, l = 0.2 + L(x, yy) * 1.2 - (u === w - 1 && w > 1 ? 0.24 : 0) - Math.max(0, k - (tall - 5)) * -0.02;
        b.set(x + u, oy + yy, band && k > 5 && k < 9 && w > 1 ? shade(PAPER, l, x, yy) : shade(r, l, x + u, yy));
      }
      x += w;
      if (hash1(i * 9.1) > 0.9) b.vline(x++, oy + y - h + 2, oy + y, BLACK[0]);
      i++;
    }
  }

  function shelf(b, oy) {
    const x0 = 6, x1 = 112, y0 = 106, y1 = ROOM.foot - 1, tiers = [148, 190, y1 - 4];
    // the carcass: dark inside, its shelves and its sides
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) b.set(x, oy + y, shade(BLACK, 0.12 + light()(x, y) * 0.3 + (y - y0 < 4 ? -0.1 : 0), x, y));
    box(b, x0, oy + y0, x1 - x0, 5, WALNUT, 0.56, 0.12);
    b.hline(x0 - 1, x1, oy + y0, shade(WALNUT, 0.86, 0, 0));
    for (const y of tiers) boxAt(b, oy, x0, y, x1 - x0, 5, WALNUT, 0.5);
    boxAt(b, oy, x0, y0 + 5, 4, y1 - y0 - 5, WALNUT, 0.46);
    boxAt(b, oy, x1 - 4, y0 + 5, 4, y1 - y0 - 5, WALNUT, 0.36);
    // the bottom two: records, a gap where one's out, the ones after it leaning into it
    spines(b, oy, x0 + 4, x0 + 62, tiers[1] - 1, 35, 11);
    spines(b, oy, x0 + 4, x1 - 5, tiers[2] - 1, 33, 71);
    for (let k = 0; k < 6; k++) b.limb(x0 + 66 + k * 3, oy + tiers[1] - 2, x0 + 62 + k * 3, oy + tiers[1] - 34 + k, 3, Color.ramp(SPINES[(k * 5 + 3) % SPINES.length], 2, 0, 0.12).map(C).reverse());
    // a pair of headphones hung over the end of the row
    for (let a = Math.PI; a < TAU; a += 0.05) for (const r of [9, 10]) b.set(x0 + 90 + Math.cos(a) * r, oy + 172 + Math.sin(a) * r, r === 10 ? BLACK[4] : BLACK[2]);
    for (const x of [x0 + 78, x0 + 97]) {
      b.rect(x, oy + 171, 5, 11, BLACK[1]);
      b.rect(x + 1, oy + 172, 3, 9, C('#a8344a'));
      b.vline(x + 1, oy + 172, oy + 180, C('#d8586a'));
    }
    // the top one: what's come back from everywhere. A cactus and a postcard (the desert), a globe with snow in it (the
    // frostlands), a crystal (the arcane dimension), a gold leaf on a stand (the kingdom) - and a lava lamp
    keepsakes(b, x0 + 6, oy + tiers[0] - 1);
    // ...and on top of it, a tape deck and a stack of tapes
    const t = y0 - 1;
    box(b, x0 + 8, oy + t - 15, 46, 16, BLACK, 0.78);
    b.rect(x0 + 12, oy + t - 11, 16, 9, BLACK[0]);
    b.rect(x0 + 14, oy + t - 9, 12, 5, C('#d8c8a0'));
    b.rect(x0 + 16, oy + t - 8, 3, 3, BLACK[1]);
    b.rect(x0 + 21, oy + t - 8, 3, 3, BLACK[1]);
    for (let k = 0; k < 5; k++) b.rect(x0 + 31 + k * 4, oy + t - 5, 3, 2, STEEL[3]);
    b.hline(x0 + 31, x0 + 50, oy + t - 10, C('#ff9a4a'));
    b.hline(x0 + 31, x0 + 44, oy + t - 8, C('#c86a2a'));
    for (let k = 0; k < 4; k++) {
      const c = Color.ramp(['#e0a03c', '#3c7a70', '#e8d8b0', '#c8503c'][k], 1, 1, 0.12).map(C), x = x0 + 64 + [0, 2, -1, 1][k], yy = oy + t - 3 - k * 5;
      b.rect(x, yy, 26, 4, c[1]);
      b.hline(x, x + 25, yy, c[2]);
      b.hline(x, x + 25, yy + 4, BLACK[0]);
      b.rect(x + 5, yy + 1, 12, 2, PAPER[4]);
    }
  }

  /** box(), at a row of the room (oy: where the room starts in b). */
  function boxAt(b, oy, x, y, w, h, r, l) {
    const L = light();
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const v = 0.1 + L(x + i, y + j) * 0.9 + l - 0.4 + (j === 0 ? 0.24 : j === h - 1 ? -0.2 : 0) + (i === 0 ? 0.08 : i === w - 1 ? -0.14 : 0) + (hash2(Math.floor((x + i + hash1(y + j) * 40) / 15), y + j) - 0.5) * 0.1;
      b.set(x + i, oy + y + j, shade(r, v, x + i, y + j));
    }
  }

  function keepsakes(b, x, y) {
    const T = (px, rows, map) => {
      const list = NT.Sprite.rows(rows), m = new PixelBuffer(list[0].length + 2, list.length + 1);
      m.template(list, NT.Sprite.intMap(map), 1, 1);
      m.outline(BLACK[0]);
      b.blit(m, x + px - 1, y - list.length);
    };
    // (the light that's in behind them, off the strip under the top)
    for (let j = 0; j < 36; j++) for (let i = -2; i < 98; i++) if (b.get(x + i, y - j)) b.set(x + i, y - j, shade(WALNUT, 0.1 + (j / 36) ** 2 * 0.34 + (Math.floor((x + i) / 11) % 2 ? 0.03 : 0), x + i, j));
    // a postcard, propped up at the back
    b.rect(x + 57, y - 31, 24, 17, PAPER[4]);
    b.rect(x + 58, y - 30, 22, 9, C('#5a9cd0'));
    b.rect(x + 58, y - 24, 22, 9, C('#e0ac5c'));
    b.ellipse(x + 73, y - 27, 3, 3, C('#fff2b0'));
    b.rect(x + 61, y - 26, 6, 3, C('#b4603c'));
    b.poly([[x + 58, y - 22], [x + 70, y - 24], [x + 80, y - 20], [x + 80, y - 15], [x + 58, y - 15]], C('#c98a44'));
    T(0, `
      .....gGg.......
      ....gGGhg......
      ....gGGhg......
      ....gGGhg...g..
      .g..gGGhg..gGg.
      gGg.gGGhg..gGh.
      gGh.gGGhg..gGh.
      gGh.gGGhg.ggGh.
      gGGggGGhggGGG..
      .gGGGGGhGGGG...
      ..ggGGGhGgg....
      ....gGGhg......
      ....gGGhg......
      ....gGGhg......
      ....gGGhg......
      ...ssgggss.....
      .PPPPPPPPPPP...
      .PppppppppQP...
      ..PpppppppQ....
      ..PpppppppQ....
      ..PppppppQQ....
      ...PpppppQ.....
    `, { g: '#1f5036', G: '#3c8a4c', h: '#86cc72', s: '#e0b878', p: '#d07a48', P: '#ea9a62', Q: '#8e4a2c' });
    T(18, `
      .....bbbbbbb.....
      ...bbWWbbbbbbb...
      ..bbWbbbbWbbbbb..
      .bbWbbbbbbbbWbbb.
      .bWbbbbgbbbbbbbb.
      bbbbbbggbbbWbbbbb
      bbbWbbgGgbbbbbbbb
      bbbbbgggGbbbbbWbb
      bbbbbgGGgbbWbbbbb
      bWbbggggGgbbbbbbb
      bbbbgGGGGgbbbbbWb
      bbbgggggGGgbbbbbb
      .bbbbwkkwbbbWbbb.
      .bwwwwkkwwwwwwbb.
      ..wwwwwwwwwwwww..
      ...wwwwwwwwwww...
      ..RRRRRRRRRRRRR..
      .RrrrrrrrrrrrrrR.
      .RrrrryyyyyrrrrR.
      .rrrrrrrrrrrrrrr.
    `, { b: '#5480ae', W: '#ffffff', w: '#e4eef8', g: '#235040', G: '#4a8a62', k: '#4a3020', R: '#d85a52', r: '#94303c', y: '#e4b43c' });
    T(39, `
      ......w......
      .....wWa.....
      .....wWa.....
      ....wWWaa....
      ....wWWaa....
      ....wWWaaA...
      ...wWWWaaA...
      ...wWWaaaA...
      ...wWWaaaA...
      ...wWWaaaA.w.
      .w.wWWaaaAwWa
      wWawWWaaaAwWa
      wWawWWaaaAwWa
      wWaAWWaaaAwaA
      wWaAWWaaaAwaA
      wWaAWWaaaAwaA
      wWaAWWaaaAwaA
      kkkkkkkkkkkkk
      KKKKKKKKKKKKK
    `, { w: '#fbe4ff', W: '#e6aaff', a: '#b060e8', A: '#642c9c', k: '#5a5468', K: '#2e2a38' });
    T(55, `
      .....l.....
      ....lyl....
      ...lyyYl...
      ..lyyyYYl..
      ..lyYyYYl..
      .lyyyYYYYl.
      .lyyYyYYYl.
      .lyyyYYYYl.
      .lyyYyYYYl.
      ..lyyYYYl..
      ..lyYyYYl..
      ...lyYYl...
      ....lYl....
      .....Y.....
      .....Y.....
      .....Y.....
      ...kkkkk...
      ..KKKKKKK..
      .KKKKKKKKK.
    `, { l: '#fff4b8', y: '#f0cc60', Y: '#b88428', k: '#7a5634', K: '#3a261a' });
    // the lava lamp: its glass (what's in it is the room's: it moves)
    const X = x + 84;
    b.poly([[X + 2, y - 26], [X + 8, y - 26], [X + 7, y - 31], [X + 3, y - 31]], STEEL[4]);
    b.poly([[X, y - 8], [X + 10, y - 8], [X + 8, y - 26], [X + 2, y - 26]], C('#4a1840'));
    b.poly([[X, y - 8], [X + 10, y - 8], [X + 8, y - 3], [X + 2, y - 3]], STEEL[3]);
    b.poly([[X + 2, y - 3], [X + 8, y - 3], [X + 11, y + 1], [X - 1, y + 1]], STEEL[4]);
    b.vline(X + 1, y - 8, y - 6, STEEL[5]);
    b.vline(X + 9, y - 7, y - 1, STEEL[2]);
  }

  // --- the right hand side -------------------------------------------------------------------------------------

  /** The window: a view of the dirt, and curtains for when that gets too much. */
  function windowWall(b, oy) {
    const { x: X, y: Y, w, h } = ROOM.window;
    const DIRT = ramp('#1c100c', '#2e1c14', '#44291b', '#5c3a25', '#765032');
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const n = F().noise2(x * 0.07, y * 0.2, 41), band = Math.floor(y / 11 + n * 1.4);
      b.set(X + x, oy + Y + y, shade(DIRT, 0.52 + (hash1(band * 3.7) - 0.5) * 0.36 + (F().noise2(x * 0.5, y * 0.5, 12) - 0.5) * 0.2 - y * 0.003 - (x < 3 || y < 3 ? 0.2 : 0), x, y));
    }
    // what's in it: pebbles, roots, a bone, a shell that's been there a while, and a hole somebody lives in
    for (let i = 0; i < 16; i++) {
      const x = X + 4 + hash1(i * 2.9) * (w - 10), y = oy + Y + 6 + hash1(i * 4.3 + 2) * (h - 12);
      b.ellipse(x, y, 1.4 + hash1(i) * 1.6, 1.2 + hash1(i + 5), shade(ROCK.concat(ramp('#7a7684')), 0.7 + hash1(i * 6) * 0.3, i, 0));
      b.set(x - 1, y - 1, C('#8e8a98'));
    }
    for (const [x, n] of [[8, 15], [21, 9], [44, 19], [58, 12]]) {
      let u = x;
      for (let k = 0; k < n; k++) {
        b.set(X + u, oy + Y + k, C(k % 4 ? '#8a6240' : '#a87c52'));
        if (hash2(x, k) > 0.66) u += hash2(k, x) > 0.5 ? 1 : -1;
      }
    }
    b.limb(X + 45, oy + Y + 44, X + 57, oy + Y + 41, 2, C('#d8cba8'));
    for (const [x, y] of [[44, 42], [44, 45], [58, 39], [59, 42]]) b.rect(X + x, oy + Y + y, 2, 2, C('#ece0c0'));
    for (let a = 0, r = 1; r < 6; a += 0.4, r += 0.14) b.set(X + 60 + Math.cos(a) * r, oy + Y + 21 + Math.sin(a) * r, C(r % 1 < 0.5 ? '#b8a684' : '#8a7a62'));
    b.ellipse(X + 20, oy + Y + 38, 6, 4.4, C('#0c0608'));
    b.ellipse(X + 20, oy + Y + 39, 5, 3.4, C('#160c0c'));
    // the frame: four panes, a deep sill with a pot on it
    const fr = (x, y, ww, hh, l) => boxAt(b, oy, X + x, Y + y, ww, hh, PAPER, l);
    fr(-6, -6, w + 12, 6, 0.36);
    fr(-6, 0, 6, h, 0.3);
    fr(w, 0, 6, h, 0.22);
    fr(-10, h, w + 20, 7, 0.42);
    fr(w / 2 - 2, 0, 4, h, 0.28);
    fr(0, 25, w, 3, 0.3);
    b.hline(X - 10, X + w + 9, oy + Y + h + 7, BLACK[0]);
    for (let k = 0; k < 9; k++) { // (the light on the glass)
      b.paint(X + 6 + k, oy + Y + 16 - k, C('#8a7260'));
      b.paint(X + 8 + k, oy + Y + 18 - k, C('#6c5444'));
      b.paint(X + 44 + k, oy + Y + 14 - k, C('#8a7260'));
    }
    // the curtains, on a brass pole, tied back
    const CLOTH = ramp('#1c0a1a', '#3a1428', '#642238', '#94364a', '#c05c5c', '#e49880');
    for (let x = X - 18; x < X + w + 18; x++) for (let k = 0; k < 3; k++) b.set(x, oy + Y - 12 + k, shade(BRASS, [0.9, 0.6, 0.24][k], x, k));
    for (const x of [X - 19, X + w + 18]) b.ellipse(x, oy + Y - 10.5, 2.6, 2.6, BRASS[4]);
    for (const s of [-1, 1]) for (let k = 0; k < h + 12; k++) {
      const pull = k < 38 ? Math.sin((k / 38) * Math.PI * 0.5) * 7 : 7 - (k - 38) * 0.14, wide = 17 - pull;
      for (let u = 0; u < wide; u++) {
        const x = s < 0 ? X - 15 + u : X + w + 14 - u, f = Math.sin((u / wide) * 11 + k * 0.04);
        b.set(x, oy + Y - 9 + k, shade(CLOTH, 0.44 + f * 0.26 + light()(x, Y + k) * 0.3 - k * 0.002 - (k === 38 || k === 39 ? -0.4 : 0), x, k));
      }
      if (k === 38 || k === 39) for (let u = 0; u < wide; u++) b.set(s < 0 ? X - 15 + u : X + w + 14 - u, oy + Y - 9 + k, BRASS[3 + (k === 38)]);
    }
    // the pot on the sill
    for (const [dx, dy, r] of [[-5, -7, 3.6], [0, -10, 4], [5, -7, 3.8], [-2, -5, 3], [3, -4, 3]]) for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
      if (x * x + y * y <= r * r && hash2(x * 3 + dx, y * 5 + dy) > 0.2) b.set(X + 55 + dx + x, oy + Y + h - 5 + dy + y, shade(LEAF, 0.72 - (x + y) * 0.07 + (hash2(x + dx, y) - 0.5) * 0.3, x, y));
    }
    b.poly([[X + 50, oy + Y + h - 7], [X + 61, oy + Y + h - 7], [X + 60, oy + Y + h], [X + 52, oy + Y + h]], C('#c86a44'));
    b.hline(X + 49, X + 61, oy + Y + h - 7, C('#e89468'));
    b.vline(X + 59, oy + Y + h - 6, oy + Y + h - 1, C('#8e4430'));
  }

  /** Posters: a band that's never played anywhere, and what's on. */
  function posters(b, oy, text) {
    const L = light();
    const sheet = (x, y, w, h, paint) => {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const c = paint(i, j);
        b.set(x + i, oy + y + j, Color.darkenInt(c, clamp(0.42 + L(x + i, y + j) * 1.3, 0.3, 1)));
      }
      b.hline(x + 1, x + w, oy + y + h, BLACK[0]);
      b.vline(x + w, oy + y + 1, oy + y + h, BLACK[0]);
      for (const [i, j] of [[2, 2], [w - 3, 2]]) b.set(x + i, oy + y + j, BRASS[5]);
    };
    // the face, in headphones, on tour
    const RED = ramp('#a83238', '#d24a40', '#ee6e4c');
    const X = 532, Y = 128, disc = (i, j, x, y, r) => (i + 0.5 - x) ** 2 + (j + 0.5 - y) ** 2 <= r * r;
    sheet(X, Y, 44, 60, (i, j) => {
      if (i < 1 || j < 1 || i > 42 || j > 58) return PAPER[4];
      if (disc(i, j, 22, 25, 11) && !((i === 17 || i === 18 || i === 25 || i === 26) && j > 21 && j < 25) && !(j === 29 && i > 18 && i < 26)) return C('#ffffff');
      if (disc(i, j, 22, 25, 12.4)) return C('#1b1420');
      if ((Math.abs(i - 9.5) < 3.4 || Math.abs(i - 33.5) < 3.4) && Math.abs(j - 25) < 6) return C('#ffcc4d');
      if (disc(i, j, 22, 24, 15) && !disc(i, j, 22, 24, 13) && j < 24) return C('#1b1420');
      return shade(RED, 0.6 - j * 0.008 + (Math.floor((Math.atan2(j - 25, i - 22) / TAU + 1) * 16) % 2 ? 0.34 : 0), i, j);
    });
    text.push({ s: 'on', x: X + 22, y: oy + Y + 40, c: '#fff4d8' }, { s: 'repeat', x: X + 22, y: oy + Y + 48, c: '#fff4d8' });
    // the other: a hand holding a record up, on blue
    const BLUE = ramp('#1c3a6c', '#28559a', '#3c7ac0');
    const X2 = 588, Y2 = 122;
    sheet(X2, Y2, 40, 52, (i, j) => {
      if (i < 1 || j < 1 || i > 38 || j > 50) return PAPER[4];
      if (disc(i, j, 20, 18, 2)) return C('#f4ecd8');
      if (disc(i, j, 20, 18, 5)) return C('#ffcc4d');
      if (disc(i, j, 20, 18, 13)) return Math.floor(Math.hypot(i - 20, j - 18)) % 3 ? C('#17131e') : C('#2e2838');
      if (Math.abs(i - 20) < 4 && j > 29) return C(i < 19 ? '#ffffff' : '#d4cce0');
      if ([14, 17, 20, 23].some((f) => Math.abs(i - f - 1) < 1.3) && j > 26 && j < 33) return C('#ffffff');
      return shade(BLUE, 0.3 + (((i + j) >> 2) % 2 ? 0.26 : 0) + j * 0.004, i, j);
    });
    // a ticket or two pinned up between them
    b.rect(578, oy + 178, 12, 7, C('#d8b45c'));
    b.rect(579, oy + 179, 10, 1, C('#8a5a24'));
    b.set(583, oy + 177, C('#e04a4a'));
    b.rect(582, oy + 188, 10, 6, C('#c8d4dc'));
    b.set(586, oy + 187, C('#4a8ae0'));
  }

  // --- the floor, and what's on it ---------------------------------------------------------------------------------

  function* floorAndRug(b, oy) {
    const L = light(), cx = W / 2, V = 96; // (V: how high up the boards all run to)
    for (let y = ROOM.foot; y < H; y++) {
      const z = (H - V) / (y - V); // 1 at the bottom of the screen, more further off
      for (let x = 0; x < W; x++) {
        const u = (x - cx) * z, n = Math.floor(u / 34 + 50), f = u / 34 + 50 - n, along = z * 9 + hash1(n) * 7, end = along - Math.floor(along);
        let k = 0.14 + L(x, y) * 0.92 + (hash1(n * 1.3) - 0.5) * 0.14 + (F().noise2(u * 0.28, z * 24 + n * 5, 9) - 0.5) * 0.16;
        if (f < 0.045) k -= 0.26;
        else if (f < 0.09) k += 0.07;
        if (end < 0.03) k -= 0.2;
        if (y < ROOM.foot + 4) k -= 0.16 - (y - ROOM.foot) * 0.04;
        b.set(x, oy + y, shade(BOARD, k, x, y));
      }
      if (y % 26 === 0) yield null;
    }
    // the rug: round, ringed like a record, a fringe along the edge of it nearest you
    const RUG = [ramp('#160c1c', '#2a1834', '#43264e', '#603a68'), ramp('#0c2024', '#153c40', '#235c5c', '#3c807a'), ramp('#3c1c14', '#6c3420', '#a45430', '#d08450'), ramp('#6a5230', '#a08450', '#d0b47c', '#f0dca8')];
    const X = 320, Y = 316, RX = 214, RY = 36;
    for (let y = Y - RY; y <= Math.min(H - 1, Y + RY); y++) for (let x = X - RX; x <= X + RX; x++) {
      const u = (x + 0.5 - X) / RX, v = (y + 0.5 - Y) / RY, r = Math.hypot(u, v);
      if (r > 1) continue;
      const a = Math.atan2(v, u) / TAU + 1, k = 0.3 + L(x, y) * 0.8 + (hash2(x, y) - 0.5) * 0.14;
      let R = RUG[0];
      if (r > 0.95) R = RUG[3];
      else if (r > 0.88) R = RUG[2];
      else if (r > 0.8) R = Math.floor(a * 44) % 2 ? RUG[3] : RUG[1];
      else if (r > 0.75) R = RUG[2];
      else if (r > 0.58) R = Math.abs(((a * 22) % 1) - 0.5) * 2 < 1 - Math.abs(r - 0.665) * 9 ? RUG[2] : RUG[1];
      else if (r > 0.54) R = RUG[3];
      b.set(x, oy + y, shade(R, k, x, y));
    }
    for (let x = X - RX; x <= X + RX; x += 3) {
      const u = (x - X) / RX, y = Y + Math.sqrt(Math.max(0, 1 - u * u)) * RY;
      if (y < H - 1 && Math.abs(u) < 0.985) b.line(x, oy + y, x + u * 3, oy + y + 3, shade(RUG[3], 0.3 + L(x, y) * 0.7, x, 0));
    }
    // wires, from the deck to the speakers, not very tidy
    for (const pts of [[[214, 300], [208, 312], [196, 322], [180, 320]], [[424, 300], [436, 316], [452, 322], [470, 319]], [[232, 312], [150, 338], [90, 316], [60, 236]]]) {
      const s = NT.CastleHall.tools.smooth(pts, 40);
      for (const [x, y] of s) {
        b.set(x, oy + y + 1, BLACK[0]);
        b.set(x, oy + y, BLACK[3]);
      }
    }
  }

  /** What it blocks of the light: a soft dark on the floor under a thing, x to x1, at y. */
  function shadowUnder(b, oy, x, x1, y, h, k = 0.62) {
    const mid = (x + x1) / 2, half = (x1 - x) / 2;
    for (let j = -h; j <= h; j++) for (let i = Math.floor(x); i <= x1; i++) {
      const d = ((i - mid) / half) ** 2 + (j / h) ** 2, c = b.get(i, oy + y + j);
      if (d < 1 && c && bayer(i, j + 64) < (1 - d) * 1.6) b.set(i, oy + y + j, Color.darkenInt(c, 1 - k));
    }
  }

  /** The cabinet the deck's in: the top tilted up toward you, the display along its front. */
  function deck(b, oy) {
    const L = light();
    shadowUnder(b, oy, 200, 440, 316, 9, 0.7);
    // the front and the feet
    for (const x of [226, 402]) {
      boxAt(b, oy, x, 308, 12, 8, BLACK, 0.5);
      b.hline(x, x + 11, oy + 316, BRASS[3]);
    }
    for (let y = 260; y < 309; y++) for (let x = 214; x < 426; x++) {
      const e = y === 260 ? 0.3 : y === 308 ? -0.24 : x === 214 ? 0.1 : x === 425 ? -0.2 : 0;
      const g = (F().noise2(x * 0.045, y * 0.55 + Math.sin(x * 0.03) * 1.6, 23) - 0.5) * 0.36;
      b.set(x, oy + y, shade(WALNUT, 0.2 + L(x, y) * 0.72 + e + g, x, y));
    }
    // the display's glass, let into it, and a grille either side
    const D = ROOM.display;
    b.rect(D.x - 3, oy + D.y - 3, D.w + 6, D.h + 6, BRASS[1]);
    b.hline(D.x - 3, D.x + D.w + 2, oy + D.y - 3, BRASS[4]);
    b.vline(D.x - 3, oy + D.y - 3, oy + D.y + D.h + 2, BRASS[3]);
    b.rect(D.x - 1, oy + D.y - 1, D.w + 2, D.h + 2, C('#050409'));
    b.rect(D.x, oy + D.y, D.w, D.h, C('#0c0a14'));
    // the top: a dark plate, leaning back from you
    for (let y = 203; y < 260; y++) {
      const k = (y - 203) / 57, x0 = Math.round(228 - k * 14), x1 = Math.round(412 + k * 14);
      for (let x = x0; x < x1; x++) {
        const rim = x < x0 + 3 || x >= x1 - 3 || y < 205 || y > 257, brushed = (hash2(Math.floor(x / 9), y) - 0.5) * 0.07;
        b.set(x, oy + y, rim ? shade(WALNUT, 0.34 + L(x, y) * 0.8 + (y < 205 || x < x0 + 1 ? 0.2 : 0), x, y) : shade(BLACK, 0.34 + k * 0.1 + L(x, y) * 0.24 + brushed, x, y));
      }
    }
    // the platter, its strobe dots, the slip of felt on it
    const { x: X, y: Y, rx, ry, pivot } = ROOM.deck;
    b.ellipse(X, oy + Y + 3, rx + 5, ry + 4, BLACK[0]);
    for (let k = 3; k >= 0; k--) b.ellipse(X, oy + Y + k, rx + 3, ry + 2.4, k ? STEEL[k === 3 ? 1 : 2] : STEEL[4]);
    for (let i = 0; i < 90; i++) {
      const a = (i / 90) * Math.PI;
      if (i % 2) b.set(X + Math.cos(a) * (rx + 2.4), oy + Y + 2 + Math.sin(a) * (ry + 2), STEEL[1]);
    }
    b.ellipse(X, oy + Y, rx + 0.6, ry + 0.6, STEEL[1]);
    for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) {
      const r = Math.hypot((x + 0.5) / rx, (y + 0.5) / ry);
      if (r < 1) b.set(X + x, oy + Y + y, shade(ramp('#160e1e', '#261a34', '#3a2a4c'), 0.5 + (Math.abs(r - 0.62) < 0.03 ? 0.4 : 0) + (hash2(x, y) - 0.5) * 0.3, x, y));
    }
    b.rect(X - 1, oy + Y - 1, 2, 2, STEEL[5]);
    // where the arm lives: its base, and the rest for it
    const [px, py] = pivot;
    b.ellipse(px, oy + py + 1, 9, 5.6, BLACK[0]);
    b.ellipse(px, oy + py, 8, 4.8, STEEL[2]);
    b.ellipse(px, oy + py - 1, 6.4, 3.6, STEEL[3]);
    b.rect(355, oy + 246, 2, 7, STEEL[2]);
    b.rect(353, oy + 245, 6, 2, STEEL[3]);
    // the speed, the start button
    b.ellipse(232, oy + 250, 4.6, 3, STEEL[1]);
    b.ellipse(232, oy + 249, 3.8, 2.4, STEEL[4]);
    b.rect(240, oy + 251, 2, 2, C('#ff5a4a'));
    // the mixer: the needles' faces, knobs, the holes for the lamps
    for (const [x, y] of ROOM.needles) {
      b.rect(x - 2, oy + y - 2, 28, 20, BLACK[0]);
      b.hline(x - 2, x + 25, oy + y - 2, BLACK[4]);
      for (let j = 0; j < 16; j++) for (let i = 0; i < 24; i++) b.set(x + i, oy + y + j, shade(PAPER, 0.96 - Math.hypot(i - 12, j - 15) * 0.02, i, j));
      for (let a = -1; a <= 1.001; a += 0.05) b.set(x + 12 + Math.sin(a * 0.86) * 12.5, oy + y + 16 - Math.cos(a * 0.86) * 12.5, a > 0.45 ? C('#d8383c') : C('#3a2c30'));
      for (let a = -1; a <= 1.001; a += 0.25) b.set(x + 12 + Math.sin(a * 0.86) * 14.4, oy + y + 16 - Math.cos(a * 0.86) * 14.4, a > 0.45 ? C('#d8383c') : C('#3a2c30'));
      b.rect(x + 10, oy + y + 14, 4, 2, BLACK[1]);
    }
    for (let i = 0; i < 5; i++) {
      const x = 366 + i * 12, y = oy + 235;
      b.ellipse(x, y + 1, 4.2, 3.4, BLACK[0]);
      b.ellipse(x, y, 3.6, 2.8, i === 2 ? BRASS[3] : STEEL[2]);
      b.ellipse(x, y - 0.6, 2.4, 1.8, i === 2 ? BRASS[5] : STEEL[4]);
      b.line(x, y - 1, x + [-1, 1, 0, 2, -2][i], y - 3, BLACK[0]);
    }
    const [lx, ly] = ROOM.lamps;
    b.rect(lx - 2, oy + ly - 2, 60, 13, BLACK[0]);
    for (let i = 0; i < 14; i++) for (let k = 0; k < 4; k++) b.rect(lx + i * 4, oy + ly + k * 2, 3, 1, BLACK[2]);
  }

  /** A speaker's cabinet (its cones are their own: woofer(), tweeter()). */
  function speaker(b, oy, X, Y) {
    const { w, h, woofer: [wx, wy, wr], tweeter: [tx, ty, tr] } = SPEAKER, L = light();
    shadowUnder(b, oy, X - 12, X + w + 12, Y + h + 1, 8, 0.7);
    for (const x of [X + 4, X + w - 12]) b.rect(x, oy + Y + h, 8, 3, BLACK[0]);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const edge = x < 4 || x >= w - 4 || y < 4 || y >= h - 4, lx = X + x, l = L(lx, Y + y);
      const g = (F().noise2((X + x) * 0.5, y * 0.06 + Math.sin(x * 0.2), 51) - 0.5) * 0.3;
      if (edge) b.set(lx, oy + Y + y, shade(WALNUT, 0.24 + l * 0.8 + g + (y === 0 || x === 0 ? 0.24 : 0) - (y === h - 1 || x === w - 1 ? 0.24 : 0), lx, y));
      else b.set(lx, oy + Y + y, shade(BLACK, 0.2 + l * 0.34 + (hash2(lx, y) - 0.5) * 0.12 - (y === 4 || x === 4 ? 0.2 : 0), lx, y));
    }
    // a ring round each hole, screwed down; the port, the name on it
    for (const [x, y, r] of [[wx, wy, wr], [tx, ty, tr]]) {
      b.ellipse(X + x, oy + Y + y, r + 3, r + 3, BLACK[0]);
      b.ellipse(X + x, oy + Y + y, r + 2.4, r + 2.4, STEEL[2]);
      b.ellipse(X + x + 0.5, oy + Y + y + 0.5, r + 1.6, r + 1.6, STEEL[1]);
      b.ellipse(X + x, oy + Y + y, r + 0.6, r + 0.6, BLACK[0]);
      for (let k = 0; k < 6; k++) b.set(X + x + Math.cos((k / 6) * TAU + 0.5) * (r + 2), oy + Y + y + Math.sin((k / 6) * TAU + 0.5) * (r + 2), STEEL[5]);
    }
    for (const x of [10, w - 11]) b.ellipse(X + x, oy + Y + h - 12, 4, 4, BLACK[0]);
    b.rect(X + w / 2 - 8, oy + Y + 45, 16, 3, BRASS[3]);
    b.hline(X + w / 2 - 8, X + w / 2 + 7, oy + Y + 45, BRASS[5]);
  }

  /** The crate up close on the left: whatever doesn't fit on the shelf. And a plant that's doing its best. */
  function crate(b, oy) {
    const X = 22, Y = 292, w = 98, h = 58;
    shadowUnder(b, oy, X - 12, X + w + 14, Y + h - 1, 9, 0.7);
    // the sleeves in it, one behind another, the tops of them showing
    for (let k = 8; k >= 0; k--) {
      const c = Color.ramp(SPINES[(k * 4 + 2) % SPINES.length], 3, 1, 0.09).map(C), y = Y - 32 + (8 - k) * 2.3, x = X + 7 + Math.round((hash1(k * 3) - 0.5) * 5), ww = w - 14 - Math.round(k * 0.7);
      for (let j = 0; j < 36; j++) for (let i = 0; i < ww; i++) b.set(x + i, oy + y + j, shade(c, 0.62 + (j === 0 ? 0.36 : 0) - (i > ww - 3 ? 0.2 : 0) - k * 0.03, x + i, j));
      if (k === 0) { // (the front one: a sleeve with half a face looking over the edge of the crate)
        for (let j = 1; j < 32; j++) for (let i = 1; i < ww - 1; i++) b.set(x + i, oy + y + j, shade(ramp('#1f4e58', '#2f7a7c', '#58b0a0'), 0.5 + (Math.floor((i + j) / 6) % 2 ? 0.3 : 0), i, j));
        const fx = Math.round(x + ww / 2), fy = Math.round(oy + y + 18);
        b.ellipse(fx, fy, 17.6, 15.6, C('#1b1420'));
        b.ellipse(fx, fy, 16, 14, C('#ffffff'));
        b.rect(fx - 9, fy - 7, 4, 4, C('#1b1420'));
        b.rect(fx + 5, fy - 7, 4, 4, C('#1b1420'));
      }
    }
    // the crate: slats, corner posts, nails, somebody's stencil on it
    for (let r = 0; r < 3; r++) {
      const y = Y + 3 + r * 19;
      for (let j = 0; j < 16; j++) for (let i = 0; i < w; i++) {
        const g = (F().noise2((X + i) * 0.06, (y + j) * 0.8, 61 + r) - 0.5) * 0.36;
        b.set(X + i, oy + y + j, shade(BOARD, 0.6 + g + (j === 0 ? 0.26 : j === 15 ? -0.28 : 0) - Math.abs(i - 60) * 0.0016, X + i, j));
      }
      if (r < 2) for (let i = 0; i < w; i++) b.rect(X + i, oy + y + 16, 1, 3, BLACK[0]);
    }
    for (const x of [X - 1, X + w - 9]) for (let j = 0; j < h + 2; j++) for (let i = 0; i < 10; i++) b.set(x + i, oy + Y + j, shade(BOARD, 0.66 + (i === 0 || j === 0 ? 0.2 : i === 9 ? -0.3 : 0) + (hash2(i, (j / 7) | 0) - 0.5) * 0.12, x + i, j));
    for (const x of [X + 3, X + w - 5]) for (const y of [Y + 10, Y + 29, Y + 48]) {
      b.set(x, oy + y, STEEL[4]);
      b.set(x + 1, oy + y + 1, BLACK[0]);
    }
    // the plant, at the edge: big leaves, cut the way that kind are
    b.poly([[-14, oy + 316], [16, oy + 316], [11, oy + 352], [-10, oy + 352]], C('#6a3a34'));
    b.rect(-14, oy + 312, 32, 6, C('#8e5444'));
    b.hline(-14, 17, oy + 312, C('#b87a60'));
    for (const [x0, y0, x1, y1, s] of [[2, 312, -2, 246, 15], [4, 312, 22, 262, 14], [0, 312, 34, 288, 13], [2, 312, 8, 226, 12]]) {
      b.line(x0, oy + y0, x1, oy + y1, LEAF[2]);
      b.line(x0 + 1, oy + y0, x1 + 1, oy + y1, LEAF[1]);
      const a = Math.atan2(y1 - y0, x1 - x0) * 0.5 + 0.35;
      for (let v = -s; v <= s; v++) for (let u = -s; u <= s; u++) {
        const p = (u * Math.cos(a) + v * Math.sin(a)) / s, q = (v * Math.cos(a) - u * Math.sin(a)) / (s * 0.72), d = Math.abs(q);
        if (p < -0.9 || d > Math.sqrt(Math.max(0, 1 - p * p)) * (1.1 - p * 0.35)) continue;
        if (d > 0.42 && Math.sin(p * 13) > 0.62) continue; // (the cuts in from its edge)
        b.set(x1 + u, oy + y1 + v, shade(LEAF, 0.5 - q * 0.24 + (d < 0.06 ? 0.3 : 0) + (hash2(x1 + u, v) - 0.5) * 0.1 - Math.max(0, y1 - 270) * 0.004, x1 + u, v));
      }
    }
  }

  // --- all of it ---------------------------------------------------------------------------------------------------

  let room = null, building = null;
  function* paint() {
    const oy = ROOM.cap, b = new PixelBuffer(W, H + oy), text = [];
    light();
    yield null;
    overhead(b);
    yield null;
    yield* bricks(b, oy);
    ceiling(b, oy);
    yield null;
    slats(b, oy);
    wires(b, oy);
    yield null;
    neonGlass(b, oy);
    yield null;
    shelf(b, oy);
    yield null;
    windowWall(b, oy);
    posters(b, oy, text);
    yield null;
    yield* floorAndRug(b, oy);
    for (const s of ROOM.speakers) speaker(b, oy, s.x, s.y);
    yield null;
    deck(b, oy);
    yield null;
    crate(b, oy);
    yield null;
    const c = b.toCanvas(), ctx = c.getContext('2d');
    for (const t of text) NT.Fonts.small.draw(ctx, t.s, t.x, t.y, { color: t.c, align: 'center' });
    room = c;
  }

  /** Paint it, a bit each step (nothing to do the second time). */
  function* build() {
    if (room) return;
    if (!building) building = paint();
    while (!building.next().done) yield null;
  }

  /** The room, all of what doesn't move (its first ROOM.cap rows are above the screen). */
  function art() {
    if (!room) for (const _ of build()); // eslint-disable-line no-unused-vars, no-empty
    return room;
  }

  NT.RecordRoomArt = { ROOM, SPEAKER, build, art, neon, ramps: { BLACK, BRASS, STEEL, WALNUT, PAPER, LEAF }, kept, shade };
})(window.NT);
