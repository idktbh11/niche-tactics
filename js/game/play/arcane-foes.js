/*
 * What lives in the arcane dimension (art: js/art/arcane-foes.js). Most of it's after your barrier, one way or another:
 * anything that hits you (or that you block) cracks it a little (js/game/states/arcane-state.js: onPlayerHit).
 *
 *   mite       a gold tick with a crystal on its back. They come in twos, at a run, and jump onto your barrier: and
 *              holding on, they eat it (the meter climbs while they're on - fast). Hit one and it's off; or blink out
 *              from under it. With no barrier to eat, it bites you instead.
 *   grimoire   a spellbook that flies. It keeps its distance, up out of reach, and every so often opens wide and reads
 *              at you: three runes, slow, that follow you a little. Now and then it comes down for a bite (block that
 *              and it's dazed: your chance - or jump, and get it up there).
 *   shardback  all crystal on top. It curls up ('!') and rolls at you: jump it, blink through it, or block it (it
 *              bounces off). Curled up nothing hurts it, but after a roll it's dizzy for a moment. Up close it swipes.
 *   watcher    an eye, floating, with crystals going round it. It looks at you - a thin line, following you - then it
 *              stops following ('!': the line flashes) and fires down it. Move. Then it has to shut its eye a moment,
 *              and it sinks down, tired: get it then.
 *   hat        a magician's top hat on the ground. Get close and something's watching you from under the brim. It hops
 *              about, jumps on your head, and every so often flips over and pulls something out of itself: a rabbit
 *              (the rabbits are real enough), or a bunch of flowers, or a dove. Ta-da.
 *   rabbit     out of the hat: it hops at you, turns its back on you, and kicks. Worth nothing, and gone in a puff of
 *              smoke (it was never really there) - they all go when the hat does.
 *
 * Enemy subclasses (js/game/play/enemies.js), by way of the frostlands' and the forest's. Where they turn up:
 * js/game/states/arcane-state.js.
 */
