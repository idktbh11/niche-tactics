/*
 * The player's animations, per class.
 *
 * Key poses are written in body-relative coordinates (so they fit every
 * build) and in-betweens are generated, so motion is smooth where it should
 * be (breathing, getting up) and snappy where it should hit (strike frames
 * are held, never blended).
 *
 * Pose spec (every part optional; missing parts come from the base pose):
 *   b:  [ux, uy, lean, headDx, headDy]      body offset, torso lean, head
 *   af, ab: [elbowX, elbowY, handX, handY]  front / back arm, from (cx, shoulderY)
 *   lf, lb: [kneeX, kneeY, footX, footY]    front / back leg: knee from
 *                                           (cx, kneeY), foot from (cx, groundY - 1)
 *   w:  weapon placement { a, hand, draw, arrow, glow, back, sling (on your back) } (null = hidden)
 *   eyes (open, half, wide, closed; shut: closed, for good; squeezed: >, crying), hidden (blink-teleport), rot (quarter turns, for rolls),
 *   tilt (degrees tipped back around the hips: 90 = lying on your back),
 *   item (something small in the front hand, from characters.js ITEMS),
 *   turn (the head: 0 ahead, 1 toward you, 2 back behind it; the rig sets it, for any animation),
 *   mouth (for the ones with a mouth - 'open': the frost goblins, yelling; 'wail'), tears (1 | 2: running down the cheeks),
 *   palms ('eyes': both hands over them; 'peek': with a gap to look through; 'ears': one over each),
 *   kid (ellia, in your arms: { anim, i, x, y, on } - what she's doing, and where her feet are from yours; facing you, or
 *   (on) the way you're facing. She's drawn as one with you, under your front arm, so tipped over or rolled up, she goes
 *   too: js/art/elves/princesses.js inArms),
 *   back (seen from behind, facing into the picture: js/art/hero-back.js - af/lf then the arm and leg on the right
 *   of the picture, ab/lb the left), claws (the wall-climbing claws on both hands, from behind)
 *
 * An animation is frames [{ spec, t }] (t in 1/60 s ticks), `loop`, and
 * `marks` (named ticks such as the start of a hit) for the combat code.
 */
