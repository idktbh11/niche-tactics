/*
 * CellState: inside the goblins' cell at the back of the frostlands' cave, from the side (js/art/cell-art.js), after the
 * cutscene of what's in it (js/game/films/cell-film.js) - and the talk with the girl chained to its far wall: vuka.
 *
 *   the talk   voiced, in the dialogue box (js/data/vuka-scene.js), in the order it was recorded; she doesn't keep
 *              still through it (js/art/vuka-art.js). She comes round ("huh?") and wants to know who you are; the
 *              goblins put her here; free her already, will ya - and you throw two knives, one at each of her chains:
 *              the first and she's swinging from the other, the second and she's down. Her thanks (she comes over);
 *              how you got here; who sent you - koa, you think - and she has you by the collar ("koa?!"). "where is
 *              he? tell me right now!" A pause: nobody moves, crickets. Then you crash out on her, and she lets go.
 *              "damn it!" - a stomp; her back to you, arms crossed (she'll tell you about it later); the way on, a
 *              village, out past the snowstorm; she'll show you some things with that sword; she'll be behind you
 *              once she's done looting the cave ("you're also a thief?!"). "whatever." - and she turns away to rub her
 *              hands over the looting to come.
 *   after      yours to walk about (she stands about, keeping an eye on you). [interact] at her and you go up to
 *              her, she turns round, and: "what you still doing here? i said i'll follow you once i'm done."
 *              (NT.VukaScene.AGAIN) - hands on her hips, then shooing you on. As many times as you like.
 *   out        walk out through the doorway (left, past EXIT_X) and you're back in the cave, outside the cell
 *              (js/game/states/cave-state.js). The recall works in here too, and brings you back to the same place.
 *   back in    once the talk's had, there's no cutscene and no talk: you walk in through the doorway, and she's
 *              where you left her, her chains cut, the knives still in the ice.
 *
 * story.vuka is saved once the talk's had (or skipped: hold [pause]).
 */
