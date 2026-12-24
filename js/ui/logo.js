/*
 * The title logo ("niche tactics" + two little faces).
 *
 * Drawn on the hi-res pass (display resolution) so it can sway smoothly
 * while staying crisp. The faces are alive: their eyes and mouths are
 * erased from a cached copy of the art and redrawn every frame, so they can
 * blink, follow the cursor, get dizzy, fall asleep and react to things.
 */
(function (NT) {
  'use strict';

  const { clamp, rand, Ease } = NT.Utils;
  const INK = '#14101a';
  const PAPER = '#ffffff';

  class Logo {
    constructor(image, cfg) {
      this.img = image;
      this.cfg = cfg;
      this.srcW = image.naturalWidth || image.width;
      this.srcH = image.naturalHeight || image.height;
      this.time = 0;
      this.offsetY = 0;
      this.offsetX = 0;
      this.alpha = 1;
      this.visible = true;
      this.cache = null;
      this.cacheW = 0;
      this.swayBoost = 0;
      this.dizzy = 0;
      this.sleepy = 0;
      this.mood = null;
      this.moodTime = 0;
      this.idleGlance = 0;
      this.faces = cfg.faces.map((f, i) => ({
        eyes: f.eyes,
        mouth: f.mouth,
        center: [(f.eyes[0][0] + f.eyes[1][0] + f.eyes[1][2]) / 2, f.eyes[0][1] + 40],
        look: { x: 0, y: 0 },
        blink: 0,
        blinkTimer: rand(1.5, 4) + i * 0.15,
        poke: 0,
      }));
    }

    get width() {
      return this.cfg.width;
    }

    get height() {
      return (this.cfg.width * this.srcH) / this.srcW;
    }

    /** Internal-pixel center of the logo. */
    get cx() {
      return NT.Config.width / 2 + this.offsetX;
    }

    get cy() {
      return this.cfg.centerY + this.offsetY;
    }

    /** Current sway angle in radians. */
    angle() {
      const period = this.cfg.swayPeriod * (1 + this.sleepy * 0.7) * (this.dizzy > 0 ? 0.45 : 1);
      let amp = this.cfg.swayDegrees * (1 - this.sleepy * 0.5) * (1 + this.swayBoost) * (this.dizzy > 0 ? 2.4 : 1);
      const a = Math.sin((this.time * Math.PI * 2) / period) * amp;
      return (a * Math.PI) / 180;
    }

    /** Pivot (internal px): above the logo, so it swings like a hanging sign. */
    pivot() {
      return { x: this.cx, y: this.cy - this.height * 1.2 };
    }

    /** Face center in internal pixels (ignores rotation; good enough to aim eyes). */
    faceCenter(i) {
      const f = this.faces[i];
      const k = this.width / this.srcW;
      return {
        x: this.cx - this.width / 2 + f.center[0] * k,
        y: this.cy - this.height / 2 + f.center[1] * k,
      };
    }

    /** Which face (0/1) is under an internal-pixel point, or -1. */
    faceAt(px, py) {
      const pv = this.pivot();
      const a = -this.angle();
      const dx = px - pv.x, dy = py - pv.y;
      const lx = pv.x + dx * Math.cos(a) - dy * Math.sin(a);
      const ly = pv.y + dx * Math.sin(a) + dy * Math.cos(a);
      for (let i = 0; i < this.faces.length; i++) {
        const c = this.faceCenter(i);
        const r = (150 * this.width) / this.srcW;
        if ((lx - c.x) ** 2 + (ly - c.y) ** 2 < r * r) return i;
      }
      return -1;
    }

    /** True if the point is roughly on the logo (for cursor feedback). */
    contains(px, py) {
      return Math.abs(px - this.cx) < this.width / 2 && Math.abs(py - this.cy) < this.height / 2;
    }

    /** Set an expression for a while: 'happy', 'surprised', 'annoyed', 'dizzy', 'look-down'... */
    react(mood, duration = 1.2) {
      this.mood = mood;
      this.moodTime = duration;
    }

    poke(i) {
      this.faces[i].poke = 0.7;
      this.swayBoost = 1.4;
    }

    update(dt, pointer, idleSeconds) {
      this.time += dt;
      this.swayBoost = Math.max(0, this.swayBoost - dt * 1.5);
      this.dizzy = Math.max(0, this.dizzy - dt);
      if (this.moodTime > 0) {
        this.moodTime -= dt;
        if (this.moodTime <= 0) this.mood = null;
      }
      const sleepTarget = idleSeconds > NT.Config.menu.idleSleepSeconds ? 1 : 0;
      this.sleepy += (sleepTarget - this.sleepy) * Math.min(1, dt * (sleepTarget ? 0.6 : 6));
      this.idleGlance -= dt;
      if (this.idleGlance < -6) this.idleGlance = rand(2, 4);

      this.faces.forEach((f, i) => {
        f.poke = Math.max(0, f.poke - dt);
        f.blinkTimer -= dt;
        if (f.blinkTimer <= 0) {
          f.blink = 0.14;
          f.blinkTimer = rand(2.2, 5.5);
          // the other face blinks a beat later, like it's copying
          const other = this.faces[1 - i];
          if (other && other.blinkTimer > 0.3 && Math.random() < 0.6) other.blinkTimer = 0.09;
        }
        f.blink = Math.max(0, f.blink - dt);
        let tx = 0, ty = 0;
        if (this.mood === 'look-down') ty = 1;
        else if (this.mood === 'look-up') ty = -1;
        else if (pointer && pointer.inside && idleSeconds < 4) {
          const c = this.faceCenter(i);
          const dx = pointer.x - c.x, dy = pointer.y - c.y;
          tx = Math.abs(dx) < 16 ? 0 : Math.sign(dx);
          ty = Math.abs(dy) < 14 ? 0 : Math.sign(dy);
        } else if (this.idleGlance > 0) {
          // the faces glance at each other when nobody is around
          tx = i === 0 ? 1 : -1;
        }
        f.look.x = tx;
        f.look.y = ty;
      });
    }

    _buildCache(w, h) {
      const c = NT.Sprite.canvas(w, h);
      const ctx = c.getContext('2d');
      // Downscale in halving steps for a clean result.
      let src = this.img, sw = this.srcW, sh = this.srcH;
      while (sw / 2 > w * 1.2) {
        const half = NT.Sprite.canvas(Math.ceil(sw / 2), Math.ceil(sh / 2));
        const hctx = half.getContext('2d');
        hctx.imageSmoothingEnabled = true;
        hctx.imageSmoothingQuality = 'high';
        hctx.drawImage(src, 0, 0, half.width, half.height);
        src = half;
        sw = half.width;
        sh = half.height;
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(src, 0, 0, w, h);
      // erase the original eyes and mouths; they are redrawn live
      const k = w / this.srcW;
      ctx.fillStyle = PAPER;
      for (const f of this.faces) {
        for (const e of f.eyes) ctx.fillRect(Math.floor((e[0] - 3) * k), Math.floor((e[1] - 3) * k), Math.ceil((e[2] + 6) * k), Math.ceil((e[3] + 6) * k));
        const m = f.mouth;
        ctx.fillRect(Math.floor((m[0] - 3) * k), Math.floor((m[1] - 3) * k), Math.ceil((m[2] + 6) * k), Math.ceil((m[3] + 6) * k));
      }
      this.cache = c;
      this.shadow = NT.Sprite.silhouette(c, 'rgba(14, 9, 18, 0.42)');
      this.cacheW = w;
    }

    /** Draw a face's features in logo source-pixel coordinates. */
    _drawFace(ctx, f) {
      const r = (x, y, w, h) => ctx.fillRect(x, y, w, h);
      const P = 22; // one "pixel" of the logo art
      let mood = this.mood;
      if (this.dizzy > 0) mood = 'dizzy';
      else if (f.poke > 0) mood = 'surprised';
      else if (!mood && this.sleepy > 0.6) mood = 'sleepy';
      const lx = f.look.x * 18, ly = f.look.y * 14;
      ctx.fillStyle = INK;
      for (const [ex, ey, ew, eh] of f.eyes) {
        const x = ex + lx, y = ey + ly;
        if (mood === 'dizzy') {
          const s = 11;
          for (let k = 0; k < 4; k++) {
            r(ex + k * s, ey + k * s, s, s);
            r(ex + (3 - k) * s, ey + k * s, s, s);
          }
        } else if (mood === 'sleepy' || f.blink > 0) {
          r(ex, ey + 26, ew, 12);
        } else if (mood === 'happy') {
          r(ex, ey + 11, 11, 33);
          r(ex + 33, ey + 11, 11, 33);
          r(ex + 6, ey, 32, 11);
        } else if (mood === 'surprised') {
          r(ex - 4, ey - 12, ew + 8, eh + 16);
          ctx.fillStyle = PAPER;
          r(ex + 8, ey - 2, 12, 12);
          ctx.fillStyle = INK;
        } else if (mood === 'annoyed') {
          r(x, y + 20, ew, eh - 20);
          r(x - 6, y + 4, ew + 12, 8);
        } else {
          r(x, y, ew, eh);
        }
      }
      const [mx, my, mw, mh] = f.mouth;
      if (mood === 'happy') {
        r(mx + P, my, mw - P * 2, mh);
        r(mx, my - P, P, mh);
        r(mx + mw - P, my - P, P, mh);
      } else if (mood === 'surprised') {
        r(mx + mw / 2 - 24, my - 18, 48, 48);
        ctx.fillStyle = PAPER;
        r(mx + mw / 2 - 12, my - 6, 24, 24);
        ctx.fillStyle = INK;
      } else if (mood === 'dizzy') {
        for (let k = 0; k < 5; k++) r(mx + k * 24, my + (k % 2 ? -10 : 0), 24, mh);
      } else if (mood === 'sleepy') {
        const s = 34 + Math.round(Math.sin(this.time * 2) * 8);
        r(mx + mw / 2 - s / 2, my - 8, s, s * 0.7);
      } else if (mood === 'annoyed') {
        r(mx + 10, my + 4, mw - 20, mh - 4);
      } else {
        r(mx, my, mw, mh);
      }
    }

    draw(ctx, view) {
      if (!this.visible || this.alpha <= 0) return;
      const s = view.scale;
      const w = Math.max(2, Math.round(this.width * s));
      const h = Math.max(2, Math.round(this.height * s));
      if (!this.cache || this.cacheW !== w) this._buildCache(w, h);
      const pv = this.pivot();
      const px = view.x + pv.x * s, py = view.y + pv.y * s;
      const left = (this.cx - this.width / 2 - pv.x) * s;
      const top = (this.cy - this.height / 2 - pv.y) * s;
      ctx.save();
      ctx.globalAlpha = clamp(this.alpha, 0, 1);
      ctx.translate(px, py);
      ctx.rotate(this.angle());
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(this.shadow, left, top + 4 * s);
      ctx.drawImage(this.cache, left, top);
      ctx.translate(left, top);
      ctx.scale(w / this.srcW, h / this.srcH);
      for (const f of this.faces) this._drawFace(ctx, f);
      ctx.restore();
    }
  }

  NT.Logo = Logo;
})(window.NT);
