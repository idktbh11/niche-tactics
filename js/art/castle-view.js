/*
 * The castle, all of it, and the kingdom at its feet, drawn in code: what there is to see from the top of the gate
 * (js/game/films/gate-film.js).
 *
 *   the castle  castle(S, half): the front of it's the castle at the end of the street (js/art/kingdom-views.js: the
 *               keep and its rose window, the towers either side, the wings, the great door) - and up behind that, all
 *               that you can't see from down there: the great hall's roof, tower behind tower with bridges from one to
 *               the next, and the great tower in the middle, its galleries, its spire, a gold leaf on the point of it.
 *               One drawing at two sizes, off the same numbers (in units: x from the middle, h up from the street): S
 *               pixels a unit - 1 for the view of it, 3 to go up it close to (the street's castle is about that size).
 *               half: how much of it either side of the middle, in units. Two sheets, so the back can move slower than
 *               the front: { w, h, X(x), Y(h), jobs (paint it, a part at a time), back(), front(), flags: [{ x, y, c,
 *               back }] (where one flies), falls: [{ x, y0, y1, w }] (where water's coming down) }
 *   the town    town(k): the rooftops between the gate and the castle, by the hundred, in three sheets (k: 0 far off,
 *               1, 2 right under you), the road winding up through them to the castle's steps; its chimneys (smoke), its
 *               lamps. road(y): where the road is, at row y
 *   the sky     sky(w, h, sun, reach): the light over it all, the sun at sun: [x, y] in it; clouds(w, h, seed, list,
 *               side): a bank of cloud, heaped up, lit from the sun's side
 *
 * Light comes from up on the right (as everywhere in the kingdom). Made once each and kept, till clear().
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer, Utils } = NT;
  const C = (h) => Color.toInt(h);
  const { clamp, hash2, TAU } = Utils;
  const bayer = PixelBuffer.bayer;
  const GA = () => NT.GateArt, K = () => NT.KingdomArt, FA = () => NT.ForestArt;
  const { mix, pointed, ribbon } = NT.CastleHall.tools;
  const { foliage, banner } = NT.CastleGrounds.tools;
  const ramp = (...a) => a.map(C);
  const cache = new Map();
  const kept = (key, fn) => {
    let v = cache.get(key);
    if (!v) cache.set(key, (v = fn()));
    return v;
  };

  // dark to light: in the sun, so the shade's cool and the light's warm
  const STONE = ramp('#34424e', '#52636c', '#778789', '#a1aba0', '#cac9b1', '#e9e0c3', '#f9f0d6', '#fffdf0');
  const COPPER = ramp('#0c2a30', '#144047', '#1f5a5a', '#2f796c', '#4b9a82', '#76bb99', '#a9dab3', '#dcf3d0');
  const GOLD = ramp('#5a390c', '#92651a', '#c8972d', '#eec552', '#fce78e', '#fffce2');
  const GLASS = ramp('#13262f', '#20424c', '#35666c', '#64989a', '#b0dcd0');
  const LIT = ramp('#7a3e10', '#c67c22', '#f6b94a', '#ffdf86', '#fff8d4');
  const WOOD = ramp('#1a0f0a', '#321d11', '#4c2e1a', '#6a4326', '#8c5e38');
  const GREEN = ramp('#0e2c20', '#18482c', '#27683a', '#419048', '#6cb556', '#a8d873');
  const PINK = ramp('#6e2c4e', '#a8487a', '#dc7aa6', '#f6a8c6', '#fdd2e2', '#fff2f6');
  const CLOTH = ramp('#06261a', '#0e402a', '#1a6040', '#2a8258', '#4aa878', '#84cea0');
  const WATER = ramp('#7ab8bc', '#a8dad4', '#d2f0e6', '#f8fffa');
  const AIR = C('#d6ecc0'); // (what's between you and it)

  /** Its colours, seen through k (0-1) of air. */
  const through = (k) => kept('ramps' + k, () => {
    const f = (r) => r.map((c) => mix(c, AIR, k));
    return { stone: f(STONE), copper: f(COPPER), gold: f(GOLD), glass: f(GLASS), lit: f(LIT).map((c, i) => mix(c, LIT[i], 0.5)), wood: f(WOOD), green: f(GREEN), pink: f(PINK), cloth: f(CLOTH), water: f(WATER) };
  });

  const shade = (r, L, x, y) => {
    const t = clamp(L, 0, 1) * (r.length - 1);
    let k = Math.floor(t);
    if (t - k > bayer(x, y)) k++;
    return r[Math.min(r.length - 1, k)];
  };
  const noise = (x, y, s) => FA().noise2(x, y, s);
  /** How lit something round is, u (0-1) of the way across it. */
  const round = (u) => GA().roundLit(clamp(u, 0, 1)) * 0.82 + 0.13;

  // =================================================================================================================
  // the castle
  // =================================================================================================================

  const TOP = 240, UNDER = 32; // (units: how far up its sheets go, and how far down under the street)

  /** One of its sheets to paint on, and where things go on it: S pixels a unit, k of air in front of it. */
  function sheet(S, half, k) {
    const b = new PixelBuffer(Math.ceil(half * 2 * S), Math.ceil((TOP + UNDER) * S));
    return { b, S, half, fine: S > 2, R: through(k), X: (x) => (x + half) * S, Y: (h) => Math.round((TOP - h) * S), flags: [], falls: [] };
  }

  /** Darken what's there (k: how much of it's left). */
  const dim = (b, x, y, k) => {
    const c = b.get(x, y);
    if (c) b.set(x, y, Color.darkenInt(c, k));
  };

  /** Dressed stone over a flat wall (px), lit L(x, y): in courses, each block a shade of its own. */
  function wall(P, x0, y0, x1, y1, L, seed, cut = null) {
    const { b, S, R, fine } = P, rowH = fine ? 8 : 3, bw = fine ? 17 : 6;
    for (let y = Math.round(y0); y < y1; y++) {
      const v = Math.round(y1) - 1 - y, c = Math.floor(v / rowH), inRow = v % rowH, off = hash2(c, seed) * bw;
      for (let x = Math.round(x0); x < x1; x++) {
        if (cut && cut(x, y)) continue;
        const a = x - x0 + off, n = Math.floor(a / bw);
        let l = L(x, y) + (hash2(n + c * 31, seed) - 0.5) * (fine ? 0.13 : 0.08) + (noise(x * 0.4 / S, y * 0.25 / S, seed) - 0.5) * 0.14;
        if (inRow === 0) l -= fine ? 0.17 : 0.07;
        else if (a - n * bw < 1) l -= fine ? 0.13 : 0.05;
        else if (fine && inRow === rowH - 1) l += 0.06;
        b.set(x, y, shade(R.stone, l, x, y));
      }
    }
  }

  /** Something round, with a ring of r (a ramp) about it: out px proud, tall px; dipping toward you, close to. */
  function ring(P, cx, w, y, out, tall, r, up = 0) {
    const n = Math.round(w) + out * 2, x0 = Math.round(cx - w / 2) - out, b = P.b;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n, dip = P.fine ? Math.round(Math.sqrt(1 - (u * 2 - 1) ** 2) * 1.8) : 0;
      for (let k = 0; k < tall; k++) b.set(x0 + i, y + dip + k, shade(r, round(u) + up + 0.18 - (k / tall) * 0.42, x0 + i, y + dip + k));
      if (i >= out && i < n - out) dim(b, x0 + i, y + dip + tall, 0.72);
    }
  }

  /** Battlements along the top of a wall: from x0 to x1 (px), standing on row y. */
  function battlements(P, x0, x1, y, lit = 0.62) {
    const { b, S, R, fine } = P, mw = Math.max(2, Math.round(3.2 * S)), gap = Math.max(2, Math.round(2.4 * S)), mh = Math.max(2, Math.round(3.4 * S));
    for (let x = Math.round(x0); x < x1; x++) {
      const u = (x - Math.round(x0)) % (mw + gap), on = u < mw;
      if (on) for (let k = 0; k < mh; k++) b.set(x, y - mh + k, shade(R.stone, (k === 0 || (fine && k === 1) ? 0.96 : lit) + (u >= mw - 1 ? 0.14 : u === 0 ? -0.2 : 0), x, y - mh + k));
      for (let k = 0; k < (fine ? 4 : 1); k++) b.set(x, y + k, shade(R.stone, [0.9, 0.74, 0.5, 0.3][k], x, y + k));
      if (fine) dim(b, x, y + 4, 0.7);
    }
  }

  /** A pointed window: its sill at h, w wide, t tall (units), a lamp on inside or not. */
  function lancet(P, x, h, w, t, on) {
    const { b, S, R, fine } = P, cx = Math.round(P.X(x)), y1 = P.Y(h), tall = Math.round(t * S);
    if (!fine) {
      const hw = Math.max(1, Math.round((w * S) / 2)), g = on ? R.lit : R.glass;
      for (let k = 0; k < tall; k++) for (let u = -hw + 1; u <= (hw > 1 ? hw - 1 : 0); u++) {
        if (k === 0 && hw > 1 && u !== 0) continue;
        b.set(cx + u, y1 - tall + k, g[on ? (k < tall * 0.4 ? 4 : 3) : u === 0 && k > 0 ? 1 : 2]);
      }
      const e = hw > 1 ? hw : 1;
      for (let k = 1; k < tall; k++) b.set(cx + e, y1 - tall + k, R.stone[6]);
      for (let u = -e; u <= e; u++) b.set(cx + u, y1, R.stone[6]);
      return;
    }
    const hw = (w * S) / 2, rise = hw * 1.45, out = 2.4;
    for (let y = y1 - tall - 4; y < y1; y++) for (let xx = Math.floor(cx - hw - 3); xx <= cx + hw + 3; xx++) {
      const u = xx - cx, v = y - (y1 - tall);
      if (Math.abs(u) > hw + out || v < pointed(u, hw + out, rise + out) - out) continue;
      if (Math.abs(u) > hw || v < pointed(u, hw, rise)) {
        b.set(xx, y, shade(R.stone, 0.86 + (u > 0 ? 0.1 : -0.18) - (v < 2 && u < 0 ? 0.08 : 0), xx, y));
        continue;
      }
      const bar = (hw > 3.4 && Math.abs(u) < 0.6 && v > rise * 0.7) || v % 7 === 5, side = u < -hw + 1.4 || v < pointed(u, hw, rise) + 1.4;
      b.set(xx, y, on ? (bar ? R.lit[1] : shade(R.lit, 0.62 + (1 - v / tall) * 0.36 - (side ? 0.2 : 0), xx, y)) : bar ? R.glass[0] : shade(R.glass, 0.22 + ((xx + y) % 17 < 4 ? 0.4 : 0) + (1 - v / tall) * 0.2 - (side ? 0.2 : 0), xx, y));
    }
    for (let u = -Math.round(hw) - 4; u <= hw + 4; u++) for (let k = 0; k < 3; k++) b.set(cx + u, y1 + k, shade(R.stone, [0.98, 0.7, 0.3][k], cx + u, y1 + k));
  }

  /** Green copper over (cx, y1), coming to a point rh px up (or a dome of it): in scales, gold round the eaves and on the point. */
  function roof(P, cx, y1, half, rh, o = {}) {
    const { b, S, R, fine } = P, dip = fine ? 4 : 1, y0 = Math.round(y1 - rh), rowS = fine ? 6 : 3, seed = Math.round(cx * 3 + rh);
    for (let y = y0; y <= y1 + dip; y++) {
      const t = (y - y0) / rh;
      const hw = o.dome ? half * Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, t)) ** 2)) : t <= 1 ? half * (0.84 * t + 0.16 * t ** 6) + 0.5 : half * Math.sqrt(Math.max(0, 1 - ((y - y1) / (dip + 0.5)) ** 2));
      for (let x = Math.ceil(cx - hw); x <= cx + hw; x++) {
        const u = clamp((x - cx) / (hw || 1), -1, 1), bow = Math.sqrt(1 - u * u);
        if (t > 1 && y - y1 > dip * bow) continue;
        const v = y - y0 - bow * dip * Math.min(1, t), row = Math.floor(v / rowS), inRow = v - row * rowS;
        let l = round((u + 1) / 2) * 0.92 + 0.04 + (noise((x * 0.5) / S, (y * 0.12) / S, seed) - 0.5) * 0.2;
        if (inRow < 1) l -= fine ? 0.2 : 0.12;
        else if (fine) {
          const a = (Math.asin(u) / Math.PI + 0.5) * hw * 2.2 + (row % 2) * 3.5, sc = a / 7 - Math.floor(a / 7);
          l += (hash2(Math.floor(a / 7) + 60, row + seed) - 0.5) * 0.14;
          if (inRow < 2.2 && Math.abs(sc - 0.5) > 0.33) l -= 0.16;
          else if (inRow > rowS - 1.6) l += 0.07;
        }
        const eave = y - y1 > dip * bow - (fine ? 2.4 : 1.1) || (t > 1 && !fine);
        b.set(x, y, eave ? shade(R.gold, round((u + 1) / 2) + 0.1, x, y) : shade(R.copper, l, x, y));
      }
    }
    // the point: a gold ball, a spike, and a leaf (or a flag) on it
    const px = Math.round(cx), nh = Math.round((o.spike || 3) * S);
    for (let k = 0; k < nh; k++) {
      b.set(px, y0 - k, R.gold[k > nh * 0.6 ? 4 : 3]);
      if (fine) b.set(px + 1, y0 - k, R.gold[1]);
    }
    if (fine) {
      b.ellipse(px + 0.5, y0 + 1, 3, 2.6, R.gold[3]);
      b.set(px + 1, y0 - 1, R.gold[5]);
      b.set(px + 1, y0, R.gold[4]);
    } else b.set(px, y0, R.gold[4]);
    if (o.leaf) GA().leaf(b, px, y0 - nh + 1, 0, -1, o.leaf * S, R.gold, 0.4);
    if (o.flag) P.flags.push({ x: px, y: y0 - nh, c: o.flag });
    return y0 - nh;
  }

  /** A little window up in a roof, its own little gable over it. */
  function dormer(P, cx, y1, k = 1) {
    const { b, R, fine } = P;
    cx = Math.round(cx);
    if (!fine) {
      for (let q = 0; q < 3; q++) for (let u = -q; u <= q; u++) b.set(cx + u, y1 - 5 + q, R.copper[u > 0 ? 5 : u < 0 ? 1 : 3]);
      for (let q = 0; q < 2; q++) for (let u = -1; u <= 1; u++) b.set(cx + u, y1 - 2 + q, u === 0 ? R.lit[3] : R.stone[u > 0 ? 6 : 4]);
      return;
    }
    const hw = Math.round(6 * k), tall = Math.round(19 * k);
    for (let v = 0; v < tall; v++) for (let u = -hw; u <= hw; u++) {
      const g = v - Math.abs(u) * 1.25;
      if (g < 0) continue;
      const pane = Math.abs(u) < hw * 0.5 && v > tall * 0.46 + pointed(u, hw * 0.5, hw * 0.7);
      b.set(cx + u, y1 - tall + v, g < 2.4 ? R.copper[u > 0 ? 6 : 2] : pane ? (u === 0 ? R.lit[1] : R.lit[v > tall * 0.75 ? 3 : 4]) : shade(R.stone, 0.72 + (u / hw) * 0.16, cx + u, y1 - tall + v));
    }
    GA().leaf(b, cx, y1 - tall + 1, 0, -1, Math.round(6 * k), R.gold, 0.42);
  }

  /** Stone corbels under something that sticks out: little arches in a row, from x0 to x1 (px), under row y. */
  function corbels(P, x0, w, y) {
    if (!P.fine) return;
    for (let i = 0; i < w; i++) {
      const q = i % 7;
      for (let k = 0; k < 6; k++) if (q < 2 || k < 2 - (Math.abs(q - 4) > 1.4 ? -1 : 0)) P.b.set(Math.round(x0) + i, y + k, shade(P.R.stone, round((i + 0.5) / w) * 0.86 - k * 0.05 + (q === 1 ? 0.1 : q === 0 ? -0.08 : 0), i, y + k));
      else if (k < 6) dim(P.b, Math.round(x0) + i, y + k, 0.66);
    }
  }

  /**
   * A round tower: x (its middle), w (across), base, top (where its stone stops: units); cone (how tall its roof is), or
   * dome; gallery (how tall the lit storey under the roof is); bands (gold round it, at these heights); wins ([h, w, t,
   * on]: windows up it), flag (its colour).
   */
  function tower(P, o) {
    const { b, S, R, fine } = P, cx = Math.round(P.X(o.x)), w = Math.max(5, Math.round(o.w * S)), x0 = Math.round(cx - w / 2), seed = Math.round(o.x * 7 + 1000);
    const y0 = P.Y(o.top), y1 = P.Y(o.base || 0), rowH = fine ? 8 : 3, bw = fine ? 15 : 6, soft = 5 * S;
    for (let y = y0; y < y1; y++) {
      const v = y1 - 1 - y, c = Math.floor(v / rowH), inRow = v % rowH, off = hash2(c, seed) * bw;
      for (let i = 0; i < w; i++) {
        const u = (i + 0.5) / w, a = (Math.asin(u * 2 - 1) / Math.PI + 0.5) * w * 1.4 + off, n = Math.floor(a / bw);
        let l = round(u) + (hash2(n + c * 31, seed) - 0.5) * (fine ? 0.11 : 0.07) + (noise(((x0 + i) * 0.4) / S, (y * 0.12) / S, seed) - 0.5) * 0.12;
        if (inRow === 0) l -= fine ? 0.15 : 0.06;
        else if (a - n * bw < 1) l -= fine ? 0.12 : 0.04;
        else if (fine && inRow === rowH - 1) l += 0.05;
        if (y - y0 < soft) l -= 0.3 * (1 - (y - y0) / soft);
        b.set(x0 + i, y, shade(R.stone, l, x0 + i, y));
      }
    }
    for (const h of o.bands || []) ring(P, cx, w, P.Y(h), 1, fine ? 4 : 1, R.gold, 0.06);
    for (const [h, ww, t, on, dx] of o.wins || []) lancet(P, o.x + (dx || 0), h, ww, t, on);
    // the storey under the roof, a little wider: windows all round it, lit
    const out = Math.max(1, Math.round(1.1 * S)), gh = Math.round((o.gallery || 5) * S), yg = y0 - gh, gw = w + out * 2;
    corbels(P, x0 - out, gw, y0);
    for (let y = yg; y < y0; y++) for (let i = 0; i < gw; i++) {
      const u = (i + 0.5) / gw, v = (y - yg) / gh;
      let l = round(u) + 0.06 - (v > 0.8 ? 0.14 : v < 0.16 ? 0.16 : 0);
      const a = (Math.asin(u * 2 - 1) / Math.PI + 0.5) * gw * 1.25, step = fine ? 10 : 3, q = a % step, squeeze = Math.sqrt(1 - (u * 2 - 1) ** 2) > 0.3;
      const hole = squeeze && (fine ? q > 2.6 && q < 7.4 && v > 0.22 + (Math.abs(q - 5) > 1.6 ? 0.12 : 0) && v < 0.8 : q >= 1 && q < 2.1 && v > 0.3 && v < 0.8);
      b.set(x0 - out + i, y, hole ? shade(R.lit, 0.34 + round(u) * 0.62, x0 - out + i, y) : shade(R.stone, l, x0 - out + i, y));
    }
    ring(P, cx, gw, yg, fine ? 1 : 0, fine ? 3 : 1, R.gold, 0.1);
    if (fine) ring(P, cx, gw, y0 - 3, 1, 3, R.stone, 0.12);
    const half = gw / 2 + (fine ? 4 : 1), rh = (o.dome || o.cone) * S;
    roof(P, cx, yg - 1, o.dome ? gw / 2 : half, rh, { dome: !!o.dome, flag: o.flag, leaf: o.leaf, spike: o.spike });
    if (fine && !o.dome && o.w > 9) dormer(P, cx + w * 0.1, yg - rh * 0.2, Math.min(1, o.w / 15));
    else if (!fine && !o.dome && o.w > 12) dormer(P, cx, yg - Math.round(rh * 0.22));
  }

  /** A bridge from one tower to the next: x0 to x1, its road at h (units); an arch under it, a rail along it. */
  function bridge(P, x0, x1, h) {
    const { b, S, R, fine } = P, a = Math.round(P.X(x0)), c = Math.round(P.X(x1)), y = P.Y(h), n = c - a, t = Math.round(2.2 * S), deep = Math.min(n * 0.42, 7 * S);
    for (let i = 0; i < n; i++) {
      const u = (i / n) * 2 - 1, under = Math.round(deep * (1 - Math.sqrt(Math.max(0, 1 - u * u)))) + t;
      for (let k = 0; k < under; k++) b.set(a + i, y + k, shade(R.stone, (k === 0 ? 0.94 : k < t * 0.6 ? 0.7 : 0.46) + (u > 0 ? 0.04 : -0.08) - (k >= under - 1 ? 0.18 : 0), a + i, y + k));
      const rail = Math.round(1.6 * S);
      if (fine) for (let k = 1; k <= rail; k++) {
        if (k === rail || k === 1 || i % 5 < 2) b.set(a + i, y - k, shade(R.stone, k === rail ? 0.98 : i % 5 === 1 ? 0.84 : 0.6, a + i, y - k));
      } else if (i % 2 === 0) b.set(a + i, y - 1, R.stone[5]);
    }
    if (fine) for (let i = 8; i < n - 6; i += 18) GA().leaf(b, a + i, y - Math.round(1.6 * S), 0, -1, 6, R.gold, 0.42);
  }

  /** A flying buttress: an arm of stone from a pier at (x0, h0) up to the wall at (x1, h1). */
  function flyer(P, x0, h0, x1, h1) {
    const { b, S, R } = P, half = Math.max(0.6, 0.75 * S);
    const pts = [[P.X(x0), P.Y(h0)], [P.X(x0 + (x1 - x0) * 0.35), P.Y(h0 + (h1 - h0) * 0.62)], [P.X(x1), P.Y(h1)]];
    ribbon(b, pts, half, (c, x, y) => shade(R.stone, 0.62 - c * 0.12 / half * 2 + (x1 > x0 ? -0.1 : 0.1), x, y));
  }

  /** A pinnacle: a little spire of stone standing on (x, h), t tall. */
  function pinnacle(P, x, h, t) {
    const { b, S, R, fine } = P, cx = Math.round(P.X(x)), y = P.Y(h), n = Math.round(t * S), hw = Math.max(1, 1.1 * S);
    for (let k = 0; k < n; k++) {
      const v = k / n, w = v < 0.4 ? hw : hw * (1 - (v - 0.4) / 0.6);
      for (let u = -Math.round(w); u <= w; u++) b.set(cx + u, y - k, shade(R.stone, 0.62 + (u / (hw + 0.1)) * 0.3 - (Math.abs(v - 0.4) < 0.05 ? -0.2 : 0), cx + u, y - k));
    }
    if (fine) GA().leaf(b, cx, y - n + 2, 0, -1, 6, R.gold, 0.4);
    else b.set(cx, y - n, R.gold[4]);
  }

  // --- the back of it: the hall, the towers, the great tower ---------------------------------------------------------

  // the towers at the back, the furthest first: x, w, how tall, its roof
  const FAR = [
    { x: -101, w: 11, top: 96, cone: 27, bands: [84, 58], flag: 0, base: 16 }, { x: 103, w: 11, top: 90, cone: 28, bands: [78, 52], flag: 1, base: 16 },
    { x: -40, w: 9, top: 158, cone: 26, bands: [148, 126] }, { x: 45, w: 9, top: 150, cone: 27, bands: [140, 118], flag: 1 },
    { x: -83, w: 9, top: 122, cone: 25, bands: [112] }, { x: 85, w: 10, top: 116, dome: 6.5, bands: [106], spike: 6 },
    { x: -62, w: 14, top: 132, cone: 37, bands: [120, 98], flag: 1 }, { x: 66, w: 13, top: 128, cone: 36, bands: [116, 95], flag: 0 },
    { x: -24, w: 10, top: 142, cone: 29, bands: [130, 108] }, { x: 25, w: 10, top: 136, cone: 28, bands: [125, 104] },
  ];
  const SPANS = [[-55, -44, 124], [-36, -28, 136], [29, 41, 130], [49, 60, 120], [72, 81, 105], [-79, -69, 111], [-96, -87, 90], [89, 98, 85]];

  /** The great hall, up behind the wings: a row of windows, and its roof, green, gold along the ridge. */
  function hallRoof(P) {
    const { b, S, R, fine } = P, x0 = P.X(-80), x1 = P.X(80), yw = P.Y(88), yr = P.Y(113);
    wall(P, x0, yw, x1, P.Y(56), (x) => 0.5 + ((x - x0) / (x1 - x0)) * 0.16, 31);
    for (let x = -74; x <= 74; x += 7.4) lancet(P, x, 77.5, 2.4, 7, (Math.round(x * 3) & 3) !== 1);
    for (let y = yr; y < yw + 1; y++) {
      const t = (y - yr) / (yw - yr), inset = (1 - t) * 9 * S;
      for (let x = Math.round(x0 - S + inset); x < x1 + S - inset; x++) {
        const rowS = fine ? 6 : 3, row = Math.floor((y - yr) / rowS), inRow = (y - yr) % rowS, sc = (((x + (row % 2) * 4) % 8) + 8) % 8;
        let l = 0.6 - t * 0.2 + ((x - x0) / (x1 - x0)) * 0.12 + (noise((x * 0.16) / S, (y * 0.2) / S, 9) - 0.5) * 0.24 + (fine ? (hash2(Math.floor((x + (row % 2) * 4) / 8), row) - 0.5) * 0.12 : 0);
        if (inRow === 0 || (fine && inRow === 1 && (sc < 1 || sc > 6))) l -= fine ? 0.2 : 0.1;
        b.set(x, y, y >= yw ? R.gold[3] : shade(R.copper, l, x, y));
      }
    }
    for (let x = Math.round(x0 + 8 * S); x < x1 - 8 * S; x++) {
      for (let k = 0; k < (fine ? 3 : 1); k++) b.set(x, yr - 1 + k, R.gold[[5, 3, 1][k] - (fine ? 0 : 1)]);
      if (!fine && (x & 3) === 0) b.set(x, yr - 2, R.gold[3]);
    }
    if (fine) for (let x = Math.round(x0 + 9 * S); x < x1 - 8 * S; x += 13) GA().leaf(b, x, yr, 0, -1, 8, R.gold, 0.38);
    for (const x of [-68, -54, 54, 68, -40, 40]) dormer(P, P.X(x), P.Y(92.5), 1);
  }

  /** The great tower: eight sides (you can see three), tall windows, two galleries, and the spire. */
  function great(P) {
    const { b, S, R, fine } = P, cx = Math.round(P.X(0));
    const face = (u) => (u < -0.46 ? 0 : u > 0.46 ? 2 : 1), FL = [0.3, 0.56, 0.8];
    /** A stretch of it: from h0 up to h1, half wide. */
    const drum = (h0, h1, half, seed) => {
      const y0 = P.Y(h1), y1 = P.Y(h0), hw = half * S, rowH = fine ? 8 : 3, bw = fine ? 16 : 6;
      for (let y = y0; y < y1; y++) {
        const v = y1 - 1 - y, c = Math.floor(v / rowH), inRow = v % rowH;
        for (let x = Math.round(cx - hw); x <= cx + hw; x++) {
          const u = (x - cx) / hw, f = face(u), a = x * (f === 1 ? 1 : 1.5) + hash2(c, seed + f) * bw, n = Math.floor(a / bw);
          let l = FL[f] + (hash2(n + c * 31, seed) - 0.5) * 0.09 + (noise((x * 0.4) / S, (y * 0.12) / S, seed) - 0.5) * 0.1;
          if (inRow === 0) l -= fine ? 0.14 : 0.05;
          else if (a - n * bw < 1) l -= fine ? 0.1 : 0.03;
          if (Math.abs(Math.abs(u) - 0.46) < (fine ? 0.045 : 0.05)) l += 0.24; // (its corners)
          if (y - y0 < 4 * S) l -= 0.22 * (1 - (y - y0) / (4 * S));
          b.set(x, y, shade(R.stone, l, x, y));
        }
      }
    };
    /** A gallery round it: corbels, a floor, a rail with gold along the top. */
    const gallery = (h, half) => {
      const y = P.Y(h), hw = Math.round(half * S), tall = Math.round(3 * S);
      corbels(P, cx - hw, hw * 2, y);
      for (let x = cx - hw; x <= cx + hw; x++) {
        const f = face((x - cx) / hw), l = FL[f] + 0.12, i = x - cx + hw;
        for (let k = 0; k <= tall; k++) {
          const solid = k < (fine ? 3 : 1) || k > tall - (fine ? 3 : 1) || i % (fine ? 6 : 2) < (fine ? 3 : 1);
          if (solid) b.set(x, y - k, k > tall - (fine ? 2 : 1) ? shade(R.gold, FL[f] + 0.2, x, y - k) : shade(R.stone, l + (k === 0 ? -0.2 : 0.06), x, y - k));
        }
      }
    };
    drum(92, 150, 14.5, 51);
    for (const [dx, w] of [[-10.6, 2.2], [0, 4.6], [10.6, 2.2]]) for (const h of [101, 122]) {
      if (dx) lancet(P, dx, h, w, 15, h < 110);
      else for (const s of [-3.1, 3.1]) lancet(P, s, h, 3.4, 16, true);
    }
    gallery(147, 17);
    drum(150, 172, 11.6, 53);
    for (const dx of [-8.4, -2.6, 2.6, 8.4]) lancet(P, dx, 153.5, Math.abs(dx) > 5 ? 2 : 3, 13, true);
    gallery(171, 14);
    for (const dx of [-13.4, -6.2, 6.2, 13.4]) pinnacle(P, dx, 173, 10);
    // the spire: its three sides, gold down the corners of them; the leaf
    const y1 = P.Y(173), rh = 49 * S, y0 = Math.round(y1 - rh), half = 11.4 * S;
    for (let y = y0; y <= y1; y++) {
      const t = (y - y0) / rh, hw = half * (0.86 * t + 0.14 * t ** 7) + 0.6, rowS = fine ? 6 : 3, row = Math.floor((y - y0) / rowS), inRow = (y - y0) % rowS;
      for (let x = Math.ceil(cx - hw); x <= cx + hw; x++) {
        const u = (x - cx) / hw, f = face(u), rib = hw > 3 && Math.abs(Math.abs(u) - 0.46) * hw < (fine ? 1.1 : 0.5), a = x + (row % 2) * 4;
        let l = [0.26, 0.5, 0.76][f] + (noise((x * 0.5) / S, (y * 0.1) / S, 77) - 0.5) * 0.18 + (fine ? (hash2(Math.floor(a / 8), row) - 0.5) * 0.12 : 0);
        if (inRow === 0 || (fine && inRow === 1 && a % 8 === 0)) l -= fine ? 0.18 : 0.1;
        b.set(x, y, rib ? shade(R.gold, FL[f] + 0.14, x, y) : y > y1 - (fine ? 3 : 1) ? shade(R.gold, FL[f] + 0.1, x, y) : shade(R.copper, l, x, y));
      }
    }
    for (const [dx, t, k] of [[0, 0.8, 0.9], [0, 0.5, 0.66]]) dormer(P, cx + dx * S, y0 + rh * t, k);
    const ly = y0 - Math.round(2 * S);
    for (let y = ly; y < y0 + 2; y++) for (let k = 0; k < (fine ? 3 : 1); k++) b.set(cx - (fine ? 1 : 0) + k, y, R.gold[fine ? [2, 4, 3][k] : 4]);
    if (fine) {
      b.ellipse(cx, y0 + 1, 5, 4, R.gold[3]);
      b.ellipse(cx + 1, y0, 2.4, 2, R.gold[5]);
      for (const s of [-1, 1]) GA().leaf(b, cx, ly + 2, s, -0.7, 13, R.gold, 0.4);
    } else for (const s of [-1, 1]) for (let k = 1; k < 4; k++) b.set(cx + s * k, ly - k + 2, R.gold[4]);
    GA().leaf(b, cx, ly + 2, 0, -1, fine ? 30 : 11, R.gold, fine ? 0.38 : 0.34);
    P.leaf = { x: cx, y: ly - (fine ? 12 : 4) };
  }

  // --- the front of it: what's at the end of the street ----------------------------------------------------------

  /** The leaf-and-branch tree the kingdom has on everything, in gold: its foot at (cx, y1), h px tall. */
  function goldTree(b, cx, y1, h, G) {
    ribbon(b, [[cx, y1], [cx - h * 0.02, y1 - h * 0.35], [cx + h * 0.02, y1 - h * 0.62], [cx, y1 - h * 0.84]], Math.max(0.6, h * 0.026), (c) => G[c > 0.4 ? 5 : c < -0.4 ? 2 : 4]);
    for (const s of [-1, 1]) {
      for (const [t, len, up] of [[0.4, 0.3, 0.12], [0.55, 0.32, 0.2], [0.7, 0.24, 0.2], [0.82, 0.13, 0.14]]) {
        const y = y1 - h * t;
        ribbon(b, [[cx, y], [cx + s * h * len * 0.5, y - h * up * 0.3], [cx + s * h * len, y - h * up]], 0.5, (c) => G[c > 0 ? 3 : 5]);
        for (const q of [1, 0.64, 0.34]) GA().leaf(b, cx + s * h * len * q, y - h * up * q ** 1.4, s * 0.7, -1, h * 0.12, G, 0.42);
      }
      ribbon(b, [[cx, y1 - h * 0.08], [cx + s * h * 0.12, y1 - h * 0.02], [cx + s * h * 0.24, y1]], 0.5, () => G[3]);
    }
    GA().leaf(b, cx, y1 - h * 0.8, 0, -1, h * 0.2, G, 0.42);
  }

  /** The rose window: rings of stone petals, gold and amber and green glass in them. */
  function rose(P, x, h, r) {
    const { b, S, R, fine } = P, cx = P.X(x), cy = P.Y(h), n = r * S, GR = ramp('#125038', '#1f7a52', '#45ac74', '#96dca6');
    for (let y = Math.floor(cy - n - 3); y <= cy + n + 3; y++) for (let xx = Math.floor(cx - n - 3); xx <= cx + n + 3; xx++) {
      const dx = xx + 0.5 - cx, dy = y + 0.5 - cy, d = Math.hypot(dx, dy) / n, a = Math.atan2(dy, dx);
      if (d > 1.12) continue;
      if (d > 0.9) {
        b.set(xx, y, shade(d > 1.02 && fine ? R.gold : R.stone, 0.72 + ((dx - dy) / n) * 0.2, xx, y));
        continue;
      }
      if (!fine) {
        const s = Math.abs((((a / TAU) * 8 + 8) % 1) - 0.5) > 0.36;
        b.set(xx, y, d < 0.22 ? R.lit[4] : s && d > 0.3 ? R.gold[1] : R.lit[d > 0.6 ? 3 : 2]);
        continue;
      }
      // (twelve petals, a round light at the end of each; six in the middle)
      const p = ((a / TAU) * 12 + 12.5) % 1, m = (p - 0.5) * 2 * Math.sin(Math.PI / 12) * d * 1.02, eye = Math.hypot(d - 0.78, m) < 0.085;
      const petal = d > 0.36 && d < 0.68 && Math.abs(m) < 0.07 + (d - 0.36) * 0.12, inner = d < 0.3 && d > 0.09 && Math.abs((((a / TAU) * 6 + 6) % 1) - 0.5) < 0.38;
      const glow = 0.66 + (1 - d) * 0.3 + (hash2(Math.floor((a / TAU) * 12 + 12), 5) - 0.5) * 0.16;
      b.set(xx, y, eye ? shade(GR, glow, xx, y) : petal ? shade(R.lit, glow, xx, y) : inner || d < 0.06 ? shade(d < 0.06 ? R.lit : GR, 0.9, xx, y) : shade(R.stone, 0.62 + ((dx - dy) / n) * 0.2, xx, y));
    }
  }

  /** The great door: arch within arch, the tree on it in gold; a gable over it, lamps, the steps up. */
  function door(P) {
    const { b, S, R, fine } = P, cx = Math.round(P.X(0)), y1 = P.Y(0), hw = 7.4 * S, tall = 25 * S, rise = 11 * S;
    // the porch, stood out from the wall: a gable with a leaf on it
    const pw = 13.5 * S, ph = 30 * S, gh = 13 * S;
    for (let y = Math.round(y1 - ph - gh); y < y1; y++) for (let x = Math.round(cx - pw); x <= cx + pw; x++) {
      const u = Math.abs(x - cx), g = y - (y1 - ph - gh);
      if (g < u * (gh / pw)) continue;
      const edge = g - u * (gh / pw) < 2.2 * S && y < y1 - ph + 2;
      b.set(x, y, edge ? shade(g - u * (gh / pw) < 0.8 * S ? R.gold : R.stone, x > cx ? 0.92 : 0.66, x, y) : shade(R.stone, 0.62 + ((x - cx) / pw) * 0.12 - (fine && (y1 - y) % 8 === 0 ? 0.13 : 0) + (hash2(Math.floor((x + ((y1 - y) >> 3) * 5) / 13), (y1 - y) >> 3) - 0.5) * 0.08, x, y));
    }
    for (const s of [-1, 1]) pinnacle(P, s * 13.4, 29, 9);
    GA().leaf(b, cx, y1 - ph - gh + S, 0, -1, (fine ? 5 : 4) * S, R.gold, 0.42);
    if (fine) GA().leaf(b, cx, y1 - ph - 2, 0, -1, 17, R.gold, 0.4);
    const orders = fine ? 4 : 1;
    for (let y = Math.round(y1 - tall - orders * 3); y < y1; y++) for (let x = Math.round(cx - hw - orders * 3); x <= cx + hw + orders * 3; x++) {
      const u = x - cx, v = y - (y1 - tall);
      let o = -1;
      for (let k = orders; k >= 0; k--) if (Math.abs(u) <= hw + k * 3 && v >= pointed(u, hw + k * 3, rise + k * 3) - k * 3) o = k;
      if (o < 0) continue;
      if (o > 0) b.set(x, y, shade(o === 2 && fine ? R.gold : R.stone, 0.34 + (o % 2 ? 0.44 : 0.14) + (u > 0 ? 0.14 : -0.06), x, y));
      else {
        const plank = (((x - cx) % 6) + 6) % 6 === 0 || Math.abs(u) < 0.6, dark = v < pointed(u, hw, rise) + 3 * S || u < -hw + 2 * S;
        b.set(x, y, shade(R.wood, (plank ? 0.24 : 0.66) - (dark ? 0.26 : 0) + (fine ? (hash2(Math.floor((x - cx) / 6), 3) - 0.5) * 0.14 : 0), x, y));
      }
    }
    if (fine) {
      for (const h of [5, 16]) for (let x = Math.round(cx - hw); x <= cx + hw; x++) for (let k = 0; k < 3; k++) if (Math.abs(x - cx) > 1) b.set(x, P.Y(h) + k, shade(GA().IRON, k ? 0.4 : 0.8, x, k));
      goldTree(b, cx, y1 - 4, tall * 0.84, R.gold);
      for (const s of [-1, 1]) K().wallLamp(b, cx + s * (pw + 9) - 2, y1 - 62, s);
    } else {
      for (let k = 3; k < tall * 0.62; k++) b.set(cx, y1 - k, R.gold[3]);
      for (const [dx, dy] of [[-2, 9], [2, 9], [-3, 12], [3, 12], [-1, 14], [1, 14], [0, 16], [-2, 15], [2, 15]]) b.set(cx + dx, y1 - Math.round(dy * S), R.gold[dx > 0 ? 4 : 3]);
    }
  }

  /** The keep, and everything on it. */
  function keep(P) {
    const { b, S, R, fine } = P, x0 = P.X(-36), x1 = P.X(36), top = P.Y(100), y1 = P.Y(0);
    wall(P, x0, top, x1, y1, (x, y) => 0.6 + ((x - x0) / (x1 - x0)) * 0.12 - Math.max(0, 1 - (y - top) / (3 * S)) * 0.2, 11);
    battlements(P, x0, x1, top, 0.68);
    for (let x = Math.round(x0); x < x1; x++) for (const h of [95.5, 51]) for (let k = 0; k < (fine ? 5 : 1); k++) b.set(x, P.Y(h) + k, fine ? shade(k === 2 ? R.gold : R.stone, [0.96, 0.8, 0.8, 0.56, 0.24][k], x, k) : R.gold[3]);
    // buttresses up it, stepped, a pinnacle on each
    for (const bx of [-19, 19]) for (const [h0, h1, w] of [[0, 46, 4.6], [46, 74, 3.6], [74, 97, 2.8]]) {
      const cx = P.X(bx), hw = (w * S) / 2;
      wall(P, cx - hw, P.Y(h1), cx + hw, P.Y(h0), (x) => 0.66 + ((x - cx) / hw) * 0.2, 200 + bx);
      for (let x = Math.round(cx - hw - (fine ? 1 : 0)); x < cx + hw + (fine ? 1 : 0); x++) for (let k = 0; k < (fine ? 3 : 1); k++) b.set(x, P.Y(h1) + k, R.stone[7 - k * 2]);
      for (let y = P.Y(h1); y < P.Y(h0); y++) dim(b, Math.round(cx - hw) - 1, y, 0.7);
    }
    for (const bx of [-19, 19]) pinnacle(P, bx, 97, 13);
    // the balcony, and the row of tall windows over it (the hall's); the small ones under it
    for (const [x, w] of [[-9.6, 4], [0, 5], [9.6, 4]]) lancet(P, x, 57, w, w > 4 ? 15 : 12, true);
    const yb = P.Y(56), bw = Math.round(17 * S), bt = Math.round(4 * S);
    corbels(P, P.X(0) - bw, bw * 2, yb + 1);
    for (let x = Math.round(P.X(0) - bw); x <= P.X(0) + bw; x++) for (let k = 0; k <= bt; k++) {
      const i = x - Math.round(P.X(0) - bw), post = i % (fine ? 6 : 2) < (fine ? 3 : 1);
      if (k < (fine ? 3 : 1) || k > bt - (fine ? 3 : 1) || post) b.set(x, yb - k, shade(R.stone, k === bt ? 1 : k > bt - 3 ? 0.86 : k === 0 ? 0.42 : 0.74, x, yb - k));
    }
    if (fine) for (const s of [-14, -7, 7, 14]) foliage(b, 5, 3.4, NT.KingdomArt.PETALS.slice(0, 1).concat(R.pink.slice(2)), new Utils.Random(400 + s), (i) => [P.X(s) - 5 + i * 2.5, yb - bt - 1]);
    for (const x of [-29, 29]) for (const h of [57, 32]) lancet(P, x, h, 3.6, 10, h < 40);
    for (const x of [-9.8, 9.8]) lancet(P, x, 43.4, 2.8, 6, true);
    rose(P, 0, 84, 9.6);
    // the banners, the length of it, either side of the door
    for (const x of [-26.5, 26.5]) {
      if (fine) banner(b, Math.round(P.X(x)), P.Y(50), 23, 74, R.cloth);
      else for (let y = P.Y(49); y < P.Y(26); y++) for (let u = -3; u <= 2; u++) if (y < P.Y(28) || Math.abs(u + 0.5) > 1) b.set(Math.round(P.X(x)) + u, y, u === -3 || u === 2 ? R.gold[u > 0 ? 4 : 2] : Math.abs(y - P.Y(38)) < 4 - Math.abs(u + 0.5) * 1.6 ? R.gold[4] : R.cloth[u > 0 ? 4 : 3]);
    }
    door(P);
  }

  /** A wing: s -1 the left one, 1 the right. */
  function wing(P, s) {
    const { b, S, R, fine } = P, a = s < 0 ? -90 : 36, c = s < 0 ? -36 : 90, x0 = P.X(a), x1 = P.X(c), top = P.Y(70);
    wall(P, x0, top, x1, P.Y(0), (x) => (s < 0 ? 0.42 : 0.56) + ((x - x0) / (x1 - x0)) * 0.12, 60 + s);
    battlements(P, x0, x1, top, s < 0 ? 0.52 : 0.68);
    for (let x = Math.round(x0); x < x1; x++) for (let k = 0; k < (fine ? 5 : 1); k++) b.set(x, P.Y(46) + k, fine ? shade(k === 2 ? R.gold : R.stone, [0.94, 0.78, 0.76, 0.5, 0.2][k], x, k) : R.gold[s < 0 ? 2 : 3]);
    for (let i = 0; i < 4; i++) {
      const x = s * (47 + i * 10);
      lancet(P, x, 52, 4.4, 12.5, (i + (s > 0 ? 1 : 0)) % 3 !== 0);
      lancet(P, x, 24, 4.4, 14, (i * 2 + (s > 0 ? 0 : 1)) % 3 !== 1);
      if (i < 3) { // (a buttress between each and the next)
        const cx = P.X(x + s * 5), hw = 0.9 * S;
        wall(P, cx - hw, P.Y(63), cx + hw, P.Y(0), () => (s < 0 ? 0.56 : 0.76), 90 + i);
        for (let y = P.Y(63); y < P.Y(0); y++) dim(b, Math.round(cx - hw) - 1, y, 0.76);
        for (let u = -Math.ceil(hw); u <= hw; u++) b.set(Math.round(cx) + u, P.Y(63), R.stone[7]);
      }
    }
    if (fine) for (const x of [52, 72]) banner(b, Math.round(P.X(s * x)), P.Y(43), 13, 44, x === 52 ? R.cloth : NT.CastleHall.tools.WINE);
  }

  /** What it stands on: a terrace of stone with steps down the middle of it. */
  function terrace(P) {
    const { b, S, R, fine } = P, y0 = P.Y(0), y1 = P.Y(-UNDER), xL = P.X(-P.half), xR = P.X(P.half);
    wall(P, xL, y0, xR, y1, (x, y) => 0.5 - ((y - y0) / (y1 - y0)) * 0.16, 301);
    for (let x = Math.round(xL); x < xR; x++) {
      for (let k = 0; k < (fine ? 5 : 2); k++) b.set(x, y0 + k, shade(R.stone, [1, 0.84, 0.6, 0.4, 0.24][k], x, k));
      if (fine && (((x - Math.round(P.X(0))) % 48) + 48) % 48 < 8) for (let y = y0 + 5; y < y1; y++) b.set(x, y, shade(R.stone, 0.72 - ((y - y0) / (y1 - y0)) * 0.2 + ((((x - Math.round(P.X(0))) % 48) + 48) % 48) * 0.02, x, y));
    }
    // the steps
    const n = fine ? 16 : 8;
    for (let i = 0; i < n; i++) {
      const hw = (11 + i * (12 / n)) * S, a = y0 + Math.round((i * UNDER * S) / n), c = y0 + Math.round(((i + 1) * UNDER * S) / n);
      for (let y = a; y < c; y++) for (let x = Math.round(P.X(0) - hw); x <= P.X(0) + hw; x++) b.set(x, y, Math.abs(x - P.X(0)) > hw - 2.4 * S ? shade(R.stone, y === a ? 1 : 0.62 + (x > P.X(0) ? 0.12 : -0.1), x, y) : shade(R.stone, y < a + (c - a) * 0.5 ? 0.92 : 0.46, x, y));
      if (fine && i % 4 === 1) for (const s of [-1, 1]) { // (lamps down either side of them)
        const lx = Math.round(P.X(0) + s * (hw - 3));
        for (let y = a - 9; y < a; y++) for (let u = -2; u <= 2; u++) b.set(lx + u, y, y < a - 7 || Math.abs(u) === 2 ? R.gold[u > 0 ? 4 : 2] : R.lit[u > 0 ? 4 : 3]);
      }
    }
  }

  /** Along the terrace: trees, some of them in flower; ivy down the wall of it; water, off it either side. */
  function garden(P) {
    const { b, S, R, fine } = P, y0 = P.Y(0), y1 = P.Y(-UNDER), rng = new Utils.Random(515);
    const tree = (x, r, look) => {
      const cx = P.X(x), cy = P.Y(r * 1.25);
      for (let y = Math.round(cy); y < y0; y++) for (let k = 0; k < Math.max(1, Math.round(0.9 * S)); k++) b.set(Math.round(cx) + k, y, R.wood[k ? 3 : 2]);
      const lf = look ? R.pink : R.green;
      if (fine) foliage(b, Math.round(r * 5), 6, lf, rng, () => {
        const a = rng.range(0, TAU), q = Math.sqrt(rng.next());
        return [cx + Math.cos(a) * q * r * S, cy + Math.sin(a) * q * r * 0.72 * S, Math.cos(a) * q * 0.12 - Math.sin(a) * q * 0.2];
      });
      else for (let v = -Math.ceil(r); v <= r; v++) for (let u = -Math.ceil(r); u <= r; u++) if (u * u + v * v * 1.6 < r * r * (0.75 + hash2(Math.round(cx) + u, v + 90) * 0.4)) b.set(Math.round(cx) + u, Math.round(cy) + v, shade(lf, 0.5 + (u - v * 1.4) / r * 0.26 + (hash2(u + 9, v + Math.round(cx)) - 0.5) * 0.3, u + 40, v + 40));
    };
    for (const [x, r, k] of [[-22, 5, 1], [22, 5, 1], [-46, 6, 0], [46, 6, 0], [-34, 4.6, 0], [34, 4.6, 1], [-58, 5.4, 1], [60, 5.6, 1], [-72, 6, 0], [74, 6, 0], [-104, 7, 1], [105, 6.4, 0], [-118, 6, 0], [120, 7, 1], [-132, 7, 0], [136, 6, 0], [-146, 6, 1], [148, 7, 1]]) if (Math.abs(x) < P.half + 8) tree(x, r, k);
    if (fine) for (const [x, h, w] of [[-60, 40, 26], [70, 30, 20], [-88, 60, 18], [38, 26, 12]]) GA().ivy(b, P.X(x), y1, h + 40, w, Math.round(x + 200), 0.7);
    else for (let i = 0; i < 420; i++) {
      const x = P.X(rng.range(-P.half, P.half)), y = y0 + rng.range(0, UNDER) ** 1.1;
      if (Math.abs(x - P.X(0)) > 26) b.set(Math.round(x), Math.round(y), R.green[rng.int(1, 4)]);
    }
    // water, down off it either side
    for (const [x, w] of [[-94, 5], [95, 4]]) {
      if (Math.abs(x) > P.half) continue;
      const fx = Math.round(P.X(x)), fw = Math.round(w * S), fy = P.Y(9);
      for (let y = fy; y < y1; y++) for (let u = 0; u < fw; u++) b.set(fx + u, y, R.water[noise((fx + u) * 0.9, y * 0.05, 8) > 0.52 ? 3 : u === 0 ? 0 : 2]);
      P.falls.push({ x: fx, y0: fy, y1, w: fw });
    }
  }

  /** Off either side of it: the outer wall, a turret on it; the training grounds' banners (on the right, behind it). */
  function outer(P, s) {
    const { b, S, R, fine } = P, a = s < 0 ? -P.half : 88, c = s < 0 ? -88 : P.half, x0 = P.X(a), x1 = P.X(c);
    if (P.half <= 90) return;
    if (s > 0) for (const [x, r] of [[103, 0], [114, 1], [139, 0], [149, 1]]) {
      const px = Math.round(P.X(x)), y0 = P.Y(46), RR = r ? NT.CastleHall.tools.WINE : R.cloth;
      if (x > P.half) continue;
      for (let y = y0; y < P.Y(24); y++) b.set(px, y, R.wood[3]);
      if (fine) banner(b, px + 9, y0 + 3, 13, 42, RR);
      else for (let y = 0; y < 14; y++) for (let u = 1; u < 6; u++) b.set(px + u, y0 + 1 + y, u === 1 || u === 5 ? R.gold[3] : RR[4]);
    }
    wall(P, x0, P.Y(25), x1, P.Y(0), (x) => (s < 0 ? 0.42 : 0.56), 400 + s);
    battlements(P, x0, x1, P.Y(25), s < 0 ? 0.52 : 0.68);
    for (let x = Math.round(x0); x < x1; x++) b.set(x, P.Y(18), R.gold[2]);
    tower(P, { x: s * 128, w: 12, top: 44, cone: 25, bands: [36, 16], wins: [[24, 1.6, 7, true]], flag: s > 0 ? 0 : 1 });
  }

  // the towers of the front: the keep's, and the ones at the ends of the wings
  const NEAR = [
    { x: -88, w: 13.4, top: 83, cone: 34, bands: [66, 42, 15], wins: [[52, 1.8, 8, false], [28, 1.8, 8, true]], flag: 0 },
    { x: 88, w: 13.4, top: 83, cone: 34, bands: [66, 42, 15], wins: [[52, 1.8, 8, true], [28, 1.8, 8, false]], flag: 1 },
    { x: -38, w: 15.4, top: 110, cone: 37, bands: [94, 67, 40, 14], gallery: 6, wins: [[76, 2, 9, true], [50, 2, 9, false], [24, 2, 9, true]], flag: 1 },
    { x: 38, w: 15.4, top: 110, cone: 37, bands: [94, 67, 40, 14], gallery: 6, wins: [[76, 2, 9, false], [50, 2, 9, true], [24, 2, 9, true]], flag: 0 },
  ];

  /** The castle at S pixels a unit, `half` of it either side: two sheets, painted a part at a time (jobs). */
  function castle(S, half) {
    return kept('castle' + S + ',' + half, () => {
      const fine = S > 2, back = sheet(S, half, fine ? 0.16 : 0.27), front = sheet(S, half, fine ? 0.02 : 0.1), out = {};
      const wins = (t) => (t.bands[1] ? [[t.bands[0] - 14, 2, 8, true], [t.bands[1] - 12, 2, 8, t.x > 0]] : [[t.bands[0] - 12, 1.8, 7, true]]);
      const near = (x, w) => Math.abs(x) - w / 2 < half;
      const jobs = [
        ...FAR.filter((t) => near(t.x, t.w)).slice(0, 4).map((t) => () => tower(back, Object.assign({ base: 60, wins: wins(t) }, t))),
        () => { for (const [a, c, h] of SPANS) if (Math.abs(a) < half) bridge(back, a, c, h); },
        () => great(back),
        ...FAR.filter((t) => near(t.x, t.w)).slice(4).map((t) => () => tower(back, Object.assign({ base: 60, wins: wins(t) }, t))),
        () => { for (const s of [-1, 1]) for (const [x0, h0, x1, h1] of [[31, 116, 13, 141], [31, 100, 13, 124]]) flyer(back, s * x0, h0, s * x1, h1); },
        () => hallRoof(back),
        () => terrace(front),
        () => outer(front, -1), () => outer(front, 1),
        () => wing(front, -1), () => wing(front, 1),
        () => keep(front),
        ...NEAR.map((t) => () => tower(front, t)),
        () => garden(front),
        () => { if (fine) for (const [x, h, w, k] of [[-84, 150, 26, 5], [82, 100, 18, 9], [-48, 110, 16, 12]]) if (Math.abs(x) < half) GA().ivy(front.b, front.X(x), front.Y(0), h, w, k, 0.75); },
        // a line round the edge of it, against what's behind
        () => back.b.outline((c) => Color.darkenInt(c, fine ? 0.6 : 0.8)),
        () => front.b.outline((c) => Color.darkenInt(c, fine ? 0.5 : 0.72)),
        () => (out.b = back.b.toCanvas()),
        () => (out.f = front.b.toCanvas()),
      ];
      const all = () => {
        for (let i = 0; i < jobs.length; i++) run(i);
        return out;
      };
      const done = new Set(), run = (i) => {
        if (done.has(i)) return;
        done.add(i);
        jobs[i]();
      };
      return {
        S, half, w: back.b.w, h: back.b.h, X: (x) => (x + half) * S, Y: back.Y, jobs: jobs.map((_, i) => () => run(i)),
        back: () => all().b, front: () => all().f,
        get flags() {
          return back.flags.map((f) => Object.assign({ back: true }, f)).concat(front.flags);
        },
        get falls() {
          return front.falls;
        },
        get leaf() {
          return back.leaf;
        },
      };
    });
  }

  // =================================================================================================================
  // the town, from up on the gate: x, y are where things are in the view (640 x 360, the middle of the castle at MID)
  // =================================================================================================================

  const MID = 408, FEET = 254, SIZE = 0.9; // (the castle: its middle, its street's row, how big it is from here)
  const PAD = 40; // (each sheet's that much wider than the view, either side)
  const TOWN = { w: 640 + PAD * 2, y: 192, h: 262 }; // (its sheets: the row their top's on, how tall)
  // its rows, far to near: [which sheet, the row their feet are on, how wide a house in it is]
  const ROWS = [[0, 254, 11], [0, 259, 13], [0, 265, 16], [0, 272, 19], [1, 280, 23], [1, 290, 29], [1, 302, 36], [2, 318, 46], [2, 338, 60], [2, 364, 78], [2, 400, 100], [2, 440, 118]];
  const THICK = [0.32, 0.17, 0.05]; // (how much air there is in front of each)

  /** The road up through it, at row y: its middle, half its width. */
  function road(y) {
    const t = clamp((y - FEET) / 130, 0, 1.5);
    return { x: MID - 150 * t - Math.sin(t * 5.2) * 30 * t, half: 3.6 + 40 * t ** 1.3 };
  }

  const airy = (k) => kept('town' + k, () => {
    const f = (r) => r.map((c) => mix(c, AIR, k));
    return {
      roofs: [COPPER, ...K().ROOFS.slice(0, 3)].map((r, i) => f(r).map((c) => (i ? mix(c, C('#fff0c0'), 0.1) : c))),
      walls: K().PLASTERS.map(f), timber: f(K().TIMBER), stone: f(STONE), lit: LIT.map((c) => mix(c, AIR, k * 0.4)), glass: f(GLASS), gold: f(GOLD),
      green: f(GREEN), pink: f(PINK), cloths: K().CLOTHS.map(f), road: f(ramp('#8a7f6a', '#b3a789', '#d6c9a4', '#efe2bc', '#fff6d8')), dark: f(ramp('#12241f', '#1d3a2c', '#2f5638')),
    };
  });

  /** One house, w px across, its feet at (cx, y): painted on b, seen from the front and a little above. Its chimney goes in smoke. */
  function house(sheetB, cx, y, w, seed, A, smoke) {
    const rng = new Utils.Random(seed), kind = rng.next(), s = rng.chance(0.55) ? 1 : -1, RF = A.roofs[rng.int(0, 3)], PL = A.walls[rng.int(0, 3)], TB = A.timber;
    const H = Math.round(w * rng.range(0.34, 0.5)), G = Math.round(w * rng.range(0.34, 0.44)), o = Math.max(1, Math.round(w * 0.05));
    const bw = Math.ceil(w * 1.5) + 12, bh = Math.ceil(H * 1.9 + G * 2 + w * 0.4) + 14, b = new PixelBuffer(bw, bh), ox = bw >> 1, F = bh - 3;
    const set = (u, v, c) => b.set(ox + Math.round(u), F - Math.round(v), c);
    const rowS = Math.max(2, Math.round(w / 15)), glow = (chance) => rng.chance(chance);
    /** A window: its foot at (u, v) on the wall, lit or not. */
    const pane = (u, v, k = 1) => {
      const on = glow(0.42), ww = Math.max(1, Math.round((w / 15) * k)), hh = Math.max(2, Math.round((w / 11) * k)), g = on ? A.lit : A.glass;
      for (let j = 0; j < hh; j++) for (let i = 0; i < ww; i++) set(u + i - ww / 2, v + j, w > 44 && (i === ww >> 1 || j === hh >> 1) ? g[on ? 1 : 0] : g[on ? (j > hh / 2 ? 4 : 3) : j > hh / 2 ? 2 : 1]);
      if (w > 24) {
        for (let i = -1; i <= ww; i++) {
          set(u + i - ww / 2, v - 1, A.stone[7]);
          if (w > 44) set(u + i - ww / 2, v + hh, A.stone[6]);
        }
        if (w > 44) for (const e of [-1, ww]) for (let j = 0; j < hh; j++) set(u + e - ww / 2, v + j, A.stone[e < 0 ? 5 : 7]);
        if (w > 36 && rng.chance(0.4)) for (let i = -1; i <= ww; i++) set(u + i - ww / 2, v - 2, (rng.chance(0.5) ? A.pink : A.green)[2 + rng.int(0, 2)]);
      }
    };
    const stack = (u, v) => {
      const cw = Math.max(1, Math.round(w / 16)), ch = Math.max(2, Math.round(w / 7));
      for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) set(u + i, v + j, A.stone[j > ch - 2 ? 6 : i === cw - 1 ? 5 : 3]);
      if (smoke && rng.chance(0.5)) smoke.push({ x: Math.round(cx) + Math.round(u + cw / 2), y: Math.round(y) - Math.round(v + ch), r: w });
    };
    if (kind < 0.6) {
      // its gable to you, the roof going back to one side of it (s)
      const a = w * 0.5, d = w * 0.52, e = w * 0.11, fx = (-s * w) / 2;
      for (let u = a; u < a + d; u += 0.5) for (let v = 0; v < H; v++) set(fx + s * u, v + (e * (u - a)) / d, shade(PL, (s > 0 ? 0.8 : 0.36) - (v > H - 3 ? 0.2 : 0), Math.round(u), v));
      for (let u = a + d * 0.24; u < a + d * 0.95; u += d * 0.3) pane(fx + s * u, H * 0.36 + (e * (u - a)) / d, 0.9);
      for (let u = 0; u < a; u += 0.5) {
        const top = H + G * (1 - Math.abs(u - a / 2) / (a / 2));
        for (let v = 0; v < top; v++) {
          const beam = w > 26 && (Math.abs(v - H) < w * 0.014 + 0.5 || u < w * 0.02 + 0.5 || u > a - w * 0.02 - 0.6 || (w > 40 && v > H && Math.abs(u - a / 2) < 0.6) || (w > 48 && v < H && Math.abs(Math.abs(u - a / 2) * 1.6 - (H - v)) < 0.8));
          set(fx + s * u, v, beam ? TB[3] : shade(PL, 0.62 + (s * (u / a - 0.5)) * 0.1 - (v < 2 ? 0.16 : 0), Math.round(u), v));
        }
      }
      if (w > 30) {
        for (const q of [0.28, 0.72]) pane(fx + s * a * q, H * 0.42);
        pane(fx + s * a * 0.5, H + G * 0.24, 0.8);
        const dw = Math.max(1, Math.round(w / 18)), dh = Math.round(w / 6.5);
        for (let v = 0; v < dh; v++) for (let i = -dw; i <= dw; i++) if (v < dh - 1 || Math.abs(i) < dw) set(fx + s * a * 0.5 + i, v, i === -dw || i === dw || v === dh - 1 ? A.stone[5] : TB[1]);
      } else pane(fx + s * a * 0.5, H * 0.5);
      // the long side of the roof: (r up it, q along it)
      const ex = a + o, ev = H - (o * G) / (a / 2), rx = a / 2 - ex, rv = H + G + 1 - ev, det = rx * e - d * rv;
      for (let v = Math.floor(ev) - 1; v <= H + G + e + 2; v++) for (let u = a / 2 - 1; u <= a + d + o + 1; u += 0.5) {
        const pu = u - ex, pv = v - ev, r = (pu * e - d * pv) / det, q = (rx * pv - pu * rv) / det;
        if (r < -0.02 || r > 1.02 || q < -0.03 || q > 1.04) continue;
        const row = Math.floor((r * (rv + 2)) / rowS), last = (r * (rv + 2)) / rowS - row < 1 / rowS;
        let l = (s > 0 ? 0.72 : 0.34) + r * 0.08 + (hash2(Math.floor((q * d) / 3 + row * 0.5) + seed, row) - 0.5) * (w > 30 ? 0.16 : 0.1) - (last ? 0.15 : 0);
        if (r > 0.96) l += 0.2;
        set(fx + s * u, v, shade(RF, l, ox + Math.round(s * u), v));
      }
      // the boards up the gable's edges
      for (let u = -o; u <= a + o; u += 0.25) {
        const v = H + G + 1 - (Math.abs(u - a / 2) / (a / 2)) * G;
        for (let k = 0; k < Math.max(1, Math.round(w / 34)); k++) set(fx + s * u, v - k, RF[u > a / 2 === s > 0 ? 6 : 2]);
      }
      stack(fx + s * (a * 0.5 + d * 0.62) - 1, H + G * 0.86 + e * 0.6);
      if (w > 40) set(fx + s * a * 0.5, H + G + 3, A.gold[4]);
    } else if (kind < 0.86) {
      // the long side of it to you, a roof over it, dormers in that
      const hw = w * 0.5, in0 = w * 0.17;
      for (let v = 0; v < H; v++) for (let u = -hw; u <= hw; u++) {
        const beam = w > 26 && (v > H - 2 || (w > 34 && Math.abs(v - H * 0.5) < 0.6) || Math.abs(((u + hw) % (w / 4)) - 0.5) < 0.6 + w * 0.006);
        set(u, v, beam ? TB[3] : shade(PL, 0.58 + (u / hw) * 0.12 - (v < 2 ? 0.16 : 0), Math.round(u) + 60, v));
      }
      const n = w > 24 ? 4 : 2;
      for (let i = 0; i < n; i++) for (const q of w > 40 ? [0.14, 0.62] : [0.4]) pane(-hw + (w * (i + 0.5)) / n, H * q);
      for (let v = -1; v <= G; v++) {
        const t = v / G, half = hw + o - t * in0;
        for (let u = -half; u <= half; u++) {
          const row = Math.floor(v / rowS);
          let l = 0.56 + (u / hw) * 0.12 + t * 0.08 + (hash2(Math.floor((u + 99) / 3 + row * 0.5) + seed, row) - 0.5) * (w > 30 ? 0.16 : 0.1) - (v % rowS === 0 ? 0.14 : 0);
          if (v === G) l += 0.24;
          if (u > half - 1.4) l += 0.2;
          else if (u < -half + 1.4) l -= 0.2;
          set(u, H + v, shade(RF, l, Math.round(u) + 60, v));
        }
      }
      if (w > 22) for (const q of w > 40 ? [-0.24, 0.24] : [0]) {
        const dw = Math.max(1, Math.round(w / 15)), dy = H + G * 0.22;
        for (let v = 0; v < dw * 2.6; v++) for (let i = -dw; i <= dw; i++) {
          const top = dw * 2.6 - Math.abs(i) * 1.1;
          if (v > top) continue;
          set(q * w + i, dy + v, v > top - 1.2 ? RF[i > 0 ? 6 : 1] : Math.abs(i) < dw && v > 0 ? A.lit[i === 0 && dw > 2 ? 1 : 3] : PL[4]);
        }
      }
      stack(hw * (rng.chance(0.5) ? 0.5 : -0.6), H + G * 0.72);
    } else {
      // a turret of a house: round, a cone on it, windows winding up
      const hw = w * 0.23, tall = H * (w > 40 ? 1.35 : 1.75), ch = w * (w > 40 ? 0.5 : 0.62);
      for (let v = 0; v < tall; v++) for (let u = -hw; u <= hw; u++) set(u, v, shade(v % Math.max(3, rowS * 2) === 0 && w > 30 ? A.stone.slice(0, 6) : A.stone, round((u + hw) / (2 * hw)) - (v > tall - 3 ? 0.16 : 0), Math.round(u) + 40, v));
      for (let i = 0; i < 3; i++) pane((i - 1) * hw * 0.44, tall * (0.2 + i * 0.26));
      for (let v = 0; v <= ch; v++) {
        const half = (hw + o + 0.6) * (1 - v / ch) ** 0.92;
        for (let u = -half; u <= half; u++) set(u, tall + v, shade(RF, round((u + half) / (2 * half + 0.01)) - (v % rowS === 0 ? 0.14 : 0), Math.round(u) + 40, v));
      }
      for (let v = 0; v < Math.max(2, w / 14); v++) set(0, tall + ch + v, A.gold[4]);
    }
    b.outline((c) => Color.darkenInt(c, w > 40 ? 0.45 : 0.62));
    sheetB.blit(b, Math.round(cx) + PAD - ox, Math.round(y) - TOWN.y - F);
  }

  /** A tree, small: a ball of leaves r px across, its foot at (cx, y). */
  function bushy(b, cx, y, r, R, seed) {
    for (let v = 0; v < r * 0.9; v++) b.set(Math.round(cx) + PAD, Math.round(y - v) - TOWN.y, C('#4c3a24'));
    const cy = y - r * 1.35;
    for (let v = -Math.ceil(r * 1.05); v <= r; v++) for (let u = -Math.ceil(r * 1.15); u <= r * 1.15; u++) {
      const d = Math.hypot(u / 1.12, v) / r;
      if (d > 0.84 + hash2(Math.round(cx) + u, v + seed) * 0.26) continue;
      b.set(Math.round(cx + u) + PAD, Math.round(cy + v) - TOWN.y, shade(R, 0.5 + ((u - v * 1.3) / r) * 0.24 + (hash2(u + seed, v + 70) - 0.5) * 0.36, u + 60, v + 60));
    }
  }

  /** One of the town's three sheets (0: the furthest), and where its chimneys smoke: { canvas, smoke: [{ x, y, r }] }. */
  function town(k) {
    return kept('sheet' + k, () => {
      const b = new PixelBuffer(TOWN.w, TOWN.h), A = airy(THICK[k]), rng = new Utils.Random(9100 + k * 77), smoke = [], rows = ROWS.filter((r) => r[0] === k);
      // the ground: shady gardens and yards between the houses, the road through them, lit
      const y0 = rows[0][1] - 5;
      for (let y = y0; y < TOWN.y + TOWN.h; y++) {
        const r = road(y);
        for (let x = -PAD; x < 640 + PAD; x++) {
          const d = Math.abs(x - r.x);
          if (y === y0 && bayer(x + PAD, y) > 0.5) continue;
          if (d < r.half) {
            const step = Math.max(2, r.half * 0.22), cob = (Math.floor(y / Math.max(2, step * 0.6)) % 2) * step * 0.5;
            b.set(x + PAD, y - TOWN.y, shade(A.road, 0.72 + ((x - r.x) / r.half) * 0.14 - (d > r.half - 1.2 ? 0.34 : 0) - ((Math.floor(x + cob + 900) % Math.round(step)) === 0 && r.half > 9 ? 0.16 : 0) + (hash2(x >> 1, y) - 0.5) * 0.12, x, y));
          } else b.set(x + PAD, y - TOWN.y, shade(hash2(x >> 2, y >> 1) > 0.6 ? A.green : A.dark, 0.3 + hash2(x, y) * 0.3, x + PAD, y));
        }
      }
      rows.forEach(([, y, w], i) => {
        const list = [], r = road(y), up = w * 0.72;
        // (clear of the road: as far up it as they'd be in the way of it)
        const left = Math.min(road(y).x - road(y).half, road(y - up).x - road(y - up).half) - w * 0.5, right = Math.max(road(y).x + road(y).half, road(y - up).x + road(y - up).half) + w * 0.5;
        for (let x = -PAD - w * rng.next(); x < 640 + PAD + w; x += w * rng.range(0.74, 1.12)) {
          const at = x > left && x < right ? (x - left < right - x ? left - rng.range(0, 3) : right + rng.range(0, 3)) : x;
          if (!list.some((h) => Math.abs(h.x - at) < w * 0.6)) list.push({ x: at, y: y + rng.range(-0.12, 0.12) * w * 0.6 });
        }
        list.sort((p, q) => p.y - q.y);
        list.forEach((h, n) => {
          // (a tree now and then, behind it and beside it)
          if (rng.chance(0.55)) bushy(b, h.x + w * rng.range(0.3, 0.7), h.y - w * 0.1, w * rng.range(0.2, 0.34), rng.chance(0.4) ? A.pink : A.green, n + 11);
          if (!rng.chance(0.07)) house(b, h.x, h.y, Math.round(w * rng.range(0.84, 1.16)), 3000 + k * 1000 + i * 131 + n, A, smoke);
          if (rng.chance(0.34)) bushy(b, h.x + w * rng.range(-0.5, 0.5), h.y + w * 0.06, w * rng.range(0.12, 0.2), rng.chance(0.34) ? A.pink : A.green, n + 31);
        });
        // the market: awnings, along the road, about halfway up it
        if (k === 1) for (const s of [-1, 1]) for (let j = 0; j < 3; j++) {
          const aw = Math.round(w * 0.42), ax = Math.round(r.x + s * (r.half + aw * (0.4 + j * 1.05)) - aw / 2), ay = Math.round(y - aw * 0.55), cl = A.cloths[(j + i * 2 + (s > 0 ? 3 : 0)) % 5], st = Math.max(2, aw >> 2);
          for (let v = 0; v < aw * 0.5; v++) for (let u = 0; u < aw; u++) b.set(ax + u + PAD, ay + v - TOWN.y, v > aw * 0.4 && u % st === st - 1 ? A.dark[1] : (Math.floor(u / st) & 1 ? A.walls[0][5] : cl[v < 2 ? 3 : 2]));
          for (let v = Math.round(aw * 0.5); v < aw * 0.62; v++) for (const u of [1, aw - 2]) b.set(ax + u + PAD, ay + v - TOWN.y, A.timber[3]);
        }
        // lamps, down both sides of the road
        for (const s of [-1, 1]) if (r.half > 6) {
          const lx = Math.round(r.x + s * (r.half - 1)) + PAD, lh = Math.round(w * 0.36), ly = Math.round(y) - TOWN.y;
          for (let v = 0; v < lh; v++) b.set(lx, ly - v, A.dark[0]);
          for (let v = 0; v < Math.max(2, w / 14); v++) for (let u = 0; u < Math.max(1, w / 20); u++) b.set(lx + u - (u >> 1), ly - lh - v, A.lit[4]);
        }
      });
      return { canvas: b.toCanvas(), smoke };
    });
  }

  // =================================================================================================================
  // the sky
  // =================================================================================================================

  const HEAVEN = [[0, '#58adcb'], [0.2, '#7cc6d4'], [0.42, '#aadfd4'], [0.62, '#d6eec8'], [0.8, '#f5f3c4'], [1, '#fff3c8']];

  /** The light over it: w x h, the sun at [x, y] in it; so many px round it all glare. */
  function sky(w, h, sun, reach) {
    return kept('sky' + [w, h, sun, reach], () => {
      const b = new PixelBuffer(w, h), N = 30, M = 9, white = '#fffdea', lut = [];
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        let k = 1;
        while (HEAVEN[k][0] < t) k++;
        const [t0, c0] = HEAVEN[k - 1], [t1, c1] = HEAVEN[k], c = Color.mix(c0, c1, (t - t0) / (t1 - t0));
        lut.push(Array.from({ length: M + 1 }, (_, j) => C(Color.mix(c, white, (j / M) * 0.94))));
      }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const d = Math.hypot(x - sun[0], (y - sun[1]) * 1.12) / reach, t = (y / h) * N, g = Math.max(0, 1 - d) ** 1.7 * M, q = bayer(x, y);
        b.set(x, y, lut[Math.min(N, Math.floor(t) + (t % 1 > q ? 1 : 0))][Math.min(M, Math.floor(g) + (g % 1 > q ? 1 : 0))]);
      }
      return b.toCanvas();
    });
  }

  /** Clouds, heaped up: list [{ x, y (its flat bottom), w }], the sun off to the side `side` of them (1: the right). */
  function clouds(w, h, seed, list, side = 1) {
    return kept('clouds' + [w, h, seed], () => {
      const b = new PixelBuffer(w, h), R = ramp('#9fcfd2', '#bfe1da', '#dcefde', '#f3f6e2', '#fffdf0', '#ffffff');
      list.forEach((c, i) => {
        const rng = new Utils.Random(seed * 31 + i), n = 9 + Math.round(c.w / 14), puffs = [];
        for (let j = 0; j < n; j++) {
          const u = rng.range(-1, 1), up = (1 - u * u) * rng.range(0.1, 1), r = c.w * (0.1 + 0.13 * (1 - Math.abs(u))) * rng.range(0.8, 1.2);
          puffs.push({ x: c.x + (u * c.w) / 2, y: c.y - up * c.w * 0.3 - r * 0.4, r });
        }
        puffs.sort((p, q) => p.y - q.y);
        for (const p of puffs) for (let y = Math.floor(p.y - p.r); y <= p.y + p.r; y++) for (let x = Math.floor(p.x - p.r * 1.15); x <= p.x + p.r * 1.15; x++) {
          const u = (x - p.x) / (p.r * 1.15), v = (y - p.y) / p.r, d = u * u + v * v;
          if (d > 0.94 + (noise(x * 0.22, y * 0.22, seed) - 0.5) * 0.3) continue;
          const low = clamp((y - (c.y - c.w * 0.1)) / (c.w * 0.12), 0, 1); // (its bottom: thinning out into the air)
          if (y > c.y || low * 0.94 > bayer(x, y) + 0.3) continue;
          b.set(x, y, shade(R, 0.66 + u * side * 0.26 - v * 0.34 - low * 0.3 + (noise(x * 0.12, y * 0.12, seed + 3) - 0.5) * 0.3, x, y));
        }
      });
      return b.toCanvas();
    });
  }

  NT.CastleView = {
    TOP, UNDER, MID, FEET, SIZE, PAD, TOWN,
    castle, town, road, sky, clouds,
    clear: () => cache.clear(),
  };
})(window.NT);
