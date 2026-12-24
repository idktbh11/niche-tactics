/*
 * The facility's security: guards with rifles and security robots.
 *
 * They're targets like the training dummy (hurtbox, hit, status effects,
 * launched / juggled / slammed by the fighter's air combos) with health,
 * an AI, and attacks that go through the player's takeHit (so blocking,
 * parrying, deflecting and dashing through all work on them).
 *
 * Guard: patrols, spots you ("hey!"), keeps its distance, raises its rifle
 *   with a laser sight (it tracks you, then locks on for a beat before the
 *   shot), fires two-round bursts, reloads, and shoves you with the rifle
 *   butt if you get too close.
 * Robot: sleeps in a charging dock or rolls a beat, wakes up when you come
 *   near, rolls at you and jabs with a stun clamp (telegraphed), and every
 *   few seconds revs up and charges. Light hits don't stop it mid-attack
 *   (it's armored); heavy ones do. It blows up when it dies.
 *
 * States run on stateTime; the slow status runs the AI at half speed and
 * stun/shock stops it. o (constructor): { section, x, y?, facing?, patrol?,
 * perch? (stays on its platform), dock? (robot starts asleep), variant? }
 */
(function (NT) {
  'use strict';

  const { clamp, rand, pick, approach } = NT.Utils;
  const { Body, move, overlaps } = NT.Physics;
  const AIR = { gravity: 900, float: 260, floatTime: 0.24, juggle: 110, maxFall: 720, bounce: 150 };
  const WAKE_ARMOR = 0.7; // back on its feet after being knocked back (or down): this long before anything can stagger it again
  const P = NT.Palettes;

  // the guards' looks (helmets hide their hair; the vest is their body armor)
  const LOOKS = [
    { build: 'normal', skin: P.skin.tan, hair: P.hair.black, hairStyle: 'short', facial: 'mustache', top: '#4a5878', top2: '#262b38', topStyle: 'vest', bottom: '#2a3042', shoes: P.leather.dark, hat: 'helmet', hatColor: '#3c4354', hatBand: '#c9a227', weapon: 'guardRifle' },
    { build: 'stout', skin: P.skin.fair, hair: P.hair.brown, hairStyle: 'short', facial: 'stubble', top: '#4a5878', top2: '#262b38', topStyle: 'vest', bottom: '#2a3042', shoes: P.leather.dark, hat: 'helmet', hatColor: '#3c4354', hatBand: '#c9a227', weapon: 'guardRifle' },
    { build: 'tall', skin: P.skin.brown, hair: P.hair.black, hairStyle: 'short', facial: 'beard', top: '#4a5878', top2: '#262b38', topStyle: 'vest', bottom: '#2a3042', shoes: P.leather.dark, hat: 'helmet', hatColor: '#3c4354', hatBand: '#e2483c', weapon: 'guardRifle' },
  ];
  const rigs = [];
  function guardRig(variant) {
    const v = ((variant || 0) % LOOKS.length + LOOKS.length) % LOOKS.length;
    if (!rigs[v]) rigs[v] = NT.HeroRig.forActor(LOOKS[v], NT.HeroAnims.forClass('guard'));
    return rigs[v];
  }

  const BARKS = {
    guardAlert: ['hey!', 'stop right there!', 'it\'s awake!', 'subject 001!', 'freeze!', 'nobody said it could walk!'],
    guardReload: ['reloading!', 'hang on, hang on.', 'cover me!'],
    guardHurt: ['ow!', 'not the face!', 'hey, rude!', 'ow, okay!'],
    guardDie: ['tell my mom... i was on break.', 'i should have been a dentist.', '...overtime.', 'worth it. (it was not.)', 'ugh.'],
    robotAlert: ['intruder.', 'beep. hostile.', 'subject 001 detected.', 'commencing maintenance.'],
    robotDie: ['error.', 'unhandled exception.', 'b-b-beep.'],
  };

  // --- the shared part ---------------------------------------------------------------------

  class Enemy {
    constructor(play, o, size) {
      this.play = play;
      this.game = play.game;
      this.section = o.section;
      this.spawn = Object.assign({}, o);
      this.body = new Body(o.x, o.y === undefined ? play.level.floor : o.y, size.w, size.h);
      this.facing = o.facing || -1;
      this.maxHp = size.hp;
      this.hp = size.hp;
      this.xp = size.xp; // given when it goes down (the only way to earn experience)
      this.isEnemy = true; // (hitting one counts as being in a fight: no passive regen)
      this.launchScale = 1;
      this.status = new NT.Status(this);
      this.state = 'idle';
      this.stateTime = 0;
      this.air = false;
      this.float = 0;
      this.held = 0; // held still in the air (the fighter's air string)
      this.spiked = false;
      this.downed = false;
      this.fallSpeed = 0;
      this.flash = 0;
      this.shake = 0;
      this.dead = false;
      this.gone = false;
      this.hpShow = 0;
      this.hpTrail = 1;
      this.alerted = false;
      this.cool = rand(0.3, 0.8);
      this.bark = null;
      this.patrol = o.patrol || null;
      this.perch = !!o.perch;
      this.hitDone = false;
    }

    get x() { return this.body.x; }
    get y() { return this.body.y; }
    get vx() { return this.body.vx; }
    get vy() { return this.body.vy; }
    get height() { return this.body.h; }

    hurtbox() {
      return this.body.rect();
    }

    setState(s) {
      // up off the floor and going again: its wake-up armor (it gets its turn)
      if ((this.state === 'getUp' || this.state === 'rise') && s !== 'hurt' && s !== 'down' && s !== 'air') this.wakeArmor = WAKE_ARMOR;
      this.state = s;
      this.stateTime = 0;
      this.hitDone = false;
    }

    /** Where it may go: its section, and its platform if it's perched up on one. */
    bounds() {
      const s = this.section;
      let x0 = s.x0 + 10, x1 = s.x1 - 10;
      if (this.perch && this.patrol) {
        x0 = Math.max(x0, this.patrol[0] - 8);
        x1 = Math.min(x1, this.patrol[1] + 8);
      }
      return { x0, x1 };
    }

    /** Is the player somewhere it would notice them? */
    notices(range = 240) {
      const p = this.play.player, s = this.section;
      if (!p || !p.control || p.state === 'ko') return false;
      if (p.x < s.x0 - 24 || p.x > s.x1 + 4) return false;
      const dx = p.x - this.x;
      const ahead = Math.sign(dx) === this.facing;
      return Math.abs(dx) < (ahead ? range : range * 0.6) && Math.abs(p.y - this.y) < 110;
    }

    /** Facing the player (confused: the wrong way). */
    faceTarget() {
      const p = this.play.player;
      if (Math.abs(p.x - this.x) > 2) this.facing = (p.x > this.x ? 1 : -1) * (this.status.has('confuse') ? -1 : 1);
    }

    say(list, chance = 1) {
      if (this.play.noBarks || Math.random() > chance) return; // (some places, they keep quiet: the top of the wall)
      const text = typeof list === 'string' ? list : pick(list);
      this.bark = { text, time: 0, life: 1.2 + text.length * 0.035 };
      const pitch = this.voice || 110;
      for (let i = 0; i < Math.min(6, Math.ceil(text.length / 3)); i++) this.play.later(i * 0.06, () => this.game.audio.play(this.voiceSound || 'voice', { pitch: pitch * rand(0.9, 1.15) }));
    }

    // --- being hit -----------------------------------------------------------------------

    /** The player hits it: { amount, crit, dir, kb, heavy, point, launch?, spike?, status?, knockback? ({ x, up }) }. */
    hit(h) {
      if (this.gone || (this.dead && !this.air)) return;
      this.hp = Math.max(0, this.hp - h.amount);
      this.flash = 0.08;
      this.hpShow = 3;
      if (h.heavy || h.crit) this.shake = 0.16;
      if (h.status && !this.dead) this.status.apply(h.status);
      if (!this.alerted) this.alert(true);
      const b = this.body;
      if (h.launch) {
        this.launch(h.launch * this.launchScale, h.dir);
      } else if (this.air && h.spike) {
        b.vy = h.spike;
        b.vx = h.dir * 30;
        this.float = 0;
        this.held = 0;
        this.spiked = true;
      } else if (this.air && h.hold) {
        // held right there, in front of you, for as long as the hits keep coming
        b.vy = 0;
        b.vx = h.dir * 6;
        this.held = 0.5;
      } else if (this.air) {
        b.vy = Math.min(b.vy, -AIR.juggle);
        const push = Math.min(70, h.kb * 0.35);
        // (knocked away and still flying that way: a follow-up - the staff's wave, say - doesn't stop it dead)
        b.vx = (this.knocked || this.downed) && Math.sign(b.vx) === h.dir ? h.dir * Math.max(Math.abs(b.vx), push) : h.dir * push;
        this.float = AIR.floatTime;
      } else {
        this.knock(h);
      }
      if (this.hp <= 0 && !this.dead) this.die(h);
    }

    /** Hit on the ground: slide back, and (unless it shrugs it off) flinch - or, at the end of a string, go flying. */
    knock(h) {
      const b = this.body;
      if (this.armored(h)) {
        b.vx += h.dir * Math.min(40, h.kb * 0.15);
        return;
      }
      if (this.wakeArmor > 0) {
        // just back up: it takes the hit, but it isn't going back down
        b.vx += h.dir * Math.min(40, h.kb * 0.15);
        this.play.vfx.sparks(this.x, this.y - Math.min(this.height, 40) * 0.6, -h.dir, 4, ['#ffffff', '#e8e2f2', '#a8a0c0']);
        return;
      }
      if (h.knockback && this.state !== 'down' && this.state !== 'getUp' && this.state !== 'rise') {
        this.knockAway(h);
        return;
      }
      // hits in the middle of an m1 string barely move it (so the string stays together); the rest knock it back
      b.vx = h.dir * Math.min(160, h.kb * (h.combo ? 0.3 : 0.75));
      if (this.state === 'down' || this.state === 'getUp' || this.state === 'rise') return; // on the floor or getting up: hits land, but don't keep it there
      this.facing = -h.dir;
      this.hurtTime = h.heavy || h.crit ? 0.42 : 0.24;
      this.setState('hurt');
      this.onHurt(h);
    }

    armored() {
      return false;
    }

    /**
     * Knocked back (the last hit of a string, the mage's beam): a hop back, out of reach, landing on its feet with a
     * skid - and then, for a moment, nothing staggers it (its wake-up armor: hits land, but it gets its turn). So no
     * string can just go round and round on one.
     */
    knockAway(h) {
      const b = this.body, k = h.knockback, v = this.play.vfx;
      this.air = true;
      b.vx = h.dir * k.x;
      b.vy = -k.up * (this.kind === 'crab' ? 0.4 : this.launchScale || 1); // (under the water a crab only lifts a little)
      b.onGround = false;
      this.float = 0;
      this.held = 0;
      this.spiked = false;
      this.knocked = true; // (it lands on its feet: see touchDown)
      this.facing = -h.dir;
      this.setState('air');
      this.onHurt(h);
      v.dust(this.x, this.y, 6, { spread: 8, up: 16 });
      v.windV(this.x - h.dir * 4, this.y - 14, h.dir, { n: 4, color: '#c9c4d6', speed: 260, len: 12, spread: 8 });
    }

    onHurt() {}

    burnHit(amount) {
      if (this.dead) return;
      this.hp = Math.max(0, this.hp - amount);
      this.flash = 0.04;
      this.hpShow = 3;
      this.play.vfx.number(this.x, this.y - this.height + 4, amount, false).color = '#ffb04a';
      if (this.hp <= 0) this.die({ dir: this.facing > 0 ? -1 : 1, burn: true });
    }

    hang(seconds) {
      this.body.vy = Math.min(this.body.vy, 0);
      this.float = Math.max(this.float, seconds);
    }

    /** An arrow that stuck in it falls to the floor (so you get it back). */
    stick(point, dir) {
      this.play.dropArrow(point.x - dir * 2, point.y, dir);
    }

    launch(speed, dir) {
      const b = this.body;
      this.air = true;
      b.vy = -speed;
      b.vx = dir * 8;
      b.onGround = false;
      this.float = 0;
      this.held = 0;
      this.spiked = false;
      this.downed = false;
      this.setState('air');
      const v = this.play.vfx;
      v.dust(this.x, this.y, 8, { spread: 10, up: 26 });
      v.windV(this.x, this.y - 10, -1, { n: 5, color: '#c9c4d6', speed: 300, len: 14, spread: 9 });
      this.game.audio.play(this.launchSound);
    }

    alert(silent) {
      if (this.alerted) return;
      this.alerted = true;
      this.onAlert(silent);
    }

    onAlert() {}

    die(h) {
      this.dead = true;
      this.hp = 0;
      this.deadTime = 0;
      this.status.clear();
      this.play.onEnemyKilled(this);
      if (!this.air) this.onDie(h);
      else this.setState('air');
    }

    onDie() {}

    // --- moving ---------------------------------------------------------------------------

    physics(dt) {
      const b = this.body, L = this.play.level;
      if (this.air && this.held > 0) {
        this.held -= dt;
        b.vy = 0;
        b.vx *= Math.max(0, 1 - dt * 10);
      } else if (this.air) {
        this.float = Math.max(0, this.float - dt);
        b.vy = Math.min(AIR.maxFall, b.vy + (this.float > 0 ? AIR.float : AIR.gravity) * dt);
        b.vx *= Math.max(0, 1 - dt * 1.5);
      } else {
        b.vy = Math.min(600, b.vy + 1400 * dt);
      }
      if (b.vy > 0) this.fallSpeed = b.vy;
      const before = b.onGround;
      move(b, L, dt);
      if (this.air && b.onGround) this.touchDown();
      else if (!this.air && !before && b.onGround && this.fallSpeed > 200) this.play.vfx.dust(this.x, this.y, 4, { spread: 6, up: 14 });
      // never past the section's walls
      const s = this.section;
      b.x = clamp(b.x, s.x0 + 4, s.x1 - 4);
    }

    touchDown() {
      const v = this.play.vfx, b = this.body;
      if (this.spiked) {
        // slammed into the floor: a quake and a bounce, and it stays down after
        this.spiked = false;
        this.downed = true;
        v.quake(this.x, this.y, { r: 52 });
        v.flash('#ffffff', 0.1, 0.06);
        this.game.camera.shake(0.45);
        this.play.hitstop = Math.max(this.play.hitstop, 0.08);
        this.game.audio.play('groundSlam');
        b.vy = -AIR.bounce;
        b.onGround = false;
        this.flash = 0.09;
        this.shake = 0.22;
        return;
      }
      this.air = false;
      const knocked = this.knocked;
      this.knocked = false;
      b.vx *= knocked ? 0.6 : 0.3; // (knocked back: it skids on a bit)
      const hard = this.fallSpeed > 300;
      v.dust(this.x, this.y, hard || knocked ? 8 : 5, { spread: 10, up: 18 });
      this.game.audio.play(this.landSound, { hard });
      this.game.camera.shake(hard ? 0.14 : 0.06);
      if (this.dead) this.onDie({ dir: b.vx >= 0 ? 1 : -1 });
      else if (knocked) {
        // knocked back, and landed on its feet: and it's its turn now (nothing staggers it for a moment)
        this.setState('land');
        this.wakeArmor = WAKE_ARMOR;
      } else if (this.downed || hard) this.setState('down');
      else this.setState('land');
      this.downed = false;
    }

    /** Walk / roll toward x at speed, inside its bounds. Returns how far it still is. */
    stepToward(x, speed, dt) {
      const B = this.bounds();
      const tx = clamp(x, B.x0, B.x1);
      const d = tx - this.x;
      this.body.vx = Math.abs(d) < 2 ? 0 : Math.sign(d) * speed;
      // up against something low (a crate): hop over it
      const b = this.body;
      if (b.vx && b.wall === Math.sign(b.vx) && b.onGround && this.hopCd <= 0) {
        b.vy = -340;
        b.onGround = false;
        this.hopCd = 0.7;
        this.play.vfx.dust(this.x, this.y, 5, { spread: 6, up: 16 });
        this.game.audio.play(this.hopSound);
      }
      return Math.abs(d);
    }

    brake(dt, rate = 900) {
      this.body.vx = approach(this.body.vx, 0, rate * dt);
    }

    // --- the loop -------------------------------------------------------------------------

    update(dt) {
      if (this.gone) return false;
      this.stateTime += dt;
      this.flash = Math.max(0, this.flash - dt);
      this.shake = Math.max(0, this.shake - dt);
      this.hpShow = Math.max(0, this.hpShow - dt);
      this.hopCd = Math.max(0, (this.hopCd || 0) - dt);
      this.wakeArmor = Math.max(0, (this.wakeArmor || 0) - dt);
      const k = this.hp / this.maxHp;
      this.hpTrail = this.hpTrail > k ? approach(this.hpTrail, k, dt * 0.7) : k;
      if (this.bark && (this.bark.time += dt) > this.bark.life) this.bark = null;
      this.status.update(dt);
      this.physics(dt);
      if (this.dead) {
        this.deadTime += dt;
        this.updateDead(dt);
        return !this.gone;
      }
      if (this.air) {
        this.updateAir(dt);
        return true;
      }
      if (this.status.disabled) {
        this.brake(dt);
        this.updateDazed(dt);
        return true;
      }
      this.think(dt * this.status.pace);
      return true;
    }

    updateAir() {}
    updateDazed() {}
    updateDead() {}

    /** Drawn after the lighting: the status effects, a bark bubble, the health bar. */
    renderGlow(ctx, ox, oy) {
      if (!this.dead) this.status.renderGlow(ctx, ox, oy);
    }

    renderBar(ctx, ox, oy) {
      if (this.dead || (this.hp >= this.maxHp && this.hpShow <= 0)) return;
      const w = 20, x = Math.round(this.x + ox - w / 2), y = Math.round(this.y - this.height - 9 + oy);
      ctx.fillStyle = '#1b1420';
      ctx.fillRect(x - 1, y - 1, w + 2, 4);
      ctx.fillStyle = '#3a2a30';
      ctx.fillRect(x, y, w, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x, y, Math.round(w * this.hpTrail), 2);
      ctx.fillStyle = this.hp / this.maxHp < 0.3 ? '#ff6a3a' : '#e2483c';
      ctx.fillRect(x, y, Math.round(w * (this.hp / this.maxHp)), 2);
      ctx.fillStyle = '#ff9a8a';
      ctx.fillRect(x, y, Math.round(w * (this.hp / this.maxHp)), 1);
    }

    renderBark(ctx, ox, oy) {
      if (!this.bark || this.gone) return;
      const font = NT.Fonts.small;
      const pop = Math.min(1, this.bark.time * 10);
      const text = this.bark.text;
      const w = font.measure(text) + 8;
      if (this.x + ox < -w / 2 || this.x + ox > NT.Config.width + w / 2) return; // (whoever said it is off screen)
      const x = Math.round(this.x + ox - w / 2);
      const y = Math.round(this.y - this.height - 26 + oy + (1 - pop) * 4);
      ctx.fillStyle = '#1b1420';
      ctx.fillRect(x - 1, y - 1, w + 2, 13);
      ctx.fillStyle = '#f4ecd8';
      ctx.fillRect(x, y, w, 11);
      const tx = clamp(Math.round(this.x + ox), x + 3, x + w - 4);
      ctx.fillStyle = '#1b1420';
      ctx.fillRect(tx - 1, y + 11, 3, 2);
      ctx.fillRect(tx, y + 13, 1, 1);
      font.draw(ctx, text, x + 4, y + 2, { color: '#1b1420' });
    }
  }

  // --- guards ---------------------------------------------------------------------------------

  // xp: what taking one down is worth (nothing else gives any)
  const GUARD = { hp: 70, xp: 60, walk: 30, run: 74, range: 160, close: 64, bashRange: 28, aimTime: 0.62, lockAt: 0.42, burst: 2, burstGap: 0.13, mag: 3 };

  class Guard extends Enemy {
    constructor(play, o) {
      super(play, o, { w: 10, h: 30, hp: GUARD.hp, xp: GUARD.xp });
      this.kind = 'guard';
      this.variant = o.variant || 0;
      this.rig = guardRig(this.variant);
      this.voice = [92, 76, 108][this.variant % 3];
      this.launchSound = 'guardLaunch';
      this.hopSound = 'jump';
      this.landSound = 'bodyLand';
      this.anim = 'idle';
      this.animTick = rand(0, 30);
      this.animRate = 1;
      this.ammo = GUARD.mag;
      this.aimAngle = 0;
      this.aimAnim = 'aim';
      this.shots = 0;
      this.patrolDir = this.facing;
      this.wait = rand(0.5, 1.5);
      this.setState(this.patrol ? 'patrol' : 'idle');
    }

    setAnim(name, rate = 1, restart = false) {
      if (name !== this.anim || restart) {
        this.anim = name;
        this.animTick = 0;
      }
      this.animRate = rate;
    }

    frame() {
      const a = this.rig.anim(this.anim);
      return this.rig.frame(this.anim, a.indexAt(this.animTick), this.facing);
    }

    animDone() {
      return this.animTick >= this.rig.anim(this.anim).ticks;
    }

    update(dt) {
      const alive = super.update(dt);
      this.animTick += dt * 60 * this.animRate * (this.status.pace || 1);
      return alive;
    }

    onAlert(silent) {
      if (this.dead) return;
      if (!silent) {
        this.setState('alert');
        this.setAnim('alert', 1, true);
        this.faceTarget();
        this.game.audio.play('guardAlert');
        this.play.vfx.label(this.x, this.y - 44, '!', '#ff6a5a', true);
      }
      this.say(BARKS.guardAlert);
    }

    onHurt() {
      this.setAnim('hurt', 1, true);
      this.game.audio.play('guardHurt', { pitch: this.voice / 92 });
      if (Math.random() < 0.18) this.say(BARKS.guardHurt);
    }

    onDie() {
      this.setState('dying');
      this.setAnim('ko', 1.2, true);
      this.say(BARKS.guardDie, 0.5);
      this.game.audio.play('guardDown', { pitch: this.voice / 92 });
      // the rifle goes flying
      this.play.breakout.debris(NT.EnemyArt.rifle(), this.x + this.facing * 6, this.y - 18, -this.facing * rand(40, 90), -rand(90, 150), rand(-6, 6));
    }

    updateAir() {
      this.setAnim('air');
    }

    updateDazed() {
      this.setAnim('dazed');
    }

    updateDead(dt) {
      if (this.air) {
        this.setAnim('air');
        return;
      }
      this.brake(dt, 500);
      // lie there a moment, then blink out with a puff
      if (this.deadTime > 2.2 && !this.gone) {
        this.gone = true;
        this.play.vfx.dust(this.x, this.y, 10, { spread: 12, up: 16 });
        this.play.vfx.twinkle(this.x, this.y - 6, 6, ['#ffffff', '#c9c4d6'], 10);
        this.game.audio.play('vanish');
      }
    }

    /** The muzzle, in the world, for an aim pose (worked out from the pose's hand and rifle angle). */
    muzzle(animName) {
      const spec = this.rig.spec(animName, 1);
      const b = this.rig.build;
      const a = (spec.w.a * Math.PI) / 180;
      // the hand, from the feet (the body offset and lean move it too)
      const hx = spec.af[2] + spec.b[0] + spec.b[2], hy = b.shoulderY + spec.af[3] + spec.b[1] - b.groundY - 1;
      const mx = hx + 1 + 13 * Math.cos(a) + 2 * Math.sin(a), my = hy + 13 * Math.sin(a) - 2 * Math.cos(a);
      return { x: this.x + this.facing * mx, y: this.y + my };
    }

    think(dt) {
      const p = this.play.player, v = this.play.vfx;
      const dx = p.x - this.x, dist = Math.abs(dx);
      const B = this.bounds();
      this.cool -= dt;
      switch (this.state) {
        case 'idle':
          this.brake(dt);
          this.setAnim('idle');
          if (this.notices() || this.play.breakout.alarmFor(this)) this.alert();
          break;
        case 'patrol': {
          this.setAnim(this.body.vx ? 'walk' : 'idle', 0.9);
          if (this.wait > 0) {
            this.wait -= dt;
            this.brake(dt);
          } else {
            const goal = this.patrolDir > 0 ? this.patrol[1] : this.patrol[0];
            this.facing = this.patrolDir;
            if (this.stepToward(goal, GUARD.walk, dt) < 3) {
              this.patrolDir *= -1;
              this.wait = rand(1, 2.2);
            }
          }
          if (this.notices() || this.play.breakout.alarmFor(this)) this.alert();
          break;
        }
        case 'alert':
          this.brake(dt);
          if (this.stateTime > 0.5) this.setState('engage');
          break;
        case 'land':
          this.brake(dt);
          this.setAnim('land');
          if (this.stateTime > 0.18) this.setState('engage');
          break;
        case 'hurt':
          this.brake(dt, 600);
          if (this.stateTime > this.hurtTime) this.setState('engage');
          break;
        case 'down':
          this.brake(dt, 500);
          this.setAnim('lie');
          if (this.stateTime > 0.7) {
            this.setState('getUp');
            this.setAnim('rise', 2.2, true);
          }
          break;
        case 'getUp':
          this.brake(dt, 500);
          if (this.anim === 'rise' && this.animDone()) this.setAnim('standUp', 3.2, true);
          else if (this.anim === 'standUp' && this.animDone()) this.setState('engage');
          break;
        case 'engage': {
          // (nothing to do while you're down, or once you've gone well out of its area)
          if (!p.control || p.state === 'ko' || p.x < this.section.x0 - 150 || p.x > this.section.x1 + 30) {
            this.brake(dt);
            this.setAnim('idle');
            break;
          }
          this.faceTarget();
          const level = Math.abs(p.y - this.y) < 26;
          if (dist < GUARD.bashRange && level && this.cool < 0.4) {
            this.setState('bashWind');
            this.setAnim('bashWind', 1, true);
            this.game.audio.play('rifleBashWind');
            break;
          }
          // too far, or a crate in the way of the shot: close in (hopping over it)
          const m = this.muzzle('aim');
          const covered = this.play.lineBlocked(m.x, m.y, p.x, p.y - 16);
          if ((dist > GUARD.range || (covered && dist > GUARD.bashRange)) && !this.perch) {
            this.stepToward(p.x - Math.sign(dx) * (covered ? 20 : GUARD.range - 30), GUARD.run, dt);
            this.setAnim('run', 1.1);
            break;
          }
          if (dist < GUARD.close && !this.perch && this.cool > 0) {
            // back off a little (still facing you), if there's room
            const away = this.x - Math.sign(dx) * 40;
            if (away > B.x0 + 4 && away < B.x1 - 4) {
              this.stepToward(away, GUARD.walk * 1.4, dt);
              this.setAnim('walk', -1.1);
              break;
            }
          }
          this.brake(dt);
          this.setAnim('idle');
          if (this.cool <= 0) {
            if (this.ammo <= 0) {
              this.setState('reload');
              this.setAnim('reload', 1, true);
              this.say(BARKS.guardReload, 0.5);
              this.game.audio.play('reload');
            } else {
              this.setState('aim');
              this.locked = false;
              this.trackAim(p);
              this.setAnim(this.aimAnim, 1, true);
              this.game.audio.play('aimRaise');
            }
          }
          break;
        }
        case 'aim':
          this.brake(dt);
          if (this.stateTime < GUARD.lockAt) {
            this.faceTarget();
            this.trackAim(p);
            this.setAnim(this.aimAnim);
          } else if (!this.locked) {
            this.locked = true;
            this.game.audio.play('laserLock');
          }
          if (this.stateTime >= GUARD.aimTime) {
            this.setState('fire');
            this.shots = 0;
          }
          break;
        case 'fire':
          this.brake(dt);
          while (this.shots < GUARD.burst && this.stateTime >= this.shots * GUARD.burstGap) this.shoot();
          if (this.stateTime > GUARD.burst * GUARD.burstGap + 0.3) {
            this.ammo--;
            this.cool = rand(0.9, 1.5);
            this.setState('engage');
          }
          break;
        case 'reload':
          this.brake(dt);
          if (this.animDone()) {
            this.ammo = GUARD.mag;
            this.cool = 0.25;
            this.setState('engage');
          }
          break;
        case 'bashWind':
          this.brake(dt);
          if (this.stateTime > 0.34) {
            this.setState('bash');
            this.setAnim('bash', 1, true);
            this.body.vx = this.facing * 90;
            this.game.audio.play('rifleBash');
          }
          break;
        case 'bash': {
          this.brake(dt, 500);
          if (!this.hitDone && this.stateTime < 0.12) {
            const box = { x: this.facing > 0 ? this.x + 2 : this.x - 26, y: this.y - 26, w: 24, h: 16 };
            if (overlaps(box, p.hurtbox())) {
              this.hitDone = true;
              const r = p.takeHit({ amount: 9, dir: this.facing, kb: 170, by: this });
              if (r === 'hurt' || r === 'block') v.impact(p.x - this.facing * 2, p.y - 20, this.facing, { size: 6, lines: 6, sparks: 5 });
              if (r === 'parry') {
                this.hurtTime = 1;
                this.setState('hurt');
                this.setAnim('hurt', 0.6, true);
                this.status.apply({ stun: 0.9 });
                return;
              }
            }
          }
          if (this.animDone()) {
            this.cool = 0.7;
            this.setState('engage');
          }
          break;
        }
        default:
          this.setState('engage');
      }
    }

    /** Point at the player's chest (within what a rifle at the shoulder can do) and pick the pose. */
    trackAim(p) {
      const m = this.muzzle('aim');
      const dy = p.y - 16 - m.y, dx = Math.max(16, Math.abs(p.x - m.x));
      this.aimAngle = clamp(Math.atan2(dy, dx), -0.5, 0.42);
      this.aimAnim = this.aimAngle < -0.16 ? 'aimUp' : this.aimAngle > 0.14 ? 'aimDown' : 'aim';
    }

    shoot() {
      this.shots++;
      const v = this.play.vfx;
      const m = this.muzzle(this.aimAnim);
      const ang = this.facing > 0 ? this.aimAngle : Math.PI - this.aimAngle;
      this.play.spawnBullet(this, m.x, m.y, ang + rand(-0.03, 0.03));
      this.setAnim(this.aimAnim === 'aim' ? 'fire' : this.aimAnim === 'aimUp' ? 'fireUp' : 'fireDown', 1, true);
      // flash, smoke, a brass casing spinning out
      v.add(new NT.VFX.FramesType(NT.VFX.star(5, ['#ffffff', '#ffe27a', '#1b1420']), m.x + this.facing * 2, m.y, { fps: 40 }));
      v.burst(m.x + this.facing * 2, m.y, 5, 6, '#fff0a0', 0.06, 0.5, this.facing > 0 ? ang : ang);
      v.particles.spawn({ x: m.x, y: m.y, vx: this.facing * 20, vy: -15, drag: 2, life: 0.4, colors: ['#c9c4d6', '#8a8698', '#5a5668'], size: 2, layer: 0 });
      v.particles.spawn({ x: this.x + this.facing * 4, y: this.y - 20, vx: -this.facing * rand(30, 60), vy: -rand(70, 110), ay: 520, life: 0.8, color: '#e4b43c', w: 2, h: 1, floor: this.y - 1, bounce: 0.35, layer: 0 });
      this.muzzleGlow = 0.06;
      this.body.vx = -this.facing * 22;
      this.game.audio.play('rifleShot', { pitch: rand(0.95, 1.05) });
      this.game.camera.shake(0.05);
    }

    render(ctx, ox, oy) {
      const f = this.frame();
      if (!f.canvas) return;
      if (this.gone) return;
      if (this.dead && this.deadTime > 1.6 && Math.floor(this.deadTime * 16) % 2) return; // blinking out
      const jitter = this.shake > 0 ? Math.round(Math.sin(this.shake * 120)) : 0;
      this.rig.drawFrame(ctx, f, this.x + ox + jitter, this.y + oy);
      this.drawPos = { f, x: this.x + ox + jitter, y: this.y + oy };
    }

    renderGlow(ctx, ox, oy) {
      super.renderGlow(ctx, ox, oy);
      if (this.flash > 0 && this.drawPos) this.rig.drawFrame(ctx, this.rig.silhouette(this.drawPos.f, '#ffffff'), this.drawPos.x, this.drawPos.y);
      // the laser sight: a dotted red line while it aims; it blinks white once it's locked
      if (this.state === 'aim' && !this.dead) {
        const m = this.muzzle(this.aimAnim);
        const ang = this.facing > 0 ? this.aimAngle : Math.PI - this.aimAngle;
        const end = this.play.rayEnd(m.x, m.y, ang, 280);
        const n = Math.round(end.d);
        const blink = this.locked && Math.floor(this.stateTime * 30) % 2;
        ctx.fillStyle = blink ? '#ffffff' : '#ff3a2a';
        for (let i = 2; i < n; i += this.locked ? 1 : 2) ctx.fillRect(Math.round(m.x + ox + Math.cos(ang) * i), Math.round(m.y + oy + Math.sin(ang) * i), 1, 1);
        ctx.fillStyle = blink ? '#ffffff' : '#ff6a5a';
        ctx.fillRect(Math.round(end.x + ox) - 1, Math.round(end.y + oy) - 1, 3, 3);
      }
    }
  }

  // --- robots ---------------------------------------------------------------------------------

  const BOT = { hp: 120, xp: 90, roll: 52, patrol: 28, reach: 36, windup: 0.46, charge: 270, chargeDist: 210 };

  class Robot extends Enemy {
    constructor(play, o) {
      super(play, o, { w: 20, h: 36, hp: BOT.hp, xp: BOT.xp });
      this.kind = 'robot';
      this.launchScale = 0.85;
      this.voice = 260;
      this.voiceSound = 'robotVoice';
      this.launchSound = 'robotLaunch';
      this.hopSound = 'robotHop';
      this.landSound = 'robotLand';
      this.docked = !!o.dock;
      this.look = 0;
      this.tread = 0;
      this.rolled = 0;
      this.chargeCd = rand(2, 3.5);
      this.patrolDir = this.facing;
      this.wait = rand(0.4, 1.2);
      this.setState(this.docked ? 'dormant' : this.patrol ? 'patrol' : 'idle');
    }

    /** Armored: light hits don't stop it once it's committed to an attack. */
    armored(h) {
      if (h.heavy || h.crit || h.launch) return false;
      if (/windup|strike|rev|charge/.test(this.state)) {
        this.play.vfx.sparks(this.x, this.y - 20, -h.dir, 5, ['#ffffff', '#ffe27a', '#ff9a3a']);
        this.game.audio.play('robotClank');
        return true;
      }
      return false;
    }

    onAlert(silent) {
      if (this.dead) return;
      if (this.state === 'dormant') {
        this.setState('wake');
        this.game.audio.play('robotBoot');
        return;
      }
      if (!silent) {
        this.setState('alert');
        this.game.audio.play('robotAlert');
        this.play.vfx.label(this.x, this.y - 48, '!', '#ff6a5a', true);
      }
      this.say(BARKS.robotAlert, 0.7);
    }

    onHurt() {
      this.game.audio.play('robotHurt');
    }

    onDie() {
      this.setState('dying');
      this.say(BARKS.robotDie, 0.6);
      this.game.audio.play('robotDying');
    }

    updateDead(dt) {
      if (this.air) return;
      this.brake(dt, 600);
      const v = this.play.vfx;
      if (Math.random() < dt * 30) v.sparks(this.x + rand(-8, 8), this.y - rand(8, 30), pick([-1, 1]), 3, ['#ffffff', '#fff27a', '#ff9a3a']);
      if (Math.random() < dt * 12) v.particles.spawn({ x: this.x + rand(-6, 6), y: this.y - 30, vx: rand(-8, 8), vy: -rand(20, 40), drag: 0.8, life: 0.9, colors: ['#5a5668', '#3a3848', '#2a2833'], size: 2, layer: 0 });
      if (this.deadTime > 0.62 && !this.gone) this.explode();
    }

    explode() {
      this.gone = true;
      const v = this.play.vfx, x = this.x, y = this.y - 18;
      v.add(new NT.VFX.FramesType(NT.VFX.star(14, ['#ffffff', '#ffe27a', '#1b1420']), x, y, { fps: 22 }));
      v.ring(x, y, 4, 34, 4, 0.32, '#ff9a3a');
      v.ring(x, y, 2, 22, 2, 0.24, '#ffffff');
      v.burst(x, y, 16, 16, '#ffe27a', 0.24);
      v.flash('#ffe8c0', 0.2, 0.1);
      v.quake(this.x, this.y, { r: 36, color: '#ff9a3a' });
      for (let i = 0; i < 16; i++) {
        v.particles.spawn({ x: x + rand(-6, 6), y: y + rand(-8, 8), vx: rand(-140, 140), vy: -rand(80, 240), ay: 600, drag: 0.4, life: rand(0.6, 1.2), colors: ['#8a90a0', '#5d6474', '#3a3f4c'], size: rand(1, 3) | 0 || 1, floor: this.y - 1, bounce: 0.3, layer: 0 });
      }
      for (let i = 0; i < 10; i++) v.particles.spawn({ x: x + rand(-10, 10), y: y + rand(-10, 6), vx: rand(-20, 20), vy: -rand(10, 40), drag: 1, life: rand(0.8, 1.5), colors: ['#3a3848', '#2a2833', '#1b1a22'], size: 3, layer: 1 });
      const parts = NT.EnemyArt.parts();
      const B = this.play.breakout;
      B.debris(parts.head, x, y - 10, rand(-60, 60), -rand(180, 240), rand(-12, 12));
      B.debris(parts.arm, x + 4, y, rand(40, 100) * (Math.random() < 0.5 ? -1 : 1), -rand(120, 180), rand(-14, 14));
      B.debris(parts.tread, x, this.y - 6, rand(-30, 30), -rand(40, 80), 0);
      this.game.camera.shake(0.4);
      this.play.hitstop = Math.max(this.play.hitstop, 0.05);
      this.game.audio.play('robotExplode');
    }

    think(dt) {
      const p = this.play.player, v = this.play.vfx;
      const dx = p.x - this.x, dist = Math.abs(dx);
      this.chargeCd -= dt;
      const roll = (speed) => {
        this.rolled += Math.abs(this.body.vx) * dt;
        this.tread = Math.floor(this.rolled / 3) % 3;
        return speed;
      };
      switch (this.state) {
        case 'dormant':
          this.brake(dt);
          if (this.notices(170) || this.play.breakout.alarmFor(this, 170)) this.alert();
          break;
        case 'wake':
          this.brake(dt);
          if (this.stateTime > 0.25 && this.stateTime - dt <= 0.25) v.sparks(this.x, this.y - 30, this.facing, 6, ['#ffffff', '#fff27a', '#ffb04a']);
          if (this.stateTime > 0.95) {
            this.docked = false;
            this.setState('alert');
            this.game.audio.play('robotAlert');
            this.say(BARKS.robotAlert, 0.8);
            this.play.vfx.label(this.x, this.y - 48, '!', '#ff6a5a', true);
          }
          break;
        case 'idle':
          this.brake(dt);
          if (this.notices() || this.play.breakout.alarmFor(this)) this.alert();
          break;
        case 'patrol': {
          if (this.wait > 0) {
            this.wait -= dt;
            this.brake(dt);
          } else {
            const goal = this.patrolDir > 0 ? this.patrol[1] : this.patrol[0];
            this.facing = this.patrolDir;
            if (this.stepToward(goal, roll(BOT.patrol), dt) < 3) {
              this.patrolDir *= -1;
              this.wait = rand(0.8, 1.6);
            }
          }
          this.look = Math.round(1 + Math.sin(this.stateTime * 2.2));
          if (this.notices() || this.play.breakout.alarmFor(this)) this.alert();
          break;
        }
        case 'alert':
          this.brake(dt);
          this.faceTarget();
          if (this.stateTime > 0.45) this.setState('engage');
          break;
        case 'land':
          this.brake(dt);
          if (this.stateTime > 0.25) this.setState('engage');
          break;
        case 'hurt':
          this.brake(dt, 600);
          if (this.stateTime > this.hurtTime) this.setState('engage');
          break;
        case 'down':
          this.brake(dt, 500);
          if (this.stateTime > 0.8) {
            this.setState('engage');
            this.game.audio.play('robotBoot', { quick: true });
          }
          break;
        case 'engage':
          if (!p.control || p.state === 'ko' || p.x < this.section.x0 - 60 || p.x > this.section.x1 + 30) {
            this.brake(dt);
            break;
          }
          this.faceTarget();
          this.look = 2;
          if (dist < BOT.reach && Math.abs(p.y - this.y) < 30) {
            this.setState('windup');
            this.game.audio.play('robotWindup');
            this.play.vfx.label(this.x, this.y - 48, '!', '#ff6a5a', true);
            break;
          }
          if (dist > 90 && dist < 240 && this.chargeCd <= 0 && Math.abs(p.y - this.y) < 20) {
            this.setState('rev');
            this.game.audio.play('robotRev');
            break;
          }
          this.stepToward(p.x - Math.sign(dx) * 26, roll(BOT.roll), dt);
          break;
        case 'windup':
          this.brake(dt);
          if (this.stateTime >= BOT.windup) {
            this.setState('strike');
            this.body.vx = this.facing * 150;
            this.game.audio.play('robotStrike');
          }
          break;
        case 'strike': {
          this.brake(dt, 700);
          roll(0);
          if (!this.hitDone && this.stateTime < 0.16) {
            const box = { x: this.facing > 0 ? this.x + 4 : this.x - 30, y: this.y - 32, w: 26, h: 18 };
            const tip = { x: this.x + this.facing * 26, y: this.y - 23 };
            if (Math.random() < 0.7) v.sparks(tip.x, tip.y, this.facing, 2, ['#ffffff', '#fff27a', '#9fd8ff']);
            if (overlaps(box, p.hurtbox())) {
              this.hitDone = true;
              const r = p.takeHit({ amount: 12, dir: this.facing, kb: 170, by: this });
              if (r === 'hurt' || r === 'block') {
                v.impact(tip.x, tip.y, this.facing, { size: 7, lines: 7, lineColor: '#fff6a0', sparks: 8, sparkColors: ['#ffffff', '#fff27a', '#9fd8ff'] });
                this.game.audio.play('robotZap');
              }
              if (r === 'parry') {
                this.hurtTime = 1.1;
                this.setState('hurt');
                this.status.apply({ stun: 1 });
                return;
              }
            }
          }
          if (this.stateTime > 0.26) this.setState('recover');
          break;
        }
        case 'recover':
          this.brake(dt);
          if (this.stateTime > 0.55) this.setState('engage');
          break;
        case 'rev':
          this.brake(dt);
          this.faceTarget();
          this.tread = Math.floor(this.stateTime * 30) % 3;
          if (Math.random() < 0.6) v.particles.spawn({ x: this.x - this.facing * 12, y: this.y - 2, vx: -this.facing * rand(40, 120), vy: -rand(10, 50), ay: 300, life: 0.3, colors: ['#ffffff', '#ffe27a', '#ff9a3a'], size: 1, layer: 1 });
          if (Math.random() < 0.3) v.dust(this.x - this.facing * 10, this.y, 1, { spread: 3, up: 10 });
          if (this.stateTime > 0.72) {
            this.setState('charge');
            this.chargeFrom = this.x;
            this.game.audio.play('robotCharge');
          }
          break;
        case 'charge': {
          this.body.vx = this.facing * BOT.charge;
          roll(0);
          if (Math.random() < 0.5) {
            const f = this.currentFrame();
            if (!f.red) f.red = { canvas: NT.Sprite.silhouette(f.canvas, '#ff5a4a'), ax: f.ax, ay: f.ay };
            v.afterimage(f.red, this.x, this.y, 0.16, 0.4);
          }
          if (Math.random() < 0.6) v.dust(this.x - this.facing * 10, this.y, 1, { spread: 3, up: 12 });
          const box = { x: this.x - 12 + this.facing * 4, y: this.y - 34, w: 24, h: 32 };
          if (!this.hitDone && overlaps(box, p.hurtbox())) {
            this.hitDone = true;
            const r = p.takeHit({ amount: 14, dir: this.facing, kb: 240, by: this });
            if (r === 'hurt' || r === 'block') {
              v.impact(p.x - this.facing * 4, p.y - 18, this.facing, { size: 9, lines: 9, heavy: true, sparks: 10 });
              this.game.camera.shake(0.3);
              this.game.audio.play('robotSlam');
            }
            if (r !== 'miss') {
              this.setState(r === 'parry' ? 'hurt' : 'skid');
              if (r === 'parry') {
                this.hurtTime = 1.1;
                this.status.apply({ stun: 1 });
              }
              this.chargeCd = rand(3.5, 5);
              break;
            }
          }
          const B = this.bounds();
          if (Math.abs(this.x - this.chargeFrom) > BOT.chargeDist || this.body.wall || this.x <= B.x0 + 1 || this.x >= B.x1 - 1) {
            this.setState('skid');
            this.chargeCd = rand(3.5, 5);
            this.game.audio.play('robotSkid');
          }
          break;
        }
        case 'skid':
          this.brake(dt, 800);
          roll(0);
          if (Math.random() < 0.8) v.particles.spawn({ x: this.x + this.facing * 8, y: this.y - 1, vx: this.facing * rand(30, 90), vy: -rand(20, 70), ay: 400, life: 0.3, colors: ['#ffffff', '#ffe27a', '#ff9a3a'], size: 1, layer: 1 });
          if (this.stateTime > 0.38) this.setState('recover');
          break;
        default:
          this.setState('engage');
      }
    }

    /** What it looks like right now. */
    pose() {
      const s = this.state;
      const t = this.stateTime;
      const p = { pose: 'rest', lean: 0, eye: this.alerted ? 'red' : 'scan', look: this.look, tread: this.tread, cracked: this.hp < this.maxHp * 0.5 };
      if (this.dead) {
        p.pose = 'hurt';
        p.lean = -1;
        p.eye = Math.floor(this.deadTime * 20) % 3 ? 'off' : 'hit';
        return p;
      }
      if (this.air) return Object.assign(p, { pose: 'hurt', lean: -2, eye: 'hit' });
      if (this.status.disabled) return Object.assign(p, { pose: 'hurt', lean: -1, eye: Math.floor(t * 8) % 2 ? 'off' : 'scan' });
      switch (s) {
        case 'dormant': return Object.assign(p, { pose: 'dormant', eye: 'off', look: 0 });
        case 'wake': return Object.assign(p, { pose: t < 0.5 ? 'dormant' : 'rest', eye: t < 0.6 ? (Math.floor(t * 16) % 3 ? 'off' : 'scan') : 'red', look: Math.min(2, Math.floor(t * 4)) });
        case 'windup': return Object.assign(p, { pose: 'windup', lean: -1, eye: 'red', look: 2 });
        case 'strike': return Object.assign(p, { pose: 'strike', lean: 2, eye: 'red', look: 2 });
        case 'rev': return Object.assign(p, { pose: 'rev', lean: 2, eye: Math.floor(t * 12) % 2 ? 'red' : 'hit', look: 2 });
        case 'charge': return Object.assign(p, { pose: 'rev', lean: 3, eye: 'red', look: 2 });
        case 'skid': return Object.assign(p, { pose: 'rev', lean: -1, eye: 'red', look: 2 });
        case 'hurt': case 'down': return Object.assign(p, { pose: 'hurt', lean: -2, eye: 'hit' });
        case 'land': return Object.assign(p, { lean: -1 });
        default:
          if (this.body.vx && s !== 'patrol') p.lean = 1;
          return p;
      }
    }

    currentFrame() {
      return NT.EnemyArt.bot(this.pose(), this.facing);
    }

    render(ctx, ox, oy) {
      if (this.gone) return;
      const f = this.currentFrame();
      const shake = this.dead ? Math.round(Math.sin(this.deadTime * 90) * 1.4) : this.shake > 0 ? Math.round(Math.sin(this.shake * 120)) : 0;
      const bob = this.state === 'dormant' || this.dead ? 0 : Math.round(Math.sin(this.stateTime * 6) * 0.4);
      const x = Math.round(this.x + ox - f.ax + shake), y = Math.round(this.y + oy - f.ay - 1 + bob);
      ctx.drawImage(f.canvas, x, y);
      this.drawPos = { f, x, y };
    }

    renderGlow(ctx, ox, oy) {
      super.renderGlow(ctx, ox, oy);
      if (this.flash > 0 && this.drawPos) ctx.drawImage(this.drawPos.f.white, this.drawPos.x, this.drawPos.y);
      // the clamp crackles while it winds up
      if (this.state === 'windup' && !this.dead && Math.floor(this.stateTime * 24) % 2) {
        const cx = Math.round(this.x + ox - this.facing * 10), cy = Math.round(this.y + oy - 25);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(cx - 1, cy - 1, 3, 3);
        ctx.fillStyle = '#9fd8ff';
        ctx.fillRect(cx - 3 + rand(-1, 1), cy + rand(-3, 3), 1, 1);
        ctx.fillRect(cx + 2 + rand(-1, 1), cy + rand(-3, 3), 1, 1);
      }
    }
  }

  // the animations guards actually use (rendered up front so a fight never waits on one)
  const GUARD_ANIMS = ['idle', 'walk', 'run', 'alert', 'aim', 'aimUp', 'aimDown', 'fire', 'fireUp', 'fireDown', 'reload', 'bashWind', 'bash', 'air', 'dazed', 'land', 'hurt', 'ko', 'lie', 'rise', 'standUp'];

  NT.Enemies = { Enemy, Guard, Robot, GUARD, BOT, BARKS, GUARD_ANIMS, guardRig };
})(window.NT);
