/*
 * Things the mage summons: arcane turrets. Two floating crystals that circle
 * round the mage wherever they go, pick a random element for every shot and
 * beam the nearest target with it:
 *   fire       burns (damage over time)
 *   ice        slows it right down
 *   lightning  shocks it (a short stun)
 * They behave like projectiles (update / render / renderGlow) and live in
 * the same list.
 */
(function (NT) {
  'use strict';

  const { clamp, pick, rand } = NT.Utils;

  const ELEMENTS = {
    fire: { colors: ['#c84a1a', '#ff9a3a', '#fff0a0'], status: { burn: 3 }, sound: 'turretFire' },
    ice: { colors: ['#3a6ad8', '#9fd8ff', '#ffffff'], status: { slow: 3 }, sound: 'turretIce' },
    lightning: { colors: ['#b08a1a', '#fff27a', '#ffffff'], status: { shock: 0.7 }, sound: 'turretSpark' },
  };
  const NAMES = Object.keys(ELEMENTS);

  class Turret {
    /** phase: where on its orbit round the owner it starts (the two sit opposite each other). */
    constructor(play, owner, x, y, delay, life, phase) {
      this.play = play;
      this.owner = owner;
      this.x = x;
      this.y = y;
      this.phase = phase;
      this.next = delay;
      this.life = life;
      this.time = 0;
      this.element = pick(NAMES);
      this.kick = 0;
      this.seed = rand(0, 6);
      play.vfx.ring(x, y, 2, 14, 2, 0.24, '#d6abff');
      play.vfx.twinkle(x, y, 8, ['#ffffff', '#d6abff', '#9a50e6'], 6);
    }

    get bob() {
      return Math.round(Math.sin(this.time * 3 + this.seed) * 1.5);
    }

    /** Circling above and around the mage (leaning the way they face), eased so they trail behind when you move. */
    follow(dt) {
      const o = this.owner;
      const a = this.time * 1.7 + this.phase;
      const tx = o.x + Math.cos(a) * 22 + o.facing * 4, ty = o.y - 34 + Math.sin(a) * 7;
      const k = Math.min(1, dt * 5);
      const px = this.x;
      this.x += (tx - this.x) * k;
      this.y += (ty - this.y) * k;
      // a faint trail when they're hurrying to catch up
      if (Math.abs(this.x - px) > 1.2 && Math.random() < 0.5) this.play.vfx.twinkle(this.x, this.y, 1, ['#d6abff', '#9a50e6'], 2);
    }

    update(dt) {
      this.time += dt;
      this.kick = Math.max(0, this.kick - dt * 6);
      this.follow(dt);
      let best = null, bd = 210;
      for (const t of this.play.targets()) {
        const d = Math.hypot(t.x - this.x, t.y - 24 - this.y);
        if (d < bd) {
          bd = d;
          best = t;
        }
      }
      this.next -= dt;
      if (this.next <= 0) {
        if (best && this.time < this.life - 0.3) {
          this.fire(best);
          this.next = 1.15;
        } else {
          this.next = 0.2;
        }
      }
      if (this.time >= this.life) {
        this.play.vfx.ring(this.x, this.y, 2, 10, 2, 0.2, '#d6abff');
        this.play.vfx.twinkle(this.x, this.y, 6, ['#ffffff', '#d6abff'], 5);
        return false;
      }
      return true;
    }

    fire(t) {
      const E = ELEMENTS[this.element];
      const v = this.play.vfx;
      const r = t.hurtbox();
      const sy = this.y + this.bob;
      const tx = clamp(this.x, r.x + 2, r.x + r.w - 2), ty = clamp(sy, r.y + 6, r.y + r.h - 8);
      v.add(new NT.VFX.LineBeam(this.x, sy, tx, ty, E.colors));
      v.burst(tx, ty, 6, 7, E.colors[1], 0.12);
      v.ring(this.x, sy, 1, 7, 1, 0.12, E.colors[1]);
      this.owner.strikeTarget(t, 4, { point: { x: tx, y: ty }, kb: 15, hitstop: 0.02, sound: E.sound, dir: tx >= this.x ? 1 : -1, status: E.status, magic: true });
      this.kick = 1;
      this.element = pick(NAMES); // the next shot is a surprise too
    }

    render() {}

    renderGlow(ctx, ox, oy) {
      const fadeOut = this.life - this.time;
      if (fadeOut < 1 && Math.floor(this.time * 16) % 2) return; // blinks out at the end
      const grow = Math.min(1, this.time / 0.2);
      const x = Math.round(this.x + ox), y = Math.round(this.y + oy + this.bob - this.kick);
      const E = ELEMENTS[this.element];
      // a little rune ring spinning underneath
      ctx.fillStyle = '#9a50e6';
      for (let k = 0; k < 6; k++) {
        const a = this.time * 2.5 + (k * Math.PI) / 3;
        ctx.fillRect(Math.round(x + Math.cos(a) * 7), Math.round(y + 9 + Math.sin(a) * 2), 1, 1);
      }
      // the crystal: a diamond with a lit edge and a core in the colour of its next shot
      const rows = [1, 3, 5, 7, 7, 5, 5, 3, 3, 1].slice(0, Math.max(2, Math.round(10 * grow)));
      rows.forEach((w, i) => {
        const yy = y - 6 + i;
        ctx.fillStyle = '#5a2a8a';
        ctx.fillRect(x - Math.floor(w / 2), yy, w, 1);
        ctx.fillStyle = '#c9a2ff';
        ctx.fillRect(x - Math.floor(w / 2), yy, 1, 1);
      });
      if (grow >= 1) {
        const ready = this.next < 0.2;
        ctx.fillStyle = ready && Math.floor(this.time * 30) % 2 ? '#ffffff' : E.colors[1];
        ctx.fillRect(x - 1, y - 2, 3, 3);
        ctx.fillStyle = E.colors[2];
        ctx.fillRect(x, y - 2, 1, 1);
      }
    }
  }

  Turret.ELEMENTS = ELEMENTS;
  NT.Summons = { Turret };
})(window.NT);
