/*
 * Status effects on things you hit (the dummy for now, enemies later):
 *   stun     can't act; stars circle its head
 *   shock    a short stun with sparks crackling over it (lightning)
 *   confuse  its attacks go the wrong way; a question mark and swirls
 *   burn     takes damage every half second; flames
 *   slow     everything it does takes twice as long; frost
 * A new dose of an effect keeps whichever lasts longer.
 *
 * The owner provides x, y (feet), height, play, and burnHit(amount).
 */
(function (NT) {
  'use strict';

  const { rand, pick } = NT.Utils;

  const INFO = {
    stun: { label: 'stunned!', color: '#ffe27a', sound: 'stun' },
    shock: { label: 'shocked!', color: '#fff6a0', sound: 'shock' },
    confuse: { label: 'confused?', color: '#9ff2e0', sound: 'confuse' },
    burn: { label: 'burning!', color: '#ff9a3a', sound: 'burn' },
    slow: { label: 'slowed', color: '#9fd8ff', sound: 'freeze' },
  };

  class Status {
    constructor(owner) {
      this.owner = owner;
      this.t = { stun: 0, shock: 0, confuse: 0, burn: 0, slow: 0 };
      this.burnTick = 0;
      this.time = 0;
    }

    apply(effects) {
      const o = this.owner, v = o.play.vfx;
      let line = 0;
      for (const k in effects) {
        if (!(k in this.t) || !(effects[k] > 0)) continue;
        const fresh = this.t[k] <= 0;
        this.t[k] = Math.max(this.t[k], effects[k]);
        if (k === 'burn' && fresh) this.burnTick = 0.5;
        if (!fresh) continue;
        v.label(o.x, o.y - o.height - 14 - line * 9, INFO[k].label, INFO[k].color);
        o.play.game.audio.play(INFO[k].sound);
        line++;
      }
    }

    has(k) {
      return this.t[k] > 0;
    }

    /** Stunned or shocked: it can't do anything. */
    get disabled() {
      return this.t.stun > 0 || this.t.shock > 0;
    }

    /** How fast it does things (slowed: half speed). */
    get pace() {
      return this.t.slow > 0 ? 0.5 : 1;
    }

    clear() {
      for (const k in this.t) this.t[k] = 0;
    }

    update(dt) {
      const o = this.owner, v = o.play.vfx;
      this.time += dt;
      for (const k in this.t) this.t[k] = Math.max(0, this.t[k] - dt);
      const top = o.y - o.height;
      if (this.t.burn > 0) {
        this.burnTick -= dt;
        if (this.burnTick <= 0) {
          this.burnTick = 0.5;
          o.burnHit(2);
        }
        if (Math.random() < dt * 40) {
          v.particles.spawn({
            x: o.x + rand(-7, 7), y: o.y - rand(4, o.height - 6), vx: rand(-8, 8), vy: -rand(30, 60), drag: 1,
            life: rand(0.25, 0.5), colors: ['#fff0a0', '#ffb04a', '#e2483c', '#5a2a1a'], size: pick([1, 1, 2]), layer: 1,
          });
        }
      }
      if (this.t.slow > 0 && Math.random() < dt * 14) {
        v.particles.spawn({
          x: o.x + rand(-10, 10), y: top + rand(0, o.height), vx: rand(-6, 6), vy: rand(4, 14), drag: 1,
          life: rand(0.4, 0.8), colors: ['#ffffff', '#cfeeff', '#9fd8ff'], size: 1, layer: 1,
        });
      }
      if (this.t.confuse > 0 && Math.random() < dt * 6) v.twinkle(o.x, top - 4, 1, ['#ffffff', '#9ff2e0'], 6);
    }

    /** Drawn after the lighting: stars, sparks, the question mark. */
    renderGlow(ctx, ox, oy) {
      const o = this.owner;
      const cx = Math.round(o.x + ox), top = Math.round(o.y - o.height + oy);
      if (this.disabled) {
        // stars going round above its head
        for (let k = 0; k < 3; k++) {
          const a = this.time * 5 + (k * Math.PI * 2) / 3;
          const x = Math.round(cx + Math.cos(a) * 10), y = Math.round(top - 5 + Math.sin(a) * 3);
          ctx.fillStyle = Math.sin(a) > 0 ? '#ffe27a' : '#c9a23a';
          ctx.fillRect(x - 1, y, 3, 1);
          ctx.fillRect(x, y - 1, 1, 3);
          if (Math.sin(a) > 0) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }
      if (this.t.shock > 0) {
        // a few zigzags crackling over it, new ones every frame
        ctx.fillStyle = Math.floor(this.time * 30) % 2 ? '#ffffff' : '#fff27a';
        for (let k = 0; k < 2; k++) {
          let x = cx + rand(-9, 9), y = top + rand(0, o.height - 10);
          for (let s = 0; s < 5; s++) {
            ctx.fillRect(Math.round(x), Math.round(y), 1, 2);
            x += rand(-2.5, 2.5);
            y += 2;
          }
        }
      }
      if (this.t.confuse > 0) {
        const bob = Math.round(Math.sin(this.time * 6) * 2);
        NT.Fonts.small.draw(ctx, '?', cx + 1, top - 15 + bob, { color: '#9ff2e0', outline: '#1b1420', align: 'center' });
        for (let k = 0; k < 2; k++) {
          const a = -this.time * 7 + k * Math.PI;
          ctx.fillStyle = k ? '#ffffff' : '#9ff2e0';
          ctx.fillRect(Math.round(cx + Math.cos(a) * 7), Math.round(top - 8 + Math.sin(a) * 2), 1, 1);
        }
      }
    }
  }

  Status.INFO = INFO;
  NT.Status = Status;
})(window.NT);
