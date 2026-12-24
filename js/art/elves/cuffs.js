/*
 * Handcuffed, close up (js/game/states/kingdom-state.js: the big one's got you, in the training grounds): the small of
 * your back, your wrists held together behind it, his big hands (steel up to the wrist) - and the cuffs going on, one,
 * then the other. Lit shapes (NT.Relief), painted at half size and shown double, as the cutscenes' close-ups are.
 *
 * NT.CuffsArt:
 *   frame(look, i)   one of the pictures of it (W x H, half size), kept. look: the hero's (Hero.look()): your clothes, her
 *                    hair down her back
 *   PLAY             the pictures in order: [{ t (seconds it's up), clack (a cuff goes home, at the start of it: where,
 *                    [x, y]), tug (you pull at them) }]
 *   render(ctx, look, t, x, y)   the picture that's up t seconds in, drawn double at (x, y), the flash of a cuff going home
 *   clear()          lets them go
 */
(function (NT) {
  'use strict';

  const { Color, Relief } = NT;
  const C = (h) => Color.toInt(h);
  const W = 320, H = 140;

  /** A ramp from a colour's shadow to its light, for daylight: n steps, base at `at` of the way. */
  function ramp(base, light = '#ffffff', dark = '#2a2238', n = 8, at = 0.62) {
    const low = Color.mix(dark, base, 0.24), out = [];
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      out.push(C(t <= at ? Color.mix(low, base, Math.pow(t / at, 0.85)) : Color.mix(base, light, (t - at) / (1 - at))));
    }
    return out;
  }

  // where your wrists are (the left one's; the other's across the middle from it), the line your forearm comes in along
  const MID = 160, ELBOW = [30, 50], WRIST = [126, 90], HAND = [145, 97];
  const AX = (() => {
    const dx = WRIST[0] - ELBOW[0], dy = WRIST[1] - ELBOW[1], l = Math.hypot(dx, dy);
    return [dx / l, dy / l];
  })();

  // the pictures: apart (how far you've pulled your wrists apart, px), each cuff (null: not there yet; open: held at
  // [dx, dy] from your wrist; shut: on), where his right hand is ('l' / 'r': at that cuff; 'hold': round your other arm)
  const FRAMES = [
    { left: { open: true, at: [38, -22] }, right: null, hand: 'l' },
    { left: { open: true, at: [15, -9] }, right: null, hand: 'l' },
    { left: { shut: true }, right: { held: true, at: [30, 12] }, hand: 'l' },
    { left: { shut: true }, right: { open: true, at: [26, 16] }, hand: 'r' },
    { left: { shut: true }, right: { open: true, at: [10, 6] }, hand: 'r' },
    { left: { shut: true }, right: { shut: true }, hand: 'r' },
    { left: { shut: true }, right: { shut: true }, hand: 'hold' },
    { left: { shut: true }, right: { shut: true }, hand: 'hold', apart: 9 },
    { left: { shut: true }, right: { shut: true }, hand: 'hold', apart: 3 },
  ];
  const PLAY = [
    { f: 0, t: 0.16 }, { f: 1, t: 0.09 }, { f: 2, t: 0.24, clack: [WRIST[0] - 4, WRIST[1] - 2] },
    { f: 3, t: 0.16 }, { f: 4, t: 0.09 }, { f: 5, t: 0.22, clack: [2 * MID - WRIST[0] + 4, WRIST[1] - 2] },
    { f: 6, t: 0.14 }, { f: 7, t: 0.12, tug: true }, { f: 8, t: 0.24 },
  ];
  const LENGTH = PLAY.reduce((s, p) => s + p.t, 0);

  function paint(look, F) {
    const R = new Relief(W, H), o = look.outfit || {}, female = look.gender === 'female';
    const white = ramp('#eceaf4', '#ffffff', '#4a4468');
    const M = {
      body: R.material('body', white),
      top: R.material('top', o.top ? ramp(o.top) : white),
      sleeve: R.material('sleeve', o.top && !o.shortSleeves ? ramp(o.top) : white),
      hair: R.material('hair', ramp(look.hairColor || '#6b4128', '#ffe8c4', '#1c1218', 8, 0.68), { shine: 0.25, gloss: 14 }),
      steel: R.material('steel', ramp('#5c6880', '#eaf2ff', '#141826', 9, 0.56), { shine: 0.45, gloss: 18 }),
      gold: R.material('gold', ramp('#d2a63c', '#fff6cc', '#3a2410', 8, 0.6), { shine: 0.5, gloss: 14 }),
      skin: R.material('skin', ramp('#9a6444', '#f0bc8c', '#2c1512', 8, 0.62)), // (his: as js/art/elves/guards.js has him)
      nail: R.material('nail', ramp('#c89474', '#ffe4c8', '#5a3024', 6, 0.62)),
      iron: R.material('iron', ramp('#4a5162', '#e6eef8', '#0e1018', 9, 0.5), { shine: 0.65, gloss: 22 }),
      dark: R.material('dark', ramp('#1a1822', '#4a4658', '#08080c', 5, 0.7)),
    };
    const ap = F.apart || 0;
    const mir = (side, x) => (side < 0 ? x : 2 * MID - x); // (side: -1 your left arm, on the left; 1 your right)

    /** Paint a part of it (draw()): with a dark line round it, and its shade on whatever it's in front of. */
    const set = Relief.prototype.set;
    const part = (draw, line = 0.4, soft = 0.72) => {
      const on = new Uint8Array(W * H);
      R.set = function (x, y, ...rest) {
        const px = Math.floor(x), py = Math.floor(y);
        if (px >= 0 && py >= 0 && px < W && py < H) on[py * W + px] = 1;
        set.call(R, x, y, ...rest);
      };
      const out = draw();
      R.set = set;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (on[y * W + x]) continue;
        let d = 9;
        for (let j = -4; j <= 2; j++) for (let i = -3; i <= 3; i++) {
          const nx = x + i, ny = y + j;
          if (nx >= 0 && ny >= 0 && nx < W && ny < H && on[ny * W + nx]) d = Math.min(d, Math.abs(i) + Math.abs(j));
        }
        if (d <= 1) R.shade(x, y, line);
        else if (d <= 4) R.shade(x, y, soft + (d - 2) * 0.1);
      }
      return out;
    };

    /** A finger, from the knuckle (x0, y0) over to its tip: a crease at each joint, the nail (nail: -1 / 1, which side of it that's on). */
    const finger = (x0, y0, x1, y1, x2, y2, r, nail = 0) => {
      R.limb(x0, y0, x1, y1, r, r * 0.95, M.skin);
      R.limb(x1, y1, x2, y2, r * 0.95, r * 0.78, M.skin);
      const dx = x2 - x1, dy = y2 - y1, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l;
      for (const t of [0, 1.8]) for (let c = -r * 0.8; c <= r * 0.8; c += 0.4) R.shade(x1 + ux * t - uy * c, y1 + uy * t + ux * c, 0.6);
      if (nail) {
        const nx = x2 + ux * r * 0.2 - uy * nail * r * 0.35, ny = y2 + uy * r * 0.2 + ux * nail * r * 0.35;
        R.sphere(nx, ny, 2.6, 2.4, M.nail, 0.3);
      }
    };
    /** Its cuff and the arm coming in to it: from (x0, y0) to the wrist (x1, y1). */
    const vambrace = (x0, y0, x1, y1) => {
      R.limb(x0, y0, x1, y1, 29, 20, M.steel);
      const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l;
      // the flare of the gauntlet over it, gold round the edge; plates down the arm
      R.poly([[x1 - ux * 22 - uy * 30, y1 - uy * 22 + ux * 30], [x1 - ux * 22 + uy * 30, y1 - uy * 22 - ux * 30], [x1 + ux * 6 + uy * 19, y1 + uy * 6 - ux * 19], [x1 + ux * 6 - uy * 19, y1 + uy * 6 + ux * 19]], M.steel,
        (x, y) => {
          const c = ((x - x1) * -uy + (y - y1) * ux) / 27;
          return [-uy * c - ux * 0.35, ux * c - uy * 0.35, Math.sqrt(Math.max(0.05, 1 - c * c))];
        });
      for (const [d, w, m] of [[-22, 30, M.gold], [5, 19, M.gold]]) R.limb(x1 + ux * d - uy * w, y1 + uy * d + ux * w, x1 + ux * d + uy * w, y1 + uy * d - ux * w, 2.6, 2.6, m);
      for (const d of [-8]) for (let c = -25; c <= 25; c += 0.4) R.shade(x1 + ux * d - uy * c, y1 + uy * d + ux * c, 0.55);
      for (const c of [-14, 14]) R.sphere(x1 - ux * 15 - uy * c, y1 - uy * 15 + ux * c, 2.2, 2.2, M.gold, 0.2);
    };

    // your back: the shirt pulled tight round it, the fold down the middle, creases running in to your wrists
    R.poly([[58, -6], [262, -6], [250, 60], [244, H + 4], [76, H + 4], [70, 60]], M.top, 'cyl', [0, -0.12]);
    for (let y = -2; y < 66; y += 0.5) {
      R.shade(MID + Math.sin(y * 0.06) * 1.6, y, 0.72);
      R.shade(MID + 1 + Math.sin(y * 0.06) * 1.6, y, 0.84);
    }
    for (const side of [-1, 1]) {
      for (const [x0, y0, x1, y1, k] of [[84, 8, 138, 70, 0.8], [78, 44, 126, 74, 0.78], [96, 128, 142, 112, 0.8], [84, 104, 118, 104, 0.84]]) {
        for (let t = 0; t <= 1; t += 0.008) {
          const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * 5;
          R.shade(mir(side, x), y, k + (1 - k) * t * 0.6);
          R.shade(mir(side, x), y + 1, k + (1 - k) * 0.5);
        }
      }
      R.shadeBlob(mir(side, 92), 92, 40, 26, 0.72); // (the shade your arms put on it)
    }
    R.shadeBlob(MID, 110, 54, 22, 0.62);
    // the hem of it
    for (let x = 74; x < 246; x++) {
      const y = 130 + Math.sin(x * 0.07) * 1.4 - Math.abs(x - MID) * 0.03;
      R.shade(x, y, 0.55);
      R.shade(x, y + 1, 0.8);
    }
    // her hair, down to there
    if (female) {
      R.poly([[112, -4], [208, -4], [204, 22], [196, 40], [186, 34], [178, 50], [166, 42], [156, 54], [146, 42], [134, 48], [126, 34], [118, 40], [114, 20]], M.hair, (x, y, u) => [u * 0.8 + Math.sin(x * 0.55) * 0.35, 0.05, 0.8]);
      for (let k = 0; k < 9; k++) for (let y = -4; y < 44; y += 0.5) R.shade(118 + k * 10.5 + Math.sin(y * 0.09 + k) * 2.4, y, 0.7);
    }

    // his hand under your arm, holding it (the thumb and the ends of his fingers go on over it, after)
    const under = (side) => part(() => {
      const X = (x) => mir(side, x - ap * 0.5);
      vambrace(X(2), 192, X(58), 126);
      R.limb(X(68), 115, X(82), 92, 19, 18, M.skin);
      R.sphere(X(84), 104, 12, 11, M.skin, 0.1); // (the heel of his thumb)
      for (let u = 0; u <= 1; u += 0.03) R.shade(X(72 + 8 * u), 112 - 14 * u * u, 0.62);
    });
    under(-1);
    if (F.hand === 'hold') under(1);

    // your arms: down from the shoulders, elbows out, forearms in to the middle; your hands, back to back
    for (const side of [-1, 1]) part(() => {
      const X = (x) => mir(side, x), wx = WRIST[0] - ap;
      R.limb(X(62), -26, X(ELBOW[0]), ELBOW[1], 21, 19, M.sleeve);
      R.limb(X(ELBOW[0]), ELBOW[1], X(wx), WRIST[1], 19, 12.5, M.sleeve);
      for (const [d, k] of [[0.02, 0.72], [0.1, 0.8], [0.2, 0.86]]) { // (creases at the elbow)
        const cx = ELBOW[0] + (wx - ELBOW[0]) * d, cy = ELBOW[1] + (WRIST[1] - ELBOW[1]) * d;
        for (let c = -15; c <= 15; c += 0.4) R.shade(X(cx - AX[1] * c + Math.abs(c) * 0.12), cy + AX[0] * c, k);
      }
    });
    // (the hand: the heel of it, the fingers curled in, the thumb along the top)
    for (const side of [-1, 1]) {
      const X = (x) => mir(side, x), hx = HAND[0] - ap;
      part(() => R.sphere(X(hx - 1), HAND[1], 14, 13.5, M.body, 0.1), 0.5, 0.8);
      for (let i = 0; i < 4; i++) part(() => R.limb(X(hx + 1), HAND[1] - 5 + i * 5, X(hx + 8.5 - i * 0.7), HAND[1] - 5.5 + i * 5.2, 3.2, 3.1, M.body), 0.5, 0.85);
      part(() => R.limb(X(hx - 8), HAND[1] - 8, X(hx + 5), HAND[1] - 13.5, 4.8, 3.9, M.body), 0.5, 0.8);
    }

    // --- the cuffs -------------------------------------------------------------------------------------------
    const wristAt = (side) => [mir(side, WRIST[0] - 4 - ap), WRIST[1] - 2];
    /** On: a broad iron band across the wrist, its edges rolled, a gold leaf of a lock on it. */
    const shut = (side) => {
      const [cx, cy] = wristAt(side), ax = side < 0 ? AX[0] : -AX[0], ay = AX[1], hw = 6.4, hc = 16.5;
      const loc = (x, y) => [(x - cx) * ax + (y - cy) * ay, -(x - cx) * ay + (y - cy) * ax];
      R.fill(cx - 24, cy - 24, cx + 24, cy + 24, (x, y) => {
        const [a, c] = loc(x, y), v = c / hc;
        return Math.abs(v) <= 1 && Math.abs(a - (1 - v * v) * 2.2) <= hw; // (it bows out toward you, round the arm)
      }, M.iron, (x, y) => {
        const [a, c] = loc(x, y), v = c / hc, e = (a - (1 - v * v) * 2.2) / hw, roll = Math.abs(e) > 0.72 ? Math.sign(e) * 0.8 : 0;
        return [-ay * v + ax * roll, ax * v + ay * roll, Math.sqrt(Math.max(0.05, 1 - v * v))];
      });
      for (let c = -hc; c <= hc; c += 0.4) for (const e of [-3.9, 3.9]) {
        const v = c / hc, a = e + (1 - v * v) * 2.2;
        R.shade(cx + a * ax - c * ay, cy + a * ay + c * ax, 0.5);
      }
      const lx = cx + 2.2 * ax, ly = cy + 2.2 * ay;
      R.sphere(lx, ly, 4, 5, M.gold, 0.35);
      R.fix(lx, ly, C('#1a1008'));
      R.fix(lx, ly + 1, C('#1a1008'));
      return [cx + 4 * ax, cy + 13];
    };
    /** Not on yet: the ring of it, open on the side toward your wrist. */
    const open = (cx, cy, toward, gap = 0.95) => {
      const r = 13.5, tube = 3.8;
      R.fill(cx - 19, cy - 19, cx + 19, cy + 19, (x, y) => {
        const d = Math.hypot(x - cx, y - cy);
        if (Math.abs(d - r) > tube) return false;
        let da = Math.atan2(y - cy, x - cx) - toward;
        da = Math.atan2(Math.sin(da), Math.cos(da));
        return Math.abs(da) > gap;
      }, M.iron, (x, y) => {
        const d = Math.hypot(x - cx, y - cy) || 1, u = (d - r) / tube;
        return [((x - cx) / d) * u, ((y - cy) / d) * u, Math.sqrt(Math.max(0.05, 1 - u * u))];
      });
      for (const s of [-1, 1]) R.sphere(cx + Math.cos(toward + s * gap) * r, cy + Math.sin(toward + s * gap) * r, 4.4, 4.4, M.gold, 0.25);
      return [cx, cy];
    };
    /** The links from one to the other, hanging slack (or not). */
    const chain = (a, b, slack) => {
      const n = Math.max(3, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1] + slack) / 6.4));
      for (let i = 0; i <= n; i++) {
        const t = i / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t + Math.sin(t * Math.PI) * slack;
        if (i % 2) R.limb(x - 2.6, y, x + 2.6, y, 1.6, 1.6, M.iron);
        else {
          R.fill(x - 6, y - 5, x + 6, y + 5, (px, py) => {
            const d = ((px - x) / 5) ** 2 + ((py - y) / 3.8) ** 2;
            return d <= 1 && d >= 0.22;
          }, M.iron, (px, py) => [(px - x) / 5, (py - y) / 3.8, 0.7]);
        }
      }
    };
    let endL = null, endR = null;
    if (F.left && F.left.shut) part(() => (endL = shut(-1)));
    if (F.right && F.right.shut) part(() => (endR = shut(1)));
    const [wlx, wly] = wristAt(-1), [wrx, wry] = wristAt(1);
    let ringL = null, ringR = null;
    if (F.left && F.left.open) ringL = [wlx + F.left.at[0], wly + F.left.at[1]];
    if (F.right && !F.right.shut) ringR = [wrx + F.right.at[0], wry + F.right.at[1]];
    if (endL && endR) part(() => chain(endL, endR, ap > 6 ? 2 : 15 - ap), 0.5, 0.75);
    else if (endL && ringR) part(() => chain(endL, [ringR[0] - 12, ringR[1] + 6], 13), 0.5, 0.75);

    // --- his gauntlets -----------------------------------------------------------------------------------------
    /** Round your arm: the ends of his fingers, come round over the top of it, and his thumb along the front. */
    const holding = (side) => {
      const X = (x) => mir(side, x - ap * 0.5);
      for (let i = 0; i < 4; i++) {
        const fx = 50 + i * 13, fy = 41 + i * 5.3;
        part(() => {
          R.limb(X(fx), fy - 2, X(fx + 3.5), fy + 9 - i * 0.6, 5.8, 4.9, M.skin);
          for (let c = -5; c <= 5; c += 0.4) R.shade(X(fx + 0.8 + c), fy + 0.6 - c * 0.2, 0.62);
          R.sphere(X(fx + 3.4), fy + 9 - i * 0.6, 2.7, 3, M.nail, 0.3);
        });
      }
      part(() => finger(X(84), 106, X(96), 98, X(108), 92, 7.4, side < 0 ? -1 : 1));
    };
    /** At a cuff: finger and thumb on the ring of it, the rest curled under. */
    const at = (cx, cy) => {
      const px = cx + 32, py = cy + 26;
      part(() => {
        vambrace(px + 80, py + 82, px + 20, py + 21);
        R.limb(px + 12, py + 12, px + 1, py + 1, 18.5, 17, M.skin);
        for (const k of [-4, 4]) for (let u = 0; u < 12; u += 0.4) R.shade(px - 6 + u, py + k + 3 + u * 0.8, 0.72); // (the bones of the back of it)
      });
      part(() => finger(px + 2, py + 15, px - 15, py + 17, px - 25, py + 7, 6.4));
      part(() => finger(px - 3, py + 8, px - 20, py + 7, px - 29, py - 4, 6.6));
      part(() => finger(px - 5, py - 7, px - 17, py - 16, px - 27, py - 20, 6.8, 1));
    };
    holding(-1);
    if (ringL) part(() => open(ringL[0], ringL[1], Math.atan2(wly - ringL[1], wlx - ringL[0])));
    if (ringR) part(() => open(ringR[0], ringR[1], Math.atan2(wry - ringR[1], wrx - ringR[0]), F.right.held ? 0.25 : 0.95));
    if (F.hand === 'hold') holding(1);
    else if (F.hand === 'l') at(ringL ? ringL[0] : ringR ? ringR[0] : wlx + 8, ringL ? ringL[1] : ringR ? ringR[1] : wly);
    else at(ringR ? ringR[0] : wrx + 6, ringR ? ringR[1] : wry + 2);

    const lit = R.light({ ambient: 0.2, lights: [{ x: 70, y: -90, z: 130, power: 0.66 }, { x: 330, y: 70, z: 80, power: 0.12 }], outline: (c) => Color.darkenInt(c, 0.5) });
    // behind you: the yard, out of focus - the arches round it, the dark in under them, the sand
    const S = ['#4e5a50', '#6f7c6c', '#97a08c', '#c0bc96', '#dccb98', '#ecdaa6', '#f4e6ba'].map(C), out = new NT.PixelBuffer(W, H), mid = 0.46 * H;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const u = Math.abs((((x + 8) % 46) + 46) % 46 - 23) / 23, arch = 8 + (1 - Math.sqrt(Math.max(0, 1 - Math.min(1, u * 1.25) ** 2))) * 22; // (u: 0 in the middle of an arch, 1 at a pillar)
      const dark = y < mid ? Math.max(0, Math.min(1, (0.86 - u) * 5)) * Math.max(0, Math.min(1, (y - arch) / 7)) : 0;
      const t = y < mid ? 2.3 - dark * 2 : Math.min(6, 2.6 + (y - mid) * 0.09 + Math.sin(x * 0.07 + y * 0.15) * 0.25);
      let k = Math.floor(t);
      if (t - k > NT.PixelBuffer.bayer(x, y)) k++;
      out.data[y * W + x] = lit.data[y * W + x] || S[Math.max(0, Math.min(S.length - 1, k))];
    }
    return out.toCanvas();
  }

  let kept = new Map(), keptFor = null;
  function frame(look, i) {
    const key = JSON.stringify([look.gender, look.hairColor, look.outfit]);
    if (key !== keptFor) {
      kept = new Map();
      keptFor = key;
    }
    if (!kept.has(i)) kept.set(i, paint(look, FRAMES[i]));
    return kept.get(i);
  }

  /** Which step of it is on, t seconds in (and how far into that). */
  function stepAt(t) {
    let i = 0;
    while (i < PLAY.length - 1 && t >= PLAY[i].t) t -= PLAY[i++].t;
    return { step: PLAY[i], i, t };
  }

  function render(ctx, look, t, x, y) {
    const { step, t: k } = stepAt(t), jolt = (step.clack || step.tug) && k < 0.07 ? (k < 0.035 ? 4 : -2) : 0;
    ctx.drawImage(frame(look, step.f), x, y + jolt, W * 2, H * 2);
    if (!step.clack || k > 0.12) return;
    // home: a burst of light off it
    const cx = x + step.clack[0] * 2, cy = y + step.clack[1] * 2 + jolt, r0 = 26 + k * 260, r1 = r0 + 26 - k * 120;
    ctx.fillStyle = '#ffffff';
    for (let a = 0; a < 8; a++) {
      const th = (a / 8) * Math.PI * 2 + 0.3, dx = Math.cos(th), dy = Math.sin(th);
      for (let r = r0; r < r1; r += 2) ctx.fillRect(Math.round((cx + dx * r) / 2) * 2, Math.round((cy + dy * r) / 2) * 2, a % 2 ? 2 : 4, a % 2 ? 2 : 4);
    }
  }

  NT.CuffsArt = {
    W, H, FRAMES: FRAMES.length, PLAY, LENGTH, frame, stepAt, render,
    clear() {
      kept = new Map();
      keptFor = null;
    },
  };
})(window.NT);
