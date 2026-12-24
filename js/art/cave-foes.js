/*
 * The frost goblins (the frostlands' cave: js/game/play/cave-foes.js), drawn by the same character generator and rig
 * as everyone else (js/art/characters.js, js/art/hero-rig.js): the goblin build (short, a big head, a bit of a belly,
 * long arms), pale frosty-green skin, yellow eyes, a long ear, a hooked nose and a grin with a tooth in it
 * (app.goblin). Three kinds, by what they carry:
 *
 *   club     a lump of ice on a bone (NT.Weapons 'iceClub'), and a fur vest
 *   spear    a stick with an icicle lashed to it ('iceSpear'), and a fur cap
 *   thrower  nothing in its hands but snowballs (ITEMS.snowball), and a white tuft of hair
 *
 * Each has an animation library of its own ('goblinClub', 'goblinSpear', 'goblinThrow': js/art/hero-anims.js
 * builds them, shared poses and all): standing about hunched over, a scurry, its attack (a big overhead swing; a
 * jab; a scoop and a throw), a drop from the ceiling and the landing, and - for the ring and the crowd round it -
 * cheering, jeering, a gasp, and running away. rig(kind, tint) gives a rig (tint: one of SKINS, so a crowd isn't
 * all the same goblin).
 */
(function (NT) {
  'use strict';

  const HA = NT.HeroAnims;

  // pale and frosty, a little different from one to the next
  const SKINS = ['#8cc4ae', '#9cc8bc', '#80b8a8', '#a4ccb4'];

  const KINDS = {
    club: {
      build: 'goblin', skin: SKINS[0], top: SKINS[0], top2: '#e4ddd0', topStyle: 'vest', shortSleeves: true,
      bottom: '#5a4a3e', shoes: '#3e322a', belt: '#3e2c22', hair: '#2c4a40', hairStyle: 'none', brows: true,
      eyeColor: '#ffd23a', goblin: true, weapon: 'iceClub',
    },
    spear: {
      build: 'goblin', skin: SKINS[1], top: '#6e5a48', top2: '#6e5a48', topStyle: 'shirt', shortSleeves: true,
      bottom: '#4a3e36', shoes: '#3a2e28', belt: '#2e241e', hair: '#2c4a40', hairStyle: 'none', brows: true,
      eyeColor: '#ffd23a', goblin: true, weapon: 'iceSpear', hat: 'beanie', hatColor: '#d8d2c2',
    },
    thrower: {
      build: 'goblin', skin: SKINS[2], top: SKINS[2], top2: '#8a7058', topStyle: 'vest', shortSleeves: true,
      bottom: '#5e4c40', shoes: '#3e322a', belt: '#3e2c22', hair: '#eef2f6', hairStyle: 'mohawk', brows: true,
      eyeColor: '#ffd23a', goblin: true,
    },
  };

  // a snowball in the hand (the thrower's)
  NT.Characters.ITEMS.snowball = { ax: 1, ay: 1, rows: NT.Sprite.rows(`
    .WW.
    WWWw
    WWww
    .ww.
  `), map: { W: '#ffffff', w: '#b8c8e4' } };

  /**
   * The goblins' poses (the goblin build: shoulders at row 31, hips at 36). hold: how the weapon's held standing
   * about ({ w, af, ab }); attack: its own (built by the caller). Legs are spelled out (they're short: the player's
   * leg helpers are for longer ones).
   */
  function library(hold, attack) {
    const { S, Anim, mix, breathe, easeOut, easeInOut } = HA;
    const legs = (f, b) => ({ lf: f, lb: b });
    const STAND = legs([2, 0, 3, 0], [-2, 0, -3, 0]);
    // hunched over, knees bent, head forward, the weapon held ready
    const G = S(Object.assign({ b: [0, 1, 2, 1, 0], eyes: 'open' }, STAND, hold));
    const G2 = S({ b: [0, 2, 2, 1, 1] }, G);
    const a = {};
    a.idle = breathe(G, G2, 10, 6);
    // the scurry: quick little steps, bobbing
    const STEPS = [
      [legs([3, -1, 4, 0], [-2, 0, -3, 0]), 1],
      [legs([1, 0, 1, 0], [0, -1, 0, -1]), 0],
      [legs([-2, 0, -3, 0], [3, -1, 4, 0]), 1],
      [legs([0, -1, 0, -1], [1, 0, 1, 0]), 0],
    ];
    a.walk = new Anim(true);
    a.run = new Anim(true);
    STEPS.forEach(([l, uy], i) => {
      a.walk.key(S(Object.assign({ b: [0, uy + 1, 2, 1, 0] }, l), G), 6);
      a.run.key(S(Object.assign({ b: [1, uy + 1, 4, 1, 0], mouth: i % 2 ? 'open' : null }, l), G), 4);
    });
    // in the air, and down again
    const tuck = S(Object.assign({ b: [0, -1, 1, 0, 0], eyes: 'wide', mouth: 'open' }, legs([3, -2, 2, -1], [-1, -2, -2, -1])), G);
    a.jumpUp = new Anim().key(tuck, 60);
    a.jumpFall = new Anim().key(S(legs([2, -1, 3, 0], [-2, -1, -3, 0]), tuck), 60);
    a.land = new Anim().key(S(Object.assign({ b: [0, 3, 3, 1, 1] }, legs([3, 0, 4, 0], [-2, 0, -4, 0])), G), 6).to(G, 2, 3, easeOut);
    // juggled: everything everywhere
    const flail = S({ b: [0, -1, -2, 0, 0], af: [2, 0, 4, -4], ab: [-2, 1, -5, -2], lf: [3, -2, 4, -1], lb: [-2, -1, -4, 1], eyes: 'closed', mouth: 'open' }, G);
    a.flail = new Anim(true).key(flail, 5).key(S({ af: [1, 1, 3, -2], ab: [-2, 0, -4, -4] }, flail), 5);
    // down for good: knocked flat on its back, and still
    const lie = S({ b: [0, 0, 0, 0, 0], af: [0, 4, 1, 7], ab: [-1, 4, -1, 7], lf: [1, 0, 1, 0], lb: [-1, 0, -1, 0], eyes: 'closed', tilt: 90 }, G);
    a.collapse = new Anim().key(S({ b: [-1, 1, -2, -1, 0], eyes: 'closed', mouth: 'open' }, G), 6).key(S({ tilt: 40 }, lie), 3).key(S({ tilt: 70 }, lie), 3).key(lie, 90);
    // the crowd, round the ring: bouncing on the spot, cheering (arms up, hopping), jeering (a fist shaken at you),
    // a gasp (one of theirs went down), and away (the last of them beaten: running for it, arms up)
    const bounce = S({ b: [0, 0, 1, 0, 0] }, G);
    a.bounce = new Anim(true).key(G, 8).key(bounce, 8);
    const up = S(Object.assign({ b: [0, -2, 0, 0, -1], af: [2, -3, 3, -7], ab: [-1, -3, -2, -7], eyes: 'closed', mouth: 'open' }, legs([2, -1, 2, -1], [-1, -1, -2, -1])), G);
    const down = S(Object.assign({ b: [0, 1, 1, 0, 0], af: [3, -2, 4, -6], ab: [0, -2, -1, -6], mouth: 'open' }, STAND), G);
    a.cheer = new Anim(true).key(up, 7).key(mix(up, down, 0.5), 3).key(down, 7).key(mix(down, up, 0.5), 3);
    const shake = S({ b: [1, 1, 3, 1, 0], af: [3, 0, 6, -3], ab: [-1, 4, -2, 7], mouth: 'open' }, G);
    a.jeer = new Anim(true).key(shake, 5).key(S({ af: [3, 1, 6, -1] }, shake), 5);
    const gasp = S({ b: [-1, 0, -1, -1, -1], af: [3, 0, 3, -4], ab: [2, 0, 2, -4], eyes: 'wide', mouth: 'open' }, G);
    a.gasp = new Anim().key(mix(G, gasp, 0.5), 3).key(gasp, 60);
    a.flee = new Anim(true);
    STEPS.forEach(([l, uy]) => a.flee.key(S(Object.assign({ b: [1, uy, 3, 0, -1], af: [2, -3, 3, -7], ab: [-1, -3, -2, -7], eyes: 'wide', mouth: 'open' }, l), G), 4));
    // a taunt, before it goes at you
    a.taunt = new Anim().key(S({ b: [0, -1, 0, 0, -1], mouth: 'open' }, G), 6).key(G, 5).key(S({ b: [0, -1, 0, 0, -1], mouth: 'open' }, G), 6).key(G, 8);
    Object.assign(a, attack({ G, S, Anim, mix, easeOut, easeInOut, legs }));
    return { anims: a, stance: G };
  }

  // the club: held low, out in front of it (its face clear); brought right back over its head... and down
  HA.register('goblinClub', () => library({ af: [2, 4, 4, 6], ab: [-1, 4, -1, 8], w: { a: -30, hand: 'f' } }, ({ G, S, Anim, mix, legs }) => {
    const wind = S(Object.assign({ b: [-1, 0, -1, 0, -1], af: [0, -2, -1, -6], ab: [-2, 2, -4, 4], eyes: 'wide', mouth: 'open', w: { a: -170 } }, legs([3, 0, 4, 0], [-2, 0, -4, 0])), G);
    const hit = S(Object.assign({ b: [2, 2, 5, 1, 1], af: [3, 2, 7, 3], ab: [-1, 3, -3, 5], mouth: 'open', w: { a: 35 } }, legs([4, 0, 6, 0], [-3, 0, -5, 0])), G);
    const after = S({ af: [3, 3, 6, 5], w: { a: 60 } }, hit);
    return {
      swingWind: new Anim().key(mix(G, wind, 0.5), 3).key(wind, 60),
      swing: new Anim().key(mix(wind, hit, 0.5), 2).mark('hit').key(hit, 5).key(after, 6).mark('hitEnd').to(G, 3, 4),
      // dropped from the ceiling (or leaping in), the club up over its head
      drop: new Anim().key(S({ b: [0, -1, 0, 0, -1], af: [0, -3, 0, -7], ab: [-2, -1, -4, -3], eyes: 'wide', mouth: 'open', w: { a: -100 }, lf: [3, -2, 2, -1], lb: [-1, -2, -2, -1] }, G), 60),
    };
  }));

  // the spear: both hands on it, its point out in front; drawn back... and jabbed
  HA.register('goblinSpear', () => library({ af: [2, 3, 5, 3], ab: [0, 3, 1, 4], w: { a: 6, hand: 'f' } }, ({ G, S, Anim, mix, legs }) => {
    const back = S(Object.assign({ b: [-1, 1, 0, 0, 0], af: [0, 3, 2, 3], ab: [-2, 3, -3, 3], eyes: 'half', w: { a: 2 } }, legs([3, 0, 4, 0], [-2, 0, -4, 0])), G);
    const jab = S(Object.assign({ b: [3, 2, 5, 1, 0], af: [4, 2, 9, 2], ab: [2, 2, 5, 3], mouth: 'open', w: { a: 4 } }, legs([5, 0, 7, 0], [-3, 0, -6, 0])), G);
    return {
      jabWind: new Anim().key(mix(G, back, 0.5), 3).key(back, 60),
      jab: new Anim().key(mix(back, jab, 0.5), 2).mark('hit').key(jab, 8).mark('hitEnd').key(mix(jab, G, 0.5), 5).key(G, 4),
      drop: new Anim().key(S({ b: [0, -1, 0, 0, -1], af: [1, -2, 3, -5], ab: [-1, -1, 0, -3], eyes: 'wide', mouth: 'open', w: { a: 60 }, lf: [3, -2, 2, -1], lb: [-1, -2, -2, -1] }, G), 60),
    };
  }));

  // nothing in its hands: down for a scoop of snow ('scoop': there's a snowball in its hand), back over its head with
  // it, and thrown ('release')
  HA.register('goblinThrow', () => library({ af: [2, 4, 3, 7], ab: [-1, 4, -2, 7] }, ({ G, S, Anim, mix, easeOut, legs }) => {
    const dig = S(Object.assign({ b: [1, 4, 5, 1, 2], af: [3, 4, 6, 9], ab: [1, 4, 3, 8] }, legs([4, 0, 4, 0], [-2, 0, -4, 0])), G);
    const cock = S({ b: [-1, 0, -2, 0, -1], af: [-2, -1, -4, -5], ab: [2, 1, 4, 0], eyes: 'half', item: 'snowball' }, G);
    const loose = S(Object.assign({ b: [2, 1, 4, 1, 0], af: [3, 0, 8, -1], ab: [-1, 3, -3, 5], mouth: 'open', item: null }, legs([4, 0, 5, 0], [-2, 0, -4, 0])), G);
    return {
      scoop: new Anim().key(mix(G, dig, 0.5), 3).key(dig, 8).mark('scoop').key(S({ item: 'snowball' }, dig), 4).to(cock, 3, 3, easeOut).key(cock, 60),
      throw: new Anim().key(mix(cock, loose, 0.5), 2).mark('release').key(loose, 8).to(G, 3, 4),
      drop: new Anim().key(S({ b: [0, -1, 0, 0, -1], af: [2, -3, 3, -7], ab: [-1, -3, -2, -7], eyes: 'wide', mouth: 'open', lf: [3, -2, 2, -1], lb: [-1, -2, -2, -1] }, G), 60),
    };
  }));

  const LIBS = { club: 'goblinClub', spear: 'goblinSpear', thrower: 'goblinThrow' };
  const rigs = new Map();

  /** A goblin of a kind's rig (tint: which of SKINS; the same goblin, a different shade of green). */
  function rig(kind, tint = 0) {
    const key = kind + '|' + tint;
    let r = rigs.get(key);
    if (!r) {
      const app = Object.assign({}, KINDS[kind]);
      const skin = SKINS[tint % SKINS.length];
      if (app.top === app.skin) app.top = skin; // (bare-chested under a vest)
      app.skin = skin;
      r = NT.HeroRig.forActor(app, HA.forClass(LIBS[kind]));
      rigs.set(key, r);
    }
    return r;
  }

  NT.CaveFoesArt = { KINDS, SKINS, rig };
})(window.NT);
