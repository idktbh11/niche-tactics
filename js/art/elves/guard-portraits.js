/*
 * The elven kingdom's guards' portraits (in the dialogue box: js/ui/dialogue-box.js), drawn the way vuka's
 * is (js/art/vuka-art.js): anime, three-quarters to the left (they're on the right of the box), the lines
 * smooth (Catmull-Rom), each colour outlined in its own darkest. Every one of them an elf: a long pointed
 * ear out the side of his head, up and back. No shine in anyone's eyes; talking, their mouths plainly open
 * and shut (MOUTHS: each two, well apart); teeth a whole row or none.
 *
 *   g1  the old hand: a long face, high cheekbones, lines at the corner of his eye; narrow grey-green eyes
 *       under heavy silver brows; a neat silver beard on his chin and a moustache over it. His helm:
 *       steel-green, a gold band across the brow, a leaf of gold standing up off the back of it; silver hair
 *       down from under it. A gorget, a green cape over his shoulders, a gold-edged pauldron.
 *   g2  the new one: young, a round face, freckles over his nose; big amber eyes, thin copper brows. A plain
 *       round helm a size too big, down over his brow, a little gold leaf on the front; copper hair sticking
 *       out from under it every which way. Mail, the green over it, a yellow scarf.
 *   g3  the big one: a broad square jaw, a short black beard along it; small fierce gold eyes under a heavy
 *       brow and thick black brows. His hair cropped to nothing, a knot of it on top tied in gold; a gold ring
 *       in his ear. Dark steel on shoulders like a wall, gold-edged.
 *
 * NT.ElfGuardPortraits.portrait(id, expression, talking) -> { canvas }; .EXPRESSIONS[id]
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer } = NT;
  const C = (h) => Color.toInt(h);
  const hexes = (...a) => a.map(C);
  const PW = 60, PH = 60;

  // --- the shared kit (as vuka's) ------------------------------------------------------------------

  /** A smooth line through the points (Catmull-Rom): round, or open (its ends where they are). */
  function smooth(pts, closed = true, res = 5) {
    const out = [], n = pts.length;
    const at = (i) => pts[closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
      for (let k = 0; k < res; k++) {
        const t = k / res, t2 = t * t, t3 = t2 * t;
        out.push([0, 1].map((j) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)));
      }
    }
    if (!closed) out.push(pts[n - 1]);
    return out;
  }

  /** Pixels along a smooth open line (from `from` to `to` of the way along it); only over `only`, if given. */
  function trace(b, pts, c, from = 0, to = 1, only = null) {
    const s = smooth(pts, false, 8), a = Math.floor(from * (s.length - 1)), z = Math.ceil(to * (s.length - 1));
    const put = only ? (x, y) => { if (only.has(b.get(Math.floor(x), Math.floor(y)))) b.set(x, y, c); } : (x, y) => b.set(x, y, c);
    for (let i = a; i < z; i++) {
      const [x0, y0] = s[i].map(Math.round), [x1, y1] = s[i + 1].map(Math.round);
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
      for (let k = 0; k <= n; k++) put(Math.round(x0 + ((x1 - x0) * k) / n), Math.round(y0 + ((y1 - y0) * k) / n));
    }
  }

  // a lock of hair (or a leaf): down its left side from the root to its tip, back up the right
  const lockPoly = (L, R) => smooth(L, false).concat(smooth(R, false).slice(1));

  /** Fill a smooth closed shape. */
  const blob = (b, pts, c) => b.poly(smooth(pts), c);

  /**
   * An open eye, the way vuka's are drawn, but a man's: the lid's line heavy all along the top and down into the
   * inner corner, no lashes flicking off the end of it. o: lid, lower, slant (down toward the inner corner: angry;
   * under 0: sad), raise, ix / iy / iw / ih (the iris), pupil ('dot' | 'none').
   */
  function eye(b, P, E, o = {}) {
    const raise = o.raise || 0, lid = o.lid || 0, lower = o.lower || 0, slant = o.slant || 0;
    const top = E.y - raise, h = E.h + raise;
    const cols = [];
    for (let c = 0; c < E.w; c++) {
      const t = (E.out > 0 ? c : E.w - 1 - c) / (E.w - 1); // 0: the inner corner, 1: the outer
      let y0 = top + lid + Math.round(slant > 0 ? slant * (1 - t) : -slant * t);
      let y1 = top + h - 1 - lower;
      if (c === 0 || c === E.w - 1) { y0 += 1; y1 -= 1; }
      if (E.out > 0 ? c === 0 : c === E.w - 1) y1 -= 1;
      if (y1 < y0) y1 = y0;
      cols.push([E.x + c, y0, y1]);
    }
    const iw = o.iw || E.iw, ix = E.x + (o.ix !== undefined ? o.ix : E.ix);
    const iy0 = o.iy !== undefined ? E.y + o.iy : top, ih = o.ih || h;
    for (const [x, y0, y1] of cols) {
      for (let y = y0; y <= y1; y++) {
        const inIris = x >= ix && x < ix + iw && y >= iy0 && y < iy0 + ih && !((x === ix || x === ix + iw - 1) && (y === iy0 + ih - 1) && iw > 2);
        let c = y === y0 ? P.whiteSh : P.white;
        if (inIris && o.pupil !== 'none') {
          const r = (y - iy0) / Math.max(1, ih - 1);
          c = r < 0.25 ? P.iris[0] : r < 0.5 ? P.iris[1] : r < 0.8 ? P.iris[2] : P.iris[3];
          if (y === y0 && r >= 0.25) c = P.iris[1];
        }
        b.set(x, y, c);
      }
    }
    if (o.pupil !== 'none') {
      const pw = o.pupil === 'dot' ? 1 : E.pw, px = ix + Math.floor((iw - pw) / 2);
      const py = iy0 + Math.max(1, Math.floor(ih * 0.3)), ph = o.pupil === 'dot' ? 1 : Math.max(1, Math.round(ih * 0.4));
      for (let x = px; x < px + pw; x++) for (let y = py; y < py + ph; y++) {
        const col = cols.find((cc) => cc[0] === x);
        if (col && y >= col[1] && y <= col[2]) b.set(x, y, P.pupil);
      }
    } else {
      const col = cols[Math.floor(E.w / 2)];
      b.set(col[0], Math.round((col[1] + col[2]) / 2), P.iris[1]);
    }
    // the lid: a heavy line along the top (two thick over the middle), down into the inner corner, out a pixel past
    // the outer one; a fine line under the outer part
    for (const [x, y0] of cols) {
      b.set(x, y0 - 1, P.line);
      const c = x - E.x;
      if (c > 0 && c < E.w - 1 && E.heavy) b.set(x, y0 - 2, P.line);
    }
    const oc = E.out > 0 ? cols[E.w - 1] : cols[0], ic = E.out > 0 ? cols[0] : cols[E.w - 1];
    b.set(oc[0] + E.out, oc[1] - 1, P.line);
    b.set(oc[0] + E.out, oc[1], P.lash);
    b.set(ic[0] - E.out, ic[1], P.line);
    for (const [x, , y1] of cols) {
      const c = E.out > 0 ? x - E.x : E.x + E.w - 1 - x;
      if (c >= 2) b.set(x, y1 + 1, P.lash);
    }
    if (lid >= 1) for (let c = 1; c < E.w - 1; c++) if (b.get(E.x + c, top - 2) !== P.line) b.set(E.x + c, top - 2, P.sk[2]); // (the crease of the lid)
  }

  /** A closed eye: 'happy' (^), 'calm' (a curve down), 'shut' (squeezed: > <). */
  function closed(b, P, E, kind) {
    const L = P.line, x0 = E.x, x1 = E.x + E.w - 1, y = E.y + 1;
    const mid = (x0 + x1) / 2, half = (x1 - x0) / 2 + 1;
    if (kind === 'happy') {
      for (let x = x0 - 1; x <= x1 + 1; x++) {
        const d = Math.abs(x - mid) / half, yy = Math.round(y + d * 2.2);
        b.set(x, yy, L);
        if (d < 0.6) b.set(x, yy - 1, L);
      }
    } else if (kind === 'calm') {
      for (let x = x0 - 1; x <= x1 + 1; x++) b.set(x, Math.round(y + 2.2 - (Math.abs(x - mid) / half) * 1.6), L);
    } else {
      const tipX = E.out > 0 ? x0 : x1, backX = E.out > 0 ? x1 + 1 : x0 - 1;
      b.line(backX, y - 1, tipX, y + 1, L);
      b.line(backX, y + 3, tipX, y + 1, L);
    }
  }

  // the eyes, for each look: [near, far] (an open eye's options, or a closed eye's kind)
  const LOOKS = {
    open: [{}, {}],
    level: [{ lid: 1, slant: 1 }, { lid: 1, slant: 1 }],
    half: [{ lid: 2 }, { lid: 2 }],
    narrow: [{ slant: 2, lower: 1 }, { slant: 2, lower: 1 }],
    squint: [{ lid: 1, slant: 1, lower: 1, ix: 3 }, { lid: 1, slant: 1, lower: 1, ix: 2 }],
    wide: [{ raise: 1, iw: 2, ix: 2, ih: 3, iy: 0, pupil: 'dot' }, { raise: 1, iw: 2, ix: 1, ih: 3, iy: 0, pupil: 'dot' }],
    blank: [{ raise: 1, pupil: 'none' }, { raise: 1, pupil: 'none' }],
    aside: [{ ix: 3 }, { ix: 2 }],
    up: [{ iy: -1, ih: 3 }, { iy: -1, ih: 3 }],
    down: [{ lid: 1, slant: -1, iy: 2 }, { lid: 1, slant: -1, iy: 2 }],
    smug: [{ lid: 2, lower: 1 }, { lid: 2, lower: 1 }],
    happy: ['happy', 'happy'],
    calm: ['calm', 'calm'],
    shut: ['shut', 'shut'],
  };

  function eyes(b, P, G, look) {
    const [n, f] = LOOKS[look] || LOOKS.open;
    for (const [E, o] of [[G.eye.near, n], [G.eye.far, f]]) {
      if (typeof o === 'string') closed(b, P, E, o);
      else eye(b, P, E, o);
    }
  }

  // each brow, inner end to outer: [near, far] as heights over where it sits
  const BROWS = {
    flat: [[0, -1, -1, 0], [0, -1, 0]],
    raised: [[-1, -2, -2, -1], [-1, -2, -1]],
    up: [[-3, -4, -4, -3], [-3, -4, -3]],
    angry: [[2, 1, 0, -1], [2, 1, -1]],
    furious: [[3, 1, 0, -2], [3, 1, -2]],
    worried: [[-2, -1, 0, 1], [-2, -1, 1]],
    skeptic: [[-1, -2, -3, -2], [1, 1, 1]],
    low: [[1, 1, 1, 1], [1, 1, 1]],
  };

  /** The brows, `thick` rows of them (and a little heavier at the inner end). */
  function brows(b, P, G, kind) {
    const [n, f] = BROWS[kind] || BROWS.flat;
    const draw = (xs, base, hs) => {
      const pts = xs.map((x, i) => [x, base + hs[i]]);
      for (let k = 0; k < G.brow.thick; k++) {
        for (let i = 0; i < pts.length - 1; i++) {
          if (k > 0 && i === pts.length - 2) continue; // (thinner toward the outer end)
          b.line(pts[i][0], pts[i][1] + k, pts[i + 1][0], pts[i + 1][1] + k, P.brow);
        }
      }
      b.set(pts[0][0], pts[0][1] + G.brow.thick, P.brow);
    };
    draw(G.brow.near, G.brow.y, n);
    draw(G.brow.far, G.brow.y, f);
  }

  // mouths: [the row its top's on (from the guard's mouth row), its rows], centred on his mouth's x. `rest`, and `flap`
  // (the rest of the time he's talking) - well apart.
  const MOUTHS = {
    flat: { rest: [1, ['llll']], flap: [0, ['.llll.', 'lmmmml', '.ltll.']] },
    small: { rest: [1, ['.ll.']], flap: [0, ['.lll.', 'lmmml', '.lll.']] },
    talk: { rest: [0, ['.lll.', 'lmmml', '.lll.']], flap: [0, ['.llll.', 'lmmmml', 'lmmmml', 'lmttml', '.llll.']] },
    smile: { rest: [0, ['l...l', '.lll.']], flap: [0, ['l....l', 'lmmmml', '.lttl.']] },
    grin: { rest: [-1, ['llllll', 'lTTTTl', 'lmmmml', '.mttm.', '..ll..']], flap: [0, ['l....l', '.llll.']] },
    smirk: { rest: [0, ['....l', '.lll.']], flap: [0, ['....l', '.llll', '.lmml', '..tt.']] },
    frown: { rest: [1, ['.lll.', 'l...l']], flap: [0, ['.lll.', 'lmmml', 'lmtml', 'l...l']] },
    open: { rest: [0, ['.ll.', 'lmml', '.ll.']], flap: [-1, ['.ll.', 'lmml', 'lmml', 'lmml', '.tt.']] },
    O: { rest: [-1, ['.lll.', 'lmmml', 'lmmml', 'lmmml', '.lll.']], flap: [1, ['.lll.', 'lmtml', '.lll.']] },
    shout: { rest: [-1, ['llllll', 'lTTTTl', 'lmmmml', 'lmmmml', '.mttm.', '..ll..']], flap: [0, ['llllll', 'lTTTTl', '.mttm.', '..ll..']] },
    bark: { rest: [-1, ['lllllll', 'lTTTTTl', 'lmmmmml', 'lmmmmml', 'lmmtmml', '.lllll.']], flap: [0, ['lllllll', 'lTTTTTl', 'lmmmmml', '.lllll.']] },
    wavy: { rest: [1, ['.l.l.', 'l.l.l']], flap: [0, ['.lll.', 'lmmml', 'lmmml', 'l.l.l']] },
  };

  function mouth(b, P, G, kind, talking) {
    const M = MOUTHS[kind] || MOUTHS.flat, [dy, rows] = talking ? M.flap : M.rest;
    b.template(rows, { l: P.lip, m: P.inside, t: P.tongue, T: P.teeth }, G.mouth[0] - Math.floor((rows[0].length - 1) / 2), G.mouth[1] + dy);
  }

  /** Anime marks, over it all: an anger mark, a sweat drop, shock lines, a sparkle, a bead of worry. */
  function mark(b, P, kind) {
    if (kind === 'vein') {
      const [R0, R1] = P.vein, x0 = 6, y0 = 6, on = new Set();
      const shape = ['...1.1...', '...1.1...', '..1...1..', '111...111', '.........', '111...111', '..1...1..', '...1.1...', '...1.1...'];
      shape.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '1') on.add((x0 + x) + ',' + (y0 + y)); }));
      for (const k of on) {
        const [x, y] = k.split(',').map(Number);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!on.has((x + dx) + ',' + (y + dy))) b.set(x + dx, y + dy, R0);
      }
      for (const k of on) { const [x, y] = k.split(',').map(Number); b.set(x, y, R1); }
    } else if (kind === 'sweat') {
      const [S0, S1, S2] = P.sweat;
      b.template(['..0..', '.010.', '.010.', '01110', '01210', '01110', '.000.'], { 0: S0, 1: S1, 2: S2 }, 8, 20);
    } else if (kind === 'shock') {
      for (const [x0, y0, x1, y1] of [[2, 22, 5, 23], [2, 15, 6, 17], [5, 9, 8, 12]]) b.line(x0, y0, x1, y1, P.lines);
    } else if (kind === 'sparkle') {
      const [Y0, Y1] = P.spark;
      b.template(['..0..', '..1..', '01110', '..1..', '..0..'], { 0: Y0, 1: Y1 }, 5, 26);
    } else if (kind === 'bang') {
      // a "!" by his head
      for (let y = 4; y < 11; y++) b.rect(5, y, 2, 1, P.vein[1]);
      b.rect(5, 12, 2, 2, P.vein[1]);
    }
  }

  /** Shade the skin under a line of something above it (a helm's rim, the hair): the row under it, one darker. */
  function shadeUnder(b, P, over, rows = 1) {
    const skin = new Set([P.sk[1], P.sk[0]]);
    for (let y = 1; y < PH; y++) for (let x = 0; x < PW; x++) {
      if (!skin.has(b.get(x, y))) continue;
      for (let k = 1; k <= rows; k++) if (over.has(b.get(x, y - k))) { b.set(x, y, P.sk[2]); break; }
    }
  }

  /** An elf's ear, the near one: up and back off the side of his head, a curl of shadow in it (gold ring: at its lobe). */
  function ear(b, P, at, ring) {
    const [x, y] = at; // where it joins the head (its front edge, halfway down)
    const L = [[x, y - 4], [x + 3, y - 8], [x + 7, y - 13], [x + 12, y - 19]];
    const R = [[x + 12, y - 19], [x + 10, y - 12], [x + 7, y - 5], [x + 4, y + 2], [x + 1, y + 5]];
    b.poly(lockPoly(L, R).concat([[x - 1, y + 3]]), P.sk[1]);
    trace(b, [[x + 2, y - 2], [x + 5, y - 7], [x + 9, y - 13]], P.sk[2]); // the curl inside it
    trace(b, [[x + 3, y - 1], [x + 6, y - 6]], P.sk[3]);
    trace(b, [[x + 4, y - 9], [x + 8, y - 14], [x + 11, y - 18]], P.sk[0]); // the light along its top edge
    if (ring) {
      b.set(x + 2, y + 5, ring[1]); b.set(x + 3, y + 6, ring[1]); b.set(x + 2, y + 7, ring[0]); b.set(x + 1, y + 6, ring[0]);
    }
  }

  // --- g1: the old hand --------------------------------------------------------------------------

  const P1 = {
    sk: hexes('#fbe6d6', '#efceb4', '#d9a98e', '#b9857a', '#7e5250'),
    hair: hexes('#5e6274', '#9aa0b2', '#c4c9d6', '#e2e5ee', '#f6f7fb'), // line, shadow, base, light, sheen
    metal: hexes('#2e3a36', '#56685f', '#7f958a', '#a9bdb2', '#d6e4dc'),
    gold: hexes('#7a5414', '#c08c2a', '#e8c04e', '#fff0a8'),
    cape: hexes('#14261a', '#22402c', '#305a3c', '#457a52'),
    line: C('#151519'), lash: C('#4a3a3c'), white: C('#f6f5f8'), whiteSh: C('#d0ccd6'),
    iris: hexes('#1e2a24', '#3e5a4c', '#6a8a78', '#9ab8a4'), pupil: C('#0e1410'),
    brow: C('#aab0c0'), beard: hexes('#7e8496', '#b4b9c6', '#dadde6'),
    lip: C('#a8665e'), inside: C('#4e1a20'), tongue: C('#d87a82'), teeth: C('#ffffff'),
    vein: hexes('#6e0e16', '#e2363c'), sweat: hexes('#2a66b0', '#88c8f8', '#eaf8ff'), spark: hexes('#e8b840', '#fff2b8'), lines: C('#f2f0ff'),
  };
  const G1 = {
    eye: { near: { x: 25, y: 26, w: 7, h: 4, out: 1, iw: 3, ix: 2, pw: 1, heavy: true }, far: { x: 15, y: 26, w: 5, h: 4, out: -1, iw: 3, ix: 0, pw: 1, heavy: true } },
    brow: { near: [25, 27, 30, 33], far: [19, 17, 14], y: 22, thick: 2 },
    mouth: [21, 37],
  };
  const FACE1 = [[14, 12], [12.8, 19], [12.6, 26], [13, 31], [14.2, 35], [16.2, 38.6], [18.6, 41.6], [21.4, 44], [24.2, 43.8], [28.4, 41.2], [32.8, 37.6], [35.8, 33.6], [37.6, 28.4], [38.4, 21.5], [37.4, 13]];

  function g1(b, look, browKind, mouthKind, talking, marks) {
    const P = P1, Sk = P.sk, M = P.metal, Gd = P.gold, Hr = P.hair, K = P.cape;
    // silver hair from under the helm, behind the ear, down onto his shoulders: three locks of it
    const locks1 = [
      [[[43, 17], [46.6, 27], [48.8, 37], [49.4, 47]], [[49.4, 47], [51.6, 37], [50.6, 26], [47, 15]]],
      [[[40, 19], [42, 29], [43, 39], [42.4, 49]], [[42.4, 49], [46.2, 40], [46.6, 29], [44.6, 18]]],
      [[[37, 21], [38, 30], [38.6, 38], [37.6, 45]], [[37.6, 45], [41.2, 38], [41.8, 29], [41, 20]]],
    ];
    for (const [L, R] of locks1) b.poly(lockPoly(L, R), Hr[2]);
    for (const [L, R] of locks1) trace(b, R, Hr[1], 0.1, 0.9); // (the shadow down the back of each)
    trace(b, [[44, 19], [47, 28], [48.6, 37]], Hr[3]);
    trace(b, [[41.4, 21], [43.6, 30], [44, 38]], Hr[3]);
    trace(b, [[38.4, 23], [39.6, 31]], Hr[3]);
    trace(b, [[45, 21], [47.4, 28]], Hr[4]);
    // the cape over his shoulders; the gorget; the pauldron on the near shoulder
    b.poly(smooth([[-1, 53], [6, 48.5], [15, 46], [24, 45], [33, 45], [42, 46.5], [50, 49.5], [57, 53], [61, 56]], false).concat([[61, 61], [-1, 61]]), K[2]);
    trace(b, [[2, 54], [9, 50], [17, 48]], K[3]);
    trace(b, [[10, 61], [13, 53], [17, 49]], K[1]);
    b.poly(smooth([[38, 47], [46, 45.5], [54, 47.5], [60, 52], [61, 58], [52, 57], [44, 55], [38, 53]]), M[2]);
    trace(b, [[39, 47.5], [46, 46.4], [53, 48.2], [59, 52]], M[4]);
    trace(b, [[38, 53], [45, 55.2], [53, 56.8], [60, 57.6]], Gd[2]); // its gold edge
    trace(b, [[42, 51], [50, 52]], M[1]);
    b.poly([[21, 38], [33, 35.5], [34.4, 47], [21.6, 48]], M[2]); // the gorget, up round his neck
    trace(b, [[21.4, 41.8], [27, 40.8], [33.8, 39.6]], M[4]);
    trace(b, [[21.6, 47.4], [28, 47], [34.4, 46.6]], Gd[1]);
    b.set(27, 44, Gd[2]); b.set(28, 44, Gd[3]); // a little gold leaf on it
    // the face
    b.poly(smooth(FACE1), Sk[1]);
    trace(b, [[15.8, 38], [18.8, 41.4], [21.4, 44], [24.3, 43.7], [28.4, 41.2], [32.8, 37.6]], Sk[3]); // the jaw
    trace(b, [[30.6, 30], [32.4, 33.4]], Sk[2]); // the cheekbone's shadow
    trace(b, [[18, 34.6], [17.2, 36.6]], Sk[2]); // the line by his nose
    b.set(19, 32, Sk[0]); b.set(18, 33, Sk[3]); b.set(19, 33, Sk[2]); b.set(17, 31, Sk[2]); // the nose: longer, a bridge to it
    trace(b, [[18.6, 25], [18, 28.6], [18.4, 31]], Sk[2]);
    // silver at the temples, under the helm
    b.poly(lockPoly([[13, 15], [12.4, 21], [13.4, 26]], [[13.4, 26], [15, 21], [17, 16]]), Hr[2]);
    b.poly(lockPoly([[35, 15], [36.6, 21], [36.8, 27]], [[36.8, 27], [38.4, 21], [38.6, 15]]), Hr[2]);
    trace(b, [[14, 17], [14, 22]], Hr[3]);
    eyes(b, P, G1, look);
    // lines at the corner of the near eye (he's been at this a long time)
    if (look !== 'happy' && look !== 'shut') {
      b.set(33, 28, Sk[2]); b.set(34, 29, Sk[2]); b.set(33, 30, Sk[2]);
      trace(b, [[26.6, 31.6], [29, 32], [31.4, 31.6]], Sk[2], 0, 1, new Set([Sk[1]]));
    }
    mouth(b, P, G1, mouthKind, talking);
    // the moustache over his mouth, the beard on his chin (a point of it)
    const Bd = P.beard;
    trace(b, [[16.6, 35], [19, 34.4], [22, 34.6], [24.4, 35.6]], Bd[1]);
    trace(b, [[17, 35.6], [19, 35.2]], Bd[0]);
    const chinTop = mouthKind === 'shout' || mouthKind === 'O' || (talking && mouthKind !== 'flat' && mouthKind !== 'small' && mouthKind !== 'smirk') ? 42 : 40.4;
    b.poly(lockPoly([[18.6, chinTop], [19.6, 45], [21.6, 48.6]], [[21.6, 48.6], [24, 45], [25, chinTop]]), Bd[1]);
    trace(b, [[20.4, chinTop + 0.6], [21.2, 45.4], [21.6, 47.6]], Bd[2]);
    trace(b, [[24.4, chinTop + 0.6], [23.4, 45]], Bd[0]);
    // the helm: steel-green, a dome over the top of his head, down at the back past the ear; a gold band across the brow
    const helm = [[9.6, 18.6], [9.4, 12], [12, 6.4], [17.6, 2.6], [25, 1], [32.6, 2], [39, 5.4], [43.4, 10.4], [44.6, 17], [43, 22.4], [39.6, 21], [36.4, 17.8], [28, 16.4], [19, 16.6], [12.6, 18.4]];
    blob(b, helm, M[2]);
    trace(b, [[12.6, 12], [16, 6.6], [22, 3.4], [28, 2.6]], M[4]); // the light on it
    trace(b, [[13.6, 13.6], [17.4, 8.4], [23, 5.4]], M[3]);
    trace(b, [[33, 4], [39, 7.6], [42.6, 13]], M[1]);
    trace(b, [[10.6, 16.6], [19, 14.6], [28, 14.2], [36.6, 15.6], [41, 19]], Gd[2]); // the band
    trace(b, [[10.8, 17.8], [19, 15.8], [28, 15.4], [36.4, 16.8], [40.6, 20.4]], Gd[1]);
    trace(b, [[11.4, 18.6], [19, 16.8], [28, 16.4], [36, 17.8]], Gd[0]);
    b.set(23, 14, Gd[3]); b.set(24, 14, Gd[3]); // a glint on it
    // the leaf of gold standing up off the back of it (its vein catching the light)
    b.poly(lockPoly([[35, 5], [39, 1.4], [45, 0], [53, 0.4]], [[53, 0.4], [48, 3.4], [43, 6.4], [38.6, 8]]), Gd[2]);
    trace(b, [[37, 4.6], [41, 2], [47, 1]], Gd[3]);
    trace(b, [[38, 6.6], [43, 4.4], [49, 2.4]], Gd[1]);
    trace(b, [[47, 2.8], [52, 1]], Gd[1]);
    // the ear, out through a slot in the helm
    ear(b, P, [37, 25]);
    shadeUnder(b, P, new Set([...M, ...Gd, ...Hr]), 1);
    brows(b, P, G1, browKind);
    b.outline((n) => OUTLINE1.get(n) || Color.darkenInt(n, 0.45));
    for (const m of marks) mark(b, P, m);
  }
  const OUTLINE1 = new Map();
  for (const [list, c] of [[P1.hair, P1.hair[0]], [P1.sk, P1.sk[4]], [P1.metal, P1.metal[0]], [P1.gold, P1.gold[0]], [P1.cape, P1.cape[0]], [P1.beard, P1.beard[0]]]) for (const k of list) OUTLINE1.set(k, c);

  // his faces: [eyes, brows, mouth, marks]
  const FACES1 = {
    neutral: ['level', 'low', 'flat', []],
    talk: ['level', 'flat', 'talk', []],
    explain: ['open', 'raised', 'small', []],
    serious: ['narrow', 'low', 'flat', []],
    suspicious: ['squint', 'skeptic', 'smirk', []],
    alert: ['wide', 'up', 'O', ['shock']],
    shout: ['narrow', 'furious', 'bark', ['vein']],
    smug: ['smug', 'raised', 'smirk', ['sparkle']],
    annoyed: ['half', 'angry', 'frown', []],
  };

  // --- g2: the new one ---------------------------------------------------------------------------

  const P2 = {
    sk: hexes('#fdeadc', '#f6d2b6', '#e6ac8e', '#c98a76', '#8c564a'),
    hair: hexes('#5a1e0a', '#a2401a', '#d4642a', '#f08c46', '#ffb878'),
    metal: hexes('#2e3438', '#5a666c', '#8e9ca2', '#b8c6cc', '#e2eaee'),
    gold: hexes('#7a5414', '#b8862a', '#e0b84a', '#fff0a8'),
    tabard: hexes('#1e3a1e', '#2f5c2e', '#4f8c4a', '#78b46a'),
    scarf: hexes('#6a7020', '#a8b03a', '#d2da6a', '#eef4a0'),
    line: C('#1a1214'), lash: C('#5a3a30'), white: C('#f8f6f8'), whiteSh: C('#d4ccd4'),
    iris: hexes('#3a1c06', '#7a4410', '#bc7a24', '#eab45a'), pupil: C('#1a0a02'),
    brow: C('#a2401a'), freckle: C('#d68e6e'), blush: C('#f2aca2'),
    lip: C('#b85a5e'), inside: C('#5a1a24'), tongue: C('#e6808a'), teeth: C('#ffffff'),
    vein: hexes('#6e0e16', '#e2363c'), sweat: hexes('#2a66b0', '#88c8f8', '#eaf8ff'), spark: hexes('#e8b840', '#fff2b8'), lines: C('#f2f0ff'),
  };
  const G2 = {
    eye: { near: { x: 24, y: 25, w: 7, h: 6, out: 1, iw: 4, ix: 1, pw: 2 }, far: { x: 14, y: 25, w: 5, h: 6, out: -1, iw: 3, ix: 0, pw: 1 } },
    brow: { near: [24, 26, 29, 31], far: [18, 16, 13], y: 21, thick: 1 },
    mouth: [21, 38],
  };
  const FACE2 = [[14, 12], [12.4, 19], [12, 26], [12.6, 31.5], [14.2, 36], [16.8, 39.8], [19.8, 42.2], [22.2, 43], [24.6, 42.6], [28.6, 40.4], [32.6, 37], [35.8, 33], [37.8, 28], [38.6, 21.5], [37.6, 13]];

  function g2(b, look, browKind, mouthKind, talking, marks) {
    const P = P2, Sk = P.sk, M = P.metal, Gd = P.gold, Hr = P.hair, T = P.tabard, Sc = P.scarf;
    // copper tufts out behind, under the helm
    for (const [L, R] of [
      [[[38, 18], [44, 20], [49, 24]], [[49, 24], [45, 25], [40, 26]]],
      [[[37, 22], [43, 27], [46, 33]], [[46, 33], [41, 31], [37, 29]]],
      [[[39, 14], [46, 14], [51, 17]], [[51, 17], [46, 18], [40, 19]]],
    ]) b.poly(lockPoly(L, R), Hr[2]);
    trace(b, [[40, 19], [45, 21], [48, 23.6]], Hr[3]);
    // shoulders: mail, the green over it, the scarf round his neck
    b.poly(smooth([[-1, 54], [5, 50], [13, 47.6], [22, 46.4], [30, 46], [38, 46.6], [46, 48.6], [53, 51.6], [61, 56]], false).concat([[61, 61], [-1, 61]]), M[2]);
    for (let y = 48; y < 61; y += 2) for (let x = (y % 4 ? 0 : 1); x < 61; x += 2) if (b.get(x, y) === M[2]) b.set(x, y, M[1]); // (the rings of it)
    b.poly([[14, 52], [36, 51], [40, 61], [11, 61]], T[2]);
    trace(b, [[14, 52], [11, 61]], T[1]);
    trace(b, [[36, 51], [40, 61]], T[3]);
    b.poly([[24, 55], [26, 53], [28, 55], [26, 58]], Gd[2]); // the leaf on it
    b.poly([[25.6, 37], [33, 34.6], [33.6, 47], [25, 47.4]], Sk[2]); // the neck
    b.poly(smooth([[19, 45.6], [26, 44], [34, 44.4], [39, 46.6], [36, 50], [28, 51.4], [20, 50.6]]), Sc[2]);
    trace(b, [[20, 46.4], [27, 45], [34, 45.4]], Sc[3]);
    trace(b, [[21, 50], [28, 50.8], [35, 49.6]], Sc[1]);
    b.poly(lockPoly([[34, 48], [37, 53], [36.4, 58]], [[36.4, 58], [39, 54], [38.6, 48.6]]), Sc[2]); // its end, hanging
    // the face
    b.poly(smooth(FACE2), Sk[1]);
    trace(b, [[15.8, 38.6], [18.8, 41.6], [21.8, 43.1], [24.4, 42.7], [28.4, 40.6], [32.6, 37.2]], Sk[3]);
    b.set(19, 33, Sk[3]); b.set(20, 33, Sk[2]); b.set(19, 32, Sk[0]); // a small nose
    eyes(b, P, G2, look);
    mouth(b, P, G2, mouthKind, talking);
    // freckles over his nose and cheeks, a bit of colour in them
    for (const [x, y] of [[16, 31], [18, 30], [15, 33], [22, 31], [24, 30.6], [27, 31], [29, 30], [26, 33], [30, 32.6]]) b.set(Math.round(x), Math.round(y), P.freckle);
    for (const [x, y] of [[27, 33], [28, 33], [29, 34], [14, 34]]) if (b.get(x, y) === Sk[1]) b.set(x, y, P.blush);
    // copper hair under the rim: a fringe in points down over his brow, locks down the sides
    for (const [L, R] of [
      [[[14, 16], [13, 21], [14.4, 25]], [[14.4, 25], [16.6, 21], [19, 16]]],
      [[[18, 16], [18.4, 21], [20.6, 24.6]], [[20.6, 24.6], [21.6, 20], [24, 16]]],
      [[[29, 16], [31.6, 20.6], [34, 23.4]], [[34, 23.4], [34.6, 19.4], [35, 16]]],
      [[[34.6, 16], [37, 22], [37.4, 28]], [[37.4, 28], [39, 22], [39, 16]]],
    ]) b.poly(lockPoly(L, R), Hr[2]);
    trace(b, [[15, 18], [15, 22]], Hr[3]);
    trace(b, [[19.4, 18], [20, 22]], Hr[4]);
    trace(b, [[31, 18], [33, 21]], Hr[3]);
    // the helm: plain, round, a size too big - its rim down over his brow and out past his face; a gold leaf on the front
    const helm = [[8.6, 19.6], [8.4, 12], [11.6, 5.4], [18, 1.6], [26, 0.6], [34, 2], [40.6, 6], [44, 12.6], [44.6, 19], [40, 19.6], [26, 18.6], [14, 19]];
    blob(b, helm, M[2]);
    trace(b, [[12, 12], [15.6, 6.4], [21, 3.6], [27, 2.8]], M[4]);
    trace(b, [[13.4, 13.6], [17, 8.6], [22, 6]], M[3]);
    trace(b, [[33, 4], [39.6, 8.4], [43, 14]], M[1]);
    b.poly(smooth([[6.6, 19.6], [8, 16.6], [26, 15.8], [44, 16.4], [46.4, 19.2], [44, 21.4], [26, 20.4], [8.4, 21.2]]), M[1]); // the rim
    trace(b, [[8, 17.2], [26, 16.6], [44.4, 17]], M[3]);
    b.poly([[17, 11], [19, 8.4], [21.6, 10.6], [19, 13.4]], Gd[2]);
    b.set(19, 10, Gd[3]);
    ear(b, P, [38, 26]);
    shadeUnder(b, P, new Set([...M, ...Hr]), 1);
    brows(b, P, G2, browKind);
    b.outline((n) => OUTLINE2.get(n) || Color.darkenInt(n, 0.45));
    for (const m of marks) mark(b, P, m);
  }
  const OUTLINE2 = new Map();
  for (const [list, c] of [[P2.hair, P2.hair[0]], [P2.sk, P2.sk[4]], [P2.metal, P2.metal[0]], [P2.gold, P2.gold[0]], [P2.tabard, P2.tabard[0]], [P2.scarf, P2.scarf[0]], [[P2.freckle, P2.blush], P2.sk[4]]]) for (const k of list) OUTLINE2.set(k, c);

  const FACES2 = {
    neutral: ['open', 'raised', 'small', []],
    talk: ['open', 'raised', 'talk', []],
    happy: ['happy', 'raised', 'grin', []],
    proud: ['calm', 'raised', 'smile', ['sparkle']],
    alert: ['wide', 'up', 'O', ['shock']],
    shout: ['wide', 'angry', 'shout', ['bang']],
    nervous: ['aside', 'worried', 'wavy', ['sweat']],
    determined: ['narrow', 'angry', 'flat', []],
    confused: ['up', 'skeptic', 'small', []],
  };

  // --- g3: the big one ---------------------------------------------------------------------------

  const P3 = {
    sk: hexes('#c89470', '#a06a48', '#80502f', '#5e3820', '#3a2014'),
    hair: hexes('#08060a', '#141018', '#221c28', '#3a3244', '#5a506a'),
    metal: hexes('#16181e', '#2e3440', '#4d5566', '#76809a', '#a4aec6'),
    gold: hexes('#6a4a10', '#b08024', '#dcb04a', '#fff0a8'),
    cloth: hexes('#0e1e14', '#1a3424', '#234030', '#386a4a'),
    line: C('#0a0608'), lash: C('#2a1a14'), white: C('#f2eee8'), whiteSh: C('#c8bcb4'),
    iris: hexes('#3a2204', '#8a5a0a', '#d0961e', '#f8cc5a'), pupil: C('#140a02'),
    brow: C('#0e0a10'),
    lip: C('#5e3024'), inside: C('#2e0e10'), tongue: C('#b0545a'), teeth: C('#fbf6ee'),
    vein: hexes('#6e0e16', '#e2363c'), sweat: hexes('#2a66b0', '#88c8f8', '#eaf8ff'), spark: hexes('#e8b840', '#fff2b8'), lines: C('#f2f0ff'),
  };
  const G3 = {
    eye: { near: { x: 26, y: 27, w: 6, h: 4, out: 1, iw: 3, ix: 1, pw: 1, heavy: true }, far: { x: 16, y: 27, w: 4, h: 4, out: -1, iw: 2, ix: 0, pw: 1, heavy: true } },
    brow: { near: [25, 27, 30, 33], far: [19, 17, 14], y: 23, thick: 3 },
    mouth: [22, 38],
  };
  const FACE3 = [[13, 12], [11.4, 19], [11, 26], [11.6, 32], [13, 37], [15.6, 41], [19, 43.6], [23, 44.4], [27, 44], [31, 42], [34.6, 39], [37, 35], [38.6, 29], [39.2, 21.5], [38.2, 12]];

  function g3(b, look, browKind, mouthKind, talking, marks) {
    const P = P3, Sk = P.sk, M = P.metal, Gd = P.gold, Hr = P.hair, Cl = P.cloth;
    // shoulders like a wall: the green under, a pauldron each side (the near one big), the gorget up to his jaw
    b.poly(smooth([[-1, 50], [6, 46.6], [15, 45], [25, 44.6], [35, 45], [45, 46.6], [54, 49], [61, 52]], false).concat([[61, 61], [-1, 61]]), Cl[2]);
    b.poly(smooth([[-2, 49], [4, 45.4], [11, 45], [14, 49], [12, 56], [4, 58], [-2, 57]]), M[2]); // the far pauldron
    trace(b, [[0, 48], [5, 46.4], [10, 46.6]], M[3]);
    trace(b, [[-1, 56], [5, 56.6], [11, 54.6]], Gd[1]);
    b.poly(smooth([[34, 46], [42, 42.6], [51, 42.4], [58, 45], [62, 50], [61, 59], [52, 59], [42, 56], [35, 52]]), M[2]); // the near one
    trace(b, [[36, 45.6], [43, 43.4], [51, 43.2], [57, 45.4], [60.6, 49.6]], M[4]);
    trace(b, [[38, 47.6], [45, 45.6], [53, 46]], M[3]);
    trace(b, [[35, 52], [43, 55.6], [52, 58.2], [61, 58.6]], Gd[2]);
    trace(b, [[37, 50], [44, 53], [52, 55]], M[1]); // the plate under it
    trace(b, [[38, 51], [45, 54], [52, 56]], Gd[1]);
    b.poly([[47, 49], [49, 46.4], [51.4, 48.6], [49, 51.4]], Gd[2]); // a gold leaf on it
    b.set(49, 48, Gd[3]);
    b.poly([[18, 39], [35, 36], [36.6, 48], [17.4, 49]], M[2]); // the gorget
    trace(b, [[18.4, 42.4], [27, 41], [36, 39.6]], M[3]);
    trace(b, [[17.6, 48.4], [27, 47.8], [36.6, 47.4]], Gd[1]);
    // the face: broad, square at the jaw
    b.poly(smooth(FACE3), Sk[1]);
    trace(b, [[13.6, 37.6], [15.8, 41.2], [19, 43.7], [23, 44.4], [27, 44], [31, 42], [34.6, 39]], Sk[3]);
    trace(b, [[31.6, 31], [33.6, 34.8]], Sk[2]); // the cheekbone
    // a broad nose
    b.set(18, 31, Sk[2]); b.set(18, 32, Sk[3]); b.set(19, 33, Sk[3]); b.set(20, 33, Sk[2]); b.set(17, 33, Sk[3]); b.set(19, 31, Sk[0]); b.set(19, 32, Sk[0]);
    trace(b, [[19.6, 25], [19, 28.6], [18.6, 30.6]], Sk[2]);
    // a heavy brow ridge over the eyes
    trace(b, [[14, 25.2], [21, 24.8], [27, 25.2], [34, 25.6]], Sk[2]);
    eyes(b, P, G3, look);
    mouth(b, P, G3, mouthKind, talking);
    // the beard: along the jaw from the ear, round under the chin; shadow where it's shaved over the lip
    const open = mouthKind === 'shout' || mouthKind === 'bark' || mouthKind === 'O' || talking;
    b.poly(lockPoly([[36, 28], [36.6, 35], [33.6, 40.6], [28, 44.2], [23, 45.4]], [[23, 45.4], [17, 44.4], [13.4, 40.4], [16, 41.4], [20.6, 43], [25.6, 42.4], [31, 39.2], [34, 34.4], [34, 28.6]]), Hr[2]);
    b.poly(lockPoly([[19, open ? 43.6 : 41.6], [21, 46.4], [23.6, 47.4]], [[23.6, 47.4], [26.6, 46.2], [27.4, open ? 43.2 : 41.2]]), Hr[2]); // on the chin
    trace(b, [[35, 30], [35.2, 35], [32.6, 39.6]], Hr[3]);
    // his hair: black, short, combed up and back tight into a knot on top, tied in gold
    const hair = [[11.4, 21], [11.4, 13], [14.6, 8], [20.6, 5], [28, 4.4], [35, 6], [40.4, 10.4], [42.4, 16], [41.6, 23], [38.8, 22], [36, 17.6], [27, 16.2], [18, 16.6], [13, 20.6]];
    blob(b, hair, Hr[2]);
    for (const line of [[[13.2, 17], [17, 11], [24, 7.4], [29, 6.4]], [[19, 15.6], [22, 10.6], [28, 7]], [[30, 15.8], [31, 10.6], [31.4, 7]], [[38, 18], [37.6, 12.4], [34, 8]]]) trace(b, line, Hr[3]);
    trace(b, [[15, 12.6], [19, 9], [24, 7]], Hr[4]); // the light on it
    blob(b, [[25.6, 5.4], [25.8, 2], [28.4, 0.4], [32.8, 0.4], [35.4, 2.2], [35.4, 5.2], [31, 6.4]], Hr[2]); // the knot
    trace(b, [[27.4, 2.6], [29.6, 1.4], [33, 1.4]], Hr[4]);
    trace(b, [[27, 4.6], [31, 5.4], [34.4, 4.4]], Hr[1]);
    trace(b, [[25.4, 6], [30.4, 7.4], [35.8, 6]], Gd[2]); // its gold tie
    trace(b, [[25.8, 7], [30.4, 8.4], [35.2, 7]], Gd[1]);
    b.set(30, 7, Gd[3]);
    ear(b, P, [38, 27], [Gd[1], Gd[3]]);
    brows(b, P, G3, browKind);
    b.outline((n) => OUTLINE3.get(n) || Color.darkenInt(n, 0.45));
    for (const m of marks) mark(b, P, m);
  }
  const OUTLINE3 = new Map();
  for (const [list, c] of [[P3.hair, P3.hair[0]], [P3.sk, P3.sk[4]], [P3.metal, P3.metal[0]], [P3.gold, P3.gold[0]], [P3.cloth, P3.cloth[0]]]) for (const k of list) OUTLINE3.set(k, c);

  const FACES3 = {
    neutral: ['level', 'low', 'flat', []],
    talk: ['level', 'low', 'talk', []],
    angry: ['narrow', 'angry', 'frown', ['vein']],
    shout: ['narrow', 'furious', 'bark', ['vein']],
    smug: ['smug', 'flat', 'smirk', []],
    determined: ['narrow', 'low', 'flat', []],
    surprised: ['wide', 'up', 'O', ['shock']],
    frustrated: ['shut', 'furious', 'shout', ['vein']],
  };

  // --- the lot ----------------------------------------------------------------------------------

  const GUARDS = { g1: { draw: g1, faces: FACES1 }, g2: { draw: g2, faces: FACES2 }, g3: { draw: g3, faces: FACES3 } };
  const cache = new Map();

  function portrait(id, expression, talking = false) {
    const G = GUARDS[id] || GUARDS.g1;
    const key = id + '|' + expression + '|' + (talking ? 1 : 0);
    let f = cache.get(key);
    if (!f) {
      const [look, brow, mouthKind, marks] = G.faces[expression] || G.faces.neutral;
      const b = new PixelBuffer(PW, PH);
      G.draw(b, look, brow, mouthKind, talking, marks);
      f = { canvas: b.toCanvas() };
      cache.set(key, f);
    }
    return f;
  }

  NT.ElfGuardPortraits = { portrait, EXPRESSIONS: { g1: Object.keys(FACES1), g2: Object.keys(FACES2), g3: Object.keys(FACES3) } };
})(window.NT);
