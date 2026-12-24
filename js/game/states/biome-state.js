/*
 * BiomeState: what every place koa's blast can send you has in common (NT.Hero.biome picks the place by
 * class: the marifad desert, js/game/states/desert-state.js; the glacial frostlands,
 * js/game/states/frost-state.js; the greenever forest, js/game/states/forest-state.js; the arcane dimension,
 * js/game/states/arcane-state.js - and the elven kingdom over the forest's gate, js/game/states/kingdom-state.js, and
 * the woods round the back of it, js/game/states/backwoods-state.js, which nobody lands in, but which are built on this
 * all the same: those and the forest by way of js/game/states/woods-state.js). Each is the play
 * state somewhere else (js/game/states/play-state.js: the player, moves, menus, the HUD), and each:
 *
 *   arrives    up through the red nebula, out of the white of koa's blast, then three seconds of
 *              black (upThroughTheRed) - before it drops you somewhere
 *   talks      your lines, voiced, in the dialogue box (say), with things timed to happen while
 *              they're said (cues, at seconds into the line)
 *   names      itself once you're on your way: the place's name, a rule under it, what it says about
 *              itself (renderTitle)
 *   skips      hold [pause] a second through the cutscene parts (updateSkip; each place's skip() says
 *              where that takes you, and skippable() whether the part that's on can be)
 *   recalls    the facility recall takes you back to the facility's training room - and from there,
 *              back out to the same spot (biomeX: the play state sends you to your class's place; or
 *              play.backTo, where the place says - the cave's, the backwoods': recallFrom)
 *   counts     what you kill: its experience (the only way to get any)
 *   dies       (you do) and puts you somewhere to try again from: comeRound() (js/game/play/death.js)
 *   goes on    where a place goes on a long way (the frostlands, the forest, the dimension), things turn up at fixed spots along the
 *              way (Spots; this.spots is the place's own), a screen ahead of you
 *
 * A place sets this.scene (its lines, name and description: js/data/desert-scene.js, frost-scene.js, forest-scene.js,
 * arcane-scene.js),
 * this.sounds ({ step, land }: its footsteps) and this.box (the dialogue box) in enter(). this.tip is what
 * to press, along the bottom of the screen (or null); this.bars (0-1), a cutscene's black bars coming in
 * before it starts. (Never this.hint: that's the play state's function for
 * little messages, and your moves call it - a field with its name crashed the game.)
 */
