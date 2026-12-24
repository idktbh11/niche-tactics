/*
 * The pictures koa's explanation of blackrifts cuts to: storybook panels,
 * one per thing he says, hard cuts between them.
 *
 *   0 blackrifts          a tear in the night sky over the hills
 *   1 between dimensions  one rift, four worlds hanging off it
 *   2 monsters            things pouring out over a village; a house on fire
 *   3 each one worse      stage 1, 2 and 3, bigger every time
 *   4 stage one           a little rift over a flattened village
 *   5 badly injured       you, out cold in the rubble, your armor in pieces
 *   6 close them all      you on a hill, rifts all over the sky, one closing
 *
 * Each panel is a still (painted once, cached) plus a glow layer that pulses
 * (rift edges, fire) and a few sparks; you are drawn into 5 and 6 from your
 * own sprite. render(ctx, index, time, rig).
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer } = NT;
  const C = (h) => Color.toInt(h);
  const bayer = PixelBuffer.bayer;
  const P = { x: 16, y: 8, w: 608, h: 258 };
  const CAPTIONS = ['blackrifts', 'between dimensions', 'monsters', 'each one worse', 'stage one', 'badly injured', 'close them all'];
  const RIFT = { void: C('#07040c'), deep: C('#1c0b2e'), speck: C('#7a4ab0'), rim: C('#9a4cff'), hot: C('#f0a0ff'), halo: C('#5a1a9a') };

  // --- painting helpers ----------------------------------------------------------------------------

  function sky(b, cols, h = P.h) {
    b.gradientV(0, 0, P.w, h, cols.map(C));
  }

  function stars(b, n, seed, maxY) {
    const r = new NT.Utils.Random(seed);
    for (let i = 0; i < n; i++) {
      const x = r.int(0, P.w - 1), y = r.int(0, maxY);
      b.set(x, y, C(r.chance(0.2) ? '#ffffff' : '#9aa0c8'));
      if (r.chance(0.08)) {
        b.set(x - 1, y, C('#5a6090'));
        b.set(x + 1, y, C('#5a6090'));
      }
    }
  }

  /** A ridge of hills from x0 to x1: the top edge wanders, everything under it is filled. */
  function hills(b, base, amp, color, seed, light) {
    const c = C(color), l = light ? C(light) : null;
    for (let x = 0; x < P.w; x++) {
      const y = Math.round(base - amp * (0.5 + 0.3 * Math.sin(x / 61 + seed) + 0.2 * Math.sin(x / 23 + seed * 2.3)));
      b.vline(x, y, P.h - 1, c);
      if (l) b.set(x, y, l);
    }
  }

  /**
   * A blackrift: a crooked, jagged tear (void black inside with specks of somewhere else),
   * its rim burning. The rim and its halo go on the glow buffer `g` so they can pulse.
   */
  function rift(b, g, cx, cy, h, w, seed) {
    const r = new NT.Utils.Random(seed);
    const top = Math.round(cy - h / 2);
    let jl = 0, jr = 0;
    const rows = [];
    for (let y = 0; y < h; y++) {
      const t = y / Math.max(1, h - 1);
      const half = Math.pow(Math.sin(Math.PI * t), 0.75) * (w / 2);
      jl = Math.max(-2, Math.min(2, jl + r.int(-1, 1)));
      jr = Math.max(-2, Math.min(2, jr + r.int(-1, 1)));
      const mid = cx + Math.sin(t * 3.1 + seed) * w * 0.18;
      rows.push([Math.round(mid - half + jl * (half > 3 ? 1 : 0)), Math.round(mid + half + jr * (half > 3 ? 1 : 0))]);
    }
    rows.forEach(([x0, x1], i) => {
      const y = top + i;
      // the halo, then the tear
      for (let x = x0 - 5; x <= x1 + 5; x++) {
        const d = x < x0 ? x0 - x : x > x1 ? x - x1 : 0;
        if (d > 0 && bayer(x, y) < 0.55 - d * 0.1) g.set(x, y, RIFT.halo);
      }
      if (x1 < x0) return;
      b.hline(x0, x1, y, RIFT.void);
      if (x1 - x0 > 4) b.hline(x0 + 1, x1 - 1, y, RIFT.deep);
      for (let x = x0 + 2; x < x1 - 1; x++) if (bayer(x * 3, y * 5) < 0.04) b.set(x, y, RIFT.speck);
      g.set(x0, y, RIFT.hot);
      g.set(x1, y, RIFT.hot);
      g.set(x0 - 1, y, RIFT.rim);
      g.set(x1 + 1, y, RIFT.rim);
    });
    // the very ends spit sparks of rim
    g.set(Math.round(cx), top - 1, RIFT.hot);
    g.set(Math.round(cx), top + h, RIFT.hot);
  }

  function house(b, x, ground, w, h, wall, roof, ruined) {
    const wr = Color.ramp(wall, 1, 1, 0.1).map(C), rr = Color.ramp(roof, 1, 1, 0.1).map(C);
    if (ruined) {
      // broken walls, no roof, a beam sticking out
      for (let xx = 0; xx < w; xx++) {
        const top = ground - Math.round(h * (0.35 + 0.4 * Math.abs(Math.sin(xx * 0.7 + x))));
        b.vline(x + xx, top, ground - 1, xx < 2 ? wr[2] : wr[1]);
      }
      b.line(x + 2, ground - h * 0.5, x + w + 6, ground - h * 0.9, rr[0]);
      return;
    }
    b.rect(x, ground - h, w, h, wr[1]);
    b.vline(x, ground - h, ground - 1, wr[2]);
    b.poly([[x - 3, ground - h], [x + w / 2, ground - h - Math.round(w * 0.55)], [x + w + 3, ground - h]], rr[1]);
    b.line(x - 3, ground - h, x + w / 2, ground - h - Math.round(w * 0.55), rr[2]);
    b.rect(x + Math.round(w / 2) - 2, ground - 7, 4, 7, C('#2a1a12'));
    b.rect(x + 3, ground - h + 4, 4, 4, C('#ffd27a'));
  }

  /** Something from the other side: a dark lump with horns and glowing eyes. */
  function monster(b, x, y, s, flip) {
    const ink = C('#120a18'), edge = C('#3a1a4a'), eye = C('#ff3a6a');
    b.ellipse(x, y, 5 * s, 6 * s, ink);
    b.ellipse(x, y + 4 * s, 6 * s, 4 * s, ink);
    b.line(x - 3 * s, y - 4 * s, x - 5 * s, y - 9 * s, ink);
    b.line(x + 3 * s, y - 4 * s, x + 5 * s, y - 9 * s, ink);
    for (let k = -1; k <= 1; k++) b.line(x + k * 3 * s, y + 7 * s, x + k * 4 * s, y + 10 * s, ink);
    b.set(x - 4 * s, y - 2 * s, edge);
    const ex = flip ? -1 : 1;
    b.rect(x - 2 * s + ex, y - s, Math.max(1, s), Math.max(1, s), eye);
    b.rect(x + 2 * s + ex, y - s, Math.max(1, s), Math.max(1, s), eye);
  }

  /** A little world hanging in the dark: a disc with land on it and a shadowed side. */
  function world(b, cx, cy, r, sea, land, seed) {
    const sr = Color.ramp(sea, 2, 1, 0.1).map(C), lr = Color.ramp(land, 1, 1, 0.1).map(C);
    for (let y = -r; y <= r; y++) {
      for (let x = -r; x <= r; x++) {
        const d = Math.hypot(x + 0.5, y + 0.5);
        if (d > r) continue;
        const n = Math.sin(x * 0.5 + seed) + Math.sin(y * 0.6 - seed * 1.7) + Math.sin((x + y) * 0.3 + seed);
        let c = n > 0.9 ? lr[1] : sr[2];
        if (n > 1.8) c = lr[2];
        const shade = (x + y) / (r * 1.4);
        if (shade > 0.35) c = n > 0.9 ? lr[0] : sr[1];
        if (shade > 0.7) c = sr[0];
        if (d > r - 1) c = sr[0];
        b.set(cx + x, cy + y, c);
      }
    }
    b.set(cx - Math.round(r * 0.45), cy - Math.round(r * 0.5), C('#ffffff'));
  }

  function fire(b, g, x, y, w, h) {
    const cols = [C('#7a1a0a'), C('#d8461e'), C('#ff9a3a'), C('#ffe27a')];
    for (let xx = 0; xx < w; xx++) {
      const top = Math.round(h * (0.5 + 0.5 * Math.abs(Math.sin(xx * 0.9 + x))));
      for (let yy = 0; yy < top; yy++) {
        const k = yy / top;
        const c = cols[Math.min(3, Math.floor((1 - k) * 3.6))];
        b.set(x + xx, y - yy, c);
        if (k < 0.5 && bayer(x + xx, y - yy) < 0.5) g.set(x + xx, y - yy, C('#ff7a2a'));
      }
    }
  }

  function label(ctx, str, x, y, color, ink = '#1b1420') {
    NT.Fonts.small.draw(ctx, str, x, y, { color, align: 'center', outline: ink });
  }

  // --- the panels ----------------------------------------------------------------------------------

  const PAINTERS = [
    // 0: a tear in the night sky
    (b, g) => {
      sky(b, ['#0a0c1c', '#161a36', '#2a2448']);
      stars(b, 140, 3, 200);
      rift(b, g, 304, 104, 150, 54, 1.3);
      hills(b, 222, 26, '#151a2a', 0.4, '#262c44');
      hills(b, 238, 16, '#0d1018', 2.2);
    },
    // 1: one rift, worlds hanging off it on cracks of rift
    (b, g) => {
      sky(b, ['#08060e', '#120a1e', '#1a0e28']);
      stars(b, 90, 7, P.h);
      const cx = 304, cy = 128;
      const worlds = [[120, 64, 28, '#2a6ab0', '#4a9a4a', 1], [490, 60, 24, '#8a2a14', '#e4b43c', 2], [110, 200, 22, '#7ac8e8', '#e8f0ff', 3], [500, 196, 26, '#3a1a5a', '#b07cff', 4]];
      for (const [wx, wy] of worlds) {
        // a jagged crack from the rift to the world
        let x = cx, y = cy;
        const steps = 14;
        for (let k = 1; k <= steps; k++) {
          const t = k / steps;
          const nx = Math.round(cx + (wx - cx) * t + (k < steps ? Math.sin(k * 2.1 + wx) * 6 : 0));
          const ny = Math.round(cy + (wy - cy) * t + (k < steps ? Math.cos(k * 1.7 + wy) * 5 : 0));
          g.line(x, y, nx, ny, RIFT.rim);
          b.line(x, y + 1, nx, ny + 1, RIFT.void);
          x = nx;
          y = ny;
        }
      }
      for (const [wx, wy, r, sea, land, seed] of worlds) world(b, wx, wy, r, sea, land, seed);
      rift(b, g, cx, cy, 96, 38, 2.1);
    },
    // 2: monsters pouring out over a village
    (b, g) => {
      sky(b, ['#1a0a1e', '#3a1428', '#6a2a2a']);
      rift(b, g, 300, 62, 90, 70, 3.7);
      hills(b, 214, 10, '#1a1018', 1.1);
      const ground = 236;
      b.rect(0, ground, P.w, P.h - ground, C('#1a1216'));
      house(b, 90, ground, 44, 30, '#6a5a4a', '#7a2a1e', false);
      house(b, 170, ground, 36, 26, '#5a4a3e', '#5a3a2a', false);
      house(b, 420, ground, 46, 32, '#6a5a4a', '#7a2a1e', false);
      house(b, 500, ground, 40, 28, '#5a4a3e', '#5a3a2a', false);
      fire(b, g, 420, ground - 32, 46, 30);
      fire(b, g, 172, ground - 26, 20, 16);
      // ...and here they come
      const mons = [[300, 116, 2], [280, 150, 2], [326, 160, 3], [250, 196, 2], [356, 202, 2], [300, 214, 3], [218, 222, 2], [392, 224, 2], [340, 128, 1], [262, 126, 1]];
      mons.forEach(([mx, my, s], i) => monster(b, mx, my, s, i % 2));
      // smoke
      for (let k = 0; k < 220; k++) {
        const x = 410 + Math.round(Math.sin(k * 1.3) * 30 + k * 0.1), y = ground - 40 - Math.round(k * 0.5);
        if (y > 0) b.set(x, y, C(k % 3 ? '#2a1a22' : '#3a2a32'));
      }
    },
    // 3: stage 1, 2, 3
    (b, g) => {
      sky(b, ['#0a0812', '#140c22', '#1c1030']);
      stars(b, 60, 11, P.h);
      rift(b, g, 120, 120, 50, 18, 4.2);
      rift(b, g, 304, 112, 104, 40, 5.5);
      rift(b, g, 494, 104, 170, 74, 6.1);
      // the ground they hang over
      b.rect(0, 222, P.w, P.h - 222, C('#120e18'));
      b.hline(0, P.w - 1, 222, C('#2a2236'));
    },
    // 4: a little rift over what's left of a village
    (b, g) => {
      sky(b, ['#2a2a34', '#4a4048', '#6a5a52']);
      rift(b, g, 380, 70, 54, 22, 7.3);
      const ground = 230;
      hills(b, 210, 12, '#3a3236', 3.3);
      b.rect(0, ground, P.w, P.h - ground, C('#2e2628'));
      house(b, 120, ground, 44, 30, '#6a5a4a', '#7a2a1e', true);
      house(b, 230, ground, 36, 26, '#5a4a3e', '#5a3a2a', true);
      house(b, 420, ground, 46, 32, '#6a5a4a', '#7a2a1e', true);
      house(b, 500, ground, 34, 22, '#5a4a3e', '#5a3a2a', true);
      // dust in the air
      for (let y = 140; y < ground; y++) for (let x = 0; x < P.w; x++) if (bayer(x, y) < (y - 140) / 500) b.set(x, y, C('#5a4e4a'));
      for (let k = 0; k < 40; k++) b.rect(60 + ((k * 97) % 500), ground - 2 - (k % 3), 2 + (k % 3), 2, C('#4a3e3a'));
    },
    // 5: you, out cold in the rubble (you're drawn in on top), bits of your armor glowing
    (b, g) => {
      sky(b, ['#1a1418', '#2a2026', '#3a2c30']);
      const ground = 214;
      b.rect(0, ground, P.w, P.h - ground, C('#2a2224'));
      b.hline(0, P.w - 1, ground, C('#4a3a3a'));
      for (let k = 0; k < 26; k++) {
        const x = 120 + ((k * 131) % 380), w = 6 + (k % 4) * 4;
        b.rect(x, ground - 3 - (k % 3) * 2, w, 3 + (k % 3) * 2, C(k % 2 ? '#4a3e3a' : '#3a302e'));
      }
      // shards of armor, glowing a colour nobody can name
      for (const [sx, sy] of [[214, ground - 6], [372, ground - 4], [396, ground - 9], [250, ground - 3], [330, ground - 12]]) {
        b.poly([[sx, sy], [sx + 6, sy - 3], [sx + 9, sy + 2], [sx + 3, sy + 4]], C('#9ad8e0'));
        g.rect(sx + 2, sy - 1, 4, 3, C('#7cf0e0'));
      }
    },
    // 6: you on a hill under a sky full of rifts (you're drawn in), one of them sealing up
    (b, g) => {
      sky(b, ['#0c0a1a', '#1a1430', '#3a2a48']);
      stars(b, 80, 13, 160);
      rift(b, g, 380, 60, 60, 20, 8.1);
      rift(b, g, 470, 120, 80, 30, 9.4);
      rift(b, g, 560, 50, 50, 18, 10.2);
      rift(b, g, 300, 130, 40, 14, 11.7);
      // the one that's closing: a bright seam
      for (let y = 40; y < 100; y++) g.set(222 + Math.round(Math.sin(y * 0.3) * 1.5), y, C('#ffffff'));
      hills(b, 236, 30, '#1a1626', 5.1, '#2a2440');
      b.poly([[60, 240], [140, 196], [230, 240]], C('#141220'));
      b.line(60, 240, 140, 196, C('#2a2440'));
    },
  ];

  const cache = new Map();
  function panel(i) {
    let p = cache.get(i);
    if (!p) {
      const b = new PixelBuffer(P.w, P.h), g = new PixelBuffer(P.w, P.h);
      PAINTERS[i](b, g);
      p = { base: b.toCanvas(), glow: g.toCanvas() };
      cache.set(i, p);
    }
    return p;
  }

  /** You, drawn into a picture from your own sprite, `scale` times as big. */
  function hero(ctx, rig, anim, frameIndex, x, y, scale, facing) {
    if (!rig) return;
    const f = rig.frame(anim, frameIndex, facing);
    if (!f.canvas) return;
    ctx.drawImage(f.canvas, Math.round(x - f.ax * scale), Math.round(y - (f.ay + 1) * scale), f.canvas.width * scale, f.canvas.height * scale);
  }

  /** Draw panel i at `time` seconds into it (rig: the player's, for the panels you're in). */
  function render(ctx, i, time, rig) {
    const K = NT.UITheme.COLORS;
    const p = panel(i);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#05040a';
    ctx.fillRect(0, 0, NT.Config.width, NT.Config.height);
    ctx.drawImage(p.base, P.x, P.y);
    if (i === 5) hero(ctx, rig, 'lie', 0, P.x + 300, P.y + 216, 3, 1);
    if (i === 6) hero(ctx, rig, 'idle', 0, P.x + 140, P.y + 198, 2, 1);
    // the glow layer pulses
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.65 + Math.sin(time * 7) * 0.25 + (Math.floor(time * 20) % 7 === 0 ? 0.15 : 0);
    ctx.drawImage(p.glow, P.x, P.y);
    ctx.globalAlpha = 1;
    // sparks drifting off (rift purple; embers on the burning village)
    const ember = i === 2;
    for (let k = 0; k < 18; k++) {
      const seed = k * 37.7 + i * 11;
      const life = (time * (0.4 + (k % 5) * 0.1) + (seed % 1)) % 1;
      const sx = P.x + ((seed * 13) % P.w), sy = P.y + P.h * (1 - life) - (k % 3) * 20;
      if (sy < P.y + 2 || sy > P.y + P.h - 2) continue;
      ctx.fillStyle = ember ? (k % 2 ? '#ff9a3a' : '#ffe27a') : k % 2 ? '#c07cff' : '#f0a0ff';
      ctx.fillRect(Math.round(sx + Math.sin(time * 3 + k) * 3), Math.round(sy), 1, 1);
    }
    ctx.globalCompositeOperation = 'source-over';
    // the labels inside the pictures
    if (i === 3) {
      label(ctx, 'stage 1', P.x + 120, P.y + 168, '#e6d6ff');
      label(ctx, 'stage 2', P.x + 304, P.y + 186, '#e6d6ff');
      label(ctx, 'stage 3', P.x + 494, P.y + 214, '#ff8a9a');
    }
    if (i === 4) label(ctx, 'stage 1 (the small one)', P.x + 380, P.y + 104, '#e6d6ff');
    if (i === 5) label(ctx, '(you)', P.x + 300, P.y + 228, '#ffffff');
    if (i === 6) label(ctx, '(also you)', P.x + 140, P.y + 210, '#ffffff');
    // the frame and its caption tab
    ctx.strokeStyle = K.ink;
    ctx.lineWidth = 4;
    ctx.strokeRect(P.x - 2, P.y - 2, P.w + 4, P.h + 4);
    ctx.fillStyle = '#e8dcc0';
    ctx.fillRect(P.x - 1, P.y - 1, P.w + 2, 1);
    ctx.fillRect(P.x - 1, P.y + P.h, P.w + 2, 1);
    ctx.fillRect(P.x - 1, P.y, 1, P.h);
    ctx.fillRect(P.x + P.w, P.y, 1, P.h);
    const cap = CAPTIONS[i], cw = NT.Fonts.small.measure(cap) + 12;
    NT.UITheme.frame(ctx, P.x + 10, P.y + 8, cw, 15, '#e8dcc0', { outline: K.ink });
    NT.Fonts.small.draw(ctx, cap, P.x + 16, P.y + 12, { color: '#1b1420' });
    ctx.restore();
  }

  NT.Cutaways = { COUNT: PAINTERS.length, CAPTIONS, panel, render, P };
})(window.NT);
