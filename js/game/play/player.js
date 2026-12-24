/*
 * The player in the facility: running, jumping (coyote time + jump buffer +
 * variable height), the class dash and block (with its guard meter), the
 * class M1 (combos, bow draws, staff) and the mage's beam, getting hit, and
 * drawing the sprite. Guarding and drawing the bow walk slowly on legs of
 * their own (rig.frameOnLegs).
 *
 * States: idle | run | air | land | swim | attack | charge | release | cast |
 *         dash | block | stagger | hurt | ko (dying: js/game/play/death.js has
 *         you from there) | scripted (cutscenes)
 *
 * In water (a level with water holes: poolAt(x)): you float at the surface,
 * hold down to dive, jump to kick up through it (or, at the top, to leap
 * out). Under it you hold your breath - the bubbles over your head - and
 * when they're gone you start to drown.
 */
(function (NT) {
  'use strict';

  const { clamp, approach, rand, pick } = NT.Utils;
  const { Body, move, grounded, overlaps } = NT.Physics;

  const PHYS = {
    accel: 1500, friction: 1900, airAccel: 1050, airFriction: 420,
    gravity: 980, fallGravity: 1500, maxFall: 480, jumpHeight: 58,
    coyote: 0.08, buffer: 0.12, comboGrace: 0.42,
    dashCost: 22, dashCooldown: 0.42, staminaRegen: 36, staminaDelay: 0.7,
    guardWalk: 0.3, aimWalk: 0.45, stagger: 0.75, slamFall: 380, rideHang: 0.22, airHang: 0.34,
    // out of combat (nothing hit you or got hit by you for a few seconds, and nothing is after you), health comes back
    regenDelay: 3, regenRate: 0.07,
  };

  // knocked back (enemies.js knockAway: a hop back, landing on its feet): px/s back, px/s up. The end of a string; the mage's beam (harder)
  const KNOCKBACK = { string: { x: 270, up: 100 }, beam: { x: 300, up: 90 }, bigBeam: { x: 340, up: 100 } };

  const LOW_STATES = new Set(['charge', 'release', 'block']); // (crouched, where that's how you go about, you stay down for these)
  const LOOKING = new Set(['idle', 'run', 'scripted']); // (you can look round, doing these)

  class Player {
    constructor(play, hero, x, y) {
      this.play = play;
      this.game = play.game;
      this.hero = hero;
      this.body = new Body(x, y, 10, 30);
      this.facing = 1;
      this.rig = new NT.HeroRig(this.rigLook());
      this.kit = NT.Kits.for(hero);
      this.colors = NT.Kits.colors(hero);
      const s = hero.stats();
      this.hp = s.maxHp;
      this.stamina = s.maxStamina;
      this.mana = s.maxMana;
      this.state = 'scripted';
      this.stateTime = 0;
      this.anim = 'idle';
      this.animTick = 0;
      this.animRate = 1;
      this.control = false;
      this.coyote = 0;
      this.jumpBuffer = 0;
      this.jumping = false;
      this.airDashUsed = false;
      this.dashCd = 0;
      this.rollCd = 0; // (play.canRoll's roll)
      this.invuln = 0;
      this.staminaWait = 0;
      this.manaWait = 0;
      this.attackBuffer = 0;
      this.beamBuffer = 0;
      this.jumpHeld = false;
      this.queuedDash = false;
      this.legs = null; // walking legs under another animation (guarding, aiming)
      this.headTurn = 0; // which way you're looking (the rig's turn: 0 ahead, 1 toward you, 2 back behind you), idling or on the move
      this.legTick = 0;
      this.guard = this.guardMax();
      this.lastGuardMax = this.guard;
      this.guardWait = 0;
      this.cooldowns = {}; // move id -> seconds until it's ready again
      this.ability = null; // the move being done
      this.moveBuffer = null;
      this.denyTimer = 0;
      this.shield = 0; // mana shield seconds left
      this.shieldFlash = 0;
      this.shotStreak = 0; // arrows in a row (power shot)
      this.shotTimer = 0;
      this.airHits = 0; // air attacks since leaving the ground
      this.airComboCd = 0;
      this.guardBroken = false;
      this.guardShow = 0;
      this.guardFlash = 0;
      this.ride = null; // going up with whatever the launcher sent up: { t, time, dx }
      this.hang = 0; // floating at the top of the ride for a moment
      this.slammed = false;
      this.juggling = false;
      this.comboStep = 0;
      this.comboTimer = 0;
      this.move = null;
      this.moveStarted = false;
      this.hitSet = new Set();
      this.multiTimer = 0;
      this.flash = 0;
      this.hurtFlash = 0;
      this.afterTimer = 0;
      this.stepPhase = 0;
      this.chargeTime = 0;
      this.charge = 0;
      this.charged = false;
      this.beams = 0;
      this.beamCd = 0; // (mage) seconds until the beam can fire again
      this.echo = 0;
      this.hits = 0;
      this.counterReady = false;
      this.rushReady = 0;
      this.momentum = 0;
      this.blinked = false;
      this.cut = false;
      this.wasGround = true;
      this.fallSpeed = 0;
      this.blockGlow = 0;
      this.combatTime = 99; // seconds since you last hit an enemy or got hit
      this.regenerating = false;
      this.regenFx = 0;
      // set by the story when all you can do is walk, slowly: { speed (px a second), idle, walk (animations) }
      this.slowWalk = null;
      this.ducking = false; // (ducked down behind something: slowWalk.duck)
      // water: the hole you're in (or null), your breath (1 = full), diving down, a stroke's push
      this.water = null;
      this.breath = 1;
      this.drownTick = 0;
      this.lowBeep = 0;
      this.diving = false;
      this.swimCd = 0;
      this.swimKick = 0;
      this.ox = 0; // where the world was, the last time you were drawn (render)
      this.oy = 0;
    }

    get x() { return this.body.x; }
    get y() { return this.body.y; }
    get onGround() { return this.body.onGround; }

    /** A point relative to the feet, mirrored with facing. */
    at(dx, dy) {
      return { x: this.body.x + this.facing * dx, y: this.body.y + dy };
    }

    rigLook() {
      const look = this.hero.look();
      if (!this.hero.armed) look.classId = 'fighter'; // fists up
      return look;
    }

    /** After equipment or skill changes. */
    refreshGear() {
      const s = this.hero.stats();
      this.rig.setLook(this.rigLook());
      this.kit = NT.Kits.for(this.hero);
      this.colors = NT.Kits.colors(this.hero);
      this.hp = Math.min(this.hp, s.maxHp);
      this.stamina = Math.min(this.stamina, s.maxStamina);
      this.mana = Math.min(this.mana, s.maxMana);
      // the guard meter keeps how full it was when its size changes (steel nerves, swapping weapons)
      const max = this.guardMax();
      this.guard = this.lastGuardMax ? (this.guard / this.lastGuardMax) * max : Math.min(this.guard, max);
      this.lastGuardMax = max;
      this.hero.arrows = Math.min(this.hero.arrows, Math.max(s.maxArrows, this.hero.arrows));
    }

    hurtbox() {
      return this.body.rect();
    }

    setAnim(name, restart = false) {
      if (name !== this.anim || restart) {
        this.anim = name;
        this.animTick = 0;
      }
    }

    setState(state) {
      this.state = state;
      this.stateTime = 0;
      this.legs = null;
      if (state !== 'attack') this.ride = null; // knocked out of the launcher's ride (or it's over)
    }

    frameIndex() {
      return this.rig.anim(this.anim).indexAt(this.animTick);
    }

    /** The frame to draw now (on walking legs while shuffling). */
    currentFrame() {
      const i = this.frameIndex(), gait = this.play.gait;
      if (this.legs) return this.rig.frameOnLegs(this.anim, i, this.legs, this.rig.anim(this.legs).indexAt(this.legTick), this.facing);
      if (gait && this.onGround && LOW_STATES.has(this.state)) return this.rig.frameOnLegs(this.anim, i, gait.still, 0, this.facing);
      return this.rig.frame(this.anim, i, this.facing, LOOKING.has(this.state) ? this.headTurn : 0);
    }

    /** How far down you are, crouched (a place can have you go about that way: play.gait). */
    get low() {
      return this.play.gait && this.onGround ? this.play.gait.low : 0;
    }

    sfx(name, opts) {
      // (a place can have its own versions of some sounds: footsteps in sand, say)
      const swap = this.play.sounds;
      this.game.audio.play((swap && swap[name]) || name, opts);
    }

    // --- loop -----------------------------------------------------------------------

    update(dt) {
      const s = this.hero.stats();
      this.stateTime += dt;
      if (this.state === 'ko') {
        this.play.death.fall(dt);
        return;
      }
      this.timers(dt, s);
      if (this.control) this.think(dt, s);
      if (!this.pinned) this.physics(dt, s); // (pinned: a scene's moving you itself, e.g. up a wall)
      this.animTick += dt * 60 * this.animRate;
    }

    timers(dt, s) {
      this.coyote = Math.max(0, this.coyote - dt);
      this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
      this.attackBuffer = Math.max(0, this.attackBuffer - dt);
      this.beamBuffer = Math.max(0, this.beamBuffer - dt);
      this.denyTimer = Math.max(0, this.denyTimer - dt);
      this.shotTimer = Math.max(0, this.shotTimer - dt);
      this.airComboCd = Math.max(0, this.airComboCd - dt);
      this.hang = Math.max(0, this.hang - dt);
      this.shieldFlash = Math.max(0, this.shieldFlash - dt);
      if (this.moveBuffer && (this.moveBuffer.time -= dt) <= 0) this.moveBuffer = null;
      for (const id in this.cooldowns) this.cooldowns[id] = Math.max(0, this.cooldowns[id] - dt * s.cdRate);
      if (this.shield > 0) {
        this.shield -= dt;
        if (this.shield <= 0) this.shieldDown();
      }
      this.updateGuard(dt);
      this.dashCd = Math.max(0, this.dashCd - dt);
      this.rollCd = Math.max(0, this.rollCd - dt);
      this.beamCd = Math.max(0, this.beamCd - dt);
      this.invuln = Math.max(0, this.invuln - dt);
      this.flash = Math.max(0, this.flash - dt);
      this.hurtFlash = Math.max(0, this.hurtFlash - dt);
      this.rushReady = Math.max(0, this.rushReady - dt);
      this.blockGlow = Math.max(0, this.blockGlow - dt * 4);
      if (this.comboTimer > 0) {
        this.comboTimer -= dt;
        if (this.comboTimer <= 0) {
          this.comboStep = 0;
          this.momentum = 0;
        }
      }
      // out of combat: health comes back on its own (unless the place won't have it: play.regenBlocked)
      this.combatTime += dt;
      this.regenerating = this.combatTime > PHYS.regenDelay && this.hp > 0 && this.hp < s.maxHp && this.state !== 'ko' && !this.play.inCombat() && !(this.play.regenBlocked && this.play.regenBlocked());
      if (this.regenerating) {
        this.hp = Math.min(s.maxHp, this.hp + s.maxHp * PHYS.regenRate * dt);
        this.regenFx -= dt;
        if (this.regenFx <= 0) {
          // little green pluses drifting up off you
          this.regenFx = 0.3;
          this.play.vfx.particles.spawn({ x: this.x + rand(-7, 7), y: this.y - rand(8, 26), vy: -rand(16, 26), drag: 0.5, life: 0.75, text: '+', color: '#7eea8a', layer: 1, force: true });
        }
      }
      // under water you're holding your breath; when it's gone you drown, a little at a time
      const W = this.water;
      if (W && this.body.y - this.body.h + 5 > W.surface && this.state !== 'ko') {
        this.breath = Math.max(0, this.breath - dt / 9);
        if (this.breath <= 0) {
          this.drownTick -= dt;
          if (this.drownTick <= 0) {
            this.drownTick = 0.6;
            this.drown(s);
          }
        } else if (this.breath < 0.3) {
          this.lowBeep -= dt;
          if (this.lowBeep <= 0) {
            this.lowBeep = 0.8;
            this.sfx('breathLow');
          }
        }
        if (Math.random() < dt * 3) this.play.vfx.particles.spawn({ x: this.x + this.facing * 4, y: this.y - 27, vx: rand(-6, 6), vy: -rand(20, 40), life: 0.9, color: '#d8f4ff', size: 1, layer: 1 });
      } else {
        this.breath = Math.min(1, this.breath + dt / 1.2);
        this.drownTick = 0;
        this.lowBeep = 0;
      }
      this.swimCd = Math.max(0, this.swimCd - dt);
      this.swimKick = Math.max(0, this.swimKick - dt);
      // stamina comes back after a short breather; mana too
      this.staminaWait = Math.max(0, this.staminaWait - dt);
      if (this.staminaWait <= 0) this.stamina = Math.min(s.maxStamina, this.stamina + PHYS.staminaRegen * dt);
      this.manaWait = Math.max(0, this.manaWait - dt);
      if (s.maxMana && this.manaWait <= 0) this.mana = Math.min(s.maxMana, this.mana + s.manaRegen * dt);
      if (this.echo > 0) {
        this.echo -= dt;
        if (this.echo <= 0) this.fireBeam(true);
      }
    }

    /**
     * Presses made while the game is frozen on a hit (hitstop) go into the buffers,
     * so a button mashed into a freeze frame still counts.
     */
    bufferInput() {
      if (!this.control) return;
      const inp = this.game.input;
      if (inp.wasPressed('attack')) this.attackBuffer = 0.22;
      if (inp.wasPressed('beam') && this.kit.beam) this.beamBuffer = 0.22;
      if (inp.wasPressed('jump')) this.jumpBuffer = PHYS.buffer;
      if (inp.wasPressed('dash')) this.queuedDash = true;
      for (let k = 0; k < 3; k++) if (inp.wasPressed('move' + (k + 1))) this.moveBuffer = { slot: k, time: 0.2 };
    }

    /** Actions, through the keybinds (mouse buttons are just more keys there). */
    input() {
      const inp = this.game.input;
      const left = inp.isDown('moveLeft'), right = inp.isDown('moveRight');
      return {
        dir: (right ? 1 : 0) - (left ? 1 : 0),
        down: inp.isDown('moveDown'),
        jump: inp.wasPressed('jump'),
        jumpHeld: inp.isDown('jump'),
        attack: inp.wasPressed('attack'),
        attackHeld: inp.isDown('attack'),
        beam: inp.wasPressed('beam'),
        block: inp.isDown('block'),
        blockPressed: inp.wasPressed('block'),
        dash: inp.wasPressed('dash') || this.queuedDash,
        move: [inp.wasPressed('move1'), inp.wasPressed('move2'), inp.wasPressed('move3')],
        moveHeld: [inp.isDown('move1'), inp.isDown('move2'), inp.isDown('move3')],
      };
    }

    think(dt, s) {
      const i = this.input();
      this.queuedDash = false;
      this.jumpHeld = i.jumpHeld;
      if (i.jump) this.jumpBuffer = PHYS.buffer;
      if (i.attack) this.attackBuffer = 0.22;
      if (i.beam && this.kit.beam) this.beamBuffer = 0.22;
      for (let k = 0; k < 3; k++) if (i.move[k]) this.moveBuffer = { slot: k, time: 0.2 };
      if (!i.jumpHeld && this.jumping && this.body.vy < 0 && !this.cut) {
        this.body.vy *= 0.45;
        this.cut = true;
      }
      switch (this.state) {
        case 'idle':
        case 'run':
        case 'air':
        case 'land':
        case 'swim':
          this.free(dt, s, i);
          break;
        case 'attack':
          this.updateAttack(dt, s, i);
          break;
        case 'charge':
          this.updateCharge(dt, s, i);
          break;
        case 'release':
        case 'cast':
          this.updateRecovery(dt, s, i);
          break;
        case 'dash':
          this.updateDash(dt, s);
          break;
        case 'roll':
          this.updateRoll(dt);
          break;
        case 'block':
          this.updateBlock(dt, s, i);
          break;
        case 'ability':
          this.updateAbility(dt, s, i);
          break;
        case 'stagger':
          this.decelerate(dt, PHYS.friction * 0.6);
          if (Math.random() < dt * 10) this.play.vfx.twinkle(this.x, this.y - 36, 1, ['#ffffff', '#ffe27a'], 6);
          if (this.stateTime > PHYS.stagger) this.toFree();
          break;
        case 'hurt':
          this.decelerate(dt, PHYS.friction * 0.5);
          if (this.stateTime > 0.28) this.toFree();
          break;
        default:
          break;
      }
    }

    /** Running, jumping, and starting everything else. */
    free(dt, s, i) {
      this.ducking = false;
      if (this.slowWalk) return this.trudge(dt, i);
      if (this.canRoll(i)) return this.startRoll(i.dir || this.facing);
      if (this.play.unarmed) {
        // (somewhere you can't fight - the elven kingdom, running for it: run, jump and roll, and that's all)
        this.attackBuffer = 0;
        this.beamBuffer = 0;
        this.moveBuffer = null;
        this.queuedDash = false;
        i = Object.assign({}, i, { dash: false, block: false, blockPressed: false });
      }
      if (this.water) return this.swim(dt, s, i);
      if (i.dash && this.canDash()) return this.startDash(i.dir || this.facing, s);
      if (i.block && this.onGround) {
        if (!this.guardBroken) return this.startBlock(i);
        if (i.blockPressed) this.guardDenied();
      }
      if (this.moveBuffer && this.tryMove(this.moveBuffer.slot, s, i)) return;
      if (this.beamBuffer > 0 && this.startCast(s)) return;
      if (this.attackBuffer > 0 && this.startAttack(s, i)) return;
      const g = this.onGround;
      // a place can slow you down: in the sandstorm you're down to a slow walk, braced against the wind (ahead, if it
      // says: how fast you get on going right, into it - past the frostlands' cave, slower and slower, then not at all).
      // (Or have you go about another way: in the forest you're crouched - gait: { idle, run, still, walk (animations),
      // low (px down) })
      const wind = this.play.windWalk, gait = this.play.gait;
      const cap = wind ? (i.dir > 0 && wind.ahead !== undefined ? wind.ahead : wind.speed) : 0;
      const target = i.dir * (wind ? Math.min(cap, s.moveSpeed) : s.moveSpeed * (this.play.speedScale || 1));
      if (i.dir) {
        this.facing = i.dir;
        this.body.vx = approach(this.body.vx, target, (g ? PHYS.accel : PHYS.airAccel) * dt);
      } else {
        this.decelerate(dt, g ? PHYS.friction : PHYS.airFriction);
      }
      if (this.jumpBuffer > 0 && (g || this.coyote > 0)) this.jump();
      // pick the animation
      if (!this.onGround) {
        this.state = 'air';
        this.setAnim(this.hang > 0 ? 'airReady' : this.body.vy < -20 ? 'jumpUp' : 'jumpFall');
        this.animRate = 1;
      } else if (this.state === 'land' && this.stateTime < 0.12 && !i.dir) {
        this.setAnim('land');
      } else if (Math.abs(this.body.vx) > 12 && i.dir) {
        if (this.state !== 'run') this.setState('run');
        if (wind && wind.brace) {
          this.setAnim('braceWalk');
          this.animRate = clamp(Math.abs(this.body.vx) / wind.speed, 0.5, 1.2);
          const half = this.frameIndex() >= 4 ? 1 : 0;
          if (half !== this.stepPhase) {
            this.stepPhase = half;
            this.sfx('step');
            this.play.vfx.dust(this.x - this.facing * 2, this.y, 2, { spread: 2, up: 8 });
          }
        } else {
          this.setAnim(gait ? gait.run : 'run');
          this.animRate = clamp(Math.abs(this.body.vx) / 112, 0.6, 1.4);
          this.footsteps();
        }
      } else {
        if (this.state !== 'idle' && !(this.state === 'land' && this.stateTime < 0.12)) this.setState('idle');
        this.setAnim(this.state === 'land' ? 'land' : wind && wind.brace ? 'brace' : gait ? gait.idle : 'idle');
        this.animRate = 1;
      }
    }

    /**
     * All the story lets you do right now (the desert sun in your eyes): walk, slowly, in its own
     * animations. No running, no jumping, no fighting - and nothing pressed meanwhile is kept for later.
     * slowWalk: { speed, idle, walk (animations), rate (how fast the walk plays, at full speed: 1 if not said), duck
     * ([going down, staying down]: hold [down] to duck; none, and you can't) }. (Where the place lets you roll -
     * play.canRoll - [dash] still does that.)
     */
    trudge(dt, i) {
      const W = this.slowWalk;
      if (this.canRoll(i)) return this.startRoll(i.dir || this.facing);
      this.queuedDash = false;
      this.jumpBuffer = 0;
      this.attackBuffer = 0;
      this.beamBuffer = 0;
      this.moveBuffer = null;
      // ducked right down (if the place lets you: W.duck, the animations - hold [down]), behind whatever's there
      if (W.duck && i.down && this.onGround) {
        this.ducking = true;
        this.decelerate(dt, PHYS.friction);
        if (i.dir) this.facing = i.dir;
        if (this.state !== 'idle') this.setState('idle');
        const [down, held] = W.duck;
        if (this.anim !== down && this.anim !== held) this.setAnim(down, true);
        else if (this.anim === down && this.animTick >= this.rig.anim(down).ticks) this.setAnim(held, true);
        this.animRate = 1;
        return;
      }
      if (i.dir) {
        this.facing = i.dir;
        this.body.vx = approach(this.body.vx, i.dir * W.speed, PHYS.accel * 0.2 * dt);
      } else {
        this.decelerate(dt, PHYS.friction * 0.4);
      }
      if (i.dir && Math.abs(this.body.vx) > 3) {
        if (this.state !== 'run') this.setState('run');
        this.setAnim(W.walk);
        this.animRate = clamp(Math.abs(this.body.vx) / W.speed, 0.5, 1.2) * (W.rate || 1);
        // a step each time a foot comes down
        const half = this.frameIndex() >= 4 ? 1 : 0;
        if (half !== this.stepPhase) {
          this.stepPhase = half;
          this.sfx('step');
          this.play.vfx.dust(this.x - this.facing * 2, this.y, 2, { spread: 2, up: 8 });
        }
      } else {
        if (this.state !== 'idle') this.setState('idle');
        this.setAnim(W.idle);
        this.animRate = 1;
      }
    }

    decelerate(dt, rate) {
      this.body.vx = approach(this.body.vx, 0, rate * dt);
    }

    /** In the water: paddle about, dive (hold down), kick up (jump) - or, at the top, leap out. Fighting still works. */
    swim(dt, s, i) {
      const b = this.body, W = this.water;
      this.diving = i.down;
      if (i.dash && this.canDash()) return this.startDash(i.dir || this.facing, s);
      if (this.moveBuffer && this.tryMove(this.moveBuffer.slot, s, i)) return;
      if (this.beamBuffer > 0 && this.startCast(s)) return;
      if (this.attackBuffer > 0 && this.startAttack(s, i)) return;
      if (i.dir) {
        this.facing = i.dir;
        b.vx = approach(b.vx, i.dir * s.moveSpeed * 0.55, 600 * dt);
      }
      const headY = b.y - b.h, float = W.surface - 4;
      if (this.jumpBuffer > 0 && this.swimCd <= 0) {
        this.jumpBuffer = 0;
        const v = this.play.vfx;
        if (headY <= float + 3) {
          // at the top: up and out
          // (always the same leap, however briefly jump is pressed: a tap shouldn't leave you stuck in there)
          b.vy = -Math.sqrt(2 * PHYS.fallGravity * 62);
          if (i.dir) b.vx = i.dir * s.moveSpeed; // (straight off toward the side you're heading for)
          this.swimKick = 0.4;
          this.swimCd = 0.4;
          this.jumping = false;
          this.cut = true;
          this.sfx('splashOut');
          for (let k = 0; k < 10; k++) v.particles.spawn({ x: this.x + rand(-6, 6), y: W.surface, vx: rand(-60, 60), vy: -rand(60, 160), ay: 500, life: rand(0.4, 0.7), colors: ['#ffffff', '#c8eefa', '#7cc4e8'], size: 1, layer: 1 });
        } else {
          // a stroke up through it
          b.vy = Math.min(b.vy, 0) - 150;
          this.swimKick = 0.2;
          this.swimCd = 0.28;
          this.sfx('swimStroke');
          for (let k = 0; k < 4; k++) v.particles.spawn({ x: this.x - this.facing * 4 + rand(-3, 3), y: this.y - rand(4, 14), vx: rand(-10, 10), vy: -rand(20, 50), life: 0.8, color: '#d8f4ff', size: 1, layer: 1 });
        }
      }
      if (this.state !== 'swim') this.setState('swim');
      const moving = Math.abs(b.vx) > 12 || this.swimKick > 0 || this.diving;
      this.setAnim(moving ? 'swim' : 'tread');
      this.animRate = 1;
    }

    /** Out of air: a little of your health, a rush of bubbles. */
    drown(s) {
      const amount = Math.max(1, Math.round(s.maxHp * 0.06));
      const v = this.play.vfx;
      this.hp = Math.max(0, this.hp - amount);
      this.hurtFlash = 0.25;
      this.combatTime = 0;
      v.number(this.x, this.y - 40, amount, false).color = '#7cc4ff';
      for (let k = 0; k < 7; k++) v.particles.spawn({ x: this.x + this.facing * 4 + rand(-3, 3), y: this.y - 26, vx: rand(-10, 10), vy: -rand(20, 55), life: rand(0.6, 1.1), color: '#d8f4ff', size: pick([1, 2]), layer: 1 });
      this.sfx('drown');
      if (this.hp <= 0 && this.state !== 'ko') this.knockOut({ by: 'water' });
    }

    /** Into the water: a splash (bigger the faster you came in). */
    enterWater(W) {
      const b = this.body, v = this.play.vfx, hard = b.vy > 160;
      this.sfx(hard ? 'splash' : 'swimStroke');
      for (let k = 0; k < (hard ? 16 : 6); k++) v.particles.spawn({ x: this.x + rand(-8, 8), y: W.surface, vx: rand(-70, 70), vy: -rand(50, hard ? 200 : 90), ay: 500, life: rand(0.4, 0.8), colors: ['#ffffff', '#c8eefa', '#7cc4e8'], size: pick([1, 1, 2]), layer: 1 });
      v.ring(this.x, W.surface, 2, hard ? 16 : 9, 1, 0.25, '#e8f8ff');
      this.jumping = false;
      this.airDashUsed = false;
      this.airHits = 0;
      this.fallSpeed = 0;
      b.vy = Math.min(b.vy, hard ? 120 : 60);
    }

    toFree() {
      this.move = null;
      if (this.water) {
        this.setState('swim');
        this.setAnim('tread');
        this.animRate = 1;
        return;
      }
      this.setState(this.onGround ? 'idle' : 'air');
      const still = this.slowWalk || this.play.gait;
      this.setAnim(this.onGround ? (still ? still.idle : 'idle') : 'jumpFall');
      this.animRate = 1;
    }

    /** Moving while you aim (bow draws, the wind arrow): walk slowly, steer in the air, jump without letting go. */
    aimMove(dt, s, i, k = 1) {
      if (this.jumpBuffer > 0 && (this.onGround || this.coyote > 0)) this.hop();
      if (this.onGround) this.shuffle(dt, s, i, this.aimWalkSpeed(s) * k);
      else this.body.vx = approach(this.body.vx, i.dir * s.moveSpeed * this.aimWalkSpeed(s), PHYS.airAccel * dt);
    }

    /** A jump that doesn't interrupt what you're doing. */
    hop() {
      this.body.vy = -Math.sqrt(2 * PHYS.gravity * PHYS.jumpHeight);
      this.jumpBuffer = 0;
      this.coyote = 0;
      this.jumping = true;
      this.cut = false;
      this.body.onGround = false;
      this.legs = null;
      this.sfx('jump');
      this.play.vfx.dust(this.x, this.y, 5, { spread: 5, up: 25 });
    }

    /** Slow steps while guarding or aiming: you keep facing the same way, and back off if you have to. */
    shuffle(dt, s, i, speed) {
      this.body.vx = approach(this.body.vx, i.dir * s.moveSpeed * speed, PHYS.accel * 0.5 * dt);
      if (Math.abs(this.body.vx) < 5) {
        this.legs = null;
        return;
      }
      const step = this.play.gait ? this.play.gait.walk : 'walk', walk = this.rig.anim(step);
      const back = Math.sign(this.body.vx) !== this.facing;
      if (!this.legs) this.legTick = back ? walk.ticks / 2 : 0;
      this.legs = step;
      const before = walk.indexAt(this.legTick);
      this.legTick += dt * 60 * (back ? -1 : 1) * clamp(Math.abs(this.body.vx) / 36, 0.6, 1.4);
      const now = walk.indexAt(this.legTick);
      if (now !== before && now % 4 === 0) this.sfx('step');
    }

    jump() {
      this.body.vy = -Math.sqrt(2 * PHYS.gravity * PHYS.jumpHeight);
      this.jumpBuffer = 0;
      this.coyote = 0;
      this.jumping = true;
      this.cut = false;
      this.body.onGround = false;
      this.setState('air');
      this.setAnim('jumpUp', true);
      this.sfx('jump');
      this.play.vfx.dust(this.x, this.y, 5, { spread: 5, up: 25 });
    }

    footsteps() {
      const f = this.frameIndex();
      const half = f >= 4 ? 1 : 0;
      if (half !== this.stepPhase) {
        this.stepPhase = half;
        this.sfx('step');
        if (Math.random() < 0.6) this.play.vfx.dust(this.x - this.facing * 3, this.y, 2, { spread: 2, up: 10 });
      }
    }

    // --- physics ----------------------------------------------------------------------

    physics(dt, s) {
      const b = this.body, lv = this.play.level;
      // in a water hole? (feet a little way under the surface)
      const pool = lv.poolAt ? lv.poolAt(b.x) : null;
      const wet = pool && b.y > pool.surface + 4 ? pool : null;
      if (wet && !this.water) this.enterWater(wet);
      if (!wet && this.water && b.vy < -40 && b.y < this.water.surface + 6) this.sfx('splashOut');
      this.water = wet;
      if (wet && !this.ride) {
        // you float, head out, unless you dive; everything you do is slowed by it
        const headY = b.y - b.h, float = wet.surface - 4;
        let goal = Math.sin(this.play.time * 3) * 6; // bobbing at the top
        if (this.state === 'dash') goal = 0;
        else if (this.diving && this.state === 'swim') goal = 100;
        else if (headY > float + 1) goal = -75; // floating back up
        if (this.swimKick <= 0) b.vy = approach(b.vy, goal, 420 * dt);
        if (this.state !== 'dash') b.vx *= Math.max(0, 1 - dt * 2.4);
        move(b, lv, dt);
        this.coyote = 0;
        this.airDashUsed = false;
        b.x = clamp(b.x, lv.minX + 6, lv.maxX - 6);
        if (this.state === 'air' || this.state === 'land' || this.state === 'idle' || this.state === 'run') this.toFree();
        return;
      }
      let g = b.vy < 0 && this.jumping && !this.cut ? PHYS.gravity : PHYS.fallGravity;
      if (this.ride) g = 0; // carried up with what you launched (updateRide steers)
      else if (this.hang > 0 && !b.onGround) g *= 0.12; // a beat at the top of the ride
      if (this.state === 'dash' && this.kit.dash.kind !== 'roll') g = 0;
      if (this.state === 'attack' && this.move && this.move.air && !this.slammed) {
        if (this.move.hold) {
          g = 0;
          b.vy = 0;
        } else {
          g *= this.hero.has('skyDancer') ? 0.1 : 0.35;
        }
      }
      if (this.state === 'ability' && this.ability && this.ability.def.hang !== undefined && b.vy > 0) g *= this.ability.def.hang;
      if ((this.state === 'charge' || this.state === 'cast') && !b.onGround && b.vy > 0) g *= 0.45;
      b.vy = Math.min(PHYS.maxFall, b.vy + g * dt);
      const before = b.onGround;
      if (b.vy > 0) this.fallSpeed = b.vy;
      move(b, this.play.level, dt);
      if (b.onGround) {
        this.coyote = PHYS.coyote;
        this.airDashUsed = false;
        this.airHits = 0;
        if (b.vy >= 0) this.jumping = false;
        if (!before && this.fallSpeed > 140) this.landed();
      } else if (before && !grounded(b, this.play.level)) {
        this.coyote = PHYS.coyote;
      }
      // keep inside the level
      b.x = clamp(b.x, this.play.level.minX + 6, this.play.level.maxX - 6);
    }

    landed() {
      const hard = this.fallSpeed > 380;
      this.sfx('land', { hard });
      this.play.vfx.dust(this.x, this.y, hard ? 8 : 4, { spread: hard ? 9 : 6, up: hard ? 30 : 18 });
      this.fallSpeed = 0;
      if (this.state === 'air') {
        this.setState('land');
        this.setAnim('land', true);
      }
    }

    // --- attacks ----------------------------------------------------------------------

    canAttack() {
      return this.state !== 'hurt' && this.state !== 'ko';
    }

    startAttack(s, i) {
      this.attackBuffer = 0;
      if (this.kit.kind === 'bow') return this.startDraw(s);
      return this.startCombo(s);
    }

    /** How fast m1s play: the class's attack speed, and its kit's own pace (the sword's are quick). */
    m1Rate(s) {
      return s.atkSpeed * (this.kit.m1Speed || 1);
    }

    /** Fighter skill: is jump held as the fourth hit goes in? Then it's the launcher. */
    wantsLaunch() {
      return this.jumpHeld && this.hero.has('launcher');
    }

    /** Something up in the air within reach (launched, being juggled). */
    juggleTarget() {
      for (const t of this.play.targets()) {
        if (t.air && Math.abs(t.x - this.x) < 52 && Math.abs(t.y - 8 - this.y) < 80) return t;
      }
      return null;
    }

    startCombo(s) {
      const air = !this.onGround;
      const list = air ? this.kit.airCombo(this) : this.kit.combo(this);
      if (!list.length) return false;
      // a full air combo, then a breather before the next one (however you got back up there)
      if (air && this.kit.airComboCd && this.airComboCd > 0) {
        if (this.denyTimer <= 0) {
          this.play.vfx.label(this.x, this.y - 46, 'air combo cooling', '#a99db4');
          this.denyTimer = 0.5;
        }
        return false;
      }
      if (this.comboTimer <= 0 || this.comboStep >= list.length) this.comboStep = 0;
      const id = list[this.comboStep];
      const def = this.kit.moves[id];
      this.comboStep++;
      const last = this.comboStep >= list.length;
      if (air && this.kit.airComboCd && ++this.airHits >= list.length) {
        this.airHits = 0;
        this.airComboCd = this.kit.airComboCd;
      }
      this.move = Object.assign({ id, last }, def);
      if (last && this.hero.has('thousandCuts') && this.hero.classId === 'sword-holder' && this.hero.armed) this.move.multi = 5;
      this.moveStarted = false;
      this.hitSet.clear();
      this.multiTimer = 0;
      this.multiCount = 0;
      this.slammed = false;
      this.hang = 0;
      this.setState('attack');
      this.setAnim(def.anim, true);
      this.animRate = this.m1Rate(s);
      if (def.air && def.hold) {
        // (the fighter) right where you are, in the air: no drifting, no falling, for the whole string -
        // whatever's in front of you is held there too (its hits carry hold)
        const t = this.juggleTarget();
        this.juggling = !!t;
        if (t) this.facing = t.x >= this.x ? 1 : -1;
        this.body.vx = 0;
        this.body.vy = 0;
      } else if (def.air) {
        // air attacks hang you in place - or carry you to whatever you're juggling
        const t = this.juggleTarget();
        this.juggling = !!t;
        if (t) {
          // home in so the hit lands on its first active frame
          const th = Math.max(0.05, (this.rig.anim(def.anim).marks.hit || 3) / 60 / this.m1Rate(s));
          this.facing = t.x >= this.x ? 1 : -1;
          this.body.vy = clamp((t.y - 8 - this.y) / th, -480, 80);
          this.body.vx = clamp((t.x - this.facing * 13 - this.x) / th, -360, 360);
        } else {
          this.body.vy = clamp(this.body.vy, -80, 30);
        }
        if (this.hero.has('skyDancer')) this.body.vy = Math.min(this.body.vy, 0);
      }
      return true;
    }

    updateAttack(dt, s, i) {
      if (this.ride) return this.updateRide(dt, s);
      const m = this.move;
      const anim = this.rig.anim(this.anim);
      const tick = this.animTick;
      const hit = anim.marks.hit || 0, hitEnd = anim.marks.hitEnd || hit + 4, cancel = anim.marks.cancel || hitEnd;
      if (!this.moveStarted && tick >= hit) {
        this.moveStarted = true;
        this.body.vx = this.facing * (m.step || 0) * (this.rushReady > 0 && !m.air ? 2.2 : 1);
        if (m.air && this.juggling) this.body.vy *= 0.15; // and hang there with it
        this.sfx(m.swing, { pitch: rand(0.94, 1.06) });
        if (this.kit.strike) this.kit.strike(this, m);
      }
      if (tick >= hit && tick < hitEnd) {
        if (m.multi) {
          this.multiTimer -= dt;
          if (this.multiTimer <= 0) {
            this.multiTimer = ((hitEnd - hit) / 60 / this.m1Rate(s)) / m.multi;
            this.multiCount++;
            this.hitSet.clear();
            if (tick > hit + 0.5) this.play.vfx.slash(this.x + this.facing * 5, this.y - 18, this.facing, { r: 20, w: 5, a0: rand(-160, -60), a1: rand(10, 80), colors: this.colors.slash, fps: 40 });
          }
        }
        this.checkHits(m, s);
      }
      this.decelerate(dt, this.onGround ? PHYS.friction * 0.7 : PHYS.airFriction);
      if (this.ride) return; // the launcher just connected: up you both go (from the next frame)
      // the slam carries you down with them
      if (m.spike && !this.slammed && tick >= hitEnd) {
        this.slammed = true;
        this.body.vy = Math.max(this.body.vy, PHYS.slamFall);
      }
      // moves never cut into an m1 (one pressed right at the end comes out once it's over)
      if (tick >= cancel && this.beamBuffer > 0) {
        this.comboTimer = PHYS.comboGrace;
        this.startCast(s);
        return;
      }
      if (tick >= cancel && this.attackBuffer > 0 && !m.last) {
        this.comboTimer = PHYS.comboGrace;
        this.startCombo(s);
        return;
      }
      if (i.dash && tick >= hitEnd && this.canDash()) {
        this.comboTimer = 0;
        this.startDash(i.dir || this.facing, s);
        return;
      }
      if (tick >= anim.ticks) {
        this.comboTimer = m.last ? 0 : PHYS.comboGrace;
        if (m.last) this.comboStep = 0;
        this.toFree();
        if (m.air && m.hold && !m.last && !this.onGround) this.hang = PHYS.airHang; // still up there, ready for the next one
      }
    }

    /**
     * (skill) The launcher connected: you go up with them, right alongside, the
     * kicking leg still up - and at the top you both hang there for a beat,
     * ready for the air combo.
     */
    startRide(t) {
      const v = this.play.vfx;
      this.ride = { t, time: 0, dx0: this.x - t.x, dx1: (t.x >= this.x ? -1 : 1) * 13, trail: 0, queued: false };
      this.body.onGround = false;
      this.jumping = true;
      this.cut = true;
      this.hang = 0;
      this.setAnim('launchRise', true);
      v.windV(this.x, this.y - 6, -1, { n: 6, color: this.colors.light, speed: 300, len: 14, spread: 6 });
      v.dust(this.x, this.y, 8, { spread: 8, up: 30 });
      v.ring(this.x, this.y - 2, 3, 16, 2, 0.18, this.colors.light);
      this.sfx('launchJump');
    }

    updateRide(dt, s) {
      const r = this.ride, t = r.t, v = this.play.vfx;
      r.time += dt;
      if (this.attackBuffer > 0) r.queued = true; // mashing on the way up: the air combo starts at the top
      // stick to it: just in front, feet a little above its feet (it moves after us, so aim where it'll be)
      const k = Math.min(1, r.time / 0.14), e = 1 - (1 - k) * (1 - k);
      const gx = t.x + (t.vx || 0) * dt + r.dx0 + (r.dx1 - r.dx0) * e;
      const gy = t.y + (t.vy || 0) * dt - 8 * e;
      this.body.vx = clamp((gx - this.x) / dt, -600, 600);
      this.body.vy = clamp((gy - this.y) / dt, -900, 900);
      this.body.onGround = false;
      this.facing = t.x >= this.x ? 1 : -1;
      // the kick is still out for its first few frames
      if (this.animTick < this.markTick('hitEnd')) this.checkHits(this.move, s);
      // speed: afterimages, and the air rushing past under you both
      r.trail -= dt;
      if (r.trail <= 0) {
        r.trail = 0.035;
        v.afterimage(this.rig.silhouette(this.currentFrame(), this.colors.main), this.x, this.y, 0.16, 0.45);
      }
      if (Math.random() < 0.7) v.windV(this.x + rand(-5, 5), this.y + 2, 1, { n: 1, color: this.colors.light, speed: 160, len: 12, spread: 2 });
      if (Math.random() < 0.5) v.windV(t.x + rand(-7, 7), t.y + 2, 1, { n: 1, color: '#c9c4d6', speed: 160, len: 10, spread: 2 });
      if (!t.air || t.vy >= 0 || r.time > 0.7) this.endRide();
    }

    /** The top of the ride: it floats, you float, the air combo is fresh. */
    endRide() {
      const r = this.ride, t = r.t;
      this.ride = null;
      if (t.air && t.hang) t.hang(0.3);
      this.body.vx = 0;
      this.body.vy = 0;
      this.hang = PHYS.rideHang;
      this.airHits = 0;
      this.move = null;
      this.comboStep = 0;
      this.comboTimer = 0;
      if (r.queued) this.attackBuffer = 0.22;
      this.play.vfx.ring(this.x, this.y - 16, 4, 18, 2, 0.18, this.colors.light);
      this.toFree();
      this.setAnim('airReady', true);
    }

    worldBox(box) {
      const [x, y, w, h] = box;
      return { x: this.facing > 0 ? this.x + x : this.x - x - w, y: this.y + y, w, h };
    }

    checkHits(m, s) {
      let box = m.box;
      if (this.rushReady > 0 && !m.air && this.kit.id === 'fighter' && this.hero.has('rushPunch')) box = [box[0], box[1], box[2] + 10, box[3]];
      const r = this.worldBox(box);
      for (const t of this.play.targets()) {
        if (this.hitSet.has(t) || !overlaps(r, t.hurtbox())) continue;
        this.hitSet.add(t);
        let mult = 1;
        if (this.rushReady > 0 && this.kit.id === 'fighter' && this.hero.has('rushPunch')) {
          mult *= 1.5;
          this.rushReady = 0;
        }
        const tb = t.hurtbox();
        const point = { x: this.facing > 0 ? Math.max(r.x + r.w * 0.5, tb.x + 2) : Math.min(r.x + r.w * 0.5, tb.x + tb.w - 2), y: clamp(r.y + r.h / 2, tb.y + 4, tb.y + tb.h - 4) };
        // the last hit of a string on the ground (the 3rd, or the 4th once there is one) knocks it clean away, so a
        // string can't just go round and round on it (the launcher sends it up instead; with several cuts in it,
        // only the last cut does it)
        const finish = m.last && !m.air && !m.launch && !m.spike && !m.hold && (!m.multi || this.multiCount >= m.multi);
        this.strikeTarget(t, m.dmg * mult, {
          point, kb: m.kb, hitstop: m.hitstop, heavy: m.heavy || m.finisher, finisher: m.finisher, staff: m.staff, sound: m.hit,
          launch: m.launch, spike: m.spike, hold: m.hold, combo: !m.last, // (mid-combo hits keep enemies in reach)
          knockback: finish ? KNOCKBACK.string : null,
        });
        if (m.launch && !this.ride && t.air) this.startRide(t);
        if (m.staff && this.hero.has('staffSpark')) {
          this.mana = Math.min(s.maxMana, this.mana + 5);
          this.play.vfx.twinkle(this.x, this.y - 30, 4, ['#ffffff', '#c9a2ff']);
        }
      }
    }

    /** Damage something: numbers, flash, sparks, sound, hitstop, xp. */
    strikeTarget(t, base, o = {}) {
      const s = this.hero.stats();
      let d = base * s.power * s.dmg;
      if (o.staff) d *= s.staffDmg;
      if (o.finisher) d *= 1 + s.finisherDmg;
      if (this.momentum) d *= 1 + this.momentum;
      if (o.magic && this.hero.has('bigBeam')) d *= 1.25;
      if (o.close && this.hero.has('pointBlank')) d *= 1.3;
      let crit = Math.random() < s.crit;
      if (this.counterReady) {
        crit = true;
        this.counterReady = false;
      }
      if (crit) d *= 1.75;
      const amount = Math.max(1, Math.round(d));
      const dir = o.dir || this.facing;
      const res = t.hit({ amount, crit, dir, kb: (o.kb || 60) * (crit ? 1.3 : 1), heavy: o.heavy || crit, point: o.point, source: 'player', launch: o.launch, spike: o.spike, hold: !!o.hold, status: o.status, combo: !!o.combo, knockback: o.knockback || null });
      const v = this.play.vfx;
      const p = o.point || { x: t.x, y: t.y - 30 };
      if (res === 'blocked') {
        // it blocked: no damage, a jolt back up your arm
        v.label(p.x, p.y - 12, 'blocked', '#c8c0e8');
        this.play.hitstop = Math.max(this.play.hitstop, 0.05);
        this.game.camera.shake(0.06);
        if (this.onGround && !o.magic) this.body.vx = -dir * 60;
        this.counterReady = false;
        return 0;
      }
      v.impact(p.x, p.y, dir, {
        size: o.heavy || crit ? 9 : 6, lines: o.heavy ? 9 : 6, lineColor: this.colors.line, heavy: o.heavy || crit,
        sparks: o.heavy ? 14 : 9, sparkColors: NT.Kits.metalSparks,
      });
      if (!t.quiet) v.number(p.x, p.y - 12, amount, crit); // (things like a tumbleweed don't get numbers)
      if (crit) v.flash('#ffffff', 0.12, 0.06);
      this.sfx(o.sound || 'hitPunch', { pitch: rand(0.92, 1.08), heavy: !!(o.heavy || crit) });
      this.sfx('hitMetal', { heavy: !!(o.heavy || crit) });
      this.play.hitstop = Math.max(this.play.hitstop, (o.hitstop || 0.04) * (crit ? 1.3 : 1));
      if (o.heavy || crit) this.game.camera.shake(crit ? 0.32 : 0.22);
      else this.game.camera.shake(0.08);
      // combo bookkeeping (momentum, ki burst)
      if (s.momentum) this.momentum = Math.min(4, Math.round(this.momentum / s.momentum) + 1) * s.momentum;
      this.hits++;
      if (this.hero.has('kiBurst') && this.hits % 10 === 0) this.play.kiBurst(this);
      if (t.isEnemy) this.combatTime = 0; // fighting something real: no passive regen for a while
      return amount;
    }

    // --- archer -----------------------------------------------------------------------

    startDraw(s) {
      if (this.hero.arrows <= 0) {
        this.sfx('dryFire');
        this.play.vfx.label(this.x, this.y - 40, 'no arrows!', '#ff9a8a');
        this.play.hint('out of arrows. go pick them back up.');
        return true;
      }
      this.setState('charge');
      this.chargeTime = 0;
      this.charge = 0;
      this.charged = false;
      this.setAnim(this.onGround ? 'nock' : 'airNock', true);
      this.sfx('bowDraw');
      return true;
    }

    updateCharge(dt, s, i) {
      const air = !this.onGround;
      if (i.dir && i.dir !== this.facing && this.chargeTime < 0.08) this.facing = i.dir;
      this.chargeTime += dt;
      const drawTime = this.kit.arrow.drawTime / s.chargeSpeed;
      this.charge = clamp((this.chargeTime - 0.05) / drawTime, 0, 1);
      // you can walk while you draw (a bit slower at full draw), still aiming the same way - and jump
      this.aimMove(dt, s, i, this.charge >= 1 ? 0.8 : 1);
      if (this.chargeTime > 0.08) {
        if (this.charge >= 1) {
          this.setAnim(air ? 'airFull' : 'full');
          if (!this.charged) {
            this.charged = true;
            const tip = this.at(20, -18 + this.low);
            this.play.vfx.add(new (NT.VFX.FramesType)(NT.VFX.star(6, ['#ffffff', '#c8ffd0', '#1b1420']), tip.x, tip.y, { fps: 24 }));
            this.play.vfx.ring(tip.x, tip.y, 2, 10, 2, 0.16, '#c8ffd0');
            this.sfx('bowFull');
          }
          if (Math.random() < 0.3) this.play.vfx.twinkle(this.at(20, -18).x, this.y - 18 + this.low, 1, ['#ffffff', '#c8ffd0'], 3);
        } else {
          const a = this.rig.anim(air ? 'airDraw' : 'draw');
          this.setAnim(air ? 'airDraw' : 'draw');
          this.animTick = this.charge * (a.ticks - 1);
          if (Math.random() < 0.5) this.play.vfx.gather(this.at(20, -18).x, this.y - 18 + this.low, 1, ['#ffffff', '#9ee8a2'], 12);
        }
        // the next one's a power shot: the bow glints gold
        if (this.hero.has('powerShot') && this.shotTimer > 0 && this.shotStreak % 4 === 3 && Math.random() < 0.4) {
          this.play.vfx.twinkle(this.at(14, -18).x, this.y - 18 + this.low, 1, ['#ffffff', '#ffe27a'], 4);
        }
      }
      if (!i.attackHeld) this.loose(s);
    }

    loose(s) {
      const quick = this.chargeTime < 0.14;
      const k = quick ? 0 : this.charge;
      const A = this.kit.arrow;
      const full = !quick && k >= 1;
      const keep = Math.random() < s.keepArrow;
      if (!keep) this.hero.arrows = Math.max(0, this.hero.arrows - 1);
      // (skill) every fourth arrow in a row is a power shot
      this.shotStreak = this.shotTimer > 0 ? this.shotStreak + 1 : 1;
      this.shotTimer = 1.8;
      const power = this.hero.has('powerShot') && this.shotStreak % 4 === 0;
      const tip = this.at(14, -18 + this.low);
      const make = (angle) => this.play.spawnArrow(this, {
        x: tip.x, y: tip.y, dir: this.facing, angle,
        dmg: (A.quick.dmg + (A.full.dmg - A.quick.dmg) * k) * (power ? 2 : 1),
        speed: A.quick.speed + (A.full.speed - A.quick.speed) * k + (power ? 160 : 0),
        gravity: power ? 20 : A.quick.gravity + (A.full.gravity - A.quick.gravity) * k,
        full, power, pierce: power || (full && this.hero.has('pierce')), storm: full && angle === 0 && this.hero.has('arrowStorm'),
      });
      if (power) {
        const v = this.play.vfx;
        v.add(new NT.VFX.FramesType(NT.VFX.star(8, ['#ffffff', '#ffe27a', '#1b1420']), tip.x, tip.y, { fps: 24 }));
        v.ring(tip.x, tip.y, 2, 14, 2, 0.18, '#ffe27a');
        v.label(this.x, this.y - 44, 'power shot!', '#ffe27a');
        this.game.camera.shake(0.14);
        this.sfx('powerShot');
      }
      make(0);
      if (full && this.hero.has('splitShot')) {
        make(-7);
        make(7);
      }
      const v = this.play.vfx;
      v.ring(tip.x - this.facing * 6, tip.y, 1, full ? 9 : 6, 1, 0.12, full ? '#c8ffd0' : '#ffffff');
      v.wind(tip.x, tip.y, this.facing, { n: full ? 6 : 3, len: full ? 14 : 8, speed: full ? 340 : 220, color: full ? '#c8ffd0' : '#ffffff', spread: 3 });
      if (full) this.game.camera.shake(0.12);
      this.sfx('bowRelease', { power: k });
      if (keep) v.label(this.x, this.y - 40, 'saved one!', '#9ee8a2');
      this.setState('release');
      this.setAnim(this.onGround ? 'release' : 'airRelease', true);
      this.body.vx -= this.facing * (full ? 40 : 10);
    }

    /** After a shot or a cast: wait out the recovery, allow chaining. */
    updateRecovery(dt, s, i) {
      const anim = this.rig.anim(this.anim);
      if (this.onGround) this.decelerate(dt, PHYS.friction);
      if (this.state === 'cast' && !this.casted && this.animTick >= (anim.marks.hit || 0)) {
        this.casted = true;
        this.fireBeam(false);
      }
      const cancel = anim.marks.cancel || anim.ticks;
      // (the shot and the beam are m1s too: no moves until they're over)
      if (this.animTick >= cancel && (this.attackBuffer > 0 || this.beamBuffer > 0)) {
        this.toFree();
        if (this.beamBuffer > 0) this.startCast(s);
        else this.startAttack(s, i);
        return;
      }
      if (this.animTick >= anim.ticks) this.toFree();
    }

    // --- mage -------------------------------------------------------------------------

    startCast(s) {
      if (!this.kit.beam) return false;
      if (this.beamCd > 0) {
        // still recharging (2 s between beams)
        this.beamBuffer = 0;
        if (this.denyTimer <= 0) {
          this.play.vfx.label(this.x, this.y - 46, 'beam not ready', '#d6abff');
          this.sfx('locked');
          this.denyTimer = 0.4;
        }
        return false;
      }
      this.beamBuffer = 0;
      this.setState('cast');
      this.casted = false;
      this.setAnim(this.onGround ? 'beam' : 'airBeam', true);
      this.animRate = s.atkSpeed;
      const orb = this.at(8, -36);
      this.play.vfx.gather(orb.x, orb.y, 6, ['#ffffff', '#c9a2ff'], 12);
      this.sfx('beamCharge');
      return true;
    }

    fireBeam(isEcho) {
      const s = this.hero.stats();
      const B = this.kit.beam;
      if (!isEcho) {
        if (this.mana < B.cost) {
          const orb = this.at(16, -20);
          this.play.vfx.dust(orb.x, orb.y, 6, { spread: 3, up: 20, color: ['#c9a2ff', '#7a5aa8', '#4a3a68'] });
          this.play.vfx.label(this.x, this.y - 40, 'no mana!', '#d6abff');
          this.sfx('fizzle');
          return;
        }
        this.mana -= B.cost;
        this.manaWait = 0.5;
        this.beamCd = B.cd || 0;
        this.beams++;
        if (this.hero.has('echo') && this.beams % 3 === 0) this.echo = 0.12;
      }
      this.play.castBeam(this, { dmg: B.dmg, range: B.range, big: this.hero.has('bigBeam'), echo: isEcho });
    }

    // --- moves (from the skill tree; js/game/play/abilities.js) -------------------------

    /** Use the move in a slot (0-2) if it's learned, ready, possible here and affordable. */
    tryMove(slot, s, i) {
      this.moveBuffer = null;
      const m = this.hero.moves()[slot];
      const def = m && NT.Abilities.get(m.id);
      if (!def) return false;
      const deny = (text, sound = 'locked') => {
        if (this.denyTimer <= 0) {
          this.play.vfx.label(this.x, this.y - 46, text, '#ff9a8a');
          this.sfx(sound);
          this.denyTimer = 0.4;
        }
        return false;
      };
      if (!m.learned) {
        const key = NT.Keybinds.label(this.game.keybinds.get('skills')[0]);
        this.play.hint('learn ' + m.node.name + ' in the skill tree first. [' + key + ']');
        return deny('not learned yet');
      }
      if (this.cooldowns[m.id] > 0) return deny('not ready');
      if (def.air === 'only' && this.onGround) return deny('air only!');
      if (def.mana && this.mana < def.mana) {
        const orb = this.at(16, -20);
        this.play.vfx.dust(orb.x, orb.y, 6, { spread: 3, up: 20, color: ['#c9a2ff', '#7a5aa8', '#4a3a68'] });
        return deny('no mana!', 'fizzle');
      }
      if (def.arrows && this.hero.arrows < def.arrows) {
        this.play.hint('out of arrows. go pick them back up.');
        return deny('no arrows!', 'dryFire');
      }
      if (def.mana) {
        this.mana -= def.mana;
        this.manaWait = 0.6;
      }
      this.cooldowns[m.id] = def.cd;
      this.move = null;
      this.attackBuffer = 0;
      this.setState('ability');
      this.animRate = 1;
      this.ability = { id: m.id, def, slot, time: 0 };
      def.start(this, s, i, this.ability);
      return true;
    }

    updateAbility(dt, s, i) {
      const a = this.ability;
      if (!a) return this.toFree();
      a.time += dt;
      if (!a.def.update(this, dt, s, i, a)) this.endAbility();
    }

    endAbility() {
      this.ability = null;
      if (this.state === 'ability') this.toFree();
    }

    // little helpers the moves use
    useAnim(name, rate = 1) {
      this.setAnim(name, true);
      this.animRate = rate;
    }

    markTick(mark) {
      const anim = this.rig.anim(this.anim);
      if (anim.marks[mark] !== undefined) return anim.marks[mark];
      return mark === 'hitEnd' ? (anim.marks.hit || 0) + 4 : anim.ticks;
    }

    passed(mark) {
      return this.animTick >= this.markTick(mark);
    }

    /** True once, on the frame the animation reaches a mark. */
    crossed(mark, a) {
      a.marks = a.marks || {};
      if (a.marks[mark] || !this.passed(mark)) return false;
      a.marks[mark] = true;
      return true;
    }

    inWindow(from, to) {
      return this.passed(from) && !this.passed(to);
    }

    animDone() {
      return this.animTick >= this.rig.anim(this.anim).ticks;
    }

    /** Hit everything in a box (relative to the feet, facing right), each target once per use. */
    strikeBox(box, o, a) {
      const r = this.worldBox(box);
      a.hit = a.hit || new Set();
      let n = 0;
      for (const t of this.play.targets()) {
        if (a.hit.has(t) || !overlaps(r, t.hurtbox())) continue;
        a.hit.add(t);
        const tb = t.hurtbox();
        const point = { x: this.facing > 0 ? Math.max(r.x + r.w * 0.5, tb.x + 2) : Math.min(r.x + r.w * 0.5, tb.x + tb.w - 2), y: clamp(r.y + r.h / 2, tb.y + 4, tb.y + tb.h - 4) };
        this.strikeTarget(t, o.dmg, Object.assign({ point }, o));
        n++;
      }
      return n;
    }

    /** Hit everything within a radius of a point, knocked away from it. */
    strikeRadius(cx, cy, radius, o) {
      let n = 0;
      for (const t of this.play.targets()) {
        const r = t.hurtbox();
        const px = clamp(cx, r.x, r.x + r.w), py = clamp(cy, r.y, r.y + r.h);
        if (Math.hypot(px - cx, py - cy) > radius) continue;
        this.strikeTarget(t, o.dmg, Object.assign({ point: { x: px, y: py }, dir: t.x >= cx ? 1 : -1 }, o));
        n++;
      }
      return n;
    }

    aimWalkSpeed(s) {
      return PHYS.aimWalk * s.aimWalk;
    }

    guardMax() {
      return this.kit.block.guard.max * this.hero.stats().guardMax;
    }

    /** (mage move) nothing can hurt you for a while. */
    shieldUp(seconds) {
      const v = this.play.vfx;
      this.shield = seconds;
      v.ring(this.x, this.y - 16, 4, 24, 3, 0.3, '#d6abff');
      v.ring(this.x, this.y - 16, 2, 16, 2, 0.24, '#ffffff');
      v.twinkle(this.x, this.y - 16, 12, ['#ffffff', '#d6abff', '#9a50e6'], 14);
      this.sfx('shieldUp');
    }

    shieldDown() {
      this.shield = 0;
      const v = this.play.vfx;
      v.ring(this.x, this.y - 16, 18, 26, 2, 0.24, '#d6abff');
      v.twinkle(this.x, this.y - 16, 10, ['#ffffff', '#d6abff'], 16);
      this.sfx('shieldDown');
    }

    // --- the roll (somewhere you can't fight, but can roll: play.canRoll) --------------------

    /**
     * play.canRoll: { speed (px/s, at the start of it), time (s along the ground), rise (s getting up out of it), cool
     * (s from one roll to being able to start the next) }. [dash] on the ground, sneaking or not.
     */
    canRoll(i) {
      return !!this.play.canRoll && i.dash && this.onGround && this.rollCd <= 0 && !this.water;
    }

    startRoll(dir) {
      const R = this.play.canRoll;
      this.queuedDash = false;
      this.facing = dir;
      this.ducking = false;
      this.setState('roll');
      this.setAnim('sneakRoll', true);
      this.animRate = 1;
      this.rollCd = R.cool;
      this.body.vx = dir * R.speed;
      this.sfx('roll');
      this.play.vfx.dust(this.x - dir * 4, this.y, 4, { spread: 4, up: 10 });
    }

    /** Curled up and along the ground (easing off a little as it goes), then up again. */
    updateRoll(dt) {
      const R = this.play.canRoll, t = this.stateTime;
      if (!R) return this.toFree();
      if (t < R.time) {
        this.body.vx = this.facing * R.speed * (1 - (0.3 * t) / R.time);
        if (this.onGround && Math.random() < 0.5) this.play.vfx.dust(this.x - this.facing * 4, this.y, 1, { spread: 3, up: 8 });
        return;
      }
      this.decelerate(dt, PHYS.friction);
      if (t >= R.time + R.rise) this.toFree();
    }

    // --- dash ---------------------------------------------------------------------------

    canDash() {
      return this.dashCd <= 0 && !(this.airDashUsed && !this.onGround) && this.state !== 'hurt' && this.state !== 'ko';
    }

    startDash(dir, s) {
      const cost = PHYS.dashCost * s.dashCost;
      if (this.stamina < cost) {
        this.play.vfx.dust(this.x, this.y - 20, 3, { spread: 4, up: 10, color: ['#ffffff', '#c9c4d6', '#8a8698'] });
        this.sfx('tired');
        this.dashCd = 0.2;
        return;
      }
      this.stamina -= cost;
      this.staminaWait = PHYS.staminaDelay;
      this.facing = dir;
      const d = this.kit.dash;
      this.setState('dash');
      this.setAnim('dash', true);
      this.animRate = 1;
      this.dashCd = PHYS.dashCooldown;
      if (!this.onGround) this.airDashUsed = true;
      this.invuln = d.time + (d.kind === 'roll' && this.hero.has('trickRoll') ? 0.2 : 0.04);
      this.blinked = false;
      this.dashHits = new Set();
      this.afterTimer = 0;
      this.jumping = false;
      const v = this.play.vfx;
      if (d.kind === 'blink') {
        this.body.vx = 0;
        this.body.vy = 0;
        v.ring(this.x, this.y - 16, 2, 14, 2, 0.18, this.colors.light);
        v.twinkle(this.x, this.y - 16, 10, ['#ffffff', '#d6abff', '#9a50e6'], 8);
      } else {
        this.body.vx = dir * d.speed;
        if (d.kind !== 'roll') this.body.vy = 0;
        v.dust(this.x - dir * 4, this.y, 6, { spread: 4, up: 14 });
        v.wind(this.x, this.y - 16, dir, { n: 4, len: 12, speed: 120, color: this.colors.light, spread: 10 });
      }
      this.dashFrom = this.x;
      this.sfx(d.sfx);
      if (this.hero.has('trickRoll') && d.kind === 'roll' && this.hero.arrows < s.maxArrows) {
        this.hero.arrows++;
        v.label(this.x, this.y - 40, '+1 arrow', '#9ee8a2');
      }
    }

    updateDash(dt, s) {
      const d = this.kit.dash;
      const v = this.play.vfx;
      this.afterTimer -= dt;
      if (this.afterTimer <= 0 && d.kind !== 'blink') {
        this.afterTimer = 0.028;
        v.afterimage(this.rig.silhouette(this.currentFrame(), this.colors.main), this.x, this.y, d.kind === 'flash' ? 0.16 : 0.2, 0.5);
      }
      if (d.kind === 'blink' && !this.blinked && this.stateTime >= 0.07) {
        this.blinked = true;
        const dist = d.distance * (this.hero.has('farBlink') ? 1.6 : 1);
        const start = this.x;
        for (let k = 0; k < dist; k += 2) {
          const before = this.body.x;
          this.body.vx = this.facing * 2 / dt;
          move(this.body, this.play.level, dt);
          if (Math.abs(this.body.x - before) < 1) break;
        }
        this.body.vx = 0;
        v.ring(this.x, this.y - 16, 14, 2, 2, 0.16, this.colors.light);
        v.twinkle(this.x, this.y - 16, 10, ['#ffffff', '#d6abff', '#9a50e6'], 8);
        v.burst(this.x, this.y - 16, 8, 8, '#e6d6ff', 0.14);
        this.play.vfx.add(new NT.VFX.StreakLine(start, this.x, this.y - 16, '#d6abff'));
      }
      if (d.kind === 'flash' && this.hero.has('flashStep')) {
        for (const t of this.play.targets()) {
          if (this.dashHits.has(t) || !overlaps(this.body.rect(), t.hurtbox())) continue;
          this.dashHits.add(t);
          this.strikeTarget(t, 7, { kb: 40, hitstop: 0.03, sound: 'hitBlade', point: { x: t.x, y: this.y - 18 } });
        }
      }
      if (d.kind === 'roll' && this.onGround && Math.random() < 0.5) v.dust(this.x - this.facing * 4, this.y, 1, { spread: 3, up: 8 });
      if (this.stateTime >= d.time) {
        if (d.kind === 'flash') this.play.vfx.add(new NT.VFX.StreakLine(this.dashFrom, this.x, this.y - 17, '#9cc2ff'));
        this.body.vx *= d.kind === 'roll' ? 0.5 : 0.25;
        this.rushReady = 0.5;
        this.toFree();
      }
    }

    // --- block ----------------------------------------------------------------------------

    startBlock(i) {
      if (i.dir && i.dir !== this.facing) this.facing = i.dir;
      this.setState('block');
      this.setAnim('block', true);
      this.animRate = 1;
      this.sfx('guardUp');
    }

    updateBlock(dt, s, i) {
      if (i.dir && i.dir !== this.facing && this.stateTime < 0.08) this.facing = i.dir;
      if (!i.block || !this.onGround) {
        this.toFree();
        return;
      }
      if (i.dash && this.canDash()) return this.startDash(i.dir || this.facing, s);
      if (this.moveBuffer && this.tryMove(this.moveBuffer.slot, s, i)) return;
      this.shuffle(dt, s, i, PHYS.guardWalk);
      if ((this.anim === 'blockHit' || this.anim === 'parry') && this.animTick >= this.rig.anim(this.anim).ticks) this.setAnim('block');
    }

    /** The guard meter: blocked hits take chunks out of it, it refills after a breather. Empty = guard break. */
    updateGuard(dt) {
      const G = this.kit.block.guard, max = this.guardMax();
      this.guardFlash = Math.max(0, this.guardFlash - dt);
      if (this.state === 'block') {
        this.guardWait = G.delay; // holding block costs nothing; only the hits you take on it do
      } else {
        this.guardWait = Math.max(0, this.guardWait - dt);
        if (this.guardWait <= 0) this.guard = Math.min(max, this.guard + G.regen * dt);
        if (this.guardBroken && this.guard >= max * G.reset) {
          this.guardBroken = false; // ready again
          this.guardFlash = 0.3;
        }
      }
      const show = this.state === 'block' || this.guardBroken || this.guard < max;
      this.guardShow = approach(this.guardShow, show ? 1 : 0, dt * (show ? 8 : 2.5));
    }

    breakGuard() {
      const v = this.play.vfx;
      const at = this.at(9, -20);
      this.guard = 0;
      this.guardBroken = true;
      this.guardWait = this.kit.block.guard.delay + 0.5;
      this.guardFlash = 0.5;
      this.move = null;
      v.shatter(at.x, at.y, this.facing, [this.colors.main, this.colors.light]);
      v.label(this.x, this.y - 62, 'guard break!', '#ff9a8a', true);
      v.flash('#ffffff', 0.18, 0.08);
      this.sfx('guardBreak');
      this.game.camera.shake(0.3);
      this.setState('stagger');
      this.setAnim('hurt', true);
      this.animRate = 0.6;
      this.body.vx = -this.facing * 70;
    }

    /** Trying to block with a broken guard. */
    guardDenied() {
      this.guardFlash = 0.3;
      this.sfx('locked');
    }

    /** Is this attack coming at our face (vs. our back)? */
    facesAttack(hit) {
      return hit.dir === -this.facing;
    }

    /**
     * Something attacks us. hit: { amount, dir, kb, projectile, cold (snow or ice: the winter coat keeps it out), by (what
     * did it: the creature, or a word for whatever else it was - what you died of, if you do: js/data/death-lines.js) }.
     * Returns 'shield' | 'parry' | 'deflect' | 'block' | 'hurt' | 'miss'.
     */
    /** Something's hit you: what came of it ('shield', 'parry', 'deflect', 'block', 'hurt', or 'miss'). The place hears about it too (play.onPlayerHit). */
    takeHit(hit) {
      const r = this.landHit(hit);
      if (this.play.onPlayerHit) this.play.onPlayerHit(hit, r);
      return r;
    }

    landHit(hit) {
      if (this.state === 'ko' || (this.invuln > 0 && this.state !== 'block')) return 'miss';
      this.combatTime = 0; // something's attacking you: no passive regen for a while
      const s = this.hero.stats();
      const v = this.play.vfx;
      const front = this.at(10, -20);
      if (hit.cold && this.hero.coldProof) {
        // the winter coat: snow and ice just burst off it (and now and then you notice)
        const px = this.x - hit.dir * 4, py = this.y - 20;
        v.burst(px, py, 6, 8, '#eef6ff', 0.14);
        v.sparks(px, py, -hit.dir, 6, ['#ffffff', '#e2ebf8', '#a6d8f4']);
        this.sfx('snowPuff');
        const now = this.play.time || 0;
        if (this.coldSaid === undefined || now - this.coldSaid > 5) {
          this.coldSaid = now;
          v.label(this.x, this.y - 46, 'cold-proof', '#cfe8ff', true);
        }
        return 'shield';
      }
      if (this.shield > 0) {
        // the mana shield takes it; nothing gets through
        const px = this.x - hit.dir * 18, py = this.y - 18;
        v.ring(px, py, 2, 10, 2, 0.16, '#ffffff');
        v.burst(px, py, 6, 7, '#e6d6ff', 0.12);
        v.sparks(px, py, -hit.dir, 6, ['#ffffff', '#e6d6ff', '#b07cff', '#6a2fb8']);
        this.shieldFlash = 0.18;
        this.sfx('shieldPing');
        return 'shield';
      }
      if (this.state === 'block' && this.facesAttack(hit)) {
        const parryWindow = (this.kit.block.parry || 0) * s.parryWindow;
        if (parryWindow && this.stateTime <= parryWindow) {
          this.setAnim('parry', true);
          v.add(new NT.VFX.FramesType(NT.VFX.star(11, ['#ffffff', '#ffe27a', '#1b1420']), front.x, front.y, { fps: 20 }));
          v.ring(front.x, front.y, 4, 26, 3, 0.25, '#ffffff');
          v.burst(front.x, front.y, 10, 12, '#ffe27a', 0.2);
          v.label(this.x, this.y - 44, 'parry!', '#ffe27a', true);
          v.flash('#ffffff', 0.25, 0.08);
          this.sfx('parry');
          this.play.slowmo(0.22);
          if (this.hero.has('counter')) this.counterReady = true;
          this.setState('block');
          this.stateTime = 1; // the parry window is used up
          return 'parry';
        }
        const G = this.kit.block.guard;
        if (hit.harmless) {
          // nothing gets through (and it barely costs the guard anything)
          this.setAnim('blockHit', true);
          this.blockGlow = 1;
          v.sparks(front.x, front.y, -this.facing, 5, this.colors.spark);
          this.sfx(this.kit.block.sfx || 'block');
          this.guard -= G.hit * 0.4;
          this.guardFlash = 0.12;
          if (this.guard <= 0) this.breakGuard();
          return 'block';
        }
        if (hit.projectile && this.kit.block.deflect) {
          v.add(new NT.VFX.FramesType(NT.VFX.star(7, ['#ffffff', '#9cc2ff', '#1b1420']), front.x, front.y, { fps: 24 }));
          v.burst(front.x, front.y, 6, 9, '#cfe2ff', 0.14);
          this.sfx('deflect');
          this.setAnim('blockHit', true);
          this.blockGlow = 1;
          this.guard -= G.hit * 0.5; // deflecting is cheap
          this.guardFlash = 0.12;
          if (this.guard <= 0) this.breakGuard();
          return 'deflect';
        }
        const dmg = Math.max(1, Math.round(hit.amount * (1 - s.blockReduce)));
        this.hp = Math.max(1, this.hp - dmg);
        this.body.vx = hit.dir * (hit.kb || 60) * 0.5;
        this.setAnim('blockHit', true);
        this.blockGlow = 1;
        v.sparks(front.x, front.y, -this.facing, 8, this.colors.spark);
        v.number(front.x, front.y - 10, dmg, false);
        this.sfx(this.kit.block.sfx || 'block');
        this.guard -= (G.hit + hit.amount * G.perDmg) * (hit.chip || 1); // (bullets only chip at it)
        this.guardFlash = 0.15;
        if (this.guard <= 0) this.breakGuard();
        return 'block';
      }
      this.hurt(hit, hit.amount, s);
      return 'hurt';
    }

    hurt(hit, amount, s) {
      const v = this.play.vfx;
      this.hp = Math.max(0, this.hp - amount);
      this.body.vx = hit.dir * (hit.kb || 90);
      this.body.vy = -90;
      this.invuln = 0.6;
      this.hurtFlash = 0.25;
      this.move = null;
      this.ability = null; // knocked out of whatever move it was
      this.setState('hurt');
      this.setAnim('hurt', true);
      this.animRate = 1;
      v.impact(this.x - hit.dir * 2, this.y - 22, hit.dir, { size: 6, lines: 6, lineColor: '#ff9a8a', sparks: 6, sparkColors: ['#ffffff', '#ff9a8a', '#c84a3a'] });
      if (amount) v.number(this.x, this.y - 40, amount, false).color = '#ff9a8a';
      this.sfx(hit.sound || 'hurt');
      this.game.camera.shake(0.25);
      if (this.hp <= 0) this.knockOut(hit);
    }

    /** That's you done for (hit: what did it - by - and which way it knocked you, if it did). js/game/play/death.js takes it from here. */
    knockOut(hit = {}) {
      if (this.play.leaving || this.play.recalling) {
        this.hp = 1; // (halfway out of here already: it's a near thing, but you're gone)
        return;
      }
      this.hp = 0;
      this.move = null;
      this.ability = null;
      this.shield = 0;
      this.control = false;
      this.setState('ko');
      this.invuln = 99;
      this.play.death.start(hit);
    }

    // --- drawing ----------------------------------------------------------------------------

    render(ctx, ox, oy) {
      this.ox = ox;
      this.oy = oy;
      if (this.state === 'ability' && this.ability && this.ability.def.render) return this.ability.def.render(this, ctx, ox, oy, this.ability);
      const f = this.currentFrame();
      if (!f.canvas) return;
      if (this.invuln > 0 && this.state === 'hurt' && Math.floor(this.stateTime * 30) % 2) return;
      const x = this.x + ox, y = this.y + oy;
      this.rig.drawFrame(ctx, f, x, y);
      if (this.hurtFlash > 0) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, this.hurtFlash * 4);
        this.rig.drawFrame(ctx, this.rig.silhouette(f, '#ff6a5a'), x, y);
        ctx.restore();
      }
      if (this.flash > 0) this.rig.drawFrame(ctx, this.rig.silhouette(f, '#ffffff'), x, y);
    }

    /**
     * The guard meter over your head, drawn after the lighting. Each class has
     * its own: fist segments, a blade, an arrow shaft with fletching notches,
     * a rune bar. Shakes when it's nearly gone, goes red when it's broken.
     */
    renderMeter(ctx, ox, oy) {
      this.renderBreath(ctx, ox, oy);
      if (this.guardShow < 0.35) return;
      const G = this.kit.block.guard;
      const k = clamp(this.guard / this.guardMax(), 0, 1);
      const broken = this.guardBroken;
      const low = !broken && k < 0.3;
      const blink = Math.floor(this.play.time * 12) % 2 === 0;
      const jitter = (low && blink) || this.guardFlash > 0.2 ? (blink ? 1 : -1) : 0;
      const w = G.style === 'segments' ? 24 : 22;
      const x = Math.round(this.x + ox - w / 2 + 4) + jitter, y = Math.round(this.y + oy - 46 + (1 - this.guardShow) * 6);
      const ink = '#1b1420';
      const fill = broken ? '#6f6680' : this.colors.main, light = broken ? '#9a8f9e' : this.colors.light;
      const fw = Math.round(w * k);
      // a little shield in the class color
      ctx.fillStyle = ink;
      ctx.fillRect(x - 8, y - 2, 6, 7);
      ctx.fillStyle = broken && blink ? '#ff5a4a' : fill;
      ctx.fillRect(x - 7, y - 1, 4, 4);
      ctx.fillRect(x - 6, y + 3, 2, 1);
      ctx.fillStyle = light;
      ctx.fillRect(x - 7, y - 1, 4, 1);
      // the frame
      ctx.fillStyle = broken && blink ? '#ff5a4a' : this.guardFlash > 0 ? '#ffffff' : ink;
      ctx.fillRect(x - 1, y - 1, w + 2, 5);
      ctx.fillStyle = '#2a2233';
      ctx.fillRect(x, y, w, 3);
      switch (G.style) {
        case 'segments': // fighter: five chunky segments, each one a hit you can take
          for (let j = 0; j < 5; j++) {
            const sw = Math.round(clamp(k * 5 - j, 0, 1) * 4);
            if (sw <= 0) continue;
            ctx.fillStyle = fill;
            ctx.fillRect(x + j * 5, y, sw, 3);
            ctx.fillStyle = light;
            ctx.fillRect(x + j * 5, y, sw, 1);
          }
          ctx.fillStyle = ink;
          for (let j = 1; j < 5; j++) ctx.fillRect(x + j * 5 - 1, y, 1, 3);
          break;
        case 'blade': // sword holder: a blade with a point and a crossguard
          ctx.fillStyle = fill;
          ctx.fillRect(x, y, fw, 3);
          ctx.fillStyle = light;
          ctx.fillRect(x, y + 1, fw, 1);
          ctx.fillStyle = ink;
          ctx.fillRect(x + w + 1, y, 1, 3);
          ctx.fillStyle = k >= 1 ? light : '#2a2233';
          ctx.fillRect(x + w, y + 1, 1, 1);
          ctx.fillStyle = '#c9c4d6';
          ctx.fillRect(x - 2, y - 2, 1, 7);
          break;
        case 'notches': // archer: a shaft with fletching notches
          ctx.fillStyle = fill;
          ctx.fillRect(x, y, fw, 3);
          ctx.fillStyle = light;
          ctx.fillRect(x, y, fw, 1);
          ctx.fillStyle = '#2a2233';
          for (let j = 3; j < w; j += 4) ctx.fillRect(x + j, y + 2, 1, 1);
          break;
        default: // mage: a rune bar with a spark riding the edge
          ctx.fillStyle = fill;
          ctx.fillRect(x, y, fw, 3);
          ctx.fillStyle = light;
          for (let j = 0; j < fw; j += 3) ctx.fillRect(x + j, y + ((j / 3) % 2 ? 0 : 2), 1, 1);
          if (fw > 0 && !broken) {
            ctx.fillStyle = blink ? '#ffffff' : light;
            ctx.fillRect(x + fw - 1, y, 1, 3);
          }
      }
    }

    /** Your breath, under water: a row of bubbles over your head, popping one by one (flashing when it's nearly gone). */
    renderBreath(ctx, ox, oy) {
      if (this.breath > 0.999) return;
      const n = 8, left = Math.ceil(this.breath * n - 0.001);
      const low = this.breath < 0.3 && Math.floor(this.play.time * 8) % 2;
      const x0 = Math.round(this.x + ox - n * 2.5), y = Math.round(this.y + oy - this.body.h - 10);
      for (let k = 0; k < n; k++) {
        const x = x0 + k * 5;
        if (k < left) {
          ctx.fillStyle = '#1b1420';
          ctx.fillRect(x, y - 1, 4, 5);
          ctx.fillRect(x - 1, y, 6, 3);
          ctx.fillStyle = low ? '#ff9a8a' : '#9fdcf2';
          ctx.fillRect(x, y, 4, 3);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(x + 1, y, 1, 1);
        } else {
          ctx.fillStyle = '#4a7a9a';
          ctx.fillRect(x + 1, y + 1, 2, 1);
        }
      }
    }

    /** Emissive bits drawn after the lighting: the mana shield, the mage's barrier. */
    renderGlow(ctx, ox, oy) {
      if (this.shield > 0 && !(this.shield < 1 && Math.floor(this.shield * 14) % 2)) {
        // a bubble with a hex lattice, a bright rim and a glint running round it (flickers when it's about to go)
        const cx = Math.round(this.x + ox), cy = Math.round(this.y + oy - 16), r = 19;
        ctx.fillStyle = NT.Transitions.ditherStyle(ctx, Math.min(0.6, 0.14 + this.shieldFlash * 2), '#9a50e6');
        NT.VFX.fillRing(ctx, cx, cy, r, r);
        ctx.fillStyle = '#c9a2ff';
        for (let dy = -r + 3; dy <= r - 3; dy += 4) {
          for (let dx = -r + ((dy + r) % 8 ? 2 : 0); dx <= r; dx += 4) if (dx * dx + dy * dy < (r - 3) * (r - 3)) ctx.fillRect(cx + dx, cy + dy, 1, 1);
        }
        ctx.fillStyle = this.shieldFlash > 0 ? '#ffffff' : '#e6d6ff';
        NT.VFX.fillRing(ctx, cx, cy, r + 1, 1);
        const a = this.play.time * 3;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.round(cx + Math.cos(a) * r) - 1, Math.round(cy + Math.sin(a) * r) - 1, 2, 2);
      }
      if (this.state === 'block' && this.kit.block.barrier) {
        const f = this.facing;
        const cx = Math.round(this.x + ox + f * 7), cy = Math.round(this.y + oy - 17);
        const rx = 9, ry = 18;
        const k = this.blockGlow;
        const g = this.guard / this.guardMax(); // the barrier thins out as its meter runs down
        if (g < 0.3 && Math.floor(this.stateTime * 16) % 3 === 0) return;
        const half = (dy) => Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy / ry) * (dy / ry))));
        const open = Math.min(1, this.stateTime * 10); // grows out of the staff
        const r = Math.round(ry * open);
        // a half bubble of light, dithered, with a hex lattice and a bright rim
        ctx.fillStyle = NT.Transitions.ditherStyle(ctx, 0.12 + g * 0.18 + k * 0.4, '#9a50e6');
        for (let dy = -r; dy <= r; dy++) {
          const w = half(dy);
          if (w > 0) ctx.fillRect(f > 0 ? cx : cx - w, cy + dy, w, 1);
        }
        ctx.fillStyle = '#c9a2ff';
        for (let dy = -r + 2; dy <= r - 2; dy += 4) {
          const w = half(dy);
          for (let dx = (dy / 4) % 2 ? 2 : 0; dx < w - 1; dx += 4) ctx.fillRect(cx + f * dx, cy + dy, 1, 1);
        }
        ctx.fillStyle = k > 0.3 ? '#ffffff' : '#e6d6ff';
        for (let dy = -r; dy <= r; dy++) ctx.fillRect(cx + f * half(dy), cy + dy, 1, 1);
        const sy = Math.floor((this.stateTime * 46) % (ry * 2)) - ry;
        if (Math.abs(sy) < r) {
          ctx.fillStyle = '#ffffff';
          const w = half(sy);
          ctx.fillRect(f > 0 ? cx : cx - w, cy + sy, w, 1);
        }
      }
    }
  }

  Player.PHYS = PHYS;
  Player.KNOCKBACK = KNOCKBACK;
  NT.Player = Player;
})(window.NT);
