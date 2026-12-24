/*
 * Relief: pixel art lit like a model (the cutscenes' figures: js/art/hero-film.js, js/art/samurai-art.js).
 *
 * Paint a figure into it part by part, back to front: every pixel gets a material (a ramp of colours, darkest
 * first) and the way it faces (a normal: x right, y down, z out at you). Then light() it - ambient under any number
 * of lights, each pixel taking the step of its ramp that much light gets it to (dithered between steps), so it still
 * reads as pixel art. The same figure can be lit again for every shot: in the dark, against a lit doorway (a light
 * behind it lights only its edges), by a torch either side.
 *
 *   painting   sphere (an ellipse, rounded like a ball), limb (a tapered capsule), poly (a shape: rounded side to side
 *              like a cylinder, or flat), fill (any shape, by a function: it says the normal), shade (darker here: a
 *              crease, a shadow under the chin), fix (a pixel that doesn't take light: a glint, a pupil)
 *   lights     { ambient, lights: [{ x, y, z, power, range, wrap }] } (range: how far it reaches; wrap: how far round
 *              the side it bends), and materials may have shine (a highlight off them: hair, an eye). A light behind the
 *              figure is { rim: true, power, sharp (how thin the edge it lights), dir: [x, y] (which side it's on) }.
 *   out        light() -> PixelBuffer (outline: a darker edge round it, as the game's sprites have; dither: 1 dithers all
 *              the way from one step to the next, less keeps the steps flat and dithers only where they meet)
 */
