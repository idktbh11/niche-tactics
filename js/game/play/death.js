/*
 * Dying. The player's health runs out (NT.Player.knockOut), and this has them - and the whole screen - till they're back
 * on their feet:
 *
 *   the blow     everything stops dead on it: impact frames (js/gfx/impact.js), you and whatever did it as flat shapes
 *   the fall     slow, then less so, the picture closing in on you to twice the size. Off your feet and onto your back
 *                (hit from the front) or your face (from behind), a bounce, a slide, and still ('thrown'); or, with
 *                nothing to throw you, your knees go and over you go ('buckle': the radiation); or, in the water, limp
 *                and drifting up through your own bubbles ('float'). Your weapon goes its own way (NT.DeathArt.Weapon).
 *                The song winds down like a record with its plug pulled; the wind drops
 *   the grey     from when you hit the ground, the colour goes out of everything, from the edges in, till all that's left
 *                of it is what's lying round you - and then the world winds down to a stop as well
 *   the menu     js/ui/screens/death-screen.js, over the picture it stopped on: what got you, and now what?
 *   coming back  try again: a white out, wherever the place puts you (comeRound), a gulp of air, and up. Nothing's lost
 *                by it: what you've killed stays dead, what you've got you've still got
 *
 * Any place can be died in: it's a field of the play state (this.death), and what a place has to say about it is
 * play.onDeath() (there and then), play.comeRound() (under the white) and play.deathPlace (whose jokes: js/data/death-lines.js).
 *
 * It runs on its own time (update(), from js/game/game.js, before the states): the world's goes at `rate` of that, and
 * stops when it's 0. While `on`, it's what's drawn, and what the keys go to (but for the last bit, getting up: phase
 * 'back'). Pressing something once you're down hurries it along.
 *
 * What did it comes with the hit: `by`, a creature (with a kind) or a word ('water', 'radiation'...).
 */
