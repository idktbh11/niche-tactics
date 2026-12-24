/*
 * CaveState: the frostlands' cave (in from the blizzard: js/game/play/frost-end.js). The cave itself is
 * js/game/play/cave.js; the goblins and the crowd, js/game/play/cave-foes.js; your lines, js/data/frost-scene.js.
 *
 *   in          in from the left, out of the wind (there's still snow blowing in at the mouth behind you). It's dark -
 *               but there are torches on the walls, and they're blue ("why are blue torches here?").
 *   ambushed    a little way in, frost goblins drop on you from the roof (LOTS[0]). Further on there are more, standing
 *               about; about halfway, an ambush from both sides - down from the roof ahead of you, and out of a tunnel
 *               behind you.
 *   the ring    in a high chamber the goblins have a ring, and a crowd all round it ("there's more of them?"). In you go
 *               and it closes behind you:
 *               three waves (WAVES: beat 4, then 8, then 12), fighters jumping in over the crowd a few at a time, the
 *               crowd cheering them on (and booing you) - to their music (Goblin Wave). The ring's goblins are worth no
 *               experience. Knocked out, the wave starts again. Win the third and the crowd runs for it.
 *   the camp    past the ring, their camp, left empty (they ran). In the open tent there's a chest, and in the chest a
 *               winter coat: on it goes, hood and all (snow and ice can't hurt you in it, and out in the snowstorm you
 *               walk as you would anywhere: js/game/play/player.js, js/game/states/frost-state.js).
 *   the cell    past the camp, a cell in the back wall with a padlock on it ("a lock. great.", once you're up at it).
 *               Mash [space] at it: tugging, punching, kicking, getting nowhere ("come on!") - until one last go at it,
 *               and on the "ha" the lock and the door go together (the break is timed on the recording:
 *               js/data/frost-scene.js breakIn.at). Then, at the wreck of it: "stupid lock!". In you go: the black
 *               bars come in, it goes black - and the cutscene of what's in there (js/game/films/cell-film.js: the
 *               torches coming on by themselves, and a girl chained up on the far wall); then the talk with her,
 *               vuka (js/game/states/cell-state.js). Walk out of the cell and you come back out here, where its door
 *               was (outOfCell). In again after that, it's no cutscene and no talk: just the cell, and her.
 *   out         walk back out of the mouth (left, past Cave.EXIT_X) and you're out in the blizzard again.
 *
 * story.cavern is set the first time you're in here, story.inCave while you are (a save continued starts in here: inside
 * the mouth, a little way short of the ring once all three lots are dead, past the ring, by the tent, or by the cell - as
 * far as you'd got); story.ring once the ring's won, story.coat once the coat's yours, story.jail once the cell's open
 * (and story.vuka, once the talk in there's had).
 * Every frame of yours is drawn on the way in (it's dark yet), and the goblins' a few at a time after (warmQueue). Goblins killed outside the ring stay dead (k<lot>.<n>);
 * knocked out, you come round short of the first lot you hadn't finished, and they're all back. Hold [pause] to skip a
 * cutscene. The facility recall works in here (not in the ring), and brings you back to the same spot.
 */
