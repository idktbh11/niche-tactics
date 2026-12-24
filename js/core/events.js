/*
 * Minimal publish/subscribe event bus. `NT.events` is the global game bus;
 * systems may also own private buses.
 */
(function (NT) {
  'use strict';

  class EventBus {
    constructor() {
      this.handlers = new Map();
    }

    /** Subscribe. Returns an unsubscribe function. */
    on(name, fn) {
      if (!this.handlers.has(name)) this.handlers.set(name, []);
      this.handlers.get(name).push(fn);
      return () => this.off(name, fn);
    }

    once(name, fn) {
      const off = this.on(name, (...args) => {
        off();
        fn(...args);
      });
      return off;
    }

    off(name, fn) {
      const list = this.handlers.get(name);
      if (!list) return;
      const i = list.indexOf(fn);
      if (i >= 0) list.splice(i, 1);
    }

    emit(name, ...args) {
      const list = this.handlers.get(name);
      if (!list) return;
      for (const fn of list.slice()) fn(...args);
    }
  }

  NT.EventBus = EventBus;
  NT.events = new EventBus();
})(window.NT);
