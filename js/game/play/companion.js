/*
 * Somebody who comes along with you: ellia, from when her sister runs off (js/game/play/ambush.js). She's wherever you
 * are from then on - round the back of the kingdom (js/game/states/backwoods-state.js), and in the facility, if you
 * recall there (js/game/states/play-state.js) - as long as story.ellia is set.
 *
 *   keeps up     a couple of steps behind you: a walk if you're walking, flat out on her little legs if you aren't (she
 *                can just about do it). Jumps when you've gone up something, or there's something in her way. Left a long
 *                way behind, she comes running in from the edge of the screen
 *   waits        you stop, she stops, and looks up at you. Stop long enough and she gets on with something: swinging
 *                about with her hands behind her back, a flower (if there's grass to find one in), a hop, a look round
 *   can't look   anything after you (NT.Enemies) and she wants no part of it: off she goes to wherever there's least of it
 *                (refuge: either side of you, but never so far you can't see her), and stands there with her hands over her eyes.
 *                Well, now and then there's a gap in them. Any of it comes her way, she's off somewhere else, one hand still
 *                up. When it's all gone quiet: a cheer
 *   does as she's told   while a scene has her: told({ to, speed, anim, facing }) - or (held) she's in your arms, and it's
 *                you who's drawn with her in them (js/art/hero-anims.js: grabHer and on), until freed()
 *
 * Nothing can touch her, and nothing goes for her.
 *
 *   new NT.Companion(play, x, { facing, anim }), .update(dt), .render(ctx, ox, oy)
 */
