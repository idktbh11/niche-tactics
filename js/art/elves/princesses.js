/*
 * Two of the elven kingdom's princesses, in the world (js/game/states/backwoods-state.js): on the same rig as the
 * player and the guards (js/art/hero-rig.js), each a look and an animation library of her own.
 *
 *   elysia   the third princess, and an archer. Blonde (it runs in the family), down to her hips, a braid round the crown
 *            of it, paler at the ends; a circlet of little green leaves with a pale stone in it; long ears, green eyes.
 *            An archer's dress: ivory, a green bodice laced up the front, gold at the hem and the waist, leggings and
 *            tall boots for the woods, a quiver at her hip. Her bow's white wood with a gold grip (out of her reach, to
 *            start with: it's lying in the grass - NT.ElfGuards.loose('elfBow'))
 *              with nothing in her hands: guard (an arm out either side of her: nobody's getting past), lunge, shoved
 *              (over she goes), down (sat where she fell), reach, reachHold (after her sister, from down there),
 *              downShock (a hand to her mouth), hugSit (her arms round her sister), getUp, stand, walkEmpty, pickUp (the
 *              bow: it's in her hand from the mark 'got', on her back from 'slung')
 *              ...with her bow back, slung on her back: idle, walk, talk, thanks (a hand on her heart, a bow), heart,
 *              lean (in at you: "wait, why?"), jolt, think, oh, proud, count (on her fingers), wistful, where (looking all
 *              about for somebody), reveal (out of the way: "right here"), sheepish, point, frozen (both hands to her
 *              mouth), sad, sadShut, run (her arm over her eyes)
 *   ellia    the fourth, and the littlest: six or so. The same hair in two bunches, tied up in coral, the same eyes at
 *            twice the size; a lavender frock with a white collar, little boots, and round her neck a green stone on a
 *            cord (the kingdom always knows where that is)
 *              cling (to her sister's skirt), held (off the ground, kicking), heldScream, thrown, sat, satShock, getUp,
 *              idle, walk, run, jump, fall, hop, hi (a big wave), peekOut, nod, callAfter, brave (fists up: "i'm coming
 *              with you!"), sway (waiting, hands behind her back), flower (crouched down looking at one), cower, cheer
 *              ...and in the black fog: coverEyes (both hands over them), peekThrough (well, nearly), coverRun (away from
 *              it, one hand still up), lookSky, tucked and tuckedScream (in your arms: inArms), clingBack (on to the
 *              back of you), coverEars (crouched down behind you, sobbing)
 *
 * She's who follows you about after (js/game/play/companion.js). Their portraits are in princess-portraits.js, and
 * the two of them in the cutscene in princess-film.js.
 *
 * NT.Princesses: LOOKS, NAME, rig(id), inArms(buf, kid, dx, dy) (ellia, drawn into your picture)
 */