(function (NT) {
  'use strict';

  const TAU = Math.PI * 2;
  const PARTS = ['b', 'af', 'ab', 'lf', 'lb'];
  const NEUTRAL = { b: [0, 0, 0, 0, 0], af: [0, 4, 1, 7], ab: [-1, 4, -1, 7], lf: [1, 0, 1, 0], lb: [-1, 0, -1, 0], w: null, eyes: 'open' };

  /** A full pose spec: `spec` on top of `base`. */
  function S(spec, base = NEUTRAL) {
    const out = {};
    for (const k of PARTS) out[k] = (spec[k] || base[k]).slice();
    if (spec.w === undefined) out.w = base.w ? Object.assign({}, base.w) : null;
    else out.w = spec.w ? Object.assign({}, base.w || {}, spec.w) : null;
    out.eyes = spec.eyes || base.eyes || 'open';
    out.hidden = spec.hidden !== undefined ? !!spec.hidden : !!base.hidden;
    out.rot = spec.rot !== undefined ? spec.rot : base.rot || 0;
    out.tilt = spec.tilt !== undefined ? spec.tilt : base.tilt || 0;
    out.item = spec.item !== undefined ? spec.item : base.item || null;
    out.mouth = spec.mouth !== undefined ? spec.mouth : base.mouth || null;
    out.back = spec.back !== undefined ? !!spec.back : !!base.back;
    out.claws = spec.claws !== undefined ? !!spec.claws : !!base.claws;
    out.tears = spec.tears !== undefined ? spec.tears : base.tears || 0;
    out.palms = spec.palms !== undefined ? spec.palms : base.palms || null;
    out.kid = spec.kid !== undefined ? spec.kid : base.kid || null;
    return out;
  }

  const lerp = (a, b, t) => a + (b - a) * t;
  function lerpAngle(a, b, t) {
    let d = ((b - a + 540) % 360) - 180;
    return a + d * t;
  }

  /** Blend two specs (numbers interpolate; switches flip halfway). */
  function mix(a, b, t) {
    const out = {};
    for (const k of PARTS) out[k] = a[k].map((v, i) => lerp(v, b[k][i], t));
    if (a.w && b.w) {
      out.w = Object.assign({}, t < 0.5 ? a.w : b.w);
      out.w.a = lerpAngle(a.w.a || 0, b.w.a || 0, t);
      out.w.draw = lerp(a.w.draw || 0, b.w.draw || 0, t);
      out.w.glow = lerp(a.w.glow || 0, b.w.glow || 0, t);
    } else {
      out.w = t < 0.5 ? a.w : b.w;
    }
    const pick = t < 0.5 ? a : b;
    out.eyes = pick.eyes;
    out.hidden = pick.hidden;
    out.rot = pick.rot;
    out.tilt = lerp(a.tilt || 0, b.tilt || 0, t);
    out.item = pick.item || null;
    out.mouth = pick.mouth || null;
    out.back = !!pick.back;
    out.claws = !!pick.claws;
    out.tears = pick.tears || 0;
    out.palms = pick.palms || null;
    out.kid = a.kid && b.kid ? Object.assign({}, pick.kid, { x: lerp(a.kid.x, b.kid.x, t), y: lerp(a.kid.y, b.kid.y, t) }) : pick.kid || null;
    return out;
  }

  class Anim {
    constructor(loop = false) {
      this.frames = [];
      this.loop = loop;
      this.ticks = 0;
      this.marks = {};
    }

    key(spec, t) {
      this.frames.push({ spec, t });
      this.ticks += t;
      return this;
    }

    /** n frames easing from the last key to `to` (the last of them is `to`); `fix` adjusts each in-between. */
    to(to, n, t, ease = (x) => x, fix = null) {
      const from = this.frames[this.frames.length - 1].spec;
      for (let i = 1; i <= n; i++) {
        const spec = i === n ? to : mix(from, to, ease(i / n));
        this.key(fix && i < n ? fix(spec) : spec, t);
      }
      return this;
    }

    mark(name) {
      this.marks[name] = this.ticks;
      return this;
    }

    /** Frame index at a time in ticks. */
    indexAt(tick) {
      let t = this.loop ? ((tick % this.ticks) + this.ticks) % this.ticks : Math.min(tick, this.ticks - 1);
      for (let i = 0; i < this.frames.length; i++) {
        if (t < this.frames[i].t) return i;
        t -= this.frames[i].t;
      }
      return this.frames.length - 1;
    }
  }

  const easeOut = (x) => 1 - (1 - x) * (1 - x);
  const easeInOut = (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);

  // --- shared building blocks ---------------------------------------------------

  // the hero's hip, knee and foot rows (the normal and slender builds share them)
  const HIP_Y = 33, KNEE_Y = 38, FOOT_Y = 42, THIGH = 5, SHIN = 4.6;

  /** Where the knee goes for a hip and an ankle (two-bone IK; knees bend forward). */
  function kneeFor(hx, hy, ax, ay) {
    let dx = ax - hx, dy = ay - hy;
    let d = Math.hypot(dx, dy) || 0.01;
    const reach = THIGH + SHIN - 0.01;
    if (d > reach) { dx *= reach / d; dy *= reach / d; d = reach; }
    const a = (THIGH * THIGH - SHIN * SHIN + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, THIGH * THIGH - a * a));
    let nx = -dy / d, ny = dx / d;
    if (nx < 0) { nx = -nx; ny = -ny; }
    return [hx + (a * dx) / d + h * nx, hy + (a * dy) / d + h * ny];
  }

  /** A leg spec reaching from a hip to an ankle (columns from cx, rows in the cell). */
  function legTo(hx, hy, ax, ay) {
    const [kx, ky] = kneeFor(hx, hy, ax, ay);
    return [kx, ky - KNEE_Y, ax, ay - FOOT_Y];
  }

  // One leg through a running stride, as its ankle relative to its hip, and how far the body
  // drops on that frame: heel strike, weight on it, passing, push-off (both feet up), toe off,
  // heel kick, passing tucked, knee drive. The other leg is half a cycle behind.
  const RUN = [
    { a: [6, 8], uy: 1 }, { a: [2, 7], uy: 2 }, { a: [-1, 8], uy: 1 }, { a: [-5, 8], uy: 0 },
    { a: [-6, 6], uy: 1 }, { a: [-5, 3], uy: 2 }, { a: [-1, 5], uy: 1 }, { a: [4, 6], uy: 0 },
  ];
  // The same for a careful walk (guarding, aiming): both feet stay low.
  const WALK = [
    { a: [3, 8], uy: 1 }, { a: [1, 8], uy: 1 }, { a: [-1, 9], uy: 0 }, { a: [-3, 9], uy: 0 },
    { a: [-4, 8], uy: 1 }, { a: [-3, 6], uy: 1 }, { a: [0, 7], uy: 0 }, { a: [3, 8], uy: 0 },
  ];

  // ...and crouched (the forest): low and quick, the feet barely off the ground; and the same for a careful step or two.
  const SNEAK = [
    { a: [6, 6], uy: 3 }, { a: [3, 5], uy: 4 }, { a: [-1, 6], uy: 3 }, { a: [-5, 7], uy: 2 },
    { a: [-6, 5], uy: 3 }, { a: [-5, 3], uy: 4 }, { a: [-1, 4], uy: 3 }, { a: [4, 5], uy: 2 },
  ];
  const CREEP = [
    { a: [4, 7], uy: 2 }, { a: [2, 6], uy: 3 }, { a: [0, 7], uy: 2 }, { a: [-2, 7], uy: 2 },
    { a: [-4, 7], uy: 2 }, { a: [-3, 5], uy: 3 }, { a: [0, 5], uy: 2 }, { a: [3, 6], uy: 2 },
  ];
  const LOW = 2; // how far down you are, crouched (px): not much

  /** Both legs on frame i of a stride table, the body shifted forward by ux. */
  function strideLegs(table, i, ux) {
    const A = table[i], B = table[(i + 4) % table.length];
    const hy = HIP_Y + A.uy;
    return {
      uy: A.uy,
      lf: legTo(1 + ux, hy, 1 + ux + A.a[0], hy + A.a[1]),
      lb: legTo(-1 + ux, hy, -1 + ux + B.a[0], hy + B.a[1]),
    };
  }

  /** Blend an arm between its back (w = -1), middle (0) and forward (1) positions. */
  function swingArm(w, back, middle, fwd) {
    const to = w >= 0 ? fwd : back, k = Math.abs(w);
    return middle.map((v, i) => lerp(v, to[i], k));
  }

  /**
   * A run cycle with real strides. `arms(near, far, i)` places the arms for
   * their swing (-1 back .. 1 forward; each arm swings against its leg), so
   * every class carries itself, and its weapon, its own way.
   */
  function runCycle(base, { lean, ux = 1, t = 3, arms, weapon }) {
    const anim = new Anim(true);
    for (let i = 0; i < 8; i++) {
      const legs = strideLegs(RUN, i, ux);
      const w = Math.cos((i / 8) * TAU); // 1 = the near leg is out in front
      const spec = Object.assign({ b: [ux, legs.uy, lean, 0, 0], lf: legs.lf, lb: legs.lb }, arms(-w, w, i));
      if (weapon) spec.w = weapon(w, i);
      anim.key(S(spec, base), t);
    }
    return anim;
  }

  /** The careful walk; only its legs get used, under a guard or a drawn bow. */
  function walkCycle(base) {
    const anim = new Anim(true);
    for (let i = 0; i < 8; i++) {
      const legs = strideLegs(WALK, i, 0);
      anim.key(S({ b: [0, legs.uy, 0, 0, 0], lf: legs.lf, lb: legs.lb }, base), 5);
    }
    return anim;
  }

  /** The upper body of one pose on the legs of another, the knees re-solved for the new hip height. */
  function withLegs(upper, lower) {
    const ux = upper.b[0], uy = upper.b[1] + lower.b[1];
    const hy = HIP_Y + uy;
    const leg = (l, hx) => legTo(hx + ux, hy, l[2] + ux, FOOT_Y + l[3]);
    const out = S({ lf: leg(lower.lf, 1), lb: leg(lower.lb, -1) }, upper);
    out.b[1] = uy;
    return out;
  }

  /** Standing crouched: the hips down by uy, the feet planted fx and bx columns out in front and behind. */
  function low(uy, fx = 3, bx = -3) {
    return { lf: legTo(1, HIP_Y + uy, fx, FOOT_Y), lb: legTo(-1, HIP_Y + uy, bx, FOOT_Y) };
  }

  /**
   * Going about crouched, with the upper body of `ready` (the weapon up, or whatever the class does): stood still
   * (sneak), moving (sneakRun); and just the legs of it, under a guard or a drawn bow (sneakStill, sneakWalk). And a
   * roll, where you're let (the elven kingdom): tucked up, over and over along the ground, and up again crouched
   * (sneakRoll: the curled-up frames get turned a quarter at a time, as the archer's dash does).
   * arms(w): where the arms are as you go (w: 1 as the near leg's out in front ... -1).
   */
  function sneaking(ready, arms) {
    const at = (uy, spec) => S(Object.assign({ b: [0, uy, 2, 0, 0] }, low(uy), spec), ready);
    const down = at(LOW), deeper = at(LOW + 1, { af: [ready.af[0], ready.af[1] + 1, ready.af[2], ready.af[3] + 1] });
    const still = new Anim(true).key(S(Object.assign({ b: [0, LOW, 0, 0, 0] }, low(LOW, 5, -4)), ready), 60);
    const run = new Anim(true), walk = new Anim(true);
    for (let i = 0; i < 8; i++) {
      const w = Math.cos((i / 8) * TAU);
      const r = strideLegs(SNEAK, i, 1), c = strideLegs(CREEP, i, 0);
      run.key(S(Object.assign({ b: [1, r.uy, 4, 0, -1], lf: r.lf, lb: r.lb }, arms ? arms(w) : {}), ready), 4);
      walk.key(S({ b: [0, c.uy, 0, 0, 0], lf: c.lf, lb: c.lb }, ready), 5);
    }
    const held = (da) => (ready.w ? { a: (ready.w.a || 0) + da } : null);
    const tuck = S({ b: [1, 6, 3, 1, 3], af: [3, 4, 5, 7], ab: [1, 4, 3, 8], lf: [4, -2, 4, 0], lb: [1, -1, -1, 0], w: held(45) }, ready);
    const ball = S({ b: [0, 8, 3, 1, 4], af: [3, 3, 5, 6], ab: [2, 3, 4, 6], lf: [4, -2, 2, -1], lb: [3, -1, 0, -1], w: held(65), eyes: 'closed' }, ready);
    const roll = new Anim().key(tuck, 2);
    for (let r = 0; r < 4; r++) roll.key(S({ rot: r }, ball), 4);
    roll.key(tuck, 4).to(down, 2, 3).key(down, 30);
    return { sneak: breathe(down, deeper, 16, 8), sneakRun: run, sneakStill: still, sneakWalk: walk, sneakRoll: roll };
  }

  function breathe(a, b, t1, t2) {
    return new Anim(true).key(a, t1).key(mix(a, b, 0.5), t2).key(b, t1).key(mix(a, b, 0.5), t2);
  }

  /**
   * Come to see what's up (the elven kingdom's guards and townsfolk alike), from how they stand (ready): wonder
   * (something's not right: a hand to the chin, leant in, eyes narrowed), peer (lent right over something, to look
   * behind it), tryDoor (a hand out to a door, then in round the edge of it), shrug (nobody there).
   */
  function searching(ready) {
    const doubt = S({ b: [1, 0, 2, 0, 0], af: [4, 4, 5, 0], eyes: 'half' }, ready);
    const over = S({ b: [3, 2, 5, 1, 2], af: [4, 4, 8, 8], lf: [5, -1, 6, 0], lb: [-2, 0, -5, 0], eyes: 'wide' }, ready);
    const push = S({ b: [2, 0, 2, 0, 0], af: [4, 1, 9, 0], lf: [3, 0, 4, 0], lb: [-2, 0, -4, 0], eyes: 'open' }, ready);
    const round = S({ b: [4, 1, 5, 2, 1], af: [4, 1, 9, -2], eyes: 'wide' }, push);
    const palms = S({ b: [0, -1, -1, 0, 0], af: [4, 3, 8, 0], eyes: 'half' }, ready);
    return {
      wonder: new Anim(true).key(doubt, 26).key(S({ b: [1, 1, 2, 0, 1] }, doubt), 16),
      peer: new Anim().key(mix(ready, over, 0.5), 4).key(over, 16).key(S({ b: [4, 3, 6, 1, 2] }, over), 60),
      tryDoor: new Anim().key(mix(ready, push, 0.5), 3).key(push, 14).key(mix(push, round, 0.5), 4).key(round, 60),
      shrug: new Anim().key(mix(ready, palms, 0.5), 4).key(palms, 26).key(mix(palms, ready, 0.5), 4).key(ready, 60),
    };
  }

  /**
   * A pose on the floor: tipped back by its tilt (90 = flat on your back,
   * 0 = sitting up) while the legs fold forward by the same angle, so they
   * lie flat on the floor the whole way up and the hips never move.
   */
  function onFloor(spec) {
    const r = (spec.tilt * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
    const uy = 9 * (1 - s); // standing hip height when lying, on the floor when sitting
    const leg = (hx, knee) => [hx + 5 * c + knee * s, uy - 5 + 5 * s - knee * c, hx + 9 * c, uy - 9 + 9 * s];
    const out = S({ lf: leg(1, 1), lb: leg(-1, 0) }, spec);
    out.b[1] = uy;
    return out;
  }

  /**
   * Poses every class shares: hurt, knocked out, the wake-up cutscene, the vent, the desert, the frostlands and the forest.
   * `carry` is how the class's weapon is carried when it isn't in use: { w: its placement, in the
   * back hand, arm: that arm } (left out: the stance's own placement, moved to the other hand).
   */
  function common(stance, carry) {
    const hurt = S({ b: [-1, 1, -2, -1, 0], af: [-1, 3, -3, 1], ab: [-2, 3, -5, 2], lf: [2, 0, 3, 0], lb: [-1, 0, -2, 0], eyes: 'closed' }, stance);
    const hurt2 = S({ b: [-1, 1, -1, -1, 0], af: [0, 4, -1, 6], ab: [-2, 4, -3, 6], eyes: 'half' }, hurt);
    // the wake-up: lying on your back, sitting up, kneeling, standing (no weapon in hand yet)
    const lie = onFloor(S({ af: [0, 4, 1, 8], ab: [-1, 4, -1, 8], eyes: 'closed', tilt: 90, w: null }));
    const lieAwake = S({ eyes: 'half' }, lie);
    const curl = onFloor(S({ b: [0, 0, 1, 2, 0], af: [-1, 4, 0, 8], ab: [-3, 3, -3, 7], eyes: 'wide', tilt: 76 }, lie)); // chin up, elbows dig in
    const elbows = onFloor(S({ b: [0, 0, 0, 1, 0], af: [-3, 3, -1, 7], ab: [-4, 3, -2, 7], tilt: 56 }, curl)); // up on the elbows
    const propped = onFloor(S({ b: [0, 0, -1, 0, 0], af: [-3, 3, -6, 5], ab: [-4, 3, -7, 5], eyes: 'open', tilt: 26 }, curl)); // back on the hands
    const sit = onFloor(S({ b: [0, 0, -1, 0, 0], af: [1, 4, 4, 8], ab: [-2, 4, -4, 8], eyes: 'open', tilt: 0 }, lie));
    const sitDazed = S({ b: [0, 9, 0, 0, 1], af: [2, 2, 3, -2], eyes: 'half' }, sit);
    const kneel = S({ b: [1, 5, 1, 0, 1], af: [2, 4, 4, 7], ab: [-1, 4, 0, 8], lf: [5, -1, 5, 0], lb: [-1, 4, -5, 0], eyes: 'half', w: null });
    const crouch = S({ b: [0, 3, 1, 0, 1], af: [2, 4, 3, 7], ab: [-1, 4, 0, 7], lf: [4, -1, 3, 0], lb: [0, 0, -2, 0], eyes: 'open', w: null });
    const dazed = S({ b: [0, 0, 0, 0, 1], eyes: 'half', w: null });
    const reach = S({ b: [1, 5, 3, 1, 1], af: [3, 5, 6, 12], ab: [-1, 4, 0, 8], lf: [5, -1, 5, 0], lb: [-1, 4, -5, 0], eyes: 'open', w: null });
    const lookAround = S({ b: [0, 0, 0, 0, 0], eyes: 'open', w: null });
    // on hands and knees (through a vent): tipped forward flat, so in the body's own frame "down" (+x)
    // is the floor and "up" (-y) is the way you're going. s: how far ahead (-) or behind (+) a hand or knee is
    const crawlArm = (s) => [3, s * 0.5, 6, s];
    const crawlLeg = (hx, s) => [hx + 5, s - 5, hx + 5, s - 4];
    const crawlA = S({ b: [0, 0, 0, 0, 0], af: crawlArm(-3), ab: crawlArm(2), lf: crawlLeg(1, 2), lb: crawlLeg(-1, -1), eyes: 'open', tilt: -88, w: null });
    const crawlB = S({ af: crawlArm(2), ab: crawlArm(-3), lf: crawlLeg(1, -1), lb: crawlLeg(-1, 2) }, crawlA);
    // flailing through the air (falling down a shaft, blasted up through a ceiling)
    const flail = S({ b: [0, 0, -1, 0, -1], af: [2, -1, 4, -6], ab: [-2, -1, -4, -5], lf: [3, -3, 4, -1], lb: [-2, -1, -4, 1], eyes: 'wide' }, stance);
    const flail2 = S({ af: [3, -1, 6, -4], ab: [-1, -2, -2, -7], lf: [2, -2, 2, 0], lb: [-1, -3, -3, -2] }, flail);
    // carried up on an updraft: arms flung up over your head, legs dangling and kicking, swaying as it takes you
    const draftA = S({ b: [0, -1, -1, 0, -1], af: [3, -4, 6, -11], ab: [-3, -4, -7, -10], lf: [3, 0, 3, 2], lb: [-2, 1, -5, 3], eyes: 'wide' }, stance);
    const draftB = S({ af: [4, -3, 8, -8], ab: [-2, -5, -5, -12], lf: [3, -2, 5, 0], lb: [-2, 2, -3, 4] }, draftA);
    const draft = (spec, tilt) => S({ tilt }, spec);

    // --- the desert ---------------------------------------------------------------------------
    // trying to get up, and not managing it: up onto the elbows, shaking... and the arms give out
    const strain = onFloor(S({ b: [0, 0, 0, 1, 0], af: [-3, 3, -1, 7], ab: [-4, 3, -2, 7], eyes: 'closed', tilt: 52 }, curl));
    const strain2 = onFloor(S({ b: [0, 0, 1, 1, 1], af: [-3, 3, -2, 7], ab: [-4, 4, -2, 7], tilt: 55 }, strain));
    const slump = onFloor(S({ b: [0, 0, 0, 2, 0], af: [-2, 4, 0, 8], ab: [-3, 4, -3, 8], eyes: 'closed', tilt: 80 }, curl));
    const flat = S({ af: [1, 4, 3, 8], ab: [-2, 4, -3, 8], eyes: 'closed' }, lie); // arms flopped out
    // too bright: a hand up over the eyes, squinting out from under it. Whatever you're carrying
    // hangs from the other hand (a sword drags behind you; a staff makes a decent walking stick).
    const carried = carry ? carry.w : stance.w ? Object.assign({}, stance.w, { hand: 'b' }) : null;
    const carryArm = (carry && carry.arm) || [-1, 4, -2, 7];
    const shade = S({ b: [0, 1, 1, 0, 1], af: [6, 0, 4, -8], ab: carryArm, lf: [1, 0, 2, 0], lb: [-1, 0, -2, 0], eyes: 'half', w: carried });
    const shade2 = S({ b: [0, 2, 1, 0, 1], af: [6, 1, 4, -7] }, shade);
    const squint = S({ b: [0, 1, -1, -1, 0], eyes: 'closed' }, stance); // the sun, right in the face: a flinch
    const wipe = S({ af: [5, -2, 1, -9], eyes: 'closed' }, shade); // the back of the hand across the brow
    // the slow walk: head down, the shading hand held where it is, the other arm barely swinging
    const trudge = new Anim(true);
    for (let i = 0; i < 8; i++) {
      const legs = strideLegs(WALK, i, 0);
      const sway = Math.cos((i / 8) * TAU);
      trudge.key(S({ b: [0, legs.uy + 1, 1, 0, 1], lf: legs.lf, lb: legs.lb, ab: [carryArm[0], carryArm[1], carryArm[2] - Math.round(sway), carryArm[3]] }, shade), 5);
    }
    // the mask: out of the back pocket, a look at it, onto the face, the strap pulled tight
    const pocket = S({ b: [0, 1, 0, 0, 1], af: [-1, 4, -3, 6], eyes: 'closed' }, shade);
    const pocket2 = S({ af: [-2, 4, -4, 7] }, pocket);
    const drawn = S({ b: [0, 1, 0, 0, 1], af: [1, 4, 3, 5], eyes: 'half', item: 'sunMask' }, shade);
    const held = S({ b: [0, 1, 1, 0, 1], af: [3, 1, 6, -1], eyes: 'half', item: 'sunMask' }, shade);
    const held2 = S({ b: [0, 2, 1, 0, 1], af: [3, 2, 6, 0] }, held);
    const lift = S({ b: [0, 0, 0, 0, 0], af: [4, -1, 6, -6], eyes: 'closed', item: 'sunMask' }, shade);
    const fit = S({ b: [0, 0, 0, 0, 0], af: [4, -2, 5, -7], eyes: 'closed', item: null }, shade); // (it's on your face now, not in your hand)
    const press = S({ b: [0, 1, -1, 0, 0], af: [4, -2, 4, -7] }, fit);
    const strap = S({ b: [0, 0, 0, 0, -1], af: [-2, -3, -3, -8] }, fit); // a hand round the back of the head, on the strap
    const strap2 = S({ af: [-2, -2, -4, -7] }, strap);
    // in the water: a stroke (arms sweeping round, legs kicking), and treading water (upright, paddling)
    const swimA = S({ b: [1, -1, 2, 0, 0], af: [4, -3, 8, -5], ab: [-2, 1, -5, 3], lf: [2, -1, 3, 2], lb: [-2, 1, -4, 4], eyes: 'open', w: carried, tilt: -26 }); // (leaning into the stroke)
    const swimB = S({ af: [3, 2, 6, 6], ab: [1, -2, 4, -5], lf: [1, 1, 0, 4], lb: [-1, -1, -2, 2] }, swimA);
    const treadA = S({ b: [0, 0, 0, 0, 0], af: [4, 1, 7, 2], ab: [2, 1, 5, 2], lf: [2, 0, 3, 1], lb: [-2, 0, -3, 2], eyes: 'open', w: carried });
    const treadB = S({ af: [3, 2, 5, 4], ab: [1, 2, 3, 4], lf: [1, 1, 1, 2], lb: [-1, -1, -2, 1] }, treadA);
    // the sandstorm: leaning into the wind, a forearm up across your face, eyes screwed up against the sand;
    // walking is a slow shove into it, a step at a time, head down
    const brace = S({ b: [1, 2, 3, 0, 1], af: [7, -5, 1, -6], ab: carryArm, lf: [2, 0, 3, 0], lb: [-2, 0, -3, 0], eyes: 'half', w: carried });
    const brace2 = S({ b: [1, 2, 4, 0, 1], af: [7, -4, 1, -5] }, brace);
    const braceWalk = new Anim(true);
    for (let i = 0; i < 8; i++) {
      const legs = strideLegs(WALK, i, 1);
      const sway = Math.cos((i / 8) * TAU);
      braceWalk.key(S({ b: [1, legs.uy + 2, 3 + (i % 4 === 1 ? 1 : 0), 0, 1], lf: legs.lf, lb: legs.lb, af: [7, -5 + (i % 4 === 2 ? 1 : 0), 1, -6], ab: [carryArm[0], carryArm[1], carryArm[2] - Math.round(sway), carryArm[3]] }, brace), 6);
    }
    // a jolt: someone's there
    const jolt = S({ b: [-1, -1, -2, -1, 0], af: [3, 0, 5, -4], ab: [1, 0, 2, -4], lf: [2, 0, 3, 0], lb: [-2, 0, -3, 0], eyes: 'wide', w: carried });
    // the wall-climbing claws, held up to look at
    const clawsUp = S({ b: [0, 1, 0, 0, 0], af: [4, 1, 6, -4], ab: carryArm, lf: [1, 0, 2, 0], lb: [-1, 0, -2, 0], eyes: 'open', item: 'climbingClaws', w: carried });
    // --- seen from behind (js/art/hero-back.js): facing a wall, a door -----------------------------------------
    // stood, crouched (sneaking), a hand out to a door. On a wall: a hand up on a hold and the other lower, a knee up
    // on one (hangA; hangB the other way round); a jump for a hold further up - crouched on the holds, then stretched
    // out after it; a hand torn off, legs kicking; the claws on both hands, ready, and their climb, hand over hand
    const flipBack = (o) => S({ b: [-o.b[0], o.b[1], -o.b[2], -o.b[3], o.b[4]], af: [-o.ab[0], o.ab[1], -o.ab[2], o.ab[3]], ab: [-o.af[0], o.af[1], -o.af[2], o.af[3]], lf: [-o.lb[0], o.lb[1], -o.lb[2], o.lb[3]], lb: [-o.lf[0], o.lf[1], -o.lf[2], o.lf[3]] }, o);
    const stoodBack = S({ back: true, b: [0, 0, 0, 0, 0], af: [6, 4, 6, 8], ab: [-6, 4, -6, 8], lf: [2, 0, 2, 0], lb: [-2, 0, -2, 0], w: null });
    const crouchBack = S({ b: [0, 2, 0, 0, 0], af: [6, 3, 6, 7], ab: [-6, 3, -6, 7], lf: [3, -1, 3, 0], lb: [-3, -1, -3, 0] }, stoodBack);
    const pushBack = S({ b: [0, 1, 0, 0, 0], af: [5, 0, 4, -4] }, crouchBack);
    const hangA = S({ back: true, b: [0, 0, 0, 0, -1], af: [6, -6, 6, -15], ab: [-7, -1, -6, -8], lf: [3, -1, 3, -1], lb: [-4, -5, -4, -6], w: null });
    const hangA2 = S({ b: [0, 1, 0, 0, -1], ab: [-7, 0, -6, -7] }, hangA);
    const hangB = flipBack(hangA), hangB2 = flipBack(hangA2);
    const springBack = S({ back: true, b: [0, 3, 0, 0, 0], af: [8, -1, 7, -9], ab: [-8, -1, -7, -9], lf: [4, -4, 4, -5], lb: [-4, -4, -4, -5], w: null });
    const reachBack = S({ back: true, b: [0, -2, 0, 0, -1], af: [4, -9, 5, -17], ab: [-4, -9, -5, -17], lf: [2, 1, 2, 1], lb: [-2, 1, -2, 2], w: null });
    const slipBack = S({ back: true, b: [0, 1, 1, 0, 0], af: [5, -8, 6, -16], ab: [-7, -2, -10, -6], lf: [3, 1, 4, 2], lb: [-3, -2, -4, -1], w: null });
    const slipBack2 = S({ ab: [-7, 0, -10, 2], lf: [2, -2, 3, -1], lb: [-2, 1, -3, 2] }, slipBack);
    const clawsReady = S({ claws: true, b: [0, 0, 0, 0, -1], af: [6, 0, 6, -6], ab: [-6, 0, -6, -6] }, stoodBack);
    const clawA = S({ claws: true }, hangA), clawB = S({ claws: true }, hangB);
    // the strange key, held up to have a look at it
    const keyUp = S({ b: [0, 1, 0, 0, 0], af: [4, 1, 6, -4], ab: carryArm, lf: [1, 0, 2, 0], lb: [-1, 0, -2, 0], eyes: 'open', item: 'strangeKey', w: carried });
    const keyUp2 = S({ b: [0, 2, 0, 0, 0], af: [4, 2, 6, -3] }, keyUp);

    // --- the frostlands -----------------------------------------------------------------------
    // the cold getting in: a flinch, then hunched up, an arm wrapped round yourself, shaking (whatever you're
    // carrying hangs from the other hand, as under the sun)
    const flinch = S({ b: [-1, 0, -1, -1, 0], af: [2, 1, 4, -2], ab: carryArm, lf: [1, 0, 2, 0], lb: [-1, 0, -2, 0], eyes: 'wide', w: carried });
    const hug = S({ b: [0, 1, 1, 0, 1], af: [3, 2, -1, 2], ab: carryArm, lf: [1, 0, 1, 0], lb: [-1, 0, -1, 0], eyes: 'half', w: carried });
    const hugL = S({ b: [-1, 1, 1, 0, 1] }, hug), hugR = S({ b: [1, 1, 1, 0, 1] }, hug);
    const hugTight = S({ b: [0, 2, 1, 0, 2], af: [3, 3, -1, 3], eyes: 'closed' }, hug);
    // walking in it: small stiff steps, still hugging yourself, the shaking in every other step
    const shiverWalk = new Anim(true);
    for (let i = 0; i < 8; i++) {
      const legs = strideLegs(WALK, i, 0);
      const sway = Math.cos((i / 8) * TAU);
      shiverWalk.key(S({ b: [i % 2 ? 1 : 0, legs.uy + 1, 1, 0, 1], lf: legs.lf, lb: legs.lb, ab: [carryArm[0], carryArm[1], carryArm[2] - Math.round(sway), carryArm[3]] }, hug), 5);
    }
    // the blanket: going through your pockets for it ('out': it's in your hand - folded up, somehow), a look at it,
    // shaken out, swung up over your head and down round you ('on'), pulled tight round you, and a shiver as it warms you
    const pat = S({ b: [0, 1, 0, 0, 1], af: [-1, 4, -3, 6], eyes: 'closed' }, hug); // a back pocket
    const pat2 = S({ af: [-2, 4, -4, 7] }, pat);
    const patFront = S({ b: [0, 1, 1, 0, 2], af: [2, 4, 3, 7], eyes: 'half' }, hug); // a front one
    const folded = S({ b: [0, 1, 0, 0, 1], af: [1, 4, 3, 5], eyes: 'wide', item: 'blanketFolded' }, hug);
    const holdUp = S({ b: [0, 1, 1, 0, 1], af: [3, 1, 6, -1], eyes: 'open', item: 'blanketFolded' }, hug);
    const holdUp2 = S({ b: [0, 2, 1, 0, 1], af: [3, 2, 6, 0] }, holdUp);
    const shake = S({ b: [0, 0, 0, 0, 0], af: [4, 0, 7, -3], eyes: 'open', item: 'blanketOpen' }, hug);
    const shake2 = S({ b: [0, 1, 0, 0, 0], af: [4, 1, 7, -1] }, shake);
    const swing = S({ b: [-1, 0, -1, 0, -1], af: [1, -6, -1, -13], eyes: 'closed', item: 'blanketSwing' }, hug);
    const wrapped = S({ b: [0, 2, 1, 0, 2], af: [3, 3, 0, 2], eyes: 'closed', item: null }, hug); // (it's round you now)
    const snugL = S({ b: [-1, 2, 0, 0, 2] }, wrapped), snugR = S({ b: [1, 2, 1, 0, 2] }, wrapped);
    const warm = S({ b: [0, 1, 1, 0, 1], af: [3, 3, 1, 3], eyes: 'half' }, wrapped);

    // --- the forest ---------------------------------------------------------------------------
    // too quiet: shoulders up, a hand out in front of you, ready for anything (whatever you're carrying hangs from the
    // other hand, as under the sun); slow, careful steps
    const wary = S({ b: [0, 1, 1, 0, 0], af: [3, 3, 6, 2], ab: carryArm, lf: [2, 0, 2, 0], lb: [-1, 0, -2, 0], eyes: 'open', w: carried });
    const wary2 = S({ b: [0, 2, 1, 0, 0], af: [3, 4, 6, 3] }, wary);
    const waryWalk = new Anim(true);
    for (let i = 0; i < 8; i++) {
      const legs = strideLegs(WALK, i, 0);
      const sway = Math.cos((i / 8) * TAU);
      waryWalk.key(S({ b: [0, legs.uy + 1, 2, 0, 0], lf: legs.lf, lb: legs.lb, af: [3, 3 + (i % 4 === 2 ? 1 : 0), 6, 2 + (i % 4 === 2 ? 1 : 0)], ab: [carryArm[0], carryArm[1], carryArm[2] - Math.round(sway), carryArm[3]] }, wary), 6);
    }
    // something on the head: knocked down by it, a hand up to where it landed
    const knocked = S({ b: [0, 3, 1, 1, 2], af: [2, 4, 4, 6], lf: [3, -1, 3, 0], lb: [0, 0, -2, 0], eyes: 'closed' }, wary);
    const rub = S({ b: [0, 1, 0, 0, 1], af: [4, -3, 1, -9], eyes: 'half' }, wary);
    // the arrows: a hand back behind you for them, a few of them held up to count... and oh well
    const crouchedIn = (uy, spec) => S(Object.assign({ b: [0, uy, 1, 0, 0], eyes: 'open', w: carried, ab: carryArm }, low(uy), spec));
    const back1 = crouchedIn(LOW, { af: [-2, 1, -5, -2], b: [0, LOW, -1, -1, 0], eyes: 'half' });
    const back2 = crouchedIn(LOW, { af: [-2, 2, -5, 0], b: [0, LOW, -1, -1, 0], eyes: 'half' });
    const counted = crouchedIn(LOW, { af: [3, 2, 6, 0], item: 'arrows' });
    const counted2 = crouchedIn(LOW + 1, { af: [3, 3, 6, 1], item: 'arrows' });
    const ohWell = crouchedIn(LOW - 1, { b: [0, LOW - 1, -1, 0, -1], af: [4, 2, 7, 0], ab: [-4, 2, -7, 1], eyes: 'closed', item: 'arrows' });

    // --- the cave -------------------------------------------------------------------------------
    // at the padlock on the cell (stood just short of it: it's about level with your face). onLock keeps your front
    // hand on it (dx, dy: a little off it) whichever way the rest of you goes. Whatever you're carrying stays in the
    // other hand.
    const LOCK = [8, -7]; // (the padlock, from your shoulder)
    const onLock = (spec, base, dx = 0, dy = 0) => {
      const bb = spec.b || base.b, hx = LOCK[0] + dx - bb[0] - bb[2], hy = LOCK[1] + dy - bb[1];
      return S(Object.assign({}, spec, { af: [Math.round(hx * 0.5), Math.round(hy * 0.5) + 2, hx, hy] }), base);
    };
    const grip = onLock({ b: [0, 0, 1, 0, -1], ab: carryArm, lf: [2, 0, 3, 0], lb: [-2, 0, -3, 0], eyes: 'open', w: carried }, stance);
    const tug = onLock({ b: [-1, 1, -2, -1, 0], lf: [3, 0, 4, 0], lb: [-3, 0, -5, 0], eyes: 'closed' }, grip, -1, 0);
    const tug2 = onLock({ b: [-1, 1, -2, -1, 1], lf: [3, 0, 4, 0], lb: [-3, 0, -5, 0], eyes: 'closed' }, grip, -1, 1);
    const cock = S({ b: [-1, 0, -1, -1, 0], af: [-1, 2, 1, -2], eyes: 'open' }, grip); // (the fist drawn back)
    const punch = onLock({ b: [1, 0, 2, 0, -1], eyes: 'closed' }, grip, 1, 0);
    const chamber = S({ b: [-1, 0, -1, 0, 0], af: [3, 1, 5, -2], lf: [5, -5, 3, -5], lb: [-1, 0, -2, 0], eyes: 'open' }, grip); // (the knee up)
    const kick = S({ b: [-2, 0, -3, 0, 0], af: [2, 1, 4, -3], lf: [6, -4, 10, -7], lb: [-1, 0, -2, 0], eyes: 'closed' }, grip);
    const shakeU = onLock({ b: [0, 0, 1, 0, -1], eyes: 'closed' }, grip, 0, -2);
    const shakeD = onLock({ b: [0, 1, 1, 0, 0], eyes: 'closed' }, grip, 0, 1);
    const coil = S({ b: [-2, 1, -1, 0, 1], af: [0, 3, 1, 6], lf: [1, 0, 1, 0], lb: [-3, 0, -5, 0], eyes: 'open' }, grip);
    const barge = S({ b: [3, 1, 3, 1, 1], af: [1, 3, 3, 5], lf: [4, -1, 5, 0], lb: [-2, 0, -5, 0], eyes: 'closed' }, grip); // (shoulder first)
    const bounced = S({ b: [0, 1, -1, -1, 0], af: [2, 2, 4, 2], eyes: 'half' }, grip);
    // ...and one last go: leant right back on it, everything you've got
    const heave = onLock({ b: [-1, 1, -2, -1, 1], lf: [4, -1, 6, 0], lb: [-3, 0, -6, 0], eyes: 'closed' }, grip, -2, 0);
    const heave2 = onLock({ b: [-1, 2, -2, -1, 1], lf: [4, -1, 6, 0], lb: [-3, 0, -6, 0], eyes: 'closed' }, grip, -2, 1);
    // ha: it gives - back you go with the padlock in your fist; a look at it; over your shoulder with it ('toss')
    const ripped = S({ b: [-3, 1, -4, -1, 0], af: [-1, 0, -4, -3], lf: [3, 0, 5, 0], lb: [-3, 0, -6, 0], eyes: 'wide', item: 'lockHeld' }, grip);
    const lookAt = S({ b: [-1, 1, -1, 0, 1], af: [3, 2, 6, 0], lf: [2, 0, 3, 0], lb: [-2, 0, -4, 0], eyes: 'open', item: 'lockHeld' }, grip);
    const tossBack = S({ b: [-1, 0, -1, -1, 0], af: [-1, -3, -4, -8], eyes: 'open', item: null }, lookAt);
    const after = S({ af: [0, 4, 1, 7], ab: carryArm, lf: [1, 0, 2, 0], lb: [-1, 0, -2, 0], eyes: 'open', item: null, w: carried }, stance);
    // the chest in the tent: down at it, the lid up ('lid'), a hand in ('take': the coat's in it), up with it folded;
    // held up open by the shoulders; swung round your back ('swing') and on ('on'), the hood pulled up ('hood')
    const atChest = S({ b: [1, 4, 2, 0, 1], af: [4, 3, 7, 6], ab: carryArm, lf: [5, -1, 5, 0], lb: [-1, 3, -5, 0], eyes: 'open', w: carried });
    const lidUp = S({ af: [5, -1, 9, -4] }, atChest);
    const reachIn = S({ b: [2, 5, 3, 1, 2], af: [5, 4, 9, 9] }, atChest);
    const takeOut = S({ b: [1, 4, 2, 0, 1], af: [3, 3, 6, 4], item: 'coatFolded' }, atChest);
    const coatUp = S({ b: [0, 1, 0, 0, 1], af: [1, 4, 3, 5], ab: carryArm, lf: [1, 0, 2, 0], lb: [-1, 0, -2, 0], eyes: 'wide', item: 'coatFolded', w: carried });
    const coatHeld = S({ b: [0, 1, 0, 0, 0], af: [3, -1, 5, -6], eyes: 'open', item: 'coatOpen' }, coatUp);
    const coatHeld2 = S({ b: [0, 2, 0, 0, 0], af: [3, 0, 5, -5] }, coatHeld);
    const coatSwung = S({ b: [-1, 0, -1, 0, -1], af: [1, -6, -1, -13], eyes: 'closed', item: 'coatSwing' }, coatUp);
    const coatOn = S({ b: [0, 1, 0, 0, 1], af: [3, 3, 1, 1], eyes: 'closed', item: null }, coatUp); // (it's on you now)
    const hoodUp = S({ b: [0, 0, 0, 0, -1], af: [4, -3, 2, -10], eyes: 'closed' }, coatOn);
    const hoodUp2 = S({ af: [4, -2, 3, -9] }, hoodUp);
    const snugCoat = S({ b: [0, 1, 1, 0, 1], af: [3, 3, 1, 3], eyes: 'half' }, coatOn);

    // --- the cell (vuka) ----------------------------------------------------------------------
    // talking to her, whatever you're carrying down in the other hand (not held up at her): stood easy; a hand out,
    // palm down (relax); a hand going as you tell it; the back of your head scratched; waved off; a hand on your hip
    // (why should you); your sword up to look at (it had better make you stronger); a hand over your face (geez)
    const easy = S({ b: [0, 0, 0, 0, 0], af: [1, 4, 2, 8], ab: carryArm, lf: [1, 0, 2, 0], lb: [-1, 0, -2, 0], eyes: 'open', w: carried });
    const easy2 = S({ b: [0, 1, 0, 0, 0], af: [1, 5, 2, 9] }, easy);
    const calm = S({ af: [3, 3, 7, 3] }, easy);
    const calm2 = S({ af: [3, 4, 7, 5] }, calm);
    const told = S({ af: [3, 2, 6, 0] }, calm), told2 = S({ af: [3, 4, 6, 4] }, calm), told3 = S({ af: [2, 4, 4, 7] }, calm);
    const scratch = S({ b: [0, 0, -1, 0, 1], af: [4, -5, -2, -9], eyes: 'closed' }, calm), scratch2 = S({ af: [4, -5, -1, -8] }, scratch);
    const waveA = S({ af: [3, 3, 6, 0], eyes: 'half' }, calm), waveB = S({ af: [3, 3, 7, 3] }, waveA);
    const onHip = S({ b: [0, 0, -1, 0, 0], af: [-3, 5, 0, 8], eyes: 'half' }, calm);
    const sword = S({ b: [0, 0, 0, 0, 1], af: [1, 4, 2, 8], ab: [2, 3, 5, 1], eyes: 'open', w: { a: -70, hand: 'b' } }, calm);
    const sword2 = S({ ab: [2, 3, 5, 0], w: { a: -75, hand: 'b' } }, sword);
    const palm = S({ b: [0, 1, 1, 0, 2], af: [4, -2, 5, -7], eyes: 'closed' }, calm);
    // the daggers: a hand round behind you for one, back over your shoulder with it, and thrown - twice, one for each chain
    // ('throw1', 'throw2': as each one leaves your hand)
    const forDagger = S({ b: [0, 0, 1, 0, 0], af: [-2, 4, -4, 7], eyes: 'open' }, calm);
    const cocked = S({ b: [-1, 0, -2, 0, 0], af: [-1, -2, -3, -5], lf: [2, 0, 3, 0], lb: [-2, 0, -3, 0], item: 'dagger' }, calm);
    const thrown = S({ b: [2, 0, 3, 0, 0], af: [4, 1, 9, 1], lf: [3, 0, 5, 0], lb: [-2, 0, -4, 0], item: null }, calm);
    // collared: hauled up onto your toes by it, leant in, your hands up; then the crash-out - right up in her face, your
    // arm flung out
    const collared = S({ b: [0, -1, 1, 0, 0], af: [2, 1, 4, -3], ab: [1, 1, 2, -2], lf: [2, 0, 3, -1], lb: [-1, 0, -2, -1], eyes: 'wide', w: carried });
    const blowUp = S({ b: [2, 1, 3, 1, 0], af: [4, 1, 9, -2], ab: [-3, 2, -6, 0], lf: [4, 0, 6, 0], lb: [-3, 0, -5, 0], eyes: 'wide', w: carried });
    const blowUp2 = S({ b: [2, 1, 4, 1, 1], af: [4, 2, 9, 1] }, blowUp);
    // round the back of the kingdom: an arm out after somebody; and a punch, wound up and thrown, at nothing at all
    const after1 = S({ b: [2, 0, 4, 1, 0], af: [4, 0, 9, -2], lf: [5, -1, 7, 0], lb: [-3, 0, -7, 0], eyes: 'wide' }, easy), after2 = S({ b: [2, 1, 4, 1, 0], af: [4, 0, 10, -3] }, after1);
    const windUp = S({ b: [-1, 1, -3, 0, 0], af: [-3, 2, -5, -1], lf: [2, 0, 3, 0], lb: [-3, 0, -5, 0], eyes: 'closed' }, easy), thrownPunch = S({ b: [3, 2, 6, 1, 0], af: [6, 1, 12, 0], lf: [6, -1, 8, 0], lb: [-3, 0, -8, 0], eyes: 'closed' }, easy);

    // --- the end of the frostlands: the black soul, out in the white ------------------------------
    // a snowball (what'll bring it down): a look down at the snow, down on one knee, a hand into it, a scoop of it, packed
    // into a ball in your hand, and up with it, held up to look at - whatever you're carrying down in the other hand
    const lookDown = S({ b: [0, 1, 1, 0, 2], af: [2, 4, 3, 7], ab: carryArm, lf: [1, 0, 2, 0], lb: [-1, 0, -2, 0], eyes: 'half', w: carried });
    const dig = S({ b: [1, 5, 3, 1, 2], af: [3, 5, 7, 12], lf: [5, -1, 5, 0], lb: [-1, 4, -5, 0] }, lookDown);
    const dig2 = S({ af: [3, 5, 5, 11] }, dig);
    const scooped = S({ af: [3, 4, 5, 9], item: 'snowball' }, dig2);
    const packA = S({ b: [1, 5, 1, 0, 1], af: [3, 3, 5, 3], eyes: 'open', item: 'snowball' }, dig);
    const packB = S({ af: [3, 3, 5, 2] }, packA);
    const ballUp = S({ b: [0, 1, 0, 0, 0], af: [3, 1, 6, -1], eyes: 'open', item: 'snowball' }, lookDown);
    const ballUp2 = S({ b: [0, 2, 0, 0, 0], af: [3, 2, 6, 0] }, ballUp);

    // --- the end of the forest, and the elven kingdom past it -----------------------------------------
    // its gate: looking up (and up) at it (the climb itself is from behind: above); sat up on the top of it, your
    // legs over the edge, then the hop down off it
    const lookUp = S({ b: [-1, 0, -2, -1, -2], af: [1, 4, 2, 8], ab: carryArm, lf: [1, 0, 2, 0], lb: [-1, 0, -2, 0], eyes: 'wide', w: carried });
    const lookUp2 = S({ b: [-1, 1, -2, -1, -2] }, lookUp);
    const perch = S({ b: [0, 5, 0, 0, 0], af: [2, 5, 5, 9], ab: [-2, 5, -4, 9], lf: [5, -1, 6, 4], lb: [4, 0, 4, 5], eyes: 'open', w: null });
    const perch2 = S({ b: [0, 5, 0, 0, 1], lf: [5, -1, 7, 3] }, perch);
    const hop = S({ b: [1, 3, 3, 0, 0], af: [3, 0, 6, -3], ab: [-2, 2, -4, 0], lf: [4, -3, 5, -2], lb: [-2, -1, -3, 0], eyes: 'open', w: null });
    // hiding: ducked right down behind something (a barrel, a cart, a stall), hugging your knees; breathing, a peek
    const hunker = S({ b: [1, 9, 3, 1, 2], af: [3, 3, 6, 5], ab: [2, 3, 4, 6], lf: [5, -3, 2, 0], lb: [4, -2, -1, 0], eyes: 'open', w: null });
    const hunker2 = S({ b: [1, 9, 3, 1, 3] }, hunker);
    const peek = S({ b: [1, 8, 2, 1, 1], eyes: 'half' }, hunker);
    // backing off from somebody (backOff: the careful walk, in reverse), your hands up between you and them (handsOut)
    const handsOut = S({ b: [-1, 0, -2, 0, 0], af: [4, 0, 7, -4], ab: [3, 1, 5, -2], lf: [2, 0, 3, 0], lb: [-1, 0, -3, 0], eyes: 'wide', w: null });
    const backOff = new Anim(true);
    for (let i = 7; i >= 0; i--) {
      const legs = strideLegs(WALK, i, 0);
      backOff.key(S({ b: [-1, legs.uy, -2, 0, 0], lf: legs.lf, lb: legs.lb, af: [4, i % 4 === 2 ? 1 : 0, 7, i % 4 === 2 ? -3 : -4] }, handsOut), 5);
    }
    // two guards coming at you, flat out: a scream, both arms flung up, right back on your heels. Then the pair of them on
    // top of you (dogpile): flat on your back, the wind knocked out of you, your legs kicked up by it
    const yelp = S({ b: [-1, -1, -3, -1, -1], af: [3, -2, 6, -7], ab: [-1, -2, -1, -8], lf: [2, -1, 4, 0], lb: [-2, 0, -3, 0], eyes: 'wide', w: null });
    const yelp2 = S({ b: [-1, 0, -3, -1, -1], af: [3, -3, 5, -9], ab: [-2, -2, -4, -7] }, yelp);
    const splat = onFloor(S({ af: [-2, -7, -3, -16], ab: [0, 4, 1, 8], eyes: 'closed', tilt: 90, w: null }));
    const winded = S({ af: [3, -5, 7, -12], ab: [2, -3, 5, -7], eyes: 'wide', lf: [splat.lf[0] + 3, splat.lf[1] - 2, splat.lf[2] + 5, splat.lf[3] - 4], lb: [splat.lb[0] + 2, splat.lb[1] - 2, splat.lb[2] + 3, splat.lb[3] - 5] }, splat);
    // the big one, on your back at a run (the training grounds): hit from behind, off your feet, your arms out in front of
    // you; flat on your front in the sand under him, kicking (pinned); your wrists pulled round behind you (wrists). And
    // stood up again, your hands cuffed behind your back, your head down (cuffed) - and off you go, pushed (cuffedWalk)
    const struck = S({ b: [2, -1, 2, 1, -1], af: [4, -3, 8, -7], ab: [3, -3, 6, -8], lf: [1, 0, -2, -1], lb: [-3, 0, -6, -3], eyes: 'wide', tilt: -36, w: null });
    const thrown2 = S({ b: [0, 0, 0, 0, -1], af: [3, -5, 5, -12], ab: [1, -5, 2, -12], lf: [1, 0, -2, 0], lb: [-1, 1, -5, -3], tilt: -76 }, struck);
    const onFront = S({ b: [0, 0, 0, 0, 0], af: [3, -5, 4, -12], ab: [2, -4, 6, -9], lf: [1, 0, 0, 1], lb: [-1, 1, -6, -3], eyes: 'closed', tilt: -90, w: null });
    const onFront2 = S({ b: [0, 0, 0, -1, 0], af: [3, -4, 6, -9], lf: [1, 1, -6, -3], lb: [-1, 0, -1, 1] }, onFront);
    const armsBack = S({ b: [0, 0, 0, -1, 0], af: [-3, 3, -4, 8], ab: [-4, 3, -5, 7], lf: [1, 0, -4, -2], lb: [-1, 1, -1, 1], eyes: 'closed' }, onFront);
    const armsBack2 = S({ af: [-3, 4, -5, 8], lf: [1, 0, 0, 1], lb: [-1, 1, -6, -3] }, armsBack);
    const cuffed = S({ b: [0, 1, 1, 1, 2], af: [-3, 3, -4, 7], ab: [-3, 4, -5, 7], lf: [1, 0, 2, 0], lb: [-1, 0, -2, 0], eyes: 'half', item: 'cuffs', w: null });
    const cuffedWalk = new Anim(true);
    for (let i = 0; i < 8; i++) {
      const legs = strideLegs(WALK, i, 0);
      cuffedWalk.key(S({ b: [1, legs.uy + 1, 3, 1, i % 4 === 1 ? 3 : 2], lf: legs.lf, lb: legs.lb }, cuffed), 5);
    }
    // --- the forest's black fog, and the black soul in it (js/game/play/forest-soul.js): you, and ellia ---------
    // back round to her, and at her; hold of her (kid: she's in your arms, and drawn as one with you), curled over her;
    // off the ground with her, flat out; rolled up round her, over and over; and up on a knee, still holding on
    const TUCK = { anim: 'tucked', i: 0, x: 11, y: -2 };
    const atHer = S({ b: [2, 2, 5, 1, 0], af: [5, 1, 10, 2], ab: [4, 2, 9, 5], lf: [5, -1, 7, 0], lb: [-2, 0, -6, 0], eyes: 'wide', w: null }, stance);
    const gotHer = S({ b: [0, 2, 2, 0, 0], af: [4, 7, 9, 10], ab: [5, 5, 11, 8], lf: [4, -1, 5, 0], lb: [-2, 0, -5, 0], kid: TUCK }, atHer);
    const withHer = S({ b: [0, 4, 3, 0, 0], af: [4, 6, 9, 9], ab: [5, 5, 11, 7], lf: [5, -2, 6, 0], lb: [-2, 0, -6, 0], kid: Object.assign({}, TUCK, { anim: 'tuckedScream', y: -4 }) }, gotHer);
    const flyHer = S({ b: [0, 0, 1, 1, 0], af: [4, 5, 9, 7], ab: [5, 2, 11, 3], lf: [1, 0, 0, 0], lb: [-1, 1, -3, 1], tilt: -80, kid: { anim: 'tuckedScream', i: 1, x: 9, y: -4 } }, gotHer);
    const ballHer = S({ b: [-1, 7, 4, 1, 3], af: [4, 4, 8, 6], ab: [5, 2, 10, 2], lf: [6, -3, 5, 0], lb: [4, -2, 1, 0], eyes: 'closed', tilt: 0, kid: { anim: 'tucked', i: 1, x: 9, y: -7 } }, gotHer);
    const kneeHer = S({ b: [0, 4, 1, 0, -1], af: [4, 7, 9, 9], ab: [5, 4, 11, 7], lf: [5, -1, 5, 0], lb: [-2, 4, -6, 0], eyes: 'wide', kid: { anim: 'tucked', i: 0, x: 10, y: -4 } }, gotHer);
    // behind you, and that's where she's staying: your near arm back across her, the other one ready; and when it roars, all
    // the more of you between it and her - low, leant into it, that arm right round her, the other up in front of your face
    const back = (i, y) => ({ anim: 'clingBack', i, x: -11, y, on: true }), sob = (i, y) => ({ anim: 'coverEars', i, x: -13, y, on: true });
    const behindMe = S({ b: [0, 1, 1, 0, 0], af: [-4, 4, -9, 6], ab: [4, 3, 8, 1], lf: [3, -1, 5, 0], lb: [-2, 0, -4, 0], eyes: 'open', w: null, kid: back(0, -1) }, stance);
    const shelter = S({ b: [1, 3, 4, 0, 1], af: [-6, 5, -12, 8], ab: [7, 1, 8, -5], lf: [6, -2, 8, 0], lb: [-3, 0, -7, 0], eyes: 'half', w: null, kid: sob(0, -3) }, stance);
    const shelter2 = S({ b: [0, 3, 4, 0, 1], ab: [7, 2, 8, -4], eyes: 'closed', kid: sob(1, -3) }, shelter);
    // ...up off that knee, and round behind you with her
    const upHer = S({ b: [0, 2, 2, 0, 0], lf: [4, -1, 5, 0], lb: [-2, 0, -5, 0], kid: Object.assign({}, TUCK, { x: 8, y: -3 }) }, kneeHer);
    const roundHer = S({ b: [0, 1, 1, 0, 0], af: [0, 6, -2, 10], kid: { anim: 'clingBack', i: 0, x: -4, y: -1, on: true } }, behindMe);
    // --- dying (js/game/play/death.js: it does the flying; these are only what you look like doing it) ---------
    // hit from the front: caught by it, then off your feet, back first, everything you've got trailing after you; onto
    // your back, arms and legs thrown up by it; and down, a hand on your belly and a knee still up - which goes, and your
    // head rolls over (toward us: the rig's turn, as in idle)
    const blowB = S({ b: [-2, 0, -3, -2, -1], af: [3, 1, 7, -3], ab: [2, 2, 6, 1], lf: [3, -1, 5, -1], lb: [0, 0, 1, 0], eyes: 'wide', tilt: 12, w: null }, stance);
    const flyB1 = S({ b: [-1, 0, -3, -2, 0], af: [4, -1, 9, -3], ab: [3, 0, 8, 0], lf: [4, -2, 8, -3], lb: [2, -1, 5, -1], tilt: 34 }, blowB);
    const flyB2 = S({ b: [0, 0, -2, -2, 0], af: [4, -3, 8, -8], ab: [3, -2, 8, -4], lf: [5, -3, 9, -4], lb: [3, -1, 7, -1], eyes: 'shut', tilt: 60 }, flyB1);
    const flyB3 = S({ b: [0, 0, -1, -2, 0], af: [4, -4, 7, -11], ab: [3, -3, 8, -7], lf: [5, -4, 8, -6], lb: [4, -2, 7, -3], tilt: 82 }, flyB2);
    const flyB4 = S({ af: [3, -5, 5, -12], ab: [3, -4, 6, -9], lf: [4, -4, 9, -5], lb: [3, -2, 8, -2], tilt: 96 }, flyB3); // (a long way down)
    const rolled = (spec) => Object.assign(S({}, spec), { turn: 1 });
    const downB = onFloor(S({ b: [0, 0, 0, 0, 0], af: [3, 3, 4, 7], ab: [-1, -5, -2, -10], eyes: 'shut', tilt: 90, w: null }));
    const kneeUp = S({ af: [3, 3, 5, 7], lf: [downB.lf[0] + 6, downB.lf[1] - 1, downB.lf[2] - 1, downB.lf[3] - 4] }, downB);
    const kneeGoing = S({ lf: [downB.lf[0] + 3, downB.lf[1], downB.lf[2], downB.lf[3] - 1] }, downB);
    const armGone = S({ af: [1, 4, 0, 8] }, downB); // (and the hand slides off onto the floor)
    const slamB = S({ b: [0, 9, 0, 1, 0], af: [4, -4, 9, -9], ab: [3, 2, 8, 3], lf: [downB.lf[0] + 5, downB.lf[1] - 2, downB.lf[2] + 8, downB.lf[3] - 4], lb: [downB.lb[0] + 3, downB.lb[1] - 1, downB.lb[2] + 6, downB.lb[3] - 3] }, downB);
    const flopB = S({ af: [4, 1, 8, 3], ab: [2, -4, 3, -10], lf: [downB.lf[0] + 5, downB.lf[1], downB.lf[2] + 2, downB.lf[3] - 3], lb: [downB.lb[0] + 1, downB.lb[1], downB.lb[2] + 2, downB.lb[3] - 1] }, downB);
    // ...from behind: the same, the other way over, onto your face; an arm out ahead of you, your feet the last to land
    const blowF = S({ b: [2, -1, 1, -2, 0], af: [-2, 2, -6, 0], ab: [-3, 2, -7, 2], lf: [1, 0, -1, 0], lb: [-2, 0, -5, -1], eyes: 'wide', tilt: -10, w: null }, stance);
    const flyF1 = S({ b: [1, 0, 1, -1, 0], af: [-3, 1, -8, -2], ab: [-3, 2, -8, 1], lf: [0, 0, -3, -1], lb: [-2, 0, -6, -2], tilt: -36 }, blowF);
    const flyF2 = S({ b: [0, 0, 1, 0, 0], af: [-3, 1, -8, 0], ab: [-3, 1, -8, -1], lf: [-1, 0, -5, -2], lb: [-3, 0, -7, -3], eyes: 'shut', tilt: -62 }, flyF1);
    const flyF3 = S({ af: [-3, 2, -7, 1], ab: [-2, -1, -7, -3], lf: [-1, 0, -5, -3], lb: [-3, -1, -7, -5], tilt: -84 }, flyF2);
    const downF = S({ b: [0, 0, 0, 0, 0], af: [2, 4, 3, 8], ab: [3, -4, 4, -9], lf: [1, 0, 1, 1], lb: [-1, 1, 0, 0], eyes: 'shut', tilt: -90, w: null });
    const slamF = S({ af: [-2, 2, -7, 3], ab: [2, -3, 0, -8], lf: [0, 0, -5, -4], lb: [-1, 0, -7, -6] }, downF);
    const flopF = S({ af: [0, 4, -2, 7], lf: [1, 0, -3, -1], lb: [-1, 1, -5, -3] }, downF);
    // ...or nothing's hit you, and you've just had it: a hand to your chest, a sway either way; your knees go; sat there
    // on them, head up, then down; and over, onto your face
    const ill = S({ b: [1, 1, 2, 1, 1], af: [3, 3, 1, 2], ab: [-1, 4, -2, 8], lf: [2, 0, 3, 0], lb: [-1, 0, -2, 0], eyes: 'half', w: null }, stance);
    const ill2 = S({ b: [-1, 1, -1, -1, 0], af: [2, 3, 0, 3], ab: [-2, 4, -4, 7], lf: [2, 0, 2, 0], lb: [-2, 0, -4, 0], eyes: 'shut' }, ill);
    const onKnees = S({ b: [0, 5, 0, 0, 0], af: [1, 4, 2, 8], ab: [-1, 4, -1, 8], lf: [3, 4, -2, 0], lb: [1, 4, -4, 0], eyes: 'half', w: null });
    const kneesUp = S({ b: [-1, 5, -2, -1, 0], af: [0, 4, 0, 8], ab: [-2, 4, -3, 8], eyes: 'half' }, onKnees);
    const kneesOver = S({ b: [1, 6, 2, 2, 2], af: [1, 4, 1, 8], ab: [0, 4, 0, 8], eyes: 'shut' }, onKnees);
    // ...or you've run out of air: limp in the water, your arms floating up over you, going round a little
    const limp = S({ b: [0, 0, -2, -2, 0], af: [2, -3, 5, -8], ab: [0, -3, 2, -9], lf: [2, 0, 4, 1], lb: [0, 1, -2, 2], eyes: 'shut', tilt: 52, w: null });
    const limp2 = S({ af: [2, -2, 6, -7], ab: [0, -4, 1, -10], lf: [2, 0, 3, 2], lb: [0, 1, -1, 3], tilt: 60 }, limp);
    // and coming back from it: bolt upright, eyes wide, a gulp of air - and up
    const gulp = onFloor(S({ b: [0, 0, -1, 0, -1], af: [-3, 3, -5, 5], ab: [-4, 3, -7, 5], eyes: 'wide', tilt: 16, w: null }));
    const gulp2 = onFloor(S({ b: [0, 0, 0, 0, 0], af: [-3, 3, -5, 6], ab: [-4, 3, -7, 6], eyes: 'wide', tilt: 10, w: null }));
    // your ghost, up out of you while you decide (js/art/death-art.js: only ever seen down to the hips, there's no legs on
    // it): hands hung out in front, the way they do; a look down at you; both fists up; waving goodbye
    const spook = S({ b: [0, 0, 0, 0, 0], af: [3, 2, 7, 3], ab: [2, 3, 5, 5], eyes: 'open', w: null });
    const spookLook = S({ b: [0, 1, 1, 1, 2], af: [1, 4, 3, 7], ab: [0, 4, 1, 8], eyes: 'half', w: null });
    const spookUp = S({ b: [0, -1, -1, 0, -1], af: [4, 0, 6, -6], ab: [-3, 0, -6, -5], eyes: 'wide', w: null });
    const spookWave = S({ b: [0, 0, 0, 0, 0], af: [4, 0, 5, -6], ab: [-1, 4, -2, 7], eyes: 'open', w: null });
    return Object.assign(sneaking(stance), {
      hurt: new Anim().key(hurt, 6).key(hurt2, 10),
      lie: new Anim(true).key(lie, 60),
      lieAwake: new Anim().key(lieAwake, 30).key(S({ eyes: 'closed' }, lieAwake), 6).key(lieAwake, 20).key(S({ eyes: 'closed' }, lieAwake), 5).key(S({ eyes: 'open' }, lieAwake), 20),
      // slowly: a breath in, onto the elbows, onto the hands, up
      sitUp: new Anim().key(lieAwake, 3)
        .to(curl, 4, 4, easeOut, onFloor).key(curl, 6)
        .to(elbows, 4, 5, easeInOut, onFloor).key(elbows, 12)
        .to(propped, 5, 5, easeInOut, onFloor).key(propped, 16)
        .to(sit, 4, 5, easeOut, onFloor).mark('sat')
        .key(sit, 10).to(sitDazed, 3, 4).key(sitDazed, 40),
      // after a knockout: the same, quicker
      rise: new Anim().key(lie, 4).to(elbows, 3, 4, easeOut, onFloor).to(propped, 3, 4, easeInOut, onFloor).to(sit, 3, 4, easeOut, onFloor).key(sitDazed, 8),
      standUp: new Anim().key(sitDazed, 4).to(kneel, 6, 5, easeInOut).key(kneel, 22).to(crouch, 5, 5, easeInOut).key(crouch, 10).to(dazed, 5, 6, easeInOut).key(dazed, 20),
      look: new Anim(true).key(lookAround, 60),
      walk: walkCycle(stance),
      reach: new Anim().key(dazed, 2).to(reach, 4, 4, easeOut).key(reach, 14).to(crouch, 3, 4).to(stance, 4, 4, easeOut).key(stance, 6),
      // timber: straight over backwards (the legs only fold once you're down)
      ko: new Anim().key(hurt, 6).key(S({ w: null, tilt: 25 }, hurt), 3).key(S({ w: null, tilt: 60, b: [-1, 0, -1, -1, 0] }, hurt), 3).key(lie, 90),
      // crawling: a hand and the opposite knee go forward together
      crawl: new Anim(true).key(crawlA, 7).key(mix(crawlA, crawlB, 0.5), 5).key(crawlB, 7).key(mix(crawlB, crawlA, 0.5), 5),
      crawlIdle: new Anim(true).key(crawlA, 60),
      // down into a crouch and onto your hands (into a vent)
      crawlIn: new Anim().key(crouch, 6).key(S({ b: [1, 6, 4, 1, 2], af: [3, 4, 6, 9], ab: [1, 4, 4, 10], lf: [5, -1, 5, 0], lb: [0, 2, -4, 0], w: null }), 6).key(S({ tilt: -45 }, mix(crouch, crawlA, 0.5)), 5).key(crawlA, 8),
      flail: new Anim(true).key(flail, 5).key(flail2, 5),
      updraft: new Anim(true).key(draft(draftA, -12), 6).key(draft(draftB, -5), 6).key(draft(draftA, 4), 6).key(draft(draftB, 12), 6).key(draft(draftA, 5), 6).key(draft(draftB, -4), 6),
      // the desert. Flat out in the sand; a go at getting up that doesn't come off ('give': the arms go,
      // 'down': back in the sand); the sun in your eyes and a hand up against it; the slow walk under it
      sprawl: new Anim(true).key(flat, 60),
      struggle: new Anim().key(flat, 10).key(S({ eyes: 'half' }, flat), 14)
        .to(curl, 4, 4, easeOut, onFloor).key(curl, 5)
        .to(strain, 4, 5, easeInOut, onFloor)
        .key(strain2, 4).key(strain, 4).key(strain2, 4).key(strain, 4).key(strain2, 3).key(strain, 3).key(strain2, 3)
        .mark('give').to(slump, 2, 3, (x) => x * x, onFloor).to(flat, 2, 2, (x) => x * x, onFloor).mark('down')
        .key(S({ b: [0, 0, 0, 1, 0] }, flat), 4).key(flat, 40),
      shadeUp: new Anim().key(stance, 4).key(squint, 12).to(shade, 4, 4, easeOut).key(shade, 6),
      shade: breathe(shade, shade2, 14, 9),
      shadeWalk: trudge,
      wipeBrow: new Anim().key(shade, 4).to(wipe, 3, 4, easeOut).key(wipe, 8).key(S({ af: [5, -2, 3, -9] }, wipe), 6).key(wipe, 6).to(shade, 3, 4, easeInOut).key(shade, 4),
      // the mask: out of the back pocket ('out': it's in your hand), a look at it, onto your face
      // ('on'), the strap pulled tight ('strap'), and you can see again
      maskOut: new Anim().key(shade, 4).to(pocket, 4, 4, easeInOut).key(pocket2, 6).key(pocket, 6).key(pocket2, 6).mark('out').key(drawn, 8).to(held, 4, 4, easeOut).key(held, 6),
      maskHold: breathe(held, held2, 14, 9),
      brace: breathe(brace, brace2, 10, 6),
      braceWalk,
      keyHold: breathe(keyUp, keyUp2, 14, 9),
      // pressing a button in front of you
      press: new Anim().key(stance, 3).key(S({ b: [1, 0, 1, 0, 0], af: [4, 1, 8, 1], eyes: 'open' }, stance), 6).key(S({ b: [1, 0, 2, 0, 0], af: [5, 1, 9, 2] }, stance), 10).to(stance, 3, 4, easeOut).key(stance, 20),
      startle: new Anim().key(jolt, 4).key(S({ b: [-1, -2, -2, -1, -1] }, jolt), 4).key(jolt, 10).to(stance, 4, 4, easeOut).key(stance, 30),
      // something fired straight at you, and you dodge it: down into a crouch, then a flat dive forward under it
      // (arms out ahead, legs trailing: the script lifts you off the floor through it), a roll out of it, and up
      // onto one knee, facing it. Marks: dive (in the air), roll, kneel
      dodge: (() => {
        const ready = S({ b: [0, 5, 2, 0, 1], af: [3, 3, 7, 5], ab: [-1, 3, -2, 7], lf: [5, -2, 6, 0], lb: [-2, 0, -6, 0], eyes: 'wide', w: null }, stance);
        const fly = S({ b: [0, 0, 0, 0, 0], af: [2, -6, 3, -13], ab: [1, -6, 2, -12], lf: [1, 0, 1, 0], lb: [-1, 1, -2, 1], eyes: 'wide', tilt: -82, w: null }, stance);
        const ball = S({ b: [0, 8, 3, 1, 4], af: [3, 3, 5, 6], ab: [2, 3, 4, 6], lf: [4, -2, 2, -1], lb: [3, -1, 0, -1], eyes: 'closed', w: null }, stance);
        const knee = S({ eyes: 'wide', af: [3, 3, 6, 3], w: null }, kneel);
        return new Anim().key(ready, 5).key(S({ tilt: -45 }, mix(ready, fly, 0.5)), 2).mark('dive').key(fly, 9)
          .mark('roll').key(S({ rot: 1 }, ball), 3).key(S({ rot: 2 }, ball), 3).key(S({ rot: 3 }, ball), 3).key(ball, 6)
          .mark('kneel').key(knee, 16).to(stance, 3, 4, easeOut).key(stance, 20);
      })(),
      clawsHold: breathe(clawsUp, S({ b: [0, 2, 0, 0, 0], af: [4, 2, 6, -3] }, clawsUp), 14, 9),
      // (the desert's wall, with the claws: from behind, hand over hand up its face)
      clawsReady: new Anim().key(stoodBack, 3).to(clawsReady, 3, 3, easeOut).key(clawsReady, 60),
      climb: new Anim(true).key(clawA, 9).key(mix(clawA, clawB, 0.5), 4).mark('grip').key(clawB, 9).key(mix(clawB, clawA, 0.5), 4),
      swim: new Anim(true).key(swimA, 6).key(mix(swimA, swimB, 0.5), 4).key(swimB, 6).key(mix(swimB, swimA, 0.5), 4),
      tread: new Anim(true).key(treadA, 10).key(mix(treadA, treadB, 0.5), 6).key(treadB, 10).key(mix(treadB, treadA, 0.5), 6),
      maskOn: new Anim().key(held, 4).to(lift, 4, 4, easeInOut).key(lift, 4).mark('on').key(fit, 5).key(press, 8).key(fit, 5)
        .to(strap, 3, 4, easeInOut).mark('strap').key(strap2, 5).key(strap, 5).key(strap2, 5).key(strap, 6)
        .to(stance, 5, 4, easeOut).key(stance, 8),
      // the frostlands. The cold getting in (a flinch, then an arm round yourself), shaking with it, the slow walk
      // in it; going through your pockets; the blanket out of one ('out'), held up, and round you ('on': swung over
      // your head and down; 'snug': pulled tight), and stood in it, warm (snug)
      coldUp: new Anim().key(stance, 4).key(flinch, 10).to(hug, 4, 4, easeOut).key(hug, 6),
      shiver: new Anim(true).key(hug, 4).key(hugR, 3).key(hug, 3).key(hugL, 3).key(hug, 14).key(hugTight, 10).key(hugR, 3).key(hugTight, 3).key(hugL, 3).key(hug, 12),
      shiverWalk,
      rummage: new Anim(true).key(pat, 6).key(pat2, 6).key(pat, 6).key(pat2, 6).to(patFront, 3, 3, easeInOut).key(patFront, 8).key(S({ af: [2, 4, 4, 8] }, patFront), 6).to(pat, 3, 3, easeInOut),
      blanketOut: new Anim().key(hug, 4).to(pat, 3, 4, easeInOut).key(pat2, 6).key(pat, 6).key(pat2, 8).mark('out').key(folded, 10).to(holdUp, 4, 4, easeOut).key(holdUp, 6),
      blanketHold: breathe(holdUp, holdUp2, 14, 9),
      blanketWrap: new Anim().key(holdUp, 4).key(shake, 5).key(shake2, 4).key(shake, 4).key(shake2, 4).key(shake, 6)
        .key(mix(shake, swing, 0.5), 3).key(swing, 6).mark('on')
        .key(wrapped, 10).key(snugR, 4).key(snugL, 4).key(snugR, 4).key(wrapped, 8).mark('snug')
        .to(warm, 4, 5, easeOut).key(warm, 20).to(stance, 5, 4, easeOut).key(stance, 8),
      snug: breathe(warm, S({ b: [0, 2, 1, 0, 1] }, warm), 14, 9),
      // the forest. Wary, and walking that way; an acorn on the head ('rub': a hand up to it); the arrows out from behind
      // you ('out': they're in your hand), counted, and put back with a shrug ('away'). (Crouched: see sneaking)
      wary: breathe(wary, wary2, 16, 9),
      waryWalk,
      bonk: new Anim().key(wary, 2).key(knocked, 10).to(rub, 3, 4, easeOut).mark('rub').key(rub, 6).key(S({ af: [4, -2, 1, -8] }, rub), 5).key(rub, 5).key(S({ af: [4, -2, 1, -8] }, rub), 5).key(rub, 10),
      arrowsOut: new Anim().key(crouchedIn(LOW, {}), 4).to(back1, 3, 4, easeInOut).key(back2, 5).key(back1, 5).key(back2, 5).mark('out').key(S({ item: 'arrows' }, back1), 4).to(counted, 4, 4, easeOut).key(counted, 6),
      arrowsHold: breathe(counted, counted2, 14, 9),
      arrowsAway: new Anim().key(counted, 4).to(ohWell, 3, 4, easeOut).key(ohWell, 26).to(S({ item: 'arrows' }, back1), 3, 4, easeInOut).mark('away').key(back2, 8).to(crouchedIn(LOW, {}), 3, 4, easeOut).key(crouchedIn(LOW, {}), 4),
      // the cave. At the padlock: tugging at it (over and over, if you stop mashing), a punch, a kick at the door, a shake,
      // your shoulder into it; the heave (one each strain in the line) and the rip ('toss': it goes over your shoulder)
      lockTug: new Anim(true).key(grip, 4).to(tug, 2, 3, easeOut).key(tug2, 5).key(tug, 4).to(grip, 2, 4, easeInOut).key(grip, 3),
      lockPunch: new Anim().key(grip, 2).to(cock, 2, 2, easeOut).key(cock, 3).key(punch, 6).key(S({ b: [1, 1, 2, 0, 0] }, punch), 4).to(grip, 2, 4, easeInOut).key(grip, 4),
      lockKick: new Anim().key(grip, 2).to(chamber, 2, 3, easeOut).key(chamber, 2).key(kick, 7).to(chamber, 2, 3).to(grip, 2, 4, easeInOut).key(grip, 4),
      lockShake: new Anim().key(shakeU, 3).key(shakeD, 3).key(shakeU, 3).key(shakeD, 3).key(shakeU, 3).key(shakeD, 3).to(grip, 2, 3).key(grip, 3),
      lockShoulder: new Anim().key(grip, 2).to(coil, 2, 3, easeOut).key(coil, 3).key(barge, 6).key(bounced, 6).to(grip, 3, 4, easeInOut).key(grip, 4),
      heave: new Anim().key(grip, 2).to(heave, 3, 3, easeOut).key(heave2, 3).key(heave, 3).key(heave2, 3).key(heave, 3).key(heave2, 4).key(heave, 4).key(heave2, 5).key(heave, 60),
      rip: new Anim().key(ripped, 8).to(lookAt, 4, 4, easeOut).key(lookAt, 6).mark('toss').key(tossBack, 6).to(after, 4, 4, easeOut).key(after, 20),
      chestOpen: new Anim().key(S({ item: null, eyes: 'open' }, coatUp), 2).to(atChest, 4, 4, easeOut).key(atChest, 6).to(lidUp, 3, 4, easeOut).mark('lid').key(lidUp, 10)
        .to(reachIn, 3, 4, easeInOut).key(reachIn, 14).mark('take').key(takeOut, 8).to(coatUp, 4, 5, easeOut).key(coatUp, 10),
      coatHold: breathe(coatHeld, coatHeld2, 14, 9),
      coatOn: new Anim().key(coatHeld, 6).to(coatSwung, 3, 4, easeInOut).mark('swing').key(coatSwung, 8).mark('on')
        .key(coatOn, 10).to(hoodUp, 3, 4, easeOut).mark('hood').key(hoodUp2, 5).key(hoodUp, 5).key(hoodUp2, 5)
        .to(snugCoat, 4, 5, easeOut).key(snugCoat, 20).to(stance, 5, 4, easeOut).key(stance, 8),
      // the cell. Talking to vuka: stood easy (your weapon down), relax (a hand out, palm down), telling her (a hand going),
      // scratching your head, waving it off, a hand on your hip, your sword up for a look, a hand over your face, a jump;
      // the two daggers at her chains; hauled up by your collar (and just looking at her); and the crash-out
      easy: breathe(easy, easy2, 16, 9),
      relax: new Anim().key(easy, 2).to(calm, 3, 4, easeOut).key(calm, 10).to(calm2, 3, 5, easeInOut).key(calm2, 8).to(calm, 3, 5, easeInOut).key(calm, 60),
      tell: new Anim(true).key(told, 18).to(told2, 3, 4, easeInOut).key(told2, 14).to(told3, 3, 4, easeInOut).key(told3, 18).to(told, 3, 4, easeInOut),
      scratch: new Anim(true).key(scratch, 6).key(scratch2, 6),
      waveOff: new Anim().key(easy, 2).to(waveA, 3, 3, easeOut).key(waveB, 5).key(waveA, 5).key(waveB, 5).key(waveA, 5).to(easy, 4, 4, easeInOut).key(easy, 60),
      hip: new Anim(true).key(onHip, 30).key(S({ b: [0, 1, -1, 0, 0] }, onHip), 18),
      swordLook: new Anim().key(easy, 2).to(sword, 4, 5, easeOut).key(sword, 24).key(sword2, 30).key(sword, 60),
      facepalm: new Anim().key(easy, 2).to(palm, 3, 4, easeOut).key(palm, 30).key(S({ b: [0, 1, 1, 0, 3] }, palm), 60),
      daggerThrow: new Anim().key(easy, 3).to(forDagger, 3, 3, easeInOut).key(forDagger, 5).to(cocked, 3, 3, easeOut).key(cocked, 5)
        .mark('throw1').key(thrown, 14).to(forDagger, 3, 3, easeInOut).key(forDagger, 8).to(cocked, 3, 3, easeOut).key(cocked, 7)
        .mark('throw2').key(thrown, 16).to(easy, 4, 4, easeOut).key(easy, 20),
      // (a jump at something you didn't see coming: the startle, but back to stood easy after it)
      startled: new Anim().key(jolt, 4).key(S({ b: [-1, -2, -2, -1, -1] }, jolt), 4).key(jolt, 10).to(easy, 4, 4, easeOut).key(easy, 30),
      // (the backwoods: "hey, wait, hold on!", and what you'd do to something right now)
      holdOn: new Anim().key(mix(easy, after1, 0.5), 3).key(after1, 9).key(after2, 9).key(after1, 9).key(after2, 9).key(after1, 60),
      airPunch: new Anim().key(windUp, 5).mark('hit').key(thrownPunch, 14).to(blowUp, 3, 4, easeInOut).key(blowUp, 60),
      // the black soul in the fog: round to ellia ('got': she's in your arms); the dive, the two of you (marks as in dodge);
      // stood with an arm across her; and between her and its roar
      grabHer: new Anim().key(mix(jolt, atHer, 0.5), 3).key(atHer, 6).mark('got').key(gotHer, 5).key(withHer, 60),
      dodgeHer: new Anim().key(withHer, 5).key(S({ tilt: -42 }, mix(withHer, flyHer, 0.5)), 2).mark('dive').key(flyHer, 9)
        .mark('roll').key(S({ rot: 1 }, ballHer), 3).key(S({ rot: 2 }, ballHer), 3).key(S({ rot: 3 }, ballHer), 3).key(ballHer, 6)
        .mark('kneel').key(kneeHer, 60),
      kneelHer: breathe(kneeHer, S({ b: [0, 5, 1, 0, -1], kid: { anim: 'tucked', i: 0, x: 10, y: -5 } }, kneeHer), 10, 5),
      putBehind: new Anim().key(kneeHer, 3).key(upHer, 6).key(roundHer, 5).key(behindMe, 60),
      behindMe: new Anim(true).key(behindMe, 24).key(S({ b: [0, 2, 1, 0, 0], ab: [4, 4, 8, 2], kid: back(1, -2) }, behindMe), 14),
      shelter: new Anim(true).key(shelter, 4).key(shelter2, 4).key(S({ kid: sob(2, -3) }, shelter), 4).key(S({ kid: sob(3, -3) }, shelter2), 4),
      collared: new Anim(true).key(collared, 30).key(S({ b: [0, -1, 1, 0, 1] }, collared), 14),
      collaredFlat: new Anim(true).key(S({ eyes: 'half' }, collared), 60), // (the pause before it: just looking at her)
      crashOut: new Anim(true).key(blowUp, 26).key(blowUp2, 18).key(blowUp, 22).key(S({ af: [4, 0, 8, -4] }, blowUp2), 18),
      // the end of the frostlands: a snowball - a look down, a hand into the snow ('grab': there's a ball of it in your hand),
      // packed, and up with it ('up': stood, holding it up); and stood holding it
      scoop: new Anim().key(lookDown, 8).to(dig, 4, 4, easeOut).key(dig, 8).key(dig2, 8).key(dig, 6).key(dig2, 8).mark('grab').key(scooped, 8)
        .to(packA, 3, 4, easeInOut).key(packB, 6).key(packA, 6).key(packB, 6).key(packA, 8)
        .to(ballUp, 5, 5, easeInOut).mark('up').key(ballUp, 12),
      ballHold: breathe(ballUp, ballUp2, 14, 9),
      // stood with your back to us (backIdle), crouched so (backSneak), a hand out to a door (backPush)
      backIdle: breathe(stoodBack, S({ b: [0, 1, 0, 0, 0] }, stoodBack), 16, 9),
      backSneak: breathe(crouchBack, S({ b: [0, 3, 0, 0, 0] }, crouchBack), 16, 8),
      backPush: new Anim().key(crouchBack, 2).to(pushBack, 3, 3, easeOut).key(pushBack, 60),
      // the forest's end and the elven kingdom: looking up at its gate; climbing it, from behind (holding on: gateA,
      // gateB; pulling up to the other hold: pullA, pullB; a jump up to one further off: gateJump); slipping; sat on
      // the top; the hop off it; ducked down out of sight (hide: and a peek over); flattened
      lookUp: breathe(lookUp, lookUp2, 16, 9),
      gateA: breathe(hangA, hangA2, 20, 10),
      gateB: breathe(hangB, hangB2, 20, 10),
      pullA: new Anim().key(mix(hangB, hangA, 0.35), 3).key(mix(hangB, hangA, 0.75), 3).key(hangA, 60),
      pullB: new Anim().key(mix(hangA, hangB, 0.35), 3).key(mix(hangA, hangB, 0.75), 3).key(hangB, 60),
      gateJump: new Anim().key(springBack, 5).to(reachBack, 2, 2, easeOut).key(reachBack, 60),
      gateSlip: new Anim(true).key(slipBack, 4).key(slipBack2, 4),
      perch: breathe(perch, perch2, 18, 10),
      hopOff: new Anim().key(perch, 4).to(hop, 3, 3, easeOut).key(hop, 60),
      hide: new Anim().key(S({ b: [1, 4, 2, 1, 1] }, hunker), 3).key(hunker, 30).key(hunker2, 26).key(hunker, 30).key(hunker2, 60),
      hideIdle: breathe(hunker, hunker2, 30, 14),
      peek: new Anim().key(hunker, 3).key(peek, 60),
      backOff,
      handsOut: breathe(handsOut, S({ b: [-1, 1, -2, 0, 0], af: [4, 1, 7, -3] }, handsOut), 10, 6),
      scream: new Anim(true).key(yelp, 5).key(yelp2, 5),
      dogpile: new Anim().key(winded, 6).key(mix(winded, splat, 0.6), 3).key(splat, 120),
      tackled: new Anim().key(struck, 5).key(thrown2, 5).key(onFront, 60),
      pinned: new Anim(true).key(onFront, 6).key(onFront2, 6),
      wrists: new Anim(true).key(armsBack, 7).key(armsBack2, 7),
      cuffed: breathe(cuffed, S({ b: [0, 2, 1, 1, 2] }, cuffed), 12, 7),
      cuffedWalk,
      // dying: caught by it (held, while everything stops), flying, landing (and over the bounce), down
      dieBlowB: new Anim().key(blowB, 60),
      dieFlyB: new Anim().key(flyB1, 4).key(flyB2, 5).key(flyB3, 16).key(flyB4, 90),
      dieHitB: new Anim().key(slamB, 5).key(flopB, 60),
      dieDownB: new Anim().key(kneeUp, 20).key(kneeGoing, 3).mark('drop').key(downB, 9).key(rolled(downB), 5).key(rolled(armGone), 90),
      dieBlowF: new Anim().key(blowF, 60),
      dieFlyF: new Anim().key(flyF1, 4).key(flyF2, 5).key(flyF3, 90),
      dieHitF: new Anim().key(slamF, 5).key(flopF, 60),
      dieDownF: new Anim().key(flopF, 4).mark('drop').key(downF, 26).key(rolled(downF), 90),
      dieBuckle: new Anim().key(ill, 12).key(mix(ill, ill2, 0.5), 5).key(ill2, 13).key(mix(ill2, onKnees, 0.5), 4).mark('knees').key(onKnees, 5)
        .to(kneesUp, 3, 5, easeOut).key(kneesUp, 9).to(kneesOver, 4, 5, easeInOut).key(kneesOver, 7)
        .key(S({ tilt: -34 }, kneesOver), 4).key(S({ tilt: -66 }, mix(kneesOver, flopF, 0.5)), 3).mark('down').key(flopF, 5).key(downF, 22).key(rolled(downF), 90),
      dieFloat: new Anim(true).key(limp, 26).key(mix(limp, limp2, 0.5), 14).key(limp2, 26).key(mix(limp2, limp, 0.5), 14),
      comeTo: new Anim().key(lie, 5).key(onFloor(mix(lie, gulp, 0.55)), 2).mark('gasp').key(gulp, 9).key(gulp2, 8).key(gulp, 7)
        .to(kneel, 2, 3).key(S({ eyes: 'open' }, crouch), 4).mark('up').to(stance, 3, 3, easeOut).key(stance, 4),
      ghostFloat: breathe(spook, S({ b: [0, 1, 0, 0, 0], af: [3, 3, 7, 5], ab: [2, 4, 5, 6] }, spook), 24, 12),
      ghostLook: breathe(spookLook, S({ b: [0, 1, 1, 1, 3] }, spookLook), 30, 14),
      ghostPerk: new Anim(true).key(spookUp, 9).key(S({ b: [0, 0, -1, 0, -1], af: [4, 1, 6, -4], ab: [-3, 1, -6, -3] }, spookUp), 9),
      ghostWave: new Anim(true).key(S({ af: [4, 0, 3, -7] }, spookWave), 9).key(spookWave, 5).key(S({ af: [4, 0, 8, -5] }, spookWave), 9).key(spookWave, 5),
    });
  }

  // --- fighter: fists up, jabs, kicks --------------------------------------------

  function fighter() {
    const G = S({ b: [0, 1, 1, 0, 0], af: [3, 3, 5, -1], ab: [1, 3, 3, 0], lf: [3, 0, 4, 0], lb: [-2, 0, -3, 0] });
    const G2 = S({ b: [0, 2, 1, 0, 0], af: [3, 4, 5, 0], ab: [1, 4, 3, 1] }, G);
    const a = {};
    a.idle = breathe(G, G2, 9, 6);
    // running: both fists pump, chin down
    const pump = (w) => swingArm(w, [-3, 3, -3, 5], [0, 4, 2, 3], [3, 2, 6, -1]);
    a.run = runCycle(G, { lean: 2, arms: (near, far) => ({ af: pump(near), ab: pump(far) }) });
    const up = S({ b: [0, -1, 1, 0, 0], af: [3, 2, 5, -2], ab: [1, 2, 3, -1], lf: [4, -4, 3, -3], lb: [-1, 1, -2, 2] }, G);
    const fall = S({ b: [0, 0, 0, 0, 0], af: [3, 2, 6, 1], ab: [-2, 2, -5, 2], lf: [3, -2, 4, -1], lb: [-2, -1, -3, 0], eyes: 'wide' }, G);
    a.jumpUp = new Anim().key(up, 60);
    a.jumpFall = new Anim().key(mix(up, fall, 0.5), 5).key(fall, 60);
    a.land = new Anim().key(S({ b: [0, 3, 1, 0, 1], af: [3, 4, 5, 2], ab: [1, 4, 3, 3], lf: [4, -1, 4, 0], lb: [0, 0, -3, 0] }, G), 5).to(G, 2, 3);
    // dash: a low shoulder-first rush
    const d0 = S({ b: [1, 2, 3, 0, 0], af: [3, 3, 6, 1], ab: [-1, 3, -3, 4], lf: [4, -1, 5, 0], lb: [-3, 0, -6, 0] }, G);
    const d1 = S({ b: [2, 3, 4, 0, 1], af: [4, 3, 8, 2], ab: [-2, 3, -5, 4], lf: [5, -2, 7, -1], lb: [-4, 0, -8, -1] }, G);
    const d2 = S({ b: [0, 3, 0, 0, 0], lf: [4, -1, 6, 0], lb: [-2, 0, -4, 0] }, G2);
    a.dash = new Anim().key(d0, 3).key(d1, 6).key(d2, 5);
    // block: forearms up in front of the face; parry: shove them out
    const guard = S({ b: [0, 2, 0, 0, 1], af: [3, 1, 4, -3], ab: [3, 2, 4, -1], eyes: 'half' }, G);
    a.block = new Anim().key(mix(G, guard, 0.5), 2).key(guard, 60);
    a.blockHit = new Anim().key(S({ b: [-1, 2, -1, 0, 1] }, guard), 6).key(guard, 6);
    a.parry = new Anim().key(S({ b: [1, 1, 2, 0, 0], af: [4, 0, 8, -3], ab: [3, 1, 7, -1], eyes: 'wide' }, G), 8).to(G, 3, 4);
    // M1: jab, cross, front kick
    const jab0 = S({ b: [0, 1, 0, 0, 0], af: [2, 3, 3, 0] }, G);
    const jab1 = S({ b: [1, 1, 2, 0, 0], af: [4, 1, 8, 0], ab: [1, 3, 3, 0] }, G);
    a.m1a = new Anim().key(jab0, 3).mark('hit').key(jab1, 5).mark('hitEnd').key(mix(jab1, G, 0.5), 3).mark('cancel').key(G, 9);
    const cross0 = S({ b: [0, 1, 0, 0, 0], ab: [0, 3, 0, 1], af: [3, 3, 4, 0] }, G);
    const cross1 = S({ b: [2, 1, 3, 0, 0], ab: [3, 1, 8, 0], af: [2, 3, 3, 1], lf: [4, 0, 5, 0], lb: [-1, 0, -2, 0] }, G);
    a.m1b = new Anim().key(cross0, 3).mark('hit').key(cross1, 5).mark('hitEnd').key(mix(cross1, G, 0.5), 3).mark('cancel').key(G, 9);
    const kick0 = S({ b: [-1, 0, -1, 0, 0], lf: [4, -5, 3, -5], lb: [-2, 0, -2, 0], af: [3, 3, 5, 0], ab: [1, 3, 3, 1] }, G);
    const kick1 = S({ b: [-1, 0, -2, 0, 0], lf: [5, -6, 11, -9], lb: [-2, 0, -3, 0], af: [2, 3, 4, 0], ab: [0, 3, 2, 1] }, G);
    a.m1c = new Anim().key(G, 2).key(kick0, 5).mark('hit').key(kick1, 6).mark('hitEnd').key(mix(kick1, kick0, 0.6), 4).mark('cancel').key(kick0, 4).to(G, 2, 4);
    // air combo: punches and a flying kick with the legs tucked
    const tuck = { lf: [4, -4, 3, -3], lb: [0, -2, -2, -1] };
    a.air1 = new Anim().key(S(Object.assign({ b: [0, -1, 0, 0, 0], af: [2, 3, 3, 0] }, tuck), G), 3).mark('hit').key(S(Object.assign({ b: [1, -1, 2, 0, 0], af: [4, 1, 8, 0] }, tuck), G), 5).mark('hitEnd').mark('cancel').key(S(tuck, up), 8);
    a.air2 = new Anim().key(S(Object.assign({ b: [0, -1, 0, 0, 0], ab: [0, 3, 0, 1] }, tuck), G), 3).mark('hit').key(S(Object.assign({ b: [1, -1, 3, 0, 0], ab: [3, 1, 8, 0], af: [2, 3, 3, 1] }, tuck), G), 5).mark('hitEnd').mark('cancel').key(S(tuck, up), 8);
    const fly = S({ b: [0, -1, -2, 0, 0], lf: [5, -5, 11, -7], lb: [1, -3, -1, -2], af: [2, 2, 4, -1], ab: [0, 2, -2, 0] }, G);
    a.air3 = new Anim().key(S({ b: [0, -2, 0, 0, 0], lf: [4, -6, 2, -6], lb: [0, -3, -2, -2] }, up), 4).mark('hit').key(fly, 8).mark('hitEnd').mark('cancel').key(fall, 8);
    // (skill) launcher: a rising kick straight up, with a little hop
    const lw = S({ b: [-1, 2, -1, 0, 0], af: [2, 3, 4, 1], ab: [0, 3, -2, 3], lf: legTo(0, HIP_Y + 2, 3, FOOT_Y), lb: legTo(-2, HIP_Y + 2, -4, FOOT_Y) }, G);
    const lk = S({ b: [-1, -2, -3, -1, 0], af: [-1, 3, -3, 5], ab: [-2, 3, -5, 4], lf: legTo(0, HIP_Y - 2, 4.5, HIP_Y - 10.5), lb: legTo(-2, HIP_Y - 2, -2, FOOT_Y - 1), eyes: 'wide' }, G);
    const lt = S({ b: [-1, -2, -4, -1, -1], af: [0, 2, 1, -2], ab: [-2, 2, -4, 1], lf: legTo(0, HIP_Y - 2, 1.5, HIP_Y - 11.2) }, lk);
    a.launch = new Anim().key(G, 2).key(lw, 4).mark('hit').key(lk, 4).key(lt, 4).mark('hitEnd').key(mix(lt, G, 0.5), 4).mark('cancel').key(G, 6);
    // ...and when it connects you go up with them: the kick carries you, leg still up, then you
    // tuck into an air guard at the top (airReady: hanging there for a beat, ready for the air combo)
    const top = S(tuck, up);
    a.launchRise = new Anim().mark('hit').key(lk, 4).key(lt, 4).mark('hitEnd').key(lt, 4).to(top, 3, 3, easeOut).key(top, 60);
    a.airReady = new Anim().key(top, 60);
    // (skill) slam: both fists overhead, then hammered down
    const sr = S(Object.assign({ b: [0, -1, -2, 0, -1], af: [1, -2, 2, -7], ab: [0, -2, 1, -7] }, tuck), G);
    const ss = S({ b: [1, 0, 3, 0, 1], af: [3, 3, 7, 6], ab: [3, 3, 6, 7], lf: [3, -3, 1, -2], lb: [-1, -2, -3, -1], eyes: 'wide' }, G);
    const sf = S({ b: [1, 1, 3, 0, 1], af: [3, 4, 6, 8], ab: [2, 4, 5, 9] }, ss);
    a.slam = new Anim().key(sr, 5).mark('hit').key(ss, 4).key(sf, 5).mark('hitEnd').mark('cancel').key(fall, 8);
    // (skill) haymaker: the fist wound way back, then thrown through with everything behind it
    const hw = S({ b: [-1, 1, -2, 0, 0], af: [-2, 3, -5, 2], ab: [2, 3, 4, 0], lf: [4, 0, 5, 0], lb: [-2, 0, -4, 0] }, G);
    const hs = S({ b: [2, 1, 4, 1, 0], af: [5, 1, 10, 0], ab: [0, 3, 2, 2], lf: [5, -1, 7, 0], lb: [-3, 0, -6, 0], eyes: 'wide' }, G);
    a.m1d = new Anim().key(G, 2).key(hw, 7).mark('hit').key(hs, 5).mark('hitEnd').key(S({ af: [5, 2, 9, 3] }, hs), 4).mark('cancel').to(G, 3, 4);
    // (move) quick kick: a spinning kick, taekwondo style. A step in, the shoulders wound round, then a whole
    // turn on the standing foot with the kicking knee chambered up tight (the move itself turns the body, from
    // 'spin' to 'hit'), and as you come round the leg whips out high, the body tipped right back behind it
    // (the tilt does the leaning; the standing leg ends up straight under you). The knee comes back in, and down.
    const sk0 = S({ b: [1, 2, 2, 0, 1], af: [2, 3, 3, 0], ab: [2, 2, 4, -1], lf: [4, 0, 5, 0], lb: [0, 0, 1, 0], eyes: 'half' }, G);
    const sk1 = S({ b: [0, 1, 1, -1, 0], af: [-1, 3, -3, 1], ab: [3, 2, 6, 0], lf: legTo(1, HIP_Y + 1, 3, HIP_Y + 5), lb: legTo(-1, HIP_Y + 1, 0, FOOT_Y), eyes: 'wide' }, G);
    const skc = S({ b: [0, 0, 0, 0, 0], af: [2, 2, 2, -2], ab: [1, 2, 2, -1], lf: legTo(1, HIP_Y, 4.5, HIP_Y - 2.5), lb: legTo(-1, HIP_Y, 0, FOOT_Y), eyes: 'wide' }, G);
    const sks = S({ b: [0, 0, 0, 1, 0], af: [-2, 2, -5, 1], ab: [-3, 3, -6, 3], lf: legTo(1, HIP_Y, 10, HIP_Y - 3.2), lb: legTo(-1, HIP_Y, -7.6, HIP_Y + 6.6), eyes: 'wide', tilt: 45 }, G);
    const skf = S({ lf: legTo(1, HIP_Y, 9.4, HIP_Y - 5), lb: legTo(-1, HIP_Y, -8.1, HIP_Y + 5.8), tilt: 50 }, sks);
    const skr = S({ b: [0, 1, 0, 0, 0], af: [1, 2, 3, -1], ab: [-1, 3, -2, 2], lf: legTo(1, HIP_Y + 1, 4, HIP_Y - 1), lb: legTo(-1, HIP_Y + 1, -3, HIP_Y + 8.6), eyes: 'open', tilt: 16 }, G);
    a.qkick = new Anim().key(G, 2).to(sk0, 2, 3, easeOut).key(sk1, 5).mark('spin').key(skc, 10).mark('hit').key(sks, 7).mark('hitEnd').key(skf, 3).key(skr, 5).mark('cancel').to(G, 3, 4, easeOut);
    // (move) aerial kick: first a spin in the air, tucked up tight
    a.airSpin = new Anim(true).key(S({ b: [0, -1, 1, 0, 0], af: [2, 2, 2, -2], ab: [1, 2, 2, -1], lf: [4, -5, 3, -4], lb: [0, -3, -2, -2], eyes: 'wide' }, G), 60);
    // (move) uppercut: dip low with the fist down by your hip, then drive it up in front of your face,
    // elbow bent, the whole body rising behind it
    const ud = S({ b: [0, 3, 2, 0, 1], af: [-1, 5, 2, 9], ab: [2, 2, 3, -1], lf: [4, -1, 5, 0], lb: [-2, 0, -4, 0] }, G);
    const ur = S({ b: [1, 1, 1, 0, 0], af: [3, 4, 5, 1], ab: [2, 2, 3, -1], lf: [4, -2, 4, -1], lb: [-2, 0, -3, 0] }, G);
    const uu = S({ b: [1, -2, -1, -1, -1], af: [3, -1, 4, -8], ab: [1, 3, -1, 5], lf: [4, -5, 3, -3], lb: [-1, 1, -2, 1], eyes: 'wide' }, G);
    a.uppercut = new Anim().key(ud, 4).key(ur, 2).mark('hit').key(uu, 8).mark('hitEnd').key(S({ af: [3, -2, 3, -10] }, uu), 6).mark('cancel').key(fall, 6);
    // (move) aerial kick: the leading leg locked straight, the other tucked; tipped back for the diagonal dive
    const dk = S({ b: [0, 0, 0, 0, 0], af: [-2, 2, -4, -1], ab: [-1, 2, -2, -2], lf: legTo(1, HIP_Y, 1.5, HIP_Y + 9.4), lb: legTo(-1, HIP_Y, 2.5, HIP_Y + 4), eyes: 'wide' }, G);
    a.diveKick = new Anim(true).key(S({ tilt: 40 }, dk), 4).key(S({ tilt: 40, af: [-2, 1, -5, -2] }, dk), 4);
    a.stomp = new Anim(true).key(S({ af: [-2, 1, -3, -4], ab: [1, 1, 2, -4] }, dk), 4).key(S({ af: [-2, 1, -4, -3], ab: [1, 1, 3, -3] }, dk), 4);
    return { anims: a, stance: G };
  }

  // --- sword holder: a wooden sword and a lot of confidence ------------------------

  function sword() {
    const G = S({ b: [0, 0, 0, 0, 0], af: [2, 4, 4, 5], ab: [-1, 4, -2, 7], lf: [2, 0, 3, 0], lb: [-2, 0, -2, 0], w: { a: -35, hand: 'f' } });
    const G2 = S({ b: [0, 1, 0, 0, 0], af: [2, 5, 4, 6], w: { a: -30 } }, G);
    const a = {};
    a.idle = breathe(G, G2, 12, 8);
    // running: the sword hand stays low with the blade trailing; the free arm swings
    const free = (w) => swingArm(w, [-2, 4, -4, 6], [0, 4, 1, 7], [2, 3, 5, 3]);
    a.run = runCycle(G, {
      lean: 3,
      arms: (near, far) => ({ af: [-1, 4, -3 + Math.round(near * 0.6), 6], ab: free(far) }),
      weapon: (w) => ({ a: 160 + Math.round(w * 4) }),
    });
    const up = S({ b: [0, -1, 0, 0, 0], af: [1, 2, 2, -2], ab: [-2, 3, -4, 4], lf: [4, -4, 3, -3], lb: [-1, 1, -2, 2], w: { a: -140 } }, G);
    const fall = S({ b: [0, 0, 0, 0, 0], af: [3, 3, 5, 3], ab: [-2, 2, -5, 2], lf: [3, -2, 4, -1], lb: [-2, -1, -3, 0], w: { a: -20 }, eyes: 'wide' }, G);
    a.jumpUp = new Anim().key(up, 60);
    a.jumpFall = new Anim().key(mix(up, fall, 0.5), 5).key(fall, 60);
    a.land = new Anim().key(S({ b: [0, 3, 1, 0, 1], af: [3, 5, 5, 6], lf: [4, -1, 4, 0], lb: [0, 0, -3, 0], w: { a: 15 } }, G), 5).to(G, 2, 3);
    // dash: flash step, low with the blade swept back
    const d0 = S({ b: [2, 3, 4, 0, 1], af: [1, 4, -1, 6], ab: [2, 3, 4, 4], lf: [5, -1, 7, 0], lb: [-3, 0, -7, 0], w: { a: 175 } }, G);
    const d1 = S({ b: [3, 3, 5, 0, 1], af: [0, 4, -2, 6], lf: [6, -1, 8, 0], lb: [-4, 0, -8, 0], w: { a: 180 } }, d0);
    a.dash = new Anim().key(d0, 2).key(d1, 6).key(mix(d1, G, 0.5), 4).key(G, 2);
    const guard = S({ b: [0, 1, 0, 0, 0], af: [3, 2, 5, 2], ab: [2, 3, 4, 4], w: { a: -80 }, eyes: 'half' }, G);
    a.block = new Anim().key(mix(G, guard, 0.5), 2).key(guard, 60);
    a.blockHit = new Anim().key(S({ b: [-1, 1, -1, 0, 0], w: { a: -95 } }, guard), 6).key(guard, 6);
    a.parry = new Anim().key(S({ b: [1, 1, 2, 0, 0], af: [4, 2, 7, 0], w: { a: -40 }, eyes: 'wide' }, guard), 8).to(G, 3, 4);
    // M1: horizontal slash, rising slash, overhead, (skill) lunge
    const s1w = S({ b: [0, 0, -1, 0, 0], af: [0, 1, -2, -1], w: { a: -150 } }, G);
    const s1s = S({ b: [2, 0, 3, 0, 0], af: [4, 3, 8, 3], lf: [4, 0, 6, 0], lb: [-2, 0, -4, 0], w: { a: 15 } }, G);
    const s1f = S({ b: [2, 1, 2, 0, 0], af: [4, 4, 7, 6], w: { a: 50 } }, s1s);
    a.m1a = new Anim().key(s1w, 4).mark('hit').key(s1s, 3).key(s1f, 3).mark('hitEnd').mark('cancel').key(mix(s1f, G, 0.5), 5).key(G, 6);
    const s2w = S({ b: [0, 1, 1, 0, 0], af: [3, 5, 5, 8], w: { a: 140 } }, G);
    const s2s = S({ b: [1, 0, 1, 0, -1], af: [3, 0, 6, -3], lf: [3, -1, 4, 0], w: { a: -70 } }, G);
    const s2f = S({ af: [2, -1, 3, -4], w: { a: -110 } }, s2s);
    a.m1b = new Anim().key(s2w, 4).mark('hit').key(s2s, 3).key(s2f, 3).mark('hitEnd').mark('cancel').key(mix(s2f, G, 0.5), 5).key(G, 6);
    const s3w = S({ b: [0, -1, -1, 0, 0], af: [1, -2, 1, -6], ab: [0, -2, 1, -5], w: { a: -120 } }, G);
    const s3s = S({ b: [2, 3, 4, 0, 1], af: [4, 2, 8, 3], ab: [3, 3, 6, 4], lf: [5, -1, 6, 0], lb: [-3, 0, -6, 0], w: { a: 55 } }, G);
    a.m1c = new Anim().key(G, 2).key(s3w, 6).mark('hit').key(s3s, 4).mark('hitEnd').key(s3s, 4).mark('cancel').key(mix(s3s, G, 0.5), 6).key(G, 6);
    const s4w = S({ b: [-1, 1, -1, 0, 0], af: [0, 4, -3, 4], w: { a: 180 } }, G);
    const s4s = S({ b: [4, 2, 4, 0, 0], af: [4, 2, 9, 2], ab: [-2, 3, -5, 3], lf: [6, -1, 8, 0], lb: [-4, 0, -8, 0], w: { a: 0 } }, G);
    a.m1d = new Anim().key(s4w, 6).mark('hit').key(s4s, 6).mark('hitEnd').mark('cancel').key(mix(s4s, G, 0.5), 6).key(G, 6);
    const asw = S({ af: [1, 1, 1, -4], w: { a: -120 } }, up);
    const ass = S({ b: [1, 0, 3, 0, 0], af: [4, 3, 7, 5], lf: [3, -3, 4, -2], lb: [-2, -1, -3, 0], w: { a: 60 } }, up);
    a.air1 = new Anim().key(asw, 4).mark('hit').key(ass, 6).mark('hitEnd').mark('cancel').key(fall, 8);
    a.air2 = a.air1;
    a.air3 = a.air1;
    // (move) air cut: the blade taken right back over the shoulder, then one huge flat swing
    const cw = S({ b: [-1, 1, -2, 0, 0], af: [-1, 2, -4, 1], ab: [0, 3, -2, 3], lf: [4, 0, 5, 0], lb: [-2, 0, -5, 0], w: { a: -165 } }, G);
    const cs = S({ b: [3, 1, 4, 0, 0], af: [5, 3, 10, 3], ab: [-1, 3, -3, 4], lf: [5, -1, 7, 0], lb: [-3, 0, -7, 0], w: { a: 10 } }, G);
    const cf = S({ af: [4, 4, 8, 6], w: { a: 45 } }, cs);
    a.cut = new Anim().key(G, 2).key(cw, 6).mark('hit').key(cs, 4).key(cf, 5).mark('hitEnd').mark('cancel').key(mix(cf, G, 0.5), 5).key(G, 4);
    // (move) whirlwind: low and wide, sword arm straight out; the move turns the body and draws the blade itself
    const ww = S({ b: [0, 2, 1, 0, 0], af: [4, 3, 9, 3], ab: [-3, 3, -6, 3], lf: [4, 0, 5, 0], lb: [-3, 0, -5, 0], w: null }, G);
    a.whirl = new Anim(true).key(ww, 60);
    return { anims: a, stance: G, carry: { w: { a: 135, hand: 'b' }, arm: [-1, 4, -2, 7] } }; // carried: dragging behind you, point in the dirt
  }

  // --- archer: a wooden bow and 20 arrows ----------------------------------------

  function archer() {
    const G = S({ b: [0, 0, 0, 0, 0], af: [1, 4, 3, 7], ab: [-1, 4, -1, 7], lf: [2, 0, 2, 0], lb: [-1, 0, -2, 0], w: { a: 15, hand: 'f' } });
    const G2 = S({ b: [0, 1, 0, 0, 0], af: [1, 5, 3, 8], ab: [-1, 5, -1, 8] }, G);
    const a = {};
    a.idle = breathe(G, G2, 13, 9);
    // running: the bow hand stays put in front; the free arm swings
    const free = (w) => swingArm(w, [-2, 4, -4, 6], [0, 4, 1, 7], [2, 3, 5, 4]);
    a.run = runCycle(G, {
      lean: 2,
      arms: (near, far) => ({ af: [2, 3, 4 + Math.round(near * 0.6), 5], ab: free(far) }),
      weapon: (w) => ({ a: 35 + Math.round(w * 3) }),
    });
    const up = S({ b: [0, -1, 0, 0, 0], af: [2, 2, 4, 1], ab: [-2, 2, -4, 1], lf: [4, -3, 4, -2], lb: [-2, -1, -4, 0], w: { a: -10 } }, G);
    const fall = S({ b: [0, 0, 0, 0, 0], af: [3, 3, 5, 3], ab: [-2, 2, -5, 2], lf: [3, -2, 4, -1], lb: [-2, -1, -3, 0], w: { a: 10 }, eyes: 'wide' }, G);
    a.jumpUp = new Anim().key(up, 60);
    a.jumpFall = new Anim().key(mix(up, fall, 0.5), 5).key(fall, 60);
    a.land = new Anim().key(S({ b: [0, 3, 1, 0, 1], af: [2, 5, 4, 8], lf: [4, -1, 4, 0], lb: [0, 0, -3, 0] }, G), 5).to(G, 2, 3);
    // dash: a forward roll (the curled-up frames get rotated)
    const tuck = S({ b: [1, 6, 3, 1, 3], af: [3, 4, 5, 7], ab: [1, 4, 3, 8], lf: [4, -2, 4, 0], lb: [1, -1, -1, 0], w: { a: 60 } }, G);
    const ball = S({ b: [0, 8, 3, 1, 4], af: [3, 3, 5, 6], ab: [2, 3, 4, 6], lf: [4, -2, 2, -1], lb: [3, -1, 0, -1], w: { a: 80 }, eyes: 'closed' }, G);
    a.dash = new Anim().key(tuck, 2).key(S({ rot: 0 }, ball), 3).key(S({ rot: 1 }, ball), 3).key(S({ rot: 2 }, ball), 3).key(S({ rot: 3 }, ball), 3).key(tuck, 3).to(G, 2, 2);
    const guard = S({ b: [0, 1, 0, 0, 0], af: [3, 1, 6, -1], ab: [2, 2, 4, 0], w: { a: -90 }, eyes: 'half' }, G);
    a.block = new Anim().key(mix(G, guard, 0.5), 2).key(guard, 60);
    a.blockHit = new Anim().key(S({ b: [-1, 1, -1, 0, 0] }, guard), 6).key(guard, 6);
    a.parry = a.blockHit;
    // the shot: nock, draw (held while charging), release
    const aim = S({ b: [0, 0, 0, 0, 0], af: [3, 1, 7, 1], ab: [3, 1, 6, 1], lf: [3, 0, 4, 0], lb: [-2, 0, -3, 0], w: { a: 0, draw: 0, arrow: true } }, G);
    const pulled = S({ b: [0, 0, -1, 0, 0], ab: [0, 0, 0, -1], w: { a: 0, draw: 1, arrow: true } }, aim);
    a.nock = new Anim().key(mix(G, aim, 0.5), 2).key(aim, 3);
    a.draw = new Anim().key(aim, 2).to(pulled, 3, 5, easeOut);
    a.full = new Anim(true).key(S({ w: { a: 0, draw: 1, arrow: true, glow: 1 } }, pulled), 6).key(S({ w: { a: 0, draw: 1, arrow: true, glow: 0.4 } }, pulled), 6);
    const loose = S({ b: [-1, 0, -1, 0, 0], ab: [-1, 0, -3, -1], w: { a: 0, draw: 0, arrow: false } }, aim);
    a.release = new Anim().mark('hit').key(loose, 6).key(mix(loose, G, 0.5), 5).mark('cancel').key(G, 4);
    const airAim = S({ lf: [4, -3, 4, -2], lb: [-2, -1, -4, 0] }, aim);
    a.airNock = new Anim().key(airAim, 3);
    a.airDraw = new Anim().key(airAim, 2).to(S({ lf: airAim.lf, lb: airAim.lb }, pulled), 3, 5, easeOut);
    a.airFull = new Anim(true).key(S({ lf: airAim.lf, lb: airAim.lb, w: { a: 0, draw: 1, arrow: true, glow: 1 } }, pulled), 6).key(S({ lf: airAim.lf, lb: airAim.lb, w: { a: 0, draw: 1, arrow: true, glow: 0.4 } }, pulled), 6);
    a.airRelease = new Anim().mark('hit').key(S({ lf: airAim.lf, lb: airAim.lb }, loose), 8).mark('cancel').key(fall, 4);
    // (move) wind arrow: a deep, wide stance, the bow tipped up and the string hauled back past your ear;
    // shaking with the strain once it's full, and knocked back a step when it goes
    const wn = S({ b: [-1, 2, -1, 0, 0], af: [4, 0, 8, -1], ab: [3, 0, 6, -1], lf: [4, 0, 6, 0], lb: [-3, 0, -6, 0], w: { a: -12, draw: 0, arrow: true } }, aim);
    const wp = S({ b: [-1, 2, -3, -1, 0], ab: [-1, -1, -4, -2], w: { a: -12, draw: 1, arrow: true } }, wn);
    a.windNock = new Anim().key(mix(G, wn, 0.5), 3).key(wn, 4);
    a.windDraw = new Anim().key(wn, 2).to(wp, 5, 5, easeOut);
    a.windFull = new Anim(true).key(S({ w: { a: -12, draw: 1, arrow: true, glow: 1 } }, wp), 3).key(S({ b: [-1, 3, -3, -1, 1], w: { a: -11, draw: 1, arrow: true, glow: 0.5 } }, wp), 3);
    a.windLoose = new Anim().mark('hit').key(S({ b: [-3, 2, -4, -1, 0], ab: [-2, 0, -5, -1], w: { a: -12, draw: 0, arrow: false } }, wn), 10).to(G, 3, 4);
    // (move) quick shots: half draws, loosed as fast as they go on
    a.rapid = new Anim().key(loose, 3).key(S({ w: { a: 0, draw: 0.55, arrow: true } }, aim), 3);
    // (move) volley: aimed high, drawn, loosed into the sky
    const hi = S({ b: [0, 0, -2, 0, -1], af: [3, -2, 6, -6], ab: [2, -1, 4, -4], w: { a: -55, draw: 0, arrow: true } }, aim);
    const hiPull = S({ ab: [0, -1, 1, -2], w: { a: -55, draw: 1, arrow: true } }, hi);
    const hiLoose = S({ ab: [-1, 0, -3, -2], w: { a: -55, draw: 0, arrow: false } }, hi);
    a.aimUp = new Anim().key(mix(G, hi, 0.5), 3).key(hi, 3).to(hiPull, 3, 4, easeOut).key(hiPull, 4).mark('hit').key(hiLoose, 8).to(G, 3, 4);
    // straight up (the black fog: js/game/play/forest-soul.js): head back, an arrow at the sky, and held there
    const skyN = S({ b: [0, 1, -2, -1, -2], af: [4, -6, 8, -15], ab: [4, -4, 6, -10], lf: [3, 0, 4, 0], lb: [-2, 0, -4, 0], w: { a: -72, draw: 0, arrow: true }, eyes: 'wide' }, aim);
    const skyP = S({ ab: [3, 0, 6, -5], w: { a: -72, draw: 1, arrow: true } }, skyN);
    a.skyAim = new Anim().key(mix(G, skyN, 0.5), 5).key(skyN, 10).to(skyP, 4, 6, easeOut).mark('full').key(skyP, 60);
    a.skyHold = new Anim(true).key(S({ w: { a: -72, draw: 1, arrow: true, glow: 1 } }, skyP), 9).key(S({ b: [0, 2, -2, -1, -2], w: { a: -72, draw: 1, arrow: true, glow: 0.4 } }, skyP), 9);
    // crouched (the forest): the bow held out ready in front, the other hand by its string
    const set = S({ af: [3, 3, 7, 4], ab: [2, 4, 4, 5], w: { a: 12, hand: 'f' } }, G);
    Object.assign(a, sneaking(set, (w) => ({ af: [3, 3, 7, 4 + Math.round(Math.abs(w) * 0.6)], ab: [1, 4, 3 - Math.round(w), 5], w: { a: 16 + Math.round(w * 3) } })));
    return { anims: a, stance: G, carry: { w: { a: 180, hand: 'b' }, arm: [-3, 4, -6, 6] } }; // carried: the bow slung down behind you
  }

  // --- mage: a wooden staff and a purple beam ----------------------------------------

  function mage() {
    const G = S({ b: [0, 0, 0, 0, 0], af: [1, 4, 3, 6], ab: [-1, 4, -1, 7], lf: [1, 0, 2, 0], lb: [-1, 0, -2, 0], w: { a: -95, hand: 'f', glow: 0 } });
    const G2 = S({ b: [0, 1, 0, 0, 0], af: [1, 5, 3, 7], w: { a: -95, glow: 1 } }, G);
    const a = {};
    a.idle = breathe(G, G2, 16, 10);
    // running: the staff hand holds steady (the staff leans forward); the free arm swings
    const free = (w) => swingArm(w, [-2, 4, -4, 6], [0, 4, 1, 7], [2, 3, 5, 4]);
    a.run = runCycle(G, {
      lean: 2,
      arms: (near, far) => ({ af: [2, 3, 4 + Math.round(near * 0.6), 4], ab: free(far) }),
      weapon: (w, i) => ({ a: -60 + Math.round(w * 3), glow: i % 4 < 2 ? 1 : 0 }),
    });
    const up = S({ b: [0, -1, 0, 0, 0], af: [2, 1, 3, -2], ab: [-2, 2, -4, 1], lf: [4, -4, 3, -3], lb: [-1, 1, -2, 2], w: { a: -80, glow: 1 } }, G);
    const fall = S({ b: [0, 0, 0, 0, 0], af: [3, 3, 5, 3], ab: [-2, 2, -5, 1], lf: [3, -2, 4, -1], lb: [-2, -1, -3, 0], w: { a: -70 }, eyes: 'wide' }, G);
    a.jumpUp = new Anim().key(up, 60);
    a.jumpFall = new Anim().key(mix(up, fall, 0.5), 5).key(fall, 60);
    a.land = new Anim().key(S({ b: [0, 3, 1, 0, 1], af: [2, 5, 4, 7], lf: [4, -1, 4, 0], lb: [0, 0, -3, 0] }, G), 5).to(G, 2, 3);
    // dash: blink - crouch, vanish, reappear
    const crouch = S({ b: [0, 3, 1, 0, 1], af: [2, 4, 4, 5], lf: [4, -1, 4, 0], lb: [0, 0, -3, 0], w: { a: -80, glow: 1 } }, G);
    a.dash = new Anim().key(crouch, 3).key(S({ hidden: true }, crouch), 7).key(crouch, 3).to(G, 2, 3);
    const guard = S({ b: [0, 1, 0, 0, 0], af: [3, 2, 6, 2], ab: [2, 2, 5, 1], w: { a: -90, glow: 1 }, eyes: 'half' }, G);
    a.block = new Anim().key(mix(G, guard, 0.5), 2).key(guard, 60);
    a.blockHit = new Anim().key(S({ b: [-1, 1, -1, 0, 0] }, guard), 6).key(guard, 6);
    a.parry = a.blockHit;
    // M1: staff bonks
    const b1w = S({ b: [0, 0, -1, 0, 0], af: [-1, 2, -3, 1], w: { a: -170 } }, G);
    const b1s = S({ b: [2, 0, 3, 0, 0], af: [3, 3, 7, 3], lf: [4, 0, 5, 0], lb: [-2, 0, -3, 0], w: { a: 10 } }, G);
    a.m1a = new Anim().key(b1w, 5).mark('hit').key(b1s, 3).key(S({ af: [3, 4, 6, 5], w: { a: 30 } }, b1s), 3).mark('hitEnd').mark('cancel').key(mix(b1s, G, 0.5), 5).key(G, 6);
    const b2w = S({ b: [0, 1, 1, 0, 0], af: [2, 5, 4, 8], w: { a: 130 } }, G);
    const b2s = S({ b: [1, 0, 1, 0, -1], af: [3, 0, 6, -3], w: { a: -60 } }, G);
    a.m1b = new Anim().key(b2w, 5).mark('hit').key(b2s, 3).key(S({ af: [2, -1, 3, -4], w: { a: -105 } }, b2s), 3).mark('hitEnd').mark('cancel').key(mix(b2s, G, 0.5), 5).key(G, 6);
    const b3w = S({ b: [0, -1, -1, 0, 0], af: [1, -2, 1, -6], ab: [0, -2, 1, -5], w: { a: -100, glow: 1 } }, G);
    const b3s = S({ b: [2, 3, 4, 0, 1], af: [4, 2, 8, 3], lf: [5, -1, 6, 0], lb: [-3, 0, -6, 0], w: { a: 38, glow: 1 } }, G);
    a.m1c = new Anim().key(G, 2).key(b3w, 7).mark('hit').key(b3s, 5).mark('hitEnd').key(b3s, 3).mark('cancel').key(mix(b3s, G, 0.5), 6).key(G, 6);
    // the beam (its own button)
    const raise = S({ af: [3, 1, 6, 0], w: { a: -40, glow: 1 } }, G);
    const point = S({ b: [0, 0, 1, 0, 0], af: [4, 2, 8, 2], ab: [2, 3, 4, 3], lf: [3, 0, 4, 0], lb: [-2, 0, -3, 0], w: { a: -3, glow: 1 } }, G);
    a.beam = new Anim().key(raise, 3).key(point, 3).mark('hit').key(S({ b: [-1, 0, -1, 0, 0], w: { a: -12, glow: 1 } }, point), 6).mark('cancel').key(mix(point, G, 0.5), 5).key(G, 4);
    a.airBeam = new Anim().key(S({ lf: [4, -3, 4, -2], lb: [-2, -1, -4, 0] }, raise), 3).key(S({ lf: [4, -3, 4, -2], lb: [-2, -1, -4, 0] }, point), 3).mark('hit').key(S({ lf: [4, -3, 4, -2], lb: [-2, -1, -4, 0], w: { a: -12, glow: 1 } }, point), 6).mark('cancel').key(fall, 6);
    a.air1 = a.m1a;
    a.air2 = a.m1b;
    a.air3 = a.m1c;
    // (skill) staff slam: overhead with both hands, then straight down into the floor
    const sl0 = S({ b: [0, -1, -1, 0, -1], af: [1, -3, 2, -8], ab: [0, -2, 1, -7], w: { a: -100, glow: 1 } }, G);
    const sl1 = S({ b: [2, 3, 4, 0, 1], af: [4, 3, 8, 6], ab: [3, 3, 7, 7], lf: [5, -1, 6, 0], lb: [-3, 0, -6, 0], w: { a: 85, glow: 1 } }, G);
    a.m1d = new Anim().key(G, 2).key(sl0, 7).mark('hit').key(sl1, 6).mark('hitEnd').key(sl1, 4).mark('cancel').key(mix(sl1, G, 0.5), 5).key(G, 5);
    // (move) blast: the staff drawn back and charged, then thrust out
    const bl0 = S({ b: [-1, 1, -2, 0, 0], af: [-1, 3, -4, 2], ab: [2, 3, 4, 3], lf: [3, 0, 4, 0], lb: [-2, 0, -4, 0], w: { a: -150, glow: 1 } }, G);
    const bl1 = S({ b: [2, 1, 3, 0, 0], af: [5, 2, 10, 1], ab: [3, 3, 6, 3], lf: [5, -1, 6, 0], lb: [-3, 0, -6, 0], w: { a: -5, glow: 1 } }, G);
    a.blast = new Anim().key(G, 2).to(bl0, 3, 3, easeOut).key(bl0, 12).mark('hit').key(bl1, 4).key(S({ b: [-1, 1, -1, 0, 0] }, bl1), 8).mark('hitEnd').mark('cancel').key(mix(bl1, G, 0.5), 5).key(G, 4);
    // (move) turrets: both arms up, staff high
    const su = S({ b: [0, 0, -1, 0, -1], af: [2, -2, 3, -8], ab: [-1, -2, -3, -7], w: { a: -90, glow: 1 }, eyes: 'wide' }, G);
    a.summon = new Anim().key(G, 2).to(su, 3, 3, easeOut).key(su, 8).mark('hit').key(su, 10).to(G, 3, 4);
    // (move) mana shield: the staff planted upright in front, eyes closed
    const wd = S({ b: [0, 1, 0, 0, 0], af: [3, 2, 5, 1], ab: [2, 2, 4, 2], w: { a: -88, glow: 1 }, eyes: 'closed' }, G);
    a.ward = new Anim().key(G, 2).to(wd, 2, 3, easeOut).key(wd, 10).to(G, 3, 3);
    // the arcane dimension (only a mage ends up there). Your hands fizzing: the free one up in front of your face to
    // look at, shaken, turned over. The barrier put up: the staff over your head in both hands, gathering it - and
    // brought down and planted ('form': it's round you). Making it again: the staff planted, eyes shut, holding on
    const palm = S({ b: [0, 1, 1, 0, 2], ab: [2, 2, 5, -2], eyes: 'wide' }, G);
    const palm2 = S({ ab: [3, 2, 6, -1] }, palm);
    const turned = S({ ab: [2, 3, 5, -1], eyes: 'open' }, palm);
    a.fizz = new Anim(true).key(palm, 14).key(palm2, 3).key(palm, 3).key(palm2, 3).key(palm, 18).key(turned, 16).key(palm, 10);
    const lift = S({ eyes: 'closed' }, su), lift2 = S({ b: [0, -1, -1, 0, -1], af: [2, -3, 3, -9], ab: [-1, -3, -3, -8] }, lift);
    const plant = S({ b: [0, 2, 1, 0, 1], af: [3, 3, 5, 3], ab: [2, 3, 4, 3], lf: [3, 0, 4, 0], lb: [-2, 0, -4, 0], w: { a: -88, glow: 1 }, eyes: 'wide' }, G);
    a.conjure = new Anim().key(G, 2).to(lift, 4, 4, easeOut).key(lift, 8)
      .key(lift2, 5).key(lift, 5).key(lift2, 5).key(lift, 5).key(lift2, 6)
      .to(plant, 2, 2, (x) => x * x).mark('form').key(plant, 30).to(G, 4, 5, easeInOut).key(G, 6);
    const hold = S({ b: [0, 1, 0, 0, 1], af: [3, 2, 5, 1], ab: [2, 2, 4, 2], w: { a: -88, glow: 1 }, eyes: 'closed' }, G);
    a.recast = breathe(hold, S({ b: [0, 2, 0, 0, 1], af: [3, 3, 5, 2], ab: [2, 3, 4, 3] }, hold), 8, 4);
    return { anims: a, stance: G, carry: { w: { a: -112, hand: 'b', glow: 0 }, arm: [-1, 4, -2, 7] } }; // carried: leant back over your shoulder
  }

  const BUILDERS = { fighter, 'sword-holder': sword, archer, mage };
  const libs = new Map();

  /** Another library built from the same parts (the facility guards): builder() -> { anims, stance }. */
  function register(id, builder) {
    BUILDERS[id] = builder;
    libs.delete(id);
  }

  /** The animation library for a class (shared poses included). */
  function forClass(classId) {
    let lib = libs.get(classId);
    if (!lib) {
      const { anims, stance, carry } = (BUILDERS[classId] || fighter)();
      lib = Object.assign(common(stance, carry), anims);
      libs.set(classId, lib);
    }
    return lib;
  }

  /** Resolve a spec into a characters.js pose for a build. */
  function toPose(spec, b) {
    const r = Math.round;
    const p = NT.Characters.basePose(b);
    p.ux = r(spec.b[0]);
    p.uy = r(spec.b[1]);
    p.lean = r(spec.b[2]);
    p.headDx = r(spec.b[3]);
    p.headDy = r(spec.b[4]);
    p.arms.front = { elbow: [b.cx + r(spec.af[0]), b.shoulderY + r(spec.af[1])], hand: [b.cx + r(spec.af[2]), b.shoulderY + r(spec.af[3])] };
    p.arms.back = { elbow: [b.cx + r(spec.ab[0]), b.shoulderY + r(spec.ab[1])], hand: [b.cx + r(spec.ab[2]), b.shoulderY + r(spec.ab[3])] };
    p.legs.front = { knee: [b.cx + r(spec.lf[0]), b.kneeY + r(spec.lf[1])], ankle: [b.cx + r(spec.lf[2]), b.groundY - 1 + r(spec.lf[3])] };
    p.legs.back = { knee: [b.cx + r(spec.lb[0]), b.kneeY + r(spec.lb[1])], ankle: [b.cx + r(spec.lb[2]), b.groundY - 1 + r(spec.lb[3])] };
    p.eyes = spec.eyes || 'open';
    p.turn = spec.turn || 0;
    if (spec.back) p.back = true; // (seen from behind: js/art/hero-back.js)
    if (spec.claws) p.claws = true;
    p.weapon = spec.w ? Object.assign({ hand: 'f' }, spec.w, { a: r(spec.w.a || 0) }) : null;
    p.item = spec.item || null;
    if (spec.mouth) p.mouth = spec.mouth;
    if (spec.tears) p.tears = spec.tears;
    if (spec.palms) p.palms = spec.palms;
    if (spec.kid) p.kid = spec.kid;
    return p;
  }

  NT.HeroAnims = {
    forClass, toPose, S, mix, Anim, withLegs, register,
    // the building blocks, for other libraries
    legTo, walkCycle, runCycle, breathe, searching, swingArm, easeOut, easeInOut, onFloor, common, HIP_Y, FOOT_Y,
  };
})(window.NT);
