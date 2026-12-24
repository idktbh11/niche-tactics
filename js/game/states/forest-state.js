/*
 * ForestState: after koa's blast, for an archer (NT.Hero.biome: the other classes land elsewhere).
 *
 *   the red       up through the red nebula, then three seconds of black (js/game/states/biome-state.js)
 *   the landing   the red column comes down through the treetops into the moss of the greenever forest
 *                 (js/game/play/forest.js), and drops you there flat on your back. Every bird there is
 *                 leaves; leaves come down for a while. A go at getting up that doesn't come off ("damn." /
 *                 "ow."), one that does, your weapon out of the moss, "where am i?" - and then it's quiet.
 *                 Too quiet, and you say so, looking over your shoulder
 *   careful       so you go carefully: slowly, looking about (behind you there's only one enormous tree). A
 *                 little way along (Forest.GUARD_AT) something gets you. It's an acorn. Right on the head.
 *                 But it could have been anything: you crouch down, on your guard from now on, count your
 *                 arrows (not many), and oh well. Then the music (Greenever Forest, on a loop), the place's
 *                 name, and the game is yours again
 *   on your guard you go about crouched the whole time (GAIT), a bit slower than you would (CROUCHED: you're
 *                 listening out for an ambush), looking back and forth now and then
 *   out there     things turn up as you go (js/game/play/forest-foes.js), most of them by surprise - one of
 *                 each to start with, then any of them. A spider's web sticks you where you are (webUp): tug at
 *                 it, or dash, to tear it off. Old arrows stick out of the ground here and there: somebody's
 *                 been through before you
 *   the rustle    a long, long way in (Forest.RUSTLE_AT - further than anything happens in the desert or the
 *                 frostlands) there's a rustle in the bushes. And another one, closer. You whip round, bow up:
 *                 nothing there. So something's following you. From there on you don't hang about: back to your
 *                 normal pace, still crouched, looking round a lot more - and every so often a bush
 *                 behind you rustles. You never see what it is
 *   the gate      and a long way on from that, the forest ends at a wall, and a gate in it: the elven kingdom's.
 *                 You look up it, and climb it (a minigame), and from the top of it you can see the whole
 *                 kingdom - and you hop down into it (js/game/play/forest-gate.js: this.gate)
 *
 * Your lines are in js/data/forest-scene.js. story.forest is set when you land, story.guard once you're on your
 * guard, story.rustle after the rustle, story.gate once you've seen the gate, story.kingdom once you're over it
 * (then a save continued goes to the kingdom: js/game/states/kingdom-state.js); a save continued starts where you
 * landed, past where you went on your guard, where the rustle was, or a little way short of the gate. Hold [pause]
 * to skip the cutscene parts. The facility recall takes you back to the facility from here (and from there, back out
 * here).
 */
