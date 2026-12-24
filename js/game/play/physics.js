/*
 * Platformer physics for the play state. Bodies are boxes standing on their
 * feet: (x, y) is the bottom-center. Movement is split per axis and resolved
 * against solid boxes and one-way platforms (you can jump up through those
 * and drop down by holding down + jump... someday).
 */
(function (NT) {
  'use strict';

  class Body {
    constructor(x, y, w, h) {
      this.x = x;
      this.y = y;
      this.w = w;
      this.h = h;
      this.vx = 0;
      this.vy = 0;
      this.onGround = false;
      this.wall = 0; // -1 / 1 when pushing into a wall this step
    }

    get left() { return this.x - this.w / 2; }
    get right() { return this.x + this.w / 2; }
    get top() { return this.y - this.h; }

    rect() {
      return { x: this.left, y: this.top, w: this.w, h: this.h };
    }
  }

  const overlaps = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

  /** Move a body through the level for one step. */
  function move(body, level, dt) {
    body.wall = 0;
    // horizontal
    body.x += body.vx * dt;
    for (const s of level.solids) {
      const r = body.rect();
      if (!overlaps(r, s)) continue;
      if (body.vx > 0 || (body.vx === 0 && body.x < s.x + s.w / 2)) {
        body.x = s.x - body.w / 2;
        body.wall = 1;
      } else {
        body.x = s.x + s.w + body.w / 2;
        body.wall = -1;
      }
      body.vx = 0;
    }
    // vertical
    const prevBottom = body.y;
    body.y += body.vy * dt;
    body.onGround = false;
    for (const s of level.solids) {
      const r = body.rect();
      if (!overlaps(r, s)) continue;
      if (body.vy >= 0 && prevBottom <= s.y + 0.01) {
        body.y = s.y;
        body.onGround = true;
      } else if (body.vy < 0) {
        body.y = s.y + s.h + body.h;
      } else {
        body.y = s.y;
        body.onGround = true;
      }
      body.vy = 0;
    }
    if (body.vy >= 0) {
      for (const p of level.platforms) {
        if (body.right <= p.x || body.left >= p.x + p.w) continue;
        if (prevBottom <= p.y + 0.01 && body.y >= p.y) {
          body.y = p.y;
          body.vy = 0;
          body.onGround = true;
        }
      }
    }
  }

  /** Is there ground right under the body? (for coyote time / walking off ledges) */
  function grounded(body, level) {
    const probe = { x: body.left, y: body.y, w: body.w, h: 1 };
    if (level.solids.some((s) => overlaps(probe, s))) return true;
    return level.platforms.some((p) => body.right > p.x && body.left < p.x + p.w && Math.abs(body.y - p.y) < 0.5);
  }

  NT.Physics = { Body, move, grounded, overlaps };
})(window.NT);
