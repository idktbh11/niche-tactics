/*
 * PlayState: the game. You wake up on the floor of a weird facility with
 * the lights flickering, get up (slowly), pick up your weapon, and then it's
 * yours: a training dummy to hit, a console to make it hit back, a couple of
 * things to wear, a skill tree to fill - and a door at the end of the room
 * that you can break, and everything past it (js/game/play/breakout.js).
 * A save that's already out of the training room skips the wake-up and
 * starts at its checkpoint. Past koa the story's out where your class landed
 * (js/game/states/desert-state.js, frost-state.js, forest-state.js, over the forest's gate kingdom-state.js,
 * and over that one backwoods-state.js); you're only back here by koa's facility recall, in the training room -
 * and the recall takes you back out again. Anybody who's with you out there comes too (js/game/play/companion.js).
 *
 * Owns the level, the player, the dummy, the breakout (door, enemies,
 * shutters), projectiles, VFX and the HUD. Menus (pause, inventory, skill
 * tree, settings) pause the simulation. Dying is js/game/play/death.js: onDeath() is the place's part in it, and
 * comeRound() where it puts you when you try again.
 */
(function (NT) {
  'use strict';

  const { Ease, clamp, rand, pick } = NT.Utils;
  const { Arrow, FloorArrow, Wave, RainArrow, VolleyArrow, SkyArrow, WindArrow, Orb, Bullet, solidAt } = NT.Projectiles;
  const { Turret } = NT.Summons;

  const PICKUPS = [
    { id: 'hardHat', x: 444, y: 252 },
    { id: 'jumpsuit', x: 387, y: 236, hang: true },
  ];

  const LINES = {
    door: ['locked. a sticky note on it says "coming soon(ish)".', 'still locked. it looks like it would dent, though.', 'you knock. nobody answers. the door seems smug. hit it?'],
    gate: ['locked down. the light\'s red. maybe deal with security in here first.', 'still locked. the shutter is not impressed.'],
    blast: ['the blast door won\'t budge while there\'s security around.', 'it\'s a blast door. it is, as advertised, very door.'],
    hallway: ['it\'s a very long hallway.', 'still a very long hallway.', 'you squint. it keeps going.'],
    monitors: ['"subject 001: awake. expected: never." rude.', 'one screen just says "!!". helpful.', 'the heartbeat on the screen is yours. probably.'],
    pod: ['your pod. it\'s broken. you might have done that.', 'there\'s goo everywhere. you were in the goo.', 'the label says "do not open until ready". you were not ready.'],
    vent: ['a vent cover, screwed on tight. it looks like it would come off if you hit it.', 'still screwed on. hit it?'],
    ventSealed: ['the vent\'s been welded shut. koa\'s work, probably.', 'still welded. koa really doesn\'t want visitors.'],
    modes: {
      bag: 'dummy mode: punching bag. it just stands there and takes it.',
      fight: 'dummy mode: fights back. block when it winds up!',
      shoot: 'dummy mode: shoots. block the orbs. the sword holder can deflect them.',
    },
  };

  class PlayState {
    constructor(game) {
      this.game = game;
      this.death = new NT.Death(this);
    }

    /** params: { slot, fromClassSelect, recalled (back from out there by the recall), biomeX (where you were out there: the desert, the frostlands, the forest) } */
    enter(params) {
      const g = this.game;
      this.slot = params.slot;
      this.hero = new NT.Hero(params.slot);
      this.level = new NT.Facility(g);
      this.vfx = new NT.VFX(g);
      this.time = 0;
      this.hitstop = 0;
      this.slow = 0;
      this.projectiles = [];
      this.floorArrows = [];
      this.timers = [];
      const L = this.level.L;
      this.breakout = new NT.Breakout(this);
      const resuming = this.hero.story.door; // already out of the training room: start at the checkpoint
      this.recalled = !!params.recalled; // back from out there: in the training room
      this.biomeX = params.biomeX;
      this.backTo = params.backTo || null; // (where the recall takes you back out to, if not where your class lands: { state, params } - the top of the wall)
      const startX = this.recalled ? L.wake.x + 60 : resuming ? this.breakout.startX() : L.wake.x;
      this.player = new NT.Player(this, this.hero, startX, this.level.floor);
      this.dummy = new NT.Dummy(this, L.dummy.x, this.level.floor);
      this.pal = this.hero.story.ellia ? new NT.Companion(this, startX - 26) : null; // (ellia, once she's coming with you)
      this.pickups = PICKUPS.filter((p) => !this.hero.found.includes(p.id) && !this.hero.owns(p.id)).map((p) => Object.assign({ icon: NT.FacilityArt.itemPickup(p.id) }, p));
      this.hud = new NT.HUD(this);
      this.camX = clamp(this.player.x - NT.Config.width / 2, 0, Math.min(this.level.width - NT.Config.width, this.breakout.cameraMax()));
      this.lineIndex = {};
      this.saveTimer = 30;
      this.leaving = false;
      this.recalling = false; // (or the recall only ever works once)
      this.cutscene = true;
      this.hintCooldown = 0;
      const weapon = this.hero.item('weapon');
      this.floorWeapon = !resuming && this.hero.armed && weapon && weapon.visual ? NT.FacilityArt.floorWeapon(weapon.visual) : null;
      g.logo.visible = false;
      g.menu.locked = true;
      g.toasts.clear();
      g.fade = 1;
      g.fadeColor = this.recalled ? '#ffffff' : '#000000'; // (the recall's flash)
      g.camera.y = 0;
      g.cursor.set('none'); // no mouse cursor in the game (menus bring it back)
      g.audio.music.stop(1.2);
      this.player.rig.warm();
      for (const e of this.breakout.enemies) if (e.rig && !e.rig.warmed) e.rig.warmed = (e.rig.warm(NT.Enemies.GUARD_ANIMS), true);
      this.script = g.scripts.start(resuming ? this.resume() : this.wakeUp(params.fromClassSelect ? 2 : 1));
    }

    /** Continuing a save past the training room: lights already on, straight in at the checkpoint. */
    *resume() {
      const g = this.game, p = this.player;
      p.control = false;
      p.state = 'scripted';
      p.facing = 1;
      p.setAnim('idle', true);
      this.level.power = 1;
      if (this.recalled) {
        // out of the recall's light, in the training room
        yield 0.12;
        g.audio.ambient(true);
        g.audio.play('recallArrive');
        g.tweens.to(g, { fade: 0 }, 0.5, { ease: Ease.outQuad, onComplete: () => (g.fadeColor = '#000000') });
        const v = this.vfx;
        v.add(new NT.VFX.GroundRing(p.x, p.y, 26, 0.5, '#7cf0e0', 2));
        v.twinkle(p.x, p.y - 20, 16, ['#ffffff', '#7cf0e0'], 12);
        v.dust(p.x, p.y, 6, { spread: 10, up: 14 });
        yield 0.3;
        this.startPlaying();
        const out = NT.Hero.place(this.slot.classId);
        g.toasts.show('the facility recall brought you back to the training room. use it again to go back out to ' + out + '.', { duration: 5, icon: '\u2302' });
        return;
      }
      yield 0.5;
      g.audio.ambient(true);
      g.tweens.to(g, { fade: 0 }, 0.9, { ease: Ease.inOutQuad });
      yield 0.4;
      this.startPlaying();
    }

    exit() {
      const g = this.game;
      this.death.reset();
      g.scripts.stop(this.script);
      g.audio.ambient(false);
      g.cursor.set('arrow');
      g.logo.visible = true;
      this.save();
      this.vfx.clear();
    }

    save() {
      this.game.saves.saveProgress(this.slot.id, this.hero.toProgress());
    }

    // --- the wake-up -----------------------------------------------------------------

    *wakeUp(black) {
      const g = this.game, p = this.player, L = this.level;
      p.control = false;
      p.state = 'scripted';
      p.facing = 1;
      p.setAnim('lie', true);
      L.power = 0;
      for (const l of L.lights) l.on = false;
      yield black; // a black screen first
      g.audio.ambient(true);
      g.tweens.to(g, { fade: 0 }, 1.8, { ease: Ease.inOutQuad });
      yield 1.6;
      // the lights stutter on, one at a time (the training room's; the rest of the facility is already lit)
      L.power = 1;
      const room = (l) => l.x < L.L.bulkhead.x;
      for (const l of L.lights) if (!room(l) && !l.room) l.on = true;
      const order = L.lights.filter(room).sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x));
      for (const l of order) {
        l.on = true;
        l.burst = rand(0.35, 0.7);
        l.wait = rand(2, 5);
        g.audio.play('flicker', { pitch: rand(0.85, 1.1) });
        yield 0.32;
      }
      yield 0.8;
      // eyes open
      p.setAnim('lieAwake', true);
      yield () => p.animTick >= p.rig.anim('lieAwake').ticks;
      // and up!
      const sitUp = p.rig.anim('sitUp');
      g.audio.play('gasp');
      p.setAnim('sitUp', true);
      this.vfx.dust(p.x - 6, p.y, 6, { spread: 10, up: 16 });
      g.camera.shake(0.12);
      yield () => p.animTick >= sitUp.marks.sat;
      yield 0.3;
      p.facing = -1; // look around
      yield 0.55;
      p.facing = 1;
      yield () => p.animTick >= sitUp.ticks;
      p.setAnim('standUp', true);
      g.audio.play('getUp');
      yield () => p.animTick >= p.rig.anim('standUp').ticks;
      // pick up your weapon
      const reach = p.rig.anim('reach');
      p.setAnim('reach', true);
      yield () => p.animTick >= reach.ticks * 0.4;
      if (this.floorWeapon) {
        this.floorWeapon = null;
        g.audio.play('equip');
        this.vfx.twinkle(p.x + 12, p.y - 4, 8, ['#ffffff', p.colors.light]);
      } else {
        g.audio.play('wrapsTighten');
      }
      yield () => p.animTick >= reach.ticks;
      this.startPlaying();
    }

    startPlaying() {
      const g = this.game, p = this.player;
      this.cutscene = false;
      g.scripts.stop(this.script);
      this.level.power = 1;
      for (const l of this.level.lights) l.on = !l.room || this.level.mainLit;
      this.floorWeapon = null;
      if (g.fade > 0) g.tweens.to(g, { fade: 0 }, 0.4);
      p.control = true;
      p.toFree();
      g.tweens.to(this.hud, { show: 1 }, 0.5, { ease: Ease.outBack });
      g.tweens.to(this.hud, { controls: 1 }, 0.5, { delay: 0.3, ease: Ease.outBack });
      this.controlsTimer = 10;
      g.audio.ambient(true);
    }

    skipCutscene() {
      if (!this.cutscene) return;
      const p = this.player;
      this.game.tweens.kill(this.game);
      this.startPlaying();
      p.setAnim('idle', true);
    }

    // --- the world ---------------------------------------------------------------------

    /** Everything the player can hit: the dummy, the door while it stands, every enemy still up. */
    targets() {
      return this.breakout.targets([this.dummy]);
    }

    spawnArrow(p, o) {
      this.projectiles.push(new Arrow(this, p, o));
    }

    spawnBullet(shooter, x, y, angle) {
      this.projectiles.push(new Bullet(this, shooter, x, y, angle));
    }

    /** Where a straight line from (x, y) first meets a wall or the player (for laser sights). */
    rayEnd(x, y, angle, max) {
      const dx = Math.cos(angle), dy = Math.sin(angle);
      const r = this.player.hurtbox();
      for (let d = 0; d < max; d += 2) {
        const px = x + dx * d, py = y + dy * d;
        if (solidAt(this.level, px, py) || (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h)) return { x: px, y: py, d };
      }
      return { x: x + dx * max, y: y + dy * max, d: max };
    }

    /** Is there a wall or a crate between two points? (an enemy deciding whether it has a clear shot) */
    lineBlocked(x0, y0, x1, y1) {
      const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 3));
      for (let i = 1; i < n; i++) {
        const t = i / n;
        if (solidAt(this.level, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)) return true;
      }
      return false;
    }

    /** An enemy went down: that's where experience comes from (nothing else gives any), and the section may be clear. */
    onEnemyKilled(e) {
      this.markKilled(e);
      const ups = this.hero.addXp(e.xp);
      this.vfx.label(e.x, e.y - e.height - 16, '+' + e.xp + ' xp', '#ffe27a', true);
      this.game.audio.play('xpGain');
      if (ups) this.levelUp();
      this.breakout.onEnemyKilled(e);
    }

    /** Down for good: it never comes back, wherever it was (no farming experience), and the save knows it now. */
    markKilled(e) {
      if (!e.killId || this.hero.killed.has(e.killId)) return;
      this.hero.killed.add(e.killId);
      this.save();
    }

    dropArrow(x, y, dir, angle) {
      if (this.floorArrows.length > 40) this.floorArrows.shift();
      this.floorArrows.push(new FloorArrow(this, clamp(x, this.level.minX + 4, this.level.maxX - 4), y, dir, angle));
    }

    spawnWave(p, o) {
      this.projectiles.push(new Wave(this, p, o));
      if (!o.quiet) this.game.audio.play(o.kind === 'blade' ? 'swordBeam' : 'shockwave');
    }

    spawnWindArrow(p, o) {
      this.projectiles.push(new WindArrow(this, p, o));
    }

    /** The archer's volley: one arrow up, a rain of them coming down on whatever is in front. */
    volley(p, from) {
      this.projectiles.push(new SkyArrow(this, from.x, from.y, p.facing));
      let center = p.x + p.facing * 120;
      let best = 260;
      for (const t of this.targets()) {
        const d = (t.x - p.x) * p.facing;
        if (d > -10 && d < best) {
          best = d;
          center = t.x;
        }
      }
      center = clamp(center, this.level.minX + 20, this.level.maxX - 20);
      this.vfx.add(new NT.VFX.GroundRing(center, this.level.floor, 34, 0.55, '#9ee8a2', 1));
      const order = [0, 4, 8, 2, 6, 1, 5, 3, 7];
      order.forEach((k, n) => this.projectiles.push(new VolleyArrow(this, p, center - 32 + k * 8 + rand(-2, 2), 0.45 + n * 0.045, 7)));
      this.later(0.45, () => this.game.audio.play('volleyRain'));
    }

    /** The mage's two arcane turrets: they appear either side of them and circle round them from then on. */
    summonTurrets(p) {
      const life = 9;
      this.projectiles.push(new Turret(this, p, p.x - p.facing * 18, p.y - 32, 0.35, life, p.facing > 0 ? Math.PI : 0));
      this.projectiles.push(new Turret(this, p, p.x + p.facing * 22, p.y - 40, 0.9, life, p.facing > 0 ? 0 : Math.PI));
    }

    /** Run something after a delay (game time, paused with the game). */
    later(seconds, fn) {
      this.timers.push({ t: seconds, fn });
    }

    spawnOrb(dummy, target) {
      this.projectiles.push(new Orb(this, dummy, target));
    }

    arrowStorm(p, t) {
      for (let i = 0; i < 5; i++) this.projectiles.push(new RainArrow(this, p, t, 0.15 + i * 0.09));
      this.game.audio.play('arrowStorm');
    }

    /** A burst that hits everything around a point. */
    blast(p, x, y, radius, dmg, color, sound) {
      const v = this.vfx;
      v.ring(x, y, 4, radius, 4, 0.3, color);
      v.ring(x, y, 2, radius * 0.6, 2, 0.22, '#ffffff');
      v.burst(x, y, 14, 12, color, 0.22);
      v.flash(color, 0.18, 0.1);
      this.game.audio.play(sound);
      this.game.camera.shake(0.3);
      for (const t of this.targets()) {
        const r = t.hurtbox();
        const cx = clamp(x, r.x, r.x + r.w), cy = clamp(y, r.y, r.y + r.h);
        if (Math.hypot(cx - x, cy - y) <= radius) p.strikeTarget(t, dmg, { point: { x: cx, y: cy }, kb: 150, hitstop: 0.06, heavy: true, sound: 'hitKick', dir: t.x > x ? 1 : -1 });
      }
    }

    kiBurst(p) {
      this.blast(p, p.x, p.y - 18, 44, 8, '#ff9c86', 'kiBurst');
      this.vfx.label(p.x, p.y - 46, 'ki burst!', '#ff9c86', true);
    }

    nova(p) {
      this.blast(p, p.x, p.y - 18, 52, 10, '#d6abff', 'nova');
    }

    /**
     * The mage's beam: an instant line that stops at the first wall or target
     * (o.pierce: goes through targets, hitting every one on the line).
     */
    castBeam(p, o) {
      const v = this.vfx;
      const y = p.y - 20;
      const x0 = p.x + p.facing * 15;
      let x1 = x0 + p.facing * o.range;
      for (const s of this.level.solids) {
        if (y < s.y || y >= s.y + s.h) continue;
        if (p.facing > 0 && s.x >= x0 && s.x < x1) x1 = s.x;
        if (p.facing < 0 && s.x + s.w <= x0 && s.x + s.w > x1) x1 = s.x + s.w;
      }
      const hits = [];
      for (const t of this.targets()) {
        const r = t.hurtbox();
        if (y < r.y || y > r.y + r.h) continue;
        const edge = p.facing > 0 ? r.x : r.x + r.w;
        if ((edge - x0) * p.facing >= -6 && (x1 - edge) * p.facing > 0) {
          hits.push({ t, edge });
          if (!o.pierce) x1 = edge + p.facing * 3;
        }
      }
      if (!o.pierce && hits.length > 1) {
        // only the nearest one
        hits.sort((a, b) => (a.edge - b.edge) * p.facing);
        hits.length = 1;
      }
      const big = o.big;
      v.beam(x0, x1, y, { thick: o.thick || (big ? 7 : 5), life: o.life || (big ? 0.24 : 0.2) });
      v.add(new NT.VFX.FramesType(NT.VFX.star(big ? 7 : 5, ['#ffffff', '#d6abff', '#1b1420']), x0, y, { fps: 30 }));
      v.ring(x0, y, 1, o.pierce ? 14 : 8, 2, 0.12, '#d6abff');
      v.burst(x1, y, 8, 8, '#e6d6ff', 0.15);
      v.sparks(x1, y, -p.facing, 8, ['#ffffff', '#e6d6ff', '#b07cff', '#6a2fb8']);
      if (!o.pierce) this.game.audio.play('beamFire', { echo: !!o.echo });
      // (it knocks them clean away: NT.Player.KNOCKBACK)
      const kb = NT.Player.KNOCKBACK[o.pierce || big ? 'bigBeam' : 'beam'];
      for (const h of hits) p.strikeTarget(h.t, o.dmg, { magic: true, point: { x: o.pierce ? h.edge + p.facing * 3 : x1, y }, kb: o.pierce ? 260 : 220, hitstop: 0.05, heavy: !!o.pierce, sound: 'beamHit', knockback: kb });
    }

    slowmo(seconds) {
      this.slow = Math.max(this.slow, seconds);
    }

    /** Is anything out here fighting you right now? (no passive health regen while it is) */
    inCombat() {
      return this.breakout.engaged();
    }

    levelUp() {
      const p = this.player, v = this.vfx, g = this.game;
      v.ring(p.x, p.y - 16, 4, 34, 3, 0.4, '#ffe27a');
      v.ring(p.x, p.y - 16, 2, 22, 2, 0.3, '#ffffff');
      v.burst(p.x, p.y - 16, 16, 16, '#fff0a0', 0.3);
      v.twinkle(p.x, p.y - 10, 24, ['#ffffff', '#ffe27a', '#e4b43c'], 12);
      v.label(p.x, p.y - 50, 'level up!', '#ffe27a', true);
      g.audio.play('levelUp');
      const key = NT.Keybinds.label(g.keybinds.get('skills')[0]);
      g.toasts.show('level ' + this.hero.level + '! you have a skill point. press [' + key + '] for the skill tree.', { duration: 4, icon: '\u2191' });
      this.save();
    }

    // --- dying (js/game/play/death.js) ---------------------------------------------------

    /** Whose jokes they are (js/data/death-lines.js: PLACES). */
    get deathPlace() {
      return this.game.states.currentName;
    }

    /** You've just died: anything here that should know about it there and then. */
    onDeath() {}

    /** ...and you're having another go, and nobody can see a thing: where you are, and what's about. */
    comeRound() {
      const p = this.player, D = this.dummy;
      this.projectiles = this.projectiles.filter((pr) => !(pr instanceof Orb) && !(pr instanceof Bullet));
      if (this.breakout.past()) {
        this.breakout.comeRound();
        return;
      }
      // the training room: where you fell, but not so close to the dummy that it's you again before you're up
      if (Math.abs(p.x - D.x) < 80) p.body.x = D.x - 80;
      p.body.y = this.level.floor;
    }

    hint(text) {
      if (this.hintCooldown > 0) return;
      this.hintCooldown = 4;
      this.game.toasts.show(text);
    }

    line(kind) {
      const list = LINES[kind];
      const i = this.lineIndex[kind] || 0;
      this.lineIndex[kind] = i + 1;
      return list[Math.min(i, list.length - 1)];
    }

    // --- tools -------------------------------------------------------------------------

    /** Something used from the bag. */
    useItem(id) {
      const it = NT.Items.get(id);
      if (it && it.use === 'recall') this.recall();
    }

    /**
     * Koa's facility recall: a column of light, a flash, and you're back in the training room.
     * Once you've been out where your class lands (the desert, the frostlands, the forest), it takes you back out there instead.
     */
    recall() {
      const g = this.game, p = this.player, L = this.level.L, v = this.vfx, play = this;
      if (this.recalling || this.cutscene || this.leaving || !p.control || p.state === 'ko') {
        g.audio.play('error');
        g.toasts.show('the recall won\'t work right now.');
        return;
      }
      if (this.hero.story[NT.Hero.biome(this.slot.classId)]) { // (landing there sets the flag with the place's name)
        this.recallOut();
        return;
      }
      const home = L.wake.x + 60;
      if (Math.abs(p.x - home) < 90) {
        g.audio.play('error');
        g.toasts.show('you\'re already in the training room. the recall beeps at you, unimpressed.');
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
        // the light comes down on you...
        for (let k = 0; k < 14; k++) {
          v.particles.spawn({ x: p.x + rand(-10, 10), y: p.y - rand(0, 40), vx: rand(-6, 6), vy: -rand(40, 110), life: rand(0.4, 0.8), colors: ['#ffffff', '#7cf0e0', '#d8352a'], size: pick([1, 2]), layer: 1 });
        }
        v.add(new NT.VFX.GroundRing(p.x, p.y, 20, 0.6, '#7cf0e0', 2));
        yield 0.35;
        v.ring(p.x, p.y - 20, 2, 24, 2, 0.3, '#7cf0e0');
        v.twinkle(p.x, p.y - 20, 14, ['#ffffff', '#7cf0e0', '#ff8a7a'], 10);
        yield 0.3;
        // ...a flash...
        g.fadeColor = '#ffffff';
        const out = g.tweens.to(g, { fade: 1 }, 0.18, { ease: Ease.inQuad });
        yield () => out.done;
        play.projectiles = play.projectiles.filter((pr) => !(pr instanceof Bullet));
        p.body.x = home;
        p.body.y = play.level.floor;
        p.body.vy = 0;
        p.facing = 1;
        play.camX = clamp(p.x - NT.Config.width / 2, 0, Math.min(play.level.width - NT.Config.width, play.breakout.cameraMax()));
        yield 0.12;
        // ...and you're home
        g.audio.play('recallArrive');
        g.tweens.to(g, { fade: 0 }, 0.5, { ease: Ease.outQuad, onComplete: () => (g.fadeColor = '#000000') });
        v.add(new NT.VFX.GroundRing(p.x, p.y, 26, 0.5, '#7cf0e0', 2));
        v.twinkle(p.x, p.y - 20, 16, ['#ffffff', '#7cf0e0'], 12);
        v.dust(p.x, p.y, 6, { spread: 10, up: 14 });
        p.toFree();
        p.control = true;
        play.recalling = false;
        play.save();
      })());
    }

    /** ...and back out to where you were: backTo, or else (over the forest's gate) the kingdom or the far side of it, or else your class's landing place, biomeX along (js/game/states/biome-state.js). */
    recallOut() {
      const g = this.game, p = this.player, v = this.vfx, play = this;
      this.recalling = true;
      p.control = false;
      p.body.vx = 0;
      p.toFree();
      p.state = 'scripted';
      p.setAnim('idle', true);
      g.audio.play('recallCharge');
      g.scripts.start((function* () {
        for (let k = 0; k < 14; k++) {
          v.particles.spawn({ x: p.x + rand(-10, 10), y: p.y - rand(0, 40), vx: rand(-6, 6), vy: -rand(40, 110), life: rand(0.4, 0.8), colors: ['#ffffff', '#7cf0e0', '#d8352a'], size: pick([1, 2]), layer: 1 });
        }
        v.add(new NT.VFX.GroundRing(p.x, p.y, 20, 0.6, '#7cf0e0', 2));
        yield 0.35;
        v.ring(p.x, p.y - 20, 2, 24, 2, 0.3, '#7cf0e0');
        v.twinkle(p.x, p.y - 20, 14, ['#ffffff', '#7cf0e0', '#ff8a7a'], 10);
        yield 0.3;
        g.fadeColor = '#ffffff';
        const out = g.tweens.to(g, { fade: 1 }, 0.18, { ease: Ease.inQuad });
        yield () => out.done;
        play.leaving = true;
        play.save();
        const st = play.hero.story;
        if (play.backTo) g.states.change(play.backTo.state, Object.assign({ slot: play.slot, recalled: true }, play.backTo.params));
        else if (st.escaped) g.states.change('backwoods', { slot: play.slot, recalled: true }); // (round the back of the kingdom)
        else if (st.kingdom) g.states.change('kingdom', { slot: play.slot }); // (over the forest's gate: no way back to it)
        else g.states.change(NT.Hero.biome(play.slot.classId), { slot: play.slot, x: play.biomeX, recalled: true });
      })());
    }

    // --- interacting -------------------------------------------------------------------

    interactables() {
      const L = this.level.L, F = this.level.floor;
      const list = this.pickups.map((pk) => ({
        x: pk.x, y: pk.hang ? F : pk.y, label: 'take the ' + NT.Items.get(pk.id).name, act: () => this.takePickup(pk),
      }));
      list.push({ x: L.console.x + 12, y: F, label: 'switch the dummy mode', act: () => this.switchMode() });
      list.push({ x: L.monitors.x + 55, y: F, label: 'read the monitors', act: () => this.say('monitors', 'consoleBeep') });
      list.push({ x: L.pod.x + 22, y: F, label: 'look at the pod', act: () => this.say('pod', 'goo') });
      return this.breakout.interactables(list);
    }

    nearest() {
      const p = this.player;
      let best = null, bestD = 22;
      for (const it of this.interactables()) {
        const d = Math.abs(it.x - p.x);
        if (d < bestD && Math.abs(it.y - p.y) < 30) {
          best = it;
          bestD = d;
        }
      }
      return best;
    }

    interact() {
      const it = this.nearest();
      if (it) it.act();
    }

    say(kind, sound) {
      this.game.audio.play(sound);
      this.game.toasts.show(this.line(kind), { duration: 3.4 });
    }

    takePickup(pk) {
      const item = NT.Items.get(pk.id);
      if (!this.hero.give(pk.id)) {
        this.game.toasts.show('your bag is full. impressive, honestly.');
        this.game.audio.play('error');
        return;
      }
      this.hero.found.push(pk.id);
      this.pickups = this.pickups.filter((x) => x !== pk);
      this.vfx.twinkle(pk.x, pk.y - 8, 14, ['#ffffff', '#ffe27a']);
      this.vfx.ring(pk.x, pk.y - 8, 2, 14, 2, 0.2, '#ffe27a');
      this.game.audio.play('pickup');
      const key = NT.Keybinds.label(this.game.keybinds.get('inventory')[0]);
      this.game.toasts.show('got the ' + item.name + '! press [' + key + '] to wear it.', { duration: 3.6 });
      this.save();
    }

    switchMode() {
      const mode = this.dummy.cycleMode();
      this.game.audio.play('consoleBeep');
      this.vfx.burst(this.level.L.console.x + 12, this.level.floor - 32, 6, 6, '#4ef08a', 0.14);
      this.game.toasts.show(LINES.modes[mode], { duration: 3.8 });
    }

    // --- menus ----------------------------------------------------------------------------

    top() {
      const t = this.game.screens.top;
      return t && t !== this.game.menu ? t : null;
    }

    openPause() {
      if (this.top() || this.leaving || this.death.on) return;
      this.save();
      this.game.screens.push(new NT.PauseScreen(this.game, this));
    }

    openInventory() {
      if (this.top() || this.leaving || this.death.on) return;
      this.game.screens.push(new NT.InventoryScreen(this.game, this));
    }

    openAdmin() {
      if (this.top() || this.leaving || this.death.on) return;
      this.game.screens.push(new NT.AdminScreen(this.game, this));
    }

    openSkills() {
      if (this.top() || this.leaving || this.death.on) return;
      this.game.screens.push(new NT.SkillTreeScreen(this.game, this));
    }

    /** The hero's gear or skills changed (from a menu). */
    onHeroChanged() {
      this.player.refreshGear();
      if (this.hud) this.hud.refreshPortrait(); // (the winter coat shows on the face in the corner)
      this.save();
    }

    quitToMenu() {
      if (this.leaving) return;
      this.leaving = true;
      const g = this.game;
      this.save();
      for (const s of g.screens.list) if (s !== g.menu) s.close();
      g.audio.ambient(false);
      g.tweens.to(g, { fade: 1 }, 0.8, {
        ease: Ease.inOutQuad,
        onComplete: () => {
          g.states.change('menu', { returning: true });
          g.audio.music.backToPlaylist();
          g.tweens.to(g, { fade: 0 }, 0.8, { ease: Ease.inOutQuad });
        },
      });
    }

    // --- loop -----------------------------------------------------------------------------

    update(dt) {
      const cursor = this.game.cursor;
      if (this.top()) {
        // menus pause the game, and need a cursor
        if (cursor.current === 'none') cursor.set('arrow');
        return;
      }
      cursor.set('none');
      this.hintCooldown = Math.max(0, this.hintCooldown - dt);
      let sdt = dt;
      if (this.slow > 0) {
        this.slow -= dt;
        sdt = dt * 0.3;
      }
      this.time += sdt;
      this.level.update(sdt);
      this.vfx.update(sdt);
      this.dummy.tick(dt);
      if (this.hitstop > 0) {
        this.hitstop -= dt;
        this.player.bufferInput(); // don't drop presses made during the freeze
      } else {
        this.player.update(sdt);
        this.dummy.update(sdt);
        this.breakout.update(sdt);
        if (this.pal) this.pal.update(sdt);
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
      }
      this.updateCamera(dt);
      this.hud.prompt = !this.cutscene && this.player.control ? this.promptText() : null;
      this.hud.update(dt);
      if (this.controlsTimer > 0) {
        this.controlsTimer -= dt;
        if (this.controlsTimer <= 0) this.game.tweens.to(this.hud, { controls: 0 }, 0.4, { ease: Ease.inBack });
      }
      this.saveTimer -= dt;
      if (this.saveTimer <= 0) {
        this.saveTimer = 30;
        this.save();
      }
    }

    collectArrows(dt) {
      const s = this.hero.stats();
      let w = 0;
      for (const a of this.floorArrows) {
        a.update(dt);
        if (s.maxArrows && a.near(this.player.body) && this.hero.arrows < s.maxArrows && this.player.state !== 'ko') {
          this.hero.arrows++;
          this.vfx.label(a.x, a.y - 14, '+1', '#9ee8a2');
          this.vfx.twinkle(a.x, a.y - 4, 3, ['#ffffff', '#9ee8a2'], 3);
          this.game.audio.play('arrowPickup');
          continue;
        }
        this.floorArrows[w++] = a;
      }
      this.floorArrows.length = w;
    }

    promptText() {
      const it = this.nearest();
      if (!it) return null;
      return '[' + NT.Keybinds.label(this.game.keybinds.get('interact')[0]) + '] ' + it.label;
    }

    updateCamera(dt) {
      const p = this.player, B = this.breakout;
      const W = NT.Config.width;
      if (B.cam) {
        // the hallway reveal is steering
        this.camX = B.cam.x;
        return;
      }
      const look = p.control ? p.facing * 36 : 0;
      const target = clamp(p.x - W / 2 + look, 0, Math.min(this.level.width - W, B.cameraMax()));
      this.camX += (target - this.camX) * Math.min(1, dt * 4.5);
    }

    renderWorld(ctx) {
      const cam = this.game.camera;
      const ox = -Math.round(this.camX) + cam.shakeX, oy = cam.shakeY;
      const F = this.level.floor;
      this.level.renderBack(ctx, ox, oy);
      this.level.renderConsole(ctx, ox, oy, this.dummy);
      this.breakout.renderBack(ctx, ox, oy);
      if (this.floorWeapon) ctx.drawImage(this.floorWeapon, Math.round(this.player.x + 10 + ox), F - 9 + oy);
      for (const pk of this.pickups) {
        const bob = Math.round(Math.sin(this.time * 3 + pk.x) * 1.5);
        ctx.drawImage(pk.icon, Math.round(pk.x - 8 + ox), Math.round(pk.y - 17 + bob + oy));
      }
      for (const a of this.floorArrows) a.render(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'back');
      this.dummy.render(ctx, ox, oy);
      this.breakout.renderActors(ctx, ox, oy);
      for (const pr of this.projectiles) pr.render(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'trail');
      if (this.pal) this.pal.render(ctx, ox, oy);
      this.player.render(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'front');
      this.level.renderLighting(ctx, ox, oy, this.breakout.lights([{ x: this.player.x, y: this.player.y - 16, k: 0.55 }]));
      // things that glow sit on top of the lighting
      for (const pk of this.pickups) {
        if (Math.floor(this.time * 3 + pk.x) % 5 === 0) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(Math.round(pk.x + 5 + ox), Math.round(pk.y - 15 + oy), 1, 1);
        }
      }
      this.dummy.renderGlow(ctx, ox, oy);
      this.breakout.renderGlow(ctx, ox, oy);
      for (const pr of this.projectiles) if (pr.renderGlow) pr.renderGlow(ctx, ox, oy);
      this.player.renderGlow(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'glow');
      this.player.renderMeter(ctx, ox, oy);
      this.breakout.renderOverlay(ctx, ox, oy);
    }

    renderHiRes(ctx, view) {
      this.hud.renderHiRes(ctx, view);
    }

    renderUI(ctx) {
      const g = this.game;
      this.hud.render(ctx);
      this.breakout.renderUI(ctx);
      if (this.cutscene && this.time > 0.5) {
        const key = NT.Keybinds.label(g.keybinds.get('pause')[0]);
        NT.Fonts.small.draw(ctx, '[' + key + '] skip', NT.Config.width - 8, NT.Config.height - 14, { color: '#6f6380', align: 'right' });
      }
      for (const s of g.screens.list) if (s !== g.menu) s.render(ctx);
    }

    // --- input ----------------------------------------------------------------------------

    pointerMove(x, y) {
      const t = this.top();
      this.game.cursor.set(t ? t.pointerMove(x, y) || 'arrow' : 'none');
    }

    pointerDown(x, y) {
      const t = this.top();
      if (t) t.pointerDown(x, y);
    }

    pointerUp(x, y) {
      for (const s of this.game.screens.list.slice().reverse()) if (s.pointerUp(x, y)) return;
    }

    wheel(d) {
      const t = this.top();
      if (t) t.wheel(d);
    }

    key(code) {
      const kb = this.game.keybinds;
      const t = this.top();
      if (t) {
        // the same key closes the menu it opened
        if ((t instanceof NT.InventoryScreen && kb.matches('inventory', code)) || (t instanceof NT.SkillTreeScreen && kb.matches('skills', code))) {
          t.back();
          return;
        }
        t.key(code);
        return;
      }
      if (this.leaving) return;
      if (this.cutscene) {
        if (kb.matches('pause', code) || code === 'Enter' || code === 'Escape') this.skipCutscene();
        return;
      }
      if (kb.matches('pause', code) || code === 'Escape') this.openPause();
      else if (kb.matches('inventory', code)) this.openInventory();
      else if (kb.matches('skills', code)) this.openSkills();
      else if (kb.matches('interact', code)) this.interact();
      else if (code === 'F9') this.openAdmin();
      if (this.hud.controls > 0 && !kb.matches('moveLeft', code) && !kb.matches('moveRight', code) && this.controlsTimer > 3) this.controlsTimer = 3;
    }
  }

  NT.PlayState = PlayState;
})(window.NT);
