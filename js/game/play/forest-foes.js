/*
 * What lives in the greenever forest (art: js/art/forest-foes.js). Most of it's hiding, or pretending to be something else.
 *
 *   boar      snuffling about in the leaves, minding its own business. Then it sees you: it paws at the ground ('!')
 *             and comes straight at you, head down, as fast as it can. Hits don't stop it unless they're heavy ones (then
 *             it goes over). Jump it; or block it and it's the one seeing stars. It skids a good way past before it
 *             can turn round. In close it tosses you with its tusks.
 *   spider    up in the leaves over the path: all you can see of it is eyes (and the odd leaf it's knocked loose). Walk
 *             underneath and down it comes on its thread, right on top of you. Then it hangs there and spits web at you:
 *             caught in that you can hardly move (dash, or struggle, to tear it off). Hit it and the thread snaps: it
 *             comes down on its back. On the ground it scuttles about, crouches, and jumps at you.
 *   snapper   a pretty pink flower. Get close to it and it's a mouth on a stalk. It can't move: it lunges out and bites
 *             ('!': its jaws go wide), or spits seeds at you further off. Leave it alone and it's a flower again.
 *   raccoon   jumps out of a bush at you, and it isn't you it's after: it's your arrows. It grabs a few and is
 *             off with them over its head. Hit it and it drops them. (Leave it and it'll stop to gloat - and then get
 *             bored, and throw them away.) If you haven't got any it's a slap.
 *   stump     a tree stump, until you get near it. It was asleep. Slow, and very hard to stagger, like the frostlands'
 *             golem: up close it swings a branch at you; further off it stamps, and roots burst up out of the
 *             ground right where you are (the ground lifts first: keep moving) - or it roars, and giant pinecones
 *             come down out of the trees (a shadow on the ground, where each one's coming). Dead, it's a stump again.
 *
 * They're Enemy subclasses (js/game/play/enemies.js), by way of the frostlands' (it's the same out here: no end to it, only
 * something at your back). Where they turn up: js/game/states/forest-state.js, and backwoods-state.js.
 */
