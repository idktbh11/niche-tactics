/*
 * Shared props, material painters and critters.
 *
 * Painters draw materials (planks, cobbles, soil...) straight into a
 * PixelBuffer. Prop/critter builders return cached canvases. Everything is
 * deterministic (seeded) so scenes look designed, not noisy.
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer, Utils } = NT;
  const C = (hex) => Color.toInt(hex);
  const R = (s) => NT.Sprite.rows(s);
  const ints = (arr) => arr.map(C);
  const cache = new Map();
  const cached = (key, build) => {
    if (!cache.has(key)) cache.set(key, build());
    return cache.get(key);
  };

  // --- material painters -------------------------------------------------------

  /** Vertical wooden planks with grain, knots, seams and nails. */
  function plankWall(buf, x, y, w, h, { base = '#865634', plankW = 13, seed = 1, nails = true, rows = [] } = {}) {
    const rng = new Utils.Random(seed);
    const ramp = ints(Color.ramp(base, 3, 1, 0.065));
    const alt = ints(Color.ramp(Color.shade(base, -0.03, 0.4), 3, 1, 0.065));
    for (let px = x, i = 0; px < x + w; px += plankW, i++) {
      const pw = Math.min(plankW, x + w - px);
      const r = rng.chance(0.35) ? alt : ramp;
      buf.rect(px, y, pw, h, r[3]);
      buf.vline(px, y, y + h - 1, r[0]);
      buf.vline(px + 1, y, y + h - 1, r[4]);
      buf.vline(px + pw - 1, y, y + h - 1, r[2]);
      // grain: long thin streaks
      const streaks = 2 + rng.int(0, 2);
      for (let s = 0; s < streaks; s++) {
        const gx = px + 3 + rng.int(0, Math.max(0, pw - 6));
        let gy = y + rng.int(0, h);
        const len = rng.int(8, 40);
        for (let k = 0; k < len; k++) {
          if (rng.chance(0.15)) continue;
          buf.set(gx + (k % 17 === 16 ? 1 : 0), gy + k, r[2]);
        }
        gy = y + rng.int(0, h);
      }
      // knots
      if (rng.chance(0.55)) {
        const kx = px + 3 + rng.int(0, Math.max(0, pw - 7)), ky = y + rng.int(4, Math.max(5, h - 6));
        buf.ellipse(kx + 1.5, ky + 2, 1.6, 2.2, r[1]);
        buf.set(kx + 1, ky + 1, r[0]);
        buf.set(kx + 2, ky + 4, r[4]);
      }
      // horizontal seams (planks are not floor-to-ceiling)
      const seamY = y + rng.int(Math.floor(h * 0.25), Math.floor(h * 0.85));
      if (rng.chance(0.4) && h > 30) {
        buf.hline(px + 1, px + pw - 1, seamY, r[0]);
        buf.hline(px + 1, px + pw - 1, seamY + 1, r[4]);
      }
      if (nails) {
        for (const ny of rows) {
          buf.set(px + 3, ny, r[0]);
          buf.set(px + pw - 4, ny, r[0]);
          buf.set(px + 3, ny - 1, r[4]);
        }
      }
    }
  }

  /** Horizontal floor boards, darker toward the camera for depth. */
  function floorPlanks(buf, x, y, w, h, { base = '#7a4c2e', boardH = 5, seed = 2 } = {}) {
    const rng = new Utils.Random(seed);
    const ramp = ints(Color.ramp(base, 3, 1, 0.06));
    for (let by = y, row = 0; by < y + h; by += boardH, row++) {
      const bh = Math.min(boardH, y + h - by);
      const depth = row / Math.max(1, h / boardH);
      const top = depth > 0.6 ? ramp[2] : ramp[3];
      buf.rect(x, by, w, bh, top);
      buf.hline(x, x + w - 1, by, depth > 0.5 ? ramp[1] : ramp[4]);
      buf.hline(x, x + w - 1, by + bh - 1, ramp[1]);
      let bx = x - rng.int(0, 60);
      while (bx < x + w) {
        const len = rng.int(40, 90);
        bx += len;
        buf.vline(bx, by + 1, by + bh - 1, ramp[0]);
        buf.set(bx + 1, by + 1, ramp[4]);
        if (rng.chance(0.5)) buf.hline(bx - rng.int(8, 20), bx - rng.int(2, 6), by + 2, ramp[2]);
      }
    }
  }

  /** Rounded cobblestones with mortar, moss and highlights. */
  function cobbles(buf, x, y, w, h, { base = '#8a8478', mortar = '#4a4038', moss = '#5f7a3a', seed = 3, size = 7 } = {}) {
    const rng = new Utils.Random(seed);
    buf.rect(x, y, w, h, C(mortar));
    const stones = Color.ramp(base, 2, 2, 0.07);
    for (let row = 0, sy = y; sy < y + h; row++) {
      const sh = size - 1 + rng.int(0, 2) + Math.floor(row * 0.6);
      let sx = x - (row % 2 ? Math.floor(size / 2) : 0) - rng.int(0, 3);
      while (sx < x + w) {
        const sw = sh + rng.int(1, 5);
        const tone = rng.int(0, 2);
        const body = C(stones[1 + tone]);
        const hi = C(stones[Math.min(4, 2 + tone)]);
        const lo = C(stones[tone]);
        for (let yy = 1; yy < sh; yy++) {
          for (let xx = 1; xx < sw; xx++) {
            const cornerCut = (yy === 1 || yy === sh - 1) && (xx === 1 || xx === sw - 1);
            if (cornerCut) continue;
            const px = sx + xx, py = sy + yy;
            if (px < x || px >= x + w || py >= y + h) continue;
            let c = body;
            if (yy === 1 || xx === 1) c = hi;
            if (yy === sh - 1 || xx === sw - 1) c = lo;
            buf.set(px, py, c);
          }
        }
        if (rng.chance(0.18)) buf.set(sx + 2, sy + sh - 1, C(moss));
        sx += sw;
      }
      sy += sh;
    }
  }

  /** Soil/stone strata used underground: wavy bands with pebbles. */
  function strata(buf, x, y, w, h, colors, { seed = 4, pebbles = 0.02, wave = 3 } = {}) {
    const rng = new Utils.Random(seed);
    const bands = colors.length;
    const offs = [];
    for (let i = 0; i < bands; i++) offs.push(rng.range(0, 100));
    for (let xx = 0; xx < w; xx++) {
      for (let yy = 0; yy < h; yy++) {
        const t = yy / h;
        let k = 0;
        for (let i = 1; i < bands; i++) {
          const edge = i / bands + Math.sin((xx + offs[i]) * 0.045) * (wave / h) + Math.sin((xx + offs[i] * 3) * 0.13) * (1 / h);
          if (t > edge) k = i;
        }
        buf.set(x + xx, y + yy, C(colors[k]));
      }
    }
    const count = Math.floor(w * h * pebbles / 10);
    for (let i = 0; i < count; i++) {
      const px = x + rng.int(0, w - 3), py = y + rng.int(0, h - 3);
      const c0 = Color.intToHex(buf.get(px, py) || C('#000000'));
      buf.rect(px, py, 2, 2, C(Color.shade(c0, rng.chance(0.5) ? -0.12 : 0.08)));
      buf.set(px, py, C(Color.shade(c0, 0.14)));
    }
  }

  // --- generic props -------------------------------------------------------------

  function barrel(base = '#8a5a36', seed = 0) {
    return cached('barrel' + base + seed, () => {
      const w = 15, h = 18;
      const buf = new PixelBuffer(w, h);
      const r = ints(Color.ramp(base, 2, 2, 0.08));
      const hoop = ints(Color.ramp('#5a5a66', 1, 1, 0.12));
      for (let y = 0; y < h; y++) {
        const bulge = Math.round(Math.sin((y / (h - 1)) * Math.PI) * 1.5);
        const x0 = 1 - bulge + 1, x1 = w - 2 + bulge - 1;
        for (let x = x0; x <= x1; x++) {
          const t = (x - x0) / Math.max(1, x1 - x0);
          let c = r[2];
          if (t < 0.15) c = r[1];
          else if (t > 0.85) c = r[0];
          else if (t > 0.3 && t < 0.45) c = r[3];
          if ((x - x0) % 4 === 3) c = r[1];
          buf.set(x, y, c);
        }
      }
      for (const hy of [2, h - 3]) {
        for (let x = 0; x < w; x++) if (buf.get(x, hy)) buf.set(x, hy, x < 5 ? hoop[2] : hoop[1]);
      }
      buf.rect(3, 0, w - 6, 1, r[4]);
      buf.outline((n) => Color.darkenInt(n, 0.35));
      return buf.toCanvas();
    });
  }

  function crate(base = '#a8744a', w = 16, h = 14) {
    return cached('crate' + base + w + h, () => {
      const buf = new PixelBuffer(w, h);
      const r = ints(Color.ramp(base, 2, 1, 0.08));
      buf.rect(0, 0, w, h, r[2]);
      buf.rect(0, 0, w, 2, r[3]);
      buf.rect(0, h - 2, w, 2, r[1]);
      buf.rect(0, 0, 2, h, r[3]);
      buf.rect(w - 2, 0, 2, h, r[1]);
      buf.line(2, h - 3, w - 3, 2, r[1]);
      buf.line(2, h - 2, w - 2, 2, r[3]);
      for (let y = 4; y < h - 2; y += 4) buf.hline(2, w - 3, y, r[1]);
      buf.set(1, 1, r[0]);
      buf.set(w - 2, 1, r[0]);
      buf.set(1, h - 2, r[0]);
      buf.set(w - 2, h - 2, r[0]);
      buf.outline((n) => Color.darkenInt(n, 0.35));
      return buf.toCanvas();
    });
  }

  function sack(base = '#c4a87a') {
    return cached('sack' + base, () => {
      const buf = new PixelBuffer(12, 13);
      const r = ints(Color.ramp(base, 2, 1, 0.08));
      buf.template(R(`
        ....aa......
        ...abba.....
        ....aa......
        ..bbbbbb....
        .bbbccbbb...
        .bbcccbbbb..
        bbbccbbbbbb.
        bbccbbbbbbb.
        bbcbbbbbbab.
        bbbbbbbbaab.
        .bbbbbbaab..
        ..aaaaaaa...
      `), { a: r[0], b: r[2], c: r[3] });
      buf.outline((n) => Color.darkenInt(n, 0.35));
      return buf.toCanvas();
    });
  }

  /** Hanging lantern body (without flame). */
  function lantern(metal = '#3a3040', glass = '#f6c867') {
    return cached('lantern' + metal + glass, () => {
      const buf = new PixelBuffer(9, 13);
      const m = ints(Color.ramp(metal, 1, 1, 0.12));
      const g = ints(Color.ramp(glass, 1, 1, 0.1));
      buf.template(R(`
        ....m....
        ...m.m...
        ..mmmmm..
        .mMMMMMm.
        .mgGGGgm.
        .mgGZGgm.
        .mgGZGgm.
        .mgGGGgm.
        .mgggggm.
        .mMMMMMm.
        ..mmmmm..
        ...mMm...
        ....m....
      `), { m: m[0], M: m[1], g: g[0], G: g[1], Z: g[2] });
      return buf.toCanvas();
    });
  }

  function candleFlames() {
    return cached('flames', () => {
      const pal = { o: C('#e8742a'), y: C('#ffd166'), w: C('#fff6d8') };
      return [
        R('.o.|oyo|oyo|.w.'),
        R('..o|.yo|oyo|.w.'),
        R('.o.|.yo|oyo|.w.'),
        R('o..|oy.|oyo|.w.'),
      ].map((rows) => {
        const b = new PixelBuffer(3, 4);
        b.template(rows, pal);
        return b.toCanvas();
      });
    });
  }

  const BOTTLE_SHAPES = {
    wine: R(`
      .c.
      .n.
      .n.
      bBb
      bBb
      bZb
      bBb
      bBb
      bbb
    `),
    whiskey: R(`
      .c..
      .n..
      bBBb
      bBZb
      bLLb
      bLLb
      bBBb
      bbbb
    `),
    round: R(`
      ..c..
      ..n..
      .bBb.
      bBBZb
      bBBBb
      bBBBb
      .bbb.
    `),
    tall: R(`
      .c.
      .n.
      .n.
      .n.
      bBb
      bZb
      bBb
      bLb
      bBb
      bbb
    `),
    potion: R(`
      .c.
      .n.
      bBb
      BZBb
      BBBb
      .bb.
    `),
  };

  /** Bottle as a PixelBuffer (for baking into scene layers). */
  function bottleBuffer(shape, color, label = '#e6dbc1') {
    return cached('bottlebuf' + shape + color + label, () => {
      const rows = BOTTLE_SHAPES[shape] || BOTTLE_SHAPES.wine;
      const buf = new PixelBuffer(rows[0].length, rows.length);
      const r = ints(Color.ramp(color, 1, 2, 0.12));
      buf.template(rows, { c: C('#6b4128'), n: r[1], b: r[0], B: r[1], Z: r[3], L: C(label) });
      return buf;
    });
  }

  function bottle(shape, color, label = '#e6dbc1') {
    return cached('bottle' + shape + color + label, () => bottleBuffer(shape, color, label).toCanvas());
  }

  /** Puffy cloud: overlapping ellipses with a lit top and shaded base. */
  function cloud(w, h, seed, { light = '#ffffff', mid = '#e9eef6', shade = '#c3cde0', dark = '#a3b0c8' } = {}) {
    return cached('cloud' + w + h + seed + light + shade, () => {
      const rng = new Utils.Random(seed);
      const buf = new PixelBuffer(w, h);
      const puffs = [];
      const n = Math.max(3, Math.floor(w / 9));
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const r = (h * 0.32) * (0.65 + Math.sin(t * Math.PI) * 0.55) * rng.range(0.85, 1.15);
        puffs.push([w * 0.1 + t * w * 0.8, h - r - 1, r]);
      }
      // body
      for (const [px, py, r] of puffs) buf.ellipse(px, py, r, r, C(mid));
      buf.rect(Math.floor(w * 0.08), h - Math.floor(h * 0.25), Math.floor(w * 0.84), Math.floor(h * 0.25), C(mid));
      // shading: lower band + highlight on puff tops
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (!buf.get(x, y)) continue;
          const t = y / h;
          if (t > 0.78) buf.set(x, y, C(dark));
          else if (t > 0.6 && NT.PixelBuffer.bayer(x, y) < (t - 0.6) * 5) buf.set(x, y, C(shade));
        }
      }
      for (const [px, py, r] of puffs) {
        for (let y = Math.floor(py - r); y < py - r * 0.3; y++) {
          for (let x = Math.floor(px - r); x < px + r * 0.4; x++) {
            const dx = (x + 0.5 - px) / r, dy = (y + 0.5 - py) / r;
            if (dx * dx + dy * dy < 0.8 && buf.get(x, y)) buf.set(x, y, C(light));
          }
        }
      }
      return buf.toCanvas();
    });
  }

  /** Wooden sign board with text drawn in the small font. */
  function signBoard(text, { base = '#a8744a', ink = '#3d2418', padX = 4, padY = 3, posts = false } = {}) {
    return cached('sign' + text + base + posts, () => {
      const font = NT.Fonts.small;
      const lines = text.split('\n');
      const tw = Math.max(...lines.map((l) => font.measureLine(l)));
      const w = tw + padX * 2, h = lines.length * 9 + padY * 2 - 1;
      const H = posts ? h + 10 : h;
      const buf = new PixelBuffer(w, H);
      const r = ints(Color.ramp(base, 2, 1, 0.08));
      if (posts) {
        buf.rect(3, h, 2, 10, r[1]);
        buf.rect(w - 5, h, 2, 10, r[1]);
      }
      buf.rect(0, 0, w, h, r[2]);
      buf.hline(0, w - 1, 0, r[3]);
      buf.hline(0, w - 1, h - 1, r[0]);
      buf.hline(1, w - 2, Math.floor(h / 2), r[1]);
      buf.set(2, 2, r[0]);
      buf.set(w - 3, 2, r[0]);
      buf.set(2, h - 3, r[0]);
      buf.set(w - 3, h - 3, r[0]);
      buf.outline((n) => Color.darkenInt(n, 0.35));
      const c = buf.toCanvas();
      const ctx = c.getContext('2d');
      lines.forEach((l, i) => font.draw(ctx, l, Math.floor(w / 2), padY + i * 9, { color: ink, align: 'center' }));
      return c;
    });
  }

  // --- critters --------------------------------------------------------------------

  function frames(list, map, outline = true) {
    const m = NT.Sprite.intMap(map);
    return list.map((rows) => {
      const r = R(rows);
      const buf = new PixelBuffer(r[0].length + 2, r.length + 2);
      buf.template(r, m, 1, 1);
      if (outline) buf.outline((n) => Color.darkenInt(n, 0.3));
      return buf.toCanvas();
    });
  }

  /** Builds { right: [...], left: [...] } frame sets for each named animation. */
  function critter(key, defs, map) {
    return cached('critter' + key, () => {
      const out = {};
      for (const name in defs) {
        const right = frames(defs[name], map);
        out[name] = { right, left: right.map(NT.Sprite.flip) };
      }
      return out;
    });
  }

  const Critters = {
    dog: (fur = '#a0683a') => {
      const f = Color.ramp(fur, 1, 1, 0.1);
      return critter('dog' + fur, {
        sleep: [`
          ..........hh..
          ...hHHHHHhHHh.
          .hHHHHHHHHHHJh
          hHHHJJHHHHHHHHn
          hHHHHHHHHHHHHh.
          .hhhhhhhhhhhh..
        `, `
          ..........hh..
          ...hHHHHHhHHh.
          .hHHHHHHHHHHJh
          hHHHJJHHHHHHHHn
          hHHHHHHHHHHHHh.
          hhhhhhhhhhhhh..
        `],
        sit: [`
          ..........hh.
          .........hHHh
          .........HHEHn
          ........hHHHH.
          h.....hHHHH...
          hH...hHHJHH...
          .HHHHHHHJHH...
          .HHHHHHHHHH...
          .hHHhhHHhHH...
        `],
        walk: [`
          ............hh.
          ...........hHHh
          h..........HHEHn
          .h........hHHHH.
          .hHHHHHHHHHHHh..
          ..HHJJJHHHHHH...
          ..hH.h....hH.H..
          ..H..H....H..H..
        `, `
          ............hh.
          ...........hHHh
          ...........HHEHn
          hh........hHHHH.
          .hHHHHHHHHHHHh..
          ..HHJJJHHHHHH...
          ..hHh......hHh..
          ...HH......HH...
        `],
      }, { H: f[1], h: f[0], J: f[2], E: '#1b1420', n: '#2a1d1d' });
    },
    cat: (fur = '#e09a3c') => {
      const f = Color.ramp(fur, 1, 1, 0.1);
      return critter('cat' + fur, {
        sleep: [`
          ........h.h.
          ..hHHHHHHHHH
          hHHJHHHHHHkH
          HHHHHHHHHHHh
          hhhhhhhhhhh.
        `, `
          ........h.h.
          ..hHHHHHHHHH
          hHHJHHHHHHkH
          HHHHHHHHHHHh
          .hhhhhhhhhh.
        `],
        sit: [`
          .......h.h
          .......HHH
          .......HEHE
          h......hHHH
          H.....HHH.
          .H...HHJH.
          .hHHHHHJH.
          ..HHHHHHH.
          ..hHhhhHh.
        `, `
          .......h.h
          .......HHH
          .......HEHE
          .h.....hHHH
          ..H...HHH.
          ..H..HHJH.
          .hHHHHHJH.
          ..HHHHHHH.
          ..hHhhhHh.
        `],
        walk: [`
          h...........
          .h.......h.h
          ..hHHHHHHHHH
          ..HHJJHHHHEH
          ..hH.h..hH..
          ..H..H..H.H.
        `, `
          h...........
          .h.......h.h
          ..hHHHHHHHHH
          ..HHJJHHHHEH
          ..hHh...hHh.
          ...HH....HH.
        `],
      }, { H: f[1], h: f[0], J: f[2], E: '#1b1420', k: '#e7a0a8' });
    },
    chicken: () => critter('chicken', {
      idle: [`
        ......rr.
        .....WWWW
        .....WEWWy
        W...WWWWW.
        WW.WWWWW..
        WWWWWWWW..
        .WWwwWWW..
        ..WWWWW...
        ...y..y...
        ...y..y...
      `],
      peck: [`
        .........
        .........
        ......rr.
        W....WWWW
        WW..WWEWW
        WWWWWWWWWy
        .WWwwWWW..
        ..WWWWW...
        ...y..y...
        ...y..y...
      `],
      walk: [`
        ......rr.
        .....WWWW
        .....WEWWy
        W...WWWWW.
        WW.WWWWW..
        WWWWWWWW..
        .WWwwWWW..
        ..WWWWW...
        ..y...y...
        .y.....y..
      `, `
        ......rr.
        .....WWWW
        .....WEWWy
        W...WWWWW.
        WW.WWWWW..
        WWWWWWWW..
        .WWwwWWW..
        ..WWWWW...
        ...yy.....
        ...y.y....
      `],
    }, { W: '#f2ece0', w: '#cfc5b4', r: '#d0402f', y: '#e8a93a', E: '#1b1420' }),
    goose: () => critter('goose', {
      walk: [`
        ..........ww.
        .........wwEwyy
        .........ww....
        .........ww....
        ..wwwwwwwww....
        wwwwwwWWwww....
        .wwwwwWWWww....
        ..wwwwwwww.....
        ....y...y......
        ...yy..yy......
      `, `
        ..........ww.
        .........wwEwyy
        .........ww....
        .........ww....
        ..wwwwwwwww....
        wwwwwwWWwww....
        .wwwwwWWWww....
        ..wwwwwwww.....
        .....yy........
        ....yy.yy......
      `],
      honk: [`
        ...............
        ...........ww..
        ..........wwEwy
        .........ww..yy
        ..wwwwwwwww....
        wwwwwwWWwww....
        .wwwwwWWWww....
        ..wwwwwwww.....
        ....y...y......
        ...yy..yy......
      `],
    }, { w: '#f4f1ea', W: '#cfcac0', y: '#e88a2a', E: '#1b1420' }),
    bird: (body = '#3a3550', wing = '#5a5070') => critter('bird' + body, {
      fly: [`
        bb...bb
        .bbBbb.
        ...b...
      `, `
        .......
        bbbBbbb
        ...b...
      `, `
        .......
        ..bBb..
        .b.b.b.
      `],
      perch: [`
        ..bb.
        .bBbe
        bBBb.
        .y.y.
      `],
    }, { b: body, B: wing, e: '#e8a93a', y: '#8a6a3a' }),
    vulture: () => critter('vulture', {
      fly: [`
        bb.............bb
        .bbb.........bbb.
        ..bbbbbBBBbbbbb..
        ....bbbBBBbbb....
        .......PPe.......
      `, `
        .................
        bbbbbbbBBBbbbbbbb
        ...bbbbBBBbbbb...
        .......PPe.......
        .................
      `],
      perch: [`
        ....PPP.
        ...PPEPe
        ...bbP..
        .bbbbbb.
        bbBBbbbb
        bBBbbbb.
        bbbbbb..
        ..y.y...
      `],
    }, { b: '#3b2f3a', B: '#5a4652', P: '#d88a7a', E: '#1b1420', e: '#e8c25a', y: '#a8844a' }),
    butterfly: (wing = '#f0a03c') => critter('butterfly' + wing, {
      fly: [`
        W.W
        WbW
        .b.
      `, `
        .W.
        WbW
        .b.
      `, `
        ...
        WbW
        .b.
      `],
    }, { W: wing, b: '#2b2228' }),
    rabbit: (fur = '#c9b49a') => {
      const f = Color.ramp(fur, 1, 1, 0.1);
      return critter('rabbit' + fur, {
        idle: [`
          ......hh.
          ......HH.
          .....HHH.
          .....HEHn
          .hHHHHHH.
          HHHJHHHH.
          HHHHHHH..
          .hH..hH..
        `],
        hop: [`
          .......hh
          ......HH.
          .....HHH.
          .....HEHn
          .hHHHHHH.
          HHHJHHHH.
          .HHHHHHh.
          h......h.
        `, `
          ......hh.
          ......HH.
          .....HHH.
          hhHHHHEHn
          HHHJHHHH.
          .HHHHHH..
          ..hH.hH..
          .........
        `],
      }, { H: f[1], h: f[0], J: f[2], E: '#1b1420', n: '#e7a0a8' });
    },
    lizard: () => critter('lizard', {
      idle: [`
        ...........gg.
        hhggggggggggEg
        ...g..g..g....
      `],
      pushup: [`
        ...........gg.
        ..hggggggggggEg
        hh..g..g..g....
        ....g..g..g....
      `],
    }, { g: '#7a9a4a', h: '#5a7a3a', E: '#1b1420' }),
    sheep: () => critter('sheep', {
      idle: [`
        ..wwwww.....
        .wWwWwWww...
        wWwWwWwWwwkk
        wwWwWwWwWkEk
        .wwwwwwwwwkk
        ..k.k..k.k..
        ..k.k..k.k..
      `],
      eat: [`
        ..wwwww.....
        .wWwWwWww...
        wWwWwWwWww..
        wwWwWwWwWwkk
        .wwwwwwwwkEk
        ..k.k..k.kk.
        ..k.k..k.k..
      `],
    }, { w: '#efeae0', W: '#cfc8bb', k: '#3a3036', E: '#e8e2d2' }),
    cow: () => critter('cow', {
      idle: [`
        .............hh.
        ..........hhWWWh
        WWWWBBWWWWWWWEWp
        WBBWWWWWBBWWWWpp
        WBBWWWWWBBWWWW..
        WWWWWWBBWWWWW...
        .WWWWWWWWWWWW...
        .kk.kk...kk.kk..
        .kk.kk...kk.kk..
      `],
      eat: [`
        ................
        ................
        WWWWBBWWWWWW....
        WBBWWWWWBBWWWhh.
        WBBWWWWWBBWWWWWh
        WWWWWWBBWWWWWWEW
        .WWWWWWWWWWWW.pp
        .kk.kk...kk.kk..
        .kk.kk...kk.kk..
      `],
    }, { W: '#f2ede4', B: '#3a3036', h: '#cfc8bb', k: '#4a3a36', E: '#1b1420', p: '#e7a0a8' }),
    rat: () => critter('rat', {
      walk: [`
        .........hh.
        h..hhhhhhHHE
        .hhHHHHHHHHHn
        ...h.h..h.h.
      `, `
        .........hh.
        ...hhhhhhHHE
        hhhHHHHHHHHHn
        ....hh..hh..
      `],
    }, { H: '#8a8090', h: '#5a5060', E: '#1b1420', n: '#e7a0a8' }),
    fly: () => critter('fly', {
      fly: ['wbw|.b.', '.w.|wbw'],
    }, { w: '#cfd8e0', b: '#1b1420' }),
  };

  NT.Props = {
    plankWall, floorPlanks, cobbles, strata,
    barrel, crate, sack, lantern, candleFlames, bottle, bottleBuffer, cloud, signBoard,
    BOTTLE_SHAPES,
  };
  NT.Critters = Critters;
})(window.NT);
