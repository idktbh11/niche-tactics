/*
 * Shockwaves: expanding pixel rings (plus an optional screen flash) for big
 * impacts. Drawn on the low-res layers one span per row, faded with ordered
 * dithering, so they stay on the pixel grid and never go blurry.
 */
(function (NT) {
  'use strict';

  const { Ease } = NT.Utils;

  const DEFAULTS = { x: 0, y: 0, color: '#ffffff', radius: 8, maxRadius: 400, thickness: 10, duration: 0.8, delay: 0, flash: 0 };

  /** Fill a ring (annulus) with the current fillStyle. */
  function ring(ctx, cx, cy, outer, thickness) {
    const inner = Math.max(0, outer - thickness);
    const y0 = Math.max(0, Math.floor(cy - outer));
    const y1 = Math.min(NT.Config.height - 1, Math.ceil(cy + outer));
    for (let y = y0; y <= y1; y++) {
      const dy = y + 0.5 - cy;
      if (Math.abs(dy) >= outer) continue;
      const xo = Math.sqrt(outer * outer - dy * dy);
      const xi = Math.abs(dy) < inner ? Math.sqrt(inner * inner - dy * dy) : 0;
      const l0 = Math.round(cx - xo), r1 = Math.round(cx + xo);
      if (xi <= 0) {
        ctx.fillRect(l0, y, r1 - l0, 1);
        continue;
      }
      const l1 = Math.round(cx - xi), r0 = Math.round(cx + xi);
      if (l1 > l0) ctx.fillRect(l0, y, l1 - l0, 1);
      if (r1 > r0) ctx.fillRect(r0, y, r1 - r0, 1);
    }
  }

  class Shockwaves {
    constructor() {
      this.list = [];
    }

    /** opts: { x, y, color, radius, maxRadius, thickness, duration, delay, flash (0..1) } */
    spawn(opts) {
      this.list.push(Object.assign({}, DEFAULTS, opts, { time: 0 }));
    }

    clear() {
      this.list.length = 0;
    }

    update(dt) {
      for (const w of this.list) w.time += dt;
      if (this.list.some((w) => w.time >= w.delay + w.duration)) this.list = this.list.filter((w) => w.time < w.delay + w.duration);
    }

    render(ctx, ox = 0, oy = 0) {
      ctx.save();
      for (const w of this.list) {
        const t = (w.time - w.delay) / w.duration;
        if (t < 0) continue;
        if (w.flash > 0 && t < 0.2) NT.Transitions.ditherFade(ctx, w.flash * (1 - t / 0.2), w.color);
        const style = NT.Transitions.ditherStyle(ctx, 1 - Ease.inQuad(t), w.color);
        if (!style) continue;
        ctx.fillStyle = style;
        const r = w.radius + (w.maxRadius - w.radius) * Ease.outCubic(t);
        ring(ctx, w.x + ox, w.y + oy, r, Math.max(1, Math.round(w.thickness * (1 - t * 0.8))));
      }
      ctx.restore();
    }
  }

  NT.Shockwaves = Shockwaves;
})(window.NT);
