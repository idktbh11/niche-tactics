/*
 * ChoiceBox: a short list of things to say (or ask), in the same dark box as the dialogue, over where
 * the dialogue goes. Keyboard first: [up] / [down] (or w / s, or the move keys) to pick, [interact] /
 * [attack] / [jump] / enter to choose, [pause] / esc to back out. The mouse works too.
 *
 *   new NT.ChoiceBox(game, { options: [{ text, done }], title, onPick(index), onCancel() })
 *   key(code), pointerMove(x, y), pointerDown(x, y), update(dt), render(ctx)
 *
 * `done` options (already asked) are shown dimmer, and can still be picked.
 */
(function (NT) {
  'use strict';

  const W = NT.Config.width;
  const BOX = { x: 8, w: 624, bottom: 356 };
  const ROW = 11;

  class ChoiceBox {
    constructor(game, o) {
      this.game = game;
      this.options = o.options;
      this.title = o.title || null;
      this.onPick = o.onPick;
      this.onCancel = o.onCancel;
      this.index = Math.max(0, o.start || 0);
      this.time = 0;
      this.open = 0;
      this.closed = false;
      this.layout();
    }

    /** Each option wrapped to the box, and where everything sits. */
    layout() {
      const font = NT.Fonts.small;
      this.rows = this.options.map((op) => font.wrap(op.text, BOX.w - 52));
      const lines = this.rows.reduce((n, r) => n + r.length, 0) + (this.title ? 1 : 0);
      this.h = 14 + lines * ROW + (this.options.length - 1) * 3;
      this.y = BOX.bottom - this.h;
    }

    move(d) {
      const n = this.options.length;
      this.index = (this.index + d + n) % n;
      NT.UI.sfx('hover');
    }

    pick() {
      if (this.closed) return;
      this.closed = true;
      NT.UI.sfx('click');
      this.onPick(this.index);
    }

    cancel() {
      if (this.closed) return;
      this.closed = true;
      NT.UI.sfx('back');
      if (this.onCancel) this.onCancel();
    }

    key(code) {
      const kb = this.game.keybinds;
      if (code === 'ArrowUp' || code === 'KeyW' || kb.matches('moveLeft', code)) this.move(-1);
      else if (code === 'ArrowDown' || code === 'KeyS' || kb.matches('moveDown', code) || kb.matches('moveRight', code)) this.move(1);
      else if (code === 'Enter' || code === 'NumpadEnter' || code === 'Space' || kb.matches('interact', code) || kb.matches('attack', code) || kb.matches('jump', code)) this.pick();
      else if (code === 'Escape' || kb.matches('pause', code)) this.cancel();
      else if (/^Digit[1-9]$/.test(code)) {
        const i = +code.slice(5) - 1;
        if (i < this.options.length) {
          this.index = i;
          this.pick();
        }
      }
    }

    /** Which option is under the pointer (or -1). */
    at(x, y) {
      if (x < BOX.x || x > BOX.x + BOX.w) return -1;
      let yy = this.y + 7 + (this.title ? ROW : 0);
      for (let i = 0; i < this.rows.length; i++) {
        const h = this.rows[i].length * ROW;
        if (y >= yy - 1 && y < yy + h + 2) return i;
        yy += h + 3;
      }
      return -1;
    }

    pointerMove(x, y) {
      const i = this.at(x, y);
      if (i >= 0 && i !== this.index) {
        this.index = i;
        NT.UI.sfx('hover');
      }
    }

    pointerDown(x, y) {
      const i = this.at(x, y);
      if (i >= 0) {
        this.index = i;
        this.pick();
      }
    }

    update(dt) {
      this.time += dt;
      this.open = Math.min(1, this.open + dt / 0.15);
    }

    render(ctx) {
      const K = NT.UITheme.COLORS, font = NT.Fonts.small;
      const e = 1 - (1 - this.open) * (1 - this.open);
      const y = Math.round(this.y + (1 - e) * 20);
      NT.UITheme.frame(ctx, BOX.x, y, BOX.w, this.h, 'rgba(20, 16, 28, 0.95)', { outline: K.ink, light: '#3c3250', shade: '#0c0912' });
      let yy = y + 7;
      if (this.title) {
        font.draw(ctx, this.title, BOX.x + 12, yy, { color: K.textDim });
        yy += ROW;
      }
      this.rows.forEach((rows, i) => {
        const sel = i === this.index, op = this.options[i];
        if (sel) {
          // the picked one: a band behind it, an arrow that nudges
          ctx.fillStyle = 'rgba(255, 204, 77, 0.12)';
          ctx.fillRect(BOX.x + 6, yy - 2, BOX.w - 12, rows.length * ROW + 2);
          font.draw(ctx, '\u25b6', BOX.x + 12 + (Math.floor(this.time * 3) % 2), yy, { color: K.gold });
        }
        font.draw(ctx, (i + 1) + '.', BOX.x + 22, yy, { color: sel ? K.gold : K.textFaint });
        rows.forEach((r, j) => font.draw(ctx, r, BOX.x + 36, yy + j * ROW, { color: sel ? K.goldLight : op.done ? K.textFaint : K.text }));
        yy += rows.length * ROW + 3;
      });
      // how to get out of it
      const kb = this.game.keybinds, esc = NT.Keybinds.label(kb.get('pause')[0]);
      font.draw(ctx, '[' + esc + '] never mind', BOX.x + BOX.w - 10, y - 11, { color: K.textDim, align: 'right', shadow: K.ink, shadowX: 0, shadowY: 1 });
    }
  }

  NT.ChoiceBox = ChoiceBox;
})(window.NT);
