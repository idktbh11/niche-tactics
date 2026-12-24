/*
 * The rest of the spies: out in the forest round the back of the elven kingdom (js/game/states/backwoods-state.js) once
 * ellia's with you. It's her they want. You're in the way. (Art: js/art/spies.js; the two who had her to start with are
 * js/game/play/ambush.js's.)
 *
 *   blade     red scarf. Fast, and never still: runs in, paces about just out of your reach (or goes clean over your head, to
 *             do it from the other side), drops down behind its knife ('!') - and lunges right through where you were
 *             standing. If it gets you, or nearly, it comes back up through you with the knife on its way out. Then it's
 *             off out of reach again. Every so often it ducks under one of your arrows (never two running)
 *   thrower   green scarf. Keeps well off and throws knives: one, or right down and three at once in a fan ('!': jump it, block
 *             it, or be somewhere else). Get in close and it's gone over backwards in a puff of smoke
 *
 * Only one of them ever comes at you at a time: the rest wait for it to finish. They never touch ellia. Killed, they go up
 * in smoke, and they're down for good like everything else.
 *
 * Lurkers is where they turn up from: you can't see them, and you can't tell where the next one is. The spots along the way
 * are laid out the same every time (each worth its experience once), but where you are when it goes off is different every
 * time you come through, and so is how they do it:
 *
 *   tree      leaves come down on you; then so does the spy
 *   bush      a bush goes, and there's somebody jumping out of it
 *   dark      a pair of eyes, between the trees; and then the rest of whoever it is steps out
 *   behind    somebody running, in the leaves, behind you
 *   smoke     something small lands by you, and goes off
 *
 * Stood still? They'll come to you.
 */
