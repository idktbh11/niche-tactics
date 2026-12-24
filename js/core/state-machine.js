/*
 * Generic named-state machine. States are plain objects/classes with optional
 * enter(params, previousName), exit(nextName), update(dt) and render(...) hooks.
 * Used for the top-level game flow (menu -> reveal -> menu, and later: world,
 * combat, etc.).
 */
(function (NT) {
  'use strict';

  class StateMachine {
    constructor() {
      this.states = new Map();
      this.current = null;
      this.currentName = null;
    }

    add(name, state) {
      this.states.set(name, state);
      state.machine = this;
      return this;
    }

    change(name, params) {
      const next = this.states.get(name);
      if (!next) throw new Error('Unknown state: ' + name);
      const previous = this.currentName;
      if (this.current && this.current.exit) this.current.exit(name);
      this.current = next;
      this.currentName = name;
      if (next.enter) next.enter(params || {}, previous);
    }

    is(name) {
      return this.currentName === name;
    }

    update(dt) {
      if (this.current && this.current.update) this.current.update(dt);
    }
  }

  NT.StateMachine = StateMachine;
})(window.NT);
