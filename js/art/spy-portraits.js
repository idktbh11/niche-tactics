/*
 * The two spies' heads for the dialogue box (js/ui/dialogue-box.js): 60x60, three-quarters to the left like everybody on
 * the right of it, out of the shared parts in js/art/elves/face-kit.js. A black hood, a black cloth from the nose down,
 * and a strip of face in between: it's all in the eyes and the brows. (In the world they're in js/art/spies.js.)
 *
 *   one   broad, brown, brows like two caterpillars (a nick out of one of them) and amber eyes
 *   two   lean and paler, a sharper hood, a scarf wound up under it; pale eyes, narrow ones, thin brows
 *
 * There's no mouth to see move, so the cloth does it: pulled down off the nose and sucked into a hollow, and out again.
 *
 * NT.SpyPortraits: portrait(id, face, talking, flip) -> { canvas } (cached; flip: turned to the right, for the left-hand
 *                  side of the box), FACES
 */
(function (NT) {
  'use strict';

  const K = NT.FaceKit;
  const { C, hexes, smooth, trace } = K;
  const { Color, PixelBuffer } = NT;

  const HOOD = hexes('#0b0b12', '#191923', '#262634', '#383a4e', '#565a76'); // line, shadow, base, lit, the light along an edge
  const CLOTH = hexes('#0f0f17', '#1f202c', '#2f3142', '#43465c', '#666b88');
  const EYE = { line: C('#120e16'), lash: C('#3a2a30'), white: C('#eceaf2'), whiteSh: C('#b4b2c6'), blush: hexes('#c08070', '#a86458', '#8a4840'), lip: C('#000000'), inside: C('#000000'), tongue: C('#000000'), teeth: C('#ffffff') };
  const P = {
    one: Object.assign({}, EYE, {
      sk: hexes('#b88c72', '#9a745e', '#76543f', '#583c2e', '#38251e'), hair: HOOD,
      iris: hexes('#5e3008', '#b06a18', '#f4ac3a', '#ffe08e'), pupil: C('#1c0e06'), brow: C('#1a1218'), cold: C('#8c8698'),
    }),
    two: Object.assign({}, EYE, {
      sk: hexes('#d4b09c', '#b89482', '#947060', '#6e5046', '#46302c'), hair: HOOD,
      iris: hexes('#2a5064', '#5c98b2', '#aadcf0', '#eafcff'), pupil: C('#0e1c26'), brow: C('#2e2024'), cold: C('#b0aabc'),
    }),
  };

  const SHAPE = {
    one: {
      hood: [[29, 1.6], [18, 3.4], [10, 10], [6.6, 20], [7.4, 31], [9.4, 39], [5, 47], [0, 61], [60, 61], [57, 50], [50, 41], [50.4, 30], [49, 18], [42, 6]],
      open: [[12, 24], [12.6, 17.4], [17, 13], [25, 11.6], [33, 13], [38.4, 18], [40.4, 25.4], [40, 34], [37, 41], [30, 47], [21, 47], [15, 42], [12.6, 34]],
      cloth: [[11, 33.6], [13.6, 30.6], [18.4, 29.6], [24, 30.4], [32, 29.6], [40.4, 27.4], [40.2, 35], [37, 41.4], [30, 47.2], [21, 47.6], [15, 43], [12, 38]],
      nose: [12.6, 33], mouth: [20.4, 40],
      eyes: { near: { x: 25, y: 23, w: 7, h: 5, out: 1, iw: 4, ix: 1, pw: 2, plain: true }, far: { x: 14, y: 23, w: 5, h: 5, out: -1, iw: 3, ix: 0, pw: 1, plain: true } },
      brows: { near: [[24, 27, 31, 34], 19], far: [[19, 16, 12], 19], heavy: true },
    },
    two: {
      hood: [[27, 0.4], [18, 4], [11.4, 11], [8.6, 21], [9.4, 32], [11, 40], [6, 49], [2, 61], [58, 61], [55, 51], [48, 42], [47.6, 30], [45.6, 18], [38, 6.4]],
      open: [[13.4, 24], [14, 17], [18, 12.4], [25, 10.8], [32, 12.6], [36.6, 18], [38.4, 25.4], [38, 34], [35, 41.4], [28.6, 48], [21.6, 48], [16, 42.4], [13.8, 34]],
      cloth: [[11.8, 34], [14.6, 31], [19, 30], [24.6, 30.8], [31, 30], [38.4, 27.8], [38, 35], [35, 42], [28.6, 48.4], [21.6, 48.6], [16, 43.4], [13, 38]],
      nose: [13.4, 33.4], mouth: [21, 40.6],
      eyes: { near: { x: 25, y: 24, w: 7, h: 4, out: 1, iw: 3, ix: 1, pw: 1, plain: true }, far: { x: 15, y: 24, w: 4, h: 4, out: -1, iw: 2, ix: 0, pw: 1, plain: true } },
      brows: { near: [[25, 27, 30, 33], 20], far: [[19, 17, 14], 20] },
    },
  };
  const MARKS = { vein: [38, 3], sweat: [42, 17], spark: [3, 22], shock: [[1, 20, 5, 21], [2, 12, 7, 14], [9, 3, 12, 7]], gloom: [14, 37, 11, 24], tears: [] };

  // [eyes, brows, marks]
  const FACES = {
    neutral: ['level', 'stern', []],
    doubt: ['aside', 'skeptic', []],
    asking: ['open', 'raised', []],
    sly: ['smug', 'raised', []],
    cold: ['narrow', 'low', []],
    angry: ['narrow', 'angry', ['vein']],
    pain: ['shut', 'worried', ['sweat', 'shock']],
    startled: ['wide', 'up', ['shock']],
    glare: ['narrow', 'angry', ['sweat']],
    scared: ['wide', 'worried', ['gloom', 'sweat']],
  };

  /** The hood: over the head and down on to the shoulders; the dark inside of it; and what he's got on under it. */
  function hood(b, s, id) {
    b.poly(smooth(s.hood), HOOD[2]);
    // lit on the left where it turns toward you, in shadow round the back
    b.poly(smooth([[42, 7], [49, 19], [50, 31], [50, 42], [57, 51], [60, 61], [46, 61], [43, 46], [42.6, 30], [40, 16]]), HOOD[1]);
    const lit = id === 'one' ? [[27, 3], [18, 5.4], [11.4, 12], [8.4, 21], [9, 31]] : [[26, 2.4], [18.4, 6], [12.8, 13], [10.4, 22], [11, 32]];
    trace(b, lit, HOOD[3]);
    trace(b, lit.map(([x, y]) => [x + 1.6, y + 1]), HOOD[3], 0, 0.7);
    trace(b, lit, HOOD[4], 0.1, 0.55);
    for (const pts of [[[30, 3], [38, 9], [43, 18], [44.6, 29], [44, 40]], [[33, 6], [39, 14], [41.6, 24]]]) trace(b, pts, HOOD[0]);
    trace(b, [[36, 5], [43, 12], [46.4, 21]], HOOD[3]);
    // down on to his shoulders
    for (const pts of [[[9, 42], [6, 51], [4, 60]], [[46, 44], [50, 52], [52, 60]], [[13, 48], [11, 60]]]) trace(b, pts, HOOD[0]);
    trace(b, [[10.6, 43], [7.6, 51], [6, 60]], HOOD[3]);
    // the inside of it
    b.poly(smooth(s.open), HOOD[0]);
  }

  /** The strip of him you can see, and the hood's edge over it. */
  function face(b, s, Pal) {
    const o = s.open;
    b.poly(smooth(o.map(([x, y]) => [x + (x < 25 ? 1 : -1.4), y + (y < 24 ? 2.4 : 0)])), Pal.sk[1]);
  }

  /** The hood's edge, turned back round the opening; its shadow's on his forehead. */
  function edge(b, s) {
    const pts = smooth(s.open).filter(([, y]) => y < 36);
    const left = pts.filter(([x, y]) => x < 25 && y < 36).sort((p, q) => p[1] - q[1]), right = pts.filter(([x]) => x >= 25).sort((p, q) => p[1] - q[1]);
    for (const [list, c] of [[left, HOOD[4]], [right, HOOD[3]]]) for (let i = 0; i < list.length - 1; i++) b.line(...list[i].map(Math.round), ...list[i + 1].map(Math.round), c);
  }

  /** The cloth over the bottom of his face. Talking: pulled down off his nose, and in at his mouth. */
  function cloth(b, s, id, talking) {
    const pull = talking ? 1.6 : 0, [nx, ny] = s.nose, [mx, my] = s.mouth;
    b.poly(smooth(s.cloth.map(([x, y]) => [x, y + (y > 38 ? pull : y < 32 ? pull * 0.6 : pull * 0.3)])), CLOTH[2]);
    // the near side of it away from the light; the fold along the top, the bridge of his nose under it
    b.poly(smooth([[34, 30], [40, 28.4], [39.6, 35], [36, 42], [30, 47], [27, 46.4], [32, 40]]), CLOTH[1]);
    const top = s.cloth.slice(1, 6).map(([x, y]) => [x, y + pull * 0.6]);
    trace(b, top, CLOTH[4]);
    trace(b, top.map(([x, y]) => [x, y + 1]), CLOTH[3]);
    trace(b, [[nx + 0.6, ny + pull], [nx + 1.6, ny + 3 + pull], [nx + 3.4, ny + 4.4 + pull]], CLOTH[4]);
    trace(b, [[nx + 2, ny + 0.6 + pull], [nx + 3, ny + 3 + pull]], CLOTH[3]);
    // the pull of it, back to where it's tied
    for (const pts of [[[24, 36], [30, 34.6], [37, 31]], [[25, 41], [31, 39], [37, 35]]]) trace(b, pts, CLOTH[1]);
    trace(b, [[24, 34.8], [30, 33.4], [36, 30.4]], CLOTH[3]);
    if (talking) {
      // sucked into a hollow: dark in the middle, the edge of it catching the light underneath; creases off it
      b.ellipse(mx, my + 1, 4.2, 3.2, CLOTH[1]);
      b.ellipse(mx - 0.2, my + 0.8, 3, 2.2, CLOTH[0]);
      trace(b, [[mx - 4, my + 2.6], [mx - 1, my + 4.8], [mx + 3, my + 4]], CLOTH[4]);
      for (const [x0, y0, x1, y1] of [[4.6, -0.4, 8, -2], [4.8, 1.6, 9, 1], [4, 3.4, 7.4, 4.2]]) b.line(Math.round(mx + x0), Math.round(my + y0), Math.round(mx + x1), Math.round(my + y1), CLOTH[0]);
    } else {
      // slack: a crease under his nose, one along where his mouth is, and the round of his chin
      trace(b, [[mx - 3.4, my - 1.4], [mx + 0.4, my - 0.4], [mx + 4, my - 1.6]], CLOTH[1]);
      trace(b, [[mx - 3, my - 0.4], [mx + 0.4, my + 0.6], [mx + 3.6, my - 0.6]], CLOTH[3]);
      trace(b, [[mx - 3.6, my + 4], [mx, my + 5.6], [mx + 5, my + 4.6]], CLOTH[3]);
    }
  }

  /** Round his neck, and his chest. */
  function body(b, id) {
    if (id === 'one') {
      b.poly(smooth([[12, 47], [20, 45], [30, 45], [41, 44], [47, 51], [50, 61], [8, 61]], false), CLOTH[1]);
      for (const pts of [[[14, 50], [24, 53.6], [36, 51.4], [44, 47]], [[11, 56], [24, 59], [40, 57]]]) { trace(b, pts, CLOTH[0]); trace(b, pts.map(([x, y]) => [x, y - 1]), CLOTH[3]); }
      // the strap across him, its buckle
      b.poly([[42, 46], [47, 48], [36, 61], [30, 61]], hexes('#4e4e62')[0]);
      trace(b, [[42, 46], [30.6, 60]], C('#7a7a94'));
      b.rect(36, 53, 4, 3, C('#8a8a9c')); b.rect(37, 54, 2, 1, C('#2a2a36'));
    } else {
      // a scarf, wound round and round
      b.poly(smooth([[13, 46], [21, 44.6], [30, 44.6], [38, 42.6], [45, 47], [47, 54], [44, 60], [12, 60], [8.6, 53]]), CLOTH[2]);
      b.poly(smooth([[34, 44], [44, 46.6], [47, 54], [43, 60], [36, 60], [39, 52]]), CLOTH[1]);
      for (const pts of [[[10, 50], [20, 53], [32, 52], [44, 47.4]], [[9.4, 55], [22, 58], [36, 56.6], [46, 52]]]) { trace(b, pts, CLOTH[0]); trace(b, pts.map(([x, y]) => [x, y + 1]), CLOTH[4], 0, 0.6); }
    }
  }

  const cache = new Map();
  function portrait(id, name, talking = false, flip = false) {
    const key = id + '|' + name + '|' + (talking ? 1 : 0) + (flip ? 'f' : '');
    let f = cache.get(key);
    if (!f) {
      const s = SHAPE[id], Pal = P[id], [look, brow, marks] = FACES[name] || FACES.neutral;
      let b = new PixelBuffer(K.PW, K.PH);
      hood(b, s, id);
      body(b, id);
      face(b, s, Pal);
      edge(b, s);
      K.shade(b, Pal, 30, 34);
      K.shade(b, Pal, 19, 36, [Pal.sk[2]]); // (deep under the hood's edge)
      K.eyes(b, Pal, s.eyes, look);
      cloth(b, s, id, talking);
      K.brows(b, Pal, s.brows, brow);
      if (id === 'one') { // (the nick)
        const [xs, y] = s.brows.near, dy = K.BROWS[brow][0][2];
        b.set(xs[2] - 1, y + dy, Pal.sk[2]); b.set(xs[2] - 1, y + dy + 1, Pal.sk[2]); b.set(xs[2], y + dy - 1, Pal.sk[0]); b.set(xs[2] - 2, y + dy + 2, Pal.sk[0]);
      }
      b.outline(() => HOOD[0]);
      for (const m of marks) K.mark(b, Pal, m, MARKS);
      if (flip) {
        const m = new PixelBuffer(K.PW, K.PH);
        for (let y = 0; y < K.PH; y++) for (let x = 0; x < K.PW; x++) m.data[y * K.PW + x] = b.data[y * K.PW + K.PW - 1 - x];
        b = m;
      }
      f = { canvas: b.toCanvas() };
      cache.set(key, f);
    }
    return f;
  }

  NT.SpyPortraits = { portrait, FACES };
})(window.NT);
