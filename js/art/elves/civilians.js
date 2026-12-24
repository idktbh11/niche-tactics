/*
 * The elven kingdom's townsfolk (js/game/states/kingdom-state.js): everybody in the place who isn't a guard -
 * and everybody's an elf (long pointed ears; the kids' are shorter). On the same rig as the player, all of
 * them sharing one animation library ('elfFolk'), each a look of their own and a thing they're doing. No
 * portraits: when one of them sees you they say it in a bubble.
 *
 *   mother      golden hair to her waist, a teal dress, a basket on her arm; out shopping, with...
 *   kid         ...her boy: her golden hair (curls), an orange tunic, can't stand still
 *   baker       stout, a moustache, a white bandana and apron, a loaf held out over his stall
 *   fruit       the fruit seller: dark-skinned, her hair in a bun, a terracotta vest, an apple held out
 *   sage        very old and very tall: white hair to his back, a white beard to his belt, a plum robe, a cane
 *   bard        a feathered cap, a red and gold tunic, a lute; plays it with his eyes shut
 *   scholar     glasses, a blue-black bob, a blue robe, her nose in a book
 *   sweeper     a ponytail, an olive shirt under an apron, a broom; eyes on the cobbles
 *   flowers     the flower girl: platinum hair, a crown of flowers, a rose dress, a bunch of flowers
 *   noble       tall, black hair down her back, a gold circlet with an emerald in it, an emerald dress and a
 *               plum cape; strolls, chin up, looking straight ahead and at nothing else
 *   smith       broad and bald, a big moustache, a leather apron, bare arms, a hammer
 *   chatA/chatB a sandy-haired lad in sky blue and a woman with an auburn braid in mustard, deep in talk
 *   tagA/tagB   two kids at tag: one in pink with bunches, one in blue with silver hair
 *
 * Their animations: idle, walk, stroll (slow, hands behind the back), hobble (the cane), talk, listen,
 * laugh, sweep, lute, read, sell, hammer, hop (a kid playing), run, wave; when they've seen you once too
 * often and come to look where you're hiding: wonder, peer, tryDoor, shrug (NT.HeroAnims.searching); and
 * when they see you: startle, scream (pointing at you), cower, flee.
 *
 * NT.ElfFolk: LOOKS, IDS, rig(id), voice(id) - which of the three lines they scream when they see you, by who
 * recorded it: 1 or 2, the women's (the flower girl and the scholar have the younger voice, 2); 3, the kids'
 * ("mommy! who is that?"); 0, none - the men, who don't notice you at all (there's no man's line yet)
 */
