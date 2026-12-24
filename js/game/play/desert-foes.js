/*
 * What lives out in the marifad desert (art: js/art/desert-foes.js).
 *
 *   mummy     shambles at you with its arms out. Up close it raises them and
 *             lunges to grab you; a little further off it flings a bandage
 *             out like a whip, which drags you in to it.
 *   cactus    waddles about keeping its distance; puffs up, spines on end, and
 *             looses a spread of needles (block them, or - sword - knock them
 *             back); swings an arm if you get close.
 *   scorpion  quick and low. Snaps its pincers, and now and then draws its
 *             tail back (it glints) and stings: a little poison.
 *   falcon    circles overhead, marks you with a screech, then dives straight
 *             at where you were, talons out, and climbs away to go again.
 *   worm      under the sand, a mound coming for you. The ground rumbles
 *             right under your feet... then it bursts up through it and
 *             throws you. It stays up a while (that's your chance: nothing
 *             knocks it about), bites, and dives back under.
 *   crab      lives in the water holes, scuttling about the bottom; pinches
 *             you in the water, leaps out at you on the edge.
 *
 * And what isn't alive: dust devils, which drift at you and spin you about
 * (a little damage), and in the storm, tumbleweeds flying through on the
 * wind (block them: nothing; let them hit: knocked back, no damage; or
 * smash them).
 *
 * They're Enemy subclasses (js/game/play/enemies.js): launches, juggles,
 * slams, status effects and your blocks all work on them as on the guards.
 */
