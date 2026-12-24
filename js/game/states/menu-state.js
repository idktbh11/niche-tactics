/*
 * MenuState: the living background, the logo and the UI screens.
 * Pointer input goes to the top screen first; clicks the main menu doesn't
 * use fall through to the background scene (NPCs, the elk, etc.).
 *
 * It also listens to what's typed on the menu itself: "ost" gets you into
 * the record room (js/game/states/ost-state.js). Nothing says so.
 */
(function (NT) {
  'use strict';

  const WORD = 'ost', PAUSE = 2; // (the seconds you can take between one letter and the next)

  class MenuState {
    constructor(game) {
      this.game = game;
      this.typed = '';
      this.typedAt = 0;
    }

    enter(params) {
      const g = this.game;
      this.typed = '';
      g.camera.y = 0;
      g.camera.zoom = 1;
      if (params.intro) {
        g.fade = 1;
        g.tweens.to(g, { fade: 0 }, 1.1, { ease: NT.Utils.Ease.inOutQuad });
        g.menu.intro(0.45);
      } else if (params.returning) {
        g.menu.riseIn();
      }
    }

    update(dt) {
      const g = this.game;
      g.scene.update(dt);
      g.logo.update(dt, g.input.pointer, g.input.secondsSinceActivity());
    }

    renderWorld(ctx) {
      this.game.renderWorld(ctx);
    }

    renderUI(ctx) {
      this.game.screens.render(ctx);
    }

    pointerMove(x, y) {
      const g = this.game;
      const top = g.screens.top;
      let cursor = top ? top.pointerMove(x, y) : null;
      if (top === g.menu) {
        g.scene.pointerMove(x, y);
        if (!cursor && g.menu.interactive && g.scene.hotspotAt(x, y)) cursor = 'pointer';
      }
      g.cursor.set(cursor || 'arrow');
    }

    pointerDown(x, y) {
      const g = this.game;
      const top = g.screens.top;
      if (top && top.pointerDown(x, y)) return;
      if (top === g.menu && g.menu.interactive) {
        const hit = g.scene.click(x, y);
        g.menu.humor.onBackgroundClick(x, y, hit);
      }
    }

    pointerUp(x, y) {
      for (const s of this.game.screens.list.slice().reverse()) if (s.pointerUp(x, y)) return;
    }

    key(code) {
      const top = this.game.screens.top;
      if (code === 'KeyS' && top === this.game.menu && this.soFar().endsWith('o')) return; // (the s of the word, not down a button)
      if (top) top.key(code);
    }

    /** What's been typed on the menu lately. */
    soFar() {
      return this.game.time - this.typedAt < PAUSE ? this.typed : '';
    }

    text(chars) {
      const g = this.game;
      if (!g.menu.interactive) {
        this.typed = '';
        return;
      }
      this.typed = (this.soFar() + chars.toLowerCase()).slice(-WORD.length);
      this.typedAt = g.time;
      if (this.typed === WORD) g.openRecordRoom();
    }

    wheel(d) {
      const top = this.game.screens.top;
      if (top) top.wheel(d);
    }
  }

  NT.MenuState = MenuState;
})(window.NT);
