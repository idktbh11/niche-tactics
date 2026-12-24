/*
 * Generator-based scripting. Perfect for NPC routines and cutscenes:
 *
 *   coroutines.start(function* () {
 *     npc.say('hello');
 *     yield 2;                    // wait 2 seconds
 *     yield () => npc.arrived;    // wait until a condition is true
 *     yield null;                 // wait one tick
 *   });
 */
(function (NT) {
  'use strict';

  class Coroutines {
    constructor() {
      this.list = [];
    }

    /** Start a generator (or generator function). Returns a handle with `.done`. */
    start(gen, owner = null) {
      const iterator = typeof gen === 'function' ? gen() : gen;
      const co = { iterator, wait: 0, until: null, done: false, owner };
      this.list.push(co);
      return co;
    }

    stop(co) {
      if (co) co.done = true;
    }

    stopOwner(owner) {
      for (const co of this.list) if (co.owner === owner) co.done = true;
    }

    stopAll() {
      for (const co of this.list) co.done = true;
      this.list.length = 0;
    }

    update(dt) {
      // New coroutines started during this loop are picked up immediately.
      for (let i = 0; i < this.list.length; i++) {
        const co = this.list[i];
        if (co.done) continue;
        if (co.wait > 0) {
          co.wait -= dt;
          if (co.wait > 0) continue;
        }
        if (co.until) {
          if (!co.until()) continue;
          co.until = null;
        }
        let result;
        try {
          result = co.iterator.next(dt);
        } catch (err) {
          co.done = true;
          console.error('[niche tactics] script error:', err);
          continue;
        }
        if (result.done) {
          co.done = true;
          continue;
        }
        const v = result.value;
        if (typeof v === 'number') co.wait = v;
        else if (typeof v === 'function') co.until = v;
        else if (v && typeof v === 'object' && 'done' in v) co.until = () => v.done;
      }
      if (this.list.some((c) => c.done)) this.list = this.list.filter((c) => !c.done);
    }
  }

  NT.Coroutines = Coroutines;
})(window.NT);
