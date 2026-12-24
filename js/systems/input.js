/*
 * Input: keyboard + pointer, translated into internal pixel coordinates.
 *
 *  - Event style (UI):   input.events.on('pointerdown', (x, y, button) => ...)
 *  - Polling (gameplay): input.isDown('jump'), input.wasPressed('attack')
 *  - Rebinding:          input.captureKey((code) => ...)
 *
 * 'gesture' fires synchronously inside real user gestures, which is where
 * browsers allow audio to start.
 */
(function (NT) {
  'use strict';

  // Keys whose browser default (scrolling, focus moving, quick-find) would
  // interfere with the game.
  const PREVENT = new Set([
    'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'Backspace', 'Slash', 'Quote',
  ]);

  class Input {
    constructor(renderer, keybinds) {
      this.renderer = renderer;
      this.keybinds = keybinds;
      this.events = new NT.EventBus();
      this.down = new Set();
      this.pressed = new Set();
      this.released = new Set();
      this.pointer = { x: -1000, y: -1000, down: false, inside: false, distance: 0 };
      this.captureFn = null;
      this.swallow = null;
      this.lastActivity = performance.now();
      this._bind();
    }

    _bind() {
      const canvas = this.renderer.canvas;
      window.addEventListener('keydown', (e) => this._keyDown(e));
      window.addEventListener('keyup', (e) => this._keyUp(e));
      window.addEventListener('blur', () => this._releaseAll());
      canvas.addEventListener('pointerdown', (e) => this._pointerDown(e));
      window.addEventListener('pointermove', (e) => this._pointerMove(e));
      window.addEventListener('pointerup', (e) => this._pointerUp(e));
      window.addEventListener('pointercancel', () => {
        this.pointer.down = false;
      });
      canvas.addEventListener('pointerleave', () => {
        this.pointer.inside = false;
        this.events.emit('pointerleave');
      });
      canvas.addEventListener(
        'wheel',
        (e) => {
          e.preventDefault();
          this.events.emit('wheel', Math.sign(e.deltaY) * Math.min(3, Math.abs(e.deltaY) / 40 + 1));
        },
        { passive: false }
      );
      canvas.addEventListener('contextmenu', (e) => e.preventDefault());
      // mouse buttons as pseudo key codes ('Mouse0' left, 'Mouse1' middle, 'Mouse2' right), bindable
      // like keys; mouse events fire per button, so holding one button and pressing another still registers
      canvas.addEventListener('mousedown', (e) => {
        const code = 'Mouse' + e.button;
        if (this.swallow === code) {
          this.swallow = null; // that click was just bound to something
          return;
        }
        if (!this.down.has(code)) this.pressed.add(code);
        this.down.add(code);
      });
      window.addEventListener('mouseup', (e) => {
        const code = 'Mouse' + e.button;
        if (this.down.delete(code)) this.released.add(code);
      });
      window.addEventListener('paste', (e) => {
        const text = e.clipboardData && e.clipboardData.getData('text');
        if (text) this.events.emit('text', text.replace(/[\r\n\t]+/g, ' '));
      });
    }

    _activity() {
      this.lastActivity = performance.now();
    }

    _keyDown(e) {
      this._activity();
      this.events.emit('gesture', e);
      if (this.captureFn) {
        e.preventDefault();
        if (e.repeat) return;
        const fn = this.captureFn;
        this.captureFn = null;
        fn(e.code, e);
        return;
      }
      if (PREVENT.has(e.code) && !e.ctrlKey && !e.metaKey && !e.altKey) e.preventDefault();
      if (!e.repeat) {
        this.down.add(e.code);
        this.pressed.add(e.code);
      }
      this.events.emit('keydown', e.code, e);
      // printable characters for text fields (names etc.)
      if (e.key && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) this.events.emit('text', e.key);
    }

    _keyUp(e) {
      this.down.delete(e.code);
      this.released.add(e.code);
      this.events.emit('keyup', e.code, e);
    }

    _releaseAll() {
      this.down.clear();
      this.pointer.down = false;
    }

    _updatePointer(e) {
      const p = this.renderer.toInternal(e.clientX, e.clientY);
      const dx = p.x - this.pointer.x, dy = p.y - this.pointer.y;
      if (this.pointer.inside) this.pointer.distance += Math.min(200, Math.sqrt(dx * dx + dy * dy));
      this.pointer.x = p.x;
      this.pointer.y = p.y;
      this.pointer.inside = p.x >= 0 && p.y >= 0 && p.x < this.renderer.width && p.y < this.renderer.height;
      this.pointer.type = e.pointerType || 'mouse';
    }

    _pointerDown(e) {
      this._activity();
      this.events.emit('gesture', e);
      // rebinding: a mouse button is a key like any other
      if (this.captureFn && e.pointerType === 'mouse' && e.button >= 0 && e.button <= 2) {
        e.preventDefault();
        const fn = this.captureFn;
        this.captureFn = null;
        this.swallow = 'Mouse' + e.button;
        fn(this.swallow, e);
        return;
      }
      this._updatePointer(e);
      this.pointer.down = true;
      this.renderer.canvas.focus({ preventScroll: true });
      this.events.emit('pointerdown', this.pointer.x, this.pointer.y, e.button);
    }

    _pointerMove(e) {
      this._activity();
      this._updatePointer(e);
      this.events.emit('pointermove', this.pointer.x, this.pointer.y);
    }

    _pointerUp(e) {
      this._activity();
      this.swallow = null; // (a cancelled pointerdown may never send its mousedown)
      this._updatePointer(e);
      const wasDown = this.pointer.down;
      this.pointer.down = false;
      if (wasDown) {
        this.events.emit('gesture', e);
        this.events.emit('pointerup', this.pointer.x, this.pointer.y, e.button);
      }
    }

    /** The next key press (or mouse button) goes to `fn(code)` instead of the game. */
    captureKey(fn) {
      this.captureFn = fn;
    }

    cancelCapture() {
      this.captureFn = null;
    }

    get capturing() {
      return !!this.captureFn;
    }

    // --- action polling for gameplay ---------------------------------------
    isDown(action) {
      return this.keybinds.get(action).some((c) => c && this.down.has(c));
    }

    wasPressed(action) {
      return this.keybinds.get(action).some((c) => c && this.pressed.has(c));
    }

    wasReleased(action) {
      return this.keybinds.get(action).some((c) => c && this.released.has(c));
    }

    /** Call once per simulation step, after everything has read input. */
    endStep() {
      this.pressed.clear();
      this.released.clear();
    }

    secondsSinceActivity() {
      return (performance.now() - this.lastActivity) / 1000;
    }
  }

  NT.Input = Input;
})(window.NT);
