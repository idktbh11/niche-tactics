/*
 * Impact frames: for an instant everything's stark black and white - lines bursting out from the hit, whoever's in it
 * as flat shapes - and then the same, flipped. A few frames of it, with everything held still, and it lands twice as hard.
 *
 *   NT.Impact.draw(ctx, x, y, { flip, shapes })
 *     x, y     where the hit is, on the screen
 *     flip     white for black (half of its few frames are)
 *     shapes   [{ draw: (ctx) => ..., hot }]: each drawn however it draws itself, and flattened to one colour:
 *              the lines' (paper), or red (hot)
 *
 * It's how you die (js/game/play/death.js), and what the black soul's beam goes off with in the forest
 * (js/game/play/forest-soul.js). The desert's and the frostlands' have one each of their own, from before this was here:
 * js/game/states/roof-state.js, js/game/play/frost-soul.js.
 */
(function (NT) {
  'use strict';

  const W = NT.Config.width, H = NT.Config.height;
  const INK = '#060406', PAPER = '#f6f0ea', HOT = ['#c40c18', '#ff2a2a'];
  const LINES = 44, FAR = 900;

  let scratch = null;

  /** Everything `draw` draws, as one flat colour, onto ctx. */
  function flat(ctx, draw, color) {
    if (!scratch) scratch = NT.Sprite.context(NT.Sprite.canvas(W, H));
    const s = scratch;
    s.clearRect(0, 0, W, H);
    s.save();
    draw(s);
    s.restore();
    s.save();
    s.globalCompositeOperation = 'source-in';
    s.fillStyle = color;
    s.fillRect(0, 0, W, H);
    s.restore();
    ctx.drawImage(s.canvas, 0, 0);
  }

  function draw(ctx, x, y, { flip = false, shapes = [] } = {}) {
    const ink = flip ? PAPER : INK, paper = flip ? INK : PAPER, hot = HOT[flip ? 1 : 0];
    ctx.save();
    ctx.fillStyle = ink;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = paper;
    ctx.beginPath();
    for (let i = 0; i < LINES; i++) {
      const a = (i / LINES) * Math.PI * 2 + Math.sin(i * 12.9) * 0.05, w = 0.006 + ((i * 7) % 5) * 0.003, r = 26 + ((i * 13) % 4) * 9;
      ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      ctx.lineTo(x + Math.cos(a - w) * FAR, y + Math.sin(a - w) * FAR);
      ctx.lineTo(x + Math.cos(a + w) * FAR, y + Math.sin(a + w) * FAR);
      ctx.closePath();
    }
    ctx.fill();
    ctx.restore();
    for (const s of shapes) flat(ctx, s.draw, s.hot ? hot : paper);
  }

  NT.Impact = { draw };
})(window.NT);
