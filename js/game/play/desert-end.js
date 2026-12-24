/*
 * The end of the marifad desert (the desert state, js/game/states/desert-state.js, runs it):
 *
 *   the wall    deep in the sandstorm (Desert.REVEAL_X) you stop: the camera goes on ahead to a huge
 *               wall across the way, like the wall round a military base, and you say so. Then the
 *               storm roars and gets worse (a gale from here on), and you say you need shelter.
 *   the barn    closer to the wall, the camera slides over to a metal barn standing back off the way.
 *               Its door is locked ("the door's locked" / "why is it locked?").
 *   the key     in the sand at the foot of the wall, something glows: a strange key. Pick it up and
 *               you reckon it's for the barn you passed.
 *   in          use the key on the barn's door, and in you go: the black bars come in, and the
 *               cutscene of it (js/game/films/barn-film.js: the key in the padlock, in through the dark,
 *               the lights - and draxal, hurt), then the talk with him (js/game/states/barn-state.js).
 *               Once he's been found, it's just the door, and in.
 *   the claws   back out of the barn, something's sticking up out of the sand ("huh?"): dig it
 *               out and it's a pair of wall-climbing claws - dropped by whatever ambushed draxal.
 *   up          with them, go to the wall and climb it ([interact]): round onto its face, turned to it
 *               (from behind), the claws on, hand over hand up it and over the top, onto the wall
 *               itself (js/game/states/walltop-state.js).
 *
 * story.wall is saved once you've seen the wall (and the gale's begun), story.house once the barn's
 * door is open; the key is in your bag in between, the claws once you've found them. Hold [pause] to
 * skip the beats.
 */
