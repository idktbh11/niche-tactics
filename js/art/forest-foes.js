/*
 * The greenever forest's creatures, drawn in code (what they do: js/game/play/forest-foes.js).
 *
 *   boar      a wild boar, all shoulders and bristles: standing, snuffling about, trotting, pawing the ground,
 *             charging, skidding to a stop, seeing stars, dead on its side
 *   spider    the size of a dog, a leaf-green mark on its back: hanging on its thread (head down), on the ground,
 *             jumping, dead on its back with its legs curled up
 *   snapper   a pretty pink flower - until it isn't: on its stem, jaws open, biting, spitting, flopped over dead
 *   raccoon   a raccoon: running, jumping at you, running off on its hind legs with your arrows over its head,
 *             caught, dead on its back
 *   stump     a tree stump with a sapling growing out of the top. Then it opens its eyes and gets up: root legs,
 *             branches for arms. Dead, it's a stump again (a cross one)
 *   bits      lair() (the bunch of leaves a spider sits in, up there), web() (a ball of it, spat), webbed() (what's stuck
 *             to you after one of those), seed() (the snapper's), cone() (a pinecone, coming down), root(h, seed)
 *             (bursting up out of the ground: the stump's)
 *
 * Frames are the frostlands' kind ({ canvas, white, ax, ay (the feet) }, painted facing right, cached per pose, flipped for
 * facing -1), made with the same tools: art(pose)[facing].
 */
