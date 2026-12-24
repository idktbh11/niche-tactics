/*
 * The far end of the glacial frostlands (the frost state, js/game/states/frost-state.js, runs it):
 *
 *   the cave    a long way into the blizzard (Frost.CAVE_AT), with it about as bad as it gets, the wind drops for
 *               a moment and you can see: the camera goes on to a cave - a great heap of glacier ice standing back
 *               off the way, a way in at the foot of it, dark inside - and you're glad to see it ("yes! a cave!" /
 *               "finally! a cave!"). Then the wind comes back worse than ever (worse, from here on: all but a
 *               whiteout, and past the cave the snow's a wall of white), and you'd better hurry.
 *   too far     past the cave the white gets thicker the further you go, and the wind stops you dead in it (the
 *               frost state's windWalk: ahead) - and at Frost.WALL_AT there's no going on at all. The first time
 *               you get a way into it, a gust throws you back out of it ("i can't even go any further"). It's the
 *               cave or nothing...
 *   the push    ...until vuka's told you the way on (story.vuka). Then the white lets you in - slowly, all of it
 *               round you, the view closed right in - and at Frost.WALL_AT the storm takes hold of you and shoves
 *               you back. Mash [space] to shove on into it, a step a time (stop and it has you back out of it,
 *               and you're yours again). The further on, the more the white comes down over everything, you too
 *               (blindAt); near the end, "come on!" ("come on, don't die on me, buddy!") - and at Frost.END_AT
 *               (not before you've said it) you're through: into the white, and the black soul
 *               (js/game/play/frost-soul.js).
 *   in          at the cave's mouth ([interact]): up to it, and in out of the wind, into the dark - and into the cave
 *               (js/game/states/cave-state.js).
 *   out         walked back out of the cave (outOf): out of its mouth, back into the wind.
 *
 * story.cave is saved once you've seen the cave (and the storm's got worse); a save continued after that starts a
 * little way short of it, the storm as bad as it got. Hold [pause] to skip the cave or the gust (not going in, and
 * not the push: that's yours to do).
 */
