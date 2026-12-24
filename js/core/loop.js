/*
 * Fixed-timestep game loop. Simulation runs at a constant rate (deterministic
 * animation timing); rendering happens once per display frame. Something going
 * wrong in a frame never stops the game: it's reported (onError), and the next
 * frame comes round as usual.
 */
(function (NT) {
  'use strict';

  class GameLoop {
    constructor({ update, render, onError, step, maxFrameTime, maxSteps }) {
      this.update = update;
      this.render = render;
      this.onError = onError;
      this.step = step;
      this.maxFrameTime = maxFrameTime;
      this.maxSteps = maxSteps;
      this.accumulator = 0;
      this.last = 0;
      this.running = false;
      this.fps = 60;
      this._fpsFrames = 0;
      this._fpsTime = 0;
      this._tick = this._tick.bind(this);
    }

    start() {
      if (this.running) return;
      this.running = true;
      this.last = performance.now();
      requestAnimationFrame(this._tick);
    }

    stop() {
      this.running = false;
    }

    _tick(now) {
      if (!this.running) return;
      let frameTime = (now - this.last) / 1000;
      this.last = now;
      if (frameTime > this.maxFrameTime) frameTime = this.maxFrameTime;
      if (frameTime < 0) frameTime = 0;

      this.accumulator += frameTime;
      let steps = 0;
      while (this.accumulator >= this.step && steps < this.maxSteps) {
        this._safely(() => this.update(this.step));
        this.accumulator -= this.step;
        steps++;
      }
      if (steps >= this.maxSteps) this.accumulator = 0;

      this._fpsFrames++;
      this._fpsTime += frameTime;
      if (this._fpsTime >= 0.5) {
        this.fps = Math.round(this._fpsFrames / this._fpsTime);
        this._fpsFrames = 0;
        this._fpsTime = 0;
      }

      this._safely(() => this.render(now / 1000, frameTime));
      requestAnimationFrame(this._tick);
    }

    _safely(fn) {
      try {
        fn();
      } catch (err) {
        this.onError(err);
      }
    }
  }

  NT.GameLoop = GameLoop;
})(window.NT);
