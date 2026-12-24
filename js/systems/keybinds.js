/*
 * Keybinds: named gameplay actions mapped to two physical keys each
 * (KeyboardEvent.code, so layouts don't matter; mouse buttons are the codes
 * 'Mouse0' / 'Mouse1' / 'Mouse2'). Conflicts are resolved by swapping, so
 * assigning a key never silently deletes another binding.
 *
 * Gameplay reads actions through NT.Input (isDown / wasPressed).
 */
(function (NT) {
  'use strict';

  const ACTIONS = [
    { id: 'moveLeft', label: 'move left', defaults: ['KeyA', 'ArrowLeft'] },
    { id: 'moveRight', label: 'move right', defaults: ['KeyD', 'ArrowRight'] },
    { id: 'moveDown', label: 'down', defaults: ['KeyS', 'ArrowDown'] },
    { id: 'jump', label: 'jump', defaults: ['Space', 'KeyW'] },
    { id: 'attack', label: 'attack', defaults: ['KeyJ', 'Mouse0'] },
    { id: 'beam', label: 'mage beam', defaults: ['KeyK', null] },
    { id: 'block', label: 'block', defaults: ['KeyF', 'Mouse2'] },
    { id: 'dash', label: 'dash', defaults: ['ShiftLeft', 'KeyL'] },
    { id: 'move1', label: 'move 1', defaults: ['Digit1', 'KeyQ'] },
    { id: 'move2', label: 'move 2', defaults: ['Digit2', 'KeyR'] },
    { id: 'move3', label: 'move 3', defaults: ['Digit3', 'KeyC'] },
    { id: 'interact', label: 'interact', defaults: ['KeyE', null] },
    { id: 'inventory', label: 'inventory', defaults: ['KeyI', 'Tab'] },
    { id: 'skills', label: 'skill tree', defaults: ['KeyT', 'KeyO'] },
    { id: 'pause', label: 'pause', defaults: ['Escape', 'KeyP'] },
  ];

  // Keys the browser keeps for itself (and F9, which opens the admin panel in the game).
  const RESERVED = new Set(['F5', 'F9', 'F11', 'F12', 'MetaLeft', 'MetaRight', 'OSLeft', 'OSRight', 'ContextMenu']);

  const NAMES = {
    Space: 'space', Escape: 'esc', Enter: 'enter', NumpadEnter: 'num ent', Tab: 'tab', Backspace: 'bksp',
    Delete: 'del', Insert: 'ins', Home: 'home', End: 'end', PageUp: 'pg up', PageDown: 'pg dn',
    ArrowUp: '\u2191', ArrowDown: '\u2193', ArrowLeft: '\u2190', ArrowRight: '\u2192',
    ShiftLeft: 'l-shift', ShiftRight: 'r-shift', ControlLeft: 'l-ctrl', ControlRight: 'r-ctrl',
    AltLeft: 'l-alt', AltRight: 'r-alt', CapsLock: 'caps', Backquote: '`', Minus: '-', Equal: '=',
    BracketLeft: '[', BracketRight: ']', Backslash: '\\', IntlBackslash: '\\', Semicolon: ';',
    Quote: "'", Comma: ',', Period: '.', Slash: '/', NumpadAdd: 'num +', NumpadSubtract: 'num -',
    NumpadMultiply: 'num *', NumpadDivide: 'num /', NumpadDecimal: 'num .',
    Mouse0: 'l-click', Mouse1: 'm-click', Mouse2: 'r-click',
  };

  const isCode = (c) => c === null || (typeof c === 'string' && c.length > 0 && c.length < 32);

  class Keybinds {
    constructor(settings) {
      this.settings = settings;
      this.bindings = this.defaults();
      this.load();
    }

    static get actions() {
      return ACTIONS;
    }

    static label(code) {
      if (!code) return '-';
      if (NAMES[code]) return NAMES[code];
      if (/^Key[A-Z]$/.test(code)) return code.slice(3);
      if (/^Digit\d$/.test(code)) return code.slice(5);
      if (/^Numpad\d$/.test(code)) return 'num ' + code.slice(6);
      if (/^F\d+$/.test(code)) return code.toLowerCase();
      return code.toLowerCase().slice(0, 8);
    }

    static actionLabel(id) {
      const a = ACTIONS.find((x) => x.id === id);
      return a ? a.label : id;
    }

    defaults() {
      const out = {};
      for (const a of ACTIONS) out[a.id] = a.defaults.slice();
      return out;
    }

    load() {
      const saved = this.settings.get('controls.bindings');
      this.bindings = this.defaults();
      if (!saved || typeof saved !== 'object') return;
      for (const a of ACTIONS) {
        const v = saved[a.id];
        if (Array.isArray(v) && v.length === 2 && v.every(isCode)) this.bindings[a.id] = v.slice();
      }
      // Saved before the mouse could be bound (it always attacked / blocked then): keep it doing that.
      if (!('beam' in saved)) {
        this.bindings.attack[1] = 'Mouse0';
        this.bindings.block[1] = 'Mouse2';
      }
      // Actions added since the save keep their default keys only where those are still free.
      const taken = new Set();
      for (const a of ACTIONS) if (a.id in saved) for (const c of this.bindings[a.id]) if (c) taken.add(c);
      for (const a of ACTIONS) {
        if (!(a.id in saved)) this.bindings[a.id] = this.bindings[a.id].map((c) => (c && taken.has(c) ? null : c));
      }
      // Repair corrupted data: one key may only belong to one slot.
      const seen = new Set();
      for (const a of ACTIONS) {
        for (let s = 0; s < 2; s++) {
          const c = this.bindings[a.id][s];
          if (!c) continue;
          if (seen.has(c) || RESERVED.has(c)) this.bindings[a.id][s] = null;
          else seen.add(c);
        }
      }
    }

    save() {
      this.settings.set('controls.bindings', JSON.parse(JSON.stringify(this.bindings)));
    }

    get(actionId) {
      return this.bindings[actionId] || [null, null];
    }

    /** Which action/slot currently owns a key code. */
    find(code) {
      for (const a of ACTIONS) {
        const slot = this.bindings[a.id].indexOf(code);
        if (slot >= 0) return { action: a.id, slot };
      }
      return null;
    }

    matches(actionId, code) {
      return this.get(actionId).indexOf(code) >= 0;
    }

    /**
     * Assign a key to an action slot.
     * Returns { ok, reason?, swapped?: { action, slot, code } }.
     */
    assign(actionId, slot, code) {
      if (!this.bindings[actionId] || (slot !== 0 && slot !== 1)) return { ok: false, reason: 'invalid' };
      if (RESERVED.has(code)) return { ok: false, reason: 'reserved' };
      const previous = this.bindings[actionId][slot];
      if (previous === code) return { ok: true, unchanged: true };
      const owner = this.find(code);
      let swapped = null;
      if (owner) {
        this.bindings[owner.action][owner.slot] = previous;
        swapped = { action: owner.action, slot: owner.slot, code: previous };
      }
      this.bindings[actionId][slot] = code;
      this.save();
      return { ok: true, swapped };
    }

    clear(actionId, slot) {
      if (!this.bindings[actionId]) return;
      this.bindings[actionId][slot] = null;
      this.save();
    }

    reset() {
      this.bindings = this.defaults();
      this.save();
    }

    isDefault() {
      return JSON.stringify(this.bindings) === JSON.stringify(this.defaults());
    }
  }

  NT.Keybinds = Keybinds;
})(window.NT);
