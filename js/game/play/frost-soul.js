/*
 * The end of the glacial frostlands: the black soul, out in the white. (How it goes anywhere: js/game/play/soul-scene.js.)
 * The frost state runs it (js/game/states/frost-state.js: this.soul); js/game/play/frost-end.js starts it, once you've
 * shoved your way on through the storm past the cave. It goes much as the desert's does (js/game/states/roof-state.js),
 * but out in the snow, and your sight's closed right in round you the whole time - it's plain enough out there, though:
 * black fire on white.
 *
 *   the white   the last of it comes down over everything, you too: nothing but white. Then, on the right, two red
 *               eyes in it ("huh?"). A gust tears the white open a bit at a time - and there it is ("what the-").
 *   the beam    its arm goes up, at the sky, and the storm over you goes red. You scream and dive forward out from
 *               under it as a beam comes straight down where you were standing - an impact frame (the snow stark
 *               black and white, lines bursting out from where it hits), slow motion, the snow blasted up and melted
 *               to the dirt. Up on one knee. "what the hell is that?!"
 *   the look    "wait a second." Close on it: its body shows through the fire ("it seems like a boss type of
 *               enemy..."). Close on you: down on one knee, a handful of snow, packed, and up with a snowball ("since
 *               it's snowy, i could probably get snowballs to throw at him...") - and close on it, coming up off the
 *               snow ("...once he starts to fly"). "if i hit it enough, it'll probably drop."
 *   the roar    it draws itself up ("but if not..."), and roars: everything red, the snow blasted up off the ground
 *               all round it and the storm flung at you - braced, shoved back a step, the snowball gone ("then i'm
 *               freaking screwed!"). The fight's to come: for now it's gary's (js/game/states/reveal-state.js), as
 *               from the desert's.
 *
 * Hold [pause] to skip it (straight to gary's). What's said is what's said to the desert's (NT.DesertScene) but for
 * its weakness (NT.FrostScene: 'weakness'). Its art is the desert's (js/art/blacksoul-art.js: pose.sky, the arm up).
 */
