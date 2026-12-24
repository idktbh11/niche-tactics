/*
 * Screen transitions that respect the pixel grid.
 *
 * ditherFade(ctx, amount, color): ordered-dither fade (0 = clear, 1 = solid).
 * Uses 17 pre-built 4x4 Bayer patterns, so a full-screen fade is a single
 * fillRect instead of thousands of pixels.
 * ditherStyle(ctx, amount, color): the same patterns as a fillStyle, for
 * fading any shape (null when fully transparent).
 */
(function (NT) {
  'use strict';

  const patterns = new Map();

  function pattern(ctx, level, color) {
    const key = level + color;
    let p = patterns.get(key);
    if (!p) {
      const c = NT.Sprite.canvas(4, 4);
      const pctx = c.getContext('2d');
      pctx.fillStyle = color;
      for (let y = 0; y < 4; y++) {
        for (let x = 0; x < 4; x++) if (NT.PixelBuffer.bayer(x, y) < level / 16) pctx.fillRect(x, y, 1, 1);
      }
      p = ctx.createPattern(c, 'repeat');
      patterns.set(key, p);
    }
    return p;
  }

  function ditherStyle(ctx, amount, color) {
    const level = Math.round(Math.max(0, Math.min(1, amount)) * 16);
    if (level <= 0) return null;
    return level >= 16 ? color : pattern(ctx, level, color);
  }

  function ditherFade(ctx, amount, color = '#000000', x = 0, y = 0, w = NT.Config.width, h = NT.Config.height) {
    const style = ditherStyle(ctx, amount, color);
    if (!style) return;
    ctx.save();
    ctx.fillStyle = style;
    ctx.fillRect(x, y, w, h);
    ctx.restore();
  }

  NT.Transitions = { ditherFade, ditherStyle };
})(window.NT);
