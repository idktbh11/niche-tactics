/*
 * ArcaneState: after koa's blast, for a mage (NT.Hero.biome: the other classes land elsewhere).
 *
 *   the red        up through the red nebula, then three seconds of black (js/game/states/biome-state.js)
 *   the landing    the red column comes down out of a purple sky onto bare rock - the top of an island floating in
 *                  the arcane dimension (js/game/play/arcane.js) - and drops you there, flat on your back, in a
 *                  crater of your own making. A go at getting up that doesn't come off ("damn." / "ow."), one
 *                  that does, your staff, "where am i?" - and off you go
 *   exposed        a few steps on (Arcane.RADIATION_AT) your hands are fizzing. Radiation: mana, in the air, far
 *                  too much of it. The mana radiation meter (under your xp) creeps up as you go on. It stings (it
 *                  won't take you under half your health) - and it's getting worse
 *   the barrier    further on (Arcane.BARRIER_AT) it's too much: you put a barrier up round yourself, a bubble of
 *                  mana, and the meter drops to nothing. Then the music (Arcane Dimension, on a loop), the place's
 *                  name, and the game is yours again
 *   out there      the barrier's up the whole time from then on. It doesn't stop anything hitting you - it's for the
 *                  radiation - but every hit cracks it (more, the further in you are: Arcane.radAt) and the cracks
 *                  let it in: the meter goes up. Over 40% it leaks (a little of your health at a time, and your
 *                  health won't come back on its own); at 100% the barrier breaks, and the radiation gets you
 *                  properly, fast. Keep out of a fight a few seconds and it knits itself back together (that costs
 *                  mana). Or hold [interact] to make it again from scratch: 40 mana, and you have to stand still
 *                  while you do it (a hit spoils it). Knocked out, you come round with it made again
 *   things         turn up as you go (js/game/play/arcane-foes.js): one of each to start with, then any of them.
 *                  Mites go for the barrier itself (bubbleAt: where it is, if it's there to get at; gnaw: them eating
 *                  it), and a remade barrier throws them off. tellOnce: a tip, the first time something needs one
 *   the rattle     a long way in (Arcane.RATTLE_AT) the barrier starts to rattle, and you'd better hurry. From then on
 *                  it shakes, it wears through on its own (slowly; faster the further in you are), and it never quite
 *                  mends all the way. (To come: six minutes from there, if you aren't where you need to be by then,
 *                  it goes for good. There's nowhere to be yet - the dimension doesn't end - so there's no clock.)
 *
 * Your lines are in js/data/arcane-scene.js. story.arcane is set when you land, story.barrier once the barrier's up,
 * story.rattle after the rattle; a save continued starts where you landed, past where the barrier went up, or where
 * the rattle was (the barrier's always good as new, coming back). Hold [pause] to skip the cutscene parts. The
 * facility recall takes you back to the facility from here (and from there, back out here).
 */
