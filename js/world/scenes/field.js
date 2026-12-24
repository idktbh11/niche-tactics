/*
 * Background 3 - a windy grass field. Someone is sprinting through it at full
 * speed, and the world rushes past in layers.
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer, Critters, Palettes: P, Utils } = NT;
  const C = (h) => Color.toInt(h);
  const { rand, pick, chance, clamp, TAU } = Utils;

  const TILE = 1280;
  const HORIZON = 206;
  const FEET = 322;
  const RUNNER_X = 176;
  const RUN_SPEED = 52;
  const LEAF = ['#1d4426', '#2a6232', '#3d823c', '#5ea44a', '#8cc85e', '#b4e07a'];
  const GRASS = ['#2c5e2c', '#3f7e36', '#58a044', '#7cc054', '#a2d86c'];

  class FieldScene extends NT.BackgroundScene {
    constructor(game, meta) {
      super(game, Object.assign({ label: 'the windy field', seed: 9090 }, meta));
      this.ground = { kind: 'soil' };
      this.scroll = 0;
      this.speed = RUN_SPEED;
      this.objects = [];
      this.nextObjectX = 180;
      this.trees = [];
      this.nextTreeX = 0;
      this.tufts = [];
      this.butterflies = [];
      this.birds = null;
      this.hurdle = null;
      this.goose = null;
      this.rabbit = null;
      this.jumpT = -1;
      this.balloon = { x: 520, y: 70, t: 0 };
    }

    build() {
      this.sky = this.buildSky();
      this.layers = [
        { canvas: this.buildMountains(), y: 116, factor: 0.03 },
        { canvas: this.buildHills({ top: 160, bottom: 250, base: 214, waves: [[2, 10], [5, 5], [9, 2]], seed: 2, colors: ['#5e9a78', '#6eaa80', '#82ba8a', '#98c896'], trees: 26, treeColor: '#4a8268' }), y: 160, factor: 0.08 },
        { canvas: this.buildHills({ top: 196, bottom: 290, base: 244, waves: [[3, 12], [6, 6], [11, 3]], seed: 4, colors: ['#3f8040', '#4f9446', '#62a84e', '#7cbc5c'], trees: 18, treeColor: '#2f6634', hedges: true }), y: 196, factor: 0.2 },
        { canvas: this.buildHills({ top: 246, bottom: 310, base: 276, waves: [[4, 7], [9, 4]], seed: 6, colors: ['#36743a', '#448a40', '#56a04a', '#6eb658'] }), y: 246, factor: 0.45 },
        { canvas: this.buildGround(), y: 292, factor: 1 },
      ];
      this.treeSprites = [0, 1, 2, 3].map((i) => this.makeTree(i));
      this.tuftSprites = [0, 1, 2].map((v) => [-2, -1, 0, 1, 2].map((b) => this.makeTuft(v, b)));
      this.flowerSprites = ['#e8504a', '#f2c84a', '#f4f0e8', '#a874e0', '#f088b8'].map((c) => [-1, 0, 1].map((b) => this.makeFlower(c, b)));
      this.windmill = this.makeWindmill();
      this.castle = this.makeCastle();
      this.sun = this.makeSun();
      this.balloonSprite = this.makeBalloon();
      this.logSprite = this.makeLog();
      this.fenceSprite = this.makeFence();
      this.stoneSprite = NT.Sprite.fromTemplate('..sSSs..|.sSZSSs.|sSSSSSSs|.ssssss.', { s: '#7a7468', S: '#a8a294', Z: '#d0cabc' }, { outline: '#4a463e' });
      this.clouds = [
        { x: 30, y: 26, c: NT.Props.cloud(118, 34, 11), v: 3 },
        { x: 250, y: 64, c: NT.Props.cloud(80, 26, 12), v: 4.5 },
        { x: 470, y: 108, c: NT.Props.cloud(64, 20, 13), v: 2.4 },
        { x: 640, y: 40, c: NT.Props.cloud(96, 28, 14), v: 3.6 },
      ];
      this.grazers = [];
      for (let i = 0; i < 7; i++) {
        this.grazers.push({ wx: i * 190 + rand(0, 80), y: 252 + rand(0, 10), kind: chance(0.6) ? 'sheep' : 'cow', t: rand(0, 5), eat: chance(0.5) });
      }
      for (let i = 0; i < 70; i++) this.tufts.push({ wx: rand(0, TILE), y: chance(0.5) ? rand(300, 312) : rand(334, 352), v: Utils.randInt(0, 2), flower: chance(0.3) ? Utils.randInt(0, 4) : -1 });
      while (this.nextTreeX < this.w * 1.2) this.spawnTree();
      while (this.nextObjectX < this.w + 200) this.spawnObject();
      for (let i = 0; i < 4; i++) this.butterflies.push(this.newButterfly(rand(0, this.w)));
    }

    // --- static art --------------------------------------------------------------------

    buildSky() {
      const buf = new PixelBuffer(this.w, 300);
      buf.gradientV(0, 0, this.w, HORIZON, ['#3a82dc', '#58a0ea', '#82bef2', '#b6dcf6', '#e2f2f2'].map(C), [0, 0.35, 0.6, 0.82, 1]);
      buf.rect(0, HORIZON, this.w, 300 - HORIZON, C('#9cc890'));
      return buf.toCanvas();
    }

    makeSun() {
      const r = 34;
      const buf = new PixelBuffer(r * 2, r * 2);
      for (let y = 0; y < r * 2; y++) {
        for (let x = 0; x < r * 2; x++) {
          const d = Math.hypot(x + 0.5 - r, y + 0.5 - r);
          const b = NT.PixelBuffer.bayer(x, y);
          if (d < 11) buf.set(x, y, C(d < 9 ? '#fffef6' : '#fff6cc'));
          else if (d < 17 && b < (17 - d) / 7) buf.set(x, y, C('#fff4c0'));
          else if (d < 34 && b < ((34 - d) / 17) * 0.25) buf.set(x, y, C('#f6fbe8'));
        }
      }
      return buf.toCanvas();
    }

    buildMountains() {
      const h = 96;
      const buf = new PixelBuffer(TILE, h);
      const rng = new Utils.Random(1);
      const rock = ['#6a7aa6', '#7a8ab6', '#8e9cc4', '#a6b2d2'].map(C);
      const snow = [C('#dfe8f4'), C('#f4f8fc')];
      let x = -40;
      while (x < TILE + 40) {
        const w = rng.int(110, 220), peak = rng.int(30, 80);
        const px = x + w / 2 + rng.int(-20, 20);
        for (let xx = Math.floor(x); xx < x + w; xx++) {
          if (xx < 0 || xx >= TILE) continue;
          const t = Math.abs(xx - px) / (w / 2);
          const top = Math.round(h - peak * Math.max(0, 1 - t) - Math.sin(xx * 0.3) * 1.5);
          for (let y = Math.max(0, top); y < h; y++) {
            const lit = xx < px;
            let c = lit ? rock[2] : rock[1];
            if (y - top < 2) c = lit ? rock[3] : rock[2];
            if (y - top < peak * 0.28 && y < h - peak * 0.55) c = lit ? snow[1] : snow[0];
            if (y > h - 14 && NT.PixelBuffer.bayer(xx, y) < (y - (h - 14)) / 16) c = rock[0];
            buf.set(xx, y, c);
          }
        }
        x += w * rng.range(0.55, 0.85);
      }
      return buf.toCanvas();
    }

    buildHills({ top, bottom, base, waves, seed, colors, trees = 0, treeColor, hedges }) {
      const h = bottom - top;
      const buf = new PixelBuffer(TILE, h);
      const rng = new Utils.Random(seed);
      const col = colors.map(C);
      const phases = waves.map(() => rng.range(0, TAU));
      const height = (x) => base - top - waves.reduce((s, [k, a], i) => s + a * Math.sin((TAU * k * x) / TILE + phases[i]), 0);
      for (let x = 0; x < TILE; x++) {
        const y0 = Math.round(height(x));
        const slope = height(x + 2) - height(x - 2);
        for (let y = Math.max(0, y0); y < h; y++) {
          const d = y - y0;
          let L = 1.6 - clamp(slope * 0.25, -0.8, 0.8) - d / 26;
          if (d === 0) L += 1;
          let k = Math.floor(L);
          if (L - k > NT.PixelBuffer.bayer(x, y)) k++;
          buf.set(x, y, col[clamp(k, 0, col.length - 1)]);
        }
      }
      if (hedges) {
        for (let i = 0; i < 9; i++) {
          const x0 = rng.int(0, TILE - 120), len = rng.int(40, 120), dy = rng.int(8, 30);
          for (let x = x0; x < x0 + len; x++) {
            const y = Math.round(height(x)) + dy;
            if (y < h - 1) {
              buf.set(x, y, C(treeColor));
              buf.set(x, y - 1, C(Color.shade(treeColor, 0.08)));
            }
          }
        }
      }
      for (let i = 0; i < trees; i++) {
        const tx = rng.int(4, TILE - 8);
        const ty = Math.round(height(tx)) + rng.int(1, 8);
        const r = rng.int(2, 4);
        buf.ellipse(tx, ty - r, r, r + 0.5, C(treeColor));
        buf.set(tx - 1, ty - r - 1, C(Color.shade(treeColor, 0.1)));
        buf.vline(tx, ty - 1, ty + 1, C('#5a4632'));
      }
      return buf.toCanvas();
    }

    buildGround() {
      const h = 68;
      const buf = new PixelBuffer(TILE, h);
      const rng = new Utils.Random(31);
      const g = GRASS.map(C);
      const pathTop = FEET - 292 - 8, pathBot = FEET - 292 + 8;
      for (let x = 0; x < TILE; x++) {
        const edgeA = pathTop + Math.round(Math.sin(x * 0.11) * 1 + Math.sin(x * 0.037) * 1);
        const edgeB = pathBot + Math.round(Math.sin(x * 0.09 + 2) * 1);
        for (let y = 0; y < h; y++) {
          let c;
          if (y >= edgeA && y <= edgeB) {
            const d = Math.min(y - edgeA, edgeB - y);
            c = d === 0 ? C('#8a6440') : d < 2 ? C('#a07a4c') : C('#b48a58');
            if (y === edgeA + 1) c = C('#ccaa78');
          } else {
            const far = y < edgeA ? (edgeA - y) / 20 : 0;
            let k = y < edgeA ? 2 + (far > 0.5 ? 1 : 0) : 2 - ((y - edgeB) > 18 ? 1 : 0);
            if (NT.PixelBuffer.bayer(x, y) < 0.2) k = Math.max(0, k - 1);
            c = g[clamp(k, 0, 4)];
          }
          buf.set(x, y, c);
        }
      }
      // pebbles on the path, short grass marks everywhere else
      for (let i = 0; i < 140; i++) {
        const x = rng.int(0, TILE - 2), y = rng.int(pathTop + 2, pathBot - 1);
        buf.set(x, y, C('#8a6440'));
        buf.set(x + 1, y, C('#d8bc8c'));
      }
      for (let i = 0; i < 900; i++) {
        const x = rng.int(0, TILE - 1), y = rng.int(0, h - 1);
        if (y >= pathTop - 1 && y <= pathBot + 1) continue;
        buf.set(x, y, g[rng.chance(0.5) ? 3 : 1]);
        buf.set(x, y - 1, g[rng.chance(0.5) ? 4 : 2]);
      }
      return buf.toCanvas();
    }

    makeTree(seed) {
      const rng = new Utils.Random(500 + seed);
      const W = 64, H = 78;
      const frames = [];
      const leaf = LEAF.map(C);
      const bark = ['#3e2a1c', '#5a3e28', '#7a5636'].map(C);
      const r0 = rng.int(18, 24);
      const blobs = [];
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI - Math.PI;
        blobs.push([32 + Math.cos(a) * r0 * 0.8 + rng.range(-3, 3), 34 + Math.sin(a) * r0 * 0.6 + rng.range(-2, 2), rng.range(9, 13)]);
      }
      blobs.push([32, 30, r0 * 0.7]);
      for (const sway of [-1, 0, 1]) {
        const buf = new PixelBuffer(W, H);
        // trunk with bark lines
        for (let y = 40; y < H; y++) {
          const w = y > H - 6 ? 9 : 6;
          for (let x = 0; x < w; x++) {
            const xx = 32 - Math.floor(w / 2) + x;
            buf.set(xx, y, x === 0 ? bark[0] : x === w - 1 ? bark[1] : (x + y) % 5 === 0 ? bark[0] : bark[1 + (x === 1 ? 1 : 0)]);
          }
        }
        buf.line(32, 52, 22, 40, bark[1]);
        buf.line(33, 50, 42, 42, bark[1]);
        // canopy: clustered blobs, each lit from the upper left
        for (const [bx, by, br] of blobs) {
          const shift = Math.round(sway * (1 - by / 60) * 2);
          for (let y = Math.floor(by - br); y <= by + br; y++) {
            for (let x = Math.floor(bx - br); x <= bx + br; x++) {
              const dx = (x + 0.5 - bx) / br, dy = (y + 0.5 - by) / br;
              const d = dx * dx + dy * dy;
              if (d > 1) continue;
              const light = 0.55 - dx * 0.35 - dy * 0.45 + (1 - d) * 0.3;
              let k = Math.floor(light * 5);
              if (light * 5 - k > NT.PixelBuffer.bayer(x, y)) k++;
              buf.set(x + shift, y, leaf[clamp(k, 0, 5)]);
            }
          }
        }
        // leaf texture
        for (let i = 0; i < 70; i++) {
          const x = rng.int(6, W - 6), y = rng.int(8, 54);
          const c = buf.get(x, y);
          if (c && c !== leaf[0]) buf.set(x, y, leaf[Math.max(0, LEAF.findIndex((l) => C(l) === c) - 1)]);
        }
        buf.outline((n) => Color.darkenInt(n, 0.45));
        frames.push(buf.toCanvas());
      }
      return frames;
    }

    makeTuft(variant, bend) {
      const rng = new Utils.Random(40 + variant);
      const buf = new PixelBuffer(16, 14);
      const g = GRASS.map(C);
      const blades = 4 + variant;
      for (let i = 0; i < blades; i++) {
        const x = 2 + i * 2 + rng.int(0, 1);
        const hgt = rng.int(6, 12);
        const tipX = x + Math.round(bend * hgt / 7);
        buf.line(x, 13, tipX, 13 - hgt, g[i % 2 ? 2 : 1]);
        buf.set(tipX, 13 - hgt, g[4]);
        buf.set(x, 13, g[0]);
      }
      return buf.toCanvas();
    }

    makeFlower(color, bend) {
      const buf = new PixelBuffer(7, 9);
      const stem = C('#3f7e36');
      buf.line(3, 8, 3 + bend, 3, stem);
      buf.set(2, 6, C('#58a044'));
      const c = C(color), core = C('#f6d04a'), dark = C(Color.shade(color, -0.15));
      const fx = 3 + bend;
      buf.set(fx - 1, 2, c);
      buf.set(fx + 1, 2, c);
      buf.set(fx, 1, c);
      buf.set(fx, 3, dark);
      buf.set(fx, 2, color === '#f2c84a' ? C('#c87a2a') : core);
      return buf.toCanvas();
    }

    makeWindmill() {
      return NT.Sprite.fromTemplate(`
        ....rRRr....
        ...rRRRRr...
        ..rRRRRRRr..
        ...wWWWWw...
        ...wWWkWw...
        ...wWWWWw...
        ..wWWWWWWw..
        ..wWkWWWWw..
        ..wWWWWWWw..
        .wWWWWWWWWw.
        .wWWWWkkWWw.
        .wWWWWkkWWw.
      `, { r: '#8a3a32', R: '#b5503e', w: '#c8c0b0', W: '#efe8da', k: '#5a4632' }, { outline: '#4a4a5a' });
    }

    makeCastle() {
      return NT.Sprite.fromTemplate(`
        ..s.........s..
        .sss.......sss.
        .sss.s.s.s.sss.
        .sssssssssssss.
        .sssskssssksss.
        .sssssssssssss.
        .ssssssksssssss
        .sssssskkssssss
      `, { s: '#7a9a9a', k: '#5a7272' });
    }

    makeBalloon() {
      return NT.Sprite.fromTemplate(`
        ....rrYYrr....
        ..rrYYrrYYrr..
        .rYYrrYYrrYYr.
        rrYYrrYYrrYYrr
        rYYrrYYrrYYrrY
        rrYYrrYYrrYYrr
        .rYYrrYYrrYYr.
        ..rYYrrYYrrr..
        ...rrYYrrYr...
        ....k....k....
        .....k..k.....
        .....bbbb.....
        .....bBBb.....
      `, { r: '#d0443a', Y: '#f2c84a', k: '#5a4632', b: '#7a5134', B: '#a8744a' }, { outline: '#3a2430' });
    }

    makeLog() {
      return NT.Sprite.fromTemplate(`
        .bbbbbbbbbbbbbbbb.
        bBBbBBBBbBBBBBBbBo
        bBBBBbBBBBBBbBBBBo
        .bbbbbbbbbbbbbbbb.
      `, { b: '#5a3e28', B: '#8a5e3a', o: '#c8a070' }, { outline: '#2e1e14' });
    }

    makeFence() {
      return NT.Sprite.fromTemplate(`
        .w.......w.
        wWw.....wWw
        wWwwwwwwwWw
        wWw.....wWw
        wWwwwwwwwWw
        wWw.....wWw
        wWw.....wWw
      `, { w: '#7a5636', W: '#b08458' }, { outline: '#3a2818' });
    }

    // --- world objects ---------------------------------------------------------------------

    spawnTree() {
      this.trees.push({ wx: this.nextTreeX + rand(0, 60), sprite: Utils.randInt(0, 3), y: 296 + Utils.randInt(-6, 4), phase: rand(0, 6) });
      this.nextTreeX += rand(160, 320);
    }

    spawnObject() {
      const x = this.nextObjectX;
      const r = Math.random();
      let o;
      if (r < 0.35) o = { kind: 'fence', sprite: this.fenceSprite, y: FEET - 14 };
      else if (r < 0.55) o = { kind: 'rock', sprite: this.stoneSprite, y: FEET + rand(12, 22) };
      else o = { kind: 'bush', sprite: null, y: FEET - 12, r: rand(5, 9) };
      o.wx = x;
      this.objects.push(o);
      this.nextObjectX = x + rand(120, 260);
    }

    newButterfly(x) {
      return { x, y: rand(240, 300), vx: rand(-14, 8), t: rand(0, 10), color: pick(['#f0a03c', '#f4f0e8', '#8ab8f0', '#f088b8']) };
    }

    // --- actors & scripts ---------------------------------------------------------------------

    setup() {
      this.runner = this.character({
        skin: P.skin.tan, hair: P.hair.black, hairStyle: 'messy', hat: 'bandana', hatColor: P.cloth.red, hatBand: P.cloth.white,
        top: P.cloth.red, topStyle: 'shirt', shortSleeves: true, bottom: P.cloth.navy, shoes: P.leather.black, scarf: P.cloth.mustard,
      }, { x: RUNNER_X, y: FEET, anim: 'run', idleAnim: 'run' });
      this.runner.fpsOverride = 20;
      this.hotspot(this.runner, () => this.runner.say(pick(['can\'t stop! won\'t stop!', 'is the goose gone?', 'running from my responsibilities!', 'where am i even going?']), 2.2));
      this.hotspot({ contains: (x, y) => this.grazers.some((g) => Math.abs(x - this.grazerX(g)) < 8 && Math.abs(y - g.y + 4) < 6) }, (x, y) => {
        const g = this.grazers.find((gg) => Math.abs(x - this.grazerX(gg)) < 8);
        const cow = g && g.kind === 'cow';
        this.sfx(cow ? 'moo' : 'cluck');
        this.say({ x, y: y - 4, headroom: 0 }, cow ? 'moo.' : 'baa.', 1.4);
      });
      this.hotspot({ contains: (x, y) => Math.abs(x - (this.balloon.x + 7)) < 9 && Math.abs(y - (this.balloon.y + 6)) < 9 }, () => {
        this.say({ x: this.balloon.x + 7, y: this.balloon.y, headroom: 0 }, 'wheee!', 1.4);
      });
      this.hotspot({ contains: (x, y) => this.clouds.some((c) => x > c.x && x < c.x + c.c.width && y > c.y && y < c.y + c.c.height) }, (x, y) => {
        this.sfx('poof');
        for (let i = 0; i < 8; i++) this.particles.spawn({ x, y, vx: rand(-30, 30), vy: rand(-20, 20), drag: 3, life: 0.7, color: '#ffffff', size: 2, force: true });
        this.say({ x, y: y - 6, headroom: 0 }, 'that\'s a cloud.', 1.4);
      });
      this.director([this.eventGoose, this.eventHurdle, this.eventRabbit, this.eventGrandma, this.eventFlock], 8, 14);
    }

    *eventGoose() {
      const r = this.runner;
      this.goose = { x: -30, y: FEET, honk: 0, done: false };
      this.sfx('honk');
      yield 0.8;
      r.say('is that... a GOOSE?', 1.6);
      yield 1.8;
      r.say('WHY IS IT CHASING ME', 1.8);
      this.sfx('honk');
      yield 3;
      this.goose.done = true;
      this.sfx('honk');
      this.say({ x: Math.max(10, this.goose.x), y: FEET - 14, headroom: 0 }, 'HONK.', 1.4);
      yield () => this.goose.x < -40;
      this.goose = null;
    }

    *eventHurdle() {
      const r = this.runner;
      this.hurdle = { wx: this.scroll + this.w + 20, cleared: false };
      yield () => this.hurdle.wx - this.scroll < RUNNER_X + 26;
      this.jumpT = 0;
      r.play('jump', { restart: true });
      yield 0.55;
      r.play('run');
      r.fpsOverride = 20;
      if (chance(0.5)) r.say(pick(['parkour!', 'nailed it.', 'hup!']), 1.4);
      yield () => this.hurdle.wx - this.scroll < -40;
      this.hurdle = null;
    }

    *eventRabbit() {
      this.rabbit = { x: -16, y: FEET + 4, hop: 0 };
      yield () => this.rabbit.x > RUNNER_X + 30;
      this.runner.say('show-off.', 1.6);
      yield () => this.rabbit.x > this.w + 20;
      this.rabbit = null;
    }

    *eventGrandma() {
      const g = this.character({
        build: 'normal', skin: P.skin.pale, hair: P.hair.white, hairStyle: 'bun', top: P.cloth.pink, topStyle: 'dress',
        bottom: P.cloth.purple, shoes: P.leather.dark, glasses: true, blush: true,
      }, { x: -20, y: FEET + 6, anim: 'run', speed: 80, z: FEET + 6 });
      g.walkTo(this.w + 30, { anim: 'run', speed: 80 });
      g.fpsOverride = 22;
      yield () => g.x > RUNNER_X - 10;
      g.say('keep up, sonny!', 1.8);
      yield 1.2;
      this.runner.say('...grandma?!', 1.6);
      yield () => g.arrived;
      this.removeActor(g);
    }

    *eventFlock() {
      this.birds = [];
      for (let i = 0; i < 6; i++) this.birds.push({ x: this.w + 10 + i * 9, y: FEET - 2 + (i % 2) * 3, vx: 0, vy: 0, flying: false });
      yield () => this.birds.every((b) => b.x < RUNNER_X + 70 || b.flying);
      for (const b of this.birds) {
        b.flying = true;
        b.vx = rand(-30, 30);
        b.vy = -rand(50, 80);
      }
      this.sfx('pop');
      yield 4;
      this.birds = null;
    }

    grazerX(g) {
      const w = (g.wx - this.scroll * 0.2) % TILE;
      return Math.round(w < -40 ? w + TILE : w);
    }

    // --- per-frame -------------------------------------------------------------------------

    tick(dt) {
      this.scroll += this.speed * dt;
      while (this.nextTreeX < this.scroll * 0.45 + this.w + 100) this.spawnTree();
      if (this.trees.length && this.trees[0].wx < this.scroll * 0.45 - 80) this.trees.shift();
      while (this.nextObjectX < this.scroll + this.w + 120) this.spawnObject();
      if (this.objects.length && this.objects[0].wx < this.scroll - 60) this.objects.shift();
      // jump arc for hurdles
      if (this.jumpT >= 0) {
        this.jumpT += dt;
        const t = this.jumpT / 0.55;
        this.runner.offsetY = t < 1 ? -Math.round(Math.sin(t * Math.PI) * 16) : 0;
        if (t >= 1) {
          this.jumpT = -1;
          this.runner.offsetY = 0;
        }
      }
      if (this.goose) {
        const g = this.goose;
        g.x += (g.done ? -this.speed - 20 : Math.min(60, RUNNER_X - 44 - g.x)) * dt * (g.done ? 1 : 1.6);
        g.honk = Math.max(0, g.honk - dt);
        if (!g.done && Math.random() < dt * 0.8) g.honk = 0.4;
      }
      if (this.rabbit) this.rabbit.x += 72 * dt;
      if (this.birds) {
        for (const b of this.birds) {
          if (b.flying) {
            b.x += b.vx * dt;
            b.y += b.vy * dt;
          } else b.x -= this.speed * dt;
        }
      }
      for (const c of this.clouds) {
        if (!this.quality.ambient) continue;
        c.x -= dt * (c.v + this.speed * 0.02);
        if (c.x < -c.c.width - 10) c.x = this.w + rand(10, 120);
      }
      if (this.quality.ambient) {
        this.balloon.t += dt;
        this.balloon.x -= dt * 2.5;
        if (this.balloon.x < -20) this.balloon.x = this.w + 20;
        this.balloon.y = 70 + Math.sin(this.balloon.t * 0.4) * 6;
        for (const b of this.butterflies) {
          b.t += dt;
          b.x += (b.vx - this.speed * 0.6) * dt;
          b.y += Math.sin(b.t * 3) * 10 * dt;
        }
        this.butterflies = this.butterflies.map((b) => (b.x < -10 ? this.newButterfly(this.w + rand(5, 60)) : b));
        // petals and leaves on the wind
        if (Math.random() < dt * 5) {
          this.particles.spawn({ x: this.w + 2, y: rand(180, 340), vx: -rand(60, 110), vy: rand(-8, 8), life: rand(5, 8), color: pick(['#f4f0e8', '#f088b8', '#8cc85e', '#f2c84a']), wobble: 3, wobbleSpeed: rand(2, 5), layer: 1 });
        }
      }
      // dust kicked up by the runner's feet
      if (this.runner.offsetY === 0 && this.runner.frameIndex % 4 === 0 && Math.random() < 0.5) {
        this.particles.spawn({ x: RUNNER_X - 4, y: FEET - 1, vx: -rand(20, 50), vy: -rand(4, 14), ay: 30, life: 0.45, color: pick(['#ccaa78', '#b48a58']), size: 2 });
      }
    }

    wind(x) {
      if (!this.quality.ambient) return 0;
      const t = this.time;
      return Math.sin(t * 1.9 + x * 0.02) + 0.6 * Math.sin(t * 0.8 + x * 0.006 + 1.3);
    }

    drawLayer(ctx, layer, ox, oy) {
      const off = Math.round((this.scroll * layer.factor) % TILE);
      ctx.drawImage(layer.canvas, -off + ox, layer.y + oy);
      if (TILE - off < this.w) ctx.drawImage(layer.canvas, TILE - off + ox, layer.y + oy);
    }

    renderBack(ctx, ox, oy) {
      const t = this.time;
      ctx.drawImage(this.sky, ox, oy);
      ctx.drawImage(this.sun, 74 - 34 + ox, 48 - 34 + oy);
      for (const c of this.clouds) ctx.drawImage(c.c, Math.round(c.x) + ox, c.y + oy);
      ctx.drawImage(this.balloonSprite, Math.round(this.balloon.x) + ox, Math.round(this.balloon.y) + oy);
      this.drawLayer(ctx, this.layers[0], ox, oy);
      this.drawLayer(ctx, this.layers[1], ox, oy);
      // windmill + castle on the far hills
      const farOff = this.scroll * 0.08;
      for (const [wx, kind] of [[560, 'mill'], [980, 'castle'], [180, 'mill']]) {
        let sx = Math.round(((wx - farOff) % TILE + TILE) % TILE);
        if (sx > this.w + 30) sx -= TILE;
        if (kind === 'castle') {
          ctx.drawImage(this.castle, sx + ox, 204 + oy);
          continue;
        }
        const mx = sx + ox, my = 196 + oy;
        ctx.drawImage(this.windmill, mx - 6, my);
        const a = t * 1.4 + wx;
        ctx.fillStyle = '#efe8da';
        for (let k = 0; k < 4; k++) {
          const ang = a + (k * Math.PI) / 2;
          for (let r = 2; r < 11; r++) ctx.fillRect(Math.round(mx + Math.cos(ang) * r), Math.round(my + 4 + Math.sin(ang) * r), 1, 1);
          ctx.fillStyle = k % 2 ? '#efe8da' : '#c8c0b0';
        }
        ctx.fillStyle = '#5a4632';
        ctx.fillRect(mx - 1, my + 3, 2, 2);
      }
      this.drawLayer(ctx, this.layers[2], ox, oy);
      // grazing animals on the middle hills
      const sheep = Critters.sheep(), cow = Critters.cow();
      for (const g of this.grazers) {
        const sx = this.grazerX(g);
        if (sx < -20 || sx > this.w + 20) continue;
        const set = g.kind === 'sheep' ? sheep : cow;
        const f = (Math.floor(t * 0.6 + g.t) % 3 === 0 ? set.eat : set.idle).left[0];
        ctx.drawImage(f, sx - (f.width >> 1) + ox, Math.round(g.y) - f.height + oy);
      }
      this.drawLayer(ctx, this.layers[3], ox, oy);
      // trees on the near field (sway with the wind)
      for (const tr of this.trees) {
        const sx = Math.round(tr.wx - this.scroll * 0.45);
        if (sx < -40 || sx > this.w + 40) continue;
        const w = this.wind(sx + tr.phase * 40);
        const frames = this.treeSprites[tr.sprite];
        const f = frames[w > 0.6 ? 2 : w < -0.6 ? 0 : 1];
        ctx.drawImage(f, sx - 32 + ox, tr.y - f.height + oy);
      }
      this.drawLayer(ctx, this.layers[4], ox, oy);
      // grass tufts + flowers on the ground layer
      for (const tf of this.tufts) {
        let sx = Math.round(((tf.wx - this.scroll) % TILE + TILE) % TILE);
        if (sx > this.w + 10) continue;
        const w = this.wind(sx);
        const b = clamp(Math.round(w * 1.3), -2, 2);
        if (tf.flower >= 0) ctx.drawImage(this.flowerSprites[tf.flower][clamp(b, -1, 1) + 1], sx - 3 + ox, Math.round(tf.y) - 8 + oy);
        else ctx.drawImage(this.tuftSprites[tf.v][b + 2], sx - 8 + ox, Math.round(tf.y) - 13 + oy);
      }
      // path-side objects
      for (const o of this.objects) {
        const sx = Math.round(o.wx - this.scroll);
        if (sx < -30 || sx > this.w + 30) continue;
        if (o.kind === 'bush') {
          ctx.fillStyle = '#2a6232';
          ctx.fillRect(sx - o.r + ox, o.y - o.r + oy, o.r * 2, o.r);
          ctx.fillStyle = '#3d823c';
          ctx.fillRect(sx - o.r + 2 + ox, o.y - o.r - 2 + oy, o.r * 2 - 4, 4);
          ctx.fillStyle = '#5ea44a';
          ctx.fillRect(sx - o.r + 3 + ox, o.y - o.r - 2 + oy, 3, 2);
        } else {
          ctx.drawImage(o.sprite, sx - (o.sprite.width >> 1) + ox, o.y - o.sprite.height + oy);
        }
      }
      if (this.hurdle) {
        const sx = Math.round(this.hurdle.wx - this.scroll);
        ctx.drawImage(this.logSprite, sx - 9 + ox, FEET - 5 + oy);
      }
      if (this.birds) {
        const bird = Critters.bird();
        for (const b of this.birds) {
          const f = b.flying ? bird.fly.left[Math.floor(t * 10) % 3] : bird.perch.left[0];
          ctx.drawImage(f, Math.round(b.x) + ox, Math.round(b.y) - f.height + oy);
        }
      }
      if (this.goose) {
        const gs = Critters.goose();
        const f = this.goose.honk > 0 ? gs.honk.right[0] : gs.walk.right[Math.floor(t * 12) % 2];
        ctx.drawImage(f, Math.round(this.goose.x) - 8 + ox, FEET - f.height + 1 + oy);
      }
      if (this.rabbit) {
        const rb = Critters.rabbit();
        const f = rb.hop.right[Math.floor(t * 8) % 2];
        ctx.drawImage(f, Math.round(this.rabbit.x) + ox, this.rabbit.y - f.height - (Math.floor(t * 8) % 2 ? 3 : 0) + oy);
      }
      // butterflies
      const bf = Critters.butterfly();
      for (const b of this.butterflies) {
        const f = bf.fly.right[Math.floor(b.t * 12) % 3];
        ctx.drawImage(f, Math.round(b.x) + ox, Math.round(b.y) + oy);
      }
    }

    renderFront(ctx, ox, oy) {
      // close-up tall grass rushing past
      const off = this.scroll * 1.4;
      for (let i = 0; i < 22; i++) {
        const base = i * 34;
        const sx = Math.round(((base - off) % 748 + 748) % 748) - 40;
        const w = this.wind(sx);
        const b = clamp(Math.round(w * 1.3) - 1, -2, 2);
        ctx.drawImage(this.tuftSprites[i % 3][b + 2], sx + ox, 347 + (i % 3) * 3 + oy);
      }
      if (this.quality.effects) {
        // soft light rays from the sun
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let k = 0; k < 3; k++) {
          ctx.globalAlpha = 0.026 + Math.sin(this.time * 0.6 + k) * 0.01;
          ctx.fillStyle = '#fff6d0';
          ctx.beginPath();
          const x0 = 60 + k * 70;
          ctx.moveTo(x0 + ox, oy);
          ctx.lineTo(x0 + 30 + ox, oy);
          ctx.lineTo(x0 + 230 + ox, 360 + oy);
          ctx.lineTo(x0 + 150 + ox, 360 + oy);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
    }
  }

  NT.Backgrounds.register('field', FieldScene, { label: 'the windy field' });
})(window.NT);
