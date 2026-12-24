/*
 * The elven kingdom's town, dressed: everything in it that's only there to look at, drawn in code
 * (js/game/play/kingdom-street.js puts it all about; the houses and the cover are js/art/kingdom-art.js, the big
 * pictures js/art/kingdom-views.js).
 *
 *   up in the trees  treeCity(h): a TILE-wide layer (it wraps), between the far-off towers and the next street's
 *                    roofs - the part of the city that's up in the trees: trunks with platforms round them, round
 *                    houses on the platforms (lit windows, cone roofs), stairs winding up, rope bridges from one
 *                    tree to the next with lanterns hung under them; all of it in the haze. Its bridges ([{ x0, x1,
 *                    deck(u), rail(u) }], u how far over you are, 0-1): for whoever's crossing - mite(look, f).
 *                    lantern(c): a paper one, to hang on a long cord out of the great trees; halo(r): its light
 *   on the houses    sign(kind, style, dir, f): a shop's sign on its iron bracket (SIGNS: the kinds; f: how it's
 *                    swinging, 0-2). line(w, kind, seed): something strung from one upstairs window to the next -
 *                    'bunting', 'lanterns' (paper ones, lit), 'washing' (somebody's shirts and sheets), 'garland'.
 *                    awning(w, c): a striped one, over a window. hanging(seed): a basket of flowers on a chain.
 *                    pennant(c, f): a turret's, flying (f 0-3)
 *   by the doors     prop(kind, seed) (PROPS: pots of flowers and ferns, a broom, a basket, logs, a water butt, a
 *                    watering can, a crate of apples, a stool, a ladder, sacks, a chalkboard, boots, a bucket);
 *                    cat(look, pose, f): asleep (two frames: breathing) or sat up (three: its tail)
 *   in the street    decal(kind, seed): what's lying on the cobbles (DECALS: a drain, moss, leaves, petals, a
 *                    puddle, straw, an apple, a crack, hopscotch in chalk, a chalk drawing, a feather);
 *                    gutter(): the channel down the middle (a TILE wide); kerb(h): the pavement along this side,
 *                    flagstones, its kerb along the top (a TILE wide)
 *   close up         front(kind, seed): along the very bottom, nearer than the street, in shade - railings, a
 *                    flower box, ferns, bollards with a chain between, big pots
 *   the gardens      gardenWall(w): a low white wall, pillars with urns on them, railings between; tree(kind,
 *                    seed): 'blossom' (pink) or 'leafy'
 *   alive            pigeon(look, f) (0 stood, 1 pecking, 2-3 flying), puff(r) (a bit of chimney smoke)
 *
 * Light comes from up on the right. Everything's made once and kept.
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer, Utils } = NT;
  const C = (h) => Color.toInt(h);
  const { clamp, TAU } = Utils;
  const bayer = PixelBuffer.bayer;
  const K = () => NT.KingdomArt, GA = () => NT.GateArt, FA = () => NT.ForestArt;
  const cache = new Map();
  const kept = (name, fn) => {
    let c = cache.get(name);
    if (!c) {
      c = fn();
      if (c instanceof PixelBuffer) c = c.toCanvas();
      cache.set(name, c);
    }
    return c;
  };
  const ramp = (...a) => a.map(C);
  const shade = (r, L, x, y) => GA().shade(r, L, x, y);
  const pick = (r, L) => r[clamp(Math.round(L * (r.length - 1)), 0, r.length - 1)];
  const HAZE = '#d8ecb4';
  const hazy = (r, k) => r.map((c) => C(Color.mix(Color.intToHex(c), HAZE, k)));
  const rim = (c) => Color.darkenInt(c, 0.45);

  const CLAY = ramp('#4a2216', '#7a3a22', '#a8562e', '#cc7a44', '#e8a46a');
  const WICKER = ramp('#4a3418', '#6e5026', '#94703a', '#b89254', '#d8b474');
  const PINK = ramp('#7a3a5a', '#b05a82', '#dc86a8', '#f2b2c8', '#fcdce6', '#fff4f8');
  const WATER = ramp('#55707a', '#7a9aa2', '#a6c6c8', '#d6ecea', '#f6fff8');
  const CHALK = ['#f4f2ea', '#f2c4d4', '#bcdcf0', '#f4e49c'].map(C);
  const CATS = [
    ramp('#4a240e', '#86461a', '#c0742c', '#e4a252', '#f6cf96'), // ginger
    ramp('#24262a', '#43474e', '#6a7077', '#939aa0', '#c0c5c9'), // grey
    ramp('#101014', '#1e1e24', '#2e2e36', '#44444e', '#62626c'), // black
    ramp('#6e645c', '#9e9286', '#c8bcae', '#e8dfd0', '#fbf6ec'), // cream
  ];
  const PIGEONS = [ramp('#2e323c', '#4e5462', '#767c8a', '#9ea4b0', '#c8ccd4'), ramp('#3c3430', '#605650', '#8a8078', '#b2aaa0', '#dcd6cc')];

  // --- up in the trees ---------------------------------------------------------------------------------

  /** Specks of leaves in an ellipse (like the forest's clumps, but they stop at the edge instead of wrapping). */
  function blob(b, cx, cy, rx, ry, R, rng, o = {}) {
    const n = Math.round(rx * ry * (o.n || 1.3));
    const list = [];
    for (let i = 0; i < n; i++) {
      const a = rng.range(0, TAU), r = Math.sqrt(rng.next()) * 1.02, nx = Math.cos(a) * r, ny = Math.sin(a) * r;
      list.push([cx + nx * rx, cy + ny * ry, 0.47 - ny * 0.38 + nx * 0.16 + rng.range(-0.16, 0.16) + (o.lit || 0)]);
    }
    list.sort((p, q) => p[2] - q[2]);
    for (const [x, y, L] of list) {
      const c = pick(R, L), put = o.put || ((xx, yy, cc) => b.set(xx, yy, cc));
      put(Math.floor(x), Math.floor(y), c);
      put(Math.floor(x) + 1, Math.floor(y), c);
      put(Math.floor(x), Math.floor(y) + 1, c);
    }
  }

  /** The city up in the trees, a TILE wide (it wraps), h tall: see the top. */
  function treeCity(h) {
    const T = K().TILE, b = new PixelBuffer(T, h), rng = new Utils.Random(4242), k = 0.4;
    const put = (x, y, c) => FA().put(b, x, y, c), noise = FA().noise2;
    const bark = hazy(ramp('#2c3a2c', '#41523a', '#5e6b45', '#808a55', '#a3aa6c'), k + 0.06);
    const wood = hazy(K().TIMBER, k), rope = hazy(ramp('#3a2e1e', '#5e4c30', '#8a7650'), k);
    const roofs = K().ROOFS.map((r) => hazy(r, k)), walls = K().PLASTERS.map((r) => hazy(r, k));
    const lit = hazy(K().LIT, 0.1), leaf = hazy(ramp('#1f5236', '#2f7039', '#48923d', '#6cb544', '#9bd554'), k);
    // the trees: evenly round (so the gap over the join's no different)
    const n = 6, trees = [];
    for (let i = 0; i < n; i++) trees.push({ x: ((i + 0.5 + rng.range(-0.2, 0.2)) * T) / n, w: rng.range(15, 22), ph: rng.range(0, TAU), seed: rng.int(1, 999), decks: [] });
    const cxAt = (t, y) => t.x + Math.sin(y * 0.011 + t.ph) * 3;
    const halfAt = (t, y) => t.w / 2 + Math.max(0, y - (h - 40)) * 0.2;
    const addDeck = (t, d) => {
      for (const e of t.decks) if (Math.abs(e.y - d.y) < 26) {
        e.l = Math.max(e.l, d.l);
        e.r = Math.max(e.r, d.r);
        e.hut = e.hut || d.hut;
        return e;
      }
      t.decks.push(d);
      return d;
    };
    // the bridges, from each tree to the next, mostly (where they go says where the platforms are)
    const bridges = [];
    for (let i = 0; i < n; i++) {
      if (!rng.chance(0.8)) continue;
      const y = rng.int(64, h - 66), a = trees[i], c = trees[(i + 1) % n];
      bridges.push({ a, c, da: addDeck(a, { y, l: rng.int(5, 10), r: rng.int(9, 14) }), dc: addDeck(c, { y: y + rng.int(-8, 8), l: rng.int(9, 14), r: rng.int(5, 10) }) });
    }
    // ...and a platform or two more on each, with a house on it
    for (const t of trees) for (let j = rng.int(1, 2); j > 0; j--) addDeck(t, { y: rng.int(40, h - 56), l: rng.int(10, 22), r: rng.int(10, 22), hut: true });
    for (const t of trees) t.decks.sort((p, q) => p.y - q.y);
    // the trunks
    for (const t of trees) {
      for (let y = 0; y < h; y++) {
        const cx = cxAt(t, y), half = halfAt(t, y);
        for (let x = Math.round(cx - half); x < Math.round(cx + half); x++) {
          const u = (x - (cx - half)) / (2 * half);
          let L = 0.12 + u * 0.7 + (noise(x * 0.5, y * 0.04, t.seed) - 0.5) * 0.34;
          if (u > 0.84) L += 0.1;
          put(x, y, shade(bark, L, x, y));
        }
      }
      // leafy boughs off them, here and there
      for (let j = 0; j < 3; j++) {
        const y = rng.int(10, h - 80), s = rng.chance(0.5) ? -1 : 1, x0 = cxAt(t, y) + s * halfAt(t, y);
        for (let q = 0; q < 14; q++) put(x0 + s * q, y - q * 0.4, bark[1]);
        blob(b, x0 + s * 16, y - 8, 11, 6, leaf, rng, { put, n: 1 });
      }
    }
    // the stairs round each trunk, from one platform to the next (only the front of them: the rest's round the back)
    const stair = (t, y0, y1) => {
      for (let y = y0; y < y1; y++) {
        const a = (y - y0) * 0.085 + t.ph, half = halfAt(t, y) + 1.5;
        if (Math.cos(a) < -0.15) continue;
        const x = cxAt(t, y) + Math.sin(a) * half;
        put(x, y, wood[4]);
        put(x + 1, y, wood[3]);
        put(x, y + 1, wood[1]);
        if ((y - y0) % 5 === 0) put(x, y - 3, rope[1]);
      }
    };
    for (const t of trees) {
      for (let i = 0; i < t.decks.length; i++) stair(t, t.decks[i].y + 3, i + 1 < t.decks.length ? t.decks[i + 1].y : h);
    }
    // the platforms: struts under them back to the trunk, planks, a railing
    for (const t of trees) for (const d of t.decks) {
      const cx = cxAt(t, d.y), half = halfAt(t, d.y), x0 = Math.round(cx - half - d.l), x1 = Math.round(cx + half + d.r);
      for (let s = 0; s < d.l; s++) put(x0 + 1 + s, d.y + 2 + s * 0.8, wood[2]);
      for (let s = 0; s < d.r; s++) put(x1 - 1 - s, d.y + 2 + s * 0.8, wood[2]);
      for (let x = x0; x <= x1; x++) {
        put(x, d.y, wood[5]);
        put(x, d.y + 1, wood[3]);
        put(x, d.y + 2, wood[1]);
        if ((x - x0) % 5 === 0) for (let q = 1; q < 5; q++) put(x, d.y - q, wood[2]);
        put(x, d.y - 5, wood[4]);
      }
      // a lantern off each end, vines hanging off
      for (const ex of [x0 + 1, x1 - 1]) {
        put(ex, d.y + 3, rope[0]);
        put(ex, d.y + 4, lit[3]);
        put(ex, d.y + 5, lit[2]);
      }
      for (let v = rng.int(1, 3); v > 0; v--) {
        const vx = rng.int(x0 + 2, x1 - 2), len = rng.int(4, 12);
        for (let q = 0; q < len; q++) put(vx + Math.round(Math.sin(q * 0.6) * 0.6), d.y + 3 + q, leaf[q % 3 === 0 ? 3 : 1]);
      }
      // ...and the house on it, round, a cone of a roof (on the trunk, or out to one side)
      if (!d.hut) continue;
      const hw = rng.int(14, 22), hh = rng.int(9, 13), side = rng.int(-1, 1);
      const hx = Math.round(side < 0 ? x0 + hw / 2 + 1 : side > 0 ? x1 - hw / 2 - 1 : cx), base = d.y - 1;
      const P = walls[rng.int(0, 3)], R = rng.chance(0.4) ? leaf : roofs[rng.int(0, 3)];
      for (let y = base - hh; y <= base; y++) for (let x = Math.round(hx - hw / 2); x < Math.round(hx + hw / 2); x++) {
        put(x, y, shade(P, GA().roundLit((x - (hx - hw / 2) + 0.5) / hw) * 0.7 + 0.15, x, y));
      }
      const doorX = hx + rng.int(-3, 3);
      for (let y = base - 6; y <= base; y++) for (let x = doorX - 1; x <= doorX + 1; x++) if (y > base - 6 || x === doorX) put(x, y, wood[0]);
      for (const wx of [hx - Math.round(hw / 4) - 1, hx + Math.round(hw / 4) + 1]) {
        if (Math.abs(wx - doorX) < 3) continue;
        put(wx, base - hh + 3, lit[rng.chance(0.7) ? 3 : 1]);
        put(wx, base - hh + 4, lit[2]);
        put(wx + 1, base - hh + 3, lit[2]);
        put(wx + 1, base - hh + 4, lit[1]);
      }
      const rh = Math.round(hw * 0.75), top = base - hh;
      for (let y = top - rh; y <= top; y++) {
        const q = (y - (top - rh)) / rh, half2 = (hw / 2 + 2) * Math.pow(q, 0.85);
        for (let x = Math.floor(hx - half2); x <= Math.ceil(hx + half2); x++) {
          put(x, y, shade(R, 0.25 + ((x - (hx - half2)) / (2 * half2 + 0.01)) * 0.5 - ((top - y) % 3 === 0 ? 0.12 : 0), x, y));
        }
      }
      put(hx, top - rh - 1, hazy(GA().GOLD, 0.2)[4]);
      put(hx, top - rh - 2, hazy(GA().GOLD, 0.2)[3]);
    }
    // the rope bridges: a deck of planks sagging between, a rope rail, lanterns hung under
    const ways = [];
    for (const br of bridges) {
      const A = br.da, B = br.dc;
      const xa = cxAt(br.a, A.y) + halfAt(br.a, A.y) + A.r, xb0 = cxAt(br.c, B.y) - halfAt(br.c, B.y) - B.l, xb = xb0 < xa ? xb0 + T : xb0;
      const span = xb - xa, sag = 3 + span * 0.045;
      const deck = (u) => Math.round(A.y + (B.y - A.y) * u + Math.sin(u * Math.PI) * sag), rail = (u) => Math.round(A.y - 6 + (B.y - A.y) * u + Math.sin(u * Math.PI) * sag * 0.8);
      ways.push({ x0: xa, x1: xb, deck, rail });
      let lantern = rng.int(8, 16);
      for (let x = Math.floor(xa); x <= xb; x++) {
        const u = (x - xa) / span, y = deck(u), ry = rail(u);
        put(x, y, wood[(x >> 1) % 2 ? 4 : 2]);
        put(x, y + 1, wood[1]);
        put(x, ry, rope[2]);
        if (x % 4 === 0) for (let yy = ry + 1; yy < y; yy++) put(x, yy, rope[0]);
        if (--lantern <= 0) {
          lantern = rng.int(18, 28);
          put(x, y + 2, rope[0]);
          put(x, y + 3, lit[3]);
          put(x + 1, y + 3, lit[4]);
          put(x, y + 4, lit[2]);
          put(x + 1, y + 4, lit[3]);
          put(x, y + 5, lit[1]);
        }
      }
    }
    const c = b.toCanvas();
    c.bridges = ways;
    c.rope = Color.intToHex(rope[2]);
    return c;
  }

  /** Somebody crossing one of those bridges, facing right (f 0-3: walking): no more than a few px of them, in the haze. */
  function miteArt(look, f) {
    const b = new PixelBuffer(6, 10), k = 0.24, hair = hazy(ramp('#5a3a1e', '#d8b050', '#2a2024', '#e8e4da', '#8a4a24'), k)[look % 5], skin = hazy(ramp('#f0c8a0', '#c89468'), k)[look % 3 === 2 ? 1 : 0];
    const top = hazy(K().CLOTHS[look % 5], k), leg = hazy(ramp('#3a3230', '#5a4a3a'), k)[look % 2], step = [[1, 3], [2, 2], [3, 1], [2, 3]][f % 4];
    b.rect(2, 0, 2, 1, hair);
    b.set(1, 1, hair);
    b.set(2, 1, hair);
    b.set(3, 1, skin);
    b.set(2, 2, skin);
    b.set(3, 2, skin);
    if (look % 2) b.set(1, 2, hair);
    for (let y = 3; y < 7; y++) for (let x = 1; x < 4; x++) b.set(x, y, top[y === 3 ? 3 : x === 1 ? 1 : 2]);
    if (look % 3 === 1) for (let x = 1; x < 5; x++) b.set(x, 7, top[1]); // (a skirt)
    if (look % 4 === 3) b.rect(4, 5, 2, 2, hazy(WICKER, k)[3]); // (a basket)
    for (let y = 7 + (look % 3 === 1 ? 1 : 0); y < 9; y++) for (const x of step) b.set(x, y, leg);
    return b;
  }

  /** A paper lantern (c: its colour, of CLOTHS), lit, a tassel on the bottom of it. */
  function lanternArt(c) {
    const b = new PixelBuffer(11, 17), P = hazy(K().CLOTHS[c % 5], 0.12), lit = K().LIT, G = GA().GOLD, cx = 5;
    for (let y = 2; y < 12; y++) {
      const hw = Math.round(4.4 * Math.sqrt(Math.max(0, 1 - ((y - 6.5) / 5.6) ** 2)));
      for (let x = cx - hw; x <= cx + hw; x++) {
        const d = Math.hypot((x - cx - 0.5) / 4, (y - 7) / 5);
        b.set(x, y, d < 0.42 ? lit[4] : d < 0.7 ? lit[3] : (x - cx + 20) % 3 === 0 ? P[2] : P[3]);
      }
    }
    for (let x = 3; x < 8; x++) for (const y of [1, 12]) b.set(x, y, G[y === 1 ? 3 : 2]);
    b.set(cx, 0, G[2]);
    for (let y = 13; y < 17; y++) b.set(cx, y, P[y === 13 ? 1 : 2]);
    b.outline(rim);
    return b;
  }

  /** The light round a lantern, r px of it: thinning out (dithered). Drawn 'lighter'. */
  function haloArt(r) {
    const b = new PixelBuffer(r * 2, r * 2), c = [C('#6a5420'), C('#4a3a16'), C('#2e2410')];
    for (let y = 0; y < r * 2; y++) for (let x = 0; x < r * 2; x++) {
      const d = Math.hypot(x + 0.5 - r, y + 0.5 - r) / r, L = (1 - d) * 3;
      if (d < 1) {
        const k = Math.floor(L) + (L % 1 > bayer(x, y) ? 1 : 0);
        if (k > 0) b.set(x, y, c[3 - Math.min(3, k)]);
      }
    }
    return b;
  }

  /** A pennant off the top of a turret, flying out to the right (cloth c; f 0-3: how it's rippling). */
  function pennantArt(c, f) {
    const b = new PixelBuffer(19, 13), P = K().CLOTHS[c % 5];
    for (let u = 0; u < 16; u++) {
      const a = f * (TAU / 4) - u * 0.55, y0 = 3 + Math.round(Math.sin(a) * (0.4 + u * 0.09)), deep = Math.round(6 - u * 0.34), lit = Math.cos(a);
      for (let v = 0; v < deep; v++) b.set(1 + u, y0 + v + Math.round(u * 0.1), v === deep - 1 && u < 14 ? GA().GOLD[3] : P[lit > 0.3 ? 3 : lit < -0.4 ? 1 : 2]);
    }
    b.outline(rim);
    return b;
  }

  // --- signs -------------------------------------------------------------------------------------------

  // what each sign's got painted on it (a: its darkest, then lighter; the letters as in the map)
  const ICONS = {
    bread: [['..aaaaa..', '.abbbbba.', 'abcbcbcba', 'abbbbbbba', '.aaaaaaa.'], { a: '#6a3a14', b: '#c07a34', c: '#f0c47a' }],
    boot: [['.aaa....', '.aba....', '.aba....', '.abaa...', '.abbbaa.', 'abbbbbba', 'aaaaaaaa'], { a: '#3a2214', b: '#8a5a2e' }],
    key: [['.aaa.....', 'ab.ba....', 'a...aaaaa', 'ab.ba.a.a', '.aaa.....'], { a: '#c3942f', b: '#f8e392' }],
    mug: [['.ccccc..', 'aaaaaaa.', 'abbbbba.a', 'abbbbba.a', 'abbbbbaa', '.aaaaa..'], { a: '#4c2a14', b: '#a8703a', c: '#fffbea' }],
    potion: [['..cc..', '..aa..', '.abba.', 'abddba', 'adddda', 'adddda', '.aaaa.'], { a: '#2c4448', b: '#c4dcb4', c: '#a2621a', d: '#b06ae0' }],
    book: [['.aaa.aaa.', 'abbbabbba', 'abccaccba', 'abbbabbba', 'aaaaaaaaa'], { a: '#5a2066', b: '#fffbea', c: '#9a9280' }],
    fish: [['..aaaa...a', '.abbbbaaba', 'acbbbbbbba', '.abbbbaaba', '..aaaa...a'], { a: '#2a58a0', b: '#8ab6f0', c: '#ffffff' }],
    hammer: [['aaaaaa', 'abbbba', 'aaaaaa', '..cc..', '..cc..', '..cc..', '..cc..'], { a: '#20242b', b: '#8a929c', c: '#7d5532' }],
    herb: [['...a...', '.a.a.a.', '.aaaaa.', 'a.aaa.a', '..aaa..', '...b...', '...b...'], { a: '#46a862', b: '#2a6a3a' }],
    shirt: [['aa...aa', 'abaaaba', 'abbbbba', '.abbba.', '.abbba.', '.aaaaa.'], { a: '#1c3a6a', b: '#6a9ae0' }],
    apple: [['...b..', '..bc..', '.aaaa.', 'aadaaa', 'aaaaaa', '.aaaa.'], { a: '#d04a3e', b: '#4c311e', c: '#46a862', d: '#f8c8b0' }],
    candle: [['..a..', '.aba.', '..a..', '.ccc.', '.cdc.', '.cdc.', 'eeeee'], { a: '#f2a83a', b: '#fff4cc', c: '#f6f0dc', d: '#d8ceb4', e: '#8e631a' }],
  };
  const SIGNS = Object.keys(ICONS);
  // the boards' paint
  const BOARDS = [['#e8dcc0', '#c8b894'], ['#2e5a3c', '#20402c'], ['#7a2a2a', '#5a1c1c'], ['#2c3e66', '#1e2c4c']].map((p) => p.map(C));

  /**
   * A shop's sign, hung by two chains from an iron bracket out of the wall: style 0 a board, 1 a round one, 2 a
   * shield; dir 1 the bracket out to the right (-1, the left); f how it's swinging (0-2: its board a px left,
   * still, a px right). The canvas's top left is where the bracket meets the wall (mirrored, its top right).
   */
  function signArt(kind, style, dir, f) {
    const [rows, map] = ICONS[kind];
    const iw = Math.max(...rows.map((r) => r.length)), ih = rows.length;
    const bw = Math.max(13, iw + 6), bh = Math.max(12, ih + 6), arm = bw + 5, Wd = arm + 4, Ht = bh + 8;
    const b = new PixelBuffer(Wd, Ht), I = GA().IRON, G = GA().GOLD, T = K().TIMBER;
    const X = (x) => (dir > 0 ? x : Wd - 1 - x);
    const set = (x, y, c) => b.set(X(x), y, c);
    // the bracket: an arm out from the wall, a curl under it, a scroll at the end
    for (let x = 0; x < arm; x++) {
      set(x, 1, I[4]);
      set(x, 2, I[2]);
    }
    for (let q = 0; q < 6; q++) set(q, 7 - q, I[3]);
    set(arm, 1, I[3]);
    set(arm, 2, I[3]);
    set(arm, 3, I[2]);
    set(arm - 1, 3, I[2]);
    set(0, 0, I[1]);
    set(0, 3, I[1]);
    // the board, hung under it (swung a px: s)
    const s = f - 1, bx = 3 + s, by = 6, paint = BOARDS[(kind.length + style) % BOARDS.length];
    const inBoard = (u, v) => {
      if (style === 1) return ((u + 0.5 - bw / 2) / (bw / 2)) ** 2 + ((v + 0.5 - bh / 2) / (bh / 2)) ** 2 <= 1;
      if (style === 2) return v < bh * 0.55 || Math.abs(u + 0.5 - bw / 2) < (bw / 2) * (1 - (v - bh * 0.55) / (bh * 0.45)) ** 0.7;
      return !((u === 0 || u === bw - 1) && (v === 0 || v === bh - 1));
    };
    for (let v = 0; v < bh; v++) for (let u = 0; u < bw; u++) {
      if (!inBoard(u, v)) continue;
      const edge = !inBoard(u - 1, v) || !inBoard(u + 1, v) || !inBoard(u, v - 1) || !inBoard(u, v + 1);
      set(bx + u, by + v, edge ? (u > bw / 2 ? T[4] : T[2]) : paint[v > bh - 3 || u < 2 ? 1 : 0]);
    }
    // the chains (a link every other px), from the arm down to the board's corners
    for (const cx of [2, bw - 3]) for (let y = 3; y < by; y++) set(Math.round(3 + cx + ((y - 3) / (by - 3)) * s), y, (y % 2 ? I[4] : I[2]));
    // what's painted on it, in the middle
    const cmap = {};
    for (const key in map) cmap[key] = C(map[key]);
    const ox = bx + Math.floor((bw - iw) / 2), oy = by + Math.floor((bh - ih) / 2);
    rows.forEach((r, v) => {
      for (let u = 0; u < r.length; u++) if (cmap[r[u]]) set(ox + (dir > 0 ? u : iw - 1 - u), oy + v, cmap[r[u]]);
    });
    set(bx + bw - 3, by + 2, G[4]); // (a glint off its varnish)
    b.outline(rim);
    return b;
  }

  // --- strung across -----------------------------------------------------------------------------------

  /** What a line's drooping to at u (0-1 along it): its sag, s px at the middle. */
  const droop = (u, s) => 1 + 4 * s * u * (1 - u);

  /** Something strung along, w wide (see the top): the line sagging, what's on it. */
  function lineArt(w, kind, seed) {
    const rng = new Utils.Random(seed * 13 + w), s = clamp(w * 0.1, 3, 9), b = new PixelBuffer(w + 2, 32);
    const yAt = (x) => droop(x / Math.max(1, w - 1), s);
    const cord = kind === 'garland' ? null : kind === 'washing' ? C('#d8d0bc') : K().TIMBER[2];
    if (cord) for (let x = 0; x < w; x++) b.set(x, Math.round(yAt(x)), cord);
    const CL = K().CLOTHS;
    if (kind === 'bunting') {
      for (let x = 2, i = rng.int(0, 4); x < w - 5; x += 7, i++) {
        const cl = CL[i % CL.length], y0 = Math.round(yAt(x + 2)) + 1;
        for (let q = 0; q < 6; q++) for (let j = 0; j < 5 - Math.round(q * 0.8); j++) {
          const xx = x + Math.round(q * 0.4) + j;
          b.set(xx, y0 + q, cl[j === 0 ? 1 : 2 + (xx > x + 2 ? 1 : 0)]);
        }
      }
    } else if (kind === 'lanterns') {
      const papers = [CL[0], CL[3], CL[2], CL[1], CL[4]];
      for (let x = 5, i = rng.int(0, 4); x < w - 4; x += 12, i++) {
        const P = papers[i % papers.length], y0 = Math.round(yAt(x)) + 1, lit = K().LIT;
        b.template(['.a.', '.a.', 'bcb', 'cdc', 'cec', 'cdc', 'bcb', '.a.'], { a: K().TIMBER[1], b: P[1], c: P[2], d: P[3], e: lit[4] }, x - 1, y0);
      }
    } else if (kind === 'washing') {
      const whites = [K().CANVAS[3], K().CANVAS[4], C('#dcecf4'), CL[1][3], CL[0][3], CL[3][3], CL[2][3]];
      for (let x = 3; x < w - 8;) {
        const what = rng.int(0, 4), c = whites[rng.int(0, whites.length - 1)], d = Color.darkenInt(c, 0.82);
        const iw = [9, 7, 12, 7, 3][what], y0 = Math.round(yAt(x + iw / 2)) + 1;
        if (x + iw > w - 3) break;
        const peg = C('#8a6a44');
        if (what === 0) { // a shirt
          b.template(['aa.....aa', 'aaaaaaaaa', 'aaaabaaaa', '.aaaaaaab', '..aaaaab.', '..aaaaab.', '..aaaaab.', '..aaaaab.'], { a: c, b: d }, x, y0);
        } else if (what === 1) { // trousers
          b.template(['aaaaaaa', 'aaaaaab', 'aaa.aab', 'aaa.aab', 'aaa.aab', 'aaa.aab', 'aa..ab.', 'aa..ab.', 'aa..ab.'], { a: c, b: d }, x, y0);
        } else if (what === 2) { // a sheet, folded over the line
          const band = CL[(seed + x) % 5];
          for (let xx = 0; xx < 12; xx++) for (let yy = 0, hem = 11 + (Math.sin(xx * 0.9 + seed) > 0 ? 1 : 0); yy <= hem; yy++) {
            const fold = xx % 4 === 3 || xx === 11;
            b.set(x + xx, y0 + yy, yy === 7 || yy === 9 ? band[fold ? 1 : 2] : fold || yy === hem ? d : c);
          }
        } else if (what === 3) { // a dress
          b.template(['.aaaaa.', 'aaaaaaa', '.aaaab.', '.aaaab.', '.aaaab.', 'aaaaaab', 'aaaaaab', 'aaaaaaab'], { a: c, b: d }, x, y0);
        } else { // socks
          b.template(['aa.aa', 'aa.aa', 'aa.aa', 'aaa.aaa'], { a: CL[rng.int(0, 4)][2] }, x, y0);
        }
        b.set(x + 1, y0 - 1, peg);
        b.set(x + iw - 2, y0 - 1, peg);
        x += iw + rng.int(2, 5);
      }
    } else { // a garland: leaves all along, flowers in it, ribbons off the ends
      for (let x = 0; x < w; x++) {
        const y = Math.round(yAt(x));
        b.set(x, y, K().LEAVES[(x * 7) % 5 < 2 ? 3 : 2]);
        b.set(x, y + 1, K().LEAVES[1]);
        if (x % 3 === 0) b.set(x, y - 1, K().LEAVES[4]);
        if (x % 6 === 2) b.set(x, y, K().PETALS[(x / 6 | 0) % 7]);
        if (x % 6 === 5) b.set(x, y + 2, K().LEAVES[2]);
      }
      for (const ex of [1, w - 2]) for (let q = 0; q < 6; q++) b.set(ex + (q % 2), Math.round(yAt(ex)) + 2 + q, CL[0][2]);
    }
    return b;
  }

  // --- on the walls -------------------------------------------------------------------------------------

  /** An awning over a window, w wide: stripes (cloth c, and white), the edge cut in scallops, a rail along the top. */
  function awningArt(w, c) {
    const b = new PixelBuffer(w, 9), CL = K().CLOTHS[c % K().CLOTHS.length], wh = K().CANVAS, I = GA().IRON;
    for (let x = 0; x < w; x++) {
      b.set(x, 0, I[3]);
      const stripe = Math.floor(x / 3) % 2, deep = 6 + (x % 3 === 1 ? 1 : 0); // (the scallops)
      for (let y = 1; y < deep; y++) b.set(x, y, stripe ? (y > 4 ? wh[2] : wh[4]) : CL[y > 4 ? 1 : y === 1 ? 3 : 2]);
    }
    b.outline(rim);
    return b;
  }

  /** A basket of flowers hung from the wall by a chain: trailing leaves, flowers spilling over. */
  function hangingArt(seed) {
    const b = new PixelBuffer(16, 22), rng = new Utils.Random(seed + 313), L = K().LEAVES, P = K().PETALS, I = GA().IRON;
    for (let y = 0; y < 8; y++) b.set(8, y, y % 2 ? I[4] : I[2]);
    for (let x = 4; x < 13; x++) b.set(x, 0, I[3]); // (the bracket it's off)
    for (let y = 12; y < 17; y++) for (let x = 3 + (y - 12); x < 14 - (y - 12); x++) b.set(x, y, WICKER[(x + y) % 3 === 0 ? 1 : y === 12 ? 4 : 2 + (x > 9 ? 1 : 0)]);
    for (let i = 0; i < 40; i++) {
      const x = rng.int(2, 13), y = rng.int(7, 12);
      b.set(x, y, rng.chance(0.45) ? P[(seed + rng.int(0, 2)) % 7] : L[rng.int(2, 4)]);
    }
    for (let k = 0; k < 4; k++) { // (trailing down the sides)
      const x = [2, 4, 12, 14][k], len = rng.int(4, 8);
      for (let q = 0; q < len; q++) b.set(x + (q % 3 === 2 ? 1 : 0), 12 + q, L[q % 2 ? 2 : 3]);
    }
    b.outline(rim);
    return b;
  }

  // --- by the doors ------------------------------------------------------------------------------------

  /** A clay pot, lip and all, standing at the bottom of b (cx its middle, hw half its width, ph its height). */
  function potAt(b, cx, F, hw, ph, R = CLAY) {
    for (let y = F - ph + 2; y <= F; y++) {
      const t = (y - (F - ph + 2)) / (ph - 2), half = hw - t * hw * 0.3;
      for (let x = Math.round(cx - half); x < Math.round(cx + half); x++) b.set(x, y, R[clamp(Math.round(1 + ((x - cx + half) / (2 * half)) * 3 - (y > F - 2 ? 1 : 0)), 0, R.length - 1)]);
    }
    for (let x = Math.round(cx - hw - 1); x < Math.round(cx + hw + 1); x++) {
      b.set(x, F - ph, R[R.length - 1]);
      b.set(x, F - ph + 1, R[2]);
    }
  }

  const PROPS = ['fern', 'flowers', 'bush', 'broom', 'basket', 'logs', 'butt', 'can', 'apples', 'stool', 'ladder', 'sacks', 'board', 'boots', 'bucket'];

  /** Something stood by a door (see PROPS), on the bottom row of its canvas. */
  function propArt(kind, seed) {
    const rng = new Utils.Random(seed * 31 + kind.length * 7), L = K().LEAVES, P = K().PETALS, T = K().TIMBER, I = GA().IRON;
    let b;
    if (kind === 'fern' || kind === 'flowers' || kind === 'bush') {
      b = new PixelBuffer(16, 24);
      const F = 23;
      potAt(b, 8, F, 4.5, 8, seed % 3 === 2 ? GA().STONE.slice(2) : CLAY);
      if (kind === 'fern') {
        for (const [dx, len] of [[-2, 9], [2, 9], [-4, 7], [4, 7], [0, 11], [-1, 6], [1, 6]]) for (let q = 0; q < len; q++) {
          const t = q / len, x = 8 + dx * t * 1.5, y = F - 9 - q * 0.95 + t * t * Math.abs(dx) * 1.6;
          b.set(x, y, L[t > 0.6 ? 4 : 2]);
          if (q % 2 === 0) b.set(x + (dx < 0 ? -1 : 1), y + 1, L[3]);
        }
      } else if (kind === 'flowers') {
        for (let i = 0; i < 26; i++) {
          const x = rng.int(3, 12), y = rng.int(F - 16, F - 9);
          b.set(x, y + 1, L[rng.int(1, 3)]);
          if (rng.chance(0.5)) b.set(x, y, P[(seed + i) % 3 === 0 ? 4 : rng.int(0, 6)]);
          else b.set(x, y, L[rng.int(2, 4)]);
        }
      } else {
        for (let y = F - 19; y <= F - 8; y++) for (let x = 2; x < 14; x++) {
          const d = Math.hypot((x + 0.5 - 8) / 6, (y + 0.5 - (F - 13.5)) / 6);
          if (d <= 1) b.set(x, y, shade(L, 0.75 - d * 0.35 + (x - 8) * 0.04 - (y - (F - 19)) * 0.02, x, y));
        }
      }
    } else if (kind === 'broom') {
      b = new PixelBuffer(10, 26);
      for (let y = 0; y < 18; y++) b.set(2 + Math.round(y * 0.22), y, T[y % 6 === 0 ? 3 : 4]);
      for (let y = 17; y < 25; y++) for (let x = 3 - Math.round((y - 17) * 0.3); x <= 7 + Math.round((y - 17) * 0.2); x++) b.set(x, y, K().SAND[(x + y) % 3 === 0 ? 1 : y > 22 ? 2 : 3]);
      for (let x = 3; x <= 7; x++) b.set(x, 18, T[2]);
    } else if (kind === 'basket') {
      b = new PixelBuffer(16, 11);
      const F = 10, what = seed % 3;
      for (let y = F - 5; y <= F; y++) for (let x = 1 + (y === F ? 1 : 0); x < 15 - (y === F ? 1 : 0); x++) b.set(x, y, WICKER[(x + (y % 2) * 2) % 4 === 0 ? 1 : y === F - 5 ? 4 : 2 + (x > 9 ? 1 : 0)]);
      for (let x = 2; x < 14; x++) {
        const c = what === 0 ? (x % 3 === 0 ? C('#f07a5e') : C('#d04a3e')) : what === 1 ? (x % 4 === 0 ? C('#6a3a14') : C('#c07a34')) : P[(x + seed) % 7];
        b.set(x, F - 6, c);
        if (x % 2 === 0) b.set(x, F - 7, c);
        if (x > 3 && x < 12 && x % 3 === 1) b.set(x, F - 8, what === 2 ? L[3] : c);
      }
      for (let x = 4; x < 12; x++) b.set(x, F - 10 + Math.round(Math.abs(x - 7.5) * 0.5), WICKER[3]); // (its handle)
    } else if (kind === 'logs') {
      b = new PixelBuffer(24, 15);
      const F = 14;
      for (const [cx, cy] of [[4, F - 3], [10, F - 3], [16, F - 3], [7, F - 8], [13, F - 8], [10, F - 12.5], [20, F - 3]]) {
        if (cx === 20 && seed % 2) continue;
        for (let y = Math.floor(cy - 3); y <= cy + 3; y++) for (let x = Math.floor(cx - 3); x <= cx + 3; x++) {
          const d = Math.hypot(x + 0.5 - cx - 0.5, y + 0.5 - cy - 0.5);
          if (d > 3) continue;
          b.set(x, y, d > 2.3 ? T[2] : d > 1.4 ? WICKER[3] : d > 0.7 ? WICKER[4] : WICKER[2]);
        }
      }
    } else if (kind === 'butt') {
      b = new PixelBuffer(22, 24);
      K().barrelAt(b, 3, 23, 19);
      for (let x = 3; x < 19; x++) b.set(x, 4, C('#5a7a84'));
      for (let y = 0; y < 5; y++) b.set(16, y, I[3]); // (the downpipe into it)
      b.set(17, 0, I[2]);
    } else if (kind === 'can') {
      b = new PixelBuffer(14, 9);
      const F = 8, G = [C('#2a5a4a'), C('#3f7f62'), C('#62a47e'), C('#9ad0a8')];
      for (let y = F - 5; y <= F; y++) for (let x = 4; x < 11; x++) b.set(x, y, G[y === F - 5 ? 3 : x > 8 ? 2 : 1]);
      for (let q = 0; q < 4; q++) b.set(3 - q, F - 3 - q, G[2]); // (the spout)
      b.set(0, F - 7, G[3]);
      for (let x = 5; x < 10; x++) b.set(x, F - 7 + (x === 5 || x === 9 ? 1 : 0), G[0]); // (the handle)
    } else if (kind === 'apples') {
      b = new PixelBuffer(18, 13);
      const F = 12;
      for (let y = F - 7; y <= F; y++) for (let x = 1; x < 17; x++) b.set(x, y, T[(y - (F - 7)) % 3 === 0 ? 2 : x > 12 ? 5 : 4]);
      for (let x = 2; x < 16; x++) {
        b.set(x, F - 8, x % 3 === 0 ? C('#88c060') : C('#d04a3e'));
        if (x % 2) b.set(x, F - 9, x % 5 === 0 ? C('#f8c8b0') : C('#b83a32'));
        if (x > 4 && x < 13 && x % 3 === 2) b.set(x, F - 10, C('#d04a3e'));
      }
    } else if (kind === 'stool') {
      b = new PixelBuffer(12, 10);
      for (let x = 1; x < 11; x++) {
        b.set(x, 1, T[5]);
        b.set(x, 2, T[3]);
      }
      for (let y = 3; y < 10; y++) {
        b.set(2 - Math.round((y - 3) * 0.2), y, T[3]);
        b.set(9 + Math.round((y - 3) * 0.2), y, T[4]);
      }
      for (let x = 3; x < 9; x++) b.set(x, 6, T[2]);
      if (seed % 2) for (let x = 3; x < 8; x++) b.set(x, 0, K().CLOTHS[seed % 5][2]); // (a cushion)
    } else if (kind === 'ladder') {
      b = new PixelBuffer(16, 52);
      for (let y = 0; y < 52; y++) {
        const x = Math.round(y * 0.16);
        b.set(x + 1, y, T[3]);
        b.set(x + 9, y, T[5]);
        if (y % 6 === 3) for (let q = x + 2; q < x + 9; q++) b.set(q, y, T[4]);
      }
    } else if (kind === 'sacks') {
      b = new PixelBuffer(20, 14);
      const F = 13, S = K().CANVAS;
      for (const [cx, hw, hh] of [[6, 5, 10], [14, 4.5, 8]]) {
        for (let y = F - hh; y <= F; y++) {
          const t = (y - (F - hh)) / hh, half = hw * (0.55 + 0.45 * Math.sin(Math.min(1, t * 1.3) * Math.PI * 0.5));
          for (let x = Math.round(cx - half); x < Math.round(cx + half); x++) b.set(x, y, S[clamp(Math.round(1 + ((x - cx + half) / (2 * half)) * 2.4 - (y === F ? 1 : 0)), 0, 4)]);
        }
        b.set(cx, F - hh - 1, S[1]);
        b.set(cx - 1, F - hh - 2, S[2]);
        b.set(cx + 1, F - hh - 2, S[2]);
        b.set(cx - 1, F - hh + 1, T[2]); // (tied)
        b.set(cx, F - hh + 1, T[2]);
      }
    } else if (kind === 'board') {
      b = new PixelBuffer(14, 20);
      const F = 19, slate = C('#28362e'), chalk = CHALK;
      for (let y = 1; y < F; y++) {
        const k = (y - 1) / (F - 1), x0 = 6 - Math.round(k * 5), x1 = 7 + Math.round(k * 5);
        for (let x = x0; x <= x1; x++) b.set(x, y, x === x0 || x === x1 || y === 1 ? T[4] : y > F - 4 ? T[3] : slate);
      }
      for (const [y, l] of [[5, 3], [8, 5], [11, 6], [14, 4]]) for (let q = 0; q < l; q++) if (Utils.hash2(q + seed, y) > 0.25) b.set(7 - (l >> 1) + q, y, chalk[y === 5 ? 3 : 0]);
      b.set(5, 11, chalk[1]);
    } else if (kind === 'boots') {
      b = new PixelBuffer(12, 8);
      for (const x0 of [1, 6]) b.template(['aa..', 'ab..', 'ab..', 'abaa', 'abbba', 'aaaaa'].map((r) => r.padEnd(5, '.')), { a: C('#2e1c10'), b: C('#6e4426') }, x0, 2);
    } else { // a bucket
      b = new PixelBuffer(10, 10);
      for (let y = 3; y < 10; y++) for (let x = 1 + Math.round((y - 3) * 0.15); x < 9 - Math.round((y - 3) * 0.15); x++) b.set(x, y, (y === 4 || y === 8) ? I[3] : T[x > 5 ? 5 : 3]);
      for (let x = 2; x < 8; x++) b.set(x, 3, C('#7a9aa2'));
      for (let x = 2; x < 8; x++) b.set(x, 1 + (x === 2 || x === 7 ? 1 : 0), I[2]);
    }
    b.outline(rim);
    return b;
  }

  /** A cat: asleep in a curl (pose 0; f 0-1, breathing) or sat up, facing left (pose 1; f 0-2, its tail). */
  function catArt(look, pose, f) {
    const R = CATS[look % CATS.length], b = new PixelBuffer(16, 13), F = 12, eye = C('#2a2a1e');
    if (pose === 0) {
      const ry = 3 + (f % 2) * 0.5;
      for (let y = F - 7; y <= F; y++) for (let x = 2; x < 15; x++) {
        const d = Math.hypot((x + 0.5 - 9) / 6, (y + 0.5 - (F - ry + 0.5)) / ry);
        if (d <= 1 && y <= F) b.set(x, y, shade(R, 0.78 - (y - (F - 6)) * 0.07 + (x - 9) * 0.02, x, y));
      }
      // the head tucked in at the front, ears up, eyes shut; the tail round the front of it
      for (let y = F - 5; y <= F; y++) for (let x = 1; x < 7; x++) if (Math.hypot(x + 0.5 - 4, y + 0.5 - (F - 2.5)) <= 2.8) b.set(x, y, R[3]);
      b.set(2, F - 6, R[2]);
      b.set(5, F - 6, R[2]);
      b.set(2, F - 5, R[4]);
      b.set(3, F - 3, eye);
      b.set(4, F - 3, eye);
      for (let x = 4; x < 14; x++) b.set(x, F, R[x > 11 ? 1 : 2]);
      b.set(3, F, R[4]);
      if (look === 3 || look === 1) for (let x = 7; x < 12; x++) b.set(x, F - 5, R[1]); // (stripes)
    } else {
      // sat up: the head, ears, an eye; the body down to its paws; the tail curling up behind
      for (let y = 2; y <= 7; y++) for (let x = 1; x < 8; x++) if (Math.hypot(x + 0.5 - 4.5, y + 0.5 - 4.8) <= 2.9) b.set(x, y, shade(R, 0.68 + (x - 4) * 0.03, x, y));
      b.template(['a..a', 'aa.aa'].map((r) => r.padEnd(5, '.')), { a: R[2] }, 2, 1);
      b.set(3, 4, eye);
      b.set(2, 6, R[4]);
      for (let y = 7; y <= F; y++) for (let x = 2; x < 11; x++) {
        const d = Math.hypot((x + 0.5 - 6.5) / 4.2, (y + 0.5 - 10.4) / 3.8);
        if (d <= 1 || (y >= 7 && y < 10 && x >= 3 && x < 7)) b.set(x, y, shade(R, 0.66 - (y - 7) * 0.05 + (x - 6) * 0.04, x, y));
      }
      for (const x of [3, 5]) b.set(x, F, R[4]);
      const tail = [[[11, 11], [12, 10], [13, 9], [13, 8], [13, 7], [12, 6]], [[11, 11], [12, 11], [13, 10], [14, 9], [14, 8], [15, 7]], [[11, 11], [12, 10], [12, 9], [12, 8], [13, 7], [14, 7]]][f % 3];
      for (const [x, y] of tail) b.set(x, y, R[2]);
    }
    b.outline(rim);
    return b;
  }

  // --- in the street -----------------------------------------------------------------------------------

  const DECALS = ['drain', 'moss', 'leaves', 'petals', 'puddle', 'straw', 'apple', 'crack', 'hopscotch', 'chalk', 'feather'];

  /** Something lying on the cobbles (see DECALS): flat, foreshortened (it's the ground, from not far above it). */
  function decalArt(kind, seed) {
    const rng = new Utils.Random(seed * 17 + kind.length), S = GA().STONE, I = GA().IRON, L = K().LEAVES;
    let b;
    if (kind === 'drain') {
      b = new PixelBuffer(18, 6);
      for (let x = 0; x < 18; x++) for (let y = 0; y < 6; y++) {
        const edge = x === 0 || x === 17 || y === 0 || y === 5;
        b.set(x, y, edge ? S[y === 0 ? 5 : y === 5 ? 2 : 4] : x % 2 ? I[0] : I[2 + (y === 1 ? 1 : 0)]);
      }
    } else if (kind === 'moss' || kind === 'petals' || kind === 'leaves' || kind === 'straw') {
      const w = rng.int(14, 24);
      b = new PixelBuffer(w, 6);
      const n = kind === 'moss' ? w * 2 : kind === 'straw' ? w * 0.6 : w * 0.45;
      const FALL = ['#c8a03a', '#a8b840', '#8a5a2a', '#6a9a3a'].map(C);
      for (let i = 0; i < n; i++) {
        const x = rng.range(0, w), y = 3 + rng.range(-2.6, 2.6) * Math.sqrt(Math.max(0, 1 - ((x - w / 2) / (w / 2)) ** 2));
        if (kind === 'moss') b.set(x, y, L[rng.int(1, 3)]);
        else if (kind === 'petals') b.set(x, y, [PINK[3], PINK[4], PINK[5], K().PETALS[0], K().PETALS[4]][rng.int(0, 4)]);
        else if (kind === 'leaves') {
          const c = FALL[rng.int(0, 3)];
          b.set(x, y, c);
          b.set(x + 1, y, c);
          if (rng.chance(0.5)) b.set(x + 1, y - 1, Color.darkenInt(c, 0.8));
        } else {
          const c = K().SAND[rng.int(2, 4)], len = rng.int(2, 4), dir = rng.chance(0.5) ? 1 : -1;
          for (let q = 0; q < len; q++) b.set(x + q, y - (q > 1 ? dir : 0), c);
        }
      }
    } else if (kind === 'puddle') {
      const w = rng.int(20, 32), h = 6;
      b = new PixelBuffer(w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const d = Math.hypot((x + 0.5 - w / 2) / (w / 2), (y + 0.5 - h / 2) / (h / 2)) + (FA().noise2(x * 0.3, y * 0.6, seed) - 0.5) * 0.4;
        if (d > 1) continue;
        // the sky in it, bright toward the top of it; its far edge wet and dark
        b.set(x, y, d > 0.85 ? WATER[0] : WATER[clamp(Math.round(3.2 - y * 0.55 + (FA().noise2(x * 0.2, 2, seed) - 0.5) * 1.4), 1, 4)]);
      }
      b.set(Math.round(w * 0.62), 1, WATER[4]);
      b.set(Math.round(w * 0.62) + 1, 1, WATER[4]);
    } else if (kind === 'apple') {
      b = new PixelBuffer(5, 5);
      b.template(['.ab.', 'aaaa', 'acaa', '.aa.'], { a: C('#d04a3e'), b: C('#4c311e'), c: C('#f8c8b0') }, 0, 0);
      b.outline(rim);
    } else if (kind === 'crack') {
      b = new PixelBuffer(20, 6);
      let y = rng.int(2, 3);
      for (let x = 0; x < 20; x++) {
        if (rng.chance(0.3)) y = clamp(y + rng.int(-1, 1), 0, 5);
        b.set(x, y, K().COBBLE[0]);
        if (rng.chance(0.08)) b.set(x, y + 1, L[2]);
      }
    } else if (kind === 'hopscotch') {
      // squares chalked down the street (1, 2, 3, then two side by side - here, one further off than the other -
      // 6, then two more, then home), worn
      b = new PixelBuffer(76, 14);
      const ch = CHALK[0], box = (x0, y0, w, h) => {
        for (let x = x0; x <= x0 + w; x++) for (const y of [y0, y0 + h]) if (Utils.hash2(x, y + seed) > 0.14) b.set(x + Math.round((12 - y) * 0.35), y, ch);
        for (let y = y0; y <= y0 + h; y++) for (const x of [x0, x0 + w]) if (Utils.hash2(x + 3, y) > 0.14) b.set(x + Math.round((12 - y) * 0.35), y, ch);
      };
      box(0, 3, 9, 9);
      box(9, 3, 9, 9);
      box(18, 3, 9, 9);
      box(27, 3, 9, 4);
      box(27, 8, 9, 4);
      box(36, 3, 9, 9);
      box(45, 3, 9, 4);
      box(45, 8, 9, 4);
      for (let a = -1.4; a <= 1.4; a += 0.08) b.set(Math.round(56 + Math.cos(a) * 9 + (12 - (7.5 + Math.sin(a) * 4.5)) * 0.35), Math.round(7.5 + Math.sin(a) * 4.5), ch);
      // the numbers, as dots, and a stone on the 3
      for (const [x, n] of [[4, 1], [13, 2], [22, 3], [40, 6]]) for (let q = 0; q < n; q++) b.set(x + q + 1, 7, CHALK[3]);
      b.set(23, 9, S[2]);
      b.set(24, 9, S[3]);
    } else if (kind === 'chalk') {
      b = new PixelBuffer(18, 8);
      const c = CHALK[1 + (seed % 3)];
      if (seed % 2) { // a sun, smiling
        for (let a = 0; a < TAU; a += 0.3) b.set(Math.round(8 + Math.cos(a) * 3), Math.round(4 + Math.sin(a) * 2), CHALK[3]);
        for (let a = 0; a < TAU; a += TAU / 8) b.set(Math.round(8 + Math.cos(a) * 5.5), Math.round(4 + Math.sin(a) * 3.5), CHALK[3]);
        b.set(7, 4, CHALK[3]);
        b.set(9, 4, CHALK[3]);
      } else { // a flower and a scribble of a house
        for (let a = 0; a < TAU; a += 0.6) b.set(Math.round(4 + Math.cos(a) * 2), Math.round(3 + Math.sin(a) * 1.3), c);
        for (let y = 4; y < 8; y++) b.set(4, y, CHALK[0]);
        for (let x = 10; x < 17; x++) b.set(x, 7, CHALK[0]);
        for (let y = 4; y < 8; y++) {
          b.set(10, y, CHALK[0]);
          b.set(16, y, CHALK[0]);
        }
        for (let q = 0; q < 4; q++) {
          b.set(10 + q, 4 - q * 0.8, c);
          b.set(16 - q, 4 - q * 0.8, c);
        }
      }
    } else { // a feather
      b = new PixelBuffer(6, 3);
      b.template(['.aab.', 'aaab.', '..b..'].map((r) => r.padEnd(6, '.')), { a: C('#e8eaf0'), b: C('#9aa0ac') }, 0, 0);
    }
    return b;
  }

  /** The gutter down the middle of the street, a TILE wide (it wraps): flat stones either side, wet in the bottom. */
  function gutter() {
    const T = K().TILE, b = new PixelBuffer(T, 7), rng = new Utils.Random(707), S = K().COBBLE;
    const wet = ramp('#2e3436', '#40494c', '#5a6a6c', '#86a0a0', '#c4dcd8');
    let joint = 0, tone = 0;
    for (let x = 0; x < T; x++) {
      if (--joint <= 0) {
        joint = rng.int(14, 24);
        tone = rng.range(-0.6, 0.6);
      }
      const j = joint === 1;
      b.set(x, 0, j ? S[1] : S[clamp(Math.round(4.2 + tone), 0, 5)]);
      b.set(x, 1, j ? S[1] : S[clamp(Math.round(3 + tone), 0, 5)]);
      for (let y = 2; y < 5; y++) b.set(x, y, wet[y === 2 ? 0 : y === 3 ? 1 : 2]);
      if (FA().noise2(x * 0.08, 1, 7) > 0.72) b.set(x, 3, wet[3]); // (light off the water)
      if (Utils.hash2(x, 3) > 0.985) b.set(x, 3, wet[4]);
      b.set(x, 5, j ? S[0] : S[clamp(Math.round(2 + tone), 0, 5)]);
      b.set(x, 6, S[0]);
    }
    return b.toCanvas();
  }

  /** The pavement along this side, a TILE wide (it wraps), h tall: the kerb along its top, then flagstones. */
  function kerb(h) {
    const T = K().TILE, b = new PixelBuffer(T, h), rng = new Utils.Random(808), S = K().COBBLE, L = K().LEAVES;
    const flags = ramp('#5e584e', '#7e766a', '#9e9584', '#bcb3a0', '#d8cfba');
    // the kerb: long stones, lit along the top edge, their face in shade
    for (let x = 0, n = 0; x < T; x++) {
      if (--n <= 0) n = rng.int(26, 42);
      b.set(x, 0, n === 1 ? S[1] : S[5]);
      b.set(x, 1, n === 1 ? S[0] : S[3]);
      b.set(x, 2, n === 1 ? S[0] : S[2]);
      b.set(x, 3, S[0]);
    }
    // the flagstones: big and flat, every one a little different, moss in some of the joins
    for (let row = 0, y = 4; y < h; row++) {
      const rh = row === 0 ? 5 : h - y;
      for (let x = (row % 2) * 9; x < T + 40;) {
        const fw = rng.int(18, 34), tone = rng.range(-0.7, 0.7);
        for (let yy = y; yy < Math.min(h, y + rh); yy++) for (let xx = x; xx < x + fw; xx++) {
          const px = xx % T, edge = xx === x + fw - 1 || yy === y + rh - 1;
          if (edge) {
            b.set(px, yy, Utils.hash2(px, yy) > 0.86 ? L[1] : flags[0]);
            continue;
          }
          b.set(px, yy, pick(flags, 0.55 + tone * 0.25 + (yy === y ? 0.18 : 0) + (FA().noise2(px * 0.2, yy * 0.4, 8) - 0.5) * 0.25));
        }
        if (rng.chance(0.12)) for (let q = 0; q < fw * 0.6; q++) b.set((x + 3 + q) % T, y + 1 + Math.round(q * 0.15) % rh, flags[1]); // (a crack)
        x += fw;
      }
      y += rh;
    }
    return b.toCanvas();
  }

  // --- close up ------------------------------------------------------------------------------------------

  /** Along the very bottom, nearer than the street (see the top): in shade, lit along its top edges. */
  function frontArt(kind, seed) {
    const rng = new Utils.Random(seed * 41 + kind.length), I = GA().IRON, S = GA().STONE, L = K().LEAVES, P = K().PETALS;
    let b;
    if (kind === 'railing') {
      const w = 40 + (seed % 3) * 16;
      b = new PixelBuffer(w, 34);
      const F = 33;
      GA().masonry(b, 0, F - 7, w, 8, () => 0.5, seed, 8, F + 1);
      for (let x = 0; x < w; x++) b.set(x, F - 8, S[5]);
      for (let x = 2; x < w - 1; x += 4) {
        for (let y = F - 27; y < F - 8; y++) b.set(x, y, I[x % 8 === 2 ? 3 : 2]);
        b.set(x, F - 28, GA().GOLD[3]);
        b.set(x - 1, F - 27, GA().GOLD[2]);
        b.set(x + 1, F - 27, GA().GOLD[2]);
        b.set(x, F - 29, GA().GOLD[4]);
      }
      for (const y of [F - 24, F - 12]) for (let x = 1; x < w - 1; x++) b.set(x, y, I[3]);
    } else if (kind === 'box') {
      b = new PixelBuffer(40, 30);
      const F = 29, T = K().TIMBER;
      for (const lx of [4, 34]) for (let y = F - 10; y <= F; y++) b.set(lx, y, T[2]);
      for (let y = F - 18; y < F - 9; y++) for (let x = 1; x < 39; x++) b.set(x, y, T[y === F - 18 ? 5 : (x % 9 === 0) ? 2 : 3 + (x > 30 ? 1 : 0)]);
      for (let i = 0; i < 90; i++) {
        const x = rng.int(2, 37), y = rng.int(F - 27, F - 19);
        b.set(x, y + 1, L[rng.int(1, 3)]);
        b.set(x, y, rng.chance(0.45) ? P[rng.int(0, 6)] : L[rng.int(2, 4)]);
      }
    } else if (kind === 'ferns') {
      b = new PixelBuffer(44, 26);
      const F = 25;
      for (let f = 0; f < 9; f++) {
        const dir = f % 2 ? 1 : -1, len = rng.int(12, 20), x0 = 22 + rng.int(-8, 8);
        for (let q = 0; q < len; q++) {
          const t = q / len, x = x0 + dir * q * 0.9, y = F - q * (1.1 - t) - 2 + t * t * 10;
          b.set(x, y, L[t > 0.55 ? 3 : 2]);
          if (q % 2 === 0) {
            b.set(x, y + 1, L[1]);
            b.set(x - dir, y - 1, L[3]);
          }
        }
      }
      for (let x = 10; x < 34; x++) b.set(x, F, L[0]);
    } else if (kind === 'bollards') {
      b = new PixelBuffer(56, 22);
      const F = 21;
      for (const bx of [2, 44]) {
        for (let y = F - 14; y <= F; y++) for (let x = bx; x < bx + 10; x++) b.set(x, y, shade(S, GA().roundLit((x - bx + 0.5) / 10) * 0.7 + 0.15, x, y));
        for (let x = bx - 1; x < bx + 11; x++) b.set(x, F - 15, I[3]);
        for (let x = bx + 1; x < bx + 9; x++) b.set(x, F - 16, I[4]);
      }
      for (let x = 12; x < 44; x++) b.set(x, Math.round(F - 11 + Math.sin(((x - 12) / 32) * Math.PI) * 6), x % 2 ? I[4] : I[2]);
    } else { // big pots, a clipped bush in each
      b = new PixelBuffer(44, 32);
      const F = 31;
      for (const [cx, r] of [[11, 8], [31, 7]]) {
        potAt(b, cx, F, r * 0.9, 12, CLAY);
        for (let y = F - 12 - r * 2; y < F - 11; y++) for (let x = cx - r; x <= cx + r; x++) {
          const d = Math.hypot((x + 0.5 - cx) / r, (y + 0.5 - (F - 12 - r)) / r);
          if (d <= 1) b.set(x, y, shade(L, 0.72 - d * 0.32 + (x - cx) * 0.03, x, y));
        }
      }
    }
    b.outline(rim);
    // (in shade: it's close up, under the eaves on this side, out of the light; just its top edges catching it)
    for (let i = 0; i < b.data.length; i++) {
      if (!b.data[i]) continue;
      const lit = i >= 2 * b.w && b.data[i - b.w] && !b.data[i - 2 * b.w];
      b.data[i] = Color.darkenInt(b.data[i], lit ? 0.85 : 0.55);
    }
    return b;
  }

  // --- the gardens -------------------------------------------------------------------------------------

  /** A low white wall, w wide: pillars along it with urns on top, railings between. */
  function gardenWall(w) {
    const H = 52, b = new PixelBuffer(w, H), F = H - 1, S = GA().STONE, I = GA().IRON, G = GA().GOLD, rng = new Utils.Random(w);
    GA().masonry(b, 0, F - 15, w, 16, () => 0.72, 3, 8, F + 1);
    for (let x = 0; x < w; x++) {
      b.set(x, F - 17, S[6]);
      b.set(x, F - 16, S[4]);
    }
    const every = 58, n = Math.max(1, Math.round(w / every));
    const at = [];
    for (let i = 0; i <= n; i++) at.push(Math.round(4 + (i * (w - 16)) / n));
    // the railings between the pillars
    for (let i = 0; i < at.length - 1; i++) for (let x = at[i] + 13; x < at[i + 1] - 2; x += 3) {
      for (let y = F - 31; y < F - 17; y++) b.set(x, y, I[2]);
      b.set(x, F - 32, G[3]);
      b.set(x, F - 33, G[4]);
      if ((x - at[i]) % 6 === 1) {
        b.set(x + 1, F - 19, I[3]);
        b.set(x - 1, F - 19, I[3]);
      }
      for (let q = -1; q <= 1; q++) b.set(x + q, F - 28, I[3]);
    }
    // the pillars, an urn on each, something growing in it
    for (const px of at) {
      GA().masonry(b, px, F - 33, 12, 34, (x) => GA().roundLit((x - px + 0.5) / 12) * 0.6 + 0.3, px, 6, F + 1);
      for (let x = px - 1; x < px + 13; x++) {
        b.set(x, F - 34, S[6]);
        b.set(x, F - 35, S[5]);
      }
      for (let y = F - 43; y < F - 35; y++) {
        const t = (y - (F - 43)) / 8, hw = y < F - 41 ? 4 : 2 + Math.sin(t * Math.PI) * 3;
        for (let x = Math.round(px + 6 - hw); x < Math.round(px + 6 + hw); x++) b.set(x, y, S[x > px + 6 ? 5 : 3]);
      }
      for (let i = 0; i < 16; i++) b.set(px + 6 + rng.int(-4, 4), F - 44 - rng.int(0, 5), rng.chance(0.3) ? K().PETALS[rng.int(0, 6)] : K().LEAVES[rng.int(2, 4)]);
    }
    b.outline(rim);
    return b;
  }

  /** A tree in the gardens: 'blossom' (pink, petals coming off it) or 'leafy'. */
  function treeArt(kind, seed) {
    const rng = new Utils.Random(seed * 101 + kind.length), Wd = 96, Ht = 100, F = Ht - 1, b = new PixelBuffer(Wd, Ht);
    const bark = ramp('#2a1c16', '#463026', '#664834', '#8a6646'), R = kind === 'blossom' ? PINK : K().LEAVES.concat([C('#a2d074')]);
    const cx = Wd / 2;
    // the trunk, and the boughs off it
    for (let y = F - 40; y <= F; y++) {
      const half = 3 + Math.max(0, y - (F - 6)) * 0.8, x0 = cx + Math.sin(y * 0.08 + seed) * 1.5;
      for (let x = Math.round(x0 - half); x < Math.round(x0 + half); x++) b.set(x, y, bark[clamp(Math.round(((x - x0 + half) / (2 * half)) * 3.2), 0, 3)]);
    }
    const tips = [];
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i - 2) * 0.5 + rng.range(-0.15, 0.15), len = rng.range(22, 34);
      let x = cx, y = F - 38;
      for (let q = 0; q < len; q++) {
        x += Math.cos(a) * 1;
        y += Math.sin(a) * 1;
        const th = q < len * 0.5 ? 2 : 1;
        for (let j = 0; j < th; j++) b.set(x + j, y, bark[q % 5 === 0 ? 1 : 2]);
      }
      tips.push([x, y]);
    }
    // the crown: clumps at the ends of the boughs and between, lit up on the right
    for (const [x, y] of tips) blob(b, x, y + 2, rng.range(13, 18), rng.range(9, 12), R, rng, { n: 1.2 });
    blob(b, cx, F - 56, 26, 18, R, rng, { n: 0.9, lit: -0.05 });
    for (const [x, y] of tips) blob(b, x + 2, y - 1, 8, 6, R, rng, { n: 1, lit: 0.12 });
    if (kind === 'blossom') for (let i = 0; i < 26; i++) b.set(rng.int(10, Wd - 10), rng.int(F - 30, F - 2), PINK[rng.int(3, 5)]); // (petals, coming down)
    return b;
  }

  // --- alive ---------------------------------------------------------------------------------------------

  /** A pigeon, facing left: f 0 stood, 1 pecking (head down), 2 flying wings up, 3 wings down. */
  function pigeonArt(look, f) {
    const R = PIGEONS[look % PIGEONS.length], b = new PixelBuffer(11, 9), neck = [C('#4a8a7a'), C('#8a5a9a')], foot = C('#d06a5a'), eye = C('#e86a3a');
    const body = () => {
      for (let y = 3; y < 7; y++) for (let x = 3; x < 9; x++) if (Math.hypot((x + 0.5 - 6) / 3.2, (y + 0.5 - 5) / 2.1) <= 1) b.set(x, y, R[y < 4 ? 3 : y > 5 ? 1 : 2]);
      b.set(9, 4, R[1]);
      b.set(10, 4, R[0]); // (the tail)
    };
    body();
    if (f === 1) { // pecking: its head right down at the cobbles
      b.set(2, 5, neck[0]);
      b.set(1, 6, R[3]);
      b.set(1, 7, R[3]);
      b.set(0, 7, R[0]);
    } else {
      b.set(3, 3, neck[0]);
      b.set(3, 2, neck[1]);
      b.set(2, 1, R[3]);
      b.set(3, 1, R[3]);
      b.set(2, 2, R[3]);
      b.set(2, 1, eye);
      b.set(1, 2, R[0]); // (the beak)
    }
    if (f < 2) {
      for (let x = 5; x < 8; x++) b.set(x, 4, R[1]); // (its wing, folded)
      b.set(5, 7, foot);
      b.set(7, 7, foot);
    } else if (f === 2) {
      b.template(['..aa', '.aab', 'aab.'], { a: R[3], b: R[1] }, 4, 0);
    } else {
      b.template(['aab.', '.aab', '..aa'], { a: R[2], b: R[0] }, 5, 5);
    }
    b.outline(rim);
    return b;
  }

  /** A puff of chimney smoke, r px across the middle of it: soft at the edge (dithered). */
  function puffArt(r) {
    const s = r * 2 + 2, b = new PixelBuffer(s, s), c = [C('#f6f6ee'), C('#e2e4da'), C('#cfd2c6')];
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
      const d = Math.hypot(x + 0.5 - s / 2, y + 0.5 - s / 2) / r;
      if (d > 1 || (d > 0.65 && bayer(x, y) < (d - 0.65) / 0.35)) continue;
      b.set(x, y, c[x + y > s * 1.15 ? 2 : x + y > s * 0.9 ? 1 : 0]);
    }
    return b;
  }

  NT.KingdomTown = {
    SIGNS, PROPS, DECALS, CATS,
    treeCity: (h) => kept('treeCity' + h, () => treeCity(h)),
    sign: (kind, style, dir, f) => kept('sign' + kind + style + dir + f, () => signArt(kind, style, dir, f)),
    line: (w, kind, seed) => kept('line' + w + kind + seed, () => lineArt(w, kind, seed)),
    awning: (w, c) => kept('awning' + w + '.' + c, () => awningArt(w, c)),
    hanging: (seed) => kept('hanging' + (seed % 7), () => hangingArt(seed % 7)),
    mite: (look, f) => kept('mite' + (look % 60) + '.' + (f % 4), () => miteArt(look % 60, f % 4)),
    lantern: (c) => kept('lantern' + (c % 5), () => lanternArt(c % 5)),
    halo: (r) => kept('halo' + r, () => haloArt(r)),
    pennant: (c, f) => kept('pennant' + (c % 5) + (f % 4), () => pennantArt(c % 5, f % 4)),
    droop,
    prop: (kind, seed = 0) => kept('prop' + kind + seed, () => propArt(kind, seed)),
    cat: (look, pose, f) => kept('cat' + look + pose + f, () => catArt(look, pose, f)),
    decal: (kind, seed = 0) => kept('decal' + kind + seed, () => decalArt(kind, seed)),
    gutter: () => kept('gutter', gutter),
    kerb: (h) => kept('kerb' + h, () => kerb(h)),
    front: (kind, seed = 0) => kept('front' + kind + seed, () => frontArt(kind, seed)),
    gardenWall: (w) => kept('gardenWall' + w, () => gardenWall(w)),
    tree: (kind, seed = 0) => kept('tree' + kind + seed, () => treeArt(kind, seed)),
    pigeon: (look, f) => kept('pigeon' + look + f, () => pigeonArt(look, f)),
    puff: (r) => kept('puff' + r, () => puffArt(r)),
  };
})(window.NT);