(function (NT) {
  'use strict';

  const { Ease, clamp, rand, pick, approach } = NT.Utils;
  const W = NT.Config.width;
  const smooth = (x) => {
    const t = clamp(x, 0, 1);
    return t * t * (3 - 2 * t);
  };

  class DesertEnd {
    constructor(play) {
      this.play = play;
      this.game = play.game;
      const st = play.hero.story;
      this.cam = null; // the camera, while a beat has it: { x }
      this.beat = null; // which beat is running ('wall' | 'house' | 'key' | 'in')
      this.galeTween = st.wall ? 1 : 0; // the gale getting up, during the wall's beat
      this.houseSeen = !!(st.house || play.hero.owns('strangeKey'));
      this.keySpotted = false;
      this.keyTime = 0;
      this.lockedSaid = false;
      this.alpha = 1; // you, going in at the barn door
      this.saved = null; // your invulnerability, put by during a beat
      this.clawsSeen = false; // the glint in the sand outside the barn (the "huh?")
      this.clawsTime = 0;
    }

    get hasClaws() {
      return this.play.hero.owns('climbingClaws');
    }

    /** The claws are still in the sand outside the barn (you've been in to see draxal, and not dug them out yet). */
    clawsOnGround() {
      return this.story.draxal && !this.hasClaws && !this.story.walltop;
    }

    get story() {
      return this.play.hero.story;
    }

    get hasKey() {
      return this.play.hero.owns('strangeKey');
    }

    /** The key's still lying at the foot of the wall. */
    keyOnGround() {
      return this.story.wall && !this.hasKey && !this.story.house;
    }

    /** How far past the storm into the gale you are (0-1): once you've seen the wall, from round where you saw it on. */
    galeK(x) {
      if (!this.story.wall) return this.galeTween;
      return smooth((x - (NT.Desert.REVEAL_X - 500)) / 400);
    }

    // --- the beats ----------------------------------------------------------------------------

    /** What happens next, if anything (called while you're out there and in control). */
    check() {
      const play = this.play, p = play.player, D = NT.Desert, st = this.story;
      if (this.beat || !p.onGround || p.water || p.state === 'ko') return;
      const walking = p.state === 'idle' || p.state === 'run';
      if (!st.wall) {
        if (p.x >= D.REVEAL_X && walking) this.start('wall', this.wallScene());
        return;
      }
      if (!this.houseSeen && p.x >= D.HOUSE_X - 280 && p.x < D.HOUSE_X + 40 && walking) {
        this.start('house', this.houseScene());
        return;
      }
      if (this.clawsOnGround() && !this.clawsSeen && Math.abs(p.x - D.HOUSE_X) < 260 && walking) {
        this.start('huh', this.huhScene());
        return;
      }
      if (this.keyOnGround() && !this.keySpotted && p.x >= D.KEY_X - 300) this.spotKey();
    }

    start(name, gen) {
      this.beat = name;
      this.play.script = this.game.scripts.start(gen);
    }

    /** A beat starts: you stop where you are (nothing out here can touch you while it runs). */
    freeze() {
      const play = this.play, p = play.player;
      play.cutscene = true;
      play.tip = null;
      p.control = false;
      p.body.vx = 0;
      p.toFree();
      p.state = 'scripted';
      this.saved = p.invuln;
      p.invuln = 1e9;
    }

    /** ...and it's over: yours again. */
    release() {
      const play = this.play, p = play.player;
      this.beat = null;
      this.cam = null;
      play.cutscene = false;
      p.invuln = 0.5;
      p.control = true;
      p.toFree();
    }

    /** The wall: the camera goes on ahead to it, "what the...", the storm roars, "i need shelter". */
    *wallScene() {
      const play = this.play, g = this.game, p = play.player, D = NT.Desert;
      this.freeze();
      p.facing = 1;
      p.setAnim('brace', true);
      yield 0.4;
      g.audio.play('wallReveal');
      this.cam = { x: play.camX };
      const pan = g.tweens.to(this.cam, { x: D.BARRIER_X - W * 0.42 }, 3.6, { ease: Ease.inOutCubic });
      yield 2.1;
      yield* play.say('wall', { hold: 0.35 });
      yield () => pan.done;
      yield 0.3;
      yield* this.roar();
      const back = g.tweens.to(this.cam, { x: p.x - W / 2 + 36 }, 1.5, { ease: Ease.inOutCubic });
      yield () => back.done;
      this.cam = null;
      yield* play.say('shelter', { hold: 0.35 });
      this.release();
    }

    /** The storm roars and the gale begins (saved from here on: story.wall). */
    *roar() {
      const play = this.play, g = this.game;
      g.audio.play('stormRoar');
      g.camera.shake(0.7);
      play.level.gust = 4;
      play.vfx.flash('#d6aa70', 0.35, 0.4);
      g.tweens.to(this, { galeTween: 1 }, 2.4, { ease: Ease.inQuad });
      for (let i = 0; i < 4; i++) {
        yield 0.4;
        g.camera.shake(0.35);
      }
      this.galeTween = 1;
      this.story.wall = true;
      play.save();
    }

    /** The barn: the camera slides over to it (standing back off the way, a way short of the wall), and back. */
    *houseScene() {
      const play = this.play, g = this.game, p = play.player, D = NT.Desert, v = play.vfx;
      this.freeze();
      p.facing = 1;
      p.setAnim('brace', true);
      v.label(p.x, p.y - 48, '!', '#ffe27a', true);
      g.audio.play('houseReveal');
      yield 0.5;
      this.cam = { x: play.camX };
      const to = g.tweens.to(this.cam, { x: D.HOUSE_X - W / 2 }, 1.5, { ease: Ease.inOutCubic });
      yield () => to.done;
      yield 1.7;
      const back = g.tweens.to(this.cam, { x: p.x - W / 2 + 36 }, 1.2, { ease: Ease.inOutCubic });
      yield () => back.done;
      this.houseSeen = true;
      this.release();
    }

    /** The key, catching your eye as you get near the wall: a flare of light from the sand. */
    spotKey() {
      const play = this.play, D = NT.Desert, F = play.level.floor, v = play.vfx;
      this.keySpotted = true;
      this.keyTime = 0;
      this.game.audio.play('keyGlow');
      v.ring(D.KEY_X, F - 4, 2, 22, 2, 0.5, '#e6d6ff');
      v.twinkle(D.KEY_X, F - 8, 12, ['#ffffff', '#e6d6ff', '#b07cff'], 10);
    }

    /** Picked up: a look at it, and a guess at what it's for. */
    takeKey() {
      const play = this.play, g = this.game, D = NT.Desert, F = play.level.floor, v = play.vfx;
      if (this.beat) return;
      if (!play.hero.give('strangeKey')) {
        g.toasts.show('your bag is full. impressive, honestly.');
        g.audio.play('error');
        return;
      }
      play.save();
      v.twinkle(D.KEY_X, F - 6, 18, ['#ffffff', '#e6d6ff', '#b07cff']);
      v.ring(D.KEY_X, F - 6, 2, 16, 2, 0.25, '#e6d6ff');
      g.audio.play('keyGet');
      this.start('key', this.keyScene());
    }

    *keyScene() {
      const play = this.play, p = play.player, D = NT.Desert;
      this.freeze();
      p.facing = D.KEY_X >= p.x ? 1 : -1;
      const reach = p.rig.anim('reach');
      p.setAnim('reach', true);
      yield () => p.animTick >= reach.ticks * 0.6;
      p.setAnim('keyHold', true);
      yield 0.3;
      yield* play.say('key', { hold: 0.35 });
      p.setAnim('idle', true);
      const key = NT.Keybinds.label(this.game.keybinds.get('inventory')[0]);
      this.game.toasts.show('got a strange key. it\'s in your bag [' + key + '].', { duration: 3, icon: '\u26bf' });
      this.release();
    }

    /** At the barn's door: locked (without the key), or open it and go in. */
    tryDoor() {
      const play = this.play, g = this.game, lv = play.level;
      if (this.beat) return;
      if (this.story.house || this.hasKey) {
        this.start('in', this.enterScene());
        return;
      }
      g.audio.play('doorRattle');
      lv.houseDoor.shake = 0.45;
      play.vfx.label(NT.Desert.HOUSE_X, lv.floor - 36, 'locked', '#c9c4d6');
      if (!this.lockedSaid) {
        this.lockedSaid = true;
        // (said out loud while you're free to move: it's just a locked door)
        g.scripts.start(play.say('locked', { hold: 0.3 }));
      }
    }

    /**
     * In at the barn's door. The first time (he's not been found in there yet): up to the door, the black bars come
     * in, black - and the cutscene (js/game/films/barn-film.js: the key in the padlock, in, the lights; him), then the
     * talk with him (js/game/states/barn-state.js). The key's used up and the door's open by the time it starts, so
     * if it's left halfway, next time it starts from the door (params.unlocked). After that: the key in the lock if
     * it's still locked (it isn't), the door open, and in you go - to him.
     */
    *enterScene() {
      const play = this.play, g = this.game, p = play.player, lv = play.level, D = NT.Desert, v = play.vfx, door = lv.houseDoor;
      const film = !this.story.draxal;
      this.freeze();
      // up to the door
      p.facing = p.x <= D.HOUSE_X ? 1 : -1;
      p.setAnim('walk', true);
      while (Math.abs(p.x - D.HOUSE_X) > 0.5) {
        p.body.x = approach(p.body.x, D.HOUSE_X, 0.8);
        yield null;
      }
      p.setAnim('idle', true);
      if (film) {
        const wasLocked = door.locked;
        g.tweens.to(play, { bars: 1 }, 0.8, { ease: Ease.outQuad });
        g.audio.music.stop(1.4);
        yield 0.6;
        g.fadeColor = '#000000';
        const out = g.tweens.to(g, { fade: 1 }, 1.1, { ease: Ease.inQuad });
        yield () => out.done;
        if (wasLocked) {
          door.locked = false;
          const bag = play.hero.bag, i = bag.indexOf('strangeKey');
          if (i >= 0) bag.splice(i, 1); // (it stays in the lock)
        }
        this.story.house = true;
        play.leaving = true;
        play.save();
        g.states.change('film', { film: 'barn', slot: play.slot, unlocked: !wasLocked, next: { state: 'barn', params: { slot: play.slot } } });
        return;
      }
      yield 0.3;
      const A = NT.StormArt.HOUSE, lock = { x: D.HOUSE_X - 62 + A.lock.x + 3, y: lv.floor - 2 - (A.h - 1) + A.lock.y + 4 };
      if (door.locked) {
        // the key: in, a turn, and the padlock drops off into the sand
        door.key = 1;
        g.audio.play('keyTurn');
        v.twinkle(lock.x, lock.y, 6, ['#ffffff', '#e6d6ff'], 4);
        yield 0.55;
        door.locked = false;
        door.key = 0;
        door.drop = { x: 0, y: 0, vx: rand(8, 20), vy: -60 };
        g.audio.play('doorUnlock');
        v.sparks(lock.x, lock.y, 1, 6, ['#ffffff', '#f2d27a', '#a8802e']);
        const bag = play.hero.bag, i = bag.indexOf('strangeKey');
        if (i >= 0) bag.splice(i, 1); // (it stays in the lock)
        this.story.house = true;
        play.save();
        yield 0.5;
      }
      // the door swings in on the dark
      g.audio.play('doorOpen');
      const open = g.tweens.to(door, { open: 1 }, 0.8, { ease: Ease.outQuad });
      yield () => open.done;
      yield 0.25;
      // in you go
      g.tweens.to(this, { alpha: 0 }, 0.55, { ease: Ease.inQuad });
      g.tweens.to(p.body, { y: p.body.y - 2 }, 0.55);
      yield 0.6;
      g.audio.play('doorShut');
      g.tweens.to(door, { open: 0 }, 0.25, { ease: Ease.inQuad });
      g.camera.shake(0.12);
      g.audio.music.stop(1.4);
      yield 0.5;
      g.fadeColor = '#000000';
      const out = g.tweens.to(g, { fade: 1 }, 1.1, { ease: Ease.inQuad });
      yield () => out.done;
      yield 0.4;
      play.leaving = true;
      play.save();
      g.states.change('barn', { slot: play.slot });
    }

    // --- back out of the barn: the claws, and up the wall ---------------------------------------------

    /** Just out of the barn: something in the sand catches your eye. */
    *huhScene() {
      const play = this.play, g = this.game, p = play.player, D = NT.Desert, v = play.vfx, F = play.level.floor;
      this.freeze();
      p.setAnim('brace', true);
      yield 0.5;
      this.clawsSeen = true;
      this.clawsTime = 0;
      g.audio.play('glint');
      v.twinkle(D.CLAWS_X, F - 4, 8, ['#ffffff', '#e8eef4'], 5);
      p.facing = D.CLAWS_X >= p.x ? 1 : -1;
      yield 0.35;
      v.label(p.x, p.y - 48, '?', '#ffe27a', true);
      yield* play.say('huh', { hold: 0.3 });
      this.release();
    }

    /** Dug out of the sand: a pair of wall-climbing claws. A look at them, and you'll take them. */
    takeClaws() {
      const play = this.play, g = this.game;
      if (this.beat) return;
      if (!play.hero.give('climbingClaws')) {
        g.toasts.show('your bag is full. impressive, honestly.');
        g.audio.play('error');
        return;
      }
      play.save();
      this.start('claws', this.clawsScene());
    }

    *clawsScene() {
      const play = this.play, g = this.game, p = play.player, D = NT.Desert, v = play.vfx, F = play.level.floor;
      this.freeze();
      p.facing = D.CLAWS_X >= p.x ? 1 : -1;
      const reach = p.rig.anim('reach');
      p.setAnim('reach', true);
      yield () => p.animTick >= reach.ticks * 0.35;
      // digging them out: sand thrown up
      g.audio.play('sandDig');
      for (let i = 0; i < 26; i++) v.particles.spawn({ x: D.CLAWS_X + rand(-6, 6), y: F - rand(0, 4), vx: rand(-90, 90), vy: -rand(60, 200), ay: 600, life: rand(0.5, 1), colors: ['#e8c088', '#c0905a', '#a8784a'], size: pick([1, 1, 2]), floor: F, layer: 1 });
      v.dust(D.CLAWS_X, F, 8, { spread: 8, up: 18 });
      yield () => p.animTick >= reach.ticks * 0.6;
      p.setAnim('clawsHold', true);
      g.audio.play('clawsGet');
      const hand = p.at(6, -20);
      v.twinkle(hand.x, hand.y, 10, ['#ffffff', '#e8eef4', '#8a96a4'], 6);
      yield 0.35;
      yield* play.say('claws', { hold: 0.35 });
      p.setAnim('idle', true);
      const key = NT.Keybinds.label(g.keybinds.get('inventory')[0]);
      g.toasts.show('got the wall-climbing claws [' + key + ']. that wall doesn\'t look so tall now.', { duration: 3.5 });
      this.release();
    }

    /**
     * Up the wall: round onto its face, turned to it (from behind: js/art/hero-back.js), the claws on - and hand over
     * hand up it, a scrape and chips of concrete each time one bites in, and over the top.
     */
    *climbScene() {
      const play = this.play, g = this.game, p = play.player, D = NT.Desert, v = play.vfx, F = play.level.floor;
      this.freeze();
      p.facing = 1;
      p.pinned = true; // (on past the end of it to its face: nothing pushes you back off it)
      p.body.vx = 0;
      p.body.vy = 0;
      p.setAnim('walk', true);
      const face = D.BARRIER_X + 28; // (clear of its end, in front of the panels)
      while (p.x < face) {
        p.body.x = approach(p.body.x, face, 0.8);
        yield null;
      }
      p.setAnim('clawsReady', true);
      g.audio.play('clawsOn');
      yield 0.55;
      p.setAnim('climb', true);
      let grip = 0, hand = 1;
      while (p.y > 40) {
        p.body.y -= 1.1;
        grip -= 1 / 60;
        if (grip <= 0) {
          // a hand bites in (one, then the other): a scrape, chips of concrete
          grip = 0.36;
          hand = -hand;
          g.audio.play('clawScrape');
          const at = { x: p.x + hand * 7, y: p.y - 34 };
          for (let k = 0; k < 4; k++) v.particles.spawn({ x: at.x + rand(-1, 2), y: at.y, vx: hand * rand(10, 45), vy: rand(-30, 10), ay: 500, life: rand(0.4, 0.8), colors: ['#8a8272', '#665f54', '#c0b8a6'], size: 1, layer: 1 });
        }
        yield null;
      }
      g.fadeColor = '#000000';
      const out = g.tweens.to(g, { fade: 1 }, 0.8, { ease: Ease.inQuad });
      while (!out.done) {
        p.body.y -= 1.1;
        yield null;
      }
      p.pinned = false;
      this.story.walltop = true;
      play.leaving = true;
      play.save();
      g.audio.music.stop(1);
      g.states.change('walltop', { slot: play.slot });
    }

    /** Hold [pause]: to the end of the beat that's running. */
    skip() {
      const play = this.play, g = this.game, p = play.player;
      if (!this.beat || this.beat === 'in') return false;
      g.scripts.stop(play.script);
      g.audio.voice.stop();
      play.box.hide();
      play.cues = [];
      if (this.beat === 'wall') {
        g.tweens.kill(this);
        this.galeTween = 1;
        this.story.wall = true;
        play.save();
      }
      if (this.beat === 'house') this.houseSeen = true;
      if (this.beat === 'huh') this.clawsSeen = true;
      if (this.beat === 'climb') return false; // (once you're climbing, you're climbing)
      if (this.cam) play.camX = p.x - W / 2 + 36;
      p.setAnim('idle', true);
      this.release();
      return true;
    }

    // --- you, at the door and the key ---------------------------------------------------------------

    interactables(list) {
      const D = NT.Desert, F = this.play.level.floor;
      if (this.clawsOnGround() && this.clawsSeen) list.push({ x: D.CLAWS_X, y: F, label: 'dig it out of the sand', act: () => this.takeClaws() });
      if (this.hasClaws && this.story.draxal) list.push({ x: D.BARRIER_X - 8, y: F, label: 'climb the wall', act: () => this.start('climb', this.climbScene()) });
      if (this.keyOnGround() && this.keySpotted) list.push({ x: D.KEY_X, y: F, label: 'pick up the strange key', act: () => this.takeKey() });
      if (this.story.wall) list.push({ x: D.HOUSE_X, y: F, label: this.story.house || this.hasKey ? 'open the door' : 'try the door', act: () => this.tryDoor() });
      return list;
    }

    /** The key in your bag, used: at the door it opens it; anywhere else, a reminder of where it might go. */
    useKey() {
      const play = this.play, p = play.player, D = NT.Desert;
      if (Math.abs(p.x - D.HOUSE_X) < 30 && !this.beat && p.control) {
        this.tryDoor();
        return;
      }
      this.game.audio.play('error');
      this.game.toasts.show('a strange key. it might open that barn back there.', { duration: 3 });
    }

    update(dt) {
      this.keyTime += dt;
      this.clawsTime += dt;
    }

    /** The claws in the sand: three hooked tips and a bit of strap showing, glinting now and then. */
    renderClaws(ctx, ox, oy) {
      if (!this.clawsOnGround()) return;
      const D = NT.Desert, F = this.play.level.floor, x = Math.round(D.CLAWS_X + ox), y = F + oy;
      if (x < -30 || x > W + 30) return;
      // the little mound they've been half buried in
      ctx.fillStyle = '#c0905a';
      ctx.fillRect(x - 9, y - 2, 18, 2);
      ctx.fillStyle = '#d6aa70';
      ctx.fillRect(x - 6, y - 3, 12, 1);
      ctx.fillStyle = '#8a96a4';
      for (const dx of [-3, 0, 3]) ctx.fillRect(x + dx, y - 6, 1, 3);
      ctx.fillStyle = '#e8eef4';
      for (const dx of [-3, 0, 3]) ctx.fillRect(x + dx - 1, y - 7, 1, 1);
      ctx.fillStyle = '#5a3a2a';
      ctx.fillRect(x - 5, y - 3, 3, 1);
      if (this.clawsSeen && Math.floor(this.clawsTime * 1.3) !== Math.floor((this.clawsTime - 1 / 60) * 1.3)) this.play.vfx.twinkle(D.CLAWS_X + rand(-3, 3), F - 6, 2, ['#ffffff', '#e8eef4'], 3);
    }

    // --- drawing ----------------------------------------------------------------------------------

    /** The key in the sand at the foot of the wall (its light is drawn over the storm: renderKeyGlow). */
    renderKey(ctx, ox, oy) {
      if (!this.keyOnGround()) return;
      const D = NT.Desert, F = this.play.level.floor, c = NT.StormArt.key();
      const x = Math.round(D.KEY_X + ox), y = F + oy;
      if (x < -40 || x > W + 40) return;
      const bob = this.keySpotted ? Math.round(Math.sin(this.keyTime * 3) * 1) : 0;
      ctx.drawImage(c, x - Math.floor(c.width / 2), y - c.height - 1 + bob);
      if (this.keySpotted && Math.random() < 0.3) this.play.vfx.particles.spawn({ x: D.KEY_X + rand(-6, 6), y: F - rand(2, 8), vx: rand(-4, 4), vy: -rand(14, 30), life: rand(0.5, 0.9), colors: ['#ffffff', '#e6d6ff', '#b07cff'], size: 1, layer: 1 });
    }

    /**
     * The key's light, shining out through the sandstorm (drawn after it): faint until you're near, then a pulsing
     * pool of violet round it, a column of it up out of the sand, and the key itself picked out bright.
     */
    renderKeyGlow(ctx, ox, oy) {
      if (!this.keyOnGround()) return;
      const D = NT.Desert, F = this.play.level.floor, c = NT.StormArt.key();
      const x = Math.round(D.KEY_X + ox), y = F + oy;
      if (x < -60 || x > W + 60) return;
      const glow = this.keySpotted ? Math.min(1, this.keyTime / 0.8) : 0.3;
      const pulse = 0.7 + 0.3 * Math.sin(this.keyTime * 4);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      // a column of light up out of the sand, a brighter core down its middle
      for (let yy = 0; yy < 90; yy += 2) {
        const u = yy / 90, k = (1 - u) * (1 - u) * glow * pulse;
        const sway = Math.round(Math.sin(this.keyTime * 2 + yy * 0.08) * 1.5 * u);
        ctx.fillStyle = 'rgba(170, 110, 255, ' + (0.42 * k).toFixed(3) + ')';
        ctx.fillRect(x - 5 + sway, y - 5 - yy, 10, 2);
        ctx.fillStyle = 'rgba(255, 240, 255, ' + (0.35 * k).toFixed(3) + ')';
        ctx.fillRect(x - 1 + sway, y - 5 - yy, 2, 2);
      }
      // a pool of it round the key, and a ring pulsing out over the sand
      for (const [r, a] of [[22, 0.18], [14, 0.26], [8, 0.36]]) {
        ctx.fillStyle = 'rgba(170, 110, 255, ' + (a * glow * pulse).toFixed(3) + ')';
        ctx.fillRect(x - r, y - 3 - Math.round(r * 0.45), r * 2, Math.round(r * 0.45) + 3);
      }
      if (this.keySpotted) {
        const ring = (this.keyTime * 0.9) % 1, rr = Math.round(6 + ring * 26);
        ctx.fillStyle = 'rgba(220, 190, 255, ' + (0.5 * (1 - ring) * glow).toFixed(3) + ')';
        ctx.fillRect(x - rr, y - 1, rr * 2, 1);
        ctx.fillRect(x - Math.round(rr * 0.8), y - 2 - Math.round(rr * 0.12), Math.round(rr * 1.6), 1);
      }
      ctx.restore();
      if (this.keySpotted && Math.floor(this.keyTime * 1.5) !== Math.floor((this.keyTime - 1 / 60) * 1.5)) {
        // now and then, a glint off it
        this.play.vfx.twinkle(D.KEY_X + rand(-3, 3), F - 5, 3, ['#ffffff', '#e6d6ff', '#b07cff'], 3);
      }
      // the key itself, lit up through the dust
      if (glow > 0.5) {
        const bob = this.keySpotted ? Math.round(Math.sin(this.keyTime * 3) * 1) : 0;
        ctx.save();
        ctx.globalAlpha = 0.85 * glow;
        ctx.drawImage(c, x - Math.floor(c.width / 2), y - c.height - 1 + bob);
        ctx.restore();
      }
    }
  }

  NT.DesertEnd = DesertEnd;
})(window.NT);
