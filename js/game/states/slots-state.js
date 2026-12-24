/*
 * SlotsState: what PLAY leads to. The menu slides away, the save slots slide
 * in over the living background, and from there you either load a save or
 * create a character. A new character (or a save without a class) fades to
 * black and goes to class select; either way you end up in the game.
 */
(function (NT) {
  'use strict';

  const { Ease } = NT.Utils;

  class SlotsState {
    constructor(game) {
      this.game = game;
    }

    enter(params) {
      const g = this.game;
      this.leaving = false;
      this.slotScreen = null;
      this.creator = null;
      g.cursor.set('arrow');
      if (params.fromMenu) g.menu.dropOut();
      this.after(params.fromMenu ? 0.45 : 0, () => this.openSlots());
    }

    after(seconds, fn) {
      this.game.scripts.start(function* () {
        yield seconds;
        fn();
      }());
    }

    openSlots() {
      if (this.leaving) return;
      this.slotScreen = this.game.screens.push(new NT.SlotScreen(this.game, {
        onBack: () => this.backToMenu(),
        onPick: (slot) => this.play(slot),
        onNew: (index) => this.openCreator(index),
      }));
    }

    openCreator(index) {
      const g = this.game;
      this.slotScreen.close();
      this.after(0.15, () => {
        this.creator = g.screens.push(new NT.CreatorScreen(g, {
          slotNumber: index + 1,
          onCancel: () => {
            this.creator.close();
            this.creator = null;
            this.after(0.15, () => this.openSlots());
          },
          onCreate: (data) => this.create(index, data),
        }));
      });
    }

    create(index, data) {
      const g = this.game;
      const slot = g.saves.create(data, index);
      if (!slot) {
        g.toasts.show('that slot got taken somehow. try another one.');
        return;
      }
      this.chooseClass(slot);
    }

    /** Load a save: into the game (after picking a class, if it doesn't have one yet). */
    play(slot) {
      if (this.leaving) return;
      const g = this.game;
      g.saves.touch(slot.id);
      if (!slot.classId) {
        this.chooseClass(slot);
        return;
      }
      this.leaving = true;
      this.closeScreens();
      g.audio.music.stop(1.0);
      g.tweens.to(g, { fade: 1 }, 0.9, {
        delay: 0.15,
        ease: Ease.inOutQuad,
        // past koa, the story's out where your class landed (NT.Hero.biome: js/game/states/desert-state.js,
        // frost-state.js, forest-state.js or arcane-state.js picks up where it was); up the great desert wall, it's on top of it
        // (js/game/states/walltop-state.js), or in its roof (js/game/states/roof-state.js); in the frostlands' cave, it's in
        // there (js/game/states/cave-state.js); over the forest's gate, it's in the elven kingdom (js/game/states/kingdom-state.js),
        // and out over that one's back gate, in the woods behind it (js/game/states/backwoods-state.js)
        onComplete: () => {
          const st = (slot.progress && slot.progress.story) || {};
          g.states.change(st.roof ? 'roof' : st.walltop ? 'walltop' : st.inCave ? 'cave' : st.escaped ? 'backwoods' : st.kingdom ? 'kingdom' : st.koa ? NT.Hero.biome(slot.classId) : 'play', { slot });
        },
      });
    }

    /** A smooth fade to black (music too), then class select. */
    chooseClass(slot) {
      if (this.leaving) return;
      this.leaving = true;
      const g = this.game;
      this.closeScreens();
      g.audio.music.stop(1.2);
      g.tweens.to(g, { fade: 1 }, 1.0, {
        delay: 0.2,
        ease: Ease.inOutQuad,
        onComplete: () => g.states.change('classes', { slot }),
      });
    }

    backToMenu() {
      if (this.leaving) return;
      this.leaving = true;
      this.closeScreens();
      this.after(0.2, () => this.game.states.change('menu', { returning: true }));
    }

    closeScreens() {
      for (const s of this.game.screens.list) if (s !== this.game.menu) s.close();
    }

    update(dt) {
      const g = this.game;
      g.scene.update(dt);
      g.logo.update(dt, null, 0);
    }

    renderWorld(ctx) {
      this.game.renderWorld(ctx);
    }

    renderUI(ctx) {
      this.game.screens.render(ctx);
    }

    // --- input goes to the topmost slot/creator screen --------------------------------

    top() {
      const t = this.game.screens.top;
      return t && t !== this.game.menu ? t : null;
    }

    pointerMove(x, y) {
      const t = this.top();
      this.game.cursor.set((t && t.pointerMove(x, y)) || 'arrow');
    }

    pointerDown(x, y) {
      const t = this.top();
      if (t) t.pointerDown(x, y);
    }

    pointerUp(x, y) {
      for (const s of this.game.screens.list.slice().reverse()) if (s.pointerUp(x, y)) return;
    }

    key(code) {
      const t = this.top();
      if (t) t.key(code);
    }

    wheel(d) {
      const t = this.top();
      if (t) t.wheel(d);
    }

    text(chars) {
      const t = this.top();
      if (t && t.text) t.text(chars);
    }
  }

  NT.SlotsState = SlotsState;
})(window.NT);
