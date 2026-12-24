/*
 * The spies round the back of the elven kingdom (js/game/states/backwoods-state.js): all in black, hoods up, black
 * cloths over their faces - all you ever see of any of them is the eyes. On the same rig as the player
 * (js/art/hero-rig.js).
 *
 * The two who had ellia (their heads for the dialogue box are in js/art/spy-portraits.js):
 *
 *   one   broad, heavy brows, amber eyes, a nick through one eyebrow. Has his doubts ("you sure you think the boss would
 *         want this one?"). The one with the knife out: gets your arrow in that arm
 *   two   lean, pale eyes, narrow ones. Does the deciding. Gets the other arrow, in the shoulder
 *
 *   their animations: idle (weight low, hands ready), creep, talk, think, shrug, point, nod, grab, hold (somebody small,
 *   under one arm), holdTalk, holdJolt, shove, knifeOut, knife (it's out), knifeWalk, knifeReach, knifeRaise, armHit (the
 *   arm flung up, the knife gone), hurt (bent over it), hurtLook, jolt (where did that come from?), rage (a step at you,
 *   the knife out), shoulderHit, hurtShoulder, shoulderLook, backOff (a step at a time, hands off everything), flee
 *
 * And the rest of them, out in the forest after you from then on (js/game/play/spy-foes.js: FOES, a few of each kind, no
 * two with the same eyes): blade (a dark red scarf, a knife) and thrower (a dark green one, a strap of throwing knives).
 *
 *   both      idle (down low, the knife up), walk, run (arms streaming out behind), drop (out of a tree, on to you), land,
 *             jumpUp, jumpFall, taunt, flail, collapse
 *   blade     wind, lunge ('hit', 'hitEnd'), wind2, slash (up through you, after it: 'hit', 'hitEnd'), hopBack, duck (under
 *             an arrow)
 *   thrower   wind, toss ('go'), windFan, fan (three at once: 'go'), flip (over backwards, out of your way)
 *
 * NT.Spies: LOOKS, NAME, IDS, FOES, foe(kind, n) (its rig), rig(id), arrowAt(id, anim) - where your arrow's stuck in him, by what he's doing: [out in
 *           front of his feet, up from them]
 */
