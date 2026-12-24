/*
 * The barn at the end of the marifad desert, and who's in it: a cutscene (js/game/states/film-state.js). The strange
 * key in the padlock on its door, the storm still blowing; in, slowly, into the dark, and a look round - and the lights
 * come on, all at once, by themselves (the bang, and the sting after it). On the floor against the wall at the far end,
 * holding his arm, bleeding: a man (js/art/draxal-film.js: draxal). His eyes are shut. Then one of them isn't. Then
 * black, and on to the talk with him (js/game/states/barn-state.js).
 *
 *   1  close on the padlock: your hand brings the key up (thumb and forefinger on it, your fist wrapped), in, and
 *      turns it - a click - and the lock springs open and drops off into the sand, the sand blowing past all the
 *      while (left out if the lock's off already: params.unlocked - you got that far once, and no further)
 *   2  outside, behind you: the door swings in on the dark, and in you go, slowly
 *   3  inside, looking back at the doorway: you come in out of the storm's light (your shadow out ahead of you), stop,
 *      and have a good look round - your brows going, behind the glass of your mask
 *   4  over your shoulder, down the barn into the dark... and the lights come on. A man on the floor against the wall
 *      at the far end, and a trail of blood across the floor to him. You flinch - not a word
 *   5  him: slumped over against the wall, his head lolled, holding his arm, blood coming out between his fingers and
 *      dripping onto his leg; his eyes shut, breathing hard through his mouth. Up the wall by his head, where he
 *      steadied himself going down it: the print of his bloody hand, dragged down, run
 *   6  close on his face: one of his eyes (the other stays shut) opens, slowly, looking down; looks up (his head
 *      coming up a little with it); and slowly goes wide - he doesn't know what he's looking at. Black
 *
 * All of it's painted in code, as the cell's is (js/game/films/cell-film.js; their tools: js/game/films/film-kit.js).
 * The barn's inside is worked out ray by ray from where the camera is (its floor, its walls, its roof, the beams across
 * it, the bales, the drums, the door swung in) as if it were lit, and the light's worked out the same way: the storm's,
 * in through the doorway (and in the air, dust in it); the light down through the roof's rust holes; the lamps', once
 * they're on. Each frame, that light's multiplied over it, your shadow cut out of it. What each shot needs is painted
 * before it's wanted - the first two shots' under the black at the start (the storm howling), the rest a few rows at
 * a time while those play.
 */
