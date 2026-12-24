/*
 * BackwoodsState: out of the elven kingdom, over its back gate, and off into the forest (the place is
 * js/game/play/backwoods.js) - what you run into there, and the end of it.
 *
 *   over the gate   down the outside of it, out of the training grounds (js/game/states/kingdom-state.js): the big guard
 *                   gets to the bars too late, rattles them, shakes his fist, and goes off to tell someone. Your bow's
 *                   back in your hands, and everything's back to normal: your health, your face, your moves
 *   the run         away from the castle. Nothing's after you out here, and nothing else is about
 *   the noise       a good way along (Backwoods.AT.noise) the black bars come in, you run on, and it's a cutscene
 *                   (js/game/films/commotion-film.js): something going on in the trees up ahead; behind one with you;
 *                   and round the edge of it, two men in black, an elf with nothing in her hands, and a little girl
 *                   behind her
 *   the talk        ...and then it's all from the side, and talking (js/game/play/ambush.js): what they want, your two
 *                   arrows, elysia, ellia, 20 damn minutes, and that name
 *   the way on      ellia comes with you (js/game/play/companion.js), wherever you go, and the forest's own song is back -
 *                   only it isn't quite (NT.Config.assets.alteredMusic). What lives out here is the first forest's
 *                   (js/game/play/forest-foes.js; js/game/states/woods-state.js) - and so many spies, who come out of
 *                   anywhere, any time (js/game/play/spy-foes.js: lurkers). In a fight, ellia can't look
 *   the dark        a way along (AT.sky) the light goes out of the forest, all at once: no sun, no sky ("what's going
 *                   on?" / "what the... why is the sky...?"). From there on there's a black fog coming in, thicker the
 *                   further you go (js/game/play/dark-forest.js: fog)
 *   the end         (AT.end) till there's nothing else - and there's the black soul, in it (js/game/play/forest-soul.js:
 *                   soul). After that it's gary's
 *
 * story.escaped is set once you're down off the gate (it's what sends a save here), story.commotion once the cutscene's
 * been seen (a save continued starts at the talk), story.ellia once the talk's been had, or skipped (then it starts in
 * the clearing, the two of you), story.dark once the light's gone (then, from there). Hold [pause] to skip any of the
 * scenes. The recall works whenever you're free to go: back here after, where you were - and ellia comes too.
 */
