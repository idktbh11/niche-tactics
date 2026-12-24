/*
 * The ambush: what you were hiding from, and what you do about it (js/game/states/backwoods-state.js; the lines are
 * js/data/princess-scene.js's, and so is who does what while they're said). In the clearing, from the side: the two
 * spies (js/art/spies.js), elysia and ellia between them (js/art/elves/princesses.js), and you, behind a tree.
 *
 *   the two of them   elysia keeps swinging round to whichever's talking, ellia keeps scuttling round behind her
 *                     (swing) - till they decide it's the kid they want. She goes for him (lunge), and gets shoved over
 *                     (shove); he's got ellia (grabbed), under one arm, kicking. The other one gets his knife out
 *   the first arrow   you step out (stepOut) and it's in his arm (shoot1, hit1: the knife's off in the grass), and he
 *                     staggers off behind his friend
 *   the second        his friend lets go of ellia (dropHer) and comes at you; it's in his shoulder (shoot2, hit2)
 *   the third         stays on the string. They have a look at each other, and they go (retreat). The two sisters just
 *                     watch
 *   and then          ellia into her sister's arms, elysia up and her bow out of the grass, and over to you (gather).
 *                     You tell her all about it: the music scratches off, and there's a hit for each of 20, damn and
 *                     minutes. Peekaboo. Then that name, and she's gone (runsOff); and you've got ellia
 *
 * A line at a time (speak): what's done as it starts, the line, its beats on the voice's own clock, and whatever comes
 * after it. Skipped on past ([interact]), whatever was still to come in a line happens at once; skip() is the whole
 * lot, to how it ends.
 */
