/*
 * Desert art, drawn in code: what the menu's desert background
 * (js/world/scenes/desert.js) and the marifad desert you walk through
 * (js/game/play/desert.js) are both painted with, so they're one desert.
 *
 *   layers   sky(), sun(), mesas(), dunes(): the far things. Mesas and dunes
 *            are TILE wide and wrap, so they scroll forever.
 *   plants   saguaro(seed), smallSaguaro(seed), barrel(), pear(), bush(), deadTree(seed), tuft(seed)
 *   rocks    rock(seed), boulder(seed), pebbles(seed)
 *   remains  skull(), ribs(), bones(seed)
 *   moving   tumbleweed(frame), oasis() (the menu's mirage)
 *   marks    scorch() (where the red blast set you down)
 *
 * Everything is cached by its arguments where it gets asked for more than once.
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer, Utils } = NT;
  const C = (h) => Color.toInt(h);
  const { clamp, TAU } = Utils;

  const TILE = 1280;
  const SAND = ['#8a5832', '#a8703e', '#c08850', '#dca464', '#e8b878', '#f6d79c'];

  // --- the far things ---------------------------------------------------------------------

  /** Sky down to the horizon, then the hazy far desert floor below it. */
  function sky(w, h, horizon) {
    const buf = new PixelBuffer(w, h);
    buf.gradientV(0, 0, w, horizon, ['#2f6fc4', '#4a8ad6', '#73aee2', '#a8d0ea', '#d8e8e4', '#f6e8c4'].map(C), [0, 0.3, 0.55, 0.75, 0.9, 1]);
    buf.gradientV(0, horizon, w, h - horizon, ['#f0dcb0', '#ebcf9c', '#e4c08a'].map(C));
    return buf.toCanvas();
  }

  /** The sun: a white-hot disc in rings of dithered glare. */
  function sun() {
    const r = 46;
    const buf = new PixelBuffer(r * 2, r * 2);
    for (let y = 0; y < r * 2; y++) {
      for (let x = 0; x < r * 2; x++) {
        const d = Math.hypot(x + 0.5 - r, y + 0.5 - r);
        const b = PixelBuffer.bayer(x, y);
        if (d < 15) buf.set(x, y, C(d < 12 ? '#fffdf2' : '#fff4c8'));
        else if (d < 21 && b < (21 - d) / 6) buf.set(x, y, C('#ffeaa6'));
        else if (d < 34 && b < ((34 - d) / 13) * 0.45) buf.set(x, y, C('#fff0c0'));
        else if (d < 46 && b < ((46 - d) / 12) * 0.18) buf.set(x, y, C('#fff6d8'));
      }
    }
    return buf.toCanvas();
  }

  /** A TILE-wide row of flat-topped mesas with talus slopes (`strata`: banded rock). */
  function mesas({ top, bottom, colors, minH, maxH, seed, gap, strata }) {
    const h = bottom - top;
    const buf = new PixelBuffer(TILE, h);
    const rng = new Utils.Random(seed);
    const col = colors.map(C);
    const top3 = col.length - 1;
    let x = rng.int(0, 60);
    while (x < TILE - 60) {
      const w = rng.int(70, 200);
      const hgt = rng.int(minH, maxH);
      const yTop = h - hgt;
      const cap = rng.int(3, 5);
      const talusH = Math.round(hgt * rng.range(0.25, 0.4));
      const margin = rng.int(10, 18);
      const grooveSeed = rng.int(0, 99);
      for (let xx = 0; xx < w; xx++) {
        // cliff in the middle, talus slopes spreading out at both ends
        const edge = Math.min(xx, w - 1 - xx);
        let colTop = yTop;
        if (edge < margin) colTop = h - talusH + Math.round(((margin - edge) / margin) * talusH * 0.9) - Math.round((edge / margin) * 2);
        const inCliff = edge >= margin;
        const dRight = (w - margin) - xx, dLeft = xx - margin;
        for (let y = Math.max(0, colTop); y < h; y++) {
          let k = 2;
          const depth = y - yTop;
          if (inCliff) {
            if (depth < cap) k = depth === 0 ? top3 : 3;
            else if (depth === cap) k = 0;
            else {
              if (dRight < 4) k = 3;
              else if (dLeft < 3) k = 1;
              if ((xx * 7 + grooveSeed) % 11 === 0 && depth > cap + 2) k = Math.max(0, k - 1);
              if (strata && depth % 8 === 5) k = Math.max(0, k - 1);
              if (strata && depth % 13 === 9) k = Math.min(top3, k + 1);
            }
          } else {
            k = y === colTop ? 3 : xx > w / 2 ? 2 : 1;
            if (PixelBuffer.bayer(x + xx, y) < 0.3) k = Math.max(0, k - 1);
          }
          if (y > h - talusH * 0.5 && PixelBuffer.bayer(x + xx, y) < 0.25) k = Math.max(0, k - 1);
          buf.set(x + xx, y, col[k]);
        }
      }
      x += w + rng.int(gap[0], gap[1]);
    }
    return buf.toCanvas();
  }

  /** A TILE-wide run of dunes: sine waves, lit on the faces turned to the sun, rippled by wind. */
  function dunes({ top, bottom, base, waves, seed, tone }) {
    const h = bottom - top;
    const buf = new PixelBuffer(TILE, h);
    const rng = new Utils.Random(seed);
    const phases = waves.map(() => rng.range(0, TAU));
    const sand = SAND.map((s) => C(Color.mix(s, '#e8c8a8', 1 - tone)));
    const height = (x) => base - top - waves.reduce((s, [k, a], i) => s + a * Math.sin((TAU * k * x) / TILE + phases[i]), 0);
    for (let x = 0; x < TILE; x++) {
      const y0 = Math.round(height(x));
      const slope = height(x + 2) - height(x - 2);
      for (let y = Math.max(0, y0); y < h; y++) {
        const d = y - y0;
        let L = 0.55 + clamp(slope * 0.18, -0.35, 0.35) * Math.max(0, 1 - d / 14);
        L -= Math.min(0.2, d / 120);
        if (d === 0) L += 0.25;
        let idx = L * (sand.length - 1);
        let k = Math.floor(idx);
        if (idx - k > PixelBuffer.bayer(x, y)) k++;
        k = clamp(k, 0, sand.length - 1);
        // wind ripples on the lit faces
        if (slope > 0.2 && d > 2 && d < 12 && (x * 2 + d * 5) % 23 === 0) k = Math.max(0, k - 1);
        buf.set(x, y, sand[k]);
      }
    }
    return buf.toCanvas();
  }

  // --- plants ---------------------------------------------------------------------------------

  function saguaro(seed) {
    const rng = new Utils.Random(100 + seed);
    const H = rng.int(30, 56), W = 26;
    const buf = new PixelBuffer(W, H + 2);
    const g = ['#2f5e2e', '#3f7a38', '#58a048', '#84c060'].map(C);
    const cx = 12;
    const column = (x, y0, y1, w) => {
      for (let y = y0; y <= y1; y++) {
        for (let k = 0; k < w; k++) {
          let c = g[1];
          if (k === 0) c = g[0];
          else if (k === w - 1) c = g[2];
          else if (k % 2 === 0) c = g[2];
          if (k === w - 2 && y % 3 === 0) c = g[3];
          buf.set(x + k, y, c);
        }
      }
      // rounded top
      buf.set(x, y0, 0);
      buf.set(x + w - 1, y0, 0);
    };
    column(cx - 3, 1, H + 1, 7);
    const arms = rng.int(1, 2);
    for (let a = 0; a < arms; a++) {
      const left = a === 0 ? rng.chance(0.5) : true;
      const ay = rng.int(Math.floor(H * 0.35), Math.floor(H * 0.65));
      const up = rng.int(8, 16);
      const ax = left ? cx - 9 : cx + 4;
      for (let k = 0; k < 6; k++) for (let t = 0; t < 4; t++) buf.set((left ? cx - 4 - k : cx + 4 + k), ay + t, t === 0 ? g[2] : t === 3 ? g[0] : g[1]);
      column(ax, ay - up, ay + 3, 5);
    }
    if (rng.chance(0.5)) {
      buf.set(cx - 1, 0, C('#f4a0c0'));
      buf.set(cx + 1, 0, C('#fff0f4'));
    }
    buf.outline((n) => Color.darkenInt(n, 0.4));
    return buf.toCanvas();
  }

  /** A saguaro a long way off: small, a column and an arm or two. */
  function smallSaguaro(seed) {
    const rng = new Utils.Random(150 + seed);
    const H = rng.int(12, 20), W = 11;
    const buf = new PixelBuffer(W, H + 1);
    const g = ['#2f5e2e', '#3f7a38', '#58a048'].map(C);
    const cx = 5;
    for (let y = 1; y <= H; y++) { buf.set(cx - 1, y, g[0]); buf.set(cx, y, g[1]); buf.set(cx + 1, y, g[2]); }
    buf.set(cx, 0, g[1]);
    const arms = rng.int(1, 2);
    for (let a = 0; a < arms; a++) {
      const left = a === 0 ? rng.chance(0.5) : true;
      const ay = rng.int(Math.floor(H * 0.4), Math.floor(H * 0.65)), up = rng.int(3, 6);
      const x = left ? cx - 3 : cx + 3;
      buf.hline(Math.min(x, cx), Math.max(x, cx), ay, g[1]);
      buf.vline(x, ay - up, ay, left ? g[0] : g[2]);
    }
    buf.outline((n) => Color.darkenInt(n, 0.4));
    return buf.toCanvas();
  }

  function barrel() {
    return NT.Sprite.fromTemplate(`
      ...pRp...
      ..gGgGg..
      .gGgGgGg.
      gGgGgGgGg
      gGgGgGgGg
      gGgGgGgGg
      .gGgGgGg.
      ..ggggg..
    `, { g: '#3f7a38', G: '#6fb050', p: '#f4a0c0', R: '#e05a8a' }, { outline: '#1e3a1c' });
  }

  function pear() {
    return NT.Sprite.fromTemplate(`
      ....gGg.......
      ...gGZGg..gGg.
      ...gGGGg.gGZGg
      .gGg.gGg.gGGGg
      gGZGg.gGgGGGg.
      gGGGg..gGGGg..
      .gGg....gGg...
      ..ggg..ggg....
    `, { g: '#4a7a3a', G: '#7aa850', Z: '#e0d070' }, { outline: '#22381c' });
  }

  function bush() {
    const buf = new PixelBuffer(18, 12);
    const c = C('#8a6a48'), d = C('#6a4e34');
    for (const [x0, y0, x1, y1] of [[9, 11, 3, 2], [9, 11, 9, 0], [9, 11, 15, 3], [6, 7, 1, 5], [12, 6, 17, 5], [9, 5, 6, 1]]) buf.line(x0, y0, x1, y1, c);
    buf.line(8, 11, 4, 4, d);
    buf.line(10, 11, 13, 5, d);
    return buf.toCanvas();
  }

  /** A dead tree: a bleached, twisted trunk and a few bare branches, leaning with the wind. */
  function deadTree(seed) {
    const rng = new Utils.Random(700 + seed);
    const W = 44, H = rng.int(40, 54);
    const buf = new PixelBuffer(W, H);
    const wood = ['#5a4636', '#7a6450', '#a08a70', '#c8b698'].map(C);
    const lean = rng.pick([-1, 1]) * rng.range(0.12, 0.3);
    // the trunk: thick at the foot, thinning as it climbs and leans
    const top = rng.int(8, 14);
    const tx = (y) => 20 + (H - 1 - y) * lean + Math.sin(y * 0.22 + seed) * 1.6;
    for (let y = H - 1; y >= top; y--) {
      const t = (H - 1 - y) / (H - 1 - top);
      const w = Math.max(2, Math.round(5 - t * 3));
      const x = Math.round(tx(y) - w / 2);
      for (let k = 0; k < w; k++) buf.set(x + k, y, k === 0 ? wood[0] : k === w - 1 ? wood[3] : (y + k) % 5 === 0 ? wood[1] : wood[2]);
    }
    // roots gripping the sand
    buf.line(Math.round(tx(H - 1)) - 3, H - 1, Math.round(tx(H - 1)) - 7, H - 1, wood[1]);
    buf.line(Math.round(tx(H - 1)) + 2, H - 1, Math.round(tx(H - 1)) + 6, H - 1, wood[2]);
    // branches: each a crooked arm with a twig or two
    const n = rng.int(3, 4);
    for (let i = 0; i < n; i++) {
      const y0 = Math.round(top + 2 + ((H - top - 14) * i) / n + rng.int(0, 3));
      const dir = i % 2 ? 1 : -1;
      const len = rng.int(8, 15), rise = rng.int(5, 11);
      const x0 = Math.round(tx(y0)), x1 = x0 + dir * len, y1 = y0 - rise;
      const mx = x0 + dir * Math.round(len * 0.55), my = y0 - Math.round(rise * 0.25);
      buf.line(x0, y0, mx, my, wood[1]);
      buf.line(x0, y0 + 1, mx, my + 1, wood[0]);
      buf.line(mx, my, x1, y1, dir > 0 ? wood[3] : wood[2]);
      buf.line(mx, my, mx + dir * 2, my - rng.int(4, 7), wood[2]);
      if (rng.chance(0.6)) buf.line(x1, y1, x1 + dir * rng.int(1, 3), y1 - rng.int(2, 4), wood[2]);
    }
    // the broken-off crown
    buf.line(Math.round(tx(top)), top, Math.round(tx(top)) + (lean > 0 ? 2 : -2), top - rng.int(3, 6), wood[2]);
    buf.outline((c) => Color.darkenInt(c, 0.45));
    return buf.toCanvas();
  }

  /** A tuft of dry grass. */
  function tuft(seed) {
    const rng = new Utils.Random(900 + seed);
    const buf = new PixelBuffer(11, 8);
    const g = ['#8a7a3e', '#b09a4e', '#d0bc6a'].map(C);
    const blades = rng.int(4, 6);
    for (let i = 0; i < blades; i++) {
      const x0 = 3 + rng.int(0, 4), x1 = x0 + rng.int(-4, 4), h = rng.int(3, 7);
      buf.line(x0, 7, x1, 7 - h, g[i % 3]);
    }
    return buf.toCanvas();
  }

  // --- rocks ----------------------------------------------------------------------------------

  function rock(seed) {
    const rng = new Utils.Random(300 + seed);
    const w = rng.int(10, 22), h = rng.int(6, 11);
    const buf = new PixelBuffer(w + 2, h + 2);
    const r = ['#7a5a48', '#9a735a', '#b88e6e', '#d4ae88'].map(C);
    buf.ellipse(w / 2 + 1, h * 0.65 + 1, w / 2, h * 0.65, r[1]);
    for (let y = 0; y < h + 2; y++) {
      for (let x = 0; x < w + 2; x++) {
        if (!buf.get(x, y)) continue;
        const lx = x / (w + 2), ly = y / (h + 2);
        if (lx > 0.45 && ly < 0.5) buf.set(x, y, r[3]);
        else if (lx > 0.3 && ly < 0.7) buf.set(x, y, r[2]);
        else if (ly > 0.75 || lx < 0.2) buf.set(x, y, r[0]);
      }
    }
    buf.outline((n) => Color.darkenInt(n, 0.45));
    return buf.toCanvas();
  }

  /** A big weathered boulder: banded red rock, cracked, lit from the upper right, its foot in shadow. */
  function boulder(seed) {
    const rng = new Utils.Random(500 + seed);
    const w = rng.int(34, 58), h = rng.int(22, 38);
    const buf = new PixelBuffer(w + 2, h + 2);
    const r = ['#6a3a30', '#8a4a38', '#a85e40', '#c47a50', '#e09a68', '#f0b888'].map(C);
    // a lumpy outline: a few overlapping blobs sat on the ground
    const blobs = rng.int(3, 4);
    for (let i = 0; i < blobs; i++) {
      const bw = rng.range(w * 0.3, w * 0.5), bh = rng.range(h * 0.5, h * 0.95);
      const cx = 1 + bw + rng.range(0, Math.max(0, w - bw * 2));
      buf.ellipse(cx, h + 1 - bh * 0.5, bw, bh * 0.56, r[2]);
    }
    buf.rect(3, h - 3, w - 4, 4, r[2]);
    for (let y = 0; y < h + 2; y++) {
      // the top edge of each column, to light it
      for (let x = 0; x < w + 2; x++) {
        if (!buf.get(x, y)) continue;
        let above = 0;
        while (above < 6 && buf.get(x, y - above - 1)) above++;
        const lx = x / (w + 2), ly = y / (h + 2);
        let k = 2;
        if (above < 2) k = 4;
        else if (above < 4 && lx > 0.4) k = 3;
        if (lx > 0.62 && ly < 0.6 && above < 6) k = Math.min(5, k + 1);
        if (lx < 0.22 || ly > 0.84) k = Math.max(0, k - 1);
        if (ly > 0.93) k = 0;
        // strata: bands of darker and paler rock running across it
        const band = (y + Math.round(Math.sin(x * 0.13 + seed) * 1.5)) % 9;
        if (band === 4) k = Math.max(0, k - 1);
        if (band === 7 && k < 5 && lx > 0.3) k++;
        if (PixelBuffer.bayer(x, y) < 0.18 && k > 0 && ly > 0.5) k--;
        buf.set(x, y, r[k]);
      }
    }
    // a crack or two
    for (let i = 0; i < 2; i++) {
      let x = rng.int(6, w - 6), y = rng.int(4, 9);
      for (let k = 0; k < rng.int(7, 13); k++) {
        if (buf.get(x, y)) buf.set(x, y, r[0]);
        y++;
        x += rng.pick([-1, 0, 0, 1]);
      }
    }
    buf.outline((n) => Color.darkenInt(n, 0.45));
    return buf.toCanvas();
  }

  /** A scatter of pebbles (one small sprite). */
  function pebbles(seed) {
    const rng = new Utils.Random(1100 + seed);
    const buf = new PixelBuffer(16, 5);
    const r = ['#7a5a48', '#9a735a', '#d4ae88'].map(C);
    for (let i = 0; i < rng.int(3, 5); i++) {
      const x = rng.int(0, 13), y = rng.int(1, 3), w = rng.int(1, 3);
      buf.rect(x, y, w, 1, r[2]);
      buf.rect(x, y + 1, w, 1, r[rng.int(0, 1)]);
    }
    return buf.toCanvas();
  }

  // --- what's left of things -------------------------------------------------------------------

  function skull() {
    return NT.Sprite.fromTemplate(`
      W...........W
      WW.........WW
      .WWWWWWWWWWW.
      ..WWkWWWkWW..
      ..WWWWWWWWW..
      ...WWWWWWW...
      ....WkWkW....
      .....WWW.....
    `, { W: '#efe6d0', k: '#5a4a40' }, { outline: '#8a7a68' });
  }

  /** The ribcage of something big, half buried: a spine along the sand and ribs arching up out of it. */
  function ribs() {
    const buf = new PixelBuffer(46, 22);
    const bone = ['#b8a88e', '#dcd0b6', '#f4ecd8'].map(C);
    // the spine
    for (let x = 3; x < 43; x++) {
      const y = 19 - Math.round(Math.sin((x - 3) / 40 * Math.PI) * 2);
      buf.set(x, y, bone[1]);
      buf.set(x, y + 1, bone[0]);
      if (x % 4 === 0) buf.set(x, y - 1, bone[2]);
    }
    // the ribs: tall in the middle, short at the ends, each curling over toward the right
    for (let i = 0; i < 7; i++) {
      const x0 = 7 + i * 5, t = 1 - Math.abs(i - 3) / 3.6;
      const hgt = Math.round(7 + t * 11);
      const y0 = 18 - Math.round(Math.sin((x0 - 3) / 40 * Math.PI) * 2);
      for (let k = 0; k <= hgt; k++) {
        const u = k / hgt;
        const x = x0 + Math.round(Math.sin(u * 1.9) * 4), y = y0 - k;
        buf.set(x, y, u > 0.8 ? bone[2] : bone[1]);
        buf.set(x - 1, y, bone[0]);
      }
    }
    buf.outline((n) => Color.darkenInt(n, 0.4));
    return buf.toCanvas();
  }

  /** A few loose bones in the sand. */
  function bones(seed) {
    const rng = new Utils.Random(1300 + seed);
    const buf = new PixelBuffer(20, 8);
    const bone = ['#b8a88e', '#efe6d0'].map(C);
    for (let i = 0; i < rng.int(2, 3); i++) {
      const x0 = rng.int(1, 9), y0 = rng.int(2, 6), len = rng.int(5, 9), dy = rng.int(-2, 2);
      buf.line(x0, y0, x0 + len, y0 + dy, bone[1]);
      buf.set(x0 - 1, y0 - 1, bone[1]);
      buf.set(x0 - 1, y0 + 1, bone[1]);
      buf.set(x0 + len + 1, y0 + dy - 1, bone[1]);
      buf.set(x0 + len + 1, y0 + dy + 1, bone[1]);
      buf.set(x0 + 2, y0 + 1, bone[0]);
    }
    buf.outline((n) => Color.darkenInt(n, 0.4));
    return buf.toCanvas();
  }

  // --- older things (whoever was out here before) -----------------------------------------------

  const STONE = ['#7a5a40', '#9c7650', '#bc9468', '#d8b484', '#ecd0a4'].map(C);

  /** A broken column, still standing: fluted, its top snapped off at a slant. */
  function pillar(seed) {
    const rng = new Utils.Random(1500 + seed);
    const h = rng.int(20, 34), w = 10;
    const buf = new PixelBuffer(w + 6, h + 4);
    // the base block
    buf.rect(0, h, w + 6, 4, STONE[1]);
    buf.hline(0, w + 5, h, STONE[3]);
    // the shaft: fluted, lit from the right
    const snap = rng.int(2, 6);
    for (let y = 0; y < h; y++) {
      for (let x = 3; x < 3 + w; x++) {
        const cut = y < snap && x - 3 < ((snap - y) * w) / snap; // the slanted break
        if (cut) continue;
        const u = (x - 3) / w;
        let k = u < 0.2 ? 1 : u < 0.6 ? 2 : 3;
        if ((x - 3) % 3 === 1) k = Math.max(0, k - 1); // the flutes
        buf.set(x, y, STONE[k]);
      }
    }
    buf.line(3, snap, 3 + w - 1, 0, STONE[4]);
    buf.outline((n) => Color.darkenInt(n, 0.45));
    return buf.toCanvas();
  }

  /** A column lying where it fell, in drums. */
  function fallenColumn(seed) {
    const rng = new Utils.Random(1600 + seed);
    const n = rng.int(2, 3);
    const buf = new PixelBuffer(n * 13 + 4, 11);
    for (let i = 0; i < n; i++) {
      const x0 = i * 13 + rng.int(0, 2), y0 = 2 + rng.int(0, 1);
      for (let x = x0; x < x0 + 11; x++) {
        for (let y = y0; y < y0 + 8; y++) {
          let k = y === y0 ? 4 : y === y0 + 1 ? 3 : y > y0 + 5 ? 1 : 2;
          if ((y - y0) % 3 === 2 && y < y0 + 6) k = Math.max(0, k - 1);
          buf.set(x, y, STONE[k]);
        }
      }
      buf.vline(x0 + 10, y0, y0 + 7, STONE[0]);
    }
    buf.outline((c) => Color.darkenInt(c, 0.45));
    return buf.toCanvas();
  }

  /** A stone head, half buried, staring off at nothing: a nose, a brow, a crack across it. */
  function statue() {
    const buf = new PixelBuffer(30, 24);
    buf.ellipse(14, 13, 11, 10, STONE[2]);
    buf.ellipse(17, 10, 7, 6, STONE[3]);
    buf.rect(3, 18, 24, 6, STONE[1]);
    // the face, turned right: a heavy brow, a long nose, a closed eye, lips
    buf.hline(16, 25, 8, STONE[0]);
    buf.poly([[23, 9], [27, 15], [23, 15]], STONE[3]);
    buf.line(24, 10, 26, 14, STONE[4]);
    buf.hline(19, 22, 11, STONE[0]);
    buf.hline(20, 24, 17, STONE[0]);
    buf.set(23, 18, STONE[1]);
    // a headdress band, and the crack
    buf.hline(5, 22, 5, STONE[4]);
    buf.hline(4, 21, 6, STONE[1]);
    buf.line(8, 6, 12, 14, STONE[0]);
    buf.line(12, 14, 10, 19, STONE[0]);
    buf.outline((c) => Color.darkenInt(c, 0.45));
    return buf.toCanvas();
  }

  /** An obelisk, worn, with marks cut down its face. */
  function obelisk(seed) {
    const rng = new Utils.Random(1700 + seed);
    const h = rng.int(36, 48);
    const buf = new PixelBuffer(12, h + 3);
    for (let y = 3; y < h + 3; y++) {
      const t = (y - 3) / h, half = 2 + t * 3;
      for (let x = Math.round(6 - half); x <= Math.round(6 + half); x++) buf.set(x, y, x > 6 ? STONE[3] : x === Math.round(6 - half) ? STONE[1] : STONE[2]);
    }
    buf.poly([[6, 0], [9, 4], [3, 4]], STONE[4]);
    buf.set(5, 2, STONE[2]);
    for (let y = 9; y < h - 2; y += 4) {
      buf.set(7, y, STONE[0]);
      buf.set(8, y + 1, STONE[0]);
      if (rng.chance(0.5)) buf.set(7, y + 2, STONE[0]);
    }
    buf.outline((c) => Color.darkenInt(c, 0.45));
    return buf.toCanvas();
  }

  /** A wagon wheel half sunk in the sand (somebody did come out here, once). */
  function wheel() {
    const buf = new PixelBuffer(22, 13);
    const wood = ['#5a4030', '#7a5a40', '#9c7a58'].map(C);
    for (let a = 0; a < 64; a++) {
      const ang = Math.PI + (a / 64) * Math.PI;
      buf.set(Math.round(11 + Math.cos(ang) * 10), Math.round(12 + Math.sin(ang) * 10), wood[a % 2 ? 1 : 2]);
      buf.set(Math.round(11 + Math.cos(ang) * 9), Math.round(12 + Math.sin(ang) * 9), wood[0]);
    }
    for (const ang of [Math.PI * 1.15, Math.PI * 1.4, Math.PI * 1.65, Math.PI * 1.88]) buf.line(11, 12, Math.round(11 + Math.cos(ang) * 9), Math.round(12 + Math.sin(ang) * 9), wood[1]);
    buf.rect(9, 10, 4, 3, wood[0]);
    return buf.toCanvas();
  }

  /** An ocotillo: a fan of long thin wands, red flowers at their tips. */
  function ocotillo(seed) {
    const rng = new Utils.Random(1800 + seed);
    const buf = new PixelBuffer(26, 40);
    const stem = ['#4a3a24', '#6a5a34', '#7a7a3a'].map(C);
    const n = rng.int(6, 9);
    for (let i = 0; i < n; i++) {
      const ang = -Math.PI / 2 + (i / (n - 1) - 0.5) * 1.1 + rng.range(-0.08, 0.08);
      const len = rng.int(24, 37);
      let x = 13, y = 39;
      for (let k = 0; k < len; k++) {
        const bend = Math.sin(k * 0.12 + i) * 0.4;
        x += Math.cos(ang) + bend * 0.1;
        y += Math.sin(ang);
        buf.set(Math.round(x), Math.round(y), stem[k % 5 === 0 ? 2 : k % 2]);
      }
      buf.set(Math.round(x), Math.round(y) - 1, C('#e2483c'));
      buf.set(Math.round(x), Math.round(y), C('#ff7a4a'));
    }
    return buf.toCanvas();
  }

  // --- far things, added -----------------------------------------------------------------------

  /** A TILE-wide row of rock spires, balanced rocks and a natural arch (between the buttes and the dunes). */
  function spires({ top, bottom, seed }) {
    const h = bottom - top;
    const buf = new PixelBuffer(TILE, h);
    const rng = new Utils.Random(seed);
    const col = ['#a2604e', '#b8735a', '#cc8a6a', '#dea47e', '#ecbe96'].map(C);
    const shade = (x, y, x0, w) => {
      const u = (x - x0) / Math.max(1, w);
      let k = u < 0.25 ? 1 : u < 0.6 ? 2 : 3;
      if (y % 7 === 3) k = Math.max(0, k - 1); // bands of rock
      return col[k];
    };
    let x = rng.int(20, 80);
    let arched = false;
    while (x < TILE - 80) {
      const kind = !arched && rng.chance(0.35) ? 'arch' : rng.pick(['spire', 'spire', 'hoodoo', 'balance']);
      if (kind === 'arch') {
        arched = true;
        // two legs and a span between them
        const w = rng.int(56, 80), legH = rng.int(40, 58), leg = rng.int(10, 14), span = 9;
        for (const lx of [x, x + w - leg]) {
          for (let yy = h - legH; yy < h; yy++) for (let xx = lx; xx < lx + leg; xx++) buf.set(xx, yy, shade(xx, yy, lx, leg));
        }
        for (let xx = x; xx < x + w; xx++) {
          const t = (xx - x) / w, arc = Math.sin(t * Math.PI) * 10;
          const y0 = h - legH - Math.round(arc) - 2;
          for (let yy = y0; yy < y0 + span; yy++) buf.set(xx, yy, yy === y0 ? col[4] : shade(xx, yy, x, w));
        }
        x += w + rng.int(60, 160);
        continue;
      }
      const w = kind === 'spire' ? rng.int(8, 14) : rng.int(10, 16);
      const hh = kind === 'spire' ? rng.int(44, 82) : rng.int(30, 54);
      for (let yy = h - hh; yy < h; yy++) {
        const t = (yy - (h - hh)) / hh;
        const half = kind === 'spire' ? (w / 2) * (0.45 + t * 0.55) : (w / 2) * (0.7 + 0.3 * Math.sin(t * 9));
        for (let xx = Math.round(x + w / 2 - half); xx <= Math.round(x + w / 2 + half); xx++) buf.set(xx, yy, shade(xx, yy, x, w));
      }
      if (kind === 'hoodoo' || kind === 'balance') {
        // a cap stone on top, wider than what holds it up
        const cw = kind === 'balance' ? w + 10 : w + 6, ch = kind === 'balance' ? 9 : 6;
        const cx = x + w / 2 - cw / 2 + (kind === 'balance' ? rng.int(-3, 3) : 0);
        buf.ellipse(cx + cw / 2, h - hh - ch / 2, cw / 2, ch / 2, col[3]);
        buf.hline(Math.round(cx + 2), Math.round(cx + cw - 3), h - hh - ch + 1, col[4]);
      }
      x += w + rng.int(30, 140);
    }
    buf.outline((c) => Color.darkenInt(c, 0.3));
    return buf.toCanvas();
  }

  /** A TILE-wide strip with pyramids standing on the far horizon: pale, worn, one face in the sun. */
  function pyramids({ h, seed }) {
    const buf = new PixelBuffer(TILE, h);
    const rng = new Utils.Random(seed);
    const lit = C('#e8cfaa'), dark = C('#c6a88c'), edge = C('#f4e2c4');
    let x = rng.int(140, 360);
    while (x < TILE - 160) {
      const n = rng.int(1, 3);
      for (let i = 0; i < n; i++) {
        const size = rng.int(16, 30) - i * 5, px = x + i * (size + rng.int(6, 16));
        for (let yy = 0; yy < size; yy++) {
          const y = h - 1 - yy;
          buf.hline(px - (size - yy), px - 1, y, dark);
          buf.hline(px, px + (size - yy), y, lit);
          buf.set(px, y, edge);
        }
      }
      x += rng.int(520, 900);
    }
    return buf.toCanvas();
  }

  // --- moving things ---------------------------------------------------------------------------

  function tumbleweed(frame) {
    const buf = new PixelBuffer(15, 15);
    const rng = new Utils.Random(55);
    const cols = [C('#9a7a4a'), C('#7a5e38'), C('#b8945a')];
    const rot = frame * (Math.PI / 8);
    for (let i = 0; i < 26; i++) {
      const a1 = rng.range(0, TAU) + rot, a2 = a1 + rng.range(1, 2.6);
      const r1 = rng.range(2, 7), r2 = rng.range(3, 7);
      buf.line(7 + Math.cos(a1) * r1, 7 + Math.sin(a1) * r1, 7 + Math.cos(a2) * r2, 7 + Math.sin(a2) * r2, cols[i % 3]);
    }
    return buf.toCanvas();
  }

  function oasis() {
    const buf = new PixelBuffer(46, 30);
    buf.ellipse(23, 25, 20, 4, C('#5ab0d8'));
    buf.ellipse(23, 24, 15, 2.5, C('#8fd4f0'));
    const trunk = C('#8a6a3a');
    buf.line(14, 24, 16, 8, trunk);
    buf.line(15, 24, 17, 8, trunk);
    buf.line(30, 24, 29, 12, trunk);
    const leaf = C('#3f8a38');
    for (const [x, y] of [[16, 8], [29, 12]]) {
      buf.line(x, y, x - 8, y + 3, leaf);
      buf.line(x, y, x + 8, y + 2, leaf);
      buf.line(x, y, x - 4, y - 4, leaf);
      buf.line(x, y, x + 5, y - 4, leaf);
      buf.line(x, y, x, y - 5, leaf);
    }
    return buf.toCanvas();
  }

  // --- marks -----------------------------------------------------------------------------------

  /**
   * Where the red blast set you down: sand burnt black and fused to dark glass in the middle,
   * scorched in a ragged ring round it, a few red-hot cracks still showing.
   */
  function scorch() {
    const w = 64, h = 14;
    const buf = new PixelBuffer(w, h);
    const burnt = ['#2a1a16', '#4a2a1e', '#7a4a2e', '#a8703e'].map(C);
    const rng = new Utils.Random(42);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = (x + 0.5 - w / 2) / (w / 2), dy = (y + 0.5 - h / 2) / (h / 2);
        const d = Math.hypot(dx, dy) + (Utils.hash2(x, y) - 0.5) * 0.22;
        const b = PixelBuffer.bayer(x, y);
        if (d < 0.38) buf.set(x, y, burnt[0]);
        else if (d < 0.62) buf.set(x, y, b < (0.62 - d) / 0.24 ? burnt[0] : burnt[1]);
        else if (d < 0.84) buf.set(x, y, b < (0.84 - d) / 0.22 ? burnt[1] : burnt[2]);
        else if (d < 1 && b < (1 - d) / 0.16) buf.set(x, y, burnt[3]);
      }
    }
    // glassy glints, and cracks that haven't cooled
    for (let i = 0; i < 6; i++) buf.set(rng.int(22, 42), rng.int(4, 9), C('#6a5a6e'));
    for (let i = 0; i < 3; i++) {
      let x = rng.int(24, 40), y = rng.int(5, 8);
      for (let k = 0; k < rng.int(4, 7); k++) {
        buf.set(x, y, C(k % 2 ? '#ff5a3a' : '#c8281e'));
        x += rng.pick([-1, 1, 1]);
        y += rng.pick([-1, 0, 0, 1]);
      }
    }
    return buf.toCanvas();
  }

  // --- cache -----------------------------------------------------------------------------------

  const cache = new Map();
  /** Wrap a painter so the same arguments give the same canvas back. */
  const kept = (name, make) => (...args) => {
    const key = name + '|' + args.join(',');
    let c = cache.get(key);
    if (!c) cache.set(key, (c = make(...args)));
    return c;
  };

  NT.DesertArt = {
    TILE, SAND,
    sky: kept('sky', sky),
    sun: kept('sun', sun),
    mesas, dunes, spires, pyramids, // (each caller keeps its own layers)
    pillar: kept('pillar', pillar),
    fallenColumn: kept('fallenColumn', fallenColumn),
    statue: kept('statue', statue),
    obelisk: kept('obelisk', obelisk),
    wheel: kept('wheel', wheel),
    ocotillo: kept('ocotillo', ocotillo),
    saguaro: kept('saguaro', saguaro),
    smallSaguaro: kept('smallSaguaro', smallSaguaro),
    barrel: kept('barrel', barrel),
    pear: kept('pear', pear),
    bush: kept('bush', bush),
    deadTree: kept('deadTree', deadTree),
    tuft: kept('tuft', tuft),
    rock: kept('rock', rock),
    boulder: kept('boulder', boulder),
    pebbles: kept('pebbles', pebbles),
    skull: kept('skull', skull),
    ribs: kept('ribs', ribs),
    bones: kept('bones', bones),
    tumbleweed: kept('tumbleweed', tumbleweed),
    oasis: kept('oasis', oasis),
    scorch: kept('scorch', scorch),
  };
})(window.NT);