(function (NT) {
  'use strict';

  const { Ease, rand, pick, clamp } = NT.Utils;
  const W = NT.Config.width;
  const CAREFUL = 46; // px a second, just landed, going carefully
  const CROUCHED = 0.84; // ...on your guard: this much of your pace (until the rustle: then all of it)
  const WEBBED = { pace: 0.38, time: 3, tug: 0.24 }; // caught in web: this much of it, for so long (each tug at it takes some off that)
  const TUGS = ['moveLeft', 'moveRight', 'jump', 'attack', 'block'];
  // how you go about, on your guard: crouched (the animations, and how many px down you are)
  const GAIT = { idle: 'sneak', run: 'sneakRun', still: 'sneakStill', walk: 'sneakWalk', low: 2 };
  // looking about: [which way (the rig's turn: 0 ahead, 1 toward you, 2 back), seconds]...
  const LOOKS = [
    [[1, 0.1], [2, 1.1], [1, 0.1]], // over your shoulder
    [[1, 0.1], [2, 0.7], [1, 0.1], [0, 0.4], [1, 0.1], [2, 0.9], [1, 0.1]], // ...and again
    [[1, 0.9]], // round at the trees
    [[1, 0.5], [0, 0.3], [1, 0.1], [2, 1], [1, 0.1]],
  ];
  // ...and how long between them, in seconds [before the rustle, after]
  const LOOK_EVERY = [[2.6, 5.4], [1, 2.6]];
  // old arrows stuck in the ground: from how far past going on your guard, and how far apart
  const ARROWS = { from: 260, gap: 560, spread: 240 };
  // what turns up out there: you meet one of each, then it's a lot like this over and over, in any order
  const SPOTS = new NT.BiomeState.Spots({
    id: 'g', seed: 5127, from: NT.Forest.GUARD_AT + 460, gap: [390, 660], types: NT.ForestFoes.TYPES, first: NT.ForestFoes.FIRST, lot: NT.ForestFoes.LOT, twos: NT.ForestFoes.TWOS,
    keep: [[NT.Forest.RUSTLE_AT - 420, NT.Forest.RUSTLE_AT + 420], [NT.Forest.GATE_AT - 1100, Infinity]], // (nothing in the way of the rustle, or at the gate)
  });
  const KO_LINES = ['you lie in the moss a while. something comes and sniffs you. it loses interest.', 'when you come round you\'re covered in leaves. it was nearly a burial.'];

  class ForestState extends NT.BiomeState {
    /** params: { slot, x (where to be, back from the facility), recalled (came by the recall) } */
    enter(params) {
      const g = this.game, F = NT.Forest;
      this.scene = NT.ForestScene;
      this.slot = params.slot;
      this.hero = new NT.Hero(params.slot);
      this.gender = this.slot.gender;
      this.level = new F(g);
      this.vfx = new NT.VFX(g);
      this.vfx.dustColor = F.DUST;
      this.vfx.debrisColor = F.DEBRIS;
      this.sounds = { step: 'grassStep', land: 'grassLand' }; // feet in moss and leaves
      this.time = 0;
      this.hitstop = 0;
      this.slow = 0;
      this.projectiles = [];
      this.floorArrows = [];
      this.timers = [];
      this.pickups = [];
      const st = this.hero.story;
      // where this picks up: the arrival, going carefully (landed, not on your guard yet), or out exploring
      this.phase = !st.forest ? 'red' : st.guard ? 'free' : 'careful';
      const at = st.gate ? F.GATE_AT - 260 : st.rustle ? F.RUSTLE_AT : F.GUARD_AT + 40;
      const x = this.phase === 'free' ? (params.x != null ? clamp(params.x, F.EDGE + 30, F.GATE_AT - 120) : at) : F.START;
      this.foes = [];
      this.spots = SPOTS; // (where they turn up)
      this.kills = 0;
      this.lastCamX = null; // (which way the view's going: things turn up on that side)
      this.stocked = new Set(); // which lots of old arrows are out
      this.gait = st.guard ? GAIT : null;
      this.webbed = 0; // caught in a spider's web: seconds left of it
      this.look = null; // looking about, just now: { steps, i, t }
      this.lookIn = rand(1.5, 3);
      this.followIn = rand(9, 15); // (after the rustle) when a bush behind you next goes
      this.callIn = rand(8, 16); // a bird, somewhere
      this.acorn = null;
      this.player = new NT.Player(this, this.hero, x, this.level.floor);
      this.gate = new NT.ForestGate(this); // (the gate, at the far end)
      this.hud = new NT.HUD(this);
      this.camX = Math.min(x - W / 2, NT.ForestGate.camMax());
      this.lineIndex = {};
      this.saveTimer = 30;
      this.leaving = false;
      this.cutscene = true;
      this.hintCooldown = 0;
      this.recalling = false;
      this.refusing = false;
      this.skipHold = 0;
      this.skipHint = 0;
      this.tip = null;
      this.idleTime = 0;
      this.title = null;
      this.revealed = false; // the music and the name, once you're on your guard (once)
      this.nebula = null;
      this.pillar = 0; // the red column you're dropped out of (1 = just now)
      this.weapon = null; // thrown into the moss next to you when you land
      this.cues = [];
      this.cueLine = null;
      this.box = new NT.DialogueBox(g, {
        left: { name: this.slot.name, portrait: (face, talking) => NT.Portraits.player(this.slot, face, talking) },
      });
      this.redGlow = NT.Lighting.glow(46, '#ff3a2a', 5, 1.2);
      this.level.scorched = st.forest;
      g.logo.visible = false;
      g.menu.locked = true;
      g.toasts.clear();
      g.camera.y = 0;
      g.cursor.set('none');
      g.audio.music.setDuck(1);
      g.audio.voice.preload(NT.ForestScene.files(this.gender));
      const p = this.player;
      p.control = false;
      p.state = 'scripted';
      p.facing = 1;
      if (this.phase === 'red') {
        p.rig.warm(['updraft', 'flail', 'sprawl', 'struggle', 'sitUp', 'standUp', 'reach', 'idle']);
        p.rig.warm(['wary', 'waryWalk'], [0, 1, 2]);
        g.audio.music.stop(0.3);
        g.audio.ambient(false);
        this.nebula = new NT.NebulaView();
        this.script = g.scripts.start(this.arrive());
      } else if (this.phase === 'careful') {
        p.rig.warm(['bonk', 'arrowsOut', 'arrowsHold', 'arrowsAway']);
        p.rig.warm(['wary', 'waryWalk', 'sneak'], [0, 1, 2]);
        g.audio.music.stop(0.5);
        g.audio.ambient(true, 'forest');
        this.script = g.scripts.start(this.resumeCareful());
      } else {
        p.rig.warm();
        p.rig.warm(['sneak', 'sneakRun'], [0, 1, 2]);
        g.audio.ambient(true, 'forest');
        g.audio.music.playLoop(NT.Config.assets.forestMusic);
        this.script = g.scripts.start(this.resumeFree(!!params.recalled));
      }
    }

    exit() {
      this.game.audio.music.setDuck(1);
      super.exit();
    }

    // --- the arrival -------------------------------------------------------------------------

    *arrive() {
      yield* this.upThroughTheRed();
      yield* this.land();
      yield* this.getUp();
      yield* this.tooQuiet();
      this.startCareful();
    }

    /** The red blast: a column of it, down through the treetops into the moss, and you dropped out of it. */
    *land() {
      const g = this.game, p = this.player, v = this.vfx, lv = this.level, F = NT.Forest, FL = lv.floor;
      this.phase = 'landing';
      this.hero.story.forest = true;
      this.save();
      lv.scorched = true;
      lv.smoke = 9;
      g.fade = 0;
      g.audio.play('forestBlast');
      g.audio.play('birdsScatter');
      g.audio.ambient(true, 'forest');
      lv.startle(this.camX, 16);
      this.pillar = 1;
      v.flash('#ff3a2a', 0.8, 0.55);
      v.flash('#ffffff', 0.75, 0.2);
      g.camera.shake(0.8);
      p.body.x = F.START;
      p.body.y = FL - 46;
      p.body.vx = 0;
      p.body.vy = 280;
      p.setAnim('flail', true);
      this.leafFall(70);
      yield () => p.onGround;
      // flat on your back in what's left of the moss, bits of it going everywhere
      p.setAnim('sprawl', true);
      v.quake(p.x, FL, { r: 58, color: '#cfe58a' });
      v.dust(p.x, FL, 22, { spread: 28, up: 34 });
      v.ring(p.x, FL - 8, 4, 50, 3, 0.4, '#ff6a4a');
      for (let i = 0; i < 32; i++) v.particles.spawn({ x: p.x + rand(-14, 14), y: FL - rand(0, 6), vx: rand(-190, 190), vy: -rand(90, 300), ay: 540, drag: 0.4, life: rand(0.9, 1.7), colors: F.DEBRIS, size: pick([1, 1, 2, 2]), floor: FL - 1, bounce: 0.15, layer: 1 });
      for (let i = 0; i < 16; i++) v.particles.spawn({ x: p.x + rand(-20, 20), y: FL - rand(2, 24), vx: rand(-70, 70), vy: -rand(20, 130), ay: 220, drag: 1.2, life: rand(0.4, 1), colors: ['#ffffff', '#ffb488', '#ff5a3a', '#c8281e'], size: 1, layer: 1 });
      g.camera.shake(0.6);
      // your weapon comes down next to you
      const w = this.hero.item('weapon');
      if (this.hero.armed && w && w.visual) {
        this.weapon = { canvas: NT.FacilityArt.floorWeapon(w.visual), x: p.x + 2, y: FL - 22, vx: 21, vy: -150, rest: false, bounced: 0 };
      }
      yield 1.7;
    }

    /** Leaves shaken loose all the way up, coming down round you for a while. */
    leafFall(n, spread = W * 0.6) {
      const p = this.player, A = NT.ForestArt;
      for (let i = 0; i < n; i++) {
        this.vfx.particles.spawn({ x: p.x + rand(-spread, spread) * 0.8, y: rand(-260, 20), vx: rand(-14, 10), vy: rand(44, 92), life: rand(3.4, 6), sprite: A.leaf(Math.floor(rand(0, 4)), Math.floor(rand(0, 4))), wobble: 7, wobbleSpeed: rand(1.6, 3.4), floor: this.level.floor + rand(-12, 30), layer: 1 });
      }
    }

    /** Getting up: a go that doesn't come off, one that does, the weapon, and where is this? */
    *getUp() {
      const g = this.game, p = this.player, v = this.vfx, F = this.level.floor;
      const struggle = p.rig.anim('struggle');
      p.setAnim('struggle', true);
      yield () => p.animTick >= 24;
      g.audio.play('grassScrape');
      yield () => p.animTick >= struggle.marks.down;
      g.audio.play('grassThud');
      v.dust(p.x - 6, F, 12, { spread: 16, up: 14 });
      g.camera.shake(0.18);
      yield 0.45;
      yield* this.say('land');
      yield 0.3;
      // ...and again
      const sitUp = p.rig.anim('sitUp');
      p.setAnim('sitUp', true);
      p.animRate = 1.35;
      g.audio.play('gasp');
      g.audio.play('grassScrape');
      v.dust(p.x - 8, F, 6, { spread: 10, up: 12 });
      yield () => p.animTick >= sitUp.ticks;
      p.setAnim('standUp', true);
      p.animRate = 1.2;
      g.audio.play('getUp');
      v.dust(p.x, F, 5, { spread: 8, up: 10 });
      yield () => p.animTick >= p.rig.anim('standUp').ticks;
      p.animRate = 1;
      yield* this.pickUpWeapon();
      p.setAnim('idle', true);
      yield 0.35;
      // ...where is this?
      v.label(p.x, p.y - 48, '?', '#ffe27a', true);
      yield* this.say('where', { cues: [[0.3, () => (p.facing = -1)], [0.9, () => (p.facing = 1)], [1.5, () => (p.facing = -1)]] });
      p.facing = 1;
      yield 0.5;
    }

    /** ...and nothing. Not a bird. (There were a lot of them a minute ago.) */
    *tooQuiet() {
      const p = this.player;
      p.setAnim('wary', true);
      yield 0.9;
      yield* this.sayLooking('quiet', { hold: 0.4 });
      yield 0.3;
    }

    /** One of your lines, looking over your shoulder and back where it says so (its look and front cues). */
    *sayLooking(id, opts = {}) {
      const at = this.scene.line(id, this.gender).at;
      const looks = Object.keys(at).filter((k) => /^(look|front)/.test(k)).map((k) => [at[k], () => this.turnTo(k.startsWith('look') ? 2 : 0)]);
      yield* this.say(id, Object.assign({}, opts, { cues: looks.concat(opts.cues || []) }));
      this.turnTo(0);
    }

    /** Turn your head (0 ahead, 1 toward the camera, 2 back over your shoulder: it goes round by way of 1). */
    turnTo(turn) {
      const p = this.player;
      if (Math.abs(p.headTurn - turn) < 2) {
        p.headTurn = turn;
        return;
      }
      p.headTurn = 1;
      this.later(0.1, () => (p.headTurn = turn));
    }

    /** Landed, not on your guard yet (continuing a save): standing where you landed, looking about. */
    *resumeCareful() {
      const g = this.game;
      this.player.setAnim('wary', true);
      g.fadeColor = '#000000';
      g.fade = 1;
      yield 0.4;
      g.tweens.to(g, { fade: 0 }, 0.9, { ease: Ease.inOutQuad });
      yield 0.6;
      this.startCareful();
    }

    /** On your guard and free to go (continuing a save, or back from the facility by the recall). */
    *resumeFree(recalled) {
      const g = this.game, p = this.player, v = this.vfx;
      p.setAnim('sneak', true);
      if (recalled) {
        // the recall's light, and you, back out here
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
      this.title = { time: 0 };
      this.startFree();
    }

    // --- on your guard ---------------------------------------------------------------------------

    /** Slowly, then, and looking about. */
    startCareful() {
      const p = this.player;
      this.phase = 'careful';
      this.cutscene = false;
      p.slowWalk = { speed: CAREFUL, idle: 'wary', walk: 'waryWalk' };
      p.control = true;
      p.toFree();
      this.idleTime = 0;
      p.rig.warm(['bonk', 'arrowsOut', 'arrowsHold', 'arrowsAway']);
    }

    /** Far enough: something gets you. (It's an acorn.) But it could've been anything - so from now on, you're on your guard. */
    *guardScene() {
      const g = this.game, p = this.player, v = this.vfx;
      this.phase = 'guard';
      this.cutscene = true;
      this.tip = null;
      this.look = null;
      p.control = false;
      p.body.vx = 0;
      p.state = 'scripted';
      p.facing = 1;
      p.setAnim('wary', true);
      this.turnTo(0);
      yield 0.5;
      // a long way up, something lets go
      const FALL = 1.15;
      this.acorn = { x: p.x + 1, y: -14, vx: 0, vy: 0, from: -14, to: p.y - 41, t: 0, dur: FALL, bounced: false, spin: 0 };
      g.audio.play('acornFall', { dur: FALL });
      yield 0.45;
      this.turnTo(1);
      yield () => !this.acorn || this.acorn.bounced;
      // tock
      this.turnTo(0);
      p.headTurn = 0;
      p.setAnim('bonk', true);
      g.audio.play('acornBonk');
      g.camera.shake(0.12);
      v.sparks(p.x + 1, p.y - 40, 1, 5, ['#ffffff', '#ffe27a', '#e8b45a']);
      v.label(p.x, p.y - 52, 'tock.', '#ffe27a', true);
      const bonk = p.rig.anim('bonk');
      yield () => p.animTick >= bonk.ticks;
      // who's there?!
      p.setAnim('wary', true);
      v.label(p.x, p.y - 48, '!', '#ff8a5a', true);
      for (const f of [-1, 1, -1]) {
        p.facing = f;
        g.audio.play('grassStep');
        yield 0.2;
      }
      yield 0.5;
      p.facing = 1;
      yield 0.3;
      // ...right. (down into a crouch as you say it)
      yield* this.sayLooking('guard', { hold: 0.35, cues: [[this.scene.line('guard', this.gender).at.crouch, () => this.crouch()]] });
      this.crouch();
      yield 0.25;
      // and how many arrows have you got?
      const out = p.rig.anim('arrowsOut');
      p.setAnim('arrowsOut', true);
      g.audio.play('quiverRattle');
      yield () => p.animTick >= out.ticks;
      p.setAnim('arrowsHold', true);
      const away = p.rig.anim('arrowsAway');
      let shrugged = false;
      const shrug = () => {
        if (shrugged) return;
        shrugged = true;
        p.setAnim('arrowsAway', true);
        this.box.face('left', 'deadpan');
      };
      yield* this.say('arrows', { hold: 0.3, cues: [[this.scene.line('arrows', this.gender).at.whatever, shrug]] });
      shrug();
      yield () => p.animTick >= away.marks.away;
      g.audio.play('quiverRattle');
      yield () => p.animTick >= away.ticks;
      p.setAnim('sneak', true);
      this.goOnGuard();
      this.reveal();
    }

    /** Down you go, and down you stay. */
    crouch() {
      if (this.gait) return;
      this.gait = GAIT;
      this.player.setAnim('sneak', true);
      this.game.audio.play('crouchDown');
      this.vfx.dust(this.player.x, this.player.y, 5, { spread: 8, up: 8 });
    }

    /** That's it: you're on your guard. */
    goOnGuard() {
      this.gait = GAIT;
      if (this.hero.story.guard) return;
      this.hero.story.guard = true;
      this.save();
    }

    /** The place: its music, its name - and the game's yours again. */
    reveal() {
      const g = this.game;
      if (this.revealed) return;
      this.revealed = true;
      g.audio.music.playLoop(NT.Config.assets.forestMusic);
      g.audio.play('areaReveal');
      this.title = { time: 0 };
      this.later(1.2, () => this.startFree());
    }

    startFree() {
      if (this.phase === 'free' && !this.cutscene) return;
      const g = this.game, p = this.player;
      this.phase = 'free';
      this.cutscene = false;
      this.gait = GAIT;
      p.slowWalk = null;
      p.headTurn = 0;
      this.look = null;
      this.lookIn = rand(1.5, 3);
      p.control = true;
      p.toFree();
      this.hud.refreshPortrait();
      g.tweens.to(this.hud, { show: 1 }, 0.5, { ease: Ease.outBack });
      this.warmQueue = Object.keys(p.rig.lib); // (the rest of your animations, a bit at a time)
      this.turnQueue = [['sneak', 1], ['sneak', 2], ['sneakRun', 1], ['sneakRun', 2]]; // (...and looking about in them)
    }

    // --- the rustle --------------------------------------------------------------------------------

    /** A long, long way in: the bushes. Behind you; then closer. You whip round, bow up - and there's nothing there. */
    *rustleScene() {
      const g = this.game, p = this.player, v = this.vfx;
      this.phase = 'rustle';
      this.cutscene = true;
      this.tip = null;
      this.look = null;
      p.control = false;
      p.toFree();
      p.body.vx = 0;
      p.state = 'scripted';
      p.facing = 1;
      p.headTurn = 0;
      p.setAnim('sneak', true);
      g.audio.music.setDuck(0.06); // (even the music stops to listen)
      for (const e of this.foes) e.gone = true;
      yield 1.1;
      this.rustle(-150, 0.7, true);
      yield 0.35;
      v.label(p.x, p.y - 46, '?', '#ffe27a', true);
      yield 0.25;
      this.turnTo(2);
      yield 1.5;
      this.turnTo(0);
      yield 0.9;
      // ...closer
      this.rustle(-84, 1);
      g.audio.play('twigSnap');
      yield 0.12;
      p.headTurn = 0;
      p.facing = -1;
      if (this.hero.armed) {
        p.legs = GAIT.still; // (the bow drawn, still down on your haunches)
        p.setAnim('draw', true);
        g.audio.play('bowDraw');
      }
      v.label(p.x, p.y - 48, '!', '#ff8a5a', true);
      v.dust(p.x, p.y, 6, { spread: 8, up: 12 });
      g.audio.play('grassStep');
      yield 1.5;
      // nothing. Not a thing
      p.legs = null;
      p.setAnim('sneak', true);
      yield 0.5;
      yield* this.sayLooking('follow', { hold: 0.4 });
      p.facing = 1;
      yield 0.2;
      this.endRustle();
    }

    endRustle() {
      const st = this.hero.story;
      this.game.audio.music.setDuck(1);
      if (!st.rustle) {
        st.rustle = true;
        this.save();
      }
      this.player.facing = 1;
      this.startFree();
    }

    /** The bush nearest to dx px from you (behind you: less than 0) rustles. hard: 0-1. Nothing comes out. */
    rustle(dx, hard = 1, soft = false) {
      const p = this.player, b = this.level.rustle(p.x + dx * p.facing, this.camX, hard);
      this.game.audio.play('bushRustle', { soft });
      return b;
    }

    // --- skipping -------------------------------------------------------------------------------

    /** Hold [pause]: past the arrival to going carefully, past the acorn to the end of that, or past the rustle. */
    skip() {
      if (!this.cutscene || this.leaving) return;
      if (this.gate.beat) {
        this.gate.skip();
        return;
      }
      const g = this.game, p = this.player, lv = this.level, F = NT.Forest;
      g.scripts.stop(this.script);
      g.audio.stop('nebula');
      g.audio.voice.stop();
      this.box.hide();
      this.cues = [];
      p.animRate = 1;
      p.headTurn = 0;
      p.legs = null;
      this.acorn = null;
      if (this.phase === 'guard') {
        this.goOnGuard();
        p.setAnim('sneak', true);
        this.reveal();
        this.startFree();
        return;
      }
      if (this.phase === 'rustle') {
        this.endRustle();
        return;
      }
      if (this.phase === 'free') {
        this.startFree();
        return;
      }
      // the arrival: straight to standing where you landed
      this.nebula = null;
      if (!this.hero.story.forest) {
        this.hero.story.forest = true;
        this.save();
      }
      lv.scorched = true;
      lv.smoke = Math.max(lv.smoke, 4);
      g.audio.ambient(true, 'forest');
      this.pillar = 0;
      this.weapon = null;
      p.body.x = F.START + 4;
      p.body.y = lv.floor;
      p.body.vx = 0;
      p.body.vy = 0;
      p.facing = 1;
      p.setAnim('wary', true);
      this.camX = p.x - W / 2;
      g.tweens.kill(g);
      g.fadeColor = '#000000';
      g.fade = 1;
      g.tweens.to(g, { fade: 0 }, 0.5, { ease: Ease.outQuad });
      this.startCareful();
    }

    /** ...not the climb (or once you're going down off the top of it). */
    skippable() {
      if (this.gate.beat) return !this.leaving && this.gate.skippable();
      return super.skippable();
    }

    // --- the world ------------------------------------------------------------------------------

    /** Everything you can hit. */
    targets() {
      return this.foes.filter((e) => !e.dead && !e.gone && !e.hidden);
    }

    /** Something close by after you: no passive regen (and no looking about). */
    inCombat() {
      const p = this.player;
      for (const e of this.foes) if (!e.dead && !e.gone && e.alerted && Math.abs(e.x - p.x) <= 320) return true;
      return false;
    }

    interactables() {
      return this.gate.interactables([]);
    }

    /** Down in the moss: you come round where you fell, and whatever it was has gone. */
    onKnockOut() {
      const g = this.game, p = this.player, self = this;
      g.toasts.show(pick(KO_LINES), { duration: 3.5 });
      g.scripts.start((function* () {
        yield 1.1;
        g.fadeColor = '#000000';
        const out = g.tweens.to(g, { fade: 1 }, 0.5, { ease: Ease.inQuad });
        yield () => out.done;
        self.clearOut();
        self.camX = p.x - W / 2;
        yield 0.5;
        g.tweens.to(g, { fade: 0 }, 0.7, { ease: Ease.outQuad });
      })());
    }

    /** How fast you go: a bit slower on your guard (after the rustle it's your own pace again); hardly at all in web. */
    get speedScale() {
      return (this.gait && !this.hero.story.rustle ? CROUCHED : 1) * (this.webbed > 0 ? WEBBED.pace : 1);
    }

    /** A spider's got you: you're stuck in it. */
    webUp() {
      const p = this.player;
      if (p.state === 'ko') return;
      this.webbed = WEBBED.time;
      this.vfx.label(p.x, p.y - 50, 'stuck!', '#d2dae6', true);
    }

    /** Struggling out of it: every tug helps, and a dash tears it right off. */
    updateWeb(dt) {
      if (this.webbed <= 0) return;
      const g = this.game, p = this.player;
      this.webbed -= dt;
      if (TUGS.some((a) => g.input.wasPressed(a))) {
        this.webbed -= WEBBED.tug;
        this.vfx.particles.spawn({ x: p.x + rand(-8, 8), y: p.y - rand(6, 30), vx: rand(-40, 40), vy: -rand(10, 50), ay: 160, life: 0.5, colors: ['#ffffff', '#d2dae6'], size: 1, layer: 1 });
      }
      if (this.webbed > 0 && p.state !== 'dash' && p.state !== 'ko') return;
      this.webbed = 0;
      g.audio.play('webTear');
      for (let i = 0; i < 14; i++) this.vfx.particles.spawn({ x: p.x + rand(-10, 10), y: p.y - rand(2, 34), vx: rand(-70, 70), vy: -rand(10, 80), ay: 220, drag: 1.4, life: rand(0.4, 0.8), colors: ['#ffffff', '#d2dae6', '#9aa6b8'], size: 1, layer: 1 });
    }

    /** Everything out here gone (it turns up again as you go on). */
    clearOut() {
      for (const e of this.foes) e.gone = true;
      this.foes = [];
      this.projectiles = this.projectiles.filter((pr) => !pr.hostile);
    }

    // --- the loop -------------------------------------------------------------------------------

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
      let sdt = dt;
      if (this.slow > 0) {
        this.slow -= dt;
        sdt = dt * 0.3;
      }
      this.time += sdt;
      const away = this.phase === 'red' || this.phase === 'black';
      if (this.nebula) {
        this.nebula.update(dt);
        if (Math.floor(this.time * 5) !== Math.floor((this.time - dt) * 5)) g.camera.shake(Math.min(0.32, 0.08 + this.nebula.time * 0.05));
      }
      this.level.watch = [p.x].concat(this.foes.filter((e) => e.alerted && !e.dead).map((e) => e.x));
      this.level.update(sdt, this.camX, away ? null : p);
      this.vfx.update(sdt);
      if (this.hitstop > 0) {
        this.hitstop -= dt;
        p.bufferInput();
      } else {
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
        this.stockArrows();
        this.collectArrows(sdt);
        this.updateFoes(sdt);
        this.updateWeb(sdt);
      }
      this.updateWeapon(sdt);
      this.updateAcorn(sdt);
      this.pillar = Math.max(0, this.pillar - dt / 0.9);
      this.box.update(dt);
      this.updateCues();
      this.updateStory(dt);
      this.gate.updateClimb(sdt);
      this.updateLook(dt);
      this.updateCamera(dt);
      this.hud.prompt = !this.cutscene && p.control ? this.promptText() : null;
      this.hud.update(dt);
      if (this.title) {
        this.title.time += dt;
        if (this.title.time > 7.4) this.title = null;
      }
      // (the rest of your animations drawn ahead of time, one a frame)
      if (!this.cutscene && this.warmQueue && this.warmQueue.length) p.rig.warm([this.warmQueue.shift()]);
      else if (!this.cutscene && this.turnQueue && this.turnQueue.length) {
        const [name, turn] = this.turnQueue.shift();
        p.rig.warm([name], [turn]);
      }
      this.saveTimer -= dt;
      if (this.saveTimer <= 0) {
        this.saveTimer = 30;
        if (this.hero.story.forest) this.save();
      }
    }

    /** What the walk does: the acorn, what to press; out there, the rustle, and what comes after it. */
    updateStory(dt) {
      const g = this.game, p = this.player, F = NT.Forest;
      if (this.phase !== 'careful' && this.phase !== 'free') return;
      if (!p.control || this.recalling || this.cutscene) return;
      if (this.phase === 'free') {
        if (!this.hero.story.rustle) {
          // a long, long way in (not in the middle of a fight)
          if (p.x >= F.RUSTLE_AT && p.onGround && (p.state === 'idle' || p.state === 'run') && !this.inCombat()) this.script = g.scripts.start(this.rustleScene());
          return;
        }
        // whatever it is, it's still there (and a long way on, the gate)
        if (this.inCombat()) return;
        this.gate.check();
        if (this.cutscene) return;
        this.followIn -= dt;
        if (this.followIn <= 0) {
          this.followIn = rand(11, 22);
          this.rustle(-rand(110, 200), 0.6, true);
          this.lookIn = Math.min(this.lookIn, 0.35);
        }
        return;
      }
      // far enough
      if (p.x >= F.GUARD_AT) {
        this.script = g.scripts.start(this.guardScene());
        return;
      }
      // standing about: how to get going
      if (Math.abs(p.body.vx) < 1) this.idleTime += dt;
      else this.idleTime = 0;
      this.tip = this.idleTime > 2.5 ? 'hold [' + NT.Keybinds.label(g.keybinds.get('moveRight')[0]) + '] to walk' : null;
    }

    /**
     * Looking about as you go: over your shoulder, round at the trees, and on - a lot more of it once you know something's
     * there. (Not in a fight: then you know where it is.) And a bird, somewhere, now and then.
     */
    updateLook(dt) {
      const p = this.player;
      if (this.phase !== 'careful' && this.phase !== 'free') return;
      if (this.cutscene) return;
      if (!p.control || this.recalling || this.inCombat() || (p.state !== 'idle' && p.state !== 'run')) {
        this.look = null;
        p.headTurn = 0;
        this.lookIn = Math.max(this.lookIn, 0.8);
        return;
      }
      const L = this.look;
      if (L) {
        L.t -= dt;
        if (L.t <= 0) {
          L.i++;
          if (L.i >= L.steps.length) {
            this.look = null;
            const every = LOOK_EVERY[this.hero.story.rustle ? 1 : 0];
            this.lookIn = rand(every[0], every[1]);
          } else {
            L.t = L.steps[L.i][1] * rand(0.85, 1.2);
          }
        }
        p.headTurn = this.look ? L.steps[L.i][0] : 0;
      } else {
        p.headTurn = 0;
        this.lookIn -= dt;
        if (this.lookIn <= 0) {
          const steps = pick(LOOKS);
          this.look = { steps, i: 0, t: steps[0][1] };
        }
      }
      this.callIn -= dt;
      if (this.callIn <= 0 && this.phase === 'free') {
        this.callIn = rand(14, 32);
        this.game.audio.play('birdCall');
      }
    }

    /** The acorn: down, onto your head, and off into the grass. */
    updateAcorn(dt) {
      const a = this.acorn;
      if (!a) return;
      a.t += dt;
      a.spin += dt;
      if (!a.bounced) {
        const k = Math.min(1, a.t / a.dur);
        a.y = a.from + (a.to - a.from) * k * k;
        if (k < 1) return;
        a.bounced = true;
        a.vx = 46;
        a.vy = -130;
        return;
      }
      a.vy += 620 * dt;
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      const F = this.level.floor - 3;
      if (a.y > F) {
        a.y = F;
        a.vy *= -0.35;
        a.vx *= 0.55;
        if (Math.abs(a.vy) < 14) a.vy = 0;
      }
      if (a.t > 14) this.acorn = null;
    }

    /** Old arrows, stuck in the ground here and there along the way: each lot's there by the time you can see it. */
    stockArrows() {
      const F = NT.Forest, from = F.GUARD_AT + ARROWS.from;
      for (let n = Math.max(0, Math.floor((this.camX - 80 - from) / ARROWS.gap)); ; n++) {
        const x = from + n * ARROWS.gap + NT.Utils.hash2(n, 17) * ARROWS.spread;
        if (from + n * ARROWS.gap > this.camX + W + 80) break;
        if (this.stocked.has(n) || x < this.camX - 60 || x > this.camX + W + 60) continue;
        this.stocked.add(n);
        const k = 1 + Math.floor(NT.Utils.hash2(n, 23) * 3);
        for (let i = 0; i < k; i++) this.dropArrow(x + i * 7 + NT.Utils.hash2(n, i) * 5, this.level.floor, i % 2 ? -1 : 1, Math.PI / 2 + (NT.Utils.hash2(i, n) - 0.5) * 0.9);
      }
    }

    updateCamera(dt) {
      if (this.phase === 'red' || this.phase === 'black') return;
      const p = this.player;
      if (this.gate.cam) {
        this.camX = this.gate.cam.x; // (the gate's scene has it)
        return;
      }
      const look = p.control && !p.slowWalk ? p.facing * 36 : 0;
      this.camX += (p.x - W / 2 + look - this.camX) * Math.min(1, dt * 4.5);
      this.camX = Math.min(this.camX, NT.ForestGate.camMax()); // (it stops at the gate)
    }

    // --- drawing --------------------------------------------------------------------------------

    renderWorld(ctx) {
      if (this.phase === 'black') return;
      if (this.phase === 'red') {
        this.renderRed(ctx);
        return;
      }
      if (this.gate.perch) {
        this.gate.renderPerch(ctx); // (the view from the top of the gate)
        return;
      }
      const cam = this.game.camera, p = this.player, lv = this.level, F = lv.floor;
      const camX = Math.round(this.camX), sx = Math.round(cam.shakeX), lift = Math.round(this.gate.camY);
      const sy = Math.round(cam.shakeY) + lift; // (looking up the gate: everything down by lift)
      const ox = -camX + sx, oy = sy;
      const seen = (e) => e.x + ox > -90 && e.x + ox < W + 90;
      lv.lift = lift;
      if (lift > 0) ctx.drawImage(NT.GateArt.upper(W, 480), sx, sy - 480); // (what's over the forest, up there)
      lv.renderBack(ctx, camX, sx, sy);
      if (this.weapon) ctx.drawImage(this.weapon.canvas, Math.round(this.weapon.x - 14 + ox), Math.round(this.weapon.y - 9 + oy));
      this.renderShadow(ctx, ox, oy);
      for (const a of this.floorArrows) a.render(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'back');
      for (const e of this.foes) if (seen(e)) e.render(ctx, ox, oy);
      for (const pr of this.projectiles) pr.render(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'trail');
      p.render(ctx, ox, oy);
      if (this.webbed > 0) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, this.webbed / 0.5);
        ctx.drawImage(NT.ForestFoesArt.webbed(), Math.round(p.x - 16 + ox), Math.round(p.y - 37 + oy));
        ctx.restore();
      }
      if (this.acorn) ctx.drawImage(NT.ForestArt.acorn(), Math.round(this.acorn.x - 3 + ox), Math.round(this.acorn.y - 4 + oy));
      lv.renderFrontRows(ctx, camX, sx, sy);
      this.vfx.render(ctx, ox, oy, 'front');
      lv.renderOverlay(ctx, camX, sx, sy);
      this.gate.renderClimb(ctx, ox, oy);
      if (this.pillar > 0) NT.VFX.pillar(ctx, NT.Forest.START + ox, 0, F + oy, this.pillar, this.time, { width: 22, solid: true });
      for (const pr of this.projectiles) if (pr.renderGlow) pr.renderGlow(ctx, ox, oy);
      for (const e of this.foes) if (seen(e)) e.renderGlow(ctx, ox, oy);
      p.renderGlow(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'glow');
      for (const e of this.foes) {
        if (!seen(e)) continue;
        e.renderBar(ctx, ox, oy);
        e.renderBark(ctx, ox, oy);
      }
      p.renderMeter(ctx, ox, oy);
    }

    renderUI(ctx) {
      super.renderUI(ctx);
      if (!this.top()) this.gate.renderHeight(ctx);
    }

    /** On the gate, the climb has the keys (w, space, a, d: those keys themselves, and the arrows). */
    key(code) {
      if (!this.top() && !this.leaving && this.gate.key(code)) return;
      super.key(code);
    }

    /** The place's name, on something dark enough to read it against (it's all light and tree trunks back there). */
    renderTitle(ctx) {
      const t = this.title.time, a = Math.min(1, t / 0.9) * (t > 6.4 ? Math.max(0, 1 - (t - 6.4) / 1) : 1);
      for (let i = 0; i < 7; i++) {
        ctx.fillStyle = 'rgba(14, 38, 30, ' + (a * 0.07).toFixed(3) + ')';
        ctx.fillRect(0, 74 + i * 4, W, 92 - i * 8);
      }
      super.renderTitle(ctx);
    }

    /** Your shadow on the moss (the light's from up on the right: it lies a little to the left). */
    renderShadow(ctx, ox, oy) {
      const p = this.player, F = this.level.floor;
      const lying = p.rig.spec(p.anim, p.frameIndex()).tilt > 40;
      const k = Math.max(0.3, 1 - Math.max(0, F - p.y) / 90);
      const w = Math.round((lying ? 30 : 15) * k);
      const x = Math.round(p.x - (lying ? 18 : w / 2 + 2) + ox);
      ctx.fillStyle = NT.Transitions.ditherStyle(ctx, 0.4 * k + 0.15, '#12302c') || '#12302c';
      ctx.fillRect(x, F - 1 + oy, w, 2);
      ctx.fillRect(x + 1, F + 1 + oy, Math.max(1, w - 4), 1);
    }
  }

  ForestState.CAREFUL = CAREFUL;
  ForestState.CROUCHED = CROUCHED;
  ForestState.GAIT = GAIT;
  ForestState.spots = (x) => SPOTS.to(x);
  NT.ForestState = ForestState;
})(window.NT);
