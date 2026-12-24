/*
 * You, in the cutscenes (js/game/states/film-state.js): the same plain white character as on your sprite and in the
 * dialogue box (no nose, no mouth: it's all in the eyes - and, up close, the brows), drawn bigger and from where the
 * camera is - from the front, from behind, and from up above - and lit like the shot it's in (NT.Relief).
 *
 *   look(hero)          what you've got on, from the save: girl or boy (her hair, its colour), the winter coat (hood
 *                       up), the blanket, the jumpsuit, the hard hat (over the hood, if both: as on your sprite), the
 *                       wooden sword (in your right hand), the archer's bow (slung across your back, your arrows with
 *                       it), the fighter's wraps (round your forearms and fists), the sun mask (the desert: a rusty iron
 *                       plate over your face, two panes of dark glass in it - your eyes and brows show through them, dim -
 *                       a filter can where a mouth would be, a strap round the back). look(hero, true): out in the sun -
 *                       a warm white, your shadows blue instead of black (the other films are all in the dark)
 *   front(look, pose, opts)   facing the camera. pose: { walk (0-1: how much), run (0-1: how much of one: knees up, elbows
 *                       bent, both feet off the ground in between), phase (radians round the step), flat (0-1: your back
 *                       up against something, your hands flat on it either side of you), turn
 *                       (-1 to 1: looking off to the left of the screen or the right), up (0-1: looking up), startle
 *                       (0-1), breath (0-1), rail (holding on to one in front of you: how far down you it is, in units from
 *                       the top - so it goes up as you come up over it; wide: how far out your hands are; they're not
 *                       painted: grip(look, opts) is one of them, its fingers over the edge, to go on top of the rail),
 *                       sat (sat down: no legs, from behind), and the look on your face: eyes ('open', 'serious' (the lids down a little,
 *                       intent), 'wide', 'shock' (wider, taller), 'tight' (squeezed shut: > <), 'shut'), brows (a name
 *                       in BROWS, or your own [[raise, tilt], [raise, tilt]]; none if not given), sweat, lines (shock
 *                       lines off your head), pale (the lines down your forehead when it's bad) }. No glint in your
 *                       eyes: they're plain dark. Under the hard hat your brows come down to just under the brim
 *                       (flattening out if they have to), and the hat jumps when you flinch, so there's room for
 *                       them to go up. opts: { scale (1: about 90px tall), light ({ ambient, lights: [{ x,
 *                       y, z, power, range, wrap }] }, in units of the figure from its feet: y up is minus, z toward
 *                       the camera), back (seen from behind: no face) }
 *   above(look, pose, opts)   from up above and behind, walking away from the camera (pose: walk, phase, startle)
 *
 * Each comes back as { canvas, ax, ay } (ax, ay: the point between its feet) and is cached by everything it was
 * asked for (so keep the pose's numbers to a few steps: the films round them). The face is painted over you once
 * you're lit, so the same of you with another look on your face is quick: only the face is painted again.
 */
