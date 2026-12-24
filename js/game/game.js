/*
 * Game: creates and wires every system, owns the world (background scene,
 * underground, reveal stage), the UI screens, and the state machine.
 *
 * Future gameplay plugs in as new states (e.g. 'world', 'combat') using the
 * same systems: renderer, input/keybinds, audio, settings, tweens, scripts.
 */
(function (NT) {
  'use strict';

  const cfg = NT.Config;

  /** Text logo used only if logo.png is missing. */
  function fallbackLogo() {
    const c = NT.Sprite.canvas(150, 46);
    const ctx = c.getContext('2d');
    NT.Fonts.large.draw(ctx, 'niche', 75, 2, { color: '#ffffff', outline: '#14101a', outlineDiagonal: true, align: 'center' });
    NT.Fonts.large.draw(ctx, 'tactics', 75, 24, { color: '#ffffff', outline: '#14101a', outlineDiagonal: true, align: 'center' });
    const big = NT.Sprite.canvas(600, 184);
    const bctx = NT.Sprite.context(big);
    bctx.drawImage(c, 0, 0, 600, 184);
    return big;
  }

  class Game {
    constructor(canvas) {
      NT.game = this;
      this.canvas = canvas;
      this.time = 0;
      this.fade = 1;
      this.fadeColor = '#000000';
      this.settings = new NT.Settings(NT.Storage.local, cfg.storage.settingsKey, cfg.storage.settingsVersion);
      this.keybinds = new NT.Keybinds(this.settings);
      this.saves = new NT.SaveSlots(NT.Storage.local, cfg.storage.savesKey, cfg.saves.maxSlots);
      this.renderer = new NT.Renderer(canvas, cfg.width, cfg.height);
      this.input = new NT.Input(this.renderer, this.keybinds);
      this.audio = new NT.AudioManager(this.settings, cfg);
      this.tweens = new NT.Tweens();
      this.scripts = new NT.Coroutines();
      this.camera = new NT.Camera();
      this.toasts = new NT.Toasts();
      this.screens = new NT.ScreenStack();
      this.cursor = new NT.CursorManager(canvas);
      this.states = new NT.StateMachine();
      this.quality = { effects: true, ambient: true, particles: 'high', particleDensity: 1 };
      this.showFps = false;
      this.lastError = null;
      this.nextErrorToast = 0;
      this.loop = new NT.GameLoop({
        update: (dt) => this.update(dt),
        render: (now, frameDt) => this.render(now, frameDt),
        onError: (err) => this.broke(err),
        step: cfg.loop.fixedStep,
        maxFrameTime: cfg.loop.maxFrameTime,
        maxSteps: cfg.loop.maxStepsPerFrame,
      });
      this.applySettings();
      this.settings.events.on('change', () => this.applySettings());
      NT.events.on('renderer:resize', () => this.cursor.rebuild(this.renderer.cssPixelScale()));
      this.bindInput();
    }

    async boot() {
      NT.Fonts.init();
      // class select art loads in the background; it's needed minutes from now
      this.classArt = new NT.ClassArt(cfg.assets.images);
      const img = await NT.Sprite.load(cfg.assets.images.logo);
      if (img) {
        this.logo = new NT.Logo(img, cfg.logo);
      } else {
        console.warn('[niche tactics] ' + cfg.assets.images.logo + ' is missing; using a text logo.');
        this.logo = new NT.Logo(fallbackLogo(), Object.assign({}, cfg.logo, { faces: [] }));
      }
      // world: one random background per load, plus what lies beneath it
      this.backgroundId = NT.Backgrounds.pickId();
      this.scene = NT.Backgrounds.create(this.backgroundId, this);
      this.underground = new NT.Underground(this, this.scene.ground);
      this.stage = new NT.RevealStage(this);
      // ui
      this.menu = new NT.MainMenuScreen(this);
      this.screens.push(this.menu);
      this.states
        .add('menu', new NT.MenuState(this))
        .add('slots', new NT.SlotsState(this))
        .add('classes', new NT.ClassSelectState(this))
        .add('reveal', new NT.RevealState(this))
        .add('ost', new NT.OstState(this))
        .add('play', new NT.PlayState(this))
        .add('koa', new NT.KoaState(this))
        .add('desert', new NT.DesertState(this))
        .add('frost', new NT.FrostState(this))
        .add('cave', new NT.CaveState(this))
        .add('forest', new NT.ForestState(this))
        .add('kingdom', new NT.KingdomState(this))
        .add('backwoods', new NT.BackwoodsState(this))
        .add('arcane', new NT.ArcaneState(this))
        .add('barn', new NT.BarnState(this))
        .add('cell', new NT.CellState(this))
        .add('walltop', new NT.WallTopState(this))
        .add('roof', new NT.RoofState(this))
        .add('film', new NT.FilmState(this));
      this.states.change('menu', { intro: true });
      this.cursor.rebuild(this.renderer.cssPixelScale());
      this.setFavicon();
      this.audio.music.start();
      if (window.innerHeight > window.innerWidth * 1.1) {
        this.scripts.start(function* () {
          yield 3;
          this.toasts.show('tip: turn your device sideways. the menu is wider than it looks.', { duration: 4.5 });
        }.call(this));
      }
      this.loop.start();
    }

    applySettings() {
      const s = this.settings;
      const q = this.quality;
      q.effects = s.get('graphics.effects');
      q.ambient = s.get('graphics.ambient');
      q.particles = s.get('graphics.particles');
      q.particleDensity = { off: 0, low: 0.35, high: 1 }[q.particles];
      this.camera.shakeEnabled = s.get('graphics.shake');
      this.renderer.setMode(s.get('graphics.scaling'));
      this.showFps = s.get('graphics.fps');
    }

    bindInput() {
      const ev = this.input.events;
      ev.on('gesture', () => this.audio.unlock());
      // (all of it goes to the state that's on - or, while you're dying, to that)
      ev.on('pointermove', (x, y) => this.states.current && this.front.pointerMove(x, y));
      ev.on('pointerdown', (x, y, button) => {
        if (button === 0 && this.states.current) this.front.pointerDown(x, y);
      });
      ev.on('pointerup', (x, y, button) => {
        if (button === 0 && this.states.current) this.front.pointerUp(x, y);
      });
      ev.on('keydown', (code) => this.states.current && (this.dying || this.states.current).key(code));
      ev.on('wheel', (d) => this.states.current && this.front.wheel(d));
      ev.on('text', (chars) => this.states.current && this.front.text && this.front.text(chars));
      ev.on('pointerleave', () => {
        if (this.scene) this.scene.pointerMove(-999, -999);
      });
    }

    // --- actions used by the UI ------------------------------------------------------

    /** PLAY: the menu slides away into the save slots. */
    startPlay() {
      if (this.states.is('menu')) this.states.change('slots', { fromMenu: true });
    }

    /** "ost", typed on the menu: every song in the game, on repeat (js/game/states/ost-state.js). */
    openRecordRoom() {
      if (this.states.is('menu')) this.states.change('ost');
    }

    openSettings() {
      this.menu.clearHover();
      if (!this.screens.find(NT.SettingsScreen)) this.screens.push(new NT.SettingsScreen(this, this.menu.humor.settingsTitle()));
    }

    openHelp() {
      this.menu.clearHover();
      if (!this.screens.find(NT.HelpScreen)) this.screens.push(new NT.HelpScreen(this));
    }

    openCredits() {
      this.menu.clearHover();
      if (!this.screens.find(NT.CreditsScreen)) this.screens.push(new NT.CreditsScreen(this));
    }

    isFullscreen() {
      return !!document.fullscreenElement;
    }

    setFullscreen(on) {
      try {
        if (on && !document.fullscreenElement && document.documentElement.requestFullscreen) {
          const p = document.documentElement.requestFullscreen();
          if (p && p.catch) p.catch(() => this.toasts.show('the browser said no to fullscreen. try f11.'));
        } else if (!on && document.fullscreenElement && document.exitFullscreen) {
          const p = document.exitFullscreen();
          if (p && p.catch) p.catch(() => {});
        }
      } catch (e) {
        this.toasts.show('fullscreen isn\'t available here.');
      }
    }

    setFavicon() {
      const link = document.getElementById('favicon');
      if (!link) return;
      const icon = NT.Sprite.fromTemplate(`
        ....KKKKKKKK....
        ..KKWWWWWWWWKK..
        .KWWWWWWWWWWWWK.
        .KWWWWWWWWWWWWK.
        KWWWWWWWWWWWWWWK
        KWWWKKWWWWKKWWWK
        KWWWKKWWWWKKWWWK
        KWWWWWWWWWWWWWWK
        KWWWWWWWWWWWWWWK
        KWWWWWWWWWWWWWWK
        KWWWWKKKKKKWWWWK
        KWWWWWWWWWWWWWWK
        .KWWWWWWWWWWWWK.
        .KWWWWWWWWWWWWK.
        ..KKWWWWWWWWKK..
        ....KKKKKKKK....
      `, { K: '#14101a', W: '#ffffff' });
      try {
        link.href = icon.toDataURL('image/png');
      } catch (e) {
        /* favicon is optional */
      }
    }

    // --- loop ---------------------------------------------------------------------------

    /** Dying, are you? (js/game/play/death.js: it has a say in all of this till you're back on your feet.) */
    get dying() {
      const d = this.states.current && this.states.current.death;
      return d && d.on ? d : null;
    }

    /** What's in front of you: the state that's on, or dying in it. */
    get front() {
      const d = this.dying;
      return d && d.showing ? d : this.states.current;
    }

    /** One step of everything. (If one of them breaks, the rest still get theirs - then it's thrown on: see broke().) */
    update(dt) {
      this.time += dt;
      let error = null;
      for (const part of [this.dying, this.tweens, this.scripts, this.states, this.camera, this.audio, this.toasts, this.screens]) {
        const t = part === this.states && this.dying ? dt * this.dying.speed : dt; // (the world slows down for it, and stops)
        if (!part || t <= 0) continue;
        try {
          part.update(t);
        } catch (err) {
          error = error || err;
        }
      }
      this.input.endStep();
      if (error) throw error;
    }

    /** Something broke in a frame: the game carries on without it, and says so (now and then, not every frame). */
    broke(err) {
      const text = String((err && err.message) || err);
      if (text !== this.lastError) console.error('[niche tactics]', err);
      this.lastError = text;
      for (const ctx of [this.renderer.ctx, this.renderer.world.ctx, this.renderer.ui.ctx]) for (let i = 0; i < 30; i++) ctx.restore(); // (it may have been halfway through drawing)
      if (this.time < this.nextErrorToast) return;
      this.nextErrorToast = this.time + 10;
      this.toasts.show('oops. something broke, but the game goes on. (' + text.slice(0, 90) + ')', { duration: 5 });
    }

    /** Scene, underground and reveal stage stacked vertically under the camera. */
    renderWorld(ctx) {
      const cam = this.camera;
      const camY = Math.round(cam.y);
      const H = cfg.height, UG = cfg.reveal.undergroundHeight;
      const ox = cam.shakeX, oy = -camY + cam.shakeY;
      if (camY < H + 8) this.scene.render(ctx, ox, oy);
      if (camY > -8 && camY < H + UG + 8) this.underground.render(ctx, ox, oy + H);
      if (camY > UG - 8) this.stage.render(ctx, ox, oy + H + UG);
    }

    render() {
      const r = this.renderer;
      r.beginFrame();
      const world = r.world.ctx;
      const ui = r.ui.ctx;
      const state = this.front;
      world.fillStyle = '#000000';
      world.fillRect(0, 0, cfg.width, cfg.height);
      state.renderWorld(world);
      state.renderUI(ui);
      if (state === this.states.current) this.toasts.render(ui);
      if (this.fade > 0) NT.Transitions.ditherFade(ui, this.fade, this.fadeColor);
      if (this.showFps) NT.Fonts.small.draw(ui, this.loop.fps + ' fps', 4, 4, { color: '#7ad070', shadow: '#000000' });
      r.present((ctx, view) => {
        this.logo.draw(ctx, view);
        if (state.renderHiRes) state.renderHiRes(ctx, view);
      });
    }
  }

  NT.Game = Game;
})(window.NT);
