/*
 * UI widgets drawn on the low-resolution UI layer.
 *
 * Every widget supports mouse and keyboard: screens move focus with the
 * arrow keys and forward left/right to the focused widget (sliders, toggles,
 * selectors, tabs). Positions are absolute internal pixels, set by the
 * owning screen's layout() each frame (so panels can animate).
 */
(function (NT) {
  'use strict';

  const { clamp, approach } = NT.Utils;
  const T = NT.UITheme;
  const K = T.COLORS;

  const sfx = (name, opts) => {
    if (NT.game && NT.game.audio) NT.game.audio.play(name, opts);
  };

  class Widget {
    constructor(opts = {}) {
      this.x = opts.x || 0;
      this.y = opts.y || 0;
      this.w = opts.w || 10;
      this.h = opts.h || 10;
      this.id = opts.id || null;
      this.visible = opts.visible !== false;
      this.enabled = opts.enabled !== false;
      this.focusable = opts.focusable !== false;
      this.onClick = opts.onClick || null;
      this.hover = false;
      this.press = false;
      this.focus = false;
      this.time = 0;
    }

    contains(px, py) {
      return this.visible && px >= this.x && py >= this.y && px < this.x + this.w && py < this.y + this.h;
    }

    pointerDown() {
      if (!this.enabled) return false;
      this.press = true;
      return true;
    }

    pointerMove() {}

    pointerUp(px, py) {
      const was = this.press;
      this.press = false;
      if (was && this.contains(px, py)) this.activate();
    }

    activate() {
      if (this.enabled && this.onClick) this.onClick(this);
    }

    /** Handle a navigation key while focused. Return true if consumed. */
    key() {
      return false;
    }

    setHover(on) {
      if (on && !this.hover && this.enabled) this.onHoverStart();
      this.hover = on;
    }

    onHoverStart() {
      sfx('hover');
    }

    update(dt) {
      this.time += dt;
    }

    render() {}
  }

  // ---------------------------------------------------------------------------

  /** Big main-menu button with personality. */
  class MenuButton extends Widget {
    constructor(opts) {
      super(Object.assign({ w: 116, h: 24 }, opts));
      this.label = opts.label;
      this.flash = 0;
      this.shake = 0;
      this.blush = 0;
      this.offsetX = 0;
      this.offsetY = 0;
      this.alpha = 1;
      this.hoverGlow = 0;
    }

    onHoverStart() {
      sfx('hover', { pitch: 0.9 + Math.random() * 0.25 });
    }

    activate() {
      this.flash = 0.12;
      super.activate();
    }

    update(dt) {
      super.update(dt);
      this.flash = Math.max(0, this.flash - dt);
      this.shake = Math.max(0, this.shake - dt);
      this.blush = Math.max(0, this.blush - dt * 0.15);
      this.hoverGlow = approach(this.hoverGlow, this.hover || this.focus ? 1 : 0, dt * 8);
    }

    contains(px, py) {
      return this.visible && px >= this.x + this.offsetX && py >= this.y + this.offsetY - 2 &&
        px < this.x + this.offsetX + this.w && py < this.y + this.offsetY + this.h + 3;
    }

    render(ctx) {
      if (!this.visible || this.alpha <= 0) return;
      ctx.save();
      ctx.globalAlpha = clamp(this.alpha, 0, 1);
      const jitter = this.shake > 0 ? Math.round(Math.sin(this.time * 70) * 2) : 0;
      const x = Math.round(this.x + this.offsetX + jitter);
      const y = Math.round(this.y + this.offsetY);
      const lit = this.hover || this.focus;
      const faceY = T.button(ctx, x, y, this.w, this.h, { hover: this.hover, press: this.press, focus: this.focus, flash: this.flash > 0 });
      NT.Fonts.large.draw(ctx, this.label, x + this.w / 2, faceY + 3, { color: K.ink, align: 'center' });
      if (this.blush > 0.05) {
        ctx.fillStyle = 'rgba(232, 96, 122,' + Math.min(0.9, this.blush) + ')';
        const tw = NT.Fonts.large.measure(this.label);
        const bx = Math.round(x + this.w / 2 - tw / 2);
        ctx.fillRect(bx - 9, faceY + 13, 4, 2);
        ctx.fillRect(bx + tw + 5, faceY + 13, 4, 2);
      }
      if (lit) {
        const bob = Math.round(Math.sin(this.time * 9) * 1.5);
        const font = NT.Fonts.small;
        const ay = faceY + 8;
        font.draw(ctx, '\u25b6', x - 9 + bob, ay, { color: K.gold, outline: K.ink });
        font.draw(ctx, '\u25c0', x + this.w + 5 - bob, ay, { color: K.gold, outline: K.ink });
      }
      ctx.restore();
    }
  }

  /** Small text button for panels ("back", "reset", "skip"...). */
  class SmallButton extends Widget {
    constructor(opts) {
      super(opts);
      this.label = opts.label;
      const tw = NT.Fonts.small.measure(this.label);
      this.w = opts.w || tw + 16;
      this.h = opts.h || 15;
      this.flash = 0;
    }

    activate() {
      if (!this.enabled) return;
      this.flash = 0.1;
      sfx(this.sound || 'click');
      super.activate();
    }

    update(dt) {
      super.update(dt);
      this.flash = Math.max(0, this.flash - dt);
    }

    render(ctx) {
      if (!this.visible) return;
      const lit = (this.hover || this.focus) && this.enabled;
      const down = this.press ? 1 : 0;
      const y = this.y + down;
      ctx.fillStyle = 'rgba(10, 6, 14, 0.4)';
      ctx.fillRect(this.x + 1, this.y + this.h + 1, this.w - 1, 1);
      T.frame(ctx, this.x, y, this.w, this.h - down, this.flash > 0 ? K.paperLight : lit ? K.gold : this.enabled ? K.paper : '#8a8090', {
        light: lit ? K.goldLight : K.paperLight,
        shade: lit ? K.goldShade : K.paperShade,
      });
      NT.Fonts.small.draw(ctx, this.label, this.x + this.w / 2, y + 4, { color: K.ink, align: 'center' });
    }
  }

  /** Close (x) button. */
  class CloseButton extends Widget {
    constructor(opts) {
      super(Object.assign({ w: 15, h: 15 }, opts));
    }

    activate() {
      sfx('back');
      super.activate();
    }

    render(ctx) {
      const lit = this.hover || this.focus;
      T.frame(ctx, this.x, this.y, this.w, this.h, lit ? K.danger : K.paper, { light: lit ? '#ff8a7a' : K.paperLight, shade: lit ? '#a8352e' : K.paperShade });
      NT.Fonts.small.draw(ctx, '\u00d7', this.x + 8, this.y + 2, { color: lit ? K.paperLight : K.ink, align: 'center' });
    }
  }

  // ---------------------------------------------------------------------------

  class Slider extends Widget {
    constructor(opts) {
      super(Object.assign({ w: 150, h: 14 }, opts));
      this.value = opts.value || 0;
      this.step = opts.step || 0.05;
      this.onChange = opts.onChange || (() => {});
      this.dragging = false;
      this.trackW = this.w - 34;
    }

    get trackX() {
      return this.x + 4;
    }

    pointerDown(px) {
      this.dragging = true;
      this.press = true;
      this._fromPointer(px);
      return true;
    }

    pointerMove(px) {
      if (this.dragging) this._fromPointer(px);
    }

    pointerUp() {
      this.dragging = false;
      this.press = false;
    }

    _fromPointer(px) {
      this.setValue((px - this.trackX) / (this.trackW - 1));
    }

    setValue(v, silent) {
      v = clamp(Math.round(clamp(v, 0, 1) / this.step) * this.step, 0, 1);
      v = Math.round(v * 1000) / 1000;
      if (v === this.value) return;
      this.value = v;
      if (!silent) {
        sfx('tick', { value: v });
        this.onChange(v);
      }
    }

    key(code) {
      if (code === 'ArrowLeft' || code === 'KeyA') { this.setValue(this.value - this.step); return true; }
      if (code === 'ArrowRight' || code === 'KeyD') { this.setValue(this.value + this.step); return true; }
      return false;
    }

    render(ctx) {
      const lit = this.hover || this.focus || this.dragging;
      const tx = this.trackX, ty = this.y + 4, tw = this.trackW;
      T.frame(ctx, tx - 1, ty, tw + 2, 7, K.panelDark);
      const fill = Math.round((tw - 2) * this.value);
      if (fill > 0) {
        ctx.fillStyle = lit ? K.gold : K.goldShade;
        ctx.fillRect(tx + 1, ty + 2, fill, 3);
        ctx.fillStyle = lit ? K.goldLight : K.gold;
        ctx.fillRect(tx + 1, ty + 2, fill, 1);
      }
      ctx.fillStyle = K.panelEdge;
      for (let i = 1; i < 10; i++) ctx.fillRect(tx + Math.round((tw - 1) * i / 10), ty + 5, 1, 1);
      const kx = Math.round(tx + (tw - 1) * this.value) - 3;
      T.frame(ctx, kx, this.y + 1, 7, 13, lit ? K.gold : K.paper, { light: lit ? K.goldLight : K.paperLight, shade: lit ? K.goldShade : K.paperShade });
      ctx.fillStyle = lit ? K.goldDark : K.paperDark;
      ctx.fillRect(kx + 3, this.y + 5, 1, 5);
      NT.Fonts.small.draw(ctx, Math.round(this.value * 100) + '%', this.x + this.w, this.y + 4, { color: lit ? K.gold : K.text, align: 'right' });
    }
  }

  class Toggle extends Widget {
    constructor(opts) {
      super(Object.assign({ w: 50, h: 13 }, opts));
      this.value = !!opts.value;
      this.onChange = opts.onChange || (() => {});
      this.anim = this.value ? 1 : 0;
    }

    activate() {
      this.set(!this.value);
    }

    set(v) {
      if (v === this.value) return;
      this.value = v;
      sfx(v ? 'toggleOn' : 'toggleOff');
      this.onChange(v);
    }

    key(code) {
      if (code === 'ArrowLeft' || code === 'KeyA') { this.set(false); return true; }
      if (code === 'ArrowRight' || code === 'KeyD') { this.set(true); return true; }
      return false;
    }

    update(dt) {
      super.update(dt);
      this.anim = approach(this.anim, this.value ? 1 : 0, dt * 10);
    }

    render(ctx) {
      const lit = this.hover || this.focus;
      const x = this.x, y = this.y;
      T.frame(ctx, x, y, 24, 13, this.value ? (lit ? K.gold : K.goldShade) : K.panelDark, { outline: K.ink });
      const kx = Math.round(x + 1 + this.anim * 11);
      T.frame(ctx, kx, y, 12, 13, lit ? K.paperLight : K.paper, { light: '#ffffff', shade: K.paperShade });
      ctx.fillStyle = K.paperDark;
      ctx.fillRect(kx + 4, y + 4, 1, 5);
      ctx.fillRect(kx + 7, y + 4, 1, 5);
      NT.Fonts.small.draw(ctx, this.value ? 'on' : 'off', x + 30, y + 3, { color: this.value ? K.gold : K.textDim });
    }
  }

  /** Cycles through options with arrows: < value > */
  class Selector extends Widget {
    constructor(opts) {
      super(Object.assign({ w: 110, h: 13 }, opts));
      this.options = opts.options;
      this.index = Math.max(0, this.options.findIndex((o) => o.value === opts.value));
      this.onChange = opts.onChange || (() => {});
    }

    get value() {
      return this.options[this.index].value;
    }

    shift(d) {
      this.index = (this.index + d + this.options.length) % this.options.length;
      sfx('tick', { value: this.index / Math.max(1, this.options.length - 1) });
      this.onChange(this.value);
    }

    pointerUp(px, py) {
      const was = this.press;
      this.press = false;
      if (was && this.contains(px, py)) this.shift(px < this.x + this.w / 2 ? -1 : 1);
    }

    activate() {
      this.shift(1);
    }

    key(code) {
      if (code === 'ArrowLeft' || code === 'KeyA') { this.shift(-1); return true; }
      if (code === 'ArrowRight' || code === 'KeyD') { this.shift(1); return true; }
      return false;
    }

    render(ctx) {
      const lit = this.hover || this.focus;
      T.frame(ctx, this.x, this.y, this.w, this.h, K.panelDark);
      const font = NT.Fonts.small;
      font.draw(ctx, '\u25c0', this.x + 4, this.y + 3, { color: lit ? K.gold : K.textDim });
      font.draw(ctx, '\u25b6', this.x + this.w - 8, this.y + 3, { color: lit ? K.gold : K.textDim });
      font.draw(ctx, this.options[this.index].label, this.x + this.w / 2, this.y + 3, { color: lit ? K.gold : K.text, align: 'center' });
    }
  }

  /** One keybind slot (primary or secondary key for an action). */
  class KeybindSlot extends Widget {
    constructor(opts) {
      super(Object.assign({ w: 58, h: 13 }, opts));
      this.action = opts.action;
      this.slot = opts.slot;
      this.keybinds = opts.keybinds;
      this.listening = false;
      this.flash = 0;
      this.onListen = opts.onListen;
    }

    activate() {
      sfx('click');
      if (this.onListen) this.onListen(this);
    }

    key(code) {
      if (code === 'Delete' || code === 'Backspace') {
        this.keybinds.clear(this.action, this.slot);
        sfx('back');
        return true;
      }
      return false;
    }

    update(dt) {
      super.update(dt);
      this.flash = Math.max(0, this.flash - dt);
    }

    render(ctx) {
      const lit = this.hover || this.focus;
      const code = this.keybinds.get(this.action)[this.slot];
      let fill = code ? K.paper : K.panelDark;
      if (lit) fill = K.gold;
      if (this.flash > 0) fill = K.paperLight;
      if (this.listening) fill = Math.floor(this.time * 4) % 2 ? K.gold : K.goldShade;
      T.frame(ctx, this.x, this.y, this.w, this.h, fill, { light: code || lit ? K.paperLight : null, shade: code || lit ? K.paperShade : null });
      let label = NT.Keybinds.label(code);
      let color = code || lit ? K.ink : K.textFaint;
      if (this.listening) { label = 'press key'; color = K.ink; }
      NT.Fonts.small.draw(ctx, label, this.x + this.w / 2, this.y + 3, { color, align: 'center' });
    }
  }

  class Tabs extends Widget {
    constructor(opts) {
      super(opts);
      this.tabs = opts.tabs;
      this.active = opts.active || 0;
      this.onChange = opts.onChange || (() => {});
      this.tabW = opts.tabW || 70;
    }

    select(i) {
      if (i === this.active) return;
      this.active = (i + this.tabs.length) % this.tabs.length;
      sfx('click');
      this.onChange(this.active, this.tabs[this.active]);
    }

    pointerUp(px, py) {
      const was = this.press;
      this.press = false;
      if (!was || !this.contains(px, py)) return;
      this.select(Math.floor((px - this.x) / (this.tabW + 3)));
    }

    activate() {
      this.select((this.active + 1) % this.tabs.length);
    }

    key(code) {
      if (code === 'ArrowLeft' || code === 'KeyA') { this.select(this.active - 1); return true; }
      if (code === 'ArrowRight' || code === 'KeyD') { this.select(this.active + 1); return true; }
      return false;
    }

    hoverIndex(px) {
      return Math.floor((px - this.x) / (this.tabW + 3));
    }

    render(ctx, pointer) {
      const font = NT.Fonts.small;
      this.tabs.forEach((t, i) => {
        const x = this.x + i * (this.tabW + 3);
        const on = i === this.active;
        const hot = this.hover && pointer && this.hoverIndex(pointer.x) === i;
        const lit = on || hot || (this.focus && on);
        T.frame(ctx, x, this.y + (on ? 0 : 2), this.tabW, this.h - (on ? 0 : 2), on ? K.gold : hot ? K.panelEdge : K.panelLight, {
          light: on ? K.goldLight : null,
          shade: on ? K.goldShade : null,
        });
        font.draw(ctx, t.label, x + this.tabW / 2, this.y + (on ? 4 : 5), { color: on ? K.ink : lit ? K.text : K.textDim, align: 'center' });
        if (this.focus && on) {
          ctx.fillStyle = K.paperLight;
          ctx.fillRect(x + 3, this.y + this.h - 3, this.tabW - 6, 1);
        }
      });
    }
  }

  NT.UI = { Widget, MenuButton, SmallButton, CloseButton, Slider, Toggle, Selector, KeybindSlot, Tabs, sfx };
})(window.NT);
