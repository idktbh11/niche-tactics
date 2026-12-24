/*
 * Sprite helpers: canvases, flipping, and string-template sprites.
 *
 * Template format (one string, rows separated by newlines or '|'):
 *   NT.Sprite.fromTemplate(`
 *     .OO.
 *     OXXO
 *   `, { O: '#1b1420', X: '#ffcc33' })
 */
(function (NT) {
  'use strict';

  function canvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w));
    c.height = Math.max(1, Math.ceil(h));
    return c;
  }

  function context(c) {
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    return ctx;
  }

  /** Parse a template into equal-width rows (indentation is ignored). */
  function rows(str) {
    const lines = str.indexOf('|') >= 0 && str.indexOf('\n') < 0 ? str.split('|') : str.split('\n');
    const out = lines.map((l) => l.trim()).filter((l) => l.length > 0);
    const w = out.reduce((m, l) => Math.max(m, l.length), 0);
    return out.map((l) => l.padEnd(w, '.'));
  }

  /** Map of char -> hex becomes char -> packed int. */
  function intMap(map) {
    const out = {};
    for (const k in map) out[k] = map[k] == null ? null : NT.Color.toInt(map[k]);
    return out;
  }

  function fromTemplate(str, map, opts = {}) {
    const r = rows(str);
    const buf = new NT.PixelBuffer(r[0].length, r.length);
    buf.template(r, intMap(map), 0, 0, !!opts.flip);
    if (opts.outline) buf.outline(NT.Color.toInt(opts.outline));
    return buf.toCanvas();
  }

  function flip(src) {
    const c = canvas(src.width, src.height);
    const ctx = context(c);
    ctx.translate(src.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(src, 0, 0);
    return c;
  }

  /** Solid-color silhouette of a sprite (for shadows / flashes). */
  function silhouette(src, color) {
    const c = canvas(src.width, src.height);
    const ctx = context(c);
    ctx.drawImage(src, 0, 0);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, c.width, c.height);
    return c;
  }

  /** A copy pushed k (0-1) of the way toward a colour (what's see-through stays see-through). No reading pixels back: it's quick. */
  function tinted(src, color, k) {
    const c = canvas(src.width, src.height);
    const ctx = context(c);
    ctx.drawImage(src, 0, 0);
    ctx.globalCompositeOperation = 'source-atop';
    ctx.globalAlpha = k;
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, c.width, c.height);
    return c;
  }

  /** Load an image file. Resolves to null (never rejects) if it's missing. */
  function load(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  /** Rotate by 90 degrees (dir 1 = clockwise, -1 = counter-clockwise). Lossless for pixel art. */
  function rotate90(src, dir = -1) {
    const c = canvas(src.height, src.width);
    const ctx = context(c);
    if (dir > 0) {
      ctx.translate(src.height, 0);
      ctx.rotate(Math.PI / 2);
    } else {
      ctx.translate(0, src.width);
      ctx.rotate(-Math.PI / 2);
    }
    ctx.drawImage(src, 0, 0);
    return c;
  }

  NT.Sprite = { canvas, context, rows, intMap, fromTemplate, flip, silhouette, tinted, load, rotate90 };
})(window.NT);
