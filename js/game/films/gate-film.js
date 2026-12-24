/*
 * Over the top of the great gate, and there it all is: a cutscene (js/game/states/film-state.js), between the climb
 * (js/game/play/forest-gate.js) and coming down the inside of it into the kingdom (js/game/states/kingdom-state.js).
 * Nobody says a word: the forest's song goes as you get to the top, and the kingdom's own (kingdomMusic) comes in as you
 * see it.
 *
 *   1  the top of the gate, from the kingdom's side: the rail, its gold leaves, the forest behind. A hand comes up over
 *      it and slaps down; another; and you haul yourself up between them, eyes squeezed shut. You get your breath. You
 *      open your eyes - the light comes up on your face - and whatever that is, it makes you jump
 *   2  from behind you, sat on the rail with your bow on your back: the elven kingdom. The camera goes up over your
 *      head and the whole of it opens out - the rooftops, the road up through them, the old city on its crags a long way
 *      off, the great trees - and the castle, all of it, from its steps to the gold leaf on the point of its spire
 *   3  the castle, close: up it from the great door, past the banners and the rose window, over the battlements, up
 *      the towers behind and the great tower, to the leaf at the very top, in the sun
 *   4  you again: taking it in, one side to the other. Then your brows come down. Right
 *   5  from behind the rail again: you've turned round, and down you go, a hold at a time, till there's only your
 *      hands on the rail - then one of them - then none. The castle's still there. Black
 *
 * The castle, the town and the sky are js/art/castle-view.js's; the old city and the trees with houses in are the
 * street's own (js/art/kingdom-views.js, js/art/kingdom-town.js). You're js/art/hero-film.js's, out in the sun. It's all
 * painted while the screen's black at the start, but for the castle close to and you on your way down: they're done, a
 * bit at a time, while the first shot plays.
 */
