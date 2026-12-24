/*
 * FrostState: after koa's blast, for a sword holder (NT.Hero.biome: the other classes land elsewhere).
 *
 *   the red       up through the red nebula, then three seconds of black (js/game/states/biome-state.js)
 *   the landing   the red column slams down into the snow of the glacial frostlands
 *                 (js/game/play/frost.js), in the middle of a blizzard - melting a crater right down to the
 *                 dirt, steaming - and drops you in it, flat on your back. A go at getting up that doesn't
 *                 come off ("damn." / "ow."), one that does, your weapon out of the snow, "where am i?" - and
 *                 then the cold gets in: a gust of it, an arm round yourself, and you say so
 *   the cold      shaking, teeth chattering, all you can do is shuffle along, slowly (behind you there's
 *                 only a wall of ice). A little way along (Frost.BLANKET_AT) this is no good: through your
 *                 pockets, and out comes a spare blanket (he says he's going to freeze to death first; she
 *                 remembers she has one as she says it). It goes round your shoulders. Then the music
 *                 (Glacial Frostlands, on a loop), the place's name, and the game is yours again - but in
 *                 the cold, wrapped up, you're still slow (not that slow: WRAPPED, about three quarters of
 *                 your pace).
 *   out there     things turn up as you go (js/game/play/frost-foes.js: snowmen that are only snowmen
 *                 until you get close, penguins, frost wolves, ice golems: one of each to start with, then
 *                 any of them) - until you're getting near the cave: nothing lives out there
 *   the blizzard  it's blowing already when you land, and the further in you go the worse it gets, all the
 *                 way (Frost.stormAt): you see less (it's all lost in the snow, and the view closes in round
 *                 you), you're slower (down to a walk braced against the wind: you can still fight), it's
 *                 louder - and more snowballs come rolling through on the wind. Block one (nothing), jump it,
 *                 smash it, or get rolled up in it: it cracks, and bursts, and that hurts.
 *   the cave      a long way in, a cave, the only way on: the wind comes back worse than ever, and past the
 *                 cave there's no getting through the white. In you go (js/game/play/frost-end.js: this.end) -
 *                 into the cave (js/game/states/cave-state.js). Walk back out of it and you're back out here,
 *                 coming out of its mouth.
 *   the coat      the winter coat from the goblins' camp in the cave: in it the snowstorm doesn't slow you at
 *                 all (no WRAPPED, no bracing against the wind - but the white past the cave still stops you),
 *                 and snow and ice don't hurt you (js/game/play/player.js).
 *   the way on    once vuka's told you it (story.vuka: the talk in the cell), the white past the cave lets you in:
 *                 no snowballs out there, nothing living - just the white closed right in round you, and you down
 *                 to a crawl in it (CRAWL); then the storm takes hold of you and shoves you back, and it's mash
 *                 [space] to shove on (js/game/play/frost-end.js: the push), the white coming down over everything
 *                 as you go - till it's all there is, and the black soul's there in it (js/game/play/frost-soul.js:
 *                 this.soul - its shots, its slow motion (timeScale), its impact frame, its red, its bars, all drawn
 *                 from here). Then gary's, as from the desert's.
 *
 * Your lines are in js/data/frost-scene.js. story.frost is set when you land, story.blanket when it goes
 * on, story.blizzard once you're a long way in (Frost.DEEP_AT), story.cave once you've seen the cave; a save
 * continued starts at the crater (no blanket yet), past where the blanket went on, that long way in, or a little
 * way short of the cave (in the cave, story.inCave: it starts in there). Hold [pause] to skip the cutscene parts. The facility recall takes you back to the
 * facility from here (and from there, back out here).
 */