(function (NT) {
  'use strict';

  const { clamp, rand, pick, approach } = NT.Utils;
  const { overlaps } = NT.Physics;
  const A = NT.ArcaneFoesArt;
  const AR = NT.Arcane;
  const W = NT.Config.width;
  const GOLD = ['#fff4bc', '#f6d062', '#cf9a2e', '#93601a'], MANA = ['#ffffff', '#d8c4ff', '#ac88fc', '#8056d8'];
  const PAPER = ['#fff4da', '#e2d2b0', '#b8a68a'], ICE = ['#ffffff', '#c4f6ff', '#78dcf2', '#32aed4'];
  const PINK = ['#ffffff', '#ffc0ea', '#f07ad0', '#c84aae'], SMOKE = ['#f4eefa', '#d0c4e0', '#a898bc'];
  const CONFETTI = ['#ff5a7a', '#ffe27a', '#7ce4ff', '#b48cff', '#ffffff', '#7af0a0'];

  /** Is any of the line from (x0, y0) to (x1, y1) inside r? */
  function crosses(x0, y0, x1, y1, r) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) / 2));
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n;
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return true;
    }
    return false;
  }

  class ArcaneFoe extends NT.ForestFoes.ForestFoe {
    constructor(play, o, size) {
      super(play, o, size);
      this.landSound = 'rockLand';
    }

    /** (on the dark rock: purple-black) */
    shadow(ctx, ox, oy, w) {
      const F = this.play.level.floor, k = Math.max(0.3, 1 - Math.max(0, F - this.y) / 90), ww = Math.round(w * k);
      ctx.fillStyle = NT.Transitions.ditherStyle(ctx, 0.45 * k + 0.15, '#06030c') || '#06030c';
      ctx.fillRect(Math.round(this.x - ww / 2 + ox), F - 1 + oy, ww, 2);
      ctx.fillRect(Math.round(this.x - ww / 2 + 1 + ox), F + 1 + oy, Math.max(1, ww - 2), 1);
    }

    puff(n, up, cols = AR.DUST) {
      super.puff(n, up, cols);
    }
  }

  // --- mites -----------------------------------------------------------------------------------

  // gnaw: how much of the barrier one eats a second (more, further in); nip: its bite, with nothing to eat
  const MITE = { hp: 22, xp: 14, run: 96, notice: 260, leap: 74, gnaw: 6, nip: 3 };
  const TOP = -Math.PI / 2, CLEAR = 0.75; // (it holds on round the sides, not right on top: CLEAR radians off it)

  class Mite extends ArcaneFoe {
    constructor(play, o) {
      super(play, o, { w: 10, h: 8, hp: MITE.hp, xp: MITE.xp });
      this.kind = 'mite';
      this.launchScale = 1.15;
      this.walked = 0;
      this.ticked = 0;
      this.leapCd = rand(0.2, 0.6);
      this.burst = rand(0, 1); // (it runs in fits and starts)
      this.fed = 0; // how long it's been eating (its crystal glows with it)
      this.ang = 0; // where it's holding on, round the barrier
      this.chew = 0;
      this.setState('idle');
    }

    hurtbox() {
      if (this.state === 'cling') return { x: this.x - 8, y: this.y - 14, w: 16, h: 16 };
      return super.hurtbox();
    }

    onAlert(silent) {
      this.setState('engage');
      this.game.audio.play('miteChitter');
      if (!silent) this.play.vfx.label(this.x, this.y - 18, '!', '#ffd668');
    }

    onHurt() {
      this.game.audio.play('miteHurt');
      this.puff(3, 8, GOLD);
    }

    onDie() {
      this.setState('dying');
      this.game.audio.play('miteDie');
      this.puff(8, 8, GOLD);
      this.play.vfx.twinkle(this.x, this.y - 6, 5 + Math.min(10, Math.round(this.fed * 2)), MANA, 8); // (what it ate, let go)
    }

    updateDead(dt) {
      if (this.air) return;
      this.brake(dt, 500);
      this.fadeOut(1, 0.5);
    }

    /** Holding on, it isn't on the ground: it goes where you go. */
    physics(dt) {
      if (this.state === 'cling') return;
      super.physics(dt);
    }

    hit(h) {
      if (this.state === 'cling' && !this.dead) this.letGo(h.dir * 60, -80);
      super.hit(h);
    }

    /** Off the barrier (knocked off, shaken off, or nothing there to hold on to any more). */
    letGo(vx, vy) {
      const b = this.body;
      this.air = true;
      b.onGround = false;
      b.vx = vx;
      b.vy = vy;
      this.float = 0;
      this.held = 0;
      this.leapCd = rand(0.8, 1.3);
      this.setState('air');
    }

    /** The barrier's been made again under it: thrown off. */
    thrownOff() {
      if (this.state !== 'cling') return;
      this.letGo(Math.cos(this.ang) * 160, -150);
      this.play.vfx.twinkle(this.x, this.y - 6, 4, MANA, 6);
    }

    think(dt) {
      const { p, dist, dy } = this.target();
      this.leapCd -= dt;
      if (this.state === 'cling') {
        this.updateCling(dt);
        return;
      }
      if (this.shared(dt)) return;
      this.walked += Math.abs(this.body.vx) * dt;
      switch (this.state) {
        case 'idle': {
          if (this.notices(MITE.notice)) {
            this.alert();
            break;
          }
          // nosing about: a quick little run, a stop, a run back
          const t = this.stateTime + this.burst * 3;
          if (t % 1.6 < 0.5) this.stepToward(this.home + (Math.floor(t / 1.6) % 2 ? 18 : -18), 60, dt);
          else this.brake(dt);
          if (Math.abs(this.body.vx) > 1) this.facing = Math.sign(this.body.vx);
          break;
        }
        case 'engage': {
          if (p.state === 'ko' || dist > 520) {
            this.brake(dt);
            break;
          }
          this.faceTarget();
          if ((this.stateTime + this.burst) % 0.9 < 0.68) this.stepToward(p.x, MITE.run, dt);
          else this.brake(dt, 1400);
          if (this.walked - this.ticked > 16) {
            this.ticked = this.walked;
            if (this.heard && Math.random() < 0.5) this.game.audio.play('miteStep');
          }
          if (dist < MITE.leap && this.leapCd <= 0 && this.body.onGround && Math.abs(dy) < 40 && p.control) this.jump();
          break;
        }
        case 'leap': {
          // onto the barrier, if it's there (or onto you, if it isn't)
          const bub = this.play.bubbleAt();
          if (bub) {
            if (Math.hypot(this.x - bub.x, this.y - 4 - bub.y) < bub.r + 7) {
              this.grab(bub);
              break;
            }
          } else {
            const r = this.strike([-6, -10, 14, 12], { amount: MITE.nip, kb: 50 });
            if (r === 'hurt' || r === 'block') {
              this.game.audio.play('miteBite');
              this.body.vx = -this.facing * 90;
              this.body.vy = -140;
            }
          }
          if (this.body.onGround && this.stateTime > 0.1) {
            this.setState('engage');
            this.leapCd = rand(0.5, 1);
          }
          break;
        }
        default:
          this.setState('engage');
      }
    }

    /** At the side of your barrier, about level with the middle of it (or at you, if there isn't one). */
    jump() {
      const p = this.play.player, b = this.body, bub = this.play.bubbleAt(), side = Math.sign(this.x - p.x) || 1;
      const tx = bub ? bub.x + side * (bub.r - 2) : p.x, ty = bub ? bub.y + 4 : p.y - 4, T = 0.36;
      b.vx = clamp((tx - this.x) / T, -280, 280);
      b.vy = (ty - this.y - 700 * T * T) / T;
      b.onGround = false;
      this.setState('leap');
      this.game.audio.play('miteLeap');
    }

    grab(bub) {
      let a = Math.atan2(this.y - 4 - bub.y, this.x - bub.x);
      if (Math.sin(a) > 0.35) a = Math.cos(a) >= 0 ? Math.asin(0.35) : Math.PI - Math.asin(0.35); // (not underneath)
      this.ang = a;
      this.keepToSides();
      this.setState('cling');
      this.body.vx = 0;
      this.body.vy = 0;
      this.chew = 0.15;
      this.game.audio.play('miteLatch');
      this.play.vfx.ring(bub.x + Math.cos(this.ang) * bub.r, bub.y + Math.sin(this.ang) * bub.r, 1, 6, 1, 0.12, '#d8c4ff');
      if (this.play.tellOnce) this.play.tellOnce('mite', 'a mite\'s eating your barrier! hit it off (or blink).');
    }

    /** Keep it round the sides (where you can reach it). */
    keepToSides() {
      let a = this.ang;
      while (a > Math.PI) a -= Math.PI * 2;
      while (a < -Math.PI) a += Math.PI * 2;
      if (Math.abs(a - TOP) < CLEAR) a = TOP + (a >= TOP ? CLEAR : -CLEAR);
      this.ang = a;
    }

    /** Holding on, eating: the meter goes up while it's there. */
    updateCling(dt) {
      const p = this.play.player, bub = this.play.bubbleAt(), b = this.body, v = this.play.vfx;
      if (!bub) {
        // nothing left to hold on to (it broke, or you're down)
        this.letGo(rand(-40, 40), -60);
        return;
      }
      if (p.state === 'dash') {
        // you went (and the barrier with you): it's left holding on to nothing
        this.letGo(0, -30);
        v.label(this.x, this.y - 14, '?', '#ffd668');
        return;
      }
      this.ang += Math.sin(this.stateTime * 2.3 + this.burst * 6) * dt * 0.5; // (shuffling about on it)
      this.keepToSides();
      const r = bub.r + 3;
      b.x = bub.x + Math.cos(this.ang) * r;
      b.y = bub.y + Math.sin(this.ang) * r + 4;
      this.facing = Math.cos(this.ang) > 0 ? -1 : 1;
      this.fed += dt;
      this.play.gnaw(MITE.gnaw, dt);
      this.chew -= dt;
      if (this.chew <= 0) {
        this.chew = rand(0.22, 0.34);
        this.game.audio.play('miteGnaw', { pitch: rand(0.9, 1.15) });
        const cx = bub.x + Math.cos(this.ang) * bub.r, cy = bub.y + Math.sin(this.ang) * bub.r;
        v.particles.spawn({ x: cx, y: cy, vx: Math.cos(this.ang) * rand(20, 50), vy: -rand(20, 60), ay: 300, life: rand(0.25, 0.45), colors: MANA, size: 1, layer: 1 });
      }
    }

    pose() {
      const s = this.state, full = this.fed > 4 ? 2 : this.fed > 1.5 ? 1 : 0;
      if ((this.dead && !this.air) || s === 'down') return { mode: 'dead' };
      if (this.helpless) return { mode: 'hurt', full };
      if (s === 'cling') return { mode: 'cling', step: Math.floor(this.stateTime * 8), full };
      if (!this.body.onGround) return { mode: 'hop', full };
      if (Math.abs(this.body.vx) > 1) return { mode: 'walk', step: Math.floor(this.walked / 3), full };
      return { mode: 'stand', full };
    }

    render(ctx, ox, oy) {
      if (this.gone || this.state === 'cling') return;
      this.shadow(ctx, ox, oy, 12);
      this.draw(ctx, A.mite(this.pose())[this.facing], ox, oy, this.dead ? clamp(1 - (this.deadTime - 1) / 0.5, 0, 1) : 1);
    }

    /** (Holding on, it's drawn after the barrier: it's on the outside of it.) */
    renderBar(ctx, ox, oy) {
      if (this.state === 'cling' && !this.gone) {
        const f = A.mite(this.pose())[this.facing], bub = this.play.bubbleAt();
        if (bub) {
          // turned so its feet are on the bubble, its middle out from it
          const deg = Math.round((((this.ang * 180) / Math.PI + 90) % 360 + 360) % 360 / 22.5) * 22.5 % 360;
          const c = A.miteOn(this.pose(), this.facing, deg), out = bub.r + 1 + (f.ay - f.canvas.height / 2);
          const x = bub.x + Math.cos(this.ang) * out, y = bub.y + Math.sin(this.ang) * out;
          ctx.drawImage(c, Math.round(x + ox - c.width / 2), Math.round(y + oy - c.height / 2));
        }
      }
      super.renderBar(ctx, ox, oy);
    }
  }

  // --- things that fly -------------------------------------------------------------------------

  /** The grimoire and the watcher: hits knock them about in the air; stunned, they sink; dead, they fall out of it. */
  class Flier extends ArcaneFoe {
    constructor(play, o, size, alt) {
      super(play, Object.assign({ y: play.level.floor - alt }, o), size);
      this.air = true; // (hits move it about in the air; nothing on the ground holds it)
      this.alt = alt; // how high it likes to be
      this.landed = false;
      this.landedAt = 0;
      this.time = rand(0, 10);
    }

    get hidden() {
      return false;
    }

    hit(h) {
      if (this.gone || this.dead) return;
      this.hp = Math.max(0, this.hp - h.amount);
      this.flash = 0.08;
      this.hpShow = 3;
      if (h.heavy || h.crit) this.shake = 0.16;
      if (h.status) this.status.apply(h.status);
      if (!this.alerted) this.alert(true);
      const b = this.body;
      if (h.hold) {
        b.vx = 0;
        b.vy = 0;
        this.setState('held');
      } else {
        b.vx = h.dir * (h.knockback ? h.knockback.x * 0.6 : Math.min(200, 70 + h.kb * 0.5));
        b.vy = h.launch ? -200 : h.spike ? 300 : -40;
        this.setState('tumble');
      }
      this.onHurt(h);
      if (this.hp <= 0) this.die(h);
    }

    die(h) {
      if (this.dead) return;
      this.dead = true;
      this.hp = 0;
      this.deadTime = 0;
      this.status.clear();
      this.play.onEnemyKilled(this);
      this.onDie(h);
    }

    /** Down out of the air, and lying there a while. */
    update(dt) {
      if (this.gone) return false;
      this.time += dt;
      this.stateTime += dt;
      this.flash = Math.max(0, this.flash - dt);
      this.shake = Math.max(0, this.shake - dt);
      this.hpShow = Math.max(0, this.hpShow - dt);
      const k = this.hp / this.maxHp;
      this.hpTrail = this.hpTrail > k ? approach(this.hpTrail, k, dt * 0.7) : k;
      if (this.bark && (this.bark.time += dt) > this.bark.life) this.bark = null;
      this.status.update(dt);
      const b = this.body, F = this.play.level.floor;
      if (this.dead) {
        this.deadTime += dt;
        if (!this.landed) {
          b.vy = Math.min(420, b.vy + 700 * dt);
          b.x += b.vx * dt;
          b.y = Math.min(F, b.y + b.vy * dt);
          b.vx *= Math.max(0, 1 - dt * 1.5);
          if (b.y >= F) {
            this.landed = true;
            this.landedAt = this.deadTime;
            this.onLand();
          }
        }
        if (this.landed && this.deadTime - this.landedAt > 2) this.gone = true;
        return !this.gone;
      }
      if (this.status.disabled) {
        b.vy = Math.min(160, b.vy + 260 * dt); // stunned: it sinks
        b.vx *= Math.max(0, 1 - dt * 3);
      } else {
        this.think(dt * this.status.pace);
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y > F - 2) {
        b.y = F - 2;
        if (b.vy > 0) b.vy = this.state === 'tumble' || this.status.disabled ? -50 : 0;
      }
      b.y = Math.max(40, b.y);
      b.x = Math.max(this.play.level.minX + 10, b.x);
      return true;
    }

    onLand() {
      this.play.vfx.dust(this.x, this.play.level.floor, 6, { spread: 8, up: 14 });
      this.game.audio.play('rockThud', { soft: true });
    }

    /** Fly toward (tx, ty), no faster than speed (easing in). */
    steer(tx, ty, speed, dt, accel = 320) {
      const b = this.body;
      b.vx = approach(b.vx, clamp((tx - b.x) * 2.2, -speed, speed), accel * dt);
      b.vy = approach(b.vy, clamp((ty - b.y) * 2.2, -speed * 0.7, speed * 0.7), accel * 0.8 * dt);
    }

    /** Knocked about: it rights itself. */
    tumble(dt, next = 'engage') {
      const b = this.body;
      b.vx *= Math.max(0, 1 - dt * 3);
      b.vy = approach(b.vy, 40, 600 * dt);
      if (this.stateTime > 0.45) this.setState(next);
    }

    /** Its shadow, a long way down (smaller, the higher it is). */
    shadow(ctx, ox, oy, w) {
      const F = this.play.level.floor, k = clamp(1 - (F - this.y) / 150, 0.25, 1), ww = Math.max(2, Math.round(w * k));
      ctx.fillStyle = NT.Transitions.ditherStyle(ctx, 0.35 * k + 0.12, '#06030c') || '#06030c';
      ctx.fillRect(Math.round(this.x - ww / 2 + ox), F - 1 + oy, ww, 2);
    }

    alpha() {
      return this.dead && this.landed ? clamp(1 - (this.deadTime - this.landedAt - 1.3) / 0.7, 0, 1) : 1;
    }
  }

  // --- grimoires -------------------------------------------------------------------------------

  // keep: how far off it likes to be; volley: seconds between readings; snap: the bite, coming down at you
  const BOOK = { hp: 54, xp: 50, alt: [48, 62], keep: 130, speed: 120, volley: [2.4, 3.4], runes: 3, every: 0.26, swoop: 300, snap: 7, bolt: { speed: 120, dmg: 6, turn: 1.3 } };

  /** A rune, read at you: slow, and it follows you a little (for a while). */
  class Rune extends NT.Projectiles.Bullet {
    constructor(play, shooter, x, y, angle) {
      super(play, shooter, x, y, angle, { speed: BOOK.bolt.speed, dmg: BOOK.bolt.dmg });
      this.hurtSound = 'runeHit';
      this.wallSound = 'runeFizz';
      this.spin = rand(0, 4);
    }

    update(dt) {
      const p = this.play.player;
      if (this.hostile && p && p.state !== 'ko' && this.time < 1.4) {
        const want = Math.atan2(p.y - 20 - this.y, p.x - this.x), have = Math.atan2(this.vy, this.vx);
        let d = want - have;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        const a = have + clamp(d, -BOOK.bolt.turn * dt, BOOK.bolt.turn * dt), s = Math.hypot(this.vx, this.vy);
        this.vx = Math.cos(a) * s;
        this.vy = Math.sin(a) * s;
      }
      if (Math.random() < 0.5) this.play.vfx.particles.spawn({ x: this.x + rand(-2, 2), y: this.y + rand(-2, 2), vx: -this.vx * 0.15, vy: -this.vy * 0.15 - 6, drag: 1, life: rand(0.25, 0.5), colors: this.hostile ? PINK : ICE, size: 1, layer: 1 });
      return super.update(dt);
    }

    spark(x, y) {
      const v = this.play.vfx;
      v.ring(x, y, 1, 8, 1, 0.14, '#ffc0ea');
      v.twinkle(x, y, 6, PINK, 6);
    }

    render() {}

    renderGlow(ctx, ox, oy) {
      const c = A.rune(Math.floor(this.time * 10 + this.spin));
      ctx.globalAlpha = this.time > 1.7 && Math.floor(this.time * 20) % 2 ? 0.4 : 1; // (about to fizzle out)
      ctx.drawImage(c, Math.round(this.x + ox - c.width / 2), Math.round(this.y + oy - c.height / 2));
      ctx.globalAlpha = 1;
    }
  }

  /** One of its pages, come loose: down in its own time. */
  class Page {
    constructor(play, x, y, dir) {
      Object.assign(this, { play, x, y, vx: dir * rand(20, 70), vy: -rand(30, 80), time: 0, sway: rand(0, 6), layer: 'front' });
    }

    update(dt) {
      const F = this.play.level.floor;
      this.time += dt;
      this.vy = approach(this.vy, 26, 90 * dt);
      this.vx = approach(this.vx, 0, 30 * dt);
      if (this.y < F - 1) this.x += (this.vx + Math.sin(this.time * 5 + this.sway) * 22) * dt;
      this.y = Math.min(F - 1, this.y + this.vy * dt);
      return this.time < 3.2;
    }

    render(ctx, ox, oy) {
      const down = this.y >= this.play.level.floor - 1, c = A.page(down ? 2 : Math.floor(this.time * 6 + this.sway) % 2);
      ctx.globalAlpha = clamp((3.2 - this.time) / 0.5, 0, 1);
      ctx.drawImage(c, Math.round(this.x + ox - c.width / 2), Math.round(this.y + oy - c.height + 2));
      ctx.globalAlpha = 1;
    }
  }

  class Grimoire extends Flier {
    constructor(play, o) {
      super(play, o, { w: 20, h: 13, hp: BOOK.hp, xp: BOOK.xp }, rand(BOOK.alt[0], BOOK.alt[1]));
      this.kind = 'grimoire';
      this.volleyCd = rand(1.2, 2);
      this.volleys = 0;
      this.shot = 0;
      this.aim = null;
      this.setState('drift');
    }

    hurtbox() {
      return { x: this.x - 10, y: this.y - 13, w: 20, h: 13 };
    }

    /** Where its mouth is (where the runes come out). */
    mouth() {
      return { x: this.x + this.facing * 12, y: this.y - 6 };
    }

    onAlert(silent) {
      this.setState('engage');
      this.game.audio.play('bookOpen');
      if (!silent) this.play.vfx.label(this.x, this.y - 24, '!', '#ff8ab0', true);
    }

    onHurt() {
      this.game.audio.play('bookHurt');
      if (Math.random() < 0.6) this.play.vfx.add(new Page(this.play, this.x, this.y - 6, -this.facing));
    }

    onDie() {
      this.game.audio.play('bookDie');
      for (let i = 0; i < 6; i++) this.play.vfx.add(new Page(this.play, this.x + rand(-6, 6), this.y - rand(2, 10), pick([-1, 1])));
      this.play.vfx.twinkle(this.x, this.y - 6, 10, PINK, 10);
    }

    onLand() {
      super.onLand();
      this.game.audio.play('bookSnap', { soft: true });
    }

    think(dt) {
      const { p, dist } = this.target(), b = this.body, v = this.play.vfx, F = this.play.level.floor;
      const hover = F - this.alt + Math.sin(this.time * 1.8) * 5;
      this.volleyCd -= dt;
      if (this.state !== 'drift' && this.state !== 'swoop' && Math.abs(p.x - this.x) > 4) this.facing = p.x > this.x ? 1 : -1;
      switch (this.state) {
        case 'drift':
          // pages riffling, minding its own business
          this.steer(this.home + Math.sin(this.time * 0.6) * 30, hover, 40, dt);
          if (Math.abs(b.vx) > 4) this.facing = Math.sign(b.vx);
          if (this.notices(250)) this.alert();
          break;
        case 'engage': {
          // its side of you, up out of reach
          const side = Math.sign(this.x - p.x) || 1;
          this.steer(p.x + side * BOOK.keep + Math.sin(this.time * 0.7) * 20, hover, BOOK.speed, dt);
          if (this.volleyCd > 0 || p.state === 'ko' || dist > 300) break;
          if ((this.volleys >= 2 && Math.random() < 0.6) || dist < 70) {
            this.setState('mark');
            this.game.audio.play('bookGrowl');
            v.label(this.x, this.y - 24, '!', '#ff6a5a', true);
          } else {
            this.setState('open');
            this.game.audio.play('bookOpen');
          }
          break;
        }
        case 'open': {
          // wide open, the next one glowing in its mouth
          this.steer(this.x, hover, 40, dt);
          const m = this.mouth();
          if (Math.random() < 0.5) v.gather(m.x, m.y, 1, PINK, 14);
          if (this.stateTime > 0.55) {
            this.setState('cast');
            this.shot = 0;
          }
          break;
        }
        case 'cast': {
          this.steer(this.x, hover, 40, dt);
          if (this.shot < BOOK.runes && this.stateTime >= this.shot * BOOK.every) {
            const m = this.mouth(), a = Math.atan2(p.y - 20 - m.y, p.x - m.x) + (this.shot - 1) * 0.16;
            this.play.projectiles.push(new Rune(this.play, this, m.x, m.y, a));
            this.game.audio.play('runeCast', { pitch: 1 + this.shot * 0.12 });
            v.ring(m.x, m.y, 1, 7, 1, 0.12, '#ffc0ea');
            this.shot++;
          }
          if (this.stateTime > BOOK.runes * BOOK.every + 0.35) {
            this.setState('engage');
            this.volleyCd = rand(BOOK.volley[0], BOOK.volley[1]);
            this.volleys++;
          }
          break;
        }
        case 'mark':
          // rearing back, shaking: here it comes
          this.steer(this.x - this.facing * 20, hover - 12, 60, dt);
          if (this.stateTime > 0.5) {
            const tx = p.x, ty = p.y - 26, d = Math.hypot(tx - this.x, ty - this.y) || 1;
            this.aim = { vx: ((tx - this.x) / d) * BOOK.swoop, vy: ((ty - this.y) / d) * BOOK.swoop };
            this.setState('swoop');
            this.game.audio.play('bookSwoop');
          }
          break;
        case 'swoop': {
          b.vx = this.aim.vx;
          b.vy = this.aim.vy;
          this.facing = b.vx >= 0 ? 1 : -1;
          if (Math.random() < 0.5) v.particles.spawn({ x: this.x - this.facing * 8, y: this.y - 6, vx: -b.vx * 0.1, vy: -b.vy * 0.1, life: 0.25, colors: PAPER, size: 1, layer: 0 });
          const box = { x: this.x - 10, y: this.y - 14, w: 20, h: 14 };
          if (!this.hitDone && p.state !== 'ko' && overlaps(box, p.hurtbox())) {
            this.hitDone = true;
            const r = p.takeHit({ amount: BOOK.snap, dir: this.facing, kb: 110, by: this });
            if (r === 'hurt' || r === 'block' || r === 'shield') {
              this.game.audio.play('bookSnap');
              v.impact(p.x, p.y - 24, this.facing, { size: 6, lines: 6, sparks: 5, sparkColors: PAPER });
            }
            if (r === 'block' || r === 'shield' || r === 'parry') {
              // like biting a wall: dazed
              b.vx = -this.facing * 140;
              b.vy = -60;
              this.setState('tumble');
              this.status.apply({ stun: 1.4 });
              break;
            }
            if (r === 'hurt') v.label(p.x, p.y - 48, 'snap.', '#ff8ab0', true);
            this.setState('climb');
            break;
          }
          if (this.stateTime > 0.9 || this.y >= F - 8) this.setState('climb');
          break;
        }
        case 'climb':
          // back up, to go round again
          this.steer(this.x + this.facing * 60, F - this.alt, 160, dt, 600);
          if (this.stateTime > 0.8) {
            this.setState('engage');
            this.volleys = 0;
            this.volleyCd = rand(1, 1.8);
          }
          break;
        case 'tumble':
          this.tumble(dt, 'climb');
          break;
        case 'held':
          b.vx = 0;
          b.vy = 0;
          if (this.stateTime > 0.5) this.setState('climb');
          break;
        default:
          this.setState('engage');
      }
    }

    pose() {
      const s = this.state, t = this.time;
      if (this.dead) return { dead: true };
      if (s === 'tumble' || s === 'held' || this.status.disabled) return { open: 1, hurt: true };
      if (s === 'open') return { open: this.stateTime < 0.15 ? 2 : 3 };
      if (s === 'cast') return { open: 3 };
      if (s === 'mark') return { open: Math.floor(this.stateTime * 16) % 2 ? 2 : 1 };
      if (s === 'swoop') return { open: this.hitDone ? 0 : 3 };
      // chattering (that's how it flies)
      return { open: [0, 1, 1, 0][Math.floor(t * 8) % 4], blink: t % 3.3 < 0.12 };
    }

    render(ctx, ox, oy) {
      if (this.gone) return;
      this.shadow(ctx, ox, oy, 16);
      this.draw(ctx, A.grimoire(this.pose())[this.facing], ox, oy, this.alpha());
    }

    renderGlow(ctx, ox, oy) {
      super.renderGlow(ctx, ox, oy);
      if (this.dead || (this.state !== 'open' && !(this.state === 'cast' && this.shot < BOOK.runes))) return;
      // the next one, in its mouth
      const m = this.mouth(), c = A.rune(Math.floor(this.time * 12));
      ctx.drawImage(c, Math.round(m.x + ox - c.width / 2), Math.round(m.y + oy - c.height / 2));
    }
  }

  // --- shardbacks ------------------------------------------------------------------------------

  // range: how far off it'll roll at you from; bowl: rolled into; dizzy: seconds, after a roll
  const SHARD = { hp: 110, xp: 70, walk: 32, roll: 235, range: [80, 270], reach: 32, curl: 0.55, dizzy: 1.3, claw: 8, bowl: 12 };

  class Shardback extends ArcaneFoe {
    constructor(play, o) {
      super(play, o, { w: 30, h: 22, hp: SHARD.hp, xp: SHARD.xp });
      this.kind = 'shardback';
      this.launchScale = 0.55;
      this.rollCd = rand(0.6, 1.4);
      this.walked = 0;
      this.ticked = 0;
      this.spun = 0;
      this.phase = rand(0, 5);
      this.setState('idle');
    }

    get curled() {
      return !this.dead && (this.state === 'curl' || this.state === 'roll' || this.state === 'uncurl');
    }

    /** Curled up, it's all crystal: nothing gets through. */
    hit(h) {
      if (this.gone || (this.dead && !this.air)) return;
      if (this.curled && !h.burn) {
        const v = this.play.vfx, at = h.point || { x: this.x - h.dir * 10, y: this.y - 12 };
        v.sparks(at.x, at.y, -h.dir, 6, ICE);
        v.ring(at.x, at.y, 1, 7, 1, 0.1, '#c4f6ff');
        this.game.audio.play('shardTink', { pitch: rand(0.9, 1.2) });
        this.flash = 0.05;
        if (!this.alerted) this.alert(true);
        return 'blocked';
      }
      return super.hit(h);
    }

    onAlert(silent) {
      this.setState('engage');
      this.game.audio.play('shardSnort');
      if (!silent) this.play.vfx.label(this.x, this.y - 34, '!', '#7ce4ff', true);
    }

    onHurt() {
      this.game.audio.play('shardHurt');
      this.puff(3, 14, ICE);
    }

    onDie() {
      this.setState('dying');
      this.game.audio.play('shardDie');
      this.puff(14, 18, ICE);
      this.puff(6, 10);
    }

    updateDead(dt) {
      if (this.air) return;
      this.brake(dt, 500);
      this.fadeOut(1.6, 0.7);
    }

    think(dt) {
      const { p, dx, dist, dy } = this.target(), v = this.play.vfx, F = this.play.level.floor, b = this.body;
      this.rollCd -= dt;
      if (this.shared(dt)) return;
      this.walked += Math.abs(b.vx) * dt;
      switch (this.state) {
        case 'idle': {
          if (this.notices(230)) {
            this.alert();
            break;
          }
          // snuffling along, digging at things
          const t = this.stateTime + this.phase;
          if (t % 4.4 > 2.8) {
            this.stepToward(this.home + (Math.floor(t / 4.4) % 2 ? 20 : -20), 14, dt);
            if (Math.abs(b.vx) > 1) this.facing = Math.sign(b.vx);
          } else {
            this.brake(dt);
            if (Math.random() < dt * 5) v.particles.spawn({ x: this.x + this.facing * 26, y: F - 1, vx: rand(-30, 30), vy: -rand(20, 60), ay: 260, life: rand(0.3, 0.6), colors: AR.DEBRIS, size: 1, floor: F, layer: 0 });
          }
          break;
        }
        case 'engage': {
          if (p.state === 'ko' || dist > 560) {
            this.brake(dt);
            break;
          }
          this.faceTarget();
          if (this.rollCd <= 0 && dist > SHARD.range[0] && dist < SHARD.range[1] && Math.abs(dy) < 60) {
            this.setState('curl');
            this.game.audio.play('shardCurl');
            v.label(this.x, this.y - 36, '!', '#ff6a5a', true);
            break;
          }
          this.attackCd -= dt;
          if (dist < SHARD.reach && Math.abs(dy) < 30 && this.attackCd <= 0) {
            this.setState('raise');
            break;
          }
          // it likes a bit of room (to roll), unless it's about to swipe
          let goal = this.x;
          if (dist > 220) goal = p.x - Math.sign(dx) * 160;
          else if (dist < 70 && this.rollCd < 1) goal = p.x - Math.sign(dx) * 120;
          else if (this.rollCd > 1) goal = p.x - Math.sign(dx) * 24;
          this.stepToward(goal, SHARD.walk, dt);
          break;
        }
        case 'curl':
          this.brake(dt);
          if (this.stateTime < 0.35) this.faceTarget();
          if (this.stateTime > SHARD.curl) {
            this.setState('roll');
            this.game.audio.play('shardRoll');
            v.dust(this.x - this.facing * 10, this.y, 8, { spread: 10, up: 16 });
          }
          break;
        case 'roll': {
          b.vx = approach(b.vx, this.facing * SHARD.roll, 900 * dt);
          this.spun += Math.abs(b.vx) * dt;
          if (this.walked - this.ticked > 26) {
            this.ticked = this.walked;
            if (this.heard) this.game.audio.play('shardRumble');
            v.dust(this.x - this.facing * 8, this.y, 2, { spread: 6, up: 10 });
          }
          const r = this.strike([-12, -24, 26, 24], { amount: SHARD.bowl, kb: 210 });
          if (r === 'hurt') {
            p.body.vy = -240; // (bowled over)
            this.game.audio.play('shardHit');
            this.game.camera.shake(0.3);
            v.impact(p.x - this.facing * 4, p.y - 14, this.facing, { size: 8, lines: 8, sparks: 7, sparkColors: ICE });
          }
          if (r === 'block' || r === 'shield' || r === 'parry') {
            // (like rolling into a wall)
            this.game.audio.play('shardHit');
            this.game.camera.shake(0.3);
            this.bounce();
            break;
          }
          if (this.x <= this.play.level.minX + 18 && this.facing < 0) {
            this.bounce();
            break;
          }
          if ((this.x - p.x) * this.facing > 90 || this.stateTime > 1.8) {
            this.setState('uncurl');
            this.game.audio.play('rockScrape');
          }
          break;
        }
        case 'uncurl':
          this.brake(dt, 420);
          this.spun += Math.abs(b.vx) * dt;
          if (Math.abs(b.vx) > 40 && b.onGround && Math.random() < dt * 30) v.dust(this.x + this.facing * 10, this.y, 1, { spread: 6, up: 10 });
          if (this.stateTime > 0.45 && b.onGround) this.dizzy();
          break;
        case 'raise':
          this.brake(dt);
          if (this.stateTime > 0.32) {
            this.setState('swipe');
            this.game.audio.play('shardClaw');
          }
          break;
        case 'swipe': {
          this.brake(dt);
          if (this.stateTime < 0.12) {
            const r = this.strike([4, -26, 30, 26], { amount: SHARD.claw, kb: 140 });
            if (r === 'hurt' || r === 'block') v.impact(p.x - this.facing * 4, p.y - 18, this.facing, { size: 6, lines: 6, sparks: 5, sparkColors: ICE });
          }
          if (this.stateTime > 0.45) {
            this.setState('engage');
            this.attackCd = rand(0.9, 1.4);
          }
          break;
        }
        default:
          this.setState('engage');
      }
    }

    /** Off something it couldn't roll through: back the way it came, up in the air, and dizzy after. */
    bounce() {
      const b = this.body;
      b.vx = -this.facing * 110;
      b.vy = -200;
      b.onGround = false;
      this.puff(10, 16, ICE);
      this.setState('uncurl');
    }

    dizzy() {
      this.setState('engage');
      this.rollCd = rand(1.8, 2.8);
      this.status.apply({ stun: SHARD.dizzy });
    }

    pose() {
      const s = this.state, sp = Math.abs(this.body.vx);
      if ((this.dead && !this.air) || s === 'down') return { mode: 'dead' };
      if (this.curled) {
        if (s === 'curl') return { mode: this.stateTime < 0.2 ? 'tuck' : 'ball', step: 0 };
        if (s === 'uncurl' && sp < 30 && this.body.onGround) return { mode: 'tuck' };
        return { mode: 'ball', step: Math.floor(this.spun / 5) };
      }
      if (this.status.disabled) return { mode: 'dizzy', step: Math.floor(this.stateTime * 4) };
      if (this.helpless) return { mode: 'hurt' };
      if (s === 'raise') return { mode: 'raise' };
      if (s === 'swipe') return { mode: this.stateTime < 0.25 ? 'swipe' : 'stand' };
      if (sp > 1) return { mode: 'walk', step: Math.floor(this.walked / 5) };
      return { mode: s === 'idle' && (this.stateTime + this.phase) % 4.4 < 2.8 ? 'sniff' : 'stand' };
    }

    render(ctx, ox, oy) {
      if (this.gone) return;
      this.shadow(ctx, ox, oy, 30);
      if (this.state === 'roll' && Math.abs(this.body.vx) > 150) {
        ctx.fillStyle = 'rgba(196, 246, 255, 0.5)';
        const x = Math.round(this.x + ox - this.facing * 18), y = Math.round(this.y + oy);
        for (let i = 0; i < 4; i++) ctx.fillRect(this.facing > 0 ? x - 8 - i * 3 : x + i * 3, y - 21 + i * 5, 8 + (i % 2) * 5, 1);
      }
      this.draw(ctx, A.shardback(this.pose())[this.facing], ox, oy, this.dead ? clamp(1 - (this.deadTime - 1.6) / 0.7, 0, 1) : 1);
    }
  }

  // --- watchers --------------------------------------------------------------------------------

  // aim, lock: how long it follows you with the line, then holds it there; rest: its eye shut after, sunk down (low)
  const EYE = { hp: 64, xp: 60, alt: 64, keep: 150, speed: 90, aim: 0.9, lock: 0.35, beam: 11, range: 340, rest: 2.3, low: 14, every: [1.6, 2.6] };

  class Watcher extends Flier {
    constructor(play, o) {
      super(play, o, { w: 16, h: 17, hp: EYE.hp, xp: EYE.xp }, EYE.alt + rand(-6, 10));
      this.kind = 'watcher';
      this.spin = rand(0, 6);
      this.aimCd = rand(0.8, 1.4);
      this.look = [0, 0];
      this.lookIn = 0;
      this.aimAt = { x: 0, y: 0 };
      this.startle = 0;
      this.setState('drift');
    }

    hurtbox() {
      return { x: this.x - 8, y: this.y - 17, w: 16, h: 17 };
    }

    /** The middle of it. */
    eye() {
      return { x: this.x, y: this.y - 9 };
    }

    onAlert(silent) {
      this.setState('engage');
      this.startle = 0.5;
      this.game.audio.play('watchSee');
      if (!silent) this.play.vfx.label(this.x, this.y - 30, '!', '#ff8ada', true);
    }

    /** Hit while it's lining one up: that one's spoilt (and it takes a moment to start again). */
    hit(h) {
      const was = this.state;
      super.hit(h);
      if (was !== 'aim' && was !== 'lock') return;
      if (this.dead || this.state !== was) this.game.audio.stop('watchAim', 0.05); // (the whine, cut off)
      if (!this.dead) this.aimCd = rand(1.2, 1.8);
    }

    onHurt() {
      this.game.audio.play('watchHurt');
    }

    onDie() {
      this.game.audio.play('watchDie');
      const e = this.eye(), v = this.play.vfx;
      // the crystals that went round it, everywhere
      for (let i = 0; i < 12; i++) {
        const a = rand(0, Math.PI * 2);
        v.particles.spawn({ x: e.x + Math.cos(a) * 14, y: e.y + Math.sin(a) * 4, vx: Math.cos(a) * rand(30, 110), vy: -rand(40, 140), ay: 420, life: rand(0.5, 1), colors: i % 2 ? PINK : MANA, size: pick([1, 2]), floor: this.play.level.floor - 1, bounce: 0.3, layer: 1 });
      }
    }

    /** Where the beam would end: on down the line it's looking along, to the ground (or as far as it reaches). */
    beamEnd() {
      const e = this.eye(), F = this.play.level.floor;
      let dx = this.aimAt.x - e.x, dy = this.aimAt.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      dx /= d;
      dy /= d;
      let len = EYE.range;
      if (dy > 0.01) len = Math.min(len, (F - e.y) / dy);
      return { x: e.x + dx * len, y: e.y + dy * len };
    }

    think(dt) {
      const { p, dist } = this.target(), v = this.play.vfx, F = this.play.level.floor, e = this.eye();
      const hover = F - this.alt + Math.sin(this.time * 1.5) * 6;
      this.spin += dt * (this.state === 'aim' || this.state === 'lock' ? 5 : 1.4);
      this.startle = Math.max(0, this.startle - dt);
      this.aimCd -= dt;
      const lookAt = (x, y) => {
        this.look = [clamp(Math.round((x - e.x) / 40), -2, 2), clamp(Math.round((y - e.y) / 30), -2, 2)];
      };
      switch (this.state) {
        case 'drift':
          // looking about
          this.steer(this.home + Math.sin(this.time * 0.5) * 24, hover, 30, dt);
          this.lookIn -= dt;
          if (this.lookIn <= 0) {
            this.lookIn = rand(0.8, 2);
            this.look = [pick([-2, -1, 0, 1, 2]), pick([-1, 0, 1, 2])];
          }
          if (this.notices(270)) this.alert();
          break;
        case 'engage': {
          const side = Math.sign(this.x - p.x) || 1;
          this.steer(p.x + side * EYE.keep, hover, EYE.speed, dt);
          lookAt(p.x, p.y - 20);
          if (this.aimCd <= 0 && dist < 300 && p.state !== 'ko') {
            this.setState('aim');
            this.aimAt = { x: p.x, y: p.y - 20 };
            this.game.audio.play('watchAim', { dur: EYE.aim + EYE.lock, group: 'watchAim' });
          }
          break;
        }
        case 'aim': {
          // the line, following you (only just behind)
          this.steer(this.x, hover, 30, dt);
          const k = Math.min(1, dt * 7);
          this.aimAt.x += (p.x - this.aimAt.x) * k;
          this.aimAt.y += (p.y - 20 - this.aimAt.y) * k;
          lookAt(this.aimAt.x, this.aimAt.y);
          if (this.stateTime > EYE.aim) {
            this.setState('lock');
            this.game.audio.play('watchLock');
            v.label(this.x, this.y - 30, '!', '#ff6a5a', true);
          }
          break;
        }
        case 'lock':
          // it's stopped following you: move
          this.steer(this.x, hover, 30, dt);
          if (this.stateTime > EYE.lock) this.fire();
          break;
        case 'rest':
          // eye shut, and sinking: worn out (low enough for your beam, for a moment)
          this.steer(this.x, F - EYE.low, 90, dt);
          if (this.stateTime > EYE.rest) {
            this.setState('engage');
            this.aimCd = rand(EYE.every[0], EYE.every[1]);
          }
          break;
        case 'tumble':
          this.tumble(dt);
          break;
        case 'held':
          this.body.vx = 0;
          this.body.vy = 0;
          if (this.stateTime > 0.5) this.setState('engage');
          break;
        default:
          this.setState('engage');
      }
    }

    fire() {
      const p = this.play.player, v = this.play.vfx, e = this.eye(), end = this.beamEnd(), F = this.play.level.floor;
      v.add(new NT.VFX.LineBeam(e.x, e.y, end.x, end.y, ['#ff8ada', '#ffc0ea', '#ffffff'], 0.24));
      v.ring(e.x, e.y, 2, 12, 2, 0.15, '#ffc0ea');
      if (end.y >= F - 1) {
        v.sparks(end.x, F - 1, end.x >= e.x ? -1 : 1, 8, PINK);
        v.ring(end.x, F - 2, 1, 10, 1, 0.16, '#ff8ada');
        v.dust(end.x, F, 6, { spread: 8, up: 16 });
      }
      this.game.audio.play('watchBeam');
      this.game.camera.shake(0.14);
      if (p.state !== 'ko' && crosses(e.x, e.y, end.x, end.y, p.hurtbox())) {
        const r = p.takeHit({ amount: EYE.beam, dir: end.x >= e.x ? 1 : -1, kb: 120, projectile: true, chip: 0.8, by: this });
        if (r === 'hurt') v.label(p.x, p.y - 48, 'zap.', '#ff8ada', true);
      }
      this.setState('rest');
    }

    pose() {
      const s = this.state;
      if (this.dead) return { dead: true };
      if (s === 'tumble' || s === 'held' || this.status.disabled) return { hurt: true };
      if (s === 'rest') return { lid: this.stateTime < 0.12 || this.stateTime > EYE.rest - 0.15 ? 1 : 2 };
      if (s === 'lock' || this.startle > 0) return { wide: true, look: this.look };
      return { look: this.look, lid: this.time % 4.1 < 0.1 ? 1 : 0 };
    }

    render(ctx, ox, oy) {
      if (this.gone) return;
      this.shadow(ctx, ox, oy, 14);
      const alpha = this.alpha();
      ctx.save();
      ctx.globalAlpha = alpha;
      this.renderShards(ctx, ox, oy, false);
      const f = A.watcher(this.pose())[1], e = this.eye(), shake = this.shake > 0 ? Math.round(Math.sin(this.shake * 120)) : 0;
      const x = Math.round(e.x + ox - f.ax + shake), y = Math.round(e.y + oy - f.ay);
      ctx.drawImage(f.canvas, x, y);
      if (this.flash > 0) ctx.drawImage(f.white, x, y);
      this.renderShards(ctx, ox, oy, true);
      ctx.restore();
    }

    /** The crystals going round it (the ones behind it, or the ones in front). */
    renderShards(ctx, ox, oy, front) {
      if (this.dead) return;
      const e = this.eye(), n = 5;
      for (let i = 0; i < n; i++) {
        const a = this.spin + (i / n) * Math.PI * 2, s = Math.sin(a);
        if (s > 0 !== front) continue;
        const c = A.shard(i);
        ctx.drawImage(c, Math.round(e.x + ox + Math.cos(a) * 15 - c.width / 2), Math.round(e.y + oy + s * 4 - c.height / 2));
      }
    }

    renderGlow(ctx, ox, oy) {
      super.renderGlow(ctx, ox, oy);
      if (this.dead || (this.state !== 'aim' && this.state !== 'lock')) return;
      const lock = this.state === 'lock';
      if (lock && Math.floor(this.stateTime * 24) % 2) return;
      // the line it's looking down (bright, once it's stopped following you)
      const e = this.eye(), end = this.beamEnd(), dx = end.x - e.x, dy = end.y - e.y, n = Math.max(1, Math.round(Math.hypot(dx, dy)));
      ctx.fillStyle = lock ? '#ffffff' : 'rgba(255, 150, 224, 0.85)';
      for (let i = 11; i < n; i += 2) ctx.fillRect(Math.round(e.x + (dx * i) / n + ox), Math.round(e.y + (dy * i) / n + oy), 1, 1);
    }
  }

  // --- hats ------------------------------------------------------------------------------------

  // made: how many rabbits it has in it; alive: how many of them about at once; trick: seconds between tricks
  const HAT = { hp: 70, xp: 55, wake: 120, keep: [70, 140], hop: [0.5, 0.75], trick: [3, 5], made: 5, alive: 2, bonk: 9 };

  /** Something out of the hat that isn't a rabbit: a dove (and off it goes), or a bunch of flowers (up, and back in). */
  class Trick {
    constructor(play, x, y, kind, dir) {
      Object.assign(this, { play, x, y, kind, dir, time: 0, vx: dir * 60, vy: -120, layer: 'back' });
    }

    update(dt) {
      this.time += dt;
      if (this.kind === 'dove') {
        this.vy = approach(this.vy, -40, 120 * dt);
        this.vx = approach(this.vx, this.dir * 110, 80 * dt);
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        return this.time < 4 && this.y > -20;
      }
      if (this.time > 1.15 && !this.shed) {
        this.shed = true;
        for (let i = 0; i < 6; i++) this.play.vfx.particles.spawn({ x: this.x + rand(-5, 5), y: this.y - 18 + rand(-3, 3), vx: rand(-30, 30), vy: -rand(10, 50), ay: 200, life: rand(0.5, 0.9), colors: ['#ff4a6a', '#ffe27a', '#7ab4ff', '#ff8ad8'], size: 1, floor: this.play.level.floor - 1, layer: 1 });
      }
      return this.time < 1.5;
    }

    render(ctx, ox, oy) {
      if (this.kind === 'dove') {
        const f = A.dove(Math.floor(this.time * 10))[this.dir];
        ctx.drawImage(f.canvas, Math.round(this.x + ox - f.ax), Math.round(this.y + oy - f.ay));
        return;
      }
      // up out of it, there a moment, then wilting back down into it
      const c = A.bunch(), up = Math.min(1, this.time / 0.12) * 12 - Math.max(0, this.time - 1.1) * 40;
      ctx.drawImage(c, Math.round(this.x + ox - c.width / 2), Math.round(this.y + oy - up - c.height + 8));
    }
  }

  class Hat extends ArcaneFoe {
    constructor(play, o) {
      super(play, o, { w: 18, h: 20, hp: HAT.hp, xp: HAT.xp });
      this.kind = 'hat';
      this.launchScale = 0.9;
      this.hopIn = 0;
      this.trickCd = rand(1.6, 2.6);
      this.bonkCd = rand(1, 2);
      this.made = 0;
      this.landT = 1;
      this.setState('still'); // (just a hat)
    }

    /** Its rabbits (the ones still about). */
    rabbits() {
      return this.play.foes.filter((e) => e.kind === 'rabbit' && e.hat === this && !e.dead);
    }

    onAlert(silent) {
      this.setState(silent ? 'engage' : 'peek');
      this.game.audio.play('hatPeek');
      if (!silent) this.play.vfx.label(this.x, this.y - 30, '!', '#ffe27a', true);
    }

    onHurt() {
      this.game.audio.play('hatHurt');
      this.puff(3, 16, SMOKE);
    }

    /** Its rabbits go with it, right away (they were never really there). */
    die(h) {
      super.die(h);
      for (const r of this.rabbits()) r.poof();
    }

    onDie() {
      this.setState('dying');
      this.game.audio.play('hatDie');
      this.puff(10, 18, CONFETTI);
    }

    updateDead(dt) {
      if (this.air) return;
      this.brake(dt, 500);
      this.fadeOut(1.6, 0.7);
    }

    think(dt) {
      const { p, dx, dist, dy } = this.target(), b = this.body, v = this.play.vfx, F = this.play.level.floor;
      this.trickCd -= dt;
      this.bonkCd -= dt;
      this.landT += dt;
      if (this.shared(dt)) return;
      const landed = b.onGround && this.wasUp;
      this.wasUp = !b.onGround;
      if (landed) {
        this.landT = 0;
        if (this.heard) this.game.audio.play('hatHop', { land: true });
      }
      switch (this.state) {
        case 'still':
          if (this.notices(HAT.wake)) this.alert();
          break;
        case 'peek':
          // a look out from under it
          this.faceTarget();
          if (this.stateTime > 0.6) this.setState('engage');
          break;
        case 'engage': {
          if (!b.onGround) break;
          this.brake(dt, 1200);
          if (p.state === 'ko') break;
          this.faceTarget();
          if (this.bonkCd <= 0 && dist < 60 && Math.abs(dy) < 30) {
            this.setState('crouch');
            v.label(this.x, this.y - 30, '!', '#ff6a5a', true);
            break;
          }
          if (this.trickCd <= 0 && dist > 50) {
            this.turnOver('flip');
            break;
          }
          this.hopIn -= dt;
          if (this.hopIn <= 0) {
            // about, keeping a little way off
            this.hopIn = rand(HAT.hop[0], HAT.hop[1]);
            let go = rand(-1, 1) * 20;
            if (dist > HAT.keep[1]) go = Math.sign(dx) * 70;
            else if (dist < HAT.keep[0]) go = -Math.sign(dx) * 60;
            b.vy = -190;
            b.vx = clamp(go / 0.5, -110, 110);
            b.onGround = false;
            if (this.heard) this.game.audio.play('hatHop');
          }
          break;
        }
        case 'crouch':
          this.brake(dt, 1200);
          if (this.stateTime > 0.3) {
            // up, and down on your head
            const T = 0.58;
            b.vy = -400;
            b.vx = clamp((p.x - this.x) / T, -200, 200);
            b.onGround = false;
            this.setState('leap');
            this.game.audio.play('hatHop');
          }
          break;
        case 'leap':
          if (b.vy > 0) {
            const r = this.strike([-10, -22, 20, 22], { amount: HAT.bonk, kb: 60 });
            if (r === 'hurt' || r === 'block' || r === 'shield') {
              this.game.audio.play('hatBonk');
              if (r === 'hurt') v.label(p.x, p.y - 50, 'bonk.', '#ffe27a', true);
              b.vy = -160;
              b.vx = -this.facing * 60;
            }
          }
          if (b.onGround && this.stateTime > 0.1) {
            this.setState('engage');
            this.bonkCd = rand(2.5, 4);
            this.hopIn = 0.4;
          }
          break;
        case 'flip':
          // over it goes (a hop, and upside down)
          this.brake(dt, 600);
          if (this.stateTime > 0.3 && b.onGround) {
            this.setState('rummage');
            this.game.audio.play('hatRummage');
          }
          break;
        case 'rummage':
          // something in there
          if (Math.random() < dt * 20) v.particles.spawn({ x: this.x + rand(-6, 6), y: this.y - 19, vx: rand(-20, 20), vy: -rand(20, 60), drag: 1, life: rand(0.3, 0.6), colors: ['#ffffff', '#ffe27a', '#ffc0ea'], size: 1, layer: 1 });
          if (this.stateTime > 0.7) this.produce();
          break;
        case 'tada':
          if (this.stateTime > 0.7) this.turnOver('unflip');
          break;
        case 'unflip':
          this.brake(dt, 600);
          if (this.stateTime > 0.3 && b.onGround) {
            this.setState('engage');
            this.trickCd = rand(HAT.trick[0], HAT.trick[1]);
            this.hopIn = 0.3;
          }
          break;
        default:
          this.setState('engage');
      }
    }

    /** A hop, turning over in the air ('flip': upside down; 'unflip': the right way up again). */
    turnOver(state) {
      const b = this.body;
      this.setState(state);
      b.vy = -230;
      b.onGround = false;
      this.game.audio.play('hatFlip');
    }

    /** Ta-da: a rabbit (if it has any left in it, and there aren't too many about already), or something else. */
    produce() {
      const v = this.play.vfx, top = this.y - 19;
      this.setState('tada');
      v.particles.spawn({ x: this.x, y: top, vx: 0, vy: -30, life: 0.4, colors: SMOKE, size: 2, layer: 1 });
      for (let i = 0; i < 10; i++) v.particles.spawn({ x: this.x + rand(-4, 4), y: top, vx: rand(-60, 60), vy: -rand(60, 150), ay: 260, drag: 0.6, life: rand(0.5, 1), colors: CONFETTI, size: 1, floor: this.play.level.floor - 1, layer: 1 });
      if (this.made < HAT.made && this.rabbits().length < HAT.alive && Math.random() < 0.7) {
        const r = new Rabbit(this.play, { x: this.x, y: top + 8, facing: this.facing });
        r.hat = this;
        r.body.vy = -300;
        r.body.vx = this.facing * 60;
        r.body.onGround = false;
        this.play.foes.push(r);
        this.made++;
        this.game.audio.play('hatPop');
        return;
      }
      const kind = pick(['dove', 'bunch']);
      v.add(new Trick(this.play, this.x, top + 2, kind, this.facing));
      v.label(this.x, this.y - 40, 'ta-da!', '#ffe27a', true);
      this.game.audio.play(kind === 'dove' ? 'doveFlap' : 'tada');
      if (kind === 'dove') this.game.audio.play('tada');
    }

    pose() {
      const s = this.state, b = this.body;
      if ((this.dead && !this.air) || s === 'down') return { mode: 'dead' };
      if (this.helpless) return { mode: 'hurt' };
      if (s === 'still') return { mode: 'sit' };
      if (s === 'peek') return { mode: this.stateTime < 0.15 ? 'sit' : 'peek' };
      if (s === 'crouch') return { mode: 'squash' };
      if (s === 'flip' || s === 'unflip') return { mode: 'spin' };
      if (s === 'rummage' || s === 'tada') return { mode: 'flip' };
      if (!b.onGround) return { mode: b.vy < 0 ? 'stretch' : 'peek' };
      if (this.landT < 0.1) return { mode: 'squash' };
      return { mode: 'peek' };
    }

    render(ctx, ox, oy) {
      if (this.gone) return;
      this.shadow(ctx, ox, oy, 22);
      const s = this.state;
      if (s === 'flip' || s === 'unflip') {
        // turning over in the air (on round to upside down, or on round the rest of the way)
        const k = clamp(this.stateTime / 0.3, 0, 1), deg = Math.round(((s === 'flip' ? 0 : 180) + k * 180) / 45) * 45 % 360;
        const c = A.hatOver(this.facing, deg);
        ctx.drawImage(c, Math.round(this.x + ox - c.width / 2), Math.round(this.y + oy - 13 - c.height / 2));
        return;
      }
      this.draw(ctx, A.hat(this.pose())[this.facing], ox, oy, this.dead ? clamp(1 - (this.deadTime - 1.6) / 0.7, 0, 1) : 1);
    }

    renderGlow(ctx, ox, oy) {
      super.renderGlow(ctx, ox, oy);
      if (this.state !== 'rummage' || this.dead) return;
      // the light of whatever's in there
      ctx.fillStyle = Math.floor(this.stateTime * 16) % 2 ? '#ffe27a' : '#ffffff';
      ctx.fillRect(Math.round(this.x + ox - 4), Math.round(this.y + oy - 20), 9, 1);
    }
  }

  // --- rabbits ---------------------------------------------------------------------------------

  const RABBIT = { hp: 12, hop: 120, kick: 5 };

  class Rabbit extends ArcaneFoe {
    constructor(play, o) {
      super(play, o, { w: 10, h: 12, hp: RABBIT.hp, xp: 0 });
      this.kind = 'rabbit';
      this.alerted = true; // (it came out of that hat for a reason)
      this.hopIn = rand(0.3, 0.5);
      this.attackCd = rand(0.4, 0.8);
      this.setState('engage');
    }

    /** It was never really there: no experience for it, and nothing to remember. */
    die() {
      this.poof();
    }

    poof() {
      if (this.gone) return;
      const v = this.play.vfx;
      this.dead = true;
      this.hp = 0;
      this.deadTime = 0;
      this.gone = true;
      this.status.clear();
      for (let i = 0; i < 10; i++) v.particles.spawn({ x: this.x + rand(-5, 5), y: this.y - rand(2, 12), vx: rand(-40, 40), vy: -rand(10, 50), drag: 2, life: rand(0.4, 0.8), colors: SMOKE, size: pick([1, 2, 2]), layer: 1 });
      for (let i = 0; i < 6; i++) v.particles.spawn({ x: this.x, y: this.y - 8, vx: rand(-60, 60), vy: -rand(40, 110), ay: 260, life: rand(0.4, 0.8), colors: CONFETTI, size: 1, floor: this.play.level.floor - 1, layer: 1 });
      this.game.audio.play('rabbitPoof');
    }

    onHurt() {
      this.game.audio.play('rabbitHurt');
    }

    think(dt) {
      const { p, dx, dist, dy } = this.target(), b = this.body;
      if (this.shared(dt)) return;
      switch (this.state) {
        case 'engage':
          this.hopIn -= dt;
          this.attackCd -= dt;
          if (!b.onGround) break;
          this.brake(dt, 1200);
          this.faceTarget();
          if (p.state !== 'ko' && dist < 24 && Math.abs(dy) < 20 && this.attackCd <= 0) {
            this.setState('turn');
            break;
          }
          if (this.hopIn <= 0) {
            this.hopIn = rand(0.3, 0.5);
            const go = p.state === 'ko' ? -Math.sign(dx) : Math.sign(dx);
            b.vy = -170;
            b.vx = go * (dist < 30 ? 30 : RABBIT.hop);
            b.onGround = false;
            if (this.heard) this.game.audio.play('rabbitHop');
          }
          break;
        case 'turn':
          // its back to you...
          this.brake(dt, 1200);
          this.facing = -Math.sign(dx) || this.facing;
          if (this.stateTime > 0.25) {
            this.setState('kick');
            this.game.audio.play('rabbitKick');
          }
          break;
        case 'kick': {
          if (this.stateTime < 0.12) {
            const r = this.strike([-24, -12, 22, 12], { amount: RABBIT.kick, kb: 150, dir: -this.facing });
            if (r === 'hurt') this.play.vfx.label(p.x, p.y - 44, 'thump.', '#ffffff');
          }
          if (this.stateTime > 0.4) {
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
      if (this.helpless && this.body.onGround) return { mode: 'hurt' };
      if (this.state === 'kick') return { mode: this.stateTime < 0.25 ? 'kick' : 'sit' };
      if (!this.body.onGround) return { mode: 'hop' };
      return { mode: 'sit' };
    }

    render(ctx, ox, oy) {
      if (this.gone) return;
      this.shadow(ctx, ox, oy, 10);
      this.draw(ctx, A.rabbit(this.pose())[this.facing], ox, oy);
    }
  }

  // --- who turns up ----------------------------------------------------------------------------

  const TYPES = { mite: Mite, grimoire: Grimoire, shardback: Shardback, watcher: Watcher, hat: Hat };
  // one of each to start with, in this order; then any of these, in any order (and how often there's two of them)
  const FIRST = ['mite', 'hat', 'grimoire', 'shardback', 'watcher'];
  const LOT = ['mite', 'mite', 'mite', 'grimoire', 'grimoire', 'grimoire', 'shardback', 'shardback', 'watcher', 'watcher', 'hat', 'hat'];
  const TWOS = { mite: 0.75, grimoire: 0.25, watcher: 0.2 };

  NT.ArcaneFoes = { ArcaneFoe, Flier, Mite, Grimoire, Shardback, Watcher, Hat, Rabbit, Rune, Page, Trick, TYPES, FIRST, LOT, TWOS, MITE, BOOK, SHARD, EYE, HAT, RABBIT };
})(window.NT);
