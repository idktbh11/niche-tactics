/*
 * Combat VFX, drawn on the low-res world layer so every pixel lines up with
 * the art: slash crescents, wind streaks, impact stars, burst lines, sparks,
 * rings, afterimages, beams and damage numbers. Shapes fade with ordered
 * dithering (never blur). Effects on the `glow` layer are drawn after the
 * lighting pass, so they shine in the dark.
 *
 * Every effect is { layer, update(dt) -> alive, render(ctx, ox, oy) }.
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer } = NT;
  const { rand, pick, clamp } = NT.Utils;
  const C = (hex) => Color.toInt(hex);
  const bayer = PixelBuffer.bayer;
  const DEG = Math.PI / 180;

  // --- pre-rendered shapes (cached) -------------------------------------------------

  const shapes = new Map();
  function cached(key, make) {
    let v = shapes.get(key);
    if (!v) {
      v = make();
      shapes.set(key, v);
    }
    return v;
  }

  /**
   * Crescent frames for a swing from angle a0 to a1 (degrees; 0 = forward,
   * 90 = down) at radius r, thickness w. Frame 0 is the full swing; later
   * frames eat the tail away and thin out.
   */
  function crescent(r, w, a0, a1, colors, frames) {
    const key = ['cres', r, w, a0, a1, colors.join(), frames].join('|');
    return cached(key, () => {
      const size = Math.ceil(r * 2 + 4);
      const c = size / 2;
      const sweep = a1 - a0;
      const dir = Math.sign(sweep) || 1;
      const cols = colors.map(C);
      const out = [];
      for (let f = 0; f < frames; f++) {
        const k = frames > 1 ? f / (frames - 1) : 0;
        const tail = k * 0.7;
        const thin = 1 - k * 0.5;
        const buf = new PixelBuffer(size, size);
        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            const dx = x + 0.5 - c, dy = y + 0.5 - c;
            const d = Math.sqrt(dx * dx + dy * dy);
            if (d > r || d < r - w - 1) continue;
            const ang = Math.atan2(dy, dx) / DEG;
            const rel = ((((ang - a0) * dir) % 360) + 360) % 360;
            const t = rel / Math.abs(sweep);
            if (t > 1 || t < tail) continue;
            // thickest near the leading end, pointed at both ends
            const th = w * thin * Math.pow(Math.sin(Math.PI * Math.pow(t, 1.6)), 0.75);
            if (d < r - th) continue;
            const depth = (r - d) / Math.max(1, th);
            if (k > 0.45 && bayer(x, y) < (k - 0.45) * 1.8) continue;
            buf.set(x, y, depth < 0.34 ? cols[2] : depth < 0.72 ? cols[1] : cols[0]);
          }
        }
        out.push(buf.toCanvas());
      }
      return out;
    });
  }

  /** Impact star: 4 long points, 4 short ones, shrinking over 3 frames. */
  function star(size, colors) {
    const key = ['star', size, colors.join()].join('|');
    return cached(key, () => {
      const cols = colors.map(C);
      const out = [];
      for (let f = 0; f < 3; f++) {
        const s = Math.max(2, Math.round(size * [1, 0.7, 0.4][f]));
        const d = Math.max(1, Math.round(s * 0.45));
        const n = s * 2 + 3;
        const buf = new PixelBuffer(n, n);
        const m = s + 1;
        for (let i = -s; i <= s; i++) {
          const edge = Math.abs(i) > s * 0.55;
          buf.set(m + i, m, edge ? cols[1] : cols[0]);
          buf.set(m, m + i, edge ? cols[1] : cols[0]);
        }
        for (let i = -d; i <= d; i++) {
          buf.set(m + i, m + i, cols[1]);
          buf.set(m + i, m - i, cols[1]);
        }
        if (f === 0) {
          buf.rect(m - 1, m - 1, 3, 3, cols[0]);
        }
        buf.outline(cols[2]);
        out.push(buf.toCanvas());
      }
      return out;
    });
  }

  /** Fill a ring (annulus) with the current fillStyle, on the pixel grid. */
  function ring(ctx, cx, cy, outer, thickness) {
    const inner = Math.max(0, outer - thickness);
    for (let y = Math.floor(cy - outer); y <= Math.ceil(cy + outer); y++) {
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

  /** Fill a flat ring (an ellipse annulus, rx wide, ry tall) on the pixel grid. */
  function flatRing(ctx, cx, cy, rx, ry, thickness) {
    const ri = Math.max(0, rx - thickness), rj = Math.max(0, ry - (thickness * ry) / rx);
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      const dy = y + 0.5 - cy;
      if (Math.abs(dy) >= ry) continue;
      const xo = rx * Math.sqrt(1 - (dy * dy) / (ry * ry));
      const xi = Math.abs(dy) < rj ? ri * Math.sqrt(1 - (dy * dy) / (rj * rj)) : 0;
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

  // --- effect types ----------------------------------------------------------------

  class Frames {
    /** Plays pre-rendered frames centered on (x, y). */
    constructor(frames, x, y, opts = {}) {
      this.frames = frames;
      this.x = x;
      this.y = y;
      this.flip = opts.flip || false;
      this.fps = opts.fps || 30;
      this.layer = opts.layer || 'glow';
      this.time = 0;
      this.vx = opts.vx || 0;
      this.anchor = opts.anchor || null; // [ax, ay] inside the frame, default center
    }

    update(dt) {
      this.time += dt;
      this.x += this.vx * dt;
      return this.time * this.fps < this.frames.length;
    }

    render(ctx, ox, oy) {
      const f = this.frames[Math.min(this.frames.length - 1, Math.floor(this.time * this.fps))];
      const ax = this.anchor ? this.anchor[0] : f.width / 2, ay = this.anchor ? this.anchor[1] : f.height / 2;
      const x = Math.round(this.x + ox - (this.flip ? f.width - ax : ax)), y = Math.round(this.y + oy - ay);
      if (this.flip) {
        ctx.save();
        ctx.translate(x + f.width, y);
        ctx.scale(-1, 1);
        ctx.drawImage(f, 0, 0);
        ctx.restore();
      } else {
        ctx.drawImage(f, x, y);
      }
    }
  }

  /** Thin horizontal wind lines that shoot forward and shrink. */
  class Streak {
    constructor(x, y, vx, len, life, color) {
      Object.assign(this, { x, y, vx, len, life, color, time: 0, layer: 'glow' });
    }

    update(dt) {
      this.time += dt;
      this.x += this.vx * dt;
      this.vx *= Math.max(0, 1 - dt * 6);
      return this.time < this.life;
    }

    render(ctx, ox, oy) {
      const k = this.time / this.life;
      const len = Math.max(1, Math.round(this.len * (1 - k)));
      const dir = Math.sign(this.vx) || 1;
      const x = Math.round(this.x + ox), y = Math.round(this.y + oy);
      ctx.fillStyle = NT.Transitions.ditherStyle(ctx, 1 - k * k, this.color) || this.color;
      if (k > 0.85) return;
      ctx.fillRect(dir > 0 ? x - len : x, y, len, 1);
    }
  }

  /** The same, straight up or down (launchers, slams). */
  class VStreak {
    constructor(x, y, vy, len, life, color) {
      Object.assign(this, { x, y, vy, len, life, color, time: 0, layer: 'glow' });
    }

    update(dt) {
      this.time += dt;
      this.y += this.vy * dt;
      this.vy *= Math.max(0, 1 - dt * 6);
      return this.time < this.life;
    }

    render(ctx, ox, oy) {
      const k = this.time / this.life;
      if (k > 0.85) return;
      const len = Math.max(1, Math.round(this.len * (1 - k)));
      const dir = Math.sign(this.vy) || 1;
      const x = Math.round(this.x + ox), y = Math.round(this.y + oy);
      ctx.fillStyle = NT.Transitions.ditherStyle(ctx, 1 - k * k, this.color) || this.color;
      ctx.fillRect(x, dir > 0 ? y - len : y, 1, len);
    }
  }

  /** A shockwave running along the floor: a flat ring that spreads out and thins. */
  class GroundRing {
    constructor(x, y, r1, life, color, thickness = 3) {
      Object.assign(this, { x, y, r1, life, color, thickness, time: 0, layer: 'glow' });
    }

    update(dt) {
      this.time += dt;
      return this.time < this.life;
    }

    render(ctx, ox, oy) {
      const k = this.time / this.life;
      const e = 1 - (1 - k) * (1 - k);
      const style = NT.Transitions.ditherStyle(ctx, 1 - k * k, this.color);
      if (!style) return;
      ctx.fillStyle = style;
      const rx = 4 + (this.r1 - 4) * e;
      flatRing(ctx, this.x + ox, this.y + oy, rx, Math.max(1.5, rx * 0.2), Math.max(1, Math.round(this.thickness * (1 - k * 0.6))));
    }
  }

  /** 1px lines bursting out from a hit point. */
  class Burst {
    constructor(x, y, n, len, color, life = 0.14, spread = Math.PI * 2, dir = 0) {
      this.x = x;
      this.y = y;
      this.color = color;
      this.life = life;
      this.time = 0;
      this.layer = 'glow';
      this.lines = [];
      for (let i = 0; i < n; i++) {
        const a = dir - spread / 2 + (spread * (i + Math.random() * 0.6)) / n;
        this.lines.push({ a, len: len * rand(0.6, 1.2), off: rand(2, 5) });
      }
    }

    update(dt) {
      this.time += dt;
      return this.time < this.life;
    }

    render(ctx, ox, oy) {
      const k = this.time / this.life;
      ctx.fillStyle = this.color;
      for (const l of this.lines) {
        const r0 = l.off + l.len * k * 1.2, r1 = r0 + l.len * (1 - k);
        const steps = Math.max(1, Math.round(r1 - r0));
        const ca = Math.cos(l.a), sa = Math.sin(l.a);
        for (let s = 0; s <= steps; s++) {
          const r = r0 + s;
          ctx.fillRect(Math.round(this.x + ox + ca * r), Math.round(this.y + oy + sa * r), 1, 1);
        }
      }
    }
  }

  class Ring {
    constructor(x, y, r0, r1, thickness, life, color, layer = 'glow') {
      Object.assign(this, { x, y, r0, r1, thickness, life, color, layer, time: 0 });
    }

    update(dt) {
      this.time += dt;
      return this.time < this.life;
    }

    render(ctx, ox, oy) {
      const k = this.time / this.life;
      const e = 1 - (1 - k) * (1 - k);
      const style = NT.Transitions.ditherStyle(ctx, 1 - k * k, this.color);
      if (!style) return;
      ctx.fillStyle = style;
      ring(ctx, this.x + ox, this.y + oy, this.r0 + (this.r1 - this.r0) * e, Math.max(1, Math.round(this.thickness * (1 - k * 0.7))));
    }
  }

  /** A dash trail: a line from where you were to where you are, fading from the tail. */
  class StreakLine {
    constructor(x0, x1, y, color, life = 0.22) {
      Object.assign(this, { x0, x1, y, color, life, time: 0, layer: 'glow' });
    }

    update(dt) {
      this.time += dt;
      return this.time < this.life;
    }

    render(ctx, ox, oy) {
      const k = this.time / this.life;
      const from = this.x0 + (this.x1 - this.x0) * Math.min(1, k * 1.4);
      const a = Math.round(Math.min(from, this.x1) + ox), b = Math.round(Math.max(from, this.x1) + ox);
      if (b - a < 1) return;
      const y = Math.round(this.y + oy);
      ctx.fillStyle = NT.Transitions.ditherStyle(ctx, 1 - k * 0.6, this.color) || this.color;
      ctx.fillRect(a, y - 1, b - a, 3);
      ctx.fillStyle = '#ffffff';
      if (k < 0.6) ctx.fillRect(a, y, b - a, 1);
    }
  }

  /** A frame of the player's sprite, left behind in one color (under the player, so it never tints them). */
  class Afterimage {
    constructor(frame, x, y, life, alpha = 0.55) {
      Object.assign(this, { frame, x, y, life, alpha, time: 0, layer: 'trail' });
    }

    update(dt) {
      this.time += dt;
      return this.time < this.life;
    }

    render(ctx, ox, oy) {
      const f = this.frame;
      if (!f || !f.canvas) return;
      ctx.save();
      ctx.globalAlpha = this.alpha * (1 - this.time / this.life);
      ctx.drawImage(f.canvas, Math.round(this.x + ox - f.ax), Math.round(this.y + oy - 1 - f.ay));
      ctx.restore();
    }
  }

  /** A horizontal magic beam that thins out. */
  class Beam {
    constructor(x0, x1, y, opts = {}) {
      this.x0 = Math.min(x0, x1);
      this.x1 = Math.max(x0, x1);
      this.y = y;
      this.thick = opts.thick || 5;
      this.life = opts.life || 0.2;
      this.colors = opts.colors || ['#5b2fa8', '#9b6bff', '#e6d6ff', '#ffffff'];
      this.time = 0;
      this.layer = 'glow';
      this.seed = Math.random() * 100;
    }

    update(dt) {
      this.time += dt;
      return this.time < this.life;
    }

    render(ctx, ox, oy) {
      const k = this.time / this.life;
      const t = Math.max(1, Math.round(this.thick * (1 - k * 0.8)));
      const y = Math.round(this.y + oy);
      const x0 = Math.round(this.x0 + ox), x1 = Math.round(this.x1 + ox);
      const half = Math.floor(t / 2);
      const [outer, mid, inner, core] = this.colors;
      ctx.fillStyle = NT.Transitions.ditherStyle(ctx, 1 - k, outer) || outer;
      ctx.fillRect(x0, y - half - 1, x1 - x0, t + 2);
      ctx.fillStyle = mid;
      ctx.fillRect(x0, y - half, x1 - x0, t);
      ctx.fillStyle = inner;
      if (t > 2) ctx.fillRect(x0, y - half + 1, x1 - x0, t - 2);
      ctx.fillStyle = core;
      ctx.fillRect(x0, y, x1 - x0, 1);
      // crackle along the edges
      ctx.fillStyle = inner;
      const frame = Math.floor(this.time * 40);
      for (let x = x0; x < x1; x += 3) {
        const h = NT.Utils.hash2(x, frame + this.seed);
        if (h < 0.35) ctx.fillRect(x, y - half - 2 - (h < 0.12 ? 1 : 0), 1, 1);
        else if (h > 0.7) ctx.fillRect(x, y + t - half + 1 + (h > 0.9 ? 1 : 0), 1, 1);
      }
    }
  }

  /** A beam between any two points (the mage's turrets): outer glow, inner line, a white core. */
  class LineBeam {
    constructor(x0, y0, x1, y1, colors, life = 0.18) {
      Object.assign(this, { x0, y0, x1, y1, colors, life, time: 0, layer: 'glow' });
    }

    update(dt) {
      this.time += dt;
      return this.time < this.life;
    }

    render(ctx, ox, oy) {
      const k = this.time / this.life;
      const dx = this.x1 - this.x0, dy = this.y1 - this.y0;
      const steps = Math.max(1, Math.round(Math.max(Math.abs(dx), Math.abs(dy))));
      const pass = (style, size) => {
        if (!style) return;
        ctx.fillStyle = style;
        const h = Math.floor(size / 2);
        for (let i = 0; i <= steps; i++) ctx.fillRect(Math.round(this.x0 + (dx * i) / steps + ox) - h, Math.round(this.y0 + (dy * i) / steps + oy) - h, size, size);
      };
      pass(NT.Transitions.ditherStyle(ctx, 1 - k, this.colors[0]), k < 0.5 ? 3 : 2);
      pass(this.colors[1], k < 0.5 ? 2 : 1);
      if (k < 0.55) pass(this.colors[2], 1);
    }
  }

  /** Wind wrapping round someone while they charge: three streaks circling them, faster as it builds. */
  class WindVortex {
    constructor(owner) {
      Object.assign(this, { owner, power: 0, spin: 0, done: false, fade: 0, layer: 'glow' });
    }

    update(dt) {
      this.spin += dt * (4 + this.power * 10);
      if (this.ability && this.owner.ability !== this.ability) this.done = true; // interrupted
      if (this.done) this.fade += dt * 5;
      return this.fade < 1;
    }

    render(ctx, ox, oy) {
      const o = this.owner;
      const cx = o.x + ox, cy = o.y + oy - 17;
      const rx = 15 + this.power * 8, ry = 7 + this.power * 3;
      for (let k = 0; k < 3; k++) {
        const a0 = this.spin + (k * Math.PI * 2) / 3;
        for (let j = 0; j < 15; j++) {
          const a = a0 - j * 0.09;
          const x = Math.round(cx + Math.cos(a) * rx), y = Math.round(cy + Math.sin(a) * ry + Math.sin(a * 2 + k) * 3 - k * 4 + 4);
          const style = j < 3 && this.fade < 0.5 ? '#ffffff' : NT.Transitions.ditherStyle(ctx, (1 - j / 15) * (1 - this.fade) * (0.55 + this.power * 0.45), j < 7 ? '#cff8ee' : '#7fe0cc');
          if (!style) continue;
          ctx.fillStyle = style;
          ctx.fillRect(x, y, j < 4 ? 2 : 1, 1);
        }
      }
    }
  }

  /** A slice of a flat circle - a blade swinging round level with the floor: an elliptical arc that fades. */
  class SpinArc {
    constructor(cx, cy, r, a0, a1, face, colors, life = 0.14) {
      Object.assign(this, { cx, cy, r, a0, a1, face, colors, life, time: 0, layer: 'glow' });
    }

    update(dt) {
      this.time += dt;
      return this.time < this.life;
    }

    render(ctx, ox, oy) {
      const k = this.time / this.life;
      const steps = Math.max(2, Math.ceil(Math.abs(this.a1 - this.a0) / 0.05));
      const style = NT.Transitions.ditherStyle(ctx, 1 - k, k < 0.3 ? this.colors[2] : this.colors[1]) || this.colors[1];
      ctx.fillStyle = style;
      for (let i = 0; i <= steps; i++) {
        const a = this.a0 + ((this.a1 - this.a0) * i) / steps;
        const x = Math.round(this.cx + ox + this.face * Math.cos(a) * this.r), y = Math.round(this.cy + oy + Math.sin(a) * this.r * 0.28);
        ctx.fillRect(x, y - 1, 2, Math.sin(a) > 0 ? 3 : 2); // thicker on the near side
      }
    }
  }

  /** Damage numbers (and little labels like "parry!"). */
  class Label {
    constructor(x, y, text, opts = {}) {
      this.x = x;
      this.y = y;
      this.text = text;
      this.color = opts.color || '#ffffff';
      this.big = !!opts.big;
      this.life = opts.life || 0.75;
      this.vy = opts.vy !== undefined ? opts.vy : -70;
      this.vx = opts.vx || 0;
      this.time = 0;
      this.layer = 'glow';
    }

    update(dt) {
      this.time += dt;
      this.y += this.vy * dt;
      this.x += this.vx * dt;
      this.vy += 160 * dt;
      if (this.vy > 10) this.vy = 10;
      return this.time < this.life;
    }

    render(ctx, ox, oy) {
      const font = this.big ? NT.Fonts.large : NT.Fonts.small;
      const k = this.time / this.life;
      const shake = this.big && this.time < 0.12 ? Math.round(Math.sin(this.time * 90) * 1) : 0;
      ctx.save();
      if (k > 0.7) ctx.globalAlpha = 1 - (k - 0.7) / 0.3;
      font.draw(ctx, this.text, Math.round(this.x + ox + shake), Math.round(this.y + oy), { color: this.color, outline: '#1b1420', outlineDiagonal: this.big, align: 'center' });
      ctx.restore();
    }
  }

  /** Whole-screen flash, dithered. */
  class Flash {
    constructor(color, amount, life) {
      Object.assign(this, { color, amount, life, time: 0, layer: 'glow' });
    }

    update(dt) {
      this.time += dt;
      return this.time < this.life;
    }

    render(ctx) {
      NT.Transitions.ditherFade(ctx, this.amount * (1 - this.time / this.life), this.color);
    }
  }

  // --- the manager ---------------------------------------------------------------

  class VFX {
    constructor(game) {
      this.game = game;
      this.items = [];
      this.particles = new NT.ParticleSystem(900);
      // what gets kicked up off the ground here (the facility's grey dust; out in the desert it's sand)
      this.dustColor = ['#9a8f9e', '#6f6680', '#4a4258'];
      this.debrisColor = ['#e4e8ee', '#9aa3b4', '#5a6272'];
    }

    get quality() {
      return this.game.quality;
    }

    add(effect) {
      this.items.push(effect);
      return effect;
    }

    clear() {
      this.items.length = 0;
      this.particles.clear();
    }

    update(dt) {
      this.particles.density = this.quality.particleDensity;
      this.particles.update(dt);
      let w = 0;
      for (let i = 0; i < this.items.length; i++) {
        const e = this.items[i];
        if (e.update(dt)) this.items[w++] = e;
      }
      this.items.length = w;
    }

    /** layer: 'back' | 'trail' (afterimages, just under the player) | 'front' | 'glow' */
    render(ctx, ox, oy, layer) {
      for (const e of this.items) if (e.layer === layer) e.render(ctx, ox, oy);
      if (layer === 'front') this.particles.render(ctx, ox, oy, 0);
      if (layer === 'glow') this.particles.render(ctx, ox, oy, 1);
    }

    // --- recipes --------------------------------------------------------------------

    /** A weapon swing: crescent from a0 to a1 around (x, y). */
    slash(x, y, facing, { r = 18, w = 6, a0 = -150, a1 = 20, colors = ['#2a5fd8', '#8fb8ff', '#ffffff'], frames = 4, fps = 34 } = {}) {
      if (!this.quality.effects && frames > 2) frames = 2;
      const f = crescent(r, w, a0, a1, colors, frames);
      return this.add(new Frames(f, x, y, { flip: facing < 0, fps }));
    }

    /** Wind: a handful of streaks flying off a fist or foot. */
    wind(x, y, facing, { n = 4, color = '#e8f0ff', speed = 220, len = 9, spread = 5 } = {}) {
      const count = Math.max(1, Math.round(n * (this.quality.particles === 'off' ? 0.5 : 1)));
      for (let i = 0; i < count; i++) {
        this.add(new Streak(x - facing * rand(0, 6), y + rand(-spread, spread), facing * speed * rand(0.7, 1.3), len * rand(0.6, 1.3), rand(0.1, 0.22), i % 2 ? color : '#ffffff'));
      }
    }

    /** Wind going straight up (dirY -1) or down (1): launchers, slams. */
    windV(x, y, dirY, { n = 5, color = '#e8f0ff', speed = 240, len = 10, spread = 6 } = {}) {
      const count = Math.max(1, Math.round(n * (this.quality.particles === 'off' ? 0.5 : 1)));
      for (let i = 0; i < count; i++) {
        this.add(new VStreak(x + rand(-spread, spread), y - dirY * rand(0, 6), dirY * speed * rand(0.7, 1.3), len * rand(0.6, 1.3), rand(0.12, 0.24), i % 2 ? color : '#ffffff'));
      }
    }

    /** Something crashes into the floor: a flat shockwave both ways, dust, debris, lines up. */
    quake(x, y, { r = 44, color = '#ffffff', dust = this.dustColor, debris = this.debrisColor } = {}) {
      this.add(new GroundRing(x, y, r, 0.34, color, 3));
      this.add(new GroundRing(x, y, r * 0.55, 0.24, '#ffffff', 2));
      this.add(new Burst(x, y - 2, 7, 12, color, 0.18, Math.PI * 0.9, -Math.PI / 2));
      const n = this.quality.particles === 'off' ? 4 : 12;
      for (let i = 0; i < n; i++) {
        const side = i % 2 ? 1 : -1;
        this.particles.spawn({
          x: x + side * rand(2, 10), y: y - rand(0, 3), vx: side * rand(60, 170), vy: -rand(6, 34), ay: 40, drag: 3.2,
          life: rand(0.35, 0.7), colors: dust, size: pick([1, 2, 2, 3]), layer: 0,
        });
      }
      for (let i = 0; i < n * 0.7; i++) {
        this.particles.spawn({
          x: x + rand(-8, 8), y: y - 2, vx: rand(-90, 90), vy: -rand(90, 210), ay: 640, drag: 0.6,
          life: rand(0.4, 0.75), colors: debris, size: pick([1, 1, 2]), layer: 0,
        });
      }
    }

    /** A guard giving way: shards flying out of the block, a crack star, a ring. */
    shatter(x, y, facing, colors) {
      this.add(new Frames(star(8, ['#ffffff', colors[1], '#1b1420']), x, y, { fps: 22 }));
      this.add(new Ring(x, y, 3, 20, 3, 0.24, colors[1]));
      this.add(new Burst(x, y, 9, 10, '#ffffff', 0.16));
      const n = this.quality.particles === 'off' ? 5 : 14;
      for (let i = 0; i < n; i++) {
        const a = (facing > 0 ? Math.PI : 0) + rand(-1.4, 1.4);
        const v = rand(70, 190);
        this.particles.spawn({
          x: x + rand(-3, 3), y: y + rand(-8, 8), vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, ay: 520, drag: 1.2,
          life: rand(0.3, 0.6), colors: ['#ffffff', colors[1], colors[0]], size: pick([1, 2, 2]), layer: 1,
        });
      }
    }

    /** The air "pop" ring at a fist. */
    pop(x, y, color = '#ffffff', r = 6) {
      this.add(new Ring(x, y, 2, r, 2, 0.12, color));
    }

    /** Something got hit: star, burst lines, sparks. */
    impact(x, y, facing, { size = 7, colors = ['#ffffff', '#ffe27a', '#1b1420'], lines = 7, lineColor = '#fff4c8', sparks = 10, sparkColors = ['#ffffff', '#ffe27a', '#ff9a3a', '#c84a1a'], heavy = false } = {}) {
      this.add(new Frames(star(size, colors), x, y, { fps: 26 }));
      this.add(new Burst(x, y, lines, heavy ? 12 : 8, lineColor, heavy ? 0.18 : 0.13));
      this.sparks(x, y, facing, sparks, sparkColors, heavy ? 1.4 : 1);
      if (heavy) this.add(new Ring(x, y, 3, 16, 3, 0.2, lineColor));
    }

    sparks(x, y, facing, n, colors, power = 1) {
      for (let i = 0; i < n; i++) {
        const a = (facing > 0 ? 0 : Math.PI) + rand(-1.1, 1.1) - 0.35;
        const v = rand(60, 200) * power;
        this.particles.spawn({
          x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, ay: 420, drag: 2,
          life: rand(0.18, 0.45), colors, size: 1, layer: 1,
        });
      }
    }

    dust(x, y, n = 6, { spread = 8, up = 20, color = this.dustColor } = {}) {
      for (let i = 0; i < n; i++) {
        this.particles.spawn({
          x: x + rand(-spread, spread), y: y - rand(0, 3), vx: rand(-30, 30), vy: -rand(5, up), ay: 30, drag: 3,
          life: rand(0.25, 0.5), colors: color, size: pick([1, 2, 2]), layer: 0,
        });
      }
    }

    ring(x, y, r0, r1, thickness, life, color, layer) {
      return this.add(new Ring(x, y, r0, r1, thickness, life, color, layer));
    }

    burst(x, y, n, len, color, life, spread, dir) {
      return this.add(new Burst(x, y, n, len, color, life, spread, dir));
    }

    afterimage(frame, x, y, life = 0.22, alpha = 0.55) {
      return this.add(new Afterimage(frame, x, y, life, alpha));
    }

    beam(x0, x1, y, opts) {
      return this.add(new Beam(x0, x1, y, opts));
    }

    number(x, y, amount, crit = false) {
      return this.add(new Label(x + rand(-4, 4), y, String(amount) + (crit ? '!' : ''), {
        color: crit ? '#ffe27a' : '#ffffff', big: crit, vx: rand(-12, 12), life: crit ? 0.9 : 0.7,
      }));
    }

    label(x, y, text, color = '#ffffff', big = false) {
      return this.add(new Label(x, y, text, { color, big, life: 1, vy: -40 }));
    }

    flash(color, amount = 0.3, life = 0.12) {
      if (!this.quality.effects) return null;
      return this.add(new Flash(color, amount, life));
    }

    /** Twinkles that drift up (pickups, level ups, charge-ups). */
    twinkle(x, y, n, colors, spread = 10) {
      for (let i = 0; i < n; i++) {
        this.particles.spawn({
          x: x + rand(-spread, spread), y: y + rand(-spread, spread * 0.5), vx: rand(-15, 15), vy: -rand(20, 60), drag: 1.5,
          life: rand(0.4, 0.9), colors, size: pick([1, 1, 2]), layer: 1,
        });
      }
    }

    /** Particles pulled into a point (charging up). */
    gather(x, y, n, colors, radius = 16) {
      for (let i = 0; i < n; i++) {
        const a = rand(0, Math.PI * 2), r = rand(radius * 0.6, radius);
        const life = rand(0.18, 0.3);
        this.particles.spawn({
          x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, vx: (-Math.cos(a) * r) / life, vy: (-Math.sin(a) * r) / life,
          life, colors, size: 1, layer: 1,
        });
      }
    }
  }

  /**
   * A column of red light (koa's blast): a dithered halo, a red body that ripples, a white-hot core.
   * `amount` (0..1) is how much of it is left; `width` its half-width at full strength. Added onto
   * what's behind it by default (a dark room); `solid` paints it instead (daylight).
   */
  function pillar(ctx, x, top, bottom, amount, time, { width = 20, solid = false } = {}) {
    if (amount <= 0) return;
    const w = width * (0.3 + amount * 0.7);
    ctx.save();
    if (!solid) ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(1, amount * 1.4);
    const halo = NT.Transitions.ditherStyle(ctx, 0.5, solid ? '#d8352a' : '#9a1a14');
    x = Math.round(x);
    for (let y = Math.round(top); y < bottom; y += 2) {
      const wob = Math.round(Math.sin(y * 0.21 + time * 26) * 2);
      const hw = Math.round(w + wob), core = Math.max(1, Math.round(w / 3 + wob * 0.5));
      if (halo) {
        ctx.fillStyle = halo;
        ctx.fillRect(x - hw - 5, y, (hw + 5) * 2, 2);
      }
      ctx.fillStyle = '#ff3a2a';
      ctx.fillRect(x - hw, y, hw * 2, 2);
      ctx.fillStyle = '#ffb0a0';
      ctx.fillRect(x - core, y, core * 2, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x - Math.max(1, core - 2), y, Math.max(1, core - 2) * 2, 2);
    }
    ctx.restore();
  }

  VFX.pillar = pillar;
  VFX.crescent = crescent;
  VFX.star = star;
  VFX.fillRing = ring;
  VFX.flatRing = flatRing;
  VFX.FramesType = Frames;
  VFX.LineBeam = LineBeam;
  VFX.GroundRing = GroundRing;
  VFX.WindVortex = WindVortex;
  VFX.SpinArc = SpinArc;
  VFX.Streak = Streak;
  VFX.StreakLine = StreakLine;
  VFX.Ring = Ring;
  NT.VFX = VFX;
})(window.NT);
