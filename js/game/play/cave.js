/*
 * The frostlands' cave, as a place you walk through (what happens in it: js/game/states/cave-state.js): the floor (the
 * physics), the walls, and the light. Painted with NT.CaveArt.
 *
 *   the mouth   at the left end: the blizzard outside, bright through it, and snow blowing in on the wind - a lot of
 *               it at the mouth (more in a gust), none a way in - drifted over the floor. Walk back out of it (past
 *               EXIT_X, going left) and you're out there again.
 *   the dark    it's dark in here, and what light there is is blue: torches on the walls (TORCHES), braziers at the
 *               goblins' ring, and at their camp torches on poles and a fire - blue too (goblin fire). It's done with
 *               NT.Lighting, multiplied over everything (renderLight: the state adds its own - you, mostly). The flames
 *               are part of the back (you walk in front of them), each with a little light of its own so the dark
 *               doesn't dim them, and a bloom round each after the dark (renderFlames).
 *   along it    a tunnel or two going off into the dark (the goblins come out of them), a frozen waterfall, crystals;
 *               their ring in a high chamber (RING: the circle trampled into the snow, banners, the braziers); their
 *               camp (tents - you can go into the open one, TENT_AT - a fire, their things); a cell cut into the back
 *               wall (CELL_AT: the door and the padlock on it are this.cell); and at the end, a wall of ice (maxX).
 *   in front    stalagmites and icicles right by the camera, nearly black (FRONT), sliding past faster than the rest.
 *   the tent    inside the open tent's its own little view (ROOM: off to one side of everything else; the camera
 *               goes there while you're in it).
 *
 * The cave's painted a piece at a time (NT.CaveArt.chunk): what's in view straight away, the rest a piece a frame.
 */
