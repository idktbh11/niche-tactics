/*
 * Camera: position, trauma-based screen shake and an optional integer zoom
 * (integer so the pixel grid never breaks).
 */
(function (NT) {
  'use strict';

  const { noise1 } = NT.Utils;

  class Camera {
    constructor() {
      this.x = 0;
      this.y = 0;
      this.zoom = 1;
      this.zoomFocus = { x: 320, y: 180 };
      this.trauma = 0;
      this.shakeEnabled = true;
      this.maxShake = 7;
      this.shakeX = 0;
      this.shakeY = 0;
      this.time = 0;
    }

    /** Add screen shake (0..1). Respects the screen-shake setting. */
    shake(amount) {
      this.trauma = Math.min(1, this.trauma + amount);
    }

    update(dt) {
      this.time += dt;
      if (this.trauma > 0) {
        this.trauma = Math.max(0, this.trauma - dt * 1.4);
        const s = this.shakeEnabled ? this.trauma * this.trauma * this.maxShake : 0;
        this.shakeX = Math.round((noise1(this.time * 28, 1) - 0.5) * 2 * s);
        this.shakeY = Math.round((noise1(this.time * 28, 7) - 0.5) * 2 * s);
      } else {
        this.shakeX = 0;
        this.shakeY = 0;
      }
    }

    /** Integer offsets to apply when drawing world content. */
    get offsetX() {
      return -Math.round(this.x) + this.shakeX;
    }
    get offsetY() {
      return -Math.round(this.y) + this.shakeY;
    }
  }

  NT.Camera = Camera;
})(window.NT);