(function (NT) {
  'use strict';

  const { PixelBuffer } = NT;
  const bayer = PixelBuffer.bayer;

  class Relief {
    constructor(w, h) {
      this.w = w;
      this.h = h;
      this.mat = new Uint8Array(w * h); // 0: nothing there
      this.nx = new Float32Array(w * h);
      this.ny = new Float32Array(w * h);
      this.nz = new Float32Array(w * h);
      this.ao = new Float32Array(w * h).fill(1);
      this.fixed = new Uint32Array(w * h);
      this.materials = [null];
      this.names = {};
    }

    /** A material: ramp (packed colours, dark to light), shine (0-1: a highlight), gain (how much the light does to it), and its name to find it by. */
    material(name, ramp, opts = {}) {
      if (this.names[name]) return this.names[name];
      this.materials.push(Object.assign({ ramp, shine: 0, gloss: 12 }, opts));
      this.names[name] = this.materials.length - 1;
      return this.names[name];
    }

    /** Paint one pixel: material m, facing (nx, ny, nz) (made unit length here). */
    set(x, y, m, nx = 0, ny = 0, nz = 1) {
      x = Math.floor(x);
      y = Math.floor(y);
      if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
      const i = y * this.w + x, l = Math.hypot(nx, ny, nz) || 1;
      this.mat[i] = m;
      this.nx[i] = nx / l;
      this.ny[i] = ny / l;
      this.nz[i] = nz / l;
      this.ao[i] = 1;
      this.fixed[i] = 0;
    }

    has(x, y) {
      return x >= 0 && y >= 0 && x < this.w && y < this.h && this.mat[y * this.w + x] !== 0;
    }

    matAt(x, y) {
      return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.mat[y * this.w + x] : 0;
    }

    /** Any shape: fn(x, y) says whether the pixel's in it; normal(x, y) which way it faces ([nx, ny, nz]). */
    fill(x0, y0, x1, y1, inside, m, normal) {
      for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(this.h - 1, Math.ceil(y1)); y++) {
        for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(this.w - 1, Math.ceil(x1)); x++) {
          if (!inside(x + 0.5, y + 0.5)) continue;
          const n = normal ? normal(x + 0.5, y + 0.5) : [0, 0, 1];
          this.set(x, y, m, n[0], n[1], n[2]);
        }
      }
      return this;
    }

    /** An ellipse, rounded like a ball (flat: 0 a ball, toward 1 flatter to the front; tilt: [nx, ny] it leans). */
    sphere(cx, cy, rx, ry, m, flat = 0, tilt = null) {
      return this.fill(cx - rx - 1, cy - ry - 1, cx + rx + 1, cy + ry + 1, (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1, m, (x, y) => {
        const u = (x - cx) / rx, v = (y - cy) / ry;
        const z = Math.sqrt(Math.max(0, 1 - u * u - v * v));
        return [u * (1 - flat) + (tilt ? tilt[0] : 0), v * (1 - flat) + (tilt ? tilt[1] : 0), z + flat];
      });
    }

    /** A capsule from (x0, y0) to (x1, y1), r0 thick at one end and r1 at the other, rounded across. */
    limb(x0, y0, x1, y1, r0, r1, m) {
      const dx = x1 - x0, dy = y1 - y0, len2 = dx * dx + dy * dy || 1;
      const r = Math.max(r0, r1);
      return this.fill(Math.min(x0, x1) - r - 1, Math.min(y0, y1) - r - 1, Math.max(x0, x1) + r + 1, Math.max(y0, y1) + r + 1, (x, y) => {
        const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / len2));
        const px = x0 + dx * t, py = y0 + dy * t, rr = r0 + (r1 - r0) * t;
        return (x - px) ** 2 + (y - py) ** 2 <= rr * rr;
      }, m, (x, y) => {
        const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / len2));
        const px = x0 + dx * t, py = y0 + dy * t, rr = r0 + (r1 - r0) * t;
        const ux = (x - px) / rr, uy = (y - py) / rr;
        return [ux, uy, Math.sqrt(Math.max(0, 1 - ux * ux - uy * uy))];
      });
    }

    /**
     * A shape (points: [[x, y], ...]). shade: 'cyl' (rounded side to side, like a sleeve or a body: by how far across
     * each row of it a pixel is), 'flat' (all facing out, or tilt: [nx, ny]), or a function (x, y, u) -> normal,
     * u being how far across the row (-1 to 1).
     */
    poly(points, m, shade = 'cyl', tilt = null, depth = 1) {
      const mask = new PixelBuffer(this.w, this.h);
      mask.poly(points, 1);
      let y0 = Infinity, y1 = -Infinity;
      for (const p of points) {
        y0 = Math.min(y0, p[1]);
        y1 = Math.max(y1, p[1]);
      }
      for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(this.h - 1, Math.ceil(y1)); y++) {
        let a = -1, b = -1;
        for (let x = 0; x < this.w; x++) {
          if (!mask.data[y * this.w + x]) continue;
          if (a < 0) a = x;
          b = x;
        }
        if (a < 0) continue;
        const mid = (a + b + 1) / 2, half = Math.max(0.5, (b - a + 1) / 2);
        for (let x = a; x <= b; x++) {
          if (!mask.data[y * this.w + x]) continue;
          const u = (x + 0.5 - mid) / half;
          let n;
          if (typeof shade === 'function') n = shade(x + 0.5, y + 0.5, u);
          else if (shade === 'flat') n = [tilt ? tilt[0] : 0, tilt ? tilt[1] : 0, 1];
          else n = [u * depth + (tilt ? tilt[0] : 0), tilt ? tilt[1] : 0, Math.sqrt(Math.max(0, 1 - u * u))];
          this.set(x, y, m, n[0], n[1], n[2]);
        }
      }
      return this;
    }

    /** Less light gets here (k: 1 none taken, 0 none gets in): a crease, an eye socket, under the chin. */
    shade(x, y, k) {
      x = Math.floor(x);
      y = Math.floor(y);
      if (!this.has(x, y)) return;
      const i = y * this.w + x;
      this.ao[i] = Math.min(this.ao[i], k);
    }

    /** shade() over a soft-edged ellipse: k in the middle, nothing taken at its edge. */
    shadeBlob(cx, cy, rx, ry, k) {
      for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
        for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
          const d = Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry);
          if (d < 1) this.shade(x, y, 1 - (1 - k) * (1 - d * d));
        }
      }
    }

    /** A pixel that keeps its colour whatever the light (a glint in an eye; a pupil). */
    fix(x, y, c) {
      x = Math.floor(x);
      y = Math.floor(y);
      if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
      const i = y * this.w + x;
      if (!this.mat[i]) this.mat[i] = 255; // (something's there now, for the outline)
      this.fixed[i] = c;
    }

    /** Swap a material for another where it's painted (inside the rectangle given, or everywhere). */
    swap(from, to, x0 = 0, y0 = 0, x1 = this.w - 1, y1 = this.h - 1) {
      for (let y = Math.max(0, y0); y <= Math.min(this.h - 1, y1); y++) {
        for (let x = Math.max(0, x0); x <= Math.min(this.w - 1, x1); x++) if (this.mat[y * this.w + x] === from) this.mat[y * this.w + x] = to;
      }
    }

    /**
     * Light it. { ambient (0-1), lights: [{ x, y, z, power, range, wrap }], gain (all of it brighter or darker),
     * outline: (colour) -> colour (a darker edge round the silhouette, from what's next to it), only: [materials] }.
     */
    light(opts = {}) {
      const { w, h } = this;
      const out = new PixelBuffer(w, h);
      const lights = opts.lights || [];
      const ambient = opts.ambient == null ? 0.3 : opts.ambient;
      const gain = opts.gain == null ? 1 : opts.gain;
      const dw = opts.dither == null ? 1 : Math.max(0.001, opts.dither);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = y * w + x, m = this.mat[i];
          if (!m) continue;
          if (this.fixed[i]) {
            out.data[i] = this.fixed[i];
            continue;
          }
          const M = this.materials[m];
          if (!M) continue;
          const nx = this.nx[i], ny = this.ny[i], nz = this.nz[i];
          let I = ambient * (M.ambient == null ? 1 : M.ambient), S = 0;
          for (const L of lights) {
            if (L.rim) {
              // a light behind it: it only catches the edges (where the surface turns away), most on the side it's on
              const edge = Math.pow(Math.max(0, 1 - nz), L.sharp || 2.5);
              const side = L.dir ? 1 + (L.bias == null ? 0.6 : L.bias) * (nx * L.dir[0] + ny * L.dir[1]) : 1;
              if (side > 0) I += L.power * edge * side;
              continue;
            }
            let lx = L.x - x - 0.5, ly = L.y - y - 0.5, lz = L.z == null ? 40 : L.z;
            const d = Math.hypot(lx, ly, lz) || 1;
            lx /= d;
            ly /= d;
            lz /= d;
            const wrap = L.wrap || 0;
            const nl = (nx * lx + ny * ly + nz * lz + wrap) / (1 + wrap);
            if (nl <= 0) continue;
            const att = L.range ? 1 / (1 + (d / L.range) ** 2) : 1;
            I += nl * L.power * att;
            if (M.shine) {
              // Blinn: halfway between the light and you
              let hx = lx, hy = ly, hz = lz + 1;
              const hl = Math.hypot(hx, hy, hz) || 1;
              hx /= hl;
              hy /= hl;
              hz /= hl;
              const sp = Math.max(0, nx * hx + ny * hy + nz * hz);
              S += Math.pow(sp, M.gloss) * M.shine * L.power * att;
            }
          }
          I = (I * (M.gain == null ? 1 : M.gain) + S) * this.ao[i] * gain;
          const R = M.ramp, t = Math.max(0, Math.min(1, I)) * (R.length - 1);
          let k = Math.floor(t), f = t - k;
          if (dw < 1) f = Math.max(0, Math.min(1, (f - 0.5) / dw + 0.5));
          if (f > bayer(x, y)) k++;
          out.data[i] = R[Math.min(R.length - 1, k)];
        }
      }
      if (opts.outline) out.outline(opts.outline, !!opts.outlineDiagonal);
      return out;
    }
  }

  NT.Relief = Relief;
})(window.NT);
