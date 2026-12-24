/*
 * The arcane dimension's creatures, drawn in code (what they do: js/game/play/arcane-foes.js).
 *
 *   mite       a mana mite: a gold tick the size of your hand, with a violet crystal on its back that it fills up with
 *              what it eats (barriers, mostly). Standing, scuttling, jumping, holding on (legs out: it's turned round
 *              the bubble, miteOn()), knocked about, dead on its back
 *   grimoire   a spellbook that's learned to fly. Its covers are its jaws (the pages make good teeth, and the ribbon
 *              bookmark's its tongue), with two eyes on top. Shut up to wide open, hurt, and dead (shut, on the ground)
 *   shardback  all claws and snout, with a back of crystal plates: standing, sniffing at the ground, walking, curling
 *              up, curled into a ball (rolling), seeing stars, raising a claw, swiping, knocked about, on its back
 *   watcher    an eye, floating: looking about, wide (it's seen you), half shut, shut, wincing, dead. The little
 *              crystals going round it are shard()s, drawn round it as it goes
 *   hat        a magician's top hat with something under it: sitting there (just a hat), peeking out, squashed and
 *              stretched (it hops), upside down (about to pull something out of it), knocked flat. hatOver(): turning
 *              over in the air
 *   rabbit     what came out of the hat: white, red eyes, not at all pleased about it. Sitting, hopping, kicking, hurt
 *   bits       rune(f) (the grimoire's), page(f) (its pages, loose), shard(k), dove(f) and bunch() (out of the hat: a
 *              dove, and a bunch of flowers)
 *
 * The turned ones (miteOn, hatOver) are painted, then turned pixel by pixel, and kept. Not turned as canvases: that means
 * reading each one back off the graphics card, which stalls the frame (a mite crawling round the barrier made dozens).
 *
 * Frames are the frostlands' kind ({ canvas, white, ax, ay }, painted facing right, cached per pose, flipped for facing
 * -1), made with the same tools: art(pose)[facing].
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer } = NT;
  const C = (h) => Color.toInt(h);
  const { frame, shadeAt, ball, limb, shadedPoly } = NT.FrostFoesArt.tools;
  const AA = NT.ArcaneArt;
  const ramp = (cols) => cols.map(C);

  const INK = C('#1b1420'), WHITE = C('#ffffff');
  const VIOLET = ramp(AA.CRYSTAL.violet), CYAN = ramp(AA.CRYSTAL.cyan), PINKS = ramp(AA.CRYSTAL.pink), BRASS = ramp(AA.CRYSTAL.gold);
  /** An eye that's had enough. */
  const cross = (b, x, y, c = INK) => {
    for (const [dx, dy] of [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]]) b.set(x + dx, y + dy, c);
  };

  // --- the mite --------------------------------------------------------------------------------

  const SHELL = ramp(['#2a1608', '#5a3410', '#93601a', '#cf9a2e', '#f6d062', '#fff4bc']);
  const BEADY = C('#ff3a5a');

  /** pose: { mode ('stand' | 'walk' | 'hop' | 'cling' | 'hurt' | 'dead'), step (0-3), full (0-2: how much it's had) } */
  function mite(pose) {
    const mode = pose.mode || 'stand', moves = mode === 'walk' || mode === 'cling';
    const step = moves ? (pose.step || 0) % 4 : 0, full = pose.full || 0;
    return frame('mite|' + mode + ',' + step + ',' + full, 22, 15, 11, 14, (b) => paintMite(b, mode, step, full));
  }

  function paintMite(b, mode, step, full) {
    const G = 14, cx = 10;
    if (mode === 'dead') {
      // on its back, legs in the air
      for (const [x, k] of [[-4, -1], [-1, 1], [2, -1], [5, 1]]) {
        b.line(cx + x, G - 4, cx + x + k, G - 7, SHELL[1]);
        b.set(cx + x + k * 2, G - 8, SHELL[2]);
      }
      ball(b, cx, G - 2.5, 6, 2.8, SHELL, 0.45);
      ball(b, cx + 6, G - 2, 2.2, 2, SHELL, 0.4);
      b.set(cx + 7, G - 3, INK);
      return;
    }
    const by = G - 5 + (mode === 'cling' ? 1 : 0) - (mode === 'hop' ? 2 : 0); // the middle of it
    // three legs a side (the far ones darker); walking, they go in threes
    const legs = (near) => {
      [-4, -1, 2].forEach((x, i) => {
        const s = i - 1, bx = cx + x + (near ? 0 : 1), col = near ? SHELL[2] : SHELL[0];
        let kx = bx + s * 2, ky = by + 1, fx = bx + s * 2 + (s === 0 ? (near ? 1 : -1) : s), fy = G;
        if (mode === 'walk') fx += (i + step + (near ? 0 : 1)) % 2 ? 1 : -1;
        else if (mode === 'hop') {
          kx = bx + s - 1;
          ky = by + 2;
          fx = bx + s - 2;
          fy = by + 3;
        } else if (mode === 'cling') {
          kx = bx + s * 3;
          ky = by;
          fx = bx + s * 4 + (near ? 0 : -1) + (step % 2 && i === 1 ? 1 : 0);
        } else if (mode === 'hurt') {
          kx = bx + s * 2;
          ky = by - 2;
          fx = bx + s * 3 + (near ? 1 : -1);
          fy = by - 4 + (i % 2);
        }
        b.line(bx, by + 2, kx, ky, col);
        b.line(kx, ky, fx, fy, col);
      });
    };
    legs(false);
    ball(b, cx - 1, by, 5.2, 3.2, SHELL, 0.62);
    for (const x of [cx - 4, cx]) for (let y = by - 2; y <= by + 2; y++) b.paint(x, y, SHELL[1]);
    ball(b, cx + 5, by + 0.5, 2.4, 2.1, SHELL, 0.5);
    // the crystal on its back (brighter, the more it's had)
    const gx = cx - 2, gy = by - 3, lit = [0.08, 0.2, 0.34][full];
    shadedPoly(b, [[gx, gy - 3], [gx + 2.5, gy], [gx, gy + 2], [gx - 2.5, gy]], (x, y) => shadeAt(VIOLET, 0.42 + lit + (x - gx) * 0.09 - (y - gy) * 0.07, x, y));
    b.set(gx + 1, gy - 1, full ? WHITE : VIOLET[5]);
    legs(true);
    b.set(cx + 8, by, SHELL[1]);
    b.set(cx + 8, by + 2, SHELL[1]);
    b.set(cx + 6, by - 1, mode === 'hurt' ? SHELL[0] : BEADY);
  }

  // --- the grimoire ----------------------------------------------------------------------------

  const LEATHER = ramp(['#250812', '#470f22', '#721a34', '#a02c44', '#cc4a58']);
  const PAGE = ramp(['#7a6a5c', '#b8a68a', '#e2d2b0', '#fff4da']);
  const MAW = C('#2a0a1c'), RIBBON = ramp(['#7a0e2a', '#c8264a', '#ff5a7a']), FANG = C('#fffaf0');
  const GOOGLY = ramp(['#b8b0c8', '#e8e4f0', '#ffffff']);
  // how far each cover's open (radians, top and bottom): shut, a crack, open, wide
  const OPEN = [[0.03, 0.03], [0.24, 0.14], [0.5, 0.3], [0.8, 0.46]];

  /** pose: { open (0 shut - 3 wide), hurt, blink, dead (shut, lying on the ground) }. Its feet (ax, ay): the bottom of it, shut. */
  function grimoire(pose) {
    const open = pose.dead ? 0 : pose.open || 0;
    const eyes = pose.dead ? 'dead' : pose.hurt ? 'hurt' : pose.blink ? 'blink' : 'open';
    return frame('book|' + open + ',' + eyes, 40, 44, 19, 28, (b) => paintBook(b, open, eyes));
  }

  function paintBook(b, open, eyes) {
    const px = 9, py = 23.5, L = 21, T = 4.5, [tt, tb] = OPEN[open];
    /** One half of it, a cover and its pages (sign -1: the top half, opening upward). */
    const half = (sign, th) => {
      const ux = Math.cos(th), uy = sign * Math.sin(th), nx = -Math.sin(th), ny = sign * Math.cos(th);
      const pts = [[px, py], [px + ux * L, py + uy * L], [px + ux * L + nx * T, py + uy * L + ny * T], [px + nx * T, py + ny * T]];
      shadedPoly(b, pts, (x, y) => {
        const rx = x + 0.5 - px, ry = y + 0.5 - py, s = (rx * ux + ry * uy) / L, d = (rx * nx + ry * ny) / T;
        if (d > 0.66) {
          if (s > 0.84) return shadeAt(BRASS, 0.6 - (sign > 0 ? 0.18 : 0) + (d - 0.66), x, y); // the corners
          return shadeAt(LEATHER, (sign < 0 ? 0.62 : 0.32) + (d - 0.8) * 0.5 - s * 0.1, x, y);
        }
        if (s > 0.95) return PAGE[1]; // the edges of the pages
        return Math.floor(d * T) % 2 ? PAGE[2] : PAGE[sign < 0 ? 3 : 2];
      });
      return { ux, uy, nx, ny };
    };
    const at = (h, s, out = 0) => [px + h.ux * L * s + h.nx * out, py + h.uy * L * s + h.ny * out];
    if (open > 0) {
      // the inside of its mouth
      b.poly([[px, py], [px + Math.cos(tt) * L, py - Math.sin(tt) * L], [px + Math.cos(tb) * L, py + Math.sin(tb) * L]], MAW);
    }
    const bot = half(1, tb), top = half(-1, tt);
    if (open > 0) {
      // teeth: page corners, sharpened
      for (const h of [top, bot]) {
        for (const s of [0.5, 0.64, 0.78, 0.92]) {
          const [x, y] = at(h, s, -1);
          b.set(x, y, FANG);
          if (open > 1) b.set(x - h.nx, y - h.ny, FANG);
        }
      }
      // its tongue (the ribbon bookmark), out over its bottom lip
      const [x0, y0] = at(bot, 0.4, -1), [x1, y1] = at(bot, 1.04, -0.5);
      b.line(x0, y0, x1, y1, RIBBON[1]);
      b.line(x0, y0 - 1, x1, y1 - 1, RIBBON[2]);
      const hx = Math.round(x1), hy = Math.round(y1), hang = 2 + open;
      b.vline(hx, hy, hy + hang, RIBBON[1]);
      b.vline(hx + 1, hy, hy + hang - 1, RIBBON[0]);
      b.set(hx + 1, hy + hang + 1, RIBBON[1]);
    } else {
      // (shut: just the end of the bookmark showing)
      const x = px + L + 1, y = Math.round(py);
      b.vline(x, y - 1, y + 3, RIBBON[1]);
      b.set(x + 1, y + 4, RIBBON[0]);
      if (eyes === 'dead') {
        b.hline(x + 1, x + 5, y + 4, RIBBON[1]);
        b.line(x - 3, y - 1, x + 2, y - 4, PAGE[3]); // (a page, come loose)
        b.line(x - 3, y, x + 2, y - 3, PAGE[2]);
      }
    }
    // the spine, with its bands
    ball(b, px - 0.5, py, 2.6, 5.4, LEATHER, 0.42);
    for (const dy of [-3, 2]) b.hline(px - 2, px, Math.round(py + dy), BRASS[3]);
    // eyes, on top (googly ones)
    for (const [s, r] of [[0.3, 2.3], [0.54, 2.6]]) {
      const [ex, ey] = at(top, s, T + r - 0.4), x = Math.round(ex - 0.5), y = Math.round(ey - 0.5);
      if (eyes === 'blink' || eyes === 'hurt') {
        ball(b, ex, ey, r, r, LEATHER, 0.55);
        b.hline(x - 1, x + 1, y + (eyes === 'hurt' ? 0 : 1), INK);
        if (eyes === 'hurt') b.set(x + 1, y - 1, INK);
        continue;
      }
      ball(b, ex, ey, r, r, GOOGLY, 0.82);
      if (eyes === 'dead') cross(b, x, y);
      else b.rect(x, y, 2, 2, INK);
    }
  }

  // --- the shardback ---------------------------------------------------------------------------

  const HIDE = ramp(['#16101e', '#2a2036', '#43365a', '#62527c', '#8a7aa2']);
  const NOSE = ramp(['#8a3a5a', '#d0688a', '#ffb0c4']);
  const CLAW = ramp(['#7a7890', '#d4d2e4', '#ffffff']);

  /** pose: { mode ('stand' | 'sniff' | 'walk' | 'tuck' | 'ball' | 'dizzy' | 'raise' | 'swipe' | 'hurt' | 'dead'), step } */
  function shardback(pose) {
    const mode = pose.mode || 'stand', step = pose.step || 0;
    const k = mode === 'walk' ? step % 4 : mode === 'ball' ? step % 6 : mode === 'dizzy' ? step % 2 : 0;
    return frame('shard|' + mode + ',' + k, 62, 40, 30, 39, (b) => paintShardback(b, mode, k));
  }

  /** Its back: crystal plates, a dark seam between each one (u: across it, -1 to 1). */
  function plate(u, dx, dy, d2, x, y) {
    const k = (u + 1) * 4, band = Math.floor(k);
    if (k - band < 0.16) return CYAN[1];
    return shadeAt(CYAN, 0.5 + (dx - dy) * 0.18 + (band % 2 ? 0.07 : -0.04) - d2 * 0.16, x, y);
  }

  /** A crystal sticking up out of it, at (x, y), leaning (lx, ly) out. */
  function spike(b, x, y, lx, ly, len) {
    const tip = [x + lx * len, y + ly * len];
    shadedPoly(b, [[x - ly * 1.8, y + lx * 1.8], tip, [x + ly * 1.8, y - lx * 1.8]], (px, py) => shadeAt(CYAN, 0.62 + (px - x) * 0.07 - (py - y) * 0.04, px, py));
    b.set(tip[0], tip[1], WHITE);
  }

  /** Rolled up: a ball of it (step: how far round it's turned, 20 degrees a step). */
  function shardBall(b, cx, cy, r, step) {
    const off = (step * Math.PI) / 9;
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
        const dx = (x + 0.5 - cx) / r, dy = (y + 0.5 - cy) / r, d2 = dx * dx + dy * dy;
        if (d2 > 1) continue;
        const k = (((Math.atan2(dy, dx) - off) / (Math.PI / 3)) % 6 + 6) % 6, band = Math.floor(k), f = k - band;
        if ((f < 0.13 || f > 0.95) && d2 > 0.06) b.set(x, y, CYAN[1]);
        else b.set(x, y, shadeAt(CYAN, 0.5 + (dx - dy) * 0.2 - d2 * 0.22 + (band % 2 ? 0.08 : -0.06), x, y));
      }
    }
    for (let i = 0; i < 3; i++) {
      const a = off + (i * Math.PI * 2) / 3 + Math.PI / 6, ca = Math.cos(a), sa = Math.sin(a);
      spike(b, cx + ca * (r - 1), cy + sa * (r - 1), ca, sa, 5);
    }
  }

  function paintShardback(b, mode, k) {
    const G = 39, cx = 29;
    if (mode === 'dead') {
      // on its back, legs in the air
      for (const [x, d] of [[-9, -1], [-5, 1], [5, -1], [9, 1]]) {
        limb(b, cx + x, G - 13, cx + x + d, G - 19, 3, [HIDE[1], HIDE[2], HIDE[3]]);
        b.set(cx + x + d * 2, G - 20, CLAW[1]);
      }
      for (let y = G - 10; y <= G; y++) {
        for (let x = cx - 16; x <= cx + 16; x++) {
          const dx = (x + 0.5 - cx) / 16, dy = (y + 0.5 - (G - 9)) / 9.5, d2 = dx * dx + dy * dy;
          if (d2 <= 1) b.set(x, y, plate(dx, dx, -dy, d2, x, y));
        }
      }
      ball(b, cx, G - 11, 13, 3.6, HIDE, 0.6);
      shadedPoly(b, [[cx + 12, G - 12], [cx + 18, G - 9], [cx + 24, G - 4], [cx + 22, G - 2], [cx + 13, G - 7]], (x, y) => shadeAt(HIDE, 0.52, x, y));
      b.rect(cx + 22, G - 4, 2, 2, NOSE[1]);
      cross(b, cx + 17, G - 8);
      return;
    }
    if (mode === 'ball' || mode === 'tuck') {
      if (mode === 'tuck') {
        // nearly: its nose and its tail still showing
        shardBall(b, cx, G - 12, 12, 1);
        b.rect(cx + 8, G - 3, 3, 2, NOSE[1]);
        b.set(cx + 10, G - 3, NOSE[2]);
        b.hline(cx - 12, cx - 8, G - 1, CYAN[2]);
        for (const x of [cx - 4, cx + 4]) b.hline(x, x + 1, G, CLAW[1]);
      } else {
        shardBall(b, cx, G - 11.5, 11.5, k);
      }
      return;
    }
    // legs (four, short), stepping when it walks
    const legs = [[-10, false, 0], [6, false, 1], [-7, true, 2], [9, true, 3]].map(([x, near, i]) => {
      let fx = 0, up = 0;
      if (mode === 'walk') {
        const fwd = (i + k) % 2;
        fx = fwd ? 2 : -2;
        up = fwd && k % 2 ? 1 : 0;
      }
      return { x: cx + x, near, fx, up, i };
    });
    const leg = ({ x, near, fx, up, i }) => {
      if (near && i === 3 && (mode === 'raise' || mode === 'swipe')) return; // (that one's busy)
      limb(b, x, G - 9, x + fx, G - 2 - up, 4, near ? [HIDE[1], HIDE[2], HIDE[3]] : [HIDE[0], HIDE[0], HIDE[1]]);
      b.hline(x + fx, x + fx + 2, G - up, CLAW[near ? 1 : 0]);
    };
    legs.filter((l) => !l.near).forEach(leg);
    // the tail: plated, coming to a point
    shadedPoly(b, [[cx - 15, G - 14], [cx - 27, G - 5], [cx - 27, G - 4], [cx - 14, G - 8]], (x, y) => ((x + 40) % 3 === 0 ? CYAN[1] : shadeAt(CYAN, 0.42 + (y - G + 14) * -0.02, x, y)));
    // its belly, then the dome of plates over it (and the crystals up out of that)
    ball(b, cx - 1, G - 9, 14, 5.5, HIDE, 0.42);
    const sx = cx - 2, sy = G - 13, rx = 16, ry = 11;
    for (let y = Math.floor(sy - ry); y <= G - 8; y++) {
      for (let x = Math.floor(sx - rx); x <= Math.ceil(sx + rx); x++) {
        const dx = (x + 0.5 - sx) / rx, dy = (y + 0.5 - sy) / ry, d2 = dx * dx + dy * dy;
        if (d2 > 1) continue;
        b.set(x, y, y >= G - 9 ? CYAN[1] : plate(dx, dx, dy, d2, x, y));
      }
    }
    for (const u of [-0.66, -0.3, 0.06, 0.42]) {
      const ny = Math.sqrt(1 - u * u), x = sx + u * rx, y = sy - ry * ny + 1;
      spike(b, x, y, u * 0.7, -ny, 4 + (u > 0 ? 1 : 0));
    }
    legs.filter((l) => l.near).forEach(leg);
    // the head: a long snout, a pink nose, a small black eye
    const dip = mode === 'sniff' ? 5 : mode === 'dizzy' ? 1 + k : mode === 'hurt' ? -2 : 0;
    const hx = cx + 11, hy = G - 15;
    shadedPoly(b, [[hx, hy], [hx + 6, hy + 1 + dip * 0.3], [hx + 13, hy + 6 + dip], [hx + 14, hy + 9 + dip], [hx + 11, hy + 10 + dip], [hx + 1, hy + 9]], (x, y) => shadeAt(HIDE, 0.58 - (y - hy) * 0.03, x, y));
    b.rect(hx + 13, hy + 7 + dip, 2, 2, NOSE[1]);
    b.set(hx + 14, hy + 7 + dip, NOSE[2]);
    b.set(hx + 12, hy + 9 + dip, NOSE[0]);
    // a crystal cap on its head, and an ear
    for (let x = hx; x <= hx + 6; x++) b.paint(x, hy + 1 + Math.round((x - hx) * (0.17 + dip * 0.05)), x % 3 ? CYAN[3] : CYAN[1]);
    shadedPoly(b, [[hx - 1, hy + 1], [hx - 3, hy - 4], [hx + 2, hy]], () => HIDE[3]);
    const ex = hx + 5, ey = hy + 4 + Math.round(dip * 0.4);
    if (mode === 'dizzy') {
      // seeing stars (a spiral, near enough)
      for (const [dx, dy] of [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1]]) b.set(ex + dx, ey + dy, INK);
      b.set(ex, ey, HIDE[4]);
    } else if (mode === 'hurt') {
      b.hline(ex - 1, ex + 1, ey, INK);
    } else {
      b.rect(ex, ey, 2, 2, INK);
      b.set(ex + 1, ey, HIDE[4]);
    }
    if (mode === 'raise' || mode === 'swipe') {
      // the front leg, claws out
      const up = mode === 'raise', [fx, fy] = up ? [cx + 14, G - 22] : [cx + 22, G - 4];
      limb(b, cx + 9, G - 10, fx, fy, 4, [HIDE[1], HIDE[2], HIDE[3]]);
      for (let i = -1; i <= 1; i++) {
        if (up) b.line(fx + 1, fy + i, fx + 4, fy + i * 2 - 2, CLAW[1 + (i === -1 ? 1 : 0)]);
        else b.line(fx + 1 + i, fy, fx + 3 + i * 2, fy + 3, CLAW[1 + (i === 1 ? 1 : 0)]);
      }
    }
  }

  // --- the watcher -----------------------------------------------------------------------------

  const SCLERA = ramp(['#6a5a8a', '#a294c4', '#d6ceec', '#f4f0fc', '#ffffff']);
  const LIDS = ramp(['#1a0c2a', '#2e1846', '#482a66', '#664290', '#8a62b4']);
  const VEIN = C('#e0507a');
  // how far open: [top lid (up from the middle), bottom lid (down), the top lid's droop]
  const LIDDED = { open: [6, 5, 0], wide: [8.6, 7.6, 0], half: [3.2, 4.4, 1.6], shut: [0, 0, 1], hurt: [1, 1, 0.6], dead: [3.6, 4.6, 2] };

  /** pose: { look ([x, y], -2 to 2 each way), lid (0 open, 1 half, 2 shut), wide, hurt, dead }. Its middle is (ax, ay). */
  function watcher(pose) {
    const [lx, ly] = pose.look || [0, 0];
    const lid = pose.dead ? 'dead' : pose.hurt ? 'hurt' : pose.wide ? 'wide' : ['open', 'half', 'shut'][pose.lid || 0];
    return frame('eye|' + lx + ',' + ly + ',' + lid, 26, 26, 13, 13, (b) => paintEye(b, lx, ly, lid));
  }

  function paintEye(b, lx, ly, lid) {
    const cx = 13, cy = 13, R = 9.5, [up, down, droop] = LIDDED[lid];
    ball(b, cx, cy, R, R, LIDS, 0.55);
    /** Top and bottom of the white, at x (or null: none there). */
    const edges = (x) => {
      const nx = (x + 0.5 - cx) / (R - 0.8);
      if (Math.abs(nx) >= 1) return null;
      const k = Math.sqrt(1 - nx * nx);
      return [cy - up * k + droop, cy + down * k * 0.9];
    };
    const white = (x, y) => {
      const e = edges(x);
      return !!e && y + 0.5 > e[0] && y + 0.5 < e[1];
    };
    for (let x = 0; x < 26; x++) {
      const e = edges(x);
      if (!e) continue;
      for (let y = Math.floor(e[0]); y <= Math.ceil(e[1]); y++) {
        if (!white(x, y)) continue;
        const dx = (x + 0.5 - cx) / R, dy = (y + 0.5 - cy) / R;
        b.set(x, y, shadeAt(SCLERA, 0.84 + (dx - dy) * 0.12 - (dx * dx + dy * dy) * 0.4, x, y));
      }
    }
    // bloodshot (it never blinks)
    for (const [x0, y0, x1, y1] of [[-8, 0, -5, -1], [-7, 2, -4, 2], [8, 1, 5, 2], [7, -2, 5, -1]]) {
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (let i = 0; i <= n; i++) {
        const x = Math.round(cx + x0 + ((x1 - x0) * i) / n), y = Math.round(cy + y0 + ((y1 - y0) * i) / n);
        if (white(x, y)) b.set(x, y, VEIN);
      }
    }
    // the iris and the pupil (looking where it's looking)
    if (up > 0.5) {
      const ix = cx + lx * 1.7, iy = cy + ly * 1.3 + droop * 0.4, r = lid === 'wide' ? 3.2 : 4.2;
      for (let y = Math.floor(iy - r); y <= Math.ceil(iy + r); y++) {
        for (let x = Math.floor(ix - r); x <= Math.ceil(ix + r); x++) {
          const dx = (x + 0.5 - ix) / r, dy = (y + 0.5 - iy) / r, d2 = dx * dx + dy * dy;
          if (d2 <= 1 && white(x, y)) b.set(x, y, shadeAt(PINKS, 0.5 + (dx - dy) * 0.2 + (d2 > 0.6 ? -0.14 : 0.06), x, y));
        }
      }
      const px = Math.round(ix - 0.5), py = Math.round(iy - 0.5);
      if (lid === 'dead') cross(b, px, py, PINKS[0]);
      else if (lid === 'wide') b.vline(px, py - 1, py + 1, INK);
      else b.rect(px, py, 2, 2, INK);
      if (white(px + 2, py - 2) && lid !== 'dead') b.set(px + 2, py - 2, WHITE);
    }
    // the lash line, and lashes
    for (let x = 0; x < 26; x++) {
      const e = edges(x);
      if (!e) continue;
      if (up > 0.5) {
        b.set(x, Math.floor(e[0] + 0.5) - 1, INK);
        b.set(x, Math.ceil(e[1] - 0.5), LIDS[0]);
      } else {
        b.set(x, cy + Math.round(droop), INK);
      }
    }
    for (const [dx, s] of [[-4, -1], [0, 0], [4, 1]]) {
      const e = edges(cx + dx);
      const y = up > 0.5 ? Math.floor(e[0] + 0.5) - 1 : cy + Math.round(droop);
      b.line(cx + dx, y - 1, cx + dx + s, y - 3, INK);
    }
    if (lid === 'hurt') {
      // screwed up tight
      b.line(cx - 5, cy - 4, cx - 2, cy - 3, LIDS[0]);
      b.line(cx + 2, cy - 3, cx + 5, cy - 4, LIDS[0]);
    }
  }

  /** One of the little crystals going round a watcher (k: violet or pink). */
  const shard = (k) => frame('eyeshard' + (k % 2), 7, 10, 3, 9, (b) => {
    const R = k % 2 ? PINKS : VIOLET;
    shadedPoly(b, [[3.5, 1], [6, 4.5], [3.5, 9], [1, 4.5]], (x, y) => shadeAt(R, 0.72 + (x - 3) * 0.12 - y * 0.03, x, y));
    b.set(4, 3, WHITE);
  }, 0.5)[1].canvas;

  // --- the hat ---------------------------------------------------------------------------------

  const FELT = ramp(['#0c0a14', '#18142a', '#28223c', '#3c3456', '#585074']);
  const BAND = ramp(['#4a0a22', '#9a1a44', '#e0487a']);
  const GLARE = C('#ffe27a'), DIM = C('#a08030'), CARD = ramp(['#b8b0c4', '#ffffff']), PIP = C('#e02a4a');

  /** pose: { mode ('sit' | 'peek' | 'squash' | 'stretch' | 'flip' | 'hurt' | 'dead' | 'spin') } */
  function hat(pose) {
    const mode = pose.mode || 'sit';
    return frame('hat|' + mode, 34, 38, 17, mode === 'spin' ? 31 : 37, (b) => paintHat(b, mode));
  }

  /** How lit the felt is across a crown (u: -1 to 1, left to right): the light's on the right, with a sheen. */
  const felt = (u) => 0.3 + u * 0.22 + (Math.abs(u - 0.45) < 0.18 ? 0.3 : 0);

  function paintHat(b, mode) {
    const cx = 17;
    if (mode === 'dead') return paintFlatHat(b, cx);
    if (mode === 'flip') return paintUpturned(b, cx);
    const G = mode === 'spin' ? 31 : 37;
    const lift = { sit: 0, peek: 3, squash: 1, stretch: 5, hurt: 3, spin: 3 }[mode];
    const tall = { squash: -3, stretch: 3 }[mode] || 0, wide = { squash: 1.5, stretch: -1 }[mode] || 0;
    const brimY = G - 1.5 - lift, top = G - 21 - lift - tall, bottom = G - 3 - lift;
    if (lift > 0) {
      // under it: something, looking out
      b.rect(cx - 6, G - lift, 13, lift, FELT[0]);
      const ey = G - lift + Math.floor(lift / 2);
      if (mode === 'hurt') {
        cross(b, cx + 1, ey, DIM);
        cross(b, cx + 5, ey, DIM);
      } else if (mode === 'squash') {
        b.hline(cx + 1, cx + 2, ey, DIM);
        b.hline(cx + 4, cx + 5, ey, DIM);
      } else {
        b.hline(cx + 1, cx + 2, ey, GLARE);
        b.hline(cx + 4, cx + 5, ey, GLARE);
      }
      for (const x of [cx - 4, cx + 3]) b.hline(x, x + 1, G, FELT[2]);
    }
    // the crown: a cylinder, a little wider at the top
    for (let y = top; y <= bottom; y++) {
      const hw = 6.5 + ((bottom - y) / (bottom - top)) + wide * 0.6;
      for (let x = Math.round(cx - hw); x <= Math.round(cx + hw); x++) b.set(x, y, shadeAt(FELT, felt((x + 0.5 - cx) / hw), x, y));
    }
    b.ellipse(cx + 0.5, top + 0.5, 7.5 + wide * 0.6, 1.4, FELT[3]);
    // the band (and a playing card, tucked in it)
    for (let y = bottom - 4; y <= bottom - 1; y++) {
      const hw = 6.5 + wide * 0.6 + (bottom - y) / (bottom - top);
      for (let x = Math.round(cx - hw); x <= Math.round(cx + hw); x++) b.set(x, y, shadeAt(BAND, 0.45 + ((x + 0.5 - cx) / hw) * 0.4, x, y));
    }
    b.rect(cx - 5, bottom - 9, 3, 5, CARD[1]);
    b.vline(cx - 5, bottom - 9, bottom - 5, CARD[0]);
    b.set(cx - 4, bottom - 7, PIP);
    // the brim
    b.ellipse(cx + 0.5, brimY + 0.5, 11.5 + wide, 1.8, FELT[1]);
    b.hline(Math.round(cx - 9 - wide), Math.round(cx + 10 + wide), Math.floor(brimY), FELT[3]);
  }

  /** Upside down: standing on its top, the brim up in the air, and the dark of the inside of it showing. */
  function paintUpturned(b, cx) {
    const G = 37, top = G - 18;
    for (let y = top + 1; y <= G; y++) {
      const hw = 6.5 + (y - top) / (G - top);
      for (let x = Math.round(cx - hw); x <= Math.round(cx + hw); x++) b.set(x, y, shadeAt(FELT, felt((x + 0.5 - cx) / hw), x, y));
    }
    for (let y = top + 2; y <= top + 5; y++) {
      const hw = 6.5 + (y - top) / (G - top);
      for (let x = Math.round(cx - hw); x <= Math.round(cx + hw); x++) b.set(x, y, shadeAt(BAND, 0.45 + ((x + 0.5 - cx) / hw) * 0.4, x, y));
    }
    b.ellipse(cx + 0.5, top + 0.5, 11.5, 2.3, FELT[3]);
    b.ellipse(cx + 0.5, top, 7, 1.3, FELT[0]);
  }

  /** Knocked flat (and its card fallen out). */
  function paintFlatHat(b, cx) {
    const G = 37;
    b.ellipse(cx + 0.5, G - 1, 12, 1.6, FELT[1]);
    b.line(cx + 9, G - 2, cx + 12, G - 4, FELT[3]);
    shadedPoly(b, [[cx - 7, G - 2], [cx - 9, G - 8], [cx + 1, G - 11], [cx + 6, G - 9], [cx + 7, G - 2]], (x, y) => shadeAt(FELT, 0.3 + (x - cx) * 0.025 + ((x + y) % 5 === 0 ? 0.24 : 0), x, y));
    for (let x = cx - 8; x <= cx + 7; x++) for (const y of [G - 5, G - 4]) b.paint(x, y, shadeAt(BAND, 0.45 + (x - cx) * 0.04, x, y));
    b.line(cx - 4, G - 8, cx - 1, G - 6, FELT[0]);
    b.line(cx + 2, G - 9, cx + 4, G - 6, FELT[0]);
    b.hline(cx + 13, cx + 16, G, CARD[1]);
    b.set(cx + 14, G, PIP);
  }

  // --- the rabbit ------------------------------------------------------------------------------

  const FUR = ramp(['#7a7a96', '#b4b4cc', '#e2e2f0', '#ffffff']);
  const EAR = C('#ffa0bc'), RED = C('#ff2a4a'), SNOUT = C('#ff7aa0');

  /** pose: { mode ('sit' | 'hop' | 'kick' | 'hurt') } */
  function rabbit(pose) {
    const mode = pose.mode || 'sit';
    return frame('rabbit|' + mode, 28, 26, 13, 25, (b) => paintRabbit(b, mode));
  }

  function paintRabbit(b, mode) {
    const G = 25, cx = 13;
    let haunch = [cx - 3, G - 4, 4.5, 4], body = [cx - 1, G - 6, 4.5, 4.5], head = [cx + 4, G - 10];
    let ears = [[cx + 5, G - 13, cx + 5, G - 20], [cx + 3, G - 13, cx + 1, G - 21]], tail = [cx - 7, G - 6];
    let paw = [cx + 3, G - 3, cx + 3, G], kick = null;
    if (mode === 'hop') {
      haunch = [cx - 4, G - 7, 4, 3.5];
      body = [cx, G - 8, 6, 3.6];
      head = [cx + 6, G - 11];
      ears = [[cx + 6, G - 14, cx + 2, G - 19], [cx + 5, G - 14, cx, G - 19]];
      tail = [cx - 8, G - 9];
      paw = [cx + 7, G - 7, cx + 9, G - 5];
      kick = [cx - 5, G - 6, cx - 10, G - 3];
    } else if (mode === 'kick') {
      // front paws down, back end up, both feet out behind it
      haunch = [cx - 3, G - 7, 4, 3.5];
      body = [cx + 1, G - 6, 5, 3.6];
      head = [cx + 6, G - 7];
      ears = [[cx + 7, G - 10, cx + 6, G - 16], [cx + 5, G - 10, cx + 2, G - 17]];
      tail = [cx - 6, G - 10];
      paw = [cx + 7, G - 3, cx + 8, G];
      kick = [cx - 5, G - 7, cx - 12, G - 9];
    } else if (mode === 'hurt') {
      ears = [[cx + 4, G - 12, cx - 2, G - 14], [cx + 3, G - 12, cx - 3, G - 13]];
    }
    const [hx, hy] = head;
    // the far ear (darker), the tail, the rest of it, the near ear
    limb(b, ears[0][0], ears[0][1], ears[0][2], ears[0][3], 2, [FUR[0], FUR[1], FUR[1]]);
    ball(b, tail[0], tail[1], 2.2, 2.2, FUR, 0.95);
    if (kick) {
      limb(b, kick[0], kick[1], kick[2], kick[3], 3, [FUR[1], FUR[2], FUR[3]]);
      b.hline(kick[2] - 2, kick[2], kick[3] + 1, FUR[1]);
    }
    ball(b, ...haunch, FUR, 0.8);
    ball(b, ...body, FUR, 0.86);
    ball(b, hx, hy, 3.5, 3.2, FUR, 0.9);
    limb(b, ears[1][0], ears[1][1], ears[1][2], ears[1][3], 2, [FUR[2], FUR[3], FUR[3]]);
    const [ex0, ey0, ex1, ey1] = ears[1], n = Math.max(Math.abs(ex1 - ex0), Math.abs(ey1 - ey0));
    for (let i = 1; i < n - 1; i++) b.set(Math.round(ex0 + ((ex1 - ex0) * i) / n), Math.round(ey0 + ((ey1 - ey0) * i) / n) + 1, EAR);
    // that look
    if (mode === 'hurt') {
      b.hline(hx, hx + 1, hy - 1, INK);
    } else {
      b.set(hx + 1, hy - 1, RED);
      b.set(hx, hy - 3, INK);
      b.set(hx + 1, hy - 2, INK);
    }
    b.set(hx + 3, hy, SNOUT);
    b.line(paw[0], paw[1], paw[2], paw[3], FUR[2]);
    if (mode === 'sit' || mode === 'hurt') b.hline(cx - 6, cx - 1, G, FUR[2]); // (its big back foot)
  }

  // --- bits ------------------------------------------------------------------------------------

  /** A rune, read off the page at you (f: turning). It's light, not a thing: no outline. */
  const rune = (f) => frame('rune' + (f % 4), 11, 11, 5, 5, (b) => {
    const t = f % 4, dark = C('#962a84'), mid = C('#f07ad0'), light = C('#ffc0ea');
    if (t % 2 === 0) {
      b.line(5, 1, 9, 5, mid);
      b.line(9, 5, 5, 9, mid);
      b.line(5, 9, 1, 5, mid);
      b.line(1, 5, 5, 1, mid);
    } else {
      b.rect(2, 2, 7, 1, mid);
      b.rect(2, 8, 7, 1, mid);
      b.rect(2, 2, 1, 7, mid);
      b.rect(8, 2, 1, 7, mid);
    }
    if (t < 2) {
      b.vline(5, 3, 7, light);
      b.hline(3, 7, 5, light);
    } else {
      b.line(3, 3, 7, 7, light);
      b.line(7, 3, 3, 7, light);
    }
    for (const [x, y] of [[0, 5], [10, 5], [5, 0], [5, 10]]) b.set(x, y, dark);
    b.set(5, 5, WHITE);
  }, 0)[1].canvas;

  /** One of the grimoire's pages, loose (f: 0 flat on, 1 edge on, 2 lying on the ground). */
  const page = (f) => frame('page' + (f % 3), 9, 9, 4, 8, (b) => {
    if (f % 3 === 0) {
      b.rect(2, 2, 5, 6, PAGE[3]);
      b.hline(3, 5, 4, PAGE[1]);
      b.hline(3, 5, 6, PAGE[1]);
    } else if (f % 3 === 1) {
      b.line(1, 6, 7, 3, PAGE[3]);
      b.line(1, 7, 7, 4, PAGE[2]);
    } else {
      b.hline(1, 7, 7, PAGE[3]);
      b.hline(2, 6, 8, PAGE[1]);
    }
  }, 0.5)[1].canvas;

  /** A dove, out of the hat and away (f: wings up, wings down). art(f)[facing]. */
  const dove = (f) => frame('dove' + (f % 2), 18, 14, 9, 9, (b) => {
    b.line(5, 8, 1, 7, FUR[2]);
    b.line(5, 9, 1, 9, FUR[1]);
    ball(b, 8, 8, 4.2, 2.5, FUR, 0.8);
    ball(b, 12.5, 6, 2.1, 2, FUR, 0.86);
    b.hline(14, 15, 6, C('#ffb060'));
    b.set(13, 5, INK);
    if (f % 2) {
      limb(b, 8, 7, 5, 1, 2, [FUR[2], FUR[3], FUR[3]]);
      b.line(9, 7, 7, 2, FUR[3]);
    } else {
      limb(b, 8, 9, 5, 13, 2, [FUR[1], FUR[2], FUR[2]]);
    }
  }, 0.4);

  /** A bunch of flowers, wrapped. */
  const bunch = () => frame('bunch', 16, 21, 8, 20, (b) => {
    b.line(8, 19, 4, 7, C('#3a8a3a'));
    b.line(8, 19, 8, 5, C('#4aa84a'));
    b.line(8, 19, 12, 7, C('#3a8a3a'));
    shadedPoly(b, [[4.5, 12], [11.5, 12], [9, 20], [7, 20]], (x) => (x < 8 ? C('#f0a0c8') : C('#ffd0e6')));
    const flower = (x, y, petal, mid) => {
      for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) b.set(x + dx, y + dy, petal);
      b.set(x, y, mid);
    };
    flower(4, 6, C('#ff4a6a'), C('#ffe27a'));
    flower(8, 4, C('#ffe27a'), C('#ff8a3a'));
    flower(12, 6, C('#7ab4ff'), WHITE);
    flower(6, 9, WHITE, C('#ffe27a'));
    flower(10, 9, C('#ff8ad8'), WHITE);
  }, 0.4)[1].canvas;

  const turns = new Map(), kept = new Map(); // (turnedFrame: what it's turned, and the pixels it turns them from)
  /**
   * A frame (painted facing right into w x h, outlined like the rest), flipped for facing -1 and turned deg round
   * (clockwise): a canvas, kept. Turned the way NT.EnemyArt.rotated does it, but from the pixels themselves.
   */
  function turnedFrame(key, w, h, paint, facing, deg) {
    const k = key + '|' + facing + '|' + deg;
    let c = turns.get(k);
    if (c) return c;
    let src = kept.get(key);
    if (!src) {
      src = new PixelBuffer(w, h);
      paint(src);
      src.outline((n) => Color.darkenInt(n, 0.45));
      kept.set(key, src);
    }
    const r = (deg * Math.PI) / 180, co = Math.cos(r), si = Math.sin(r);
    const W = Math.ceil(Math.abs(w * co) + Math.abs(h * si)), H = Math.ceil(Math.abs(w * si) + Math.abs(h * co));
    const out = new PixelBuffer(W, H);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const u = x + 0.5 - W / 2, v = y + 0.5 - H / 2;
        const sx = Math.floor(u * co + v * si + w / 2), sy = Math.floor(-u * si + v * co + h / 2);
        if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
        out.data[y * W + x] = src.data[sy * w + (facing < 0 ? w - 1 - sx : sx)];
      }
    }
    turns.set(k, (c = out.toCanvas()));
    return c;
  }

  /** The mite holding on to something round (pose as mite()'s), facing, turned deg round so its feet are on it. */
  function miteOn(pose, facing, deg) {
    const step = (pose.step || 0) % 4, full = pose.full || 0;
    return turnedFrame('mite|' + step + ',' + full, 22, 15, (b) => paintMite(b, 'cling', step, full), facing, deg);
  }

  /** The hat turning over in the air (its middle in the middle), deg round. */
  function hatOver(facing, deg) {
    return turnedFrame('hat', 34, 38, (b) => paintHat(b, 'spin'), facing, deg);
  }

  NT.ArcaneFoesArt = { mite, grimoire, shardback, watcher, hat, rabbit, rune, page, shard, dove, bunch, miteOn, hatOver };
})(window.NT);
