/*
 * The frost goblins: what lives in the frostlands' cave (art: js/art/cave-foes.js; where they turn up:
 * js/game/states/cave-state.js).
 *
 *   club      scurries up to you, its club up over its shoulder; brings it right back over its head ('!') and down.
 *   spear     keeps a spear's length off and jabs (it draws back first); backs off if you crowd it.
 *   thrower   keeps well off, scoops up snow and throws it at you (a snowball: block it; the sword knocks it back) -
 *             and runs for it if you get close.
 *
 * Small, quick, and never on their own. They come at you one of these ways (o.enter):
 *   'drop'    down from the roof (an ambush), landing in a crouch, and a taunt before they go at you
 *   'run'     running in from off the edge of the view - or out of a tunnel (o.dark: they come out of the dark)
 *   'leap'    in over the heads of the crowd, into the ring (o.vx, o.vy)
 *   (none)    standing about, until they notice you
 * In the ring (o.ring) they're the crowd's: worth no experience, and never killed for good (no killId).
 *
 * The crowd round the ring (Crowd) isn't to be fought: it jeers, cheers when you're hit, gasps when one of theirs goes
 * down, boos when a round's over - and in the end, runs for it.
 *
 * Goblins are Enemy subclasses (js/game/play/enemies.js), by way of the frostlands' FrostFoe (js/game/play/frost-foes.js):
 * launches, juggles, slams, status effects and your blocks all work on them as on everything else.
 */
