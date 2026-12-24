/*
 * Toasts: small notification plates that slide up from the bottom of the
 * screen (keybind swaps, jokes, music info...).
 */
(function (NT) {
  'use strict';

  const { Ease, clamp } = NT.Utils;
  const K = NT.UITheme.COLORS;

  class Toasts {
    constructor() {
      this.items = [];
      this.bottom = NT.Config.height - 26;
    }

    show(text, { duration = 2.8, color = K.text, icon = null } = {}) {
      // Don't stack the exact same message.
      const same = this.items.find((t) => t.text === text && t.time < t.duration - 0.4);
      if (same) {
        same.time = Math.min(same.time, 0.3);
        return same;
      }
      const lines = NT.Fonts.small.wrap(text, 260);
      const w = Math.max(...lines.map((l) => NT.Fonts.small.measureLine(l))) + 16 + (icon ? 10 : 0);
      const toast = { text, lines, w, h: lines.length * 10 + 8, time: 0, duration, color, icon };
      // one message at a time: older toasts bow out quickly
      for (const t of this.items) t.duration = Math.min(t.duration, t.time + 0.25);
      this.items.push(toast);
      if (this.items.length > 3) this.items.shift();
      return toast;
    }

    clear() {
      this.items.length = 0;
    }

    update(dt) {
      for (const t of this.items) t.time += dt;
      if (this.items.some((t) => t.time >= t.duration)) this.items = this.items.filter((t) => t.time < t.duration);
    }

    render(ctx) {
      let y = this.bottom;
      for (let i = this.items.length - 1; i >= 0; i--) {
        const t = this.items[i];
        const inT = clamp(t.time / 0.25, 0, 1);
        const outT = clamp((t.duration - t.time) / 0.25, 0, 1);
        const k = Math.min(Ease.outBack(inT), Ease.outCubic(outT));
        const ty = Math.round(y - t.h + (1 - k) * 18);
        const tx = Math.round(NT.Config.width / 2 - t.w / 2);
        ctx.save();
        ctx.globalAlpha = clamp(Math.min(inT * 2, outT * 2), 0, 1);
        NT.UITheme.frame(ctx, tx, ty, t.w, t.h, K.panel, { outline: K.ink, light: K.panelEdge, shade: K.panelDark });
        ctx.fillStyle = K.gold;
        ctx.fillRect(tx + 1, ty + 1, 2, t.h - 2);
        let x = tx + 8;
        if (t.icon) {
          NT.Fonts.small.draw(ctx, t.icon, x, ty + 4, { color: K.gold });
          x += 10;
        }
        t.lines.forEach((line, li) => NT.Fonts.small.draw(ctx, line, x, ty + 4 + li * 10, { color: t.color }));
        ctx.restore();
        y = ty - 4;
      }
    }
  }

  NT.Toasts = Toasts;
})(window.NT);
