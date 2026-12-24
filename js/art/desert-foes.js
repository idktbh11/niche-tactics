/*
 * The desert's creatures, drawn in code.
 *
 *   mummy     the side-view character generator, wrapped in bandages, eyes
 *             glowing, with an animation library of its own ('mummy': the
 *             shamble, the grab, the lash, the collapse)
 *   cactus    a saguaro on two stubby legs, arms and all, and a temper
 *   scorpion  low and wide: six legs, two pincers, a segmented tail over the
 *             back with the sting on the end
 *   falcon    a desert falcon: wings up / level / down / gliding / tucked for
 *             a dive (turned to the dive's angle)
 *   worm      a sand worm: ringed segments rising out of the ground, a
 *             round mouth full of teeth on top
 *   crab      a little sand crab, one big claw, eyes on stalks
 *   devil     a dust devil (drawn fresh every frame: it never holds still)
 *
 * Frames are { canvas, white (for hit flashes), ax, ay (the feet, or the
 * middle for the falcon) }, painted facing right, cached per pose, and
 * flipped for facing -1: art(pose)[facing].
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer, Utils } = NT;
  const C = (h) => Color.toInt(h);
  const { clamp, TAU } = Utils;
  const HA = NT.HeroAnims;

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

  /** Turn a buffer upside down, resting what was its top on the row `ground` (a dead bug on its back). */
  function flipOver(b, ground) {
    let top = b.h, bottom = -1;
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (b.data[y * b.w + x]) { top = Math.min(top, y); bottom = Math.max(bottom, y); }
    if (bottom < 0) return;
    const rows = [];
    for (let y = top; y <= bottom; y++) rows.push(b.data.slice(y * b.w, (y + 1) * b.w));
    b.data.fill(0);
    rows.reverse().forEach((r, i) => b.data.set(r, (ground - rows.length + 1 + i) * b.w));
  }

  /** A thick line from a to b, shaded (dark edge underneath, lit edge on top). */
  function limb(b, x0, y0, x1, y1, w, cols) {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= steps; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / steps), y = Math.round(y0 + ((y1 - y0) * i) / steps);
      for (let dy = 0; dy < w; dy++) for (let dx = 0; dx < w; dx++) b.set(x + dx - (w >> 1), y + dy - (w >> 1), dy === 0 ? cols[2] : dy === w - 1 ? cols[0] : cols[1]);
    }
  }

  // --- mummies ---------------------------------------------------------------------------------

  const MUMMY = {
    build: 'normal', skin: '#dccca4', top: '#d2c29a', top2: '#d2c29a', topStyle: 'shirt', bottom: '#c8b890', shoes: '#b0a078',
    hair: '#3a2e24', hairStyle: 'none', eyeColor: '#ffb43a', wrapped: true,
  };

  HA.register('mummy', () => {
    const { S, Anim, mix, breathe, withLegs, walkCycle, easeOut, easeInOut } = HA;
    // hunched forward, both arms held straight out in front of it
    const G = S({ b: [1, 1, 2, 0, 1], af: [5, 0, 10, -1], ab: [4, 1, 9, 0], lf: [2, 0, 2, 0], lb: [-1, 0, -2, 0], eyes: 'open' });
    const G2 = S({ b: [1, 2, 2, 0, 2], af: [5, 1, 10, 0], ab: [4, 2, 9, 1] }, G);
    const a = {};
    a.idle = breathe(G, G2, 22, 16);
    // the shamble: slow steps, the arms swaying out in front
    a.walk = new Anim(true);
    walkCycle(S({})).frames.forEach((f, i) => {
      const sway = i < 4 ? 0 : 1;
      a.walk.key(withLegs(S({ af: [5, sway, 10, sway - 1], ab: [4, 1 - sway, 9, -sway] }, i % 4 < 2 ? G : G2), f.spec), 8);
    });
    // the grab: arms up and back... then a lunge, and it clutches at you
    const up = S({ b: [-1, 0, -2, 0, 0], af: [2, -5, 5, -10], ab: [1, -5, 4, -10], eyes: 'wide' }, G);
    const reach = S({ b: [3, 1, 4, 0, 1], af: [6, -1, 13, -1], ab: [5, 0, 12, 1], lf: [4, 0, 6, 0], lb: [-3, 0, -6, 0], eyes: 'wide' }, G);
    const clutch = S({ af: [6, 0, 10, 2], ab: [5, 1, 9, 3] }, reach);
    a.grabWind = new Anim().key(G, 3).to(up, 4, 4, easeOut).key(up, 40);
    a.grab = new Anim().key(mix(up, reach, 0.5), 2).key(reach, 6).mark('hit').key(clutch, 8).mark('hitEnd').to(G, 4, 5, easeInOut);
    // the lash: the front arm cocked back over the shoulder, then flung out (the bandage itself is drawn in code)
    const cock = S({ b: [-1, 1, -2, 0, 0], af: [-2, -3, -6, -7], ab: [4, 1, 9, 0] }, G);
    const fling = S({ b: [2, 1, 3, 0, 1], af: [5, -1, 12, -3], ab: [3, 2, 6, 3] }, G);
    a.lashWind = new Anim().key(G, 3).to(cock, 3, 4, easeOut).key(cock, 40);
    a.lash = new Anim().key(fling, 4).mark('hit').key(fling, 16).mark('hitEnd').to(G, 4, 5, easeInOut);
    // down for good: onto its knees, then over on its face
    const kneel = S({ b: [1, 5, 2, 0, 2], af: [3, 4, 5, 8], ab: [2, 4, 4, 8], lf: [5, -1, 5, 0], lb: [-1, 4, -5, 0], eyes: 'closed' });
    a.collapse = new Anim().key(G, 4).to(kneel, 4, 5, easeInOut).key(kneel, 10).to(S({ tilt: -55 }, kneel), 3, 3, (x) => x * x).key(S({ tilt: -88 }, kneel), 90);
    return { anims: a, stance: G };
  });

  let mummyRig = null;
  function mummy() {
    if (!mummyRig) mummyRig = NT.HeroRig.forActor(MUMMY, HA.forClass('mummy'));
    return mummyRig;
  }

  // --- walking cacti ---------------------------------------------------------------------------

  const CG = ['#22482a', '#2f6a36', '#45883f', '#62a650', '#94cc6e'].map(C);
  const SPINE = C('#f2ecd0'), FLOWER = [C('#e05a8a'), C('#f4a0c0'), C('#fff0f4')];

  /**
   * pose: { step (0-3, walking), arms ('up' | 'down' | 'forward' | 'wind' | 'swing'), bob, puff (spines out,
   * swollen), hurt (eyes screwed shut), mouth ('shut' | 'open') }
   */
  function cactus(pose) {
    const key = 'cactus|' + [pose.step || 0, pose.arms || 'up', pose.bob || 0, pose.puff ? 1 : 0, pose.hurt ? 1 : 0, pose.mouth || 'shut'].join(',');
    return frame(key, 40, 52, 20, 51, (b) => {
      const cx = 20, bob = pose.bob || 0, top = 8 + bob, bottom = 43 + bob, half = pose.puff ? 6 : 5;
      // legs: two stubby ones, stepping
      const L = [[-3, 2], [-1, 3], [2, -1], [1, -2]][pose.step || 0];
      for (const [i, dx] of [[0, L[0]], [1, L[1]]]) {
        const x = cx + (i ? 1 : -3) + dx, cols = i ? [CG[1], CG[2], CG[3]] : [CG[0], CG[1], CG[2]];
        for (let y = bottom - 1; y <= 49; y++) for (let k = 0; k < 3; k++) b.set(x + k, y, k === 0 ? cols[0] : k === 2 ? cols[2] : cols[1]);
        b.hline(x - (i ? 0 : 1), x + 3, 50, cols[0]);
        b.hline(x - (i ? 0 : 1), x + 3, 51, CG[0]);
      }
      // the arms: elbows out, then up (or as the pose has them)
      const arm = (side, kind) => {
        const s = side, sx = cx + s * (half - 1), sy = top + 17;
        const cols = s > 0 ? [CG[1], CG[2], CG[3]] : [CG[0], CG[1], CG[2]];
        if (kind === 'up') { limb(b, sx, sy, sx + s * 6, sy, 4, cols); limb(b, sx + s * 6, sy, sx + s * 6, sy - 10, 4, cols); }
        else if (kind === 'down') { limb(b, sx, sy, sx + s * 5, sy + 2, 4, cols); limb(b, sx + s * 5, sy + 2, sx + s * 6, sy + 9, 4, cols); }
        else if (kind === 'forward') { limb(b, sx, sy, cx + 11, sy - 1, 4, cols); limb(b, cx + 11, sy - 1, cx + 16, sy - 3, 4, cols); }
        else if (kind === 'wind') { limb(b, sx, sy, sx + s * 4, sy - 6, 4, cols); limb(b, sx + s * 4, sy - 6, sx - s * 1, sy - 14, 4, cols); }
        else if (kind === 'swing') { limb(b, sx, sy, cx + 12, sy + 4, 4, cols); limb(b, cx + 12, sy + 4, cx + 17, sy + 11, 4, cols); }
      };
      const arms = pose.arms || 'up';
      arm(-1, arms === 'swing' || arms === 'wind' ? 'up' : arms === 'forward' ? 'down' : arms);
      // the trunk: rounded on top, ribbed, lit from the right
      for (let y = top; y <= bottom; y++) {
        const r = y - top < 2 ? 2 - (y - top) : 0;
        for (let x = cx - half + r; x <= cx + half - r; x++) {
          const u = (x - (cx - half)) / (2 * half);
          let k = u < 0.18 ? 1 : u < 0.5 ? 2 : u < 0.8 ? 3 : 2;
          if ((x - cx + 12) % 3 === 0 && y > top + 2) k = Math.max(0, k - 1);
          if (u > 0.55 && u < 0.75 && (y + x) % 5 === 0) k = 4;
          b.set(x, y, CG[k]);
        }
      }
      arm(1, arms === 'forward' ? 'forward' : arms);
      // the face: angry eyes under a frown, a mouth
      const ey = top + 9;
      if (pose.hurt) {
        b.line(cx, ey, cx + 2, ey + 1, CG[0]);
        b.line(cx + 2, ey + 1, cx, ey + 2, CG[0]);
        b.line(cx + 5, ey, cx + 3, ey + 1, CG[0]);
        b.line(cx + 3, ey + 1, cx + 5, ey + 2, CG[0]);
      } else {
        const eye = C('#1b1420'), glint = C('#ffffff');
        b.rect(cx, ey, 2, 2, eye);
        b.rect(cx + 4, ey, 2, 2, eye);
        b.set(cx, ey, glint);
        b.set(cx + 4, ey, glint);
        b.line(cx - 1, ey - 3, cx + 2, ey - 1, CG[0]); // the frown
        b.line(cx + 7, ey - 3, cx + 4, ey - 1, CG[0]);
      }
      if (pose.mouth === 'open') {
        b.rect(cx + 1, ey + 5, 4, 3, C('#3a1420'));
        b.hline(cx + 2, cx + 3, ey + 5, C('#f2ecd0'));
      } else {
        b.hline(cx + 1, cx + 4, ey + 6, CG[0]);
        b.set(cx + 4, ey + 5, CG[0]);
      }
      // spines: a few, or every one standing up
      const n = pose.puff ? 26 : 10;
      for (let i = 0; i < n; i++) {
        const y = top + 2 + ((i * 7) % (bottom - top - 3));
        const side = i % 2 ? 1 : -1;
        const x = cx + side * (half + 1);
        b.set(x, y, SPINE);
        if (pose.puff) b.set(x + side, y - 1, SPINE);
      }
      // a flower on top
      b.set(cx - 1, top - 1, FLOWER[0]);
      b.set(cx, top - 2, FLOWER[1]);
      b.set(cx + 1, top - 1, FLOWER[0]);
      b.set(cx, top - 1, FLOWER[2]);
    });
  }

  // --- scorpions -------------------------------------------------------------------------------

  const SC = ['#3a1f10', '#5c3418', '#7e4c22', '#a26a30', '#c8924a', '#ecc07a'].map(C);
  const STING = [C('#2a1810'), C('#e2483c')];

  /** pose: { step (0-3), claws ('open' | 'shut'), tail ('rest' | 'wind' | 'strike'), hurt, dead (on its back) } */
  function scorpion(pose) {
    const key = 'scorp|' + [pose.step || 0, pose.claws || 'shut', pose.tail || 'rest', pose.hurt ? 1 : 0, pose.dead ? 1 : 0].join(',');
    return frame(key, 46, 30, 21, 29, (b) => {
      const g = 28; // the ground row
      const step = pose.step || 0;
      // legs: three pairs, far side darker, each up at the knee and down to the ground
      for (let i = 0; i < 3; i++) {
        for (const far of [1, 0]) {
          const hipX = 13 + i * 5 + (far ? 1 : 0), hipY = 21;
          const ph = ((step + i + (far ? 2 : 0)) % 4);
          const fx = hipX + [-2, 0, 2, 0][ph] - 1, lift = ph === 3 ? 2 : 0;
          const kx = hipX + (far ? -1 : -3), ky = 18;
          const col = far ? SC[0] : SC[2];
          b.line(hipX, hipY, kx, ky, col);
          b.line(kx, ky, fx - 2, g - lift, col);
        }
      }
      // the tail, from the back of the abdomen up and over (a curve of shrinking segments, the sting on the end)
      const T = {
        rest: [[8, 18], [0, 3], [14, 3]],
        wind: [[8, 18], [-2, 2], [8, -1]],
        strike: [[8, 18], [12, -6], [32, 9]],
      }[pose.tail || 'rest'];
      const at = (t) => {
        const u = 1 - t;
        return [u * u * T[0][0] + 2 * u * t * T[1][0] + t * t * T[2][0], u * u * T[0][1] + 2 * u * t * T[1][1] + t * t * T[2][1]];
      };
      for (let i = 0; i <= 6; i++) {
        const [x, y] = at(i / 6.4), r = 2.6 - i * 0.22;
        b.ellipse(x + 2, y + 2, r, r, SC[i % 2 ? 2 : 3]);
        b.set(Math.round(x + 2), Math.round(y + 1), SC[4]);
      }
      const [tx, ty] = at(1), [px, py] = at(0.9);
      const dx = tx - px, dy = ty - py, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
      b.line(Math.round(tx + 2), Math.round(ty + 2), Math.round(tx + 2 + ux * 3 - uy * 2), Math.round(ty + 2 + uy * 3 + ux * 2), STING[0]);
      b.set(Math.round(tx + 2 + ux * 3 - uy * 2), Math.round(ty + 2 + uy * 3 + ux * 2), STING[1]);
      // the body: abdomen plates behind, the head shield in front
      for (let x = 8; x <= 27; x++) {
        const front = x > 20;
        const y0 = front ? 17 : 16 + (x < 11 ? 1 : 0), y1 = 22;
        for (let y = y0; y <= y1; y++) {
          let k = y === y0 ? 4 : y === y1 ? 1 : 3;
          if (!front && (x - 8) % 3 === 2) k = Math.max(1, k - 1); // plate seams
          if (front && y === y0 + 1 && x > 22) k = 5;
          b.set(x, y, SC[k]);
        }
      }
      b.set(26, 18, C('#1b1420')); // eyes
      b.set(24, 18, C('#1b1420'));
      // pincers: an arm out front, then the claw - open or shut
      b.line(27, 20, 31, 18, SC[2]);
      b.line(27, 21, 31, 19, SC[1]);
      const open = pose.claws === 'open';
      b.ellipse(33, 18, 2.6, 2, SC[3]);
      b.line(34, 17, 38, open ? 14 : 16, SC[4]);
      b.line(34, 19, 38, open ? 21 : 18, SC[2]);
      if (!open) b.set(38, 17, SC[3]);
      if (pose.hurt) b.set(25, 18, C('#ffffff'));
      if (pose.dead) flipOver(b, g);
    });
  }

  // --- falcons -------------------------------------------------------------------------------

  const FB = { wing: ['#33200f', '#54361f', '#76502e', '#a07648'].map(C), belly: ['#b8a888', '#e2d6bc', '#f6eedc'].map(C), head: C('#2e1e12'), cheek: C('#f2ead8'), beak: C('#e8b830'), tip: C('#3a2a20'), eye: C('#1b1420'), talon: C('#e8b830') };

  /** pose: { wing ('up' | 'mid' | 'down' | 'glide' | 'tuck'), talons (out), hurt }, optional angle (degrees, for a dive). */
  function falconBase(pose) {
    const key = 'falcon|' + [pose.wing || 'mid', pose.talons ? 1 : 0, pose.hurt ? 1 : 0].join(',');
    return frame(key, 32, 24, 16, 12, (b) => {
      const W = FB.wing;
      // the far wing (behind the body, darker)
      const wingTo = { up: [9, 1], mid: [3, 9], down: [8, 21], glide: [2, 6], tuck: [6, 11] }[pose.wing || 'mid'];
      const feather = (tipX, tipY, cols, spread) => {
        for (let i = 0; i < 5; i++) b.line(15 - i, 11, tipX + i * spread[0], tipY + i * spread[1], cols[i % 2 ? 1 : 2]);
        for (let i = 0; i < 3; i++) b.set(tipX + i * spread[0] - (spread[0] ? 0 : 1), tipY + i * spread[1], cols[0]); // the finger feathers
      };
      const spread = { up: [1, 0], mid: [0, 1], down: [1, 0], glide: [0, 1], tuck: [1, 0] }[pose.wing || 'mid'];
      feather(wingTo[0] + 2, wingTo[1] + (pose.wing === 'down' ? -1 : 1), [W[0], W[0], W[1]], spread);
      // the tail fan
      b.poly([[4, 11], [10, 10], [10, 14], [4, 15]], W[1]);
      b.line(4, 12, 9, 12, W[2]);
      b.line(4, 14, 9, 13, W[0]);
      // the body: back above, pale streaked belly below
      b.ellipse(15, 12, 6.5, 3.4, W[2]);
      b.ellipse(16, 13.4, 5.2, 2.2, FB.belly[1]);
      for (const x of [13, 16, 19]) b.set(x, 14, FB.belly[0]);
      // the head: dark cap, white cheek, a hooked beak
      b.ellipse(22, 9.5, 3, 2.6, FB.head);
      b.set(22, 11, FB.cheek);
      b.set(23, 11, FB.cheek);
      b.set(23, 9, FB.eye);
      b.set(24, 9, FB.cheek);
      b.hline(25, 26, 10, FB.beak);
      b.set(26, 11, FB.tip);
      // talons, if they're out
      if (pose.talons) {
        b.line(18, 15, 21, 18, FB.talon);
        b.line(16, 15, 18, 18, FB.talon);
        b.hline(20, 22, 18, FB.tip);
        b.hline(17, 19, 18, FB.tip);
      }
      // the near wing
      feather(wingTo[0], wingTo[1], [W[1], W[2], W[3]], spread);
      if (pose.hurt) b.set(23, 9, C('#ffffff'));
    });
  }

  function falcon(pose) {
    const base = falconBase(pose);
    const deg = Math.round((pose.angle || 0) / 15) * 15;
    if (!deg) return base;
    const key = 'falconTurn|' + [pose.wing, pose.talons ? 1 : 0, pose.hurt ? 1 : 0, deg].join(',');
    let f = cache.get(key);
    if (!f) {
      const turn = (fr, d) => {
        const canvas = NT.EnemyArt.rotated(fr.canvas, d);
        return { canvas, white: NT.Sprite.silhouette(canvas, '#ffffff'), ax: canvas.width / 2, ay: canvas.height / 2 };
      };
      f = { 1: turn(base[1], deg), '-1': turn(base[-1], -deg) };
      cache.set(key, f);
    }
    return f;
  }

  // --- sand worms ------------------------------------------------------------------------------

  const WC = ['#5a2a24', '#82423a', '#a8624e', '#c6846a', '#e0a888', '#f4ceac'].map(C);
  const MAW = C('#4a0c14'), TOOTH = C('#f6eedc');

  /** pose: { out (0-1: how much of it is above the sand), sway (-2..2), bend (0-1, leaning in to bite), mouth ('shut' | 'open' | 'wide'), hurt } */
  function worm(pose) {
    const out = Math.round((pose.out || 0) * 12) / 12, sway = Math.round(pose.sway || 0), bend = Math.round((pose.bend || 0) * 4) / 4;
    const key = 'worm|' + [out, sway, bend, pose.mouth || 'shut', pose.hurt ? 1 : 0].join(',');
    return frame(key, 56, 86, 26, 85, (b) => {
      const ground = 85, height = Math.round(8 + out * 64);
      const segs = Math.max(2, Math.ceil(height / 6));
      const center = (u) => 26 + sway * u * u * 3 + bend * 12 * u * u;
      let topX = 26, topY = ground - height;
      for (let i = 0; i < segs; i++) {
        const u = i / Math.max(1, segs - 1);
        const yb = ground - i * 6, base = 21 - u * 5, cx = center(u);
        for (let y = yb - 6; y <= yb; y++) {
          if (y < ground - height) continue;
          const r = (yb - y) / 6; // up through this ring
          const w = base + Math.sin(r * Math.PI) * 3; // each ring bulges out in its middle
          for (let x = Math.round(cx - w / 2); x <= Math.round(cx + w / 2); x++) {
            const v = (x - (cx - w / 2)) / w;
            let k = v < 0.14 ? 1 : v < 0.42 ? 2 : v < 0.72 ? 3 : 4;
            if (y === yb - 6) k = 0; // the groove between rings
            else if (y === yb - 5 && v > 0.35 && v < 0.9) k = 5; // light catching the ring's top edge
            else if (r < 0.2 && v < 0.5) k = Math.max(0, k - 1);
            if ((x * 3 + y * 5) % 17 === 0 && k > 1) k--;
            b.set(x, y, WC[k]);
          }
          // bristles along its sides, one per ring
          if (y === yb - 3) {
            b.set(Math.round(cx - w / 2) - 1, y, WC[0]);
            b.set(Math.round(cx - w / 2) - 2, y - 1, WC[0]);
            b.set(Math.round(cx + w / 2) + 1, y, WC[1]);
            b.set(Math.round(cx + w / 2) + 2, y - 1, WC[1]);
          }
        }
        topX = cx;
      }
      // a lip round the top, where the head is
      b.ellipse(topX, topY + 3, 9, 3, WC[3]);
      b.hline(Math.round(topX - 7), Math.round(topX + 7), topY + 1, WC[4]);
      // the head on top: a mouth ringed with teeth (or shut tight in three plates)
      const hx = Math.round(topX), hy = topY + 2;
      if (pose.mouth === 'open' || pose.mouth === 'wide') {
        const r = pose.mouth === 'wide' ? 7 : 5;
        b.ellipse(hx + 2, hy, r, r * 0.6, MAW);
        for (let a = 0; a < 12; a++) {
          const ang = (a / 12) * TAU;
          b.set(Math.round(hx + 2 + Math.cos(ang) * r), Math.round(hy + Math.sin(ang) * r * 0.6), TOOTH);
          if (a % 2) b.set(Math.round(hx + 2 + Math.cos(ang) * (r - 1.5)), Math.round(hy + Math.sin(ang) * (r - 1.5) * 0.6), TOOTH);
        }
        b.ellipse(hx + 2, hy + 1, r * 0.35, r * 0.2, C('#1a0408'));
      } else {
        b.ellipse(hx, hy + 1, 8, 4, WC[3]);
        b.line(hx, hy - 2, hx, hy + 4, WC[0]);
        b.line(hx - 6, hy + 2, hx, hy, WC[0]);
        b.line(hx + 6, hy + 2, hx, hy, WC[0]);
      }
      // little black eyes on the front of the head
      b.set(hx + 7, hy + 5, C('#1b1420'));
      b.set(hx + 7, hy + 6, C('#1b1420'));
      if (pose.hurt) b.set(hx + 7, hy + 5, C('#ffffff'));
    });
  }

  // --- sand crabs ------------------------------------------------------------------------------

  const CR = ['#6a1e10', '#a8361c', '#d4562a', '#f08646', '#ffbe8c'].map(C);

  /**
   * Seen from the front, the way a crab goes about (sideways): a wide domed shell, a pincer held up
   * either side, eyes on stalks, three legs a side scuttling. pose: { step (0 | 1), claw ('open' |
   * 'shut'), hurt, dead (on its back) }
   */
  function crab(pose) {
    const key = 'crab|' + [pose.step || 0, pose.claw || 'shut', pose.hurt ? 1 : 0, pose.dead ? 1 : 0].join(',');
    return frame(key, 26, 16, 13, 15, (b) => {
      const g = 15, st = pose.step || 0, open = pose.claw === 'open', ink = C('#1b1420');
      // legs: three a side, splayed out, every other one lifted
      for (let i = 0; i < 3; i++) {
        const lift = (i + st) % 2;
        b.line(9 + i, 12, 4 + i * 2, g - lift, CR[1]);
        b.line(17 - i, 12, 22 - i * 2, g - (1 - lift), CR[1]);
      }
      // arms up to the pincers (lower when they're snapping)
      const py = open ? 4 : 5;
      limb(b, 8, 10, 5, py + 2, 2, [CR[0], CR[1], CR[2]]);
      limb(b, 18, 10, 21, py + 2, 2, [CR[0], CR[1], CR[2]]);
      // the shell: wide and domed, lit along the top, a darker rim underneath
      b.ellipse(13, 10.5, 7.5, 3.8, CR[2]);
      b.ellipse(13, 9.4, 5.6, 2.3, CR[3]);
      b.hline(10, 16, 8, CR[4]);
      b.hline(8, 18, 13, CR[1]);
      b.set(9, 10, CR[4]);
      b.set(17, 10, CR[4]);
      // eyes on stalks, and a little mouth
      b.vline(11, 5, 7, CR[1]);
      b.vline(15, 5, 7, CR[1]);
      b.rect(10, 3, 2, 2, ink);
      b.rect(15, 3, 2, 2, ink);
      if (pose.hurt) {
        b.set(10, 3, C('#ffffff'));
        b.set(16, 3, C('#ffffff'));
      } else {
        b.set(11, 3, C('#ffffff'));
        b.set(16, 3, C('#ffffff'));
      }
      b.hline(12, 14, 12, CR[0]);
      // the pincers: a fat claw each side, split at the top (wide open when it's about to snap)
      for (const cx of [4, 22]) {
        b.ellipse(cx, py + 1.5, 2.7, 2.6, CR[3]);
        b.set(cx - 1, py + 2, CR[4]);
        b.set(cx, py - 1, 0);
        b.set(cx, py, 0);
        if (open) {
          b.set(cx, py + 1, 0);
          b.set(cx - 1, py - 1, 0);
          b.set(cx + 1, py - 1, 0);
        }
      }
      if (pose.dead) flipOver(b, g);
    });
  }

  // --- dust devils ---------------------------------------------------------------------------

  const DEVIL = { light: '#fffaf0', mid: '#f4e0b8', dark: '#a87a4c', edge: '#8a6040', grit: ['#6a4e34', '#4a3424', '#8a6a48'] }; // (pale dust, dark-edged: it shows against the sand and the sky)

  /**
   * A dust devil standing on (x, base): a column of sand spinning, wider as it goes up, leaning with the
   * wind, bits of grit and twigs whirling round in it, its foot kicking up sand. k (0-1): how strong it is.
   */
  function drawDevil(ctx, x, base, height, time, k, seed = 0) {
    const h = height * (0.35 + 0.65 * k);
    const dither = NT.Transitions.ditherStyle(ctx, 0.6, DEVIL.mid);
    // its shadow on the sand (cast left, like everything's)
    ctx.fillStyle = NT.Transitions.ditherStyle(ctx, 0.45, '#7a4a2a') || '#7a4a2a';
    ctx.fillRect(Math.round(x - 14 * k - 10), base - 1, Math.round(24 * k + 10), 2);
    // the body: bands of sand, each a flattened ring turning
    for (let y = 0; y < h; y += 2) {
      const u = y / h;
      const lean = Math.sin(u * 3 + time * 1.6 + seed) * 4 * u + u * u * 6;
      const r = (3 + u * u * 18) * (0.6 + 0.4 * k);
      const cx = x + lean;
      const spin = time * 11 + y * 0.35 + seed;
      // the back half of the ring (dimmer), then the front
      ctx.fillStyle = dither || DEVIL.mid;
      ctx.fillRect(Math.round(cx - r), Math.round(base - y), Math.round(r * 2), 2);
      // its edges, darker (so it stands out against the sand)
      ctx.fillStyle = DEVIL.edge;
      ctx.fillRect(Math.round(cx - r), Math.round(base - y), 1, 2);
      ctx.fillRect(Math.round(cx + r) - 1, Math.round(base - y), 1, 2);
      for (let j = 0; j < 3; j++) {
        const a = spin + j * 2.1;
        const sx = cx + Math.cos(a) * r;
        const front = Math.sin(a) > 0;
        ctx.fillStyle = front ? DEVIL.light : DEVIL.dark;
        ctx.fillRect(Math.round(sx) - (front ? 3 : 1), Math.round(base - y), front ? 6 : 2, front ? 2 : 1);
      }
    }
    // grit and twigs whirling round in it
    for (let i = 0; i < 10; i++) {
      const u = ((i * 0.37 + time * 0.25 + seed) % 1);
      const y = u * h, r = (4 + u * u * 20) * (0.6 + 0.4 * k);
      const a = time * (6 + i) + i * 1.7;
      const lean = Math.sin(u * 3 + time * 1.6 + seed) * 4 * u + u * u * 6;
      ctx.fillStyle = DEVIL.grit[i % 3];
      ctx.fillRect(Math.round(x + lean + Math.cos(a) * r), Math.round(base - y + Math.sin(a) * 1.5), i % 4 ? 1 : 2, 1);
    }
    // its foot: sand kicked out round the bottom
    ctx.fillStyle = dither || DEVIL.mid;
    ctx.fillRect(Math.round(x - 10 * k - 4), base - 3, Math.round(20 * k + 8), 3);
    ctx.fillStyle = DEVIL.light;
    for (let i = 0; i < 6; i++) {
      const a = time * 9 + i;
      ctx.fillRect(Math.round(x + Math.cos(a) * (8 + 6 * k)), base - 1 - (i % 3), 1, 1);
    }
  }

  NT.DesertFoesArt = { mummy, cactus, scorpion, falcon, worm, crab, drawDevil, MUMMY };
})(window.NT);
