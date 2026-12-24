/*
 * RoofState: in through the opening in the roof on the great desert wall (art: js/art/roof-art.js).
 *
 *   the hall    a long, empty hallway: pipes overhead, caged lamps, sealed doors, a hum. Nothing in it.
 *   control     at the end, the control center: a console the width of the room, more buttons than
 *               anyone needs ("so many damn buttons!"). Press one ([interact]: whichever, at random) and
 *               something enormous rumbles, the whole place shaking - the wall opening, you reckon.
 *   then        head back out and the door to the hall slams down in front of you ("huh?")... and the
 *               lights go out.
 *   the soul    two seconds of dark, and a cutscene (black bars, the camera cutting): red eyes across the room
 *               ("huh?"). The lights stutter back on, and there it is - the Black Soul, a thing of black fire
 *               (js/art/blacksoul-art.js) ("what the-"). It fires a red beam straight at you; you throw
 *               yourself flat under it, just (a scream; slow motion). "what the hell is that?!" A close look at
 *               it: no hitting fire... but its body shows through for a moment - a boss, you reckon, so you
 *               can ("it seems like a boss type of enemy..."). It draws itself up ("but if not...") and roars:
 *               the room shakes, everything goes red, every screen on the wall shatters ("then i'm freaking
 *               screwed!"). The fight's to come: for now, that's gary's (js/game/states/reveal-state.js).
 *               Hold [pause] to skip it. (It turns up in the frostlands and the forest as well, and goes much the
 *               same: js/game/play/soul-scene.js)
 *
 * story.roof is saved on the way in; a save continued after that starts at the top of the hall.
 */
