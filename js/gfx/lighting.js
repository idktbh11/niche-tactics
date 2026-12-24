/*
 * Pixel-art lighting.
 *
 * Glows are pre-rendered radial falloffs quantized into a few bands with
 * ordered dithering between them (so light reads as pixel art instead of a
 * smooth gradient). A LightLayer starts from an ambient color, adds glows,
 * then multiplies over the scene.
 */
(function (NT) {
  'use strict';

  const glowCache = new Map();

  /**
   * @param {number} radius
   * @param {string} color  hex
   * @param {number} bands  number of quantized steps
   * @param {number} power  falloff curve (higher = tighter core)
   */
  function glow(radius, color, bands = 5, power = 1.4) {
    const key = radius + color + bands + power;
    if (glowCache.has(key)) return glowCache.get(key);
    const size = radius * 2;
    const buf = new NT.PixelBuffer(size, size);
    const { r, g, b } = NT.Color.hexToRgb(color);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = x + 0.5 - radius, dy = y + 0.5 - radius;
        const d = Math.sqrt(dx * dx + dy * dy) / radius;
        if (d >= 1) continue;
        const t = Math.pow(1 - d, power) * bands;
        let level = Math.floor(t);
        if (t - level > NT.PixelBuffer.bayer(x, y)) level++;
        const k = Math.min(1, level / bands);
        if (k <= 0) continue;
        const c = ((255 << 24) | (Math.round(b * k) << 16) | (Math.round(g * k) << 8) | Math.round(r * k)) >>> 0;
        buf.set(x, y, c);
      }
    }
    const canvas = buf.toCanvas();
    glowCache.set(key, canvas);
    return canvas;
  }

  class LightLayer {
    constructor(w, h) {
      this.w = w;
      this.h = h;
      this.canvas = NT.Sprite.canvas(w, h);
      this.ctx = this.canvas.getContext('2d');
      this.ctx.imageSmoothingEnabled = false;
    }

    begin(ambient) {
      const ctx = this.ctx;
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.fillStyle = ambient;
      ctx.fillRect(0, 0, this.w, this.h);
      ctx.globalCompositeOperation = 'lighter';
    }

    add(glowCanvas, x, y, intensity = 1) {
      if (intensity <= 0) return;
      this.ctx.globalAlpha = Math.min(1, intensity);
      this.ctx.drawImage(glowCanvas, Math.round(x - glowCanvas.width / 2), Math.round(y - glowCanvas.height / 2));
    }

    /** Multiply the light map over the target. */
    apply(target, x = 0, y = 0) {
      this.ctx.globalAlpha = 1;
      this.ctx.globalCompositeOperation = 'source-over';
      target.save();
      target.globalCompositeOperation = 'multiply';
      target.drawImage(this.canvas, x, y);
      target.restore();
    }
  }

  /** Additive bloom sprite drawn straight onto the scene. */
  function bloom(ctx, glowCanvas, x, y, alpha) {
    if (alpha <= 0) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.drawImage(glowCanvas, Math.round(x - glowCanvas.width / 2), Math.round(y - glowCanvas.height / 2));
    ctx.restore();
  }

  NT.Lighting = { glow, bloom, LightLayer };
})(window.NT);