(function (NT) {
  'use strict';

  const { Ease, clamp, rand, approach } = NT.Utils;
  const S = NT.PrincessScene, X = S.PLACES, FLOOR = NT.Forest.FLOOR, CLEAR = NT.Backwoods.CLEAR;
  const W = NT.Config.width;
  const LEFT = new Set(['you', 'one']); // (whose side of the box: you, and the first one till you turn up; everybody else is on the right)
  const NAMES = { one: 'spy 1', two: 'spy 2', elysia: 'elysia', ellia: 'ellia' };
  const COLORS = { one: '#ff8a7a', two: '#ff8a7a', elysia: '#ffd98a', ellia: '#cdb8ff', you: '#ffffff' };
  const APART = 42; // how far off you elysia stands to talk
  const LOOK = 118; // how far left the camera goes for that
  const SPEEDS = { one: 60, two: 60, elysia: 58, ellia: 46 };

  /** Somebody in it: a rig, where they are, what they're doing. */
  class Actor {
    constructor(scene, id, rig, x, facing, anim) {
      Object.assign(this, { scene, id, rig, x: CLEAR + x, y: 0, facing, anim, tick: 0, walk: null, away: false, shot: false, stepIn: 0 });
    }

    /** Do this - or, o.to: go there first (px across the clearing), and do it then. */
    set(anim, o = {}) {
      if (o.face && o.to === undefined) this.facing = o.face;
      if (o.to !== undefined) {
        this.go(CLEAR + o.to, Object.assign({}, o, { then: anim }));
        return;
      }
      if (this.walk) this.x = this.walk.x; // (skipped on past him getting there: he's there)
      this.walk = null;
      this.anim = anim;
      this.tick = 0;
    }

    /** Off to x (the world's), o: { speed (px/s), walk (how), then (what after), face (which way, after), back (backwards) }. */
    go(x, o = {}) {
      this.walk = { x, speed: o.speed || SPEEDS[this.id], then: o.then || 'idle', face: o.face || 0 };
      if (Math.abs(x - this.x) > 0.5) this.facing = (x > this.x ? 1 : -1) * (o.back ? -1 : 1);
      this.anim = o.walk || (this.id === 'elysia' ? (this.scene.slung ? 'walk' : 'walkEmpty') : this.id === 'ellia' ? 'walk' : 'creep');
      this.tick = 0;
      this.stepIn = 0.05;
    }

    update(dt) {
      this.tick += dt * 60;
      const w = this.walk;
      if (!w) return;
      this.x = approach(this.x, w.x, w.speed * dt);
      this.stepIn -= dt;
      if (this.stepIn <= 0) {
        this.stepIn = clamp(18 / w.speed, 0.13, 0.34);
        const small = this.id === 'ellia';
        this.scene.game.audio.play('grassStep', { pitch: small ? 1.35 : 1.05 });
        if (w.speed > 80) this.scene.play.vfx.dust(this.x - this.facing * 4, FLOOR, 1, { spread: 3, up: 8 });
      }
      if (this.x !== w.x) return;
      this.walk = null;
      if (w.face) this.facing = w.face;
      this.anim = w.then;
      this.tick = 0;
    }

    render(ctx, ox, oy) {
      if (this.away || this.x + ox < -60 || this.x + ox > W + 60) return;
      const f = this.rig.frame(this.anim, this.rig.anim(this.anim).indexAt(this.tick), this.facing), y = FLOOR - this.y + oy;
      this.rig.drawFrame(ctx, f, this.x + ox, y);
      if (this.shot) {
        // (your arrow, still in him: the feathered end of it out toward you)
        const [dx, up] = NT.Spies.arrowAt(this.id, this.anim);
        NT.Projectiles.drawArrow(ctx, this.x + dx * this.facing, y - oy - up, this.facing > 0 ? Math.PI - 0.12 : 0.12, ox, oy, false);
      }
    }
  }

  class Ambush {
    constructor(play) {
      this.play = play;
      this.game = play.game;
      const P = (id) => NT.Princesses.rig(id), A = (id, rig, x, facing, anim) => (this[id] = new Actor(this, id, rig, x, facing, anim));
      this.cast = [
        A('one', NT.Spies.rig('one'), X.one, 1, 'idle'), A('two', NT.Spies.rig('two'), X.two, -1, 'idle'),
        A('ellia', P('ellia'), X.elysia + X.ellia, -1, 'cling'), A('elysia', P('elysia'), X.elysia, -1, 'guard'),
      ];
      this.bow = CLEAR + X.bow; // elysia's, in the grass (null: she's picked it up)
      this.slung = false; // ...and it's on her back
      this.held = false; // ellia, under the second one's arm
      this.knife = null; // the first one's, knocked out of his hand
      this.shot = null; // an arrow of yours in the air: { n, x0, y0, x1, y1, t, dur }
      this.hits = 0; // how many of them have landed
      this.onLeft = 'one';
      this.onRight = 'elysia';
      this.camera = { x: CLEAR };
      this.running = null; // you, getting out from behind the tree
      this.warming = this.toWarm();
      this.over = false;
      const self = this, name = (id) => (id === 'you' ? play.slot.name : NAMES[id]);
      play.box = new NT.DialogueBox(this.game, {
        left: { get name() { return name(self.onLeft); }, get color() { return COLORS[self.onLeft]; }, portrait: (face, talking) => self.portrait(self.onLeft, face, talking) },
        right: { get name() { return name(self.onRight); }, get color() { return COLORS[self.onRight]; }, portrait: (face, talking) => self.portrait(self.onRight, face, talking) },
      });
      const p = play.player;
      p.body.x = CLEAR + X.hide;
      p.body.y = FLOOR;
      p.facing = 1;
      p.setAnim('hideIdle', true);
      play.camX = CLEAR;
    }

    portrait(id, face, talking) {
      if (id === 'you') return NT.Portraits.player(this.play.slot, face, talking);
      if (id === 'one' || id === 'two') return NT.SpyPortraits.portrait(id, face, talking, id === 'one');
      return NT.PrincessPortraits.portrait(id, face, talking);
    }

    /** Everybody's animations, to be drawn ahead of time a few at a time: [rig, name]. */
    toWarm() {
      const lists = {
        one: 'idle point shrug think talk creep nod knifeOut knife knifeWalk knifeReach knifeRaise armHit hurt hurtLook backOff flee',
        two: 'idle shrug nod think creep point shove grab hold holdTalk holdJolt rage shoulderHit hurtShoulder shoulderLook backOff flee',
        ellia: 'cling cower heldScream held thrown sat satShock getUp run idle walk hi sway nod callAfter brave',
        elysia: 'guard lunge shoved down reach reachHold downShock hugSit getUp stand walkEmpty pickUp walk idle heart thanks talk lean jolt think oh sheepish proud count wistful where reveal point frozen sad sadShut run',
      };
      const out = [];
      for (const a of this.cast) for (const n of lists[a.id].split(' ')) out.push([a.rig, n]);
      for (const n of 'nock draw full release run easy waveOff tell crashOut airPunch hip scratch facepalm startled holdOn idle'.split(' ')) out.push([this.play.player.rig, n]);
      return out;
    }

    // --- saying it ---------------------------------------------------------------------------------

    *run() {
      const g = this.game;
      g.fadeColor = '#000000';
      g.fade = 1;
      g.audio.play('standoff', { group: 'ambush', dur: 75 }); // (as long as they're there: they're gone in under a minute)
      yield () => this.warming.length < 70; // (black, a moment longer: the first of it drawn)
      yield 0.25;
      g.tweens.to(g, { fade: 0 }, 0.8, { ease: Ease.outQuad });
      yield 1;
      for (const def of S.MAIN) yield* this.speak(def);
      this.done();
    }

    /** One line: what's done as it starts, the line, its beats (on the voice's clock), and whatever comes after it. */
    *speak(def) {
      const L = S.line(def, this.play.gender), box = this.play.box;
      this.put(def.who);
      this.act(def, L.who);
      const line = box.say(Object.assign(L, { auto: true, hold: def.gap === undefined ? 0.36 : def.gap }));
      if (def.by) this.listen(def.by);
      if (def.jolt) box.jolt(def.jolt);
      const beats = (def.beats || []).slice();
      while (!line.done) {
        while (beats.length && !(line.wait > 0) && box.clock(line) >= beats[0][0]) this.beat(beats.shift()[1], L.who);
        yield null;
      }
      for (const b of beats) this.beat(b[1], L.who); // (skipped on past them: they still happen)
      if (def.after) yield* this[def.after]();
    }

    /** Whoever this is, they've their side of the box now. */
    put(id) {
      this[LEFT.has(id) ? 'onLeft' : 'onRight'] = id;
    }

    listen([id, face]) {
      this.put(id);
      this.play.box.face(LEFT.has(id) ? 'left' : 'right', face);
    }

    beat(o, side) {
      if (o.face) this.play.box.face(side, o.face);
      if (o.by) this.listen(o.by);
      this.act(o);
    }

    /** What a line, or a beat of one, says is done. */
    act(o) {
      if (o.swing) this.swing(o.swing);
      for (const id in o.do || {}) {
        const v = o.do[id], [anim, more] = Array.isArray(v) ? v : [v, {}];
        if (id === 'you') this.you(anim);
        else this[id].set(anim, more);
      }
      if (o.sound) this.game.audio.play(o.sound);
      if (o.fn) this[o.fn]();
    }

    // --- you ---------------------------------------------------------------------------------------

    you(anim) {
      const p = this.play.player, a = this.game.audio;
      p.animRate = 1;
      p.setAnim(anim, true);
      if (anim === 'nock') a.play('quiverRattle');
      if (anim === 'draw') a.play('bowDraw');
    }

    /** Out from behind the tree, and an arrow back on the string. */
    stepOut() {
      const p = this.play.player;
      p.setAnim('run', true);
      this.running = { x: CLEAR + X.out, speed: 190, step: 0 };
      this.game.audio.play('bushRustle');
    }

    /** (Out there now, whether or not you'd got that far.) */
    outNow() {
      const p = this.play.player;
      this.running = null;
      p.body.x = CLEAR + X.out;
      p.facing = 1;
    }

    /** You loose it, at (x, up) on whoever it's for. */
    loose(n, x, up) {
      const p = this.play.player;
      if (this.running) this.outNow();
      p.setAnim('release', true);
      this.game.audio.play('bowRelease', { power: 1 });
      const at = p.at(14, -19);
      this.shot = { n, x0: at.x, y0: at.y, x1: x, y1: FLOOR - up, t: 0, dur: Math.max(0.2, Math.abs(x - at.x) / 740), trail: [] };
      this.play.vfx.burst(at.x, at.y, 5, 6, '#ffffff', 0.08);
    }

    shoot1() {
      if (this.hits || this.shot) return;
      this.loose(1, this.one.x - 7, 27);
    }

    shoot2() {
      if (this.hits > 1 || this.shot) return;
      this.loose(2, this.two.x + 1, 24);
    }

    /** It's in him: everything stops for a moment. */
    land(n) {
      const v = this.play.vfx, g = this.game, s = this.shot, who = n === 1 ? this.one : this.two;
      this.shot = null;
      this.hits = n;
      who.shot = true;
      who.y = 0;
      who.facing = -1;
      this.play.hitstop = 0.11;
      this.play.slow = 0.22;
      g.camera.shake(0.36);
      v.flash('#ffffff', 0.38, 0.12);
      v.impact(s.x1, s.y1, 1, { size: 8, colors: ['#ffffff', '#ffe27a', '#1b1420'], lines: 8, lineColor: '#fff4c8', sparks: 8, sparkColors: ['#ffffff', '#c9c4d6', '#8a8698'] });
      g.audio.play('arrowStuck');
      if (n === 1) {
        who.set('armHit');
        // the knife: out of his hand, end over end, into the grass
        this.knife = { x: who.x + 4, y: 34, vx: 74, vy: 190, a: 0, rest: false };
        g.audio.play('knifeFling');
      } else {
        who.set('shoulderHit');
        g.tweens.to(who, { x: who.x + 14 }, 0.4, { ease: Ease.outQuad });
      }
    }

    *shot1() {
      this.shoot1();
      yield () => this.hits >= 1;
      yield 0.04;
    }

    *shot2() {
      this.dropHer();
      this.shoot2();
      yield () => this.hits >= 2;
      yield 0.04;
    }

    // --- them --------------------------------------------------------------------------------------

    /** She swings round to face that way; ellia, round behind her. */
    swing(dir) {
      const E = this.elysia, e = this.ellia;
      if (this.held) return;
      E.facing = dir;
      E.set('guard');
      this.game.audio.play('clothShift');
      e.go(E.x - dir * X.ellia, { speed: 84, walk: 'run', then: 'cling', face: dir });
    }

    /** ("the kid"): she's round to him - and ellia's in front of her. */
    turnOn() {
      this.elysia.facing = 1;
      this.elysia.set('guard');
      this.game.audio.play('clothShift');
    }

    /** "you...": at him. */
    lunge() {
      const E = this.elysia;
      E.facing = 1;
      E.set('lunge');
      this.ellia.set('cower', { face: 1 });
      this.game.audio.play('leapAt');
      this.game.tweens.to(E, { x: CLEAR + 402 }, 0.2, { ease: Ease.outQuad });
      this.two.set('idle');
    }

    /** ...and he shoves her over. */
    shove() {
      const E = this.elysia, two = this.two, g = this.game, v = this.play.vfx;
      g.tweens.kill(E);
      two.facing = -1;
      two.set('shove');
      g.tweens.to(two, { x: CLEAR + 422 }, 0.12, { ease: Ease.outQuad });
      g.audio.play('shoveOff');
      v.impact(CLEAR + 412, FLOOR - 22, -1, { size: 5, lines: 6, sparks: 0 });
      g.camera.shake(0.22);
      E.facing = 1;
      E.set('shoved');
      E.x = CLEAR + 402;
      g.tweens.to(E, { x: CLEAR + X.down }, 0.46, { ease: Ease.outQuad, onComplete: () => {
        g.audio.play('grassThud');
        v.dust(E.x, FLOOR, 8, { spread: 10, up: 14 });
      } });
    }

    /** ...and he's got ellia: up off the ground, under his arm. */
    *grabbed() {
      const two = this.two, e = this.ellia;
      two.go(e.x + 16, { speed: 170, then: 'grab' });
      yield () => !two.walk;
      yield 0.07;
      this.hold();
      two.set('hold');
      // (and back with her, out of reach)
      this.game.tweens.to(two, { x: CLEAR + X.held }, 0.8, { ease: Ease.inOutQuad });
    }

    hold() {
      const e = this.ellia;
      this.held = true;
      e.walk = null;
      e.facing = -1;
      this.two.facing = -1;
      this.game.audio.play('collarGrab');
    }

    knifeOut() {
      this.one.facing = 1;
      this.one.set('knifeOut');
      this.play.later(this.one.rig.anim('knifeOut').marks.out / 60, () => this.game.audio.play('knifeOut'));
    }

    /** He's been hit: off he goes, holding it, round behind his friend. */
    stagger() {
      const one = this.one;
      one.go(CLEAR + 480, { speed: 74, walk: 'backOff', then: 'hurt', back: true });
    }

    /** ("why you..."): he lets go of ellia, and here he comes. */
    dropHer() {
      if (!this.held) return;
      const e = this.ellia, two = this.two, g = this.game, v = this.play.vfx;
      this.held = false;
      e.set('thrown', { face: 1 });
      const arc = { u: 0 }, from = e.x, up = e.y;
      g.tweens.to(arc, { u: 1 }, 0.34, { ease: Ease.linear, onComplete: () => {
        e.x = CLEAR + X.dropped;
        e.y = 0;
        this.drop = null;
        g.audio.play('grassThud', { pitch: 1.3 });
        v.dust(e.x, FLOOR, 5, { spread: 7, up: 10 });
      } });
      this.drop = { arc, from, up };
      two.set('rage');
      g.tweens.to(two, { x: CLEAR + 408 }, 0.5, { ease: Ease.outQuad });
      g.audio.play('knifeOut');
    }

    /** They look at each other; they look at you; and they go. */
    *retreat() {
      const g = this.game, { one, two, elysia: E, ellia: e } = this, v = this.play.vfx;
      if (this.play.player.anim !== 'full') this.play.player.setAnim('full', true);
      one.set('hurtLook', { face: -1 });
      two.set('shoulderLook', { face: 1 });
      e.set('satShock', { face: -1 });
      yield 0.62;
      two.facing = -1;
      g.audio.play('bowCreak');
      yield 0.75;
      // back, a step at a time - then round, and gone
      one.go(one.x + 34, { speed: 46, walk: 'backOff', then: 'hurtLook', back: true });
      two.go(two.x + 40, { speed: 46, walk: 'backOff', then: 'shoulderLook', back: true });
      yield 0.8;
      one.go(CLEAR + 760, { speed: 172, walk: 'flee', then: 'flee' });
      yield 0.16;
      two.go(CLEAR + 760, { speed: 178, walk: 'flee', then: 'flee' });
      E.facing = 1;
      yield () => two.x > CLEAR + 640;
      this.play.level.rustle(CLEAR + 610, this.play.camX, 0.9);
      g.audio.play('bushRustle');
      this.play.level.startle(this.play.camX, 6);
      g.audio.stop('ambush', 1.2);
      v.dust(CLEAR + 628, FLOOR, 6, { spread: 10, up: 14 });
      yield 0.5;
      one.away = two.away = true;
      yield* this.gather();
    }

    /** ellia to her sister; her sister up, and her bow; and the two of them over to you. */
    *gather() {
      const g = this.game, { elysia: E, ellia: e } = this, p = this.play.player;
      e.set('getUp', { face: -1 });
      yield 0.3;
      this.you('easy');
      e.go(E.x + 12, { speed: 96, walk: 'run', then: 'cling', face: -1 });
      yield () => !e.walk;
      g.audio.play('clothShift');
      E.set('hugSit', { face: 1 });
      g.audio.music.playLoop(NT.Config.assets.forestMusic, { fadeIn: 4 });
      yield 1.5;
      E.set('getUp');
      yield 0.95;
      e.set('idle');
      // her bow, out of the grass and onto her back
      E.facing = -1;
      e.facing = -1;
      E.go(this.bow + 8, { speed: 76, then: 'pickUp', face: -1 });
      yield 0.25;
      e.go(this.bow + 34, { speed: 70, then: 'idle', face: -1 });
      g.tweens.to(this.camera, { x: CLEAR - LOOK }, 3, { ease: Ease.inOutSine });
      yield () => !E.walk;
      const T = E.rig.anim('pickUp');
      yield () => E.tick >= T.marks.got;
      this.bow = null;
      g.audio.play('equip');
      yield () => E.tick >= T.marks.slung + 8;
      this.slung = true;
      E.go(p.x + APART, { speed: 66, then: 'idle', face: -1 });
      yield 0.2;
      e.go(p.x + APART + 19, { speed: 62, then: 'idle', face: -1 });
      yield () => !E.walk && !e.walk;
      yield 0.25;
    }

    // --- 20 damn minutes -----------------------------------------------------------------------------

    /** The needle comes off the record - and a moment of nothing. */
    scratch() {
      const m = this.game.audio.music;
      m.setDuck(0);
      m.duck = 0;
      this.game.audio.play('dramaScratch');
      this.play.box.wait(0.36);
      this.play.player.setAnim('easy', true);
    }

    /** ...and between the words. */
    breath() {
      this.play.box.wait(0.16);
    }

    hit(k) {
      const g = this.game, p = this.play.player;
      g.audio.play('dramaHit');
      g.camera.shake(0.3 + k * 0.2);
      this.play.vfx.flash('#ffffff', 0.2 + k * 0.1, 0.12);
      this.play.vfx.ring(p.x, p.y - 20, 4, 26 + k * 12, 2, 0.22, k > 2 ? '#ff6a5a' : '#ffffff');
      this.play.box.jolt(2 + k);
      p.setAnim('crashOut', true);
      p.animTick = k % 2 ? 0 : 26; // (an arm for each of them)
    }

    twenty() {
      this.listen(['elysia', 'startled']);
      this.play.box.face('left', 'furious');
      this.hit(1);
      this.elysia.set('jolt');
      const e = this.ellia;
      e.go(this.elysia.x + 9, { speed: 90, walk: 'run', then: 'cower', face: -1 });
    }

    damn() {
      this.hit(2);
    }

    minutes() {
      this.hit(3);
      this.play.level.startle(this.play.camX, 9); // (every bird for miles)
      this.game.audio.play('birdsScatter');
    }

    punch() {
      const p = this.play.player;
      p.setAnim('airPunch', true);
      this.play.box.jolt(3);
      this.play.later(p.rig.anim('airPunch').marks.hit / 60, () => {
        this.game.audio.play('whiffHeavy');
        this.play.vfx.wind(p.x + 14, p.y - 20, p.facing, { n: 5 });
      });
    }

    musicBack() {
      this.game.audio.music.setDuck(1);
    }

    // --- the sisters -----------------------------------------------------------------------------------

    /** ellia, round behind her sister, where nobody could possibly find her. */
    hideAway() {
      this.ellia.go(this.elysia.x + 3, { speed: 34, then: 'idle', face: -1 });
    }

    /** "right here." */
    peekaboo() {
      const E = this.elysia, e = this.ellia, g = this.game;
      g.audio.play('clothShift');
      g.tweens.to(E, { x: this.play.player.x + APART + 15 }, 0.28, { ease: Ease.outQuad });
      e.go(this.play.player.x + APART - 8, { speed: 80, walk: 'hop', then: 'hi', face: -1 });
      this.play.vfx.twinkle(e.x - 4, FLOOR - 22, 8, ['#ffffff', '#ffe27a', '#cdb8ff'], 10);
    }

    /** "koa": and she stops dead. */
    theName() {
      this.elysia.set('frozen');
      this.listen(['elysia', 'frozen']);
      this.game.audio.play('dread', { pitch: 0.9 });
      this.game.audio.music.stop(1.4);
    }

    /** "i have to go": and she does. */
    *runsOff() {
      const E = this.elysia;
      E.go(CLEAR + 760, { speed: 158, walk: 'run', then: 'run' });
      this.ellia.facing = 1;
      this.game.tweens.to(this.camera, { x: CLEAR - LOOK + 60 }, 1.6, { ease: Ease.inOutSine });
      yield 0.12;
    }

    /** "hold on!": a few steps after her, an arm out. */
    afterHer() {
      const p = this.play.player;
      p.setAnim('run', true);
      this.running = { x: p.x + 26, speed: 130, step: 0, then: 'holdOn' };
      this.ellia.go(this.ellia.x + 62, { speed: 104, walk: 'run', then: 'callAfter', face: 1 });
    }

    bigSis() {
      if (!this.ellia.walk) this.ellia.set('callAfter', { face: 1 });
    }

    /** "i'm coming with you!": back to you, fists up. */
    comeAlong() {
      const p = this.play.player, e = this.ellia;
      this.you('easy');
      this.game.tweens.to(this.camera, { x: this.follow() }, 1.4, { ease: Ease.inOutSine });
      e.go(p.x + 24, { speed: 104, walk: 'run', then: 'brave', face: -1 });
    }

    /** Where the camera goes with you, walking about. */
    follow() {
      const p = this.play.player;
      return p.x - W / 2 + p.facing * 36;
    }

    // --- over ----------------------------------------------------------------------------------------

    /** That's it: elysia's gone, and ellia's yours to look after (js/game/play/companion.js). */
    done() {
      if (this.over) return;
      this.over = true;
      this.play.talked(this.ellia.x);
    }

    /** The whole of it, skipped: to how it ends. */
    skip() {
      const g = this.game, p = this.play.player, T = g.tweens;
      g.audio.stop('ambush', 0.2);
      for (const o of this.cast.concat([this.camera, p.body])) T.kill(o);
      this.play.box.hide();
      this.running = this.shot = this.drop = null;
      this.bow = null;
      for (const a of this.cast) a.away = true;
      this.outNow();
      this.ellia.x = p.x + 24;
      this.done();
    }

    // --- the loop --------------------------------------------------------------------------------------

    /** (dt: 0 while everything's stopped for a hit) */
    update(dt) {
      const p = this.play.player, g = this.game;
      for (let n = g.fade > 0.98 ? 4 : 1; n > 0 && this.warming.length; n--) {
        const [rig, name] = this.warming.shift();
        rig.warm([name]);
      }
      for (const a of this.cast) if (!a.away) a.update(dt);
      const e = this.ellia;
      if (this.held) {
        e.x = this.two.x + this.two.facing * 15;
        e.y = 5;
      } else if (this.drop) {
        const { arc, from, up } = this.drop, u = arc.u;
        e.x = from + (CLEAR + X.dropped - from) * u;
        e.y = up * (1 - u) + Math.sin(u * Math.PI) * 9;
      }
      // you, on your way out from behind the tree (or after elysia); the string all the way back
      const r = this.running;
      if (r) {
        p.body.x = approach(p.body.x, r.x, r.speed * dt);
        if ((r.step -= dt) <= 0) {
          r.step = 0.15;
          g.audio.play('grassStep');
          this.play.vfx.dust(p.x - 5, FLOOR, 2, { spread: 4, up: 9 });
        }
        if (p.body.x === r.x) {
          this.running = null;
          this.you(r.then || 'draw');
        }
      } else if (p.anim === 'draw' && p.animTick >= p.rig.anim('draw').ticks) {
        p.setAnim('full', true);
        g.audio.play('bowFull');
      }
      // the arrow
      const s = this.shot;
      if (s) {
        s.t += dt;
        const u = Math.min(1, s.t / s.dur);
        s.x = s.x0 + (s.x1 - s.x0) * u;
        s.y = s.y0 + (s.y1 - s.y0) * u - Math.sin(u * Math.PI) * 5;
        s.trail.push([s.x, s.y]);
        if (s.trail.length > 9) s.trail.shift();
        if (u >= 1) this.land(s.n);
      }
      const k = this.knife;
      if (k && !k.rest) {
        k.vy -= 620 * dt;
        k.x += k.vx * dt;
        k.y += k.vy * dt;
        k.a += dt * 19;
        if (k.y <= 0) {
          k.y = 0;
          k.rest = true;
          g.audio.play('arrowDrop');
        }
      }
    }

    // --- drawing --------------------------------------------------------------------------------------

    /** Everybody, and her bow in the grass (behind you). */
    render(ctx, ox, oy) {
      if (this.bow !== null) {
        const c = NT.ElfGuards.loose('elfBow');
        ctx.drawImage(c, Math.round(this.bow - c.width / 2 + ox), FLOOR - c.height + 1 + oy);
      }
      this.renderArrow(ctx, ox, oy);
      for (const a of this.cast) a.render(ctx, ox, oy);
      this.renderKnife(ctx, ox, oy);
    }

    renderArrow(ctx, ox, oy) {
      const s = this.shot;
      if (!s || s.x === undefined) return;
      s.trail.forEach(([x, y], i) => {
        ctx.fillStyle = i > 5 ? '#ffffff' : '#cfeecb';
        ctx.globalAlpha = 0.15 + (i / s.trail.length) * 0.6;
        ctx.fillRect(Math.round(x - 14 + ox), Math.round(y + oy), 16, 1);
      });
      ctx.globalAlpha = 1;
      NT.Projectiles.drawArrow(ctx, s.x, s.y, Math.atan2(s.y1 - s.y0, s.x1 - s.x0), ox, oy, true);
    }

    /** His knife, turning over in the air - then point down in the grass. */
    renderKnife(ctx, ox, oy) {
      const k = this.knife;
      if (!k) return;
      const a = k.rest ? 1.25 : k.a, x = k.x + ox, y = FLOOR - 1 - k.y + oy, dx = Math.cos(a), dy = Math.sin(a);
      for (let i = -3; i <= 7; i++) {
        if (k.rest && i > 5) continue; // (the point of it's in the ground)
        ctx.fillStyle = i < 0 ? '#4a4a5a' : i === 0 ? '#8a8698' : i % 2 ? '#dfe6f2' : '#a8b2c4';
        const d = k.rest ? i - 5 : i;
        ctx.fillRect(Math.round(x + dx * d), Math.round(y + dy * d), 1, i === 0 ? 2 : 1);
      }
      if (k.rest && Math.floor(this.play.time * 1.6) % 5 === 0) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.round(x - dx * 3), Math.round(y - dy * 3), 1, 1);
      }
    }
  }

  Ambush.Actor = Actor;
  NT.Ambush = Ambush;
})(window.NT);