(function (NT) {
  'use strict';

  const { Ease, clamp, rand, pick, approach } = NT.Utils;
  const W = NT.Config.width, H = NT.Config.height;
  const Cv = NT.Cave, A = NT.CaveArt, F = NT.CaveFoes;
  const FLOOR = Cv.FLOOR;
  const ICEBITS = ['#ffffff', '#e6f8ff', '#a6d8f4', '#68a4d8'];

  // what's where: a lot each, set off when you get to `at`. Each goblin: [kind, how it comes (drop: down from the roof;
  // tunnel: running out of the one at x; null: standing about, there before you get to them), x]
  const LOTS = [
    { at: 290, foes: [['club', 'drop', 384], ['spear', 'drop', 430], ['thrower', 'drop', 498]] },
    { at: 860, standing: true, foes: [['thrower', null, 1012], ['club', null, 1048], ['club', null, 1084]] },
    { at: 1560, foes: [['club', 'drop', 1652], ['spear', 'drop', 1700], ['club', 'tunnel', 1386], ['thrower', 'tunnel', 1386]] },
  ];
  // the ring: how many to beat each wave, how many of them in it at once, and what they are
  const WAVES = [4, 8, 12];
  const AT_ONCE = [2, 3, 4];
  const WAVE_KINDS = [['club', 'spear'], ['club', 'spear', 'thrower'], ['club', 'club', 'spear', 'thrower']];
  // at the lock: what you do each time you mash (and what it sounds like)
  const ACTIONS = [['lockTug', 'lockRattle'], ['lockTug', 'lockRattle'], ['lockPunch', 'lockClank'], ['lockTug', 'lockRattle'], ['lockKick', 'lockKick'], ['lockShake', 'lockRattle'], ['lockPunch', 'lockClank'], ['lockShoulder', 'lockKick']];
  const MASH = { step: 0.025, decay: 0.05, comeOn: 0.4 }; // how far each go gets you, how fast it slips back, when you say "come on!"
  const LOCK_AT = Cv.CELL_X0 + A.CELL.hasp.x; // (the padlock)
  const LOCK_Y = Cv.CELL_Y0 + A.CELL.hasp.y + 6;
  const STAND = LOCK_AT - 10; // (where you stand to get at it)
  // the cave's name and what it says under it (its lines are the frostlands': NT.FrostScene)
  const SCENE = Object.assign({}, NT.FrostScene, { title: 'the ice cave', about: ['out of the wind, at least.'] });
  // the goblins' animations (their rigs carry all of yours too: never drawn), the ring's crowd's, and each kind's attack
  const FIGHT = ['idle', 'walk', 'run', 'jumpUp', 'jumpFall', 'land', 'flail', 'collapse', 'taunt', 'drop', 'hurt', 'lie', 'standUp'];
  const MOVES = { club: ['swingWind', 'swing'], spear: ['jabWind', 'jab'], thrower: ['scoop', 'throw'] };
  const CHEER = ['bounce', 'cheer', 'jeer', 'gasp', 'flee'];
  const KO_LINES = ['flattened by goblins. when you come round, they\'re back where they were.', 'down. you can hear them giggling somewhere.'];
  const RING_KO = ['knocked out in the ring. the crowd loves it. the wave starts again.', 'down. the crowd goes wild. again, then.'];

  class CaveState extends NT.BiomeState {
    /** params: { slot, arrive (in from the blizzard), fromCell (back out of the cell), x (back by the recall), recalled } */
    enter(params) {
      const g = this.game;
      this.scene = SCENE;
      this.slot = params.slot;
      this.hero = new NT.Hero(params.slot);
      this.gender = this.slot.gender;
      const st = this.hero.story;
      // where this picks up: in at the mouth, back where the recall took you from, or as far as you'd got (all three
      // lots beaten: a little way short of the ring)
      const lotsDone = LOTS.every((L, i) => this.lotDone(i));
      let x = st.jail ? Cv.CELL_AT - 34 : st.coat ? Cv.TENT_AT + 36 : st.ring ? Cv.RING.x1 + 70 : lotsDone ? Cv.RING.enter - 160 : Cv.START_X;
      if (params.x != null) x = clamp(params.x, 24, A.END - 40);
      if (params.arrive) x = 18;
      if (params.fromCell) x = Cv.CELL_AT;
      this.level = new Cv(g, x);
      if (st.jail) Object.assign(this.level.cell, { door: 'down', lock: false });
      this.vfx = new NT.VFX(g);
      this.vfx.dustColor = ['#c2d2ec', '#9db0d6', '#7a8db8'];
      this.vfx.debrisColor = ['#ffffff', '#c2d2ec', '#7a8db8'];
      this.sounds = { step: 'snowStep', land: 'snowLand' }; // (snow blown in over packed ice)
      this.phase = 'free';
      this.time = 0;
      this.hitstop = 0;
      this.slow = 0;
      this.projectiles = [];
      this.floorArrows = [];
      this.timers = [];
      this.pickups = [];
      this.foes = [];
      this.bits = []; // pieces flying (the padlock, the door)
      this.kills = 0;
      this.noBarks = false; // (the goblins chatter)
      this.lots = LOTS.map((L, i) => ({ spawned: false, met: false, done: this.lotDone(i) }));
      this.ring = { phase: st.ring ? 'done' : 'off', wave: 0, kills: 0, sent: 0, next: 0, timer: 0, banner: null };
      this.crowd = st.ring ? [] : this.buildCrowd();
      this.room = null; // inside the tent ('tent'), or not
      this.chest = st.coat ? 'empty' : 'shut';
      this.lockGame = null; // at the padlock: { progress, step, said, final }
      this.lockSeen = false;
      this.beat = null; // the cutscene that's on, if any (what skip() skips)
      this.cam = null;
      this.pAlpha = 1; // (you, going into the cell)
      this.bars = 0; // (the cutscene's black bars, coming in as you go in there)
      this.player = new NT.Player(this, this.hero, x, FLOOR);
      this.lastHp = this.player.hp;
      this.hud = new NT.HUD(this);
      this.camX = this.cameraFor(x);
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
      this.title = null;
      this.cues = [];
      this.cueLine = null;
      this.breathTimer = 1.5;
      this.dripTimer = rand(3, 6);
      this.wasGusting = false;
      this.box = new NT.DialogueBox(g, {
        left: { name: this.slot.name, portrait: (face, talking) => NT.Portraits.player(this.slot, face, talking, { blanket: this.hero.story.blanket, coat: this.hero.coated }) },
      });
      g.logo.visible = false;
      g.menu.locked = true;
      g.toasts.clear();
      g.camera.y = 0;
      g.cursor.set('none');
      g.audio.voice.preload(NT.FrostScene.files(this.gender));
      g.audio.music.stop(0.4);
      g.audio.ambient(true, 'cave');
      g.audio.wind(0);
      const p = this.player;
      p.control = false;
      p.state = 'scripted';
      p.facing = 1;
      // every frame of yours drawn now (it's dark yet: you'd see the hitch otherwise)
      p.rig.warm();
      this.heroWarm = [];
      // the goblins' (none past the ring): the first lot's now, the rest one animation a frame from here on, the
      // fighting first and the crowd's after
      this.warmQueue = [];
      if (!st.ring) {
        const rigs = [];
        for (const tint of [0, 1, 2, 3]) for (const kind of ['club', 'spear', 'thrower']) rigs.push([kind, tint]);
        for (const [kind, tint] of rigs) for (const name of FIGHT.concat(MOVES[kind])) this.warmQueue.push([kind, tint, name]);
        for (const [kind, tint] of rigs) for (const name of CHEER) this.warmQueue.push([kind, tint, name]);
        if (!this.lotDone(0)) LOTS[0].foes.forEach(([kind], j) => NT.CaveFoesArt.rig(kind, j % 4).warm(FIGHT.concat(MOVES[kind])));
      }
      this.script = g.scripts.start(params.arrive ? this.arrive() : params.fromCell ? this.outOfCell() : this.resume(!!params.recalled));
    }

    exit() {
      this.game.audio.music.stop(0.6);
      super.exit();
    }

    // --- getting here ---------------------------------------------------------------------------

    /** In from the blizzard: out of the wind, in the dark - and the torches are blue. */
    *arrive() {
      const g = this.game, p = this.player, st = this.hero.story, first = !st.cavern;
      this.beat = 'arrive';
      g.fadeColor = '#000000';
      g.fade = 1;
      st.cavern = true;
      st.inCave = true;
      this.save();
      p.pinned = true;
      p.facing = 1;
      p.setAnim('walk', true);
      p.animRate = 0.7;
      g.tweens.to(g, { fade: 0 }, 0.9, { ease: Ease.outQuad });
      while (p.x < Cv.START_X - 0.5) {
        p.body.x = approach(p.body.x, Cv.START_X, 0.9);
        yield null;
      }
      p.pinned = false;
      p.animRate = 1;
      p.setAnim('idle', true);
      this.breathe(3);
      yield 0.5;
      if (first) {
        // in the dark... and the light's blue
        p.facing = -1;
        yield 0.5;
        p.facing = 1;
        yield 0.4;
        this.vfx.label(p.x, p.y - 48, '?', '#ffe27a', true);
        yield* this.say('torches', { hold: 0.4 });
        this.title = { time: 0 };
        g.audio.play('areaReveal');
        yield 0.5;
      }
      this.beat = null;
      this.startFree();
    }

    /** Back in here (a save continued, or back from the facility by the recall): just you, where you were. */
    *resume(recalled) {
      const g = this.game, p = this.player, v = this.vfx;
      p.setAnim('idle', true);
      this.hero.story.inCave = true;
      if (recalled) {
        g.fadeColor = '#ffffff';
        g.fade = 1;
        yield 0.12;
        g.audio.play('recallArrive');
        g.tweens.to(g, { fade: 0 }, 0.5, { ease: Ease.outQuad, onComplete: () => (g.fadeColor = '#000000') });
        v.add(new NT.VFX.GroundRing(p.x, p.y, 26, 0.5, '#7cf0e0', 2));
        v.twinkle(p.x, p.y - 20, 16, ['#ffffff', '#7cf0e0'], 12);
        yield 0.4;
      } else {
        g.fadeColor = '#000000';
        g.fade = 1;
        yield 0.3;
        g.tweens.to(g, { fade: 0 }, 0.8, { ease: Ease.inOutQuad });
        this.title = { time: 0 };
        yield 0.5;
      }
      this.startFree();
    }

    /** Back out of the cell (js/game/states/cell-state.js): out of the dark where its door was - the way you went in, backwards. */
    *outOfCell() {
      const g = this.game, p = this.player;
      this.freeze('fromCell');
      this.hero.story.inCave = true;
      g.fadeColor = '#000000';
      g.fade = 1;
      this.pAlpha = 0;
      p.pinned = true;
      p.body.y = FLOOR - 4;
      p.facing = -1;
      p.setAnim('walk', true);
      p.animRate = 0.6;
      yield 0.2;
      g.tweens.to(g, { fade: 0 }, 0.7, { ease: Ease.outQuad });
      g.audio.play('caveIn');
      g.tweens.to(this, { pAlpha: 1 }, 0.9, { ease: Ease.outQuad });
      const down = g.tweens.to(p.body, { y: FLOOR }, 0.9);
      yield () => down.done;
      p.pinned = false;
      p.animRate = 1;
      p.setAnim('idle', true);
      yield null; // (a step on the floor first: nothing checked it was under you while you were moved)
      this.beat = null;
      this.startFree();
    }

    startFree() {
      const g = this.game, p = this.player;
      this.cutscene = false;
      p.control = true;
      p.invuln = Math.min(p.invuln, 0.5);
      p.toFree();
      g.tweens.to(this.hud, { show: 1 }, 0.5, { ease: Ease.outBack });
    }

    /** A beat starts: you're stopped there and then (nothing can touch you while it's on). */
    freeze(beat) {
      const p = this.player;
      this.beat = beat;
      this.cutscene = true;
      this.tip = null;
      p.control = false;
      p.body.vx = 0;
      p.toFree();
      p.state = 'scripted';
      p.invuln = 1e9;
    }

    /** ...and it's over: yours again. */
    release() {
      const p = this.player;
      this.beat = null;
      this.cutscene = false;
      p.invuln = 0.5;
      p.control = true;
      p.animRate = 1;
      p.toFree();
    }

    /** Your breath, a little cloud of it (it's cold in here too). */
    breathe(n = 2) {
      const p = this.player, m = p.at(5, -33);
      for (let i = 0; i < n; i++) this.vfx.particles.spawn({ x: m.x + p.facing * rand(0, 3), y: m.y + rand(-1, 1), vx: p.facing * rand(6, 16) - 4, vy: -rand(4, 12), drag: 1.2, life: rand(0.6, 1.1), colors: ['#ffffff', '#eef3fa', '#dfe7f2'], size: pick([1, 2]), layer: 1 });
    }

    // --- the goblins ------------------------------------------------------------------------------

    /** Is a lot done for good (every one of it killed)? */
    lotDone(i) {
      return LOTS[i].foes.every((f, j) => this.hero.killed.has('k' + i + '.' + j));
    }

    /** A lot turns up: down from the roof, out of the tunnel, or there already, standing about. All but the ones killed. */
    spawnLot(i) {
      const L = LOTS[i], S = this.lots[i], p = this.player;
      if (S.spawned) return;
      S.spawned = true;
      let tunnel = 0;
      L.foes.forEach(([kind, how, x], j) => {
        const id = 'k' + i + '.' + j;
        if (this.hero.killed.has(id)) return;
        const make = (o) => {
          const e = new F.Goblin(this, Object.assign({ kind, tint: (i * 3 + j) % 4 }, o));
          e.killId = id;
          e.lot = i;
          this.foes.push(e);
          return e;
        };
        if (how === 'drop') {
          this.later(j * 0.12, () => make({ x, y: A.ceilAt(x) + 10, enter: 'drop', facing: p.x < x ? -1 : 1 }));
        } else if (how === 'tunnel') {
          this.later(tunnel++ * 0.45, () => make({ x, enter: 'run', dark: true, facing: p.x < x ? -1 : 1, runFor: 0.7 }));
        } else {
          make({ x, facing: j % 2 ? -1 : 1 }); // (standing about, chatting: facing each other)
        }
      });
    }

    /** Ice trickling down from the roof over x: something's up there. */
    trickle(x) {
      const v = this.vfx, top = A.ceilAt(x) + 4;
      for (let i = 0; i < 9; i++) v.particles.spawn({ x: x + rand(-7, 7), y: top + rand(0, 4), vx: rand(-8, 8), vy: rand(30, 110), ay: 420, life: rand(0.7, 1.1), colors: ICEBITS, size: 1, floor: FLOOR - 1, bounce: 0.2, layer: 1 });
    }

    /** A lot's beat: an ambush (from the roof; from both sides), or more of them, standing about ahead (no line: you
     *  save "there's more of them?" for the ring). */
    *lotScene(i) {
      const L = LOTS[i], g = this.game, p = this.player, v = this.vfx;
      this.freeze('lot');
      this.beatLot = i;
      if (L.standing) {
        // there they are: they turn and see you
        this.spawnLot(i);
        for (const e of this.foes) if (e.lot === i && !e.dead) e.facing = p.x < e.x ? -1 : 1;
        g.audio.play('goblinCackle');
        for (const e of this.foes) if (e.lot === i && !e.dead) v.label(e.x, e.y - 42, '!', '#ffd23a', true);
        yield 0.8;
        for (const e of this.foes) if (e.lot === i && !e.dead) e.alert(true);
        yield 0.3;
      } else {
        // something up there... and down they come
        for (const [, how, x] of L.foes) if (how === 'drop') this.trickle(x);
        g.audio.play('iceTrickle');
        yield 0.45;
        this.spawnLot(i);
        g.audio.play('goblinYell');
        p.setAnim('startle', true);
        v.label(p.x, p.y - 48, '!', '#ffe27a', true);
        yield 0.75;
        if (L.foes.some(([, how]) => how === 'tunnel')) {
          // ...and behind you
          g.audio.play('goblinCackle', { pitch: 0.85 });
          p.facing = -1;
          v.label(p.x, p.y - 48, '!?', '#ffe27a', true);
          yield 0.7;
          p.facing = 1;
          yield 0.2;
        } else {
          yield 0.45;
        }
      }
      this.beatLot = null;
      this.release();
    }

    /** Everything in here: the lots, the ring's fighters - and you, kept from walking about inside them. */
    updateFoes(dt) {
      let w = 0;
      for (const e of this.foes) {
        e.update(dt);
        if (!e.gone) this.foes[w++] = e;
      }
      this.foes.length = w;
      this.separate();
    }

    targets() {
      const out = [];
      for (const e of this.foes) if (!e.dead && !e.gone && !e.hidden) out.push(e);
      return out;
    }

    inCombat() {
      const p = this.player;
      return this.foes.some((e) => !e.dead && !e.gone && e.alerted && Math.abs(e.x - p.x) < 340);
    }

    /** Something went down: out of the ring, experience (and maybe a lot done for good); in it, one more for the wave. */
    onEnemyKilled(e) {
      if (e.ring) {
        this.ringKill(e);
        return;
      }
      super.onEnemyKilled(e);
      if (e.lot !== undefined) this.lots[e.lot].done = this.lotDone(e.lot);
    }

    // --- the ring --------------------------------------------------------------------------------

    ringMid() {
      return Cv.RING.x;
    }

    /** The crowd round the ring: a row behind it, its walls either side (the left one steps in once you're in), and a few right by the camera. */
    buildCrowd() {
      const R = Cv.RING, kinds = ['club', 'spear', 'thrower'], out = [];
      let i = 0;
      for (let x = R.x0 - 56; x <= R.x1 + 56; x += 20 + (i % 3) * 3, i++) {
        out.push(new F.Crowd(this, { kind: kinds[i % 3], tint: (i * 7) % 4, x: x + rand(-3, 3), y: FLOOR - 9 - (i % 2) * 3, row: 'back', facing: x < R.x ? 1 : -1 }));
      }
      for (let k = 0; k < 3; k++) {
        out.push(new F.Crowd(this, { kind: kinds[(k + 1) % 3], tint: k, x: R.x1 + 7 + k * 14, y: FLOOR, row: 'side', facing: -1 }));
        const gate = new F.Crowd(this, { kind: kinds[k], tint: 3 - k, x: R.x0 - 92 + k * 16, y: FLOOR - 8, row: 'back', facing: 1 });
        gate.gate = { x: R.x0 - 7 - k * 14 };
        out.push(gate);
      }
      for (let x = R.x0 - 20, k = 0; x <= R.x1 + 30; x += 50, k++) {
        out.push(new F.Crowd(this, { kind: kinds[k % 3], tint: (k * 3) % 4, x: x + rand(-6, 6), y: H + 10, row: 'front', facing: x < R.x ? 1 : -1 }));
      }
      return out;
    }

    updateCrowd(dt) {
      for (const c of this.crowd) c.update(dt);
      if (this.crowd.length && this.crowd.every((c) => c.gone)) this.crowd = [];
      // (in the ring: cheering when you're hit)
      const p = this.player;
      if (this.ring.phase === 'wave' && p.hp < this.lastHp) this.crowdReact('cheer', 0.5, F.CHEERS, 'crowdCheer');
      this.lastHp = p.hp;
    }

    /** Some of the crowd (share: how many of them) go into a mood, a couple of them shouting; and the crowd's noise. */
    crowdReact(mood, share, words, sound) {
      for (const c of this.crowd) if (c.row !== 'front' && Math.random() < share) c.react(mood, rand(0, 0.25));
      if (words) for (let k = 0; k < 2; k++) {
        const c = pick(this.crowd.filter((m) => m.row !== 'front' && !m.gone));
        if (c) this.later(rand(0, 0.4), () => c.say(words));
      }
      if (sound) this.game.audio.play(sound);
    }

    /** One of theirs took a hit: ooh. */
    onGoblinHurt(e) {
      if (e.ring && Math.random() < 0.35) this.crowdReact('gasp', 0.2, null, null);
    }

    /** In: the crowd sees you ("there's more of them?"), you go out into the middle, the ring closes behind you, the
     *  horn - and the first wave. */
    *ringScene() {
      const g = this.game, p = this.player, R = Cv.RING;
      this.freeze('ringIn');
      this.ring.phase = 'intro';
      this.cam = { x: this.camX };
      const to = g.tweens.to(this.cam, { x: R.x - W / 2 }, 1.3, { ease: Ease.inOutCubic });
      this.crowdReact('cheer', 0.9, F.JEERS, 'crowdCheer');
      p.facing = 1;
      yield () => to.done;
      yield* this.say('more', { hold: 0.25 });
      p.setAnim('walk', true);
      while (p.x < R.x - 50 - 0.5) {
        p.body.x = approach(p.body.x, R.x - 50, 1.3);
        yield null;
      }
      p.setAnim('idle', true);
      // ...and it closes behind you
      this.closeRing();
      g.audio.play('crowdChant');
      yield 1.1;
      this.startRing();
      yield 0.5;
      this.cam = null;
      this.release();
    }

    /** The left side of the ring fills up behind you: no way out of it now. */
    closeRing() {
      const g = this.game, R = Cv.RING;
      this.level.minX = R.x0 + 4;
      this.level.maxX = R.x1 - 4;
      for (const c of this.crowd) {
        if (!c.gate || c.closed) continue;
        c.closed = true;
        c.row = 'side';
        c.setAnim('flee');
        g.tweens.to(c, { x: c.gate.x, y: FLOOR }, 0.6, { ease: Ease.outQuad, onComplete: () => c.react('wait') });
      }
    }

    /** The horn, their music, and the first wave. */
    startRing() {
      const g = this.game;
      if (this.ring.phase === 'wave') return;
      g.audio.play('warHorn');
      g.audio.music.playLoop(NT.Config.assets.goblinMusic);
      this.startWave(0);
    }

    startWave(k) {
      const R = this.ring;
      R.phase = 'wave';
      R.wave = k;
      R.kills = 0;
      R.sent = 0;
      R.next = 1.1;
      R.banner = { text: 'wave ' + (k + 1), sub: 'beat ' + WAVES[k] + ' of them', time: 0 };
      if (k > 0) this.game.audio.play('warHorn');
      this.crowdReact('cheer', 0.7, F.CHEERS, 'crowdCheer');
    }

    /** The waves: fighters sent in a few at a time, till the wave's number has been sent. */
    updateRing(dt) {
      const R = this.ring, p = this.player;
      if (R.banner) R.banner.time += dt;
      if (R.phase === 'wave') {
        let live = 0;
        for (const e of this.foes) if (e.ring && !e.dead) live++;
        R.next -= dt;
        if (R.sent < WAVES[R.wave] && live < AT_ONCE[R.wave] && R.next <= 0 && !this.cutscene && p.state !== 'ko') {
          this.sendIn();
          R.sent++;
          R.next = rand(0.6, 1.3);
        }
      } else if (R.phase === 'break') {
        R.timer -= dt;
        if (R.timer <= 0 && !this.cutscene && p.state !== 'ko') this.startWave(R.wave + 1);
      }
    }

    /** A fighter in over the heads of the crowd: from behind the ring (mostly), or over one of its walls. */
    sendIn() {
      const R = Cv.RING, p = this.player, ring = this.ring;
      const kinds = WAVE_KINDS[ring.wave], kind = pick(kinds);
      let x, y, tx;
      if (Math.random() < 0.7) {
        // from behind: somewhere not right on top of you
        do tx = rand(R.x0 + 26, R.x1 - 26); while (Math.abs(tx - p.x) < 50);
        x = clamp(tx + rand(-30, 30), R.x0 + 10, R.x1 - 10);
        y = FLOOR - 12;
      } else {
        // over a wall (the side further from you)
        const left = p.x > R.x;
        x = left ? R.x0 + 8 : R.x1 - 8;
        tx = left ? R.x0 + rand(40, 80) : R.x1 - rand(40, 80);
        y = FLOOR - 26;
      }
      const T = 0.5, vy = -300;
      const e = new F.Goblin(this, { kind, x, y, enter: 'leap', vx: (tx - x) / T, vy, ring: true, section: { x0: R.x0, x1: R.x1 }, facing: p.x < x ? -1 : 1 });
      this.foes.push(e);
      this.game.audio.play('goblinYell', { pitch: rand(0.9, 1.2) });
      this.crowdReact('cheer', 0.3, null, null);
    }

    /** One of the ring's down: one more for the wave (no experience: it's their show). */
    ringKill() {
      const R = this.ring;
      if (R.phase !== 'wave') return;
      R.kills++;
      this.crowdReact('gasp', 0.5, F.GASPS, 'crowdGasp');
      if (R.kills < WAVES[R.wave]) return;
      if (R.wave < WAVES.length - 1) {
        R.phase = 'break';
        R.timer = 3.2;
        R.banner = { text: 'wave ' + (R.wave + 1) + ' done', sub: 'wave ' + (R.wave + 2) + ' next', time: 0 };
        this.later(0.5, () => this.crowdReact('boo', 0.9, F.JEERS, 'crowdBoo'));
      } else {
        this.script = this.game.scripts.start(this.ringWon());
      }
    }

    /** The last of them down: the crowd can't believe it - and runs for it. */
    *ringWon() {
      const g = this.game, R = this.ring;
      this.freeze('ringWon');
      R.phase = 'won';
      R.banner = { text: 'you win', sub: 'the crowd isn\'t happy about it', time: 0 };
      g.audio.music.stop(2.5);
      g.audio.play('waveClear');
      this.crowdReact('gasp', 1, F.GASPS, 'crowdGasp');
      yield 1.5;
      for (const c of this.crowd) c.react('flee', rand(0, 0.6));
      for (let k = 0; k < 3; k++) {
        const c = pick(this.crowd);
        if (c) this.later(rand(0, 0.5), () => c.say(F.BARKS.flee));
      }
      g.audio.play('crowdFlee');
      yield 1.8;
      this.openRing();
      yield 0.6;
      this.release();
    }

    /** The ring won: the way on's open (and the way back), and that's saved. */
    openRing() {
      const R = this.ring;
      R.phase = 'done';
      R.banner = null;
      this.level.minX = 14;
      this.level.maxX = A.END - 34;
      if (!this.hero.story.ring) {
        this.hero.story.ring = true;
        this.save();
      }
    }

    // --- the tent, and the coat ----------------------------------------------------------------------

    goInTent() {
      if (this.cutscene || this.leaving) return;
      this.script = this.game.scripts.start(this.throughFlap(true));
    }

    leaveTent() {
      if (this.cutscene || this.leaving) return;
      this.script = this.game.scripts.start(this.throughFlap(false));
    }

    /** Through the tent's flap, in (or back out). */
    *throughFlap(inside) {
      const g = this.game, p = this.player, T = A.TENT, R = Cv.ROOM;
      this.freeze('tent');
      const door = inside ? Cv.TENT_AT : R.x0 + T.door + 8;
      p.facing = p.x <= door ? 1 : -1;
      p.setAnim('walk', true);
      while (Math.abs(p.x - door) > 0.5) {
        p.body.x = approach(p.body.x, door, 1);
        yield null;
      }
      p.setAnim('idle', true);
      g.audio.play('tentFlap');
      g.fadeColor = '#000000';
      const out = g.tweens.to(g, { fade: 1 }, 0.45, { ease: Ease.inQuad });
      yield () => out.done;
      this.room = inside ? 'tent' : null;
      this.level.minX = inside ? R.x0 + T.minX : 14;
      this.level.maxX = inside ? R.x0 + T.maxX : A.END - 34;
      p.body.x = inside ? R.x0 + T.door + 18 : Cv.TENT_AT;
      p.facing = inside ? 1 : 1;
      this.camX = inside ? R.x0 : this.cameraFor(p.x);
      g.audio.wind(1);
      yield 0.2;
      g.tweens.to(g, { fade: 0 }, 0.45, { ease: Ease.outQuad });
      yield 0.3;
      this.release();
    }

    openChest() {
      const h = this.hero;
      if (this.cutscene || this.leaving || h.story.coat) return;
      if (!h.owns('winterCoat') && h.bag.length >= NT.Items.BAG_SIZE) {
        this.game.audio.play('error');
        this.game.toasts.show('your bag is full. make some room first.');
        return;
      }
      this.script = this.game.scripts.start(this.coatScene());
    }

    /** The chest: the lid up, and in it a winter coat - held up for a look, and on it goes, hood and all. */
    *coatScene() {
      const g = this.game, p = this.player, v = this.vfx, cx = Cv.ROOM.x0 + A.TENT.chest;
      this.freeze('coat');
      const at = cx - 15;
      p.facing = p.x <= at ? 1 : -1;
      p.setAnim('walk', true);
      while (Math.abs(p.x - at) > 0.5) {
        p.body.x = approach(p.body.x, at, 1);
        yield null;
      }
      p.facing = 1;
      const open = p.rig.anim('chestOpen');
      p.setAnim('chestOpen', true);
      yield () => p.animTick >= open.marks.lid;
      g.audio.play('chestOpen');
      this.chest = 'open';
      v.twinkle(cx, FLOOR - 16, 10, ['#ffffff', '#ffe27a', '#e2b450'], 8);
      yield () => p.animTick >= open.marks.take;
      this.chest = 'empty';
      g.audio.play('coatRustle');
      yield () => p.animTick >= open.ticks;
      p.setAnim('coatHold', true);
      g.audio.play('pickup');
      v.label(p.x, p.y - 52, 'a winter coat!', '#ffe27a', true);
      yield 1.5;
      const on = p.rig.anim('coatOn');
      p.setAnim('coatOn', true);
      yield () => p.animTick >= on.marks.swing;
      g.audio.play('coatRustle');
      yield () => p.animTick >= on.marks.on - 1; // (scripts run before you do: it's on by the frame it lands)
      this.putOnCoat();
      g.audio.play('coatOn');
      yield () => p.animTick >= on.marks.hood;
      g.audio.play('hoodUp');
      yield () => p.animTick >= on.ticks;
      p.setAnim('idle', true);
      g.toasts.show('snow and ice won\'t get through it. neither will the wind.', { duration: 4 });
      yield 0.3;
      this.release();
    }

    /** On it goes: yours, worn, and saved (it's in the bag if you'd rather not). */
    putOnCoat() {
      const h = this.hero, p = this.player;
      if (h.story.coat && h.coated) return;
      if (!h.owns('winterCoat')) h.give('winterCoat');
      if (h.item('outfit') !== NT.Items.get('winterCoat')) h.equip('winterCoat');
      if (!h.found.includes('winterCoat')) h.found.push('winterCoat');
      h.story.coat = true;
      p.refreshGear();
      this.hud.refreshPortrait();
      this.save();
      this.heroWarm = Object.keys(p.rig.lib); // (you look different: the rest of your frames redrawn a few at a time)
      const at = p.at(0, -26);
      for (let i = 0; i < 10; i++) this.vfx.particles.spawn({ x: at.x + rand(-8, 8), y: at.y + rand(-6, 10), vx: rand(-20, 20), vy: -rand(10, 40), ay: 160, life: rand(0.4, 0.8), colors: ['#f2ead8', '#e2b450'], size: 1, layer: 1 });
    }

    // --- the cell -----------------------------------------------------------------------------------

    /** Past the camp, up at the cell: a padlock on it. */
    *lockScene() {
      const p = this.player, v = this.vfx;
      this.freeze('lock');
      this.lockSeen = true;
      p.facing = 1;
      p.setAnim('idle', true);
      yield 0.3;
      v.label(p.x, p.y - 48, '?', '#ffe27a', true);
      yield* this.say('lock', { hold: 0.3 });
      this.release();
    }

    startLock() {
      if (this.cutscene || this.leaving || this.level.cell.door !== 'shut') return;
      this.script = this.game.scripts.start(this.toLock());
    }

    /** Up to the lock, and at it: mash away. */
    *toLock() {
      const g = this.game, p = this.player;
      this.freeze('mash');
      this.lockSeen = true; // (straight at it: no need to say so)
      p.facing = p.x <= STAND ? 1 : -1;
      p.setAnim('walk', true);
      while (Math.abs(p.x - STAND) > 0.5) {
        p.body.x = approach(p.body.x, STAND, 1);
        yield null;
      }
      p.facing = 1;
      p.setAnim('lockTug', true);
      g.audio.play('lockRattle');
      this.lockGame = { progress: 0, step: 0, said: { comeOn: false }, lines: 0, final: false, idle: 0 };
      this.tip = 'mash [space]!';
    }

    /** A go at the lock: the next thing you try, and a bit further toward it giving (up to where you'd say something). */
    mash() {
      const L = this.lockGame, g = this.game, p = this.player, v = this.vfx, K = this.level.cell;
      if (!L || L.final) return;
      // (it won't give before you've said your piece: come on...!)
      const cap = L.said.comeOn && !this.box.busy ? 1 : 0.97;
      L.progress = Math.min(Math.max(cap, L.progress), L.progress + MASH.step);
      L.idle = 0;
      L.step = (L.step + 1) % ACTIONS.length;
      const [anim, sound] = ACTIONS[L.step];
      p.setAnim(anim, true);
      g.audio.play(sound);
      K.shake = 0.3;
      K.swing += 1.3;
      g.camera.shake(0.05 + L.progress * 0.08);
      v.sparks(LOCK_AT, LOCK_Y, -1, 2 + Math.round(L.progress * 3), ['#ffffff', '#c8d0e0', '#a6d8f4']);
      if (Math.random() < 0.5) v.particles.spawn({ x: LOCK_AT + rand(-8, 8), y: LOCK_Y - rand(10, 30), vx: rand(-10, 10), vy: rand(10, 40), ay: 200, life: 0.8, colors: ICEBITS, size: 1, floor: FLOOR - 1, layer: 1 });
      if (!L.said.comeOn && L.progress >= MASH.comeOn) {
        L.said.comeOn = true;
        this.lineScript = g.scripts.start(this.say('comeOn', { hold: 0.15 }));
      }
      if (L.progress >= 1 && L.said.comeOn && !this.box.busy) {
        L.final = true;
        this.tip = null;
        this.script = g.scripts.start(this.breakScene());
      }
    }

    /** The mashing: slipping back if you stop; the lock settling. */
    updateLock(dt) {
      const K = this.level.cell, L = this.lockGame;
      K.shake = Math.max(0, K.shake - dt);
      K.swing *= Math.max(0, 1 - dt * 3);
      if (!L || L.final) return;
      L.idle += dt;
      if (L.idle > 0.35) L.progress = Math.max(0, L.progress - MASH.decay * dt);
      // (stopped mashing a while: back to just tugging at it)
      const p = this.player;
      if (L.idle > 0.6 && p.anim !== 'lockTug' && p.animTick >= p.rig.anim(p.anim).ticks) p.setAnim('lockTug', true);
    }

    /** One last go: heaving on it (a heave each strain in the recording) - and on the "ha", the lock and the door go.
     *  Then, at what's left of it: "stupid lock!" ("good god!", he says). */
    *breakScene() {
      const line = this.scene.line('breakIn', this.gender), at = line.at, p = this.player;
      this.beat = 'break';
      while (this.box.busy) yield null;
      p.setAnim('heave', true);
      const cues = (at.heave || []).map((t) => [t, () => this.heave()]);
      cues.push([at.break, () => this.breakLock()]);
      yield* this.say('breakIn', { hold: 0.3, cues });
      yield 0.5;
      this.lockGame = null;
      p.setAnim('idle', true);
      yield 0.25;
      yield* this.say('stupid', { hold: 0.3 });
      this.release();
    }

    heave() {
      const p = this.player, g = this.game;
      p.setAnim('heave', true);
      g.audio.play('lockStrain');
      this.level.cell.shake = 0.5;
      g.camera.shake(0.14);
      this.vfx.sparks(LOCK_AT, LOCK_Y, -1, 3, ['#ffffff', '#c8d0e0']);
    }

    /** "ha!": the padlock comes apart in your hands and the door tears off its hinges and goes over, all at once. */
    breakLock() {
      const g = this.game, p = this.player, v = this.vfx, K = this.level.cell;
      if (!K.lock && K.door !== 'shut') return;
      K.lock = false;
      K.door = 'falling';
      K.fall = 0;
      K.shake = 0;
      g.tweens.to(K, { fall: 1 }, 0.38, {
        ease: Ease.inQuad,
        onComplete: () => {
          K.door = 'down';
          g.audio.play('doorLand');
          g.camera.shake(0.35);
          v.dust(Cv.CELL_AT, FLOOR - 3, 12, { spread: 26, up: 14 });
        },
      });
      p.setAnim('rip', true);
      g.audio.play('lockBreak');
      g.audio.play('cellDoorCrash');
      g.camera.shake(0.7);
      this.hitstop = Math.max(this.hitstop, 0.07);
      v.flash('#ffffff', 0.35, 0.1);
      v.impact(LOCK_AT, LOCK_Y, -1, { size: 9, lines: 9, sparks: 12, sparkColors: ['#ffffff', '#c8d0e0', '#a6d8f4', '#6e788e'], heavy: true });
      // the bits of the lock, flying
      this.bits.push({ canvas: A.shackle(0), x: LOCK_AT - 2, y: LOCK_Y - 6, vx: rand(-120, -60), vy: -rand(180, 240), spin: 0, time: 0, rest: false });
      this.bits.push({ canvas: A.shackle(1), x: LOCK_AT + 2, y: LOCK_Y - 6, vx: rand(40, 110), vy: -rand(160, 220), spin: 0, time: 0, rest: false });
      for (let i = 0; i < 16; i++) v.particles.spawn({ x: Cv.CELL_AT + rand(-14, 14), y: FLOOR - rand(6, 60), vx: rand(-90, 90), vy: -rand(30, 160), ay: 520, life: rand(0.5, 1.1), colors: ICEBITS, size: pick([1, 1, 2]), floor: FLOOR - 1, bounce: 0.25, layer: 1 });
      // (and the lock's body goes over your shoulder, when you've had a look at it)
      this.later(p.rig.anim('rip').marks.toss / 60, () => this.bits.push({ canvas: A.lockBody(), x: p.x - p.facing * 6, y: p.y - 30, vx: -p.facing * rand(70, 110), vy: -rand(140, 180), spin: 0, time: 0, rest: false }));
      this.hero.story.jail = true;
      this.save();
    }

    goInCell() {
      if (this.cutscene || this.leaving) return;
      this.script = this.game.scripts.start(this.intoCell());
    }

    /**
     * In through where the door was, into the dark: the black bars come in, it goes black - and the cutscene of
     * what's in there (js/game/films/cell-film.js), then the talk with her (js/game/states/cell-state.js). Once that's
     * had (story.vuka), no bars and no cutscene: just in, to her.
     */
    *intoCell() {
      const g = this.game, p = this.player, back = !!this.hero.story.vuka;
      this.freeze('in');
      this.leaving = true;
      p.facing = p.x <= Cv.CELL_AT ? 1 : -1;
      p.setAnim('walk', true);
      while (Math.abs(p.x - Cv.CELL_AT) > 0.5) {
        p.body.x = approach(p.body.x, Cv.CELL_AT, 0.9);
        yield null;
      }
      p.setAnim('idle', true);
      if (!back) g.tweens.to(this, { bars: 1 }, 0.8, { ease: Ease.outQuad });
      yield 0.35;
      g.audio.play('caveIn');
      p.pinned = true;
      p.setAnim('walk', true);
      p.animRate = 0.6;
      g.tweens.to(this, { pAlpha: 0 }, 0.9, { ease: Ease.inQuad });
      g.tweens.to(p.body, { y: p.body.y - 4 }, 0.9);
      yield 0.9;
      p.animRate = 1;
      g.audio.ambient(false);
      g.fadeColor = '#000000';
      const out = g.tweens.to(g, { fade: 1 }, 1.1, { ease: Ease.inQuad });
      yield () => out.done;
      g.audio.voice.stop();
      yield 0.2;
      this.save();
      if (back) g.states.change('cell', { slot: this.slot });
      else g.states.change('film', { film: 'cell', slot: this.slot, next: { state: 'cell', params: { slot: this.slot } } });
    }

    // --- out --------------------------------------------------------------------------------------

    /** Back out of the mouth, into the blizzard. */
    *goOut() {
      const g = this.game, p = this.player;
      this.freeze('out');
      this.leaving = true;
      p.pinned = true;
      p.facing = -1;
      p.setAnim('walk', true);
      p.animRate = 0.8;
      g.audio.play('coldGust');
      g.fadeColor = '#000000';
      const out = g.tweens.to(g, { fade: 1 }, 0.8, { ease: Ease.inQuad });
      while (!out.done) {
        p.body.x -= 0.9;
        yield null;
      }
      this.hero.story.inCave = false;
      this.save();
      g.audio.voice.stop();
      yield 0.2;
      g.states.change('frost', { slot: this.slot, fromCave: true });
    }

    // --- you, at things --------------------------------------------------------------------------

    interactables() {
      const p = this.player, R = Cv.ROOM, T = A.TENT, list = [];
      if (this.cutscene || !p.control || this.recalling || p.state === 'ko') return list;
      if (this.room === 'tent') {
        list.push({ x: R.x0 + T.door + 10, y: FLOOR, label: 'go back out', act: () => this.leaveTent() });
        if (!this.hero.story.coat) list.push({ x: R.x0 + T.chest - 14, y: FLOOR, label: 'open the chest', act: () => this.openChest() });
        return list;
      }
      list.push({ x: Cv.TENT_AT, y: FLOOR, label: 'go into the tent', act: () => this.goInTent() });
      const K = this.level.cell;
      if (K.door === 'shut') list.push({ x: STAND, y: FLOOR, label: 'try the lock', act: () => this.startLock() });
      else if (K.door === 'down') list.push({ x: Cv.CELL_AT, y: FLOOR, label: 'go into the cell', act: () => this.goInCell() });
      return list;
    }

    /** Knocked out: in the ring, the wave starts again; anywhere else, you come round short of the first lot you hadn't finished. */
    onKnockOut() {
      const g = this.game, p = this.player, self = this, R = this.ring;
      const inRing = R.phase === 'wave' || R.phase === 'break';
      g.toasts.show(pick(inRing ? RING_KO : KO_LINES), { duration: 3.5 });
      if (inRing) this.crowdReact('cheer', 1, F.CHEERS, 'crowdCheer');
      g.scripts.start((function* () {
        yield 1.1;
        g.fadeColor = '#000000';
        const out = g.tweens.to(g, { fade: 1 }, 0.5, { ease: Ease.inQuad });
        yield () => out.done;
        self.projectiles = self.projectiles.filter((pr) => !pr.hostile);
        if (inRing) {
          for (const e of self.foes) if (e.ring) e.gone = true;
          self.foes = self.foes.filter((e) => !e.ring);
          p.body.x = Cv.RING.x - 50;
          R.phase = 'wave';
          R.kills = 0;
          R.sent = 0;
          R.next = 3.5; // (you're getting up)
          R.banner = { text: 'wave ' + (R.wave + 1), sub: 'again', time: 0 };
        } else {
          // the first lot you hadn't finished off (and every one after it) is back where it was
          let reset = -1;
          for (let i = 0; i < LOTS.length; i++) {
            if (self.lots[i].spawned && self.foes.some((e) => e.lot === i && !e.dead)) {
              reset = i;
              break;
            }
          }
          if (reset >= 0) {
            for (const e of self.foes) e.gone = true;
            self.foes = [];
            for (let i = reset; i < LOTS.length; i++) Object.assign(self.lots[i], { spawned: false, met: false });
            p.body.x = Math.max(Cv.START_X, LOTS[reset].at - 170);
          }
        }
        p.body.y = FLOOR;
        p.body.vx = 0;
        p.body.vy = 0;
        p.facing = 1;
        self.camX = self.cameraFor(p.x);
        yield 0.5;
        g.tweens.to(g, { fade: 0 }, 0.7, { ease: Ease.outQuad });
      })());
    }

    /** The recall: to the facility, and back to here after (not in the ring: they won't let you). */
    recall() {
      const g = this.game, p = this.player, self = this, R = this.ring.phase;
      if (this.recalling || this.cutscene || this.leaving || !p.control || p.state === 'ko' || R === 'intro' || R === 'wave' || R === 'break') {
        g.audio.play('error');
        g.toasts.show(R === 'wave' || R === 'break' ? 'not in the middle of the ring.' : 'the recall won\'t work right now.');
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
        g.states.change('play', { slot: self.slot, recalled: true, backTo: { state: 'cave', params: { x: self.room === 'tent' ? Cv.TENT_AT : p.x } } });
      })());
    }

    // --- skipping ---------------------------------------------------------------------------------

    /** (Not going in or out of anywhere, or while you're at the lock.) */
    skippable() {
      return super.skippable() && !!this.beat && !['in', 'out', 'tent', 'mash', 'fromCell'].includes(this.beat);
    }

    /** Hold [pause]: to the end of whatever beat's on. */
    skip() {
      if (!this.cutscene || this.leaving || !this.skippable()) return;
      const g = this.game, p = this.player, R = Cv.RING, beat = this.beat;
      g.scripts.stop(this.script);
      g.audio.voice.stop();
      this.box.hide();
      this.cues = [];
      g.tweens.kill(this.cam || {});
      p.pinned = false;
      p.animRate = 1;
      if (beat === 'arrive') {
        p.body.x = Cv.START_X;
        if (!this.title) this.title = { time: 0 };
        g.tweens.kill(g);
        g.fade = 0;
      } else if (beat === 'lot') {
        if (this.beatLot !== null && this.beatLot !== undefined) {
          this.spawnLot(this.beatLot);
          for (const e of this.foes) if (e.lot === this.beatLot) e.alert(true);
        }
        this.beatLot = null;
      } else if (beat === 'ringIn') {
        p.body.x = Math.max(p.x, R.x - 50);
        this.closeRing();
        this.startRing();
      } else if (beat === 'ringWon') {
        for (const c of this.crowd) c.gone = true;
        this.crowd = [];
        g.audio.music.stop(0.5);
        this.openRing();
      } else if (beat === 'coat') {
        this.chest = 'empty';
        this.putOnCoat();
      } else if (beat === 'break') {
        this.breakLock();
        this.lockGame = null;
        this.tip = null;
      }
      this.cam = null;
      p.setAnim('idle', true);
      this.release();
    }

    // --- the loop ---------------------------------------------------------------------------------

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
      this.level.update(sdt, this.room ? 9999 : this.camX);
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
        this.updateCrowd(sdt);
        this.updateBits(sdt);
      }
      this.updateRing(dt);
      this.updateLock(dt);
      this.box.update(dt);
      this.updateCues();
      this.updateStory();
      this.updateCamera(dt);
      this.updateSounds(dt);
      this.hud.prompt = !this.cutscene && p.control ? this.promptText() : null;
      this.hud.update(dt);
      if (this.title) {
        this.title.time += dt;
        if (this.title.time > 7.4) this.title = null;
      }
      // (frames drawn ahead of time, one animation a frame: the goblins', and yours since the coat went on)
      if (this.heroWarm.length && !this.cutscene) p.rig.warm([this.heroWarm.shift()]);
      if (this.warmQueue.length) {
        const [kind, tint, name] = this.warmQueue.shift();
        NT.CaveFoesArt.rig(kind, tint).warm([name]);
      }
      this.saveTimer -= dt;
      if (this.saveTimer <= 0) {
        this.saveTimer = 30;
        this.save();
      }
    }

    /** What happens next, if anything: the lots, the ring, the cell - and the way out. */
    updateStory() {
      const g = this.game, p = this.player, R = Cv.RING;
      if (this.cutscene || this.leaving || this.recalling || !p.control || p.state === 'ko' || this.room) return;
      if (p.state !== 'idle' && p.state !== 'run' && p.state !== 'air' && p.state !== 'land') return;
      // out of the mouth
      if (p.x <= Cv.EXIT_X && p.body.vx < -5 && this.ring.phase !== 'wave') {
        this.script = g.scripts.start(this.goOut());
        return;
      }
      if (!p.onGround) return;
      // the lots: the standing-about one's there before you get to it
      for (let i = 0; i < LOTS.length; i++) {
        const L = LOTS[i], S = this.lots[i];
        if (S.done) continue;
        if (L.standing && !S.spawned && p.x >= L.at - 320) this.spawnLot(i);
        if (!S.met && p.x >= L.at && p.x < L.at + 400) {
          S.met = true;
          this.script = g.scripts.start(this.lotScene(i));
          return;
        }
      }
      // the ring (once nothing out of it's after you)
      if (this.ring.phase === 'off' && p.x >= R.enter && !this.foes.some((e) => !e.ring && !e.dead && Math.abs(e.x - p.x) < 500)) {
        this.script = g.scripts.start(this.ringScene());
        return;
      }
      // the cell
      if (!this.lockSeen && this.level.cell.door === 'shut' && p.x >= STAND - 60) {
        this.script = g.scripts.start(this.lockScene());
      }
    }

    updateBits(dt) {
      for (const b of this.bits) {
        b.time += dt;
        if (b.rest) continue;
        b.vy += 760 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        if (b.y >= FLOOR) {
          b.y = FLOOR;
          if (Math.abs(b.vy) > 120) {
            b.vy *= -0.32;
            b.vx *= 0.55;
            this.game.audio.play('lockBit');
          } else b.rest = true;
        }
      }
      this.bits = this.bits.filter((b) => b.time < 9);
    }

    /** Where the camera wants to be, for you at x. */
    cameraFor(x) {
      return clamp(x - W / 2, 0, A.END - W + 12);
    }

    updateCamera(dt) {
      if (this.room === 'tent') {
        this.camX = Cv.ROOM.x0;
        return;
      }
      if (this.cam) {
        this.camX = this.cam.x;
        return;
      }
      const p = this.player, R = this.ring.phase;
      const inRing = R === 'intro' || R === 'wave' || R === 'break' || R === 'won';
      const want = inRing ? Cv.RING.x - W / 2 : this.cameraFor(p.x + (p.control ? p.facing * 36 : 0));
      this.camX += (want - this.camX) * Math.min(1, dt * 4.5);
    }

    /** The wind at the mouth (dying away the further in you are), drips, your breath. */
    updateSounds(dt) {
      const g = this.game, p = this.player, lv = this.level;
      g.audio.wind(this.room ? 1 : clamp((p.x - 40) / 700, 0, 1));
      const gusting = lv.gust > 0;
      if (gusting && !this.wasGusting && !this.room && p.x < 600) g.audio.play('caveGust');
      this.wasGusting = gusting;
      this.dripTimer -= dt;
      if (this.dripTimer <= 0) {
        this.dripTimer = rand(4, 9);
        g.audio.play('caveDrip', { pitch: rand(0.8, 1.3) });
      }
      if (p.state === 'ko' || this.leaving) return;
      this.breathTimer -= dt;
      if (this.breathTimer <= 0) {
        this.breathTimer = rand(2.2, 3.6);
        if (!this.hero.coated || p.x < 300) this.breathe(2);
      }
    }

    // --- drawing ----------------------------------------------------------------------------------

    renderWorld(ctx) {
      const cam = this.game.camera, p = this.player, lv = this.level;
      const camX = Math.round(this.camX), sx = Math.round(cam.shakeX), sy = Math.round(cam.shakeY);
      const ox = -camX + sx, oy = sy;
      if (this.room === 'tent') {
        this.renderTent(ctx, ox, oy, sx, sy);
        return;
      }
      const seen = (e) => e.x + ox > -80 && e.x + ox < W + 80;
      lv.renderBack(ctx, camX, ox, oy);
      lv.renderSnowBack(ctx, ox, oy);
      for (const c of this.crowd) if (c.row === 'back') c.render(ctx, ox, oy);
      for (const b of this.bits) {
        if (b.time > 7.5 && Math.floor(b.time * 12) % 2) continue;
        ctx.drawImage(b.canvas, Math.round(b.x - b.canvas.width / 2 + ox), Math.round(b.y - b.canvas.height + oy));
      }
      for (const a of this.floorArrows) a.render(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'back');
      for (const c of this.crowd) if (c.row === 'side') c.render(ctx, ox, oy);
      for (const e of this.foes) if (seen(e)) e.render(ctx, ox, oy);
      for (const pr of this.projectiles) pr.render(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'trail');
      if (this.pAlpha < 1) {
        ctx.save();
        ctx.globalAlpha = this.pAlpha;
        p.render(ctx, ox, oy);
        ctx.restore();
      } else p.render(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'front');
      // the light: the dark over all of it, and you lit a little (and the lock, while you're at it); the goblins and what
      // they throw a little too (it's dark, but you should be able to see what's hitting you)
      const lights = [{ x: p.x, y: p.y - 18, glow: 'small', k: 0.65 * this.pAlpha }];
      for (const e of this.foes) if (!e.dead && seen(e) && e.dark < 0.5) lights.push({ x: e.x, y: e.y - 14, glow: 'small', k: 0.4 });
      for (const pr of this.projectiles) if (pr.hostile && pr.x != null) lights.push({ x: pr.x, y: pr.y, glow: 'small', k: 0.35 });
      if (this.lockGame) lights.push({ x: LOCK_AT, y: LOCK_Y, glow: 'small', k: 0.5 });
      lv.renderLight(ctx, camX, ox, oy, lights);
      for (const c of this.crowd) if (c.row === 'front') c.render(ctx, ox, oy);
      lv.renderFlames(ctx, camX, ox, oy);
      lv.renderFront(ctx, camX, ox, oy, this.ring.phase !== 'off' && this.ring.phase !== 'done');
      for (const pr of this.projectiles) if (pr.renderGlow) pr.renderGlow(ctx, ox, oy);
      for (const e of this.foes) if (seen(e)) e.renderGlow(ctx, ox, oy);
      if (this.pAlpha >= 1) p.renderGlow(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'glow');
      for (const e of this.foes) {
        if (!seen(e)) continue;
        e.renderBar(ctx, ox, oy);
        e.renderBark(ctx, ox, oy);
      }
      for (const c of this.crowd) c.renderBark(ctx, ox, oy);
      if (this.lockGame && !this.lockGame.final) this.renderLockBar(ctx, ox, oy);
      p.renderMeter(ctx, ox, oy);
    }

    /** Inside the tent: its hides, the chest, the lantern, you. */
    renderTent(ctx, ox, oy, sx, sy) {
      const p = this.player, lv = this.level;
      lv.renderRoom(ctx, sx, sy, this.chest);
      this.vfx.render(ctx, ox, oy, 'back');
      p.render(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'front');
      lv.renderRoomLight(ctx, sx, sy, [{ x: p.x - Cv.ROOM.x0, y: p.y - 18, glow: 'small', k: 0.6 }]);
      p.renderGlow(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'glow');
      p.renderMeter(ctx, ox, oy);
    }

    /** How close the lock is to giving: a bar over it, going from white to red. */
    renderLockBar(ctx, ox, oy) {
      const L = this.lockGame, w = 34, x = Math.round(LOCK_AT - w / 2 + ox), y = Math.round(LOCK_Y - 30 + oy);
      const k = L.progress, jig = k > 0.8 ? Math.round(Math.sin(this.time * 60)) : 0;
      ctx.fillStyle = '#1b1420';
      ctx.fillRect(x - 1 + jig, y - 1, w + 2, 5);
      ctx.fillStyle = '#3a2a30';
      ctx.fillRect(x + jig, y, w, 3);
      ctx.fillStyle = k > 0.8 ? '#ff6a3a' : k > 0.5 ? '#ffb43a' : '#f4ecd8';
      ctx.fillRect(x + jig, y, Math.round(w * k), 3);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
      ctx.fillRect(x + jig, y, Math.round(w * k), 1);
    }

    renderUI(ctx) {
      const g = this.game, K = NT.UITheme.COLORS, font = NT.Fonts.small;
      this.hud.render(ctx);
      if (this.bars > 0) {
        // the cutscene's black bars (the same as it has: it starts with them there)
        const h = Math.round(NT.FilmState.BAR * this.bars);
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, W, h);
        ctx.fillRect(0, H - h, W, h);
      }
      if (this.title) this.renderTitle(ctx);
      this.renderRingUI(ctx);
      this.box.render(ctx);
      if (this.tip && !this.box.busy) {
        const c = Math.floor(this.time * 3) % 2 ? K.paper : K.gold;
        font.draw(ctx, this.tip, W / 2, H - 40, { color: c, align: 'center', outline: K.ink });
      }
      if (this.skippable() && (this.skipHint > 0 || this.skipHold > 0)) {
        const key = NT.Keybinds.label(g.keybinds.get('pause')[0]);
        const x = W - 8, y = 6;
        font.draw(ctx, 'hold [' + key + '] to skip', x, y, { color: this.skipHold > 0 ? K.paper : '#8a7a98', align: 'right', outline: K.ink });
        if (this.skipHold > 0) {
          ctx.fillStyle = K.panelDark;
          ctx.fillRect(x - 60, y + 11, 60, 3);
          ctx.fillStyle = K.gold;
          ctx.fillRect(x - 60, y + 11, Math.round(60 * Math.min(1, this.skipHold)), 3);
        }
      }
      for (const s of g.screens.list) if (s !== g.menu) s.render(ctx);
    }

    /** In the ring: which wave, how many down - and, as each one starts or ends, its name across the middle. */
    renderRingUI(ctx) {
      const R = this.ring, K = NT.UITheme.COLORS, big = NT.Fonts.large, small = NT.Fonts.small;
      if (R.phase === 'off' || R.phase === 'done' || R.phase === 'intro') return;
      if (R.phase === 'wave' || R.phase === 'break') {
        const n = WAVES[R.wave], text = 'wave ' + (R.wave + 1) + '  ' + Math.min(R.kills, n) + ' / ' + n;
        small.draw(ctx, text, W / 2, 8, { color: R.phase === 'break' ? K.gold : K.paper, align: 'center', outline: K.ink });
        // a pip for each of them, filled as they go down
        const pw = 5, gap = 2, total = n * (pw + gap) - gap, x0 = Math.round(W / 2 - total / 2);
        for (let i = 0; i < n; i++) {
          ctx.fillStyle = K.ink;
          ctx.fillRect(x0 + i * (pw + gap) - 1, 20, pw + 2, 5);
          ctx.fillStyle = i < R.kills ? '#ff6a5a' : '#3a2a30';
          ctx.fillRect(x0 + i * (pw + gap), 21, pw, 3);
        }
      }
      const B = R.banner;
      if (!B || B.time > 2.6) return;
      const a = Math.min(1, B.time / 0.25) * (B.time > 2 ? Math.max(0, 1 - (B.time - 2) / 0.6) : 1);
      const pop = B.time < 0.15 ? Math.round((0.15 - B.time) * 40) : 0;
      ctx.save();
      ctx.globalAlpha = a;
      big.draw(ctx, B.text, W / 2, 96 - pop, { color: K.gold, align: 'center', outline: K.ink, outlineDiagonal: true });
      small.draw(ctx, B.sub, W / 2, 124, { color: K.paper, align: 'center', outline: K.ink });
      ctx.restore();
    }

    // --- input ------------------------------------------------------------------------------------

    key(code) {
      const kb = this.game.keybinds;
      if (this.top()) {
        NT.PlayState.prototype.key.call(this, code);
        return;
      }
      if (this.leaving) return;
      this.skipHint = 3;
      // at the lock: mash! (and nothing you say there gets cut short; the pause menu still opens)
      if (this.lockGame) {
        if (!this.lockGame.final && (code === 'Space' || kb.matches('jump', code))) this.mash();
        else if (kb.matches('pause', code) && !this.lockGame.final) this.openPause();
        return;
      }
      if (this.cutscene || this.recalling) {
        // (a line with things timed to it - the "ha" - plays out: cutting it short would fire them early)
        const advance = kb.matches('interact', code) || kb.matches('attack', code) || kb.matches('jump', code) || code === 'Enter' || code === 'NumpadEnter' || code === 'Space';
        const timed = this.cues.length > 0 && this.box.line === this.cueLine;
        if (advance && this.box.busy && !timed) this.box.advance();
        return;
      }
      NT.PlayState.prototype.key.call(this, code);
    }
  }

  CaveState.LOTS = LOTS;
  CaveState.WAVES = WAVES;
  CaveState.AT_ONCE = AT_ONCE;
  CaveState.MASH = MASH;
  CaveState.LOCK_AT = LOCK_AT;
  NT.CaveState = CaveState;
})(window.NT);