(function (NT) {
  'use strict';

  const { Ease, rand, approach } = NT.Utils;
  const W = NT.Config.width;
  const SPOT = 280; // px short of the cave's mouth: where you see it (once the wind drops)
  const THROWN = 0.42; // how far into the white (Frost.whiteAt) you get before the wind throws you back (the first time)
  const LULL = 0.3; // how bad the blizzard is while the wind's dropped (Frost.stormAt: 0-1)
  // the push (once vuka's told you the way on): how far a heave gets you (px) and how fast (px a second), how hard the
  // storm shoves you back (px a second, from Frost.WALL_AT to Frost.END_AT), how far on you say "come on!" (0-1), and
  // the white coming down over everything (from how far on, and how thick by the end, before it's all there is)
  const PUSH = { step: 9, rate: 80, back: [9, 17], line: 0.6, blind: [0.45, 0.85] };
  const STRIDE = 2.6; // (ticks of your braced walk a px: a heave's about a step)
  const smooth = (x) => {
    const t = Math.max(0, Math.min(1, x));
    return t * t * (3 - 2 * t);
  };
  const along = (x) => Math.max(0, Math.min(1, (x - NT.Frost.WALL_AT) / (NT.Frost.END_AT - NT.Frost.WALL_AT)));
  /** How much of the white's come down over everything, at x (past the cave, once you can go on into it). */
  const blindAt = (x) => PUSH.blind[1] * smooth((along(x) - PUSH.blind[0]) / (1 - PUSH.blind[0]));

  class FrostEnd {
    constructor(play) {
      this.play = play;
      this.game = play.game;
      this.beat = null; // which beat is running ('cave' | 'thrown' | 'in')
      this.cam = null; // the camera, while a beat has it: { x }
      this.worse = play.hero.story.cave ? 1 : 0; // the storm after the cave's been seen: worse than ever (0-1)
      this.lull = 0; // the wind dropping for a moment, so you can see the cave (0-1)
      this.thrown = false; // (thrown back out of the white: only the first time)
      this.alpha = 1; // you, going into the cave
      this.push = null; // shoving on into the storm past the cave: { owed (px still to go of your heaves), said, talking }
      this.said = false; // ("come on!": once)
    }

    get story() {
      return this.play.hero.story;
    }

    /** How bad the blizzard is, where it was stormAt: worse once you've seen the cave, and less while the wind drops. */
    storm(S) {
      const bad = S + (1 - S) * this.worse * 0.85;
      return bad + (LULL - bad) * this.lull;
    }

    // --- the beats ----------------------------------------------------------------------------

    /** What happens next, if anything (called while you're out there and in control). */
    check() {
      const play = this.play, p = play.player, F = NT.Frost;
      if (this.beat || !p.onGround || p.state === 'ko' || play.snowballed) return;
      if (p.state !== 'idle' && p.state !== 'run') return;
      if (!this.story.cave) {
        if (p.x >= F.CAVE_AT - SPOT) this.start('cave', this.caveScene());
        return;
      }
      if (!this.thrown && !this.story.vuka && F.whiteAt(p.x) >= THROWN) {
        this.thrown = true;
        this.start('thrown', this.thrownScene());
      }
    }

    /** A beat starts - you're stopped there and then (its script only runs from the next frame: nothing gets in first). */
    start(name, gen) {
      this.beat = name;
      this.freeze();
      this.play.script = this.game.scripts.start(gen);
    }

    /** You stop where you are (nothing out here can touch you while a beat runs). */
    freeze() {
      const play = this.play, p = play.player;
      play.cutscene = true;
      play.tip = null;
      p.control = false;
      p.body.vx = 0;
      p.toFree();
      p.state = 'scripted';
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

    /** The cave: the wind drops, the camera goes on to it, and you're glad to see it - then the wind's back, worse. */
    *caveScene() {
      const play = this.play, g = this.game, p = play.player, F = NT.Frost;
      p.facing = 1;
      p.setAnim('brace', true);
      yield 0.3;
      // the wind drops...
      g.audio.play('windDrop');
      g.tweens.to(this, { lull: 1 }, 1.4, { ease: Ease.inOutQuad });
      yield 1;
      // ...and there it is
      p.setAnim('idle', true);
      play.vfx.label(p.x, p.y - 48, '!', '#ffe27a', true);
      g.audio.play('caveReveal');
      this.cam = { x: play.camX };
      const to = g.tweens.to(this.cam, { x: F.CAVE_AT - W / 2 }, 1.8, { ease: Ease.inOutCubic });
      yield () => to.done;
      yield 0.5;
      yield* play.say('cave', { hold: 0.35 });
      yield* this.worsen();
      const back = g.tweens.to(this.cam, { x: p.x - W / 2 + 36 }, 1.1, { ease: Ease.inOutCubic });
      yield () => back.done;
      this.cam = null;
      p.setAnim('brace', true);
      play.breathe(3);
      yield* play.say('hurry', { hold: 0.3 });
      this.release();
    }

    /** The wind comes back, worse than ever: it roars up, the snow's thicker, and past the cave it's white (story.cave). */
    *worsen() {
      const play = this.play, g = this.game;
      g.tweens.kill(this);
      g.audio.play('blizzardRoar');
      g.camera.shake(0.6);
      play.level.gust = 4;
      play.vfx.flash('#ffffff', 0.4, 0.45);
      g.tweens.to(this, { lull: 0 }, 0.7, { ease: Ease.inQuad });
      g.tweens.to(this, { worse: 1 }, 2.4, { ease: Ease.inQuad });
      this.story.cave = true;
      play.save();
      for (let i = 0; i < 4; i++) {
        yield 0.4;
        g.camera.shake(0.3);
      }
      this.lull = 0;
      this.worse = 1;
    }

    /** Too far into the white: a gust throws you back out of it, and there's no getting on. */
    *thrownScene() {
      const play = this.play, g = this.game, p = play.player, v = play.vfx;
      g.audio.play('whiteGust');
      g.camera.shake(0.45);
      play.level.gust = 3;
      v.flash('#ffffff', 0.35, 0.3);
      for (let i = 0; i < 40; i++) v.particles.spawn({ x: play.camX + W + rand(0, 90), y: rand(150, 330), vx: -rand(320, 540), vy: rand(-20, 30), life: rand(1, 1.6), colors: ['#ffffff', '#e2ebf8', '#c2d2ec'], w: Math.round(rand(2, 6)), h: 1, layer: 1 });
      p.facing = 1;
      p.setAnim('hurt', true);
      v.dust(p.x, p.y, 6, { spread: 10, up: 12 });
      const back = g.tweens.to(p.body, { x: p.body.x - 46 }, 0.5, { ease: Ease.outQuad });
      yield () => back.done;
      p.setAnim('brace', true);
      yield 0.35;
      play.breathe(3);
      yield* play.say('tooFar', { hold: 0.35 });
      // (back the way you came, then)
      p.facing = -1;
      p.setAnim('idle', true);
      yield 0.3;
      this.release();
    }

    /** Into the cave: up to its mouth, and in, out of the wind, into the dark (and on into the cave state). */
    *inScene() {
      const play = this.play, g = this.game, p = play.player, F = NT.Frost;
      p.facing = p.x <= F.CAVE_AT ? 1 : -1;
      p.setAnim('walk', true);
      while (Math.abs(p.x - F.CAVE_AT) > 0.5) {
        p.body.x = approach(p.body.x, F.CAVE_AT, 0.8);
        yield null;
      }
      p.setAnim('idle', true);
      yield 0.35;
      // in you go: back into the dark, the wind dying away behind you
      g.audio.play('caveIn');
      p.setAnim('walk', true);
      p.animRate = 0.6;
      g.tweens.to(this, { alpha: 0 }, 0.9, { ease: Ease.inQuad });
      g.tweens.to(p.body, { y: p.body.y - 3 }, 0.9);
      yield 0.6;
      play.ambKind = null;
      g.audio.ambient(false);
      g.audio.music.stop(1.4);
      yield 0.5;
      p.animRate = 1;
      g.fadeColor = '#000000';
      const out = g.tweens.to(g, { fade: 1 }, 1.1, { ease: Ease.inQuad });
      yield () => out.done;
      g.audio.voice.stop();
      yield 0.4;
      play.leaving = true;
      play.save();
      g.states.change('cave', { slot: play.slot, arrive: true });
    }

    /** Back out of the cave (walked out of it): out of the dark of its mouth, into the wind again, facing back the way you
     *  came (or, once vuka's told you the way on, that way: on past it). */
    *outOf() {
      const play = this.play, g = this.game, p = play.player, F = NT.Frost;
      this.beat = 'out';
      this.freeze();
      this.alpha = 0;
      p.facing = this.story.vuka ? 1 : -1;
      p.body.x = F.CAVE_AT;
      p.body.y = play.level.floor - 3;
      play.camX = p.x - W / 2 + p.facing * 36;
      g.fadeColor = '#000000';
      g.fade = 1;
      g.tweens.to(g, { fade: 0 }, 0.6, { ease: Ease.outQuad });
      p.setAnim('walk', true);
      p.animRate = 0.6;
      g.audio.play('coldGust');
      g.tweens.to(this, { alpha: 1 }, 0.8, { ease: Ease.outQuad });
      g.tweens.to(p.body, { y: play.level.floor }, 0.8);
      yield 0.9;
      p.animRate = 1;
      p.setAnim(play.hero.coldProof ? 'idle' : 'brace', true);
      play.breathe(3);
      yield 0.3;
      this.beat = null;
      p.invuln = 0.5;
      play.startFree(); // (the HUD back, and you're free to go)
    }

    /** Hold [pause]: to the end of the beat that's running (not once you're going in, or coming out). */
    skip() {
      const play = this.play, g = this.game, p = play.player;
      if (!this.beat || this.beat === 'in' || this.beat === 'out') return false;
      g.scripts.stop(play.script);
      g.audio.voice.stop();
      play.box.hide();
      play.cues = [];
      g.tweens.kill(this);
      g.tweens.kill(p.body);
      if (this.beat === 'cave') {
        this.lull = 0;
        this.worse = 1;
        if (!this.story.cave) {
          this.story.cave = true;
          play.save();
        }
      }
      if (this.cam) play.camX = p.x - W / 2 + 36;
      p.setAnim('idle', true);
      this.release();
      return true;
    }

    // --- the push ------------------------------------------------------------------------------------

    /**
     * Past the cave, once vuka's told you the way on: at Frost.WALL_AT the storm takes hold of you, and from there on
     * it's a heave at a time (heave: [space]) against it shoving you back. Every frame (the frost state's update).
     */
    updatePush(dt) {
      const play = this.play, p = play.player, F = NT.Frost, P = this.push, g = this.game, v = play.vfx;
      if (!play.soul) play.level.blind = this.story.vuka ? blindAt(p.x) : 0;
      if (!P) {
        if (this.story.vuka && !this.beat && !play.soul && play.phase === 'free' && !play.cutscene && p.control && !play.recalling && p.state !== 'ko' && p.onGround && p.x >= F.WALL_AT) this.startPush();
        return;
      }
      const u = along(p.x);
      // your heaves, a step at a time; the storm shoving you back the whole time (harder in a gust)
      const moved = Math.min(P.owed, PUSH.rate * dt);
      P.owed -= moved;
      const back = (PUSH.back[0] + (PUSH.back[1] - PUSH.back[0]) * u) * (play.level.gust > 0 ? 1.35 : 1) * dt;
      p.body.x += moved - back;
      // stepping on into it (the steps go with how far you get), or - stopped a moment - braced and sliding back, your
      // feet ploughing the snow
      if (moved > 0) {
        P.still = 0;
        if (p.anim !== 'braceWalk') p.setAnim('braceWalk', true);
        p.animRate = 0;
        p.animTick += moved * STRIDE;
      } else {
        P.still += dt;
        if (P.still > 0.45 && p.anim !== 'brace') {
          p.setAnim('brace', true);
          p.animRate = 1;
        }
        if (Math.random() < dt * 14) v.particles.spawn({ x: p.x + rand(-4, 6), y: play.level.floor - 1, vx: -rand(10, 40), vy: -rand(8, 30), ay: 160, life: rand(0.3, 0.6), colors: ['#ffffff', '#e2ebf8'], size: 1, layer: 1 });
      }
      // near the end: "come on!" (and it won't let you through before you've said it)
      if (!this.said && u >= PUSH.line) {
        this.said = true;
        P.talking = true;
        g.scripts.start((function* () {
          yield* play.say('struggle', { hold: 0.2 });
          P.talking = false;
        })());
      }
      if (p.x >= F.END_AT) {
        if (!this.said || P.talking) {
          p.body.x = F.END_AT - 0.5;
          return;
        }
        this.through();
        return;
      }
      // shoved right back out of it: you're yours again (walk back in, and it has you again)
      if (p.x < F.WALL_AT - 8) this.stopPush();
    }

    /** The storm takes hold of you: braced, and it's shoving you back. */
    startPush() {
      const play = this.play, p = play.player, g = this.game;
      this.push = { owed: 0, talking: false, still: 0 };
      p.control = false;
      p.body.vx = 0;
      p.toFree();
      p.state = 'scripted';
      p.facing = 1;
      p.setAnim('brace', true);
      g.audio.play('whiteGust');
      g.camera.shake(0.3);
      play.level.gust = 2.5;
      play.breathe(3);
      g.audio.voice.preload(NT.FrostSoul.files(play.gender)); // (what's said at the end of it)
    }

    /** A heave on into it ([space]). */
    heave() {
      const P = this.push, play = this.play, p = play.player, v = play.vfx;
      if (!P) return;
      P.owed = Math.min(P.owed + PUSH.step, PUSH.step * 2.5);
      this.game.audio.play('snowShove');
      v.dust(p.x - 3, play.level.floor, 3, { spread: 6, up: 8 });
      this.game.camera.shake(0.04);
      if (Math.random() < 0.3) play.breathe(1);
    }

    /** ...and out of it again (shoved back out): yours to walk. */
    stopPush() {
      const p = this.play.player;
      this.push = null;
      p.animRate = 1;
      p.control = true;
      p.toFree();
    }

    /** Through: the white comes down over everything - and the black soul (js/game/play/frost-soul.js). */
    through() {
      const play = this.play, p = play.player;
      this.push = null;
      p.animRate = 1;
      play.tip = null;
      play.soul = new NT.FrostSoul(play);
      play.script = this.game.scripts.start(play.soul.scene());
    }

    /** What to press, while the storm has you. */
    get pushTip() {
      return this.push ? 'mash [space] to push on!' : null;
    }

    // --- you, at the cave -------------------------------------------------------------------------

    interactables(list) {
      list.push({ x: NT.Frost.CAVE_AT, y: this.play.level.floor, label: 'go into the cave', act: () => this.goIn() });
      return list;
    }

    goIn() {
      if (this.beat) return;
      this.start('in', this.inScene());
    }
  }

  FrostEnd.SPOT = SPOT;
  FrostEnd.THROWN = THROWN;
  FrostEnd.PUSH = PUSH;
  FrostEnd.blindAt = blindAt;
  NT.FrostEnd = FrostEnd;
})(window.NT);
