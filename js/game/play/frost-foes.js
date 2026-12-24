/*
 * What lives out in the glacial frostlands (art: js/art/frost-foes.js).
 *
 *   snowman   just a snowman, standing in the snow - until you get close. Then the coals light up and
 *             it comes after you in little hops (it has no legs): keeps a way off and lobs snowballs at
 *             you in an arc (block them; the sword knocks them back), and swipes at you with a stick arm
 *             if you get in close. Knocked down for good, it's a heap; the carrot pops out.
 *   golem     a hulk of glacier ice. Slow, and very hard to stagger: nothing does while it's swinging,
 *             and otherwise only every few hits (sooner with heavy ones); it hardly lifts. Up close a
 *             huge punch (it winds up for it: '!'); further off it raises both fists and pounds the
 *             ground, and a line of ice spikes bursts up out of it at you - jump it, or dash through
 *             it. With its fists in the ground it's open for a moment.
 *   wolf      a frost wolf, often two. Howls when it finds you; prowls round you a little way off,
 *             darts in to bite, and every so often crouches (it growls: '!') and springs at you.
 *   penguin   waddles at you, squawking; then flops onto its belly and comes sliding across the snow
 *             at you, beak first, fast - and bowls you over. Pecks, close up.
 *
 * And what isn't alive: snowballs come rolling through on the wind, gathering snow as
 * they come. Block one and it bursts on you (nothing); jump it, dash through it, or smash it. Let it get
 * you and you're rolled up inside it: it rolls on a bit with you in it, stops, and starts to crack (mash
 * anything to get out sooner)... and bursts, and that hurts.
 *
 * In the winter coat (from the goblins' camp in the cave: js/game/states/cave-state.js) none of the snow or ice hurts:
 * snowballs and ice spikes burst off it, and a rolling snowball bursts on you instead of rolling you up (cold: true on
 * each; js/game/play/player.js keeps them out). The goblins' snowballs are these same ones (js/game/play/cave-foes.js).
 *
 * They're Enemy subclasses (js/game/play/enemies.js), by way of the desert's DesertFoe (they notice you
 * by how close you are, there's no section): launches, juggles, slams, status effects and your blocks all
 * work on them as on everything else.
 */
