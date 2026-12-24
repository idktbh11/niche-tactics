/*
 * The frostlands' cave, drawn in code (the level: js/game/play/cave.js; what happens in it: js/game/states/cave-state.js).
 *
 *   the cave     chunk(n): a CHUNK-wide piece of it, all of a piece with the next - the rock overhead with icicles off
 *                it, the back wall (dark glacier ice with rock in it, crystals at its foot, a tunnel going off into the
 *                dark here and there, a frozen waterfall), the floor (packed ice; snow blown in, near the mouth). The
 *                mouth's at the left end (outside(), the blizzard, shows through it); the roof goes up high over the
 *                goblins' ring (CHAMBER); at the right end there's a wall of ice (END).
 *   lit          torch() (an iron sconce on the wall), pole() (a torch on a pole stuck in the ground), brazier() (the
 *                ring's), flame(size, frame) - all blue: goblin fire
 *   in front     front(kind, seed): stalagmites and icicles right by the camera, nearly black
 *   the ring     ringFloor() (the circle trampled into the snow), banner(seed)
 *   the camp     tent(seed, open), campfire(), crate(seed), barrel(), drum(), rack(), bones(), totem()
 *   the tent     tentInside() (the whole view, inside the open one), chest(state: 'shut' | 'open' | 'empty')
 *   the cell     cell() (cut into the back wall, barred), cellDoor(), cellDoorDown() (fallen in), padlock(), and what's
 *                left of it when it goes (lockBody(), shackle())
 *   held         NT.Characters.ITEMS: the winter coat folded up (coatFolded), held open (coatOpen), swung round your
 *                back (coatSwing); the padlock, wrenched off (lockHeld)
 *
 * The light's done afterwards (the level multiplies its light over all of it): everything here's painted as if it
 * were lit, and goes dark where nothing lights it. Everything is cached by its arguments.
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer, Utils } = NT;
  const C = (h) => Color.toInt(h);
  const { clamp, hash2 } = Utils;
  const bayer = PixelBuffer.bayer;
  const H = NT.Config.height;

  const FLOOR = 282; // the walking line
  const CHUNK = 512; // the cave's painted a piece this wide at a time
  const END = 3840; // the wall of ice at the back of it
  const CHAMBER = { x0: 1880, x1: 2520 }; // where the roof goes up high (the goblins' ring)
  const MOUTH = { top: 96, foot: 86, crown: 40 }; // the way out: open under the overhang, its edge from `crown` (up top) out to `foot` (on the floor)

  const ICE = NT.FrostArt.ICE, SNOW = NT.FrostArt.SNOW;
  const DEEP = ['#0a1224', '#101d38', '#182a4e', '#213a66', '#2d4e82', '#3f68a2']; // glacier ice, in the dark
  const ROCK = ['#0c1018', '#161c28', '#222a3a', '#30394e', '#434e68', '#5a6884'];
  const GROUND = ['#121f38', '#1a2c4c', '#243c62', '#30507c', '#416a98', '#5c88b4']; // packed ice, underfoot
  const VOID = ['#010205', '#03070f', '#07101e', '#0d1a30', '#14253f']; // going off into the dark
  const WOOD = ['#1e1416', '#322226', '#4a342e', '#664a3a', '#86644a', '#a47e5c'];
  const HIDE = ['#33251f', '#4e3a2c', '#6e533c', '#906e4e', '#b48e64', '#d0ac80'];
  const BONE = ['#5e584c', '#8c8270', '#b8ae98', '#dcd4be', '#f2ecdc'];
  const IRON = ['#0e1016', '#1c2029', '#303644', '#4a5264', '#6e788e', '#9aa4ba', '#c8d0e0'];
  const FIRE = ['#1a3488', '#2a5ed0', '#4592ff', '#86ccff', '#d0f2ff', '#ffffff'];
  const FUR = ['#5e5446', '#8c806c', '#bcb09a', '#e2d8c2', '#f6f0e2'];
  // the winter coat (NT.Characters.COAT is its shell and fur)
  const COAT = { d2: '#5a3e10', d: '#8a6418', m: '#c8942e', l: '#e2b450', f: '#f2ead8', F: '#c8bca4' };

  const smooth = (t) => {
    const u = clamp(t, 0, 1);
    return u * u * (3 - 2 * u);
  };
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
    const at = (a, b) => hash2(a + seed * 57, b + seed * 131);
    return (at(xi, yi) * (1 - u) + at(xi + 1, yi) * u) * (1 - v) + (at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u) * v;
  }
  const ints = (ramp) => ramp.map(C);

  // --- the shape of it ------------------------------------------------------------------------------

  /** Where the roof comes down to over x (higher in the chamber). */
  function ceilAt(x) {
    const up = smooth((x - CHAMBER.x0) / 180) * (1 - smooth((x - (CHAMBER.x1 - 180)) / 180));
    const n = noise2(x * 0.018, 0.5, 21) * 12 + noise2(x * 0.07, 3.5, 22) * 5;
    return Math.round(56 + n - up * 34);
  }

  /** The mouth: the edge of the way out at row y (left of it, it's open to the storm). */
  function mouthEdge(y) {
    const u = clamp((FLOOR - y) / (FLOOR - MOUTH.top), 0, 1);
    return MOUTH.crown + (MOUTH.foot - MOUTH.crown) * Math.sqrt(Math.max(0, 1 - u * u)) + 3 * Math.sin(y * 0.13) + 2 * Math.sin(y * 0.41);
  }
  const inMouth = (x, y) => y >= MOUTH.top && y < FLOOR && x < mouthEdge(y);
  /** How much snow's blown in, at x (lots at the mouth, none a way in). */
  const snowIn = (x) => 1 - smooth((x - 50) / 400);

  // what's along the back wall: tunnels off into the dark, frozen waterfalls
  const TUNNELS = [{ x: 650, w: 40, h: 58 }, { x: 1386, w: 46, h: 64 }];
  const FALLS = [{ x: 1196, w: 30 }, { x: 3392, w: 22 }];
  // (where nothing's painted at the foot of the wall: the ring, the camp's tents, the cell - they're drawn there)
  const BUSY = [[CHAMBER.x0 + 60, CHAMBER.x1 - 60], [2640, 3240], [3540, 3660]];
  const busy = (x) => BUSY.some(([a, b]) => x > a && x < b) || TUNNELS.some((t) => Math.abs(x - t.x) < t.w) || FALLS.some((f) => Math.abs(x - f.x) < f.w);

  // --- the cave, a piece at a time -----------------------------------------------------------------

  /** A CHUNK-wide piece of the cave (n: which), the whole height of the view. */
  function chunk(n) {
    const x0 = n * CHUNK, buf = new PixelBuffer(CHUNK, H), D = buf.data;
    const deep = ints(DEEP), rock = ints(ROCK), ice = ints(ICE), snow = ints(SNOW), ground = ints(GROUND), dark = ints(VOID);
    for (let lx = 0; lx < CHUNK; lx++) {
      const x = x0 + lx, ceil = ceilAt(x), mk = snowIn(x);
      const back = x - (END - 26); // (past this, the wall of ice at the end)
      const hollow = smooth((x - CHAMBER.x0) / 140) * (1 - smooth((x - CHAMBER.x1 + 140) / 140)); // (the chamber's further back: darker)
      for (let y = 0; y < H; y++) {
        let c;
        if (y >= FLOOR) {
          // the floor: its edge catching the light, then packed ice and grit (or snow blown in) coming toward you
          const t = (y - FLOOR) / (H - FLOOR);
          if (y === FLOOR) c = mk > 0.45 ? snow[5] : ice[4];
          else if (y === FLOOR + 1) c = mk > 0.45 ? snow[4] : ice[3];
          else {
            const L = 0.62 - t * 0.34 + (noise2(x * 0.035, y * 0.22, 13) - 0.5) * 0.22;
            const sn = mk * 1.15 + (noise2(x * 0.02, y * 0.12, 17) - 0.5) * 0.5;
            c = sn > 0.5 ? shadeAt(snow, L + 0.1, x, y) : shadeAt(ground, L, x, y);
          }
        } else if (back > 0) {
          // the end of it: a wall of ice, its face catching the light from the left
          const L = 0.66 - back * 0.012 + (noise2(x * 0.08, y * 0.03, 31) - 0.5) * 0.3 - (y < ceil + 8 ? 0.2 : 0);
          c = back < 2 ? ice[5] : shadeAt(ice, L, x, y);
        } else if (inMouth(x, y)) {
          continue; // (the way out: the storm shows through)
        } else if (y < ceil || (x < MOUTH.foot + 8 && y < MOUTH.top)) {
          // the rock overhead (and over the mouth, the overhang); its edge rimmed with ice
          const edge = x < MOUTH.foot + 8 ? Math.max(ceil, MOUTH.top) : ceil;
          const d = edge - y;
          let L = 0.16 + noise2(x * 0.02, y * 0.03, 5) * 0.22;
          if (d <= 3) L += 0.22;
          c = d <= 1 ? ice[3] : shadeAt(rock, L, x, y);
          if (x < MOUTH.foot + 8 && y >= MOUTH.top - 2 && inMouth(x, y + 2)) c = y >= MOUTH.top - 1 ? ice[5] : ice[3]; // (the overhang's lip)
        } else {
          // the back wall: dark glacier ice in bands, rock in it here and there
          const n1 = noise2(x * 0.011, y * 0.018, 3), n2 = noise2(x * 0.05, y * 0.045, 7);
          const strata = Math.sin((y + n1 * 26) * 0.16) * 0.5 + 0.5;
          let L = 0.3 + n1 * 0.24 + strata * 0.1 + (n2 - 0.5) * 0.14 - hollow * 0.12;
          const under = y - ceil, foot = FLOOR - y;
          if (under < 7) L -= (7 - under) * 0.04; // (in the shadow of the roof)
          if (foot < 12) L -= (12 - foot) * 0.022; // (and down at its foot)
          const isRock = noise2(x * 0.008 + 40, y * 0.012, 11) > 0.66;
          c = shadeAt(isRock ? rock : deep, isRock ? L + 0.06 : L, x, y);
          if (hash2(x, y) > 0.9965) c = ice[4]; // (frost, glinting)
          // the mouth's edge: the ice of it rimmed with light
          if (x < MOUTH.foot + 10) {
            if (inMouth(x - 1, y)) c = ice[5];
            else if (inMouth(x - 2, y) || inMouth(x - 3, y)) c = ice[3];
            else if (inMouth(x - 5, y)) c = ice[2];
          }
        }
        D[y * CHUNK + lx] = c;
      }
    }
    const px = (x) => x - x0; // (a world x, in this piece)
    const mine = (a, b) => b >= x0 - 2 && a <= x0 + CHUNK + 2;
    // tunnels going off into the dark, and frozen waterfalls
    for (const T of TUNNELS) if (mine(T.x - T.w, T.x + T.w)) paintTunnel(buf, px(T.x), T, dark, ice, ground);
    for (const F of FALLS) if (mine(F.x - F.w, F.x + F.w)) paintFall(buf, px(F.x), F, ice);
    // rock in the wall, and cracks in it
    for (let s = Math.floor((x0 - 160) / 130); s <= Math.floor((x0 + CHUNK + 160) / 130); s++) {
      if (hash2(s, 61) > 0.62) continue;
      const cx = s * 130 + Math.round(hash2(s, 62) * 110), r = 5 + Math.round(hash2(s, 63) * 10);
      const cy = Math.round(ceilAt(cx) + 24 + hash2(s, 64) * (FLOOR - ceilAt(cx) - 60));
      if (cx > END - 40 || cx < MOUTH.foot + 30 || !mine(cx - r, cx + r)) continue;
      paintRock(buf, px(cx), cy, r, Math.round(r * (0.5 + hash2(s, 65) * 0.3)), ints(ROCK), deep);
    }
    for (let s = Math.floor(x0 / 90); s <= Math.floor((x0 + CHUNK) / 90); s++) {
      if (hash2(s, 71) > 0.4) continue;
      let x = s * 90 + Math.round(hash2(s, 72) * 80), y = ceilAt(x) + 6 + Math.round(hash2(s, 73) * 60);
      if (x > END - 40 || x < MOUTH.foot + 20) continue;
      for (let k = 0, n = 18 + Math.round(hash2(s, 74) * 50); k < n && y < FLOOR - 2; k++) {
        if (x >= x0 && x < x0 + CHUNK && D[y * CHUNK + px(x)]) D[y * CHUNK + px(x)] = deep[0];
        y++;
        x += hash2(s, k) < 0.3 ? -1 : hash2(s, k) > 0.7 ? 1 : 0;
      }
    }
    // crystals growing up out of the floor at the foot of the wall
    for (let s = Math.floor((x0 - 60) / 210); s <= Math.floor((x0 + CHUNK + 60) / 210); s++) {
      if (hash2(s, 81) > 0.55) continue;
      const cx = s * 210 + 30 + Math.round(hash2(s, 82) * 150);
      if (cx < 150 || cx > END - 60 || busy(cx) || !mine(cx - 20, cx + 20)) continue;
      const seed = s * 7 + 3;
      paintCrystals(buf, px(cx), seed, ice);
    }
    // icicles off the edge of the roof (longer in the chamber)
    for (let lx = 0; lx < CHUNK; lx++) {
      const x = x0 + lx;
      if (x < MOUTH.foot + 6 || x > END - 24 || hash2(x, 41) > 0.15) continue;
      const ceil = ceilAt(x), deepK = CHAMBER.x0 < x && x < CHAMBER.x1 ? 1.6 : 1;
      const len = Math.round((2 + Math.pow(hash2(x, 42), 2) * 18) * deepK);
      for (let k = 0; k < len; k++) D[(ceil + k) * CHUNK + lx] = k === 0 ? ice[5] : k === len - 1 ? ice[3] : ice[4];
      if (len > 9 && lx + 1 < CHUNK) for (let k = 0; k < 3; k++) D[(ceil + k) * CHUNK + lx + 1] = ice[3];
    }
    // ...and off the overhang over the mouth
    for (let x = x0; x < Math.min(x0 + CHUNK, MOUTH.foot); x++) {
      if (hash2(x, 43) > 0.38) continue;
      let top = MOUTH.top;
      while (top < FLOOR - 40 && !inMouth(x, top)) top++;
      const len = 2 + Math.round(Math.pow(hash2(x, 44), 1.5) * 12);
      for (let k = 0; k < len; k++) buf.set(px(x), top + k, k === len - 1 ? ice[3] : ice[4]);
    }
    // the floor: cracks running toward you, frozen puddles, grit; snow drifted against the wall, near the mouth
    const floorBits = new Utils.Random(4100 + n);
    for (let i = 0; i < 9; i++) {
      let x = floorBits.int(0, CHUNK), y = FLOOR + floorBits.int(3, 14);
      const dx = floorBits.pick([-1, 1]) * floorBits.range(0.2, 0.7);
      for (let k = 0, len = floorBits.int(10, 40); k < len && y < H; k++, y++) {
        x += dx + floorBits.range(-0.4, 0.4);
        buf.set(Math.round(x), y, ground[0]);
        buf.set(Math.round(x) + 1, y, ground[4]);
      }
    }
    for (let i = 0; i < 4; i++) {
      const cx = floorBits.int(10, CHUNK - 10), cy = FLOOR + floorBits.int(10, 60), rx = floorBits.int(8, 26), ry = Math.max(2, Math.round(rx / 7));
      if (snowIn(x0 + cx) > 0.4) continue;
      buf.ellipse(cx, cy, rx, ry, ice[2]);
      buf.hline(cx - rx + 3, cx + Math.round(rx * 0.3), cy - ry + 1, ice[4]);
      buf.set(cx + Math.round(rx * 0.45), cy - ry + 1, ice[5]);
    }
    for (let i = 0; i < 40; i++) {
      const x = floorBits.int(0, CHUNK), y = FLOOR + 3 + Math.floor(Math.pow(floorBits.next(), 1.6) * 70);
      buf.set(x, y, ground[floorBits.pick([0, 1])]);
      if (floorBits.chance(0.3)) buf.set(x, y - 1, ground[5]);
    }
    for (let lx = 0; lx < CHUNK; lx++) {
      const x = x0 + lx, mk = snowIn(x);
      if (mk <= 0.05 || x > END - 30) continue;
      const h = Math.round(mk * (3 + 4 * noise2(x * 0.05, 1.5, 51)));
      for (let k = 1; k <= h; k++) if (!inMouth(x, FLOOR - k) || x > 20) buf.set(lx, FLOOR - k, k === h ? snow[5] : snow[4]);
    }
    return buf.toCanvas();
  }

  /** A tunnel off into the dark: an arch in the wall, black at the back of it. */
  function paintTunnel(buf, cx, T, dark, ice, ground) {
    const rx = T.w / 2, top = FLOOR - T.h;
    const half = (y) => {
      const d = y - top;
      return d < rx ? rx * Math.sqrt(Math.max(0, 1 - Math.pow((rx - d) / rx, 2))) : rx + (d - rx) * 0.05;
    };
    for (let y = top; y < FLOOR; y++) {
      const hw = half(y);
      for (let x = Math.floor(cx - hw - 2); x <= Math.ceil(cx + hw + 2); x++) {
        const e = hw - Math.abs(x + 0.5 - cx);
        if (e < -2) continue;
        if (e < 0) {
          buf.set(x, y, e < -1 ? ice[1] : ice[3]); // the rim
          continue;
        }
        const f = (y - (FLOOR - 8)) / 8; // (its floor, going in)
        let L = clamp(1 - Math.min(e, y - top) / 9, 0, 1) * 0.9;
        if (f > 0) L = Math.max(L, f * 0.5);
        buf.set(x, y, f > 0 && L > 0.3 ? shadeAt([dark[2], ground[0], ground[1]], L, x, y) : shadeAt(dark, L, x, y));
      }
    }
  }

  /** A waterfall that froze where it fell: long streaks of pale ice from the roof to the floor, heaped up at the bottom. */
  function paintFall(buf, cx, F, ice) {
    const top = ceilAt(F.x) - 2; // (it runs up into the roof)
    for (let y = Math.max(0, top - 6); y < FLOOR; y++) {
      const heap = Math.max(0, y - (FLOOR - 16)) / 16;
      const hw = F.w / 2 + 2 * Math.sin(y * 0.07) + heap * heap * F.w * 0.45;
      for (let x = Math.floor(cx - hw); x <= Math.ceil(cx + hw); x++) {
        const u = (x + 0.5 - cx) / hw;
        if (Math.abs(u) > 1) continue;
        const streak = noise2(x * 0.45, y * 0.018, 33);
        let L = 0.45 + streak * 0.35 - Math.abs(u) * 0.3 + (u > 0.3 && u < 0.6 ? 0.15 : 0);
        if (Math.abs(u) > 0.88) L = 0.12;
        buf.set(x, y, shadeAt(ice, L, x, y));
      }
    }
  }

  /** A lump of rock in the ice: lit along its top. */
  function paintRock(buf, cx, cy, rx, ry, rock, deep) {
    for (let y = cy - ry - 1; y <= cy + ry + 1; y++) {
      for (let x = cx - rx - 1; x <= cx + rx + 1; x++) {
        const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry, d = nx * nx + ny * ny;
        if (d > 1.25) continue;
        if (d > 1) {
          buf.set(x, y, deep[0]);
          continue;
        }
        const L = 0.55 - ny * 0.35 + nx * 0.08 + (hash2(x, y) - 0.5) * 0.15;
        buf.set(x, y, shadeAt(rock, L, x, y));
      }
    }
  }

  /** Ice crystals growing up at the foot of the wall: long prisms, a shaded face and a lit one. */
  function paintCrystals(buf, cx, seed, ice) {
    const rng = new Utils.Random(5200 + seed);
    const prism = (bx, len, pw, lean) => {
      for (let k = 0; k < len; k++) {
        const t = k / len, y = FLOOR - 1 - k, x0c = bx + lean * k;
        const hw = (pw / 2) * (t < 0.7 ? 1 - t * 0.12 : ((1 - t) / 0.3) * 0.92);
        const xa = Math.round(x0c - hw), xb = Math.max(xa, Math.round(x0c + hw) - 1), ridge = Math.round(x0c - hw * 0.25);
        buf.set(xa - 1, y, ice[0]);
        buf.set(xb + 1, y, ice[0]);
        for (let x = xa; x <= xb; x++) buf.set(x, y, shadeAt(ice, (x < ridge ? 0.34 : 0.66) + t * 0.18, x, y));
        if (xb - xa > 1 && t < 0.9) buf.set(ridge, y, ice[t > 0.35 ? 5 : 4]);
      }
      buf.set(Math.round(bx + lean * len), FLOOR - 1 - len, ice[5]);
    };
    prism(cx - 5, rng.int(10, 18), rng.int(4, 6), -rng.range(0.15, 0.35));
    prism(cx + 5, rng.int(8, 15), rng.int(4, 5), rng.range(0.15, 0.35));
    prism(cx + rng.int(-1, 1), rng.int(16, 26), rng.int(5, 7), rng.range(-0.06, 0.06));
  }

  // --- the way out ----------------------------------------------------------------------------------

  /** What you see out of the mouth: the blizzard, white and bright (the snow blowing past is drawn over it). */
  function outside() {
    const w = MOUTH.foot + 12, buf = new PixelBuffer(w, H);
    buf.gradientV(0, 0, w, FLOOR, ['#b9cbe2', '#d4e1f0', '#e8f0f8', '#f4f8fd'].map(C), [0, 0.35, 0.75, 1]);
    // the drifts out there, faint through the snow
    for (let x = 0; x < w; x++) {
      const h = Math.round(14 + 8 * noise2(x * 0.06, 0.5, 91));
      for (let y = FLOOR - h; y < FLOOR; y++) buf.set(x, y, C(y === FLOOR - h ? '#ffffff' : bayer(x, y) < 0.5 ? '#eef3fa' : '#e2ebf6'));
    }
    buf.rect(0, FLOOR, w, H - FLOOR, C('#f4f8ff'));
    return buf.toCanvas();
  }

  // --- lights ---------------------------------------------------------------------------------------

  /** An iron sconce on the wall with a torch in it (the flame's drawn on top, at TORCH_TIP). */
  function torch() {
    const buf = new PixelBuffer(12, 24), iron = ints(IRON), wood = ints(WOOD), hide = ints(HIDE);
    buf.rect(3, 13, 6, 9, iron[2]); // the plate on the wall
    buf.rect(4, 14, 4, 7, iron[3]);
    buf.set(4, 15, iron[1]);
    buf.set(7, 19, iron[1]);
    buf.vline(5, 3, 18, wood[3]); // the torch, through a ring
    buf.vline(6, 3, 18, wood[4]);
    buf.hline(3, 8, 11, iron[4]);
    buf.hline(3, 8, 12, iron[2]);
    buf.rect(4, 1, 4, 4, hide[1]); // its head, wrapped
    buf.hline(4, 7, 2, hide[2]);
    buf.set(5, 1, FIRE.map(C)[3]);
    buf.outline((c) => Color.darkenInt(c, 0.45));
    return buf.toCanvas();
  }

  /** A torch on a pole, stuck in the ground (at the camp). */
  function pole() {
    const buf = new PixelBuffer(9, 50), wood = ints(WOOD), hide = ints(HIDE), bone = ints(BONE);
    buf.vline(4, 4, 49, wood[3]);
    buf.vline(5, 6, 49, wood[2]);
    buf.rect(3, 1, 4, 5, hide[1]);
    buf.hline(3, 6, 3, hide[3]);
    buf.hline(2, 7, 7, wood[1]); // (lashed on)
    buf.set(2, 9, bone[3]); // a bone charm, hanging
    buf.set(2, 10, bone[2]);
    buf.outline((c) => Color.darkenInt(c, 0.45));
    return buf.toCanvas();
  }

  /** An iron bowl on three legs, full of embers (the ring's: a big flame on it). */
  function brazier() {
    const buf = new PixelBuffer(20, 32), iron = ints(IRON), fire = ints(FIRE);
    buf.line(5, 12, 2, 31, iron[2]);
    buf.line(14, 12, 17, 31, iron[2]);
    buf.vline(10, 12, 31, iron[3]);
    buf.hline(4, 15, 22, iron[2]);
    buf.poly([[1, 4], [19, 4], [15, 12], [5, 12]], iron[3]);
    buf.hline(1, 18, 4, iron[5]);
    buf.hline(2, 17, 5, iron[4]);
    buf.hline(6, 13, 11, iron[1]);
    for (let x = 3; x < 17; x++) buf.set(x, 3, x % 3 ? fire[1] : fire[3]); // embers
    buf.outline((c) => Color.darkenInt(c, 0.45));
    return buf.toCanvas();
  }

  // flames: size -> how wide and tall, how many frames
  const FLAMES = { small: { w: 7, h: 12 }, big: { w: 13, h: 20 }, fire: { w: 22, h: 26 } };
  const FLAME_FRAMES = 6;

  /** A blue flame (goblin fire): its base at the middle of the bottom row. */
  function flame(size, frame) {
    const F = FLAMES[size], fire = ints(FIRE), buf = new PixelBuffer(F.w, F.h);
    const ph = (frame / FLAME_FRAMES) * Math.PI * 2, cx = (F.w - 1) / 2;
    for (let y = 0; y < F.h; y++) {
      const t = 1 - y / (F.h - 1); // (0 at the base, 1 at the tip)
      const sway = Math.sin(ph + t * 3.2) * t * F.w * 0.18;
      const hw = (F.w / 2) * Math.pow(Math.sin(Math.min(1, (1 - t) * 1.25) * Math.PI * 0.5), 0.8) * (1 - t * 0.35) * (0.92 + 0.08 * Math.sin(ph * 2 + y));
      for (let x = 0; x < F.w; x++) {
        const d = Math.abs(x - cx - sway) / Math.max(0.6, hw);
        if (d > 1) continue;
        const heat = (1 - d) * (1 - t * 0.8);
        buf.set(x, y, shadeAt(fire, 0.25 + heat * 0.95, x + frame, y));
      }
    }
    // a flicker off the top, now and then
    if (frame % 3 === 1) buf.set(Math.round(cx + Math.sin(ph) * 2), 0, fire[3]);
    return buf.toCanvas();
  }

  // --- in front --------------------------------------------------------------------------------------

  /** Right by the camera, nearly black: a stalagmite coming up from the bottom of the view, or icicles hanging into the top. */
  function front(kind, seed) {
    const rng = new Utils.Random(6100 + seed + (kind === 'icicles' ? 500 : 0));
    const dark = ints(['#03060c', '#060c18', '#0b1526', '#132138', '#1d3050']);
    if (kind === 'icicles') {
      const w = rng.int(70, 130), h = rng.int(60, 100), buf = new PixelBuffer(w, h);
      for (let x = 0; x < w; x++) {
        const u = x / (w - 1), base = Math.round(10 + 10 * Math.sin(u * Math.PI) + noise2(x * 0.15, 0.5, seed) * 6);
        for (let y = 0; y < base; y++) buf.set(x, y, shadeAt(dark, 0.15 + (y / base) * 0.25, x, y));
        buf.set(x, base, dark[3]);
        if (hash2(x, seed) < 0.3) {
          const len = Math.round(base + Math.pow(hash2(x, seed + 1), 2) * (h - base));
          for (let y = base; y < len; y++) buf.set(x, y, y > len - 3 ? dark[2] : dark[1]);
          if (len - base > 20) for (let y = base; y < base + (len - base) * 0.6; y++) buf.set(x + 1, y, dark[1]);
        }
      }
      return buf.toCanvas();
    }
    const w = rng.int(28, 56), h = rng.int(70, 140), buf = new PixelBuffer(w, h);
    const lean = rng.range(-0.12, 0.12);
    for (let y = 0; y < h; y++) {
      const t = y / (h - 1); // (0 at the tip, 1 at the bottom of the view)
      const hw = (w / 2) * Math.pow(t, 0.7) * (0.9 + 0.1 * Math.sin(y * 0.3));
      const cx = w / 2 + lean * (h - y);
      for (let x = Math.floor(cx - hw); x <= Math.ceil(cx + hw); x++) {
        const u = (x + 0.5 - cx) / Math.max(1, hw);
        if (Math.abs(u) > 1) continue;
        buf.set(x, y, Math.abs(u) > 0.86 && u < 0 ? dark[3] : shadeAt(dark, 0.1 + (u + 1) * 0.08 + noise2(x * 0.2, y * 0.06, seed) * 0.12, x, y));
      }
    }
    return buf.toCanvas();
  }

  // --- the ring ---------------------------------------------------------------------------------------

  /** The circle the goblins have trampled into the snow on the floor of the chamber (centre: the middle of it). */
  function ringFloor() {
    const w = 360, h = 44, cx = w / 2, cy = h / 2, rx = 170, ry = 19;
    const buf = new PixelBuffer(w, h), snow = ints(SNOW), ground = ints(GROUND);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const d = Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry);
        const lump = noise2(x * 0.2, y * 0.4, 77) * 0.12;
        if (d < 0.94 - lump) {
          if (hash2(x, y) < 0.06) buf.set(x, y, ground[1]); // trodden flat: footprints all over it
          else if (hash2(x, y + 9) < 0.04) buf.set(x, y, ground[4]);
        } else if (d < 1.06 + lump) {
          // the churned-up snow round the edge of it
          buf.set(x, y, shadeAt(snow, 0.45 + (cy - y) / h * 0.6 + lump * 2, x, y));
        }
      }
    }
    return buf.toCanvas();
  }

  /** A banner: a scrap of hide on a pole, a crude mark painted on it, tattered at the bottom. */
  function banner(seed) {
    const rng = new Utils.Random(6600 + seed), wood = ints(WOOD), hide = ints(HIDE), bone = ints(BONE);
    const buf = new PixelBuffer(20, 66);
    buf.vline(3, 2, 65, wood[3]);
    buf.vline(4, 4, 65, wood[2]);
    buf.hline(3, 18, 5, wood[3]);
    buf.set(2, 1, bone[3]); // a skull... well, a bit of one
    buf.rect(1, 0, 4, 3, bone[3]);
    buf.set(2, 1, bone[0]);
    const paint = rng.pick(['#4ab0e8', '#c8423c', '#e8e0cc']);
    for (let y = 6; y < 30; y++) {
      for (let x = 5; x < 18; x++) {
        if (y > 25 && hash2(x, seed) * 6 < y - 25) continue; // tattered
        buf.set(x, y, shadeAt(hide, 0.4 + (x - 5) / 13 * 0.4, x, y));
      }
    }
    // the mark: three claw marks, or an eye
    if (rng.chance(0.5)) for (let i = 0; i < 3; i++) buf.line(8 + i * 3, 11, 7 + i * 3, 21, C(paint));
    else {
      buf.ellipse(11, 16, 4, 3, C(paint));
      buf.rect(10, 15, 2, 2, hide[0]);
    }
    buf.outline((c) => Color.darkenInt(c, 0.45));
    return buf.toCanvas();
  }

  // --- the camp ---------------------------------------------------------------------------------------

  /** A goblin tent, its front to you: hides stitched over two poles crossed at the top; the open one with its flap tied back (and dark inside, a blue glow in it). */
  function tent(seed, open) {
    const rng = new Utils.Random(7100 + seed), hide = ints(HIDE), wood = ints(WOOD), bone = ints(BONE), snow = ints(SNOW), dark = ints(VOID);
    const w = 76, h = 60, apex = [38, 8], buf = new PixelBuffer(w, h);
    const left = (y) => apex[0] - (y - apex[1]) * 0.66, right = (y) => apex[0] + (y - apex[1]) * 0.66;
    // panels: vertical strips of hide, each its own colour, stitched along their edges
    const seams = [];
    for (let x = 4; x < w - 4; x += rng.int(8, 14)) seams.push(x);
    for (let y = apex[1]; y < h - 1; y++) {
      for (let x = Math.ceil(left(y)); x <= Math.floor(right(y)); x++) {
        const strip = seams.filter((s) => s <= x).length;
        let L = 0.38 + hash2(strip, seed) * 0.3 + (x - apex[0]) / w * 0.3 - (y < apex[1] + 6 ? 0.1 : 0);
        if (seams.includes(x)) L -= 0.25;
        buf.set(x, y, shadeAt(hide, L, x, y));
        if (seams.includes(x - 1) && y % 3 === 0) buf.set(x, y, hide[0]); // stitches
      }
    }
    // the poles, crossed and sticking out at the top
    buf.line(apex[0] - 7, 0, apex[0] + 3, 12, wood[3]);
    buf.line(apex[0] + 7, 0, apex[0] - 3, 12, wood[4]);
    // the way in
    const door = (y) => (y - 22) * 0.36;
    if (open) {
      for (let y = 22; y < h - 1; y++) {
        const hw = door(y);
        for (let x = Math.round(apex[0] - hw); x <= Math.round(apex[0] + hw); x++) {
          const glow = clamp(1 - Math.hypot(x - apex[0], y - (h - 10)) / 22, 0, 1);
          buf.set(x, y, shadeAt([dark[0], dark[1], dark[3], C('#1c3a6a'), C('#2a5a9a')], glow * 0.9, x, y));
        }
      }
      // the flap, tied back to the left
      buf.poly([[apex[0] - 2, 22], [apex[0] - door(h - 2) - 8, h - 2], [apex[0] - door(h - 2) - 1, h - 2]], hide[4]);
      buf.line(apex[0] - 2, 22, apex[0] - door(h - 2) - 8, h - 2, hide[1]);
      buf.hline(Math.round(apex[0] - door(40) - 6), Math.round(apex[0] - door(40)), 40, wood[1]); // (the tie)
    } else {
      buf.vline(apex[0], 22, h - 2, hide[0]);
      for (let y = 26; y < h - 4; y += 7) buf.hline(apex[0] - 1, apex[0] + 1, y, bone[3]); // toggles
    }
    // a string of charms from the top, and snow lying along the bottom edge
    for (let i = 0; i < 4; i++) buf.set(apex[0] - 3 + i * 2, 14 + (i % 2), bone[i % 2 ? 2 : 3]);
    buf.outline((c) => Color.darkenInt(c, 0.45));
    for (let x = 0; x < w; x++) {
      const n = Math.round(1 + 2 * noise2(x * 0.2, 0.5, seed));
      for (let k = 0; k < n; k++) buf.set(x, h - 1 - k, k === n - 1 ? snow[5] : snow[4]);
    }
    return buf.toCanvas();
  }

  /** A ring of stones and a couple of logs, embers in them (the flame's drawn on it). */
  function campfire() {
    const buf = new PixelBuffer(36, 14), rock = ints(ROCK), wood = ints(WOOD), fire = ints(FIRE);
    buf.line(5, 6, 30, 10, wood[3]);
    buf.line(5, 7, 30, 11, wood[2]);
    buf.line(30, 6, 6, 11, wood[4]);
    buf.line(30, 7, 6, 12, wood[3]);
    for (let x = 10; x < 27; x += 2) buf.set(x, 8 + (x % 3), fire[x % 4 ? 2 : 4]);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2, x = Math.round(18 + Math.cos(a) * 15), y = Math.round(10 + Math.sin(a) * 3);
      buf.ellipse(x, y, 3, 2, rock[3]);
      buf.set(x - 1, y - 1, rock[5]);
    }
    buf.outline((c) => Color.darkenInt(c, 0.45));
    return buf.toCanvas();
  }

  function crate(seed) {
    const buf = new PixelBuffer(18, 16), wood = ints(WOOD);
    buf.rect(1, 1, 16, 14, wood[3]);
    for (let y = 1; y < 15; y += 5) buf.hline(1, 16, y, wood[4]);
    buf.line(2, 2, 15, 13, wood[2]);
    buf.rect(1, 1, 2, 14, wood[2]);
    buf.rect(15, 1, 2, 14, wood[2]);
    if (seed % 2) buf.rect(5, 6, 8, 4, C('#f2ead8')); // (a pelt over it)
    buf.outline((c) => Color.darkenInt(c, 0.45));
    return buf.toCanvas();
  }

  function barrel() {
    const buf = new PixelBuffer(14, 18), wood = ints(WOOD), iron = ints(IRON);
    for (let y = 1; y < 17; y++) {
      const hw = 5 + Math.round(Math.sin((y / 17) * Math.PI) * 1.5);
      for (let x = 7 - hw; x < 7 + hw; x++) buf.set(x, y, shadeAt(wood, 0.35 + (x - 7 + hw) / (hw * 2) * 0.5, x, y));
    }
    buf.hline(1, 12, 4, iron[3]);
    buf.hline(1, 12, 13, iron[3]);
    buf.hline(3, 10, 1, wood[5]);
    buf.outline((c) => Color.darkenInt(c, 0.45));
    return buf.toCanvas();
  }

  /** A drum: hide stretched over a hollow log, laced on. */
  function drum() {
    const buf = new PixelBuffer(16, 16), wood = ints(WOOD), hide = ints(HIDE), bone = ints(BONE);
    buf.rect(2, 4, 12, 11, wood[3]);
    buf.ellipse(8, 4, 6, 2, hide[4]);
    buf.hline(4, 11, 4, hide[5]);
    for (let x = 3; x < 14; x += 2) buf.line(x, 6, x + 1, 13, hide[1]);
    buf.line(12, 0, 15, 3, bone[3]); // a bone to beat it with
    buf.outline((c) => Color.darkenInt(c, 0.45));
    return buf.toCanvas();
  }

  /** Two posts and a pole across them, pelts hung over it to dry. */
  function rack() {
    const buf = new PixelBuffer(44, 42), wood = ints(WOOD), fur = ints(FUR), hide = ints(HIDE);
    buf.vline(3, 4, 41, wood[3]);
    buf.vline(40, 4, 41, wood[3]);
    buf.hline(1, 42, 6, wood[4]);
    buf.hline(1, 42, 7, wood[2]);
    [[6, 16, fur], [17, 22, hide], [27, 12, fur]].forEach(([x, len, ramp], i) => {
      for (let y = 7; y < 7 + len; y++) for (let k = 0; k < 9; k++) buf.set(x + k, y, shadeAt(ints(ramp === fur ? FUR : HIDE), 0.45 + k / 18 + (i === 1 ? 0 : 0.1), x + k, y));
      for (let k = 0; k < 9; k += 2) buf.set(x + k, 7 + len, ramp === fur ? fur[2] : hide[2]);
    });
    buf.outline((c) => Color.darkenInt(c, 0.45));
    return buf.toCanvas();
  }

  /** A heap of gnawed bones, a skull on top. */
  function bones() {
    const buf = new PixelBuffer(24, 12), bone = ints(BONE);
    [[2, 10, 12, 8], [6, 11, 20, 9], [10, 7, 22, 11], [3, 8, 9, 11]].forEach(([a, b, c, d]) => {
      buf.line(a, b, c, d, bone[2]);
      buf.set(a, b - 1, bone[3]);
      buf.set(c, d - 1, bone[3]);
    });
    buf.ellipse(13, 5, 4, 3.5, bone[3]);
    buf.rect(11, 4, 2, 2, bone[0]);
    buf.rect(15, 4, 2, 2, bone[0]);
    buf.hline(12, 15, 8, bone[1]);
    buf.outline((c) => Color.darkenInt(c, 0.45));
    return buf.toCanvas();
  }

  /** The end of the camp: a pole with bones lashed to it, a skull and a lump of ice on top. */
  function totem() {
    const buf = new PixelBuffer(16, 60), wood = ints(WOOD), bone = ints(BONE), ice = ints(ICE);
    buf.vline(7, 12, 59, wood[3]);
    buf.vline(8, 12, 59, wood[2]);
    buf.line(2, 24, 13, 30, bone[2]);
    buf.line(13, 24, 2, 30, bone[3]);
    buf.ellipse(7.5, 15, 4.5, 4, bone[3]);
    buf.rect(5, 14, 2, 2, bone[0]);
    buf.rect(9, 14, 2, 2, bone[0]);
    buf.poly([[7.5, 0], [11, 6], [7.5, 11], [4, 6]], ice[3]);
    buf.vline(8, 2, 9, ice[5]);
    buf.outline((c) => Color.darkenInt(c, 0.45));
    return buf.toCanvas();
  }

  // --- inside the tent ---------------------------------------------------------------------------------

  // where things are in there (x across the view; the chest's middle, the way out, the lantern hanging off the pole)
  const TENT = { door: 92, chest: 452, lantern: [318, 132], minX: 84, maxX: 560 };

  /** The whole view, inside the open tent: its hides going up to the ridge, furs on the floor, the chest at the back. */
  function tentInside() {
    const W = NT.Config.width, buf = new PixelBuffer(W, H);
    const hide = ints(HIDE), wood = ints(WOOD), fur = ints(FUR), bone = ints(BONE), dark = ints(VOID), ground = ints(GROUND);
    const ridge = 34, foot = FLOOR, spread = 330;
    const slopeY = (x) => ridge + Math.abs(x - W / 2) / spread * (foot - ridge); // (where the side of it comes down to)
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        let c;
        if (y >= FLOOR) {
          const t = (y - FLOOR) / (H - FLOOR);
          c = shadeAt(fur, 0.55 - t * 0.35 + (noise2(x * 0.08, y * 0.3, 41) - 0.5) * 0.35, x, y); // furs over the floor
        } else if (y < slopeY(x)) {
          c = shadeAt(dark, 0.25 + noise2(x * 0.05, y * 0.05, 43) * 0.2, x, y); // the sides of it, coming toward you, in shadow
        } else {
          // the back of it: hides, stitched
          const strip = Math.floor((x + 6 * Math.sin(y * 0.02)) / 46);
          let L = 0.36 + hash2(strip, 3) * 0.26 - (y - slopeY(x) < 6 ? 0.18 : 0) - (FLOOR - y < 10 ? 0.12 : 0);
          if ((x + Math.round(6 * Math.sin(y * 0.02))) % 46 === 0) L -= 0.3;
          c = shadeAt(hide, L, x, y);
        }
        buf.set(x, y, c);
      }
    }
    // the poles along its sides and the one up the middle (the lantern hangs off a peg on it)
    buf.line(0, foot - 6, W / 2, ridge, wood[3]);
    buf.line(0, foot - 5, W / 2, ridge + 1, wood[2]);
    buf.line(W, foot - 6, W / 2, ridge, wood[3]);
    buf.line(W, foot - 5, W / 2, ridge + 1, wood[2]);
    buf.rect(W / 2 - 2, ridge, 4, FLOOR - ridge, wood[3]);
    buf.vline(W / 2 - 2, ridge, FLOOR - 1, wood[4]);
    buf.hline(W / 2 - 6, W / 2 + 6, TENT.lantern[1] - 18, wood[2]);
    // the way out: a slit of the cave's blue light, the flap hanging over it
    for (let y = FLOOR - 70; y < FLOOR; y++) {
      const hw = Math.max(1, (y - (FLOOR - 70)) * 0.16);
      for (let x = Math.round(TENT.door - hw); x <= Math.round(TENT.door + hw); x++) buf.set(x, y, shadeAt([C('#16294a'), C('#244274'), C('#3e68a0')], 0.4 + (y - FLOOR + 70) / 140, x, y));
    }
    buf.line(TENT.door + 1, FLOOR - 70, TENT.door + 14, FLOOR - 1, hide[4]);
    buf.line(TENT.door + 2, FLOOR - 70, TENT.door + 15, FLOOR - 1, hide[3]);
    // a bed of furs against the back, bones and a cup by it, a crude shield leant up
    for (let i = 0; i < 5; i++) buf.ellipse(176 + i * 15, FLOOR - 6 + (i % 2), 14, 7, fur[2 + (i % 2)]);
    buf.hline(164, 246, FLOOR - 12, fur[4]);
    [[262, FLOOR - 3, 276, FLOOR - 6], [266, FLOOR - 7, 280, FLOOR - 2]].forEach(([a, b, c2, d]) => buf.line(a, b, c2, d, bone[3]));
    buf.rect(286, FLOOR - 7, 6, 6, wood[4]);
    buf.ellipse(370, FLOOR - 16, 12, 15, hide[2]);
    buf.ellipse(370, FLOOR - 16, 9, 12, hide[3]);
    buf.line(362, FLOOR - 28, 378, FLOOR - 4, wood[2]);
    buf.line(378, FLOOR - 28, 362, FLOOR - 4, wood[2]);
    // the floor's own edge (snow, under the furs, by the walls)
    for (let x = 0; x < W; x++) buf.set(x, FLOOR, shadeAt([ground[3], ground[4], fur[3]], 0.5 + hash2(x, 5) * 0.5, x, FLOOR));
    return buf.toCanvas();
  }

  /** The chest at the back of the tent: 'shut', 'open' (the coat in it) or 'empty'. Its feet at the bottom. */
  function chest(state) {
    const wood = ints(WOOD), iron = ints(IRON), coat = { d: C(COAT.d), m: C(COAT.m), l: C(COAT.l), f: C(COAT.f), F: C(COAT.F) };
    const buf = new PixelBuffer(30, 30), top = 14; // (the body's top edge)
    buf.rect(2, top, 26, 15, wood[3]);
    for (let y = top + 4; y < 29; y += 5) buf.hline(2, 27, y, wood[2]);
    buf.rect(6, top, 2, 15, iron[3]);
    buf.rect(22, top, 2, 15, iron[3]);
    buf.hline(2, 27, 28, wood[1]);
    if (state === 'shut') {
      buf.rect(2, top - 5, 26, 5, wood[4]);
      buf.hline(3, 26, top - 5, wood[5]);
      buf.rect(6, top - 5, 2, 5, iron[4]);
      buf.rect(22, top - 5, 2, 5, iron[4]);
      buf.rect(13, top - 2, 4, 5, iron[4]); // the clasp (no lock on it)
      buf.set(14, top, iron[1]);
    } else {
      // the lid thrown back (you see its inside), and the dark in it
      buf.poly([[3, top], [27, top], [25, top - 12], [5, top - 12]], wood[2]);
      buf.hline(5, 25, top - 12, wood[4]);
      buf.rect(6, top - 12, 2, 12, iron[2]);
      buf.rect(22, top - 12, 2, 12, iron[2]);
      buf.rect(4, top + 1, 22, 3, wood[0]);
      buf.rect(13, top + 1, 4, 4, iron[4]);
      if (state === 'open') {
        // the coat, folded up in it: its shell and the fur of its hood
        buf.rect(6, top - 2, 18, 4, coat.m);
        buf.hline(6, 23, top - 2, coat.l);
        buf.rect(15, top - 4, 8, 3, coat.f);
        buf.hline(15, 22, top - 4, C('#ffffff'));
        buf.set(14, top - 1, coat.d);
        buf.set(10, top, coat.d);
      }
    }
    buf.outline((c) => Color.darkenInt(c, 0.45));
    return buf.toCanvas();
  }

  // --- the cell -----------------------------------------------------------------------------------------

  // the cell's size; its opening; the door (x: its left edge, the hinges; w; the hasp, where the padlock hangs)
  const CELL = { w: 92, h: 80, open: { x0: 10, x1: 82, top: 10 }, door: { x: 34, w: 26, top: 14 }, hasp: { x: 60, y: 42 } };

  /** A cell cut into the back wall: rough blocks round a barred opening, dark inside (the door's drawn on it). */
  function cell() {
    const { w, h, open: O } = CELL, buf = new PixelBuffer(w, h);
    const rock = ints(ROCK), iron = ints(IRON), dark = ints(VOID), snow = ints(SNOW), ice = ints(ICE);
    // the blocks round it
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (x >= O.x0 && x < O.x1 && y >= O.top) continue;
        const bx = Math.floor((x + (Math.floor(y / 9) % 2) * 6) / 12), by = Math.floor(y / 9);
        let L = 0.38 + hash2(bx, by) * 0.25 - (y / h) * 0.1;
        if ((x + (Math.floor(y / 9) % 2) * 6) % 12 === 0 || y % 9 === 0) L = 0.12;
        buf.set(x, y, shadeAt(rock, L, x, y));
      }
    }
    // inside: black, a little light on its floor
    for (let y = O.top; y < h; y++) {
      for (let x = O.x0; x < O.x1; x++) {
        const f = (y - (h - 8)) / 8;
        buf.set(x, y, f > 0 ? shadeAt(dark, 0.4 + f * 0.6, x, y) : shadeAt(dark, 0.18 * (1 - (y - O.top) / (h - O.top)) + 0.05, x, y));
      }
    }
    // a chain on the back wall, a bucket in the corner
    for (let y = O.top + 8; y < O.top + 30; y += 2) buf.set(O.x0 + 12, y, iron[2]);
    buf.rect(O.x1 - 14, h - 9, 7, 6, iron[1]);
    // the bars, and the rails top and bottom (none where the door goes: that's drawn on)
    const D = CELL.door;
    buf.rect(O.x0, O.top + 2, O.x1 - O.x0, 3, iron[3]);
    buf.hline(O.x0, O.x1 - 1, O.top + 2, iron[5]);
    buf.rect(O.x0, h - 4, O.x1 - O.x0, 2, iron[3]);
    for (let x = O.x0 + 3; x < O.x1 - 1; x += 6) {
      if (x > D.x - 2 && x < D.x + D.w + 1) continue;
      buf.vline(x, O.top + 5, h - 5, iron[3]);
      buf.vline(x + 1, O.top + 5, h - 5, iron[4]);
      for (let y = O.top + 8; y < h - 6; y += 11) if (hash2(x, y) < 0.5) buf.set(x + 1, y, ice[5]); // (frost on them)
    }
    buf.outline((c) => Color.darkenInt(c, 0.45));
    for (let x = 0; x < w; x++) {
      const n = Math.round(1 + 2 * noise2(x * 0.15, 2.5, 13));
      for (let k = 0; k < n; k++) buf.set(x, h - 1 - k, k === n - 1 ? snow[5] : snow[3]);
    }
    return buf.toCanvas();
  }

  /** The cell's door: bars in a frame, hinged on the left, the hasp on the right (its top-left at CELL.door). */
  function cellDoor() {
    const D = CELL.door, hh = CELL.h - D.top - 2, buf = new PixelBuffer(D.w + 2, hh), iron = ints(IRON), ice = ints(ICE);
    buf.rect(0, 0, D.w, 3, iron[3]);
    buf.rect(0, hh - 3, D.w, 3, iron[3]);
    buf.rect(0, 0, 3, hh, iron[3]);
    buf.rect(D.w - 3, 0, 3, hh, iron[3]);
    buf.rect(0, Math.round(hh / 2) - 1, D.w, 3, iron[3]);
    for (let x = 6; x < D.w - 4; x += 5) {
      buf.vline(x, 3, hh - 4, iron[3]);
      buf.vline(x + 1, 3, hh - 4, iron[4]);
    }
    buf.hline(0, D.w - 1, 0, iron[5]);
    buf.hline(0, D.w - 1, Math.round(hh / 2) - 1, iron[5]);
    // hinges, and the hasp (a plate and a loop of iron through it)
    buf.rect(0, 6, 6, 3, iron[5]);
    buf.rect(0, hh - 10, 6, 3, iron[5]);
    const hy = CELL.hasp.y - D.top;
    buf.rect(D.w - 5, hy - 5, 7, 8, iron[4]);
    buf.rect(D.w - 3, hy - 3, 3, 4, iron[1]);
    for (let y = 5; y < hh - 5; y += 9) buf.set(9 + (y % 3) * 5, y, ice[5]);
    buf.outline((c) => Color.darkenInt(c, 0.45));
    return buf.toCanvas();
  }

  /** The door, fallen in flat on the floor of the cell (you see it edge-on, nearly). */
  function cellDoorDown() {
    const D = CELL.door, buf = new PixelBuffer(D.w + 8, 7), iron = ints(IRON);
    buf.rect(0, 1, D.w + 8, 5, iron[2]);
    for (let x = 2; x < D.w + 6; x += 4) buf.vline(x, 1, 5, iron[4]);
    buf.hline(0, D.w + 7, 1, iron[5]);
    buf.outline((c) => Color.darkenInt(c, 0.45));
    return buf.toCanvas();
  }

  /** The padlock on the hasp: a heavy iron one (its shackle at the top: hung from the middle of the top row). */
  function padlock() {
    const buf = new PixelBuffer(13, 17), iron = ints(IRON);
    buf.rect(2, 0, 2, 7, iron[4]);
    buf.rect(9, 0, 2, 7, iron[4]);
    buf.hline(3, 9, 0, iron[5]);
    buf.rect(0, 6, 13, 10, iron[3]);
    buf.hline(1, 11, 6, iron[5]);
    buf.vline(12, 7, 15, iron[2]);
    buf.rect(5, 9, 3, 3, iron[0]);
    buf.vline(6, 12, 13, iron[0]);
    buf.hline(1, 11, 15, iron[1]);
    buf.outline((c) => Color.darkenInt(c, 0.45));
    return buf.toCanvas();
  }

  /** What's left of the padlock: its body, and the two halves of its shackle. */
  function lockBody() {
    const buf = new PixelBuffer(13, 11), iron = ints(IRON);
    buf.rect(0, 0, 13, 10, iron[3]);
    buf.hline(1, 11, 0, iron[5]);
    buf.rect(5, 3, 3, 3, iron[0]);
    buf.outline((c) => Color.darkenInt(c, 0.45));
    return buf.toCanvas();
  }

  function shackle(side) {
    const buf = new PixelBuffer(6, 8), iron = ints(IRON);
    buf.rect(side ? 3 : 1, 2, 2, 6, iron[4]);
    buf.hline(1, 4, 1, iron[5]);
    buf.outline((c) => Color.darkenInt(c, 0.45));
    return buf.toCanvas();
  }

  // --- in your hands ------------------------------------------------------------------------------------

  // the winter coat (out of the chest): folded up; held up open by the shoulders, hood and all; swung round your back
  NT.Characters.ITEMS.coatFolded = { ax: 0, ay: 2, rows: NT.Sprite.rows(`
    .FFFFF...
    lmmmmFFF.
    mmmmmmmm.
    dmmmmmmmd
    .ddddddd.
  `), map: COAT };
  NT.Characters.ITEMS.coatOpen = { ax: 5, ay: 0, rows: NT.Sprite.rows(`
    ...FFFFF...
    ..FlmmmlF..
    ..FmD.DmF..
    .llmmFmmll.
    lmmmmFmmmml
    mmd.mFm.dmm
    md..mFm..dm
    md..dFd..dm
    m...mFm...m
    d...mFm...d
    F...dFd...F
    ....mFm....
    ...FFFFF...
  `), map: Object.assign({ D: COAT.d2 }, COAT) };
  NT.Characters.ITEMS.coatSwing = { ax: 10, ay: 1, rows: NT.Sprite.rows(`
    ....FFFFF..
    .lmmmmmmmF.
    lmmmmdmmmmm
    dmmdmmmdmm.
    .dddmddd...
    ...FFFF....
  `), map: COAT };
  // the padlock, wrenched off the door (in your fist)
  NT.Characters.ITEMS.lockHeld = { ax: 1, ay: 2, rows: NT.Sprite.rows(`
    .K..K.
    .K..K.
    IIIIII
    IIkIIi
    IIIIIi
    .iiii.
  `), map: { K: '#9aa4ba', I: '#4a5264', i: '#303644', k: '#0e1016' } };

  // --- cache ---------------------------------------------------------------------------------------------

  const cache = new Map();
  const kept = (name, make) => (...args) => {
    const key = name + '|' + args.join(',');
    let c = cache.get(key);
    if (!c) cache.set(key, (c = make(...args)));
    return c;
  };

  NT.CaveArt = {
    FLOOR, CHUNK, END, CHAMBER, MOUTH, TUNNELS, FALLS, FLAMES, FLAME_FRAMES, TENT, CELL,
    TORCH_TIP: { x: 6, y: 1 }, POLE_TIP: { x: 4, y: 1 }, BRAZIER_TIP: { x: 10, y: 3 },
    ICE, SNOW, DEEP, ROCK, FIRE, IRON, COAT,
    ceilAt, mouthEdge, inMouth, snowIn,
    chunk: kept('chunk', chunk),
    outside: kept('outside', outside),
    torch: kept('torch', torch),
    pole: kept('pole', pole),
    brazier: kept('brazier', brazier),
    flame: kept('flame', flame),
    front: kept('front', front),
    ringFloor: kept('ringFloor', ringFloor),
    banner: kept('banner', banner),
    tent: kept('tent', tent),
    campfire: kept('campfire', campfire),
    crate: kept('crate', crate),
    barrel: kept('barrel', barrel),
    drum: kept('drum', drum),
    rack: kept('rack', rack),
    bones: kept('bones', bones),
    totem: kept('totem', totem),
    tentInside: kept('tentInside', tentInside),
    chest: kept('chest', chest),
    cell: kept('cell', cell),
    cellDoor: kept('cellDoor', cellDoor),
    cellDoorDown: kept('cellDoorDown', cellDoorDown),
    padlock: kept('padlock', padlock),
    lockBody: kept('lockBody', lockBody),
    shackle: kept('shackle', shackle),
    /** Is a piece of the cave painted yet? (the level paints them a few at a time) */
    painted: (n) => cache.has('chunk|' + n),
  };
})(window.NT);
