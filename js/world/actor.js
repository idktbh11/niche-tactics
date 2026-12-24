/*
 * World actors and speech bubbles.
 *
 * Actor          - anything drawn in a scene with a depth (feet y by default).
 * CharacterActor - a CharacterSprite with animation, walking and blinking.
 * CritterActor   - frame-set animals (dogs, cats, chickens...).
 * SpeechBubble   - pixel speech bubble with typewriter text.
 */
(function (NT) {
  'use strict';

  const { rand } = NT.Utils;

  class Actor {
    constructor(scene, opts = {}) {
      this.scene = scene;
      this.x = opts.x || 0;
      this.y = opts.y || 0;
      this.z = opts.z === undefined ? null : opts.z;
      this.facing = opts.facing || 1;
      this.visible = true;
      this.name = opts.name || '';
      this.hitW = opts.hitW || 12;
      this.hitH = opts.hitH || 30;
      this.headroom = opts.headroom || 32;
      this.onClick = opts.onClick || null;
    }

    get depth() {
      return this.z !== null ? this.z : this.y;
    }

    contains(px, py) {
      return px >= this.x - this.hitW / 2 && px <= this.x + this.hitW / 2 && py >= this.y - this.hitH && py <= this.y + 1;
    }

    update() {}
    render() {}

    say(text, duration, opts) {
      return this.scene.say(this, text, duration, opts);
    }
  }

  class CharacterActor extends Actor {
    constructor(scene, appearance, opts = {}) {
      super(scene, Object.assign({ hitW: 12, hitH: 32, headroom: 34 }, opts));
      this.sprite = NT.Characters.create(appearance);
      this.anim = opts.anim || 'idle';
      this.idleAnim = opts.idleAnim || 'idle';
      this.walkAnim = opts.walkAnim || 'walk';
      this.speed = opts.speed || 18;
      this.animTime = Math.random() * 4;
      this.frameIndex = 0;
      this.once = false;
      this.fpsOverride = null;
      this.target = null;
      this.arrived = true;
      this.blinkTimer = rand(1, 4);
      this.blinking = 0;
      this.offsetY = 0;
      this.canBlink = opts.canBlink !== false;
      if (appearance.build === 'kid') this.headroom = 24;
      if (appearance.hat) this.headroom += 4;
    }

    play(anim, { restart = false, fps = null, once = false } = {}) {
      if (this.anim !== anim || restart) {
        this.anim = anim;
        this.animTime = 0;
        this.frameIndex = 0;
      }
      this.once = once;
      this.fpsOverride = fps;
      return this;
    }

    /** True when a play(..., { once: true }) animation reached its last frame. */
    get animDone() {
      const a = this.sprite.anim(this.anim);
      return this.once && this.animTime >= a.frames;
    }

    /** Walk to x (and optionally y, for moving between depth lanes). */
    walkTo(x, { anim = null, speed = null, y = null } = {}) {
      this.target = Math.round(x);
      this.targetY = y === null ? null : Math.round(y);
      this.arrived = false;
      this.walkSpeed = speed || this.speed;
      if (Math.abs(x - this.x) > 0.5) this.facing = x >= this.x ? 1 : -1;
      this.play(anim || this.walkAnim);
      return this;
    }

    stop() {
      this.target = null;
      this.arrived = true;
      this.play(this.idleAnim);
    }

    update(dt) {
      if (this.target !== null && !this.arrived) {
        const step = this.walkSpeed * dt;
        const dx = this.target - this.x;
        const dy = this.targetY == null ? 0 : this.targetY - this.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist <= step) {
          this.x = this.target;
          if (this.targetY != null) this.y = this.targetY;
          this.target = null;
          this.targetY = null;
          this.arrived = true;
          this.play(this.idleAnim);
        } else {
          this.x += (dx / dist) * step;
          this.y += (dy / dist) * step;
          if (Math.abs(dx) > 0.5) this.facing = Math.sign(dx);
        }
      }
      const a = this.sprite.anim(this.anim);
      // Walk cycles speed up with movement speed so feet don't slide.
      let fps = this.fpsOverride || a.fps;
      if (!this.arrived && (this.anim === 'walk' || this.anim === 'guardWalk' || this.anim === 'carry')) fps *= this.walkSpeed / 18;
      this.animTime += dt * fps;
      if (this.once) this.frameIndex = Math.min(a.frames - 1, Math.floor(this.animTime));
      else this.frameIndex = Math.floor(this.animTime) % a.frames;

      if (this.canBlink) {
        this.blinkTimer -= dt;
        if (this.blinkTimer <= 0) {
          this.blinking = 0.13;
          this.blinkTimer = rand(2, 5.5);
        }
        if (this.blinking > 0) this.blinking -= dt;
      }
    }

    render(ctx, ox, oy) {
      if (!this.visible) return;
      this.sprite.draw(ctx, this.anim, this.frameIndex, this.x + ox, this.y + oy + this.offsetY, this.facing, this.blinking > 0);
    }
  }

  class CritterActor extends Actor {
    constructor(scene, frameSets, opts = {}) {
      super(scene, Object.assign({ hitW: 14, hitH: 10, headroom: 12 }, opts));
      this.sets = frameSets;
      this.anim = opts.anim || Object.keys(frameSets)[0];
      this.fps = opts.fps || 4;
      this.animTime = Math.random() * 3;
      this.speed = opts.speed || 20;
      this.target = null;
      this.arrived = true;
      this.offsetY = 0;
      this.walkAnim = opts.walkAnim || 'walk';
      this.idleAnim = opts.idleAnim || this.anim;
    }

    play(anim, fps) {
      if (this.anim !== anim) this.animTime = 0;
      this.anim = anim;
      if (fps) this.fps = fps;
      return this;
    }

    walkTo(x, speed) {
      this.target = x;
      this.arrived = false;
      this.walkSpeed = speed || this.speed;
      this.facing = x >= this.x ? 1 : -1;
      if (this.sets[this.walkAnim]) this.play(this.walkAnim);
      return this;
    }

    update(dt) {
      if (this.target !== null && !this.arrived) {
        const step = this.walkSpeed * dt;
        const d = this.target - this.x;
        if (Math.abs(d) <= step) {
          this.x = this.target;
          this.target = null;
          this.arrived = true;
          if (this.sets[this.idleAnim]) this.play(this.idleAnim);
        } else {
          this.x += Math.sign(d) * step;
          this.facing = Math.sign(d);
        }
      }
      this.animTime += dt * this.fps;
    }

    frame() {
      const set = this.sets[this.anim];
      const list = this.facing >= 0 ? set.right : set.left;
      return list[Math.floor(this.animTime) % list.length];
    }

    render(ctx, ox, oy) {
      if (!this.visible) return;
      const f = this.frame();
      ctx.drawImage(f, Math.round(this.x - f.width / 2 + ox), Math.round(this.y - f.height + 1 + oy + this.offsetY));
    }
  }

  // ---------------------------------------------------------------------------

  const BUBBLE = { fill: '#f6f1e4', ink: '#1b1420', shade: '#d8cdb5' };

  class SpeechBubble {
    constructor(target, text, duration = 2.6, opts = {}) {
      this.target = target;
      this.text = text;
      this.duration = duration;
      this.time = 0;
      this.maxWidth = opts.maxWidth || 104;
      this.speed = opts.speed || 34;
      this.onChar = opts.onChar || null;
      this.below = !!opts.below;
      const font = NT.Fonts.small;
      this.lines = font.wrap(text, this.maxWidth);
      this.w = Math.max(...this.lines.map((l) => font.measureLine(l))) + 8;
      this.h = this.lines.length * 9 + 5;
      this.total = this.lines.join('').length;
      this.shown = 0;
    }

    get done() {
      return this.time >= this.duration;
    }

    update(dt) {
      this.time += dt;
      const target = Math.min(this.total, Math.floor(this.time * this.speed));
      if (target > this.shown && this.onChar) this.onChar(this.text.charAt(target - 1));
      this.shown = target;
    }

    anchor() {
      const t = this.target;
      return { x: t.x, y: t.y - (t.headroom || 32) - 3 };
    }

    render(ctx, ox, oy, bounds) {
      const font = NT.Fonts.small;
      const a = this.below ? { x: this.target.x, y: this.target.y } : this.anchor();
      let x = Math.round(a.x + ox - this.w / 2);
      const y = this.below ? Math.round(a.y + oy + 5) : Math.round(a.y + oy - this.h - 3);
      x = Math.max(bounds.x + 2, Math.min(bounds.x + bounds.w - this.w - 2, x));
      const tailX = Math.max(x + 3, Math.min(x + this.w - 5, Math.round(a.x + ox) - 1));
      // pop-in: tiny for the first frames
      if (this.time < 0.06) {
        ctx.fillStyle = BUBBLE.ink;
        ctx.fillRect(tailX - 1, this.below ? y : y + this.h - 3, 4, 4);
        return;
      }
      if (this.below) {
        ctx.fillStyle = BUBBLE.ink;
        ctx.fillRect(tailX + 1, y - 3, 1, 1);
        ctx.fillRect(tailX + 1, y - 2, 2, 1);
        ctx.fillRect(tailX, y - 1, 3, 2);
      }
      ctx.fillStyle = BUBBLE.ink;
      ctx.fillRect(x + 1, y, this.w - 2, this.h);
      ctx.fillRect(x, y + 1, this.w, this.h - 2);
      ctx.fillStyle = BUBBLE.fill;
      ctx.fillRect(x + 1, y + 1, this.w - 2, this.h - 2);
      ctx.fillStyle = BUBBLE.shade;
      ctx.fillRect(x + 1, y + this.h - 2, this.w - 2, 1);
      // tail
      if (this.below) {
        ctx.fillStyle = BUBBLE.fill;
        ctx.fillRect(tailX + 1, y, 1, 1);
      } else {
        ctx.fillStyle = BUBBLE.ink;
        ctx.fillRect(tailX, y + this.h - 1, 3, 2);
        ctx.fillRect(tailX + 1, y + this.h + 1, 2, 1);
        ctx.fillRect(tailX + 2, y + this.h + 2, 1, 1);
        ctx.fillStyle = BUBBLE.fill;
        ctx.fillRect(tailX + 1, y + this.h - 1, 1, 1);
      }
      // text (typewriter)
      let remaining = this.shown;
      this.lines.forEach((line, i) => {
        if (remaining <= 0) return;
        const part = line.slice(0, remaining);
        remaining -= line.length;
        font.draw(ctx, part, x + 4, y + 3 + i * 9, { color: BUBBLE.ink });
      });
    }
  }

  NT.Actor = Actor;
  NT.CharacterActor = CharacterActor;
  NT.CritterActor = CritterActor;
  NT.SpeechBubble = SpeechBubble;
})(window.NT);
