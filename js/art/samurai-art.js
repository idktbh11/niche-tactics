/*
 * The girl in the cell at the back of the frostlands' cave (js/game/films/cell-film.js): seventeen or eighteen, a
 * samurai. Black hair (blue where the torchlight catches it), long, tied up high in a ponytail that's come down over
 * her right shoulder; a fringe, and locks either side of her face. A white kosode, crossed left over right as it should
 * be, a red under-collar; its left sleeve's torn off at the shoulder (that forearm's bandaged) and its side's ripped
 * open down to the dark layer under it. A crimson hakama over a dark obi, white ties; tabi. A scar down through her
 * left eyebrow and eyelid onto her cheek. Amber-brown eyes.
 *
 * She's chained up on the wall: iron cuffs on her wrists, over her head, and a chain from each up to an iron ring in
 * the ice. Head down, tipped toward her right shoulder, like she's asleep. (She's vuka: js/art/vuka-art.js has her
 * as she is in the game, and her face in the dialogue box.)
 *
 *   figure(pose, opts)   her, lit (NT.Relief). pose: { lid (0 shut - 1 open as far as she opens them: heavy, looking
 *                        down; past 1, to about 1.4, wide: something's there), wide (0-1: frightened, the irises
 *                        drawn in small), brow ([raise, knit]: knit pulls the inner ends down, a frown - under 0, up:
 *                        worried, scared), mouth (0-1: her lips parting), breath (0-1), sway (-1 to 1: her hair, in
 *                        the draught) }. No glint in her eyes. opts: { scale (1: her face
 *                        about 34px across), crop ([u0, v0, u1, v1]: the part of her to paint, in her units - the
 *                        middle of her face is 0, 0, the ring's at -94, her feet at about 205; all of her if not
 *                        given), light ({ ambient, lights }, in her units: x right of the middle of her face, y down
 *                        from it, z toward you) }
 *   face(pose, opts)     the same, close on her face: the hair round it, her arms up either side, her collar
 *
 * Both come back as { canvas, ox, oy } - (ox, oy): the middle of her face on the canvas - cached by what they were
 * asked for. NT.SamuraiArt.tools: the painting-in-units helpers (frame, area, strand...), for other figures to use.
 */
