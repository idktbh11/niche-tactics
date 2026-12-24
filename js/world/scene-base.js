/*
 * BackgroundScene: base class for the animated main-menu environments (and,
 * later, real game locations).
 *
 * Subclasses implement:
 *   build()          pre-render static layers (runs once)
 *   setup()          spawn actors and start scripts (coroutines)
 *   tick(dt)         per-step logic (optional)
 *   renderBack(ctx, ox, oy)   layers behind actors
 *   renderFront(ctx, ox, oy)  foreground + lighting (optional)
 *
 * Everything sorts by depth, so actors walk behind/in front of props.
 */
(function (NT) {
  'use strict';

  const { Random, pick, rand } = NT.Utils;

  class BackgroundScene {
    constructor(game, meta = {}) {
      this.game = game;
      this.id = meta.id || 'scene';
      this.label = meta.label || this.id;
      this.w = NT.Config.width;
      this.h = NT.Config.height;
      this.time = 0;
      this.rng = new Random(meta.seed || 1337);
      this.drawables = [];
      this.actors = [];
      this.particles = new NT.ParticleSystem(600);
      this.scripts = new NT.Coroutines();
      this.bubbles = [];
      this.hotspots = [];
      this.pointer = { x: -999, y: -999 };
      // Colors used by the underground transition below this scene.
      this.ground = { kind: 'soil', top: ['#6b4a2e', '#5a3c25', '#4a3020'] };
    }

    init() {
      this.build();
      this.setup();
      return this;
    }

    build() {}
    setup() {}
    tick() {}
    renderBack() {}
    renderFront() {}

    get quality() {
      return this.game.quality;
    }

    sfx(name, opts) {
      if (this.game.audio) this.game.audio.play(name, opts);
    }

    // --- content -------------------------------------------------------------

    addActor(actor) {
      this.actors.push(actor);
      this.drawables.push(actor);
      return actor;
    }

    removeActor(actor) {
      this.actors = this.actors.filter((a) => a !== actor);
      this.drawables = this.drawables.filter((d) => d !== actor);
      this.bubbles = this.bubbles.filter((b) => b.target !== actor);
    }

    character(appearance, opts) {
      return this.addActor(new NT.CharacterActor(this, appearance, opts));
    }

    critter(frames, opts) {
      return this.addActor(new NT.CritterActor(this, frames, opts));
    }

    /** Static sprite sorted with actors. */
    sprite(canvas, x, y, depth, opts = {}) {
      const d = {
        depth,
        visible: true,
        x, y, canvas,
        render(ctx, ox, oy) {
          if (this.visible) ctx.drawImage(this.canvas, Math.round(this.x + ox), Math.round(this.y + oy));
        },
      };
      if (opts.list !== false) this.drawables.push(d);
      return d;
    }

    /** Custom draw callback sorted with actors. */
    drawable(depth, render) {
      const d = { depth, render };
      this.drawables.push(d);
      return d;
    }

    /** Clickable region (or actor) with a handler. */
    hotspot(target, onClick) {
      const h = typeof target.contains === 'function'
        ? { contains: (x, y) => target.contains(x, y), onClick }
        : { contains: (x, y) => x >= target.x && y >= target.y && x < target.x + target.w && y < target.y + target.h, onClick };
      this.hotspots.push(h);
      return h;
    }

    say(target, text, duration = 2.8, opts = {}) {
      if (this.bubbles.length >= 3) this.bubbles.shift();
      this.bubbles = this.bubbles.filter((b) => b.target !== target);
      const bubble = new NT.SpeechBubble(target, text, duration, opts);
      this.bubbles.push(bubble);
      return bubble;
    }

    /** Coroutine helper: start a looping NPC routine. */
    routine(genFn) {
      return this.scripts.start(genFn.call(this));
    }

    /** Run `events` (generator functions) at random intervals, never two at once. */
    director(events, minGap = 7, maxGap = 14) {
      const scene = this;
      this.scripts.start(function* () {
        yield rand(3, 6);
        let last = null;
        for (;;) {
          const choices = events.filter((e) => e !== last);
          const ev = pick(choices.length ? choices : events);
          last = ev;
          const co = scene.scripts.start(ev.call(scene));
          yield co;
          yield rand(minGap, maxGap);
        }
      });
    }

    // --- loop ------------------------------------------------------------------

    update(dt) {
      this.time += dt;
      this.particles.density = this.quality.particleDensity;
      this.scripts.update(dt);
      for (const a of this.actors) a.update(dt);
      this.particles.update(dt);
      for (const b of this.bubbles) b.update(dt);
      if (this.bubbles.some((b) => b.done)) this.bubbles = this.bubbles.filter((b) => !b.done);
      this.tick(dt);
    }

    render(ctx, ox = 0, oy = 0) {
      this.renderBack(ctx, ox, oy);
      this.drawables.sort((a, b) => (a.depth === undefined ? a.y : a.depth) - (b.depth === undefined ? b.y : b.depth));
      for (const d of this.drawables) d.render(ctx, ox, oy);
      this.particles.render(ctx, ox, oy, 0);
      this.renderFront(ctx, ox, oy);
      this.particles.render(ctx, ox, oy, 1);
      const bounds = { x: ox, y: oy, w: this.w, h: this.h };
      for (const b of this.bubbles) b.render(ctx, ox, oy, bounds);
    }

    // --- interaction -------------------------------------------------------------

    pointerMove(x, y) {
      this.pointer.x = x;
      this.pointer.y = y;
    }

    hotspotAt(x, y) {
      for (let i = this.hotspots.length - 1; i >= 0; i--) {
        if (this.hotspots[i].contains(x, y)) return this.hotspots[i];
      }
      return null;
    }

    /** Returns true if the click hit something in the scene. */
    click(x, y) {
      const h = this.hotspotAt(x, y);
      if (h) {
        h.onClick(x, y);
        return true;
      }
      return false;
    }
  }

  NT.BackgroundScene = BackgroundScene;
})(window.NT);
