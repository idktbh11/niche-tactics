/*
 * The elven kingdom's big pictures, drawn in code (js/game/play/kingdom.js shows them; the houses and what's in the
 * street are js/art/kingdom-art.js, the gate js/art/gate-art.js).
 *
 *   far off    heights(h): the old city, furthest off of all: up on its crags, halls and domes and spires, the river
 *              coming over the edge of each (falls: where), an aqueduct on tall arches from one to the other; hardly
 *              there for the haze. skyline(h): the towers, nearer - spires, domes, bands of stone round them, little
 *              windows, balconies, pennants, ivy, bridges from one to the next. roofs(h, seed): the next street back,
 *              nearer again: gables, dormers, turrets, chimneys. All of them a TILE wide (they wrap)
 *   the castle castle(): the district castle, at the end of the town: a keep of white stone, towers either side of it
 *              with green copper roofs and banners, gold on everything; its great door at the street (CASTLE.door).
 *              Off its right side, behind a lower wall, the top of its training grounds: targets, dummies,
 *              banners on poles (they're in front of you, past the castle, the whole way through the district)
 *   the arch   arch(): the way into the market: a stone arch over the street, a gold leaf on its keystone
 *   indoors    hall(): the castle's hall - marble, pillars, tall windows and
 *              the light through them, banners, a green carpet the length of it, chandeliers; a door at each end.
 *              grounds(): its training grounds, behind the castle - the castle wall along the back, its arcade and
 *              banners; sand. Its racks, dummies and targets are rack(kind), dummy(seed), target(), stand()
 *   the gates  backGate(): the iron gate in the grounds' outer wall (leaves on spikes along the top: you can just
 *              about jump it), with the forest through its bars. bit(n): a piece of a door, broken
 *   the view   panorama(): the kingdom from the top of the gate - rooftops by the hundred, the market's awnings,
 *              chimneys smoking, the castle and its spires, the great trees round it all, the light coming down;
 *              rail(): the top of the gate, across the bottom of it (you're sat on it)
 *
 * Light comes from up on the right. Everything's made once and kept.
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer, Utils } = NT;
  const C = (h) => Color.toInt(h);
  const { clamp, TAU } = Utils;
  const W = NT.Config.width, H = NT.Config.height;
  const GA = () => NT.GateArt, K = () => NT.KingdomArt, FA = () => NT.ForestArt;
  const cache = new Map();
  const kept = (name, fn) => {
    let c = cache.get(name);
    if (!c) cache.set(name, (c = fn()));
    return c;
  };
  const ramp = (...a) => a.map(C);
  const shade = (r, L, x, y) => GA().shade(r, L, x, y);
  const HAZE = '#d8ecb4';
  const hazy = (r, k) => r.map((c) => C(Color.mix(Color.intToHex(c), HAZE, k)));

  const MARBLE = ramp('#4a4a52', '#77777e', '#a2a2a6', '#c8c6c4', '#e4e2dc', '#f8f6f0');
  const CARPET = ramp('#0c2a18', '#16422a', '#225a38', '#307446');
  const STONEWARM = ramp('#3a332c', '#5a5146', '#7c7264', '#a09484', '#c2b6a4', '#ddd2c0');

  // --- far off ---------------------------------------------------------------------------------------

  /**
   * The old city, up on its crags, a very long way off (a TILE wide, it wraps). The canvas's falls: [{ x, y0, y1, w }],
   * where there's water coming down (js/game/play/kingdom-street.js has it moving).
   */
  function heights(h) {
    const T = K().TILE, b = new PixelBuffer(T, h), rng = new Utils.Random(3131), noise = FA().noise2, k = 0.6;
    const put = (x, y, c) => b.set(((Math.round(x) % T) + T) % T, Math.round(y), c);
    const rock = hazy(ramp('#30423f', '#46594f', '#62775f', '#869a72', '#b2c090'), k), white = hazy(MARBLE, k - 0.08), gold = hazy(GA().GOLD, 0.35);
    const wood = hazy(K().LEAVES.concat([C('#a2d074')]), k), roof = K().ROOFS.map((r) => hazy(r, k)), dark = hazy(ramp('#46525a'), k)[0], wet = ramp('#cfe6d4', '#e4f4e4', '#f8fff6');
    // the ground: low hills, and the crags standing up out of them, sheer at the sides, near enough flat on top
    const CRAGS = [{ x: 330, half: 118, up: h * 0.56 }, { x: 940, half: 92, up: h * 0.66 }];
    const lift = (x) => {
      let up = h * 0.17 + Math.sin((x / T) * TAU * 3) * 5 + Math.sin((x / T) * TAU * 7 + 1) * 3;
      for (const c of CRAGS) {
        const u = Math.abs(x - c.x) / c.half, s = clamp((1.12 - u) / 0.3, 0, 1);
        up = Math.max(up, c.up * s * s * (3 - 2 * s) + (noise(x * 0.09, 3, 5) - 0.5) * 9 * s);
      }
      return up;
    };
    for (let x = 0; x < T; x++) {
      const up = lift(x), top = Math.round(h - up), slope = lift(x + 3) - lift(x - 3); // (falling away to the right: it's in the light)
      for (let y = top; y < h; y++) {
        const d = y - top, green = d < 3 + noise(x * 0.2, 1, 9) * 7 || up < h * 0.3;
        const L = clamp(0.5 - slope * 0.035, 0.12, 0.8) + (noise(x * 0.16, y * 0.035, 11) - 0.5) * 0.5 - (d / h) * 0.15;
        put(x, y, green ? shade(wood, 0.4 - slope * 0.012 + (noise(x * 0.3, y * 0.3, 2) - 0.5) * 0.7, x, y) : shade(rock, L, x, y));
      }
    }
    // trees along the top of everything, small as moss
    for (let x = 0; x < T; x += rng.int(3, 7)) {
      const r = rng.range(1.6, 3.4), y = h - lift(x) - r * 0.5;
      for (let v = -r; v <= r; v++) for (let u = -r; u <= r; u++) if (u * u + v * v <= r * r) put(x + u, y + v, shade(wood, 0.5 + u * 0.09 - v * 0.09, Math.round(x + u), Math.round(y + v)));
    }
    // a tower, or a hall, of white stone: its foot on the ground at x
    const tower = (x, w, th, kind, R) => {
      const F = h - lift(x) + 4, y0 = Math.round(F - th);
      for (let y = y0; y < F; y++) for (let u = 0; u < w; u++) put(x - w / 2 + u, y, shade(white, GA().roundLit((u + 0.5) / w) * 0.75 + 0.2 - (y === y0 + 4 ? 0.18 : 0), u, y));
      for (let y = y0 + 6; y < F - 3; y += 6) for (let u = w > 9 ? 2 : w >> 1; u < w - 1; u += 4) {
        put(x - w / 2 + u, y, dark);
        put(x - w / 2 + u, y + 1, dark);
      }
      const half = w / 2 + 1, rh = kind === 'dome' ? half : kind === 'hall' ? w * 0.3 : w * 1.5;
      for (let v = 0; v <= rh; v++) {
        const hw = kind === 'dome' ? Math.sqrt(Math.max(0, half * half - v * v)) : half * (1 - v / rh);
        for (let u = -hw; u <= hw; u++) put(x + u, y0 - v, shade(R, 0.5 + (u / (half + 0.01)) * 0.3 - (v % 3 === 0 ? 0.08 : 0), Math.round(x + u), y0 - v));
      }
      for (let q = 1; q < 5; q++) put(x, y0 - rh - q, gold[q > 2 ? 4 : 2]);
    };
    // the palace on the one, a temple in its trees on the other; cottages down on the low ground
    for (const [dx, w, th, kind, r] of [[-84, 8, 26, 'spire', 0], [-62, 20, 16, 'hall', 1], [-44, 9, 44, 'spire', 3], [-20, 30, 24, 'hall', 0], [-2, 18, 40, 'dome', 3], [12, 7, 58, 'spire', 2], [30, 26, 20, 'hall', 1], [48, 9, 38, 'spire', 0], [66, 14, 18, 'dome', 1], [86, 7, 30, 'spire', 3]]) tower(CRAGS[0].x + dx, w, th, kind, roof[r]);
    for (const [dx, w, th, kind, r] of [[-66, 7, 28, 'spire', 1], [-48, 18, 13, 'hall', 0], [8, 34, 22, 'dome', 3], [-22, 7, 34, 'spire', 0], [36, 7, 34, 'spire', 0], [58, 16, 14, 'hall', 2], [70, 6, 24, 'spire', 3]]) tower(CRAGS[1].x + dx, w, th, kind, roof[r]);
    for (let i = 0; i < 16; i++) {
      const x = rng.int(0, T - 1);
      if (lift(x) < h * 0.26) tower(x, rng.int(8, 14), rng.int(5, 8), 'hall', roof[rng.int(0, 3)]);
    }
    // the aqueduct, from the one crag to the other: a deck, little arches under it, tall ones under them
    const a0 = CRAGS[0].x + 104, a1 = CRAGS[1].x - 84, D = Math.round(h * 0.52), falls = [];
    const inArch = (u, v, r) => v > r - Math.sqrt(Math.max(0, r * r - u * u)) && Math.abs(u) < r;
    for (let x = a0; x < a1; x++) {
      const foot = h - lift(x) + 3, small = ((x - a0) % 12) - 5.5, tall = ((x - a0) % 24) - 11.5;
      for (let y = D; y < foot; y++) {
        const v = y - D;
        if (v > 4 && v < 17 && inArch(small, v - 5, 4)) continue;
        if (v > 20 && inArch(tall, v - 21, 9)) continue;
        put(x, y, v === 0 ? wet[1] : shade(white, v === 1 ? 0.85 : v === 3 || v === 18 ? 0.35 : 0.62 + (tall > 9 ? 0.12 : tall < -9 ? -0.16 : 0) - v * 0.002, x, y));
      }
    }
    // the river: over the edge of each crag, and out of the side of the aqueduct, halfway
    const fall = (x, y0, w) => {
      const y1 = h - 14;
      for (let y = y0; y < y1; y++) for (let u = 0; u < w; u++) put(x + u, y, wet[noise((x + u) * 0.9, y * 0.05, 8) > 0.5 ? 2 : u === 0 ? 0 : 1]);
      falls.push({ x, y0, y1, w });
    };
    fall(CRAGS[0].x + 98, Math.round(h - lift(CRAGS[0].x + 98)) + 1, 6);
    fall(CRAGS[0].x - 101, Math.round(h - lift(CRAGS[0].x - 101)) + 1, 4);
    fall(CRAGS[1].x + 78, Math.round(h - lift(CRAGS[1].x + 78)) + 1, 5);
    fall(a0 + 12 * Math.round((a1 - a0) / 24) - 1, D + 2, 3);
    // the mist it all goes down into
    for (let y = h - 34; y < h; y++) for (let x = 0; x < T; x++) if (b.get(x, y) && PixelBuffer.bayer(x, y) < (y - (h - 34)) / 40) b.set(x, y, C(HAZE));
    const c = b.toCanvas();
    c.falls = falls;
    return c;
  }

  /** The city's towers, a TILE wide (it wraps): spires, domes, bridges; hazed. */
  function skyline(h) {
    const T = K().TILE, b = new PixelBuffer(T, h), rng = new Utils.Random(2025), rd = new Utils.Random(77); // (rd: what's on them)
    const roofs = K().ROOFS.map((r) => hazy(r, 0.55)), stone = hazy(GA().STONE, 0.5), lit = hazy(K().LIT, 0.3);
    const towers = [];
    for (let x = 0; x < T;) {
      const tw = rng.int(9, 22), th = rng.int(Math.round(h * 0.28), Math.round(h * 0.82));
      towers.push({ x, w: tw, h: th, roof: rng.int(0, 3), dome: rng.chance(0.18), spire: rng.chance(0.5) });
      x += tw + rng.int(4, 30);
    }
    // the tops of the trees between them, low
    const wood = hazy(K().LEAVES.concat([C('#a2d074')]), 0.52), crown = (x) => h * 0.2 + Math.sin((x / T) * TAU * 4) * 6 + Math.sin((x / T) * TAU * 14) * 4;
    for (let x = 0; x < T; x++) for (let y = Math.round(h - crown(x)); y < h; y++) b.set(x, y, wood[1]);
    for (let row = 0; row < 7; row++) for (let x = rd.int(0, 6); x < T; x += rd.int(5, 11)) {
      const r = rd.range(3, 6.5), cy = h - crown(x) + row * 6 - 1;
      for (let v = -Math.ceil(r); v <= r; v++) for (let u = -Math.ceil(r); u <= r; u++) {
        if (u * u + v * v > r * r * (0.8 + Utils.hash2(x + u, v + 40) * 0.35)) continue;
        b.set((((x + u) % T) + T) % T, Math.round(cy + v), shade(wood, 0.42 + (u - v * 1.3) * 0.055 + (Utils.hash2(x + u, Math.round(cy + v)) - 0.5) * 0.3, x + u, v + 40));
      }
    }
    for (const t of towers) {
      const y0 = h - t.h;
      for (let y = y0; y < h; y++) for (let x = t.x; x < t.x + t.w; x++) b.set(x % T, y, shade(stone, GA().roundLit((x - t.x + 0.5) / t.w) * 0.8 + 0.1, x, y));
      for (let y = y0 + 8; y < h - 10; y += 14) if (rng.chance(0.6)) {
        const wx = t.x + Math.round(t.w / 2);
        b.set(wx % T, y, lit[rng.chance(0.5) ? 3 : 1]);
        b.set(wx % T, y + 1, lit[2]);
      }
      const R = roofs[t.roof];
      if (t.dome) {
        const r = t.w / 2 + 1;
        for (let y = Math.round(y0 - r); y < y0; y++) for (let x = Math.round(t.x - 1); x <= t.x + t.w; x++) {
          const u = (x - t.x - t.w / 2) / r, v = (y0 - y) / r;
          if (u * u + v * v <= 1) b.set(((x % T) + T) % T, y, shade(R, 0.3 + (u + 1) * 0.3, x, y));
        }
        for (let y = Math.round(y0 - r - 6); y < y0 - r; y++) b.set((t.x + Math.round(t.w / 2)) % T, y, hazy(GA().GOLD, 0.3)[3]);
      } else {
        const rh = Math.round(t.w * (t.spire ? 2.4 : 1.3));
        for (let y = y0 - rh; y < y0; y++) {
          const k = (y - (y0 - rh)) / rh, hw = (t.w / 2 + 2) * Math.pow(k, 0.9);
          for (let x = Math.floor(t.x + t.w / 2 - hw); x <= Math.ceil(t.x + t.w / 2 + hw); x++) b.set(((x % T) + T) % T, y, shade(R, 0.25 + ((x - (t.x + t.w / 2 - hw)) / (2 * hw + 0.01)) * 0.45, x, y));
        }
        for (let y = y0 - rh - 5; y < y0 - rh; y++) b.set((t.x + Math.round(t.w / 2)) % T, y, hazy(GA().GOLD, 0.3)[3]);
      }
      dressTower(t, y0);
    }
    /** What's on a tower: bands of stone round it, windows, a balcony (or battlements) under its roof, ivy, a pennant. */
    function dressTower(t, y0) {
      const put = (x, y, c) => b.set(((x % T) + T) % T, y, c), mid = Math.round(t.x + t.w / 2), deep = hazy(K().GLASS, 0.42), leaf = hazy(K().LEAVES, 0.45);
      const at = (x) => GA().roundLit((x - t.x + 0.5) / t.w) * 0.8 + 0.1, step = rd.int(20, 30), twist = t.w > 11 && rd.chance(0.22);
      // the bands: straight round, or winding up it like the stripe on a barber's pole
      if (twist) {
        for (let y = y0 + 6; y < h; y++) for (let x = t.x; x < t.x + t.w; x++) {
          const v = (((y - y0 + Math.round(Math.asin(clamp(((x - t.x + 0.5) / t.w) * 2 - 1, -1, 1)) * 5)) % 17) + 17) % 17;
          if (v < 2) put(x, y, shade(stone, at(x) + (v ? -0.24 : 0.16), x, y));
        }
      } else for (let y = y0 + step; y < h - 8; y += step) for (let x = t.x - 1; x <= t.x + t.w; x++) {
        put(x, y, shade(stone, at(x) + 0.2, x, y));
        put(x, y + 1, shade(stone, at(x) - 0.05, x, y));
        put(x, y + 2, shade(stone, at(x) - 0.26, x, y));
      }
      // the windows: tall ones, two across if there's room, some of them lit
      for (let y = y0 + 9; y < h - 14; y += twist ? 17 : step) for (const wx of t.w > 15 ? [mid - 4, mid + 3] : [mid]) {
        if (!rd.chance(0.75)) continue;
        const on = rd.chance(0.3);
        for (let v = 0; v < 6; v++) for (let u = -1; u <= 1; u++) if (v > 0 || u === 0) put(wx + u, y + v, on ? lit[v < 3 ? 3 : 2] : deep[u === 0 ? 1 : 0]);
        for (let u = -2; u <= 2; u++) put(wx + u, y + 6, stone[5]);
        for (let v = 1; v < 6; v++) put(wx + 2, y + v, stone[5]);
      }
      // under the roof: a balcony on brackets, or battlements
      const kind = t.w < 12 ? 0 : rd.int(0, 2);
      if (kind) for (let x = t.x - 3; x < t.x + t.w + 3; x++) {
        const l = GA().roundLit((x - t.x + 3.5) / (t.w + 6)) * 0.8 + 0.12;
        if (kind === 1) {
          put(x, y0 + 7, shade(stone, l + 0.2, x, y0 + 7));
          put(x, y0 + 8, shade(stone, l - 0.1, x, y0 + 8));
          put(x, y0 + 2, shade(stone, l + 0.12, x, y0 + 2));
          if ((x - t.x + 3) % 3 === 0) for (let v = 3; v < 7; v++) put(x, y0 + v, shade(stone, l - 0.05, x, y0 + v));
          if ((x - t.x + 3) % 4 === 1) put(x, y0 + 9, shade(stone, l - 0.3, x, y0 + 9));
        } else {
          for (let v = 3; v < 7; v++) put(x, y0 + v, shade(stone, l + (v === 3 ? 0.16 : v === 6 ? -0.2 : 0), x, y0 + v));
          if ((x - t.x + 3) % 5 < 3) for (let v = 0; v < 3; v++) put(x, y0 + v, shade(stone, l + (v === 0 ? 0.2 : 0.05), x, y0 + v));
        }
      }
      // ivy, up from below on the shady side; a pennant from the top of it
      if (rd.chance(0.5)) {
        const tall = rd.int(24, Math.max(26, Math.round(t.h * 0.8))), side = rd.chance(0.7) ? t.x : t.x + t.w - 5;
        for (let i = 0; i < tall * 3; i++) {
          const v = rd.next() * tall, x = Math.round(side + rd.range(-1, 5) * (1 - (v / tall) * 0.6) + Math.sin(v * 0.15) * 1.5);
          if (x >= t.x - 1 && x <= t.x + t.w) put(x, Math.round(h - v), leaf[rd.int(0, 4)]);
        }
      }
      if (rd.chance(0.45)) {
        const top = Math.round(y0 - (t.dome ? t.w / 2 + 7 : Math.round(t.w * (t.spire ? 2.4 : 1.3)) + 5)), cl = hazy(K().CLOTHS[rd.int(0, 4)], 0.3);
        for (let u = 1; u < 10; u++) for (let v = 0; v < 4 - Math.floor(u / 3); v++) put(mid + u, top + v + Math.round(Math.sin(u * 0.7) * 0.8), cl[v === 0 ? 3 : u % 4 === 3 ? 1 : 2]);
      }
    }
    // bridges from one tower to the next, here and there
    for (let i = 0; i < towers.length - 1; i++) {
      const a = towers[i], c = towers[i + 1];
      if (!rng.chance(0.3)) continue;
      const y = h - Math.min(a.h, c.h) + rng.int(10, 24);
      for (let x = a.x + a.w; x < c.x; x++) {
        const sag = Math.round(Math.sin(((x - a.x - a.w) / (c.x - a.x - a.w)) * Math.PI) * 3);
        b.set(x % T, y + sag, stone[2]);
        b.set(x % T, y + sag + 1, stone[1]);
        if ((x - a.x) % 4 === 0) b.set(x % T, y + sag - 1, stone[3]);
      }
    }
    return b.toCanvas();
  }

  /** The rooftops of the next street back (a TILE wide, it wraps): gables, dormers, chimneys, turrets, hazed a little. */
  function roofs(h, seed) {
    const T = K().TILE, b = new PixelBuffer(T, h), rng = new Utils.Random(seed * 31 + 7), rd = new Utils.Random(seed * 57 + 11); // (rd: what's on them)
    const k = 0.3;
    const RR = K().ROOFS.map((r) => hazy(r, k)), PL = K().PLASTERS.map((r) => hazy(r, k)), TB = hazy(K().TIMBER, k);
    for (let x = -40; x < T;) {
      const w = rng.int(50, 110), wallH = rng.int(Math.round(h * 0.25), Math.round(h * 0.45)), rh = Math.round(w * 0.5);
      const R = RR[rng.int(0, 3)], P = PL[rng.int(0, 3)], y1 = h, y0 = y1 - wallH;
      for (let y = y0; y < y1; y++) for (let xx = x; xx < x + w; xx++) {
        const px = ((xx % T) + T) % T;
        b.set(px, y, shade(P, 0.55 + ((xx - x) / w) * 0.12, xx, y));
        if ((xx - x) % 26 === 0 || y === y0 || y === y0 + 1) b.set(px, y, TB[2]);
      }
      // a window in each bay, a row of them up the wall: framed, a sill, shutters now and then, a box of flowers;
      // a door at the foot of one of the bays
      const put = (xx, y, c) => b.set(((xx % T) + T) % T, y, c), ST = hazy(GA().STONE, k), GL = hazy(K().GLASS, k), SH = K().SHUTTERS.map((r) => hazy(r, k));
      const doorAt = rng.int(0, Math.max(0, Math.floor(w / 26) - 1)), sh = SH[rng.int(0, 3)], shut = rng.chance(0.4);
      for (let bay = 0; x + bay * 26 + 22 < x + w; bay++) {
        const cx = x + bay * 26 + 13;
        for (let wy = y0 + 7; wy + 9 < y1 - (bay === doorAt ? 14 : 2); wy += 20) {
          const lit = rng.chance(0.3);
          for (let y = wy - 1; y < wy + 8; y++) for (let xx = cx - 3; xx <= cx + 3; xx++) {
            const edge = y === wy - 1 || xx === cx - 3 || xx === cx + 3;
            if ((y === wy - 1) && (xx === cx - 3 || xx === cx + 3)) continue;
            put(xx, y, edge ? ST[xx > cx ? 5 : 4] : lit ? K().LIT[y < wy + 3 ? 3 : 2] : GL[xx === cx || y === wy + 3 ? 0 : (xx + y) % 3 === 0 ? 2 : 1]);
          }
          for (let xx = cx - 4; xx <= cx + 4; xx++) put(xx, wy + 8, ST[5]);
          if (shut) for (const sx of [cx - 6, cx + 5]) for (let y = wy; y < wy + 7; y++) for (let xx = sx; xx < sx + 2; xx++) put(xx, y, sh[(y - wy) % 3 === 0 ? 0 : 1]);
          if (rng.chance(0.45)) for (let xx = cx - 3; xx <= cx + 3; xx++) put(xx, wy + 9, rng.chance(0.5) ? hazy([K().PETALS[rng.int(0, 6)]], k * 0.6)[0] : hazy(K().LEAVES, k)[2]);
        }
        if (bay === doorAt) for (let y = y1 - 12; y < y1; y++) for (let xx = cx - 3; xx <= cx + 3; xx++) {
          if (y === y1 - 12 && (xx === cx - 3 || xx === cx + 3)) continue;
          put(xx, y, xx === cx - 3 || xx === cx + 3 || y === y1 - 12 ? ST[4] : TB[xx === cx ? 1 : 3]);
        }
      }
      for (let y = y0 - rh; y < y0; y++) {
        const t = (y - (y0 - rh)) / rh, hw = (w / 2 + 4) * Math.pow(t, 0.82);
        for (let xx = Math.floor(x + w / 2 - hw); xx <= Math.ceil(x + w / 2 + hw); xx++) {
          const row = Math.floor((y0 - y) / 4), inRow = (y0 - y) % 4, odd = Utils.hash2(Math.floor((xx + 200 + row * 2) / 5) + seed, row);
          let l = 0.3 + ((xx - (x + w / 2 - hw)) / (2 * hw + 0.01)) * 0.4 - (inRow === 0 ? 0.14 : inRow === 1 && (xx + 200 + row * 2) % 5 === 0 ? 0.1 : 0);
          if (odd > 0.88) l += odd > 0.95 ? 0.13 : -0.1;
          b.set(((xx % T) + T) % T, y, shade(R, l, xx, y));
        }
        put(Math.floor(x + w / 2 - hw), y, TB[2]);
        put(Math.ceil(x + w / 2 + hw), y, TB[4]);
      }
      let flue = null;
      if (rng.chance(0.6)) {
        const cx = x + rng.int(Math.round(w * 0.2), Math.round(w * 0.8)), cy = y0 - Math.round(rh * 0.5);
        flue = cx + 3;
        for (let y = cy - 12; y < cy + 4; y++) for (let xx = cx; xx < cx + 7; xx++) {
          const v = y - cy + 12, joint = v % 4 === 3 || (xx - cx + (v >> 2) * 2) % 4 === 0;
          put(xx, y, ST[xx === cx + 6 ? 5 : joint ? 2 : 3]);
        }
        for (let xx = cx - 1; xx < cx + 8; xx++) put(xx, cy - 13, ST[5]);
        for (const px of [cx + 1, cx + 4]) for (let q = 14; q < 17; q++) for (let u = 0; u < 2; u++) put(px + u, cy - q, TB[q === 16 ? 5 : 4]); // (its pots)
      }
      // a round window up in it, dormers either side (or one), a gold spike on the top; a turret, on a corner; ivy
      const mx = Math.round(x + w / 2), my = Math.round(y0 - rh * 0.5), GO = hazy(GA().GOLD, k);
      for (let q = 1; q < 6; q++) put(mx, y0 - rh - q, GO[q > 3 ? 4 : 2]);
      if (w > 62 && !(flue !== null && Math.abs(flue - mx) < 11)) for (let v = -5; v <= 5; v++) for (let u = -5; u <= 5; u++) {
        const d = Math.hypot(u, v), on = (w + seed) % 3 === 0;
        if (d <= 5.2) put(mx + u, my + v, d > 3.7 ? ST[u > 0 ? 5 : 4] : u === 0 || v === 0 ? (on ? K().LIT[1] : GL[0]) : on ? K().LIT[3] : GL[u > 0 && v < 0 ? 3 : 1]);
      }
      const lone = rd.next();
      if (w > 70) for (const s of lone < 0.4 ? [-1, 1] : lone < 0.75 ? [rd.chance(0.5) ? 1 : -1] : []) {
        const cx = Math.round(mx + s * w * 0.24), cy = Math.round(y0 - rh * 0.14), on = rd.chance(0.35);
        if (flue !== null && Math.abs(flue - cx) < 10) continue;
        for (let v = -10; v <= 0; v++) for (let u = -5; u <= 5; u++) put(cx + u, cy + v, v === 0 || Math.abs(u) === 5 ? TB[2] : Math.abs(u) > 2 || v < -8 || v > -2 ? P[4] : on ? K().LIT[u === 0 ? 1 : 3] : GL[u === 0 ? 0 : 1]);
        for (let q = 0; q < 8; q++) for (let u = -q; u <= q; u++) put(cx + u, cy - 17 + q, Math.abs(u) === q ? TB[u > 0 ? 4 : 2] : shade(R, 0.45 + (u / 8) * 0.2 - (q % 3 === 2 ? 0.14 : 0), cx + u, q));
      }
      if (w > 76 && rd.chance(0.34)) {
        const tw = 15, tx = rd.chance(0.5) ? x - 4 : x + w - tw + 4, ty = y0 - rd.int(14, 26);
        for (let y = ty; y < y1; y++) for (let u = 0; u < tw; u++) put(tx + u, y, shade(ST, GA().roundLit((u + 0.5) / tw) * 0.8 + 0.1 - ((y - ty) % 7 === 6 ? 0.12 : 0) - (((u + Math.floor((y - ty) / 7) * 4) % 8) === 0 ? 0.08 : 0), tx + u, y));
        for (let q = 0; q < 26; q++) {
          const hw = Math.round((q / 26) * (tw / 2 + 2.5));
          for (let u = -hw; u <= hw; u++) put(tx + 7 + u, ty - 25 + q, Math.abs(u) === hw ? TB[u > 0 ? 4 : 2] : shade(R, 0.42 + (u / 10) * 0.28 - (q % 4 === 3 ? 0.14 : 0), tx + u, q));
        }
        for (let q = 0; q < 5; q++) put(tx + 7, ty - 26 - q, GO[q > 2 ? 4 : 2]);
        for (let v = 6; v < 15; v++) for (let u = 5; u < 10; u++) if (v > 6 || u === 7) put(tx + u, ty + v, u === 5 || u === 9 ? ST[5] : K().LIT[u === 7 || v === 10 ? 1 : 3]);
      }
      if (rd.chance(0.45)) {
        const LV = hazy(K().LEAVES, k), side = rd.chance(0.5) ? x : x + w - 9, tall = rd.int(16, wallH + 8);
        for (let i = 0; i < tall * 5; i++) {
          const v = rd.next() * tall;
          put(Math.round(side + rd.range(0, 9) * (1 - (v / tall) * 0.6) + Math.sin(v * 0.2) * 2), Math.round(y1 - v), LV[rd.int(0, 4)]);
        }
      }
      x += w + rng.int(-6, 14);
    }
    return b.toCanvas();
  }

  // --- the castle ------------------------------------------------------------------------------------

  // where things are on the castle (px, in its canvas): its floor (on the street), the great door, how wide it is
  const CASTLE = { w: 760, h: 470, floor: 468, door: { x: 300, w: 44, h: 64 }, keep: [196, 404] };

  /** A dummy, of straw on a post, a bit of old armour on it (the training grounds'). */
  function dummyArt(seed) {
    const b = new PixelBuffer(24, 52), F = 51, rng = new Utils.Random(seed + 41);
    const S = K().SAND, I = GA().IRON;
    for (let y = 14; y < F; y++) for (let x = 11; x < 13; x++) b.set(x, y, K().TIMBER[x === 11 ? 2 : 4]);
    for (let x = 4; x < 20; x++) for (let y = F - 3; y < F; y++) b.set(x, y, K().TIMBER[y === F - 3 ? 4 : 2]);
    for (let y = 18; y < 38; y++) for (let x = 5; x < 19; x++) {
      const u = (x - 5) / 14;
      if (Math.abs(u - 0.5) > 0.5 - (y > 34 ? (y - 34) * 0.08 : 0)) continue;
      b.set(x, y, shade(S, 0.4 + u * 0.35 + (rng.next() - 0.5) * 0.3, x, y));
    }
    for (let x = 2; x < 22; x++) b.set(x, 21, K().TIMBER[3]);
    for (let y = 6; y < 17; y++) for (let x = 7; x < 17; x++) if (Math.hypot(x - 11.5, y - 11.5) < 5.6) b.set(x, y, shade(S, 0.45 + (x - 7) * 0.04 + (rng.next() - 0.5) * 0.3, x, y));
    if (seed % 2) for (let y = 22; y < 32; y++) for (let x = 6; x < 18; x++) b.set(x, y, I[(x + y) % 5 === 0 ? 4 : 3]); // (a breastplate)
    else for (let y = 4; y < 10; y++) for (let x = 7; x < 17; x++) if (Math.hypot(x - 11.5, y - 9) < 5.5) b.set(x, y, I[x > 12 ? 4 : 3]); // (a helm)
    b.outline((c) => Color.darkenInt(c, 0.45));
    return b.toCanvas();
  }

  /** An archery target on its stand: rings of white, black, blue, red, gold. */
  function targetArt() {
    const b = new PixelBuffer(30, 46), F = 45;
    const rings = ramp('#f2eee4', '#2a2a30', '#3a6ac0', '#d03a32', '#f2c84a');
    for (const [x0, x1] of [[6, 4], [24, 26]]) b.line(x0, 12, x1, F, K().TIMBER[3]);
    for (let y = 3; y < 29; y++) for (let x = 2; x < 28; x++) {
      const r = Math.hypot(x - 14.5, y - 15.5);
      if (r > 12.5) continue;
      b.set(x, y, rings[clamp(4 - Math.floor(r / 2.6), 0, 4)]);
    }
    b.set(17, 13, C('#7a5a36'));
    b.set(18, 12, C('#e8e0c8'));
    b.outline((c) => Color.darkenInt(c, 0.45));
    return b.toCanvas();
  }

  /** A rack: swords, spears, or bows, each with gold on it (they've money for gold on their practice swords). */
  function rackArt(kind) {
    const b = new PixelBuffer(46, 52), F = 51, I = GA().IRON, G = GA().GOLD, Tb = K().TIMBER;
    for (const x of [4, 40]) for (let y = 8; y < F; y++) b.set(x, y, Tb[x === 4 ? 2 : 4]);
    for (const y of [10, 30]) for (let x = 2; x < 44; x++) b.set(x, y, Tb[y === 10 ? 5 : 3]);
    for (let x = 2; x < 44; x++) b.set(x, F - 1, Tb[2]);
    for (let i = 0; i < 6; i++) {
      const x = 9 + i * 6;
      if (kind === 'swords') {
        for (let y = 12; y < 40; y++) b.set(x, y, y < 16 ? G[3] : I[y % 9 === 0 ? 5 : 4]);
        b.line(x - 2, 16, x + 2, 16, G[2]);
      } else if (kind === 'spears') {
        for (let y = 2; y < F - 2; y++) b.set(x, y, y < 8 ? I[5] : Tb[4]);
        b.set(x - 1, 6, I[4]);
        b.set(x + 1, 6, I[4]);
        b.set(x, 9, G[3]);
      } else {
        for (let y = 6; y < 44; y++) {
          const t = (y - 6) / 38, bow = Math.round(Math.sin(t * Math.PI) * 3);
          b.set(x + bow, y, Tb[5]);
          b.set(x - 1, y, C('#e8e0c8'));
        }
        b.set(x + 3, 25, G[3]);
      }
    }
    b.outline((c) => Color.darkenInt(c, 0.45));
    return b.toCanvas();
  }

  /** The castle at the end of the town (CASTLE: where its door is). */
  function castleArt() {
    const b = new PixelBuffer(CASTLE.w, CASTLE.h), F = CASTLE.floor, S = GA().STONE, G = GA().GOLD, rng = new Utils.Random(808);
    const [k0, k1] = CASTLE.keep;
    // off to the right, behind a lower wall: the top of the training grounds (targets, dummies, banners on poles)
    const gx0 = 560, wallTop = F - 74;
    const blit = (canvas, x0, y0) => {
      const d = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) {
        const i = (y * canvas.width + x) * 4;
        if (d[i + 3] > 0) b.set(x0 + x, y0 + y, Color.toInt(Color.rgbToHex(d[i], d[i + 1], d[i + 2])));
      }
    };
    for (let i = 0; i < 4; i++) {
      const px = gx0 + 22 + i * 46;
      for (let y = wallTop - 70; y < wallTop; y++) b.set(px, y, K().TIMBER[3]);
      blit(K().banner(i % 2 ? 0 : 2), px - 9, wallTop - 70);
    }
    blit(targetArt(), gx0 + 40, wallTop - 30);
    blit(dummyArt(1), gx0 + 92, wallTop - 34);
    blit(targetArt(), gx0 + 140, wallTop - 32);
    blit(dummyArt(2), gx0 + 172, wallTop - 30);
    GA().masonry(b, gx0, wallTop, CASTLE.w - gx0, F - wallTop, () => 0.5, 61, 9, F);
    for (let m = gx0; m < CASTLE.w; m += 18) for (let y = wallTop - 10; y < wallTop; y++) for (let x = m + 2; x < m + 12; x++) b.set(x, y, shade(S, y === wallTop - 10 ? 0.75 : 0.55, x, y));
    // the wings, either side of the keep: stone, tall windows, battlements
    for (const [x0, x1] of [[40, k0], [k1, 560]]) {
      const top = F - 210;
      GA().masonry(b, x0, top, x1 - x0, F - top, (x) => 0.48 + ((x - x0) / (x1 - x0)) * 0.12, x0, 11, F);
      for (let m = x0; m < x1; m += 18) for (let y = top - 12; y < top; y++) for (let x = m + 2; x < m + 12; x++) b.set(x, y, shade(S, y === top - 12 ? 0.75 : 0.55, x, y));
      for (let wx = x0 + 26; wx < x1 - 16; wx += 46) {
        K().windowAt(b, wx, top + 30, 'tall', rng.chance(0.5), null, false, rng);
        K().windowAt(b, wx, top + 100, 'tall', rng.chance(0.5), null, false, rng);
      }
      for (let x = x0; x < x1; x++) for (let k = 0; k < 3; k++) b.set(x, top + 70 + k, shade(G, 0.7 - k * 0.25, x, top + 70 + k));
    }
    // the keep: taller, a balcony, a great rose window, the door
    const ktop = F - 300;
    GA().masonry(b, k0, ktop, k1 - k0, F - ktop, (x) => 0.55 + ((x - k0) / (k1 - k0)) * 0.12, 73, 11, F);
    for (let m = k0; m < k1; m += 18) for (let y = ktop - 14; y < ktop; y++) for (let x = m + 2; x < m + 12; x++) b.set(x, y, shade(S, y === ktop - 14 ? 0.78 : 0.58, x, y));
    const kc = (k0 + k1) / 2;
    for (let y = ktop + 30; y < ktop + 80; y++) for (let x = Math.round(kc - 26); x <= Math.round(kc + 26); x++) {
      const r = Math.hypot(x - kc, y - (ktop + 55));
      if (r > 25) continue;
      const a = Math.atan2(y - (ktop + 55), x - kc);
      const spoke = Math.abs(((a / TAU) * 12 + 12) % 1 - 0.5) < 0.1 || r < 5 || Math.abs(r - 15) < 1;
      b.set(x, y, r > 23 ? S[6] : spoke ? G[2] : K().LIT[(Math.floor(r) + Math.floor(a * 4)) % 2 ? 3 : 2]);
    }
    for (let x = k0 + 20; x < k1 - 20; x++) {
      for (let k = 0; k < 4; k++) b.set(x, ktop + 120 + k, k === 0 ? S[6] : k === 3 ? S[1] : S[4]);
      if ((x - k0) % 6 === 0) for (let y = ktop + 124; y < ktop + 136; y++) b.set(x, y, S[5]);
    }
    for (let x = k0 + 20; x < k1 - 20; x++) b.set(x, ktop + 136, S[2]);
    for (const wx of [k0 + 40, kc, k1 - 40]) K().windowAt(b, wx, ktop + 140, 'tall', true, null, false, rng);
    // the great door: a pointed arch, its own gold tree, steps
    const D = CASTLE.door, dx0 = D.x - D.w / 2, dy0 = F - D.h;
    for (let y = dy0 - 6; y < F; y++) for (let x = dx0 - 6; x < dx0 + D.w + 6; x++) {
      const u = x - dx0 - D.w / 2, v = y - dy0;
      const archAt = (uu, vv) => vv >= Math.abs(uu) * 1.6 - D.w * 0.3 || vv > D.w * 0.6;
      if (archAt(u, v + 6) && !archAt(u, v)) b.set(x, y, u > 0 ? S[6] : S[4]);
      if (archAt(u, v) && x >= dx0 && x < dx0 + D.w) b.set(x, y, GA().WOOD[(x - dx0) % 6 === 0 ? 1 : x - dx0 === D.w / 2 ? 0 : 3]);
    }
    for (let y = dy0 + 16; y < F - 6; y++) b.set(D.x, y, G[2]);
    for (const [ly, s] of [[dy0 + 28, 1], [dy0 + 40, 1], [dy0 + 22, 1]]) {
      GA().leaf(b, D.x - 1, ly, -1, -0.6 * s, 9, G);
      GA().leaf(b, D.x + 1, ly, 1, -0.6 * s, 9, G);
    }
    for (let k = 0; k < 3; k++) for (let x = dx0 - 10 - k * 4; x < dx0 + D.w + 10 + k * 4; x++) {
      b.set(x, F - 1 - k * 2, S[5 - k]);
      b.set(x, F - 2 - k * 2, S[6 - k]);
    }
    for (const lx of [dx0 - 14, dx0 + D.w + 8]) K().wallLamp(b, lx, F - 52, lx < D.x ? -1 : 1);
    // towers at the corners of the keep and the wings, roofs of green copper, pennants
    GA().tower(b, k0 - 30, 46, F - 330, F, 81, [F - 280, F - 200, F - 120]);
    GA().tower(b, k1 - 16, 46, F - 330, F, 83, [F - 280, F - 200, F - 120]);
    GA().tower(b, 16, 40, F - 250, F, 85, [F - 200, F - 120]);
    GA().tower(b, 536, 40, F - 250, F, 87, [F - 200, F - 120]);
    // the spire on the keep
    for (let y = ktop - 120; y < ktop - 14; y++) {
      const t = (y - (ktop - 120)) / 106, hw = 2 + 26 * Math.pow(t, 1.1);
      for (let x = Math.floor(kc - hw); x <= Math.ceil(kc + hw); x++) b.set(x, y, shade(GA().COPPER, 0.25 + ((x - (kc - hw)) / (2 * hw + 0.01)) * 0.5 - ((ktop - y) % 5 === 0 ? 0.15 : 0), x, y));
    }
    for (let y = ktop - 138; y < ktop - 118; y++) b.set(Math.round(kc), y, G[y < ktop - 130 ? 4 : 2]);
    // banners down the keep
    for (const bx of [k0 + 24, k1 - 44]) {
      const bn = K().banner(2);
      blit(bn, bx, ktop + 160);
    }
    GA().ivy(b, 60, F, 150, 26, 5, 0.8);
    GA().ivy(b, 520, F, 110, 20, 9, 0.6);
    b.outline((c) => Color.darkenInt(c, 0.45));
    return b.toCanvas();
  }

  /** The way into the market: a stone arch over the street (both legs of it behind you), a gold leaf on the keystone. */
  function archArt() {
    const w = 150, h = 190, b = new PixelBuffer(w, h), F = h - 1, S = GA().STONE;
    const leg = 22, inner = w - leg * 2;
    GA().masonry(b, 0, 40, leg, F - 40, (x) => 0.4 + (x / leg) * 0.3, 3, 10, F);
    GA().masonry(b, w - leg, 40, leg, F - 40, (x) => 0.45 + ((x - (w - leg)) / leg) * 0.3, 5, 10, F);
    // the arch: voussoirs round from leg to leg
    const cx = w / 2, cy = 84, R0 = inner / 2, R1 = w / 2;
    for (let y = 0; y < cy + 1; y++) for (let x = 0; x < w; x++) {
      const r = Math.hypot(x - cx, (y - cy) * 1.15);
      if (r < R0 || r > R1) continue;
      const a = Math.atan2(cy - y, x - cx), stone = Math.floor((a / Math.PI) * 13);
      let l = 0.45 + ((x - cx) / w) * 0.3 + (Utils.hash2(stone, 9) - 0.5) * 0.12;
      if (Math.abs(((a / Math.PI) * 13) % 1) < 0.08 || r > R1 - 1) l -= 0.3;
      b.set(x, y, shade(S, l, x, y));
    }
    for (let y = 0; y < 12; y++) for (let x = Math.round(cx - 8); x <= Math.round(cx + 8); x++) b.set(x, y + 4, S[y === 0 ? 6 : x > cx + 4 ? 5 : 4]);
    GA().leaf(b, cx, 18, 0, -1, 16, GA().GOLD, 0.36);
    for (let x = 0; x < w; x++) for (const [y, k] of [[cy + 1, 6], [cy + 2, 3]]) if (x < leg + 2 || x > w - leg - 3) b.set(x, y, S[k]);
    GA().ivy(b, 10, F, 120, 10, 41, 0.8);
    GA().ivy(b, w - 10, F, 80, 10, 43, 0.5);
    // bunting across under it
    const bt = K().bunting(inner + 8);
    const d = bt.getContext('2d').getImageData(0, 0, bt.width, bt.height).data;
    for (let y = 0; y < bt.height; y++) for (let x = 0; x < bt.width; x++) {
      const i = (y * bt.width + x) * 4;
      if (d[i + 3] > 0) b.set(leg - 4 + x, cy + 8 + y, Color.toInt(Color.rgbToHex(d[i], d[i + 1], d[i + 2])));
    }
    b.outline((c) => Color.darkenInt(c, 0.45));
    return b.toCanvas();
  }

  // --- indoors -----------------------------------------------------------------------------------------

  // the hall: its floor, the doors (in from the district at the left, out to the training grounds at the right)
  const HALL = { w: 960, floor: 300, inDoor: 70, outDoor: 900 };

  /** The castle's hall. */
  function hallArt() {
    const b = new PixelBuffer(HALL.w, H), F = HALL.floor, S = MARBLE, G = GA().GOLD, rng = new Utils.Random(5150);
    for (let y = 0; y < F; y++) for (let x = 0; x < HALL.w; x++) b.set(x, y, shade(STONEWARM, 0.35 + (y / F) * 0.2 + (FA().noise2(x * 0.05, y * 0.05, 3) - 0.5) * 0.08, x, y));
    GA().masonry(b, 0, 30, HALL.w, F - 30, () => 0.62, 909, 14, F);
    // tall windows between the pillars: the light through them
    for (let wx = 140; wx < HALL.w - 100; wx += 160) {
      for (let y = 40; y < 200; y++) for (let x = wx - 18; x <= wx + 18; x++) {
        const u = x - wx, v = y - 40;
        if (v < 18 - Math.sqrt(Math.max(0, 324 - u * u))) continue;
        const edge = Math.abs(u) > 15 || v < 21 - Math.sqrt(Math.max(0, 324 - u * u));
        b.set(x, y, edge ? S[5] : K().LIT[(Math.abs(u) % 7 === 0 || (v - 20) % 22 === 0) ? 1 : v < 60 ? 4 : 3]);
      }
    }
    // pillars: white marble, gold at the top and the foot
    for (let px = 60; px < HALL.w; px += 160) {
      for (let y = 30; y < F; y++) for (let x = px - 12; x <= px + 12; x++) {
        const u = (x - px + 12.5) / 25;
        let l = GA().roundLit(u) * 0.9 + 0.08;
        if (y < 46 || y > F - 16) l += 0.05;
        if ((x - px + 30) % 6 === 0 && y > 46 && y < F - 16) l -= 0.12; // (fluting)
        b.set(x, y, y < 46 || y > F - 16 ? shade(G, l, x, y) : shade(S, l, x, y));
      }
    }
    // banners between them
    for (let bx = 140; bx < HALL.w - 100; bx += 160) {
      for (let y = 206; y < 270; y++) for (let x = bx - 10; x <= bx + 10; x++) {
        if (y > 260 && Math.abs(x - bx) < (y - 260) * 1.1) continue;
        b.set(x, y, CARPET[x === bx - 10 ? 0 : x > bx + 6 ? 3 : 2]);
      }
      GA().leaf(b, bx, 244, 0, -1, 14, G, 0.4);
      for (let y = 206; y < 262; y++) {
        b.set(bx - 9, y, G[2]);
        b.set(bx + 9, y, G[2]);
      }
    }
    // the floor: marble in squares, light and dark, running off toward you; the carpet down the middle of it
    for (let y = F; y < H; y++) for (let x = 0; x < HALL.w; x++) {
      const v = (y - F) / (H - F), sx = Math.floor((x - HALL.w / 2) / (22 * (1 + v * 0.7))), sy = Math.floor(Math.pow(v, 0.8) * 6);
      let l = (sx + sy) % 2 ? 0.75 : 0.4;
      l -= v * 0.15;
      if (y > F + 10 && y < F + 34) l = -1; // (the carpet)
      if (l < 0) b.set(x, y, y === F + 11 || y === F + 33 ? G[2] : shade(CARPET, 0.5 - (y - F - 10) * 0.015, x, y));
      else b.set(x, y, shade(S, l + (FA().noise2(x * 0.1, y * 0.2, 5) - 0.5) * 0.12, x, y));
    }
    for (let x = 0; x < HALL.w; x++) b.set(x, F, S[5]);
    // the doors: in at the left, the big one out to the training grounds at the right
    for (const [dx, big] of [[HALL.inDoor, false], [HALL.outDoor, true]]) {
      const dw = big ? 44 : 30, dh = big ? 74 : 56;
      for (let y = F - dh - 6; y < F; y++) for (let x = dx - dw / 2 - 6; x <= dx + dw / 2 + 6; x++) {
        const u = x - dx, v = y - (F - dh);
        const arch = (uu, vv) => vv >= dw / 2 - Math.sqrt(Math.max(0, (dw / 2) ** 2 - uu * uu));
        if (arch(u, v + 6) && Math.abs(u) <= dw / 2 + 6 && !(arch(u, v) && Math.abs(u) <= dw / 2)) b.set(x, y, u > 0 ? S[5] : S[3]);
        else if (arch(u, v) && Math.abs(u) <= dw / 2) b.set(x, y, GA().WOOD[Math.abs(u) < 1 ? 0 : (x - dx + 60) % 7 === 0 ? 1 : 3 + (u > 0 ? 1 : 0)]);
      }
      if (big) for (let y = F - 40; y < F - 6; y++) b.set(dx, y, G[2]);
    }
    // chandeliers
    for (let cx = 220; cx < HALL.w - 100; cx += 320) {
      for (let y = 0; y < 60; y++) b.set(cx, y, GA().IRON[2]);
      for (let x = cx - 22; x <= cx + 22; x++) {
        b.set(x, 62 + Math.round(Math.abs(x - cx) * 0.18), G[3]);
        b.set(x, 63 + Math.round(Math.abs(x - cx) * 0.18), G[1]);
      }
      for (let k = -2; k <= 2; k++) {
        const x = cx + k * 10, y = 60 + Math.round(Math.abs(k * 10) * 0.18);
        b.rect(x - 1, y - 6, 2, 6, C('#f4ecd8'));
        b.set(x, y - 8, K().LIT[4]);
        b.set(x, y - 7, K().LIT[3]);
      }
    }
    return b.toCanvas();
  }

  // the training grounds: the floor, the door in from the hall (left), the gate out (right)
  const GROUNDS = { w: 1440, floor: 300, door: 60, gate: 1350 };

  function groundsArt() {
    const b = new PixelBuffer(GROUNDS.w, H), F = GROUNDS.floor, S = GA().STONE, G = GA().GOLD, rng = new Utils.Random(6060);
    // up above: the leaves, the light (it's out in the open, under the trees)
    const sky = FA().light(W, 200);
    const d0 = sky.getContext('2d').getImageData(0, 0, W, 200).data;
    for (let y = 0; y < 200; y++) for (let x = 0; x < GROUNDS.w; x++) {
      const i = (y * W + (x % W)) * 4;
      b.set(x, y, Color.toInt(Color.rgbToHex(d0[i], d0[i + 1], d0[i + 2])));
    }
    // the castle wall along the back: an arcade along it, banners between its arches
    const wt = 100;
    GA().masonry(b, 0, wt, GROUNDS.w, F - wt, () => 0.55, 707, 12, F);
    for (let m = 0; m < GROUNDS.w; m += 20) for (let y = wt - 12; y < wt; y++) for (let x = m + 2; x < m + 13; x++) b.set(x, y, shade(S, y === wt - 12 ? 0.78 : 0.58, x, y));
    for (let ax = 180; ax < GROUNDS.w - 160; ax += 120) {
      for (let y = 150; y < F - 12; y++) for (let x = ax - 30; x <= ax + 30; x++) {
        const u = x - ax, v = y - 150;
        if (v < 30 - Math.sqrt(Math.max(0, 900 - u * u))) continue;
        const edge = Math.abs(u) > 26 || v < 34 - Math.sqrt(Math.max(0, 900 - u * u));
        b.set(x, y, edge ? S[u > 0 ? 6 : 4] : shade(STONEWARM, 0.12 + (v / 140) * 0.1, x, y));
      }
      const bn = K().banner(((ax / 120) | 0) % 2 ? 2 : 3);
      const d = bn.getContext('2d').getImageData(0, 0, bn.width, bn.height).data;
      for (let y = 0; y < bn.height; y++) for (let x = 0; x < bn.width; x++) {
        const i = (y * bn.width + x) * 4;
        if (d[i + 3] > 0) b.set(ax + 50 + x, 118 + y, Color.toInt(Color.rgbToHex(d[i], d[i + 1], d[i + 2])));
      }
    }
    // the sand
    for (let y = F; y < H; y++) for (let x = 0; x < GROUNDS.w; x++) {
      const v = (y - F) / (H - F);
      b.set(x, y, shade(K().SAND, 0.62 - v * 0.2 + (FA().noise2(x * 0.08, y * 0.3, 4) - 0.5) * 0.25 + (rng.next() - 0.5) * 0.1, x, y));
    }
    for (let x = 0; x < GROUNDS.w; x++) b.set(x, F, K().SAND[1]);
    // a ring marked out in the sand, in the middle
    for (let x = 520; x < 860; x++) {
      const t = (x - 520) / 340, y = Math.round(F + 22 + Math.sin(t * Math.PI) * 18);
      b.set(x, y, K().SAND[4]);
      b.set(x, 2 * (F + 22) - y + 8, K().SAND[1]);
    }
    // the door in from the hall (left)
    const dx = GROUNDS.door;
    for (let y = F - 80; y < F; y++) for (let x = dx - 28; x <= dx + 28; x++) {
      const u = x - dx, v = y - (F - 74);
      if (v < 22 - Math.sqrt(Math.max(0, 484 - u * u)) - 6) continue;
      b.set(x, y, Math.abs(u) > 22 || v < 22 - Math.sqrt(Math.max(0, 484 - u * u)) ? S[u > 0 ? 6 : 4] : C('#0e0b0a'));
    }
    // the outer wall at the right end (the gate's drawn on its own: backGate)
    GA().masonry(b, GROUNDS.gate + 40, 60, GROUNDS.w - GROUNDS.gate - 40, F - 60, () => 0.5, 717, 12, F);
    GA().masonry(b, GROUNDS.gate - 70, 140, 30, F - 140, () => 0.5, 719, 12, F);
    for (let y = 60; y < F; y++) b.set(GROUNDS.gate + 40, y, S[1]);
    // through where the gate is: the forest
    for (let y = 140; y < F; y++) for (let x = GROUNDS.gate - 40; x < GROUNDS.gate + 40; x++) b.set(x, y, shade(FA().LEAF.map(C), 0.3 + (y / F) * 0.3 + (FA().noise2(x * 0.2, y * 0.2, 9) - 0.5) * 0.5, x, y));
    return b.toCanvas();
  }

  /** The gate out of the training grounds: iron bars, leaves on spikes along the top, gold on it; in a stone arch. */
  function backGateArt() {
    const w = 84, h = 76, b = new PixelBuffer(w, h), F = h - 1, I = GA().IRON, G = GA().GOLD;
    for (let x = 4; x < w - 4; x += 8) {
      for (let y = 14; y < F; y++) b.set(x, y, I[x % 16 === 4 ? 3 : 2]);
      for (let y = 14; y < F; y++) b.set(x + 1, y, I[4]);
      GA().leaf(b, x + 0.5, 14, 0, -1, 8, G, 0.36);
    }
    for (const y of [22, 50, F - 4]) for (let x = 2; x < w - 2; x++) {
      b.set(x, y, I[4]);
      b.set(x, y + 1, I[2]);
    }
    // a curl of gold in the middle
    GA().curve(b, [[w / 2 - 12, 40], [w / 2 - 4, 32], [w / 2, 38], [w / 2 + 4, 32], [w / 2 + 12, 40]], G[3], 1);
    GA().leaf(b, w / 2, 46, 0, -1, 9, G, 0.4);
    b.outline((c) => Color.darkenInt(c, 0.45));
    return b.toCanvas();
  }

  /** A stand of benches (the training grounds': for watching). */
  function standArt() {
    const b = new PixelBuffer(90, 40), F = 39, Tb = K().TIMBER;
    for (let k = 0; k < 3; k++) for (let x = k * 10; x < 90 - k * 4; x++) for (let y = F - 12 - k * 12; y < F - k * 12; y++) b.set(x, y, Tb[y === F - 12 - k * 12 ? 5 : (x % 18 === 0) ? 1 : 3]);
    b.outline((c) => Color.darkenInt(c, 0.45));
    return b.toCanvas();
  }

  /** A piece of a door, broken (n: which). */
  function bitArt(n) {
    const rng = new Utils.Random(n + 9001), w = rng.int(4, 9), h = rng.int(10, 24), b = new PixelBuffer(w + 2, h + 2);
    for (let y = 1; y < h + 1; y++) for (let x = 1; x < w + 1; x++) if (!(y === 1 && x > w - 2) && !(y === h && x < 3)) b.set(x, y, GA().WOOD[x === 1 ? 2 : x === w ? 5 : 4]);
    b.outline((c) => Color.darkenInt(c, 0.45));
    return b.toCanvas();
  }

  // --- the view from the top of the gate ---------------------------------------------------------------

  /** The kingdom from the top of the gate (W x H). */
  function panoramaArt() {
    const b = new PixelBuffer(W, H), rng = new Utils.Random(1234);
    const blitTint = (canvas, x0, y0, k, sx = 0, sw = canvas.width) => {
      const d = canvas.getContext('2d').getImageData(sx, 0, sw, canvas.height).data, seen = new Map(); // (a few dozen colours, over and over)
      for (let y = 0; y < canvas.height; y++) for (let x = 0; x < sw; x++) {
        const i = (y * sw + x) * 4;
        if (d[i + 3] === 0) continue;
        const rgb = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
        let c = seen.get(rgb);
        if (c === undefined) {
          const hex = Color.rgbToHex(d[i], d[i + 1], d[i + 2]);
          seen.set(rgb, (c = C(k > 0 ? Color.mix(hex, HAZE, k) : hex)));
        }
        b.set(x0 + x, y0 + y, c);
      }
    };
    // the light, the great trees going up through the city into their leaves
    blitTint(FA().light(W, H), 0, 0, 0);
    blitTint(FA().trunks({ h: 300, base: 280, seed: 44, w: [22, 40], gap: [120, 260], haze: 0.5, glare: 0.7, branches: 0.5, under: 8, fill: '#9acb78' }) /* (under: never 0 - its undergrowth would never end) */, 0, 0, 0, 0, W);
    blitTint(FA().canopy({ h: 90, seed: 17, haze: 0.3, holes: 0.3, size: 20, sky: 60 }), 0, 0, 0, 0, W);
    // the city: far, then nearer, then the rooftops right under you
    const { heights: old, skyline: towers, castle: keep } = NT.KingdomViews; // (the street's own: made the once)
    blitTint(old(150), 0, 52, 0.12, 250, W);
    blitTint(towers(170), 0, 70, 0.15, 300, W);
    const castle = keep();
    // (the castle, far off: every other pixel of it, hazed - a smaller one)
    const cw = castle.width, ch = castle.height, cd = castle.getContext('2d').getImageData(0, 0, cw, ch).data;
    for (let y = 0; y < ch; y += 2) for (let x = 0; x < cw; x += 2) {
      const i = (y * cw + x) * 4;
      if (cd[i + 3] === 0) continue;
      b.set(300 + x / 2, 70 + y / 2, C(Color.mix(Color.rgbToHex(cd[i], cd[i + 1], cd[i + 2]), HAZE, 0.3)));
    }
    blitTint(roofs(110, 3), 0, 190, 0.18, 0, W);
    blitTint(roofs(130, 5), 0, 214, 0.05, 200, W);
    // the market, a splash of awnings
    for (let i = 0; i < 9; i++) {
      const s = K().stall(K().STALLS[i % 6]), x = 120 + i * 38 + rng.int(-6, 6);
      blitTint(s, x, 268 + (i % 2) * 6, 0, 0, s.width);
    }
    blitTint(roofs(90, 9), 0, 290, 0, 400, W);
    // smoke from chimneys
    for (let i = 0; i < 6; i++) {
      const x = rng.int(40, W - 40), y = rng.int(200, 250);
      for (let k = 0; k < 30; k++) b.set(Math.round(x + Math.sin(k * 0.3) * 2 + k * 0.3), y - k, C(Color.mix('#c8ccc0', HAZE, k / 30)));
    }
    // light coming down
    return b.toCanvas();
  }

  /** The top of the gate, along the bottom of the view from up there: its rail, its gold leaves on their spikes. */
  function railArt() {
    const b = new PixelBuffer(W, 80), I = GA().IRON, G = GA().GOLD;
    for (let x = 0; x < W; x++) for (let y = 48; y < 80; y++) b.set(x, y, y === 48 ? I[4] : y === 49 ? G[3] : y === 50 ? G[1] : y > 76 ? I[0] : I[2 + (PixelBuffer.bayer(x, y) > 0.7 ? 1 : 0)]);
    for (let x = 14; x < W; x += 13) GA().stud(b, x, 62);
    for (let x = 10; x < W; x += 36) {
      for (let y = 22; y < 48; y++) {
        b.set(x, y, I[2]);
        b.set(x + 1, y, I[4]);
        b.set(x + 2, y, I[3]);
      }
      GA().leaf(b, x + 1, 22, 0, -1, 16, G, 0.34);
    }
    b.outline((c) => Color.darkenInt(c, 0.45));
    return b.toCanvas();
  }

  NT.KingdomViews = {
    CASTLE, HALL, GROUNDS, MARBLE, CARPET,
    heights: (h) => kept('heights' + h, () => heights(h)),
    skyline: (h) => kept('skyline' + h, () => skyline(h)),
    roofs: (h, s) => kept('roofs' + h + '.' + s, () => roofs(h, s)),
    castle: () => kept('castle', castleArt),
    arch: () => kept('arch', archArt),
    hall: () => kept('hall', hallArt),
    grounds: () => kept('grounds', groundsArt),
    backGate: () => kept('backGate', backGateArt),
    dummy: (s) => kept('dummy' + s, () => dummyArt(s)),
    target: () => kept('target', targetArt),
    rack: (k) => kept('rack' + k, () => rackArt(k)),
    stand: () => kept('stand', standArt),
    bit: (n) => kept('bit' + (n % 8), () => bitArt(n % 8)),
    panorama: () => kept('panorama', panoramaArt),
    rail: () => kept('rail', railArt),
  };
})(window.NT);
