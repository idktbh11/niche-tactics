/*
 * Vuka: the girl chained up in the goblins' cell, in the frostlands' cave. About seventeen, a samurai's look: a
 * white kosode (its left sleeve torn off, that forearm bandaged; its side ripped), a crimson hakama, a dark obi, white
 * tabi; black hair in a high ponytail tied with a red cord; amber eyes, and a scar down through her left eye. The
 * goblins' iron cuffs are on her wrists, and they stay on (the chains you cut are the cell's: js/game/states/cell-state.js
 * draws them, from the ring to wherever her cuffs are).
 *
 *   rig()        on the same rig as everyone else (js/art/characters.js has her hair, the kosode, the hakama, the
 *                torn sleeve, the bandage, the scar and the cuffs: app.hairStyle 'tail', topStyle 'kosode',
 *                hakama, torn, bandage, scar, cuffs)
 *   anims        chained up (hang: by her wrists to the ring in the wall, her feet off the floor): coming round,
 *                tugging at the chains, kicking, looking away, thinking; one chain cut (one: swinging from the
 *                other); and down (drop: 'land' as she hits the floor). Then on her feet, and she doesn't keep
 *                still: stretching, a bow, a hand behind her head, a finger up, a hand on her hip and the other
 *                going, arms crossed, a hand at her chin; the lunge at your collar ('grab': she has it), holding
 *                it, a yank, letting go (recoil); a stomp ('stomp': her foot comes down); hands on her hips;
 *                pointing, explaining (a hand going the whole time), pleading, pointing at your sword, a hop,
 *                rubbing her hands together (the looting), a shrug.
 *   portrait()   her head in the dialogue box, anime, the way the cutscene has her (charming: big amber eyes under
 *                heavy lashes, a small soft face, a bit of blush), turned three-quarters to the left (she's on the
 *                right of it): the fringe in points, a lock down either side of her face, the ponytail out behind
 *                (its red cord), streaks of blue sheen round her hair, the scar through her near eye; the kosode at
 *                her shoulders, the near one bare where the sleeve's gone. Anime faces: ^ ^, > <, her eyes gone
 *                white with shock, a wink, teeth (a whole row, never one) when she shouts; and marks - an anger
 *                mark, a sweat drop, shock lines, gloom down her forehead, red in the face, a sparkle. Each face:
 *                [eyes, brows, mouth, marks] in FACES. Talking, her mouth plainly opens and shuts (each mouth in
 *                MOUTHS has two ways it is, well apart, and the box swaps them). No shine in her eyes.
 *
 * Her hands (a finger up, pointing) are held items: NT.Characters.ITEMS.vukaFinger, vukaPoint.
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer } = NT;
  const H = NT.HeroAnims;
  const { S, mix, Anim, breathe, legTo, easeOut, easeInOut, HIP_Y, FOOT_Y } = H;
  const C = (h) => Color.toInt(h);
  const ramp = (hex, dark = 2, light = 2, step = 0.08) => Color.ramp(hex, dark, light, step).map(C);

  const SKIN = '#e9c3ae';
  const LOOK = {
    build: 'slender', skin: SKIN, hair: '#18171f', hairStyle: 'tail', cord: '#c42a3a', eyeColor: '#2a1612', lashes: true,
    top: '#dddce2', top2: '#dddce2', topStyle: 'kosode', collar: '#b42c3a', belt: '#28243a', himo: '#dad3c4',
    bottom: '#841f31', hakama: true, shoes: '#dddce2',
    torn: true, bandage: '#d8d0ba', scar: '#b8686c', cuffs: true,
  };

  // her hands, held up: a finger up, pointing
  const HAND = { S: SKIN, s: Color.mix(SKIN, '#7a4a40', 0.3) };
  NT.Characters.ITEMS.vukaFinger = { ax: 0, ay: 3, rows: NT.Sprite.rows(`
    S.
    S.
    s.
  `), map: HAND };
  NT.Characters.ITEMS.vukaPoint = { ax: -1, ay: 0, rows: NT.Sprite.rows(`
    SSS
  `), map: HAND };

  // --- animations ------------------------------------------------------------------------------

  /** Both legs bent for a crouch: the hips down by uy, the feet planted fx in front and bx behind. */
  const crouched = (uy, fx, bx) => ({ lf: legTo(1, HIP_Y + uy, fx, FOOT_Y), lb: legTo(-1, HIP_Y + uy, bx, FOOT_Y) });

  function vuka() {
    // stood easy, her weight on the back leg
    const base = S({ b: [0, 0, 0, 0, 0], af: [1, 4, 2, 8], ab: [-1, 4, -2, 8], lf: [2, 0, 3, 0], lb: [-1, 0, -1, 0], eyes: 'open', w: null });
    const breath = S({ b: [0, 1, 0, 0, 0], af: [1, 5, 2, 9], ab: [-1, 5, -2, 9] }, base);
    const a = {};
    a.idle = breathe(base, breath, 16, 9);
    a.talk = new Anim(true).key(base, 26).key(S({ b: [0, 0, 1, 0, 0] }, base), 14).key(base, 20).key(S({ b: [0, 1, 0, 0, 1] }, base), 12);

    // --- chained up ---------------------------------------------------------------------------
    // by the wrists, to the ring in the wall behind her: her arms up over her head, her back to the wall, her feet just
    // off the floor. Hanging there, head down, out of it
    const hung = S({ b: [0, -3, 0, 0, 2], af: [-2, -5, -4, -13], ab: [-3, -5, -6, -13], lf: [1, 1, 1, -2], lb: [-1, 1, -2, -2], eyes: 'closed' });
    const hung2 = S({ b: [0, -3, 0, 0, 3], lf: [1, 1, 2, -2] }, hung);
    const up = S({ b: [0, -3, 0, 0, 0], eyes: 'half' }, hung); // her head comes up
    const looking = S({ b: [0, -3, 0, 0, 0], eyes: 'open' }, hung);
    const tugA = S({ b: [1, -2, 2, 1, 0], af: [-2, -4, -4, -12], ab: [-3, -4, -6, -12], lf: [3, -1, 4, -3], lb: [-1, 1, -2, -2], eyes: 'wide' }, hung);
    const tugB = S({ b: [0, -3, -1, 0, 0], af: [-2, -5, -4, -13], ab: [-3, -5, -6, -13], lf: [1, 1, 1, -2], lb: [0, 1, 0, -2] }, tugA);
    const kickA = S({ lf: [4, -3, 6, -5], lb: [-1, 1, -1, -2] }, looking);
    const kickB = S({ lf: [1, 1, 1, -2], lb: [2, -2, 4, -4] }, looking);
    const leanOut = S({ b: [1, -3, 2, 1, 0], lf: [2, 0, 3, -2] }, looking); // (telling you about it)
    const away = S({ b: [0, -3, -1, -1, 2], eyes: 'half' }, hung); // looking away, down
    const thinking = S({ b: [0, -3, 0, 0, -1], eyes: 'open', lf: [2, 0, 3, -3], lb: [-1, 1, -2, -2] }, hung); // up at the roof
    a.hang = new Anim(true).key(hung, 40).key(mix(hung, hung2, 0.5), 14).key(hung2, 40).key(mix(hung, hung2, 0.5), 14);
    a.hangWake = new Anim().key(hung, 6).to(up, 3, 5, easeOut).key(up, 60);
    a.hangLook = new Anim(true).key(looking, 40).key(S({ b: [0, -3, 0, 0, 1] }, looking), 20);
    // (what the... who the hell?) a jerk at the chains, twice, then she glares out from them
    a.hangTug = new Anim().key(looking, 2).key(tugA, 5).key(tugB, 4).key(tugA, 5).key(tugB, 5).to(looking, 3, 4, easeOut).key(looking, 40);
    a.hangTalk = new Anim(true).key(leanOut, 30).key(S({ b: [1, -3, 2, 1, 1] }, leanOut), 16).key(leanOut, 22).key(looking, 18);
    a.hangKick = new Anim(true).key(kickA, 6).key(kickB, 6).key(kickA, 6).key(kickB, 6).key(looking, 20);
    a.hangAway = new Anim(true).key(away, 50).key(S({ b: [0, -3, -1, -1, 3] }, away), 30);
    a.hangThink = new Anim(true).key(thinking, 50).key(S({ lf: [2, 0, 4, -4] }, thinking), 20);
    // one chain cut: that arm drops, and she swings on the other, kicking
    const one = S({ b: [-1, -2, -1, 0, 1], af: [-2, -5, -4, -12], ab: [0, 3, 1, 7], lf: [3, -1, 4, -3], lb: [0, 1, -1, -1], eyes: 'wide' }, hung);
    const one2 = S({ b: [0, -2, 0, 0, 1], ab: [1, 3, 3, 6], lf: [1, 1, 2, -2], lb: [1, 0, 2, -2] }, one);
    a.one = new Anim(true).key(one, 7).key(mix(one, one2, 0.5), 5).key(one2, 7).key(mix(one, one2, 0.5), 5);
    // ...and down: she drops, lands in a crouch (a hand down on the floor: 'land'), and gets up
    const falling = S({ b: [0, -2, 0, 0, -1], af: [2, -2, 4, -6], ab: [-2, -2, -4, -5], lf: [2, 0, 2, -1], lb: [-1, 0, -2, -1], eyes: 'wide' });
    const landed = S(Object.assign({ b: [1, 6, 3, 0, 2], af: [3, 6, 5, 13], ab: [-2, 4, -3, 9], eyes: 'closed' }, crouched(6, 5, -4)));
    const rising = S(Object.assign({ b: [0, 3, 1, 0, 1], af: [2, 5, 3, 9], ab: [-1, 5, -2, 9], eyes: 'half' }, crouched(3, 4, -2)));
    a.drop = new Anim().key(falling, 4).mark('land').key(landed, 26).to(rising, 4, 5, easeInOut).key(rising, 10).to(base, 4, 5, easeOut).key(base, 30);

    // --- on her feet --------------------------------------------------------------------------
    // (ugh, finally!) a long stretch, right up on her toes, and her arms shaken out
    const reachUp = S({ b: [0, -1, -1, 0, -1], af: [-1, -5, -2, -13], ab: [-2, -5, -3, -13], lf: [2, 0, 2, -1], lb: [-1, 0, -1, -1], eyes: 'closed' }, base);
    const reachUp2 = S({ b: [0, -2, -1, 0, -1], af: [-1, -6, -2, -14], ab: [-2, -6, -3, -14] }, reachUp);
    const shakeA = S({ b: [0, 0, 0, 0, 1], af: [3, 4, 6, 6], ab: [-3, 4, -6, 6], eyes: 'closed' }, base);
    const shakeB = S({ af: [2, 5, 4, 9], ab: [-2, 5, -4, 9] }, shakeA);
    a.stretch = new Anim().key(base, 4).to(reachUp, 4, 5, easeOut).key(reachUp2, 30).key(reachUp, 8).to(base, 3, 4, easeInOut)
      .key(shakeA, 5).key(shakeB, 5).key(shakeA, 5).key(shakeB, 5).key(shakeA, 5).key(shakeB, 5).to(base, 3, 4, easeOut).key(base, 60);
    // (thank you, whoever you are) a little bow, her hands together in front of her
    const bowed = S({ b: [1, 1, 3, 1, 2], af: [2, 5, 4, 8], ab: [2, 5, 4, 8], eyes: 'closed' }, base);
    a.bow = new Anim().key(base, 3).to(bowed, 4, 5, easeInOut).key(bowed, 26).to(base, 4, 5, easeInOut).key(base, 60);
    // (i don't really know how i can repay you) a hand round the back of her head
    const sheepish = S({ b: [0, 0, -1, 0, 1], af: [4, -5, -3, -10], eyes: 'half' }, base);
    a.sheepish = new Anim(true).key(sheepish, 10).key(S({ af: [4, -5, -2, -9] }, sheepish), 10);
    // a finger up (wait, i have a question; or how about this?)
    const finger = S({ b: [0, 0, 0, 0, 0], af: [5, 2, 8, -3], item: 'vukaFinger' }, base);
    a.finger = new Anim().key(base, 2).to(finger, 3, 3, easeOut).key(S({ af: [5, 1, 8, -4] }, finger), 4).key(finger, 60);
    // a hand on her hip, the other one going as she talks
    const onHip = S({ ab: [-3, 4, -1, 8] }, base);
    const goA = S({ af: [3, 3, 7, 2] }, onHip), goB = S({ af: [3, 4, 7, 5] }, onHip), goC = S({ af: [3, 2, 6, 0] }, onHip);
    a.gesture = new Anim(true).key(goA, 18).to(goB, 3, 4, easeInOut).key(goB, 14).to(goC, 3, 4, easeInOut).key(goC, 16).to(goA, 3, 4, easeInOut);
    // arms crossed (listening; or turned away from you)
    const crossed = S({ b: [0, 0, -1, 0, 0], af: [3, 5, -1, 5], ab: [2, 5, 1, 4], lf: [2, 0, 3, 0], lb: [-2, 0, -2, 0] }, base);
    a.crossed = new Anim(true).key(crossed, 30).key(S({ b: [0, 1, -1, 0, 0] }, crossed), 18);
    a.crossedTap = new Anim(true).key(crossed, 14).key(S({ lf: [3, -1, 4, -1] }, crossed), 6).key(crossed, 14).key(S({ lf: [3, -1, 4, -1] }, crossed), 6).key(crossed, 30);
    // ...and her head down (i'll tell you about it later)
    const sunk = S({ b: [0, 1, 1, 0, 2], af: [3, 6, -1, 6], eyes: 'half' }, crossed);
    a.sulk = new Anim(true).key(sunk, 40).key(S({ b: [0, 1, 1, 0, 3] }, sunk), 24);
    // a hand at her chin (who's the guy?)
    const chin = S({ b: [0, 0, 0, 0, 1], af: [3, 3, 4, -2], ab: [2, 6, 1, 5] }, base);
    a.chin = new Anim(true).key(chin, 30).key(S({ b: [0, 0, 1, 0, 1] }, chin), 20);
    // (koa?!) the lunge at your collar: low, fast, both hands out ('grab': she has it); held; a yank (tell me!)
    const spring = S(Object.assign({ b: [0, 3, 2, 0, 0], af: [3, 3, 6, 3], ab: [2, 3, 5, 4], eyes: 'wide' }, crouched(3, 4, -3)));
    const lunge = S({ b: [3, 1, 4, 0, 0], af: [5, 0, 9, 0], ab: [4, 1, 8, 1], lf: [5, -1, 7, 0], lb: [-3, 0, -6, 0], eyes: 'wide' });
    // (her arms right out to your collar: her face a few pixels off yours, not into it)
    const grip = S({ b: [0, -1, 1, 0, 0], af: [5, 0, 10, -1], ab: [5, 1, 10, 0], lf: [3, 0, 4, 0], lb: [-2, 0, -3, 0], eyes: 'open' });
    const yanked = S({ b: [0, -1, -1, 0, 0], af: [5, 0, 11, -1], ab: [5, 1, 11, 0], lf: [2, 0, 3, 0], lb: [-3, 0, -4, 0] }, grip);
    a.lunge = new Anim().key(spring, 4).key(lunge, 6).mark('grab').key(grip, 60);
    a.grab = new Anim(true).key(grip, 40).key(S({ b: [0, -1, 2, 0, 0] }, grip), 20);
    a.yank = new Anim().key(grip, 3).key(yanked, 6).key(S({ b: [0, -1, 0, 0, 0] }, yanked), 4).key(grip, 60);
    // letting go of it (you blew up at her): hands up, leaning away, a step back
    const recoiled = S({ b: [-2, 0, -3, -1, 0], af: [2, 1, 4, -3], ab: [1, 1, 2, -3], lf: [2, 0, 3, 0], lb: [-3, 0, -5, 0], eyes: 'wide' });
    a.recoil = new Anim().key(grip, 2).key(recoiled, 30).to(S({ b: [-1, 0, -1, 0, 0] }, recoiled), 4, 5, easeOut).key(S({ b: [-1, 0, -1, 0, 0] }, recoiled), 60);
    // (damn it!) her foot up, and down hard ('stomp'), fists at her sides
    const footUp = S({ b: [0, 0, -1, 0, 1], af: [1, 5, 2, 9], ab: [-1, 5, -2, 9], lf: [4, -5, 4, -5], eyes: 'closed' }, base);
    const stamped = S({ b: [0, 2, 1, 0, 2], af: [1, 5, 1, 10], ab: [-1, 5, -1, 10], lf: [3, 0, 4, 0], eyes: 'closed' }, base);
    a.stomp = new Anim().key(base, 3).to(footUp, 3, 3, easeOut).key(footUp, 4).mark('stomp').key(stamped, 18).to(S({ b: [0, 1, 1, 0, 2] }, stamped), 3, 4).key(S({ b: [0, 1, 1, 0, 2] }, stamped), 60);
    // hands on her hips (okay, look)
    const hips = S({ b: [0, 0, -1, 0, 0], af: [-3, 5, 0, 8], ab: [-4, 4, -1, 8], lf: [2, 0, 4, 0], lb: [-2, 0, -3, 0] }, base);
    a.hips = new Anim(true).key(hips, 30).key(S({ b: [0, 1, -1, 0, 0] }, hips), 18);
    // the way on (out of the door, past you), and the rest of it, a hand going the whole time
    const point = S({ b: [0, 0, 1, 0, 0], af: [4, 1, 9, 0], ab: [-3, 4, -1, 8], item: 'vukaPoint' }, base);
    const palmUp = S({ b: [0, 0, 1, 0, 0], af: [3, 4, 7, 3], ab: [-3, 4, -1, 8] }, base);
    const circle = S({ b: [0, 0, 0, 0, 0], af: [3, 2, 6, -1], ab: [-3, 4, -1, 8] }, base);
    const chop = S({ b: [1, 0, 1, 0, 0], af: [4, 2, 8, 2], ab: [-3, 4, -1, 8] }, base);
    a.point = new Anim().key(base, 2).to(point, 3, 3, easeOut).key(point, 60);
    a.explain = new Anim(true).key(palmUp, 20).to(circle, 3, 4, easeInOut).key(circle, 12).to(palmUp, 3, 4, easeInOut).key(palmUp, 16).to(chop, 3, 4, easeInOut).key(chop, 14).to(palmUp, 3, 4, easeInOut);
    a.wave = new Anim(true).key(circle, 8).key(S({ af: [3, 2, 7, 0] }, circle), 8);
    // (please?) her hands together, up on her toes, leaning in
    const plead = S({ b: [1, -1, 2, 0, 0], af: [3, 3, 5, 2], ab: [3, 3, 5, 3], lf: [2, 0, 3, -1], lb: [-1, 0, -2, -1] }, base);
    a.plead = new Anim(true).key(plead, 10).key(S({ b: [1, 0, 2, 0, 1], lf: [2, 0, 3, 0], lb: [-1, 0, -2, 0] }, plead), 8);
    // (that sword you have) pointing at it
    const atSword = S({ b: [1, 0, 2, 0, 1], af: [4, 3, 8, 6], ab: [-3, 4, -1, 8], item: 'vukaPoint' }, base);
    a.atSword = new Anim().key(base, 2).to(atSword, 3, 3, easeOut).key(atSword, 60);
    // (thank you!) a hop, hands clasped; then rubbing her hands together (once i'm done looting this cave)
    const air = S({ b: [0, -4, 0, 0, -1], af: [3, 1, 5, -2], ab: [3, 1, 5, -1], lf: [2, -3, 2, -4], lb: [-1, -3, -2, -4], eyes: 'closed' });
    const down = S(Object.assign({ b: [0, 2, 1, 0, 1], af: [3, 3, 5, 2], ab: [3, 3, 5, 3], eyes: 'closed' }, crouched(2, 3, -2)));
    a.hop = new Anim().key(base, 2).key(down, 4).key(air, 8).key(down, 5).to(base, 3, 4, easeOut).key(base, 60);
    const rubA = S({ b: [0, 0, 1, 0, 1], af: [3, 4, 5, 3], ab: [3, 4, 5, 4], eyes: 'half' }, base);
    const rubB = S({ af: [3, 4, 6, 3], ab: [3, 4, 4, 4] }, rubA);
    a.rub = new Anim(true).key(rubA, 4).key(rubB, 4);
    // (a girl's gotta get money somehow?) a shrug, palms up
    const shrug = S({ b: [0, -1, -1, 0, 0], af: [3, 4, 6, 2], ab: [-3, 4, -6, 2], eyes: 'half' }, base);
    a.shrug = new Anim().key(base, 2).to(shrug, 3, 4, easeOut).key(shrug, 30).to(S({ b: [0, 0, -1, 0, 0] }, shrug), 3, 4).key(S({ b: [0, 0, -1, 0, 0] }, shrug), 60);
    return { anims: a, stance: base };
  }
  H.register('vuka', vuka);

  let vkRig = null;
  function rig() {
    if (!vkRig) vkRig = NT.HeroRig.forActor(LOOK, H.forClass('vuka'));
    return vkRig;
  }

  // --- the portrait ------------------------------------------------------------------------------
  //
  // Drawn the way the cutscene has her (js/art/samurai-art.js), anime: big amber eyes under a heavy line of lashes, a
  // small face coming to a soft point, a little blush, glossy black hair (blue where the light catches it, in streaks
  // round her head) with the fringe in points down to her brows, a long lock either side of her face and the ponytail
  // out behind. Three-quarters to the left (she's on the right of the box). Her faces are anime ones: ^ ^ when she's
  // happy, > < when she's had it, her eyes gone white with shock, an anger mark, a sweat drop. While she talks her
  // mouth opens and shuts, and plainly (MOUTHS: each has two, well apart). No shine in her eyes.

  const PW = 60, PH = 60;
  const hexes = (...a) => a.map(C);
  const P = {
    sk: hexes('#fde9de', '#f4d4c2', '#e4af9d', '#ca8b83', '#905659'), // lit, base, shade, deep, line
    blush: hexes('#f6bcb6', '#ef9fa0', '#dc7c84'),
    hair: hexes('#09080e', '#141320', '#1f1f2e', '#2d3148', '#47547c', '#6c7eb0'), // line, shadow, base, mid, sheen, sheen's brightest
    cord: hexes('#6e1220', '#bc2a3c', '#ea5462'),
    kosode: hexes('#77758c', '#b6b4c8', '#dedce7', '#f5f4f9'),
    collar: hexes('#5c0e1a', '#a42232', '#d43a4a'),
    line: C('#120e16'), lash: C('#4a2a30'),
    white: C('#f8f6fb'), whiteSh: C('#d2ccdc'),
    iris: hexes('#3a1a0a', '#7c4016', '#b86e2a', '#e8a44c'), pupil: C('#190a05'),
    brow: C('#2a1e26'),
    lip: C('#b45a64'), inside: C('#5c1a28'), tongue: C('#e6808a'), teeth: C('#ffffff'),
    scar: C('#d08c8a'), scarLid: C('#7a4248'),
    vein: hexes('#6e0e16', '#e2363c', '#ff8478'),
    sweat: hexes('#2a66b0', '#88c8f8', '#eaf8ff'),
    gloom: C('#5c58a4'), cold: C('#d2d0ec'),
    spark: hexes('#e8b840', '#fff2b8'),
    tear: hexes('#5c9ce0', '#bfe2ff'),
    lines: C('#f2f0ff'),
  };
  const HAIR = new Set(P.hair);

  /** A smooth line through the points (Catmull-Rom), as points `res` to a stretch: round, or open (its ends where they are). */
  function smooth(pts, closed = true, res = 5) {
    const out = [], n = pts.length;
    const at = (i) => pts[closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
      for (let k = 0; k < res; k++) {
        const t = k / res, t2 = t * t, t3 = t2 * t;
        out.push([0, 1].map((j) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)));
      }
    }
    if (!closed) out.push(pts[n - 1]);
    return out;
  }

  /** Pixels along a smooth open line (from `from` to `to` of the way along it, 0-1); only over `only`, if given. */
  function trace(b, pts, c, from = 0, to = 1, only = null) {
    const s = smooth(pts, false, 8), a = Math.floor(from * (s.length - 1)), z = Math.ceil(to * (s.length - 1));
    const put = only ? (x, y) => { if (only.has(b.get(Math.floor(x), Math.floor(y)))) b.set(x, y, c); } : (x, y) => b.set(x, y, c);
    for (let i = a; i < z; i++) {
      const [x0, y0] = s[i].map(Math.round), [x1, y1] = s[i + 1].map(Math.round);
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
      for (let k = 0; k <= n; k++) put(Math.round(x0 + ((x1 - x0) * k) / n), Math.round(y0 + ((y1 - y0) * k) / n));
    }
  }

  // a lock of hair: down its left side from the root to its tip (a point), back up the right
  const lockPoly = (L, R) => smooth(L, false).concat(smooth(R, false).slice(1));

  // the face: a soft jaw coming to a small chin, three-quarters to the left
  const FACE = [[14, 12], [12.6, 19], [12.2, 26], [12.8, 31.5], [14.3, 35.8], [16.8, 39.6], [19.6, 42.2], [21.8, 43.2], [24.2, 42.8], [28.4, 40.6], [32.6, 37.4], [35.8, 33.6], [37.8, 28.6], [38.6, 21.5], [37.6, 13]];
  const JAW = [[15.8, 38.6], [18.8, 41.6], [21.8, 43.2], [24.4, 42.7], [28.4, 40.6], [32.6, 37.4], [35.8, 33.6]];

  // the hair: the ponytail out behind; a lock down either side of her face; the fringe, in points (outside in, the long
  // one between her eyes last, on top)
  const TAIL = lockPoly([[41, 6], [46, 2], [52, 2.5], [56.5, 8], [58.5, 17], [58, 28], [56, 39], [53, 49], [49.5, 58]],
    [[49.5, 58], [50.5, 48], [51.5, 37], [51.5, 27], [50, 18], [46.5, 12], [43, 10]]);
  const SIDES = [
    { L: [[13.5, 10], [9.8, 18], [8.6, 27], [9.4, 35], [11.5, 42]], R: [[11.5, 42], [12.4, 34], [12.6, 25], [14, 16], [18, 9]] },
    { L: [[36.5, 12], [37, 23], [36.4, 33], [37.4, 42], [38.8, 50]], R: [[38.8, 50], [40.4, 40], [41.6, 29], [42.2, 20], [42, 13]] },
  ];
  const FRINGE = [
    { L: [[34.5, 8], [36.6, 15], [38.4, 21.5]], R: [[38.4, 21.5], [40.4, 16], [41, 11]] },
    { L: [[30, 6], [32, 13.5], [34, 19.6]], R: [[34, 19.6], [35.8, 13.5], [37.5, 8]] },
    { L: [[14.5, 9], [13.4, 15], [14.2, 20.4]], R: [[14.2, 20.4], [17.4, 14.5], [21, 6.5]] },
    { L: [[24, 5.5], [24.8, 13], [27.2, 19.4]], R: [[27.2, 19.4], [30, 13], [32, 6]] },
    { L: [[18.5, 6.5], [18.8, 16], [21.4, 26.4]], R: [[21.4, 26.4], [23.2, 17], [26, 5.5]] },
  ];

  /** Her hair behind her head: the ponytail (and its cord), the crown, the back of her head. */
  function hairBack(b) {
    const Hr = P.hair, Cd = P.cord;
    b.poly(TAIL, Hr[2]);
    trace(b, [[50.4, 15], [53.4, 26], [53.6, 38], [51.6, 50]], Hr[1]); // partings down it
    trace(b, [[51.2, 20], [51.8, 30], [51.2, 40], [50.4, 50]], Hr[1], 0, 0.8);
    trace(b, [[57, 16], [57.2, 26], [55.6, 37]], Hr[3]); // the light down its outside...
    trace(b, [[46.6, 4.4], [50.6, 3.9], [54, 6.6], [55.8, 11]], Hr[4]); // ...and the sheen over the top of it
    trace(b, [[47.6, 5.4], [50.8, 5], [53.2, 7.4]], Hr[4]);
    trace(b, [[49, 4], [51.4, 4]], Hr[5]);
    b.ellipse(37.5, 17.5, 10, 13, Hr[1]);
    b.ellipse(27, 18, 17.5, 15.5, Hr[2]);
    trace(b, [[43.4, 9.4], [45, 12.6], [45.8, 16]], Hr[3]); // the light, round the back of her head
    // the cord round the root of it, and its ends hanging
    b.poly([[42, 5.4], [44.2, 3.8], [46.2, 7.4], [43.6, 9]], Cd[1]);
    b.line(42.4, 5, 44, 4, Cd[2]);
    b.line(44, 8.6, 45.8, 7.4, Cd[0]);
    b.line(45.4, 8.6, 47, 12.4, Cd[1]);
    b.line(46.4, 8.2, 48.4, 11, Cd[0]);
  }

  /** Her shoulders, the kosode (crossed left over right, the red of the under-collar inside it), her neck. */
  function body(b) {
    const Sk = P.sk, K = P.kosode, Cl = P.collar;
    b.poly(smooth([[-1, 55], [4, 51], [12, 48.5], [21, 46.6], [27, 45.8], [36, 45.4], [44, 46.4], [52, 49], [57, 52.6], [61, 57]], false).concat([[61, 61], [-1, 61]]), K[2]);
    b.poly([[-1, 56], [3, 52], [8, 50.2], [5, 61], [-1, 61]], K[3]); // the light on her far shoulder
    // the near shoulder's bare (the sleeve torn off it): her arm, the ragged edge of the kosode, a thread or two
    b.poly(smooth([[43.5, 46.6], [50, 48.4], [55.6, 51.6], [58.6, 55], [61, 59]], false).concat([[61, 61], [47, 61], [45.2, 54]]), Sk[1]);
    b.poly([[45.2, 54], [47, 61], [52, 61], [49, 55]], Sk[2]);
    for (let y = 47; y <= 60; y++) {
      const x = Math.round(43.5 + (y - 47) * 0.27) + [0, 1, 0, -1, 1, 0, 1][y % 7];
      b.set(x, y, K[3]);
      b.set(x + 1, y, K[1]);
    }
    b.set(46, 52, K[3]); b.set(47, 53, K[3]); b.set(47, 58, K[3]);
    // the neck, in the shadow of her jaw
    b.poly([[25.6, 37], [33, 34.6], [33.6, 47], [25, 47.4]], Sk[2]);
    b.poly([[25.6, 37], [33, 34.6], [33.4, 39.4], [25.6, 41.8]], Sk[3]);
    // the collar: white either side, the red under it, her throat in the V
    const A1 = [22.4, 45.6], A2 = [35.6, 44.6], V = [27, 59];
    b.poly([[A1[0] - 4.5, A1[1] + 0.8], [A1[0] - 1, A1[1]], [A2[0] + 1, A2[1]], [A2[0] + 4.5, A2[1] + 0.8], [V[0], V[1] + 6]], K[3]);
    b.poly([[A1[0] - 1, A1[1]], [A2[0] + 1, A2[1]], [V[0], V[1] + 1.5]], Cl[1]);
    b.poly([[A1[0] + 1.4, A1[1] - 0.2], [A2[0] - 1.4, A2[1] - 0.2], [V[0], V[1] - 2.4]], Sk[2]);
    b.line(A1[0] - 1, A1[1] + 0.5, V[0] - 0.5, V[1] + 1, Cl[0]); // the far side of it, in shadow
    b.line(A2[0] + 1, A2[1], V[0] + 0.5, V[1] + 1, Cl[2]);
    b.line(A1[0] - 4.5, A1[1] + 1.2, V[0] - 1, V[1] + 6, K[1]); // the collar's outer edges
    b.line(A2[0] + 4.5, A2[1] + 1.2, V[0] + 1, V[1] + 6, K[1]);
  }

  /** The face: skin, the jaw, a light little nose. */
  function face(b) {
    const Sk = P.sk;
    b.poly(smooth(FACE), Sk[1]);
    trace(b, JAW, Sk[3]);
    b.set(19, 33, Sk[3]); // the nose: its shadow, and the light on its tip
    b.set(20, 33, Sk[2]);
    b.set(19, 32, Sk[0]);
  }

  /** The hair in front: the locks down the sides of her face, the fringe; their partings, the light in streaks across them. */
  function hairFront(b) {
    const Hr = P.hair;
    for (const k of SIDES.concat(FRINGE)) {
      b.poly(lockPoly(k.L, k.R), Hr[2]);
      trace(b, k.L, Hr[1], 0.3, 1); // where it lies over the one behind: a dark line down each side
      trace(b, k.R, Hr[1], 0, 0.7);
      // the sheen: a streak down the middle of it, where the band of light round her head crosses it
      const Ls = smooth(k.L, false, 8), Rs = smooth(k.R, false, 8).reverse(), n = 40;
      const pts = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n, a = Ls[Math.round(t * (Ls.length - 1))], z = Rs[Math.round(t * (Rs.length - 1))];
        const x = (a[0] + z[0]) / 2, y = (a[1] + z[1]) / 2, yb = band(x);
        if (Math.abs(y - yb) <= 2.2) pts.push([x, y]);
      }
      if (pts.length < 2) continue;
      trace(b, pts, Hr[4], 0, 1, HAIR);
      trace(b, pts.map(([x, y]) => [x - 1, y]), Hr[4], 0.3, 0.75, HAIR); // (wider in the middle)
      if (pts[0][0] < 30) trace(b, pts, Hr[5], 0.35, 0.65, HAIR); // brightest toward the light
    }
  }

  /** How far down her head the band of light round it is, at x: highest over the middle, lower round the sides. */
  function band(x) {
    const u = Math.min(0.97, Math.abs(x - 25) / 19);
    return 26.5 - 16 * Math.sqrt(1 - u * u);
  }

  /** Shadow on her forehead under the fringe, and down the side of her face by the near lock. */
  function shade(b) {
    const Sk = P.sk;
    for (let y = 1; y < 46; y++) {
      for (let x = 0; x < PW; x++) {
        if (b.get(x, y) !== Sk[1]) continue;
        if (HAIR.has(b.get(x, y - 1)) || (x > 33 && HAIR.has(b.get(x + 1, y))) || (x > 34 && y < 36)) b.set(x, y, Sk[2]);
      }
    }
  }

  /** A bit of colour in her cheeks (more when she's embarrassed: lines across them). */
  function cheeks(b, strong) {
    const Sk = P.sk, Bl = P.blush;
    for (const [x0, y0, w] of [[27, 32, 5], [13, 32, 3]]) {
      for (let x = x0; x < x0 + w; x++) {
        for (let y = y0; y < y0 + 2; y++) {
          if (b.get(x, y) !== Sk[1] && b.get(x, y) !== Sk[2]) continue;
          if (strong || (x + y) % 2 === 0 || y === y0) b.set(x, y, strong ? Bl[1] : Bl[0]);
        }
      }
      if (strong) for (let x = x0; x < x0 + w; x += 2) { b.set(x + 1, y0, Bl[2]); b.set(x, y0 + 1, Bl[2]); }
    }
  }

  // --- her eyes ----------------------------------------------------------------------------------

  // the opening of each (its top-left, how wide and tall), which way its outer corner is, and its iris: width, where
  // it sits from the left when she's looking at you, the pupil's width
  const EYE = {
    near: { x: 25, y: 25, w: 7, h: 5, out: 1, iw: 4, ix: 1, pw: 2 },
    far: { x: 14, y: 25, w: 5, h: 5, out: -1, iw: 3, ix: 0, pw: 1 },
  };

  /**
   * An open eye. o: lid (rows the upper lid's come down), lower (rows the lower one's come up), slant (the lid down
   * toward the inner corner: angry; under 0, toward the outer: sad), raise (opened wider: rows more at the top),
   * ix / iy / iw / ih (the iris: where, how big), pupil ('dot': small with fright; 'none': gone white), tear.
   */
  function eye(b, E, o = {}) {
    const raise = o.raise || 0, lid = o.lid || 0, lower = o.lower || 0, slant = o.slant || 0;
    const top = E.y - raise, h = E.h + raise;
    const cols = [];
    for (let c = 0; c < E.w; c++) {
      const t = (E.out > 0 ? c : E.w - 1 - c) / (E.w - 1); // 0: the inner corner, 1: the outer
      let y0 = top + lid + Math.round(slant > 0 ? slant * (1 - t) : -slant * t);
      let y1 = top + h - 1 - lower;
      if (c === 0 || c === E.w - 1) { y0 += 1; y1 -= 1; } // (its corners cut off)
      if (E.out > 0 ? c === 0 : c === E.w - 1) y1 -= 1; // (and its inner one smaller)
      cols.push([E.x + c, y0, y1]);
    }
    // the white, the iris (dark under the lid, light at the bottom), the pupil
    const iw = o.iw || E.iw, ix = E.x + (o.ix !== undefined ? o.ix : E.ix);
    const iy0 = o.iy !== undefined ? E.y + o.iy : top, ih = o.ih || h;
    for (const [x, y0, y1] of cols) {
      for (let y = y0; y <= y1; y++) {
        const inIris = x >= ix && x < ix + iw && y >= iy0 && y < iy0 + ih && !((x === ix || x === ix + iw - 1) && (y === iy0 + ih - 1) && iw > 2);
        let c = y === y0 ? P.whiteSh : P.white;
        if (inIris && o.pupil !== 'none') {
          const r = (y - iy0) / Math.max(1, ih - 1);
          c = r < 0.2 ? P.iris[0] : r < 0.45 ? P.iris[1] : r < 0.8 ? P.iris[2] : P.iris[3];
          if (y === y0 && r >= 0.2) c = P.iris[1];
        }
        b.set(x, y, c);
      }
    }
    if (o.pupil !== 'none') {
      const pw = o.pupil === 'dot' ? 1 : E.pw, px = ix + Math.floor((iw - pw) / 2);
      const py = iy0 + Math.max(1, Math.floor(ih * 0.3)), ph = o.pupil === 'dot' ? 1 : Math.max(1, Math.round(ih * 0.4));
      for (let x = px; x < px + pw; x++) for (let y = py; y < py + ph; y++) {
        const col = cols.find((cc) => cc[0] === x);
        if (col && y >= col[1] && y <= col[2]) b.set(x, y, P.pupil);
      }
    } else {
      // gone white: a speck where it was
      const col = cols[Math.floor(E.w / 2)];
      b.set(col[0], Math.round((col[1] + col[2]) / 2), P.iris[1]);
    }
    // the lid's line along the top: heavy, thicker over the middle, out past the outer corner and flicking up
    for (const [x, y0] of cols) {
      b.set(x, y0 - 1, P.line);
      const c = x - E.x;
      if (c > 0 && c < E.w - 1) b.set(x, y0 - 2, P.line);
    }
    const oc = E.out > 0 ? cols[E.w - 1] : cols[0], ic = E.out > 0 ? cols[0] : cols[E.w - 1];
    const ox = oc[0] + E.out;
    b.set(ox, oc[1] - 1, P.line); b.set(ox, oc[1], P.line); b.set(ox, oc[1] + 1, P.lash);
    b.set(ox + E.out, oc[1] - 2, P.line); // the flick
    b.set(ox + E.out, oc[1], P.lash); // a lash below it
    b.set(oc[0], oc[1] - 2, P.line);
    b.set(ic[0] - E.out, ic[1], P.line); // down into the inner corner
    // the lower lid: a fine line under the outer part of it
    for (const [x, , y1] of cols) {
      const c = E.out > 0 ? x - E.x : E.x + E.w - 1 - x;
      if (c >= 1) b.set(x, y1 + 1, o.tear ? P.tear[1] : P.lash);
    }
    if (lid >= 2) for (let c = 1; c < E.w - 1; c++) b.set(E.x + c, top - 1, P.sk[2]); // the crease of the lid, above
  }

  /** A closed eye: 'happy' (^), 'calm' (a curve down: content), 'shut' (squeezed: > <). */
  function closed(b, E, kind) {
    const L = P.line, x0 = E.x, x1 = E.x + E.w - 1, y = E.y + 1;
    const mid = (x0 + x1) / 2, half = (x1 - x0) / 2 + 1;
    if (kind === 'happy') {
      // ^: up from either corner to the middle
      for (let x = x0 - 1; x <= x1 + 1; x++) {
        const d = Math.abs(x - mid) / half, yy = Math.round(y + d * 2.4);
        b.set(x, yy, L);
        if (d < 0.6) b.set(x, yy - 1, L);
      }
      b.set(E.out > 0 ? x1 + 2 : x0 - 2, y + 2, L); // a lash off the outer end
    } else if (kind === 'calm') {
      for (let x = x0 - 1; x <= x1 + 1; x++) b.set(x, Math.round(y + 2.4 - (Math.abs(x - mid) / half) * 1.6), L);
      b.set(E.out > 0 ? x1 + 2 : x0 - 2, y + 1, L);
      b.set(E.out > 0 ? x1 + 1 : x0 - 1, y + 2, P.lash);
    } else {
      // > or <: the point toward her nose
      const tipX = E.out > 0 ? x0 : x1, backX = E.out > 0 ? x1 + 1 : x0 - 1;
      b.line(backX, y - 1, tipX, y + 1, L);
      b.line(backX, y + 3, tipX, y + 1, L);
      b.line(backX, y - 2, backX - E.out, y - 1, L);
    }
  }

  // her eyes, for each look: [near, far] - an open eye's options, or a closed eye's kind
  const LOOKS = {
    open: [{}, {}],
    level: [{ lid: 1, slant: 1 }, { lid: 1, slant: 1 }],
    half: [{ lid: 2 }, { lid: 2 }],
    sleepy: [{ lid: 3, ih: 3, iy: 2 }, { lid: 3, ih: 3, iy: 2 }],
    smug: [{ lid: 2, lower: 1, ix: 0 }, { lid: 2, lower: 1 }],
    wide: [{ raise: 1, iw: 3, ix: 2, ih: 3, iy: 0, pupil: 'dot' }, { raise: 1, iw: 2, ix: 1, ih: 3, iy: 0, pupil: 'dot' }],
    blank: [{ raise: 1, pupil: 'none' }, { raise: 1, pupil: 'none' }],
    narrow: [{ slant: 2, lower: 1 }, { slant: 2, lower: 1 }],
    aside: [{ ix: 3 }, { ix: 2 }],
    asideHalf: [{ lid: 2, ix: 3 }, { lid: 2, ix: 2 }],
    asideNarrow: [{ slant: 1, lid: 1, lower: 1, ix: 3 }, { slant: 1, lid: 1, lower: 1, ix: 2 }],
    up: [{ ix: 2, iy: -1, ih: 4 }, { ix: 1, iy: -1, ih: 4 }],
    down: [{ lid: 1, slant: -1, iy: 2, ih: 4 }, { lid: 1, slant: -1, iy: 2, ih: 4 }],
    soft: [{ lid: 1, lower: 1 }, { lid: 1, lower: 1 }],
    big: [{ raise: 1, iw: 5, ix: 1, tear: true }, { raise: 1, iw: 4, ix: 0, tear: true }],
    happy: ['happy', 'happy'],
    calm: ['calm', 'calm'],
    shut: ['shut', 'shut'],
    wink: ['happy', {}],
  };

  function eyes(b, look) {
    const [n, f] = LOOKS[look] || LOOKS.open;
    for (const [E, o] of [[EYE.near, n], [EYE.far, f]]) {
      if (typeof o === 'string') closed(b, E, o);
      else eye(b, E, o);
    }
  }

  // --- brows, mouth, the scar, the marks ---------------------------------------------------------

  // each brow, inner end to outer: [near, far], as heights over where it usually sits
  const BROWS = {
    flat: [[0, -1, -1, 0], [0, -1, 0]],
    raised: [[-1, -2, -2, -1], [-1, -2, -1]],
    up: [[-2, -3, -3, -2], [-2, -3, -2]],
    angry: [[2, 1, 0, -1], [2, 1, -1]],
    worried: [[-2, -1, 0, 1], [-2, -1, 1]],
    skeptic: [[-1, -2, -3, -2], [1, 1, 1]],
    low: [[1, 1, 1, 1], [1, 1, 1]],
    disgust: [[0, 1, 0, -1], [0, 1, -1]],
  };

  function brows(b, kind) {
    const [n, f] = BROWS[kind] || BROWS.flat;
    const draw = (xs, base, hs) => {
      const pts = xs.map((x, i) => [x, base + hs[i]]);
      for (let i = 0; i < pts.length - 1; i++) b.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], P.brow);
      b.set(pts[0][0], pts[0][1] + 1, P.brow); // a little heavier at the inner end
    };
    draw([25, 27, 30, 32], 21, n); // the near one (its inner end on the left)
    draw([18, 16, 13], 21, f); // the far one
  }

  // mouths, each as [the row its top's on, its rows] (centred on x 21): `rest`, how it sits (and how it is between
  // words), and `flap`, how it is the rest of the time she's talking - the box swaps the two while she speaks, so the
  // two are well apart: shut and open, or open and wide open, or a shout and its teeth together. Teeth: a whole row of
  // them or none.
  const MOUTHS = {
    flat: { rest: [38, ['.ll.']], flap: [37, ['lllll', 'lmmml', '.ltl.']] },
    small: { rest: [38, ['.ll.']], flap: [37, ['.lll.', 'lmmml', '.lll.']] },
    smile: { rest: [37, ['l..l', '.ll.']], flap: [37, ['l...l', 'lmmml', '.ltl.']] },
    grin: { rest: [36, ['llllll', 'lTTTTl', 'lmmmml', '.mttm.', '..ll..']], flap: [37, ['l....l', '.llll.']] },
    open: { rest: [37, ['.ll.', 'lmml', '.ll.']], flap: [36, ['.ll.', 'lmml', 'lmml', 'lmml', '.tt.']] },
    o: { rest: [37, ['.l.', 'lml', '.l.']], flap: [36, ['.ll.', 'lmml', 'lmml', 'lmml', '.ll.']] },
    O: { rest: [36, ['.lll.', 'lmmml', 'lmmml', 'lmmml', '.lll.']], flap: [38, ['.lll.', 'lmtml', '.lll.']] },
    shout: { rest: [36, ['llllll', 'lTTTTl', 'lmmmml', 'lmmmml', '.mttm.', '..ll..']], flap: [37, ['llllll', 'lTTTTl', '.mttm.', '..ll..']] },
    snarl: { rest: [37, ['lllll', 'lTTTl', '.lll.']], flap: [37, ['lllll', 'lTTTl', 'lmmml', 'lmtml', '.lll.']] },
    teeth: { rest: [37, ['llllll', 'lTTTTl', 'llllll', 'lTTTTl', 'llllll']], flap: [36, ['llllll', 'lTTTTl', 'lmmmml', 'lmmmml', 'lTTTTl', 'llllll']] },
    grimace: { rest: [37, ['lllll', 'lTTTl', 'lllll', 'l...l']], flap: [37, ['lllll', 'lTTTl', 'lmmml', 'lTTTl', 'lllll']] },
    pout: { rest: [38, ['.ll.', 'l..l']], flap: [37, ['.ll.', 'lmml', 'lmml', '.ll.']] },
    cat: { rest: [38, ['l.l.l', '.l.l.']], flap: [37, ['l...l', 'lllll', '.lml.', '..l..']] },
    smirk: { rest: [37, ['....l', '.lll.']], flap: [37, ['....l', '.llll', '.lmml', '..tt.']] },
    frown: { rest: [38, ['.lll.', 'l...l']], flap: [37, ['.lll.', 'lmmml', 'lmtml', 'l...l']] },
    wavy: { rest: [38, ['.l.l.', 'l.l.l']], flap: [37, ['.lll.', 'lmmml', 'lmmml', 'l.l.l']] },
    tongue: { rest: [37, ['l...l', '.lll.', '..tt.']], flap: [37, ['lllll', 'lmmml', '.mtm.', '..l..']] },
  };

  function mouth(b, kind, talking) {
    const M = MOUTHS[kind] || MOUTHS.flat, [y, rows] = talking ? M.flap : M.rest;
    b.template(rows, { l: P.lip, m: P.inside, t: P.tongue, T: P.teeth }, 21 - Math.floor((rows[0].length - 1) / 2), y);
  }

  /**
   * The scar, after the brows: from her forehead down through the near brow (a gap in it) and over the lid, then on
   * down her cheek from under the eye. Fine, and pale: an old one. Only over skin, the brow and the lid's line.
   */
  function scar(b) {
    const Sk = P.sk;
    const path = [[30, 16], [30, 17], [30, 18], [30, 19], [30, 20], [30, 21], [29, 22], [29, 23], [29, 31], [29, 32], [28, 33], [28, 34], [28, 35]];
    for (const [x, y] of path) {
      const c = b.get(x, y);
      if (c === P.line) b.set(x, y, P.scarLid);
      else if (c === P.brow) b.set(x, y, Sk[1]);
      else if (Sk.includes(c) || P.blush.includes(c)) b.set(x, y, P.scar);
    }
  }

  /** Anime marks, over it all: an anger mark, a sweat drop, shock lines, gloom, a sparkle. */
  function mark(b, kind) {
    if (kind === 'vein') {
      // an anger mark up on her head: a cross of veins (four bent strokes, their corners in toward a gap in the middle)
      const [R0, R1] = P.vein, x0 = 11, y0 = 1, on = new Set();
      const shape = ['...1.1...', '...1.1...', '..1...1..', '111...111', '.........', '111...111', '..1...1..', '...1.1...', '...1.1...'];
      shape.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '1') on.add((x0 + x) + ',' + (y0 + y)); }));
      for (const k of on) {
        const [x, y] = k.split(',').map(Number);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!on.has((x + dx) + ',' + (y + dy))) b.set(x + dx, y + dy, R0);
      }
      for (const k of on) { const [x, y] = k.split(',').map(Number); b.set(x, y, R1); }
    } else if (kind === 'sweat') {
      // a drop down the side of her head
      const [S0, S1, S2] = P.sweat;
      b.template(['..0..', '.010.', '.010.', '01110', '01210', '01110', '.000.'], { 0: S0, 1: S1, 2: S2 }, 43, 14);
    } else if (kind === 'shock') {
      // lines out from her head
      for (const [x0, y0, x1, y1] of [[2, 15, 5, 16], [3, 9, 6, 11], [8, 3, 9, 6]]) b.line(x0, y0, x1, y1, P.lines);
    } else if (kind === 'gloom') {
      // the colour gone out of her forehead, and lines down it
      for (let y = 0; y < 24; y++) for (let x = 0; x < PW; x++) {
        const c = b.get(x, y);
        if (c === P.sk[1] || c === P.sk[0] || c === P.sk[2]) b.set(x, y, P.cold);
      }
      for (const [x, y0, y1] of [[16, 11, 22], [19, 13, 23], [24, 9, 21], [27, 12, 22], [30, 10, 21], [33, 13, 22], [36, 11, 20]]) {
        for (let y = y0; y <= y1; y++) if (b.get(x, y) !== P.line && b.get(x, y) !== P.white && b.get(x, y) !== P.brow) b.set(x, y, P.gloom);
      }
    } else if (kind === 'sparkle') {
      const [Y0, Y1] = P.spark;
      b.template(['..0..', '..1..', '01110', '..1..', '..0..'], { 0: Y0, 1: Y1 }, 45, 25);
    }
  }

  // her expressions: [eyes, brows, mouth, marks ('blushed': red in the face)]
  const FACES = {
    neutral: ['open', 'flat', 'flat', []],
    groggy: ['sleepy', 'flat', 'small', []],
    startled: ['wide', 'up', 'open', ['shock']],
    hostile: ['narrow', 'angry', 'snarl', []],
    annoyed: ['half', 'low', 'flat', []],
    disgust: ['asideNarrow', 'disgust', 'grimace', ['gloom']],
    thinking: ['up', 'skeptic', 'pout', []],
    impatient: ['narrow', 'angry', 'shout', ['vein']],
    relief: ['happy', 'raised', 'grin', []],
    grateful: ['soft', 'worried', 'smile', []],
    sheepish: ['aside', 'worried', 'wavy', ['blushed', 'sweat']],
    curious: ['open', 'skeptic', 'o', []],
    serious: ['level', 'low', 'flat', []],
    shocked: ['blank', 'up', 'O', ['gloom', 'shock']],
    furious: ['narrow', 'angry', 'shout', ['vein']],
    taken: ['wide', 'worried', 'wavy', ['sweat']],
    frustrated: ['shut', 'angry', 'teeth', ['vein']],
    sulk: ['asideHalf', 'disgust', 'pout', []],
    sad: ['down', 'worried', 'frown', []],
    bossy: ['smug', 'skeptic', 'smirk', []],
    explain: ['open', 'raised', 'small', []],
    pleading: ['big', 'worried', 'wavy', ['blushed']],
    smug: ['smug', 'raised', 'cat', []],
    happy: ['happy', 'raised', 'grin', []],
    cheeky: ['wink', 'raised', 'tongue', ['sparkle']],
  };

  // the line round her: each colour's own
  const OUTLINE = new Map();
  for (const [list, c] of [[P.hair, P.hair[0]], [P.sk, P.sk[4]], [P.blush, P.sk[4]], [P.kosode, P.kosode[0]], [P.collar, P.collar[0]], [P.cord, P.cord[0]]]) {
    for (const k of list) OUTLINE.set(k, c);
  }

  const cache = new Map();
  function portrait(expression, talking = false) {
    const key = expression + '|' + (talking ? 1 : 0);
    let f = cache.get(key);
    if (!f) {
      const [look, brow, mouthKind, marks] = FACES[expression] || FACES.neutral;
      const b = new PixelBuffer(PW, PH);
      hairBack(b);
      body(b);
      face(b);
      eyes(b, look);
      mouth(b, mouthKind, talking);
      hairFront(b);
      shade(b);
      cheeks(b, marks.includes('blushed'));
      brows(b, brow);
      scar(b);
      b.outline((n) => OUTLINE.get(n) || Color.darkenInt(n, 0.45));
      for (const m of marks) if (m !== 'blushed') mark(b, m);
      f = { canvas: b.toCanvas() };
      cache.set(key, f);
    }
    return f;
  }

  NT.VukaArt = { LOOK, rig, portrait, EXPRESSIONS: Object.keys(FACES) };
})(window.NT);
