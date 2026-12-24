/*
 * The metal training dummy. Takes hits (wobbling on its spring, flashing,
 * squinting), keeps a damage-per-second meter, holds stuck arrows for a
 * moment, and - if you set the console to it - fights back:
 *   bag    just stands there
 *   fight  winds up a telegraphed punch when you're close (block / parry it)
 *   shoot  charges and fires slow orbs (block them; the sword holder deflects)
 * It can also be launched (the fighter's launcher), juggled (every hit in the
 * air keeps it up for a moment) and slammed back into the floor.
 */
(function (NT) {
  'use strict';

  const { clamp, rand } = NT.Utils;
  const D = () => NT.FacilityArt.DUMMY;
  const MODES = ['bag', 'fight', 'shoot'];
  const AIR = { gravity: 900, float: 260, floatTime: 0.24, juggle: 110, maxFall: 720, bounce: 150 };

  class Dummy {
    constructor(play, x, y) {
      this.play = play;
      this.game = play.game;
      this.kind = 'dummy';
      this.x = x;
      this.y = y;
      this.floorY = y;
      const L = play.level.L;
      this.minX = L.training.x0 + 16;
      this.maxX = L.console.x - 22;
      this.air = false;
      this.vx = 0;
      this.vy = 0;
      this.float = 0;
      this.spiked = false;
      this.height = 47;
      this.status = new NT.Status(this);
      this.frames = NT.FacilityArt.dummyFrames();
      this.armBack = NT.FacilityArt.dummyArm(false);
      this.armOut = NT.FacilityArt.dummyArm(true);
      this.lean = 0;
      this.leanV = 0;
      this.flash = 0;
      this.shake = 0;
      this.mode = 'bag';
      this.phase = 'idle';
      this.phaseTime = 0;
      this.timer = 1.5;
      this.facing = -1;
      this.eyes = 'open';
      this.eyeTimer = 0;
      this.log = [];
      this.dps = 0;
      this.lastHit = 0;
      this.stuck = [];
      this.punched = false;
    }

    hurtbox() {
      return { x: this.x - 9, y: this.y - 47, w: 18, h: 47 };
    }

    cycleMode() {
      this.mode = MODES[(MODES.indexOf(this.mode) + 1) % MODES.length];
      this.phase = 'idle';
      this.timer = 1.2;
      return this.mode;
    }

    /** Taking a hit: { amount, crit, dir, kb, heavy, point, launch?, spike? }. */
    hit(h) {
      this.leanV += h.dir * (h.kb / 16);
      this.flash = 0.07;
      this.eyes = 'hit';
      this.eyeTimer = 0.35;
      this.log.push({ t: this.play.time, amount: h.amount });
      this.lastHit = h.amount;
      if (h.heavy) this.shake = 0.14;
      // a heavy hit (or a crit) interrupts a wind-up
      if ((h.heavy || h.crit || h.launch) && (this.phase === 'warn' || this.phase === 'charge')) {
        this.phase = 'idle';
        this.timer = 1.3;
        this.play.vfx.label(this.x, this.y - 62, 'interrupted!', '#9cc2ff');
        this.game.audio.play('interrupt');
      }
      if (h.status) {
        this.status.apply(h.status);
        // stunned or shocked mid wind-up: the attack never comes
        if (this.status.disabled && (this.phase === 'warn' || this.phase === 'charge')) {
          this.phase = 'idle';
          this.timer = 1.3;
        }
      }
      if (h.launch) this.launch(h.launch, h.dir);
      else if (this.air && h.spike) {
        this.vy = h.spike;
        this.vx = h.dir * 30;
        this.float = 0;
        this.held = 0;
        this.spiked = true;
      } else if (this.air && h.hold) {
        // held right there in front of you (the fighter's air string)
        this.vy = 0;
        this.vx = h.dir * 6;
        this.held = 0.5;
      } else if (this.air) {
        // juggled: popped back up, and it hangs there for a moment
        this.vy = Math.min(this.vy, -AIR.juggle);
        this.vx = h.dir * Math.min(70, h.kb * 0.35);
        this.float = AIR.floatTime;
      }
    }

    /** Burning: a little damage every half second (it shows on the dps meter). */
    burnHit(amount) {
      this.log.push({ t: this.play.time, amount });
      this.flash = 0.04;
      this.play.vfx.number(this.x, this.y - this.height + 6, amount, false).color = '#ffb04a';
    }

    /** Sent flying straight up (spring and all). */
    launch(speed, dir) {
      const v = this.play.vfx;
      this.air = true;
      this.vy = -speed;
      this.vx = dir * 8;
      this.float = 0;
      this.held = 0;
      this.spiked = false;
      this.phase = 'idle';
      this.timer = 1.6;
      v.dust(this.x, this.floorY, 8, { spread: 10, up: 26 });
      v.windV(this.x, this.floorY - 10, -1, { n: 5, color: '#c9c4d6', speed: 300, len: 14, spread: 9 });
      this.game.audio.play('dummyLaunch');
    }

    /** Held up at the top of a launch for a moment (it falls slowly while it lasts). */
    hang(seconds) {
      this.vy = Math.min(this.vy, 0);
      this.float = Math.max(this.float, seconds);
    }

    updateAir(dt) {
      this.float = Math.max(0, this.float - dt);
      if (this.held > 0) {
        this.held -= dt;
        this.vy = 0;
        this.vx *= Math.max(0, 1 - dt * 10);
      } else {
        this.vy = Math.min(AIR.maxFall, this.vy + (this.float > 0 ? AIR.float : AIR.gravity) * dt);
      }
      this.y += this.vy * dt;
      this.x = clamp(this.x + this.vx * dt, this.minX, this.maxX);
      this.vx *= Math.max(0, 1 - dt * 1.5);
      if (this.y >= this.floorY) this.touchDown();
    }

    touchDown() {
      const v = this.play.vfx;
      const speed = this.vy;
      this.y = this.floorY;
      if (this.spiked) {
        // slammed into the floor: a quake, and a bounce
        this.spiked = false;
        v.quake(this.x, this.floorY, { r: 52 });
        v.flash('#ffffff', 0.1, 0.06);
        this.game.camera.shake(0.45);
        this.play.hitstop = Math.max(this.play.hitstop, 0.08);
        this.game.audio.play('groundSlam');
        this.vy = -AIR.bounce;
        this.vx *= 0.3;
        this.flash = 0.09;
        this.shake = 0.22;
        this.eyes = 'hit';
        this.eyeTimer = 1;
        this.leanV += (this.vx >= 0 ? 1 : -1) * 14;
        return;
      }
      this.air = false;
      this.vy = 0;
      this.leanV += (this.vx >= 0 ? 1 : -1) * 8;
      this.vx = 0;
      v.dust(this.x, this.floorY, speed > 300 ? 8 : 5, { spread: 10, up: 18 });
      this.game.audio.play('dummyLand', { hard: speed > 300 });
      this.game.camera.shake(speed > 300 ? 0.14 : 0.06);
    }

    /** An arrow that hit and didn't go through: show it stuck in the metal for a bit. */
    stick(point, dir) {
      if (this.stuck.length > 8) this.stuck.shift();
      this.stuck.push({ dx: point.x - this.x, dy: point.y - this.y, dir, time: 0 });
    }

    /** Flash and shake run on real time, even during hitstop (the flash IS the hitstop). */
    tick(dt) {
      this.flash = Math.max(0, this.flash - dt);
      this.shake = Math.max(0, this.shake - dt);
    }

    update(dt) {
      const play = this.play;
      this.status.update(dt);
      if (this.air) this.updateAir(dt);
      // spring wobble
      const acc = -70 * this.lean - 6 * this.leanV;
      this.leanV += acc * dt;
      this.lean = clamp(this.lean + this.leanV * dt, -3.4, 3.4);
      if (this.eyeTimer > 0) {
        this.eyeTimer -= dt;
        if (this.eyeTimer <= 0) this.eyes = 'open';
      }
      // damage per second over the last 3 seconds
      const now = play.time;
      while (this.log.length && now - this.log[0].t > 3) this.log.shift();
      const sum = this.log.reduce((a, e) => a + e.amount, 0);
      this.dps = this.log.length ? Math.round(sum / 3) : 0;
      // stuck arrows drop after a moment
      for (const s of this.stuck) s.time += dt;
      while (this.stuck.length && this.stuck[0].time > 1.6) {
        const s = this.stuck.shift();
        play.dropArrow(this.x + s.dx, this.y + s.dy, s.dir);
      }
      if (this.status.disabled) {
        this.eyes = 'hit';
        this.eyeTimer = 0.1;
        return;
      }
      this.behave(dt * this.status.pace);
    }

    behave(dt) {
      const p = this.play.player;
      const confused = this.status.has('confuse');
      this.phaseTime += dt;
      if (this.phase === 'idle') {
        // confused: it squares up to the wrong side
        if (p) this.facing = (p.x > this.x ? 1 : -1) * (confused ? -1 : 1);
        if (this.mode === 'bag' || this.air || !p || p.state === 'ko' || !p.control) return;
        this.timer -= dt;
        if (this.timer > 0) return;
        if (this.mode === 'fight' && Math.abs(p.x - this.x) < 62) this.setPhase('warn');
        else if (this.mode === 'shoot') this.setPhase('charge');
        return;
      }
      if (this.phase === 'warn') {
        this.eyes = 'angry';
        if (this.phaseTime >= 0.55) {
          this.setPhase('punch');
          this.punched = false;
          this.game.audio.play('dummyPunch');
          const fist = { x: this.x + this.facing * 26, y: this.y - 34 };
          this.play.vfx.wind(fist.x, fist.y, this.facing, { n: 4, len: 10, speed: 200, color: '#ffd0a0' });
        }
      } else if (this.phase === 'punch') {
        if (!this.punched && p) {
          const box = { x: this.facing > 0 ? this.x + 4 : this.x - 34, y: this.y - 40, w: 30, h: 14 };
          if (NT.Physics.overlaps(box, p.hurtbox())) {
            this.punched = true;
            const result = p.takeHit({ amount: 9, dir: this.facing, kb: 150, by: this });
            if (result === 'parry') {
              this.leanV -= this.facing * 14;
              this.flash = 0.1;
              this.setPhase('stagger');
              return;
            }
          }
        }
        if (this.phaseTime >= 0.16) this.setPhase('recover');
      } else if (this.phase === 'charge') {
        this.eyes = 'angry';
        if (Math.random() < 0.5) this.play.vfx.gather(this.x, this.y - 52, 1, ['#ffffff', '#ffb04a'], 10);
        if (this.phaseTime >= 0.5) {
          this.play.spawnOrb(this, confused ? null : p);
          this.game.audio.play('dummyShoot');
          this.setPhase('recover');
        }
      } else if (this.phase === 'recover' || this.phase === 'stagger') {
        if (this.phaseTime >= (this.phase === 'stagger' ? 1 : 0.4)) {
          this.phase = 'idle';
          this.eyes = 'open';
          this.timer = this.mode === 'fight' ? rand(1.3, 2.1) : rand(1.8, 2.6);
        }
      }
    }

    setPhase(phase) {
      this.phase = phase;
      this.phaseTime = 0;
      if (phase === 'warn') this.game.audio.play('dummyWarn');
      if (phase === 'charge') this.game.audio.play('dummyCharge');
    }

    render(ctx, ox, oy) {
      const d = D();
      if (this.air) {
        // its shadow on the floor, shrinking as it goes up
        const h = this.floorY - this.y;
        const r = Math.max(4, Math.round(13 - h / 10));
        ctx.fillStyle = NT.Transitions.ditherStyle(ctx, 0.55, '#08060c') || '#08060c';
        const sx = Math.round(this.x + ox), sy = Math.round(this.floorY + oy - 1);
        ctx.fillRect(sx - r, sy, r * 2 + 1, 1);
        ctx.fillRect(sx - r + 2, sy - 1, r * 2 - 3, 1);
      }
      const lean = Math.round(clamp(this.lean, -3, 3));
      const set = this.frames[this.eyes + lean] || this.frames['open0'];
      const jitter = this.shake > 0 ? Math.round(Math.sin(this.shake * 120) * 1) : 0;
      const x = Math.round(this.x + ox - d.CX + jitter), y = Math.round(this.y + oy - d.FOOT - 1);
      // the punching arm goes behind the body when pulled back, in front when thrown
      const thrown = this.phase === 'punch' || (this.phase === 'recover' && this.mode === 'fight');
      const arm = this.phase === 'warn' ? this.armBack : thrown ? this.armOut : null;
      const drawArm = () => {
        if (!arm) return;
        const ax = Math.round(this.x + ox + this.facing * 6 + lean), ay = Math.round(this.y + oy - 41);
        if (this.facing > 0) ctx.drawImage(arm, ax, ay);
        else {
          ctx.save();
          ctx.translate(ax, ay);
          ctx.scale(-1, 1);
          ctx.drawImage(arm, 0, 0);
          ctx.restore();
        }
      };
      if (this.phase === 'warn') drawArm();
      ctx.drawImage(set.canvas, x, y);
      if (this.status.has('slow')) {
        // frosted over
        if (!set.ice) set.ice = NT.Sprite.silhouette(set.canvas, '#9fd8ff');
        ctx.save();
        ctx.globalAlpha = 0.38;
        ctx.drawImage(set.ice, x, y);
        ctx.restore();
      }
      for (const s of this.stuck) this.renderStuck(ctx, s, ox, oy, lean);
      if (this.phase !== 'warn') drawArm();
      this.drawPos = { set, x, y };
    }

    renderStuck(ctx, s, ox, oy, lean) {
      const h = Math.max(0, Math.min(46, -s.dy));
      const x = Math.round(this.x + s.dx + ox + (lean * h) / 46), y = Math.round(this.y + s.dy + oy);
      ctx.fillStyle = '#c9a06a';
      ctx.fillRect(s.dir > 0 ? x - 7 : x + 1, y, 6, 1);
      ctx.fillStyle = '#e4e8ee';
      ctx.fillRect(s.dir > 0 ? x - 8 : x + 7, y - 1, 1, 3);
    }

    /** Warnings that should glow: the "!" and the charging cannon. And the hit flash, pure white. */
    renderGlow(ctx, ox, oy) {
      if (this.flash > 0 && this.drawPos) ctx.drawImage(this.drawPos.set.white, this.drawPos.x, this.drawPos.y);
      this.status.renderGlow(ctx, ox, oy);
      if (this.phase === 'warn' || this.phase === 'charge') {
        const pop = Math.min(1, this.phaseTime * 8);
        const x = Math.round(this.x + ox), y = Math.round(this.y + oy - 66 - pop * 3);
        NT.UITheme.frame(ctx, x - 5, y, 11, 15, '#f4ecd8');
        NT.Fonts.large.draw(ctx, '!', x + 1, y - 1, { color: '#e2574c', align: 'center' });
      }
      if (this.phase === 'charge') {
        const k = this.phaseTime / 0.5;
        ctx.fillStyle = '#ffb04a';
        const r = Math.round(1 + k * 2);
        ctx.fillRect(Math.round(this.x + ox - r), Math.round(this.y + oy - 52 - r), r * 2 + 1, r * 2 + 1);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.round(this.x + ox), Math.round(this.y + oy - 52), 1, 1);
      }
    }
  }

  Dummy.MODES = MODES;
  NT.Dummy = Dummy;
})(window.NT);
