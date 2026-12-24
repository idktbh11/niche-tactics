/*
 * Main menu screen: the four buttons, the music ticker, the version label and
 * the intro / drop-out / rise-in animations. Jokes live in NT.MenuHumor.
 */
(function (NT) {
  'use strict';

  const { Ease, clamp, pick, noise1 } = NT.Utils;
  const UI = NT.UI;
  const K = NT.UITheme.COLORS;

  /** "now playing" ticker in the bottom-left corner. Click to skip. */
  class MusicWidget extends UI.Widget {
    constructor(game) {
      super({ x: 5, y: NT.Config.height - 17, w: 120, h: 13, focusable: false });
      this.game = game;
    }

    label() {
      const m = this.game.audio.music;
      if (m.state === 'blocked' || m.state === 'idle') return 'click anywhere for sound';
      if (m.state === 'unavailable') return 'music unavailable';
      return m.current ? m.current.title : '...';
    }

    playing() {
      const s = this.game.audio.music.state;
      return s === 'playing' || s === 'starting';
    }

    onHoverStart() {}

    activate() {
      const m = this.game.audio.music;
      if (m.state === 'unavailable') return;
      if (m.state === 'blocked') return;
      m.skip();
      UI.sfx('click');
      this.game.toasts.show(pick(['skipped. the song isn\'t mad, just disappointed.', 'next track!', 'skipping... like a stone.']), { icon: '\u266a' });
    }

    update(dt) {
      super.update(dt);
      const font = NT.Fonts.small;
      this.w = font.measure(this.label()) + 24;
    }

    render(ctx, pointer, alpha = 1) {
      if (alpha <= 0) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      const lit = this.hover;
      NT.UITheme.frame(ctx, this.x, this.y, this.w, this.h, lit ? K.panelLight : 'rgba(29, 23, 36, 0.82)', { outline: K.ink });
      // equalizer bars
      const playing = this.playing();
      for (let i = 0; i < 4; i++) {
        const h = playing ? 1 + Math.round(noise1(this.time * 6 + i * 3.1, i) * 6) : 1;
        ctx.fillStyle = i % 2 ? K.gold : K.goldShade;
        ctx.fillRect(this.x + 4 + i * 3, this.y + this.h - 3 - h, 2, h);
      }
      const blocked = this.game.audio.music.state === 'blocked';
      const color = blocked ? (Math.floor(this.time * 2) % 2 ? K.gold : K.text) : lit ? K.gold : K.text;
      NT.Fonts.small.draw(ctx, this.label(), this.x + 18, this.y + 3, { color });
      ctx.restore();
    }
  }

  class VersionLabel extends UI.Widget {
    constructor(game) {
      const text = 'v' + NT.Config.version + ' ' + NT.Config.buildLabel;
      const w = NT.Fonts.small.measure(text) + 8;
      super({ x: NT.Config.width - w - 4, y: NT.Config.height - 16, w, h: 12, focusable: false });
      this.text = text;
      this.game = game;
      this.clicks = 0;
    }

    onHoverStart() {}

    activate() {
      const lines = [
        'v' + NT.Config.version + ': the 0 stands for "zero content".',
        'patch notes: added a menu. removed nothing (there was nothing).',
        'pre-alpha means we haven\'t even reached alpha. or beta. or the store.',
        'version numbers go up. content, so far, does not.',
      ];
      this.game.toasts.show(lines[this.clicks++ % lines.length]);
      UI.sfx('pop');
    }

    render(ctx, pointer, alpha = 1) {
      if (alpha <= 0) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      NT.Fonts.small.draw(ctx, this.text, this.x + this.w - 4, this.y + 3, { color: this.hover ? K.gold : K.paper, shadow: K.ink, shadowX: 0, shadowY: 1, align: 'right' });
      ctx.restore();
    }
  }

  // ---------------------------------------------------------------------------

  class MainMenuScreen extends NT.Screen {
    constructor(game) {
      super(game);
      this.modal = false;
      this.open = 1;
      this.locked = true;
      this.chrome = 0;
      const cfg = NT.Config.menu;
      const defs = [
        { id: 'play', label: 'play' },
        { id: 'settings', label: 'settings' },
        { id: 'help', label: 'help' },
        { id: 'credits', label: 'credits' },
      ];
      this.buttons = defs.map((d, i) => {
        const b = new UI.MenuButton({
          id: d.id,
          label: d.label,
          w: cfg.buttonWidth,
          h: cfg.buttonHeight,
          x: Math.round(NT.Config.width / 2 - cfg.buttonWidth / 2),
          y: cfg.buttonsTop + i * (cfg.buttonHeight + cfg.buttonGap),
          onClick: () => this.choose(d.id),
        });
        const baseHover = b.onHoverStart.bind(b);
        b.onHoverStart = () => {
          baseHover();
          this.humor.onHover(b);
        };
        return this.add(b);
      });
      this.music = this.add(new MusicWidget(game));
      this.version = this.add(new VersionLabel(game));
      this.humor = new NT.MenuHumor(game, this);
      this.fx = new NT.ParticleSystem(300);
    }

    enter() {}

    get interactive() {
      return !this.locked && this.game.screens.top === this;
    }

    /** First appearance: logo drops in, buttons pop up one by one. */
    intro(delay = 0) {
      const tw = this.game.tweens;
      const logo = this.game.logo;
      this.locked = true;
      this.buttons.forEach((b, i) => {
        b.offsetY = 150;
        tw.to(b, { offsetY: 0 }, 0.6, { delay: delay + 0.35 + i * 0.09, ease: Ease.outBack });
      });
      logo.offsetY = -150;
      tw.to(logo, { offsetY: 0 }, 1.0, { delay, ease: Ease.outBounce });
      this.chrome = 0;
      tw.to(this, { chrome: 1 }, 0.6, { delay: delay + 0.8, onComplete: () => (this.locked = false) });
    }

    /** "The main menu slides downward" (used by PLAY). */
    dropOut(onDone) {
      const tw = this.game.tweens;
      this.locked = true;
      this.keyboardMode = false;
      this.buttons.forEach((b, i) => {
        tw.kill(b);
        tw.to(b, { offsetY: 300 }, 0.55, { delay: (3 - i) * 0.06, ease: Ease.inBack });
      });
      tw.kill(this.game.logo);
      tw.to(this.game.logo, { offsetY: 420 }, 0.7, { delay: 0.18, ease: Ease.inBack, onComplete: onDone });
      tw.to(this, { chrome: 0 }, 0.25);
      this.game.logo.react('look-down', 1.2);
    }

    /** Coming back from the PLAY joke. */
    riseIn(onDone) {
      const tw = this.game.tweens;
      this.buttons.forEach((b, i) => {
        b.offsetY = 300;
        tw.to(b, { offsetY: 0 }, 0.6, { delay: i * 0.08, ease: Ease.outBack });
      });
      const logo = this.game.logo;
      logo.offsetY = -150;
      tw.to(logo, { offsetY: 0 }, 1.0, { delay: 0.1, ease: Ease.outBounce });
      tw.to(this, { chrome: 1 }, 0.5, {
        delay: 0.5,
        onComplete: () => {
          this.locked = false;
          if (onDone) onDone();
        },
      });
    }

    choose(id) {
      if (this.locked) return;
      const g = this.game;
      if (id === 'play') {
        UI.sfx('confirm');
        g.startPlay();
      } else if (id === 'settings') g.openSettings();
      else if (id === 'help') g.openHelp();
      else if (id === 'credits') g.openCredits();
    }

    update(dt) {
      super.update(dt);
      this.humor.update(dt);
      this.fx.density = 1;
      this.fx.update(dt);
    }

    pointerMove(x, y) {
      if (this.locked) {
        for (const w of this.widgets) w.setHover(false);
        return null;
      }
      const cursor = super.pointerMove(x, y);
      if (cursor) return cursor;
      if (this.game.logo.faceAt(x, y) >= 0) return 'pointer';
      return null;
    }

    pointerDown(x, y) {
      if (!this.interactive) return false;
      if (super.pointerDown(x, y)) return true;
      const face = this.game.logo.faceAt(x, y);
      if (face >= 0) {
        this.humor.onFacePoke(face);
        return true;
      }
      return false;
    }

    key(code) {
      if (!this.interactive) return false;
      if (code === 'Escape') {
        this.humor.onEscape();
        return true;
      }
      this.humor.onKey(code);
      if (!this.focused || this.buttons.indexOf(this.focused) < 0) {
        if (code === 'ArrowUp' || code === 'ArrowDown' || code === 'KeyW' || code === 'KeyS' || code === 'Tab') {
          this.keyboardMode = true;
          this.focused = this.buttons[0];
          UI.sfx('hover');
          return true;
        }
      }
      return super.key(code);
    }

    focusables() {
      return this.buttons;
    }

    render(ctx) {
      for (const b of this.buttons) b.render(ctx);
      const a = clamp(this.chrome, 0, 1);
      this.music.render(ctx, null, a);
      this.version.render(ctx, null, a);
      this.humor.render(ctx);
      this.fx.render(ctx, 0, 0, 0);
    }
  }

  NT.MainMenuScreen = MainMenuScreen;
})(window.NT);
