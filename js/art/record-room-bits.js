/*
 * What moves in the record room (js/world/record-room.js), drawn in code. The room itself is js/art/record-room-art.js.
 *
 *   the speakers   woofer(k), tweeter(k): their cones, k of the way out at you (0 to CONE)
 *   the armchair   chair(), its back to you; listener(way, blink): who's in it - you, by the look of it - from behind
 *                  ('back'), looking up at the sleeves ('up'), or round at whoever's just come in ('you')
 *   the cat        cat(k, tail) asleep on the rug, breathing (k: 0-1), the end of its tail going; catUp(blink), awake
 *   overhead       bulb(k) (0 off, 1 on, 2 bright), ball(k) (the mirror ball, k of BALL turns)
 *   the light      ring(r, colour) (off a woofer), spot(w, colour) (off the ball)
 *   tag(lines, way) the card under a sleeve: 'plain', 'lit' (the one you're on), 'on' (the one that's playing)
 *
 * NT.RecordRoomBits. Everything's made once and kept.
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer, Utils } = NT;
  const C = (h) => Color.toInt(h);
  const { clamp, hash2 } = Utils;
  const bayer = PixelBuffer.bayer;
  const ramp = (...a) => a.map(C);
  const { SPEAKER, ramps, shade, kept } = NT.RecordRoomArt;
  const { BLACK, BRASS, STEEL } = ramps;
  const INK = C('#1b1420');

  // --- the speakers ----------------------------------------------------------------------------------------

  const CONE = 5;
  const PULP = ramp('#2a1a12', '#53351f', '#83582f', '#b98845', '#e0b768', '#f6dea0');
  const RUBBER = ramp('#07060a', '#131119', '#25212d', '#403a4a', '#6a6276');

  /** A cone, k steps out: the roll round it, the cone (hollow: the light's on the far side of it), the cap (which isn't). */
  function cone(r, k, cap, body, dome) {
    const b = new PixelBuffer(r * 2 + 1, r * 2 + 1), out = k / CONE;
    for (let y = 0; y <= r * 2; y++) for (let x = 0; x <= r * 2; x++) {
      const u = (x - r) / r, v = (y - r) / r, d = Math.hypot(u, v);
      if (d > 1.01) continue;
      const nx = d ? u / d : 0, ny = d ? v / d : 0, toLight = -(nx * 0.45 + ny * 0.8), c = cap + out * 0.05;
      if (d > 0.82) {
        const p = (d - 0.82) / 0.18, roll = Math.sin(p * Math.PI);
        b.set(x, y, shade(RUBBER, 0.16 + roll * (0.3 + out * 0.16) + (p - 0.5) * toLight * 0.7, x, y));
      } else if (d > c) {
        const p = (d - c) / (0.82 - c), rib = Math.abs(((d * r) / 3.4) % 1 - 0.5) < 0.16 ? -0.09 : 0;
        b.set(x, y, shade(body, 0.2 + p * 0.3 + out * 0.2 - toLight * 0.24 * (1 - out * 0.5) + rib, x, y));
      } else {
        const p = d / c, lit = 0.5 + toLight * p * 0.46 + (1 - p) * 0.16 + out * 0.16;
        b.set(x, y, p > 0.9 ? body[0] : shade(dome, lit, x, y));
      }
    }
    return b.toCanvas();
  }

  const woofer = (k) => kept('woofer' + k, () => cone(SPEAKER.woofer[2], k, 0.32, PULP, ramp('#1a1620', '#2e2836', '#4c4458', '#7c7288', '#b8b0c0')));
  const tweeter = (k) => kept('tweeter' + k, () => cone(SPEAKER.tweeter[2], k, 0.52, ramp('#14111a', '#221e2a', '#383242', '#554d60'), STEEL.slice(1)));

  /** The push of air off a woofer: a thin ring, r px out. */
  const ring = (r, hex) => kept('ring' + r + hex, () => {
    const b = new PixelBuffer(r * 2 + 3, r * 2 + 3), c = C(hex);
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
      const d = Math.abs(Math.hypot(x - r - 1, y - r - 1) - r);
      if (d < 0.6 || (d < 1.4 && bayer(x, y) < 0.3)) b.set(x, y, c);
    }
    return b.toCanvas();
  });

  // --- the armchair, and who's in it -----------------------------------------------------------------------

  const CHAIR = { w: 124, h: 112 };
  const VELVET = ramp('#06141a', '#0d252c', '#163c42', '#23585a', '#347874', '#54a094', '#8cc8b4');

  const chair = () => kept('chair', () => {
    const { w, h } = CHAIR, b = new PixelBuffer(w, h), f = NT.FilmKit.noise2;
    // the arms, out either side, then the back over them, rounded at the top, wings turning in
    const top = (u) => 6 + 9 * Math.pow(Math.abs(u), 3.4);
    for (let y = 40; y < h; y++) for (let x = 0; x < w; x++) {
      const u = (x + 0.5 - w / 2) / (w / 2), arm = Math.abs(u) > 0.76;
      if (!arm || (y < 46 && (Math.abs(u) - 0.88) ** 2 / 0.0145 + (y - 46) ** 2 / 36 > 1)) continue;
      const p = (Math.abs(u) - 0.88) / 0.12;
      b.set(x, y, shade(VELVET, 0.36 - p * p * 0.18 - (u > 0 ? 0.1 : 0) + (46 - y) * 0.03 + (f(x * 0.2, y * 0.3, 5) - 0.5) * 0.16, x, y));
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = (x + 0.5 - w / 2) / (w * 0.42);
      if (Math.abs(u) > 1 || y < top(u)) continue;
      const d = y - top(u), edge = Math.min(d, (1 - Math.abs(u)) * w * 0.42);
      let l = 0.4 - u * 0.12 + Math.exp(-d / 7) * 0.4 - Math.max(0, d - 50) * 0.003;
      l += (f(x * 0.16, y * 0.24, 8) - 0.5) * 0.2 - Math.max(0, Math.abs(u) - 0.86) * 1.5;
      if (edge < 1) l = 0.9 - Math.abs(u) * 0.3;
      else if (edge > 3 && edge < 4.2) l -= 0.18; // (the piping's shadow)
      if (Math.abs(x - w / 2 + 0.5) < 1 && d > 5) l -= 0.16; // (the seam down the middle)
      b.set(x, y, shade(VELVET, l, x, y));
    }
    // brass nails round the edge of it
    for (let a = -0.9; a <= 0.9; a += 0.09) {
      const x = Math.round(w / 2 + a * w * 0.42 - 0.5), y = Math.round(top(a) + 7);
      b.set(x, y, BRASS[5]);
      b.set(x + 1, y + 1, BRASS[1]);
    }
    for (let y = 24; y < h; y += 5) for (const s of [-1, 1]) b.set(Math.round(w / 2 + s * w * 0.375 - 0.5), y, BRASS[4]);
    // the blanket from the frostlands, thrown over a corner
    const WOOL = ramp('#3c0e1c', '#641828', '#962a38', '#c44a4c', '#ec8a78');
    for (let y = 8; y < 62; y++) for (let x = 78; x < 114; x++) {
      const u = (x + 0.5 - w / 2) / (w * 0.42), hem = 52 + Math.sin(x * 0.4) * 2 - (x - 78) * 0.22;
      if (Math.abs(u) > 1.03 || y < top(Math.min(1, u)) - 2 || y > hem || x < 80 + Math.sin(y * 0.2) * 1.4) continue;
      const fold = Math.sin(x * 0.5 + y * 0.06), band = (y - 14) % 17 > 12;
      b.set(x, y, band && y > 16 ? shade(ramp('#8a7a5c', '#c8b68c', '#f4e8c8'), 0.5 + fold * 0.3, x, y) : shade(WOOL, 0.5 + fold * 0.2 + Math.exp(-(y - top(Math.min(1, u))) / 6) * 0.3, x, y));
    }
    for (let x = 80; x < 113; x += 2) {
      const hem = Math.round(52 + Math.sin(x * 0.4) * 2 - (x - 78) * 0.22);
      if (b.get(x, hem - 1)) b.vline(x, hem, hem + 3, C('#e4d4a8'));
    }
    b.outline(BLACK[0]);
    return b.toCanvas();
  });

  const HEAD = { w: 74, h: 62, x: 37, y: 54 }; // (x, y: the neck)
  const SKIN = ramp('#6e6688', '#a49cb8', '#d2ccdc', '#f0ecf2', '#ffffff');

  /** Whoever's in the chair: the head of them, in headphones. */
  const listener = (way = 'back', blink = false) => kept('listener' + way + blink, () => {
    const b = new PixelBuffer(HEAD.w, HEAD.h), cx = 37, cy = 30, rx = 24, ry = 22.5;
    const lit = (x, y) => 0.8 - ((x - cx) / rx) * 0.24 - ((y - cy) / ry) * 0.3 - (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2) * 0.12;
    b.rect(cx - 8, 48, 16, 14, SKIN[1]);
    for (let y = 0; y < HEAD.h; y++) for (let x = 0; x < HEAD.w; x++) {
      const u = (x + 0.5 - cx) / rx, v = (y + 0.5 - cy) / ry;
      if (u * u + v * v <= 1) b.set(x, y, shade(SKIN, lit(x, y), x, y));
    }
    // the eyes: round at you, or off up to the left, at the sleeves
    const eye = (x, y, w, h) => (blink ? b.rect(x, y + h - 2, w, 2, INK) : b.rect(x, y, w, h, INK));
    if (way === 'you') {
      eye(cx - 13, 25, 6, 8);
      eye(cx + 6, 25, 6, 8);
    } else if (way === 'up') {
      eye(cx - 22, 18, 3, 7);
      eye(cx - 13, 17, 5, 8);
    }
    b.outline(INK);
    // the headphones: the band over the top, a cup on each side (the near one bigger when the head's turned)
    for (let a = Math.PI * 1.04; a < Math.PI * 1.96; a += 0.012) for (let r = 0; r < 5; r++) {
      const x = cx + Math.cos(a) * (rx + 0.5 + r), y = cy - 1 + Math.sin(a) * (ry + 0.5 + r);
      b.set(x, y, r === 0 || r === 4 ? INK : shade(BLACK, 0.5 - Math.cos(a) * 0.24 - (r - 2) * -0.14, Math.floor(x), Math.floor(y)));
    }
    const CUP = ramp('#5c1826', '#93283a', '#c8424c', '#ec7a70');
    const cup = (x, w) => {
      for (let y = 20; y < 42; y++) for (let i = 0; i < w; i++) {
        const u = (i + 0.5 - w / 2) / (w / 2), v = (y + 0.5 - 31) / 11;
        if (Math.abs(u) ** 3 + Math.abs(v) ** 3 > 1) continue;
        const rim = Math.abs(u) ** 3 + Math.abs(v) ** 3 > 0.62;
        b.set(x + i, y, rim ? BLACK[1] : shade(CUP, 0.66 - v * 0.3 - u * 0.22, x + i, y));
      }
      b.vline(x + Math.round(w / 2) - 1, 26, 30, C('#ffc0b0'));
    };
    const side = way === 'up' ? [[7, 7], [53, 15]] : way === 'you' ? [[6, 12], [56, 12]] : [[5, 13], [56, 13]];
    for (const [x, w] of side) cup(x, w);
    return b.toCanvas();
  });

  // --- the cat ---------------------------------------------------------------------------------------------

  const FUR = ramp('#4a1e14', '#8a3e1e', '#c46a2c', '#e89a48', '#f8c878', '#fff0c8');
  const CAT = { w: 54, h: 30, x: 27, y: 29 }; // (x, y: the middle of it, along the bottom)

  function curled(b, breath) {
    // the back of it, going up and down; stripes over it
    for (let y = 8; y < 30; y++) for (let x = 6; x < 48; x++) {
      const u = (x + 0.5 - 28) / 19, v = (y + 0.5 - 29) / (15 + breath * 0.9);
      if (v > 0 || u * u + v * v > 1) continue;
      const stripe = Math.sin((x + y * 0.5) * 0.85 + Math.sin(y * 0.5)) > 0.5 && v < -0.24;
      b.set(x, y, shade(FUR, 0.62 - u * 0.14 - v * 0.24 - (stripe ? 0.32 : 0) - (y > 26 ? 0.16 : 0), x, y));
    }
  }

  function catHead(b, cx, cy, awake, blink) {
    for (const s of [-1, 1]) b.poly([[cx + s * 8.6, cy - 2], [cx + s * 7.6, cy - 11], [cx + s * 1.6, cy - 6]].sort((p, q) => p[0] - q[0]), FUR[3]);
    for (const s of [-1, 1]) b.line(cx + s * 6.4, cy - 7, cx + s * 5.4, cy - 5, C('#e88a7a'));
    b.ellipse(cx, cy, 9, 7, FUR[3]);
    for (let y = cy - 7; y <= cy + 7; y++) for (let x = cx - 9; x <= cx + 9; x++) {
      if (((x + 0.5 - cx) / 9) ** 2 + ((y + 0.5 - cy) / 7) ** 2 <= 1) b.set(x, y, shade(FUR, 0.72 - (y - cy) * 0.03 - ((Math.abs(x - cx) === 0 || Math.abs(x - cx) === 3) && y < cy - 3 ? 0.36 : 0), x, y));
    }
    b.ellipse(cx, cy + 3, 4.4, 3, FUR[5]);
    b.set(cx, cy + 1, C('#d8646a'));
    b.set(cx - 1, cy + 1, C('#d8646a'));
    if (awake && !blink) for (const x of [cx - 6, cx + 3]) {
      b.rect(x, cy - 3, 3, 4, C('#c8e86a'));
      b.vline(x + 1, cy - 3, cy, INK);
    } else for (const x of [cx - 6, cx + 3]) {
      b.hline(x, x + 2, cy - 1, FUR[0]);
      if (!awake) b.set(x + 1, cy, FUR[0]);
    }
    for (const s of [-1, 1]) b.hline(cx + s * 7, cx + s * 11, cy + 3, FUR[5]);
  }

  function tail(b, k) {
    // round the front of it; the end of it lifts
    b.limb(46, 25, 40, 27, 4, FUR.slice(1, 5).reverse());
    b.limb(40, 27, 24, 27, 4, FUR.slice(1, 5).reverse());
    const [x, y] = [[17, 27], [16, 25], [17, 22]][k];
    b.limb(24, 27, x, y, 4, FUR.slice(1, 5).reverse());
    b.ellipse(x, y, 2.6, 2.4, FUR[5]);
  }

  const cat = (breath = 0, t = 0) => kept('cat' + breath + t, () => {
    const b = new PixelBuffer(CAT.w, CAT.h);
    curled(b, breath);
    catHead(b, 14, 21, false, false);
    tail(b, t);
    b.outline(C('#2a1016'));
    return b.toCanvas();
  });

  const catUp = (blink = false) => kept('catUp' + blink, () => {
    const b = new PixelBuffer(CAT.w, CAT.h);
    curled(b, 0);
    b.limb(17, 27, 16, 18, 9, FUR.slice(1, 5).reverse());
    catHead(b, 15, 13, true, blink);
    tail(b, 2);
    b.outline(C('#2a1016'));
    return b.toCanvas();
  });

  // --- overhead, and the light -------------------------------------------------------------------------------

  const bulb = (k) => kept('bulb' + k, () => {
    const b = new PixelBuffer(5, 7), cols = [['#3a2c30', '#5a4640', '#6e5a50'], ['#d8842c', '#ffc45c', '#fff0b8'], ['#ffb04a', '#ffe08c', '#ffffff']][k].map(C);
    b.template(['.kk..', '.kk..', 'abbb.', 'abcb.', 'abcb.', 'abbb.', '.aa..'], { k: BLACK[3], a: cols[0], b: cols[1], c: cols[2] });
    return b.toCanvas();
  });

  const BALL = 12;
  const ball = (k) => kept('ball' + k, () => {
    const r = NT.RecordRoomArt.ROOM.ball.r, b = new PixelBuffer(r * 2 + 2, r * 2 + 2), GLASS = ramp('#1a1830', '#3c3a62', '#6e70a0', '#a8b0d8', '#e4ecff', '#ffffff');
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
      const u = (x + 0.5 - r - 1) / r, v = (y + 0.5 - r - 1) / r;
      if (u * u + v * v > 1) continue;
      // which of its little mirrors this is: they go round, narrower toward the sides
      const lat = Math.floor((Math.asin(v) / Math.PI + 0.5) * 8), w = Math.sqrt(1 - v * v), lon = Math.floor((Math.asin(clamp(u / w, -1, 1)) / Math.PI + 0.5 + k / BALL / 6) * 12);
      const f = hash2(lat * 3.7 + 1, ((lon % 2) + 2) % 2 + lat) * 0.4 + hash2(lat, lon - Math.floor(k / 3)) * 0.42;
      b.set(x, y, shade(GLASS, 0.2 + f - u * 0.22 - v * 0.26, 0, 1));
    }
    return b.toCanvas();
  });

  /** One of the ball's lights, on whatever it lands on: w px across. */
  const spot = (w, hex) => kept('spot' + w + hex, () => {
    const h = Math.max(2, Math.round(w * 0.72)), b = new PixelBuffer(w, h), c = C(Color.mix(hex, '#ffffff', 0.35)), edge = ((c & 0xffffff) | 0x70000000) >>> 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const d = ((x + 0.5 - w / 2) / (w / 2)) ** 2 + ((y + 0.5 - h / 2) / (h / 2)) ** 2;
      if (d < 1.05) b.set(x, y, d < 0.5 ? c : edge);
    }
    return b.toCanvas();
  });

  // --- the cards under the sleeves ---------------------------------------------------------------------------

  const CARDS = {
    plain: { fill: '#c9b992', light: '#e4d7b2', shade: '#9c8a64', ink: '#2c2028' },
    lit: { fill: '#f4ecd8', light: '#fffaf0', shade: '#d9cba9', ink: '#1b1420' },
    on: { fill: '#ffcc4d', light: '#fff0b0', shade: '#d9962e', ink: '#1b1420' },
  };
  const tag = (lines, way = 'plain') => kept('tag' + lines.join('/') + way, () => {
    const font = NT.Fonts.small, k = CARDS[way], w = Math.max(30, ...lines.map((l) => font.measure(l) + 9)), h = lines.length * 9 + 4;
    const c = NT.Sprite.canvas(w, h + 2), ctx = c.getContext('2d');
    ctx.fillStyle = 'rgba(8, 5, 12, 0.5)';
    ctx.fillRect(1, 2, w - 1, h);
    NT.UITheme.frame(ctx, 0, 0, w, h, k.fill, { light: k.light, shade: k.shade });
    lines.forEach((l, i) => font.draw(ctx, l, Math.round(w / 2), 2 + i * 9, { color: k.ink, align: 'center' }));
    return c;
  });

  NT.RecordRoomBits = { CONE, CHAIR, HEAD, CAT, BALL, woofer, tweeter, ring, chair, listener, cat, catUp, bulb, ball, spot, tag };
})(window.NT);
