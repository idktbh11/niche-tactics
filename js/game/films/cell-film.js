/*
 * The cell at the back of the frostlands' cave, and what's in it: a cutscene (js/game/states/film-state.js). In
 * through where its door was, into the dark - and the torches all come on at once, by themselves; and on the wall at
 * the far end, chained up, a girl (js/art/samurai-art.js: vuka). Asleep, until she isn't. Then black, and on to the
 * talk with her (js/game/states/cell-state.js).
 *
 *   1  from inside, looking back at the bars: you come in through the doorway (the cave's light behind you, through
 *      the bars, striping the floor and the walls), stop, look round
 *   2  from up above, behind you: on in, further; a torch sputters - then all of them go up at once, and you jump
 *      back ("woah!": its words along the bottom)
 *   3  close on you: eyes wide, brows up, a drop of sweat. You pull yourself together and have a good hard look
 *      round, your brows going as you look - then ahead, at the far end: your eyes go wide again, and it's not good
 *   4  over your shoulder, at the wall at the far end: its two torches catch, one and then the other - and there's
 *      someone there (you flinch back from it)
 *   5  her: the camera coming down from the iron ring in the wall to her face. Asleep
 *   6  close on her face: her brows draw together; she opens her eyes a little, still looking down. Black
 *
 * All of it's painted in code: the cell's walls and floors as if they were lit, then each frame's light multiplied
 * over them (the dark; the cave's light through the bars, worked out ray by ray, bars and all; each torch's glow,
 * flickering; your shadow, laid down across it). You and she are lit as you'd be in each shot (NT.Relief), every frame
 * of it painted before it's wanted - under the black at the start (film.prepare), while your steps go on into the dark.
 */
