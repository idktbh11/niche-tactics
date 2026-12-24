/*
 * The princesses in the cutscene where you first see them (js/game/films/commotion-film.js): big, lit like models
 * (NT.Relief), painted in their own units with the tools the girl in the cell was (js/art/samurai-art.js). They're who
 * they are in the dialogue box and out in the forest (princess-portraits.js, princesses.js): same hair, same clothes.
 *
 *   elysia, on her guard: her weight low, her feet apart, one arm stretched out across in front of her little sister, the
 *   other hand a fist, her teeth gritted - and ellia behind that arm, holding on to it with both hands. All of it's
 *   measured from the middle of elysia's face, 0, 0: her chin's at 18, ellia's face is at 49, 42, their feet are at 183.
 *
 *   draw(ctx, x, y, pose, opts)   the two of them, elysia's face at (x, y). pose: { look (-1 to 1: whichever of the men
 *                 she's looking at - her head goes round a bit, her eyes a lot), glare (0-1: her lids and her brows, hard
 *                 down), lid (0 shut - 1), grit (0-1: her jaw, tighter), breath (0-1), wind (-1 to 1: the front of her hair,
 *                 blown a bit to one side), hide (0-1: ellia, further down behind that arm), l: ellia's { look, lid, mouth
 *                 ('shut', 'gasp') } }. The wind and the hiding are only how it's put down: nothing's painted again for them.
 *                 opts: { scale, crop, light }, as for figure() in samurai-art.js, and tint (a colour multiplied over them)
 *   parts(pose, opts)             what draw() puts down, painted: for getting it done ahead of time. They're in three
 *                 layers, so that not all of it has to be painted again when only one thing moves: ellia; elysia from the
 *                 neck down (and ellia's hands, on her arm); elysia's head
 *
 * What's painted is kept by what it was asked for. No light in anybody's eyes. tools: what the spies in the same cutscene
 * (js/art/spy-film.js) are painted with too - turned (a frame for what's on a face, turned to one side), hand, cuff, and
 * keeper (paints things in units, lights them, keeps them).
 */
