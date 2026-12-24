/*
 * The panel next to a clicked class card: what the class does, the stat it
 * beats everyone at, and the CHOOSE button. Doesn't dim the screen, so the
 * card stays lit up beside it.
 */
(function (NT) {
  'use strict';

  const UI = NT.UI;
  const T = NT.UITheme;
  const K = T.COLORS;
  const { clamp } = NT.Utils;
  const W = 300;

  /** Fits the description (longer ones get a taller panel, up to a point). */
  function panelHeight(def) {
    const [lead = '', ...more] = def.description;
    let h = 26 + NT.Fonts.large.wrap(lead, W - 40).length * 20 + 14;
    for (const line of more) h += NT.Fonts.small.wrap(line, W - 52).length * 11 + 3;
    return clamp(h + 80, 160, 300);
  }

  /** Title plate in the class's color. */
  function plate(ctx, text, cx, y, color) {
    const font = NT.Fonts.large;
    const w = font.measure(text) + 24;
    const x = Math.round(cx - w / 2);
    T.box(ctx, x, y, w, 24, K.ink);
    T.box(ctx, x + 1, y + 1, w - 2, 22, color);
    ctx.fillStyle = NT.Color.shade(color, 0.16);
    ctx.fillRect(x + 2, y + 1, w - 4, 1);
    ctx.fillStyle = NT.Color.shade(color, -0.18);
    ctx.fillRect(x + 2, y + 21, w - 4, 1);
    font.draw(ctx, text, cx, y + 3, { color: K.paperLight, shadow: K.ink, shadowX: 0, shadowY: 1, align: 'center' });
  }

  /** One line in several colors: parts = [[text, color], ...]. */
  function drawParts(ctx, font, parts, x, y) {
    for (const [text, color] of parts) {
      font.draw(ctx, text, x, y, { color });
      x += font.measureLine(text) + font.spacing;
    }
  }

  class ClassInfoScreen extends NT.PanelScreen {
    /** centerY: the panel lines up with the card it describes. */
    constructor(game, { def, centerY = 198, onChoose, onBack }) {
      super(game, { w: W, h: panelHeight(def) });
      this.def = def;
      this.centerY = centerY;
      this.onChoose = onChoose;
      this.onBack = onBack;
      this.chooseButton = this.add(new UI.MenuButton({ label: 'choose', w: 124, h: 24, onClick: () => this.choose() }));
      this.backButton = this.add(new UI.SmallButton({ label: 'back', onClick: () => this.back() }));
      this.backButton.sound = 'back';
      this.focused = this.chooseButton;
    }

    get px() {
      return Math.round(316 + (1 - this.open) * 40);
    }

    get py() {
      return Math.round(this.centerY - this.ph / 2);
    }

    enter() {
      NT.Screen.prototype.enter.call(this); // no whoosh: the card already went "bwap"
    }

    choose() {
      if (!this.interactive) return;
      UI.sfx('confirm');
      this.onChoose(this.def);
    }

    back() {
      if (this.closing) return;
      super.back();
      this.onBack();
    }

    layout() {
      super.layout();
      this.chooseButton.x = Math.round(this.px + this.pw / 2 - this.chooseButton.w / 2);
      this.chooseButton.y = this.py + this.ph - 44;
      this.backButton.x = this.px + 14;
      this.backButton.y = this.chooseButton.y + 5;
    }

    renderContent(ctx) {
      const x = this.px, y = this.py, def = this.def;
      const small = NT.Fonts.small;
      plate(ctx, def.name, x + this.pw / 2, y - 11, def.color);
      const [lead = '', ...more] = def.description;
      let ty = y + 26;
      ty += NT.Fonts.large.drawWrapped(ctx, lead, x + 20, ty, this.pw - 40, { color: K.paper });
      T.divider(ctx, x + 18, ty + 2, this.pw - 36);
      ty += 14;
      for (const line of more) {
        small.draw(ctx, '\u2022', x + 22, ty, { color: def.light });
        ty += small.drawWrapped(ctx, line, x + 30, ty, this.pw - 52, { color: K.text, lineHeight: 11 }) + 3;
      }
      drawParts(ctx, small, [['\u2191 ', def.light], ['more ', K.text], [def.strongest, def.light], [' than all other classes.', K.text]], x + 20, ty + 6);
      T.divider(ctx, x + 14, y + this.ph - 54, this.pw - 28);
    }

    render(ctx) {
      if (this.open < 0.03) return;
      ctx.save();
      ctx.globalAlpha = clamp(this.open * 1.6, 0, 1);
      T.panel(ctx, this.px, this.py, this.pw, this.ph, '');
      this.renderContent(ctx);
      for (const w of this.widgets) if (w.visible) w.render(ctx, this.game.input.pointer);
      ctx.restore();
    }
  }

  NT.ClassInfoScreen = ClassInfoScreen;
})(window.NT);