(function (NT) {
  'use strict';

  const { Ease, clamp, rand, approach } = NT.Utils;
  const W = NT.Config.width;
  const A = NT.CellArt, CA = NT.CaveArt, ROOM = A.ROOM, FLOOR = A.FLOOR;
  const HERO_X = 404; // where you stand to talk to her
  const VUKA_X = ROOM.wall - 8; // ...and where she hangs, her back to the ice
  const TALK = 30; // how far off you she stands to talk
  const GRAB = 18; // ...and with her fists in your collar
  const AFTER_X = HERO_X + GRAB + 10; // where she's left standing, after (a step back from your collar: the recoil)
  const EXIT_X = ROOM.bars - 24; // out through the doorway past this (going left), and you're back in the cave
  const IN_X = ROOM.bars + 36; // ...and coming back in, as far as you walk in
  const KNIFE_SPEED = 640;
  const AMBIENT = '#262f4a'; // (the cave's own dark, a little lifted: the cell's lit, all its torches going)
  const IRON = A.IRON;

  /** The room, as the play state's physics wants a level: a floor, walls either end. */
  class CellLevel {
    constructor(game) {
      this.game = game;
      this.floor = FLOOR;
      this.minX = 20;
      this.maxX = ROOM.wall - 4;
      this.width = W;
      this.platforms = [];
      this.solids = [{ x: -400, y: FLOOR, w: W + 800, h: 200 }, { x: -400, y: -400, w: 400 + this.minX, h: 1000 }, { x: this.maxX, y: -400, w: 600, h: 1000 }];
      this.time = 0;
    }

    get quality() {
      return this.game.quality;
    }

    update(dt) {
      this.time += dt;
    }
  }

  class CellState extends NT.PlayState {
    /** params: { slot } (once the talk's been had - story.vuka - it's back in: just the cell, and her) */
    enter(params) {
      const g = this.game;
      this.slot = params.slot;
      this.hero = new NT.Hero(params.slot);
      this.gender = this.slot.gender;
      const back = !!this.hero.story.vuka;
      this.level = new CellLevel(g);
      this.vfx = new NT.VFX(g);
      this.vfx.dustColor = ['#9cbcde', '#6a8cb8', '#46648e'];
      this.time = 0;
      this.hitstop = 0;
      this.slow = 0;
      this.projectiles = [];
      this.floorArrows = [];
      this.timers = [];
      this.pickups = [];
      this.camX = 0;
      this.sounds = { step: 'cellStep' }; // (your feet on the flags, walking about)
      this.player = new NT.Player(this, this.hero, back ? ROOM.bars - 34 : HERO_X, FLOOR);
      this.hud = new NT.HUD(this);
      this.hud.show = 0;
      this.lineIndex = {};
      this.saveTimer = 30;
      this.leaving = false;
      this.cutscene = true;
      this.recalling = false;
      this.hintCooldown = 0;
      this.skipHold = 0;
      this.skipHint = 0;
      this.stepTimer = 0;
      this.talking = false; // (talking to her again, after)
      // her: hung up by her wrists, out of it
      this.vuka = { x: VUKA_X, y: FLOOR, anim: 'hang', tick: 0, facing: -1, rig: NT.VukaArt.rig(), walkTo: null, next: null, grabbed: false, landed: false, stepTimer: 0 };
      // her chains (0: her back arm's, the one that goes first; 1: her front arm's): whole, or cut (where, and the
      // stub left on the ring swinging); and the knives, flying or stuck in the ice
      this.chains = [{ arm: 'b', from: [ROOM.ring.x + 1, ROOM.ring.y + 2], cut: null, swing: 0 }, { arm: 'f', from: [ROOM.ring.x - 1, ROOM.ring.y + 2], cut: null, swing: 0 }];
      this.knives = [];
      if (back) {
        // (as it was left: her down and a step back from where she had you, the chains cut, the knives in the ice)
        this.freed();
        Object.assign(this.vuka, { x: AFTER_X, anim: 'idle', facing: -1, grabbed: true, landed: true });
      }
      this.box = new NT.DialogueBox(g, {
        left: { name: this.slot.name, portrait: (face, talking) => NT.Portraits.player(this.slot, face, talking, { blanket: this.hero.story.blanket, coat: this.hero.coated }) },
        right: { name: 'vuka', portrait: (face, talking) => NT.VukaArt.portrait(face, talking) },
      });
      this.light = new NT.Lighting.LightLayer(W, NT.Config.height);
      this.glows = {};
      for (const k in NT.Cave.GLOWS) this.glows[k] = NT.Lighting.glow(...NT.Cave.GLOWS[k]);
      this.glows.cellTorch = NT.Lighting.glow(150, '#5e9ae8', 6, 1.05); // (in here, close up against the walls: further)
      this.glows.fill = NT.Lighting.glow(300, '#22345a', 6, 0.9); // (and the whole cell, lit by all of them)
      g.logo.visible = false;
      g.menu.locked = true;
      g.toasts.clear();
      g.camera.y = 0;
      g.cursor.set('none');
      g.audio.voice.preload(NT.VukaScene.files(this.gender));
      g.audio.music.stop(0.8);
      g.audio.ambient(true, 'cell');
      const p = this.player;
      p.control = false;
      p.state = 'scripted';
      p.facing = 1;
      p.setAnim('easy', true);
      p.rig.warm(['easy', 'walk', 'startled', 'relax', 'tell', 'scratch', 'waveOff', 'hip', 'swordLook', 'facepalm', 'daggerThrow', 'collared', 'collaredFlat', 'crashOut']);
      this.vuka.rig.warm();
      A.room();
      this.script = g.scripts.start(back ? this.back() : this.run());
    }

    exit() {
      this.game.audio.voice.stop();
      super.exit();
    }

    // --- the talk ---------------------------------------------------------------------------------

    *run() {
      const g = this.game;
      g.fadeColor = '#000000';
      g.fade = 1;
      yield 0.4;
      g.tweens.to(g, { fade: 0 }, 1.3, { ease: Ease.outQuad });
      yield 1.5;
      for (const def of NT.VukaScene.MAIN) {
        yield* this.speak(def);
        if (def.after === 'daggers') yield* this.daggers();
        if (def.after === 'crickets') yield* this.crickets();
      }
      yield 0.3;
      this.over();
    }

    /** Back in, after (the talk's had): in through the doorway, and she's where you left her. */
    *back() {
      const g = this.game;
      g.fadeColor = '#000000';
      g.fade = 1;
      g.tweens.to(g, { fade: 0 }, 0.8, { ease: Ease.outQuad });
      yield* this.walkHero(IN_X);
      this.startFree();
    }

    /** One line: what's done as it starts, the line, and whatever changes as it goes (its beats, on the voice's clock). */
    *speak(def) {
      const L = NT.VukaScene.line(def, this.gender), box = this.box, other = L.who === 'left' ? 'right' : 'left';
      this.act(def, L.who);
      const line = box.say({ who: L.who, text: L.text, face: L.face, voice: L.voice, dur: L.dur, auto: true, hold: def.hold !== undefined ? def.hold : 0.45 });
      if (def.react) box.face(other, def.react);
      if (def.jolt) box.jolt(def.jolt);
      // (unvoiced - your side, for a girl - it's a different length: the beats stretch to fit it)
      const k = box.length(line) / def.dur;
      const beats = (def.beats || []).slice();
      while (!line.done) {
        const t = box.clock(line);
        while (beats.length && t >= beats[0][0] * k) this.act(beats.shift()[1], L.who);
        yield null;
      }
      for (const b of beats) this.act(b[1], L.who); // (skipped on past them: they still happen)
    }

    /** Do what a line (or a beat of one) says: your animation, hers, which way she's facing, a sound, faces, her moving. */
    act(o, speaker) {
      const box = this.box, other = speaker === 'left' ? 'right' : 'left', V = this.vuka;
      if (o.hero) this.player.setAnim(o.hero, true);
      if (o.facing) {
        // (round to you, or her back to you: whichever side of her you're on)
        const toYou = this.player.x < V.x ? -1 : 1;
        V.facing = o.facing === 'away' ? -toYou : toYou;
      }
      if (o.vuka) this.setVuka(o.vuka);
      if (o.sound) this.game.audio.play(o.sound);
      if (o.text === undefined) {
        // (a beat: faces change in it too - a line's own are the box's to put up)
        if (o.face) box.face(speaker, o.face);
        if (o.react) box.face(other, o.react);
      }
      if (o.to) this.walkVuka(o.to === 'you' ? this.player.x + TALK : o.to);
      if (o.step) this.game.tweens.to(V, { x: V.x - V.facing * o.step }, 0.35, { ease: Ease.outQuad });
    }

    setVuka(anim) {
      const V = this.vuka;
      if (V.walkTo !== null) {
        V.next = anim; // (on her way over: once she's there)
        return;
      }
      V.anim = anim;
      V.tick = 0;
      if (anim === 'lunge') {
        // (koa?!) at you, and her fists in your collar
        V.grabbed = false;
        V.facing = -1;
        this.game.tweens.to(V, { x: this.player.x + GRAB }, 0.16, { ease: Ease.outQuad });
      }
      if (anim === 'drop') V.landed = false;
      if (anim === 'yank') {
        // (tell me right now!) and you're jerked in toward her by your collar, and let back
        const p = this.player, x = p.body.x, g = this.game;
        g.tweens.to(p.body, { x: x + 2 }, 0.06, { ease: Ease.outQuad, onComplete: () => g.tweens.to(p.body, { x }, 0.3, { delay: 0.1, ease: Ease.inOutQuad }) });
      }
    }

    walkVuka(x) {
      const V = this.vuka;
      V.walkTo = x;
      V.next = V.next || 'idle';
      V.facing = x < V.x ? -1 : 1;
      V.anim = 'walk';
      V.tick = 0;
    }

    /** "oh yeah, my fault": two knives, one at each chain. The first and she swings from the other; the second, she's down. */
    *daggers() {
      const p = this.player, V = this.vuka, T = p.rig.anim('daggerThrow');
      yield 0.25;
      p.setAnim('daggerThrow', true);
      yield () => p.animTick >= T.marks.throw1;
      this.throwKnife(0);
      yield () => p.animTick >= T.marks.throw2;
      this.throwKnife(1);
      yield () => this.chains[1].cut !== null;
      const D = V.rig.anim('drop');
      yield () => V.anim !== 'drop' || V.tick >= D.ticks - 30;
      p.setAnim('easy', true);
      yield 0.25;
    }

    /** A knife from your hand at chain i. */
    throwKnife(i) {
      const p = this.player, [x1, y1] = this.cutPoint(i);
      const x0 = p.x + 15, y0 = p.y - 18;
      this.knives.push({ i, x0, y0, x1, y1, x: x0, y: y0, t: 0, dur: Math.hypot(x1 - x0, y1 - y0) / KNIFE_SPEED, stuck: false });
      this.game.audio.play('daggerThrow');
    }

    /** Where chain i parts: a little way down it from the ring (the first one higher up), toward her cuff as she is now. */
    cutPoint(i) {
      const C = this.chains[i], to = this.cuffAt(C.arm), along = i === 0 ? 0.32 : 0.56;
      return [C.from[0] + (to[0] - C.from[0]) * along, C.from[1] + (to[1] - C.from[1]) * along];
    }

    /**
     * Both chains cut, there and then (skipped to it, or back in after): the stubs still on the ring, a knife in the
     * ice behind each cut (any in the air are there already). Where she is, and what she's doing, is the caller's.
     */
    freed() {
      const V = this.vuka, was = { anim: V.anim, tick: V.tick, x: V.x, facing: V.facing };
      Object.assign(V, { anim: 'hangLook', tick: 0, x: VUKA_X, facing: -1 }); // (where they'd have gone: as she hung)
      this.chains.forEach((C, i) => {
        let K = this.knives.find((k) => k.i === i);
        if (!K) {
          const [x1, y1] = this.cutPoint(i);
          K = { i, x1, y1 };
          this.knives.push(K);
        }
        K.stuck = true;
        if (!C.cut) C.cut = { x: K.x1, y: K.y1, len: Math.max(2, K.y1 - C.from[1]) };
        C.swing = 0;
      });
      Object.assign(V, was);
    }

    /** It's gone through: the chain parted, the knife in the ice behind it. */
    knifeHit(K) {
      const V = this.vuka, C = this.chains[K.i], g = this.game;
      K.stuck = true;
      C.cut = { x: K.x1, y: K.y1, len: Math.max(2, K.y1 - C.from[1]) };
      C.swing = 1;
      g.audio.play('chainSnap');
      this.vfx.sparks(K.x1, K.y1, -1, 9, ['#ffffff', '#d0e6fa', '#9aa4ba', '#6e788e']);
      this.vfx.pop(K.x1, K.y1, '#d0e6fa', 5);
      for (let n = 0; n < 5; n++) this.vfx.particles.spawn({ x: ROOM.wall - 1, y: K.y1 + rand(-2, 2), vx: -rand(20, 70), vy: rand(-40, 10), ay: 400, life: rand(0.4, 0.8), colors: ['#d0e6fa', '#9cbcde'], size: 1, floor: FLOOR - 1, bounce: 0.2, layer: 1 });
      this.setVuka(K.i === 0 ? 'one' : 'drop');
    }

    /** Where her cuff is (arm: 'f' front, 'b' back) - the top of it, where a chain's on it - in the frame she's in now. */
    cuffAt(arm) {
      const V = this.vuka, r = Math.round, a = V.rig.anim(V.anim);
      const sp = V.rig.spec(V.anim, a.indexAt(V.tick)), q = arm === 'f' ? sp.af : sp.ab;
      // (as js/art/characters.js puts it: 78% of the way from the elbow to the hand, its 2x2 laid down from there)
      const a0 = r(q[0]), a1 = r(q[1]), a2 = r(q[2]), a3 = r(q[3]);
      const qx = r(a0 + (a2 - a0) * 0.78), qy = r(a1 + (a3 - a1) * 0.78);
      const s = qx + r(sp.b[0]) + r(sp.b[2]), X = r(V.x);
      return [V.facing > 0 ? X + s + 1 : X - s, r(V.y) - 20 + r(sp.b[1]) + qy];
    }

    /** "tell me right now!" ... and nobody says anything. Crickets. */
    *crickets() {
      this.player.setAnim('collaredFlat', true);
      yield 0.45;
      this.game.audio.play('crickets', { dur: 2.7, group: 'crickets' }); // (a group: a skip can cut them off)
      yield 2.9;
    }

    /** "whatever." - and it's had (saved): she turns away to rub her hands over the looting, and you're free to go. */
    over() {
      const V = this.vuka;
      V.facing = 1;
      this.setVuka('rub');
      this.later(2.6, () => {
        if (!this.talking && V.anim === 'rub') this.setVuka('idle');
      });
      this.hero.story.vuka = true;
      this.save();
      this.startFree();
    }

    /** Hold [pause]: the rest of the talk, skipped (it still counts as had) - to how it ends, and you free. */
    skip() {
      if (!this.canSkip()) return;
      const g = this.game, p = this.player, V = this.vuka;
      g.scripts.stop(this.script);
      g.audio.voice.stop();
      g.audio.stop('crickets');
      this.box.hide();
      g.tweens.kill(g);
      g.tweens.kill(V);
      g.tweens.kill(p.body);
      g.fade = 0;
      this.freed();
      Object.assign(V, { x: AFTER_X, walkTo: null, next: null, grabbed: true, landed: true });
      p.body.x = HERO_X;
      p.facing = 1;
      this.over();
    }

    /** (Only the talk, the first time: not walking in, after.) */
    canSkip() {
      return this.cutscene && !this.leaving && !this.hero.story.vuka;
    }

    startFree() {
      const g = this.game, p = this.player;
      this.cutscene = false;
      this.talking = false;
      p.control = true;
      p.toFree();
      g.tweens.to(this.hud, { show: 1 }, 0.5, { ease: Ease.outBack });
    }

    /** You, walked somewhere in a scene (your steps on the stone; quieter out past the bars). */
    *walkHero(to) {
      const g = this.game, p = this.player;
      p.facing = to < p.x ? -1 : 1;
      p.setAnim('walk', true);
      while (Math.abs(p.x - to) > 0.5) {
        p.body.x = approach(p.body.x, to, 0.9);
        this.stepTimer -= 1 / 60;
        if (this.stepTimer <= 0) {
          this.stepTimer = 0.3;
          g.audio.play('cellStep', { far: p.x < ROOM.bars ? 0.5 : 0 });
        }
        yield null;
      }
    }

    // --- talking to her again -----------------------------------------------------------------------

    /** [interact] at her, after: up to her (if you're not at talking distance), she turns round - and what are you still doing here? */
    startTalk() {
      if (this.talking || this.cutscene || this.leaving) return;
      const g = this.game, p = this.player, V = this.vuka, L = this.level, self = this;
      this.talking = true;
      p.control = false;
      p.body.vx = 0;
      p.toFree();
      p.state = 'scripted';
      this.script = g.scripts.start((function* () {
        yield () => p.onGround;
        const side = p.x < V.x ? -1 : 1, at = clamp(V.x + side * TALK, L.minX + 4, L.maxX - 4);
        if (Math.abs(p.x - at) > 2) yield* self.walkHero(at);
        self.faceUp();
        yield 0.15;
        yield* self.speak(NT.VukaScene.AGAIN);
        self.endTalk();
      })());
    }

    /** The two of you face to face: you standing easy, her round to you and still. */
    faceUp() {
      const p = this.player, V = this.vuka;
      p.facing = p.x < V.x ? 1 : -1;
      p.setAnim('easy', true);
      V.facing = -p.facing;
      this.setVuka('idle');
    }

    /** ...and that's said: she's still again, and you're yours. */
    endTalk() {
      const p = this.player;
      this.talking = false;
      this.setVuka('idle');
      p.control = true;
      p.toFree();
    }

    // --- out ------------------------------------------------------------------------------------------

    /** Out through the doorway: back into the cave, outside the cell (js/game/states/cave-state.js). She stays. */
    goOut() {
      if (this.leaving) return;
      const g = this.game, p = this.player, self = this;
      this.leaving = true;
      p.control = false;
      p.body.vx = 0;
      p.toFree();
      p.state = 'scripted';
      p.facing = -1;
      p.setAnim('walk', true);
      g.tweens.to(this.hud, { show: 0 }, 0.3, { ease: Ease.inQuad });
      g.scripts.start((function* () {
        g.fadeColor = '#000000';
        const out = g.tweens.to(g, { fade: 1 }, 0.7, { ease: Ease.inQuad });
        while (!out.done) {
          p.body.x -= 0.9;
          self.stepTimer -= 1 / 60;
          if (self.stepTimer <= 0) {
            self.stepTimer = 0.3;
            g.audio.play('cellStep', { far: 0.5 });
          }
          yield null;
        }
        g.audio.voice.stop();
        self.save();
        yield 0.2;
        g.states.change('cave', { slot: self.slot, fromCell: true });
      })());
    }

    /** The recall works in here too: to the facility, and back to the cave just outside the cell after. */
    recall() {
      const g = this.game, p = this.player, self = this;
      if (this.recalling || this.cutscene || this.leaving || this.talking || !p.control) {
        g.audio.play('error');
        g.toasts.show('the recall won\'t work right now.');
        return;
      }
      this.recalling = true;
      p.control = false;
      p.body.vx = 0;
      p.toFree();
      p.state = 'scripted';
      p.setAnim('idle', true);
      g.audio.play('recallCharge');
      g.scripts.start((function* () {
        self.vfx.add(new NT.VFX.GroundRing(p.x, p.y, 20, 0.6, '#7cf0e0', 2));
        yield 0.6;
        g.fadeColor = '#ffffff';
        const out = g.tweens.to(g, { fade: 1 }, 0.18, { ease: Ease.inQuad });
        yield () => out.done;
        self.leaving = true;
        self.save();
        g.states.change('play', { slot: self.slot, recalled: true, backTo: { state: 'cave', params: { x: NT.Cave.CELL_AT } } });
      })());
    }

    // --- the world ----------------------------------------------------------------------------------

    targets() {
      return [];
    }

    inCombat() {
      return false;
    }

    /** Her, after: from a step away either side of her. */
    interactables() {
      const p = this.player, V = this.vuka;
      if (this.cutscene || this.talking || this.leaving || this.recalling || !p.control) return [];
      const talk = { y: FLOOR, label: 'talk to vuka', act: () => this.startTalk() };
      return [Object.assign({ x: V.x - 14 }, talk), Object.assign({ x: V.x + 14 }, talk)];
    }

    onEnemyKilled() {}

    comeRound() {} // (nothing in here can kill you)

    // --- the loop ---------------------------------------------------------------------------------

    update(dt) {
      const g = this.game, p = this.player, V = this.vuka, cursor = g.cursor;
      if (this.top()) {
        // (a menu's up, after: it needs a cursor)
        if (cursor.current === 'none') cursor.set('arrow');
        return;
      }
      cursor.set('none');
      this.skipHint = Math.max(0, this.skipHint - dt);
      this.hintCooldown = Math.max(0, this.hintCooldown - dt);
      if (this.canSkip() && g.input.isDown('pause')) {
        this.skipHold += dt;
        if (this.skipHold >= 1) {
          this.skipHold = 0;
          this.skip();
        }
      } else {
        this.skipHold = Math.max(0, this.skipHold - dt * 3);
      }
      this.time += dt;
      this.level.update(dt);
      this.vfx.update(dt);
      if (this.hitstop > 0) {
        this.hitstop -= dt;
        p.bufferInput();
      } else {
        p.update(dt);
        let w = 0;
        for (const pr of this.projectiles) if (pr.update(dt)) this.projectiles[w++] = pr;
        this.projectiles.length = w;
        for (const tm of this.timers.slice()) {
          tm.t -= dt;
          if (tm.t > 0) continue;
          this.timers.splice(this.timers.indexOf(tm), 1);
          tm.fn();
        }
        this.collectArrows(dt);
      }
      // her
      V.tick += dt * 60;
      if (V.walkTo !== null) {
        V.x = approach(V.x, V.walkTo, 1);
        V.stepTimer -= dt;
        if (V.stepTimer <= 0) {
          V.stepTimer = 0.27;
          g.audio.play('cellStep', { pitch: 1.25, far: 0.35 });
        }
        if (V.x === V.walkTo) {
          V.walkTo = null;
          V.facing = -1;
          const next = V.next;
          V.next = null;
          this.setVuka(next || 'idle');
        }
      }
      const a = V.rig.anim(V.anim);
      if (V.anim === 'lunge' && !V.grabbed && V.tick >= a.marks.grab) {
        V.grabbed = true;
        g.audio.play('collarGrab');
        p.setAnim('collared', true);
      }
      if (V.anim === 'drop' && !V.landed && V.tick >= a.marks.land) {
        V.landed = true;
        g.audio.play('dropLand');
        this.vfx.dust(V.x, FLOOR, 8, { spread: 9, up: 12 });
      }
      // (after, standing about, she keeps an eye on you: round to whichever side of her you're on)
      if (!this.cutscene && !this.talking && V.anim === 'idle' && V.walkTo === null && Math.abs(p.x - V.x) > 6) V.facing = p.x < V.x ? -1 : 1;
      // the knives in the air
      for (const K of this.knives) {
        if (K.stuck) continue;
        K.t += dt;
        const u = Math.min(1, K.t / K.dur);
        K.x = K.x0 + (K.x1 - K.x0) * u;
        K.y = K.y0 + (K.y1 - K.y0) * u;
        if (u >= 1) this.knifeHit(K);
      }
      for (const C of this.chains) C.swing = Math.max(0, C.swing - dt * 0.8);
      this.box.update(dt);
      // out through the doorway
      const free = !this.cutscene && !this.talking && !this.leaving && !this.recalling && p.control;
      if (free && p.x < EXIT_X) this.goOut();
      this.hud.prompt = free ? this.promptText() : null;
      this.hud.update(dt);
      this.saveTimer -= dt;
      if (this.saveTimer <= 0) {
        this.saveTimer = 30;
        this.save();
      }
    }

    // --- drawing ----------------------------------------------------------------------------------

    renderWorld(ctx) {
      const cam = this.game.camera, p = this.player, V = this.vuka;
      const ox = Math.round(cam.shakeX), oy = Math.round(cam.shakeY);
      ctx.drawImage(A.room(), ox, oy);
      // the sconces (their flames come after the light), the knives in the ice, her chains - then her, and you
      const sconce = CA.torch();
      for (const x of ROOM.torches.concat([ROOM.outTorch])) ctx.drawImage(sconce, x - CA.TORCH_TIP.x + ox, ROOM.torchY - CA.TORCH_TIP.y + oy);
      this.renderFlames(ctx, ox, oy);
      const stuck = A.stuck();
      for (const K of this.knives) if (K.stuck) ctx.drawImage(stuck, ROOM.wall - stuck.width + 1 + ox, Math.round(K.y1) - 1 + oy);
      this.renderChains(ctx, ox, oy);
      const f = V.rig.frame(V.anim, V.rig.anim(V.anim).indexAt(V.tick), V.facing);
      V.rig.drawFrame(ctx, f, V.x + ox, V.y + oy);
      this.renderChainEnds(ctx, ox, oy);
      for (const a of this.floorArrows) a.render(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'back');
      for (const pr of this.projectiles) pr.render(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'trail');
      p.render(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'front');
      this.renderLight(ctx, ox, oy);
      this.renderBloom(ctx, ox, oy);
      this.renderKnives(ctx, ox, oy);
      for (const pr of this.projectiles) if (pr.renderGlow) pr.renderGlow(ctx, ox, oy);
      p.renderGlow(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'glow');
      p.renderMeter(ctx, ox, oy);
    }

    /** The knives: flying (catching the torchlight: drawn over the dark, a streak behind), and a glint on the ones in the ice. */
    renderKnives(ctx, ox, oy) {
      const knife = A.knife();
      for (const K of this.knives) {
        if (K.stuck) {
          ctx.fillStyle = '#e8f0ff';
          ctx.fillRect(ROOM.wall - 1 + ox, Math.round(K.y1) - 1 + oy, 1, 1);
          continue;
        }
        const x = Math.round(K.x) + ox, y = Math.round(K.y) + oy, dx = (K.x1 - K.x0) / Math.hypot(K.x1 - K.x0, K.y1 - K.y0), dy = (K.y1 - K.y0) / Math.hypot(K.x1 - K.x0, K.y1 - K.y0);
        ctx.fillStyle = '#c8d2e4';
        for (let i = 4; i < 16; i += 1) {
          ctx.globalAlpha = 0.45 * (1 - i / 16);
          ctx.fillRect(Math.round(x - dx * i), Math.round(y - dy * i), 1, 1);
        }
        ctx.globalAlpha = 1;
        ctx.drawImage(knife, x - knife.width + 1, y - 1);
      }
    }

    /** A length of chain, pixel by pixel: a link face on (two wide, catching the light), the next edge on. */
    chain(ctx, x0, y0, x1, y1) {
      const dx = x1 - x0, dy = y1 - y0, n = Math.max(1, Math.round(Math.hypot(dx, dy) / 1.5));
      for (let i = 0; i <= n; i++) {
        const t = i / n, x = Math.round(x0 + dx * t), y = Math.round(y0 + dy * t), face = Math.floor(i / 2) % 2 === 0;
        ctx.fillStyle = face ? IRON[6] : IRON[4];
        ctx.fillRect(x, y, 1, 1);
        if (face) {
          ctx.fillStyle = IRON[3];
          ctx.fillRect(x + 1, y, 1, 1);
        }
      }
    }

    /** Her chains: from the ring down to her cuffs - or, cut, the stubs left hanging off the ring (swinging after). */
    renderChains(ctx, ox, oy) {
      for (const C of this.chains) {
        const [fx, fy] = C.from;
        if (!C.cut) {
          const [cx, cy] = this.cuffAt(C.arm);
          this.chain(ctx, fx + ox, fy + oy, cx + ox, cy + oy);
          continue;
        }
        const a = Math.sin(this.time * 9) * 0.5 * C.swing;
        this.chain(ctx, fx + ox, fy + oy, fx + Math.sin(a) * C.cut.len + ox, fy + Math.cos(a) * C.cut.len + oy);
      }
    }

    /** ...and the cut ends still on her cuffs, hanging. */
    renderChainEnds(ctx, ox, oy) {
      const V = this.vuka;
      for (const C of this.chains) {
        if (!C.cut) continue;
        const [cx, cy] = this.cuffAt(C.arm), sway = Math.round(Math.sin(this.time * 5 + (C.arm === 'f' ? 1 : 0)) * 0.6 - V.facing * 0.4);
        this.chain(ctx, cx + ox, cy + 1 + oy, cx + sway + ox, cy + 4 + oy);
      }
    }

    /** The torches' flames (blue: goblin fire). */
    renderFlames(ctx, ox, oy) {
      const F = CA.FLAMES.small, FR = CA.FLAME_FRAMES, t = this.time;
      ROOM.torches.concat([ROOM.outTorch]).forEach((x, i) => {
        ctx.drawImage(CA.flame('small', Math.floor(t * 12 + i * 2.3) % FR), Math.round(x - (F.w - 1) / 2 + ox), ROOM.torchY - F.h + 1 + oy);
      });
    }

    /** The dark over it all, and what lights it: the torches (flickering), a little round each of you, the flames themselves. */
    renderLight(ctx, ox, oy) {
      const L = this.light, G = this.glows, t = this.time, F = CA.FLAMES.small;
      const flick = (i) => 0.86 + 0.08 * Math.sin(t * 9 + i * 1.7) + 0.06 * Math.sin(t * 23 + i * 3.1);
      L.begin(AMBIENT);
      L.add(G.fill, (ROOM.bars + ROOM.wall) / 2 + ox, FLOOR - 70 + oy, 1);
      ROOM.torches.forEach((x, i) => L.add(G.cellTorch, x + ox, ROOM.torchY + 22 + oy, flick(i)));
      L.add(G.torch, ROOM.outTorch + ox, ROOM.torchY + 18 + oy, flick(7) * 0.8);
      L.add(G.small, this.player.x + ox, this.player.y - 16 + oy, 0.55);
      L.add(G.small, this.vuka.x + ox, this.vuka.y - 18 + oy, 0.55);
      for (const x of ROOM.torches.concat([ROOM.outTorch])) L.add(G.flame, x + ox, ROOM.torchY - F.h * 0.45 + oy, 1);
      L.apply(ctx);
    }

    renderBloom(ctx, ox, oy) {
      const F = CA.FLAMES.small;
      for (const x of ROOM.torches.concat([ROOM.outTorch])) NT.Lighting.bloom(ctx, this.glows.small, x + ox, ROOM.torchY - F.h * 0.45 + oy, 0.35);
    }

    renderUI(ctx) {
      const g = this.game, K = NT.UITheme.COLORS, font = NT.Fonts.small;
      this.hud.render(ctx);
      this.box.render(ctx);
      if (this.canSkip() && (this.time < 6 || this.skipHint > 0 || this.skipHold > 0)) {
        const key = NT.Keybinds.label(g.keybinds.get('pause')[0]);
        font.draw(ctx, 'hold [' + key + '] to skip', W - 8, 6, { color: this.skipHold > 0 ? K.paper : '#8a90a8', align: 'right', shadow: K.ink, shadowX: 0, shadowY: 1 });
        if (this.skipHold > 0) {
          ctx.fillStyle = K.panelDark;
          ctx.fillRect(W - 68, 17, 60, 3);
          ctx.fillStyle = K.gold;
          ctx.fillRect(W - 68, 17, Math.round(60 * Math.min(1, this.skipHold)), 3);
        }
      }
      for (const s of g.screens.list) if (s !== g.menu) s.render(ctx);
    }

    // --- input ----------------------------------------------------------------------------------

    key(code) {
      const kb = this.game.keybinds;
      if (this.top()) {
        super.key(code);
        return;
      }
      if (this.leaving) return;
      if (this.cutscene || this.talking) {
        this.skipHint = 3;
        const advance = kb.matches('interact', code) || kb.matches('attack', code) || kb.matches('jump', code) || code === 'Enter' || code === 'NumpadEnter' || code === 'Space';
        if (advance && this.box.busy) this.box.advance();
        return;
      }
      super.key(code); // (after: yours - the pause menu, the bag, [interact] at her)
    }

    pointerDown(x, y) {
      if (this.top()) {
        super.pointerDown(x, y);
        return;
      }
      if (this.cutscene || this.talking) {
        this.skipHint = 3;
        if (this.box.busy) this.box.advance();
      }
    }
  }

  CellState.CellLevel = CellLevel;
  NT.CellState = CellState;
})(window.NT);
