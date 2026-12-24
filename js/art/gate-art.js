/*
 * The elven kingdom's great gate, drawn in code: what stands at the far end of the greenever forest
 * (js/game/play/forest.js, js/game/play/forest-gate.js), and its back, inside (js/game/play/kingdom.js).
 *
 *   gate()      its face, out in the forest: two round towers of pale stone, roofs of green copper with gold at
 *               the tips, a pennant each; between them the doors - dark planks, bands of iron studded all over, and a
 *               tree inlaid across the two of them in gold (its roots at the bottom, its branches spread out over the
 *               top); great iron rings to pull them by; along the top, a rail of iron and a row of gold leaves on
 *               spikes, a big gold leaf in the middle. Ivy up the stone; moss at the foot. GATE: where it all is
 *   wall()      the kingdom's wall, a stretch of it (it tiles sideways): the same stone, battlements along the top,
 *               ivy. It runs off into the trees from the gate (further back than the gate: the trees are in front)
 *   turret()    the round tower at the end of that stretch (like the gate's, plainer): TURRET
 *   inner()     the same gate from inside: the doors' backs - planks, ledges, braces, a great bar across them in iron
 *               brackets - and lamps on the towers
 *   upper()     what's over the forest, when you look up the gate: leaves, layer on layer, the way the forest's are
 *   holdMark(k) a handhold on the climb, lit up (k: 0-1, how lit; the minigame's)
 *
 * Light comes from up on the right (as in the forest). Everything's made once and kept.
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer, Utils } = NT;
  const C = (h) => Color.toInt(h);
  const { clamp, TAU } = Utils;
  const bayer = PixelBuffer.bayer;
  const cache = new Map();
  const kept = (name, fn) => {
    let c = cache.get(name);
    if (!c) cache.set(name, (c = fn()));
    return c;
  };

  // dark to light
  const STONE = ['#2a2e33', '#454b51', '#666d70', '#8c9290', '#b3b6ad', '#d4d5ca', '#ecede2'].map(C);
  const COPPER = ['#11272a', '#1c3d39', '#2a584c', '#3f775f', '#5b9578', '#86b994', '#b8dcb4'].map(C);
  const WOOD = ['#140c09', '#22150e', '#331f14', '#472c1b', '#5c3a24', '#764d2f', '#916239'].map(C);
  const IRON = ['#0f1116', '#20242b', '#363b44', '#535a65', '#7d858f', '#aeb5bc'].map(C);
  const GOLD = ['#583a0e', '#8e631a', '#c3942f', '#e4bf55', '#f8e392', '#fffbe0'].map(C);
  const IVY = ['#102a20', '#1a422d', '#285d39', '#3b7b44', '#5a9b4f', '#88c161'].map(C);
  const MOSS = ['#22472c', '#356a35', '#52903d', '#7cb64a'].map(C);
  const BANNER = ['#0f2a1c', '#1a4a2e', '#2a6a3e', '#3f8a4c'].map(C);
  const SLOT = C('#0a0c0f');

  // where everything is on the gate (px, in its canvas): the floor (the row that stands on the ground), the doors (and
  // the seam down the middle of them), the iron bands across them, the rail along the top, the towers
  const OY = 46; // (room over the roofs: everything below is this far down)
  const GATE = {
    w: 360, h: 596 + OY, floor: 594 + OY,
    doors: { x0: 72, x1: 288, top: 170 + OY, seam: 180 },
    bands: [204, 276, 350, 424, 500, 562].map((y) => y + OY),
    rail: 160 + OY, // (the top of the rail along the top of the doors: the top of the climb)
    towers: [[0, 72], [288, 360]],
    towerTop: 104 + OY, // (the top of the stone: the parapet's above it, the roof above that)
    rings: [[163, 458 + OY], [197, 458 + OY]],
  };
  const WALL = { w: 160, h: 430, floor: 426 }; // (the wall's stretch: its top at 0)
  const TURRET = { w: 84, h: 602, floor: 600, x0: 14, tw: 56, top: 130 }; // (the tower at the end of it: its stone from x0, tw wide)

  /** A ramp picked at L (0-1), dithered between neighbours. */
  function shade(ramp, L, x, y) {
    const t = clamp(L, 0, 1) * (ramp.length - 1);
    let k = Math.floor(t);
    if (t - k > bayer(x, y)) k++;
    return ramp[Math.min(ramp.length - 1, k)];
  }

  /** A smooth line through points (Catmull-Rom), open. */
  function smooth(pts, res = 8) {
    const out = [], n = pts.length;
    const at = (i) => pts[Math.max(0, Math.min(n - 1, i))];
    for (let i = 0; i < n - 1; i++) {
      const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
      for (let k = 0; k < res; k++) {
        const t = k / res, t2 = t * t, t3 = t2 * t;
        out.push([0, 1].map((j) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)));
      }
    }
    out.push(pts[n - 1]);
    return out;
  }

  /** Pixels along a smooth line (w: how thick). */
  function curve(b, pts, c, w = 1) {
    const s = smooth(pts);
    for (let i = 0; i < s.length - 1; i++) {
      const [x0, y0] = s[i], [x1, y1] = s[i + 1];
      const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
      for (let k = 0; k <= n; k++) {
        const x = Math.round(x0 + ((x1 - x0) * k) / n), y = Math.round(y0 + ((y1 - y0) * k) / n);
        b.set(x, y, c);
        if (w > 1) b.set(x + 1, y, c);
        if (w > 2) b.set(x, y + 1, c);
      }
    }
    return s;
  }

  /** A leaf: an almond, its point toward (dx, dy) from (x, y), so long; a vein down it. Gold, or whatever ramp. */
  function leaf(b, x, y, dx, dy, len, ramp, wide = 0.36) {
    const m = Math.hypot(dx, dy) || 1, ux = dx / m, uy = dy / m, nx = -uy, ny = ux;
    for (let t = 0; t <= len; t += 0.5) {
      const half = Math.sin((t / len) * Math.PI) * len * wide;
      for (let s = -half; s <= half; s += 0.5) {
        const px = Math.round(x + ux * t + nx * s), py = Math.round(y + uy * t + ny * s);
        const lit = s * (nx + ny * -0.5) > 0 ? 1 : 0; // (the side toward the light)
        b.set(px, py, ramp[clamp(2 + lit + (Math.abs(s) < 0.6 ? 1 : 0), 0, ramp.length - 1)]);
      }
    }
    for (let t = 1; t < len - 1; t++) b.set(Math.round(x + ux * t), Math.round(y + uy * t), ramp[1]); // (the vein)
  }

  // --- stone -----------------------------------------------------------------------------------------

  /**
   * Courses of dressed stone over a box, lit L(x, y) (0-1) - each block its own shade, the joints dark, the top of each
   * block catching the light; dirtier toward the bottom. rowH: how tall a course is.
   */
  function masonry(b, x0, y0, w, h, L, seed, rowH = 11, floor = y0 + h) {
    for (let y = y0; y < y0 + h; y++) {
      const course = Math.floor((floor - 1 - y) / rowH), inRow = (floor - 1 - y) % rowH;
      const off = Utils.hash2(course, seed) * 24;
      for (let x = x0; x < x0 + w; x++) {
        const along = x - x0 + off, block = Math.floor(along / 21), inBlock = along - block * 21;
        let l = L(x, y) + (Utils.hash2(block + course * 31, seed + 3) - 0.5) * 0.12;
        l -= Math.max(0, (y - (floor - 60)) / 60) * 0.12; // (grime, near the ground)
        l += (NT.ForestArt.noise2(x * 0.15, y * 0.09, seed) - 0.5) * 0.1;
        if (inRow === 0 || inBlock < 1) l -= 0.3; // (the joints)
        else if (inRow === rowH - 1) l += 0.08; // (each block's top)
        else if (inRow === 1) l -= 0.05;
        b.set(x, y, shade(STONE, l, x, y));
      }
    }
  }

  /** How lit a round tower is, across it (light from the right: brightest a bit past the middle). */
  const roundLit = (u) => 0.14 + 0.7 * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(clamp(u, 0, 1), 1.45))), 0.75);

  /** An arrow slit: dark, narrow, a point on top, its stone frame and sill. */
  function slit(b, cx, y, h = 18) {
    for (let yy = y - 2; yy < y + h + 2; yy++) for (let x = cx - 3; x <= cx + 3; x++) b.set(x, yy, STONE[yy < y ? 5 : 4]);
    for (let yy = y; yy < y + h; yy++) for (let x = cx - 1; x <= cx + 1; x++) if (yy > y + 1 || x === cx) b.set(x, yy, SLOT);
    b.set(cx - 1, y + 2, STONE[1]);
    for (let x = cx - 4; x <= cx + 4; x++) {
      b.set(x, y + h + 2, STONE[5]);
      b.set(x, y + h + 3, STONE[2]);
    }
  }

  /** Ivy, up a face from (x, y): stems wandering up, leaves on them. how: 0-1. */
  function ivy(b, x, y, up, spread, seed, how = 1) {
    const rng = new Utils.Random(seed);
    for (let s = 0; s < 3 + Math.round(how * 5); s++) {
      let px = x + rng.range(-spread, spread) * 0.4, py = y;
      const top = y - up * rng.range(0.4, 1);
      while (py > top) {
        px += rng.range(-1.2, 1.2) + Math.sin(py * 0.05 + s) * 0.4;
        py -= 1;
        if (Math.abs(px - x) > spread) px -= Math.sign(px - x);
        b.set(Math.round(px), Math.round(py), IVY[1]);
        if (rng.chance(0.42)) {
          const side = rng.chance(0.5) ? -1 : 1, lx = Math.round(px + side * rng.int(1, 3)), ly = Math.round(py + rng.int(-1, 1));
          const t = rng.int(1, 5);
          b.set(lx, ly, IVY[t]);
          b.set(lx + side, ly, IVY[Math.max(0, t - 1)]);
          b.set(lx, ly - 1, IVY[Math.min(5, t + 1)]);
          if (rng.chance(0.5)) b.set(lx + side, ly + 1, IVY[Math.max(0, t - 2)]);
        }
      }
    }
  }

  /** Moss along the bottom of something, ragged on top. */
  function moss(b, x0, x1, floor, deep, seed) {
    for (let x = x0; x < x1; x++) {
      const d = Math.round(deep * (0.4 + 0.6 * NT.ForestArt.noise2(x * 0.12, 0, seed)) + Utils.hash2(x, seed) * 2);
      for (let k = 0; k < d; k++) {
        const y = floor - 1 - k;
        if (!b.get(x, y)) continue;
        b.set(x, y, MOSS[clamp(Math.round(1 + (k / Math.max(1, d)) * 2 + (Utils.hash2(x, y) - 0.5)), 0, 3)]);
      }
    }
  }

  /** A round tower: stone from top to floor, lit round; a plinth, slits, gold bands; a parapet, a copper cone of a roof. */
  function tower(b, x0, w, top, floor, seed, slits) {
    const L = (x) => roundLit((x - x0 + 0.5) / w);
    masonry(b, x0, top, w, floor - top, L, seed);
    // the plinth it stands on
    masonry(b, x0 - 3, floor - 30, w + 6, 30, (x) => roundLit((x - x0 + 3.5) / (w + 6)) - 0.04, seed + 5, 10, floor);
    for (let x = x0 - 3; x < x0 + w + 3; x++) b.set(x, floor - 31, shade(STONE, roundLit((x - x0 + 3.5) / (w + 6)) + 0.18, x, 0));
    for (const y of slits) slit(b, x0 + Math.round(w * 0.56), y);
    // gold bands round it
    for (const gy of [top + 40, Math.round((top + floor) / 2) + 10]) {
      for (let x = x0; x < x0 + w; x++) {
        const l = L(x);
        b.set(x, gy, shade(GOLD, l + 0.2, x, gy));
        b.set(x, gy + 1, shade(GOLD, l, x, gy + 1));
        b.set(x, gy + 2, shade(GOLD, l - 0.25, x, gy + 2));
      }
    }
    // the parapet: a ring of stone standing out round the top, battlements on it
    const px0 = x0 - 4, pw = w + 8;
    masonry(b, px0, top - 14, pw, 14, (x) => roundLit((x - px0 + 0.5) / pw) + 0.05, seed + 9, 7, top);
    for (let x = px0; x < px0 + pw; x++) b.set(x, top, shade(STONE, roundLit((x - px0 + 0.5) / pw) - 0.35, x, top));
    for (let m = 0; m < 6; m++) {
      const mx = px0 + 2 + m * Math.floor((pw - 6) / 5);
      for (let y = top - 22; y < top - 14; y++) for (let x = mx; x < mx + 7; x++) b.set(x, y, shade(STONE, roundLit((x - px0 + 0.5) / pw) + (y === top - 22 ? 0.15 : 0), x, y));
    }
    // the roof: a cone of green copper in rows of scales, the light down its right side; a gold spike on top, a pennant
    const rb = top - 18, rh = 88, apex = rb - rh, cx = x0 + w / 2;
    for (let y = apex; y <= rb; y++) {
      const t = (y - apex) / rh, half = 3 + (w / 2 + 7) * Math.pow(t, 0.92);
      const row = Math.floor((rb - y) / 5), inRow = (rb - y) % 5;
      for (let x = Math.floor(cx - half); x <= Math.ceil(cx + half); x++) {
        const u = (x - (cx - half)) / (2 * half);
        let l = roundLit(u) * 0.9 + 0.05;
        // (scales: each row's bottom edge scalloped and in shadow)
        const sc = ((x + row * 3) % 6) / 6;
        if (inRow === 0 || (inRow === 1 && Math.abs(sc - 0.5) > 0.36)) l -= 0.25;
        else if (inRow === 4) l += 0.08;
        b.set(x, y, shade(COPPER, l, x, y));
      }
    }
    for (let x = Math.floor(cx - w / 2 - 9); x <= Math.ceil(cx + w / 2 + 9); x++) {
      b.set(x, rb + 1, COPPER[1]);
      b.set(x, rb + 2, GOLD[2]);
    }
    for (let y = apex - 14; y < apex + 2; y++) b.set(Math.round(cx), y, y < apex - 10 ? GOLD[4] : GOLD[3]);
    b.set(Math.round(cx) + 1, apex - 4, GOLD[2]);
    b.set(Math.round(cx) - 1, apex - 4, GOLD[2]);
    for (let y = apex - 6; y < apex - 2; y++) for (let x = Math.round(cx) - 2; x <= Math.round(cx) + 2; x++) b.set(x, y, GOLD[x > cx ? 4 : 2]);
    // the pennant off the spike: green, a gold leaf on it, its tail forked
    const fx = Math.round(cx) + 1, fy = apex - 13;
    for (let i = 0; i < 26; i++) {
      const wav = Math.round(Math.sin(i * 0.32) * 1.6), hh = Math.max(1, Math.round(6 - i * 0.18));
      for (let k = 0; k < hh; k++) {
        if (i > 22 && k === Math.floor(hh / 2)) continue;
        b.set(fx + i, fy + wav + k, BANNER[k === 0 ? 3 : k === hh - 1 ? 1 : 2]);
      }
    }
    leaf(b, fx + 7, fy + 4, 1, -1, 4, GOLD, 0.4);
  }

  // --- the doors --------------------------------------------------------------------------------------

  /** Planks, up and down, between x0 and x1: the grain long, a dark seam between each, the right edge of each lit. */
  function planks(b, x0, x1, y0, y1, seed, tone = 3) {
    const PW = 12;
    for (let x = x0; x < x1; x++) {
      const k = Math.floor((x - x0) / PW), inP = (x - x0) % PW;
      const base = tone + (Utils.hash2(k, seed) - 0.5) * 0.9;
      for (let y = y0; y < y1; y++) {
        let l = base + (NT.ForestArt.noise2(x * 0.7, y * 0.035, seed + k) - 0.5) * 1.3;
        if (Utils.hash2(x * 7, Math.floor(y / 9) + k * 13) > 0.93) l -= 0.8; // (a dark streak in the grain)
        l -= Math.max(0, (y - (y1 - 50)) / 50) * 0.6; // (grime, low down)
        if (inP === 0) l = 0.4;
        else if (inP === 1) l -= 0.9;
        else if (inP === PW - 1) l += 0.9;
        b.set(x, y, WOOD[clamp(Math.round(l + bayer(x, y) - 0.5), 0, WOOD.length - 1)]);
      }
      // a knot here and there
      if (inP === 5 && Utils.hash2(k, seed + 9) > 0.55) {
        const ky = Math.round(y0 + 30 + Utils.hash2(k, seed + 11) * (y1 - y0 - 60));
        for (const [dx, dy, c] of [[0, 0, 0], [1, 0, 1], [0, 1, 1], [-1, 0, 2], [0, -1, 2], [1, 1, 2], [2, 0, 3], [-2, 0, 3]]) b.set(x + dx, ky + dy, WOOD[c]);
      }
    }
  }

  /** A stud: an iron dome, lit on the top right. */
  function stud(b, x, y, big = false) {
    if (big) {
      b.template(['.111.', '12341', '13431', '12321', '.111.'], { 1: IRON[0], 2: IRON[2], 3: IRON[3], 4: IRON[5] }, x - 2, y - 2);
    } else {
      b.template(['.1.', '131', '.1.'], { 1: IRON[1], 3: IRON[4] }, x - 1, y - 1);
      b.set(x + 1, y - 1, IRON[2]);
    }
  }

  /** A band of iron across the doors: its edges, studs along it, and where it ends a leaf-shaped strap end. */
  function band(b, x0, x1, y, seam) {
    for (let x = x0; x < x1; x++) {
      for (let k = 0; k < 8; k++) {
        const c = k === 0 ? IRON[4] : k === 1 ? IRON[3] : k === 7 ? IRON[0] : k === 6 ? IRON[1] : IRON[2];
        b.set(x, y + k, (k === 3 || k === 4) && bayer(x, y + k) > 0.8 ? IRON[3] : c);
      }
      b.set(x, y + 8, WOOD[0]); // (its shadow on the wood)
    }
    for (let x = x0 + 6; x < x1 - 3; x += 12) if (Math.abs(x - seam) > 6) stud(b, x, y + 4);
  }

  /** The gold tree across the doors: roots at the bottom, the trunk up the seam (one each side), branches out over them. */
  function goldTree(b, D) {
    const s = D.seam, half = (pts) => pts.map(([x, y]) => [s - x, y + OY]);
    const mirror = (pts) => pts.map(([x, y]) => [s + (s - x), y]);
    const G = (pts, w) => {
      for (const p of [half(pts), mirror(half(pts))]) {
        const sm = curve(b, p, GOLD[2], w);
        // (lit along the top, a shadow under)
        for (const [x, y] of sm) {
          b.set(Math.round(x), Math.round(y) - 1, GOLD[4]);
          if (b.get(Math.round(x), Math.round(y) + w) && !GOLD.includes(b.get(Math.round(x), Math.round(y) + w))) b.set(Math.round(x), Math.round(y) + w, WOOD[0]);
        }
      }
    };
    // (the points are measured out from the seam: x = how far, toward the door's outer edge)
    G([[6, 520], [16, 536], [28, 548], [44, 552]], 1); // roots
    G([[5, 516], [10, 544], [14, 560]], 1);
    G([[7, 524], [24, 532], [36, 536]], 1);
    G([[8, 360], [22, 348], [40, 344], [58, 332], [72, 314]], 1); // the low boughs
    G([[9, 312], [24, 296], [42, 292], [62, 276], [80, 252], [92, 236]], 1);
    G([[12, 262], [26, 244], [40, 236], [56, 220], [64, 200]], 1); // up into the top
    G([[12, 262], [16, 236], [18, 214], [24, 194]], 1);
    // leaves all along them
    const leaves = [[22, 346, -0.6, -1], [40, 343, 0.2, -1], [58, 332, 0.6, -1], [70, 316, 1, -0.6], [26, 296, -0.4, -1], [44, 291, 0.3, -1], [62, 277, 0.7, -1], [78, 255, 1, -0.4], [90, 238, 1, -0.6], [28, 243, -0.3, -1], [42, 235, 0.4, -1], [56, 221, 0.6, -1], [64, 201, 0.8, -1], [19, 214, -0.6, -1], [24, 195, -0.2, -1], [52, 287, 0.1, 1], [34, 342, 0.1, 1], [70, 266, 0.4, 1]];
    for (const [x, y, dx, dy] of leaves) {
      leaf(b, s - x, y + OY, -dx, dy, 7, GOLD);
      leaf(b, s + x, y + OY, dx, dy, 7, GOLD);
    }
  }

  /** ...and its trunk, right up the middle over the seam (the two doors' halves of it), wider at the foot. */
  function goldTrunk(b, D) {
    const s = D.seam, y0 = 252 + OY, y1 = 530 + OY;
    for (let y = y0; y < y1; y++) {
      const t = (y - y0) / (y1 - y0), half = Math.round(4 + 4 * t * t + (t > 0.9 ? (t - 0.9) * 40 : 0));
      for (let x = s - half; x <= s + half; x++) {
        const u = (x - (s - half)) / (2 * half);
        let c = u < 0.18 ? GOLD[1] : u < 0.45 ? GOLD[2] : u < 0.7 ? GOLD[3] : u < 0.86 ? GOLD[4] : GOLD[2];
        if (Utils.hash2(x, Math.floor(y / 5)) > 0.9) c = GOLD[1]; // (its bark)
        b.set(x, y, c);
      }
      b.set(s - half - 1, y, WOOD[0]);
      b.set(s, y, GOLD[1]); // (where the doors meet)
    }
    for (let y = y0 - 6; y < y0; y++) for (let x = s - 3; x <= s + 3; x++) b.set(x, y, GOLD[x > s ? 3 : 2]);
  }

  /** The doors: planks, the gold tree, the iron bands, the seam strap, the rings; recessed under the rail. */
  function doors(b) {
    const D = GATE.doors, F = GATE.floor;
    planks(b, D.x0, D.seam, D.top, F, 11);
    planks(b, D.seam, D.x1, D.top, F, 23);
    goldTree(b, D);
    for (const y of GATE.bands) band(b, D.x0, D.x1, y, D.seam);
    // the seam: a strap of iron down the middle, studded
    for (let y = D.top; y < F; y++) {
      for (let x = D.seam - 3; x <= D.seam + 3; x++) b.set(x, y, x === D.seam ? IRON[0] : x === D.seam - 3 ? IRON[1] : x === D.seam + 3 ? IRON[3] : x > D.seam ? IRON[3] : IRON[2]);
    }
    for (let y = D.top + 10; y < F - 6; y += 14) {
      stud(b, D.seam - 2, y);
      stud(b, D.seam + 2, y + 7);
    }
    goldTrunk(b, D);
    for (const y of GATE.bands) for (let x = D.seam - 9; x <= D.seam + 9; x++) for (let k = 0; k < 8; k++) b.set(x, y + k, k === 0 ? IRON[4] : k === 1 ? IRON[3] : k === 7 ? IRON[0] : IRON[2]);
    // the rings: a gold leaf boss each, an iron ring hanging from it
    for (const [rx, ry] of GATE.rings) {
      leaf(b, rx, ry + 6, 0, -1, 11, GOLD, 0.42);
      stud(b, rx, ry + 2, true);
      for (let a = 0; a < TAU; a += 0.04) {
        const x = Math.round(rx + Math.sin(a) * 8), y = Math.round(ry + 13 + Math.cos(a) * 9);
        b.set(x, y, Math.cos(a) < -0.3 ? IRON[4] : Math.sin(a) > 0.2 ? IRON[3] : IRON[1]);
        b.set(x + (Math.sin(a) > 0 ? -1 : 1), y, IRON[2]);
      }
    }
    // in shadow down the left (the tower stands out past them) and under the rail
    for (let y = D.top; y < F; y++) for (let k = 0; k < 6; k++) {
      const c = b.get(D.x0 + k, y), i = WOOD.indexOf(c), j = IRON.indexOf(c);
      if (bayer(D.x0 + k, y) < 1 - k / 6) {
        if (i > 0) b.set(D.x0 + k, y, WOOD[i - 1]);
        else if (j > 0) b.set(D.x0 + k, y, IRON[j - 1]);
      }
    }
    for (let y = D.top; y < D.top + 8; y++) for (let x = D.x0; x < D.x1; x++) {
      const c = b.get(x, y), i = WOOD.indexOf(c);
      if (i > 0 && bayer(x, y) < 1 - (y - D.top) / 8) b.set(x, y, WOOD[i - 1]);
    }
  }

  /** Along the top of the doors: a rail of iron with gold on it, a row of gold leaves on spikes, the big leaf in the middle. */
  function crest(b) {
    const D = GATE.doors, R = GATE.rail;
    for (let x = D.x0 - 2; x < D.x1 + 2; x++) {
      for (let y = R; y < D.top; y++) {
        const k = y - R;
        b.set(x, y, k === 0 ? IRON[4] : k === 1 ? GOLD[3] : k === 2 ? GOLD[1] : k === D.top - R - 1 ? IRON[0] : IRON[2 + (bayer(x, y) > 0.7 ? 1 : 0)]);
      }
    }
    for (let x = D.x0 + 4; x < D.x1 - 2; x += 10) stud(b, x, R + 6);
    // the spikes, each with a leaf on the end (the ones by the big leaf left out)
    for (let x = D.x0 + 9; x < D.x1 - 4; x += 18) {
      if (Math.abs(x - D.seam) < 26) continue;
      for (let y = R - 20; y < R; y++) {
        b.set(x, y, IRON[2]);
        b.set(x + 1, y, IRON[4]);
      }
      b.rect(x - 1, R - 4, 4, 2, GOLD[2]);
      leaf(b, x + 0.5, R - 20, 0, -1, 10, GOLD, 0.34);
    }
    // the big leaf in the middle, standing up off the rail, a scroll of gold either side of it
    leaf(b, D.seam, R + 1, 0, -1, 46, GOLD, 0.33);
    for (let k = 1; k < 44; k++) b.set(D.seam, R + 1 - k, k > 40 ? GOLD[4] : GOLD[1]);
    for (let k = 4; k < 36; k += 6) {
      b.line(D.seam, R - k, D.seam - 6 + k / 10, R - k - 6, GOLD[1]);
      b.line(D.seam, R - k, D.seam + 6 - k / 10, R - k - 6, GOLD[1]);
    }
    for (const sgn of [-1, 1]) {
      const pts = [[D.seam + sgn * 10, R - 2], [D.seam + sgn * 22, R - 12], [D.seam + sgn * 34, R - 6], [D.seam + sgn * 40, R - 14], [D.seam + sgn * 36, R - 20], [D.seam + sgn * 30, R - 16]];
      const sm = curve(b, pts, GOLD[2], 2);
      for (const [x, y] of sm) b.set(Math.round(x), Math.round(y) - 1, GOLD[4]);
      leaf(b, D.seam + sgn * 24, R - 13, sgn * 0.4, -1, 8, GOLD);
    }
  }

  /** The gate's face, out in the forest. */
  function gateFace() {
    const b = new PixelBuffer(GATE.w, GATE.h), F = GATE.floor, T = GATE.towers;
    doors(b);
    crest(b);
    tower(b, T[0][0], T[0][1] - T[0][0], GATE.towerTop, F, 31, [236 + OY, 392 + OY]);
    tower(b, T[1][0], T[1][1] - T[1][0], GATE.towerTop, F, 47, [236 + OY, 392 + OY]);
    // the frames the doors stand in: a moulding down the inside of each tower
    for (const [x, c0, c1] of [[T[0][1] - 4, 5, 3], [T[1][0], 2, 1]]) {
      for (let y = GATE.rail - 4; y < F - 30; y++) {
        b.set(x, y, STONE[c0]);
        b.set(x + 1, y, STONE[c0 - 1]);
        b.set(x + 2, y, STONE[c1]);
        b.set(x + 3, y, STONE[c1 - 1]);
      }
    }
    ivy(b, 18, F - 30, 300, 22, 5, 1);
    ivy(b, 52, F - 30, 160, 14, 8, 0.6);
    ivy(b, 330, F - 30, 120, 16, 13, 0.5);
    ivy(b, 76, GATE.rail, 0, 4, 2, 0);
    moss(b, 0, GATE.w, F, 9, 3);
    b.outline((n) => Color.darkenInt(n, 0.42));
    return b.toCanvas();
  }

  /** The gate from inside: the backs of the doors, ledged and braced, a great bar across them; lamps on the towers. */
  function gateInner() {
    const b = new PixelBuffer(GATE.w, GATE.h), D = GATE.doors, F = GATE.floor, T = GATE.towers;
    planks(b, D.x0, D.seam, D.top, F, 61, 2.6);
    planks(b, D.seam, D.x1, D.top, F, 67, 2.6);
    // ledges across, and braces between them (each door's own)
    const ledges = [196, 330, 470, 560].map((y) => y + OY);
    for (const [x0, x1] of [[D.x0, D.seam], [D.seam, D.x1]]) {
      for (let i = 0; i < ledges.length - 1; i++) {
        const ya = ledges[i] + 14, yb = ledges[i + 1];
        for (let t = 0; t <= 1; t += 0.002) {
          const x = Math.round(x0 + 6 + (x1 - x0 - 12) * t), y = Math.round(yb - (yb - ya) * t);
          for (let k = -4; k <= 4; k++) b.set(x, y + k, WOOD[k === -4 ? 6 : k === 4 ? 1 : 4]);
        }
      }
      for (const y of ledges) {
        for (let x = x0; x < x1; x++) for (let k = 0; k < 14; k++) b.set(x, y + k, WOOD[k === 0 ? 6 : k < 3 ? 5 : k === 13 ? 1 : 4]);
        for (let x = x0 + 5; x < x1 - 3; x += 16) {
          stud(b, x, y + 4);
          stud(b, x, y + 10);
        }
      }
    }
    // the bar: a beam right across, in an iron bracket on each door and one on each tower
    const by = 410 + OY;
    for (let x = D.x0 - 14; x < D.x1 + 14; x++) for (let k = 0; k < 16; k++) b.set(x, by + k, WOOD[k === 0 ? 6 : k < 3 ? 5 : k > 13 ? 1 : (Utils.hash2(x >> 3, k) > 0.85 ? 3 : 4)]);
    for (const bx of [D.x0 + 20, D.seam - 26, D.seam + 20, D.x1 - 30]) {
      for (let y = by - 4; y < by + 20; y++) for (let x = bx; x < bx + 10; x++) b.set(x, y, y === by - 4 ? IRON[4] : y > by + 17 ? IRON[1] : x === bx ? IRON[1] : IRON[3]);
      stud(b, bx + 3, by - 1);
      stud(b, bx + 7, by + 17);
    }
    // the seam
    for (let y = D.top; y < F; y++) b.set(D.seam, y, WOOD[0]);
    crest(b);
    tower(b, T[0][0], T[0][1] - T[0][0], GATE.towerTop, F, 71, [236 + OY]);
    tower(b, T[1][0], T[1][1] - T[1][0], GATE.towerTop, F, 79, [236 + OY]);
    // a lamp on each tower: an iron arm out of the stone, a lantern of gold and glass hanging off it, lit
    for (const [lx, d] of [[44, 1], [316, -1]]) {
      const ly = 440 + OY;
      b.rect(lx - 2, ly - 4, 5, 8, IRON[2]);
      for (let k = 0; k < 10; k++) b.set(lx + d * k, ly - 2 - Math.round(k * 0.3), IRON[3]);
      b.template(['...11...', '..1221..', '.122221.', '12344321', '13455431', '13455431', '13444431', '12333321', '.111111.', '...11...'], { 1: IRON[1], 2: GOLD[2], 3: GOLD[3], 4: GOLD[4], 5: GOLD[5] }, lx + d * 9 - 4, ly - 4);
    }
    ivy(b, 330, F - 30, 220, 18, 21, 0.8);
    ivy(b, 30, F - 30, 90, 14, 23, 0.4);
    moss(b, 0, GATE.w, F, 8, 9);
    b.outline((n) => Color.darkenInt(n, 0.42));
    return b.toCanvas();
  }

  /** A stretch of the wall (it tiles sideways): stone, battlements along the top, ivy here and there. */
  function wallStretch() {
    const b = new PixelBuffer(WALL.w, WALL.h), F = WALL.floor;
    masonry(b, 0, 14, WALL.w, F - 14, (x, y) => 0.5 + (y < 40 ? 0.06 : 0), 91, 11, F);
    for (let m = 0; m < WALL.w; m += 20) for (let y = 0; y < 14; y++) for (let x = m + 2; x < m + 14; x++) b.set(x, y, shade(STONE, (y === 0 ? 0.72 : 0.55) + (x === m + 13 ? -0.2 : 0), x, y));
    for (let x = 0; x < WALL.w; x++) {
      b.set(x, 14, STONE[5]);
      b.set(x, 15, STONE[2]);
    }
    ivy(b, 40, F, 240, 30, 101, 1);
    ivy(b, 126, F, 120, 20, 107, 0.5);
    moss(b, 0, WALL.w, F, 7, 13);
    return b.toCanvas();
  }

  /** The round tower at the end of the wall's stretch: stone, a gold band or two, a copper roof, a pennant. */
  function turret() {
    const T = TURRET, b = new PixelBuffer(T.w, T.h);
    tower(b, T.x0, T.tw, T.top, T.floor, 113, [T.top + 90, T.top + 250]);
    ivy(b, T.x0 + 10, T.floor - 30, 260, 18, 117, 0.9);
    moss(b, 0, T.w, T.floor, 8, 119);
    b.outline((n) => Color.darkenInt(n, 0.42));
    return b.toCanvas();
  }

  // --- over the forest ---------------------------------------------------------------------------------

  /** Leaves overhead, layer on layer, for looking up the gate (W wide, h tall: its bottom joins the forest's top). */
  function upperLeaves(w, h) {
    const A = NT.ForestArt, b = new PixelBuffer(w, h), rng = new Utils.Random(404);
    const L = A.LEAF.map(C), deep = ['#0c1f1b', '#123026', '#173d2c'].map(C);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) b.set(x, y, shade(deep, 0.25 + (y / h) * 0.5 + (A.noise2(x * 0.03, y * 0.04, 7) - 0.5) * 0.5, x, y));
    // clumps, the further down the lighter (the light's coming through further down, between the trunks)
    for (let i = 0; i < 260; i++) {
      const x = rng.range(-20, w + 20), y = rng.range(-10, h + 10);
      A.clump(b, x, y, rng.range(14, 30), rng.range(8, 16), L, rng, { lit: -0.25 + (y / h) * 0.35 + rng.range(-0.1, 0.1) });
    }
    // trunks going up through it
    const bark = A.BARK.map(C);
    for (const [tx, tw] of [[70, 18], [250, 12], [470, 22], [590, 14]]) {
      for (let y = 0; y < h; y++) for (let x = tx; x < tx + tw; x++) {
        if (A.noise2(x * 0.2, y * 0.05, tx) > 0.78) continue;
        b.set(x, y, shade(bark, 0.15 + ((x - tx) / tw) * 0.45 + (y / h) * 0.2, x, y));
      }
    }
    // a chink of light, here and there
    const light = ['#d3f285', '#f6ffd0', '#ffffff'].map(C);
    for (let i = 0; i < 40; i++) {
      const x = rng.int(0, w - 1), y = rng.int(0, Math.round(h * 0.6));
      b.set(x, y, light[rng.int(0, 2)]);
      if (rng.chance(0.5)) b.set(x + 1, y, light[0]);
    }
    return b.toCanvas();
  }

  /** A handhold on the climb, lit: a ring of gold light (k 0-1). */
  function holdMark(k) {
    const r = 6, b = new PixelBuffer(r * 2 + 3, r * 2 + 3);
    const cols = [GOLD[2], GOLD[4], GOLD[5]];
    for (let a = 0; a < TAU; a += 0.05) {
      const x = Math.round(r + 1 + Math.cos(a) * r), y = Math.round(r + 1 + Math.sin(a) * r);
      b.set(x, y, cols[k > 0.66 ? 2 : k > 0.33 ? 1 : 0]);
    }
    return b.toCanvas();
  }

  NT.GateArt = {
    GATE, WALL, TURRET, STONE, IRON, GOLD, WOOD, COPPER, IVY, MOSS,
    shade, smooth, curve, leaf, masonry, roundLit, slit, ivy, moss, tower, planks, stud,
    gate: () => kept('gate', gateFace),
    inner: () => kept('inner', gateInner),
    wall: () => kept('wall', wallStretch),
    turret: () => kept('turret', turret),
    upper: (w, h) => kept('upper' + w + 'x' + h, () => upperLeaves(w, h)),
    holdMark: (k) => kept('hold' + Math.round(k * 3), () => holdMark(Math.round(k * 3) / 3)),
  };
})(window.NT);
