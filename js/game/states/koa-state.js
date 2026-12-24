/*
 * KoaState: through the vent, and into koa's room.
 *
 *   the duct    you crawl along it ([move left] / [move right]) until, about
 *               halfway, it groans, sags... and drops you. A long way down,
 *               and it slowly goes black.
 *   his room    the view comes down through the dark between the walls into
 *               his office: koa at his board, plotting out loud. Then you come
 *               through the ceiling. He turns round, sees you, and goes down on
 *               his backside.
 *   the talk    your character's conversation (a boy's or a girl's) from
 *               js/data/koa-scene.js, voiced, in the dialogue box
 *               (js/ui/dialogue-box.js), each line saying what koa does during
 *               it; when he explains blackrifts it cuts to pictures
 *               (js/art/cutaways.js). He gives you the facility recall,
 *               runs out of time, and blasts you up and out through the hole you
 *               came in by - and on, up through the red, to wherever your class
 *               lands (NT.Hero.biome: the desert, the frostlands, the forest or
 *               the arcane dimension).
 *
 * Hold [pause] to skip it: story.koa gets set (and the recall is yours) either way.
 */
(function (NT) {
  'use strict';

  const { Ease, clamp, rand, pick } = NT.Utils;
  const A = NT.KoaArt;
  const W = NT.Config.width, H = NT.Config.height;
  const CRAWL = 36; // px a second, on your hands and knees
  const STOP = 298; // where the duct gives way under you
  const CAM = { duct: -360, shaft: -330, room: 40 };
  const SPOT = { you: 328, koa: 470 }; // where you land (under the ceiling grate), where he stands
  // when each picture comes up during koa11, in seconds into the line (where his sentences start)
  const CUTS = [0, 2.95, 6.25, 13.45, 16.0, 20.65, 23.85];

  class KoaState {
    constructor(game) {
      this.game = game;
    }

    /** params: { slot } */
    enter(params) {
      const g = this.game;
      this.slot = params.slot;
      this.hero = new NT.Hero(this.slot);
      this.gender = this.slot.gender;
      this.rig = new NT.HeroRig(this.hero.look());
      this.koaRig = A.rig();
      this.bg = A.paint();
      this.vfx = new NT.VFX(g);
      this.time = 0;
      this.camY = CAM.duct;
      this.you = { x: -10, y: A.DUCT.floor, vy: 0, anim: 'crawl', tick: 0, facing: 1, hidden: false };
      this.koa = { x: SPOT.koa, y: A.FLOOR, anim: 'study', tick: 0, facing: 1, then: null, thumped: true };
      this.panel = { state: 'up', stage: 0, time: 0, x: A.DUCT.hole[0], y: A.DUCT.floor, vy: 0 };
      this.grate = null; // the ceiling grate, once you've knocked it out
      this.holed = false;
      this.falling = false; // down the shaft
      this.dropping = false; // through koa's ceiling
      this.launched = false; // ...and back up through it
      this.crawling = false; // the duct: yours to crawl
      this.crawlSfx = 0;
      this.cues = [];
      this.cueLine = null;
      this.cut = null; // the blackrift pictures: { index, time }
      this.item = null; // the recall on its way to you
      this.given = false;
      this.banner = null;
      this.charge = 0; // koa's hands glowing
      this.watch = null; // his watch going off: { time }
      this.pillar = 0; // the blast's column of light under you
      this.skipHold = 0;
      this.done = false;
      this.hint = null;
      this.box = new NT.DialogueBox(g, {
        left: { name: this.slot.name, portrait: (face, talking) => NT.Portraits.player(this.slot, face, talking) },
        right: { name: 'koa', portrait: (face, talking) => NT.Portraits.koa(face, talking) },
      });
      this.light = new NT.Lighting.LightLayer(W, H);
      this.glow = {
        lamp: NT.Lighting.glow(70, '#ffd27a', 5, 1.2),
        ceiling: NT.Lighting.glow(120, '#ffe8c8', 6, 1.2),
        board: NT.Lighting.glow(64, '#7ab0ff', 4),
        slat: NT.Lighting.glow(44, '#d8d0b0', 4),
        you: NT.Lighting.glow(40, '#8a86a8', 4),
        red: NT.Lighting.glow(80, '#ff3a2a', 5, 1.3),
        bloom: NT.Lighting.glow(24, '#ffe8c8', 3),
        watch: NT.Lighting.glow(46, '#eef4ff', 4),
      };
      g.logo.visible = false;
      g.menu.locked = true;
      g.cursor.set('none');
      g.toasts.clear();
      g.camera.y = 0;
      g.audio.music.stop(0.5);
      g.audio.ambient(true);
      g.audio.voice.preload(NT.KoaScene.files(this.gender));
      this.rig.warm(['crawl', 'crawlIdle', 'flail', 'lie', 'rise', 'standUp', 'idle']);
      this.koaRig.warm();
      this.script = g.scripts.start(this.run());
    }

    exit() {
      const g = this.game;
      g.scripts.stop(this.script);
      g.audio.voice.stop();
      g.audio.ambient(false);
      g.logo.visible = true;
      g.cursor.set('arrow');
      this.vfx.clear();
    }

    // --- the scene ------------------------------------------------------------------------------

    *run() {
      const g = this.game, you = this.you, koa = this.koa;
      // --- the duct
      g.fadeColor = '#000000';
      g.tweens.to(g, { fade: 0 }, 0.9, { ease: Ease.inOutQuad });
      while (you.x < 36) {
        you.x += CRAWL / 60;
        this.crawlSound(1 / 60);
        yield null;
      }
      this.crawling = true;
      const kb = g.keybinds;
      this.hint = 'hold [' + NT.Keybinds.label(kb.get('moveRight')[0]) + '] to crawl';
      yield () => you.x >= 236;
      // it doesn't like that
      g.audio.play('ductCreak', { pitch: 1.15 });
      g.camera.shake(0.12);
      this.ductDust(4);
      yield () => you.x >= 278;
      g.audio.play('ductCreak', { pitch: 0.9 });
      this.panel.stage = 1;
      g.camera.shake(0.22);
      this.ductDust(8);
      yield () => you.x >= STOP;
      this.crawling = false;
      this.hint = null;
      you.anim = 'crawlIdle';
      this.vfx.label(you.x + 6, you.y - 26, '!', '#ff6a5a', true);
      g.audio.play('alert');
      yield 0.75;
      // ...and it goes
      g.audio.play('ductBreak');
      g.camera.shake(0.55);
      this.panel.state = 'swing';
      this.ductDust(14);
      this.vfx.sparks(A.DUCT.hole[1], A.DUCT.floor, -1, 10, ['#ffffff', '#ffe27a', '#ff9a3a']);
      this.falling = true;
      you.vy = 40;
      this.setYou('flail');
      g.audio.play('whoosh', { dur: 1.8 });
      g.tweens.to(this, { camY: CAM.duct + 120 }, 1.8, { ease: Ease.inQuad });
      const black = g.tweens.to(g, { fade: 1 }, 2.0, { ease: Ease.inQuad });
      yield () => black.done;
      yield 0.9;

      // --- down into koa's room
      this.falling = false;
      you.hidden = true;
      this.camY = CAM.shaft;
      g.tweens.to(g, { fade: 0 }, 2.4, { ease: Ease.inOutQuad });
      g.tweens.to(this, { camY: CAM.room }, 5.2, { ease: Ease.inOutSine });
      yield 1.9;
      // the talk: your character's conversation (js/data/koa-scene.js), what koa does during each
      // line, and the beats in between (the crash, getting up, an awkward silence, the blast)
      for (const def of NT.KoaScene.route(this.gender)) {
        if (def.before) yield* this.beat(def.before);
        yield* this.line(def);
        if (def.after) yield* this.beat(def.after);
      }
      yield 0.15;
      this.finish();
    }

    /** Something that happens between two lines. */
    *beat(kind) {
      const g = this.game, koa = this.koa;
      if (kind === 'crash') {
        this.setKoa('study');
        yield 0.3;
        // something's coming down through the ductwork...
        g.audio.play('ceilingRattle');
        this.ceilingDust(10);
        g.camera.shake(0.1);
        yield 0.7;
        this.ceilingDust(8);
        g.camera.shake(0.16);
        yield 0.55;
        // ...through the ceiling
        this.crash();
        yield () => !this.dropping;
        yield 0.18;
        // he jumps out of his skin, and turns round
        this.setKoa('startle');
        g.audio.play('alert');
        this.vfx.label(koa.x, koa.y - 54, '!', '#ffe27a', true);
        yield 0.45;
        koa.facing = -1;
        yield 0.25;
      } else if (kind === 'rise') {
        this.setYou('rise');
        yield () => this.youDone();
        this.setYou('standUp');
      } else if (kind === 'stood') {
        yield () => this.youDone();
        this.setYou('idle');
      } else if (kind === 'pause') {
        // a beat of silence (a cricket)
        g.audio.play('awkwardCricket');
        yield 0.9;
      } else if (kind === 'watch') {
        // his watch goes off: he brings it up to look, it flashes white and beeps at him
        this.setKoa('watch');
        yield 0.25;
        this.watch = { time: 0 };
        g.audio.play('watchAlarm');
        yield 1.7;
      } else if (kind === 'blast') {
        this.blast();
      }
    }

    /** Say a line, do what happens during it (at seconds into it) as it goes, wait until it's over. */
    *line(def) {
      const who = def.who === 'koa' ? 'right' : 'left';
      const voice = NT.KoaScene.voiceFile(def.voice, this.gender);
      const L = this.box.say({ who, text: def.text, face: def.face, voice, dur: def.dur, auto: !!def.auto, hold: def.hold });
      if (def.react) this.box.face(who === 'right' ? 'left' : 'right', def.react);
      const cues = [];
      for (const [at, what, a, b] of def.act || []) {
        if (what === 'koa') cues.push([at, () => this.setKoa(a, b || null)]);
        else if (what === 'offer') cues.push([at, () => this.offerItem()]);
        else if (what === 'give') cues.push([at, () => this.giveItem()]);
        else if (what === 'charge') cues.push([at, () => this.startCharge()]);
        else if (what === 'cuts') CUTS.forEach((t, i) => cues.push([at + t, () => this.cutTo(i)]));
      }
      // the line's own dramatic moments (screen shake, flash, a jolt, a sting)
      for (const [at, kind, a, b] of def.fx || []) cues.push([at, () => this.drama(kind, a, b)]);
      this.cues = cues.map(([at, fn]) => ({ at, fn, fired: false }));
      this.cueLine = L;
      yield () => L.done;
      // skipped ahead: whatever was meant to happen during it happens now
      for (const c of this.cues) if (!c.fired) {
        c.fired = true;
        c.fn();
      }
      this.cues = [];
      if ((def.act || []).some((x) => x[1] === 'cuts')) this.cutTo(null);
    }

    /** One dramatic beat: 'shake' the screen, 'flash' it, 'jolt' the dialogue box, or play a 'sfx'. */
    drama(kind, a, b) {
      const g = this.game;
      if (kind === 'shake') g.camera.shake(a || 0.3);
      else if (kind === 'flash') this.vfx.flash(b || '#ffffff', a || 0.3, 0.12);
      else if (kind === 'jolt') this.box.jolt(a || 2);
      else if (kind === 'sfx') g.audio.play(a);
    }

    lineTime(L) {
      // (a voice that stopped early counts as finished, so everything due during it still happens)
      if (!L.voice || L.voice.silent) return L.time;
      return Math.max(L.voice.time(), L.voice.ended ? L.dur || 0 : 0);
    }

    updateCues() {
      const L = this.box.line;
      if (!L || L !== this.cueLine || L.done) return;
      const t = this.lineTime(L);
      for (const c of this.cues) {
        if (c.fired || t < c.at) continue;
        c.fired = true;
        c.fn();
      }
    }

    // --- actors ---------------------------------------------------------------------------------

    setYou(anim) {
      this.you.anim = anim;
      this.you.tick = 0;
    }

    youDone() {
      const a = this.rig.anim(this.you.anim);
      return !a.loop && this.you.tick >= a.ticks;
    }

    setKoa(anim, then = null) {
      const k = this.koa;
      k.anim = anim;
      k.tick = 0;
      k.then = then;
      if (anim === 'fallBack') k.thumped = false;
    }

    crawlSound(dt) {
      this.crawlSfx -= dt;
      if (this.crawlSfx <= 0) {
        this.crawlSfx = 0.42;
        this.game.audio.play('ventCrawl');
      }
    }

    /** Dust shaken loose inside the duct. */
    ductDust(n) {
      for (let i = 0; i < n; i++) {
        this.vfx.particles.spawn({ x: rand(this.you.x - 60, this.you.x + 80), y: A.DUCT.top + 1, vx: rand(-6, 6), vy: rand(10, 40), ay: 120, life: rand(0.5, 1), colors: ['#8a8698', '#5a5668'], size: 1, layer: 1 });
      }
    }

    ceilingDust(n) {
      const [v0, v1] = A.CEIL.vent;
      for (let i = 0; i < n; i++) {
        this.vfx.particles.spawn({ x: rand(v0, v1), y: A.CEIL.y + A.CEIL.h, vx: rand(-8, 8), vy: rand(20, 60), ay: 200, life: rand(0.6, 1.2), colors: ['#8a8698', '#6a6478', '#4a4458'], size: pick([1, 1, 2]), floor: A.FLOOR - 1, layer: 1 });
      }
    }

    /** Through the ceiling grate, down onto koa's floor. */
    crash() {
      const g = this.game, you = this.you, [v0, v1] = A.CEIL.vent;
      this.holed = true;
      this.grate = { x: (v0 + v1) / 2, y: A.CEIL.y + 4, vx: 30, vy: 40, rot: 0, spin: 7, rest: false, bounced: 0 };
      you.hidden = false;
      you.x = SPOT.you;
      you.y = A.CEIL.y + A.CEIL.h + 30;
      you.vy = 120;
      you.facing = 1;
      this.dropping = true;
      this.setYou('flail');
      g.audio.play('ductBreak');
      g.camera.shake(0.35);
      this.vfx.flash('#ffffff', 0.25, 0.08);
      for (let i = 0; i < 18; i++) this.vfx.particles.spawn({ x: rand(v0, v1), y: A.CEIL.y + A.CEIL.h, vx: rand(-60, 60), vy: rand(0, 120), ay: 700, life: rand(0.6, 1.2), colors: ['#9aa3b4', '#5f687e', '#3a3f4c', '#2a2830'], size: pick([1, 2, 2]), floor: A.FLOOR - 1, bounce: 0.3, layer: 1 });
      this.ceilingDust(16);
    }

    land() {
      const g = this.game, you = this.you, v = this.vfx;
      g.audio.play('ceilingCrash');
      g.audio.play('bodySlam');
      g.camera.shake(0.7);
      v.flash('#ffffff', 0.3, 0.1);
      v.quake(you.x, A.FLOOR, { r: 40, color: '#c8ccd8' });
      v.dust(you.x, A.FLOOR, 16, { spread: 24, up: 26 });
      this.setYou('lie');
    }

    /** The pictures: cut to one (index), or back to the room (null). */
    cutTo(index) {
      if (index === null) {
        if (this.cut) this.game.audio.play('cutIn');
        this.cut = null;
        return;
      }
      this.cut = { index, time: 0 };
      this.game.audio.play('cutIn');
      if (index === 0 || index === 2) this.game.audio.play('riftTear');
      this.vfx.flash('#ffffff', 0.35, 0.08);
    }

    /** "here, take this": the recall in his outstretched hand. */
    offerItem() {
      this.setKoa('give');
      const k = this.koa;
      this.item = { x: k.x + k.facing * 10, y: k.y - 19, time: 0, flying: false };
      this.vfx.twinkle(this.item.x, this.item.y, 6, ['#ffffff', '#7cf0e0'], 4);
      this.game.audio.play('pickup');
    }

    /** ...and it's yours. */
    giveItem(quiet) {
      if (this.given) return;
      this.given = true;
      if (!this.hero.owns('facilityRecall')) this.hero.give('facilityRecall');
      if (quiet) return;
      if (!this.item) this.offerItem();
      this.item.flying = true;
      this.item.time = 0;
      this.item.from = { x: this.item.x, y: this.item.y };
      this.game.audio.play('recallGet');
      this.banner = { time: 0 };
      this.save();
    }

    startCharge() {
      this.setKoa('charge');
      this.game.audio.play('koaCharge', { dur: 7.5 });
      this.charging = true;
    }

    /** Both palms out: a wave of red at you, a column of it under you, and up you go. */
    blast() {
      const g = this.game, v = this.vfx, k = this.koa, you = this.you;
      this.setKoa('blast', 'wave');
      this.charging = false;
      this.charge = 0;
      g.audio.play('koaBlast');
      g.audio.play('launchUp');
      g.camera.shake(0.9);
      v.flash('#ffffff', 0.5, 0.14);
      const hx = k.x + k.facing * 12, hy = k.y - 20;
      v.ring(hx, hy, 4, 40, 4, 0.3, '#ff3a2a');
      v.ring(hx, hy, 2, 24, 2, 0.24, '#ffffff');
      v.burst(hx, hy, 16, 14, '#ff8a7a', 0.24);
      v.add(new NT.VFX.GroundRing(you.x, A.FLOOR, 50, 0.5, '#ff3a2a', 3));
      v.dust(you.x, A.FLOOR, 18, { spread: 26, up: 40 });
      for (let i = 0; i < 24; i++) v.particles.spawn({ x: you.x + rand(-10, 10), y: A.FLOOR - rand(0, 30), vx: rand(-30, 30), vy: -rand(200, 520), drag: 0.6, life: rand(0.4, 0.9), colors: ['#ffffff', '#ff8a7a', '#ff3a2a', '#9a1a14'], size: pick([1, 2, 2]), layer: 1 });
      this.pillar = 0.9;
      this.launched = true;
      you.vy = -260;
      this.setYou('flail');
    }

    save() {
      this.game.saves.saveProgress(this.slot.id, this.hero.toProgress());
    }

    /**
     * Done (or skipped): koa's met, the recall's yours, and up you go. Where you come down depends on your class
     * (NT.Hero.biome): the desert's state, the frostlands', the forest's or the arcane dimension's takes it from the white.
     */
    finish() {
      if (this.done) return;
      this.done = true;
      const g = this.game;
      this.giveItem(true);
      this.hero.story.koa = true;
      this.save();
      g.audio.voice.stop();
      g.fadeColor = '#ffffff';
      g.tweens.to(g, { fade: 1 }, 0.45, {
        ease: Ease.inQuad,
        onComplete: () => g.states.change(NT.Hero.biome(this.slot.classId), { slot: this.slot }),
      });
    }

    skip() {
      if (this.done) return;
      this.game.scripts.stop(this.script);
      this.box.hide();
      this.cut = null;
      this.game.audio.voice.stop();
      this.finish();
    }

    // --- loop ---------------------------------------------------------------------------------

    update(dt) {
      const g = this.game, input = g.input, you = this.you, k = this.koa;
      this.time += dt;
      this.skipHint = Math.max(0, (this.skipHint || 0) - dt);
      // hold [pause] to skip
      if (!this.done && input.isDown('pause')) {
        this.skipHold += dt;
        if (this.skipHold >= 1) this.skip();
      } else {
        this.skipHold = Math.max(0, this.skipHold - dt * 3);
      }
      // the duct: yours to crawl along (back the way you came too, if you like)
      if (this.crawling) {
        const dir = (input.isDown('moveRight') ? 1 : 0) - (input.isDown('moveLeft') ? 1 : 0);
        if (dir) {
          you.facing = dir;
          you.x = clamp(you.x + dir * CRAWL * dt, 8, STOP);
          if (you.anim !== 'crawl') you.anim = 'crawl';
          this.crawlSound(dt);
        } else if (you.anim !== 'crawlIdle') {
          you.anim = 'crawlIdle';
        }
      }
      you.tick += dt * 60;
      if (this.falling) {
        you.vy += 900 * dt;
        you.y += you.vy * dt;
        you.x += (A.DUCT.hole[0] + 22 - you.x) * Math.min(1, dt * 3);
      }
      if (this.dropping) {
        you.vy += 900 * dt;
        you.y += you.vy * dt;
        if (you.y >= A.FLOOR) {
          you.y = A.FLOOR;
          you.vy = 0;
          this.dropping = false;
          this.land();
        }
      }
      if (this.launched) {
        you.vy = Math.max(-1100, you.vy - 1800 * dt);
        you.y += you.vy * dt;
        if (you.y < this.camY - 80) you.hidden = true;
      }
      this.pillar = Math.max(0, this.pillar - dt);
      if (this.watch) {
        this.watch.time += dt;
        if (this.watch.time > 1.6) this.watch = null;
      }
      // koa
      k.tick += dt * 60;
      const ka = this.koaRig.anim(k.anim);
      if (k.anim === 'fallBack' && !k.thumped && k.tick >= ka.marks.down) {
        k.thumped = true;
        g.audio.play('koaThump');
        g.camera.shake(0.25);
        this.vfx.dust(k.x, A.FLOOR, 8, { spread: 12, up: 14 });
      }
      if (k.then && !ka.loop && k.tick >= ka.ticks) this.setKoa(k.then);
      if (this.charging) {
        this.charge = Math.min(1, this.charge + dt / 2.5);
        const hx = k.x - k.facing * 6, hy = k.y - 18;
        if (Math.random() < dt * 30 * (0.3 + this.charge)) {
          const a = rand(0, Math.PI * 2), d = rand(18, 36);
          this.vfx.particles.spawn({ x: hx + Math.cos(a) * d, y: hy + Math.sin(a) * d, vx: -Math.cos(a) * d * 2.6, vy: -Math.sin(a) * d * 2.6, life: 0.36, colors: ['#ffffff', '#ff8a7a', '#ff3a2a'], size: pick([1, 1, 2]), layer: 1 });
        }
        if (Math.random() < dt * 6 * this.charge) this.vfx.sparks(hx, hy, pick([-1, 1]), 2, ['#ffffff', '#ff8a7a']);
      }
      this.updatePanel(dt);
      this.updateGrate(dt);
      if (this.item && this.item.flying) {
        const it = this.item;
        it.time += dt;
        const t = Math.min(1, it.time / 0.55);
        it.x = it.from.x + (you.x - it.from.x) * t;
        it.y = it.from.y + (you.y - 22 - it.from.y) * t - Math.sin(t * Math.PI) * 30;
        if (t >= 1) {
          this.vfx.twinkle(you.x, you.y - 22, 12, ['#ffffff', '#7cf0e0', '#f5c443'], 8);
          this.vfx.ring(you.x, you.y - 22, 2, 18, 2, 0.25, '#7cf0e0');
          this.item = null;
        }
      }
      if (this.banner) {
        this.banner.time += dt;
        if (this.banner.time > 4) this.banner = null;
      }
      if (this.cut) this.cut.time += dt;
      this.box.update(dt);
      this.updateCues();
      this.vfx.update(dt);
    }

    /** The duct's weak panel: swings down on its hinge, then lets go and drops. */
    updatePanel(dt) {
      const P = this.panel;
      if (P.state === 'swing') {
        P.time += dt;
        if (P.time > 0.22) {
          P.state = 'drop';
          P.vy = 80;
        }
      } else if (P.state === 'drop') {
        P.vy += 900 * dt;
        P.y += P.vy * dt;
        if (P.y > A.DUCT.floor + 400) P.state = 'gone';
      }
    }

    updateGrate(dt) {
      const gr = this.grate;
      if (!gr || gr.rest) return;
      gr.vy += 900 * dt;
      gr.x += gr.vx * dt;
      gr.y += gr.vy * dt;
      gr.rot += gr.spin * dt;
      if (gr.y >= A.FLOOR - 2) {
        gr.y = A.FLOOR - 2;
        if (gr.vy > 120 && gr.bounced < 2) {
          gr.vy *= -0.3;
          gr.vx *= 0.5;
          gr.spin *= 0.4;
          gr.bounced++;
          this.game.audio.play('scrapBounce');
        } else {
          gr.rest = true;
          gr.rot = 0;
        }
      }
    }

    // --- drawing --------------------------------------------------------------------------------

    renderWorld(ctx) {
      const cam = this.game.camera;
      const ox = Math.round(cam.shakeX), oy = Math.round(-this.camY + cam.shakeY);
      ctx.drawImage(this.bg.canvas, 0, Math.round(this.camY + this.bg.OY), W, H, ox, Math.round(cam.shakeY), W, H);
      this.renderBits(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'back');
      const k = this.koa, you = this.you;
      const ka = this.koaRig.anim(k.anim);
      this.koaRig.draw(ctx, k.anim, ka.indexAt(k.tick), k.x + ox, k.y + oy, k.facing);
      if (!you.hidden) {
        const ya = this.rig.anim(you.anim);
        this.rig.draw(ctx, you.anim, ya.indexAt(you.tick), you.x + ox, you.y + oy, you.facing);
      }
      if (this.item) ctx.drawImage(NT.Weapons.icon('recall'), Math.round(this.item.x - 8 + ox), Math.round(this.item.y - 8 + oy));
      this.vfx.render(ctx, ox, oy, 'trail');
      this.vfx.render(ctx, ox, oy, 'front');
      this.renderLighting(ctx, ox, oy);
      this.renderGlows(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'glow');
      if (this.cut) NT.Cutaways.render(ctx, this.cut.index, this.cut.time, this.rig);
    }

    /** The duct panel, the ceiling grate and the hole it left. */
    renderBits(ctx, ox, oy) {
      const P = this.panel, [h0, h1] = A.DUCT.hole;
      if (P.state === 'up') {
        ctx.drawImage(A.ductPanel(P.stage), h0 + ox, A.DUCT.floor + oy);
      } else if (P.state !== 'gone') {
        // hanging off its hinge, then falling flat-side down
        const c = A.ductPanel(1);
        const turned = P.state === 'swing' ? Math.min(90, Math.round((P.time / 0.22) * 90 / 30) * 30) : 90;
        const img = turned ? this.rotated(c, turned) : c;
        const a = (turned * Math.PI) / 180, cx = h0 + Math.cos(a) * (h1 - h0) / 2, cy = P.y + Math.sin(a) * (h1 - h0) / 2;
        ctx.drawImage(img, Math.round(cx - img.width / 2 + ox), Math.round(cy - img.height / 2 + oy));
      }
      const [v0] = A.CEIL.vent;
      if (this.holed) ctx.drawImage(A.ceilingHole(), v0 - 4 + ox, A.CEIL.y + oy);
      else ctx.drawImage(A.ceilingGrate(), v0 - 1 + ox, A.CEIL.y + 2 + oy);
      const gr = this.grate;
      if (gr) {
        const steps = Math.round((gr.rot / (Math.PI / 4)) % 8 + 8) % 8;
        const c = A.ceilingGrate();
        const img = steps ? this.turned(c, steps) : c;
        ctx.drawImage(img, Math.round(gr.x - img.width / 2 + ox), Math.round(gr.y - img.height + oy));
      }
    }

    turned(canvas, steps) {
      return this.rotated(canvas, steps * 45);
    }

    /** A canvas turned by some degrees (cached on it). */
    rotated(canvas, deg) {
      canvas._turns = canvas._turns || {};
      if (!canvas._turns[deg]) canvas._turns[deg] = NT.EnemyArt.rotated(canvas, deg);
      return canvas._turns[deg];
    }

    /** Dark between the walls, a dim duct, his room lit by a lamp, a desk light and the board. */
    renderLighting(ctx, ox, oy) {
      const L = this.light, G = this.glow;
      const k = clamp((this.camY - CAM.duct) / (CAM.room - CAM.duct), 0, 1);
      const ambient = k < 0.5 ? NT.Color.mix('#5c5870', '#16141e', k * 2) : NT.Color.mix('#16141e', '#6a5e78', (k - 0.5) * 2);
      L.begin(ambient);
      for (const sx of [115, 435, 565]) L.add(G.slat, sx + ox, A.DUCT.top + 8 + oy, 1);
      if (!this.you.hidden && this.camY < CAM.shaft + 40) L.add(G.slat, this.you.x + ox, this.you.y - 10 + oy, 0.5);
      const top = A.CEIL.y + A.CEIL.h;
      L.add(G.ceiling, 420 + ox, top + 40 + oy, 0.9);
      L.add(G.lamp, 156 + ox, A.FLOOR - 52 + oy, 1);
      L.add(G.board, A.BOARD.x + 60 + ox, A.BOARD.y + 60 + oy, 0.7);
      if (!this.you.hidden) L.add(G.you, this.you.x + ox, this.you.y - 16 + oy, 0.6);
      L.add(G.you, this.koa.x + ox, this.koa.y - 18 + oy, 0.4);
      if (this.charge > 0) L.add(G.red, this.koa.x - this.koa.facing * 6 + ox, this.koa.y - 18 + oy, 0.4 + this.charge * 0.6);
      if (this.pillar > 0) L.add(G.red, this.you.x + ox, A.FLOOR - 60 + oy, this.pillar);
      if (this.watchOn()) {
        const w = this.wrist();
        L.add(G.watch, w.x + ox, w.y + oy, 0.9);
      }
      L.apply(ctx);
      if (this.game.quality.effects) {
        NT.Lighting.bloom(ctx, G.bloom, 420 + ox, top + 24 + oy, 0.4);
        NT.Lighting.bloom(ctx, G.bloom, 160 + ox, A.FLOOR - 60 + oy, 0.35);
      }
    }

    /** Koa's charge in his hands, and the blast's column of light. */
    /** Is the light on his watch on right now? (it flashes with the beeps: two bursts of four) */
    watchOn() {
      if (!this.watch) return false;
      const t = this.watch.time, burst = Math.floor(t / 0.75), local = t - burst * 0.75;
      return burst < 2 && local < 0.52 && local % 0.13 < 0.07;
    }

    /** Where his watch is (on the wrist of the arm he's looking at it on). */
    wrist() {
      const k = this.koa;
      return { x: k.x + k.facing * 6, y: k.y - 20 };
    }

    renderGlows(ctx, ox, oy) {
      if (this.watch) {
        // the watch, and its light: white, flashing with the beeps
        const w = this.wrist(), x = Math.round(w.x + ox), y = Math.round(w.y + oy);
        if (this.watchOn()) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(x - 1, y - 1, 2, 2);
          ctx.fillStyle = '#dfe8ff';
          ctx.fillRect(x - 3, y - 1, 1, 2);
          ctx.fillRect(x + 2, y - 1, 1, 2);
          ctx.fillRect(x - 1, y - 3, 2, 1);
          ctx.fillRect(x - 1, y + 2, 2, 1);
          NT.Lighting.bloom(ctx, this.glow.bloom, x, y, 0.8);
        } else {
          ctx.fillStyle = '#3a3846';
          ctx.fillRect(x - 1, y - 1, 2, 2);
        }
      }
      const k = this.koa;
      if (this.charge > 0) {
        const hx = Math.round(k.x - k.facing * 6 + ox), hy = Math.round(k.y - 18 + oy);
        const r = Math.round(2 + this.charge * 5 + Math.sin(this.time * 30) * 1);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = '#ff3a2a';
        ctx.fillRect(hx - r, hy - r + 1, r * 2 + 1, r * 2 - 1);
        ctx.fillRect(hx - r + 1, hy - r, r * 2 - 1, r * 2 + 1);
        ctx.fillStyle = '#ffd0c8';
        ctx.fillRect(hx - 1, hy - 1, 3, 3);
        ctx.restore();
      }
      // the column of light under you
      if (this.pillar > 0) NT.VFX.pillar(ctx, this.you.x + ox, A.CEIL.y + oy, Math.round(A.FLOOR + oy), this.pillar, this.time);
    }

    renderUI(ctx) {
      const K = NT.UITheme.COLORS, font = NT.Fonts.small;
      this.box.render(ctx);
      if (this.hint) {
        const a = Math.floor(this.time * 2) % 2 ? K.paper : K.gold;
        font.draw(ctx, this.hint, W / 2, H - 40, { color: a, align: 'center', shadow: K.ink, shadowX: 0, shadowY: 1 });
      }
      if (this.banner) this.renderBanner(ctx);
      // hold to skip (said at the start, and again whenever a key's pressed)
      if (!this.done && this.time > 1 && (this.time < 7 || this.skipHint > 0 || this.skipHold > 0)) {
        const key = NT.Keybinds.label(this.game.keybinds.get('pause')[0]);
        const x = W - 8, y = 6;
        font.draw(ctx, 'hold [' + key + '] to skip', x, y, { color: this.skipHold > 0 ? K.paper : '#6f6380', align: 'right' });
        if (this.skipHold > 0) {
          ctx.fillStyle = K.panelDark;
          ctx.fillRect(x - 60, y + 11, 60, 3);
          ctx.fillStyle = K.gold;
          ctx.fillRect(x - 60, y + 11, Math.round(60 * Math.min(1, this.skipHold)), 3);
        }
      }
      for (const s of this.game.screens.list) if (s !== this.game.menu) s.render(ctx);
    }

    /** "you got the facility recall!" */
    renderBanner(ctx) {
      const K = NT.UITheme.COLORS, B = this.banner;
      const pop = Math.min(1, B.time * 5), out = B.time > 3.5 ? 1 - (B.time - 3.5) / 0.5 : 1;
      const a = Math.max(0, Math.min(pop, out));
      if (a <= 0) return;
      const w = 248, h = 42, x = Math.round(W / 2 - w / 2), y = Math.round(28 - (1 - pop) * 12);
      ctx.save();
      ctx.globalAlpha = a;
      NT.UITheme.frame(ctx, x, y, w, h, 'rgba(20, 16, 28, 0.95)', { outline: K.ink, light: '#4a3e62' });
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(NT.Weapons.icon('recall'), x + 8, y + 5, 32, 32);
      NT.Fonts.small.draw(ctx, 'you got the facility recall!', x + 48, y + 9, { color: K.gold });
      NT.Fonts.small.draw(ctx, 'use it from your bag to come back here.', x + 48, y + 22, { color: K.textDim });
      ctx.restore();
    }

    // --- input ----------------------------------------------------------------------------------

    key(code) {
      const kb = this.game.keybinds;
      if (this.done) return;
      this.skipHint = 3;
      if (kb.matches('interact', code) || kb.matches('attack', code) || kb.matches('jump', code) || code === 'Enter' || code === 'NumpadEnter' || code === 'Space') {
        if (this.box.busy) this.box.advance();
      }
    }

    pointerMove() {}

    pointerDown() {
      if (!this.done && this.box.busy) this.box.advance();
    }

    pointerUp() {}

    wheel() {}
  }

  KoaState.CUTS = CUTS;
  NT.KoaState = KoaState;
})(window.NT);