(function (NT) {
  'use strict';

  const { Color, Relief } = NT;
  const C = (h) => Color.toInt(h);
  const litRamp = NT.HeroFilm.litRamp;
  const bayer = NT.PixelBuffer.bayer;

  const LOOK = {
    skin: '#e9c3ae', blush: '#eaa0a2', lips: '#cf8a8e', scar: '#a8585c',
    hair: '#18171f', sheen: '#62729c',
    white: '#e2e6ef', iris: '#b8722c',
    kosode: '#dddce2', under: '#262a40', collar: '#b42c3a', hakama: '#841f31', obi: '#28243a', himo: '#dad3c4',
    bandage: '#d8d0ba', cord: '#c42a3a', tabi: '#dddce2', iron: '#4a5264',
  };
  const INK = C('#0d0a12'), LIPLINE = C('#4e2430'), MOUTH = C('#2a1220');

  function materials(R) {
    return {
      skin: R.material('skin', litRamp(LOOK.skin, 7, '#fff6f2', 0.64, '#08040c')),
      blush: R.material('blush', litRamp(LOOK.blush, 7, '#ffe8ec', 0.64, '#09040c')),
      lips: R.material('lips', litRamp(LOOK.lips, 6, '#ffdce0', 0.62, '#0a040a')),
      scar: R.material('scar', litRamp(LOOK.scar, 6, '#f6c8c4', 0.6, '#0a050c')),
      hair: R.material('hair', litRamp(LOOK.hair, 8, LOOK.sheen, 0.5, '#020206'), { shine: 0.6, gloss: 26, gain: 0.5 }),
      white: R.material('white', litRamp(LOOK.white, 6, '#ffffff', 0.64, '#07080d')),
      iris: R.material('iris', litRamp(LOOK.iris, 7, '#ffe4a8', 0.52, '#0c0603'), { shine: 0.4, gloss: 40 }),
      kosode: R.material('kosode', litRamp(LOOK.kosode, 7, '#ffffff', 0.64, '#05060c')),
      under: R.material('under', litRamp(LOOK.under, 6, '#8890b8', 0.62)),
      collar: R.material('collar', litRamp(LOOK.collar, 6, '#ffb4bc', 0.6, '#08030a')),
      hakama: R.material('hakama', litRamp(LOOK.hakama, 7, '#f0a0b2', 0.64, '#070208')),
      obi: R.material('obi', litRamp(LOOK.obi, 6, '#aaa2ca', 0.62)),
      himo: R.material('himo', litRamp(LOOK.himo, 6, '#ffffff', 0.62)),
      bandage: R.material('bandage', litRamp(LOOK.bandage, 6, '#ffffff', 0.62)),
      cord: R.material('cord', litRamp(LOOK.cord, 6, '#ffb4b4', 0.6)),
      tabi: R.material('tabi', litRamp(LOOK.tabi, 6, '#ffffff', 0.62)),
      iron: R.material('iron', litRamp(LOOK.iron, 6, '#d4dcec', 0.5), { shine: 0.6, gloss: 18 }),
    };
  }

  // --- painting in her own units: a frame maps them onto the canvas (scaled, and turned for her tilted head) ------

  function frame(cx, cy, s, rot = 0) {
    const c = Math.cos(rot), sn = Math.sin(rot);
    return {
      s,
      P: (u, v) => [cx + (u * c - v * sn) * s, cy + (u * sn + v * c) * s],
      L: (x, y) => {
        const dx = (x - cx) / s, dy = (y - cy) / s;
        return [dx * c + dy * sn, -dx * sn + dy * c];
      },
      N: (nu, nv, nz) => [nu * c - nv * sn, nu * sn + nv * c, nz],
    };
  }

  /** Each canvas pixel over the box u0..u1, v0..v1 (her units) whose middle is inside(u, v): fn(x, y, u, v). */
  function each(R, F, u0, v0, u1, v1, inside, fn) {
    const pts = [F.P(u0, v0), F.P(u1, v0), F.P(u0, v1), F.P(u1, v1)];
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const ya = Math.max(0, Math.floor(Math.min(...ys))), yb = Math.min(R.h - 1, Math.ceil(Math.max(...ys)));
    const xa = Math.max(0, Math.floor(Math.min(...xs))), xb = Math.min(R.w - 1, Math.ceil(Math.max(...xs)));
    for (let y = ya; y <= yb; y++) {
      for (let x = xa; x <= xb; x++) {
        const [u, v] = F.L(x + 0.5, y + 0.5);
        if (inside(u, v)) fn(x, y, u, v);
      }
    }
  }

  /** Fill with material m, facing normal(u, v). */
  function area(R, F, u0, v0, u1, v1, inside, m, normal) {
    each(R, F, u0, v0, u1, v1, inside, (x, y, u, v) => {
      const n = normal ? F.N(...normal(u, v)) : [0, 0, 1];
      R.set(x, y, m, n[0], n[1], n[2]);
    });
  }

  /** Less light here (k, or k(u, v)) - only on material `only`, if given. */
  function shadeArea(R, F, u0, v0, u1, v1, inside, k, only) {
    each(R, F, u0, v0, u1, v1, inside, (x, y, u, v) => {
      if (only && R.matAt(x, y) !== only) return;
      R.shade(x, y, typeof k === 'function' ? k(u, v) : k);
    });
  }

  /** Ink: a colour that doesn't take the light (lash lines, a pupil, the line of her mouth). */
  function ink(R, F, u0, v0, u1, v1, inside, c = INK) {
    each(R, F, u0, v0, u1, v1, inside, (x, y) => R.fix(x, y, c));
  }

  /** Distance from (u, v) to the segment a-b; how far along (0-1); and the segment's perpendicular. */
  function seg(u, v, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((u - a[0]) * dx + (v - a[1]) * dy) / l2));
    return [Math.hypot(u - a[0] - dx * t, v - a[1] - dy * t), t, -dy, dx];
  }

  /** A smooth curve through the points (Catmull-Rom), `res` points a stretch. */
  function curve(pts, res = 6) {
    if (pts.length < 3) return pts;
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      for (let k = 0; k < res; k++) {
        const t = k / res, t2 = t * t, t3 = t2 * t;
        out.push([0, 1].map((j) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)));
      }
    }
    out.push(pts[pts.length - 1]);
    return out;
  }

  // where the iron cuffs are on her wrists (in her units): a little way down each forearm from where it meets the hand
  const CUFF = { l: [-5.36, -60.1], r: [5.32, -61.1] };

  /** A chain from a to b: its links one face on (a little oval of iron), the next edge on (a bar), and so on. */
  function chain(R, F, a, b, m) {
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1, d = [dx / len, dy / len], p = [-d[1], d[0]];
    const n = Math.max(2, Math.round(len / 3.4));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, c = [a[0] + dx * t, a[1] + dy * t];
      if (i % 2 === 0) {
        area(R, F, c[0] - 3, c[1] - 3, c[0] + 3, c[1] + 3, (u, v) => {
          const al = (u - c[0]) * d[0] + (v - c[1]) * d[1], ac = (u - c[0]) * p[0] + (v - c[1]) * p[1];
          const q = (al / 2.3) ** 2 + (ac / 1.6) ** 2;
          return q <= 1 && q >= 0.28;
        }, m, (u, v) => {
          const du = u - c[0], dv = v - c[1], r = Math.hypot(du, dv) || 1;
          return [(du / r) * 0.6, (dv / r) * 0.6, 0.8];
        });
      } else {
        strand(R, F, [[c[0] - d[0] * 2.1, c[1] - d[1] * 2.1], [c[0] + d[0] * 2.1, c[1] + d[1] * 2.1]], 0.65, 0.65, m);
      }
    }
  }

  /**
   * A lock of hair (an arm, a chain's link...): a tube along the points, r0 thick at the start, r1 at the end, rounded
   * across. round: how much it follows the curve of her head too (head: [u, v, r]) - so the crown shines in a band.
   */
  function strand(R, F, pts, r0, r1, m, round = 0, head = null) {
    const P = curve(pts), n = P.length;
    const lens = [0];
    for (let i = 1; i < n; i++) lens.push(lens[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    const total = lens[n - 1] || 1;
    // each stretch of it in a box of its own; where they overlap, the one the pixel's furthest inside wins
    const best = new Map(); // (pixel -> [how far out from the middle (0-1), the way out, u, v])
    for (let i = 0; i < n - 1; i++) {
      const a = P[i], b = P[i + 1];
      const ra = r0 + (r1 - r0) * (lens[i] / total), rb = r0 + (r1 - r0) * (lens[i + 1] / total), rm = Math.max(ra, rb) + 0.5;
      each(R, F, Math.min(a[0], b[0]) - rm, Math.min(a[1], b[1]) - rm, Math.max(a[0], b[0]) + rm, Math.max(a[1], b[1]) + rm, () => true, (x, y, u, v) => {
        const [d, t, px, py] = seg(u, v, a, b), r = ra + (rb - ra) * t;
        if (d > r) return;
        const k = d / r, key = y * R.w + x, cur = best.get(key);
        if (cur && cur[0] <= k) return;
        const pl = Math.hypot(px, py) || 1, side = Math.sign((u - a[0]) * px + (v - a[1]) * py) || 1;
        best.set(key, [k, (px / pl) * side, (py / pl) * side, u, v]);
      });
    }
    for (const [key, h] of best) {
      const x = key % R.w, y = (key - x) / R.w, [k, hx, hy, u, v] = h, z = Math.sqrt(Math.max(0, 1 - k * k));
      let nn = [hx * k, hy * k, z];
      if (round && head) {
        const hu = (u - head[0]) / head[2], hv = (v - head[1]) / head[2];
        const hz = Math.sqrt(Math.max(0, 1 - hu * hu - hv * hv));
        nn = [nn[0] * (1 - round) + hu * round, nn[1] * (1 - round) + hv * round, nn[2] * (1 - round) + hz * round];
      }
      const N = F.N(...nn);
      R.set(x, y, m, N[0], N[1], N[2]);
    }
  }

  // --- her head ------------------------------------------------------------------------------------------------

  // her face: round through the cheeks, into a small soft chin
  const faceHalf = (v) => (v <= 3 ? 16.8 * Math.sqrt(Math.max(0, 1 - ((v - 3) / 24) ** 2)) : 16.8 * Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, v - 3) / 15.5, 1.6)), 0.7));
  const inFace = (u, v) => v > -21 && v < 18.5 && Math.abs(u) <= faceHalf(v);
  function faceNormal(u, v) {
    const hw = Math.max(1, faceHalf(v)), a = Math.min(1, Math.abs(u) / hw), nu = Math.sign(u) * Math.pow(a, 1.7) * 0.9;
    let nv = (v - 1) / 44;
    if (v > 15) nv += ((v - 15) / 3.5) * 0.3; // (the end of her chin, turning under)
    return [nu, nv, Math.sqrt(Math.max(0.05, 1 - nu * nu - nv * nv * 0.5))];
  }

  // her eyes: the lids' lines from the inner corner (t 0) to the outer (t 1); shut (lid 0) to open, heavy, looking
  // down (lid 1)
  const EYE = { inner: 3.5, outer: 13.5, innerY: 0.7, outerY: -0.15 };
  const across = (t) => EYE.innerY + (EYE.outerY - EYE.innerY) * t;
  const lower = (t) => across(t) + 2.6 * Math.pow(Math.sin(Math.PI * Math.max(0, Math.min(1, t))), 0.8);
  const upperOpen = (t) => across(t) - 2.0 * Math.pow(Math.sin(Math.PI * Math.max(0, Math.min(1, t))), 0.7);
  const upper = (t, lid) => lower(t) - (lower(t) - upperOpen(t)) * lid;
  const tOf = (u, side) => (u * side - EYE.inner) / (EYE.outer - EYE.inner);
  const inOpen = (u, v, side, lid) => {
    const t = tOf(u, side);
    return t > 0 && t < 1 && v > upper(t, lid) && v < lower(t);
  };

  // the scar: down through her left eyebrow and lid (the right as you look at her), onto her cheek
  const SCAR = [[10.9, -14], [9.5, -3.5], [8.9, 4.2]];
  const nearScar = (u, v) => Math.min(seg(u, v, SCAR[0], SCAR[1])[0], seg(u, v, SCAR[1], SCAR[2])[0]);

  const HEAD = [0, -6, 25]; // (the round of her head)

  /** Her neck, mostly hidden (she's looking down): before her collar, which goes round in front of it. */
  function paintNeck(R, M, F) {
    area(R, F, -8, 10, 8, 26, (u, v) => Math.abs(u) <= 6.4, M.skin, (u) => [u / 8, 0.1, Math.sqrt(Math.max(0, 1 - (u / 8) ** 2))]);
    shadeArea(R, F, -8, 10, 8, 26, () => true, 0.42, M.skin);
  }

  /** The hair behind her head, falling forward past her jaw either side (in front of her shoulders). */
  function paintHairBack(R, M, F, p) {
    const sway = p.sway || 0;

    // the hair behind her head, falling forward past her jaw either side
    area(R, F, -28, -36, 28, 50, (u, v) => {
      if ((u / 23.5) ** 2 + ((v + 6) / 25) ** 2 <= 1) return true;
      const w = 23.2 - (v - 8) * 0.1 + Math.sin(v * 0.23 + sway) * 0.7;
      return v > 0 && v < 44 - Math.abs(u) * 0.25 && Math.abs(u) < w && Math.abs(u) > 8;
    }, M.hair, (u, v) => {
      const nu = u / 25, nv = (v + 6) / 32;
      return [nu, nv * 0.6, Math.sqrt(Math.max(0.1, 1 - nu * nu - nv * nv * 0.4))];
    });
    shadeArea(R, F, -28, -36, 28, 50, (u, v) => v > 2 && Math.abs(u) < 20, 0.5, M.hair); // (deep, behind her face)
  }

  /** Her face (eyes `lid` open), the fringe and the locks either side of it. */
  function paintHead(R, M, F, p) {
    const lid = Math.max(0, Math.min(1.45, p.lid || 0)), sway = p.sway || 0, wide = Math.max(0, Math.min(1, p.wide || 0));
    const m = Math.max(0, Math.min(1, p.mouth || 0)), drop = m * 0.8;

    // her face
    area(R, F, -18, -22, 18, 19, inFace, M.skin, faceNormal);
    // cold: a little pink across her cheeks and the end of her nose
    for (const side of [-1, 1]) {
      area(R, F, side * 10.5 - 5, 2, side * 10.5 + 5, 9, (u, v) => {
        const d = Math.hypot((u - side * 10.5) / 4.4, (v - 5.6) / 2.1);
        return d < 1 && inFace(u, v) && bayer(Math.floor(u * F.s), Math.floor(v * F.s)) > d * 1.15 + 0.1;
      }, M.blush, faceNormal);
    }
    // the hollows: round her eyes, under her brow; the side of her nose away from the light; under her lip; her jaw
    for (const side of [-1, 1]) R.shadeBlob(...F.P(side * 8.5, -1.4), 7.4 * F.s, 4 * F.s, 0.86);
    shadeArea(R, F, 0, 2, 3, 7, (u, v) => u > 0.7 && u < 2.1 && v > 2.4 && v < 6.6, 0.84, M.skin);
    area(R, F, -2.5, 4.4, 2.5, 7.8, (u, v) => ((u + 0.2) / 2) ** 2 + ((v - 6.1) / 1.45) ** 2 <= 1, M.skin, (u, v) => [(u + 0.2) / 3.4, (v - 6.1) / 3.4 - 0.3, 0.9]);
    for (const side of [-1, 1]) shadeArea(R, F, -3, 6, 3, 8.5, (u, v) => Math.hypot((u - side * 1.05) / 0.7, (v - 7.25) / 0.42) < 1, 0.62, M.skin);
    shadeArea(R, F, -3, 7, 3, 9, (u, v) => v > 7.5 && v < 8.3 && Math.abs(u) < 1.8, 0.8, M.skin);
    shadeArea(R, F, -3, 12, 3, 15, (u, v) => Math.hypot(u / 2.6, (v - 13.1) / 0.9) < 1, 0.84, M.skin);
    // her mouth, small: the lower lip (down a little, if it's open), between them the dark, the line of it
    area(R, F, -3, 10, 3, 14, (u, v) => {
      const w = v - drop;
      return Math.abs(u) < 2.1 - (w - 11.3) * 0.6 && w > 11.25 + (u / 2.1) ** 2 * 0.2 && w < 12.3 - (u / 2.1) ** 2 * 0.5;
    }, M.lips, () => [0, 0.3, 0.95]);
    if (m > 0.05) ink(R, F, -3, 10, 3, 13, (u, v) => (u / (1.5 + m * 0.4)) ** 2 + ((v - 11.15 - drop * 0.5) / (0.2 + drop * 0.5)) ** 2 <= 1, MOUTH);
    ink(R, F, -3, 10, 3, 12, (u, v) => Math.abs(u) < 2.5 && Math.abs(v - (11 + (u / 2.5) ** 2 * 0.35)) < Math.max(0.28, 0.42 / F.s), LIPLINE);

    // her brows: fine, arched gently, low while she's out; the left one broken where the scar goes through it
    const [raise, knit] = p.brow || [0, 0];
    for (const side of [-1, 1]) {
      const pts = [[side * 3.8, -6.1 + knit * 0.9 - raise * 0.6], [side * 9, -7.5 - raise * 0.9], [side * 14.2, -6.3 - raise * 0.5 + Math.max(0, -knit) * 0.5]];
      ink(R, F, side < 0 ? -15 : 3, -11, side < 0 ? -3 : 15, -4, (u, v) => {
        for (let i = 0; i < 2; i++) {
          const [d, t] = seg(u, v, pts[i], pts[i + 1]);
          if (d < 0.85 - ((i + t) / 2) * 0.5) return !(side > 0 && nearScar(u, v) < 1);
        }
        return false;
      }, C('#1c1724'));
    }

    // the scar: a pale raised line, darker either side of it (it doesn't go across the eye itself)
    shadeArea(R, F, 6.5, -15, 12.5, 6, (u, v) => nearScar(u, v) < 1.1 && !inOpen(u, v, 1, lid) && inFace(u, v), 0.9, M.skin);
    area(R, F, 6.5, -15, 12.5, 6, (u, v) => nearScar(u, v) < 0.42 + Math.max(0, 0.3 / F.s - 0.1) && inFace(u, v) && !inOpen(u, v, 1, lid), M.scar, () => [0.2, -0.1, 1]);

    // her eyes
    for (const side of [-1, 1]) paintEye(R, M, F, side, lid, wide);

    // the hair over all that: the crown from her parting (off to her right), a chunky fringe down to her brows, two
    // longer locks fallen across her face, and locks down either side of it, over her ears
    const crown = [
      [[-3, -27.5], [-12, -27], [-19.5, -20], [-22.5, -9]], [[-3, -27.5], [-9, -29.5], [-16, -27], [-21, -17]],
      [[-3, -27.5], [4, -29.5], [12, -27.5], [19.5, -19]], [[-3, -27.5], [7, -27.5], [16, -23], [22, -10]],
      [[-3, -27.5], [2, -26.5], [9, -24], [17, -15]],
    ];
    for (const pts of crown) strand(R, F, pts, 4.6, 3, M.hair, 0.7, HEAD);
    const bangs = [
      [[-4, -26], [-10, -21], [-14.5, -13], [-15.8, -5.5]], [[-3.5, -26], [-7, -18], [-9.6, -9], [-10.4, -3.6]],
      [[-3, -26], [-3.6, -17], [-4.6, -8], [-5.4, -2.8]], [[-2.5, -26], [1, -17], [1.6, -8], [0.6, -2.4]],
      [[-2, -26], [5, -18], [6.6, -9], [6.2, -3.4]], [[-1.5, -26.5], [9, -20], [11.6, -11], [11.8, -4.2]],
      [[-1, -26.5], [12.5, -22], [15.6, -13], [16.4, -6]],
    ];
    bangs.forEach((pts, i) => {
      const sw = sway * (0.35 + (i % 3) * 0.2);
      strand(R, F, pts.map((q, j) => [q[0] + (j > 1 ? sw * (j - 1) * 0.5 : 0), q[1]]), 3.9, 0.4, M.hair, 0.4, HEAD);
    });
    strand(R, F, [[-4, -18], [-3, -9], [-1.4, -1], [-1.8 + sway * 0.3, 5.6]], 1.25, 0.28, M.hair, 0.2, HEAD);
    strand(R, F, [[9.5, -15], [13.8, -6], [15.4, 1], [15.1 + sway * 0.4, 7.5]], 1.3, 0.28, M.hair, 0.2, HEAD);
    for (const side of [-1, 1]) {
      const sw = sway * 0.6;
      strand(R, F, [[side * 18.5, -12], [side * 21, 2], [side * 21.2, 18], [side * (20 + sw), 38]], 3.8, 1.4, M.hair, 0.3, HEAD);
      strand(R, F, [[side * 14, -14], [side * 17.2, -2], [side * 17, 12], [side * (15.4 + sw), 28], [side * (13.6 + sw), 42]], 4.4, 1.3, M.hair, 0.3, HEAD);
    }
    // the hair throws a shadow on her face just under it
    const reach = Math.max(1, Math.round(1.6 * F.s));
    for (let y = R.h - 1; y >= 0; y--) {
      for (let x = 0; x < R.w; x++) {
        const m = R.matAt(x, y);
        if (m !== M.skin && m !== M.blush && m !== M.scar && m !== M.lips) continue;
        for (let k = 1; k <= reach; k++) {
          if (R.matAt(x, y - k) === M.hair) {
            R.shade(x, y, 0.55 + (k / reach) * 0.3);
            break;
          }
        }
      }
    }
  }

  /**
   * One eye (side -1 her right): shut, a curve of lashes; or open as far as she opens them, heavy, looking down - or,
   * past that, wide (frightened: wide, the iris drawn in small).
   */
  function paintEye(R, M, F, side, lid, wide = 0) {
    const u0 = side < 0 ? -17 : 2, u1 = side < 0 ? -2 : 17;
    if (lid > 0.04) {
      // what shows of it: the white, the iris big and low in it, the pupil, the shadow of the lid over the top
      const ic = [side * 8.35, 1.55], irx = 3.3 * (1 - wide * 0.12), iry = 3.7 * (1 - wide * 0.12), pr = 1 - wide * 0.3;
      area(R, F, u0, -4, u1, 4, (u, v) => inOpen(u, v, side, lid), M.white, (u, v) => [((u - side * 8.5) / 6) * 0.8, (v - 1) / 6, 0.85]);
      area(R, F, ic[0] - irx, ic[1] - iry, ic[0] + irx, ic[1] + iry, (u, v) => ((u - ic[0]) / irx) ** 2 + ((v - ic[1]) / iry) ** 2 <= 1 && inOpen(u, v, side, lid), M.iris, (u, v) => [(u - ic[0]) / (irx * 2.4), (v - ic[1]) / (iry * 2.4) + 0.15, 0.9]);
      shadeArea(R, F, ic[0] - irx, ic[1] - iry, ic[0] + irx, ic[1] + iry, (u, v) => ((u - ic[0]) / irx) ** 2 + ((v - ic[1]) / iry) ** 2 > 0.6, 0.66, M.iris);
      ink(R, F, ic[0] - 2, ic[1] - 2, ic[0] + 2, ic[1] + 2, (u, v) => ((u - ic[0]) / (1.45 * pr)) ** 2 + ((v - ic[1] - 0.1) / (1.65 * pr)) ** 2 <= 1 && inOpen(u, v, side, lid), C('#140b08'));
      shadeArea(R, F, u0, -6, u1, 4, (u, v) => {
        const t = tOf(u, side);
        return inOpen(u, v, side, lid) && v < upper(t, lid) + (lid > 1 ? 0.7 : 1.2); // (wide: the lid's up out of the way)
      }, 0.48);
    }
    // the lash line: along the lower lid while they're shut, the upper lid once open - thicker toward the outer corner,
    // run out past it in a flick; the lashes off it point down (you're under her lowered head)
    const lineAt = (t) => (lid > 0.04 ? upper(t, lid) : lower(t) - 0.2);
    ink(R, F, u0, -5, u1 + side * 2, 6, (u, v) => {
      const t = tOf(u, side);
      if (t < -0.03 || t > 1.16) return false;
      const y = lineAt(Math.min(1, t)) + (t > 1 ? (t - 1) * 2.6 : 0);
      return Math.abs(v - y) < 0.38 + Math.max(0, Math.min(1, t)) * 0.62 - (t > 1 ? (t - 1) * 3.5 : 0);
    });
    for (let k = 0; k < 3; k++) {
      const t = 0.62 + k * 0.17, a = [side * (EYE.inner + (EYE.outer - EYE.inner) * t), lineAt(t) + 0.4];
      const b = [a[0] + side * (0.9 + k * 0.45), a[1] + 1.3 + k * 0.2];
      ink(R, F, Math.min(a[0], b[0]) - 1, a[1] - 1, Math.max(a[0], b[0]) + 1, b[1] + 1, (u, v) => seg(u, v, a, b)[0] < Math.max(0.26, 0.5 / F.s));
    }
    if (lid > 0.3) {
      // the crease of the lid above; a hint of lower lashes
      shadeArea(R, F, u0, -6, u1, 2, (u, v) => {
        const t = tOf(u, side);
        return t > 0.12 && t < 0.95 && Math.abs(v - (upper(t, Math.max(1, lid)) - 1.6)) < 0.32;
      }, 0.78, M.skin);
      shadeArea(R, F, u0, -1, u1, 5, (u, v) => {
        const t = tOf(u, side);
        return t > 0.5 && t < 1 && Math.abs(v - lower(t) - 0.2) < 0.32;
      }, 0.68);
    } else {
      shadeArea(R, F, u0, -4, u1, 3, (u, v) => {
        const t = tOf(u, side);
        return t > 0.1 && t < 0.9 && Math.abs(v - (upperOpen(t) + 0.4)) < 0.32;
      }, 0.88, M.skin);
    }
  }

  // --- all of her ------------------------------------------------------------------------------------------------

  /** Her, from the ring in the wall down to her feet (or the crop of her asked for). */
  function paintFigure(pose, opts) {
    const s = opts.scale || 1;
    const crop = opts.crop || [-62, -104, 62, 210];
    const w = Math.ceil((crop[2] - crop[0]) * s), h = Math.ceil((crop[3] - crop[1]) * s);
    const R = new Relief(w, h), M = materials(R);
    const ox = -crop[0] * s, oy = -crop[1] * s;
    const B = frame(ox, oy, s, 0);
    const br = pose.breath || 0, sway = pose.sway || 0;
    const lift = -br * 0.8; // (breathing in, her shoulders rise a little)
    const fits = (u0, v0, u1, v1) => u1 >= crop[0] - 4 && u0 <= crop[2] + 4 && v1 >= crop[1] - 4 && v0 <= crop[3] + 4;

    // the iron ring in the ice, and the two chains from it down to the cuffs on her wrists (behind her hands)
    const ring = [0, -94];
    if (fits(-10, -104, 10, -56)) {
      area(R, B, -7, -101, 7, -87, (u, v) => {
        const d = Math.hypot(u - ring[0], v - ring[1]);
        return d < 5.2 && d > 3;
      }, M.iron, (u, v) => {
        const du = u - ring[0], dv = v - ring[1], d = Math.hypot(du, dv) || 1, k = (d - 4.1) / 1.1;
        return [(du / d) * k, (dv / d) * k, Math.sqrt(Math.max(0, 1 - k * k))];
      });
      area(R, B, -3, -104, 3, -97, (u, v) => Math.abs(u) < 1.9 && v > -103.5 && v < -98.8, M.iron, (u) => [u / 3, 0, 1]); // (its staple)
      for (const side of [-1, 1]) chain(R, B, [side * 1.3, -89.8], [CUFF[side < 0 ? 'l' : 'r'][0] + side * 0.6, CUFF[side < 0 ? 'l' : 'r'][1] - 1.4], M.iron);
    }

    // her arms, up over her head: the right (on the left) in its sleeve, fallen down to her shoulder; the left bare,
    // the sleeve torn off it, its forearm bandaged; her hands limp (the chains up behind them)
    const SH = { l: [-26.5, 31 + lift], r: [26.5, 31 + lift] }, EL = { l: [-22, -22], r: [22, -23] }, WR = { l: [-4.6, -61.5], r: [4.6, -62.5] };
    if (fits(-34, -80, 34, 40)) {
      for (const side of [-1, 1]) {
        const k = side < 0 ? 'l' : 'r';
        strand(R, B, [SH[k], [side * 25.5, 4], EL[k]], 6.1, 5.2, M.skin);
        strand(R, B, [EL[k], [side * 14, -44], WR[k]], 5.2, 3.8, M.skin);
      }
      strand(R, B, [[19.5, -30], [13.5, -45], [7.5, -57]], 5.4, 4.3, M.bandage);
      for (let i = 0; i < 7; i++) {
        const t = i / 6, a = [19.5 - 12 * t - 4, -30 - 27 * t - 3], b = [a[0] + 8, a[1] + 4.2];
        shadeArea(R, B, a[0] - 1, a[1] - 1, b[0] + 1, b[1] + 1, (u, v) => seg(u, v, a, b)[0] < 0.42, 0.7, M.bandage);
      }
      for (const side of [1, -1]) {
        const c = [side * 4.8, -69.5 - (side > 0 ? 0.8 : 0)];
        area(R, B, c[0] - 5, c[1] - 6, c[0] + 5, c[1] + 6, (u, v) => ((u - c[0]) / 3.7) ** 2 + ((v - c[1]) / 4.6) ** 2 <= 1, M.skin, (u, v) => [(u - c[0]) / 5, (v - c[1]) / 6, 0.8]);
        for (let f = 0; f < 3; f++) shadeArea(R, B, c[0] - 4, c[1] - 5, c[0] + 4, c[1] + 5, (u, v) => Math.abs(u - (c[0] - 1.7 + f * 1.7)) < 0.26 && v > c[1] - 0.5 && v < c[1] + 3.8, 0.68, M.skin);
      }
      // the cuffs: an iron band round each wrist, across the arm
      for (const side of [-1, 1]) {
        const c = CUFF[side < 0 ? 'l' : 'r'], p = side < 0 ? [0.881, 0.473] : [0.892, -0.453];
        strand(R, B, [[c[0] - p[0] * 3.3, c[1] - p[1] * 3.3], [c[0] + p[0] * 3.3, c[1] + p[1] * 3.3]], 1.5, 1.5, M.iron);
      }
      // her right sleeve, fallen down her raised arm: a heavy drape of it, hanging open below her shoulder
      area(R, B, -50, -26, -14, 50, (u, v) => {
        if (v < -21 || v > 46) return false;
        const t = (v + 21) / 67;
        const inner = -19 - t * 4 + Math.sin(t * 7) * 0.7, outer = -29.5 - t * 12 + Math.sin(t * 5 + 1) * 1;
        return u < inner && u > outer;
      }, M.kosode, (u, v) => {
        const t = (v + 21) / 67, mid = (-19 - t * 4 - 29.5 - t * 12) / 2, half = 5.2 + t * 4;
        const k = Math.max(-1, Math.min(1, (u - mid) / half));
        return [k, 0.12, Math.sqrt(1 - k * k)];
      });
      for (const f of [0.38, 0.66]) shadeArea(R, B, -50, -26, -14, 50, (u, v) => {
        const t = (v + 21) / 67, x = -19 - t * 4 + (-10.5 - t * 8) * f + Math.sin(v * 0.14) * 1.2;
        return Math.abs(u - x) < 0.7 && v > -15;
      }, 0.66, M.kosode);
      // close on her face, her arms (and that sleeve) are less bright: it's her face you look at
      if (opts.dimArms) shadeArea(R, B, -60, -80, 60, 50, (u, v) => Math.abs(u) > 17, (u) => Math.max(0.42, 0.85 - (Math.abs(u) - 17) * 0.025));
    }

    const F = frame(...B.P(-1, 7 + lift * 0.6), s, -0.12);
    if (fits(-40, -40, 40, 60)) paintNeck(R, M, F);

    // her body, in the kosode, pulled up with her arms
    if (fits(-34, 20, 34, 84)) {
      const half = (v) => 29 - ((v - 34) / 44) * 8.5;
      area(R, B, -34, 20, 34, 84, (u, v) => v > 24 + Math.abs(u) * 0.14 - (Math.abs(u) > 22 ? (Math.abs(u) - 22) * 0.55 : 0) && v < 82 && Math.abs(u) < half(Math.max(34, v)), M.kosode, (u, v) => {
        const k = Math.max(-1, Math.min(1, u / half(Math.max(34, v))));
        return [k * 0.8, -0.05, Math.sqrt(1 - k * k * 0.64)];
      });
      // the folds, pulled up toward her arms
      for (const side of [-1, 1]) for (const [a, b] of [[[side * 21, 36], [side * 6, 64]], [[side * 24, 45], [side * 11, 76]], [[side * 18, 33], [side * 4, 50]]]) {
        shadeArea(R, B, -34, 24, 34, 82, (u, v) => seg(u, v, a, b)[0] < 0.75, 0.72, M.kosode);
      }
      // her left side, ripped open from under her arm: the dark layer under it showing, the edges ragged
      area(R, B, 12, 40, 30, 76, (u, v) => {
        const t = (v - 46) / 26;
        if (t < 0 || t > 1) return false;
        const c = 21.5 - t * 3.2, wdt = 3.8 * Math.sin(Math.PI * Math.pow(t, 0.8)) + 0.3;
        const jag = 1.2 * Math.abs(((v * 0.85) % 2) - 1);
        return Math.abs(u - c) < wdt - jag;
      }, M.under, () => [0.3, 0, 0.95]);
      shadeArea(R, B, 12, 40, 30, 76, (u, v) => {
        const t = (v - 46) / 26;
        if (t < 0 || t > 1) return false;
        const c = 21.5 - t * 3.2, wdt = 3.8 * Math.sin(Math.PI * Math.pow(t, 0.8)) + 0.3;
        return Math.abs(Math.abs(u - c) - wdt - 0.4) < 0.7;
      }, 0.7, M.kosode);
      // the collar: her left side crossed over her right - a white band down from her left of her neck to her
      // right hip (the long stroke of a y), the right side's band under it - the red of the under-collar inside each
      const LONG = [[4.6, 23.5], [-18.5, 78]], SHORT = [[-4.6, 23.5], [1.6, 33.5]];
      const sideOf = (L, u, v) => {
        const [d, t, px, py] = seg(u, v, L[0], L[1]);
        return [d, t, ((u - L[0][0]) * px + (v - L[0][1]) * py) / (Math.hypot(px, py) || 1)];
      };
      area(R, B, -10, 20, 10, 40, (u, v) => v > 20 && v < 34 && sideOf(LONG, u, v)[2] > 0 && sideOf(SHORT, u, v)[2] < 0, M.collar, () => [0, -0.2, 0.95]);
      area(R, B, -10, 20, 10, 40, (u, v) => v > 20 && v < 27.5 && sideOf(LONG, u, v)[2] > 1.4 && sideOf(SHORT, u, v)[2] < -1.4, M.skin, () => [0, -0.2, 0.95]);
      shadeArea(R, B, -10, 20, 10, 40, (u, v) => v > 20 && v < 34, 0.58);
      shadeArea(R, B, -26, 22, 10, 82, (u, v) => {
        const [d, t, a] = sideOf(LONG, u, v);
        return a < 0 && a > -2.6 && t < 0.99;
      }, 0.62, M.kosode);
      for (const [L, sgn] of [[SHORT, -1], [LONG, 1]]) {
        area(R, B, -26, 22, 10, 82, (u, v) => {
          const [d, t, a] = sideOf(L, u, v), k = a * sgn;
          return t < (L === SHORT ? 0.97 : 0.995) && k > 0 && k < 3.6 && v > 23;
        }, M.kosode, () => [sgn * 0.25, -0.1, 0.95]);
        area(R, B, -26, 22, 10, 82, (u, v) => {
          const [d, t, a] = sideOf(L, u, v), k = a * sgn;
          return t < (L === SHORT ? 0.97 : 0.995) && k > -1.3 && k <= 0 && v > 23;
        }, M.collar, () => [0, 0, 1]);
        shadeArea(R, B, -26, 22, 10, 82, (u, v) => {
          const [d, t, a] = sideOf(L, u, v), k = a * sgn;
          return t < 0.995 && v > 23 && ((k > 3.2 && k < 3.9) || (k > -1.6 && k < -1.1));
        }, 0.55);
      }
      // the ragged end of her left sleeve, torn away at the shoulder: tatters hanging over the top of her arm
      area(R, B, 18, 22, 34, 44, (u, v) => {
        const top = 25 + (u - 18) * 0.2, jag = 2.6 * Math.abs(((u * 0.62) % 2) - 1) + 1.2 * Math.sin(u * 2.3);
        return u > 18.5 && u < 31.5 && v > top && v < 33 + jag;
      }, M.kosode, (u) => [0.5, 0.2, 0.85]);
      for (const [a, b] of [[[23, 34], [23.6, 38.5]], [[27.5, 34.5], [28.4, 39.5]], [[30.5, 32], [31.4, 36]]]) strand(R, B, [a, b], 0.45, 0.3, M.kosode);
      // the obi, and the hakama's ties round it, crossed in front
      area(R, B, -24, 74, 24, 90, (u, v) => v > 76 + (u / 21) ** 2 * 1.2 && v < 87.5 + (u / 21) ** 2 * 1.2 && Math.abs(u) < 21.5, M.obi, (u) => [u / 26, 0, Math.sqrt(1 - (u / 26) ** 2)]);
      strand(R, B, [[-21.5, 79.5], [-7, 82], [7, 84.6], [21.5, 84]], 1.3, 1.3, M.himo);
      strand(R, B, [[-21.5, 85.5], [-7, 83], [7, 80], [21.5, 78.6]], 1.3, 1.3, M.himo);
    }
    // the hakama: crimson, pleated, wide to the floor; a rip in its hem
    if (fits(-40, 84, 40, 206)) {
      area(R, B, -40, 84, 40, 204, (u, v) => {
        const t = (v - 86) / 112, half = 21 + t * 11 + Math.sin(t * 3) * 1.2;
        const hem = 199 - (u > 10 && u < 26 ? 5.5 * Math.abs(((u * 0.8) % 2) - 1) + 3 : Math.sin(u * 0.45) * 0.9);
        return v > 86 && v < hem && Math.abs(u) < half;
      }, M.hakama, (u, v) => {
        const t = (v - 86) / 112, half = 21 + t * 11;
        const k = Math.max(-1, Math.min(1, u / half)), pleat = Math.sin(u * 0.55) * 0.3;
        return [k * 0.75 + pleat, 0.05, Math.sqrt(Math.max(0, 1 - k * k * 0.5))];
      });
      for (const x of [-12, -6, 0, 6, 12]) shadeArea(R, B, -40, 84, 40, 204, (u, v) => Math.abs(u - x * (1 + (v - 86) / 220)) < 0.6 && v > 91, 0.58, M.hakama);
      for (const side of [-1, 1]) area(R, B, side * 9 - 5, 194, side * 9 + 5, 208, (u, v) => ((u - side * 8.5) / 4) ** 2 + ((v - 202) / 5) ** 2 <= 1 && v > 197, M.tabi, (u, v) => [(u - side * 8.5) / 5, 0.3, 0.85]);
    }

    // her head, bowed, tipped toward her right shoulder; her ponytail fallen over that shoulder (tied with a red cord)
    if (fits(-40, -40, 40, 60)) {
      paintHairBack(R, M, F, pose);
      strand(R, F, [[-17.5, 2], [-23.5, 14], [-26 + sway * 0.4, 32], [-26.5 + sway * 0.8, 50], [-25 + sway, 64]], 5.2, 1.3, M.hair, 0.15, HEAD);
      strand(R, F, [[-18.5, 3.5], [-20.6, 6.5], [-22.4, 9.5]], 1.25, 1.25, M.cord);
      paintHead(R, M, F, pose);
    }

    const L = opts.light || { ambient: 0.3, lights: [{ x: -70, y: -40, z: 45, power: 0.9 }, { x: 75, y: -30, z: 40, power: 0.45 }] };
    const lights = (L.lights || []).map((l) => (l.rim ? l : Object.assign({}, l, { x: ox + l.x * s, y: oy + l.y * s, z: (l.z == null ? 40 : l.z) * s, range: l.range ? l.range * s : 0 })));
    const [fx, fy] = F.P(0, 0);
    return { buf: R.light({ ambient: L.ambient, gain: L.gain, lights, dither: opts.dither == null ? 0.3 : opts.dither, outline: (c) => Color.darkenInt(c, 0.4) }), ox: fx, oy: fy };
  }

  const cache = new Map();
  function cached(kind, pose, opts, paint) {
    const key = kind + JSON.stringify(pose) + JSON.stringify(opts);
    let f = cache.get(key);
    if (!f) {
      const p = paint(pose, opts);
      f = { canvas: p.buf.toCanvas(), ox: p.ox, oy: p.oy };
      cache.set(key, f);
      if (cache.size > 300) cache.delete(cache.keys().next().value);
    }
    return f;
  }

  NT.SamuraiArt = {
    LOOK,
    figure: (pose = {}, opts = {}) => cached('fig', pose, opts, paintFigure),
    face: (pose = {}, opts = {}) => cached('face', pose, Object.assign({ crop: [-48, -26, 48, 40], dimArms: true }, opts), paintFigure),
    clear: () => cache.clear(),
    // (painting in a figure's own units: draxal's are painted with these too - js/art/draxal-film.js)
    tools: { frame, each, area, shadeArea, ink, seg, curve, strand },
  };
})(window.NT);
