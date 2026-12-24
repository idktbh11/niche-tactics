/*
 * Screens: stackable UI layers (main menu at the bottom, panels on top).
 *
 * Screen       - owns widgets, routes pointer input, spatial keyboard
 *                navigation (works for lists and grids alike).
 * PanelScreen  - modal dialog: dims everything behind it and rises in.
 * ScreenStack  - update/render all, input goes to the topmost open screen.
 */
(function (NT) {
  'use strict';

  const { Ease, clamp } = NT.Utils;
  const UI = NT.UI;

  const DIRS = {
    ArrowUp: [0, -1], KeyW: [0, -1],
    ArrowDown: [0, 1], KeyS: [0, 1],
    ArrowLeft: [-1, 0], KeyA: [-1, 0],
    ArrowRight: [1, 0], KeyD: [1, 0],
  };

  class Screen {
    constructor(game) {
      this.game = game;
      this.widgets = [];
      this.focused = null;
      this.keyboardMode = false;
      this.open = 0;
      this.closing = false;
      this.removed = false;
      this.captured = null;
      this.modal = true;
      this.time = 0;
    }

    add(widget) {
      this.widgets.push(widget);
      return widget;
    }

    focusables() {
      return this.widgets.filter((w) => w.visible && w.enabled && w.focusable);
    }

    enter() {
      this.game.tweens.to(this, { open: 1 }, 0.38, { ease: Ease.outBack });
    }

    close(onDone) {
      if (this.closing) return;
      this.closing = true;
      if (this.captured) this.captured.pointerUp(-1, -1);
      this.captured = null;
      this.game.tweens.kill(this);
      this.game.tweens.to(this, { open: 0 }, 0.2, {
        ease: Ease.inQuad,
        onComplete: () => {
          this.removed = true;
          if (onDone) onDone();
        },
      });
      if (this.onClose) this.onClose();
    }

    get interactive() {
      return !this.closing && this.open > 0.55;
    }

    layout() {}

    update(dt) {
      this.time += dt;
      this.layout();
      for (const w of this.widgets) {
        w.focus = this.keyboardMode && this.focused === w;
        w.update(dt);
      }
    }

    // --- pointer -----------------------------------------------------------------

    pointerMove(x, y) {
      this.keyboardMode = false;
      if (this.captured) {
        this.captured.pointerMove(x, y);
        return this.captured instanceof UI.Slider ? 'grab' : 'pointer';
      }
      let cursor = null;
      for (const w of this.widgets) {
        const on = this.interactive && w.enabled && w.contains(x, y);
        w.setHover(on);
        if (on) cursor = 'pointer';
      }
      return cursor;
    }

    pointerDown(x, y) {
      if (!this.interactive) return this.modal;
      for (let i = this.widgets.length - 1; i >= 0; i--) {
        const w = this.widgets[i];
        if (w.visible && w.enabled && w.contains(x, y)) {
          if (w.pointerDown(x, y)) this.captured = w;
          this.focused = w;
          return true;
        }
      }
      return this.modal;
    }

    pointerUp(x, y) {
      if (!this.captured) return false;
      const w = this.captured;
      this.captured = null;
      w.pointerUp(x, y);
      return true;
    }

    wheel() {
      return this.modal;
    }

    // --- keyboard -----------------------------------------------------------------

    /** Move focus to the nearest focusable widget in a direction. */
    moveFocus(dx, dy) {
      const list = this.focusables();
      if (!list.length) return;
      const cur = this.focused && list.indexOf(this.focused) >= 0 ? this.focused : null;
      if (!cur) {
        this.focused = list[0];
        return;
      }
      const cx = cur.x + cur.w / 2, cy = cur.y + cur.h / 2;
      let best = null, bestScore = Infinity;
      for (const w of list) {
        if (w === cur) continue;
        const wx = w.x + w.w / 2 - cx, wy = w.y + w.h / 2 - cy;
        const along = wx * dx + wy * dy;
        if (along <= 2) continue;
        const across = Math.abs(wx * dy) + Math.abs(wy * dx);
        const score = along + across * 2.5;
        if (score < bestScore) { bestScore = score; best = w; }
      }
      if (!best && dy !== 0) {
        // wrap around vertically
        const sorted = list.slice().sort((a, b) => (a.y - b.y) || (a.x - b.x));
        best = dy > 0 ? sorted[0] : sorted[sorted.length - 1];
      }
      if (best && best !== cur) {
        this.focused = best;
        UI.sfx('hover');
      }
    }

    key(code) {
      if (!this.interactive) return true;
      if (code === 'Escape') {
        this.back();
        return true;
      }
      const cur = this.focused && this.focusables().indexOf(this.focused) >= 0 ? this.focused : null;
      if (code === 'Enter' || code === 'NumpadEnter' || code === 'Space') {
        this.keyboardMode = true;
        if (cur) cur.activate();
        else this.moveFocus(0, 1);
        return true;
      }
      if (code === 'Tab') {
        this.keyboardMode = true;
        const list = this.focusables();
        const i = list.indexOf(cur);
        this.focused = list[(i + 1) % list.length];
        UI.sfx('hover');
        return true;
      }
      const dir = DIRS[code];
      if (dir) {
        const wasKeyboard = this.keyboardMode;
        this.keyboardMode = true;
        if (!cur || !wasKeyboard) {
          if (!cur) this.moveFocus(dir[0], dir[1]);
          return true;
        }
        if (dir[0] !== 0 && cur.key(code)) return true;
        this.moveFocus(dir[0], dir[1]);
        return true;
      }
      if (cur && cur.key(code)) return true;
      return this.modal;
    }

    back() {
      this.close();
    }

    /** Drop hover/press state (e.g. when another screen opens on top). */
    clearHover() {
      for (const w of this.widgets) {
        w.hover = false;
        w.press = false;
      }
      this.captured = null;
    }

    render() {}
  }

  // ---------------------------------------------------------------------------

  class PanelScreen extends Screen {
    constructor(game, { w = 420, h = 250, title = '' } = {}) {
      super(game);
      this.pw = w;
      this.ph = h;
      this.title = title;
      this.closeButton = this.add(new UI.CloseButton({ onClick: () => this.back(), focusable: false }));
    }

    get px() {
      return Math.round(NT.Config.width / 2 - this.pw / 2);
    }

    get py() {
      return Math.round(NT.Config.height / 2 - this.ph / 2 + 10 + (1 - this.open) * 44);
    }

    enter() {
      super.enter();
      UI.sfx('open');
    }

    back() {
      if (this.closing) return;
      UI.sfx('close');
      this.close();
    }

    layout() {
      this.closeButton.x = this.px + this.pw - 21;
      this.closeButton.y = this.py + 6;
    }

    renderContent() {}

    render(ctx) {
      const a = clamp(this.open, 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = NT.UITheme.COLORS.dim;
      ctx.fillRect(0, 0, NT.Config.width, NT.Config.height);
      ctx.restore();
      if (this.open < 0.03) return;
      ctx.save();
      ctx.globalAlpha = clamp(this.open * 1.6, 0, 1);
      NT.UITheme.panel(ctx, this.px, this.py, this.pw, this.ph, this.title);
      this.renderContent(ctx);
      for (const w of this.widgets) if (w.visible) w.render(ctx, this.game.input.pointer);
      ctx.restore();
    }
  }

  // ---------------------------------------------------------------------------

  class ScreenStack {
    constructor() {
      this.list = [];
    }

    push(screen) {
      this.list.push(screen);
      screen.enter();
      return screen;
    }

    get top() {
      for (let i = this.list.length - 1; i >= 0; i--) if (!this.list[i].closing) return this.list[i];
      return null;
    }

    find(Type) {
      return this.list.find((s) => s instanceof Type && !s.closing) || null;
    }

    update(dt) {
      for (const s of this.list.slice()) s.update(dt);
      if (this.list.some((s) => s.removed)) this.list = this.list.filter((s) => !s.removed);
    }

    render(ctx) {
      for (const s of this.list) s.render(ctx);
    }
  }

  NT.Screen = Screen;
  NT.PanelScreen = PanelScreen;
  NT.ScreenStack = ScreenStack;
})(window.NT);
