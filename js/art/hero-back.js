/*
 * The player (or anyone on the same rig) seen from behind, facing into the picture: up a wall, at a door. The rig
 * (js/art/hero-rig.js) draws a pose this way when its spec says back: true; the same build, the same colours and the
 * same outline as the side view (js/art/characters.js), so the two cut together.
 *
 *   what's there   the back of the head, or the hair down it - long hair hangs over the shoulders - and
 *                  whatever's on it (a hard hat, a hood); the shoulders square on, the back (a crease down it, the
 *                  shoulder blades), the belt; the hem of a tunic or a dress; both arms, both legs, the heels of the
 *                  shoes; a strap round the head for a mask; the claws on both hands (spec claws: true)
 *   the numbers    the pose spec's, read left and right instead of near and far: af is the arm on the right of the
 *                  picture (elbow, hand from (cx, shoulderY)), ab the one on the left; lf the right leg (knee from
 *                  (cx, kneeY), foot from (cx, groundY - 1)), lb the left. b: [ux, uy, lean (the head and shoulders
 *                  over to one side), headDx, headDy]
 *
 * NT.HeroBack.compose(app, pal, pose, frame) -> a PixelBuffer, as NT.Characters.compose.
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer } = NT;
  const C = (h) => Color.toInt(h);
  const R = (str) => NT.Sprite.rows(str);

  // the back of the head, 11 wide (round over the top, in to the nape; light from up on the right)
  const HEAD = R(`
    ...sSSSs...
    .sSSSSSLSS.
    sSSSSSSSLSS
    sSSSSSSSSLS
    sSSSSSSSSSS
    sSSSSSSSSSS
    sSSSSSSSSSS
    .sSSSSSSSs.
    .sSSSSSSSs.
    ..sSSSSSs..
    ...sssss...
  `);
  // hair from behind: long (down over the shoulders), and anything shorter (cut off at the nape)
  const LONG = R(`
    ....hHHHHh...
    ..hHHHJJHHh..
    .hHHHJJJHHHh.
    .hHHJJHHHHHHh
    hHHHHHHHhHHHh
    hHHhHHHHhHHHh
    hHHhHHHHHhHHh
    hHHhHHHHHhHHh
    hHHHhHHHHhHHh
    hHHHhHHHHHhHh
    hHHHhHHHHHhHh
    .hHHhHHHHHhh.
    .hHHHhHHHHhh.
    .hHHHhHHHHHh.
    ..hHHhHHhHh..
    ...hh.hh.h...
  `);
  const SHORT = R(`
    ....hHHHHh...
    ...hHHJJHHh..
    ..hHHJJHHHHh.
    .hHHHJHHHHHHh
    .hHHHHHHHHHHh
    .hHHHHHHHHHHh
    .hHHHHHHHHHHh
    .hHhHHhHHhHHh
    ..h.hh.hh.h..
  `);
  const LONG_STYLES = new Set(['long', 'flowing', 'braid', 'ponytail', 'tail']);
  const BALD = new Set(['none', 'bald']);
  // (a hat that covers the whole head: from behind it's all hat)
  const HOODS = new Set(['hood', 'coatHood', 'helmet', 'elfHelm']);
  const STRAP = C('#2e2630');
  const CLAWS = { k: C('#e8eef4'), K: C('#8a96a4'), S: C('#5a3a2a'), s: C('#3e2618') };
  const CLAW_ROWS = R(`
    k.k.k
    K.K.K
    KKKKK
    sSSSs
  `);

  function compose(app, pal, pose, frame) {
    const b = NT.Characters.BUILDS[app.build] || NT.Characters.BUILDS.normal;
    const gx = frame ? frame.gx : 0, gy = frame ? frame.gy : 0;
    const buf = new PixelBuffer(frame ? frame.w : NT.Characters.CELL_W, frame ? frame.h : NT.Characters.CELL_H);
    const ox = pose.ux + gx, oy = pose.uy + gy, lean = Math.round(pose.lean || 0);
    const cx = b.cx + ox, slim = b.torsoW <= 6 ? 1 : 0, wide = b.torsoW >= 8 ? 1 : 0;
    const top = b.shoulderY + oy, hip = b.hipY + oy;
    const S = pal.skin, T = pal.top, T2 = pal.top2, B = pal.bottom, Sh = pal.shoes;
    const at = (pt) => [pt[0] + ox, pt[1] + oy];
    const style = app.topStyle || 'shirt';

    // legs (and the heels of the shoes)
    const leg = (hx, l, cols) => {
      const knee = [l.knee[0] + gx, l.knee[1] + gy]; // (knees and feet go by the ground, as in the side view)
      const foot = [l.ankle[0] + gx, l.ankle[1] + gy];
      buf.limb(hx, hip, knee[0], knee[1], b.legW, cols);
      buf.limb(knee[0], knee[1], foot[0], foot[1], b.legW, cols);
      const half = Math.floor((b.legW - 1) / 2);
      buf.rect(foot[0] - half, foot[1] - 1, b.legW, 2, Sh[1]);
      buf.rect(foot[0] - half, foot[1] + 1, b.legW, 1, Sh[0]);
      buf.set(foot[0] - half + b.legW - 1, foot[1] - 1, Sh[2] || Sh[1]);
    };
    leg(cx - 2, pose.legs.back, [B[0], B[1], B[1]]);
    leg(cx + 2, pose.legs.front, [B[1], B[2], B[2]]);

    // arms (from the outside of the shoulders)
    const sx = 5 - slim + wide;
    const arm = (side, a, light) => {
      const sh = [cx + side * sx + lean, top + 1], el = at(a.elbow), hd = at(a.hand);
      el[0] += lean;
      hd[0] += lean;
      const sleeve = light ? [T[2], T[3]] : [T[1], T[2]], skin = light ? [S[1], S[2]] : [S[0], S[1]];
      buf.limb(sh[0], sh[1], el[0], el[1], 2, sleeve);
      if (app.wraps) {
        const w = app.wraps.map(C);
        buf.limb(el[0], el[1], hd[0], hd[1], 2, [w[1], w[2]]);
        buf.rect(hd[0], hd[1], 2, 2, w[1]);
        buf.set(hd[0] + 1, hd[1], w[2]);
      } else {
        buf.limb(el[0], el[1], hd[0], hd[1], 2, app.shortSleeves ? skin : sleeve);
        buf.rect(hd[0], hd[1], 2, 2, skin[1]);
        buf.set(hd[0], hd[1] + 1, skin[0]);
      }
      if (pose.claws) buf.template(CLAW_ROWS, CLAWS, hd[0] - 1, hd[1] - 4);
    };
    arm(-1, pose.arms.back, false);
    arm(1, pose.arms.front, true);

    // the back: shoulders square, in to the waist, out a little at the hips
    const halfAt = (row, rows) => {
      if (row === 0) return 3 - slim + wide;
      if (row < 5) return 5 - slim + wide;
      if (row < rows - 2) return 4 - slim + wide;
      return 4 - slim + wide;
    };
    const rows = hip - top;
    for (let y = top; y < hip; y++) {
      const row = y - top, hw = halfAt(row, rows), sh = lean ? Math.round((lean * (hip - y)) / Math.max(1, rows)) : 0;
      for (let x = cx - hw; x <= cx + hw; x++) {
        let c = T[2];
        if (x === cx - hw) c = T[1];
        else if (x === cx + hw && row > 0) c = T[3];
        if (row === 0 && x > cx) c = T[3];
        if (style === 'jumpsuit' && row === 0 && Math.abs(x - cx) <= 1) c = T2[2]; // (its collar)
        if (style === 'vest' && Math.abs(x - cx) >= hw - 1) c = T2[2];
        if (style === 'elfPlate' && (row === 0 || x === cx)) c = T[3];
        buf.set(x + sh, y, c);
      }
      // a crease down the middle, the shoulder blades
      if (row >= 2 && row <= rows - 3 && !app.plain) buf.set(cx + sh, y, T[1]);
      if (row === 3) {
        buf.set(cx - 3 + sh, y, T[1]);
        buf.set(cx + 3 + sh, y, T[1]);
      }
      if (app.plain && row >= 3 && row <= 5) buf.set(cx + sh, y, T[1]);
    }
    // the hem of something longer than a shirt, over the legs
    const hem = style === 'tunic' ? 3 : style === 'longTunic' ? 6 : style === 'dress' || style === 'robe' ? b.groundY - b.hipY - 3 : 0;
    for (let k = 0; k < hem; k++) {
      const y = hip + k, hw = 4 - slim + wide + Math.floor(k / 3);
      for (let x = cx - hw; x <= cx + hw; x++) buf.set(x, y, x === cx - hw ? T[1] : x === cx + hw ? T[3] : k === hem - 1 ? T[1] : T[2]);
    }
    // the belt
    if (style !== 'robe' && style !== 'dress' && style !== 'kosode' && !app.plain) {
      const hw = halfAt(rows - 1, rows);
      buf.hline(cx - hw, cx + hw, hip - 1, pal.belt);
    }

    // the neck, the head, the hair, a hat
    buf.rect(cx - 1 + lean, top - 1, 3, 1, S[1]);
    const hx = cx - 5 + lean + pose.headDx, hy = b.headY + oy + pose.headDy;
    const hood = app.hat && HOODS.has(app.hat) && !(NT.Characters.HATS[app.hat] && NT.Characters.HATS[app.hat].open);
    const hm = { S: S[2], s: S[1], L: S[3] };
    const hair = { H: pal.hair[1], h: pal.hair[0], J: pal.hair[2] };
    buf.template(HEAD, hm, hx, hy);
    if (app.elf) {
      // (pointed, out through the hair)
      buf.set(hx - 2, hy + 4, S[1]);
      buf.set(hx + 12, hy + 4, S[2]);
    }
    if (!hood && !BALD.has(app.hairStyle)) buf.template(LONG_STYLES.has(app.hairStyle) ? LONG : SHORT, hair, hx - 1, hy - 1);
    if (app.mask) buf.hline(hx, hx + 10, hy + 5, STRAP);
    if (hood) {
      // all hood: round the back of the head and down onto the shoulders
      const H = pal.hat;
      buf.ellipse(hx + 5.5, hy + 5, 6.5, 6.6, H[1]);
      buf.rect(hx + 1, hy + 9, 10, 3, H[1]);
      for (let y = hy - 1; y < hy + 12; y++) buf.set(hx + 10 - Math.max(0, Math.round((hy + 2 - y) / 2)), y, H[2]);
      buf.hline(hx + 1, hx + 10, hy + 11, pal.hatBand);
    } else if (app.hat && NT.Characters.HATS[app.hat]) {
      const def = NT.Characters.HATS[app.hat];
      buf.template(def.rows, { A: pal.hat[1], a: pal.hat[0], Z: pal.hat[2], G: pal.hatBand }, hx + def.dx, hy + def.dy);
    }

    if (frame && frame.shape) frame.shape(buf);
    buf.outline((n) => Color.darkenInt(n, 0.3));
    return buf;
  }

  NT.HeroBack = { compose };
})(window.NT);