(function (NT) {
  'use strict';

  const { Ease, clamp, rand, pick } = NT.Utils;
  const W = NT.Config.width, H = NT.Config.height;
  const A = NT.RoofArt, FLOOR = A.FLOOR;
  const HALL_END = 1500; // the doorway into the control room (where the blast door is)
  const ROOM_END = HALL_END + A.ROOM_W;
  const CONSOLE_X = HALL_END + 330; // the middle of the console
  const SOUL_X = ROOM_END - 96; // where the black soul is, the far side of the room
  const DOOR_FACE = HALL_END + 13; // the blast door's face, room side
  const WIDE = HALL_END - 20; // the camera on the whole room (the blast door at the left of it, the soul at the right)
  const BARS = 30; // the cutscene's black bars, top and bottom
  const LAMPS = []; // the hallway's lamps (x)
  for (let x = 60; x < HALL_END; x += A.SEG) LAMPS.push(x + 70, x + 210);
  // the monitors on the room's back wall (their glass)
  const SCREENS = [];
  for (let row = 0; row < 2; row++) for (let col = 0; col < 6; col++) SCREENS.push({ x: HALL_END + 93 + col * 78, y: 63 + row * 52, w: 64, h: 38 });

  class RoofLevel {
    constructor(game) {
      this.game = game;
      this.floor = FLOOR;
      this.minX = 30;
      this.maxX = ROOM_END - 36;
      this.width = ROOM_END;
      this.platforms = [];
      this.door = { y: -FLOOR, shut: false }; // the blast door (y: how far down it's come; 0 = shut)
      this.solids = [{ x: -400, y: FLOOR, w: ROOM_END + 800, h: 200 }, { x: -400, y: -400, w: 400 + this.minX, h: 1200 }, { x: this.maxX, y: -400, w: 400, h: 1200 }];
      this.time = 0;
    }

    get quality() {
      return this.game.quality;
    }

    groundSpan() {
      return { x0: this.minX, x1: this.maxX };
    }

    poolAt() {
      return null;
    }

    update(dt) {
      this.time += dt;
    }
  }

  /** A broken screen: dark glass, cracks running out from where it went. */
  const cracked = new Map();
  function crackedScreen(i) {
    if (cracked.has(i)) return cracked.get(i);
    const b = new NT.PixelBuffer(64, 38), rng = new NT.Utils.Random(4100 + i * 7), C = NT.Color.toInt;
    b.rect(0, 0, 64, 38, C('#070a0c'));
    const cx = rng.int(14, 50), cy = rng.int(8, 30);
    for (let k = 0; k < 9; k++) {
      let x = cx, y = cy, a = (k / 9) * Math.PI * 2 + rng.range(-0.3, 0.3);
      for (let s = 0; s < 40; s++) {
        x += Math.cos(a) * 1.4;
        y += Math.sin(a) * 1.4;
        a += rng.range(-0.35, 0.35);
        if (x < 0 || y < 0 || x >= 64 || y >= 38) break;
        b.set(Math.round(x), Math.round(y), s < 6 ? C('#c8d4dc') : C('#5a6670'));
      }
    }
    b.ellipse(cx, cy, 2, 2, C('#e8f0f4'));
    for (let k = 0; k < 6; k++) b.rect(rng.int(0, 60), rng.int(0, 34), rng.int(2, 6), 1, C('#1e2a30')); // missing bits of glass
    const c = b.toCanvas();
    cracked.set(i, c);
    return c;
  }

  /** A sprite as one flat color (for the impact frame). */
  const flats = new WeakMap();
  function flatShape(canvas, color) {
    let m = flats.get(canvas);
    if (!m) flats.set(canvas, (m = {}));
    return m[color] || (m[color] = NT.Sprite.silhouette(canvas, color));
  }

  class RoofState extends NT.PlayState {
    /** params: { slot } */
    enter(params) {
      const g = this.game;
      this.slot = params.slot;
      this.hero = new NT.Hero(params.slot);
      this.gender = this.slot.gender;
      this.level = new RoofLevel(g);
      this.vfx = new NT.VFX(g);
      this.vfx.dustColor = ['#5a6674', '#46505c', '#363e48'];
      this.time = 0;
      this.hitstop = 0;
      this.slow = 0;
      this.projectiles = [];
      this.floorArrows = [];
      this.timers = [];
      this.pickups = [];
      this.player = new NT.Player(this, this.hero, 70, FLOOR);
      this.hud = new NT.HUD(this);
      this.camX = 0;
      this.lineIndex = {};
      this.saveTimer = 30;
      this.leaving = false;
      this.cutscene = true;
      this.recalling = false;
      this.hintCooldown = 0;
      this.cues = [];
      this.seenConsole = false;
      this.pressed = false; // the button
      this.ending = false;
      this.lit = 1; // the lights (0: out)
      this.lit2 = 1; // the console's
      this.flicker = 0;
      this.button = null; // the one you pressed, lit up
      // the black soul's scene: it, its beam, the look of it (bars, the camera, slow motion, the red), the screens
      this.soul = null;
      this.beam = null;
      this.bars = 0;
      this.camHold = null; // the camera held here (a cutscene shot)
      this.zoom = { k: 1, x: W / 2, y: H / 2 };
      this.timeScale = 1;
      this.redK = 0;
      this.roaring = 0;
      this.charging = false;
      this.broken = SCREENS.map(() => false);
      this.scorch = 0;
      this.dodge = null; // (you, diving out of the way of its beam)
      this.impact = null; // (the impact frame when it fires: { t, life, x, y })
      this.skipHold = 0;
      this.crackleIn = 0;
      this.zoomBuf = document.createElement('canvas');
      this.zoomBuf.width = W;
      this.zoomBuf.height = H;
      this.zctx = this.zoomBuf.getContext('2d');
      this.zctx.imageSmoothingEnabled = false;
      this.box = new NT.DialogueBox(g, { left: { name: this.slot.name, portrait: (face, talking) => NT.Portraits.player(this.slot, face, talking, { mask: this.hero.story.mask }) } });
      this.light = new NT.Lighting.LightLayer(W, H);
      this.glow = {
        lamp: NT.Lighting.glow(70, '#fff0c8', 5, 1.2),
        pool: NT.Lighting.glow(60, '#e8d8b8', 5, 1.4),
        screen: NT.Lighting.glow(56, '#5ae8d0', 5, 1.3),
        console: NT.Lighting.glow(120, '#c8e0ff', 6, 1.2),
        out: NT.Lighting.glow(110, '#ffd8a0', 6, 1.1),
        hero: NT.Lighting.glow(36, '#bcae9c', 4, 1.4),
        soul: NT.Lighting.glow(150, '#ff2a2a', 6, 1.15),
        eyes: NT.Lighting.glow(22, '#ff3a2a', 4, 1.4),
        beam: NT.Lighting.glow(46, '#ff3030', 4, 1.2),
      };
      g.logo.visible = false;
      g.menu.locked = true;
      g.toasts.clear();
      g.camera.y = 0;
      g.cursor.set('none');
      g.audio.music.stop(0.8);
      g.audio.ambient(true, 'roof');
      g.audio.voice.preload(['buttons', 'opened', 'huh', 'soul1', 'scream2', 'soul2', 'soulPause', 'soulThink', 'soulThink2', 'soulThink3', 'beforeRoar', 'afterRoar'].map((id) => NT.DesertScene.line(id, this.gender).voice).filter(Boolean));
      const p = this.player;
      p.control = false;
      p.state = 'scripted';
      p.facing = 1;
      p.rig.warm(['idle', 'walk', 'startle', 'press', 'dodge']);
      this.script = g.scripts.start(this.arrive());
    }

    exit() {
      this.game.audio.voice.stop();
      super.exit();
    }

    *arrive() {
      const g = this.game, p = this.player;
      p.setAnim('idle', true);
      g.fadeColor = '#000000';
      g.fade = 1;
      yield 0.3;
      g.tweens.to(g, { fade: 0 }, 0.9, { ease: Ease.inOutQuad });
      yield 0.6;
      this.startFree();
    }

    startFree() {
      const g = this.game, p = this.player;
      this.cutscene = false;
      p.control = true;
      p.toFree();
      g.tweens.to(this.hud, { show: 1 }, 0.5, { ease: Ease.outBack });
    }

    freeze() {
      const p = this.player;
      this.cutscene = true;
      p.control = false;
      p.body.vx = 0;
      p.toFree();
      p.state = 'scripted';
    }

    /** One of your lines (js/data/desert-scene.js), voiced, in the box (and waited for). */
    *say(id) {
      const L = this.line(id);
      yield () => L.done;
    }

    /** ...or just started (it goes on while other things happen). */
    line(id, hold = 0.4) {
      const def = NT.DesertScene.line(id, this.gender);
      return this.box.say({ who: 'left', text: def.text, face: def.face, voice: def.voice, dur: def.dur, auto: true, hold });
    }

    // --- the control center -------------------------------------------------------------------------

    /** Into the room: all those buttons. */
    *consoleScene() {
      this.freeze();
      const p = this.player;
      p.facing = 1;
      p.setAnim('idle', true);
      yield 0.5;
      yield* this.say('buttons');
      this.startFree();
    }

    /** One of them, any of them: and something enormous starts to move. */
    *pressScene() {
      const g = this.game, p = this.player, v = this.vfx;
      this.freeze();
      this.pressed = true;
      p.facing = 1;
      p.setAnim('press', true);
      yield 0.25;
      A.controlRoom(); // (the console's buttons are laid out when it's drawn: make sure it has been)
      const B = pick(A.BUTTONS);
      this.button = { x: HALL_END + B.x, y: B.y, col: B.col, time: 0 };
      g.audio.play('buttonPress');
      v.twinkle(this.button.x, this.button.y, 6, ['#ffffff', B.col], 4);
      yield 0.5;
      p.setAnim('idle', true);
      yield 0.35;
      // the rumble: the whole wall, opening
      g.audio.play('wallRumble');
      for (let i = 0; i < 14; i++) {
        g.camera.shake(0.55 * (1 - i / 16));
        this.flicker = 0.25;
        this.dustFall(6);
        yield 0.22;
      }
      yield 0.4;
      yield* this.say('opened');
      this.startFree();
    }

    /** Dust and grit shaken down off the ceiling. */
    dustFall(n) {
      const v = this.vfx;
      for (let i = 0; i < n; i++) v.particles.spawn({ x: this.camX + rand(0, W), y: rand(36, 60), vx: rand(-6, 6), vy: rand(30, 90), ay: 300, life: rand(0.6, 1.2), colors: ['#8a8070', '#6a6258', '#a89c88'], size: pick([1, 1, 2]), floor: FLOOR - 1, layer: 1 });
    }

    /** Heading back out: the door slams down in your face, and the lights go. Then: the black soul, and gary's. */
    *endScene() {
      const g = this.game, p = this.player, v = this.vfx, D = this.level.door;
      this.ending = true;
      this.freeze();
      // down it comes
      g.audio.play('doorSlam');
      const drop = g.tweens.to(D, { y: 0 }, 0.28, { ease: Ease.inQuad });
      yield () => drop.done;
      D.shut = true;
      g.camera.shake(0.7);
      v.dust(HALL_END, FLOOR, 14, { spread: 20, up: 20 });
      this.dustFall(10);
      p.facing = -1;
      p.setAnim('startle', true);
      yield 0.6;
      v.label(p.x, p.y - 48, '?', '#ffe27a', true);
      p.setAnim('idle', true);
      yield* this.say('huh');
      yield 0.5;
      // ...and the lights cut out
      g.audio.play('powerDown');
      for (let i = 0; i < 3; i++) {
        this.lit = 0.2;
        yield 0.07;
        this.lit = 0.8;
        yield 0.09;
      }
      this.lit = 0;
      g.tweens.to(this, { lit2: 0 }, 0.6, { ease: Ease.inQuad });
      g.audio.ambient(false);
      yield 2;
      // ...and in the dark, something's there
      yield* this.soulScene();
      yield* this.toGary(1.2);
    }

    /** Out to gary's (the fight's to come). */
    *toGary(over) {
      const g = this.game;
      g.fadeColor = '#000000';
      const out = g.tweens.to(g, { fade: 1 }, over, { ease: Ease.inQuad });
      yield () => out.done;
      g.audio.voice.stop();
      yield 0.6;
      this.leaving = true;
      this.save();
      g.states.change('reveal', { hero: this.slot, menuGone: true, arrive: true });
    }

    // --- the black soul -------------------------------------------------------------------------------

    /** A shot: 'wide' (the whole room), 'eyes' or 'soul' (in close on it). */
    shot(kind) {
      const S = this.soul;
      this.camHold = WIDE;
      if (kind === 'wide') {
        this.zoom.k = 1;
        return;
      }
      const sx = SOUL_X - WIDE;
      // (eyes: its eyes; soul: all of it; float: the bottom of it, and the floor it isn't touching)
      this.zoom = { k: 2, x: sx, y: kind === 'eyes' ? FLOOR + NT.BlackSoulArt.EYES.y : kind === 'float' ? FLOOR - 24 : FLOOR - 66 };
      if (S) S.cut = 0;
    }

    *soulScene() {
      const g = this.game, p = this.player, v = this.vfx, BS = NT.BlackSoulArt;
      this.soul = { x: SOUL_X, t: 0, eyes: 0, seen: 0, weak: 0, cut: 0, pose: { cast: 0, swell: 0, roar: 0, core: 0, orb: 0 } };
      const S = this.soul, P = S.pose;
      g.tweens.to(this.hud, { show: 0 }, 0.3);
      g.tweens.to(this, { bars: 1 }, 0.8, { ease: Ease.outQuad });
      this.shot('wide');
      yield 1.4;
      // across the room, in the dark: two red eyes
      g.audio.play('soulEyes');
      g.tweens.to(S, { eyes: 1 }, 1.2, { ease: Ease.inQuad });
      yield 1.8;
      this.shot('eyes');
      yield 2;
      this.shot('wide');
      yield 0.3;
      p.facing = 1;
      p.setAnim('startle', true);
      yield 0.5;
      yield* this.say('huh');
      yield 0.7;
      // the lights stutter back on... and there it is
      g.audio.play('lightsOn');
      for (const [k, d] of [[0.55, 0.08], [0, 0.16], [0.85, 0.07], [0.1, 0.22], [1, 0]]) {
        this.lit = k;
        this.lit2 = k;
        if (k > 0.5) S.seen = 1;
        yield d;
      }
      g.audio.ambient(true, 'roof');
      g.audio.play('soulSting');
      g.camera.shake(0.35);
      for (let i = 0; i < 18; i++) this.ember(true);
      yield 0.9;
      p.setAnim('startle', true);
      const what = this.line('soul1', 0.05);
      // ...and straight away its arm comes up at you, red light gathering in its hand
      yield 0.6;
      g.tweens.to(P, { cast: 1 }, 0.35, { ease: Ease.outQuad });
      g.tweens.to(P, { orb: 1 }, 0.7, { ease: Ease.inQuad });
      g.audio.play('soulBeamCharge');
      yield () => what.done;
      yield 0.15;
      const scream = this.line('scream2', 0.1);
      yield 0.3;
      // you dodge: down, and a dive forward under it... and it fires at where you were standing
      const aimX = p.x, aimY = p.y - 24, D = p.rig.anim('dodge');
      this.timeScale = 0.3;
      this.dodge = { from: p.body.x, landed: false };
      p.pinned = true;
      p.setAnim('dodge', true);
      yield () => p.animTick >= D.marks.dive + 3;
      // FIRE: everything stops on an impact frame, the room jolts, and the beam tears over you
      const hand = BS.HAND(P), hx = SOUL_X + hand.x, hy = FLOOR + hand.y;
      // (at full strength from the first frame after the impact frame; gone before you're up out of the roll)
      this.beam = { t: 0.05, life: 0.37, x0: hx, y0: hy, slope: (aimY - hy) / (aimX - hx), x1: DOOR_FACE };
      P.orb = 0;
      g.audio.play('impactHit');
      g.audio.play('soulBeam');
      this.impact = { t: 0, life: 0.16, x: hx, y: hy };
      this.timeScale = 0;
      g.camera.shake(1.3);
      yield () => !this.impact;
      v.flash('#ffffff', 0.3, 0.06); // (a pop: it's in slow motion, so it lasts a moment)
      this.timeScale = 0.3;
      yield () => this.beam.t >= this.beam.life;
      this.beam = null;
      g.tweens.to(this, { timeScale: 1 }, 0.4, { ease: Ease.inQuad });
      g.tweens.to(P, { cast: 0 }, 0.6, { ease: Ease.inOutQuad });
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
      yield NT.DesertScene.line('soulThink', this.gender).at.core;
      g.tweens.to(P, { core: 1 }, 0.55, { ease: Ease.inOutQuad });
      g.audio.play('soulCrackle');
      yield 1.7;
      g.tweens.to(P, { core: 0 }, 0.8, { ease: Ease.inOutQuad });
      yield () => think.done;
      yield 0.3;
      // it's off the floor (you'll have to jump)... and those spots - in the order they're said
      const at = NT.DesertScene.line('soulThink2', this.gender).at;
      const spots = () => {
        g.tweens.to(S, { weak: 1 }, 0.35, { ease: Ease.outQuad });
        g.audio.play('weakSpot');
      };
      const think2 = this.line('soulThink2', 0.3);
      if (at.float < at.spots) {
        this.shot('float');
        yield at.spots;
        this.shot('soul');
        spots();
      } else {
        yield at.spots;
        spots();
        yield at.float - at.spots;
        this.shot('float');
      }
      yield () => think2.done;
      yield 0.5;
      g.tweens.to(S, { weak: 0 }, 0.6, { ease: Ease.inQuad });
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
      this.roaring = 2.9;
      g.audio.play('soulRoar');
      g.tweens.to(P, { roar: 1 }, 0.16, { ease: Ease.outQuad });
      g.tweens.to(this, { redK: 1 }, 0.2, { ease: Ease.outQuad });
      g.camera.shake(1);
      v.flash('#ff2a2a', 0.25, 0.12);
      v.ring(SOUL_X, FLOOR - 70, 8, 260, 4, 0.7, '#ff4a3a');
      v.ring(SOUL_X, FLOOR - 70, 4, 180, 3, 0.5, '#ffffff');
      const order = SCREENS.map((s, i) => i).sort(() => Math.random() - 0.5);
      order.forEach((i, n) => this.later(0.15 + n * 0.11, () => this.breakScreen(i)));
      yield 0.7;
      const screwed = this.line('afterRoar', 0.3);
      yield () => this.roaring <= 0 && screwed.done;
      g.tweens.to(P, { roar: 0, swell: 0.3 }, 0.8, { ease: Ease.inOutQuad });
      g.tweens.to(this, { redK: 0 }, 1.1, { ease: Ease.inQuad });
      yield 1.3;
    }

    /** A screen on the wall goes: glass everywhere, sparks, dark. */
    breakScreen(i) {
      if (this.broken[i]) return;
      const v = this.vfx, s = SCREENS[i];
      this.broken[i] = true;
      this.game.audio.play('glassBreak', { pitch: rand(0.85, 1.2) });
      const cx = s.x + s.w / 2, cy = s.y + s.h / 2;
      for (let k = 0; k < 16; k++) v.particles.spawn({ x: cx + rand(-28, 28), y: cy + rand(-14, 14), vx: rand(-80, 80), vy: rand(-90, 20), ay: 520, life: rand(0.5, 1.1), colors: ['#e8f4f8', '#a8d8e0', '#5ae8d0'], size: pick([1, 1, 2]), floor: FLOOR - 1, layer: 1 });
      v.sparks(cx, cy, pick([-1, 1]), 8, ['#ffffff', '#fff27a', '#5ae8d0']);
    }

    /** A black ember coming off its fire (or a few). */
    ember(big) {
      const S = this.soul;
      this.vfx.particles.spawn({ x: S.x + rand(-34, 34), y: FLOOR - rand(50, 125), vx: rand(-12, 12), vy: -rand(18, big ? 90 : 46), life: rand(0.6, 1.3), colors: ['#24122e', '#3a1838', '#7a1426'], size: pick([1, 1, 2]), layer: 1 });
    }

    /** Hold [pause] through the scene: straight to the end of it (gary's). */
    skipSoul() {
      if (!this.soul || this.leaving || this.skipping) return;
      const g = this.game;
      this.skipping = true;
      g.scripts.stop(this.script);
      g.audio.voice.stop();
      this.box.hide();
      this.timeScale = 1;
      this.beam = null;
      this.impact = null;
      this.player.pinned = false;
      this.script = g.scripts.start(this.toGary(0.5));
    }

    // --- the world ----------------------------------------------------------------------------------

    targets() {
      return [];
    }

    inCombat() {
      return false;
    }

    interactables() {
      const list = [{ x: 44, y: FLOOR, label: 'go back outside', act: () => this.goOut() }];
      if (!this.pressed) list.push({ x: CONSOLE_X, y: FLOOR, label: 'press a button (any of them)', act: () => (this.script = this.game.scripts.start(this.pressScene())) });
      return list;
    }

    onEnemyKilled() {}

    comeRound() {} // (nothing in here can kill you)

    goOut() {
      if (this.leaving || this.cutscene) return;
      const g = this.game, self = this;
      this.leaving = true;
      this.freeze();
      g.scripts.start((function* () {
        g.fadeColor = '#000000';
        const out = g.tweens.to(g, { fade: 1 }, 0.6, { ease: Ease.inQuad });
        yield () => out.done;
        self.save();
        g.states.change('walltop', { slot: self.slot, x: NT.WallTop.OPENING_X });
      })());
    }

    recall() {
      const g = this.game, p = this.player, self = this;
      if (this.recalling || this.cutscene || this.leaving || this.ending || !p.control) {
        g.audio.play('error');
        g.toasts.show('the recall won\'t work right now.');
        return;
      }
      this.recalling = true;
      this.freeze();
      g.audio.play('recallCharge');
      g.scripts.start((function* () {
        self.vfx.add(new NT.VFX.GroundRing(p.x, p.y, 20, 0.6, '#7cf0e0', 2));
        yield 0.6;
        g.fadeColor = '#ffffff';
        const out = g.tweens.to(g, { fade: 1 }, 0.18, { ease: Ease.inQuad });
        yield () => out.done;
        self.leaving = true;
        self.save();
        g.states.change('play', { slot: self.slot, recalled: true, backTo: { state: 'walltop', params: { x: NT.WallTop.OPENING_X } } });
      })());
    }

    // --- the loop -----------------------------------------------------------------------------------

    update(dt) {
      const g = this.game, p = this.player;
      if (this.top()) return;
      // (slow motion in the scene: everything in the room but the camera and the scripts)
      const sdt = dt * this.timeScale;
      this.hintCooldown = Math.max(0, this.hintCooldown - dt);
      this.time += sdt;
      this.level.update(sdt);
      this.vfx.update(sdt);
      if (this.soul && !this.leaving && g.input.isDown('pause')) {
        this.skipHold += dt;
        if (this.skipHold >= 1) this.skipSoul();
      } else {
        this.skipHold = Math.max(0, this.skipHold - dt * 3);
      }
      if (this.hitstop > 0) {
        this.hitstop -= dt;
        p.bufferInput();
      } else {
        p.update(sdt);
        let w = 0;
        for (const pr of this.projectiles) if (pr.update(sdt)) this.projectiles[w++] = pr;
        this.projectiles.length = w;
        for (const tm of this.timers.slice()) {
          tm.t -= dt;
          if (tm.t > 0) continue;
          this.timers.splice(this.timers.indexOf(tm), 1);
          tm.fn();
        }
        this.collectArrows(sdt);
      }
      // the beats: the room, then (once you've pressed one) heading back out
      if (!this.cutscene && p.control) {
        if (!this.seenConsole && p.x > HALL_END + 60) {
          this.seenConsole = true;
          this.script = g.scripts.start(this.consoleScene());
        } else if (this.pressed && !this.ending && p.x < HALL_END + 130) {
          this.script = g.scripts.start(this.endScene());
        }
      }
      this.updateSoul(dt, sdt);
      // the shut door is in the way, once it's down
      if (this.level.door.shut && p.x < HALL_END + 16) p.body.x = HALL_END + 16;
      this.flicker = Math.max(0, this.flicker - dt);
      if (this.button) this.button.time += dt;
      this.box.update(dt);
      this.updateCamera(dt);
      this.hud.prompt = !this.cutscene && p.control ? this.promptText() : null;
      this.hud.update(dt);
    }

    /** The black soul, its beam, your dive, its charging and its roar. */
    updateSoul(dt, sdt) {
      const S = this.soul, g = this.game, v = this.vfx, p = this.player;
      if (!S) return;
      S.t += sdt;
      if (S.seen) {
        if (Math.random() < sdt * 10) this.ember(false);
        this.crackleIn -= sdt;
        if (this.crackleIn <= 0) {
          this.crackleIn = rand(0.6, 1.1);
          g.audio.play('soulCrackle');
        }
      }
      // the beam, tearing across the room at you; the door at the end of it taking it
      const B = this.beam;
      if (B) {
        B.t += sdt;
        const y1 = B.y0 + (B.x1 - B.x0) * B.slope;
        if (Math.random() < sdt * 60) v.sparks(B.x1 + 2, y1, 1, 3, ['#ffffff', '#ffb0a0', '#ff3a2a']);
        if (!B.hit && B.t > 0.04) {
          B.hit = true;
          this.scorch = 1;
          g.audio.play('soulBeamHit');
          g.camera.shake(1);
          v.burst(B.x1, y1, 14, 16, '#ffd0c0', 0.25);
          v.ring(B.x1, y1, 3, 30, 3, 0.25, '#ff6a4a');
          for (let k = 0; k < 14; k++) v.particles.spawn({ x: B.x1 + 2, y: y1, vx: rand(20, 160), vy: rand(-120, 60), ay: 400, life: rand(0.3, 0.7), colors: ['#ffffff', '#ffb0a0', '#ff3a2a'], size: pick([1, 2]), floor: FLOOR - 1, layer: 1 });
        }
      }
      this.scorch = Math.max(0.35, this.scorch - dt * 0.3) * (this.scorch > 0 ? 1 : 0);
      // the impact frame (real time: everything else is held still through it)
      if (this.impact) {
        this.impact.t += dt;
        if (this.impact.t >= this.impact.life) this.impact = null;
      }
      // the beam tearing past: the room shaking with it
      if (B && Math.random() < dt * 20) g.camera.shake(0.35);
      // your dodge: the dive forward through the air (lifted off the floor), the roll on along it, up on a knee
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
      // drawing itself up: its light pulled in from all round it, the room shaking harder and harder
      if (this.charging) {
        const k = S.pose.swell;
        for (let i = 0; i < 3; i++) {
          if (Math.random() > sdt * 40) continue;
          const a = rand(0, Math.PI * 2), r = rand(70, 150), x = SOUL_X + Math.cos(a) * r, y = FLOOR - 70 + Math.sin(a) * r * 0.6;
          v.particles.spawn({ x, y, vx: (SOUL_X - x) * 2.2, vy: (FLOOR - 70 - y) * 2.2, life: 0.45, colors: ['#ff3a2a', '#ff8a6a', '#7a1426'], size: 1, layer: 1 });
        }
        if (Math.random() < dt * 12) g.camera.shake(0.06 + k * 0.3);
        if (Math.random() < dt * 4 * k) this.dustFall(2);
      }
      // the roar: everything shaking, red, dust down off the ceiling, the lights stuttering
      if (this.roaring > 0) {
        this.roaring -= dt;
        if (Math.random() < dt * 14) g.camera.shake(0.5 + 0.5 * Math.min(1, this.roaring));
        if (Math.random() < dt * 10) this.dustFall(4);
        if (Math.random() < dt * 6) this.flicker = 0.12;
        if (Math.random() < dt * 6) v.sparks(CONSOLE_X + rand(-220, 220), 186, pick([-1, 1]), 5, ['#ffffff', '#fff27a', '#ff9a3a']);
      }
      if (S.cut !== undefined) S.cut += dt;
    }

    updateCamera(dt) {
      const p = this.player;
      if (this.camHold !== null) {
        this.camX = this.camHold;
        return;
      }
      const look = p.control ? p.facing * 36 : 0;
      const want = clamp(p.x - W / 2 + look, 0, ROOM_END - W);
      this.camX += (want - this.camX) * Math.min(1, dt * 4.5);
    }

    // --- drawing ----------------------------------------------------------------------------------

    renderWorld(ctx) {
      if (this.impact) {
        this.renderImpact(ctx);
        return;
      }
      // a close shot: the room drawn as ever, then a part of it blown up (2x: still crisp)
      if (this.zoom.k > 1) {
        const z = this.zctx, k = this.zoom.k, w = W / k, h = H / k;
        z.fillStyle = '#000000';
        z.fillRect(0, 0, W, H);
        this.renderRoom(z);
        const x0 = Math.round(clamp(this.zoom.x - w / 2, 0, W - w)), y0 = Math.round(clamp(this.zoom.y - h / 2, 0, H - h));
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(this.zoomBuf, x0, y0, w, h, 0, 0, W, H);
      } else {
        this.renderRoom(ctx);
      }
      // the roar: everything red
      if (this.redK > 0.01) {
        const k = this.redK * (0.85 + 0.15 * Math.sin(this.time * 30));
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

    renderRoom(ctx) {
      const cam = this.game.camera, p = this.player;
      const camX = Math.round(this.camX), sx = Math.round(cam.shakeX), sy = Math.round(cam.shakeY);
      const ox = -camX + sx, oy = sy;
      // the hall, a stretch at a time, its side doors, the way in, the room at the end
      const seg = A.hallSegment();
      for (let x = 60; x < HALL_END; x += A.SEG) {
        if (x + ox > W || x + A.SEG + ox < 0) continue;
        ctx.drawImage(seg, 0, 0, Math.min(A.SEG, HALL_END - x), H, x + ox, oy, Math.min(A.SEG, HALL_END - x), H);
      }
      for (let i = 0, x = 400; x < HALL_END - 100; x += 380, i++) ctx.drawImage(A.sideDoor(i), x + ox, FLOOR - 84 + oy);
      ctx.drawImage(A.entrance(), -20 + ox, oy);
      ctx.drawImage(A.controlRoom(), HALL_END + ox, oy);
      // the monitors: lit, showing static (dimming out with everything else) - or smashed
      SCREENS.forEach((s, i) => {
        const x = s.x + ox, y = s.y + oy;
        if (x > W || x + 64 < 0) return;
        if (this.broken[i]) {
          ctx.drawImage(crackedScreen(i), x, y);
          return;
        }
        if (this.lit2 <= 0.05) return;
        for (let k = 0; k < 14; k++) {
          ctx.fillStyle = 'rgba(90, 232, 208, ' + (0.15 + Math.random() * 0.25) * this.lit2 + ')';
          ctx.fillRect(x + ((k * 23 + Math.floor(this.time * 30) * 7) % 62), y + ((k * 11 + Math.floor(this.time * 24) * 5) % 36), 2, 1);
        }
      });
      // the button you pressed, lit
      if (this.button && this.lit2 > 0.05) {
        const on = Math.floor(this.button.time * 4) % 2 === 0;
        ctx.fillStyle = on ? '#ffffff' : this.button.col;
        ctx.fillRect(Math.round(this.button.x - 3 + ox), Math.round(this.button.y - 2 + oy), 6, 5);
      }
      // the blast door, up in its slot or down (scorched, once the beam's hit it)
      const D = this.level.door;
      ctx.drawImage(A.blastDoor(), HALL_END - 13 + ox, Math.round(D.y + oy));
      if (this.scorch > 0 && this.soul) {
        const by = Math.round(this.beamY(DOOR_FACE) + oy), bx = HALL_END - 13 + ox;
        ctx.fillStyle = '#16100e';
        ctx.fillRect(bx + 14, by - 4, 12, 9);
        ctx.fillRect(bx + 17, by - 7, 7, 15);
        ctx.fillStyle = 'rgba(255, 120, 60, ' + (0.6 * this.scorch).toFixed(3) + ')';
        ctx.fillRect(bx + 18, by - 2, 5, 4);
      }
      // the black soul (the room's light on it: in the dark it's only more dark)
      const S = this.soul;
      if (S && S.seen) {
        const f = NT.BlackSoulArt.frame(S.pose, S.t), bob = Math.round(Math.sin(S.t * 2.2) * 2);
        ctx.drawImage(f.canvas, Math.round(S.x - f.ax + ox), Math.round(FLOOR - f.ay + oy + bob));
      }
      for (const a of this.floorArrows) a.render(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'back');
      for (const pr of this.projectiles) pr.render(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'trail');
      p.render(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'front');
      this.renderLight(ctx, ox, oy);
      // what gives off its own light: its eyes and fire, the beam
      if (S && S.eyes > 0.01) {
        const gl = NT.BlackSoulArt.glow(S.pose, S.t), bob = Math.round(Math.sin(S.t * 2.2) * 2);
        ctx.save();
        ctx.globalAlpha = S.eyes;
        ctx.drawImage(gl.canvas, Math.round(S.x - gl.ax + ox), Math.round(FLOOR - gl.ay + oy + bob));
        ctx.restore();
      }
      if (this.beam) this.renderBeam(ctx, ox, oy);
      // its weak spots, once you've seen them: each ringed, pulsing
      if (S && S.weak > 0.02) {
        const bob = Math.round(Math.sin(S.t * 2.2) * 2);
        ctx.save();
        ctx.globalAlpha = S.weak;
        NT.BlackSoulArt.WEAK.forEach((w, i) => {
          const cx = Math.round(S.x + w.x + ox), cy = Math.round(FLOOR + w.y + oy + bob), r = 5 + Math.round(1.5 + 1.5 * Math.sin(S.t * 8 + i * 2));
          ctx.fillStyle = '#ffe2d8';
          for (let k = 0; k < 24; k++) {
            const a = (k / 24) * Math.PI * 2;
            ctx.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 1, 1);
          }
          for (const [dx, dy] of [[-r - 3, 0], [r + 2, 0], [0, -r - 3], [0, r + 2]]) ctx.fillRect(cx + dx, cy + dy, dx ? 2 : 1, dy ? 2 : 1);
          ctx.fillStyle = '#ff3a2a';
          ctx.fillRect(cx - 1, cy - 1, 2, 2);
        });
        ctx.restore();
      }
      p.renderGlow(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'glow');
      p.renderMeter(ctx, ox, oy);
    }

    /**
     * The impact frame, the instant it fires: the room gone to stark black and white - lines bursting out from its
     * hand, you and it as flat shapes, the beam - and then the same, flipped. A few frames, everything held still.
     */
    renderImpact(ctx) {
      const I = this.impact, flip = I.t > I.life * 0.5, cam = this.game.camera, p = this.player, S = this.soul;
      const ink = flip ? '#f6f0ea' : '#060406', paper = flip ? '#060406' : '#f6f0ea', hot = flip ? '#ff2a2a' : '#c40c18';
      const camX = Math.round(this.camX), ox = -camX + Math.round(cam.shakeX), oy = Math.round(cam.shakeY);
      ctx.fillStyle = ink;
      ctx.fillRect(0, 0, W, H);
      // lines bursting out from its hand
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
      // it, and you, as flat shapes
      if (S) {
        const f = NT.BlackSoulArt.frame(S.pose, S.t), bob = Math.round(Math.sin(S.t * 2.2) * 2);
        ctx.drawImage(flatShape(f.canvas, flip ? paper : hot), Math.round(S.x - f.ax + ox), Math.round(FLOOR - f.ay + oy + bob));
      }
      p.rig.drawFrame(ctx, p.rig.silhouette(p.currentFrame(), paper), p.x + ox, p.y + oy);
      // the beam, thick, right through it all
      const B = this.beam;
      if (B) {
        for (let x = Math.floor(Math.min(B.x0, B.x1)); x <= Math.max(B.x0, B.x1); x++) {
          const y = B.y0 + (x - B.x0) * B.slope, sx = x + ox;
          if (sx < 0 || sx > W) continue;
          ctx.fillStyle = hot;
          ctx.fillRect(sx, Math.round(y - 6 + oy), 1, 12);
          ctx.fillStyle = paper;
          ctx.fillRect(sx, Math.round(y - 2 + oy), 1, 4);
        }
      }
    }

    /** Where the beam is at x (on its line from its hand). */
    beamY(x) {
      const B = this.beam || this.lastBeam;
      if (this.beam) this.lastBeam = this.beam;
      return B ? B.y0 + (x - B.x0) * B.slope : FLOOR - 30;
    }

    /** The beam: red, a white-hot core, a column at a time (so it stays crisp), flaring on and burning off. */
    renderBeam(ctx, ox, oy) {
      const B = this.beam, k = B.t < 0.05 ? B.t / 0.05 : Math.max(0, 1 - (B.t - B.life * 0.6) / (B.life * 0.4));
      if (k <= 0) return;
      const t = Math.min(B.x0, B.x1), u = Math.max(B.x0, B.x1);
      const outer = Math.max(1, Math.round(9 * k)), mid = Math.max(1, Math.round(5 * k)), core = Math.max(1, Math.round(2 * k));
      for (let x = Math.floor(t); x <= u; x++) {
        const y = B.y0 + (x - B.x0) * B.slope + Math.sin(x * 0.4 + this.time * 60) * 0.6;
        const sx = x + ox;
        if (sx < -2 || sx > W + 2) continue;
        ctx.fillStyle = 'rgba(160, 10, 24, 0.75)';
        ctx.fillRect(sx, Math.round(y - outer / 2 + oy), 1, outer);
        ctx.fillStyle = '#ff3030';
        ctx.fillRect(sx, Math.round(y - mid / 2 + oy), 1, mid);
        ctx.fillStyle = '#ffe2d8';
        ctx.fillRect(sx, Math.round(y - core / 2 + oy), 1, core);
      }
    }

    renderLight(ctx, ox, oy) {
      const L = this.light, k = this.lit * (this.flicker > 0 ? 0.55 + Math.random() * 0.45 : 1);
      L.begin(k > 0.01 ? '#3a3640' : '#020203');
      L.add(this.glow.out, 20 + ox, FLOOR - 50 + oy, k > 0.01 ? 1 : 0); // (the storm through the way in)
      for (const x of LAMPS) {
        if (x + ox < -80 || x + ox > W + 80) continue;
        const buzz = Math.sin(this.time * 50 + x) > 0.97 ? 0.6 : 1; // one buzzing now and then
        L.add(this.glow.lamp, x + ox, 70 + oy, 0.85 * k * buzz);
        L.add(this.glow.pool, x + ox, FLOOR - 10 + oy, 0.5 * k * buzz);
      }
      SCREENS.forEach((s, i) => {
        if (!this.broken[i]) L.add(this.glow.screen, s.x + 35 + ox, s.y + 47 + oy, 0.55 * this.lit2 / 2);
      });
      L.add(this.glow.console, CONSOLE_X + ox, 220 + oy, 0.8 * this.lit2);
      if (this.lit > 0.01) L.add(this.glow.hero, this.player.x + ox, this.player.y - 16 + oy, 0.6);
      // the black soul: a red light off it (stronger as it charges, and roars), its eyes in the dark
      const S = this.soul;
      if (S) {
        const ey = FLOOR + NT.BlackSoulArt.EYES.y + oy;
        L.add(this.glow.eyes, S.x + ox, ey, 0.6 * S.eyes);
        if (S.seen) L.add(this.glow.soul, S.x + ox, FLOOR - 70 + oy, 0.3 + S.pose.swell * 0.4 + S.pose.roar * 0.5);
        if (S.pose.orb > 0.05) {
          const h = NT.BlackSoulArt.HAND(S.pose);
          L.add(this.glow.beam, S.x + h.x + ox, FLOOR + h.y + oy, S.pose.orb);
        }
      }
      if (this.beam) for (let x = Math.min(this.beam.x0, this.beam.x1); x < Math.max(this.beam.x0, this.beam.x1); x += 40) L.add(this.glow.beam, x + ox, this.beam.y0 + (x - this.beam.x0) * this.beam.slope + oy, 0.9);
      L.apply(ctx);
    }

    renderUI(ctx) {
      const g = this.game, K = NT.UITheme.COLORS, font = NT.Fonts.small;
      // the cutscene's black bars
      if (this.bars > 0) {
        const h = Math.round(BARS * this.bars);
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, W, h);
        ctx.fillRect(0, H - h, W, h);
      }
      this.hud.render(ctx);
      this.box.render(ctx);
      if (this.soul && !this.leaving && (this.soul.t < 5 || this.skipHold > 0)) {
        const key = NT.Keybinds.label(g.keybinds.get('pause')[0]);
        font.draw(ctx, 'hold [' + key + '] to skip', W - 8, 6, { color: this.skipHold > 0 ? K.paper : '#8a7a98', align: 'right', shadow: K.ink, shadowX: 0, shadowY: 1 });
        if (this.skipHold > 0) {
          ctx.fillStyle = K.panelDark;
          ctx.fillRect(W - 68, 17, 60, 3);
          ctx.fillStyle = K.gold;
          ctx.fillRect(W - 68, 17, Math.round(60 * Math.min(1, this.skipHold)), 3);
        }
      }
      for (const s of g.screens.list) if (s !== g.menu) s.render(ctx);
    }

    key(code) {
      const kb = this.game.keybinds;
      if (this.top()) {
        super.key(code);
        return;
      }
      if (this.leaving) return;
      if (this.cutscene) {
        const advance = kb.matches('interact', code) || kb.matches('attack', code) || kb.matches('jump', code) || code === 'Enter' || code === 'NumpadEnter' || code === 'Space';
        if (advance && this.box.busy && !this.soul) this.box.advance(); // (the black soul's scene runs on its own)
        return;
      }
      super.key(code);
    }

    pointerDown(x, y) {
      if (this.top()) super.pointerDown(x, y);
      else if (this.cutscene && this.box.busy && !this.soul) this.box.advance();
    }
  }

  Object.assign(RoofState, { HALL_END, ROOM_END, CONSOLE_X, SOUL_X, SCREENS, RoofLevel });
  NT.RoofState = RoofState;
})(window.NT);