(function (NT) {
  'use strict';

  const { Ease, rand, pick, clamp } = NT.Utils;
  const W = NT.Config.width, H = NT.Config.height;
  const AR = NT.Arcane;
  const EXPOSED = 54; // px a second, walking on before the barrier's up (looking at your hands)
  // the barrier, and the mana radiation meter: how far gone it is (0 good as new - 100 broken)
  const RAD = {
    leak: 40, // over this, the radiation gets in: your health goes, a little at a time (and won't come back on its own)
    leakEvery: 1.2, leakHit: 0.035, // ...every so often, up to this much of your health (at 100)
    burnEvery: 0.5, burnHit: 0.05, // broken: this much of your health, this often
    crack: 6, perDmg: 0.7, deep: 1, block: 0.35, // a hit: crack + perDmg x its damage, x (1 + deep x how far in you are); blocked, this much of that
    mendAfter: 3, mend: 9, mendMana: 0.5, // out of a fight this long, it knits itself back this much a second (costing this much mana a point)
    recast: 1.3, recastMana: 40, recastFrom: 25, // making it again: hold [interact] this long, for this much mana (from this far gone)
    creep: [0.25, 0.9], floor: [10, 36], // after the rattle: it wears through on its own (this much a second, just there - very far in) and never mends past this
    exposure: [18, 66], // before the barrier: how bad it is, from where you notice it to where you can't go on
  };
  // what turns up out there: one of each, then it's a lot like this over and over, in any order
  const FOES = NT.ArcaneFoes;
  const SPOTS = new NT.BiomeState.Spots({
    id: 'a', seed: 7341, from: AR.BARRIER_AT + 460, gap: [380, 640], types: FOES.TYPES, first: FOES.FIRST, lot: FOES.LOT, twos: FOES.TWOS,
    keep: [[AR.RATTLE_AT - 420, AR.RATTLE_AT + 420]], // (nothing in the way of the rattle)
  });
  const KO_LINES = ['you lie on the rock a while, fizzing gently. the barrier puts itself back together round you. mostly.', 'when you come round you\'re glowing faintly. that can\'t be good. the barrier\'s back up, at least.'];
  const CRACKS = 8; // how many cracks it can have (the meter at 100: all of them)
  const BUBBLE = 23; // how far out it is from the middle of you (px)

  // the purple at the edges of everything, when the radiation's getting to you
  let vignette = null;
  function paintVignette() {
    const b = new NT.PixelBuffer(W, H), c = NT.Color.toInt('#4a0c5e'), bayer = NT.PixelBuffer.bayer;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const d = Math.hypot((x - W / 2) / (W * 0.62), (y - H / 2) / (H * 0.66));
        if (bayer(x, y) < (d - 0.62) * 2.4) b.set(x, y, c);
      }
    }
    return b.toCanvas();
  }

  class ArcaneState extends NT.BiomeState {
    /** params: { slot, x (where to be, back from the facility), recalled (came by the recall) } */
    enter(params) {
      const g = this.game;
      this.scene = NT.ArcaneScene;
      this.slot = params.slot;
      this.hero = new NT.Hero(params.slot);
      this.gender = this.slot.gender;
      this.level = new AR(g);
      this.vfx = new NT.VFX(g);
      this.vfx.dustColor = AR.DUST;
      this.vfx.debrisColor = AR.DEBRIS;
      this.sounds = { step: 'rockStep', land: 'rockLand' }; // feet on bare rock
      this.time = 0;
      this.hitstop = 0;
      this.slow = 0;
      this.projectiles = [];
      this.floorArrows = [];
      this.timers = [];
      this.pickups = [];
      const st = this.hero.story;
      // where this picks up: the arrival, walking on (landed, no barrier yet), or out exploring
      this.phase = !st.arcane ? 'red' : st.barrier ? 'free' : 'exposed';
      const at = st.rattle ? AR.RATTLE_AT : AR.BARRIER_AT + 40;
      const x = this.phase === 'free' ? (params.x != null ? Math.max(params.x, AR.EDGE + 30) : at) : AR.START;
      this.foes = [];
      this.spots = SPOTS; // (where they turn up)
      this.kills = 0;
      this.lastCamX = null; // (which way the view's going: things turn up on that side)
      this.gait = null;
      // the barrier, and the radiation
      this.rad = 0; // the mana radiation meter (0-100): how far gone the barrier is (before it's up: how bad it is where you are)
      this.shown = 0; // (the meter, catching up with it)
      this.broken = false; // the barrier gone (at 100)
      this.bubble = st.barrier ? 1 : 0; // the barrier round you: 0 not there - 1 all the way out (it grows)
      this.cracks = this.makeCracks();
      this.quiver = 0; // shaken by a hit: px it shakes by (dying away)
      this.shudder = 0; // the rattle itself: seconds of hard shaking left
      this.crackFlash = 0;
      this.leakIn = RAD.leakEvery;
      this.burnIn = RAD.burnEvery;
      this.recasting = null; // holding [interact] to make it again: { t }
      this.conjuring = false; // (the staff's coming down: the barrier goes up when it does)
      this.mending = false;
      this.noticed = false; // the radiation: you've noticed it (and the meter's up)
      this.meterOn = st.barrier;
      this.rattleIn = rand(6, 12); // (after the rattle) when it next goes
      this.chimeIn = rand(8, 16); // the crystals, singing, somewhere
      this.player = new NT.Player(this, this.hero, x, this.level.floor);
      this.hud = new NT.HUD(this);
      this.camX = x - W / 2;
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
      this.told = new Set(); // (tips given this time: tellOnce)
      this.idleTime = 0;
      this.title = null;
      this.revealed = false; // the music and the name, once the barrier's up (once)
      this.nebula = null;
      this.pillar = 0; // the red column you're dropped out of (1 = just now)
      this.weapon = null; // thrown down onto the rock next to you when you land
      this.cues = [];
      this.cueLine = null;
      this.box = new NT.DialogueBox(g, {
        left: { name: this.slot.name, portrait: (face, talking) => NT.Portraits.player(this.slot, face, talking) },
      });
      this.redGlow = NT.Lighting.glow(46, '#ff3a2a', 5, 1.2);
      this.level.cratered = st.arcane;
      g.logo.visible = false;
      g.menu.locked = true;
      g.toasts.clear();
      g.camera.y = 0;
      g.cursor.set('none');
      g.audio.music.setDuck(1);
      g.audio.voice.preload(NT.ArcaneScene.files(this.gender));
      const p = this.player;
      p.control = false;
      p.state = 'scripted';
      p.facing = 1;
      if (this.phase === 'red') {
        p.rig.warm(['updraft', 'flail', 'sprawl', 'struggle', 'sitUp', 'standUp', 'reach', 'idle', 'walk', 'fizz']);
        g.audio.music.stop(0.3);
        g.audio.ambient(false);
        this.nebula = new NT.NebulaView();
        this.script = g.scripts.start(this.arrive());
      } else if (this.phase === 'exposed') {
        p.rig.warm(['idle', 'walk', 'fizz', 'conjure']);
        g.audio.music.stop(0.5);
        g.audio.ambient(true, 'arcane');
        this.script = g.scripts.start(this.resumeExposed());
      } else {
        p.rig.warm();
        g.audio.ambient(true, 'arcane');
        g.audio.music.playLoop(NT.Config.assets.arcaneMusic);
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
      this.startExposed();
    }

    /** The red blast: a column of it, down out of the purple onto the rock, and you dropped out of it. */
    *land() {
      const g = this.game, p = this.player, v = this.vfx, lv = this.level, FL = lv.floor;
      this.phase = 'landing';
      this.hero.story.arcane = true;
      this.save();
      lv.cratered = true;
      lv.smoke = 9;
      g.fade = 0;
      g.audio.play('arcaneBlast');
      g.audio.ambient(true, 'arcane');
      this.pillar = 1;
      v.flash('#ff3a2a', 0.8, 0.55);
      v.flash('#ffffff', 0.75, 0.2);
      g.camera.shake(0.8);
      p.body.x = AR.START;
      p.body.y = FL - 46;
      p.body.vx = 0;
      p.body.vy = 280;
      p.setAnim('flail', true);
      yield () => p.onGround;
      // flat on your back in the rock, bits of it going everywhere - and the air full of what it knocked loose
      p.setAnim('sprawl', true);
      v.quake(p.x, FL, { r: 58, color: '#ac88fc' });
      v.dust(p.x, FL, 22, { spread: 28, up: 34 });
      v.ring(p.x, FL - 8, 4, 50, 3, 0.4, '#ff6a4a');
      for (let i = 0; i < 32; i++) v.particles.spawn({ x: p.x + rand(-14, 14), y: FL - rand(0, 6), vx: rand(-190, 190), vy: -rand(90, 300), ay: 540, drag: 0.4, life: rand(0.9, 1.7), colors: AR.DEBRIS, size: pick([1, 1, 2, 2]), floor: FL - 1, bounce: 0.15, layer: 1 });
      for (let i = 0; i < 16; i++) v.particles.spawn({ x: p.x + rand(-20, 20), y: FL - rand(2, 24), vx: rand(-70, 70), vy: -rand(20, 130), ay: 220, drag: 1.2, life: rand(0.4, 1), colors: ['#ffffff', '#ffb488', '#ff5a3a', '#c8281e'], size: 1, layer: 1 });
      for (let i = 0; i < 26; i++) v.particles.spawn({ x: p.x + rand(-60, 60), y: FL - rand(0, 40), vx: rand(-20, 20), vy: -rand(8, 30), drag: 0.3, life: rand(2, 4), colors: pick([['#ffffff', '#d8c4ff', '#ac88fc'], ['#c4f6ff', '#78dcf2'], ['#ffc0ea', '#f07ad0']]), size: 1, wobble: 4, wobbleSpeed: rand(0.8, 1.8), layer: 1 });
      g.camera.shake(0.6);
      // your staff comes down next to you
      const w = this.hero.item('weapon');
      if (this.hero.armed && w && w.visual) {
        this.weapon = { canvas: NT.FacilityArt.floorWeapon(w.visual), x: p.x + 2, y: FL - 22, vx: 21, vy: -150, rest: false, bounced: 0 };
      }
      yield 1.7;
    }

    /** Getting up: a go that doesn't come off, one that does, the staff, and where is this? */
    *getUp() {
      const g = this.game, p = this.player, v = this.vfx, F = this.level.floor;
      const struggle = p.rig.anim('struggle');
      p.setAnim('struggle', true);
      yield () => p.animTick >= 24;
      g.audio.play('rockScrape');
      yield () => p.animTick >= struggle.marks.down;
      g.audio.play('rockThud');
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
      g.audio.play('rockScrape');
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

    /** One of your lines, looking round and back where it says so (its look and front cues). */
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

    /** Landed, no barrier yet (continuing a save): standing where you landed. */
    *resumeExposed() {
      const g = this.game;
      this.player.setAnim('idle', true);
      g.fadeColor = '#000000';
      g.fade = 1;
      yield 0.4;
      g.tweens.to(g, { fade: 0 }, 0.9, { ease: Ease.inOutQuad });
      yield 0.6;
      this.startExposed();
    }

    /** The barrier up and free to go (continuing a save, or back from the facility by the recall). */
    *resumeFree(recalled) {
      const g = this.game, p = this.player, v = this.vfx;
      p.setAnim('idle', true);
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

    // --- no barrier yet ---------------------------------------------------------------------------

    /** On you go, then (no running: you're still getting your bearings). */
    startExposed() {
      const p = this.player;
      this.phase = 'exposed';
      this.cutscene = false;
      p.slowWalk = { speed: EXPOSED, idle: this.noticed ? 'fizz' : 'idle', walk: 'walk' };
      p.control = true;
      p.toFree();
      this.idleTime = 0;
      p.rig.warm(['fizz', 'conjure']);
    }

    /** A few steps on: your hands are fizzing. (Radiation? From where?) */
    *noticeScene() {
      const g = this.game, p = this.player, v = this.vfx;
      this.phase = 'notice';
      this.cutscene = true;
      this.tip = null;
      p.control = false;
      p.body.vx = 0;
      p.state = 'scripted';
      p.facing = 1;
      p.setAnim('idle', true);
      this.noticed = true; // (and the fizzing starts)
      g.audio.play('radFizz');
      yield 0.7;
      p.setAnim('fizz', true);
      g.audio.play('radTick');
      v.label(p.x, p.y - 48, '?', '#ffe27a', true);
      yield 0.6;
      // the meter (and the rest of it, while it's at it)
      this.showMeter();
      const at = this.scene.line('radiation', this.gender).at;
      yield* this.say('radiation', { cues: [[at.round, () => this.lookRound()]] });
      yield 0.3;
      this.startExposed();
    }

    /** The mana radiation meter, under your xp (and the HUD it's on, if it isn't there yet). */
    showMeter() {
      this.meterOn = true;
      if (this.hud.show >= 1) return;
      this.hud.refreshPortrait();
      this.game.tweens.to(this.hud, { show: 1 }, 0.5, { ease: Ease.outBack });
    }

    /** Round behind you (where's it coming from?), and back. */
    lookRound() {
      const p = this.player;
      p.facing = -1;
      this.later(0.8, () => (p.facing = 1));
    }

    /** Far enough: it's getting bad. A barrier, then. */
    *barrierScene() {
      const p = this.player;
      this.phase = 'barrier';
      this.cutscene = true;
      this.tip = null;
      p.control = false;
      p.body.vx = 0;
      p.state = 'scripted';
      p.slowWalk = null;
      p.facing = 1;
      p.setAnim('fizz', true);
      yield 0.5;
      yield* this.say('worse', { hold: 0.3 });
      const conjure = p.rig.anim('conjure');
      if (this.gender !== 'female') {
        // he puts it up, and then hopes
        this.startConjure();
        yield () => p.animTick >= conjure.ticks;
        p.setAnim('idle', true);
        yield 0.2;
        yield* this.say('barrier', { hold: 0.4 });
      } else {
        // she wonders out loud, and puts it up as she gets to the end of it
        let started = false;
        const go = () => {
          if (started) return;
          started = true;
          this.startConjure();
        };
        yield* this.say('barrier', { hold: 0.2, cues: [[this.scene.line('barrier', this.gender).at.cast, go]] });
        go();
        yield () => p.anim !== 'conjure' || p.animTick >= conjure.ticks;
        p.setAnim('idle', true);
        yield 0.3;
      }
      this.reveal();
    }

    /** The staff up over your head, gathering it... (the barrier goes up when it comes down: updateConjure) */
    startConjure() {
      this.player.setAnim('conjure', true);
      this.game.audio.play('barrierGather');
      this.conjuring = true;
    }

    updateConjure() {
      const p = this.player, v = this.vfx;
      if (!this.conjuring) return;
      if (p.anim !== 'conjure') {
        this.conjuring = false;
        return;
      }
      const form = p.rig.anim('conjure').marks.form;
      if (p.animTick < form) {
        // the air's mana, drawn in to the top of the staff
        if (Math.random() < 0.5) v.gather(p.x + p.facing * 2, p.y - 50, 1, ['#ffffff', '#d8c4ff', '#ac88fc'], 22);
        return;
      }
      this.conjuring = false;
      this.raiseBarrier();
    }

    /** The barrier, round you: a bubble of mana, and the radiation can't get at you (the meter right down). */
    raiseBarrier() {
      const g = this.game, p = this.player, v = this.vfx, st = this.hero.story;
      this.bubble = Math.max(this.bubble, 0.02);
      this.broken = false;
      this.rad = this.floorNow();
      this.cracks = this.makeCracks();
      this.meterOn = true;
      g.audio.play('barrierForm');
      g.camera.shake(0.15);
      v.ring(p.x, p.y - 18, 4, 34, 2, 0.35, '#e6d6ff');
      v.ring(p.x, p.y - 18, 2, 24, 1, 0.25, '#ffffff');
      v.flash('#b48cff', 0.25, 0.12);
      v.twinkle(p.x, p.y - 18, 18, ['#ffffff', '#d8c4ff', '#ac88fc'], 22);
      v.dust(p.x, p.y, 6, { spread: 12, up: 8 });
      if (!st.barrier) {
        st.barrier = true;
        this.save();
      }
    }

    /** The place: its music, its name - and the game's yours again. */
    reveal() {
      const g = this.game;
      if (this.revealed) return;
      this.revealed = true;
      g.audio.music.playLoop(NT.Config.assets.arcaneMusic);
      g.audio.play('areaReveal');
      this.title = { time: 0 };
      this.later(1.2, () => this.startFree());
    }

    startFree() {
      if (this.phase === 'free' && !this.cutscene) return;
      const g = this.game, p = this.player;
      this.phase = 'free';
      this.cutscene = false;
      this.meterOn = true;
      this.bubble = Math.max(this.bubble, 0.02);
      p.slowWalk = null;
      p.headTurn = 0;
      p.control = true;
      p.toFree();
      this.hud.refreshPortrait();
      if (this.hud.show < 1) g.tweens.to(this.hud, { show: 1 }, 0.5, { ease: Ease.outBack });
      this.warmQueue = Object.keys(p.rig.lib); // (the rest of your animations, a bit at a time)
    }

    // --- the rattle --------------------------------------------------------------------------------

    /** A long way in: the barrier starts to rattle. That's not good. You'd better hurry. */
    *rattleScene() {
      const g = this.game, p = this.player, v = this.vfx;
      this.phase = 'rattle';
      this.cutscene = true;
      this.tip = null;
      p.control = false;
      p.toFree();
      p.body.vx = 0;
      p.state = 'scripted';
      p.facing = 1;
      p.headTurn = 0;
      p.setAnim('idle', true);
      for (const e of this.foes) e.gone = true;
      yield 0.8;
      // the barrier: shaking, hard
      this.shudder = 1.8;
      g.audio.play('barrierRattle');
      g.camera.shake(0.2);
      v.twinkle(p.x, p.y - 18, 8, ['#ffffff', '#d8c4ff'], 22);
      yield 0.45;
      p.setAnim('startle', true);
      v.label(p.x, p.y - 52, '!', '#ff8a5a', true);
      yield 0.8;
      p.setAnim('idle', true);
      yield* this.sayLooking('rattle', { hold: 0.35 });
      this.endRattle();
    }

    endRattle() {
      const st = this.hero.story;
      this.shudder = 0;
      if (!st.rattle) {
        st.rattle = true;
        this.save();
      }
      this.player.facing = 1;
      this.startFree();
    }

    // --- skipping -------------------------------------------------------------------------------

    /** Hold [pause]: past the arrival to walking on, past noticing it, past the barrier going up, or past the rattle. */
    skip() {
      if (!this.cutscene || this.leaving) return;
      const g = this.game, p = this.player, lv = this.level;
      g.scripts.stop(this.script);
      g.audio.stop('nebula');
      g.audio.voice.stop();
      this.box.hide();
      this.cues = [];
      p.animRate = 1;
      p.headTurn = 0;
      p.legs = null;
      this.conjuring = false;
      if (this.phase === 'barrier') {
        if (!this.hero.story.barrier || this.bubble <= 0) this.raiseBarrier();
        this.bubble = 1;
        p.setAnim('idle', true);
        this.reveal();
        this.startFree();
        return;
      }
      if (this.phase === 'rattle') {
        this.endRattle();
        return;
      }
      if (this.phase === 'free') {
        this.startFree();
        return;
      }
      if (this.phase === 'notice') {
        this.showMeter();
        this.startExposed();
        return;
      }
      // the arrival: straight to standing where you landed
      this.nebula = null;
      if (!this.hero.story.arcane) {
        this.hero.story.arcane = true;
        this.save();
      }
      lv.cratered = true;
      lv.smoke = Math.max(lv.smoke, 4);
      g.audio.ambient(true, 'arcane');
      this.pillar = 0;
      this.weapon = null;
      p.body.x = AR.START + 4;
      p.body.y = lv.floor;
      p.body.vx = 0;
      p.body.vy = 0;
      p.facing = 1;
      p.setAnim('idle', true);
      this.camX = p.x - W / 2;
      g.tweens.kill(g);
      g.fadeColor = '#000000';
      g.fade = 1;
      g.tweens.to(g, { fade: 0 }, 0.5, { ease: Ease.outQuad });
      this.startExposed();
    }

    // --- the barrier, out there --------------------------------------------------------------------

    /** Where its cracks run, when it has them: each from somewhere round the edge, in, zigzagging (in fractions of how far out it is). */
    makeCracks() {
      const out = [];
      for (let i = 0; i < CRACKS; i++) {
        const a = (i / CRACKS) * Math.PI * 2 + rand(-0.3, 0.3), pts = [[Math.cos(a), Math.sin(a)]];
        let r = 1, ang = a;
        for (let k = 0; k < 3; k++) {
          r -= rand(0.16, 0.3);
          ang += rand(-0.5, 0.5);
          pts.push([Math.cos(ang) * r, Math.sin(ang) * r]);
        }
        out.push(pts);
      }
      return out;
    }

    /** How far it can mend: all the way, until the rattle; after that, never quite (worse, the further in). */
    floorNow() {
      if (!this.hero.story.rattle) return 0;
      const k = AR.radAt(this.player.x);
      return RAD.floor[0] + (RAD.floor[1] - RAD.floor[0]) * k;
    }

    /** Something hit you (Player.takeHit): a crack in the barrier (blocked, a smaller one). */
    onPlayerHit(hit, result) {
      if (result !== 'hurt' && result !== 'block') return;
      if (!this.hero.story.barrier || this.broken || this.phase === 'exposed') return;
      const k = AR.radAt(this.player.x);
      this.crack((RAD.crack + (hit.amount || 0) * RAD.perDmg) * (1 + RAD.deep * k) * (result === 'block' ? RAD.block : 1));
    }

    /**
     * n more of the barrier gone. how: 'hit' (a crack you can hear and see, and it spoils making it again), 'gnaw'
     * (something at it: it shakes), 'wear' (wearing through on its own).
     */
    crack(n, how = 'hit') {
      if (this.broken || !this.hero.story.barrier || n <= 0) return;
      const p = this.player, v = this.vfx;
      if (how === 'hit') this.cancelRecast();
      this.rad = Math.min(100, this.rad + n);
      if (how !== 'wear') this.quiver = Math.max(this.quiver, how === 'hit' ? 2.5 : 1);
      if (this.rad >= 100) {
        this.breakBarrier();
        return;
      }
      if (how !== 'hit') return;
      this.crackFlash = 0.2;
      this.game.audio.play('barrierCrack');
      const a = rand(0, Math.PI * 2);
      for (let i = 0; i < 4; i++) v.particles.spawn({ x: p.x + Math.cos(a) * BUBBLE, y: p.y - 18 + Math.sin(a) * BUBBLE, vx: rand(-50, 50), vy: -rand(20, 80), ay: 380, life: rand(0.3, 0.6), colors: ['#ffffff', '#e6d6ff', '#b48cff'], size: 1, layer: 1 });
    }

    /** Too much: the barrier goes. Shards of it everywhere, and the radiation gets you properly. */
    breakBarrier() {
      const g = this.game, p = this.player, v = this.vfx;
      this.broken = true;
      this.rad = 100;
      this.burnIn = 0.6;
      g.audio.play('barrierBreak');
      g.camera.shake(0.35);
      v.flash('#ff4ad0', 0.35, 0.15);
      v.ring(p.x, p.y - 18, BUBBLE, BUBBLE + 16, 2, 0.3, '#ffc0ea');
      for (let i = 0; i < 26; i++) {
        const a = rand(0, Math.PI * 2);
        v.particles.spawn({ x: p.x + Math.cos(a) * BUBBLE, y: p.y - 18 + Math.sin(a) * BUBBLE, vx: Math.cos(a) * rand(40, 140), vy: Math.sin(a) * rand(40, 140) - 40, ay: 420, drag: 0.6, life: rand(0.5, 1), colors: ['#ffffff', '#e6d6ff', '#b48cff', '#ff8ad8'], size: pick([1, 1, 2]), floor: this.level.floor, bounce: 0.2, layer: 1 });
      }
      v.label(p.x, p.y - 52, 'barrier broken!', '#ff8ad8', true);
    }

    /** It's back: made again (by hand, or coming round). The meter as low as it'll go. */
    mend(quiet = false) {
      const g = this.game, p = this.player, v = this.vfx;
      this.broken = false;
      this.bubble = quiet ? 1 : 0.02;
      this.rad = this.floorNow();
      this.cracks = this.makeCracks();
      this.burnIn = RAD.burnEvery;
      this.leakIn = RAD.leakEvery;
      if (quiet) return;
      g.audio.play('barrierForm');
      v.ring(p.x, p.y - 18, 4, 32, 2, 0.32, '#e6d6ff');
      v.twinkle(p.x, p.y - 18, 14, ['#ffffff', '#d8c4ff', '#ac88fc'], 20);
    }

    /** The radiation getting at you: a little of your health (purple, and fizzing). */
    burn(amount) {
      const p = this.player, v = this.vfx;
      if (p.state === 'ko' || amount <= 0) return;
      p.hp = Math.max(0, p.hp - amount);
      p.hurtFlash = 0.2;
      v.number(p.x, p.y - 40, amount, false).color = '#e08cff';
      for (let k = 0; k < 5; k++) v.particles.spawn({ x: p.x + rand(-6, 6), y: p.y - rand(4, 30), vx: rand(-10, 10), vy: -rand(20, 50), life: rand(0.4, 0.8), colors: ['#ffffff', '#e08cff', '#8a3ad0'], size: 1, layer: 1 });
      this.game.audio.play(this.broken ? 'radBurn' : 'radTick');
      if (p.hp <= 0) p.knockOut();
    }

    /** No health coming back on its own while the radiation's getting in. */
    regenBlocked() {
      return this.phase === 'exposed' || this.phase === 'notice' || this.broken || this.rad >= RAD.leak;
    }

    /** Before the barrier: how bad it is where you are (and it stings - but it won't take you under half your health). */
    updateExposure(dt) {
      const p = this.player, s = this.hero.stats();
      if (!this.noticed) return;
      const k = clamp((p.x - AR.RADIATION_AT) / (AR.BARRIER_AT - AR.RADIATION_AT), 0, 1);
      this.rad = RAD.exposure[0] + (RAD.exposure[1] - RAD.exposure[0]) * k;
      if (this.cutscene) return;
      this.leakIn -= dt;
      if (this.leakIn > 0) return;
      this.leakIn = 1.6;
      if (p.hp > s.maxHp * 0.5) this.burn(1);
    }

    /** Out there: wearing through (after the rattle), mending, leaking, broken - and made again, if you hold [interact]. */
    updateBarrier(dt) {
      const p = this.player, st = this.hero.story, s = this.hero.stats();
      this.quiver = Math.max(0, this.quiver - dt * 6);
      this.crackFlash = Math.max(0, this.crackFlash - dt);
      this.shudder = Math.max(0, this.shudder - dt);
      if (this.bubble > 0 && this.bubble < 1) this.bubble = Math.min(1, this.bubble + dt / 0.35);
      if (this.phase === 'exposed' || this.phase === 'notice') {
        this.updateExposure(dt);
        return;
      }
      this.mending = false;
      if (!st.barrier || p.state === 'ko' || (this.phase !== 'free' && this.phase !== 'rattle')) return;
      const k = AR.radAt(p.x), floor = this.floorNow();
      // after the rattle it wears through on its own (and now and then it rattles again)
      if (st.rattle && !this.broken && !this.cutscene) {
        this.crack((RAD.creep[0] + (RAD.creep[1] - RAD.creep[0]) * k) * dt, 'wear');
        this.rattleIn -= dt;
        if (this.rattleIn <= 0) {
          this.rattleIn = rand(7, 14) * (1 - k * 0.5);
          this.shudder = Math.max(this.shudder, 0.5);
          this.game.audio.play('barrierRattle', { soft: true });
        }
      }
      // out of a fight a while, it knits itself back together (for mana)
      if (!this.broken && !this.recasting && this.rad > floor && p.mana > 0 && p.combatTime > RAD.mendAfter && !this.inCombat()) {
        const d = Math.min(this.rad - floor, RAD.mend * dt, p.mana / RAD.mendMana);
        this.rad -= d;
        p.mana = Math.max(0, p.mana - d * RAD.mendMana);
        this.mending = d > 0;
      }
      // what gets through
      if (this.broken) {
        this.burnIn -= dt;
        if (this.burnIn <= 0) {
          this.burnIn = RAD.burnEvery;
          this.burn(Math.max(1, Math.round(s.maxHp * RAD.burnHit)));
        }
      } else if (this.rad >= RAD.leak) {
        this.leakIn -= dt;
        if (this.leakIn <= 0) {
          this.leakIn = RAD.leakEvery;
          this.burn(Math.max(1, Math.round(s.maxHp * RAD.leakHit * ((this.rad - RAD.leak) / (100 - RAD.leak)))));
        }
      } else {
        this.leakIn = RAD.leakEvery;
      }
      this.updateRecast(dt);
    }

    /** Holding [interact]: standing still, the staff planted, making it again (a hit spoils it). */
    updateRecast(dt) {
      const g = this.game, p = this.player, v = this.vfx, R = this.recasting;
      const held = g.input.isDown('interact');
      if (R) {
        if (!held || p.state !== 'scripted' || p.anim !== 'recast') {
          this.cancelRecast();
          return;
        }
        R.t += dt;
        if (Math.random() < 0.6) v.gather(p.x + p.facing * 5, p.y - 34, 1, ['#ffffff', '#d8c4ff', '#ac88fc'], 26);
        if (R.t >= RAD.recast) this.finishRecast();
        return;
      }
      if (!held || !p.control || this.cutscene || this.recalling || !p.onGround || (p.state !== 'idle' && p.state !== 'run')) return;
      if (!this.broken && this.rad < RAD.recastFrom) return;
      if (p.mana < RAD.recastMana) {
        if (g.input.wasPressed('interact')) g.audio.play('error');
        return;
      }
      this.recasting = { t: 0 };
      p.body.vx = 0;
      p.setState('scripted');
      p.setAnim('recast', true);
      g.audio.play('barrierGather', { group: 'gather' });
    }

    cancelRecast() {
      const p = this.player;
      if (!this.recasting) return;
      this.recasting = null;
      this.game.audio.stop('gather');
      if (p.state === 'scripted' && p.anim === 'recast' && p.control) p.toFree();
    }

    finishRecast() {
      const p = this.player;
      this.recasting = null;
      p.mana = Math.max(0, p.mana - RAD.recastMana);
      p.manaWait = 0.6;
      this.mend();
      for (const e of this.foes) if (e.thrownOff) e.thrownOff(); // (anything on it)
      p.toFree();
    }

    /** Something gnawing at the barrier (mana mites): this much of it a second (quietly; and more, the further in). */
    gnaw(n, dt) {
      this.crack(n * dt * (1 + RAD.deep * AR.radAt(this.player.x)), 'gnaw');
    }

    /** Where the barrier is (a circle round your middle), if it's there to get at: { x, y, r }, or null. */
    bubbleAt() {
      const p = this.player;
      if (!this.hero.story.barrier || this.broken || this.bubble < 0.6 || p.state === 'ko' || this.phase === 'exposed' || this.phase === 'notice') return null;
      return { x: p.x, y: p.y - 18, r: BUBBLE };
    }

    /** A tip, the first time it's any use (each time you're out here). */
    tellOnce(key, text) {
      if (this.told.has(key)) return;
      this.told.add(key);
      this.game.toasts.show(text, { duration: 4 });
    }

    // --- the world ------------------------------------------------------------------------------

    /** Everything you can hit. */
    targets() {
      return this.foes.filter((e) => !e.dead && !e.gone && !e.hidden);
    }

    /** Something close by after you: no passive regen (and the barrier doesn't mend). */
    inCombat() {
      const p = this.player;
      for (const e of this.foes) if (!e.dead && !e.gone && e.alerted && Math.abs(e.x - p.x) <= 320) return true;
      return false;
    }

    interactables() {
      return [];
    }

    /** What [interact] would do (at the bottom of the screen): make the barrier again, when it needs it. */
    promptText() {
      if (this.recasting) return 'making the barrier again...';
      if (!this.hero.story.barrier || this.phase !== 'free') return null;
      if (!this.broken && this.rad < 60) return null;
      if (this.player.mana < RAD.recastMana) return 'remaking the barrier takes ' + RAD.recastMana + ' mana';
      return 'hold [' + NT.Keybinds.label(this.game.keybinds.get('interact')[0]) + '] to remake the barrier';
    }

    /** Down on the rock: you come round where you fell, the barrier made again, and whatever it was has gone. */
    onKnockOut() {
      const g = this.game, p = this.player, self = this;
      this.cancelRecast();
      g.toasts.show(pick(KO_LINES), { duration: 3.5 });
      g.scripts.start((function* () {
        yield 1.1;
        g.fadeColor = '#000000';
        const out = g.tweens.to(g, { fade: 1 }, 0.5, { ease: Ease.inQuad });
        yield () => out.done;
        self.clearOut();
        self.camX = p.x - W / 2;
        self.mend(true);
        yield 0.5;
        g.tweens.to(g, { fade: 0 }, 0.7, { ease: Ease.outQuad });
      })());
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
      this.level.deep = this.hero.story.barrier ? AR.radAt(p.x) : 0;
      g.audio.wind(this.level.deep); // (and the hum with it)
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
        this.updateFoes(sdt);
        this.updateBarrier(sdt);
      }
      this.updateConjure();
      this.updateWeapon(sdt);
      this.updateFizz(sdt);
      this.pillar = Math.max(0, this.pillar - dt / 0.9);
      this.shown += (this.rad - this.shown) * Math.min(1, dt * (this.rad > this.shown ? 10 : 4));
      this.box.update(dt);
      this.updateCues();
      this.updateStory(dt);
      this.updateCamera(dt);
      this.hud.prompt = !this.cutscene && (p.control || this.recasting) ? this.promptText() : null;
      this.hud.update(dt);
      if (this.title) {
        this.title.time += dt;
        if (this.title.time > 7.4) this.title = null;
      }
      // (the rest of your animations drawn ahead of time, one a frame)
      if (!this.cutscene && this.warmQueue && this.warmQueue.length) p.rig.warm([this.warmQueue.shift()]);
      this.saveTimer -= dt;
      if (this.saveTimer <= 0) {
        this.saveTimer = 30;
        if (this.hero.story.arcane) this.save();
      }
    }

    /** What the walk does: noticing it, the barrier, what to press; out there, the rattle. And the crystals, singing. */
    updateStory(dt) {
      const g = this.game, p = this.player;
      if (this.phase === 'free' || this.phase === 'exposed') {
        this.chimeIn -= dt;
        if (this.chimeIn <= 0) {
          this.chimeIn = rand(14, 30);
          g.audio.play('crystalSing');
        }
      }
      if (this.phase !== 'exposed' && this.phase !== 'free') return;
      if (!p.control || this.recalling || this.cutscene) return;
      if (this.phase === 'free') {
        // a long way in (not in the middle of a fight)
        if (!this.hero.story.rattle && p.x >= AR.RATTLE_AT && p.onGround && (p.state === 'idle' || p.state === 'run') && !this.inCombat()) this.script = g.scripts.start(this.rattleScene());
        return;
      }
      if (!this.noticed && p.x >= AR.RADIATION_AT) {
        this.script = g.scripts.start(this.noticeScene());
        return;
      }
      if (this.noticed && p.x >= AR.BARRIER_AT) {
        this.script = g.scripts.start(this.barrierScene());
        return;
      }
      // standing about: how to get going
      if (Math.abs(p.body.vx) < 1) this.idleTime += dt;
      else this.idleTime = 0;
      this.tip = this.idleTime > 2.5 ? 'hold [' + NT.Keybinds.label(g.keybinds.get('moveRight')[0]) + '] to walk' : null;
    }

    /** The radiation getting at you, where you can see it: your hands fizzing, sparks coming off you. */
    updateFizz(dt) {
      const p = this.player, v = this.vfx;
      if (p.state === 'ko' || this.phase === 'red' || this.phase === 'black') return;
      const exposed = (this.phase === 'exposed' || this.phase === 'notice' || (this.phase === 'barrier' && this.bubble <= 0)) && this.noticed;
      const k = this.broken ? 1 : exposed ? 0.25 + (this.rad / 100) * 0.5 : this.rad >= RAD.leak ? ((this.rad - RAD.leak) / (100 - RAD.leak)) * 0.6 : 0;
      if (k <= 0 || Math.random() > dt * (4 + k * 26)) return;
      const hands = p.anim === 'fizz';
      v.particles.spawn({ x: p.x + (hands ? p.facing * 5 : rand(-7, 7)), y: p.y - (hands ? rand(28, 34) : rand(6, 34)), vx: rand(-12, 12), vy: -rand(14, 40), drag: 0.8, life: rand(0.3, 0.7), colors: pick([['#ffffff', '#e08cff'], ['#ffc0ea', '#f07ad0'], ['#c4f6ff', '#78dcf2']]), size: 1, layer: 1 });
    }

    updateCamera(dt) {
      if (this.phase === 'red' || this.phase === 'black') return;
      const p = this.player;
      const look = p.control && !p.slowWalk ? p.facing * 36 : 0;
      this.camX += (p.x - W / 2 + look - this.camX) * Math.min(1, dt * 4.5);
    }

    // --- drawing --------------------------------------------------------------------------------

    renderWorld(ctx) {
      if (this.phase === 'black') return;
      if (this.phase === 'red') {
        this.renderRed(ctx);
        return;
      }
      const cam = this.game.camera, p = this.player, lv = this.level, F = lv.floor;
      const camX = Math.round(this.camX), sx = Math.round(cam.shakeX), sy = Math.round(cam.shakeY);
      const ox = -camX + sx, oy = sy;
      const seen = (e) => e.x + ox > -90 && e.x + ox < W + 90;
      lv.renderBack(ctx, camX, sx, sy);
      if (this.weapon) ctx.drawImage(this.weapon.canvas, Math.round(this.weapon.x - 14 + ox), Math.round(this.weapon.y - 9 + oy));
      this.renderShadow(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'back');
      for (const e of this.foes) if (seen(e)) e.render(ctx, ox, oy);
      for (const pr of this.projectiles) pr.render(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'trail');
      p.render(ctx, ox, oy);
      lv.renderFrontRows(ctx, camX, sx, sy);
      this.vfx.render(ctx, ox, oy, 'front');
      lv.renderOverlay(ctx, camX, sx, sy);
      if (this.pillar > 0) NT.VFX.pillar(ctx, AR.START + ox, 0, F + oy, this.pillar, this.time, { width: 22, solid: true });
      for (const pr of this.projectiles) if (pr.renderGlow) pr.renderGlow(ctx, ox, oy);
      for (const e of this.foes) if (seen(e)) e.renderGlow(ctx, ox, oy);
      p.renderGlow(ctx, ox, oy);
      this.renderBarrier(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'glow');
      for (const e of this.foes) {
        if (!seen(e)) continue;
        e.renderBar(ctx, ox, oy);
        e.renderBark(ctx, ox, oy);
      }
      p.renderMeter(ctx, ox, oy);
      this.renderVignette(ctx);
    }

    /**
     * The barrier: a bubble of mana round you - a faint skin, a rim, a glint going round it - cracked as far as it's
     * gone (flashing when it cracks), shaking when it's hit (and, after the rattle, all the time). Gone, it isn't.
     */
    renderBarrier(ctx, ox, oy) {
      const p = this.player;
      if (this.bubble <= 0 || this.broken || p.state === 'ko') return;
      const grow = Ease.outBack(Math.min(1, this.bubble));
      const k = this.hero.story.rattle ? AR.radAt(p.x) : 0;
      const shake = this.quiver + (this.shudder > 0 ? 2 : 0) + (this.hero.story.rattle ? (0.35 + 0.65 * k) * (Math.sin(this.time * 31) > 0.2 ? 1 : 0) : 0);
      const jx = shake >= 0.5 ? Math.round(rand(-shake, shake)) : 0, jy = shake >= 1 ? Math.round(rand(-shake, shake) * 0.5) : 0;
      const cx = Math.round(p.x + ox) + jx, cy = Math.round(p.y + oy - 18) + jy, r = Math.max(2, Math.round(BUBBLE * grow));
      const worn = this.rad / 100;
      // the skin of it (thinner, the more it's gone), the rim, and the glint going round
      ctx.fillStyle = NT.Transitions.ditherStyle(ctx, 0.08 + (1 - worn) * 0.06 + this.crackFlash * 0.8, '#b48cff') || '#b48cff';
      NT.VFX.fillRing(ctx, cx, cy, r, r);
      ctx.fillStyle = NT.Transitions.ditherStyle(ctx, this.crackFlash > 0 ? 0.9 : 0.62 - worn * 0.22, this.crackFlash > 0 ? '#ffffff' : '#e6d6ff') || '#e6d6ff';
      NT.VFX.fillRing(ctx, cx, cy, r, 1);
      const a = this.time * 2.2;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(Math.round(cx + Math.cos(a) * r) - 1, Math.round(cy + Math.sin(a) * r), 2, 1);
      ctx.fillRect(Math.round(cx + Math.cos(a + 0.12) * r), Math.round(cy + Math.sin(a + 0.12) * r), 1, 1);
      if (grow < 0.9) return;
      // the cracks: as many of them as it's gone
      const n = Math.min(CRACKS, Math.ceil(worn * CRACKS - 0.15));
      ctx.fillStyle = this.crackFlash > 0 ? '#ffffff' : worn > 0.6 ? '#ffc0ea' : '#f2e8ff';
      for (let i = 0; i < n; i++) {
        const pts = this.cracks[i];
        for (let j = 1; j < pts.length; j++) {
          const x0 = cx + pts[j - 1][0] * r, y0 = cy + pts[j - 1][1] * r, x1 = cx + pts[j][0] * r, y1 = cy + pts[j][1] * r;
          const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
          for (let s = 0; s <= steps; s++) ctx.fillRect(Math.round(x0 + ((x1 - x0) * s) / steps), Math.round(y0 + ((y1 - y0) * s) / steps), 1, 1);
        }
      }
    }

    /** The radiation getting to you: purple closing in round the edges (pulsing - fast, when the barrier's gone). */
    renderVignette(ctx) {
      const heat = this.broken ? 1 : Math.max(0, (this.rad - 55) / 45) * 0.55;
      if (heat <= 0.02 || this.player.state === 'ko') return;
      if (!vignette) vignette = paintVignette();
      ctx.save();
      ctx.globalAlpha = Math.min(1, heat * (0.55 + 0.3 * Math.sin(this.time * (this.broken ? 9 : 3.5))));
      ctx.drawImage(vignette, 0, 0);
      ctx.restore();
    }

    /**
     * The mana radiation meter, under your xp (the HUD asks for it): a little bubble, the name of it, how far gone the
     * barrier is, and a bar - its colour going from safe to bad, a mark where it starts to leak. It says how tall it is.
     */
    renderHudExtra(ctx, x, y) {
      if (!this.meterOn) return 0;
      const font = NT.Fonts.small, K = NT.UITheme.COLORS, v = clamp(this.shown, 0, 100);
      const blink = Math.floor(this.time * 6) % 2 === 0;
      const col = this.broken ? (blink ? '#ff3a6a' : '#ffffff') : v >= 75 ? '#ff5a9a' : v >= RAD.leak ? '#f0c040' : '#6ae0c8';
      // the little bubble (cracked when it's getting bad; burst when it's gone)
      ctx.fillStyle = K.ink;
      ctx.fillRect(x, y, 9, 9);
      ctx.fillStyle = this.broken ? '#3a1030' : '#2a1a40';
      ctx.fillRect(x + 1, y + 1, 7, 7);
      ctx.fillStyle = this.broken ? (blink ? '#ff3a6a' : '#7a2a5a') : '#d8c4ff';
      ctx.fillRect(x + 3, y + 1, 3, 1);
      ctx.fillRect(x + 3, y + 7, 3, 1);
      ctx.fillRect(x + 1, y + 3, 1, 3);
      ctx.fillRect(x + 7, y + 3, 1, 3);
      ctx.fillRect(x + 2, y + 2, 1, 1);
      ctx.fillRect(x + 6, y + 2, 1, 1);
      ctx.fillRect(x + 2, y + 6, 1, 1);
      ctx.fillRect(x + 6, y + 6, 1, 1);
      if (!this.broken && v >= RAD.leak) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x + 4, y + 3, 1, 1);
        ctx.fillRect(x + 5, y + 4, 1, 1);
      }
      font.draw(ctx, 'mana radiation', x + 12, y + 1, { color: '#d6abff', outline: K.ink });
      const label = this.broken ? 'broken!' : Math.round(v) + '%';
      font.draw(ctx, label, x + 136, y + 1, { color: col, outline: K.ink, align: 'right' });
      // the bar: how far gone, a mark where it starts to leak (and, mending, its leading edge glowing)
      const shake = this.quiver > 1 || this.broken ? (blink ? 1 : 0) : 0;
      this.hud.bar(ctx, x + shake, y + 11, 136, 3, v / 100, col, this.broken ? '#ffffff' : '#ffffffaa');
      ctx.fillStyle = K.ink;
      ctx.fillRect(x + shake + Math.round((136 * RAD.leak) / 100), y + 11, 1, 3);
      if (this.mending && v > 1) {
        ctx.fillStyle = Math.floor(this.time * 6) % 2 ? '#c4f6ff' : '#78dcf2';
        ctx.fillRect(x + Math.round((136 * v) / 100) - 1, y + 11, 2, 3);
      }
      return 17;
    }

    /** The place's name, on something dark enough to read it against (the sky's bright, back there). */
    renderTitle(ctx) {
      const t = this.title.time, a = Math.min(1, t / 0.9) * (t > 6.4 ? Math.max(0, 1 - (t - 6.4) / 1) : 1);
      for (let i = 0; i < 7; i++) {
        ctx.fillStyle = 'rgba(22, 8, 40, ' + (a * 0.08).toFixed(3) + ')';
        ctx.fillRect(0, 74 + i * 4, W, 92 - i * 8);
      }
      super.renderTitle(ctx);
    }

    /** Your shadow on the rock (the light's from up on the right: it lies a little to the left). */
    renderShadow(ctx, ox, oy) {
      const p = this.player, F = this.level.floor;
      const lying = p.rig.spec(p.anim, p.frameIndex()).tilt > 40;
      const k = Math.max(0.3, 1 - Math.max(0, F - p.y) / 90);
      const w = Math.round((lying ? 30 : 15) * k);
      const x = Math.round(p.x - (lying ? 18 : w / 2 + 2) + ox);
      ctx.fillStyle = NT.Transitions.ditherStyle(ctx, 0.4 * k + 0.15, '#120a20') || '#120a20';
      ctx.fillRect(x, F - 1 + oy, w, 2);
      ctx.fillRect(x + 1, F + 1 + oy, Math.max(1, w - 4), 1);
    }
  }

  ArcaneState.RAD = RAD;
  ArcaneState.EXPOSED = EXPOSED;
  ArcaneState.spots = (x) => SPOTS.to(x);
  NT.ArcaneState = ArcaneState;
})(window.NT);