(function (NT) {
  'use strict';

  const { clamp, rand, pick } = NT.Utils;
  const ICEBITS = ['#ffffff', '#e6f8ff', '#a6d8f4', '#68a4d8'];
  const SNOWBITS = ['#ffffff', '#e2ebf8', '#c2d2ec', '#9db0d6'];

  // hp, experience, how fast (walk / run), how close it gets to hit you, its wind-up, damage and knockback; keep: how far
  // off it likes to stay ([closest, furthest])
  const KINDS = {
    club: { hp: 58, xp: 40, walk: 54, run: 98, reach: 28, wind: 0.42, dmg: 10, kb: 170 },
    spear: { hp: 50, xp: 40, walk: 50, run: 90, reach: 48, keep: [32, 46], wind: 0.36, dmg: 9, kb: 130 },
    thrower: { hp: 40, xp: 35, walk: 50, run: 96, keep: [100, 160], range: 270, dmg: 6 },
  };
  const BARKS = {
    alert: ['hey!', 'intruder!', 'get it!', 'a big one!', 'nyeh!', 'it\'s warm!', 'ours!', 'get \'im!'],
    taunt: ['hee hee!', 'nyeh heh!', 'squish!', 'gotcha now!', 'surprise!'],
    hurt: ['ow!', 'yip!', 'nyagh!', 'rude!'],
    hit: ['ha!', 'bonk!', 'got \'im!'],
    flee: ['nope!', 'nope nope!', 'too big!'],
  };

  class Goblin extends NT.FrostFoes.FrostFoe {
    /** o: { x, kind, facing, enter ('drop' | 'run' | 'leap'), y, vx, vy, dark, ring, tint, section } */
    constructor(play, o) {
      const K = KINDS[o.kind] || KINDS.club;
      super(play, Object.assign({ section: o.section || { x0: play.level.minX, x1: play.level.maxX } }, o), { w: 12, h: 28, hp: K.hp, xp: o.ring ? 0 : K.xp });
      this.kind = o.kind;
      this.K = K;
      this.ring = !!o.ring;
      this.tint = o.tint !== undefined ? o.tint : Math.floor(Math.random() * NT.CaveFoesArt.SKINS.length);
      this.rig = NT.CaveFoesArt.rig(o.kind, this.tint);
      this.anim = 'idle';
      this.animTick = rand(0, 40);
      this.landSound = 'goblinLand';
      this.hopSound = 'goblinHop';
      this.launchSound = 'goblinYelp';
      this.voice = rand(300, 420);
      this.voiceSound = 'goblinChatter';
      this.throwCd = rand(0.6, 1.4);
      this.dark = o.dark ? 1 : 0; // (coming out of a tunnel: out of the dark)
      this.runFor = 0;
      this.enter = o.enter || null;
      if (o.enter) {
        this.alerted = true;
        if (o.enter === 'leap') {
          this.body.vx = o.vx || 0;
          this.body.vy = o.vy || -260;
        }
        this.setState(o.enter);
        this.setAnim(o.enter === 'run' ? 'run' : o.enter === 'leap' ? 'jumpUp' : 'drop', true);
        if (o.enter === 'run') this.runFor = o.runFor || rand(0.5, 0.8);
      } else {
        this.setState('idle');
      }
    }

    setAnim(name, restart = false) {
      if (name !== this.anim || restart) {
        this.anim = name;
        this.animTick = 0;
      }
    }

    /** It may go anywhere in its section (the ring's, in the ring). */
    bounds() {
      return { x0: this.section.x0 + 8, x1: this.section.x1 - 8 };
    }

    /** Its shadow: dark, on the ice. */
    shadow(ctx, ox, oy, w) {
      const F = this.play.level.floor, k = Math.max(0.3, 1 - Math.max(0, F - this.y) / 90);
      const ww = Math.round(w * k);
      ctx.fillStyle = NT.Transitions.ditherStyle(ctx, 0.5 * k + 0.1, '#070c18') || '#070c18';
      ctx.fillRect(Math.round(this.x - ww / 2 + ox), F - 1 + oy, ww, 2);
    }

    onAlert(silent) {
      if (this.state === 'idle') this.setState('engage');
      if (silent) return;
      this.game.audio.play('goblinCackle', { pitch: rand(0.9, 1.15) });
      this.play.vfx.label(this.x, this.y - 42, '!', '#ffd23a', true);
      this.say(BARKS.alert, 0.5);
    }

    onHurt() {
      this.game.audio.play('goblinHurt');
      this.puff(4, 20);
      if (Math.random() < 0.25) this.say(BARKS.hurt);
      if (this.play.onGoblinHurt) this.play.onGoblinHurt(this);
    }

    onDie() {
      this.setState('dying');
      this.setAnim('collapse', true);
      this.game.audio.play('goblinDie');
      this.puff(10, 24);
    }

    updateDead(dt) {
      if (this.air) return;
      this.brake(dt, 600);
      this.animTick += dt * 60;
      this.fadeOut(1.3, 0.6);
    }

    updateAir() {
      this.animTick += 1;
      this.setAnim('flail');
    }

    updateDazed() {
      this.animTick += 1;
      this.setAnim('hurt');
    }

    /** Down off the roof, or in over the crowd: landed - a crouch, and on with it. */
    landed(taunt) {
      const v = this.play.vfx;
      this.setState('crouch');
      this.setAnim('land', true);
      this.game.audio.play('goblinLand');
      v.dust(this.x, this.y, 5, { spread: 8, up: 12 });
      this.puff(3, 6, SNOWBITS);
      this.tauntAfter = taunt;
    }

    think(dt) {
      const { p, dx, dist, dy } = this.target(), K = this.K;
      this.animTick += dt * 60;
      this.throwCd -= dt;
      this.dark = Math.max(0, this.dark - dt * 2.2);
      if (this.shared(dt)) {
        this.setAnim(this.state === 'hurt' ? 'hurt' : this.state === 'down' ? 'lie' : this.state === 'rise' ? 'standUp' : 'land');
        return;
      }
      switch (this.state) {
        case 'drop':
          // falling from the roof, its weapon up
          this.setAnim('drop');
          if (this.body.onGround) this.landed(true);
          break;
        case 'leap':
          this.setAnim(this.body.vy < 0 ? 'jumpUp' : 'drop');
          if (this.body.onGround && this.stateTime > 0.05) this.landed(Math.random() < 0.4);
          break;
        case 'run':
          // running in (from off the edge of the view, or out of the dark): straight at you, for a bit
          this.faceTarget();
          this.stepToward(p.x, K.run * 1.1, dt);
          this.setAnim('run');
          if (this.stateTime > this.runFor) this.setState('engage');
          break;
        case 'crouch':
          this.brake(dt, 700);
          this.faceTarget();
          if (this.stateTime > 0.3) {
            if (this.tauntAfter) {
              this.setState('taunt');
              this.setAnim('taunt', true);
              this.say(BARKS.taunt, 0.6);
            } else this.setState('engage');
          }
          break;
        case 'taunt':
          this.brake(dt);
          if (this.stateTime > 0.55) this.setState('engage');
          break;
        case 'idle':
          this.brake(dt);
          this.setAnim('idle');
          if (this.notices(230)) this.alert();
          break;
        case 'engage':
          this.engage(dt, p, dx, dist, dy);
          break;
        case 'swingWind':
          this.brake(dt);
          this.setAnim('swingWind');
          if (this.stateTime > K.wind) {
            this.setState('swing');
            this.setAnim('swing', true);
            this.body.vx = this.facing * 80;
            this.game.audio.play('goblinSwing');
          }
          break;
        case 'swing': {
          this.brake(dt, 500);
          const a = this.rig.anim('swing');
          if (this.animTick >= a.marks.hit && this.animTick < a.marks.hitEnd) this.landBlow([2, -30, 26, 30], 6);
          if (this.animTick >= a.ticks) {
            this.setState('recover');
            this.attackCd = rand(0.7, 1.3);
          }
          break;
        }
        case 'jabWind':
          this.brake(dt);
          this.setAnim('jabWind');
          if (this.stateTime > K.wind) {
            this.setState('jab');
            this.setAnim('jab', true);
            this.body.vx = this.facing * 95;
            this.game.audio.play('goblinJab');
          }
          break;
        case 'jab': {
          this.brake(dt, 600);
          const a = this.rig.anim('jab');
          if (this.animTick >= a.marks.hit && this.animTick < a.marks.hitEnd) this.landBlow([4, -26, K.reach, 12], 5);
          if (this.animTick >= a.ticks) {
            this.setState('recover');
            this.attackCd = rand(0.6, 1.1);
          }
          break;
        }
        case 'scoop': {
          this.brake(dt);
          const a = this.rig.anim('scoop');
          if (!this.scooped && this.animTick >= a.marks.scoop) {
            this.scooped = true;
            this.game.audio.play('snowScoop');
            this.puff(4, 4, SNOWBITS);
          }
          if (this.stateTime > 0.5) this.faceTarget();
          if (this.stateTime > 0.8) {
            this.setState('throw');
            this.setAnim('throw', true);
          }
          break;
        }
        case 'throw': {
          this.brake(dt);
          const a = this.rig.anim('throw');
          if (!this.thrown && this.animTick >= a.marks.release) {
            this.thrown = true;
            const lead = p.body.vx * 0.3;
            this.play.projectiles.push(new NT.FrostFoes.Snowball(this.play, this, this.x + this.facing * 5, this.y - 30, p.x + lead, p.y - 16));
            this.game.audio.play('snowmanThrow');
          }
          if (this.animTick >= a.ticks) {
            this.setState('engage');
            this.throwCd = rand(1.5, 2.6);
          }
          break;
        }
        case 'recover':
          this.brake(dt);
          this.setAnim('idle');
          if (this.stateTime > 0.4) this.setState('engage');
          break;
        default:
          this.setState('engage');
      }
    }

    /** Going at you, each kind its own way. */
    engage(dt, p, dx, dist, dy) {
      const K = this.K, close = Math.abs(dy) < 28;
      if (p.state === 'ko' || dist > 560 || this.play.cutscene) {
        this.brake(dt);
        this.setAnim('idle');
        return;
      }
      this.faceTarget();
      this.attackCd -= dt;
      if (this.kind === 'club') {
        if (dist < K.reach && close && this.attackCd <= 0) {
          this.setState('swingWind');
          this.setAnim('swingWind', true);
          this.play.vfx.label(this.x, this.y - 42, '!', '#ff6a5a', true);
          return;
        }
        this.stepToward(p.x - Math.sign(dx) * 20, dist > 110 ? K.run : K.walk, dt);
      } else if (this.kind === 'spear') {
        if (dist < K.reach - 2 && dist > 18 && close && this.attackCd <= 0) {
          this.setState('jabWind');
          this.setAnim('jabWind', true);
          return;
        }
        let goal = this.x;
        if (dist > K.keep[1]) goal = p.x - Math.sign(dx) * K.keep[1];
        else if (dist < K.keep[0]) goal = p.x - Math.sign(dx) * K.keep[0];
        this.stepToward(goal, dist > 120 ? K.run : K.walk, dt);
        this.faceTarget();
      } else {
        if (this.throwCd <= 0 && dist > 50 && dist < K.range && Math.abs(dy) < 80) {
          this.setState('scoop');
          this.setAnim('scoop', true);
          this.scooped = false;
          this.thrown = false;
          return;
        }
        let goal = this.x, speed = K.walk;
        if (dist > K.keep[1]) goal = p.x - Math.sign(dx) * K.keep[1];
        else if (dist < K.keep[0]) {
          goal = p.x - Math.sign(dx) * K.keep[1];
          speed = K.run; // (too close: off it goes)
          if (dist < 40 && Math.random() < dt * 0.5) this.say(BARKS.flee);
        }
        this.stepToward(goal, speed, dt);
        if (Math.abs(this.body.vx) > 1 && speed === K.run) this.facing = Math.sign(this.body.vx);
        else this.faceTarget();
      }
      this.setAnim(Math.abs(this.body.vx) > 60 ? 'run' : Math.abs(this.body.vx) > 1 ? 'walk' : 'idle');
    }

    /** A blow landing (box: in front of it, from its feet): sparks if it connects, and a jeer. */
    landBlow(box, size) {
      const p = this.play.player, K = this.K;
      const r = this.strike(box, { amount: K.dmg, kb: K.kb });
      if (r === 'hurt' || r === 'block') {
        this.play.vfx.impact(p.x - this.facing * 4, p.y - 18, this.facing, { size, lines: 6, sparks: 5, sparkColors: ['#ffffff', '#a6d8f4', '#68a4d8'] });
        if (r === 'hurt' && Math.random() < 0.3) this.say(BARKS.hit);
      }
    }

    render(ctx, ox, oy) {
      if (this.gone) return;
      if (this.dark < 0.5) this.shadow(ctx, ox, oy, 12);
      const f = this.rig.frame(this.anim, this.rig.anim(this.anim).indexAt(this.animTick), this.facing);
      const alpha = this.dead ? clamp(1 - (this.deadTime - 1.3) / 0.6, 0, 1) : 1;
      const shake = this.shake > 0 ? Math.round(Math.sin(this.shake * 120)) : 0;
      const x = this.x + ox + shake, y = this.y + oy;
      ctx.save();
      ctx.globalAlpha = alpha;
      this.rig.drawFrame(ctx, f, x, y);
      if (this.flash > 0) this.rig.drawFrame(ctx, this.rig.silhouette(f, '#ffffff'), x, y);
      if (this.dark > 0) {
        ctx.globalAlpha = alpha * Math.min(1, this.dark);
        this.rig.drawFrame(ctx, this.rig.silhouette(f, '#03060c'), x, y);
      }
      ctx.restore();
    }
  }

  // --- the crowd ---------------------------------------------------------------------------------------

  const CHEERS = ['get \'im!', 'smash it!', 'yeah!', 'hit it!', 'again!', 'ha ha!', 'go go go!', 'squish it!'];
  const JEERS = ['boo!', 'you stink!', 'go home!', 'big ugly!', 'nyeh!', 'loser!'];
  const GASPS = ['ooh!', 'aww!', 'no!', 'oof!', 'eek!'];

  /**
   * One of the crowd round the ring: just there to look at. row: 'back' (behind the ring, a little up the floor, darker),
   * 'side' (standing at the edge of it: the ring's walls) or 'front' (right by the camera, nearly black). mood: 'wait'
   * (bouncing about, now and then a fist shaken at you), 'cheer', 'gasp', 'boo', 'flee' (and gone).
   */
  class Crowd {
    constructor(play, o) {
      this.play = play;
      this.game = play.game;
      this.kind = o.kind;
      this.tint = o.tint;
      this.rig = NT.CaveFoesArt.rig(o.kind, o.tint);
      this.x = o.x;
      this.y = o.y;
      this.row = o.row;
      this.facing = o.facing || 1;
      this.anim = 'bounce';
      this.animTick = rand(0, 60);
      this.rate = rand(0.8, 1.25);
      this.mood = 'wait';
      this.moodTime = rand(0, 3);
      this.wait = rand(0.5, 4); // (till it next does something, waiting)
      this.later = null; // a mood to go into in a moment: [seconds, mood]
      this.vx = 0;
      this.gone = false;
      this.hidden = false;
      this.bark = null;
      this.voice = rand(300, 440);
      this.height = 30;
    }

    /** Go into a mood (after a moment: delay). */
    react(mood, delay = 0) {
      if (this.mood === 'flee' || this.gone) return;
      if (delay > 0) {
        this.later = [delay, mood];
        return;
      }
      this.mood = mood;
      this.moodTime = 0;
      if (mood === 'cheer') this.setAnim('cheer');
      else if (mood === 'gasp') this.setAnim('gasp', true);
      else if (mood === 'boo') this.setAnim('jeer');
      else if (mood === 'flee') {
        this.setAnim('flee');
        this.facing = this.x < this.play.ringMid() ? -1 : 1;
        this.vx = this.facing * rand(110, 160);
      } else this.setAnim('bounce');
    }

    setAnim(name, restart = false) {
      if (name !== this.anim || restart) {
        this.anim = name;
        this.animTick = 0;
      }
    }

    say(list) {
      const text = typeof list === 'string' ? list : pick(list);
      this.bark = { text, time: 0, life: 1 + text.length * 0.03 };
      this.game.audio.play('goblinChatter', { pitch: this.voice * rand(0.92, 1.12) });
    }

    update(dt) {
      if (this.gone) return;
      this.animTick += dt * 60 * this.rate;
      this.moodTime += dt;
      if (this.bark && (this.bark.time += dt) > this.bark.life) this.bark = null;
      if (this.later && (this.later[0] -= dt) <= 0) {
        const m = this.later[1];
        this.later = null;
        this.react(m);
      }
      switch (this.mood) {
        case 'wait':
          this.wait -= dt;
          if (this.wait <= 0) {
            this.wait = rand(1.5, 5);
            this.setAnim(Math.random() < 0.45 ? 'jeer' : 'bounce');
          }
          break;
        case 'cheer':
        case 'boo':
          if (this.moodTime > rand(1.4, 2.2)) this.react('wait');
          break;
        case 'gasp':
          if (this.moodTime > 1.4) this.react('wait');
          break;
        case 'flee':
          this.x += this.vx * dt;
          if (this.row === 'back') this.y -= dt * 6; // (off into the back of the chamber)
          if (this.moodTime > 3.5) this.gone = true;
          break;
      }
    }

    render(ctx, ox, oy) {
      if (this.gone || this.hidden) return;
      const f = this.rig.frame(this.anim, this.rig.anim(this.anim).indexAt(this.animTick), this.facing);
      const x = this.x + ox, y = this.y + oy;
      ctx.save();
      if (this.mood === 'flee') ctx.globalAlpha = clamp(1 - (this.moodTime - 2.4) / 1.1, 0, 1);
      this.rig.drawFrame(ctx, f, x, y);
      // further back is darker; right by the camera, nearly black
      const dark = this.row === 'back' ? 0.42 : this.row === 'front' ? 0.82 : 0.08;
      if (dark > 0) {
        ctx.globalAlpha *= dark;
        this.rig.drawFrame(ctx, this.rig.silhouette(f, this.row === 'front' ? '#02040a' : '#070c1a'), x, y);
      }
      ctx.restore();
    }

    renderBark(ctx, ox, oy) {
      NT.Enemies.Enemy.prototype.renderBark.call(this, ctx, ox, oy);
    }
  }

  NT.CaveFoes = { Goblin, Crowd, KINDS, BARKS, CHEERS, JEERS, GASPS };
})(window.NT);
