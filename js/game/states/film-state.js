/*
 * FilmState: the cutscenes that play like a film. Black bars top and bottom, shots cut together, the camera drifting
 * and pushing in over them, their own sounds - then on to wherever the story goes next. Hold [pause] to skip one.
 *
 *   params   { film (its name in NT.Films), slot (the save: who you are), next: { state, params } (where to after) }
 *   a film   js/game/films/: NT.Films[name] = { create(film) } -> { *play() }, the timeline (a coroutine). It cuts
 *            between shots (film.cut(shot)), moves the camera (film.cam: x, y, zoom - tween them), shakes it
 *            (film.shake), flashes (film.flashOf), fades (film.fadeTo), and plays sounds (film.sound(name, opts): the
 *            long ones get a group in opts, and every group's stopped when the film's over). film.t is how long it's
 *            been on; yield film.at(t) waits till then. film.vignette (0-1: the corners darkened) and film.drift (px:
 *            the camera moving a little by itself, as if it were held) are its look. film.say(line, sec) has someone
 *            say something (a line as a scene's line() gives it: { text, voice, dur }): you hear it, and its words come
 *            up in the black bar along the bottom while it's said (sec: how long they stay up, if not the line's dur -
 *            a recording that's mostly quiet after one word shouldn't leave its word up that long).
 *   a shot   { w, h (its stage, bigger than the screen where the camera moves over it), cam0 ({ x, y }: the stage point
 *            the camera starts on, where its layers line up), zoom0, layers: [...], enter(film), update(dt, film) }.
 *   a layer  { depth, draw(ctx, film) } - painted on a canvas of its own, every frame, then put on the screen where
 *            the camera says: depth 1 moves with the camera, more than 1 is in front of the stage (faster), less is
 *            behind it (slower). Or { image } (a canvas, or film -> canvas: nothing to paint). And: px (each of its
 *            pixels that many of the stage's: 2 for a close-up, its canvas half the size), w, h (its canvas, if not the
 *            stage's), ox, oy (where its top-left goes on the stage), blend ('lighter', 'multiply'...), alpha, hidden -
 *            each a number or film -> one. screen: true for one that doesn't move with the camera (a grade over it all).
 *   prepare  film.prepare([fn, ...]): painting to get done before it's wanted (frames for the caches), a slice of it
 *            every frame - most while the screen's black; yield film.ready() to wait for it all. film.clock() starts
 *            film.t again from 0.
 *
 * The camera works between pixels: the frame's put together twice, once on the game's 640x360 layer (pixels
 * snapped, for anything that reads it) and once at the screen's own size over the top of that (renderHiRes), so a
 * slow drift or a push-in glides instead of stepping a whole pixel at a time.
 */
