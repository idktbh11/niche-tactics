/*
 * The red: what koa's blast carries you up through on the way out. A realm of
 * red nebula - cloud behind cloud, stars, filaments of light, a glare far
 * above - all of it rushing down past you, faster and faster, as the updraft
 * takes you up.
 *
 *   new NT.NebulaView()   (its cloud layers are painted once and kept)
 *   update(dt)            the climb speeds up
 *   renderBack(ctx, ox, oy)    the void, the far clouds, the light above, the near clouds, stars
 *   renderFront(ctx, ox, oy)   wisps, streaks and embers going past in front of you
 *
 * The clouds are wrapping value noise (pixel-dithered between a few colours),
 * bent by a few sines so they swirl; the wisps are its ridges.
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer, Utils } = NT;
  const C = (h) => Color.toInt(h);
  const { clamp, rand, pick, TAU } = Utils;
  const W = NT.Config.width, H = NT.Config.height;
  const TW = 640, TH = 384; // a layer: screen-wide, wrapping every TH going down

  /** Smooth value noise that wraps every TW x TH, summed over octaves (128 / 64 / 32 / 16 px cells). */
  function field(seed, gains = [0.5, 0.27, 0.15, 0.08]) {
    const rng = new Utils.Random(seed);
    const out = new Float32Array(TW * TH);
    [128, 64, 32, 16].forEach((cell, o) => {
      const cx = TW / cell, cy = TH / cell;
      const lat = new Float32Array(cx * cy);
      for (let i = 0; i < lat.length; i++) lat[i] = rng.next();
      for (let y = 0; y < TH; y++) {
        const gy = y / cell, y0 = Math.floor(gy), fy = gy - y0, sy = fy * fy * (3 - 2 * fy);
        const r0 = (y0 % cy) * cx, r1 = ((y0 + 1) % cy) * cx;
        for (let x = 0; x < TW; x++) {
          const gx = x / cell, x0 = Math.floor(gx), fx = gx - x0, sx = fx * fx * (3 - 2 * fx);
          const c0 = x0 % cx, c1 = (x0 + 1) % cx;
          const a = lat[r0 + c0], b = lat[r0 + c1], c = lat[r1 + c0], d = lat[r1 + c1];
          out[y * TW + x] += (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy) * gains[o];
        }
      }
    });
    return out;
  }

  /** Read a field bent sideways and up by slow sines (that still wrap), so its clouds swirl. */
  function swirl(f, x, y, k = 1) {
    const dx = (22 * Math.sin((TAU * 2 * y) / TH + 0.7) + 11 * Math.sin((TAU * 5 * y) / TH + 2)) * k;
    const dy = (16 * Math.sin((TAU * 3 * x) / TW + 2.1) + 7 * Math.sin((TAU * 7 * x) / TW)) * k;
    const sx = ((Math.round(x + dx) % TW) + TW) % TW, sy = ((Math.round(y + dy) % TH) + TH) % TH;
    return f[sy * TW + sx];
  }

  /** Pick from a palette by a 0..1 value, dithered between neighbours on the Bayer grid. */
  function shade(pal, v, x, y) {
    const t = clamp(v, 0, 1) * (pal.length - 1);
    let k = Math.floor(t);
    if (t - k > PixelBuffer.bayer(x, y)) k++;
    return pal[Math.min(pal.length - 1, k)];
  }

  const contrast = (v, k, mid = 0.5) => clamp((v - mid) * k + 0.5, 0, 1);

  // --- the layers ------------------------------------------------------------------------------

  const RED_DEEP = ['#0a0207', '#14040b', '#210610', '#300a16', '#410e1b', '#561321', '#6e1a29'].map(C);
  const MAGENTA = ['#0a0208', '#170418', '#250824', '#360c32', '#48103e', '#5c164a', '#741c56'].map(C);
  const CLOUD = ['#5a0e18', '#7c141e', '#a02022', '#c6342a', '#e4542e', '#ff8448', '#ffbc86'].map(C);
  const WISP = ['#b0242a', '#e8442e', '#ff7a46', '#ffb488', '#ffe6d2'].map(C);

  /** The far layer: the void, dim red and magenta cloud, and the stars behind it all (opaque). */
  function paintFar() {
    const buf = new PixelBuffer(TW, TH);
    const f = field(101), hue = field(202);
    for (let y = 0; y < TH; y++) {
      for (let x = 0; x < TW; x++) {
        const v = contrast(swirl(f, x, y), 2.4, 0.47);
        const m = contrast(hue[y * TW + x], 3, 0.55);
        const pal = m > PixelBuffer.bayer(x + 1, y + 2) ? MAGENTA : RED_DEEP;
        buf.set(x, y, shade(pal, v * v * 1.1, x, y));
      }
    }
    const rng = new Utils.Random(303);
    for (let i = 0; i < 260; i++) {
      const x = rng.int(0, TW - 1), y = rng.int(0, TH - 1);
      const c = C(rng.pick(['#ffffff', '#ffd8d0', '#ff9a8a', '#ffc8b0', '#c86a7a']));
      buf.set(x, y, c);
      if (rng.chance(0.08)) {
        // a brighter one, with a little cross of light
        const d = C('#ff7a6a');
        buf.set(x - 1, y, d); buf.set(x + 1, y, d); buf.set(x, y - 1, d); buf.set(x, y + 1, d);
      }
    }
    return buf.toCanvas();
  }

  /** The near clouds: thick red and orange, see-through between them, their edges dithered off. */
  function paintCloud() {
    const buf = new PixelBuffer(TW, TH);
    const f = field(404);
    for (let y = 0; y < TH; y++) {
      for (let x = 0; x < TW; x++) {
        const v = swirl(f, x, y, 1.4);
        const edge = 0.5;
        if (v < edge - 0.012) continue;
        if (v < edge && (edge - v) / 0.012 > PixelBuffer.bayer(x, y)) continue;
        buf.set(x, y, shade(CLOUD, contrast(v, 3.4, 0.6) * 0.95, x, y));
      }
    }
    // the light catching their upper edges (it's coming from above)
    const lit = C('#ff9a5a');
    for (let y = TH - 1; y >= 0; y--) {
      for (let x = 0; x < TW; x++) {
        const up = ((y - 1 + TH) % TH) * TW + x;
        if (buf.data[y * TW + x] && !buf.data[up]) buf.set(x, y, lit);
      }
    }
    return buf.toCanvas();
  }

  /** Wisps: bright filaments along the ridges of a field, only in some stretches of sky. */
  function paintWisps() {
    const buf = new PixelBuffer(TW, TH);
    const f = field(505), mask = field(606);
    for (let y = 0; y < TH; y++) {
      for (let x = 0; x < TW; x++) {
        const m = mask[y * TW + x];
        if (m < 0.52) continue;
        const r = 1 - Math.abs(2 * swirl(f, x, y, 1.8) - 1); // 1 on the ridge
        const k = Math.pow(r, 14) * clamp((m - 0.52) * 7, 0, 1);
        if (k < 0.18) continue;
        if (k < 0.3 && (k - 0.18) / 0.12 < PixelBuffer.bayer(x, y)) continue;
        buf.set(x, y, shade(WISP, k, x, y));
      }
    }
    return buf.toCanvas();
  }

  let layers = null;
  function build() {
    if (!layers) layers = { far: paintFar(), cloud: paintCloud(), wisps: paintWisps() };
    return layers;
  }

  // --- the view --------------------------------------------------------------------------------

  class NebulaView {
    constructor() {
      this.layers = build();
      this.time = 0;
      this.climb = 0; // how far up you've gone (px, at the near clouds' depth)
      this.speed = 140;
      // stars and streaks at their own depths (z: how close; the close ones are long streaks)
      this.stars = Array.from({ length: 110 }, () => ({ x: rand(0, W), y: rand(0, H), z: rand(0.25, 1.8), c: pick(['#ffffff', '#ffd0c4', '#ff9a8a', '#ff6a5a']) }));
      this.embers = [];
      this.glow = NT.Lighting.glow(220, '#ff3a1a', 6, 1.15);
      this.core = NT.Lighting.glow(70, '#ffd0b0', 4, 1.6);
    }

    update(dt) {
      this.time += dt;
      this.speed = 140 + 230 * this.time; // faster and faster
      this.climb += this.speed * dt;
      for (const s of this.stars) {
        s.y += this.speed * s.z * 0.8 * dt;
        if (s.y > H + 20) {
          s.y -= H + 40;
          s.x = rand(0, W);
        }
      }
      // embers riding the updraft with you, slower than everything else going by
      if (Math.random() < dt * 40) {
        this.embers.push({ x: W / 2 + rand(-70, 70), y: -10, vy: rand(0.35, 0.9), life: 0, c: pick(['#ffffff', '#ffb488', '#ff6a3a', '#e2342a']), front: Math.random() < 0.4 });
      }
      for (const e of this.embers) {
        e.y += this.speed * e.vy * dt;
        e.x += Math.sin(e.y * 0.03 + e.vy * 9) * 0.4;
      }
      this.embers = this.embers.filter((e) => e.y < H + 10);
    }

    /** A layer tile scrolled down by `by` (it wraps). */
    drawLayer(ctx, canvas, by, ox, oy) {
      const off = ((by % TH) + TH) % TH;
      ctx.drawImage(canvas, ox, Math.round(off - TH + oy));
      ctx.drawImage(canvas, ox, Math.round(off + oy));
    }

    streaks(ctx, ox, oy, front) {
      for (const s of this.stars) {
        if ((s.z > 1.15) !== front) continue;
        const len = clamp(Math.round(this.speed * s.z * 0.025), 1, 26);
        ctx.fillStyle = s.c;
        ctx.fillRect(Math.round(s.x + ox), Math.round(s.y - len + oy), s.z > 1.4 ? 2 : 1, len);
      }
    }

    renderBack(ctx, ox = 0, oy = 0) {
      const L = this.layers, t = this.time;
      ctx.fillStyle = '#0a0207';
      ctx.fillRect(0, 0, W, H);
      this.drawLayer(ctx, L.far, this.climb * 0.3, ox, oy);
      // the glare far above, where it's all going: pulsing
      NT.Lighting.bloom(ctx, this.glow, W / 2 + ox, -40 + oy, 0.55 + Math.sin(t * 5) * 0.1);
      NT.Lighting.bloom(ctx, this.core, W / 2 + ox, -16 + oy, 0.6 + Math.sin(t * 9) * 0.15);
      this.drawLayer(ctx, L.cloud, this.climb, ox, oy);
      this.streaks(ctx, ox, oy, false);
      for (const e of this.embers) {
        if (e.front) continue;
        ctx.fillStyle = e.c;
        ctx.fillRect(Math.round(e.x + ox), Math.round(e.y + oy), 1, 2);
      }
    }

    renderFront(ctx, ox = 0, oy = 0) {
      this.drawLayer(ctx, this.layers.wisps, this.climb * 1.9, ox, oy);
      this.streaks(ctx, ox, oy, true);
      for (const e of this.embers) {
        if (!e.front) continue;
        ctx.fillStyle = e.c;
        ctx.fillRect(Math.round(e.x + ox), Math.round(e.y + oy), 2, 3);
      }
    }
  }

  NT.NebulaView = NebulaView;
})(window.NT);