(function (NT) {
  'use strict';

  const { Ease, clamp, hash2 } = NT.Utils;
  const { Color, PixelBuffer, Lighting } = NT;
  const bayer = PixelBuffer.bayer;
  const TAU = Math.PI * 2;
  const HF = NT.HeroFilm, DF = NT.DraxalFilm;
  const { smooth, ints, rgb, r2, q, noise2, fbm, coarse, shadeAt, silhouette, tinted, castShadow, Light, Bits, flicker } = NT.FilmKit;

  // --- colours: as they'd look lit (the light's multiplied over them after) ---------------------------------------

  const HAZE = ['#6e5238', '#8a6a4a', '#a6845e', '#bf9c70', '#d4b282', '#e4c696', '#f0d8ae'];
  const SAND = ['#5e4228', '#7a5a38', '#967248', '#b08a58', '#c6a068', '#d8b47c', '#e8c892'];
  const STEEL = ['#181c22', '#252b32', '#343c44', '#454e58', '#58636e', '#6e7a86', '#8894a0'];
  const RUST = ['#3a2014', '#562e1a', '#723e22', '#8e522c', '#a86836'];
  const PLANK = ['#1e150e', '#2e2218', '#423226', '#584434', '#6e5844', '#866e58', '#9e8670'];
  const TIMBER = ['#1a110b', '#2a1c12', '#3e2a1a', '#563a24', '#704c30', '#8c6240', '#a87a52'];
  const DIRT = ['#1a140f', '#261d16', '#34281e', '#443528', '#564434', '#6a5642'];
  const HAY = ['#42300f', '#5e4418', '#7e5e24', '#a07a32', '#c09644', '#dab25c', '#ecca7a'];
  const DRUM = ['#2a1410', '#421e16', '#5e2a1c', '#7a3a24', '#96502e', '#ae683a'];
  const BRASS = ['#36260a', '#584012', '#7e5e1c', '#a6822c', '#caa444', '#e6c66c', '#fae6a4'];
  const BRONZE = ['#1c1208', '#322214', '#4e361e', '#6e4e2a', '#946a38', '#ba8a4a', '#dcae6a'];
  const GEM = ['#2a1648', '#46287a', '#6c48ae', '#9670d8', '#bc98f4', '#dcc6ff', '#f6eeff'];
  const SKIN = ['#2e2a28', '#4c4642', '#6e6660', '#948a82', '#bab0a6', '#dcd4ca', '#f4f0ea']; // (your hands: white)
  const ENAMEL = ['#141c18', '#1e2a24', '#2a3a30', '#384c3e', '#4a604e', '#5e7660']; // the lamps' shades
  const BLOOD = ['#1e0204', '#360608', '#520a0e', '#6c1014', '#86181a'];
  const INKY = ['#040302', '#090605', '#0f0b08', '#16110c'];
  const K = {
    haze: ints(HAZE), sand: ints(SAND), steel: ints(STEEL), rust: ints(RUST), plank: ints(PLANK), timber: ints(TIMBER),
    dirt: ints(DIRT), hay: ints(HAY), drum: ints(DRUM), brass: ints(BRASS), bronze: ints(BRONZE), gem: ints(GEM),
    skin: ints(SKIN), enamel: ints(ENAMEL), blood: ints(BLOOD), ink: ints(INKY),
  };

  const DARK = '#0c0909'; // the barn, nothing lit in it
  const LIT_DARK = '#2c221c'; // ...and with the lamps on (what they light everywhere a little)
  const DOOR_RGB = Color.hexToRgb('#d6b48a'); // the storm's light, in through the doorway
  const LAMP_RGB = Color.hexToRgb('#ffd6a0'); // the lamps'
  const FOG = Color.hexToRgb(HAZE[5]); // the storm's dust, a way off
  const WHITE = rgb(255, 255, 255);

  // --- helpers (the films' own: js/game/films/film-kit.js) -------------------------------------------------------

  // painted once, kept
  const kept = new Map();
  function keep(key, make) {
    let v = kept.get(key);
    if (!v) kept.set(key, (v = make()));
    return v;
  }

  // painted a few rows at a time (so the painting can go on while a shot plays, a slice a frame): jobs for
  // film.prepare, and get() for the finished thing (finishing it there and then, if it isn't)
  const going = new Map();
  function banded(key, h, band, start, row, finish) {
    const step = (n) => {
      let p = going.get(key);
      if (!p) going.set(key, (p = { st: start(), y: 0 }));
      const end = Math.min(h, p.y + n);
      while (p.y < end) row(p.st, p.y++);
      return p;
    };
    const get = () => keep(key, () => {
      const p = step(h);
      going.delete(key);
      return finish(p.st);
    });
    const jobs = [];
    for (let y = 0; y < h; y += band) jobs.push(() => kept.has(key) || step(band));
    jobs.push(get);
    return { jobs, get };
  }

  /** A packed colour pushed k of the way to another ({ r, g, b }): the storm's dust between you and it. */
  function toward(c, to, k) {
    const r = c & 255, g = (c >>> 8) & 255, b = (c >>> 16) & 255;
    return rgb(r + (to.r - r) * k, g + (to.g - g) * k, b + (to.b - b) * k);
  }

  /** How much light (0-1.25), as a colour: quantized, dithered between the levels. */
  function level(v, col, x, y) {
    const t = clamp(v, 0, 1.25) * 4;
    let b = Math.floor(t);
    if (t - b > bayer(x, y)) b++;
    return b > 0 ? rgb((col.r * b) / 4, (col.g * b) / 4, (col.b * b) / 4) : 0;
  }

  /** A canvas all one colour (the storm's haze laid over a whole shot). */
  function fill(color) {
    return keep('fill' + color, () => {
      const c = NT.Sprite.canvas(NT.Config.width, NT.Config.height), x = c.getContext('2d');
      x.fillStyle = color;
      x.fillRect(0, 0, c.width, c.height);
      return c;
    });
  }

  /** Dust on the wind, in drifts (seen through: dithered), for laying over a shot and sliding along. Wraps round. */
  function dustSheet(seed) {
    return keep('dust' + seed, () => {
      const w = 400, h = 220, buf = new PixelBuffer(w, h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const a = (x / w) * TAU, n = fbm(Math.cos(a) * 1.4 + seed * 7, Math.sin(a) * 1.4 + y * 0.013, seed);
          if (clamp((n - 0.42) * 1.5, 0, 0.5) > bayer(x, y)) buf.set(x, y, K.haze[hash2(x, y) < 0.5 ? 5 : 6]);
        }
      }
      return buf.toCanvas();
    });
  }
  /** The dust, sliding along with the wind (on a layer at half size: its canvas w x h). */
  function drawDust(ctx, t, w, h, speed, alpha, dir = 1) {
    for (const [seed, sp, a] of [[1, 1, 1], [2, 1.7, 0.7]]) {
      const d = dustSheet(seed), off = (((t * speed * sp * dir) % 400) + 400) % 400;
      ctx.globalAlpha = alpha * a;
      for (let x = off - 400; x < w; x += 400) for (let y = seed * -30; y < h; y += 220) ctx.drawImage(d, Math.round(x), y);
    }
    ctx.globalAlpha = 1;
  }

  /** Sand on the wind: a streak across a shot (from the left - or the right, dir -1). */
  function grain(bits, w, h, dir = 1, y0 = 0, y1 = h) {
    bits.add({
      x: dir > 0 ? -30 + Math.random() * 40 : w + 30 - Math.random() * 40, y: y0 + Math.random() * (y1 - y0),
      vx: dir * (480 + Math.random() * 520), vy: 10 + Math.random() * 50, len: 3 + Math.random() * 14,
      size: Math.random() < 0.2 ? 2 : 1, life: 2.4, fadeIn: 0.05, color: Math.random() < 0.5 ? HAZE[5] : HAZE[6], alpha: 0.25 + Math.random() * 0.5,
    });
  }

  // =================================================================================================================
  // the barn: x across it (0 down its middle), h up off the floor, z along it from the doorway (world units: you're
  // 94 tall)
  // =================================================================================================================

  const BARN = { half: 250, len: 540, eave: 210, ridge: 320, door: { half: 34, top: 136 }, posts: [0, 135, 270, 405, 540], beam: [194, 204], girt: [96, 106] };
  const SLOPE = (BARN.ridge - BARN.eave) / BARN.half;
  const roofAt = (X) => BARN.eave + (BARN.half - Math.abs(X)) * SLOPE;
  const HOLES = [[-60, 130, 7], [90, 250, 6], [-120, 340, 8], [40, 380, 6]]; // rust holes in the roof: x, z, how big
  const DOWN = [0.22, -1, 0.14]; // (the light through them comes down on a slant)
  const LAMPS = [[0, 150], [0, 300], [0, 450]]; // the lamps, hanging down the middle: x, z
  const LAMP_H = 160; // (the rims of their shades: the bulbs just under)
  const DRAXAL = [36, 532]; // where he is (against the end wall): x, z
  // what's in the barn: boxes { x, h, z: [from, to], m (what it is) } - the bales (by the wall on your right as you
  // come in), the door (swung in against the wall on your left), the beams across under the roof, a crate at the end
  const BOXES = [
    { x: [206, 246], h: [0, 32], z: [28, 88], m: 'hay', seed: 1 },
    { x: [206, 246], h: [0, 32], z: [90, 150], m: 'hay', seed: 2 },
    { x: [208, 248], h: [32, 64], z: [56, 116], m: 'hay', seed: 3 },
    { x: [164, 204], h: [0, 32], z: [40, 100], m: 'hay', seed: 4 },
    { x: [-38, -34], h: [0, 136], z: [0, 66], m: 'door' },
    { x: [-246, -196], h: [0, 46], z: [480, 538], m: 'crate', seed: 5 },
    { x: [-240, -200], h: [46, 78], z: [494, 534], m: 'crate', seed: 6 },
    ...BARN.posts.slice(1, -1).map((z) => ({ x: [-BARN.half, BARN.half], h: BARN.beam, z: [z - 5, z + 5], m: 'beam' })),
  ];
  // oil drums, standing (by the wall on your left): { x, z, r, h }
  const DRUMS = [{ x: -224, z: 118, r: 16, h: 42 }, { x: -220, z: 152, r: 16, h: 42 }, { x: -186, z: 134, r: 16, h: 42 }];
  // the trail of blood he left on the way in, from the doorway to where he is now (drops: x, z, how big)
  const TRAIL = (() => {
    const out = [], rng = new NT.Utils.Random(5150);
    for (let z = 34; z < DRAXAL[1] - 14; z += 9 + rng.next() * 16) {
      const k = z / DRAXAL[1], x = -6 + (DRAXAL[0] + 6) * k * k + Math.sin(z * 0.02) * 16;
      out.push([x + rng.range(-5, 5), z, rng.range(1.4, 3.2) * (0.6 + k * 0.8)]);
      if (rng.chance(0.3)) out.push([x + rng.range(-9, 9), z + rng.range(-4, 4), rng.range(0.8, 1.6)]);
    }
    return out;
  })();

  // his blood on the wall behind him (shots 4, 5 and 6 see it), in his units - js/art/draxal-film.js's: the middle of
  // his face 0, 0 as he'd be sat up straight, v down, his face about 33 across, the floor 101 down
  const segDist = (u, v, a, b) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], t = clamp(((u - a[0]) * dx + (v - a[1]) * dy) / (dx * dx + dy * dy), 0, 1);
    return Math.hypot(u - a[0] - dx * t, v - a[1] - dy * t);
  };
  const PRINT = [-50, -30]; // (the middle of its palm)
  /**
   * How much of his blood's on the wall at (u, v), 0-1: where he steadied himself on it with his bloody hand, going
   * down - the print of it, fingers up, and the drag down from that, in toward him - and the runs down from it.
   */
  function wallBlood(u, v) {
    const pu = u - PRINT[0], pv = v - PRINT[1];
    if (pu < -15 || pu > 24 || pv < -18 || pv > 82) return 0;
    const n = noise2(u * 0.45, v * 0.45, 120);
    let a = 0;
    // the palm
    const e = Math.hypot(pu / 6, pv / 6.8);
    if (e < 1.08 + (n - 0.5) * 0.4) a = 0.92 - Math.max(0, e - 0.75) * 0.8;
    // the fingers, up from it, spread a little; the thumb out to the side
    for (const [fx, len, lean] of [[-4.3, 7, -0.3], [-1.4, 9, -0.1], [1.6, 8.6, 0.07], [4.3, 6.4, 0.24]]) {
      const t = (-pv - 4.5) / len;
      if (t < -0.4 || t > 1) continue;
      const cx = fx + lean * len * Math.max(0, t), half = 1.35 - Math.max(0, t) * 0.35 + (n - 0.5) * 0.4;
      if (Math.abs(pu - cx) < half) a = Math.max(a, t > 0.8 ? 0.62 : 0.85);
    }
    if (segDist(pu, pv, [-4.8, 1.5], [-10.6, -3.8]) < 1.55 + (n - 0.5) * 0.4) a = Math.max(a, 0.8);
    // the drag down from it: streaks, fading out, curving in toward him as he went down
    if (pv > 1 && pv < 52) {
      const k = (pv - 1) / 51, across = pu - k * k * 13, half = 6 - k * 1.8;
      if (Math.abs(across) < half + (n - 0.5) * 1.5) {
        const streak = 0.5 + 0.5 * Math.sin((across / half) * 7.5 + noise2(across * 0.4, pv * 0.04, 122) * 2.5);
        a = Math.max(a, (1 - k) * (0.35 + streak * 0.55) + (n - 0.5) * 0.2);
      }
    }
    // runs, straight down from the bottom of it, a drop at the end of each
    for (const [ru, len] of [[-3, 78], [2.4, 60], [5.2, 42]]) {
      if (Math.abs(pu - ru) < 0.62 && pv > 4 && pv < len) a = Math.max(a, 0.72);
      if (Math.hypot(pu - ru, (pv - len) / 1.5) < 1.15) a = Math.max(a, 0.82);
    }
    return clamp(a, 0, 1);
  }
  /** The same, finer where a pixel's more than a unit of his across (step: how many) - so the runs aren't lost. */
  function wallBloodAt(u, v, step) {
    if (step < 1) return wallBlood(u, v);
    let a = 0;
    for (const du of [-0.25, 0.25]) for (const dv of [-0.25, 0.25]) a += wallBlood(u + du * step, v + dv * step);
    return a / 4;
  }
  /** His blood over a colour (a: how much - thin, it's patchy; thick, it's dark, the ribs of the sheet still showing). */
  function bloodOn(c, a, rib, x, y) {
    if (a < 0.06 || a < bayer(x, y) * 0.75) return c;
    return shadeAt(K.blood, 0.12 + a * 0.42 + rib, x, y);
  }

  /** Where on the screen a camera R puts (X, h, Z). */
  function proj(R) {
    const d = (Z) => (Z - R.Z0) * R.dir;
    return { x: (X, Z) => R.vx + ((X - R.X0) * R.dir * R.f) / d(Z), y: (hh, Z) => R.vy + ((R.H0 - hh) * R.f) / d(Z), k: (Z) => R.f / d(Z) };
  }

  /** What a camera in the barn sees through the pixel (x, y): { kind, X, h, Z, d, n (the way it faces), box, drum }. */
  function look3d(R, x, y) {
    const B = BARN, rx = (R.dir * (x + 0.5 - R.vx)) / R.f, rh = -(y + 0.5 - R.vy) / R.f, rz = R.dir;
    let best = null, bd = Infinity;
    const take = (d, kind, n, extra) => {
      if (d > 1 && d < bd) {
        bd = d;
        best = Object.assign({ kind, d, X: R.X0 + rx * d, h: R.H0 + rh * d, Z: R.Z0 + rz * d, n }, extra);
      }
    };
    if (rh < 0) {
      const d = R.H0 / -rh, X = R.X0 + rx * d, Z = R.Z0 + rz * d;
      if (Math.abs(X) <= B.half && Z >= 0 && Z <= B.len) take(d, 'floor', [0, 1, 0]);
    }
    if (rx !== 0) {
      for (const side of [-1, 1]) {
        const d = (side * B.half - R.X0) / rx, hh = R.H0 + rh * d, Z = R.Z0 + rz * d;
        if (d > 0 && hh >= 0 && hh <= B.eave && Z >= 0 && Z <= B.len) take(d, 'side', [-side, 0, 0]);
      }
    }
    for (const Zw of [0, B.len]) {
      const d = (Zw - R.Z0) / rz, X = R.X0 + rx * d, hh = R.H0 + rh * d;
      if (d > 0 && Math.abs(X) <= B.half && hh >= 0 && hh <= roofAt(X)) take(d, Zw ? 'end' : 'front', [0, 0, Zw ? -1 : 1]);
    }
    // the roof's two slopes (side -1: x under 0)
    for (const s of [-1, 1]) {
      const den = rh + s * rx * SLOPE;
      if (den <= 0) continue;
      const d = (B.eave + (B.half - s * R.X0) * SLOPE - R.H0) / den, X = R.X0 + rx * d, Z = R.Z0 + rz * d;
      if (d > 0 && s * X >= 0 && Math.abs(X) <= B.half && Z >= 0 && Z <= B.len) {
        const m = Math.hypot(SLOPE, 1);
        take(d, 'roof', [(-s * SLOPE) / m, -1 / m, 0]);
      }
    }
    // the boxes (slab by slab)
    for (const b of BOXES) {
      let t0 = -Infinity, t1 = Infinity, ax = -1;
      const o = [R.X0, R.H0, R.Z0], dir = [rx, rh, rz], lim = [b.x, b.h, b.z];
      for (let i = 0; i < 3 && t0 <= t1; i++) {
        if (Math.abs(dir[i]) < 1e-9) {
          if (o[i] < lim[i][0] || o[i] > lim[i][1]) t0 = Infinity;
          continue;
        }
        let ta = (lim[i][0] - o[i]) / dir[i], tb = (lim[i][1] - o[i]) / dir[i];
        if (ta > tb) [ta, tb] = [tb, ta];
        if (ta > t0) {
          t0 = ta;
          ax = i;
        }
        t1 = Math.min(t1, tb);
      }
      if (t0 <= t1 && t0 > 1 && ax >= 0) {
        const n = [0, 0, 0];
        n[ax] = -Math.sign(dir[ax]);
        take(t0, 'box', n, { box: b });
      }
    }
    // the drums (upright: a round side, a flat top)
    for (const c of DRUMS) {
      const ox = R.X0 - c.x, oz = R.Z0 - c.z, A = rx * rx + rz * rz, Bq = 2 * (ox * rx + oz * rz), Cq = ox * ox + oz * oz - c.r * c.r;
      const disc = Bq * Bq - 4 * A * Cq;
      if (disc < 0) continue;
      const d = (-Bq - Math.sqrt(disc)) / (2 * A), hh = R.H0 + rh * d;
      if (hh >= 0 && hh <= c.h) take(d, 'drum', [(R.X0 + rx * d - c.x) / c.r, 0, (R.Z0 + rz * d - c.z) / c.r], { drum: c });
      if (rh < 0) {
        const dt = (c.h - R.H0) / rh;
        if (Math.hypot(R.X0 + rx * dt - c.x, R.Z0 + rz * dt - c.z) <= c.r) take(dt, 'drumTop', [0, 1, 0], { drum: c });
      }
    }
    return best;
  }

  /** How many world units one pixel spans there (fine lines fade, rather than shimmer, where they'd be too fine). */
  function footprint(R, s) {
    const d = s.d;
    if (s.kind === 'floor') return (d * d) / (R.H0 * R.f);
    if (s.kind === 'side') return (d * d) / (Math.max(10, Math.abs(Math.sign(s.X) * BARN.half - R.X0)) * R.f);
    if (s.kind === 'roof') return (d * d) / (Math.max(20, s.h - R.H0) * R.f);
    return d / R.f;
  }

  const holeAt = (X, Z) => HOLES.find(([hx, hz, r]) => Math.hypot(X - hx, (Z - hz) * 1.2) < r * (0.75 + noise2(X * 0.4, Z * 0.4, 91) * 0.5));

  // --- what the barn's made of, as it'd look lit ---------------------------------------------------------------------

  /** Timber: grain running along it (along: the world units along the grain; across: across it, 0-1). */
  function wood(along, across, x, y, seed, L0 = 0.48) {
    const g = noise2(along * 0.06, across * 9 + seed * 3, seed);
    let L = L0 + (g - 0.5) * 0.24 + (noise2(along * 0.4, across * 30, seed + 1) - 0.5) * 0.1;
    if (across < 0.14) L += 0.14;
    else if (across > 0.84) L -= 0.2;
    return shadeAt(K.timber, L, x, y);
  }

  /** Corrugated sheet: u across the ribs (world units), as lit at L0; con: how much the ribs show. */
  function sheet(u, L0, con, x, y, seed) {
    const k = (((u % 8) + 8) % 8) / 8;
    return shadeAt(K.steel, L0 + Math.sin(k * TAU) * 0.13 * con + (noise2(u * 0.05, seed, seed) - 0.5) * 0.08, x, y);
  }

  function floorColor(s, x, y, fp) {
    const { X, Z } = s, B = BARN;
    const n = fbm(X * 0.02, Z * 0.02, 71), m = noise2(X * 0.11, Z * 0.11, 72);
    let c, L = 0.42 + (n - 0.5) * 0.35 + (m - 0.5) * 0.14;
    if (Math.abs(X) < 96) {
      // boards laid down the middle, end to end
      const bw = 24, col = Math.floor((X + 96) / bw), fx = X + 96 - col * bw;
      const off = hash2(col, 73) * 60, row = Math.floor((Z + off) / 120), fz = Z + off - row * 120;
      if (Math.min(fx, bw - fx) < Math.max(0.7, fp * 0.45) || fz < Math.max(0.8, fp)) return shadeAt(K.dirt, 0.12, x, y);
      c = shadeAt(K.plank, 0.44 + (hash2(col, row + 74) - 0.5) * 0.16 + (noise2(X * 0.3, Z * 0.014, 75) - 0.5) * 0.22, x, y);
    } else c = shadeAt(K.dirt, L, x, y);
    // sand: blown in through the doorway (thick by it, thinning out in a fan), drifted along the foot of the walls
    const fan = (1 - Z / 250) * (1 - Math.abs(X) / (55 + Z * 0.8)) + (n - 0.5) * 0.55;
    const edge = (B.half - Math.abs(X)) / (14 + n * 18);
    if (fan > 0.16) c = shadeAt(K.sand, 0.36 + (fan - 0.16) * 0.9 + (m - 0.5) * 0.2, x, y);
    else if (edge < 1) c = shadeAt(K.sand, 0.24 + (1 - edge) * 0.25 + (m - 0.5) * 0.2, x, y);
    // straw, kicked out from the bales
    if (X > 120 && Z < 190) {
      const sv = noise2(X * 0.25 + Z * 0.1, Z * 0.3 - X * 0.05, 76);
      if (sv > 0.64) c = shadeAt(K.hay, 0.3 + (sv - 0.64) * 2.5, x, y);
    }
    // his blood: the trail in, and where he's been sitting in it
    for (const [bx, bz, br] of TRAIL) {
      if (Math.abs(Z - bz) > br + 1 || Math.abs(X - bx) > br * 1.6 + 1) continue;
      if (Math.hypot((X - bx) / 1.3, Z - bz) < br * (0.8 + m * 0.4)) c = shadeAt(K.blood, 0.25 + m * 0.4, x, y);
    }
    const pool = Math.hypot((X - DRAXAL[0] - 22) / 16, (Z - DRAXAL[1] + 2) / 7);
    if (pool < 1 + (n - 0.5) * 0.6) c = shadeAt(K.blood, pool < 0.5 ? 0.5 + m * 0.3 : 0.2 + m * 0.3, x, y);
    // dark down along the walls
    return c;
  }

  function sideColor(s, x, y, fp) {
    const { X, h, Z } = s, B = BARN;
    for (const p of B.posts) if (Math.abs(Z - p) < 7) return wood(h, Math.abs(Z - p - 7) / 14, x, y, 81, 0.44);
    if (h > B.girt[0] && h < B.girt[1]) return wood(Z, (B.girt[1] - h) / 10, x, y, 82, 0.46);
    let L = 0.4 - (h < 16 ? ((16 - h) / 16) * 0.14 : 0);
    // rust run down from the eaves, rib by rib
    const col = Math.floor(Z / 8) + (X > 0 ? 500 : 0);
    if (hash2(col, 83) < 0.28) {
      const len = 30 + hash2(col, 84) * 120, k = (h - (B.eave - len)) / len;
      if (k > 0 && bayer(x, y) < 0.85 * k) return shadeAt(K.rust, 0.25 + L * 0.7, x, y);
    }
    return sheet(Z, L, clamp(1.4 - fp / 4, 0, 1), x, y, X > 0 ? 85 : 86);
  }

  /** The two end walls: the one the doorway's in (Z 0), the one he's against (his blood on it). */
  function endColor(s, x, y, fp) {
    const c = endBare(s, x, y, fp);
    if (s.kind === 'front' || !c) return c;
    const W = WALL4, a = wallBloodAt((s.X - W.X) / W.U, (W.h - s.h) / W.U, fp / W.U); // (shot 4's the one that sees it)
    return a > 0 ? bloodOn(c, a, Math.sin(((((s.X % 8) + 8) % 8) / 8) * TAU) * 0.1, x, y) : c;
  }
  function endBare(s, x, y, fp) {
    const { X, h } = s, B = BARN, front = s.kind === 'front';
    if (front) {
      if (Math.abs(X) < B.door.half && h < B.door.top) return 0; // (the doorway: see through it)
      if (Math.abs(X) < B.door.half + 6 && h < B.door.top + 6) return shadeAt(K.steel, 0.3 + (h > B.door.top ? 0.08 : 0), x, y);
      if (Math.abs(X) < 16 && h > 228 && h < 262) return shadeAt(K.plank, 0.4 + (Math.floor(h / 8) & 1) * 0.06 - (Math.abs(X - (h - 245) * 0.9) < 2 ? 0.2 : 0), x, y); // (the hayloft door, from inside: braced)
    }
    // the timber frame on it: posts up it, the girt across
    if (Math.abs(Math.abs(X) - 125) < 6) return wood(h, (Math.abs(X) - 119) / 12, x, y, 87, 0.44);
    if (h > B.girt[0] && h < B.girt[1]) return wood(X, (B.girt[1] - h) / 10, x, y, 88, 0.46);
    if (roofAt(X) - h < 6) return wood(X, (roofAt(X) - h) / 6, x, y, 89, 0.36); // (the rafter at the end)
    let L = 0.4 - (h < 16 ? ((16 - h) / 16) * 0.14 : 0);
    const col = Math.floor((X + 1000) / 8) + (front ? 0 : 300);
    if (hash2(col, 90) < 0.22) {
      const len = 20 + hash2(col, 91) * 90, top = roofAt(X), k = (h - (top - len)) / len;
      if (k > 0 && bayer(x, y) < 0.8 * k) return shadeAt(K.rust, 0.25 + L * 0.7, x, y);
    }
    return sheet(X, L, clamp(1.4 - fp / 4, 0, 1), x, y, front ? 96 : 97);
  }

  function roofColor(s, x, y, fp) {
    const { X, Z } = s, B = BARN;
    for (const p of B.posts) if (Math.abs(Z - p) < 5) return wood(X, Math.abs(Z - p + 5) / 10, x, y, 98, 0.36);
    if (Math.abs(X) < 6) return wood(Z, (X + 6) / 12, x, y, 99, 0.34);
    for (const px of [70, 160]) if (Math.abs(Math.abs(X) - px) < 4) return wood(Z, (Math.abs(X) - px + 4) / 8, x, y, 100, 0.3);
    for (const [hx, hz, r] of HOLES) if (Math.hypot(X - hx, Z - hz) < r * 2.4) return shadeAt(K.rust, 0.2 + noise2(X * 0.3, Z * 0.3, 101) * 0.5, x, y);
    return sheet(Z, 0.32, clamp(1.4 - fp / 5, 0, 1), x, y, 102);
  }

  function boxColor(s, x, y) {
    const b = s.box, { X, h, Z, n } = s;
    if (b.m === 'beam') return wood(X, n[1] ? 0.95 : (b.h[1] - h) / 10, x, y, 103, n[1] < 0 ? 0.3 : 0.44);
    if (b.m === 'door') return n[0] ? shadeAt(K.plank, 0.5 + (Math.floor(h / 26) & 1) * 0.04 - (h % 26 < 1.2 ? 0.25 : 0) + (noise2(Z * 0.08, h * 0.5, 104) - 0.5) * 0.2, x, y) : shadeAt(K.plank, 0.32, x, y);
    if (b.m === 'crate') {
      const u = n[0] ? Z : X, k = (((h + b.seed * 7) % 15) + 15) % 15;
      return shadeAt(K.plank, (n[1] ? 0.56 : 0.46) + (k < 1.2 ? -0.22 : 0) + (noise2(u * 0.1, h * 0.4, b.seed) - 0.5) * 0.2, x, y);
    }
    // a hay bale: straw going along it, the twine round it
    const along = n[0] ? Z : X, across = n[1] ? X : h, top = n[1] > 0;
    const len = b.z[1] - b.z[0], fz = (Z - b.z[0]) / len;
    if (Math.abs(fz - 0.3) < 0.02 || Math.abs(fz - 0.7) < 0.02) return shadeAt(K.hay, 0.12, x, y);
    const st = noise2(along * 0.08, across * 1.1, b.seed + 105), fl = hash2(Math.floor(along * 1.5), Math.floor(across * 2));
    return shadeAt(K.hay, (top ? 0.6 : 0.46) + (st - 0.5) * 0.4 + (fl - 0.5) * 0.18, x, y);
  }

  function drumColor(s, x, y) {
    const c = s.drum, { h } = s;
    if (s.kind === 'drumTop') {
      const r = Math.hypot(s.X - c.x, s.Z - c.z);
      if (r > c.r - 2) return shadeAt(K.drum, 0.55, x, y);
      if (Math.hypot(s.X - c.x - 6, s.Z - c.z) < 2.4) return shadeAt(K.steel, 0.3, x, y);
      return shadeAt(K.drum, 0.38 + (noise2(s.X * 0.2, s.Z * 0.2, 106) - 0.5) * 0.15, x, y);
    }
    let L = 0.44 + (noise2(s.X * 0.15, h * 0.1, 107) - 0.5) * 0.15;
    if (Math.abs(h - 14) < 1.5 || Math.abs(h - 28) < 1.5) L += h % 14 < 0.5 ? 0.15 : -0.12; // (its hoops)
    if (h > c.h - 2) L += 0.12;
    if (noise2(s.X * 0.2 + h * 0.05, h * 0.2, 108) > 0.68) return shadeAt(K.rust, 0.5, x, y);
    return shadeAt(K.drum, L, x, y);
  }

  function roomColor(s, x, y, fp) {
    switch (s.kind) {
      case 'floor': return floorColor(s, x, y, fp);
      case 'side': return sideColor(s, x, y, fp);
      case 'front': case 'end': return endColor(s, x, y, fp);
      case 'roof': return roofColor(s, x, y, fp);
      case 'box': return boxColor(s, x, y);
      default: return drumColor(s, x, y);
    }
  }

  // --- the light in the barn: worked out from where each thing is, and the way it faces -------------------------

  // the sky out past the doorway, as points of light (the storm's light: from everywhere out there, most from up high)
  const SKY = [];
  for (const sx of [-70, 0, 70]) for (const sh of [230, 380]) SKY.push([sx, sh, -230]);
  const SKY_MAIN = [0, 300, -230]; // (where your shadow's thrown from)

  /** Does the light from L get to P: in through the doorway, and not stopped by the door (swung in on its left)? */
  function seen(P, L) {
    const t = -P[2] / (L[2] - P[2]);
    if (!(t > 0 && t < 1)) return false;
    const Xc = P[0] + (L[0] - P[0]) * t, hc = P[1] + (L[1] - P[1]) * t;
    if (Math.abs(Xc) >= BARN.door.half || hc < 0 || hc >= BARN.door.top) return false;
    const u = (-34 - P[0]) / (L[0] - P[0]);
    if (u > 0 && u < 1) {
      const Z = P[2] + (L[2] - P[2]) * u, hh = P[1] + (L[1] - P[1]) * u;
      if (Z > 0 && Z < 66 && hh < 136) return false;
    }
    return true;
  }

  function doorLight(P, n) {
    if (P[2] <= 0.5) return 0;
    let sum = 0;
    for (const L of SKY) {
      if (!seen(P, L)) continue;
      const dx = L[0] - P[0], dh = L[1] - P[1], dz = L[2] - P[2], d = Math.hypot(dx, dh, dz);
      const facing = (n[0] * dx + n[1] * dh + n[2] * dz) / d;
      if (facing > 0) sum += facing;
    }
    return ((sum / SKY.length) * 2.6) / (1 + Math.pow(P[2] / 230, 2));
  }

  /** The light down through the rust holes in the roof: a spot where it lands. */
  function holeLight(P, n) {
    let sum = 0;
    const m = Math.hypot(DOWN[0], DOWN[1], DOWN[2]), facing = (-n[0] * DOWN[0] - n[1] * DOWN[1] - n[2] * DOWN[2]) / m;
    if (facing <= 0) return 0;
    for (const [hx, hz, r0] of HOLES) {
      const t = roofAt(hx) - P[1];
      if (t <= 0) continue;
      const X = P[0] - DOWN[0] * t, Z = P[2] - DOWN[2] * t, r = r0 + t * 0.05, d = Math.hypot(X - hx, Z - hz);
      if (d < r) sum += facing * 0.85 * smooth((r - d) / (r * 0.6));
    }
    return sum;
  }

  /** The lamps (on): each a cone of light down from under its shade, and a little up past it. */
  function lampLight(P, n) {
    let sum = 0;
    for (const [lx, lz] of LAMPS) {
      const dx = lx - P[0], dh = LAMP_H - 4 - P[1], dz = lz - P[2], d = Math.hypot(dx, dh, dz);
      const cone = dh > 0 ? smooth((dh / d - 0.08) / 0.5) : 0.1;
      const facing = (n[0] * dx + n[1] * dh + n[2] * dz) / d;
      if (facing > 0) sum += (facing * (0.15 + cone) * 1.25) / (1 + Math.pow(d / 200, 2));
    }
    return sum;
  }

  /** The barn from a camera R, as if lit (art), the light without the lamps (dark), and with them (lamps: if R.lamps). */
  function room(R) {
    return banded('room' + R.name, R.h, 2, () => ({ art: new PixelBuffer(R.w, R.h), dark: new PixelBuffer(R.w, R.h), lamps: R.lamps ? new PixelBuffer(R.w, R.h) : null }), (st, y) => {
      for (let x = 0; x < R.w; x++) {
        const s = look3d(R, x, y);
        if (!s) continue;
        if (s.kind === 'roof' && holeAt(s.X, s.Z)) {
          // a rust hole: the storm's sky through it (its light its own: white in the light, so nothing darkens it)
          st.art.set(x, y, K.haze[6]);
          st.dark.set(x, y, WHITE);
          if (st.lamps) st.lamps.set(x, y, WHITE);
          continue;
        }
        const c = roomColor(s, x, y, footprint(R, s));
        if (!c) continue;
        st.art.set(x, y, c);
        const P = [s.X, s.h, s.Z];
        const d = level(doorLight(P, s.n) + holeLight(P, s.n), DOOR_RGB, x, y);
        if (d) st.dark.set(x, y, d);
        if (st.lamps) {
          const l = level(lampLight(P, s.n), LAMP_RGB, x, y);
          if (l) st.lamps.set(x, y, l);
        }
      }
    }, (st) => ({ art: st.art.toCanvas(), dark: st.dark.toCanvas(), lamps: st.lamps ? st.lamps.toCanvas() : null }));
  }

  /** How much of the beam down through a rust hole a point in the air is in (0-1). */
  function beamAt(P) {
    let sum = 0;
    const m = Math.hypot(DOWN[0], DOWN[1], DOWN[2]), D = [DOWN[0] / m, DOWN[1] / m, DOWN[2] / m];
    for (const [hx, hz, r0] of HOLES) {
      const H = [hx, roofAt(hx), hz], v = [P[0] - H[0], P[1] - H[1], P[2] - H[2]], t = v[0] * D[0] + v[1] * D[1] + v[2] * D[2];
      if (t <= 0) continue;
      const dd = Math.hypot(v[0] - D[0] * t, v[1] - D[1] * t, v[2] - D[2] * t), r = r0 * 0.8 + t * 0.05;
      if (dd < r) sum += 1 - dd / r;
    }
    return sum;
  }

  /** How far into a lamp's cone of light a point in the air is (0-1). */
  function coneAt(P) {
    let sum = 0;
    for (const [lx, lz] of LAMPS) {
      const below = LAMP_H - 6 - P[1];
      if (below <= 0) continue;
      const hd = Math.hypot(P[0] - lx, P[2] - lz), rc = below * 0.72 + 8;
      if (hd < rc) sum += (1 - hd / rc) * (1 - hd / rc) / (1 + below / 90);
    }
    return sum;
  }

  /**
   * The same light in the air (dust in it): along the way from the camera through each pixel, how much of it's lit -
   * by the storm through the doorway, the beams down through the holes, and (cones) the lamps'. At half size, dithered;
   * added over everything (blend 'lighter'). amount(x, y): how much (for the dust: it shows where the light is).
   */
  function shafts(R) {
    const w = R.w / 2, h = R.h / 2, N = 12;
    return banded('shafts' + R.name, h, 1, () => ({ air: new PixelBuffer(w, h), cones: R.lamps ? new PixelBuffer(w, h) : null, amount: new Float32Array(w * h) }), (st, y) => {
      for (let x = 0; x < w; x++) {
        const s = look3d(R, x * 2 + 1, y * 2 + 1), end = s ? s.d : 900;
        const rx = (R.dir * (x * 2 + 1.5 - R.vx)) / R.f, rh = -(y * 2 + 1.5 - R.vy) / R.f;
        let lit = 0, cone = 0;
        for (let i = 0; i < N; i++) {
          const d = 12 + (end - 12) * ((i + hash2(x * 31 + i, y) * 0.9) / N);
          const P = [R.X0 + rx * d, R.H0 + rh * d, R.Z0 + R.dir * d];
          if (seen(P, SKY_MAIN)) lit += 1 / (1 + Math.pow(P[2] / 170, 2));
          lit += beamAt(P) * 0.75;
          if (st.cones) cone += coneAt(P);
        }
        st.amount[y * w + x] = lit / N;
        for (const [buf, v, col, k] of [[st.air, lit / N, DOOR_RGB, 0.3], [st.cones, cone / N, LAMP_RGB, 0.34]]) {
          if (!buf) continue;
          const t = clamp(v * 1.3, 0, 1) * 3;
          let b = Math.floor(t);
          if (t - b > bayer(x, y)) b++;
          if (b > 0) buf.set(x, y, rgb(((col.r * b) / 3) * k, ((col.g * b) / 3) * k, ((col.b * b) / 3) * k));
        }
      }
    }, (st) => {
      const air = st.air.toCanvas();
      air.amount = (px, py) => {
        const x = Math.floor(px / 2), y = Math.floor(py / 2);
        return x < 0 || y < 0 || x >= w || y >= h ? 0 : st.amount[y * w + x];
      };
      return { air, cones: st.cones ? st.cones.toCanvas() : null };
    });
  }

  /** A lamp: its green enamel shade (w across the rim), the cord up from it; lit (its bulb on, the shade's inside lit). */
  function lampSprite(w, on) {
    return keep('lamp' + w + ':' + on, () => {
      const hgt = Math.round(w * 0.5), cord = Math.round(w * 1.6), W = w + 4, H = cord + hgt + Math.round(w * 0.3) + 2;
      const buf = new PixelBuffer(W, H), cx = W / 2;
      for (let y = 0; y < cord; y++) buf.set(Math.floor(cx), y, K.ink[2 + (y & 1)]);
      for (let y = 0; y < hgt; y++) {
        const t = y / (hgt - 1), half = (w / 2) * (0.28 + 0.72 * Math.pow(t, 0.7));
        for (let x = 0; x < W; x++) {
          const u = (x + 0.5 - cx) / half;
          if (Math.abs(u) > 1) continue;
          const L = 0.4 - u * 0.25 + (1 - t) * 0.08 + (y === hgt - 1 ? 0.18 : 0);
          buf.set(x, cord + y, shadeAt(K.enamel, L, x, y));
        }
      }
      const bulbY = cord + hgt, bw = Math.max(2, Math.round(w * 0.22)), bh = Math.max(2, Math.round(w * 0.24));
      for (let y = 0; y < bh; y++) {
        for (let x = 0; x < W; x++) {
          const u = (x + 0.5 - cx) / (bw / 2), v = (y + 0.5) / bh;
          if (u * u + v * v > 1.05) continue;
          buf.set(x, bulbY + y, on ? (u * u + v * v < 0.4 ? WHITE : Color.toInt('#fff0c8')) : shadeAt(K.steel, 0.45 - v * 0.2, x, y));
        }
      }
      if (on) for (let x = 0; x < W; x++) if (buf.get(x, bulbY - 1)) buf.set(x, bulbY - 1, Color.toInt('#ffe2a8')); // (its inside, lit)
      buf.outline((c) => Color.darkenInt(c, 0.45));
      return { canvas: buf.toCanvas(), x: cx, y: bulbY + bh / 2 };
    });
  }

  /** Draw a lamp hanging at (X, Z), seen by camera p. */
  function drawLamp(ctx, p, X, Z, on) {
    const k = p.k(Z), w = Math.max(6, Math.round(26 * k / 2) * 2), L = lampSprite(w, on);
    ctx.drawImage(L.canvas, Math.round(p.x(X, Z) - L.x), Math.round(p.y(LAMP_H - 6, Z) - L.y));
  }

  // =================================================================================================================
  // shot 1: close on the padlock (at half size: each of its pixels two of the screen's)
  // =================================================================================================================

  const S1 = { w: 340, h: 200, edge: 206, frame: 230, lock: [214, 78] }; // (edge: where the door stops; frame: where its steel frame does; lock: where the shackle hangs from)
  const LX1 = -0.6, LY1 = -0.8; // (the way to the light: up, on the left)

  function door1() {
    return keep('door1', () => {
      const { w, h, edge, frame, lock } = S1, buf = new PixelBuffer(w, h);
      const grainOf = coarse(w, h + 9 * 37, 2, (x, y) => noise2(x * 0.016, y * 0.42, 3) * 0.65 + noise2(x * 0.05, y * 0.8, 4) * 0.35); // (each board's its own stretch of it: 37 further down)
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const L0 = 0.58 - (x / w) * 0.1 - (y / h) * 0.18;
          let c;
          if (x < edge) {
            // the door: boards across it, 26 high, the grain along them; a knot here and there
            const yy = y + 8, row = Math.floor(yy / 26), fy = yy - row * 26;
            if (fy === 0) c = K.plank[0];
            else if (fy === 1 && hash2(x >> 1, row * 3) < 0.55) c = shadeAt(K.sand, 0.4 + hash2(x, y) * 0.45, x, y); // (sand, along the top of the board)
            else {
              let L = L0 + (hash2(row, 7) - 0.5) * 0.14 + (grainOf(x, y + row * 37) - 0.5) * 0.4;
              if (fy <= 2) L += 0.16;
              if (fy >= 24) L -= 0.18;
              const kx = 24 + hash2(row, 11) * 150, ky = row * 26 - 8 + 13, kd = Math.hypot((x - kx) / 5.5, (y - ky) / 2.8);
              if (kd < 1) L -= 0.32 * (1 - kd) + 0.08;
              else if (kd < 2.2) L += 0.06 * Math.sin(kd * 8);
              if (x > edge - 4) L -= 0.07 * (x - (edge - 4));
              c = shadeAt(K.plank, L, x, y);
            }
          } else if (x < edge + 2) c = K.ink[1]; // (the crack between the door and its frame)
          else if (x < frame) {
            // the doorway's steel frame: brushed, rust run down it
            const u = x - edge - 2, n = noise2(x * 0.6, y * 0.03, 8);
            c = shadeAt(K.steel, 0.42 + (n - 0.5) * 0.12 - (u === 0 ? 0.12 : 0) + (u === 1 ? 0.14 : 0) - (x === frame - 1 ? 0.18 : 0) - (y / h) * 0.08, x, y);
            if (hash2(x, 21) < 0.25 && noise2(x, y * 0.05, 9) > 0.55) c = shadeAt(K.rust, 0.4 + n * 0.4, x, y);
          } else {
            // the barn's wall: corrugated, ribs going up it, rust running down them
            const k = (x - frame) % 9, prof = [0.18, 0.3, 0.44, 0.56, 0.62, 0.58, 0.46, 0.34, 0.24][k], col = Math.floor((x - frame) / 9);
            c = shadeAt(K.steel, prof + (noise2(x * 0.08, y * 0.02, 12) - 0.5) * 0.12 - (y / h) * 0.06, x, y);
            if (hash2(col, 31) < 0.45 && k > 1 && k < 7) {
              const y0 = 20 + hash2(col, 32) * 90, len = 20 + hash2(col, 33) * 80;
              if (y > y0 && y < y0 + len && bayer(x, y) < 0.75 - ((y - y0) / len) * 0.6) c = shadeAt(K.rust, 0.3 + prof * 0.8, x, y);
            }
          }
          buf.set(x, y, c);
        }
      }
      // a nail at each end of each board, rust run down from it
      for (let row = 0; row * 26 - 8 < h; row++) {
        const cy = row * 26 - 8 + 13;
        for (const nx of [12, edge - 14]) {
          buf.set(nx, cy, K.steel[5]);
          buf.set(nx + 1, cy, K.steel[3]);
          buf.set(nx, cy + 1, K.steel[3]);
          buf.set(nx + 1, cy + 1, K.steel[1]);
          for (let k = 2; k < 9; k++) if (bayer(nx, cy + k) < 0.7 - k * 0.07) buf.set(nx + (k & 1), cy + k, K.rust[k < 5 ? 2 : 1]);
        }
      }
      // the hasp: a strap bolted to the door, its hinge, and the leaf over the frame with the staple through it
      const [lx, ly] = lock;
      const plate = (x0, y0, x1, y1, base) => {
        for (let y = y0; y < y1; y++) {
          for (let x = x0; x < x1; x++) {
            let L = base + (noise2(x * 0.3, y * 0.3, 14) - 0.5) * 0.08;
            if (y === y0) L += 0.22;
            else if (y === y1 - 1) L -= 0.22;
            if (x === x0) L += 0.1;
            else if (x === x1 - 1) L -= 0.16;
            buf.set(x, y, shadeAt(K.steel, L, x, y));
          }
        }
        for (let x = x0 + 2; x <= x1; x++) buf.set(x, y1, K.ink[2]); // (its shadow under it)
        for (let y = y0 + 2; y <= y1; y++) buf.set(x1, y, K.ink[2]);
      };
      plate(lx - 82, ly - 11, lx - 28, ly + 1, 0.46);
      for (const bx of [lx - 74, lx - 56, lx - 38]) {
        buf.set(bx, ly - 6, K.steel[6]);
        buf.set(bx + 1, ly - 6, K.steel[4]);
        buf.set(bx, ly - 5, K.steel[4]);
        buf.set(bx + 1, ly - 5, K.steel[2]);
      }
      for (let y = ly - 14; y < ly + 4; y++) {
        for (let x = lx - 28; x < lx - 22; x++) {
          const u = (x - (lx - 25)) / 3;
          buf.set(x, y, shadeAt(K.steel, 0.5 - u * 0.3 + (1 - u * u) * 0.12 - ((y - ly) & 3 ? 0 : 0.1), x, y));
        }
      }
      plate(lx - 22, ly - 13, lx + 12, ly + 3, 0.5);
      for (let y = ly - 10; y < ly; y++) for (let x = lx - 3; x < lx + 3; x++) buf.set(x, y, K.ink[0]); // (the slot the staple comes through)
      return buf.toCanvas();
    });
  }

  /** The staple's front edge: in front of the lock's shackle where it goes through it. */
  function staple1() {
    return keep('staple1', () => {
      const buf = new PixelBuffer(6, 16);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 6; x++) buf.set(x, y, shadeAt(K.steel, 0.62 - x * 0.09 + (y === 0 ? 0.2 : 0), x, y));
      buf.outline(K.ink[1]);
      return buf.toCanvas();
    });
  }

  /** The padlock: brass, a steel shackle; popped (its shackle sprung, the body dropped a little off it). Its shackle's middle at (ax, ay). */
  function lock1(popped) {
    return keep('lock1:' + popped, () => {
      const w = 46, h = 72, ax = 23, ay = 16, buf = new PixelBuffer(w, h), drop = popped ? 5 : 0;
      const top = ay + 18 + drop, bot = top + 28, x0 = ax - 16, x1 = ax + 16;
      // the shackle: a U of steel bar, round in section
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const dx = x + 0.5 - ax, dy = y + 0.5 - ay;
          let t = null, nx = 0, ny = 0;
          if (dy <= 0) {
            const r = Math.hypot(dx, dy);
            if (r >= 6.5 && r <= 11.5) {
              t = (r - 9) / 2.5;
              nx = dx / r;
              ny = dy / r;
            }
          } else if (y < top + 2) {
            for (const side of [-1, 1]) {
              const u = (dx - side * 9) / 2.5;
              if (Math.abs(u) <= 1 && (side < 0 || !popped || y < top - 2)) {
                t = u;
                nx = 1;
              }
            }
          }
          if (t === null) continue;
          const lit = t * (nx * LX1 + ny * LY1);
          buf.set(x, y, shadeAt(K.steel, 0.5 + lit * 0.45 + (1 - Math.abs(t)) * 0.18, x, y));
        }
      }
      // the body: brass, bevelled, an engraved line round it, the keyhole
      const hx = ax, hy = top + 13;
      for (let y = top; y < bot; y++) {
        for (let x = x0; x < x1; x++) {
          const cx = Math.min(x - x0, x1 - 1 - x), cy = Math.min(y - top, bot - 1 - y);
          if (cx + cy < 3 && Math.hypot(3 - cx, 3 - cy) > 3.2) continue; // (round corners)
          let L = 0.52 + (noise2(x * 0.5, y * 0.08, 15) - 0.5) * 0.1 - ((y - top) / 28) * 0.1;
          if (y - top < 2) L += 0.24;
          else if (bot - 1 - y < 2) L -= 0.26;
          if (x - x0 < 2) L += 0.14;
          else if (x1 - 1 - x < 2) L -= 0.2;
          if (cx === 3 || cy === 3) L -= 0.1;
          const r = Math.hypot(x + 0.5 - hx, y + 0.5 - hy);
          if (r < 5.4 && r > 3.2) L += (x + 0.5 - hx) + (y + 0.5 - hy) < 0 ? 0.16 : -0.14; // (the ring round the keyhole)
          buf.set(x, y, shadeAt(K.brass, L, x, y));
        }
      }
      for (let y = hy - 3; y < hy + 6; y++) {
        for (let x = hx - 3; x < hx + 3; x++) {
          if (Math.hypot(x + 0.5 - hx, y + 0.5 - (hy - 0.5)) < 2.2 || (y >= hy && Math.abs(x + 0.5 - hx) < 1)) buf.set(x, y, K.ink[0]);
        }
      }
      buf.outline((c) => Color.darkenInt(c, 0.4));
      return { canvas: buf.toCanvas(), ax, ay, hole: [0, hy - ay] };
    });
  }

  /** The strange key, its bow toward you: a six-sided ring round a violet stone, turned `turn` (radians), `s` big. */
  function key1(turn, s) {
    return keep('key1:' + turn + ':' + s, () => {
      const size = Math.ceil(26 * s) | 1, buf = new PixelBuffer(size, size), c = size / 2;
      const cs = Math.cos(-turn), sn = Math.sin(-turn);
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const px = (x + 0.5 - c) / s, py = (y + 0.5 - c) / s, r = Math.hypot(px, py);
          const u = px * cs - py * sn, v = px * sn + py * cs;
          let hx = 0;
          for (let k = 0; k < 6; k++) hx = Math.max(hx, u * Math.cos((k * Math.PI) / 3) + v * Math.sin((k * Math.PI) / 3));
          if (hx > 11.2) continue;
          if (hx > 6.6) {
            // the ring: bevelled, catching the light along its outer edge up on the left
            const t = (hx - 8.9) / 2.3, out = r ? (px * LX1 + py * LY1) / r : 0;
            buf.set(x, y, shadeAt(K.bronze, 0.55 + t * out * 0.5 - (hx > 10.5 ? 0.12 : 0) + (hash2(x, y) - 0.5) * 0.06, x, y));
          } else if (r < 5.3) {
            // the stone: a dome, lit up on the left
            const nz = Math.sqrt(Math.max(0, 1 - (r / 5.3) ** 2));
            buf.set(x, y, shadeAt(K.gem, 0.22 + nz * 0.32 + ((px * LX1 + py * LY1) / 5.3) * 0.4, x, y));
          } else buf.set(x, y, shadeAt(K.bronze, 0.22, x, y)); // (its setting)
        }
      }
      buf.set(Math.round(c - 2 * s), Math.round(c - 2 * s), K.gem[6]); // (a glint on the stone)
      buf.outline((col) => Color.darkenInt(col, 0.45));
      return buf.toCanvas();
    });
  }

  // your hand on the key, in the key's frame (the bow's middle 0, 0; v down, toward your wrist), in round bits - each
  // [from, to, how thick at one end, at the other, wrapped?], back to front. Behind the bow: your fist, your other
  // fingers curled under, your forefinger curled up round behind it. In front of it: your thumb, its nail toward you.
  // Your arm goes on down from your wrist to your elbow, out of the shot - where it stays, as your hand turns
  const FIST1 = [
    [[-4, 37], [8, 43], 9.5, 10.5, true],
    [[-12.5, 31], [-11.5, 42], 5, 5.4, false],
    [[-1, 1], [-7.5, 11], 3.7, 4.2, false], [[-7.5, 11], [-11.5, 23], 4.2, 4.7, false], [[-11.5, 23], [-6, 33], 4.7, 5.4, false],
  ];
  const THUMB1 = [[[3.2, 2.5], [8.5, 16], 3.9, 4.6, false], [[8.5, 16], [13, 31], 4.6, 6.2, false]];
  const WRIST1 = [3, 50], ELBOW1 = [-40, 150]; // (the elbow: from the bow's middle, on the screen - it doesn't turn)

  /** Your hand holding the key, turned with it ('back': behind the bow; 'front': your thumb). { canvas, x, y: the bow's middle on it }. */
  function hand1(part, turn, s, wraps) {
    return keep('hand1:' + part + ':' + turn + ':' + s + ':' + (wraps ? wraps.join(',') : ''), () => {
      const ct = Math.cos(turn), st = Math.sin(turn);
      const elbow = [ELBOW1[0] * ct + ELBOW1[1] * st, -ELBOW1[0] * st + ELBOW1[1] * ct]; // (in the key's frame)
      const bits = part === 'front' ? THUMB1 : [[WRIST1, elbow, 10.5, 12, true], ...FIST1];
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const [A, B, ra, rb] of bits) {
        for (const [P, r] of [[A, ra], [B, rb]]) {
          const sx = (P[0] * ct - P[1] * st) * s, sy = (P[0] * st + P[1] * ct) * s;
          x0 = Math.min(x0, sx - r * s - 2);
          x1 = Math.max(x1, sx + r * s + 2);
          y0 = Math.min(y0, sy - r * s - 2);
          y1 = Math.max(y1, sy + r * s + 2);
        }
      }
      x0 = Math.floor(x0);
      y0 = Math.floor(y0);
      const w = Math.ceil(x1) - x0, h = Math.ceil(y1) - y0, buf = new PixelBuffer(w, h);
      const wrap = wraps ? ints([Color.mix(wraps[0], '#000000', 0.45), wraps[0], wraps[1], wraps[2], Color.mix(wraps[2], '#ffffff', 0.3)]) : null;
      bits.forEach(([A, B, ra, rb, wrapped], i) => {
        const bx = B[0] - A[0], by = B[1] - A[1], bl = bx * bx + by * by, len = Math.sqrt(bl), nail = part === 'front' && i === 0;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const px = (x + x0 + 0.5) / s, py = (y + y0 + 0.5) / s, u = px * ct + py * st, v = -px * st + py * ct;
            const k = clamp(((u - A[0]) * bx + (v - A[1]) * by) / bl, 0, 1), qx = u - A[0] - bx * k, qy = v - A[1] - by * k;
            const d = Math.hypot(qx, qy), r = ra + (rb - ra) * k;
            if (d > r) continue;
            const nu = qx / r, nv = qy / r, nz = Math.sqrt(Math.max(0, 1 - nu * nu - nv * nv));
            const nx = nu * ct - nv * st, ny = nu * st + nv * ct; // (back the way it's turned: the light doesn't turn with it)
            let L = 0.36 + nz * 0.26 + (nx * LX1 + ny * LY1) * 0.36;
            if (buf.get(x, y) && r - d < 0.9 / s + 0.3) L -= 0.2; // (its edge, where it's over another bit of you)
            const along = k * len, across = (qy * bx - qx * by) / len;
            if (nail && along < 4.6 && Math.abs(across) < 1.5 - Math.max(0, 1 - along) * 0.6) L += along > 3.9 ? -0.1 : 0.16; // (the nail, the line at its root)
            if (wrapped && wrap) buf.set(x, y, shadeAt(wrap, L + ((((along + across * 0.35) % 4.4) + 4.4) % 4.4 < 1.5 ? -0.12 : 0.04), x, y));
            else buf.set(x, y, shadeAt(K.skin, L, x, y));
          }
        }
      });
      buf.outline((col) => Color.darkenInt(col, 0.45));
      return { canvas: buf.toCanvas(), x: -x0, y: -y0 };
    });
  }

  // =================================================================================================================
  // shot 2: outside, behind you - the barn's front, its door, the storm
  // =================================================================================================================

  // the camera's out in front of the barn, looking at it (z away from the camera; the front's at z 300, where a world
  // unit's a pixel)
  const R2 = { w: 680, h: 400, vx: 340, vy: 176, X0: -16, H0: 104, f: 300, wall: 300 };
  const x2 = (X, Z) => R2.vx + ((X - R2.X0) * R2.f) / Z, y2 = (hh, Z) => R2.vy + ((R2.H0 - hh) * R2.f) / Z;
  const DOOR2 = { x0: Math.round(x2(-34, 300)), x1: Math.round(x2(34, 300)), top: Math.round(y2(136, 300)), foot: Math.round(y2(0, 300)) };
  const driftAt = (X) => (Math.abs(X) < 46 ? 1 : Math.max(0, 16 - Math.min(Math.abs(X + 250), Math.abs(X - 250)) * 0.1) + 4 + Math.sin(X * 0.13) * 2);

  /** The barn's front, as it is out in the storm: corrugated, the window, the vent, the lamp over the door (not lit). */
  function wallFront(X, hh, x, y) {
    const B = BARN, ax = Math.abs(X);
    let L = 0.46 + (hh / 320) * 0.08;
    if (hh < driftAt(X)) return shadeAt(K.sand, 0.72 - (driftAt(X) - hh) * 0.02, x, y); // (sand drifted against it)
    if (roofAt(X) - hh < 5) return shadeAt(K.steel, 0.18, x, y); // (the trim along the roof's edge)
    if (ax > B.half - 5) return shadeAt(K.steel, 0.56 - (ax > B.half - 1.5 ? 0.3 : 0), x, y); // (the corner trim)
    if (hh < 5 || (ax < 46 && hh < 8)) return shadeAt(K.haze, hh > 3 && hh < 5 ? 0.42 : 0.3, x, y); // (the concrete at its foot, the step)
    if (ax < B.door.half + 5 && hh < B.door.top + 5) return shadeAt(K.steel, ax > B.door.half + 3.5 || hh > B.door.top + 3.5 ? 0.16 : 0.3, x, y); // (the door's frame)
    if (ax < 7 && hh > 146 && hh < 156) return shadeAt(K.enamel, 0.3 + (156 - hh) * 0.04, x, y); // (the lamp)
    if (ax < 2 && hh >= 140 && hh <= 146) return K.steel[1];
    if (X > -197 && X < -157 && hh > 74 && hh < 116) {
      // the window: dusty, cross-paned, a glint across it
      if (X < -194 || X > -160 || hh < 77 || hh > 113 || Math.abs(X + 177) < 1.5 || Math.abs(hh - 95) < 1.5) return shadeAt(K.steel, 0.22, x, y);
      return shadeAt(K.haze, 0.14 + noise2(X * 0.3, hh * 0.3, 41) * 0.18 + (Math.abs(X + 177 - (hh - 95) * 0.8) < 3 ? 0.14 : 0), x, y);
    }
    if (X > 148 && X < 176 && hh > 120 && hh < 138) return shadeAt(K.steel, (Math.floor(hh) % 4 < 2 ? 0.4 : 0.14) + (X < 150 || X > 174 ? -0.1 : 0), x, y); // (the vent)
    if (ax < 16 && hh > 232 && hh < 262) {
      // the hayloft door up in the gable: shut, braced with an X
      if (ax > 14 || hh < 234 || hh > 260 || Math.abs(Math.abs(X) - (hh - 247) * 0.95) < 1.5) return shadeAt(K.plank, 0.22, x, y);
      return shadeAt(K.plank, 0.42 + (Math.floor(hh / 7) & 1) * 0.05, x, y);
    }
    if (hh > 103 && hh < 106) L -= hh < 104.5 ? 0.12 : -0.06; // (where one sheet laps over the next)
    const seam = (((X + 1000) % 84) + 84) % 84;
    if (seam < 1.3) L -= 0.15;
    else if (seam < 2.6 && Math.floor(hh) % 14 === 0) L += 0.25; // (rivets along the seam)
    // rust: run down from the roof's edge and the seams, and up from the foot
    const col = Math.floor((X + 1000) / 7);
    if (hash2(col, 42) < 0.3) {
      const len = 14 + hash2(col, 43) * 70, k = (hh - (roofAt(X) - len)) / len;
      if (k > 0 && bayer(x, y) < 0.85 * k) return shadeAt(K.rust, 0.3 + L * 0.6, x, y);
    }
    if (hh < 22 && bayer(x, y) < (22 - hh) / 26) return shadeAt(K.rust, 0.25 + L * 0.5, x, y);
    const k = (((X + 1000) % 7) + 7) % 7 / 7;
    return shadeAt(K.steel, L + Math.sin(k * TAU) * 0.13 + (noise2(X * 0.04, hh * 0.02, 44) - 0.5) * 0.1, x, y);
  }

  /** The storm, the sand, the barn's front (its doorway see-through: what's inside's behind). */
  function front2() {
    return keep('front2', () => {
      const { w, h, vx, vy, H0, f, X0, wall } = R2, buf = new PixelBuffer(w, h);
      const N = coarse(w, h, 3, (x, y) => fbm(x * 0.006, y * 0.018, 61));
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const X = X0 + ((x + 0.5 - vx) * wall) / f, hh = H0 - ((y + 0.5 - vy) * wall) / f;
          if (Math.abs(X) <= BARN.half && hh >= 0 && hh <= roofAt(X) + 1.5) {
            if (Math.abs(X) < BARN.door.half && hh < BARN.door.top && hh >= driftAt(X)) continue;
            buf.set(x, y, toward(wallFront(X, hh, x, y), FOG, 0.3));
            continue;
          }
          if (y + 0.5 > vy) {
            // the sand: ripples across it up close, lost in the storm a long way off
            const d = (H0 * f) / (y + 0.5 - vy), Xg = X0 + ((x + 0.5 - vx) * d) / f;
            const rip = Math.sin(Xg * 0.16 + noise2(Xg * 0.01, d * 0.02, 63) * 6 + d * 0.03);
            const c = shadeAt(K.sand, 0.56 + rip * 0.08 + (fbm(Xg * 0.02, d * 0.04, 64) - 0.5) * 0.25, x, y);
            buf.set(x, y, toward(c, FOG, clamp(d / 900, 0.05, 0.9)));
          } else {
            // the storm: dust, thick, brightest down low
            const k = (vy - y) / vy;
            buf.set(x, y, shadeAt(K.haze, 0.86 - k * 0.3 + (N(x, y) - 0.5) * 0.35, x, y));
          }
        }
      }
      return buf.toCanvas();
    });
  }

  /** In through the doorway (its box on the screen): the dark, the storm's light across the floor just inside, a beam down far in. */
  function inside2() {
    return keep('inside2', () => {
      const { vx, vy, H0, f, X0 } = R2, w = DOOR2.x1 - DOOR2.x0, h = DOOR2.foot - DOOR2.top, buf = new PixelBuffer(w, h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const sx = x + DOOR2.x0 + 0.5, sy = y + DOOR2.top + 0.5;
          let L = 0.04;
          if (sy > vy) {
            const d = (H0 * f) / (sy - vy), Zb = d - 300, Xg = X0 + ((sx - vx) * d) / f;
            if (Zb < BARN.len) {
              const wedge = clamp((34 + Zb * 0.3 - Math.abs(Xg - Zb * 0.05)) / 10, 0, 1);
              L = 0.08 + 0.62 * wedge * Math.pow(clamp(1 - Zb / 190, 0, 1), 1.4);
              if (Math.hypot(Xg - 60, Zb - 240) < 9) L += 0.25; // (where the beam lands)
            }
          }
          if (Math.abs(sx - x2(48, 540) - (sy - y2(250, 540)) * 0.05) < 1.6 && sy < y2(0, 540)) L += 0.12; // (a beam down through a hole in the roof, far in)
          buf.set(x, y, shadeAt(K.dirt, L * 1.3, x, y));
        }
      }
      return buf.toCanvas();
    });
  }

  /** The door, swung `a` (radians) in on its hinges (on the left): its outside face, lit less as it turns away. */
  function door2(a) {
    return keep('door2:' + a, () => {
      const ca = Math.cos(a), sa = Math.sin(a), Xf = -34 + 68 * ca, Zf = 300 + 68 * sa;
      const hx = x2(-34, 300), fx = x2(Xf, Zf), x0 = Math.floor(Math.min(hx, fx)), x1 = Math.ceil(Math.max(hx, fx));
      const top = Math.floor(y2(136, 300)), foot = Math.ceil(y2(0, 300));
      const buf = new PixelBuffer(Math.max(1, x1 - x0 + 1), foot - top + 1);
      for (let x = x0; x <= x1; x++) {
        const t = fx === hx ? 0 : clamp((x + 0.5 - hx) / (fx - hx), 0, 1);
        const Z = 300 + 68 * sa * t, yt = y2(136, Z), yb = y2(0, Z);
        for (let y = Math.floor(yt); y < Math.ceil(yb); y++) {
          const hh = 136 * (1 - (y + 0.5 - yt) / (yb - yt));
          let L = 0.12 + 0.46 * ca + (noise2(t * 6, hh * 0.4, 45) - 0.5) * 0.12;
          if (hh % 26 < 1.4) L -= 0.16;
          if (x === Math.round(fx) && a > 0.1) L += 0.15; // (its edge)
          buf.set(x - x0, y - top, toward(shadeAt(K.plank, L, x, y), FOG, 0.3));
        }
      }
      return { canvas: buf.toCanvas(), x: x0, y: top };
    });
  }

  // =================================================================================================================
  // shots 3 and 4: inside - looking back at the doorway, and down the barn from behind you
  // =================================================================================================================

  const R3 = { name: 3, w: 680, h: 380, vx: 340, vy: 152, X0: 0, H0: 118, Z0: 420, f: 330, dir: -1 };
  const R4 = { name: 4, w: 700, h: 400, vx: 350, vy: 112, X0: 0, H0: 132, Z0: 92, f: 520, dir: 1, lamps: true };
  const P3 = proj(R3), P4 = proj(R4);

  /** Out through the doorway, from inside (its box on the screen): the storm, bright, the sand going off into it. */
  function outside3() {
    return keep('outside3', () => {
      const { w, h } = R3, buf = new PixelBuffer(w, h);
      const x0 = Math.floor(P3.x(BARN.door.half, 0)) - 2, x1 = Math.ceil(P3.x(-BARN.door.half, 0)) + 2;
      const y0 = Math.floor(P3.y(BARN.door.top, 0)) - 2, y1 = Math.ceil(P3.y(0, 0)) + 2;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          if (y + 0.5 < R3.vy) buf.set(x, y, shadeAt(K.haze, 0.92 - (R3.vy - y) * 0.006 + (noise2(x * 0.1, y * 0.06, 46) - 0.5) * 0.2, x, y));
          else {
            const d = (R3.H0 * R3.f) / (y + 0.5 - R3.vy);
            buf.set(x, y, toward(shadeAt(K.sand, 0.74 + (noise2(x * 0.08, d * 0.02, 47) - 0.5) * 0.2, x, y), FOG, clamp((d - 420) / 500, 0.2, 0.85)));
          }
        }
      }
      return buf.toCanvas();
    });
  }

  // =================================================================================================================
  // shot 5: him, against the wall
  // =================================================================================================================

  const R5 = { w: 720, h: 400, face: [360, 166], foot: 308 }; // (face: where the middle of his face would be, sat up straight; foot: where the wall meets the floor behind him)
  const DRAX5 = { scale: 1.45, crop: [-72, -52, 78, 120] };

  /** The wall behind him, close (corrugated; the girt across over his head; a post), the floor; his blood on it. */
  function wall5() {
    return keep('wall5', () => {
      const { w, h, foot } = R5, buf = new PixelBuffer(w, h), [fx, fy] = R5.face;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          let c;
          if (y >= foot) {
            const d = (y - foot + 6) / 90, n = noise2(x * 0.04 / d, y * 0.1, 48);
            c = shadeAt(K.dirt, 0.42 + (n - 0.5) * 0.3 - (y === foot ? 0.2 : 0), x, y);
            if (Math.hypot((x - fx - 64) / 30, (y - foot - 8) / 6) < 1 + (n - 0.5) * 0.5) c = shadeAt(K.blood, 0.3 + n * 0.4, x, y); // (a pool by him)
          } else if (x > 92 && x < 118) c = wood(y, (x - 92) / 26, x, y, 49, 0.46);
          else if (y > 84 && y < 104) c = wood(x, (y - 84) / 20, x, y, 50, 0.46);
          else {
            const k = (x % 11) / 11, col = Math.floor(x / 11);
            let L = 0.42 + Math.sin(k * TAU) * 0.14 + (noise2(x * 0.02, y * 0.01, 51) - 0.5) * 0.12 - (y > 104 && y < 112 ? 0.18 : 0);
            c = shadeAt(K.steel, L, x, y);
            if (hash2(col, 52) < 0.3) {
              const y0 = hash2(col, 53) * 80, len = 40 + hash2(col, 54) * 120;
              if (y > y0 && y < y0 + len && bayer(x, y) < 0.8 - ((y - y0) / len) * 0.7 && k > 0.15 && k < 0.85) c = shadeAt(K.rust, 0.3 + L * 0.6, x, y);
            }
          }
          if (y < foot) {
            const a = wallBlood((x + 0.5 - fx) / DRAX5.scale, (y + 0.5 - fy) / DRAX5.scale); // (he's drawn sat with his face at R5.face)
            if (a > 0) c = bloodOn(c, a, Math.sin(((x % 11) / 11) * TAU) * 0.1, x, y);
          }
          buf.set(x, y, c);
        }
      }
      return buf.toCanvas();
    });
  }

  // =================================================================================================================
  // shot 6: close on his face
  // =================================================================================================================

  /** The wall behind him, out of focus (small: drawn big), the lamp's light warm at the top of it, his blood on it. */
  function blur6() {
    return keep('blur6', () => {
      const w = 170, h = 96, buf = new PixelBuffer(w, h), dark = Color.hexToRgb('#3c0a0c');
      // (the middle of his face is held at 328, 176 on the screen, 4.2 to one of his units: where he'd be sat up straight)
      const [hu, hv] = DF.headAt(POSE6.shut()), bx = 328 - hu * 4.2, by = 176 - hv * 4.2;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          let L = 0.3 + Math.sin((x / 7.5) * TAU) * 0.05 + (1 - y / h) * 0.18 - Math.hypot((x - 92) / 90, (y + 10) / 70) * 0.12;
          if (y > 18 && y < 26) L -= 0.12; // (the girt, over his head)
          let c = shadeAt(K.steel, L + (noise2(x * 0.05, y * 0.05, 58) - 0.5) * 0.06, x, y);
          const u = (x * 4 - 18 - bx) / 4.2, v = (y * 4 - 10 - by) / 4.2;
          let a = 0;
          for (const [du, dv] of [[0, 0], [-2, -2], [2, -2], [-2, 2], [2, 2]]) a += wallBlood(u + du, v + dv) / 5;
          if (a > 0) c = toward(c, dark, Math.min(1, a * 1.1));
          buf.set(x, y, c);
        }
      }
      return buf.toCanvas();
    });
  }

  // =================================================================================================================
  // the film
  // =================================================================================================================

  // how you're lit, shot by shot (from your feet: y up is minus, z toward the camera), and him (from the middle of his face)
  const LIT = {
    you2: { ambient: 0.4, lights: [{ x: -30, y: -110, z: 70, power: 0.5 }, { x: 50, y: -30, z: 90, power: 0.2 }] },
    you4dark: { ambient: 0.04, lights: [{ x: 10, y: -70, z: 150, power: 0.34 }] },
    you4lit: { ambient: 0.1, lights: [{ rim: true, power: 1.5, sharp: 2.6, dir: [0.35, -1], bias: 0.6 }, { x: 10, y: -70, z: 150, power: 0.25 }] },
    drax4: { ambient: 0.2, lights: [{ x: -20, y: -190, z: 120, power: 1.05 }, { x: -120, y: -40, z: 80, power: 0.22 }] },
    drax5: { ambient: 0.18, lights: [{ x: -20, y: -170, z: 90, power: 1.05 }, { x: -150, y: -40, z: 60, power: 0.28 }] },
    drax6: { ambient: 0.18, lights: [{ x: -10, y: -150, z: 90, power: 1.0 }, { x: -140, y: -30, z: 70, power: 0.28 }] },
  };
  /** Backlit, coming in out of the doorway's light (k: 0 in it, 1 well in). */
  function you3(k) {
    k = r2(k);
    return { ambient: 0.07, lights: [{ rim: true, power: r2(1.2 - 0.35 * k), sharp: 1.8, dir: [0.05, -1], bias: 0.7 }, { x: 0, y: -60, z: 170, power: r2(0.1 + 0.08 * k) }, { x: 20, y: 30, z: 70, power: 0.1 }] };
  }
  const TINT = { s2: '#ead4b4', s3: '#e2cbaa', s4dark: '#8c7c6c', s4lit: '#e8d0b0', d4: '#ffe8cc', d5: '#fff0de', d6: '#fff2e2' };

  const STEP = Math.PI / 4; // (a walk's painted in 8 frames)
  const phaseOf = (ph) => (((Math.round(ph / STEP) % 8) + 8) % 8) * STEP;
  const size2 = (z) => (1.044 * R2.f) / z; // (how big you are, there: 1 about 90px tall)
  const scale2 = (z) => q(size2(z), 0.1);
  const size3 = (z) => P3.k(z) * 1.044;
  const scale3 = (z) => q(size3(z), 0.08);
  const in3 = (s) => q(clamp((s - 0.8) / 0.44, 0, 1), 0.25);
  const DRAX4 = 0.46; // (his size down at the end: a little more than he'd really be, so he's seen)
  // ...and so where he is on the wall behind him, in its units: the middle of his face, sat up straight (X, h), and how
  // much wall one of his units is (U)
  const WALL4 = (() => {
    const d = BARN.len - R4.Z0, U = (DRAX4 * d) / R4.f;
    return { X: R4.X0 + ((P4.x(DRAXAL[0], DRAXAL[1]) - R4.vx) * d) / R4.f, h: 101 * U, U };
  })();
  // his face as he comes round: shut tight (pain); his eye opening, looking down (a); looking up - his head coming up
  // a little with it (b); going wide (c). Slumped over against the wall all the while, his head lolled over
  const SLUMP = { slump: 0.08, tilt: 0.2 };
  const POSE6 = {
    shut: () => ({ eye: 0, brows: [[0, 1.2], [0, 1.2]], strain: 1, mouth: 0.45, bow: 0.5, ...SLUMP }),
    a: (k) => ({ eye: r2(0.55 * k), look: [0, 0.8], brows: [[0, r2(1.2 - 0.1 * k)], [0, r2(1.2 - 0.4 * k)]], strain: r2(1 - 0.35 * k), mouth: r2(0.45 - 0.2 * k), bow: 0.5, ...SLUMP }),
    b: (k) => ({ eye: r2(0.55 + 0.25 * k), look: [r2(0.05 * k), r2(0.8 - 1.55 * k)], brows: [[0, 1.1], [r2(0.2 * k), r2(0.8 - 0.4 * k)]], strain: r2(0.65 - 0.15 * k), mouth: 0.25, bow: r2(0.5 - 0.15 * k), slump: SLUMP.slump, tilt: r2(SLUMP.tilt - 0.06 * k) }),
    c: (k) => ({ eye: r2(0.8 + 0.5 * k), look: [0.05, -0.75], brows: [[0, r2(1.1 - 0.2 * k)], [r2(0.2 + 1.3 * k), r2(0.4 - 0.8 * k)]], strain: r2(0.5 - 0.2 * k), mouth: r2(0.25 + 0.15 * k), bow: 0.35, slump: SLUMP.slump, tilt: r2(SLUMP.tilt - 0.06) }),
  };
  const STEPS6 = { shut: 1, a: 12, b: 5, c: 10 };
  const FACE6 = { scale: 2.1, light: LIT.drax6 };
  const PAIN = { eye: 0, brows: [[0, 1.2], [0, 1.2]], strain: 1, mouth: 0.45, bow: 0.55, ...SLUMP }; // (breathing hard through his mouth)

  NT.Films.barn = {
    create(film) {
      const g = film.game, look = HF.look(film.hero), S = {}, bits = new Bits(), unlocked = !!(film.params && film.params.unlocked);
      const tw = (props, sec, ease = Ease.inOutSine, obj = S) => g.tweens.to(obj, props, sec, { ease });
      const wraps = look.wraps; // (your hands' wraps' colours, if they're wrapped)

      // --- what you and he look like, shot by shot ---------------------------------------------------------------
      const brows = (name) => {
        const b = HF.BROWS[name];
        return { l0: b[0][0], l1: b[0][1], r0: b[1][0], r1: b[1][1] };
      };
      const browsTo = (o, name, sec = 0.25) => {
        g.tweens.kill(o);
        return g.tweens.to(o, brows(name), sec, { ease: Ease.outQuad });
      };
      const browsOf = (o) => [[q(o.l0, 0.4), q(o.l1, 0.4)], [q(o.r0, 0.4), q(o.r1, 0.4)]];
      const back = (pose, s, light) => HF.front(look, pose, { back: true, scale: s, light });
      const frame2 = () => {
        const s = scale2(S.z2);
        return S.walk2 > 0.5 ? back({ walk: 1, phase: phaseOf(S.ph2) }, s, LIT.you2) : back({}, s, LIT.you2);
      };
      const face3 = () => ({ eyes: 'serious', brows: browsOf(S.b3) });
      const frame3 = () => {
        const s = scale3(S.z3), light = you3(in3(s));
        if (S.walk3 > 0.25) return HF.front(look, { walk: S.walk3 > 0.75 ? 1 : 0.5, phase: phaseOf(S.ph3), ...face3() }, { scale: s, light });
        return HF.front(look, { turn: q(S.turn3, 0.5), up: q(S.up3, 0.5), ...face3() }, { scale: s, light });
      };
      const frame4 = () => back({ breath: q(S.br4, 1), startle: q(S.st4, 1 / 3) }, 3, S.on4 ? LIT.you4lit : LIT.you4dark);
      const drax4 = () => DF.figure(PAIN, { scale: DRAX4, light: LIT.drax4 });
      const drax5 = () => DF.figure(Object.assign({ breath: q(S.br5, 1 / 3) }, PAIN), Object.assign({ light: LIT.drax5 }, DRAX5));
      const face6 = () => DF.face(POSE6[S.ph6](q(S.k6, 1 / STEPS6[S.ph6])), FACE6);

      // --- what's to be painted before it's wanted: what the first shots need (under the black), then the rest ----
      const first = [door1, staple1, () => lock1(false), () => lock1(true), () => dustSheet(1), () => dustSheet(2)];
      const KEY_S = [1.2, 1.1, 1];
      for (const s of KEY_S) {
        first.push(() => key1(0, s));
        for (const part of ['back', 'front']) first.push(() => hand1(part, 0, s, wraps));
      }
      for (let i = 1; i <= 5; i++) {
        const turn = r2((i / 5) * 1.3);
        first.push(() => key1(turn, 1));
        for (const part of ['back', 'front']) first.push(() => hand1(part, turn, 1, wraps));
      }
      first.push(front2, inside2);
      for (let i = 0; i <= 15; i++) first.push(() => door2(r2((i / 15) * 1.45)));
      const sizes = (a, b, st) => {
        const out = [];
        for (let s = a; s <= b + 0.001; s += st) out.push(q(s, st));
        return out;
      };
      for (const s of sizes(scale2(326), scale2(212), 0.1)) {
        first.push(() => back({}, s, LIT.you2));
        for (let i = 0; i < 8; i++) first.push(() => back({ walk: 1, phase: i * STEP }, s, LIT.you2));
      }
      const R3room = room(R3), R3air = shafts(R3), R4room = room(R4), R4air = shafts(R4);
      const rest = [...R3room.jobs, ...R3air.jobs, outside3];
      const FACE3 = { eyes: 'serious', brows: browsOf(brows('serious')) };
      for (const s of sizes(scale3(0), scale3(150), 0.08)) for (let i = 0; i < 8; i++) rest.push(() => HF.front(look, { walk: 1, phase: i * STEP, ...FACE3 }, { scale: s, light: you3(in3(s)) }));
      for (const s of sizes(scale3(118), scale3(150), 0.08)) for (let i = 0; i < 8; i++) rest.push(() => HF.front(look, { walk: 0.5, phase: i * STEP, ...FACE3 }, { scale: s, light: you3(in3(s)) }));
      for (const [turn, up] of [[0, 0], [-1, 0], [-0.5, 0], [1, 0], [0.5, 0], [0, 0.5], [0, 1], [0.5, 1]]) rest.push(() => HF.front(look, { turn, up, ...FACE3 }, { scale: scale3(150), light: you3(in3(scale3(150))) }));
      rest.push(() => (S.ready3 = true));
      rest.push(...R4room.jobs, ...R4air.jobs, drax4);
      for (const on of [0, 1]) for (const br of [0, 1]) for (const st of [0, 1, 2, 3]) if (on || !st) rest.push(() => back({ breath: br, startle: q(st / 3, 1 / 3) }, 3, on ? LIT.you4lit : LIT.you4dark));
      rest.push(() => (S.ready4 = true), wall5);
      for (const b of [0, 1 / 3, 2 / 3, 1]) rest.push(() => DF.figure(Object.assign({ breath: q(b, 1 / 3) }, PAIN), Object.assign({ light: LIT.drax5 }, DRAX5)));
      rest.push(blur6);
      for (const ph of ['shut', 'a', 'b', 'c']) for (let i = 0; i <= STEPS6[ph]; i++) rest.push(() => DF.face(POSE6[ph](q(i / STEPS6[ph], 1 / STEPS6[ph])), FACE6));
      rest.push(() => (S.ready6 = true));

      // --- the light, every frame --------------------------------------------------------------------------------
      const L3 = new Light(R3.w, R3.h), L4 = new Light(R4.w, R4.h), L5 = new Light(R5.w, R5.h);

      // --- the shots ---------------------------------------------------------------------------------------------

      const shot1 = {
        w: S1.w * 2, h: S1.h * 2, cam0: { x: 340, y: 200 },
        layers: [
          { depth: 1, px: 2, draw: (ctx) => {
            ctx.drawImage(door1(), 0, 0);
            const [lx, ly] = S1.lock, lk = lock1(S.pop1);
            ctx.save();
            if (S.fall1) {
              // (falling: the lock, the key in it)
              ctx.translate(lx, ly + S.fall1.y);
              ctx.rotate(S.fall1.r);
              ctx.translate(-lx, -ly);
            }
            ctx.drawImage(lk.canvas, lx - lk.ax, ly - lk.ay);
            if (S.keyUp < 1) {
              // the key: up from below, in, turned (your fingers on it, till they let go)
              const hx = lx, hy = ly + lk.hole[1];
              const out = 1 + 1.6 * (1 - S.keyIn), kx = hx + 6 * out, ky = hy + 5 * out + 130 * S.keyUp;
              const s = S.keyIn > 0.5 ? 1 : S.keyUp > 0.02 ? KEY_S[0] : KEY_S[1];
              const turn = r2(Math.round(S.turn1 * 5) / 5 * 1.3), grip = S.grip1;
              const off = (1 - grip) * 46, gx = -Math.sin(turn) * off, gy = Math.cos(turn) * off;
              const hand = (part) => {
                if (grip <= 0.02) return;
                const f = hand1(part, turn, s, wraps);
                ctx.drawImage(f.canvas, Math.round(kx - f.x + gx), Math.round(ky - f.y + gy));
              };
              // the shank, foreshortened: from the bow back into the keyhole
              const sx = -6 * out, sy = -5 * out, n = Math.ceil(Math.hypot(sx, sy));
              for (let i = 0; i <= n; i++) {
                const px = Math.round(kx + (sx * i) / n), py = Math.round(ky + (sy * i) / n);
                ctx.fillStyle = BRONZE[3];
                ctx.fillRect(px - 2, py - 1, 4, 3);
                ctx.fillStyle = BRONZE[5];
                ctx.fillRect(px - 2, py - 2, 3, 1);
              }
              hand('back');
              const kc = key1(turn, s);
              ctx.drawImage(kc, Math.round(kx - kc.width / 2), Math.round(ky - kc.height / 2));
              hand('front');
            }
            ctx.restore();
            ctx.drawImage(staple1(), lx - 3, ly - 15);
          } },
          { depth: 1, draw: (ctx) => S.sand1.draw(ctx) },
          { depth: 1, screen: true, alpha: 0.1, image: () => fill(HAZE[5]) },
        ],
        update(dt) {
          S.sand1.update(dt);
          for (let i = 0; i < 2 && Math.random() < dt * 60; i++) grain(S.sand1, 680, 400);
          if (S.fall1) {
            S.fall1.vy += 3000 * dt;
            S.fall1.y += S.fall1.vy * dt;
            S.fall1.r += S.fall1.vr * dt;
          }
        },
      };

      const drawYou2 = (ctx, inside) => {
        const f = frame2(), z = S.z2, k = size2(z) / scale2(z), X = -8 + 8 * clamp((z - 212) / 88, 0, 1);
        const fx = x2(X, z), fy = y2(0, z), w = f.canvas.width * k, h = f.canvas.height * k, ox = fx - f.ax * k, oy = fy - f.ay * k;
        if (!inside) {
          ctx.fillStyle = 'rgba(70, 48, 30, 0.35)';
          ctx.beginPath();
          ctx.ellipse(fx, fy - 1, 26 * k, 5 * k, 0, 0, TAU);
          ctx.fill();
        }
        ctx.drawImage(tinted(f.canvas, TINT.s2), ox, oy, w, h);
        const dark = clamp((z - 298) / 20, 0, 0.9);
        if (dark > 0) {
          ctx.globalAlpha = dark;
          ctx.drawImage(silhouette(f.canvas, '#0a0706'), ox, oy, w, h);
          ctx.globalAlpha = 1;
        }
      };
      const shot2 = {
        w: R2.w, h: R2.h, cam0: { x: 340, y: 200 },
        layers: [
          { depth: 1, draw: (ctx) => {
            // in through the doorway: the dark; the door, swinging in; you, once you're in
            ctx.drawImage(inside2(), DOOR2.x0, DOOR2.top);
            const d = door2(r2(Math.round(S.open2 * 15) / 15 * 1.45));
            ctx.drawImage(d.canvas, d.x, d.y);
            if (S.z2 >= 300) drawYou2(ctx, true);
          } },
          { depth: 1, image: front2 },
          { depth: 1, draw: (ctx) => {
            if (S.z2 < 300) drawYou2(ctx, false);
            S.low2.draw(ctx);
          } },
          { depth: 1, screen: true, alpha: 0.1, image: () => fill(HAZE[5]) },
          { depth: 1.15, px: 2, draw: (ctx) => drawDust(ctx, film.t, 360, 220, 60, 0.42) },
          { depth: 1.05, draw: (ctx) => S.sand2.draw(ctx) },
        ],
        update(dt) {
          S.sand2.update(dt);
          S.low2.update(dt);
          for (let i = 0; i < 2 && Math.random() < dt * 55; i++) grain(S.sand2, 680, 400);
          if (Math.random() < dt * 30) grain(S.low2, 680, 400, 1, 280, 400); // (along the ground)
        },
      };

      const shot3 = {
        w: R3.w, h: R3.h, cam0: { x: 340, y: 190 },
        layers: [
          { depth: 1, draw: (ctx) => {
            // out through the doorway: the storm, sand going past (the other way, from in here)
            ctx.drawImage(outside3(), 0, 0);
            S.out3.draw(ctx);
          } },
          { depth: 1, draw: (ctx) => {
            const R = R3room.get(), art = R.art;
            ctx.drawImage(art, 0, 0);
            for (const [lx, lz] of LAMPS.slice(0, 2)) drawLamp(ctx, P3, lx, lz, false);
            const L = L3.begin(DARK).image(R.dark, 1);
            L.glow(110, '#5a4a38', P3.x(0, 0), P3.y(70, 0), 0.7); // (round the doorway)
            // your shadow, out ahead of you, toward the camera
            const f = frame3(), X = S.x3, Z = S.z3, k = size3(Z) / scale3(Z);
            const fx = P3.x(X, Z), fy = P3.y(0, Z);
            const [LX, LH, LZ] = SKY_MAIN, dX = X - LX, dZ = Z - LZ, dd = Math.hypot(dX, dZ);
            const len = Math.min((94 * dd) / (LH - 94), ((R3.Z0 - 70 - Z) * dd) / dZ);
            const tX = X + (dX / dd) * len, tZ = Z + (dZ / dd) * len;
            L.shade((c) => {
              castShadow(c, silhouette(f.canvas, DARK), f.ax, f.ay, fx, fy, P3.x(tX, tZ), P3.y(0, tZ), k * Math.sqrt((R3.Z0 - Z) / (R3.Z0 - tZ)) * 1.1);
              c.fillStyle = DARK;
              c.fillRect(Math.round(fx - 9 * k), Math.round(fy - 1), Math.round(18 * k), 3);
            });
            L.over(ctx, art);
          } },
          { depth: 1, draw: (ctx) => {
            const f = frame3(), k = size3(S.z3) / scale3(S.z3), fx = P3.x(S.x3, S.z3), fy = P3.y(0, S.z3);
            ctx.drawImage(tinted(f.canvas, TINT.s3), fx - f.ax * k, fy - f.ay * k, f.canvas.width * k, f.canvas.height * k);
            bits.draw(ctx);
          } },
          { depth: 1, blend: 'lighter', draw: (ctx) => {
            const sh = R3air.get().air;
            ctx.drawImage(sh, 0, 0, R3.w, R3.h);
            S.dust3.draw(ctx, (x, y) => 0.2 + sh.amount(x, y) * 5);
            Lighting.bloom(ctx, Lighting.glow(40, '#8a6a40', 5, 1.2), P3.x(0, 0), P3.y(60, 0), 0.5);
          } },
        ],
        update(dt) {
          S.dust3.update(dt);
          S.out3.update(dt);
          if (Math.random() < dt * 9) S.dust3.add({ x: 120 + Math.random() * 440, y: 60 + Math.random() * 260, vx: (Math.random() - 0.5) * 3, vy: -1 - Math.random() * 3, wob: 2, life: 4 + Math.random() * 4, color: '#ffe8c0', alpha: 0.9 });
          const x0 = P3.x(BARN.door.half, 0), x1 = P3.x(-BARN.door.half, 0);
          if (Math.random() < dt * 40) S.out3.add({ x: x1 + 10, y: P3.y(BARN.door.top, 0) + Math.random() * (P3.y(0, 0) - P3.y(BARN.door.top, 0)), vx: -(300 + Math.random() * 300), vy: 10 + Math.random() * 20, len: 2 + Math.random() * 6, life: (x1 - x0 + 20) / 300, fadeIn: 0.02, color: Math.random() < 0.5 ? HAZE[5] : HAZE[6], alpha: 0.4 + Math.random() * 0.5 });
        },
      };

      const shot4 = {
        w: R4.w, h: R4.h, cam0: { x: 350, y: 200 },
        layers: [
          { depth: 1, draw: (ctx) => {
            const R = R4room.get(), art = R.art, on = S.on4;
            ctx.drawImage(art, 0, 0);
            // him, down at the end, against the wall (in the dark, till the lights are on)
            const d = drax4(), dx = P4.x(DRAXAL[0], DRAXAL[1]), foot = P4.y(0, BARN.len);
            ctx.drawImage(tinted(d.canvas, TINT.d4), Math.round(dx - d.bx), Math.round(foot - 101 * DRAX4 - d.by));
            for (const [lx, lz] of LAMPS.slice(1)) drawLamp(ctx, P4, lx, lz, on > 0);
            const L = L4.begin(on ? LIT_DARK : DARK).image(R.dark, on ? 0.5 : 1);
            if (on) {
              L.image(R.lamps, on * (S.flick4 ? 0.55 : 1));
              L.glow(120, '#d0a070', dx, foot - 40, 0.55); // (the lamp over him: him, lit)
              L.shade((c) => {
                // (his shadow, behind and under him)
                c.fillStyle = LIT_DARK;
                c.beginPath();
                c.ellipse(dx + 3, foot - 4, 40, 7, 0, 0, TAU);
                c.fill();
              });
            }
            L.over(ctx, art);
          } },
          { depth: 1, blend: 'lighter', draw: (ctx) => {
            const A = R4air.get(), on = S.on4;
            ctx.globalAlpha = on ? 0.35 : 1;
            ctx.drawImage(A.air, 0, 0, R4.w, R4.h);
            ctx.globalAlpha = 1;
            if (on) {
              ctx.globalAlpha = S.flick4 ? 0.5 : 1;
              ctx.drawImage(A.cones, 0, 0, R4.w, R4.h);
              ctx.globalAlpha = 1;
              for (const [lx, lz] of LAMPS.slice(1)) Lighting.bloom(ctx, Lighting.glow(36, '#a87a40', 5, 1.3), P4.x(lx, lz), P4.y(LAMP_H - 8, lz), S.flick4 && lz === 450 ? 0.4 : 0.9);
            }
            S.dust4.draw(ctx, (x, y) => (on ? 0.7 : 0.15 + A.air.amount(x, y) * 5));
          } },
          { depth: 1.3, draw: (ctx) => {
            const f = frame4();
            ctx.drawImage(tinted(f.canvas, S.on4 ? TINT.s4lit : TINT.s4dark), Math.round(128 - f.ax), Math.round(452 - f.ay + S.back4));
          } },
        ],
        update(dt) {
          S.dust4.update(dt);
          if (Math.random() < dt * 8) S.dust4.add({ x: 60 + Math.random() * 580, y: 50 + Math.random() * 260, vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 4, wob: 2, life: 4 + Math.random() * 4, color: '#ffe6bc', alpha: 0.7 });
        },
      };

      const shot5 = {
        w: R5.w, h: R5.h, cam0: { x: 360, y: 200 },
        layers: [
          { depth: 0.9, draw: (ctx) => {
            const art = wall5(), [fx, fy] = R5.face;
            ctx.drawImage(art, 0, 0);
            const L = L5.begin(LIT_DARK);
            L.glow(300, '#d8a878', fx + 30, 40, 1.1); // (the lamp, up over him)
            L.glow(200, '#8a6a4a', fx, fy + 120, 0.5);
            L.shade((c) => {
              // (the girt's shadow under it; his, on the wall behind him)
              c.fillStyle = LIT_DARK;
              c.fillRect(0, 104, R5.w, 6);
              c.beginPath();
              c.ellipse(fx + 6, fy + 96, 100, 70, 0, 0, TAU);
              c.fill();
            });
            L.over(ctx, null);
          } },
          { depth: 1, oy: () => Math.sin(film.t * TAU / 1.6) * 0.6, draw: (ctx) => {
            const d = drax5(), [fx, fy] = R5.face;
            ctx.drawImage(tinted(d.canvas, TINT.d5), Math.round(fx - d.bx), Math.round(fy - d.by));
            S.drip5.draw(ctx);
          } },
          { depth: 1, blend: 'lighter', draw: (ctx) => S.dust5.draw(ctx) },
        ],
        update(dt) {
          S.dust5.update(dt);
          S.drip5.update(dt);
          if (Math.random() < dt * 4) S.dust5.add({ x: 160 + Math.random() * 400, y: 40 + Math.random() * 200, vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 3, wob: 2, life: 4 + Math.random() * 3, color: '#ffe2b8', alpha: 0.5 });
        },
      };

      const shot6 = {
        w: 640, h: 360, cam0: { x: 320, y: 180 }, zoom0: 1.02,
        layers: [
          { depth: 0.5, px: 4, ox: -20, oy: -12, image: blur6 },
          { depth: 0.6, blend: 'lighter', draw: (ctx) => Lighting.bloom(ctx, Lighting.glow(150, '#5e4430', 6, 1.1), 380, -20, 0.9) },
          { depth: 1, px: 2, oy: () => Math.sin((film.t * TAU) / 1.7) * 0.7, draw: (ctx) => {
            const f = face6();
            ctx.drawImage(tinted(f.canvas, TINT.d6), Math.round(164 - f.ox), Math.round(88 - f.oy));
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
          film.vignette = 0.75;
          film.drift = 0.6;
          Object.assign(S, {
            sand1: new Bits(), keyUp: 1, keyIn: 0, turn1: 0, grip1: 1, pop1: false, fall1: null,
            sand2: new Bits(), low2: new Bits(), open2: 0, z2: 212, ph2: 0, walk2: 0,
            out3: new Bits(), dust3: new Bits(), z3: 2, x3: 6, ph3: 0, walk3: 0, turn3: 0, up3: 0, b3: brows('serious'),
            dust4: new Bits(), on4: 0, flick4: false, br4: 0, st4: 0, back4: 0,
            dust5: new Bits(), drip5: new Bits(), br5: 0, ph6: 'shut', k6: 0,
            ready3: false, ready4: false, ready6: false,
          });
          audio.music.stop(1);
          audio.ambient(true, 'gale');

          // under the black: what the first two shots need (the storm howling), the rest to be painted as they play
          film.prepare(first);
          yield 1.2;
          yield film.ready();
          film.prepare(rest);
          film.clock();

          // 1 --- the key, into the padlock (if it's still on)
          if (!unlocked) {
            film.cut(shot1);
            film.fadeTo(0, 1.2, Ease.outQuad);
            film.move({ zoom: 1.06, y: 196 }, 6.5, Ease.inOutSine);
            yield 1.1;
            const up = tw({ keyUp: 0 }, 1.0, Ease.outCubic);
            yield () => up.done;
            yield 0.2;
            film.sound('keyTurn', {});
            tw({ keyIn: 1 }, 0.14, Ease.outQuad);
            yield 0.12;
            tw({ turn1: 1 }, 0.16, Ease.inOutQuad);
            yield 0.5; // (click)
            tw({ grip1: 0 }, 0.3, Ease.inQuad); // (you let go of it)
            yield 0.28;
            film.sound('doorUnlock', {});
            S.pop1 = true; // (sprung)
            yield 0.1;
            S.fall1 = { y: 0, vy: -30, r: 0, vr: 0.9 }; // (and off it comes)
            yield 1.1;
          }

          // 2 --- outside, behind you: the door, and in
          film.cut(shot2);
          if (unlocked) film.fadeTo(0, 1.2, Ease.outQuad);
          film.move({ zoom: 1.04 }, 7, Ease.inOutSine);
          yield 0.8;
          film.sound('doorOpen', {});
          tw({ open2: 1 }, 1.5, Ease.outQuad); // (in it swings, on the dark)
          yield 1.6;
          let walking = true;
          S.walk2 = 1;
          const walk2 = g.scripts.start((function* () {
            while (walking) {
              const dt = 1 / 60;
              S.z2 += dt * 46;
              const before = Math.floor((S.ph2 + Math.PI / 2) / Math.PI);
              S.ph2 += dt * 4.4;
              if (Math.floor((S.ph2 + Math.PI / 2) / Math.PI) !== before) film.sound(S.z2 < 300 ? 'sandStep' : 'barnStep', { pitch: 0.95 + Math.random() * 0.1 });
              yield null;
            }
          })());
          yield () => S.z2 >= 318;
          walking = false;
          g.scripts.stop(walk2);
          yield () => S.ready3; // (if what's next isn't painted yet: a moment more of the dark)

          // 3 --- inside, looking back at the doorway: in you come
          film.cut(shot3);
          audio.ambient(true, 'barn');
          film.move({ zoom: 1.04, y: 194 }, 9, Ease.inOutSine);
          S.walk3 = 1;
          walking = true;
          const walk3 = g.scripts.start((function* () {
            while (walking) {
              const dt = 1 / 60, sp = S.walk3;
              S.z3 = Math.min(150, S.z3 + dt * 40 * sp);
              const before = Math.floor((S.ph3 + Math.PI / 2) / Math.PI);
              S.ph3 += dt * 4.2 * sp;
              if (sp > 0.3 && Math.floor((S.ph3 + Math.PI / 2) / Math.PI) !== before) film.sound('barnStep', { pitch: 0.94 + Math.random() * 0.1 });
              yield null;
            }
          })());
          yield () => S.z3 >= 128;
          tw({ walk3: 0 }, 0.6, Ease.outQuad);
          yield () => S.walk3 <= 0.02 || S.z3 >= 150;
          walking = false;
          g.scripts.stop(walk3);
          S.walk3 = 0;
          yield 0.5;
          // a good look round, your brows going as you look (what's all this... and up there?)
          tw({ turn3: -1 }, 0.45);
          browsTo(S.b3, 'knit', 0.3);
          yield 1.0;
          tw({ turn3: 1 }, 0.6);
          browsTo(S.b3, 'raiseL', 0.35);
          yield 1.0;
          film.sound('breath', {});
          tw({ turn3: 0.5, up3: 1 }, 0.5);
          browsTo(S.b3, 'up', 0.35);
          yield 1.0;
          tw({ turn3: 0, up3: 0 }, 0.45);
          browsTo(S.b3, 'serious', 0.3);
          yield 0.8;
          yield () => S.ready4;

          // 4 --- over your shoulder, down the barn into the dark... and the lights come on
          film.cut(shot4);
          const breathe = g.scripts.start((function* () {
            for (;;) {
              S.br4 = S.br4 ? 0 : 1;
              yield 1.2;
            }
          })());
          yield 1.8;
          film.sound('doorBang', {}); // (the bang - and the sting: as when he was first found)
          S.on4 = 1;
          film.flashOf('#fff0d0', 0.5, 0.4);
          film.shake(0.35);
          for (let i = 0; i < 36; i++) S.dust4.add({ x: 40 + Math.random() * 620, y: 50 + Math.random() * 40, vx: (Math.random() - 0.5) * 6, vy: 6 + Math.random() * 12, wob: 3, life: 3 + Math.random() * 3, color: '#ffe6bc', alpha: 0.85 }); // (shaken down off the roof)
          S.st4 = 1; // (you flinch: not a word)
          tw({ back4: 5 }, 0.2, Ease.outQuad);
          yield 0.15;
          film.sound('revealSting', {});
          film.sound('lampHum', { group: 'hum' });
          yield 0.25;
          tw({ st4: 1 / 3 }, 0.7, Ease.outQuad);
          yield 0.5;
          for (const sec of [0.06, 0.09, 0.05]) {
            S.flick4 = !S.flick4; // (one of them flickers)
            yield sec;
          }
          S.flick4 = false;
          film.sound('drone', { group: 'drone' });
          film.move({ x: P4.x(DRAXAL[0], DRAXAL[1]), y: 236, zoom: 1.4 }, 4.6, Ease.inOutSine);
          yield 1.2;
          tw({ st4: 0 }, 0.8);
          yield 3.0;
          g.scripts.stop(breathe);

          // 5 --- him: slumped against the wall, holding his arm, bleeding
          film.cut(shot5);
          film.move({ zoom: 1.12, y: 186 }, 5, Ease.inOutSine);
          const drop = () => {
            S.drip5.add({ x: R5.face[0] + 12 * DRAX5.scale, y: R5.face[1] + 94 * DRAX5.scale, vy: 30, ay: 500, life: 0.24, fadeIn: 0.01, size: 2, color: BLOOD[3], alpha: 1 });
            film.sound('bloodDrip', {});
          };
          const pant = g.scripts.start((function* () {
            for (let n = 0; ; n++) {
              film.sound('hurtBreath', { vol: 0.9 + (n % 2) * 0.15 });
              const t0 = film.t;
              while (film.t - t0 < 1.6) {
                S.br5 = 0.5 - 0.5 * Math.cos(((film.t - t0) / 1.6) * TAU);
                yield null;
              }
            }
          })());
          yield 1.1;
          drop();
          yield 1.9;
          drop();
          yield 1.6;
          g.scripts.stop(pant);

          // 6 --- close on his face: his eye opens; he looks up; and it goes wide
          yield () => S.ready6;
          film.cut(shot6);
          film.move({ zoom: 1.1 }, 10, Ease.inOutSine);
          film.sound('hurtBreath', { vol: 0.8 });
          yield 1.6;
          S.ph6 = 'a';
          S.k6 = 0;
          film.sound('eyeOpen', { group: 'eyes' });
          const open = tw({ k6: 1 }, 2.4, Ease.inOutSine); // (slowly, looking down)
          yield () => open.done;
          yield 0.8;
          S.ph6 = 'b';
          S.k6 = 0;
          const lookUp = tw({ k6: 1 }, 0.7, Ease.inOutQuad); // (up, at whoever's there)
          yield () => lookUp.done;
          yield 0.7;
          S.ph6 = 'c';
          S.k6 = 0;
          const wide = tw({ k6: 1 }, 1.9, Ease.inOutSine); // (and wide: what...?)
          yield () => wide.done;
          yield 1.4;
          film.sound('filmEnd', {});
          audio.stop('drone', 2.2);
          audio.stop('hum', 2.2);
          audio.stop('eyes', 2.2);
          const out = film.fadeTo(1, 2.0, Ease.inQuad);
          yield () => out.done;
          yield 0.6;
        },
        exit() {
          // (it's not going to be seen again for a while: let it all go)
          kept.clear();
          going.clear();
          HF.clear();
          DF.clear();
        },
      };
    },
  };
})(window.NT);
