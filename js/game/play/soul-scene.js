/*
 * The black soul, turning up: what's the same about it wherever it does. The frostlands' (js/game/play/frost-soul.js, out in
 * the white) and the forest's (js/game/play/forest-soul.js, in the black fog) are both one of these; the desert's came first,
 * up in the wall's roof, and runs itself (js/game/states/roof-state.js). It's a cutscene in the place itself - the place's
 * state has it as this.soul, runs scene() and update(), and draws through render():
 *
 *   eyesFirst()   there's nothing to see. Then, on the right, two red eyes in it ("huh?")
 *   lookAtIt()    "wait a second." Close on it: its body shows through the fire ("it seems like a boss type of enemy...")
 *   drawsUp()     it draws itself up, everything shaking ("but if not...") - and roars (roar(): each place's own); then
 *                 it's over ("then i'm freaking screwed!"), and it's gary's (toGary; js/game/states/reveal-state.js): the
 *                 fight's to come
 *   shot(kind)    'wide' (you on the left, it on the right), or in close, blown up 2x: 'eyes', 'soul' (all of it), 'you'
 *   the dive      out from under its beam: this.dodge, while your dive's playing (anim: which one), moves you along with it
 *   the frame     the instant its beam goes off, everything stops, stark (this.impact: renderImpact(), each place's own)
 *
 * Hold [pause] to skip it (skip: straight to gary's). What's said is a place's own (def(id)); most of it's the desert's
 * (NT.DesertScene). What it looks like is js/art/blacksoul-art.js.
 */
