/*
 * The game's songs as records, for the record room (js/world/record-room.js): a sleeve for each, S px square, and the
 * record in it, drawn in code.
 *
 *   the sleeves   the menu's songs have the title's face on them, dressed for each (as it is; in star shades; out
 *                 dancing; in a hat, with a saxophone); the class select, the four classes; and the rest what's where
 *                 they play: the desert, the frostlands, the goblins, the forest (and the forest once it's gone dark),
 *                 you in a hedge, the castle, the arcane dimension. A song that hasn't got one of its own yet (SLEEVES,
 *                 by the song's id) gets stripes, in colours of its own.
 *   the record    black, grooved, a label in its song's colours with a mark on it, so you can see it going round
 *
 * NT.RecordArt: S; of(song) -> { sleeve (a canvas), light (the colour the room goes for it), a, b (its label's two) };
 * make(song) -> the same, painted a bit each step (a sleeve that's a lot of work can yield: its paint() is a generator);
 * record(song) -> it from above, flat, D px across; spinning(song, rx, ry) -> TURNS pictures of it lying on the deck,
 * once round.
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer, Utils } = NT;
  const C = (h) => Color.toInt(h);
  const { clamp, TAU, hash1, hash2 } = Utils;
  const bayer = PixelBuffer.bayer;
  const ramp = (...a) => a.map(C);

  const S = 48; // a sleeve
  const D = 84; // a record
  const TURNS = 40;
  const INK = C('#1b1420'), WHITE = C('#ffffff');

  /** A step of a ramp (dark to light) by how lit it is, 0-1, dithered between one and the next. */
  function shade(r, L, x, y) {
    const t = clamp(L, 0, 1) * (r.length - 1);
    let k = Math.floor(t);
    if (t - k > bayer(x, y)) k++;
    return r[Math.min(r.length - 1, k)];
  }

  /** Every pixel of a sleeve, by a function. */
  const each = (b, fn) => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const c = fn(x, y);
      if (c) b.set(x, y, c);
    }
  };

  /** Everything under a line (top(x)), by a function: fn(x, y, how far down from the line). */
  const under = (b, top, fn) => {
    for (let x = 0; x < S; x++) {
      const t = Math.round(top(x));
      for (let y = Math.max(0, t); y < S; y++) {
        const c = fn(x, y, y - t);
        if (c) b.set(x, y, c);
      }
    }
  };

  const drawn = (b, x, y, rows, map) => b.template(rows, map, x, y);

  // --- who's on them ---------------------------------------------------------------------------------------

  const SKIN = ramp('#8d86a4', '#c3bdd2', '#e8e4ee', '#ffffff');

  /** The title's face: round, white, unbothered. eyes: false to leave them to whoever's dressing it. */
  function face(b, cx, cy, r, { eyes = true, mouth = true } = {}) {
    b.ellipse(cx, cy, r + 1.6, r + 1.6, INK);
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
      const u = (x + 0.5 - cx) / r, v = (y + 0.5 - cy) / r, d = u * u + v * v;
      if (d <= 1) b.set(x, y, shade(SKIN, 1.18 - Math.max(0, u * 0.5 + v * 0.62) * d * 0.9, x, y));
    }
    const e = Math.max(2, Math.round(r * 0.24)), gap = Math.round(r * 0.44), ey = Math.round(cy - r * 0.32);
    if (eyes) for (const x of [cx - gap - e / 2, cx + gap - e / 2]) b.rect(Math.round(x), ey, e, e, INK);
    if (mouth) b.rect(Math.round(cx - r * 0.42), Math.round(cy + r * 0.3), Math.round(r * 0.84), Math.max(1, Math.round(r * 0.13)), INK);
  }

  const YOU = ['.####.', '######', '######', '######', '.####.', '..##..', '.####.', '######', '#.##.#', '..##..', '.#..#.', '.#..#.'];
  /** You, small, from however far off, stood at (x, y); edge: the colour round you (whatever's behind you, darker). */
  function you(b, x, y, edge, dressed = null) {
    const m = new PixelBuffer(S, S);
    m.template(YOU, { '#': WHITE }, x - 3, y - YOU.length);
    m.rect(x + 1, y - 10, 1, 2, INK); // (looking where you're going)
    if (dressed) dressed(m, x - 3, y - YOU.length);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) if (m.get(i, j) === WHITE && (i === x - 3 || !m.get(i, j + 1))) m.set(i, j, SKIN[2]);
    m.outline(C(edge));
    b.blit(m, 0, 0);
  }

  /** Someone out of the game, as they are in it: a frame of their rig, feet at (x, y). as(colour): what to have for that one. */
  function stamp(b, f, x, y, as = (c) => c) {
    const { width: w, height: h } = f.canvas, d = new Uint32Array(f.canvas.getContext('2d').getImageData(0, 0, w, h).data.buffer), mine = new Map();
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const c = d[j * w + i] >>> 0;
      if (c >>> 24 < 128) continue;
      if (!mine.has(c)) mine.set(c, as(c));
      b.set(x - f.ax + i, y - f.ay + j, mine.get(c));
    }
  }

  /** A colour, k of the way to another. */
  const toward = (c, hex, k) => C(Color.mix(Color.intToHex(c), hex, k));

  // --- the sleeves -----------------------------------------------------------------------------------------

  const SLEEVES = {
    /** The main theme: the face, and the sun coming up behind it. */
    main: {
      light: '#ffc24a', a: '#ffcc4d', b: '#e2574c',
      paint(b) {
        const GOLD = ramp('#c0741c', '#e2952a', '#f6b83c', '#ffd45c', '#ffe88c'), RED = ramp('#8c2a34', '#b63c3a', '#d8543e', '#ec7446', '#f6985a');
        each(b, (x, y) => {
          const dx = x + 0.5 - 24, dy = y + 0.5 - 27, a = (Math.atan2(dy, dx) / TAU + 1) * 18, r = Math.hypot(dx, dy) / 34;
          return shade(Math.floor(a) % 2 ? GOLD : RED, 0.95 - r * 0.85, x, y);
        });
        face(b, 24, 25, 13);
        // (its two stars, and a band along the bottom)
        for (const [x, y] of [[6, 8], [41, 8]]) drawn(b, x - 2, y - 2, ['..#..', '.###.', '#####', '.###.', '..#..'], { '#': C('#fff6d8') });
        b.rect(0, 42, S, 6, INK);
        for (let x = 1; x < S; x += 4) b.rect(x, 44, 2, 2, (x >> 2) % 2 ? C('#ffd45c') : C('#d8543e'));
      },
    },

    /** Funktastic: star shades, and stripes that go round the corner. */
    funktastic: {
      light: '#ff8a3c', a: '#f28a2e', b: '#7a2e1e',
      paint(b) {
        const BANDS = [ramp('#4a1a14', '#6a2a1c', '#843822'), ramp('#8e2a1c', '#b83c24', '#d6542e'), ramp('#c4581c', '#e67a28', '#f89a3e'), ramp('#c08a1e', '#e4ae34', '#f8cc58'), ramp('#3a6a5e', '#4e8a78', '#6eac94')];
        const CREAM = ramp('#dcbf8a', '#ecd6a4', '#f8e8c0');
        each(b, (x, y) => {
          const cx = 14, cy = 50, r = x < cx ? cy - y : Math.hypot(x + 0.5 - cx, y + 0.5 - cy), k = Math.floor((r - 14) / 6);
          if (k < 0) return shade(CREAM, 0.3 + r * 0.02, x, y);
          if (k > 4) return shade(CREAM, 0.9 - (r - 44) * 0.05, x, y);
          const f = (r - 14) / 6 - k;
          return shade(BANDS[k], 0.95 - f * 0.8, x, y);
        });
        face(b, 27, 24, 12, { eyes: false });
        const star = ['.....#.....', '.....#.....', '....#p#....', '..###p###..', '##ppppppp##', '.##pPPpp##.', '..#pPppp#..', '..#pp#pp#..', '.#pp###pp#.', '.###...###.'];
        const map = { '#': INK, p: C('#e8407e'), P: C('#ff9cc0') };
        drawn(b, 16, 16, star, map);
        drawn(b, 27, 16, star, map);
        b.hline(23, 30, 31, INK); // (a bit of a smirk)
        b.set(31, 30, INK);
      },
    },

    /** Get a groove-on: the dance floor, the mirror ball, and the pose. */
    groove: {
      light: '#ff5cc0', a: '#ff5cc0', b: '#4a2a9c',
      paint(b) {
        const NIGHT = ramp('#160a2c', '#2a1250', '#481c78', '#6c2a9c');
        const LIT = [ramp('#7a1a5e', '#d8348c', '#ff7ac0'), ramp('#1c4a7e', '#2e9ad0', '#8ce4f8'), ramp('#7a5a14', '#e8b42e', '#fff0a0'), ramp('#3a1c7e', '#7a48dc', '#bc9cff')];
        // the lights off the ball, then the ball
        each(b, (x, y) => {
          const dx = x + 0.5 - 13, dy = y + 0.5 - 9, a = Math.atan2(dy, dx), r = Math.hypot(dx, dy), beam = Math.sin(a * 11 + 0.6) > 0.55 ? 0.42 : 0;
          return shade(NIGHT, 0.24 + beam * (1 - r / 60) + (y / S) * 0.3, x, y);
        });
        // the floor: squares, going away, some of them lit
        for (let y = 33; y < S; y++) for (let x = 0; x < S; x++) {
          const z = 10 / (y - 28), u = (x + 0.5 - 24) * z * 0.18, i = Math.floor(u + 50), j = Math.floor(z * 5.2 + 0.2), edge = u + 50 - i;
          const c = LIT[(i * 5 + j * 3) % 4];
          b.set(x, y, edge < z * 0.17 ? NIGHT[0] : shade(c, hash2(i, j + 7) > 0.4 ? 0.5 + (y - 33) * 0.03 : 0.12, x, y));
        }
        b.hline(0, S - 1, 33, NIGHT[0]);
        b.vline(13, 0, 3, C('#c8b8e8'));
        for (let y = 3; y < 16; y++) for (let x = 6; x < 20; x++) {
          const u = (x + 0.5 - 13) / 6.4, v = (y + 0.5 - 9.5) / 6.4;
          if (u * u + v * v > 1) continue;
          const t = hash2(x >> 1, (y >> 1) + 3), l = 0.45 - u * 0.3 - v * 0.35 + (t - 0.5) * 0.7;
          b.set(x, y, shade(ramp('#3a3460', '#6e6aa0', '#a8b0d8', '#e8f0ff', '#ffffff'), l, x, y));
        }
        // you: one hand up, one on the hip, the floor's light on you
        const P = [];
        const limb = (pts, w) => pts.slice(1).forEach((p, i) => P.push([pts[i], p, w]));
        limb([[29, 25], [35, 17], [40, 9]], 3); // the arm that's up
        limb([[24, 25], [19, 29], [23, 32]], 3); // the other
        limb([[27, 24], [26, 33]], 6);
        limb([[25, 33], [21, 38], [20, 44]], 3);
        limb([[28, 33], [32, 38], [35, 44]], 3);
        for (const [[x0, y0], [x1, y1], w] of P) for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) b.limb(x0 + ox, y0 + oy, x1 + ox, y1 + oy, w, INK);
        b.ellipse(25, 16, 7.4, 7.2, INK);
        for (const [[x0, y0], [x1, y1], w] of P) b.limb(x0, y0, x1, y1, w, WHITE);
        b.ellipse(25, 16, 6, 5.8, WHITE);
        for (const [x, y, c] of [[20, 43, '#ffb0dc'], [20, 42, '#ffb0dc'], [35, 43, '#a8e4ff'], [34, 42, '#a8e4ff'], [24, 31, '#e4c8f4'], [25, 32, '#e4c8f4'], [21, 19, '#e4c8f4'], [22, 20, '#e4c8f4'], [23, 21, '#e4c8f4']]) b.paint(x, y, C(c));
        b.rect(26, 14, 2, 2, INK);
        b.rect(30, 14, 1, 2, INK);
        b.hline(27, 29, 18, INK);
      },
    },

    /** Jazz-like: late, blue, and a saxophone. */
    jazz: {
      light: '#5c9cff', a: '#4a86e8', b: '#e4b43c',
      paint(b) {
        const BLUE = ramp('#0a1230', '#122050', '#1c3474', '#2c5098', '#4878bc');
        const GOLD = ramp('#6a3e10', '#a8681c', '#dc9c30', '#f8cc5c', '#fff0ac');
        each(b, (x, y) => shade(BLUE, 0.42 - y * 0.006 + (x + y > 62 ? 0.16 : 0), x, y));
        // shapes cut out of paper, the way they did: a moon, and two blocks not quite straight
        b.poly([[0, 34], [20, 31], [18, 48], [0, 48]], C('#b8482e'));
        b.poly([[33, 0], [48, 0], [48, 17], [36, 14]], C('#1f7a78'));
        b.ellipse(31, 17, 13, 13, C('#f2dfa8'));
        b.ellipse(31, 17, 11.4, 11.4, C('#fbeecb'));
        // the sax: down, round the bottom and up into the bell
        const PATH = [[24, 26, 1.1], [28, 23.4, 1.3], [31, 25, 1.6], [31.6, 30, 1.9], [32, 36, 2.3], [34, 41, 2.8], [38, 42, 3.3], [41, 37, 4], [42, 31, 5]];
        const along = (fn) => {
          for (let i = 0; i < PATH.length - 1; i++) for (let t = 0; t < 1; t += 0.06) {
            const [p, q] = [PATH[i], PATH[i + 1]];
            fn(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t);
          }
        };
        along((x, y, r) => b.ellipse(x, y, r + 1.2, r + 1.2, INK));
        b.ellipse(42.6, 28.6, 6.6, 3.4, INK);
        along((x, y, r) => {
          for (let v = -r; v <= r; v += 0.5) for (let u = -r; u <= r; u += 0.5) if (u * u + v * v <= r * r) b.set(x + u, y + v, shade(GOLD, 0.62 - (u + v * 0.4) / r * 0.42, Math.floor(x + u), Math.floor(y + v)));
        });
        b.ellipse(42.6, 28.6, 5.4, 2.4, GOLD[3]);
        b.ellipse(42.6, 28.8, 3.8, 1.3, GOLD[0]);
        for (const [x, y] of [[34, 28], [34, 32], [35, 36]]) {
          b.rect(x - 1, y, 3, 2, INK);
          b.set(x, y, GOLD[4]);
        }
        // the one playing it: the hat's brim down over one eye
        face(b, 16, 24, 9, { eyes: false, mouth: false });
        b.rect(18, 22, 2, 2, INK);
        b.hline(21, 23, 27, INK);
        b.poly([[5, 17], [9, 15], [10, 7], [21, 6], [23, 14], [28, 16], [26, 20], [6, 21]], INK);
        b.poly([[10, 15], [11, 8], [20, 7], [22, 14]], C('#2e3a62'));
        b.poly([[9, 15], [22, 13], [23, 16], [9, 18]], C('#d0483a'));
        b.line(7, 18, 26, 17, C('#46568a'));
        b.line(12, 9, 19, 8, C('#46568a'));
        // a couple of notes getting away
        drawn(b, 3, 4, ['.##', '.#.', '.#.', '##.', '##.'], { '#': C('#fbeecb') });
      },
    },

    /** Class select: the four of them, a corner each. */
    'class-select': {
      light: '#ff5a50', a: '#e2483c', b: '#3f7cf0',
      paint(b) {
        NT.Classes.list.forEach(({ id, color }, i) => {
          const X = (i % 2) * 24, Y = (i >> 1) * 24, r = Color.ramp(color, 3, 1, 0.1).map(C);
          for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) {
            const d = Math.hypot(x - 11.5, y - 11.5) / 17;
            b.set(X + x, Y + y, shade(r, 0.98 - d * 0.75, X + x, Y + y));
          }
          // (the class's own symbol, off the skill tree)
          const im = NT.SkillTreeScreen.icon(NT.SkillTreeScreen.SYMBOL[id], '#ffffff'), g = im.getContext('2d').getImageData(0, 0, im.width, im.height);
          const ox = X + Math.round((24 - im.width) / 2), oy = Y + Math.round((24 - im.height) / 2), on = (x, y) => x >= 0 && y >= 0 && x < im.width && y < im.height && g.data[(y * im.width + x) * 4 + 3] > 0;
          for (let y = -1; y <= im.height; y++) for (let x = -1; x <= im.width; x++) {
            if (on(x, y)) b.set(ox + x, oy + y, WHITE);
            else if (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1)) b.set(ox + x, oy + y, r[0]);
          }
        });
        b.vline(23, 0, 47, INK);
        b.vline(24, 0, 47, INK);
        b.hline(0, 47, 23, INK);
        b.hline(0, 47, 24, INK);
        b.poly([[24, 17], [31, 24], [24, 31], [17, 24]], INK);
        b.poly([[24, 19], [29, 24], [24, 29], [19, 24]], C('#ffd45c'));
      },
    },

    /** Marifad desert: the sun, the mesas, and a long way to go. */
    'marifad-desert': {
      light: '#ffa04a', a: '#e89a48', b: '#7c3a5a',
      paint(b) {
        const SKY = ramp('#3e78c0', '#6ca4d8', '#b4d4dc', '#f6e2ae', '#fcc87a', '#f49a58');
        const SUN = ramp('#ffb84a', '#ffd870', '#fff2b4', '#fffdea');
        const SAND = ramp('#8a4a2c', '#b46c38', '#d89048', '#eeb464', '#fcd894');
        each(b, (x, y) => shade(SKY, y / 30, x, y));
        b.ellipse(33, 17, 10.5, 10.5, C('#fce08c'));
        for (let y = 7; y < 28; y++) for (let x = 22; x < 44; x++) {
          const d = Math.hypot(x + 0.5 - 33, y + 0.5 - 17) / 9.4;
          if (d < 1) b.set(x, y, shade(SUN, 1.2 - d * 0.9, x, y));
        }
        // the mesas, far and near
        const mesa = (x0, x1, top, r, lean) => {
          for (let y = top; y < 34; y++) {
            const k = (y - top) * lean;
            for (let x = Math.round(x0 - k); x <= x1 + k; x++) b.set(x, y, y === top ? r[3] : shade(r, 0.62 - ((x - x0) / (x1 - x0)) * 0.42 - (hash2(x >> 1, 4) - 0.5) * 0.3 - ((y - top) % 5 === 4 ? 0.16 : 0), x, y));
          }
        };
        mesa(-4, 5, 20, ramp('#6a4878', '#8c6290', '#b084a6', '#d0a8b8'), 0.2);
        mesa(39, 52, 23, ramp('#6a4878', '#8c6290', '#b084a6', '#d0a8b8'), 0.2);
        mesa(21, 28, 25, ramp('#7a3420', '#a84e2c', '#cc6e3c', '#e89658'), 0.3);
        // the dunes: one behind another, the light on one side of each
        under(b, (x) => 31 + Math.sin(x * 0.13 + 0.6) * 2.2, (x, y, d) => shade(SAND, 0.86 - d * 0.05 + Math.cos(x * 0.13 + 0.6) * 0.14, x, y));
        const crest = (x) => 38 - Math.max(0, 1 - Math.abs(x - 15) / 20) * 6;
        under(b, crest, (x, y, d) => shade(SAND, x < 15 + d * 0.7 ? 0.98 - d * 0.03 : 0.42 - d * 0.012, x, y));
        for (let y = 38; y < 47; y += 3) for (let x = 0; x < 17; x++) if ((x + y) % 7 < 4) b.set(x, y + ((x + y) % 9 < 3 ? 1 : 0), SAND[2]);
        // you, on top of it, and the footprints up to you
        you(b, 15, 33, '#7a4a3c', (m, x, y) => m.rect(x, y + 3, 6, 2, C('#c84a3a'))); // (the mask on)
        for (const [x, y] of [[11, 36], [8, 38], [6, 41], [3, 43]]) b.hline(x, x + 1, y, SAND[0]);
      },
    },

    /** Glacial frostlands: peaks, pines, snow going sideways. */
    'glacial-frostlands': {
      light: '#9cd8ff', a: '#a8dcf8', b: '#3a5a9c',
      paint(b) {
        const SKY = ramp('#5c7cb0', '#84a2cc', '#aac4e2', '#cfe0f0', '#e8f2fa');
        const ROCK = ramp('#3c5488', '#5c78aa', '#8aa6cc', '#c4d8ee', '#f4faff');
        const SNOW = ramp('#7e9cca', '#a8c2e2', '#d0e0f2', '#eef5fc', '#ffffff');
        each(b, (x, y) => shade(SKY, y / 34, x, y));
        const peak = (px, py, w, l) => {
          for (let y = py; y < 36; y++) {
            const k = (y - py) * w;
            for (let x = Math.round(px - k); x <= px + k; x++) {
              const side = x - px + Math.sin(y * 0.9) * 1.6, cap = y - py < 6 + Math.sin(x * 1.3) * 2.5;
              b.set(x, y, shade(ROCK, (side < 0 ? 0.62 : 0.2) + (cap ? 0.36 : 0) + l + (y > 28 ? (y - 28) * 0.05 : 0), x, y));
            }
          }
        };
        peak(38, 12, 0.85, 0.12);
        peak(8, 14, 0.9, 0.14);
        peak(22, 5, 0.86, 0);
        // the pines along the foot of them, snowed on
        const pine = (x, y, h) => {
          for (let k = 0; k < h; k++) {
            const half = Math.floor(((k % 4) + 1) * 0.6 + k * 0.28);
            for (let u = -half; u <= half; u++) b.set(x + u, y - h + k, k % 4 === 0 || (u < 0 && k % 4 === 1) ? SNOW[4] : u > 0 ? C('#24405c') : C('#3a6078'));
          }
        };
        for (const [x, h] of [[2, 9], [9, 12], [15, 8], [32, 8], [38, 13], [45, 10]]) pine(x, 37, h);
        under(b, (x) => 36 + Math.sin(x * 0.16) * 1.4, (x, y, d) => shade(SNOW, 0.92 - d * 0.035 + Math.sin(x * 0.2 + y * 0.5) * 0.08, x, y));
        // you, in the blanket, and the way you came
        you(b, 25, 43, '#34486c', (m, x, y) => {
          m.rect(x, y + 5, 6, 5, C('#b02c3c'));
          m.vline(x, y + 5, y + 9, C('#7c2034'));
          m.hline(x + 1, x + 5, y + 5, C('#e0606a'));
        });
        for (const [x, y] of [[19, 43], [16, 44], [12, 44], [8, 46]]) b.hline(x, x + 1, y, SNOW[1]);
        // the snow
        for (let i = 0; i < 46; i++) {
          const x = Math.floor(hash1(i * 3.1) * S), y = Math.floor(hash1(i * 7.7 + 2) * S);
          b.set(x, y, WHITE);
          if (i % 3 === 0) b.set(x + 1, y, WHITE);
        }
      },
    },

    /** Goblin wave: one's bad enough, and there's more behind it. */
    'goblin-wave': {
      light: '#5ce0d0', a: '#8cc4ae', b: '#1f5a78',
      *paint(b) {
        const CAVE = ramp('#060e1c', '#0c1c34', '#143050', '#1f4c70', '#3078a0', '#6cc4dc');
        const G = ramp('#1e4440', '#36685c', '#5c9880', '#8cc4ae', '#b8e4cc');
        // the cave, lit blue from either side
        each(b, (x, y) => {
          const l = Math.exp(-(((x - 4) ** 2 + (y - 7) ** 2) / 150)) + Math.exp(-(((x - 44) ** 2 + (y - 7) ** 2) / 150)), haze = Math.exp(-(((x - 24) ** 2) / 420 + ((y - 25) ** 2) / 130));
          return shade(CAVE, 0.14 + l * 0.6 + haze * 0.62, x, y);
        });
        for (const x of [4, 43]) {
          b.vline(x, 11, 22, C('#4a3428'));
          b.vline(x + 1, 11, 22, C('#2e2018'));
          drawn(b, x - 1, 3, ['..#.', '.##.', '.##.', '#WW#', '#WW#', '.##.'], { '#': C('#4ab4e8'), W: C('#e4faff') });
        }
        // the ground, then them: the ones behind, going off into the dark, and the front of it
        under(b, (x) => 42 + Math.sin(x * 0.4), (x, y, d) => shade(CAVE, 0.62 - d * 0.06 + (hash2(x, y) - 0.5) * 0.16, x, y));
        const some = (kind, tint, anim, k, x, y, dark = 0) => {
          const rig = NT.CaveFoesArt.rig(kind, tint), f = rig.frame(anim, Math.floor(rig.anim(anim).frames.length * k), 1);
          stamp(b, f, x, y, dark ? (c) => (Color.intToHex(c) === '#ffd23a' ? c : toward(c, '#0c1c34', dark)) : undefined);
        };
        for (const one of [
          ['club', 2, 'run', 0.5, 2, 38, 0.8], ['thrower', 3, 'run', 0, 15, 37, 0.8], ['spear', 2, 'run', 0.25, 28, 38, 0.8], ['club', 2, 'run', 0.75, 41, 37, 0.8],
          ['thrower', 2, 'run', 0.75, 9, 45, 0.12], ['club', 0, 'run', 0.25, 29, 46],
        ]) {
          yield null;
          some(...one);
        }
        // the ice hanging off the roof
        for (const [x, n] of [[10, 4], [15, 7], [21, 5], [27, 8], [33, 4], [37, 6]]) for (let k = 0; k < n; k++) {
          b.set(x, k, CAVE[4]);
          if (k < n - 2) b.set(x + 1, k, CAVE[5]);
        }
      },
    },

    /** Greenever forest: trees you can't see the top of. */
    'greenever-forest': {
      light: '#7ee07a', a: '#5cbc5c', b: '#6a4a2c',
      paint(b) {
        const HAZE = ramp('#2c6a44', '#4a9058', '#76b468', '#a8d482', '#d8f0a8', '#f6ffd4');
        const BARK = ramp('#1c120c', '#38241a', '#583a26', '#7c5636', '#a47a4c');
        const LEAF = ramp('#0e2a1a', '#1a4628', '#2c6a34', '#4c943e', '#80c050');
        // the haze, and the light coming down through it
        each(b, (x, y) => {
          const s = (x + y * 0.55) % 17, beam = s < 6 ? 0.2 * Math.sin((s / 6) * Math.PI) : 0;
          return shade(HAZE, 0.72 - Math.abs(x - 26) * 0.012 - y * 0.006 + beam, x, y);
        });
        const trunk = (cx, w, r, l) => {
          for (let y = 0; y < 42; y++) {
            const half = w / 2 + (y > 32 ? ((y - 32) ** 2) * 0.05 : 0);
            for (let x = Math.round(cx - half); x < cx + half; x++) {
              const u = (x + 0.5 - cx) / half;
              b.set(x, y, shade(r, 0.52 - u * 0.36 + l + (hash2(x, y >> 3) - 0.5) * 0.36, x, y));
            }
          }
        };
        const FAR = ramp('#3c7a4c', '#549458', '#74ae66');
        for (const [x, w] of [[14, 3], [20, 2], [31, 3], [38, 2]]) trunk(x, w, FAR, 0);
        trunk(7, 11, BARK, 0);
        trunk(42, 14, BARK, -0.08);
        // moss up the big ones; leaves over the top
        for (let i = 0; i < 80; i++) {
          const x = i % 2 ? 2 + hash1(i) * 8 : 36 + hash1(i) * 10, y = 8 + hash1(i + 90) * 32;
          b.set(x, y, LEAF[2 + (i % 3)]);
          b.set(x, y + 1, LEAF[2]);
        }
        for (let i = 0; i < 150; i++) {
          const x = hash1(i * 1.7) * 50 - 1, y = hash1(i * 2.3 + 5) ** 1.6 * 12 * (0.55 + Math.abs(x - 24) / 34);
          b.rect(x, y, 2, 1, LEAF[Math.floor(hash1(i + 40) * 4.9)]);
        }
        // the ground: ferns and grass, a path of light
        under(b, (x) => 39 + Math.sin(x * 0.3) * 1.2, (x, y, d) => shade(LEAF, 0.56 + (Math.abs(x - 25) < 9 ? 0.26 : 0) - d * 0.05, x, y));
        for (let x = 0; x < S; x++) {
          const h = Math.floor(hash1(x + 3) * 4);
          for (let k = 0; k < h; k++) b.set(x, 39 - k + Math.round(Math.sin(x * 0.3)), LEAF[2 + (x % 3)]);
        }
        you(b, 25, 43, '#1a4628');
        for (const [x, y] of [[29, 34], [30, 35], [30, 36], [30, 37], [30, 38], [29, 39]]) b.set(x, y, BARK[1]); // (the bow)
      },
    },

    /** ...and the same, round the back of the castle, once the light's gone: black fog, ellia, and something looking. */
    'greenever-forest-altered': {
      light: '#f04458', a: '#6a4a9c', b: '#ff4a3a',
      paint(b) {
        const HAZE = ramp('#06050c', '#110d1c', '#201832', '#34264c', '#4e3a6c', '#6e548e');
        const BARK = ramp('#040308', '#0c0912', '#17111e', '#251c30', '#382c44');
        const FAR = ramp('#120d1c', '#1b142a', '#271e3a');
        const FOG = ramp('#030206', '#0a0710', '#16101f', '#261c36', '#3c2d52');
        // the haze: what light there is, low down in the middle of it
        each(b, (x, y) => shade(HAZE, 0.86 - Math.abs(x - 24) * 0.018 - Math.abs(y - 27) * 0.02, x, y));
        const trunk = (cx, w, r, l) => {
          for (let y = 0; y < 42; y++) {
            const half = w / 2 + (y > 32 ? ((y - 32) ** 2) * 0.05 : 0);
            for (let x = Math.round(cx - half); x < cx + half; x++) b.set(x, y, shade(r, 0.52 + ((x + 0.5 - cx) / half) * 0.36 + l + (hash2(x + 7, y >> 3) - 0.5) * 0.36, x, y));
          }
        };
        // (the green one's trees, from the other side)
        for (const [x, w] of [[33, 3], [27, 2], [16, 3], [10, 2]]) trunk(x, w, FAR, 0);
        // what's in there with you
        for (let y = 8; y < 27; y++) for (let x = 20; x < 41; x++) {
          const u = (x - 30) / 10, v = (y - 17) / 8, d = 1 - (u * u + v * v);
          if (d > 0 && d * 0.75 > bayer(x, y)) b.set(x, y, C(d > 0.62 ? '#7a1a34' : '#4a1430'));
        }
        const EYES = ['RR....RR', '#RRR..RRR#', '.#ORR....RRO#.', '..#RO....OR#..'];
        EYES.forEach((row, i) => {
          const x0 = 30 - (row.length >> 1);
          for (let x = 0; x < row.length; x++) if (row[x] !== '.') b.set(x0 + x, 15 + i, C({ '#': '#8a1626', R: '#ff3a30', O: '#ffd8b8' }[row[x]]));
        });
        trunk(41, 11, BARK, 0);
        trunk(4, 13, BARK, -0.06);
        // no leaves to speak of: bare branches across the top
        for (const [x0, y0, x1, y1] of [[8, 6, 20, 1], [13, 4, 17, 9], [9, 13, 15, 9], [38, 9, 28, 3], [33, 6, 30, 11], [38, 16, 33, 13]]) b.line(x0, y0, x1, y1, BARK[1]);
        // the fog: rolling in from both sides, and along the ground
        const curl = (cx, cy, r) => {
          for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
            const u = (x + 0.5 - cx) / r, v = (y + 0.5 - cy) / r, d = u * u + v * v;
            if (d <= 1) b.set(x, y, shade(FOG, 0.2 - v * 0.42 * d + (d > 0.8 && v < 0 ? 0.24 : 0), x, y));
          }
        };
        for (const [x, y, r] of [[1, 26, 6], [47, 28, 7], [3, 33, 7], [45, 35, 7], [9, 38, 6], [39, 39, 6], [15, 42, 5], [33, 42, 5], [24, 45, 6]]) curl(x, y, r);
        under(b, (x) => 43 + Math.sin(x * 0.5) * 0.8, (x, y, d) => shade(FOG, 0.34 - d * 0.1, x, y));
        // the two of you, hand in hand
        you(b, 21, 43, '#0a0810');
        const E = new PixelBuffer(S, S);
        E.template(['hh.hh.hh', 'hhhhhhhh', 'hhhsisih', 'h.hsssh.', '..vvvv..', '.vvvvvv.', '..s..s..'], { h: C('#f0c860'), s: C('#fde5d4'), i: INK, v: C('#b7a4ea') }, 25, 36);
        E.outline(C('#0a0810'));
        b.blit(E, 0, 0);
        b.set(24, 40, SKIN[3]);
        b.set(25, 41, C('#fde5d4'));
      },
    },

    /** Sneaking in the kingdom: you, in a hedge; a guard who hasn't looked down yet. */
    'kingdom-sneak': {
      light: '#b08cff', a: '#4a7a5e', b: '#e8c46a',
      paint(b) {
        const WALL = ramp('#2a2f4a', '#46506c', '#6c7890', '#98a2b0', '#c8ccc8', '#ece6cc');
        const HEDGE = ramp('#071a18', '#0e2e26', '#174834', '#266a44', '#3e8e54');
        // a stone wall, a lantern on it, and the light it makes
        each(b, (x, y) => {
          const row = Math.floor(y / 6), seam = y % 6 === 0 || (x + (row % 2) * 5) % 10 === 0;
          const l = Math.exp(-(((x - 33) ** 2 + (y - 14) ** 2) / 560));
          return shade(WALL, 0.16 + l * 0.84 - (seam ? 0.13 : 0) + (hash2(Math.floor((x + (row % 2) * 5) / 10), row) - 0.5) * 0.1, x, y);
        });
        b.rect(36, 5, 5, 1, INK);
        b.rect(35, 6, 7, 1, INK);
        b.rect(36, 7, 5, 7, INK);
        b.rect(37, 8, 3, 5, C('#fff0a8'));
        b.rect(38, 9, 1, 3, WHITE);
        b.hline(41, 47, 4, INK);
        // the guard, with the lamp behind him
        stamp(b, NT.ElfGuards.rig('g1').frame('idle', 0, -1), 21, 49, (c) => toward(c, '#141a38', 0.4));
        // the hedge, all leaves - and two eyes in it
        const top = (x) => 32 + Math.sin(x * 0.55) * 1.3 + Math.sin(x * 0.21 + 2) * 1.8;
        under(b, top, (x, y, d) => shade(HEDGE, 0.52 - d * 0.03 + (hash2(x >> 1, y) - 0.5) * 0.5 + (x > 28 && d < 4 ? 0.3 : 0), x, y));
        for (let x = 0; x < S; x += 2) b.set(x, Math.round(top(x)) - 1, HEDGE[2 + (x % 3)]);
        b.ellipse(35, 38, 8, 6, INK);
        for (let y = 33; y < 44; y++) for (let x = 27; x < 43; x++) {
          const u = (x + 0.5 - 35) / 7, v = (y + 0.5 - 38) / 5;
          if (u * u + v * v <= 1) b.set(x, y, shade(SKIN, 1.1 - Math.max(0, v) * 0.6, x, y));
        }
        b.rect(31, 36, 2, 3, INK); // (looking at him)
        b.rect(36, 36, 2, 3, INK);
        for (let x = 26; x < 44; x++) for (let y = 41 - (hash1(x) > 0.5 ? 1 : 0); y < 46; y++) b.set(x, y, shade(HEDGE, 0.5 + (hash2(x >> 1, y) - 0.5) * 0.6, x, y));
      },
    },

    /** Elven kingdom: the castle, over all of it. */
    'elven-kingdom': {
      light: '#c8f0a0', a: '#4a9a7c', b: '#ecc85c',
      paint(b) {
        const SKY = ramp('#6cb4b0', '#94ccbc', '#c0e4cc', '#e6f6dc', '#fbfff0');
        const STONE = ramp('#6e7468', '#9aa08c', '#c4c8ae', '#e8e6cc', '#fffdf0');
        const ROOF = ramp('#123c38', '#1f5e52', '#34846e', '#5cac8e', '#94d4b0');
        const GOLD = C('#ecc85c');
        each(b, (x, y) => shade(SKY, y / 40 + ((x - y * 0.5 + 60) % 19 < 5 ? 0.12 : 0), x, y));
        // clouds: heaps of them, lit from the left
        for (const [cx, cy, r] of [[3, 27, 6], [9, 30, 5], [41, 23, 7], [47, 28, 6], [35, 29, 5]]) for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
          const u = (x + 0.5 - cx) / r, v = (y + 0.5 - cy) / r;
          if (u * u + v * v <= 1) b.set(x, y, shade(ramp('#b4dcd0', '#d8f0e0', '#ffffff'), 0.7 - u * 0.25 - v * 0.55, x, y));
        }
        /** A tower: cx, half its width, the top of its wall, how tall its roof is. */
        const tower = (cx, hw, top, roof) => {
          for (let y = top; y < 42; y++) for (let x = cx - hw; x <= cx + hw; x++) b.set(x, y, shade(STONE, 0.86 - ((x - cx + hw) / (hw * 2)) * 0.56 - (y % 4 === 0 ? 0.08 : 0), x, y));
          b.hline(cx - hw - 1, cx + hw + 1, top, STONE[4]);
          b.hline(cx - hw - 1, cx + hw + 1, top + 1, STONE[1]);
          for (let k = 0; k < roof; k++) {
            const half = ((k + 1) / roof) * (hw + 1.4), y = top - roof + k;
            for (let x = Math.round(cx - half + 0.5); x <= Math.round(cx + half - 0.5); x++) b.set(x, y, shade(ROOF, 0.8 - ((x - cx + half) / (half * 2 + 0.01)) * 0.66 + (k % 3 === 0 ? 0.1 : 0), x, y));
          }
          b.vline(cx, top - roof - 2, top - roof, GOLD);
          for (let y = top + 4; y < 38; y += 6) b.vline(cx, y, y + 1, C('#3c5a5e'));
        };
        tower(9, 2, 27, 9);
        tower(38, 2, 26, 10);
        tower(15, 3, 23, 11);
        tower(32, 3, 22, 12);
        tower(24, 4, 17, 14);
        // the leaf on the top of it, the big window, the wall round it
        drawn(b, 22, 0, ['..#..', '.###.', '.#O#.', '..#..'], { '#': GOLD, O: C('#fff4b8') });
        b.rect(22, 27, 5, 9, GOLD);
        b.rect(23, 28, 3, 8, C('#2e6a6e'));
        b.set(24, 29, C('#a8f0d0'));
        b.set(23, 32, C('#ffd98a'));
        b.set(25, 33, C('#e87a8a'));
        for (let y = 34; y < 42; y++) for (let x = 4; x < 44; x++) if (x < 21 || x > 27) b.set(x, y, shade(STONE, 0.72 - (y - 34) * 0.05 - ((x + (y >> 2) * 3) % 6 === 0 || y % 4 === 1 ? 0.12 : 0), x, y));
        for (let x = 4; x < 44; x += 4) if (x < 20 || x > 26) b.rect(x, 32, 2, 2, STONE[3]);
        // the trees round the foot of it
        const G = ramp('#143a26', '#225832', '#3c8040', '#6cac50', '#a4d06c');
        under(b, (x) => 40 + Math.sin(x * 0.7) * 1.4 + Math.sin(x * 0.23) * 1.5, (x, y, d) => shade(G, 0.86 - d * 0.1 + (hash2(x, y) - 0.5) * 0.4, x, y));
      },
    },

    /** Arcane dimension: the ringed planet, the crystals, and you in your bubble. */
    'arcane-dimension': {
      light: '#c07aff', a: '#b46cff', b: '#2ea8a8',
      paint(b) {
        const SKY = ramp('#0c0824', '#1c1040', '#3a1c68', '#642c8c', '#a040a0', '#e070b0');
        const TEAL = ramp('#0a2a3c', '#125060', '#1f8488', '#4cc4b8', '#b0fae4');
        const ISLE = ramp('#0c0a20', '#1a1638', '#2c2656', '#46407c');
        const f = NT.FilmKit ? NT.FilmKit.fbm : (x, y) => hash2(x | 0, y | 0);
        each(b, (x, y) => {
          const n = f(x * 0.09, y * 0.13, 3), t = f(x * 0.07 + 9, y * 0.12, 8), l = y / 58 + (n - 0.5) * 0.8;
          return t > 0.62 && y < 26 ? shade(TEAL, (t - 0.55) * 2.4, x, y) : shade(SKY, 0.1 + l * 0.9, x, y);
        });
        for (let i = 0; i < 30; i++) b.set(hash1(i * 5.3) * S, hash1(i * 3.9 + 1) * 30, i % 3 ? C('#cdb8f4') : WHITE);
        // the planet, its ring round the back of it and then the front
        const ring = (front) => {
          for (let a = front ? 0 : Math.PI; a < (front ? Math.PI : TAU); a += 0.02) for (const r of [12.5, 13.5, 15]) {
            const x = Math.cos(a) * r, y = Math.sin(a) * r * 0.24;
            b.set(31 + x - y * 0.5, 14 + y + x * 0.22, r === 13.5 ? C('#ffd9f0') : C('#b088d8'));
          }
        };
        ring(false);
        for (let y = 5; y < 24; y++) for (let x = 21; x < 41; x++) {
          const u = (x + 0.5 - 31) / 8.4, v = (y + 0.5 - 14) / 8.4, d = u * u + v * v;
          if (d <= 1) b.set(x, y, shade(ramp('#1c2a5c', '#2c5a8c', '#4a94b0', '#8cd4cc', '#e0fff0'), 0.62 - u * 0.4 - v * 0.42 + Math.sin(v * 9 + u) * 0.1, x, y));
        }
        ring(true);
        // the crystals standing about
        const crystal = (x, y, h, w, r) => {
          for (let k = 0; k < h; k++) {
            const half = Math.min(w, (k + 1) * 0.6);
            for (let u = Math.round(-half); u <= half; u++) b.set(x + u, y - h + k, u < 0 ? r[3] : u === 0 ? r[4] : r[1]);
          }
        };
        const PINK = ramp('#3a1050', '#7a2c8c', '#c052b8', '#f08cd8', '#ffe0fa');
        crystal(6, 38, 22, 2, TEAL);
        crystal(11, 38, 12, 1.6, PINK);
        crystal(43, 38, 17, 2, PINK);
        crystal(38, 38, 9, 1.4, TEAL);
        under(b, (x) => 37 + Math.sin(x * 0.4) * 1.3, (x, y, d) => shade(ISLE, 0.92 - d * 0.09 + (hash2(x >> 1, y) - 0.5) * 0.3, x, y));
        for (let x = 1; x < S; x += 3) b.set(x, 38 + Math.round(Math.sin(x * 0.4)), TEAL[2 + (x % 2)]);
        // you, and what's between you and it
        you(b, 25, 43, '#1a1638');
        for (let a = 0; a < TAU; a += 0.05) {
          const x = 25 + Math.cos(a) * 10, y = 37 + Math.sin(a) * 9.4;
          if (y < 44) b.set(x, y, a > 3.6 && a < 5 ? WHITE : C('#d8b4ff'));
        }
      },
    },
  };

  /** One for a song that hasn't got its own yet: stripes, in two colours out of its name. */
  function plain(song) {
    let n = 7;
    for (const ch of song.id) n = (n * 31 + ch.charCodeAt(0)) % 3600;
    n = (n * 1367) % 3600; // (names that are nearly the same: nothing like the same colours)
    const at = (h, s, l) => {
      const c = Color.hslToRgb(h, s, l);
      return Color.rgbToHex(c.r, c.g, c.b);
    };
    const h1 = n / 10, h2 = (h1 + 50) % 360, light = at(h1, 0.85, 0.66), a = at(h1, 0.62, 0.54), b2 = at(h2, 0.5, 0.3);
    return {
      light, a, b: b2,
      paint(b) {
        const A = Color.ramp(a, 2, 2, 0.09).map(C), B = Color.ramp(b2, 2, 2, 0.08).map(C);
        each(b, (x, y) => {
          const k = Math.floor((x + y) / 7), f = ((x + y) % 7) / 7;
          return shade(k % 2 ? A : B, 0.8 - f * 0.4 - y * 0.004, x, y);
        });
        face(b, 24, 24, 11);
      },
    };
  }

  /** What a while on a shelf does to a sleeve: the light along the top of it, a fold down the spine, its corners. */
  function worn(b, seed) {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const c = b.get(x, y), edge = Math.min(x, y, S - 1 - x, S - 1 - y);
      let k = 1;
      if (y === 0 || x === 0) k = 1.28;
      else if (y === S - 1 || x === S - 1) k = 0.62;
      else if (x === 2) k = 0.84;
      else if (edge < 3 && hash2(x + seed, y) > 0.93) k = 1.2;
      if (k !== 1) b.set(x, y, k > 1 ? Color.toInt(Color.mix(Color.intToHex(c), '#fff6e0', (k - 1) * 1.6)) : Color.darkenInt(c, k));
    }
    for (const [x, y] of [[0, 0], [S - 1, 0], [0, S - 1], [S - 1, S - 1]]) b.set(x, y, 0);
    return b;
  }

  const made = new Map();
  /** A song's record: its sleeve and its colours (made once and kept). */
  function* make(song) {
    if (made.has(song.id)) return made.get(song.id);
    const def = SLEEVES[song.id] || plain(song), b = new PixelBuffer(S, S), job = def.paint(b);
    if (job) yield* job;
    let seed = 0;
    for (const ch of song.id) seed += ch.charCodeAt(0);
    const r = { sleeve: worn(b, seed).toCanvas(), light: def.light, a: def.a, b: def.b };
    made.set(song.id, r);
    return r;
  }

  function of(song) {
    if (!made.has(song.id)) for (const _ of make(song)); // eslint-disable-line no-unused-vars, no-empty
    return made.get(song.id);
  }

  // --- the records -----------------------------------------------------------------------------------------

  const VINYL = ramp('#08070c', '#110f17', '#1b1823', '#282432', '#3a3548');
  const HOLE = 0.045, LABEL = 0.34; // (how far out: 1 is its edge)

  /** What colour the record is at (u, v), its middle being (0, 0) and its edge 1 away - before it's lit. */
  function at(song, u, v) {
    const r = Math.hypot(u, v), { a, b } = of(song);
    if (r > 1) return 0;
    if (r < HOLE) return C('#d8d4e0');
    if (r < LABEL) {
      // the label: two colours, a rim, three lines of writing and a mark (what you see going round)
      const k = r / LABEL;
      if (k > 0.9) return C(Color.shade(a, -0.16));
      if (v < -0.2 && Math.abs(u) < 0.075) return C('#fffdf4');
      if ((Math.abs(v - 0.1) < 0.018 && Math.abs(u) < 0.17) || (Math.abs(v - 0.17) < 0.018 && Math.abs(u) < 0.12)) return INK;
      return v < 0 ? C(a) : C(b);
    }
    if (r < LABEL + 0.05) return VINYL[1];
    // the grooves, and the quiet bits between one stretch and the next
    if (r > 0.965) return VINYL[1];
    for (const gap of [0.56, 0.78]) if (Math.abs(r - gap) < 0.014) return VINYL[1];
    return Math.floor(r * 40) % 2 ? VINYL[2] : VINYL[1];
  }

  /** The light on it, which stays where it is while it turns: two wedges of shine, across from each other. */
  function shine(u, v) {
    const r = Math.hypot(u, v);
    if (r < LABEL + 0.05 || r > 0.97) return 0;
    const a = Math.atan2(v, u), w = (t) => Math.max(0, 1 - Math.abs(Math.atan2(Math.sin(a - t), Math.cos(a - t))) / 0.36);
    return Math.max(w(-0.8), w(-0.8 + Math.PI) * 0.7);
  }

  const lit = (c, k, x, y) => (k > 0 && k * 0.9 > bayer(x, y) ? (c === VINYL[2] ? VINYL[4] : VINYL[3]) : c);

  const flat = new Map();
  /** A record from straight above, D px across (for when it's on its way from the wall to the deck). */
  function record(song) {
    let c = flat.get(song.id);
    if (!c) {
      const b = new PixelBuffer(D, D);
      for (let y = 0; y < D; y++) for (let x = 0; x < D; x++) {
        const u = (x + 0.5 - D / 2) / (D / 2), v = (y + 0.5 - D / 2) / (D / 2), p = at(song, u, v);
        if (p) b.set(x, y, p === VINYL[1] || p === VINYL[2] ? lit(p, shine(u, v), x, y) : p);
      }
      c = b.toCanvas();
      flat.set(song.id, c);
    }
    return c;
  }

  /** The record lying down (an ellipse rx by ry): TURNS pictures of it, one full turn. */
  function* spinning(song, rx, ry) {
    const w = rx * 2, h = ry * 2, out = [];
    for (let k = 0; k < TURNS; k++) {
      const a = (k / TURNS) * TAU, ca = Math.cos(a), sa = Math.sin(a), b = new PixelBuffer(w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const u = (x + 0.5 - rx) / rx, v = (y + 0.5 - ry) / ry;
        if (u * u + v * v > 1) continue;
        const p = at(song, u * ca + v * sa, v * ca - u * sa);
        b.set(x, y, p === VINYL[1] || p === VINYL[2] ? lit(p, shine(u, v), x, y) : p);
      }
      out.push(b.toCanvas());
      if (k % 4 === 3) yield null; // (a few a frame: there's a room to draw as well)
    }
    return out;
  }

  NT.RecordArt = { S, D, TURNS, of, make, record, spinning, shade };
})(window.NT);