(function (NT) {
  'use strict';

  const H = NT.HeroAnims;
  const { S, mix, Anim, breathe, walkCycle, runCycle, swingArm, easeOut, easeInOut } = H;

  const LOOKS = {
    one: {
      build: 'broad', skin: '#8f6b58', hair: '#1a171d', hairStyle: 'none', eyeColor: '#ffc44e', brows: true,
      hat: 'hood', hatColor: '#26262f', hatBand: '#3a3a48', mask: 'cloth',
      top: '#262630', top2: '#1c1c24', topStyle: 'shirt', strap: '#4a4a5a', cape: '#1c1c25',
      bottom: '#20202a', shoes: '#15151c', belt: '#4a4a5a', weapon: 'spyKnife',
    },
    two: {
      build: 'tall', skin: '#b08d7c', hair: '#1a171d', hairStyle: 'none', eyeColor: '#c4f0ff',
      hat: 'hood', hatColor: '#22232e', hatBand: '#3a3a48', mask: 'cloth',
      top: '#22232d', top2: '#22232d', topStyle: 'longTunic', scarf: '#2e2f3c',
      bottom: '#1c1d26', shoes: '#13131a', belt: '#5a5a6c', weapon: 'spyKnife',
    },
  };
  const NAME = 'spy';
  const IDS = ['one', 'two'];

  function spy(lean) {
    const a = {};
    // weight low, hands ready, always half a step from moving
    const V = S({ b: [0, 1, 2 + lean, 0, 1], af: [2, 4, 5, 6], ab: [1, 4, 3, 7], lf: [3, -1, 4, 0], lb: [-2, 0, -4, 0], w: null });
    const V2 = S({ b: [0, 2, 2 + lean, 0, 1], af: [2, 5, 5, 7] }, V);
    a.idle = breathe(V, V2, 14, 8);
    const creep = walkCycle(V);
    creep.frames.forEach((f) => { f.t = 6; });
    creep.ticks = 48;
    a.creep = creep;
    const t1 = S({ af: [3, 3, 6, 3] }, V), t2 = S({ af: [3, 2, 7, 1], b: [0, 1, 1 + lean, 0, 0] }, V);
    a.talk = new Anim(true).key(t1, 13).key(mix(t1, t2, 0.5), 4).key(t2, 13).key(mix(t2, t1, 0.5), 4);
    const th = S({ b: [0, 1, 0, 0, 1], af: [3, 2, 4, -2] }, V);
    a.think = new Anim(true).key(th, 30).key(S({ b: [0, 1, 0, 0, 2] }, th), 14);
    const sh = S({ b: [0, 0, -1, 0, 0], af: [3, 3, 7, 1], ab: [-2, 3, -5, 2] }, V);
    a.shrug = new Anim().key(mix(V, sh, 0.5), 3).key(sh, 60);
    const pt = S({ b: [1, 1, 2 + lean, 0, 0], af: [3, 2, 9, 2] }, V);
    a.point = new Anim().key(mix(V, pt, 0.5), 3).key(pt, 60);
    a.nod = new Anim().key(V, 4).key(S({ b: [0, 1, 2, 0, 2] }, V), 7).key(V, 6).key(S({ b: [0, 1, 2, 0, 2] }, V), 7).key(V, 60);
    // at somebody small: both arms out, down low; and up with them, one arm round the middle of them
    const grab = S({ b: [2, 4, 5, 1, 0], af: [4, 3, 9, 5], ab: [3, 3, 8, 4], lf: [6, -2, 7, 0], lb: [-2, 0, -6, 0] }, V);
    a.grab = new Anim().key(mix(V, grab, 0.5), 3).key(grab, 60);
    const hold = S({ b: [-1, 1, -2, 0, 0], af: [4, 4, 7, 6], ab: [3, 3, 6, 3], lf: [3, 0, 4, 0], lb: [-2, 0, -5, 0] }, V);
    a.hold = new Anim(true).key(hold, 16).key(S({ b: [-1, 2, -2, 0, 0], af: [4, 5, 7, 7] }, hold), 9);
    a.holdTalk = new Anim(true).key(hold, 10).key(S({ b: [-1, 1, -2, 0, 1] }, hold), 6).key(S({ b: [-1, 1, -1, 1, 0] }, hold), 10).key(hold, 6);
    a.holdJolt = new Anim().key(S({ b: [-2, -1, -4, 0, -1], eyes: 'wide' }, hold), 6).key(S({ b: [-1, 1, -3, 0, -1], eyes: 'wide' }, hold), 60);
    // out of the way, you: a shove with both hands
    const shove = S({ b: [2, 1, 4, 0, 0], af: [4, 1, 9, 0], ab: [3, 2, 8, 2], lf: [5, -1, 7, 0], lb: [-3, 0, -6, 0] }, V);
    a.shove = new Anim().key(S({ b: [-1, 1, 0, 0, 0], af: [1, 2, 4, 1], ab: [0, 2, 3, 2] }, V), 4).key(shove, 12).to(V, 4, 4, easeOut).key(V, 60);
    // the knife: out of the back of his belt, and up
    const back = S({ b: [0, 1, 1, 0, 1], af: [-2, 4, -4, 6] }, V), kn = S({ b: [0, 1, 2, 0, 0], af: [3, 3, 6, 1], w: { a: -58, hand: 'f' } }, V);
    a.knifeOut = new Anim().key(mix(V, back, 0.6), 4).key(back, 7).mark('out').key(S({ w: { a: -20, hand: 'f' } }, mix(back, kn, 0.6)), 3).key(kn, 60);
    a.knife = breathe(kn, S({ b: [0, 2, 2, 0, 0], af: [3, 4, 6, 2] }, kn), 12, 7);
    a.knifeWalk = walkCycle(kn);
    const kr = S({ b: [1, 1, 3, 0, 0], af: [4, 1, 9, -1], w: { a: -24, hand: 'f' } }, kn);
    a.knifeReach = new Anim().key(mix(kn, kr, 0.5), 5).key(kr, 60);
    // hold of it with his other hand, and back with the knife: his elbow out behind him (that's the arm your arrow's in)
    const kb = S({ b: [0, 1, 0, 0, 0], af: [-4, -1, -5, -6], ab: [4, 1, 9, 0], w: { a: -36, hand: 'f' } }, kn);
    a.knifeRaise = new Anim().key(mix(kr, kb, 0.5), 5).key(kb, 60);
    // your arrow: the arm flung up, the knife gone out of it; then bent over it, holding on to it
    const ah = S({ b: [-2, -1, -4, -1, -2], af: [2, -3, 6, -8], ab: [-1, 1, -4, 0], lf: [1, -1, 3, 0], lb: [-3, 0, -6, 0], eyes: 'wide', w: null }, V);
    const hu = S({ b: [-1, 3, 4, 1, 3], af: [3, 4, 4, 7], ab: [3, 4, 5, 5], lf: [4, -1, 5, 0], lb: [-2, 0, -5, 0], eyes: 'closed', w: null }, V);
    a.armHit = new Anim().key(ah, 9).to(hu, 3, 4, easeOut).key(hu, 60);
    a.hurt = new Anim(true).key(hu, 12).key(S({ b: [-1, 4, 4, 1, 3] }, hu), 8);
    a.hurtLook = new Anim(true).key(S({ b: [-1, 2, 1, 0, 0], eyes: 'wide' }, hu), 40).key(S({ b: [-1, 3, 1, 0, 0], eyes: 'wide' }, hu), 14);
    // where did that come from? This way, that way
    const jo = S({ b: [-1, -2, -3, 0, -1], af: [3, 1, 6, 0], ab: [-2, 2, -4, 2], lf: [3, -2, 4, -1], lb: [-2, -1, -4, -1], eyes: 'wide' }, V);
    a.jolt = new Anim().key(jo, 6).key(S({ b: [0, 1, 0, 0, -1], af: [2, 3, 5, 4], eyes: 'wide' }, V), 60);
    // "why you little...": a step at you, the knife out, up over his shoulder
    const ra = S({ b: [1, 1, 4, 0, -1], af: [2, -2, 3, -7], ab: [3, 2, 7, 1], lf: [5, -1, 7, 0], lb: [-3, 0, -7, 0], w: { a: -40, hand: 'f' }, eyes: 'wide' }, V);
    a.rage = new Anim().key(mix(V, ra, 0.5), 4).key(ra, 60);
    // ...and the other arrow: round he goes with it
    const sx = S({ b: [-3, -1, -5, -1, -2], af: [-1, 0, -4, -3], ab: [2, 1, 5, -2], lf: [1, -1, 3, 0], lb: [-4, 0, -8, 0], eyes: 'wide', w: null }, V);
    const hs = S({ b: [-1, 2, 2, 0, 2], af: [2, 5, 3, 8], ab: [3, 2, 3, 1], lf: [4, -1, 5, 0], lb: [-2, 0, -5, 0], eyes: 'closed', w: null }, V);
    a.shoulderHit = new Anim().key(sx, 10).to(hs, 3, 4, easeOut).key(hs, 60);
    a.hurtShoulder = new Anim(true).key(hs, 12).key(S({ b: [-1, 3, 2, 0, 2] }, hs), 8);
    a.shoulderLook = new Anim(true).key(S({ b: [-1, 1, 0, 0, 0], eyes: 'wide' }, hs), 40).key(S({ b: [-1, 2, 0, 0, 0], eyes: 'wide' }, hs), 14);
    // away, backwards, holding on to it; then turned round and running
    const bo = walkCycle(S({ b: [-1, 1, -1, 0, 0], eyes: 'wide' }, hs));
    bo.frames.reverse();
    a.backOff = bo;
    a.flee = runCycle(S({ eyes: 'open' }, hs), { lean: 3, t: 3, arms: (near, far) => ({ af: [3, 4, 4, 6], ab: swingArm(far, [2, 3, 3, 3], [3, 3, 4, 3], [3, 3, 5, 3]) }) });
    return { anims: a, stance: V };
  }
  H.register('spyOne', () => spy(0));
  H.register('spyTwo', () => spy(-1));
  const LIBS = { one: 'spyOne', two: 'spyTwo' };

  // --- the rest of them ---------------------------------------------------------------------------

  const DARK = { hair: '#1a171d', hairStyle: 'none', hat: 'hood', hatColor: '#24242e', hatBand: '#3a3a48', mask: 'cloth', top: '#262630', top2: '#1c1c24', bottom: '#1e1e28', shoes: '#14141b' };
  const BLADE = { topStyle: 'shirt', scarf: '#8a2436', belt: '#6a2030', weapon: 'spyKnife' }, THROWER = { topStyle: 'longTunic', scarf: '#1f6a5c', strap: '#b8c2d0', belt: '#1c5046', weapon: 'spyKnife' };
  const look = (...parts) => Object.assign({}, DARK, ...parts);
  const FOES = {
    blade: [
      look(BLADE, { build: 'normal', skin: '#a07a64', eyeColor: '#ff9a4e', brows: true }),
      look(BLADE, { build: 'broad', skin: '#6e4c3c', eyeColor: '#f4e04e', brows: true, cape: '#1c1c25' }),
      look(BLADE, { build: 'slender', skin: '#d8b49e', eyeColor: '#d49aff', lashes: true }),
    ],
    thrower: [
      look(THROWER, { build: 'normal', skin: '#c29a82', eyeColor: '#7affb0' }),
      look(THROWER, { build: 'slender', skin: '#7e5a48', eyeColor: '#7ad8ff', lashes: true }),
    ],
  };

  // a few throwing knives, fanned out in the hand
  NT.Characters.ITEMS.throwKnives = { ax: 1, ay: 4, rows: NT.Sprite.rows(`
    ..w..w
    w..w.s
    .w.ss.
    .sgs..
    .gg...
  `), map: { w: '#eef4fc', s: '#9aa4b6', g: '#2c2c38' } };

  /** What they've all got in common, stood the way `V` does. */
  function sneak(V, wOut) {
    const a = {};
    a.idle = breathe(V, S({ b: [V.b[0], V.b[1] + 1, V.b[2], V.b[3], V.b[4]] }, V), 11, 6);
    a.walk = walkCycle(V);
    // (flat out: right down low, both arms streaming out behind)
    a.run = runCycle(V, { lean: 6, t: 3, arms: (near, far, i) => ({ af: [-3, 2, -8, i % 4 < 2 ? 1 : 2], ab: [-4, 1, -9, i % 4 < 2 ? 0 : -1] }), weapon: wOut ? () => ({ a: 172, hand: 'f' }) : null });
    const up = S({ b: [1, -1, 3, 0, -1], af: [-2, 0, -5, -3], ab: [-3, 1, -7, -1], lf: [4, -3, 3, -3], lb: [0, -2, -2, -1], w: wOut ? { a: -150, hand: 'f' } : null }, V);
    a.jumpUp = new Anim().key(up, 60);
    a.jumpFall = new Anim().key(S({ b: [1, 0, 2, 0, 0], af: [1, -3, 3, -7], ab: [-3, 0, -6, -3], lf: [3, -2, 4, -1], lb: [-1, -1, -3, 0], w: wOut ? { a: -70, hand: 'f' } : null }, up), 60);
    // out of a tree, on to you: knees up, the knife in both hands, right up over the head
    a.drop = new Anim().key(S({ b: [0, -1, 1, 0, 1], af: [2, -4, 2, -9], ab: [0, -4, 1, -9], lf: [4, -3, 3, -3], lb: [1, -3, -1, -2], w: wOut ? { a: 60, hand: 'f' } : null, eyes: 'wide' }, V), 60);
    // ...and down on the one knee, a hand to the ground
    const down = S({ b: [1, 6, 5, 1, 1], af: [4, 4, 7, 10], ab: [-3, 1, -7, -2], lf: [6, -2, 6, 0], lb: [-1, 3, -6, 0], w: wOut ? { a: -160, hand: 'b' } : null, eyes: 'half' }, V);
    a.land = new Anim().key(down, 12).to(V, 4, 3, easeOut).key(V, 30);
    // come on, then: two fingers
    const t1 = S({ b: [0, 0, 0, 0, -1], ab: [4, 2, 8, 0], af: [-2, 4, -4, 6], w: wOut ? { a: 130, hand: 'f' } : null }, V);
    a.taunt = new Anim().key(mix(V, t1, 0.5), 3).key(t1, 7).key(S({ ab: [4, 1, 7, -3] }, t1), 6).key(t1, 6).key(S({ ab: [4, 1, 7, -3] }, t1), 8).key(V, 20);
    const fl = S({ b: [0, -1, -3, -1, 0], af: [2, 0, 5, -4], ab: [-2, 1, -6, -2], lf: [4, -3, 6, -2], lb: [-1, -1, -4, 1], eyes: 'closed', w: null }, V);
    a.flail = new Anim(true).key(fl, 5).key(S({ af: [2, 1, 6, -1], ab: [-2, 0, -5, -5], lf: [3, -2, 4, 0], lb: [-1, -2, -5, -1] }, fl), 5);
    const kneel = S({ b: [0, 5, 2, 1, 2], af: [3, 4, 2, 5], ab: [-1, 4, -2, 9], lf: [4, 3, 0, 0], lb: [1, 4, -4, 0], eyes: 'half', w: null }, V);
    a.collapse = new Anim().key(S({ b: [-2, 0, -4, -1, -1], af: [2, 0, 5, -3], ab: [-2, 1, -5, 0], eyes: 'wide', w: null }, V), 7).to(kneel, 3, 4, easeOut).key(kneel, 18).key(S({ b: [0, 6, 3, 1, 3], eyes: 'closed' }, kneel), 120);
    return a;
  }

  H.register('spyBlade', () => {
    const V = S({ b: [0, 2, 3, 0, 0], af: [3, 3, 6, 0], ab: [3, 3, 6, 4], lf: [4, -1, 5, 0], lb: [-3, 0, -5, 0], w: { a: -50, hand: 'f' } });
    const a = sneak(V, true);
    // right down, the knife back behind the hip; and out of it, flat, the length of the lunge
    const wind = S({ b: [-2, 4, 2, 0, 0], af: [-3, 3, -7, 3], ab: [4, 1, 8, 0], lf: [4, -2, 5, 0], lb: [-4, 1, -7, 0], w: { a: 165 }, eyes: 'wide' }, V);
    const hit = S({ b: [4, 4, 7, 1, 0], af: [5, 1, 11, 1], ab: [-2, 1, -6, -1], lf: [8, -2, 10, 0], lb: [-3, 1, -10, 0], w: { a: 4 }, eyes: 'open' }, V);
    a.wind = new Anim().key(mix(V, wind, 0.5), 3).key(wind, 60);
    a.lunge = new Anim().key(mix(wind, hit, 0.5), 2).mark('hit').key(hit, 11).mark('hitEnd').key(S({ b: [4, 5, 6, 1, 1], af: [5, 3, 10, 5], w: { a: 30 } }, hit), 7).to(V, 3, 4);
    // ...and back up through you, off the end of it
    const wind2 = S({ b: [2, 4, 5, 1, 1], af: [2, 5, 3, 10], ab: [-2, 2, -5, 2], lf: [5, -1, 6, 0], lb: [-3, 0, -6, 0], w: { a: 60 } }, V);
    const up = S({ b: [3, 0, 1, 0, -1], af: [4, -2, 8, -8], ab: [-3, 3, -6, 5], lf: [5, -1, 6, 0], lb: [-3, 0, -6, 0], w: { a: -62 }, eyes: 'wide' }, V);
    a.wind2 = new Anim().key(mix(V, wind2, 0.6), 2).key(wind2, 60);
    a.slash = new Anim().key(mix(wind2, up, 0.45), 2).mark('hit').key(up, 6).mark('hitEnd').key(S({ b: [2, 1, 0, 0, 0], w: { a: -90 } }, up), 6).to(V, 3, 4);
    // off out of reach again: both feet, backwards, low
    a.hopBack = new Anim().key(S({ b: [-2, 2, 0, 0, 0], af: [3, 2, 7, 0], ab: [-3, 1, -6, -1], lf: [5, -3, 7, -2], lb: [0, -2, 1, -1], w: { a: -40 } }, V), 60);
    // under an arrow: all the way down, a hand on the ground, looking up at it going by
    a.duck = new Anim().key(S({ b: [1, 7, 5, 2, 0], af: [-2, 3, -5, 1], ab: [4, 4, 7, 9], lf: [7, -3, 6, 0], lb: [0, 1, -6, 0], w: { a: -150 }, eyes: 'wide' }, V), 60);
    return { anims: a, stance: V };
  });

  H.register('spyThrower', () => {
    const V = S({ b: [0, 1, 1, 0, 0], af: [2, 4, 4, 6], ab: [3, 3, 6, 2], lf: [3, 0, 4, 0], lb: [-2, 0, -4, 0], w: null, item: 'throwKnives' });
    const a = sneak(V, false);
    // one: back past the ear, and at you
    const wind = S({ b: [-1, 1, -3, 0, 0], af: [-2, -1, -4, -5], ab: [4, 1, 8, 0], lf: [3, 0, 5, 0], lb: [-3, 0, -5, 0] }, V);
    const go = S({ b: [3, 2, 5, 1, 0], af: [5, 0, 11, -1], ab: [-2, 2, -6, 3], lf: [6, -1, 8, 0], lb: [-3, 0, -7, 0], item: null }, V);
    a.wind = new Anim().key(mix(V, wind, 0.5), 4).key(wind, 60);
    a.toss = new Anim().key(mix(wind, go, 0.5), 2).mark('go').key(go, 9).to(S({ item: null }, V), 3, 4).key(V, 4);
    // three: right round, down low, his arm across himself - and flung out flat
    const windF = S({ b: [0, 4, -1, -1, 1], af: [-3, 3, -8, 2], ab: [3, 2, 7, 1], lf: [4, -2, 6, 0], lb: [-4, 1, -7, 0], eyes: 'wide' }, V);
    const goF = S({ b: [2, 3, 4, 1, 0], af: [6, 1, 12, 1], ab: [-4, 1, -8, -1], lf: [6, -2, 8, 0], lb: [-4, 0, -8, 0], item: null }, V);
    a.windFan = new Anim().key(mix(V, windF, 0.5), 4).key(windF, 60);
    a.fan = new Anim().key(mix(windF, goF, 0.5), 2).mark('go').key(goF, 12).to(S({ item: null }, V), 3, 4).key(V, 4);
    // out of your way: a hand down, and over backwards
    const tuck = S({ b: [0, 4, 3, 1, 2], af: [4, 2, 6, 5], ab: [3, 2, 5, 5], lf: [5, -4, 3, -3], lb: [3, -3, 1, -2], item: null }, V);
    a.flip = new Anim().key(S({ b: [-1, 3, -2, 0, 0], af: [3, -2, 5, -6], ab: [-2, 1, -5, 3], item: null }, V), 4).key(S({ rot: 3 }, tuck), 4).key(S({ rot: 2 }, tuck), 5).key(S({ rot: 1 }, tuck), 4).key(tuck, 60);
    return { anims: a, stance: V };
  });

  const foeRigs = {};
  /** The rig of one of the forest's (kind: 'blade' | 'thrower'; n: which of them). */
  function foe(kind, n = 0) {
    const i = n % FOES[kind].length, key = kind + i;
    if (!foeRigs[key]) foeRigs[key] = NT.HeroRig.forActor(FOES[kind][i], H.forClass(kind === 'blade' ? 'spyBlade' : 'spyThrower'));
    return foeRigs[key];
  }

  const rigs = {};
  /** The rig for one of them ('one' | 'two'). */
  function rig(id) {
    if (!rigs[id]) rigs[id] = NT.HeroRig.forActor(LOOKS[id], H.forClass(LIBS[id]));
    return rigs[id];
  }

  // where your arrow is in each of them, by what he's doing (he's facing right; it's gone in from in front, or behind)
  const ARROW = {
    one: { armHit: [7, 27], hurt: [4, 17], hurtLook: [3, 19], backOff: [3, 18], flee: [4, 18] },
    two: { shoulderHit: [-1, 24], hurtShoulder: [3, 21], shoulderLook: [2, 22], backOff: [2, 22], flee: [4, 21] },
  };
  const arrowAt = (id, anim) => ARROW[id][anim] || ARROW[id].backOff;

  NT.Spies = { LOOKS, NAME, IDS, FOES, foe, rig, arrowAt };
})(window.NT);
