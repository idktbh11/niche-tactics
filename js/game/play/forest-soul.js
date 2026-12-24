/*
 * The end of the greenever forest: the black soul, in the black fog - and ellia with you. (How it goes anywhere:
 * js/game/play/soul-scene.js.) The state out here runs it (js/game/states/backwoods-state.js: this.soul), and the fog does
 * as it says (js/game/play/dark-forest.js). It goes much as the other two do, but it's black on black, and there's
 * somebody to look after:
 *
 *   the black   the last of the fog closes over everything, the two of you too: nothing. Then, on the right, two red eyes
 *               in it ("huh?"). The fog tears open round you, and round it - and there it is ("what the-")
 *   the beam    its hand comes up at you, red light gathering in it (the desert's: js/game/states/roof-state.js). You turn
 *               round to ellia, get both arms round her - the two of you screaming at once - and dive forward under it with
 *               her in them, slow motion, an impact frame: the beam goes over you both, burns a way clean through the fog,
 *               and blows a hole in the ground behind you. Over you roll, and up on one knee, still holding on to her.
 *               "what the hell is that?!" And then to her: "it's all right! stay behind me!" - and round behind you she goes
 *   the look    "wait a second." Close on it ("it seems like a boss type of enemy..."). Close on you, an arrow aimed
 *               straight up ("if i shoot at the sky while it's down...") - and on it, with daylight coming down on it
 *               ("...i could probably bring light to see better": the light's only what you're thinking of). "if i hit it
 *               enough, it'll probably drop."
 *   the roar    it draws itself up ("but if not..."), and roars: everything red, the fog blown away off half the forest,
 *               the leaves with it - and you, dug in between it and her, an arm round her, taking all of it, and her behind
 *               you with her hands over her ears, crying. "then i'm freaking screwed!" The fight's to come: for now it's
 *               gary's (js/game/states/reveal-state.js), as from the others
 *
 * Hold [pause] to skip it (straight to gary's). What's said is what's said to the desert's (NT.DesertScene) but for a couple
 * of lines of its own and her scream (NT.ForestScene: BACK). The two of you in one picture - in your arms, behind you - is
 * your sprite with her in it (js/art/hero-anims.js: grabHer and on); the rest of the time she's on her own feet
 * (js/game/play/companion.js: told, held).
 */