(function (NT) {
  'use strict';

  const { Ease, clamp, lerp, rand, pick } = NT.Utils;
  const W = NT.Config.width, H = NT.Config.height;
  const SHIVER = 26; // px a second, shuffling along with the cold in you
  const WRAPPED = 0.74; // ...wrapped in the blanket: this much of your pace (still slow, but not that slow)
  const BRACE = 54; // px a second, walking into the blizzard at its worst
  const CRAWL = 20; // ...and on into the white past the cave (once you can), at the far side of it
  // snowballs on the wind: from how far past the blanket (px), and how long between them (s) [there, at the storm's worst]
  const BALLS = { from: 560, every: [[8, 12], [3.2, 5.4]] };
  const smooth = (x) => {
    const t = clamp(x, 0, 1);
    return t * t * (3 - 2 * t);
  };
  // what turns up out there: you meet one of each, then it's a lot like this over and over, in any order
  const FIRST = ['snowman', 'penguin', 'wolf', 'golem'];
  const LOT = ['snowman', 'snowman', 'penguin', 'wolf', 'golem'];
  // (from a way past the blanket, to a way short of the cave; wolves often come in twos, penguins now and then)
  const SPOTS = new NT.BiomeState.Spots({
    id: 'i', seed: 7340, from: NT.Frost.BLANKET_AT + 420, gap: [380, 640], first: FIRST, lot: LOT, twos: { wolf: 0.55, penguin: 0.35 }, types: NT.FrostFoes.TYPES,
    keep: [[NT.Frost.CAVE_AT - 600, Infinity]],
  });
  const STUCK = 0.8; // how far into the white past the cave (Frost.whiteAt) you can't get on into the wind at all
  const KO_LINES = ['the cold gets you. you lie there a while, going numb. the snow doesn\'t care.', 'face down in the snow. when you come round, whatever it was has wandered off.'];

  class FrostState extends NT.BiomeState {
    /** params: { slot, x (where to be, back from the facility), recalled (came by the recall), fromCave (walked back out of the cave) } */
    enter(params) {
      const g = this.game, F = NT.Frost;
      this.scene = NT.FrostScene;
      this.slot = params.slot;
      this.hero = new NT.Hero(params.slot);
      this.gender = this.slot.gender;
      this.level = new F(g);
      this.vfx = new NT.VFX(g);
      this.vfx.dustColor = F.DUST;
      this.vfx.debrisColor = F.DEBRIS;
      this.sounds = { step: 'snowStep', land: 'snowLand' }; // feet in snow
      this.time = 0;
      this.hitstop = 0;
      this.slow = 0;
      this.projectiles = [];
      this.floorArrows = [];
      this.timers = [];
      this.pickups = [];
      const st = this.hero.story;
      // where this picks up: the arrival, the cold walk (landed, no blanket yet), or out exploring
      this.phase = !st.frost ? 'red' : st.blanket ? 'free' : 'cold';
      const at = st.cave ? F.CAVE_AT - 110 : st.blizzard ? F.DEEP_AT : F.BLANKET_AT + 40;
      const x = this.phase === 'free' ? (params.fromCave ? F.CAVE_AT : params.x != null ? clamp(params.x, F.EDGE + 12, F.WALL_AT - 12) : at) : F.START;
      this.end = new NT.FrostEnd(this); // the far end: the cave
      this.ambKind = null; // which wind's blowing ('frost'; once the storm's got worse, the 'whiteout')
      this.foes = [];
      this.spots = SPOTS; // (where they turn up)
      this.balls = []; // snowballs rolling through on the wind
      this.kills = 0;
      this.lastCamX = null; // (which way the view's going: things turn up on that side)
      this.ballTimer = 2;
      this.speedScale = st.blanket ? WRAPPED : 1;
      this.windWalk = null; // walking in the blizzard: { speed, brace }
      this.snowballed = null; // the snowball you're rolled up in (you're not drawn: you're in it)
      this.soul = null; // the black soul, at the end of the way on past the cave (js/game/play/frost-soul.js)
      this.timeScale = 1; // (its slow motion: everything but the camera and the scripts)
      this.bars = 0; // (its black bars)
      this.zoomBuf = null; // (its close shots: the view drawn here, then the middle of it blown up)
      if (st.vuka) this.level.maxX = F.END_AT + 400; // (the way on: through the white, past where it used to stop you)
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
      this.idleTime = 0;
      this.chatterTimer = 1;
      this.breathTimer = 0.6;
      this.title = null;
      this.revealed = false; // the music and the name, after the blanket (once)
      this.nebula = null;
      this.pillar = 0; // the red column you're dropped out of (1 = just now)
      this.weapon = null; // thrown into the snow next to you when you land
      this.wrapScript = null; // (the blanket going round you: its own script, started partway through a line)
      this.wrapped = false;
      this.warmQueue = null;
      this.cues = [];
      this.cueLine = null;
      this.box = new NT.DialogueBox(g, {
        left: { name: this.slot.name, portrait: (face, talking) => NT.Portraits.player(this.slot, face, talking, { blanket: this.hero.story.blanket, coat: this.hero.coated }) },
      });
      this.redGlow = NT.Lighting.glow(46, '#ff3a2a', 5, 1.2);
      this.level.cratered = st.frost;
      g.logo.visible = false;
      g.menu.locked = true;
      g.toasts.clear();
      g.camera.y = 0;
      g.cursor.set('none');
      g.audio.voice.preload(NT.FrostScene.files(this.gender));
      const p = this.player;
      this.updateStorm(); // (the blizzard, where you are)
      p.control = false;
      p.state = 'scripted';
      p.facing = 1;
      if (this.phase === 'red') {
        p.rig.warm(['updraft', 'flail', 'sprawl', 'struggle', 'sitUp', 'standUp', 'reach', 'idle', 'coldUp', 'shiver', 'shiverWalk']);
        g.audio.music.stop(0.3);
        g.audio.ambient(false);
        this.nebula = new NT.NebulaView();
        this.script = g.scripts.start(this.arrive());
      } else if (this.phase === 'cold') {
        p.rig.warm(['shiver', 'shiverWalk', 'rummage', 'blanketOut', 'blanketHold', 'blanketWrap', 'snug', 'idle']);
        g.audio.music.stop(0.5);
        this.blow('frost');
        this.script = g.scripts.start(this.resumeCold());
      } else {
        p.rig.warm();
        this.blow(st.cave ? 'whiteout' : 'frost');
        g.audio.music.playLoop(NT.Config.assets.frostMusic);
        this.script = g.scripts.start(params.fromCave ? this.end.outOf() : this.resumeFree(!!params.recalled));
      }
    }

    exit() {
      if (this.wrapScript) this.game.scripts.stop(this.wrapScript);
      super.exit();
    }

    /** The wind out here: the blizzard ('frost'), or - once it's got worse - the 'whiteout'. */
    blow(kind) {
      this.ambKind = kind;
      this.game.audio.ambient(true, kind);
    }

    // --- the arrival -------------------------------------------------------------------------

    *arrive() {
      yield* this.upThroughTheRed();
      yield* this.land();
      yield* this.getUp();
      yield* this.coldGetsIn();
      this.startCold();
    }

    /** The red blast: a column of it slams down into the snow, melts a crater to the dirt, and drops you in it. */
    *land() {
      const g = this.game, p = this.player, v = this.vfx, lv = this.level, F = NT.Frost, FL = lv.floor;
      this.phase = 'landing';
      this.hero.story.frost = true;
      this.save();
      lv.cratered = true;
      lv.steam = 9;
      g.fade = 0;
      g.audio.play('frostBlast');
      this.blow('frost');
      this.pillar = 1;
      v.flash('#ff3a2a', 0.8, 0.55);
      v.flash('#ffffff', 0.75, 0.2);
      g.camera.shake(0.8);
      p.body.x = F.START;
      p.body.y = FL - 46;
      p.body.vx = 0;
      p.body.vy = 280;
      p.setAnim('flail', true);
      yield () => p.onGround;
      // flat on your back, snow everywhere, steam coming up off what's left of it
      p.setAnim('sprawl', true);
      v.quake(p.x, FL, { r: 58, color: '#ffffff' });
      v.dust(p.x, FL, 24, { spread: 28, up: 36 });
      v.ring(p.x, FL - 8, 4, 50, 3, 0.4, '#ff6a4a');
      for (let i = 0; i < 34; i++) v.particles.spawn({ x: p.x + rand(-14, 14), y: FL - rand(0, 6), vx: rand(-190, 190), vy: -rand(90, 300), ay: 540, drag: 0.4, life: rand(0.9, 1.7), colors: F.DEBRIS, size: pick([1, 1, 2, 2]), floor: FL - 1, bounce: 0.15, layer: 1 });
      for (let i = 0; i < 24; i++) v.particles.spawn({ x: p.x + rand(-26, 26), y: FL - rand(0, 10), vx: rand(-40, 40), vy: -rand(20, 70), drag: 0.8, life: rand(1, 2), colors: ['#ffffff', '#f4f8ff', '#dfe7f2'], size: 2, layer: 1 });
      for (let i = 0; i < 14; i++) v.particles.spawn({ x: p.x + rand(-20, 20), y: FL - rand(2, 24), vx: rand(-70, 70), vy: -rand(20, 130), ay: 220, drag: 1.2, life: rand(0.4, 1), colors: ['#ffffff', '#ffb488', '#ff5a3a', '#c8281e'], size: 1, layer: 1 });
      g.camera.shake(0.6);
      // your weapon comes down next to you
      const w = this.hero.item('weapon');
      if (this.hero.armed && w && w.visual) {
        this.weapon = { canvas: NT.FacilityArt.floorWeapon(w.visual), x: p.x + 2, y: FL - 22, vx: 21, vy: -150, rest: false, bounced: 0 };
      }
      yield 1.6;
    }

    /** Getting up: a go that doesn't come off, one that does, the weapon, and where is this? */
    *getUp() {
      const g = this.game, p = this.player, v = this.vfx, F = this.level.floor;
      const struggle = p.rig.anim('struggle');
      p.setAnim('struggle', true);
      yield () => p.animTick >= 24;
      g.audio.play('snowScrape');
      yield () => p.animTick >= struggle.marks.down;
      g.audio.play('snowThud');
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
      g.audio.play('snowScrape');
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
      yield 0.35;
    }

    /** ...and then the cold gets in: a gust of it, an arm round yourself, shaking, and you say so. */
    *coldGetsIn() {
      const g = this.game, p = this.player;
      this.coldGust();
      const up = p.rig.anim('coldUp');
      p.setAnim('coldUp', true);
      yield () => p.animTick >= up.ticks;
      p.setAnim('shiver', true);
      g.audio.play('chatter');
      yield 0.3;
      yield* this.say('cold', { hold: 0.35 });
    }

    /** An icy gust: snow blowing past in streaks, and your breath torn away. */
    coldGust() {
      const g = this.game, v = this.vfx;
      g.audio.play('coldGust');
      this.level.gust = 2.5;
      for (let i = 0; i < 50; i++) v.particles.spawn({ x: this.camX + W + rand(0, 100), y: rand(140, H), vx: -rand(260, 460), vy: rand(-20, 30), life: rand(1.2, 2), colors: ['#ffffff', '#e2ebf8', '#c2d2ec'], w: Math.round(rand(1, 4)), h: 1, layer: 1 });
      this.breathe(4);
    }

    /** Landed, no blanket yet (continuing a save): standing at the crater, shaking. */
    *resumeCold() {
      const g = this.game;
      this.player.setAnim('shiver', true);
      g.fadeColor = '#000000';
      g.fade = 1;
      yield 0.4;
      g.tweens.to(g, { fade: 0 }, 0.9, { ease: Ease.inOutQuad });
      yield 0.6;
      this.startCold();
    }

    /** Wrapped up and free to go (continuing a save, or back from the facility by the recall). */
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

    // --- the cold ------------------------------------------------------------------------------

    /** All you can do is shuffle along, slowly, an arm round yourself. */
    startCold() {
      const p = this.player;
      this.phase = 'cold';
      this.cutscene = false;
      p.slowWalk = { speed: SHIVER, idle: 'shiver', walk: 'shiverWalk' };
      p.control = true;
      p.toFree();
      this.idleTime = 0;
    }

    /** Far enough: at this rate you'll freeze. Through your pockets - and out comes a blanket. */
    *blanketScene() {
      const g = this.game, p = this.player, v = this.vfx;
      this.phase = 'blanket';
      this.cutscene = true;
      this.tip = null;
      p.control = false;
      p.body.vx = 0;
      p.state = 'scripted';
      p.facing = 1;
      p.setAnim('shiver', true);
      yield 0.45;
      // (she's going through her pockets by "don't i have..."; he says it first, then looks)
      let rummaging = false;
      const rummage = () => {
        if (rummaging) return;
        rummaging = true;
        p.setAnim('rummage', true);
        g.audio.play('blanketRummage');
      };
      const tooCold = this.scene.line('tooCold', this.gender);
      yield* this.say('tooCold', { hold: 0.3, cues: tooCold.at.rummage !== undefined ? [[tooCold.at.rummage, rummage]] : [] });
      if (!rummaging) {
        rummage();
        yield 1.1;
      } else {
        yield 0.4;
      }
      // there it is
      const out = p.rig.anim('blanketOut');
      p.setAnim('blanketOut', true);
      yield () => p.animTick >= out.marks.out;
      g.audio.play('blanketPop');
      const hand = p.at(6, -22);
      v.twinkle(hand.x, hand.y, 6, ['#ffffff', '#f2dc9a', '#c8423c'], 4);
      yield () => p.animTick >= out.ticks;
      p.setAnim('blanketHold', true);
      const thanks = this.scene.line('blanket', this.gender);
      if (thanks.at.wrap !== undefined) {
        // he holds it up and says it, and wraps it round him at "otherwise..."
        yield* this.say('blanket', { hold: 0.3, cues: [[thanks.at.wrap, () => this.startWrap()]] });
        this.startWrap();
        yield () => this.wrapped;
      } else {
        // she wraps it round her, and then says it, wrapped up in it
        this.startWrap();
        yield () => this.wrapped;
        yield* this.say('blanket', { hold: 0.3 });
      }
      yield 0.3;
      p.setAnim('idle', true);
      this.reveal();
    }

    startWrap() {
      if (this.wrapScript || this.wrapped) return;
      this.wrapScript = this.game.scripts.start(this.wrapBlanket());
    }

    /** Shaken out, swung up over your head and down round you ('on'), pulled tight ('snug'): warm. */
    *wrapBlanket() {
      const g = this.game, p = this.player;
      const a = p.rig.anim('blanketWrap');
      p.setAnim('blanketWrap', true);
      yield () => p.animTick >= 6;
      g.audio.play('blanketShake');
      yield () => p.animTick >= a.marks.on - 8;
      g.audio.play('blanketWrap');
      yield () => p.animTick >= a.marks.on - 1; // (scripts run before the player does: it's on by the frame it lands)
      this.putOnBlanket();
      yield () => p.animTick >= a.marks.snug;
      g.audio.play('blanketWarm');
      this.warmGlow();
      yield () => p.animTick >= a.ticks;
      p.setAnim('snug', true);
      this.wrapped = true;
      this.wrapScript = null;
    }

    putOnBlanket() {
      if (this.hero.story.blanket) return;
      const p = this.player, v = this.vfx;
      this.hero.story.blanket = true;
      p.refreshGear(); // (the rig redraws with it on)
      this.hud.refreshPortrait();
      this.save();
      const at = p.at(0, -26);
      for (let i = 0; i < 10; i++) v.particles.spawn({ x: at.x + rand(-8, 8), y: at.y + rand(-6, 10), vx: rand(-30, 30), vy: -rand(10, 50), ay: 200, life: rand(0.4, 0.8), colors: ['#ffffff', '#e2ebf8'], size: 1, layer: 1 }); // (the snow shaken off it)
    }

    /** Warm, at last: a few warm motes coming up off you. */
    warmGlow() {
      const p = this.player, v = this.vfx;
      for (let i = 0; i < 10; i++) v.particles.spawn({ x: p.x + rand(-8, 8), y: p.y - rand(10, 30), vx: rand(-6, 6), vy: -rand(14, 26), drag: 0.5, life: rand(0.8, 1.3), colors: ['#ffe8c0', '#ffc080', '#ff9a6a'], size: 1, layer: 1 });
    }

    /** Your breath, a little cloud of it in the cold. */
    breathe(n = 2) {
      const p = this.player, m = p.at(5, -33);
      for (let i = 0; i < n; i++) this.vfx.particles.spawn({ x: m.x + p.facing * rand(0, 3), y: m.y + rand(-1, 1), vx: p.facing * rand(6, 16) - 10, vy: -rand(4, 12), drag: 1.2, life: rand(0.6, 1.1), colors: ['#ffffff', '#eef3fa', '#dfe7f2'], size: pick([1, 2]), layer: 1 });
    }

    /** The place: its music, its name - and you can run again (as much as you can in this). */
    reveal() {
      const g = this.game;
      if (this.revealed) return;
      this.revealed = true;
      g.audio.music.playLoop(NT.Config.assets.frostMusic);
      g.audio.play('areaReveal');
      this.title = { time: 0 };
      this.later(1.2, () => this.startFree());
    }

    startFree() {
      if (this.phase === 'free' && !this.cutscene) return;
      const g = this.game, p = this.player;
      this.phase = 'free';
      this.cutscene = false;
      p.slowWalk = null;
      this.speedScale = WRAPPED;
      p.control = true;
      p.toFree();
      this.hud.refreshPortrait();
      g.tweens.to(this.hud, { show: 1 }, 0.5, { ease: Ease.outBack });
      this.warmQueue = Object.keys(p.rig.lib); // (the blanket changed how you look: redraw the rest a bit at a time)
    }

    // --- skipping -------------------------------------------------------------------------------

    /** (Not once you're going into the cave.) */
    skippable() {
      return super.skippable() && this.end.beat !== 'in' && this.end.beat !== 'out';
    }

    /** Hold [pause]: past the arrival to the cold walk, past the blanket to the end of it, past a beat at the cave - or the black soul (to gary's). */
    skip() {
      if (!this.cutscene || this.leaving) return;
      if (this.soul) {
        this.soul.skip();
        return;
      }
      if (this.end.beat) {
        this.end.skip();
        return;
      }
      const g = this.game, p = this.player, lv = this.level, F = NT.Frost;
      g.scripts.stop(this.script);
      if (this.wrapScript) g.scripts.stop(this.wrapScript);
      this.wrapScript = null;
      g.audio.stop('nebula');
      g.audio.voice.stop();
      this.box.hide();
      this.cues = [];
      p.animRate = 1;
      if (this.phase === 'blanket') {
        this.putOnBlanket();
        this.wrapped = true;
        p.setAnim('idle', true);
        this.reveal();
        this.startFree();
        return;
      }
      // the arrival: straight to standing in the crater, shaking
      this.nebula = null;
      if (!this.hero.story.frost) {
        this.hero.story.frost = true;
        this.save();
      }
      lv.cratered = true;
      lv.steam = Math.max(lv.steam, 4);
      this.blow('frost');
      this.pillar = 0;
      this.weapon = null;
      p.body.x = F.START + 4;
      p.body.y = lv.floor;
      p.body.vx = 0;
      p.body.vy = 0;
      p.facing = 1;
      p.setAnim('shiver', true);
      this.camX = p.x - W / 2;
      g.tweens.kill(g);
      g.fadeColor = '#000000';
      g.fade = 1;
      g.tweens.to(g, { fade: 0 }, 0.5, { ease: Ease.outQuad });
      this.startCold();
    }

    // --- the world ------------------------------------------------------------------------------

    /** Everything you can hit: whatever's out here, and the snowballs rolling through (not one you're in). */
    targets() {
      const out = [];
      for (const e of this.foes) if (!e.dead && !e.gone && !e.hidden) out.push(e);
      for (const b of this.balls) if (!b.gone && !b.trapped) out.push(b);
      return out;
    }

    /** Something close by after you (or you rolled up in a snowball): no passive regen. */
    inCombat() {
      if (this.snowballed) return true;
      const p = this.player;
      for (const e of this.foes) if (!e.dead && !e.gone && e.alerted && Math.abs(e.x - p.x) <= 320) return true;
      return false;
    }

    /** What's here to [interact] with: the cave's mouth (only while you're free to go to it: not rolled up in a snowball). */
    interactables() {
      const p = this.player;
      if (this.phase !== 'free' || !p.control || this.snowballed || this.recalling || p.state === 'ko') return [];
      return this.end.interactables([]);
    }

    /** Down in the snow: you come round where you fell, and whatever it was has gone. */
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

    /** Everything out here gone (it turns up again as you go on). */
    clearOut() {
      for (const e of this.foes) e.gone = true;
      this.foes = [];
      if (this.snowballed) this.snowballed.letGo();
      for (const b of this.balls) b.gone = true;
      this.balls = [];
      this.snowballed = null;
      this.projectiles = this.projectiles.filter((pr) => !pr.hostile);
      this.ballTimer = Math.max(this.ballTimer, 4);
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
      let sdt = dt * this.timeScale;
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
        this.collectArrows(sdt);
        this.updateFoes(sdt);
      }
      this.end.updatePush(dt);
      if (this.soul) this.soul.update(dt, sdt);
      this.updateStorm();
      this.updateWeapon(sdt);
      this.pillar = Math.max(0, this.pillar - dt / 0.9);
      this.box.update(dt);
      this.updateCues();
      this.updateStory(dt);
      this.updateBreath(dt);
      this.updateCamera(dt);
      this.hud.prompt = !this.cutscene && p.control ? this.promptText() : null;
      this.hud.update(dt);
      if (this.title) {
        this.title.time += dt;
        if (this.title.time > 7.4) this.title = null;
      }
      // (after the blanket: the rest of your animations redrawn with it on, one a frame)
      if (this.warmQueue && this.warmQueue.length && !this.cutscene) p.rig.warm([this.warmQueue.shift()]);
      this.saveTimer -= dt;
      if (this.saveTimer <= 0) {
        this.saveTimer = 30;
        if (this.hero.story.frost) this.save();
      }
    }

    /** What the walk does: the blanket, what to press, chattering teeth; out there, how to get out of a snowball, the cave. */
    updateStory(dt) {
      const g = this.game, p = this.player, F = NT.Frost;
      if (this.phase !== 'cold' && this.phase !== 'free') return;
      if (this.phase === 'free') this.tip = this.snowballed ? 'mash anything to break out!' : this.end.pushTip;
      if (!p.control || this.recalling) return;
      if (this.phase === 'free') {
        // a long way in: continuing starts from here
        if (!this.hero.story.blizzard && p.x >= F.DEEP_AT && p.onGround) {
          this.hero.story.blizzard = true;
          this.save();
        }
        if (!this.cutscene) this.end.check(); // (the cave)
        return;
      }
      // far enough
      if (p.x >= F.BLANKET_AT) {
        this.script = g.scripts.start(this.blanketScene());
        return;
      }
      // standing about: how to get going
      if (Math.abs(p.body.vx) < 1) this.idleTime += dt;
      else this.idleTime = 0;
      this.tip = this.idleTime > 2.5 ? 'hold [' + NT.Keybinds.label(g.keybinds.get('moveRight')[0]) + '] to walk' : null;
      this.chatterTimer -= dt;
      if (this.chatterTimer <= 0) {
        this.chatterTimer = rand(1.8, 3.4);
        g.audio.play('chatter');
      }
    }

    /** Your breath in the cold, every so often (not while you're flat on your back, or in a snowball). */
    updateBreath(dt) {
      const p = this.player;
      if (this.phase === 'red' || this.phase === 'black' || this.phase === 'landing' || this.snowballed || p.state === 'ko') return;
      this.breathTimer -= dt;
      if (this.breathTimer > 0) return;
      this.breathTimer = rand(1.4, 2.6);
      this.breathe(2);
    }

    // --- out there ---------------------------------------------------------------------------

    /** Everything out here: new things turning up ahead, and snowballs rolling through on the wind (not on the way on past the cave). */
    updateFoes(dt) {
      const p = this.player, FF = NT.FrostFoes, F = NT.Frost;
      super.updateFoes(dt);
      const onward = this.hero.story.vuka && p.x > F.CAVE_AT - 150;
      if (this.phase === 'free' && !this.leaving && p.x > F.BLANKET_AT + BALLS.from && !onward && !this.cutscene && p.state !== 'ko' && !this.snowballed) {
        this.ballTimer -= dt;
        if (this.ballTimer <= 0) {
          const [first, last] = BALLS.every, S = this.level.storm;
          this.ballTimer = rand(lerp(first[0], last[0], S), lerp(first[1], last[1], S));
          this.balls.push(new FF.RollingSnowball(this, this.camX + W + 40));
        }
      }
      let w = 0;
      for (const b of this.balls) if (b.update(dt)) this.balls[w++] = b;
      this.balls.length = w;
    }

    /**
     * The blizzard, by where you are (Frost.stormAt): the further in, the thicker and louder it is, and the slower you
     * go - in the end, down to a walk braced against it. Once you've seen the cave it's worse than ever (this.end), and
     * past the cave, in the white (Frost.whiteAt), you get slower and slower going on into it, until you can't - or,
     * once vuka's told you the way on, it's no wall: walk into it and it's all round you (the wall of it fading as the
     * view closes in round you), and you're down to a crawl (CRAWL).
     */
    updateStorm() {
      const g = this.game, F = NT.Frost, lv = this.level, end = this.end, x = this.player.x;
      const S = end.storm(F.stormAt(x)), white = F.whiteAt(x), open = !!this.hero.story.vuka;
      lv.storm = S;
      lv.white = white;
      lv.whiteK = (0.45 + 0.55 * end.worse) * (open ? 1 - white : 1);
      lv.close = open ? white : 0;
      lv.rolling = !(open && x > F.CAVE_AT - 150); // (on the way on, no snowballs at all: not even far off)
      lv.focus = end.cam ? end.cam.x + W / 2 : null; // (the camera's gone on ahead: you can see round there)
      // the wind: once it's got worse, the whiteout's (and worse the further into the white you are)
      const kind = end.worse >= 0.5 ? 'whiteout' : 'frost';
      if (this.ambKind && kind !== this.ambKind) this.blow(kind);
      g.audio.wind(this.soul ? 0.5 : kind === 'whiteout' ? white : S);
      // (in the winter coat, none of that: just the white past the cave, which stops you all the same)
      const coat = this.hero.coldProof;
      const top = this.hero.stats().moveSpeed * (coat ? 1 : WRAPPED), slow = coat ? 0 : smooth((S - 0.2) / 0.75), speed = lerp(top, BRACE, slow);
      const ahead = open ? lerp(speed, CRAWL, smooth(white)) : speed * (1 - smooth(white / STUCK));
      this.windWalk = this.phase === 'free' ? { speed, ahead, brace: slow > 0.5 || white > 0 } : null;
    }

    updateCamera(dt) {
      if (this.phase === 'red' || this.phase === 'black') return;
      if (this.soul && this.soul.cam !== null) {
        // (the black soul's scene has it: a shot)
        this.camX = this.soul.cam;
        return;
      }
      if (this.end.cam) {
        // (a beat has it: looking at the cave)
        this.camX = this.end.cam.x;
        return;
      }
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
      const S = this.soul;
      if (!S) {
        this.renderScene(ctx);
        return;
      }
      // the black soul's scene: the impact frame, the instant its beam comes down...
      if (S.impact) {
        S.renderImpact(ctx);
        return;
      }
      // ...a close shot: the view drawn as ever, then the middle of it blown up (2x: still crisp)...
      if (S.zoom.k > 1) {
        if (!this.zoomBuf) {
          this.zoomBuf = NT.Sprite.canvas(W, H);
          this.zoomBuf.getContext('2d').imageSmoothingEnabled = false;
        }
        const z = this.zoomBuf.getContext('2d'), k = S.zoom.k, w = W / k, h = H / k;
        z.fillStyle = '#000000';
        z.fillRect(0, 0, W, H);
        this.renderScene(z);
        const x0 = Math.round(clamp(S.zoom.x - w / 2, 0, W - w)), y0 = Math.round(clamp(S.zoom.y - h / 2, 0, H - h));
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(this.zoomBuf, x0, y0, w, h, 0, 0, W, H);
      } else {
        this.renderScene(ctx);
      }
      // ...and the roar: everything red
      if (S.redK > 0.01) S.renderRed(ctx);
    }

    /** Out here: the place, what's in it, you, and over it all the storm (and in it, at the end, the black soul). */
    renderScene(ctx) {
      const cam = this.game.camera, p = this.player, lv = this.level, F = lv.floor, S = this.soul;
      const camX = Math.round(this.camX), sx = Math.round(cam.shakeX), sy = Math.round(cam.shakeY);
      const ox = -camX + sx, oy = sy;
      const seen = (e) => e.x + ox > -80 && e.x + ox < W + 80;
      lv.renderBack(ctx, camX, sx, sy);
      if (this.weapon) ctx.drawImage(this.weapon.canvas, Math.round(this.weapon.x - 14 + ox), Math.round(this.weapon.y - 9 + oy));
      this.renderShadow(ctx, ox, oy);
      for (const a of this.floorArrows) a.render(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'back');
      for (const e of this.foes) {
        if (!seen(e)) continue;
        e.render(ctx, ox, oy);
        if (!e.hidden && !e.dead && e.y >= F) lv.drawFootSnow(ctx, e.x, e.hurtbox().w, ox, oy);
      }
      for (const pr of this.projectiles) pr.render(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'trail');
      if (this.end.alpha < 1) {
        // (going into the cave)
        ctx.save();
        ctx.globalAlpha = this.end.alpha;
        p.render(ctx, ox, oy);
        ctx.restore();
      } else if (!this.snowballed) {
        p.render(ctx, ox, oy);
        if (p.y >= F && p.state !== 'dash' && !this.lying()) lv.drawFootSnow(ctx, p.x, 12, ox, oy);
      }
      for (const b of this.balls) b.render(ctx, ox, oy);
      lv.renderFrontRows(ctx, camX, sx, sy);
      this.vfx.render(ctx, ox, oy, 'front');
      lv.renderOverlay(ctx, camX, sx, sy, S ? { under: (c) => S.renderBody(c, ox, oy), over: (c) => S.renderGlow(c, ox, oy) } : null);
      if (this.pillar > 0) NT.VFX.pillar(ctx, NT.Frost.START + ox, 0, F + oy, this.pillar, this.time, { width: 22, solid: true });
      for (const pr of this.projectiles) if (pr.renderGlow) pr.renderGlow(ctx, ox, oy);
      for (const e of this.foes) if (seen(e)) e.renderGlow(ctx, ox, oy);
      if (!this.snowballed && this.end.alpha >= 1) p.renderGlow(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'glow');
      for (const e of this.foes) {
        if (!seen(e)) continue;
        e.renderBar(ctx, ox, oy);
        e.renderBark(ctx, ox, oy);
      }
      p.renderMeter(ctx, ox, oy);
    }

    // --- input ----------------------------------------------------------------------------------

    key(code) {
      const kb = this.game.keybinds;
      if (!this.top() && !this.leaving) {
        // (the black soul's scene runs on its own: hold [pause] to skip it)
        if (this.soul) {
          this.skipHint = 3;
          return;
        }
        // the storm shoving you back: [space], to shove on
        if (this.end.push && (code === 'Space' || kb.matches('jump', code))) {
          this.end.heave();
          return;
        }
      }
      super.key(code);
    }

    pointerDown(x, y) {
      if (this.soul && !this.top()) return;
      super.pointerDown(x, y);
    }

    /** Flat out in the snow (not standing in it). */
    lying() {
      const p = this.player;
      return p.rig.spec(p.anim, p.frameIndex()).tilt > 40;
    }

    /** Your shadow on the snow (the light's flat under all this cloud: it's right under you, and blue). */
    renderShadow(ctx, ox, oy) {
      const p = this.player, F = this.level.floor;
      if (this.snowballed || this.end.alpha < 1) return; // (in a snowball; going into the cave)
      const lying = this.lying();
      const k = Math.max(0.3, 1 - Math.max(0, F - p.y) / 90);
      const w = Math.round((lying ? 30 : 14) * k);
      const x = Math.round(p.x - (lying ? 18 : w / 2) + ox);
      ctx.fillStyle = NT.Transitions.ditherStyle(ctx, 0.4 * k + 0.1, '#5a6c96') || '#5a6c96';
      ctx.fillRect(x, F - 1 + oy, w, 2);
      ctx.fillRect(x + 2, F + 1 + oy, Math.max(1, w - 4), 1);
    }
  }

  FrostState.SHIVER = SHIVER;
  FrostState.WRAPPED = WRAPPED;
  FrostState.BRACE = BRACE;
  FrostState.CRAWL = CRAWL;
  FrostState.LOT = LOT;
  FrostState.spots = (x) => SPOTS.to(x);
  NT.FrostState = FrostState;
})(window.NT);
