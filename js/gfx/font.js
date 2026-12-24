/*
 * Bitmap fonts drawn from hand-made glyphs (no external font files, so text
 * is pixel-perfect and works offline).
 *
 *  - small: 5x7-ish proportional font for body text.
 *  - large: the same glyphs upscaled with Scale2x (EPX), which smooths
 *           diagonals into a bold display face for buttons and titles.
 *
 * Glyph rows are top-down from the cap line; rows 7-8 are descenders.
 */
(function (NT) {
  'use strict';

  const GLYPHS = {
    A: '.##.|#..#|#..#|####|#..#|#..#|#..#',
    B: '###.|#..#|#..#|###.|#..#|#..#|###.',
    C: '.##.|#..#|#...|#...|#...|#..#|.##.',
    D: '###.|#..#|#..#|#..#|#..#|#..#|###.',
    E: '####|#...|#...|###.|#...|#...|####',
    F: '####|#...|#...|###.|#...|#...|#...',
    G: '.##.|#..#|#...|#.##|#..#|#..#|.###',
    H: '#..#|#..#|#..#|####|#..#|#..#|#..#',
    I: '###|.#.|.#.|.#.|.#.|.#.|###',
    J: '..##|...#|...#|...#|#..#|#..#|.##.',
    K: '#..#|#..#|#.#.|##..|#.#.|#..#|#..#',
    L: '#...|#...|#...|#...|#...|#...|####',
    M: '#...#|##.##|#.#.#|#.#.#|#...#|#...#|#...#',
    N: '#...#|##..#|#.#.#|#.#.#|#..##|#...#|#...#',
    O: '.##.|#..#|#..#|#..#|#..#|#..#|.##.',
    P: '###.|#..#|#..#|###.|#...|#...|#...',
    Q: '.##.|#..#|#..#|#..#|#..#|#.#.|.#.#',
    R: '###.|#..#|#..#|###.|#.#.|#..#|#..#',
    S: '.###|#...|#...|.##.|...#|...#|###.',
    T: '#####|..#..|..#..|..#..|..#..|..#..|..#..',
    U: '#..#|#..#|#..#|#..#|#..#|#..#|.##.',
    V: '#...#|#...#|#...#|.#.#.|.#.#.|..#..|..#..',
    W: '#...#|#...#|#...#|#.#.#|#.#.#|##.##|#...#',
    X: '#...#|#...#|.#.#.|..#..|.#.#.|#...#|#...#',
    Y: '#...#|#...#|.#.#.|..#..|..#..|..#..|..#..',
    Z: '####|...#|...#|..#.|.#..|#...|####',
    a: '....|....|.##.|...#|.###|#..#|.###',
    b: '#...|#...|###.|#..#|#..#|#..#|###.',
    c: '...|...|.##|#..|#..|#..|.##',
    d: '...#|...#|.###|#..#|#..#|#..#|.###',
    e: '....|....|.##.|#..#|####|#...|.###',
    f: '..##|.#..|###.|.#..|.#..|.#..|.#..',
    g: '....|....|.###|#..#|#..#|#..#|.###|...#|.##.',
    h: '#...|#...|###.|#..#|#..#|#..#|#..#',
    i: '#|.|#|#|#|#|#',
    j: '..#|...|..#|..#|..#|..#|..#|#.#|.#.',
    k: '#...|#...|#..#|#.#.|##..|#.#.|#..#',
    l: '#.|#.|#.|#.|#.|#.|.#',
    m: '.....|.....|####.|#.#.#|#.#.#|#.#.#|#.#.#',
    n: '....|....|###.|#..#|#..#|#..#|#..#',
    o: '....|....|.##.|#..#|#..#|#..#|.##.',
    p: '....|....|###.|#..#|#..#|#..#|###.|#...|#...',
    q: '....|....|.###|#..#|#..#|#..#|.###|...#|...#',
    r: '....|....|#.##|##..|#...|#...|#...',
    s: '....|....|.###|#...|.##.|...#|###.',
    t: '.#..|.#..|###.|.#..|.#..|.#..|..##',
    u: '....|....|#..#|#..#|#..#|#..#|.###',
    v: '.....|.....|#...#|#...#|.#.#.|.#.#.|..#..',
    w: '.....|.....|#...#|#...#|#.#.#|#.#.#|.#.#.',
    x: '...|...|#.#|#.#|.#.|#.#|#.#',
    y: '....|....|#..#|#..#|#..#|#..#|.###|...#|.##.',
    z: '....|....|####|...#|.##.|#...|####',
    0: '.##.|#..#|#.##|##.#|#..#|#..#|.##.',
    1: '.#.|##.|.#.|.#.|.#.|.#.|###',
    2: '.##.|#..#|...#|..#.|.#..|#...|####',
    3: '###.|...#|...#|.##.|...#|...#|###.',
    4: '#..#|#..#|#..#|####|...#|...#|...#',
    5: '####|#...|###.|...#|...#|#..#|.##.',
    6: '.##.|#...|#...|###.|#..#|#..#|.##.',
    7: '####|...#|..#.|..#.|.#..|.#..|.#..',
    8: '.##.|#..#|#..#|.##.|#..#|#..#|.##.',
    9: '.##.|#..#|#..#|.###|...#|...#|.##.',
    '.': '.|.|.|.|.|.|#',
    ',': '..|..|..|..|..|.#|.#|#.',
    '!': '#|#|#|#|#|.|#',
    '?': '.##.|#..#|...#|..#.|.#..|....|.#..',
    "'": '#|#|.|.|.|.|.',
    '"': '#.#|#.#|...|...|...|...|...',
    '-': '...|...|...|###|...|...|...',
    '+': '...|...|.#.|###|.#.|...|...',
    '=': '...|...|###|...|###|...|...',
    ':': '.|.|#|.|.|.|#',
    ';': '..|..|.#|..|..|.#|.#|#.',
    '/': '...#|...#|..#.|..#.|.#..|.#..|#...',
    '\\': '#...|#...|.#..|.#..|..#.|..#.|...#',
    '(': '.#|#.|#.|#.|#.|#.|.#',
    ')': '#.|.#|.#|.#|.#|.#|#.',
    '[': '##|#.|#.|#.|#.|#.|##',
    ']': '##|.#|.#|.#|.#|.#|##',
    '<': '...|..#|.#.|#..|.#.|..#|...',
    '>': '...|#..|.#.|..#|.#.|#..|...',
    _: '....|....|....|....|....|....|....|####',
    '*': '...|#.#|.#.|#.#|...|...|...',
    '#': '.....|.#.#.|#####|.#.#.|#####|.#.#.|.....',
    '%': '#...#|...#.|...#.|..#..|.#...|.#...|#...#',
    '&': '.##..|#..#.|#.#..|.#...|#.#.#|#..#.|.##.#',
    $: '..#..|.####|#.#..|.###.|..#.#|####.|..#..',
    '@': '.###.|#...#|#.###|#.#.#|#.###|#....|.###.',
    '^': '.#.|#.#|...|...|...|...|...',
    '~': '....|....|....|.#.#|#.#.|....|....',
    '|': '#|#|#|#|#|#|#',
    '`': '#.|.#|..|..|..|..|..',
    '{': '..#|.#.|.#.|#..|.#.|.#.|..#',
    '}': '#..|.#.|.#.|..#|.#.|.#.|#..',
    '\u2190': '.....|..#..|.#...|#####|.#...|..#..|.....',
    '\u2192': '.....|..#..|...#.|#####|...#.|..#..|.....',
    '\u2191': '..#..|.###.|#.#.#|..#..|..#..|..#..|.....',
    '\u2193': '.....|..#..|..#..|..#..|#.#.#|.###.|..#..',
    '\u266a': '..##.|..#.#|..#..|..#..|.##..|###..|.#...',
    '\u2665': '.....|.#.#.|#####|#####|.###.|..#..|.....',
    '\u25b6': '#...|##..|###.|####|###.|##..|#...',
    '\u25c0': '...#|..##|.###|####|.###|..##|...#',
    '\u2022': '..|..|..|##|##|..|..',
    '\u00d7': '.....|.....|#...#|.#.#.|..#..|.#.#.|#...#',
    '\u2026': '.....|.....|.....|.....|.....|.....|#.#.#',
    '\u26bf': '.......|.##....|#..####|#..#.#.|.##....|.......|.......', // a key
  };

  function parseGlyph(def) {
    const rows = def.split('|');
    const w = rows.reduce((m, r) => Math.max(m, r.length), 0);
    const h = rows.length;
    const bits = new Uint8Array(w * h);
    rows.forEach((r, y) => {
      for (let x = 0; x < w; x++) bits[y * w + x] = r.charAt(x) === '#' ? 1 : 0;
    });
    return { w, h, bits };
  }

  // Scale2x / EPX: doubles a 1-bit bitmap while rounding diagonal steps.
  function scale2x(g) {
    const W = g.w * 2, H = g.h * 2;
    const out = new Uint8Array(W * H);
    const at = (x, y) => (x < 0 || y < 0 || x >= g.w || y >= g.h ? 0 : g.bits[y * g.w + x]);
    for (let y = 0; y < g.h; y++) {
      for (let x = 0; x < g.w; x++) {
        const P = at(x, y), A = at(x, y - 1), B = at(x + 1, y), C = at(x - 1, y), D = at(x, y + 1);
        let e0 = P, e1 = P, e2 = P, e3 = P;
        if (C === A && C !== D && A !== B) e0 = A;
        if (A === B && A !== C && B !== D) e1 = B;
        if (D === C && D !== B && C !== A) e2 = C;
        if (B === D && B !== A && D !== C) e3 = D;
        out[(y * 2) * W + x * 2] = e0;
        out[(y * 2) * W + x * 2 + 1] = e1;
        out[(y * 2 + 1) * W + x * 2] = e2;
        out[(y * 2 + 1) * W + x * 2 + 1] = e3;
      }
    }
    return { w: W, h: H, bits: out };
  }

  class BitmapFont {
    constructor({ scale2x: big = false, spacing = 1, spaceWidth = 3, lineHeight = 10, capHeight = 7 }) {
      this.spacing = spacing;
      this.spaceWidth = spaceWidth;
      this.lineHeight = lineHeight;
      this.capHeight = capHeight;
      this.glyphs = new Map();
      this.atlases = new Map();

      let x = 0, maxH = 0;
      for (const ch of Object.keys(GLYPHS)) {
        let g = parseGlyph(GLYPHS[ch]);
        if (big) g = scale2x(g);
        g.ax = x;
        x += g.w + 1;
        maxH = Math.max(maxH, g.h);
        this.glyphs.set(ch, g);
      }
      this.fallback = this.glyphs.get('?');

      // White master atlas; tinted copies are cached per color.
      const buf = new NT.PixelBuffer(Math.max(1, x), maxH);
      const white = NT.Color.toInt('#ffffff');
      for (const g of this.glyphs.values()) {
        for (let yy = 0; yy < g.h; yy++) {
          for (let xx = 0; xx < g.w; xx++) if (g.bits[yy * g.w + xx]) buf.set(g.ax + xx, yy, white);
        }
      }
      this.master = buf.toCanvas();
    }

    atlas(color) {
      let a = this.atlases.get(color);
      if (!a) {
        a = NT.Sprite.canvas(this.master.width, this.master.height);
        const ctx = a.getContext('2d');
        ctx.drawImage(this.master, 0, 0);
        ctx.globalCompositeOperation = 'source-in';
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, a.width, a.height);
        this.atlases.set(color, a);
      }
      return a;
    }

    glyph(ch) {
      return this.glyphs.get(ch) || this.fallback;
    }

    measureLine(text) {
      let w = 0;
      for (let i = 0; i < text.length; i++) {
        const ch = text.charAt(i);
        w += (ch === ' ' ? this.spaceWidth : this.glyph(ch).w) + this.spacing;
      }
      return Math.max(0, w - this.spacing);
    }

    measure(text) {
      return String(text).split('\n').reduce((m, l) => Math.max(m, this.measureLine(l)), 0);
    }

    /** Word-wrap into lines no wider than maxWidth (explicit \n respected). */
    wrap(text, maxWidth) {
      const out = [];
      for (const para of String(text).split('\n')) {
        const words = para.split(' ');
        let line = '';
        for (const word of words) {
          const test = line ? line + ' ' + word : word;
          if (line && this.measureLine(test) > maxWidth) {
            out.push(line);
            line = word;
          } else {
            line = test;
          }
        }
        out.push(line);
      }
      return out;
    }

    _drawLine(ctx, text, x, y, color) {
      const atlas = this.atlas(color);
      let cx = x;
      for (let i = 0; i < text.length; i++) {
        const ch = text.charAt(i);
        if (ch === ' ') {
          cx += this.spaceWidth + this.spacing;
          continue;
        }
        const g = this.glyph(ch);
        ctx.drawImage(atlas, g.ax, 0, g.w, g.h, cx, y, g.w, g.h);
        cx += g.w + this.spacing;
      }
    }

    /**
     * Draw text. opts: { color, align: 'left'|'center'|'right', outline,
     * outlineDiagonal, shadow, shadowX, shadowY, lineHeight }
     */
    draw(ctx, text, x, y, opts = {}) {
      const color = opts.color || '#ffffff';
      const lines = String(text).split('\n');
      const lh = opts.lineHeight || this.lineHeight;
      x = Math.round(x);
      y = Math.round(y);
      lines.forEach((line, i) => {
        const w = this.measureLine(line);
        let lx = x;
        if (opts.align === 'center') lx = x - Math.floor(w / 2);
        else if (opts.align === 'right') lx = x - w;
        const ly = y + i * lh;
        if (opts.shadow) this._drawLine(ctx, line, lx + (opts.shadowX ?? 1), ly + (opts.shadowY ?? 1), opts.shadow);
        if (opts.outline) {
          const o = opts.outline;
          this._drawLine(ctx, line, lx - 1, ly, o);
          this._drawLine(ctx, line, lx + 1, ly, o);
          this._drawLine(ctx, line, lx, ly - 1, o);
          this._drawLine(ctx, line, lx, ly + 1, o);
          if (opts.outlineDiagonal) {
            this._drawLine(ctx, line, lx - 1, ly - 1, o);
            this._drawLine(ctx, line, lx + 1, ly - 1, o);
            this._drawLine(ctx, line, lx - 1, ly + 1, o);
            this._drawLine(ctx, line, lx + 1, ly + 1, o);
          }
        }
        this._drawLine(ctx, line, lx, ly, color);
      });
      return lines.length * lh;
    }

    /** Wrap then draw. Returns the height used. */
    drawWrapped(ctx, text, x, y, maxWidth, opts = {}) {
      const lines = this.wrap(text, maxWidth);
      return this.draw(ctx, lines.join('\n'), x, y, opts);
    }
  }

  NT.BitmapFont = BitmapFont;
  NT.Fonts = {
    small: null,
    large: null,
    init() {
      this.small = new BitmapFont({ spacing: 1, spaceWidth: 3, lineHeight: 10, capHeight: 7 });
      this.large = new BitmapFont({ scale2x: true, spacing: 2, spaceWidth: 6, lineHeight: 20, capHeight: 14 });
    },
  };
})(window.NT);
