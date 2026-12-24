/*
 * The frostlands' creatures, drawn in code (what they do: js/game/play/frost-foes.js).
 *
 *   snowman   three balls of snow, a top hat, a scarf, stick arms, coal for eyes and a carrot for a
 *             nose. Asleep it's just a snowman (it isn't); awake, the coals glow and the brows come
 *             down. Knocked to bits: a heap, its head rolled off to one side
 *   golem     a hulk of glacier ice: block legs, huge fists, crystals growing out of its back, a cold
 *             light in its chest and in its eyes. Broken: a pile of ice blocks
 *   wolf      a grey frost wolf, pale underneath: standing, walking, running, crouched to spring, in
 *             the air, biting, howling, dead on its side
 *   penguin   standing, waddling, squawking, flat out on its belly sliding at you, dead on its back
 *   bits      shot() (a thrown snowball), spike(h, seed) (ice bursting out of the ground: the golem's)
 *
 * Frames are { canvas, white (for hit flashes), ax, ay (the feet) }, painted facing right, cached per
 * pose, and flipped for facing -1: art(pose)[facing].
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer } = NT;
  const C = (h) => Color.toInt(h);
  const { clamp } = NT.Utils;
  const bayer = PixelBuffer.bayer;

  const cache = new Map();
  /** A frame both ways round, painted once (paint draws it facing right into a w x h buffer). */
  function frame(key, w, h, ax, ay, paint, outline = 0.45) {
    let f = cache.get(key);
    if (f) return f;
    const b = new PixelBuffer(w, h);
    paint(b);
    if (outline) b.outline((c) => Color.darkenInt(c, outline));
    const canvas = b.toCanvas();
    const white = NT.Sprite.silhouette(canvas, '#ffffff');
    f = { 1: { canvas, white, ax, ay }, '-1': { canvas: NT.Sprite.flip(canvas), white: NT.Sprite.flip(white), ax: w - 1 - ax, ay } };
    cache.set(key, f);
    return f;
  }

  /** Pick from a ramp by a level 0-1, dithered between neighbours. */
  function shadeAt(ramp, L, x, y) {
    const t = clamp(L, 0, 1) * (ramp.length - 1);
    let k = Math.floor(t);
    if (t - k > bayer(x, y)) k++;
    return ramp[Math.min(ramp.length - 1, k)];
  }

  /** A filled ball, lit from the upper right and darker round the lower left (base: how light it is overall). */
  function ball(b, cx, cy, rx, ry, ramp, base = 0.72, only = false) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry, d2 = dx * dx + dy * dy;
        if (d2 > 1) continue;
        const c = shadeAt(ramp, base + (dx - dy) * 0.16 - d2 * 0.2, x, y);
        if (only) b.paint(x, y, c);
        else b.set(x, y, c);
      }
    }
  }

  /** A thick line from a to b, shaded across (dark edge underneath, lit edge on top). */
  function limb(b, x0, y0, x1, y1, w, cols) {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= steps; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / steps), y = Math.round(y0 + ((y1 - y0) * i) / steps);
      for (let dy = 0; dy < w; dy++) for (let dx = 0; dx < w; dx++) b.set(x + dx - (w >> 1), y + dy - (w >> 1), dy === 0 ? cols[2] : dy === w - 1 ? cols[0] : cols[1]);
    }
  }

  /** Fill a polygon, then shade every pixel of it with fn(x, y) (so a shape can be lit however it likes). */
  const MARK = C('#ff00fe');
  function shadedPoly(b, pts, fn) {
    b.poly(pts, MARK);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of pts) {
      x0 = Math.min(x0, x); x1 = Math.max(x1, x);
      y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    for (let y = Math.floor(y0); y <= Math.ceil(y1); y++) {
      for (let x = Math.floor(x0); x <= Math.ceil(x1); x++) if (b.get(x, y) === MARK) b.set(x, y, fn(x, y));
    }
  }

  const SNOW = ['#5a6c96', '#7a8db8', '#9db0d6', '#c2d2ec', '#e2ebf8', '#ffffff'].map(C);
  const ICE = ['#1c3358', '#2a4f86', '#3f74b0', '#68a4d8', '#a6d8f4', '#e6f8ff'].map(C);
  const INK = C('#1b1420');

  // --- the snowman -----------------------------------------------------------------------------

  const COAL = C('#1b1420'), EMBER = C('#ff6a3a');
  const CARROT = [C('#ffb060'), C('#f08a2a'), C('#c85a1a')];
  const STICK = [C('#3a2a2a'), C('#6a4c44'), C('#8a6a58')];
  const HAT = ['#1a1c2a', '#2c2f44', '#474b68'].map(C);
  const SCARF = ['#24505e', '#3a8a8a', '#7ad0c8'].map(C);

  /**
   * pose: { bob (0, 1 squashed down, 2 stretched up), arms ('rest' | 'up' | 'wind' | 'throw' | 'slap'),
   * face ('asleep' | 'angry' | 'yell' | 'hurt') } - or { heap: true }: knocked to bits.
   */
  function snowman(pose) {
    const key = 'snowman|' + (pose.heap ? 'heap' : [pose.bob || 0, pose.arms || 'rest', pose.face || 'asleep'].join(','));
    return frame(key, 44, 58, 21, 57, (b) => {
      if (pose.heap) {
        snowHeap(b);
        return;
      }
      const G = 57, cx = 21, sq = pose.bob === 1 ? 1 : pose.bob === 2 ? -1 : 0;
      const rB = [10 + sq, 9 - sq], cyB = G + 0.5 - rB[1];
      const cyM = cyB - rB[1] - 5.5 + sq * 2, cyH = cyM - 11.5 + sq;
      const hx = cx + 1, hy = Math.round(cyH), my = Math.round(cyM);
      const arms = pose.arms || 'rest', face = pose.face || 'asleep';
      const ARMS = {
        rest: { f: [cx + 13, my - 8], b: [cx - 12, my - 7] },
        up: { f: [cx + 10, my - 16], b: [cx - 10, my - 16] },
        wind: { f: [cx - 5, my - 17], b: [cx - 12, my - 2] },
        throw: { f: [cx + 15, my - 11], b: [cx - 13, my - 1] },
        slap: { f: [cx + 16, my + 3], b: [cx - 12, my - 9] },
      }[arms];
      // a stick arm, a twig off it, twig fingers on the end
      const stick = (x0, y0, [x1, y1], back) => {
        const main = back ? STICK[0] : STICK[1], lit = back ? STICK[0] : STICK[2];
        b.line(x0, y0, x1, y1, main);
        b.line(x0, y0 + 1, Math.round((x0 + x1) / 2), Math.round((y0 + y1) / 2) + 1, STICK[0]);
        const s = Math.sign(x1 - x0) || 1;
        b.line(x1, y1, x1 + s * 2, y1 - 2, lit);
        b.line(x1, y1, x1 + s * 2, y1 + 1, main);
        const mx = Math.round(x0 + (x1 - x0) * 0.6), mY = Math.round(y0 + (y1 - y0) * 0.6);
        b.line(mx, mY, mx + s, mY - 2, main);
      };
      stick(cx - 5, my - 2, ARMS.b, true);
      // the scarf's tail, blowing out behind
      const ny = my - 6;
      for (let i = 0; i < 7; i++) {
        const x = cx - 5 - i, y = ny + 1 + Math.round(i * 0.5 + Math.sin(i * 1.3) * 0.6);
        b.set(x, y, SCARF[i % 3 === 2 ? 2 : 1]);
        b.set(x, y + 1, SCARF[0]);
      }
      ball(b, cx, cyB, rB[0], rB[1], SNOW, 0.7);
      ball(b, cx, cyM, 7, 7, SNOW, 0.74);
      for (const dy of [-2, 1, 4]) b.set(cx + 3, my + dy, COAL); // coal buttons
      // the scarf round its neck
      for (let x = cx - 5; x <= cx + 5; x++) {
        b.set(x, ny, SCARF[x % 3 === 0 ? 2 : 1]);
        b.set(x, ny + 1, SCARF[x % 3 === 0 ? 1 : 0]);
      }
      ball(b, hx, cyH, 5.5, 5, SNOW, 0.8);
      // the face: coal eyes (glowing, awake, under brows come down), a carrot, a mouth of coal
      if (face === 'hurt') {
        b.set(hx, hy - 3, COAL); b.set(hx + 1, hy - 2, COAL); b.set(hx, hy - 1, COAL);
        b.set(hx + 5, hy - 3, COAL); b.set(hx + 4, hy - 2, COAL); b.set(hx + 5, hy - 1, COAL);
      } else {
        for (const ex of [hx + 1, hx + 4]) {
          b.set(ex, hy - 1, COAL);
          b.set(ex, hy - 2, face === 'asleep' ? COAL : EMBER);
        }
        if (face !== 'asleep') {
          b.line(hx, hy - 4, hx + 2, hy - 3, COAL);
          b.line(hx + 5, hy - 4, hx + 3, hy - 3, COAL);
        }
      }
      b.hline(hx + 4, hx + 8, hy, CARROT[1]);
      b.set(hx + 9, hy, CARROT[0]);
      b.hline(hx + 4, hx + 7, hy + 1, CARROT[2]);
      if (face === 'yell') {
        b.rect(hx + 1, hy + 2, 3, 2, COAL);
      } else if (face === 'asleep') {
        for (const [x, y] of [[0, 2], [1, 3], [3, 3], [4, 2]]) b.set(hx + x, hy + y, COAL);
      } else {
        for (const [x, y] of [[0, 3], [1, 2], [3, 2], [4, 3]]) b.set(hx + x, hy + y, COAL);
      }
      // the hat
      b.hline(hx - 5, hx + 5, hy - 5, HAT[1]);
      b.hline(hx - 4, hx + 4, hy - 6, HAT[2]);
      for (let y = hy - 12; y <= hy - 7; y++) {
        b.set(hx - 3, y, HAT[0]);
        b.hline(hx - 2, hx + 2, y, HAT[1]);
        b.set(hx + 3, y, HAT[2]);
      }
      b.hline(hx - 3, hx + 3, hy - 8, SCARF[1]); // its band
      stick(cx + 5, my - 2, ARMS.f, false);
      if (arms === 'wind') ball(b, ARMS.f[0] - 1, ARMS.f[1] - 2.5, 2.6, 2.6, SNOW, 0.86); // the snowball it's about to throw
    });
  }

  /** Knocked to bits: a heap of snow, a stick arm out of it, the hat on top, the head rolled off. */
  function snowHeap(b) {
    const G = 57, cx = 21;
    ball(b, cx, G - 3, 13, 4.6, SNOW, 0.7);
    ball(b, cx - 4, G - 6, 6, 3.4, SNOW, 0.78);
    ball(b, cx + 5, G - 5, 5, 3, SNOW, 0.76);
    b.line(cx + 6, G - 6, cx + 12, G - 12, STICK[1]);
    b.line(cx + 12, G - 12, cx + 14, G - 14, STICK[2]);
    b.line(cx + 10, G - 10, cx + 10, G - 13, STICK[1]);
    // the hat, upside down on the pile
    b.hline(cx - 6, cx + 2, G - 9, HAT[1]);
    for (let y = G - 8; y <= G - 5; y++) b.hline(cx - 4, cx, y, y === G - 6 ? SCARF[1] : HAT[y % 2]);
    // the head, rolled off to one side, crosses for eyes
    const hx = cx - 15, hy = G - 5;
    ball(b, hx, hy + 0.5, 4.6, 4.6, SNOW, 0.8);
    for (const [x, y] of [[-1, -2], [1, -2], [0, -1], [-1, 0], [1, 0]]) b.set(hx + x + 1, hy + y, COAL);
  }

  // --- the ice golem ---------------------------------------------------------------------------

  const GLOW = ['#3f9ec8', '#7ff0ff', '#c8ffff', '#ffffff'].map(C);

  /**
   * pose: { step (0-3, walking), arms ('rest' | 'raise' | 'slam' | 'wind' | 'punch' | 'roar'), glow (0-2: its
   * eyes and its heart, brighter as it winds up), hurt } - or { rubble: true }: broken up.
   */
  function golem(pose) {
    const key = 'golem|' + (pose.rubble ? 'rubble' : [pose.step || 0, pose.arms || 'rest', pose.glow || 0, pose.hurt ? 1 : 0].join(','));
    return frame(key, 76, 74, 34, 73, (b) => {
      if (pose.rubble) {
        golemRubble(b);
        return;
      }
      const G = 73, cx = 34, arms = pose.arms || 'rest';
      const glow = pose.hurt ? -1 : pose.glow || 0;
      // shoulder, elbow, fist (front arm and back arm)
      const A = {
        rest: { f: [[cx + 13, 34], [cx + 18, 45], [cx + 19, 55]], b: [[cx - 12, 34], [cx - 17, 45], [cx - 18, 55]] },
        raise: { f: [[cx + 11, 31], [cx + 12, 19], [cx + 6, 8]], b: [[cx - 9, 31], [cx - 9, 18], [cx - 3, 7]] },
        slam: { f: [[cx + 13, 34], [cx + 22, 47], [cx + 26, 65]], b: [[cx + 2, 34], [cx + 12, 48], [cx + 15, 66]] },
        wind: { f: [[cx + 11, 34], [cx + 4, 44], [cx - 6, 38]], b: [[cx - 12, 34], [cx - 15, 45], [cx - 11, 55]] },
        punch: { f: [[cx + 13, 33], [cx + 24, 35], [cx + 33, 35]], b: [[cx - 12, 34], [cx - 18, 43], [cx - 20, 51]] },
        roar: { f: [[cx + 13, 32], [cx + 21, 27], [cx + 25, 16]], b: [[cx - 12, 32], [cx - 20, 27], [cx - 24, 16]] },
      }[arms];
      const arm = (pts, back) => {
        const cols = back ? [ICE[0], ICE[1], ICE[2]] : [ICE[1], ICE[2], ICE[3]];
        limb(b, pts[0][0], pts[0][1], pts[1][0], pts[1][1], 7, cols);
        limb(b, pts[1][0], pts[1][1], pts[2][0], pts[2][1], 8, cols);
        // the fist: a block of ice, knuckles to the front
        const [fx, fy] = pts[2];
        for (let y = -5; y <= 4; y++) {
          for (let x = -5; x <= 5; x++) {
            if ((Math.abs(x) === 5 && Math.abs(y + 0.5) > 3.5)) continue; // (rounded off)
            const L = (back ? 0.3 : 0.48) + x * 0.025 - y * 0.03;
            b.set(fx + x, fy + y, shadeAt(ICE, L, fx + x, fy + y));
          }
        }
        b.hline(fx - 3, fx + 3, fy - 1, back ? ICE[0] : ICE[1]); // knuckles
        b.set(fx + 3, fy - 4, back ? ICE[2] : ICE[5]);
      };
      // the legs: two pillars of ice, stepping
      const st = pose.step || 0;
      const shift = [[-2, 2], [0, 0], [2, -2], [0, 0]][st], lift = [[0, 0], [0, 2], [0, 0], [2, 0]][st];
      [[cx - 10 + shift[0], lift[0], true], [cx + 2 + shift[1], lift[1], false]].forEach(([x0, up, back]) => {
        for (let y = G - 15; y <= G - 3 - up; y++) {
          for (let x = 0; x < 9; x++) b.set(x0 + x, y, shadeAt(ICE, (back ? 0.22 : 0.36) + x * 0.04, x0 + x, y));
        }
        for (let x = -1; x < 10; x++) for (let y = G - 3 - up; y <= G - up; y++) b.set(x0 + x, y, shadeAt(ICE, (back ? 0.26 : 0.42) + x * 0.03 - (y - G + 3) * 0.05, x0 + x, y));
      });
      arm(A.b, true);
      // crystals growing out of its back
      const crystal = (pts) => {
        shadedPoly(b, pts, (x, y) => shadeAt(ICE, 0.62 + (x - pts[1][0]) * 0.05 - (y - pts[1][1]) * 0.01, x, y));
        b.line(pts[1][0], pts[1][1], pts[2][0], pts[2][1], ICE[5]);
      };
      crystal([[cx - 17, G - 30], [cx - 25, G - 39], [cx - 13, G - 27]]);
      crystal([[cx - 15, G - 38], [cx - 23, G - 54], [cx - 9, G - 41]]);
      crystal([[cx - 8, G - 46], [cx - 11, G - 61], [cx - 2, G - 47]]);
      // the body: a faceted boulder of ice, lit from the upper right, cracked through
      const body = [[cx - 14, G - 12], [cx - 18, G - 27], [cx - 14, G - 42], [cx - 6, G - 48], [cx + 8, G - 49], [cx + 16, G - 42], [cx + 18, G - 27], [cx + 14, G - 12]];
      shadedPoly(b, body, (x, y) => {
        const u = (x - (cx - 18)) / 36, v = (y - (G - 49)) / 37;
        const facet = [-0.06, 0.03, 0.09][(((Math.floor((x - cx + 30 + (y - G) * 0.35) / 9)) % 3) + 3) % 3];
        return shadeAt(ICE, 0.3 + u * 0.3 - v * 0.14 + facet, x, y);
      });
      for (const [x0, y0, pts] of [[cx - 6, G - 44, [[2, 5], [1, 9], [4, 14]]], [cx + 10, G - 36, [[-2, 4], [0, 9], [-3, 13]]], [cx - 12, G - 24, [[3, 3], [4, 8]]]]) {
        let px = x0, py = y0;
        for (const [dx, dy] of pts) {
          b.line(px, py, x0 + dx, y0 + dy, ICE[0]);
          px = x0 + dx;
          py = y0 + dy;
        }
      }
      // its heart: a cold light deep in the ice
      const hx = cx + 3, hyy = G - 30;
      for (let y = -3; y <= 3; y++) {
        for (let x = -3; x <= 3; x++) {
          const d = Math.hypot(x, y);
          if (d > 3.2) continue;
          const k = 1 - d / 3.2 + glow * 0.18;
          if (bayer(hx + x, hyy + y) < k) b.set(hx + x, hyy + y, d < 1.2 && glow > 0 ? GLOW[3] : d < 2 ? GLOW[2] : GLOW[1]);
        }
      }
      // snow lying on its shoulders
      for (let x = cx - 13; x <= cx + 15; x++) {
        let y = G - 50;
        while (y < G - 30 && b.get(x, y) === 0) y++;
        if (y >= G - 30) continue;
        const deep = 2 + (Math.sin(x * 0.7) > 0.3 ? 1 : 0);
        for (let k = 0; k < deep; k++) b.set(x, y + k, k === 0 ? SNOW[5] : SNOW[4]);
      }
      // the head: a block of darker ice sunk into the shoulders, a brow, the eyes
      const head = [[cx + 3, G - 46], [cx + 4, G - 55], [cx + 13, G - 56], [cx + 15, G - 49], [cx + 13, G - 44], [cx + 5, G - 44]];
      shadedPoly(b, head, (x, y) => shadeAt(ICE, 0.3 + (x - cx - 3) * 0.02 - (y - G + 56) * 0.012, x, y));
      b.hline(cx + 5, cx + 14, G - 53, ICE[5]);
      b.hline(cx + 6, cx + 14, G - 51, ICE[0]);
      const eye = glow < 0 ? ICE[2] : GLOW[Math.min(3, glow + 1)];
      for (const ex of [cx + 7, cx + 11]) {
        b.hline(ex, ex + 1, G - 50, eye);
        if (glow >= 2) b.set(ex + 1, G - 49, GLOW[1]);
      }
      if (arms === 'roar') {
        b.hline(cx + 6, cx + 13, G - 47, ICE[0]);
        b.hline(cx + 7, cx + 12, G - 46, ICE[0]);
        for (const x of [cx + 7, cx + 9, cx + 11]) b.set(x, G - 47, GLOW[1]);
      }
      arm(A.f, false);
    });
  }

  /** Broken up: a pile of ice blocks, its head on top, the light gone out of its eyes. */
  function golemRubble(b) {
    const G = 73, cx = 34;
    const block = (x0, y0, w, h, base) => {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) b.set(x0 + x, y0 + y, shadeAt(ICE, base + (x / w) * 0.2 - (y / h) * 0.12 + (y === 0 ? 0.12 : 0), x0 + x, y0 + y));
    };
    block(cx - 22, G - 4, 8, 5, 0.3);
    block(cx - 16, G - 7, 12, 8, 0.32);
    block(cx - 4, G - 9, 14, 10, 0.36);
    block(cx + 10, G - 6, 11, 7, 0.34);
    block(cx + 20, G - 4, 8, 5, 0.3);
    block(cx - 10, G - 14, 10, 7, 0.4);
    block(cx + 2, G - 15, 9, 7, 0.38);
    shadedPoly(b, [[cx - 20, G - 6], [cx - 30, G - 14], [cx - 17, G - 9]], (x, y) => shadeAt(ICE, 0.66, x, y));
    shadedPoly(b, [[cx + 15, G - 7], [cx + 26, G - 13], [cx + 18, G - 4]], (x, y) => shadeAt(ICE, 0.62, x, y));
    // the head, on top, dark
    for (let y = G - 21; y <= G - 15; y++) for (let x = cx - 4; x <= cx + 4; x++) b.set(x, y, shadeAt(ICE, 0.26 + (x - cx) * 0.02, x, y));
    b.hline(cx - 2, cx - 1, G - 18, ICE[0]);
    b.hline(cx + 2, cx + 3, G - 18, ICE[0]);
    for (let x = cx - 18; x <= cx + 18; x += 3) b.set(x, G - 1 - (x % 2), SNOW[5]);
  }

  // --- the frost wolf --------------------------------------------------------------------------

  const FUR = ['#262c40', '#3e4862', '#5e6a8a', '#8894b4', '#bcc6dc', '#eaf0f8'].map(C);
  const WEYE = C('#ffd84a'), MAW = C('#4a0c14'), TOOTH = C('#ffffff'), TONGUE = C('#e2483c'), INEAR = C('#8a6a7e');

  /** pose: { mode ('stand' | 'walk' | 'run' | 'crouch' | 'leap' | 'bite' | 'howl' | 'hurt' | 'dead'), step (0-5) } */
  function wolf(pose) {
    const mode = pose.mode || 'stand', step = (pose.step || 0) % 6;
    return frame('wolf|' + mode + ',' + (mode === 'walk' || mode === 'run' ? step : 0), 52, 34, 26, 33, (b) => paintWolf(b, mode, step));
  }

  function paintWolf(b, mode, step) {
    const G = 33, cx = 26;
    // where everything is, by what it's doing
    let body = [cx - 1, G - 13, 11, 5], head = [cx + 11, G - 18], ears = 'up', mouth = 'shut', eye = 'open';
    let tail = [[cx - 11, G - 16], [cx - 16, G - 15], [cx - 20, G - 11]];
    let legs = null; // [hipX, hipY, footX, footY, near, back]
    const stand = () => [[cx - 8, G - 10, cx - 9, G, false, true], [cx + 5, G - 10, cx + 6, G, false, false], [cx - 6, G - 10, cx - 6, G, true, true], [cx + 7, G - 10, cx + 8, G, true, false]];
    if (mode === 'walk' || mode === 'run') {
      const run = mode === 'run', amp = run ? 6 : 3, ph = (step / 6) * Math.PI * 2;
      if (run) {
        body = [cx - 1, G - 13, 12, 4.5];
        head = [cx + 12, G - 16];
        ears = 'back';
        tail = [[cx - 12, G - 15], [cx - 17, G - 16], [cx - 22, G - 15]];
      }
      // (walking: a trot, diagonal pairs together; running: a gallop, the front pair and the back pair)
      const off = run ? [0, 0.5, Math.PI, Math.PI + 0.5] : [Math.PI, 0, 0, Math.PI];
      legs = [[cx - 8, G - 10, false, true], [cx + 5, G - 10, false, false], [cx - 6, G - 10, true, true], [cx + 7, G - 10, true, false]].map(([hx, hy, near, back], i) => {
        const a = ph + off[i];
        return [hx, hy, hx + Math.round(Math.sin(a) * amp), G - Math.round(Math.max(0, Math.cos(a)) * (run ? 3 : 2)), near, back];
      });
    } else if (mode === 'crouch') {
      body = [cx - 2, G - 9, 11, 5];
      head = [cx + 10, G - 12];
      ears = 'back';
      tail = [[cx - 12, G - 10], [cx - 16, G - 7], [cx - 20, G - 4]];
      legs = [[cx - 9, G - 6, cx - 11, G, false, true], [cx + 4, G - 6, cx + 8, G, false, false], [cx - 7, G - 6, cx - 9, G, true, true], [cx + 6, G - 6, cx + 10, G, true, false]];
    } else if (mode === 'leap') {
      body = [cx, G - 16, 13, 4.5];
      head = [cx + 14, G - 20];
      ears = 'back';
      mouth = 'open';
      tail = [[cx - 12, G - 18], [cx - 17, G - 20], [cx - 23, G - 21]];
      legs = [[cx - 9, G - 14, cx - 19, G - 11, false, true], [cx + 6, G - 15, cx + 15, G - 12, false, false], [cx - 7, G - 14, cx - 18, G - 9, true, true], [cx + 8, G - 15, cx + 17, G - 10, true, false]];
    } else if (mode === 'bite') {
      head = [cx + 13, G - 16];
      mouth = 'open';
      ears = 'back';
    } else if (mode === 'howl') {
      head = [cx + 10, G - 21];
      mouth = 'howl';
      tail = [[cx - 11, G - 15], [cx - 15, G - 11], [cx - 18, G - 6]];
    } else if (mode === 'hurt') {
      body = [cx - 1, G - 13, 10.5, 6];
      head = [cx + 10, G - 16];
      ears = 'back';
      eye = 'shut';
      tail = [[cx - 11, G - 12], [cx - 14, G - 7], [cx - 16, G - 3]];
    } else if (mode === 'dead') {
      body = [cx, G - 4.5, 12, 4.5];
      head = [cx + 13, G - 4];
      ears = 'flat';
      eye = 'x';
      tail = [[cx - 12, G - 3], [cx - 17, G - 2], [cx - 22, G - 1]];
      legs = [[cx - 7, G - 6, cx - 4, G - 12, true, true], [cx - 5, G - 6, cx - 1, G - 11, false, true], [cx + 5, G - 6, cx + 9, G - 12, true, false], [cx + 7, G - 6, cx + 11, G - 11, false, false]];
    }
    if (!legs) legs = stand();
    const leg = ([hx, hy, fx, fy, near, back]) => {
      const cols = near ? [FUR[2], FUR[3], FUR[4]] : [FUR[0], FUR[1], FUR[2]];
      // the back legs bend backwards at the hock
      const kx = back ? Math.round((hx + fx) / 2) - 2 : Math.round((hx + fx) / 2) + 1, ky = Math.round((hy + fy) / 2) + (back ? 0 : 1);
      limb(b, hx, hy, kx, ky, 2, cols);
      limb(b, kx, ky, fx, fy, 2, cols);
      b.hline(fx - 1, fx + 1, fy, near ? FUR[4] : FUR[1]);
    };
    legs.filter((l) => !l[4]).forEach(leg);
    // the tail: bushy, pale at the tip
    for (let i = 0; i < tail.length - 1; i++) limb(b, tail[i][0], tail[i][1], tail[i + 1][0], tail[i + 1][1], i === 0 ? 4 : 3, [FUR[1], FUR[2], FUR[3]]);
    const [tx, ty] = tail[tail.length - 1];
    b.set(tx, ty, FUR[5]);
    b.set(tx - Math.sign(tail[1][0] - tail[0][0] || -1), ty, FUR[4]);
    // the body: darker along the back, pale underneath
    const [bx, by, rx, ry] = body;
    for (let y = Math.floor(by - ry); y <= Math.ceil(by + ry); y++) {
      for (let x = Math.floor(bx - rx); x <= Math.ceil(bx + rx); x++) {
        const dx = (x + 0.5 - bx) / rx, dy = (y + 0.5 - by) / ry;
        if (dx * dx + dy * dy > 1) continue;
        b.set(x, y, shadeAt(FUR, 0.34 + (dy + 1) * 0.24 + dx * 0.05, x, y));
      }
    }
    // the ruff at its chest
    if (mode !== 'dead') ball(b, head[0] - 4, head[1] + 5, 4, 4.5, FUR, 0.78);
    legs.filter((l) => l[4]).forEach(leg);
    // the head
    const [hx, hy] = [Math.round(head[0]), Math.round(head[1])];
    ball(b, hx, hy, 4.5, 4, FUR, 0.5);
    if (ears === 'up') {
      shadedPoly(b, [[hx - 3, hy - 2], [hx - 2, hy - 8], [hx, hy - 3]], (x, y) => FUR[2]);
      shadedPoly(b, [[hx, hy - 3], [hx + 1, hy - 8], [hx + 3, hy - 2]], (x, y) => FUR[3]);
      b.set(hx, hy - 5, INEAR);
    } else if (ears === 'back') {
      shadedPoly(b, [[hx - 2, hy - 2], [hx - 7, hy - 5], [hx + 1, hy - 4]], (x, y) => FUR[2]);
      shadedPoly(b, [[hx, hy - 3], [hx - 4, hy - 7], [hx + 3, hy - 3]], (x, y) => FUR[3]);
    } else {
      b.hline(hx - 5, hx - 1, hy - 2, FUR[1]);
    }
    if (mouth === 'howl') {
      // pointed at the sky
      shadedPoly(b, [[hx, hy - 2], [hx + 3, hy - 9], [hx + 6, hy - 8], [hx + 4, hy]], (x, y) => shadeAt(FUR, 0.66 + (x - hx) * 0.03, x, y));
      b.set(hx + 4, hy - 9, INK);
      b.line(hx + 4, hy - 5, hx + 5, hy - 3, MAW);
    } else if (mouth === 'open') {
      shadedPoly(b, [[hx + 2, hy - 2], [hx + 9, hy - 1], [hx + 9, hy + 1], [hx + 2, hy + 1]], (x, y) => shadeAt(FUR, 0.66, x, y));
      b.rect(hx + 3, hy + 1, 6, 2, MAW);
      b.set(hx + 4, hy + 2, TONGUE);
      shadedPoly(b, [[hx + 2, hy + 3], [hx + 7, hy + 3], [hx + 7, hy + 5], [hx + 2, hy + 5]], (x, y) => FUR[3]);
      b.set(hx + 8, hy + 1, TOOTH);
      b.set(hx + 6, hy + 2, TOOTH);
      b.set(hx + 9, hy - 1, INK);
    } else {
      shadedPoly(b, [[hx + 2, hy - 1], [hx + 9, hy + 1], [hx + 9, hy + 3], [hx + 2, hy + 3]], (x, y) => shadeAt(FUR, 0.62 + (y - hy) * -0.05, x, y));
      b.set(hx + 9, hy + 1, INK);
      b.hline(hx + 4, hx + 8, hy + 3, FUR[1]);
    }
    if (eye === 'open') {
      b.set(hx + 2, hy - 1, WEYE);
      b.hline(hx + 1, hx + 3, hy - 2, FUR[0]);
    } else if (eye === 'shut') {
      b.hline(hx + 1, hx + 3, hy - 1, FUR[0]);
    } else {
      b.set(hx + 1, hy - 2, INK); b.set(hx + 3, hy - 2, INK); b.set(hx + 2, hy - 1, INK); b.set(hx + 1, hy, INK); b.set(hx + 3, hy, INK);
    }
  }

  // --- the penguin -----------------------------------------------------------------------------

  const PEN = ['#121522', '#1e2434', '#2e364e', '#46506c'].map(C);
  const BELLY = ['#b8c6de', '#dde6f4', '#ffffff'].map(C);
  const BEAK = ['#b8601a', '#f0a038', '#ffd27a'].map(C);

  /** pose: { mode ('stand' | 'waddle' | 'squawk' | 'slide' | 'hurt' | 'dead'), step (0-3), flap } */
  function penguin(pose) {
    const mode = pose.mode || 'stand', step = (pose.step || 0) % 4;
    return frame('penguin|' + [mode, mode === 'waddle' ? step : 0, pose.flap ? 1 : 0].join(','), 38, 34, 19, 33, (b) => paintPenguin(b, mode, step, !!pose.flap));
  }

  function paintPenguin(b, mode, step, flap) {
    const G = 33, cx = 18;
    if (mode === 'slide') {
      // flat on its belly, beak first
      b.hline(cx - 14, cx - 12, G - 6, BEAK[1]);
      b.hline(cx - 14, cx - 12, G - 4, BEAK[0]);
      ball(b, cx - 1, G - 5, 11, 5, PEN, 0.5);
      for (let y = G - 4; y <= G; y++) for (let x = cx - 10; x <= cx + 9; x++) b.paint(x, y, shadeAt(BELLY, 0.5 + (y - G + 4) * -0.08, x, y));
      ball(b, cx + 9, G - 7, 4.5, 4.2, PEN, 0.55);
      ball(b, cx + 11, G - 7, 2, 2, BELLY, 0.9, true);
      b.set(cx + 12, G - 8, INK);
      b.hline(cx + 13, cx + 17, G - 7, BEAK[1]);
      b.hline(cx + 13, cx + 15, G - 6, BEAK[0]);
      limb(b, cx + 3, G - 9, cx - 8, G - 11, 2, [PEN[1], PEN[2], PEN[3]]);
      return;
    }
    if (mode === 'dead') {
      // over on its back, feet in the air
      ball(b, cx - 1, G - 4, 10, 4.5, PEN, 0.45);
      for (let y = G - 8; y <= G - 4; y++) for (let x = cx - 8; x <= cx + 7; x++) b.paint(x, y, shadeAt(BELLY, 0.7, x, y));
      ball(b, cx + 9, G - 4, 4, 4, PEN, 0.5);
      for (const [x, y] of [[-1, -2], [1, -2], [0, -1], [-1, 0], [1, 0]]) b.set(cx + 10 + x, G - 4 + y, BELLY[2]);
      b.vline(cx + 13, G - 7, G - 5, BEAK[1]);
      b.set(cx + 14, G - 7, BEAK[0]);
      for (const fx of [cx - 6, cx - 2]) {
        b.vline(fx, G - 12, G - 8, BEAK[0]);
        b.hline(fx - 1, fx + 1, G - 12, BEAK[1]);
      }
      return;
    }
    const sway = mode === 'waddle' ? [-1, 0, 1, 0][step] : 0;
    const lift = mode === 'waddle' ? [[1, 0], [0, 0], [0, 1], [0, 0]][step] : [0, 0];
    const out = flap || mode === 'squawk' || mode === 'hurt';
    // its feet
    b.hline(cx - 4, cx - 1, G - lift[0], BEAK[0]);
    b.hline(cx - 4, cx - 1, G - 1 - lift[0], BEAK[1]);
    b.hline(cx + 2, cx + 5, G - lift[1], BEAK[0]);
    b.hline(cx + 2, cx + 5, G - 1 - lift[1], BEAK[1]);
    // the far flipper
    limb(b, cx - 5 + sway, G - 17, out ? cx - 11 + sway : cx - 8 + sway, out ? G - 22 : G - 8, 2, [PEN[0], PEN[0], PEN[1]]);
    // the body, then its white front
    const bx = cx + sway * 0.5;
    ball(b, bx, G - 11.5, 7.5, 10, PEN, 0.45);
    for (let y = G - 20; y <= G - 2; y++) {
      for (let x = Math.floor(bx); x <= bx + 8; x++) {
        const dx = (x + 0.5 - (bx + 3)) / 4.6, dy = (y + 0.5 - (G - 10.5)) / 8.6;
        if (dx * dx + dy * dy <= 1) b.paint(x, y, shadeAt(BELLY, 0.62 + dx * 0.2 - dy * 0.15, x, y));
      }
    }
    // the head, and its white face
    const hx = cx + 1 + sway, hy = G - 21;
    ball(b, hx, hy, 5.5, 5, PEN, 0.5);
    ball(b, hx + 3, hy + 0.5, 2.6, 2.6, BELLY, 0.9, true);
    if (mode === 'hurt') {
      b.set(hx + 3, hy - 1, INK); b.set(hx + 4, hy, INK); b.set(hx + 3, hy + 1, INK);
    } else {
      b.set(hx + 4, hy, INK);
      b.line(hx + 2, hy - 3, hx + 4, hy - 2, PEN[0]); // a cross little brow
    }
    if (mode === 'squawk') {
      b.hline(hx + 5, hx + 8, hy, BEAK[2]);
      b.hline(hx + 5, hx + 9, hy + 1, BEAK[1]);
      b.hline(hx + 5, hx + 7, hy + 2, MAW);
      b.hline(hx + 5, hx + 8, hy + 3, BEAK[0]);
    } else {
      b.hline(hx + 5, hx + 8, hy + 1, BEAK[1]);
      b.hline(hx + 5, hx + 7, hy + 2, BEAK[0]);
    }
    // the near flipper
    limb(b, cx - 2 + sway, G - 17, out ? cx - 9 + sway : cx - 4 + sway, out ? G - 21 : G - 7, 3, [PEN[1], PEN[2], PEN[3]]);
  }

  // --- bits ------------------------------------------------------------------------------------

  /** A snowball, thrown (a little one). */
  function shot() {
    return frame('shot', 6, 6, 3, 3, (b) => ball(b, 3, 3, 2.6, 2.6, SNOW, 0.86), 0.35)[1].canvas;
  }

  /** A spike of ice out of the ground, h tall (seed: which way it leans, a bit). */
  function spike(h, seed) {
    return frame('spike|' + h + ',' + (seed % 3), 11, h + 1, 5, h, (b) => {
      const lean = (seed % 3) - 1;
      shadedPoly(b, [[0, h + 1], [5 + lean, 0], [6 + lean, 0], [11, h + 1]], (x, y) => shadeAt(ICE, x < 5 + lean * (1 - y / h) ? 0.48 : 0.8, x, y));
      b.line(5 + lean, 1, 7, h, ICE[5]);
      b.set(5 + lean, 0, C('#ffffff'));
    }, 0.4)[1].canvas;
  }

  // (tools: what they're painted with. The forest's creatures are too)
  NT.FrostFoesArt = { snowman, golem, wolf, penguin, shot, spike, SNOW, ICE, tools: { frame, shadeAt, ball, limb, shadedPoly } };
})(window.NT);
