/*
 * Background 2 - the hot desert. A long parallax panorama scrolls past a
 * sunburnt traveler who is having a very bad time.
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer, Critters, Palettes: P, Utils, DesertArt: A } = NT;
  const C = (h) => Color.toInt(h);
  const { rand, pick, chance, noise1, clamp, TAU } = Utils;

  const TILE = A.TILE;
  const HORIZON = 198;
  const FEET = 318;
  const WALKER_X = 150;
  const SAND = A.SAND;
  const SIGNS = ['water \u2192', 'water \u2190', 'lol', 'you are here', 'next oasis:\n400 mi', 'turn back', 'nice hat', 'the menu \u2191', 'still no water'];

  class DesertScene extends NT.BackgroundScene {
    constructor(game, meta) {
      super(game, Object.assign({ label: 'the hot desert', seed: 777 }, meta));
      this.ground = { kind: 'sand' };
      this.scroll = 0;
      this.speed = 0;
      this.targetSpeed = 9;
      this.objects = [];
      this.nextObjectX = 220;
      this.footprints = [];
      this.stepAcc = 0;
      this.stepSide = 0;
      this.mirage = null;
      this.tumble = null;
      this.signIndex = 0;
      this.nextSignAt = 380;
      this.cameo = null;
      this.flash = 0;
    }

    // --- static layers ---------------------------------------------------------------
    // (painted by NT.DesertArt, which the marifad desert you can walk through shares)

    build() {
      this.sky = A.sky(this.w, 300, HORIZON);
      this.layers = [
        { canvas: A.mesas({ top: 118, bottom: HORIZON + 4, colors: ['#9d7f9e', '#b293ae', '#c6a6bb', '#d8bcc6'], minH: 22, maxH: 58, seed: 3, gap: [30, 120] }), y: 118, factor: 0.04 },
        { canvas: A.mesas({ top: 140, bottom: 222, colors: ['#8a3e34', '#a85238', '#c46a44', '#e08a5a', '#f0a874'], minH: 26, maxH: 66, seed: 8, gap: [140, 360], strata: true }), y: 140, factor: 0.12 },
        { canvas: A.dunes({ top: 196, bottom: 300, base: 232, waves: [[2, 7], [5, 4], [11, 2]], seed: 5, tone: 0.88 }), y: 196, factor: 0.3 },
        { canvas: A.dunes({ top: 228, bottom: 312, base: 268, waves: [[3, 10], [7, 5], [13, 2]], seed: 9, tone: 0.95 }), y: 228, factor: 0.55 },
        { canvas: this.buildGround(), y: 288, factor: 1 },
      ];
      this.fgLip = A.dunes({ top: 330, bottom: 360, base: 346, waves: [[4, 5], [9, 3]], seed: 13, tone: 0.8 });
      this.hazeBuf = NT.Sprite.canvas(this.w, 290);
      this.sprites = {
        saguaros: [0, 1, 2, 3].map((i) => A.saguaro(i)),
        barrel: A.barrel(),
        pear: A.pear(),
        rocks: [0, 1, 2].map((i) => A.rock(i)),
        skull: A.skull(),
        bush: A.bush(),
        tumble: [0, 1, 2, 3].map((i) => A.tumbleweed(i)),
        oasis: A.oasis(),
        sun: A.sun(),
      };
      this.clouds = [
        { x: 40, y: 34, c: NT.Props.cloud(84, 16, 1, { light: '#ffffff', mid: '#fbf3e4', shade: '#efdcc4', dark: '#e2c8b0' }), v: 2.2 },
        { x: 330, y: 62, c: NT.Props.cloud(56, 12, 2, { light: '#ffffff', mid: '#fbf3e4', shade: '#efdcc4', dark: '#e2c8b0' }), v: 1.6 },
        { x: 520, y: 92, c: NT.Props.cloud(40, 10, 3, { light: '#ffffff', mid: '#fbf3e4', shade: '#efdcc4', dark: '#e2c8b0' }), v: 1.2 },
      ];
      // pre-seed the road ahead so the scene starts populated
      while (this.nextObjectX < this.w + 200) this.spawnObject();
    }

    buildGround() {
      const top = 288, h = 72;
      const buf = new PixelBuffer(TILE, h);
      const rng = new Utils.Random(21);
      const sand = SAND.map(C);
      const surf = (x) => 8 + Math.sin((TAU * 3 * x) / TILE) * 3 + Math.sin((TAU * 8 * x) / TILE + 1) * 1.5;
      for (let x = 0; x < TILE; x++) {
        const y0 = Math.round(surf(x));
        for (let y = y0; y < h; y++) {
          const d = y - y0;
          let k = d === 0 ? 5 : d < 3 ? 4 : 3;
          if (d > 30 && NT.PixelBuffer.bayer(x, y) < (d - 30) / 60) k = 2;
          buf.set(x, y, sand[k]);
        }
      }
      // long wavy wind ripples
      for (let r = 0; r < 26; r++) {
        let x = rng.int(0, TILE), y = rng.int(14, h - 4);
        const len = rng.int(20, 60);
        for (let k = 0; k < len; k++) {
          const yy = y + Math.round(Math.sin(k * 0.3) * 1);
          buf.set((x + k) % TILE, yy, sand[2]);
          buf.set((x + k) % TILE, yy - 1, sand[4]);
        }
      }
      for (let i = 0; i < 70; i++) {
        const x = rng.int(0, TILE - 2), y = rng.int(12, h - 2);
        buf.set(x, y, sand[rng.int(0, 1)]);
        if (rng.chance(0.5)) buf.set(x + 1, y, sand[5]);
      }
      return buf.toCanvas();
    }

    // --- world objects ---------------------------------------------------------------

    spawnObject() {
      const x = this.nextObjectX;
      const r = Math.random();
      let o;
      if (x >= this.nextSignAt) {
        const text = SIGNS[this.signIndex++ % SIGNS.length];
        o = { kind: 'sign', sprite: NT.Props.signBoard(text, { base: '#9a6a3a', posts: true }), y: FEET - 4 };
        this.nextSignAt = x + rand(700, 1100);
      } else if (r < 0.32) o = { kind: 'cactus', sprite: pick(this.sprites.saguaros), y: chance(0.5) ? FEET - 8 : FEET + 18 };
      else if (r < 0.45) o = { kind: 'cactus', sprite: this.sprites.barrel, y: FEET + rand(-6, 22) };
      else if (r < 0.55) o = { kind: 'cactus', sprite: this.sprites.pear, y: FEET + rand(-6, 22) };
      else if (r < 0.8) o = { kind: 'rock', sprite: pick(this.sprites.rocks), y: FEET + rand(-8, 26), lizard: chance(0.15) };
      else if (r < 0.9) o = { kind: 'skull', sprite: this.sprites.skull, y: FEET + rand(4, 24) };
      else o = { kind: 'bush', sprite: this.sprites.bush, y: FEET + rand(-6, 20) };
      o.wx = x;
      o.y = Math.round(o.y);
      this.objects.push(o);
      const d = {
        depth: o.y,
        render: (ctx, ox, oy) => this.drawObject(ctx, o, ox, oy),
        obj: o,
      };
      o.drawable = d;
      this.drawables.push(d);
      this.nextObjectX = x + rand(70, 170);
    }

    drawObject(ctx, o, ox, oy) {
      const sx = Math.round(o.wx - this.scroll);
      if (sx < -80 || sx > this.w + 40) return;
      const s = o.sprite;
      const x = sx - Math.floor(s.width / 2) + ox, y = o.y - s.height + 1 + oy;
      // hard shadow cast to the left (sun is up and to the right)
      ctx.fillStyle = 'rgba(138, 88, 50, 0.45)';
      ctx.fillRect(x - Math.round(s.width * 0.4), o.y - 1 + oy, Math.round(s.width * 0.9), 2);
      ctx.fillRect(x - Math.round(s.width * 0.2), o.y + oy + 1, Math.round(s.width * 0.6), 1);
      ctx.drawImage(s, x, y);
      if (o.lizard) {
        const lz = Critters.lizard();
        const set = Math.floor(this.time * 3) % 2 ? lz.pushup : lz.idle;
        ctx.drawImage(set.left[0], sx - 7 + ox, y - 3 + (Math.floor(this.time * 3) % 2 ? -1 : 0));
      }
    }

    // --- actors & scripts -----------------------------------------------------------------

    setup() {
      this.walker = this.character({
        build: 'normal', skin: '#e8a08a', hair: P.hair.brown, hairStyle: 'short', hat: 'straw', hatColor: '#d8b25a', hatBand: '#a9392f',
        top: P.cloth.cream, topStyle: 'tunic', bottom: P.cloth.tan, shoes: P.leather.brown, scarf: P.cloth.red, cape: '#c3a06b', blush: true,
      }, { x: WALKER_X, y: FEET, anim: 'trudge', idleAnim: 'idle' });
      this.hotspot(this.walker, () => {
        this.walker.say(pick(['water?', 'is that... a menu?', 'don\'t click me. click play.', 'it\'s so hot my pixels are sweating.', 'how long have i been walking?']), 2.4);
      });
      this.vultures = [0, 1].map((i) => ({ a: i * Math.PI, r: 30 + i * 14, cx: 476 + i * 20, cy: 132 - i * 10, speed: 0.45 - i * 0.08, flap: 0 }));
      this.hotspot({ contains: (x, y) => this.vultures.some((v) => Math.abs(x - this.vultureX(v)) < 10 && Math.abs(y - this.vultureY(v)) < 6) }, () => {
        this.sfx('pop');
        this.say({ x: this.vultures[0].cx, y: this.vultures[0].cy - 6, headroom: 0 }, '*patiently circles*', 1.8);
      });
      this.hotspot({ x: 536, y: 28, w: 46, h: 46 }, () => {
        this.flash = 0.25;
        this.sfx('alert');
        this.walker.say('don\'t look at the sun!', 1.8);
      });
      this.hotspot({ contains: (x, y) => this.objects.some((o) => o.kind === 'cactus' && Math.abs(x - (o.wx - this.scroll)) < 8 && y < o.y && y > o.y - o.sprite.height) }, (x, y) => {
        this.sfx('boop');
        for (let i = 0; i < 4; i++) this.particles.spawn({ x, y, vx: rand(-30, 30), vy: rand(-30, -5), ay: 80, life: 0.5, color: '#84c060', force: true });
        this.say({ x, y: y - 4, headroom: 0 }, pick(['ouch.', 'it\'s a cactus.', 'pointy.']), 1.4);
      });

      const scene = this;
      this.routine(function* () {
        yield 2;
        for (;;) {
          yield rand(8, 13);
          if (scene.busy) continue;
          const r = Math.random();
          if (r < 0.4) yield* scene.wipeBrow();
          else if (r < 0.7) yield* scene.canteen();
          else scene.walker.say(pick(['so... hot...', 'i can hear colors.', 'one more dune...', 'the sand is... also hot.']), 2.4);
        }
      });
      this.director([this.eventMirage, this.eventTumbleweed, this.eventCameo, this.eventVulture], 14, 22);
    }

    *wipeBrow() {
      const w = this.walker;
      this.targetSpeed = 0;
      w.play('wipeBrow');
      for (let i = 0; i < 6; i++) this.particles.spawn({ x: w.x + 3, y: FEET - 30, vx: rand(-18, 18), vy: rand(-30, -10), ay: 120, life: 0.7, color: '#a8e0ff', force: true });
      yield 1.8;
      w.say(pick(['phew.', 'is it hot or is it just the whole desert?']), 1.8);
      yield 1.2;
      w.play('trudge');
      this.targetSpeed = 9;
    }

    *canteen() {
      const w = this.walker;
      this.targetSpeed = 0;
      w.play('canteen');
      yield 1.3;
      this.particles.spawn({ x: w.x + 6, y: FEET - 38, vy: 20, ay: 160, life: 0.6, color: '#a8e0ff', force: true, floor: FEET - 22 });
      yield 0.45;
      this.sfx('ding');
      yield 0.6;
      w.play('shrug');
      w.say('...one drop.', 1.8);
      yield 2;
      w.play('trudge');
      this.targetSpeed = 9;
    }

    *eventMirage() {
      const w = this.walker;
      this.busy = true;
      this.mirage = { x: 560, y: 240, alpha: 0, time: 0 };
      yield 1.8;
      this.targetSpeed = 0;
      w.play('idle');
      this.say(w, '!', 1);
      this.sfx('alert');
      yield 1;
      w.say('WATER!!', 1.4);
      yield 0.8;
      w.play('run');
      this.targetSpeed = 46;
      yield 2.6;
      this.mirage.fading = true;
      yield 1.2;
      this.targetSpeed = 0;
      w.play('shrug');
      yield 0.5;
      w.say('...of course.', 2);
      yield 2.2;
      this.mirage = null;
      w.play('trudge');
      this.targetSpeed = 9;
      this.busy = false;
    }

    *eventTumbleweed() {
      const w = this.walker;
      this.busy = true;
      this.tumble = { x: this.w + 20, y: FEET, vy: 0, frame: 0 };
      yield () => this.tumble.x < w.x + 10;
      this.sfx('thud');
      this.game.camera.shake(0.1);
      w.play('jump', { restart: true, once: true });
      w.say('oof.', 1.2);
      for (let i = 0; i < 6; i++) this.particles.spawn({ x: w.x, y: FEET - 4, vx: rand(-30, 30), vy: rand(-30, -5), ay: 100, life: 0.6, color: SAND[4], force: true });
      yield 1.2;
      w.play('trudge');
      yield () => !this.tumble || this.tumble.x < -30;
      this.tumble = null;
      this.busy = false;
    }

    *eventCameo() {
      this.busy = true;
      this.cameo = this.character({
        skin: P.skin.tan, hair: P.hair.black, hairStyle: 'messy', hat: 'bandana', hatColor: P.cloth.red, hatBand: P.cloth.white,
        top: P.cloth.red, topStyle: 'shirt', shortSleeves: true, bottom: P.cloth.navy, shoes: P.leather.black,
      }, { x: -20, y: 262, anim: 'run', speed: 120, z: 262 });
      this.cameo.walkTo(this.w + 30, { anim: 'run', speed: 120 });
      yield 0.7;
      this.cameo.say('can\'t stop! wrong background!', 1.6);
      yield () => this.cameo.arrived;
      this.removeActor(this.cameo);
      this.cameo = null;
      this.walker.say('...show-off.', 2);
      yield 2;
      this.busy = false;
    }

    *eventVulture() {
      const v = this.vultures[0];
      this.walker.say('not yet, buddy.', 2.2);
      v.speed *= 1.6;
      yield 2.4;
      this.say({ x: this.vultureX(v), y: this.vultureY(v) - 4, headroom: 0 }, '...', 1.5);
      yield 2;
      v.speed /= 1.6;
    }

    vultureX(v) {
      return Math.round(v.cx + Math.cos(v.a) * v.r * 1.6);
    }

    vultureY(v) {
      return Math.round(v.cy + Math.sin(v.a) * v.r * 0.45);
    }

    // --- per-frame -------------------------------------------------------------------------

    tick(dt) {
      this.speed += (this.targetSpeed - this.speed) * Math.min(1, dt * 4);
      const moved = this.speed * dt;
      this.scroll += moved;
      while (this.nextObjectX < this.scroll + this.w + 120) this.spawnObject();
      // drop objects that scrolled away
      if (this.objects.length && this.objects[0].wx < this.scroll - 120) {
        const gone = this.objects.shift();
        this.drawables = this.drawables.filter((d) => d !== gone.drawable);
      }
      // footprints
      if (this.speed > 2) {
        this.stepAcc += moved;
        const stride = this.speed > 30 ? 10 : 6;
        if (this.stepAcc > stride) {
          this.stepAcc = 0;
          this.stepSide ^= 1;
          this.footprints.push({ wx: this.scroll + WALKER_X - 2 + this.stepSide * 3, y: FEET + this.stepSide, age: 0 });
          if (this.footprints.length > 60) this.footprints.shift();
        }
      }
      for (const f of this.footprints) f.age += dt;
      this.vultures.forEach((v) => {
        v.a += dt * v.speed;
      });
      if (this.mirage) {
        this.mirage.time += dt;
        this.mirage.x -= this.speed * dt * 0.3;
        this.mirage.alpha = this.mirage.fading ? Math.max(0, this.mirage.alpha - dt * 1.2) : Math.min(1, this.mirage.alpha + dt * 0.8);
      }
      if (this.tumble) {
        const t = this.tumble;
        t.x -= (70 + this.speed) * dt;
        t.vy += 300 * dt;
        t.y += t.vy * dt;
        if (t.y > FEET) {
          t.y = FEET;
          t.vy = -rand(60, 110);
        }
        t.frame += dt * 10;
      }
      this.flash = Math.max(0, this.flash - dt);
      for (const c of this.clouds) {
        if (!this.quality.ambient) continue;
        c.x -= dt * (c.v + this.speed * 0.02);
        if (c.x < -c.c.width) c.x = this.w + rand(10, 80);
      }
      // blowing sand
      if (this.quality.ambient && Math.random() < dt * 14) {
        this.particles.spawn({ x: this.w + 4, y: rand(290, 360), vx: -rand(70, 130), vy: rand(-6, 6), life: rand(3, 6), color: pick([SAND[4], SAND[5], SAND[3]]), layer: 1 });
      }
      // sweat drops while walking
      if (this.walker.anim === 'trudge' && Math.random() < dt * 0.8) {
        this.particles.spawn({ x: this.walker.x + 4, y: FEET - 30, vx: rand(5, 15), vy: -10, ay: 120, life: 0.6, color: '#a8e0ff' });
      }
    }

    drawLayer(ctx, layer, ox, oy) {
      const off = Math.round((this.scroll * layer.factor) % TILE);
      const x = -off + ox;
      ctx.drawImage(layer.canvas, x, layer.y + oy);
      if (x + TILE < this.w) ctx.drawImage(layer.canvas, x + TILE, layer.y + oy);
    }

    renderBack(ctx, ox, oy) {
      const fx = this.quality.effects;
      // far layers go through a buffer so the heat haze can wobble them
      const hb = this.hazeBuf;
      const h = hb.getContext('2d');
      h.drawImage(this.sky, 0, 0);
      h.drawImage(this.sprites.sun, 548 - 46, 52 - 46);
      for (const c of this.clouds) h.drawImage(c.c, Math.round(c.x), c.y);
      for (let i = 0; i < 3; i++) this.drawLayer(h, this.layers[i], 0, 0);
      if (this.mirage) this.drawMirage(h);
      if (fx) {
        ctx.drawImage(hb, 0, 0, this.w, 170, ox, oy, this.w, 170);
        for (let y = 170; y < 290; y += 2) {
          const dx = Math.round(Math.sin(y * 0.45 + this.time * 5) * (y > 186 && y < 260 ? 1.4 : 0.6));
          ctx.drawImage(hb, 0, y, this.w, 2, dx + ox, y + oy, this.w, 2);
          if (dx > 0) ctx.drawImage(hb, 0, y, 1, 2, ox, y + oy, dx, 2);
          else if (dx < 0) ctx.drawImage(hb, this.w - 1, y, 1, 2, this.w + dx + ox, y + oy, -dx, 2);
        }
      } else {
        ctx.drawImage(hb, ox, oy);
      }
      // vultures circling below the sun
      const vul = Critters.vulture();
      for (const v of this.vultures) {
        const glide = Math.sin(v.a * 3) > -0.7;
        const frame = glide ? vul.fly.right[1] : vul.fly.right[Math.floor(this.time * 6) % 2];
        ctx.drawImage(frame, this.vultureX(v) - 9 + ox, this.vultureY(v) - 3 + oy);
      }
      this.drawLayer(ctx, this.layers[3], ox, oy);
      this.drawLayer(ctx, this.layers[4], ox, oy);
      // footprints in the sand
      for (const f of this.footprints) {
        const sx = Math.round(f.wx - this.scroll);
        if (sx < -4 || sx > this.w || f.age > 14) continue;
        if (f.age > 9 && NT.PixelBuffer.bayer(sx, f.y) < (f.age - 9) / 5) continue;
        ctx.fillStyle = '#c08850';
        ctx.fillRect(sx + ox, f.y + oy, 3, 1);
        ctx.fillStyle = '#f6d79c';
        ctx.fillRect(sx + ox, f.y + 1 + oy, 3, 1);
      }
      if (this.tumble) {
        const t = this.tumble;
        ctx.fillStyle = 'rgba(138, 88, 50, 0.4)';
        ctx.fillRect(Math.round(t.x) - 5 + ox, FEET + oy, 10, 2);
        const fr = this.sprites.tumble[Math.floor(t.frame) % 4];
        ctx.drawImage(fr, Math.round(t.x) - 7 + ox, Math.round(t.y) - 14 + oy);
      }
    }

    drawMirage(h) {
      const m = this.mirage;
      if (m.alpha <= 0) return;
      const o = this.sprites.oasis;
      const level = Math.round(m.alpha * 16);
      // shimmer: draw rows with small offsets, dithered by alpha
      for (let y = 0; y < o.height; y += 2) {
        const dx = Math.round(Math.sin(y * 0.8 + m.time * 7) * 1.5);
        h.save();
        h.globalAlpha = level / 16;
        h.drawImage(o, 0, y, o.width, 2, Math.round(m.x) + dx, m.y + y, o.width, 2);
        h.restore();
      }
    }

    renderFront(ctx, ox, oy) {
      ctx.drawImage(this.fgLip, -Math.round((this.scroll * 1.35) % TILE) + ox, 330 + oy);
      const x2 = -Math.round((this.scroll * 1.35) % TILE) + TILE;
      if (x2 < this.w) ctx.drawImage(this.fgLip, x2 + ox, 330 + oy);
      if (this.quality.effects) {
        // warm glare from the sun
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.06 + Math.sin(this.time * 0.7) * 0.015;
        ctx.fillStyle = '#ffcf80';
        ctx.fillRect(ox, oy, this.w, this.h);
        ctx.restore();
      }
      if (this.flash > 0) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, this.flash * 3);
        ctx.fillStyle = '#fffbe8';
        ctx.fillRect(ox, oy, this.w, this.h);
        ctx.restore();
      }
    }
  }

  NT.Backgrounds.register('desert', DesertScene, { label: 'the hot desert' });
})(window.NT);
