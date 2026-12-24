/*
 * The end of the glacial frostlands: the black soul, out in the white. The frost state runs it
 * (js/game/states/frost-state.js: this.soul); js/game/play/frost-end.js starts it, once you've shoved your way on
 * through the storm past the cave. It goes much as the desert's does (js/game/states/roof-state.js), but out in the
 * snow, and your sight's closed right in round you the whole time - it's plain enough out there, though: black fire
 * on white.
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

  const { Ease, clamp, rand, pick } = NT.Utils;
  const W = NT.Config.width, H = NT.Config.height;
  const FLOOR = NT.Frost.FLOOR;
  const AHEAD = 320; // how far on from you it is (the right of the view, in the wide shot)
  const LEFT = 200; // where you are in the wide shot (px from the left)
  const OWN = ['weakness']; // (the frostlands' own lines: the rest of what's said is the desert's)
  const LINES = ['huh', 'soul1', 'scream2', 'soul2', 'soulPause', 'soulThink', 'weakness', 'soulThink3', 'beforeRoar', 'afterRoar'];

  const def = (id, gender) => (OWN.includes(id) ? NT.FrostScene : NT.DesertScene).line(id, gender);

  /** A sprite as one flat colour (for the impact frame). */
  const flats = new WeakMap();
  function flatShape(canvas, color) {
    let m = flats.get(canvas);
    if (!m) flats.set(canvas, (m = {}));
    return m[color] || (m[color] = NT.Sprite.silhouette(canvas, color));
  }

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

  class FrostSoul {
    constructor(play) {
      this.play = play;
      this.game = play.game;
      const p = play.player;
      this.x = p.x + AHEAD; // where it is
      this.home = p.x - LEFT; // the wide shot (camX)
      this.cam = null; // where the camera's held (camX), while the scene has it
      this.zoom = { k: 1, x: W / 2, y: H / 2 };
      this.t = 0;
      this.eyes = 0; // its eyes in the white (0-1)
      this.seen = 0; // the rest of it (0-1)
      this.lift = 0; // how far it's come up off the snow (px)
      this.pose = { cast: 0, sky: 0, swell: 0, roar: 0, core: 0, orb: 0 };
      this.aim = 0; // the storm over you going red (0-1)
      this.aimX = p.x; // ...over where (it follows you, till you dive)
      this.beam = null; // { t, life, x, hit }
      this.impact = null; // the impact frame when it comes down: { t, life, x, y }
      this.dodge = null; // you, diving out from under it
      this.charging = false;
      this.roaring = 0;
      this.swirl = 0; // (snow whirling up under it as it comes up off it)
      this.redK = 0;
      this.crackleIn = 0;
      this.skipping = false;
    }

    /** Where its feet would be, now (it floats: bobbing, and up off the snow once it comes up). */
    y() {
      return FLOOR - this.lift + Math.round(Math.sin(this.t * 2.2) * 2);
    }

    // --- what's said ----------------------------------------------------------------------------

    line(id, hold = 0.4) {
      const d = def(id, this.play.gender);
      return this.play.box.say({ who: 'left', text: d.text, face: d.face, voice: d.voice, dur: d.dur, auto: true, hold });
    }

    *say(id) {
      const L = this.line(id);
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
      const y = kind === 'eyes' ? FLOOR + NT.BlackSoulArt.EYES.y - this.lift : kind === 'you' ? FLOOR - 24 : FLOOR - 66 - this.lift;
      this.zoom = { k: 2, x: W / 2, y };
    }

    // --- the scene ------------------------------------------------------------------------------

    *scene() {
      const play = this.play, g = this.game, p = play.player, v = play.vfx, lv = play.level, P = this.pose;
      // you, stopped (and nothing out here can touch you)
      play.cutscene = true;
      play.tip = null;
      p.control = false;
      p.body.vx = 0;
      p.toFree();
      p.state = 'scripted';
      p.invuln = 1e9;
      p.facing = 1;
      p.setAnim('brace', true);
      g.tweens.to(play.hud, { show: 0 }, 0.3);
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
      // a gust tears the white open, a bit at a time... and there it is
      g.audio.play('whiteGust');
      lv.gust = 3;
      for (const [k, d] of [[0.55, 0.08], [0.95, 0.16], [0.3, 0.07], [0.85, 0.22], [0, 0]]) {
        lv.blind = k;
        if (k < 0.6) this.seen = 1;
        yield d;
      }
      g.audio.play('soulSting');
      g.camera.shake(0.35);
      for (let i = 0; i < 18; i++) this.ember(true);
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
      yield* this.say('soulPause');
      yield 0.5;
      // a close look at it: fire, nothing to hit... but there's a body in there
      this.shot('soul');
      yield 0.6;
      const think = this.line('soulThink', 0.3);
      yield def('soulThink', play.gender).at.core;
      g.tweens.to(P, { core: 1 }, 0.55, { ease: Ease.inOutQuad });
      g.audio.play('soulCrackle');
      yield 1.7;
      g.tweens.to(P, { core: 0 }, 0.8, { ease: Ease.inOutQuad });
      yield () => think.done;
      yield 0.3;
      // ...and there's snow everywhere: a snowball - and it, up off the snow
      yield* this.weakness();
      this.shot('wide');
      yield 0.4;
      yield* this.say('soulThink3');
      yield 0.6;
      // it draws itself up...
      this.charging = true;
      g.audio.play('soulChargeUp');
      const swell = g.tweens.to(P, { swell: 1 }, 3, { ease: Ease.inQuad });
      yield 0.8;
      const ifNot = this.line('beforeRoar', 0.2);
      yield () => swell.done && ifNot.done;
      this.charging = false;
      yield 0.15;
      // ...and roars
      this.roar();
      yield 0.7;
      const screwed = this.line('afterRoar', 0.3);
      yield () => this.roaring <= 0 && screwed.done;
      g.tweens.to(P, { roar: 0, swell: 0.3 }, 0.8, { ease: Ease.inOutQuad });
      g.tweens.to(this, { redK: 0 }, 1.1, { ease: Ease.inQuad });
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
      const play = this.play, g = this.game, v = play.vfx, p = play.player, lv = play.level;
      this.t += sdt;
      if (this.seen > 0) {
        if (Math.random() < sdt * 10) this.ember(false);
        this.crackleIn -= sdt;
        if (this.crackleIn <= 0) {
          this.crackleIn = rand(0.6, 1.1);
          g.audio.play('soulCrackle');
        }
      }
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
      // the impact frame (real time: everything else is held still through it)
      if (this.impact) {
        this.impact.t += dt;
        if (this.impact.t >= this.impact.life) this.impact = null;
      }
      // your dive: forward through the air (lifted off the snow), the roll on along it, up on a knee
      if (this.dodge) {
        const Dg = this.dodge, A = p.rig.anim('dodge'), T = p.animTick;
        const du = clamp((T - A.marks.dive) / (A.marks.roll - A.marks.dive), 0, 1), ru = clamp((T - A.marks.roll) / (A.marks.kneel - A.marks.roll), 0, 1);
        p.body.x = Dg.from + 30 * Ease.outQuad(du) + 14 * ru;
        p.body.y = FLOOR - Math.round(Math.sin(Math.PI * du) * 10);
        if (!Dg.landed && T >= A.marks.roll) {
          Dg.landed = true;
          g.audio.play('diveThud');
          v.dust(p.x, FLOOR, 10, { spread: 16, up: 12 });
        }
      }
      // coming up off the snow: the snow whirled up under it
      if (this.swirl > 0) {
        this.swirl -= dt;
        if (Math.random() < dt * 30) v.particles.spawn({ x: this.x + rand(-26, 26), y: FLOOR - rand(0, 3), vx: rand(-30, 30), vy: -rand(20, 70), drag: 0.8, life: rand(0.6, 1.1), colors: ['#ffffff', '#e2ebf8'], size: pick([1, 2]), layer: 1 });
      }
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
      // the roar: everything shaking, the snow blasted up off the ground and rolling out from it, at you
      if (this.roaring > 0) {
        this.roaring -= dt;
        if (Math.random() < dt * 14) g.camera.shake(0.5 + 0.5 * Math.min(1, this.roaring));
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

  /** Every voice file said in it (to load ahead of time). */
  FrostSoul.files = (gender) => LINES.map((id) => def(id, gender).voice).filter(Boolean);
  FrostSoul.AHEAD = AHEAD;
  NT.FrostSoul = FrostSoul;
})(window.NT);
