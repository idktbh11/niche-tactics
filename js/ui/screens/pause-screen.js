/*
 * The pause menu: resume, inventory, skill tree, settings, admin, quit to menu.
 */
(function (NT) {
  'use strict';

  const UI = NT.UI;
  const K = NT.UITheme.COLORS;

  class PauseScreen extends NT.PanelScreen {
    constructor(game, play) {
      super(game, { w: 220, h: 230, title: 'paused' });
      this.play = play;
      const defs = [
        ['resume', () => this.back()],
        ['inventory', () => this.swap(() => play.openInventory())],
        ['skill tree', () => this.swap(() => play.openSkills())],
        ['settings', () => game.screens.push(new NT.SettingsScreen(game))],
        ['admin', () => this.swap(() => play.openAdmin())],
        ['quit to menu', () => this.askQuit()],
      ];
      this.buttons = defs.map(([label, fn]) => this.add(new UI.MenuButton({
        label, w: 152, h: 22,
        onClick: () => {
          UI.sfx('click');
          fn();
        },
      })));
      this.focused = this.buttons[0];
    }

    swap(open) {
      this.close();
      open();
    }

    askQuit() {
      this.game.screens.push(new NT.ConfirmScreen(this.game, {
        title: 'quit to menu?',
        message: 'your progress is saved. the dummy will wait for you. it has nowhere to be.',
        confirmLabel: 'quit',
        cancelLabel: 'stay',
        onConfirm: () => this.play.quitToMenu(),
      }));
    }

    layout() {
      super.layout();
      this.buttons.forEach((b, i) => {
        b.x = Math.round(this.px + this.pw / 2 - b.w / 2);
        b.y = this.py + 22 + i * 30;
      });
    }

    renderContent(ctx) {
      NT.Fonts.small.draw(ctx, 'progress saves automatically.', this.px + this.pw / 2, this.py + this.ph - 18, { color: K.textFaint, align: 'center' });
    }
  }

  NT.PauseScreen = PauseScreen;
})(window.NT);
