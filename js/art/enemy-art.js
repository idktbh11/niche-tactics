/*
 * Art for the breakout: the facility's security robots (painted per pose and
 * cached), the bulkhead door you break (four damage stages), the security
 * shutters and the blast door, and loose bits (the door slab tumbling, a
 * dropped rifle, robot scrap).
 *
 * The robot faces right in its cell: treads on the bottom row (FOOT), the
 * body centered on CX. Poses: rest, windup, strike, dormant, rev, hurt.
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer } = NT;
  const C = (h) => Color.toInt(h);
  const ramp = (hex, dark = 2, light = 2, step = 0.08) => Color.ramp(hex, dark, light, step).map(C);

  // --- the security robot ---------------------------------------------------------------

  const BOT = { W: 48, H: 48, CX: 22, FOOT: 46 };
  const EYES = { off: '#3a3f4c', scan: '#ffb04a', red: '#ff3a2a', hit: '#ffffff' };
  // where the front arm's elbow and clamp go in each pose (from the body's center line)
  const ARMS = {
    rest: { e: [3, 29], h: [6, 33], be: [-2, 29], bh: [0, 33] },
    windup: { e: [-4, 25], h: [-9, 22], be: [-5, 28], bh: [-8, 31] },
    strike: { e: [8, 23], h: [16, 23], be: [-5, 27], bh: [-8, 30] },
    dormant: { e: [2, 31], h: [5, 35], be: [-2, 31], bh: [1, 35] },
    rev: { e: [3, 27], h: [8, 26], be: [0, 27], bh: [4, 27] },
    hurt: { e: [-1, 26], h: [-4, 30], be: [-4, 26], bh: [-7, 29] },
  };

  function arm(b, sx, sy, e, h, cols, prong, joint) {
    b.limb(sx, sy, e[0], e[1], 3, [cols[1], cols[2]]);
    b.limb(e[0], e[1], h[0], h[1], 3, [cols[2], cols[3]]);
    b.rect(sx - 1, sy - 1, 3, 3, joint); // shoulder
    b.rect(e[0] - 1, e[1] - 1, 3, 3, joint); // elbow
    // a two-pronged stun clamp, pointing the way the forearm does
    const dx = h[0] - e[0], dy = h[1] - e[1], d = Math.hypot(dx, dy) || 1;
    const ux = dx / d, uy = dy / d, nx = -uy, ny = ux;
    for (const side of [-1, 1]) {
      for (let k = 0; k <= 3; k++) {
        const x = Math.round(h[0] + ux * (k + 1) + nx * side * (k < 1 ? 1 : 2));
        const y = Math.round(h[1] + uy * (k + 1) + ny * side * (k < 1 ? 1 : 2));
        b.set(x, y, k === 3 ? prong : cols[1]);
      }
    }
  }

  /** p: { pose, lean (-2..3), tread (0..2), eye ('off' | 'scan' | 'red' | 'hit'), look (0..2, where the eye sits in the visor), cracked } */
  function paintBot(p) {
    const b = new PixelBuffer(BOT.W, BOT.H);
    // steel body, a safety-yellow head and joints (it's maintenance equipment), black treads
    const shell = ramp('#646c7e', 2, 2, 0.08), paint = ramp('#d9a321', 2, 2, 0.08), dark = ramp('#2a2d36', 1, 3, 0.08), trim = ramp('#c9a227', 1, 1, 0.1);
    const F = BOT.FOOT, cx = BOT.CX;
    const A = ARMS[p.pose] || ARMS.rest;
    const drop = p.pose === 'dormant' ? 3 : 0; // slumped in its dock
    const up = b; // the upper body is drawn straight, then sheared by lean below
    // back arm (behind everything)
    arm(up, cx - 1, 23 + drop, [cx + A.be[0], A.be[1] + drop], [cx + A.bh[0], A.bh[1] + drop], [dark[0], dark[1], dark[2], dark[3]], trim[0], paint[0]);
    // the turret ring between the body and the treads
    up.rect(cx - 5, 35, 11, 5, dark[1]);
    up.hline(cx - 5, cx + 5, 35, dark[3]);
    // torso: a riveted box with a vent, a status light and a hazard band
    const ty = 20 + drop;
    up.rect(cx - 9, ty, 19, 15, shell[2]);
    up.hline(cx - 8, cx + 8, ty, shell[4]);
    up.vline(cx - 9, ty + 1, ty + 14, shell[3]);
    up.vline(cx + 9, ty + 1, ty + 14, shell[0]);
    up.hline(cx - 9, cx + 9, ty + 14, shell[0]);
    for (let y = ty + 3; y <= ty + 7; y += 2) up.hline(cx - 6, cx - 1, y, dark[0]);
    for (let x = cx - 9; x <= cx + 9; x++) for (let y = ty + 11; y <= ty + 13; y++) up.set(x, y, ((x + y) >> 1) % 2 ? trim[1] : dark[0]);
    for (const [rx, ry] of [[cx - 7, ty + 2], [cx + 7, ty + 2], [cx - 7, ty + 9], [cx + 7, ty + 9]]) up.set(rx, ry, shell[4]);
    const lamp = p.eye === 'off' ? C('#3a2a2a') : p.eye === 'red' ? C('#ff3a2a') : p.eye === 'hit' ? C('#ffffff') : C('#ffb04a');
    up.rect(cx + 3, ty + 3, 3, 2, dark[0]);
    up.rect(cx + 4, ty + 3, 2, 2, lamp);
    if (p.cracked) {
      // a crack across the chest and a scorch mark
      up.line(cx - 3, ty + 1, cx, ty + 5, dark[0]);
      up.line(cx, ty + 5, cx - 2, ty + 9, dark[0]);
      up.line(cx + 6, ty + 6, cx + 8, ty + 10, dark[0]);
      up.dither(cx + 1, ty + 6, 6, 4, C('#1b1d24'), 0.5, true);
    }
    // neck and head: a squat helmet with a visor slit sticking out the front
    const hy = 8 + drop * 2;
    up.rect(cx - 2, hy + 9, 5, ty - hy - 9, dark[1]);
    up.rect(cx - 7, hy + 1, 15, 9, paint[2]);
    up.hline(cx - 6, cx + 6, hy, paint[3]);
    up.hline(cx - 6, cx + 6, hy + 1, paint[4]);
    up.vline(cx - 7, hy + 2, hy + 9, paint[3]);
    up.vline(cx + 7, hy + 2, hy + 8, paint[1]);
    up.hline(cx - 6, cx + 7, hy + 10, paint[0]);
    up.rect(cx - 6, hy + 2, 2, 2, dark[1]); // a stencilled number on the side
    up.set(cx - 6, hy + 4, dark[1]);
    up.rect(cx - 4, hy + 4, 13, 4, dark[0]); // visor
    up.hline(cx - 4, cx + 8, hy + 4, dark[2]);
    const ex = cx + 1 + (p.look || 0) * 2;
    up.rect(ex, hy + 5, 3, 2, C(EYES[p.eye] || EYES.scan));
    if (p.eye !== 'off') up.set(ex + 1, hy + 5, C('#ffffff'));
    // antenna
    up.vline(cx - 4, hy - 5, hy - 1, dark[2]);
    up.set(cx - 4, hy - 6, C(p.eye === 'off' ? '#5a2a2a' : '#ff4a3a'));
    // front arm (lighter than the body, so it reads in front of it)
    arm(up, cx + 1, 23 + drop, [cx + A.e[0], A.e[1] + drop], [cx + A.h[0], A.h[1] + drop], [shell[1], shell[2], shell[3], shell[4]], trim[2], paint[3]);
    // shear the upper body by the lean (the treads stay planted)
    const lean = p.lean || 0;
    if (lean) {
      const src = b.data.slice();
      for (let y = 0; y < 40; y++) {
        const shift = Math.round((lean * (40 - y)) / 30);
        for (let x = 0; x < BOT.W; x++) b.data[y * BOT.W + x] = 0;
        for (let x = 0; x < BOT.W; x++) {
          const c = src[y * BOT.W + x];
          if (c && x + shift >= 0 && x + shift < BOT.W) b.data[y * BOT.W + x + shift] = c;
        }
      }
    }
    // treads: a rounded belt with three wheels; the teeth move with the phase
    const tx0 = cx - 11, tx1 = cx + 11;
    b.rect(tx0 + 1, F - 6, tx1 - tx0 - 1, 7, dark[1]);
    b.vline(tx0, F - 5, F - 1, dark[1]);
    b.vline(tx1, F - 5, F - 1, dark[1]);
    b.hline(tx0 + 1, tx1 - 1, F - 6, dark[3]);
    b.hline(tx0 + 1, tx1 - 1, F, dark[0]);
    const ph = p.tread || 0;
    for (let x = tx0 + 1 + ph; x < tx1; x += 3) {
      b.set(x, F - 6, dark[4]);
      b.set(tx1 + tx0 - x, F, dark[2]);
    }
    for (const wx of [cx - 7, cx, cx + 7]) {
      b.ellipse(wx + 0.5, F - 2.5, 2.4, 2.4, shell[1]);
      b.set(wx, F - 3, shell[4]);
      const spoke = [[1, 0], [0, 1], [-1, 0], [0, -1]][ph % 4];
      b.set(wx + spoke[0], F - 3 + spoke[1], dark[0]);
    }
    b.outline((n) => Color.darkenInt(n, 0.42));
    return b;
  }

  const botCache = new Map();
  /** A robot frame: { canvas, white } for a pose spec (see paintBot), facing right or left. */
  function bot(p, facing) {
    const key = [p.pose, p.lean || 0, p.tread || 0, p.eye, p.look || 0, p.cracked ? 1 : 0, facing].join('|');
    let f = botCache.get(key);
    if (!f) {
      let canvas = paintBot(p).toCanvas();
      if (facing < 0) canvas = NT.Sprite.flip(canvas);
      f = { canvas, white: NT.Sprite.silhouette(canvas, '#ffffff'), ax: facing < 0 ? BOT.W - 1 - BOT.CX : BOT.CX, ay: BOT.FOOT };
      botCache.set(key, f);
    }
    return f;
  }

  /** The head and an arm, for the scrap a robot leaves when it blows up. */
  function botParts() {
    const full = paintBot({ pose: 'rest', eye: 'off', tread: 0 });
    const cut = (x0, y0, w, h) => {
      const b = new PixelBuffer(w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) b.data[y * w + x] = full.data[(y0 + y) * BOT.W + x0 + x];
      return b.toCanvas();
    };
    return { head: cut(BOT.CX - 9, 1, 19, 19), arm: cut(BOT.CX + 1, 22, 13, 15), tread: cut(BOT.CX - 12, BOT.FOOT - 7, 25, 8) };
  }

  // --- the bulkhead door ---------------------------------------------------------------------

  const SLAB = { W: 24, H: 66 };

  /** The door in the training room's bulkhead. stage 0..3: fine, dented, cracked, barely hanging on. */
  function paintSlab(stage) {
    const W = SLAB.W, H = SLAB.H;
    const b = new PixelBuffer(W, H);
    const steel = ramp('#5f687e', 2, 2, 0.08);
    const ink = C('#1b1d24');
    b.rect(0, 0, W, H, steel[2]);
    b.rect(3, 3, W - 6, H - 6, steel[1]);
    b.hline(0, W - 1, 0, steel[4]);
    b.vline(0, 1, H - 1, steel[3]);
    b.vline(W - 1, 1, H - 1, steel[0]);
    b.hline(1, W - 1, H - 1, steel[0]);
    b.hline(3, W - 4, 3, steel[0]);
    b.vline(3, 3, H - 4, steel[0]);
    // ribs
    for (const r of [13, 30, 52]) {
      b.rect(2, r, W - 4, 3, steel[2]);
      b.hline(2, W - 3, r, steel[4]);
      b.hline(2, W - 3, r + 2, steel[0]);
    }
    // a small wired-glass window
    b.rect(7, 5, 10, 6, C('#0d1418'));
    b.dither(7, 5, 10, 6, C('#1f3a44'), 0.4);
    b.line(8, 9, 11, 6, C('#5a8a98'));
    b.hline(7, 16, 4, steel[0]);
    // hazard band
    for (let x = 2; x < W - 2; x++) for (let y = 40; y <= 45; y++) b.set(x, y, ((x + y) >> 2) % 2 ? C('#c9a227') : ink);
    // rivets down both edges
    for (let y = 6; y < H - 4; y += 8) {
      b.set(1, y, steel[4]);
      b.set(W - 2, y, steel[4]);
    }
    // the sticky note: "coming soon(ish)"
    if (stage < 3) {
      const paper = C('#e4b43c'), scrawl = C('#7a4a1a');
      const h = stage >= 2 ? 4 : 7;
      b.rect(8, 20, 8, h, paper);
      b.hline(9, 14, 22, scrawl);
      if (h > 5) b.hline(9, 12, 24, scrawl);
      if (stage >= 2) b.line(8, 23, 15, 25, paper); // torn, hanging by a corner
      else b.set(15, 26, C('#c9922c'));
    }
    // a dent: dark where the light can't get in, its far rim catching the light
    const dent = (x, y, rx, ry) => {
      b.ellipse(x, y, rx, ry, steel[0]);
      b.ellipse(x + 0.7, y + 0.7, Math.max(1, rx - 1), Math.max(1, ry - 1), steel[1]);
      for (let a = 0.1; a < 1.7; a += 0.2) b.set(Math.round(x + Math.cos(a) * rx), Math.round(y + Math.sin(a) * ry), steel[4]);
    };
    if (stage >= 1) {
      dent(7, 35, 3.6, 2.8);
      dent(16, 57, 3.2, 2.5);
      dent(16, 22, 2.4, 2);
      b.line(12, 16, 18, 20, steel[4]);
      b.line(4, 46, 9, 50, steel[4]);
      b.line(5, 47, 9, 51, steel[0]);
    }
    if (stage >= 2) {
      dent(15, 36, 3.5, 3);
      dent(6, 25, 2.5, 2);
      b.line(4, 18, 9, 27, ink);
      b.line(9, 27, 7, 33, ink);
      b.line(18, 46, 21, 51, ink);
      // the top corner bent back
      for (let y = 0; y < 4; y++) for (let x = W - 5 + y; x < W; x++) b.set(x, y, 0);
      b.line(W - 5, 0, W - 1, 4, steel[4]);
    }
    if (stage >= 3) {
      // caved in the middle, torn open, wires hanging out
      b.ellipse(12, 33, 6.5, 8, steel[0]);
      b.ellipse(12, 33, 4.5, 6, ink);
      b.ellipse(10.5, 31, 1.5, 2, C('#0a0b0f'));
      b.line(6, 26, 3, 20, ink);
      b.line(18, 26, 21, 18, ink);
      b.line(17, 41, 21, 48, ink);
      b.line(7, 41, 4, 49, ink);
      for (const [x, y, c] of [[10, 36, '#e2483c'], [11, 37, '#e2483c'], [13, 37, '#e4b43c'], [13, 38, '#e4b43c'], [14, 36, '#3f7cf0'], [15, 37, '#3f7cf0']]) b.set(x, y, C(c));
      b.line(4, 60, 9, 55, steel[4]);
    }
    b.outline((n) => Color.darkenInt(n, 0.45));
    return b.toCanvas();
  }

  const slabs = [];
  function slab(stage) {
    if (!slabs[stage]) {
      const canvas = paintSlab(stage);
      slabs[stage] = { canvas, white: NT.Sprite.silhouette(canvas, '#ffffff') };
    }
    return slabs[stage];
  }

  /** A canvas turned by `deg` around its middle (nearest-neighbour), for things tumbling through the air. */
  function rotated(src, deg) {
    const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
    const w = src.width, h = src.height;
    const W = Math.ceil(Math.abs(w * c) + Math.abs(h * s)), H = Math.ceil(Math.abs(w * s) + Math.abs(h * c));
    // read the pixels from a CPU-side copy (reading back from the source canvas itself is slow)
    const copy = NT.Sprite.canvas(w, h);
    const cctx = copy.getContext('2d', { willReadFrequently: true });
    cctx.drawImage(src, 0, 0);
    const from = cctx.getImageData(0, 0, w, h).data;
    const out = NT.Sprite.canvas(W, H);
    const octx = out.getContext('2d');
    const img = octx.createImageData(W, H);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const u = x + 0.5 - W / 2, v = y + 0.5 - H / 2;
        const sx = Math.floor(u * c + v * s + w / 2), sy = Math.floor(-u * s + v * c + h / 2);
        if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
        const si = (sy * w + sx) * 4, di = (y * W + x) * 4;
        img.data[di] = from[si];
        img.data[di + 1] = from[si + 1];
        img.data[di + 2] = from[si + 2];
        img.data[di + 3] = from[si + 3];
      }
    }
    octx.putImageData(img, 0, 0);
    return out;
  }

  /** The broken door slab, tipping over: frames from upright (0) to flat on its back (90), every 15 degrees. */
  let slabTumble = null;
  function tumble() {
    if (!slabTumble) slabTumble = [0, 15, 30, 45, 60, 75, 90].map((deg) => rotated(slab(3).canvas, deg));
    return slabTumble;
  }

  // --- shutters ------------------------------------------------------------------------------

  /** A security shutter (kind 'gate', 18 wide) or the blast door to the main hallway ('blast', 32 wide), h tall. */
  function paintShutter(kind, h) {
    const blast = kind === 'blast';
    const W = blast ? 32 : 18;
    const b = new PixelBuffer(W, h);
    const steel = ramp(blast ? '#4f566a' : '#59617a', 2, 2, 0.08);
    const ink = C('#15161c'), hz = C('#c9a227');
    b.rect(0, 0, W, h, steel[2]);
    if (!blast) {
      // slats
      for (let y = 2; y < h; y += 6) {
        b.hline(0, W - 1, y, steel[0]);
        b.hline(0, W - 1, y + 1, steel[3]);
      }
      for (let x = 0; x < W; x++) for (let y = h - 12; y < h - 3; y++) b.set(x, y, ((x + y) >> 2) % 2 ? hz : ink);
      b.rect(6, h - 18, 6, 2, steel[4]); // handle
    } else {
      // heavy plates, a column of rivets, chevrons across the middle
      for (let y = 0; y < h; y += 40) {
        b.hline(0, W - 1, y, steel[0]);
        b.hline(0, W - 1, y + 1, steel[4]);
      }
      b.vline(W / 2, 0, h - 1, steel[0]);
      b.vline(W / 2 + 1, 0, h - 1, steel[3]);
      for (let y = 6; y < h; y += 10) {
        b.set(3, y, steel[4]);
        b.set(W - 4, y, steel[4]);
      }
      const mid = Math.round(h * 0.55);
      for (let k = 0; k < 4; k++) {
        const y0 = mid - 30 + k * 16;
        for (let x = 1; x < W - 1; x++) {
          const d = Math.abs(x - W / 2);
          for (let t = 0; t < 6; t++) b.set(x, y0 + Math.round(d * 0.6) + t, t < 3 ? hz : ink);
        }
      }
      for (let x = 0; x < W; x++) for (let y = h - 14; y < h - 2; y++) b.set(x, y, ((x + y) >> 2) % 2 ? hz : ink);
    }
    b.vline(0, 0, h - 1, steel[4]);
    b.vline(W - 1, 0, h - 1, steel[0]);
    b.outline((n) => Color.darkenInt(n, 0.4));
    return b.toCanvas();
  }

  const shutters = new Map();
  function shutter(kind, h) {
    const key = kind + h;
    if (!shutters.has(key)) shutters.set(key, paintShutter(kind, h));
    return shutters.get(key);
  }

  // --- loose bits ------------------------------------------------------------------------

  let rifleSprite = null;
  /** A guard's rifle lying on its own (when they drop it). */
  function rifle() {
    if (!rifleSprite) {
      const b = new PixelBuffer(24, 9);
      NT.Weapons.draw(b, 'guardRifle', { a: 0 }, [8, 5], null, false);
      b.outline((n) => Color.darkenInt(n, 0.4));
      rifleSprite = b.toCanvas();
    }
    return rifleSprite;
  }

  let parts = null;
  NT.EnemyArt = {
    BOT, SLAB, bot, slab, tumble, shutter, rifle, rotated,
    parts: () => parts || (parts = botParts()),
  };
})(window.NT);
