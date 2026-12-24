/*
 * The two spies in the cutscene where you first see them (js/game/films/commotion-film.js): big, lit like models
 * (NT.Relief), in their own units (the middle of his face is 0, 0; his feet are at about 190). They're who they are in
 * the forest (spies.js) and the dialogue box (spy-portraits.js).
 *
 *   back(who, pose, opts)   one of them from behind, closing in: his knees bent, his arms out, his hands open. 'one':
 *                           broad, a strap across his back with a pouch on it. 'two': taller and thin, the end of his scarf
 *                           hanging down behind him, a knife in its sheath across the back of his belt. pose: { sway (-1 to
 *                           1: his weight, from one foot to the other), wind (-1 to 1: the scarf) }
 *   face(who, pose, opts)   his face, close: the hood, the cloth up over his nose, and between them a strip of him with his
 *                           eyes in it. pose: { look (-1 to 1), lid (0-1), brow (0-1: how hard down), breath (0-1: the
 *                           cloth, drawn in) }
 *
 * opts: { scale, crop, light, tint }. -> { canvas, ox, oy } - (ox, oy): his 0, 0 on it - kept by what it was asked for.
 */
(function (NT) {
  'use strict';

  const { Color } = NT;
  const { clamp } = NT.Utils;
  const C = (h) => Color.toInt(h);
  const { each, area, shadeArea, ink, seg, curve, strand } = NT.SamuraiArt.tools;
  const { turned, hand, cuff, keeper } = NT.PrincessFilm.tools;
  const litRamp = NT.HeroFilm.litRamp;
  const sin = Math.sin, PI = Math.PI, pow = Math.pow;
  const bayer = NT.PixelBuffer.bayer;

  const MEN = {
    one: { broad: 1.12, skin: '#b88c72', deep: '#3a221a', iris: ['#4a2606', '#8a4e10', '#c67a1e', '#f0a83a', '#ffd070'], pupil: '#180c04', brow: '#17101a', heavy: 1.55, eye: { up: 4.3, down: 2.4, iris: [3.4, 3.9] } },
    two: { broad: 0.94, skin: '#d4b09c', deep: '#46302c', iris: ['#1e4254', '#3c7690', '#6caac6', '#a4daee', '#d8f4fc'], pupil: '#0b1820', brow: '#33242a', heavy: 0.85, eye: { up: 3.4, down: 1.8, iris: [2.9, 3.4] } },
  };
  function materials(R, man) {
    const m = (name, base, n, light, at, more) => R.material(name, litRamp(base, n, light, at, '#020206'), more);
    return {
      hood: m('hood', '#282836', 9, '#8088a8', 0.6), cloth: m('cloth', '#323448', 9, '#98a0c0', 0.6), trews: m('trews', '#20212e', 8, '#6c7290', 0.6), wrap: m('wrap', '#3a3c50', 8, '#a0a8c4', 0.6),
      hide: m('hide', '#48404c', 7, '#b0a4b0', 0.58), steel: m('steel', '#8a8ea4', 6, '#ffffff', 0.56, { shine: 0.5, gloss: 16 }), boot: m('boot', '#17171f', 7, '#585e78', 0.6), inside: R.material('inside', [C('#050508'), C('#0b0b12'), C('#12121b')]),
      skin: R.material('skin', litRamp(man.skin, 8, '#ffe8d4', 0.72, man.deep)),
    };
  }

  /** A crease in his clothes: a darker line along the points, w either side of them (k: how much light still gets there). */
  function crease(R, F, pts, w, k, only) {
    const c = curve(pts, 5);
    for (let i = 0; i < c.length - 1; i++) {
      const a = c[i], b = c[i + 1];
      shadeArea(R, F, Math.min(a[0], b[0]) - w, Math.min(a[1], b[1]) - w, Math.max(a[0], b[0]) + w, Math.max(a[1], b[1]) + w, (u, v) => seg(u, v, a, b)[0] < w, k, only);
    }
  }

  // --- from behind ------------------------------------------------------------------------------------------------------

  const TALL = [-62, -34, 62, 198];

  function paintBack(R, F, man, p, fits) {
    const M = materials(R, man), B = man.broad, sw = (p.sway || 0) * 2.4, one = man === MEN.one, at = (v) => sw * clamp((190 - v) / 120, 0, 1); // (he leans over his feet)
    const lay = (pts, r0, r1, m, round) => strand(R, F, pts.map(([u, v]) => [u + at(v), v]), r0, r1, m, round, [0, 0, 60]);
    const line = (pts, w, k, only) => crease(R, F, pts.map(([u, v]) => [u + at(v), v]), w, k, only);

    // his legs, bent, wide apart; wrapped from the knee down
    if (fits(92, 198)) for (const side of [-1, 1]) {
      const knee = [side * 22 * B, 134], foot = [side * 25 * B, 182], calf = [side * 26 * B, 154];
      lay([[side * 9, 98], knee], 10.4 * B, 7.6 * B, M.trews);
      lay([knee, calf, foot], 7.4 * B, 4.6, M.trews);
      line([[side * 5, 112], [side * 14 * B, 124], [side * 24 * B, 126]], 0.6, 0.6, M.trews);
      line([[side * 14 * B, 138], [side * 22 * B, 141], [side * 29 * B, 138]], 0.6, 0.56, M.trews);
      lay([[side * 25.4 * B, 148], calf, [side * 25.8 * B, 170], foot], 6.9 * B, 5, M.wrap);
      for (let i = 0; i < 6; i++) line([[side * 26 * B - 9, 151 + i * 5.6 - 1.4], [side * 26 * B + 9, 151 + i * 5.6 + 1.4]], 0.42, 0.55, M.wrap);
      area(R, F, side * 26 * B - 12, 174, side * 26 * B + 12, 194, (u, v) => ((u - side * 26.4 * B) / 7.6) ** 2 + ((v - 184.6) / 6) ** 2 <= 1 && v < 188.4, M.boot, (u, v) => [(u - side * 26 * B) / 9, (v - 184) / 9, 0.7]);
    }

    // his coat: in at the belt, split up the back below it
    const half = (v) => (v < 42 ? 27 : v < 88 ? 27 - (v - 42) * 0.17 : 19.2 + (v - 88) * 0.26) * B;
    area(R, F, -44, 24, 44, 126, (u, v) => { const x = u - at(v); return v > 26 + pow(Math.abs(x) / (29 * B), 2) * 9 && v < 121 + sin(x * 0.5) * 1.6 && Math.abs(x) < half(v) && !(v > 98 && Math.abs(x) < (v - 98) * 0.1); }, M.cloth, (u, v) => { const k = (u - at(v)) / half(v); return [k * 0.86 + (v > 90 ? sin(k * 9) * 0.24 : 0), -0.08, Math.sqrt(Math.max(0.05, 1 - k * k * 0.74))]; });
    line([[0, 34], [0.6, 60], [0, 84]], 0.4, 0.62, M.cloth); // (the hollow of his back)
    for (const side of [-1, 1]) {
      line([[side * 23 * B, 46], [side * 14 * B, 58], [side * 6, 62]], 0.55, 0.66, M.cloth);
      line([[side * 19 * B, 70], [side * 10 * B, 77], [side * 3, 78]], 0.5, 0.66, M.cloth);
      line([[side * 8, 94], [side * 11 * B, 108], [side * 12 * B, 120]], 0.55, 0.6, M.cloth);
    }
    // the belt, what's on it
    lay([[-19.4 * B, 86], [0, 88.6], [19.4 * B, 86]], 2.5, 2.5, M.hide);
    if (one) {
      for (const [u, w] of [[-11, 5], [10.4, 4.4]]) {
        area(R, F, u - w - 1, 84, u + w + 1, 102, (x, v) => pow(Math.abs(x - u - at(v)) / w, 4) + pow(Math.abs(v - 93.4) / 6, 4) <= 1, M.hide, (x, v) => [(x - u) / w * 0.5, (v - 93) / 12, 0.85]);
        line([[u - w + 0.4, 91], [u, 92.6], [u + w - 0.4, 91]], 0.5, 0.5, M.hide);
        area(R, F, u - 2, 90, u + 2, 95, (x, v) => Math.hypot(x - u - at(v), v - 92.8) < 1.1, M.steel);
      }
      // the strap, over his shoulder and down across him
      lay([[-21 * B, 30], [-8, 52], [6, 70], [16.4 * B, 86]], 2.5, 2.5, M.hide);
      area(R, F, -10, 44, 8, 66, (u, v) => { const [d, t] = seg(u - at(v), v, [-8, 52], [0, 62]); return t > 0 && t < 1 && d < 4.6; }, M.hide, (u, v) => [0.1, -0.2, 0.9]);
      line([[-10.6, 55.4], [-4.6, 63.6]], 0.45, 0.5, M.hide);
    } else {
      // a knife, in its sheath across the small of his back: its handle to his right hand
      lay([[-17, 93.4], [6, 90]], 3, 2.7, M.hide);
      lay([[6, 90], [8.4, 89.6]], 3.6, 3.6, M.steel);
      lay([[8.4, 89.6], [19, 88]], 1.9, 2.1, M.wrap);
      for (const t of [0.25, 0.5, 0.75]) line([[8.4 + 10.6 * t - 0.6, 86.6], [8.4 + 10.6 * t + 0.6, 91]], 0.4, 0.5, M.wrap);
      lay([[19.4, 88], [20.4, 87.8]], 2.6, 2.6, M.steel);
    }

    // his arms, out either side; his hands open
    for (const side of [-1, 1]) {
      const sh = [side * 26 * B, 41], el = [side * 41 * B, 63], wr = [side * 43 * B, 89];
      lay([el, wr], 6 * B, 4.3, M.cloth);
      lay([[el[0] + (wr[0] - el[0]) * 0.3, el[1] + (wr[1] - el[1]) * 0.3], wr], 6.1 * B, 4.7, M.wrap);
      for (let i = 0; i < 4; i++) line([[wr[0] - 7, 73 + i * 4.8 + side], [wr[0] + 7, 73 + i * 4.8 - side]], 0.42, 0.55, M.wrap);
      hand(R, F, [wr[0] + side * 0.6 + at(94), 94.6], PI / 2 - side * 0.2, M.skin, side);
      lay([sh, [side * 35 * B, 50], el], 8.6 * B, 6.8 * B, M.cloth);
      line([[side * 30 * B, 56], [side * 37 * B, 56.6], [side * 45 * B, 52]], 0.55, 0.6, M.cloth);
      line([[side * 34 * B, 64], [side * 40 * B, 62.4], [side * 47 * B, 60]], 0.55, 0.6, M.cloth);
    }

    // the cowl on his shoulders, its folds, its ragged edge
    const low = (x) => 47 - pow(Math.abs(x) / (31 * B), 2.4) * 11 + 1.5 * sin(x * 0.7) + 1.1 * sin(x * 1.9);
    area(R, F, -38, 8, 38, 54, (u, v) => { const x = u - at(v), top = 14 + pow(Math.max(0, Math.abs(x) - 13) / (19 * B), 1.7) * 17; return Math.abs(x) < 31.5 * B && v > top && v < low(x); }, M.hood, (u, v) => { const k = (u - at(v)) / (33 * B); return [k * 0.8, -0.28, Math.sqrt(Math.max(0.05, 1 - k * k * 0.7))]; });
    shadeArea(R, F, -40, 34, 40, 56, (u, v) => v > low(u - at(v)) && v < low(u - at(v)) + 3, 0.5);
    for (const [y, w, k] of [[23, 17, 0.62], [31, 25, 0.68], [39, 28, 0.72]]) line([[-w * B, y - 3], [-w * 0.4, y + 2.4], [w * 0.3, y + 2], [w * B, y - 3.6]], 0.6, k, M.hood);
    if (!one) {
      // the scarf, wound round; the end of it down his back, blowing
      const w = p.wind || 0;
      lay([[-17, 17], [-6, 21.6], [8, 21], [17.6, 15.6]], 4.6, 4.4, M.cloth);
      line([[-16, 19.6], [0, 23.6], [16.6, 18]], 0.5, 0.55, M.cloth);
      lay([[7, 21], [11 + w, 36], [9 + w * 4, 52], [13 + w * 8, 70]], 4.6, 5.6, M.cloth);
      line([[8, 26], [10.4 + w, 38], [9 + w * 4, 54], [11.4 + w * 8, 72]], 0.45, 0.6, M.cloth);
      for (const d of [-3.4, -0.6, 2.4]) lay([[13 + w * 8 + d, 72], [13.6 + w * 9 + d * 1.2, 80]], 1.1, 0.4, M.cloth);
    }
    // his head: the hood, the seam down it, a point to the back of it
    const tip = one ? -27.6 : -31;
    area(R, F, -23, -34, 23, 24, (u, v) => { const x = u - at(v); return v < 0 ? pow(Math.abs(x) / (20 * Math.sqrt(B)), 2) + pow(v / tip, one ? 2.2 : 1.8) <= 1 : Math.abs(x) < (20 - pow(v / 20, 2) * 4.4) * Math.sqrt(B) && v < 20 - (x / 20) ** 2 * 3; }, M.hood, (u, v) => { const k = (u - at(v)) / 21.5, j = clamp(v / 30, -1, 1); return [k * 0.92, j * 0.7, Math.sqrt(Math.max(0.05, 1 - k * k * 0.8 - j * j * 0.4))]; });
    line([[0, tip + 2], [0.8, -12], [0.4, 4], [0, 18]], 0.42, 0.55, M.hood);
    for (const side of [-1, 1]) {
      line([[side * 3, tip + 6], [side * 9, -12], [side * 10.4, 4], [side * 7, 17]], 0.5, 0.74, M.hood);
      line([[side * 13, -18], [side * 16.4, -2], [side * 13, 14]], 0.5, 0.7, M.hood);
    }
    shadeArea(R, F, -22, 14, 22, 26, (u, v) => { const x = u - at(v), e = 20 - (x / 20) ** 2 * 3; return v > e && v < e + 2.6 && Math.abs(x) < 17; }, 0.5);
  }

  // --- his face ---------------------------------------------------------------------------------------------------------------

  const NEAR = [-40, -36, 40, 54];

  function paintFace(R, F, man, p) {
    const M = materials(R, man), one = man === MEN.one, W = one ? 1.06 : 0.95, a = (p.look || 0) * 0.2, T = turned(F, a, 18.4), px = 1 / F.s, br = p.breath || 0, knit = p.brow == null ? 1 : p.brow;
    const line = (G, pts, w, k, only) => crease(R, G, pts, Math.max(w, 0.45 * px), k, only);
    const tip = one ? -29 : -33;

    // the cowl on his shoulders; the hood, and the dark inside it
    area(R, F, -40, 14, 40, 56, (u, v) => v > 18 + pow(Math.max(0, Math.abs(u) - 10) / 26, 1.5) * 16, M.hood, (u, v) => [u / 46, -0.25 + sin(v * 0.5 + u * 0.05) * 0.2, 0.8]);
    area(R, F, -32, -36, 32, 34, (u, v) => (v < 0 ? pow(Math.abs(u) / (25 * W), 2.1) + pow(v / tip, one ? 2.1 : 1.7) <= 1 : Math.abs(u) < (25 + sin(v * 0.13) * 1.5) * W && v < 32 - (u / 25) ** 2 * 5), M.hood, (u, v) => { const k = u / (27 * W), j = clamp(v / 34, -1, 1); return [k * 0.95, j * 0.5, Math.sqrt(Math.max(0.05, 1 - k * k * 0.85 - j * j * 0.25))]; });
    const open = (u, v, g = 0) => { const top = -17.4 - g, bot = 27 + g; return v > top && v < bot && Math.abs(u - a * 5) < (16.4 * W + g) * pow(sin(PI * clamp((v - top) / (bot - top) * 0.86 + 0.1, 0, 1)), 0.55); };
    area(R, F, -22, -22, 22, 32, (u, v) => open(u, v, 2.1), M.hood, (u, v) => [u / 40, v < 0 ? -0.75 : -0.2, 0.6]); // (its edge, turned back)
    area(R, F, -22, -22, 22, 32, (u, v) => open(u, v), M.inside);
    for (const side of [-1, 1]) {
      line(F, [[side * 5, tip + 3], [side * 14 * W, -20], [side * 21 * W, -4], [side * 21 * W, 14], [side * 16, 28]], 0.55, 0.62, M.hood);
      line(F, [[side * 19 * W, -20], [side * 24 * W, -6], [side * 23.4 * W, 12]], 0.45, 0.72, M.hood);
      line(F, [[side * 12, 34], [side * 24, 38], [side * 36, 48]], 0.6, 0.62, M.hood);
      line(F, [[side * 6, 40], [side * 18, 45], [side * 28, 54]], 0.6, 0.66, M.hood);
    }
    line(F, [[0, tip + 1.6], [0.4, -23], [0, -19.6]], 0.4, 0.6, M.hood);

    // the strip of him there is to see
    area(R, F, -18, -16, 18, 8, (u, v) => open(u, v, -1.6) && v > -15 && v < 7.5, M.skin, (u, v) => { const k = u / 18; return [Math.sign(k) * pow(Math.abs(k), 1.6) * 0.9, (v + 2) / 40, Math.sqrt(Math.max(0.1, 1 - k * k))]; });
    shadeArea(R, F, -18, -17, 18, 8, (u, v) => v < -8.6 + (u / 16) ** 2 * 3, (u, v) => 0.34 + clamp((v + 15) / 7, 0, 1) * 0.42, M.skin); // (deep under the hood's edge)
    for (const side of [-1, 1]) shadeArea(R, T, side * 8.4 - 8, -8, side * 8.4 + 8, 5, (u, v) => Math.hypot((u - side * 7.6) / 7.4, (v + 2) / 5) < 1, 0.76, M.skin);
    line(T, [[-2.2, -5.4], [-1.9, 0], [-2.7, 4]], 0.4, 0.74, M.skin); // (the side of his nose)
    if (one) line(T, [[10.6, -11.4], [9.2, -7.4]], 0.4, 0.8, M.skin);

    // his eyes: narrow, level, on whoever it is
    const E = Object.assign({ inner: 3.5, outer: 13.4, at: 8.2 }, man.eye), lid = p.lid == null ? 1 : p.lid;
    for (const side of [-1, 1]) {
      const tOf = (u) => (u * side - E.inner) / (E.outer - E.inner), base = (t) => 0.9 - 1.5 * t, hump = (t, k) => pow(Math.max(0, sin(PI * clamp(t, 0, 1))), k);
      const low = (t) => base(t) + E.down * hump(t, 0.8) * 0.8 - knit * 0.2, top = (t) => base(t) - E.up * hump(pow(clamp(t, 0, 1), 0.9), 0.62) + knit * (2.1 * pow(1 - clamp(t, 0, 1), 1.1) + 0.9), up = (t) => low(t) - (low(t) - Math.min(low(t), top(t))) * lid;
      const box = side < 0 ? [-17, -8, -1.5, 6] : [1.5, -8, 17, 6], cu = side * E.at + (p.look || 0) * 2.6, cv = -0.5 + knit * 0.4, [rx, ry] = E.iris, I = man.iris.map(C);
      each(R, T, ...box, (u, v) => { const t = tOf(u); return t > 0 && t < 1 && v > up(t) && v < low(t); }, (x, y, u, v) => {
        const d = ((u - cu) / rx) ** 2 + ((v - cv) / ry) ** 2, under = v - up(tOf(u));
        if (((u - cu) / 1.15) ** 2 + ((v - cv) / 1.6) ** 2 <= 1) return R.fix(x, y, C(man.pupil));
        if (d <= 1) return R.fix(x, y, I[clamp(Math.round(d > 0.72 ? 0.8 : clamp((v - cv) / ry * 0.5 + 0.5, 0, 1) * 3.8 + 0.6 + (bayer(x, y) - 0.5) * 0.7 - (under < 0.9 ? 1 : 0)), 0, 4)]);
        R.fix(x, y, C(under < 1.1 ? '#8f8a9e' : '#dcd8e2'));
      });
      ink(R, T, side < 0 ? -18 : 1, -9, side < 0 ? -1 : 18, 6, (u, v) => { const t = tOf(u); return t > -0.05 && t < 1.12 && Math.abs(v - (lid > 0.1 ? up(Math.min(1, t)) : low(t)) + 0.3) < Math.max(0.6 * px, 0.75 - Math.max(0, t - 1) * 5); }, C('#120c14'));
      line(T, [[side * 5, 3.4], [side * 9, 4.7], [side * 13, 3]], 0.42, 0.62, M.skin); // (the bags under them)
      // his brow
      const pts = curve([[side * 2.4, -4.9 + knit * 1.6], [side * 8.4, -7.6 + knit * 0.8], [side * 15.4, -8.4 - knit * 0.4]], 5), H = man.heavy;
      ink(R, T, side < 0 ? -17 : 1, -13, side < 0 ? -1 : 17, 1, (u, v) => {
        if ((one && side > 0 && Math.abs(u - 10.4 + (v + 7) * 0.3) < 0.75) || !open(u + a * 4.6, v, -1.4)) return false; // (the nick out of it; the hood's edge)
        for (let i = 0; i < pts.length - 1; i++) { const [d, t] = seg(u, v, pts[i], pts[i + 1]), k = (i + t) / (pts.length - 1); if (d < Math.max(0.6 * px, H * (k < 0.25 ? 0.75 + k : 1 - (k - 0.25) * 0.85))) return true; }
        return false;
      }, C(man.brow));
    }
    if (knit > 0.5) for (const side of [-1, 1]) line(T, [[side * 1, -7.4], [side * 0.8, -4.4]], 0.32, 0.6, M.skin);

    // the cloth over the rest of him: up over the bridge of his nose, in under the hood either side
    const edge = (u) => 5 - 3.4 * Math.exp(-((u / 4.6) ** 2)) - (u / 17) ** 2 * 1.2;
    area(R, T, -18, 0, 18, 32, (u, v) => v > edge(u) && open(u + a * 4, v, -0.5), M.cloth, (u, v) => {
      const k = u / 18, ridge = Math.exp(-((u / 4) ** 2)) * Math.exp(-(((v - 6) / 5) ** 2)), hollow = br * Math.exp(-(((v - 15.6) / 3.4) ** 2) - (u / 5) ** 2);
      return [Math.sign(k) * pow(Math.abs(k), 1.5) * 0.9 + (u > 0 ? 0.5 : -0.5) * ridge * Math.min(1, Math.abs(u) / 1.5) - (u / 5) * hollow, (v - 10) / 40 + (v > 11 && v < 14 ? 0.25 : 0) - hollow * (v - 15.6) * 0.24, 0.8];
    });
    line(T, [[-16, edge(16) + 1], [-5, edge(5) + 1.1], [0, edge(0) + 1.3], [5, edge(5) + 1.1], [16, edge(16) + 1]], 0.4, 0.7, M.cloth);
    for (const side of [-1, 1]) {
      line(T, [[side * 3.4, 9.4], [side * 9, 8.4], [side * 16, 5]], 0.5, 0.66, M.cloth);
      line(T, [[side * 4.4, 14.6], [side * 10, 14.4], [side * 16, 10.6]], 0.5, 0.68, M.cloth);
      line(T, [[side * 3, 21], [side * 9, 20.4], [side * 14, 16]], 0.5, 0.7, M.cloth);
    }
    line(T, [[-4.6, 15.4], [0, 16.4 + br], [4.6, 15.4]], 0.5 + br * 0.4, 0.62 - br * 0.12, M.cloth);

    // and round his neck: the strap across him, or the scarf
    if (one) {
      strand(R, F, [[25, 33], [6, 50], [-2, 57]], 3, 3, M.hide);
      area(R, F, 8, 38, 20, 50, (u, v) => { const d = Math.max(Math.abs((u - 13.6) * 0.75 - (v - 43.4) * -0.66), Math.abs((u - 13.6) * -0.66 + (v - 43.4) * -0.75)); return d < 3.6 && d > 2.5; }, M.steel, (u, v) => [(u - 13.6) / 6, 0.35 + (v - 43.4) / 9, 0.7]);
    } else {
      const sag = (u) => 5.6 - (u / 26) ** 2 * 7.4 + u * 0.03;
      area(R, F, -30, 16, 30, 54, (u, v) => { const w = v - sag(u); return w > 20.5 && w < 46 && Math.abs(u) < 25.4 + sin(v * 0.42) * 1.2 + (w - 20) * 0.06; }, M.cloth, (u, v) => {
        // (each turn of it round over the one under, and creased along)
        const w = v - sag(u) - 20.5, i = Math.floor(w / 8.6), t = (w % 8.6) / 8.6, k = u / 27;
        return [k * 0.9 + sin(u * 0.4 + i * 2) * 0.16, (t - 0.42) * 1.25 + sin(u * 0.22 + i * 1.7 + t * 4) * 0.16, Math.sqrt(Math.max(0.08, 1 - k * k * 0.8))];
      });
      for (let i = 0; i < 3; i++) {
        const y = 20.5 + 8.6 * i, fold = (from, to, dy, w, k) => line(F, [0, 0.33, 0.67, 1].map((t) => { const u = from + (to - from) * t; return [u, sag(u) + y + dy * (0.7 + 0.3 * sin(t * 5 + i))]; }), w, k, M.cloth);
        if (i) fold(-25, 25, 0, 0.62, 0.4);
        fold(-21, 4 + i * 5, 3.2, 0.4, 0.64);
        fold(-6 - i * 4, 22, 5.8, 0.4, 0.68);
      }
    }
  }

  // --- lit: against the light in the clearing, from behind; from over their shoulders, close to -----------------------------------

  const AGAINST = { ambient: 0.22, lights: [{ rim: true, power: 0.95, sharp: 2, dir: [0.5, -1], bias: 0.7 }, { x: 60, y: -120, z: 26, power: 0.42 }] };
  const HARD = { ambient: 0.26, lights: [{ x: 60, y: -80, z: 60, power: 0.66 }, { rim: true, power: 0.55, sharp: 2.2, dir: [-0.8, -0.6], bias: 0.7 }] };
  const K = keeper(null, 60);

  NT.SpyFilm = {
    AGAINST, HARD,
    back: (who, pose = {}, opts = {}) => K.get('back' + who, pose, Object.assign({ light: AGAINST }, opts), opts.crop || TALL, (R, F, fits) => paintBack(R, F, MEN[who], pose, fits)),
    face: (who, pose = {}, opts = {}) => K.get('face' + who, pose, Object.assign({ light: HARD }, opts), opts.crop || NEAR, (R, F) => paintFace(R, F, MEN[who], pose)),
    clear: K.clear,
  };
})(window.NT);