(function (NT) {
  'use strict';

  const { Ease, clamp, hash2 } = NT.Utils;
  const { Color, PixelBuffer, Relief } = NT;
  const HF = NT.HeroFilm, CV = NT.CastleView;
  const { ints, q, r2, noise2, shadeAt, tinted, Bits } = NT.FilmKit;
  const FA = () => NT.ForestArt, KT = () => NT.KingdomTown, KV = () => NT.KingdomViews;

  // painted once, kept till it's over
  const kept = new Map();
  function keep(key, make) {
    let v = kept.get(key);
    if (!v) kept.set(key, (v = make()));
    return v;
  }
  const { bloom, shaft, corners } = NT.FilmKit.daylight(keep); // (the light off the kingdom; the light coming down through the leaves)

  // --- the top of the gate -------------------------------------------------------------------------------------------

  const GOLD = ['#4a2c08', '#7c5212', '#b07f22', '#dcae3e', '#f6d872', '#fff3b4', '#fffdf0'];
  const IRON = { sun: ints(['#151a22', '#2a323e', '#465160', '#6a7686', '#98a3ae', '#cdd3d4', '#fbf7e6']), shade: ints(['#0c1016', '#171d26', '#262f3b', '#3a4553', '#546070', '#7d8896', '#ffeebc']) };
  const WOOD = { sun: ints(['#1a100a', '#2e1c11', '#48301c', '#66452a', '#87603c', '#a87e52']), shade: ints(['#0d0806', '#180f0a', '#261810', '#372417', '#4a3220', '#60432c']) };

  /** One of the gold leaves along the top of it, on its spike: s px a unit. ax, ay: the foot of the spike. */
  function spike(s, sun) {
    return keep('spike' + s + sun, () => {
      const w = Math.ceil(26 * s), h = Math.ceil(54 * s), R = new Relief(w, h), cx = w / 2, Y = (v) => h - 2 - v * s; // (v: up from the rail)
      const gold = R.material('gold', HF.litRamp('#d49c2c', 9, '#fff4c0', 0.68, '#2a1406'), { shine: 0.3, gloss: 18 }), iron = R.material('iron', HF.litRamp('#566272', 7, '#e8eef2', 0.62, '#0a0c12'), { shine: 0.3, gloss: 14 });
      R.limb(cx, Y(0), cx, Y(24), 1.7 * s, 1.5 * s, iron);
      for (const [v, r] of [[1.2, 3.6], [12, 2.7], [21, 3]]) R.sphere(cx, Y(v), r * s, r * 0.72 * s, gold, 0.1);
      // the leaf: two halves, folded down the middle, a vein to each point of the edge
      const L = 29, half = (t) => Math.sin(Math.PI * Math.min(1, Math.max(0, t)) ** 0.72) * 9.6;
      R.fill(cx - 11 * s, Y(21 + L), cx + 11 * s, Y(20), (x, y) => {
        const t = (Y(20.5) - y) / (L * s), u = Math.abs(x - cx) / s;
        return t >= 0 && t <= 1 && u <= half(t) + 0.5 * Math.abs(Math.sin(t * 16));
      }, gold, (x, y) => {
        const u = (x - cx) / s, t = (Y(20.5) - y) / (L * s);
        return [(u < 0 ? -0.62 : 0.62) + (u / 10) * 0.3, 0.12 - t * 0.35, 0.8];
      });
      for (let t = 0.02; t < 0.96; t += 0.004) R.shade(cx, Y(20.5 + t * L), 0.5);
      for (const side of [-1, 1]) for (let i = 1; i < 6; i++) for (let k = 0; k <= 1; k += 0.04) R.shade(cx + side * k * half(i / 6) * 0.9 * s, Y(20.5 + (i / 6) * L * 0.86 + k * 5.4), 0.62);
      const b = R.light({ ambient: sun ? 0.34 : 0.26, lights: sun ? [{ x: w * 1.5, y: -h * 0.5, z: 70 * s, power: 0.62 }] : [{ rim: true, power: 1.3, sharp: 1.6, dir: [0.6, -1], bias: 0.6 }, { x: w * 2, y: -h, z: 10 * s, power: 0.35 }], dither: 0.5, outline: (c) => Color.darkenInt(c, 0.42) });
      return { canvas: b.toCanvas(), ax: Math.round(cx), ay: h - 2 };
    });
  }

  const APART = 92; // (units from one leaf to the next: you come up between two)
  /** The rail along the top, w px of it, s px a unit (you're 90 tall): the beam, the doors under it. top: the row its edge is on. */
  function rail(w, s, sun) {
    return keep('rail' + [w, s, sun], () => {
      const top = Math.round(54 * s), h = top + Math.round(84 * s), b = new PixelBuffer(w, h), I = IRON[sun ? 'sun' : 'shade'], D = WOOD[sun ? 'sun' : 'shade'], G = ints(sun ? GOLD : ['#2e1c06', '#543710', '#80591a', '#aa7f2c', '#cda04a', '#f2d482', '#fff4c4']);
      const plank = Math.round(10 * s);
      for (let y = top; y < h; y++) for (let x = 0; x < w; x++) {
        const v = (y - top) / s, dx = x - w / 2;
        if (v < 11) {
          // the beam: rounded over the top, a line of gold let into it, rivets
          const inlay = v > 3.9 && v < 5.9, l = v < 0.9 ? 1 : v < 2.2 ? 0.8 : v < 7 ? 0.52 - (v - 2.2) * 0.03 : 0.3 - (v - 7) * 0.05;
          const mark = ((dx / s + 900) % 17) - 8.5, bud = Math.hypot(mark, v - 8.1) < 1.5;
          b.set(x, y, bud ? shadeAt(G, 0.5 + mark * 0.12 - (v - 8.1) * 0.16, x, y) : inlay ? shadeAt(G, 0.62 + Math.sin((dx / s) * 0.55) * 0.12 - (v > 5.2 ? 0.24 : 0), x, y) : shadeAt(I, l + (noise2(x * 0.09, y * 0.5, 4) - 0.5) * 0.12, x, y));
        } else {
          // the doors, the backs or the fronts of them: planks, a band of iron across
          const i = Math.floor((dx + 4000) / plank), e = (((dx + 4000) % plank) + plank) % plank, band = v > 38 && v < 48;
          if (band) {
            const m = ((dx / s + 900) % 14) - 7, bolt = Math.hypot(m, v - 43) < 2;
            b.set(x, y, bolt ? shadeAt(I, 0.66 + m * 0.08 - (v - 43) * 0.12, x, y) : shadeAt(I, v < 39 ? 0.7 : v > 47 ? 0.12 : 0.36, x, y));
            continue;
          }
          const grain = noise2(x * 0.7 + i * 9, y * 0.06, 7);
          b.set(x, y, shadeAt(D, (e < 1.4 ? 0.14 : 0.52 + (hash2(i, 3) - 0.5) * 0.16) + (grain - 0.5) * 0.36 - Math.max(0, 1 - (v - 11) / 7) * 0.4 - (v > 48 && v < 51 ? 0.24 : 0), x, y));
        }
      }
      const c = b.toCanvas(), g = c.getContext('2d'), L = spike(s, sun);
      for (let k = -8; k < 8; k++) {
        const x = Math.round(w / 2 + (k + 0.5) * APART * s);
        if (x > -30 * s && x < w + 30 * s) g.drawImage(L.canvas, x - L.ax, top + 1 - L.ay);
      }
      return { canvas: c, top };
    });
  }

  // --- behind you, in the first shot: the forest, from up in the leaves of it ------------------------------------------

  const DEEP = ints(['#0a1a16', '#10281e', '#193b26', '#26542f', '#397239', '#579447', '#86b95a']);

  // its great trunks, rank behind rank, the light coming down between them, furthest first: what to paint, and how far across it goes
  const RANKS = [
    [(F) => F.light(880, 480), 0],
    [(F) => F.trunks({ h: 480, base: 540, seed: 12, w: [13, 24], gap: [60, 130], haze: 0.55, glare: 0.5, branches: 0.9, under: 8, fill: '#9acb78' }), 0],
    [(F) => F.canopy({ h: 150, seed: 31, haze: 0.4, holes: 0.3, size: 20, sky: 0 }), -120],
    [(F) => F.trunks({ h: 480, base: 540, seed: 58, w: [36, 58], gap: [190, 330], haze: 0.16, glare: 0.2, branches: 1, under: 8, fill: '#9acb78' }), -40],
    [(F) => F.canopy({ h: 190, seed: 9, haze: 0.12, holes: 0.36, size: 24, sky: 0 }), -300],
  ];
  const rank = (i) => keep('rank' + i, () => RANKS[i][0](FA()));
  /** The forest you've come out of, from up here, in the shade. */
  function woods() {
    return keep('woods', () => {
      const c = NT.Sprite.canvas(880, 480), g = c.getContext('2d');
      RANKS.forEach(([, x], i) => g.drawImage(rank(i), x, 0));
      return tinted(c, '#5c8a7c');
    });
  }

  /** Branches, nearer, either side of you (w x h). */
  function boughs(w, h) {
    return keep('boughs', () => {
      const b = new PixelBuffer(w, h), rng = new NT.Utils.Random(4321);
      for (const [x, y, rx, ry, l] of [[22, 44, 50, 24, -0.2], [52, 16, 60, 22, -0.1], [2, 100, 30, 30, -0.24], [w - 26, 34, 56, 26, -0.1], [w - 62, 10, 60, 18, -0.04], [w - 2, 96, 28, 32, -0.18]]) FA().clump(b, x, y, rx, ry, DEEP, rng, { lit: l, n: 1.1 });
      return b.toCanvas();
    });
  }

  // --- the view ----------------------------------------------------------------------------------------------------------

  const S = CV.SIZE, HALF = 172;
  const castle = () => CV.castle(S, HALF);
  const HOME = { x: Math.round(CV.MID - HALF * S), y: Math.round(CV.FEET - CV.TOP * S) }; // (where its sheets go, in the view)
  const RAIL2 = 1100; // (how much of the rail there is, in the view)
  const SEAT = { x: 172, y: 302, s: 1.2 }; // (you on the rail: your middle, the rail's top, your size)

  const BEAMS2 = [[120, 60, 3], [300, 34, 5], [420, 84, 7], [610, 46, 9]], BEAMS3 = [[-60, 70, 3, 0], [210, 110, 7, 0], [470, 60, 9, 0], [160, 46, 5, 500], [440, 90, 11, 520]]; // (the light coming down: x, width, seed, y)
  const skyArt = () => CV.sky(740, 420, [640, 40], 560);
  const cloudArt = () => CV.clouds(1000, 240, 5, [{ x: 96, y: 166, w: 176 }, { x: 262, y: 104, w: 92 }, { x: 664, y: 176, w: 196 }, { x: 820, y: 112, w: 116 }, { x: 936, y: 168, w: 130 }]);

  /** The great trees' leaves, over the top corners of the view: open in the middle, where the light is. */
  function leaves() {
    return keep('leaves', () => {
      const src = FA().canopy({ h: 130, seed: 23, haze: 0.1, holes: 0.42, size: 22, sky: 0 }), c = NT.Sprite.canvas(760, 130), g = c.getContext('2d');
      g.drawImage(src, 112, 0, 290, 130, -40, 0, 290, 130);
      g.drawImage(src, 996, 0, 284, 130, 590, 0, 284, 130);
      return c;
    });
  }

  // the wind in the flags: a small one, n px long, off the point (x, y)
  function flag(ctx, x, y, t, cols, n = 6, tall = 3) {
    for (let u = 1; u <= n; u++) {
      const dy = Math.round(Math.sin(t * 7 - u * 0.9 + x) * 0.9 * (u / n)), h = Math.max(1, Math.round(tall * (1 - (u / n) * 0.6)));
      ctx.fillStyle = cols[u % 3 === 0 ? 0 : 1];
      ctx.fillRect(x + u, y + dy, 1, h);
    }
  }
  const CLOTHS = [['#b8322e', '#e2574a'], ['#1f7a4a', '#46b070']];

  /** Smoke off a chimney at (x, y), going up and away to the right; k: how big. */
  function smoke(ctx, x, y, t, k, seed) {
    const n = Math.round(7 + k * 9);
    ctx.fillStyle = '#f4f4e6';
    for (let i = 0; i < n; i++) {
      const v = (i + ((t * 2.2 + seed) % 1)) / n, r = 1 + v * 2.6 * k;
      ctx.globalAlpha = 0.5 * (1 - v) * Math.min(1, v * 5);
      ctx.fillRect(Math.round(x + Math.sin(v * 5 + t * 0.9 + seed) * 2.2 * v * k + v * v * 13 * k), Math.round(y - v * 24 * k), Math.ceil(r), Math.ceil(r));
    }
    ctx.globalAlpha = 1;
  }

  // a white dove, flying to the right: close to (wings up, level, down), and further off
  const DOVE = [
    ['....WW.......', '....WWw......', '.....WWw.....', '.....WWWw....', '..WWWWWWWWo..', 'www.WWWWWWWy.', '.....wwww....'],
    ['.............', '..WWw........', '...WWWWw.....', '....WWWWWw...', '..WWWWWWWWo..', 'www.WWWWWWWy.', '.....wwww....'],
    ['.............', '.............', '..WWWWWWWWo..', 'www.WWWWWWWy.', '....WWWWww...', '....WWWw.....', '....WWw......'],
  ];
  const FAR = [['..W....', '..WW...', 'wWWWWW.', '..ww...'], ['.......', '.WWW...', 'wWWWWW.', '..ww...'], ['.......', 'wWWWWW.', '..WWw..', '..W....']];
  const FEATHER = { W: '#ffffff', w: '#c6d6dc', o: '#3a3440', y: '#e8a24a' };
  const dove = (far, f) => keep('dove' + far + f, () => {
    const rows = (far ? FAR : DOVE)[f], c = NT.Sprite.canvas(rows[0].length, rows.length), x = c.getContext('2d');
    rows.forEach((r, j) => [...r].forEach((ch, i) => {
      if (ch === '.') return;
      x.fillStyle = FEATHER[ch];
      x.fillRect(i, j, 1, 1);
    }));
    return c;
  });

  /** A bird (f: its wings, going round), as big as k (over 1: that close): a dove, or a little v a long way off. dir: which way. */
  function bird(ctx, x, y, f, k, dir = 1) {
    x = Math.round(x);
    y = Math.round(y);
    if (k > 0.34) {
      const c = dove(k > 0.6 ? 0 : 1, [0, 1, 2, 1][f & 3]), n = k > 1.5 ? 2 : 1;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(dir * n, n);
      ctx.drawImage(c, -(c.width >> 1), -(c.height >> 1));
      ctx.restore();
      return;
    }
    const up = [1, 0, -1, 0][f & 3];
    ctx.fillStyle = '#4f7f80';
    for (let u = -2; u <= 2; u++) ctx.fillRect(x + u, y - Math.round((Math.abs(u) / 2) * up), 1, 1);
  }

  /** A glint: four points of light, k (0-1) of the way through it, r px long at its longest. */
  function glint(ctx, x, y, k, r) {
    const n = Math.round(Math.sin(clamp(k, 0, 1) * Math.PI) * r);
    if (n < 1) return;
    ctx.fillStyle = '#fffef2';
    ctx.fillRect(x - n, y, n * 2 + 1, 1);
    ctx.fillRect(x, y - n, 1, n * 2 + 1);
    if (n > 2) ctx.fillRect(x - 1, y - 1, 3, 3);
  }

  // --- the light on you --------------------------------------------------------------------------------------------------

  const LIGHT = {
    front: { ambient: 0.3, lights: [{ x: 70, y: -150, z: 80, power: 0.74 }, { x: -50, y: -50, z: 60, power: 0.12 }] }, // (the kingdom's, in your face)
    back: { ambient: 0.24, lights: [{ rim: true, power: 1.25, sharp: 1.7, dir: [0.6, -1], bias: 0.6 }, { x: 70, y: -130, z: 50, power: 0.34 }] }, // (and from behind you: against it)
  };
  const ONE = 1.7; // (your size in the first shot, on its half-size canvas)

  NT.Films.gate = {
    create(film) {
      const g = film.game, look = HF.look(film.hero, true), S1 = {}, bits = new Bits();
      const tw = (props, sec, ease = Ease.inOutSine, obj = S1) => g.tweens.to(obj, props, sec, { ease });
      const wide = 17, SEEN = 1.2; // (seconds from the light on your face to the cut to what you're looking at)

      // --- your face ----------------------------------------------------------------------------------------------------
      const brows = (name) => {
        const b = HF.BROWS[name];
        return { l0: b[0][0], l1: b[0][1], r0: b[1][0], r1: b[1][1] };
      };
      const browsTo = (name, sec = 0.2) => {
        g.tweens.kill(S1.brow);
        return g.tweens.to(S1.brow, brows(name), sec, { ease: Ease.outQuad });
      };
      const face = () => ({ eyes: S1.eyes, brows: [[q(S1.brow.l0, 0.4), q(S1.brow.l1, 0.4)], [q(S1.brow.r0, 0.4), q(S1.brow.r1, 0.4)]] });
      const pose = (more) => Object.assign({ rail: q(S1.rail, 2), wide, breath: q(S1.breath, 0.5), startle: q(S1.startle, 0.17), turn: q(S1.turn, 0.25), up: q(S1.up, 0.25) }, face(), more);
      const you1 = () => HF.front(look, pose(S1.lines ? { lines: true } : null), { scale: ONE, light: LIGHT.front });
      const you2 = (breath = q(S1.breath, 0.5)) => HF.front(look, { rail: 71, wide: 19, sat: true, breath }, { scale: SEAT.s, light: LIGHT.back, back: true });
      const you5 = () => HF.front(look, pose(), { scale: SEAT.s, light: LIGHT.back });
      /** You on your way down, the rail r down from the top of your head. */
      const going = (r) => {
        const b = brows('serious');
        return pose({ rail: r, breath: 0, startle: 0, turn: 0, up: -0.5, eyes: 'serious', brows: [[q(b.l0, 0.4), q(b.l1, 0.4)], [q(b.r0, 0.4), q(b.r1, 0.4)]] });
      };
      const grip = (s, side, light) => HF.grip(look, { scale: s, side, light });

      // --- what's to be painted before it's wanted ---------------------------------------------------------------------
      const W1 = 400, H1 = 236; // (the first shot's canvas: half size)
      const close = CV.castle(3, 112), closeSky = () => CV.sky(720, 700, [620, 60], 620);
      // (while it's still black at the start)
      const first = [...RANKS.map((_, i) => () => rank(i)), woods, () => boughs(W1, H1), () => rail(W1, ONE, true), bloom, corners];
      for (const side of [-1, 1]) first.push(() => grip(ONE, side, LIGHT.front), () => grip(SEAT.s, side, LIGHT.back), () => HF.reach(look, { scale: ONE, side, light: LIGHT.front }));
      first.push(...castle().jobs, skyArt, cloudArt, leaves, () => KV().heights(150), () => KT().treeCity(330), () => CV.town(0), () => CV.town(1), () => CV.town(2), () => rail(RAIL2, SEAT.s, false));
      first.push(...BEAMS2.map(([, w, seed]) => () => shaft(w, 420, seed)), ...BEAMS3.map(([, w, seed]) => () => shaft(w, 640, seed)), closeSky);
      // (and while the first shot's on: a lot of small things)
      const rest = [0, 0.5, 1].map((b) => () => tinted(you2(b).canvas, '#fff0d6')).concat(close.jobs);
      for (let f = 0; f < 4; f++) rest.push(() => (KT().pennant(0, f), KT().pennant(2, f)));
      for (let r = 58; r >= -8; r -= 2) rest.push(() => tinted(HF.front(look, going(r), { scale: SEAT.s, light: LIGHT.back }).canvas, '#fff0d6'));

      // --- 1 and 4: you, over the rail --------------------------------------------------------------------------------------

      const RAIL1 = 136; // (the rail's top edge, on that canvas)
      const shot1 = {
        w: W1 * 2, h: H1 * 2, cam0: { x: W1, y: 220 },
        layers: [
          { depth: 0.4, ox: -40, oy: -16, image: woods },
          { depth: 0.75, px: 2, ox: 0, oy: () => Math.sin(film.t * 1.1) * 1.4, image: () => boughs(W1, H1) },
          { depth: 0.9, draw: (ctx) => S1.motes.draw(ctx) },
          { depth: 1, px: 2, draw: (ctx) => {
            const cx = W1 >> 1, R = rail(W1, ONE, true), hop = Math.round(S1.jolt * 1.4);
            // a hand on its way up: behind the rail till it's over it
            [-1, 1].forEach((side, i) => {
              const k = S1.hand[i];
              if (k <= 0 || k >= 1) return;
              const f = HF.reach(look, { scale: ONE, side, light: LIGHT.front }), up = k < 0.7 ? 24 - 50 * Math.sin((k / 0.7) * (Math.PI / 2)) : -26 + 22 * ((k - 0.7) / 0.3) ** 2;
              ctx.drawImage(tinted(f.canvas, '#fff3dc'), Math.round(cx + side * wide * ONE - f.ax), Math.round(RAIL1 - f.ay + up));
            });
            if (S1.rail > -6) {
              const f = you1();
              ctx.drawImage(tinted(f.canvas, '#fff3dc'), Math.round(cx - f.ax), Math.round(RAIL1 - S1.rail * ONE - (f.ay - 97 * ONE)));
            }
            ctx.drawImage(R.canvas, 0, RAIL1 - R.top + hop);
            [-1, 1].forEach((side, i) => {
              if (S1.hand[i] < 1) return;
              const f = grip(ONE, side, LIGHT.front);
              ctx.drawImage(tinted(f.canvas, '#fff3dc'), Math.round(cx + side * wide * ONE - f.ax), Math.round(RAIL1 - f.ay + hop));
            });
            // (in the trees' shade, till you look up)
            if (S1.shade > 0.01) {
              ctx.globalCompositeOperation = 'source-atop';
              ctx.fillStyle = 'rgba(16, 44, 40, ' + r2(S1.shade) + ')';
              ctx.fillRect(0, 0, W1, H1);
              ctx.globalCompositeOperation = 'source-over';
            }
          } },
          { depth: 1.1, draw: (ctx) => bits.draw(ctx) },
          { screen: true, blend: 'multiply', image: corners },
          { screen: true, blend: 'lighter', alpha: () => S1.bloom, image: bloom },
        ],
        update(dt) {
          S1.motes.update(dt);
          bits.update(dt);
          S1.jolt = Math.max(0, S1.jolt - dt * 6);
          if (Math.random() < dt * 9) S1.motes.add({ x: 60 + Math.random() * 680, y: 60 + Math.random() * 300, vx: -6 + Math.random() * 12, vy: -4 + Math.random() * 12, life: 3 + Math.random() * 2, fadeIn: 0.8, size: Math.random() < 0.3 ? 2 : 1, color: Math.random() < 0.5 ? '#f6ffc0' : '#c8f08a', alpha: 0.5, wob: 6 });
          if (Math.random() < dt * 1.1) bits.add({ x: 300 + Math.random() * 420, y: 60, vx: -26, vy: 34, wob: 26, life: 4, size: 3, color: Math.random() < 0.5 ? '#8ec85a' : '#5ea04a', alpha: 0.9 });
        },
      };

      // --- 2 and 5: the kingdom ------------------------------------------------------------------------------------------------

      const sheet = (k, depth) => ({ depth, ox: -CV.PAD, oy: CV.TOWN.y, draw: (ctx) => {
        const T = CV.town(k), every = [9, 4, 2][k], size = [0.5, 0.8, 1.3][k];
        ctx.drawImage(T.canvas, 0, 0);
        T.smoke.forEach((c, i) => i % every === 0 && smoke(ctx, c.x + CV.PAD, c.y - CV.TOWN.y, film.t + i, size, i * 0.37));
      }, w: CV.TOWN.w, h: CV.TOWN.h });
      const shot2 = {
        w: 640, h: 420, cam0: { x: 320, y: 180 },
        layers: [
          { depth: 0.02, ox: -50, oy: -30, image: skyArt },
          { depth: 0.05, ox: () => -60 - film.t * 2.2, oy: -10, image: cloudArt },
          { depth: 0.08, ox: -334, oy: 88, w: 1280, h: 150, draw: (ctx) => {
            const c = KV().heights(150);
            ctx.drawImage(c, 0, 0);
            ctx.fillStyle = '#ffffff';
            for (const f of c.falls) for (let i = 0; i < f.w * 3; i++) {
              const deep = f.y1 - f.y0, at = (film.t * (24 + hash2(i, 5) * 14) + hash2(i, 6) * deep) % deep;
              ctx.fillRect(f.x + (i % f.w), Math.round(f.y0 + at), 1, Math.ceil(Math.min(5, deep - at)));
            }
          } },
          { depth: 0.1, w: 640, h: 200, draw: (ctx) => {
            // birds, a long way off, going round the towers
            for (let i = 0; i < 11; i++) {
              const a = film.t * (0.32 + (i % 3) * 0.05) + i * 0.57, near = Math.sin(a);
              bird(ctx, CV.MID + Math.cos(a) * (104 + (i % 4) * 16), 78 + near * 13 + (i % 5) * 5, Math.floor(film.t * 8 + i), 0.3);
            }
          } },
          { depth: 0.16, ox: -232, oy: -74, image: () => KT().treeCity(330) },
          { depth: 0.28, ox: HOME.x, oy: HOME.y, w: Math.ceil(HALF * 2 * S), h: 300, draw: (ctx) => {
            const c = castle();
            for (const f of c.flags) if (f.back) flag(ctx, f.x, f.y, film.t, CLOTHS[f.c]);
            ctx.drawImage(c.back(), 0, 0);
            const L = c.leaf;
            glint(ctx, L.x + 2, L.y - 2, (film.t * 0.42) % 1.9, 7);
          } },
          { depth: 0.3, ox: HOME.x, oy: HOME.y, w: Math.ceil(HALF * 2 * S), h: 300, draw: (ctx) => {
            const c = castle();
            for (const f of c.flags) if (!f.back) flag(ctx, f.x, f.y, film.t, CLOTHS[f.c]);
            ctx.drawImage(c.front(), 0, 0);
          } },
          sheet(0, 0.38), sheet(1, 0.52),
          // the light, coming down across it all
          { depth: 0.4, blend: 'lighter', w: 900, h: 420, ox: -60, oy: -60, draw: (ctx) => {
            BEAMS2.forEach(([x, w, seed], i) => {
              ctx.globalAlpha = 0.13 + 0.06 * Math.sin(film.t * 0.6 + i * 1.7);
              ctx.drawImage(shaft(w, 420, seed), x, 0);
            });
            ctx.globalAlpha = 1;
          } },
          sheet(2, 0.72),
          { depth: 0.6, ox: -60, oy: -34, image: leaves },
          { depth: 0.8, draw: (ctx) => {
            // the doves you've put up off the rooftops: up past you, and off toward the castle
            for (const b of S1.doves) if (b.t > 0 && b.t < b.life) {
              const u = b.t / b.life;
              bird(ctx, b.x + b.vx * b.t + Math.sin(b.t * 2 + b.ph) * 5, b.y - b.up * (1 - (1 - u) ** 2), Math.floor(b.t * 13 + b.ph), 1.1 - u * 0.85, b.vx > 0 ? 1 : -1);
            }
          }, h: 420 },
          { depth: 1, ox: -60, w: 760, h: 460, draw: (ctx) => {
            const R = rail(RAIL2, SEAT.s, false), cx = 60 + SEAT.x, off = Math.round(cx - RAIL2 / 2); // (you're between two of its leaves)
            const f = S1.five ? you5() : you2(), y = SEAT.y - (S1.five ? S1.rail : 71) * SEAT.s - (f.ay - 97 * SEAT.s);
            if (!S1.five || S1.rail > -6) ctx.drawImage(tinted(f.canvas, '#fff0d6'), Math.round(cx - f.ax), Math.round(y));
            ctx.drawImage(R.canvas, off, SEAT.y - R.top);
            if (S1.five) [-1, 1].forEach((side, i) => {
              const k = S1.hand[i];
              if (k <= 0) return;
              const h = grip(SEAT.s, side, LIGHT.back);
              ctx.drawImage(tinted(h.canvas, '#fff0d6'), Math.round(cx + side * wide * SEAT.s - h.ax), Math.round(SEAT.y - h.ay));
            });
          } },
          { depth: 1.15, h: 420, draw: (ctx) => bits.draw(ctx) },
          { screen: true, blend: 'multiply', image: corners },
          { screen: true, blend: 'lighter', alpha: () => S1.bloom, image: bloom },
        ],
        update(dt) {
          bits.update(dt);
          for (const b of S1.doves) b.t += dt;
          if (Math.random() < dt * 3) bits.add({ x: 200 + Math.random() * 520, y: 20 + Math.random() * 60, vx: -34 - Math.random() * 20, vy: 16 + Math.random() * 16, wob: 22, life: 7, size: 2, color: Math.random() < 0.6 ? '#f6b4cc' : '#a8d873', alpha: 0.95 });
        },
      };

      // --- 3: up the castle ------------------------------------------------------------------------------------------------------

      const FROM = 640, TO = 92; // (the camera's rows, on its sheets: at the door, and at the leaf)
      const slow = (d) => (FROM - TO) * (1 - d); // (a layer that goes slower: lined up when you get to the top)
      const pennants = (ctx, back) => {
        for (const f of close.flags) if (!!f.back === back) {
          const c = KT().pennant(f.c ? 2 : 0, Math.floor(film.t * 7 + f.x) & 3);
          ctx.drawImage(c, Math.round(f.x), Math.round(f.y - 2));
        }
      };
      const shot3 = {
        w: 672, h: 816, cam0: { x: 336, y: FROM },
        layers: [
          { depth: 0.1, ox: -24, oy: () => slow(0.1) - 240, image: closeSky },
          { depth: 0.16, ox: () => -150 - film.t * 3, oy: slow(0.16) + 20, image: cloudArt },
          { depth: 0.24, w: 672, h: 420, oy: slow(0.24) - 60, draw: (ctx) => {
            for (let i = 0; i < 9; i++) {
              const a = film.t * (0.5 + (i % 3) * 0.07) + i * 0.7;
              bird(ctx, 336 + Math.cos(a) * (120 + (i % 4) * 34), 130 + Math.sin(a) * 26 + (i % 5) * 12, Math.floor(film.t * 9 + i), 0.5, Math.sin(a) > 0 ? -1 : 1);
            }
          } },
          { depth: 0.84, oy: slow(0.84), draw: (ctx) => {
            pennants(ctx, true);
            ctx.drawImage(close.back(), 0, 0);
            const L = close.leaf;
            glint(ctx, L.x + 6, L.y - 6, (film.t - S1.top) / 0.9, 20);
            glint(ctx, L.x - 7, L.y + 8, (film.t - S1.top - 0.5) / 0.7, 9);
          } },
          { depth: 1, draw: (ctx) => {
            pennants(ctx, false);
            ctx.drawImage(close.front(), 0, 0);
            ctx.fillStyle = '#ffffff';
            for (const f of close.falls) for (let i = 0; i < f.w * 2; i++) {
              const deep = f.y1 - f.y0, at = (film.t * (110 + hash2(i, 5) * 60) + hash2(i, 6) * deep) % deep;
              ctx.fillRect(f.x + (i % f.w), Math.round(f.y0 + at), 1, Math.min(12, deep - at));
            }
          } },
          { depth: 0.9, blend: 'lighter', w: 900, h: 1160, oy: slow(0.9) - 330, ox: -80, draw: (ctx) => {
            BEAMS3.forEach(([x, w, seed, y], i) => {
              ctx.globalAlpha = 0.13 + 0.06 * Math.sin(film.t * 0.7 + i * 1.7);
              ctx.drawImage(shaft(w, 640, seed), x, y);
            });
            ctx.globalAlpha = 1;
          } },
          { depth: 1.25, draw: (ctx) => {
            bits.draw(ctx);
            for (const [t0, x0, y0, vx, vy] of [[1.7, 40, 470, 150, -96], [2.1, 10, 520, 158, -104], [2.6, 700, 330, -140, -84], [3.0, 740, 372, -146, -90]]) {
              const t = film.t - S1.up3 - t0;
              if (t > 0 && t < 6) bird(ctx, x0 + vx * t, y0 + vy * t + Math.sin(t * 3 + x0) * 5, Math.floor(t * 12 + x0), 2, Math.sign(vx));
            }
          } },
          { screen: true, blend: 'multiply', image: corners },
          { screen: true, blend: 'lighter', alpha: () => S1.bloom, image: bloom },
        ],
        update(dt) {
          bits.update(dt);
          if (Math.random() < dt * 9) bits.add({ x: 60 + Math.random() * 700, y: film.cam.y - 220 + Math.random() * 60, vx: -30 - Math.random() * 24, vy: 30 + Math.random() * 26, wob: 26, life: 5, size: Math.random() < 0.3 ? 3 : 2, color: Math.random() < 0.7 ? '#f6b4cc' : '#fff0f4', alpha: 0.95 });
        },
      };

      // --- how it goes ---------------------------------------------------------------------------------------------------------------

      /** A hand up over the rail, and down on it. */
      function* slap(i) {
        const up = tw({ [i]: 0.99 }, 0.36, Ease.linear, S1.hand);
        yield () => up.done;
        S1.hand[i] = 1;
        S1.jolt = 1;
        film.sound('gateGrab');
        film.shake(0.16);
        const x = W1 + (i ? 1 : -1) * wide * ONE * 2;
        for (let k = 0; k < 7; k++) bits.add({ x: x + (Math.random() - 0.5) * 26, y: RAIL1 * 2 - 2, vx: (Math.random() - 0.5) * 60, vy: -10 - Math.random() * 30, ay: 120, life: 0.5 + Math.random() * 0.4, size: 2, color: Math.random() < 0.5 ? '#c8c4a4' : '#8aa07a', alpha: 0.8, fadeIn: 0.02 });
      }
      /** The doves go up. */
      const doves = () => {
        S1.doves = [];
        for (let i = 0; i < 13; i++) S1.doves.push({ x: 236 + Math.random() * 190, y: 330 + Math.random() * 30, vx: 14 + Math.random() * 44, up: 150 + Math.random() * 90, t: -0.2 - Math.random() * 0.9, life: 4.6 + Math.random(), ph: Math.random() * 9 });
      };

      return {
        *play() {
          Object.assign(S1, { rail: -8, hand: [0, 0], breath: 0, startle: 0, turn: 0, up: 0, eyes: 'tight', brow: brows('knit'), shade: 0.42, bloom: 0, jolt: 0, lines: false, motes: new Bits(), doves: [], five: false, top: 1e9, up3: 1e9 });
          film.prepare(first);
          yield film.ready();
          film.prepare(rest);
          film.clock();
          film.drift = 1.1;
          g.audio.ambient(true, 'forest');

          // 1: up over it
          film.cut(shot1);
          film.fadeTo(0, 0.45);
          film.move({ zoom: 1.07, y: 212 }, 5, Ease.inOutSine);
          yield 0.6;
          yield* slap(0);
          yield 0.34;
          yield* slap(1);
          yield 0.26;
          film.sound('gateHaul');
          const heave = tw({ rail: 25 }, 0.5, Ease.outQuad);
          yield () => heave.done;
          const sag = tw({ rail: 20 }, 0.22, Ease.inOutSine);
          yield () => sag.done;
          const over = tw({ rail: 58 }, 0.6, Ease.outCubic);
          yield () => over.done;
          // (a breath)
          S1.eyes = 'shut';
          browsTo('calm', 0.25);
          film.sound('breath');
          tw({ breath: 1 }, 0.35);
          yield 0.45;
          tw({ breath: 0 }, 0.3);
          yield 0.2;
          S1.eyes = 'open';
          yield 0.22;
          // the light, and what it's coming off (and the kingdom's own song, coming in under it)
          const seen = film.t;
          film.sound('castleReveal', { group: 'reveal', hit: SEEN });
          g.audio.music.playLoop(NT.Config.assets.kingdomMusic);
          tw({ shade: 0, bloom: 0.6 }, 0.6, Ease.outQuad);
          yield 0.16;
          S1.eyes = 'wide';
          S1.lines = true;
          browsTo('startle', 0.08);
          film.sound('gasp');
          const jump = tw({ startle: 0.51, up: 0.5 }, 0.1, Ease.outQuad);
          yield () => jump.done;
          yield 0.16;
          tw({ startle: 0 }, 0.4);
          yield 0.22;
          S1.lines = false;
          browsTo('up', 0.3);
          yield film.at(seen + SEEN);

          // 2: there it is
          bits.list = [];
          S1.startle = 0;
          S1.breath = 0;
          S1.bloom = 0.5;
          doves();
          film.sound('pigeons');
          film.cut(shot2);
          film.cam.zoom = 1.5;
          film.cam.x = 268;
          film.cam.y = 216;
          film.flashOf('#fff8dc', 0.9, 1.3);
          film.move({ zoom: 1, x: 320 }, 3.6, Ease.inOutCubic);
          film.move({ y: 142 }, 5.8, Ease.inOutSine);
          tw({ bloom: 0.08 }, 2.2);
          for (let i = 0; i < 3; i++) {
            tw({ breath: i % 2 ? 0 : 1 }, 1.4);
            yield 1.5;
          }
          yield 1.7;

          // 3: the castle, from its door to the top of it
          bits.list = [];
          S1.bloom = 0.1;
          film.cut(shot3);
          film.flashOf('#fff8dc', 0.5, 0.6);
          S1.up3 = film.t;
          const crane = film.move({ y: TO }, 6, Ease.inOutSine);
          yield 4.9;
          tw({ bloom: 0.34 }, 1.2);
          yield () => crane.done;
          S1.top = film.t;
          film.sound('glint');
          yield 1.25;

          // 4: you, taking it in
          bits.list = [];
          Object.assign(S1, { eyes: 'wide', brow: brows('up'), turn: -0.5, up: 0.5, breath: 0, bloom: 0.3, shade: 0 });
          film.cut(shot1);
          film.cam.zoom = 1.42;
          film.cam.y = 150; // (your hands just out of it)
          film.move({ zoom: 1.56 }, 2.9, Ease.inOutSine);
          yield 0.5;
          tw({ turn: 0.5 }, 0.8);
          yield 0.95;
          tw({ turn: 0, up: 0 }, 0.35);
          S1.eyes = 'shut';
          yield 0.13;
          S1.eyes = 'open';
          browsTo('calm', 0.2);
          yield 0.42;
          // (right, then)
          S1.eyes = 'serious';
          browsTo('serious', 0.16);
          film.sound('clothShift');
          yield 0.75;

          // 5: and down
          bits.list = [];
          Object.assign(S1, { five: true, rail: 58, hand: [1, 1], bloom: 0.06, turn: 0, up: 0 });
          film.cut(shot2);
          film.cam.zoom = 1.34;
          film.cam.x = 276;
          film.cam.y = 206;
          film.move({ zoom: 1.2, x: 300, y: 190 }, 4.6, Ease.inOutSine);
          yield 0.35;
          tw({ up: -0.5 }, 0.25); // (a look down)
          yield 0.45;
          for (const to of [36, 15, -8]) {
            film.sound('gateGrab', { volume: 0.7 });
            const down = tw({ rail: to }, 0.42, Ease.inOutQuad);
            yield () => down.done;
            yield 0.16;
          }
          S1.hand[0] = 0;
          film.sound('gateGrab', { volume: 0.5 });
          yield 0.42;
          S1.hand[1] = 0;
          film.sound('gateGrab', { volume: 0.4 });
          yield 0.75;
          g.audio.music.stop(1.5);
          const out = film.fadeTo(1, 0.9);
          yield () => out.done;
          yield 0.2;
        },
        exit() {
          g.audio.music.stop(0.6);
          kept.clear();
          CV.clear();
          HF.clear();
        },
      };
    },
  };
})(window.NT);
