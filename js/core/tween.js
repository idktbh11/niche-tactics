/*
 * Property tweening. Animates numeric fields on any object with easing,
 * delays and callbacks. Tweens expose `.done` so coroutines can wait on them.
 */
(function (NT) {
  'use strict';

  const { Ease } = NT.Utils;

  class Tweens {
    constructor() {
      this.list = [];
    }

    /**
     * @param {object} target  object whose numeric fields are animated
     * @param {object} props   end values, e.g. { x: 10, alpha: 0 }
     * @param {number} duration seconds
     * @param {object} [opts]  { ease, delay, onUpdate, onComplete, tag }
     */
    to(target, props, duration, opts = {}) {
      const tween = {
        target,
        props,
        duration: Math.max(0.0001, duration),
        delay: opts.delay || 0,
        ease: opts.ease || Ease.outCubic,
        onUpdate: opts.onUpdate || null,
        onComplete: opts.onComplete || null,
        tag: opts.tag || null,
        from: null,
        t: 0,
        done: false,
      };
      this.list.push(tween);
      return tween;
    }

    /** Stop tweens on a target (optionally only those with a tag). */
    kill(target, tag) {
      for (const tw of this.list) {
        if (tw.target === target && (!tag || tw.tag === tag)) tw.done = true;
      }
    }

    update(dt) {
      for (let i = 0; i < this.list.length; i++) {
        const tw = this.list[i];
        if (tw.done) continue;
        if (tw.delay > 0) {
          tw.delay -= dt;
          if (tw.delay > 0) continue;
        }
        if (!tw.from) {
          tw.from = {};
          for (const k in tw.props) tw.from[k] = tw.target[k];
        }
        tw.t = Math.min(1, tw.t + dt / tw.duration);
        const e = tw.ease(tw.t);
        for (const k in tw.props) tw.target[k] = tw.from[k] + (tw.props[k] - tw.from[k]) * e;
        if (tw.onUpdate) tw.onUpdate(tw);
        if (tw.t >= 1) {
          tw.done = true;
          if (tw.onComplete) tw.onComplete(tw);
        }
      }
      if (this.list.some((t) => t.done)) this.list = this.list.filter((t) => !t.done);
    }
  }

  NT.Tweens = Tweens;
})(window.NT);
