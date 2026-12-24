/*
 * Pooled particle system. Particles are tiny pixel rectangles (or small
 * sprites) snapped to the pixel grid. `density` follows the particle setting
 * (off / low / high); `force: true` bypasses it for story-critical bits.
 */
(function (NT) {
  'use strict';

  const DEFAULTS = {
    x: 0, y: 0, vx: 0, vy: 0, ax: 0, ay: 0, drag: 0,
    life: 1, size: 1, w: 0, h: 0, color: '#ffffff', colors: null,
    fade: false, sprite: null, layer: 0, wobble: 0, wobbleSpeed: 4,
    floor: Infinity, bounce: 0, text: null, textColor: null,
  };

  class ParticleSystem {
    constructor(max = 700) {
      this.max = max;
      this.alive = [];
      this.pool = [];
      this.density = 1;
    }

    spawn(opts) {
      if (!opts.force && (this.density <= 0 || Math.random() > this.density)) return null;
      if (this.alive.length >= this.max) return null;
      const p = this.pool.pop() || {};
      Object.assign(p, DEFAULTS, opts);
      p.age = 0;
      p.seed = Math.random() * 100;
      this.alive.push(p);
      return p;
    }

    clear() {
      for (const p of this.alive) this.pool.push(p);
      this.alive.length = 0;
    }

    update(dt) {
      const list = this.alive;
      let write = 0;
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        p.age += dt;
        if (p.age >= p.life) {
          this.pool.push(p);
          continue;
        }
        p.vx += p.ax * dt;
        p.vy += p.ay * dt;
        if (p.drag) {
          const k = Math.max(0, 1 - p.drag * dt);
          p.vx *= k;
          p.vy *= k;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.y > p.floor) {
          p.y = p.floor;
          p.vy = -p.vy * p.bounce;
          p.vx *= 0.6;
        }
        list[write++] = p;
      }
      list.length = write;
    }

    render(ctx, ox = 0, oy = 0, layer = 0) {
      for (const p of this.alive) {
        if (p.layer !== layer) continue;
        const t = p.age / p.life;
        const wob = p.wobble ? Math.sin(p.age * p.wobbleSpeed + p.seed) * p.wobble : 0;
        const x = Math.round(p.x + wob + ox);
        const y = Math.round(p.y + oy);
        if (p.sprite) {
          ctx.drawImage(p.sprite, x - (p.sprite.width >> 1), y - (p.sprite.height >> 1));
          continue;
        }
        if (p.text) {
          NT.Fonts.small.draw(ctx, p.text, x, y, { color: p.textColor || p.color, align: 'center' });
          continue;
        }
        let color = p.color;
        if (p.colors) color = p.colors[Math.min(p.colors.length - 1, Math.floor(t * p.colors.length))];
        ctx.fillStyle = color;
        if (p.fade && t > 0.6) ctx.globalAlpha = 1 - (t - 0.6) / 0.4;
        ctx.fillRect(x, y, p.w || p.size, p.h || p.size);
        ctx.globalAlpha = 1;
      }
    }
  }

  NT.ParticleSystem = ParticleSystem;
})(window.NT);
