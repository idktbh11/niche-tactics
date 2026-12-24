/*
 * What an anime face in the dialogue box is made of: the parts the princesses' and the spies' portraits share
 * (js/art/elves/princess-portraits.js, js/art/spy-portraits.js). They're drawn the way vuka's are (js/art/vuka-art.js):
 * 60x60, three-quarters to the left, big eyes under a heavy line of lashes, hair in locks with a band of light round it,
 * mouths in two well-apart halves (the box swaps them while somebody talks), no shine in anybody's eyes.
 *
 * Everything takes a palette P (colours as numbers: sk, blush, hair, line, lash, white, whiteSh, iris, pupil, brow, lip,
 * inside, tongue, teeth; cold, if there is one: what their skin goes with the colour gone out of it) and, for the eyes,
 * where each one is: { x, y, w, h (its opening), out (which way its outer corner is: 1 right, -1 left), iw, ix (the
 * iris: how wide, how far in from the left), pw (the pupil), plain (no lashes to speak of: a man's) }.
 *
 *   smooth, trace, lockPoly          curves, a line along one, a lock of hair
 *   locks(b, P, list, band)          locks of hair with their partings, and the light across them where the band crosses
 *   shade(b, P, y1)                  the shadow under a fringe, down to y1
 *   cheeks(b, P, spots, strong)      a little colour in them (strong: red in the face)
 *   eyes(b, P, at, look)             both eyes: LOOKS[look]; at: { near, far }
 *   brows(b, P, at, kind)            both brows: BROWS[kind]; at: { near: [xs, y], far: [xs, y] }
 *   mouth(b, P, x, y, kind, talking) MOUTHS[kind], its middle at x, its rows' numbers y lower than vuka's
 *   mark(b, P, kind, at)             vein, sweat, shock, gloom, sparkle, tears, flowers
 */
