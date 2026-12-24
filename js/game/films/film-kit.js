/*
 * What the films (js/game/films/) paint with - NT.FilmKit. Each film keeps its own painted things (keep, in a Map of
 * its own, cleared when it's over); these are the tools they share.
 *
 *   numbers    smooth (0-1, eased at both ends), ints (a ramp of hex colours, packed), rgb (r, g, b -> packed), r2 (to
 *              two places), q (rounded to a step: a frame's numbers kept to a few, so frames come from the caches)
 *   noise      noise2 (smooth value noise, 0-1), fbm (three octaves of it), coarse (fn worked out every few pixels and
 *              filled in between: the big slow shapes of a wall), shadeAt (a colour off a ramp by a level, dithered)
 *   figures    silhouette (a figure's shape in one colour: its shadow), tinted (a figure under coloured light),
 *              castShadow (that shape laid down on a floor, from its feet out toward its head)
 *   Light      a light map multiplied over a layer: the dark, round glows and painted light added in, shadows cut out
 *   Bits       things in the air: dust, sand, breath, sparks, drops
 *   flicker    a flame's (or a bulb's) flicker, 0.82-1, its own for each seed
 *   daylight   for the ones out in the forest: daylight(keep) -> { bloom, shaft, corners }, painted once each and kept by
 *              the film's own keep (warm light over everything; a shaft of it through the leaves; the corners shaded)
 */