(function (NT) {
  'use strict';

  const { Ease, clamp, approach } = NT.Utils;
  const W = NT.Config.width;
  const B = NT.Backwoods, AT = B.AT, X0 = B.X0;
  const BARS = 15; // px: where along the gate the big guard gets to
  const TIP = 5; // (s) stood about for this long, and you're told
  const FF = NT.ForestFoes;
  // what lives out here: the first forest's lot (all of them: you've met) - nothing in the way of the light going, or the end
  const SPOTS = new NT.BiomeState.Spots({
    id: 'b', seed: 8089, from: AT.out, gap: [520, 860], types: FF.TYPES, first: [], lot: FF.LOT, twos: FF.TWOS, keep: [[AT.sky - 360, AT.sky + 300], [AT.end - 800, Infinity]],
  });
  // ...and the spies: one of each to start with, then in twos as well, the further on you get
  const SPIES = {
    id: 's', seed: 4417, from: AT.out + 380, to: AT.end - 760, gap: [520, 820], first: [['blade'], ['thrower'], ['blade']],
    lots: [{ who: ['blade'] }, { who: ['thrower'] }, { who: ['blade', 'thrower'], from: 0.35 }, { who: ['blade', 'blade'], from: 0.45 }],
  };
  const ARROWS = [AT.out + 140, AT.end - 760]; // old arrows stuck in the ground: from where to where
  const SWEPT = 2.6; // (s) how long the dark takes to come over

  class BackwoodsState extends NT.WoodsState {
    /** params: { slot, arrive (down off the gate, just now), scene (the cutscene's just been on), x (where to be), recalled } */
    enter(params) {
      const g = this.game, F = NT.Forest;
      this.scene = NT.PrincessScene;
      this.slot = params.slot;
      this.hero = new NT.Hero(params.slot);
      this.gender = this.slot.gender;
      this.level = new B(g);
      this.vfx = new NT.VFX(g);
      this.vfx.dustColor = F.DUST;
      this.vfx.debrisColor = F.DEBRIS;
      this.sounds = { step: 'grassStep', land: 'grassLand' };
      this.time = 0;
      this.hitstop = 0;
      this.slow = 0;
      this.projectiles = [];
      this.floorArrows = [];
      this.timers = [];
      this.pickups = [];
      this.enterWoods();
      this.spots = SPOTS;
      this.gait = null;
      const st = this.hero.story;
      st.escaped = true;
      const talk = !st.ellia && (st.commotion || !!params.scene);
      if (talk) st.commotion = true;
      const at = !st.ellia ? AT.land + 30 : st.dark ? AT.sky + 60 : AT.after;
      const x = params.arrive ? AT.gate + 10 : params.x != null ? clamp(params.x, this.level.minX + 6, AT.end - 60) : at;
      this.phase = 'free';
      this.beat = null; // the scene that's on (what a skip skips): 'arrive' | 'noise' | 'talk' | 'dark'
      this.player = new NT.Player(this, this.hero, x, this.level.floor);
      this.hud = new NT.HUD(this);
      this.hud.show = 0;
      this.camX = Math.max(X0, x - W / 2);
      this.lineIndex = {};
      this.saveTimer = 30;
      this.leaving = false;
      this.ran = !params.arrive; // (whether the forest's song is on again yet: it starts as you do, over the gate)
      this.cutscene = true;
      this.hintCooldown = 0;
      this.recalling = false;
      this.refusing = false;
      this.skipHold = 0;
      this.skipHint = 0;
      this.tip = null;
      this.idleTime = 0;
      this.title = null;
      this.bars = 0;
      this.cues = [];
      this.cueLine = null;
      this.guard = null; // the big one, at the bars
      this.running = null; // (you, running on by yourself: how fast)
      this.stepIn = 0;
      this.ambush = null;
      this.pal = null; // ellia, once she's coming with you
      this.lurkers = null; // the spies you can't see, from then on
      this.fog = new NT.DarkForest(this, AT, st.dark);
      this.level.gloom = this.fog;
      this.soul = null; // the black soul, at the end of it (js/game/play/forest-soul.js)
      this.timeScale = 1; // (its slow motion)
      this.box = this.pairBox();
      g.logo.visible = false;
      g.menu.locked = true;
      g.toasts.clear();
      g.camera.y = 0;
      g.cursor.set('none');
      g.audio.music.setDuck(1);
      this.air = null;
      this.blow(st.dark ? 'gloom' : 'forest');
      const p = this.player;
      p.control = false;
      p.state = 'scripted';
      p.facing = 1;
      this.warmQueue = Object.keys(p.rig.lib); // (your animations, drawn ahead of time a bit at a time)
      p.rig.warm(['idle', 'run', 'jumpFall', 'land']);
      if (!st.ellia) g.audio.voice.preload(this.scene.files(this.gender));
      g.audio.voice.preload(NT.ForestScene.files(this.gender, true));
      if (talk) {
        g.audio.music.stop(0.5);
        this.beat = 'talk';
        this.ambush = new NT.Ambush(this);
        this.script = g.scripts.start(this.ambush.run());
      } else if (params.arrive) {
        g.audio.music.stop(0.6);
        this.script = g.scripts.start(this.overTheGate());
      } else {
        g.audio.music.playLoop(st.ellia ? NT.Config.assets.alteredMusic : NT.Config.assets.forestMusic);
        if (st.ellia) this.together(x - 26);
        this.script = g.scripts.start(this.resume(!!params.recalled));
      }
      this.save();
    }

    /** The box, with the two of you in it. */
    pairBox() {
      return new NT.DialogueBox(this.game, {
        left: { name: this.slot.name, portrait: (face, talking) => NT.Portraits.player(this.slot, face, talking) },
        right: { name: 'ellia', color: '#cdb8ff', portrait: (face, talking) => NT.PrincessPortraits.portrait('ellia', face, talking) },
      });
    }

    /** From here on she's with you - and they're after her. */
    together(x, o) {
      this.pal = new NT.Companion(this, x, o);
      this.lurkers = new NT.SpyFoes.Lurkers(this, SPIES);
      this.game.audio.voice.preload(NT.ForestSoul.files(this.gender));
    }

    /** What it sounds like out here: 'forest', or (the light gone) 'gloom'. */
    blow(kind) {
      if (kind === this.air) return;
      this.air = kind;
      this.game.audio.ambient(true, kind);
    }

    /** How dark it is at x (0-1: 1, there's nothing to see there but what shines). */
    darkAt(x) {
      return this.fog.darkAt(x);
    }

    get deathPlace() {
      return 'forest';
    }

    exit() {
      this.game.audio.stop('ambush', 0.3);
      this.game.audio.music.setDuck(1);
      super.exit();
    }

    // --- over the gate ------------------------------------------------------------------------------

    /** Down the outside of the gate - and him at the bars, too late. */
    *overTheGate() {
      const g = this.game, p = this.player, lv = this.level, v = this.vfx, F = lv.floor;
      this.beat = 'arrive';
      g.fadeColor = '#000000';
      g.fade = 1;
      p.pinned = true;
      p.body.y = F - 66;
      p.setAnim('jumpFall', true);
      this.guard = { x: AT.gate - 40, rig: NT.ElfGuards.rig('g3'), anim: 'run', tick: 0, facing: 1, to: AT.gate + BARS, speed: 170 };
      this.guard.rig.warm(['run', 'rattle', 'shakeFist', 'walk']);
      yield 0.15;
      g.tweens.to(g, { fade: 0 }, 0.35, { ease: Ease.outQuad });
      const down = g.tweens.to(p.body, { x: AT.land, y: F }, 0.36, { ease: Ease.inQuad });
      yield () => down.done;
      p.pinned = false;
      p.body.vy = 0;
      p.setAnim('land', true);
      g.audio.play('grassLand');
      v.dust(p.x, F, 8, { spread: 9, up: 18 });
      yield 0.35;
      // ...him, at the bars
      const e = this.guard;
      yield () => e.to === null;
      this.pose('rattle');
      for (let i = 0; i < 5; i++) {
        this.later(i * 0.24, () => {
          g.audio.play('gateRattle');
          lv.rattle = 0.18;
        });
      }
      p.facing = -1;
      p.setAnim('easy', true);
      yield 1.4;
      this.pose('shakeFist');
      yield 1.5;
      // ...and off he goes, to tell someone
      Object.assign(e, { to: AT.gate - 70, speed: 36, facing: -1 });
      this.pose('walk');
      yield 0.5;
      // (right, then: off)
      p.facing = 1;
      g.audio.play('equip');
      v.twinkle(p.x + 8, p.y - 18, 6, ['#ffffff', p.colors.light], 6);
      p.setAnim('idle', true);
      yield 0.45;
      this.startFree();
    }

    pose(anim) {
      this.guard.anim = anim;
      this.guard.tick = 0;
    }

    updateGuard(dt) {
      const e = this.guard;
      if (!e) return;
      e.tick += dt * 60;
      if (e.to === null) return;
      e.x = approach(e.x, e.to, e.speed * dt);
      if (e.x !== e.to) return;
      e.to = null;
      if (e.anim === 'walk') this.guard = null; // (off out of sight)
    }

    // --- picking up from ------------------------------------------------------------------------------

    /** A save continued, or back out by the recall. */
    *resume(recalled) {
      const g = this.game, p = this.player, v = this.vfx;
      p.setAnim('idle', true);
      if (recalled) {
        g.fadeColor = '#ffffff';
        g.fade = 1;
        yield 0.12;
        g.audio.play('recallArrive');
        g.tweens.to(g, { fade: 0 }, 0.5, { ease: Ease.outQuad, onComplete: () => (g.fadeColor = '#000000') });
        v.add(new NT.VFX.GroundRing(p.x, p.y, 26, 0.5, '#7cf0e0', 2));
        v.twinkle(p.x, p.y - 20, 16, ['#ffffff', '#7cf0e0'], 12);
        v.dust(p.x, p.y, 6, { spread: 10, up: 14 });
        yield 0.3;
      } else {
        g.fadeColor = '#000000';
        g.fade = 1;
        yield 0.4;
        g.tweens.to(g, { fade: 0 }, 0.9, { ease: Ease.inOutQuad });
        yield 0.5;
      }
      this.startFree();
    }

    startFree() {
      const g = this.game, p = this.player;
      this.beat = null;
      this.cutscene = false;
      this.idleTime = 0;
      p.pinned = false;
      p.control = true;
      p.toFree();
      this.hud.refreshPortrait();
      g.tweens.to(this.hud, { show: 1 }, 0.5, { ease: Ease.outBack });
      if (!this.hero.story.ellia && !this.ran) {
        // (off you go, then: the forest's own song again)
        this.ran = true;
        g.audio.music.playLoop(NT.Config.assets.forestMusic);
      }
    }

    // --- the noise ---------------------------------------------------------------------------------------

    /** Far enough away - and there's something going on up ahead: on you run, into the cutscene. */
    *theNoise() {
      const g = this.game, p = this.player;
      this.beat = 'noise';
      this.cutscene = true;
      this.tip = null;
      p.control = false;
      p.toFree();
      p.state = 'scripted';
      p.facing = 1;
      p.body.vx = 0;
      p.setAnim('run', true);
      this.running = this.hero.stats().moveSpeed;
      g.tweens.to(this.hud, { show: 0 }, 0.35, { ease: Ease.inQuad });
      g.tweens.to(this, { bars: 1 }, 0.7, { ease: Ease.outCubic });
      g.audio.music.stop(1.6);
      yield 0.95;
      const out = g.tweens.to(g, { fade: 1 }, 0.45, { ease: Ease.inQuad });
      yield () => out.done;
      this.toFilm();
    }

    toFilm() {
      this.leaving = true;
      this.game.fadeColor = '#000000';
      this.game.fade = 1;
      this.game.states.change('film', { film: 'commotion', slot: this.slot, next: { state: 'backwoods', params: { slot: this.slot, scene: true } } });
    }

    // --- the talk, over ------------------------------------------------------------------------------------

    /** It's been had: ellia's with you (she's at x), and the game's yours again. */
    talked(x) {
      const g = this.game, st = this.hero.story;
      st.ellia = true;
      this.together(x, { facing: -1 });
      this.ambush = null;
      this.save();
      g.audio.music.setDuck(1);
      g.audio.music.playLoop(NT.Config.assets.alteredMusic, { fadeIn: 3 });
      g.toasts.show('ellia\'s coming with you.', { duration: 3.2 });
      this.startFree();
    }

    // --- the light, going ------------------------------------------------------------------------------------

    /** One of your lines out here, or hers (js/data/forest-scene.js: BACK). */
    speak(id) {
      return this.box.say(Object.assign({ auto: true, hold: 0.4 }, NT.ForestScene.line(id, this.gender)));
    }

    /** All at once, from the way you're going: no sun, no sky. Neither of you likes it. */
    *theDark() {
      const g = this.game, p = this.player, lv = this.level, pal = this.pal, fog = this.fog;
      this.beat = 'dark';
      this.cutscene = true;
      this.tip = null;
      this.box = this.pairBox();
      this.lurkers.hush();
      p.control = false;
      p.body.vx = 0;
      p.toFree();
      p.state = 'scripted';
      p.facing = 1;
      p.setAnim('idle', true);
      pal.told({ to: p.x - 27, facing: 1 });
      g.tweens.to(this.hud, { show: 0 }, 0.35, { ease: Ease.inQuad });
      g.tweens.to(this, { bars: 1 }, 0.7, { ease: Ease.outCubic });
      g.audio.music.setDuck(0.12);
      yield 0.55;
      // every bird there is, the other way
      g.audio.play('birdsScatter');
      lv.startle(this.camX, 16);
      yield 0.5;
      // ...and here it comes
      g.audio.play('skyDark');
      this.blow('gloom');
      fog.night = 1;
      fog.sweep = W + NT.DarkForest.SWEEP;
      const over = g.tweens.to(fog, { sweep: -NT.DarkForest.SWEEP }, SWEPT, { ease: Ease.inOutQuad });
      yield 0.75;
      this.vfx.label(p.x, p.y - 48, '!', '#ffe27a', true);
      p.setAnim('startled', true);
      yield 0.3;
      pal.told({ anim: 'lookSky', facing: 1 });
      yield () => over.done;
      fog.sweep = null;
      yield 0.35;
      const going = this.speak('going');
      yield () => going.done;
      const def = NT.ForestScene.line('sky', this.gender), sky = this.speak('sky');
      yield () => sky.done || this.lineTime(sky) >= def.at.sky;
      p.setAnim('lookUp', true);
      this.box.face('left', 'alarmed');
      yield () => sky.done;
      yield 0.5;
      this.gone();
    }

    /** ...and it's not coming back (story.dark). */
    gone() {
      const g = this.game, st = this.hero.story;
      this.fog.night = 1;
      this.fog.sweep = null;
      this.blow('gloom');
      g.audio.music.setDuck(1);
      this.pal.freed();
      if (!st.dark) {
        st.dark = true;
        this.save();
      }
      g.tweens.to(this, { bars: 0 }, 0.5, { ease: Ease.outQuad });
      this.startFree();
    }

    // --- the end of it ---------------------------------------------------------------------------------------

    /** Nothing left to see. (js/game/play/forest-soul.js has it from here, all the way to gary's.) */
    theEnd() {
      this.lurkers.hush();
      this.clearOut();
      this.beat = 'soul';
      this.box = this.pairBox();
      this.soul = new NT.ForestSoul(this);
      this.script = this.game.scripts.start(this.soul.scene());
    }

    /** Hold [pause]: to the end of whatever's on. */
    skip() {
      if (!this.skippable()) return;
      if (this.soul) {
        this.soul.skip();
        return;
      }
      const g = this.game, p = this.player, beat = this.beat;
      g.scripts.stop(this.script);
      g.audio.voice.stop();
      g.tweens.kill(g);
      g.tweens.kill(p.body);
      this.running = null;
      p.pinned = false;
      p.animRate = 1;
      if (beat === 'noise') {
        this.toFilm();
        return;
      }
      g.fade = 0;
      this.hitstop = 0;
      this.slow = 0;
      this.timers.length = 0;
      if (beat === 'talk') {
        this.ambush.skip();
        return;
      }
      if (beat === 'dark') {
        g.tweens.kill(this.fog);
        this.box.hide();
        this.gone();
        return;
      }
      this.guard = null;
      p.body.x = AT.land;
      p.body.y = this.level.floor;
      p.body.vx = p.body.vy = 0;
      p.facing = 1;
      this.startFree();
    }

    /** (The place to come back to isn't one your class lands in: so, here.) */
    recallFrom() {
      return { backTo: { state: 'backwoods', params: { x: this.player.x } } };
    }

    // --- the loop ---------------------------------------------------------------------------------------------

    interactables() {
      return [];
    }

    /** Down in the dark: you come round where you fell, whatever it was has gone, and there's more of them where they came from. */
    comeRound() {
      super.comeRound();
      this.camX = Math.max(X0, this.camX);
      if (this.lurkers) this.lurkers.reset(this.player.x);
    }

    update(dt) {
      const g = this.game, p = this.player, cursor = g.cursor;
      if (this.top()) {
        if (cursor.current === 'none') cursor.set('arrow');
        return;
      }
      cursor.set('none');
      this.hintCooldown = Math.max(0, this.hintCooldown - dt);
      this.skipHint = Math.max(0, this.skipHint - dt);
      this.updateSkip(dt);
      let sdt = dt * this.timeScale;
      if (this.slow > 0) {
        this.slow -= dt;
        sdt = dt * 0.3;
      }
      this.time += sdt;
      this.level.watch = [p.x].concat(this.pal ? this.pal.x : [], this.foes.filter((e) => e.alerted && !e.dead).map((e) => e.x));
      this.level.update(sdt, this.camX, p);
      this.vfx.update(sdt);
      if (this.hitstop > 0) {
        this.hitstop -= dt;
        p.bufferInput();
      } else {
        if (this.running) this.runOn(sdt);
        p.update(sdt);
        let w = 0;
        for (const pr of this.projectiles) if (pr.update(sdt)) this.projectiles[w++] = pr;
        this.projectiles.length = w;
        for (const tm of this.timers.slice()) {
          tm.t -= sdt;
          if (tm.t > 0) continue;
          this.timers.splice(this.timers.indexOf(tm), 1);
          tm.fn();
        }
        this.updateGuard(sdt);
        if (this.pal) {
          this.stockArrows(ARROWS[0], ARROWS[1]);
          this.updateFoes(sdt);
          this.updateWeb(sdt);
          this.lurkers.update(sdt);
          this.pal.update(sdt);
        }
        this.collectArrows(sdt);
        if (this.ambush) this.ambush.update(sdt);
      }
      if (this.soul) this.soul.update(dt, sdt);
      this.fog.update(dt);
      if (this.air === 'gloom') g.audio.wind(this.fog.k);
      this.box.update(dt);
      this.updateStory(dt);
      this.updateCamera(dt);
      this.hud.prompt = !this.cutscene && p.control ? this.promptText() : null;
      this.hud.update(dt);
      if (!this.cutscene && this.warmQueue.length) p.rig.warm([this.warmQueue.shift()]);
      this.saveTimer -= dt;
      if (this.saveTimer <= 0) {
        this.saveTimer = 30;
        this.save();
      }
    }

    /** You, running on without being told to. */
    runOn(dt) {
      const p = this.player;
      p.body.x += this.running * dt;
      this.stepIn -= dt;
      if (this.stepIn > 0) return;
      this.stepIn = 0.2;
      this.game.audio.play('grassStep');
      this.vfx.dust(p.x - 6, this.level.floor, 1, { spread: 3, up: 8 });
    }

    /** What happens next, if anything: a word if you're stood about under the wall; the noise. With ellia: the light going, and the end. */
    updateStory(dt) {
      const p = this.player, st = this.hero.story;
      if (this.cutscene || this.leaving || this.recalling || !p.control) return;
      if (st.ellia) {
        if (!p.onGround || (p.state !== 'idle' && p.state !== 'run')) return;
        const busy = this.inCombat() || this.lurkers.on.length > 0; // (not in the middle of something)
        if (!st.dark) {
          if (p.x >= AT.sky && !busy) this.script = this.game.scripts.start(this.theDark());
        } else if (p.x >= AT.end && (!busy || p.x > AT.end + 260)) {
          this.theEnd();
        }
        return;
      }
      if (p.x >= AT.noise && p.onGround) {
        this.script = this.game.scripts.start(this.theNoise());
        return;
      }
      this.idleTime = Math.abs(p.body.vx) > 10 ? 0 : this.idleTime + dt;
      const key = NT.Keybinds.label(this.game.keybinds.get('moveRight')[0]);
      this.tip = this.idleTime > TIP ? 'get away from the castle: hold [' + key + '].' : null;
    }

    updateCamera(dt) {
      if (this.ambush) {
        this.camX = this.ambush.camera.x;
        return;
      }
      if (this.soul && this.soul.cam !== null) {
        this.camX = this.soul.cam; // (the black soul's scene has it: a shot)
        return;
      }
      const p = this.player, look = p.control ? p.facing * 36 : 0;
      this.camX = Math.max(X0, this.camX + (p.x - W / 2 + look - this.camX) * Math.min(1, dt * 4.5));
    }

    // --- drawing -------------------------------------------------------------------------------------------------

    renderWorld(ctx) {
      // (the black soul's scene: its impact frame, its close shots, the red of its roar)
      if (this.soul) this.soul.render(ctx, (c) => this.renderScene(c));
      else this.renderScene(ctx);
    }

    /** Out here: the place, what's in it, you, ellia, and over it all the fog (and in it, at the end, the black soul). */
    renderScene(ctx) {
      const cam = this.game.camera, p = this.player, lv = this.level, e = this.guard, S = this.soul, fog = this.fog;
      const camX = Math.round(this.camX), sx = Math.round(cam.shakeX), sy = Math.round(cam.shakeY);
      const ox = -camX + sx, oy = sy;
      lv.renderBack(ctx, camX, sx, sy);
      lv.renderWall(ctx, camX, sx, sy, e && ((c) => e.rig.drawFrame(c, e.rig.frame(e.anim, e.rig.anim(e.anim).indexAt(e.tick), e.facing), e.x + ox, lv.floor - 2 + oy)));
      fog.behind(ctx, camX, sx, sy);
      this.renderShadow(ctx, ox, oy);
      for (const a of this.floorArrows) a.render(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'back');
      if (this.ambush) this.ambush.render(ctx, ox, oy);
      if (this.foes.length) fog.lit(ctx, (c) => this.renderFoes(c, ox, oy, 'body'), oy);
      if (this.lurkers) this.lurkers.render(ctx, ox, oy);
      for (const pr of this.projectiles) pr.render(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'trail');
      if (S) S.renderBody(ctx, ox, oy);
      fog.lit(ctx, (c) => {
        if (this.pal) this.pal.render(c, ox, oy);
        p.render(c, ox, oy);
      }, oy);
      this.renderWeb(ctx, ox, oy);
      fog.front(ctx, camX, sx, sy);
      this.vfx.render(ctx, ox, oy, 'front');
      lv.renderOverlay(ctx, camX, sx, sy);
      fog.over(ctx, camX, sx, sy);
      for (const pr of this.projectiles) if (pr.renderGlow) pr.renderGlow(ctx, ox, oy);
      this.renderFoes(ctx, ox, oy, 'glow');
      if (S) S.renderGlow(ctx, ox, oy);
      p.renderGlow(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'glow');
      this.renderFoes(ctx, ox, oy, 'bars');
      p.renderMeter(ctx, ox, oy);
    }

    // --- input ----------------------------------------------------------------------------------------------------

    key(code) {
      // (the black soul's scene runs on its own: hold [pause] to skip it)
      if (this.soul && !this.top() && !this.leaving) {
        this.skipHint = 3;
        return;
      }
      super.key(code);
    }

    pointerDown(x, y) {
      if (this.soul && !this.top()) return;
      super.pointerDown(x, y);
    }
  }

  NT.BackwoodsState = BackwoodsState;
})(window.NT);
