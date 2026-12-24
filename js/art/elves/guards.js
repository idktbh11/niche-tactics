/*
 * The elven kingdom's guards (js/game/states/kingdom-state.js), in the world: on the same rig as the
 * player, koa and draxal (js/art/hero-rig.js), each a look and an animation library of their own. Elves,
 * all of them (long pointed ears out through their hair), and no two alike:
 *
 *   g1  the old hand: tall, straight-backed, chin up. Silver hair down his back out of an officer's helm
 *       (its ridge swept up into a crest of gold leaves), a neat silver beard on his chin, a steel-green
 *       plate edged in gold with a pauldron, the kingdom's green down the front of him and a green cape;
 *       a long glaive with a leaf of a blade on it, held upright out in front of him. Does the talking.
 *         idle, walk (measured), talk, explain (a finger up), point, nod, alert (the glaive comes down),
 *         shout, run (the glaive out in front), pounce (at you, off the ground, the glaive over his head),
 *         pileSit (sat on top of what they landed on, straight as a post)
 *   g2  the new one: slight, eager, can't keep still. Copper hair sticking out every which way under a
 *       plain round cap of a helm a size too big for him, mail under a lighter green, no gold; a plain
 *       spear, held at a bit of an angle.
 *         idle (shifting about), walk (a bounce in it), talk, salute ("roger that"), alert (a jump - he
 *         nearly drops it), shout (pointing, up on his toes), run, pounce (flat out through the air: he does
 *         drop it, this time - loose()), pileOn (face down across what he landed on, hanging on)
 *   g3  the big one: broad as a door, dark-skinned, his hair cropped to nothing but a knot on top, a short
 *       black beard, a gold ring in his ear. Dark steel, gold-edged, a big pauldron; a halberd, held across
 *       him in both hands. Comes in through the training grounds' door.
 *         idle (breathing hard), walk (heavy), pound (on the door), bash (shoulder first, through it),
 *         handsUp (the halberd levelled at you), shout, run, pounce (at your back, arms out, the halberd
 *         let go of), pin (down on one knee, on your back), cuffing (at your wrists), hold (stood behind you,
 *         a hand on your shoulder and one on the cuffs), march (off with you), rattle (the gate's bars),
 *         shakeFist
 *
 * The two in the street go and look for you, too: wonder, peer (over what you might be behind), tryDoor, shrug
 * (NT.HeroAnims.searching). Their portraits are in js/art/elves/guard-portraits.js.
 *
 * NT.ElfGuards: LOOKS, rig(id), NAME, IDS, loose(weapon) (a weapon on its own, let go of: lying flat)
 */
