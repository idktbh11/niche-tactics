/*
 * The black fog in the greenever forest, round the back of the elven kingdom (js/game/states/backwoods-state.js; its art is
 * js/art/gloom-art.js). It's all by how far along you are:
 *
 *   the first of it   (at.fog) rags of it along the ground, off between the trees; the sunbeams not what they were
 *   the light goes    (at.sky) ...all at once, from the way you're heading (sweep): no sun, no sky, no birds. The state stops
 *                     you there for it, the first time; after that (story.dark) it's just dark from there on
 *   and on            the further you go the more of it there is: banks of it in among the trunks, up behind you, over your feet,
 *                     down through the leaves - and past about a third of the way, all round you, closing in. All there is
 *                     of the forest is the bit you can see (room: how far that is), and it's getting smaller
 *   the end           (at.end) there's nothing left to see. What's in there is js/game/play/forest-soul.js, which has the
 *                     fog do as it's told: shut (all of it, over everything), holes (clear patches of its own, wherever it
 *                     wants them), slots (burnt clean through it), thin (how much of it's been blown away)
 *
 *   new NT.DarkForest(play, at, dark)   update(dt)   darkAt(x)
 *   far(), behind(), front(), over()    what's drawn when: in among the far trees (the forest calls it: this.gloom), behind
 *                                       everybody, the rows this side of you, and over everything
 *   lit(ctx, draw)                      anybody there is: once it's dark, there's a thin edge of light round them (off the
 *                                       fog), so you can see who it is
 */
