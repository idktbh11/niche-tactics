/*
 * Draxal, in the barn's cutscene (js/game/films/barn-film.js): sat on the floor with his back to the end wall, and
 * properly hurt. (He's draxal: js/art/draxal-art.js has him as he is in the game, and his face in the dialogue box.)
 *
 * About twenty; brown skin; a lean face with a strong young jaw; a messy black mop of hair, its fringe hanging down
 * over his brows; the black headband with white dots, knotted at the back (an end of it hanging past his ear); a black
 * gi with white dots, a black cloak with white dots over it, its hood down and bunched at his neck. Dark brown eyes,
 * deep-set; heavy straight brows. He's built: a thick neck, broad shoulders and chest coming in to his waist, big arms
 * (the round of his shoulders, his biceps filling his sleeves, his bare forearm thick with muscle), his pecs pushing
 * out his gi and showing in the V of it.
 *
 * Hurt: a gash over his right brow (on the left as you look at him), blood run down from it past his eye and his
 * cheek to his jaw; a trickle of blood from the corner of his mouth; his jaw scraped. (No black eye: his eyes are
 * just shut, and his mouth's just a mouth - a plain line, parted when he's breathing hard, no teeth.) His left
 * forearm's bare (the sleeve torn off it), laid across his lap, and cut open: his right hand's clamped over the cut,
 * blood coming out between his fingers, running down his arm, dripping off it onto his leg. The mantle of his
 * cloak's ripped along its edge; the cloak hangs down his back to the floor, behind him - nothing over his legs,
 * which are out along the floor toward you (the gi's trousers, loose, dotted), knees a little bent, feet fallen
 * open, the soles of his shoes toward you.
 *
 *   figure(pose, opts)   him, lit (NT.Relief). pose: { eye (his left eye: 0 shut, 1 open - heavy, hard - past 1, to
 *                        about 1.35, wide; his right one stays shut), look ([x, y], -1 to 1: where it looks - y -1
 *                        up), brows ([[raise, knit], [raise, knit]]: his right then his left - knit pulls the inner
 *                        end down and in, a frown), strain (0-1: screwing his face up with it - lines at the corners
 *                        of his eyes, between his brows), mouth (0-1: his lips parting, dark inside: breathing hard),
 *                        breath (0-1), tilt (radians: his head tipped over from the top of his neck, + toward his
 *                        left shoulder), bow (0-1: his head hanging), slump (radians: all of him but his legs
 *                        slumped over sideways from his hips, + toward his left) }. No glint in his eyes.
 *                        opts: { scale (1: his face about 33px across), crop ([u0, v0, u1, v1], in his units: the
 *                        middle of his face is 0, 0 as he'd be sat up straight, the top of his hair about -40, his
 *                        lap about 100, the floor where it meets the wall 101, the soles of his shoes down to about
 *                        143 - the floor coming toward you), light ({ ambient, lights }: x right of that, y down
 *                        from it, z toward you) }
 *   face(pose, opts)     the same, close on his face
 *   headAt(pose)         where the middle of his face is, posed so, from where it'd be sat up straight (his units)
 *
 * Both come back as { canvas, ox, oy, bx, by } - (ox, oy): the middle of his face on the canvas; (bx, by): where
 * it'd be, sat up straight (put him down by that: it's where he's sitting) - cached by what they were asked for.
 */
