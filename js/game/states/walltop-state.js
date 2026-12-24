/*
 * WallTopState: on top of the great desert wall (the level: js/game/play/walltop.js).
 *
 * Up over the edge with the climbing claws, and then the long way round the top of the wall to the
 * opening in the roof: past guards, the entities (js/game/play/entities.js) and more of the desert's
 * creatures, each lot where it's always been (ENCOUNTERS). The storm's lighter up here and doesn't slow
 * you. Knocked out, you come round back at the last stretch you got to, and its lot are back too.
 * [interact] at the opening takes you in (js/game/states/roof-state.js).
 *
 * story.walltop is saved once you're up; a save continued after that starts here.
 */
(function (NT) {
  'use strict';

  const { Ease, clamp, rand, pick } = NT.Utils;
  const W = NT.Config.width, H = NT.Config.height;
  const T = NT.WallTop;

  // what's where up here: a lot each, set off when you come within reach ([kind, offset, options])
  const ENCOUNTERS = [
    { x: 620, foes: [['scorpion', 30], ['scorpion', 80]] },
    { x: 1050, foes: [['entity', 50]] },
    { x: 1500, foes: [['guard', 60, { patrol: [-40, 90], variant: 0 }], ['mummy', 150]] },
    { x: 1980, foes: [['entity', 40], ['falcon', 90]] },
    { x: 2460, foes: [['guard', 30, { variant: 1 }], ['guard', 150, { variant: 2 }], ['cactus', 230]] },
    { x: 2980, foes: [['entity', 40], ['entity', 150]] },
    { x: 3460, foes: [['guard', 60, { variant: 1 }], ['entity', 140], ['scorpion', 200]] },
  ];

  class WallTopState extends NT.PlayState {
    /** params: { slot, x (back by the recall), recalled } */
    enter(params) {
      const g = this.game;
      this.slot = params.slot;
      this.hero = new NT.Hero(params.slot);
      this.gender = this.slot.gender;
      this.level = new T(g);
      this.vfx = new NT.VFX(g);
      this.vfx.dustColor = ['#a8a090', '#8e8676', '#665f55'];
      this.time = 0;
      this.hitstop = 0;
      this.slow = 0;
      this.projectiles = [];
      this.floorArrows = [];
      this.timers = [];
      this.pickups = [];
      this.foes = [];
      this.bits = [];
      this.spawned = ENCOUNTERS.map(() => false);
      this.noBarks = true; // (the guards up here don't shout their lines: those are the facility's)
      this.poisoned = 0;
      this.poisonTick = 0;
      // (the guards ask the facility for these: no alarm up here; things they drop go flying)
      this.breakout = { alarmFor: () => false, debris: (canvas, x, y, vx, vy, spin) => this.bits.push({ canvas, x, y, vx, vy, spin: spin || 0, rot: 0, time: 0, rest: false }) };
      const x = params.x != null ? clamp(params.x, T.MIN_X + 20, T.MAX_X - 20) : T.START_X;
      this.player = new NT.Player(this, this.hero, x, T.FLOOR);
      this.hud = new NT.HUD(this);
      this.camX = x - W / 2;
      this.lineIndex = {};
      this.saveTimer = 30;
      this.leaving = false;
      this.cutscene = true;
      this.recalling = false;
      this.hintCooldown = 0;
      this.title = null;
      this.cues = [];
      this.box = new NT.DialogueBox(g, { left: { name: this.slot.name, portrait: (face, talking) => NT.Portraits.player(this.slot, face, talking, { mask: this.hero.story.mask }) } });
      g.logo.visible = false;
      g.menu.locked = true;
      g.toasts.clear();
      g.camera.y = 0;
      g.cursor.set('none');
      g.audio.ambient(true, 'heights');
      g.audio.music.playLoop(NT.Config.assets.desertMusic);
      const p = this.player;
      p.control = false;
      p.state = 'scripted';
      p.facing = 1;
      p.rig.warm();
      NT.DesertFoesArt.mummy();
      this.script = g.scripts.start(params.x != null ? this.backHere(!!params.recalled) : this.upOver());
    }

    exit() {
      this.game.audio.voice.stop();
      super.exit();
    }

    // --- getting here ---------------------------------------------------------------------------

    /** Up over the parapet from the climb, onto the walkway; a look round at it all. */
    *upOver() {
      const g = this.game, p = this.player, v = this.vfx;
      g.fadeColor = '#000000';
      g.fade = 1;
      p.pinned = true;
      p.body.y = T.FLOOR + 50;
      p.setAnim('climb', true);
      g.tweens.to(g, { fade: 0 }, 0.8, { ease: Ease.outQuad });
      while (p.y > T.FLOOR + 4) {
        p.body.y -= 1;
        yield null;
      }
      g.audio.play('clawScrape');
      p.pinned = false;
      p.body.y = T.FLOOR - 4;
      p.body.vy = -120;
      p.setAnim('jumpUp', true);
      yield () => p.onGround;
      p.setAnim('land', true);
      g.audio.play('land');
      v.dust(p.x, p.y, 6, { spread: 8, up: 10 });
      yield 0.4;
      p.setAnim('idle', true);
      this.title = { time: 0 };
      g.audio.play('areaReveal');
      yield 0.8;
      this.save();
      this.startFree();
    }

    /** Back up here (the recall, or a save continued): just you, where you were. */
    *backHere(recalled) {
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
      } else {
        g.fadeColor = '#000000';
        g.fade = 1;
        yield 0.3;
        g.tweens.to(g, { fade: 0 }, 0.8, { ease: Ease.inOutQuad });
        this.title = { time: 0 };
      }
      yield 0.5;
      this.startFree();
    }

    startFree() {
      const g = this.game, p = this.player;
      this.cutscene = false;
      p.control = true;
      p.toFree();
      g.tweens.to(this.hud, { show: 1 }, 0.5, { ease: Ease.outBack });
    }

    // --- what's up here ---------------------------------------------------------------------------

    /** Each lot, when you come within reach of it (all but the ones already killed: those are down for good). */
    spawn() {
      const p = this.player, F = NT.DesertFoes, killed = this.hero.killed;
      ENCOUNTERS.forEach((E, i) => {
        if (this.spawned[i] || p.x < E.x - 430) return;
        this.spawned[i] = true;
        E.foes.forEach(([kind, dx, o = {}], j) => {
          const id = 'w' + i + '.' + j;
          if (killed.has(id)) return;
          const x = E.x + dx;
          let e;
          if (kind === 'guard') e = new NT.Enemies.Guard(this, Object.assign({ x, facing: -1, section: { x0: E.x - 300, x1: E.x + 420 } }, o, o.patrol ? { patrol: [x + o.patrol[0], x + o.patrol[1]] } : {}));
          else if (kind === 'entity') e = new NT.Entities.Entity(this, { x, facing: -1 });
          else e = new F.TYPES[kind](this, { x, facing: -1 });
          e.encounter = i;
          e.killId = id;
          this.foes.push(e);
        });
      });
    }

    targets() {
      const out = [];
      for (const e of this.foes) if (!e.dead && !e.gone && !e.hidden) out.push(e);
      return out;
    }

    inCombat() {
      if (this.poisoned > 0) return true;
      const p = this.player;
      return this.foes.some((e) => !e.dead && !e.gone && e.alerted && Math.abs(e.x - p.x) < 340);
    }

    interactables() {
      // it's a big doorway (and far back, so it barely moves as you do): you're at it a good way either side
      return [-40, 0, 40].map((d) => ({ x: T.OPENING_X + d, y: T.FLOOR, label: 'go in through the opening', act: () => this.goIn() }));
    }

    onEnemyKilled(e) {
      this.markKilled(e);
      const ups = this.hero.addXp(e.xp);
      this.vfx.label(e.x, e.y - Math.min(e.height, 60) - 16, '+' + e.xp + ' xp', '#ffe27a', true);
      this.game.audio.play('xpGain');
      if (ups) this.levelUp();
    }

    /** A scorpion's sting up here too: poison (never knocks you out on its own). */
    poison(seconds) {
      NT.DesertState.prototype.poison.call(this, seconds);
    }

    updatePoison(dt) {
      NT.DesertState.prototype.updatePoison.call(this, dt);
    }

    renderPoison(ctx, ox, oy) {
      NT.DesertState.prototype.renderPoison.call(this, ctx, ox, oy);
    }

    /** Knocked out: you come round back at the last stretch you'd got to, and its lot are waiting again. */
    onKnockOut() {
      const g = this.game, p = this.player, self = this;
      g.toasts.show(pick(['flattened on the top of a wall. you come round further back.', 'down. when you come round, they\'re back where they were.']), { duration: 3.5 });
      this.poisoned = 0;
      g.scripts.start((function* () {
        yield 1.1;
        g.fadeColor = '#000000';
        const out = g.tweens.to(g, { fade: 1 }, 0.5, { ease: Ease.inQuad });
        yield () => out.done;
        // the first lot you hadn't finished off is back where it was (all but the ones you killed: those are down for
        // good), and every lot after it; you're just short of it (or, if you'd finished them all, where you fell)
        let reset = -1;
        for (let i = 0; i < ENCOUNTERS.length; i++) {
          if (self.spawned[i] && self.foes.some((e) => e.encounter === i && !e.dead)) {
            reset = i;
            break;
          }
        }
        for (const e of self.foes) e.gone = true;
        self.foes = [];
        self.projectiles = self.projectiles.filter((pr) => !pr.hostile);
        if (reset >= 0) {
          for (let i = reset; i < ENCOUNTERS.length; i++) self.spawned[i] = false;
          p.body.x = Math.max(T.START_X, ENCOUNTERS[reset].x - 470);
        }
        p.body.y = T.FLOOR;
        p.body.vx = 0;
        p.body.vy = 0;
        self.camX = p.x - W / 2;
        yield 0.5;
        g.tweens.to(g, { fade: 0 }, 0.7, { ease: Ease.outQuad });
      })());
    }

    /** In through the opening: into the roof. */
    goIn() {
      if (this.leaving || this.cutscene) return;
      const g = this.game, p = this.player, self = this;
      this.leaving = true;
      p.control = false;
      p.body.vx = 0;
      p.toFree();
      p.state = 'scripted';
      g.scripts.start((function* () {
        p.facing = p.x <= T.OPENING_X ? 1 : -1;
        p.setAnim('walk', true);
        while (Math.abs(p.x - T.OPENING_X) > 0.5) {
          p.body.x += Math.sign(T.OPENING_X - p.x) * Math.min(0.8, Math.abs(T.OPENING_X - p.x));
          yield null;
        }
        p.setAnim('idle', true);
        g.audio.play('hatchIn');
        g.fadeColor = '#000000';
        const out = g.tweens.to(g, { fade: 1 }, 0.8, { ease: Ease.inQuad });
        yield () => out.done;
        self.hero.story.roof = true;
        self.save();
        g.audio.music.stop(1.2);
        g.states.change('roof', { slot: self.slot });
      })());
    }

    /** The recall: to the facility, and back up here after. */
    recall() {
      const g = this.game, p = this.player, self = this;
      if (this.recalling || this.cutscene || this.leaving || !p.control || p.state === 'ko') {
        g.audio.play('error');
        g.toasts.show('the recall won\'t work right now.');
        return;
      }
      this.recalling = true;
      p.control = false;
      p.body.vx = 0;
      p.toFree();
      p.state = 'scripted';
      g.audio.play('recallCharge');
      g.scripts.start((function* () {
        self.vfx.add(new NT.VFX.GroundRing(p.x, p.y, 20, 0.6, '#7cf0e0', 2));
        yield 0.6;
        g.fadeColor = '#ffffff';
        const out = g.tweens.to(g, { fade: 1 }, 0.18, { ease: Ease.inQuad });
        yield () => out.done;
        self.leaving = true;
        self.save();
        g.audio.music.stop(0.6);
        g.states.change('play', { slot: self.slot, recalled: true, backTo: { state: 'walltop', params: { x: p.x } } });
      })());
    }

    // --- the loop ---------------------------------------------------------------------------------

    update(dt) {
      const g = this.game, p = this.player;
      if (this.top()) return;
      this.hintCooldown = Math.max(0, this.hintCooldown - dt);
      let sdt = dt;
      if (this.slow > 0) {
        this.slow -= dt;
        sdt = dt * 0.3;
      }
      this.time += sdt;
      this.level.update(sdt, this.camX);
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
        if (!this.cutscene && !this.leaving) this.spawn();
        w = 0;
        for (const e of this.foes) {
          e.update(sdt);
          if (!e.gone) this.foes[w++] = e;
        }
        this.foes.length = w;
        NT.DesertState.prototype.separate.call(this);
        this.updateBits(sdt);
        this.updatePoison(sdt);
      }
      this.box.update(dt);
      this.updateCamera(dt);
      this.hud.prompt = !this.cutscene && p.control ? this.promptText() : null;
      this.hud.update(dt);
      if (this.title) {
        this.title.time += dt;
        if (this.title.time > 5.5) this.title = null;
      }
      this.saveTimer -= dt;
      if (this.saveTimer <= 0) {
        this.saveTimer = 30;
        this.save();
      }
    }

    updateBits(dt) {
      for (const b of this.bits) {
        b.time += dt;
        if (b.rest) continue;
        b.vy += 760 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.rot += b.spin * dt;
        if (b.y >= T.FLOOR) {
          b.y = T.FLOOR;
          if (Math.abs(b.vy) > 120) {
            b.vy *= -0.3;
            b.vx *= 0.6;
          } else {
            b.rest = true;
          }
        }
      }
      this.bits = this.bits.filter((b) => b.time < 6);
    }

    updateCamera(dt) {
      const p = this.player;
      // near the opening the camera holds still, so the opening (on the dome, far back) sits right behind you when you're at it
      const look = Math.abs(p.x - T.OPENING_X) < 280 ? 36 : p.control ? p.facing * 36 : 0;
      const want = clamp(p.x - W / 2 + look, T.MIN_X - 160, T.MAX_X + 160 - W);
      this.camX += (want - this.camX) * Math.min(1, dt * 4.5);
    }

    // --- drawing ----------------------------------------------------------------------------------

    renderWorld(ctx) {
      const cam = this.game.camera, p = this.player, lv = this.level;
      const camX = Math.round(this.camX), sx = Math.round(cam.shakeX), sy = Math.round(cam.shakeY);
      const ox = -camX + sx, oy = sy;
      const seen = (e) => e.x + ox > -70 && e.x + ox < W + 70;
      lv.renderBack(ctx, camX, sx, sy);
      for (const b of this.bits) {
        if (b.time > 4.5 && Math.floor(b.time * 12) % 2) continue;
        ctx.drawImage(b.canvas, Math.round(b.x - b.canvas.width / 2 + ox), Math.round(b.y - b.canvas.height + oy));
      }
      for (const a of this.floorArrows) a.render(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'back');
      for (const e of this.foes) if (seen(e)) e.render(ctx, ox, oy);
      for (const pr of this.projectiles) pr.render(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'trail');
      p.render(ctx, ox, oy);
      this.renderPoison(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'front');
      lv.renderFront(ctx, camX, sx, sy);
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
      const g = this.game;
      this.hud.render(ctx);
      if (this.title) this.renderTitle(ctx);
      this.box.render(ctx);
      for (const s of g.screens.list) if (s !== g.menu) s.render(ctx);
    }

    /** The place's name, the way the desert's came up. */
    renderTitle(ctx) {
      const T2 = this.title, K = NT.UITheme.COLORS;
      const a = Math.min(1, T2.time / 0.8) * (T2.time > 4.5 ? Math.max(0, 1 - (T2.time - 4.5) / 1) : 1);
      if (a <= 0) return;
      const y = 70;
      ctx.save();
      ctx.globalAlpha = a;
      NT.Fonts.large.draw(ctx, 'the great desert wall', W / 2, y, { color: K.gold, align: 'center', outline: K.ink, outlineDiagonal: true });
      const half = Math.round(Math.min(1, T2.time / 1.1) * 110);
      ctx.fillStyle = K.ink;
      ctx.fillRect(W / 2 - half - 1, y + 24, half * 2 + 2, 3);
      ctx.fillStyle = K.gold;
      ctx.fillRect(W / 2 - half, y + 25, half * 2, 1);
      if (T2.time > 0.6) {
        ctx.globalAlpha = a * Math.min(1, (T2.time - 0.6) / 0.6);
        NT.Fonts.small.draw(ctx, 'it hasn\'t been opened in decades.', W / 2, y + 34, { color: K.paper, align: 'center', outline: K.ink });
      }
      ctx.restore();
    }

    key(code) {
      if (this.top()) {
        super.key(code);
        return;
      }
      if (this.leaving || this.cutscene) return;
      super.key(code);
    }

    pointerDown(x, y) {
      if (this.top()) super.pointerDown(x, y);
    }
  }

  WallTopState.ENCOUNTERS = ENCOUNTERS;
  NT.WallTopState = WallTopState;
})(window.NT);