(function (NT) {
  'use strict';

  const H = NT.HeroAnims;
  const { S, mix, Anim, breathe, searching, walkCycle, runCycle, swingArm, easeOut, easeInOut } = H;
  const TAU = Math.PI * 2;

  // voice: who screams which line, when they see you - 1 "ah! who is that?" (a woman), 2 "aah! a spy!" (a woman, a
  // younger voice), 3 "mommy! who is that?" (a kid). The men have no line (nobody's recorded one), so voice: 0 - and
  // they're too wrapped up in what they're doing to notice you (js/game/states/kingdom-state.js has them blind)
  const LOOKS = {
    mother: { build: 'normal', lashes: true, elf: true, skin: '#f3d2b4', hair: '#e8c26a', hairStyle: 'flowing', eyeColor: '#2a4a5a', top: '#58a29a', top2: '#efe4c4', topStyle: 'dress', bottom: '#58a29a', shoes: '#7a5638', belt: '#efe4c4', blush: true, voice: 1 },
    kid: { build: 'kid', elf: 'short', skin: '#f6d8bc', hair: '#e8c26a', hairStyle: 'curly', eyeColor: '#2a4a5a', top: '#e8964a', top2: '#e8964a', topStyle: 'tunic', bottom: '#5a6a8a', shoes: '#5a4030', belt: '#5a4030', voice: 3 },
    baker: { build: 'stout', elf: true, skin: '#cc9268', hair: '#3a2a1e', hairStyle: 'short', facial: 'mustache', hat: 'bandana', hatColor: '#f4efe4', hatBand: '#d8d0c0', top: '#f0e8d8', top2: '#dccca8', topStyle: 'apron', bottom: '#6a5a4a', shoes: '#4a3424', belt: '#8a6a4a', voice: 0 },
    fruit: { build: 'normal', lashes: true, elf: true, skin: '#8c5c40', hair: '#24160f', hairStyle: 'bun', eyeColor: '#1a0e08', top: '#cc6a48', top2: '#f0dcb0', topStyle: 'vest', bottom: '#5a4a3a', shoes: '#3a2a1e', belt: '#5a3a24', voice: 1 },
    sage: { build: 'tall', elf: true, skin: '#e8cab2', hair: '#f2f0ea', hairStyle: 'flowing', facial: 'beard', facialColor: '#f4f2ec', brows: true, top: '#6c5a8c', top2: '#6c5a8c', topStyle: 'robe', bottom: '#6c5a8c', shoes: '#4a3a5a', belt: '#d8b450', voice: 0 },
    bard: { build: 'slender', elf: true, skin: '#f0c8a0', hair: '#8c4a2a', hairStyle: 'ponytail', hat: 'feather', hatColor: '#2f6a4a', hatBand: '#e84a4a', top: '#c8402e', top2: '#e8b84a', topStyle: 'longTunic', bottom: '#3a2e44', shoes: '#5a3a24', belt: '#e8b84a', voice: 0 },
    scholar: { build: 'normal', lashes: true, elf: true, glasses: true, skin: '#f6dcc4', hair: '#283048', hairStyle: 'bob', eyeColor: '#2a3a6a', top: '#3e5a8c', top2: '#3e5a8c', topStyle: 'robe', bottom: '#3e5a8c', shoes: '#2a2a3a', belt: '#d8c890', voice: 2 },
    sweeper: { build: 'normal', elf: true, skin: '#a87048', hair: '#5a3a22', hairStyle: 'ponytail', top: '#8a9a5a', top2: '#d8c8a0', topStyle: 'apron', bottom: '#5a4a32', shoes: '#4a3424', belt: '#6a4a2c', shortSleeves: true, voice: 0 },
    flowers: { build: 'slender', lashes: true, elf: true, skin: '#fbe2cc', hair: '#f2e4c4', hairStyle: 'long', eyeColor: '#4a7a3a', hat: 'flowerCrown', hatColor: '#f27aa2', hatBand: '#3f8f48', top: '#f0a2ba', top2: '#f0a2ba', topStyle: 'dress', bottom: '#f0a2ba', shoes: '#c86a8a', belt: '#fff0f4', blush: true, voice: 2 },
    noble: { build: 'tall', lashes: true, elf: true, skin: '#eac6a6', hair: '#1e1a26', hairStyle: 'flowing', eyeColor: '#1a4a3a', hat: 'circlet', hatColor: '#6ae8b4', hatBand: '#e8c04c', top: '#246a4a', top2: '#e8c04c', topStyle: 'dress', bottom: '#246a4a', shoes: '#1a3a2a', belt: '#e8c04c', cape: '#4a2a5c', voice: 1 },
    smith: { build: 'broad', elf: true, skin: '#6e4632', hair: '#1a1614', hairStyle: 'bald', facial: 'bigmustache', facialColor: '#2a2420', brows: true, top: '#c8b8a0', top2: '#7a5a3a', topStyle: 'apron', bottom: '#3a3430', shoes: '#2a2018', belt: '#2a2018', shortSleeves: true, voice: 0 },
    chatA: { build: 'normal', elf: true, skin: '#d8a880', hair: '#c8a058', hairStyle: 'messy', top: '#4a7ca2', top2: '#4a7ca2', topStyle: 'tunic', bottom: '#5a5040', shoes: '#4a3424', belt: '#3a2e24', voice: 0 },
    chatB: { build: 'normal', lashes: true, elf: true, skin: '#b27a52', hair: '#8c2c1c', hairStyle: 'braid', cord: '#e8c04c', eyeColor: '#3a1a0a', top: '#d8c060', top2: '#d8c060', topStyle: 'dress', bottom: '#d8c060', shoes: '#6a4a2a', belt: '#8a5a2a', voice: 1 },
    tagA: { build: 'kid', lashes: true, elf: 'short', skin: '#f2d0b0', hair: '#24160f', hairStyle: 'twintails', cord: '#f27aa2', top: '#ea6a8c', top2: '#ea6a8c', topStyle: 'dress', bottom: '#ea6a8c', shoes: '#7a3a4a', belt: '#ffffff', voice: 3 },
    tagB: { build: 'kid', elf: 'short', skin: '#d6a47e', hair: '#e2e2ea', hairStyle: 'short', top: '#5a8ade', top2: '#5a8ade', topStyle: 'tunic', bottom: '#4a4a5a', shoes: '#3a3a4a', belt: '#3a3a4a', voice: 3 },
  };
  const IDS = Object.keys(LOOKS);

  function folk() {
    const F = S({ b: [0, 0, 0, 0, 0], af: [1, 4, 2, 8], ab: [-1, 4, -2, 8], lf: [1, 0, 2, 0], lb: [-1, 0, -2, 0], w: null });
    const F2 = S({ b: [0, 1, 0, 0, 0], af: [1, 5, 2, 9], ab: [-1, 5, -2, 9] }, F);
    const a = {};
    a.idle = breathe(F, F2, 16, 9);
    const walk = walkCycle(F);
    walk.frames.forEach((f, i) => {
      const w = Math.cos((i / 8) * TAU);
      f.spec.af = swingArm(w, [-1, 4, -2, 7], [1, 4, 2, 8], [2, 4, 4, 7]);
      f.spec.ab = swingArm(-w, [-2, 4, -4, 7], [-1, 4, -2, 8], [1, 4, 2, 7]);
    });
    a.walk = walk;
    // strolling: hands clasped behind, chin up, slower
    const st = S({ b: [0, 0, -1, 0, -1], af: [-1, 4, -3, 7], ab: [-2, 4, -3, 7] }, F);
    const stroll = walkCycle(st);
    stroll.frames.forEach((f) => { f.t = 7; });
    stroll.ticks = 56;
    a.stroll = stroll;
    // the old one: bent over a cane, a slow shuffle
    const bent = S({ b: [1, 1, 2, 0, 1], af: [3, 4, 5, 7], ab: [-1, 4, -1, 8], item: 'cane' }, F);
    const hobble = walkCycle(bent);
    hobble.frames.forEach((f, i) => { f.t = 8; f.spec.af = i % 4 < 2 ? [3, 4, 5, 7] : [3, 4, 6, 7]; });
    hobble.ticks = 64;
    a.hobble = hobble;
    a.bent = breathe(bent, S({ b: [1, 2, 2, 0, 1] }, bent), 20, 10);
    // talking with the hands; listening (a nod now and then); a laugh
    const t1 = S({ af: [3, 3, 6, 2] }, F), t2 = S({ af: [3, 3, 6, 4], ab: [1, 4, 3, 5] }, F);
    a.talk = new Anim(true).key(t1, 14).key(mix(t1, t2, 0.5), 4).key(t2, 14).key(mix(t2, t1, 0.5), 4);
    a.listen = new Anim(true).key(F, 40).key(S({ b: [0, 0, 0, 0, 1] }, F), 6).key(F, 8).key(S({ b: [0, 0, 0, 0, 1] }, F), 6).key(F2, 30);
    const lol = S({ b: [0, 0, -2, -1, -1], af: [2, 5, 4, 7], eyes: 'closed' }, F);
    a.laugh = new Anim(true).key(lol, 6).key(S({ b: [0, 1, -2, -1, 0] }, lol), 6);
    // at work: sweeping (eyes on the cobbles), playing (eyes shut), reading (nose in it), at a stall (something held
    // out), at an anvil
    const sw = S({ b: [1, 1, 2, 0, 1], af: [3, 5, 5, 8], ab: [2, 4, 4, 5], eyes: 'half', item: 'broom' }, F);
    a.sweep = new Anim(true).key(sw, 10).to(S({ af: [3, 5, 7, 9] }, sw), 3, 4, easeInOut).key(S({ af: [3, 5, 7, 9] }, sw), 6).to(sw, 3, 4, easeInOut);
    const lu = S({ b: [0, 0, -1, 0, 1], af: [2, 3, 3, 5], ab: [1, 4, 3, 6], eyes: 'closed', item: 'lute' }, F);
    a.lute = new Anim(true).key(lu, 7).key(S({ ab: [1, 4, 2, 7] }, lu), 7).key(lu, 7).key(S({ ab: [1, 4, 2, 8], b: [0, 1, -1, 0, 1] }, lu), 7);
    const rd = S({ b: [0, 0, 1, 0, 1], af: [2, 3, 5, 4], ab: [1, 3, 4, 5], eyes: 'half', item: 'book' }, F);
    a.read = new Anim(true).key(rd, 60).key(S({ b: [0, 0, 1, 0, 2] }, rd), 40);
    const sl = S({ b: [1, 0, 2, 0, 0], af: [3, 3, 7, 3] }, F);
    a.sell = new Anim(true).key(sl, 40).key(S({ af: [3, 3, 7, 2], b: [1, 1, 2, 0, 0] }, sl), 30);
    const hu = S({ b: [0, 0, -1, 0, 1], af: [3, -1, 4, -5], eyes: 'half', item: 'hammerUp' }, F);
    const hd = S({ b: [1, 1, 2, 0, 1], af: [4, 3, 7, 5], item: 'hammerDown' }, F);
    a.hammer = new Anim(true).key(hu, 14).key(mix(hu, hd, 0.6), 2).mark('hit').key(hd, 12);
    // a kid playing: hopping on the spot; and tearing about
    const hp = S({ b: [0, -3, 0, 0, -1], af: [2, 1, 4, -2], ab: [-2, 1, -4, -2], lf: [3, -3, 3, -3], lb: [-1, -3, -2, -3] }, F);
    a.hop = new Anim(true).key(F2, 6).key(mix(F2, hp, 0.6), 3).key(hp, 6).key(mix(hp, F2, 0.6), 3);
    a.run = runCycle(F, { lean: 2, t: 3, arms: (near, far) => ({ af: swingArm(near, [-1, 3, -4, 5], [1, 4, 2, 7], [3, 2, 5, 3]), ab: swingArm(far, [-2, 3, -5, 5], [-1, 4, -2, 7], [2, 2, 4, 3]) }) });
    const wv = S({ af: [2, -1, 4, -6] }, F);
    a.wave = new Anim(true).key(wv, 7).key(S({ af: [3, -1, 6, -5] }, wv), 7);
    // seeing you: a jump, then pointing straight at you and screaming it; then hands over the head, or off at a run
    const jolt = S({ b: [0, -3, -2, 0, -1], af: [3, 1, 6, -1], ab: [-3, 1, -6, -1], lf: [2, -2, 2, -1], lb: [-1, -1, -2, -1], eyes: 'wide' }, F);
    a.startle = new Anim().key(jolt, 6).key(mix(jolt, F, 0.6), 4).key(S({ eyes: 'wide' }, F), 60);
    const pt = S({ b: [0, 0, -2, 0, -1], af: [3, 1, 9, -1], ab: [-2, 2, -4, 1], lf: [2, 0, 3, 0], lb: [-2, 0, -3, 0], eyes: 'wide', mouth: 'open' }, F);
    a.scream = new Anim(true).key(pt, 8).key(S({ b: [0, 1, -2, 0, -1] }, pt), 8);
    const cw = S({ b: [0, 4, 2, 1, 2], af: [3, -1, 3, -5], ab: [2, -1, 1, -5], lf: [4, -2, 3, 0], lb: [2, -1, -2, 0], eyes: 'closed' }, F);
    a.cower = new Anim(true).key(cw, 5).key(S({ b: [1, 4, 2, 1, 2] }, cw), 5);
    a.flee = runCycle(S({ eyes: 'wide', mouth: 'open' }, F), { lean: 1, t: 3, arms: (near, far) => ({ af: swingArm(near, [2, -2, 3, -7], [2, -2, 4, -7], [3, -2, 5, -8]), ab: swingArm(far, [1, -2, 0, -7], [1, -2, 1, -7], [2, -2, 2, -8]) }) });
    // had enough of you popping up: over for a look (both hands up for the shrug: they've nothing in them)
    Object.assign(a, searching(F));
    for (const f of a.shrug.frames.slice(0, 2)) f.spec.ab = [-3, 3, -7, 0];
    return { anims: a, stance: F };
  }
  H.register('elfFolk', folk);

  const rigs = {};
  /** The rig for one of them (an id in LOOKS). */
  function rig(id) {
    if (!rigs[id]) rigs[id] = NT.HeroRig.forActor(LOOKS[id], H.forClass('elfFolk'));
    return rigs[id];
  }

  NT.ElfFolk = { LOOKS, IDS, rig, voice: (id) => (LOOKS[id] ? LOOKS[id].voice : 0) };
})(window.NT);