(function (NT) {
  'use strict';

  const { Color, Relief } = NT;
  const C = (h) => Color.toInt(h);
  const litRamp = NT.HeroFilm.litRamp;
  const hash2 = NT.Utils.hash2;
  const { frame, each, area, shadeArea, ink, seg, curve, strand } = NT.SamuraiArt.tools;

  const LOOK = {
    skin: '#8d5a3b', hair: '#1a1820', sheen: '#5c6078', iris: '#3a1e14', white: '#c9b6a6',
    band: '#3e3a4a', dot: '#e6e2ec', cloak: '#1f1d25', gi: '#22202a', belt: '#34303c',
    blood: '#741014', bruise: '#5c3442', swell: '#7a3e3c', shoe: '#16141a', sole: '#3a3230',
  };
  const INK = C('#140a0c'), BROW = C('#100a0c'), PUPIL = C('#070202'), MOUTH = C('#1c0507'), CUT = C('#260204'), NOSTRIL = C('#2c120c');

  function materials(R) {
    return {
      skin: R.material('skin', litRamp(LOOK.skin, 8, '#e2aa7c', 0.64, '#0a0503')),
      bruise: R.material('bruise', litRamp(LOOK.bruise, 7, '#a8707a', 0.66, '#0a0406')),
      swell: R.material('swell', litRamp(LOOK.swell, 7, '#c88274', 0.66, '#0c0404')),
      shoe: R.material('shoe', litRamp(LOOK.shoe, 6, '#46404e', 0.7, '#020104')),
      sole: R.material('sole', litRamp(LOOK.sole, 6, '#8a7a70', 0.66, '#060404')),
      blood: R.material('blood', litRamp(LOOK.blood, 7, '#d8443a', 0.62, '#100204'), { shine: 0.5, gloss: 24 }),
      sweat: R.material('sweat', litRamp('#a87656', 6, '#fff0e2', 0.42), { shine: 0.9, gloss: 26 }),
      hair: R.material('hair', litRamp(LOOK.hair, 8, LOOK.sheen, 0.62, '#020204'), { shine: 0.3, gloss: 20, gain: 0.48 }),
      band: R.material('band', litRamp(LOOK.band, 7, '#6e6880', 0.66, '#040306')),
      dot: R.material('dot', litRamp(LOOK.dot, 6, '#ffffff', 0.72, '#1c1a22')),
      cloak: R.material('cloak', litRamp(LOOK.cloak, 7, '#585668', 0.7, '#020104')),
      gi: R.material('gi', litRamp(LOOK.gi, 7, '#5c5a6e', 0.7, '#020104')),
      belt: R.material('belt', litRamp(LOOK.belt, 6, '#7a7488', 0.66)),
      white: R.material('white', litRamp(LOOK.white, 6, '#fff4ea', 0.68, '#0a0606')),
      iris: R.material('iris', litRamp(LOOK.iris, 6, '#7a4a2e', 0.56, '#060202')),
    };
  }

  /** Something wet laid over the skin along pts (blood run down it): flat on it, shaded as the skin there is. */
  function smear(R, F, pts, w0, w1, m, normal) {
    const P = curve(pts, 5), lens = [0];
    for (let i = 1; i < P.length; i++) lens.push(lens[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    const total = lens[lens.length - 1] || 1, mx = Math.max(w0, w1) + 0.5;
    const us = P.map((p) => p[0]), vs = P.map((p) => p[1]);
    each(R, F, Math.min(...us) - mx, Math.min(...vs) - mx, Math.max(...us) + mx, Math.max(...vs) + mx, () => true, (x, y, u, v) => {
      let best = Infinity, at = 0;
      for (let i = 0; i < P.length - 1; i++) {
        const [d, t] = seg(u, v, P[i], P[i + 1]);
        if (d < best) {
          best = d;
          at = (lens[i] + (lens[i + 1] - lens[i]) * t) / total;
        }
      }
      const w = w0 + (w1 - w0) * at;
      if (best >= w || !R.has(x, y)) return;
      const n = normal(u, v), k = best / w; // (a little rounded across: it stands up off the skin)
      const N = F.N(n[0] + (k - 0.5) * 0.3, n[1] - 0.15, n[2]);
      R.set(x, y, m, N[0], N[1], N[2]);
    });
  }

  /** A line through pts (his units), w0 wide either side at its start to w1 at its end, in a colour that doesn't take light. */
  function inkLine(R, F, pts, w0, w1, c, skip = null) {
    const P = pts.length > 2 ? curve(pts, 5) : pts, lens = [0];
    for (let i = 1; i < P.length; i++) lens.push(lens[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    const total = lens[lens.length - 1] || 1, m = Math.max(w0, w1) + 0.5;
    const us = P.map((p) => p[0]), vs = P.map((p) => p[1]);
    each(R, F, Math.min(...us) - m, Math.min(...vs) - m, Math.max(...us) + m, Math.max(...vs) + m, () => true, (x, y, u, v) => {
      let best = Infinity, at = 0;
      for (let i = 0; i < P.length - 1; i++) {
        const [d, t] = seg(u, v, P[i], P[i + 1]);
        if (d < best) {
          best = d;
          at = (lens[i] + (lens[i + 1] - lens[i]) * t) / total;
        }
      }
      if (best < Math.max(0.3 / F.s, w0 + (w1 - w0) * at) && !(skip && skip(u, v))) R.fix(x, y, c);
    });
  }

  /** A thickness along a limb, through [t, r] stops (t 0 at its start, 1 at its end), eased between them. */
  const thick = (stops) => (t) => {
    for (let i = 1; i < stops.length; i++) {
      const [t0, r0] = stops[i - 1], [t1, r1] = stops[i];
      if (t <= t1) return r0 + (r1 - r0) * (0.5 - 0.5 * Math.cos(Math.max(0, Math.min(1, (t - t0) / (t1 - t0 || 1))) * Math.PI));
    }
    return stops[stops.length - 1][1];
  };

  /** A tube along pts (an arm), rf(t) thick t of the way along it, rounded across - only where inside(u, v) says. */
  function tube(R, F, pts, rf, m, inside = () => true) {
    const P = curve(pts, 6), n = P.length, lens = [0];
    for (let i = 1; i < n; i++) lens.push(lens[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    const total = lens[n - 1] || 1, best = new Map(); // (pixel -> [how far out from the middle (0-1), the way out])
    for (let i = 0; i < n - 1; i++) {
      const a = P[i], b = P[i + 1], ra = rf(lens[i] / total), rb = rf(lens[i + 1] / total), rm = Math.max(ra, rb) + 0.5;
      each(R, F, Math.min(a[0], b[0]) - rm, Math.min(a[1], b[1]) - rm, Math.max(a[0], b[0]) + rm, Math.max(a[1], b[1]) + rm, inside, (x, y, u, v) => {
        const [d, t, px, py] = seg(u, v, a, b), r = ra + (rb - ra) * t;
        if (d > r) return;
        const k = d / r, key = y * R.w + x, cur = best.get(key);
        if (cur && cur[0] <= k) return;
        const pl = Math.hypot(px, py) || 1, side = Math.sign((u - a[0]) * px + (v - a[1]) * py) || 1;
        best.set(key, [k, (px / pl) * side, (py / pl) * side]);
      });
    }
    for (const [key, [k, hx, hy]] of best) {
      const x = key % R.w, y = (key - x) / R.w, N = F.N(hx * k, hy * k, Math.sqrt(Math.max(0, 1 - k * k)));
      R.set(x, y, m, N[0], N[1], N[2]);
    }
  }

  // --- his head ----------------------------------------------------------------------------------------------------

  // his face: lean, wide across the cheekbones, a strong jaw coming in to a squared-off chin
  const CHIN = 23.4;
  function faceHalf(v) {
    if (v < -6) return 16.4 * Math.sqrt(Math.max(0, 1 - ((v + 6) / 21) ** 2));
    if (v < 4) return 16.4;
    if (v < 13) return 16.4 - (v - 4) * 0.36;
    if (v < 21) return 13.16 - (v - 13) * 0.86;
    return 6.28 * Math.sqrt(Math.max(0, 1 - ((v - 21) / 2.4) ** 2));
  }
  const inFace = (u, v) => v > -27 && v < CHIN && Math.abs(u) <= faceHalf(v);
  function faceNormal(u, v) {
    const hw = Math.max(1, faceHalf(v)), a = Math.min(1, Math.abs(u) / hw);
    let nu = Math.sign(u) * Math.pow(a, 1.6) * 0.92, nv = (v - 2) / 46;
    if (v > 6) nu *= 1 + Math.min(0.25, (v - 6) * 0.02); // (the side of his jaw, turning away)
    if (v > 19) nv += ((v - 19) / 4.4) * 0.4; // (under his chin)
    return [nu, nv, Math.sqrt(Math.max(0.05, 1 - nu * nu - nv * nv * 0.5))];
  }
  const HEAD = [0, -7, 26]; // (the round of his head, for the hair's shine)

  // his eyes: narrow, hard, the lids angled down toward his nose (t: 0 the inner corner, 1 the outer)
  const EYE = { inner: 3.7, outer: 13.4, innerY: 1.0, outerY: -0.3, mid: 8.7 };
  const across = (t) => EYE.innerY + (EYE.outerY - EYE.innerY) * t;
  const bump = (t, p) => Math.pow(Math.sin(Math.PI * Math.max(0, Math.min(1, t))), p);
  const lower = (t, lid = 1) => across(t) + 2.1 * bump(t, 0.9) + Math.max(0, lid - 1) * 1.1 * bump(t, 0.9);
  const upperOpen = (t, wide = 0) => across(t) - 1.75 * bump(t, 0.55) - wide * 2.1 * bump(t, 0.7);
  const upper = (t, lid) => (lid <= 1 ? lower(t) - (lower(t) - upperOpen(t)) * lid : upperOpen(t, lid - 1));
  const tOf = (u, side) => (u * side - EYE.inner) / (EYE.outer - EYE.inner);
  const inOpen = (u, v, side, lid) => {
    const t = tOf(u, side);
    return lid > 0.04 && t > 0 && t < 1 && v > upper(t, lid) && v < lower(t, lid);
  };

  // the gash over his right brow, and the blood run down from it past his eye and his cheek to his jaw
  const GASH = [[-14.6, -10.2], [-11, -8.6], [-7.4, -7.6]];
  const RUN = [[-13.6, -9.2], [-14.9, -5], [-15.2, 0], [-15.4, 5.5], [-14.4, 11], [-12.6, 16.5], [-11.4, 20]];
  const nearGash = (u, v) => Math.min(seg(u, v, GASH[0], GASH[1])[0], seg(u, v, GASH[1], GASH[2])[0]);

  /** One eye (side -1: his right, on the left as you look at him): shut (a line of lashes), or open as far as `lid`. */
  function paintEye(R, M, F, side, lid, look) {
    const u0 = side < 0 ? -16.5 : 1.5, u1 = side < 0 ? -1.5 : 16.5;
    if (lid > 0.04) {
      // the white, the iris (big, dark), the pupil; the lid's shadow over the top of it - deep-set, it's a lot
      const ic = [side * EYE.mid + look[0] * 2.4, 1.2 + look[1] * 1.3], irx = 2.5, iry = 2.9, pr = lid > 1.05 ? 0.8 : 1.1;
      area(R, F, u0, -6, u1, 6, (u, v) => inOpen(u, v, side, lid), M.white, (u, v) => [((u - side * EYE.mid) / 7) * 0.7, (v - 1) / 7, 0.85]);
      area(R, F, ic[0] - irx, ic[1] - iry, ic[0] + irx, ic[1] + iry, (u, v) => ((u - ic[0]) / irx) ** 2 + ((v - ic[1]) / iry) ** 2 <= 1 && inOpen(u, v, side, lid), M.iris, (u, v) => [(u - ic[0]) / (irx * 3), (v - ic[1]) / (iry * 3) - 0.35, 0.9]);
      ink(R, F, ic[0] - 2, ic[1] - 2, ic[0] + 2, ic[1] + 2, (u, v) => ((u - ic[0]) / pr) ** 2 + ((v - ic[1]) / (pr * 1.15)) ** 2 <= 1 && inOpen(u, v, side, lid), PUPIL);
      shadeArea(R, F, u0, -7, u1, 6, (u, v) => {
        const t = tOf(u, side), open = lower(t, lid) - upper(t, lid);
        return inOpen(u, v, side, lid) && v < upper(t, lid) + Math.min(lid > 1.05 ? 0.6 : 1.2, open * 0.38);
      }, 0.45);
    }
    // the lash line: along the upper lid once open (heavier to the outer corner, run out a little past it); shut, the
    // lid come right down
    const lineAt = (t) => (lid > 0.04 ? upper(t, lid) : lower(t) - 0.3 - 0.15 * bump(t, 1));
    ink(R, F, u0 - 1, -7, u1 + 1, 6, (u, v) => {
      const t = tOf(u, side);
      if (t < -0.04 || t > 1.1) return false;
      const y = lineAt(Math.min(1, Math.max(0, t))) + (t > 1 ? (t - 1) * 1.6 : 0);
      const w = 0.4 + Math.max(0, Math.min(1, t)) * 0.5 - (t > 1 ? (t - 1) * 4 : 0);
      return Math.abs(v - y) < w;
    }, INK);
    const skinOf = M.skin;
    if (lid > 0.3) {
      // the lower lid's line, the outer half of it; the crease of the lid above
      ink(R, F, u0, -2, u1, 6, (u, v) => {
        const t = tOf(u, side);
        return t > 0.45 && t < 1 && Math.abs(v - lower(t, lid) - 0.1) < 0.24;
      }, INK);
      shadeArea(R, F, u0, -9, u1, 3, (u, v) => {
        const t = tOf(u, side);
        return t > 0.12 && t < 0.92 && Math.abs(v - (upper(t, Math.max(1, lid)) - 1.5)) < 0.32;
      }, 0.7, skinOf);
    } else {
      // shut: the round of the lid over it
      shadeArea(R, F, u0, -5, u1, 4, (u, v) => {
        const t = tOf(u, side);
        return t > 0.12 && t < 0.88 && Math.abs(v - (upperOpen(t) + 0.3)) < 0.32;
      }, 0.8, skinOf);
    }
  }

  /** A brow (side -1: his right): heavy, straight, low over the eye. b: [raise, knit]. */
  function paintBrow(R, F, side, b) {
    const [raise, knit] = b;
    const inner = [side * (2.9 - knit * 0.5), -4.8 + knit * 1.5 - raise * 1.1];
    const mid = [side * 8.8, -5.9 + knit * 0.45 - raise * 2.3];
    const outer = [side * 15.4, -5.1 - raise * 1.2];
    inkLine(R, F, [inner, mid, outer], 1.0, 0.55, BROW, side < 0 ? (u, v) => nearGash(u, v) < 0.9 : null);
  }

  /** The hair behind his head: the back of the mop, grown out past his ears and down his neck. */
  function paintHairBack(R, M, F) {
    area(R, F, -27, -40, 27, 30, (u, v) => {
      if ((u / 21.5) ** 2 + ((v + 8) / 27) ** 2 <= 1) return true;
      return v > -6 && v < 25 - Math.abs(u) * 0.2 && Math.abs(u) > 9 && Math.abs(u) < 21 + Math.sin(v * 0.5) * 1.2;
    }, M.hair, (u, v) => {
      const nu = u / 24, nv = (v + 8) / 32;
      return [nu, nv * 0.6, Math.sqrt(Math.max(0.1, 1 - nu * nu - nv * nv * 0.4))];
    });
    shadeArea(R, F, -27, -10, 27, 30, (u, v) => v > 0 && Math.abs(u) < 20, 0.45, M.hair);
    // locks of it sticking out at the back, either side
    for (const side of [-1, 1]) {
      strand(R, F, [[side * 17, 4], [side * 21.5, 12], [side * 24, 20]], 3, 0.5, M.hair, 0.2, HEAD);
      strand(R, F, [[side * 15, 10], [side * 18.5, 19], [side * 19.5, 26]], 2.6, 0.4, M.hair, 0.2, HEAD);
    }
  }

  /** The headband: round his head over his brow, white dots on it; one end of its knot hanging down past his ear. */
  const bandTop = (u) => -18.4 + (u / 17.5) ** 2 * 1.6, BAND_H = 4.6;
  function paintBand(R, M, F) {
    area(R, F, -19, -21, 19, -11, (u, v) => Math.abs(u) <= 17.8 - Math.max(0, v - bandTop(u) - 3) * 0.4 && v > bandTop(u) && v < bandTop(u) + BAND_H, M.band, (u, v) => {
      const nu = u / 18.5, k = (v - bandTop(u)) / BAND_H;
      return [nu, (k - 0.5) * 0.5, Math.sqrt(Math.max(0.05, 1 - nu * nu))];
    });
    shadeArea(R, F, -19, -21, 19, -11, (u, v) => Math.abs(v - bandTop(u) - BAND_H + 0.5) < 0.5, 0.6, M.band); // (its lower edge, rolled)
    // the end of it, hanging past his ear (the knot's round the back: it's in his shadow)
    strand(R, F, [[17.2, -15.4], [20.2, -9.5], [21.6, -3.5]], 1.7, 1.2, M.band);
    shadeArea(R, F, 15, -17, 24, -2, (u, v) => u > 17.6, 0.55, M.band);
    // white dots along it, two rows, staggered
    for (let i = -6; i <= 6; i++) {
      for (const row of [0, 1]) {
        const u = i * 2.8 + row * 1.4, v = bandTop(u) + 1.35 + row * 1.9;
        if (Math.abs(u) > 16.6) continue;
        area(R, F, u - 1, v - 1, u + 1, v + 1, (a, b) => (a - u) ** 2 + (b - v) ** 2 < 0.42 && R.matAt(...F.P(a, b).map(Math.floor)) === M.band, M.dot, () => [u / 18.5, 0, Math.sqrt(Math.max(0.05, 1 - (u / 18.5) ** 2))]);
      }
    }
  }

  /** The mop, over the top of his head: clumps every which way, the sides down over his ears. */
  function paintHairTop(R, M, F) {
    // the mass of it, up off his head (a mop: it's not been near a comb)
    area(R, F, -24, -40, 24, -10, (u, v) => (u / 20.5) ** 2 + ((v + 20) / 17.5) ** 2 <= 1 && v < bandTop(u) + 1, M.hair, (u, v) => {
      const nu = u / 23, nv = (v + 17) / 23;
      return [nu, nv, Math.sqrt(Math.max(0.1, 1 - nu * nu - nv * nv))];
    });
    // clumps round the edge of it, sticking out every which way (swept over to his left, mostly), their tips pointed
    const clumps = [
      [[-14, -21], [-23.5, -21.5], 4], [[-12, -27], [-21, -30], 4.2], [[-7.5, -30.5], [-13, -36.5], 3.8],
      [[-2, -31.5], [-1.5, -38.5], 4.4], [[3, -31.5], [9.5, -37], 4.6], [[8, -29.5], [16.5, -33], 4.2],
      [[12, -25.5], [21.5, -26.5], 4], [[14.5, -19.5], [24, -16], 3.6], [[-16, -16], [-23, -10.5], 3.2],
      [[5, -33], [13.5, -35.5], 3], [[-5, -32], [-8.5, -39], 2.6],
    ];
    for (const [root, tip, r] of clumps) {
      const mid = [root[0] + (tip[0] - root[0]) * 0.55 + (tip[1] - root[1]) * 0.12, root[1] + (tip[1] - root[1]) * 0.5];
      strand(R, F, [root, mid, tip], r, 0.35, M.hair, 0.5, HEAD);
    }
    // grooves between the clumps, swept the same way
    for (const [a, b, c] of [[[-6, -26], [-11, -31], [-16, -32]], [[-1, -27], [1, -33], [5, -35]], [[4, -26], [9, -30], [15, -31]], [[8, -23], [14, -25], [19, -24]], [[-9, -22], [-15, -25], [-20, -24]]]) {
      shadeArea(R, F, -24, -40, 24, -10, (u, v) => Math.min(seg(u, v, a, b)[0], seg(u, v, b, c)[0]) < 0.38, 0.55, M.hair);
    }
    // the sides, down over his ears
    for (const side of [-1, 1]) {
      strand(R, F, [[side * 14.5, -17], [side * 17, -9], [side * 18, -1], [side * 17.4, 5]], 3.8, 0.6, M.hair, 0.3, HEAD);
      strand(R, F, [[side * 17.5, -16], [side * 20, -8], [side * 20.6, 1]], 3, 0.5, M.hair, 0.3, HEAD);
    }
  }

  /** The fringe: locks from under the band, hanging down over his forehead to his brows (a longer one between his eyes). */
  function paintFringe(R, M, F, bow) {
    const drop = bow * 1.2; // (head hanging: it hangs further)
    const locks = [
      [-15, [-16.4, -11], [-17.4, -5.6], 2.8], [-11.6, [-12.6, -10.6], [-13.8, -6.6], 2.6], [-8.2, [-8, -10.4], [-6.4, -7], 2.9],
      [-4.6, [-4.2, -10.4], [-2.8, -3.8], 3], [-1, [0.4, -10.8], [2.2, -5.4], 3.1], [2.8, [3.6, -10.8], [4, -7.6], 2.4],
      [6.4, [7.8, -10.8], [9.8, -6.6], 3], [10, [11.4, -11], [13.4, -8.2], 2.7], [13.6, [15, -11.4], [16.6, -6.4], 2.8],
    ];
    for (const [root, mid, tip, r] of locks) {
      strand(R, F, [[root, bandTop(root) + BAND_H - 0.4], [mid[0], mid[1] + drop * 0.6], [tip[0], tip[1] + drop]], r, 0.3, M.hair, 0.25, HEAD);
    }
  }

  /** Two loose strands of the fringe, fallen back over the band. */
  function paintOverBand(R, M, F, bow) {
    const drop = bow * 1.2;
    strand(R, F, [[-5.6, -21], [-4.8, -16], [-3.8, -10.4 + drop]], 1.5, 0.3, M.hair, 0.2, HEAD);
    strand(R, F, [[7.6, -21.5], [8.4, -16], [8.2, -11 + drop]], 1.4, 0.3, M.hair, 0.2, HEAD);
  }

  /** His face, as it is: his eyes (the right one shut, the left however it's asked for), the blood. */
  function paintHead(R, M, F, p) {
    const eye = Math.max(0, Math.min(1.4, p.eye || 0)), look = p.look || [0, 0.6], strain = p.strain || 0, bow = p.bow || 0;
    const mo = Math.max(0, Math.min(1, p.mouth || 0));
    const brows = p.brows || [[0, 0.6], [0, 0.6]];

    paintHairBack(R, M, F);
    // his ears, under the hair at the sides
    for (const side of [-1, 1]) {
      area(R, F, side * 16.6 - 3.4, -5, side * 16.6 + 3.4, 10, (u, v) => ((u - side * 16.8) / 2.8) ** 2 + ((v - 2.2) / 5.6) ** 2 <= 1, M.skin, (u, v) => [side * 0.7, (v - 2.2) / 9, 0.6]);
      shadeArea(R, F, side * 16.6 - 3, -3, side * 16.6 + 3, 8, (u, v) => ((u - side * 16.6) / 1.4) ** 2 + ((v - 2.4) / 3.4) ** 2 <= 1, 0.62, M.skin);
    }
    // his face
    area(R, F, -18, -28, 18, CHIN + 1, inFace, M.skin, faceNormal);
    // the hollows: deep sockets under a heavy brow, the side of his nose, under it, the cheek falling away under the
    // cheekbone, under his lip, the jaw's corner
    for (const side of [-1, 1]) R.shadeBlob(...F.P(side * 8.7, -0.6), 8 * F.s, 4.6 * F.s, 0.74);
    shadeArea(R, F, -16, -5, 16, -1, (u, v) => Math.abs(u) > 3 && Math.abs(u) < 15 && v > -3.6 + Math.abs(u) * 0.04 && v < -2.2, 0.84, M.skin);
    shadeArea(R, F, -3, -1, 0, 9, (u, v) => u > -2.3 && u < -0.7 && v > 0.5 && v < 8.2 - (u + 2.3) * 0.4, 0.78, M.skin);
    shadeArea(R, F, -4, 9, 4, 11.5, (u, v) => Math.abs(u) < 3 - (v - 9.6) * 0.6 && v > 9.6 && v < 11, 0.7, M.skin);
    for (const side of [-1, 1]) shadeArea(R, F, -17, 4, 17, 15, (u, v) => seg(u, v, [side * 14.4, 5.5], [side * 8.6, 12.5])[0] < 1.6 && inFace(u, v), 0.84, M.skin);
    shadeArea(R, F, -5, 15.5, 5, 18.5, (u, v) => Math.abs(u) < 3.8 && v > 16.4 && v < 17.6 + (1 - Math.abs(u) / 3.8) * 0.4, 0.78, M.skin);
    for (const side of [-1, 1]) shadeArea(R, F, -17, 10, 17, 22, (u, v) => Math.abs(u - side * 12) < 2.6 && v > 13 && inFace(u, v) && Math.abs(u) > faceHalf(v) - 2.2, 0.8, M.skin);

    // his jaw, scraped raw
    area(R, F, 7, 11, 17, 21, (u, v) => Math.hypot((u - 12.2) / 3.6, (v - 15.6) / 2.2) < 1 && inFace(u, v) && hash2(Math.floor(u * 2.2), Math.floor(v * 3)) < 0.55, M.bruise, faceNormal);
    for (let i = 0; i < 5; i++) {
      const a = [9.4 + i * 1.1, 13.8 + i * 0.5], b = [a[0] + 2.4, a[1] + 1.1];
      ink(R, F, a[0] - 1, a[1] - 1, b[0] + 1, b[1] + 1, (u, v) => seg(u, v, a, b)[0] < 0.18 && inFace(u, v), C('#4a1410'));
    }

    // his nose: the ridge of it catching the light, its end, the nostrils
    area(R, F, -1, -2, 2.4, 8, (u, v) => v > -1.5 && v < 7 && Math.abs(u - (0.7 + v * 0.03)) < 0.55, M.skin, () => [0.55, -0.25, 0.8]);
    area(R, F, -3, 5, 3, 10, (u, v) => ((u - 0.2) / 2.3) ** 2 + ((v - 7.7) / 1.7) ** 2 <= 1, M.skin, (u, v) => [(u - 0.2) / 3.6, (v - 7.7) / 3.6 - 0.25, 0.9]);
    for (const side of [-1, 1]) ink(R, F, -4, 8, 4, 10.5, (u, v) => ((u - side * 1.7) / 0.85) ** 2 + ((v - 9.2) / 0.45) ** 2 <= 1, NOSTRIL);

    // his mouth: a plain line, a little down at the corners (more so screwed up with it); parted, he's breathing hard
    // through it - dark in there, no teeth showing. His lower lip only the light on it, and the shadow under it
    const gap = mo * 1.6, corner = 0.4 + strain * 0.3, lineAt = (u) => 14.3 + (u / 4.4) ** 2 * corner;
    area(R, F, -4, 14, 4, 18, (u, v) => Math.abs(u) < 3.2 && v > lineAt(u) + gap + 0.3 && v < lineAt(u) + gap + 1.6 - (u / 3.2) ** 2, M.skin, () => [0, -0.2, 0.97]);
    if (gap > 0.15) {
      const half = 2.7 + mo * 0.7; // (the opening's narrower than his mouth)
      ink(R, F, -5, 13, 5, 18, (u, v) => {
        const k = Math.abs(u) / half;
        return k < 1 && v > lineAt(u) - 0.1 && v < lineAt(u) + gap * Math.sqrt(1 - k * k);
      }, MOUTH);
    }
    inkLine(R, F, [[-4.4, lineAt(-4.4)], [-2.2, lineAt(-2.2)], [0, 14.3], [2.2, lineAt(2.2)], [4.4, lineAt(4.4)]], 0.3, 0.3, C('#3a160f'));
    // blood, a trickle of it from the corner of his mouth down to his jaw (it's from in there: nothing split)
    smear(R, F, [[4.5, 15.2], [4.8, 17.6], [5, 20.2], [4.7, 22.2]], 0.36, 0.28, M.blood, faceNormal);
    area(R, F, 3, 21, 6.5, 24.5, (u, v) => Math.hypot(u - 4.7, (v - 22.6) / 1.25) < 0.65, M.blood, (u, v) => [(u - 4.7) / 1.2, (v - 22.6) / 1.6, 0.8]); // (a drop, at his jaw)

    // the gash over his right brow: open, bleeding - and the blood run down from it
    area(R, F, -17, -13, -5, -5, (u, v) => nearGash(u, v) < 1.1 && inFace(u, v), M.swell, (u, v) => [-0.2, -0.4, 0.9]);
    area(R, F, -17, -13, -5, -5, (u, v) => nearGash(u, v) < 0.75, M.blood, () => [0, -0.2, 1]);
    inkLine(R, F, GASH, 0.28, 0.2, CUT);
    smear(R, F, RUN, 0.8, 0.42, M.blood, faceNormal);

    // his eyes: the right one shut, the left one however it's asked for
    paintEye(R, M, F, -1, 0, look);
    paintEye(R, M, F, 1, eye, look);
    if (strain > 0.05) {
      // screwing his face up with it: lines out from the corners of his eyes, and between his brows
      for (const side of [-1, 1]) {
        if (side > 0 && eye > 0.3) continue;
        for (const [a, b] of [[[side * 14.4, -0.9], [side * 16.2, -2.2 * strain]], [[side * 14.6, 0.7], [side * 16.4, 1.2 + 0.4 * strain]]]) {
          shadeArea(R, F, Math.min(a[0], b[0]) - 1, -4, Math.max(a[0], b[0]) + 1, 4, (u, v) => seg(u, v, a, b)[0] < 0.3, 0.62);
        }
      }
    }
    // the creases between his brows, when they're drawn together
    const knit = Math.max(brows[0][1], brows[1][1]);
    if (knit > 0.35) for (const side of [-1, 1]) shadeArea(R, F, -3, -9, 3, -1, (u, v) => Math.abs(u - side * 1.1 + (v + 5) * side * 0.08) < 0.26 && v > -7.4 && v < -3.4 + knit * 0.6, 0.55, M.skin);

    // sweat: beads of it on his forehead and his temple (none by his eye: it'd look like a glint in it)
    for (const [u, v, r] of [[-2.6, -12.2, 0.75], [4.6, -12.6, 0.65], [12.4, -9.6, 0.7], [-5, -10.6, 0.5], [8.4, -11, 0.5]]) {
      area(R, F, u - 1, v - 1.2, u + 1, v + 1.2, (a, b) => ((a - u) / r) ** 2 + ((b - v) / (r * 1.25)) ** 2 <= 1 && inFace(a, b), M.sweat, (a, b) => [(a - u) / (r * 1.6), (b - v) / (r * 1.6) - 0.4, 0.8]);
    }

    // the hair, over all that: the mop, the fringe from under the band, the band, two strands fallen over it
    paintHairTop(R, M, F);
    paintFringe(R, M, F, bow);
    paintBand(R, M, F);
    paintOverBand(R, M, F, bow);
    // his brows: over the fringe where it's in the way (so they're always seen: they're how you know what he's feeling)
    paintBrow(R, F, -1, brows[0]);
    paintBrow(R, F, 1, brows[1]);
    // the hair throws a shadow on his face, just under it
    const reach = Math.max(1, Math.round(1.8 * F.s));
    const skin = [M.skin, M.swell, M.bruise, M.sweat];
    for (let y = R.h - 1; y >= 0; y--) {
      for (let x = 0; x < R.w; x++) {
        if (!skin.includes(R.matAt(x, y))) continue;
        for (let k = 1; k <= reach; k++) {
          const above = R.matAt(x, y - k);
          if (above === M.hair || above === M.band) {
            R.shade(x, y, 0.5 + (k / reach) * 0.32);
            break;
          }
        }
      }
    }
  }

  // --- the rest of him -----------------------------------------------------------------------------------------

  // where his arms are (his units): his right (on the left as you look at him) across his belly to his hand, clamped
  // over his left forearm - which is laid across his lap, bare, cut
  const ARM = {
    rS: [-42, 41], rE: [-49.5, 77], rW: [2, 85],
    lS: [42, 41], lE: [49.5, 79], lW: [-8, 96], lH: [-18.5, 99.8],
  };
  // ...and how thick (he's built): the round of his shoulder, in a little, out over his biceps, the elbow; his forearm
  // in its sleeve, thick from the elbow to the wrist; the bare one, the muscle swelling below the elbow, in to the wrist
  const UPPER = thick([[0, 10.6], [0.3, 9.4], [0.56, 10.1], [1, 8.4]]);
  const FORE_R = thick([[0, 8.2], [0.2, 8], [1, 5.8]]);
  const FORE_L = thick([[0, 7.4], [0.18, 7.7], [0.55, 6.2], [1, 4.8]]);
  const onLeftArm = (u) => ARM.lE[1] + ((ARM.lE[0] - u) / (ARM.lE[0] - ARM.lW[0])) * (ARM.lW[1] - ARM.lE[1]); // (the middle of that forearm, at u)

  // his legs, out along the floor toward you, a little apart, the knees a little bent - where they are, as if you could
  // walk round them: x right, y up off the floor, z out from the wall toward you. On the picture the floor comes toward
  // you on the way down it (you're looking down at it a little): FLOOR_K of a unit down for every unit out
  const FL = 101, FLOOR_K = 0.33; // (FL: where the floor meets the wall, behind him)
  const onFloor = (x, y, z) => [x, FL - y + z * FLOOR_K];
  const LEGS = [-1, 1].map((side) => ({
    side,
    hip: onFloor(side * 13.5, 12, 16), knee: onFloor(side * 17.5, 15, 64), ankle: onFloor(side * 21, 7, 110), r: [13.4, 9.9, 7.3],
    heel: onFloor(side * 22, 0, 116), toe: onFloor(side * 37, 20, 117), // (his foot fallen open, the toe up and out)
  }));
  /** How wide the sole of his shoe is (half), t along it from the heel (0) to the toe (1): in at the arch, out at the ball. */
  function soleHalf(t) {
    if (t < 0 || t > 1) return 0;
    let w = t < 0.45 ? 3.8 - t * 0.7 : 3.5 + Math.min(1, (t - 0.45) / 0.3) * 2;
    if (t < 0.12) w *= Math.sqrt(1 - ((0.12 - t) / 0.12) ** 2);
    if (t > 0.8) w *= Math.sqrt(Math.max(0, 1 - ((t - 0.8) / 0.2) ** 2));
    return w;
  }

  function paintBody(R, M, B, G, p) {
    const lift = -(p.breath || 0) * 1.2;
    const cyl = (half) => (u) => {
      const k = Math.max(-1, Math.min(1, u / half));
      return [k * 0.85, -0.05, Math.sqrt(Math.max(0.05, 1 - k * k * 0.7))];
    };

    // where the mantle of his cloak sits on his shoulders: sloping down from his neck, rounding over at the ends
    const mantleTop = (u) => 27 + lift + (Math.abs(u) > 11 ? (Math.abs(u) - 11) * 0.32 : 0) + Math.max(0, Math.abs(u) - 44) ** 2 * 0.05;

    // his cloak, behind him: down his back against the wall, to the floor (it hangs behind him: it's over nothing)
    area(R, B, -56, 30, 56, FL + 2, (u, v) => v > Math.max(34 + lift, mantleTop(u) + 3) && v < FL + 0.8 + Math.sin(u * 0.7) * 0.5 && Math.abs(u) < 46 + Math.max(0, v - 40) * 0.1, M.cloak, (u) => {
      const k = Math.max(-1, Math.min(1, u / 70));
      return [k * 0.7 + Math.sin(u * 0.35) * 0.18, -0.1, Math.sqrt(Math.max(0.1, 1 - k * k * 0.5))];
    });
    for (const x of [-46, 46]) shadeArea(R, B, -56, 40, 56, FL + 2, (u, v) => Math.abs(u - x) < 0.8 && v > 70, 0.6, M.cloak);
    // its hood, down, bunched round the back of his neck
    area(R, B, -30, 18, 30, 42, (u, v) => (u / 28) ** 2 + ((v - 30 - lift) / 7.5) ** 2 <= 1, M.cloak, (u, v) => {
      const nu = u / 30, nv = (v - 30 - lift) / 9;
      return [nu, nv - 0.3, Math.sqrt(Math.max(0.1, 1 - nu * nu - nv * nv))];
    });
    for (const x of [-15, 0, 14]) shadeArea(R, B, -30, 18, 30, 42, (u, v) => Math.abs(u - x - (v - 30) * 0.6) < 0.7 && (u / 28) ** 2 + ((v - 30 - lift) / 7.5) ** 2 <= 1, 0.62, M.cloak);

    // his neck: thick (he's built), in the shadow of his jaw, going out into his shoulders; the cords of it standing
    // out (lit down their fronts), down to the notch between his collarbones
    area(R, B, -16, 8, 16, 40, (u, v) => Math.abs(u) < 9.8 + Math.max(0, v - 24) * 0.55 && v > 10 && v < 38 + lift, M.skin, cyl(12));
    shadeArea(R, B, -16, 8, 16, 40, (u, v) => v < 25, (u, v) => 0.42 + Math.max(0, v - 16) * 0.03, M.skin);
    shadeArea(R, B, -16, 24, 16, 40, (u, v) => Math.abs(u) > 7.2, (u) => 0.86 - Math.min(0.16, (Math.abs(u) - 7.2) * 0.05), M.skin); // (round its sides)
    for (const side of [-1, 1]) {
      const a = [side * 9.2, 20.5], b = [side * 2.4, 34.6 + lift];
      area(R, B, -16, 18, 16, 38, (u, v) => {
        const [d, t] = seg(u, v, [a[0] - side * 0.4, a[1]], [b[0] - side * 0.4, b[1]]);
        return d < 0.8 && t > 0.08 && t < 0.92;
      }, M.skin, () => [side * -0.15, -0.28, 0.95]);
      shadeArea(R, B, -16, 14, 16, 40, (u, v) => seg(u, v, [a[0] + side * 0.9, a[1] + 0.5], [b[0] + side * 0.9, b[1]])[0] < 0.5, 0.62, M.skin);
    }
    R.shadeBlob(...B.P(0, 34 + lift), 2.4 * B.s, 1.5 * B.s, 0.58); // (the notch)

    // the gi: black, its collar crossed (left over right). He's broad across the chest and in at the waist, and the
    // cloth goes over him: out over his pecs (lit on top of them, dark under), his chest showing in the V of it
    const pec = (u, v) => { // (how far into one of his pecs (u, v) is: across, down, and how deep in - 0 outside it)
      const a = (u - (u < 0 ? -11.5 : 11.5)) / 13, b = (v - 46) / 9.5;
      return [a, b, Math.max(0, 1 - a * a - b * b)];
    };
    const underPec = (side) => (u, v) => {
      const [a, b] = pec(u, v), q = a * a + b * b;
      return u * side > 0 && b > 0.3 && q > 0.8 && q < 1.1;
    };
    const sh = (v) => (v < 46 ? 40 - Math.max(0, 44 - v) * 0.5 : v < 88 ? 40 - (v - 46) * 0.27 : 28.6);
    area(R, B, -42, 30, 42, 104, (u, v) => v > 38 + lift + Math.abs(u) * 0.1 && v < 100.4 + (u / 30) ** 2 * 1.6 && Math.abs(u) < sh(v), M.gi, (u, v) => {
      const k = Math.max(-1, Math.min(1, u / 38)), [a, b, w] = pec(u, v);
      return [k * 0.85 + a * 0.45 * w, -0.05 + (b * 0.75 - 0.15) * w, Math.sqrt(Math.max(0.05, 1 - k * k * 0.7))];
    });
    for (const side of [-1, 1]) shadeArea(R, B, -40, 44, 40, 62, underPec(side), 0.62, M.gi);
    const V = (v) => Math.max(0, (60 - v) * 0.45);
    area(R, B, -16, 28, 16, 62, (u, v) => v > 31 + lift && Math.abs(u - (v - 40) * 0.06) < V(v), M.skin, (u, v) => {
      const [a, b, w] = pec(u, v);
      return [a * 0.5 * (0.35 + w), b * 0.6 * w - 0.14, 0.9];
    });
    shadeArea(R, B, -16, 28, 16, 62, (u, v) => Math.abs(u) < V(v) && v < 35.5, 0.66, M.skin); // (in the collar's shadow)
    // his collarbones; the line down between his pecs; under them
    for (const side of [-1, 1]) shadeArea(R, B, -16, 30, 16, 44, (u, v) => u * side > 1.4 && Math.abs(v - (36.6 + lift + Math.abs(u) * 0.12)) < 0.45, 0.7, M.skin);
    shadeArea(R, B, -16, 36, 16, 60, (u, v) => Math.abs(u - (v - 40) * 0.06) < 0.4 && v > 39 && v < 57, 0.72, M.skin);
    for (const side of [-1, 1]) shadeArea(R, B, -16, 44, 16, 62, underPec(side), 0.6, M.skin);
    for (const side of [1, -1]) {
      // the lapel down each side of the V (his left's over his right: it goes on last, and further)
      area(R, B, -18, 28, 18, side > 0 ? 70 : 62, (u, v) => {
        const edge = (V(v) + (v - 40) * 0.06 * side) * side;
        const k = (u - edge) * side;
        return v > 30 + lift && v < (side > 0 ? 68 : 60) && k > 0 && k < 3.6;
      }, M.gi, () => [side * 0.3, -0.1, 0.95]);
      shadeArea(R, B, -18, 28, 18, 70, (u, v) => {
        const edge = (V(v) + (v - 40) * 0.06 * side) * side;
        return v > 30 + lift && v < (side > 0 ? 68 : 60) && Math.abs((u - edge) * side - 3.6) < 0.5;
      }, 0.55, M.gi);
    }
    // folds in it, round the belly
    for (const [a, b] of [[[-26, 64], [-12, 80]], [[24, 62], [10, 77]], [[-20, 84], [-6, 90]]]) shadeArea(R, B, -42, 40, 42, 104, (u, v) => seg(u, v, a, b)[0] < 0.7, 0.62, M.gi);

    // what he's sat on: the seat of his trousers, on the floor under the belt, out to his hips
    area(R, G, -34, 94, 34, 108, (u, v) => v > 96 && v < 104.5 && Math.abs(u) < 29.5 - Math.max(0, v - 99) * 1.4, M.gi, (u) => [u / 36, -0.45, 0.8]);
    area(R, G, -6, 95, 6, 110, (u, v) => v > 97 && Math.abs(u) < 5 - (v - 97) * 0.45, M.gi, () => [0, -0.2, 0.9]);
    shadeArea(R, G, -6, 95, 6, 110, (u, v) => v > 99 && Math.abs(u) < 5 - (v - 97) * 0.45, 0.45, M.gi); // (between his legs)
    // his legs: thigh, then shin (it's nearer you), loose black trousers - the tops of them lit from above, their
    // sides going dark; folds at the knee, the hem a little loose round the ankle
    for (const L of LEGS) {
      for (const [a, b, ra, rb] of [[L.hip, L.knee, L.r[0], L.r[1]], [L.knee, L.ankle, L.r[1], L.r[2]]]) {
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / len, dy = (b[1] - a[1]) / len, rm = Math.max(ra, rb) + 1;
        area(R, G, Math.min(a[0], b[0]) - rm, Math.min(a[1], b[1]) - rm, Math.max(a[0], b[0]) + rm, Math.max(a[1], b[1]) + rm, (u, v) => {
          const [d, t] = seg(u, v, a, b);
          return d < ra + (rb - ra) * t && v > 95; // (from under the belt: above it, it's his jacket you see)
        }, M.gi, (u, v) => {
          const [d, t] = seg(u, v, a, b), r = ra + (rb - ra) * t;
          const k = Math.max(-1, Math.min(1, (((u - a[0]) * dy - (v - a[1]) * dx) >= 0 ? 1 : -1) * (d / r)));
          return [k * 0.8, -0.4 * Math.sqrt(1 - k * k), 0.72];
        });
      }
      // (a fold across them under the knee, and the hem)
      for (const [a, b, t, ra, rb] of [[L.knee, L.ankle, 0.14, L.r[1], L.r[2]], [L.knee, L.ankle, 0.86, L.r[1], L.r[2]]]) {
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / len, dy = (b[1] - a[1]) / len, r = (ra + (rb - ra) * t) * 0.7;
        const c = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], e0 = [c[0] - dy * r, c[1] + dx * r - 0.6 * L.side], e1 = [c[0] + dy * r, c[1] - dx * r + 0.6 * L.side];
        shadeArea(R, G, -50, 90, 50, 145, (u, v) => seg(u, v, e0, e1)[0] < 0.5, 0.72, M.gi);
      }
    }
    // his feet, fallen open at the ends of them: the soles of his shoes toward you, the toes up and out; round the
    // inside of each, the shoe itself
    for (const L of LEGS) {
      const s = L.side, H = L.heel, T = L.toe, ax = T[0] - H[0], ay = T[1] - H[1], l2 = ax * ax + ay * ay, len = Math.sqrt(l2);
      const where = (u, v, du = 0, dv = 0) => {
        const x = u - H[0] - du, y = v - H[1] - dv;
        return [(x * ax + y * ay) / l2, (x * ay - y * ax) / len]; // (how far along, 0-1; how far across it)
      };
      const box = [Math.min(H[0], T[0]) - 7, Math.min(H[1], T[1]) - 7, Math.max(H[0], T[0]) + 7, Math.max(H[1], T[1]) + 7];
      area(R, G, ...box, (u, v) => {
        const [t, d] = where(u, v, -s * 1.4, -1.7);
        return t > -0.03 && t < 1.03 && Math.abs(d) < soleHalf(Math.max(0, Math.min(1, t))) * 1.18 + 0.4;
      }, M.shoe, (u, v) => [-s * 0.45 + (u - H[0]) * 0.01, -0.55, 0.7]);
      area(R, G, ...box, (u, v) => {
        const [t, d] = where(u, v);
        return Math.abs(d) < soleHalf(t);
      }, M.sole, (u, v) => {
        const [t, d] = where(u, v), w = Math.max(0.5, soleHalf(t));
        return [s * 0.25 + (d / w) * 0.3 * s, -0.08 - (t - 0.5) * 0.2, 0.9];
      });
      shadeArea(R, G, ...box, (u, v) => {
        const [t, d] = where(u, v), w = soleHalf(t);
        return Math.abs(d) < w && (Math.abs(d) > w - 0.75 || Math.abs(t - 0.33) < 0.018 || t < 0.04 || t > 0.97);
      }, 0.62, M.sole); // (its edge, and where the heel's block of it stops)
    }
    // the belt, knotted
    area(R, B, -32, 90, 32, 102, (u, v) => Math.abs(u) < 30 && v > 93.5 + (u / 30) ** 2 * 1.6 && v < 99 + (u / 30) ** 2 * 1.6, M.belt, cyl(31));
    area(R, B, -16, 90, -4, 104, (u, v) => Math.abs(u + 10) < 2.6 && v > 92.6 && v < 99.6, M.belt, () => [0, -0.1, 1]);
    strand(R, B, [[-11, 99], [-13, 104], [-14.5, 109]], 1.4, 1.2, M.belt);
    strand(R, B, [[-9, 99], [-8, 104.5], [-8.4, 110]], 1.4, 1.2, M.belt);

    const underMantle = (u, v) => v > mantleTop(u) + 1; // (his arms go under the mantle)

    // his right arm, across his belly (its sleeve on): the round of his shoulder, his biceps, the crook of his elbow
    tube(R, B, [[ARM.rS[0], ARM.rS[1] + lift], [-48.5, 58], ARM.rE], UPPER, M.gi, underMantle);
    tube(R, B, [ARM.rE, [-28, 84], [-10, 86], ARM.rW], FORE_R, M.gi);
    shadeArea(R, B, -58, 72, 4, 94, (u, v) => seg(u, v, [-44, 84.5], [-2, 89.5])[0] < 0.8, 0.6, M.gi);
    shadeArea(R, B, -48, 70, -36, 82, (u, v) => seg(u, v, [-43, 73.5], [-40, 78.5])[0] < 0.55, 0.62, M.gi);

    // his left arm: the upper arm down his side, the sleeve torn off at the elbow, the forearm bare across his lap -
    // thick with muscle below the elbow (a line down it where they part), in to his wrist
    tube(R, B, [[ARM.lS[0], ARM.lS[1] + lift], [48.5, 60], ARM.lE], UPPER, M.gi, underMantle);
    tube(R, B, [ARM.lE, [19, 88.5], ARM.lW], FORE_L, M.skin);
    shadeArea(R, B, 20, 72, 50, 92, (u, v) => seg(u, v, [43.5, 78.6], [27, 84.4])[0] < 0.35, 0.74, M.skin);
    tube(R, B, [ARM.lW, [-13.5, 98.2], ARM.lH], (t) => 5 - t * 0.6, M.skin); // his hand, limp
    for (let f = 0; f < 3; f++) shadeArea(R, B, -25, 92, -10, 105, (u, v) => Math.abs(v - (97.2 + f * 1.7 + (u + 13) * 0.2)) < 0.3 && u < -15 && u > -23, 0.66, M.skin);
    // the sleeve's torn end, ragged, round his elbow
    area(R, B, 36, 66, 62, 94, (u, v) => {
      const d = Math.hypot(u - ARM.lE[0], v - ARM.lE[1]), along = (ARM.lE[0] - u) * 0.95 + (v - ARM.lE[1]) * 0.3;
      return d < 9.6 && along < 4.5 + 1.8 * Math.abs(((v * 0.9) % 2) - 1) + Math.sin(u * 1.7);
    }, M.gi, (u, v) => [(u - ARM.lE[0]) / 11, (v - ARM.lE[1]) / 11, 0.9]);
    // grazed: scrapes along the bare forearm
    for (const [a, b] of [[[34, 82], [30, 84.4]], [[31, 85], [27, 86]], [[25, 83.8], [22, 85]]]) ink(R, B, Math.min(a[0], b[0]) - 1, a[1] - 2, Math.max(a[0], b[0]) + 1, b[1] + 2, (u, v) => seg(u, v, a, b)[0] < 0.25, C('#5a1c14'));

    // the cut across it, under his right hand: open, bleeding hard
    const gash = [[9, 87.2], [21, 89.4]];
    area(R, B, 6, 84, 24, 93, (u, v) => seg(u, v, gash[0], gash[1])[0] < 1.6 && Math.abs(v - onLeftArm(u)) < 4.6, M.blood, () => [0, -0.3, 0.95]);
    inkLine(R, B, gash, 0.45, 0.35, CUT);

    // his right hand, clamped over it: the back of it toward you, the fingers round under his arm, the thumb over
    // the top; the blood coming out between his fingers, down his arm, off it
    area(R, B, 0, 79, 22, 93, (u, v) => {
      const a = (u - 11.5) * 0.96 - (v - 86.4) * 0.28, b = (u - 11.5) * 0.28 + (v - 86.4) * 0.96;
      return (a / 9) ** 2 + (b / 4.9) ** 2 <= 1;
    }, M.skin, (u, v) => [(u - 11.5) / 16, (v - 85) / 12 - 0.2, 0.9]);
    strand(R, B, [[4, 86], [6, 82.4], [9.4, 81]], 2.4, 1.8, M.skin); // (the thumb, over the top of his arm)
    for (let f = 0; f < 4; f++) {
      const x = 8.6 + f * 3.5, top = 88.6 + f * 0.75;
      strand(R, B, [[x, top], [x + 0.6, top + 3.3], [x + 0.2, top + 5.6]], 1.75, 1.35, M.skin);
      shadeArea(R, B, x - 3, top - 2, x + 3, top + 7, (u, v) => Math.abs(u - x - 1.75 - (v - top) * 0.05) < 0.3 && v > top && v < top + 5, 0.5, M.skin);
    }
    for (const [u, v] of [[8.6, 84.2], [12, 84.9], [15.4, 85.6], [18.8, 86.4]]) R.shadeBlob(...B.P(u, v), 1.4 * B.s, 0.9 * B.s, 0.8); // (the knuckles, between them)
    for (let f = 0; f < 3; f++) {
      const x = 10.4 + f * 3.5, top = 89 + f * 0.75;
      strand(R, B, [[x, top], [x + 0.3, top + 3], [x - 0.2, top + 5.6]], 0.6, 0.45, M.blood); // (between his fingers)
    }
    // blood on the back of his hand and on his fingers, smeared
    for (const [u, v, a, b] of [[15, 87, 2.6, 1.3], [19, 90.6, 1.4, 2], [10.4, 91.4, 1.2, 1.4]]) area(R, B, u - a - 1, v - b - 1, u + a + 1, v + b + 1, (x, y) => ((x - u) / a) ** 2 + ((y - v) / b) ** 2 <= 1 && hash2(Math.floor(x * 2), Math.floor(y * 2)) < 0.8, M.blood, () => [0.1, -0.2, 0.95]);
    // running down his arm to his wrist, and dripping off
    strand(R, B, [[9, 92], [4, 93.6], [-1.6, 95.6], [-6, 98.8], [-6.6, 100.6]], 0.85, 0.6, M.blood);
    strand(R, B, [[17.4, 93.2], [17.8, 95.4], [17.4, 97]], 0.7, 0.55, M.blood);
    area(R, B, 15, 96, 20, 101, (u, v) => Math.hypot(u - 17.4, (v - 97.9) / 1.3) < 1.05, M.blood, (u, v) => [(u - 17.4) / 1.5, (v - 97.9) / 2, 0.8]); // (a drop, hanging)
    area(R, B, -9, 99, -4, 104, (u, v) => Math.hypot(u - 6.6 * -1, (v - 101.3) / 1.3) < 0.95, M.blood, (u, v) => [(u + 6.6) / 1.4, (v - 101.3) / 2, 0.8]);
    // ...onto his leg, his left thigh, under his hand: soaked dark
    area(R, B, -6, 94, 28, 114, (u, v) => {
      const d = Math.hypot((u - 11) / 11, (v - 103) / 5.4);
      return d < 1 && R.matAt(...B.P(u, v).map(Math.floor)) === M.gi && hash2(Math.floor(u * 1.6), Math.floor(v * 1.6)) < 1.25 - d;
    }, M.blood, (u) => [(u - 11) / 40, -0.3, 0.95]);
    shadeArea(R, B, -6, 94, 28, 114, (u, v) => Math.hypot((u - 11) / 11, (v - 103) / 5.4) < 1, 0.55, M.blood);

    // the mantle of the cloak, over his shoulders - ripped along its edge
    area(R, B, -58, 20, 58, 64, (u, v) => {
      const top = mantleTop(u);
      const edge = top + 7.5 + 2.2 * Math.abs(((u * 0.55) % 2) - 1) + (u > 26 && u < 44 ? 3.6 * Math.abs(((u * 0.9) % 2) - 1) : 0);
      return v > top && v < edge && Math.abs(u) < 54 - Math.max(0, v - top - 3) ** 1.5 * 0.35 && Math.abs(u) > 11.5 - (v - 30) * 0.12;
    }, M.cloak, (u, v) => {
      const k = Math.max(-1, Math.min(1, u / 56));
      return [k * 0.8, -0.35, Math.sqrt(Math.max(0.1, 1 - k * k * 0.6))];
    });
    for (const x of [-38, -26, 24, 37]) shadeArea(R, B, -58, 20, 58, 64, (u, v) => Math.abs(u - x - (v - 36) * Math.sign(x) * 0.25) < 0.7 && R.matAt(...B.P(u, v).map(Math.floor)) === M.cloak, 0.6, M.cloak);

    // white dots, all over the black cloth (in his units, so they're the same at any size)
    const dotR = Math.max(0.42, 0.62 / B.s), DU = 6.6, DV = 5.8;
    for (let y = 0; y < R.h; y++) {
      for (let x = 0; x < R.w; x++) {
        const m = R.matAt(x, y);
        if (m !== M.gi && m !== M.cloak) continue;
        const [u, v] = B.L(x + 0.5, y + 0.5), row = Math.floor(v / DV), cu = u / DU + (row & 1) * 0.5;
        const du = (cu - Math.floor(cu) - 0.5) * DU, dv = (v / DV - row - 0.5) * DV;
        if (du * du + dv * dv < dotR * dotR && v > 12) R.mat[y * R.w + x] = M.dot;
      }
    }
  }

  // --- all of him ----------------------------------------------------------------------------------------------

  const HIP = 98, NECK = 26; // (what he slumps over from, and what his head tips over from: down from the middle of his face)

  /** His body's frame: slumped over (toward his left) from his hips, round where his face would be sat up straight (ox, oy). */
  function bodyFrame(pose, ox, oy, s) {
    const slump = pose.slump || 0;
    return frame(ox + Math.sin(slump) * HIP * s, oy + (1 - Math.cos(slump)) * HIP * s, s, slump);
  }
  /** Where his head goes in his body's frame (hanging, tipped over from the top of his neck): [u, v, how it's turned]. */
  function headIn(pose) {
    const lift = -(pose.breath || 0) * 1.2, bow = pose.bow || 0, tilt = pose.tilt == null ? 0.08 : pose.tilt;
    return [bow * 1.2 + Math.sin(tilt) * NECK, lift + bow * 3 + (1 - Math.cos(tilt)) * NECK, (pose.slump || 0) + tilt];
  }

  function paintFigure(pose, opts) {
    const s = opts.scale || 1;
    const crop = opts.crop || [-72, -52, 72, 146];
    const w = Math.ceil((crop[2] - crop[0]) * s), h = Math.ceil((crop[3] - crop[1]) * s);
    const R = new Relief(w, h), M = materials(R);
    const ox = -crop[0] * s, oy = -crop[1] * s;
    const B = bodyFrame(pose, ox, oy, s), G = frame(ox, oy, s, 0); // (G: the floor's, and his legs on it - they don't slump)
    if (crop[3] > 14) paintBody(R, M, B, G, pose);
    const [hu, hv, turn] = headIn(pose);
    const F = frame(...B.P(hu, hv), s, turn);
    paintHead(R, M, F, pose);
    const L = opts.light || { ambient: 0.2, lights: [{ x: 30, y: -160, z: 90, power: 1 }, { x: -150, y: -40, z: 60, power: 0.3 }] };
    const lights = (L.lights || []).map((l) => (l.rim ? l : Object.assign({}, l, { x: ox + l.x * s, y: oy + l.y * s, z: (l.z == null ? 40 : l.z) * s, range: l.range ? l.range * s : 0 })));
    const [fx, fy] = F.P(0, 0);
    return { buf: R.light({ ambient: L.ambient, gain: L.gain, lights, dither: opts.dither == null ? 0.3 : opts.dither, outline: (c) => Color.darkenInt(c, 0.4) }), ox: fx, oy: fy, bx: ox, by: oy };
  }

  const cache = new Map();
  function cached(kind, pose, opts) {
    const key = kind + JSON.stringify(pose) + JSON.stringify(opts);
    let f = cache.get(key);
    if (!f) {
      const p = paintFigure(pose, opts);
      f = { canvas: p.buf.toCanvas(), ox: p.ox, oy: p.oy, bx: p.bx, by: p.by };
      cache.set(key, f);
      if (cache.size > 300) cache.delete(cache.keys().next().value);
    }
    return f;
  }

  NT.DraxalFilm = {
    LOOK,
    figure: (pose = {}, opts = {}) => cached('fig', pose, opts),
    face: (pose = {}, opts = {}) => cached('face', pose, Object.assign({ crop: [-50, -52, 60, 40] }, opts)),
    headAt: (pose = {}) => {
      const [hu, hv] = headIn(pose);
      return bodyFrame(pose, 0, 0, 1).P(hu, hv);
    },
    clear: () => cache.clear(),
  };
})(window.NT);
