/*
 * Settings store: schema-validated values, change events and debounced
 * persistence to localStorage. Only volumes, graphics options and keybinds
 * are saved - nothing else.
 *
 * Adding a setting = adding one line to SCHEMA.
 */
(function (NT) {
  'use strict';

  const { clamp } = NT.Utils;

  const SCHEMA = {
    'audio.master': { type: 'number', min: 0, max: 1, default: 0.8 },
    'audio.music': { type: 'number', min: 0, max: 1, default: 0.6 },
    'audio.sfx': { type: 'number', min: 0, max: 1, default: 0.8 },
    'graphics.scaling': { type: 'enum', options: ['fit', 'integer', 'smooth'], default: 'fit' },
    'graphics.effects': { type: 'bool', default: true },
    'graphics.ambient': { type: 'bool', default: true },
    'graphics.particles': { type: 'enum', options: ['off', 'low', 'high'], default: 'high' },
    'graphics.shake': { type: 'bool', default: true },
    'graphics.fps': { type: 'bool', default: false },
    'controls.bindings': { type: 'object', default: null },
  };

  const clone = (v) => (v && typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v);

  class Settings {
    constructor(store, key, version) {
      this.store = store;
      this.key = key;
      this.version = version;
      this.values = {};
      this.events = new NT.EventBus();
      this._saveTimer = null;
      for (const k in SCHEMA) this.values[k] = clone(SCHEMA[k].default);
      this.load();
      // Flush pending writes if the page is closed mid-debounce.
      window.addEventListener('pagehide', () => this.save());
    }

    static get schema() {
      return SCHEMA;
    }

    validate(key, value) {
      const s = SCHEMA[key];
      if (!s) return null;
      switch (s.type) {
        case 'number':
          return typeof value === 'number' && isFinite(value) ? { value: clamp(value, s.min, s.max) } : null;
        case 'bool':
          return typeof value === 'boolean' ? { value } : null;
        case 'enum':
          return s.options.indexOf(value) >= 0 ? { value } : null;
        case 'object':
          return value === null || typeof value === 'object' ? { value: clone(value) } : null;
        default:
          return null;
      }
    }

    get(key) {
      return this.values[key];
    }

    set(key, value) {
      const r = this.validate(key, value);
      if (!r) return false;
      const prev = this.values[key];
      if (JSON.stringify(prev) === JSON.stringify(r.value)) return true;
      this.values[key] = r.value;
      this.events.emit('change', key, r.value, prev);
      this.scheduleSave();
      return true;
    }

    /** Subscribe to one key. Returns an unsubscribe function. */
    watch(key, fn) {
      return this.events.on('change', (k, v, prev) => {
        if (k === key) fn(v, prev);
      });
    }

    resetGroup(prefix) {
      for (const k in SCHEMA) {
        if (k.indexOf(prefix + '.') === 0) this.set(k, clone(SCHEMA[k].default));
      }
    }

    load() {
      const raw = this.store.get(this.key, null);
      if (!raw || typeof raw !== 'object' || !raw.values || typeof raw.values !== 'object') return;
      for (const k in SCHEMA) {
        if (!(k in raw.values)) continue;
        const r = this.validate(k, raw.values[k]);
        if (r) this.values[k] = r.value;
      }
    }

    scheduleSave() {
      clearTimeout(this._saveTimer);
      this._saveTimer = setTimeout(() => this.save(), 200);
    }

    save() {
      clearTimeout(this._saveTimer);
      this._saveTimer = null;
      this.store.set(this.key, { version: this.version, values: this.values });
    }
  }

  NT.Settings = Settings;
})(window.NT);
