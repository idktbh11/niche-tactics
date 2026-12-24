/*
 * The things on the great desert wall: tall, gaunt, wrong. Arms far too long, each ending in three bone
 * claws; legs that bend backwards; no face, just a smooth pod of a head with a slit down it that glows.
 * A ridge of spines along a hunched back. (js/game/play/entities.js has what they do.)
 *
 *   entity(pose)  pose: { step (0-3), arms ('guard' | 'down' | 'wind' | 'slash' | 'leap'), crouch (0-1),
 *                 hurt } -> { 1: { canvas, white, ax, ay }, '-1': ... } (facing right / left)
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer } = NT;
  const C = (h) => Color.toInt(h);

  const BODY = ['#120e18', '#1e1828', '#2c2238', '#3e3050', '#564468', '#76608c'].map(C);
  const BONE = ['#6a6250', '#a8a08a', '#d8d0ba', '#f2ecdc'].map(C);
  const GLOW = [C('#1e6a52'), C('#3ab890'), C('#7cf0c8'), C('#e8fff4')];

  const cache = new Map();
  function frame(key, w, h, ax, ay, paint) {
    let f = cache.get(key);
    if (f) return f;
    const b = new PixelBuffer(w, h);
    paint(b);
    b.outline((c) => Color.darkenInt(c, 0.5));
    const canvas = b.toCanvas();
    const white = NT.Sprite.silhouette(canvas, '#ffffff');
    f = { 1: { canvas, white, ax, ay }, '-1': { canvas: NT.Sprite.flip(canvas), white: NT.Sprite.flip(white), ax: w - 1 - ax, ay } };
    cache.set(key, f);
    return f;
  }

  /** A shaded limb: a thick line, lit along its top. */
  function limb(b, x0, y0, x1, y1, w, cols) {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= steps; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / steps), y = Math.round(y0 + ((y1 - y0) * i) / steps);
      for (let dy = 0; dy < w; dy++) for (let dx = 0; dx < w; dx++) b.set(x + dx - (w >> 1), y + dy - (w >> 1), dy === 0 ? cols[2] : dy === w - 1 ? cols[0] : cols[1]);
    }
  }

  /** Three curved claws off a hand, pointing along (dx, dy). */
  function claws(b, x, y, dx, dy) {
    const len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len, px = -uy, py = ux;
    for (const k of [-1.6, 0, 1.6]) {
      for (let i = 0; i < 6; i++) {
        const bend = (i * i) * 0.08; // curling in at the tips
        const cx = Math.round(x + ux * i + px * (k + bend * Math.sign(k || 1))), cy = Math.round(y + uy * i + py * (k + bend * Math.sign(k || 1)));
        b.set(cx, cy, i < 2 ? BONE[1] : i < 5 ? BONE[2] : BONE[3]);
      }
    }
  }

  /** One of them, in a pose (facing right: its front is the right-hand side). */
  function entity(pose) {
    const key = [pose.step || 0, pose.arms || 'down', Math.round((pose.crouch || 0) * 4), pose.hurt ? 1 : 0].join(',');
    return frame('entity|' + key, 44, 60, 20, 59, (b) => {
      const crouch = pose.crouch || 0, step = pose.step || 0;
      const hipX = 19, hipY = Math.round(36 + crouch * 7);
      // legs that bend backwards: thigh forward-down, shin back, a long foot forward
      const swing = [[3, -2], [1, 0], [-2, 2], [0, 0]][step];
      const legs = [[-1 + swing[1], BODY.slice(0, 3)], [1 + swing[0], BODY.slice(1, 4)]];
      for (const [s, cols] of legs) {
        const kx = hipX + 5 + s, ky = hipY + 7 - Math.round(crouch * 3);
        const ax = hipX - 1 + s, ay = 52 + Math.round(crouch * 2);
        limb(b, hipX, hipY, kx, ky, 3, cols);
        limb(b, kx, ky, ax, ay, 2, cols);
        limb(b, ax, ay, ax + 5, 58, 2, cols);
        b.set(ax + 6, 58, BONE[1]);
      }
      // the body: hunched forward, thin, a ridge of spines down its back
      const shX = Math.round(25 - crouch * 1), shY = Math.round(19 + crouch * 6);
      b.poly([[hipX - 3, hipY + 1], [hipX + 3, hipY + 1], [shX + 3, shY + 2], [shX - 3, shY - 2]], BODY[2]);
      b.line(hipX + 2, hipY, shX + 3, shY + 2, BODY[4]);
      b.line(hipX - 3, hipY, shX - 3, shY - 2, BODY[1]);
      for (let i = 0; i < 5; i++) {
        const t = i / 5, x = Math.round(hipX - 3 + (shX - 3 - hipX + 3) * t), y = Math.round(hipY + (shY - 2 - hipY) * t);
        b.line(x, y, x - 3, y - 2, BODY[3]);
        b.set(x - 3, y - 2, BONE[1]);
      }
      // the head: a smooth pod on a thin neck, tipped forward, a slit down the front of it glowing
      const hx = shX + 6, hy = shY - 8;
      limb(b, shX + 1, shY, hx - 1, hy + 4, 2, BODY.slice(1, 4));
      for (let a = 0; a < 360; a += 6) {
        // an ellipse tipped 35 degrees forward
        const r = (a * Math.PI) / 180, ex = Math.cos(r) * 4.2, ey = Math.sin(r) * 8;
        const rx = ex * 0.82 + ey * 0.57, ry = -ex * 0.57 + ey * 0.82;
        b.set(Math.round(hx + rx), Math.round(hy + ry), BODY[3]);
      }
      for (let y = hy - 9; y <= hy + 9; y++) {
        let l = -1, r = -1;
        for (let x = hx - 9; x <= hx + 9; x++) if (b.get(x, y) === BODY[3]) { if (l < 0) l = x; r = x; }
        if (l >= 0) for (let x = l; x <= r; x++) b.set(x, y, x < (l + r) / 2 ? BODY[3] : BODY[4]);
      }
      b.line(hx - 2, hy - 6, hx + 1, hy - 7, BODY[5]); // its sheen
      const slit = pose.hurt ? GLOW[3] : GLOW[2];
      b.line(hx + 3, hy - 4, hx + 5, hy + 4, slit);
      b.set(hx + 4, hy, GLOW[3]);
      b.line(hx + 2, hy - 3, hx + 4, hy + 5, GLOW[1]);
      // the arms: far too long, claws on the end
      const arms = pose.arms || 'down';
      const shoulder = [shX + 1, shY + 1];
      const pairs = {
        // crossed up in front of it, claws spread: a shield
        guard: [[[shX + 7, shY - 2], [shX + 10, shY - 12], [1, -3]], [[shX + 9, shY + 3], [shX + 14, shY - 8], [1, -4]]],
        // hanging, claws by its knees
        down: [[[shX + 2, shY + 10], [shX + 4, shY + 22], [1, 4]], [[shX - 2, shY + 10], [shX, shY + 22], [0, 4]]],
        // one arm drawn right back over its head, the other out in front
        wind: [[[shX - 2, shY - 10], [shX - 9, shY - 16], [-3, -2]], [[shX + 8, shY + 4], [shX + 14, shY + 2], [3, 1]]],
        // swept down and through in front
        slash: [[[shX + 10, shY + 2], [shX + 19, shY + 8], [3, 2]], [[shX - 3, shY + 8], [shX - 8, shY + 14], [-2, 3]]],
        // flung back as it springs
        leap: [[[shX - 6, shY + 2], [shX - 14, shY + 4], [-3, 1]], [[shX - 4, shY + 6], [shX - 12, shY + 10], [-3, 2]]],
      }[arms] || [];
      pairs.forEach(([elbow, hand, dir], i) => {
        const cols = i ? BODY.slice(0, 3) : BODY.slice(2, 5);
        limb(b, shoulder[0] - i, shoulder[1], elbow[0], elbow[1], 2, cols);
        limb(b, elbow[0], elbow[1], hand[0], hand[1], 2, cols);
        claws(b, hand[0], hand[1], dir[0], dir[1]);
      });
    });
  }

  NT.EntityArt = { entity, GLOW };
})(window.NT);