(function (NT) {
  'use strict';

  const { Ease, clamp, lerp, damp, approach, rand } = NT.Utils;
  const W = NT.Config.width, H = NT.Config.height;

  const BLOW = { hold: 0.13, close: 1.35 }; // seconds everything's stopped for; how far in it's got by the time it isn't
  const CLOSE = { to: 2, sec: 0.45 }; // (to exactly twice the size: every pixel's still a pixel)
  const SLOW = { from: 0.2, sec: 0.8 };
  // the colour going: how long it takes; the pool that's left of it (from, to: half its width, half its height, and how far
  // above your feet its middle is); what colour everything else goes, in a bright place and in a dark one
  const GREY = { sec: 0.75, wide: [360, 250, 9], tight: [72, 38, 15], dark: [82, 88, 122], dim: [176, 180, 216] };
  const REST = 0.06, WIND = 0.32; // lying there a moment; the world winding down
  const LONG = 5; // (however long it's taking, by then)
  const HURRY = 3;
  const FLOOR_AT = 0.665; // how far down the picture you're lying
  // thrown: how hard, from how hard the hit knocks you back (kb); then down, a bounce, a slide
  const THROW = { kb: [60, 240], back: [70, 0.45], up: [190, 0.25], most: 320, gravity: 900, fall: 480, bounce: 95, keep: 0.55, friction: 420, edge: 16 };
  const BANK = 26; // (floating: how far you keep from the edge of the water)
  const SOFT = ['sandLand', 'snowLand', 'grassLand']; // (the places whose ground a sword sticks in, by the sound of it)

  const paint = () => {
    const c = NT.Sprite.canvas(W, H).getContext('2d');
    c.imageSmoothingEnabled = false;
    return c;
  };

  class Death {
    constructor(play) {
      this.play = play;
      this.game = play.game;
      this.scripts = new NT.Coroutines();
      this.tweens = new NT.Tweens();
      this.on = false;
      this.clear();
    }

    clear() {
      this.phase = null; // blow | fall | menu | again | quitting | back
      this.t = 0;
      this.rate = 1; // how fast the world's going
      this.k = 1; // how close in the picture is
      this.grey = 0;
      this.fast = false;
      this.by = null;
      this.words = null;
      this.way = 'thrown'; // thrown | buckle | float
      this.step = 'held'; // held | air | bounce | slide | down
      this.marks = new Set();
      this.struck = 0; // when you hit the ground (0: not yet)
      this.resting = false;
      this.scuff = 0;
      this.weapon = null;
      this.screen = null;
      this.still = null; // the picture it all stopped on
      this.measured = false;
      this.keep = false;
      this.focus = { x: W / 2, y: H * FLOOR_AT };
      this.off = { x: 0, y: 0 }; // where the world was, the last time it was drawn (without the shake)
      this.dark = GREY.dark;
    }

    /** Whatever's going on, it's over (the place is being left). */
    reset() {
      if (!this.on) return;
      this.on = false;
      this.scripts.stopAll();
      this.tweens.list.length = 0;
      if (this.screen) this.screen.removed = true;
      this.game.audio.ambience.hush(false);
      this.game.audio.music.windUp(0.4);
      this.clear();
    }

    /** Does the world go by it (rather than by itself), and is it the one being drawn? (Not while you're getting up.) */
    get showing() {
      return this.on && this.phase !== 'back';
    }

    /** How fast the world goes: (hurried, there's no slow motion). */
    get speed() {
      return this.fast && this.rate > 0 ? Math.max(this.rate, 0.8) * HURRY : this.rate;
    }

    // --- dying --------------------------------------------------------------------------------------

    /** hit: { dir (which way it knocked you; none: it didn't), kb, by }. */
    start(hit) {
      const play = this.play, g = this.game, p = play.player;
      this.clear();
      this.on = true;
      this.phase = 'blow';
      this.rate = 0;
      const by = hit.by || 'something', dir = hit.dir || 0;
      if (typeof by === 'object') this.by = by;
      this.words = NT.DeathLines.about(this.by ? by.kind : by, play.deathPlace);
      this.hit = { dir, kb: hit.kb || 90 };
      play.controlsTimer = 0;
      play.onDeath();
      g.toasts.clear();
      g.audio.voice.stop();
      if (play.box) play.box.hide();
      this.wayDown(dir);
      this.dropWeapon();
      this.where();
      this.look(1);
      NT.DeathArt.vignette(); // (made now, the first time, while nothing's moving)
      g.camera.shake(0.45);
      g.audio.play('dieBlow');
      g.audio.ambience.hush(true);
      g.audio.music.windDown(1.4);
      g.tweens.kill(play.hud);
      g.tweens.to(play.hud, { show: 0, controls: 0 }, 0.3, { ease: Ease.inQuad, delay: BLOW.hold });
      this.scripts.start(this.dying());
    }

    /** How you go: thrown (onto your back or your face), or down on the spot, or - in the water - nowhere. */
    wayDown(dir) {
      const p = this.play.player;
      this.side = dir && dir !== p.facing ? 'B' : 'F';
      this.way = p.water ? 'float' : dir || !p.onGround ? 'thrown' : 'buckle';
      Object.assign(p, { breath: 1, guard: p.guardMax(), guardBroken: false, guardShow: 0, legs: null, headTurn: 0, echo: 0, flash: 0, animRate: 1 });
      p.setAnim(this.way === 'float' ? 'dieFloat' : this.way === 'buckle' ? 'dieBuckle' : 'dieBlow' + this.side, true);
    }

    /** Your weapon, out of your hand (it hangs there till everything starts moving again). */
    dropWeapon() {
      const play = this.play, p = play.player, hero = play.hero, it = hero.item('weapon');
      if (!hero.armed || !it || !it.visual) return;
      const dir = this.hit.dir || p.facing, thrown = this.way === 'thrown' && this.hit.dir;
      const at = p.at(7, -20), bow = NT.Weapons.VISUALS[it.visual].kind === 'bow';
      const from = { x: at.x, y: at.y, a: bow ? (p.facing > 0 ? 0 : 180) : p.facing > 0 ? -50 : -130, vx: thrown ? dir * rand(70, 120) : p.facing * 26, vy: thrown ? -rand(250, 300) : -50 };
      this.weapon = play.vfx.add(new NT.DeathArt.Weapon(play, it.visual, from, !!play.sounds && SOFT.includes(play.sounds.land)));
    }

    *dying() {
      const g = this.game;
      this.tweens.to(this, { k: BLOW.close }, BLOW.hold, { ease: Ease.outQuad });
      yield BLOW.hold;
      this.phase = 'fall';
      this.launch();
      this.rate = SLOW.from;
      this.tweens.to(this, { rate: 1 }, SLOW.sec, { ease: Ease.inQuad, tag: 'rate' });
      this.tweens.to(this, { k: CLOSE.to }, CLOSE.sec, { ease: Ease.outCubic });
      yield () => this.resting || this.t > LONG;
      yield REST;
      this.tweens.kill(this, 'rate');
      yield this.tweens.to(this, { rate: 0 }, WIND, { ease: Ease.linear });
      this.rate = 0;
      this.keep = true;
      this.fast = false;
      this.phase = 'menu';
      this.screen = g.screens.push(new NT.DeathScreen(g, this));
      g.cursor.set('arrow');
    }

    launch() {
      const play = this.play, p = play.player, b = p.body, T = THROW, { dir, kb } = this.hit, k = clamp(kb, T.kb[0], T.kb[1]);
      play.hitstop = 0; // (the hit may have asked for some; it's had it)
      play.slow = 0;
      if (this.weapon) this.weapon.go();
      p.hurtFlash = 0.04;
      this.step = 'air';
      if (this.way === 'float') return;
      if (this.way === 'buckle') {
        b.vx = 0;
        return;
      }
      // (whatever it was may have thrown you upward itself, once it saw it had hit you: then it's whichever's higher)
      b.vx = dir ? dir * (T.back[0] + k * T.back[1]) : b.vx * 0.5;
      b.vy = dir ? Math.max(-T.most, Math.min(b.vy, -(T.up[0] + k * T.up[1]))) : Math.min(b.vy, 0);
      b.onGround = false;
      p.setAnim('dieFly' + this.side, true);
    }

    // --- your body (NT.Player.update hands over to this while you're 'ko', in the world's time) ------

    fall(dt) {
      const play = this.play, p = play.player, b = p.body, lv = play.level, T = THROW;
      p.animTick += dt * 60;
      p.hurtFlash = Math.max(0, p.hurtFlash - dt);
      if (this.way === 'float') return this.drift(dt);
      const air = this.step === 'air' || this.step === 'bounce';
      b.vy = Math.min(T.fall, b.vy + T.gravity * dt);
      if (!air || this.way === 'buckle') b.vx = approach(b.vx, 0, T.friction * dt);
      NT.Physics.move(b, lv, dt);
      if (lv.minX !== undefined) b.x = clamp(b.x, lv.minX + T.edge, lv.maxX - T.edge);
      const pool = lv.poolAt ? lv.poolAt(b.x) : null;
      if (pool && b.y > pool.surface + 4) {
        // into the water
        p.enterWater(pool);
        p.water = pool;
        this.way = 'float';
        p.setAnim('dieFloat', true);
        return undefined;
      }
      if (this.way === 'buckle') return this.buckling();
      if (air && b.onGround) this.land();
      if (this.step === 'slide') {
        this.scuff -= dt;
        if (this.scuff <= 0 && Math.abs(b.vx) > 24) {
          this.scuff = 0.05;
          play.vfx.dust(b.x + Math.sign(b.vx) * 6, b.y, 2, { spread: 6, up: 12 });
        }
        if (Math.abs(b.vx) < 6) {
          b.vx = 0;
          this.step = 'down';
          p.setAnim('dieDown' + this.side, true);
        }
      } else if (this.step === 'down') {
        if (this.passed('drop')) {
          this.game.audio.play('dieDrop');
          play.vfx.dust(b.x + p.facing * 10, b.y, 2, { spread: 4, up: 8 });
        }
        this.settled();
      }
      return undefined;
    }

    /** Down: hard, the first time (and off it again); not so hard the second. */
    land() {
      const p = this.play.player, b = p.body, T = THROW;
      if (this.step === 'air') {
        this.step = 'bounce';
        b.vy = -T.bounce;
        b.vx *= T.keep;
        p.setAnim('dieHit' + this.side, true);
        this.hitGround();
      } else {
        this.step = 'slide';
        this.game.audio.play('dieDrop');
        this.play.vfx.dust(b.x, b.y, 5, { spread: 12, up: 12 });
      }
    }

    /** ...and that's when the colour starts to go. */
    hitGround() {
      const g = this.game, p = this.play.player;
      if (this.struck) return;
      this.struck = this.t;
      if (this.way !== 'float') {
        g.audio.play('dieLand');
        p.sfx('land', { hard: true });
        this.play.vfx.dust(p.x, p.y, 12, { spread: 16, up: 30 });
        g.camera.shake(0.4);
      }
      this.tweens.to(this, { grey: 1 }, GREY.sec, { ease: Ease.outQuad });
      this.scripts.start((function* () {
        yield 0.3;
        g.audio.play('heartbeat');
      })());
    }

    buckling() {
      const p = this.play.player, g = this.game;
      if (this.passed('knees')) {
        g.audio.play('dieDrop');
        this.play.vfx.dust(p.x, p.y, 4, { spread: 6, up: 12 });
      }
      if (this.passed('down')) this.hitGround();
      this.settled();
    }

    /** Limp, drifting up to the top of it, the last of your air going up past you. */
    drift(dt) {
      const play = this.play, p = play.player, b = p.body, P = p.water;
      const up = P && b.y - 14 > P.surface;
      b.vy = approach(b.vy, up ? -20 : Math.sin(play.time * 2) * 3, 260 * dt);
      // (out from the edge, if you're up against it: you're longer than you were tall)
      const off = P ? Math.max(0, P.x0 + BANK - b.x) - Math.max(0, b.x - (P.x1 - BANK)) : 0;
      b.vx = approach(b.vx, clamp(off * 6, -70, 70), (off ? 420 : 90) * dt);
      NT.Physics.move(b, play.level, dt);
      this.scuff -= dt;
      if (this.scuff <= 0 && this.t < 1.6) {
        this.scuff = 0.07;
        play.vfx.particles.spawn({ x: b.x - p.facing * 8 + rand(-3, 3), y: b.y - 18, vx: rand(-8, 8), vy: -rand(20, 50), life: rand(0.5, 1), color: '#d8f4ff', size: NT.Utils.pick([1, 1, 2]), layer: 0, force: true });
      }
      if (this.t > 0.75) this.hitGround();
      if (this.t > 1.9) this.resting = true;
    }

    /** Has the animation got to this bit of itself, just now? */
    passed(mark) {
      const p = this.play.player, at = p.rig.anim(p.anim).marks[mark];
      if (at === undefined || p.animTick < at || this.marks.has(p.anim + mark)) return false;
      this.marks.add(p.anim + mark);
      return true;
    }

    /** Done moving? (Each way down ends on a long still frame.) */
    settled() {
      const p = this.play.player;
      if (p.animTick >= p.rig.anim(p.anim).ticks - 84) this.resting = true;
    }

    // --- and then what --------------------------------------------------------------------------------

    /** (the menu) Try again. */
    again() {
      if (this.phase !== 'menu') return;
      this.phase = 'again';
      this.scripts.start(this.comingBack());
    }

    /** (the menu) Quit to the main one. */
    quit() {
      if (this.phase !== 'menu') return;
      this.phase = 'quitting';
      this.screen.leave('quit');
      this.play.quitToMenu();
    }

    *comingBack() {
      const g = this.game, play = this.play, p = play.player, v = play.vfx;
      this.screen.leave('again');
      yield 0.34;
      g.tweens.kill(g);
      g.fadeColor = '#ffffff';
      yield this.tweens.to(g, { fade: 1 }, 0.2, { ease: Ease.inQuad });
      this.putBack();
      yield 0.12;
      this.phase = 'back';
      g.audio.play('comeBack');
      this.tweens.to(g, { fade: 0 }, 0.6, { ease: Ease.outQuad, onComplete: () => (g.fadeColor = '#000000') });
      const up = p.rig.anim('comeTo');
      yield () => p.animTick >= up.marks.gasp;
      g.audio.play('gasp');
      v.dust(p.x - 6, p.y, 5, { spread: 10, up: 14 });
      yield () => p.animTick >= up.marks.up;
      if (play.hero.armed) {
        g.audio.play('equip');
        v.twinkle(p.x + p.facing * 9, p.y - 16, 8, ['#ffffff', p.colors.light], 7);
      } else {
        g.audio.play('wrapsTighten');
      }
      g.tweens.to(play.hud, { show: 1 }, 0.5, { ease: Ease.outBack });
      // (you're up: off you go, if you're already pressing something)
      yield () => p.animTick >= up.ticks || ['moveLeft', 'moveRight', 'jump', 'attack', 'dash', 'block'].some((a) => g.input.isDown(a));
      p.invuln = 1.5;
      p.control = true;
      p.toFree();
      this.on = false;
      this.clear();
    }

    /** Under the white: you, whole again, wherever the place puts you. */
    putBack() {
      const g = this.game, play = this.play, p = play.player, s = play.hero.stats();
      if (this.weapon) this.weapon.gone = true;
      this.screen.removed = true;
      Object.assign(this, { screen: null, weapon: null, still: null, keep: false, grey: 0, k: 1, rate: 1, fast: false });
      Object.assign(p.body, { vx: 0, vy: 0 });
      Object.assign(p, { hp: s.maxHp, stamina: s.maxStamina, mana: s.maxMana, guard: p.guardMax(), guardBroken: false, breath: 1, water: null, diving: false, invuln: 99, hurtFlash: 0, airComboCd: 0, cooldowns: {}, combatTime: 99 });
      p.setState('scripted');
      p.setAnim('comeTo', true);
      play.comeRound();
      if (play.pal) play.pal.comeRound();
      g.camera.trauma = 0;
      g.audio.ambience.hush(false);
      g.audio.music.windUp(0.9);
      play.save();
    }

    // --- the loop ---------------------------------------------------------------------------------------

    update(dt) {
      const t = this.fast ? dt * HURRY : dt;
      this.t += t;
      this.tweens.update(t);
      this.scripts.update(t);
      if (this.on) this.look(dt);
    }

    /** (as the world's drawn) Where it's been drawn. */
    where() {
      const p = this.play.player, cam = this.game.camera;
      this.off.x = p.ox - cam.shakeX;
      this.off.y = p.oy - cam.shakeY;
    }

    /** Keep you in the middle of the picture (and the ground you're heading for where the ground goes). */
    look(dt) {
      const p = this.play.player, F = this.focus;
      F.x = p.x + this.off.x;
      const y = p.y + this.off.y;
      F.y = dt >= 1 ? y : damp(F.y, this.step === 'air' && this.way === 'thrown' ? Math.max(F.y, y) : y, 9, dt);
    }

    /** What part of the screen the picture's showing (it closes in on you). */
    view() {
      const k = this.k, w = W / k, h = H / k;
      let x = clamp(this.focus.x - w / 2, 0, W - w), y = clamp(this.focus.y - h * FLOOR_AT, 0, H - h);
      if (k === CLOSE.to) {
        x = Math.round(x);
        y = Math.round(y);
      }
      return { x, y, w, h };
    }

    /** Where on the screen that puts a spot in the world. */
    at(x, y) {
      const v = this.view();
      return { x: (x + this.off.x - v.x) * this.k, y: (y + this.off.y - v.y) * this.k };
    }

    // --- input ------------------------------------------------------------------------------------------

    /** (once you're down) get on with it. */
    hurry() {
      if (this.phase === 'fall' && this.struck) this.fast = true;
    }

    key(code) {
      const kb = this.game.keybinds;
      if (this.screen) this.screen.key(code);
      else if (['attack', 'jump', 'interact', 'pause'].some((a) => kb.matches(a, code)) || code === 'Enter' || code === 'NumpadEnter' || code === 'Space' || code === 'Escape') this.hurry();
    }

    pointerMove(x, y) {
      if (this.screen) this.game.cursor.set(this.screen.pointerMove(x, y) || 'arrow');
    }

    pointerDown(x, y) {
      if (this.screen) this.screen.pointerDown(x, y);
      else this.hurry();
    }

    pointerUp(x, y) {
      if (this.screen) this.screen.pointerUp(x, y);
    }

    wheel() {}

    // --- drawing ----------------------------------------------------------------------------------------

    renderWorld(ctx) {
      const cam = this.game.camera;
      if (this.phase === 'blow' && this.game.quality.effects) {
        this.renderBlow(ctx);
        return;
      }
      if (this.still) {
        ctx.drawImage(this.still.canvas, cam.shakeX, cam.shakeY);
      } else {
        this.play.renderWorld(ctx);
        this.where();
        this.renderPicture(ctx);
        if (this.keep) {
          if (!Death.stillCtx) Death.stillCtx = paint();
          this.still = Death.stillCtx;
          this.still.drawImage(ctx.canvas, 0, 0);
        }
      }
      if (this.screen) this.screen.renderGhost(ctx);
    }

    /** The instant of it: you and whatever did it, flat shapes in a burst of lines. */
    renderBlow(ctx) {
      const p = this.play.player, by = this.by, x = p.x + p.ox - this.hit.dir * 5, y = p.y + p.oy - 20;
      const shapes = [];
      if (by && by.render) shapes.push({ hot: true, draw: (c) => by.render(c, p.ox, p.oy) });
      if (this.weapon) shapes.push({ draw: (c) => this.weapon.render(c, p.ox, p.oy) });
      shapes.push({ draw: (c) => p.rig.drawFrame(c, p.currentFrame(), p.x + p.ox, p.y + p.oy) });
      NT.Impact.draw(ctx, x, y, { flip: this.t > BLOW.hold * 0.5, shapes });
    }

    /** What the place drew, closed in on you, with the colour gone from it all but for what's left of it round you. */
    renderPicture(ctx) {
      if (this.k <= 1 && this.grey <= 0) return;
      if (!Death.work) {
        Death.work = paint();
        Death.left = paint();
      }
      const c = Death.work, g = this.grey, v = this.view();
      c.globalCompositeOperation = 'source-over';
      c.globalAlpha = 1;
      c.drawImage(ctx.canvas, 0, 0);
      if (g > 0) {
        if (!this.measured) this.measure(ctx);
        c.globalCompositeOperation = 'saturation';
        c.globalAlpha = g;
        c.fillStyle = '#808080';
        c.fillRect(0, 0, W, H);
        c.globalCompositeOperation = 'multiply';
        c.globalAlpha = 1;
        c.fillStyle = 'rgb(' + this.dark.map((d) => Math.round(lerp(255, d, g))).join(',') + ')';
        c.fillRect(0, 0, W, H);
        c.globalCompositeOperation = 'source-over';
        c.drawImage(this.colourLeft(ctx, g), 0, 0);
      }
      ctx.drawImage(c.canvas, v.x, v.y, v.w, v.h, 0, 0, W, H);
      if (g > 0) {
        ctx.save();
        ctx.globalAlpha = g;
        ctx.drawImage(NT.DeathArt.vignette(), 0, 0, W, H);
        ctx.restore();
      }
    }

    /** How dark it is round here (somewhere that's dark already doesn't want as much taking off it). */
    measure(ctx) {
      this.measured = true;
      const n = 16;
      if (!Death.tiny) Death.tiny = NT.Sprite.canvas(n, n).getContext('2d', { willReadFrequently: true });
      Death.tiny.drawImage(ctx.canvas, 0, 0, n, n);
      const px = Death.tiny.getImageData(0, 0, n, n).data;
      let sum = 0;
      for (let i = 0; i < px.length; i += 4) sum += px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11;
      const k = clamp((sum / (n * n) - 26) / 60, 0, 1);
      this.dark = GREY.dark.map((d, i) => lerp(GREY.dim[i], d, k));
    }

    /** The picture as it was, in a pool round you that's closing in (its edge breaks up into dots). */
    colourLeft(ctx, g) {
      const m = Death.left, k = Ease.inOutQuad(g), [rx, ry, up] = GREY.wide.map((a, i) => lerp(a, GREY.tight[i], k));
      const cx = Math.round(this.focus.x), cy = Math.round(this.focus.y - up);
      m.globalCompositeOperation = 'source-over';
      m.clearRect(0, 0, W, H);
      for (const [size, amount] of [[1, 0.25], [0.92, 0.5], [0.84, 0.75], [0.76, 1]]) {
        const a = rx * size, b = ry * size;
        m.fillStyle = NT.Transitions.ditherStyle(m, amount, '#ffffff');
        for (let y = Math.max(0, Math.ceil(cy - b)); y <= Math.min(H - 1, cy + b); y++) {
          const half = Math.round(a * Math.sqrt(Math.max(0, 1 - ((y - cy) / b) * ((y - cy) / b))));
          if (half > 0) m.fillRect(cx - half, y, half * 2, 1);
        }
      }
      m.globalCompositeOperation = 'source-in';
      m.drawImage(ctx.canvas, 0, 0);
      return m.canvas;
    }

    renderUI(ctx) {
      const g = this.game;
      if (this.phase === 'blow' && g.quality.effects) return;
      if (this.play.hud.show > 0) this.play.hud.render(ctx);
      for (const s of g.screens.list) if (s !== g.menu) s.render(ctx);
    }

    renderHiRes(ctx, view) {
      if (this.phase !== 'blow' || !this.game.quality.effects) this.play.renderHiRes(ctx, view);
    }
  }

  NT.Death = Death;
})(window.NT);