(function (NT) {
  'use strict';

  const { Color, Relief } = NT;
  const C = (h) => Color.toInt(h);

  /** n colours from nearly black (a hint of `base` in it) up through `base` (at `at` of the way) to `light`. */
  function litRamp(base, n = 8, light = '#f2f8ff', at = 0.58, dark = '#03050c') {
    const shadow = Color.mix(dark, base, 0.14), out = [];
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      out.push(C(t <= at ? Color.mix(shadow, base, Math.pow(t / at, 0.9)) : Color.mix(base, light, (t - at) / (1 - at))));
    }
    return out;
  }

  const WHITE = '#b4c2da'; // (white, as it looks down here: the light's all blue)
  const DAY = { white: '#ebe5d8', dark: '#28304a' }; // (...and out in the sun)
  const COAT = { shell: '#b8862c', fur: '#d8d2c4' };
  const TARTAN = { wool: '#b03a38', band: '#5a1c2c', line: '#e2cc8c' };
  const WOOD = '#8a6440';
  const HAT = '#d8a82a';
  const INK = C('#0a0812');

  function lookOf(hero, day = false) {
    const L = hero.look(), o = L.outfit || {}, hw = L.headwear || {};
    const female = L.gender === 'female', white = day ? DAY.white : WHITE, blue = day ? 0 : 1; // (how much of the dark's blue is on your clothes)
    return Object.assign({
      female,
      hair: female ? L.hairColor || '#6b4128' : null,
      coat: !!o.winterCoat,
      jumpsuit: o.topStyle === 'jumpsuit',
      top: o.winterCoat ? white : o.top ? Color.mix(o.top, '#7a90b8', 0.25 * blue) : white,
      collar: o.top2 ? Color.mix(o.top2, '#7a90b8', 0.25 * blue) : null,
      shoes: o.shoes ? Color.mix(o.shoes, '#7a90b8', 0.2 * blue) : white,
      hardhat: hw.hat === 'hardhat',
      blanket: !!L.blanket,
      sword: L.weapon === 'woodSword',
      wraps: L.wraps ? L.wraps.slice() : null,
      mask: L.mask === 'sun',
    }, day ? { day } : null, L.weapon === 'woodBow' ? { bow: true } : null);
  }

  // the sun mask's (as in the dialogue box: js/art/portraits.js)
  const MASK = { iron: '#8f6a50', rust: '#cc6a2c', strap: '#5a4030', glass: '#1d1a26', rivet: '#e8d2ae' };
  const BEHIND = { eye: C('#8c86b8'), brow: C('#6c6696') }; // (your eyes and brows behind its glass: dim, but there)

  /** The figure's materials, in a relief. */
  function materials(R, look) {
    const dark = look.day ? DAY.dark : undefined, day = look.day;
    return {
      body: R.material('body', litRamp(day ? DAY.white : WHITE, 7, '#ffffff', 0.6, dark)),
      top: R.material('top', litRamp(look.top, 7, '#ffffff', 0.6, dark)),
      collar: look.collar ? R.material('collar', litRamp(look.collar, 6, '#ffffff', 0.6, dark)) : 0,
      shoe: R.material('shoe', litRamp(look.shoes, 6, '#ffffff', 0.6, dark)),
      hair: look.hair ? R.material('hair', day ? litRamp(look.hair, 7, Color.mix(look.hair, '#fff0d0', 0.5), 0.6, '#1a1428') : litRamp(Color.mix(look.hair, '#28304a', 0.3), 7, Color.mix(look.hair, '#e8f0ff', 0.45), 0.66), { shine: 0.22, gloss: 16 }) : 0,
      shell: R.material('shell', litRamp(COAT.shell, 7, '#fff0c8', 0.62), { shine: 0.1, gloss: 6 }),
      fur: R.material('fur', litRamp(COAT.fur, 6, '#ffffff', 0.6)),
      wool: R.material('wool', litRamp(TARTAN.wool, 6, '#ffc8b4', 0.62)),
      band: R.material('band', litRamp(TARTAN.band, 6, '#d88a90', 0.62)),
      line: R.material('line', litRamp(TARTAN.line, 5, '#fff8e0', 0.62)),
      wood: R.material('wood', litRamp(WOOD, 6, '#ffe0b8', 0.62)),
      string: look.bow ? R.material('string', litRamp('#e6dbc1', 4, '#ffffff', 0.6)) : 0,
      hide: look.bow ? R.material('hide', litRamp('#7c4c2c', 6, '#e8b888', 0.6)) : 0,
      feather: look.bow ? R.material('feather', litRamp('#4f9a52', 5, '#d8f4b0', 0.6)) : 0,
      hat: R.material('hat', litRamp(HAT, 7, '#fff6c8', 0.6), { shine: 0.4, gloss: 14 }),
      wrap: look.wraps ? R.material('wrap', litRamp(look.wraps[1], 6, '#ffe0c0', 0.6)) : 0,
      iron: look.mask ? R.material('iron', litRamp(MASK.iron, 7, '#c8a280', 0.76), { shine: 0.18, gloss: 10 }) : 0,
      rust: look.mask ? R.material('rust', litRamp(MASK.rust, 6, '#e8945a', 0.76)) : 0,
      strap: look.mask ? R.material('strap', litRamp(MASK.strap, 6, '#a88468', 0.74)) : 0,
      glass: look.mask ? R.material('glass', litRamp(MASK.glass, 5, '#3c3852', 0.8), { shine: 0.12, gloss: 30 }) : 0,
    };
  }

  /** Wraps round a forearm and fist (from elbow e to hand h, units): bands of cloth wound on at a slant. */
  function wrapArm(R, M, X, Y, U, e, h, rF, size) {
    R.limb(X(e[0]), Y(e[1]), X(h[0]), Y(h[1] - 2), U(rF * 1.05), U(rF * 0.95), M.wrap);
    R.sphere(X(h[0]), Y(h[1]), U(3.6 * size), U(3.8 * size), M.wrap, 0.1);
    // the seams between the turns of it, across the arm on a slant
    const dx = h[0] - e[0], dy = h[1] - e[1], len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
    for (let d = 1.6; d < len + 3; d += 2.4) {
      for (let k = -rF - 1; k <= rF + 1; k += 0.4) {
        const at = d + k * 0.35; // (the slant)
        R.shade(X(e[0] + ux * at - uy * k), Y(e[1] + uy * at + ux * k), 0.66);
      }
    }
  }

  /**
   * The sun mask, over your face (front: the plate, the panes, the filter can, the strap either side), or from behind
   * (back: the strap round your head, its buckle). Where your eyes are: as eyeAt has them.
   */
  function maskFront(R, M, X, Y, U, r) {
    const [hx, hy] = r.head, t = r.turn, mx = hx + t * 3.6, my = hy - r.up * 0.8;
    // the strap, round the head either side of the plate (at the eyes' level)
    for (let y = Math.floor(Y(my - 4.2)); y <= Y(my + 0.4); y++) for (let x = Math.floor(X(hx - 18)); x <= X(hx + 18); x++) {
      const u = (x + 0.5 - X(hx)) / U(17), v = (y + 0.5 - Y(hy)) / U(16);
      if (u * u + v * v > 1 || !R.has(x, y)) continue;
      R.set(x, y, M.strap, u, -0.1, Math.sqrt(Math.max(0, 1 - u * u)));
    }
    // the plate: from your brow to your chin, round with your face, narrowing to the chin
    const halfW = (v) => (v < 0 ? 14.2 : 14.2 - Math.pow(v / 14, 1.8) * 5.2);
    R.fill(X(mx - 16), Y(my - 13), X(mx + 16), Y(my + 15), (x, y) => {
      const u = (x - X(mx)) / U(1), v = (y - Y(my)) / U(1);
      if (v < -12 + Math.abs(u) * 0.05 || v > 14) return false;
      const sq = u * (u * t > 0 ? 1 + Math.abs(t) * 0.35 : 1); // (the far side, round the curve: narrower)
      return Math.abs(sq) <= halfW(v);
    }, M.iron, (x, y) => {
      const u = (x - X(mx)) / U(15.5), v = (y - Y(my + 1)) / U(17);
      return [u * 0.9, v * 0.5, Math.sqrt(Math.max(0.1, 1 - u * u * 0.8 - v * v * 0.3))];
    });
    // its rim, turned under, darker
    for (let y = Math.floor(Y(my - 13)); y <= Y(my + 15); y++) for (let x = Math.floor(X(mx - 17)); x <= X(mx + 17); x++) {
      if (R.matAt(x, y) !== M.iron) continue;
      if (R.matAt(x - 1, y) !== M.iron || R.matAt(x + 1, y) !== M.iron || R.matAt(x, y + 1) !== M.iron) R.shade(x, y, 0.7);
    }
    // the panes of glass: one over each eye and brow, set in a raised rim
    for (const side of [-1, 1]) {
      const e = eyeAt(r, side, 'open'), cx = e.cx + side * 0.5, cy = hy - 2.4 - r.up * 3, hw = 4.9 * e.squash, hh = 7.4;
      const rim = (x, y, grow) => Math.abs((x - X(cx)) / U(hw + grow)) ** 4 + Math.abs((y - Y(cy)) / U(hh + grow)) ** 4 <= 1;
      R.fill(X(cx - hw - 2), Y(cy - hh - 2), X(cx + hw + 2), Y(cy + hh + 2), (x, y) => rim(x, y, 1.1) && R.matAt(Math.floor(x), Math.floor(y)) === M.iron, M.iron, (x, y) => {
        const u = (x - X(cx)) / U(hw + 1.1), v = (y - Y(cy)) / U(hh + 1.1);
        return [u * 0.7, v * 0.7, 0.75];
      });
      R.fill(X(cx - hw - 1), Y(cy - hh - 1), X(cx + hw + 1), Y(cy + hh + 1), (x, y) => rim(x, y, 0), M.glass, (x, y) => [((x - X(cx)) / U(hw)) * 0.25, -0.35, 0.9]);
    }
    // the filter can, where a mouth would be, its slits
    const fx = mx + t * 1.5, fy = my + 9.2;
    R.sphere(X(fx), Y(fy), U(4.6), U(3.9), M.iron, 0.3, [0, 0.2]);
    for (const dy of [-1.4, 0.2, 1.8]) for (let x = X(fx - 3); x <= X(fx + 3); x += 0.5) R.shade(x, Y(fy + dy), 0.55);
    // rust where the wet got in, a run of it down from a rivet; the rivets
    for (const [u, v, a, b] of [[-6.5, -11, 3.4, 1.1], [9.5, 10, 2.2, 1.6], [-12, 2, 1, 3.2], [11.5, -7, 1, 1.6]]) {
      R.fill(X(mx + u - a), Y(my + v - b), X(mx + u + a), Y(my + v + b), (x, y) => ((x - X(mx + u)) / U(a)) ** 2 + ((y - Y(my + v)) / U(b)) ** 2 <= 1 && R.matAt(Math.floor(x), Math.floor(y)) === M.iron && NT.Utils.hash2(Math.floor(x / Math.max(1, U(1))), Math.floor(y / Math.max(1, U(1)))) < 0.7, M.rust, (x, y) => [((x - X(mx)) / U(15)) * 0.9, 0, 0.8]);
    }
    for (let y = Y(my + 10.5); y < Y(my + 14); y += 0.5) R.shade(X(mx + 9.8), y, 0.6); // (a run of it, down from a rivet)
    for (const [u, v] of [[-11.5, -9.5], [11.5, -9.5], [-10.5, 9], [10.5, 9], [-4, 12.5]]) R.fix(X(mx + u), Y(my + v), C(MASK.rivet));
  }

  function maskBack(R, M, X, Y, U, r) {
    const [hx, hy] = r.head;
    for (let y = Math.floor(Y(hy - 4.6)); y <= Y(hy); y++) for (let x = Math.floor(X(hx - 18)); x <= X(hx + 18); x++) {
      const u = (x + 0.5 - X(hx)) / U(17), v = (y + 0.5 - Y(hy)) / U(16);
      if (u * u + v * v > 1 || !R.has(x, y)) continue;
      R.set(x, y, M.strap, u, -0.15, Math.sqrt(Math.max(0, 1 - u * u)));
    }
    R.fill(X(hx - 2.4), Y(hy - 5.4), X(hx + 2.4), Y(hy + 0.8), () => true, M.iron, () => [0, -0.2, 1]); // (the buckle)
    for (let y = Y(hy - 3.6); y <= Y(hy - 1); y += 0.5) R.shade(X(hx), y, 0.5);
  }

  /** Tartan, by where it is: the wool, the dark bands crossing it, the thin pale line through them. */
  function tartanAt(x, y, s, M) {
    const k = 11 * Math.max(1, s * 0.8);
    const bx = ((x % k) + k) % k, by = ((y % k) + k) % k, w = Math.max(1, Math.round(s * 0.7));
    if (Math.abs(bx - k * 0.55) < w * 0.5 || Math.abs(by - k * 0.55) < w * 0.5) return M.line;
    if (bx < k * 0.27 || by < k * 0.27) return M.band;
    return M.wool;
  }

  // --- the pose: where everything is (in units: about 90 tall, x from the middle, y down from the top) --------

  const ARM = [11.6, 11.2]; // (how long: down to the elbow, on to the hand)
  /** Where the elbow is, between a shoulder and a hand that's holding something: bent out to the side it's on. */
  function elbowAt(a, h, side) {
    const dx = h[0] - a[0], dy = h[1] - a[1], far = Math.hypot(dx, dy) || 1, d = Math.min(far, ARM[0] + ARM[1] - 0.01);
    const k = (ARM[0] ** 2 - ARM[1] ** 2 + d * d) / (2 * d), out = Math.sqrt(Math.max(0, ARM[0] ** 2 - k * k)), ux = dx / far, uy = dy / far;
    const one = [a[0] + ux * k - uy * out, a[1] + uy * k + ux * out], two = [a[0] + ux * k + uy * out, a[1] + uy * k - ux * out];
    return (one[0] - two[0]) * side > 0 ? one : two;
  }

  function rig(look, p) {
    const walk = p.walk || 0, run = p.run || 0, flat = p.flat || 0, th = p.phase || 0, st = p.startle || 0, br = p.breath || 0;
    const sw = Math.sin(th) * walk, cw = Math.cos(th) * walk, sr = Math.sin(th) * run, cr = Math.cos(th) * run;
    const bob = -Math.abs(Math.cos(th)) * (1.3 * walk + 4.6 * run) + 1.6 * run - st * 3.5 - br * 0.6;
    const sway = Math.sin(th) * (0.7 * walk + 1.2 * run);
    const female = look.female;
    const legs = [-1, 1].map((side) => {
      const d = side < 0 ? sw : -sw; // (1: this foot's come forward, toward the camera)
      const lift = Math.max(0, side < 0 ? cw : -cw) * 3.4;
      if (run) {
        // (f: how far out in front of you it is, or behind; up: how much it's on its way forward - the knee driving up, the foot tucked up under)
        const f = side < 0 ? sr : -sr, up = Math.max(0, side < 0 ? cr : -cr), fwd = Math.max(0, f), back = Math.max(0, -f);
        return {
          side, d: f,
          hip: [side * 5.2 + sway, 67 + bob],
          knee: [side * (6 + fwd * 0.8 + up * 0.6) + sway * 0.5, 80 - fwd * 6 - up * 6.4 + bob * 0.6],
          foot: [side * (6.6 - up * 1.4 - back * 0.6), 94 + fwd * 1.6 - up * 13 - back * 8 + bob * 0.3],
          size: 1 + f * 0.16,
        };
      }
      return {
        side, d,
        hip: [side * 5.2 + sway, 67 + bob],
        knee: [side * (6 + d * 0.4) + sway * 0.5, 80 + d * 1.2 - lift * 0.7 + bob * 0.5],
        foot: [side * (6.6 + d * 0.5), 94 + d * 2.2 - lift],
        size: 1 + d * 0.08,
      };
    });
    const arms = [-1, 1].map((side) => {
      const d = -(side < 0 ? sw : -sw); // (the opposite arm to the leg)
      const fwd = Math.max(0, d), back = Math.max(0, -d);
      const shoulder = [side * 12.4 + sway, 43 + bob - st * 2.5];
      let hand = [side * (15.2 - fwd * 1.6) + sway, 64 + bob - fwd * 2.2 + back * 0.4];
      let elbow = [side * 15.4 + sway, 54 + bob - fwd * 0.8];
      const to = (k, e, h) => {
        elbow = [elbow[0] + (e[0] - elbow[0]) * k, elbow[1] + (e[1] - elbow[1]) * k];
        hand = [hand[0] + (h[0] - hand[0]) * k, hand[1] + (h[1] - hand[1]) * k];
      };
      let size = 1 + d * 0.06;
      if (run) {
        // (bent at the elbow, and pumping: up in front of your chest, back past your hip)
        const f = -(side < 0 ? Math.sin(th) : -Math.sin(th)), k = (f + 1) / 2;
        to(run, [side * (18.4 - k * 1.4) + sway, 52.5 + k * 1.5 + bob], [side * (18 - k * 9.4) + sway, 60.5 - k * 16 + bob]);
        size = 1 + f * run * 0.17;
      }
      if (flat) to(flat, [side * 18.4 + sway, 52 + bob], [side * 21.6 + sway, 62.5 + bob]);
      if (p.rail != null) {
        hand = [side * (p.wide || 17), p.rail];
        return { side, d: 0, shoulder, elbow: elbowAt(shoulder, hand, side), hand, size: 1 };
      }
      if (st) {
        // a flinch: elbows out, hands up by your shoulders
        hand = [hand[0] + (side * 17 - hand[0]) * st, hand[1] + (41 + bob - hand[1]) * st];
        elbow = [elbow[0] + (side * 20 - elbow[0]) * st, elbow[1] + (52 + bob - elbow[1]) * st];
      }
      return { side, d: run ? -(side < 0 ? sr : -sr) : d, shoulder, elbow, hand, size };
    });
    const turn = p.turn || 0, up = p.up || 0;
    return {
      walk, bob, sway, legs, arms, turn, up, st,
      head: [sway + turn * 0.6, 25 + bob - up * 0.6 + st * 0.5 + run * 1.4], // (running, you're leaning into it)
      torso: { top: 39 + bob - st * 2, waist: 58 + bob, hem: 68 + bob, sway },
      female,
    };
  }

  // --- painting --------------------------------------------------------------------------------------------

  function paintFront(look, pose, opts) {
    const s = opts.scale || 1, back = !!opts.back;
    const w = Math.ceil(76 * s), h = Math.ceil(102 * s);
    const R = new Relief(w, h), M = materials(R, look);
    const ox = w / 2, U = (v) => v * s;
    const X = (x) => ox + x * s, Y = (y) => y * s;
    const r = rig(look, pose);
    r.back = back;
    const [hx, hy] = r.head;
    const coat = look.coat, hood = coat && !look.hardhat;

    // her hair, down her back (in front of everything, from behind)
    const hairBack = () => {
      if (!look.hair || hood) return;
      R.poly([[X(hx - 18), Y(hy - 2)], [X(hx - 21), Y(hy + 14)], [X(hx - 20), Y(62 + r.bob)], [X(hx - 13), Y(66 + r.bob)],
        [X(hx + 13), Y(66 + r.bob)], [X(hx + 20), Y(62 + r.bob)], [X(hx + 21), Y(hy + 14)], [X(hx + 18), Y(hy - 2)]], M.hair, 'cyl');
      // the locks in it
      for (const fx of [-14, -7, 0, 7, 14]) for (let y = hy + 6; y < 64 + r.bob; y += 0.5) R.shade(X(hx + fx + Math.sin(y * 0.3) * 0.6), Y(y), 0.8);
    };
    const hoodBack = () => {
      if (!hood) return;
      R.sphere(X(hx), Y(hy - 1), U(21.5), U(20.5), M.shell, 0.15);
    };

    if (!back) {
      if (look.bow) slung(R, M, X, Y, U, r);
      hairBack();
      hoodBack();
    }

    // legs, the one further back first
    const legs = r.legs.slice().sort((a, b) => a.d - b.d);
    if (pose.sat) R.sphere(X(r.torso.sway), Y(r.torso.hem - 0.5), U(r.female ? 13 : 13.4), U(6.2), look.jumpsuit ? M.top : M.body, 0.1);
    else for (const L of legs) {
      const legMat = look.jumpsuit ? M.top : M.body;
      R.limb(X(L.hip[0]), Y(L.hip[1]), X(L.knee[0]), Y(L.knee[1]), U(4.6 * L.size), U(4.1 * L.size), legMat);
      R.limb(X(L.knee[0]), Y(L.knee[1]), X(L.foot[0]), Y(L.foot[1] - 2.5), U(4.1 * L.size), U(3.5 * L.size), legMat);
      R.sphere(X(L.foot[0]), Y(L.foot[1]), U(4.9 * L.size), U(3.1 * L.size), M.shoe, 0.2);
    }

    // the body
    const T = r.torso, sx = T.sway;
    const shoulderW = coat ? 14.6 : r.female ? 11 : 12.2;
    const waistW = coat ? 15 : r.female ? 8.6 : 10.2;
    const hemW = coat ? 16 : r.female ? 10.6 : 10.6;
    const hemY = coat ? T.hem + 6 : T.hem;
    R.poly([[X(sx - shoulderW + 2), Y(T.top)], [X(sx + shoulderW - 2), Y(T.top)], [X(sx + shoulderW), Y(T.top + 4)], [X(sx + waistW), Y(T.waist)],
      [X(sx + hemW), Y(hemY)], [X(sx - hemW), Y(hemY)], [X(sx - waistW), Y(T.waist)], [X(sx - shoulderW), Y(T.top + 4)]], coat ? M.shell : M.top, 'cyl');
    if (coat) {
      // quilted (lines across it), zipped up the middle, the hem turned under
      for (const qy of [48, 57, 66]) for (let x = -shoulderW; x <= shoulderW; x += 0.5) R.shade(X(sx + x), Y(qy + r.bob + Math.abs(x) * 0.04), 0.72);
      if (!back) for (let y = T.top + 3; y < hemY; y += 0.5) R.shade(X(sx), Y(y), 0.55);
      for (let x = -hemW; x <= hemW; x += 0.5) R.shade(X(sx + x), Y(hemY - 0.6), 0.6);
    } else if (look.jumpsuit && M.collar && !back) {
      R.poly([[X(sx - 5), Y(T.top)], [X(sx + 5), Y(T.top)], [X(sx), Y(T.top + 7)]], M.collar, 'flat');
    }
    // a crease where the arms meet it
    for (const side of [-1, 1]) for (let y = T.top + 5; y < T.waist; y += 0.5) R.shade(X(sx + side * (shoulderW - 2.2)), Y(y), 0.82);

    // the sword, in your right hand (on the left of the screen, facing you; on the right, from behind)
    const swordArm = r.arms.find((a) => a.side === (back ? 1 : -1));
    const sword = () => {
      if (!look.sword) return;
      const [px, py] = swordArm.hand, lean = swordArm.side * 2.5;
      R.limb(X(px), Y(py - 3.5), X(px), Y(py + 2), U(1.3), U(1.3), M.wood); // (the grip, through your fist)
      R.limb(X(px - 4), Y(py + 2.4), X(px + 4), Y(py + 2.4), U(1.1), U(1.1), M.wood); // the guard
      R.poly([[X(px - 1.6), Y(py + 3)], [X(px + 1.6), Y(py + 3)], [X(px + 1.4 + lean), Y(py + 27)], [X(px + lean), Y(py + 29.5)], [X(px - 1.4 + lean), Y(py + 27)]], M.wood, 'cyl');
      for (let y = py + 5; y < py + 26; y += 0.5) R.shade(X(px + lean * ((y - py) / 27) + 0.6), Y(y), 0.78); // (the ridge down it)
    };
    if (swordArm.d < 0) sword();
    if (look.bow && !back) strap(R, M, X, Y, T, sx);

    // arms (sleeves: the coat's puffy), hands
    for (const A of r.arms) {
      const sleeve = coat ? M.shell : look.jumpsuit ? M.top : M.body;
      const rU = (coat ? 5 : 3.9) * A.size, rF = (coat ? 4.6 : 3.4) * A.size;
      R.limb(X(A.shoulder[0]), Y(A.shoulder[1]), X(A.elbow[0]), Y(A.elbow[1]), U(rU), U(rU * 0.94), sleeve);
      if (M.wrap && !coat) {
        wrapArm(R, M, X, Y, U, A.elbow, A.hand, rF, A.size); // (the fighter's: forearm and fist bound up)
        continue;
      }
      R.limb(X(A.elbow[0]), Y(A.elbow[1]), X(A.hand[0]), Y(A.hand[1] - (pose.rail != null ? 0 : 2)), U(rU * 0.94), U(rF), sleeve);
      if (coat) for (let k = -rF; k <= rF; k += 0.5) R.shade(X(A.hand[0] + k), Y(A.hand[1] - 2.6), 0.6); // (the cuff)
      if (pose.rail == null) R.sphere(X(A.hand[0]), Y(A.hand[1]), U(3.4 * A.size), U(3.6 * A.size), M.body, 0.1);
    }
    if (swordArm.d >= 0) sword();

    // the blanket, round your shoulders and over the tops of your arms
    if (look.blanket) {
      const top = T.top - 1, bot = T.top + 19;
      const inside = (x, y) => {
        const u = (x - X(sx)) / U(19.5), v = (y - Y(top)) / U(bot - top);
        return v >= 0 && v <= 1 && Math.abs(u) <= 0.72 + v * 0.3 - (v > 0.82 ? (v - 0.82) * 2.2 * Math.abs(u) : 0);
      };
      R.fill(X(sx - 21), Y(top), X(sx + 21), Y(bot), inside, M.wool, (x, y) => {
        const u = (x - X(sx)) / U(21);
        return [u, -0.2, Math.sqrt(Math.max(0, 1 - u * u))];
      });
      for (let y = Math.floor(Y(top)); y <= Y(bot); y++) for (let x = Math.floor(X(sx - 21)); x <= X(sx + 21); x++) {
        if (R.matAt(x, y) === M.wool) R.mat[y * R.w + x] = tartanAt(x - X(sx), y, s, M);
      }
      if (!back) {
        // the flap crossing over the front, its edge
        for (let y = Y(top + 1); y < Y(bot); y += 0.5) R.shade(X(sx) - U(3) + (y - Y(top)) * 0.55, y, 0.55);
      }
      for (let x = X(sx - 15); x <= X(sx + 15); x += 0.5) R.shade(x, Y(top) + Math.abs(x - X(sx)) * 0.12, 0.7); // (rolled at the top)
    }

    // the head
    if (back) {
      R.sphere(X(hx), Y(hy), U(17), U(16), hood ? M.shell : look.hair ? M.hair : M.body, 0.05);
      if (hood) R.sphere(X(hx), Y(hy - 1), U(21.5), U(20.5), M.shell, 0.15);
      if (look.hair && !hood) {
        hairBack();
        for (let y = hy - 12; y < hy + 14; y += 0.5) R.shade(X(hx + Math.sin(y * 0.2) * 1.2), Y(y), 0.75); // (the parting)
      }
      if (coat && !hood) R.sphere(X(sx), Y(T.top - 1), U(10), U(3.5), M.fur, 0.3); // (the hood down: the collar)
      if (look.mask && !hood) maskBack(R, M, X, Y, U, r);
      if (look.hardhat) hat(R, M, X, Y, U, hx, hy - hatHop(r.st));
      if (look.bow) slung(R, M, X, Y, U, r);
    } else {
      R.sphere(X(hx), Y(hy), U(17), U(16), M.body, 0.08);
      if (look.hair && !hood) frontHair(R, M, X, Y, U, hx, hy, r.turn);
      if (look.mask && !hood) maskFront(R, M, X, Y, U, r);
      if (hood) {
        // the hood round the face: the ruff, fluffy, round the opening (only the face shows)
        const fx = hx + r.turn * 3.2, fy = hy + 1.2 - r.up * 0.8;
        const orx = 14.2, ory = 14.6;
        for (let y = Math.floor(Y(hy - 22)); y <= Y(hy + 22); y++) for (let x = Math.floor(X(hx - 23)); x <= X(hx + 23); x++) {
          const hd = Math.hypot((x + 0.5 - X(hx)) / U(21.5), (y + 0.5 - Y(hy - 1)) / U(20.5));
          if (hd > 1) continue;
          const o = Math.hypot((x + 0.5 - X(fx)) / U(orx), (y + 0.5 - Y(fy)) / U(ory));
          if (o < 1) continue;
          const tuft = NT.Utils.hash2(Math.floor((x - X(hx)) / Math.max(1, s * 0.9)), Math.floor((y - Y(hy)) / Math.max(1, s * 0.9))) < 0.25;
          if (o < 1.3 || (tuft && o < 1.4)) {
            const ux = (x + 0.5 - X(fx)) / U(orx), uy = (y + 0.5 - Y(fy)) / U(ory);
            R.set(x, y, M.fur, ux * 0.7, uy * 0.7, 0.75);
            if (o < 1.08) R.shade(x, y, 0.6);
          }
        }
        if (look.hair) {
          // her fringe, showing under the hood
          for (let i = -3; i <= 3; i++) {
            const bx = fx + i * 3.3;
            R.poly([[X(bx - 2.2), Y(fy - 13.5)], [X(bx + 2.2), Y(fy - 13.5)], [X(bx + 0.3), Y(fy - 8.5 + Math.abs(i) * 0.6)]], M.hair, 'flat', [0, -0.3]);
          }
        }
      }
      if (coat && !hood) R.sphere(X(sx), Y(T.top - 1), U(11), U(3.8), M.fur, 0.3);
      if (look.hardhat) hat(R, M, X, Y, U, hx, hy - hatHop(r.st));
    }

    // light it
    const L = opts.light || { ambient: 0.35, lights: [{ x: -30, y: -70, z: 60, power: 0.8 }] };
    const ax = ox, ay = Y(97);
    const lights = (L.lights || []).map((l) => Object.assign({}, l, { x: ax + l.x * s, y: ay + l.y * s, z: (l.z == null ? 40 : l.z) * s, range: l.range ? l.range * s : 0 }));
    const out = R.light({ ambient: L.ambient, gain: L.gain, lights, dither: opts.dither == null ? 0.45 : opts.dither, outline: opts.outline === false ? null : (c) => Color.darkenInt(c, 0.5) });
    // (and what the face wants to know, to go on over this: where your head is, what's where)
    return { buf: out, ax, ay, r, s, ox, w, h, mat: R.mat, ids: { body: M.body, hat: M.hat, fur: M.fur, glass: M.glass } };
  }

  /**
   * The bow, slung across your back, and your arrows in their quiver by it (over your right shoulder: on the right,
   * from behind - and what shows of them from the front's on the left).
   */
  function slung(R, M, X, Y, U, r, back = r.back) {
    const m = back ? 1 : -1, sx = r.torso.sway, y0 = r.torso.top, at = (x, y) => [X(sx + m * x), Y(y0 + y)];
    const limb = (a, b, ra, rb, mat) => R.limb(...at(...a), ...at(...b), U(ra), U(rb), mat);
    // the quiver: leather, a band round it, the feathers of what's left in it
    for (const [dx, dy] of [[-2.2, -2], [0.6, -3.4], [3.2, -1.6]]) {
      limb([12 + dx, 3], [15 + dx * 1.2, -7 + dy], 0.5, 0.5, M.string);
      R.poly([at(13.6 + dx * 1.1, -4 + dy), at(16.2 + dx * 1.2, -5 + dy), at(17.4 + dx * 1.2, -10.5 + dy), at(14.6 + dx * 1.2, -9.5 + dy)], M.feather, 'flat', [0.1, -0.2]);
    }
    limb([1, 27], [12.6, -1], 3.8, 4.4, M.hide);
    for (const k of [0.12, 0.86]) for (let c = -4.6; c <= 4.6; c += 0.3) {
      const x = 1 + 11.6 * k + c * 0.92, y = 27 - 28 * k + c * 0.38;
      for (const d of [0, 0.7]) R.shade(...at(x, y + d), 0.6);
    }
    // the bow, the other way across: its belly out to the left, the string of it down your back
    const P = [[13, 30], [3.5, 25.5], [-8.5, 12.5], [-15.4, -1], [-17, -13]], belly = (t) => {
      const i = Math.min(P.length - 2, Math.floor(t * (P.length - 1))), u = t * (P.length - 1) - i, e = u * u * (3 - 2 * u);
      return [P[i][0] + (P[i + 1][0] - P[i][0]) * u - Math.sin(t * Math.PI) * 3.4, P[i][1] + (P[i + 1][1] - P[i][1]) * (u * 0.5 + e * 0.5) + Math.sin(t * Math.PI) * 2.4];
    };
    limb([13, 30], [-17, -13], 0.5, 0.5, M.string);
    for (let t = 0; t <= 1; t += 0.004) {
      const a = belly(t), b = belly(Math.min(1, t + 0.02)), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l, th = 1 + Math.sin(t * Math.PI) * 0.8;
      for (let c = -1; c <= 1; c += 0.2) R.set(X(sx + m * (a[0] + nx * c * th)), Y(y0 + a[1] + ny * c * th), Math.abs(t - 0.5) < 0.09 ? M.hide : M.wood, m * nx * c, ny * c, Math.sqrt(1 - c * c) + 0.1);
    }
  }

  /** The quiver's strap, from the front: down across your chest. */
  function strap(R, M, X, Y, T, sx) {
    for (let t = 0; t <= 1; t += 0.01) for (let k = -1.3; k <= 1.3; k += 0.3) {
      const x = X(sx - 9.4 + 17.6 * t + k * 0.7), y = Y(T.top + 1.4 + 23 * t - k * 0.7);
      if (R.has(Math.floor(x), Math.floor(y))) R.set(Math.floor(x), Math.floor(y), M.hide, 0, k * -0.3, 0.9);
    }
  }

  /** One of your hands over the edge of a rail, its fingers toward the camera (x: where it is along it, y: the rail's top). */
  function paintGrip(look, opts) {
    const s = opts.scale || 1, side = opts.side || 1, w = Math.ceil(16 * s), h = Math.ceil(16 * s), R = new Relief(w, h), M = materials(R, look), U = (v) => v * s;
    const X = (x) => w / 2 + x * s, Y = (y) => (y + 7) * s, m = look.wraps ? M.wrap : M.body;
    R.sphere(X(0), Y(-1.2), U(4.6), U(3.6), m, 0.1);
    for (const [i, x] of [-3.3, -1.1, 1.1, 3.3].entries()) {
      const len = [3.4, 4.4, 4.2, 3][side > 0 ? i : 3 - i];
      R.limb(X(x), Y(-0.6), X(x * 1.04), Y(len), U(1.35), U(1.2), m);
    }
    for (const x of [-2.2, 0, 2.2]) for (let y = -0.4; y < 4.6; y += 0.25) R.shade(X(x), Y(y), 0.6);
    const L = opts.light || { ambient: 0.4, lights: [{ x: 0, y: -30, z: 40, power: 0.7 }] };
    const lights = (L.lights || []).map((l) => Object.assign({}, l, { x: X(0) + l.x * s, y: Y(0) + (l.y + 40) * s, z: (l.z == null ? 40 : l.z) * s, range: l.range ? l.range * s : 0 }));
    return { buf: R.light({ ambient: L.ambient, gain: L.gain, lights, dither: 0.45, outline: (c) => Color.darkenInt(c, 0.5) }), ax: X(0), ay: Y(0) };
  }

  /** One of your hands on its way up to a rail, open, the arm under it (x: its middle, y: its palm). */
  function paintReach(look, opts) {
    const s = opts.scale || 1, side = opts.side || 1, w = Math.ceil(24 * s), h = Math.ceil(54 * s), R = new Relief(w, h), M = materials(R, look), U = (v) => v * s;
    const X = (x) => w / 2 + x * s, Y = (y) => (y + 12) * s, m = look.wraps ? M.wrap : M.body;
    R.limb(X(0), Y(3), X(side * 3), Y(44), U(3), U(4.2), m);
    R.sphere(X(0), Y(0), U(4.7), U(4.5), m, 0.1);
    R.limb(X(-side * 3.4), Y(1), X(-side * 6.8), Y(-2.8), U(1.5), U(1.25), m);
    for (const [i, x] of [-3.3, -1.1, 1.1, 3.3].entries()) {
      const len = [5, 6.4, 6, 4.4][side > 0 ? i : 3 - i];
      R.limb(X(x), Y(-2), X(x * 1.5), Y(-2.6 - len), U(1.35), U(1.15), m);
    }
    const L = opts.light || { ambient: 0.4, lights: [{ x: 0, y: -30, z: 40, power: 0.7 }] };
    const lights = (L.lights || []).map((l) => Object.assign({}, l, { x: X(0) + l.x * s, y: Y(0) + (l.y + 40) * s, z: (l.z == null ? 40 : l.z) * s, range: l.range ? l.range * s : 0 }));
    return { buf: R.light({ ambient: L.ambient, gain: L.gain, lights, dither: 0.45, outline: (c) => Color.darkenInt(c, 0.5) }), ax: X(0), ay: Y(0) };
  }

  /** Her hair, from the front: over the top of her head, a fringe across her brow, down past her ears either side. */
  function frontHair(R, M, X, Y, U, hx, hy, turn) {
    const t = turn * 2.5;
    // over the top and down the sides, framing the face
    R.fill(X(hx - 20), Y(hy - 18), X(hx + 20), Y(hy + 22), (x, y) => {
      const u = (x - X(hx)) / U(18.2), v = (y - Y(hy - 1)) / U(17.5);
      const outer = u * u + v * v <= 1 || (Math.abs(u) > 0.62 && Math.abs(u) < 1.08 && v > 0 && v < 1.3);
      const face = ((x - X(hx + t * 0.5)) / U(13.2)) ** 2 + ((y - Y(hy + 4)) / U(14.2)) ** 2 <= 1 && y > Y(hy - 7);
      return outer && !face;
    }, M.hair, (x, y) => {
      const u = (x - X(hx)) / U(18.2), v = (y - Y(hy - 1)) / U(17.5);
      return [u, v * 0.8, Math.sqrt(Math.max(0.05, 1 - u * u - v * v * 0.6))];
    });
    // the fringe: locks of it, pointed, over her brow
    for (let i = -4; i <= 4; i++) {
      const bx = hx + t + i * 3.1, len = 6.4 - Math.abs(i) * 0.5 + (i % 2 ? 1 : 0);
      R.poly([[X(bx - 2.3), Y(hy - 10)], [X(bx + 2.3), Y(hy - 10)], [X(bx + 0.4), Y(hy - 10 + len + 2)]], M.hair, 'flat', [i * 0.06, -0.2]);
    }
    // the locks down the side, in front of the ears
    for (const side of [-1, 1]) {
      R.poly([[X(hx + side * 12.5 + t * 0.3), Y(hy - 3)], [X(hx + side * 17), Y(hy - 2)], [X(hx + side * 17.8), Y(hy + 16)], [X(hx + side * 13.5), Y(hy + 21)], [X(hx + side * 12.2), Y(hy + 10)]], M.hair, 'cyl');
    }
  }

  const HAT_UP = 2.2; // (the hard hat's pushed back a little, so your brows show under the brim)
  const HAT_HOP = 3.2; // (and it jumps when you do: any real flinch (startle 0.3 on) lifts it this far, and it
  // settles as you calm down - it's how there's room under the brim for your brows to go up)
  const hatHop = (st) => HAT_HOP * Math.min(1, st / 0.3);

  function hat(R, M, X, Y, U, hx, hy) {
    hy -= HAT_UP;
    // the hard hat: a dome, a ridge over it, the brim all round
    R.fill(X(hx - 17), Y(hy - 22), X(hx + 17), Y(hy - 6), (x, y) => ((x - X(hx)) / U(15.5)) ** 2 + ((y - Y(hy - 7)) / U(13)) ** 2 <= 1 && y <= Y(hy - 7), M.hat, (x, y) => {
      const u = (x - X(hx)) / U(15.5), v = (y - Y(hy - 7)) / U(13);
      return [u, v, Math.sqrt(Math.max(0, 1 - u * u - v * v))];
    });
    R.sphere(X(hx), Y(hy - 6.5), U(19), U(2.6), M.hat, 0.4, [0, 0.4]);
    for (let y = hy - 19; y < hy - 7; y += 0.5) R.shade(X(hx), Y(y), 0.7);
  }

  // --- your face: painted over you once you're lit (it's ink: it doesn't take the light) ------------------------

  /**
   * Brows: [raise (how far up), tilt (the inner end down: cross, intent - or, under 0, up: worried)] for each, the
   * one on the left of the screen first.
   */
  const BROWS = {
    calm: [[0, 0.3], [0, 0.3]],
    serious: [[-0.2, 0.9], [-0.2, 0.9]],
    knit: [[-0.5, 1.6], [-0.5, 1.6]],
    raiseL: [[1.3, -0.3], [-0.2, 1]],
    raiseR: [[-0.2, 1], [1.3, -0.3]],
    up: [[1.6, -0.2], [1.6, -0.2]],
    startle: [[2.6, -0.4], [2.6, -0.4]],
    fear: [[1.2, -1.6], [1.2, -1.6]],
  };
  const SWEAT = C('#9fd0f4'), SWEAT_LIT = C('#e2f4ff'), GLOOM = C('#3a4c86');
  const bayer = NT.PixelBuffer.bayer;

  /** A line through pts (units), w0 thick at its start to w1 at its end, in one colour (skip(x, y): leave that pixel). */
  function stroke(buf, X, Y, U, pts, w0, color, w1 = w0, skip = null) {
    const lens = [];
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
      lens.push(Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      total += lens[i - 1];
    }
    let done = 0;
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i], l = lens[i - 1], n = Math.max(2, Math.ceil(U(l) * 2));
      for (let j = 0; j <= n; j++) {
        const t = j / n, f = (done + l * t) / (total || 1);
        const px = X(ax + (bx - ax) * t), py = Y(ay + (by - ay) * t), pr = Math.max(0.72, U(w0 + (w1 - w0) * f) / 2);
        for (let y = Math.floor(py - pr); y <= Math.ceil(py + pr); y++) for (let x = Math.floor(px - pr); x <= Math.ceil(px + pr); x++) {
          if ((x + 0.5 - px) ** 2 + (y + 0.5 - py) ** 2 > pr * pr || (skip && skip(x, y))) continue;
          buf.set(x, y, color);
        }
      }
      done += l;
    }
  }

  /** Where an eye is (side -1: the one on the left of the screen) and how big, in units; top: where it shows from. */
  function eyeAt(r, side, kind) {
    const far = r.turn * side > 0; // (the eye on the side you're turning to: round the curve of your head)
    const squash = far ? 1 - Math.abs(r.turn) * 0.38 : 1;
    const cx = r.head[0] + side * 6.1 + r.turn * 6.4 - (far ? side * Math.abs(r.turn) * 1.2 : 0);
    const cy = r.head[1] + 0.6 - r.up * 3.2 + (kind === 'wide' ? -0.6 : 0);
    const ew = (kind === 'wide' ? 5.4 : kind === 'shock' ? 5 : 4.4) * squash;
    const eh = kind === 'wide' ? 9.2 : kind === 'shock' ? 10 : 7.4;
    const lid = kind === 'serious' ? eh * 0.26 : 0; // (intent: the lid down over the top of it)
    return { cx, cy, ew, eh, squash, lid, top: cy - eh / 2 + lid };
  }

  /** One eye: a plain dark oval (no glint), cut flat across the top by the lid when you're serious; or > <, or shut. */
  function paintEye(buf, look, X, Y, U, side, e, kind) {
    const k = Math.max(1, Math.round(U(1)));
    if (kind === 'shut') {
      const y = Math.round(Y(e.cy + 2));
      for (let x = Math.round(X(e.cx - e.ew / 2)); x <= Math.round(X(e.cx + e.ew / 2)); x++) for (let j = 0; j < k; j++) buf.set(x, y + j, INK);
      return;
    }
    if (kind === 'tight') {
      // squeezed shut, hard: the point toward your nose
      const tip = e.cx - side * e.ew * 0.55, back = e.cx + side * e.ew * 0.6;
      stroke(buf, X, Y, U, [[back, e.cy - e.eh * 0.32], [tip, e.cy + 0.4], [back, e.cy + e.eh * 0.32 + 0.8]], 1.1, INK, 0.8);
      return;
    }
    const x0 = X(e.cx - e.ew / 2), x1 = X(e.cx + e.ew / 2), y0 = Y(e.cy - e.eh / 2), y1 = Y(e.cy + e.eh / 2);
    const rx = (x1 - x0) / 2, ry = (y1 - y0) / 2, mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    const lidAt = (x) => Y(e.top) + ((x - mx) / rx) * -side * U(0.5); // (lower toward your nose)
    for (let y = Math.floor(y0); y <= Math.ceil(y1); y++) for (let x = Math.floor(x0); x <= Math.ceil(x1); x++) {
      if (((x + 0.5 - mx) / rx) ** 2 + ((y + 0.5 - my) / ry) ** 2 > 1) continue;
      if (e.lid && y + 0.5 < lidAt(x + 0.5)) continue;
      buf.set(x, y, INK);
    }
    if (e.lid) {
      // the lid's line, run a little past the eye either side
      const a = x0 - U(0.5), b = x1 + U(0.5);
      stroke(buf, (x) => x, (y) => y, (v) => v, [[a, lidAt(a)], [b, lidAt(b)]], Math.max(1, U(0.9)), INK);
    }
    if (look.female) {
      // her lashes: the lid line run out past the outer corner, and a flick up off it
      const ex = side > 0 ? x1 : x0, out = side;
      const yA = e.lid ? lidAt(ex) : y0 + ry * 0.55, yB = e.lid ? lidAt(ex) - ry * 0.15 : y0 + ry * 0.4;
      for (let j = 0; j < k; j++) {
        buf.set(ex + out * j, Math.round(yA) - j, INK);
        buf.set(ex + out * (k + j), Math.round(yB) - k - j, INK);
      }
    }
  }

  /**
   * A brow over an eye: thick at the inner end, thinning out, arched a little. roof(x, y): the bottom of the brim
   * over that column, looking up from y, if there's one there (a brow that'd go up under it comes down to just
   * below it instead, if there's room above your eye: a raised brow you can't see doesn't say much).
   */
  function paintBrow(buf, X, Y, U, side, e, b, skip, roof) {
    const [raise, tilt] = b, inward = -side;
    const base = e.top - 1.6 - raise;
    const xi = e.cx + inward * (e.ew / 2 - 0.1), xo = e.cx - inward * (e.ew / 2 + 1.4 * e.squash);
    const yi = base + tilt / 2, yo = base - tilt / 2, arch = 0.45 + Math.max(0, raise) * 0.1;
    const pts = [];
    for (let i = 0; i <= 6; i++) {
      const t = i / 6;
      pts.push([xi + (xo - xi) * t, yi + (yo - yi) * t - arch * Math.sin(Math.PI * t)]);
    }
    if (roof) {
      // (and flattening out, if coming down that far would put it on your eye)
      const half = (i) => U(1.6 - 0.7 * (i / 6)) / 2, eye = Y(e.top);
      const lim = pts.map(([x]) => roof(Math.round(X(x)), Math.floor(eye)));
      const yc = Math.max(...pts.map(([, y]) => Y(y)));
      for (const k of [1, 0.7, 0.4, 0]) {
        const ys = pts.map(([, y]) => yc + (Y(y) - yc) * k);
        const need = Math.max(0, ...ys.map((y, i) => (lim[i] == null ? -Infinity : lim[i] + 1.5 - (y - half(i)))));
        const room = eye - 1 - Math.max(...ys.map((y, i) => y + half(i)));
        if (need <= room || k === 0) {
          const d = Math.min(need, Math.max(0, room));
          pts.forEach((p, i) => (p[1] = (ys[i] + d) / U(1)));
          break;
        }
      }
    }
    stroke(buf, X, Y, U, pts, 1.6, INK, 0.9, skip);
  }

  /** It's bad: lines down your forehead (on you, not your hair or your hat), fading out toward your brows. */
  function paintGloom(buf, X, Y, U, r, onSkin) {
    const [hx, hy] = r.head, mid = hx + r.turn * 4, wpx = Math.max(1, Math.round(U(0.6)));
    for (const dx of [-6, -3, 0, 3, 6]) {
      const top = Y(hy - 13 - r.up * 2), bot = Y(hy - 7.6 - r.up * 2 - Math.abs(dx) * 0.15), x = Math.round(X(mid + dx));
      for (let y = Math.floor(top); y <= bot; y++) for (let j = 0; j < wpx; j++) {
        if (onSkin(x + j, y) && bayer(x + j, y) < 1 - ((y - top) / (bot - top)) * 0.85) buf.set(x + j, y, GLOOM);
      }
    }
  }

  /** A drop of sweat, down the side of your forehead. */
  function paintSweat(buf, X, Y, U, r, side) {
    const [hx, hy] = r.head, cx = hx + side * 11.5 + r.turn * 3, cy = hy - 6.5 - r.up * 2;
    const inside = (x, y) => {
      const u = (x + 0.5 - X(cx)) / U(1), v = (y + 0.5 - Y(cy)) / U(1);
      if (u * u + (v - 1.2) ** 2 <= 1.7 * 1.7) return true;
      return v < 1.2 && v > -2.6 && Math.abs(u) <= (1.7 * (v + 2.6)) / 3.8;
    };
    for (let y = Math.floor(Y(cy - 3.2)); y <= Math.ceil(Y(cy + 3.4)); y++) for (let x = Math.floor(X(cx - 2.5)); x <= Math.ceil(X(cx + 2.5)); x++) {
      if (!inside(x, y)) continue;
      buf.set(x, y, !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1) ? INK : SWEAT);
    }
    buf.set(Math.round(X(cx - 0.5)), Math.round(Y(cy + 0.6)), SWEAT_LIT);
  }

  /** Lines bursting off your head: that made you jump (r0: how far out they start, clear of your hood or the brim). */
  function paintLines(buf, X, Y, U, r, r0) {
    const [hx, hy] = r.head;
    for (const side of [-1, 1]) for (const a of [0.42, 0.85]) {
      const dx = Math.cos(a) * side, dy = -Math.sin(a);
      stroke(buf, X, Y, U, [[hx + dx * r0, hy - 2 + dy * r0], [hx + dx * (r0 + 4.5), hy - 2 + dy * (r0 + 4.5)]], 1.1, INK, 0.6);
    }
  }

  /** The look on your face (pose: eyes, brows, sweat, lines, pale), over you as you were lit (b, from paintFront). */
  function paintFace(buf, look, b, pose) {
    const { r, s } = b, U = (v) => v * s, X = (x) => b.ox + x * s, Y = (y) => y * s;
    const matAt = (x, y) => (x < 0 || y < 0 || x >= b.w || y >= b.h ? 0 : b.mat[y * b.w + x]);
    const covered = (x, y) => {
      const m = matAt(x, y);
      return m === b.ids.hat || m === b.ids.fur; // (the brim, the hood's ruff: in front of your brows)
    };
    const roof = look.hardhat ? (x, y0) => {
      for (let y = y0; y >= 0; y--) if (matAt(x, y) === b.ids.hat) return y;
      return null;
    } : null;
    const kind = pose.eyes || 'open';
    const brows = typeof pose.brows === 'string' ? BROWS[pose.brows] : pose.brows;
    // (in the sun mask: your eyes and brows behind its glass - painted on their own, then put down dim, on the glass only)
    const masked = !!(look.mask && b.ids.glass);
    const eyeBuf = masked ? new NT.PixelBuffer(buf.w, buf.h) : buf, browBuf = masked ? new NT.PixelBuffer(buf.w, buf.h) : buf;
    if (pose.pale && !masked) paintGloom(buf, X, Y, U, r, (x, y) => matAt(x, y) === b.ids.body);
    for (const side of [-1, 1]) {
      const e = eyeAt(r, side, kind);
      paintEye(eyeBuf, look, X, Y, U, side, e, kind);
      if (brows) paintBrow(browBuf, X, Y, U, side, e, brows[side < 0 ? 0 : 1], covered, roof);
    }
    if (masked) {
      for (let i = 0; i < buf.data.length; i++) {
        if (b.mat[i] !== b.ids.glass) continue;
        if (eyeBuf.data[i]) buf.data[i] = BEHIND.eye;
        else if (browBuf.data[i]) buf.data[i] = BEHIND.brow;
      }
    }
    if (pose.sweat && !masked) paintSweat(buf, X, Y, U, r, r.turn > 0.2 ? -1 : 1);
    if (pose.lines) paintLines(buf, X, Y, U, r, look.hardhat ? 23 : look.coat ? 24 : 20.5);
  }

  // --- from up above ----------------------------------------------------------------------------------

  /**
   * From up above and behind, small: the top of your head (or the hood), your shoulders and back, arms swinging,
   * your legs going away from the camera, foreshortened.
   */
  function paintAbove(look, pose, opts) {
    const s = opts.scale || 1;
    const w = Math.ceil(44 * s), h = Math.ceil(52 * s);
    const R = new Relief(w, h), M = materials(R, look);
    const X = (x) => w / 2 + x * s, Y = (y) => y * s, U = (v) => v * s;
    const walk = pose.walk || 0, th = pose.phase || 0, st = pose.startle || 0;
    const sw = Math.sin(th) * walk, cw = Math.cos(th) * walk;
    const bob = -Math.abs(Math.cos(th)) * 0.8 * walk - st * 3;
    const coat = look.coat, hood = coat && !look.hardhat;
    // legs, going away: the foot that's forward (further off) is higher up the screen
    const legs = [-1, 1].map((side) => {
      const d = side < 0 ? sw : -sw, lift = Math.max(0, side < 0 ? cw : -cw);
      return { side, d, foot: [side * 4.6, 44 - d * 3.2 - lift * 1.2], lift };
    }).sort((a, b) => b.d - a.d);
    for (const L of legs) {
      R.limb(X(L.side * 4), Y(33 + bob), X(L.foot[0]), Y(L.foot[1] - 1.5), U(3.4), U(3), look.jumpsuit ? M.top : M.body);
      R.sphere(X(L.foot[0]), Y(L.foot[1] + 0.6 * L.lift), U(3.3), U(2.4), M.shoe, 0.3);
    }
    // the body, from behind and above: shoulders broad, the back narrowing to the hips
    const sh = coat ? 13 : look.female ? 10 : 11;
    R.poly([[X(-sh), Y(21 + bob)], [X(sh), Y(21 + bob)], [X(sh - 2), Y(33 + bob)], [X(-sh + 2), Y(33 + bob)]], coat ? M.shell : M.top, 'cyl');
    if (coat) for (const qy of [26, 30]) for (let x = -sh; x <= sh; x += 0.5) R.shade(X(x), Y(qy + bob), 0.72);
    if (look.blanket) R.poly([[X(-sh - 2), Y(19 + bob)], [X(sh + 2), Y(19 + bob)], [X(sh), Y(29 + bob)], [X(-sh), Y(29 + bob)]], M.wool, 'cyl');
    // arms swinging (opposite the legs); out and up, startled
    for (const side of [-1, 1]) {
      const d = -(side < 0 ? sw : -sw);
      let hand = [side * (sh + 2.6), 32 + bob - d * 2.5];
      if (st) hand = [hand[0] + side * 7 * st, hand[1] - 13 * st]; // (startled: your hands thrown up)
      R.limb(X(side * (sh - 1)), Y(22.5 + bob), X(hand[0]), Y(hand[1] - 1), U(coat ? 3.8 : 3), U(coat ? 3.4 : 2.6), coat ? M.shell : look.jumpsuit ? M.top : M.body);
      R.sphere(X(hand[0]), Y(hand[1]), U(2.6), U(2.6), M.body, 0.2);
      if (look.sword && side === 1) {
        R.poly([[X(hand[0] - 1), Y(hand[1] + 1)], [X(hand[0] + 1), Y(hand[1] + 1)], [X(hand[0] + 2.4), Y(hand[1] + 15)], [X(hand[0] + 0.8), Y(hand[1] + 15.5)]], M.wood, 'cyl');
      }
    }
    // the head, seen from above: round, the hood up over it (or her hair, a parting down it)
    const headMat = hood ? M.shell : look.hair ? M.hair : M.body;
    R.sphere(X(0), Y(15 + bob), U(hood ? 13.5 : 11.5), U(hood ? 12.5 : 10.5), headMat, 0);
    if (look.hair && !hood) {
      R.poly([[X(-10), Y(16 + bob)], [X(10), Y(16 + bob)], [X(9), Y(30 + bob)], [X(-9), Y(30 + bob)]], M.hair, 'cyl');
      for (let y = 6; y < 26; y += 0.5) R.shade(X(Math.sin(y * 0.25) * 0.5), Y(y + bob), 0.72);
    }
    if (hood) for (let y = 5; y < 26; y += 0.5) R.shade(X(0), Y(y + bob), 0.7); // (its seam)
    if (look.hardhat) {
      R.sphere(X(0), Y(13.5 + bob), U(12.5), U(11), M.hat, 0);
      R.sphere(X(0), Y(13.5 + bob), U(8), U(9), M.hat, 0.2);
    }
    const L = opts.light || { ambient: 0.4, lights: [{ x: 0, y: 30, z: 40, power: 0.7 }] };
    const ax = w / 2, ay = Y(46);
    const lights = (L.lights || []).map((l) => Object.assign({}, l, { x: ax + l.x * s, y: ay + l.y * s, z: (l.z == null ? 40 : l.z) * s, range: l.range ? l.range * s : 0 }));
    return { buf: R.light({ ambient: L.ambient, gain: L.gain, lights, dither: opts.dither == null ? 0.45 : opts.dither, outline: (c) => Color.darkenInt(c, 0.5) }), ax, ay };
  }

  // --- caches ------------------------------------------------------------------------------------------

  const cache = new Map(), bodies = new Map();
  const keep = (map, key, value, most) => {
    map.set(key, value);
    if (map.size > most) map.delete(map.keys().next().value);
    return value;
  };

  // from the front: you lit (the slow part) kept apart from the look on your face, which is painted over a copy
  const FACE = ['eyes', 'brows', 'sweat', 'lines', 'pale'];
  function front(look, pose, opts) {
    const key = 'f' + JSON.stringify(look) + JSON.stringify(pose) + JSON.stringify(opts);
    const hit = cache.get(key);
    if (hit) return hit;
    const body = {};
    for (const k in pose) if (!FACE.includes(k)) body[k] = pose[k];
    const bkey = JSON.stringify(look) + JSON.stringify(body) + JSON.stringify(opts);
    const b = bodies.get(bkey) || keep(bodies, bkey, paintFront(look, body, opts), 400);
    let buf = b.buf;
    if (!opts.back) {
      buf = new NT.PixelBuffer(b.buf.w, b.buf.h);
      buf.data.set(b.buf.data);
      paintFace(buf, look, b, pose);
    }
    return keep(cache, key, { canvas: buf.toCanvas(), ax: b.ax, ay: b.ay }, 900);
  }

  function cached(kind, look, pose, opts, paint) {
    const key = kind + JSON.stringify(look) + JSON.stringify(pose) + JSON.stringify(opts);
    let f = cache.get(key);
    if (!f) {
      const p = paint(look, pose, opts);
      f = { canvas: p.buf.toCanvas(), ax: p.ax, ay: p.ay };
      cache.set(key, f);
      if (cache.size > 900) cache.delete(cache.keys().next().value);
    }
    return f;
  }

  NT.HeroFilm = {
    litRamp,
    look: lookOf,
    BROWS,
    front: (look, pose = {}, opts = {}) => front(look, pose, opts),
    above: (look, pose = {}, opts = {}) => cached('a', look, pose, opts, paintAbove),
    grip: (look, opts = {}) => cached('g', look, null, opts, (l, _, o) => paintGrip(l, o)),
    reach: (look, opts = {}) => cached('r', look, null, opts, (l, _, o) => paintReach(l, o)),
    clear: () => {
      cache.clear();
      bodies.clear();
    },
  };
})(window.NT);