(function (NT) {
  'use strict';

  const { clamp, lerp, damp, rand, pick, hash2 } = NT.Utils;
  const W = NT.Config.width, H = NT.Config.height;
  const TAU = Math.PI * 2;
  const G = NT.GloomArt, TILE = NT.ForestArt.TILE;

  const START = 0.2; // how thick it is by where the light goes; it's all there is (1) at the end
  // how far you can see, by how thick it is: [thickness, px either side of you, px up and down]
  const ROOM = [[0.26, 560, 400], [0.42, 400, 270], [0.6, 268, 176], [0.78, 176, 120], [0.92, 118, 86], [1, 84, 66]];
  const SWEEP = 150; // px: how wide the edge of the dark is, coming over
  const NIGHT = [84, 78, 124], THICK = [46, 40, 72]; // what's left of the light on the trees and the ground: once the sun's gone, and in the thick of it
  const ON_YOU = [186, 178, 218]; // ...and on you, and everybody else
  const EDGE = '122, 106, 172'; // the edge of light round everybody
  const NEARBY = [70, 62, 104], LEAVES = [104, 96, 142]; // ...and what there is on what's right by you: down at the bottom of the view, and the leaves over it
  const MURK = '13, 10, 21'; // what the far trees go off into
  const MURKS = [0.42, 0.24, 0.26, 0.2, 0.24, 0, 0.2, 0.12]; // (how much of it's in front of each of the forest's far layers)
  // the ring of it round what you can see: how many heaps, which size, how far out from the edge, how much they come and go
  const RINGS = [{ n: 20, size: 1, out: 44, bob: 7, seed: 3 }, { n: 30, size: 0, out: 15, bob: 5, seed: 8 }];

  const rgb = (c, k) => 'rgb(' + c.map((v) => Math.round(lerp(255, v, k))).join(',') + ')';

  let jobs = null; // the art, still to be painted

  class DarkForest {
    constructor(play, at, dark) {
      this.play = play;
      this.at = at; // { fog, sky, end }: x of each
      this.night = dark ? 1 : 0; // how much of the light's gone (0-1)
      this.sweep = null; // (while it's going) where the edge of the dark's got to, across the screen
      this.k = 0; // how thick it is where you are (0-1)
      this.set = false; // (it starts off as thick as it is there, not getting there)
      this.shut = 0; // (the end) all of it, over everything (0-1)
      this.holes = null; // (the end) where it's clear, instead of round you: [{ x, y, rx, ry }] (x, y: in the world)
      this.slots = []; // (the end) ...and where something's gone through it: [{ x0, y0, x1, y1, w }] (px)
      this.thin = 0; // (the end) how much of it's been blown away (0-1)
      this.t = 0;
      this.buf = null;
      this.sheets = {}; // (things drawn on their own first, to do something to: sheet())
    }

    /** How thick it is at x. */
    thickness(x) {
      const { fog, sky, end } = this.at;
      if (x <= fog) return 0;
      if (!this.night) return (START * 0.7 * Math.min(1, (x - fog) / (sky - fog)));
      return x < sky ? lerp(0.06, START, clamp((x - fog) / (sky - fog), 0, 1)) : START + (1 - START) * Math.pow(clamp((x - sky) / (end - sky), 0, 1), 1.08);
    }

    /** How much of the view the dark's come over (0-1). */
    get swept() {
      return this.sweep === null ? 1 : clamp((W + SWEEP - this.sweep) / (W + SWEEP * 2), 0, 1);
    }

    /** How far you can see: { rx, ry } (px each way), or null (as far as ever). */
    get room() {
      const k = this.k;
      if (k <= ROOM[0][0]) return null;
      let i = 1;
      while (i < ROOM.length - 1 && k > ROOM[i][0]) i++;
      const [k0, x0, y0] = ROOM[i - 1], [k1, x1, y1] = ROOM[i], u = clamp((k - k0) / (k1 - k0), 0, 1);
      return { rx: lerp(x0, x1, u), ry: lerp(y0, y1, u) };
    }

    /** How dark it is at x (0-1: 1, there's nothing to see there but what shines). */
    darkAt(x) {
      const p = this.play.player, r = this.room;
      const here = Math.max(0, this.k - 0.2) * 0.3;
      if (this.shut >= 1) return 1;
      if (this.holes) return clamp(Math.min(...this.holes.map((h) => (Math.abs(x - h.x) / Math.max(1, h.rx) - 0.75) / 0.35)), here, 1);
      return r ? clamp((Math.abs(x - p.x) / r.rx - 0.75) / 0.35, here, 1) : here;
    }

    /** dt: real time (it goes on rolling through anything). */
    update(dt) {
      const play = this.play, p = play.player, lv = play.level, to = this.thickness(p.x) * (1 - this.thin);
      this.t += dt;
      this.k = this.set ? damp(this.k, to, 1.6, dt) : to;
      this.set = true;
      lv.sun = (1 - this.night * this.swept) * clamp(1 - this.k * 2.2, 0, 1);
      // (its art, a bit at a time, before there's any of it to see)
      if (play.pal) {
        if (!jobs) jobs = G.jobs();
        for (let n = play.game.fade > 0.98 ? 5 : 1; n > 0 && jobs.length; n--) jobs.shift()();
      }
      if (this.k > 0.04 && Math.random() < dt * 14 * this.k) {
        // scraps of it, going by
        lv.particles.spawn({ x: play.camX + W + 10, y: rand(110, 300), vx: -rand(20, 60), vy: rand(-8, 6), life: rand(5, 9), colors: pick([['#1c1629', '#0c0913'], ['#281f38', '#130f1d']]), size: pick([1, 1, 2]), wobble: 6, wobbleSpeed: rand(0.6, 1.5), layer: Math.random() < 0.5 ? 1 : 0 });
      }
    }

    // --- drawing ------------------------------------------------------------------------------------

    /** A fill for the whole view: make(k), where k is how much of the dark there is - or, while it's coming over, from what there was (k0) to all of it across its edge. */
    wash(ctx, make, k, k0 = 0) {
      if (this.sweep === null) return make(k);
      const x0 = clamp((this.sweep - SWEEP) / W, 0, 1), x1 = clamp((this.sweep + SWEEP) / W, 0, 1), g = ctx.createLinearGradient(0, 0, W, 0);
      const at = (x) => make(lerp(k0, k, clamp((x * W - this.sweep + SWEEP) / (SWEEP * 2), 0, 1)));
      g.addColorStop(0, at(0));
      g.addColorStop(x0, at(x0));
      g.addColorStop(x1, at(x1));
      g.addColorStop(1, at(1));
      return g;
    }

    /** One of its tiles, going by: f: how fast next to the ground; drift: how fast on its own (px a second); w: how wide it is. */
    tile(ctx, canvas, y, camX, ox, oy, f, drift, w = TILE) {
      let x = -Math.round((((camX * f + this.t * drift) % w) + w) % w);
      for (; x < W + 8; x += w) ctx.drawImage(canvas, x + ox, Math.round(y) + oy);
    }

    /** Off among the far trees (h: the forest's far picture; i: which of its layers has just been drawn on it). */
    far(h, i, camX) {
      const day = Math.min(1, this.k * 1.5), K = Math.max(this.night * 0.62, day);
      if (K <= 0.01) return;
      if (MURKS[i]) {
        h.fillStyle = this.wash(h, (k) => 'rgba(' + MURK + ',' + (MURKS[i] * k).toFixed(3) + ')', K, day);
        h.fillRect(0, 0, W, 240);
      }
      if (this.k <= 0.02) return;
      const up = Math.min(1, this.k * 1.7);
      if (i === 4) this.tile(h, G.bank('far'), 214 - 92 * up, camX, 0, 0, 0.32, 5);
      if (i === 6) this.tile(h, G.bank('far'), 232 - 74 * up, camX, 0, 0, 0.52, 9);
    }

    /** Behind everybody: the dark on the ground and the trees, and a bank of it up behind them. */
    behind(ctx, camX, ox, oy) {
      const n = Math.max(this.night, 0), k = this.k;
      if (n > 0.01) {
        ctx.save();
        ctx.globalCompositeOperation = 'multiply';
        const c = NIGHT.map((v, i) => lerp(v, THICK[i], clamp(k * 1.25 - 0.2, 0, 1)));
        ctx.fillStyle = this.wash(ctx, (q) => rgb(c, q), n);
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }
      if (k <= 0.02) return;
      this.tile(ctx, G.bank('mid'), 280 - 150 * Math.min(1, k * 1.5), camX, ox, oy, 0.94, 12);
      this.drift(ctx, camX, ox, oy, 0.8);
    }

    /** Wisps of it, at head height: nearly all of them behind you (you want to be able to see who's there). */
    drift(ctx, camX, ox, oy, much) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.k * 2) * much;
      this.tile(ctx, G.wisps(), 196 + Math.sin(this.t * 0.23) * 10, camX, ox, oy, much > 0.5 ? 1 : 1.12, much > 0.5 ? 26 : 34);
      ctx.restore();
    }

    /** A clear sheet the size of the view, to draw something on by itself. */
    sheet(name) {
      const c = this.sheets[name] || (this.sheets[name] = NT.Sprite.canvas(W, H).getContext('2d'));
      c.globalCompositeOperation = 'source-over';
      c.clearRect(0, 0, W, H);
      return c;
    }

    /** Everybody: draw(ctx) is them, as ever. In the dark, with an edge of light round them (color: 'r, g, b', if it's not the fog's). */
    lit(ctx, draw, oy = 0, color = EDGE) {
      if (!this.night) {
        draw(ctx);
        return;
      }
      const who = this.sheet('who'), edge = this.sheet('edge'), h = this.play.level.floor - 2 + oy; // (not round their shadows)
      draw(who);
      edge.drawImage(who.canvas, 0, 0);
      edge.globalCompositeOperation = 'source-in';
      edge.fillStyle = this.wash(edge, (q) => 'rgba(' + color + ',' + (0.62 * q).toFixed(3) + ')', 1);
      edge.fillRect(0, 0, W, H);
      for (const [x, y] of [[-1, 0], [1, 0], [0, -1]]) ctx.drawImage(edge.canvas, 0, 0, W, h, x, y, W, h);
      ctx.drawImage(who.canvas, 0, 0);
    }

    /** The rows this side of you, with as little light on them as the rest of it. */
    front(ctx, camX, ox, oy) {
      const lv = this.play.level, sun = lv.sun;
      if (!this.night) {
        lv.renderFrontRows(ctx, camX, ox, oy);
        return;
      }
      const f = this.sheet('front');
      lv.sun = 0; // (what's left of the sunbeams goes on after: they're light)
      lv.renderFrontRows(f, camX, ox, oy);
      lv.sun = sun;
      f.globalCompositeOperation = 'source-atop';
      f.fillStyle = this.wash(f, (q) => 'rgba(' + MURK + ',' + (0.6 * q).toFixed(3) + ')', 1);
      f.fillRect(0, 0, W, H);
      ctx.drawImage(f.canvas, 0, 0);
      lv.drawBeams(ctx, 1, camX, ox, oy);
    }

    /** Over everything: less light on everybody, it over their feet and down from the leaves, and all round, closing in. */
    over(ctx, camX, ox, oy) {
      const n = this.night, k = this.k;
      if (n > 0.01) {
        ctx.save();
        ctx.globalCompositeOperation = 'multiply';
        ctx.fillStyle = this.wash(ctx, (q) => rgb(ON_YOU, q), n);
        ctx.fillRect(0, 0, W, H);
        // (and what's this side of you, darker the nearer it is; the leaves over you the same)
        const q = n * this.swept;
        for (const [y0, y1, c] of [[282, H, NEARBY], [104, 0, LEAVES]]) {
          const g = ctx.createLinearGradient(0, y0, 0, y1);
          g.addColorStop(0, 'rgb(255,255,255)');
          g.addColorStop(1, rgb(c, q));
          ctx.fillStyle = g;
          ctx.fillRect(0, Math.min(y0, y1), W, Math.abs(y1 - y0));
        }
        ctx.restore();
      }
      if (k > 0.02) {
        const u = Math.min(1, k * 1.35);
        this.tile(ctx, G.bank('near'), 330 - (this.holes ? 54 : 66) * u, camX, ox, oy, 1.16, 18);
        this.tile(ctx, G.roof(), -130 + 118 * Math.min(1, Math.max(0, k - 0.05) * 1.7), camX, ox, oy, 1.3, 10);
        this.drift(ctx, camX, ox, oy, 0.14);
      }
      this.shroud(ctx, camX, ox, oy);
    }

    /** Where it's clear just now, on the screen: [{ x, y, rx, ry }] (or null: there's no edge to it yet). */
    clear(camX, ox, oy) {
      const p = this.play.player, open = 1 - this.shut;
      if (this.holes) return this.holes.map((h) => ({ x: h.x - camX + ox, y: h.y + oy, rx: h.rx * open, ry: h.ry * open })).filter((h) => h.rx > 3);
      const r = this.room;
      if (!r) return this.shut > 0 ? [{ x: p.x - camX + ox, y: 226 + oy, rx: 560 * open, ry: 400 * open }].filter((h) => h.rx > 3) : null;
      return [{ x: p.x - camX + ox, y: 226 + oy, rx: r.rx * open, ry: r.ry * open }].filter((h) => h.rx > 3);
    }

    /** All of it there is past what you can see: fog, with a hole in it, and heaps of it round the edge, coming and going. */
    shroud(ctx, camX, ox, oy) {
      const holes = this.clear(camX, ox, oy);
      if (!holes) return;
      if (!this.buf) this.buf = NT.Sprite.canvas(W, H);
      const b = this.buf.getContext('2d'), S = G.SMOTHER;
      b.globalCompositeOperation = 'source-over';
      this.tile(b, G.smother(), 0, camX, 0, 0, 0.5, 14, S.w);
      b.globalCompositeOperation = 'destination-out';
      b.fillStyle = '#000000';
      for (const h of holes) {
        b.beginPath();
        b.ellipse(h.x, h.y, h.rx, h.ry, 0, 0, TAU);
        b.fill();
      }
      b.globalCompositeOperation = 'source-over';
      for (const R of RINGS) for (const h of holes) this.ring(b, h, holes, R, camX);
      if (this.slots.length) {
        b.globalCompositeOperation = 'destination-out';
        b.lineCap = 'round';
        for (const q of this.slots) {
          if (q.w < 1) continue;
          b.lineWidth = q.w;
          b.beginPath();
          b.moveTo(q.x0 - camX + ox, q.y0 + oy);
          b.lineTo(q.x1 - camX + ox, q.y1 + oy);
          b.stroke();
        }
      }
      ctx.drawImage(this.buf, 0, 0);
    }

    ring(b, h, holes, R, camX) {
      const size = G.SIZES[R.size], half = size / 2, small = Math.min(1, h.rx / 60);
      for (let i = 0; i < R.n; i++) {
        const s = hash2(i, R.seed), a = ((i + s * 0.6) / R.n) * TAU, c = Math.cos(a), q = Math.sin(a);
        // (in and out; and lumps of it going by you as you walk)
        const off = (R.out + Math.sin(this.t * (0.5 + s * 0.5) + s * 40) * R.bob + Math.sin(a * 3 + camX * 0.011 * (q < 0 ? 1 : -1) + this.t * 0.35) * R.bob) * small;
        const x = h.x + c * (h.rx + off), y = h.y + q * (h.ry + off);
        if (x < -half || x > W + half || y < -half || y > H + half) continue;
        if (holes.length > 1 && holes.some((o) => o !== h && ((x - o.x) / (o.rx + 4)) ** 2 + ((y - o.y) / (o.ry + 4)) ** 2 < 1)) continue; // (inside another one)
        b.drawImage(G.puff(size, Math.round(((a + Math.PI) / TAU) * G.WAYS), i % G.VARIETY), Math.round(x - half), Math.round(y - half));
      }
    }
  }

  DarkForest.START = START;
  DarkForest.SWEEP = SWEEP;
  NT.DarkForest = DarkForest;
})(window.NT);