(function (NT) {
  'use strict';

  const { Ease, clamp, rand, pick } = NT.Utils;
  const W = NT.Config.width, H = NT.Config.height;
  const AHEAD = 320; // how far on from you it is (the right of the view, in the wide shot)
  const LEFT = 200; // where you are in the wide shot (px from the left)

  /** A sprite as one flat colour (for the impact frame). */
  const flats = new WeakMap();
  function flatShape(canvas, color) {
    let m = flats.get(canvas);
    if (!m) flats.set(canvas, (m = {}));
    return m[color] || (m[color] = NT.Sprite.silhouette(canvas, color));
  }

  class SoulScene {
    constructor(play) {
      this.play = play;
      this.game = play.game;
      const p = play.player;
      this.floor = play.level.floor;
      this.x = p.x + AHEAD; // where it is
      this.home = p.x - LEFT; // the wide shot (camX)
      this.cam = null; // where the camera's held (camX), while the scene has it
      this.zoom = { k: 1, x: W / 2, y: H / 2 };
      this.buf = null; // (its close shots: the view drawn here, then the middle of it blown up)
      this.t = 0;
      this.eyes = 0; // its eyes, in all that (0-1)
      this.seen = 0; // the rest of it (0-1)
      this.lift = 0; // how far it's come up off the ground (px)
      this.pose = { cast: 0, sky: 0, swell: 0, roar: 0, core: 0, orb: 0 };
      this.beam = null; // while there is one (each place's own; t: how far into it)
      this.impact = null; // the impact frame when it goes off: { t, life, x, y }
      this.dodge = null; // you, diving out from under it: { from, landed, anim }
      this.charging = false;
      this.roaring = 0;
      this.redK = 0;
      this.crackleIn = 0;
      this.skipping = false;
    }

    /** Where its feet would be, now (it floats: bobbing). */
    y() {
      return this.floor - this.lift + Math.round(Math.sin(this.t * 2.2) * 2);
    }

    // --- what's said ----------------------------------------------------------------------------

    /** A line of it, as the dialogue box wants it: { text, face, voice, dur, at }. */
    def(id) {
      return NT.DesertScene.line(id, this.play.gender);
    }

    line(id, hold = 0.4, more = null) {
      const d = this.def(id);
      return this.play.box.say(Object.assign({ who: 'left', text: d.text, face: d.face, voice: d.voice, dur: d.dur, sync: d.sync, said: d.said, end: d.end, auto: true, hold }, more));
    }

    *say(id, hold) {
      const L = this.line(id, hold);
      yield () => L.done;
    }

    // --- the shots ------------------------------------------------------------------------------

    /** 'wide' (you on the left, it on the right), or in close: 'eyes', 'soul' (all of it) or 'you'. */
    shot(kind) {
      const p = this.play.player;
      if (kind === 'wide') {
        this.cam = this.home;
        this.zoom = { k: 1, x: W / 2, y: H / 2 };
        return;
      }
      // (the camera on it - or you - and the middle of the view blown up, 2x: still crisp)
      this.cam = Math.round((kind === 'you' ? p.x : this.x) - W / 2);
      const F = this.floor, y = kind === 'eyes' ? F + NT.BlackSoulArt.EYES.y - this.lift : kind === 'you' ? F - 24 : F - 66 - this.lift;
      this.zoom = { k: 2, x: W / 2, y };
    }

    // --- the parts of it that go the same everywhere ------------------------------------------------

    /** You, stopped (and nothing out here can touch you). */
    stopYou(anim) {
      const play = this.play, p = play.player;
      play.cutscene = true;
      play.tip = null;
      p.control = false;
      p.body.vx = 0;
      p.toFree();
      p.state = 'scripted';
      p.invuln = 1e9;
      p.facing = 1;
      p.setAnim(anim, true);
      this.game.tweens.to(play.hud, { show: 0 }, 0.3);
    }

    /** Over on the right, in all that: two red eyes. */
    *eyesFirst() {
      const g = this.game, p = this.play.player;
      g.audio.play('soulEyes');
      g.tweens.to(this, { eyes: 1 }, 1.2, { ease: Ease.inQuad });
      yield 1.8;
      this.shot('eyes');
      yield 2;
      this.shot('wide');
      yield 0.3;
      p.setAnim('startle', true);
      yield 0.5;
      yield* this.say('huh');
      yield 0.7;
    }

    /** ...and there it is. */
    thereItIs() {
      this.game.audio.play('soulSting');
      this.game.camera.shake(0.35);
      for (let i = 0; i < 18; i++) this.ember(true);
    }

    /** A close look at it: fire, nothing to hit... but there's a body in there. */
    *lookAtIt() {
      const g = this.game, P = this.pose;
      yield* this.say('soulPause');
      yield 0.5;
      this.shot('soul');
      yield 0.6;
      const think = this.line('soulThink', 0.3);
      yield this.def('soulThink').at.core;
      g.tweens.to(P, { core: 1 }, 0.55, { ease: Ease.inOutQuad });
      g.audio.play('soulCrackle');
      yield 1.7;
      g.tweens.to(P, { core: 0 }, 0.8, { ease: Ease.inOutQuad });
      yield () => think.done;
      yield 0.3;
    }

    /** It draws itself up... and roars. over: how long you get after what you say to that. */
    *drawsUp() {
      const g = this.game, P = this.pose;
      this.charging = true;
      g.audio.play('soulChargeUp');
      const swell = g.tweens.to(P, { swell: 1 }, 3, { ease: Ease.inQuad });
      yield 0.8;
      const ifNot = this.line('beforeRoar', 0.2);
      yield () => swell.done && ifNot.done;
      this.charging = false;
      yield 0.15;
      this.roar();
    }

    /** What it does to everything: each place's own. */
    roar() {}

    /** The roar, dying away. */
    settle() {
      const g = this.game;
      g.tweens.to(this.pose, { roar: 0, swell: 0.3 }, 0.8, { ease: Ease.inOutQuad });
      g.tweens.to(this, { redK: 0 }, 1.1, { ease: Ease.inQuad });
    }

    /** Out to gary's (the fight's to come). */
    *toGary(over) {
      const play = this.play, g = this.game;
      g.fadeColor = '#000000';
      const out = g.tweens.to(g, { fade: 1 }, over, { ease: Ease.inQuad });
      yield () => out.done;
      g.audio.voice.stop();
      g.audio.ambient(false);
      g.audio.music.stop(0.3);
      yield 0.6;
      play.leaving = true;
      play.save();
      g.states.change('reveal', { hero: play.slot, menuGone: true, arrive: true });
    }

    /** Hold [pause]: straight to the end of it (gary's). */
    skip() {
      const play = this.play, g = this.game;
      if (this.skipping || play.leaving) return;
      this.skipping = true;
      g.scripts.stop(play.script);
      g.audio.voice.stop();
      play.box.hide();
      play.cues = [];
      play.timeScale = 1;
      this.beam = null;
      this.impact = null;
      play.player.pinned = false;
      play.script = g.scripts.start(this.toGary(0.5));
    }

    // --- every frame --------------------------------------------------------------------------------

    /** A black ember coming off its fire. */
    ember(big) {
      const y = this.y();
      this.play.vfx.particles.spawn({ x: this.x + rand(-34, 34), y: y - rand(50, 125), vx: rand(-12, 12) - 20, vy: -rand(18, big ? 90 : 46), life: rand(0.6, 1.3), colors: ['#24122e', '#3a1838', '#7a1426'], size: pick([1, 1, 2]), layer: 1 });
    }

    /** dt: real time (the camera, the impact frame); sdt: the scene's (slow motion). */
    update(dt, sdt) {
      const g = this.game, v = this.play.vfx;
      this.t += sdt;
      if (this.seen > 0) {
        if (Math.random() < sdt * 10) this.ember(false);
        this.crackleIn -= sdt;
        if (this.crackleIn <= 0) {
          this.crackleIn = rand(0.6, 1.1);
          g.audio.play('soulCrackle');
        }
      }
      // the impact frame (real time: everything else is held still through it)
      if (this.impact) {
        this.impact.t += dt;
        if (this.impact.t >= this.impact.life) this.impact = null;
      }
      if (this.dodge) this.dive();
      // drawing itself up: its light pulled in from all round it, everything shaking harder and harder
      if (this.charging) {
        const k = this.pose.swell, cy = this.y() - 70;
        for (let i = 0; i < 3; i++) {
          if (Math.random() > sdt * 40) continue;
          const a = rand(0, Math.PI * 2), r = rand(70, 150), x = this.x + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.6;
          v.particles.spawn({ x, y, vx: (this.x - x) * 2.2, vy: (cy - y) * 2.2, life: 0.45, colors: ['#ff3a2a', '#ff8a6a', '#7a1426'], size: 1, layer: 1 });
        }
        if (Math.random() < dt * 12) g.camera.shake(0.06 + k * 0.3);
      }
      // the roar: everything shaking
      if (this.roaring > 0) {
        this.roaring -= dt;
        if (Math.random() < dt * 14) g.camera.shake(0.5 + 0.5 * Math.min(1, this.roaring));
      }
    }

    /** Your dive: forward through the air (off the ground), the roll on along it, up on a knee. */
    dive() {
      const D = this.dodge, play = this.play, p = play.player, F = this.floor;
      const A = p.rig.anim(D.anim || 'dodge'), T = p.animTick;
      const du = clamp((T - A.marks.dive) / (A.marks.roll - A.marks.dive), 0, 1), ru = clamp((T - A.marks.roll) / (A.marks.kneel - A.marks.roll), 0, 1);
      p.body.x = D.from + 30 * Ease.outQuad(du) + 14 * ru;
      p.body.y = F - Math.round(Math.sin(Math.PI * du) * 10);
      if (D.landed || T < A.marks.roll) return;
      D.landed = true;
      this.game.audio.play('diveThud');
      play.vfx.dust(p.x, F, 10, { spread: 16, up: 12 });
    }

    // --- drawing --------------------------------------------------------------------------------

    /** The whole view, with it in it: draw(ctx) is the place as ever (it calls renderBody and renderGlow where they go). */
    render(ctx, draw) {
      // the impact frame, the instant its beam goes off...
      if (this.impact) {
        this.renderImpact(ctx);
        return;
      }
      // ...a close shot: the view drawn as ever, then the middle of it blown up (2x: still crisp)...
      if (this.zoom.k > 1) {
        if (!this.buf) {
          this.buf = NT.Sprite.canvas(W, H);
          this.buf.getContext('2d').imageSmoothingEnabled = false;
        }
        const z = this.buf.getContext('2d'), k = this.zoom.k, w = W / k, h = H / k;
        z.fillStyle = '#000000';
        z.fillRect(0, 0, W, H);
        draw(z);
        const x0 = Math.round(clamp(this.zoom.x - w / 2, 0, W - w)), y0 = Math.round(clamp(this.zoom.y - h / 2, 0, H - h));
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(this.buf, x0, y0, w, h, 0, 0, W, H);
      } else {
        draw(ctx);
      }
      // ...and the roar: everything red
      if (this.redK > 0.01) this.renderRed(ctx);
    }

    renderBody() {}

    renderGlow() {}

    renderImpact() {}

    /** The roar: everything red. */
    renderRed(ctx) {
      const k = this.redK * (0.85 + 0.15 * Math.sin(this.t * 30));
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = 'rgb(255,' + Math.round(255 - 200 * k) + ',' + Math.round(255 - 210 * k) + ')';
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(150, 0, 0, ' + (0.22 * k).toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }

  SoulScene.AHEAD = AHEAD;
  SoulScene.LEFT = LEFT;
  SoulScene.flatShape = flatShape;
  NT.SoulScene = SoulScene;
})(window.NT);
