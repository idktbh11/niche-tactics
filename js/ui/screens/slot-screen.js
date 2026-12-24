/*
 * Save slots: a 2x5 grid of cards. Empty cards create a character, filled
 * cards load one (which, for now, means visiting gary), and the little x
 * deletes a save after confirming.
 */
(function (NT) {
  'use strict';

  const UI = NT.UI;
  const T = NT.UITheme;
  const K = T.COLORS;
  const CARD_W = 212;
  const CARD_H = 38;

  const hairLabel = (slot) => {
    const c = NT.HAIR_COLORS.find((h) => h.hex === slot.hairColor);
    return (c ? c.label : 'some') + ' hair';
  };

  class SlotCard extends UI.Widget {
    constructor(opts) {
      super(Object.assign({ w: CARD_W, h: CARD_H }, opts));
      this.index = opts.index;
      this.onDelete = opts.onDelete;
      this.slot = null;
      this.portrait = null;
    }

    get deleteRect() {
      return { x: this.x + this.w - 15, y: this.y + 3, w: 12, h: 12 };
    }

    overDelete(px, py) {
      const r = this.deleteRect;
      return !!this.slot && px >= r.x && py >= r.y && px < r.x + r.w && py < r.y + r.h;
    }

    pointerUp(px, py) {
      const was = this.press;
      this.press = false;
      if (!was || !this.contains(px, py)) return;
      if (this.overDelete(px, py)) {
        UI.sfx('click');
        this.onDelete(this.slot);
      } else {
        this.activate();
      }
    }

    key(code) {
      if (this.slot && (code === 'Delete' || code === 'Backspace')) {
        this.onDelete(this.slot);
        return true;
      }
      return false;
    }

    activate() {
      UI.sfx(this.slot ? 'confirm' : 'click');
      super.activate();
    }

    render(ctx, pointer) {
      const lit = this.hover || this.focus;
      const x = this.x, y = this.y - (lit ? 1 : 0);
      const small = NT.Fonts.small;
      if (!this.slot) {
        ctx.fillStyle = lit ? K.gold : K.panelEdge;
        for (let i = 0; i < this.w; i += 6) {
          ctx.fillRect(x + i, y, 3, 1);
          ctx.fillRect(x + i, y + this.h - 1, 3, 1);
        }
        for (let i = 0; i < this.h; i += 6) {
          ctx.fillRect(x, y + i, 1, 3);
          ctx.fillRect(x + this.w - 1, y + i, 1, 3);
        }
        if (lit) {
          ctx.fillStyle = 'rgba(255, 204, 77, 0.08)';
          ctx.fillRect(x + 1, y + 1, this.w - 2, this.h - 2);
        }
        small.draw(ctx, '+ new slot', x + this.w / 2, y + 15, { color: lit ? K.gold : K.textDim, align: 'center' });
        small.draw(ctx, '#' + (this.index + 1), x + 5, y + 4, { color: K.textFaint });
        return;
      }
      T.frame(ctx, x, y, this.w, this.h, lit ? K.panelEdge : K.panelLight, { outline: lit ? K.gold : K.ink, light: '#5a4c6c', shade: K.panelDark });
      T.frame(ctx, x + 2, y + 2, 34, 34, '#231c2c');
      if (this.portrait) ctx.drawImage(this.portrait, 1, 1, 32, 32, x + 3, y + 3, 32, 32);
      NT.Fonts.large.draw(ctx, this.slot.name, x + 42, y + 2, { color: lit ? K.gold : K.paper });
      const cls = NT.Classes.get(this.slot.classId);
      if (cls) {
        small.draw(ctx, cls.name, x + 42, y + 25, { color: cls.light });
        small.draw(ctx, '\u2022 ' + this.slot.gender, x + 46 + small.measure(cls.name), y + 25, { color: K.textDim });
      } else {
        const sub = this.slot.gender === 'female' ? 'female \u2022 ' + hairLabel(this.slot) : 'male \u2022 no hair';
        small.draw(ctx, sub, x + 42, y + 25, { color: K.textDim });
        small.draw(ctx, '\u2022 no class', x + 46 + small.measure(sub), y + 25, { color: K.textFaint });
      }
      small.draw(ctx, '#' + (this.index + 1), x + this.w - 5, y + 25, { color: K.textFaint, align: 'right' });
      const hot = pointer && this.overDelete(pointer.x, pointer.y);
      const r = this.deleteRect;
      T.frame(ctx, r.x, r.y, r.w, r.h, hot ? K.danger : K.panelDark);
      small.draw(ctx, '\u00d7', r.x + 6, r.y + 2, { color: hot ? K.paperLight : K.textDim, align: 'center' });
    }
  }

  class SlotScreen extends NT.PanelScreen {
    constructor(game, { onBack, onPick, onNew }) {
      super(game, { w: 456, h: 280, title: 'save slots' });
      this.onBack = onBack;
      this.onPick = onPick;
      this.onNew = onNew;
      this.portraits = new Map();
      this.cards = [];
      for (let i = 0; i < game.saves.max; i++) {
        this.cards.push(this.add(new SlotCard({ index: i, onClick: () => this.choose(i), onDelete: (s) => this.askDelete(s) })));
      }
      this.backButton = this.add(new UI.SmallButton({ label: 'back', onClick: () => this.back() }));
      this.backButton.sound = 'back';
      this.refresh();
    }

    refresh() {
      for (const card of this.cards) {
        card.slot = this.game.saves.at(card.index);
        card.portrait = card.slot ? this.portrait(card.slot) : null;
      }
    }

    portrait(slot) {
      let p = this.portraits.get(slot.id);
      if (!p) {
        p = new NT.HeroSprite(slot).portrait();
        this.portraits.set(slot.id, p);
      }
      return p;
    }

    choose(index) {
      if (!this.interactive) return;
      const slot = this.game.saves.at(index);
      if (slot) this.onPick(slot);
      else this.onNew(index);
    }

    askDelete(slot) {
      if (!this.interactive) return;
      this.game.screens.push(new NT.ConfirmScreen(this.game, {
        title: 'delete save?',
        message: 'delete "' + slot.name + '"? they never even got to play.',
        confirmLabel: 'delete',
        cancelLabel: 'keep',
        danger: true,
        onConfirm: () => {
          this.game.saves.remove(slot.id);
          this.portraits.delete(slot.id);
          this.refresh();
          UI.sfx('poof');
          this.game.toasts.show(slot.name + ' was deleted. gone. reduced to atoms.');
        },
      }));
    }

    back() {
      if (this.closing) return;
      UI.sfx('close');
      this.onBack();
    }

    layout() {
      super.layout();
      const x0 = this.px + 14, y0 = this.py + 24;
      this.cards.forEach((card, i) => {
        card.x = x0 + (i % 2) * (CARD_W + 4);
        card.y = y0 + Math.floor(i / 2) * (CARD_H + 4);
      });
      this.backButton.x = this.px + 18;
      this.backButton.y = this.py + this.ph - 27;
    }

    renderContent(ctx) {
      const saves = this.game.saves;
      const font = NT.Fonts.small;
      T.divider(ctx, this.px + 14, this.py + this.ph - 34, this.pw - 28);
      let note = 'pick a save to load, or an empty slot to start fresh.';
      if (saves.full) note = 'all ' + saves.max + ' slots used. delete someone. that\'s how saves work.';
      else if (saves.count === 0) note = 'no saves yet. pick a slot and make somebody.';
      font.draw(ctx, note, this.px + this.pw / 2 + 14, this.py + this.ph - 23, { color: K.textFaint, align: 'center' });
      font.draw(ctx, saves.count + '/' + saves.max, this.px + this.pw - 18, this.py + this.ph - 23, { color: K.gold, align: 'right' });
    }
  }

  NT.SlotScreen = SlotScreen;
})(window.NT);
