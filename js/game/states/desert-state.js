/*
 * DesertState: after koa's blast.
 *
 *   the red      about four seconds carried up through a red nebula
 *                (js/art/nebula-art.js), then a cut to black: three seconds of nothing
 *   the landing  a column of red slams down in the middle of the marifad desert
 *                (js/game/play/desert.js) and drops you in it, flat on your back in
 *                a scorch mark. A go at getting up that doesn't come off ("damn." /
 *                "ow."), one that does, your weapon out of the sand, "where am i?" -
 *                and the sun, full in the face
 *   the sun      a hand up against it, and all you can do is walk, slowly. Back the
 *                way you came it's too hot: you refuse. A little way along
 *                (Desert.MASK_AT) walking this slow is no good either: out comes the
 *                rusty sun mask, and on it goes. Then the music (Marifad Desert, on a
 *                loop), the place's name, and the game is yours again. The desert
 *                doesn't end.
 *   out there    things turn up as you go (js/game/play/desert-foes.js: scorpions and
 *                mummies first, then walking cacti, falcons, and further on sand
 *                worms), dust devils drift at you now and then, and every so often
 *                there's a water hole to jump into - always with sand crabs in it
 *                (and you can drown: the bubbles over your head are your breath).
 *   the wind     a long way out (Desert.STORM_AT) the wind gets up into a sandstorm:
 *                you can't see as far, you're down to a slow walk braced against it
 *                (as slow as with the sun in your eyes; you can still fight), and
 *                tumbleweeds come flying through: block them (nothing), smash them,
 *                or get knocked back (no damage). Further in, strange things stand
 *                out in it (a factory, a radio mast...).
 *   the end      a huge wall across the way, a gale, a locked barn, a key: see
 *                js/game/play/desert-end.js. The barn's door takes you to gary (for now).
 *
 * Everything else - the player, moves, menus, the HUD - is the play state's
 * (js/game/states/play-state.js); what every landing place shares (the trip up through the red,
 * your lines and their cues, the place's name, skipping, the recall) is the biome state's
 * (js/game/states/biome-state.js). Your lines are in js/data/desert-scene.js.
 * story.desert is set when you land, story.mask when it goes on, story.storm
 * when the wind gets up, story.wall / story.house at the end; a save continued
 * starts at the scorch mark (no mask yet), past where the mask went on, where
 * the wind got up, past where you saw the wall, or at the barn's door. Hold [pause] to skip the
 * cutscene parts. The facility recall takes you back to the facility from here
 * (and from there, back out here).
 */