(function (NT) {
  'use strict';

  const H = NT.HeroAnims;
  const { S, mix, Anim, breathe, walkCycle, runCycle, swingArm, easeOut, easeInOut } = H;
  const TAU = Math.PI * 2;

  const LOOKS = {
    elysia: {
      build: 'slender', lashes: true, elf: true, blush: true, skin: '#fbe1d0', hair: '#efc35a', hairStyle: 'princess', cord: '#fbe8a6', eyeColor: '#17603a',
      hat: 'leafCirclet', hatColor: '#e4f6fa', hatBand: '#2f8a5a',
      top: '#f4efe2', top2: '#2f7d58', topStyle: 'archerDress', trim: '#e6b844', quiver: '#8a5a34',
      bottom: '#4c6a58', shoes: '#7a4e2e', belt: '#a8782c', weapon: 'elfBow',
    },
    ellia: {
      build: 'kid', lashes: true, elf: 'short', blush: true, skin: '#fde5d4', hair: '#f4d070', hairStyle: 'bunches', cord: '#ee6e5e', eyeColor: '#17603a',
      top: '#b7a4ea', top2: '#fffaf0', topStyle: 'frock', pendant: '#3fd08a',
      bottom: '#fde5d4', shoes: '#8a5a3a', belt: '#c89a3c', shortSleeves: true, rim: '#8a5a72',
    },
  };
  const NAME = { elysia: 'elysia', ellia: 'ellia' };

  /** A walk with both arms swinging: each [back, middle, forward]. */
  function swinging(walk, front, back) {
    walk.frames.forEach((f, i) => {
      const w = Math.cos((i / 8) * TAU);
      if (front) f.spec.af = swingArm(w, ...front);
      if (back) f.spec.ab = swingArm(-w, ...back);
    });
    return walk;
  }

  // --- elysia -------------------------------------------------------------------------------------

  function elysia() {
    const a = {};
    // nothing in her hands: between them and her sister, low on her feet, an arm out either side
    const G = S({ b: [0, 2, 1, 0, 0], af: [4, 1, 9, 0], ab: [-3, 2, -7, 3], lf: [3, -1, 5, 0], lb: [-3, 0, -5, 0], w: null });
    a.guard = new Anim(true).key(G, 14).key(S({ b: [0, 3, 1, 0, 0], af: [4, 2, 9, 1] }, G), 10);
    const lunge = S({ b: [2, 1, 4, 1, 0], af: [4, 0, 9, -2], ab: [-2, 3, -5, 5], lf: [6, -2, 8, 0], lb: [-3, 0, -7, 0], mouth: 'open' }, G);
    a.lunge = new Anim().key(mix(G, lunge, 0.5), 3).key(lunge, 60);
    // shoved: back on her heels, over, and down where she lands
    const hit = S({ b: [-1, 0, -4, -1, -1], af: [3, -1, 6, -3], ab: [-2, 0, -5, -3], lf: [2, -2, 5, -1], lb: [-2, 0, -4, 0], eyes: 'wide', mouth: 'open' }, G);
    const over = S({ b: [-1, 4, -4, -1, 0], af: [3, 0, 6, -1], ab: [-4, 3, -7, 6], lf: [5, -3, 9, -2], lb: [3, -1, 6, -1], eyes: 'closed' }, hit);
    // (sat where she landed, her legs out in front of her, a hand down either side to hold herself up)
    const down = S({ b: [0, 7, 0, 0, 2], af: [2, 5, 4, 11], ab: [-3, 4, -6, 10], lf: [6, 0, 10, 0], lb: [5, 1, 8, 0], eyes: 'half', mouth: null }, G);
    a.shoved = new Anim().key(hit, 6).to(over, 2, 3, easeOut).key(over, 3).key(S({ b: [-1, 8, -2, 0, 3], eyes: 'closed' }, down), 8).key(down, 60);
    a.down = new Anim(true).key(down, 26).key(S({ b: [0, 7, 0, 0, 3] }, down), 16);
    // ...and out after her sister, as far as she can get
    // (up on her knees for it)
    const reach = S({ b: [2, 6, 5, 1, 0], af: [5, 0, 11, -1], ab: [2, 6, 4, 12], lf: [3, 3, -1, 0], lb: [0, 3, -4, 0], eyes: 'open', mouth: 'open' }, down);
    a.reach = new Anim().key(mix(down, reach, 0.5), 3).key(reach, 10).key(S({ b: [3, 6, 5, 1, 0], af: [5, 0, 12, -2] }, reach), 8).key(reach, 60);
    a.reachHold = new Anim(true).key(reach, 12).key(S({ b: [3, 6, 5, 1, 0], af: [5, 0, 12, -2] }, reach), 9);
    const downShock = S({ b: [0, 7, 0, 0, 0], af: [4, 2, 5, -2], eyes: 'wide', mouth: null }, down);
    a.downShock = new Anim(true).key(downShock, 40).key(S({ b: [0, 7, 0, 0, 1] }, downShock), 12);
    const hugSit = S({ b: [1, 6, 3, 1, 1], af: [4, 2, 8, 2], ab: [4, 3, 7, 5], lf: [3, 3, -1, 0], lb: [0, 3, -4, 0], eyes: 'closed', mouth: null }, down);
    a.hugSit = new Anim(true).key(hugSit, 24).key(S({ b: [1, 6, 3, 1, 2] }, hugSit), 14);
    // up off the ground, by way of one knee
    const knee = S({ b: [1, 4, 2, 0, 1], af: [3, 4, 5, 7], ab: [-1, 4, -1, 8], lf: [5, -2, 5, 0], lb: [0, 3, -4, 0], eyes: 'open', mouth: null, w: null }, G);
    const N = S({ b: [0, 0, 0, 0, 0], af: [1, 4, 2, 8], ab: [-1, 4, -1, 8], lf: [1, 0, 2, 0], lb: [-1, 0, -1, 0], w: null });
    a.getUp = new Anim().key(down, 4).to(knee, 4, 4, easeInOut).key(knee, 8).to(N, 4, 4, easeOut).key(N, 60);
    a.stand = breathe(N, S({ b: [0, 1, 0, 0, 0] }, N), 16, 9);
    a.walkEmpty = swinging(walkCycle(N), [[-1, 4, -2, 7], [1, 4, 2, 8], [2, 4, 5, 7]], [[-2, 4, -4, 7], [-1, 4, -1, 8], [1, 4, 3, 7]]);

    // her bow on her back, both her hands free: how she stands from then on
    const E = S({ b: [0, 0, -1, 0, 0], af: [1, 4, 2, 8], ab: [0, 4, 1, 8], lf: [1, 0, 2, 0], lb: [-1, 0, -1, 0], w: { a: 196, sling: true } });
    const E2 = S({ b: [0, 1, -1, 0, 0], af: [1, 5, 2, 9], ab: [0, 5, 1, 9] }, E);
    const pick = S({ b: [2, 6, 5, 1, 2], af: [4, 5, 7, 10], ab: [0, 4, 0, 8], lf: [6, -2, 5, 0], lb: [1, 1, -4, 0], eyes: 'half', w: null }, N);
    const inHand = { a: 72, hand: 'f' }, got = S({ w: inHand }, pick), sling = S({ b: [0, 0, -1, 0, 0], af: [0, 0, -3, -2], w: { a: -150, hand: 'f', back: true } }, N);
    a.pickUp = new Anim().key(mix(N, pick, 0.5), 5).key(pick, 10).mark('got').key(got, 6).key(S({ b: [0, 1, 0, 0, 0], af: [3, 3, 6, 4], w: { a: 0, hand: 'f' } }, N), 6).key(sling, 7).mark('slung').key(E, 60);
    a.idle = breathe(E, E2, 16, 9);
    a.walk = swinging(walkCycle(E), [[-1, 4, -2, 7], [1, 4, 2, 8], [2, 4, 5, 7]], [[-2, 4, -4, 7], [0, 4, 1, 8], [2, 4, 4, 7]]);
    // talking with her free hand
    const t1 = S({ af: [3, 3, 6, 3], b: [0, 0, 0, 0, 0] }, E), t2 = S({ af: [3, 2, 7, 1], ab: [1, 4, 4, 5], b: [0, 0, 0, 0, -1] }, E);
    a.talk = new Anim(true).key(t1, 14).key(mix(t1, t2, 0.5), 4).key(t2, 14).key(mix(t2, t1, 0.5), 4);
    // thank you: a hand on her heart, and down she goes into a little bow
    const heart = S({ af: [3, 3, 2, 3], ab: [2, 4, 3, 4], b: [0, 0, 0, 0, 0] }, E), bow = S({ b: [1, 1, 4, 1, 3], eyes: 'closed' }, heart);
    a.thanks = new Anim().key(mix(E, heart, 0.5), 4).key(heart, 14).to(bow, 4, 4, easeInOut).key(bow, 44).to(heart, 4, 4, easeInOut).key(heart, 60);
    a.heart = breathe(heart, S({ b: [0, 1, 0, 0, 0] }, heart), 16, 9);
    // in at you, up on her toes ("wait, why?"); a jump back
    const lean = S({ b: [1, 0, 3, 1, 0], af: [-1, 4, -3, 7], ab: [-2, 4, -3, 7], lf: [2, 0, 3, 0], lb: [-1, 0, -3, 0] }, E);
    a.lean = new Anim(true).key(lean, 26).key(S({ b: [1, 0, 3, 1, 1] }, lean), 12);
    const jolt = S({ b: [-1, -3, -3, 0, -1], af: [3, 0, 5, -4], ab: [2, 1, 4, -1], lf: [2, -2, 2, -1], lb: [-1, -1, -2, -1], eyes: 'wide' }, E);
    const back = S({ b: [-1, 0, -3, 0, 0], af: [3, 1, 5, -3], lf: [2, 0, 3, 0], lb: [-2, 0, -4, 0], eyes: 'wide' }, E);
    a.jolt = new Anim().key(jolt, 6).key(mix(jolt, back, 0.6), 4).key(back, 60);
    // a finger to her chin; "oh, right": it comes up off it
    const think = S({ af: [3, 2, 4, -2], ab: [2, 4, 4, 4], b: [0, 0, -1, 0, -1] }, E), oh = S({ af: [4, 1, 8, -4], b: [0, -1, -1, 0, -1], eyes: 'wide' }, E);
    a.think = new Anim(true).key(think, 30).key(S({ b: [0, 0, -1, 0, 0] }, think), 14);
    a.oh = new Anim().key(mix(think, oh, 0.5), 3).key(oh, 22).key(S({ eyes: 'open' }, oh), 60);
    // the third princess of the elven kingdom: chin up, a hand on her chest
    const proud = S({ b: [0, -1, -3, 0, -1], af: [3, 3, 1, 2], lf: [2, 0, 3, 0], eyes: 'closed' }, E);
    a.proud = new Anim().key(mix(E, proud, 0.5), 4).key(proud, 34).key(S({ eyes: 'open' }, proud), 60);
    // on her fingers; and the one who left
    const cnt = S({ af: [4, 1, 8, -4], ab: [2, 4, 5, 4], b: [0, 0, 0, 0, -1] }, E);
    a.count = new Anim(true).key(cnt, 12).key(S({ af: [4, 1, 9, -3] }, cnt), 6);
    const wist = S({ b: [0, 1, 0, 0, 2], af: [2, 4, 3, 7], eyes: 'half' }, E);
    a.wistful = breathe(wist, S({ b: [0, 2, 0, 0, 2] }, wist), 20, 11);
    // ...and where's the fourth one? A hand over her eyes, this way and that; "right here": out of the way, and look
    const where = S({ b: [1, 0, 2, 0, 0], af: [5, -2, 7, -8] }, E);
    a.where = new Anim(true).key(where, 14).key(S({ b: [-1, 0, 0, 0, -1] }, where), 14);
    const show = S({ b: [0, 0, -2, 0, 0], af: [-2, 4, -6, 6], ab: [3, 3, 7, 5], eyes: 'closed' }, E);
    a.reveal = new Anim().key(mix(where, show, 0.5), 3).key(show, 60);
    // caught out (they weren't meant to be out here): a hand round the back of her neck; and pointing behind her
    const sheep = S({ b: [0, 0, -1, 0, 1], af: [-2, -2, -4, -6], eyes: 'closed' }, E);
    a.sheepish = new Anim(true).key(sheep, 8).key(S({ af: [-2, -2, -3, -7] }, sheep), 8);
    const pt = S({ b: [0, 0, -1, 0, 0], af: [3, 1, 8, 0] }, E);
    a.point = new Anim().key(mix(E, pt, 0.5), 3).key(pt, 60);
    // that name: back a step, both hands to her mouth; then her eyes go down, a fist against her chest; round, and gone
    const frozen = S({ b: [-1, 0, -2, 0, 0], af: [3, 2, 5, -2], ab: [2, 2, 5, -3], lf: [2, 0, 3, 0], lb: [-2, 0, -4, 0], eyes: 'wide' }, E);
    a.frozen = new Anim().key(mix(E, jolt, 0.6), 4).key(jolt, 5).key(frozen, 60);
    const sad = S({ b: [0, 1, 1, 0, 3], af: [3, 4, 3, 3], ab: [2, 4, 4, 4], eyes: 'half' }, E);
    a.sad = breathe(sad, S({ b: [0, 2, 1, 0, 3] }, sad), 18, 10);
    a.sadShut = breathe(S({ eyes: 'closed' }, sad), S({ b: [0, 2, 1, 0, 3], eyes: 'closed' }, sad), 18, 10);
    a.run = runCycle(S({ eyes: 'closed' }, E), {
      lean: 3, t: 3,
      arms: (near, far, i) => ({ af: [4, i % 4 < 2 ? 0 : -1, 5, i % 4 < 2 ? -4 : -5], ab: swingArm(far, [-2, 3, -4, 5], [1, 4, 2, 7], [3, 2, 5, 4]) }),
    });
    return { anims: a, stance: E };
  }

  // --- ellia --------------------------------------------------------------------------------------

  function ellia() {
    const a = {};
    const K = S({ b: [0, 0, 0, 0, 0], af: [1, 3, 2, 5], ab: [-1, 3, -2, 5], lf: [1, 0, 2, 0], lb: [-1, 0, -2, 0], w: null });
    const K2 = S({ b: [0, 1, 0, 0, 0], af: [1, 4, 3, 5] }, K);
    a.idle = breathe(K, K2, 14, 8);
    // hanging on to her sister's skirt
    const cling = S({ b: [1, 1, 2, 0, 0], af: [3, 1, 6, 0], ab: [2, 1, 5, 2], eyes: 'wide' }, K);
    a.cling = new Anim(true).key(cling, 16).key(S({ b: [1, 2, 2, 0, 0] }, cling), 10);
    // off the ground, somebody's arm round her: kicking; and screaming
    const h1 = S({ b: [0, 0, -1, 0, 0], af: [3, 1, 6, 2], ab: [2, 1, 5, 3], lf: [3, 0, 4, -1], lb: [-1, 1, -3, 0], eyes: 'open' }, K);
    const h2 = S({ lf: [1, 1, -1, 0], lb: [2, 0, 3, -2] }, h1);
    a.held = new Anim(true).key(h1, 9).key(mix(h1, h2, 0.5), 3).key(h2, 9).key(mix(h2, h1, 0.5), 3);
    const s1 = S({ af: [4, -1, 8, -2], ab: [3, 0, 7, 1], eyes: 'closed', mouth: 'open', b: [0, 0, -1, 0, -1] }, h1), s2 = S({ lf: [1, 1, -1, 0], lb: [2, 0, 3, -2], af: [4, -1, 8, -1] }, s1);
    a.heldScream = new Anim(true).key(s1, 5).key(s2, 5);
    // let go of: over she goes, and down on her bottom
    const fly = S({ b: [1, -2, 3, 0, 0], af: [4, 0, 7, -1], ab: [2, 0, 5, -2], lf: [0, -1, -2, -2], lb: [-2, 0, -4, -2], eyes: 'closed' }, K);
    const sat = S({ b: [0, 4, -1, 0, 0], af: [2, 3, 4, 5], ab: [-2, 3, -4, 5], lf: [3, 1, 6, 0], lb: [2, 1, 5, 0], eyes: 'open' }, K);
    a.thrown = new Anim().key(fly, 8).key(S({ b: [0, 5, -1, 0, 1], eyes: 'closed' }, sat), 10).key(sat, 60);
    a.sat = breathe(sat, S({ b: [0, 4, -1, 0, 1] }, sat), 16, 9);
    a.satShock = new Anim(true).key(S({ eyes: 'wide', af: [3, 1, 4, -1] }, sat), 60);
    a.getUp = new Anim().key(sat, 4).to(S({ b: [1, 2, 3, 0, 1], af: [3, 3, 5, 5], lf: [3, -1, 3, 0], lb: [-1, 1, -3, 0] }, K), 3, 4, easeInOut).to(K, 3, 4, easeOut).key(K, 60);
    const sw = [[[-1, 3, -3, 4], [1, 3, 2, 5], [2, 2, 4, 3]], [[-2, 3, -4, 4], [-1, 3, -2, 5], [1, 2, 3, 4]]];
    a.walk = swinging(walkCycle(K), ...sw);
    a.run = runCycle(K, { lean: 2, t: 3, arms: (near, far) => ({ af: swingArm(near, [-1, 2, -4, 3], [1, 3, 3, 4], [3, 1, 5, 0]), ab: swingArm(far, [-2, 2, -5, 3], [-1, 3, -2, 4], [2, 1, 4, 1]) }) });
    const up = S({ b: [0, -1, 0, 0, -1], af: [4, 0, 8, -3], ab: [-3, 0, -7, -3], lf: [3, -2, 3, -2], lb: [-1, -1, -2, -2] }, K);
    a.jump = new Anim().key(up, 60);
    a.fall = new Anim().key(S({ b: [0, 0, 1, 0, 0], af: [4, 0, 8, -2], ab: [-3, 0, -7, -2], lf: [2, -1, 4, -1], lb: [-1, 0, -3, -1], eyes: 'wide' }, K), 60);
    a.hop = new Anim(true).key(K2, 5).key(mix(K2, up, 0.6), 3).key(up, 7).key(mix(up, K2, 0.6), 3);
    // hi!
    const hi = S({ b: [0, 0, -1, 0, -1], af: [5, -1, 8, -6], lf: [1, 0, 1, 0], lb: [-1, 0, -1, 0], eyes: 'closed', mouth: 'open' }, K);
    a.hi = new Anim(true).key(hi, 6).key(S({ af: [5, -1, 10, -5], b: [0, -1, -1, 0, -1] }, hi), 6);
    a.peekOut = new Anim().key(S({ b: [1, 1, 3, 0, 0], af: [2, 3, 4, 4] }, K), 60);
    a.nod = new Anim().key(K, 4).key(S({ b: [0, 1, 1, 0, 2], eyes: 'closed' }, K), 7).key(K, 6).key(S({ b: [0, 1, 1, 0, 2], eyes: 'closed' }, K), 7).key(K, 60);
    // "big sis!": out after her; and "i'm coming with you!"
    const call = S({ b: [1, 0, 3, 0, 0], af: [4, 0, 8, -2], ab: [-2, 2, -4, 3], lf: [3, 0, 4, 0], lb: [-2, 0, -3, 0], eyes: 'wide', mouth: 'open' }, K);
    a.callAfter = new Anim(true).key(call, 8).key(S({ b: [2, 0, 3, 0, 0], af: [4, 0, 9, -2] }, call), 8);
    const fists = S({ b: [0, 0, 1, 0, -1], af: [3, 2, 4, 0], ab: [2, 2, 3, 1], lf: [2, 0, 3, 0], lb: [-2, 0, -3, 0] }, K);
    a.brave = new Anim(true).key(fists, 9).key(S({ b: [0, -2, 1, 0, -1], af: [3, 1, 4, -2], ab: [2, 1, 3, -1], lf: [2, -1, 3, -1], lb: [-2, -1, -3, -1] }, fists), 6);
    // waiting for you: her hands behind her back, swinging round one way and the other; crouched down over a flower
    const sway = S({ b: [0, 0, -1, 0, 0], af: [-1, 3, -3, 5], ab: [-2, 3, -3, 5] }, K);
    a.sway = new Anim(true).key(sway, 14).to(S({ b: [1, 0, 1, 0, 0] }, sway), 3, 4, easeInOut).key(S({ b: [1, 0, 1, 0, 0] }, sway), 14).to(sway, 3, 4, easeInOut);
    const flower = S({ b: [1, 3, 3, 0, 2], af: [3, 3, 6, 5], ab: [2, 3, 3, 5], lf: [4, 0, 3, 0], lb: [2, 1, -2, 0], eyes: 'half' }, K);
    a.flower = new Anim(true).key(flower, 40).key(S({ b: [1, 3, 3, 0, 1], eyes: 'open' }, flower), 20).key(S({ af: [3, 3, 7, 4] }, flower), 20);
    // something nasty about: down, her hands over her head; and it's gone (a cheer)
    const cow = S({ b: [0, 3, 2, 0, 2], af: [0, -2, -2, -7], ab: [4, 0, 5, -4], lf: [3, 0, 2, 0], lb: [1, 1, -2, 0], eyes: 'closed' }, K);
    a.cower = new Anim(true).key(cow, 6).key(S({ b: [0, 3, 2, 0, 3] }, cow), 6);
    const yay = S({ b: [0, -2, -1, 0, -1], af: [5, -1, 9, -6], ab: [-4, -1, -8, -6], lf: [2, -1, 3, -2], lb: [-1, -1, -3, -2], eyes: 'closed', mouth: 'open' }, K);
    a.cheer = new Anim(true).key(K2, 4).key(yay, 8).key(mix(yay, K2, 0.6), 3);
    // people fighting: she isn't looking. Both hands over her eyes, turned in on herself, rocking a little; a gap between
    // two fingers (and wishes she hadn't); and off out of the way of it, her hands still up
    const cover = S({ b: [0, 1, 1, 0, 1], af: [6, 1, 2, -4], ab: [6, 2, 5, -3], lf: [1, 0, 1, 0], lb: [0, 0, -1, 0], eyes: 'closed', palms: 'eyes' }, K);
    a.coverEyes = new Anim(true).key(cover, 16).key(S({ b: [0, 2, 1, 0, 1] }, cover), 10).key(S({ b: [-1, 2, 1, 0, 2] }, cover), 14).key(S({ b: [-1, 1, 1, 0, 1] }, cover), 9);
    const gap = S({ b: [1, 1, 2, 0, 0], eyes: 'wide', palms: 'peek' }, cover);
    a.peekThrough = new Anim().key(mix(cover, gap, 0.5), 4).key(gap, 26).key(S({ b: [-1, 0, 0, 0, 0] }, cover), 6).key(cover, 60);
    a.coverRun = runCycle(cover, { lean: 2, t: 3, arms: (near, far, i) => ({ af: [6, i % 4 < 2 ? 1 : 2, 2, -4], ab: [6, 2, 5, -3] }) });
    // what's going on? Up at the sky, a step back from it
    const sky = S({ b: [-1, 0, -2, -1, -2], af: [3, 4, 5, 2], ab: [-1, 4, -1, 6], lf: [1, 0, 2, 0], lb: [-2, 0, -3, 0], eyes: 'wide' }, K);
    a.lookSky = breathe(sky, S({ b: [-1, 1, -2, -1, -2] }, sky), 16, 9);
    // in your arms: her face in your shirt, an arm round you; and her feet off the ground (1)
    const tuck = S({ b: [0, 4, 3, 1, 1], af: [3, 3, 7, 3], ab: [0, 3, 1, 5], lf: [4, 0, 2, 0], lb: [2, 1, -2, 0], eyes: 'closed' }, K);
    const tuck2 = S({ b: [0, 1, 2, 0, 1], lf: [4, -2, 2, -2], lb: [2, -1, -1, -2] }, tuck);
    a.tucked = new Anim().key(tuck, 6).key(tuck2, 60);
    a.tuckedScream = new Anim().key(S({ mouth: 'open', b: [0, 4, 1, 1, 0] }, tuck), 6).key(S({ mouth: 'open' }, tuck2), 60);
    // hanging on to the back of you, looking round you at it; and down behind you, her hands over her ears, crying her eyes out
    const hang = S({ b: [1, 1, 2, 0, 0], af: [4, 2, 7, 0], ab: [1, 3, 2, 5], lf: [2, 0, 2, 0], lb: [-1, 0, -2, 0], eyes: 'wide' }, K);
    a.clingBack = new Anim(true).key(hang, 18).key(S({ b: [1, 2, 2, 0, 0] }, hang), 11);
    const ears = S({ b: [0, 3, 2, 0, 1], af: [-5, 1, -4, -4], ab: [5, 1, 4, -4], lf: [3, 0, 2, 0], lb: [1, 1, -2, 0], eyes: 'squeezed', mouth: 'wail', tears: 1, palms: 'ears' }, K);
    a.coverEars = new Anim(true).key(ears, 5).key(S({ b: [0, 4, 2, 0, 1], tears: 2 }, ears), 5).key(S({ b: [0, 3, 2, 0, 2], mouth: 'open' }, ears), 5).key(S({ b: [0, 4, 2, 0, 2], tears: 2, mouth: 'open' }, ears), 5);
    return { anims: a, stance: K };
  }

  H.register('elysia', elysia);
  H.register('ellia', ellia);

  const rigs = {};
  /** The rig for one of them ('elysia' | 'ellia'). */
  function rig(id) {
    if (!rigs[id]) rigs[id] = NT.HeroRig.forActor(LOOKS[id], H.forClass(id));
    return rigs[id];
  }

  const CELL = { w: 64, h: 64, gx: 21, gy: 13, bare: true }; // (hero-rig.js's: feet at 32, 56)

  /**
   * Ellia, in your arms (a pose's kid: { anim, i, x, y, on }): drawn into your picture, turned round to face you (on: the
   * way you're facing), her feet x ahead of yours and y up or down from them. In front of you she gets a line round her;
   * the rest of her outline's yours.
   */
  function inArms(buf, kid, dx, dy) {
    const r = rig('ellia'), k = kid.i || 0, key = 'arms|' + kid.anim + k;
    let on = r.cache.get(key);
    if (!on) {
      on = NT.Characters.compose(r.app, r.pal, H.toPose(r.spec(kid.anim, k), r.build), CELL);
      r.cache.set(key, on);
    }
    const line = new NT.PixelBuffer(on.w, on.h);
    line.data.set(on.data);
    line.outline((n) => NT.Color.darkenInt(n, 0.3));
    const ox = Math.round(dx + kid.x), oy = Math.round(dy + kid.y - 0.01), put = [];
    for (let y = 0; y < on.h; y++) {
      for (let x = 0; x < on.w; x++) {
        const c = line.data[y * on.w + x], tx = (kid.on ? x : 64 - x) + ox, ty = y + oy;
        if (!c || tx < 0 || ty < 0 || tx >= buf.w || ty >= buf.h) continue;
        if (on.data[y * on.w + x] || buf.data[ty * buf.w + tx]) put.push(ty * buf.w + tx, c);
      }
    }
    for (let i = 0; i < put.length; i += 2) buf.data[put[i]] = put[i + 1];
  }

  NT.Princesses = { LOOKS, NAME, rig, inArms };
})(window.NT);