(function (NT) {
  'use strict';

  const { clamp, rand, pick, approach } = NT.Utils;
  const A = NT.FrostFoesArt;
  const W = NT.Config.width;
  const SNOWBITS = ['#ffffff', '#e2ebf8', '#c2d2ec', '#9db0d6'];
  const ICEBITS = ['#ffffff', '#e6f8ff', '#a6d8f4', '#68a4d8', '#3f74b0'];

  /** Out here: no water to keep out of, only the ice wall behind you; a blue shadow on the snow. */
  class FrostFoe extends NT.DesertFoes.DesertFoe {
    constructor(play, o, size) {
      super(play, o, size);
      this.landSound = 'snowLand';
    }

    bounds() {
      return { x0: this.play.level.minX + 14, x1: 1e9 };
    }

    shadow(ctx, ox, oy, w) {
      const F = this.play.level.floor, k = Math.max(0.3, 1 - Math.max(0, F - this.y) / 90);
      const ww = Math.round(w * k);
      ctx.fillStyle = NT.Transitions.ditherStyle(ctx, 0.4 * k + 0.1, '#5a6c96') || '#5a6c96';
      ctx.fillRect(Math.round(this.x - ww / 2 + ox), F - 1 + oy, ww, 2);
    }

    /** Snow (or whatever it's made of) knocked off it. */
    puff(n, up, cols = SNOWBITS) {
      const v = this.play.vfx, F = this.play.level.floor;
      for (let i = 0; i < n; i++) v.particles.spawn({ x: this.x + rand(-6, 6), y: this.y - rand(4, up), vx: rand(-80, 80), vy: -rand(30, 150), ay: 480, life: rand(0.4, 0.9), colors: cols, size: pick([1, 1, 2]), floor: F - 1, bounce: 0.2, layer: 1 });
    }
  }

  // --- snowmen ---------------------------------------------------------------------------------

  const SNOWMAN = { hp: 70, xp: 55, hop: 40, keep: [80, 150], reach: 30, wake: 130, range: 270 };
  const GRAV = 460; // (its snowballs)

  /** A snowball lobbed at you: a bullet in all but looks and the arc (block it; the sword knocks it back). */
  class Snowball extends NT.Projectiles.Bullet {
    constructor(play, shooter, x, y, tx, ty) {
      super(play, shooter, x, y, 0, { speed: 1, dmg: 6 });
      this.cold = true; // (the winter coat keeps it out)
      const dx = tx - x, T = clamp(Math.abs(dx) / 190, 0.42, 1.05);
      this.vx = dx / T;
      this.vy = (ty - y - 0.5 * GRAV * T * T) / T;
      this.hurtSound = 'snowPuff';
      this.wallSound = null; // (into the snow: just a puff)
    }

    update(dt) {
      this.vy += GRAV * dt;
      return super.update(dt);
    }

    spark(x, y) {
      const v = this.play.vfx, F = this.play.level.floor;
      for (let i = 0; i < 9; i++) v.particles.spawn({ x, y: Math.min(y, F - 1), vx: rand(-70, 70), vy: -rand(30, 120), ay: 420, life: rand(0.3, 0.6), colors: SNOWBITS, size: pick([1, 1, 2]), floor: F - 1, layer: 1 });
      this.play.game.audio.play('snowPuff');
    }

    render(ctx, ox, oy) {
      ctx.drawImage(A.shot(), Math.round(this.x + ox - 3), Math.round(this.y + oy - 3));
    }

    renderGlow() {}
  }

  class Snowman extends FrostFoe {
    constructor(play, o) {
      super(play, o, { w: 16, h: 40, hp: SNOWMAN.hp, xp: SNOWMAN.xp });
      this.kind = 'snowman';
      this.throwCd = rand(0.6, 1.2);
      this.hopT = 0;
      this.lift = 0;
      this.setState('asleep'); // (just a snowman)
    }

    onAlert() {
      this.setState('wake');
      this.game.audio.play('snowmanWake');
      this.play.vfx.label(this.x, this.y - 52, '!', '#ff8a5a', true);
      this.puff(8, 34);
    }

    onHurt() {
      this.game.audio.play('snowmanHurt');
      this.puff(6, 28);
    }

    onDie() {
      this.setState('dying');
      this.game.audio.play('snowmanDie');
      this.puff(26, 34);
      // ...and the carrot pops out
      const F = this.play.level.floor;
      this.play.vfx.particles.spawn({ x: this.x + this.facing * 6, y: this.y - 34, vx: this.facing * rand(30, 70), vy: -rand(170, 230), ay: 520, life: 1.8, colors: ['#f08a2a'], w: 3, h: 1, floor: F - 1, bounce: 0.3, layer: 1, force: true });
    }

    updateDead(dt) {
      if (this.air) return;
      this.brake(dt, 600);
      this.fadeOut(1.6, 0.8);
    }

    think(dt) {
      const { p, dx, dist, dy } = this.target();
      this.throwCd -= dt;
      this.lift = 0;
      if (this.shared(dt)) return;
      switch (this.state) {
        case 'asleep':
          this.brake(dt);
          if (this.notices(SNOWMAN.wake)) this.alert();
          break;
        case 'wake':
          this.brake(dt);
          this.faceTarget();
          if (this.stateTime > 0.7) this.setState('engage');
          break;
        case 'engage': {
          if (p.state === 'ko' || dist > 520) {
            this.brake(dt);
            break;
          }
          this.faceTarget();
          if (dist < SNOWMAN.reach && Math.abs(dy) < 30 && this.attackCd <= 0) {
            this.setState('slapWind');
            break;
          }
          if (this.throwCd <= 0 && dist > 46 && dist < SNOWMAN.range && Math.abs(dy) < 80) {
            this.setState('windup');
            break;
          }
          this.attackCd -= dt;
          // keep its distance: in close it backs off, far off it hops in
          let goal = this.x;
          if (dist > SNOWMAN.keep[1]) goal = p.x - Math.sign(dx) * SNOWMAN.keep[1];
          else if (dist < SNOWMAN.keep[0] && this.throwCd < 1) goal = p.x - Math.sign(dx) * SNOWMAN.keep[0];
          this.hop(goal, dt);
          this.faceTarget();
          break;
        }
        case 'windup':
          this.brake(dt);
          this.faceTarget();
          if (this.stateTime > 0.55) {
            this.setState('throw');
            this.lob();
          }
          break;
        case 'throw':
          this.brake(dt);
          if (this.stateTime > 0.4) {
            this.setState('engage');
            this.throwCd = rand(1.8, 2.8);
          }
          break;
        case 'slapWind':
          this.brake(dt);
          if (this.stateTime > 0.38) {
            this.setState('slap');
            this.game.audio.play('snowmanSlap');
          }
          break;
        case 'slap': {
          this.brake(dt);
          if (this.stateTime < 0.15) {
            const r = this.strike([2, -36, 30, 32], { amount: 9, kb: 170 });
            if (r === 'hurt' || r === 'block') this.play.vfx.impact(p.x - this.facing * 4, p.y - 18, this.facing, { size: 6, lines: 6, sparks: 5, sparkColors: ['#ffffff', '#8a6a58', '#6a4c44'] });
          }
          if (this.stateTime > 0.4) this.setState('recover');
          break;
        }
        case 'recover':
          this.brake(dt);
          if (this.stateTime > 0.45) {
            this.setState('engage');
            this.attackCd = rand(0.7, 1.3);
          }
          break;
        default:
          this.setState('engage');
      }
    }

    /** It gets about in little hops (it has no legs): up off the snow, along, and down with a crunch. */
    hop(goal, dt) {
      if (Math.abs(goal - this.x) < 4) {
        this.brake(dt);
        this.hopT = 0;
        return;
      }
      const T = 0.55, was = (this.hopT % T) / T;
      this.hopT += dt;
      const ph = (this.hopT % T) / T;
      if (ph < 0.6) {
        this.stepToward(goal, SNOWMAN.hop / 0.6, dt);
        this.lift = Math.sin((ph / 0.6) * Math.PI) * 5;
      } else {
        this.brake(dt, 1400);
        if (was < 0.6) {
          this.game.audio.play('snowStep');
          this.play.vfx.dust(this.x, this.y, 3, { spread: 6, up: 8 });
        }
      }
    }

    /** A snowball, lobbed at where you're going to be. */
    lob() {
      const p = this.play.player;
      this.play.projectiles.push(new Snowball(this.play, this, this.x - this.facing * 2, this.y - 48, p.x + p.body.vx * 0.3, p.y - 16));
      this.game.audio.play('snowmanThrow');
    }

    pose() {
      const s = this.state, t = this.stateTime;
      if (this.air || s === 'hurt' || s === 'down' || s === 'rise' || this.status.disabled) return { arms: 'up', face: 'hurt' };
      if (s === 'asleep') return { arms: 'rest', face: 'asleep' };
      if (s === 'wake') return { arms: t < 0.35 ? 'up' : 'rest', face: 'angry', bob: t < 0.12 ? 1 : t < 0.3 ? 2 : 0 };
      if (s === 'windup') return { arms: 'wind', face: 'angry', bob: t > 0.3 ? 1 : 0 };
      if (s === 'throw') return { arms: 'throw', face: 'yell', bob: t < 0.1 ? 2 : 0 };
      if (s === 'slapWind') return { arms: 'up', face: 'angry', bob: 1 };
      if (s === 'slap') return { arms: 'slap', face: 'yell' };
      return { arms: 'rest', face: 'angry', bob: this.lift > 2 ? 2 : this.lift > 0 ? 0 : this.hopT > 0 ? 1 : 0 };
    }

    render(ctx, ox, oy) {
      if (this.gone) return;
      this.shadow(ctx, ox, oy, 20);
      if (this.dead && !this.air) {
        this.draw(ctx, A.snowman({ heap: true })[this.facing], ox, oy, clamp(1 - (this.deadTime - 1.6) / 0.8, 0, 1));
        return;
      }
      this.draw(ctx, A.snowman(this.pose())[this.facing], ox, oy, 1, this.air ? 0 : Math.round(this.lift));
    }
  }

  // --- ice golems ------------------------------------------------------------------------------

  const GOLEM = { hp: 240, xp: 170, walk: 17, reach: 46, pound: [56, 210], poise: 4 };
  const BUSY = new Set(['roar', 'punchWind', 'punch', 'raise']); // (nothing staggers it, or lifts it)

  /** A line of ice spikes bursting up out of the ground, one after another, away from the golem's fists. */
  class IceSpikes {
    constructor(play, by, x, dir) {
      this.play = play;
      this.by = by; // (the golem)
      this.dir = dir;
      this.hostile = true;
      this.time = 0;
      this.hitDone = false;
      this.spikes = [];
      for (let i = 0; i < 8; i++) {
        const sx = x + dir * (16 + i * 21);
        if (sx < play.level.minX + 4) break;
        this.spikes.push({ x: sx, at: 0.06 + i * 0.07, h: 14 + Math.min(12, i * 2) + Math.floor(rand(-2, 3)), seed: Math.floor(rand(0, 99)), up: false });
      }
    }

    update(dt) {
      this.time += dt;
      const p = this.play.player, F = this.play.level.floor, v = this.play.vfx;
      let live = false;
      for (const s of this.spikes) {
        const t = this.time - s.at;
        if (t < 0.95) live = true;
        if (t < 0) continue;
        if (!s.up) {
          s.up = true;
          this.play.game.audio.play('iceSpike');
          for (let k = 0; k < 6; k++) v.particles.spawn({ x: s.x + rand(-4, 4), y: F - rand(0, 6), vx: rand(-60, 60), vy: -rand(60, 160), ay: 520, life: rand(0.3, 0.6), colors: ICEBITS, size: 1, floor: F - 1, layer: 1 });
          v.dust(s.x, F, 3, { spread: 6, up: 10 });
        }
        // it comes up under you (jump it, or dash through it)
        if (!this.hitDone && t < 0.16 && p.state !== 'ko' && Math.abs(p.x - s.x) < 9 && p.y > F - s.h * 0.6) {
          this.hitDone = true;
          const res = p.takeHit({ amount: 13, dir: this.dir, kb: 140, cold: true, by: this.by });
          if (res === 'hurt') p.body.vy = -300;
          if (res !== 'miss') v.sparks(p.x, F - 10, -this.dir, 6, ICEBITS);
        }
      }
      return live;
    }

    render(ctx, ox, oy) {
      const F = this.play.level.floor;
      for (const s of this.spikes) {
        const t = this.time - s.at;
        if (t < 0) continue;
        // up out of the ground fast, a moment, then back down into it
        const k = t < 0.07 ? t / 0.07 : t > 0.65 ? Math.max(0, 1 - (t - 0.65) / 0.3) : 1;
        const c = A.spike(s.h, s.seed), hh = Math.round(c.height * k);
        if (hh <= 0) continue;
        ctx.drawImage(c, 0, 0, c.width, hh, Math.round(s.x - c.width / 2 + ox), F - hh + 1 + oy, c.width, hh);
      }
    }
  }

  class IceGolem extends FrostFoe {
    constructor(play, o) {
      super(play, o, { w: 30, h: 56, hp: GOLEM.hp, xp: GOLEM.xp });
      this.kind = 'golem';
      this.launchScale = 0.4;
      this.poise = 0;
      this.poundCd = rand(1.5, 3);
      this.walked = 0;
      this.stepped = 0;
      this.setState('idle');
    }

    hit(h) {
      if (h.launch && BUSY.has(this.state)) h = Object.assign({}, h, { launch: 0 }); // (mid-swing, nothing lifts it)
      super.hit(h);
    }

    /** It takes a lot to stagger: nothing does mid-swing, and otherwise only every few hits (sooner with heavy ones). */
    armored(h) {
      if (!BUSY.has(this.state)) {
        this.poise += h.heavy || h.crit ? 2 : 1;
        if (this.poise >= GOLEM.poise) {
          this.poise = 0;
          return false;
        }
      }
      this.play.vfx.sparks(this.x, this.y - 30, -h.dir, 5, ICEBITS);
      this.game.audio.play('golemHurt');
      return true;
    }

    onAlert(silent) {
      if (silent) {
        this.setState('engage');
        return;
      }
      this.setState('roar');
      this.game.audio.play('golemRoar');
      this.game.camera.shake(0.25);
      this.play.vfx.label(this.x, this.y - 68, '!', '#7ff0ff', true);
    }

    onHurt() {
      this.game.audio.play('golemHurt');
      this.play.vfx.sparks(this.x, this.y - 30, this.facing, 6, ICEBITS);
    }

    onDie() {
      this.setState('dying');
      this.game.audio.play('golemDie');
      this.shake = 0.45; // (a groan, a shudder... and then it comes apart)
    }

    updateDead(dt) {
      if (this.air) return;
      this.brake(dt, 600);
      if (!this.broke && this.deadTime > 0.45) {
        this.broke = true;
        const v = this.play.vfx, F = this.play.level.floor;
        for (let i = 0; i < 30; i++) v.particles.spawn({ x: this.x + rand(-14, 14), y: this.y - rand(4, 50), vx: rand(-150, 150), vy: -rand(60, 240), ay: 600, life: rand(0.7, 1.4), colors: ICEBITS, size: pick([1, 2, 2, 3]), floor: F - 1, bounce: 0.3, layer: 1 });
        v.flash('#e6f8ff', 0.3, 0.12);
        v.quake(this.x, F, { r: 40, color: '#e6f8ff' });
        this.game.camera.shake(0.45);
      }
      this.fadeOut(2.2, 0.9);
    }

    think(dt) {
      const { p, dx, dist, dy } = this.target();
      this.poundCd -= dt;
      this.poise = Math.max(0, this.poise - dt * 0.7);
      if (this.shared(dt)) return;
      switch (this.state) {
        case 'idle':
          this.brake(dt);
          if (this.notices(290)) this.alert();
          break;
        case 'roar':
          this.brake(dt);
          this.faceTarget();
          if (this.stateTime > 1.1) this.setState('engage');
          break;
        case 'engage':
          if (p.state === 'ko' || dist > 560) {
            this.brake(dt);
            break;
          }
          this.faceTarget();
          if (dist < GOLEM.reach && Math.abs(dy) < 40 && this.attackCd <= 0) {
            this.setState('punchWind');
            this.game.audio.play('golemWindup');
            this.play.vfx.label(this.x, this.y - 68, '!', '#ff6a5a', true);
            break;
          }
          if (this.poundCd <= 0 && dist > GOLEM.pound[0] && dist < GOLEM.pound[1] && Math.abs(dy) < 60) {
            this.setState('raise');
            this.game.audio.play('golemWindup');
            this.play.vfx.label(this.x, this.y - 68, '!', '#ff6a5a', true);
            break;
          }
          this.attackCd -= dt;
          this.stepToward(p.x - Math.sign(dx) * 34, GOLEM.walk, dt);
          this.footfalls(dt);
          break;
        case 'punchWind':
          this.brake(dt);
          if (this.stateTime > 0.65) {
            this.setState('punch');
            this.body.vx = this.facing * 90; // (it throws its weight into it)
            this.game.audio.play('golemPunch');
          }
          break;
        case 'punch': {
          this.brake(dt, 400);
          if (this.stateTime < 0.18) {
            const r = this.strike([4, -48, 42, 40], { amount: 16, kb: 290 });
            if (r === 'hurt') p.body.vy = -210;
            if (r === 'hurt' || r === 'block') {
              this.play.vfx.impact(p.x - this.facing * 4, p.y - 20, this.facing, { size: 9, lines: 9, sparks: 9, sparkColors: ICEBITS });
              this.game.camera.shake(0.35);
            }
          }
          if (this.stateTime > 0.4) {
            this.setState('recover');
            this.attackCd = rand(1.1, 1.8);
          }
          break;
        }
        case 'raise':
          this.brake(dt);
          this.faceTarget();
          if (this.stateTime > 0.85) {
            this.setState('slam');
            this.pound();
          }
          break;
        case 'slam':
          // its fists in the ground: open for a moment
          this.brake(dt);
          if (this.stateTime > 1.0) {
            this.setState('recover');
            this.poundCd = rand(4.5, 6.5);
          }
          break;
        case 'recover':
          this.brake(dt);
          if (this.stateTime > 0.6) this.setState('engage');
          break;
        default:
          this.setState('engage');
      }
    }

    /** Its footsteps: you feel them. */
    footfalls(dt) {
      this.walked += Math.abs(this.body.vx) * dt;
      if (this.walked - this.stepped < 12) return;
      this.stepped = this.walked;
      const sx = this.x - this.play.camX;
      if (sx > -40 && sx < W + 40) {
        this.game.audio.play('golemStep');
        this.game.camera.shake(0.06);
      }
      this.play.vfx.dust(this.x + this.facing * 6, this.y, 3, { spread: 6, up: 8 });
    }

    /** Both fists into the ground: a quake, and a line of ice spikes bursting up out of it at you. */
    pound() {
      const v = this.play.vfx, F = this.play.level.floor, x = this.x + this.facing * 22;
      this.game.audio.play('golemPound');
      this.game.camera.shake(0.6);
      v.quake(x, F, { r: 50, color: '#e6f8ff' });
      v.flash('#e6f8ff', 0.2, 0.08);
      for (let i = 0; i < 16; i++) v.particles.spawn({ x: x + rand(-10, 10), y: F - rand(0, 4), vx: rand(-120, 120), vy: -rand(60, 220), ay: 560, life: rand(0.5, 1), colors: SNOWBITS, size: pick([1, 2]), floor: F - 1, bounce: 0.2, layer: 1 });
      this.play.projectiles.push(new IceSpikes(this.play, this, x, this.facing));
    }

    pose() {
      const s = this.state, t = this.stateTime;
      if (this.air || s === 'hurt' || s === 'down' || s === 'rise' || this.status.disabled) return { arms: 'rest', hurt: true, step: 1 };
      if (s === 'roar') return { arms: t > 0.2 ? 'roar' : 'rest', glow: 2, step: 1 };
      if (s === 'punchWind') return { arms: 'wind', glow: t > 0.3 ? 2 : 1, step: 1 };
      if (s === 'punch') return { arms: 'punch', glow: 1, step: 2 };
      if (s === 'raise') return { arms: 'raise', glow: t > 0.4 ? 2 : 1, step: 1 };
      if (s === 'slam') return { arms: 'slam', glow: t < 0.3 ? 2 : 0, step: 1 };
      return { arms: 'rest', step: Math.abs(this.body.vx) > 1 ? Math.floor(this.walked / 12) % 4 : 1 };
    }

    render(ctx, ox, oy) {
      if (this.gone) return;
      this.shadow(ctx, ox, oy, 34);
      if (this.dead && !this.air) {
        const f = A.golem(this.broke ? { rubble: true } : { arms: 'rest', hurt: true, step: 1 })[this.facing];
        this.draw(ctx, f, ox, oy, clamp(1 - (this.deadTime - 2.2) / 0.9, 0, 1));
        return;
      }
      this.draw(ctx, A.golem(this.pose())[this.facing], ox, oy);
    }
  }

  // --- frost wolves ----------------------------------------------------------------------------

  const WOLF = { hp: 55, xp: 50, walk: 50, run: 125, keep: [70, 120], lunge: [46, 150], reach: 26 };

  class Wolf extends FrostFoe {
    constructor(play, o) {
      super(play, o, { w: 22, h: 18, hp: WOLF.hp, xp: WOLF.xp });
      this.kind = 'wolf';
      this.launchScale = 1.05;
      this.lungeCd = rand(0.8, 1.8);
      this.walked = 0;
      this.setState('idle');
    }

    onAlert(silent) {
      this.setState(silent ? 'engage' : 'howl');
      if (!silent) this.game.audio.play('wolfHowl');
      this.play.vfx.label(this.x, this.y - 30, '!', '#ffd84a', true);
    }

    onHurt() {
      this.game.audio.play('wolfHurt');
      this.puff(3, 12);
    }

    onDie() {
      this.setState('dying');
      this.game.audio.play('wolfDie');
      this.puff(10, 10);
    }

    updateDead(dt) {
      if (this.air) return;
      this.brake(dt, 500);
      this.fadeOut(1.2, 0.7);
    }

    think(dt) {
      const { p, dx, dist, dy } = this.target();
      this.lungeCd -= dt;
      if (this.shared(dt)) return;
      switch (this.state) {
        case 'idle':
          this.brake(dt);
          if (this.notices(280)) this.alert();
          break;
        case 'howl':
          this.brake(dt);
          this.faceTarget();
          if (this.stateTime > 1.2) this.setState('engage');
          break;
        case 'engage': {
          if (p.state === 'ko' || dist > 560) {
            this.brake(dt);
            break;
          }
          this.faceTarget();
          if (dist < WOLF.reach && Math.abs(dy) < 24 && this.attackCd <= 0) {
            this.setState('snapWind');
            break;
          }
          if (this.lungeCd <= 0 && dist > WOLF.lunge[0] && dist < WOLF.lunge[1] && Math.abs(dy) < 30) {
            this.setState('crouch');
            this.game.audio.play('wolfGrowl');
            this.play.vfx.label(this.x, this.y - 30, '!', '#ff6a5a', true);
            break;
          }
          this.attackCd -= dt;
          // prowling: it keeps a little way off, and darts in to bite now and then
          let goal = this.x, speed = WOLF.walk;
          if (dist > WOLF.keep[1]) {
            goal = p.x - Math.sign(dx) * WOLF.keep[0];
            speed = dist > 200 ? WOLF.run : WOLF.walk * 1.4;
          } else if (this.attackCd <= 0 && this.lungeCd > 1) {
            goal = p.x - Math.sign(dx) * 18;
            speed = WOLF.run;
          } else if (dist < WOLF.keep[0] - 20) {
            goal = p.x - Math.sign(dx) * WOLF.keep[0];
          }
          this.stepToward(goal, speed, dt);
          this.faceTarget();
          this.walked += Math.abs(this.body.vx) * dt;
          break;
        }
        case 'crouch':
          this.brake(dt);
          this.faceTarget();
          if (this.stateTime > 0.42) {
            this.setState('lunge');
            this.body.vx = this.facing * 270;
            this.body.vy = -200;
            this.body.onGround = false;
            this.game.audio.play('wolfBite');
          }
          break;
        case 'lunge': {
          const r = this.strike([0, -18, 24, 18], { amount: 10, kb: 160 });
          if (r === 'hurt' || r === 'block') this.play.vfx.impact(p.x - this.facing * 4, p.y - 14, this.facing, { size: 6, lines: 6, sparks: 5, sparkColors: ['#ffffff', '#eaf0f8', '#ff9a8a'] });
          if ((this.stateTime > 0.08 && this.body.onGround) || this.stateTime > 1.5) {
            this.setState('skid');
            this.play.vfx.dust(this.x, this.y, 5, { spread: 8, up: 10 });
          }
          break;
        }
        case 'skid':
          this.brake(dt, 500);
          if (this.stateTime > 0.45) {
            this.setState('engage');
            this.lungeCd = rand(2.2, 3.4);
          }
          break;
        case 'snapWind':
          this.brake(dt);
          if (this.stateTime > 0.2) {
            this.setState('snap');
            this.game.audio.play('wolfBite');
          }
          break;
        case 'snap':
          this.brake(dt);
          if (this.stateTime < 0.12) this.strike([4, -16, 22, 14], { amount: 7, kb: 90 });
          if (this.stateTime > 0.35) {
            this.setState('engage');
            this.attackCd = rand(0.7, 1.3);
          }
          break;
        default:
          this.setState('engage');
      }
    }

    pose() {
      const s = this.state;
      if (this.dead && !this.air) return { mode: 'dead' };
      if (this.air || s === 'hurt' || s === 'down' || s === 'rise' || this.status.disabled) return { mode: 'hurt' };
      if (s === 'howl') return { mode: this.stateTime > 0.15 ? 'howl' : 'stand' };
      if (s === 'crouch' || s === 'snapWind') return { mode: 'crouch' };
      if (s === 'lunge') return { mode: 'leap' };
      if (s === 'snap') return { mode: 'bite' };
      const sp = Math.abs(this.body.vx);
      if (sp > 1) return { mode: sp > 80 ? 'run' : 'walk', step: Math.floor(this.walked / (sp > 80 ? 6 : 4)) % 6 };
      return { mode: 'stand' };
    }

    render(ctx, ox, oy) {
      if (this.gone) return;
      this.shadow(ctx, ox, oy, 22);
      this.draw(ctx, A.wolf(this.pose())[this.facing], ox, oy, this.dead ? clamp(1 - (this.deadTime - 1.2) / 0.7, 0, 1) : 1);
    }
  }

  // --- penguins --------------------------------------------------------------------------------

  const PENGUIN = { hp: 42, xp: 40, waddle: 28, slide: 290, range: [64, 230], reach: 20 };

  class Penguin extends FrostFoe {
    constructor(play, o) {
      super(play, o, { w: 14, h: 24, hp: PENGUIN.hp, xp: PENGUIN.xp });
      this.kind = 'penguin';
      this.slideCd = rand(0.8, 1.6);
      this.walked = 0;
      this.setState('idle');
    }

    get sliding() {
      return !this.dead && (this.state === 'slide' || this.state === 'flop');
    }

    hurtbox() {
      if (!this.sliding) return super.hurtbox();
      return { x: this.x - 11, y: this.y - 10, w: 22, h: 10 };
    }

    onAlert(silent) {
      this.setState(silent ? 'engage' : 'squawk');
      if (!silent) this.game.audio.play('penguinSquawk');
      this.play.vfx.label(this.x, this.y - 36, '!', '#f0a038', true);
    }

    onHurt() {
      this.game.audio.play('penguinHurt');
      this.puff(3, 16, ['#ffffff', '#2e364e', '#46506c']);
    }

    onDie() {
      this.setState('dying');
      this.game.audio.play('penguinDie');
    }

    updateDead(dt) {
      if (this.air) return;
      this.brake(dt, 300);
      this.fadeOut(1.2, 0.7);
    }

    think(dt) {
      const { p, dx, dist, dy } = this.target();
      this.slideCd -= dt;
      if (this.shared(dt)) return;
      switch (this.state) {
        case 'idle':
          this.brake(dt);
          if (this.notices(250)) this.alert();
          break;
        case 'squawk':
          this.brake(dt);
          this.faceTarget();
          if (this.stateTime > 0.6) this.setState('engage');
          break;
        case 'engage': {
          if (p.state === 'ko' || dist > 520) {
            this.brake(dt);
            break;
          }
          this.faceTarget();
          if (this.slideCd <= 0 && dist > PENGUIN.range[0] && dist < PENGUIN.range[1] && Math.abs(dy) < 20) {
            this.setState('flop');
            this.game.audio.play('penguinSquawk');
            break;
          }
          if (dist < PENGUIN.reach && Math.abs(dy) < 20 && this.attackCd <= 0) {
            this.setState('peckWind');
            break;
          }
          this.attackCd -= dt;
          this.stepToward(p.x - Math.sign(dx) * 16, PENGUIN.waddle, dt);
          this.walked += Math.abs(this.body.vx) * dt;
          break;
        }
        case 'flop':
          // over onto its belly...
          this.brake(dt);
          if (this.stateTime > 0.3) {
            this.setState('slide');
            this.body.vx = this.facing * PENGUIN.slide;
            this.game.audio.play('penguinSlide');
          }
          break;
        case 'slide': {
          // ...and away across the snow at you, beak first
          if (this.stateTime > 0.55) this.brake(dt, 260);
          const r = this.strike([-6, -12, 24, 12], { amount: 8, kb: 210 });
          if (r === 'hurt') p.body.vy = -230; // (bowled over)
          if (r === 'hurt' || r === 'block') this.play.vfx.impact(p.x - this.facing * 4, p.y - 8, this.facing, { size: 6, lines: 6, sparks: 5, sparkColors: SNOWBITS });
          if (Math.random() < dt * 30) this.play.vfx.particles.spawn({ x: this.x - this.facing * 8, y: this.y - 1, vx: -this.facing * rand(20, 60), vy: -rand(20, 60), ay: 300, life: rand(0.3, 0.5), colors: SNOWBITS, size: 1, layer: 0 });
          if (Math.abs(this.body.vx) < 30 || this.stateTime > 1.6) this.setState('getUp');
          break;
        }
        case 'getUp':
          this.brake(dt);
          if (this.stateTime > 0.5) {
            this.setState('engage');
            this.slideCd = rand(2.4, 3.6);
          }
          break;
        case 'peckWind':
          this.brake(dt);
          if (this.stateTime > 0.25) {
            this.setState('peck');
            this.game.audio.play('penguinSquawk');
          }
          break;
        case 'peck':
          this.brake(dt);
          if (this.stateTime < 0.12) this.strike([2, -22, 18, 14], { amount: 5, kb: 70 });
          if (this.stateTime > 0.35) {
            this.setState('engage');
            this.attackCd = rand(0.8, 1.4);
          }
          break;
        default:
          this.setState('engage');
      }
    }

    pose() {
      const s = this.state;
      if (this.dead && !this.air) return { mode: 'dead' };
      if (this.air || s === 'hurt' || s === 'down' || s === 'rise' || this.status.disabled) return { mode: 'hurt', flap: true };
      if (s === 'squawk') return { mode: 'squawk', flap: Math.floor(this.stateTime * 10) % 2 === 0 };
      if (s === 'peck') return { mode: 'squawk' };
      if (s === 'flop' || s === 'slide') return { mode: 'slide' };
      if (s === 'getUp' || s === 'peckWind') return { mode: 'stand', flap: true };
      if (Math.abs(this.body.vx) > 1) return { mode: 'waddle', step: Math.floor(this.walked / 3) % 4 };
      return { mode: 'stand' };
    }

    render(ctx, ox, oy) {
      if (this.gone) return;
      this.shadow(ctx, ox, oy, this.sliding ? 22 : 14);
      if (this.state === 'slide' && Math.abs(this.body.vx) > 120) {
        // speed lines off it
        ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
        const x = Math.round(this.x + ox - this.facing * 14), y = Math.round(this.y + oy);
        for (let i = 0; i < 3; i++) ctx.fillRect(this.facing > 0 ? x - 8 - i * 3 : x + 2 + i * 3, y - 9 + i * 3, 6 + i * 2, 1);
      }
      const lift = this.state === 'flop' ? Math.round(Math.sin(Math.min(1, this.stateTime / 0.3) * Math.PI) * 6) : 0;
      this.draw(ctx, A.penguin(this.pose())[this.facing], ox, oy, this.dead ? clamp(1 - (this.deadTime - 1.2) / 0.7, 0, 1) : 1, lift);
    }
  }

  // --- snowballs on the wind (the blizzard) ----------------------------------------------------

  const BALL = { r: [9, 12], max: 15, round: 21, speed: [140, 195] };
  const MASH = ['attack', 'jump', 'block', 'dash', 'beam', 'moveLeft', 'moveRight', 'move1', 'move2', 'move3'];

  /**
   * A snowball rolling through on the wind, gathering snow as it comes. Block it (or the mana shield) and it bursts
   * on you: nothing. Jump it, dash through it, or hit it and it bursts. Let it get you and you're rolled up inside
   * it: it rolls on a little way with you in it, stops, and cracks (mash anything: it cracks faster)... then bursts,
   * throws you out, and hurts. It's a target, but not an enemy.
   */
  class RollingSnowball {
    constructor(play, x) {
      this.play = play;
      this.body = { x, y: play.level.floor };
      this.r = rand(BALL.r[0], BALL.r[1]);
      this.vx = -rand(BALL.speed[0], BALL.speed[1]);
      this.roll = 0;
      this.time = 0;
      this.gone = false;
      this.dead = false;
      this.air = false;
      this.quiet = true; // (no damage numbers off it)
      this.isEnemy = false;
      this.trapped = false; // (you're in it)
      this.crack = 0;
      this.mash = 0;
      this.jolt = 0;
      this.rumble = 0;
    }

    get x() { return this.body.x; }
    get y() { return this.body.y; }
    get height() { return this.r * 2; }

    hurtbox() {
      const r = this.r;
      return { x: this.x - r + 2, y: this.y - 2 * r + 2, w: 2 * r - 4, h: 2 * r - 2 };
    }

    hit() {
      if (!this.trapped) this.burst();
    }

    stick() {}

    /** Smashed, or blocked: it bursts, and that's all. */
    burst() {
      if (this.gone) return;
      this.gone = true;
      const v = this.play.vfx, F = this.play.level.floor;
      for (let i = 0; i < 22; i++) v.particles.spawn({ x: this.x + rand(-this.r, this.r), y: this.y - rand(2, this.r * 2), vx: rand(-120, 120) + this.vx * 0.2, vy: -rand(40, 200), ay: 520, life: rand(0.5, 1), colors: SNOWBITS, size: pick([1, 2, 2]), floor: F - 1, bounce: 0.2, layer: 1 });
      this.play.game.audio.play('snowPuff');
      this.play.game.audio.play('snowThud');
    }

    update(dt) {
      if (this.gone) return false;
      this.time += dt;
      this.jolt = Math.max(0, this.jolt - dt);
      if (this.trapped) return this.updateTrapped(dt);
      const p = this.play.player, F = this.play.level.floor, v = this.play.vfx;
      this.body.x += this.vx * dt;
      this.roll += Math.abs(this.vx) * dt;
      this.r = Math.min(BALL.max, this.r + Math.abs(this.vx) * dt * 0.004); // (gathering snow as it comes)
      // on screen: you can hear it coming
      const sx = this.x - this.play.camX;
      this.rumble -= dt;
      if (this.rumble <= 0 && sx > -20 && sx < W + 20) {
        this.rumble = 0.3;
        this.play.game.audio.play('snowRoll');
      }
      if (Math.random() < dt * 24) v.particles.spawn({ x: this.x + this.r * 0.6 + rand(-3, 3), y: F - 1, vx: rand(10, 60), vy: -rand(30, 90), ay: 380, life: rand(0.3, 0.6), colors: SNOWBITS, size: 1, layer: 0 });
      if (this.touches(p)) {
        if (p.state === 'ko') this.burst(); // (over you, where you're lying)
        else this.reach(p);
      }
      return !this.gone && sx > -80;
    }

    /** Does it touch you (as a ball: you can get over the top of it)? */
    touches(p) {
      const hb = p.hurtbox(), cx = this.x, cy = this.y - this.r;
      const nx = clamp(cx, hb.x, hb.x + hb.w), ny = clamp(cy, hb.y, hb.y + hb.h);
      return Math.hypot(nx - cx, ny - cy) < this.r - 1;
    }

    /** It gets to you: blocked (or the mana shield, or the winter coat), it bursts; dashing (or just hit), you're through it; or in you go. */
    reach(p) {
      const dir = Math.sign(this.vx) || -1;
      if (p.shield > 0 || (p.state === 'block' && p.facesAttack({ dir })) || (p.hero.coldProof && p.state !== 'scripted')) {
        p.takeHit({ amount: 0, dir, kb: 120, harmless: true, cold: true });
        this.burst();
        return;
      }
      if (p.invuln > 0 || p.pinned || p.state === 'scripted') return;
      this.engulf(p);
    }

    engulf(p) {
      const g = this.play.game, v = this.play.vfx, F = this.play.level.floor;
      this.trapped = true;
      this.trapTime = 0;
      this.dir = Math.sign(this.vx) || -1;
      p.move = null;
      p.ability = null;
      p.control = false;
      p.setState('scripted');
      p.setAnim('hurt', true);
      p.body.vx = 0;
      p.body.vy = 0;
      p.pinned = true;
      p.invuln = 1e9; // (nothing else gets you in there)
      this.play.snowballed = this; // (the state stops drawing you)
      g.audio.play('snowballEngulf');
      g.camera.shake(0.3);
      v.label(p.x, p.y - 54, 'mmph!', '#ffffff', true);
      for (let i = 0; i < 14; i++) v.particles.spawn({ x: this.x + rand(-8, 8), y: F - rand(4, 30), vx: rand(-90, 90), vy: -rand(40, 160), ay: 500, life: rand(0.4, 0.8), colors: SNOWBITS, size: pick([1, 2]), floor: F - 1, layer: 1 });
    }

    /** You in it: it rolls on a little way, stops, and cracks... */
    updateTrapped(dt) {
      const p = this.play.player, g = this.play.game, v = this.play.vfx;
      this.trapTime += dt;
      this.r = approach(this.r, BALL.round, dt * 50); // (swallowing you up)
      this.vx = approach(this.vx, 0, dt * 240);
      this.body.x = Math.max(this.play.level.minX + this.r, this.body.x + this.vx * dt);
      this.roll += Math.abs(this.vx) * dt;
      p.body.x = this.x;
      p.body.y = this.y;
      p.body.vx = 0;
      p.body.vy = 0;
      // struggling: it cracks faster
      if (MASH.some((a) => g.input.wasPressed(a))) {
        this.mash++;
        this.jolt = 0.12;
        g.audio.play('snowballCreak');
        v.particles.spawn({ x: this.x + rand(-6, 6), y: this.y - this.r * 2, vx: rand(-40, 40), vy: -rand(40, 90), ay: 400, life: 0.5, colors: SNOWBITS, size: 1, layer: 1 });
      }
      const before = this.crack;
      this.crack = clamp((this.trapTime - 0.35) / 1.5 + this.mash * 0.07, 0, 1);
      if (Math.floor(before * 3) !== Math.floor(this.crack * 3)) {
        g.audio.play('snowballCreak');
        this.jolt = 0.15;
      }
      if (this.crack >= 1) this.explode(p);
      return !this.gone;
    }

    /** Cleared away without bursting (everything out here gone at once): you're just let out of it. */
    letGo() {
      const p = this.play.player;
      this.gone = true;
      if (this.play.snowballed !== this) return;
      this.play.snowballed = null;
      p.pinned = false;
      p.invuln = 0.5;
      if (p.state === 'scripted') {
        p.control = true;
        p.toFree();
      }
    }

    /** ...and bursts: you're thrown out of it, and that hurts. */
    explode(p) {
      const g = this.play.game, v = this.play.vfx, F = this.play.level.floor, s = this.play.hero.stats();
      this.gone = true;
      this.play.snowballed = null;
      p.pinned = false;
      p.invuln = 0;
      p.control = true;
      p.setState('idle');
      p.hurt({ dir: this.dir, kb: 170, by: 'snowball' }, Math.round(8 + s.maxHp * 0.1), s);
      if (p.state !== 'ko') p.body.vy = -250;
      g.audio.play('snowballBurst');
      g.camera.shake(0.5);
      this.play.hitstop = Math.max(this.play.hitstop, 0.07);
      v.flash('#ffffff', 0.45, 0.14);
      v.ring(this.x, this.y - this.r, 4, this.r + 18, 3, 0.35, '#ffffff');
      for (let i = 0; i < 46; i++) {
        const a = rand(0, Math.PI * 2), sp = rand(60, 260);
        v.particles.spawn({ x: this.x + Math.cos(a) * this.r * 0.6, y: this.y - this.r + Math.sin(a) * this.r * 0.6, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80, ay: 560, life: rand(0.6, 1.3), colors: SNOWBITS, size: pick([1, 2, 2, 3]), floor: F - 1, bounce: 0.25, layer: 1 });
      }
    }

    render(ctx, ox, oy) {
      if (this.gone) return;
      const r = Math.round(this.r), fr = NT.FrostArt.snowball(r, Math.floor(this.roll / 5) % 8);
      const j = this.jolt > 0 ? Math.round(Math.sin(this.time * 90) * 1.5) : 0;
      const tremble = this.trapped ? Math.round(Math.sin(this.time * 50) * this.crack) : 0;
      const x = Math.round(this.x + ox - fr.width / 2) + j + tremble, y = Math.round(this.y + oy - fr.height + 1);
      ctx.fillStyle = NT.Transitions.ditherStyle(ctx, 0.45, '#5a6c96') || '#5a6c96';
      ctx.fillRect(Math.round(this.x - r + ox), this.play.level.floor - 1 + oy, r * 2, 2);
      if (!this.trapped && Math.abs(this.vx) > 100) {
        // snow streaming off behind it
        ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
        for (let i = 0; i < 3; i++) ctx.fillRect(x + fr.width + 1 + i * 3, y + 4 + i * Math.round(r * 0.5), 5 + i * 2, 1);
      }
      ctx.drawImage(fr, x, y);
      if (this.trapped) this.renderCracks(ctx, x + fr.width / 2, y + fr.height / 2, r);
    }

    /** Cracks spreading across it as it gives. */
    renderCracks(ctx, cx, cy, r) {
      const n = Math.ceil(this.crack * 7);
      ctx.fillStyle = '#4a5a84';
      for (let i = 0; i < n; i++) {
        const a = i * 2.39 + 0.6, len = r * (0.35 + 0.6 * Math.min(1, this.crack * 1.4 - i * 0.08));
        if (len <= 1) continue;
        let x = cx + Math.cos(a) * 2, y = cy + Math.sin(a) * 2;
        for (let k = 0; k < len; k++) {
          const kink = Math.sin(k * 1.7 + i) > 0.4 ? 0.6 : 0;
          x += Math.cos(a) + Math.cos(a + 1.57) * kink;
          y += Math.sin(a) + Math.sin(a + 1.57) * kink;
          ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
        }
      }
    }
  }

  /** What can turn up out there (where: js/game/states/frost-state.js). */
  const TYPES = { snowman: Snowman, golem: IceGolem, wolf: Wolf, penguin: Penguin };

  NT.FrostFoes = { FrostFoe, Snowman, IceGolem, Wolf, Penguin, Snowball, IceSpikes, RollingSnowball, TYPES, SNOWMAN, GOLEM, WOLF, PENGUIN, BALL };
})(window.NT);
