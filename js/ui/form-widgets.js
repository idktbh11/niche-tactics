/*
 * Widgets for forms (character creation, save management):
 * ChoiceButton, Swatch, TextField and DangerButton. Same conventions as
 * js/ui/widgets.js; they register themselves on NT.UI.
 */
(function (NT) {
  'use strict';

  const UI = NT.UI;
  const T = NT.UITheme;
  const K = T.COLORS;

  /** Big option button that stays lit while selected (male / female). */
  class ChoiceButton extends UI.Widget {
    constructor(opts) {
      super(Object.assign({ w: 118, h: 24 }, opts));
      this.label = opts.label;
      this.selected = false;
      this.flash = 0;
    }

    activate() {
      this.flash = 0.12;
      super.activate();
    }

    update(dt) {
      super.update(dt);
      this.flash = Math.max(0, this.flash - dt);
    }

    render(ctx) {
      const lit = this.selected || this.hover || this.focus;
      const faceY = T.button(ctx, this.x, this.y, this.w, this.h, { hover: lit, press: this.press, flash: this.flash > 0 });
      NT.Fonts.large.draw(ctx, this.label, this.x + this.w / 2, faceY + 3, { color: K.ink, align: 'center' });
      if (this.selected) {
        // check-mark badge
        const bx = this.x + this.w - 8, by = faceY - 5;
        T.frame(ctx, bx, by, 12, 11, K.good);
        ctx.fillStyle = K.ink;
        ctx.fillRect(bx + 3, by + 5, 1, 2);
        ctx.fillRect(bx + 4, by + 6, 1, 2);
        ctx.fillRect(bx + 5, by + 5, 1, 2);
        ctx.fillRect(bx + 6, by + 4, 1, 2);
        ctx.fillRect(bx + 7, by + 3, 1, 2);
      }
      if ((this.hover || this.focus) && !this.selected) {
        const bob = Math.round(Math.sin(this.time * 9) * 1.5);
        NT.Fonts.small.draw(ctx, '\u25b6', this.x - 9 + bob, faceY + 8, { color: K.gold, outline: K.ink });
      }
    }
  }

  /** Color swatch (hair colors). */
  class Swatch extends UI.Widget {
    constructor(opts) {
      super(Object.assign({ w: 22, h: 16 }, opts));
      this.color = opts.color;
      this.label = opts.label || '';
      this.selected = false;
    }

    onHoverStart() {
      UI.sfx('hover', { pitch: 1.25 });
    }

    render(ctx) {
      const lit = this.hover || this.focus;
      const lift = lit ? 1 : 0;
      const x = this.x, y = this.y - lift;
      ctx.fillStyle = 'rgba(14, 9, 18, 0.45)';
      ctx.fillRect(x + 1, this.y + this.h + 1, this.w - 1, 2);
      T.frame(ctx, x, y, this.w, this.h, this.color, { light: NT.Color.shade(this.color, 0.16), shade: NT.Color.shade(this.color, -0.16) });
      if (this.selected || lit) {
        ctx.fillStyle = this.selected ? K.gold : K.paper;
        ctx.fillRect(x - 2, y - 2, this.w + 4, 1);
        ctx.fillRect(x - 2, y + this.h + 1, this.w + 4, 1);
        ctx.fillRect(x - 2, y - 2, 1, this.h + 4);
        ctx.fillRect(x + this.w + 1, y - 2, 1, this.h + 4);
      }
      if (this.selected) {
        const bob = Math.round(Math.sin(this.time * 7) * 1);
        ctx.fillStyle = K.gold;
        ctx.fillRect(x + this.w / 2 - 2, y - 6 + bob, 5, 1);
        ctx.fillRect(x + this.w / 2 - 1, y - 5 + bob, 3, 1);
        ctx.fillRect(x + this.w / 2, y - 4 + bob, 1, 1);
      }
    }
  }

  /** Single-line pixel text field. Characters arrive via insert() (typing/paste). */
  class TextField extends UI.Widget {
    constructor(opts) {
      super(Object.assign({ w: 240, h: 26 }, opts));
      this.value = '';
      this.maxLength = opts.maxLength || 14;
      this.placeholder = opts.placeholder || '';
      this.allow = opts.allow || (() => true);
      this.onSubmit = opts.onSubmit || null;
      this.onChange = opts.onChange || null;
      this.shake = 0;
    }

    onHoverStart() {}

    insert(text) {
      let changed = false;
      for (const ch of String(text)) {
        if (this.value.length >= this.maxLength) {
          this.bump();
          break;
        }
        if (!this.allow(ch)) continue;
        if (ch === ' ' && (this.value === '' || this.value.endsWith(' '))) continue;
        this.value += ch;
        changed = true;
      }
      if (changed) {
        UI.sfx('blip', { pitch: 480 + Math.random() * 220 });
        if (this.onChange) this.onChange(this.value);
      }
    }

    backspace() {
      if (!this.value) return;
      this.value = this.value.slice(0, -1);
      UI.sfx('blip', { pitch: 300 });
      if (this.onChange) this.onChange(this.value);
    }

    set(value) {
      this.value = String(value).slice(0, this.maxLength);
      if (this.onChange) this.onChange(this.value);
    }

    bump() {
      this.shake = 0.3;
    }

    activate() {
      if (this.onSubmit) this.onSubmit();
    }

    update(dt) {
      super.update(dt);
      this.shake = Math.max(0, this.shake - dt);
    }

    render(ctx) {
      const jitter = this.shake > 0 ? Math.round(Math.sin(this.time * 80) * 2) : 0;
      const x = this.x + jitter, y = this.y;
      T.frame(ctx, x, y, this.w, this.h, K.panelDark, { outline: this.focus ? K.gold : K.ink });
      ctx.fillStyle = '#120e18';
      ctx.fillRect(x + 2, y + 2, this.w - 4, 1);
      const font = NT.Fonts.large;
      if (this.value) font.draw(ctx, this.value, x + 8, y + 4, { color: K.paper });
      else NT.Fonts.small.draw(ctx, this.placeholder, x + 10, y + 10, { color: K.textFaint });
      if (Math.floor(this.time * 2.4) % 2 === 0) {
        const cx = x + 8 + (this.value ? font.measure(this.value) + 3 : 0);
        ctx.fillStyle = K.gold;
        ctx.fillRect(cx, y + 5, 2, 16);
      }
    }
  }

  /** SmallButton that glows red - for destructive actions. */
  class DangerButton extends UI.SmallButton {
    render(ctx) {
      if (!this.visible) return;
      const lit = (this.hover || this.focus) && this.enabled;
      const down = this.press ? 1 : 0;
      const y = this.y + down;
      ctx.fillStyle = 'rgba(10, 6, 14, 0.4)';
      ctx.fillRect(this.x + 1, this.y + this.h + 1, this.w - 1, 1);
      T.frame(ctx, this.x, y, this.w, this.h - down, lit ? K.danger : '#d8b0a8', {
        light: lit ? '#ff8a7a' : '#f0d0c8',
        shade: lit ? '#a8352e' : '#b8908a',
      });
      NT.Fonts.small.draw(ctx, this.label, this.x + this.w / 2, y + 4, { color: lit ? K.paperLight : K.ink, align: 'center' });
    }
  }

  Object.assign(UI, { ChoiceButton, Swatch, TextField, DangerButton });
})(window.NT);