(function (NT) {
  'use strict';

  const { Ease, clamp } = NT.Utils;
  const W = NT.Config.width, H = NT.Config.height;
  const BAR = 40; // the black bars (px each, top and bottom)

  /** 1D value noise (0-1), for the shake. */
  function noise1(x, seed) {
    const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
    return NT.Utils.hash2(i, seed) * (1 - u) + NT.Utils.hash2(i + 1, seed) * u;
  }

  /** The corners of the frame darkened, dithered (made once). */
  let vignetteCanvas = null;
  function vignette() {
    if (vignetteCanvas) return vignetteCanvas;
    const buf = new NT.PixelBuffer(W, H), black = NT.Color.toInt('#000000');
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const dx = (x + 0.5 - W / 2) / (W / 2), dy = (y + 0.5 - H / 2) / (H / 2);
        const d = Math.sqrt(dx * dx * 0.8 + dy * dy * 0.55);
        const k = clamp((d - 0.55) / 0.55, 0, 1) * 0.85;
        if (k > NT.PixelBuffer.bayer(x, y)) buf.set(x, y, black);
      }
    }
    return (vignetteCanvas = buf.toCanvas());
  }

  class FilmState {
    constructor(game) {
      this.game = game;
      this.canvases = [];
      this.shot = null;
    }

    enter(params) {
      const g = this.game;
      this.params = params;
      this.slot = params.slot;
      this.hero = new NT.Hero(params.slot);
      this.next = params.next || { state: 'menu', params: {} };
      this.t = 0;
      this.bars = 1;
      this.fade = 1; // (it opens on black: whatever came before faded out to it)
      this.fadeColor = '#000000';
      this.flash = 0;
      this.flashColor = '#ffffff';
      this.cam = { x: W / 2, y: H / 2, zoom: 1 };
      this.trauma = 0;
      this.shakeX = 0;
      this.shakeY = 0;
      this.shot = null;
      this.skipHold = 0;
      this.skipHint = 0;
      this.ending = false;
      this.done = false; // (the state's made once and kept: the last film's over-ness mustn't carry into this one)
      this.endScript = null;
      this.subtitle = null;
      this.groups = new Set();
      this.jobs = [];
      this.nextJobs = 0;
      this.vignette = 0; // (0-1: the corners darkened)
      this.drift = 0; // (px: the camera moving a little on its own, as if it were held)
      g.fade = 0; // (our own fade has it now)
      g.cursor.set('none');
      g.audio.voice.stop();
      const def = NT.Films[params.film];
      this.film = def.create(this);
      this.script = g.scripts.start(this.run());
    }

    exit() {
      const g = this.game;
      g.scripts.stop(this.script);
      g.scripts.stop(this.endScript);
      g.tweens.kill(this);
      g.tweens.kill(this.cam);
      this.silence(0.3);
      g.audio.voice.stop();
      if (this.film && this.film.exit) this.film.exit();
      this.shot = null;
    }

    *run() {
      yield* this.film.play();
      this.finish();
    }

    // --- what a film does ---------------------------------------------------------------------------

    /** Cut to a shot: the camera goes straight to where that shot has it. */
    cut(shot) {
      this.shot = shot;
      this.game.tweens.kill(this.cam);
      this.cam.x = shot.cam0.x;
      this.cam.y = shot.cam0.y;
      this.cam.zoom = shot.zoom0 || 1;
      if (shot.enter) shot.enter(this);
      return shot;
    }

    /** Wait till the film's been on `t` seconds (yield it). */
    at(t) {
      return () => this.t >= t;
    }

    /** Start the film's clock again (once what it needed is ready, say). */
    clock() {
      this.t = 0;
    }

    /** Painting to get done before it's wanted: a slice every frame (see update). */
    prepare(jobs) {
      this.jobs.push(...jobs);
    }

    /** Wait for everything prepare() was given (yield it). */
    ready() {
      return () => this.jobs.length === 0;
    }

    /** Move the camera: { x, y, zoom } over `seconds` (yield what comes back to wait for it). */
    move(to, seconds, ease = Ease.inOutSine) {
      return this.game.tweens.to(this.cam, to, seconds, { ease });
    }

    fadeTo(level, seconds, ease = Ease.inOutQuad) {
      this.game.tweens.kill(this, 'fade');
      return this.game.tweens.to(this, { fade: level }, seconds, { ease, tag: 'fade' });
    }

    /** A flash of light over the whole frame, gone in `seconds`. */
    flashOf(color, amount, seconds) {
      this.flashColor = color;
      this.flash = amount;
      this.game.tweens.kill(this, 'flash');
      this.game.tweens.to(this, { flash: 0 }, seconds, { ease: Ease.outQuad, tag: 'flash' });
    }

    /** Shake the camera (0-1; it settles by itself). Not if screen shake's turned off. */
    shake(amount) {
      this.trauma = Math.min(1, this.trauma + amount);
    }

    /** Someone says something: { text, voice, dur } - heard, and its words along the bottom (for sec, or dur). */
    say(line, sec = 0) {
      const g = this.game, text = String(line.text || '');
      const voice = line.voice ? g.audio.voice.play(line.voice, line.dur || 2) : null;
      this.subtitle = { text: text.replace(/\{[^}]*\}/g, ''), shake: /\{SHAKE\}/.test(text) ? 2 : /\{shake\}/.test(text) ? 1 : 0, t: 0, dur: sec || line.dur || 2, voice };
      return this.subtitle;
    }

    /** A sound: one with opts.group can be cut short, and is when the film ends. */
    sound(name, opts = {}) {
      if (opts.group) this.groups.add(opts.group);
      this.game.audio.play(name, opts);
    }

    silence(fade = 0.5) {
      for (const g of this.groups) this.game.audio.stop(g, fade);
      this.groups.clear();
    }

    /** It's over: on to whatever's next (black, so it can fade in from that). */
    finish() {
      const g = this.game;
      if (this.done) return;
      this.done = true;
      this.silence(0.4);
      g.audio.ambient(false);
      g.fadeColor = '#000000';
      g.fade = 1;
      g.states.change(this.next.state, this.next.params || {});
    }

    /** Held [pause] long enough: fade out and go. */
    skip() {
      const g = this.game, self = this;
      if (this.ending) return;
      this.ending = true;
      g.scripts.stop(this.script);
      this.silence(0.5);
      g.audio.voice.stop();
      this.subtitle = null;
      this.endScript = g.scripts.start((function* () {
        g.tweens.kill(self, 'fade');
        const out = g.tweens.to(self, { fade: 1 }, 0.5, { ease: Ease.inQuad, tag: 'fade' });
        yield () => out.done;
        yield 0.25;
        self.finish();
      })());
    }

    // --- the loop ------------------------------------------------------------------------------------

    update(dt) {
      const g = this.game;
      if (this.done) return;
      this.t += dt;
      this.skipHint = Math.max(0, this.skipHint - dt);
      if (!this.ending && g.input.isDown('pause')) {
        this.skipHold += dt;
        if (this.skipHold >= 1) this.skip();
      } else {
        this.skipHold = Math.max(0, this.skipHold - dt * 3);
      }
      // the shake: trauma squared, settling
      this.trauma = Math.max(0, this.trauma - dt * 1.6);
      const s = g.camera.shakeEnabled ? this.trauma * this.trauma * 9 : 0;
      this.shakeX = s ? (noise1(this.t * 30, 3) - 0.5) * 2 * s : 0;
      this.shakeY = s ? (noise1(this.t * 30, 9) - 0.5) * 2 * s : 0;
      // the camera, held: drifting a little
      if (this.drift) {
        this.shakeX += (noise1(this.t * 0.35, 21) - 0.5) * 2 * this.drift;
        this.shakeY += (noise1(this.t * 0.3, 27) - 0.5) * 2 * this.drift;
      }
      // what's to be painted: a slice of it, once a frame (the loop can run several updates in one) - a big slice
      // while the screen's black and nobody can see it stutter
      if (this.jobs.length) {
        const now = performance.now();
        if (now >= this.nextJobs) {
          const budget = this.fade > 0.98 ? 40 : 5;
          while (this.jobs.length && performance.now() - now < budget) this.jobs.shift()();
          this.nextJobs = performance.now() + 6;
        }
      }
      if (this.subtitle && (this.subtitle.t += dt) > this.subtitle.dur + 0.5) this.subtitle = null;
      if (this.shot && this.shot.update) this.shot.update(dt, this);
    }

    /** Each layer of the shot, painted on its own canvas for this frame. */
    paintLayers() {
      const shot = this.shot;
      if (!shot) return [];
      const out = [], val = (v, d) => (v == null ? d : typeof v === 'function' ? v(this) : v);
      shot.layers.forEach((L, i) => {
        if (val(L.hidden, false)) return;
        const px = L.px || 1;
        let c;
        if (L.image) {
          c = val(L.image);
          if (!c) return;
        } else {
          c = this.canvases[i];
          const w = L.w || Math.ceil(shot.w / px), h = L.h || Math.ceil(shot.h / px);
          if (!c || c.width !== w || c.height !== h) {
            c = this.canvases[i] = NT.Sprite.canvas(w, h);
            c.ctx = c.getContext('2d');
            c.ctx.imageSmoothingEnabled = false;
          }
          c.ctx.setTransform(1, 0, 0, 1, 0, 0);
          c.ctx.globalAlpha = 1;
          c.ctx.globalCompositeOperation = 'source-over';
          c.ctx.clearRect(0, 0, w, h);
          L.draw(c.ctx, this);
        }
        out.push({ canvas: c, depth: L.depth == null ? 1 : L.depth, ox: val(L.ox, 0), oy: val(L.oy, 0), px, blend: L.blend, alpha: val(L.alpha, 1), screen: !!L.screen });
      });
      return out;
    }

    /** Where a layer goes on the screen (in game pixels): its top-left, and how big it's drawn. */
    place(layer) {
      if (layer.screen) return { x: 0, y: 0, w: W, h: H };
      const shot = this.shot, cam = this.cam, z = cam.zoom, d = layer.depth;
      const cx = shot.cam0.x + (cam.x - shot.cam0.x) * d, cy = shot.cam0.y + (cam.y - shot.cam0.y) * d;
      return {
        x: W / 2 + (layer.ox - cx) * z + this.shakeX * d,
        y: H / 2 + (layer.oy - cy) * z + this.shakeY * d,
        w: layer.canvas.width * layer.px * z,
        h: layer.canvas.height * layer.px * z,
      };
    }

    /** Put the layers down, on the game's own layer (s 1) or the screen's (s its scale, from (x0, y0)). */
    composite(ctx, s, x0, y0, round) {
      for (const L of this.layers) {
        if (L.alpha <= 0) continue;
        const p = this.place(L);
        ctx.globalCompositeOperation = L.blend || 'source-over';
        ctx.globalAlpha = Math.min(1, L.alpha);
        const x = Math.round(x0 + p.x * s), y = Math.round(y0 + p.y * s);
        ctx.drawImage(L.canvas, x, y, Math.round(x0 + (p.x + p.w) * s) - x, Math.round(y0 + (p.y + p.h) * s) - y);
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }

    renderWorld(ctx) {
      this.layers = this.paintLayers();
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, W, H);
      this.composite(ctx, 1, 0, 0);
    }

    /** The same frame again, at the screen's own size: the camera between pixels. */
    renderHiRes(ctx, view) {
      if (!this.layers || !this.layers.length) return;
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = '#000000';
      ctx.fillRect(view.x, view.y, view.w, view.h);
      this.composite(ctx, view.scale, view.x, view.y);
    }

    renderUI(ctx) {
      const g = this.game, K = NT.UITheme.COLORS, font = NT.Fonts.small;
      if (this.vignette > 0.01) {
        ctx.globalAlpha = Math.min(1, this.vignette);
        ctx.drawImage(vignette(), 0, 0);
        ctx.globalAlpha = 1;
      }
      if (this.flash > 0.01) {
        ctx.save();
        ctx.globalAlpha = clamp(this.flash, 0, 1);
        ctx.fillStyle = this.flashColor;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }
      if (this.fade > 0) NT.Transitions.ditherFade(ctx, this.fade, this.fadeColor);
      const bar = Math.round(BAR * this.bars);
      if (bar > 0) {
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, W, bar);
        ctx.fillRect(0, H - bar, W, bar);
      }
      // what's being said, in the bar along the bottom (shaking, if it's said that way)
      const sub = this.subtitle;
      if (sub && bar > 12) {
        const a = Math.min(1, sub.t / 0.1, (sub.dur + 0.5 - sub.t) / 0.35);
        if (a > 0.02) {
          const j = (seed) => (sub.shake ? Math.round((noise1(this.t * 22, seed) - 0.5) * 2 * sub.shake) : 0);
          ctx.save();
          ctx.globalAlpha = a;
          font.draw(ctx, sub.text, W / 2 + j(41), H - Math.round(bar / 2) - 4 + j(47), { color: K.paper, align: 'center' });
          ctx.restore();
        }
      }
      // hold to skip (said at the start, and whenever a key's pressed)
      if (!this.ending && (this.t < 4 || this.skipHint > 0 || this.skipHold > 0)) {
        const key = NT.Keybinds.label(g.keybinds.get('pause')[0]);
        const x = W - 8, y = 14;
        font.draw(ctx, 'hold [' + key + '] to skip', x, y, { color: this.skipHold > 0 ? K.paper : '#6a6278', align: 'right' });
        if (this.skipHold > 0) {
          ctx.fillStyle = '#1c1824';
          ctx.fillRect(x - 60, y + 11, 60, 2);
          ctx.fillStyle = K.gold;
          ctx.fillRect(x - 60, y + 11, Math.round(60 * Math.min(1, this.skipHold)), 2);
        }
      }
    }

    // --- input ---------------------------------------------------------------------------------------

    key() {
      this.skipHint = 3;
    }

    pointerMove() {}
    pointerDown() {
      this.skipHint = 3;
    }
    pointerUp() {}
    wheel() {}
  }

  FilmState.BAR = BAR;
  NT.FilmState = FilmState;
  NT.Films = NT.Films || {};
})(window.NT);