(function (NT) {
  'use strict';

  const { Ease, rand, pick } = NT.Utils;
  const W = NT.Config.width, H = NT.Config.height;
  const NEBULA = 4; // seconds carried up through the red
  const BLACK = 3; // seconds of nothing after it

  // in a place that doesn't end: at most so many about at once, and they're gone if left this far behind (px)
  const ABOUT = { max: 4, far: 900 };

  /**
   * Where things turn up, in a place that doesn't end: fixed spots along the way, each with what lives there - laid out
   * as far as you've got, and the same every time. A spot's lot turns up as you come toward it, just off the edge of the
   * screen; killed, each is down for good (Hero.killed: <id><spot>.<n>); only left behind, it's there again when you come
   * back past.
   *   def: { id (a letter for its kills), seed, from (x: the first spot), gap ([least, most] px between them),
   *          first (one of each kind to start with, in this order), lot (then any of these, in any order),
   *          twos ({ kind: the chance that there's two of them }), keep ([[from, to]]: none in here),
   *          types (the classes they are, by kind) }
   */
  class Spots {
    constructor(def) {
      this.def = def;
      this.list = [];
      this.rng = new NT.Utils.Random(def.seed);
      this.next = def.from;
      this.lot = [];
    }

    /** Every spot up to x. */
    to(x) {
      const D = this.def, rng = this.rng;
      while (this.next < x) {
        const shut = (D.keep || []).find(([a, b]) => this.next >= a && this.next < b);
        if (shut) {
          this.next = shut[1];
          continue;
        }
        const id = this.list.length;
        let kind = D.first[id], n = 1;
        if (!kind) {
          if (!this.lot.length) this.lot = D.lot.slice();
          kind = this.lot.splice(rng.int(0, this.lot.length - 1), 1)[0];
          if (D.twos[kind] && rng.chance(D.twos[kind])) n = 2;
        }
        this.list.push({ id, x: this.next, kind, n });
        this.next += rng.int(D.gap[0], D.gap[1]);
      }
      return this.list;
    }
  }

  class BiomeState extends NT.PlayState {
    exit() {
      const g = this.game;
      if (this.refusal) g.scripts.stop(this.refusal);
      g.audio.stop('nebula');
      g.audio.voice.stop();
      super.exit();
    }

    // --- the arrival -------------------------------------------------------------------------

    /** Up through the red (out of the white of koa's blast)... and then nothing. */
    *upThroughTheRed() {
      const g = this.game, p = this.player;
      p.setAnim('updraft', true);
      g.fadeColor = '#ffffff';
      g.fade = 1;
      g.tweens.to(g, { fade: 0 }, 0.4, { ease: Ease.outQuad });
      g.audio.play('nebulaRise', { dur: NEBULA, group: 'nebula' });
      yield NEBULA;
      this.phase = 'black';
      this.nebula = null;
      g.audio.stop('nebula', 0.02);
      g.tweens.kill(g);
      g.fadeColor = '#000000';
      g.fade = 1;
      yield BLACK;
    }

    /** Your weapon out of the ground and back in your hand (fists: the wraps pulled tight). */
    *pickUpWeapon() {
      const g = this.game, p = this.player, v = this.vfx;
      const reach = p.rig.anim('reach');
      p.setAnim('reach', true);
      yield () => p.animTick >= reach.ticks * 0.4;
      if (this.weapon) {
        this.weapon = null;
        g.audio.play('equip');
        v.dust(p.x + 12, this.level.floor, 5, { spread: 6, up: 10 });
        v.twinkle(p.x + 12, p.y - 4, 8, ['#ffffff', p.colors.light]);
      } else {
        g.audio.play('wrapsTighten');
      }
      yield () => p.animTick >= reach.ticks;
    }

    /** The weapon you came down with, landing next to you. */
    updateWeapon(dt) {
      const w = this.weapon, F = this.level.floor;
      if (!w || w.rest) return;
      w.vy += 700 * dt;
      w.x += w.vx * dt;
      w.y += w.vy * dt;
      if (w.y >= F) {
        w.y = F;
        if (w.vy > 110 && w.bounced < 1) {
          w.vy *= -0.3;
          w.vx *= 0.5;
          w.bounced++;
          this.game.audio.play(this.sounds.land);
          this.vfx.dust(w.x, F, 4, { spread: 6, up: 10 });
        } else {
          w.rest = true;
        }
      }
    }

    // --- lines ---------------------------------------------------------------------------------

    /**
     * Say one of your lines (this.scene), voiced, in the dialogue box; over when it's over - or (cut) that many seconds
     * into it, for getting on with things once the words are out: a recording can go on a while after. cues: [[seconds, fn]].
     */
    *say(id, opts = {}) {
      const def = this.scene.line(id, this.gender);
      const L = this.box.say({ who: 'left', text: def.text, face: def.face, voice: def.voice, dur: def.dur, heard: def.heard, auto: true, hold: opts.hold !== undefined ? opts.hold : 0.5 });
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

    /** Seconds into a line (where its voice is, if it's being heard). */
    lineTime(L) {
      if (!L.voice || L.voice.silent) return L.time;
      return Math.max(L.voice.time(), L.voice.ended ? L.dur || 0 : 0);
    }

    updateCues() {
      const L = this.box.line;
      if (!L || L !== this.cueLine || L.done) return;
      const t = this.lineTime(L);
      for (const c of this.cues) {
        if (c.fired || t < c.at) continue;
        c.fired = true;
        c.fn();
      }
    }

    // --- skipping -------------------------------------------------------------------------------

    /** Hold [pause] for a second to skip a cutscene (this.skip() says what's skipped). */
    updateSkip(dt) {
      const g = this.game;
      if (this.skippable() && g.input.isDown('pause')) {
        this.skipHold += dt;
        if (this.skipHold >= 1) {
          this.skipHold = 0;
          this.skip();
        }
      } else {
        this.skipHold = Math.max(0, this.skipHold - dt * 3);
      }
    }

    skip() {}

    /** Is what's on now a cutscene you can skip? (A place says no to the parts it won't skip: going in at a door.) */
    skippable() {
      return this.cutscene && !this.leaving;
    }

    // --- dying (js/game/play/death.js) -----------------------------------------------------------

    /** You come round where you fell (a place where things are after you has more to do than that). */
    comeRound() {
      this.projectiles = this.projectiles.filter((pr) => !pr.hostile);
    }

    // --- out there -------------------------------------------------------------------------------

    /** Something went down: its experience (the only way to get any), and one more fight had. */
    onEnemyKilled(e) {
      this.markKilled(e);
      const ups = this.hero.addXp(e.xp);
      this.vfx.label(e.x, e.y - Math.min(e.height, 60) - 16, '+' + e.xp + ' xp', '#ffe27a', true);
      this.game.audio.play('xpGain');
      if (ups) this.levelUp();
      this.kills++;
    }

    /** Everything out here, where it doesn't end (this.spots): new things turning up ahead, and what you've left far behind gone. */
    updateFoes(dt) {
      const p = this.player;
      if (this.phase === 'free' && !this.leaving) this.spawnFoes();
      let w = 0;
      for (const e of this.foes) {
        e.update(dt);
        if (e.gone) continue;
        if (Math.abs(e.x - p.x) > ABOUT.far) continue; // left far behind (more turn up ahead)
        this.foes[w++] = e;
      }
      this.foes.length = w;
      this.separate();
    }

    /**
     * A spot's lot turns up as the spot comes into reach just off the edge of the screen on the side you're heading
     * (unless it's still about from before): all of it but what's been killed. Never more than a few at once.
     */
    spawnFoes() {
      const p = this.player, killed = this.hero.killed, D = this.spots.def;
      const dir = this.lastCamX === null ? 0 : Math.sign(this.camX - this.lastCamX);
      this.lastCamX = this.camX;
      if (!dir || p.state === 'ko') return;
      let live = 0;
      for (const e of this.foes) if (!e.dead) live++;
      const edge = dir > 0 ? this.camX + W : this.camX;
      for (const sp of this.spots.to(edge + 200)) {
        if (live >= ABOUT.max) return;
        const off = (sp.x - edge) * dir;
        if (off < 10 || off > 90) continue;
        if (this.foes.some((e) => e.spot === sp.id && !e.gone)) continue;
        for (let i = 0; i < sp.n && live < ABOUT.max; i++) {
          const id = D.id + sp.id + '.' + i;
          if (killed.has(id)) continue;
          const e = new D.types[sp.kind](this, { x: sp.x + i * 34, facing: -dir });
          e.killId = id;
          e.spot = sp.id;
          this.foes.push(e);
          live++;
        }
      }
    }

    /** Keep things from standing inside each other. */
    separate() {
      const list = this.foes.filter((e) => !e.dead && !e.air && !e.hidden);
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

    /** From out here, the recall goes back to the facility's training room (and from there, back out to here). */
    recall() {
      const g = this.game, p = this.player, v = this.vfx, self = this;
      if (this.recalling || this.cutscene || this.leaving || this.refusing || !p.control || p.state === 'ko' || this.phase !== 'free') {
        g.audio.play('error');
        g.toasts.show('the recall won\'t work right now.');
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
        self.leaving = true;
        self.save();
        g.audio.music.stop(0.6);
        g.states.change('play', Object.assign({ slot: self.slot, recalled: true }, self.recallFrom()));
      })());
    }

    /** What the facility needs to know to send you back out here after. (A place your class doesn't land in says so: backTo.) */
    recallFrom() {
      return { biomeX: this.player.x };
    }

    // --- drawing --------------------------------------------------------------------------------

    /** Up through the red: you in the middle of it, flailing on the updraft, lit red all round. */
    renderRed(ctx) {
      const cam = this.game.camera, nb = this.nebula, p = this.player;
      if (!nb) return;
      const sx = Math.round(cam.shakeX), sy = Math.round(cam.shakeY), t = nb.time;
      nb.renderBack(ctx, sx, sy);
      const x = Math.round(W / 2 + Math.sin(t * 1.7) * 6) + sx, y = Math.round(218 + Math.sin(t * 2.3) * 4) + sy;
      NT.Lighting.bloom(ctx, this.redGlow, x, y - 16, 0.6);
      const f = p.rig.frame('updraft', p.rig.anim('updraft').indexAt(p.animTick), 1);
      p.rig.drawFrame(ctx, f, x, y);
      ctx.save();
      ctx.globalAlpha = 0.3;
      p.rig.drawFrame(ctx, p.rig.silhouette(f, '#ff4a3a'), x, y);
      ctx.restore();
      nb.renderFront(ctx, sx, sy);
    }

    renderUI(ctx) {
      const g = this.game, K = NT.UITheme.COLORS, font = NT.Fonts.small;
      this.hud.render(ctx);
      if (this.bars > 0) {
        // a cutscene's black bars, coming in before it (it starts with them there: js/game/states/film-state.js)
        const h = Math.round(NT.FilmState.BAR * this.bars);
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, W, h);
        ctx.fillRect(0, H - h, W, h);
      }
      if (this.title) this.renderTitle(ctx);
      this.box.render(ctx);
      if (this.tip && !this.box.busy) {
        const c = Math.floor(this.time * 2) % 2 ? K.paper : K.gold;
        font.draw(ctx, this.tip, W / 2, H - 40, { color: c, align: 'center', outline: K.ink });
      }
      // hold to skip (said at the start, and whenever a key's pressed)
      if (this.skippable() && (this.time < 6 || this.skipHint > 0 || this.skipHold > 0)) {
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

    /** The place's name, a line under it, and what it says about itself. */
    renderTitle(ctx) {
      const T = this.title, K = NT.UITheme.COLORS, S = this.scene;
      const a = Math.min(1, T.time / 0.9) * (T.time > 6.4 ? Math.max(0, 1 - (T.time - 6.4) / 1) : 1);
      if (a <= 0) return;
      const big = NT.Fonts.large, small = NT.Fonts.small;
      const y = 92;
      ctx.save();
      ctx.globalAlpha = a;
      big.draw(ctx, S.title, W / 2, y, { color: K.gold, align: 'center', outline: K.ink, outlineDiagonal: true });
      // a rule under it, drawn out from the middle, with a diamond on it
      const half = Math.round(Math.min(1, T.time / 1.2) * 92);
      ctx.fillStyle = K.ink;
      ctx.fillRect(W / 2 - half - 1, y + 24, half * 2 + 2, 3);
      ctx.fillStyle = K.gold;
      ctx.fillRect(W / 2 - half, y + 25, half * 2, 1);
      ctx.fillStyle = K.ink;
      ctx.fillRect(W / 2 - 3, y + 22, 6, 7);
      ctx.fillStyle = K.gold;
      ctx.fillRect(W / 2 - 2, y + 23, 4, 5);
      ctx.fillRect(W / 2 - 1, y + 22, 2, 7);
      if (T.time > 0.7) {
        ctx.globalAlpha = a * Math.min(1, (T.time - 0.7) / 0.6);
        S.about.forEach((line, i) => small.draw(ctx, line, W / 2, y + 34 + i * 11, { color: K.paper, align: 'center', outline: K.ink }));
      }
      ctx.restore();
    }

    // --- input ----------------------------------------------------------------------------------

    key(code) {
      const kb = this.game.keybinds;
      if (this.top()) {
        super.key(code);
        return;
      }
      if (this.leaving) return;
      this.skipHint = 3;
      if (this.cutscene || this.refusing || this.recalling) {
        const advance = kb.matches('interact', code) || kb.matches('attack', code) || kb.matches('jump', code) || code === 'Enter' || code === 'NumpadEnter' || code === 'Space';
        if (advance && this.box.busy) this.box.advance();
        return;
      }
      super.key(code);
    }

    pointerDown(x, y) {
      if (this.top()) {
        super.pointerDown(x, y);
        return;
      }
      if ((this.cutscene || this.refusing) && this.box.busy) this.box.advance();
    }
  }

  BiomeState.Spots = Spots;
  BiomeState.ABOUT = ABOUT;
  BiomeState.NEBULA = NEBULA;
  BiomeState.BLACK = BLACK;
  NT.BiomeState = BiomeState;
})(window.NT);
