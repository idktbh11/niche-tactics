/*
 * The facility guards' animations, built from the same key poses and
 * in-betweens as the player's (js/art/hero-anims.js) and drawn by the same
 * rig, with a rifle (NT.Weapons 'guardRifle') in their hands:
 *   idle, walk (patrol), run, alert (the "!" hop), aim / aimUp / aimDown
 *   (raised to the shoulder), fire* (recoil), reload, bashWind + bash (a
 *   rifle-butt shove), plus the shared hurt / ko / rise / standUp, and air
 *   (flailing while juggled).
 */
(function (NT) {
  'use strict';

  const H = NT.HeroAnims;
  const { S, mix, Anim, breathe, walkCycle, runCycle, easeOut } = H;

  function guard() {
    // at the ready: the grip at the hip, the far hand under the barrel, the muzzle down a little
    const G = S({ b: [0, 0, 0, 0, 0], af: [2, 4, 4, 6], ab: [3, 4, 8, 7], lf: [2, 0, 3, 0], lb: [-2, 0, -2, 0], w: { a: 18, hand: 'f' } });
    const G2 = S({ b: [0, 1, 0, 0, 0], af: [2, 5, 4, 7], ab: [3, 5, 8, 8] }, G);
    const a = {};
    a.idle = breathe(G, G2, 14, 9);
    // patrolling: the rifle held steady across the body
    a.walk = walkCycle(G);
    a.run = runCycle(G, { lean: 2, t: 3, arms: () => ({ af: [2, 4, 4, 6], ab: [3, 4, 8, 7] }), weapon: (w) => ({ a: 24 + Math.round(w * 3) }) });
    // spotted you: a startled hop, eyes wide, the muzzle jerking up
    const hop = S({ b: [0, -2, -1, 0, -1], af: [2, 3, 4, 4], ab: [3, 3, 8, 5], lf: [3, -2, 3, -1], lb: [-2, -1, -3, 0], w: { a: -12 }, eyes: 'wide' }, G);
    a.alert = new Anim().key(hop, 5).key(S({ b: [0, 1, 0, 0, 0], eyes: 'wide' }, G), 6).key(S({ eyes: 'wide' }, G), 12);
    // aiming: stock to the shoulder, cheek down on it, squinting; three heights
    const aim = S({ b: [0, 0, 1, 1, 0], af: [2, 1, 5, 1], ab: [4, 2, 9, 2], lf: [3, 0, 4, 0], lb: [-2, 0, -4, 0], w: { a: 0 }, eyes: 'half' }, G);
    const aimUp = S({ b: [0, 0, 0, 0, -1], af: [2, 0, 5, -1], ab: [4, 0, 9, -2], w: { a: -16 } }, aim);
    const aimDown = S({ b: [0, 0, 1, 1, 1], af: [2, 2, 5, 2], ab: [4, 3, 9, 4], w: { a: 14 } }, aim);
    const raise = (to) => new Anim().key(mix(G, to, 0.5), 3).key(to, 60);
    a.aim = raise(aim);
    a.aimUp = raise(aimUp);
    a.aimDown = raise(aimDown);
    // the shot: the rifle kicks up and back into the shoulder, then settles
    const kick = (from) => S({ b: [from.b[0] - 1, from.b[1], from.b[2] - 1, from.b[3] - 1, from.b[4]], af: [from.af[0] - 1, from.af[1], from.af[2] - 1, from.af[3] - 1], ab: [from.ab[0] - 1, from.ab[1] - 1, from.ab[2] - 1, from.ab[3] - 1], w: { a: from.w.a - 9 }, eyes: 'closed' }, from);
    const fire = (from) => new Anim().key(kick(from), 2).key(mix(kick(from), from, 0.5), 2).key(from, 60);
    a.fire = fire(aim);
    a.fireUp = fire(aimUp);
    a.fireDown = fire(aimDown);
    // reload: rifle down, the far hand pulls the magazine, slaps a new one in, racks it
    const low = S({ af: [2, 4, 4, 6], ab: [1, 5, 5, 9], w: { a: 34 } }, G);
    const pull = S({ ab: [0, 6, 3, 11], eyes: 'half' }, low);
    const slap = S({ ab: [1, 4, 5, 8] }, low);
    const rack = S({ ab: [2, 3, 6, 5], b: [0, 0, 1, 0, 0] }, G);
    a.reload = new Anim().key(mix(G, low, 0.5), 3).key(low, 6).key(pull, 10).key(slap, 4).key(low, 6).key(rack, 5).key(mix(rack, G, 0.5), 3).key(G, 4);
    // too close: the rifle swung round and the butt shoved into your face
    const bw = S({ b: [-1, 0, -2, 0, 0], af: [-1, 3, -2, 4], ab: [1, 3, 3, 5], lf: [3, 0, 4, 0], lb: [-2, 0, -4, 0], w: { a: 165 }, eyes: 'wide' }, G);
    const bs = S({ b: [2, 0, 3, 0, 0], af: [4, 2, 9, 2], ab: [3, 2, 6, 3], lf: [5, -1, 7, 0], lb: [-3, 0, -6, 0], w: { a: 180 } }, G);
    a.bashWind = new Anim().key(mix(G, bw, 0.5), 3).key(bw, 60);
    a.bash = new Anim().mark('hit').key(bs, 7).mark('hitEnd').key(mix(bs, G, 0.5), 5).key(G, 6);
    // juggled: arms and legs everywhere
    const flail = S({ b: [0, -1, -2, 0, 0], af: [2, 0, 4, -4], ab: [-2, 1, -5, -2], lf: [3, -3, 4, -1], lb: [-2, -1, -4, 1], w: { a: -40 }, eyes: 'closed' }, G);
    const flail2 = S({ af: [1, 1, 3, -2], ab: [-2, 0, -4, -4], lf: [2, -2, 3, 0], lb: [-1, -2, -3, -1] }, flail);
    a.air = new Anim(true).key(flail, 5).key(flail2, 5);
    // stunned on the spot (the stars do the rest)
    a.dazed = new Anim(true).key(S({ b: [0, 1, -1, 0, 1], af: [1, 5, 2, 8], ab: [0, 5, 1, 8], w: { a: 60 }, eyes: 'half' }, G), 20).key(S({ b: [0, 1, 1, 0, 1], af: [1, 5, 2, 8], ab: [0, 5, 1, 8], w: { a: 62 }, eyes: 'half' }, G), 20);
    // landed on your feet after a juggle
    a.land = new Anim().key(S({ b: [0, 3, 1, 0, 1], af: [2, 5, 4, 7], lf: [4, -1, 4, 0], lb: [0, 0, -3, 0] }, G), 6).to(G, 2, 3, easeOut);
    return { anims: a, stance: G };
  }

  H.register('guard', guard);
})(window.NT);