(function (NT) {
  'use strict';

  const { Ease, rand, pick } = NT.Utils;
  const W = NT.Config.width, H = NT.Config.height;
  const FLOOR = NT.Frost.FLOOR;
  const { flatShape } = NT.SoulScene;
  const OWN = ['weakness']; // (the frostlands' own lines: the rest of what's said is the desert's)
  const LINES = ['huh', 'soul1', 'scream2', 'soul2', 'soulPause', 'soulThink', 'weakness', 'soulThink3', 'beforeRoar', 'afterRoar'];

  const def = (id, gender) => (OWN.includes(id) ? NT.FrostScene : NT.DesertScene).line(id, gender);

  /**
   * Red light in the storm: soft, multiplied in (the white snow goes red with it; what's dark stays dark), r px round
   * (x, y), squashed to sy of that up and down. core: how red it is in the middle (0-255: the green and blue left).
   */
  function redHaze(ctx, x, y, r, alpha, sy = 1, core = 70) {
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.translate(Math.round(x), Math.round(y));
    ctx.scale(1, sy);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, 'rgb(255, ' + core + ', ' + Math.round(core * 0.85) + ')');
    g.addColorStop(0.5, 'rgb(255, ' + Math.round(150 + core * 0.4) + ', ' + Math.round(140 + core * 0.4) + ')');
    g.addColorStop(1, 'rgb(255, 255, 255)');
    ctx.fillStyle = g;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.restore();
  }

  class FrostSoul extends NT.SoulScene {
    constructor(play) {
      super(play);
      this.aim = 0; // the storm over you going red (0-1)
      this.aimX = play.player.x; // ...over where (it follows you, till you dive)
      this.swirl = 0; // (snow whirling up under it as it comes up off it)
      // (the beam: { t, life, x, hit })
    }

    def(id) {
      return def(id, this.play.gender);
    }

    // --- the scene ------------------------------------------------------------------------------

    *scene() {
      const play = this.play, g = this.game, p = play.player, v = play.vfx, lv = play.level, P = this.pose;
      this.stopYou('brace');
      // the last of it comes down over everything
      g.audio.play('whiteGust');
      g.audio.music.stop(1.6);
      play.level.gust = 3;
      const shut = g.tweens.to(lv, { blind: 1 }, 1.4, { ease: Ease.inQuad });
      yield () => shut.done;
      this.cam = this.home; // (moved while there's nothing to see)
      play.skipHint = 5;
      g.tweens.to(play, { bars: 1 }, 0.8, { ease: Ease.outQuad });
      yield 1.6;
      // over on the right, in all that white: two red eyes
      yield* this.eyesFirst();
      // a gust tears the white open, a bit at a time... and there it is
      g.audio.play('whiteGust');
      lv.gust = 3;
      for (const [k, d] of [[0.55, 0.08], [0.95, 0.16], [0.3, 0.07], [0.85, 0.22], [0, 0]]) {
        lv.blind = k;
        if (k < 0.6) this.seen = 1;
        yield d;
      }
      this.thereItIs();
      yield 0.9;
      p.setAnim('startle', true);
      const what = this.line('soul1', 0.05);
      // ...and straight away its arm goes up, at the sky - and the storm over you goes red
      yield 0.6;
      g.tweens.to(P, { sky: 1 }, 0.35, { ease: Ease.outQuad });
      g.tweens.to(this, { aim: 1 }, 0.9, { ease: Ease.inQuad });
      g.audio.play('soulBeamCharge');
      yield () => what.done;
      yield 0.15;
      const scream = this.line('scream2', 0.1);
      yield 0.3;
      // you dive: forward, out from under it... and down it comes, where you were standing
      const D = p.rig.anim('dodge');
      this.aimX = p.x;
      play.timeScale = 0.3;
      this.dodge = { from: p.body.x, landed: false };
      p.pinned = true;
      p.setAnim('dodge', true);
      yield () => p.animTick >= D.marks.dive + 3;
      // FIRE: everything stops on an impact frame, it all jolts, and the beam comes down through the snow
      this.beam = { t: 0.05, life: 0.42, x: this.aimX, hit: false };
      this.aim = 0;
      g.audio.play('impactHit');
      g.audio.play('soulBeam');
      this.impact = { t: 0, life: 0.16, x: this.aimX, y: FLOOR };
      play.timeScale = 0;
      g.camera.shake(1.3);
      yield () => !this.impact;
      v.flash('#ffffff', 0.3, 0.06);
      play.timeScale = 0.3;
      yield () => this.beam.t >= this.beam.life;
      this.beam = null;
      g.tweens.to(play, { timeScale: 1 }, 0.4, { ease: Ease.inQuad });
      g.tweens.to(P, { sky: 0 }, 0.6, { ease: Ease.inOutQuad });
      // ...out of the roll and up on one knee, eyes on it
      yield () => p.animTick >= D.marks.kneel + 8;
      yield () => scream.done;
      yield 0.5;
      yield () => p.animTick >= D.ticks - 1;
      this.dodge = null;
      p.pinned = false;
      p.body.y = FLOOR;
      p.setAnim('idle', true);
      yield 0.3;
      yield* this.say('soul2');
      yield 0.7;
      // something about it...
      yield* this.lookAtIt();
      // ...and there's snow everywhere: a snowball - and it, up off the snow
      yield* this.weakness();
      this.shot('wide');
      yield 0.4;
      yield* this.say('soulThink3');
      yield 0.6;
      // it draws itself up... and roars
      yield* this.drawsUp();
      yield 0.7;
      const screwed = this.line('afterRoar', 0.3);
      yield () => this.roaring <= 0 && screwed.done;
      this.settle();
      yield 1.3;
      yield* this.toGary(1.2);
    }

    /** Its weakness, out here: close on you - down for a handful of snow, packed, up with a snowball - then close on it, coming up off the snow. */
    *weakness() {
      const play = this.play, g = this.game, p = play.player, v = play.vfx;
      const at = def('weakness', play.gender).at, sc = p.rig.anim('scoop');
      this.shot('you');
      p.setAnim('scoop', true);
      p.animRate = sc.marks.up / 60 / at.up; // (up with it as "snowballs" is said)
      const L = this.line('weakness', 0.3);
      let grabbed = false, flown = false;
      while (!L.done) {
        if (!grabbed && p.anim === 'scoop' && p.animTick >= sc.marks.grab) {
          grabbed = true;
          g.audio.play('snowPack');
          v.dust(p.x + 8, FLOOR, 4, { spread: 5, up: 8 });
        }
        if (p.anim === 'scoop' && p.animTick >= sc.ticks - 1) {
          p.animRate = 1;
          p.setAnim('ballHold', true);
        }
        if (!flown && play.lineTime(L) >= at.fly) {
          flown = true;
          this.shot('soul');
          this.swirl = 1.8;
          g.audio.play('soulCrackle');
          g.tweens.to(this, { lift: 14 }, 1.4, { ease: Ease.inOutQuad });
        }
        yield null;
      }
      p.animRate = 1;
      if (p.anim !== 'ballHold') p.setAnim('ballHold', true);
      yield 0.4;
      g.tweens.to(this, { lift: 0 }, 1.2, { ease: Ease.inOutQuad });
    }

    /** The roar: everything red, the snow blasted up off the ground all round it, the storm flung at you - braced, shoved back a step, the snowball gone. */
    roar() {
      const play = this.play, g = this.game, p = play.player, v = play.vfx, P = this.pose, cy = this.y() - 70;
      this.roaring = 2.9;
      g.audio.play('soulRoar');
      g.audio.play('whiteGust');
      g.tweens.to(P, { roar: 1 }, 0.16, { ease: Ease.outQuad });
      g.tweens.to(this, { redK: 1 }, 0.2, { ease: Ease.outQuad });
      g.camera.shake(1);
      v.flash('#ff2a2a', 0.25, 0.12);
      v.ring(this.x, cy, 8, 260, 4, 0.7, '#ff4a3a');
      v.ring(this.x, cy, 4, 180, 3, 0.5, '#7a1426');
      play.level.gust = 3;
      const hand = p.at(6, -24);
      for (let i = 0; i < 7; i++) v.particles.spawn({ x: hand.x + rand(-2, 2), y: hand.y + rand(-2, 2), vx: -rand(30, 110), vy: -rand(0, 50), ay: 320, life: rand(0.3, 0.6), colors: ['#ffffff', '#c4d2e8'], size: pick([1, 2]), floor: FLOOR - 1, layer: 1 });
      p.setAnim('brace', true);
      g.tweens.to(p.body, { x: p.body.x - 12 }, 0.45, { ease: Ease.outQuad });
    }

    // --- every frame --------------------------------------------------------------------------------

    /** dt: real time (the camera, the impact frame); sdt: the scene's (slow motion). */
    update(dt, sdt) {
      super.update(dt, sdt);
      const play = this.play, g = this.game, v = play.vfx, p = play.player, lv = play.level;
      // the storm over you going red: it follows you (till you dive)
      if (this.aim > 0 && !this.dodge && !this.beam) this.aimX = p.x;
      // the beam, down through the snow: blasting it up, melting it to the dirt
      const B = this.beam;
      if (B) {
        B.t += sdt;
        if (Math.random() < sdt * 50) v.sparks(B.x + rand(-6, 6), FLOOR - 2, pick([-1, 1]), 3, ['#ffffff', '#ffb0a0', '#ff3a2a']);
        if (!B.hit && B.t > 0.04) {
          B.hit = true;
          g.audio.play('soulBeamHit');
          g.audio.play('meltHiss');
          g.camera.shake(1);
          lv.melt = { x: B.x };
          lv.steamAt = B.x;
          lv.steam = 8;
          v.burst(B.x, FLOOR - 4, 16, 18, '#ffd0c0', 0.25);
          v.ring(B.x, FLOOR - 2, 4, 44, 3, 0.3, '#ff3a2a');
          for (let k = 0; k < 34; k++) v.particles.spawn({ x: B.x + rand(-10, 10), y: FLOOR - rand(0, 4), vx: rand(-220, 220), vy: -rand(60, 280), ay: 520, drag: 0.3, life: rand(0.5, 1.2), colors: ['#ffffff', '#e2ebf8', '#b8c8e4'], size: pick([1, 2, 2, 3]), floor: FLOOR - 1, bounce: 0.1, layer: 1 });
          for (let k = 0; k < 14; k++) v.particles.spawn({ x: B.x + rand(-6, 6), y: FLOOR - rand(0, 6), vx: rand(-140, 140), vy: -rand(40, 180), ay: 400, life: rand(0.3, 0.7), colors: ['#ffffff', '#ffb0a0', '#ff3a2a'], size: pick([1, 2]), floor: FLOOR - 1, layer: 1 });
        }
        if (Math.random() < dt * 20) g.camera.shake(0.35);
      }
      // coming up off the snow: the snow whirled up under it
      if (this.swirl > 0) {
        this.swirl -= dt;
        if (Math.random() < dt * 30) v.particles.spawn({ x: this.x + rand(-26, 26), y: FLOOR - rand(0, 3), vx: rand(-30, 30), vy: -rand(20, 70), drag: 0.8, life: rand(0.6, 1.1), colors: ['#ffffff', '#e2ebf8'], size: pick([1, 2]), layer: 1 });
      }
      // the roar: the snow blasted up off the ground and rolling out from it, at you
      if (this.roaring > 0) {
        for (let i = 0; i < 3; i++) {
          if (Math.random() > dt * 30) continue;
          const d = rand(10, 280);
          v.particles.spawn({ x: this.x - d, y: FLOOR - rand(0, 3), vx: -rand(90, 240), vy: -rand(30, 150), ay: 260, drag: 0.4, life: rand(0.5, 1), colors: ['#ffffff', '#e2ebf8', '#b8c8e4'], size: pick([1, 2, 2]), floor: FLOOR - 1, layer: 1 });
        }
        if (Math.random() < dt * 3) lv.gust = Math.max(lv.gust, 1);
      }
    }

    // --- drawing --------------------------------------------------------------------------------

    /** Its body, out in the storm (over the white round you: you can see it - but not once the white's over everything). */
    renderBody(ctx, ox, oy) {
      if (this.seen <= 0) return;
      const f = NT.BlackSoulArt.frame(this.pose, this.t), y = this.y();
      // a shadow on the snow under it (fainter the higher it's come)
      const k = 0.32 * this.seen * (1 - this.lift / 30);
      const style = k > 0 && NT.Transitions.ditherStyle(ctx, k, '#5a6c96');
      if (style) {
        ctx.fillStyle = style;
        ctx.fillRect(Math.round(this.x - 18 + ox), FLOOR - 1 + oy, 36, 2);
        ctx.fillRect(Math.round(this.x - 12 + ox), FLOOR + 1 + oy, 24, 1);
      }
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.seen);
      ctx.drawImage(f.canvas, Math.round(this.x - f.ax + ox), Math.round(y - f.ay + oy));
      ctx.restore();
    }

    /** What shines through the white: the red over you, the beam, the red off it as it charges (and roars), its eyes. */
    renderGlow(ctx, ox, oy) {
      const y = this.y();
      if (this.aim > 0.01) this.renderAim(ctx, ox, oy);
      if (this.beam) this.renderBeam(ctx, ox, oy);
      if (this.seen > 0) redHaze(ctx, this.x + ox, y - 70 + oy, 120, (this.pose.swell * 0.45 + this.pose.roar * 0.5) * this.seen, 1, 110);
      if (this.eyes > 0.01) {
        const gl = NT.BlackSoulArt.glow(this.pose, this.t);
        ctx.save();
        ctx.globalAlpha = Math.min(1, this.eyes);
        ctx.drawImage(gl.canvas, Math.round(this.x - gl.ax + ox), Math.round(y - gl.ay + oy));
        ctx.restore();
      }
    }

    /** The storm over you going red, and a shaft of it down to you, and the snow round your feet: where it's coming down. */
    renderAim(ctx, ox, oy) {
      const k = this.aim, x = Math.round(this.aimX + ox), F = FLOOR + oy;
      redHaze(ctx, x, oy - 30, 170, k, 0.8);
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      const w = Math.round(6 + 12 * k), g = Math.round(255 - 120 * k);
      ctx.fillStyle = 'rgb(255, ' + g + ', ' + Math.round(g * 0.95) + ')';
      ctx.fillRect(x - (w >> 1), 0, w, F);
      ctx.restore();
      redHaze(ctx, x, F - 1, 34, k, 0.25, 110);
      // (about to come: a thin line of it flickering down the middle)
      if (k > 0.6 && Math.floor(this.t * 30) % 2 === 0) {
        ctx.fillStyle = '#ff3a2a';
        ctx.fillRect(x, 0, 1, F);
      }
    }

    /** The beam: straight down, red, a white-hot core, a row at a time (so it stays crisp), flaring on and burning off. */
    renderBeam(ctx, ox, oy) {
      const B = this.beam, k = B.t < 0.05 ? B.t / 0.05 : Math.max(0, 1 - (B.t - B.life * 0.6) / (B.life * 0.4));
      if (k <= 0) return;
      const x = B.x + ox, bottom = FLOOR + oy + 2;
      redHaze(ctx, x, oy - 30, 190, k, 0.8, 40);
      redHaze(ctx, x, FLOOR + oy - 1, 70, k, 0.25, 60);
      const outer = Math.max(1, Math.round(22 * k)), mid = Math.max(1, Math.round(13 * k)), core = Math.max(1, Math.round(5 * k));
      for (let y = -6; y < bottom; y++) {
        const s = Math.round(Math.sin(y * 0.35 + this.t * 60) * 0.7);
        ctx.fillStyle = 'rgba(160, 10, 24, 0.8)';
        ctx.fillRect(Math.round(x - outer / 2) + s, y, outer, 1);
        ctx.fillStyle = '#ff3030';
        ctx.fillRect(Math.round(x - mid / 2) + s, y, mid, 1);
        ctx.fillStyle = '#ffe2d8';
        ctx.fillRect(Math.round(x - core / 2) + s, y, core, 1);
      }
      // where it hits: white-hot
      ctx.fillStyle = '#ffe2d8';
      ctx.fillRect(Math.round(x - outer * 0.8), bottom - 4, Math.round(outer * 1.6), 3);
    }

    /**
     * The impact frame, the instant it comes down: the snow gone to stark black and white - lines bursting out from where
     * it hits, you and it as flat shapes, the beam - and then the same, flipped. A few frames, everything held still.
     */
    renderImpact(ctx) {
      const play = this.play, I = this.impact, flip = I.t > I.life * 0.5, cam = this.game.camera, p = play.player;
      const ink = flip ? '#f6f0ea' : '#060406', paper = flip ? '#060406' : '#f6f0ea', hot = flip ? '#ff2a2a' : '#c40c18';
      const ox = -Math.round(play.camX) + Math.round(cam.shakeX), oy = Math.round(cam.shakeY);
      ctx.fillStyle = ink;
      ctx.fillRect(0, 0, W, H);
      const cx = I.x + ox, cy = I.y + oy;
      ctx.fillStyle = paper;
      ctx.beginPath();
      for (let i = 0; i < 44; i++) {
        const a = (i / 44) * Math.PI * 2 + Math.sin(i * 12.9) * 0.05, w = 0.006 + ((i * 7) % 5) * 0.003, r0 = 26 + ((i * 13) % 4) * 9;
        ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
        ctx.lineTo(cx + Math.cos(a - w) * 900, cy + Math.sin(a - w) * 900);
        ctx.lineTo(cx + Math.cos(a + w) * 900, cy + Math.sin(a + w) * 900);
        ctx.closePath();
      }
      ctx.fill();
      if (this.seen > 0) {
        const f = NT.BlackSoulArt.frame(this.pose, this.t);
        ctx.drawImage(flatShape(f.canvas, flip ? paper : hot), Math.round(this.x - f.ax + ox), Math.round(this.y() - f.ay + oy));
      }
      p.rig.drawFrame(ctx, p.rig.silhouette(p.currentFrame(), paper), p.x + ox, p.y + oy);
      // the beam, thick, straight down through it all
      ctx.fillStyle = hot;
      ctx.fillRect(Math.round(cx - 8), 0, 16, Math.round(cy) + 2);
      ctx.fillStyle = paper;
      ctx.fillRect(Math.round(cx - 3), 0, 6, Math.round(cy) + 2);
    }
  }

  /** Every voice file said in it (to load ahead of time). */
  FrostSoul.files = (gender) => LINES.map((id) => def(id, gender).voice).filter(Boolean);
  NT.FrostSoul = FrostSoul;
})(window.NT);
