/*
 * The far end of the marifad desert, drawn in code (used by js/game/play/desert.js):
 *
 *   oddities   things that have no business being out in a desert, seen through the sandstorm:
 *              a factory half under the sand, a water tower, a radio mast (its light blinks: RADIO_LIGHT),
 *              a satellite dish, a tank, a plane's tail, shipping containers, a pylon, a stretch of
 *              fence. oddity(kind, seed), already pushed back into the haze. ODDITIES lists the kinds.
 *   barrier    the wall at the end of it all, as it stands at the walking line: its end face (the
 *              wall's thickness), then concrete panels, buttresses, a sealed steel gate under a gantry
 *              with two lamps, a camera, a beacon, a warning sign, sand drifted against its foot.
 *              barrier() (BARRIER: where its lights are, for drawing them lit)
 *   house      a metal barn, gable end on, its door shut (house()); the door itself, shut or open
 *              (door(open 0-1)); the padlock on it (padlock())
 *   key        the strange key, lying on the ground (key())
 *
 * Everything is made once and kept.
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer, Utils } = NT;
  const C = (h) => Color.toInt(h);
  const cache = new Map();
  const kept = (name, fn) => (...args) => {
    const k = name + '|' + args.join(',');
    let c = cache.get(k);
    if (!c) cache.set(k, (c = fn(...args)));
    return c;
  };
  const ink = (c) => Color.darkenInt(c, 0.4);

  /** A buffer as a canvas, pushed k of the way into the storm's dust (things seen a long way off through it). */
  function hazed(buf, k, to = '#d6aa70') {
    return NT.Sprite.tinted(buf.toCanvas(), to, k);
  }

  /** Sand drifted up against the foot of something: a ridge of it along the bottom of the buffer. */
  function drift(b, x0, x1, depth, seed) {
    const sand = ['#a8784a', '#c0905a', '#d6aa70'].map(C);
    for (let x = x0; x < x1; x++) {
      const d = Math.max(1, Math.round(depth(x) + Math.sin(x * 0.31 + seed) * 1.2));
      for (let y = b.h - d; y < b.h; y++) b.set(x, y, y === b.h - d ? sand[2] : y < b.h - d + 2 ? sand[1] : sand[0]);
    }
  }

  // --- oddities -----------------------------------------------------------------------------------

  const DUST = ['#3e3632', '#4e4540', '#605650', '#746860', '#8a7c70'].map(C); // grey-browns, dulled by the dust
  const RUST = ['#5e3a26', '#7a4a30', '#94603c'].map(C);

  /** A factory, half under the sand: a long hall with a sawtooth roof, smokestacks (one snapped off), dark windows. */
  function factory(seed) {
    const rng = new Utils.Random(4100 + seed);
    const b = new PixelBuffer(118, 64);
    const x0 = 12, x1 = 106, top = 32;
    // the smokestacks, behind the hall
    [x0 + 14, x0 + 38, x0 + 64].forEach((sx, i) => {
      const h = i === 1 ? 20 : rng.int(26, 32);
      for (let y = top - h; y < top; y++) {
        b.hline(sx, sx + 4, y, DUST[2]);
        b.set(sx, y, DUST[1]);
        b.set(sx + 4, y, DUST[0]);
        if ((y - top + h) % 8 === 2) b.hline(sx, sx + 4, y, RUST[1]);
      }
      if (i === 1) { b.set(sx + 3, top - h, 0); b.set(sx + 4, top - h, 0); b.set(sx + 4, top - h + 1, 0); } // snapped off
      else b.hline(sx - 1, sx + 5, top - h, DUST[1]); // a lip round the top
    });
    // the hall, and its sawtooth roof (the glazed faces all dark now)
    b.rect(x0, top, x1 - x0, 64 - top, DUST[2]);
    for (let x = x0; x < x1; x += 8) b.vline(x, top, 63, DUST[1]);
    for (let t = x0; t < x1 - 4; t += 16) {
      b.poly([[t, top], [t + 12, top - 8], [t + 12, top]], DUST[3]);
      b.line(t, top, t + 12, top - 8, DUST[4]);
      b.vline(t + 12, top - 8, top - 1, DUST[0]);
      b.vline(t + 13, top - 7, top - 1, DUST[0]);
    }
    for (let x = x0 + 4; x < x1 - 6; x += 9) {
      for (const y of [top + 5, top + 15]) {
        b.rect(x, y, 5, 5, DUST[0]);
        if (rng.chance(0.35)) b.set(x + rng.int(1, 3), y + rng.int(0, 3), DUST[3]); // a shard still in the frame
      }
    }
    // rust running down from the roof line
    for (let i = 0; i < 6; i++) {
      const x = rng.int(x0 + 2, x1 - 2), len = rng.int(4, 12);
      for (let y = top + 1; y < top + len; y++) if (PixelBuffer.bayer(x, y) < 0.7) b.set(x, y, RUST[1]);
    }
    // a lower block on the end
    b.rect(2, 42, x0, 22, DUST[1]);
    b.hline(2, x0, 42, DUST[3]);
    drift(b, 0, 118, (x) => 5 + 12 * Math.max(0, (x - 58) / 60), seed);
    b.outline(ink);
    return hazed(b, 0.28);
  }

  /** A water tower on four legs, cross-braced; a ladder up one leg. */
  function waterTower() {
    const b = new PixelBuffer(38, 58);
    // the legs (the back pair fainter), and the bracing between them
    for (const [x, c] of [[9, DUST[1]], [28, DUST[1]], [13, DUST[2]], [24, DUST[2]]]) b.line(x < 19 ? x + 2 : x - 2, 24, x, 57, c);
    for (const y of [32, 44]) {
      b.line(12, y, 25, y + 10, DUST[1]);
      b.line(25, y, 12, y + 10, DUST[1]);
      b.hline(11, 26, y, DUST[2]);
    }
    for (let y = 26; y < 57; y += 3) b.hline(27, 29, y, DUST[3]); // the ladder
    b.vline(27, 24, 57, DUST[2]);
    b.vline(30, 24, 57, DUST[2]);
    // the tank: a drum with a cone of a roof
    b.rect(5, 8, 28, 16, DUST[2]);
    for (let x = 5; x < 33; x++) b.set(x, 8, DUST[4]);
    b.vline(5, 8, 23, DUST[1]);
    b.vline(32, 8, 23, DUST[1]);
    for (let x = 22; x < 31; x++) b.vline(x, 9, 23, DUST[3]);
    b.poly([[4, 8], [19, 1], [34, 8]], DUST[3]);
    b.line(19, 1, 34, 8, DUST[4]);
    b.hline(4, 34, 24, DUST[0]);
    for (const x of [9, 16, 27]) for (let y = 12; y < 22; y++) if (PixelBuffer.bayer(x, y) < 0.6) b.set(x, y, RUST[1]);
    b.outline(ink);
    return hazed(b, 0.28);
  }

  /** A radio mast: a lattice tower with a little platform, aerials at the top, guy wires out to the sand. */
  function radioMast() {
    const b = new PixelBuffer(45, 80);
    const cx = 22;
    // guy wires
    for (const [y, dx] of [[16, 20], [40, 21]]) {
      b.line(cx, y, cx - dx, 79, DUST[1]);
      b.line(cx, y, cx + dx, 79, DUST[1]);
    }
    // the mast: two rails, zigzag bracing
    for (let y = 4; y < 80; y++) {
      const half = 1 + Math.round((y / 80) * 3);
      b.set(cx - half, y, DUST[2]);
      b.set(cx + half, y, DUST[1]);
      if (y % 6 < 3) b.set(cx - half + ((y % 6) * half * 2) / 3, y, DUST[2]);
      else b.set(cx + half - (((y % 6) - 3) * half * 2) / 3, y, DUST[1]);
    }
    b.hline(cx - 5, cx + 5, 30, DUST[3]); // a platform
    b.hline(cx - 5, cx + 5, 31, DUST[1]);
    // aerials, and the lamp at the very top (lit as it's drawn: RADIO_LIGHT)
    b.vline(cx, 0, 4, DUST[3]);
    b.hline(cx - 3, cx - 1, 9, DUST[2]);
    b.hline(cx + 1, cx + 4, 13, DUST[2]);
    b.rect(cx - 1, 1, 2, 2, C('#6a2a22'));
    b.outline(ink);
    return hazed(b, 0.26);
  }
  const RADIO_LIGHT = { x: 22, y: 1 }; // (the lamp, in radioMast's canvas)

  /** A big satellite dish on its frame, tipped up at the sky. */
  function dish() {
    const b = new PixelBuffer(42, 38);
    // the frame and pedestal
    b.rect(17, 26, 8, 12, DUST[1]);
    b.hline(13, 29, 36, DUST[2]);
    b.line(21, 26, 15, 18, DUST[2]);
    b.line(21, 26, 27, 20, DUST[2]);
    // the dish: a wide ellipse tilted (an elongated rim, the inside darker)
    for (let a = 0; a < 360; a += 2) {
      const r = (a * Math.PI) / 180, x = 21 + Math.cos(r) * 18, y = 14 + Math.sin(r) * 7;
      const rx = x * 0.94 + y * 0.34 - 4, ry = y * 0.94 - x * 0.34 + 7.5;
      b.set(Math.round(rx), Math.round(ry), DUST[4]);
    }
    for (let y = 0; y < 38; y++) {
      // fill between the rim's edges on each row
      let l = -1, r = -1;
      for (let x = 0; x < 42; x++) if (b.get(x, y) === DUST[4]) { if (l < 0) l = x; r = x; }
      if (l >= 0 && r - l > 2) for (let x = l + 1; x < r; x++) b.set(x, y, x < (l + r) / 2 ? DUST[1] : DUST[2]);
    }
    // the feed horn on its struts
    b.line(14, 12, 24, 4, DUST[3]);
    b.line(30, 16, 24, 4, DUST[3]);
    b.rect(23, 2, 3, 3, DUST[3]);
    b.outline(ink);
    return hazed(b, 0.28);
  }

  /** A tank, mostly under the sand: the turret, the gun, a stretch of track. */
  function tank() {
    const b = new PixelBuffer(56, 24);
    const olive = ['#3a3a2a', '#4a4a34', '#5c5c40', '#70704e'].map(C);
    b.rect(4, 13, 46, 7, olive[1]); // the hull, what shows of it
    b.hline(4, 49, 13, olive[3]);
    for (let x = 6; x < 48; x += 6) b.ellipse(x, 19, 2, 2, olive[0]); // road wheels
    b.ellipse(22, 10, 10, 5, olive[2]); // the turret
    b.hline(14, 30, 6, olive[3]);
    b.rect(18, 5, 6, 2, olive[1]); // a hatch
    b.line(31, 9, 55, 3, olive[2]); // the gun, cocked up at nothing
    b.line(31, 10, 55, 4, olive[1]);
    drift(b, 0, 56, (x) => 5 + Math.max(0, 8 - Math.abs(x - 34) * 0.3), 3);
    b.outline(ink);
    return hazed(b, 0.28);
  }

  /** A plane's tail sticking up out of a dune: the fin, the tailplane, a torn end of fuselage. */
  function planeTail() {
    const b = new PixelBuffer(52, 46);
    const metal = ['#5a5e64', '#70767e', '#8a9098', '#a4aab0'].map(C);
    b.poly([[6, 40], [40, 22], [46, 30], [12, 46]], metal[1]); // the fuselage, nose down in the sand
    b.line(6, 40, 40, 22, metal[3]);
    b.poly([[30, 26], [36, 2], [44, 2], [44, 26]], metal[2]); // the fin
    b.line(36, 2, 44, 2, metal[3]);
    b.vline(44, 2, 26, metal[0]);
    b.rect(37, 8, 6, 3, C('#7a3a30')); // a faded red band
    b.poly([[26, 28], [50, 24], [50, 27], [28, 31]], metal[2]); // the tailplane
    for (let y = 34; y < 46; y++) b.set(6 + (y % 3), y, 0); // the torn end
    b.line(8, 38, 10, 46, metal[0]);
    drift(b, 0, 52, (x) => 4 + Math.max(0, 10 - x * 0.35), 7);
    b.outline(ink);
    return hazed(b, 0.28);
  }

  /** Shipping containers: two stacked off true, a third leaning on them; ribbed sides, door ends. */
  function containers(seed) {
    const rng = new Utils.Random(4700 + seed);
    const b = new PixelBuffer(62, 32);
    const box = (x, y, w, h, cols) => {
      b.rect(x, y, w, h, cols[1]);
      for (let i = x; i < x + w; i += 2) b.vline(i, y + 1, y + h - 2, cols[0]);
      b.hline(x, x + w - 1, y, cols[2]);
      b.hline(x, x + w - 1, y + h - 1, cols[0]);
      for (let i = 0; i < 3; i++) {
        const sx = rng.int(x + 1, x + w - 2);
        for (let yy = y + 1; yy < y + rng.int(3, h); yy++) if (PixelBuffer.bayer(sx, yy) < 0.7) b.set(sx, yy, RUST[1]);
      }
    };
    const red = ['#5a2e26', '#7a4034', '#945446'].map(C), blue = ['#2e3a46', '#404e5c', '#566676'].map(C), ochre = ['#5e4a2a', '#7a6036', '#947444'].map(C);
    box(2, 18, 34, 13, pick3(rng, red, blue, ochre));
    box(8, 5, 34, 13, pick3(rng, blue, ochre, red));
    // the third, leaning: drawn row by row, slanted
    const cols = pick3(rng, ochre, red, blue);
    for (let y = 0; y < 14; y++) {
      const x = 40 + Math.round((14 - y) * 0.6);
      b.hline(x, x + 18, 17 + y, (x + y) % 2 ? cols[1] : cols[0]);
    }
    b.line(48, 17, 58, 17, cols[2]);
    drift(b, 0, 62, () => 4, seed);
    b.outline(ink);
    return hazed(b, 0.28);
  }
  function pick3(rng, a, b2, c) {
    const r = rng.int(0, 2);
    return r === 0 ? a : r === 1 ? b2 : c;
  }

  /** An electricity pylon, cables sagging off both sides to nowhere. */
  function pylon() {
    const b = new PixelBuffer(36, 72);
    const cx = 18;
    for (let y = 6; y < 72; y++) {
      const half = 2 + Math.round(((y - 6) / 66) * 9);
      b.set(cx - half, y, DUST[2]);
      b.set(cx + half, y, DUST[1]);
      if (y % 8 === 0) b.hline(cx - half, cx + half, y, DUST[1]);
      if (y % 8 < 4) b.set(cx - half + Math.round(((y % 8) / 4) * half * 2), y, DUST[1]);
    }
    for (const [y, w] of [[12, 14], [24, 11]]) {
      b.hline(cx - w, cx + w, y, DUST[3]);
      for (const x of [cx - w, cx + w]) { b.vline(x, y + 1, y + 3, DUST[4]); b.set(x, y + 4, DUST[2]); }
    }
    // the cables, drooping off each end
    for (const [y, w] of [[16, 14], [28, 11]]) {
      for (let i = 0; i <= 4; i++) {
        b.set(cx - w - i, y + Math.round(i * i * 0.25), DUST[1]);
        b.set(cx + w + i, y + Math.round(i * i * 0.25), DUST[1]);
      }
    }
    b.vline(cx, 0, 6, DUST[3]);
    b.outline(ink);
    return hazed(b, 0.26);
  }

  /** A stretch of chain-link fence: posts, the mesh, wire along the top, a sign; one panel flattened. */
  function fence(seed) {
    const rng = new Utils.Random(4900 + seed);
    const b = new PixelBuffer(66, 26);
    const posts = [2, 18, 34, 50, 64];
    const down = rng.int(1, 3); // the panel that's been flattened
    posts.forEach((x, i) => {
      const lean = i === down || i === down + 1 ? 2 : 0;
      b.line(x, 4, x - lean, 25, DUST[2]);
      if (i < posts.length - 1 && i !== down) {
        // the mesh: a diamond pattern of single pixels
        for (let yy = 6; yy < 24; yy++) for (let xx = x + 1; xx < posts[i + 1]; xx++) if ((xx + yy) % 4 === 0 || (xx - yy + 64) % 4 === 0) b.set(xx, yy, DUST[1]);
        // barbed wire along the top
        for (let xx = x; xx <= posts[i + 1]; xx++) b.set(xx, 3 + (xx % 3 === 0 ? -1 : 0), DUST[3]);
      }
    });
    // the flattened panel, lying in the sand
    for (let xx = posts[down] + 1; xx < posts[down + 1]; xx++) if (xx % 2) b.set(xx, 24, DUST[1]);
    // a sign on it: a yellow square with a black mark
    const sx = posts[down === 1 ? 2 : 1] + 4;
    b.rect(sx, 9, 8, 7, C('#9a8434'));
    b.vline(sx + 4, 10, 13, C('#2a2420'));
    b.set(sx + 4, 15, C('#2a2420'));
    b.outline(ink);
    return hazed(b, 0.28);
  }

  const PAINTERS = { factory, waterTower, radioMast, dish, tank, planeTail, containers, pylon, fence };
  const ODDITIES = Object.keys(PAINTERS);
  const oddity = kept('oddity', (kind, seed) => (PAINTERS[kind] || factory)(seed | 0));

  // --- the wall ---------------------------------------------------------------------------------

  const BW = 440, BH = 280; // the wall's canvas: its left end face at x 0; its foot at the bottom (the walking line at BH - 6)
  const CON = ['#423d36', '#544e45', '#665f54', '#787063', '#8a8272', '#a09886'].map(C);
  const ST = ['#262a30', '#363c44', '#4a525c', '#626c78', '#8590a0'].map(C);
  const HAZ = [C('#d8a82e'), C('#262220')];
  // where its lights are (canvas coordinates): the beacon on the corner, two lamps on the gate's gantry, the camera's eye
  const BARRIER = { w: BW, h: BH, floor: BH - 6, beacon: { x: 7, y: 34 }, lamps: [{ x: 214, y: 119 }, { x: 386, y: 119 }], camera: { x: 30, y: 98 }, gate: { x0: 182, x1: 410, top: 128 } };

  /**
   * The wall: precast concrete panels with their tie holes and the stains running out of them, buttresses,
   * the end face (its thickness) down the left edge, a sealed steel gate under a gantry, a camera and a
   * beacon on the corner, a sign, sand drifted against the foot. Its top is off the top of the screen.
   */
  function barrier() {
    const b = new PixelBuffer(BW, BH);
    const rng = new Utils.Random(5150);
    const F = BARRIER.floor;
    // the face: rows of panels, staggered
    for (let row = 0, y = 0; y < F; row++, y += 36) {
      const off = row % 2 ? 32 : 0;
      for (let x = 16 - off; x < BW; x += 64) {
        const tone = 3 + (rng.chance(0.3) ? -1 : rng.chance(0.15) ? 1 : 0);
        const px0 = Math.max(16, x), px1 = Math.min(BW - 1, x + 63), py1 = Math.min(F - 1, y + 35);
        b.rect(px0, y, px1 - px0 + 1, py1 - y + 1, CON[tone]);
        b.hline(px0, px1, y, CON[Math.min(5, tone + 2)]); // the top edge catching the light
        b.hline(px0, px1, py1, CON[0]); // the joint under it
        if (x >= 16) b.vline(x, y, py1, CON[0]);
        if (x + 1 >= 16) b.vline(x + 1, y + 1, py1 - 1, CON[Math.min(5, tone + 1)]);
        // tie holes, and what's run out of them
        for (const tx of [x + 16, x + 48]) {
          if (tx < 18 || tx >= BW - 1) continue;
          b.set(tx, y + 17, CON[0]);
          b.set(tx + 1, y + 17, CON[0]);
          const len = rng.int(3, 14), rusty = rng.chance(0.4);
          for (let yy = y + 18; yy < Math.min(py1, y + 18 + len); yy++) if (PixelBuffer.bayer(tx, yy) < 0.75 - (yy - y - 18) * 0.04) b.set(tx, yy, rusty ? RUST[0] : CON[Math.max(0, tone - 2)]);
        }
        // weathering, worse near the ground
        for (let i = 0; i < 6; i++) {
          const sx = rng.int(px0, px1), sy = rng.int(y, py1);
          if (rng.chance(0.4 + (sy / F) * 0.5)) b.set(sx, sy, CON[Math.max(0, tone - 1)]);
        }
      }
    }
    // buttresses: thick ribs standing out of the face, lit down one side
    for (const bx of [118, 150 + 270]) {
      if (bx + 12 >= BW) continue;
      b.dither(bx - 6, 0, 6, F, CON[1], 0.5, true); // the shadow they throw
      b.rect(bx, 0, 12, F, CON[3]);
      b.vline(bx, 0, F - 1, CON[1]);
      b.vline(bx + 1, 0, F - 1, CON[2]);
      b.vline(bx + 10, 0, F - 1, CON[4]);
      b.vline(bx + 11, 0, F - 1, CON[5]);
      for (let y = 30; y < F; y += 36) b.hline(bx, bx + 11, y, CON[1]);
    }
    // the end face: the wall's thickness, in shadow, in its pours
    b.rect(0, 0, 16, F, CON[1]);
    for (let y = 0; y < F; y += 36) b.hline(0, 15, y, CON[0]);
    for (let y = 0; y < F; y++) if (PixelBuffer.bayer(3, y) < 0.3) b.set(3 + (y % 5), y, CON[0]);
    b.vline(15, 0, F - 1, CON[2]);
    b.vline(16, 0, F - 1, CON[5]); // the corner
    // the foot: a heavy plinth
    b.rect(0, F - 12, BW, 12, CON[1]);
    b.hline(16, BW - 1, F - 12, CON[4]);
    b.rect(0, F - 12, 16, 12, CON[0]);
    // the gate: two steel leaves in a frame, ribbed, a locking bar across the seam, hazard stripes round it
    const G = BARRIER.gate;
    b.rect(G.x0 - 8, G.top - 8, G.x1 - G.x0 + 16, F - G.top + 8, ST[1]);
    for (let x = G.x0 - 8; x < G.x1 + 8; x++) for (let y = G.top - 6; y < G.top; y++) b.set(x, y, Math.floor((x + y) / 5) % 2 ? HAZ[0] : HAZ[1]);
    for (let y = G.top - 2; y < F; y++) for (const x of [G.x0 - 8, G.x0 - 7, G.x0 - 6, G.x1 + 5, G.x1 + 6, G.x1 + 7]) b.set(x, y, Math.floor((x + y) / 5) % 2 ? HAZ[0] : HAZ[1]);
    const mid = Math.round((G.x0 + G.x1) / 2);
    for (let y = G.top; y < F; y++) {
      for (let x = G.x0; x < G.x1; x++) {
        const rib = (y - G.top) % 18;
        b.set(x, y, rib === 0 ? ST[4] : rib === 1 ? ST[3] : rib === 16 ? ST[1] : rib === 17 ? ST[0] : ST[2]);
      }
    }
    b.rect(mid - 1, G.top, 3, F - G.top, ST[0]);
    b.rect(mid - 26, G.top + 64, 52, 10, ST[1]); // the locking bar
    b.hline(mid - 26, mid + 25, G.top + 64, ST[4]);
    b.rect(mid - 6, G.top + 60, 12, 18, ST[0]);
    b.rect(mid - 4, G.top + 62, 8, 14, ST[3]);
    for (let x = G.x0 + 4; x < G.x1; x += 10) for (const y of [G.top + 3, F - 4]) { b.set(x, y, ST[4]); b.set(x + 1, y + 1, ST[0]); } // rivets
    for (let i = 0; i < 9; i++) {
      // rust bleeding down the leaves
      const x = rng.int(G.x0 + 2, G.x1 - 2), y0 = G.top + 18 * rng.int(0, 7) + 1, len = rng.int(6, 22);
      for (let y = y0; y < Math.min(F, y0 + len); y++) if (PixelBuffer.bayer(x, y) < 0.8 - (y - y0) * 0.03) b.set(x, y, RUST[1]);
    }
    for (let x = G.x0; x < G.x1; x++) for (let y = F - 10; y < F - 2; y++) b.set(x, y, Math.floor((x - y) / 6) % 2 ? HAZ[0] : HAZ[1]);
    // the gantry over it, and its two lamps (lit as it's drawn)
    b.rect(G.x0 - 16, G.top - 22, G.x1 - G.x0 + 32, 8, ST[2]);
    b.hline(G.x0 - 16, G.x1 + 15, G.top - 22, ST[4]);
    b.hline(G.x0 - 16, G.x1 + 15, G.top - 15, ST[0]);
    for (let x = G.x0 - 12; x < G.x1 + 12; x += 8) b.line(x, G.top - 21, x + 6, G.top - 16, ST[1]);
    for (const L of BARRIER.lamps) {
      // hung under the gantry, looking down at the gate (L: the middle of the lens)
      b.rect(L.x - 6, L.y - 7, 12, 6, ST[1]);
      b.hline(L.x - 6, L.x + 5, L.y - 7, ST[3]);
      b.hline(L.x - 5, L.x + 4, L.y - 1, ST[0]);
      b.hline(L.x - 4, L.x + 3, L.y, C('#fff2c8'));
    }
    // a camera on a bracket off the corner, looking down at whoever walks up
    const K = BARRIER.camera;
    b.line(17, K.y - 6, K.x - 4, K.y - 2, ST[2]);
    b.rect(K.x - 6, K.y - 4, 12, 6, ST[2]);
    b.hline(K.x - 6, K.x + 5, K.y - 4, ST[4]);
    b.rect(K.x - 9, K.y - 2, 4, 4, ST[1]);
    b.set(K.x - 9, K.y, C('#1a2a3a')); // the lens
    // the beacon, up on the corner (lit as it's drawn)
    const B2 = BARRIER.beacon;
    b.rect(B2.x - 4, B2.y + 3, 9, 3, ST[1]);
    b.rect(B2.x - 2, B2.y - 1, 5, 4, C('#5a1e18'));
    // a sign: a hazard triangle and a stencilled warning (the words go on in letters, below)
    b.rect(46, 196, 56, 30, HAZ[1]);
    b.rect(47, 197, 54, 28, HAZ[0]);
    b.poly([[74, 200], [81, 212], [67, 212]], HAZ[1]);
    b.vline(74, 204, 208, HAZ[0]);
    b.set(74, 210, HAZ[0]);
    for (const x of [48, 99]) for (const y of [198, 223]) b.set(x, y, CON[4]);
    // sand drifted against its foot, deepest in the corner
    const sand = ['#a8784a', '#c0905a', '#d6aa70', '#e8c088'].map(C);
    for (let x = 0; x < BW; x++) {
      const d = Math.max(2, Math.round(4 + 14 * Math.exp(-x / 26) + 3 * Math.sin(x * 0.07) + 2 * Math.sin(x * 0.23 + 1)));
      for (let y = F - d; y < BH; y++) b.set(x, y, y === F - d ? sand[3] : y < F - d + 2 ? sand[2] : y < F ? sand[1] : sand[0]);
    }
    const canvas = b.toCanvas();
    // the stencilled words on the sign
    const ctx = canvas.getContext('2d');
    if (NT.Fonts && NT.Fonts.small) NT.Fonts.small.draw(ctx, 'keep out', 74, 214, { color: '#262220', align: 'center' });
    return canvas;
  }

  // --- the house: a metal barn ------------------------------------------------------------------

  const HW = 124, HH = 100; // its canvas: the door's middle at x 62; its foot on the bottom row
  const STEEL = ['#3a4148', '#4c555e', '#606a74', '#76818a', '#8e9aa2'].map(C);
  const HOUSE = { w: HW, h: HH, door: { x: 55, y: 70, w: 15, h: 29 }, lock: { x: 66, y: 83 } };

  /** A metal barn, gable end on: corrugated steel, a gambrel roof line, a hayloft door, a window, rust, sand. */
  function house() {
    const b = new PixelBuffer(HW, HH);
    const rng = new Utils.Random(6200);
    const L = 9, R = 114, eave = 54, knee = 28, ridge = 12, kx = 25;
    // the front wall's outline (the gambrel profile), filled with corrugated sheet
    const inside = (x, y) => {
      if (x < L || x > R || y > HH - 3) return false;
      if (y >= eave) return true;
      const k = Math.min(x - L, R - x); // distance in from the nearer edge
      if (y >= knee) return k >= ((eave - y) * (kx - L)) / (eave - knee); // the steep lower slope
      return k >= kx - L + ((knee - y) * (62 - kx)) / (knee - ridge); // the shallow upper one
    };
    for (let y = 0; y < HH - 2; y++) {
      for (let x = 0; x < HW; x++) {
        if (!inside(x, y)) continue;
        const k = x % 4; // the ribs of the sheet
        b.set(x, y, k === 0 ? STEEL[4] : k === 1 ? STEEL[3] : k === 2 ? STEEL[2] : STEEL[1]);
      }
    }
    // the roof's edge, standing out past the wall
    const edge = [];
    for (let y = ridge - 2; y < eave + 2; y++) {
      let l = -1;
      for (let x = 0; x < HW; x++) if (inside(x, Math.min(HH - 3, y + 2))) { l = x; break; }
      if (l >= 0) edge.push([l - 2, y], [HW - 1 - (l - 2), y]);
    }
    for (const [x, y] of edge) { b.set(x, y, STEEL[0]); b.set(x + (x < 62 ? 1 : -1), y, STEEL[0]); }
    b.hline(60, 64, ridge - 2, STEEL[0]);
    // rust: running down from the eaves and the seams, and patches at the foot
    for (let i = 0; i < 14; i++) {
      const x = rng.int(L + 2, R - 2);
      let y0 = 0;
      while (y0 < HH && !inside(x, y0)) y0++;
      const len = rng.int(5, 26);
      for (let y = y0; y < Math.min(HH - 3, y0 + len); y++) if (PixelBuffer.bayer(x, y) < 0.85 - (y - y0) * 0.025) b.set(x, y, rng.chance(0.5) ? RUST[1] : RUST[2]);
    }
    for (let x = L; x <= R; x++) for (let y = HH - 12; y < HH - 2; y++) if (PixelBuffer.bayer(x, y) < (y - (HH - 12)) / 14) b.set(x, y, RUST[0]);
    // a seam down each side of the door, and a lamp over it (not lit)
    const D = HOUSE.door;
    b.rect(D.x - 3, D.y - 3, D.w + 6, D.h + 3, STEEL[0]); // the door frame (the door goes in it as it's drawn)
    b.rect(D.x - 2, D.y - 2, D.w + 4, D.h + 2, STEEL[1]);
    b.rect(60, D.y - 9, 5, 3, STEEL[0]);
    b.rect(61, D.y - 7, 3, 2, C('#c8c0a0'));
    // the hayloft door up in the gable: shut, braced with an X, a beam and hook over it
    b.rect(51, 30, 22, 18, STEEL[0]);
    b.rect(52, 31, 20, 16, C('#5a4a3e'));
    b.line(52, 31, 71, 46, C('#3e3028'));
    b.line(71, 31, 52, 46, C('#3e3028'));
    b.hline(52, 71, 31, C('#76604e'));
    b.rect(58, 24, 8, 3, STEEL[0]);
    b.vline(62, 27, 28, STEEL[0]);
    b.set(62, 29, STEEL[3]);
    // a window, dusty, cross-paned
    b.rect(20, 62, 16, 14, STEEL[0]);
    b.rect(21, 63, 14, 12, C('#2c3640'));
    b.line(22, 73, 33, 64, C('#4e5c68'));
    b.vline(28, 63, 74, STEEL[0]);
    b.hline(21, 34, 69, STEEL[0]);
    // a vent up the other side
    b.rect(90, 62, 12, 8, STEEL[0]);
    for (let y = 63; y < 69; y += 2) b.hline(91, 100, y, STEEL[2]);
    // the foot: a strip of concrete, a step at the door; sand drifted up against it
    b.rect(L - 2, HH - 4, R - L + 5, 4, CON[2]);
    b.hline(L - 2, R + 2, HH - 4, CON[4]);
    b.rect(D.x - 6, HH - 5, D.w + 12, 5, CON[3]);
    b.hline(D.x - 6, D.x + D.w + 5, HH - 5, CON[5]);
    const sand = ['#c0905a', '#d6aa70', '#e8c088'].map(C);
    for (let x = 0; x < HW; x++) {
      if (x > D.x - 8 && x < D.x + D.w + 8) continue; // (kept clear in front of the door)
      const d = Math.round(Math.max(0, 7 - Math.min(Math.abs(x - L), Math.abs(x - R)) * 0.18) + 2 + Math.sin(x * 0.4) * 1.2);
      for (let y = HH - d; y < HH; y++) b.set(x, y, y === HH - d ? sand[2] : y < HH - d + 2 ? sand[1] : sand[0]);
    }
    b.outline(ink);
    return b.toCanvas();
  }

  /** The door, shut (0) to wide open (1): ribbed steel on its hinges; open, a dark doorway with the door edge-on. */
  function door(open) {
    const D = HOUSE.door;
    const b = new PixelBuffer(D.w, D.h);
    const wood = ['#3e3028', '#54423a', '#6c5648', '#86705e'].map(C);
    const swing = Math.round(D.w * open);
    // the dark inside
    if (swing > 0) {
      b.rect(0, 0, D.w, D.h, C('#120e0c'));
      b.rect(0, 0, D.w, 3, C('#1e1814'));
    }
    // the door itself, narrowing as it swings in (the hinges on the left)
    const w = D.w - swing;
    if (w > 0) {
      for (let y = 0; y < D.h; y++) {
        for (let x = 0; x < w; x++) {
          const k = (y % 9 === 0 ? 3 : y % 9 === 8 ? 0 : x % 3 === 2 ? 1 : 2);
          b.set(x, y, wood[k]);
        }
      }
      b.vline(0, 0, D.h - 1, wood[3]);
      b.vline(Math.max(0, w - 1), 0, D.h - 1, wood[0]);
      // the handle
      if (w > 4) {
        b.rect(w - 4, 15, 2, 4, STEEL[4]);
        b.set(w - 4, 18, STEEL[0]);
      }
    }
    return b.toCanvas();
  }

  /** The padlock on the door's hasp. */
  function padlock() {
    const b = new PixelBuffer(6, 8);
    const brass = ['#7a5a20', '#a8802e', '#d6aa48', '#f2d27a'].map(C);
    b.rect(1, 0, 4, 1, STEEL[3]);
    b.vline(1, 0, 3, STEEL[3]);
    b.vline(4, 0, 3, STEEL[2]);
    b.rect(0, 3, 6, 5, brass[1]);
    b.hline(0, 5, 3, brass[3]);
    b.vline(0, 3, 7, brass[2]);
    b.vline(5, 3, 7, brass[0]);
    b.set(2, 5, brass[0]);
    b.set(2, 6, brass[0]);
    return b.toCanvas();
  }

  /** The strange key, lying in the sand: a dark bronze key, its bow an odd six-sided ring round a violet stone. */
  function key() {
    const b = new PixelBuffer(15, 7);
    const bronze = ['#3e2a18', '#6a4a2a', '#9a6e3a', '#d0a058'].map(C), gem = C('#d6abff'), gemLit = C('#ffffff');
    // the bow
    b.hline(2, 4, 0, bronze[2]);
    b.set(1, 1, bronze[2]); b.set(5, 1, bronze[1]);
    b.vline(0, 2, 4, bronze[2]); b.vline(6, 2, 4, bronze[1]);
    b.set(1, 5, bronze[1]); b.set(5, 5, bronze[0]);
    b.hline(2, 4, 6, bronze[0]);
    b.rect(2, 2, 3, 3, gem);
    b.set(2, 2, gemLit);
    // the shank and its teeth
    b.hline(7, 14, 3, bronze[3]);
    b.hline(7, 14, 4, bronze[1]);
    b.vline(11, 5, 6, bronze[2]);
    b.vline(13, 5, 5, bronze[2]);
    b.set(14, 5, bronze[1]);
    return b.toCanvas();
  }

  NT.StormArt = {
    ODDITIES, RADIO_LIGHT, BARRIER, HOUSE,
    oddity,
    barrier: kept('barrier', barrier),
    house: kept('house', house),
    door: ((shut) => (open) => shut(Math.round(Math.max(0, Math.min(1, open)) * 6) / 6))(kept('door', door)), // (in sixths)
    padlock: kept('padlock', padlock),
    key: kept('key', key),
  };
})(window.NT);
