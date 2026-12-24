/*
 * PixelBuffer: a tiny raster editor used to build sprites and scene layers
 * pixel by pixel (lines, ellipses, dithering, templates, auto-outlines), then
 * convert them to canvases once. Colors are packed ints from NT.Color.toInt.
 */
(function (NT) {
  'use strict';

  // 4x4 ordered-dither (Bayer) thresholds in (0, 1).
  const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
  const bayer = (x, y) => BAYER4[((y & 3) << 2) | (x & 3)];

  class PixelBuffer {
    constructor(w, h) {
      this.w = w;
      this.h = h;
      this.data = new Uint32Array(w * h);
    }

    clear() {
      this.data.fill(0);
      return this;
    }

    get(x, y) {
      if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0;
      return this.data[y * this.w + x];
    }

    set(x, y, c) {
      x = Math.floor(x);
      y = Math.floor(y);
      if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
      this.data[y * this.w + x] = c;
    }

    /** Only paint where something already exists (for shading passes). */
    paint(x, y, c) {
      x = Math.floor(x);
      y = Math.floor(y);
      if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
      const i = y * this.w + x;
      if (this.data[i] !== 0) this.data[i] = c;
    }

    rect(x, y, w, h, c) {
      const x0 = Math.max(0, Math.floor(x)), y0 = Math.max(0, Math.floor(y));
      const x1 = Math.min(this.w, Math.floor(x + w)), y1 = Math.min(this.h, Math.floor(y + h));
      for (let yy = y0; yy < y1; yy++) {
        const row = yy * this.w;
        for (let xx = x0; xx < x1; xx++) this.data[row + xx] = c;
      }
      return this;
    }

    hline(x0, x1, y, c) {
      if (x1 < x0) [x0, x1] = [x1, x0];
      return this.rect(x0, y, x1 - x0 + 1, 1, c);
    }

    vline(x, y0, y1, c) {
      if (y1 < y0) [y0, y1] = [y1, y0];
      return this.rect(x, y0, 1, y1 - y0 + 1, c);
    }

    /** Bresenham line. */
    line(x0, y0, x1, y1, c) {
      x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
      const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
      const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
      let err = dx + dy;
      for (;;) {
        this.set(x0, y0, c);
        if (x0 === x1 && y0 === y1) break;
        const e2 = 2 * err;
        if (e2 >= dy) { err += dy; x0 += sx; }
        if (e2 <= dx) { err += dx; y0 += sy; }
      }
      return this;
    }

    /**
     * Thick limb from (x0,y0) to (x1,y1). Sweeps along the major axis and
     * fills a perpendicular run of `width` pixels, which gives clean pixel
     * limbs without gaps. `colors` may be an array (one color per run index)
     * to bake simple cylindrical shading.
     */
    limb(x0, y0, x1, y1, width, colors) {
      const cols = Array.isArray(colors) ? colors : null;
      const dx = x1 - x0, dy = y1 - y0;
      const steps = Math.max(Math.abs(dx), Math.abs(dy));
      const vertical = Math.abs(dy) >= Math.abs(dx);
      const half = Math.floor((width - 1) / 2);
      for (let i = 0; i <= steps; i++) {
        const t = steps === 0 ? 0 : i / steps;
        const px = Math.round(x0 + dx * t), py = Math.round(y0 + dy * t);
        for (let k = 0; k < width; k++) {
          const c = cols ? cols[Math.min(k, cols.length - 1)] : colors;
          if (vertical) this.set(px - half + k, py, c);
          else this.set(px, py - half + k, c);
        }
      }
      return this;
    }

    /** Filled ellipse with pixel-center sampling (crisp, symmetric). */
    ellipse(cx, cy, rx, ry, c) {
      for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
        for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
          const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
          if (nx * nx + ny * ny <= 1) this.set(x, y, c);
        }
      }
      return this;
    }

    /** Filled polygon (even-odd scanline). points = [[x,y], ...] */
    poly(points, c) {
      let minY = Infinity, maxY = -Infinity;
      for (const p of points) { minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); }
      for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
        const sy = y + 0.5;
        const xs = [];
        for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
          const [xi, yi] = points[i], [xj, yj] = points[j];
          if ((yi > sy) !== (yj > sy)) xs.push(xi + ((sy - yi) / (yj - yi)) * (xj - xi));
        }
        xs.sort((a, b) => a - b);
        for (let k = 0; k + 1 < xs.length; k += 2) {
          const xa = Math.round(xs[k]), xb = Math.round(xs[k + 1]) - 1;
          if (xb >= xa) this.hline(xa, xb, y, c);
        }
      }
      return this;
    }

    /** Ordered dither: paints `c` where the Bayer threshold is below `level`. */
    dither(x, y, w, h, c, level, onlyFilled = false) {
      for (let yy = Math.floor(y); yy < y + h; yy++) {
        for (let xx = Math.floor(x); xx < x + w; xx++) {
          if (bayer(xx, yy) < level) {
            if (onlyFilled) this.paint(xx, yy, c);
            else this.set(xx, yy, c);
          }
        }
      }
      return this;
    }

    /**
     * Vertical gradient through `colors` (packed ints), dithered between
     * bands so it reads as pixel art rather than a smooth CSS gradient.
     * `stops` (optional) gives each color's position in [0, 1].
     */
    gradientV(x, y, w, h, colors, stops) {
      const n = colors.length;
      const pos = stops || colors.map((_, i) => i / (n - 1));
      for (let yy = 0; yy < h; yy++) {
        const t = h === 1 ? 0 : yy / (h - 1);
        let k = 0;
        while (k < n - 2 && t > pos[k + 1]) k++;
        const local = (t - pos[k]) / Math.max(1e-6, pos[k + 1] - pos[k]);
        for (let xx = 0; xx < w; xx++) {
          const c = bayer(x + xx, y + yy) < local ? colors[k + 1] : colors[k];
          this.set(x + xx, y + yy, c);
        }
      }
      return this;
    }

    /**
     * Draw a string template. rows: array of equal-length strings; map: char
     * -> packed color. Unmapped characters (and '.') are transparent.
     */
    template(rows, map, dx = 0, dy = 0, flip = false) {
      const h = rows.length;
      for (let y = 0; y < h; y++) {
        const row = rows[y];
        const w = row.length;
        for (let x = 0; x < w; x++) {
          const ch = row.charAt(x);
          if (ch === '.' || ch === ' ') continue;
          const c = map[ch];
          if (c === undefined || c === null) continue;
          this.set(dx + (flip ? w - 1 - x : x), dy + y, c);
        }
      }
      return this;
    }

    /** Copy non-transparent pixels from another buffer. */
    blit(src, dx, dy, flip = false) {
      for (let y = 0; y < src.h; y++) {
        for (let x = 0; x < src.w; x++) {
          const c = src.data[y * src.w + x];
          if (c !== 0) this.set(dx + (flip ? src.w - 1 - x : x), dy + y, c);
        }
      }
      return this;
    }

    /**
     * Add a 1px outline around filled pixels. `color` may be a packed int or
     * a function(neighbourColor) -> packed int for selective outlines.
     */
    outline(color, diagonal = false) {
      const { w, h, data } = this;
      const src = data.slice();
      const fn = typeof color === 'function' ? color : null;
      const offs = diagonal
        ? [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]
        : [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (src[y * w + x] !== 0) continue;
          for (const [ox, oy] of offs) {
            const nx = x + ox, ny = y + oy;
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            const n = src[ny * w + nx];
            if (n !== 0) {
              data[y * w + x] = fn ? fn(n) : color;
              break;
            }
          }
        }
      }
      return this;
    }

    recolor(from, to) {
      const d = this.data;
      for (let i = 0; i < d.length; i++) if (d[i] === from) d[i] = to;
      return this;
    }

    toCanvas() {
      const canvas = document.createElement('canvas');
      canvas.width = this.w;
      canvas.height = this.h;
      const ctx = canvas.getContext('2d');
      const img = new ImageData(new Uint8ClampedArray(this.data.buffer.slice(0)), this.w, this.h);
      ctx.putImageData(img, 0, 0);
      return canvas;
    }
  }

  PixelBuffer.bayer = bayer;
  NT.PixelBuffer = PixelBuffer;
})(window.NT);