(function (NT) {
  'use strict';

  const { clamp, hash2 } = NT.Utils;
  const { Color, Lighting, PixelBuffer } = NT;
  const C = (h) => Color.toInt(h);
  const bayer = NT.PixelBuffer.bayer;

  const smooth = (t) => {
    const u = clamp(t, 0, 1);
    return u * u * (3 - 2 * u);
  };
  const ints = (r) => r.map(C);
  const rgb = (r, g, b) => ((255 << 24) | (Math.round(clamp(b, 0, 255)) << 16) | (Math.round(clamp(g, 0, 255)) << 8) | Math.round(clamp(r, 0, 255))) >>> 0;
  const r2 = (v) => Math.round(v * 100) / 100;
  const q = (v, step) => r2(Math.round(v / step) * step); // (rounded to a step, so the frames come from the caches)

  function noise2(x, y, seed = 0) {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const at = (a, b) => hash2(a + seed * 57, b + seed * 131);
    return (at(xi, yi) * (1 - u) + at(xi + 1, yi) * u) * (1 - v) + (at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u) * v;
  }
  const fbm = (x, y, seed = 0) => noise2(x, y, seed) * 0.55 + noise2(x * 2.03, y * 2.03, seed + 5) * 0.3 + noise2(x * 4.1, y * 4.1, seed + 9) * 0.15;

  /** fn(x, y), smooth: worked out every `step` pixels and filled in between (the big, slow shapes of a wall). */
  function coarse(w, h, step, fn) {
    const gw = Math.ceil(w / step) + 2, gh = Math.ceil(h / step) + 2, g = new Float32Array(gw * gh);
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) g[j * gw + i] = fn(i * step, j * step);
    return (x, y) => {
      const fx = x / step, fy = y / step, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, k = j * gw + i;
      return (g[k] * (1 - u) + g[k + 1] * u) * (1 - v) + (g[k + gw] * (1 - u) + g[k + gw + 1] * u) * v;
    };
  }

  /** Pick from a ramp by a level 0-1, dithered between neighbours. */
  function shadeAt(ramp, L, x, y) {
    const t = clamp(L, 0, 1) * (ramp.length - 1);
    let k = Math.floor(t);
    if (t - k > bayer(x, y)) k++;
    return ramp[Math.min(ramp.length - 1, k)];
  }

  // a figure's shape, all one colour (for its shadow)
  const silhouettes = new WeakMap();
  function silhouette(canvas, color) {
    let m = silhouettes.get(canvas);
    if (!m) silhouettes.set(canvas, (m = {}));
    if (!m[color]) {
      const c = NT.Sprite.canvas(canvas.width, canvas.height), x = c.getContext('2d');
      x.drawImage(canvas, 0, 0);
      x.globalCompositeOperation = 'source-in';
      x.fillStyle = color;
      x.fillRect(0, 0, c.width, c.height);
      m[color] = c;
    }
    return m[color];
  }

  // a frame under coloured light (multiplied by it, its shape kept), kept
  const tints = new WeakMap();
  function tinted(canvas, color) {
    let m = tints.get(canvas);
    if (!m) tints.set(canvas, (m = {}));
    if (!m[color]) {
      const c = NT.Sprite.canvas(canvas.width, canvas.height), x = c.getContext('2d');
      x.drawImage(canvas, 0, 0);
      x.globalCompositeOperation = 'multiply';
      x.fillStyle = color;
      x.fillRect(0, 0, c.width, c.height);
      x.globalCompositeOperation = 'destination-in';
      x.drawImage(canvas, 0, 0);
      m[color] = c;
    }
    return m[color];
  }

  /**
   * A figure's shadow, laid down on the floor: its shape (feet at (ax, ay) on its canvas, its top at the top) from
   * its feet at (fx, fy) out to its head at (tx, ty); `across`: how wide, against how wide it's painted.
   */
  function castShadow(ctx, sil, ax, ay, fx, fy, tx, ty, across) {
    const dx = tx - fx, dy = ty - fy, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
    const px = uy >= 0 ? uy : -uy, py = uy >= 0 ? -ux : ux, k = len / ay;
    ctx.setTransform(px * across, py * across, -ux * k, -uy * k, fx - px * across * ax + ux * k * ay, fy - py * across * ax + uy * k * ay);
    ctx.drawImage(sil, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  /** A light map, multiplied over a layer: the dark, lights added into it, shadows taken out of it. */
  class Light {
    constructor(w, h) {
      this.layer = new Lighting.LightLayer(w, h);
      this.ctx = this.layer.ctx;
    }
    begin(ambient) {
      this.layer.begin(ambient);
      return this;
    }
    /** A round glow (r px), k strong (over 1: brighter still). */
    glow(r, color, x, y, k = 1, bands = 6, power = 1.2) {
      r = Math.round(r / 4) * 4;
      if (r < 4 || k <= 0.01) return this;
      const g = Lighting.glow(r, color, bands, power);
      for (let left = k; left > 0.01; left -= 1) this.layer.add(g, x, y, Math.min(1, left));
      return this;
    }
    /** Light painted out ahead of time (a canvas of it), added. */
    image(canvas, k = 1, x = 0, y = 0) {
      if (k <= 0.01) return this;
      this.ctx.globalAlpha = Math.min(1, k);
      this.ctx.drawImage(canvas, x, y);
      this.ctx.globalAlpha = 1;
      return this;
    }
    /** Take light away (draw(ctx) paints the shadow, in the dark's own colour). */
    shade(draw) {
      this.ctx.globalCompositeOperation = 'source-over';
      draw(this.ctx);
      this.ctx.globalCompositeOperation = 'lighter';
      return this;
    }
    /** Multiply it over what's on ctx; what was see-through stays so (art: what was painted there, for its shape). */
    over(ctx, art) {
      this.layer.apply(ctx);
      if (art) {
        ctx.globalCompositeOperation = 'destination-in';
        ctx.drawImage(art, 0, 0);
        ctx.globalCompositeOperation = 'source-over';
      }
    }
  }

  /** Bits in the air: dust, breath, sparks, embers, snow, sand, drops. */
  class Bits {
    constructor() {
      this.list = [];
    }
    add(p) {
      this.list.push(Object.assign({ vx: 0, vy: 0, ay: 0, drag: 0, t: 0, life: 1, size: 1, grow: 0, color: '#ffffff', alpha: 1, fadeIn: 0.15, wob: 0, seed: Math.random() * 9 }, p));
    }
    update(dt) {
      for (const p of this.list) {
        p.t += dt;
        p.vy += p.ay * dt;
        if (p.drag) {
          const k = Math.exp(-p.drag * dt);
          p.vx *= k;
          p.vy *= k;
        }
        p.x += (p.vx + (p.wob ? Math.sin(p.t * 1.7 + p.seed) * p.wob : 0)) * dt;
        p.y += p.vy * dt;
      }
      if (this.list.some((p) => p.t >= p.life)) this.list = this.list.filter((p) => p.t < p.life);
    }
    draw(ctx, see = null) {
      for (const p of this.list) {
        const k = p.t / p.life;
        let a = p.alpha * Math.min(1, p.t / p.fadeIn, (1 - k) / 0.35);
        if (see) a *= see(p.x, p.y);
        if (a <= 0.03) continue;
        ctx.globalAlpha = Math.min(1, a);
        ctx.fillStyle = p.color;
        const s = Math.max(1, Math.round(p.size + p.grow * p.t));
        if (p.len) ctx.fillRect(Math.round(p.x - p.len / 2), Math.round(p.y), Math.round(p.len), s); // (a streak: sand on the wind)
        else ctx.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), s, s);
      }
      ctx.globalAlpha = 1;
    }
  }

  /** A torch's flicker (0.82-1), its own for each seed. */
  function flicker(t, seed) {
    return 0.86 + 0.07 * Math.sin(t * 13.1 + seed * 3) + 0.05 * Math.sin(t * 7.3 + seed * 5.7) + 0.04 * (noise2(t * 9, seed, 3) - 0.5) * 2;
  }

  function daylight(keep) {
    return {
      /** Light over everything (added): warm, from up on the right. (Smooth: dots, over all that, are only fog.) */
      bloom: () => keep('bloom', () => {
        const w = 640, h = 360, c = NT.Sprite.canvas(w, h), g = c.getContext('2d'), G = g.createRadialGradient(w * 0.86, h * 0.08, 0, w * 0.86, h * 0.08, w * 0.95);
        for (let i = 0; i <= 8; i++) {
          const k = (1 - i / 8) ** 1.5;
          G.addColorStop(i / 8, 'rgb(' + [168, 140, 77].map((v) => Math.round(v * k)).join(',') + ')');
        }
        g.fillStyle = G;
        g.fillRect(0, 0, w, h);
        return c;
      }),
      /** A shaft of sunlight (js/art/forest-art.js), its two ends faded away. */
      shaft: (w, h, seed) => keep('shaft' + [w, h, seed], () => {
        const src = NT.ForestArt.beam(w, h, seed), c = NT.Sprite.canvas(src.width, h), g = c.getContext('2d'), G = g.createLinearGradient(0, 0, 0, h);
        for (const [at, a] of [[0, 0], [0.22, 1], [0.55, 0.9], [1, 0]]) G.addColorStop(at, 'rgba(0,0,0,' + a + ')');
        g.drawImage(src, 0, 0);
        g.globalCompositeOperation = 'destination-in';
        g.fillStyle = G;
        g.fillRect(0, 0, c.width, h);
        return c;
      }),
      /** The corners, a little darker (multiplied): not the film state's own vignette, whose black dots show up in the daylight. */
      corners: () => keep('corners', () => {
        const w = 640, h = 360, b = new PixelBuffer(w, h), N = 14, R = Array.from({ length: N + 1 }, (_, i) => Color.toInt(Color.mix('#ffffff', '#6f9c98', i / N)));
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const d = Math.hypot(((x - w / 2) / (w / 2)) * 0.86, ((y - h / 2) / (h / 2)) * 0.78), k = clamp((d - 0.42) / 0.62, 0, 1) ** 1.4 * N;
          b.set(x, y, R[Math.min(N, Math.floor(k) + (k % 1 > bayer(x, y) ? 1 : 0))]);
        }
        return b.toCanvas();
      }),
    };
  }

  NT.FilmKit = { smooth, ints, rgb, r2, q, noise2, fbm, coarse, shadeAt, silhouette, tinted, castShadow, Light, Bits, flicker, daylight };
})(window.NT);