(function (NT) {
  'use strict';

  const { clamp, rand, pick, approach } = NT.Utils;
  const { overlaps } = NT.Physics;
  const { Enemy } = NT.Enemies;
  const A = NT.DesertFoesArt;

  /** What every one of them shares: no sections out here, they notice you by how close you are. */
  class DesertFoe extends Enemy {
    constructor(play, o, size) {
      super(play, Object.assign({ section: o.section || { x0: play.level.minX, x1: 1e9 } }, o), size);
      this.facing = o.facing || (play.player.x < o.x ? -1 : 1);
      this.launchSound = 'guardLaunch';
      this.landSound = 'sandLand';
      this.hopSound = 'jump';
      this.attackCd = rand(0.4, 1);
    }

    notices(range = 250) {
      const p = this.play.player;
      if (!p || p.state === 'ko' || !p.control || this.play.cutscene) return false;
      return Math.abs(p.x - this.x) < range && Math.abs(p.y - this.y) < 140;
    }

    /** Where it may walk: the stretch of sand it's on (not into the water). */
    bounds() {
      const s = this.play.level.groundSpan(this.x);
      return { x0: s.x0 + 8, x1: s.x1 - 8 };
    }

    /** The player, and how far off: { p, dx, dist, dy }. */
    target() {
      const p = this.play.player, dx = p.x - this.x;
      return { p, dx, dist: Math.abs(dx), dy: p.y - this.y };
    }

    /** Swing at a box in front of it ([x, y, w, h] from its feet, facing right); the result of the hit, or null. */
    strike(box, hit) {
      const p = this.play.player;
      if (this.hitDone || p.state === 'ko') return null;
      const r = { x: this.facing > 0 ? this.x + box[0] : this.x - box[0] - box[2], y: this.y + box[1], w: box[2], h: box[3] };
      if (!overlaps(r, p.hurtbox())) return null;
      this.hitDone = true;
      const res = p.takeHit(Object.assign({ dir: this.facing, by: this }, hit));
      if (res === 'parry') {
        this.hurtTime = 1;
        this.setState('hurt');
        this.status.apply({ stun: 1 });
      }
      return res;
    }

    /** The states they all have: knocked about, landing, down on the ground. True if it handled this frame. */
    shared(dt) {
      switch (this.state) {
        case 'hurt':
          this.brake(dt, 600);
          if (this.stateTime > this.hurtTime) this.setState('engage');
          return true;
        case 'land':
          this.brake(dt);
          if (this.stateTime > 0.25) this.setState('engage');
          return true;
        case 'down':
          this.brake(dt, 500);
          if (this.stateTime > 0.9) this.setState('rise');
          return true;
        case 'rise':
          this.brake(dt);
          if (this.stateTime > 0.5) this.setState('engage');
          return true;
        default:
          return false;
      }
    }

    /** Gone after a while dead (fading out). */
    fadeOut(after, over = 0.6) {
      if (this.deadTime > after + over) this.gone = true;
      return clamp(1 - (this.deadTime - after) / over, 0, 1);
    }

    /** Drawn with its hit flash and its fade; f = { canvas, white, ax, ay }. */
    draw(ctx, f, ox, oy, alpha = 1, lift = 0) {
      const shake = this.shake > 0 ? Math.round(Math.sin(this.shake * 120)) : 0;
      const x = Math.round(this.x + ox - f.ax + shake), y = Math.round(this.y + oy - f.ay - 1 - lift);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.drawImage(f.canvas, x, y);
      if (this.flash > 0) ctx.drawImage(f.white, x, y);
      ctx.restore();
    }

    /** A little shadow under it on the sand. */
    shadow(ctx, ox, oy, w) {
      const F = this.play.level.floor;
      if (this.y > F + 2) return; // (in the water)
      ctx.fillStyle = NT.Transitions.ditherStyle(ctx, 0.45, '#7a4a2a') || '#7a4a2a';
      ctx.fillRect(Math.round(this.x - w / 2 - 2 + ox), F - 1 + oy, w, 2);
    }
  }

  // --- mummies -------------------------------------------------------------------------------

  const MUMMY = { hp: 95, xp: 75, walk: 24, reach: 30, lash: [44, 104] };

  class Mummy extends DesertFoe {
    constructor(play, o) {
      super(play, o, { w: 12, h: 30, hp: MUMMY.hp, xp: MUMMY.xp });
      this.kind = 'mummy';
      this.rig = A.mummy();
      this.anim = 'idle';
      this.animTick = rand(0, 60);
      this.lashCd = rand(1.5, 3);
      this.lash = 0; // how far out the bandage is (0-1)
      this.setState('idle');
    }

    setAnim(name, restart = false) {
      if (name !== this.anim || restart) {
        this.anim = name;
        this.animTick = 0;
      }
    }

    onAlert() {
      this.setState('engage');
      this.game.audio.play('mummyGroan');
      this.play.vfx.label(this.x, this.y - 44, '!', '#ffb43a', true);
    }

    onHurt() {
      this.game.audio.play('mummyHurt');
      this.play.vfx.dust(this.x, this.y - 18, 4, { spread: 6, up: 12 });
    }

    onDie() {
      this.setState('dying');
      this.setAnim('collapse', true);
      this.game.audio.play('mummyDie');
    }

    updateDead(dt) {
      if (this.air) return;
      this.brake(dt, 500);
      this.animTick += dt * 60;
      // it crumbles to dust, and something pale leaves it
      if (this.deadTime > 0.9 && Math.random() < dt * 30) this.play.vfx.dust(this.x + rand(-12, 8), this.y - rand(0, 6), 1, { spread: 4, up: 14 });
      if (this.deadTime > 1.0 && !this.wisp) {
        this.wisp = true;
        for (let i = 0; i < 10; i++) this.play.vfx.particles.spawn({ x: this.x + rand(-4, 4), y: this.y - rand(4, 10), vx: rand(-6, 6), vy: -rand(14, 30), drag: 0.6, life: rand(1, 1.6), colors: ['#fff6d8', '#ffe2a0', '#d8c8a2'], size: 1, layer: 1 });
      }
      this.fadeOut(1.1, 0.8);
    }

    think(dt) {
      const { p, dx, dist, dy } = this.target();
      this.lashCd -= dt;
      this.animTick += dt * 60;
      if (this.shared(dt)) {
        this.setAnim(this.state === 'hurt' ? 'hurt' : this.state === 'down' ? 'lie' : this.state === 'rise' ? 'standUp' : 'idle');
        return;
      }
      switch (this.state) {
        case 'idle':
          this.brake(dt);
          this.setAnim('idle');
          if (this.notices(260)) this.alert();
          break;
        case 'engage':
          if (p.state === 'ko' || dist > 520) {
            this.brake(dt);
            this.setAnim('idle');
            break;
          }
          this.faceTarget();
          if (dist < MUMMY.reach && Math.abs(dy) < 30 && this.attackCd <= 0) {
            this.setState('grabWind');
            this.setAnim('grabWind', true);
            this.game.audio.play('mummyGroan');
            this.play.vfx.label(this.x, this.y - 44, '!', '#ff6a5a', true);
            break;
          }
          if (dist > MUMMY.lash[0] && dist < MUMMY.lash[1] && this.lashCd <= 0 && Math.abs(dy) < 24) {
            this.setState('lashWind');
            this.setAnim('lashWind', true);
            break;
          }
          this.attackCd -= dt;
          this.stepToward(p.x - Math.sign(dx) * 22, MUMMY.walk, dt);
          this.setAnim(Math.abs(this.body.vx) > 1 ? 'walk' : 'idle');
          break;
        case 'grabWind':
          this.brake(dt);
          if (this.stateTime > 0.55) {
            this.setState('grab');
            this.setAnim('grab', true);
            this.body.vx = this.facing * 130;
            this.game.audio.play('mummyGrab');
          }
          break;
        case 'grab': {
          this.brake(dt, 500);
          const a = this.rig.anim('grab');
          if (this.animTick >= a.marks.hit && this.animTick < a.marks.hitEnd) {
            const r = this.strike([4, -28, 26, 24], { amount: 11, kb: 150 });
            if (r === 'hurt' || r === 'block') this.play.vfx.impact(p.x - this.facing * 4, p.y - 18, this.facing, { size: 7, lines: 7, sparks: 6, sparkColors: ['#ffffff', '#ffe2a0', '#d8c8a2'] });
          }
          if (this.animTick >= a.ticks) {
            this.setState('recover');
            this.attackCd = rand(0.8, 1.4);
          }
          break;
        }
        case 'lashWind':
          this.brake(dt);
          this.faceTarget();
          if (this.stateTime > 0.45) {
            this.setState('lash');
            this.setAnim('lash', true);
            this.lash = 0;
            this.game.audio.play('mummyLash');
          }
          break;
        case 'lash': {
          this.brake(dt);
          this.lash = Math.min(1, this.stateTime / 0.16);
          const reach = 12 + this.lash * (MUMMY.lash[1] - 12);
          if (this.stateTime < 0.3) {
            // the bandage, along its length
            const r = this.strike([8, -26, reach, 9], { amount: 7, kb: 60 });
            if (r === 'hurt') {
              // ...and it drags you in
              p.body.vx = -this.facing * 210;
              p.body.vy = -80;
              this.play.vfx.sparks(p.x, p.y - 20, -this.facing, 5, ['#ffffff', '#ffe2a0', '#d8c8a2']);
            }
          }
          if (this.stateTime > 0.3) this.lash = Math.max(0, 1 - (this.stateTime - 0.3) / 0.2);
          if (this.stateTime > 0.6) {
            this.setState('recover');
            this.lashCd = rand(3, 4.5);
          }
          break;
        }
        case 'recover':
          this.brake(dt);
          this.setAnim('idle');
          if (this.stateTime > 0.5) this.setState('engage');
          break;
        default:
          this.setState('engage');
      }
    }

    updateAir() {
      this.animTick += 1;
      this.setAnim('flail');
    }

    updateDazed() {
      this.animTick += 1;
      this.setAnim('hurt');
    }

    render(ctx, ox, oy) {
      if (this.gone) return;
      this.shadow(ctx, ox, oy, 14);
      const f = this.rig.frame(this.anim, this.rig.anim(this.anim).indexAt(this.animTick), this.facing);
      const alpha = this.dead ? clamp(1 - (this.deadTime - 1.1) / 0.8, 0, 1) : 1;
      ctx.save();
      ctx.globalAlpha = alpha;
      const shake = this.shake > 0 ? Math.round(Math.sin(this.shake * 120)) : 0;
      this.rig.drawFrame(ctx, f, this.x + ox + shake, this.y + oy);
      if (this.flash > 0) this.rig.drawFrame(ctx, this.rig.silhouette(f, '#ffffff'), this.x + ox + shake, this.y + oy);
      ctx.restore();
      // the bandage, flung out (a wavy strip, unwinding off the hand)
      if (this.lash > 0 && !this.dead) {
        const len = 12 + this.lash * (MUMMY.lash[1] - 12);
        const x0 = this.x + this.facing * 9, y0 = this.y - 21;
        for (let i = 0; i < len; i++) {
          const x = Math.round(x0 + this.facing * i + ox);
          const y = Math.round(y0 + Math.sin(i * 0.35 + this.stateTime * 30) * (1 + i / len) + oy);
          ctx.fillStyle = i % 5 === 0 ? '#a8986e' : '#e6d8b4';
          ctx.fillRect(x, y, 1, 2);
        }
      }
    }
  }

  // --- walking cacti -------------------------------------------------------------------------

  const CACTUS = { hp: 85, xp: 65, walk: 30, keep: [96, 150], reach: 34 };

  /** A cactus needle: a bullet in all but looks (block it; the sword knocks it back). */
  class Needle extends NT.Projectiles.Bullet {
    constructor(play, shooter, x, y, angle) {
      super(play, shooter, x, y, angle, { speed: 250, dmg: 5 });
      this.hurtSound = 'needleHit';
      this.wallSound = null; // (into the sand: just a puff)
    }

    spark(x, y, ground) {
      const v = this.play.vfx;
      v.sparks(x, y, -this.dir, 4, ['#ffffff', '#f2ecd0', '#94cc6e', '#2f6a36']);
      if (ground) v.dust(x, Math.min(y, this.play.level.floor), 2, { spread: 3, up: 6 });
    }

    renderGlow(ctx, ox, oy) {
      const len = Math.hypot(this.vx, this.vy) || 1, ux = this.vx / len, uy = this.vy / len;
      const cols = this.hostile ? ['#ffffff', '#f2ecd0', '#f2ecd0', '#94cc6e', '#45883f', '#2f6a36'] : ['#ffffff', '#cfe2ff', '#9cc2ff', '#3f7cf0', '#3f7cf0', '#2a4a9a'];
      for (let i = cols.length - 1; i >= 0; i--) {
        ctx.fillStyle = cols[i];
        ctx.fillRect(Math.round(this.x + ox - ux * i), Math.round(this.y + oy - uy * i), 1, 1);
      }
    }
  }

  class Cactus extends DesertFoe {
    constructor(play, o) {
      super(play, o, { w: 14, h: 40, hp: CACTUS.hp, xp: CACTUS.xp });
      this.kind = 'cactus';
      this.needleCd = rand(1.2, 2.2);
      this.walked = 0;
      this.setState('idle');
    }

    onAlert() {
      this.setState('engage');
      this.game.audio.play('cactusCreak');
      this.play.vfx.label(this.x, this.y - 52, '!', '#94cc6e', true);
    }

    onHurt() {
      this.game.audio.play('cactusHurt');
      this.play.vfx.particles.spawn({ x: this.x, y: this.y - 24, vx: rand(-40, 40), vy: -rand(30, 80), ay: 400, life: 0.5, colors: ['#94cc6e', '#62a650'], size: 1, layer: 1 });
    }

    onDie() {
      this.setState('dying');
      this.game.audio.play('cactusDie');
      const v = this.play.vfx;
      for (let i = 0; i < 14; i++) v.particles.spawn({ x: this.x + rand(-6, 6), y: this.y - rand(6, 36), vx: rand(-90, 90), vy: -rand(40, 180), ay: 560, life: rand(0.6, 1.1), colors: ['#94cc6e', '#62a650', '#45883f', '#2f6a36'], size: pick([1, 2, 2]), floor: this.y - 1, bounce: 0.25, layer: 1 });
    }

    updateDead(dt) {
      if (this.air) return;
      this.brake(dt, 500);
      this.fadeOut(0.9, 0.6);
    }

    think(dt) {
      const { p, dx, dist, dy } = this.target();
      this.needleCd -= dt;
      if (this.shared(dt)) return;
      switch (this.state) {
        case 'idle':
          this.brake(dt);
          if (this.notices(270)) this.alert();
          break;
        case 'engage': {
          if (p.state === 'ko' || dist > 520) {
            this.brake(dt);
            break;
          }
          this.faceTarget();
          if (dist < CACTUS.reach && Math.abs(dy) < 30) {
            this.setState('swingWind');
            this.game.audio.play('cactusCreak');
            this.play.vfx.label(this.x, this.y - 52, '!', '#ff6a5a', true);
            break;
          }
          if (this.needleCd <= 0 && dist < 230 && Math.abs(dy) < 60) {
            this.setState('puff');
            this.game.audio.play('cactusPuff');
            break;
          }
          // keep its distance: in close it backs off, far off it waddles in
          let goal = this.x;
          if (dist > CACTUS.keep[1]) goal = p.x - Math.sign(dx) * CACTUS.keep[1];
          else if (dist < CACTUS.keep[0]) goal = p.x - Math.sign(dx) * CACTUS.keep[0];
          this.stepToward(goal, CACTUS.walk, dt);
          this.faceTarget();
          this.walked += Math.abs(this.body.vx) * dt;
          break;
        }
        case 'puff':
          this.brake(dt);
          this.faceTarget();
          if (this.stateTime > 0.65) {
            this.setState('shoot');
            this.fire();
          }
          break;
        case 'shoot':
          this.brake(dt);
          if (this.stateTime > 0.45) {
            this.setState('engage');
            this.needleCd = rand(2.6, 3.6);
          }
          break;
        case 'swingWind':
          this.brake(dt);
          if (this.stateTime > 0.42) {
            this.setState('swing');
            this.game.audio.play('cactusSwing');
          }
          break;
        case 'swing': {
          this.brake(dt);
          if (this.stateTime < 0.16) {
            const r = this.strike([2, -34, 30, 30], { amount: 9, kb: 170 });
            if (r === 'hurt' || r === 'block') this.play.vfx.impact(p.x - this.facing * 4, p.y - 18, this.facing, { size: 7, lines: 7, sparks: 6, sparkColors: ['#ffffff', '#f2ecd0', '#94cc6e'] });
          }
          if (this.stateTime > 0.45) this.setState('recover');
          break;
        }
        case 'recover':
          this.brake(dt);
          if (this.stateTime > 0.5) this.setState('engage');
          break;
        default:
          this.setState('engage');
      }
    }

    /** Three needles in a spread, at your middle. */
    fire() {
      const p = this.play.player, v = this.play.vfx;
      const x = this.x + this.facing * 15, y = this.y - 26;
      const base = Math.atan2(p.y - 16 - y, p.x - x);
      const aim = this.facing > 0 ? clamp(base, -0.6, 0.6) : (base > 0 ? clamp(base, Math.PI - 0.6, Math.PI) : clamp(base, -Math.PI, -Math.PI + 0.6));
      for (const d of [-0.13, 0, 0.13]) this.play.projectiles.push(new Needle(this.play, this, x, y, aim + d));
      v.burst(x, y, 6, 8, '#f2ecd0', 0.12, 0.8, this.facing > 0 ? 0 : Math.PI);
      this.game.audio.play('needleShot');
    }

    pose() {
      const s = this.state, t = this.stateTime;
      const p = { step: 0, arms: 'up', bob: 0, puff: false, hurt: false, mouth: 'shut' };
      if (this.dead) return Object.assign(p, { arms: 'down', hurt: true });
      if (this.air || s === 'hurt' || s === 'down' || this.status.disabled) return Object.assign(p, { arms: 'down', hurt: true });
      if (s === 'puff') return Object.assign(p, { puff: t > 0.15, mouth: 'open', arms: 'forward', bob: Math.floor(t * 20) % 2 });
      if (s === 'shoot') return Object.assign(p, { arms: 'forward', mouth: 'open' });
      if (s === 'swingWind') return Object.assign(p, { arms: 'wind' });
      if (s === 'swing') return Object.assign(p, { arms: 'swing', mouth: 'open' });
      if (Math.abs(this.body.vx) > 1) return Object.assign(p, { step: Math.floor(this.walked / 5) % 4, bob: Math.floor(this.walked / 5) % 2 });
      p.arms = Math.floor(this.stateTime * 1.4) % 3 === 0 ? 'down' : 'up';
      return p;
    }

    render(ctx, ox, oy) {
      if (this.gone) return;
      this.shadow(ctx, ox, oy, 16);
      const f = A.cactus(this.pose())[this.facing];
      if (this.dead && !this.air) {
        // over it goes (a quarter turn by the time it's down), and fades
        const k = Math.min(1, this.deadTime / 0.35);
        const deg = Math.round(k * 2) * 45;
        const c = deg ? (f['turn' + deg] || (f['turn' + deg] = NT.EnemyArt.rotated(f.canvas, this.facing * -deg))) : f.canvas;
        ctx.save();
        ctx.globalAlpha = clamp(1 - (this.deadTime - 0.9) / 0.6, 0, 1);
        ctx.drawImage(c, Math.round(this.x + ox - c.width / 2 - this.facing * k * 10), Math.round(this.y + oy - c.height + (deg ? c.height * 0.12 : 0)));
        ctx.restore();
        return;
      }
      this.draw(ctx, f, ox, oy);
    }
  }

  // --- scorpions ------------------------------------------------------------------------------

  const SCORP = { hp: 48, xp: 45, run: 82, reach: 22, sting: [24, 46] };

  class Scorpion extends DesertFoe {
    constructor(play, o) {
      super(play, o, { w: 22, h: 16, hp: SCORP.hp, xp: SCORP.xp });
      this.kind = 'scorpion';
      this.launchScale = 1.1;
      this.stingCd = rand(1.5, 3);
      this.walked = 0;
      this.setState('idle');
    }

    onAlert() {
      this.setState('engage');
      this.game.audio.play('scorpionChitter');
      this.play.vfx.label(this.x, this.y - 28, '!', '#ffb04a', true);
    }

    onHurt() {
      this.game.audio.play('scorpionHurt');
    }

    onDie() {
      this.setState('dying');
      this.game.audio.play('scorpionDie');
      this.play.vfx.sparks(this.x, this.y - 8, pick([-1, 1]), 6, ['#ecc07a', '#a26a30', '#5c3418']);
    }

    updateDead(dt) {
      if (this.air) return;
      this.brake(dt, 600);
      this.fadeOut(1, 0.6);
    }

    think(dt) {
      const { p, dx, dist, dy } = this.target();
      this.stingCd -= dt;
      if (this.shared(dt)) return;
      switch (this.state) {
        case 'idle':
          this.brake(dt);
          if (this.notices(240)) this.alert();
          break;
        case 'engage':
          if (p.state === 'ko' || dist > 520) {
            this.brake(dt);
            break;
          }
          this.faceTarget();
          if (dist < SCORP.reach && Math.abs(dy) < 24 && this.attackCd <= 0) {
            this.setState('snapWind');
            break;
          }
          if (dist > SCORP.sting[0] && dist < SCORP.sting[1] && this.stingCd <= 0 && Math.abs(dy) < 24) {
            this.setState('stingWind');
            this.game.audio.play('scorpionChitter');
            this.play.vfx.label(this.x, this.y - 28, '!', '#ff6a5a', true);
            break;
          }
          this.attackCd -= dt;
          this.stepToward(p.x - Math.sign(dx) * 18, SCORP.run, dt);
          this.walked += Math.abs(this.body.vx) * dt;
          break;
        case 'snapWind':
          this.brake(dt);
          if (this.stateTime > 0.22) {
            this.setState('snap');
            this.game.audio.play('scorpionSnap');
          }
          break;
        case 'snap':
          this.brake(dt);
          if (this.stateTime < 0.12) this.strike([6, -18, 22, 16], { amount: 5, kb: 70 });
          if (this.stateTime > 0.35) {
            this.setState('engage');
            this.attackCd = rand(0.5, 1);
          }
          break;
        case 'stingWind':
          this.brake(dt);
          if (this.stateTime > 0.15 && Math.random() < dt * 20) this.play.vfx.twinkle(this.x - this.facing * 4, this.y - 22, 1, ['#ffffff', '#ff8a7a'], 2);
          if (this.stateTime > 0.5) {
            this.setState('sting');
            this.game.audio.play('scorpionSting');
          }
          break;
        case 'sting': {
          this.brake(dt);
          if (this.stateTime < 0.16) {
            const r = this.strike([8, -26, 32, 22], { amount: 8, kb: 120 });
            if (r === 'hurt') this.play.poison && this.play.poison(3.5);
            if (r === 'hurt' || r === 'block') this.play.vfx.impact(p.x - this.facing * 4, p.y - 16, this.facing, { size: 6, lines: 6, sparks: 5, sparkColors: ['#ffffff', '#9fe060', '#4ea830'] });
          }
          if (this.stateTime > 0.4) {
            // and it skitters back out of reach
            this.setState('backoff');
            this.stingCd = rand(2.6, 3.8);
          }
          break;
        }
        case 'backoff':
          this.stepToward(this.x - this.facing * 30, 70, dt);
          this.walked += 70 * dt;
          if (this.stateTime > 0.4) this.setState('engage');
          break;
        default:
          this.setState('engage');
      }
    }

    pose() {
      const s = this.state, t = this.stateTime;
      const p = { step: Math.floor(this.walked / 4) % 4, claws: 'shut', tail: 'rest' };
      if (this.dead && !this.air) return Object.assign(p, { dead: true, step: Math.floor(this.deadTime * 10) % 4 });
      if (this.air || s === 'hurt' || s === 'down' || this.status.disabled) return Object.assign(p, { hurt: true, claws: 'open' });
      if (s === 'snapWind') p.claws = 'open';
      if (s === 'stingWind') p.tail = 'wind';
      if (s === 'sting') Object.assign(p, { tail: t < 0.25 ? 'strike' : 'rest', claws: 'open' });
      if (s === 'idle') p.claws = Math.floor(t * 1.5) % 4 === 0 ? 'open' : 'shut';
      return p;
    }

    render(ctx, ox, oy) {
      if (this.gone) return;
      this.shadow(ctx, ox, oy, 22);
      const alpha = this.dead ? clamp(1 - (this.deadTime - 1) / 0.6, 0, 1) : 1;
      this.draw(ctx, A.scorpion(this.pose())[this.facing], ox, oy, alpha);
    }
  }

  // --- falcons --------------------------------------------------------------------------------

  const FALCON = { hp: 38, xp: 48, dive: 340, climb: 150 };

  class Falcon extends DesertFoe {
    constructor(play, o) {
      super(play, Object.assign({ y: play.level.floor - rand(110, 140) }, o), { w: 14, h: 10, hp: FALCON.hp, xp: FALCON.xp });
      this.kind = 'falcon';
      this.air = true; // (it flies: hits in the air move it, and the fighter's air string can hold it)
      this.flap = rand(0, 1);
      this.diveCd = rand(1.2, 2.2);
      this.orbit = rand(0, Math.PI * 2);
      this.side = pick([-1, 1]);
      this.aim = null;
      this.setState('circle');
    }

    get hidden() {
      return false;
    }

    onAlert() {}

    /** Hit: knocked about in the air (or held there, by the fighter's air string). */
    hit(h) {
      if (this.gone || this.dead) return;
      this.hp = Math.max(0, this.hp - h.amount);
      this.flash = 0.08;
      this.hpShow = 3;
      if (h.status) this.status.apply(h.status);
      this.alerted = true;
      const b = this.body;
      if (h.hold) {
        b.vx = 0;
        b.vy = 0;
        this.setState('held');
      } else {
        b.vx = h.dir * Math.min(220, 80 + h.kb * 0.6);
        b.vy = h.launch ? -240 : h.spike ? 320 : -50;
        this.setState('tumble');
      }
      this.game.audio.play('falconHurt');
      this.play.vfx.particles.spawn({ x: this.x, y: this.y - 5, vx: rand(-40, 40), vy: -rand(20, 60), ay: 60, drag: 1, life: 0.8, colors: ['#a07648', '#e2d6bc'], size: 1, layer: 1 });
      if (this.hp <= 0) {
        this.dead = true;
        this.deadTime = 0;
        this.status.clear();
        this.play.onEnemyKilled(this);
        this.game.audio.play('falconDie');
        for (let i = 0; i < 10; i++) this.play.vfx.particles.spawn({ x: this.x, y: this.y - 5, vx: rand(-60, 60), vy: -rand(20, 90), ay: 80, drag: 1.2, life: rand(0.8, 1.4), colors: ['#a07648', '#76502e', '#e2d6bc'], size: 1, layer: 1 });
      }
    }

    update(dt) {
      if (this.gone) return false;
      this.stateTime += dt;
      this.flash = Math.max(0, this.flash - dt);
      this.hpShow = Math.max(0, this.hpShow - dt);
      this.status.update(dt);
      this.flap += dt * (this.state === 'climb' ? 9 : 6);
      const b = this.body, F = this.play.level.floor;
      if (this.dead) {
        // tumbling down out of the sky
        this.deadTime += dt;
        b.vy = Math.min(420, b.vy + 700 * dt);
        b.x += b.vx * dt;
        b.y = Math.min(F, b.y + b.vy * dt);
        b.vx *= Math.max(0, 1 - dt * 1.5);
        if (b.y >= F && !this.landed) {
          this.landed = true;
          this.play.vfx.dust(this.x, F, 6, { spread: 8, up: 14 });
          this.game.audio.play('sandLand');
        }
        if (this.deadTime > 2.4) this.gone = true;
        return !this.gone;
      }
      if (this.status.disabled) {
        b.vy = Math.min(200, b.vy + 300 * dt); // stunned: it drops
        b.vx *= Math.max(0, 1 - dt * 3);
      } else {
        this.think(dt * this.status.pace);
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y > F - 6) {
        b.y = F - 6;
        if (this.state === 'tumble' || this.status.disabled) b.vy = -60;
      }
      b.y = Math.max(30, b.y);
      b.x = Math.max(this.play.level.minX, b.x);
      return true;
    }

    think(dt) {
      const p = this.play.player, b = this.body, F = this.play.level.floor;
      this.diveCd -= dt;
      switch (this.state) {
        case 'circle': {
          // lazy loops off to one side of you, high up
          this.orbit += dt * 1.3;
          const cx = p.x + this.side * 90, cy = F - 125;
          const tx = cx + Math.cos(this.orbit) * 60, ty = cy + Math.sin(this.orbit * 2) * 14;
          b.vx = approach(b.vx, clamp((tx - b.x) * 2, -150, 150), 300 * dt);
          b.vy = approach(b.vy, clamp((ty - b.y) * 2, -90, 90), 200 * dt);
          this.facing = b.vx >= 0 ? 1 : -1;
          if (this.diveCd <= 0 && Math.abs(p.x - this.x) < 260 && p.state !== 'ko' && !p.water && p.control) {
            this.setState('mark');
            this.alerted = true;
            this.game.audio.play('falconScreech');
            this.play.vfx.label(this.x, this.y - 18, '!', '#ff6a5a', true);
          }
          break;
        }
        case 'mark':
          // hovering, beating hard, eyes on you
          b.vx = approach(b.vx, 0, 400 * dt);
          b.vy = approach(b.vy, -10, 300 * dt);
          this.facing = p.x >= this.x ? 1 : -1;
          if (this.stateTime > 0.6) {
            // straight at where you are right now
            const ax = p.x, ay = p.y - 14, d = Math.hypot(ax - this.x, ay - this.y) || 1;
            this.aim = { vx: ((ax - this.x) / d) * FALCON.dive, vy: ((ay - this.y) / d) * FALCON.dive };
            this.setState('dive');
            this.hitDone = false;
            this.game.audio.play('falconDive');
          }
          break;
        case 'dive': {
          b.vx = this.aim.vx;
          b.vy = this.aim.vy;
          this.facing = b.vx >= 0 ? 1 : -1;
          if (Math.random() < 0.6) this.play.vfx.particles.spawn({ x: this.x - this.facing * 6, y: this.y - 5, vx: -b.vx * 0.1, vy: -b.vy * 0.1, life: 0.25, color: '#fff6e0', size: 1, layer: 0 });
          const box = { x: this.x - 8, y: this.y - 12, w: 16, h: 14 };
          if (!this.hitDone && p.state !== 'ko' && overlaps(box, p.hurtbox())) {
            this.hitDone = true;
            const r = p.takeHit({ amount: 8, dir: this.facing, kb: 120, by: this });
            if (r === 'hurt' || r === 'block') {
              this.game.audio.play('falconClaw');
              this.play.vfx.impact(p.x, p.y - 18, this.facing, { size: 6, lines: 6, sparks: 5 });
            }
            if (r === 'parry') {
              this.setState('tumble');
              b.vx = -this.facing * 160;
              b.vy = -120;
              this.status.apply({ stun: 1.2 });
              break;
            }
            this.setState('climb');
            break;
          }
          if (this.stateTime > 1.1 || this.y >= F - 8) this.setState('climb');
          break;
        }
        case 'climb':
          // up and away, to go round again
          b.vx = approach(b.vx, this.facing * 110, 400 * dt);
          b.vy = approach(b.vy, -FALCON.climb, 500 * dt);
          if (this.y < F - 110 || this.stateTime > 1.3) {
            this.setState('circle');
            this.diveCd = rand(2.2, 3.4);
            this.side = p.x > this.x ? -1 : 1;
          }
          break;
        case 'tumble':
          b.vx *= Math.max(0, 1 - dt * 3);
          b.vy = approach(b.vy, 40, 600 * dt);
          if (this.stateTime > 0.45) this.setState('climb');
          break;
        case 'held':
          b.vx = 0;
          b.vy = 0;
          if (this.stateTime > 0.5) this.setState('climb');
          break;
        default:
          this.setState('circle');
      }
    }

    pose() {
      const s = this.state;
      if (this.dead) return { wing: Math.floor(this.deadTime * 12) % 2 ? 'up' : 'down', hurt: true, angle: this.landed ? 0 : (this.deadTime * 900) % 360 };
      if (s === 'dive') {
        const deg = (Math.atan2(this.body.vy, Math.abs(this.body.vx)) * 180) / Math.PI;
        return { wing: 'tuck', talons: true, angle: clamp(deg, -10, 80) };
      }
      if (s === 'tumble' || s === 'held' || this.status.disabled) return { wing: Math.floor(this.flap * 2) % 2 ? 'up' : 'down', hurt: true };
      if (s === 'mark') return { wing: ['up', 'mid', 'down', 'mid'][Math.floor(this.flap * 3) % 4], talons: true };
      // circling: flap a few beats, then glide
      const beat = Math.floor(this.flap * 2) % 8;
      return { wing: beat < 4 ? ['up', 'mid', 'down', 'mid'][beat] : 'glide' };
    }

    render(ctx, ox, oy) {
      if (this.gone) return;
      // its shadow on the sand, far below
      const F = this.play.level.floor, k = clamp(1 - (F - this.y) / 160, 0.2, 1);
      ctx.fillStyle = NT.Transitions.ditherStyle(ctx, 0.35 * k + 0.1, '#7a4a2a') || '#7a4a2a';
      ctx.fillRect(Math.round(this.x - 5 * k + ox), F - 1 + oy, Math.max(2, Math.round(10 * k)), 1);
      const f = A.falcon(this.pose())[this.facing];
      const alpha = this.dead && this.landed ? clamp(1 - (this.deadTime - 1.6) / 0.6, 0, 1) : 1;
      const x = Math.round(this.x + ox - f.ax), y = Math.round(this.y + oy - 6 - f.ay);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.drawImage(f.canvas, x, y);
      if (this.flash > 0) ctx.drawImage(f.white, x, y);
      ctx.restore();
    }

    hurtbox() {
      return { x: this.x - 8, y: this.y - 12, w: 16, h: 12 };
    }
  }

  // --- sand worms -----------------------------------------------------------------------------

  const WORM = { hp: 170, xp: 140, burrow: 72, up: 2.4, bite: 46 };

  class Worm extends DesertFoe {
    constructor(play, o) {
      super(play, o, { w: 22, h: 60, hp: WORM.hp, xp: WORM.xp });
      this.kind = 'worm';
      this.launchScale = 0;
      this.out = 0; // how much of it is up out of the sand (0-1)
      this.sway = 0;
      this.bend = 0;
      this.mouth = 'shut';
      this.rumble = 0;
      this.biteCd = 0;
      this.setState('burrow');
      this.wait = rand(0.6, 1.4);
    }

    /** Under the sand: nothing to hit. */
    get hidden() {
      return this.out < 0.35 && !this.dead;
    }

    hurtbox() {
      const h = Math.max(4, Math.round(62 * this.out));
      return { x: this.x - 11 + this.facing * this.bend * 6, y: this.y - h, w: 22, h };
    }

    /** Nothing knocks it about, launches it or slams it: it just takes the damage. */
    hit(h) {
      if (this.hidden || this.dead) return;
      this.hp = Math.max(0, this.hp - h.amount);
      this.flash = 0.08;
      this.hpShow = 3;
      this.shake = 0.12;
      if (h.status) this.status.apply(h.status);
      this.alerted = true;
      if (Math.random() < 0.35) this.game.audio.play('wormHurt');
      if (this.hp <= 0) this.die(h);
    }

    onDie() {
      this.setState('dying');
      this.game.audio.play('wormDie');
    }

    updateDead(dt) {
      // a long death: it thrashes, then comes down into the sand
      this.sway = Math.sin(this.deadTime * 18) * 2 * Math.max(0, 1 - this.deadTime);
      this.mouth = 'wide';
      if (this.deadTime > 0.8) {
        this.out = Math.max(0, this.out - dt / 0.8);
        if (Math.random() < dt * 40) this.play.vfx.dust(this.x + rand(-14, 14), this.y, 2, { spread: 6, up: 30 });
        if (this.out <= 0 && !this.thudded) {
          this.thudded = true;
          this.play.vfx.quake(this.x, this.y, { r: 50 });
          this.game.camera.shake(0.4);
        }
      }
      if (this.deadTime > 2.2) this.gone = true;
    }

    physics(dt) {
      // it moves under the sand (x only); nothing else moves it
      const b = this.body;
      b.x += b.vx * dt;
      b.y = this.play.level.floor;
      b.x = Math.max(this.play.level.minX + 8, b.x);
    }

    think(dt) {
      const { p, dx, dist } = this.target();
      const v = this.play.vfx;
      this.biteCd -= dt;
      this.sway = this.out > 0.5 ? Math.sin(this.stateTime * 2.4) * 1.6 : 0;
      switch (this.state) {
        case 'burrow': {
          // a mound in the sand, coming for you
          this.out = Math.max(0, this.out - dt / 0.4);
          this.mouth = 'shut';
          this.bend = 0;
          this.wait -= dt;
          if (this.wait > 0 || p.state === 'ko' || dist > 600) {
            this.body.vx = 0;
            break;
          }
          this.alerted = true;
          const wet = !!this.play.level.poolAt(p.x); // (it won't come up under water)
          this.body.vx = clamp(dx * 3, -WORM.burrow, WORM.burrow);
          this.facing = dx >= 0 ? 1 : -1;
          if (Math.abs(this.body.vx) > 1 && Math.random() < dt * 45) v.particles.spawn({ x: this.x + this.facing * rand(4, 12), y: this.y - 3, vx: this.facing * rand(10, 50), vy: -rand(40, 110), ay: 420, life: rand(0.4, 0.7), colors: ['#fff0c8', '#f6d79c', '#dca464', '#8a5a34'], size: pick([1, 1, 2]), layer: 1 }); // (sand thrown up off the front of it)
          this.rumble -= dt;
          if (this.rumble <= 0 && dist < 330) {
            this.rumble = 1.1;
            this.game.audio.play('wormRumble');
          }
          if (dist < 12 && p.onGround && !wet) {
            this.setState('tremor');
            this.body.vx = 0;
            this.game.audio.play('wormRumble');
          }
          break;
        }
        case 'tremor':
          // the ground right under you shakes, cracks, heaves...
          if (Math.random() < dt * 30) v.dust(this.x + rand(-12, 12), this.y, 2, { spread: 4, up: 22 });
          if (Math.floor(this.stateTime * 10) !== Math.floor((this.stateTime - dt) * 10)) this.game.camera.shake(0.12);
          if (this.stateTime > 0.8) {
            this.setState('erupt');
            this.game.audio.play('wormBurst');
            this.game.camera.shake(0.6);
            v.quake(this.x, this.y, { r: 46, color: '#f2d7a2' });
            v.dust(this.x, this.y, 20, { spread: 18, up: 60 });
            for (let i = 0; i < 18; i++) v.particles.spawn({ x: this.x + rand(-10, 10), y: this.y - rand(0, 10), vx: rand(-120, 120), vy: -rand(140, 320), ay: 600, life: rand(0.7, 1.2), colors: ['#f6d79c', '#dca464', '#a8703e'], size: pick([1, 2, 2]), floor: this.y - 1, bounce: 0.2, layer: 1 });
            this.hitDone = false;
          }
          break;
        case 'erupt': {
          this.out = Math.min(1, this.stateTime / 0.18);
          this.mouth = 'wide';
          if (this.stateTime < 0.3) {
            const r = this.strike([-12, -64, 24, 64], { amount: 13, kb: 110 });
            if (r === 'hurt') p.body.vy = -300; // thrown up into the air
          }
          if (this.stateTime > 0.4) {
            this.setState('up');
            this.mouth = 'shut';
          }
          break;
        }
        case 'up':
          this.out = 1;
          this.faceTarget();
          this.mouth = Math.floor(this.stateTime * 2) % 3 === 0 ? 'open' : 'shut';
          if (this.biteCd <= 0 && dist < WORM.bite && Math.abs(p.y - this.y) < 70 && Math.sign(dx) === this.facing) {
            this.setState('biteWind');
            this.game.audio.play('wormHurt');
            break;
          }
          if (this.stateTime > WORM.up) {
            this.setState('dive');
            this.game.audio.play('wormDive');
          }
          break;
        case 'biteWind':
          this.mouth = 'open';
          this.bend = -0.25;
          if (this.stateTime > 0.4) {
            this.setState('bite');
            this.game.audio.play('wormBite');
            this.hitDone = false;
          }
          break;
        case 'bite':
          this.mouth = 'wide';
          this.bend = Math.min(1, this.stateTime / 0.1);
          if (this.stateTime < 0.18) {
            const r = this.strike([6, -66, 38, 34], { amount: 11, kb: 160 });
            if (r === 'hurt' || r === 'block') this.play.vfx.impact(p.x - this.facing * 4, p.y - 22, this.facing, { size: 8, lines: 8, heavy: true, sparks: 6 });
          }
          if (this.stateTime > 0.5) {
            this.bend = 0;
            this.biteCd = 1.6;
            this.setState('up');
            this.stateTime = WORM.up - 0.8; // (not much longer up after a bite)
          }
          break;
        case 'dive':
          this.out = Math.max(0, 1 - this.stateTime / 0.5);
          this.mouth = 'shut';
          if (Math.random() < dt * 30) v.dust(this.x + rand(-10, 10), this.y, 2, { spread: 4, up: 26 });
          if (this.out <= 0) {
            this.setState('burrow');
            this.wait = rand(1, 1.8);
          }
          break;
        default:
          this.setState('burrow');
      }
    }

    updateDazed(dt) {
      // stunned up out of the sand: it sways there, mouth slack
      this.sway = Math.sin(this.stateTime * 6) * 2;
      this.mouth = 'open';
    }

    render(ctx, ox, oy) {
      if (this.gone) return;
      const F = this.play.level.floor, x = Math.round(this.x + ox), y = F + oy;
      // the mound of sand over it (or round its base)
      const moving = this.state === 'burrow' && Math.abs(this.body.vx) > 1;
      const mound = this.state === 'tremor' ? 1 + Math.min(1, this.stateTime / 0.8) * 0.6 : this.out > 0 ? 1.3 : moving || this.state === 'burrow' ? 1 : 0;
      if (mound > 0) {
        // a hump of churned-up sand: lit on top, a dark edge on its shaded side, its shadow cast left
        const w = Math.round(18 * mound), h = Math.max(2, Math.round(5 * mound + (this.state === 'tremor' ? Math.sin(this.stateTime * 40) : 0)));
        ctx.fillStyle = NT.Transitions.ditherStyle(ctx, 0.5, '#7a4a2a') || '#7a4a2a';
        ctx.fillRect(x - w - 7, y - 1, w + 4, 2);
        for (let r = 0; r <= h; r++) {
          const half = Math.max(1, Math.round(w * Math.sqrt(1 - (r / (h + 1)) ** 2)));
          ctx.fillStyle = r === h ? '#fff0c8' : r >= h - 1 ? '#f6d79c' : r > h / 2 ? '#e8b878' : '#b8804a';
          ctx.fillRect(x - half, y - r, half * 2, 1);
          ctx.fillStyle = '#8a5a34';
          ctx.fillRect(x - half, y - r, 1, 1);
          ctx.fillStyle = '#f6d79c';
          ctx.fillRect(x + half - 1, y - r, 1, 1);
        }
        // grains tumbling over the top of it
        ctx.fillStyle = '#fff6e0';
        for (let i = 0; i < 4; i++) {
          const u = ((this.stateTime * 3 + i * 0.27) % 1) * 2 - 1;
          ctx.fillRect(Math.round(x + u * w * 0.7), Math.round(y - h - 1 + Math.abs(u) * h * 0.6), 1, 1);
        }
        if (this.state === 'tremor') {
          ctx.fillStyle = '#7a4a2a';
          for (let i = -2; i <= 2; i++) ctx.fillRect(x + i * 5, y - h + Math.abs(i), 1, 2);
        }
      }
      if (this.out > 0.02) {
        const f = A.worm({ out: this.out, sway: this.sway, bend: Math.max(0, this.bend), mouth: this.mouth, hurt: this.flash > 0 })[this.facing];
        const shake = this.shake > 0 ? Math.round(Math.sin(this.shake * 120)) : 0;
        const fx = Math.round(this.x + ox - f.ax + shake), fy = Math.round(F + oy - f.ay - 1);
        ctx.drawImage(f.canvas, fx, fy);
        if (this.flash > 0) ctx.drawImage(f.white, fx, fy);
        // sand pouring off it at the base
        ctx.fillStyle = '#dca464';
        ctx.fillRect(x - 13, y - 3, 26, 3);
      }
    }

    renderBar(ctx, ox, oy) {
      if (this.out < 0.5) return;
      const h = this.height;
      this.body.h = Math.round(62 * this.out);
      super.renderBar(ctx, ox, oy);
      this.body.h = h;
    }
  }

  // --- sand crabs ----------------------------------------------------------------------------

  const CRAB = { hp: 26, xp: 26, walk: 30, scuttle: 70 };

  class Crab extends DesertFoe {
    constructor(play, o) {
      const pool = o.pool;
      super(play, Object.assign({ y: pool.bottom, section: { x0: pool.x0 + 2, x1: pool.x1 - 2 } }, o), { w: 12, h: 10, hp: CRAB.hp, xp: CRAB.xp });
      this.kind = 'crab';
      this.pool = pool;
      this.walked = 0;
      this.wander = pick([-1, 1]);
      this.setState('idle');
    }

    bounds() {
      return { x0: this.pool.x0 + 7, x1: this.pool.x1 - 7 };
    }

    /** You, in its water hole (or right at the edge of it, low enough to reach). */
    notices() {
      const p = this.play.player, P = this.pool;
      if (!p || p.state === 'ko') return false;
      return p.x > P.x0 - 30 && p.x < P.x1 + 30;
    }

    onAlert() {
      this.setState('engage');
      this.game.audio.play('crabClick');
    }

    onHurt() {
      this.game.audio.play('crabHurt');
    }

    onDie() {
      this.setState('dying');
      this.game.audio.play('crabDie');
    }

    updateDead(dt) {
      if (this.air) return;
      // belly up, floating up through the water and fading
      this.body.vy = -30;
      this.body.y = Math.max(this.pool.surface + 4, this.body.y - 30 * dt);
      this.fadeOut(0.8, 0.8);
    }

    physics(dt) {
      super.physics(dt);
      // heavier than water, but it slows the fall
      if (this.body.vy > 140) this.body.vy = 140;
    }

    think(dt) {
      const { p, dx, dist, dy } = this.target();
      const P = this.pool;
      if (this.shared(dt)) return;
      switch (this.state) {
        case 'idle':
          // pottering about the bottom
          if (this.stateTime > 1.4) {
            this.wander = -this.wander;
            this.stateTime = 0;
          }
          this.stepToward(this.x + this.wander * 20, CRAB.walk, dt);
          this.walked += Math.abs(this.body.vx) * dt;
          if (this.notices()) this.alert();
          break;
        case 'engage': {
          if (!this.notices()) {
            this.setState('idle');
            break;
          }
          this.faceTarget();
          const inWater = p.y > P.surface + 6;
          if (inWater && dist < 16 && Math.abs(dy) < 26 && this.attackCd <= 0) {
            this.setState('snapWind');
            break;
          }
          // you're up on the edge (or just above the water): it jumps out at you
          if (!inWater && dist < 46 && this.attackCd <= 0 && this.body.onGround) {
            this.setState('leapWind');
            this.game.audio.play('crabClick');
            break;
          }
          this.attackCd -= dt;
          this.stepToward(p.x, CRAB.scuttle, dt);
          this.walked += Math.abs(this.body.vx) * dt;
          break;
        }
        case 'snapWind':
          this.brake(dt);
          if (this.stateTime > 0.25) {
            this.setState('snap');
            this.game.audio.play('crabPinch');
          }
          break;
        case 'snap':
          this.brake(dt);
          if (this.stateTime < 0.12) this.strike([2, -12, 16, 14], { amount: 5, kb: 70 });
          if (this.stateTime > 0.35) {
            this.setState('engage');
            this.attackCd = rand(0.6, 1.1);
          }
          break;
        case 'leapWind':
          this.brake(dt);
          if (this.stateTime > 0.3) {
            this.setState('leap');
            this.body.vy = -470; // (high enough to clear the rim, if you're standing right on it)
            this.body.vx = clamp(dx * 2.2, -110, 110);
            this.body.onGround = false;
            this.game.audio.play('splashOut');
            this.hitDone = false;
          }
          break;
        case 'leap': {
          const r = this.strike([-8, -12, 16, 14], { amount: 6, kb: 90 });
          if (r === 'hurt') this.game.audio.play('crabPinch');
          if (this.body.onGround && this.stateTime > 0.2) {
            this.setState('engage');
            this.attackCd = rand(1, 1.6);
          }
          break;
        }
        default:
          this.setState('engage');
      }
    }

    pose() {
      const s = this.state;
      const p = { step: Math.floor(this.walked / 3) % 2, claw: 'shut' };
      if (this.dead && !this.air) return Object.assign(p, { dead: true });
      if (this.air || s === 'hurt' || this.status.disabled) return Object.assign(p, { hurt: true, claw: 'open' });
      if (s === 'snapWind' || s === 'leapWind' || s === 'leap') p.claw = 'open';
      return p;
    }

    render(ctx, ox, oy) {
      if (this.gone) return;
      const alpha = this.dead ? clamp(1 - (this.deadTime - 0.8) / 0.8, 0, 1) : 1;
      this.draw(ctx, A.crab(this.pose())[this.facing], ox, oy, alpha);
    }
  }

  // --- dust devils ------------------------------------------------------------------------------

  /** A dust devil on the sand, drifting at you; it spins you about if it catches you (a little damage). */
  class DustDevil {
    constructor(play, x) {
      this.play = play;
      this.x = x;
      this.vx = 0;
      this.life = rand(11, 16);
      this.time = 0;
      this.k = 0;
      this.hitCd = 0;
      this.seed = rand(0, 10);
      this.soundCd = 0;
    }

    update(dt) {
      const p = this.play.player, F = this.play.level.floor;
      this.time += dt;
      this.k = Math.max(0, Math.min(1, this.time / 1.2, (this.life - this.time) / 1.5));
      // it wanders your way
      const want = Math.sign(p.x - this.x) || 1;
      this.vx = approach(this.vx, want * 50, 45 * dt);
      this.x += (this.vx + Math.sin(this.time * 1.7 + this.seed) * 22) * dt;
      // on screen: you can hear it
      this.soundCd -= dt;
      const sx = this.x - this.play.camX;
      if (this.soundCd <= 0 && sx > -20 && sx < NT.Config.width + 20 && this.k > 0.5) {
        this.soundCd = 1.5;
        this.play.game.audio.play('dustDevil');
      }
      // sand kicked up round its foot
      if (Math.random() < dt * 20 * this.k) this.play.vfx.particles.spawn({ x: this.x + rand(-10, 10), y: F - 1, vx: rand(-40, 40), vy: -rand(20, 70), ay: 160, life: rand(0.4, 0.8), colors: ['#f2d7a2', '#d9b07a'], size: 1, layer: 0 });
      // caught in it
      this.hitCd -= dt;
      if (this.k > 0.4 && this.hitCd <= 0 && p.state !== 'ko') {
        const box = { x: this.x - 11, y: F - 72, w: 22, h: 72 };
        if (overlaps(box, p.hurtbox())) {
          this.hitCd = 1.4;
          const res = p.takeHit({ amount: 4, dir: p.x >= this.x ? 1 : -1, kb: 150, sound: 'dustHit', by: 'devil' });
          if (res === 'hurt') p.body.vy = -230; // spun up off your feet
          if (res !== 'miss') this.play.vfx.dust(p.x, p.y - 10, 8, { spread: 8, up: 30 });
        }
      }
      return this.time < this.life;
    }

    render(ctx, camX, ox, oy) {
      const sx = this.x - camX;
      if (sx < -60 || sx > NT.Config.width + 60) return;
      A.drawDevil(ctx, sx + ox, this.play.level.floor + oy, 76, this.time, this.k, this.seed);
    }
  }

  // --- tumbleweeds on the wind (the storm) -----------------------------------------------------

  /**
   * A tumbleweed blown through fast. Block it and it bursts on you (nothing); let it hit you and
   * you're knocked back (no damage); hit it and it bursts. It's a target, but not an enemy.
   */
  class FlyingWeed {
    constructor(play, x) {
      this.play = play;
      const F = play.level.floor;
      this.body = { x, y: F - rand(4, 20) };
      this.vx = -rand(300, 420);
      this.vy = 0;
      this.roll = 0;
      this.gone = false;
      this.dead = false;
      this.air = false;
      this.quiet = true; // (no damage numbers off it)
      this.isEnemy = false;
      this.height = 14;
      this.whoosh = false;
    }

    get x() { return this.body.x; }
    get y() { return this.body.y; }

    hurtbox() {
      return { x: this.x - 7, y: this.y - 14, w: 14, h: 14 };
    }

    hit() {
      this.burst();
    }

    stick() {}

    burst() {
      if (this.gone) return;
      this.gone = true;
      const v = this.play.vfx;
      for (let i = 0; i < 16; i++) v.particles.spawn({ x: this.x + rand(-6, 6), y: this.y - rand(2, 12), vx: rand(-110, 110) + this.vx * 0.15, vy: -rand(30, 160), ay: 420, life: rand(0.4, 0.9), colors: ['#b8945a', '#9a7a4a', '#7a5e38'], w: pick([1, 2, 3]), h: 1, layer: 1 });
      this.play.game.audio.play('tumbleBreak');
    }

    update(dt) {
      if (this.gone) return false;
      const F = this.play.level.floor, p = this.play.player;
      this.body.x += this.vx * dt;
      this.vy += 600 * dt;
      this.body.y += this.vy * dt;
      if (this.body.y >= F) {
        this.body.y = F;
        this.vy = -rand(80, 200);
      }
      this.roll += Math.abs(this.vx) * dt;
      const sx = this.x - this.play.camX;
      if (!this.whoosh && sx < NT.Config.width - 20) {
        this.whoosh = true;
        this.play.game.audio.play('tumbleFly');
      }
      // into you
      if (p.state !== 'ko' && overlaps(this.hurtbox(), p.hurtbox())) {
        const res = p.takeHit({ amount: 0, dir: Math.sign(this.vx) || -1, kb: 240, harmless: true, sound: 'tumbleHit' });
        if (res === 'hurt') {
          p.body.vy = -170; // knocked back off your feet (and that's all)
          this.burst();
        } else if (res !== 'miss') {
          this.burst();
        }
      }
      return !this.gone && sx > -60;
    }

    render(ctx, ox, oy) {
      if (this.gone) return;
      const fr = NT.DesertArt.tumbleweed(Math.floor(this.roll / 5) % 4);
      const x = Math.round(this.x + ox), y = Math.round(this.y + oy);
      // speed lines streaming off behind it
      ctx.fillStyle = 'rgba(255, 240, 210, 0.6)';
      for (let i = 0; i < 3; i++) ctx.fillRect(x + 8 + i * 3, y - 11 + i * 4, 6 + i * 2, 1);
      ctx.drawImage(fr, x - 7, y - 14);
    }
  }

  /** What turns up where (weights by how far in you are past the mask). */
  const TYPES = { mummy: Mummy, cactus: Cactus, scorpion: Scorpion, falcon: Falcon, worm: Worm, crab: Crab };

  NT.DesertFoes = { DesertFoe, Mummy, Cactus, Scorpion, Falcon, Worm, Crab, Needle, DustDevil, FlyingWeed, TYPES, MUMMY, CACTUS, SCORP, FALCON, WORM, CRAB };
})(window.NT);