(function (NT) {
  'use strict';

  const { clamp, rand, pick, approach } = NT.Utils;
  const A = NT.ForestFoesArt;
  const W = NT.Config.width;
  const LEAFY = NT.Forest.LEAFY, EARTHY = NT.Forest.DEBRIS;
  const FUR = ['#a67b52', '#80573b', '#5c3c2b'], GREY = ['#b4b4b6', '#898992', '#3e3e4c'];
  const ICHOR = ['#e2ff9a', '#a8dc52', '#5f9c34'], PETALS = ['#ffb0c0', '#f07096', '#c83e6e'];
  const BARKY = ['#b8924e', '#8a6636', '#5a4130', '#3a2a22'], SILK = ['#ffffff', '#d2dae6', '#9aa6b8'];

  class ForestFoe extends NT.FrostFoes.FrostFoe {
    constructor(play, o, size) {
      super(play, o, size);
      this.landSound = 'grassLand';
      this.home = o.x;
    }

    /** (the light's from up on the right) */
    shadow(ctx, ox, oy, w) {
      const F = this.play.level.floor, k = Math.max(0.3, 1 - Math.max(0, F - this.y) / 90), ww = Math.round(w * k);
      ctx.fillStyle = NT.Transitions.ditherStyle(ctx, 0.4 * k + 0.12, '#12302c') || '#12302c';
      ctx.fillRect(Math.round(this.x - ww / 2 - 2 + ox), F - 1 + oy, ww, 2);
      ctx.fillRect(Math.round(this.x - ww / 2 - 1 + ox), F + 1 + oy, Math.max(1, ww - 4), 1);
    }

    puff(n, up, cols = LEAFY) {
      super.puff(n, up, cols);
    }

    /** Knocked about, or stunned: nothing it can do. */
    get helpless() {
      const s = this.state;
      return this.air || s === 'hurt' || s === 'down' || s === 'rise' || this.status.disabled;
    }

    /** On screen (so you'd hear it)? */
    get heard() {
      const sx = this.x - this.play.camX;
      return sx > -40 && sx < W + 40;
    }
  }

  // --- boars -----------------------------------------------------------------------------------

  const BOAR = { hp: 80, xp: 60, trot: 46, charge: 270, range: [62, 300], reach: 30 };

  class Boar extends ForestFoe {
    constructor(play, o) {
      super(play, o, { w: 28, h: 24, hp: BOAR.hp, xp: BOAR.xp });
      this.kind = 'boar';
      this.launchScale = 0.8;
      this.chargeCd = rand(0.2, 0.8);
      this.walked = 0;
      this.stepped = 0;
      this.phase = rand(0, 5);
      this.setState('idle');
    }

    /** Going flat out, it takes a heavy one to stop it: over it goes. */
    hit(h) {
      const charging = this.state === 'charge';
      super.hit(h);
      if (charging && this.state === 'hurt') {
        this.setState('down');
        this.body.vx = this.facing * 70;
        this.game.audio.play('boarHurt');
        this.play.vfx.dust(this.x, this.y, 10, { spread: 14, up: 18 });
      }
    }

    armored(h) {
      if (this.state !== 'charge' && this.state !== 'paw') return false;
      if (this.state === 'charge' && (h.heavy || h.crit)) return false;
      this.play.vfx.sparks(this.x, this.y - 14, -h.dir, 4, FUR);
      return true;
    }

    onAlert(silent) {
      this.setState(silent ? 'engage' : 'snort');
      this.game.audio.play('boarSnort');
      this.play.vfx.label(this.x, this.y - 40, '!', '#ffd84a', true);
    }

    onHurt() {
      this.game.audio.play('boarHurt');
      this.puff(3, 16, FUR);
    }

    onDie() {
      this.setState('dying');
      this.game.audio.play('boarDie');
      this.puff(12, 14);
    }

    updateDead(dt) {
      if (this.air) return;
      this.brake(dt, 500);
      this.fadeOut(1.4, 0.7);
    }

    think(dt) {
      const { p, dx, dist, dy } = this.target(), v = this.play.vfx, F = this.play.level.floor;
      this.chargeCd -= dt;
      if (this.shared(dt)) return;
      this.walked += Math.abs(this.body.vx) * dt;
      switch (this.state) {
        case 'idle': {
          // rooting about in the leaves: a bit here, a few steps, a bit there
          if (this.notices(220)) {
            this.alert();
            break;
          }
          const t = this.stateTime + this.phase, going = t % 5 > 3.4;
          if (going) {
            this.stepToward(this.home + (Math.floor(t / 5) % 2 ? 24 : -24), 15, dt);
            if (Math.abs(this.body.vx) > 1) this.facing = Math.sign(this.body.vx);
          } else {
            this.brake(dt);
            if (Math.random() < dt * 5) v.particles.spawn({ x: this.x + this.facing * 24, y: F - 1, vx: rand(-30, 30), vy: -rand(20, 60), ay: 260, life: rand(0.3, 0.6), colors: pick([LEAFY, EARTHY]), size: 1, floor: F, layer: 0 });
          }
          break;
        }
        case 'snort':
          this.brake(dt);
          this.faceTarget();
          if (this.stateTime > 0.5) this.setState('engage');
          break;
        case 'engage': {
          if (p.state === 'ko' || dist > 560) {
            this.brake(dt);
            break;
          }
          this.faceTarget();
          if (this.chargeCd <= 0 && dist > BOAR.range[0] && dist < BOAR.range[1] && Math.abs(dy) < 60) {
            this.setState('paw');
            this.game.audio.play('boarSnort');
            v.label(this.x, this.y - 40, '!', '#ff6a5a', true);
            break;
          }
          if (dist < BOAR.reach && Math.abs(dy) < 28 && this.attackCd <= 0) {
            this.setState('goreWind');
            break;
          }
          this.attackCd -= dt;
          // it wants a run-up
          let goal = this.x;
          if (dist > 200) goal = p.x - Math.sign(dx) * 150;
          else if (dist < 120 && this.chargeCd < 1.2) goal = p.x - Math.sign(dx) * 130;
          this.stepToward(goal, BOAR.trot, dt);
          break;
        }
        case 'paw':
          // scraping at the ground: here it comes
          this.brake(dt);
          if (this.stateTime < 0.5) this.faceTarget();
          if (Math.random() < dt * 22) v.particles.spawn({ x: this.x + this.facing * 8, y: F - 1, vx: -this.facing * rand(30, 100), vy: -rand(20, 80), ay: 320, life: rand(0.3, 0.6), colors: EARTHY, size: pick([1, 1, 2]), floor: F, layer: 0 });
          if (this.stateTime > 0.7) {
            this.setState('charge');
            this.game.audio.play('boarCharge');
            v.dust(this.x - this.facing * 12, this.y, 8, { spread: 10, up: 18 });
          }
          break;
        case 'charge': {
          this.body.vx = approach(this.body.vx, this.facing * BOAR.charge, 1100 * dt);
          if (this.walked - this.stepped > 30) {
            this.stepped = this.walked;
            if (this.heard) this.game.audio.play('boarStep');
            v.dust(this.x - this.facing * 10, this.y, 3, { spread: 8, up: 12 });
          }
          const r = this.strike([-6, -22, 32, 20], { amount: 14, kb: 250 });
          if (r === 'hurt') p.body.vy = -260; // (tossed)
          if (r === 'hurt' || r === 'block' || r === 'shield') {
            this.game.audio.play('boarHit');
            this.game.camera.shake(0.35);
            v.impact(p.x - this.facing * 4, p.y - 14, this.facing, { size: 8, lines: 8, sparks: 7, sparkColors: ['#ffffff', '#fff6dc', '#a67b52'] });
          }
          if (r === 'block' || r === 'shield') {
            this.daze(); // (it was like running into a tree)
            break;
          }
          if (this.x <= this.play.level.minX + 6 && this.facing < 0) {
            // (it has run into a tree)
            this.game.audio.play('boarHit');
            this.game.camera.shake(0.4);
            this.puff(16, 40);
            this.daze();
            break;
          }
          if ((this.x - p.x) * this.facing > 70 || this.stateTime > 1.6) {
            this.setState('skid');
            this.game.audio.play('grassScrape');
          }
          break;
        }
        case 'skid':
          this.brake(dt, 480);
          if (Math.abs(this.body.vx) > 40 && Math.random() < dt * 30) v.dust(this.x + this.facing * 10, this.y, 1, { spread: 6, up: 12 });
          if (this.stateTime > 0.85) this.setState('engage');
          if (this.state === 'engage') this.chargeCd = rand(1.1, 2);
          break;
        case 'goreWind':
          this.brake(dt);
          if (this.stateTime > 0.3) this.setState('gore');
          break;
        case 'gore': {
          this.brake(dt);
          if (this.stateTime < 0.14) {
            const r = this.strike([0, -30, 34, 28], { amount: 9, kb: 110 });
            if (r === 'hurt') p.body.vy = -220;
            if (r === 'hurt' || r === 'block') this.game.audio.play('boarHit');
          }
          if (this.stateTime > 0.5) {
            this.setState('engage');
            this.attackCd = rand(0.8, 1.4);
            this.chargeCd = Math.max(this.chargeCd, 0.5);
          }
          break;
        }
        default:
          this.setState('engage');
      }
    }

    daze() {
      this.body.vx = -this.facing * 60;
      this.chargeCd = rand(1, 1.6);
      this.setState('engage');
      this.status.apply({ stun: 1.5 });
    }

    pose() {
      const s = this.state, sp = Math.abs(this.body.vx);
      if ((this.dead && !this.air) || s === 'down') return { mode: 'dead' };
      if (this.helpless) return { mode: 'hurt' };
      if (s === 'paw') return { mode: 'paw', step: Math.floor(this.stateTime * 14) };
      if (s === 'charge') return { mode: 'charge', step: Math.floor(this.walked / 9) };
      if (s === 'skid') return { mode: sp > 20 ? 'skid' : 'stand' };
      if (s === 'goreWind') return { mode: 'root' };
      if (s === 'gore') return { mode: 'skid' };
      if (sp > 1) return { mode: 'walk', step: Math.floor(this.walked / 4) };
      return { mode: s === 'idle' && this.stateTime % 1.6 < 1.2 ? 'root' : 'stand' };
    }

    render(ctx, ox, oy) {
      if (this.gone) return;
      this.shadow(ctx, ox, oy, 34);
      if (this.state === 'charge' && Math.abs(this.body.vx) > 160) {
        ctx.fillStyle = 'rgba(255, 255, 230, 0.5)';
        const x = Math.round(this.x + ox - this.facing * 24), y = Math.round(this.y + oy);
        for (let i = 0; i < 4; i++) ctx.fillRect(this.facing > 0 ? x - 8 - i * 3 : x + i * 3, y - 24 + i * 6, 8 + (i % 2) * 5, 1);
      }
      this.draw(ctx, A.boar(this.pose())[this.facing], ox, oy, this.dead ? clamp(1 - (this.deadTime - 1.4) / 0.7, 0, 1) : 1);
    }
  }

  // --- spiders ---------------------------------------------------------------------------------

  // lair: how far down the screen it sits up in the leaves; hang: how high its middle hangs over the ground
  const SPIDER = { hp: 55, xp: 55, lair: 26, hang: 35, under: 30, scuttle: 74, keep: [64, 124], leap: [40, 150], spit: [70, 250] };

  /** A ball of web, spat at you. It hardly hurts - but you're stuck in it (the forest state's webUp). */
  class Web extends NT.Projectiles.Bullet {
    constructor(play, shooter, x, y, tx, ty) {
      super(play, shooter, x, y, Math.atan2(ty - y, tx - x), { speed: 215, dmg: 4 });
      this.hurtSound = 'webStick';
      this.wallSound = 'webStick';
    }

    /** held: you blocked it (then it's only a mess). */
    spark(x, y, held) {
      const v = this.play.vfx, F = this.play.level.floor;
      if (this.hostile && !held && this.play.webUp) this.play.webUp();
      for (let i = 0; i < 9; i++) v.particles.spawn({ x, y: Math.min(y, F - 1), vx: rand(-70, 70), vy: -rand(10, 90), ay: 260, drag: 2, life: rand(0.3, 0.7), colors: SILK, size: pick([1, 1, 2]), floor: F - 1, layer: 1 });
    }

    render(ctx, ox, oy) {
      // (the thread it's on, trailing off behind it)
      const len = Math.hypot(this.vx, this.vy) || 1;
      ctx.fillStyle = 'rgba(226, 234, 246, 0.6)';
      for (let i = 4; i < 18; i += 2) ctx.fillRect(Math.round(this.x - (this.vx / len) * i + ox), Math.round(this.y - (this.vy / len) * i + oy), 1, 1);
      ctx.drawImage(A.web(Math.floor(this.time * 14)), Math.round(this.x + ox - 5), Math.round(this.y + oy - 5));
    }

    renderGlow() {}
  }

  class Spider extends ForestFoe {
    constructor(play, o) {
      super(play, o, { w: 24, h: 20, hp: SPIDER.hp, xp: SPIDER.xp });
      this.kind = 'spider';
      this.hidden = true; // (up in the leaves)
      this.thread = false; // hanging on it
      this.spitCd = rand(0.3, 0.6);
      this.leapCd = rand(0.5, 1.2);
      this.hung = 0; // how long it's been hanging there
      this.spat = 0;
      this.walked = 0;
      this.setState('lurk');
    }

    get hangY() {
      return this.play.level.floor - SPIDER.hang;
    }

    hurtbox() {
      if (!this.thread) return super.hurtbox();
      return { x: this.x - 14, y: this.y - 22, w: 28, h: 44 };
    }

    /** On its thread it goes where that goes. */
    physics(dt) {
      const b = this.body;
      if (!this.hidden && !this.thread) {
        super.physics(dt);
        return;
      }
      b.vx = 0;
      b.vy = 0;
      b.onGround = false;
      if (this.hidden) return;
      const down = this.state === 'drop' ? Math.min(1, this.stateTime / 0.3) : 1;
      b.y = SPIDER.lair + (this.hangY - SPIDER.lair) * down * down + (down === 1 ? Math.round(Math.sin(this.stateTime * 3.1) * 2) : 0);
      b.x = this.home + Math.sin(this.stateTime * 1.7) * (down === 1 ? 6 : 0);
    }

    /** Hit while it's hanging there, the thread goes: down it comes, on its back. */
    hit(h) {
      if (this.thread) this.snap();
      super.hit(h);
    }

    snap() {
      const v = this.play.vfx;
      this.thread = false;
      this.air = true;
      this.downed = true;
      this.setState('air');
      this.game.audio.play('webTear');
      for (let y = 10; y < this.y - 20; y += 9) v.particles.spawn({ x: this.x + rand(-1, 1), y, vx: rand(-16, 16), vy: rand(10, 50), ay: 90, drag: 1, life: rand(0.5, 1), colors: SILK, size: 1, layer: 1 });
    }

    onAlert(silent) {
      if (this.thread || !this.hidden) return;
      // down onto whoever's under it
      this.hidden = false;
      this.thread = true;
      this.body.y = SPIDER.lair;
      this.setState('drop');
      this.game.audio.play('spiderDrop');
      this.leafLoose(8);
    }

    onHurt() {
      this.game.audio.play('spiderHurt');
      this.puff(4, 14, ICHOR);
    }

    onDie() {
      if (this.thread) {
        this.snap();
        return;
      }
      this.setState('dying');
      this.game.audio.play('spiderDie');
      this.puff(12, 12, ICHOR);
    }

    updateDead(dt) {
      if (this.air) return;
      this.brake(dt, 500);
      this.fadeOut(1.3, 0.7);
    }

    /** Leaves it knocks loose, up there. */
    leafLoose(n) {
      for (let i = 0; i < n; i++) this.play.vfx.particles.spawn({ x: this.home + rand(-16, 16), y: SPIDER.lair + rand(0, 10), vx: rand(-10, 6), vy: rand(30, 60), life: rand(3, 5), sprite: NT.ForestArt.leaf(Math.floor(rand(0, 4)), i), wobble: 6, wobbleSpeed: rand(1.6, 3), floor: this.play.level.floor, layer: 1 });
    }

    think(dt) {
      const { p, dx, dist, dy } = this.target(), v = this.play.vfx;
      this.spitCd -= dt;
      this.leapCd -= dt;
      this.attackCd -= dt;
      if (this.thread) this.hung += dt;
      if (this.shared(dt)) return;
      this.walked += Math.abs(this.body.vx) * dt;
      switch (this.state) {
        case 'lurk':
          // (something up there's moving about)
          if (dist < 240 && Math.random() < dt * 0.9) this.leafLoose(1);
          if (dist < SPIDER.under && this.notices(SPIDER.under)) this.alert();
          break;
        case 'drop':
          // ...right on top of you
          if (this.stateTime > 0.14) {
            const r = this.strike([-13, -12, 26, 36], { amount: 8, kb: 120, dir: dx >= 0 ? 1 : -1 });
            if (r === 'hurt') v.impact(p.x, p.y - 30, this.facing, { size: 6, lines: 6, sparks: 5, sparkColors: ['#ffffff', '#9682ba', '#e2ff9a'] });
          }
          if (this.stateTime > 0.3) {
            this.setState('hang');
            v.label(this.x, this.y - 34, '!', '#ff8a5a', true);
          }
          break;
        case 'hang':
          this.faceTarget();
          if (p.state === 'ko') break;
          if (dist > SPIDER.spit[1] + 20 || this.spat >= 3 || this.hung > 9) {
            this.letGo();
          } else if (dist < 24 && this.attackCd <= 0) {
            this.setState('hangBite'); // (you're still standing there?)
            this.game.audio.play('spiderHiss');
          } else if (this.spitCd <= 0 && dist >= 24) {
            this.setState('hangSpit');
            this.game.audio.play('spiderHiss');
          }
          break;
        case 'hangBite':
          if (this.stateTime > 0.4) {
            const r = this.strike([-16, -8, 32, 38], { amount: 7, kb: 110, dir: dx >= 0 ? 1 : -1 });
            if (r === 'hurt' || r === 'block') v.impact(p.x, p.y - 26, this.facing, { size: 6, lines: 6, sparks: 5, sparkColors: ['#ffffff', '#9682ba', '#e2ff9a'] });
          }
          if (this.stateTime > 0.6) {
            this.setState('hang');
            this.attackCd = rand(0.8, 1.4);
          }
          break;
        case 'hangSpit':
          this.faceTarget();
          if (this.stateTime > 0.42) {
            this.spit(this.x + this.facing * 4, this.y + 10);
            this.setState('hang');
          }
          break;
        case 'fall':
          if (this.body.onGround) {
            this.setState('land');
            this.game.audio.play('grassLand');
            v.dust(this.x, this.y, 6, { spread: 12, up: 12 });
          }
          break;
        case 'engage': {
          if (p.state === 'ko' || dist > 560) {
            this.brake(dt);
            break;
          }
          this.faceTarget();
          if (this.leapCd <= 0 && dist > SPIDER.leap[0] && dist < SPIDER.leap[1] && Math.abs(dy) < 40) {
            this.setState('crouch');
            this.game.audio.play('spiderHiss');
            v.label(this.x, this.y - 32, '!', '#ff6a5a', true);
            break;
          }
          if (this.spitCd <= 0 && dist > SPIDER.spit[0] && dist < SPIDER.spit[1]) {
            this.setState('spit');
            this.game.audio.play('spiderHiss');
            break;
          }
          let goal = this.x;
          if (dist > SPIDER.keep[1]) goal = p.x - Math.sign(dx) * SPIDER.keep[0];
          else if (dist < SPIDER.keep[0] - 16) goal = p.x - Math.sign(dx) * SPIDER.keep[0];
          this.stepToward(goal, SPIDER.scuttle * (dist > 200 ? 1.5 : 1), dt);
          break;
        }
        case 'crouch':
          this.brake(dt);
          this.faceTarget();
          if (this.stateTime > 0.42) {
            this.setState('leap');
            this.body.vx = this.facing * clamp(dist * 2.1, 130, 270);
            this.body.vy = -270;
            this.body.onGround = false;
            this.game.audio.play('spiderLeap');
            v.dust(this.x, this.y, 5, { spread: 10, up: 12 });
          }
          break;
        case 'leap': {
          const r = this.strike([-6, -20, 30, 20], { amount: 10, kb: 130 });
          if (r === 'hurt' || r === 'block') v.impact(p.x - this.facing * 4, p.y - 14, this.facing, { size: 6, lines: 6, sparks: 5, sparkColors: ['#ffffff', '#9682ba', '#ff9a8a'] });
          if ((this.stateTime > 0.08 && this.body.onGround) || this.stateTime > 1.6) {
            this.setState('settle');
            v.dust(this.x, this.y, 5, { spread: 10, up: 10 });
          }
          break;
        }
        case 'settle':
          this.brake(dt, 700);
          if (this.stateTime > 0.5) {
            this.setState('engage');
            this.leapCd = rand(1.8, 3);
          }
          break;
        case 'spit':
          this.brake(dt);
          this.faceTarget();
          if (this.stateTime > 0.45) {
            this.spit(this.x + this.facing * 10, this.y - 14);
            this.setState('settle');
          }
          break;
        default:
          this.setState('engage');
      }
    }

    spit(x, y) {
      const p = this.play.player;
      this.play.projectiles.push(new Web(this.play, this, x, y, p.x + p.body.vx * 0.2, p.y - 17));
      this.game.audio.play('webSpit');
      this.spitCd = rand(1.5, 2.2) + (this.thread ? 0 : 1.6);
      this.spat++;
    }

    /** Enough of hanging about: down onto the ground. */
    letGo() {
      this.thread = false;
      this.body.y += 10;
      this.body.vy = 40;
      this.setState('fall');
      this.spitCd = rand(1, 2);
    }

    pose() {
      const s = this.state, t = this.stateTime;
      if ((this.dead && !this.air) || s === 'down') return { mode: 'dead' };
      if (this.thread) return { mode: 'hang', step: s === 'hangSpit' || s === 'hangBite' ? Math.floor(t * 18) : s === 'drop' ? 2 : Math.floor(t * 4) };
      if (this.helpless) return { mode: 'hurt' };
      if (s === 'crouch') return { mode: 'crouch' };
      if (s === 'leap' || s === 'fall') return { mode: 'leap' };
      if (s === 'spit') return { mode: 'spit' };
      if (Math.abs(this.body.vx) > 1) return { mode: 'walk', step: Math.floor(this.walked / 5) };
      return { mode: 'stand' };
    }

    render(ctx, ox, oy) {
      if (this.gone) return;
      this.renderLair(ctx, ox, oy);
      if (this.hidden) return;
      this.shadow(ctx, ox, oy, 26);
      if (this.thread) {
        ctx.fillStyle = 'rgba(232, 238, 248, 0.75)';
        const x = Math.round(this.x + ox), x0 = Math.round(this.home + ox), y1 = Math.round(this.y - 16 + oy);
        for (let y = 0; y < y1; y++) ctx.fillRect(Math.round(x0 + ((x - x0) * y) / Math.max(1, y1)), y, 1, 1);
      }
      this.draw(ctx, A.spider(this.pose())[this.facing], ox, oy, this.dead ? clamp(1 - (this.deadTime - 1.3) / 0.7, 0, 1) : 1);
    }

    /** Where it was, up there - or is: then there are eyes in it (they blink). */
    renderLair(ctx, ox, oy) {
      const x = Math.round(this.home + ox), y = SPIDER.lair + oy, t = this.play.time + this.home;
      ctx.save();
      if (this.dead) ctx.globalAlpha = clamp(1 - (this.deadTime - 1.3) / 0.7, 0, 1);
      ctx.drawImage(A.lair(), x - 26, y - 18);
      ctx.restore();
      if (!this.hidden || t % 3.7 < 0.14) return;
      ctx.fillStyle = '#ff5a4a';
      for (const [dx, dy] of [[-4, 0], [2, 0], [-6, -3], [5, -3]]) ctx.fillRect(x + dx, y + dy, dy ? 1 : 2, dy ? 1 : 2);
    }
  }

  // --- snappers --------------------------------------------------------------------------------

  const SNAPPER = { hp: 65, xp: 55, wake: 70, reach: 50, spit: [58, 230] };

  /** A seed, spat at you in an arc. */
  class Seed extends NT.FrostFoes.Snowball {
    constructor(...args) {
      super(...args);
      this.hurtSound = 'seedHit';
    }

    spark(x, y) {
      const v = this.play.vfx, F = this.play.level.floor;
      for (let i = 0; i < 6; i++) v.particles.spawn({ x, y: Math.min(y, F - 1), vx: rand(-60, 60), vy: -rand(30, 110), ay: 420, life: rand(0.3, 0.6), colors: ['#d8a85a', '#96682e', '#fff0c0'], size: 1, floor: F - 1, layer: 1 });
      this.play.game.audio.play('seedHit');
    }

    render(ctx, ox, oy) {
      ctx.drawImage(A.seed(), Math.round(this.x + ox - 3), Math.round(this.y + oy - 3));
    }
  }

  class Snapper extends ForestFoe {
    constructor(play, o) {
      super(play, o, { w: 18, h: 44, hp: SNAPPER.hp, xp: SNAPPER.xp });
      this.kind = 'snapper';
      this.spitCd = rand(0.8, 1.6);
      this.away = 0;
      this.setState('bud'); // (what a lovely flower)
    }

    hurtbox() {
      const s = this.state, f = this.facing;
      if (s === 'bud') return { x: this.x - 8, y: this.y - 27, w: 16, h: 27 };
      if (s === 'bite') return { x: this.x + (f > 0 ? -4 : -42), y: this.y - 34, w: 46, h: 34 };
      return { x: this.x - 11, y: this.y - 56, w: 24, h: 56 };
    }

    /** It has roots: it isn't going anywhere. */
    hit(h) {
      super.hit(Object.assign({}, h, { launch: 0, knockback: null, kb: 0 }));
    }

    physics(dt) {
      super.physics(dt);
      this.body.x = this.home;
      this.body.vx = 0;
    }

    onAlert() {
      this.setState('sprout');
      this.away = 0;
      this.game.audio.play('snapperWake');
      this.play.vfx.label(this.x, this.y - 46, '!', '#ff8ab0', true);
      this.puff(10, 16);
    }

    onHurt() {
      this.game.audio.play('snapperHurt');
      this.puff(4, 44, PETALS);
    }

    onDie() {
      this.setState('dying');
      this.game.audio.play('snapperDie');
      this.puff(18, 44, PETALS);
    }

    updateDead() {
      this.fadeOut(1.6, 0.8);
    }

    think(dt) {
      const { p, dist, dy } = this.target(), v = this.play.vfx;
      this.spitCd -= dt;
      if (this.shared(dt)) return;
      switch (this.state) {
        case 'bud':
          if (this.notices(SNAPPER.wake)) this.alert();
          break;
        case 'sprout':
          this.faceTarget();
          if (this.stateTime > 0.42) this.setState('engage');
          break;
        case 'engage':
          this.faceTarget();
          // nobody about? a flower, then
          this.away = dist > 320 || p.state === 'ko' ? this.away + dt : 0;
          if (this.away > 2.5) {
            this.setState('bud');
            this.alerted = false;
            break;
          }
          this.attackCd -= dt;
          if (dist < SNAPPER.reach && Math.abs(dy) < 56 && this.attackCd <= 0) {
            this.setState('open');
            this.game.audio.play('snapperOpen');
            v.label(this.x, this.y - 66, '!', '#ff6a5a', true);
          } else if (this.spitCd <= 0 && dist > SNAPPER.spit[0] && dist < SNAPPER.spit[1]) {
            this.setState('aim');
            this.game.audio.play('snapperOpen');
          }
          break;
        case 'open':
          if (this.stateTime < 0.3) this.faceTarget();
          if (this.stateTime > 0.45) {
            this.setState('bite');
            this.game.audio.play('snapperBite');
          }
          break;
        case 'bite':
          if (this.stateTime < 0.14) {
            const r = this.strike([4, -36, 44, 34], { amount: 13, kb: 170 });
            if (r === 'hurt') v.label(p.x, p.y - 48, 'chomp.', '#ff8ab0', true);
            if (r === 'hurt' || r === 'block') v.impact(p.x - this.facing * 4, p.y - 18, this.facing, { size: 7, lines: 7, sparks: 6, sparkColors: ['#ffffff', '#ffb0c0', '#c83e6e'] });
          }
          if (this.stateTime > 0.55) {
            this.setState('engage');
            this.attackCd = rand(0.7, 1.2);
            this.spitCd = Math.max(this.spitCd, 0.6);
          }
          break;
        case 'aim':
          this.faceTarget();
          if (this.stateTime > 0.45) {
            this.setState('spit');
            this.game.audio.play('snapperSpit');
            for (const lead of [0.1, 0.45]) this.play.projectiles.push(new Seed(this.play, this, this.x + this.facing * 16, this.y - 46, p.x + p.body.vx * lead + (lead > 0.2 ? this.facing * 18 : 0), p.y - 12));
          }
          break;
        case 'spit':
          if (this.stateTime > 0.4) {
            this.setState('engage');
            this.spitCd = rand(1.9, 3);
          }
          break;
        default:
          this.setState('engage');
      }
    }

    pose() {
      const s = this.state, t = this.stateTime;
      if (this.dead) return { mode: 'dead' };
      if (this.helpless) return { mode: 'hurt' };
      if (s === 'bud') return { mode: 'bud' };
      if (s === 'sprout') return { mode: t < 0.16 ? 'rise' : 'open' };
      if (s === 'open' || s === 'aim') return { mode: 'open' };
      if (s === 'bite') return { mode: t < 0.3 ? 'bite' : 'up' };
      if (s === 'spit') return { mode: t < 0.22 ? 'spit' : 'up' };
      return { mode: 'up', step: Math.floor(t * 4) };
    }

    render(ctx, ox, oy) {
      if (this.gone) return;
      this.shadow(ctx, ox, oy, 24);
      this.draw(ctx, A.snapper(this.pose())[this.facing], ox, oy, this.dead ? clamp(1 - (this.deadTime - 1.6) / 0.8, 0, 1) : 1);
    }
  }

  // --- raccoons --------------------------------------------------------------------------------

  // takes: how many arrows; bored: seconds of gloating before it throws them away
  const RACCOON = { hp: 40, xp: 45, pop: 62, run: 168, flee: 132, prowl: 70, keep: [70, 120], takes: 3, bored: 5 };

  class Raccoon extends ForestFoe {
    constructor(play, o) {
      super(play, o, { w: 18, h: 22, hp: RACCOON.hp, xp: RACCOON.xp });
      this.kind = 'raccoon';
      this.hidden = true; // (in a bush, somewhere about here)
      this.loot = 0; // arrows it has of yours
      this.grabCd = 0;
      this.walked = 0;
      this.launchScale = 1.1;
      this.setState('lurk');
    }

    /** (up on its hind legs, it's as tall as that) */
    hurtbox() {
      if (!this.loot && this.state !== 'engage') return super.hurtbox();
      return { x: this.x - 10, y: this.y - 34, w: 20, h: 34 };
    }

    onAlert() {
      if (!this.hidden) return;
      // out of the nearest bush
      const play = this.play, b = play.level.rustle(this.x, play.camX, 1);
      this.hidden = false;
      if (b) this.body.x = b.x;
      this.body.y = play.level.floor - 8;
      this.body.vx = Math.sign(play.player.x - this.x) * 70;
      this.body.vy = -250;
      this.body.onGround = false;
      this.faceTarget();
      this.setState('pop');
      this.game.audio.play('raccoonPop');
      play.vfx.label(this.x, this.y - 46, '!', '#ffd84a', true);
      this.puff(16, 24);
    }

    onHurt() {
      this.game.audio.play('raccoonHurt');
      this.puff(4, 18, GREY);
    }

    onDie() {
      this.setState('dying');
      this.game.audio.play('raccoonDie');
    }

    hit(h) {
      super.hit(h);
      this.drop();
    }

    updateDead(dt) {
      if (this.air) return;
      this.brake(dt, 400);
      this.fadeOut(1.3, 0.7);
    }

    /** Yours. It wants them. */
    grab() {
      const hero = this.play.hero, n = Math.min(RACCOON.takes, hero.arrows || 0);
      if (!n) {
        this.play.vfx.label(this.x, this.y - 34, 'no arrows?!', '#ff9a8a', true);
        return;
      }
      hero.arrows -= n;
      this.loot = n;
      this.play.vfx.label(this.x, this.y - 40, 'yoink!', '#ffd84a', true);
      this.game.audio.play('raccoonYoink');
    }

    /** Whatever it had of yours, all over the ground. */
    drop() {
      if (!this.loot) return;
      for (let i = 0; i < this.loot; i++) this.play.dropArrow(this.x + (i - (this.loot - 1) / 2) * 9, this.y - 30, i % 2 ? 1 : -1, Math.PI / 2 + rand(-0.7, 0.7));
      this.loot = 0;
      this.game.audio.play('quiverRattle');
    }

    think(dt) {
      const { p, dx, dist, dy } = this.target(), v = this.play.vfx;
      this.grabCd -= dt;
      if (this.shared(dt)) return;
      this.walked += Math.abs(this.body.vx) * dt;
      switch (this.state) {
        case 'lurk':
          if (this.notices(RACCOON.pop)) this.alert();
          break;
        case 'pop':
          if (this.stateTime > 0.1 && this.body.onGround) {
            this.setState('engage');
            this.grabCd = 0.35;
            v.dust(this.x, this.y, 4, { spread: 8, up: 10 });
          }
          break;
        case 'engage': {
          if (p.state === 'ko' || dist > 560) {
            this.brake(dt);
            break;
          }
          this.faceTarget();
          if (this.grabCd <= 0 && Math.abs(dy) < 40) {
            this.setState('dart');
            this.game.audio.play('raccoonHehe');
            break;
          }
          let goal = this.x;
          if (dist > RACCOON.keep[1]) goal = p.x - Math.sign(dx) * RACCOON.keep[0];
          else if (dist < RACCOON.keep[0]) goal = p.x - Math.sign(dx) * (RACCOON.keep[0] + 16);
          this.stepToward(goal, RACCOON.prowl, dt);
          break;
        }
        case 'dart':
          // straight at your quiver
          this.faceTarget();
          this.stepToward(p.x, RACCOON.run, dt);
          if (dist < 52) {
            this.setState('leap');
            this.body.vx = this.facing * 230;
            this.body.vy = -170;
            this.body.onGround = false;
          } else if (this.stateTime > 2.6) {
            this.setState('engage');
            this.grabCd = rand(0.8, 1.4);
          }
          break;
        case 'leap': {
          const r = this.strike([-4, -24, 24, 24], { amount: this.play.hero.arrows > 0 ? 3 : 7, kb: 60 });
          if (r === 'hurt') this.grab();
          if (r === 'block' || r === 'shield') this.body.vx *= -0.5; // (off your guard, and back)
          if ((this.stateTime > 0.08 && this.body.onGround) || this.stateTime > 1.4) {
            this.setState(this.loot ? 'flee' : 'engage');
            this.grabCd = rand(1.4, 2.4);
          }
          break;
        }
        case 'flee': {
          // off with them, over its head
          const away = this.x >= p.x ? 1 : -1, stuck = away < 0 && this.x < this.play.level.minX + 40;
          this.facing = stuck ? 1 : away;
          this.stepToward(this.x + this.facing * 90, RACCOON.flee, dt);
          if ((this.stateTime > 1.2 && dist > 210) || this.stateTime > 4) {
            this.setState('gloat');
            this.game.audio.play('raccoonHehe');
            v.label(this.x, this.y - 48, 'hehe', '#ffd84a', true);
          }
          break;
        }
        case 'gloat':
          this.brake(dt);
          this.faceTarget();
          if (dist < 120) {
            this.setState('flee');
          } else if (this.stateTime > RACCOON.bored) {
            // ...what does it want with arrows, anyway?
            this.drop();
            v.label(this.x, this.y - 40, 'meh.', '#c9c4d6', true);
            this.setState('engage');
            this.grabCd = rand(1.4, 2.2);
          }
          break;
        default:
          this.setState(this.loot ? 'flee' : 'engage');
      }
    }

    pose() {
      const s = this.state;
      if (this.dead && !this.air) return { mode: 'dead' };
      if (this.helpless) return { mode: 'hurt' };
      if (s === 'pop' || s === 'leap') return { mode: 'leap' };
      if (this.loot) return { mode: 'carry', arrows: this.loot, step: s === 'gloat' ? Math.floor(this.stateTime * 6) : Math.floor(this.walked / 7) };
      if (Math.abs(this.body.vx) > 1) return { mode: 'run', step: Math.floor(this.walked / 7) };
      return { mode: 'stand' };
    }

    render(ctx, ox, oy) {
      if (this.gone || this.hidden) return;
      this.shadow(ctx, ox, oy, 18);
      const hop = this.state === 'gloat' ? Math.round(Math.abs(Math.sin(this.stateTime * 9)) * 3) : 0;
      this.draw(ctx, A.raccoon(this.pose())[this.facing], ox, oy, this.dead ? clamp(1 - (this.deadTime - 1.3) / 0.7, 0, 1) : 1, hop);
    }
  }

  // --- the stump -------------------------------------------------------------------------------

  const STUMP = { hp: 230, xp: 170, wake: 84, walk: 18, reach: 54, stamp: [50, 260], poise: 4 };
  const BUSY = new Set(['wake', 'windup', 'sweep', 'raise', 'roar']); // (nothing staggers it, or lifts it)
  const SAYS = {
    wake: ['i was asleep.', 'who\'s standing on my roots?', 'two hundred years i\'ve been trying to sleep.', 'five more minutes. no? fine.', 'you\'re on my moss.'],
    die: ['...back to sleep, then.', 'finally. some quiet.', 'timber.', 'wake me in spring.'],
  };

  /** Roots bursting up out of the ground one after another, each right where you were about to be. (The ground lifts first.) */
  class Roots {
    constructor(play, by, n = 4) {
      this.play = play;
      this.by = by; // (the stump whose they are)
      this.hostile = true;
      this.time = 0;
      this.left = n;
      this.next = 0.05;
      this.list = [];
    }

    update(dt) {
      const p = this.play.player, F = this.play.level.floor, v = this.play.vfx, au = this.play.game.audio;
      this.time += dt;
      if (this.left > 0 && this.time >= this.next) {
        this.left--;
        this.next = this.time + 0.46;
        this.list.push({ x: Math.max(this.play.level.minX + 8, p.x + p.body.vx * 0.2), at: this.time + 0.55, h: 24 + Math.floor(rand(0, 7)), seed: Math.floor(rand(0, 99)), up: false, hit: false });
        au.play('rootRumble');
      }
      let live = this.left > 0;
      for (const r of this.list) {
        const t = this.time - r.at;
        if (t < 1) live = true;
        if (t < 0) {
          if (Math.random() < dt * 40) v.particles.spawn({ x: r.x + rand(-9, 9), y: F - 1, vx: rand(-20, 20), vy: -rand(20, 80), ay: 360, life: rand(0.2, 0.45), colors: EARTHY, size: pick([1, 1, 2]), floor: F, layer: 1 });
          continue;
        }
        if (!r.up) {
          r.up = true;
          au.play('rootBurst');
          this.play.game.camera.shake(0.12);
          for (let k = 0; k < 10; k++) v.particles.spawn({ x: r.x + rand(-5, 5), y: F - rand(0, 8), vx: rand(-80, 80), vy: -rand(80, 210), ay: 560, life: rand(0.4, 0.8), colors: EARTHY, size: pick([1, 1, 2]), floor: F, layer: 1 });
        }
        if (!r.hit && t < 0.16 && p.state !== 'ko' && Math.abs(p.x - r.x) < 11 && p.y > F - r.h * 0.6) {
          r.hit = true;
          const res = p.takeHit({ amount: 12, dir: p.x >= r.x ? 1 : -1, kb: 80, by: this.by });
          if (res === 'hurt') p.body.vy = -300;
        }
      }
      return live;
    }

    render(ctx, ox, oy) {
      const F = this.play.level.floor;
      for (const r of this.list) {
        const t = this.time - r.at;
        if (t < 0) {
          // the ground there, coming up
          const k = 1 + t / 0.55, w = Math.round(6 + k * 16), x = Math.round(r.x - w / 2 + ox), jig = Math.floor(this.time * 30) % 2;
          ctx.fillStyle = '#5a4130';
          ctx.fillRect(x, F - 1 - Math.round(k * 2) + jig + oy, w, 2 + Math.round(k * 2));
          ctx.fillStyle = '#84bf52';
          ctx.fillRect(x + 2, F - 2 - Math.round(k * 2) + jig + oy, w - 4, 1);
          ctx.fillStyle = '#231a18';
          ctx.fillRect(x + Math.round(w * 0.35), F - 1 - Math.round(k * 2) + jig + oy, Math.max(1, Math.round(w * 0.3)), 1);
          continue;
        }
        const k = t < 0.06 ? t / 0.06 : t > 0.7 ? Math.max(0, 1 - (t - 0.7) / 0.3) : 1;
        const c = A.root(r.h, r.seed), hh = Math.round(c.height * k);
        if (hh > 0) ctx.drawImage(c, 0, 0, c.width, hh, Math.round(r.x - c.width / 2 + ox), F - hh + 1 + oy, c.width, hh);
      }
    }
  }

  /** Pinecones the size of your head, shaken down out of the trees: a shadow on the ground, where each one's coming. */
  class Cones {
    constructor(play, by, n = 7) {
      const p = play.player;
      this.play = play;
      this.by = by; // (the stump that shook them down)
      this.hostile = true;
      this.time = 0;
      this.list = [];
      // one right on you, the rest all round
      for (let i = 0; i < n; i++) {
        const dx = i ? (i % 2 ? 1 : -1) * (22 + Math.floor((i + 1) / 2) * 34 + rand(-9, 9)) : 0;
        this.list.push({ x: Math.max(play.level.minX + 8, p.x + dx), y: -20, vx: 0, vy: 0, at: 0.25 + i * 0.12 + rand(0, 0.05), dur: 0.85, down: false, hit: false, rest: 0 });
      }
    }

    update(dt) {
      const p = this.play.player, F = this.play.level.floor, v = this.play.vfx, au = this.play.game.audio;
      this.time += dt;
      let live = false;
      for (const c of this.list) {
        const t = this.time - c.at;
        if (t < c.dur + 1.8) live = true;
        if (t < 0) continue;
        if (!c.down) {
          const k = Math.min(1, t / c.dur);
          c.y = -20 + (F + 20) * k * k;
          const hb = p.hurtbox();
          if (!c.hit && p.state !== 'ko' && Math.abs(p.x - c.x) < 12 && c.y > hb.y && c.y < hb.y + hb.h) {
            c.hit = true;
            const r = p.takeHit({ amount: 9, dir: p.x >= c.x ? 1 : -1, kb: 60, by: this.by });
            if (r !== 'miss') {
              au.play('acornBonk');
              v.label(p.x, hb.y - 8, 'tock.', '#ffe27a', true);
              this.land(c, rand(60, 100) * (Math.random() < 0.5 ? -1 : 1));
              continue;
            }
          }
          if (k >= 1) {
            this.land(c, rand(-40, 40));
            au.play('coneThud');
            v.dust(c.x, F, 4, { spread: 8, up: 12 });
          }
          continue;
        }
        c.vy += 620 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        if (c.y >= F) {
          c.y = F;
          c.vy *= -0.35;
          c.vx *= 0.5;
        }
      }
      return live;
    }

    land(c, vx) {
      c.down = true;
      c.vx = vx;
      c.vy = -150;
    }

    render(ctx, ox, oy) {
      const F = this.play.level.floor, s = A.cone();
      for (const c of this.list) {
        const t = this.time - c.at;
        if (t < 0) continue;
        if (!c.down) {
          const w = Math.round(6 + (t / c.dur) * 16);
          ctx.fillStyle = NT.Transitions.ditherStyle(ctx, 0.35 + (t / c.dur) * 0.4, '#0c1f1c') || '#0c1f1c';
          ctx.fillRect(Math.round(c.x - w / 2 + ox), F - 1 + oy, w, 3);
        }
        const fade = clamp((c.dur + 1.8 - t) / 0.4, 0, 1);
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.drawImage(s, Math.round(c.x - 7 + ox), Math.round(c.y - 18 + oy));
        ctx.restore();
      }
    }
  }

  class Stump extends ForestFoe {
    constructor(play, o) {
      super(play, o, { w: 32, h: 48, hp: STUMP.hp, xp: STUMP.xp });
      this.kind = 'stump';
      this.launchScale = 0.35;
      this.voice = 58;
      this.poise = 0;
      this.bigCd = rand(1.2, 2.4);
      this.bigs = 0;
      this.walked = 0;
      this.stepped = 0;
      this.setState('asleep'); // (a stump)
    }

    hit(h) {
      if (BUSY.has(this.state)) h = Object.assign({}, h, { launch: 0, knockback: null });
      super.hit(h);
    }

    /** Like hitting a tree. (The golem's the same: nothing staggers it mid-swing, and otherwise only every few hits.) */
    armored(h) {
      if (!BUSY.has(this.state)) {
        this.poise += h.heavy || h.crit ? 2 : 1;
        if (this.poise >= STUMP.poise) {
          this.poise = 0;
          return false;
        }
      }
      this.play.vfx.sparks(this.x, this.y - 30, -h.dir, 5, BARKY);
      this.game.audio.play('stumpHurt');
      return true;
    }

    onAlert() {
      this.setState('wake');
      this.game.audio.play('stumpWake');
      this.game.camera.shake(0.25);
      this.puff(22, 44);
      this.say(SAYS.wake);
    }

    onHurt() {
      this.game.audio.play('stumpHurt');
      this.puff(6, 40, BARKY);
    }

    onDie() {
      this.setState('dying');
      this.game.audio.play('stumpDie');
      this.game.camera.shake(0.35);
      this.play.vfx.dust(this.x, this.y, 16, { spread: 24, up: 22 });
      this.puff(26, 46);
      this.play.later(0.9, () => this.say(SAYS.die));
    }

    updateDead(dt) {
      if (this.air) return;
      this.brake(dt, 600);
      this.fadeOut(3, 1);
    }

    think(dt) {
      const { p, dx, dist, dy } = this.target(), v = this.play.vfx;
      this.bigCd -= dt;
      this.poise = Math.max(0, this.poise - dt * 0.7);
      if (this.shared(dt)) return;
      switch (this.state) {
        case 'asleep':
          this.brake(dt);
          if (this.notices(STUMP.wake)) this.alert();
          break;
        case 'wake':
          this.brake(dt);
          if (this.stateTime > 0.5) this.faceTarget();
          if (this.stateTime > 1.5) this.setState('engage');
          break;
        case 'engage':
          if (p.state === 'ko' || dist > 560) {
            this.brake(dt);
            break;
          }
          this.faceTarget();
          if (dist < STUMP.reach && Math.abs(dy) < 44 && this.attackCd <= 0) {
            this.setState('windup');
            this.game.audio.play('stumpSwing', { wind: true });
            v.label(this.x, this.y - 70, '!', '#ff6a5a', true);
            break;
          }
          if (this.bigCd <= 0 && dist > STUMP.stamp[0] && dist < STUMP.stamp[1]) {
            // roots, then pinecones, then roots...
            const roar = this.bigs++ % 2 === 1;
            this.setState(roar ? 'roar' : 'raise');
            this.game.audio.play(roar ? 'stumpRoar' : 'stumpSwing', { wind: true });
            v.label(this.x, this.y - 70, '!', '#ff6a5a', true);
            break;
          }
          this.attackCd -= dt;
          this.stepToward(p.x - Math.sign(dx) * 36, STUMP.walk, dt);
          this.footfalls(dt);
          break;
        case 'windup':
          this.brake(dt);
          if (this.stateTime < 0.45) this.faceTarget();
          if (this.stateTime > 0.65) {
            this.setState('sweep');
            this.body.vx = this.facing * 70;
            this.game.audio.play('stumpSwing');
          }
          break;
        case 'sweep': {
          this.brake(dt, 400);
          if (this.stateTime < 0.18) {
            const r = this.strike([0, -44, 54, 36], { amount: 16, kb: 290 });
            if (r === 'hurt') p.body.vy = -210;
            if (r === 'hurt' || r === 'block') {
              v.impact(p.x - this.facing * 4, p.y - 20, this.facing, { size: 9, lines: 9, sparks: 9, sparkColors: ['#ffffff'].concat(BARKY) });
              this.game.camera.shake(0.35);
            }
          }
          if (this.stateTime > 0.5) {
            this.setState('recover');
            this.attackCd = rand(1.1, 1.8);
          }
          break;
        }
        case 'raise':
          this.brake(dt);
          this.faceTarget();
          if (this.stateTime > 0.8) {
            this.setState('slam');
            this.stamp();
          }
          break;
        case 'slam':
          // its arms in the ground, up to the elbows: open till the roots are done
          this.brake(dt);
          if (this.stateTime > 1.7) {
            this.setState('recover');
            this.bigCd = rand(3.6, 5);
          }
          break;
        case 'roar':
          this.brake(dt);
          if (this.stateTime > 0.4 && !this.hitDone) {
            this.hitDone = true;
            this.play.projectiles.push(new Cones(this.play, this));
            this.play.level.startle(this.play.camX, 7);
            this.game.camera.shake(0.4);
          }
          if (this.stateTime > 1.3) {
            this.setState('recover');
            this.bigCd = rand(3.6, 5);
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

    /** It walks on its roots: you feel every step. */
    footfalls(dt) {
      this.walked += Math.abs(this.body.vx) * dt;
      if (this.walked - this.stepped < 12) return;
      this.stepped = this.walked;
      if (this.heard) {
        this.game.audio.play('stumpStep');
        this.game.camera.shake(0.06);
      }
      this.play.vfx.dust(this.x + this.facing * 8, this.y, 3, { spread: 8, up: 8 });
    }

    stamp() {
      const v = this.play.vfx, F = this.play.level.floor;
      this.game.audio.play('stumpSlam');
      this.game.camera.shake(0.55);
      v.quake(this.x, F, { r: 52, color: '#cfe58a' });
      this.puff(18, 10, EARTHY);
      this.play.projectiles.push(new Roots(this.play, this));
    }

    pose() {
      const s = this.state, t = this.stateTime;
      if (this.dead && !this.air) return { mode: 'dead' };
      if (s === 'asleep') return { mode: 'asleep' };
      if (s === 'wake') return t < 0.5 ? { mode: 'asleep' } : { arms: t < 1.2 ? 'roar' : 'rest', glow: 2 };
      if (this.helpless) return { arms: 'rest', hurt: true };
      if (s === 'windup') return { arms: 'wind', glow: t > 0.3 ? 2 : 1 };
      if (s === 'sweep') return { arms: t < 0.3 ? 'sweep' : 'rest', step: 2 };
      if (s === 'raise') return { arms: 'raise', glow: t > 0.4 ? 2 : 1 };
      if (s === 'slam') return { arms: 'slam', glow: t < 0.3 ? 2 : 0 };
      if (s === 'roar') return { arms: t > 0.25 ? 'roar' : 'rest', glow: 2 };
      return { arms: 'rest', step: Math.abs(this.body.vx) > 1 ? Math.floor(this.walked / 12) % 4 : 0 };
    }

    render(ctx, ox, oy) {
      if (this.gone) return;
      this.shadow(ctx, ox, oy, 42);
      const shiver = this.state === 'wake' && this.stateTime < 0.5 ? Math.round(Math.sin(this.stateTime * 70)) : this.state === 'roar' ? Math.round(Math.sin(this.stateTime * 60)) : 0;
      this.draw(ctx, A.stump(this.pose())[this.facing], ox + shiver, oy, this.dead ? clamp(1 - (this.deadTime - 3) / 1, 0, 1) : 1);
    }
  }

  // --- who turns up ----------------------------------------------------------------------------

  const TYPES = { boar: Boar, spider: Spider, snapper: Snapper, raccoon: Raccoon, stump: Stump };
  // one of each to start with, in this order; then any of these, in any order (and how often there's two of them)
  const FIRST = ['boar', 'snapper', 'spider', 'raccoon', 'stump'];
  const LOT = ['boar', 'boar', 'boar', 'snapper', 'snapper', 'snapper', 'spider', 'spider', 'spider', 'raccoon', 'raccoon', 'stump'];
  const TWOS = { boar: 0.25, snapper: 0.35, raccoon: 0.2 };

  NT.ForestFoes = { ForestFoe, Boar, Spider, Snapper, Raccoon, Stump, Web, Seed, Roots, Cones, TYPES, FIRST, LOT, TWOS, BOAR, SPIDER, SNAPPER, RACCOON, STUMP };
})(window.NT);