(function (NT) {
  'use strict';

  const { Ease, clamp, rand, pick } = NT.Utils;
  const W = NT.Config.width, H = NT.Config.height;
  const SLOW = 34; // px a second, walking with the sun in your eyes
  const BRACE = 38; // px a second, walking into the sandstorm (about as slow as with the sun in your eyes)
  const BRACE_GALE = 34; // ...and in the gale by the wall
  const smooth = (x) => {
    const t = clamp(x, 0, 1);
    return t * t * (3 - 2 * t);
  };
  // what turns up out there: [kind, px past the mask it starts turning up, how often]
  const KINDS = [['scorpion', 0, 5], ['mummy', 0, 4], ['cactus', 700, 3], ['falcon', 900, 3], ['worm', 1800, 2]];
  // from how far past the mask, every so far along (px), at most so many about at once; gone if left this far behind
  const SPAWN = { from: 520, gap: [360, 620], max: 4, far: 900 };

  // Where things turn up: fixed spots along the way (laid out once, the same every time), each with what lives
  // there. A spot's lot turns up as you come toward it, just off the edge of the screen; killed, each is down for
  // good (Hero.killed: d<spot>.<n>), so there's no farming the desert; only left behind, it's there again when
  // you come back past.
  let spots = null;
  function spawnSpots() {
    if (spots) return spots;
    const D = NT.Desert, rng = new NT.Utils.Random(5150);
    spots = [];
    for (let x = D.MASK_AT + SPAWN.from; x < D.REVEAL_X - 200; x += rng.int(SPAWN.gap[0], SPAWN.gap[1])) {
      const into = x - D.MASK_AT;
      const kinds = KINDS.filter((k) => into >= k[1]);
      let roll = rng.next() * kinds.reduce((s, k) => s + k[2], 0), kind = kinds[0][0];
      for (const k of kinds) {
        if ((roll -= k[2]) < 0) {
          kind = k[0];
          break;
        }
      }
      spots.push({ id: spots.length, x, kind, n: kind === 'scorpion' && into > 1500 && rng.chance(0.35) ? 2 : 1 }); // (scorpions now and then in twos)
    }
    return spots;
  }
  const KO_LINES = ['the heat gets you. you lie there a while. the desert doesn\'t care.', 'face down in the sand. when you come round, whatever it was has wandered off.'];

  class DesertState extends NT.BiomeState {
    /** params: { slot, x (where to be, back from the facility), recalled (came by the recall) } */
    enter(params) {
      const g = this.game, D = NT.Desert;
      this.scene = NT.DesertScene;
      this.slot = params.slot;
      this.hero = new NT.Hero(params.slot);
      this.gender = this.slot.gender;
      this.level = new D(g);
      this.vfx = new NT.VFX(g);
      this.vfx.dustColor = D.DUST;
      this.vfx.debrisColor = D.DEBRIS;
      this.sounds = { step: 'sandStep', land: 'sandLand' }; // feet in sand
      this.time = 0;
      this.hitstop = 0;
      this.slow = 0;
      this.projectiles = [];
      this.floorArrows = [];
      this.timers = [];
      this.pickups = [];
      const st = this.hero.story;
      // where this picks up: the arrival, the slow walk (landed, no mask yet), or out exploring
      this.phase = !st.desert ? 'red' : st.mask ? 'free' : 'sun';
      // (continuing out there: from the last place worth starting from)
      const at = st.house ? D.HOUSE_X + 34 : st.wall ? D.REVEAL_X + 60 : st.storm ? D.STORM_AT - 40 : D.MASK_AT + 40;
      const x = this.phase === 'free' ? (params.x != null ? clamp(params.x, D.WALL + 12, D.BARRIER_X - 12) : at) : D.START;
      this.end = new NT.DesertEnd(this); // the far end: the wall, the barn, the key
      // what's out here (js/game/play/desert-foes.js), and the wind
      this.foes = [];
      this.devils = [];
      this.weeds = [];
      this.stocked = new Map(); // each water hole's crabs, by hole
      this.kills = 0;
      this.lastCamX = null; // (which way the view's going: things turn up on that side)
      this.devilTimer = rand(12, 20);
      this.weedTimer = 1.5;
      this.poisoned = 0;
      this.poisonTick = 0;
      this.stormK = 0; // the sandstorm (0-1), by where you are
      this.galeK = 0; // ...and the gale past the wall's sighting (0-1)
      this.stormBeat = false;
      this.speedScale = 1;
      this.windWalk = null; // walking in it: { speed, brace }
      this.ambKind = null;
      this.foeWarm = null;
      this.sizzleBuf = null;
      this.player = new NT.Player(this, this.hero, x, this.level.floor);
      this.hud = new NT.HUD(this);
      this.camX = x - W / 2;
      this.lineIndex = {};
      this.saveTimer = 30;
      this.leaving = false;
      this.bars = 0; // (the barn's cutscene's, coming in: js/game/play/desert-end.js)
      this.cutscene = true;
      this.hintCooldown = 0;
      this.recalling = false;
      this.refusing = false;
      this.refuseArmed = true;
      this.refusal = null;
      this.skipHold = 0;
      this.skipHint = 0;
      this.tip = null;
      this.idleTime = 0;
      this.sweatTimer = 1;
      this.title = null;
      this.revealed = false; // the music and the name, after the mask (once)
      this.nebula = null;
      this.pillar = 0; // the red column you're dropped out of (1 = just now)
      this.weapon = null; // thrown into the sand next to you when you land
      this.warmQueue = null;
      this.cues = [];
      this.cueLine = null;
      this.box = new NT.DialogueBox(g, {
        left: { name: this.slot.name, portrait: (face, talking) => NT.Portraits.player(this.slot, face, talking, { mask: this.hero.story.mask }) },
      });
      this.redGlow = NT.Lighting.glow(46, '#ff3a2a', 5, 1.2);
      this.level.scorched = st.desert;
      this.level.storm = this.stormK;
      if (st.house) this.level.houseDoor.locked = false;
      g.logo.visible = false;
      g.menu.locked = true;
      g.toasts.clear();
      g.camera.y = 0;
      g.cursor.set('none');
      g.audio.voice.preload(NT.DesertScene.files(this.gender));
      const p = this.player;
      p.control = false;
      p.state = 'scripted';
      p.facing = 1;
      if (this.phase === 'red') {
        p.rig.warm(['updraft', 'flail', 'sprawl', 'struggle', 'sitUp', 'standUp', 'reach', 'idle', 'shadeUp', 'shade', 'shadeWalk']);
        g.audio.music.stop(0.3);
        g.audio.ambient(false);
        this.nebula = new NT.NebulaView();
        this.script = g.scripts.start(this.arrive());
      } else if (this.phase === 'sun') {
        p.rig.warm(['shade', 'shadeWalk', 'wipeBrow', 'maskOut', 'maskHold', 'maskOn', 'idle']);
        g.audio.music.stop(0.5);
        g.audio.ambient(true, 'desert');
        this.script = g.scripts.start(this.resumeSun());
      } else {
        p.rig.warm();
        this.updateStorm(0); // (the wind where you are, and its sound)
        g.audio.music.playLoop(NT.Config.assets.desertMusic);
        this.script = g.scripts.start(params.from === 'barn' ? this.outOfBarn() : this.resumeFree(!!params.recalled));
      }
    }

    // --- the arrival -------------------------------------------------------------------------

    *arrive() {
      yield* this.upThroughTheRed();
      yield* this.land();
      yield* this.getUp();
      this.startSun();
    }

    /** The red blast: a column of it slams down into the desert, and drops you out of it. */
    *land() {
      const g = this.game, p = this.player, v = this.vfx, lv = this.level, D = NT.Desert, F = lv.floor;
      this.phase = 'landing';
      this.hero.story.desert = true;
      this.save();
      lv.scorched = true;
      lv.heat = 1;
      lv.smoke = 6;
      g.fade = 0;
      g.audio.play('desertBlast');
      g.audio.ambient(true, 'desert');
      this.pillar = 1;
      v.flash('#ff3a2a', 0.8, 0.55);
      v.flash('#ffffff', 0.75, 0.2);
      g.camera.shake(0.8);
      p.body.x = D.START;
      p.body.y = F - 46;
      p.body.vx = 0;
      p.body.vy = 280;
      p.setAnim('flail', true);
      yield () => p.onGround;
      // flat on your back, sand everywhere
      p.setAnim('sprawl', true);
      v.quake(p.x, F, { r: 58, color: '#ffe2b8' });
      v.dust(p.x, F, 24, { spread: 28, up: 36 });
      v.ring(p.x, F - 8, 4, 50, 3, 0.4, '#ff6a4a');
      for (let i = 0; i < 28; i++) v.particles.spawn({ x: p.x + rand(-12, 12), y: F - rand(0, 6), vx: rand(-170, 170), vy: -rand(80, 270), ay: 540, drag: 0.4, life: rand(0.8, 1.6), colors: D.DEBRIS, size: pick([1, 1, 2]), floor: F - 1, bounce: 0.2, layer: 1 });
      for (let i = 0; i < 18; i++) v.particles.spawn({ x: p.x + rand(-20, 20), y: F - rand(2, 24), vx: rand(-70, 70), vy: -rand(20, 130), ay: 220, drag: 1.2, life: rand(0.4, 1), colors: ['#ffffff', '#ffb488', '#ff5a3a', '#c8281e'], size: 1, layer: 1 });
      g.camera.shake(0.6);
      // your weapon comes down next to you
      const w = this.hero.item('weapon');
      if (this.hero.armed && w && w.visual) {
        this.weapon = { canvas: NT.FacilityArt.floorWeapon(w.visual), x: p.x + 2, y: F - 22, vx: 21, vy: -150, rest: false, bounced: 0 };
      }
      yield 1.6;
    }

    /** Getting up: a go that doesn't come off, one that does, the weapon, and where is this? */
    *getUp() {
      const g = this.game, p = this.player, v = this.vfx, F = this.level.floor;
      const struggle = p.rig.anim('struggle');
      p.setAnim('struggle', true);
      yield () => p.animTick >= 24;
      g.audio.play('sandScrape');
      yield () => p.animTick >= struggle.marks.down;
      g.audio.play('sandThud');
      v.dust(p.x - 6, F, 12, { spread: 16, up: 14 });
      g.camera.shake(0.18);
      yield 0.45;
      yield* this.say('land');
      yield 0.3;
      // ...and again
      const sitUp = p.rig.anim('sitUp');
      p.setAnim('sitUp', true);
      p.animRate = 1.35; // (a bit quicker than waking up in the facility: you know how it goes by now)
      g.audio.play('gasp');
      g.audio.play('sandScrape');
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
      // and the sun, full in the face
      const up = p.rig.anim('shadeUp');
      p.setAnim('shadeUp', true);
      yield 4 / 60;
      g.audio.play('sunGlare');
      v.flash('#fff6d8', 0.6, 0.5);
      this.sweat(5);
      yield () => p.animTick >= up.ticks;
    }

    /** Landed, no mask yet (continuing a save): standing at the scorch mark, sun in your eyes. */
    *resumeSun() {
      const g = this.game;
      this.player.setAnim('shade', true);
      g.fadeColor = '#000000';
      g.fade = 1;
      yield 0.4;
      g.tweens.to(g, { fade: 0 }, 0.9, { ease: Ease.inOutQuad });
      yield 0.6;
      this.startSun();
    }

    /** Masked and free to go (continuing a save, or back from the facility by the recall). */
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

    /** Back out of the barn's door, into the storm. */
    *outOfBarn() {
      const g = this.game, p = this.player;
      p.setAnim('idle', true);
      p.facing = 1;
      g.fadeColor = '#000000';
      g.fade = 1;
      g.audio.play('doorShut');
      yield 0.2;
      g.tweens.to(g, { fade: 0 }, 0.7, { ease: Ease.inOutQuad });
      yield 0.4;
      this.startFree();
    }

    // --- the sun --------------------------------------------------------------------------------

    /** All you can do is walk, slowly, with a hand up against the glare. */
    startSun() {
      const p = this.player;
      this.phase = 'sun';
      this.cutscene = false;
      p.slowWalk = { speed: SLOW, idle: 'shade', walk: 'shadeWalk' };
      p.control = true;
      p.toFree();
      this.idleTime = 0;
    }

    /** Far enough: this is too slow, and it's too hot. Out comes the mask. */
    *maskScene() {
      const g = this.game, p = this.player, v = this.vfx;
      this.phase = 'mask';
      this.cutscene = true;
      this.tip = null;
      p.control = false;
      p.body.vx = 0;
      p.state = 'scripted';
      p.facing = 1;
      p.setAnim('shade', true);
      yield 0.45;
      p.setAnim('wipeBrow', true);
      this.sweat(6);
      yield* this.say('heat', { hold: 0.35, cues: [[1.2, () => p.setAnim('shade', true)]] });
      yield 0.2;
      // there's something in the back pocket for this
      const out = p.rig.anim('maskOut');
      p.setAnim('maskOut', true);
      g.audio.play('maskRummage');
      yield () => p.animTick >= out.marks.out;
      g.audio.play('maskClink');
      const hand = p.at(5, -21);
      v.twinkle(hand.x, hand.y, 6, ['#ffffff', '#ffe0b0', '#cc6a2c'], 4);
      yield () => p.animTick >= out.ticks;
      p.setAnim('maskHold', true);
      yield* this.say('mask', { hold: 0.3 });
      // on it goes
      const on = p.rig.anim('maskOn');
      p.setAnim('maskOn', true);
      yield () => p.animTick >= on.marks.on;
      this.putOnMask();
      yield () => p.animTick >= on.marks.strap;
      g.audio.play('maskStrap');
      yield () => p.animTick >= on.ticks;
      p.setAnim('idle', true);
      // a glint off the glass: you can see again
      const eye = p.at(4, -36);
      v.add(new NT.VFX.FramesType(NT.VFX.star(5, ['#ffffff', '#bfe8ff', '#1b1420']), eye.x, eye.y, { fps: 20 }));
      yield 0.5;
      this.reveal();
    }

    putOnMask() {
      if (this.hero.story.mask) return;
      const g = this.game, p = this.player, v = this.vfx;
      this.hero.story.mask = true;
      p.refreshGear(); // the rig redraws with it on
      this.save();
      g.audio.play('maskOn');
      const face = p.at(4, -36);
      v.dust(face.x, face.y + 2, 5, { spread: 3, up: 8, color: ['#cc6a2c', '#8e3f1c', '#5c4032'] }); // flakes of rust
    }

    /** The place: its music, its name - and you can run again. */
    reveal() {
      const g = this.game;
      if (this.revealed) return;
      this.revealed = true;
      g.audio.music.playLoop(NT.Config.assets.desertMusic);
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
      p.control = true;
      p.toFree();
      this.hud.refreshPortrait();
      g.tweens.to(this.hud, { show: 1 }, 0.5, { ease: Ease.outBack });
      this.warmQueue = Object.keys(p.rig.lib); // (the mask changed how you look: redraw the rest a bit at a time)
      if (!this.foeWarm) this.foeWarm = ['idle', 'walk', 'grabWind', 'grab', 'lashWind', 'lash', 'hurt', 'flail', 'collapse'];
    }

    /** Trying to go back the way you came: it's far too hot. */
    refuse() {
      if (this.refusing) return;
      const g = this.game, p = this.player, self = this;
      this.refusing = true;
      this.refuseArmed = false;
      this.tip = null;
      p.control = false;
      p.body.vx = 0;
      p.state = 'scripted';
      p.facing = -1;
      p.setAnim(p.slowWalk ? p.slowWalk.idle : 'idle', true);
      this.refusal = g.scripts.start((function* () {
        yield 0.3;
        yield* self.say('refusal', { hold: 0.35 });
        p.facing = 1; // ...and back the other way
        yield 0.25;
        self.refusing = false;
        self.refusal = null;
        if (self.phase === 'sun' || self.phase === 'free') {
          p.control = true;
          p.toFree();
        }
      })());
    }

    sweat(n) {
      const p = this.player, F = this.level.floor;
      const h = p.at(1, -36);
      for (let i = 0; i < n; i++) {
        this.vfx.particles.spawn({ x: h.x + rand(-3, 3), y: h.y + rand(-2, 3), vx: -p.facing * rand(4, 18), vy: -rand(8, 28), ay: 170, life: rand(0.5, 0.8), colors: ['#e8f6ff', '#7cc4ff'], size: 1, layer: 1, floor: F - 1 });
      }
    }

    // --- skipping -------------------------------------------------------------------------------

    /** Hold [pause]: past the arrival to the slow walk, or past the mask to the end of it. */
    skip() {
      if (!this.cutscene || this.leaving) return;
      if (this.end.beat) {
        this.end.skip();
        return;
      }
      const g = this.game, p = this.player, lv = this.level, D = NT.Desert;
      g.scripts.stop(this.script);
      g.audio.stop('nebula');
      g.audio.voice.stop();
      this.box.hide();
      this.cues = [];
      if (this.stormBeat) {
        this.endStormBeat();
        return;
      }
      if (this.phase === 'mask') {
        this.putOnMask();
        p.setAnim('idle', true);
        this.reveal();
        this.startFree();
        return;
      }
      // the arrival: straight to standing in the sand with the sun in your eyes
      this.nebula = null;
      if (!this.hero.story.desert) {
        this.hero.story.desert = true;
        this.save();
      }
      lv.scorched = true;
      g.audio.ambient(true, 'desert');
      this.pillar = 0;
      this.weapon = null;
      p.body.x = D.START + 4;
      p.body.y = lv.floor;
      p.body.vx = 0;
      p.body.vy = 0;
      p.facing = 1;
      p.setAnim('shade', true);
      this.camX = p.x - W / 2;
      g.tweens.kill(g);
      g.fadeColor = '#000000';
      g.fade = 1;
      g.tweens.to(g, { fade: 0 }, 0.5, { ease: Ease.outQuad });
      this.startSun();
    }

    // --- the world ------------------------------------------------------------------------------

    /** Everything you can hit: whatever's out here and up (not a worm under the sand), and tumbleweeds on the wind. */
    targets() {
      const out = [];
      for (const e of this.foes) if (!e.dead && !e.gone && !e.hidden) out.push(e);
      for (const w of this.weeds) if (!w.gone) out.push(w);
      return out;
    }

    /** Something close by after you, or poison in you: no passive regen. */
    inCombat() {
      if (this.poisoned > 0) return true;
      const p = this.player;
      for (const e of this.foes) {
        if (e.dead || e.gone || !e.alerted || Math.abs(e.x - p.x) > 320) continue;
        if (e.kind === 'crab' && e.state === 'idle') continue; // (pottering about in its water hole)
        return true;
      }
      return false;
    }

    interactables() {
      return this.end.interactables([]);
    }

    /** Something used from the bag: the strange key is out here; the rest is the play state's. */
    useItem(id) {
      if (id === 'strangeKey') {
        this.end.useKey();
        return;
      }
      super.useItem(id);
    }

    /** Down in the sand: you come round where you fell (out of the water), and whatever it was has gone. */
    onKnockOut() {
      const g = this.game, p = this.player, self = this;
      g.toasts.show(pick(KO_LINES), { duration: 3.5 });
      this.poisoned = 0;
      g.scripts.start((function* () {
        yield 1.1;
        g.fadeColor = '#000000';
        const out = g.tweens.to(g, { fade: 1 }, 0.5, { ease: Ease.inQuad });
        yield () => out.done;
        self.clearOut();
        const P = self.level.poolAt(p.x);
        if (P) {
          p.body.x = p.x - P.x0 < P.x1 - p.x ? P.x0 - 16 : P.x1 + 16;
          p.body.y = self.level.floor;
          p.body.vx = 0;
          p.body.vy = 0;
          p.water = null;
        }
        p.breath = 1;
        self.camX = p.x - W / 2;
        yield 0.5;
        g.tweens.to(g, { fade: 0 }, 0.7, { ease: Ease.outQuad });
      })());
    }

    /** Everything out here gone (it turns up again as you go on). */
    clearOut() {
      for (const e of this.foes) e.gone = true;
      this.foes = [];
      this.devils = [];
      this.weeds = [];
      this.stocked.clear();
      this.projectiles = this.projectiles.filter((pr) => !pr.hostile);
      this.devilTimer = Math.max(this.devilTimer, 10);
    }

    /** A scorpion's sting: a few seconds of poison (it never knocks you out on its own). */
    poison(seconds) {
      const p = this.player;
      if (p.state === 'ko') return;
      if (!(this.poisoned > 0)) {
        this.poisonTick = 0.6;
        this.vfx.label(p.x, p.y - 50, 'poisoned!', '#9fe060', true);
      }
      this.poisoned = Math.max(this.poisoned, seconds);
    }

    updatePoison(dt) {
      if (!(this.poisoned > 0)) return;
      const p = this.player, v = this.vfx;
      this.poisoned -= dt;
      this.poisonTick -= dt;
      if (Math.random() < dt * 8) v.particles.spawn({ x: p.x + rand(-6, 6), y: p.y - rand(6, 30), vx: rand(-4, 4), vy: -rand(14, 30), life: rand(0.4, 0.7), colors: ['#d8ffb0', '#9fe060', '#4ea830'], size: 1, layer: 1 });
      if (this.poisonTick > 0) return;
      this.poisonTick = 0.6;
      if (p.state === 'ko') {
        this.poisoned = 0;
        return;
      }
      const amount = Math.max(1, Math.round(this.hero.stats().maxHp * 0.02));
      p.hp = Math.max(1, p.hp - amount);
      p.combatTime = 0;
      v.number(p.x, p.y - 40, amount, false).color = '#9fe060';
      this.game.audio.play('poisonTick');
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
        this.updatePoison(sdt);
        this.end.update(sdt);
      }
      this.updateStorm(dt);
      this.updateWeapon(sdt);
      this.pillar = Math.max(0, this.pillar - dt / 0.9);
      this.box.update(dt);
      this.updateCues();
      this.updateStory(dt);
      this.updateCamera(dt);
      this.hud.prompt = !this.cutscene && p.control ? this.promptText() : null;
      this.hud.update(dt);
      if (this.title) {
        this.title.time += dt;
        if (this.title.time > 7.4) this.title = null;
      }
      // (after the mask: the rest of your animations redrawn with it on, one a frame)
      if (this.warmQueue && this.warmQueue.length && !this.cutscene) p.rig.warm([this.warmQueue.shift()]);
      else if (this.foeWarm && this.foeWarm.length && !this.cutscene) NT.DesertFoesArt.mummy().warm([this.foeWarm.shift()]);
      this.saveTimer -= dt;
      if (this.saveTimer <= 0) {
        this.saveTimer = 30;
        if (this.hero.story.desert) this.save();
      }
    }

    /** What the walk does: the wall you won't go past, the mask, the hint, sweat. */
    updateStory(dt) {
      const g = this.game, p = this.player, D = NT.Desert, input = g.input;
      if (this.phase !== 'sun' && this.phase !== 'free') return;
      if (!input.isDown('moveLeft') || p.x > D.WALL + 16) this.refuseArmed = true;
      if (!p.control || this.refusing || this.recalling) return;
      // the way you came: no
      const walking = p.state === 'idle' || p.state === 'run';
      if (walking && this.refuseArmed && input.isDown('moveLeft') && p.onGround && p.x <= D.WALL + 7.5) {
        this.refuse();
        return;
      }
      if (this.phase !== 'sun') {
        this.checkStorm();
        if (!this.cutscene && !this.stormBeat) this.end.check();
        return;
      }
      // far enough
      if (p.x >= D.MASK_AT) {
        this.script = g.scripts.start(this.maskScene());
        return;
      }
      // standing about: how to get going
      if (Math.abs(p.body.vx) < 1) this.idleTime += dt;
      else this.idleTime = 0;
      this.tip = this.idleTime > 2.5 ? 'hold [' + NT.Keybinds.label(g.keybinds.get('moveRight')[0]) + '] to walk' : null;
      this.sweatTimer -= dt;
      if (this.sweatTimer <= 0) {
        this.sweatTimer = rand(1, 2.2);
        this.sweat(2);
      }
    }

    // --- out there ---------------------------------------------------------------------------

    /** Everything out here: new things turning up ahead, crabs in the water holes, dust devils, tumbleweeds. */
    updateFoes(dt) {
      const p = this.player, lv = this.level, F = NT.DesertFoes, D = NT.Desert;
      const out = this.phase === 'free' && !this.leaving;
      if (out) {
        this.spawnFoes();
        this.stockPools();
      }
      let w = 0;
      for (const e of this.foes) {
        e.update(dt);
        if (e.gone) continue;
        if (e.kind !== 'crab' && Math.abs(e.x - p.x) > SPAWN.far) continue; // left far behind (more turn up ahead)
        this.foes[w++] = e;
      }
      this.foes.length = w;
      this.separate();
      this.keepDry();
      // dust devils, now and then
      if (out && !this.cutscene) {
        this.devilTimer -= dt;
        if (this.devilTimer <= 0 && p.x > D.MASK_AT + 300 && this.stormK < 0.3) {
          this.devilTimer = rand(20, 35);
          if (this.devils.length < 2) {
            const ahead = p.x - 420 < D.WALL + 40 || Math.random() < 0.7;
            this.devils.push(new F.DustDevil(this, ahead ? this.camX + W + 50 : this.camX - 50));
          }
        }
      }
      w = 0;
      for (const d of this.devils) if (d.update(dt)) this.devils[w++] = d;
      this.devils.length = w;
      // the storm's tumbleweeds, flying through on the wind
      if (out && this.stormK > 0.5 && !this.cutscene && p.state !== 'ko') {
        this.weedTimer -= dt;
        if (this.weedTimer <= 0) {
          const gale = this.galeK > 0.5;
          this.weedTimer = gale ? rand(1.4, 2.8) : rand(1.6, 3.2);
          const x = Math.min(this.camX + W + 30, D.BARRIER_X - 12);
          const wd = new F.FlyingWeed(this, x);
          if (x < this.camX + W) {
            // (by the wall: blown in over the top of it)
            wd.body.y = this.level.floor - rand(90, 140);
            wd.vy = 40;
          }
          if (gale) wd.vx *= 1.3;
          this.weeds.push(wd);
        }
      }
      w = 0;
      for (const wd of this.weeds) if (wd.update(dt)) this.weeds[w++] = wd;
      this.weeds.length = w;
    }

    /**
     * A spot's lot turns up as the spot comes into reach just off the edge of the screen on the side you're heading
     * (unless it's still about from before): all of it but what's been killed. Never more than a few at once.
     * (Nothing out by the wall: it's all taking shelter.)
     */
    spawnFoes() {
      const p = this.player, F = NT.DesertFoes, killed = this.hero.killed;
      const dir = this.lastCamX === null ? 0 : Math.sign(this.camX - this.lastCamX);
      this.lastCamX = this.camX;
      if (!dir || p.state === 'ko') return;
      let live = 0;
      for (const e of this.foes) if (e.kind !== 'crab' && !e.dead) live++;
      const edge = dir > 0 ? this.camX + W : this.camX;
      for (const sp of spawnSpots()) {
        if (live >= SPAWN.max) return;
        const off = (sp.x - edge) * dir;
        if (off < 10 || off > 90) continue;
        if (this.foes.some((e) => e.spot === sp.id && !e.gone)) continue;
        for (let i = 0; i < sp.n && live < SPAWN.max; i++) {
          const id = 'd' + sp.id + '.' + i;
          if (killed.has(id)) continue;
          const e = new F.TYPES[sp.kind](this, { x: this.dryX(sp.x + i * 34), facing: -dir });
          e.killId = id;
          e.spot = sp.id;
          this.foes.push(e);
          live++;
        }
      }
    }

    /** Somewhere on dry sand at or past x (not in a water hole, and not right on the edge of one). */
    dryX(x) {
      const lv = this.level;
      for (let k = 0; k < 4; k++) {
        const s = lv.groundSpan(x);
        if (s.wet) x = s.x1 + 40;
        else if (x - s.x0 < 30) x = s.x0 + 30;
        else if (s.x1 - x < 30) x = s.x1 + 40;
        else break;
      }
      return x;
    }

    /** Every water hole near you has its crabs (two or three, on the bottom; the ones you've killed stay dead); left far behind, they go, and come back when you do. */
    stockPools() {
      const p = this.player, lv = this.level, F = NT.DesertFoes;
      for (const P of lv.poolsIn(p.x - W, p.x + W)) {
        if (this.stocked.has(P.id)) continue;
        const n = 2 + (P.seed % 2), list = [];
        for (let i = 0; i < n; i++) {
          const id = 'c' + P.id + '.' + i;
          if (this.hero.killed.has(id)) continue; // (down for good)
          const c = new F.Crab(this, { x: P.x0 + 18 + ((i + 0.5) / n) * (P.w - 36) + rand(-6, 6), pool: P, facing: pick([-1, 1]) });
          c.killId = id;
          list.push(c);
          this.foes.push(c);
        }
        this.stocked.set(P.id, list);
      }
      for (const [id, list] of this.stocked) {
        const P = lv.pool(id);
        if (P && Math.abs((P.x0 + P.x1) / 2 - p.x) < 1400) continue;
        for (const c of list) c.gone = true;
        this.stocked.delete(id);
      }
    }

    /** Knocked into a water hole: anything that lives on the sand splashes in and hops its way back out. A worm won't go under one. */
    keepDry() {
      const lv = this.level, v = this.vfx;
      for (const e of this.foes) {
        if (e.dead || e.kind === 'crab' || e.kind === 'falcon') continue;
        const P = lv.poolAt(e.x);
        if (e.kind === 'worm') {
          if (P && e.hidden) e.body.x = e.x - P.x0 < P.x1 - e.x ? P.x0 - 14 : P.x1 + 14;
          continue;
        }
        if (!P || e.y < P.surface + 6) {
          e.wet = false;
          continue;
        }
        if (!e.wet) {
          e.wet = true;
          this.game.audio.play('splash');
          for (let k = 0; k < 10; k++) v.particles.spawn({ x: e.x + rand(-6, 6), y: P.surface, vx: rand(-60, 60), vy: -rand(50, 150), ay: 500, life: rand(0.4, 0.7), colors: ['#ffffff', '#c8eefa', '#7cc4e8'], size: 1, layer: 1 });
        }
        if (e.air) continue;
        const dir = e.x - P.x0 < P.x1 - e.x ? -1 : 1;
        e.body.vx = dir * 90;
        e.facing = dir;
        if (e.body.onGround) {
          e.body.vy = -470;
          e.body.onGround = false;
          this.game.audio.play('swimStroke');
        }
      }
    }

    /** A long way out: the wind gets up (once you're on your feet). */
    checkStorm() {
      const p = this.player;
      if (this.hero.story.storm || this.stormBeat || this.end.beat) return;
      if (p.x < NT.Desert.STORM_AT) return;
      if (!p.onGround || p.water || (p.state !== 'idle' && p.state !== 'run')) return;
      this.script = this.game.scripts.start(this.stormScene());
    }

    /** The wind gets up: a gust that nearly takes you off your feet, an arm up against it, and you say so. */
    *stormScene() {
      const p = this.player;
      this.stormBeat = true;
      this.cutscene = true;
      this.tip = null;
      p.control = false;
      p.body.vx = 0;
      p.toFree();
      p.state = 'scripted';
      p.invuln = 1e9; // (nothing out here gets you while it happens)
      p.facing = 1; // into it (it's coming from up ahead)
      this.startStorm();
      p.setAnim('idle', true);
      yield 0.35;
      const up = p.rig.anim('shadeUp');
      p.setAnim('shadeUp', true);
      yield () => p.animTick >= up.ticks;
      p.setAnim('shade', true);
      yield* this.say('storm', { hold: 0.3 });
      p.setAnim('idle', true);
      yield 0.2;
      this.endStormBeat();
    }

    startStorm() {
      const g = this.game, v = this.vfx, lv = this.level;
      if (!this.hero.story.storm) {
        this.hero.story.storm = true;
        this.save();
      }
      g.audio.play('gustBig');
      g.camera.shake(0.3);
      lv.gust = 3;
      // a wall of sand blowing in
      for (let i = 0; i < 70; i++) v.particles.spawn({ x: this.camX + W + rand(0, 120), y: rand(120, H), vx: -rand(320, 560), vy: rand(-30, 30), life: rand(1.2, 2.2), colors: ['#f2dcb0', '#e2c08a', '#c89a62'], w: Math.round(rand(2, 8)), h: 1, layer: 1 });
    }

    endStormBeat() {
      const p = this.player;
      if (!this.stormBeat) return;
      if (!this.hero.story.storm) this.startStorm();
      this.stormBeat = false;
      this.cutscene = false;
      p.invuln = 0.5;
      p.control = true;
      p.toFree();
    }

    /**
     * The sandstorm, by where you are: it blows up over the stretch before where the wind first gets up and
     * stays from there on (worse again past where you saw the wall: the gale). In it you're down to a slow
     * walk, braced against it; you see less; it sounds like it.
     */
    updateStorm(dt) {
      const D = NT.Desert, p = this.player, g = this.game;
      this.stormK = this.phase === 'free' ? smooth((p.x - (D.STORM_AT - 600)) / 900) : 0;
      this.galeK = this.stormK * this.end.galeK(p.x);
      this.level.storm = this.stormK + 0.6 * this.galeK;
      const slow = smooth((this.stormK - 0.15) / 0.7);
      if (slow > 0) {
        const top = this.hero.stats().moveSpeed, brace = BRACE + (BRACE_GALE - BRACE) * this.galeK;
        this.windWalk = { speed: top + (brace - top) * slow, brace: slow > 0.5 };
      } else {
        this.windWalk = null;
      }
      if (this.phase !== 'free') return;
      let kind = this.ambKind || (this.galeK > 0.45 ? 'gale' : this.stormK > 0.45 ? 'storm' : 'desert');
      if (kind === 'desert' && this.stormK > 0.5) kind = 'storm';
      if (kind === 'storm' && this.stormK < 0.35) kind = 'desert';
      if (kind === 'storm' && this.galeK > 0.55) kind = 'gale';
      if (kind === 'gale' && this.galeK < 0.35) kind = this.stormK > 0.35 ? 'storm' : 'desert';
      if (kind !== this.ambKind) {
        this.ambKind = kind;
        g.audio.ambient(true, kind);
      }
    }

    updateCamera(dt) {
      if (this.phase === 'red' || this.phase === 'black') return;
      if (this.end.cam) {
        // (a beat has it: looking at the wall, the barn)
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
      const cam = this.game.camera, p = this.player, lv = this.level, F = lv.floor;
      const camX = Math.round(this.camX), sx = Math.round(cam.shakeX), sy = Math.round(cam.shakeY);
      const ox = -camX + sx, oy = sy;
      const seen = (e) => e.x + ox > -70 && e.x + ox < W + 70;
      lv.renderBack(ctx, camX, sx, sy);
      lv.renderPoolsBack(ctx, camX, sx, sy);
      lv.renderBarrier(ctx, camX, sx, sy);
      this.end.renderKey(ctx, ox, oy);
      this.end.renderClaws(ctx, ox, oy);
      if (this.weapon) ctx.drawImage(this.weapon.canvas, Math.round(this.weapon.x - 14 + ox), Math.round(this.weapon.y - 9 + oy));
      for (const d of this.devils) d.render(ctx, camX, sx, sy);
      this.renderShadow(ctx, ox, oy);
      for (const a of this.floorArrows) a.render(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'back');
      for (const e of this.foes) if (seen(e)) e.render(ctx, ox, oy);
      for (const pr of this.projectiles) pr.render(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'trail');
      if (this.end.alpha < 1) {
        // (going in at the barn door)
        ctx.save();
        ctx.globalAlpha = this.end.alpha;
        p.render(ctx, ox, oy);
        ctx.restore();
      } else {
        p.render(ctx, ox, oy);
      }
      this.renderPoison(ctx, ox, oy);
      for (const wd of this.weeds) wd.render(ctx, ox, oy);
      lv.renderPoolsFront(ctx, camX, sx, sy); // (the water over whatever's in it)
      lv.renderFrontRows(ctx, camX, sx, sy);
      this.vfx.render(ctx, ox, oy, 'front');
      lv.renderOverlay(ctx, camX, sx, sy);
      if (this.pillar > 0) NT.VFX.pillar(ctx, NT.Desert.START + ox, 0, F + oy, this.pillar, this.time, { width: 22, solid: true });
      for (const pr of this.projectiles) if (pr.renderGlow) pr.renderGlow(ctx, ox, oy);
      for (const e of this.foes) if (seen(e)) e.renderGlow(ctx, ox, oy);
      this.end.renderKeyGlow(ctx, ox, oy);
      p.renderGlow(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'glow');
      this.sizzle(ctx);
      for (const e of this.foes) {
        if (!seen(e)) continue;
        e.renderBar(ctx, ox, oy);
        e.renderBark(ctx, ox, oy);
      }
      p.renderMeter(ctx, ox, oy);
    }

    /**
     * The heat coming up off everything: the whole view shimmers, a row at a time pushed a pixel
     * one way or the other (it moves, slowly; less of it in the storm).
     */
    sizzle(ctx) {
      if (!this.game.quality.effects) return;
      const buf = this.sizzleBuf || (this.sizzleBuf = NT.Sprite.canvas(W, H)), b = buf.getContext('2d');
      b.drawImage(ctx.canvas, 0, 0);
      const t = this.time, k = 1 - 0.35 * this.stormK;
      for (let y = 140; y < H; y += 2) {
        const n = Math.sin(y * 0.29 + t * 4.6) * 0.7 + Math.sin(y * 0.071 - t * 1.7) * 0.5;
        const dx = Math.round(n * k);
        if (!dx) continue;
        ctx.drawImage(buf, 0, y, W, 2, dx, y, W, 2);
        if (dx > 0) ctx.drawImage(buf, 0, y, 1, 2, 0, y, dx, 2);
        else ctx.drawImage(buf, W - 1, y, 1, 2, W + dx, y, -dx, 2);
      }
    }

    /** Poisoned: a sickly green pulse over you. */
    renderPoison(ctx, ox, oy) {
      const p = this.player;
      if (!(this.poisoned > 0) || p.state === 'ko' || (p.state === 'ability' && p.ability && p.ability.def.render)) return;
      const f = p.currentFrame();
      if (!f || !f.canvas) return;
      ctx.save();
      ctx.globalAlpha = 0.24 + Math.sin(this.time * 9) * 0.1;
      p.rig.drawFrame(ctx, p.rig.silhouette(f, '#7ad040'), p.x + ox, p.y + oy);
      ctx.restore();
    }

    /** Your shadow on the sand (the sun's up to the right, so it falls a little left). */
    renderShadow(ctx, ox, oy) {
      const p = this.player, F = this.level.floor;
      if (p.water || p.y > F + 2) return; // (in the water)
      const spec = p.rig.spec(p.anim, p.frameIndex());
      const lying = spec.tilt > 40;
      const lift = Math.max(0, F - p.y);
      const k = Math.max(0.3, 1 - lift / 90);
      const w = Math.round((lying ? 30 : 14) * k);
      const x = Math.round(p.x - (lying ? 18 : 3 + w / 2) + ox);
      ctx.fillStyle = NT.Transitions.ditherStyle(ctx, 0.45 * k + 0.1, '#7a4a2a') || '#7a4a2a';
      ctx.fillRect(x, F - 1 + oy, w, 2);
      ctx.fillRect(x + 2, F + 1 + oy, Math.max(1, w - 4), 1);
    }
  }

  DesertState.NEBULA = NT.BiomeState.NEBULA;
  DesertState.BLACK = NT.BiomeState.BLACK;
  DesertState.SLOW = SLOW;
  DesertState.STORM_AT = NT.Desert.STORM_AT;
  DesertState.BRACE = BRACE;
  DesertState.BRACE_GALE = BRACE_GALE;
  DesertState.SPAWN = SPAWN;
  DesertState.KINDS = KINDS;
  DesertState.spots = spawnSpots;
  NT.DesertState = DesertState;
})(window.NT);
