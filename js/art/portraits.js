/*
 * Dialogue portraits: heads in three-quarter view, drawn in code like the
 * rest of the game. Everyone faces the middle of the dialogue box: Koa
 * (right side of the box) turned 45 degrees to the left, the player (left
 * side) turned 45 degrees to the right.
 *
 *   Koa      a black hood with a red trim and a red crown on top, a young
 *            face, dark bangs, amber eyes. Expressions are eyes + brows +
 *            mouth (+ sweat, blush, a scheming shadow).
 *   player   the plain white character: no hair (or hers, for a female
 *            character), no mouth, no nose. Expressions are all in the eyes,
 *            plus little marks (anger vein, sweat drop, question mark, blue
 *            cheeks and shivers for the cold); and for one of them, the light
 *            ('ruthless': all in shadow, a hard edge of light down the front).
 *            Wearing the sun mask (the desert) or wrapped in the tartan blanket
 *            (the frostlands), once on.
 *
 * NT.Portraits.koa(expression, talking) / .player(slot, expression, talking)
 * return cached { canvas } frames; `talking` is the mouth-open frame (Koa)
 * or a 1px head bob (the player).
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer } = NT;
  const C = (h) => Color.toInt(h);
  const W = 60, H = 60;

  // --- shared bits ----------------------------------------------------------------------

  function shadeRamp(hex, dark = 2, light = 2, step = 0.08) {
    return Color.ramp(hex, dark, light, step).map(C);
  }

  /** A sweat drop (head-out teardrop), top at (x, y). */
  function sweat(b, x, y) {
    const c = [C('#2a6ab0'), C('#7cc4ff'), C('#e8f6ff')];
    b.set(x + 1, y, c[1]);
    b.rect(x, y + 1, 3, 2, c[1]);
    b.rect(x, y + 3, 3, 1, c[0]);
    b.set(x + 1, y + 4, c[0]);
    b.set(x, y + 1, c[2]);
  }

  /** An anger mark (four little corners) centred on (x, y). */
  function vein(b, x, y) {
    const c = C('#e2483c');
    for (const [dx, dy] of [[-3, -2], [-2, -3], [2, -3], [3, -2], [-3, 2], [-2, 3], [2, 3], [3, 2]]) b.set(x + dx, y + dy, c);
    b.set(x - 2, y - 2, c); b.set(x + 2, y - 2, c); b.set(x - 2, y + 2, c); b.set(x + 2, y + 2, c);
  }

  function question(b, x, y, color) {
    const rows = ['.###.', '#...#', '...#.', '..#..', '..#..', '.....', '..#..'];
    rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === '#') b.set(x + i, y + j, color); });
  }

  function bang(b, x, y, color) {
    for (let j = 0; j < 5; j++) b.rect(x, y + j, 2, 1, color);
    b.rect(x, y + 6, 2, 2, color);
  }

  // --- Koa --------------------------------------------------------------------------------

  const K = {
    skin: shadeRamp('#eebd94', 2, 2, 0.07),
    hood: shadeRamp('#272432', 2, 2, 0.06),
    crown: shadeRamp('#d8352a', 2, 2, 0.09),
    gold: C('#f5c443'), goldDark: C('#b8862a'),
    trim: C('#b5261f'), trimLight: C('#e2483c'),
    hair: shadeRamp('#2d1e22', 1, 2, 0.07),
    white: C('#f6f2ee'), iris: C('#c98a2e'), irisDark: C('#7a4a1a'), pupil: C('#1a1014'),
    brow: C('#2a1a1c'), mouth: C('#7a3530'), inside: C('#4a1414'), teeth: C('#f6f2ee'), tongue: C('#d8686a'),
    blush: C('#f2927e'), ink: C('#16131c'),
  };

  /** Koa's head with no face on it yet: hood, crown, face, bangs. */
  function koaBase() {
    const b = new PixelBuffer(W, H);
    const S = K.skin, Hd = K.hood, Cr = K.crown;
    // hood: a dome falling into a drape over the shoulders, the back of it (right) in shadow
    b.ellipse(31, 28, 19.5, 20.5, Hd[2]);
    b.poly([[12, 30], [50, 30], [57, 59], [4, 59]], Hd[2]);
    b.ellipse(36, 30, 14, 18, Hd[1]);
    b.poly([[38, 36], [51, 34], [57, 59], [40, 59]], Hd[1]);
    b.poly([[45, 40], [53, 42], [57, 59], [48, 59]], Hd[0]);
    // a lit rim down the front edge, a fold line
    for (let y = 12; y < 30; y++) b.set(Math.round(13 + Math.abs(y - 22) * 0.35), y, Hd[3]);
    b.line(10, 44, 6, 58, Hd[3]);
    b.line(43, 46, 46, 58, Hd[0]);
    // the face, three-quarters to the left: the nose pokes out on the left
    b.poly([[15, 19], [37, 17], [40, 25], [40, 33], [36, 41], [27, 46], [20, 45], [16, 41], [15, 37], [12, 34], [12, 32], [14, 29], [14, 24]], S[2]);
    // shading: the side of the face (right) and under the cheekbone, the jaw line
    b.poly([[35, 20], [40, 25], [40, 33], [36, 41], [31, 44], [34, 37], [36, 30]], S[1]);
    b.line(36, 41, 28, 46, S[0]);
    b.line(27, 46, 20, 45, S[1]);
    // nose: a lit ridge and a shadow under it
    b.set(13, 31, S[3]);
    b.set(13, 32, S[3]);
    b.line(14, 34, 16, 34, S[0]);
    b.set(12, 33, S[1]);
    // the near ear, mostly under the hood
    b.rect(39, 30, 2, 4, S[1]);
    b.set(40, 31, S[0]);
    // neck, in shadow, into a dark collar
    b.poly([[22, 45], [33, 43], [34, 50], [22, 51]], S[0]);
    b.rect(18, 50, 22, 9, Hd[1]);
    b.hline(20, 37, 50, K.trim);
    b.rect(28, 51, 3, 3, K.gold); // a clasp
    b.set(29, 52, K.goldDark);
    // the hood's opening comes down over the forehead and the side of the face (with its red trim)
    const rimY = (x) => 15 + Math.round(((x - 26) / 13) ** 2 * 5);
    for (let x = 12; x <= 41; x++) {
      const y = rimY(x);
      for (let yy = 8; yy < y; yy++) if (b.get(x, yy)) b.set(x, yy, Hd[2]);
      b.set(x, y, K.trim);
      b.set(x, y - 1, Hd[3]);
    }
    for (let y = 17; y <= 44; y++) {
      const x = 41 + Math.round(Math.max(0, y - 34) * 0.15);
      b.set(x, y, K.trim);
      for (let xx = x + 1; xx < x + 3; xx++) b.set(xx, y, Hd[1]);
    }
    // bangs: dark locks swept toward the front (left), stopping above the brows, and one longer
    // lock down the side of the face by the hood
    const locks = [[14, 4], [17, 5], [20, 6], [23, 5], [26, 6], [29, 5], [32, 6], [35, 4]];
    for (const [sx, len] of locks) {
      const top = rimY(sx + 1), tip = Math.min(21, top + len);
      b.poly([[sx, top], [sx + 4, rimY(sx + 4)], [sx, tip + 1]], K.hair[1]);
      b.set(sx + 1, top + 1, K.hair[2]);
    }
    b.poly([[36, 17], [41, 17], [41, 28], [38, 25]], K.hair[1]);
    b.line(39, 18, 40, 25, K.hair[2]);
    // the crown, sat on top of the hood: a band with three points, gold studs, a gem
    b.rect(21, 7, 21, 5, Cr[2]);
    b.poly([[21, 7], [23, 1], [27, 7]], Cr[2]);
    b.poly([[27, 7], [31, -1], [35, 7]], Cr[2]);
    b.poly([[35, 7], [39, 1], [42, 7]], Cr[2]);
    b.hline(21, 41, 11, Cr[0]);
    b.hline(21, 41, 7, Cr[3]);
    b.line(23, 2, 22, 6, Cr[4]);
    b.line(31, 1, 29, 6, Cr[4]);
    b.line(39, 2, 37, 6, Cr[4]);
    b.rect(36, 8, 6, 3, Cr[1]);
    for (const gx of [24, 30, 36]) {
      b.set(gx, 9, K.gold);
      b.set(gx + 1, 9, K.goldDark);
    }
    b.rect(30, 3, 2, 2, K.gold);
    b.set(30, 3, C('#fff2b0'));
    b.outline((n) => Color.darkenInt(n, 0.5));
    return b;
  }

  // eye anchors (the top-left of each eye box): the near eye toward the middle of the face, the
  // far eye tucked right next to the bridge of the nose (that's what sells the 45-degree turn)
  const NEAR = [24, 27], FAR = [15, 27];

  /** Eyes. kind: open | wide | half | narrow | happy | wink | look | up | tight */
  function koaEyes(b, kind) {
    const eye = (x, y, w, opts = {}) => {
      // a white with the iris and pupil, a lid line on top, a catch-light
      const h = opts.h || 4;
      b.rect(x, y, w, h, K.white);
      const ix = x + (opts.ix !== undefined ? opts.ix : Math.max(0, w - 3)), iy = y + (opts.iy || 0);
      const iw = opts.iw || Math.min(3, w), ih = opts.ih || h;
      b.rect(ix, iy, iw, ih, K.iris);
      b.rect(ix, iy + ih - 1, iw, 1, K.irisDark);
      b.rect(ix + (iw > 2 ? 1 : 0), iy + 1, Math.min(2, iw), Math.max(1, ih - 2), K.pupil);
      b.set(ix, iy, K.white);
      b.hline(x - 1, x + w, y - 1, K.ink);
      if (opts.lower !== false) b.hline(x, x + w - 1, y + h, K.skin[0]);
    };
    const [nx, ny] = NEAR, [fx, fy] = FAR;
    switch (kind) {
      case 'wide':
        // more white, small pupils
        b.rect(nx - 1, ny - 1, 7, 6, K.white);
        b.rect(nx + 2, ny + 1, 2, 2, K.pupil);
        b.hline(nx - 2, nx + 6, ny - 2, K.ink);
        b.rect(fx, fy - 1, 4, 6, K.white);
        b.rect(fx + 1, fy + 1, 2, 2, K.pupil);
        b.hline(fx - 1, fx + 4, fy - 2, K.ink);
        return;
      case 'half':
        eye(nx, ny + 1, 5, { h: 3, iy: 0, ih: 3 });
        b.hline(nx - 1, nx + 5, ny, K.ink);
        b.hline(nx - 1, nx + 5, ny + 1, K.skin[0]);
        eye(fx, fy + 1, 3, { h: 3, ih: 3, iw: 2, ix: 1 });
        b.hline(fx - 1, fx + 3, fy + 1, K.skin[0]);
        return;
      case 'narrow':
        // a scheming squint: lids pressing down and up
        b.rect(nx, ny + 1, 5, 2, K.white);
        b.rect(nx + 2, ny + 1, 2, 2, K.iris);
        b.set(nx + 3, ny + 1, K.pupil);
        b.line(nx - 1, ny, nx + 5, ny + 1, K.ink);
        b.hline(nx, nx + 4, ny + 3, K.skin[0]);
        b.rect(fx, fy + 1, 3, 2, K.white);
        b.rect(fx + 1, fy + 1, 2, 2, K.iris);
        b.line(fx - 1, fy + 1, fx + 3, fy, K.ink);
        return;
      case 'happy':
        // closed, curved up: ^ ^
        b.hline(nx, nx + 4, ny + 1, K.ink);
        b.set(nx - 1, ny + 2, K.ink); b.set(nx + 5, ny + 2, K.ink);
        b.hline(fx, fx + 2, fy + 1, K.ink);
        b.set(fx - 1, fy + 2, K.ink); b.set(fx + 3, fy + 2, K.ink);
        return;
      case 'wink':
        eye(nx, ny, 5);
        b.hline(fx - 1, fx + 3, fy + 2, K.ink);
        b.set(fx - 1, fy + 1, K.ink);
        return;
      case 'tight':
        // squeezed shut: > <
        b.line(nx, ny, nx + 4, ny + 2, K.ink); b.line(nx, ny + 4, nx + 4, ny + 2, K.ink);
        b.line(fx + 3, fy, fx, fy + 2, K.ink); b.line(fx + 3, fy + 4, fx, fy + 2, K.ink);
        return;
      case 'look':
        // glancing back over to the right (where you came from)
        eye(nx, ny, 5, { ix: 2 });
        eye(fx, fy, 3, { ix: 1, iw: 2 });
        return;
      case 'up':
        // eyes rolled up and away (a shrug)
        eye(nx, ny, 5, { ix: 1, ih: 2 });
        eye(fx, fy, 3, { ix: 0, iw: 2, ih: 2 });
        return;
      case 'down':
        // looking at the floor (sorry about that)
        eye(nx, ny, 5, { ix: 1, iy: 2, ih: 2 });
        eye(fx, fy, 3, { ix: 0, iw: 2, iy: 2, ih: 2 });
        return;
      case 'sideHalf':
        // half-lidded and looking anywhere but at you
        eye(nx, ny + 1, 5, { h: 3, ix: 2, ih: 3 });
        b.hline(nx - 1, nx + 5, ny, K.ink);
        b.hline(nx - 1, nx + 5, ny + 1, K.skin[0]);
        eye(fx, fy + 1, 3, { h: 3, ix: 1, iw: 2, ih: 3 });
        b.hline(fx - 1, fx + 3, fy + 1, K.skin[0]);
        return;
      case 'shut':
        // squeezed shut, hard
        b.hline(nx - 1, nx + 5, ny + 2, K.ink);
        b.hline(nx, nx + 4, ny + 1, K.ink);
        b.set(nx + 5, ny + 1, K.ink);
        b.hline(fx - 1, fx + 3, fy + 2, K.ink);
        b.hline(fx, fx + 2, fy + 1, K.ink);
        return;
      case 'closed':
        // gently closed, a little droopy (tired of all this)
        b.hline(nx, nx + 4, ny + 2, K.ink);
        b.set(nx - 1, ny + 1, K.ink); b.set(nx + 5, ny + 1, K.ink);
        b.hline(fx, fx + 2, fy + 2, K.ink);
        b.set(fx - 1, fy + 1, K.ink); b.set(fx + 3, fy + 1, K.ink);
        return;
      default:
        eye(nx, ny, 5, { ix: 0 });
        eye(fx, fy, 3, { ix: 0, iw: 2 });
    }
  }

  /** Brows. kind: flat | raised | angry | worried | skeptic | evil */
  function koaBrows(b, kind) {
    const c = K.brow;
    const near = (pts) => pts.forEach(([x, y]) => b.rect(NEAR[0] + x, NEAR[1] + y, 1, 2, c));
    const far = (pts) => pts.forEach(([x, y]) => b.rect(FAR[0] + x, FAR[1] + y, 1, 2, c));
    switch (kind) {
      case 'raised':
        near([[-1, -6], [0, -7], [1, -7], [2, -7], [3, -7], [4, -6]]);
        far([[0, -6], [1, -7], [2, -7], [3, -6]]);
        break;
      case 'angry': // inner ends (by the nose) pulled down
        near([[-1, -3], [0, -4], [1, -4], [2, -5], [3, -5], [4, -6], [5, -6]]);
        far([[0, -5], [1, -5], [2, -4], [3, -3]]);
        break;
      case 'worried': // inner ends up
        near([[-1, -7], [0, -6], [1, -6], [2, -5], [3, -5], [4, -4]]);
        far([[0, -4], [1, -5], [2, -6], [3, -6]]);
        break;
      case 'skeptic': // the near brow cocked up, the far one level
        near([[-1, -6], [0, -7], [1, -8], [2, -8], [3, -8], [4, -7], [5, -6]]);
        far([[0, -4], [1, -4], [2, -4], [3, -4]]);
        break;
      case 'evil': // a sharp V, steeper than angry
        near([[-1, -2], [0, -3], [1, -4], [2, -5], [3, -6], [4, -6], [5, -7]]);
        far([[0, -6], [1, -5], [2, -4], [3, -3]]);
        break;
      case 'low': // pulled down flat over the eyes (fed up)
        near([[-1, -4], [0, -4], [1, -4], [2, -4], [3, -4], [4, -4], [5, -4]]);
        far([[0, -4], [1, -4], [2, -4], [3, -4]]);
        break;
      default:
        near([[-1, -5], [0, -5], [1, -5], [2, -5], [3, -5], [4, -5]]);
        far([[0, -5], [1, -5], [2, -5], [3, -5]]);
    }
  }

  // the mouth sits under the nose; x is its left (front) end
  const MOUTH = [16, 38];

  /** Mouths. kind: flat | smile | grin | smirk | o | open | shout | scream | wavy | frown, and an open (talking) flag. */
  function koaMouth(b, kind, open) {
    const [x, y] = MOUTH;
    const ink = K.mouth;
    // an open mouth: dark inside, an outline along the top, and straight, even rows of teeth
    // (teeth: 'top', 'both' or none) that stop a pixel short of the corners
    const hole = (x0, y0, w, h, teeth, tongue) => {
      b.rect(x0, y0, w, h, K.inside);
      const t0 = x0 + (w > 4 ? 1 : 0), t1 = x0 + w - 1 - (w > 4 ? 1 : 0);
      if (teeth) b.hline(t0, t1, y0, K.teeth);
      if (teeth === 'both' && h > 2) b.hline(t0, t1, y0 + h - 1, K.teeth);
      else if (tongue && h > 2) b.hline(x0 + 1, x0 + w - 2, y0 + h - 1, K.tongue);
      b.hline(x0, x0 + w - 1, y0 - 1, ink);
    };
    switch (kind) {
      case 'smile':
        if (open) { hole(x + 1, y, 6, 3, 'top', true); b.set(x, y - 1, ink); b.set(x + 7, y - 1, ink); }
        else { b.hline(x + 1, x + 6, y, ink); b.set(x, y - 1, ink); b.set(x + 7, y - 1, ink); }
        break;
      case 'grin':
        // a big toothy grin: two straight rows of teeth meeting along a straight line, both corners up
        if (open) {
          hole(x, y - 1, 9, 4, 'both', false);
        } else {
          b.rect(x, y - 1, 9, 3, K.inside);
          b.hline(x + 1, x + 7, y - 1, K.teeth);
          b.hline(x + 1, x + 7, y + 1, K.teeth);
          b.hline(x, x + 8, y - 2, ink);
        }
        b.set(x - 1, y - 2, ink); b.set(x + 9, y - 2, ink);
        break;
      case 'smirk':
        if (open) { hole(x + 2, y, 4, 2, false, false); b.set(x + 6, y - 1, ink); b.set(x + 7, y - 2, ink); }
        else { b.hline(x + 1, x + 5, y, ink); b.set(x + 6, y - 1, ink); b.set(x + 7, y - 2, ink); }
        break;
      case 'o':
        hole(x + 2, y - 1, open ? 3 : 2, open ? 4 : 3, false, false);
        break;
      case 'open':
        hole(x + 1, y, 5, open ? 3 : 2, false, open);
        break;
      case 'shout':
        hole(x, y - 1, 7, open ? 5 : 4, 'top', true);
        break;
      case 'scream':
        // stretched wide open: straight teeth top and bottom
        hole(x - 1, y - 2, 9, open ? 7 : 6, 'both', false);
        b.hline(x, x + 6, y + (open ? 3 : 2), K.tongue);
        break;
      case 'wavy':
        if (open) hole(x + 1, y, 5, 2, false, false);
        else { b.set(x, y, ink); b.set(x + 1, y - 1, ink); b.set(x + 2, y, ink); b.set(x + 3, y - 1, ink); b.set(x + 4, y, ink); b.set(x + 5, y - 1, ink); b.set(x + 6, y, ink); }
        break;
      case 'frown':
        if (open) { hole(x + 1, y, 5, 2, false, false); b.set(x, y + 1, ink); b.set(x + 6, y + 1, ink); }
        else { b.hline(x + 1, x + 5, y, ink); b.set(x, y + 1, ink); b.set(x + 6, y + 1, ink); }
        break;
      case 'tiny':
        // a small, unsure mouth
        if (open) hole(x + 2, y, 3, 2, false, false);
        else b.hline(x + 2, x + 4, y, ink);
        break;
      case 'pout':
        // lips pushed out, small and round
        b.rect(x + 1, y - 1, 4, open ? 3 : 2, K.inside);
        b.hline(x + 2, x + 3, y - 2, ink);
        b.hline(x + 1, x + 4, y + (open ? 2 : 1), K.tongue);
        b.set(x, y, ink); b.set(x + 5, y, ink);
        break;
      case 'grit':
        // teeth clenched: two straight rows with a straight line between them
        b.rect(x, y - 1, 7, open ? 4 : 3, K.inside);
        b.hline(x, x + 6, y - 1, K.teeth);
        b.hline(x, x + 6, y + (open ? 2 : 1), K.teeth);
        b.hline(x, x + 6, y - 2, ink);
        b.hline(x, x + 6, y + (open ? 3 : 2), ink);
        b.set(x - 1, y, ink); b.set(x + 7, y, ink);
        break;
      default:
        if (open) hole(x + 1, y, 5, 2, false, false);
        else b.hline(x + 1, x + 5, y, ink);
    }
  }

  // Koa's expressions: [eyes, brows, mouth, extras]
  const KOA = {
    scheme: ['narrow', 'evil', 'grin', ['shadow']],
    huh: ['look', 'skeptic', 'o', []],
    shock: ['wide', 'raised', 'scream', ['sweat2', 'lines']],
    panic: ['wide', 'worried', 'shout', ['sweat']],
    sheepish: ['happy', 'worried', 'wavy', ['sweat', 'blush']],
    talk: ['open', 'flat', 'flat', []],
    explain: ['open', 'skeptic', 'smirk', []],
    defensive: ['open', 'angry', 'shout', []],
    incredulous: ['half', 'skeptic', 'open', []],
    smug: ['half', 'flat', 'smirk', []],
    shrug: ['up', 'raised', 'wavy', []],
    hurried: ['wide', 'worried', 'open', ['sweat']],
    grin: ['wink', 'evil', 'grin', []],
    happy: ['happy', 'raised', 'smile', ['blush']],
    sad: ['half', 'worried', 'frown', []],
    // more of him (the girl gives him a harder time)
    amused: ['half', 'skeptic', 'smile', ['blush']],
    apologetic: ['down', 'worried', 'smile', ['sweat']],
    awkward: ['sideHalf', 'raised', 'tiny', ['sweat', 'dots']],
    nervous: ['look', 'worried', 'grit', ['sweat2']],
    offended: ['wide', 'angry', 'open', ['lines']],
    exasperated: ['shut', 'angry', 'shout', ['vein', 'sweat']],
    sigh: ['closed', 'worried', 'frown', ['puff']],
    annoyed: ['half', 'low', 'frown', ['vein']],
    flustered: ['wide', 'worried', 'wavy', ['blushBig', 'sweat2']],
    embarrassed: ['shut', 'worried', 'wavy', ['blushBig', 'sweat']],
    scared: ['wide', 'worried', 'grit', ['pale', 'sweat2']],
    pout: ['half', 'angry', 'pout', ['blush']],
  };

  function koaFace(b, name, talking) {
    const e = KOA[name] || KOA.talk;
    const extras = e[3];
    if (extras.includes('shadow')) {
      // a scheming shadow over the top half of the face (the eyes glint out of it)
      for (let y = 16; y < 30; y++) for (let x = 11; x < 42; x++) {
        const c = b.get(x, y);
        if (c === K.skin[2] || c === K.skin[1] || c === K.skin[3]) b.set(x, y, y < 25 ? K.skin[0] : K.skin[1]);
      }
    }
    if (extras.includes('pale')) {
      // the colour draining out of him: gloom lines down the top of the face
      for (let x = 14; x < 41; x += 2) {
        for (let y = 17; y < 17 + (x % 4 ? 7 : 4); y++) {
          const c = b.get(x, y);
          if (c === K.skin[2] || c === K.skin[1] || c === K.skin[3] || c === K.skin[0]) b.set(x, y, C('#7a86b8'));
        }
      }
    }
    if (extras.includes('blush')) {
      b.hline(26, 29, 34, K.blush);
      b.hline(17, 18, 35, K.blush);
    }
    if (extras.includes('blushBig')) {
      // bright red, with the little hatch lines
      b.rect(25, 33, 7, 2, K.blush);
      b.rect(16, 34, 3, 2, K.blush);
      for (let k = 0; k < 3; k++) b.line(26 + k * 2, 35, 27 + k * 2, 33, C('#d84a4a'));
      b.set(17, 35, C('#d84a4a'));
    }
    koaEyes(b, e[0]);
    koaBrows(b, e[1]);
    koaMouth(b, e[2], talking);
    if (extras.includes('sweat')) sweat(b, 41, 18);
    if (extras.includes('sweat2')) { sweat(b, 42, 16); sweat(b, 8, 22); }
    if (extras.includes('vein')) vein(b, 37, 21);
    if (extras.includes('lines')) {
      // shock lines bursting off the side of the head
      const c = C('#ffffff');
      b.line(50, 12, 54, 8, c); b.line(52, 18, 57, 16, c); b.line(9, 12, 5, 8, c);
    }
    if (extras.includes('puff')) {
      // a sigh, drifting out of him
      const c = C('#e8eef8'), d = C('#b8c0d0');
      b.ellipse(10, 39, 3, 2.2, c);
      b.ellipse(6.5, 37, 2.2, 1.8, c);
      b.hline(8, 12, 41, d);
      b.set(4, 36, c);
    }
    if (extras.includes('dots')) {
      // ...
      for (const dx of [44, 48, 52]) b.rect(dx, 9, 2, 2, C('#ffffff'));
    }
  }

  // --- the player --------------------------------------------------------------------------

  /** The plain character's head, turned 45 degrees to the right (mirror of Koa's turn). */
  function playerBase(look) {
    const b = new PixelBuffer(W, H);
    const S = shadeRamp(look.skin || '#ffffff', 3, 0, 0.06); // white, shaded down
    const female = look.gender === 'female';
    const hair = female ? shadeRamp(look.hairColor || '#6b4128', 1, 2, 0.08) : null;
    if (hair && !look.coat) { // (under the hood, her hair's tucked into the coat)
      // her hair: long, falling down behind her head and shoulders, in shadow underneath
      b.ellipse(27, 25, 18.5, 18.5, hair[1]);
      b.poly([[8, 24], [38, 22], [42, 36], [40, 59], [4, 59], [5, 38]], hair[1]);
      b.poly([[8, 30], [18, 30], [17, 59], [4, 59], [5, 40]], hair[0]);
      for (const [x0, y0, x1, y1] of [[10, 33, 8, 57], [37, 31, 39, 57], [14, 35, 13, 53]]) b.line(x0, y0, x1, y1, hair[2]);
    }
    // shoulders (the plain white body), turned with the head
    b.poly([[8, 59], [12, 50], [22, 46], [40, 46], [50, 52], [53, 59]], S[2]);
    b.poly([[8, 59], [12, 50], [20, 47], [18, 59]], S[1]);
    b.rect(25, 38, 11, 10, S[2]);
    b.poly([[25, 38], [29, 38], [28, 48], [25, 48]], S[1]);
    if (look.coat) playerCoat(b); // (the winter coat: zipped up to the chin)
    else if (look.blanket) playerBlanket(b); // (the frostlands: wrapped up to the chin)
    // the head: a round skull, the face side turned to the right with the chin pointing that way
    b.ellipse(29, 24, 15.5, 16, S[3]);
    b.poly([[19, 30], [24, 38], [31, 42.5], [38, 42.5], [43, 37], [45.5, 28], [45, 19]], S[3]);
    // shade the back of the head (left) and under the jaw
    for (let y = 7; y < 44; y++) for (let x = 12; x < 48; x++) {
      if (!b.get(x, y) || (hair && (b.get(x, y) === hair[1] || b.get(x, y) === hair[0]))) continue;
      const back = (x - 20) + (y - 24) * -0.3;
      if (back < 0) b.set(x, y, S[2]);
      if (back < -4) b.set(x, y, S[1]);
    }
    b.line(24, 38, 31, 42, S[1]);
    b.line(32, 42, 38, 42, S[2]);
    if (hair) {
      // over the top and back of her head, down past her ear, and a fringe of bangs above her eyes
      b.poly([[16, 41], [12, 28], [13, 18], [19, 10], [28, 6], [38, 7], [45, 12], [48, 18], [48, 21], [45, 17], [43, 20],
        [40, 15], [37, 20], [34, 15], [31, 19], [28, 15], [26, 19], [24, 17], [23, 24], [22, 32], [21, 41]], hair[1]);
      // the parting of the locks, and a shine across the crown
      for (const [x0, y0, x1, y1] of [[40, 9, 40, 14], [34, 8, 34, 14], [28, 9, 28, 14], [22, 14, 20, 30]]) b.line(x0, y0, x1, y1, hair[0]);
      b.poly([[17, 15], [23, 10], [34, 8], [42, 12], [39, 13], [33, 11], [25, 12], [20, 16]], hair[2]);
      b.line(25, 10, 31, 9, hair[3]);
      if (!look.coat) {
        // a lock falling in front of her near shoulder
        b.poly([[19, 37], [24, 37], [25, 50], [22, 59], [15, 59], [18, 48]], hair[1]);
        b.line(21, 39, 19, 57, hair[2]);
        b.line(23, 40, 23, 52, hair[0]);
      }
    } else {
      // the ear on the near side of the head, turned away from us
      b.rect(19, 23, 3, 6, S[2]);
      b.vline(20, 24, 27, S[1]);
    }
    if (look.coat) playerHood(b); // (up, over all that: only the face shows, and her fringe)
    b.outline((n) => Color.darkenInt(n, 0.4));
    return b;
  }

  // eye anchors: the near eye toward the middle and the far eye right by the edge of the face
  const P_NEAR = [31, 22], P_FAR = [41, 22];

  /** The player's eyes: plain dark ovals with a catch-light, and that's where every feeling goes. */
  function playerEyes(b, kind, female, ink = C('#1b1420'), shine = C('#ffffff')) {
    const oval = (x, y, w, h, hi = true) => {
      b.rect(x, y + 1, w, h - 2, ink);
      b.rect(x + (w > 2 ? 1 : 0), y, Math.max(1, w - 2), 1, ink);
      b.rect(x + (w > 2 ? 1 : 0), y + h - 1, Math.max(1, w - 2), 1, ink);
      if (hi) b.set(x + (w > 2 ? 1 : 0), y + 1, shine);
    };
    const shape = (x, y, rows) => rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === '#') b.set(x + i, y + j, ink); });
    const [nx, ny] = P_NEAR, [fx, fy] = P_FAR;
    switch (kind) {
      case 'half': // flat on top
        b.rect(nx, ny + 3, 4, 3, ink); b.rect(fx, fy + 3, 3, 3, ink);
        b.hline(nx - 1, nx + 4, ny + 2, ink); b.hline(fx - 1, fx + 3, fy + 2, ink);
        break;
      case 'angry': // the inner corners (toward the nose) cut down into a glare
        shape(nx, ny + 1, ['##..', '###.', '####', '####', '####', '.##.']);
        shape(fx, fy + 1, ['..#', '.##', '###', '###', '###', '.#.']);
        b.line(nx - 1, ny - 1, nx + 4, ny + 2, ink); b.line(fx - 1, fy + 2, fx + 3, fy, ink);
        break;
      case 'sad': // droopy: the outer corners down
        oval(nx, ny + 2, 4, 5); oval(fx, fy + 2, 3, 5);
        b.line(nx - 2, ny + 1, nx + 2, ny - 1, ink); b.line(fx, fy - 1, fx + 3, fy + 1, ink);
        break;
      case 'wide':
        oval(nx - 1, ny - 1, 5, 8); oval(fx, fy - 1, 4, 8);
        b.set(nx + 1, ny + 2, shine);
        break;
      case 'line': // deadpan dashes
        b.hline(nx, nx + 3, ny + 4, ink); b.hline(fx, fx + 2, fy + 4, ink);
        b.hline(nx, nx + 3, ny + 5, ink); b.hline(fx, fx + 2, fy + 5, ink);
        break;
      case 'tight': // > <
        b.line(nx, ny + 1, nx + 3, ny + 3, ink); b.line(nx, ny + 5, nx + 3, ny + 3, ink);
        b.line(fx + 3, fy + 1, fx, fy + 3, ink); b.line(fx + 3, fy + 5, fx, fy + 3, ink);
        break;
      case 'odd': // confused: one big, one small
        oval(nx - 1, ny - 1, 5, 8); oval(fx, fy + 2, 3, 4);
        break;
      case 'soft': // gentle: rounder, two catch-lights
        oval(nx, ny + 1, 4, 6); oval(fx, fy + 1, 3, 6);
        b.set(nx + 2, ny + 4, shine);
        break;
      case 'smug': // half-moons: lids down flat, the bottoms rounded (very pleased with herself / himself)
        shape(nx - 1, ny + 2, ['######', '.####.', '..##..']);
        shape(fx - 1, fy + 2, ['#####', '.###.', '..#..']);
        break;
      case 'side': // shifty: lids half down, both eyes slid right over to one side (what was that?)
        shape(nx - 2, ny + 2, ['#####..', '####...', '####...', '.##....']);
        b.hline(nx - 2, nx + 4, ny + 1, ink);
        shape(fx - 2, fy + 2, ['####.', '###..', '###..', '.#...']);
        b.hline(fx - 2, fx + 3, fy + 1, ink);
        b.set(nx - 1, ny + 3, shine);
        b.set(fx - 1, fy + 3, shine);
        break;
      case 'skew': // skeptical: one eye narrowed under a flat lid, the other wide under a raised arch
        b.rect(nx, ny + 3, 4, 3, ink);
        b.hline(nx - 1, nx + 4, ny + 2, ink);
        oval(fx, fy, 3, 7);
        b.line(fx - 1, fy - 2, fx + 1, fy - 3, ink);
        b.line(fx + 2, fy - 3, fx + 4, fy - 2, ink);
        break;
      case 'blade': // ruthless: the lids down hard, two blades of dark pointing in at the nose, and no light in them at all
        shape(nx - 3, ny + 1, ['##.......', '#####....', '..#######', '...#####.', '....###..']);
        shape(fx - 1, fy + 1, ['.....##', '...####', '######.', '.####..', '..##...']);
        if (shine === C('#ffffff')) { // (a hard line under each, a crease between them; not through the mask's glass)
          const crease = C('#6a6684');
          b.hline(nx + 1, nx + 4, ny + 7, crease); b.hline(fx, fx + 2, fy + 7, crease);
          b.vline(nx + 7, ny, ny + 2, crease); b.vline(nx + 9, ny + 1, ny + 2, crease);
        }
        break;
      default:
        oval(nx, ny, 4, 7); oval(fx, fy, 3, 7);
    }
    if (female && kind !== 'tight') {
      // her eyelashes: a lid line run out past the outer corner of each eye, and a flick up off it
      // (found from wherever the eye's top is, so every expression gets them)
      const lashes = (x0, x1, out) => {
        for (let y = ny - 1; y < ny + 10; y++) {
          let edge = -1;
          for (let x = x0; x <= x1; x++) {
            if (b.get(x, y) !== ink) continue;
            if (out < 0) { edge = x; break; }
            edge = x;
          }
          if (edge < 0) continue;
          b.set(edge + out, y, ink);
          b.set(edge + out * 2, y - 1, ink);
          b.set(edge + out * 2, y - 2, ink);
          b.set(edge, y - 1, ink);
          return;
        }
      };
      lashes(nx - 2, nx + 5, -1);
      lashes(fx - 1, fx + 4, 1);
    }
  }

  // the player's expressions: [eyes, extras]
  const PLAYER = {
    neutral: ['open', []],
    annoyed: ['half', ['vein']],
    angry: ['angry', ['vein']],
    confused: ['odd', ['question']],
    deadpan: ['line', []],
    sad: ['sad', []],
    curious: ['wide', []],
    alarmed: ['wide', ['sweat', 'bang']],
    scream: ['tight', ['lines', 'sweat']],
    earnest: ['soft', ['blush']],
    furious: ['angry', ['vein', 'vein2', 'steam']],
    smug: ['smug', ['sparkle']],
    skeptical: ['skew', []],
    worried: ['sad', ['sweat']],
    wary: ['side', ['sweat']],
    cold: ['tight', ['chill', 'shiver']],
    freezing: ['wide', ['chill', 'shiver', 'bang']],
    ruthless: ['blade', ['dark']], // (he means it: "...before i start aiming for the head")
    steady: ['angry', []], // (scared of it as well, and not letting on: "stay behind me!")
  };

  /**
   * What he looks like when he's made up his mind about somebody: all of him in shadow but for a hard edge of light down the
   * front. It's laid over whatever he's got on; the eyes go on after it.
   */
  function shadowed(b) {
    const from = b.data.slice(), at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : from[y * W + x]);
    const mul = (c, k) => (((c >>> 24) << 24) | (Math.round(((c >> 16) & 255) * k[2]) << 16) | (Math.round(((c >> 8) & 255) * k[1]) << 8) | Math.round((c & 255) * k[0])) >>> 0;
    const MID = [0.65, 0.64, 0.74], DEEP = [0.5, 0.49, 0.6];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const c = at(x, y);
        if (!c) continue;
        if (x > 33 && at(x + 1, y) && !(at(x + 2, y) && at(x + 3, y) && at(x + 4, y))) continue; // (the edge that's lit)
        const back = y < 45 ? Math.hypot((x - 36) / 19, (y - 27) / 21.5) > 0.9 : x < 25 - (y - 45) * 0.5;
        b.set(x, y, mul(c, back ? DEEP : MID));
      }
    }
  }

  // the blanket (the frostlands): red wool in a tartan - dark bands crossing, a thin pale line through them
  // (the same colours as the one on your sprite: NT.Characters.BLANKET)
  const BLANKET = NT.Characters.BLANKET;

  /** Tartan, by where it is: the wool's own shade (k: 0 dark - 4 light) crossed with the bands and lines. */
  function tartan(x, y, k, ramp, band, line) {
    const bx = ((x % 11) + 11) % 11, by = ((y % 11) + 11) % 11;
    if (bx === 6 || by === 6) return line[Math.min(line.length - 1, Math.max(0, k - 1))];
    const crossed = (bx < 3) + (by < 3);
    if (crossed) return band[Math.max(0, Math.min(band.length - 1, k - crossed))];
    return ramp[k];
  }

  /**
   * The blanket, wrapped round the player's shoulders and pulled up snug under the chin: drawn after the body
   * and before the head (so the jaw sits on it). The flap crossing over the front shows its edge, the top of it is
   * rolled, and the side turned away is in shadow.
   */
  function playerBlanket(b) {
    const ramp = shadeRamp(BLANKET.wool, 2, 2, 0.08), band = shadeRamp(BLANKET.band, 1, 2, 0.08), line = shadeRamp(BLANKET.line, 1, 1, 0.06);
    const shape = new PixelBuffer(W, H);
    shape.poly([[2, 59], [5, 49], [12, 42], [23, 37], [37, 37], [48, 41], [55, 48], [59, 59]], 1);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (!shape.get(x, y)) continue;
        // lit from the right, like the head; the far shoulder and the bottom fall into shadow
        let k = 2;
        const back = (x - 20) + (y - 40) * -0.4;
        if (back < 0) k = 1;
        if (back < -8) k = 0;
        if (x > 40 && y < 50) k = 3;
        b.set(x, y, tartan(x, y, k, ramp, band, line));
      }
    }
    // the rolled edge along the top, standing up round the neck
    const edge = [[12, 42], [23, 37], [37, 37], [48, 41]];
    for (let i = 1; i < edge.length; i++) {
      const [x0, y0] = edge[i - 1], [x1, y1] = edge[i];
      b.line(x0, y0, x1, y1, ramp[3]);
      b.line(x0, y0 + 1, x1, y1 + 1, ramp[4]);
      b.line(x0, y0 + 2, x1, y1 + 2, ramp[1]);
    }
    // the flap wrapped across the front: its edge, lit, running down from under the chin
    b.line(26, 40, 41, 59, ramp[4]);
    b.line(27, 40, 42, 59, ramp[3]);
    b.line(25, 41, 39, 59, ramp[0]);
  }

  // the winter coat (the frostlands' cave), and its hood: the same colours as on your sprite (NT.Characters.COAT)
  const COAT = NT.Characters.COAT;
  // where the face shows, inside the hood's ruff: [centre x, centre y, half width, half height]
  const OPENING = [37, 26, 11.5, 15.5];

  /** The coat, over the shoulders: a padded shell (quilted, shaded away from the light), zipped up to a fur collar. */
  function playerCoat(b) {
    const K = shadeRamp(COAT.shell, 2, 2, 0.08), F = shadeRamp(COAT.fur, 1, 1, 0.07);
    const shape = new PixelBuffer(W, H);
    shape.poly([[1, 59], [5, 50], [13, 44], [24, 40], [39, 40], [50, 45], [56, 52], [59, 59]], 1);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (!shape.get(x, y)) continue;
        const back = (x - 20) + (y - 40) * -0.4;
        let k = back < -8 ? 0 : back < 0 ? 1 : x > 42 && y < 50 ? 3 : 2;
        if ((y === 49 || y === 55) && x > 4 && x < 56) k = Math.max(0, k - 1); // (the quilting)
        b.set(x, y, K[k]);
      }
    }
    b.line(37, 43, 40, 59, K[0]); // (the zip)
    // the collar: a roll of fur standing up round the neck
    b.poly([[21, 41], [26, 38], [38, 38], [45, 41], [42, 45], [33, 44], [24, 45]], F[1]);
    b.line(26, 39, 38, 39, F[2]);
    for (const x of [24, 29, 34, 40]) b.set(x, 44, F[0]);
  }

  /**
   * The hood, up: over the top and back of the head, puffed out round it, the face showing through the opening, and a
   * fur ruff round the opening (drawn over the head, after any hair, so it covers what it would).
   */
  function playerHood(b) {
    const K = shadeRamp(COAT.shell, 2, 2, 0.08), F = shadeRamp(COAT.fur, 1, 1, 0.07);
    const [ox, oy, orx, ory] = OPENING;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const hood = Math.hypot((x + 0.5 - 28) / 20.5, (y + 0.5 - 23) / 21);
        if (hood > 1) continue;
        const o = Math.hypot((x + 0.5 - ox) / orx, (y + 0.5 - oy) / ory);
        if (o < 1) continue; // (the face)
        if (o < 1.24) {
          // the ruff: fluffy, a little shadow where it turns in toward the face
          const tuft = NT.Utils.hash2(x * 3, y * 5) < 0.18;
          b.set(x, y, o < 1.07 ? F[0] : tuft ? F[2] : F[1]);
          continue;
        }
        const back = (x - 22) + (y - 20) * -0.3;
        let k = back < -9 ? 0 : back < 0 ? 1 : 2;
        if (x > 26 && y < 12) k = 3; // (lit along the top)
        if (hood > 0.93) k = Math.max(0, k - 1); // (its rim, turning away)
        b.set(x, y, K[k]);
      }
    }
    // a seam over the top of it
    for (let y = 4; y < 30; y++) {
      const x = Math.round(24 - (y - 4) * 0.28 + Math.pow((y - 16) / 12, 2) * 2);
      if (b.get(x, y) && Math.hypot((x + 0.5 - ox) / orx, (y + 0.5 - oy) / ory) > 1.3) b.set(x, y, K[0]);
    }
  }

  /** Shivering: little zigzags either side of the head. */
  function shiverMarks(b) {
    const c = C('#e4f4ff'), d = C('#9ccaf0');
    for (const [x, y] of [[7, 13], [4, 19], [51, 11], [54, 17]]) {
      for (let k = 0; k < 5; k++) b.set(x + (k % 2), y + k, k % 2 ? d : c);
    }
  }

  /**
   * The sun mask, over the player's face: a rusty iron plate from brow to chin, two panes of dark
   * glass to see through, a filter can where a mouth would be, and a strap round the back of the head.
   */
  function playerMask(b) {
    const M = shadeRamp('#8f6a50', 2, 2, 0.08); // rusty iron: [deep, dark, base, lit, bright]
    const rust = C('#cc6a2c'), rustDark = C('#8e3f1c'), rustLit = C('#e8924a');
    const strap = C('#5a4030'), strapDark = C('#3a281e'), strapLit = C('#7a5a44');
    const glass = C('#1d1a26'), glassLit = C('#34304a'), rivet = C('#e8d2ae'), ink = C('#2a1c18');
    // the strap, over the top of the ear and round the back of the head (over her hair, if there is any)
    b.poly([[11, 19], [27, 18], [27, 24], [11, 25]], strap);
    b.line(11, 19, 27, 18, strapLit);
    b.line(11, 25, 27, 24, strapDark);
    b.rect(19, 18, 3, 7, strapDark); // its buckle
    b.rect(20, 20, 1, 3, rivet);
    // the plate, following the face round to its far edge
    b.poly([[26, 15], [36, 13], [44, 14], [47, 18], [48, 28], [46, 36], [41, 43], [32, 44], [26, 39], [24, 28]], M[2]);
    // turned away from the light on the near side, lit along the brow and down the far edge
    b.poly([[26, 15], [29, 15], [27, 28], [29, 39], [26, 39], [24, 28]], M[1]);
    b.line(26, 39, 32, 44, M[0]);
    b.line(33, 44, 41, 43, M[1]);
    b.line(27, 15, 36, 13, M[4]);
    b.line(37, 13, 44, 14, M[3]);
    b.line(47, 19, 48, 28, M[3]);
    // the glass: a pane for each eye, set in a raised rim
    const pane = (x, y, w, h) => {
      b.rect(x - 1, y, w + 2, h, ink);
      b.rect(x, y - 1, w, h + 2, ink);
      b.rect(x, y, w, h, glass);
      b.hline(x, x + w - 1, y - 1, M[0]);
      b.hline(x, x + w - 1, y + h, M[4]);
    };
    pane(29, 20, 9, 10);
    pane(41, 20, 6, 10);
    b.rect(38, 23, 3, 3, M[1]); // the bridge between them
    b.hline(38, 40, 23, M[3]);
    // a streak of sky across each pane
    b.line(30, 27, 34, 21, glassLit);
    b.line(31, 28, 36, 21, glassLit);
    b.line(42, 27, 45, 22, glassLit);
    // the filter can, and its slits
    b.ellipse(37.5, 37, 5, 4.2, M[1]);
    b.ellipse(37.5, 36.6, 4, 3.2, M[2]);
    for (const y of [35, 37, 39]) b.hline(35, 40, y, M[0]);
    b.hline(35, 39, 34, M[4]);
    // rust: blotches where the wet got in, and a run down from a rivet
    for (const [x, y, w, h] of [[30, 16, 5, 2], [42, 31, 4, 3], [27, 31, 3, 4], [44, 16, 2, 2]]) b.rect(x, y, w, h, rust);
    for (const [x, y] of [[31, 18], [34, 16], [43, 34], [28, 35], [45, 32], [29, 33]]) b.set(x, y, rustDark);
    for (const [x, y] of [[30, 16], [42, 31], [27, 31]]) b.set(x, y, rustLit);
    b.vline(46, 31, 35, rustDark);
    b.vline(33, 40, 42, rust);
    // rivets
    for (const [x, y] of [[28, 17], [45, 17], [27, 37], [44, 38], [33, 41]]) {
      b.set(x, y, rivet);
      b.set(x, y + 1, ink);
    }
  }

  // the eyes behind the glass: dim, but there (so the feeling still gets out)
  const BEHIND_GLASS = [C('#77719c'), C('#c4bfe2')];

  function playerFace(b, name, female, masked) {
    const e = PLAYER[name] || PLAYER.neutral;
    if (masked) playerMask(b);
    if (e[1].includes('dark')) shadowed(b);
    if (masked) {
      playerEyes(b, e[0], false, BEHIND_GLASS[0], BEHIND_GLASS[1]);
    } else {
      if (e[1].includes('blush')) { b.hline(29, 32, 31, C('#ffb0b8')); b.hline(42, 43, 31, C('#ffb0b8')); }
      if (e[1].includes('chill')) { b.hline(29, 32, 31, C('#a8d4ff')); b.hline(42, 43, 31, C('#a8d4ff')); } // (cheeks gone blue)
      playerEyes(b, e[0], female);
    }
    if (e[1].includes('shiver')) shiverMarks(b);
    if (e[1].includes('vein')) vein(b, 27, 12);
    if (e[1].includes('vein2')) vein(b, 41, 9);
    if (e[1].includes('steam')) {
      // fuming
      const c = C('#f4f4fa'), d = C('#c8c8d8');
      for (const [x, y] of [[8, 8], [51, 6]]) {
        b.ellipse(x, y, 3, 2.2, c);
        b.ellipse(x + 3, y - 2, 2.2, 1.8, c);
        b.hline(x - 2, x + 2, y + 2, d);
      }
    }
    if (e[1].includes('sparkle')) {
      // a little twinkle of self-satisfaction
      const c = C('#fff6c0'), d = C('#ffd24a');
      b.vline(50, 7, 13, c); b.hline(47, 53, 10, c);
      b.set(50, 10, d);
    }
    if (e[1].includes('question')) question(b, 47, 4, C('#ffe27a'));
    if (e[1].includes('sweat')) sweat(b, 14, 14);
    if (e[1].includes('bang')) bang(b, 49, 4, C('#ff6a5a'));
    if (e[1].includes('lines')) {
      const c = C('#ffffff');
      b.line(48, 9, 53, 4, c); b.line(50, 16, 56, 14, c); b.line(10, 9, 6, 4, c);
    }
  }

  // --- caches ---------------------------------------------------------------------------

  const cache = new Map();
  function frame(key, make) {
    let f = cache.get(key);
    if (!f) {
      f = { canvas: make().toCanvas() };
      cache.set(key, f);
    }
    return f;
  }

  NT.Portraits = {
    W, H,
    KOA_EXPRESSIONS: Object.keys(KOA),
    PLAYER_EXPRESSIONS: Object.keys(PLAYER),
    koa(expression, talking = false) {
      return frame('koa|' + expression + '|' + (talking ? 1 : 0), () => {
        const b = koaBase();
        koaFace(b, expression, talking);
        return b;
      });
    },
    /** slot: the save (its gender and hair colour). opts.mask: the sun mask is on; opts.blanket: the blanket is; opts.coat: the winter coat is (hood up). */
    player(slot, expression, talking = false, opts = {}) {
      const look = { gender: slot.gender, hairColor: slot.hairColor, blanket: !!opts.blanket && !opts.coat, coat: !!opts.coat };
      const masked = !!opts.mask;
      return frame('you|' + look.gender + '|' + look.hairColor + '|' + expression + '|' + (talking ? 1 : 0) + (masked ? '|mask' : '') + (look.blanket ? '|blanket' : '') + (look.coat ? '|coat' : ''), () => {
        const b = playerBase(look);
        playerFace(b, expression, look.gender === 'female', masked);
        if (talking) {
          // no mouth to move: the whole head bobs a pixel instead
          const out = new PixelBuffer(W, H);
          for (let y = 0; y < H - 1; y++) for (let x = 0; x < W; x++) out.data[y * W + x] = b.data[(y + 1) * W + x];
          return out;
        }
        return b;
      });
    },
  };
})(window.NT);
