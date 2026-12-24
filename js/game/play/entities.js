/*
 * The entities on the great desert wall (the "unhumanoid-looking" things that ambushed draxal; art:
 * js/art/entity-art.js). Draxal's warning holds: they know how to block.
 *
 *   guard     stalking you or standing, its arms are crossed up in front of it, claws spread: anything
 *             that hits it from the front glances off (no damage). Heavy hits wear the guard down, and
 *             the third one breaks it (stunned a moment).
 *   around    it's slow to turn round: get behind it (jump over, dash through) and it's wide open. It's
 *             open, too, while it winds up, slashes, recovers from a slash, or leaps.
 *   attacks   up close, a wind-up then a raking slash; further off, a crouch and a leap, claws first.
 *
 * Entity extends the desert creatures' base (js/game/play/desert-foes.js): launches, juggles, slams and
 * status effects all work on it once you're past its guard.
 */
(function (NT) {
  'use strict';

  const { clamp, rand } = NT.Utils;
  const A = NT.EntityArt;
  const { DesertFoe } = NT.DesertFoes;

  const ENTITY = { hp: 120, xp: 110, walk: 32, reach: 30, leap: [70, 150], turn: 0.45 };

  class Entity extends DesertFoe {
    constructor(play, o) {
      super(play, o, { w: 12, h: 40, hp: ENTITY.hp, xp: ENTITY.xp });
      this.kind = 'entity';
      this.launchScale = 0.85;
      this.landSound = 'bodyLand';
      this.slashCd = rand(0.8, 1.6);
      this.leapCd = rand(2, 3.5);
      this.turnTime = 0;
      this.guardHits = 0;
      this.blockFlash = 0;
      this.walked = 0;
      this.setState('idle');
    }

    /** Its guard is up while it's stalking you or standing there. */
    guardUp() {
      return !this.dead && !this.air && !this.status.disabled && (this.state === 'idle' || this.state === 'engage');
    }

    /** Hit. From the front with its guard up, it's blocked; otherwise it lands (returns 'blocked' or nothing). */
    hit(h) {
      if (this.gone || (this.dead && !this.air)) return;
      const fromFront = h.dir === -this.facing;
      if (this.guardUp() && fromFront && !h.burn) {
        this.block(h);
        return 'blocked';
      }
      super.hit(h);
    }

    /** Blocked: a clang off the claws, pushed back a little; heavy hits wear the guard down, and the third breaks it. */
    block(h) {
      const v = this.play.vfx;
      if (!this.alerted) this.alert(true);
      this.blockFlash = 0.15;
      this.shake = 0.08;
      this.body.vx = h.dir * Math.min(60, (h.kb || 60) * 0.3);
      const at = { x: this.x + this.facing * 10, y: this.y - 30 };
      v.sparks(at.x, at.y, this.facing, 7, ['#ffffff', '#f2ecdc', '#7cf0c8', '#3ab890']);
      v.ring(at.x, at.y, 1, 9, 1, 0.12, '#e8fff4');
      this.game.audio.play('entityBlock', { pitch: rand(0.92, 1.08) });
      this.guardHits += h.heavy || h.crit ? 1 : 0.34;
      if (this.guardHits >= 3) {
        // its guard breaks: stunned, wide open
        this.guardHits = 0;
        this.status.apply({ stun: 1.3 });
        this.setState('hurt');
        this.hurtTime = 1.3;
        v.label(this.x, this.y - 50, 'guard broken!', '#ffe27a', true);
        v.burst(at.x, at.y, 10, 12, '#7cf0c8', 0.2);
        this.game.audio.play('guardBreak');
        return;
      }
      // ...and it may answer straight back
      if (this.state === 'engage' && Math.random() < 0.3) this.slashCd = Math.min(this.slashCd, 0.15);
    }

    onAlert() {
      this.setState('engage');
      this.game.audio.play('entityScreech');
      this.play.vfx.label(this.x, this.y - 50, '!', '#7cf0c8', true);
    }

    onHurt() {
      this.game.audio.play('entityHurt');
    }

    onDie() {
      this.setState('dying');
      this.game.audio.play('entityDie');
    }

    /** Down: it folds up and comes apart, a dark smoke rising off it. */
    updateDead(dt) {
      this.brake(dt);
      if (Math.random() < dt * 40 * Math.max(0, 1 - this.deadTime / 1.2)) {
        this.play.vfx.particles.spawn({ x: this.x + rand(-8, 8), y: this.y - rand(4, 40), vx: rand(-10, 10), vy: -rand(20, 60), drag: 0.8, life: rand(0.6, 1.2), colors: ['#2c2238', '#3e3050', '#7cf0c8'], size: rand(1, 2) | 0, layer: 1 });
      }
      this.fadeOut(0.5, 0.9);
    }

    think(dt) {
      const { p, dx, dist } = this.target();
      this.slashCd -= dt;
      this.leapCd -= dt;
      this.blockFlash = Math.max(0, this.blockFlash - dt);
      if (this.shared(dt)) return;
      switch (this.state) {
        case 'idle':
          this.brake(dt);
          if (this.notices(260)) this.alert();
          break;
        case 'engage': {
          if (!this.notices(420)) {
            this.brake(dt);
            break;
          }
          // it turns to face you - slowly (that's the way round it)
          const want = dx >= 0 ? 1 : -1;
          if (want !== this.facing) {
            this.brake(dt);
            this.turnTime += dt;
            if (this.turnTime >= ENTITY.turn) {
              this.facing = want;
              this.turnTime = 0;
              this.game.audio.play('entitySkitter');
            }
            break;
          }
          this.turnTime = 0;
          if (dist < ENTITY.reach && this.slashCd <= 0) {
            this.setState('wind');
            this.game.audio.play('entityWind');
            break;
          }
          if (dist > ENTITY.leap[0] && dist < ENTITY.leap[1] && this.leapCd <= 0 && p.onGround) {
            this.setState('crouch');
            break;
          }
          this.stepToward(p.x - this.facing * 22, ENTITY.walk, dt);
          this.walked += Math.abs(this.body.vx) * dt;
          break;
        }
        case 'wind':
          this.brake(dt);
          if (this.stateTime > 0.38) {
            this.setState('slash');
            this.game.audio.play('entitySlash');
            this.body.vx = this.facing * 80;
          }
          break;
        case 'slash': {
          this.brake(dt, 500);
          const r = this.strike([2, -38, 32, 34], { amount: 11, kb: 150 });
          if (r === 'hurt' || r === 'block') this.play.vfx.impact(p.x - this.facing * 4, p.y - 22, this.facing, { size: 7, lines: 7, sparks: 6, sparkColors: ['#ffffff', '#f2ecdc', '#7cf0c8'] });
          if (this.stateTime > 0.16) this.setState('recover');
          break;
        }
        case 'recover':
          this.brake(dt);
          if (this.stateTime > 0.55) {
            this.setState('engage');
            this.slashCd = rand(1, 1.8);
          }
          break;
        case 'crouch':
          this.brake(dt);
          if (this.stateTime > 0.32) {
            this.setState('leap');
            this.body.vy = -330;
            this.body.vx = this.facing * clamp(dist * 1.6, 150, 260);
            this.body.onGround = false;
            this.game.audio.play('entityLeap');
            this.hitDone = false;
          }
          break;
        case 'leap': {
          const r = this.strike([-2, -36, 22, 34], { amount: 13, kb: 170 });
          if (r === 'hurt' || r === 'block') this.play.vfx.impact(p.x, p.y - 20, this.facing, { size: 7, lines: 7, sparks: 6, sparkColors: ['#ffffff', '#7cf0c8'] });
          if (this.body.onGround && this.stateTime > 0.15) {
            this.setState('recover');
            this.leapCd = rand(3, 4.5);
            this.play.vfx.dust(this.x, this.y, 5, { spread: 8, up: 12 });
          }
          break;
        }
        default:
          this.setState('engage');
      }
    }

    pose() {
      const s = this.state;
      const p = { step: Math.floor(this.walked / 5) % 4, arms: 'guard', crouch: 0 };
      if (this.dead) return Object.assign(p, { arms: 'down', crouch: Math.min(1, this.deadTime * 2), hurt: true });
      if (this.air || s === 'hurt' || this.status.disabled) return Object.assign(p, { arms: 'down', hurt: true });
      if (s === 'wind') return Object.assign(p, { arms: 'wind', crouch: 0.3 });
      if (s === 'slash') return Object.assign(p, { arms: 'slash', crouch: 0.2 });
      if (s === 'recover' || s === 'land' || s === 'down' || s === 'rise') return Object.assign(p, { arms: 'down' });
      if (s === 'crouch') return Object.assign(p, { arms: 'leap', crouch: 1 });
      if (s === 'leap') return Object.assign(p, { arms: 'leap', crouch: 0.2 });
      return p;
    }

    render(ctx, ox, oy) {
      if (this.gone) return;
      this.shadow(ctx, ox, oy, 14);
      const alpha = this.dead ? clamp(1 - (this.deadTime - 0.5) / 0.9, 0, 1) : 1;
      const f = A.entity(this.pose())[this.facing];
      this.draw(ctx, f, ox, oy, alpha);
      if (this.blockFlash > 0) {
        // the block: a flash on its claws
        ctx.save();
        ctx.globalAlpha = this.blockFlash / 0.15 * 0.6;
        const shake = this.shake > 0 ? Math.round(Math.sin(this.shake * 120)) : 0;
        ctx.drawImage(f.white, Math.round(this.x + ox - f.ax + shake), Math.round(this.y + oy - f.ay - 1));
        ctx.restore();
      }
    }

    renderGlow(ctx, ox, oy) {
      super.renderGlow(ctx, ox, oy);
      if (this.dead || this.gone) return;
      // the slit in its head, glowing a little out round itself
      const hx = this.x + this.facing * 9, hy = this.y - 47;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(124, 240, 200, 0.18)';
      ctx.fillRect(Math.round(hx - 3 + ox), Math.round(hy - 5 + oy), 6, 10);
      ctx.restore();
    }
  }

  NT.Entities = { Entity, ENTITY };
})(window.NT);