(function (NT) {
  'use strict';

  const { clamp, approach, rand, pick } = NT.Utils;
  const { Body, move, grounded } = NT.Physics;
  const W = NT.Config.width;

  const NEAR = 24, OFF = 40; // px: how close she comes up to you, and how far you get before she's after you again
  const WALK = 58, SLOW = 90; // px/s: her walk; and how fast you've got to be going for her to have to run
  const JUMP = { g: 980, down: 1500, h: 52 };
  const LOST = W * 0.75; // px: this far behind, and she's coming in from the edge of the screen instead
  // px: how near anything nasty has to be to worry her (after you already: from further off); how far off from you she'll go to get
  // away from it; and how near it can come before she has to go somewhere else
  const SCARY = 150, AFTER = 340, REFUGE = [128, 98, 68], CLOSE = 58;

  class Companion {
    constructor(play, x, o = {}) {
      this.play = play;
      this.rig = NT.Princesses.rig('ellia');
      this.body = new Body(x, o.y === undefined ? play.level.floor : o.y, 8, 20);
      this.facing = o.facing || 1;
      this.anim = o.anim || 'idle';
      this.tick = 0;
      this.going = false;
      this.still = 0; // how long you've both been stood here (s)
      this.fun = null; // what she's found to do about it: { anim, t }
      this.scared = 0; // (s) since there was anything nasty about: less than none, there is now
      this.cheer = 0;
      this.stepIn = 0;
      this.air = 0; // (s) off the ground
      this.off = null; // (a fight) where she's keeping to, from you (px)
      this.thinkIn = 0; // ...and (s) till she has another think about that
      this.peek = -2; // a look, between her fingers: for how much longer (s), or (less than none) how long till the next
      this.part = null; // (a scene has her) what she's been told: { to, speed, anim, facing }
      this.held = false; // ...she's in your arms
      this.warming = 'idle walk run jump fall sway flower hop nod cower cheer peekOut coverEyes coverRun peekThrough lookSky'.split(' ');
    }

    get x() {
      return this.body.x;
    }

    get y() {
      return this.body.y;
    }

    set(anim) {
      if (this.anim === anim) return;
      this.anim = anim;
      this.tick = 0;
    }

    /** Put her here (you've just turned up somewhere). */
    place(x, facing = 1) {
      Object.assign(this.body, { x, y: this.play.level.floor, vx: 0, vy: 0 });
      this.facing = facing;
      this.going = false;
      this.fun = null;
      this.still = 0;
      this.set('idle');
    }

    /** A scene has her: off to `to` at that speed (if there's anywhere to be), and then this, facing that way. */
    told(o) {
      this.part = Object.assign({ to: null, speed: 62, anim: 'idle', facing: 0 }, o);
      this.fun = null;
      this.cheer = 0;
      this.scared = 0;
      this.off = null;
    }

    /** ...and it's done with her. */
    freed() {
      this.part = null;
      this.held = false;
      this.still = 0;
      this.going = false;
    }

    /** Doing it. */
    perform(dt) {
      const P = this.part, b = this.body, lv = this.play.level, gap = P.to === null ? 0 : P.to - b.x;
      b.vx = Math.abs(gap) > 1.5 ? Math.sign(gap) * Math.min(P.speed, Math.abs(gap) / dt) : 0;
      b.vy = Math.min(460, b.vy + JUMP.down * dt);
      move(b, lv, dt);
      this.air = b.onGround ? 0 : this.air + dt;
      if (Math.abs(b.vx) > 6) {
        this.facing = Math.sign(b.vx);
        this.set(P.speed > 90 ? 'run' : 'walk');
        this.patter(dt, P.speed > 90);
      } else {
        P.to = null;
        if (P.facing) this.facing = P.facing;
        this.set(P.anim);
      }
      this.tick += dt * 60;
    }

    /** You died, and you're back (js/game/play/death.js): right by you, and she's glad of it. */
    comeRound() {
      const p = this.play.player;
      this.freed();
      this.place(p.x - p.facing * 26, p.facing);
      this.scared = 0;
      this.cheer = 2.4;
    }

    /** Anything about that she'd want to be behind you for? (the nearest of them, or null) */
    danger() {
      const p = this.play.player, B = this.play.breakout;
      let best = null, d = AFTER;
      this.foes = [];
      for (const e of this.play.foes || (B && B.enemies) || []) {
        if (e.dead || e.gone || e.hidden || e.state === 'dormant') continue;
        const k = Math.min(Math.abs(e.x - p.x), Math.abs(e.x - this.x));
        if (k > (e.alerted ? AFTER : SCARY)) continue;
        this.foes.push(e);
        if (k < d) {
          d = k;
          best = e;
        }
      }
      return best;
    }

    /** How near the nearest of them is to x (px). */
    nearest(x) {
      return this.foes.reduce((d, e) => Math.min(d, Math.abs(e.x - x)), 999);
    }

    /** In a fight: somewhere to be that none of it is - either side of you, and not so far off that you can't see her. (px from you) */
    refuge(dt) {
      const play = this.play, p = play.player, lv = play.level, x = this.x, fog = play.fog && play.fog.room;
      this.thinkIn -= dt;
      const chased = this.nearest(x) < CLOSE && this.nearest(p.x + this.off) < CLOSE + 14;
      if (this.off !== null && this.thinkIn > (chased ? 0.75 : 0)) return this.off;
      this.thinkIn = 1.1;
      const lo = Math.max(play.camX + 22, lv.minX !== undefined ? lv.minX + 6 : -1e9), hi = Math.min(play.camX + W - 22, lv.maxX !== undefined ? lv.maxX - 6 : 1e9);
      let best = null, most = -1e9;
      for (const r of REFUGE) {
        const far = fog ? Math.min(r, Math.max(34, fog.rx - 34)) : r;
        for (const side of [-1, 1]) {
          const at = clamp(p.x + side * far, lo, hi), a = Math.min(x, at), z = Math.max(x, at);
          // (as far from all of it as she can be - and not if getting there's a long way, or past one of them)
          let k = Math.min(170, this.nearest(at)) - Math.abs(at - x) * 0.22;
          for (const e of this.foes) if (e.x > a && e.x < z) k -= 70;
          if (Math.abs(at - p.x) < 26) k -= 40;
          if (this.off !== null && Math.abs(p.x + this.off - at) < 12) k += 14;
          if (k > most) {
            most = k;
            best = at - p.x;
          }
        }
      }
      this.off = best;
      return best;
    }

    update(dt) {
      if (this.warming.length) this.rig.warm([this.warming.shift()]);
      const play = this.play, p = play.player, b = this.body, lv = play.level;
      if (this.held) {
        Object.assign(b, { x: p.x, y: lv.floor, vx: 0, vy: 0 });
        return;
      }
      if (this.part) {
        this.perform(dt);
        return;
      }
      if (p.state === 'ko') {
        this.lose(dt);
        return;
      }
      const foe = this.danger();
      if (foe) this.scared = -0.8;
      else if (this.scared < 0 && (this.scared += dt) >= 0) this.cheer = 1.3;
      const scared = this.scared < 0;
      if (!scared) this.off = null;
      // where she wants to be: behind you, if you're off somewhere; else whichever side she's on already; or, in a fight,
      // well out of it. You're coming back past her: she waits for you to
      const off = Math.abs(p.body.vx) > 20 ? Math.sign(p.body.vx) : 0, on = Math.sign(b.x - p.x) || -p.facing;
      const side = off ? -off : on, wait = !scared && off !== 0 && on === off && Math.abs(b.x - p.x) < 130;
      const from = scared ? (foe ? this.refuge(dt) : this.off || side * NEAR) : side * NEAR;
      const goal = clamp(p.x + from, lv.minX !== undefined ? lv.minX + 4 : -1e9, lv.maxX !== undefined ? lv.maxX - 4 : 1e9);
      const gap = goal - b.x, far = Math.abs(gap);
      if (far > LOST) {
        // left behind: in from the edge of the screen
        const edge = play.camX + (b.x < p.x ? -24 : W + 24);
        if (Math.abs(edge - p.x) < Math.abs(b.x - p.x)) Object.assign(b, { x: edge, y: Math.min(p.body.y, lv.floor), vx: 0, vy: 0 });
      }
      if (!this.going && !wait && far > (scared ? 26 : OFF - NEAR)) this.going = true;
      if (this.going && (far < 3 || wait)) this.going = false;
      const quick = Math.abs(p.body.vx) > SLOW || far > 60 || scared;
      const top = quick ? Math.max(128, Math.abs(p.body.vx) * 1.12) + clamp(far - 60, 0, 120) * 0.6 : WALK;
      const want = this.going ? Math.sign(gap) * Math.min(top, Math.max(26, far * 9)) : 0;
      const ground = b.onGround || grounded(b, lv);
      b.vx = approach(b.vx, want, (ground ? 900 : 520) * dt);
      // up after you, or over whatever's in the way
      if (ground && b.vy >= 0) {
        const above = p.onGround && p.body.y < b.y - 14 && Math.abs(p.x - b.x) < 70;
        if (above || (this.going && b.wall !== 0 && Math.sign(b.wall) === Math.sign(gap))) {
          const h = clamp(b.y - p.body.y + 16, 34, JUMP.h);
          b.vy = -Math.sqrt(2 * JUMP.g * h);
          if (above) b.vx = clamp((p.x - b.x) * 2.4, -120, 120);
          play.game.audio.play('jump', { small: true });
        }
      }
      b.vy = Math.min(460, b.vy + (b.vy < 0 ? JUMP.g : JUMP.down) * dt);
      const was = b.onGround;
      move(b, lv, dt);
      if (b.onGround && !was && this.air > 0.2) play.vfx.dust(b.x, b.y, 3, { spread: 5, up: 8 });
      this.air = b.onGround ? 0 : this.air + dt;
      this.act(dt, scared, foe);
      this.tick += dt * 60;
    }

    /** You've gone down: she stops where she is, and can't look. */
    lose(dt) {
      const b = this.body, p = this.play.player;
      b.vx = approach(b.vx, 0, 700 * dt);
      b.vy = Math.min(460, b.vy + JUMP.down * dt);
      move(b, this.play.level, dt);
      this.air = b.onGround ? 0 : this.air + dt;
      if (Math.abs(p.x - b.x) > 4) this.facing = p.x > b.x ? 1 : -1;
      this.set(this.air > 0.06 ? 'fall' : 'cower');
      this.fun = null;
      this.tick += dt * 60;
    }

    /** What she looks like she's doing. */
    act(dt, scared, foe) {
      const play = this.play, p = play.player, b = this.body, v = Math.abs(b.vx);
      this.cheer = Math.max(0, this.cheer - dt);
      if (this.air > 0.06) {
        if (v > 12) this.facing = Math.sign(b.vx);
        this.set(b.vy < 0 ? 'jump' : 'fall');
        this.fun = null;
        return;
      }
      if (v > 14) {
        this.facing = Math.sign(b.vx);
        this.set(scared ? 'coverRun' : v > 76 ? 'run' : 'walk');
        this.fun = null;
        this.still = 0;
        this.peek = -rand(1, 2.4);
        this.patter(dt, v > 76);
        return;
      }
      if (scared) {
        // (hands over her eyes, facing it. The odd gap in them)
        if (foe) this.facing = foe.x > b.x ? 1 : -1;
        const was = this.peek;
        this.peek += this.peek > 0 ? -dt : dt;
        if (was < 0 && this.peek >= 0) this.peek = this.nearest(b.x) > 90 ? 0.9 : -0.6;
        else if (was > 0 && this.peek <= 0) this.peek = -rand(1.8, 4);
        this.set(this.peek > 0 ? 'peekThrough' : 'coverEyes');
        this.still = 0;
        this.fun = null;
        return;
      }
      if (this.cheer > 0) {
        this.set('cheer');
        return;
      }
      // stood about: an eye on you, and then on something else
      this.still += dt;
      if (this.fun) {
        this.fun.t -= dt;
        this.set(this.fun.anim);
        if (this.fun.t <= 0 || Math.abs(p.body.vx) > 20) {
          this.fun = null;
          this.still = 0;
        }
        return;
      }
      if (Math.abs(p.x - b.x) > 4) this.facing = p.x > b.x ? 1 : -1;
      this.set('idle');
      if (this.still > 3 && Math.random() < dt * 0.7) {
        const grass = play.sounds && play.sounds.step === 'grassStep';
        const anim = pick(grass ? ['sway', 'flower', 'flower', 'hop', 'sway'] : ['sway', 'hop', 'sway', 'peekOut']);
        this.fun = { anim, t: anim === 'hop' ? 1.2 : anim === 'peekOut' ? 1.6 : rand(3.5, 6.5) };
        if (anim === 'flower' || anim === 'peekOut') this.facing = pick([-1, 1]);
      }
    }

    /** Little feet. */
    patter(dt, quick) {
      const play = this.play;
      this.stepIn -= dt;
      if (this.stepIn > 0) return;
      this.stepIn = quick ? 0.19 : 0.3;
      play.game.audio.play((play.sounds && play.sounds.step) || 'step', { pitch: 1.35, small: true });
    }

    render(ctx, ox, oy) {
      if (this.held) return;
      const f = this.rig.frame(this.anim, this.rig.anim(this.anim).indexAt(this.tick), this.facing);
      this.rig.drawFrame(ctx, f, this.x + ox, this.y + oy);
    }
  }

  NT.Companion = Companion;
})(window.NT);