(function (NT) {
  'use strict';

  const { clamp, rand, pick } = NT.Utils;
  const W = NT.Config.width;

  // hp, experience, how fast (pacing / running); ring: how far off it paces about; keep: how far off it likes to stay;
  // wind: seconds of warning; and what each thing it does costs you
  const KINDS = {
    blade: { hp: 62, xp: 75, walk: 58, run: 136, ring: [56, 88], wind: 0.38, quick: 0.24, lunge: 12, slash: 8, drop: 12, kb: 150 },
    thrower: { hp: 48, xp: 70, walk: 46, run: 124, keep: [112, 184], range: 330, wind: 0.38, fanWind: 0.6, knife: 7, speed: 268 },
  };
  const VAULT = { up: 335, time: 0.48, past: 44 }; // over your head: how hard it jumps, how long that takes, how far past you it lands
  const SMOKE = ['#e6e6f0', '#b2b2c4', '#7c7c92', '#4a4a5c'];

  const BARKS = {
    alert: ['there.', 'found you.', 'the kid. now.', 'hand her over.', 'end of the line.', 'the boss wants her back.', 'evening.'],
    hurt: ['tch.', 'ow.', 'lucky.', 'noted.'],
    hit: ['too slow.', 'stay down.', 'nothing personal.', 'behind you. well, not now.'],
    duck: ['missed.', 'saw that.', 'close.'],
    away: ['nope.', 'too close.', 'personal space.'],
    die: ['you didn\'t see me.', 'i was never here.', 'so much for stealth.', 'somebody tell the boss.', 'worth it. (it was not.)'],
  };

  /** A throwing knife: flat, and fast. Block it (the sword knocks it back), jump it, or dash through it. */
  class Knife extends NT.Projectiles.Bullet {
    constructor(play, shooter, x, y, angle) {
      super(play, shooter, x, y, angle, { speed: KINDS.thrower.speed, dmg: KINDS.thrower.knife });
      this.hurtSound = 'knifeHit';
      this.wallSound = null;
    }

    update(dt) {
      const going = super.update(dt);
      // (into the ground: it stays there a moment)
      if (!going && this.y >= this.play.level.floor) {
        this.play.vfx.add(new Stuck(this.x, this.play.level.floor, Math.atan2(this.vy, this.vx)));
        this.play.game.audio.play('knifeStick');
      }
      return going;
    }

    spark(x, y, held) {
      const v = this.play.vfx;
      v.sparks(x, y, -this.dir, held ? 6 : 4, ['#ffffff', '#d4dce8', '#9aa4b6']);
      if (held) v.ring(x, y, 1, 6, 1, 0.1, '#d4dce8');
    }

    render(ctx, ox, oy) {
      drawKnife(ctx, this.x + ox, this.y + oy, Math.atan2(this.vy, this.vx));
    }

    /** (steel catches what light there is: you can see one coming, even in the dark) */
    renderGlow(ctx, ox, oy) {
      if (this.play.darkAt && this.play.darkAt(this.x) > 0.2) this.render(ctx, ox, oy);
      const n = Math.hypot(this.vx, this.vy) || 1;
      ctx.fillStyle = this.hostile ? 'rgba(212, 220, 232, 0.45)' : 'rgba(156, 194, 255, 0.7)';
      for (let i = 5; i < 14; i += 2) ctx.fillRect(Math.round(this.x + ox - (this.vx / n) * i), Math.round(this.y + oy - (this.vy / n) * i), 1, 1);
    }
  }

  const BLADE = ['#ffffff', '#eef4fc', '#d4dce8', '#9aa4b6', '#2c2c38', '#2c2c38'];
  function drawKnife(ctx, x, y, a, n = BLADE.length) {
    const c = Math.cos(a), s = Math.sin(a);
    for (let i = n - 1; i >= 0; i--) {
      ctx.fillStyle = BLADE[i];
      ctx.fillRect(Math.round(x - c * i), Math.round(y - s * i), 1, 1);
    }
  }

  /** ...one of them, stuck in the ground, till it's gone. */
  class Stuck {
    constructor(x, y, a) {
      Object.assign(this, { x, y, a, t: 0, layer: 'back' });
    }

    update(dt) {
      this.t += dt;
      return this.t < 2.2;
    }

    render(ctx, ox, oy) {
      if (this.t > 1.7 && Math.floor(this.t * 20) % 2) return;
      const shake = this.t < 0.3 ? Math.sin(this.t * 90) * 0.12 : 0;
      ctx.save();
      drawKnife(ctx, this.x + ox + Math.cos(this.a), this.y + oy + 1, this.a + shake);
      ctx.restore();
    }
  }

  class Spy extends NT.ForestFoes.ForestFoe {
    /** o: { x, role ('blade' | 'thrower'), n (which of them), facing, enter ('drop' | 'leap' | 'dark' | 'run' | 'smoke'), y, vx, vy } */
    constructor(play, o) {
      const K = KINDS[o.role];
      super(play, o, { w: 12, h: 30, hp: K.hp, xp: K.xp });
      this.kind = 'spy';
      this.role = o.role;
      this.K = K;
      const n = o.n !== undefined ? o.n : Math.floor(Math.random() * 6), looks = NT.Spies.FOES[o.role];
      this.rig = NT.Spies.foe(o.role, n);
      this.look = looks[n % looks.length];
      this.anim = 'idle';
      this.animTick = rand(0, 40);
      this.hopSound = 'spyHop';
      this.launchSound = 'spyHurt';
      this.voice = this.look.lashes ? rand(150, 170) : rand(76, 98);
      this.attackCd = rand(0.35, 0.8);
      this.throwCd = rand(0.3, 0.9);
      this.duckCd = rand(0.4, 2);
      this.vaultCd = rand(1.5, 4);
      this.flipCd = 0;
      this.pace = null; // (where it's pacing to, from you)
      this.eyed = null; // the last arrow it had a look at
      this.dark = 0; // 1: only its eyes are showing
      this.alerted = true;
      this.enter = o.enter || null;
      if (this.enter === 'leap') Object.assign(this.body, { vx: o.vx || 0, vy: o.vy || -280, onGround: false });
      else if (this.enter === 'drop') Object.assign(this.body, { vx: o.vx || 0, vy: o.vy || 90, onGround: false });
      else if (this.enter === 'dark') this.dark = 1;
      this.setState(this.enter || 'engage');
      this.setAnim({ drop: 'drop', leap: 'jumpUp', run: 'run', smoke: 'land' }[this.enter] || 'idle', true);
    }

    setAnim(name, restart = false) {
      if (name === this.anim && !restart) return;
      this.anim = name;
      this.animTick = 0;
    }

    /** Still only a pair of eyes: there's nothing there to hit. */
    get hidden() {
      return this.dark >= 1;
    }

    set hidden(v) {}

    /** In the middle of coming at you. */
    get striking() {
      const s = this.state;
      return s === 'wind' || s === 'lunge' || s === 'wind2' || s === 'slash' || s === 'windFan' || s === 'drop';
    }

    /** Is another of them at it? (Then this one waits.) */
    get waiting() {
      return this.play.foes.some((e) => e !== this && e.kind === 'spy' && !e.dead && e.striking);
    }

    hurtbox() {
      if (this.state === 'duck') return { x: this.x - 9, y: this.y - 12, w: 18, h: 12 };
      return super.hurtbox();
    }

    onHurt() {
      this.game.audio.play('spyHurt', { pitch: this.look.lashes ? 1.5 : 1 });
      this.puff(3, 24, ['#3a3a48', '#24242e', '#5a5a6c']);
      if (Math.random() < 0.22) this.say(BARKS.hurt);
    }

    onDie() {
      this.setState('dying');
      this.setAnim('collapse', true);
      this.game.audio.play('spyDie', { pitch: this.look.lashes ? 1.5 : 1 });
      if (Math.random() < 0.55) this.say(BARKS.die);
    }

    updateDead(dt) {
      if (this.air) return;
      this.brake(dt, 600);
      this.animTick += dt * 60;
      if (this.deadTime > 1.15 && !this.gone) {
        // ...and all there is where he was is smoke
        this.smoke(26);
        this.game.audio.play('smokeBomb', { soft: true });
        this.gone = true;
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

    /** A cloud of it, from the ground up. */
    smoke(n = 20) {
      const v = this.play.vfx, F = this.play.level.floor;
      v.pop(this.x, this.y - 12, '#e6e6f0', 16);
      for (let i = 0; i < n; i++) {
        v.particles.spawn({ x: this.x + rand(-9, 9), y: this.y - rand(0, 28), vx: rand(-64, 64), vy: -rand(4, 46), ay: -14, drag: 2.6, life: rand(0.5, 1.15), colors: SMOKE, size: pick([2, 3, 3, 4]), floor: F, layer: 1 });
      }
    }

    update(dt) {
      if (!this.dead && !this.helpless) this.watchArrows(dt);
      return super.update(dt);
    }

    /** One of your arrows, straight at its head: quick enough to get under it. Now and then. */
    watchArrows(dt) {
      this.duckCd -= dt;
      if (this.duckCd > 0 || this.role !== 'blade' || this.state !== 'engage') return;
      for (const pr of this.play.projectiles) {
        if (pr.hostile || !pr.owner || pr === this.eyed || !pr.vx) continue;
        const d = (this.x - pr.x) * Math.sign(pr.vx);
        if (d < 6 || d > 96 || pr.y > this.y - 14 || pr.y < this.y - 38) continue;
        this.eyed = pr;
        if (Math.random() > 0.42) {
          this.duckCd = 0.5;
          return;
        }
        this.duckCd = rand(4, 6.5);
        this.setState('duck');
        this.setAnim('duck', true);
        this.game.audio.play('spyHop');
        this.say(BARKS.duck, 0.5);
        return;
      }
    }

    think(dt) {
      const { p, dx, dist, dy } = this.target(), K = this.K, v = this.play.vfx, au = this.game.audio;
      this.animTick += dt * 60;
      this.attackCd -= dt;
      this.throwCd -= dt;
      this.vaultCd -= dt;
      this.flipCd -= dt;
      if (this.shared(dt)) {
        this.setAnim(this.state === 'hurt' ? 'hurt' : this.state === 'down' ? 'lie' : this.state === 'rise' ? 'standUp' : 'land');
        return;
      }
      switch (this.state) {
        // --- turning up
        case 'drop': {
          // out of a tree, on to you
          this.setAnim('drop');
          const r = this.strike([-15, -30, 30, 34], { amount: K.drop || 8, kb: 120 });
          if (r === 'hurt' || r === 'block') this.sting(p, r);
          if (this.body.onGround && this.stateTime > 0.05) this.landed();
          break;
        }
        case 'leap':
          this.setAnim(this.body.vy < 0 ? 'jumpUp' : 'jumpFall');
          if (this.body.onGround && this.stateTime > 0.05) this.landed();
          break;
        case 'dark':
          // a pair of eyes... and here's the rest of whoever it is
          this.faceTarget();
          this.brake(dt);
          this.setAnim('idle');
          if (this.stateTime < 0.62) break;
          if (this.dark === 1) au.play('spyStep');
          this.dark = Math.max(0, 1 - (this.stateTime - 0.6) / 0.4);
          this.stepToward(p.x, K.walk, dt);
          this.setAnim('walk');
          if (this.dark > 0) break;
          this.say(BARKS.alert, 0.7);
          this.setState('engage');
          break;
        case 'run':
          this.faceTarget();
          this.stepToward(p.x, K.run * 1.15, dt);
          this.setAnim('run');
          this.patter(dt);
          if (dist < (K.keep ? K.keep[0] : K.ring[1]) || this.stateTime > 2.5) {
            this.say(BARKS.alert, 0.6);
            this.setState('engage');
          }
          break;
        case 'smoke':
          // (he was in there all along, apparently)
          this.brake(dt);
          this.faceTarget();
          if (this.stateTime < 0.42) break;
          this.say(BARKS.alert, 0.6);
          this.setState('engage');
          break;
        case 'crouch':
          this.brake(dt, 800);
          this.faceTarget();
          if (this.stateTime > 0.3) this.setState('engage');
          break;
        // --- at it
        case 'engage':
          if (p.state === 'ko' || this.play.cutscene || dist > 620) {
            // (nobody to fight: the knife stays up)
            this.brake(dt);
            this.setAnim('idle');
            break;
          }
          if (this.role === 'blade') this.circle(dt, p, dx, dist, dy);
          else this.range(dt, p, dx, dist, dy);
          break;
        case 'wind':
          this.brake(dt);
          if (this.stateTime < K.wind * 0.6) this.faceTarget();
          if (this.stateTime < K.wind) break;
          if (this.role === 'thrower') {
            this.throwNow('toss');
            break;
          }
          this.setState('lunge');
          this.setAnim('lunge', true);
          this.body.vx = this.facing * 430;
          au.play('spyLunge');
          v.dust(this.x - this.facing * 6, this.y, 6, { spread: 6, up: 14 });
          v.wind(this.x, this.y - 16, -this.facing, { n: 5, color: '#c4c8d8', speed: 260, len: 12, spread: 8 });
          break;
        case 'lunge': {
          const a = this.rig.anim('lunge'), t = this.animTick;
          this.brake(dt, t < a.marks.hitEnd ? 950 : 1700);
          if (t >= a.marks.hit && t < a.marks.hitEnd) {
            if (Math.floor(t / 3) !== Math.floor((t - dt * 60) / 3)) v.afterimage(this.shadowFrame(), this.x, this.y, 0.2, 0.4);
            const r = this.strike([-4, -25, 30, 18], { amount: K.lunge, kb: K.kb });
            if (r === 'hurt' || r === 'block') this.sting(p, r);
          }
          if (this.state !== 'lunge' || t < a.marks.hitEnd + 4) break; // (parried: it isn't)
          // (near enough? back up through you)
          if (dist < 40 && Math.abs(dy) < 40 && p.state !== 'ko') this.quick(0.16);
          else if (t >= a.ticks) this.away();
          break;
        }
        case 'wind2':
          this.brake(dt);
          this.faceTarget();
          if (this.stateTime < this.windFor) break;
          this.setState('slash');
          this.setAnim('slash', true);
          this.body.vx = this.facing * 90;
          au.play('spySlash');
          v.slash(this.x + this.facing * 8, this.y - 20, this.facing, { r: 20, w: 5, a0: 70, a1: -90, colors: ['#5a6478', '#c4ccd8', '#ffffff'], frames: 4, fps: 32 });
          break;
        case 'slash': {
          this.brake(dt, 500);
          const a = this.rig.anim('slash');
          if (this.animTick >= a.marks.hit && this.animTick < a.marks.hitEnd) {
            const r = this.strike([0, -42, 28, 40], { amount: K.slash, kb: K.kb * 0.8 });
            if (r === 'hurt' || r === 'block') this.sting(p, r);
          }
          if (this.state === 'slash' && this.animTick >= a.ticks) this.away();
          break;
        }
        case 'hopBack':
          this.setAnim('hopBack');
          if (this.body.onGround && this.stateTime > 0.05) {
            this.setState('recover');
            this.setAnim('idle');
          }
          break;
        case 'duck':
          this.brake(dt, 700);
          if (this.stateTime > 0.34) this.setState('engage');
          break;
        case 'vault':
          this.setAnim(this.body.vy < -40 ? 'jumpUp' : 'jumpFall');
          if (!this.body.onGround || this.stateTime < 0.05) break;
          this.landed(0.16);
          break;
        case 'windFan':
          this.brake(dt);
          if (this.stateTime < K.fanWind * 0.7) this.faceTarget();
          if (this.stateTime >= K.fanWind) this.throwNow('fan');
          break;
        case 'toss':
        case 'fan': {
          this.brake(dt);
          const a = this.rig.anim(this.state);
          if (!this.thrown && this.animTick >= a.marks.go) this.release(p);
          if (this.animTick < a.ticks) break;
          this.throwCd = this.state === 'fan' ? rand(1.7, 2.7) : rand(1.1, 1.9);
          this.setState('engage');
          break;
        }
        case 'flip':
          if (this.body.onGround && this.stateTime > 0.05) {
            this.setState('recover');
            this.setAnim('land', true);
          }
          break;
        case 'recover':
          this.brake(dt, 700);
          this.faceTarget();
          if (this.stateTime > 0.12 && this.anim !== 'land') this.setAnim('idle');
          if (this.stateTime > (this.role === 'blade' ? 0.5 : 0.3)) this.setState('engage');
          break;
        default:
          this.setState('engage');
      }
    }

    /** Down, from wherever that was: on one knee, for a moment. */
    landed(cd) {
      this.setState('crouch');
      this.setAnim('land', true);
      this.body.vx *= 0.3;
      this.game.audio.play('grassLand');
      this.play.vfx.dust(this.x, this.y, 6, { spread: 9, up: 12 });
      this.puff(4, 6);
      if (cd !== undefined) this.attackCd = Math.min(this.attackCd, cd);
      else this.say(BARKS.alert, 0.6);
    }

    /** It's got you (or your guard). */
    sting(p, r) {
      this.play.vfx.impact(p.x - this.facing * 4, p.y - 18, this.facing, { size: 6, lines: 6, sparks: 6, sparkColors: ['#ffffff', '#d4dce8', '#ff9a8a'] });
      if (r === 'hurt' && Math.random() < 0.28) this.say(BARKS.hit);
    }

    /** Feet, in the leaves. */
    patter(dt) {
      this.stepIn = (this.stepIn || 0) - dt;
      if (this.stepIn > 0 || !this.heard) return;
      this.stepIn = 0.15;
      this.game.audio.play('spyStep', { soft: true });
      if (Math.random() < 0.5) this.puff(1, 3);
    }

    shadowFrame() {
      return this.rig.silhouette(this.rig.frame(this.anim, this.rig.anim(this.anim).indexAt(this.animTick), this.facing), '#3a2a4a');
    }

    // --- the knife

    /** Pacing about, just out of reach, till it isn't. */
    circle(dt, p, dx, dist, dy) {
      const K = this.K, close = Math.abs(dy) < 40;
      this.faceTarget();
      if (this.attackCd <= 0 && close && !this.waiting) {
        if (dist < 36) {
          this.quick(K.quick);
          return;
        }
        if (dist < K.ring[1] + 22) {
          this.setState('wind');
          this.setAnim('wind', true);
          this.game.audio.play('spyWind');
          this.play.vfx.label(this.x, this.y - 44, '!', '#ff6a5a', true);
          return;
        }
      }
      if (this.vaultCd <= 0 && dist > 30 && dist < 96 && p.onGround && this.body.onGround) {
        // clean over your head
        this.vaultCd = rand(4, 8);
        this.setState('vault');
        this.setAnim('jumpUp', true);
        this.body.vy = -VAULT.up;
        this.body.vx = (dx + Math.sign(dx) * VAULT.past) / VAULT.time;
        this.body.onGround = false;
        this.game.audio.play('spyHop');
        this.play.vfx.dust(this.x, this.y, 5, { spread: 7, up: 14 });
        return;
      }
      // (a new place to pace to, every so often - on whichever side of you it's on)
      if (!this.pace || (this.pace.t -= dt) <= 0) this.pace = { t: rand(0.4, 0.85), off: rand(K.ring[0], K.ring[1]) };
      const goal = p.x - Math.sign(dx || 1) * this.pace.off, far = Math.abs(goal - this.x);
      this.stepToward(goal, dist > 130 ? K.run : far > 26 ? K.walk * 1.4 : K.walk, dt);
      const v = Math.abs(this.body.vx);
      this.setAnim(v > 100 ? 'run' : v > 1 ? 'walk' : 'idle');
      if (v > 100) this.patter(dt);
    }

    /** Up through you, from right down there. */
    quick(wind) {
      this.setState('wind2');
      this.setAnim('wind2', true);
      this.windFor = wind;
      this.hitDone = false;
      if (wind >= 0.2) this.play.vfx.label(this.x, this.y - 44, '!', '#ff6a5a', true);
    }

    /** Off out of reach. */
    away() {
      const b = this.body;
      this.attackCd = rand(0.8, 1.7);
      this.setState('hopBack');
      this.setAnim('hopBack', true);
      this.faceTarget();
      b.vx = -this.facing * 150;
      b.vy = -190;
      b.onGround = false;
      this.game.audio.play('spyHop');
    }

    // --- the knives

    range(dt, p, dx, dist, dy) {
      const K = this.K;
      this.faceTarget();
      if (dist < 50 && this.flipCd <= 0 && this.body.onGround) {
        this.flip();
        return;
      }
      if (this.throwCd <= 0 && dist > 44 && dist < K.range && Math.abs(dy) < 90 && !this.waiting) {
        const fan = dist < 220 && Math.random() < 0.42;
        this.setState(fan ? 'windFan' : 'wind');
        this.setAnim(fan ? 'windFan' : 'wind', true);
        this.thrown = false;
        this.game.audio.play('spyWind');
        if (fan) this.play.vfx.label(this.x, this.y - 44, '!', '#ff6a5a', true);
        return;
      }
      let goal = this.x, speed = K.walk;
      if (dist > K.keep[1]) {
        goal = p.x - Math.sign(dx) * (K.keep[1] - 14);
        if (dist > K.keep[1] + 60) speed = K.run;
      } else if (dist < K.keep[0]) {
        goal = p.x - Math.sign(dx) * (K.keep[0] + 34);
        speed = K.run * 0.8;
      }
      this.stepToward(goal, speed, dt);
      const v = Math.abs(this.body.vx);
      if (v > 80) this.facing = Math.sign(this.body.vx);
      this.setAnim(v > 80 ? 'run' : v > 1 ? 'walk' : 'idle');
      if (v > 80) this.patter(dt);
    }

    throwNow(how) {
      this.setState(how);
      this.setAnim(how, true);
      this.faceTarget();
      this.thrown = false;
    }

    release(p) {
      this.thrown = true;
      const x = this.x + this.facing * 10, y = this.y - (this.state === 'fan' ? 17 : 24), a = Math.atan2(p.y - 17 - y, p.x + p.body.vx * 0.18 - x), f = this.facing;
      for (const off of this.state === 'fan' ? [-0.3 * f, -0.02 * f, 0.13 * f] : [0]) this.play.projectiles.push(new Knife(this.play, this, x, y, a + off));
      this.game.audio.play('knifeThrow', { fan: this.state === 'fan' });
    }

    /** Too close: over backwards, and a puff of smoke where he was. */
    flip() {
      const b = this.body;
      this.flipCd = rand(2.4, 3.8);
      this.throwCd = Math.min(this.throwCd, 0.35);
      this.smoke(16);
      this.game.audio.play('smokeBomb', { soft: true });
      this.setState('flip');
      this.setAnim('flip', true);
      b.vx = -this.facing * 235;
      b.vy = -290;
      b.onGround = false;
      this.say(BARKS.away, 0.4);
    }

    // --- drawing

    /** Where its eye is (from its feet's x, y), or null (upside down, say). */
    eyeAt() {
      const s = this.rig.spec(this.anim, this.rig.anim(this.anim).indexAt(this.animTick));
      if (s.tilt || s.rot || s.eyes === 'closed' || s.eyes === 'shut') return null;
      const [ux, uy, lean, hx, hy] = s.b.map(Math.round);
      return { x: Math.round(this.x + this.facing * (ux + lean + hx + 3)), y: Math.round(this.y - 1 + this.rig.build.headY + 4 - 43 + uy + hy) };
    }

    render(ctx, ox, oy) {
      if (this.gone || this.dark >= 1) return;
      this.shadow(ctx, ox, oy, 12);
      const f = this.rig.frame(this.anim, this.rig.anim(this.anim).indexAt(this.animTick), this.facing);
      const shake = this.shake > 0 ? Math.round(Math.sin(this.shake * 120)) : 0, x = this.x + ox + shake, y = this.y + oy;
      ctx.save();
      ctx.globalAlpha = 1 - this.dark;
      this.rig.drawFrame(ctx, f, x, y);
      if (this.flash > 0) this.rig.drawFrame(ctx, this.rig.silhouette(f, '#ffffff'), x, y);
      ctx.restore();
    }

    /** Over the fog, and the dark: eyes. */
    renderGlow(ctx, ox, oy) {
      super.renderGlow(ctx, ox, oy);
      const dark = Math.max(this.dark, this.play.darkAt ? this.play.darkAt(this.x) : 0);
      if (this.gone || this.dead || dark < 0.25) return;
      const e = this.eyeAt();
      if (!e || (this.dark >= 1 && this.stateTime > 0.3 && this.stateTime < 0.38)) return; // (a blink)
      ctx.save();
      ctx.globalAlpha = Math.min(1, dark * 1.6);
      ctx.fillStyle = this.look.eyeColor;
      ctx.fillRect(e.x + ox, e.y + oy, 1, 2);
      if (this.dark > 0) ctx.fillRect(e.x + ox - this.facing * 4, e.y + oy, 1, 2); // (both of them, looking straight at you)
      ctx.restore();
    }
  }

  // --- where they come from ---------------------------------------------------------------------------------

  const WAYS = ['tree', 'bush', 'dark', 'behind', 'smoke'];
  const EARLY = 150, MAX = 3; // px either side of its spot that one can go off; at most this many of anything about when it does
  const STILL = [5, 9]; // (s) stood about this long with nobody after you, and the next one comes to you
  const COMES = 760; // ...if it's no further on than this (px)

  class Lurkers {
    /** def: { id (a letter for its kills), seed, from, to, gap ([least, most] px), first ([lots, in order]), lots (then any of these) } */
    constructor(play, def) {
      this.play = play;
      this.def = def;
      const rng = new NT.Utils.Random(def.seed);
      this.spots = [];
      for (let x = def.from, i = 0; x < def.to; x += rng.int(def.gap[0], def.gap[1]), i++) {
        const k = (x - def.from) / (def.to - def.from), lots = def.lots.filter((l) => k >= (l.from || 0));
        this.spots.push({ id: i, x, who: def.first[i] || rng.pick(lots).who });
      }
      this.reset(play.player.x);
    }

    /** All of them over again (but the ones killed), from here on: each somewhere different to the last time. */
    reset(x) {
      for (const s of this.spots) {
        s.at = s.x + rand(-EARLY, EARLY);
        s.done = s.x < x - 60 || this.left(s).length === 0;
      }
      this.on = []; // the ones going off just now: { way, x, t, who, ids }
      this.last = null;
      this.idle = rand(STILL[0], STILL[1]);
    }

    /** Which of a spot's haven't been killed. */
    left(s) {
      return s.who.map((role, i) => ({ role, id: this.def.id + s.id + '.' + i })).filter((w) => !this.play.hero.killed.has(w.id));
    }

    /** Nobody new for a moment (a scene coming on): whoever was about to isn't. */
    hush() {
      this.on = [];
    }

    update(dt) {
      const play = this.play, p = play.player;
      for (const a of this.on) this.run(a, dt);
      this.on = this.on.filter((a) => !a.over);
      if (play.cutscene || play.recalling || !p.control || p.state === 'ko') return;
      const about = play.foes.filter((e) => !e.dead && !e.gone && Math.abs(e.x - p.x) < 420);
      if (about.length + this.on.length >= MAX) return;
      let s = this.spots.find((q) => !q.done && p.x >= q.at);
      if (!s && !about.length && !this.on.length) {
        // stood about, are you?
        this.idle = Math.abs(p.body.vx) > 20 ? Math.min(STILL[1], this.idle + dt * 0.5) : this.idle - dt;
        if (this.idle <= 0) {
          this.idle = rand(STILL[0], STILL[1]);
          s = this.spots.find((q) => !q.done && q.at - p.x < COMES);
        }
      }
      if (s) this.spring(s);
    }

    /** Now. */
    spring(s) {
      s.done = true;
      let side = Math.random() < 0.72 ? 1 : -1; // (in front of you, more often than not)
      this.left(s).forEach((w, i) => {
        const ways = WAYS.filter((q) => q !== this.last && (q !== 'behind' || side < 0 || i === 0));
        const way = pick(ways);
        this.last = way;
        this.on.push({ way, side: way === 'behind' ? -1 : side, role: w.role, id: w.id, n: s.id + i, wait: i * rand(0.45, 0.9), t: 0, step: 0 });
        side = -side;
      });
    }

    /** One of them on its way: what gives it away, and then it. */
    run(a, dt) {
      const play = this.play, p = play.player, lv = play.level, v = play.vfx, au = play.game.audio, F = lv.floor;
      if (play.cutscene || p.state === 'ko') {
        a.over = true;
        return;
      }
      if (a.wait > 0) {
        a.wait -= dt;
        return;
      }
      a.t += dt;
      const face = p.facing || 1, ahead = face * a.side, cam = play.camX;
      const inView = (x) => clamp(x, Math.max(lv.minX + 20, cam + 22), cam + W - 22);
      const send = (o) => {
        const e = new Spy(play, Object.assign({ role: a.role, n: a.n, facing: p.x > o.x ? 1 : -1 }, o));
        e.killId = a.id;
        play.foes.push(e);
        a.over = true;
        return e;
      };
      const far = a.role === 'thrower' ? rand(104, 140) : rand(26, 48);
      switch (a.way) {
        case 'tree':
          if (a.step === 0) {
            a.step = 1;
            a.x = inView(p.x + clamp(p.body.vx, -140, 140) * 0.55 + (a.role === 'thrower' ? ahead * 112 : rand(-6, 22) * face));
            au.play('bushRustle', { soft: true });
          }
          // (leaves, coming down on you)
          if (Math.random() < dt * 34) {
            lv.particles.spawn({ x: a.x + rand(-26, 26), y: rand(-6, 34), vx: rand(-16, 16), vy: rand(30, 90), ay: 60, drag: 0.8, life: rand(1.4, 2.4), colors: ['#9bd554'], size: 1, sprite: NT.ForestArt.leaf(pick([0, 1, 3]), Math.floor(rand(0, 6))), wobble: 9, floor: F, layer: 1, force: true });
          }
          if (a.t < 0.5) return;
          au.play('spyDrop');
          send({ x: a.x, y: -6, enter: 'drop' });
          break;
        case 'bush':
          if (a.step === 0) {
            a.step = 1;
            const b = lv.rustle(inView(p.x + ahead * rand(70, 130)), cam, 1);
            a.x = b ? b.x : inView(p.x + ahead * 110);
            au.play('bushRustle');
          }
          if (a.t < 0.45) return;
          {
            const to = p.x + (a.x > p.x ? 1 : -1) * far;
            au.play('spyHop');
            const e = send({ x: a.x, y: F - 10, enter: 'leap', vx: clamp((to - a.x) / 0.5, -260, 260), vy: -330 });
            e.puff(16, 26);
          }
          break;
        case 'dark':
          send({ x: inView(p.x + ahead * rand(96, 150)), enter: 'dark' });
          au.play('spyEyes');
          break;
        case 'behind':
          if (a.step === 0) {
            a.step = 1;
            a.x = p.x > cam + W / 2 + 40 || face > 0 ? cam - 26 : cam + W + 26;
            if (a.x < lv.minX + 30) a.x = cam + W + 26; // (there's a wall back there)
          }
          // (feet, coming up behind you: and where from)
          if (Math.floor(a.t / 0.14) !== Math.floor((a.t - dt) / 0.14)) au.play('spyStep');
          if (a.step === 1 && a.t > 0.2) {
            a.step = 2;
            v.label(clamp(a.x, cam + 16, cam + W - 16), F - 44, '!', '#ffe27a', true);
          }
          if (a.t < 0.62) return;
          send({ x: a.x < cam + W / 2 ? play.camX - 24 : play.camX + W + 24, enter: 'run' });
          break;
        case 'smoke':
          if (a.step === 0) {
            a.step = 1;
            a.x = inView(p.x + ahead * (a.role === 'thrower' ? 126 : 74));
            a.from = a.x + ahead * 60;
          }
          if (a.t < 0.42) {
            // (something small and round, in from the trees)
            const k = a.t / 0.42;
            a.dot = { x: a.from + (a.x - a.from) * k, y: F - 92 * (1 - k * k) - 3 };
            return;
          }
          a.dot = null;
          au.play('smokeBomb');
          send({ x: a.x, enter: 'smoke' }).smoke(30);
          break;
      }
    }

    /** Anything on its way through the air. */
    render(ctx, ox, oy) {
      for (const a of this.on) {
        if (!a.dot) continue;
        const x = Math.round(a.dot.x + ox), y = Math.round(a.dot.y + oy);
        ctx.fillStyle = '#16161e';
        ctx.fillRect(x - 2, y - 1, 4, 3);
        ctx.fillRect(x - 1, y - 2, 2, 5);
        ctx.fillStyle = Math.floor(a.t * 30) % 2 ? '#ffe27a' : '#ff9a3a';
        ctx.fillRect(x + 1, y - 3, 1, 1);
      }
    }
  }

  NT.SpyFoes = { Spy, Knife, Lurkers, KINDS, BARKS, WAYS };
})(window.NT);