(function (NT) {
  'use strict';

  const { Ease, clamp, hash2 } = NT.Utils;
  const { Color, PixelBuffer, Lighting } = NT;
  const C = (h) => Color.toInt(h);
  const bayer = PixelBuffer.bayer;
  const TAU = Math.PI * 2;
  const A = NT.CaveArt, HF = NT.HeroFilm, SA = NT.SamuraiArt;

  // --- colours: the cave's, in the dark (the light's multiplied over them after) ---------------------------------

  const ROCK = ['#0c1018', '#161c28', '#222a3a', '#30394e', '#434e68', '#5a6884', '#7688a6'];
  const DEEP = ['#0a1224', '#101d38', '#182a4e', '#213a66', '#2d4e82', '#3f68a2', '#5c8ac2'];
  const STONE = ['#10141e', '#1a202e', '#262e40', '#343e54', '#465270', '#5c6a8a', '#7a8aa8'];
  const FROST = ['#2c4466', '#46648e', '#6a8cb8', '#9cbcde', '#d0e6fa', '#f2faff'];
  const SNOW = ['#4a6488', '#6a86ac', '#90aacc', '#bcd0e8', '#e0ecf8', '#f8fcff'];
  const VOID = ['#010205', '#03070f', '#07101e', '#0d1a30', '#14253f'];
  const IRON = A.IRON;
  const FIRE = A.FIRE;
  const STRAW = ['#2e2418', '#4a3a24', '#6a5432', '#8c7044', '#ae8e58', '#cbb074'];
  const WOOD = ['#1e1416', '#322226', '#4a342e', '#664a3a', '#86644a', '#a47e5c'];
  const HIDE = ['#33251f', '#4e3a2c', '#6e533c', '#906e4e', '#b48e64', '#d0ac80'];
  const INKY = ['#020408', '#04080f', '#070d18', '#0b1424']; // (right by the camera, out of the light)

  const DARK = '#0c111d'; // the cell, nothing lit in it
  const BLUE = '#86a4d4'; // the cave's light, coming in through the bars
  const TORCH = '#a4c2f0'; // a torch (goblin fire: blue)

  // --- helpers (the films' own: js/game/films/film-kit.js) -------------------------------------------------------

  const { smooth, ints, rgb, r2, q, noise2, fbm, coarse, shadeAt, silhouette, tinted, castShadow, Light, Bits, flicker } = NT.FilmKit;

  // painted once, kept
  const kept = new Map();
  function keep(key, make) {
    let v = kept.get(key);
    if (!v) kept.set(key, (v = make()));
    return v;
  }

  /** Cut stone: (a, b) along a wall and up it (world units); blocks bw x bh; pa, pb: world units to a pixel each way. */
  function blocks(P, a, b, bw, bh, pa, pb, seed, x, y) {
    const row = Math.floor(b / bh), off = ((row & 1) * 0.5 + (hash2(row, seed) - 0.5) * 0.3) * bw;
    const col = Math.floor((a + off) / bw);
    const fa = a + off - col * bw, fb = b - row * bh;
    if (Math.min(fa, bw - fa) / pa < 0.9 || Math.min(fb, bh - fb) / pb < 0.9) {
      // the joint: ice seeping through it here and there
      return hash2(col * 7 + row * 3, seed + 1) < 0.2 ? shadeAt(P.seep, 0.5, x, y) : shadeAt(P.rock, 0.05, x, y);
    }
    const n = noise2(a * 0.05, b * 0.05, seed) * 0.7 + hash2(Math.floor(a * 0.3), Math.floor(b * 0.3)) * 0.3;
    let L = 0.46 + (hash2(col, row + seed * 31) - 0.5) * 0.24 + (n - 0.5) * 0.4;
    if ((bh - fb) / pb < 2.2) return shadeAt(P.frost, 0.2 + n * 0.35, x, y); // (frost along its top)
    if (fb / pb < 1.6) L -= 0.18; // (its underside, in shadow)
    if (Math.abs(noise2(a * 0.11, b * 0.03, seed + 4) - 0.5) < 0.012) L -= 0.25; // (a crack)
    return shadeAt(P.rock, L, x, y);
  }
  const WALL = { rock: ints(ROCK), frost: ints(FROST), seep: ints(DEEP) };
  const FLOOR = { rock: ints(STONE), frost: ints(FROST), seep: ints(FROST) };

  /** A blue flame w x h (its base the middle of its bottom row), one of 6 frames - the cave's, at any size. */
  function flame(w, h, frame) {
    return keep('flame' + w + 'x' + h + ':' + frame, () => {
      const fire = ints(FIRE), buf = new PixelBuffer(w, h);
      const ph = (frame / 6) * TAU, cx = (w - 1) / 2;
      for (let y = 0; y < h; y++) {
        const t = 1 - y / (h - 1);
        const sway = Math.sin(ph + t * 3.2) * t * w * 0.18;
        const hw = (w / 2) * Math.pow(Math.sin(Math.min(1, (1 - t) * 1.25) * Math.PI * 0.5), 0.8) * (1 - t * 0.35) * (0.92 + 0.08 * Math.sin(ph * 2 + y));
        for (let x = 0; x < w; x++) {
          const d = Math.abs(x - cx - sway) / Math.max(0.6, hw);
          if (d > 1) continue;
          buf.set(x, y, shadeAt(fire, 0.25 + (1 - d) * (1 - t * 0.8) * 0.95, x + frame, y));
        }
      }
      if (frame % 3 === 1) buf.set(Math.round(cx + Math.sin(ph) * 2), 0, fire[3]);
      return buf.toCanvas();
    });
  }

  /** Draw a flame with its base at (x, y): `size` [w, h], `k` how big (a torch catching: bigger, then settling). */
  function drawFlame(ctx, size, x, y, t, seed, k = 1) {
    const f = flame(size[0], size[1], Math.floor(t * 11 + seed * 2.7) % 6);
    const w = Math.round(f.width * k), h = Math.round(f.height * k);
    ctx.drawImage(f, Math.round(x - w / 2), Math.round(y - h), w, h);
  }

  /** An iron sconce on the wall, a torch in it - bigger than the cave's own (the flame goes on at `tip`). */
  function sconce() {
    return keep('sconce', () => {
      const buf = new PixelBuffer(22, 46), iron = ints(IRON), wood = ints(WOOD), hide = ints(HIDE);
      buf.rect(6, 24, 10, 18, iron[2]); // the plate on the wall, riveted
      buf.rect(7, 25, 8, 16, iron[3]);
      for (const [x, y] of [[8, 27], [13, 27], [8, 38], [13, 38]]) buf.set(x, y, iron[5]);
      buf.rect(9, 30, 4, 3, iron[4]); // the arm off it, and the ring round the torch
      buf.rect(5, 19, 12, 3, iron[3]);
      buf.hline(5, 16, 19, iron[5]);
      for (let y = 7; y < 36; y++) {
        buf.set(10, y, wood[3]);
        buf.set(11, y, wood[4]);
        buf.set(12, y, wood[2]);
      }
      buf.rect(8, 2, 7, 7, hide[1]); // its head, wrapped
      buf.hline(8, 14, 3, hide[3]);
      buf.hline(8, 14, 6, hide[2]);
      buf.set(9, 4, hide[4]);
      buf.outline((c) => Color.darkenInt(c, 0.45));
      return { canvas: buf.toCanvas(), tip: [11, 3] };
    });
  }

  /** Something out of focus (the dark ice behind whoever's close to the camera): small, to be drawn big. */
  function blurWall(w, h, seed, lift) {
    return keep('blur' + w + 'x' + h + ':' + seed, () => {
      const buf = new PixelBuffer(w, h), deep = ints(DEEP);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const n = fbm(x * 0.07, y * 0.035, seed);
          buf.set(x, y, shadeAt(deep, lift + (n - 0.5) * 0.35 - (y / h) * 0.12, x, y));
        }
      }
      return buf.toCanvas();
    });
  }

  // =================================================================================================================
  // shot 1: from inside the cell, looking back out at its bars
  // =================================================================================================================

  // The room, from the camera: x right, h up off the floor (world units: you're 94 tall), z away (1: a world unit's a
  // pixel). The camera's `cam` up, looking level; the wall with the bars in it is at z `wall`; the cave's light's out
  // past it (at `light`: x, h, z).
  const R1 = { w: 720, h: 360, vx: 360, vy: 160, cam: 112, wall: 1.9, half: 300, top: 250, light: [150, 260, 3.2] };
  const R1x = (X, z) => R1.vx + X / z, R1y = (hh, z) => R1.vy + (R1.cam - hh) / z;
  // the opening in that wall, the doorway in the middle of it (the door's on the floor now) and the bars either side
  const OPEN = { x: 262, rail: 7, topRail: 210, top: 222, door: 60, post: 5, doorTop: 130, transom: 137 };
  const BARS = [];
  for (let X = 75; X <= 255; X += 30) BARS.push(-X, X);
  const TRANSOM = [-45, -15, 15, 45];
  /** Does light get through the wall with the bars in it at (X, h)? (no stone, no rail, no bar) */
  function through(X, hh) {
    const ax = Math.abs(X);
    if (hh < 0 || hh > OPEN.topRail) return false;
    if (ax <= OPEN.door) {
      if (hh < OPEN.doorTop) return ax < OPEN.door - OPEN.post;
      if (hh < OPEN.transom) return false;
      return !TRANSOM.some((b) => Math.abs(X - b) < 3);
    }
    if (ax > OPEN.x || hh < OPEN.rail) return false;
    return !BARS.some((b) => Math.abs(X - b) < 3);
  }
  function inOpening(X, hh) {
    return Math.abs(X) <= OPEN.x && hh >= 0 && hh <= OPEN.top;
  }

  /** What's at (x, y) in shot 1: the floor, the ceiling, a side wall, the wall with the bars - and where on it. */
  function surface1(x, y) {
    const { vx, vy, cam, wall, half, top } = R1;
    const dx = x + 0.5 - vx, dy = y + 0.5 - vy;
    const fx = dx * wall, fh = cam - dy * wall;
    if (Math.abs(fx) <= half && fh >= 0 && fh <= top) return { kind: 'front', X: fx, h: fh, z: wall };
    if (dy > 0) {
      const z = cam / dy, X = dx * z;
      if (z <= wall && Math.abs(X) <= half) return { kind: 'floor', X, h: 0, z };
    }
    if (dy < 0) {
      const z = (top - cam) / -dy, X = dx * z;
      if (z <= wall && Math.abs(X) <= half) return { kind: 'ceil', X, h: top, z };
    }
    if (dx !== 0) {
      const z = half / Math.abs(dx), hh = cam - dy * z;
      if (z <= wall && hh >= 0 && hh <= top) return { kind: dx < 0 ? 'left' : 'right', X: Math.sign(dx) * half, h: hh, z };
    }
    return null;
  }

  /** The cell, from inside, as if it were lit: the walls, the floor, the bars, the door on the floor, chains, straw. */
  function cell1() {
    return keep('cell1', () => {
      const { w, h, wall, half } = R1, buf = new PixelBuffer(w, h);
      const rock = ints(ROCK), snow = ints(SNOW), frost = ints(FROST), iron = ints(IRON), straw = ints(STRAW), wood = ints(WOOD);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const s = surface1(x, y);
          if (!s) continue;
          if (s.kind === 'front') {
            if (inOpening(s.X, s.h)) continue; // (see through it: the bars go on after)
            buf.set(x, y, blocks(WALL, s.X, s.h, 44, 22, s.z, s.z, 3, x, y));
          } else if (s.kind === 'left' || s.kind === 'right') {
            buf.set(x, y, blocks(WALL, s.z * 400 * (s.kind === 'left' ? 1 : -1), s.h, 44, 22, (400 * s.z * s.z) / half, s.z, 5, x, y));
          } else if (s.kind === 'ceil') {
            const n = fbm(s.X * 0.02, s.z * 9, 11);
            buf.set(x, y, shadeAt(rock, 0.16 + n * 0.3 - (wall - s.z) * 0.08, x, y));
          } else {
            const Zw = s.z * 400, into = wall * 400 - Zw, pa = s.z, pb = (400 * s.z * s.z) / R1.cam;
            const n = fbm(s.X * 0.025, Zw * 0.025, 4);
            // snow: drifted against the bars, and blown in through the doorway in a fan
            const drift = 1 - into / 46, fan = (1 - Math.abs(s.X) / (70 + into * 0.5)) * (1 - into / 300);
            const amt = Math.max(drift, fan) + (n - 0.5) * 0.7;
            if (amt > 0.45) buf.set(x, y, shadeAt(snow, 0.42 + (amt - 0.45) * 0.6 + (n - 0.5) * 0.3, x, y));
            else if (amt > 0.3) buf.set(x, y, shadeAt(frost, 0.25 + n * 0.3, x, y));
            else buf.set(x, y, blocks(FLOOR, s.X, Zw, 74, 74, pa, pb, 6, x, y));
            // straw, down along the left wall (where someone slept)
            if (s.X < -175 && into > 160 && into < 470) {
              const sv = noise2(s.X * 0.09 + Zw * 0.05, Zw * 0.5 - s.X * 0.07, 8), edge = Math.min((s.X + 300) / 30, (-175 - s.X) / 40, (into - 160) / 50, (470 - into) / 60);
              if (sv > 0.6 - Math.min(0.2, edge * 0.1) && edge > 0) buf.set(x, y, shadeAt(straw, 0.3 + (sv - 0.6) * 2.4, x, y));
            }
          }
        }
      }
      // icicles, along where the wall meets the ceiling
      const rng = new NT.Utils.Random(311);
      const wy = Math.round(R1y(R1.top, wall));
      for (let x = Math.ceil(R1x(-half, wall)); x < R1x(half, wall); x++) {
        if (rng.next() > 0.3) continue;
        const len = Math.round(2 + Math.pow(rng.next(), 2) * 9);
        for (let k = 0; k < len; k++) buf.set(x, wy + k, k > len - 2 ? frost[4] : frost[2 + (k & 1)]);
      }
      // the bars, the rails, the doorway's posts (and what's left of its hinges), the hasp
      const bx = (X) => R1x(X, wall), by = (hh) => R1y(hh, wall);
      const railY = (h0, h1, X0, X1, col, hi) => {
        for (let y = Math.round(by(h1)); y < Math.round(by(h0)); y++) for (let x = Math.round(bx(X0)); x < Math.round(bx(X1)); x++) buf.set(x, y, y === Math.round(by(h1)) ? hi : col);
      };
      railY(OPEN.topRail, OPEN.top, -OPEN.x, OPEN.x, iron[2], iron[4]);
      railY(0, OPEN.rail, -OPEN.x, -OPEN.door, iron[2], iron[3]);
      railY(0, OPEN.rail, OPEN.door, OPEN.x, iron[2], iron[3]);
      railY(OPEN.doorTop, OPEN.transom, -OPEN.door, OPEN.door, iron[2], iron[4]);
      const bar = (X, h0, h1) => {
        const x0 = Math.round(bx(X - 3)), x1 = Math.round(bx(X + 3));
        for (let y = Math.round(by(h1)); y < Math.round(by(h0)); y++) {
          for (let x = x0; x < Math.max(x0 + 2, x1); x++) buf.set(x, y, x === x0 ? iron[3] : iron[1]);
          if (hash2(X, y) < 0.06) buf.set(x0, y, frost[3]);
        }
      };
      for (const X of BARS) bar(X, OPEN.rail, OPEN.topRail);
      for (const X of TRANSOM) bar(X, OPEN.transom, OPEN.topRail);
      for (const side of [-1, 1]) {
        const x0 = Math.round(bx(side < 0 ? -OPEN.door : OPEN.door - OPEN.post)), x1 = Math.round(bx(side < 0 ? -OPEN.door + OPEN.post : OPEN.door));
        for (let y = Math.round(by(OPEN.doorTop)); y < Math.round(by(0)); y++) for (let x = x0; x < Math.max(x0 + 3, x1); x++) buf.set(x, y, x === x0 ? iron[4] : iron[2]);
      }
      for (const hh of [22, 108]) buf.rect(Math.round(bx(-OPEN.door)) - 3, Math.round(by(hh)), 3, 2, iron[4]); // (the hinges, broken)
      buf.rect(Math.round(bx(OPEN.door)), Math.round(by(72)), 3, 4, iron[3]); // (the hasp)
      // the door, fallen in flat on the floor
      const dz0 = wall, dz1 = wall - 125 / 400, dX = OPEN.door - 2;
      const dp = (X, z) => [R1x(X, z), R1y(0, z)];
      const seg = (a, b, col) => buf.line(Math.round(a[0]), Math.round(a[1]), Math.round(b[0]), Math.round(b[1]), col);
      for (let X = -dX + 14; X < dX - 6; X += 22) seg(dp(X, dz0 - 0.01), dp(X, dz1), iron[3]);
      seg(dp(-dX, dz0), dp(-dX, dz1), iron[4]);
      seg(dp(dX, dz0), dp(dX, dz1), iron[2]);
      for (const z of [dz0 - 0.01, (dz0 + dz1) / 2, dz1]) seg(dp(-dX, z), dp(dX, z), z === dz1 ? iron[4] : iron[3]);
      seg(dp(-dX, dz1 - 0.012), dp(dX, dz1 - 0.012), iron[1]); // (its edge, toward you)
      // chains on the left wall, a bucket by the right
      for (const [z, len] of [[1.32, 120], [1.12, 105]]) {
        const x = Math.round(R1x(-half, z)) + 2, y0 = Math.round(R1y(170, z)), y1 = Math.round(R1y(170 - len, z));
        buf.rect(x - 2, y0 - 2, 4, 3, iron[4]);
        for (let y = y0 + 1; y < y1; y++) buf.set(x + (y & 1 ? 0 : (((y >> 1) & 1) ? 1 : -1)), y, (y >> 1) & 1 ? iron[3] : iron[5]);
        buf.rect(x - 2, y1, 5, 2, iron[4]); // (a shackle, open)
        buf.set(x - 2, y1 + 2, iron[4]);
        buf.set(x + 2, y1 + 2, iron[3]);
      }
      {
        const z = 1.5, x = Math.round(R1x(232, z)), y = Math.round(R1y(0, z));
        buf.rect(x - 5, y - 10, 11, 10, wood[3]);
        buf.hline(x - 6, x + 5, y - 10, iron[4]);
        buf.hline(x - 5, x + 5, y - 5, iron[2]);
        buf.vline(x + 4, y - 9, y - 1, wood[2]);
        buf.hline(x - 4, x + 4, y - 11, wood[1]);
      }
      return buf.toCanvas();
    });
  }

  /** The cave's light in the cell (added into the light map): through the bars, onto the floor and the side walls. */
  function light1() {
    return keep('light1', () => {
      const { w, h, wall } = R1, [LX, LH, LZ] = R1.light, buf = new PixelBuffer(w, h);
      const col = Color.hexToRgb(BLUE);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const s = surface1(x, y);
          if (!s || s.kind === 'front' || s.kind === 'ceil') continue;
          // from the point on toward the light: where it crosses the wall with the bars in it
          const k = (wall - s.z) / (LZ - s.z), hc = s.h + (LH - s.h) * k, Xc = s.X + (LX - s.X) * k;
          if (!through(Xc, hc)) continue;
          const dx = LX - s.X, dh = LH - s.h, dz = (LZ - s.z) * 400, d = Math.hypot(dx, dh, dz);
          const facing = s.kind === 'floor' ? dh / d : s.kind === 'left' ? dx / d : -dx / d;
          if (facing <= 0) continue;
          const I = clamp(facing * 1.5 * Math.min(1.5, (620 * 620) / (d * d)), 0, 1);
          const t = I * 4;
          let b = Math.floor(t);
          if (t - b > bayer(x, y)) b++;
          if (b > 0) buf.set(x, y, rgb((col.r * b) / 4, (col.g * b) / 4, (col.b * b) / 4));
        }
      }
      return buf.toCanvas();
    });
  }

  /**
   * The same light, in the air (dust in it): along the line from the camera through each pixel, how much of the way's
   * lit. At half size, dithered; added over everything (blend 'lighter').
   */
  function shafts1() {
    return keep('shafts1', () => {
      const w = R1.w / 2, h = R1.h / 2, { vx, vy, cam, wall } = R1, [LX, LH, LZ] = R1.light;
      const buf = new PixelBuffer(w, h), col = Color.hexToRgb(BLUE), amount = new Float32Array(w * h);
      const N = 12;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const s = surface1(x * 2 + 1, y * 2 + 1);
          const zEnd = s ? s.z : wall, dx = x * 2 + 1.5 - vx, dy = y * 2 + 1.5 - vy;
          let lit = 0;
          for (let i = 0; i < N; i++) {
            const z = 0.7 + (zEnd - 0.7) * ((i + hash2(x * 31 + i, y) * 0.9) / N);
            const X = dx * z, hh = cam - dy * z;
            const k = (wall - z) / (LZ - z);
            if (through(X + (LX - X) * k, hh + (LH - hh) * k)) lit += 1 / (1 + Math.pow(Math.hypot(X - LX, hh - LH, (z - LZ) * 400) / 900, 2));
          }
          amount[y * w + x] = lit / N;
          const v = clamp((lit / N) * 1.25, 0, 1) * 3;
          let b = Math.floor(v);
          if (v - b > bayer(x, y)) b++;
          if (b > 0) buf.set(x, y, rgb((col.r * b) / 3 * 0.32, (col.g * b) / 3 * 0.32, (col.b * b) / 3 * 0.32));
        }
      }
      const c = buf.toCanvas();
      c.amount = (px, py) => {
        const x = Math.floor(px / 2), y = Math.floor(py / 2);
        return x < 0 || y < 0 || x >= w || y >= h ? 0 : amount[y * w + x];
      };
      return c;
    });
  }

  /** Out past the bars: the cave, lit (its torch on a pole, the snow, the far side) - painted as it looks. */
  function outside1() {
    return keep('outside1', () => {
      const { w, h, vx, vy, cam } = R1, buf = new PixelBuffer(w, h);
      const snow = ints(SNOW), deep = ints(DEEP), voidc = ints(VOID), rock = ints(ROCK), wood = ints(WOOD), hide = ints(HIDE);
      const far = 4.6, [LX, LH, LZ] = R1.light, poleZ = LZ, poleX = LX;
      for (let y = 60; y < 250; y++) {
        for (let x = 160; x < 560; x++) {
          const dx = x + 0.5 - vx, dy = y + 0.5 - vy;
          const zf = dy > 0 ? cam / dy : Infinity;
          if (zf <= far) {
            // the snow out there, bright round the torch
            const X = dx * zf, d = Math.hypot(X - poleX, (zf - poleZ) * 400);
            const I = 1 / (1 + Math.pow(d / 230, 2)), n = fbm(X * 0.03, zf * 30, 17);
            buf.set(x, y, shadeAt(snow, 0.12 + I * 0.78 + (n - 0.5) * 0.25, x, y));
          } else {
            // the far side: blue ice, rock in it, going up into the dark
            const X = dx * far, hh = cam - dy * far;
            const d = Math.hypot(X - poleX, hh - LH, (far - poleZ) * 400), I = 1 / (1 + Math.pow(d / 420, 2));
            const n = fbm(X * 0.012, hh * 0.004, 23), streak = noise2(X * 0.05, hh * 0.006, 29);
            if (fbm(X * 0.02, hh * 0.02, 31) > 0.68) buf.set(x, y, shadeAt(rock, 0.15 + I * 0.5, x, y));
            else if (hh > 340) buf.set(x, y, shadeAt(voidc, 0.9 - (hh - 340) / 160, x, y));
            else buf.set(x, y, shadeAt(deep, 0.1 + I * 0.85 + (n - 0.5) * 0.3 + (streak - 0.5) * 0.2, x, y));
          }
        }
      }
      // icicles off the cave's roof, hanging in at the top
      for (let x = 160; x < 560; x++) {
        if (hash2(x, 77) > 0.22) continue;
        const len = Math.round(6 + Math.pow(hash2(x, 78), 2) * 26);
        for (let k = 0; k < len; k++) buf.set(x, 62 + k, voidc[1 + (k > len - 4 ? 1 : 0)]);
      }
      // a stalagmite, crates, a barrel - and the torch on its pole
      const at = (X, z) => [Math.round(vx + X / z), Math.round(vy + cam / z)];
      {
        const [x, y] = at(330, 4.1);
        for (let k = 0; k < 20; k++) for (let i = -Math.round((20 - k) / 5); i <= Math.round((20 - k) / 6); i++) buf.set(x + i, y - k, rock[i < 0 ? 3 : 2]);
      }
      for (const [X, z] of [[-200, 3.7], [-176, 3.75]]) {
        const [x, y] = at(X, z);
        buf.rect(x - 5, y - 8, 10, 8, wood[3]);
        buf.hline(x - 5, x + 4, y - 8, wood[5]);
        buf.line(x - 5, y - 1, x + 4, y - 8, wood[2]);
      }
      {
        const [x, y] = at(-130, 2.95);
        buf.rect(x - 4, y - 10, 8, 10, wood[3]);
        buf.hline(x - 4, x + 3, y - 7, wood[1]);
        buf.hline(x - 4, x + 3, y - 3, wood[1]);
        buf.vline(x + 3, y - 10, y - 1, wood[4]);
      }
      {
        const [x, y] = at(poleX, poleZ), top = Math.round(R1y(LH - 108, poleZ));
        buf.vline(x, top, y, wood[3]);
        buf.vline(x + 1, top + 2, y, wood[2]);
        buf.rect(x - 1, top - 3, 4, 4, hide[1]);
        buf.hline(x - 1, x + 2, top - 2, hide[3]);
      }
      return buf.toCanvas();
    });
  }
  const POLE1 = (() => {
    const [LX, LH, LZ] = R1.light;
    return { x: Math.round(R1x(LX, LZ)) + 0.5, y: Math.round(R1y(LH - 108, LZ)) - 3 };
  })();

  /** Right by the camera, nearly black: a chain hanging, icicles across the top, rubble in a corner. */
  function fore1() {
    return keep('fore1', () => {
      const w = 780, h = 400, buf = new PixelBuffer(w, h), ink = ints(INKY), rng = new NT.Utils.Random(97);
      for (let x = 0; x < w; x++) {
        const base = Math.round(14 + 10 * noise2(x * 0.03, 1, 41) + 6 * noise2(x * 0.12, 2, 42));
        for (let y = 0; y < base; y++) buf.set(x, y, ink[0]);
        if (rng.next() < 0.18) {
          const len = Math.round(base + Math.pow(rng.next(), 2.2) * 70);
          for (let y = base; y < len; y++) buf.set(x, y, ink[y > len - 4 ? 2 : 1]);
          if (len - base > 26) for (let y = base; y < base + (len - base) * 0.55; y++) buf.set(x + 1, y, ink[1]);
        }
      }
      // a chain, hanging down on the left
      for (let y = 0; y < 196; y++) {
        const x = 70 + Math.round(Math.sin(y * 0.02) * 2), link = (y >> 2) & 1;
        if (link) {
          buf.set(x - 1, y, ink[2]);
          buf.set(x + 2, y, ink[2]);
          if ((y & 3) === 0 || (y & 3) === 3) buf.hline(x - 1, x + 2, y, ink[2]);
        } else buf.rect(x, y, 2, 1, ink[3]);
      }
      // rubble in the bottom right
      for (let x = 600; x < w; x++) {
        const top = Math.round(h - 34 - 26 * smooth((x - 600) / 140) - 8 * noise2(x * 0.08, 3, 43));
        for (let y = top; y < h; y++) buf.set(x, y, y === top ? ink[3] : ink[1]);
      }
      return buf.toCanvas();
    });
  }

  // =================================================================================================================
  // shot 2: from up above, behind you
  // =================================================================================================================

  // the same cell from high up over the doorway, looking down along it (z away; h up off the floor); the bars are at z
  // `bars`, just behind the camera, and the cave's light's out past them
  const R2 = { w: 680, h: 400, vx: 340, vy: -13, cam: 291.5, half: 300, top: 900, bars: 0.45, light: [-150, 260, -0.85] };
  const R2x = (X, z) => R2.vx + X / z, R2y = (hh, z) => R2.vy + (R2.cam - hh) / z;
  // the torches along the walls (their flames: z along, h up), the ones you see
  const TORCHES2 = [];
  for (const z of [1.25, 2, 3]) for (const side of [-1, 1]) TORCHES2.push({ x: Math.round(R2x(side * R2.half, z)) - side * Math.round(4 / z), y: Math.round(R2y(88, z)), z, side, k: Math.min(1, 1.25 / z) });

  function surface2(x, y) {
    const { vx, vy, cam, half, top } = R2;
    const dx = x + 0.5 - vx, dy = y + 0.5 - vy;
    const z = cam / dy, X = dx * z;
    if (Math.abs(X) <= half) return { kind: 'floor', X, h: 0, z };
    const zs = half / Math.abs(dx), hh = cam - dy * zs;
    if (hh >= 0 && hh <= top) return { kind: dx < 0 ? 'left' : 'right', X: Math.sign(dx) * half, h: hh, z: zs };
    return null;
  }

  function cell2() {
    return keep('cell2', () => {
      const { w, h, half } = R2, buf = new PixelBuffer(w, h);
      const straw = ints(STRAW), iron = ints(IRON), bone = ints(['#5e584c', '#8c8270', '#b8ae98', '#dcd4be']);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const s = surface2(x, y);
          if (!s) continue;
          if (s.kind === 'floor') {
            const Zw = s.z * 400, pa = s.z, pb = (400 * s.z * s.z) / R2.cam;
            let c = blocks(FLOOR, s.X + 37, Zw, 74, 74, pa, pb, 6, x, y);
            // straw along the right wall, a drain in the middle
            if (s.X > 170 && Zw > 420 && Zw < 760) {
              const sv = noise2(s.X * 0.09 + Zw * 0.05, Zw * 0.5 - s.X * 0.07, 8);
              if (sv > 0.6) c = shadeAt(straw, 0.3 + (sv - 0.6) * 2.4, x, y);
            }
            if (Math.abs(s.X) < 26 && Math.abs(Zw - 700) < 20) c = (Math.floor((s.X + 26) / 7) & 1) && Math.abs(Zw - 700) < 17 ? C(VOID[0]) : iron[3];
            buf.set(x, y, c);
          } else {
            buf.set(x, y, blocks(WALL, s.z * 400 * (s.kind === 'left' ? 1 : -1), s.h, 44, 22, (400 * s.z * s.z) / half, s.z, 5, x, y));
          }
        }
      }
      // a few bones, by the left wall
      for (const [X, z, a] of [[-240, 1.25, 0.4], [-215, 1.3, -0.7], [-262, 1.18, 1.2]]) {
        const x = R2x(X, z), y = R2y(0, z), c = Math.cos(a) * 5, sn = Math.sin(a) * 5;
        buf.line(Math.round(x - c), Math.round(y - sn), Math.round(x + c), Math.round(y + sn), bone[2]);
        buf.set(Math.round(x - c), Math.round(y - sn), bone[3]);
        buf.set(Math.round(x + c), Math.round(y + sn), bone[3]);
      }
      // the torches in their sconces (the cave's own, seen from up here)
      const t = A.torch(), out = buf.toCanvas(), ctx = out.getContext('2d');
      for (const T of TORCHES2) ctx.drawImage(t, Math.round(T.x - A.TORCH_TIP.x * T.k), Math.round(T.y - A.TORCH_TIP.y * T.k), Math.round(t.width * T.k), Math.round(t.height * T.k));
      return out;
    });
  }

  /** The cave's light, in through the bars behind you: on the floor, up the walls, striped. */
  function light2() {
    return keep('light2', () => {
      const { w, h, bars } = R2, [LX, LH, LZ] = R2.light, buf = new PixelBuffer(w, h);
      const col = Color.hexToRgb(BLUE);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const s = surface2(x, y);
          if (!s) continue;
          const k = (s.z - bars) / (s.z - LZ), hc = s.h + (LH - s.h) * k, Xc = s.X + (LX - s.X) * k;
          if (!through(Xc, hc)) continue;
          const dx = LX - s.X, dh = LH - s.h, dz = (s.z - LZ) * 400, d = Math.hypot(dx, dh, dz);
          const facing = s.kind === 'floor' ? dh / d : s.kind === 'left' ? dx / d : -dx / d;
          if (facing <= 0) continue;
          const I = clamp(facing * 2.2 * Math.min(1.5, (560 * 560) / (d * d)), 0, 1);
          const t = I * 4;
          let b = Math.floor(t);
          if (t - b > bayer(x, y)) b++;
          if (b > 0) buf.set(x, y, rgb((col.r * b) / 4, (col.g * b) / 4, (col.b * b) / 4));
        }
      }
      return buf.toCanvas();
    });
  }

  /** Chains hanging from the roof between you and the camera (dark, out of the light). */
  function fore2() {
    return keep('fore2', () => {
      const w = 760, h = 460, buf = new PixelBuffer(w, h), ink = ints(INKY);
      for (const [x0, len, sway] of [[54, 150, 0.03], [700, 210, -0.02], [612, 96, 0.025]]) {
        for (let y = 0; y < len; y++) {
          const x = x0 + Math.round(Math.sin(y * sway) * 6), link = (y >> 2) & 1;
          if (link) {
            buf.set(x - 2, y, ink[2]);
            buf.set(x + 2, y, ink[2]);
            if ((y & 3) === 0 || (y & 3) === 3) buf.hline(x - 2, x + 2, y, ink[2]);
          } else buf.rect(x - 1, y, 3, 1, ink[3]);
        }
      }
      return buf.toCanvas();
    });
  }

  // =================================================================================================================
  // shot 4: over your shoulder, at the wall at the far end
  // =================================================================================================================

  const R4 = { w: 760, h: 360, vx: 400, vy: 150, base: 252, girl: [430, 252], left: [346, 152], right: [514, 152] };

  /** The far wall (glacier ice, rock in it; cut stone along its foot) and the floor up to it, as if it were lit. */
  function wall4() {
    return keep('wall4', () => {
      const { w, h, vx, vy, base } = R4, buf = new PixelBuffer(w, h);
      const deep = ints(DEEP), rock = ints(ROCK), frost = ints(FROST);
      const N = coarse(w, h, 4, (x, y) => fbm(x * 0.02, y * 0.006, 51)), K = coarse(w, h, 4, (x, y) => fbm(x * 0.03, y * 0.03, 55));
      const St = coarse(w, h, 2, (x, y) => noise2(x * 0.11, y * 0.012, 53));
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (y < base) {
            // the far wall
            const n = N(x, y), streak = St(x, y);
            if (y > base - 40) buf.set(x, y, blocks(WALL, x * 1.6, (base - y) * 1.6, 44, 22, 1.6, 1.6, 7, x, y));
            else if (K(x, y) > 0.75) buf.set(x, y, shadeAt(rock, 0.3 + n * 0.3, x, y));
            else buf.set(x, y, shadeAt(deep, 0.32 + (n - 0.5) * 0.45 + (streak - 0.5) * 0.25, x, y));
            if (y === base - 41 && hash2(x, 61) < 0.3) buf.set(x, y, frost[1]);
          } else {
            // the floor, in perspective (a long lens: not much of it)
            const z = (R4.h - vy) / (y + 0.5 - vy) * 0.62, X = (x + 0.5 - vx) * z;
            buf.set(x, y, blocks(FLOOR, X * 2.2, z * 260, 74, 74, z * 2.2, (260 * z * z) / 130, 6, x, y));
          }
        }
      }
      // the sconces either side of her
      const out = buf.toCanvas(), ctx = out.getContext('2d'), t = A.torch();
      for (const [x, y] of [R4.left, R4.right]) ctx.drawImage(t, x - A.TORCH_TIP.x, y - A.TORCH_TIP.y);
      return out;
    });
  }

  // =================================================================================================================
  // shot 5: her, the camera coming down from the iron ring to her face
  // =================================================================================================================

  const R5 = { w: 720, h: 560, face: [360, 330], torches: [[178, 318], [542, 318]] };

  function wall5() {
    return keep('wall5', () => {
      const { w, h } = R5, buf = new PixelBuffer(w, h), deep = ints(DEEP), frost = ints(FROST);
      const N = coarse(w, h, 4, (x, y) => fbm(x * 0.012, y * 0.004, 51));
      const St = coarse(w, h, 3, (x, y) => noise2(x * 0.06, y * 0.008, 53)), Band = coarse(w, h, 4, (x, y) => noise2(x * 0.004, y * 0.03, 59));
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const n = N(x, y);
          buf.set(x, y, shadeAt(deep, 0.34 + (n - 0.5) * 0.5 + (St(x, y) - 0.5) * 0.3 + (Band(x, y) - 0.5) * 0.25, x, y));
        }
      }
      // cracks in the ice, running down and across it, branching; frost glinting here and there
      const rng = new NT.Utils.Random(523);
      const crack = (x, y, a, n, depth) => {
        for (let i = 0; i < n; i++) {
          const len = rng.range(8, 26), nx = x + Math.cos(a) * len, ny = y + Math.sin(a) * len;
          buf.line(Math.round(x) + 1, Math.round(y), Math.round(nx) + 1, Math.round(ny), deep[0]);
          buf.line(Math.round(x), Math.round(y), Math.round(nx), Math.round(ny), frost[1]);
          if (depth < 2 && rng.chance(0.3)) crack(nx, ny, a + rng.range(-1.1, 1.1), Math.max(1, n - i - 2), depth + 1);
          x = nx;
          y = ny;
          a += rng.range(-0.5, 0.5);
        }
      };
      for (let i = 0; i < 10; i++) {
        const x = rng.range(0, w), y = rng.range(0, h);
        if (Math.abs(x - R5.face[0]) < 90 && y > 150) continue; // (not behind her: you'd not see them)
        crack(x, y, rng.range(0.7, 2.4), rng.int(3, 7), 0);
      }
      for (let i = 0; i < 240; i++) buf.set(rng.int(0, w - 1), rng.int(0, h - 1), frost[rng.chance(0.3) ? 4 : 3]);
      const out = buf.toCanvas(), ctx = out.getContext('2d'), S = sconce();
      for (const [x, y] of R5.torches) ctx.drawImage(S.canvas, x - S.tip[0], y - S.tip[1]);
      return out;
    });
  }

  // =================================================================================================================
  // the film
  // =================================================================================================================

  // how each of you is lit, shot by shot (her units: from the middle of her face; yours: from your feet, up minus)
  const LIT = {
    you2dark: { ambient: 0.1, lights: [{ x: -40, y: 90, z: 35, power: 0.75 }] },
    you2lit: { ambient: 0.22, lights: [{ x: -110, y: -20, z: 45, power: 0.6 }, { x: 110, y: -20, z: 45, power: 0.6 }, { x: -40, y: 90, z: 35, power: 0.25 }] },
    you3: { ambient: 0.1, lights: [{ x: -80, y: -70, z: 18, power: 0.72 }, { x: 80, y: -70, z: 18, power: 0.55 }, { rim: true, power: 0.45, sharp: 2.2, dir: [0, -1], bias: 0.4 }] },
    // (your back, with the torches in front of you: all but black, the light only catching your edges)
    you4: (rim) => ({ ambient: 0.02, lights: [{ rim: true, power: rim, sharp: 3.2, dir: [0.5, -1], bias: 0.6 }] }),
    her4: { ambient: 0.14, lights: [{ x: -220, y: -60, z: 60, power: 0.95 }, { x: 220, y: -60, z: 60, power: 0.8 }, { x: 0, y: 80, z: 220, power: 0.15 }] },
    her5: { ambient: 0.12, lights: [{ x: -114, y: -8, z: 34, power: 0.95 }, { x: 114, y: -8, z: 34, power: 0.78 }, { x: 0, y: 60, z: 140, power: 0.17 }] },
    her6: { ambient: 0.12, lights: [{ x: -80, y: -30, z: 40, power: 0.95 }, { x: 85, y: -20, z: 35, power: 0.5 }, { x: 0, y: 60, z: 140, power: 0.18 }] },
  };
  /** Backlit, coming in through the doorway (k: 0 in it - 1 well in, out of its light). */
  function you1(k) {
    k = r2(k);
    return { ambient: 0.07, lights: [{ rim: true, power: r2(1.25 - 0.45 * k), sharp: 1.8, dir: [0.45, -0.9], bias: 0.7 }, { x: 0, y: -60, z: 170, power: r2(0.12 + 0.1 * k) }, { x: 20, y: 30, z: 70, power: 0.12 }] };
  }

  const STEP = Math.PI / 4; // (a walk's painted in 8 frames)
  const phaseOf = (ph) => (((Math.round(ph / STEP) % 8) + 8) % 8) * STEP;
  const scale1 = (z) => q(1.05 / z, 0.05);
  const in1 = (s) => q(clamp((2.1 - 1.05 / s) / 1.05, 0, 1), 0.1); // (how far in you are, at that size)
  const scale2 = (z) => q(2 / z, 0.1);
  // the light's colour on you, shot by shot (multiplied over the frames)
  const TINT = { s1: '#8ea0c8', s2dark: '#8a9cc4', s2lit: '#aabee6', s3: '#a4b8e0', s4: '#6a7aa4', her5: '#d6dff2', her6: '#dde4f3' };
  const FACE6 = { scale: 2.8, light: LIT.her6 };
  const FIG5 = { scale: 1.6, crop: [-62, -104, 62, 100], light: LIT.her5 };
  const FIG4 = { scale: 0.38, light: LIT.her4 };
  const breath4 = (b) => q(b, 1 / 3);

  NT.Films.cell = {
    create(film) {
      const g = film.game, look = HF.look(film.hero), S = {}, bits = new Bits();
      const tw = (props, sec, ease = Ease.inOutSine, obj = S) => g.tweens.to(obj, props, sec, { ease });

      // --- the frames you're in: what each shot will ask for -------------------------------------------------------
      const front = (pose, opts) => HF.front(look, pose, opts);
      // your brows, moving: { l0, l1, r0, r1 } (HF.BROWS' [raise, tilt] each), tweened from one look to the next and
      // rounded for the frames
      const brows = (name) => {
        const b = HF.BROWS[name];
        return { l0: b[0][0], l1: b[0][1], r0: b[1][0], r1: b[1][1] };
      };
      const browsTo = (o, name, sec = 0.25) => {
        g.tweens.kill(o);
        return g.tweens.to(o, brows(name), sec, { ease: Ease.outQuad });
      };
      const browsOf = (o) => [[q(o.l0, 0.4), q(o.l1, 0.4)], [q(o.r0, 0.4), q(o.r1, 0.4)]];
      const face1 = () => ({ eyes: 'serious', brows: browsOf(S.b1) });
      const frame1 = () => {
        const s = scale1(S.z1), light = you1(in1(s));
        if (S.walk1 > 0.25) return front({ walk: S.walk1 > 0.75 ? 1 : 0.5, phase: phaseOf(S.ph1), ...face1() }, { scale: s, light });
        return front({ turn: q(S.turn1, 0.5), up: q(S.up1, 0.5), ...face1() }, { scale: s, light });
      };
      const frame2 = () => {
        const s = scale2(S.z2), light = S.lit2 > 0.5 ? LIT.you2lit : LIT.you2dark;
        if (S.st2 > 0.1) return HF.above(look, { startle: q(S.st2, 0.5) }, { scale: s, light });
        return HF.above(look, { walk: S.walk2 > 0.75 ? 1 : S.walk2 > 0.25 ? 0.5 : 0, phase: S.walk2 > 0.25 ? phaseOf(S.ph2) : 0 }, { scale: s, light });
      };
      const shadow2 = () => front({ walk: S.walk2 > 0.75 ? 1 : S.walk2 > 0.25 ? 0.5 : 0, phase: S.walk2 > 0.25 ? phaseOf(S.ph2) : 0 }, { scale: 0.6, back: true, light: { ambient: 1 } });
      const body3 = (st, turn, up, br) => ({ startle: st, turn, up, breath: br });
      const pose3 = () => Object.assign(body3(q(S.st3, 0.3), q(S.turn3, 0.5), q(S.up3, 0.25), q(S.br3, 1)), { eyes: S.eyes3, brows: browsOf(S.b3), sweat: S.sweat3, lines: S.lines3, pale: S.pale3 });
      const frame3 = () => front(pose3(), { scale: 2, light: LIT.you3 });
      const body4 = (br, st) => ({ breath: br, startle: st });
      const frame4 = () => front(body4(q(S.br4, 1), q(S.st4, 0.3)), { back: true, scale: 3, light: LIT.you4(S.rim4 > 0.5 ? 1.8 : 0) });
      const girl4 = () => SA.figure({ lid: 0 }, FIG4);
      const girl5 = () => SA.figure({ breath: breath4(S.br5) }, FIG5);
      // her face as she comes round: her brows drawing together, her eyes opening a little (lid), her brows shifting
      const BROW6 = { stir: [0, 0.5], shift: [0.5, 0.1] };
      const pose6 = (lid, brow) => (brow === 'out' ? { lid } : { lid, brow: BROW6[brow] });
      const face6 = () => SA.face(pose6(q(S.lid6, 0.1), S.brow6), FACE6);

      const jobs = [cell1, light1, outside1, fore1, shafts1];
      const sizes = (a, b) => {
        const out = [];
        for (let s = a; s <= b + 0.001; s += 0.05) out.push(r2(s));
        return out;
      };
      const FACE1 = { eyes: 'serious', brows: browsOf(brows('serious')) };
      for (const s of sizes(0.5, 1)) for (let i = 0; i < 8; i++) jobs.push(() => front({ walk: 1, phase: i * STEP, ...FACE1 }, { scale: s, light: you1(in1(s)) }));
      for (const s of sizes(0.9, 1)) for (let i = 0; i < 8; i++) jobs.push(() => front({ walk: 0.5, phase: i * STEP, ...FACE1 }, { scale: s, light: you1(in1(s)) }));
      for (const turn of [-1, -0.5, 0, 0.5, 1]) for (const up of [0, 0.5, 1]) jobs.push(() => front({ turn, up, ...FACE1 }, { scale: 1, light: you1(in1(1)) }));
      jobs.push(cell2, light2, fore2);
      const sizes2 = [];
      for (let s = 1.6; s <= 2.31; s += 0.1) sizes2.push(r2(s));
      for (const s of sizes2) for (let i = 0; i < 8; i++) for (const lw of s < 1.75 ? [1, 0.5] : [1]) jobs.push(() => HF.above(look, { walk: lw, phase: i * STEP }, { scale: s, light: LIT.you2dark }));
      for (const s of [1.6, 1.7]) {
        jobs.push(() => HF.above(look, { walk: 0, phase: 0 }, { scale: s, light: LIT.you2dark }));
        for (const st of [0.5, 1]) jobs.push(() => HF.above(look, { startle: st }, { scale: s, light: LIT.you2lit }));
      }
      for (let i = 0; i < 8; i++) for (const lw of [1, 0.5]) jobs.push(() => front({ walk: lw, phase: i * STEP }, { scale: 0.6, back: true, light: { ambient: 1 } }));
      jobs.push(() => front({ walk: 0, phase: 0 }, { scale: 0.6, back: true, light: { ambient: 1 } }));
      // (close on you: each way you're lit - the looks on your face go on over these as they're wanted, quickly)
      for (const st of [0.9, 0.6, 0.3]) for (const br of [0, 1]) jobs.push(() => front(body3(st, 0, 0, br), { scale: 2, light: LIT.you3 }));
      for (const turn of [-0.5, 0, 0.5]) for (const up of [0, 0.25]) for (const br of [0, 1]) jobs.push(() => front(body3(0, turn, up, br), { scale: 2, light: LIT.you3 }));
      for (const br of [0, 1]) jobs.push(() => front(body3(0.3, 0, 0.25, br), { scale: 2, light: LIT.you3 }));
      jobs.push(wall4, () => blurWall(170, 96, 3, 0.36), () => blurWall(170, 96, 8, 0.3));
      for (const rim of [0, 1.8]) for (const br of [0, 1]) jobs.push(() => front(body4(br, 0), { back: true, scale: 3, light: LIT.you4(rim) }));
      for (const br of [0, 1]) jobs.push(() => front(body4(br, 0.3), { back: true, scale: 3, light: LIT.you4(1.8) }));
      jobs.push(girl4, wall5, () => sconce());
      for (const b of [0, 1 / 3, 2 / 3, 1]) jobs.push(() => SA.figure({ breath: breath4(b) }, FIG5));
      jobs.push(() => SA.face(pose6(0, 'out'), FACE6));
      for (let i = 0; i <= 6; i++) jobs.push(() => SA.face(pose6(q(i / 10, 0.1), 'stir'), FACE6));
      jobs.push(() => SA.face(pose6(0.6, 'shift'), FACE6));

      // --- the light, every frame ------------------------------------------------------------------------------
      const L1 = new Light(R1.w, R1.h), L2 = new Light(R2.w, R2.h), L4 = new Light(R4.w, R4.h), L5 = new Light(R5.w, R5.h);

      // --- the shots ---------------------------------------------------------------------------------------------

      const shot1 = {
        w: R1.w, h: R1.h, cam0: { x: 360, y: 180 },
        layers: [
          { depth: 0.8, draw: (ctx) => {
            ctx.drawImage(outside1(), 0, 0);
            const f = flicker(film.t, 1);
            Lighting.bloom(ctx, Lighting.glow(44, '#3c64b0', 5, 1.4), POLE1.x, POLE1.y - 4, 0.55 * f);
            drawFlame(ctx, [7, 12], POLE1.x, POLE1.y + 1, film.t, 1);
          } },
          { depth: 1, draw: (ctx) => {
            const art = cell1();
            ctx.drawImage(art, 0, 0);
            const L = L1.begin(DARK).image(light1(), flicker(film.t, 1) * 1.05);
            L.glow(150, '#2a3c5c', R1.vx, R1y(60, R1.wall), 0.8);
            // your shadow, laid out toward the camera (and a darker patch right under you)
            if (S.z1 < 2.12) {
              const f = frame1(), [LX, LH, LZ] = R1.light, X = S.x1, z = S.z1;
              const fx = R1x(X, z), fy = R1y(0, z);
              const dX = X - LX, dZ = (z - LZ) * 400, d = Math.hypot(dX, dZ);
              const len = Math.min((94 * d) / (LH - 94), ((z - 0.62) * 400 * d) / Math.max(1, -dZ));
              const tX = X + (dX / d) * len, tz = z + ((dZ / d) * len) / 400;
              const k = S.walk1 ? (1.05 / z) / scale1(z) : 1;
              L.shade((c) => {
                castShadow(c, silhouette(f.canvas, DARK), f.ax, f.ay, fx, fy, R1x(tX, tz), R1y(0, tz), k * Math.sqrt(z / tz) * 1.15);
                c.fillStyle = DARK;
                c.fillRect(Math.round(fx - 9 * k / z), Math.round(fy - 1), Math.round(18 * k / z), 3);
              });
            }
            L.over(ctx, art);
          } },
          { depth: 1, draw: (ctx) => {
            const f = frame1(), z = S.z1, k = S.walk1 ? (1.05 / z) / scale1(z) : 1;
            const fx = R1x(S.x1, z), fy = R1y(0, z);
            const w = f.canvas.width * k, h = f.canvas.height * k;
            ctx.drawImage(tinted(f.canvas, TINT.s1), fx - f.ax * k, fy - f.ay * k, w, h);
            bits.draw(ctx);
          } },
          { depth: 1, blend: 'lighter', draw: (ctx) => {
            const sh = shafts1();
            ctx.globalAlpha = flicker(film.t, 1);
            ctx.drawImage(sh, 0, 0, R1.w, R1.h);
            ctx.globalAlpha = 1;
            S.dust1.draw(ctx, (x, y) => 0.25 + sh.amount(x, y) * 6);
          } },
          { depth: 1.22, ox: -30, oy: -20, image: fore1 },
        ],
        update(dt) {
          S.dust1.update(dt);
          if (Math.random() < dt * 9) S.dust1.add({ x: 200 + Math.random() * 330, y: 90 + Math.random() * 230, vx: (Math.random() - 0.5) * 3, vy: -1 - Math.random() * 3, wob: 2, life: 4 + Math.random() * 4, color: '#c8dcff', alpha: 0.9 });
        },
      };

      const shot2 = {
        w: R2.w, h: R2.h, cam0: { x: 340, y: 190 },
        layers: [
          { depth: 1, draw: (ctx) => {
            const art = cell2();
            ctx.drawImage(art, 0, 0);
            const lit = S.lit2, t = film.t;
            const L = L2.begin(lit > 0.5 ? '#151c2e' : DARK).image(light2(), 1);
            // your shadow, out ahead of you (from the doorway's light, behind)
            {
              const f = shadow2(), z = S.z2, fx = R2x(0, z), fy = R2y(0, z);
              L.shade((c) => castShadow(c, silhouette(f.canvas, lit > 0.5 ? '#151c2e' : DARK), f.ax, f.ay, fx, fy, fx + 34, fy - 150, 3 / z));
            }
            // the torches: a sputter first, then all of them
            TORCHES2.forEach((T, i) => {
              const on = S.lit2 * flicker(t, i + 3) + (i === 0 ? S.sputter : 0);
              if (on <= 0.01) return;
              L.glow(130 * T.k, TORCH, T.x, T.y + 4, on * 0.85 * S.boost2);
              L.glow(190 * T.k, TORCH, T.x - T.side * 60 * T.k, T.y + 110 * T.k, on * 0.5 * S.boost2);
            });
            L.over(ctx, art);
            // the dark right under you
            const z = S.z2, fx = R2x(0, z), fy = R2y(0, z);
            ctx.fillStyle = 'rgba(4, 6, 12, 0.55)';
            ctx.beginPath();
            ctx.ellipse(fx, fy - 3, 24 / z, 9 / z, 0, 0, TAU);
            ctx.fill();
          } },
          { depth: 1, draw: (ctx) => {
            const f = frame2(), z = S.z2, k = S.walk2 > 0.02 ? (2 / z) / scale2(z) : 1;
            const fx = R2x(0, z), fy = R2y(0, z) + S.hop2;
            ctx.drawImage(tinted(f.canvas, S.lit2 > 0.5 ? TINT.s2lit : TINT.s2dark), fx - f.ax * k, fy - f.ay * k, f.canvas.width * k, f.canvas.height * k);
          } },
          { depth: 1, blend: 'lighter', draw: (ctx) => {
            const t = film.t;
            TORCHES2.forEach((T, i) => {
              const on = S.lit2 * flicker(t, i + 3) + (i === 0 ? S.sputter : 0);
              if (on <= 0.01) return;
              Lighting.bloom(ctx, Lighting.glow(Math.round(32 * T.k), '#2e58b0', 5, 1.3), T.x, T.y - 6 * T.k, on * 0.8 * S.boost2);
            });
            bits.draw(ctx);
          } },
          { depth: 1, draw: (ctx) => {
            const t = film.t;
            TORCHES2.forEach((T, i) => {
              const on = S.lit2 + (i === 0 ? S.sputter : 0);
              if (on > 0.5) drawFlame(ctx, T.z < 1.5 ? [9, 15] : T.z < 2.5 ? [7, 12] : [5, 9], T.x, T.y + 1, t, i + 3, S.burst2);
            });
          } },
          { depth: 1.5, ox: -40, oy: -30, image: fore2 },
        ],
      };

      const shot3 = {
        w: 640, h: 360, cam0: { x: 320, y: 180 }, zoom0: 1.06,
        layers: [
          { depth: 0.55, px: 4, ox: -20, oy: -12, image: () => blurWall(170, 96, 3, 0.36) },
          { depth: 0.6, blend: 'lighter', draw: (ctx) => {
            const t = film.t;
            Lighting.bloom(ctx, Lighting.glow(120, '#2a4c8c', 6, 1.1), 40, 140, 0.8 * flicker(t, 4));
            Lighting.bloom(ctx, Lighting.glow(120, '#2a4c8c', 6, 1.1), 610, 120, 0.7 * flicker(t, 6));
            Lighting.bloom(ctx, Lighting.glow(30, '#4870b8', 4, 1), 560, 250, 0.35 * flicker(t, 7));
            Lighting.bloom(ctx, Lighting.glow(22, '#4870b8', 4, 1), 96, 270, 0.3 * flicker(t, 8));
          } },
          { depth: 1, px: 2, draw: (ctx) => {
            const f = frame3();
            ctx.drawImage(tinted(f.canvas, TINT.s3), Math.round(165 - f.ax), Math.round(222 - f.ay));
          } },
          { depth: 1, blend: 'lighter', draw: (ctx) => S.dust3.draw(ctx) },
        ],
        update(dt) {
          S.dust3.update(dt);
          if (Math.random() < dt * 5) S.dust3.add({ x: Math.random() * 640, y: 60 + Math.random() * 260, vx: (Math.random() - 0.5) * 6, vy: -2 - Math.random() * 4, wob: 3, size: Math.random() < 0.3 ? 2 : 1, life: 3 + Math.random() * 3, color: '#a8c4f0', alpha: 0.5 });
        },
      };

      const shot4 = {
        w: R4.w, h: R4.h, cam0: { x: 380, y: 180 },
        layers: [
          { depth: 0.85, draw: (ctx) => {
            const art = wall4(), t = film.t;
            ctx.drawImage(art, 0, 0);
            const her = girl4();
            ctx.drawImage(her.canvas, Math.round(R4.girl[0] - her.ox), Math.round(R4.girl[1] - 205 * FIG4.scale - her.oy));
            const L = L4.begin('#070b14');
            L.glow(260, '#5878a8', -20, 420, 0.8 * flicker(t, 3));
            L.glow(260, '#5878a8', 780, 420, 0.8 * flicker(t, 4));
            for (const [side, P, seed] of [['left4', R4.left, 9], ['right4', R4.right, 10]]) {
              const k = S[side];
              if (k > 0.01) L.glow(170 * (0.35 + 0.65 * Math.min(1, k)), TORCH, P[0], P[1] + 10, Math.min(1.6, k) * flicker(t, seed));
            }
            L.over(ctx, null);
          } },
          { depth: 0.85, blend: 'lighter', draw: (ctx) => {
            const t = film.t;
            for (const [side, P, seed] of [['left4', R4.left, 9], ['right4', R4.right, 10]]) {
              const k = S[side];
              if (k > 0.01) Lighting.bloom(ctx, Lighting.glow(24, '#2e58b0', 5, 1.3), P[0], P[1] - 5, Math.min(1, k) * 0.9 * flicker(t, seed));
            }
            bits.draw(ctx);
          } },
          { depth: 0.85, draw: (ctx) => {
            const t = film.t;
            if (S.left4 > 0.05) drawFlame(ctx, [7, 12], R4.left[0], R4.left[1] + 1, t, 9, S.burstL);
            if (S.right4 > 0.05) drawFlame(ctx, [7, 12], R4.right[0], R4.right[1] + 1, t, 10, S.burstR);
          } },
          { depth: 1.3, draw: (ctx) => {
            const f = frame4();
            ctx.drawImage(tinted(f.canvas, TINT.s4), Math.round(140 - f.ax), Math.round(345 - f.ay + S.back4));
          } },
        ],
      };

      const shot5 = {
        w: R5.w, h: R5.h, cam0: { x: 360, y: 180 },
        layers: [
          { depth: 0.9, draw: (ctx) => {
            const art = wall5(), t = film.t;
            ctx.drawImage(art, 0, 0);
            const L = L5.begin('#090d18');
            R5.torches.forEach(([x, y], i) => L.glow(230, TORCH, x, y + 10, flicker(t, 11 + i)));
            L.glow(200, '#6a86b8', R5.face[0], R5.face[1] + 60, 0.4);
            L.over(ctx, null);
          } },
          { depth: 0.9, blend: 'lighter', draw: (ctx) => {
            const t = film.t;
            R5.torches.forEach(([x, y], i) => Lighting.bloom(ctx, Lighting.glow(44, '#2e58b0', 5, 1.3), x, y - 10, 0.85 * flicker(t, 11 + i)));
          } },
          { depth: 0.9, draw: (ctx) => {
            R5.torches.forEach(([x, y], i) => drawFlame(ctx, [13, 22], x, y + 1, film.t, 11 + i));
          } },
          { depth: 1, draw: (ctx) => {
            const her = girl5();
            ctx.drawImage(tinted(her.canvas, TINT.her5), Math.round(R5.face[0] - her.ox), Math.round(R5.face[1] - her.oy));
          } },
          { depth: 1, blend: 'lighter', draw: (ctx) => S.dust5.draw(ctx) },
        ],
        update(dt) {
          S.dust5.update(dt);
          for (const [x, y] of R5.torches) if (Math.random() < dt * 4) S.dust5.add({ x: x + (Math.random() - 0.5) * 6, y: y - 16, vx: (Math.random() - 0.5) * 8, vy: -14 - Math.random() * 16, wob: 6, life: 1.2 + Math.random(), color: Math.random() < 0.5 ? '#86ccff' : '#d0f2ff', alpha: 0.9 });
          if (Math.random() < dt * 3) S.dust5.add({ x: 200 + Math.random() * 320, y: 80 + Math.random() * 300, vx: (Math.random() - 0.5) * 3, vy: 3 + Math.random() * 4, wob: 3, life: 4 + Math.random() * 3, color: '#b8d0f0', alpha: 0.45 });
        },
      };

      const shot6 = {
        w: 640, h: 360, cam0: { x: 320, y: 180 },
        layers: [
          { depth: 0.5, px: 4, ox: -20, oy: -12, image: () => blurWall(170, 96, 8, 0.3) },
          { depth: 0.6, blend: 'lighter', draw: (ctx) => {
            const t = film.t;
            Lighting.bloom(ctx, Lighting.glow(140, '#24427a', 6, 1.1), -10, 150, 0.85 * flicker(t, 11));
            Lighting.bloom(ctx, Lighting.glow(140, '#24427a', 6, 1.1), 650, 170, 0.7 * flicker(t, 12));
          } },
          { depth: 1, px: 2, oy: () => Math.sin(film.t * TAU / 4.2) * 0.8, draw: (ctx) => {
            const f = face6();
            ctx.drawImage(tinted(f.canvas, TINT.her6), Math.round(160 - f.ox), Math.round(92 - f.oy));
          } },
        ],
      };

      // what's in the air goes on moving, and is gone when the shot changes
      for (const sh of [shot1, shot2, shot3, shot4, shot5, shot6]) {
        const own = sh.update;
        sh.update = (dt, f) => {
          bits.update(dt);
          if (own) own(dt, f);
        };
        sh.enter = () => (bits.list.length = 0);
      }

      return {
        *play() {
          const audio = g.audio;
          film.vignette = 0.8;
          film.drift = 0.7;
          Object.assign(S, {
            z1: 2.1, x1: -4, ph1: 0, walk1: 1, turn1: 0, up1: 0, br1: 0, dust1: new Bits(), b1: brows('serious'),
            z2: 0.88, ph2: 0, walk2: 1, lit2: 0, sputter: 0, boost2: 1, burst2: 1, st2: 0, hop2: 0,
            st3: 0.9, eyes3: 'wide', turn3: 0, up3: 0, br3: 0, hop3: 0, dust3: new Bits(), b3: brows('startle'), sweat3: 0, lines3: 0, pale3: 0,
            br4: 0, rim4: 0, left4: 0, right4: 0, burstL: 1, burstR: 1, st4: 0, back4: 0,
            br5: 0, dust5: new Bits(), lid6: 0, brow6: 'out',
          });
          const woah = NT.FrostScene.line('woah', film.slot.gender);
          audio.voice.preload([woah.voice]);
          audio.music.stop(1);
          audio.ambient(true, 'cell');

          // under the black: everything it'll need painted (your steps going on, into the dark)
          film.prepare(jobs);
          let steps = 0;
          while (!film.ready()() || steps < 2) {
            film.sound('cellStep', { pitch: 0.95 + (steps % 2) * 0.08, far: 1 });
            steps++;
            const until = film.t + 0.62;
            yield () => film.t >= until;
          }
          film.clock();

          // 1 --- in through the doorway
          film.cut(shot1);
          film.fadeTo(0, 1.8, Ease.outQuad);
          film.move({ zoom: 1.05, y: 186 }, 9, Ease.inOutSine);
          let walking = true, lastStep = 0;
          const walk1 = g.scripts.start((function* () {
            while (walking) {
              const dt = 1 / 60, sp = S.walk1;
              S.z1 = Math.max(1.05, S.z1 - dt * 0.255 * sp);
              const before = Math.floor((S.ph1 + Math.PI / 2) / Math.PI);
              S.ph1 += dt * 5.2 * sp;
              if (Math.floor((S.ph1 + Math.PI / 2) / Math.PI) !== before && film.t - lastStep > 0.2) {
                lastStep = film.t;
                film.sound('cellStep', { pitch: 0.95 + Math.random() * 0.1 });
              }
              yield null;
            }
          })());
          yield () => S.z1 <= 1.12;
          tw({ walk1: 0 }, 0.6, Ease.outQuad);
          yield () => S.walk1 <= 0.02 || S.z1 <= 1.05;
          walking = false;
          g.scripts.stop(walk1);
          S.walk1 = 0;
          const puff = (x, y, n = 6) => {
            for (let i = 0; i < n; i++) bits.add({ x: x + (Math.random() - 0.5) * 3, y: y + (Math.random() - 0.5) * 2, vx: (Math.random() - 0.5) * 7, vy: -4 - Math.random() * 5, drag: 0.6, grow: 1.4, life: 1.1 + Math.random() * 0.6, color: '#c0d4f2', alpha: 0.32 });
          };
          const head1 = () => [R1x(S.x1, S.z1), R1y(0, S.z1) - 74 / S.z1];
          yield 0.35;
          film.sound('breath', {});
          puff(...head1());
          yield 0.5;
          // a good look round, your brows going as you look (what's that, over there... and up there?)
          tw({ turn1: -1 }, 0.4);
          browsTo(S.b1, 'knit', 0.3);
          yield 0.95;
          tw({ turn1: 1 }, 0.55);
          browsTo(S.b1, 'raiseL', 0.35);
          yield 0.9;
          film.sound('breath', {});
          puff(...head1());
          tw({ turn1: 0.25, up1: 1 }, 0.5);
          browsTo(S.b1, 'up', 0.35);
          yield 1.0;
          tw({ turn1: 0, up1: 0 }, 0.4);
          browsTo(S.b1, 'serious', 0.3);
          yield 0.55;

          // 2 --- from up above: on in
          film.cut(shot2);
          film.move({ y: 180 }, 3.4, Ease.inOutSine);
          walking = true;
          const walk2 = g.scripts.start((function* () {
            while (walking) {
              const dt = 1 / 60, sp = S.walk2;
              S.z2 = Math.min(1.24, S.z2 + dt * 0.112 * sp);
              const before = Math.floor((S.ph2 + Math.PI / 2) / Math.PI);
              S.ph2 += dt * 4.6 * sp;
              if (sp > 0.3 && Math.floor((S.ph2 + Math.PI / 2) / Math.PI) !== before) film.sound('cellStep', { pitch: 0.93 + Math.random() * 0.1, far: 0.6 });
              yield null;
            }
          })());
          yield () => S.z2 >= 1.17;
          tw({ walk2: 0 }, 0.6, Ease.outQuad);
          yield () => S.walk2 <= 0.02;
          walking = false;
          g.scripts.stop(walk2);
          yield 0.6;
          // a sputter...
          const T0 = TORCHES2[0], sparks = (T, n, sp) => {
            for (let i = 0; i < n; i++) bits.add({ x: T.x + (Math.random() - 0.5) * 4, y: T.y - 2, vx: (Math.random() - 0.5) * sp, vy: -Math.random() * sp - 10, ay: 120, life: 0.4 + Math.random() * 0.4, color: Math.random() < 0.5 ? '#86ccff' : '#ffffff', fadeIn: 0.01 });
          };
          film.sound('torchSputter', {});
          for (const [on, sec] of [[0.9, 0.06], [0, 0.11], [0.6, 0.05], [0, 0.22], [1, 0.04], [0, 0.3]]) {
            S.sputter = on;
            if (on) sparks(T0, 4, 50);
            yield sec;
          }
          // ...then all of them at once
          S.lit2 = 1;
          S.boost2 = 1.8;
          S.burst2 = 1.9;
          tw({ boost2: 1 }, 0.7, Ease.outQuad);
          tw({ burst2: 1 }, 0.4, Ease.outQuad);
          for (const T of TORCHES2) sparks(T, 7, 70);
          film.sound('torchesAll', {});
          film.say(woah, 1.2); // (the word's over in half a second: the rest of the recording's quiet)
          film.flashOf('#cfe2ff', 0.5, 0.45);
          film.shake(0.5);
          // and you jump: hands up, and back a step
          S.st2 = 1;
          S.hop2 = 0;
          tw({ hop2: -9 }, 0.09, Ease.outQuad);
          tw({ z2: S.z2 - 0.05 }, 0.3, Ease.outQuad);
          yield 0.09;
          tw({ hop2: 0 }, 0.2, Ease.inQuad);
          yield 0.32;

          // 3 --- close on you: that made you jump
          film.cut(shot3);
          film.sound('startle', {});
          film.sound('heartbeat', { group: 'heart' });
          Object.assign(S, { st3: 0.9, eyes3: 'wide', sweat3: 1, lines3: 1, pale3: 0 });
          Object.assign(S.b3, brows('startle'));
          const calm = tw({ st3: 0.6 }, 0.5, Ease.outQuad);
          yield () => calm.done; // (not a set time: the tween can land a frame after it, and put its number back)
          S.lines3 = 0;
          browsTo(S.b3, 'up', 0.3);
          yield 0.45;
          // getting a hold of yourself: hands down, breathing - and a good hard look round
          const settle = tw({ st3: 0 }, 0.45, Ease.inOutSine);
          S.eyes3 = 'open';
          browsTo(S.b3, 'knit', 0.4);
          const breathe = g.scripts.start((function* () {
            for (;;) {
              S.br3 = 1;
              yield 0.28;
              S.br3 = 0;
              yield 0.36;
            }
          })());
          yield () => settle.done;
          Object.assign(S, { st3: 0, eyes3: 'serious', sweat3: 0 });
          yield 0.25;
          tw({ turn3: -0.5 }, 0.25);
          browsTo(S.b3, 'raiseR', 0.3);
          yield 0.7;
          tw({ turn3: 0.5 }, 0.3);
          browsTo(S.b3, 'knit', 0.3);
          yield 0.7;
          tw({ turn3: 0, up3: 0.25 }, 0.3);
          browsTo(S.b3, 'serious', 0.3);
          film.move({ zoom: 1.14, y: 168 }, 1.7, Ease.inOutSine);
          yield 0.55;
          // ...and there's something on the wall at the far end. Your eyes go wide - and it's not good
          S.eyes3 = 'wide';
          browsTo(S.b3, 'fear', 0.2);
          film.sound('dread', {});
          yield 0.08;
          Object.assign(S, { eyes3: 'shock', sweat3: 1, pale3: 1 });
          tw({ st3: 0.3 }, 0.35, Ease.outQuad); // (shrinking back from it)
          yield 1.0;
          g.scripts.stop(breathe);

          // 4 --- over your shoulder: the far wall
          film.cut(shot4);
          film.sound('drone', { group: 'drone' });
          yield 0.85;
          const ignite = (side, burst, P) => {
            S[side] = 1.7;
            S[burst] = 2.2;
            tw({ [side]: 1 }, 0.8, Ease.outQuad);
            tw({ [burst]: 1 }, 0.35, Ease.outQuad);
            for (let i = 0; i < 9; i++) bits.add({ x: P[0] + (Math.random() - 0.5) * 4, y: P[1] - 4, vx: (Math.random() - 0.5) * 60, vy: -Math.random() * 60 - 10, ay: 110, life: 0.4 + Math.random() * 0.5, color: Math.random() < 0.5 ? '#86ccff' : '#ffffff', fadeIn: 0.01 });
            film.sound('torchIgnite', { pan: side === 'left4' ? -0.4 : 0.4 });
            film.shake(0.12);
          };
          ignite('left4', 'burstL', R4.left);
          S.rim4 = 1;
          yield 0.75;
          ignite('right4', 'burstR', R4.right);
          yield 0.5;
          film.sound('reveal', { group: 'reveal' });
          // there's someone there: you flinch, and back off a step
          S.st4 = 0.3;
          tw({ back4: 4 }, 0.3, Ease.outQuad);
          film.move({ x: 432, y: 168, zoom: 1.28 }, 4.2, Ease.inOutSine);
          const breathe4 = g.scripts.start((function* () {
            for (;;) {
              S.br4 = S.br4 ? 0 : 1;
              yield 1.3;
            }
          })());
          yield 1.2;
          S.st4 = 0;
          yield 2.8;
          g.scripts.stop(breathe4);

          // 5 --- her: down from the ring to her face
          film.cut(shot5);
          const sleep = g.scripts.start((function* () {
            for (let t = 0; ; t += 1 / 60) {
              S.br5 = 0.5 - 0.5 * Math.cos((t * TAU) / 4.2);
              yield null;
            }
          })());
          yield 0.4;
          film.move({ y: R5.face[1] - 10 }, 4.4, Ease.inOutSine);
          yield 2.0;
          film.sound('chainClink', {});
          yield 2.9;

          // 6 --- close on her face: she comes round
          film.cut(shot6);
          film.move({ zoom: 1.07 }, 9, Ease.inOutSine);
          yield 1.5;
          S.brow6 = 'stir'; // (her brows drawing together)
          yield 0.4;
          S.lid6 = 0.1; // (a flicker of her lashes)
          yield 0.12;
          S.lid6 = 0;
          yield 0.9;
          film.sound('eyeOpen', { group: 'eyes' });
          const open6 = tw({ lid6: 0.6 }, 2.4, Ease.inOutSine);
          yield () => open6.done;
          yield 0.5;
          S.brow6 = 'shift'; // (and up a little: she's coming round)
          yield 1.6;
          film.sound('filmEnd', {});
          audio.stop('drone', 2.2);
          audio.stop('reveal', 2.2);
          const out = film.fadeTo(1, 2.0, Ease.inQuad);
          yield () => out.done;
          g.scripts.stop(sleep);
          yield 0.6;
        },
        exit() {
          // (it's not going to be seen again for a while: let it all go)
          kept.clear();
          HF.clear();
          SA.clear();
        },
      };
    },
  };
})(window.NT);