(function (NT) {
  'use strict';

  const { Color, Relief } = NT;
  const { clamp } = NT.Utils;
  const C = (h) => Color.toInt(h);
  const { frame, each, area, shadeArea, ink, seg, curve, strand } = NT.SamuraiArt.tools;
  const litRamp = NT.HeroFilm.litRamp;
  const bayer = NT.PixelBuffer.bayer;

  // --- what they're made of ------------------------------------------------------------------------------------------

  const DARK = { skin: '#7c3a48', hair: '#5a2f0c', cloth: '#3a3450', green: '#06201a', wood: '#1e0f0c', black: '#020207' };
  function materials(R) {
    const m = (name, base, n, light, at, dark, more) => R.material(name, litRamp(base, n, light, at, dark), more);
    return {
      skin: m('skin', '#f8d2bf', 8, '#fff6ee', 0.7, DARK.skin),
      blush: m('blush', '#f3a8a4', 7, '#ffdcd6', 0.7, DARK.skin),
      lips: m('lips', '#d87c80', 6, '#f8c0bc', 0.66, '#5a1c2c'),
      hair: m('hair', '#eab850', 9, '#fdebae', 0.6, DARK.hair, { shine: 0.2, gloss: 20, gain: 0.86 }),
      sheen: m('sheen', '#fae090', 6, '#fff9dc', 0.62, DARK.hair, { gain: 0.95 }),
      braid: m('braid', '#efc258', 8, '#fff0b8', 0.62, DARK.hair, { shine: 0.24, gloss: 14, gain: 0.92 }),
      dress: m('dress', '#efe6d4', 8, '#ffffff', 0.7, DARK.cloth),
      green: m('green', '#2f8660', 8, '#8fe0b0', 0.6, DARK.green),
      legs: m('legs', '#25694c', 7, '#7ccf9c', 0.6, DARK.green),
      gold: m('gold', '#d8a63c', 7, '#fff4c0', 0.6, '#4a2c08', { shine: 0.4, gloss: 16 }),
      hide: m('hide', '#80522f', 7, '#dca873', 0.6, DARK.wood),
      boot: m('boot', '#6a4226', 7, '#c08c5c', 0.6, DARK.wood),
      wood: m('wood', '#c79c62', 5, '#fff0cc', 0.6, DARK.wood),
      feather: m('feather', '#e8e2f0', 6, '#ffffff', 0.62, '#3c4468'),
      leaf: m('leaf', '#34915f', 7, '#a4f0c0', 0.58, '#0c3020', { shine: 0.2, gloss: 14 }),
      stone: m('stone', '#b8e2ee', 6, '#ffffff', 0.56, '#3a6a86', { shine: 0.5, gloss: 20 }),
      gem: m('gem', '#38c484', 6, '#d8ffe8', 0.56, '#0c3a26', { shine: 0.5, gloss: 20 }),
      frock: m('frock', '#b5a4e4', 8, '#f2ecff', 0.66, '#3a2c66'),
      collar: m('collar', '#f2eee2', 7, '#ffffff', 0.7, '#5a567a'),
      bow: m('bow', '#e2604f', 7, '#ffb8a4', 0.62, '#4a1018'),
      cord: m('cord', '#7a5232', 5, '#c89c6c', 0.6, DARK.wood),
    };
  }
  const INK = { lash: C('#2a1830'), lower: C('#96606e'), brow: C('#a8702a'), white: C('#fdfcff'), whiteSh: C('#c9cce4'), pupil: C('#04140c'), tooth: C('#ffffff'), toothSh: C('#dcdcec'), gap: C('#9a8ca8'), seam: C('#d6d2e2'), lip: C('#9c3c4c'), mouth: C('#4c1426'), tear: C('#bfe2ff') };
  const IRIS = ['#0a3422', '#125a39', '#1f8a56', '#38b272', '#7fdca0', '#b0f2c2'].map(C);

  const pow = Math.pow, sin = Math.sin, PI = Math.PI;
  const hump = (t, k) => pow(Math.max(0, sin(PI * clamp(t, 0, 1))), k);

  /** A frame for what's on a face turned `a` radians to one side: round the front of her head (r: how round it is). */
  function turned(F, a, r = 17.6) {
    if (!a) return F;
    const go = (u, by) => r * sin(clamp(Math.asin(clamp(u / r, -1, 1)) + by, -PI / 2, PI / 2));
    return { s: F.s, P: (u, v) => F.P(go(u, a), v), L: (x, y) => { const [u, v] = F.L(x, y); return [go(u, -a), v]; }, N: F.N };
  }

  // --- their faces ---------------------------------------------------------------------------------------------------

  // half: how wide the face is at v; eye: from its inner corner to its outer, how far its lids open up and down, the iris
  const FACE = {
    elysia: {
      half: (v) => (v <= 3 ? 16 * Math.sqrt(Math.max(0, 1 - ((v - 3) / 24) ** 2)) : 16 * pow(Math.max(0, 1 - pow((v - 3) / 15.4, 1.55)), 0.74)), chin: 18.4,
      eye: { inner: 3, outer: 13.7, y0: 1.7, y1: 0, up: 7.9, down: 3, at: 8.3, iy: -0.6, iris: [4.35, 5.8], pupil: [1.6, 2.5], lash: 1.2 },
      cheek: [10.6, 7.2], nose: 7, mouth: 12,
    },
    ellia: {
      half: (v) => (v <= 2 ? 17.2 * Math.sqrt(Math.max(0, 1 - ((v - 2) / 23) ** 2)) : 17.2 * pow(Math.max(0, 1 - pow((v - 2) / 14.2, 1.9)), 0.62)), chin: 16.2,
      eye: { inner: 3.1, outer: 13.9, y0: 1.9, y1: 0.4, up: 7.2, down: 3.6, at: 8.5, iy: -0.5, iris: [4.5, 5.7], pupil: [1.6, 2.4], lash: 1.25 },
      cheek: [11, 7.2], nose: 6.4, mouth: 10.8,
    },
  };

  /** One eye of hers (side: -1 the left as you look at her). o: { look, lid, glare, sad (0-1: its lid down toward the outer corner), tear }. */
  function eye(R, F, D, side, o) {
    const E = D.eye, px = 1 / F.s, lid = o.lid == null ? 1 : o.lid, glare = o.glare || 0, sad = o.sad || 0;
    const tOf = (u) => (u * side - E.inner) / (E.outer - E.inner), base = (t) => E.y0 + (E.y1 - E.y0) * t;
    const low = (t) => base(t) + E.down * hump(pow(clamp(t, 0, 1), 1.12), 0.72) * (1 - glare * 0.34) - glare * 0.25;
    const top = (t) => base(t) - E.up * hump(pow(clamp(t, 0, 1), 0.86), 0.6) + glare * (3.4 * pow(1 - clamp(t, 0, 1), 1.3) + 0.4) + sad * 2.4 * clamp(t, 0, 1);
    const up = (t) => low(t) - (low(t) - Math.min(low(t), top(t))) * lid;
    const box = side < 0 ? [-E.outer - 4, -10, -1.5, 7] : [1.5, -10, E.outer + 4, 7];
    const open = (u, v) => { const t = tOf(u); return t > 0 && t < 1 && v > up(t) && v < low(t); };
    if (lid > 0.08) {
      const cu = side * E.at + (o.look || 0) * 2.9, cv = E.iy + glare * 0.5, [rx, ry] = E.iris, [qx, qy] = E.pupil;
      each(R, F, ...box, open, (x, y, u, v) => {
        const t = tOf(u), under = v - up(t), a = ((u - cu) / rx) ** 2 + ((v - cv) / ry) ** 2;
        if (((u - cu) / qx) ** 2 + ((v - cv + 0.2) / qy) ** 2 <= 1) return R.fix(x, y, INK.pupil);
        if (a <= 1) {
          // dark round its edge and up under the lid, paler and paler down toward the bottom of it
          const k = clamp((v - cv) / ry * 0.5 + 0.5, 0, 1), l = a > 0.74 ? k * 1.6 : under < 1.3 ? 0.4 + k : k * 4.9 + 0.3 + (bayer(x, y) - 0.5) * 0.8;
          return R.fix(x, y, IRIS[clamp(Math.round(l), 0, IRIS.length - 1)]);
        }
        R.fix(x, y, under < Math.max(1.5, px) || t < 0.07 ? INK.whiteSh : INK.white);
      });
      if (o.tear) each(R, F, ...box, (u, v) => { const t = tOf(u); return open(u, v) && t > 0.12 && t < 0.93 && v > low(t) - 0.95 - 0.35 * sin(t * 9 + side); }, (x, y) => R.fix(x, y, INK.tear));
      // her lower lid: a thin line of it, from the middle out
      ink(R, F, ...box, (u, v) => { const t = tOf(u); return t > 0.3 && t < 1.02 && Math.abs(v - low(t) - 0.2) < Math.max(0.3, 0.42 * px); }, INK.lower);
      // (the crease over it)
      shadeArea(R, F, box[0], -13, box[2], 4, (u, v) => { const t = tOf(u); return t > 0.1 && t < 0.96 && Math.abs(v - top(t) + 2.3 - glare * 0.6) < Math.max(0.34, 0.4 * px); }, 0.66);
    }
    // the lashes: a heavy line along the lid, out past the corner and up in a flick; two more under that
    const line = (t) => (lid > 0.08 ? up(t) : low(t) - 0.3), thick = (t) => Math.max(0.62 * px, (0.42 + E.lash * 0.62 * pow(clamp(t, 0, 1), 0.65)) * (t > 1 ? Math.max(0, 1 - (t - 1) / 0.3) : 1));
    ink(R, F, box[0], box[1] - 3, box[2], box[3], (u, v) => {
      const t = tOf(u);
      if (t < -0.03 || t > 1.28) return false;
      return Math.abs(v - (line(Math.min(1, t)) - 0.35 - (t > 1 ? (t - 1) * 7.5 : 0))) < thick(t);
    }, INK.lash);
    if (F.s > 0.9) for (const [t, du, dv] of [[0.96, 2.3, 0.5], [0.8, 1.6, -2.1]]) {
      const a = [side * (E.inner + (E.outer - E.inner) * t), line(t) - 0.3], b = [a[0] + side * du, a[1] + dv];
      ink(R, F, Math.min(a[0], b[0]) - 1, Math.min(a[1], b[1]) - 1, Math.max(a[0], b[0]) + 1, Math.max(a[1], b[1]) + 1, (u, v) => { const [d, k] = seg(u, v, a, b); return d < Math.max(0.5 * px, 0.62 - k * 0.4); }, INK.lash);
    }
  }

  /** Her brows: raise (up), knit (the inner ends hard down; under 0, up: frightened). */
  function brows(R, F, y, [raise, knit], width = 1.15) {
    const px = 1 / F.s;
    for (const side of [-1, 1]) {
      const pts = curve([[side * 3.1, y + 1.2 + knit * 3 - raise * 1.2], [side * 8.6, y - 1.3 + knit * 0.5 - raise * 1.5], [side * 14.8, y + 0.7 - knit * 0.9 - raise]], 5);
      ink(R, F, side < 0 ? -16 : 2, y - 7, side < 0 ? -2 : 16, y + 7, (u, v) => {
        for (let i = 0; i < pts.length - 1; i++) {
          const [d, t] = seg(u, v, pts[i], pts[i + 1]), k = (i + t) / (pts.length - 1);
          if (d < Math.max(0.55 * px, width * (k < 0.2 ? 0.7 + k * 1.5 : 1 - (k - 0.2) * 0.8))) return true;
        }
        return false;
      }, INK.brow);
    }
  }

  /** Her mouth, with her teeth gritted: both rows of them, shut hard, right across. k: how hard. */
  function gritted(R, M, F, cv, k) {
    const px = 1 / F.s, w = 4.9 + k * 0.3, h = 2.05 - k * 0.14;
    // (wider along the top, its corners dragged down and back)
    const shape = (u, v, grow) => { const a = Math.abs(u) / (w + grow), y = v - cv - 0.5 * a * a; return pow(a, 2.7) + pow(Math.abs(y) / (h + grow * 0.9), 2.7) <= 1; };
    shadeArea(R, F, -9, cv - 5, 9, cv + 6, (u, v) => shape(u, v, 1.5) && v > cv, 0.8, M.skin);
    ink(R, F, -8, cv - 4, 8, cv + 4.5, (u, v) => shape(u, v, Math.max(0.42, 0.7 * px)), INK.lip);
    each(R, F, -8, cv - 4, 8, cv + 4.5, (u, v) => shape(u, v, 0), (x, y, u, v) => {
      const m = v - cv - 0.5 * (u / w) ** 2, lower = m > 0.12;
      if (Math.abs(m - 0.12) < Math.max(0.24, 0.42 * px)) return R.fix(x, y, INK.gap);
      if (F.s > 0.9) for (const t of lower ? [-2.8, -0.95, 0.95, 2.8] : [-3.5, -1.7, 0, 1.7, 3.5]) if (Math.abs(u - t) < 0.3 * px + 0.04) return R.fix(x, y, INK.seam);
      R.fix(x, y, Math.abs(u) > w * 0.84 ? INK.toothSh : INK.tooth);
    });
    shadeArea(R, F, -4, cv + 2.4, 4, cv + 5, (u, v) => Math.hypot(u / 2.2, (v - cv - 3.6) / 0.5) < 1, 0.84, M.skin); // (under it)
  }

  /** The face itself, its colour, her nose: nothing on it that says how she feels. T: its frame, turned (a: how far). */
  function skin(R, M, F, T, D, a) {
    const mid = (v) => a * 9 * clamp(v / 16, 0, 1.1), inFace = (u, v) => v > -22 && v < D.chin && Math.abs(u - mid(v)) <= D.half(v);
    const normal = (x, v) => {
      const u = x - mid(v);
      const a = Math.min(1, Math.abs(u) / Math.max(1, D.half(v))), nu = Math.sign(u) * pow(a, 1.7) * 0.88, nv = (v - 1) / 46 + (v > D.chin - 3.5 ? ((v - D.chin + 3.5) / 3.5) * 0.35 : 0);
      return [nu, nv, Math.sqrt(Math.max(0.05, 1 - nu * nu - nv * nv * 0.5))];
    };
    area(R, F, -21, -23, 21, D.chin + 1, inFace, M.skin, normal);
    for (const side of [-1, 1]) {
      const [cu, cv] = D.cheek;
      each(R, T, side * cu - 5, cv - 3, side * cu + 5, cv + 3, (u, v) => { const d = Math.hypot((u - side * cu) / 4.6, (v - cv) / 2.3); return d < 1 && bayer(Math.floor(u * F.s + 90), Math.floor(v * F.s + 90)) > d * 1.1 + 0.02; }, (x, y) => { if (R.matAt(x, y) === M.skin) R.mat[y * R.w + x] = M.blush; });
    }
    // her nose: hardly anything - the light on the end of it, the shadow under
    const n = D.nose;
    shadeArea(R, T, -2, n - 1, 3, n + 2, (u, v) => Math.hypot((u - 0.4) / 1.05, (v - n - 0.7) / 0.5) < 1, 0.66, M.skin);
  }

  /** Whatever's over her face throws a shadow on it, just under. */
  function fringeShadow(R, M, F, over, deep = 2) {
    const reach = Math.max(1, Math.round(deep * F.s));
    for (let y = R.h - 1; y >= 0; y--) for (let x = 0; x < R.w; x++) {
      const m = R.matAt(x, y);
      if (m !== M.skin && m !== M.blush) continue;
      for (let k = 1; k <= reach; k++) if (over.includes(R.matAt(x, y - k))) { R.shade(x, y, 0.62 + (k / reach) * 0.26); break; }
    }
  }

  // --- elysia -----------------------------------------------------------------------------------------------------------

  const HEAD = [0, -5, 25.5];
  const FULL = [-62, -46, 94, 188]; // (all of the two of them)
  const lean = (p) => (p.look || 0) * 0.27; // (how far round her head goes)

  /** A long wave of hair, from (u0, v0) down `len`, out to its side by `out`: points along it. */
  function wavy(side, u0, v0, len, out, ph, amp) {
    const pts = [];
    for (let i = 0; i <= 11; i++) {
      const t = i / 11;
      pts.push([side * (u0 + out * t + sin(t * 9.4 + ph) * amp * (0.3 + t * 0.9)), v0 + t * len]);
    }
    return pts;
  }

  /** Her hair behind: down past her hips both sides, in waves. */
  function hairBehind(R, M, F) {
    area(R, F, -28, -31, 28, 74, (u, v) => (u / 23.5) ** 2 + ((v + 5) / 25) ** 2 <= 1 || (v > -5 && v < 70 && Math.abs(u) < 23 + v * 0.05), M.hair, (u, v) => [u / 34, 0.35, 0.8]);
    shadeArea(R, F, -28, -8, 28, 74, (u, v) => Math.abs(u) < 26, (u, v) => 0.44 + Math.max(0, Math.abs(u) - 14) * 0.02, M.hair);
    for (const side of [-1, 1]) for (const [u0, len, out, ph, r] of [[9, 100, 2, 0.4, 6.4], [15.5, 108, 4, 1.7, 6.8], [20.5, 100, 6, 0.5, 6.8], [22, 84, 9, 1.4, 6], [21.6, 60, 11, 2.2, 4.8]]) {
      strand(R, F, wavy(side, u0, -6, len, out, ph + side * 0.3, 3.4), r, 0.7, M.hair, 0.12, HEAD);
    }
  }

  /** Her ears: long, out through her hair and back; a gold ring in each. a: how far round her head is (the far one's shorter). */
  function ears(R, M, F, a) {
    for (const side of [-1, 1]) {
      const k = 1 - side * a * 0.9, root = side * 15, tip = [side * (15 + 24 * k), -11.5], len = 24 * k;
      const mid = (t) => 0.5 + (tip[1] - 0.5) * pow(t, 1.25), wide = (t) => 5.2 * pow(1 - t, 0.8) * (0.8 + 0.7 * sin(PI * Math.min(1, t * 1.25))) + 0.25;
      const at = (u, v) => { const t = (u * side - root * side) / len; return [t, (v - mid(t)) / wide(t)]; };
      const box = side < 0 ? [tip[0] - 1, -18, root, 9] : [root, -18, tip[0] + 1, 9];
      area(R, F, ...box, (u, v) => { const [t, e] = at(u, v); return t >= 0 && t <= 1 && Math.abs(e) <= 1; }, M.skin, (u, v) => { const [t, e] = at(u, v); return [side * 0.25, e * 0.75, 0.75]; });
      // the hollow of it
      area(R, F, ...box, (u, v) => { const [t, e] = at(u, v); return t > 0.06 && t < 0.8 && e > -0.42 && e < 0.5 - t * 0.2; }, M.blush, () => [side * -0.2, -0.5, 0.7]);
      shadeArea(R, F, ...box, (u, v) => { const [t, e] = at(u, v); return t > 0.04 && t < 0.86 && Math.abs(e + 0.46) < 0.13; }, 0.6);
      const ring = [side * (15 + len * 0.17), 6.6];
      area(R, F, ring[0] - 2.4, ring[1] - 2.4, ring[0] + 2.4, ring[1] + 2.4, (u, v) => { const d = Math.hypot(u - ring[0], v - ring[1]); return d < 1.9 && d > 0.8; }, M.gold, (u, v) => [(u - ring[0]) / 3, (v - ring[1]) / 3, 0.8]);
    }
  }

  /** Her hair in front: parted in the middle and off her brow, long locks down either side, the braid over the top of it. */
  function hairFront(R, M, F, p) {
    const a = lean(p) * 14; // (how far the front of it's gone round)
    const lock = (pts, r0, r1, round = 0.5) => strand(R, F, pts, r0, r1, M.hair, round, HEAD), far = (side) => (side * a > 0 ? 1.3 : 0.85), go = (side) => side * a * (side * a > 0 ? 0.9 : 0.6);
    // the crown of it
    for (const side of [-1, 1]) {
      lock([[a * 0.7 - 0.5, -29.2], [side * 7.6 + a * 0.4, -29.4], [side * 16.4, -24], [side * 21.4, -12], [side * 22.2, 4]], 4.2, 3.6, 0.75);
      lock([[a * 0.7 - 0.5, -28.6], [side * 7 + a * 0.5, -26.6], [side * 14.6 + a * 0.25, -21], [side * 19.4, -10], [side * 20.2, 3]], 4.2, 3.4, 0.7);
    }
    // down either side of her face, over her shoulders and on down
    for (const side of [-1, 1]) {
      lock(wavy(side, 20.6 + go(side), -5, 68, 2, 0.9 + side * 0.2, 3), 4.4, 0.6, 0.15);
      lock(wavy(side, 18 + go(side), -8, 84, 1.4, 2.5 + side * 0.4, 2.9), 4.4, 0.6, 0.15);
      lock(wavy(side, 17.2 + go(side), 2, 48, 1, 4 + side * 0.3, 2.2), 2.6, 0.4, 0.15);
    }
    // swept off her brow, one lock over the next
    for (const side of [-1, 1]) {
      lock([[a * 0.7 - 1, -26.6], [side * 7 + a * 0.8, -23.6], [side * 13 + a * 0.9, -16.4], [side * 16.9 + a * far(side), -6], [side * 17.4 + a * far(side), 7], [side * 15.8 + a * 0.7, 21]], 3.7, 0.7);
      lock([[a * 0.8 - 1, -26], [side * 5 + a, -21.6], [side * 10 + a, -15.8], [side * 14.4 + a * far(side), -8.4], [side * 16 + a * far(side), 0.5]], 2.8, 0.4);
    }
    lock([[a - 1.5, -25.4], [a + 1.4, -21], [a + 4.4, -16.6], [a + 5.6, -11.6]], 1.5, 0.25);
    lock([[a - 1, -25.6], [a - 4.6, -20.4], [a - 6.2, -15.4]], 1.4, 0.25);
    // the partings between the locks of it, and the light in a band across the top
    for (const side of [-1, 1]) for (const [x1, y1, x2, y2] of [[6, -28.6, 13, -23], [11, -27.6, 17.4, -19.4], [16.6, -24.4, 21.4, -13]]) {
      const q = curve([[a * 0.7 - 0.5, -29.6], [side * x1 * 0.6 + a * 0.6, y1 - 1.4], [side * x1 + a * 0.6, y1 + 1], [side * x2, y2], [side * (x2 + 2), y2 + 9]], 5);
      shadeArea(R, F, -26, -33, 26, 0, (u, v) => { for (let i = 0; i < q.length - 1; i++) if (seg(u, v, q[i], q[i + 1])[0] < Math.max(0.28, 0.45 / F.s)) return true; return false; }, 0.7, M.hair);
    }
    for (let i = -7; i <= 7; i++) {
      const u = i * 2.55 + a * 0.5, v = -22.6 + u * u * 0.034, n = [1.1, 2.3, 1.5, 2.7][(i + 8) & 3];
      area(R, F, u - 2, v - 4, u + 2, v + 4, (x, y) => Math.abs(y - v) < n && Math.abs(x - u - (y - v) * u * 0.02) < 0.95 * (1 - ((y - v) / n) ** 2), M.sheen, (x, y) => [u / 40, -0.3, 0.9]);
    }
    // the braid
    const N = 15;
    for (let i = 0; i < N; i++) {
      const th = PI * (1.1 + (i / (N - 1)) * 0.8), c = [Math.cos(th) * 21.4 + a * 0.5 * (1 - Math.abs(i / (N - 1) - 0.5) * 2), -3.4 + sin(th) * 21.2], tilt = th + PI / 2 + (i % 2 ? 0.62 : -0.62), ct = Math.cos(tilt), st = sin(tilt);
      const loc = (u, v) => [((u - c[0]) * ct + (v - c[1]) * st) / 2.7, (-(u - c[0]) * st + (v - c[1]) * ct) / 1.65];
      area(R, F, c[0] - 3.4, c[1] - 3.4, c[0] + 3.4, c[1] + 3.4, (u, v) => { const [x, y] = loc(u, v); return x * x + y * y <= 1; }, M.braid, (u, v) => { const [x, y] = loc(u, v), nu = x * 0.6 * ct - y * 0.8 * st, nv = x * 0.6 * st + y * 0.8 * ct; return [nu, nv, Math.sqrt(Math.max(0.05, 1 - nu * nu - nv * nv))]; });
      shadeArea(R, F, c[0] - 3.6, c[1] - 3.6, c[0] + 3.6, c[1] + 3.6, (u, v) => { const [x, y] = loc(u, v), d = x * x + y * y; return d > 0.72 && d < 1.24; }, 0.62);
    }
  }

  /** The circlet: a thin green stem across her brow and round over her hair, leaves off it, the pale stone in the middle. */
  function circlet(R, M, F, T) {
    const at = (u) => -9.4 - 3.4 * Math.sqrt(Math.max(0, 1 - (u / 21) ** 2)), pts = [-16.8, -12, -6, 0, 6, 12, 16.8].map((u) => [u, at(u)]);
    strand(R, T, pts, 0.62, 0.62, M.leaf);
    shadeArea(R, T, -17, -14, 17, -7, (u, v) => v > at(u) + 0.5 && v < at(u) + 1.5, 0.74, M.skin);
    for (const side of [-1, 1]) for (const [u, up] of [[3.6, 1], [6.4, -0.5], [8.8, 1], [11.6, -0.4], [13.8, 1]]) {
      const c = [side * (u + 1.5), at(u) - 1.7 * up], th = -side * (up > 0 ? 0.62 : -0.5), ct = Math.cos(th), st = sin(th);
      const loc = (x, y) => [((x - c[0]) * ct + (y - c[1]) * st) / 2.3, (-(x - c[0]) * st + (y - c[1]) * ct) / 0.95];
      area(R, T, c[0] - 3, c[1] - 3, c[0] + 3, c[1] + 3, (x, y) => { const [i, j] = loc(x, y); return Math.abs(i) <= 1 && Math.abs(j) <= 1 - i * i * 0.9; }, M.leaf, (x, y) => [0, loc(x, y)[1] < 0 ? -0.5 : 0.5, 0.85]);
    }
    area(R, T, -2.4, -13.6, 2.4, -7, (u, v) => (u / 1.6) ** 2 + ((v + 10.3) / 2.3) ** 2 <= 1, M.stone, (u, v) => [u / 2.2, (v + 10.3) / 3, 0.75]);
    shadeArea(R, T, -3, -14, 3, -6, (u, v) => { const d = (u / 1.6) ** 2 + ((v + 10.3) / 2.3) ** 2; return d > 0.7 && d < 1.9; }, 0.66);
  }

  /** Her head: over the rest of her. */
  function paintHead(R, M, F, p) {
    const T = turned(F, lean(p)), D = FACE.elysia, glare = p.glare == null ? 1 : p.glare;
    area(R, F, -22, -29, 22, 0, (u, v) => (u / 21) ** 2 + ((v + 5) / 24) ** 2 <= 1 && v < -1, M.hair, (u, v) => [u / 26, (v + 5) / 30, 0.7]);
    ears(R, M, F, lean(p));
    skin(R, M, F, T, D, lean(p));
    for (const side of [-1, 1]) shadeArea(R, T, side * 8.5 - 7, -9, side * 8.5 + 7, 5, (u, v) => Math.hypot((u - side * 8.2) / 7, (v + 3) / 5.4) < 1, 0.92, M.skin);
    for (const side of [-1, 1]) eye(R, T, D, side, { look: p.look, lid: p.lid, glare });
    brows(R, T, -9, [0, glare * 0.92], 0.8);
    if (glare > 0.6) for (const side of [-1, 1]) shadeArea(R, T, -3, -9, 3, -3, (u, v) => Math.abs(u - side * (1.3 + (v + 6) * 0.12)) < 0.26 && v > -7.4 && v < -5, 0.72, M.skin); // (between them, where they've drawn together)
    if (p.mouth === 'shut') ink(R, T, -4, 9, 4, 14, (u, v) => Math.abs(u) < 2.4 && Math.abs(v - D.mouth - (u / 2.4) ** 2 * 0.4) < Math.max(0.3, 0.45 / F.s), INK.lip);
    else gritted(R, M, T, D.mouth, p.grit || 0);
    hairFront(R, M, F, p);
    fringeShadow(R, M, F, [M.hair, M.braid], 1.7);
    circlet(R, M, F, T);
  }

  // where her arms go: the left out across in front of ellia, the right down at her side, bent, a fist
  const ARM = { l: [[22.5, 36.5], [39, 63], [66, 70]], r: [[-22.5, 36.5], [-38, 58], [-34, 78]] };

  /** A band of something round a limb, across it at t of the way from a to b, r out from the middle of it. */
  function cuff(R, F, a, b, t, r, thick, m) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], c = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    strand(R, F, [[c[0] - n[0] * r, c[1] - n[1] * r], [c[0] + n[0] * r, c[1] + n[1] * r]], thick, thick, m);
  }

  /** An open hand, its palm at c, its fingers out along `along` (radians: 0 to the right), the thumb round to one side of them (thumb: -1 or 1). */
  function hand(R, F, c, along, m, thumb = -1) {
    const pts = [[1.05, 6.4, 1.5], [0.5, 9.6, 1.35], [0.16, 10.6, 1.35], [-0.18, 10, 1.3], [-0.55, 8, 1.2]];
    for (const [off, len, r] of pts) {
      const th = along + off * thumb, d = [Math.cos(th), sin(th)], a = [c[0] + d[0] * 3, c[1] + d[1] * 3], e = [c[0] + d[0] * (3 + len), c[1] + d[1] * (3 + len)];
      strand(R, F, [a, [(a[0] + e[0]) / 2, (a[1] + e[1]) / 2 - 0.5], e], r, r * 0.8, m);
      shadeArea(R, F, a[0] - 4, a[1] - 4, a[0] + 4, a[1] + 4, (u, v) => Math.hypot(u - a[0], v - a[1]) < 1, 0.8, m);
    }
    area(R, F, c[0] - 6, c[1] - 6, c[0] + 6, c[1] + 6, (u, v) => ((u - c[0]) / 5) ** 2 + ((v - c[1]) / 4.3) ** 2 <= 1, m, (u, v) => [(u - c[0]) / 8, (v - c[1]) / 7, 0.8]);
  }
  function fist(R, M, F, c, m) {
    area(R, F, c[0] - 6, c[1] - 6, c[0] + 6, c[1] + 6, (u, v) => pow(Math.abs(u - c[0]) / 5.2, 2.5) + pow(Math.abs(v - c[1]) / 4.9, 2.5) <= 1, m, (u, v) => [(u - c[0]) / 6.4, (v - c[1]) / 6, 0.75]);
    for (const du of [-2.5, 0, 2.5]) shadeArea(R, F, c[0] - 5, c[1] - 1, c[0] + 5, c[1] + 5, (u, v) => Math.abs(u - c[0] - du) < 0.34 && v > c[1] - 0.6 && v < c[1] + 4.2, 0.55, m);
    strand(R, F, [[c[0] + 4, c[1] - 2.4], [c[0] + 1, c[1] - 0.7], [c[0] - 2.4, c[1] - 0.9]], 1.5, 1.3, m);
    shadeArea(R, F, c[0] - 5, c[1] - 2, c[0] + 5, c[1] + 2, (u, v) => Math.abs(v - c[1] - 0.9) < 0.4 && u > c[0] - 3 && u < c[0] + 3, 0.6, m);
  }

  /** Elysia from the neck down, on her guard (and ellia's hands, holding on to her arm). */
  function paintBody(R, M, F, p, fits) {
    const lift = -(p.breath || 0) * 0.9;
    // the quiver, at her right hip, the arrows in it sticking out behind her elbow
    for (const [du, dv] of [[-4.6, 1.2], [-0.4, -2.2], [3.6, 0.4]]) {
      const a = [-33 + du, 52 + dv], e = [-44.6 + du * 1.7, 31 + dv * 1.3], l = Math.hypot(e[0] - a[0], e[1] - a[1]);
      strand(R, F, [a, e], 0.8, 0.8, M.wood);
      const d = [(e[0] - a[0]) / l, (e[1] - a[1]) / l], n = [-d[1], d[0]];
      area(R, F, e[0] - 6, e[1] - 4, e[0] + 8, e[1] + 14, (u, v) => { const t = ((u - e[0]) * -d[0] + (v - e[1]) * -d[1]) / 9.4, k = (u - e[0]) * n[0] + (v - e[1]) * n[1]; return t > 0 && t < 1 && Math.abs(k) < 2.5 * Math.min(1, t * 2.4 + 0.24, (1 - t) * 4) && Math.abs(k) > 0.35; }, M.feather, (u, v) => [((u - e[0]) * n[0]) > 0 ? 0.35 : -0.35, -0.1, 0.9]);
    }
    strand(R, F, [[-16, 96], [-34, 51]], 6.2, 6.8, M.hide);
    cuff(R, F, [-16, 96], [-34, 51], 0.97, 6, 1.5, M.gold);
    cuff(R, F, [-16, 96], [-34, 51], 0.3, 5.4, 1, M.gold);

    // her legs, apart; boots
    if (fits(110, 196)) for (const side of [-1, 1]) {
      const hip = [side * 11, 104], knee = [side * 24, 135], foot = [side * 25.5, 178], calf = [side * 27.4, 152];
      strand(R, F, [hip, knee], 8.8, 6.4, M.legs);
      area(R, F, side * 24 - 6, 129, side * 24 + 6, 141, (u, v) => Math.hypot(u - side * 24, v - 135) < 6, M.legs, (u, v) => [(u - side * 24) / 7, (v - 137) / 8, 0.8]);
      strand(R, F, [knee, calf, foot], 6.2, 3.9, M.legs);
      strand(R, F, [[side * 26.6, 146], calf, [side * 26.4, 166], foot], 6.4, 4.5, M.boot);
      strand(R, F, [[side * 20, 143.5], [side * 26.6, 146], [side * 33, 144.6]], 1.9, 1.9, M.hide);
      for (const y of [156, 163, 170]) shadeArea(R, F, side * 26 - 9, y - 3, side * 26 + 9, y + 3, (u, v) => Math.abs(v - y - (u - side * 26) * side * 0.12) < 0.42, 0.62, M.boot);
      area(R, F, side * 28 - 12, 172, side * 28 + 12, 186, (u, v) => ((u - side * (27.6 + (v - 180) * 0.2)) / 7.8) ** 2 + ((v - 180.4) / 4.9) ** 2 <= 1 && v < 183.4, M.boot, (u, v) => [(u - side * 27.6) / 10, (v - 180) / 7, 0.7]);
      shadeArea(R, F, side * 28 - 12, 178, side * 28 + 12, 186, (u, v) => v > 182, 0.5, M.boot);
    }
    // her skirt: full, to just over the knee, a gold hem
    const flare = (v) => 13.4 + pow(clamp((v - 78) / 50, 0, 1), 0.82) * 20 + 0.8 * sin(v * 0.12), hem = (u) => 127 + sin(u * 0.42 + 0.6) * 1.7 - (u / 34) ** 2 * 3;
    const pleat = (u, v) => sin((u / flare(v)) * 11 + 0.5) * 0.34;
    area(R, F, -36, 76, 36, 132, (u, v) => v > 77 && v < hem(u) && Math.abs(u) < flare(v), M.dress, (u, v) => { const k = u / flare(v); return [k * 0.72 + pleat(u, v), 0.12, Math.sqrt(Math.max(0.08, 1 - k * k * 0.6))]; });
    shadeArea(R, F, -36, 78, 36, 132, (u, v) => sin((u / flare(v)) * 11 + 0.5 + PI * 0.75) > 0.94, 0.68, M.dress);
    area(R, F, -36, 112, 36, 134, (u, v) => v < hem(u) - 1.1 && v > hem(u) - 3.8 && Math.abs(u) < flare(v), M.gold, (u, v) => [u / flare(v) * 0.7 + pleat(u, v), 0, 0.8]);

    // her neck, in the shade of her chin
    area(R, F, -8, 12, 8, 36, (u, v) => Math.abs(u) <= 5.7 + Math.max(0, v - 25) * 0.6, M.skin, (u) => [u / 8, 0.05, Math.sqrt(Math.max(0, 1 - (u / 8) ** 2))]);
    shadeArea(R, F, -8, 12, 8, 30, (u, v) => v < 26 + Math.abs(u) * 0.2, 0.62, M.skin);

    // her body, in ivory; the green of the bodice laced over it
    const G = { s: F.s, P: (u, v) => F.P(u, v + lift), L: (x, y) => { const [u, v] = F.L(x, y); return [u, v - lift]; }, N: F.N }; // (up a little, as she breathes in)
    const half = (v) => (v < 40 ? 22.6 - (40 - v) * 0.35 : 20.4 - pow(clamp((v - 40) / 38, 0, 1), 0.9) * 7.4);
    area(R, G, -25, 26, 25, 82, (u, v) => v > 28.4 + pow(Math.abs(u) / 23, 2) * 5 && v < 81 && Math.abs(u) < half(v), M.dress, (u, v) => { const k = u / half(v); return [k * 0.8, -0.08, Math.sqrt(Math.max(0.05, 1 - k * k * 0.64))]; });
    area(R, G, -22, 44, 22, 84, (u, v) => v > 48.5 - Math.abs(u) * 0.1 + (Math.abs(u) < 5 ? (5 - Math.abs(u)) * 0.5 : 0) && v < 81 + (u / 14) ** 2 && Math.abs(u) < half(v) + 0.3, M.green, (u, v) => { const k = u / half(v); return [k * 0.84, -0.05, Math.sqrt(Math.max(0.05, 1 - k * k * 0.7))]; });
    for (const side of [-1, 1]) shadeArea(R, G, -16, 48, 16, 82, (u, v) => Math.abs(u - side * (8.6 - (v - 48) * 0.1)) < 0.42, 0.62, M.green); // (its seams)
    strand(R, G, [[-19.6, 47], [-9, 48.6], [0, 51], [9, 48.6], [19.6, 47]], 0.85, 0.85, M.gold);
    for (let i = 0; i < 5; i++) for (const side of [-1, 1]) strand(R, G, [[side * -2.6, 55 + i * 5], [side * 2.6, 58.6 + i * 5]], 0.5, 0.5, M.gold); // (the lacing)
    strand(R, G, [[-13.6, 80], [0, 82], [13.6, 80]], 1.5, 1.5, M.hide);
    area(R, G, -4, 77, 4, 86, (u, v) => pow(Math.abs(u) / 2.9, 4) + pow(Math.abs(v - 81.6) / 2.6, 4) <= 1, M.gold, (u, v) => [u / 6, (v - 81.6) / 6, 0.8]);

    // the strap, from her left shoulder down across her to the quiver
    strand(R, G, [[16.4, 33.6], [6, 50], [-6, 67], [-13.4, 78]], 2, 2, M.hide);
    shadeArea(R, G, -18, 32, 20, 82, (u, v) => { const [d] = seg(u, v, [16.4, 33.6], [-13.4, 78]); return d > 1.7 && d < 3; }, 0.7);

    // her arms: ivory sleeves to the elbow, their ends turned back in gold; then her own
    const arm = (A, hand) => {
      strand(R, G, [A[1], A[2]], 4.7, 3.7, M.skin);
      hand();
      strand(R, G, [A[0], [(A[0][0] + A[1][0]) / 2 + Math.sign(A[1][0]) * 1.6, (A[0][1] + A[1][1]) / 2 - 0.6], A[1]], 7.1, 6.7, M.dress);
      const e = [A[1][0] + (A[2][0] - A[1][0]) * 0.18, A[1][1] + (A[2][1] - A[1][1]) * 0.18];
      strand(R, G, [A[1], e], 6.7, 7.2, M.dress);
      cuff(R, G, A[1], A[2], 0.23, 6, 1.1, M.gold);
      for (const k of [0.3, 0.56]) shadeArea(R, G, Math.min(A[0][0], A[1][0]) - 8, A[0][1] - 8, Math.max(A[0][0], A[1][0]) + 8, A[1][1] + 6, (u, v) => { const [d, t] = seg(u, v, A[0], A[1]); return Math.abs(t - k - d * 0.022) < 0.022; }, 0.72, M.dress);
    };
    arm(ARM.r, () => fist(R, M, G, [ARM.r[2][0] + 0.6, ARM.r[2][1] + 3], M.skin));
    arm(ARM.l, () => {
      hand(R, G, [ARM.l[2][0] + 4.2, ARM.l[2][1] + 0.8], 0, M.skin);
      // (the bracer: that's the arm she holds the bow in)
      const [, a, b] = ARM.l, on = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      strand(R, G, [on(0.36), on(0.92)], 5, 4.4, M.hide);
      for (const t of [0.4, 0.9]) cuff(R, G, a, b, t, 4.4, 0.7, M.gold);
      for (const t of [0.52, 0.65, 0.78]) shadeArea(R, G, 34, 56, 72, 78, (u, v) => { const [d, k] = seg(u, v, a, b); return Math.abs(k - t) < 0.016; }, 0.55, M.hide);
    });

    // the collar over all that: wide, ivory, edged in gold, open at her throat; a gold leaf where it meets
    const low = (u) => 44.5 - (u / 23) ** 2 * 5.5;
    area(R, G, -25, 24, 25, 48, (u, v) => { const a = Math.abs(u); return a < 23.4 && v < low(u) && v > 26.4 + pow(a / 23, 1.6) * 5 && (a > 6.4 || v > 27) && !(a < 6.6 - (v - 27) * 0.62 && v < 38); }, M.dress, (u, v) => [u / 27, -0.32, 0.85]);
    area(R, G, -7, 26, 7, 39, (u, v) => Math.abs(u) < 6.6 - (v - 27) * 0.62 && v >= 26 && v < 38, M.skin, (u) => [u / 14, -0.15, 0.95]);
    shadeArea(R, G, -26, 40, 26, 52, (u, v) => v > low(u) && v < low(u) + 2.2, 0.66);
    strand(R, G, [-22.6, -17, -11, -5.5, 0, 5.5, 11, 17, 22.6].map((u) => [u, low(u) - 0.5]), 0.75, 0.75, M.gold);
    for (const side of [-1, 1]) strand(R, G, [[side * 6.9, 26.6], [side * 3.8, 32], [side * 0.4, 37.8]], 0.7, 0.7, M.gold);
    area(R, G, -4, 34, 4, 46, (u, v) => { const t = (v - 36.4) / 8; return t > 0 && t < 1 && Math.abs(u) < 3.1 * pow(sin(PI * pow(t, 0.72)), 0.9); }, M.gold, (u) => [u < 0 ? -0.55 : 0.55, -0.1, 0.8]);

    // ellia's hands, over the top of that arm: small, holding on hard
    for (const [u0, v0] of [[46.5, 60.8], [57, 63.4]]) for (let i = 0; i < 4; i++) {
      const u = u0 + (i - 1.5) * 2.35, v = v0 + (i - 1.5) * 0.6;
      strand(R, G, [[u, v - 1.4], [u + 0.2, v + 1.8], [u + 0.5, v + 4.4 - Math.abs(i - 1.4) * 0.6]], 1.32, 1.1, M.skin);
      shadeArea(R, G, u - 2, v - 2, u + 2, v + 6, (x, y) => Math.abs(x - u - 1.2) < 0.26 && y > v - 1, 0.62, M.skin);
    }
  }

  // --- ellia ------------------------------------------------------------------------------------------------------------

  const LITTLE = { at: [49, 42], s: 0.92, tilt: -0.1 };

  function paintEllia(R, M, F, p, fits) {
    const l = p.l || {}, [ou, ov] = LITTLE.at;
    const B = frame(...F.P(ou, ov), F.s * LITTLE.s, 0), H = frame(...F.P(ou, ov), F.s * LITTLE.s, -LITTLE.tilt), D = FACE.ellia, a = (l.look || 0) * 0.24, T = turned(H, a), HD = [0, -4, 25];
    const lock = (pts, r0, r1, round = 0.4) => strand(R, H, pts, r0, r1, M.hair, round, HD);

    // the hair behind her, and her two bunches, tied high up either side
    area(R, H, -23, -29, 23, 22, (u, v) => (u / 21.5) ** 2 + ((v + 4) / 23.5) ** 2 <= 1, M.hair, (u, v) => [u / 30, 0.3, 0.8]);
    shadeArea(R, H, -23, -6, 23, 22, () => true, 0.5, M.hair);
    for (const side of [-1, 1]) for (const [pts, r0, r1] of [
      [[[20, -17], [29, -19], [35, -9], [34.6, 6], [29, 21]], 5.4, 0.8], [[[20, -15], [28, -13], [31, -3], [29.6, 10], [24.6, 20]], 5.8, 0.8], [[[21, -17], [31.6, -15], [37.6, -3], [38, 10], [34, 22]], 4.4, 0.6],
    ]) lock(pts.map(([u, v]) => [side * u, v]), r0, r1, 0.1);

    // her frock, its sleeves (her arms are up: she's holding on)
    if (fits(56, 196)) {
      const flare = (v) => 11.4 + clamp((v - 34) / 70, 0, 1) * 15, hem = (u) => 104 + sin(u * 0.5) * 1.4;
      for (const side of [-1, 1]) {
        strand(R, B, [[side * 6, 98], [side * 6.6, 124], [side * 7, 148]], 5, 3.8, M.skin);
        strand(R, B, [[side * 7, 140], [side * 7.2, 151]], 4.6, 4.8, M.boot);
        area(R, B, side * 8 - 8, 148, side * 8 + 8, 160, (u, v) => ((u - side * 8.4) / 6.6) ** 2 + ((v - 154.6) / 4.2) ** 2 <= 1 && v < 158, M.boot, (u, v) => [(u - side * 8.4) / 8, (v - 154) / 6, 0.7]);
      }
      area(R, B, -30, 20, 30, 108, (u, v) => v > 21 + (u / 14) ** 2 * 3.4 && v < hem(u) && Math.abs(u) < flare(v), M.frock, (u, v) => { const k = u / flare(v); return [k * 0.74 + sin(k * 9) * 0.28, 0.02, Math.sqrt(Math.max(0.08, 1 - k * k * 0.6))]; });
      area(R, B, -30, 94, 30, 110, (u, v) => v < hem(u) && v > hem(u) - 3.4 && Math.abs(u) < flare(v), M.collar, (u, v) => [u / flare(v) * 0.7, 0, 0.8]);
      for (const side of [-1, 1]) {
        strand(R, B, [[side * 12.6, 26], [side * 13.6, 34], [side * 9 + 4, 36]], 5.6, 4.6, M.frock);
      }
    }
    area(R, B, -7, 10, 7, 26, (u, v) => Math.abs(u) < 5, M.skin, (u) => [u / 7, 0, 0.8]);
    shadeArea(R, B, -7, 10, 7, 26, () => true, 0.6, M.skin);
    // the round white collar, two halves of it; the green stone on its cord
    for (const side of [-1, 1]) {
      area(R, B, side < 0 ? -16 : 0, 17, side < 0 ? 0 : 16, 34, (u, v) => ((u - side * 7.4) / 7.6) ** 2 + ((v - 24.6) / 5.6) ** 2 <= 1, M.collar, (u, v) => [(u - side * 7) / 12, (v - 24.6) / 11, 0.85]);
      shadeArea(R, B, side < 0 ? -17 : -1, 17, side < 0 ? 1 : 17, 36, (u, v) => { const d = Math.hypot((u - side * 7.4) / 7.6, (v - 24.6) / 5.6); return d > 1 && d < 1.2; }, 0.66, M.frock);
      strand(R, B, [[side * 5.4, 17.6], [side * 3.6, 24], [side * 0.9, 29.6]], 0.6, 0.6, M.cord);
    }
    area(R, B, -4, 26, 4, 36, (u, v) => Math.hypot(u, v - 31.4) < 3.4, M.gold, (u, v) => [u / 4, (v - 31.4) / 4, 0.7]);
    area(R, B, -4, 26, 4, 36, (u, v) => Math.hypot(u, v - 31.4) < 2.3, M.gem, (u, v) => [u / 3.4, (v - 31.4) / 3.4, 0.7]);

    // her face: round, and frightened
    for (const side of [-1, 1]) {
      const len = 13 * (1 - side * a * 0.9), at = (u, v) => { const t = (u * side - 15.4) / len; return [t, (v - (2.4 - 9 * pow(clamp(t, 0, 1), 1.2))) / (4.6 * pow(clamp(1 - t, 0, 1), 0.7) + 0.3)]; }, box = side < 0 ? [-30, -12, -14, 9] : [14, -12, 30, 9];
      area(R, H, ...box, (u, v) => { const [t, e] = at(u, v); return t >= 0 && t <= 1 && Math.abs(e) <= 1; }, M.skin, (u, v) => [side * 0.3, at(u, v)[1] * 0.7, 0.75]);
      area(R, H, ...box, (u, v) => { const [t, e] = at(u, v); return t > 0.05 && t < 0.7 && Math.abs(e) < 0.4; }, M.blush, () => [0, -0.5, 0.7]);
    }
    skin(R, M, H, T, D, a);
    for (const side of [-1, 1]) eye(R, T, D, side, { look: (l.look || 0) * 0.9, lid: l.lid, sad: 0.55, tear: true });
    const gasp = l.mouth === 'gasp', mv = D.mouth;
    if (gasp) {
      ink(R, T, -4, mv - 3, 4, mv + 4, (u, v) => (u / 2.5) ** 2 + ((v - mv - 0.4) / 2.2) ** 2 <= 1, INK.lip);
      ink(R, T, -4, mv - 3, 4, mv + 4, (u, v) => (u / 1.9) ** 2 + ((v - mv - 0.4) / 1.6) ** 2 <= 1, INK.mouth);
    } else ink(R, T, -5, mv - 3, 5, mv + 3, (u, v) => Math.abs(u) < 3 && Math.abs(v - mv - sin(u * 2.1) * 0.55) < Math.max(0.36, 0.5 / F.s), INK.lip); // (wavering)

    // the crown, the ragged fringe, a tuft that won't lie down; the bows
    for (const side of [-1, 1]) {
      lock([[0, -26.4], [side * 9, -26.6], [side * 17, -20], [side * 21, -8], [side * 20, 4]], 5, 2.6, 0.75);
      lock([[side * 17.6, -14], [side * 19.4, -4], [side * 18.4, 8], [side * 16.6, 17]], 3, 0.4, 0.3);
    }
    lock([[-13, -22], [0, -26], [13, -22]], 5, 5, 0.85);
    for (const [u0, u1, v1, r] of [[-13, -16.6, -4.4, 3.6], [13, 16.4, -4.8, 3.6], [-9, -11.6, -6.2, 3.4], [9.4, 11.4, -6.8, 3.4], [-5, -6.4, -4.6, 3.3], [5.4, 6, -5.4, 3.3], [0, -0.6, -6.6, 3.2]]) lock([[u0 * 0.7, -25], [u0 + a * 6, -17], [u1 + a * 7, v1]], r, 0.35, 0.5);
    for (const [u, v, d] of [[-1, -34.6, 5], [1.6, -31.6, -6]]) lock([[u, -26.5], [u + d * 0.1, v + 2.4], [u + d * 0.6, v], [u + d, v + 2.2]], 1.5, 0.25, 0.2);
    for (const side of [-1, 1]) {
      const c = [side * 21, -18];
      for (const [dx, dy] of [[-5.4, -4.4], [5.4, -4.4], [-3.4, 5.2], [3.4, 5.2]]) area(R, H, c[0] - 8, c[1] - 8, c[0] + 8, c[1] + 8, (u, v) => { const [d, t] = seg(u, v, c, [c[0] + dx, c[1] + dy]); return t > 0 && d < (dy < 0 ? 0.7 + t * 3 : 0.8 + t * 1) && t < 0.995; }, M.bow, (u, v) => [Math.sign(dx) * 0.3, (v - c[1] - dy) / 8, 0.8]);
      area(R, H, c[0] - 3, c[1] - 3, c[0] + 3, c[1] + 3, (u, v) => Math.hypot(u - c[0], v - c[1]) < 2, M.bow, (u, v) => [(u - c[0]) / 3, (v - c[1]) / 3, 0.8]);
      shadeArea(R, H, c[0] - 4, c[1] - 4, c[0] + 4, c[1] + 4, (u, v) => { const d = Math.hypot(u - c[0], v - c[1]); return d > 1.8 && d < 2.8; }, 0.6, M.bow);
    }
    fringeShadow(R, M, H, [M.hair], 1.8);
    brows(R, T, -9.8, [0.1, -0.85], 0.8); // (over her fringe: you see all of what she's feeling)
  }

  // --- lighting them, and keeping what's been painted ----------------------------------------------------------------------

  // the sun's over on the right, up through the leaves; what comes off the grass is green
  const SUN = { ambient: 0.4, lights: [{ x: 70, y: -110, z: 95, power: 0.62 }, { x: -70, y: 10, z: 70, power: 0.14 }, { rim: true, power: 0.34, sharp: 2.4, dir: [0.7, -0.9], bias: 0.7 }] };

  /**
   * Somewhere to paint things in units, light them, and keep them. get(kind, pose, opts, crop, fn): fn(R, F, fits) paints
   * it (F: its frame; fits(v0, v1): whether any of it between those rows is wanted) -> { canvas, ox, oy }, (ox, oy) being
   * where its 0, 0 is. light: how it's lit, if opts doesn't say.
   */
  function keeper(light, most = 240) {
    const cache = new Map();
    return {
      get(kind, pose, opts, crop, fn) {
        const key = kind + JSON.stringify([pose, opts, crop]);
        let f = cache.get(key);
        if (f) return f;
        const s = opts.scale || 1, w = Math.ceil((crop[2] - crop[0]) * s), h = Math.ceil((crop[3] - crop[1]) * s), ox = -crop[0] * s, oy = -crop[1] * s, R = new Relief(w, h);
        fn(R, frame(ox, oy, s, 0), (v0, v1) => v1 >= crop[1] - 4 && v0 <= crop[3] + 4);
        const L = opts.light || light, lights = L.lights.map((l) => (l.rim ? l : Object.assign({}, l, { x: ox + l.x * s, y: oy + l.y * s, z: (l.z == null ? 40 : l.z) * s, range: l.range ? l.range * s : 0 })));
        const c = R.light({ ambient: L.ambient, gain: L.gain, lights, dither: 0.3, outline: (n) => Color.darkenInt(n, 0.42) }).toCanvas();
        f = { canvas: opts.tint ? NT.FilmKit.tinted(c, opts.tint) : c, ox, oy };
        cache.set(key, f);
        if (cache.size > most) cache.delete(cache.keys().next().value);
        return f;
      },
      clear: () => cache.clear(),
    };
  }
  const K = keeper(SUN);

  const clip = (crop, by) => (by ? [Math.max(crop[0], by[0]), Math.max(crop[1], by[1]), Math.min(crop[2], by[2]), Math.min(crop[3], by[3])] : crop);
  /** The three layers of them: only what each one shows of the pose goes into finding it again. */
  function parts(pose = {}, opts = {}) {
    const p = pose, by = opts.crop;
    return [
      K.get('ellia', { l: p.l || {} }, opts, clip([6, 0, 94, 188], by), (R, F, fits) => paintEllia(R, materials(R), F, p, fits)),
      K.get('body', { breath: p.breath || 0 }, opts, clip(FULL, by), (R, F, fits) => { const M = materials(R); hairBehind(R, M, F); paintBody(R, M, F, p, fits); }),
      K.get('head', { look: p.look || 0, glare: p.glare == null ? 1 : p.glare, lid: p.lid == null ? 1 : p.lid, grit: p.grit || 0, mouth: p.mouth || '' }, opts, clip([-44, -36, 44, 82], by), (R, F) => paintHead(R, materials(R), F, p)),
    ];
  }
  function draw(ctx, x, y, pose = {}, opts = {}) {
    const s = opts.scale || 1, hide = pose.hide || 0, by = [[-1.5 * hide, 5 * hide], [0, 0], [0, -(pose.breath || 0) * 0.7]]; // (how far each one's moved)
    parts(pose, opts).forEach((f, i) => {
      const X = Math.round(x - f.ox + by[i][0] * s), Y = Math.round(y - f.oy + by[i][1] * s), w = f.canvas.width, h = f.canvas.height, wind = i === 2 && pose.wind;
      if (!wind) return void ctx.drawImage(f.canvas, X, Y);
      // (her hair in front, blown: the further down it the more, from her chin)
      const over = (row) => Math.round(wind * Math.pow(Math.max(0, (row - f.oy) / s - 20) / 60, 1.4) * 4 * s);
      for (let a = 0, b; a < h; a = b) {
        const d = over(a);
        for (b = a + 1; b < h && over(b) === d; b++);
        ctx.drawImage(f.canvas, 0, a, w, b - a, X + d, Y + a, w, b - a);
      }
    });
  }

  NT.PrincessFilm = { draw, parts, SUN, clear: K.clear, tools: { turned, hand, cuff, keeper } };
})(window.NT);