(function (NT) {
  'use strict';

  const H = NT.HeroAnims;
  const { S, mix, Anim, breathe, searching, walkCycle, runCycle, swingArm, easeOut, easeInOut } = H;
  const TAU = Math.PI * 2;

  const LOOKS = {
    g1: {
      build: 'tall', elf: true, skin: '#ecccae', hair: '#d6dae4', hairStyle: 'flowing', eyeColor: '#26342c', brows: true,
      facial: 'goatee', facialColor: '#b4b9c6',
      hat: 'elfCrest', hatColor: '#7d958a', hatBand: '#e4be4e',
      top: '#839a8e', top2: '#2e5c3a', topStyle: 'elfPlate', trim: '#e4be4e', pauldron: true, cape: '#27482f',
      bottom: '#38483c', shoes: '#4c3a28', belt: '#5c3e24',
      weapon: 'elfGlaive',
    },
    g2: {
      build: 'slender', elf: true, skin: '#f2cda6', hair: '#d4702c', hairStyle: 'messy', eyeColor: '#5c3410',
      hat: 'elfCap', hatColor: '#97a3a8', hatBand: '#d2ae4a',
      top: '#8d969c', top2: '#4f8c4a', topStyle: 'elfPlate', scarf: '#cfd86a',
      bottom: '#4a5a44', shoes: '#5c4430', belt: '#6a4a2c',
      weapon: 'elfSpear',
    },
    g3: {
      build: 'broad', elf: true, skin: '#8e5c3e', hair: '#17131b', hairStyle: 'topknot', eyeColor: '#120804', brows: true,
      facial: 'jaw', facialColor: '#1d171f', earring: '#e8c04c', cord: '#c8a040',
      top: '#4d5566', top2: '#234030', topStyle: 'elfPlate', trim: '#d8b450', pauldron: true,
      bottom: '#2a2f3a', shoes: '#2a2018', belt: '#3a2a1e',
      weapon: 'elfHalberd',
    },
  };
  const NAME = 'elf guard';
  const IDS = ['g1', 'g2', 'g3'];

  /** A walk cycle with the free (front) arm swinging a little: back, middle, forward. */
  function swinging(walk, back, mid, fwd) {
    walk.frames.forEach((f, i) => { f.spec.af = swingArm(Math.cos((i / 8) * TAU), back, mid, fwd); });
    return walk;
  }

  // --- g1: the old hand ---------------------------------------------------------------------------

  function g1() {
    // at attention: chest out, chin up, the glaive upright out in front of him in his far hand
    const V = S({ b: [0, 0, -1, 0, -1], af: [1, 4, 2, 8], ab: [3, 4, 6, 5], lf: [1, 0, 2, 0], lb: [-1, 0, -2, 0], w: { a: -90, hand: 'b' } });
    const V2 = S({ b: [0, 1, -1, 0, -1], af: [1, 5, 2, 9], ab: [3, 5, 6, 6] }, V);
    const a = {};
    a.idle = breathe(V, V2, 18, 10);
    a.walk = swinging(walkCycle(V), [-1, 4, -2, 8], [1, 4, 2, 8], [2, 4, 4, 7]);
    // talking: the free hand out, palm up, going; "...yeah?": a finger up
    const t1 = S({ af: [3, 3, 6, 3] }, V), t2 = S({ af: [3, 2, 7, 1], b: [0, 0, -1, 0, 0] }, V);
    a.talk = new Anim(true).key(t1, 16).key(mix(t1, t2, 0.5), 4).key(t2, 16).key(mix(t2, t1, 0.5), 4);
    const ex = S({ af: [2, 1, 4, -4] }, V);
    a.explain = new Anim(true).key(ex, 18).key(S({ af: [2, 1, 5, -4] }, ex), 8);
    const pt = S({ b: [1, 0, 0, 0, -1], af: [3, 2, 9, 2] }, V);
    a.point = new Anim().key(mix(V, pt, 0.5), 3).key(pt, 60);
    a.nod = new Anim().key(V, 4).key(S({ b: [0, 0, -1, 0, 1] }, V), 6).key(V, 6).key(S({ b: [0, 0, -1, 0, 1] }, V), 6).key(V, 60);
    // seen you: a jolt, and the glaive comes down level at you
    const jolt = S({ b: [0, -2, -2, 0, -2], af: [2, 2, 5, 0], ab: [3, 2, 7, 3], w: { a: -45, hand: 'b' }, eyes: 'wide' }, V);
    const level = S({ b: [1, 1, 2, 0, 0], af: [3, 3, 7, 3], ab: [2, 3, 5, 4], lf: [4, 0, 5, 0], lb: [-3, 0, -5, 0], w: { a: -5, hand: 'b' }, eyes: 'open' }, V);
    a.alert = new Anim().key(jolt, 5).key(mix(jolt, level, 0.5), 3).key(level, 60);
    a.ready = breathe(level, S({ b: [1, 2, 2, 0, 0] }, level), 12, 6);
    // "get him!": leant in, a hand flung out at you
    const yell = S({ b: [1, 0, 3, 0, 0], af: [3, 1, 9, -1], mouth: 'open' }, level);
    a.shout = new Anim(true).key(yell, 8).key(S({ b: [1, 1, 3, 0, 0], mouth: null }, yell), 6);
    a.run = runCycle(level, { lean: 3, t: 3, arms: (near) => ({ af: swingArm(near, [0, 4, -2, 6], [2, 3, 5, 4], [3, 2, 7, 2]), ab: [2, 3, 5, 4] }), weapon: () => ({ a: -5, hand: 'b' }) });
    // at you, off the ground: knees up, the glaive over his head in both hands; and what he comes down on, sat on top
    // of it with his back straight and his glaive upright, as if he'd been there all along
    const up = S({ b: [0, -1, 1, 0, 0], af: [3, -4, 5, -9], ab: [0, -4, -2, -9], lf: [5, -5, 4, -3], lb: [2, -4, 0, -2], w: { a: 0, hand: 'b' }, eyes: 'wide', mouth: 'open' }, level);
    a.pounce = new Anim().key(mix(level, up, 0.5), 3).key(up, 14).key(S({ lf: [5, -5, 6, -4], lb: [2, -4, 2, -3] }, up), 60);
    const sat = S({ b: [0, 5, -1, 0, -1], af: [2, 4, 5, 7], ab: [2, 3, 5, 3], lf: [5, -2, 7, 3], lb: [4, -1, 5, 4], w: { a: -90, hand: 'b' }, eyes: 'open', mouth: null }, V);
    a.pileSit = new Anim(true).key(S({ b: [0, 6, 0, 0, 1], eyes: 'closed' }, sat), 6).key(sat, 40).key(S({ b: [0, 6, -1, 0, -1] }, sat), 30);
    Object.assign(a, searching(V));
    return { anims: a, stance: V };
  }

  // --- g2: the new one ----------------------------------------------------------------------------

  function g2() {
    const R0 = S({ b: [0, 0, 1, 0, 0], af: [1, 4, 2, 8], ab: [3, 4, 6, 5], lf: [2, 0, 2, 0], lb: [-1, 0, -2, 0], w: { a: -84, hand: 'b' } });
    // can't keep still: onto one foot and back
    const R1 = S({ b: [1, 0, 1, 0, 0], lf: [2, -1, 3, -1], w: { a: -80, hand: 'b' } }, R0);
    const a = {};
    a.idle = new Anim(true).key(R0, 30).to(R1, 3, 4, easeInOut).key(R1, 22).to(R0, 3, 4, easeInOut).key(R0, 14).key(S({ b: [0, 1, 1, 0, 0] }, R0), 6);
    // a bounce in his step
    a.walk = swinging(walkCycle(R0), [-1, 4, -3, 7], [1, 4, 2, 8], [3, 3, 5, 6]);
    a.walk.frames.forEach((f, i) => { if (i % 4 === 1) f.spec.b[1] -= 1; });
    const t1 = S({ af: [3, 3, 6, 2] }, R0), t2 = S({ af: [3, 3, 6, 4], b: [0, 1, 1, 0, 0] }, R0);
    a.talk = new Anim(true).key(t1, 10).key(t2, 10);
    // "roger that, mate": a snap of a salute
    const sal = S({ b: [0, -1, -1, 0, -1], af: [4, -2, 5, -9], lf: [1, 0, 1, 0], lb: [-1, 0, -1, 0], w: { a: -90, hand: 'b' } }, R0);
    a.salute = new Anim().key(mix(R0, sal, 0.5), 2).key(sal, 30).key(S({ b: [0, 0, -1, 0, -1] }, sal), 60);
    // seen you: a jump - the spear all over the place - then it's at you
    const jump = S({ b: [0, -3, -2, 0, -2], af: [2, 0, 4, -5], ab: [3, 2, 7, 0], lf: [3, -3, 3, -2], lb: [-2, -2, -3, -1], w: { a: -40, hand: 'b' }, eyes: 'wide' }, R0);
    const ready = S({ b: [1, 2, 2, 0, 0], af: [3, 3, 7, 4], ab: [2, 3, 5, 4], lf: [4, 0, 5, 0], lb: [-3, 0, -5, 0], w: { a: 0, hand: 'b' }, eyes: 'open' }, R0);
    a.alert = new Anim().key(jump, 6).key(mix(jump, ready, 0.5), 3).key(ready, 60);
    a.ready = new Anim(true).key(ready, 8).key(S({ b: [1, 1, 2, 0, 0] }, ready), 8);
    // "found one!": up on his toes, pointing
    const yell = S({ b: [1, -1, 1, 0, -1], af: [3, 0, 9, -3], lf: [3, -1, 4, -1], mouth: 'open' }, ready);
    a.shout = new Anim(true).key(yell, 6).key(S({ b: [1, 1, 2, 0, 0], mouth: null }, yell), 6);
    a.run = runCycle(ready, { lean: 3, t: 3, arms: (near) => ({ af: swingArm(near, [-1, 4, -3, 5], [2, 3, 5, 4], [3, 1, 7, 0]), ab: [2, 3, 5, 4] }), weapon: (w) => ({ a: Math.round(w * 4), hand: 'b' }) });
    // at you, off the ground: flat out through the air, arms and legs everywhere, his spear left behind; and face down
    // across what he landed on, hanging on to it, his feet kicking
    const dive = S({ b: [0, 0, 0, 0, 0], af: [3, -5, 5, -12], ab: [1, -5, 0, -12], lf: [1, 0, 3, 1], lb: [-1, 1, -3, 1], eyes: 'wide', mouth: 'open', tilt: -70, w: null }, ready);
    a.pounce = new Anim().key(S({ tilt: -35 }, mix(ready, dive, 0.6)), 4).key(dive, 5).key(S({ af: [2, -5, 2, -13], ab: [2, -5, 4, -12], lf: [1, 0, 1, 1], lb: [-1, 1, -1, 1], tilt: -80 }, dive), 5).key(dive, 5)
      .key(S({ af: [2, -5, 2, -13], ab: [2, -5, 4, -12], lf: [1, 0, 1, 1], lb: [-1, 1, -1, 1], tilt: -88 }, dive), 60);
    const across = S({ b: [0, 0, 0, 0, 0], af: [4, -2, 8, -5], ab: [3, 0, 7, -1], lf: [1, 0, 0, 1], lb: [-1, 1, -4, -1], eyes: 'closed', mouth: null, tilt: -90, w: null }, ready);
    a.pileOn = new Anim(true).key(across, 9).key(S({ lf: [1, 1, -3, -1], lb: [-1, 0, -1, 1] }, across), 9);
    Object.assign(a, searching(R0));
    return { anims: a, stance: R0 };
  }

  // --- g3: the big one ----------------------------------------------------------------------------

  function g3() {
    // feet wide, shoulders forward, the halberd across him in both hands
    const B = S({ b: [0, 1, 1, 0, 1], af: [3, 4, 6, 5], ab: [1, 4, 3, 7], lf: [3, 0, 4, 0], lb: [-2, 0, -4, 0], w: { a: -60, hand: 'f' } });
    const B2 = S({ b: [0, 2, 1, 0, 1], af: [3, 5, 6, 6], ab: [1, 5, 3, 8] }, B);
    const a = {};
    a.idle = breathe(B, B2, 12, 8);
    const walk = walkCycle(B);
    walk.frames.forEach((f, i) => { if (i % 4 === 0) f.spec.b[1] += 1; }); // (heavy on his feet)
    a.walk = walk;
    // at the door: the halberd up in the other hand, hammering on it with his fist
    const up = S({ b: [0, 0, -1, 0, 0], af: [3, -2, 5, -6], ab: [2, 4, 4, 6], w: { a: -90, hand: 'b' } }, B);
    const hit = S({ b: [1, 1, 2, 0, 1], af: [4, 1, 7, 1] }, up);
    a.pound = new Anim(true).key(up, 10).key(mix(up, hit, 0.6), 2).mark('hit').key(hit, 9);
    // ...then through it, shoulder first
    const brace = S({ b: [-1, 2, -2, 0, 1], af: [1, 2, 3, 4], ab: [0, 3, 2, 5], lf: [3, 0, 4, 0], lb: [-3, 0, -5, 0], w: { a: -100, hand: 'b' } }, B);
    const ram = S({ b: [3, 1, 4, 1, 1], af: [2, 1, 3, 2], ab: [1, 2, 3, 3], lf: [5, -1, 7, 0], lb: [-4, 0, -7, 0] }, brace);
    a.bash = new Anim().key(brace, 12).key(mix(brace, ram, 0.5), 2).mark('hit').key(ram, 14).to(B, 4, 4, easeOut).key(B, 60);
    // "hey, put your hands up!": the halberd levelled at you
    const aim = S({ b: [0, 1, -1, 0, 0], af: [3, 3, 7, 3], ab: [1, 3, 3, 4], lf: [4, 0, 5, 0], lb: [-3, 0, -5, 0], w: { a: -6, hand: 'f' } }, B);
    a.handsUp = new Anim().key(mix(B, aim, 0.5), 3).key(aim, 30).key(S({ b: [0, 2, -1, 0, 0] }, aim), 20).key(aim, 60);
    const yell = S({ b: [1, 1, 1, 0, 0], mouth: 'open' }, aim);
    a.shout = new Anim(true).key(yell, 7).key(S({ mouth: null }, yell), 5);
    a.run = runCycle(S({ w: { a: -40, hand: 'f' } }, B), { lean: 3, t: 3, arms: () => ({ af: [3, 3, 6, 4], ab: [1, 3, 3, 6] }), weapon: (w) => ({ a: -40 + Math.round(w * 6), hand: 'f' }) });
    // got you: off the ground at your back, both arms out, the halberd left behind; down on one knee on top of you, a hand
    // flat between your shoulders; both hands at your wrists. Then stood up behind you, a hand on your shoulder, the other
    // on the cuffs - and off with you, at a march
    const spring = S({ b: [2, 1, 4, 0, 0], af: [4, 0, 8, -3], ab: [3, 0, 6, -4], lf: [4, -1, 5, 0], lb: [-4, 0, -7, 0], w: null, eyes: 'wide', mouth: 'open' }, B);
    const leap = S({ b: [0, 0, 0, 0, 0], af: [4, -4, 7, -10], ab: [2, -5, 4, -12], lf: [1, 0, 3, 0], lb: [-1, 1, -4, 0], tilt: -58 }, spring);
    a.pounce = new Anim().key(spring, 4).key(leap, 8).key(S({ lf: [1, 0, 0, 1], lb: [-1, 1, -1, 1], tilt: -74 }, leap), 60);
    const pin = S({ b: [1, 5, 4, 1, 1], af: [4, 4, 8, 9], ab: [1, 4, 3, 9], lf: [5, -1, 5, 0], lb: [-1, 4, -5, 0], w: null, eyes: 'open', mouth: null }, B);
    a.pin = new Anim(true).key(pin, 8).key(S({ b: [1, 6, 4, 1, 1] }, pin), 8);
    const cuffing = S({ b: [1, 5, 4, 1, 3], af: [3, 5, 5, 10], ab: [2, 5, 4, 10] }, pin);
    a.cuffing = new Anim(true).key(cuffing, 7).key(S({ af: [3, 4, 6, 9], ab: [2, 5, 3, 10] }, cuffing), 7);
    const hold = S({ b: [0, 0, 2, 0, 1], af: [5, 1, 11, -1], ab: [3, 4, 5, 8], lf: [2, 0, 3, 0], lb: [-2, 0, -3, 0], w: null, eyes: 'open' }, B);
    a.hold = breathe(hold, S({ b: [0, 1, 1, 0, 1], af: [5, 2, 11, 0] }, hold), 12, 7);
    a.march = walkCycle(hold);
    // you're over the gate: at the bars, shaking them; and a fist up after you
    const bars = S({ b: [1, 1, 1, 0, 0], af: [4, 1, 8, -1], ab: [4, 0, 9, -3], w: null }, B);
    a.rattle = new Anim(true).key(bars, 4).key(S({ b: [3, 1, 3, 0, 0], af: [3, 1, 7, -1], ab: [3, 0, 8, -3] }, bars), 4);
    const fist = S({ b: [1, 0, 1, 0, 0], af: [6, 1, 10, -4], ab: [-2, 4, -6, 6], w: { a: -100, hand: 'b' } }, B); // (the halberd back out of the way)
    a.shakeFist = new Anim(true).key(fist, 6).key(S({ b: [0, 0, 0, 0, 0], af: [6, -1, 9, -8] }, fist), 6);
    return { anims: a, stance: B };
  }

  H.register('elfGuard1', g1);
  H.register('elfGuard2', g2);
  H.register('elfGuard3', g3);
  const LIBS = { g1: 'elfGuard1', g2: 'elfGuard2', g3: 'elfGuard3' };

  const rigs = {};
  /** The rig for one of them ('g1' | 'g2' | 'g3'). */
  function rig(id) {
    if (!rigs[id]) rigs[id] = NT.HeroRig.forActor(LOOKS[id], H.forClass(LIBS[id]));
    return rigs[id];
  }

  const lying = {};
  /** A weapon on its own (NT.Weapons' name for it), lying flat: somebody's let go of it (they needed both hands for you). */
  function loose(weapon) {
    if (!lying[weapon]) {
      const w = 64, h = 32, b = new NT.PixelBuffer(w, h), at = [20, 16], spec = { a: weapon.endsWith('Bow') ? 78 : 0, hand: 'f' };
      NT.Weapons.draw(b, weapon, spec, at, at);
      b.outline((c) => NT.Color.darkenInt(c, 0.3));
      NT.Weapons.draw(b, weapon, spec, at, at, true);
      // (just as much of it as there is)
      let x0 = w, y0 = h, x1 = 0, y1 = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (b.data[y * w + x]) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
      const c = NT.Sprite.canvas(Math.max(1, x1 - x0 + 1), Math.max(1, y1 - y0 + 1));
      c.getContext('2d').drawImage(b.toCanvas(), -x0, -y0);
      lying[weapon] = c;
    }
    return lying[weapon];
  }

  NT.ElfGuards = { LOOKS, IDS, NAME, rig, loose };
})(window.NT);
