/*
 * MenuHumor: the menu knows it is being watched.
 *
 * Reacts to hover spam, poking the logo, frantic mouse movement, long idle
 * stretches, key mashing, reopening settings, clicking the background and
 * one very old cheat code. The logo's faces deliver most lines.
 */
(function (NT) {
  'use strict';

  const { pick, rand } = NT.Utils;
  const UI = NT.UI;

  const HOVER_LINES = {
    play: ['just click it. i dare you.', 'it\'s not going to click itself.', 'the play button is getting nervous.'],
    settings: ['the settings are flattered.', 'there\'s no "make game exist" option. we looked.'],
    help: ['help is on the way. (it isn\'t.)', 'hovering isn\'t the same as asking for help.'],
    credits: ['the credits are blushing.', 'the credits would like some personal space.'],
  };

  const POKE_LINES = ['hey!', 'boop.', 'that\'s my eye.', 'please don\'t touch the logo.', 'ow. i\'m load-bearing.', 'we\'re a title, not a button.'];
  const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'KeyB', 'KeyA'];
  const NAV_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyS', 'KeyA', 'KeyD', 'Enter', 'Space', 'Tab', 'Escape', 'NumpadEnter']);

  class MenuHumor {
    constructor(game, menu) {
      this.game = game;
      this.menu = menu;
      this.hovers = {};
      this.settingsOpens = 0;
      this.settingsLast = -999;
      this.bubble = null;
      this.lastFace = 1;
      this.wasAsleep = false;
      this.idleStage = 0;
      this.keyMash = 0;
      this.konami = [];
      this.bgClicks = 0;
      this.trail = [];
      this.escapes = 0;
      this.pokes = 0;
    }

    /** A logo face says something (bubble hangs below the face). */
    faceSay(text, face = null, duration = 2.8) {
      const i = face === null ? (this.lastFace = 1 - this.lastFace) : face;
      const c = this.game.logo.faceCenter(i);
      const pitch = i === 0 ? 620 : 760;
      this.bubble = new NT.SpeechBubble({ x: c.x, y: c.y + 16, headroom: 0 }, text, duration, {
        below: true,
        maxWidth: 120,
        onChar: (ch) => {
          if (ch !== ' ' && Math.random() < 0.6) UI.sfx('blip', { pitch: pitch + Math.random() * 80 });
        },
      });
    }

    onHover(button) {
      const now = this.game.time;
      const list = (this.hovers[button.id] = (this.hovers[button.id] || []).filter((t) => now - t < 8));
      list.push(now);
      const lines = HOVER_LINES[button.id] || ['...'];
      if (list.length === 5) {
        button.shake = 0.35;
        this.game.logo.react('annoyed', 1.6);
        this.faceSay(lines[0]);
      } else if (list.length === 9) {
        button.blush = 1.6;
        this.faceSay(lines[1 % lines.length]);
      } else if (list.length === 14) {
        button.shake = 0.6;
        this.game.logo.react('surprised', 1.2);
        this.faceSay(lines[2 % lines.length] || 'ok, we get it. you like hovering.');
        list.length = 0;
      }
    }

    onFacePoke(i) {
      this.pokes++;
      this.game.logo.poke(i);
      UI.sfx('boop');
      this.faceSay(this.pokes > 6 && this.pokes % 3 === 0 ? 'you\'ve poked us ' + this.pokes + ' times. we\'re keeping count.' : pick(POKE_LINES), i, 2);
      this.game.camera.shake(0.12);
    }

    /** Returns the settings panel title (it gets more exasperated). */
    settingsTitle() {
      const now = this.game.time;
      if (now - this.settingsLast > 40) this.settingsOpens = 0;
      this.settingsLast = now;
      this.settingsOpens++;
      const n = this.settingsOpens;
      if (n === 5) this.game.toasts.show('the settings menu is starting to feel used.');
      if (n >= 9) return 'settings (please)';
      if (n >= 7) return 'settings (we need to talk)';
      if (n >= 5) return 'settings (AGAIN?)';
      if (n >= 3) return 'settings (again)';
      return 'settings';
    }

    onEscape() {
      this.escapes++;
      const lines = [
        'you\'re already at the main menu. this is as far back as it goes.',
        'there is no further back.',
        'escape is not an option. (well, it is a key.)',
      ];
      this.game.toasts.show(lines[Math.min(this.escapes - 1, lines.length - 1)]);
      UI.sfx('back');
    }

    onKey(code) {
      this.konami.push(code);
      if (this.konami.length > KONAMI.length) this.konami.shift();
      if (this.konami.join() === KONAMI.join()) {
        this.konami.length = 0;
        this.celebrate();
        this.game.toasts.show('cheat activated: +30 lives. (lives not included.)', { icon: '\u2665' });
        return;
      }
      if (!NAV_KEYS.has(code)) {
        this.keyMash++;
        if (this.keyMash === 12) this.game.toasts.show('mashing keys won\'t make the game exist faster. we checked.');
        if (this.keyMash === 30) {
          this.faceSay('are you... typing a novel?');
          this.keyMash = 13;
        }
      }
    }

    onBackgroundClick(x, y, hitSomething) {
      if (hitSomething) return;
      this.bgClicks++;
      const scene = this.game.scene;
      for (let i = 0; i < 6; i++) {
        scene.particles.spawn({ x, y, vx: rand(-30, 30), vy: rand(-40, -5), ay: 90, life: 0.45, color: pick(['#f4ecd8', '#ffcc4d']), force: true, layer: 1 });
      }
      UI.sfx('pop');
      if (this.bgClicks === 10) this.faceSay('the background is not a button. (we tried.)');
      if (this.bgClicks === 25) this.faceSay('...it\'s still not a button.');
    }

    celebrate() {
      UI.sfx('sparkle');
      this.game.logo.react('happy', 2.5);
      const colors = ['#ffcc4d', '#e2574c', '#7ad070', '#5fa8ff', '#c66b86', '#f4ecd8'];
      for (let i = 0; i < 90; i++) {
        this.menu.fx.spawn({
          x: rand(0, NT.Config.width), y: rand(-40, -4), vx: rand(-20, 20), vy: rand(30, 90), ay: 30, drag: 0.4,
          life: rand(2.5, 4), w: 2, h: rand(1, 3) | 0, color: pick(colors), wobble: 3, wobbleSpeed: rand(3, 8), force: true,
        });
      }
    }

    update(dt) {
      if (this.bubble) {
        this.bubble.update(dt);
        if (this.bubble.done) this.bubble = null;
      }
      const input = this.game.input;
      if (!this.menu.interactive) {
        this.trail.length = 0;
        return;
      }
      const idle = input.secondsSinceActivity();
      const asleep = idle > NT.Config.menu.idleSleepSeconds;
      if (asleep) this.wasAsleep = true;
      if (idle > 95 && this.idleStage < 1) {
        this.idleStage = 1;
        this.game.toasts.show('still there? the menu is still here. it\'s not going anywhere.', { duration: 4 });
      }
      if (idle > 160 && this.idleStage < 2) {
        this.idleStage = 2;
        this.faceSay('...zzz... five more menus...', 0, 4);
      }
      if (idle < 0.5 && this.wasAsleep) {
        this.wasAsleep = false;
        this.idleStage = 0;
        this.game.logo.react('surprised', 0.9);
        this.faceSay(pick(['oh! you\'re back.', 'we weren\'t sleeping.', 'act natural.']));
      }
      // frantic mouse = dizzy logo
      const now = this.game.time;
      this.trail.push([now, input.pointer.distance]);
      while (this.trail.length && now - this.trail[0][0] > 1.2) this.trail.shift();
      const moved = this.trail.length ? input.pointer.distance - this.trail[0][1] : 0;
      if (moved > 1700 && this.game.logo.dizzy <= 0 && this.menu.interactive) {
        this.game.logo.dizzy = 2.6;
        this.trail.length = 0;
        UI.sfx('dizzy');
        this.faceSay(pick(['w-whoa... slow down...', 'the room is spinning.', 'is this what playing feels like?']));
      }
    }

    render(ctx) {
      if (this.bubble && this.menu.interactive) {
        this.bubble.render(ctx, 0, 0, { x: 0, y: 0, w: NT.Config.width, h: NT.Config.height });
      }
    }
  }

  NT.MenuHumor = MenuHumor;
})(window.NT);
