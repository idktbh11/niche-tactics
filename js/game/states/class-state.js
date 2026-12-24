/*
 * ClassSelectState: right after a character is made (or when loading a save
 * that has no class yet). Black screen; two seconds later "choose your class"
 * slams in, then the four cards slam in one by one, each with a shockwave in
 * its class color, and the class select theme starts. Click a card to read
 * about it. CHOOSE asks if you're sure, twice; then the card zooms in, the
 * screen goes black, and the game starts (js/game/states/play-state.js).
 */
(function (NT) {
  'use strict';

  const { Ease, clamp, lerp, rand, pick } = NT.Utils;
  const T = NT.UITheme;
  const K = T.COLORS;
  const CFG = NT.Config.classSelect;

  const INFO_SPOT = { x: 164, y: 198, scale: 1.3 }; // the clicked card, next to its description
  const HINT_Y = 338;
  const NOPE = "That's what I thought.";
  const NO_EXIT = ['no going back now. pick a class.', 'the exit is behind one of these cards. (it isn\'t.)', 'escape is not a class. yet.'];

  class ClassSelectState {
    constructor(game) {
      this.game = game;
      this.waves = new NT.Shockwaves();
      this.fx = new NT.ParticleSystem(500);
    }

    /** params: { slot: the save that needs a class } */
    enter(params) {
      const g = this.game;
      this.slot = params.slot;
      this.phase = 'intro'; // intro | choose | info | chosen
      this.selected = null;
      this.info = null;
      this.caption = null;
      this.hint = 0;
      this.focus = -1;
      this.keyboard = false;
      this.escapes = 0;
      this.title = new NT.ClassTitle(g.classArt);
      const n = NT.Classes.list.length;
      const x0 = (NT.Config.width - (n * CFG.cardWidth + (n - 1) * CFG.cardGap)) / 2 + CFG.cardWidth / 2;
      this.cards = NT.Classes.list.map((def, i) => {
        const card = new NT.ClassCard(def, g.classArt, i);
        card.x = card.homeX = x0 + i * (CFG.cardWidth + CFG.cardGap);
        card.y = card.homeY = CFG.cardTop + CFG.cardHeight / 2;
        return card;
      });
      this.waves.clear();
      this.fx.clear();
      g.toasts.clear();
      g.fade = 0; // the slot screen faded to black; this screen *is* black
      g.logo.visible = false; // the menu has no business here
      g.menu.locked = true;
      g.cursor.set('arrow');
      g.audio.music.setDuck(1);
      this.script = g.scripts.start(this.intro());
    }

    exit() {
      const g = this.game;
      g.scripts.stop(this.script);
      g.tweens.kill(this);
      g.tweens.kill(this.title);
      for (const c of this.cards) g.tweens.kill(c);
      this.waves.clear();
      this.fx.clear();
      this.caption = null;
      g.logo.visible = true;
    }

    after(seconds, fn) {
      this.game.scripts.start(function* () {
        yield seconds;
        fn();
      }());
    }

    // --- the intro --------------------------------------------------------------------

    *intro() {
      const g = this.game;
      yield () => g.classArt.ready; // loads at startup, so this is instant
      yield CFG.blackSeconds;
      this.slamTitle();
      for (const card of this.cards) {
        yield CFG.slamInterval;
        this.slamCard(card);
      }
      yield 0.5;
      g.audio.music.playLoop(NT.Config.assets.classMusic);
      this.phase = 'choose';
      g.tweens.to(this, { hint: 1 }, 0.8, { delay: 0.4 });
      // a card that's already under the cursor lights up
      const p = g.input.pointer;
      if (p.inside) this.pointerMove(p.x, p.y);
    }

    slamTitle() {
      const g = this.game, t = this.title;
      t.visible = true;
      t.alpha = 0;
      t.scale = 2.8;
      t.spin = -0.1;
      g.audio.play('swish');
      g.tweens.to(t, { alpha: 1 }, 0.1);
      g.tweens.to(t, { spin: 0 }, 0.26, { ease: Ease.outQuad });
      g.tweens.to(t, { scale: 1 }, 0.26, {
        ease: Ease.inCubic,
        onComplete: () => {
          t.scale = 0.95;
          g.tweens.to(t, { scale: 1 }, 0.3, { ease: Ease.outBack });
          this.impact(t.x, t.y, CFG.titleWidth, t.height, { color: '#ffffff', light: K.textDim, shake: 0.5, pitch: 0.8, flash: 0.16 });
        },
      });
    }

    slamCard(card) {
      const g = this.game, def = card.def;
      card.visible = true;
      card.alpha = 0;
      card.scale = 2.4;
      card.spin = (card.index % 2 ? 1 : -1) * 0.2;
      g.audio.play('swish');
      g.tweens.to(card, { alpha: 1 }, 0.08);
      g.tweens.to(card, { spin: 0 }, 0.22, { ease: Ease.outQuad });
      g.tweens.to(card, { scale: 1 }, 0.22, {
        ease: Ease.inCubic,
        onComplete: () => {
          card.flash = 1;
          card.scale = 0.94;
          g.tweens.to(card, { scale: 1 }, 0.3, { ease: Ease.outBack });
          this.impact(card.x, card.y, CFG.cardWidth, CFG.cardHeight, {
            color: def.color, light: def.light, shake: 0.42, pitch: 1 + card.index * 0.08, note: def.note, flash: 0.3,
          });
        },
      });
    }

    /** Something just hit the screen: shake, boom, a shockwave and sparks. */
    impact(x, y, w, h, o) {
      const g = this.game;
      g.camera.shake(o.shake);
      g.audio.play('slam', { pitch: o.pitch });
      if (o.note) g.audio.play('stab', { note: o.note });
      this.waves.spawn({ x, y, color: o.color, radius: Math.min(w, h) * 0.45, maxRadius: 620, thickness: 14, duration: 0.95, flash: g.quality.effects ? o.flash : 0 });
      this.waves.spawn({ x, y, color: o.light, radius: 16, maxRadius: 440, thickness: 4, duration: 0.8, delay: 0.08 });
      for (let i = 0; i < 44; i++) {
        // sparks fly off the edges
        const p = Math.random() * 2 * (w + h);
        let sx, sy;
        if (p < w) { sx = x - w / 2 + p; sy = y - h / 2; }
        else if (p < w + h) { sx = x + w / 2; sy = y - h / 2 + (p - w); }
        else if (p < 2 * w + h) { sx = x + w / 2 - (p - w - h); sy = y + h / 2; }
        else { sx = x - w / 2; sy = y + h / 2 - (p - 2 * w - h); }
        const a = Math.atan2(sy - y, sx - x) + rand(-0.35, 0.35);
        const v = rand(70, 230);
        this.fx.spawn({
          x: sx, y: sy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, ay: 260, drag: 1.4,
          life: rand(0.35, 0.8), color: pick([o.color, o.light, '#ffffff']), size: pick([1, 2, 2]),
        });
      }
    }

    // --- reading about a class and choosing it -----------------------------------------

    openInfo(card) {
      const g = this.game;
      if (this.phase !== 'choose') return;
      this.phase = 'info';
      this.selected = card;
      g.audio.play('bwap');
      for (const c of this.cards) {
        c.hover = c.focus = false;
        g.tweens.kill(c);
      }
      card.selected = true;
      card.flash = 0.5;
      g.tweens.to(card, { x: INFO_SPOT.x, y: INFO_SPOT.y, scale: INFO_SPOT.scale }, 0.45, { ease: Ease.outBack });
      for (const c of this.cards) if (c !== card) g.tweens.to(c, { alpha: 0, y: c.homeY + 26 }, 0.25, { ease: Ease.inQuad });
      g.tweens.kill(this.title);
      g.tweens.to(this.title, { alpha: 0 }, 0.25);
      g.tweens.kill(this);
      g.tweens.to(this, { hint: 0 }, 0.2);
      g.cursor.set('arrow');
      this.info = g.screens.push(new NT.ClassInfoScreen(g, {
        def: card.def,
        centerY: INFO_SPOT.y,
        onChoose: () => this.askSure(),
        onBack: () => this.closeInfo(),
      }));
    }

    closeInfo() {
      const g = this.game, card = this.selected;
      this.info = null;
      this.selected = null;
      this.phase = 'choose';
      if (!card) return;
      card.selected = false;
      for (const c of this.cards) g.tweens.kill(c);
      g.tweens.to(card, { x: card.homeX, y: card.homeY, scale: 1 }, 0.4, { ease: Ease.outBack });
      for (const c of this.cards) if (c !== card) g.tweens.to(c, { alpha: 1, y: c.homeY }, 0.3, { delay: 0.08, ease: Ease.outCubic });
      g.tweens.to(this.title, { alpha: 1 }, 0.3);
      g.tweens.to(this, { hint: 1 }, 0.3);
      if (this.keyboard) {
        this.focus = card.index;
        card.focus = true;
      }
    }

    askSure() {
      const g = this.game, def = this.selected.def;
      g.screens.push(new NT.ConfirmScreen(g, {
        title: 'are you sure?',
        message: 'you want to be a ' + def.name + '?',
        onConfirm: () => this.after(0.15, () => this.askReallySure()),
        onCancel: () => this.nope(),
      }));
    }

    askReallySure() {
      if (this.phase !== 'info' || !this.selected) return;
      const g = this.game, def = this.selected.def;
      g.screens.push(new NT.ConfirmScreen(g, {
        title: 'are you REALLY sure?',
        message: 'no take-backs. ' + def.name + ' goes on your permanent record.',
        onConfirm: () => this.choose(),
        onCancel: () => this.nope(),
      }));
    }

    nope() {
      this.caption = { text: NOPE, time: 0, duration: 2.2 };
      this.game.audio.play('dizzy');
    }

    choose() {
      const g = this.game, card = this.selected;
      if (!card || this.phase !== 'info') return;
      this.phase = 'chosen';
      const slot = g.saves.setClass(this.slot.id, card.def.id) || Object.assign({}, this.slot, { classId: card.def.id });
      if (this.info) this.info.close();
      this.info = null;
      this.caption = null;
      g.cursor.set('arrow');
      g.audio.play('bwapmultiple');
      g.audio.music.stop(1.4);
      g.scripts.stop(this.script);
      this.script = g.scripts.start(this.zoomInto(card, slot));
    }

    /** Fly into the chosen card (aimed at its character), cut to black, then the game. */
    *zoomInto(card, slot) {
      const g = this.game;
      const W = NT.Config.width, H = NT.Config.height;
      const [fx, fy] = card.def.focus;
      const from = { x: card.x, y: card.y, scale: card.scale };
      const zoom = { t: 0 };
      g.tweens.kill(card);
      card.selected = false;
      card.flash = 0.5;
      g.tweens.to(card, { sway: 0, spin: 0, labelAlpha: 0 }, 0.35);
      const flight = g.tweens.to(zoom, { t: 1 }, CFG.zoomTime, {
        ease: Ease.inQuad,
        onUpdate: () => {
          card.scale = lerp(from.scale, 5.5, zoom.t);
          card.x = lerp(from.x, W / 2 - (fx - 0.5) * CFG.cardWidth * card.scale, zoom.t);
          card.y = lerp(from.y, H / 2 - (fy - 0.5) * CFG.cardHeight * card.scale, zoom.t);
        },
      });
      g.fadeColor = '#000000';
      const blackout = g.tweens.to(g, { fade: 1 }, 0.3, { delay: CFG.zoomTime - 0.25, ease: Ease.inQuad });
      yield () => flight.done && blackout.done;
      g.states.change('play', { slot, fromClassSelect: true }); // black for 2 seconds, then you wake up
    }

    // --- loop ------------------------------------------------------------------------

    update(dt) {
      const g = this.game;
      this.title.update(dt);
      for (const c of this.cards) c.update(dt);
      this.waves.update(dt);
      this.fx.density = g.quality.particleDensity;
      this.fx.update(dt);
      if (this.caption) {
        this.caption.time += dt;
        if (this.caption.time >= this.caption.duration) this.caption = null;
      }
    }

    renderWorld(ctx) {
      const cam = this.game.camera;
      this.waves.render(ctx, cam.shakeX, cam.shakeY);
    }

    renderHiRes(ctx, view) {
      const cam = this.game.camera;
      this.title.draw(ctx, view, cam.shakeX, cam.shakeY);
      for (const c of this.cards) if (c !== this.selected) c.draw(ctx, view, cam.shakeX, cam.shakeY);
      if (this.selected) this.selected.draw(ctx, view, cam.shakeX, cam.shakeY);
    }

    renderUI(ctx) {
      const g = this.game;
      this.fx.render(ctx, g.camera.shakeX, g.camera.shakeY);
      if (this.hint > 0.01) {
        ctx.save();
        ctx.globalAlpha = clamp(this.hint, 0, 1);
        NT.Fonts.small.draw(ctx, 'click a card to read about it. they\'re all niche.', NT.Config.width / 2, HINT_Y, { color: K.textFaint, align: 'center' });
        ctx.restore();
      }
      for (const s of g.screens.list) if (s !== g.menu) s.render(ctx);
      if (this.caption) this.renderCaption(ctx);
    }

    renderCaption(ctx) {
      const c = this.caption, font = NT.Fonts.large;
      const inT = clamp(c.time / 0.2, 0, 1), outT = clamp((c.duration - c.time) / 0.35, 0, 1);
      const w = font.measure(c.text) + 32, h = 32;
      const jitter = c.time < 0.3 ? Math.round(Math.sin(c.time * 80) * 2 * (1 - c.time / 0.3)) : 0;
      const x = Math.round(NT.Config.width / 2 - w / 2) + jitter;
      const y = Math.round(160 - (1 - Ease.outBack(inT)) * 14);
      ctx.save();
      ctx.globalAlpha = Math.min(1, inT * 2) * outT;
      T.frame(ctx, x, y, w, h, K.panel, { outline: K.ink, light: K.panelEdge, shade: K.panelDark });
      font.draw(ctx, c.text, x + w / 2, y + 8, { color: K.paper, align: 'center' });
      ctx.restore();
    }

    // --- input -----------------------------------------------------------------------

    /** The info panel or a confirm dialog, if one is open. */
    top() {
      const t = this.game.screens.top;
      return t && t !== this.game.menu ? t : null;
    }

    cardAt(x, y) {
      for (let i = this.cards.length - 1; i >= 0; i--) if (this.cards[i].contains(x, y)) return this.cards[i];
      return null;
    }

    hoverCard(card) {
      for (const c of this.cards) {
        if (c === card && !c.hover) NT.UI.sfx('hover', { pitch: 0.8 + c.index * 0.12 });
        c.hover = c === card;
      }
    }

    pointerMove(x, y) {
      const g = this.game;
      const t = this.top();
      if (t) {
        g.cursor.set(t.pointerMove(x, y) || 'arrow');
        return;
      }
      if (this.phase !== 'choose') {
        g.cursor.set('arrow');
        return;
      }
      const card = this.cardAt(x, y);
      if (card || !this.keyboard) {
        this.keyboard = false;
        for (const c of this.cards) c.focus = false;
        this.hoverCard(card);
      }
      g.cursor.set(card ? 'pointer' : 'arrow');
    }

    pointerDown(x, y) {
      const t = this.top();
      if (t) {
        t.pointerDown(x, y);
        return;
      }
      if (this.phase !== 'choose') return;
      const card = this.cardAt(x, y);
      if (card) this.openInfo(card);
    }

    pointerUp(x, y) {
      for (const s of this.game.screens.list.slice().reverse()) if (s.pointerUp(x, y)) return;
    }

    key(code) {
      const t = this.top();
      if (t) {
        t.key(code);
        return;
      }
      if (this.phase !== 'choose') return;
      const n = this.cards.length;
      const left = code === 'ArrowLeft' || code === 'KeyA';
      if (left || code === 'ArrowRight' || code === 'KeyD' || code === 'Tab') {
        const hovered = this.cards.findIndex((c) => c.hover);
        const cur = this.keyboard ? this.focus : hovered;
        this.focus = cur < 0 ? (left ? n - 1 : 0) : (cur + (left ? -1 : 1) + n) % n;
        this.keyboard = true;
        this.cards.forEach((c, i) => {
          c.hover = false;
          c.focus = i === this.focus;
        });
        NT.UI.sfx('hover', { pitch: 0.8 + this.focus * 0.12 });
      } else if (code === 'Enter' || code === 'NumpadEnter' || code === 'Space') {
        const hovered = this.cards.find((c) => c.hover);
        if (this.keyboard && this.focus >= 0) this.openInfo(this.cards[this.focus]);
        else if (hovered) this.openInfo(hovered);
        else this.key('ArrowRight');
      } else if (code === 'Escape') {
        NT.UI.sfx('error');
        this.game.toasts.show(NO_EXIT[this.escapes++ % NO_EXIT.length]);
      }
    }

    wheel(d) {
      const t = this.top();
      if (t) t.wheel(d);
    }
  }

  NT.ClassSelectState = ClassSelectState;
})(window.NT);
