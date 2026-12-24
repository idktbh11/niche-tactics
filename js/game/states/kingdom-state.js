/*
 * KingdomState: the elven kingdom - over the gate at the end of the greenever forest (js/game/play/forest-gate.js).
 * The place is js/game/play/kingdom.js; its people (and what they make of you), js/game/play/elves.js; your lines and
 * everyone else's, js/data/kingdom-scene.js.
 *
 *   over the gate  down the inside of the gate you climbed, into a quiet lane at the edge of the town: the music for
 *                  sneaking in (sneakMusic), the place's name. You creep along (CREEP: slowly, crouched)
 *   the guards     round the corner the camera goes on ahead: two guards, talking ("alright, keep your guard out,
 *                  mate..." "roger that, mate."). "there's guards. great." - and they split up, one of them coming
 *                  your way: "shoot! i gotta hide!" From here you sneak (SNEAK) and hide: hold [down] behind the
 *                  barrels and crates and carts along this side of the street, or go in at a house's door (any but
 *                  the ones with a stall or the fountain in front) and wait just inside it, peeking out through the
 *                  crack you've left (PEEK: it's pulled to whenever anyone comes near, and opened again once they've
 *                  gone by) - then back out when it's clear. [dash] rolls you along the ground (ROLL), anywhere in
 *                  here: quicker across somebody's eyeline than walking it. The guards walk their street up and down
 *                  (G1_ROUTE, G2_ROUTE), look about at each end, and now and then look back the way they came. What
 *                  they make of you is over their heads: '?' while one's making up its mind, '!' when it's sure. Seen:
 *                  "i caught my eye on the spy! get him!", and you're back round the corner, and they're back on their
 *                  rounds
 *   ...looked for  don't play about with them. Anyone who keeps catching sight of you (the guards, and the women and
 *                  children in the market: a dot over their heads for every time) has had enough of it before long,
 *                  and comes over to look in the place you're hiding ('?!'): over the top of the barrels, or in at the
 *                  door of the house, pulled open on you. Be somewhere else by then (js/game/play/elves.js;
 *                  hidingPlace, hidingIn, pryOpen here)
 *   the market     through the arch at the end of their street: stalls, a fountain, people everywhere ("damn, this
 *                  place is populated like hell..."). Everyone has a life of their own (FOLK: selling, gossiping, a
 *                  mother and her boy, a busker, an old sage, a sweeper, a scholar, a noble out for a stroll, the
 *                  smith, two kids playing tag) and eyes - mostly on what they're doing, now and then looking about
 *                  (the strip on the street in front of anyone is where they're looking - the men never look up from
 *                  their work: there's no man's scream recorded to give them). Seen by one of the women or children, they
 *                  scream about it in their own voice ("ah! who is that?", "aah! a spy!": js/art/elves/civilians.js),
 *                  everyone near jumps ("oh, shit!"), and the two guards are in at the edge of the screen: one of them
 *                  shouts it ("get him!" - or, the next time, the other one: "i see him! get him!"; turn about), and
 *                  they're at you, flat out (RUSH). Nearly on you, you scream ("ahhh!") - and they jump on you, the
 *                  both of them, the new one flat out across you, the old hand sat on top of him (pileOn). They've
 *                  hardly landed and you're up again (BACK_UP), back at the arch - or at the last of the CHECKPOINTS
 *                  you'd got past (the bakery, the fountain, the pot stall, the fish stall)
 *   the district   past the market it's quiet: the castle district and its gardens, the kingdom's own music
 *                  (kingdomMusic), and you walk normally. There's nobody up here - the guards, the whole market, even
 *                  the people a long way off: gone (toDistrict; anyone you can still see hurries off the way you came).
 *                  No going back the way you came. The castle at the end of it
 *   the hall       in at its door, through its hall, out of the door at the far end - and you bolt it behind you
 *                  ("phew, no more hiding!")
 *   the grounds    the castle's training grounds ("woah! a whole training ground?" "i can just tell this is a rich
 *                  kingdom."). Then something hits the door you bolted. Again. And it's in pieces, a guard in it - the
 *                  big one ("hey, put your hands up!"). "oh, come on!" Run: to the iron gate at the far end, and [jump]
 *                  at it to go over. If he gets near enough first (CHASE.leap), he's on you: off the ground at your back,
 *                  and you're flat on your front in the sand with him on top of you. Close up, the handcuffs go on
 *                  (js/art/elves/cuffs.js) - then you're stood up and marched off, and it's all of it again, from the gate
 *                  you came in over
 *   and out        over it, and that's you out of here: down the other side, and on (js/game/states/backwoods-state.js)
 *
 * story.kingdom is set once you're in. Nothing in here is kept: a save continued picks up just down off the gate (once
 * you're out - story.escaped - it's the other side of it). The recall doesn't work in here (the flash would give you
 * away). You can't fight in here (play.unarmed: js/game/play/player.js) and nothing can hurt you - being caught is
 * what there is. Hold [pause] to skip a cutscene, and being caught. Whoever's talking, it's in the dialogue box along the
 * top of the screen in here (box.top), and so are the tips: the street's down where they usually go. (Small writing gets
 * something dark behind it - renderPlate - or you'd never read it over the leaves.)
 */
