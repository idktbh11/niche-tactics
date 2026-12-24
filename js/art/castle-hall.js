/*
 * The castle's hall, drawn in code (js/game/play/castle.js shows it, and has the parts of it that move). The kingdom's
 * rich, and this is where you can tell: a long marble hall, a door at each end of it, HALL.bay px between one pillar and
 * the next.
 *
 *   up above     a vault, dark blue-green with gold stars on it: ribs springing off the top of every pillar like the
 *                boughs of a tree, a gold boss where they meet
 *   the pillars  clustered marble, a crown of gold leaves on each
 *   the bays     between the pillars, a different one each time (BAYS): the door in; a great stained-glass window (the
 *                golden tree; the white stag; the moon over the castle - each throws its colours down across the floor),
 *                green curtains tied back either side of it and a seat under it; the fireplace, a king over it, a chair
 *                either side; a tapestry of a hunt over a long table; the books, and a tall clock; the door out. The ones
 *                without a window have a round one up top, a gallery along under it, a gilt frieze, portraits
 *   along it     green marble panels to the height of your waist; the floor, polished, cream and green, everything up
 *                the wall shining in it; a red carpet the length of it, gold leaves down the middle
 *
 * NT.CastleHall: HALL (where everything is), art() (all of that), and what stands about in it or moves: armour(),
 * tree(), urn(k), chair(), bust(k), candles() (a candelabra), sconce(), chandelier(), near(kind) (close up, along the
 * bottom), flame(f), fire(f), pendulum(f), shaft(i) (the light down from window i). tools: what the rest of the castle's
 * painted with (js/art/castle-grounds.js, js/art/castle-view.js)
 *
 * Everything's made once and kept.
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer, Utils } = NT;
  const C = (h) => Color.toInt(h);
  const { clamp, TAU, hash2 } = Utils;
  const bayer = PixelBuffer.bayer;
  const H = NT.Config.height;
  const GA = () => NT.GateArt, FA = () => NT.ForestArt;
  const ramp = (...a) => a.map(C);
  const cache = new Map();
  const kept = (name, fn) => {
    let c = cache.get(name);
    if (!c) cache.set(name, (c = fn()));
    return c;
  };

  // where it all is: the floor you walk on, the foot of the wall behind it, a bay's width, the doors
  const HALL = { w: 1280, floor: 300, wall: 288, bay: 160, inDoor: 80, outDoor: 1200 };
  const BAYS = ['in', 'window', 'fire', 'window', 'tapestry', 'window', 'books', 'out'];
  const mid = (i) => i * HALL.bay + HALL.bay / 2;
  HALL.windows = [mid(1), mid(3), mid(5)];
  HALL.fire = mid(2);
  HALL.table = mid(4);
  HALL.clock = mid(6) + 53;
  HALL.pillars = Array.from({ length: 9 }, (_, i) => i * HALL.bay);
  const { w: W, wall: WB, bay: BW } = HALL;

  // dark to light
  const CREAM = ramp('#2f342f', '#4d554c', '#707868', '#969d86', '#bcc0a6', '#dddbc2', '#f4efda', '#fffdf0');
  const VERD = ramp('#05120f', '#0b241e', '#133a30', '#1d5142', '#2d6c55', '#45906f', '#7ab994', '#c0e4c6');
  const GOLD = ramp('#3a2508', '#684410', '#9c701d', '#cc9a36', '#eccb68', '#fbeaa4', '#fffbe4');
  const VAULT = ramp('#06151c', '#0a2430', '#10363f', '#184a50', '#246262', '#3a807a');
  const WINE = ramp('#1f060d', '#3c0c1a', '#5e1626', '#842334', '#a83a44', '#ca6458', '#eaa088');
  const VELVET = ramp('#071a13', '#0e3022', '#174a33', '#236646', '#38865c', '#62ae7c');
  const OAK = ramp('#140b07', '#28160d', '#402515', '#5c3820', '#7c4f30', '#a06e46', '#c69660');
  const STEEL = ramp('#12151d', '#262c39', '#3f4859', '#5f6b80', '#8794a8', '#b5c0cf', '#e2e9f1', '#ffffff');
  const PAPER = ramp('#6a5a40', '#a08c64', '#cdbb8e', '#efe2bc');
  const LEAF = ramp('#0c2a1c', '#174428', '#266338', '#3d8646', '#62aa52', '#98cc68');
  const IRON = ramp('#0b0d11', '#191d24', '#2d333d', '#4a525e', '#78828e');
  const LEAD = C('#14161c');

  function shade(r, L, x, y) {
    const t = clamp(L, 0, 1) * (r.length - 1);
    let k = Math.floor(t);
    if (t - k > bayer(x, y)) k++;
    return r[Math.min(r.length - 1, k)];
  }

  /** Two packed colours, mixed. */
  const mix = (a, b, k) => {
    const f = (s) => Math.round(((a >>> s) & 255) + (((b >>> s) & 255) - ((a >>> s) & 255)) * k);
    return ((255 << 24) | (f(16) << 16) | (f(8) << 8) | f(0)) >>> 0;
  };

  /** A colour with light of another colour thrown on it. */
  const lit = (a, g, k) => {
    const f = (s) => {
      const v = (a >>> s) & 255;
      return Math.min(255, Math.round(v + ((g >>> s) & 255) * k * (0.35 + (0.65 * (255 - v)) / 255)));
    };
    return ((255 << 24) | (f(16) << 16) | (f(8) << 8) | f(0)) >>> 0;
  };

  /** How far down from its point a pointed arch is, u px across from the middle (hw: half its width, rise: how tall, o: how sharp). */
  function pointed(u, hw, rise, o = hw * 0.4) {
    const n = Math.sqrt(1 - (o / (hw + o)) ** 2), a = Math.min(1, (Math.abs(u) + o) / (hw + o));
    return rise * (1 - Math.sqrt(Math.max(0, 1 - a * a)) / n);
  }

  /** A smooth line through points, as so many points along it. */
  function smooth(pts, res = 14) {
    const out = [], n = pts.length, at = (i) => pts[clamp(i, 0, n - 1)];
    for (let i = 0; i < n - 1; i++) {
      const [p, a, b, q] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      for (let k = 0; k < res; k++) {
        const t = k / res, t2 = t * t, t3 = t2 * t;
        out.push([0, 1].map((j) => 0.5 * (2 * a[j] + (b[j] - p[j]) * t + (2 * p[j] - 5 * a[j] + 4 * b[j] - q[j]) * t2 + (3 * a[j] - p[j] - 3 * b[j] + q[j]) * t3)));
      }
    }
    out.push(pts[n - 1]);
    return out;
  }

  /** A band along a line, half px either side of it: fn(s (across it, -half to half), x, y) says what colour. */
  function ribbon(b, pts, half, fn) {
    const s = smooth(pts);
    for (let i = 0; i < s.length - 1; i++) {
      const [x0, y0] = s[i], [x1, y1] = s[i + 1], l = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / l, ny = (x1 - x0) / l;
      for (let d = 0; d <= l; d += 0.5) for (let c = -half; c <= half; c += 0.5) {
        const x = Math.round(x0 + ((x1 - x0) * d) / l + nx * c), y = Math.round(y0 + ((y1 - y0) * d) / l + ny * c), col = fn(c, x, y);
        if (col) b.set(x, y, col);
      }
    }
  }

  // --- the light in it ------------------------------------------------------------------------------------

  // what lights the walls: the windows, the fire, the candles on the pillars, the chandeliers ([x, y, how far, how much])
  const LIGHTS = [];
  for (const x of HALL.windows) LIGHTS.push([x, 130, 74, 0.2], [x - 24, 300, 60, 0.14]);
  LIGHTS.push([HALL.fire, 268, 78, 0.34]);
  for (const x of HALL.pillars) LIGHTS.push([x, 168, 44, 0.16]);
  for (const x of [mid(2), mid(4), mid(6)]) LIGHTS.push([x, 74, 84, 0.24]);
  LIGHTS.push([mid(7), 210, 60, 0.14], [mid(0), 210, 60, 0.12]);
  let lum = null;
  function light() {
    if (!lum) {
      lum = NT.FilmKit.coarse(W, H, 6, (x, y) => {
        let l = -0.17 - Math.max(0, 60 - y) * 0.0016;
        for (const [lx, ly, r, k] of LIGHTS) {
          const d = ((x - lx) ** 2 + (y - ly) ** 2) / (r * r);
          if (d < 7) l += k * Math.exp(-d);
        }
        return l;
      });
    }
    return lum;
  }

  // --- stained glass ----------------------------------------------------------------------------------------

  const GLASS = { w: 78, h: 190 }; // (a window's glass: its middle at x 39, its point at the top)
  // what's in it, each a few shades of glass (a different one from pane to pane)
  const PANES = [
    null,
    ramp('#bfe8c8', '#d8f2c4', '#f2f4bc', '#a8dccc', '#e4f6dc'), // 1 the light behind it
    ramp('#ffe27a', '#ffd04a', '#fff0a8', '#ffba3a'), // 2 gold
    ramp('#2c9a5a', '#1f7c4a', '#46b468', '#6ccc70', '#188058'), // 3 leaves
    ramp('#c07a2c', '#a2601e', '#d8983e'), // 4 bark
    ramp('#4aa8d8', '#6cc4e8', '#2f86c0', '#8cd8f0'), // 5 water
    ramp('#e0506a', '#f07a7a', '#c8385a', '#ff9a86'), // 6 rose
    ramp('#ffffff', '#f0f8ff', '#dcecf8'), // 7 white
    ramp('#2a4a9c', '#3a62b8', '#20387e', '#4a7ad0', '#2c56a8'), // 8 night
    ramp('#6a4ab8', '#8a66d0', '#5638a0'), // 9 violet
    ramp('#1c6a48', '#24805a', '#145038'), // 10 far trees
  ];

  /** The picture in window k, as which pane is where (0: none). */
  function glassIds(k) {
    const { w, h } = GLASS, b = new PixelBuffer(w, h), cx = 39, rng = new Utils.Random(77 + k * 13);
    const back = k === 0 ? 1 : 8;
    b.rect(0, 0, w, h, back);
    const line = (pts, r0, r1, id) => {
      const s = smooth(pts);
      s.forEach(([x, y], i) => b.ellipse(x, y, r0 + (r1 - r0) * (i / s.length), r0 + (r1 - r0) * (i / s.length), id));
    };
    if (k === 0) {
      // the golden tree, the sun behind it, a river at its foot
      for (let a = 0; a < 16; a++) if (a % 2) b.poly([[cx, 78], [cx + Math.cos((a / 16) * TAU) * 90, 78 + Math.sin((a / 16) * TAU) * 90], [cx + Math.cos(((a + 0.8) / 16) * TAU) * 90, 78 + Math.sin(((a + 0.8) / 16) * TAU) * 90]], 2);
      b.ellipse(cx, 78, 24, 24, 6);
      b.ellipse(cx, 78, 20, 20, 2);
      for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) {
        if (y > 160 + Math.sin(x * 0.09) * 5) b.set(x, y, 3);
        if (y > 171 + Math.sin(x * 0.12 + 2) * 3) b.set(x, y, 5);
      }
      line([[cx, 176], [cx - 1, 150], [cx + 1, 120], [cx, 92]], 5.5, 3, 4);
      for (const s of [-1, 1]) {
        line([[cx, 126], [cx + s * 10, 112], [cx + s * 22, 106], [cx + s * 31, 94]], 2.6, 1.4, 4);
        line([[cx, 106], [cx + s * 8, 90], [cx + s * 18, 80], [cx + s * 22, 66]], 2.4, 1.3, 4);
        line([[cx + s * 2, 172], [cx + s * 10, 178], [cx + s * 20, 180]], 2.6, 1.2, 4);
      }
      for (const [x, y, r] of [[8, 92, 9], [18, 72, 9], [cx - 12, 56, 9], [cx, 46, 10], [cx + 12, 56, 9], [60, 72, 9], [70, 92, 9], [20, 104, 6], [58, 104, 6], [28, 84, 5], [50, 84, 5]]) b.ellipse(x, y, r, r * 0.86, 3);
      for (let i = 0; i < 16; i++) b.ellipse(rng.int(6, w - 6), rng.int(44, 104), 1.8, 1.8, i % 3 ? 2 : 6);
    } else if (k === 1) {
      // the white stag, the moon behind its head, trees either side
      b.ellipse(cx, 72, 27, 27, 9);
      b.ellipse(cx, 72, 21, 21, 2);
      b.ellipse(cx, 72, 16, 16, 8);
      for (const [x, y, r] of [[4, 88, 14], [12, 122, 12], [74, 96, 14], [68, 130, 12], [2, 150, 12], [77, 156, 12]]) b.poly([[x, y - r * 2.6], [x + r, y + r], [x - r, y + r]], 10);
      for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) if (y > 162 + Math.sin(x * 0.08 + 1) * 4) b.set(x, y, 3);
      b.ellipse(cx - 12, 134, 17, 8.6, 7);
      b.ellipse(cx + 1, 128, 8, 9, 7);
      b.poly([[cx - 6, 126], [cx - 3, 100], [cx + 5, 100], [cx + 8, 132]], 7);
      b.ellipse(cx + 3, 98, 7.4, 4.8, 7);
      b.ellipse(cx - 6, 94, 4, 2, 7);
      b.ellipse(cx + 3, 97, 1.2, 1.2, 4);
      for (const [x, d] of [[-26, -3], [-19, 2], [-2, -1], [5, 5]]) line([[cx + x, 136], [cx + x + d * 0.6, 151], [cx + x + d, 168]], 2.6, 1.4, 7);
      for (const s of [-1, 1]) {
        line([[cx - 1, 93], [cx - 1 + s * 6, 80], [cx + s * 7, 64]], 1.6, 0.9, 2);
        line([[cx - 1 + s * 5, 83], [cx + s * 10, 76]], 1.3, 0.8, 2);
        line([[cx + s * 6, 73], [cx - 1 + s * 1.6, 68]], 1.2, 0.8, 2);
      }
      for (let i = 0; i < 15; i++) b.ellipse(rng.int(3, w - 3), rng.int(168, 186), 2, 1.8, [6, 2, 7, 9][i % 4]);
      for (let i = 0; i < 9; i++) b.ellipse(rng.int(4, w - 4), rng.int(28, 60), 1.4, 1.4, 7);
    } else {
      // the moon over the castle, a swan on the lake in front of it
      b.ellipse(cx - 4, 52, 19, 19, 2);
      b.ellipse(cx + 5, 47, 17, 17, 8);
      for (let i = 0; i < 16; i++) b.ellipse(rng.int(4, w - 4), rng.int(26, 104), i % 3 ? 1.2 : 2, i % 3 ? 1.2 : 2, i % 3 ? 7 : 2);
      for (const [x, y, hw] of [[14, 118, 6], [27, 100, 6], [cx, 84, 8], [52, 104, 6], [64, 122, 6]]) {
        b.rect(x - hw, y, hw * 2, 60, 7);
        b.poly([[x, y - hw * 2.8], [x + hw + 2, y + 1], [x - hw - 2, y + 1]], 3);
        for (let q = y + 8; q < 140; q += 12) b.ellipse(x, q, 1.6, 2.6, 2);
      }
      b.rect(8, 132, 62, 18, 7);
      b.ellipse(cx, 146, 6, 9, 4);
      for (let x = 0; x < w; x++) for (let y = 146; y < h; y++) if (y > 148 + Math.sin(x * 0.1) * 2) b.set(x, y, 5);
      b.ellipse(cx + 3, 170, 9, 5, 7);
      b.poly([[cx + 4, 168], [cx + 13, 160], [cx + 11, 172]], 7);
      line([[cx - 4, 169], [cx - 7, 161], [cx - 3, 154], [cx - 6, 151]], 2.2, 1.6, 7);
      b.ellipse(cx - 8.6, 152, 1.8, 1.2, 6);
      for (const [x, y] of [[8, 178], [20, 183], [66, 180], [56, 185], [32, 186]]) {
        b.ellipse(x, y, 6, 2.2, 3);
        b.ellipse(x, y - 2, 2.4, 2, 6);
      }
    }
    return b;
  }

  /** Window k's glass, painted: every pane its own shade, lead between them, the sun behind it. */
  function glassArt(k) {
    const { w, h } = GLASS, ids = glassIds(k), b = new PixelBuffer(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const id = ids.get(x, y), p = x + y * 0.8 + 400, q = x - y * 0.8 + 400, S = 10;
      const cell = Math.floor(p / S) * 57 + Math.floor(q / S), r = PANES[id];
      let c = r[Math.floor(hash2(cell, id + k * 7) * r.length)];
      const glow = 1 - Math.hypot((x - 39) / 60, (y - 74) / 110);
      c = mix(c, C('#ffffff'), clamp(glow * 0.34 + (bayer(x, y) - 0.5) * 0.08, 0, 0.4));
      if (ids.get(x + 1, y) !== id || ids.get(x, y + 1) !== id) c = x < w - 1 && y < h - 1 ? LEAD : c;
      else if (p % S < 1 || q % S < 1) c = mix(c, LEAD, 0.42);
      b.set(x, y, c);
    }
    return b;
  }

  // --- small things painted onto the wall --------------------------------------------------------------------

  /** A gilt frame round a box (its inside: x0, y0, w, h), t px thick; a leaf on each corner. */
  function frame(b, x0, y0, w, h, t = 4) {
    for (let y = y0 - t; y < y0 + h + t; y++) for (let x = x0 - t; x < x0 + w + t; x++) {
      const d = Math.min(x - (x0 - t), y - (y0 - t), x0 + w + t - 1 - x, y0 + h + t - 1 - y);
      if (d >= t) continue;
      const up = Math.min(x - (x0 - t), y - (y0 - t)) === d;
      b.set(x, y, GOLD[d === 0 ? 1 : d === t - 1 ? (up ? 1 : 5) : up ? 5 - (d % 2) : 3 - (d % 2)]);
    }
    for (const [x, y, dx, dy] of [[x0 - t, y0 - t, -1, -1], [x0 + w + t - 1, y0 - t, 1, -1], [x0 - t, y0 + h + t - 1, -1, 1], [x0 + w + t - 1, y0 + h + t - 1, 1, 1]]) GA().leaf(b, x - dx * 2, y - dy * 2, dx, dy, 6, GOLD, 0.4);
    for (let x = x0 - t; x < x0 + w + t; x++) b.set(x, y0 + h + t, CREAM[1]); // (its shadow)
  }

  // whoever it is: skin, hair, what they've on, what's behind them, what's on their head, a beard
  const SITTERS = [
    { skin: '#e8c4a0', hair: '#dfe2ea', robe: '#2a5c3c', trim: '#f0ead8', back: '#3a2c1c', crown: 'tall', beard: true },
    { skin: '#f0cca8', hair: '#a8482a', robe: '#7a2438', trim: '#e8c860', back: '#22343a', crown: 'thin' },
    { skin: '#9a6844', hair: '#241a18', robe: '#2c3e70', trim: '#d8d2c0', back: '#40301e', crown: 'thin' },
    { skin: '#e4bc94', hair: '#8a8f9a', robe: '#4a3a5c', trim: '#c8a848', back: '#26301e', crown: null, beard: true },
    { skin: '#f2d0ac', hair: '#e0b04a', robe: '#e6e0d0', trim: '#c89a3a', back: '#1f3428', crown: 'flowers' },
    { skin: '#c8966a', hair: '#4a2c1a', robe: '#5a6474', trim: '#d0a040', back: '#3c2420', crown: null },
  ];

  /** Somebody's portrait (k), in a box: dark behind them, one side of their face in the light. */
  function sitter(b, x0, y0, w, h, k) {
    const P = SITTERS[k % SITTERS.length], cx = x0 + w / 2, s = Math.min(w / 30, h / 38), R = (c, d = 0.5) => ramp(Color.mix(c, '#0a0608', d + 0.2), Color.mix(c, '#0a0608', d * 0.5), c, Color.mix(c, '#fff4d8', 0.3));
    const back = R(P.back), skin = R(P.skin, 0.42), hair = R(P.hair), robe = R(P.robe), trim = R(P.trim);
    const inBox = (x, y) => x >= x0 && x < x0 + w && y >= y0 && y < y0 + h;
    const put = (x, y, c) => inBox(x, y) && b.set(x, y, c);
    const oval = (ox, oy, rx, ry, r, lift = 0) => {
      for (let y = Math.floor(oy - ry); y <= oy + ry; y++) for (let x = Math.floor(ox - rx); x <= ox + rx; x++) {
        const u = (x + 0.5 - ox) / rx, v = (y + 0.5 - oy) / ry;
        if (u * u + v * v <= 1) put(x, y, shade(r, 0.52 + u * 0.42 - v * 0.2 + lift, x, y));
      }
    };
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) b.set(x, y, shade(back, 0.2 + ((x - x0) / w) * 0.4 + (1 - (y - y0) / h) * 0.25, x, y));
    const hy = y0 + h * 0.4, rx = 6.2 * s, ry = 7.6 * s;
    if (!P.beard || P.hair === '#dfe2ea') oval(cx, hy + 3 * s, rx * 1.55, ry * 1.5, hair, -0.18); // (long, down behind the shoulders)
    for (let y = Math.floor(hy + ry * 0.9); y < y0 + h; y++) { // the shoulders, and what's round them
      const t = (y - hy - ry * 0.9) / (y0 + h - hy - ry * 0.9), half = (4 + 12 * Math.pow(t, 0.45)) * s;
      for (let x = Math.floor(cx - half); x <= cx + half; x++) {
        const u = (x - cx) / half, r = Math.abs(u) < 0.22 - t * 0.1 || Math.abs(Math.abs(u) - 0.62) < 0.07 ? trim : robe;
        put(x, y, shade(r, 0.5 + u * 0.35 - t * 0.2, x, y));
      }
    }
    for (const e of [-1, 1]) for (let i = 0; i < 4 * s; i++) put(Math.round(cx + e * (rx + i * 0.8)), Math.round(hy - i * 0.7), skin[e > 0 ? 2 : 1]); // (the ears: they're elves)
    oval(cx, hy, rx, ry, skin);
    if (P.beard) oval(cx, hy + ry * 0.72, rx * 0.7, ry * 0.62, hair, 0.05);
    for (let y = Math.floor(hy - ry - 2 * s); y < hy - ry * 0.35; y++) for (let x = Math.floor(cx - rx - s); x <= cx + rx + s; x++) { // hair over the top of it
      const u = (x + 0.5 - cx) / (rx + s), v = (y + 0.5 - hy) / (ry + 2 * s);
      if (u * u + v * v <= 1 && v < -0.36 - Math.abs(u) * 0.1 + u * u * 0.5) put(x, y, shade(hair, 0.55 + u * 0.35, x, y));
    }
    const ey = Math.round(hy - 0.4 * s);
    for (const e of [-1, 1]) {
      const ex = Math.round(cx + e * rx * 0.42);
      put(ex, ey, C('#1c1214'));
      if (s > 1.1) put(ex, ey + 1, C('#1c1214'));
      put(ex - 1, ey - Math.round(2 * s), hair[1]);
      put(ex, ey - Math.round(2 * s), hair[1]);
    }
    put(Math.round(cx), Math.round(hy + 2 * s), skin[0]);
    if (!P.beard) for (let x = -1; x <= 1; x++) put(Math.round(cx) + x, Math.round(hy + 4.4 * s), C('#8a3a3a'));
    const ty = Math.round(hy - ry * 0.72);
    if (P.crown === 'tall') for (let i = -3; i <= 3; i++) GA().leaf(b, Math.round(cx + i * 1.9 * s), ty, i * 0.18, -1, (i % 2 ? 4.5 : 7) * s, GOLD, 0.34);
    else if (P.crown === 'thin') for (let x = Math.round(cx - rx * 0.9); x <= cx + rx * 0.9; x++) put(x, ty + Math.round(Math.abs(x - cx) * 0.12), GOLD[(x & 1) + 3]);
    else if (P.crown === 'flowers') for (let i = -3; i <= 3; i++) for (const [dx, dy] of [[0, 0], [1, 0], [0, 1]]) put(Math.round(cx + i * 1.9 * s) + dx, ty + dy + Math.abs(i) % 2, C(['#ffffff', '#f2a2c0', '#ffe27a'][(i + 6) % 3]));
  }

  // --- the bays -------------------------------------------------------------------------------------------------

  /** Folds of a curtain, hung from (x, y) and tied back toward side at ty: green velvet, a gold edge, a tassel. */
  function curtain(b, cx, y0, side, L) {
    const ty = 196, hang = 236;
    for (let y = y0; y < hang; y++) {
      const t = (y - y0) / (ty - y0), tied = y < ty ? Math.pow(t, 2.2) : Math.max(0, 1 - ((y - ty) / 40) * 0.7);
      const outer = cx + side * 60, inner = cx + side * (40 + tied * 13);
      const a = Math.min(outer, inner), z = Math.max(outer, inner);
      for (let x = Math.round(a); x <= z; x++) {
        const u = (x - a) / Math.max(1, z - a), fold = Math.sin((u * 3.4 + (side > 0 ? t : -t) * 0.7) * TAU) * 0.22;
        const edge = side > 0 ? x - a < 1.5 : z - x < 1.5;
        b.set(x, y, edge ? GOLD[y % 3 ? 3 : 4] : shade(VELVET, 0.42 + fold + (side < 0 ? u : 1 - u) * 0.24 + L(x, y), x, y));
      }
    }
    for (let x = -7; x <= 7; x++) for (let k = 0; k < 4; k++) b.set(Math.round(cx + side * 56 + x), ty - 2 + k + Math.round(x * side * -0.3), GOLD[k === 0 ? 5 : k === 3 ? 1 : 3]);
    for (let k = 0; k < 12; k++) for (let x = -2; x <= 2; x++) if (Math.abs(x) <= 1 + k * 0.12) b.set(Math.round(cx + side * 62) + x, ty + 3 + k, GOLD[k < 3 ? 4 : (x + k) % 2 ? 2 : 3]);
  }

  /** A great window: a frame of moulded stone, three lights of stained glass, a rose over them; curtains; a seat under it. */
  function windowBay(b, cx, k, L) {
    const top = 34, foot = 226, G = glassArt(k), S = CREAM;
    const inArch = (x, y, hw, dy, rise) => Math.abs(x) <= hw && y >= top + dy + pointed(x, hw, rise);
    for (let y = top - 4; y < foot + 1; y++) for (let x = cx - 48; x <= cx + 48; x++) {
      const u = x + 0.5 - cx;
      if (!inArch(u, y, 46, 0, 62)) continue;
      if (!inArch(u, y, 42, 5, 57)) { // (the moulding round it)
        b.set(x, y, shade(S, 0.86 - (u < 0 ? 0.14 : 0) + L(x, y) * 0.4, x, y));
        continue;
      }
      if (!inArch(u, y, 39, 9, 53)) { // (the splay, in: gold)
        b.set(x, y, shade(GOLD, u < 0 ? 0.42 : 0.74, x, y));
        continue;
      }
      // the stone between the lights
      const rose = Math.hypot(u, y - (top + 38)), lights = [-26, 0, 26];
      let glass = false;
      if (rose < 18) {
        const a = Math.atan2(y - (top + 38), u), petal = Math.abs(((a / TAU) * 8 + 8.5) % 1 - 0.5) * 2;
        glass = rose < 4 || (rose > 5.2 && rose < 16.4 && petal < 0.88);
      }
      for (const lx of lights) {
        const v = y - (lx ? top + 47 : top + 57), d = Math.abs(u - lx);
        if (d <= 11.4 && v >= pointed(u - lx, 11.4, 17) && Math.abs(y - (top + 134)) > 1) glass = true;
      }
      for (const [gx, gy, r] of [[-21.5, 45, 4.4], [21.5, 45, 4.4], [0, 14.5, 3.6], [-13, 58.5, 2.6], [13, 58.5, 2.6]]) if (Math.hypot(u - gx, y - (top + gy)) < r) glass = true;
      b.set(x, y, glass ? G.get(Math.round(u + 38.5), y - top) || LEAD : shade(S, 0.8 - (((x + y) % 5) === 0 ? 0.06 : 0) + (u < 0 ? -0.06 : 0.06), x, y));
    }
    // the sill; the curtains, on a gold rail
    for (let x = cx - 52; x <= cx + 52; x++) for (let y = foot; y < foot + 7; y++) b.set(x, y, shade(S, [0.95, 0.86, 0.72, 0.5, 0.66, 0.4, 0.24][y - foot] + L(x, y) * 0.5, x, y));
    for (const s of [-1, 1]) curtain(b, cx, 92, s, L);
    for (const s of [-1, 1]) {
      for (let x = 38; x <= 64; x++) for (let j = 0; j < 3; j++) b.set(cx + s * x, 89 + j, GOLD[[5, 3, 1][j]]);
      GA().leaf(b, cx + s * 63, 90, s, 0, 7, GOLD, 0.5);
    }
    // the seat: panelled, cushions along it
    for (let y = 250; y < WB; y++) for (let x = cx - 46; x <= cx + 46; x++) {
      const u = (x - cx + 46) % 31, edge = u < 2 || y < 253 || y > 283;
      b.set(x, y, edge ? shade(OAK, 0.72 + L(x, y), x, y) : u === 4 || u === 28 || y === 256 || y === 280 ? GOLD[3] : shade(OAK, 0.44 + L(x, y), x, y));
    }
    for (let i = 0; i < 3; i++) {
      const x0 = cx - 45 + i * 31;
      for (let y = 243; y < 252; y++) for (let x = x0; x < x0 + 29; x++) {
        const u = (x - x0) / 28, v = (y - 243) / 8;
        if ((v < 0.3 && (u < 0.06 || u > 0.94)) || (v > 0.8 && (u < 0.04 || u > 0.96))) continue;
        b.set(x, y, v > 0.82 ? GOLD[2] : shade(VELVET, 0.72 - v * 0.4 + Math.sin(u * Math.PI) * 0.12, x, y));
      }
    }
    for (const [dx, r, lean] of [[-34, WINE, 2], [34, WINE, -2], [22, GOLD, -1]]) for (let y = 0; y < 15; y++) for (let x = -7; x <= 7; x++) {
      const px = x - ((y - 7) * lean) / 8;
      if (Math.abs(px) > 7 - Math.abs(y - 7) * 0.12) continue;
      b.set(cx + dx + x, 230 + y, y === 0 || y === 14 || Math.abs(px) > 6 ? r[1] : shade(r, 0.72 - y * 0.03 + x * 0.02 + ((x + y) % 6 === 0 ? 0.1 : 0), x, y));
    }
  }

  /** A gallery over a bay: little arches, lamplight in behind them, a balustrade; the gilt frieze under it. */
  function gallery(b, cx, L, k) {
    const y0 = 110, y1 = 146, x0 = cx - 66, x1 = cx + 66;
    for (let y = y0; y < y1; y++) for (let x = x0; x <= x1; x++) {
      const i = Math.floor((x - x0) / 22), u = ((x - x0) % 22) + 0.5 - 11, v = y - y0;
      if (Math.abs(u) <= 8.5 && v >= 4 + pointed(u, 8.5, 12)) {
        const lamp = i % 2 ? Math.max(0, 1 - Math.hypot(u, v - 16) / 20) : 0;
        b.set(x, y, shade(v > 22 ? OAK : WINE, 0.1 + lamp * 0.62 + (v / 40) * 0.1, x, y));
      } else b.set(x, y, shade(CREAM, (Math.abs(u) > 9.6 ? 0.84 : 0.66) + (u > 0 ? 0.06 : -0.04) + L(x, y), x, y));
    }
    for (let i = 1; i < 6; i += 2) { // (the lamps in there)
      const lx = x0 + i * 22 + 11;
      for (let y = y0 + 9; y < y0 + 13; y++) b.set(lx, y, IRON[2]);
      for (let y = 0; y < 6; y++) for (let x = -2; x <= 2; x++) if (Math.abs(x) + (y === 0 || y === 5 ? 1 : 0) <= 2) b.set(lx + x, y0 + 13 + y, x === 0 || y === 3 ? C('#fff4cc') : C('#ffce6a'));
    }
    for (let x = x0; x <= x1; x++) { // the balustrade
      const u = (x - x0) % 6;
      for (let y = y1 - 13; y < y1; y++) {
        const v = y - (y1 - 13);
        if (v < 3) b.set(x, y, shade(v === 1 ? GOLD : CREAM, [0.95, 0.7, 0.4][v] + L(x, y) * 0.5, x, y));
        else if (v > 10) b.set(x, y, shade(CREAM, 0.72 - (v - 10) * 0.12 + L(x, y), x, y));
        else if (u < 3 && !(u !== 1 && (v === 4 || v === 9))) b.set(x, y, shade(CREAM, [0.6, 0.92, 0.7][u] + L(x, y), x, y));
      }
    }
    // over it: a round window, leaves carved either side
    const oy = 74, R = 19;
    for (let y = -R - 5; y <= R + 5; y++) for (let x = -R - 5; x <= R + 5; x++) {
      const d = Math.hypot(x, y), a = ((Math.atan2(y, x) / TAU) * 8 + 8.5) % 1, px = cx + x, py = oy + y;
      if (d > R + 4.6) continue;
      if (d > R) b.set(px, py, d > R + 3.4 ? shade(CREAM, x + y > 0 ? 0.34 : 0.98, px, py) : d > R + 1.4 ? shade(CREAM, 0.84 + (x + y) * 0.004, px, py) : shade(GOLD, x + y > 0 ? 0.8 : 0.4, px, py));
      else if (d < 4) b.set(px, py, PANES[2][(x + y) & 1 ? 0 : 2]);
      else if (d < 5.4 || (d < 13.4 ? Math.abs(a - 0.5) > 0.44 : d < 14.6 || Math.abs(((a + 0.5) % 1) - 0.5) > 0.42)) b.set(px, py, shade(CREAM, 0.72, px, py));
      else b.set(px, py, mix(PANES[d < 13.4 ? [3, 6, 5, 9][k % 4] : 2][Math.floor(hash2(Math.floor((Math.atan2(y, x) / TAU) * 8 + 8), k + (d < 13.4 ? 0 : 9)) * 3)], C('#ffffff'), 0.12 + bayer(px, py) * 0.14));
    }
    for (const s of [-1, 1]) {
      ribbon(b, [[cx + s * 27, 88], [cx + s * 36, 84], [cx + s * 44, 90], [cx + s * 52, 96]], 1, (c, x, y) => shade(CREAM, c < 0 ? 0.96 : 0.4, x, y));
      for (const [x, y, dy] of [[31, 86, -1], [38, 84, -0.7], [44, 90, -0.9], [36, 86, 1], [46, 92, 0.8]]) GA().leaf(b, cx + s * x, y, s, dy, 8, CREAM.slice(1), 0.42);
    }
    // the frieze: a stem winding along it, a leaf in every turn
    for (let y = y1; y < y1 + 11; y++) for (let x = cx - 69; x <= cx + 69; x++) {
      const v = y - y1;
      b.set(x, y, v === 0 || v === 10 ? shade(GOLD, 0.8 + L(x, y), x, y) : v === 1 || v === 9 ? shade(GOLD, 0.3, x, y) : shade(VERD, 0.34 + L(x, y), x, y));
    }
    for (let x = cx - 66; x <= cx + 66; x++) b.set(x, y1 + 5 + Math.round(Math.sin((x - cx) * 0.24) * 2), GOLD[4]);
    for (let i = -5; i <= 5; i++) GA().leaf(b, cx + i * 13 + 3, y1 + 5 + (i % 2 ? 2 : -2), 1, i % 2 ? -0.9 : 0.9, 6, GOLD, 0.46);
  }

  /** The fireplace: a breast of pale marble, carved, the king over the mantel. (The fire's put in as it burns: fire(f).) */
  function fireBay(b, cx, L) {
    for (let y = 157; y < WB; y++) for (let x = cx - 46; x <= cx + 46; x++) {
      const u = (x - cx) / 46;
      b.set(x, y, shade(CREAM, 0.72 + u * 0.08 - (Math.abs(u) > 0.96 ? 0.2 : 0) + L(x, y) * 0.8, x, y));
    }
    frame(b, cx - 21, 164, 42, 50, 5);
    sitter(b, cx - 21, 164, 42, 50, 0);
    // the mantel, a row of leaves under it
    for (let y = 222; y < 230; y++) for (let x = cx - 54 + (y > 226 ? y - 226 : 0) * 2; x <= cx + 54 - (y > 226 ? y - 226 : 0) * 2; x++) b.set(x, y, shade(y === 225 ? GOLD : CREAM, [1, 0.92, 0.78, 0.8, 0.6, 0.5, 0.4, 0.28][y - 222], x, y));
    for (let y = 230; y < 243; y++) for (let x = cx - 44; x <= cx + 44; x++) b.set(x, y, shade(VERD, 0.44 + L(x, y), x, y));
    for (let i = -4; i <= 4; i++) {
      GA().leaf(b, cx + i * 10, 241, -0.7, -1, 9, GOLD, 0.36);
      GA().leaf(b, cx + i * 10, 241, 0.7, -1, 9, GOLD, 0.36);
    }
    // a pillar either side of the hearth: green marble, gold top and bottom
    for (const s of [-1, 1]) for (let y = 243; y < WB; y++) for (let x = -7; x <= 7; x++) {
      const u = (x + 7.5) / 15, v = y - 243, px = cx + s * 36 + x;
      const l = 0.2 + 0.62 * Math.sin(Math.PI * Math.pow(u, 1.2)) + (s < 0 ? u : 1 - u) * 0.16;
      b.set(px, y, v < 4 || v > 40 ? shade(GOLD, l + 0.1, px, y) : shade(VERD, l * 0.86, px, y));
    }
    // the hearth: brick, black with soot; iron dogs, logs
    for (let y = 243; y < WB; y++) for (let x = cx - 28; x <= cx + 28; x++) {
      const u = x + 0.5 - cx, v = y - 243;
      if (v < pointed(u, 28, 13, 6)) {
        b.set(x, y, shade(CREAM, 0.62 + L(x, y), x, y));
        continue;
      }
      const d = Math.hypot(u, y - 284) / 44, brick = (v % 6 === 0 || (x + (Math.floor(v / 6) % 2) * 6) % 12 === 0) ? -0.12 : 0;
      b.set(x, y, shade(ramp('#0a0504', '#240c06', '#4e1c0a', '#8c3a10', '#c86a1c'), 0.86 - d * 0.95 + brick, x, y));
    }
    for (const s of [-1, 1]) for (let y = 264; y < WB; y++) for (let x = 0; x < 3; x++) b.set(cx + s * 19 + x - 1, y, y < 269 ? GOLD[3 + (x > 0 ? 1 : 0)] : IRON[1 + x]);
    for (const [x0, y0, x1, r] of [[-20, 284, 18, 3.4], [-15, 279, 21, 3], [-9, 274, 13, 2.8]]) b.limb(cx + x0, y0, cx + x1, y0 - 2, r * 2, [OAK[1], OAK[2], OAK[3]]);
    for (let y = WB; y < WB + 6; y++) for (let x = cx - 52 - (y - WB); x <= cx + 52 + (y - WB); x++) b.set(x, y, shade(VERD, 0.3 + (y === WB ? 0.35 : 0) + Math.max(0, 1 - Math.abs(x - cx) / 40) * 0.3, x, y)); // (the hearthstone)
    // on the mantel: vases; and logs in a basket, by it
    for (const [dx, r] of [[-32, WINE], [32, WINE]]) for (let y = 0; y < 13; y++) {
      const hw = [2, 1.5, 1.5, 3, 4.5, 5, 5, 4.6, 4, 3, 2, 3, 3.4][y];
      for (let x = -Math.round(hw); x <= hw; x++) b.set(cx + dx + x, 209 + y, y === 3 || y === 11 ? GOLD[4] : shade(r, 0.44 + (x / hw) * 0.34, x, y));
    }
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) GA().leaf(b, cx + s * 32, 210, (i - 4) * 0.3, -1, 5 + (i * 7) % 5, i % 3 ? LEAF : ramp('#8a4566', '#c06a90', '#e89ab8', '#fbd0de'), 0.4);
    // someone smaller, either side
    for (const [dx, k] of [[-62, 1], [62, 2]]) {
      frame(b, cx + dx - 8, 180, 16, 21, 3);
      sitter(b, cx + dx - 8, 180, 16, 21, k);
    }
  }

  /** The tapestry: woven, a hunt going through a wood - riders, hounds, a white stag well ahead of them. */
  function tapestryBay(b, cx, L) {
    const x0 = cx - 60, y0 = 166, w = 120, h = 74;
    const night = ramp('#0c2424', '#143a36', '#20524a', '#327060', '#5a9478'), sky = ramp('#6c7a58', '#96a06c', '#c2bf82', '#e8dba0', '#f8eec4');
    const t = new PixelBuffer(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) t.set(x, y, shade(sky, 0.95 - y / h * 0.9, x, y));
    const wood = (n, base, tall, r, seed) => { // (a row of trees: trunks, round heads)
      const rng = new Utils.Random(seed);
      for (let i = 0; i < n; i++) {
        const x = 6 + ((w - 12) * (i + rng.range(0.1, 0.9))) / n, hgt = tall * rng.range(0.7, 1.1), rad = rng.range(6, 10);
        t.rect(Math.round(x) - 1, Math.round(base - hgt), 2, Math.round(hgt), r[0]);
        for (let y = -rad; y <= rad; y++) for (let q = -rad; q <= rad; q++) if (q * q + y * y * 1.4 < rad * rad) t.set(Math.round(x + q), Math.round(base - hgt + y), shade(r, 0.5 + q / rad * 0.3 - y / rad * 0.25, Math.round(x + q), Math.round(base - hgt + y)));
      }
    };
    t.ellipse(96, 18, 8, 8, C('#fff6d0'));
    for (const [x, hh] of [[22, 24], [28, 32], [35, 26]]) { // (the castle, a long way back)
      t.rect(x - 2, 44 - hh, 5, hh, sky[1]);
      t.poly([[x, 34 - hh], [x + 4, 45 - hh], [x - 4, 45 - hh]], night[3]);
    }
    wood(9, 46, 18, night.slice(1), 5);
    for (let x = 0; x < w; x++) for (let y = Math.round(47 + Math.sin(x * 0.07) * 3); y < h; y++) t.set(x, y, shade(LEAF, 0.5 - (y - 47) * 0.008 + (hash2(x, y) - 0.5) * 0.2, x, y));
    wood(4, 62, 30, night, 11);
    const beast = (x, y, s, c, horns) => { // (something running: body, neck, head, legs flung out)
      t.ellipse(x, y, 6 * s, 2.7 * s, c);
      t.limb(x + 4 * s, y - 1, x + 8 * s, y - 5 * s, 2.4 * s, [c, c, c]);
      t.ellipse(x + 9.4 * s, y - 5.4 * s, 2.4 * s, 1.3 * s, c);
      for (const [a, d] of [[-5, -5], [-4, -1], [4, 3], [5, 7]]) t.line(x + a * s, y + 1, x + (a + d) * s, y + 6 * s, c);
      if (horns) for (const q of [0, 2]) t.line(x + 8 * s + q, y - 6 * s, x + 6 * s + q, y - 11 * s, GOLD[4]);
    };
    beast(88, 55, 1.15, C('#fffaf0'), true);
    beast(62, 63, 0.6, C('#d8cbb0'));
    beast(50, 66, 0.6, C('#b89a70'));
    for (const [x, y, c, r] of [[22, 57, '#6a3a22', '#b03a3a'], [38, 60, '#3a2a24', '#2f6a9c']]) {
      beast(x, y, 1.05, C(c));
      t.limb(x, y - 2, x + 1, y - 9, 4, [C(r), C(r), C(Color.mix(r, '#ffffff', 0.3))]);
      t.ellipse(x + 2, y - 11, 1.8, 1.8, C('#f0cca8'));
      t.line(x + 2, y - 6, x + 11, y - 13, GOLD[4]); // (a spear)
      t.line(x - 1, y - 7, x - 7, y - 5, C(r));
    }
    for (let i = 0; i < 46; i++) t.set(6 + ((i * 47) % (w - 12)), 64 + ((i * 13) % 8), C(['#f2d66a', '#e88aa0', '#ffffff', '#8ab0f0'][i % 4]));
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      // the border: gold leaves on red; and the weave of it
      const d = Math.min(x, y, w - 1 - x, h - 1 - y);
      let c = d < 8 ? (d === 0 || d === 7 ? GOLD[3] : d === 6 ? WINE[0] : WINE[2]) : t.get(x, y);
      if (d >= 2 && d <= 5) {
        const along = y < 8 || y >= h - 8 ? x : y, across = d - 3.5, u = ((along % 9) - 4) / 4;
        if (Math.abs(across) < 1.9 * Math.sqrt(Math.max(0, 1 - u * u))) c = GOLD[u > 0 ? 4 : 3];
      }
      c = mix(c, C('#1a1410'), (x + y) % 2 ? 0.1 : 0);
      const px = x0 + x, sag = Math.round(Math.sin((x / w) * Math.PI * 4) * 0.8);
      c = mix(c, C('#1a1410'), clamp(0.12 - Math.sin((x / w) * TAU * 3.5) * 0.12 - L(px, y0 + y) * 0.5, 0, 0.5));
      b.set(px, y0 + y + sag, c);
    }
    for (let x = 0; x < w; x++) for (let k = 0; k < 5; k++) if (x % 3 !== 2) b.set(x0 + x, y0 + h + k + Math.round(Math.sin((x / w) * Math.PI * 4) * 0.8), GOLD[k > 3 ? 1 : 3 - (x % 2)]);
    for (let x = cx - 66; x <= cx + 66; x++) for (let k = 0; k < 3; k++) b.set(x, y0 - 5 + k, GOLD[[5, 3, 1][k]]);
    for (const s of [-1, 1]) GA().leaf(b, cx + s * 65, y0 - 4, s, 0, 8, GOLD, 0.5);
    // the long table under it: carved legs, a runner of green cloth down the front of it, and what's on it
    for (let y = 256; y < 262; y++) for (let x = cx - 50; x <= cx + 50; x++) b.set(x, y, shade(OAK, [1, 0.84, 0.7, 0.5, 0.36, 0.2][y - 256] + L(x, y) * 0.6, x, y));
    for (const dx of [-45, -16, 16, 45]) for (let y = 262; y < WB + 2; y++) {
      const v = y - 262, hw = [3, 3, 2, 1.4, 2.4, 3.4, 3.6, 3.4, 2.6, 2, 1.6, 1.6, 1.6, 1.6, 2, 2.4, 2.8, 3, 3, 2.4, 1.8, 2.2, 3, 3.4, 3.4, 3.4, 3.4, 3][Math.min(27, v)];
      for (let x = -Math.round(hw); x <= hw; x++) b.set(cx + dx + x, y, shade(OAK, 0.5 + (x / hw) * 0.34 + L(cx + dx, y), x, y));
    }
    for (let x = cx - 45; x <= cx + 45; x++) for (let y = 279; y < 282; y++) b.set(x, y, OAK[y === 279 ? 4 : 2]);
    for (let y = 255; y < 274; y++) for (let x = cx - 13; x <= cx + 13; x++) if (y < 270 || Math.abs(x - cx) < 13 - (y - 270) * 3) b.set(x, y, Math.abs(x - cx) > 11 || y === 255 ? GOLD[3] : shade(VELVET, 0.56 + L(x, y), x, y));
    GA().leaf(b, cx, 270, 0, -1, 10, GOLD, 0.4);
    const rng = new Utils.Random(31);
    for (let y = 0; y < 14; y++) { // (a vase of flowers in the middle)
      const hw = [3, 2.4, 2.4, 3.6, 5, 5.8, 6, 5.8, 5.2, 4.2, 3.2, 2.6, 3.6, 4][y];
      for (let x = -Math.round(hw); x <= hw; x++) b.set(cx + x, 242 + y, y === 2 || y === 12 ? GOLD[4] : shade(ramp('#20386a', '#3a5ea0', '#7aa4d8', '#e4f0fc'), 0.4 + (x / hw) * 0.4, x, y));
    }
    for (let i = 0; i < 26; i++) GA().leaf(b, cx + rng.int(-3, 3), 243, rng.range(-1.1, 1.1), -1, rng.int(8, 17), LEAF, 0.26);
    for (let i = 0; i < 22; i++) {
      const a = rng.range(-1.2, 1.2), r = rng.range(8, 19), x = Math.round(cx + Math.sin(a) * r), y = Math.round(242 - Math.cos(a) * r), c = ramp('#f2a2c0', '#ffffff', '#ffd84a', '#e8504a', '#c89af4')[i % 5];
      b.ellipse(x + 0.5, y + 0.5, 2, 2, c);
      b.set(x, y, i % 5 === 2 ? C('#b06a1a') : C('#ffe27a'));
    }
    for (const [dx, dy, c] of [[-30, 0, '#d8483a'], [-26, 0, '#e8a83a'], [-34, 0, '#8ab84a'], [-28, -3, '#c8385a'], [-32, -3, '#e8c84a']]) { // (a bowl of fruit)
      b.ellipse(cx + dx, 249 + dy, 2.5, 2.4, C(c));
      b.set(cx + dx + 1, 248 + dy, C('#fff4d8'));
    }
    for (let y = 250; y < 256; y++) for (let x = -9 + (y - 250); x <= 9 - (y - 250); x++) b.set(cx - 30 + x, y, y === 250 ? GOLD[5] : shade(GOLD, 0.44 + x * 0.05, x, y));
    for (const [x, y, w2, r] of [[24, 252, 15, WINE], [25, 249, 13, VELVET], [23, 246, 14, GOLD]]) for (let j = 0; j < 3; j++) for (let q = 0; q < w2; q++) b.set(cx + x + q, y + j, q === 0 ? r[1] : j === 1 && q > w2 - 3 ? PAPER[3] : r[j === 0 ? 3 : 2]); // (books)
  }

  /** The books: a case of them to the frieze, a ladder on it, a globe; the tall clock beside it (its pendulum's put in as it swings). */
  function booksBay(b, cx, L) {
    const x0 = cx - 66, x1 = cx + 34, y0 = 164, rng = new Utils.Random(404);
    for (let y = y0; y < WB; y++) for (let x = x0; x <= x1; x++) b.set(x, y, shade(OAK, 0.14 + L(x, y) * 0.5, x, y));
    const HUES = ['#7a2430', '#2a5a3c', '#2c4478', '#8a6a2a', '#5a3a6a', '#a04a2a', '#3a6a70', '#c8b48a', '#4a2a1c'].map((c) => ramp(Color.mix(c, '#000000', 0.5), Color.mix(c, '#000000', 0.2), c, Color.mix(c, '#ffffff', 0.25)));
    for (let row = 0; row < 5; row++) {
      const top = y0 + 6 + row * 23, foot = top + 20;
      for (const [a, z] of [[x0 + 4, cx - 18], [cx - 14, x1 - 4]]) {
        let x = a;
        while (x < z - 2) {
          const w = Math.min(z - x, rng.int(2, 5)), h = rng.int(12, 18), r = HUES[rng.int(0, HUES.length - 1)], kind = rng.int(0, 11);
          if (kind === 0 && z - x > 12) { // (a gap: something stood in it)
            const c = rng.pick([GOLD, VERD, WINE]);
            for (let y = 0; y < 9; y++) for (let q = -3; q <= 3; q++) if (Math.abs(q) <= [1, 2, 3, 3, 3, 2, 1, 2, 3][y]) b.set(x + 6 + q, foot - 9 + y, shade(c, 0.5 + q * 0.12, q, y));
            x += 12;
            continue;
          }
          if (kind === 1 && z - x > 16) { // (a pile, lying down)
            for (let k = 0; k < 4; k++) {
              const rr = HUES[rng.int(0, HUES.length - 1)], wd = rng.int(10, 14);
              for (let j = 0; j < 3; j++) for (let q = 0; q < wd; q++) b.set(x + 1 + q, foot - 3 - k * 3 + j, q === 0 ? rr[1] : rr[j === 0 ? 3 : 2]);
            }
            x += 16;
            continue;
          }
          for (let y = foot - h; y < foot; y++) for (let q = 0; q < w; q++) {
            const gilt = (y === foot - h + 3 || y === foot - 4) && w > 2;
            b.set(x + q, y, gilt ? GOLD[3] : shade(r, (q === 0 ? 0.3 : q === w - 1 ? 0.86 : 0.62) + L(x, y) * 0.8, x + q, y));
          }
          x += w + (rng.chance(0.14) ? 2 : 0);
        }
      }
      for (let x = x0; x <= x1; x++) for (let k = 0; k < 3; k++) b.set(x, foot + k, shade(OAK, [0.86, 0.6, 0.24][k] + L(x, foot) * 0.6, x, foot + k));
    }
    for (const px of [x0, cx - 18, x1 - 3]) for (let y = y0; y < WB; y++) for (let k = 0; k < 4; k++) b.set(px + k, y, shade(OAK, [0.5, 0.72, 0.8, 0.36][k] + L(px, y) * 0.8, px + k, y));
    for (let y = y0 - 7; y < y0 + 4; y++) { // (its cornice)
      const o = Math.max(0, 4 - Math.floor((y - y0 + 7) / 2));
      for (let x = x0 - o; x <= x1 + o; x++) b.set(x, y, y === y0 - 2 ? shade(GOLD, 0.7, x, y) : shade(OAK, 0.9 - (y - y0 + 7) * 0.06 + L(x, y) * 0.6, x, y));
    }
    for (let y = y0 - 4; y < WB; y++) for (const s of [0, 12]) { // (the ladder, leant on it)
      const x = Math.round(cx - 46 + s + (WB - y) * 0.14);
      b.set(x, y, OAK[5]);
      b.set(x + 1, y, OAK[3]);
      if (s === 0 && (WB - y) % 10 === 5) for (let q = 2; q < 12; q++) {
        b.set(x + q, y, OAK[6]);
        b.set(x + q, y + 1, OAK[2]);
      }
    }
    // the clock: a tall case, a gold face, a window for the pendulum
    const kx = HALL.clock, top = 172;
    for (let y = top; y < WB; y++) {
      const v = y - top, hw = v < 10 ? 2 + v * 1.05 : v < 42 ? 13 : v < 46 ? 14 : v < 92 ? 9.5 : v < 96 ? 12 : 13;
      for (let x = -Math.round(hw); x <= hw; x++) b.set(kx + x, y, shade(OAK, 0.52 + (x / hw) * 0.24 + (v === 42 || v === 92 || v === 10 ? 0.3 : 0) - (Math.abs(x) > hw - 1.5 ? 0.24 : 0) + L(kx, y) * 0.7, kx + x, y));
    }
    GA().leaf(b, kx, top + 4, 0, -1, 9, GOLD, 0.4);
    for (let y = -10; y <= 10; y++) for (let x = -10; x <= 10; x++) {
      const d = Math.hypot(x, y);
      if (d > 10.4) continue;
      const a = ((Math.atan2(y, x) / TAU) * 12 + 12) % 1;
      b.set(kx + x, top + 26 + y, d > 9 ? GOLD[3] : d > 8 ? GOLD[1] : d > 6 && (a < 0.14 || a > 0.86) ? C('#2a1c14') : C('#f8f0d8'));
    }
    for (let k = 0; k < 6; k++) b.set(kx + Math.round(k * 0.55), top + 26 - k, C('#1a1210'));
    for (let k = 0; k < 4; k++) b.set(kx - k, top + 26 + Math.round(k * 0.5), C('#1a1210'));
    for (let y = top + 50; y < top + 90; y++) for (let x = -6; x <= 6; x++) b.set(kx + x, y, Math.abs(x) === 6 || y === top + 50 || y === top + 89 ? GOLD[3] : shade(OAK, 0.06 + (x + 6) * 0.008, kx + x, y));
    for (let y = top + 99; y < WB - 4; y++) for (let x = -9; x <= 9; x++) if (Math.abs(x) === 9 || y === top + 99 || y === WB - 5) b.set(kx + x, y, GOLD[2]);
  }

  /** A door: oak, a gold tree across the two halves of it, in a pointed arch of moulded marble; arms over it, banners. */
  function doorBay(b, cx, out, L) {
    const hw = out ? 27 : 25, top = out ? 196 : 202, rise = 34;
    for (let y = top - 9; y < WB; y++) for (let x = cx - hw - 10; x <= cx + hw + 10; x++) {
      const u = x + 0.5 - cx;
      const at = (h, d) => Math.abs(u) <= h && y >= top - d + pointed(u, h, rise + d);
      if (!at(hw + 9, 9)) continue;
      if (!at(hw, 0)) {
        const k = [9, 7, 5, 4, 2].findIndex((d) => !at(hw + d - 1, d - 1));
        b.set(x, y, shade(k === 3 ? GOLD : CREAM, [0.6, 0.94, 0.72, 0.66, 0.46][Math.max(0, k)] + (u > 0 ? 0.06 : -0.1) + L(x, y) * 0.6, x, y));
        continue;
      }
      const plank = Math.floor((u + 60) / 7), inP = (((u + 60) % 7) + 7) % 7;
      let l = 0.52 + (hash2(plank, 3) - 0.5) * 0.14 + (FA().noise2(x * 0.6, y * 0.05, plank) - 0.5) * 0.24;
      if (Math.abs(u) < 1) l = 0;
      else if (inP < 1) l -= 0.3;
      else if (inP > 6) l += 0.12;
      b.set(x, y, shade(OAK, l + L(x, y) * 0.8, x, y));
    }
    // iron across it (more of it on the way out), studs
    for (const by of out ? [226, 246, 272] : [232, 268]) for (let x = cx - hw; x <= cx + hw; x++) for (let k = 0; k < 4; k++) b.set(x, by + k, (x - cx + 60) % 8 === 4 && k > 0 && k < 3 ? GOLD[4] : IRON[[4, 3, 2, 0][k]]);
    // the tree on it, in gold
    for (let y = top + 22; y < WB - 6; y++) for (const s of [-1, 1]) b.set(cx + (s > 0 ? 1 : -1), y, GOLD[s > 0 ? 4 : 2]);
    for (const [y, len] of [[top + 66, 17], [top + 52, 18], [top + 38, 14], [top + 26, 9]]) for (const s of [-1, 1]) {
      ribbon(b, [[cx + s, y], [cx + s * len * 0.5, y - 5], [cx + s * len, y - 13]], 0.5, () => GOLD[4]);
      GA().leaf(b, cx + s * len, y - 12, s * 0.5, -1, 7, GOLD, 0.42);
      GA().leaf(b, cx + s * len * 0.55, y - 5, s * 0.1, -1, 6, GOLD, 0.42);
      GA().leaf(b, cx + s * len * 0.7, y - 8, s, 0.4, 5, GOLD, 0.42);
    }
    for (const s of [-1, 1]) for (let a = 0; a < TAU; a += 0.2) b.set(Math.round(cx + s * 7 + Math.cos(a) * 3), Math.round(258 + Math.sin(a) * 3.4), IRON[a > Math.PI ? 4 : 2]);
    if (out) for (let x = cx - hw + 1; x < cx + hw; x++) b.set(x, WB - 1, C(Math.abs(x - cx) < 2 ? '#a88040' : '#fff0b4')); // (daylight, in under it)
    // over it: a shield, two glaives crossed behind it
    const sy = out ? 173 : 178;
    for (const s of [-1, 1]) {
      ribbon(b, [[cx - s * 25, sy + 12], [cx + s * 25, sy - 11]], 1, (c) => OAK[c < 0 ? 5 : 3]);
      GA().leaf(b, cx + s * 24, sy - 10, s, -0.5, 12, STEEL.slice(2), 0.3);
    }
    for (let y = -13; y <= 14; y++) for (let x = -12; x <= 12; x++) {
      const half = y < 0 ? 12 : 12 * Math.sqrt(Math.max(0, 1 - (y / 14.5) ** 2));
      if (Math.abs(x) > half) continue;
      b.set(cx + x, sy + y, Math.abs(x) > half - 1.6 || y < -11 ? GOLD[x > 0 ? 5 : 3] : shade(out ? VERD : WINE, 0.5 + x * 0.025 - y * 0.01, x, y));
    }
    GA().leaf(b, cx, sy + 8, 0, -1, 15, GOLD, 0.42);
    // a banner either side: the kingdom's green, the gold leaf
    for (const s of [-1, 1]) {
      const bx = cx + s * 52;
      for (let y = 162; y < 226; y++) for (let x = -10; x <= 10; x++) {
        if (y > 212 && Math.abs(x) > 10 - (y - 212) * 0.76) continue;
        const wave = Math.sin(y * 0.1 + s) * 0.06 + Math.sin(x * 0.5) * 0.08;
        b.set(bx + x, y, Math.abs(x) > 8 || (y > 212 && Math.abs(x) > 8 - (y - 212) * 0.76) ? GOLD[3] : shade(VELVET, 0.56 + wave + L(bx, y) * 0.8, x, y));
      }
      GA().leaf(b, bx, 200, 0, -1, 20, GOLD, 0.38);
      GA().leaf(b, bx, 202, -1, -0.6, 8, GOLD, 0.4);
      GA().leaf(b, bx, 202, 1, -0.6, 8, GOLD, 0.4);
      for (let x = -13; x <= 13; x++) for (let k = 0; k < 2; k++) b.set(bx + x, 160 + k, GOLD[k ? 2 : 5]);
    }
  }

  // --- all of it ----------------------------------------------------------------------------------------------------

  function hallArt() {
    const b = new PixelBuffer(W, H), L = light(), noise = FA().noise2, rng = new Utils.Random(5150);
    // the walls: big blocks of pale marble, hardly a joint to be seen, a vein through it here and there
    for (let y = 0; y < WB; y++) for (let x = 0; x < W; x++) {
      const row = Math.floor(y / 19), along = x + (row % 2) * 21, vein = Math.abs(noise(x * 0.035 + y * 0.02, y * 0.05, 8) - 0.5);
      let l = 0.66 + (hash2(row, Math.floor(along / 42)) - 0.5) * 0.06 + (noise(x * 0.05, y * 0.05, 3) - 0.5) * 0.1;
      if (y % 19 === 0 || along % 42 === 0) l -= 0.16;
      else if (y % 19 === 1) l += 0.07;
      if (vein < 0.012) l -= 0.1;
      b.set(x, y, shade(CREAM, l + L(x, y), x, y));
    }
    // the vault, over each bay
    for (let i = 0; i < W / BW; i++) {
      const cx = mid(i), win = BAYS[i] === 'window', top = win ? 20 : 30;
      for (let x = i * BW; x < (i + 1) * BW; x++) {
        const u = x + 0.5 - cx, ya = top + pointed(u, 80, 108 - top, 26);
        for (let y = 0; y < ya + 6; y++) {
          const d = y - ya;
          if (d >= 0) { // (the arch it springs along: moulded, a line of gold in it)
            const k = Math.floor(d);
            b.set(x, y, shade(k === 2 ? GOLD : CREAM, [0.94, 0.7, 0.7, 0.46, 0.8, 0.34][k] + (u > 0 ? 0.04 : -0.08) + L(x, y) * 0.7, x, y));
            continue;
          }
          const web = Math.abs(((Math.atan2(108 - y, 80 - Math.abs(u)) / (Math.PI / 2)) * 3.4) % 1 - 0.5); // (each web between two ribs, hollow)
          b.set(x, y, shade(VAULT, 0.26 + (y / 108) * 0.2 + (0.5 - web) * 0.36 + L(x, y) * 0.8, x, y));
        }
      }
      for (let k = 0; k < 34; k++) { // (the stars on it)
        const x = i * BW + rng.int(4, BW - 4), y = rng.int(1, 86);
        if (y > top + pointed(x - cx, 80, 108 - top, 26) - 5) continue;
        b.set(x, y, GOLD[k % 3 ? 3 : 5]);
        if (k % 5 === 0) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) b.set(x + dx, y + dy, GOLD[2]);
      }
    }
    // the ribs, off the top of every pillar, like boughs; the bosses where they meet
    const rib = (c, x, y) => (Math.abs(c) < 0.6 ? GOLD[4] : shade(CREAM, 0.72 - c * 0.13 + L(x, y) * 0.6, x, y));
    for (const px of HALL.pillars) for (const s of [-1, 1]) {
      for (const [tx, ty] of [[14, -8], [40, -8], [66, -8]]) ribbon(b, [[px + s * 5, 112], [px + s * (6 + tx * 0.12), 74], [px + s * (tx * 0.52 + 3), 30], [px + s * tx, ty]], 2, rib);
      ribbon(b, [[px + s * 8, 110], [px + s * 18, 70], [px + s * 44, 28], [px + s * 80, 10]], 2.5, rib);
      for (const [x, y, dx] of [[13, 62, 0.8], [25, 42, 1], [44, 26, 1], [10, 40, -0.3], [30, 18, 0.6]]) GA().leaf(b, px + s * x, y, s * dx, -0.8, 7, GOLD, 0.4);
    }
    for (let i = 0; i < W / BW; i++) {
      const cx = mid(i);
      for (let y = -9; y <= 9; y++) for (let x = -9; x <= 9; x++) if (Math.hypot(x, y) <= 9) b.set(cx + x, 10 + y, Math.hypot(x, y) > 7 ? GOLD[x + y > 0 ? 2 : 5] : shade(VERD, 0.44 + x * 0.03 - y * 0.02, x, y));
      for (let k = 0; k < 6; k++) GA().leaf(b, cx, 10, Math.cos((k / 6) * TAU), Math.sin((k / 6) * TAU), 7, GOLD, 0.42);
    }
    // the panels along the foot of it: green marble, a gold line round each; the rail over them, the skirting
    for (let x = 0; x < W; x++) {
      for (let y = 236; y < WB; y++) {
        const v = y - 236, u = x % 40;
        if (v < 5) b.set(x, y, shade(v === 2 ? GOLD : CREAM, [0.96, 0.82, 0.74, 0.5, 0.3][v] + L(x, y) * 0.7, x, y));
        else if (v > 45) b.set(x, y, shade(VERD, [0.5, 0.36, 0.26, 0.2, 0.14, 0.1, 0.06][v - 46] + L(x, y) * 0.5, x, y));
        else {
          const box = Math.min(u - 4, 35 - u, v - 9, 42 - v), n = noise(x * 0.07 + y * 0.05, y * 0.16 - x * 0.03, 21);
          let l = 0.42 + (n - 0.5) * 0.32 + (Math.abs(n - 0.5) < 0.02 ? 0.24 : 0);
          b.set(x, y, box === 0 ? shade(GOLD, 0.62 + L(x, y), x, y) : box < 0 ? shade(CREAM, 0.66 + (u === 0 ? -0.24 : 0) + L(x, y) * 0.9, x, y) : shade(VERD, l + (box === 1 ? -0.14 : 0) + L(x, y), x, y));
        }
      }
    }
    // what's in each bay
    let win = 0;
    BAYS.forEach((kind, i) => {
      const cx = mid(i);
      if (kind !== 'window') gallery(b, cx, L, i >> 1);
      if (kind === 'window') windowBay(b, cx, win++, L);
      else if (kind === 'fire') fireBay(b, cx, L);
      else if (kind === 'tapestry') tapestryBay(b, cx, L);
      else if (kind === 'books') booksBay(b, cx, L);
      else doorBay(b, cx, kind === 'out', L);
    });
    // the pillars: three shafts in one, gold at the top and the foot, a crown of leaves where the ribs spring off it
    for (const px of HALL.pillars) {
      for (let y = 108; y < WB + 2; y++) for (let x = -16; x <= 16; x++) {
        const foot = y > 268, w = foot ? 13 + Math.min(3, Math.floor((y - 268) / 6)) : 11;
        if (Math.abs(x) > w) continue;
        const c = Math.abs(x) <= 5 ? 0 : x < 0 ? -8 : 8, r = c ? 4.4 : 6, q = clamp((x - c) / r, -1, 1);
        let l = 0.34 + 0.52 * Math.sqrt(1 - q * q * 0.94) + q * 0.12 + (x / w) * 0.08;
        if (foot) l = 0.44 + 0.4 * Math.sqrt(1 - (x / (w + 0.5)) ** 2) + ((y - 268) % 6 === 0 ? 0.2 : (y - 268) % 6 === 5 ? -0.2 : 0);
        const ring = (y > 263 && y <= 268) || y < 112 || (y > 196 && y < 201);
        b.set(px + x, y, shade(ring ? GOLD : CREAM, l + (ring ? 0.06 : 0) + L(px + x, y) * 0.8, px + x, y));
      }
      for (let y = 112; y < WB; y++) b.set(px - 12, y, mix(b.get(px - 12, y) || CREAM[2], CREAM[0], 0.5)); // (its shadow on the wall)
      for (const [dx, lx, len] of [[-9, -1.1, 15], [9, 1.1, 15], [-6, -0.6, 19], [6, 0.6, 19], [-3, -0.25, 22], [3, 0.25, 22], [0, 0, 24]]) GA().leaf(b, px + dx, 113, lx, -1, len, GOLD, 0.26);
    }
    // the floor: polished, squares of cream and green running off to the right, the wall shining in it
    const ROWS = [0, 3, 7, 12, 19, 28, 39, 53, 73];
    const glass = [0, 1, 2].map(glassArt);
    for (let y = WB; y < H; y++) {
      const v = y - WB, row = ROWS.findIndex((r, i) => v < ROWS[i + 1]), edge = v === ROWS[row];
      for (let x = 0; x < W; x++) {
        const along = x + v * 0.5, col = Math.floor(along / 46), pale = (row + col) % 2 === 0, n = noise(x * 0.05 + y * 0.03, y * 0.14, 31);
        let l = pale ? 0.74 : 0.4;
        l += (n - 0.5) * 0.14 + (Math.abs(n - 0.5) < 0.018 ? (pale ? -0.14 : 0.2) : 0) - (v / 72) * 0.1;
        if (edge || along % 46 < 1) l -= 0.2;
        if (v < 4) l -= (4 - v) * 0.09;
        let c = shade(pale ? CREAM : VERD, l + L(x, Math.min(H - 1, y)) * 0.8, x, y);
        const up = b.get(x, Math.max(0, Math.round(WB - 1 - v * 1.7)));
        if (up) c = mix(c, up, 0.26 * (1 - (v / 72) * 0.6));
        b.set(x, y, c);
      }
    }
    // the carpet: red, a gold edge, a leaf in a ring all the way down the middle of it
    const c0 = 295, c1 = 327, cm = 311, from = 14, to = W - 14;
    for (let y = c0; y <= c1 + 2; y++) for (let x = from; x <= to; x++) {
      if (y > c1) {
        b.set(x, y, mix(b.get(x, y), C('#0a0c0a'), y === c1 + 1 ? 0.5 : 0.25)); // (its shadow)
        continue;
      }
      const d = Math.min(y - c0, c1 - y), u = ((((x - W / 2 + 30) % 60) + 60) % 60) - 30, w = y - cm, ring = Math.hypot(u / 19, w / 8.6), nap = (hash2(x, y) - 0.5) * 0.14;
      let c = shade(WINE, 0.52 + nap - (y - c0) * 0.004 + L(x, y) * 0.8, x, y);
      if (d === 0) c = WINE[0];
      else if (d === 1) c = GOLD[y < cm ? 3 : 4];
      else if (d === 2) c = WINE[1];
      else if (d === 3) c = x % 4 < 2 ? GOLD[3] : WINE[1];
      else if (d === 4) c = WINE[1];
      else if (ring < 1 && ring > 0.86) c = GOLD[4];
      else if (ring <= 0.86) c = shade(VELVET, 0.4 + nap + L(x, y), x, y);
      else if (Math.abs(Math.abs(u) - 30) * 1.1 + Math.abs(w) * 1.6 < 9) c = GOLD[(Math.abs(w) + Math.abs(Math.abs(u) - 30)) < 3 ? 5 : 3];
      if (x < from + 3 || x > to - 3) c = (y % 2 ? GOLD[4] : GOLD[2]); // (the fringe at either end)
      b.set(x, y, c);
    }
    for (let cx = W / 2 - 600; cx <= W / 2 + 600; cx += 60) { // (a sprig in each: a leaf either way along it, small ones off the middle)
      for (const s of [-1, 1]) {
        for (let k = 2; k <= 14; k++) for (let q = -3; q <= 3; q++) {
          const t = (k - 2) / 12, half = 3.3 * Math.sin(Math.PI * Math.pow(t, 0.7));
          if (Math.abs(q) <= half) b.set(cx + s * k, cm + q, q === 0 ? GOLD[1] : q < 0 ? GOLD[5] : GOLD[3]);
        }
        for (const q of [-1, 1]) for (let k = 0; k < 5; k++) b.set(cx + s * (2 + Math.round(k * 0.7)), cm + q * (2 + k), GOLD[k > 3 ? 5 : 4]);
      }
      for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) b.set(cx + dx, cm + dy, dx || dy ? GOLD[4] : WINE[5]);
    }
    // the windows' colours, thrown down across the lot of it
    HALL.windows.forEach((wx, k) => {
      for (let y = 293; y < H; y++) {
        const v = (y - 293) / 60, wy = Math.round(188 - v * 150);
        if (wy < 30) break;
        for (let x = wx - 110; x < wx + 40; x++) {
          const gx = (x - (wx - 10 - v * 44)) / (1 + v * 0.34), side = Math.abs(gx);
          if (side > 37 || wy < pointed(gx, 39, 53) + 4 || Math.abs(side - 13) < 1.4) continue;
          const g = glass[k].get(Math.round(gx + 38.5), wy), c = b.get(x, y);
          if (g && g !== LEAD) b.set(x, y, lit(c, g, 0.5 * (1 - v * 0.45) + (bayer(x, y) - 0.5) * 0.1));
        }
      }
    });
    return b.toCanvas();
  }

  // --- what stands about in it ----------------------------------------------------------------------------------------

  /** A thing lit like a model (NT.Relief): make(R) paints it into one w x h; light from up on the right. */
  function model(w, h, make, o = {}) {
    const R = new NT.Relief(w, h), M = (name, r, opts) => R.material(name, r, opts);
    make(R, M);
    return R.light({ ambient: o.ambient || 0.12, lights: [{ x: w * 1.3, y: -h * 0.25, z: w * 1.6 + 20, power: 0.62 }, { x: -w, y: h * 0.4, z: 40, power: 0.12 }], outline: (c) => Color.darkenInt(c, 0.36) }).toCanvas();
  }

  /** A suit of armour, on a block of marble, both hands on its glaive. */
  const armourArt = () => model(46, 96, (R, M) => {
    const st = M('steel', STEEL, { shine: 0.5, gloss: 16 }), g = M('gold', GOLD, { shine: 0.4, gloss: 12 }), v = M('velvet', VELVET), m = M('marble', CREAM), o = M('oak', OAK);
    const cx = 21;
    R.poly([[cx - 14, 84], [cx + 14, 84], [cx + 14, 95], [cx - 14, 95]], m, 'flat', [0.3, -0.1]);
    R.poly([[cx - 15, 82], [cx + 15, 82], [cx + 15, 85], [cx - 15, 85]], g, 'flat', [0.2, -0.5]);
    R.limb(37, 4, 37, 82, 1.3, 1.3, o);
    R.poly([[37, -3], [41, 9], [37, 19], [34, 9]], st, 'cyl');
    R.sphere(37, 20, 2.6, 2, g);
    for (const s of [-1, 1]) {
      R.limb(cx + s * 4.6, 56, cx + s * 5.4, 68, 4.4, 3.6, st);
      R.limb(cx + s * 5.4, 69, cx + s * 5.6, 79, 3.7, 3, st);
      R.sphere(cx + s * 5.4, 68, 4, 3.4, g, 0.2);
      R.sphere(cx + s * 6.6, 80.5, 5, 2.6, st);
    }
    R.poly([[cx - 8, 50], [cx + 8, 50], [cx + 9, 62], [cx, 66], [cx - 9, 62]], v, 'cyl');
    R.sphere(cx, 38, 10.6, 12.6, st, 0.05);
    R.poly([[cx - 7, 46], [cx + 7, 46], [cx + 8, 51], [cx - 8, 51]], g, 'cyl');
    for (let y = 28; y < 46; y++) R.shade(cx, y, 0.62);
    R.limb(cx + 9, 32, cx + 15, 42, 4, 3.4, st);
    R.limb(cx + 15, 43, cx + 15, 36, 3.2, 2.8, st);
    R.limb(cx - 9, 32, cx - 13, 44, 4, 3.4, st);
    R.limb(cx - 13, 45, cx - 5, 49, 3.2, 2.8, st);
    R.sphere(cx - 4, 50, 3.4, 3, st);
    R.sphere(cx + 15.6, 35, 3.4, 3.2, st);
    for (const s of [-1, 1]) {
      R.sphere(cx + s * 10, 28, 6, 4.8, st);
      for (let q = -5; q <= 5; q += 0.5) R.shade(cx + s * 10 + q, 29.5, 0.6);
    }
    R.sphere(cx, 16, 7, 8.4, st);
    R.poly([[cx - 6, 21], [cx + 7, 21], [cx + 5, 27], [cx - 4, 27]], st, 'cyl');
    for (let q = 0; q < 8; q += 0.5) for (const k of [0, 1]) R.fix(cx + q, 16 + k, k ? C('#07080c') : C('#0e1016'));
    R.poly([[cx - 2, 8], [cx, -6], [cx + 3, 8]], g, 'cyl');
    R.poly([[cx - 5, 9], [cx - 9, -2], [cx - 1, 8]], g, 'cyl');
  });

  /** An orange tree, clipped round, in a gilded tub. */
  const treeArt = () => {
    const c = NT.Sprite.canvas(46, 78), x = c.getContext('2d'), rng = new Utils.Random(12), b = new PixelBuffer(46, 78);
    b.limb(23, 58, 23, 40, 3, [OAK[1], OAK[3], OAK[4]]);
    for (let i = 0; i < 260; i++) {
      const a = rng.range(0, TAU), r = Math.sqrt(rng.next()) * 17, px = 23 + Math.cos(a) * r, py = 24 + Math.sin(a) * r * 1.05, l = 0.5 + (Math.cos(a) * r * 0.5 - Math.sin(a) * r * 0.7) / 26;
      GA().leaf(b, px, py, rng.range(-1, 1), rng.range(-1, 0.4), rng.int(4, 6), LEAF.slice(clamp(Math.floor(l * 4), 0, 2)), 0.44);
    }
    for (const [ox, oy] of [[14, 18], [30, 14], [23, 28], [35, 27], [12, 32], [27, 37], [19, 9]]) {
      b.ellipse(ox, oy, 2.6, 2.6, C('#e8842a'));
      b.set(ox + 1, oy - 1, C('#ffd49a'));
      b.set(ox - 1, oy + 2, C('#a8521a'));
    }
    b.outline((k) => Color.darkenInt(k, 0.4));
    x.drawImage(b.toCanvas(), 0, 0);
    x.drawImage(model(28, 24, (R, M) => {
      const v = M('v', VERD), g = M('g', GOLD, { shine: 0.4 }), e = M('e', OAK);
      R.sphere(14, 5, 11, 2.6, e, 0.4);
      R.poly([[3, 4], [25, 4], [22, 21], [6, 21]], v, 'cyl');
      for (const [y, q] of [[4, 11.5], [12, 10], [20, 8.4]]) R.limb(14 - q, y, 14 + q, y, 1.2, 1.2, g);
    }), 9, 54);
    return c;
  };

  /** An urn on a pillar (k: 0 ferns in it, 1 white flowers). */
  const urnArt = (k) => {
    const c = NT.Sprite.canvas(40, 74), x = c.getContext('2d'), b = new PixelBuffer(40, 74), rng = new Utils.Random(90 + k);
    for (let i = 0; i < 40; i++) {
      const a = rng.range(-1.35, 1.35), len = rng.range(10, 21);
      ribbon(b, [[20, 30], [20 + Math.sin(a) * len * 0.6, 30 - Math.cos(a) * len * 0.8], [20 + Math.sin(a) * len, 30 - Math.cos(a) * len * 0.62 + Math.abs(a) * 5]], 0.5, () => LEAF[1 + (i % 4)]);
    }
    if (k) for (let i = 0; i < 20; i++) {
      const a = rng.range(-1.3, 1.3), r = rng.range(6, 20), fx = 20 + Math.sin(a) * r, fy = 28 - Math.cos(a) * r;
      b.ellipse(fx, fy, 2.4, 2.2, C('#ffffff'));
      b.set(fx | 0, fy | 0, C('#ffd84a'));
      b.set((fx | 0) - 1, (fy | 0) + 1, C('#c8ccd8'));
    }
    b.outline((q) => Color.darkenInt(q, 0.4));
    x.drawImage(b.toCanvas(), 0, 0);
    x.drawImage(model(32, 48, (R, M) => {
      const u = M('u', k ? VERD : ramp('#3a2430', '#6a4454', '#a07486', '#d0acb4', '#f4dcdc', '#ffffff'), { shine: 0.3 }), g = M('g', GOLD, { shine: 0.4 }), m = M('m', CREAM);
      R.poly([[8, 25], [24, 25], [23, 43], [9, 43]], m, 'cyl');
      R.poly([[5, 42], [27, 42], [27, 47], [5, 47]], m, 'flat', [0.2, -0.2]);
      R.poly([[6, 22], [26, 22], [26, 26], [6, 26]], m, 'flat', [0.2, -0.4]);
      R.sphere(16, 11, 11, 9, u);
      R.limb(16, 17, 16, 21, 3, 4.6, g);
      R.limb(5.4, 3.4, 26.6, 3.4, 1.8, 1.8, g);
      for (const s of [-1, 1]) R.limb(16 + s * 11, 6, 16 + s * 12, 12, 1.4, 1.2, g);
    }), 4, 26);
    return c;
  };

  /** A chair by the fire: high-backed, wings, green velvet, buttoned (facing right). */
  const chairArt = () => model(36, 52, (R, M) => {
    const v = M('v', VELVET), o = M('o', OAK, { shine: 0.2 }), g = M('g', GOLD, { shine: 0.4 });
    for (const x of [7, 27]) R.limb(x, 42, x + (x < 16 ? -1.5 : 1.5), 50, 2, 1.4, o);
    R.poly([[3, 6], [6, 1], [14, 2], [16, 30], [14, 40], [4, 40]], v, 'cyl');
    R.poly([[12, 28], [30, 28], [31, 34], [12, 35]], v, 'flat', [0.1, -0.5]);
    R.poly([[10, 34], [31, 34], [31, 43], [10, 43]], v, 'flat', [0.3, 0.1]);
    R.limb(10, 24, 26, 24, 3.2, 3.2, v);
    R.sphere(27, 24.6, 3.4, 3.8, g, 0.3);
    R.limb(4, 3, 14, 3, 1.4, 1.4, o);
    for (const [x, y] of [[9, 9], [9, 17], [12, 13], [7, 13]]) R.shade(x, y, 0.4);
    for (let x = 10; x < 31; x += 3) R.fix(x, 42, GOLD[4]);
  });

  /** Somebody's head and shoulders, in marble, on a pedestal (k: which of two). */
  const bustArt = (k) => model(34, 78, (R, M) => {
    const m = M('m', ramp('#5a5f58', '#868b80', '#b0b3a4', '#d6d6c8', '#f2f0e4', '#ffffff')), v = M('v', VERD), g = M('g', GOLD, { shine: 0.4 });
    R.poly([[8, 42], [26, 42], [25, 72], [9, 72]], v, 'cyl');
    R.poly([[5, 71], [29, 71], [29, 77], [5, 77]], m, 'flat', [0.2, -0.2]);
    R.poly([[5, 38], [29, 38], [27, 43], [7, 43]], m, 'flat', [0.2, -0.4]);
    R.limb(8, 46, 26, 46, 1, 1, g);
    R.poly([[6, 38], [8, 28], [14, 24], [21, 24], [27, 29], [28, 38]], m, 'cyl');
    R.limb(17, 27, 17, 20, 4, 3.6, m);
    R.sphere(17.5, 13, 7, 8.6, m);
    if (k) R.poly([[10, 10], [9, 26], [12, 28], [13, 10]], m, 'cyl');
    R.sphere(16.5, 8, 7.4, 5.4, m, 0, [0, -0.2]);
    R.limb(18.6, 12, 19.4, 15.4, 0.9, 1.3, m); // (a nose)
    for (const [x, y, k2] of [[15, 12, 0.42], [16, 12, 0.42], [15, 13, 0.7], [16, 13, 0.7], [21, 12, 0.42], [22, 12, 0.42], [21, 13, 0.7], [22, 13, 0.7], [18, 17, 0.6], [17, 19, 0.5], [18, 19, 0.45], [19, 19, 0.45], [20, 19, 0.5]]) R.shade(x, y, k2);
    for (let x = 11; x < 25; x++) R.shade(x, 9 + Math.abs(x - 17) * 0.15, 0.66);
    R.limb(11, 13.4, 9, 9.6, 1.2, 0.5, m); // (the ear: a point to it)
    R.shade(11, 13, 0.6);
    if (!k) for (const d of [-5, -2, 1, 4]) R.limb(17 + d, 5, 17 + d * 1.3, 0.5, 1.2, 0.6, g);
  });

  /** A candelabra for a table (its flames go on as they burn: CANDLES, where, from its middle at the foot). */
  const CANDLES = [[-9, -25], [0, -31], [9, -25]];
  const candlesArt = () => model(26, 34, (R, M) => {
    const g = M('g', GOLD, { shine: 0.5, gloss: 10 }), w = M('w', PAPER.concat([C('#fffaf0')]));
    R.sphere(13, 32, 6, 2, g);
    R.limb(13, 31, 13, 12, 1.4, 1.2, g);
    R.sphere(13, 22, 2.6, 2, g);
    for (const s of [-1, 1]) {
      R.limb(13, 21, 13 + s * 7, 20, 1.1, 1, g);
      R.limb(13 + s * 7, 20, 13 + s * 9, 15, 1, 1, g);
      R.limb(13 + s * 9, 14, 13 + s * 9, 10, 1.3, 1.3, w);
      R.sphere(13 + s * 9, 15, 2.6, 1.1, g);
    }
    R.sphere(13, 11, 2.8, 1.2, g);
    R.limb(13, 9, 13, 4, 1.3, 1.3, w);
  });

  /** Two candles on a gold leaf, for up on a pillar (its flames: SCONCE, where, from the middle of its top). */
  const SCONCE = [[-6, 2], [6, 2]];
  const sconceArt = () => model(20, 24, (R, M) => {
    const g = M('g', GOLD, { shine: 0.5, gloss: 10 }), w = M('w', PAPER.concat([C('#fffaf0')]));
    R.poly([[10, 5], [14, 12], [10, 22], [6, 12]], g, 'cyl');
    for (let y = 7; y < 21; y++) R.shade(10, y, 0.6);
    for (const s of [-1, 1]) {
      R.limb(10, 16, 10 + s * 6, 15, 1.1, 1, g);
      R.limb(10 + s * 6, 15, 10 + s * 6, 11, 1, 1, g);
      R.sphere(10 + s * 6, 10.6, 2.6, 1.1, g);
      R.limb(10 + s * 6, 9.6, 10 + s * 6, 5, 1.2, 1.2, w);
    }
  });

  /** A chandelier: two rings of candles on gold boughs, strings of crystal between (where its flames go: LAMPS, from the top of its chain). */
  const CHAIN = 26, LAMPS = [[-33, 24], [-22, 28], [-11, 31], [0, 32], [11, 31], [22, 28], [33, 24], [-17, 8], [-6, 11], [6, 11], [17, 8]].map(([x, y]) => [x, y + CHAIN]);
  const chandelierArt = () => {
    const w = 92, h = CHAIN + 66, cx = 46, c = NT.Sprite.canvas(w, h), x = c.getContext('2d'), top = CHAIN;
    x.drawImage(model(w, h, (R, M) => {
      const g = M('g', GOLD, { shine: 0.55, gloss: 10 }), k = M('k', ramp('#5a7a80', '#8ab0b0', '#c4e4dc', '#f0fff8', '#ffffff'), { shine: 0.7, gloss: 8 }), w2 = M('w', PAPER.concat([C('#fffaf0')])), i = M('i', IRON);
      for (let y = 0; y < top + 2; y += 4) R.limb(cx, y, cx, y + 2, 1.2, 1.2, i);
      R.sphere(cx, top + 4, 4, 3, g);
      R.limb(cx, top + 4, cx, top + 52, 1.8, 2.4, g);
      R.sphere(cx, top + 26, 5, 4.4, g);
      R.sphere(cx, top + 50, 6, 5, g);
      R.sphere(cx, top + 58, 2.4, 3.4, k);
      for (const s of [-1, 1]) {
        for (const [ax, ay, fx] of [[35, 38, 12], [23, 42, 8], [12, 45, 4]]) {
          R.limb(cx, top + 48, cx + s * fx, top + 53, 1.6, 1.4, g);
          R.limb(cx + s * fx, top + 53, cx + s * (ax - 3), top + ay + 6, 1.4, 1.2, g);
          R.limb(cx + s * (ax - 3), top + ay + 6, cx + s * (ax - 2), top + ay, 1.2, 1, g);
        }
        R.limb(cx, top + 27, cx + s * 10, top + 28, 1.3, 1.1, g);
        R.limb(cx + s * 10, top + 28, cx + s * 17, top + 19, 1.1, 1, g);
        R.limb(cx, top + 27, cx + s * 6, top + 20, 1.1, 1, g);
        for (let t = 0; t <= 1; t += 0.09) { // (the crystal: from the top ring down to the bottom one, and hung off it)
          R.sphere(cx + s * (17 + 16 * t), top + 19 + 18 * t + Math.sin(t * Math.PI) * 5, 1.3, 1.5, k);
          R.sphere(cx + s * (4 + 13 * t), top + 6 + 12 * t + Math.sin(t * Math.PI) * 4, 1.2, 1.3, k);
        }
      }
      for (const [lx, ly] of LAMPS) {
        const px = cx + lx, py = ly + 5;
        R.sphere(px, py + 4, 3, 1.4, g);
        R.limb(px, py + 3, px, py, 1.2, 1.2, w2);
        R.sphere(px, py + 9, 1, 2.2, k);
      }
    }, { ambient: 0.26 }), 0, 0);
    return c;
  };

  // --- close up, along the bottom -----------------------------------------------------------------------------------

  /** Something nearer than you, in shade: 'rope' (gold posts, a red rope slung between), 'urn', 'bench', 'fern'. */
  const NEAR = { rope: [150, 44], urn: [58, 62], bench: [120, 40], fern: [80, 50] };
  function nearArt(kind) {
    const [w, h] = NEAR[kind], b = new PixelBuffer(w, h), rng = new Utils.Random(7);
    const dim = (r, k = 0.52) => r.map((c) => mix(c, C('#0a1210'), k)), g = dim(GOLD, 0.3), v = dim(WINE, 0.4), l = dim(LEAF), o = dim(OAK), gr = dim(VELVET);
    if (kind === 'rope') {
      for (const px of [12, 74, 137]) {
        for (let y = 10; y < h; y++) for (let x = -2; x <= 2; x++) b.set(px + x, y, shade(g, 0.4 + x * 0.16, x, y));
        for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) if (x * x + y * y < 27) b.set(px + x, 6 + y, shade(g, 0.5 + x * 0.08 - y * 0.07, x, y));
        for (let x = -4; x <= 4; x++) for (const y of [12, 13]) b.set(px + x, y, g[y === 12 ? 5 : 2]);
      }
      for (const [a, z] of [[12, 74], [74, 137], [-50, 12], [137, 200]]) for (let x = a; x <= z; x++) {
        const t = (x - a) / (z - a), y = 14 + Math.sin(t * Math.PI) * 14;
        for (let k = -2; k <= 2; k++) b.set(x, Math.round(y + k), shade(v, 0.62 - k * 0.14 + ((x + k) % 4 === 0 ? 0.16 : 0), x, k));
      }
    } else if (kind === 'urn') {
      for (let i = 0; i < 46; i++) {
        const a = rng.range(-1.4, 1.4), len = rng.range(14, 30);
        ribbon(b, [[29, 36], [29 + Math.sin(a) * len * 0.6, 36 - Math.cos(a) * len * 0.9], [29 + Math.sin(a) * len, 36 - Math.cos(a) * len * 0.6 + Math.abs(a) * 6]], 0.8, () => l[1 + (i % 4)]);
      }
      for (let y = 34; y < h; y++) {
        const hw = y < 38 ? 17 : 15 * Math.sqrt(Math.max(0.05, 1 - ((y - 46) / 22) ** 2));
        for (let x = -Math.round(hw); x <= hw; x++) b.set(29 + x, y, shade(y < 38 ? g : gr, 0.4 + (x / hw) * 0.34 + (y === 34 ? 0.3 : 0), x, y));
      }
    } else if (kind === 'bench') {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const top = 4 + Math.round(Math.sin((x / w) * Math.PI) * -4);
        if (y < top) continue;
        if (y < top + 4) b.set(x, y, shade(g, 0.8 - (y - top) * 0.2, x, y));
        else if (y < 30) b.set(x, y, shade(v, 0.5 + Math.cos(((x % 14) - 7) * 0.4) * 0.12 - ((x % 14 === 7 && y % 9 === 4) ? 0.4 : 0), x, y));
        else if (y < 34 || x % 30 < 5) b.set(x, y, shade(o, 0.6 - (y - 30) * 0.03, x, y));
      }
    } else {
      for (let i = 0; i < 90; i++) {
        const a = rng.range(-1.5, 1.5), len = rng.range(18, 42), x0 = 40 + rng.range(-10, 10);
        ribbon(b, [[x0, h + 2], [x0 + Math.sin(a) * len * 0.5, h - Math.cos(a) * len * 0.85], [x0 + Math.sin(a) * len, h - Math.cos(a) * len * 0.7 + Math.abs(a) * 9]], 0.8, () => l[1 + (i % 4)]);
      }
    }
    b.outline((c) => Color.darkenInt(c, 0.4));
    return b.toCanvas();
  }

  // --- what moves ------------------------------------------------------------------------------------------------------

  const FLAME = ramp('#c8501a', '#ee8a2a', '#ffc24a', '#ffe88c', '#fffbe0');
  /** A candle's flame (f: 0-3), its foot at the bottom, in the middle. */
  function flameArt(f) {
    const b = new PixelBuffer(5, 7), lean = [0, 1, 0, -1][f], tall = [6, 5, 7, 5][f];
    for (let k = 0; k < tall; k++) {
      const t = k / tall, half = t < 0.35 ? 1.3 : 1.3 * (1 - (t - 0.35) / 0.65), x = 2 + Math.round(lean * t);
      for (let q = -Math.round(half); q <= half; q++) b.set(x + q, 6 - k, q ? FLAME[2] : t < 0.2 ? FLAME[1] : t < 0.6 ? FLAME[4] : FLAME[3]);
    }
    return b.toCanvas();
  }

  /** The fire in the hearth (f: 0-7), its foot at the bottom, in the middle. */
  const FIRE = 8;
  function fireArt(f) {
    const w = 46, h = 38, b = new PixelBuffer(w, h), t = (f / FIRE) * TAU, noise = FA().noise2;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = (x + 0.5 - w / 2) / (w / 2), v = 1 - y / h; // (v: 0 at the logs)
      const tongues = 0.52 + 0.24 * Math.sin(u * 7 + Math.sin(t) * 0.9) + 0.16 * Math.sin(u * 13 - t * 2 + 1) + (noise(x * 0.3, y * 0.18 + f * 5, 3) - 0.5) * 0.3;
      const heat = tongues * (1 - u * u) * 1.18 - v;
      if (heat <= 0) continue;
      b.set(x, y, shade(FLAME, 0.05 + heat * 1.9 - v * 0.3, x, y));
    }
    for (let i = 0; i < 5; i++) { // (sparks)
      const v = (f / FIRE + hash2(i, 5)) % 1;
      b.set(Math.round(w / 2 + (hash2(i, 7) - 0.5) * 30 + Math.sin(v * 9 + i) * 2), Math.round((1 - v) * (h - 2)), FLAME[v > 0.6 ? 1 : 3]);
    }
    return b.toCanvas();
  }

  /** The clock's pendulum (f: -4 to 4, how far over), hung from the top, in the middle. */
  function pendulumArt(f) {
    const b = new PixelBuffer(13, 36);
    for (let y = 0; y < 28; y++) b.set(6 + Math.round((f * y) / 28), y, GOLD[3]);
    for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) if (x * x + y * y < 11) b.set(6 + f + x, 30 + y, GOLD[x + y < -1 ? 5 : x + y > 2 ? 2 : 4]);
    return b.toCanvas();
  }

  /** The light down from window i, in its colours, for adding over everything: slanting off to the left, thinning out as it goes. */
  function shaftArt(i) {
    const w = 190, h = 270, b = new PixelBuffer(w, h), G = glassArt(i);
    for (let y = 0; y < h; y++) {
      const t = y / h;
      for (let x = 0; x < w; x++) {
        const u = (x - (w - 44 - t * 62)) / (37 + t * 14); // (across it: -1 to 1)
        if (Math.abs(u) > 1) continue;
        const bar = Math.abs(Math.abs(u) - 0.34) < 0.05 ? 0.3 : 1, edge = Math.min(1, (1 - Math.abs(u)) * 4), k = (0.2 + 0.8 * Math.sin(Math.min(1, t * 2.2) * Math.PI * 0.5)) * (1 - t) * bar * edge;
        const g = G.get(Math.round(39 + u * 34), Math.round(60 + t * 100)) || C('#e8f4c8'), c = g === LEAD ? C('#c8d8a8') : g, v = k * 0.62;
        if (v * 4 < bayer(x, y) * 0.5) continue;
        b.set(x, y, mix(C('#000000'), mix(c, C('#fff6d0'), 0.55), Math.round(v * 6) / 6));
      }
    }
    return b.toCanvas();
  }

  NT.CastleHall = {
    HALL, BAYS, LAMPS, CANDLES, SCONCE, CHAIN, FIRE,
    art: () => kept('hall', hallArt),
    armour: () => kept('armour', armourArt),
    tree: () => kept('tree', treeArt),
    urn: (k) => kept('urn' + k, () => urnArt(k)),
    chair: () => kept('chair', chairArt),
    bust: (k) => kept('bust' + k, () => bustArt(k)),
    candles: () => kept('candles', candlesArt),
    sconce: () => kept('sconce', sconceArt),
    chandelier: () => kept('chandelier', chandelierArt),
    near: (kind) => kept('near' + kind, () => nearArt(kind)),
    flame: (f) => kept('flame' + (f & 3), () => flameArt(f & 3)),
    fire: (f) => kept('fire' + (f % FIRE), () => fireArt(f % FIRE)),
    pendulum: (f) => kept('pendulum' + f, () => pendulumArt(f)),
    shaft: (i) => kept('shaft' + i, () => shaftArt(i)),
    // (for the training grounds: js/art/castle-grounds.js)
    tools: { shade, mix, pointed, smooth, ribbon, model, frame, CREAM, VERD, GOLD, WINE, VELVET, OAK, STEEL, IRON, LEAF, PAPER },
  };
})(window.NT);
