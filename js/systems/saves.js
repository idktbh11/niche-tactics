/*
 * Save slots (up to NT.Config.saves.maxSlots), persisted in localStorage.
 *
 * A slot is a character: { id, index, name, gender, hairColor, classId,
 * progress, createdAt, lastPlayed }. classId (and progress) stay null until
 * the class is chosen; progress is the character sheet (level, skills, gear,
 * bag, arrows - see NT.Hero).
 */
(function (NT) {
  'use strict';

  const GENDERS = new Set(['male', 'female']);
  const HEX = /^#[0-9a-f]{6}$/i;

  class SaveSlots {
    constructor(store, key, maxSlots) {
      this.store = store;
      this.key = key;
      this.max = maxSlots;
      this.slots = [];
      this.load();
    }

    /** Validate one stored record; anything malformed is dropped. */
    sanitize(raw) {
      if (!raw || typeof raw !== 'object') return null;
      const index = raw.index;
      if (!Number.isInteger(index) || index < 0 || index >= this.max) return null;
      if (!GENDERS.has(raw.gender)) return null;
      const check = NT.NameFilter.check(raw.name);
      const classId = NT.Classes.get(raw.classId) ? raw.classId : null;
      return {
        id: typeof raw.id === 'string' ? raw.id.slice(0, 32) : 'slot' + index,
        index,
        name: check.ok ? check.name : 'nameless',
        gender: raw.gender,
        hairColor: raw.gender === 'female' && HEX.test(raw.hairColor) ? raw.hairColor : null,
        classId,
        progress: classId ? NT.Hero.sanitize(raw.progress, classId) : null,
        createdAt: Number(raw.createdAt) || Date.now(),
        lastPlayed: Number(raw.lastPlayed) || Number(raw.createdAt) || Date.now(),
      };
    }

    load() {
      this.slots = [];
      const raw = this.store.get(this.key, null);
      if (!raw || !Array.isArray(raw.slots)) return;
      for (const r of raw.slots) {
        const s = this.sanitize(r);
        if (s && !this.slots.some((x) => x.index === s.index)) this.slots.push(s);
      }
      this.slots.sort((a, b) => a.index - b.index);
    }

    save() {
      this.store.set(this.key, { version: 1, slots: this.slots });
    }

    get count() {
      return this.slots.length;
    }

    get full() {
      return this.slots.length >= this.max;
    }

    at(index) {
      return this.slots.find((s) => s.index === index) || null;
    }

    firstFreeIndex() {
      for (let i = 0; i < this.max; i++) if (!this.at(i)) return i;
      return -1;
    }

    create({ name, gender, hairColor }, index = this.firstFreeIndex()) {
      if (index < 0 || this.at(index)) return null;
      const now = Date.now();
      const slot = this.sanitize({
        id: now.toString(36) + Math.random().toString(36).slice(2, 7),
        index, name, gender, hairColor, createdAt: now, lastPlayed: now,
      });
      if (!slot) return null;
      this.slots.push(slot);
      this.slots.sort((a, b) => a.index - b.index);
      this.save();
      return slot;
    }

    touch(id) {
      const s = this.slots.find((x) => x.id === id);
      if (!s) return;
      s.lastPlayed = Date.now();
      this.save();
    }

    /** Give a character its class (and a fresh character sheet). Returns the updated slot, or null. */
    setClass(id, classId) {
      const s = this.slots.find((x) => x.id === id);
      if (!s || !NT.Classes.get(classId)) return null;
      s.classId = classId;
      s.progress = NT.Hero.fresh(classId);
      s.lastPlayed = Date.now();
      this.save();
      return s;
    }

    /** Store a character sheet (NT.Hero.toProgress()). */
    saveProgress(id, progress) {
      const s = this.slots.find((x) => x.id === id);
      if (!s || !s.classId) return null;
      s.progress = NT.Hero.sanitize(progress, s.classId);
      s.lastPlayed = Date.now();
      this.save();
      return s;
    }

    remove(id) {
      this.slots = this.slots.filter((s) => s.id !== id);
      this.save();
    }
  }

  NT.SaveSlots = SaveSlots;
})(window.NT);
