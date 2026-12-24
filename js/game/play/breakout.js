/*
 * The breakout: getting out of the training room and through the facility,
 * down the main hallway to the main room, and into the vent there.
 *
 *   the door     the bulkhead door at the end of the training room. Hit it
 *                (with anything) until it gives: it dents, cracks, hangs off
 *                its frame, then gets blown out and the alarm goes off.
 *   sections     security, the robot bay, the junction, the main hallway.
 *                Each has guards and robots, and a shutter at its far end
 *                that only opens once they're all down. The junction's is
 *                the blast door.
 *   checkpoints  the start of each section. Knocked out past the door, you
 *                come round at the last one and that section starts over.
 *   the hallway  walk up to it and the camera looks down it first.
 *   the main     dark and empty... the lights stutter on to nothing, then
 *   room         the vent at the end rattles. Break its cover off and crawl
 *                in: koa's scene (js/game/states/koa-state.js) takes it from
 *                there. After that the vent is welded shut.
 *
 * Progress is hero.story = { door, cleared: [section ids], hallway, koa } and
 * is saved with the rest of the character.
 */
(function (NT) {
  'use strict';

  const { clamp, rand, pick, Ease } = NT.Utils;
  const { Lighting } = NT;

  const ENCOUNTERS = {
    security: [
      { type: 'guard', x: 1446, facing: -1, variant: 0 },
      { type: 'guard', x: 1760, patrol: [1650, 1840], variant: 1 },
    ],
    bay: [
      { type: 'robot', x: 2090, dock: true, facing: -1 },
      { type: 'guard', x: 2300, y: 250, perch: true, patrol: [2214, 2366], variant: 2 },
      { type: 'robot', x: 2470, dock: true, facing: -1 },
    ],
    junction: [
      { type: 'guard', x: 2810, patrol: [2730, 2890], variant: 1 },
      { type: 'robot', x: 2940, patrol: [2900, 2975] },
      { type: 'guard', x: 3110, facing: -1, variant: 0 },
      { type: 'robot', x: 3168, dock: true, facing: -1 },
    ],
    hallway: [
      { type: 'guard', x: 3640, patrol: [3560, 3740], variant: 0 },
      { type: 'robot', x: 3990, dock: true, facing: -1 },
      { type: 'guard', x: 4236, facing: -1, variant: 2 },
      { type: 'robot', x: 4490, patrol: [4420, 4580] },
      { type: 'guard', x: 4760, facing: -1, variant: 1 },
    ],
  };

  // --- the bulkhead door -------------------------------------------------------------------

  /** A target like the dummy, but it doesn't move: it just takes it, until it doesn't. */
  class Door {
    constructor(bo) {
      const L = bo.level.L;
      this.bo = bo;
      this.play = bo.play;
      this.x = L.door.x + L.door.w / 2;
      this.y = bo.level.floor;
      this.height = bo.level.floor - L.bulkhead.lintel;
      this.air = false;
      this.maxHp = 150;
      this.hp = this.maxHp;
      this.broken = false;
      this.flash = 0;
      this.shake = 0;
      this.hits = 0;
    }

    get stage() {
      const k = this.hp / this.maxHp;
      return k > 0.75 ? 0 : k > 0.5 ? 1 : k > 0.25 ? 2 : 3;
    }

    hurtbox() {
      const L = this.bo.level.L;
      return { x: L.door.x, y: this.y - this.height, w: L.door.w, h: this.height };
    }

    hit(h) {
      if (this.broken) return;
      const before = this.stage;
      this.hp = Math.max(0, this.hp - h.amount);
      this.hits++;
      this.flash = 0.06;
      this.shake = h.heavy ? 0.22 : 0.14;
      const v = this.play.vfx, p = h.point || { x: this.x, y: this.y - 30 };
      v.sparks(p.x, p.y, -(h.dir || 1), h.heavy ? 10 : 6, ['#ffffff', '#ffe27a', '#ff9a3a', '#c84a1a']);
      v.dust(this.x + rand(-10, 10), this.y - this.height + 2, 2, { spread: 8, up: 4 });
      this.play.game.audio.play('doorHit', { stage: this.stage, heavy: !!h.heavy });
      if (this.stage > before && this.hp > 0) {
        // it gives a bit more: a crunch and some bits fall off
        this.play.game.audio.play('doorCrunch');
        this.play.game.camera.shake(0.25);
        for (let i = 0; i < 6; i++) v.particles.spawn({ x: this.x + rand(-10, 10), y: this.y - rand(20, 50), vx: rand(-60, 60), vy: -rand(40, 120), ay: 700, life: 0.8, colors: ['#9aa3b4', '#5f687e', '#3a3f4c'], size: 2, floor: this.y - 1, bounce: 0.3, layer: 0 });
      }
      if (this.hp <= 0) this.bo.breakDoor();
    }

    stick(point, dir) {
      this.play.dropArrow(point.x - dir * 3, point.y, dir);
    }

    render(ctx, ox, oy) {
      if (this.broken) return;
      const L = this.bo.level.L;
      const s = NT.EnemyArt.slab(this.stage);
      const jitter = this.shake > 0 ? Math.round(Math.sin(this.shake * 140) * 1.5) : 0;
      // the worst stage hangs crooked by a pixel
      const sag = this.stage >= 3 ? 1 : 0;
      ctx.drawImage(s.canvas, Math.round(L.door.x + ox + jitter), Math.round(this.y - this.height + oy + sag));
      if (this.flash > 0) ctx.drawImage(s.white, Math.round(L.door.x + ox + jitter), Math.round(this.y - this.height + oy + sag));
    }

    update(dt) {
      this.flash = Math.max(0, this.flash - dt);
      this.shake = Math.max(0, this.shake - dt);
      // steam and the odd spark once it's badly hurt
      const v = this.play.vfx;
      if (!this.broken && this.stage >= 2 && Math.random() < dt * (this.stage >= 3 ? 6 : 2)) {
        v.particles.spawn({ x: this.x + rand(-6, 6), y: this.y - rand(26, 40), vx: rand(-6, 6), vy: -rand(14, 30), drag: 0.6, life: rand(0.6, 1.1), colors: ['#c8ccd8', '#9a9fb0', '#6a7080'], size: 2, layer: 0 });
        if (this.stage >= 3 && Math.random() < 0.3) v.sparks(this.x, this.y - 33, pick([-1, 1]), 3, ['#ffffff', '#ffe27a', '#ff9a3a']);
      }
    }
  }

  // --- shutters --------------------------------------------------------------------------------

  class Gate {
    constructor(bo, def) {
      this.bo = bo;
      this.def = def;
      this.blast = def.kind === 'blast';
      this.x = def.x;
      this.w = def.w;
      this.top = 34 + (this.blast ? 26 : 16);
      this.h = bo.level.floor - this.top;
      this.lift = 0; // 0 shut .. 1 up in the ceiling
      this.opening = false;
      this.open = false;
      this.time = 0;
      this.solid = { x: def.x, y: -200, w: def.w, h: bo.level.floor + 200 };
    }

    get lampX() {
      return this.x + this.w / 2;
    }

    openUp(instant) {
      if (this.opening || this.open) return;
      this.opening = true;
      this.time = 0;
      if (instant) {
        this.lift = 1;
        this.finish();
        return;
      }
      this.bo.game.audio.play(this.blast ? 'blastUnlock' : 'gateUnlock');
    }

    finish() {
      this.open = true;
      const i = this.bo.level.solids.indexOf(this.solid);
      if (i >= 0) this.bo.level.solids.splice(i, 1);
    }

    update(dt) {
      if (!this.opening || this.lift >= 1) return;
      this.time += dt;
      const wait = this.blast ? 0.9 : 0.5, dur = this.blast ? 2.6 : 1.2;
      const t = this.time - wait;
      if (t < 0) return;
      if (t - dt < 0) this.bo.game.audio.play(this.blast ? 'blastOpen' : 'gateOpen');
      this.lift = Ease.inOutQuad(clamp(t / dur, 0, 1));
      const v = this.bo.play.vfx, F = this.bo.level.floor;
      if (Math.random() < dt * (this.blast ? 40 : 18)) v.dust(this.x + rand(0, this.w), F - this.lift * this.h, 1, { spread: 2, up: 6 });
      if (this.blast && Math.random() < dt * 14) v.particles.spawn({ x: this.x + rand(-6, this.w + 6), y: this.top + 4, vx: rand(-20, 20), vy: rand(10, 40), drag: 0.5, life: rand(0.8, 1.4), colors: ['#d8dce8', '#9a9fb0', '#6a7080'], size: 2, layer: 0 });
      if (this.lift > 0.55 && !this.open) this.finish();
      if (this.blast) this.bo.game.camera.shake(0.04);
    }

    render(ctx, ox, oy) {
      if (this.lift >= 1) return;
      const c = NT.EnemyArt.shutter(this.blast ? 'blast' : 'gate', this.h);
      const shown = Math.round(this.h * (1 - this.lift));
      if (shown <= 0) return;
      // it slides up into its housing: only the part below the header shows
      ctx.drawImage(c, 0, this.h - shown, c.width, shown, Math.round(this.x + ox), Math.round(this.top + oy), c.width, shown);
    }

    renderGlow(ctx, ox, oy) {
      // the lamp over it: red (locked), green once it's clear
      const green = this.opening || this.open;
      const blink = green || Math.floor(this.bo.play.time * 2) % 2;
      const x = Math.round(this.lampX + ox), y = 40 + oy;
      ctx.fillStyle = green ? '#4ef08a' : blink ? '#ff3a2a' : '#5a1a1a';
      ctx.fillRect(x - 2, y - 1, 5, 3);
      ctx.fillStyle = '#ffffff';
      if (blink) ctx.fillRect(x - 1, y - 1, 1, 1);
    }
  }

  // --- the vent -----------------------------------------------------------------------------------

  /** The vent cover low in the main room's end wall: another thing that doesn't move and just takes it. */
  class Vent {
    constructor(bo) {
      const L = bo.level.L, V = L.mainRoom.vent;
      this.bo = bo;
      this.play = bo.play;
      this.x = L.maxX - 2;
      this.y = bo.level.floor;
      this.top = V.y;
      this.h = V.h;
      this.air = false;
      this.maxHp = 40;
      this.hp = this.maxHp;
      this.broken = false;
      this.sealed = bo.story.koa; // welded shut after koa
      this.spotted = false;
      this.flash = 0;
      this.shake = 0;
      this.rattle = 0;
    }

    get stage() {
      return this.hp > 26 ? 0 : this.hp > 12 ? 1 : 2;
    }

    hurtbox() {
      return { x: this.x - 8, y: this.top - 2, w: 14, h: this.h + 2 };
    }

    hit(h) {
      if (this.broken || this.sealed) return;
      const before = this.stage;
      this.hp = Math.max(0, this.hp - h.amount);
      this.flash = 0.06;
      this.shake = h.heavy ? 0.22 : 0.14;
      const v = this.play.vfx, p = h.point || { x: this.x, y: this.top + 10 };
      v.sparks(p.x, p.y, -(h.dir || 1), h.heavy ? 9 : 5, ['#ffffff', '#ffe27a', '#ff9a3a']);
      this.play.game.audio.play('ventHit', { heavy: !!h.heavy });
      if (this.stage > before && this.hp > 0) {
        this.play.game.audio.play('ventBend');
        this.play.game.camera.shake(0.15);
      }
      if (this.hp <= 0) this.bo.breakVent();
    }

    stick(point, dir) {
      this.play.dropArrow(point.x - dir * 3, point.y, dir);
    }

    update(dt) {
      this.flash = Math.max(0, this.flash - dt);
      this.shake = Math.max(0, this.shake - dt);
      this.rattle = Math.max(0, this.rattle - dt);
      // once it's been pointed out, a glint now and then
      if (this.spotted && !this.broken && !this.sealed && Math.random() < dt * 0.8) this.play.vfx.twinkle(this.x - 4, this.top + 4 + Math.random() * 16, 2, ['#ffffff', '#ffe27a'], 2);
    }

    render(ctx, ox, oy) {
      if (this.broken) return;
      const c = NT.FacilityArt.ventCover(this.sealed ? 'welded' : this.stage);
      const shake = this.shake > 0 ? Math.round(Math.sin(this.shake * 140) * 1.2) : 0;
      const rattle = this.rattle > 0 ? Math.round(Math.sin(this.rattle * 90)) : 0;
      const x = Math.round(this.x - 8 + ox + shake), y = Math.round(this.top - 1 + oy + rattle);
      ctx.drawImage(c, x, y);
      if (this.flash > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.8;
        ctx.drawImage(c, x, y);
        ctx.restore();
      }
    }
  }

  // --- the director ---------------------------------------------------------------------------

  class Breakout {
    constructor(play) {
      this.play = play;
      this.game = play.game;
      this.level = play.level;
      const L = this.level.L;
      const story = play.hero.story;
      this.story = story;
      this.door = new Door(this);
      this.gates = L.gates.map((g) => new Gate(this, g));
      this.sections = L.sections.map((s) => Object.assign({}, s, { cleared: story.cleared.includes(s.id), enemies: [] }));
      this.bits = [];
      this.slab = null;
      this.alarmOn = story.door;
      this.beaconTime = 0;
      this.ending = null;
      this.cam = null;
      this.title = null;
      this.respawning = false;
      this.doorSolid = { x: L.door.x, y: L.bulkhead.lintel, w: L.door.w, h: this.level.floor - L.bulkhead.lintel };
      if (story.door) {
        this.door.broken = true;
        this.slab = { x: L.door.x + 120, y: this.level.floor, frame: 6, rest: true, time: 9 };
      } else {
        this.level.solids.push(this.doorSolid);
      }
      for (const g of this.gates) {
        const sec = this.section(g.def.section);
        if (sec.cleared) g.openUp(true);
        else this.level.solids.push(g.solid);
      }
      for (const sec of this.sections) {
        if (sec.cleared) continue;
        this.spawn(sec);
        // (every one of its lot already down for good: it's clear, its shutter up)
        if (!sec.enemies.length) {
          sec.cleared = true;
          if (!story.cleared.includes(sec.id)) story.cleared.push(sec.id);
          const gate = this.gates.find((g) => g.def.section === sec.id);
          if (gate) gate.openUp(true);
        }
      }
      this.vent = new Vent(this);
      this.mainRoomSeen = false;
      this.venting = false;
      this.glow = {
        beacon: Lighting.glow(80, '#ff3a2a', 5, 1.3),
        lampRed: Lighting.glow(18, '#ff3a2a', 3),
        lampGreen: Lighting.glow(18, '#4ef08a', 3),
        muzzle: Lighting.glow(44, '#ffd27a', 4),
        eye: Lighting.glow(16, '#ff4a3a', 3),
      };
    }

    section(id) {
      return this.sections.find((s) => s.id === id);
    }

    /** A section's lot, where they stand: all but the ones already killed (those are down for good). */
    spawn(sec) {
      const { Guard, Robot } = NT.Enemies, killed = this.play.hero.killed;
      sec.enemies = [];
      ENCOUNTERS[sec.id].forEach((o, i) => {
        const id = 'f' + sec.id + '.' + i;
        if (killed.has(id)) return;
        const opts = Object.assign({ section: sec }, o);
        const e = o.type === 'robot' ? new Robot(this.play, opts) : new Guard(this.play, opts);
        e.killId = id;
        sec.enemies.push(e);
      });
    }

    /** Everything you can hit out here: the door while it's up, every enemy still standing. */
    targets(list) {
      if (!this.door.broken) list.push(this.door);
      for (const sec of this.sections) for (const e of sec.enemies) if (!e.dead && !e.gone) list.push(e);
      if (!this.vent.broken && !this.vent.sealed) list.push(this.vent);
      return list;
    }

    get enemies() {
      const out = [];
      for (const sec of this.sections) for (const e of sec.enemies) out.push(e);
      return out;
    }

    /** Is an enemy that's awake and after you close by? (then you're in a fight: no passive regen) */
    engaged() {
      const p = this.play.player;
      for (const sec of this.sections) {
        if (sec.cleared || p.x < sec.x0 - 80 || p.x > sec.x1 + 20) continue;
        for (const e of sec.enemies) {
          if (!e.dead && !e.gone && e.alerted && e.state !== 'dormant' && Math.abs(e.x - p.x) < 320) return true;
        }
      }
      return false;
    }

    /** With the alarm on, an enemy knows when you're in (or right at the edge of) its section. */
    alarmFor(e, range = 400) {
      if (!this.alarmOn) return false;
      const p = this.play.player, s = e.section;
      if (!p.control || p.state === 'ko') return false;
      return p.x > s.x0 - 70 && p.x < s.x1 && Math.abs(p.x - e.x) < range;
    }

    /** Where to start when continuing a save that's already out of the training room. */
    startX() {
      const next = this.sections.find((s) => !s.cleared);
      return next ? next.checkpoint : this.level.L.mainRoom.checkpoint;
    }

    /** How far right the camera may look: never past a shutter that's still down (what's behind it is a reveal). */
    cameraMax() {
      const L = this.level.L, W = NT.Config.width;
      if (this.cam) return this.level.width - W;
      if (!this.door.broken) return L.bulkhead.x + L.bulkhead.w - W;
      const shut = this.gates.find((g) => !g.open);
      if (shut) return shut.x + shut.w + 10 - W;
      return L.maxX + 40 - W;
    }

    // --- the door ----------------------------------------------------------------------------

    breakDoor() {
      const play = this.play, v = play.vfx, g = this.game, L = this.level.L, F = this.level.floor;
      this.door.broken = true;
      const i = this.level.solids.indexOf(this.doorSolid);
      if (i >= 0) this.level.solids.splice(i, 1);
      this.story.door = true;
      // blown off its frame, tumbling into the corridor
      this.slab = { x: L.door.x + 12, y: F, vx: 250, vy: -190, time: 0, frame: 0, rest: false, bounced: 0 };
      const cx = L.door.x + 12, cy = F - 33;
      v.flash('#ffffff', 0.4, 0.12);
      v.add(new NT.VFX.FramesType(NT.VFX.star(16, ['#ffffff', '#ffe27a', '#1b1420']), cx, cy, { fps: 20 }));
      v.ring(cx, cy, 4, 46, 4, 0.36, '#ffe27a');
      v.ring(cx, cy, 2, 28, 2, 0.26, '#ffffff');
      v.burst(cx, cy, 18, 18, '#fff0a0', 0.26);
      v.sparks(cx, cy, 1, 18, ['#ffffff', '#ffe27a', '#ff9a3a', '#c84a1a'], 1.6);
      for (let k = 0; k < 26; k++) v.particles.spawn({ x: cx + rand(-4, 16), y: F - rand(2, 60), vx: rand(20, 220), vy: -rand(0, 60), drag: 2, life: rand(0.6, 1.4), colors: ['#c8ccd8', '#9a9fb0', '#6a7080', '#4a4f5c'], size: pick([2, 2, 3]), layer: 0 });
      for (let k = 0; k < 14; k++) v.particles.spawn({ x: cx + rand(-6, 6), y: F - rand(10, 60), vx: rand(-40, 260), vy: -rand(60, 220), ay: 700, life: rand(0.8, 1.4), colors: ['#9aa3b4', '#5f687e', '#3a3f4c'], size: 2, floor: F - 1, bounce: 0.35, layer: 0 });
      g.camera.shake(0.7);
      play.hitstop = Math.max(play.hitstop, 0.14);
      g.audio.play('doorBreak');
      play.save();
      play.later(0.9, () => {
        this.alarmOn = true;
        g.audio.play('alarm');
      });
    }

    /** A loose thing flying off (a dropped rifle, robot scrap): it bounces, settles, and goes. */
    debris(canvas, x, y, vx, vy, spin) {
      this.bits.push({ canvas, x, y, vx, vy, spin: spin || 0, rot: 0, time: 0, rest: false });
    }

    updateBits(dt) {
      const F = this.level.floor;
      for (const b of this.bits) {
        b.time += dt;
        if (!b.rest) {
          b.vy += 760 * dt;
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.rot += b.spin * dt;
          if (b.y >= F - 2) {
            b.y = F - 2;
            if (Math.abs(b.vy) > 90) {
              b.vy *= -0.35;
              b.vx *= 0.55;
              b.spin *= 0.5;
              this.game.audio.play('scrapBounce');
            } else {
              b.rest = true;
              b.rot = Math.round(b.rot / Math.PI) * Math.PI;
            }
          }
        }
      }
      this.bits = this.bits.filter((b) => b.time < 6);
    }

    updateSlab(dt) {
      const s = this.slab;
      if (!s || s.rest) return;
      const F = this.level.floor, v = this.play.vfx;
      s.time += dt;
      s.vy += 900 * dt;
      s.x += s.vx * dt;
      s.y = Math.min(F, s.y + s.vy * dt);
      s.frame = Math.min(6, Math.floor(s.time / 0.07));
      if (s.y >= F && s.vy > 0) {
        if (!s.bounced) {
          // slams down flat: a boom, a dust wave along the floor
          s.bounced = 1;
          s.vy = -70;
          s.frame = 6;
          v.quake(s.x, F, { r: 44, color: '#c8ccd8' });
          v.dust(s.x, F, 14, { spread: 30, up: 22 });
          this.game.camera.shake(0.45);
          this.game.audio.play('doorLand');
        } else {
          s.vy = 0;
          s.vx *= Math.max(0, 1 - dt * 6);
          if (Math.random() < 0.5) v.particles.spawn({ x: s.x + rand(-30, 30), y: F - 1, vx: -s.vx * 0.3 + rand(-30, 30), vy: -rand(20, 70), ay: 400, life: 0.3, colors: ['#ffffff', '#ffe27a', '#ff9a3a'], size: 1, layer: 1 });
          if (Math.abs(s.vx) < 8) s.rest = true;
        }
      }
    }

    // --- sections, the alarm, checkpoints ------------------------------------------------------

    onEnemyKilled(e) {
      const sec = e.section;
      if (!sec.cleared && sec.enemies.every((x) => x.dead)) this.clear(sec);
    }

    clear(sec) {
      sec.cleared = true;
      if (!this.story.cleared.includes(sec.id)) this.story.cleared.push(sec.id);
      const gate = this.gates.find((g) => g.def.section === sec.id);
      this.play.later(0.8, () => {
        gate.openUp(false);
        this.play.vfx.label(gate.x - 30, this.level.floor - 70, 'all clear!', '#4ef08a', true);
        this.game.audio.play('sectionClear');
      });
      this.play.save();
    }

    /** Knocked out past the door: you come round at the start of the section you were in, and it starts over. */
    handlesKnockout() {
      return this.door.broken && this.play.player.x > this.level.L.bulkhead.x + this.level.L.bulkhead.w;
    }

    respawn() {
      if (this.respawning) return;
      this.respawning = true;
      const play = this.play, g = this.game, p = play.player, bo = this;
      const sec = this.sections.slice().reverse().find((s) => p.x >= s.x0 - 8) || this.sections[0];
      g.scripts.start((function* () {
        yield 1.5;
        g.fadeColor = '#000000';
        const out = g.tweens.to(g, { fade: 1 }, 0.6, { ease: Ease.inQuad });
        yield () => out.done;
        // the section starts over (unless it was already cleared); you're back at its start
        play.projectiles = play.projectiles.filter((pr) => !(pr instanceof NT.Projectiles.Bullet));
        if (!sec.cleared) bo.spawn(sec);
        const s = p.hero.stats();
        p.body.x = sec.checkpoint;
        p.body.y = bo.level.floor;
        p.body.vx = 0;
        p.body.vy = 0;
        p.facing = 1;
        p.hp = s.maxHp;
        p.stamina = s.maxStamina;
        p.mana = s.maxMana;
        p.guard = p.guardMax();
        p.guardBroken = false;
        p.invuln = 1.2;
        p.toFree();
        p.setAnim('idle', true);
        play.camX = clamp(p.x - NT.Config.width / 2, 0, bo.cameraMax());
        yield 0.3;
        g.tweens.to(g, { fade: 0 }, 0.6, { ease: Ease.outQuad });
        bo.respawning = false;
      })());
    }

    updateSections() {
      // keep enemies from standing inside each other
      for (const sec of this.sections) {
        const list = sec.enemies.filter((e) => !e.dead && !e.air);
        for (let i = 0; i < list.length; i++) {
          for (let j = i + 1; j < list.length; j++) {
            const a = list[i], b = list[j];
            const d = b.x - a.x;
            if (Math.abs(d) < 14 && Math.abs(a.y - b.y) < 10) {
              const push = (14 - Math.abs(d)) * 0.25 * (d >= 0 ? 1 : -1);
              a.body.x -= push;
              b.body.x += push;
            }
          }
        }
      }
    }

    // --- the hallway ------------------------------------------------------------------------------

    updateEnding(dt) {
      const p = this.play.player, L = this.level.L;
      const blast = this.gates.find((g) => g.blast);
      if (!this.ending && blast.open && !this.story.hallway && p.control && p.x >= L.hallway.x - 6) this.startEnding();
      if (this.title) this.title.time += dt;
    }

    startEnding() {
      const play = this.play, g = this.game, p = play.player, bo = this;
      this.ending = true;
      p.control = false;
      p.body.vx = 0;
      p.toFree();
      g.audio.play('hallwayReveal');
      const L = this.level.L;
      const camTo = Math.min(L.hallway.x + 820, L.hallway.x1 - NT.Config.width);
      this.cam = { x: play.camX };
      g.scripts.start((function* () {
        const pan = g.tweens.to(bo.cam, { x: camTo }, 3.2, { ease: Ease.inOutCubic });
        yield 1.4;
        bo.title = { time: 0, text: 'the main hallway', sub: 'it\'s long. really, really long.' };
        yield () => pan.done;
        yield 3.2;
        bo.title.out = bo.title.time;
        const back = g.tweens.to(bo.cam, { x: clamp(p.x - NT.Config.width / 2, 0, camTo) }, 1.4, { ease: Ease.inOutCubic });
        yield () => back.done;
        bo.title = null;
        bo.cam = null;
        bo.ending = false;
        bo.story.hallway = true;
        p.control = true;
        play.save();
      })());
    }

    // --- the main room, and the vent ---------------------------------------------------------------

    updateMainRoom() {
      const p = this.play.player, M = this.level.L.mainRoom;
      if (!this.mainRoomSeen && !this.cam && p.control && p.x > M.x0 + 24) this.revealMainRoom();
    }

    /** Into the main room: it's dark. The lights stutter on... on nothing at all. Then the vent at the end rattles. */
    revealMainRoom() {
      const play = this.play, g = this.game, p = play.player, bo = this, lv = this.level, L = lv.L, M = L.mainRoom;
      const W = NT.Config.width, far = L.maxX + 40 - W;
      this.mainRoomSeen = true;
      p.control = false;
      p.body.vx = 0;
      p.toFree();
      this.cam = { x: play.camX };
      g.scripts.start((function* () {
        const into = g.tweens.to(bo.cam, { x: clamp(M.x0 - 60, 0, far) }, 1.3, { ease: Ease.inOutCubic });
        yield () => into.done;
        yield 0.5;
        for (const l of lv.lights) {
          if (l.room !== 'main') continue;
          l.on = true;
          l.burst = rand(0.3, 0.6);
          l.wait = rand(2, 5);
          g.audio.play('lightsOn');
          yield 0.5;
        }
        lv.mainLit = true;
        bo.title = { time: 0, text: 'the main room', sub: '...there\'s nothing here.' };
        yield 2.6;
        // except: something rattles, right down at the end
        g.audio.play('ventRattle');
        bo.vent.rattle = 0.9;
        const look = g.tweens.to(bo.cam, { x: far }, 1.5, { ease: Ease.inOutCubic });
        yield () => look.done;
        bo.vent.spotted = true;
        bo.vent.rattle = 0.6;
        g.audio.play('ventRattle');
        play.vfx.label(bo.vent.x - 2, M.vent.y - 14, '!', '#ffe27a', true);
        play.vfx.twinkle(bo.vent.x - 4, M.vent.y + 10, 8, ['#ffffff', '#ffe27a'], 6);
        bo.title.out = bo.title.time;
        yield 1.5;
        const back = g.tweens.to(bo.cam, { x: clamp(p.x - W / 2, 0, far) }, 1.1, { ease: Ease.inOutCubic });
        yield () => back.done;
        bo.cam = null;
        bo.title = null;
        p.control = true;
      })());
    }

    breakVent() {
      const play = this.play, v = play.vfx, g = this.game, V = this.vent, F = this.level.floor;
      V.broken = true;
      V.spotted = true;
      const x = V.x - 4, y = V.top + V.h / 2;
      v.flash('#ffffff', 0.3, 0.08);
      v.add(new NT.VFX.FramesType(NT.VFX.star(12, ['#ffffff', '#ffe27a', '#1b1420']), x, y, { fps: 22 }));
      v.ring(x, y, 3, 30, 3, 0.28, '#ffe27a');
      v.sparks(x, y, -1, 16, ['#ffffff', '#ffe27a', '#ff9a3a', '#c84a1a'], 1.4);
      v.dust(x, F, 8, { spread: 14, up: 16 });
      for (let k = 0; k < 10; k++) v.particles.spawn({ x: x + rand(-4, 4), y: y + rand(-10, 10), vx: -rand(40, 200), vy: -rand(20, 140), ay: 700, life: rand(0.5, 1), colors: ['#9aa3b4', '#5f687e', '#3a3f4c'], size: pick([1, 2]), floor: F - 1, bounce: 0.3, layer: 0 });
      this.debris(NT.FacilityArt.ventCover(2), x, y + 12, -rand(170, 220), -rand(170, 230), -rand(8, 14));
      g.camera.shake(0.45);
      play.hitstop = Math.max(play.hitstop, 0.1);
      g.audio.play('ventBreak');
    }

    /** Down on your hands and knees and in you go (js/game/states/koa-state.js picks it up from there). */
    enterVent() {
      if (this.venting) return;
      this.venting = true;
      const play = this.play, g = this.game, p = play.player, lv = this.level, L = lv.L;
      const wall = lv.solids.find((sd) => sd.x === L.maxX);
      p.control = false;
      p.body.vx = 0;
      p.toFree();
      p.state = 'scripted';
      p.facing = 1;
      play.cutscene = false;
      g.scripts.start((function* () {
        // up to the hole...
        p.setAnim('walk', true);
        while (p.x < L.maxX - 12) {
          p.body.x = Math.min(L.maxX - 12, p.body.x + 1.1);
          yield null;
        }
        p.setAnim('crawlIn', true);
        g.audio.play('ventCrawl');
        yield () => p.animTick >= p.rig.anim('crawlIn').ticks;
        // ...and through it (the wall stops being in the way)
        if (wall) wall.x += 400;
        lv.maxX += 400;
        p.setAnim('crawl', true);
        play.save();
        g.fadeColor = '#000000';
        g.tweens.to(g, { fade: 1 }, 1.1, { ease: Ease.inQuad });
        for (let k = 0; k < 75; k++) {
          p.body.x += 36 / 60;
          if (k % 24 === 0) g.audio.play('ventCrawl');
          yield null;
        }
        g.states.change('koa', { slot: play.slot });
      })());
    }

    // --- the loop ---------------------------------------------------------------------------------

    update(dt) {
      this.beaconTime += dt;
      this.door.update(dt);
      for (const g of this.gates) g.update(dt);
      for (const sec of this.sections) for (const e of sec.enemies) e.update(dt);
      this.vent.update(dt);
      this.updateSlab(dt);
      this.updateBits(dt);
      this.updateSections();
      this.updateEnding(dt);
      this.updateMainRoom();
    }

    renderBack(ctx, ox, oy) {
      for (const g of this.gates) g.render(ctx, ox, oy);
      this.door.render(ctx, ox, oy);
      this.vent.render(ctx, ox, oy);
      // the door slab, tumbling or lying where it landed
      const s = this.slab;
      if (s) {
        const f = NT.EnemyArt.tumble()[s.frame];
        ctx.drawImage(f, Math.round(s.x - f.width / 2 + ox), Math.round(s.y - f.height + oy));
      }
      this.renderBeacons(ctx, ox, oy);
    }

    renderActors(ctx, ox, oy) {
      const W = NT.Config.width;
      for (const e of this.enemies) if (e.x + ox > -40 && e.x + ox < W + 40) e.render(ctx, ox, oy);
      for (const b of this.bits) {
        if (b.time > 4.5 && Math.floor(b.time * 12) % 2) continue;
        const steps = Math.round((b.rot / (Math.PI / 4)) % 8 + 8) % 8;
        const c = steps ? this.turned(b.canvas, steps) : b.canvas;
        ctx.drawImage(c, Math.round(b.x - c.width / 2 + ox), Math.round(b.y - c.height + oy));
      }
    }

    /** A bit of debris turned by 45-degree steps (cached per canvas). */
    turned(canvas, steps) {
      canvas._turns = canvas._turns || [];
      if (!canvas._turns[steps]) canvas._turns[steps] = NT.EnemyArt.rotated(canvas, steps * 45);
      return canvas._turns[steps];
    }

    renderBeacons(ctx, ox, oy) {
      if (!this.alarmOn) return;
      const L = this.level.L;
      L.beacons.forEach((bx, i) => {
        const sec = this.sections[i];
        const on = sec && !sec.cleared;
        const x = Math.round(bx + ox), y = 44 + oy;
        ctx.fillStyle = '#2a2d36';
        ctx.fillRect(x - 3, y - 4, 7, 2);
        ctx.fillStyle = on ? (Math.floor(this.beaconTime * 8 + i) % 2 ? '#ff3a2a' : '#c8281e') : '#4a2020';
        ctx.fillRect(x - 2, y - 2, 5, 4);
        ctx.fillStyle = on ? '#ffd0c8' : '#5a3030';
        ctx.fillRect(x - 1, y - 2, 2, 1);
      });
    }

    renderGlow(ctx, ox, oy) {
      for (const g of this.gates) g.renderGlow(ctx, ox, oy);
      const W = NT.Config.width;
      for (const e of this.enemies) if (e.x + ox > -60 && e.x + ox < W + 60) e.renderGlow(ctx, ox, oy);
      // the beacons' sweeping beams
      if (this.alarmOn) {
        this.level.L.beacons.forEach((bx, i) => {
          const sec = this.sections[i];
          if (!sec || sec.cleared) return;
          const a = this.beaconTime * 5 + i;
          const reach = Math.cos(a) * 40;
          if (Math.abs(reach) < 6) return;
          ctx.fillStyle = NT.Transitions.ditherStyle(ctx, 0.35, '#ff3a2a') || '#ff3a2a';
          const x0 = bx + ox, y0 = 46 + oy;
          for (let k = 0; k < Math.abs(reach); k++) {
            const hw = 1 + k * 0.18;
            ctx.fillRect(Math.round(x0 + Math.sign(reach) * k), Math.round(y0 - hw + k * 0.5), 1, Math.round(hw * 2));
          }
        });
      }
    }

    /** Health bars and barks, on top of everything in the world. */
    renderOverlay(ctx, ox, oy) {
      for (const e of this.enemies) {
        e.renderBar(ctx, ox, oy);
        e.renderBark(ctx, ox, oy);
      }
    }

    /** Glows for the lighting pass: beacons, lamps, muzzle flashes, robot eyes. */
    lights(list) {
      const t = this.beaconTime, L = this.level.L, F = this.level.floor;
      if (this.alarmOn) {
        L.beacons.forEach((bx, i) => {
          const sec = this.sections[i];
          if (sec && !sec.cleared) list.push({ x: bx, y: 60, k: 0.5 + Math.max(0, Math.cos(t * 5 + i)) * 0.6, glow: this.glow.beacon });
        });
      }
      for (const g of this.gates) list.push({ x: g.lampX, y: 40, k: 0.9, glow: g.opening || g.open ? this.glow.lampGreen : this.glow.lampRed });
      for (const e of this.enemies) {
        if (e.dead || e.gone) continue;
        if (e.kind === 'guard' && e.state === 'fire' && e.stateTime % 0.13 < 0.05) list.push({ x: e.x + e.facing * 20, y: e.y - 20, k: 0.9, glow: this.glow.muzzle });
        if (e.kind === 'robot' && e.state !== 'dormant') list.push({ x: e.x + e.facing * 4, y: e.y - 30, k: 0.6, glow: this.glow.eye });
      }
      if (this.slab && !this.slab.rest) list.push({ x: this.slab.x, y: F - 20, k: 0.3 });
      return list;
    }

    renderUI(ctx) {
      if (this.title) this.renderTitle(ctx);
    }

    /** A title card over a place you've just reached. */
    renderTitle(ctx) {
      const T = this.title, W = NT.Config.width, K = NT.UITheme.COLORS;
      const fadeIn = clamp(T.time / 1, 0, 1), fadeOut = T.out ? clamp(1 - (T.time - T.out) / 0.8, 0, 1) : 1;
      const a = fadeIn * fadeOut;
      if (a <= 0) return;
      ctx.save();
      ctx.globalAlpha = a;
      const y = 120;
      NT.Fonts.large.draw(ctx, T.text, W / 2, y, { color: K.gold, align: 'center', shadow: K.ink, shadowX: 0, shadowY: 2 });
      if (T.time > 0.6) NT.Fonts.small.draw(ctx, T.sub, W / 2, y + 26, { color: K.paper, align: 'center', shadow: K.ink, shadowX: 0, shadowY: 1 });
      ctx.restore();
    }

    /** What you can interact with out here. */
    interactables(list) {
      const L = this.level.L, F = this.level.floor;
      if (!this.door.broken) list.push({ x: L.door.x - 6, y: F, label: 'try the exit', act: () => this.play.say('door', 'locked') });
      for (const g of this.gates) {
        if (g.open || g.opening) continue;
        list.push({ x: g.x - 8, y: F, label: 'try the shutter', act: () => this.play.say(g.blast ? 'blast' : 'gate', 'locked') });
      }
      const V = this.vent;
      if (V.sealed) list.push({ x: L.maxX - 14, y: F, label: 'look at the vent', act: () => this.play.say('ventSealed', 'locked') });
      else if (V.broken) list.push({ x: L.maxX - 14, y: F, label: 'crawl into the vent', act: () => this.enterVent() });
      else if (V.spotted) list.push({ x: L.maxX - 14, y: F, label: 'look at the vent', act: () => this.play.say('vent', 'locked') });
      return list;
    }
  }

  Breakout.ENCOUNTERS = ENCOUNTERS;
  NT.Breakout = Breakout;
})(window.NT);