(function (NT) {
  'use strict';

  const C = (h) => NT.Color.toInt(h);
  const hexes = (...a) => a.map(C);
  const PW = 60, PH = 60;

  // the marks' colours: the same for everybody
  const INK = {
    vein: hexes('#6e0e16', '#e2363c', '#ff8478'), sweat: hexes('#2a66b0', '#88c8f8', '#eaf8ff'), gloom: C('#5c58a4'), cold: C('#d2d0ec'),
    spark: hexes('#e8b840', '#fff2b8'), tear: hexes('#4a8ad8', '#a8d6ff', '#e6f6ff'), lines: C('#f2f0ff'),
  };

  /** A smooth line through the points (Catmull-Rom), as points `res` to a stretch: round, or open (its ends where they are). */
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

  /** Pixels along a smooth open line (from `from` to `to` of the way along it, 0-1); only over the colours in `only`, if given. */
  function trace(b, pts, c, from = 0, to = 1, only = null) {
    const s = smooth(pts, false, 8), a = Math.floor(from * (s.length - 1)), z = Math.ceil(to * (s.length - 1));
    const put = (x, y) => { if (!only || only.has(b.get(x, y))) b.set(x, y, c); };
    for (let i = a; i < z; i++) {
      const [x0, y0] = s[i].map(Math.round), [x1, y1] = s[i + 1].map(Math.round), n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
      for (let k = 0; k <= n; k++) put(Math.round(x0 + ((x1 - x0) * k) / n), Math.round(y0 + ((y1 - y0) * k) / n));
    }
  }

  /** A lock of hair: down its left side from the root to its tip (a point), back up the right. */
  const lockPoly = (L, R) => smooth(L, false).concat(smooth(R, false).slice(1));

  /**
   * Locks of hair [{ L, R, c (its colour, if not the hair's own) }], each over the last: a dark line where it lies over
   * the one behind, and a streak of light down the middle of it where the band of light round the head (band(x): how far
   * down it is at x) crosses it.
   */
  function locks(b, P, list, band, thick = 2.2) {
    const Hr = P.hair, set = new Set(Hr);
    for (const k of list) {
      b.poly(lockPoly(k.L, k.R), k.c || Hr[2]);
      trace(b, k.L, Hr[1], 0.25, 1);
      trace(b, k.R, Hr[1], 0, 0.7);
      if (!band) continue;
      const Ls = smooth(k.L, false, 8), Rs = smooth(k.R, false, 8).reverse(), pts = [];
      for (let i = 0; i <= 40; i++) {
        const t = i / 40, a = Ls[Math.round(t * (Ls.length - 1))], z = Rs[Math.round(t * (Rs.length - 1))];
        const x = (a[0] + z[0]) / 2, y = (a[1] + z[1]) / 2;
        if (Math.abs(y - band(x)) <= thick) pts.push([x, y]);
      }
      if (pts.length < 2) continue;
      trace(b, pts, Hr[4], 0, 1, set);
      trace(b, pts.map(([x, y]) => [x - 1, y]), Hr[4], 0.3, 0.75, set); // (wider in the middle)
      trace(b, pts, Hr[5], 0.35, 0.65, set);
    }
  }

  /** Shadow on the skin just under hair (or whatever's in `over`), down to row y1, and down the near side of the face from x1. */
  function shade(b, P, y1, x1 = 34, over = null) {
    const Sk = P.sk, on = new Set(P.hair.concat(over || []));
    for (let y = 1; y < y1; y++) {
      for (let x = 0; x < PW; x++) {
        if (b.get(x, y) !== Sk[1]) continue;
        if (on.has(b.get(x, y - 1)) || (x >= x1 && on.has(b.get(x + 1, y)))) b.set(x, y, Sk[2]);
      }
    }
  }

  function cheeks(b, P, spots, strong) {
    const Sk = P.sk, Bl = P.blush;
    for (const [x0, y0, w] of spots) {
      for (let x = x0; x < x0 + w; x++) for (let y = y0; y < y0 + 2; y++) {
        if (b.get(x, y) !== Sk[1] && b.get(x, y) !== Sk[2]) continue;
        if (strong || (x + y) % 2 === 0 || y === y0) b.set(x, y, strong ? Bl[1] : Bl[0]);
      }
      if (strong) for (let x = x0; x < x0 + w; x += 2) { b.set(x + 1, y0, Bl[2]); b.set(x, y0 + 1, Bl[2]); }
    }
  }

  /**
   * An open eye. o: lid (rows the upper lid's come down), lower (rows the lower one's come up), slant (the lid down toward
   * the inner corner: angry; under 0, toward the outer: sad), raise (opened wider: rows more at the top), ix / iy / iw / ih
   * (the iris: where, how big), pupil ('dot': small with fright; 'none': gone white), tear (brimming).
   */
  function eye(b, P, E, o = {}) {
    const raise = o.raise || 0, lid = o.lid || 0, lower = o.lower || 0, slant = o.slant || 0;
    const top = E.y - raise, h = E.h + raise, cols = [];
    for (let c = 0; c < E.w; c++) {
      const t = (E.out > 0 ? c : E.w - 1 - c) / (E.w - 1); // 0: the inner corner, 1: the outer
      let y0 = top + lid + Math.round(slant > 0 ? slant * (1 - t) : -slant * t), y1 = top + h - 1 - lower;
      if (c === 0 || c === E.w - 1) { y0 += 1; y1 -= 1; } // (its corners cut off)
      if (E.out > 0 ? c === 0 : c === E.w - 1) y1 -= 1; // (and its inner one smaller)
      cols.push([E.x + c, y0, y1]);
    }
    const iw = o.iw || E.iw, ix = E.x + (o.ix !== undefined ? o.ix : E.ix), iy0 = o.iy !== undefined ? E.y + o.iy : top, ih = o.ih || h;
    for (const [x, y0, y1] of cols) {
      for (let y = y0; y <= y1; y++) {
        const round = (x === ix || x === ix + iw - 1) && (y === iy0 + ih - 1 || (iw > 3 && y === iy0 && o.ih)) && iw > 2;
        let c = y === y0 ? P.whiteSh : P.white;
        if (x >= ix && x < ix + iw && y >= iy0 && y < iy0 + ih && !round && o.pupil !== 'none') {
          const r = (y - iy0) / Math.max(1, ih - 1);
          c = r < 0.2 ? P.iris[0] : r < 0.45 ? P.iris[1] : r < 0.8 ? P.iris[2] : P.iris[3];
          if (y === y0 && r >= 0.2) c = P.iris[1];
        }
        b.set(x, y, c);
      }
    }
    if (o.pupil !== 'none') {
      const pw = o.pupil === 'dot' ? 1 : E.pw, px = ix + Math.floor((iw - pw) / 2), py = iy0 + Math.max(1, Math.floor(ih * 0.3)), ph = o.pupil === 'dot' ? 1 : Math.max(1, Math.round(ih * 0.4));
      for (let x = px; x < px + pw; x++) for (let y = py; y < py + ph; y++) {
        const col = cols.find((cc) => cc[0] === x);
        if (col && y >= col[1] && y <= col[2]) b.set(x, y, P.pupil);
      }
    } else {
      const col = cols[Math.floor(E.w / 2)]; // gone white: a speck where it was
      b.set(col[0], Math.round((col[1] + col[2]) / 2), P.iris[1]);
    }
    // the lid's line along the top: heavy, thicker over the middle, out past the outer corner and flicking up
    for (const [x, y0] of cols) {
      b.set(x, y0 - 1, P.line);
      if (x > E.x && x < E.x + E.w - 1) b.set(x, y0 - 2, P.line);
    }
    const oc = E.out > 0 ? cols[E.w - 1] : cols[0], ic = E.out > 0 ? cols[0] : cols[E.w - 1], ox = oc[0] + E.out;
    b.set(ox, oc[1] - 1, P.line); b.set(ox, oc[1], P.line); b.set(ox, oc[1] + 1, P.lash);
    if (!E.plain) {
      b.set(ox + E.out, oc[1] - 2, P.line); // the flick
      b.set(ox + E.out, oc[1], P.lash); // a lash below it
    }
    b.set(oc[0], oc[1] - 2, P.line);
    b.set(ic[0] - E.out, ic[1], P.line); // down into the inner corner
    for (const [x, , y1] of cols) if ((E.out > 0 ? x - E.x : E.x + E.w - 1 - x) >= 1) b.set(x, y1 + 1, o.tear ? INK.tear[1] : P.lash); // the lower lid
    if (lid >= 2) for (let c = 1; c < E.w - 1; c++) b.set(E.x + c, top - 1, P.sk[2]); // the crease of the lid, above
  }

  /** A closed eye: 'happy' (^), 'calm' (a curve down: content), 'shut' (squeezed: > <). */
  function closed(b, P, E, kind) {
    const L = P.line, x0 = E.x, x1 = E.x + E.w - 1, y = E.y + 1 + Math.max(0, E.h - 5), mid = (x0 + x1) / 2, half = (x1 - x0) / 2 + 1;
    if (kind === 'happy') {
      for (let x = x0 - 1; x <= x1 + 1; x++) {
        const d = Math.abs(x - mid) / half, yy = Math.round(y + d * 2.4);
        b.set(x, yy, L);
        if (d < 0.6) b.set(x, yy - 1, L);
      }
      b.set(E.out > 0 ? x1 + 2 : x0 - 2, y + 2, L);
    } else if (kind === 'calm') {
      for (let x = x0 - 1; x <= x1 + 1; x++) b.set(x, Math.round(y + 2.4 - (Math.abs(x - mid) / half) * 1.6), L);
      b.set(E.out > 0 ? x1 + 2 : x0 - 2, y + 1, L);
      b.set(E.out > 0 ? x1 + 1 : x0 - 1, y + 2, P.lash);
    } else {
      const tipX = E.out > 0 ? x0 : x1, backX = E.out > 0 ? x1 + 1 : x0 - 1; // > or <: the point toward the nose
      b.line(backX, y - 1, tipX, y + 1, L);
      b.line(backX, y + 3, tipX, y + 1, L);
      b.line(backX, y - 2, backX - E.out, y - 1, L);
    }
  }

  // both eyes, for each look: [near, far] - an open eye's options, or a closed eye's kind
  const LOOKS = {
    open: [{}, {}],
    level: [{ lid: 1, slant: 1 }, { lid: 1, slant: 1 }],
    half: [{ lid: 2 }, { lid: 2 }],
    smug: [{ lid: 2, lower: 1, ix: 0 }, { lid: 2, lower: 1 }],
    wide: [{ raise: 1, iw: 3, ix: 2, ih: 3, iy: 1, pupil: 'dot' }, { raise: 1, iw: 2, ix: 1, ih: 3, iy: 1, pupil: 'dot' }],
    blank: [{ raise: 1, pupil: 'none' }, { raise: 1, pupil: 'none' }],
    narrow: [{ slant: 2, lower: 1 }, { slant: 2, lower: 1 }],
    narrowAway: [{ slant: 2, lower: 1, ix: 3 }, { slant: 2, lower: 1, ix: 2 }],
    aside: [{ ix: 3 }, { ix: 2 }],
    up: [{ ix: 2, iy: -1, ih: 5 }, { ix: 1, iy: -1, ih: 5 }],
    down: [{ lid: 2, slant: -1, iy: 2, ih: 4 }, { lid: 2, slant: -1, iy: 2, ih: 4 }],
    soft: [{ lid: 1, lower: 1 }, { lid: 1, lower: 1 }],
    big: [{ raise: 1, ix: 1, tear: true }, { raise: 1, ix: 1, tear: true }],
    brim: [{ slant: -1, lid: 1, tear: true }, { slant: -1, lid: 1, tear: true }],
    happy: ['happy', 'happy'],
    calm: ['calm', 'calm'],
    shut: ['shut', 'shut'],
    wink: ['happy', {}],
  };
  function eyes(b, P, at, look) {
    const [n, f] = LOOKS[look] || LOOKS.open;
    for (const [E, o] of [[at.near, n], [at.far, f]]) {
      if (typeof o === 'string') closed(b, P, E, o);
      else eye(b, P, E, o);
    }
  }

  // each brow, inner end to outer: [near, far], as heights over where it usually sits
  const BROWS = {
    flat: [[0, -1, -1, 0], [0, -1, 0]],
    raised: [[-1, -2, -2, -1], [-1, -2, -1]],
    up: [[-2, -3, -3, -2], [-2, -3, -2]],
    angry: [[2, 1, 0, -1], [2, 1, -1]],
    worried: [[-2, -1, 0, 1], [-2, -1, 1]],
    skeptic: [[-1, -2, -3, -2], [1, 1, 1]],
    low: [[1, 1, 1, 1], [1, 1, 1]],
    stern: [[1, 1, 0, -1], [1, 1, 0]],
  };
  function brows(b, P, at, kind) {
    const spec = BROWS[kind] || BROWS.flat;
    [at.near, at.far].forEach(([xs, y], j) => {
      const pts = xs.map((x, i) => [x, y + spec[j][i]]);
      for (let i = 0; i < pts.length - 1; i++) b.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], P.brow);
      if (at.heavy) for (let i = 0; i < pts.length - 1; i++) b.line(pts[i][0], pts[i][1] + 1, pts[i + 1][0], pts[i + 1][1] + 1, P.brow);
      b.set(pts[0][0], pts[0][1] + 1, P.brow); // a little heavier at the inner end
    });
  }

  // mouths, each as [the row its top's on, its rows]: `rest`, how it sits (and how it is between words), and `flap`, how it
  // is the rest of the time they're talking. l lip, m the dark inside, t tongue, T teeth (a whole row or none)
  const MOUTHS = {
    flat: { rest: [38, ['.ll.']], flap: [37, ['lllll', 'lmmml', '.ltl.']] },
    small: { rest: [38, ['.ll.']], flap: [37, ['.lll.', 'lmmml', '.lll.']] },
    smile: { rest: [37, ['l..l', '.ll.']], flap: [37, ['l...l', 'lmmml', '.ltl.']] },
    grin: { rest: [36, ['llllll', 'lTTTTl', 'lmmmml', '.mttm.', '..ll..']], flap: [37, ['l....l', '.llll.']] },
    open: { rest: [37, ['.ll.', 'lmml', '.ll.']], flap: [36, ['.ll.', 'lmml', 'lmml', 'lmml', '.tt.']] },
    o: { rest: [37, ['.l.', 'lml', '.l.']], flap: [36, ['.ll.', 'lmml', 'lmml', 'lmml', '.ll.']] },
    O: { rest: [36, ['.lll.', 'lmmml', 'lmmml', 'lmmml', '.lll.']], flap: [38, ['.lll.', 'lmtml', '.lll.']] },
    shout: { rest: [36, ['llllll', 'lTTTTl', 'lmmmml', 'lmmmml', '.mttm.', '..ll..']], flap: [37, ['llllll', 'lTTTTl', '.mttm.', '..ll..']] },
    wail: { rest: [35, ['.llll.', 'lTTTTl', 'lmmmml', 'lmmmml', 'lmttml', 'lttttl', '.llll.']], flap: [37, ['.llll.', 'lTTTTl', 'lmttml', '.llll.']] },
    teeth: { rest: [36, ['lllllll', 'lTTTTTl', 'lllllll', 'lTTTTTl', 'lllllll']], flap: [35, ['lllllll', 'lTTTTTl', 'lmmmmml', 'lmmmmml', 'lTTTTTl', 'lllllll']] },
    pout: { rest: [38, ['.ll.', 'l..l']], flap: [37, ['.ll.', 'lmml', 'lmml', '.ll.']] },
    cat: { rest: [38, ['l.l.l', '.l.l.']], flap: [37, ['l...l', 'lllll', '.lml.', '..l..']] },
    frown: { rest: [38, ['.lll.', 'l...l']], flap: [37, ['.lll.', 'lmmml', 'lmtml', 'l...l']] },
    wavy: { rest: [38, ['.l.l.', 'l.l.l']], flap: [37, ['.lll.', 'lmmml', 'lmmml', 'l.l.l']] },
    hum: { rest: [38, ['l...l', '.lll.']], flap: [37, ['l...l', 'l...l', '.lll.']] }, // (shut: "mm-hmm")
  };
  function mouth(b, P, x, dy, kind, talking) {
    const M = MOUTHS[kind] || MOUTHS.flat, [y, rows] = talking ? M.flap : M.rest;
    b.template(rows, { l: P.lip, m: P.inside, t: P.tongue, T: P.teeth }, x - Math.floor((rows[0].length - 1) / 2), y + dy);
  }

  /**
   * Anime marks, over it all: an anger mark, a sweat drop, shock lines, gloom (the colour gone out of a forehead, lines
   * down it), a sparkle, tears (off the outer corners of the eyes), flowers. at: { vein, sweat, spark: [x, y], shock:
   * [[x0, y0, x1, y1]...], gloom: [x0, x1, y0, y1], tears: [[x, y, long]...] }
   */
  function mark(b, P, kind, at) {
    if (kind === 'vein') {
      const [R0, R1] = INK.vein, [x0, y0] = at.vein, on = new Set();
      ['...1.1...', '...1.1...', '..1...1..', '111...111', '.........', '111...111', '..1...1..', '...1.1...', '...1.1...'].forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '1') on.add((x0 + x) + ',' + (y0 + y)); }));
      for (const k of on) {
        const [x, y] = k.split(',').map(Number);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!on.has((x + dx) + ',' + (y + dy))) b.set(x + dx, y + dy, R0);
      }
      for (const k of on) { const [x, y] = k.split(',').map(Number); b.set(x, y, R1); }
    } else if (kind === 'sweat') {
      const [S0, S1, S2] = INK.sweat;
      b.template(['..0..', '.010.', '.010.', '01110', '01210', '01110', '.000.'], { 0: S0, 1: S1, 2: S2 }, ...at.sweat);
    } else if (kind === 'shock') {
      for (const [x0, y0, x1, y1] of at.shock) b.line(x0, y0, x1, y1, INK.lines);
    } else if (kind === 'gloom') {
      const [x0, x1, y0, y1] = at.gloom, skin = new Set(P.sk.slice(0, 3));
      for (let y = 0; y < y1; y++) for (let x = 0; x < PW; x++) if (skin.has(b.get(x, y))) b.set(x, y, P.cold || INK.cold);
      for (let x = x0, i = 0; x <= x1; x += 3, i++) for (let y = y0 + (i % 3) * 2; y <= y1 - ((i * 2) % 3); y++) {
        const c = b.get(x, y);
        if (c && c !== P.line && c !== P.white && c !== P.brow) b.set(x, y, INK.gloom);
      }
    } else if (kind === 'sparkle') {
      const [Y0, Y1] = INK.spark, [x, y] = at.spark;
      b.template(['..0..', '..1..', '01110', '..1..', '..0..'], { 0: Y0, 1: Y1 }, x, y);
      b.template(['.0.', '010', '.0.'], { 0: Y0, 1: Y1 }, x + 5, y - 6);
    } else if (kind === 'tears') {
      const [T0, T1, T2] = INK.tear;
      for (const [x, y, long] of at.tears) {
        b.vline(x, y, y + long, T1);
        b.vline(x + 1, y + 1, y + long, T1);
        b.set(x, y + long + 1, T1); b.set(x + 1, y + long + 1, T0);
        b.set(x, y + 1, T2);
      }
    } else if (kind === 'flowers') {
      for (const [x, y, c0] of at.flowers) b.template(['.0.0.', '00100', '.010.', '00.00'], { 0: C(c0), 1: INK.spark[0] }, x, y);
    }
  }

  NT.FaceKit = { PW, PH, C, hexes, INK, smooth, trace, lockPoly, locks, shade, cheeks, eye, closed, LOOKS, eyes, BROWS, brows, MOUTHS, mouth, mark };
})(window.NT);