(function (NT) {
  'use strict';

  const A = NT.CaveArt;
  const { rand, pick, clamp } = NT.Utils;
  const W = NT.Config.width, H = NT.Config.height;
  const FLOOR = A.FLOOR;

  const START_X = 66; // just in out of the mouth
  const EXIT_X = 30; // walk back past this (going left) and you're out of it
  const TORCH_Y = 170; // (the torches' flames: how high up the wall)
  const TORCHES = [236, 492, 772, 1052, 1300, 1532, 1772, 2560, 3420, 3536, 3664];
  const POLES = [2622, 3330]; // torches on poles, at the camp
  const RING = { x: 2200, x0: 2058, x1: 2342, enter: 1990, braziers: [1996, 2404], banners: [2026, 2374] };
  const CAMP = {
    fire: 2816,
    tents: [{ x: 2706, seed: 1 }, { x: 2934, seed: 2, open: true }, { x: 3176, seed: 3 }],
    props: [['crate', 2646, 0], ['bones', 2762], ['drum', 3056], ['crate', 3090, 1], ['barrel', 3110], ['rack', 3262], ['totem', 3354]],
  };
  const TENT_AT = 2934; // the open one: in you go
  const CELL_AT = 3600; // the middle of the cell's door
  const CELL_X0 = CELL_AT - (A.CELL.door.x + A.CELL.door.w / 2); // (the cell's left edge)
  const CELL_Y0 = FLOOR + 2 - A.CELL.h;
  const ROOM = { x0: 6000 }; // inside the tent
  // in front, right by the camera (x: where, sliding past at FRONT_F times the rest)
  const FRONT_F = 1.3;
  const FRONT = [
    { x: 560, kind: 'stalagmite', seed: 1 }, { x: 1220, kind: 'icicles', seed: 2 }, { x: 1720, kind: 'stalagmite', seed: 3 },
    { x: 2300, kind: 'icicles', seed: 4 }, { x: 3700, kind: 'icicles', seed: 5 }, { x: 4300, kind: 'stalagmite', seed: 6 }, { x: 4860, kind: 'icicles', seed: 7 },
  ];
  // the glows: [radius, colour, bands, falloff]
  const GLOWS = {
    torch: [112, '#4f94e0', 6, 1.15], brazier: [140, '#5aa2ee', 6, 1.1], fire: [176, '#4a96ec', 7, 1.05],
    mouth: [240, '#c2d4ea', 7, 0.95], lantern: [190, '#5a9ee4', 7, 1.0], small: [48, '#7c8eb2', 4, 1.4],
    // (the flames' own, so the dark doesn't dim them: by size)
    flame: [12, '#d6e8ff', 3, 1.2], blaze: [18, '#d6e8ff', 3, 1.2], fire: [26, '#d6e8ff', 4, 1.2],
  };
  // where each flame is: [x, the bottom of it, size, which (for its flicker)]
  const FLAMES = [
    ...TORCHES.map((x, i) => [x, TORCH_Y, 'small', i]),
    ...POLES.map((x, i) => [x, FLOOR - 49, 'small', i + 7]),
    ...RING.braziers.map((x, i) => [x, FLOOR - 29, 'big', i + 3]),
    [CAMP.fire, FLOOR - 3, 'fire', 11],
  ];
  const FLAME_GLOW = { small: 'flame', big: 'blaze', fire: 'fire' };
  const AMBIENT = '#232c46'; // (the dark, where nothing lights it)

  class Cave {
    constructor(game, x = START_X) {
      this.game = game;
      this.floor = FLOOR;
      this.minX = 14; // (a little way into the mouth: past EXIT_X you're out)
      this.maxX = A.END - 34; // (the wall of ice)
      this.width = A.END;
      this.solids = [{ x: -1e9, y: FLOOR, w: 2e9, h: 200 }];
      this.platforms = [];
      this.time = 0;
      this.particles = new NT.ParticleSystem(320);
      this.gust = 0; // (snow blowing in harder, for a moment)
      this.nextGust = rand(3, 6);
      this.light = new NT.Lighting.LightLayer(W, H);
      this.glows = {};
      for (const k in GLOWS) this.glows[k] = NT.Lighting.glow(...GLOWS[k]);
      // the cell: its door ('shut', 'falling' in, 'down'), the padlock on it, how much it's shaking (struggled with)
      this.cell = { door: 'shut', fall: 0, lock: true, shake: 0, swing: 0 };
      // the pieces of the cave: the ones you can see now painted now, the rest a piece a frame
      this.paintQueue = [];
      for (let n = 0; n * A.CHUNK < A.END + 64; n++) this.paintQueue.push(n);
      this.paintAround(x - W / 2);
    }

    get quality() {
      return this.game.quality;
    }

    /** Every piece of the cave that's in view from camX, painted now (if it isn't yet). */
    paintAround(camX) {
      const a = Math.max(0, Math.floor(camX / A.CHUNK)), b = Math.floor((camX + W) / A.CHUNK);
      for (let n = a; n <= b; n++) A.chunk(n);
    }

    // --- the loop -----------------------------------------------------------------------------

    update(dt, camX) {
      this.time += dt;
      // (the rest of the cave painted, a piece a frame)
      while (this.paintQueue.length && A.painted(this.paintQueue[0])) this.paintQueue.shift();
      if (this.paintQueue.length) A.chunk(this.paintQueue.shift());
      this.particles.density = this.quality.particleDensity;
      this.particles.update(dt);
      // gusts at the mouth
      this.nextGust -= dt;
      if (this.nextGust <= 0) {
        this.gust = rand(1.4, 2.4);
        this.nextGust = rand(5, 10);
      }
      this.gust = Math.max(0, this.gust - dt);
      // snow blowing in at the mouth (only worth it while the mouth's anywhere near the view)
      if (camX < 520) {
        const rate = this.gust > 0 ? 110 : 34;
        let n = Math.floor(rate * dt + Math.random());
        while (n-- > 0) {
          const y = rand(A.MOUTH.top + 6, FLOOR - 1), fast = this.gust > 0 ? rand(1.3, 1.9) : 1;
          this.particles.spawn({ x: rand(-12, 12), y, vx: rand(70, 190) * fast, vy: rand(-6, 22), drag: rand(0.6, 1.2), life: rand(1.2, 3), colors: ['#ffffff', '#e2ebf8', '#c2d2ec'], w: pick([1, 1, 2, 3]), h: 1, layer: y > FLOOR - 30 ? 1 : 0, wobble: 1.5, wobbleSpeed: rand(3, 7), floor: FLOOR - 1 });
        }
      }
    }

    /** Is the mouth blowing hard just now? (a gust: 0-1) */
    get gusting() {
      return clamp(this.gust / 0.6, 0, 1);
    }

    // --- drawing ------------------------------------------------------------------------------

    /** Behind everything: out of the mouth, the cave, and everything along its back wall. */
    renderBack(ctx, camX, ox, oy, opts = {}) {
      const left = Math.floor(camX / A.CHUNK), right = Math.floor((camX + W) / A.CHUNK);
      // out of the mouth: the blizzard, and snow streaking past in it
      if (camX < A.MOUTH.foot + 16) {
        ctx.drawImage(A.outside(), Math.round(ox), oy);
        const t = this.time;
        for (let i = 0; i < 26; i++) {
          const y = A.MOUTH.top + ((i * 53 + Math.floor(t * 40) * 7) % (FLOOR - A.MOUTH.top));
          const x = ((t * (160 + (i % 5) * 70) + i * 37) % (A.MOUTH.foot + 30)) - 20;
          ctx.fillStyle = i % 3 ? 'rgba(255, 255, 255, 0.85)' : 'rgba(194, 210, 236, 0.9)';
          ctx.fillRect(Math.round(x + ox), y + oy, 3 + (i % 4) * 2, 1);
        }
      }
      for (let n = Math.max(0, left); n <= right; n++) {
        ctx.drawImage(A.chunk(n), Math.round(n * A.CHUNK + ox), oy);
      }
      const seen = (x, w) => x + w + ox > -10 && x + ox < W + 10;
      // the torches on the walls (their flames come after the light)
      const sconce = A.torch();
      for (const x of TORCHES) if (seen(x - 6, 12)) ctx.drawImage(sconce, Math.round(x - A.TORCH_TIP.x + ox), TORCH_Y - A.TORCH_TIP.y + oy);
      // the ring: the circle on the floor, banners and braziers
      if (seen(RING.x0 - 200, 400 + RING.x1 - RING.x0)) {
        const rf = A.ringFloor();
        ctx.drawImage(rf, Math.round(RING.x - rf.width / 2 + ox), FLOOR - 4 + oy);
        RING.banners.forEach((x, i) => ctx.drawImage(A.banner(i), Math.round(x - 4 + ox), FLOOR - 66 + 2 + oy));
        for (const x of RING.braziers) ctx.drawImage(A.brazier(), Math.round(x - A.BRAZIER_TIP.x + ox), FLOOR - 32 + oy);
      }
      // the camp
      if (seen(CAMP.tents[0].x - 60, 900)) {
        for (const T of CAMP.tents) {
          const c = A.tent(T.seed, !!T.open);
          ctx.drawImage(c, Math.round(T.x - c.width / 2 + ox), FLOOR + 2 - c.height + oy);
        }
        for (const [kind, x, seed] of CAMP.props) {
          const c = A[kind](seed);
          ctx.drawImage(c, Math.round(x - c.width / 2 + ox), FLOOR + 1 - c.height + oy);
        }
        const p = A.pole();
        for (const x of POLES) ctx.drawImage(p, Math.round(x - A.POLE_TIP.x + ox), FLOOR + 1 - p.height + oy);
        const f = A.campfire();
        ctx.drawImage(f, Math.round(CAMP.fire - f.width / 2 + ox), FLOOR + 3 - f.height + oy);
      }
      // the cell, its door, the padlock on it
      if (seen(CELL_X0, A.CELL.w)) this.renderCell(ctx, ox, oy, opts.cellInside);
      // the flames (behind everything that walks about in here)
      const t = this.time, FR = A.FLAME_FRAMES;
      for (const [x, y, size, i] of FLAMES) {
        const F = A.FLAMES[size];
        if (!seen(x - F.w, F.w * 2)) continue;
        ctx.drawImage(A.flame(size, Math.floor(t * 12 + i * 2.3) % FR), Math.round(x - (F.w - 1) / 2 + ox), Math.round(y - F.h + 1 + oy));
      }
    }

    /** The cell in the wall: its door shut (shaking, if it's being struggled with), falling in, or down - and the padlock. */
    renderCell(ctx, ox, oy) {
      const K = this.cell, D = A.CELL.door, x0 = Math.round(CELL_X0 + ox), y0 = CELL_Y0 + oy;
      ctx.drawImage(A.cell(), x0, y0);
      const shake = K.shake > 0 ? Math.round(Math.sin(this.time * 70) * Math.min(1, K.shake * 4)) : 0;
      if (K.door === 'shut') {
        ctx.drawImage(A.cellDoor(), x0 + D.x + shake, y0 + D.top);
      } else if (K.door === 'falling') {
        // tipping over backwards, into the cell: shorter and shorter (you see it from above, nearly), darker
        const c = A.cellDoor(), k = Math.max(0.08, 1 - K.fall * K.fall);
        const hh = Math.max(2, Math.round(c.height * k));
        ctx.save();
        ctx.globalAlpha = 1 - K.fall * 0.3;
        ctx.drawImage(c, 0, 0, c.width, c.height, x0 + D.x, y0 + A.CELL.h - 4 - hh, c.width, hh);
        ctx.restore();
      } else {
        const c = A.cellDoorDown();
        ctx.drawImage(c, x0 + D.x - 3, y0 + A.CELL.h - 10);
      }
      if (K.lock) {
        const L = A.padlock(), swing = Math.round(Math.sin(K.swing) * 2 * Math.min(1, K.shake * 3 + 0.2));
        ctx.drawImage(L, x0 + A.CELL.hasp.x - 6 + shake + swing, y0 + A.CELL.hasp.y - 2);
      }
    }

    /**
     * The light: the dark over everything, and what lights it - the torches (flickering), the braziers, the fire, the
     * storm's light in at the mouth; and whatever the state adds (extra: [{ x, y, glow, k }], in the world).
     */
    renderLight(ctx, camX, ox, oy, extra = [], ambient = AMBIENT) {
      const L = this.light, G = this.glows, t = this.time;
      L.begin(ambient);
      const flick = (i, k = 1) => k * (0.86 + 0.08 * Math.sin(t * 9 + i * 1.7) + 0.06 * Math.sin(t * 23 + i * 3.1));
      const seen = (x, r) => x + ox > -r && x + ox < W + r;
      if (camX < 400) L.add(G.mouth, 10 + ox, 200 + oy, 1 + 0.25 * this.gusting);
      TORCHES.forEach((x, i) => seen(x, 120) && L.add(G.torch, x + ox, TORCH_Y + 18 + oy, flick(i)));
      POLES.forEach((x, i) => seen(x, 120) && L.add(G.torch, x + ox, FLOOR - 40 + oy, flick(i + 20)));
      RING.braziers.forEach((x, i) => seen(x, 150) && L.add(G.brazier, x + ox, FLOOR - 40 + oy, flick(i + 30)));
      if (seen(CAMP.fire, 180)) L.add(G.fire, CAMP.fire + ox, FLOOR - 16 + oy, flick(40, 1.05));
      for (const e of extra) if (seen(e.x, 200)) L.add(G[e.glow] || e.glow, e.x + ox, e.y + oy, e.k);
      // (the flames themselves: lit right up)
      for (const [x, y, size] of FLAMES) if (seen(x, 40)) L.add(G[FLAME_GLOW[size]], x + ox, y - A.FLAMES[size].h * 0.45 + oy, 1);
      L.apply(ctx);
    }

    /** After the light: a bloom round each flame (the flames themselves are drawn with the back: renderBack). */
    renderFlames(ctx, camX, ox, oy) {
      const G = this.glows, BLOOM = { small: 0.35, big: 0.5, fire: 0.6 };
      for (const [x, y, size] of FLAMES) {
        if (x + ox < -30 || x + ox > W + 30) continue;
        NT.Lighting.bloom(ctx, G.small, x + ox, y - A.FLAMES[size].h * 0.45 + oy, BLOOM[size]);
      }
    }

    /** In front of everything: snow blowing in (the near flakes), and the dark shapes right by the camera. */
    renderFront(ctx, camX, ox, oy, hideFront = false) {
      this.particles.render(ctx, ox, oy, 1);
      if (hideFront) return;
      const sx = ox + camX; // (the camera's shake, without the camera)
      for (const P of FRONT) {
        const c = A.front(P.kind, P.seed), x = Math.round(P.x - camX * FRONT_F + sx);
        if (x > W || x + c.width < 0) continue;
        ctx.drawImage(c, x, P.kind === 'icicles' ? oy - 4 : H - c.height + 6 + oy);
      }
    }

    /** The near-side snow (behind you): flakes further back in the mouth. */
    renderSnowBack(ctx, ox, oy) {
      this.particles.render(ctx, ox, oy, 0);
    }

    // --- inside the tent ------------------------------------------------------------------------

    /** Inside the open tent: its hides, the chest (state: 'shut' | 'open' | 'empty'), the lantern's light. */
    renderRoom(ctx, ox, oy, chest) {
      const T = A.TENT;
      ctx.drawImage(A.tentInside(), ox, oy);
      const c = A.chest(chest);
      ctx.drawImage(c, Math.round(T.chest - c.width / 2 + ox), FLOOR + 1 - c.height + oy);
      // the lantern: a cage of bone on a thong off the pole (its flame after the light)
      const [lx, ly] = T.lantern;
      ctx.fillStyle = '#4a342e';
      ctx.fillRect(lx + ox, ly - 18 + oy, 1, 10);
      ctx.fillStyle = '#b8ae98';
      ctx.fillRect(lx - 3 + ox, ly - 8 + oy, 7, 1);
      ctx.fillRect(lx - 3 + ox, ly + 1 + oy, 7, 1);
      ctx.fillRect(lx - 3 + ox, ly - 8 + oy, 1, 10);
      ctx.fillRect(lx + 3 + ox, ly - 8 + oy, 1, 10);
    }

    renderRoomLight(ctx, ox, oy, extra = []) {
      const L = this.light, G = this.glows, t = this.time, [lx, ly] = A.TENT.lantern;
      L.begin('#2a2a3e');
      L.add(G.lantern, lx + ox, ly + 10 + oy, 0.95 + 0.05 * Math.sin(t * 7));
      L.add(G.torch, A.TENT.door + ox, FLOOR - 30 + oy, 0.45);
      for (const e of extra) L.add(G[e.glow] || e.glow, e.x + ox, e.y + oy, e.k);
      L.apply(ctx);
      const fr = A.flame('small', Math.floor(t * 12) % A.FLAME_FRAMES);
      ctx.drawImage(fr, lx - 3 + ox, ly - 10 + oy);
      NT.Lighting.bloom(ctx, G.small, lx + ox, ly - 4 + oy, 0.4);
    }
  }

  Object.assign(Cave, { FLOOR, START_X, EXIT_X, TORCHES, TORCH_Y, POLES, RING, CAMP, TENT_AT, CELL_AT, CELL_X0, CELL_Y0, ROOM, FRONT, GLOWS, AMBIENT });
  NT.Cave = Cave;
})(window.NT);
