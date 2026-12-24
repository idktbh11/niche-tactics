/*
 * The Black Soul: what's waiting in the control room on top of the great desert wall when the lights go out - and
 * out in the white at the end of the glacial frostlands (js/game/play/frost-soul.js), and in the black fog at the end
 * of the greenever forest (js/game/play/forest-soul.js). A tall thing made of black
 * fire - a flaming body, a flaming head, red eyes - floating over the floor, trailing smoke where legs would be.
 *
 *   frame(pose, t)  its body, flames and all, for a pose at a moment: { canvas, ax, ay } (ax, ay: the point on
 *                   the floor under it). Drawn with the room and lit by it: in the dark it's only more dark (and
 *                   out in the snow, black on white).
 *                   pose: { cast: its near arm up, pointing (0..1), sky: its near arm straight up, at the sky -
 *                   calling something down (0..1), swell: the flames rising as it charges (0..1), roar: arms flung
 *                   out, head back, maw open (0..1), core: the fire thinning off it, its body showing through (0..1) }
 *   glow(pose, t)   what of it gives off light, drawn over the lighting: the eyes, the maw, embers, the red light
 *                   gathering in its hand (pose.orb 0..1), the veins of its body (pose.core). Same anchor.
 *   EYES, HAND(pose), MAW   where those are, from the anchor (for the lights, and the beam).
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer } = NT;
  const C = (h) => Color.toInt(h);
  const R = Math.round;

  const FW = 100, FH = 132, AX = 50, AY = 131; // its frame, and the floor point under it in the frame
  const COL = {
    core: C('#040207'), deep: C('#0b0611'), mid: C('#170d20'), outer: C('#22122c'), rim: C('#4a183c'),
    ember: C('#7a1426'), hot: C('#d02030'), vein: C('#7a1028'),
    eye: C('#ff3a2a'), eyeHot: C('#ffe0d0'), maw: C('#c81e1e'), mawHot: C('#ff7a40'), mawDark: C('#5a0a10'),
  };
  const CX = 50, HEAD = { x: 50, y: 34, rx: 9, ry: 10 };
  const mixP = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  // the arms: shoulder, elbow, hand - at rest, pointing (the near arm), up at the sky (the near arm), flung out
  const ARMS = {
    near: { sh: [33, 55], rest: [[25, 71], [23, 88]], cast: [[18, 56], [5, 54]], sky: [[29, 38], [27, 20]], roar: [[16, 62], [5, 71]] },
    far: { sh: [67, 55], rest: [[75, 71], [77, 88]], cast: [[75, 71], [77, 88]], sky: [[75, 71], [77, 88]], roar: [[84, 62], [95, 71]] },
  };
  function arm(side, pose) {
    const A = ARMS[side];
    let el = mixP(A.rest[0], A.cast[0], pose.cast), hd = mixP(A.rest[1], A.cast[1], pose.cast);
    el = mixP(el, A.sky[0], pose.sky || 0);
    hd = mixP(hd, A.sky[1], pose.sky || 0);
    el = mixP(el, A.roar[0], pose.roar);
    hd = mixP(hd, A.roar[1], pose.roar);
    return { sh: A.sh, el, hd };
  }

  // where the flames come off it: round the top of its head (tallest), along its shoulders, down its sides and
  // along its arms
  const TONGUES = [];
  (function () {
    const ph = (i) => (i * 2.399) % (Math.PI * 2);
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (1.08 + i * 0.105);
      const x = HEAD.x + HEAD.rx * Math.cos(a), y = HEAD.y + HEAD.ry * Math.sin(a);
      TONGUES.push({ part: 'head', x, y: y + 2, h: 13 + 10 * Math.sin((i / 8) * Math.PI), w: 6, lean: (x - HEAD.x) * 0.45, ph: ph(i) });
    }
    for (let i = 0; i < 7; i++) {
      const x = 31 + i * 6.3, d = (x - CX) / 19;
      TONGUES.push({ part: 'body', x, y: 53 - 6 * Math.sqrt(Math.max(0, 1 - d * d)), h: 11 + 5 * Math.cos(d * 1.4), w: 7, lean: d * 4, ph: ph(i + 9) });
    }
    for (const [x, y, lean] of [[35, 64, -4], [36, 72, -4], [38, 80, -3], [40, 88, -2], [65, 64, 4], [64, 72, 4], [62, 80, 3], [60, 88, 2]]) {
      TONGUES.push({ part: 'body', x, y, h: 9, w: 6, lean, ph: ph(x + y) });
    }
    for (const side of ['near', 'far']) {
      for (const k of [0.2, 0.45, 0.7, 0.9]) TONGUES.push({ part: side, k, h: 10 - k * 3, w: 6, lean: side === 'near' ? -1.5 : 1.5, ph: ph(k * 10 + (side === 'near' ? 1 : 5)) });
    }
  })();

  /** A tapered piece from a to b (half-widths wa, wb). */
  function seg(b, a, c, wa, wb, col) {
    const dx = c[0] - a[0], dy = c[1] - a[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
    b.poly([[R(a[0] + nx * wa), R(a[1] + ny * wa)], [R(c[0] + nx * wb), R(c[1] + ny * wb)], [R(c[0] - nx * wb), R(c[1] - ny * wb)], [R(a[0] - nx * wa), R(a[1] - ny * wa)]], col);
  }

  /** One flame: from a base (x, y) up to its tip, licking sideways; its edge a shade lighter, its heart darker. */
  function tongue(b, x, y, h, w, sway, cols) {
    const tip = [R(x + sway), R(y - h)];
    const shape = (s) => [[R(x - (w / 2) * s), R(y + 2)], [R(x - w * 0.3 * s + sway * 0.35), R(y - h * 0.45 * s)], [R(x + sway * s), R(y - h * s)], [R(x + w * 0.25 * s + sway * 0.55), R(y - h * 0.5 * s)], [R(x + (w / 2) * s), R(y + 2)]];
    b.poly(shape(1), cols[0]);
    if (h > 5) b.poly(shape(0.72), cols[1]);
    if (h > 9) b.poly([[R(x - w * 0.2), R(y + 1)], [R(x + sway * 0.4), R(y - h * 0.45)], [R(x + w * 0.2), R(y + 1)]], cols[2]);
    return tip;
  }

  /** Where each flame is right now (and how big), for a pose at time t. */
  function flames(pose, t) {
    const A = { near: arm('near', pose), far: arm('far', pose) };
    const grow = (1 + pose.swell * 0.8 + pose.roar * 0.45) * (1 - pose.core * 0.6);
    return TONGUES.map((f) => {
      let x = f.x, y = f.y;
      if (f.part === 'near' || f.part === 'far') {
        const a = A[f.part], p = f.k < 0.5 ? mixP(a.sh, a.el, f.k * 2) : mixP(a.el, a.hd, (f.k - 0.5) * 2);
        x = p[0];
        y = p[1] - 2;
      }
      const flick = 0.72 + 0.28 * Math.sin(t * 9 + f.ph) + 0.1 * Math.sin(t * 23 + f.ph * 3);
      const h = Math.max(2, f.h * flick * grow * (f.part === 'head' ? 1 - pose.roar * 0.15 : 1));
      // (roaring, it all flares out from it instead of up)
      const sway = f.lean * (1 + pose.roar * 1.6) + Math.sin(t * 6 + f.ph * 1.7) * 1.8;
      return { x, y, h, w: f.w * (1 + pose.swell * 0.25), sway };
    });
  }

  function draw(pose, t) {
    const b = new PixelBuffer(FW, FH);
    const A = { near: arm('near', pose), far: arm('far', pose) };
    const F = flames(pose, t);
    // the fire first, then the dark of its body over the bottom of it
    for (const f of F) tongue(b, f.x, f.y, f.h, f.w, f.sway, [COL.outer, COL.mid, COL.deep]);
    // the smoke it trails where legs would be
    const s1 = Math.sin(t * 2.4) * 2, s2 = Math.sin(t * 2.4 + 1.2) * 3, s3 = Math.sin(t * 2.4 + 2.2) * 4;
    b.poly([[40, 86], [60, 86], [57 + s1, 100], [54 + s2, 112], [50 + s3, 123], [46 + s2, 111], [43 + s1, 99]], COL.deep);
    b.poly([[44, 92], [56, 92], [53 + s2, 108], [50 + s3, 117], [47 + s2, 106]], COL.core);
    // the body: shoulders, chest narrowing to the waist, the arms, the neck and the head
    b.ellipse(CX, 53, 19, 6, COL.core);
    b.poly([[31, 53], [69, 53], [63, 71], [59, 88], [41, 88], [37, 71]], COL.core);
    for (const side of ['near', 'far']) {
      const a = A[side];
      seg(b, a.sh, a.el, 4.5, 3.5, COL.core);
      seg(b, a.el, a.hd, 3.5, 2.5, COL.core);
      // the hand: three claws of fire
      const dx = a.hd[0] - a.el[0], dy = a.hd[1] - a.el[1], L = Math.hypot(dx, dy) || 1;
      for (const k of [-0.6, 0, 0.6]) {
        const ux = dx / L, uy = dy / L, cx = ux * Math.cos(k) - uy * Math.sin(k), cy = ux * Math.sin(k) + uy * Math.cos(k);
        seg(b, a.hd, [a.hd[0] + cx * 7, a.hd[1] + cy * 7], 1.5, 0.2, COL.deep);
      }
    }
    b.rect(45, 42, 10, 8, COL.core);
    // its head tipped back a touch when it roars
    const hy = HEAD.y - pose.roar * 2;
    b.ellipse(HEAD.x, hy, HEAD.rx, HEAD.ry, COL.core);
    b.poly([[42, hy + 4], [58, hy + 4], [53, hy + 13], [47, hy + 13]], COL.core);
    // fire moving up inside it, all over (it isn't a body on fire: it's made of the stuff)
    for (let i = 0; i < 9; i++) {
      const x = 37 + i * 3.2 + Math.sin(t * 5 + i) * 1.2;
      const y0 = 92 - ((t * 34 + i * 17) % 52);
      for (let k = 0; k < 6; k++) {
        const px = R(x + Math.sin((y0 - k) * 0.5 + i) * 0.8), py = R(y0 - k);
        if (b.get(px, py) === COL.core) b.set(px, py, k < 2 ? COL.deep : COL.mid);
      }
    }
    // its body showing through the fire: ribs, the line of its shoulders (in the light they're only darker)
    if (pose.core > 0.2) {
      for (let i = 0; i < 4; i++) {
        b.line(41 - i, 60 + i * 6, CX - 1, 63 + i * 6, COL.deep);
        b.line(59 + i, 60 + i * 6, CX + 1, 63 + i * 6, COL.deep);
      }
    }
    b.outline(() => COL.rim);
    // the flames' tips burning red-dark
    for (const f of F) {
      const tx = R(f.x + f.sway), ty = R(f.y - f.h);
      if (b.get(tx, ty)) b.set(tx, ty, COL.ember);
      if (f.h > 12 && b.get(tx, ty + 1)) b.set(tx, ty + 1, COL.rim);
    }
    return { canvas: b.toCanvas(), ax: AX, ay: AY };
  }

  /** What gives off light. */
  function drawGlow(pose, t) {
    const b = new PixelBuffer(FW, FH);
    const hy = HEAD.y - pose.roar * 2;
    // the eyes: red slits, angled down to the middle
    const eyeRows = [[[39, 41], -1], [[40, 44], 0], [[43, 45], 1]];
    for (const [[x0, x1], dy] of eyeRows) {
      b.hline(x0, x1, R(hy + dy), COL.eye);
      b.hline(2 * CX - x1, 2 * CX - x0, R(hy + dy), COL.eye);
    }
    b.set(42, R(hy), COL.eyeHot);
    b.set(58, R(hy), COL.eyeHot);
    if (pose.roar > 0.05 || pose.swell > 0.6) {
      // flaring
      b.hline(40, 42, R(hy - 2), COL.eye);
      b.hline(58, 60, R(hy - 2), COL.eye);
    }
    // the maw, torn open: jagged, red-hot deep inside
    if (pose.roar > 0.25) {
      const open = Math.round(1 + pose.roar * 5);
      const y0 = R(hy + 6);
      for (let x = 44; x <= 56; x++) {
        const edge = Math.abs(x - CX) / 6;
        const top = y0 + ((x * 7) % 3 === 0 ? 1 : 0) + Math.round(edge), bot = y0 + open - ((x * 5) % 3 === 0 ? 1 : 0) - Math.round(edge * 1.5);
        for (let y = top; y <= bot; y++) b.set(x, y, Math.abs(x - CX) < 3 && y > top + 1 && y < bot ? COL.mawHot : y === top || y === bot ? COL.mawDark : COL.maw);
      }
    }
    // embers at the tips of the tallest flames, flickering
    const F = flames(pose, t);
    F.forEach((f, i) => {
      if (f.h < 10 || (Math.floor(t * 10) + i) % 4 !== 0) return;
      b.set(R(f.x + f.sway), R(f.y - f.h), COL.hot);
    });
    // red light gathering in its hand
    if (pose.orb > 0.02) {
      const h = arm('near', pose).hd, r = 1 + pose.orb * 4;
      b.ellipse(R(h[0]), R(h[1]), r + 1, r + 1, COL.mawDark);
      b.ellipse(R(h[0]), R(h[1]), r, r, COL.eye);
      b.ellipse(R(h[0]), R(h[1]), Math.max(0.6, r * 0.45), Math.max(0.6, r * 0.45), COL.eyeHot);
    }
    // its veins, under the fire (when the fire thins off it)
    if (pose.core > 0.2) {
      for (let i = 0; i < 4; i++) {
        if ((i + Math.floor(t * 6)) % 2) continue;
        b.line(41 - i, 60 + i * 6, CX - 1, 63 + i * 6, COL.vein);
        b.line(59 + i, 60 + i * 6, CX + 1, 63 + i * 6, COL.vein);
      }
      b.ellipse(CX, 62, 2, 2, COL.hot); // something like a heart, burning in there
    }
    return { canvas: b.toCanvas(), ax: AX, ay: AY };
  }

  // frames are made once and kept (by pose, rounded, and by twelfths of a second, in a two-second loop)
  const q = (v, n) => Math.round(Math.max(0, Math.min(1, v || 0)) * n) / n;
  const cache = new Map();
  function keep(kind, pose, t, make) {
    const P = { cast: q(pose.cast, 4), sky: q(pose.sky, 4), swell: q(pose.swell, 6), roar: q(pose.roar, 4), core: q(pose.core, 4), orb: q(pose.orb, 6) };
    const fi = Math.floor(t * 12) % 24;
    const key = kind + '|' + P.cast + '|' + P.sky + '|' + P.swell + '|' + P.roar + '|' + P.core + '|' + (kind === 'glow' ? P.orb : '') + '|' + fi;
    let f = cache.get(key);
    if (!f) {
      f = make(P, fi / 12);
      cache.set(key, f);
      if (cache.size > 220) cache.delete(cache.keys().next().value);
    }
    return f;
  }

  NT.BlackSoulArt = {
    W: FW, H: FH,
    frame: (pose, t) => keep('body', pose, t, draw),
    glow: (pose, t) => keep('glow', pose, t, drawGlow),
    EYES: { x: 0, y: HEAD.y - AY }, // (the middle of the two)
    HAND: (pose) => { const h = arm('near', pose).hd; return { x: h[0] - AX, y: h[1] - AY }; },
    MAW: { x: 0, y: HEAD.y + 8 - AY },
    CHEST: { x: 0, y: 62 - AY },
    // where it's weak (you can see, if you look): the heart burning in its chest, the base of its neck, its near shoulder
    WEAK: [{ x: 0, y: 62 - AY }, { x: 0, y: 46 - AY }, { x: 33 - AX, y: 55 - AY }],
  };
})(window.NT);