(function (NT) {
  'use strict';

  const { Ease, clamp, rand, pick, approach, lerp } = NT.Utils;
  const W = NT.Config.width;
  const Kg = NT.Kingdom, AT = Kg.AT, FLOOR = Kg.FLOOR;
  const V = NT.KingdomViews, HALL = NT.CastleHall.HALL, GROUNDS = NT.CastleGrounds.GROUNDS;

  // how you go about: creeping in (slowly), then sneaking (a little quicker; hold [down] to duck - behind something,
  // that's you out of sight). rate: how fast the steps go, at full speed
  const CREEP = { speed: 40, idle: 'sneak', walk: 'sneakRun', rate: 0.4 };
  const SNEAK = { speed: 64, idle: 'sneak', walk: 'sneakRun', duck: ['hide', 'hideIdle'], rate: 0.6 };
  // ...and anywhere in here, [dash] rolls you along the ground (js/game/play/player.js: play.canRoll) - quicker across
  // someone's eyeline than you could walk it; not so quick you can roll the whole way, or outrun the big one with it
  const ROLL = { speed: 250, time: 0.3, rise: 0.18, cool: 0.62 };
  const PEEK = 4; // (in a house: how far the door's left open, px - a crack to look out of)
  // what your feet sound like and kick up, where (the town's cobbles and the castle's floors; the grounds' sand)
  const FEET = {
    town: { step: 'rockStep', land: 'rockLand', dust: ['#ddd4bd', '#bcb098', '#918672'], debris: ['#ddd4bd', '#aa9e86', '#6f6656'] },
    grounds: { step: 'sandStep', land: 'sandLand', dust: ['#efdcae', '#d6bf8a', '#b39a68'], debris: ['#efdcae', '#c9ae7a', '#8f7650'] },
  };

  // the guards' rounds, once they've split up: up and down their street, a look about at each end (and on the way,
  // now and then, a look back: back, the chance of it a second)
  const G1_ROUTE = [{ to: 700, back: 0.05 }, { t: [1.6, 2.4], look: true }, { to: 1720, back: 0.05 }, { t: [1.6, 2.4], look: true }];
  const G2_ROUTE = [{ to: 2560, back: 0.04 }, { t: [1.8, 2.6], look: true }, { to: 1520, back: 0.04 }, { t: [1.8, 2.6], look: true }];

  // the market's people: [who (js/art/elves/civilians.js), x, facing, routine (js/game/play/elves.js), back (stood on
  // the far side of the street: behind a stall, by the fountain), eyes (if not their sort's)]. Busy, they've eyes only
  // for what they're doing (see: false) - you can slip right past behind them; then a look about. The men never
  // notice you at all (blind: wrapped up in their work - and nobody's recorded a man's scream to give them). Laid out
  // a stretch at a time, with something to duck behind between (Kingdom.COVER) and a door you can hide behind, so no
  // stretch has more than a pair or two of eyes on it:
  //   the fruit seller, watching the arch between customers; two neighbours gossiping in front of the bakery (she
  //   looks about now and then; the baker never looks up); the flower girl, the old sage shuffling behind her stall;
  //   the busker at the fountain, eyes shut; the noble, strolling up and down in front of it, nose in the air; the
  //   sweeper; a mother at the pot stall, her boy tearing round her; the scholar reading by the fish stall; the smith;
  //   two kids playing tag, the last thing before the district. (Kids at play don't look where they're going - they
  //   stop dead now and then and look about, and that's when they'd see you)
  const busy = (anim, t, look) => [{ anim, t, see: false }, { anim: 'idle', t: look, look: true }];
  const FOLK = [
    ['fruit', 2964, -1, busy('sell', [3.5, 5], [1.2, 1.6]), 13],
    ['chatA', 3112, 1, [{ anim: 'talk', t: [2.4, 3.2], see: false, face: 1 }, { anim: 'listen', t: [2.2, 2.8], see: false, face: 1 }, { anim: 'laugh', t: [1.4, 2], see: false }]],
    ['chatB', 3138, -1, [{ anim: 'listen', t: [2.4, 3.2], see: false, face: -1 }, { anim: 'idle', t: [1, 1.4], look: true }, { anim: 'talk', t: [2.2, 2.8], see: false, face: -1 }, { anim: 'laugh', t: [1.4, 2], see: false }]],
    ['baker', 3242, 1, [{ anim: 'sell', t: [5, 7], see: false }, { anim: 'idle', t: [1, 1.6], see: false, face: -1 }], 13],
    ['flowers', 3418, -1, [{ anim: 'sell', t: [3, 4], see: false }, { anim: 'wave', t: [1, 1.4] }, { anim: 'idle', t: [0.8, 1.2], look: true }], 13],
    ['sage', 3450, -1, [{ to: 3330, anim: 'hobble', speed: 7 }, { anim: 'bent', t: [2.4, 3.2] }, { to: 3450, anim: 'hobble', speed: 7 }, { anim: 'bent', t: [2.4, 3.2] }], true],
    ['bard', 3560, 1, [{ anim: 'lute', t: [8, 12], see: false }], true],
    ['noble', 3590, 1, [{ to: 3790, anim: 'stroll', speed: 15 }, { anim: 'idle', t: [2, 3], look: true }, { to: 3590, anim: 'stroll', speed: 15 }, { anim: 'idle', t: [2, 3], look: true }]],
    ['sweeper', 3740, 1, [{ to: 3850, anim: 'sweep', speed: 8, see: false }, { anim: 'idle', t: [1, 1.4], see: false }, { to: 3740, anim: 'sweep', speed: 8, see: false }, { anim: 'idle', t: [1, 1.4], see: false }]],
    ['mother', 3934, -1, [{ anim: 'idle', t: [3, 4.5], see: false, face: -1 }, { anim: 'idle', t: [1.2, 1.6], look: true }]],
    ['kid', 3914, 1, [{ to: [3870, 3990], anim: 'run', speed: 40, see: false }, { anim: 'hop', t: [1.4, 2.2], see: false }, { anim: 'idle', t: [0.8, 1.2], look: true }]],
    ['scholar', 4250, -1, busy('read', [4.5, 6.5], [1.2, 1.6]), true],
    ['smith', 4470, -1, [{ anim: 'hammer', t: [6, 9], see: false }, { anim: 'idle', t: [1.2, 1.8], see: false }], true],
    ['tagA', 4620, 1, [{ to: [4600, 4690], anim: 'run', speed: 50, see: false }, { anim: 'hop', t: [1.5, 2.3], see: false }, { anim: 'idle', t: [0.7, 1.1], look: true }], false, 'kid'],
    ['tagB', 4670, -1, [{ to: [4600, 4690], anim: 'run', speed: 46, see: false }, { anim: 'hop', t: [1.5, 2.3], see: false }, { anim: 'idle', t: [0.7, 1.1], look: true }], false, 'kid'],
  ];

  // seen in the market, it's back to the arch - or to the last of these you'd got to (at: past here; from: where you
  // start again, somewhere to duck behind with nobody looking at it; where: what the toast calls it)
  const CHECKPOINTS = [
    { at: 3290, from: 3290, where: 'the bakery' },
    { at: 3560, from: 3470, where: 'the fountain' },
    { at: 4120, from: 4120, where: 'the pot stall' },
    { at: 4420, from: 4420, where: 'the fish stall' },
  ];
  const ARCH = { from: AT.crowd - 10, where: 'the arch' };
  const GROUNDS_SEE = 400; // how far into the grounds before you take them in
  const VAULT_FROM = GROUNDS.gate - 130; // jump from here on, running for it, and you're over the gate
  // the two guards, in the market, once you've been seen: how fast they come at you (px/s), how near before you scream,
  // and from there: the jump, each of them (at: when they leave the ground, s after you start screaming; sec: how long
  // they're in the air; up: how high; x, y: where on the heap they end up, from you, the side they're coming from) - the
  // first lands as the scream runs out, the other on top of him
  const RUSH = {
    speed: 470, near: 78,
    jump: [
      { who: 1, at: 0.12, sec: 0.56, up: 58, x: -9, y: -8, pose: 'pileOn' },
      { who: 0, at: 0.3, sec: 0.62, up: 74, x: -7, y: -15, pose: 'pileSit' },
    ],
  };
  // ...and flat on the street under the pair of them, you're back up at once: how long you're under them, how long it's
  // black, how long it takes to come back (you can already move), s
  const BACK_UP = { flat: 0.24, black: 0.06, sec: 0.22 };
  // the big one, after you: this much of your speed (you can't outrun him - you've a start on him); how near he has to get
  // before he jumps on you (px), how long he's in the air (s), how high; how far the two of you slide
  const CHASE = { pace: 1, leap: 42, air: 0.28, up: 24, slide: 34 };
  // the parts you can skip (with [pause] held): the cutscenes, and being caught
  const SKIPPABLE = new Set(['arrive', 'guards', 'crowd', 'caught', 'seen', 'lock', 'grounds', 'cuffed']);
  const CAUGHT = {
    guard: ['caught. you\'re back round the corner, and they\'re back on their rounds.', 'seen. back to the start of their street.'],
    folk: ['screamed at, jumped on. back to {where}.', 'two guards. on top of you. back to {where}, a little flatter.'],
    all: ['handcuffed. all of it again, from the gate.', 'jumped on, cuffed, marched off. back to the gate, and all of it again.'],
  };

  class KingdomState extends NT.BiomeState {
    /** params: { slot, arrive (over the gate, just now) } */
    enter(params) {
      const g = this.game;
      this.scene = NT.KingdomScene;
      this.slot = params.slot;
      this.hero = new NT.Hero(params.slot);
      this.gender = this.slot.gender;
      this.hero.story.kingdom = true;
      this.level = new Kg(g);
      this.vfx = new NT.VFX(g);
      this.sounds = { step: 'rockStep', land: 'rockLand' };
      this.phase = 'free';
      this.time = 0;
      this.hitstop = 0;
      this.slow = 0;
      this.projectiles = [];
      this.floorArrows = [];
      this.timers = [];
      this.pickups = [];
      this.foes = [];
      this.kills = 0;
      this.bits = []; // the grounds' door, in pieces
      this.unarmed = true; // (no fighting in here)
      this.gait = null;
      // where you are in it: 'lane' (creeping in), 'watch' (the guards' street), 'market', 'district', 'hall', 'grounds',
      // 'chase', 'over' (going over the back gate)
      this.part = 'lane';
      this.met = false; // the guards seen talking
      this.marketSeen = false; // ...and the market
      this.marketFrom = ARCH; // (where it's back to, seen in the market: the arch, or the last CHECKPOINTS you got to)
      this.inside = false; // in a house: which (you're just inside its door, looking out through the crack)
      this.doorway = null; // (going in at a door, or coming out of one: { h, fade } - you, fading into the dark of it)
      this.canRoll = ROLL;
      this.watching = false; // (anyone looking out for you, just now)
      this.chase = null; // the big one, after you: { speed, t }
      this.beat = null; // the cutscene that's on (what a skip skips)
      this.beatT = 0;
      this.cam = null; // a cutscene's camera: { x }
      this.song = null; // the music that's on: 'sneak' | 'kingdom' | null
      this.speaker = 'g1'; // the guard that's talking
      this.shouts = 0; // how many times they've been called on you in the market (they take it in turns to say it)
      this.floored = false; // (flat on the street, a pair of guards on top of you: drawn over whatever you were behind)
      this.closeUp = null; // (the handcuffs going on: { t }, seconds into it - over everything)
      this.looks = 0; // how many times somebody's come to look for you (the first couple, you're told what's up)
      this.player = new NT.Player(this, this.hero, AT.land, FLOOR);
      this.hud = new NT.HUD(this);
      this.hud.show = 0; // (no fighting, nothing to hurt you: just the prompts)
      this.makeElves();
      this.camX = this.level.cameraFor(AT.land);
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
      this.tipTime = 0;
      this.title = null;
      this.cues = [];
      this.cueLine = null;
      const self = this;
      this.box = new NT.DialogueBox(g, {
        left: { name: this.slot.name, portrait: (face, talking) => NT.Portraits.player(this.slot, face, talking) },
        right: { get name() { return NT.ElfGuards.NAME; }, portrait: (face, talking) => NT.ElfGuardPortraits.portrait(self.speaker, face, talking) },
      });
      this.box.top = true; // (along the bottom, it'd be over everybody in the street)
      g.logo.visible = false;
      g.menu.locked = true;
      g.toasts.clear();
      g.camera.y = 0;
      g.cursor.set('none');
      g.audio.music.setDuck(1);
      g.audio.voice.preload(this.scene.files(this.gender));
      const p = this.player;
      p.control = false;
      p.state = 'scripted';
      p.facing = 1;
      p.rig.warm();
      this.setGait();
      this.feet();
      this.save();
      this.script = g.scripts.start(params.arrive ? this.arrive() : this.resume());
    }

    exit() {
      const g = this.game;
      g.audio.music.stop(0.6);
      g.audio.music.setDuck(1);
      NT.CuffsArt.clear();
      super.exit();
    }

    // --- its people ------------------------------------------------------------------------------

    /** The two guards in the street (and the big one, in the grounds later), and everybody in the market. */
    makeElves() {
      const E = NT.Elf;
      this.guards = [new E(this, 'g1', { x: AT.talk, facing: 1, routine: G1_ROUTE }), new E(this, 'g2', { x: AT.talk + 30, facing: -1, routine: G2_ROUTE })];
      this.folk = FOLK.map(([id, x, facing, routine, back, eyes]) => new E(this, id, { x, facing, routine, back, eyes, blind: !NT.ElfFolk.voice(id) }));
      this.elves = this.guards.concat(this.folk);
      this.g3 = new E(this, 'g3', { x: GROUNDS.door, facing: 1, routine: [{ anim: 'idle', t: [60, 60] }] });
      this.g3.away = true;
      this.g3.script = true;
      this.g3.mode = 'script';
      this.huddle();
      // their frames, drawn ahead of time: a few now, the rest one animation a frame from here on
      for (const e of this.guards) e.rig.warm(['idle', 'walk', 'talk', 'explain']);
      this.warmQueue = [];
      const each = (e, names) => names.forEach((n) => {
        if (e.rig.lib[n] && !this.warmQueue.some(([r, m]) => r === e.rig && m === n)) this.warmQueue.push([e.rig, n]);
      });
      for (const e of this.guards) each(e, ['nod', 'salute', 'alert', 'shout', 'run', 'ready', 'pounce', 'pileOn', 'pileSit', 'wonder', 'peer', 'tryDoor', 'shrug']);
      for (const e of this.folk) each(e, ['idle', 'walk'].concat(e.routine.map((s) => s.anim).filter(Boolean), ['startle', 'scream', 'cower', 'flee'], e.blind ? [] : ['wonder', 'peer', 'tryDoor', 'shrug']));
      each(this.g3, ['idle', 'run', 'bash', 'handsUp', 'pounce', 'pin', 'cuffing', 'hold', 'march', 'walk']);
    }

    /** Before they've been seen: the two of them, round the corner, talking. */
    huddle() {
      const [a, b] = this.guards;
      a.start = { x: AT.talk, facing: 1 };
      b.start = { x: AT.talk + 30, facing: -1 };
      for (const e of this.guards) {
        e.reset();
        e.script = true;
        e.mode = 'script';
      }
      a.pose('talk');
      b.pose('idle');
    }

    /** ...and off on their rounds: that one back up the street (your way), the other on down it. */
    startPatrol() {
      const [a, b] = this.guards;
      a.start = { x: AT.talk, facing: -1 };
      b.start = { x: AT.talk + 30, facing: 1 };
      for (const e of this.guards) e.reset();
    }

    /** Out of sight? In a house, or ducked down behind something. */
    hidden() {
      const p = this.player;
      return this.inside || (p.ducking && !!this.level.coverAt(p.x));
    }

    /**
     * Where to look for you, for somebody who last saw you at x: what you're ducked behind, or the house you're in, if
     * it's near enough to there - otherwise whatever there is to hide in nearest to it (you've slipped off, but they
     * don't know that). { x, reach (how far from its middle you'd stand to look), house }, or null: nowhere near.
     */
    hidingPlace(x) {
      const p = this.player, lv = this.level, NEAR = 90;
      const house = (h) => ({ x: h.door, reach: 15, house: h }), cover = (c) => ({ x: c.x, reach: c.half + 6, house: null });
      if (this.inside) {
        if (Math.abs(this.inside.door - x) < NEAR) return house(this.inside);
      } else if (p.ducking) {
        const c = lv.coverAt(p.x);
        if (c && Math.abs(c.x - x) < NEAR) return cover(c);
      }
      let best = null, d = 56;
      const nearer = (px, place) => {
        const k = Math.abs(px - x);
        if (k >= d) return;
        d = k;
        best = place();
      };
      for (const c of lv.covers) nearer(c.x, () => cover(c));
      for (const h of lv.houses) if (h.usable) nearer(h.door, () => house(h));
      return best;
    }

    /** Are you in there (a hidingPlace), now somebody's looking? */
    hidingIn(place) {
      const p = this.player;
      if (place.house) return this.inside === place.house;
      const c = !this.inside && p.ducking ? this.level.coverAt(p.x) : null;
      return !!c && c.x === place.x;
    }

    /** One of them's had enough of you, and is on its way over to look where you are. */
    comingToLook() {
      this.game.audio.play('elfCheck');
      if (this.looks++ < 2) this.showTip('look');
    }

    /** Somebody pulls a house's door open, to look in it. (False: they can't just now, you're on your way through it.) */
    pryOpen(h) {
      if (this.beat === 'door' || h.pried) return false;
      const g = this.game;
      h.peek = null;
      h.pried = true;
      g.tweens.kill(h);
      g.audio.play('houseDoor');
      g.tweens.to(h, { open: h.art.door.w - 3 }, 0.28, { ease: Ease.outQuad });
      return true;
    }

    /** ...and nobody's in it: pushed shut again. */
    pushShut(h) {
      const g = this.game;
      g.audio.play('doorShut', { volume: 0.5 });
      g.tweens.to(h, { open: 0 }, 0.24, { ease: Ease.inQuad, onComplete: () => (h.pried = false) });
    }

    /** One of them's sure it's seen you - or it's found you (js/game/play/elves.js). */
    spotted(e) {
      if (this.cutscene || this.leaving || this.recalling) {
        // (someone else got there first)
        e.script = false;
        e.mode = 'stare';
        e.mark = null;
        return;
      }
      this.begin(e.guard ? 'caught' : 'seen', e.guard ? this.caughtByGuard(e) : this.seenByFolk(e));
    }

    updateElves(dt) {
      const lv = this.level, p = this.player, town = lv.area === 'town';
      this.watching = town && this.met && !this.cutscene && !this.leaving && !this.recalling && p.control && (this.part === 'watch' || this.part === 'market');
      if (town) for (const e of this.elves) e.update(dt, this.watching);
      if (!this.g3.away) this.g3.update(dt, false);
      if (this.warmQueue.length) {
        const [rig, name] = this.warmQueue.shift();
        rig.warm([name]);
      }
    }

    // --- getting here ---------------------------------------------------------------------------

    /** Down the inside of the gate you climbed, into the lane - and nobody about. */
    *arrive() {
      const g = this.game, p = this.player, v = this.vfx;
      this.freeze('arrive');
      g.fadeColor = '#000000';
      g.fade = 1;
      p.pinned = true;
      p.facing = 1;
      p.body.x = AT.gate + 14;
      p.body.y = FLOOR - 104;
      p.setAnim('gateA', true);
      this.camX = this.level.cameraFor(p.x);
      yield 0.4;
      g.tweens.to(g, { fade: 0 }, 1.1, { ease: Ease.outQuad });
      // down it, a hold at a time...
      for (let i = 0; i < 4; i++) {
        p.setAnim(i % 2 ? 'gateA' : 'gateB', true);
        g.audio.play('gateGrab', { volume: 0.6 });
        const down = g.tweens.to(p.body, { y: p.body.y + 16 }, 0.28, { ease: Ease.inOutQuad });
        yield () => down.done;
        yield 0.14;
      }
      // ...and the rest of the way, dropped
      p.setAnim('jumpFall', true);
      g.audio.play('whoosh', { dur: 0.25 });
      const drop = g.tweens.to(p.body, { x: AT.land, y: FLOOR }, 0.32, { ease: Ease.inQuad });
      yield () => drop.done;
      p.pinned = false;
      p.body.vy = 0;
      p.setAnim('land', true);
      g.audio.play('rockLand');
      v.dust(p.x, FLOOR, 6, { spread: 8, up: 16 });
      yield 0.35;
      p.setAnim('sneak', true);
      yield 0.45;
      // a look round: nobody
      p.facing = -1;
      yield 0.55;
      p.facing = 1;
      yield 0.3;
      this.music('sneak');
      this.title = { time: 0 };
      g.audio.play('areaReveal');
      yield 0.6;
      this.release();
    }

    /** A save continued: just down off the gate, creeping in. */
    *resume() {
      const g = this.game, p = this.player;
      this.freeze('resume');
      g.fadeColor = '#000000';
      g.fade = 1;
      p.setAnim('sneak', true);
      this.music('sneak');
      yield 0.3;
      yield* this.fadeIn(0.8);
      this.title = { time: 0 };
      this.release();
    }

    // --- beats -----------------------------------------------------------------------------------

    /** A beat starts now (stopped where you are: freeze), and runs (gen). */
    begin(beat, gen) {
      this.freeze(beat);
      this.script = this.game.scripts.start(gen);
    }

    freeze(beat) {
      const p = this.player;
      this.beat = beat;
      this.beatT = 0;
      this.cutscene = true;
      p.animRate = 1;
      p.control = false;
      p.body.vx = 0;
      p.toFree();
      p.state = 'scripted';
      p.invuln = 1e9;
    }

    release() {
      const p = this.player;
      this.beat = null;
      this.cutscene = false;
      this.cam = null;
      p.invuln = 0.5;
      p.control = true;
      p.pinned = false;
      p.animRate = 1;
      p.toFree();
    }

    /** How you go about, in the part you're in: creeping, sneaking, or walking like anyone. */
    setGait() {
      const part = this.part;
      this.player.slowWalk = part === 'lane' ? CREEP : part === 'watch' || part === 'market' ? SNEAK : null;
    }

    /** What your feet sound like here (and kick up); the forest round about, where you can hear it. */
    feet() {
      const a = this.level.area, f = FEET[a === 'grounds' ? 'grounds' : 'town'];
      this.sounds = { step: f.step, land: f.land };
      this.vfx.dustColor = f.dust;
      this.vfx.debrisColor = f.debris;
      this.game.audio.ambient(a === 'town' || a === 'grounds', 'forest');
    }

    /** (Past the market, there's no going back into it.) */
    bounds() {
      const lv = this.level;
      if (lv.area === 'town' && this.part === 'district') lv.minX = AT.quiet - 30;
    }

    /** You, put somewhere (and the camera with you). */
    placeYou(x, facing = 1) {
      const p = this.player;
      p.body.x = x;
      p.body.y = this.level.floor;
      p.body.vx = 0;
      p.body.vy = 0;
      p.facing = facing;
      p.pinned = false;
      this.camX = this.level.cameraFor(x);
    }

    /** The music: the sneaking in, the kingdom's own (each in place of the other), or none. */
    music(kind) {
      if (this.song === kind) return;
      const g = this.game, A = NT.Config.assets, was = this.song;
      this.song = kind;
      if (!kind) {
        g.audio.music.stop(2);
        return;
      }
      const track = kind === 'sneak' ? A.sneakMusic : A.kingdomMusic;
      if (!was) {
        g.audio.music.playLoop(track);
        return;
      }
      g.audio.music.stop(1.2);
      this.later(1.3, () => {
        if (this.song === kind && !this.leaving) g.audio.music.playLoop(track);
      });
    }

    showTip(kind) {
      const kb = this.game.keybinds, L = (a) => NT.Keybinds.label(kb.get(a)[0]);
      this.tip = kind === 'run' ? 'run! [' + L('jump') + '] at the gate to get over it'
        : kind === 'look' ? 'seen you once too often: they\'re coming to look. don\'t be there when they do'
        : 'hide! [' + L('interact') + '] at a door, or hold [' + L('moveDown') + '] behind something. [' + L('dash') + '] rolls';
      this.tipTime = kind === 'hide' ? 8 : 5;
    }

    /** Walk somewhere yourself (going in at a door): sneaking, if that's how you're going about. */
    *walkTo(x) {
      const p = this.player, sneaking = !!p.slowWalk;
      if (Math.abs(p.x - x) <= 0.5) return;
      p.facing = x >= p.x ? 1 : -1;
      p.setAnim(sneaking ? 'sneakRun' : 'walk', true);
      p.animRate = sneaking ? 0.6 : 1;
      while (Math.abs(p.x - x) > 0.5) {
        p.body.x = approach(p.body.x, x, sneaking ? 1 : 1.1);
        yield null;
      }
      p.animRate = 1;
      p.setAnim(sneaking ? 'sneak' : 'idle', true);
    }

    *fadeOut(sec = 0.45) {
      const g = this.game;
      g.fadeColor = '#000000';
      const t = g.tweens.to(g, { fade: 1 }, sec, { ease: Ease.inQuad });
      yield () => t.done;
    }

    *fadeIn(sec = 0.45) {
      const g = this.game;
      const t = g.tweens.to(g, { fade: 0 }, sec, { ease: Ease.outQuad });
      yield () => t.done;
    }

    /** Where the camera would be, on you. */
    followX() {
      const p = this.player, lv = this.level;
      return clamp(p.x - W / 2 + (p.slowWalk ? p.facing * 40 : p.facing * 36), lv.camMin, lv.camMax);
    }

    clampCam(x) {
      return clamp(x, this.level.camMin, this.level.camMax);
    }

    /** The camera, taken somewhere (and kept there until a beat's done with it). */
    *panTo(x, sec) {
      if (!this.cam) this.cam = { x: this.camX };
      const t = this.game.tweens.to(this.cam, { x }, sec, { ease: Ease.inOutQuad });
      yield () => t.done;
    }

    /** One of the guards says something (in the dialogue box, its face on the right). opts: as say()'s. */
    *sayGuard(id, opts = {}) {
      const def = this.scene.guardLine(id);
      this.speaker = def.who;
      const L = this.box.say({ who: 'right', text: def.text, face: def.face, voice: def.voice, dur: def.dur, heard: def.heard, auto: true, hold: opts.hold !== undefined ? opts.hold : 0.4 });
      this.cues = (opts.cues || []).map(([at, fn]) => ({ at, fn, fired: false }));
      this.cueLine = L;
      yield () => L.done || (opts.cut && this.lineTime(L) >= opts.cut);
      for (const c of this.cues) {
        if (c.fired) continue;
        c.fired = true;
        c.fn();
      }
      this.cues = [];
      return L;
    }

    // --- the guards' street ------------------------------------------------------------------------

    /** Round the corner: two of them, talking. Then they split up - and one of them's coming this way. */
    *guardsScene() {
      const g = this.game, p = this.player, [a, b] = this.guards;
      this.met = true;
      p.setAnim('sneak', true);
      yield 0.3;
      yield* this.panTo(this.clampCam(AT.talk + 15 - W / 2), 2.4);
      yield 0.4;
      a.pose('explain');
      b.facing = -1;
      b.pose('idle');
      yield* this.sayGuard('lookout');
      a.pose('nod');
      b.pose('salute');
      yield* this.sayGuard('roger');
      a.pose('idle');
      b.pose('idle');
      yield 0.3;
      yield* this.panTo(this.followX(), 1.5);
      this.cam = null;
      yield* this.say('guards');
      // ...and off they go
      this.startPatrol();
      yield 1.1;
      g.audio.play('startle');
      this.vfx.label(p.x, p.y - 40, '!', '#ff5a3a', true);
      p.setAnim('startle', true);
      yield 0.3;
      yield* this.say('hide');
      this.part = 'watch';
      this.setGait();
      this.showTip('hide');
      this.release();
    }

    /** Seen by a guard: he says so, and comes for you. Back round the corner (and them, back on their rounds). */
    *caughtByGuard(e) {
      const g = this.game, p = this.player;
      this.tip = null;
      g.audio.play('spotted');
      e.walk = null;
      e.pose('alert');
      p.facing = e.x >= p.x ? 1 : -1;
      if (this.inside) yield* this.flushedOut();
      else {
        p.setAnim('startle', true);
        yield 0.45;
      }
      e.pose('shout');
      yield* this.sayGuard(e.id === 'g2' ? 'caught2' : 'caught1');
      e.walkTo(p.x - e.facing * 12, 120, 'run');
      yield () => !e.walk;
      e.pose('ready');
      yield 0.35;
      yield* this.fadeOut(0.6);
      this.resetWatch();
      yield 0.3;
      yield* this.fadeIn(0.6);
      g.toasts.show(pick(CAUGHT.guard), { duration: 3.5 });
      this.release();
    }

    /** Back round the corner from them, and them back on their rounds. */
    resetWatch() {
      this.level.setArea('town');
      this.outOfHouse();
      for (const e of this.elves) e.reset();
      this.part = 'watch';
      this.setGait();
      this.feet();
      this.placeYou(AT.guards, 1);
      this.showTip('hide');
    }

    // --- houses -------------------------------------------------------------------------------------

    /**
     * In at a door, out of sight - and not inside it, just in at it: turned to it, a hand on it, through, and the door
     * pulled to behind you, all but a crack. The street stays where it was; you look out at it through the crack.
     */
    *goIn(h) {
      const g = this.game, p = this.player, d = h.art.door;
      this.tip = null;
      yield* this.walkTo(h.door);
      p.setAnim('backSneak', true);
      yield 0.14;
      p.setAnim('backPush', true);
      yield 0.12;
      g.audio.play('houseDoor');
      yield* this.swing(h, d.w - 3, 0.24);
      // ...up the step, into the dark of it
      p.pinned = true;
      this.doorway = { h, fade: 0 };
      g.tweens.to(p.body, { y: Kg.BACK - 1 }, 0.22, { ease: Ease.outQuad });
      const fade = g.tweens.to(this.doorway, { fade: 1 }, 0.3, { ease: Ease.inQuad });
      yield () => fade.done;
      this.inside = h;
      this.doorway = null;
      h.peek = p.rig;
      yield* this.swing(h, PEEK, 0.3);
      g.audio.play('doorShut', { volume: 0.35 });
      this.release();
      p.pinned = true; // (you stay on the step, in there: nothing moves you till you come out)
    }

    /** ...and back out into the street, and the door pulled shut after you. */
    *goOut() {
      const g = this.game, p = this.player, h = this.inside;
      if (!h) return this.release();
      g.audio.play('houseDoor');
      h.peek = null;
      yield* this.swing(h, h.art.door.w - 3, 0.22);
      this.inside = false;
      p.pinned = true;
      p.body.x = h.door;
      p.body.y = Kg.BACK - 1;
      p.setAnim('sneak', true);
      this.doorway = { h, fade: 1 };
      g.tweens.to(this.doorway, { fade: 0 }, 0.24, { ease: Ease.outQuad });
      const down = g.tweens.to(p.body, { y: FLOOR }, 0.26, { ease: Ease.inQuad });
      yield () => down.done;
      this.doorway = null;
      p.pinned = false;
      p.body.vy = 0;
      yield* this.swing(h, 0, 0.26);
      g.audio.play('doorShut', { volume: 0.4 });
      this.release();
    }

    /** Found in a house, the door pulled open on you: there you are - and there's nothing for it but out onto the street. */
    *flushedOut() {
      const g = this.game, p = this.player, h = this.inside;
      h.peek = null;
      this.inside = false;
      this.doorway = { h, fade: 1 };
      p.pinned = true;
      p.body.x = h.door;
      p.body.y = Kg.BACK - 1;
      p.setAnim('startle', true);
      const show = g.tweens.to(this.doorway, { fade: 0 }, 0.14, { ease: Ease.outQuad });
      yield () => show.done;
      yield 0.4;
      const down = g.tweens.to(p.body, { y: FLOOR }, 0.2, { ease: Ease.inQuad });
      yield () => down.done;
      this.doorway = null;
      p.pinned = false;
      p.body.vy = 0;
    }

    /** A house's door, swung (to: how far open, px on its latch side) over sec. */
    *swing(h, to, sec) {
      const t = this.game.tweens.to(h, { open: to }, sec, { ease: Ease.inOutQuad });
      yield () => t.done;
    }

    /** In a house: the crack in the door, pulled shut while anyone's going by close (and open again after). */
    updateHouse(dt) {
      const h = this.inside;
      if (!h || this.cutscene || h.pried) return;
      const near = this.elves.some((e) => !e.away && Math.abs(e.x - h.door) < 46);
      h.open = approach(h.open, near ? 0 : PEEK, dt * (near ? 40 : 10));
      h.peek = this.player.rig;
    }

    /** (Caught, or starting again: out of any house, every door shut.) */
    outOfHouse() {
      const g = this.game, p = this.player;
      if (this.inside || this.doorway) {
        p.pinned = false;
        p.body.y = FLOOR;
      }
      this.inside = false;
      this.doorway = null;
      for (const h of this.level.houses) g.tweens.kill(h);
      this.level.shutDoors();
    }

    // --- the market ---------------------------------------------------------------------------------

    /** Through the arch: people everywhere. */
    *crowdScene() {
      const p = this.player;
      this.marketSeen = true;
      p.setAnim('sneak', true);
      yield 0.2;
      yield* this.panTo(this.clampCam(AT.crowd + 240 - W / 2), 1.6);
      yield* this.say('crowd');
      yield* this.panTo(this.followX(), 1.2);
      this.cam = null;
      this.part = 'market';
      this.setGait();
      this.release();
    }

    /**
     * Seen by someone in the market (or found by them): they scream about it, everyone near jumps, you've said it - and
     * here come the guards. Cut to the words in the recordings (heard: js/data/kingdom-scene.js), not the quiet after.
     */
    *seenByFolk(e) {
      const g = this.game, p = this.player, said = this.scene.folkLine(NT.ElfFolk.voice(e.id)), t0 = this.time;
      this.tip = null;
      g.audio.play('spotted');
      e.walk = null;
      e.facing = p.x >= e.x ? 1 : -1;
      e.pose('scream');
      e.bark(said.text, said.dur);
      g.audio.voice.play(said.voice, said.dur);
      p.facing = e.x >= p.x ? 1 : -1;
      if (this.inside) yield* this.flushedOut();
      else {
        p.setAnim('startle', true);
        yield 0.4;
      }
      // everyone round about jumps
      g.audio.play('crowdGasp');
      const near = this.folk.filter((o) => o !== e && Math.abs(o.x - p.x) < 240);
      for (const o of near) {
        o.script = true;
        o.mode = 'script';
        o.walk = null;
        o.doubt = 0;
        o.facing = p.x >= o.x ? 1 : -1;
        o.pose('startle');
      }
      yield 0.6;
      near.forEach((o, i) => o.pose(o.rig.app.build === 'kid' || i % 2 ? 'cower' : 'startle'));
      yield () => this.time - t0 >= said.heard;
      yield* this.say('seen', { cut: this.scene.line('seen', this.gender).heard });
      // (anybody right on top of where this is going to happen gets out of it)
      const spot = this.openGround(p.x);
      for (const o of [e, ...near]) if (!o.behind && o.x > p.x - 20 && Math.abs(o.x - spot) < 52) o.walkTo(spot + 66 + (o === e ? 0 : 20), 120, 'flee');
      yield* this.guardsRush(spot);
      // ...and that's that: straight back up, wherever it's back to (there's no lying about under them)
      g.fadeColor = '#000000';
      g.fade = 1;
      this.box.hide();
      g.audio.voice.stop();
      this.resetMarket();
      yield BACK_UP.black;
      g.tweens.to(g, { fade: 0 }, BACK_UP.sec, { ease: Ease.outQuad });
      g.toasts.show(this.whereBack(), { duration: 3.5 });
      this.release();
    }

    /** A step or two back from x (from what's coming at you from the left), and clear of anything you could be stood behind. */
    openGround(x) {
      let to = x + 18;
      for (const c of this.level.covers) if (Math.abs(to - c.x) < c.half + 22) to = c.x + c.half + 24;
      return to;
    }

    /**
     * The two of them, in at the edge of the screen behind you. One shouts it - the other one, the next time - and
     * they're at you, flat out, till they're nearly on you: you scream, and they jump. You're backing off from them all
     * the while, as far as spot (out from behind whatever you were behind: this, you want to see).
     */
    *guardsRush(spot) {
      const g = this.game, p = this.player, v = this.vfx, pair = this.guards;
      const line = ['getHim', 'seeHim'][this.shouts++ % 2], def = this.scene.guardLine(line), said = pair.find((e) => e.id === def.who);
      // room for them to come at you in
      p.facing = -1;
      p.setAnim('backOff', true);
      g.tweens.to(p.body, { x: spot }, 0.75 + def.go, { onComplete: () => p.anim === 'backOff' && p.setAnim('handsOut', true) });
      if (!this.cam) this.cam = { x: this.camX };
      const from = this.clampCam(spot - W * 0.62), edge = Math.min(from, this.camX);
      g.tweens.to(this.cam, { x: from }, 0.45, { ease: Ease.outQuad });
      // in they come (the new one first: he's quicker), and pull up, just long enough to say it
      pair.forEach((e, k) => {
        e.reset();
        e.script = true;
        e.mode = 'script';
        e.x = edge - (k ? 24 : 54);
        e.walkTo(from + (k ? 62 : 26), 300, 'run');
      });
      g.audio.play('guardAlert');
      yield () => pair.every((e) => !e.walk);
      for (const e of pair) e.pose(e === said ? 'shout' : 'ready');
      yield* this.sayGuard(line, { cut: def.go });
      // ...and at you
      g.audio.play('bootsRush');
      for (const e of pair) e.walkTo(spot, RUSH.speed, 'run');
      let puff = 0;
      while (!pair.some((e) => p.x - e.x <= RUSH.near)) {
        const dt = yield null;
        if ((puff -= dt) > 0) continue;
        puff = 0.035;
        for (const e of pair) {
          v.afterimage(e.rig.silhouette(e.frame(), '#e8f0d0'), e.x, e.y, 0.16, 0.5);
          v.dust(e.x - 6, FLOOR, 2, { spread: 4, up: 14 });
        }
      }
      yield* this.jumpedOn();
    }

    /** Nearly on you: you scream it, and off the ground they come, one after the other - and down, on top of you. */
    *jumpedOn() {
      const g = this.game, p = this.player, v = this.vfx, def = this.scene.line('trampled', this.gender);
      g.tweens.kill(p.body);
      p.setAnim('scream', true);
      v.label(p.x, p.y - 54, '!!', '#ff5a3a', true);
      this.box.say({ who: 'left', text: def.text, face: def.face, voice: def.voice, dur: def.dur, heard: def.heard, auto: true, hold: 0.2 });
      this.cueLine = null;
      const jumps = RUSH.jump.map((j) => ({ j, e: this.guards[j.who], from: null, down: false }));
      for (let t = 0; jumps.some((k) => !k.down);) {
        t += yield null;
        for (const k of jumps) {
          const { j, e } = k;
          if (k.down) continue;
          if (t < j.at) { // (the last couple of steps)
            if (p.x - e.x < 44) e.walk = null;
            continue;
          }
          if (k.from === null) {
            k.from = e.x;
            e.walk = null;
            e.over = true;
            e.pose('pounce');
            g.audio.play('leapAt');
            v.dust(e.x, FLOOR, 5, { spread: 6, up: 18 });
            if (j.who === 1) this.letGo(NT.ElfGuards.LOOKS.g2.weapon, e.x + 8, FLOOR - 16, 34, -90); // (his spear)
          }
          // up, and hanging there a moment - and down
          const u = Math.min(1, (t - j.at) / j.sec), h = u < 0.6 ? 1 - Math.pow(1 - u / 0.6, 2.4) : 1 - Math.pow((u - 0.6) / 0.4, 2);
          e.x = lerp(k.from, p.x + j.x, u);
          e.y = FLOOR + j.y * Math.min(1, u * 1.6) - j.up * h;
          if (u < 1) continue;
          k.down = true;
          this.landOn(e, j);
        }
      }
      yield BACK_UP.flat; // (and there you are: long enough to see it)
    }

    /** One of them, landed on you (the second one, on top of the first). */
    landOn(e, j) {
      const g = this.game, p = this.player, v = this.vfx, second = this.floored;
      e.x = p.x + j.x;
      e.y = FLOOR + j.y;
      e.facing = 1;
      e.pose(j.pose);
      this.floored = true;
      p.setAnim('dogpile', true);
      g.audio.play('pileOn', { heavy: second });
      g.camera.shake(second ? 0.42 : 0.32);
      this.box.jolt(second ? 4 : 3);
      v.quake(p.x, FLOOR, { r: second ? 50 : 40 });
      v.dust(p.x, FLOOR, 10, { spread: 22, up: 26 });
    }

    /** (Seen in the market: where it's back to.) */
    whereBack() {
      return pick(CAUGHT.folk).replace('{where}', this.marketFrom.where);
    }

    /** Back to the arch (or the last of the checkpoints), and everyone back to what they were doing. */
    resetMarket() {
      this.level.setArea('town');
      this.outOfHouse();
      this.floored = false;
      this.bits = [];
      for (const e of this.elves) e.reset();
      this.part = 'market';
      this.setGait();
      this.feet();
      this.placeYou(this.marketFrom.from, 1);
    }

    /** Past the market: quiet - nobody about, up here by the castle. The kingdom's own music, and you can walk like anyone. */
    toDistrict() {
      this.part = 'district';
      this.setGait();
      this.bounds();
      this.music('kingdom');
      this.tip = null;
      for (const e of this.elves) e.leave();
      this.level.street.quiet = true;
    }

    // --- the castle -----------------------------------------------------------------------------------

    *intoCastle() {
      const g = this.game, p = this.player;
      yield* this.walkTo(AT.door);
      g.audio.play('doorOpen');
      yield* this.fadeOut(0.45);
      this.level.setArea('hall');
      this.part = 'hall';
      this.feet();
      this.placeYou(HALL.inDoor + 22, 1);
      p.setAnim('idle', true);
      yield 0.2;
      g.audio.play('doorShut', { volume: 0.6 });
      yield* this.fadeIn(0.45);
      this.release();
    }

    *outOfHall() {
      const g = this.game, p = this.player;
      yield* this.walkTo(HALL.inDoor);
      g.audio.play('doorOpen');
      yield* this.fadeOut(0.45);
      this.level.setArea('town');
      this.part = 'district';
      this.bounds();
      this.feet();
      this.placeYou(AT.door - 4, -1);
      p.setAnim('idle', true);
      yield 0.2;
      yield* this.fadeIn(0.45);
      this.release();
    }

    /** Out the back of the hall - and the door bolted behind you. */
    *lockScene() {
      const g = this.game, p = this.player, lv = this.level;
      yield* this.walkTo(HALL.outDoor);
      g.audio.play('doorOpen');
      yield* this.fadeOut(0.45);
      this.toGrounds();
      lv.door = 'shut';
      this.placeYou(GROUNDS.door + 24, -1);
      p.setAnim('idle', true);
      yield 0.15;
      yield* this.fadeIn(0.4);
      // the bolt across it
      p.setAnim('reach', true);
      g.audio.play('doorShut');
      yield 0.3;
      g.audio.play('boltShut');
      lv.door = 'bolted';
      lv.doorShake = 0.4;
      yield 0.6;
      p.facing = 1;
      p.setAnim('wipeBrow', true);
      yield* this.say('locked');
      this.release();
    }

    toGrounds() {
      this.level.setArea('grounds');
      this.part = 'grounds';
      this.feet();
      // (the close-up of the handcuffs going on, painted ahead of time: a picture a frame from here on)
      const look = this.hero.look();
      for (let i = 0; i < NT.CuffsArt.FRAMES; i++) this.warmQueue.push([{ warm: () => NT.CuffsArt.frame(look, i) }, '']);
    }

    /** The training grounds, taken in. Then something hits the door you bolted. */
    *groundsScene() {
      const g = this.game, p = this.player, lv = this.level, v = this.vfx, e = this.g3;
      p.facing = 1;
      p.setAnim('idle', true);
      yield 0.2;
      yield* this.panTo(this.clampCam(p.x + 170 - W / 2), 1.6);
      p.setAnim('look', true);
      yield* this.say('grounds');
      p.setAnim('idle', true);
      yield* this.say('grounds2');
      yield 0.6;
      // ...bang
      g.audio.play('doorPound');
      lv.doorShake = 1;
      g.audio.play('startle');
      p.facing = -1;
      p.setAnim('startle', true);
      v.label(p.x, p.y - 42, '!', '#ff5a3a', true);
      yield 0.8;
      yield* this.panTo(this.clampCam(GROUNDS.door + 150 - W / 2), 0.9);
      g.audio.play('doorPound');
      lv.doorShake = 1;
      yield 0.7;
      g.audio.play('doorPound');
      lv.doorShake = 1;
      yield 0.5;
      // ...and it's in pieces, a guard in it
      e.reset();
      e.away = false;
      e.script = true;
      e.mode = 'script';
      e.x = GROUNDS.door - 6;
      e.facing = 1;
      e.pose('bash');
      this.breakDoor();
      g.tweens.to(e, { x: GROUNDS.door + 18 }, 0.35, { ease: Ease.outQuad });
      yield 1;
      e.pose('handsUp');
      yield* this.sayGuard('handsUp');
      yield* this.panTo(this.followX(), 0.8);
      this.cam = null;
      yield* this.say('brokeIn');
      this.startChase();
      this.release();
    }

    /** The bolted door, in pieces. */
    breakDoor() {
      const g = this.game, lv = this.level, v = this.vfx, x = GROUNDS.door;
      lv.door = 'broken';
      lv.doorShake = 0;
      g.audio.play('doorBreak');
      g.camera.shake(0.35);
      v.dust(x, FLOOR, 12, { spread: 18, up: 30 });
      for (let i = 0; i < 8; i++) {
        this.bits.push({ canvas: V.bit(i), x: x + rand(-14, 14), y: FLOOR - rand(20, 62), vx: rand(50, 180) * (i % 3 ? 1 : 0.5), vy: -rand(60, 210), time: 0, rest: false });
      }
    }

    /** Run! (He's as quick as you - and he's after you.) */
    startChase() {
      const p = this.player, e = this.g3;
      this.part = 'chase';
      this.chase = { speed: this.hero.stats().moveSpeed * CHASE.pace, t: 0 };
      e.script = true;
      e.mode = 'script';
      e.walkTo(p.x, this.chase.speed, 'run');
      this.showTip('run');
    }

    updateChase(dt) {
      const c = this.chase, p = this.player, e = this.g3;
      if (!c || this.cutscene || this.leaving) return;
      c.t += dt;
      e.walk = { x: p.x, speed: c.speed, anim: 'run' };
      e.facing = p.x >= e.x ? 1 : -1;
      if (e.anim !== 'run') e.setAnim('run');
      // jumped at the gate (near enough): over it
      if (p.x >= VAULT_FROM && !p.onGround && p.body.vy < 0) {
        this.chase = null;
        this.begin('vault', this.vaultScene());
        return;
      }
      if (Math.abs(p.x - e.x) < CHASE.leap && p.y > FLOOR - 34) {
        this.chase = null;
        this.begin('cuffed', this.caughtByG3());
      }
    }

    /** Somebody's weapon, let go of: it goes flying, and lies where it lands. */
    letGo(weapon, x, y, vx, vy) {
      if (weapon) this.bits.push({ canvas: NT.ElfGuards.loose(weapon), x, y, vx, vy, time: 0, rest: false });
    }

    /**
     * Got you. He's off the ground at your back, and you're down, flat on your front, the pair of you ploughing along the
     * sand; a knee in your back, your wrists pulled round behind you - close up, the cuffs go on, one and then the other -
     * and you're up on your feet and marched off. All of it again, from the gate.
     */
    *caughtByG3() {
      const g = this.game, p = this.player, e = this.g3, v = this.vfx, dir = p.x >= e.x ? 1 : -1;
      this.tip = null;
      // at you: you're still running, and he's in the air
      const from = e.x, to = clamp(p.x + dir * 20, this.level.minX + 40, this.level.maxX - 6);
      e.walk = null;
      e.over = true;
      e.facing = dir;
      e.pose('pounce');
      this.letGo(NT.ElfGuards.LOOKS.g3.weapon, e.x - dir * 4, FLOOR - 22, -dir * 26, -120);
      p.facing = dir;
      p.pinned = true;
      p.setAnim('run', true);
      g.audio.play('leapAt');
      v.label(p.x, p.y - 46, '!!', '#ff5a3a', true);
      g.tweens.to(p.body, { x: to, y: FLOOR }, CHASE.air, { ease: Ease.linear });
      for (let t = 0; t < CHASE.air;) {
        t += yield null;
        const u = Math.min(1, t / CHASE.air);
        e.x = lerp(from, to - dir * 5, u);
        e.y = FLOOR - 9 * u - CHASE.up * 4 * u * (1 - u);
      }
      // ...and down
      p.body.x = to;
      p.setAnim('tackled', true);
      this.letGo(this.hero.look().weapon, p.x + dir * 12, FLOOR - 18, dir * 130, -130);
      g.audio.play('pileOn', { heavy: true });
      g.audio.play('sandLand');
      g.camera.shake(0.42);
      v.quake(p.x, FLOOR, { r: 46 });
      v.dust(p.x, FLOOR, 12, { spread: 24, up: 30 });
      const end = clamp(to + dir * CHASE.slide, this.level.minX + 40, this.level.maxX + 14);
      for (let t = 0, puff = 0; t < 0.36;) {
        const dt = yield null;
        t += dt;
        p.body.x = lerp(to, end, 1 - Math.pow(1 - Math.min(1, t / 0.36), 2));
        e.x = p.x - dir * 5;
        e.y = FLOOR - 7;
        if ((puff -= dt) > 0) continue;
        puff = 0.03;
        v.dust(p.x + dir * 16, FLOOR, 2, { spread: 5, up: 22 });
      }
      // a knee in your back; your wrists
      e.x = p.x - dir * 11;
      e.y = FLOOR - 3;
      e.pose('pin');
      p.setAnim('pinned', true);
      yield 0.3;
      p.setAnim('wrists', true);
      e.pose('cuffing');
      g.audio.play('collarGrab');
      yield 0.28;
      // clack. clack
      const A = NT.CuffsArt;
      this.closeUp = { t: 0 };
      for (let i = -1; this.closeUp.t < A.LENGTH;) {
        const at = A.stepAt(this.closeUp.t);
        if (at.i !== i) {
          i = at.i;
          if (at.step.clack) g.audio.play('cuffClack');
          if (at.step.tug) g.audio.play('cuffTug');
        }
        this.closeUp.t += yield null;
      }
      this.closeUp = null;
      // up you get - and off with you
      p.facing = -1;
      p.setAnim('cuffed', true);
      e.x = p.x + 19;
      e.y = FLOOR;
      e.facing = -1;
      e.pose('hold');
      yield 0.34;
      p.setAnim('cuffedWalk', true);
      e.pose('march');
      g.audio.play('chainClink', { volume: 0.8 });
      g.tweens.to(p.body, { x: p.x - 52 }, 1.3, { ease: Ease.linear });
      g.tweens.to(e, { x: e.x - 52 }, 1.3, { ease: Ease.linear });
      yield 0.36;
      yield* this.fadeOut(0.45);
      g.tweens.kill(e);
      g.tweens.kill(p.body);
      this.restartAll();
      yield 0.12;
      g.tweens.to(g, { fade: 0 }, 0.35, { ease: Ease.outQuad });
      g.toasts.show(pick(CAUGHT.all), { duration: 4 });
      this.release();
    }

    /** Everything as it was when you came down off the gate. */
    restartAll() {
      const lv = this.level, e = this.g3;
      lv.setArea('town');
      lv.door = 'shut';
      this.bits = [];
      this.outOfHouse();
      lv.street.quiet = false;
      this.met = false;
      this.marketSeen = false;
      this.marketFrom = ARCH;
      this.part = 'lane';
      this.chase = null;
      this.closeUp = null;
      e.reset();
      e.away = true;
      e.script = true;
      e.mode = 'script';
      this.huddle();
      for (const f of this.folk) f.reset();
      this.setGait();
      this.feet();
      this.placeYou(AT.land, 1);
      this.music('sneak');
    }

    /** Up onto the gate, over - and out. */
    *vaultScene() {
      const g = this.game, p = this.player, e = this.g3, gate = V.backGate();
      this.part = 'over';
      this.tip = null;
      p.pinned = true;
      p.body.vy = 0;
      p.facing = 1;
      p.setAnim('jumpUp', true);
      g.audio.play('gateLeap');
      const up = g.tweens.to(p.body, { x: GROUNDS.gate - 4, y: FLOOR - gate.height + 4 }, 0.34, { ease: Ease.outQuad });
      e.walkTo(GROUNDS.gate - 30, Math.max(140, this.hero.stats().moveSpeed), 'run');
      yield () => up.done;
      p.setAnim('perch', true);
      g.audio.play('gateGrab');
      yield 0.22;
      p.setAnim('hopOff', true);
      g.audio.play('whoosh', { dur: 0.3 });
      g.tweens.to(p.body, { x: GROUNDS.gate + 24, y: FLOOR - 26 }, 0.32, { ease: Ease.inQuad });
      yield* this.fadeOut(0.32);
      // (and down the other side of it, in the forest: js/game/states/backwoods-state.js)
      this.leaving = true;
      g.states.change('backwoods', { slot: this.slot, arrive: true });
    }

    // --- you, at things --------------------------------------------------------------------------

    interactables() {
      const p = this.player, lv = this.level, list = [];
      if (this.cutscene || !p.control || this.recalling || this.leaving) return list;
      if (lv.area === 'town' && this.inside) {
        if (!this.inside.pried) list.push({ x: this.inside.door, y: FLOOR, label: 'go back out', act: () => this.begin('door', this.goOut()) });
      } else if (lv.area === 'town') {
        if (this.met && (this.part === 'watch' || this.part === 'market')) {
          for (const h of lv.houses) if (h.usable && !h.pried && Math.abs(h.door - p.x) < 40) list.push({ x: h.door, y: FLOOR, label: 'hide inside', act: () => this.begin('door', this.goIn(h)) });
        }
        if (this.part === 'district') list.push({ x: AT.door, y: FLOOR, label: 'go into the castle', act: () => this.begin('in', this.intoCastle()) });
      } else if (lv.area === 'hall') {
        list.push({ x: HALL.inDoor, y: FLOOR, label: 'go back out', act: () => this.begin('in', this.outOfHall()) });
        list.push({ x: HALL.outDoor, y: FLOOR, label: 'go through the door', act: () => this.begin('lock', this.lockScene()) });
      }
      return list;
    }

    targets() {
      return [];
    }

    inCombat() {
      return false;
    }

    /** The recall: not in here (the flash would give you away). */
    recall() {
      this.game.audio.play('error');
      this.game.toasts.show('not in here. the flash would give you away.');
    }

    // --- skipping ---------------------------------------------------------------------------------

    skippable() {
      return this.cutscene && !this.leaving && !!this.beat && SKIPPABLE.has(this.beat);
    }

    /** Hold [pause]: to the end of whatever's on. */
    skip() {
      if (!this.skippable()) return;
      const g = this.game, p = this.player, lv = this.level, beat = this.beat;
      g.scripts.stop(this.script);
      g.audio.voice.stop();
      this.box.hide();
      this.cues = [];
      if (this.cam) g.tweens.kill(this.cam);
      this.cam = null;
      g.tweens.kill(g);
      g.tweens.kill(p.body);
      g.fade = 0;
      p.pinned = false;
      p.animRate = 1;
      if (beat === 'arrive') {
        this.placeYou(AT.land, 1);
        this.music('sneak');
        if (!this.title) this.title = { time: 0 };
      } else if (beat === 'guards') {
        this.met = true;
        this.startPatrol();
        this.part = 'watch';
        this.showTip('hide');
      } else if (beat === 'crowd') {
        this.marketSeen = true;
        this.part = 'market';
      } else if (beat === 'caught') {
        this.resetWatch();
        g.toasts.show(pick(CAUGHT.guard), { duration: 3.5 });
      } else if (beat === 'seen') {
        this.resetMarket();
        g.toasts.show(this.whereBack(), { duration: 3.5 });
      } else if (beat === 'lock') {
        if (lv.area !== 'grounds') {
          this.toGrounds();
          this.placeYou(GROUNDS.door + 24, 1);
        }
        lv.door = 'bolted';
      } else if (beat === 'grounds') {
        const e = this.g3;
        if (lv.door !== 'broken') this.breakDoor();
        g.tweens.kill(e);
        e.reset();
        e.away = false;
        e.x = GROUNDS.door + 18;
        e.facing = 1;
        this.startChase();
      } else if (beat === 'cuffed') {
        g.tweens.kill(this.g3);
        this.restartAll();
        g.toasts.show(pick(CAUGHT.all), { duration: 4 });
      }
      this.setGait();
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
      this.beatT += dt;
      this.updateSkip(dt);
      this.time += dt;
      this.level.update(dt, this.camX, p);
      this.vfx.update(dt);
      if (!this.inside) p.update(dt); // (in a house you're stood still in the dark, out of it)
      this.updateHouse(dt);
      for (const tm of this.timers.slice()) {
        tm.t -= dt;
        if (tm.t > 0) continue;
        this.timers.splice(this.timers.indexOf(tm), 1);
        tm.fn();
      }
      this.updateElves(dt);
      this.updateChase(dt);
      this.updateBits(dt);
      this.box.update(dt);
      this.updateCues();
      this.updateStory();
      this.updateCamera(dt);
      if (this.tipTime > 0) {
        this.tipTime -= dt;
        if (this.tipTime <= 0) this.tip = null;
      }
      this.hud.prompt = !this.cutscene && p.control ? this.promptText() : null;
      this.hud.update(dt);
      if (this.title) {
        this.title.time += dt;
        if (this.title.time > 7.4) this.title = null;
      }
      this.saveTimer -= dt;
      if (this.saveTimer <= 0) {
        this.saveTimer = 30;
        this.save();
      }
    }

    /** What happens next, if anything: the guards, the market, the quiet past it; the grounds. */
    updateStory() {
      const p = this.player, lv = this.level;
      if (this.cutscene || this.leaving || this.recalling || !p.control || !p.onGround) return;
      if (lv.area === 'town') {
        if (!this.met && p.x >= AT.guards) this.begin('guards', this.guardsScene());
        else if (this.met && !this.marketSeen && p.x >= AT.crowd) this.begin('crowd', this.crowdScene());
        else if (this.part === 'market' && p.x >= AT.quiet) this.toDistrict();
        else if (this.part === 'market') {
          for (const c of CHECKPOINTS) if (p.x >= c.at && c.from > this.marketFrom.from) this.marketFrom = c;
        }
      } else if (lv.area === 'grounds' && this.part === 'grounds' && p.x >= GROUNDS_SEE) {
        this.begin('grounds', this.groundsScene());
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
    }

    updateCamera(dt) {
      if (this.cam) {
        this.camX = this.cam.x;
        return;
      }
      this.camX += (this.followX() - this.camX) * Math.min(1, dt * 4.5);
    }

    // --- drawing ----------------------------------------------------------------------------------

    renderWorld(ctx) {
      const cam = this.game.camera, p = this.player, lv = this.level, area = lv.area;
      const camX = Math.round(this.camX), sx = Math.round(cam.shakeX), sy = Math.round(cam.shakeY);
      const ox = -camX + sx, oy = sy; // (where things in the world go; the place's painting takes camX, and just the shake)
      const seen = (e) => !e.away && e.x + ox > -80 && e.x + ox < W + 80;
      lv.renderBack(ctx, camX, sx, sy);
      if (area === 'town') {
        for (const e of this.elves) if (e.behind && seen(e)) e.render(ctx, ox, oy);
        lv.renderStalls(ctx, camX, sx, sy);
        if (this.watching) for (const e of this.elves) if (seen(e)) e.renderSight(ctx, ox, oy);
        this.renderBits(ctx, ox, oy);
        for (const e of this.guards) if (e.over && seen(e)) e.renderShadow(ctx, ox, oy);
      } else if (area === 'grounds') {
        this.renderBits(ctx, ox, oy);
      }
      this.vfx.render(ctx, ox, oy, 'back');
      this.vfx.render(ctx, ox, oy, 'trail'); // (the guards, that fast)
      if (area === 'town') for (const e of this.elves) if (!e.behind && !e.over && seen(e)) e.render(ctx, ox, oy);
      if (area === 'grounds' && !this.g3.over && seen(this.g3)) this.g3.render(ctx, ox, oy);
      if (this.doorway) this.renderInDoorway(ctx, ox, oy);
      else if (!this.inside && !this.floored) p.render(ctx, ox, oy);
      if (area === 'grounds' && this.g3.over && seen(this.g3)) this.g3.render(ctx, ox, oy); // (on top of you)
      this.vfx.render(ctx, ox, oy, 'front');
      lv.renderFront(ctx, camX, sx, sy);
      // jumped on: you, flat out, in front of whatever you were stood behind - and them, on top (g2 first: g1's sat on him)
      if (this.floored) p.render(ctx, ox, oy);
      for (const e of [this.guards[1], this.guards[0]]) if (area === 'town' && e.over && seen(e)) e.render(ctx, ox, oy);
      // you, out of sight behind something: faintly, through it (so you can see where you are)
      if (area === 'town' && this.hidden() && !this.inside && !this.doorway && !this.floored) {
        ctx.save();
        ctx.globalAlpha = 0.35;
        p.render(ctx, ox, oy);
        ctx.restore();
      }
      this.vfx.render(ctx, ox, oy, 'glow');
      if (area === 'town') for (const e of this.elves) if (seen(e)) e.renderOver(ctx, ox, oy);
      if (area === 'grounds' && seen(this.g3)) this.g3.renderOver(ctx, ox, oy);
    }

    /** What's lying about: the grounds' door, in pieces; a guard's spear, let go of. */
    renderBits(ctx, ox, oy) {
      for (const b of this.bits) {
        if (b.time > 9 || (b.time > 7.5 && Math.floor(b.time * 12) % 2)) continue;
        ctx.drawImage(b.canvas, Math.round(b.x - b.canvas.width / 2 + ox), Math.round(b.y - b.canvas.height + oy));
      }
    }

    /** You, going in at a door (or coming out of one): inside its frame, fading into (out of) the dark of it. */
    renderInDoorway(ctx, ox, oy) {
      const D = this.doorway, r = this.level.doorRect(D.h);
      if (D.fade >= 1) return;
      ctx.save();
      ctx.beginPath();
      ctx.rect(r.x + ox, r.y + oy, r.w, FLOOR + 4 - r.y);
      ctx.clip();
      ctx.globalAlpha = 1 - D.fade;
      this.player.render(ctx, ox, oy);
      ctx.restore();
    }

    renderUI(ctx) {
      const g = this.game, K = NT.UITheme.COLORS, font = NT.Fonts.small;
      if (this.closeUp) {
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, W, NT.Config.height);
        NT.CuffsArt.render(ctx, this.hero.look(), this.closeUp.t, 0, (NT.Config.height >> 1) - NT.CuffsArt.H);
      }
      this.hud.renderPrompt(ctx); // (the rest of the HUD stays away in here)
      if (this.title) this.renderTitle(ctx);
      this.box.render(ctx);
      if (this.tip && this.box.open <= 0.01) {
        const c = Math.floor(this.time * 2) % 2 ? K.paper : K.gold;
        this.renderPlate(ctx, W / 2 - font.measure(this.tip) / 2, 34, font.measure(this.tip)); // (up top, as the box is: the toasts have the bottom)
        font.draw(ctx, this.tip, W / 2, 34, { color: c, align: 'center' });
      }
      if (this.skippable() && (this.beatT < 4 || this.skipHint > 0 || this.skipHold > 0)) {
        const key = NT.Keybinds.label(g.keybinds.get('pause')[0]);
        const x = W - 8, y = 6, text = 'hold [' + key + '] to skip';
        this.renderPlate(ctx, x - font.measure(text), y, font.measure(text));
        font.draw(ctx, text, x, y, { color: this.skipHold > 0 ? K.paper : '#b8a8c8', align: 'right' });
        if (this.skipHold > 0) {
          ctx.fillStyle = K.panelDark;
          ctx.fillRect(x - 60, y + 11, 60, 3);
          ctx.fillStyle = K.gold;
          ctx.fillRect(x - 60, y + 11, Math.round(60 * Math.min(1, this.skipHold)), 3);
        }
      }
      for (const s of g.screens.list) if (s !== g.menu) s.render(ctx);
    }

    /** Something dark behind a line of small writing (x: its left edge, y: its top, w px of it): the leaves are too busy to read it on. */
    renderPlate(ctx, x, y, w) {
      ctx.save();
      ctx.globalAlpha = 0.78;
      ctx.fillStyle = NT.UITheme.COLORS.ink;
      ctx.fillRect(Math.round(x) - 5, y - 3, Math.round(w) + 10, 14);
      for (const side of [Math.round(x) - 6, Math.round(x) + Math.round(w) + 5]) ctx.fillRect(side, y - 2, 1, 12); // (the corners off it)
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
      if (this.cutscene || this.recalling) {
        const advance = kb.matches('interact', code) || kb.matches('attack', code) || kb.matches('jump', code) || code === 'Enter' || code === 'NumpadEnter' || code === 'Space';
        if (advance && this.box.busy) this.box.advance();
        return;
      }
      NT.PlayState.prototype.key.call(this, code);
    }
  }

  KingdomState.CREEP = CREEP;
  KingdomState.SNEAK = SNEAK;
  KingdomState.ROLL = ROLL;
  KingdomState.FOLK = FOLK;
  KingdomState.G1_ROUTE = G1_ROUTE;
  KingdomState.G2_ROUTE = G2_ROUTE;
  KingdomState.VAULT_FROM = VAULT_FROM;
  KingdomState.GROUNDS_SEE = GROUNDS_SEE;
  KingdomState.CHECKPOINTS = CHECKPOINTS;
  KingdomState.RUSH = RUSH;
  NT.KingdomState = KingdomState;
})(window.NT);