(function (NT) {
  'use strict';

  const { Color } = NT;
  const C = (h) => Color.toInt(h);
  const { frame, shadeAt, ball, limb, shadedPoly } = NT.FrostFoesArt.tools;
  const FA = NT.ForestArt;

  const INK = C('#1b1420'), WHITE = C('#ffffff');
  const LEAF = FA.LEAF.map(C), BARK = FA.BARK.map(C), MOSS = FA.MOSS.map(C);
  /** An eye that's had enough. */
  const cross = (b, x, y, c = INK) => {
    for (const [dx, dy] of [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]]) b.set(x + dx, y + dy, c);
  };

  // --- the boar --------------------------------------------------------------------------------

  const HIDE = ['#1f1517', '#3a2620', '#5c3c2b', '#80573b', '#a67b52', '#cba372'].map(C);
  const SNOUT = ['#8e5a52', '#c48a7a', '#e8b4a0'].map(C), TUSK = C('#fff6dc');

  /** pose: { mode ('stand' | 'root' | 'walk' | 'paw' | 'charge' | 'skid' | 'hurt' | 'dead'), step (0-5) } */
  function boar(pose) {
    const mode = pose.mode || 'stand', step = (pose.step || 0) % 6, moves = mode === 'walk' || mode === 'charge' || mode === 'paw';
    return frame('boar|' + mode + ',' + (moves ? step : 0), 60, 40, 27, 39, (b) => paintBoar(b, mode, step));
  }

  function paintBoar(b, mode, step) {
    const G = 39, cx = 27;
    if (mode === 'dead') {
      // over on its side, legs stuck out
      for (const [x, up] of [[cx - 10, 1], [cx - 6, 0], [cx + 5, 1], [cx + 9, 0]]) {
        limb(b, x, G - 11, x + 3, G - 19 - up, 3, [HIDE[1], HIDE[2], HIDE[3]]);
        b.hline(x + 2, x + 4, G - 20 - up, INK);
      }
      ball(b, cx - 1, G - 7, 16, 7.5, HIDE, 0.5);
      ball(b, cx + 14, G - 6, 7, 6, HIDE, 0.5);
      shadedPoly(b, [[cx + 18, G - 9], [cx + 25, G - 7], [cx + 25, G - 3], [cx + 18, G - 1]], (x, y) => shadeAt(HIDE, 0.6, x, y));
      b.vline(cx + 25, G - 7, G - 3, SNOUT[1]);
      b.line(cx + 20, G - 3, cx + 23, G - 1, C('#e2587a')); // its tongue
      cross(b, cx + 15, G - 8);
      for (let x = cx - 12; x < cx + 8; x += 2) b.vline(x, G - 1, G, HIDE[0]);
      return;
    }
    const ph = (step / 6) * Math.PI * 2, run = mode === 'charge';
    const dip = run ? 1 + (step % 3 === 1 ? 1 : 0) : mode === 'skid' ? 1 : 0;
    const body = [cx - 4, G - 14 + dip, 14, 8], hump = [cx + 5, G - 16 + dip, 9.5, 9.5];
    let head = [cx + 14, G - 14 + dip], eye = 'open';
    if (mode === 'root') head = [cx + 14, G - 8];
    else if (mode === 'paw') head = [cx + 14, G - 11 + (step % 2)];
    else if (run) head = [cx + 15, G - 10 + dip];
    else if (mode === 'skid') head = [cx + 13, G - 15];
    else if (mode === 'hurt') {
      head = [cx + 13, G - 16];
      eye = 'shut';
    }
    // the legs: short, for all of that (hooves)
    const legs = [[cx - 12, false, 0], [cx + 4, false, 1], [cx - 9, true, 2], [cx + 8, true, 3]].map(([x, near, i]) => {
      let fx = 0, up = 0;
      if (mode === 'walk') {
        const a = ph + [0, Math.PI, Math.PI, 0][i];
        fx = Math.round(Math.sin(a) * 2.4);
        up = Math.round(Math.max(0, Math.cos(a)) * 2);
      } else if (run) {
        const a = ph + [0, 2.6, 0.4, 3][i];
        fx = Math.round(Math.sin(a) * 6);
        up = Math.round(Math.max(0, Math.cos(a)) * 3);
      } else if (mode === 'paw' && i === 3) {
        fx = [5, 3, 0, -2, 0, 3][step];
        up = [3, 1, 0, 0, 2, 4][step];
      } else if (mode === 'skid') {
        fx = i % 2 ? 6 : 4;
      }
      return { x, near, fx, up };
    });
    const leg = ({ x, near, fx, up }) => {
      limb(b, x, G - 9 + dip, x + fx, G - 2 - up, 4, near ? [HIDE[1], HIDE[2], HIDE[3]] : [HIDE[0], HIDE[0], HIDE[1]]);
      b.hline(x + fx - 2, x + fx + 1, G - up, INK);
      b.hline(x + fx - 2, x + fx + 1, G - 1 - up, HIDE[0]);
    };
    legs.filter((l) => !l.near).forEach(leg);
    // a silly little tail
    const tx = cx - 18, ty = G - 18 + dip;
    for (const [dx, dy] of run ? [[0, 0], [-1, -1], [-2, -2], [-3, -2], [-4, -3]] : [[0, 0], [-1, 0], [-2, 1], [-2, 2], [-3, 3], [-4, 2]]) b.set(tx + dx, ty + dy, HIDE[2]);
    ball(b, ...body, HIDE, 0.46);
    ball(b, ...hump, HIDE, 0.5);
    // bristles, all down its back
    for (let x = cx - 13; x <= cx + 13; x++) {
      let y = G - 30;
      while (y < G - 8 && !b.get(x, y)) y++;
      const n = 1 + (x * 7 + 3) % 3 + (x > cx - 2 ? 1 : 0) + (run || mode === 'paw' ? 1 : 0);
      for (let k = 0; k < n; k++) b.set(x - (k > 1 ? 1 : 0), y - 1 - k, k === n - 1 ? HIDE[2] : HIDE[0]);
      b.set(x, y, HIDE[0]);
    }
    legs.filter((l) => l.near).forEach(leg);
    // the head: a wedge, with a snout on the end of it
    const [hx, hy] = head;
    ball(b, hx, hy, 7, 6.5, HIDE, 0.55);
    const down = mode === 'root' ? 2 : run ? 1 : 0;
    shadedPoly(b, [[hx + 3, hy - 4], [hx + 12, hy - 1 + down], [hx + 12, hy + 4 + down], [hx + 2, hy + 6]], (x, y) => shadeAt(HIDE, 0.62 - (y - hy) * 0.05, x, y));
    for (let k = -1; k <= 4; k++) b.set(hx + 12, hy + k + down, SNOUT[k < 1 ? 2 : 1]);
    b.set(hx + 12, hy + 1 + down, SNOUT[0]);
    b.set(hx + 12, hy + 3 + down, SNOUT[0]);
    // tusks
    for (const [dx, dy] of [[8, 5], [9, 4], [10, 3], [10, 2], [10, 1]]) b.set(hx + dx, hy + dy + down, TUSK);
    b.set(hx + 7, hy + 5 + down, TUSK);
    b.set(hx + 5, hy + 5 + down, SNOUT[0]);
    // an ear, and a small, angry eye
    const ear = run || mode === 'hurt' ? [[hx - 2, hy - 5], [hx - 8, hy - 6], [hx - 1, hy - 2]] : [[hx - 4, hy - 4], [hx - 4, hy - 11], [hx + 1, hy - 5]];
    shadedPoly(b, ear, (x, y) => (x < hx - 3 ? HIDE[2] : HIDE[4]));
    if (eye === 'open') {
      b.hline(hx + 2, hx + 3, hy - 2, run || mode === 'paw' ? C('#ff4a3a') : INK);
      b.hline(hx + 1, hx + 3, hy - 3, HIDE[0]);
    } else {
      cross(b, hx + 3, hy - 2, INK);
    }
  }

  // --- the spider ------------------------------------------------------------------------------

  const CHITIN = ['#17121f', '#2b2239', '#453759', '#6a568c', '#9682ba'].map(C);
  const MARK = ['#5f9c34', '#a8dc52', '#e2ff9a'].map(C), EYES = ['#ff5a4a', '#ffd0a0'].map(C);

  /** pose: { mode ('hang' | 'stand' | 'walk' | 'crouch' | 'leap' | 'spit' | 'hurt' | 'dead'), step (0-3) }. (Hanging, it's held by its middle, not its feet) */
  function spider(pose) {
    const mode = pose.mode || 'stand', step = (pose.step || 0) % 4;
    if (mode === 'hang') return frame('spider|hang' + step, 52, 48, 26, 24, (b) => paintHanging(b, step));
    return frame('spider|' + mode + ',' + (mode === 'walk' ? step : 0), 56, 36, 28, 35, (b) => paintSpider(b, mode, step));
  }

  /** The leaf-shaped mark on its back (so that from above it's only a leaf). */
  function leafMark(b, x, y, up) {
    const pts = [[0, -4], [-1, -3], [0, -3], [1, -3], [-2, -2], [-1, -2], [0, -2], [1, -2], [2, -2], [-2, -1], [-1, -1], [0, -1], [1, -1], [2, -1], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [-1, 1], [0, 1], [1, 1], [0, 2], [0, 3]];
    for (const [dx, dy] of pts) b.paint(x + dx, y + dy * up, dx === 0 ? MARK[0] : dx > 0 ? MARK[2] : MARK[1]);
  }

  function paintHanging(b, step) {
    const cx = 26, cy = 24, k = [0, 1, 2, 1][step];
    // its legs: out, and folded in round it
    for (const s of [-1, 1]) {
      [[-3, 12, -9], [0, 15, -3], [3, 15, 5], [6, 11, 13]].forEach(([o, out, dy], i) => {
        const y0 = cy + o, kx = cx + s * (out - (i === 1 ? k : 0)), ky = y0 + dy * 0.45;
        limb(b, cx + s * 4, y0, kx, ky, 2, [CHITIN[0], CHITIN[2], CHITIN[3]]);
        limb(b, kx, ky, cx + s * (out - 5 + k * (i % 2)), y0 + dy + 4, 2, [CHITIN[0], CHITIN[1], CHITIN[3]]);
      });
    }
    ball(b, cx, cy - 8, 8.5, 9.5, CHITIN, 0.5);
    leafMark(b, cx, cy - 8, -1);
    ball(b, cx, cy + 5, 6, 5.5, CHITIN, 0.56);
    // eyes, at the bottom: it's looking right at you
    for (const [x, y] of [[-3, 6], [2, 6], [-4, 3], [4, 3]]) b.set(cx + x, cy + y, EYES[0]);
    for (const x of [-2, 1]) b.rect(cx + x, cy + 7, 2, 2, EYES[0]);
    b.set(cx - 2, cy + 7, EYES[1]);
    b.set(cx + 1, cy + 7, EYES[1]);
    b.vline(cx - 2, cy + 10, cy + 12, CHITIN[4]);
    b.vline(cx + 2, cy + 10, cy + 12, CHITIN[4]);
  }

  function paintSpider(b, mode, step) {
    const G = 35, cx = 28;
    if (mode === 'dead') {
      // on its back, legs curled up
      ball(b, cx - 3, G - 6, 10, 6.5, CHITIN, 0.42);
      ball(b, cx + 8, G - 5, 5.5, 5, CHITIN, 0.48);
      for (const [x, d] of [[-8, 3], [-4, 2], [1, -2], [5, -3]]) {
        limb(b, cx + x, G - 9, cx + x - d, G - 17, 2, [CHITIN[0], CHITIN[2], CHITIN[3]]);
        limb(b, cx + x - d, G - 17, cx + x + d, G - 14, 2, [CHITIN[0], CHITIN[1], CHITIN[2]]);
      }
      cross(b, cx + 9, G - 5, EYES[0]);
      return;
    }
    const low = mode === 'crouch' ? 4 : 0, up = mode === 'leap' ? 5 : 0;
    const ab = [cx - 9, G - 15 + low - up, 10, 8.5], hd = [cx + 5, G - 10 + low - up + (mode === 'spit' ? -2 : 0)];
    /** Where each leg's knee and foot are, from its middle: two back, two forward. */
    const LEGS = [[-11, -13, -20], [-3, -15, -9], [13, -19, 14], [18, -16, 22]];
    const legs = (near) => {
      LEGS.forEach(([kx, ky, fx], i) => {
        const lift = mode === 'walk' && (i + (near ? 0 : 1)) % 2 === step % 2 ? 2 : 0;
        const shift = mode === 'walk' ? [1, 0, -1, 0][(step + i + (near ? 0 : 2)) % 4] * 2 : 0, o = near ? 0 : 3;
        let x1 = cx + kx + o, y1 = G + ky + low * 1.3, x2 = cx + fx + o + shift, y2 = G - lift;
        if (mode === 'leap') {
          // reaching for you
          x2 = cx + (i < 2 ? -22 + i * 6 : 16 + (i - 2) * 6);
          y2 = G - (i < 2 ? 4 : 12) - (i % 2) * 3;
          y1 -= 3;
        } else if (mode === 'hurt') {
          y2 -= 2 + (i % 2) * 5;
        }
        const cols = near ? [CHITIN[1], CHITIN[2], CHITIN[4]] : [CHITIN[0], CHITIN[0], CHITIN[1]];
        limb(b, hd[0] - 2 + (i - 1.5) * 1.6, hd[1], x1, y1, 2, cols);
        limb(b, x1, y1, x2, y2, 2, cols);
      });
    };
    legs(false);
    ball(b, ...ab, CHITIN, 0.5);
    leafMark(b, Math.round(ab[0] - 1), Math.round(ab[1] - 3), 1);
    legs(true);
    ball(b, hd[0], hd[1], 6.5, 6, CHITIN, 0.58);
    const ex = hd[0] + 3, ey = Math.round(hd[1]);
    if (mode === 'hurt') {
      cross(b, ex, ey - 1, EYES[0]);
    } else {
      b.rect(ex, ey - 2, 2, 2, EYES[0]);
      b.set(ex, ey - 2, EYES[1]);
      for (const [x, y] of [[-2, -3], [-3, -1], [2, 0], [-1, 1]]) b.set(ex + x, ey + y, EYES[0]);
    }
    b.vline(ex + 1, ey + 3, ey + 6, CHITIN[4]);
    b.vline(ex - 2, ey + 4, ey + 6, CHITIN[3]);
  }

  // --- the snapper -----------------------------------------------------------------------------

  const PETAL = ['#4e1030', '#8c224e', '#c83e6e', '#f07096', '#ffb0c0'].map(C), GUM = C('#2c0716'), TOOTH = C('#fffbe6'), LIP = C('#dff28a');

  /** pose: { mode ('bud' | 'rise' | 'up' | 'open' | 'bite' | 'spit' | 'hurt' | 'dead'), step (0-3: swaying) } */
  function snapper(pose) {
    const mode = pose.mode || 'bud', step = mode === 'up' ? (pose.step || 0) % 4 : 0;
    return frame('snapper|' + mode + step, 84, 68, 32, 67, (b) => paintSnapper(b, mode, step));
  }

  function paintSnapper(b, mode, step) {
    const G = 67, cx = 32;
    // leaves, round the bottom of it
    const leafy = (dir, len, up, tone) => {
      for (let k = 0; k <= len; k++) {
        const t = k / len, y = G - Math.sin(t * Math.PI * 0.9) * up - 1, w = Math.sin(t * Math.PI) * 3.4 + 0.6;
        for (let j = -w / 2; j <= w / 2; j++) b.set(cx + dir * (2 + k), y + j, LEAF[tone + (j < -0.5 ? 1 : j > 0.8 ? -1 : 0)]);
      }
    };
    leafy(-1, 15, 7, 3);
    leafy(1, 15, 6, 4);
    /** A stem from the ground to (x, y), bent like a swan's neck. */
    const stem = (x, y, bend) => {
      for (let i = 0; i <= 50; i++) {
        const t = i / 50, sx = cx + (x - cx) * t + Math.sin(t * Math.PI * 2) * bend, sy = G - (G - y) * (1 - (1 - t) * (1 - t) * 0.25) * t ** 0.92 + (1 - t) * 0;
        b.rect(Math.round(sx) - 1, Math.round(sy), 4, 2, LEAF[3]);
        b.set(Math.round(sx) - 1, Math.round(sy), LEAF[2]);
        b.set(Math.round(sx) + 2, Math.round(sy), LEAF[5]);
        if (i % 9 === 4) b.set(Math.round(sx) + (i % 2 ? 3 : -2), Math.round(sy), LEAF[4]); // (thorns)
      }
    };
    /** Half of its head: a shell hinged at (hx, hy), pointing along `ang`, with teeth down its edge. side: -1 the top one, 1 the bottom one. */
    const jaw = (hx, hy, ang, side) => {
      const c = Math.cos(ang), s = Math.sin(ang), LEN = 19, DEEP = side < 0 ? 10 : 7.5;
      for (let y = hy - 24; y <= hy + 24; y++) {
        for (let x = hx - 24; x <= hx + 26; x++) {
          const u = (x - hx) * c + (y - hy) * s, v = (-(x - hx) * s + (y - hy) * c) * side;
          const d = ((u - LEN / 2 + 1) / (LEN / 2 + 2)) ** 2 + (v / DEEP) ** 2;
          if (v < -0.4 || d > 1) continue;
          if (v < 1.2) b.set(x, y, LIP);
          else {
            const spot = (Math.round(u) * 5 + Math.round(v) * 3) % 17 === 0;
            b.set(x, y, spot ? PETAL[4] : shadeAt(PETAL, (side < 0 ? 0.42 + v * 0.045 : 0.36) - d * 0.12 + u * 0.012, x, y));
          }
        }
      }
      for (let u = 4; u < LEN; u += 3) for (let v = 1; v <= 3; v++) b.set(hx + u * c + (v - 1) * s * side, hy + u * s - v * c * side, TOOTH);
    };
    /** The inside of its mouth, between the two. */
    const maw = (hx, hy, a0, a1) => {
      for (let a = a0; a <= a1; a += 0.03) for (let u = 0; u < 13; u += 0.6) b.set(hx + Math.cos(a) * u, hy + Math.sin(a) * u, u < 6 ? PETAL[1] : GUM);
    };
    if (mode === 'bud' || mode === 'rise') {
      // a pretty pink flower, shut
      const top = mode === 'bud' ? G - 17 : G - 32;
      stem(cx, top + 8, mode === 'bud' ? 0 : 3);
      ball(b, cx + 0.5, top + 2, 6.5, 8, PETAL, 0.6);
      shadedPoly(b, [[cx - 5, top - 2], [cx + 1, top - 11], [cx + 7, top - 2]], (x, y) => shadeAt(PETAL, 0.62 + (x - cx) * 0.04, x, y));
      for (const x of [-3, 1, 4]) b.line(cx + x, top - 4, cx + x * 1.2, top + 7, PETAL[x === 1 ? 4 : 2]);
      for (let x = -5; x <= 6; x++) b.vline(cx + x, top + 8 - Math.abs((x + 12) % 4 - 2), top + 10, LEAF[4]);
      return;
    }
    if (mode === 'dead') {
      // flopped over
      for (let i = 0; i <= 40; i++) {
        const t = i / 40, sx = cx + t * 22, sy = G - Math.sin(t * Math.PI) * 15 - 2;
        b.rect(Math.round(sx), Math.round(sy), 3, 3, LEAF[2]);
        b.set(Math.round(sx) + 1, Math.round(sy), LEAF[4]);
      }
      jaw(cx + 24, G - 6, 0.5, -1);
      jaw(cx + 24, G - 6, 0.12, 1);
      b.line(cx + 34, G - 2, cx + 42, G, C('#f07096'));
      return;
    }
    const sway = mode === 'up' ? [0, 1, 0, -1][step] : 0;
    const at = { up: [cx + 4 + sway * 2, G - 41 + Math.abs(sway), 7], open: [cx - 8, G - 43, -7], bite: [cx + 22, G - 20, 6], spit: [cx + 5, G - 42, 6], hurt: [cx - 9, G - 36, -6] }[mode];
    stem(at[0], at[1] + 2, at[2]);
    const [hx, hy] = at;
    const A = { up: [-0.28, 0.2], open: [-1.15, 0.5], bite: [0.16, 0.16], spit: [-0.62, 0.42], hurt: [-1.5, -0.35] }[mode];
    if (A[1] - A[0] > 0.1) maw(hx, hy, A[0], A[1]);
    jaw(hx, hy, A[1], 1);
    jaw(hx, hy, A[0], -1);
    // a frill of green round the back of its head
    for (const [dx, dy] of [[-3, -5], [-5, -2], [-5, 2], [-3, 5]]) limb(b, hx + 1, hy, hx + dx, hy + dy, 2, [LEAF[2], LEAF[3], LEAF[5]]);
  }

  // --- the raccoon -----------------------------------------------------------------------------

  const COON = ['#22222c', '#3e3e4c', '#62626f', '#898992', '#b4b4b6', '#e2e2de'].map(C);

  /** pose: { mode ('stand' | 'run' | 'leap' | 'carry' | 'hurt' | 'dead'), step (0-3), arrows (how many it's got) } */
  function raccoon(pose) {
    const mode = pose.mode || 'stand', step = (pose.step || 0) % 4, arrows = mode === 'carry' ? Math.min(3, pose.arrows || 0) : 0;
    return frame('raccoon|' + [mode, mode === 'run' || mode === 'carry' ? step : 0, arrows].join(','), 52, 46, 25, 45, (b) => paintRaccoon(b, mode, step, arrows));
  }

  /** Its head (it has a mask on. It was born with it). */
  function maskedFace(b, hx, hy, mood) {
    for (const s of [-4, 3]) {
      ball(b, hx + s, hy - 5, 2.4, 2.6, COON, 0.4);
      b.set(hx + s, hy - 5, COON[4]);
    }
    ball(b, hx, hy, 6.5, 5.5, COON, 0.62);
    ball(b, hx + 4, hy + 2, 3.6, 2.6, COON, 0.95);
    for (let x = -3; x <= 6; x++) for (let y = -1; y <= 1; y++) if (!(y === 1 && x > 3)) b.paint(hx + x, hy + y, COON[0]);
    b.hline(hx - 1, hx + 3, hy - 3, COON[5]);
    b.rect(hx + 6, hy + 1, 2, 2, INK);
    if (mood === 'cross') {
      cross(b, hx + 2, hy, WHITE);
    } else {
      b.set(hx + 1, hy, WHITE);
      b.set(hx + 4, hy, WHITE);
    }
  }

  /** Its tail: striped, and as big as it is. */
  function ringed(b, pts) {
    let k = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (let j = 0; j < n; j++, k++) {
        const dark = Math.floor(k / 3) % 2, r = 2.6 + (k > 3 ? 0.6 : 0);
        ball(b, x0 + ((x1 - x0) * j) / n, y0 + ((y1 - y0) * j) / n, r, r, dark ? [COON[0], COON[1]] : [COON[3], COON[4]], 0.6);
      }
    }
  }

  function paintRaccoon(b, mode, step, arrows) {
    const G = 45, cx = 25;
    const paw = (x, y) => b.hline(x - 1, x + 1, y, COON[0]);
    if (mode === 'dead') {
      ringed(b, [[cx - 8, G - 3], [cx - 16, G - 3], [cx - 20, G - 5]]);
      ball(b, cx, G - 5, 10, 5.5, COON, 0.5);
      ball(b, cx, G - 8, 7, 2.6, COON, 0.9, true);
      for (const [x, d] of [[-6, -2], [-2, 1], [3, -1], [6, 2]]) limb(b, cx + x, G - 9, cx + x + d, G - 15, 2, [COON[0], COON[1], COON[2]]);
      maskedFace(b, cx + 12, G - 6, 'cross');
      return;
    }
    if (mode === 'carry' || mode === 'stand' || mode === 'hurt') {
      // up on its hind legs
      const st = mode === 'carry' ? [2, 0, -2, 0][step] : 0, bob = mode === 'carry' && step % 2 ? 1 : 0, y = G - 11 - bob;
      ringed(b, [[cx - 5, G - 6], [cx - 12, G - 6], [cx - 17, G - 11], [cx - 18, G - 16]]);
      limb(b, cx - 2, G - 5, cx - 2 - st, G - 1 - (st > 0 ? 1 : 0), 3, [COON[0], COON[1], COON[2]]);
      paw(cx - 2 - st, G - (st > 0 ? 1 : 0));
      limb(b, cx + 3, G - 5, cx + 3 + st, G - 1 - (st < 0 ? 1 : 0), 3, [COON[1], COON[2], COON[3]]);
      paw(cx + 3 + st, G - (st < 0 ? 1 : 0));
      ball(b, cx, y, 6.5, 8, COON, 0.5);
      ball(b, cx + 3, y + 1, 3.6, 6, COON, 0.86, true);
      const arm = (x, tx, ty, near) => limb(b, x, y - 4, tx, ty, 2, near ? [COON[0], COON[2], COON[3]] : [COON[0], COON[0], COON[1]]);
      if (mode === 'carry') {
        arm(cx - 4, cx - 7, y - 20, false);
        arm(cx + 5, cx + 11, y - 20, true);
      }
      maskedFace(b, cx + 2, y - 12, mode === 'hurt' ? 'cross' : '');
      if (mode === 'carry') {
        // (yours)
        for (let i = 0; i < Math.max(1, arrows); i++) {
          const ay = y - 21 - i * 2;
          b.hline(cx - 10 + i, cx + 11 + i, ay, C('#c9a06a'));
          b.set(cx + 12 + i, ay, C('#dfe6ee'));
          b.set(cx + 13 + i, ay, C('#a8b2c0'));
          for (const d of [-1, 1]) b.hline(cx - 11 + i, cx - 9 + i, ay + d, C('#e4e8ee'));
        }
      } else {
        arm(cx - 3, cx - 8, mode === 'hurt' ? y - 10 : y + 2, false);
        arm(cx + 4, mode === 'hurt' ? cx + 11 : cx + 8, mode === 'hurt' ? y - 9 : y, true);
      }
      return;
    }
    // on all fours
    const leap = mode === 'leap', ph = (step / 4) * Math.PI * 2, up = leap ? 6 : step % 2;
    ringed(b, leap ? [[cx - 9, G - 14], [cx - 15, G - 17], [cx - 21, G - 18]] : [[cx - 8, G - 10 - up], [cx - 14, G - 13], [cx - 19, G - 17 + up]]);
    const feet = leap ? [[-14, -8], [14, -14], [-11, -7], [17, -13]] : [0, Math.PI, 0.5, Math.PI + 0.5].map((o, i) => [[-6, 5, -4, 7][i] + Math.round(Math.sin(ph + o) * 4), -Math.round(Math.max(0, Math.cos(ph + o)) * 2)]);
    feet.forEach(([x, y], i) => {
      const near = i > 1, hip = [-6, 5, -4, 7][i];
      if (near) return;
      limb(b, cx + hip, G - 8 - up, cx + x, G - 1 + y, 2, [COON[0], COON[0], COON[1]]);
    });
    ball(b, cx - 1, G - 10 - up, 10, 5.8, COON, 0.52);
    for (let x = cx - 8; x < cx + 8; x++) b.paint(x, G - 5 - up, COON[4]);
    feet.forEach(([x, y], i) => {
      if (i < 2) return;
      limb(b, cx + [-6, 5, -4, 7][i], G - 8 - up, cx + x, G - 1 + y, 3, [COON[0], COON[2], COON[3]]);
      paw(cx + x, G + y);
    });
    maskedFace(b, cx + 11, G - 14 - up, '');
  }

  // --- the stump -------------------------------------------------------------------------------

  const RINGS = ['#8a6636', '#b8924e', '#dcbc80', '#f0d8a2'].map(C), GLOW = ['#c86a1a', '#ffb43a', '#ffe88a', '#fffbe0'].map(C);

  /** pose: { mode ('asleep' | 'up' | 'dead'), step (0-3, walking), arms ('rest' | 'raise' | 'slam' | 'wind' | 'sweep' | 'roar'), glow (0-2), hurt } */
  function stump(pose) {
    const mode = pose.mode || 'up', key = mode === 'up' ? [pose.step || 0, pose.arms || 'rest', pose.glow || 0, pose.hurt ? 1 : 0].join(',') : '';
    return frame('stump|' + mode + key, 96, 88, 46, 87, (b) => paintStump(b, mode, pose));
  }

  function paintStump(b, mode, pose) {
    const G = 87, cx = 46, arms = pose.arms || 'rest', up = mode === 'up';
    const lift = up ? 13 : 0, top = G - 34 - lift, half = 15; // (it gets up on its roots)
    const st = pose.step || 0;
    /** A root, or a branch: thick where it starts, twigs on the end. */
    const bough = (pts, w, dark) => {
      for (let i = 0; i < pts.length - 1; i++) limb(b, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], Math.max(2, w - i * 2), dark ? [BARK[0], BARK[1], BARK[2]] : [BARK[1], BARK[3], BARK[4]]);
    };
    const hand = (x, y, dir, dark) => {
      for (const [dx, dy] of [[5, -5], [7, 0], [4, 5]]) limb(b, x, y, x + dx * dir, y + dy, 2, dark ? [BARK[0], BARK[1], BARK[2]] : [BARK[1], BARK[3], BARK[4]]);
      for (const [dx, dy, c] of [[5, -7, 5], [6, -5, 4], [8, -1, 5], [3, -6, 3], [9, 1, 4]]) b.rect(x + dx * dir, y + dy, 2, 2, LEAF[dark ? c - 2 : c]);
    };
    const R = [cx + half - 2, top + 13], Lf = [cx - half + 2, top + 13];
    const ARM = {
      rest: { f: [R, [R[0] + 10, R[1] + 7], [R[0] + 11, R[1] + 18]], b: [Lf, [Lf[0] - 9, Lf[1] + 7], [Lf[0] - 11, Lf[1] + 17]] },
      raise: { f: [R, [R[0] + 10, R[1] - 12], [R[0] + 6, R[1] - 27]], b: [Lf, [Lf[0] - 9, Lf[1] - 12], [Lf[0] - 4, Lf[1] - 27]] },
      slam: { f: [R, [R[0] + 12, R[1] + 10], [R[0] + 17, R[1] + 26]], b: [Lf, [Lf[0] - 11, Lf[1] + 11], [Lf[0] - 15, Lf[1] + 26]] },
      wind: { f: [R, [R[0] + 12, R[1] - 8], [R[0] + 9, R[1] - 24]], b: [Lf, [Lf[0] - 9, Lf[1] + 7], [Lf[0] - 11, Lf[1] + 17]] },
      sweep: { f: [R, [R[0] + 13, R[1] + 5], [R[0] + 27, R[1] + 9]], b: [Lf, [Lf[0] - 10, Lf[1] + 2], [Lf[0] - 17, Lf[1] + 8]] },
      roar: { f: [R, [R[0] + 12, R[1] - 4], [R[0] + 19, R[1] - 15]], b: [Lf, [Lf[0] - 11, Lf[1] - 4], [Lf[0] - 18, Lf[1] - 15]] },
    }[arms];
    if (up) {
      // the far arm, and the roots it walks on
      bough(ARM.b, 6, true);
      hand(ARM.b[2][0], ARM.b[2][1], -1, true);
      const step = [[-3, 3], [0, 0], [3, -3], [0, 0]][st], rise = [[0, 0], [0, 3], [0, 0], [3, 0]][st];
      [[cx - 9, step[0], rise[0], true], [cx + 9, step[1], rise[1], false]].forEach(([x, dx, hi, dark]) => {
        const foot = G - 1 - hi;
        limb(b, x, G - lift - 4, x + dx, foot - 3, 9, dark ? [BARK[0], BARK[1], BARK[2]] : [BARK[1], BARK[2], BARK[4]]);
        for (const o of [-9, -4, 5, 10]) limb(b, x + dx, foot - 4, x + dx + o, foot, 3, dark ? [BARK[0], BARK[1], BARK[1]] : [BARK[0], BARK[2], BARK[3]]);
      });
    } else {
      for (const [o, h] of [[-25, 5], [-19, 8], [-13, 5], [14, 5], [20, 8], [27, 5]]) limb(b, cx + o * 0.45, G - h, cx + o, G - 1, 5, o < 0 ? [BARK[0], BARK[1], BARK[2]] : [BARK[1], BARK[2], BARK[4]]);
    }
    // the trunk of it
    const base = G - lift;
    for (let y = top; y <= base; y++) {
      const hw = half + 5 * Math.exp(-(base - y) / 5) + (FA.noise2(y * 0.2, 1, 5) - 0.5) * 2;
      for (let x = Math.round(cx - hw); x <= Math.round(cx + hw); x++) {
        const u = (x - (cx - hw)) / (hw * 2), ridge = Math.abs(((u * 7 + FA.noise2(x * 0.1, y * 0.05, 3) * 1.6) % 1) - 0.5) * 2;
        const face = y > top + 8 && y < top + 26 && x > cx - 9 && x < cx + 11; // (not on its face)
        const mossy = !face && FA.noise2(x * 0.14, y * 0.12, 9) + (1 - u) * 0.34 + (y - top < 7 ? 0.24 : 0) > 0.86;
        const L = 0.18 + u * 0.56 - ridge * ridge * ridge * 0.34;
        b.set(x, y, mossy ? shadeAt(MOSS, L + 0.16, x, y) : shadeAt(BARK, L, x, y));
      }
    }
    // sawn off flat: its rings
    b.ellipse(cx + 0.5, top, half + 2, 5, BARK[4]);
    b.ellipse(cx + 0.5, top, half, 4, RINGS[2]);
    b.ellipse(cx + 0.5, top, half - 3, 3, RINGS[1]);
    b.ellipse(cx + 0.5, top, half - 6, 2, RINGS[3]);
    b.ellipse(cx + 0.5, top, half - 10, 1, RINGS[1]);
    // the sapling growing out of it, and a toadstool
    const sway = up ? [0, 1, 0, -1][st] : 0;
    b.line(cx - 5, top - 1, cx - 6 + sway, top - 10, LEAF[3]);
    for (const [dx, dy, c] of [[-4, -11, 4], [-3, -12, 5], [-2, -11, 4], [1, -12, 5], [2, -13, 6], [3, -12, 5], [-1, -14, 5], [0, -15, 6]]) b.rect(cx - 6 + dx + sway, top + dy, 2, 2, LEAF[c]);
    b.vline(cx + 10, top - 3, top - 1, C('#f2ead2'));
    b.hline(cx + 8, cx + 12, top - 4, C('#d03a36'));
    b.hline(cx + 9, cx + 11, top - 5, C('#f2705a'));
    b.set(cx + 10, top - 5, WHITE);
    // its face (asleep: you'd never know)
    const fy = top + 14, fx = cx + 1;
    for (const [x, y, w] of [[-1, 3, 3], [-2, 4, 5], [-2, 5, 5], [-1, 6, 3]]) for (let k = 0; k < w; k++) b.set(fx + x + k, fy + y, MOSS[Math.min(MOSS.length - 1, 1 + (y < 5 ? 1 : 0) + (k > 2 ? 1 : 0))]); // a mossy knot of a nose
    if (mode === 'asleep') {
      b.hline(fx - 7, fx - 3, fy, BARK[0]);
      b.hline(fx + 2, fx + 6, fy, BARK[0]);
      b.hline(fx - 3, fx + 2, fy + 9, BARK[0]);
    } else if (mode === 'dead' || pose.hurt) {
      for (const x of [-5, 4]) for (const [dx, dy] of [[-2, -2], [2, -2], [-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1], [-2, 2], [2, 2]]) b.set(fx + x + dx, fy + dy, BARK[0]);
      b.hline(fx - 4, fx + 3, fy + 8, BARK[0]);
      b.hline(fx - 5, fx - 4, fy + 9, BARK[0]);
      b.hline(fx + 3, fx + 4, fy + 9, BARK[0]);
    } else {
      const g = pose.glow || 0;
      for (const [x, s] of [[-5, 1], [4, -1]]) {
        b.ellipse(fx + x + 0.5, fy + 0.5, 4, 3.4, BARK[0]);
        b.ellipse(fx + x + 0.5, fy + 1, 2.4, 2, GLOW[Math.min(3, g + 1)]);
        if (g > 0) b.set(fx + x, fy, GLOW[3]);
        b.line(fx + x - 4 * s, fy - 5, fx + x + 3 * s, fy - 2, BARK[0]); // brows
        b.line(fx + x - 4 * s, fy - 4, fx + x + 3 * s, fy - 1, BARK[1]);
      }
      const open = arms === 'roar' ? 8 : arms === 'raise' || arms === 'wind' ? 4 : 2;
      for (let x = -6; x <= 6; x++) {
        const jag = (x + 12) % 3 === 0 ? 1 : 0;
        for (let y = 0; y < open; y++) if (!(jag && (y === 0 || y === open - 1))) b.set(fx + x, fy + 7 + y, y > 1 && arms === 'roar' && Math.abs(x) < 4 ? GLOW[0] : BARK[0]);
      }
    }
    if (up) {
      bough(ARM.f, 7, false);
      hand(ARM.f[2][0], ARM.f[2][1], 1, false);
    }
  }

  // --- bits ------------------------------------------------------------------------------------

  /** Where a spider sits, up there: a thick bunch of leaves, with a dark hollow in it (the eyes are its own). */
  const lair = () => frame('lair', 52, 40, 26, 18, (b) => {
    FA.clump(b, 26, 15, 22, 15, LEAF.slice(0, 5), new NT.Utils.Random(6), { n: 1.3, lit: -0.06 });
    ball(b, 26, 18, 10, 8, [C('#0a1614'), C('#0f2420'), C('#163229')], 0.3);
    FA.clump(b, 26, 8, 17, 5, LEAF.slice(0, 6), new NT.Utils.Random(9), { n: 1.2 });
    FA.clump(b, 14, 20, 6, 7, LEAF.slice(0, 5), new NT.Utils.Random(12), {});
    FA.clump(b, 38, 20, 6, 8, LEAF.slice(1, 6), new NT.Utils.Random(15), {});
  }, 0)[1].canvas;

  const SILK = ['#9aa6b8', '#d2dae6', '#ffffff'].map(C);
  /** A ball of web, spat (f: 0-1, tumbling). */
  const web = (f) => frame('web' + (f % 2), 10, 10, 5, 5, (b) => {
    ball(b, 5, 5, 3.4, 3.4, SILK, 0.8);
    for (const [x, y] of f % 2 ? [[0, 5], [9, 4], [5, 0], [4, 9]] : [[1, 1], [8, 8], [8, 1], [1, 8]]) b.line(5, 5, x, y, SILK[1]);
  }, 0)[1].canvas;

  /** What's stuck to you, after one of those. */
  const webbed = () => frame('webbed', 32, 36, 16, 35, (b) => {
    const cx = 16, cy = 18, spokes = 8, at = (i, r) => {
      const a = (i / spokes) * Math.PI * 2 + 0.3;
      return [cx + Math.cos(a) * r * 0.86, cy + Math.sin(a) * r];
    };
    for (let i = 0; i < spokes; i++) {
      b.line(cx, cy, ...at(i, [17, 13, 16, 14][i % 4]), SILK[1]);
      for (const r of [5, 10]) b.line(...at(i, r), ...at(i + 1, r), SILK[0]);
    }
    b.rect(cx - 1, cy - 1, 3, 3, SILK[2]);
  }, 0)[1].canvas;

  /** A seed the snapper spits (a big one). */
  const seed = () => frame('seed', 7, 7, 3, 3, (b) => {
    ball(b, 3.5, 3.5, 2.8, 2.4, ['#5a3a1a', '#96682e', '#d8a85a'].map(C), 0.6);
    b.set(4, 2, C('#fff0c0'));
  })[1].canvas;

  /** A pinecone, the size of your head. */
  const cone = () => frame('cone', 15, 19, 7, 18, (b) => {
    for (let y = 1; y < 18; y++) {
      const w = y < 5 ? 2 + y : 7 - (y - 5) * 0.34;
      for (let x = Math.round(7 - w); x <= 7 + w; x++) {
        const p = (x + y) % 5, q = (x - y + 40) % 5; // (scales, like on a pineapple)
        b.set(x, y, C(p === 0 || q === 0 ? '#4e2e1a' : p === 1 && q === 4 ? '#e0ac6a' : x > 8 ? '#b67c42' : '#8a592c'));
      }
    }
    b.vline(7, 0, 1, C('#4f7a3a'));
  })[1].canvas;

  /** A root bursting up out of the ground, h tall (seed: which way it leans). */
  const root = (h, n) => frame('root|' + h + ',' + (n % 3), 15, h + 1, 7, h, (b) => {
    const lean = (n % 3) - 1;
    for (let y = 0; y <= h; y++) {
      const t = y / h, x = 7 + lean * 4 * (1 - t) + Math.sin(t * 5 + n) * 1.3, w = 0.6 + t * 4.4;
      for (let k = -w; k <= w; k++) b.set(x + k, y, shadeAt(y > h - 6 && k < 0 ? MOSS : BARK, 0.5 + k * 0.07, Math.floor(x + k), y));
    }
  }, 0.4)[1].canvas;

  NT.ForestFoesArt = { boar, spider, snapper, raccoon, stump, lair, web, webbed, seed, cone, root };
})(window.NT);