(function (NT) {
  'use strict';

  const { Ease, clamp, rand, pick, damp } = NT.Utils;
  const W = NT.Config.width;
  const FLOOR = NT.Forest.FLOOR;
  const OWN = ['behind', 'weakness']; // (the forest's own lines: the rest of what's said is the desert's)
  const LINES = ['huh', 'soul1', 'scream2', 'soul2', 'behind', 'soulPause', 'soulThink', 'weakness', 'soulThink3', 'beforeRoar', 'afterRoar'];
  const WARM = ['grabHer', 'dodgeHer', 'kneelHer', 'putBehind', 'behindMe', 'shelter', 'skyAim', 'skyHold', 'startle', 'idle'];
  const GUSTS = [[0.55, 0.08], [0.95, 0.16], [0.3, 0.07], [0.85, 0.22], [0, 0]]; // the fog tearing open: [how shut it is, for how long]
  const BACK = 24; // px: how far behind you she is
  // where it's clear, once it has: round you, round it (px each way), and how high up the middle of that is
  const ROUND = { you: { rx: 124, ry: 100, y: 228 }, it: { rx: 118, ry: 124, y: 204 } };
  const DAY = [[-46, 26, 1, 0.8], [2, 52, 4, 1], [44, 34, 2, 0.9]]; // the light coming down on it: [px from it, how wide, which, how bright]
  const RED = [168, 44, 64], GOLD = [255, 232, 160]; // the edge of light round it: off itself; and with some day on it
  const LEAVES = ['#6cb544', '#48923d', '#2f6a3a', '#b4862c'];
  const EYE = { x: -8, y: -14 }; // where her eyes are, down behind you (from your feet)

  const def = (id, gender) => (OWN.includes(id) ? NT.ForestScene : NT.DesertScene).line(id, gender);

  class ForestSoul extends NT.SoulScene {
    constructor(play) {
      super(play);
      this.from = play.player.x; // where you were stood when it went for you
      this.blast = null; // where its beam went into the ground (x)
      this.day = 0; // daylight coming down on it (0-1: you're only thinking about it)
      this.windK = 0; // the roar, going past you (0-1)
      this.streaks = [];
      this.aura = NT.Lighting.glow(112, '#7a1428', 6, 1.1);
      this.hot = NT.Lighting.glow(58, '#ff3a2a', 6, 1.5);
      this.wide = NT.Lighting.glow(190, '#b01c20', 7, 1.2);
      this.warm = NT.Lighting.glow(150, '#8c8450', 7, 1.2);
    }

    def(id) {
      return def(id, this.play.gender);
    }

    // --- the scene ------------------------------------------------------------------------------

    *scene() {
      const play = this.play, g = this.game, p = play.player, pal = play.pal, fog = play.fog, P = this.pose, box = play.box;
      this.stopYou('idle');
      play.skipHint = 5;
      pal.told({ to: p.x - BACK, speed: 90, facing: 1 });
      // the last of it closes over everything
      g.audio.play('fogRoll');
      g.audio.music.stop(1.6);
      g.tweens.to(play, { bars: 1 }, 0.8, { ease: Ease.outQuad });
      const shut = g.tweens.to(fog, { shut: 1 }, 1.4, { ease: Ease.inQuad });
      yield () => shut.done;
      this.cam = this.home; // (moved while there's nothing to see)
      this.clearings();
      for (const a of WARM) {
        p.rig.warm([a]); // (what you're about to do, drawn ahead of time)
        yield 0.05;
      }
      pal.place(p.x - BACK, 1);
      yield 1;
      // over on the right, in all that black: two red eyes
      yield* this.eyesFirst();
      // it tears open, a bit at a time... and there it is
      g.audio.play('fogBlast', { soft: true });
      for (const [k, d] of GUSTS) {
        fog.shut = k;
        if (k < 0.6) this.seen = 1;
        yield d;
      }
      this.thereItIs();
      pal.told({ anim: 'cower', facing: 1 });
      yield 0.9;
      p.setAnim('startle', true);
      const what = this.line('soul1', 0.05);
      // ...and straight away its arm comes up at you, red light gathering in its hand
      yield 0.6;
      g.tweens.to(P, { cast: 1 }, 0.35, { ease: Ease.outQuad });
      g.tweens.to(P, { orb: 1 }, 0.7, { ease: Ease.inQuad });
      g.audio.play('soulBeamCharge');
      yield () => what.done;
      yield 0.15;
      // round to her, and both arms round her; the two of you yelling
      const grab = p.rig.anim('grabHer');
      this.from = p.x;
      p.facing = -1;
      p.setAnim('grabHer', true);
      g.audio.play('grassStep');
      pal.told({ to: p.x - 13, speed: 180, anim: 'cower', facing: 1 });
      yield () => p.animTick >= grab.marks.got;
      pal.held = true;
      g.audio.play('clothShift');
      const her = NT.ForestScene.line('scream', play.gender);
      const scream = this.line('scream2', 0.1, { also: { who: 'right', text: her.text, face: her.face, voice: her.voice, said: her.said } });
      yield 0.3;
      // ...and off you go with her, forward, under it - and it fires at where you were standing
      const D = p.rig.anim('dodgeHer');
      play.timeScale = 0.3;
      p.facing = 1;
      this.dodge = { from: p.body.x, landed: false, anim: 'dodgeHer' };
      p.pinned = true;
      p.setAnim('dodgeHer', true);
      yield () => p.animTick >= D.marks.dive + 3;
      this.fire();
      yield () => !this.impact;
      play.vfx.flash('#ffffff', 0.3, 0.06);
      play.timeScale = 0.3;
      yield () => this.beam.t >= this.beam.life;
      this.beam = null;
      g.tweens.to(play, { timeScale: 1 }, 0.4, { ease: Ease.inQuad });
      g.tweens.to(P, { cast: 0 }, 0.6, { ease: Ease.inOutQuad });
      // ...out of the roll and up on one knee, eyes on it. You've still got her
      yield () => p.animTick >= D.marks.kneel + 8;
      yield () => scream.done;
      yield 0.5;
      this.dodge = null;
      p.pinned = false;
      p.body.y = FLOOR;
      p.setAnim('kneelHer', true);
      box.face('right', 'scared');
      yield 0.3;
      yield* this.say('soul2');
      yield 0.45;
      // to her: round behind you, and that's where she's staying
      const stay = this.line('behind', 0.35), at = this.def('behind').at.behind;
      yield () => stay.done || play.lineTime(stay) >= at;
      p.setAnim('putBehind', true);
      g.audio.play('clothShift');
      play.vfx.dust(p.x, FLOOR, 5, { spread: 9, up: 10 });
      yield () => stay.done && p.animTick >= p.rig.anim('putBehind').ticks - 40;
      p.setAnim('behindMe', true);
      yield 0.6;
      // something about it...
      yield* this.lookAtIt();
      // ...and what'd make it a lot easier
      yield* this.weakness();
      this.shot('wide');
      yield 0.4;
      yield* this.say('soulThink3');
      yield 0.5;
      // it draws itself up... and roars (and it stays back here for it: all of that, and the two of you in the way of it)
      yield* this.drawsUp();
      yield 1.2;
      box.face('right', 'sob');
      const screwed = this.line('afterRoar', 0.3);
      yield () => this.roaring <= 0;
      this.settle();
      yield () => screwed.done;
      yield 1.2;
      yield* this.toGary(1.2);
    }

    /** Two clear patches in it, one round each of you. (While it's shut, there's nothing to them.) */
    clearings() {
      const { you, it } = ROUND;
      this.you = { x: this.play.player.x + 14, y: you.y, rx: you.rx, ry: you.ry };
      this.it = { x: this.x, y: it.y, rx: it.rx, ry: it.ry };
      this.play.fog.holes = [this.you, this.it];
    }

    /** FIRE: everything stops on an impact frame, it all jolts, and the beam goes over you, through the fog and into the ground. */
    fire() {
      const play = this.play, g = this.game, hand = NT.BlackSoulArt.HAND(this.pose), x0 = this.x + hand.x, y0 = this.y() + hand.y;
      const slope = (FLOOR - 24 - y0) / (this.from - x0), x1 = x0 + (FLOOR - y0) / slope;
      this.beam = { t: 0.05, life: 0.37, x0, y0, slope, x1, hit: false };
      this.pose.orb = 0;
      this.slot = { x0, y0, x1, y1: FLOOR, w: 34 };
      play.fog.slots = [this.slot];
      g.audio.play('impactHit');
      g.audio.play('soulBeam');
      this.impact = { t: 0, life: 0.16, x: x0, y: y0 };
      play.timeScale = 0;
      g.camera.shake(1.3);
    }

    /** What'd help: close on you, an arrow aimed at the sky - and on it, with some light on it for once. */
    *weakness() {
      const play = this.play, g = this.game, p = play.player, pal = play.pal, at = this.def('weakness').at;
      // (she's still got hold of you)
      pal.held = false;
      pal.place(p.x - 11, 1);
      pal.told({ anim: 'clingBack', facing: 1 });
      p.setAnim('idle', true);
      this.shot('you');
      yield 0.35;
      const L = this.line('weakness', 0.45);
      let up = false, seen = false;
      while (!L.done) {
        const t = play.lineTime(L);
        if (!up && t >= at.sky) {
          up = true;
          p.setAnim('skyAim', true);
          g.audio.play('bowDraw');
          pal.told({ anim: 'lookSky', facing: 1 });
        }
        if (p.anim === 'skyAim' && p.animTick >= p.rig.anim('skyAim').marks.full + 4) p.setAnim('skyHold', true);
        if (!seen && t >= at.light) {
          seen = true;
          this.shot('soul');
          g.audio.play('lightDown');
          g.tweens.to(this, { day: 1 }, 0.9, { ease: Ease.outQuad });
        }
        yield null;
      }
      yield 0.25;
      // (...it'd be nice)
      const gone = g.tweens.to(this, { day: 0 }, 0.55, { ease: Ease.inQuad });
      yield () => gone.done;
      pal.held = true;
      p.setAnim('behindMe', true);
    }

    /** The roar: everything red, the fog blown away off half the forest and the leaves with it - and you, in the way. */
    roar() {
      const play = this.play, g = this.game, p = play.player, v = play.vfx, P = this.pose, fog = play.fog, cy = this.y() - 70;
      this.roaring = 2.9;
      g.audio.play('soulRoar');
      g.audio.play('fogBlast');
      g.tweens.to(P, { roar: 1 }, 0.16, { ease: Ease.outQuad });
      g.tweens.to(this, { redK: 1 }, 0.2, { ease: Ease.outQuad });
      g.camera.shake(1);
      v.flash('#ff2a2a', 0.25, 0.12);
      v.ring(this.x, cy, 8, 260, 4, 0.7, '#ff4a3a');
      v.ring(this.x, cy, 4, 180, 3, 0.5, '#7a1426');
      // the fog, blown off it in every direction
      fog.thin = 0.62;
      g.tweens.to(fog, { k: 0.4 }, 0.6, { ease: Ease.outQuad });
      g.tweens.to(this.it, { rx: 640, ry: 420 }, 0.7, { ease: Ease.outCubic });
      this.scraps(46);
      g.tweens.to(this, { windK: 1 }, 0.35, { ease: Ease.outQuad });
      for (const dx of [-250, -160, 90]) play.level.rustle(this.x + dx, play.camX, 1);
      // you, between it and her
      p.setAnim('shelter', true);
      g.tweens.to(p.body, { x: p.body.x - 12 }, 0.5, { ease: Ease.outQuad });
    }

    /** Bits of the fog, going past (behind the two of you: they're black, and there's your face to see). */
    scraps(n) {
      for (let i = 0; i < n; i++) {
        const a = rand(0, Math.PI * 2), r = rand(60, 140);
        this.play.vfx.particles.spawn({ x: this.x + Math.cos(a) * r, y: this.y() - 70 + Math.sin(a) * r * 0.8, vx: Math.cos(a) * rand(160, 420), vy: Math.sin(a) * rand(60, 200), drag: 0.7, life: rand(0.7, 1.5), colors: pick([['#3a2f4e', '#1c1629', '#0c0913'], ['#281f38', '#130f1d']]), size: pick([2, 3, 3, 4]), layer: 0 });
      }
    }

    /** ...dying away: and the fog coming back in. */
    settle() {
      const g = this.game, fog = this.play.fog;
      super.settle();
      g.tweens.to(this, { windK: 0 }, 0.7, { ease: Ease.outQuad });
      fog.thin = 0.2;
      g.tweens.to(this.it, { rx: 330, ry: 210 }, 3.2, { ease: Ease.inOutQuad });
    }

    // --- every frame --------------------------------------------------------------------------------

    /** dt: real time (the camera, the impact frame); sdt: the scene's (slow motion). */
    update(dt, sdt) {
      super.update(dt, sdt);
      const play = this.play, g = this.game, p = play.player;
      if (this.you) this.you.x = damp(this.you.x, p.x + 14, 5, sdt);
      this.updateBeam(dt, sdt);
      if (this.slot && !this.beam && (this.slot.w -= dt * 26) < 1) {
        // (the way it burnt through the fog, closing up again)
        this.slot = null;
        play.fog.slots = [];
      }
      // the roar: leaves and grass torn off everything, going past you
      if (this.windK > 0.05) {
        const lv = play.level;
        for (let i = 0; i < 4; i++) {
          if (Math.random() > dt * 34 * this.windK) continue;
          lv.particles.spawn({ x: this.x - rand(-60, 220), y: rand(70, FLOOR), vx: -rand(260, 520), vy: rand(-70, 40), ay: 20, life: rand(0.7, 1.4), colors: LEAVES, size: 1, sprite: NT.ForestArt.leaf(pick([0, 1, 3]), Math.floor(rand(0, 6))), wobble: 6, layer: 1, force: true });
        }
        if (Math.random() < dt * 24) play.vfx.particles.spawn({ x: p.x + rand(20, 200), y: FLOOR - 1, vx: -rand(140, 320), vy: -rand(10, 90), ay: 260, life: rand(0.4, 0.8), colors: NT.Forest.DEBRIS, size: pick([1, 1, 2]), floor: FLOOR - 1, layer: 1 });
        if (Math.random() < dt * 3) play.level.rustle(play.camX + rand(0, W), play.camX, 0.8);
        // (and ellia's tears, blown away off her cheeks)
        if (p.anim === 'shelter' && Math.random() < dt * 22) play.vfx.particles.spawn({ x: p.x + EYE.x + rand(-1, 3), y: FLOOR + EYE.y + rand(-1, 3), vx: -rand(40, 130), vy: -rand(10, 70), ay: 230, life: rand(0.35, 0.7), colors: ['#d8f4ff', '#8fd4ff', '#5cb8f4'], size: pick([1, 1, 2]), floor: FLOOR - 1, layer: 1 });
      }
      this.updateStreaks(dt);
      if (this.beam && Math.random() < dt * 20) g.camera.shake(0.35);
    }

    /** Its beam: into the ground behind you, and up comes the ground. */
    updateBeam(dt, sdt) {
      const B = this.beam, v = this.play.vfx, g = this.game, F = FLOOR;
      if (!B) return;
      B.t += sdt;
      if (Math.random() < sdt * 60) v.sparks(B.x1 + 2, F - 2, 1, 3, ['#ffffff', '#ffb0a0', '#ff3a2a']);
      if (B.hit || B.t <= 0.04) return;
      B.hit = true;
      this.blast = Math.round(B.x1);
      g.audio.play('soulBeamHit');
      g.camera.shake(1);
      v.burst(B.x1, F - 4, 16, 18, '#ffd0c0', 0.25);
      v.ring(B.x1, F - 2, 4, 48, 3, 0.3, '#ff3a2a');
      for (let k = 0; k < 36; k++) v.particles.spawn({ x: B.x1 + rand(-12, 12), y: F - rand(0, 4), vx: rand(-200, 200), vy: -rand(70, 300), ay: 540, drag: 0.3, life: rand(0.6, 1.3), colors: NT.Forest.DEBRIS, size: pick([1, 2, 2, 3]), floor: F - 1, bounce: 0.15, layer: 1 });
      for (let k = 0; k < 16; k++) v.particles.spawn({ x: B.x1 + rand(-6, 6), y: F - rand(0, 6), vx: rand(-150, 150), vy: -rand(40, 190), ay: 400, life: rand(0.3, 0.8), colors: ['#ffffff', '#ffb0a0', '#ff3a2a'], size: pick([1, 2]), floor: F - 1, layer: 1 });
    }

    /** The air going past, off the roar: lines of it, which go round you (and her). */
    updateStreaks(dt) {
      const p = this.play.player, S = this.streaks;
      if (this.windK > 0.05) while (S.length < 84) S.push({ x: p.x + rand(-200, 460), y: rand(FLOOR - 128, FLOOR - 2), v: rand(520, 920), len: rand(14, 54), hot: Math.random() < 0.4 });
      for (const s of S) s.x -= s.v * dt;
      this.streaks = S.filter((s) => s.x + s.len > p.x - 260 && this.windK > 0.02);
    }

    // --- drawing --------------------------------------------------------------------------------

    /** Its body: black, in the black - so there's a dull red light behind it, off itself, and an edge of it all round. (And where the beam came down.) */
    renderBody(ctx, ox, oy) {
      if (this.blast !== null) {
        const s = NT.ForestArt.scorch();
        ctx.drawImage(s, Math.round(this.blast - s.width / 2 + ox), FLOOR - 8 + oy);
      }
      if (this.seen <= 0) return;
      const P = this.pose, f = NT.BlackSoulArt.frame(P, this.t), x = Math.round(this.x + ox), y = Math.round(this.y() + oy), pulse = 0.92 + 0.08 * Math.sin(this.t * 3.1);
      NT.Lighting.bloom(ctx, this.aura, x, y - 66, this.seen * pulse * (0.62 + P.swell * 0.38) * (1 - this.day * 0.75));
      if (this.day > 0.01) {
        // (what you're thinking of: daylight, down behind it - and there's no missing it)
        NT.Lighting.bloom(ctx, this.warm, x, y - 60, this.day * 0.9);
        this.renderDay(ctx, ox, oy, this.day);
      }
      const edge = RED.map((c, i) => Math.round(c + (GOLD[i] - c) * this.day)).join(', ');
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.seen);
      this.play.fog.lit(ctx, (c) => c.drawImage(f.canvas, x - f.ax, y - f.ay), oy, edge);
      ctx.restore();
    }

    /** What shines through the fog: the light gathering in its hand, the beam, the red off it as it draws itself up (and roars), its eyes - and the day, if there was one. */
    renderGlow(ctx, ox, oy) {
      const P = this.pose, L = NT.Lighting, x = Math.round(this.x + ox), y = Math.round(this.y() + oy);
      if (this.day > 0.01) this.renderDay(ctx, ox, oy, this.day * 0.16);
      if (P.orb > 0.01) {
        const h = NT.BlackSoulArt.HAND(P);
        L.bloom(ctx, this.hot, x + h.x, y + h.y, P.orb * (0.7 + 0.2 * Math.sin(this.t * 34)));
      }
      const red = (P.swell * 0.4 + P.roar * 0.5) * this.seen;
      if (red > 0.01) L.bloom(ctx, this.wide, x, y - 70, red * (0.9 + 0.1 * Math.sin(this.t * 26)));
      if (this.beam) this.renderBeam(ctx, ox, oy);
      if (this.eyes > 0.01) {
        const gl = NT.BlackSoulArt.glow(P, this.t);
        ctx.save();
        ctx.globalAlpha = Math.min(1, this.eyes);
        ctx.drawImage(gl.canvas, x - gl.ax, y - gl.ay);
        ctx.restore();
      }
      if (this.streaks.length) this.renderStreaks(ctx, ox, oy);
    }

    /** Its beam: a column at a time (so it stays crisp), red, white-hot down the middle, flaring on and burning off; and the red light off it on everything it goes over. */
    renderBeam(ctx, ox, oy) {
      const B = this.beam, k = B.t < 0.05 ? B.t / 0.05 : Math.max(0, 1 - (B.t - B.life * 0.6) / (B.life * 0.4));
      if (k <= 0) return;
      const at = (x) => B.y0 + (x - B.x0) * B.slope + oy;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const [w, a] of [[92, 0.05], [74, 0.06], [58, 0.07], [42, 0.08], [28, 0.1], [18, 0.12]]) {
        ctx.fillStyle = 'rgba(200, 24, 30, ' + (a * k).toFixed(3) + ')';
        for (let x = Math.floor(B.x1 - w / 2); x < B.x0 + w / 2; x += 4) {
          // (rounded off past either end of it)
          const past = Math.max(0, B.x1 - x - 2, x + 2 - B.x0), h = 2 * Math.round(Math.sqrt(Math.max(0, (w * w) / 4 - past * past)));
          ctx.fillRect(x + ox, Math.round(at(clamp(x, B.x1, B.x0)) - h / 2), 4, h);
        }
      }
      ctx.restore();
      NT.Lighting.bloom(ctx, this.hot, B.x0 + ox, B.y0 + oy, k);
      NT.Lighting.bloom(ctx, this.hot, B.x1 + ox, FLOOR - 4 + oy, k);
      // The beam itself, dark round the outside, red, then white-hot; and the ball of light in its palm that it comes out of
      const hy = Math.round(B.y0 + oy);
      for (const [thick, round, c] of [[10, 7.5, 'rgba(160, 10, 24, 0.75)'], [6, 5.5, '#ff3030'], [2, 3.5, '#ffe2d8']]) {
        const w = Math.max(1, Math.round(thick * k)), R = round * Math.sqrt(k);
        ctx.fillStyle = c;
        for (let x = Math.floor(B.x1); x <= B.x0 + R; x++) {
          const sx = x + ox, d = Math.abs(x - B.x0);
          if (sx < -2 || sx > W + 2) continue;
          let top = hy, end = hy;
          if (x <= B.x0) {
            top = Math.round(at(x) + Math.sin(x * 0.4 + this.t * 60) * 0.6 - w / 2);
            end = top + w;
          }
          if (d < R) {
            const b = Math.floor(Math.sqrt(R * R - d * d));
            top = Math.min(top, hy - b);
            end = Math.max(end, hy + b + 1);
          }
          ctx.fillRect(sx, top, 1, end - top);
        }
      }
    }

    /** Daylight, down through the leaves and on to it (k: how much). */
    renderDay(ctx, ox, oy, k) {
      const A = NT.ForestArt;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const [dx, w, i, a] of DAY) {
        ctx.globalAlpha = Math.min(1, k * a * (0.86 + 0.14 * Math.sin(this.t * 1.7 + i)));
        ctx.drawImage(A.beam(w, 300, i), Math.round(this.x + dx - w / 2 + ox), FLOOR + 6 - 300 + oy);
        const s = A.pool(Math.round(w * 1.9));
        ctx.drawImage(s, Math.round(this.x + dx - s.width / 2 + ox), FLOOR + 6 - (s.height >> 1) + oy);
      }
      ctx.restore();
      // (dust in it)
      ctx.fillStyle = '#fff6c8';
      for (let i = 0; i < 22; i++) {
        const u = (i * 0.618 + this.t * 0.05) % 1, x = this.x - 62 + ((i * 37) % 118) + Math.sin(this.t + i) * 5 + (1 - u) * 60;
        ctx.globalAlpha = k * 0.7 * Math.sin(u * Math.PI);
        ctx.fillRect(Math.round(x + ox), Math.round(100 + u * 168 + oy), 1, 1);
      }
      ctx.globalAlpha = 1;
    }

    /** The air going past: each a line that bends round the two of you, over your heads. */
    renderStreaks(ctx, ox, oy) {
      const p = this.play.player, cx = p.x - 2, top = FLOOR - 46;
      ctx.save();
      for (const s of this.streaks) {
        ctx.globalAlpha = this.windK * (s.hot ? 0.5 : 0.38);
        ctx.fillStyle = s.hot ? '#ff7a62' : '#e8dcec';
        for (let x = s.x; x < s.x + s.len; x += 2) {
          // (lifted over you, the nearer it is to you the higher: up in front, and slower to come down behind)
          const d = x - cx, w = d > 0 ? 26 : 52, bump = Math.exp(-(d * d) / (w * w));
          const y = s.y > top ? s.y - (s.y - top + 8) * bump : s.y - 7 * bump;
          ctx.fillRect(Math.round(x + ox), Math.round(y + oy), 2, 1);
        }
      }
      ctx.restore();
    }

    /** The roar: everything red - but the two of you show through it (so there's you, stood in the way of it, and her hands over her ears). */
    renderRed(ctx) {
      const p = this.play.player;
      super.renderRed(ctx);
      ctx.save();
      ctx.globalAlpha = 0.45 * this.redK;
      p.rig.drawFrame(ctx, p.currentFrame(), p.x + p.ox, p.y + p.oy);
      ctx.restore();
    }

    /** The impact frame: stark black and white, lines bursting out from its hand, it and the two of you flat shapes, the beam. */
    renderImpact(ctx) {
      const play = this.play, I = this.impact, B = this.beam, p = play.player, cam = this.game.camera, flip = I.t > I.life * 0.5;
      const ox = -Math.round(play.camX) + Math.round(cam.shakeX), oy = Math.round(cam.shakeY);
      const f = NT.BlackSoulArt.frame(this.pose, this.t);
      const beam = (w) => (c) => {
        c.fillStyle = '#ffffff';
        for (let x = Math.floor(B.x1); x <= B.x0; x++) c.fillRect(x + ox, Math.round(B.y0 + (x - B.x0) * B.slope - w / 2 + oy), 1, w);
      };
      NT.Impact.draw(ctx, I.x + ox, I.y + oy, {
        flip,
        shapes: [
          { hot: !flip, draw: (c) => c.drawImage(f.canvas, Math.round(this.x - f.ax + ox), Math.round(this.y() - f.ay + oy)) },
          { draw: (c) => p.rig.drawFrame(c, p.currentFrame(), p.x + ox, p.y + oy) },
          { hot: true, draw: beam(12) },
          { draw: beam(4) },
        ],
      });
    }
  }

  /** Every voice file said in it (to load ahead of time). */
  ForestSoul.files = (gender) => LINES.map((id) => def(id, gender).voice).concat(NT.ForestScene.line('scream', gender).voice).filter(Boolean);
  NT.ForestSoul = ForestSoul;
})(window.NT);
