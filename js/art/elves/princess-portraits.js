/*
 * The princesses' faces for the dialogue box (js/ui/dialogue-box.js): 60x60, three-quarters to the left (they're on the
 * right of it), anime, out of the shared parts in face-kit.js. (In the world they're in princesses.js.)
 *
 *   elysia   blonde, in long waves, paling toward the ends, a braid round the crown of her head and a parting that leaves
 *            her brow clear for the circlet: green leaves (gold would be lost on her), a pale stone hanging at the middle.
 *            One long ear out through it on this side. Green eyes, a lot of lashes, a soft little face that shows everything
 *   ellia    as blonde as her sister: a round face, eyes a third of the size of it, a ragged fringe, two bunches tied in
 *            coral bows; a lavender frock, its white collar, and the green stone on its cord
 *
 * NT.PrincessPortraits: portrait(id, expression, talking) -> { canvas } (cached), FACES[id]
 */
(function (NT) {
  'use strict';

  const K = NT.FaceKit;
  const { C, hexes, smooth, trace, lockPoly } = K;
  const { Color, PixelBuffer } = NT;

  const SKIN = {
    sk: hexes('#fff0e6', '#fbdccb', '#eebaa6', '#d6948a', '#9a5c60'), // lit, base, shade, deep, line
    blush: hexes('#f9beb8', '#f29c9e', '#e07a84'),
    line: C('#1c1430'), lash: C('#5a3c62'),
    white: C('#f8f8fd'), whiteSh: C('#cfd2e4'),
    iris: hexes('#0c3c28', '#19754a', '#34ae6e', '#93e8ae'), pupil: C('#06190f'),
    lip: C('#bc5a68'), inside: C('#5c1a2c'), tongue: C('#ea8490'), teeth: C('#ffffff'),
  };
  const GOLD = hexes('#8c6420', '#d8a63c', '#f8de8a'), GEM = hexes('#146a44', '#38c484', '#b4f8d4');
  const LEAF = hexes('#1a5636', '#34915f', '#7fdca6'), PALE = hexes('#6f9cb4', '#c4ecf4', '#ffffff'); // (her circlet, and the stone in it)

  // --- elysia -------------------------------------------------------------------------------------

  const E = Object.assign({}, SKIN, {
    hair: hexes('#6e4516', '#c08a32', '#ecbf57', '#f3cd6c', '#fbe59c', '#fff7d6'), // line, shadow, base, mid, sheen, sheen's brightest
    tips: hexes('#f4d684', '#fae6a8', '#fff6d8'),
    brow: C('#a06c28'),
    dress: hexes('#8e8270', '#cdc3ae', '#efe8d8', '#fdfaf2'), green: hexes('#123c2a', '#22664a', '#2f8660', '#4fae80'), strap: hexes('#4e301c', '#7c5030', '#a87444'),
  });
  const E_FACE = [[14.4, 12], [12.8, 19], [12.2, 26], [12.8, 31.5], [14.4, 35.8], [17, 39.6], [19.6, 42.2], [21.6, 43.2], [24, 42.8], [28, 40.6], [32.2, 37.4], [35.6, 33.6], [37.8, 28.6], [38.6, 21.5], [37.6, 13]];
  const E_EYES = { near: { x: 25, y: 24, w: 7, h: 6, out: 1, iw: 4, ix: 1, pw: 2 }, far: { x: 14, y: 24, w: 5, h: 6, out: -1, iw: 3, ix: 0, pw: 1 } };
  const E_BROWS = { near: [[25, 27, 30, 32], 20], far: [[18, 16, 13], 20] };
  const E_MARKS = { vein: [7, 0], sweat: [44, 9], spark: [3, 22], shock: [[1, 18, 4, 19], [2, 11, 6, 13], [8, 3, 10, 7]], gloom: [15, 38, 8, 22], tears: [[31, 31, 5], [14, 31, 3]], flowers: [[1, 13, '#f8c8dc'], [3, 34, '#ffffff'], [53, 6, '#f8e0a0']] };

  /** Her hair behind: down past her shoulders both sides in waves, paler and paler toward the ends. */
  function elysiaBack(b) {
    const H = E.hair, T = E.tips;
    const mass = smooth([[27, 2], [15, 5], [8.5, 14], [6.5, 26], [4, 36], [6, 46], [2, 54], [2, 61]], false).concat(smooth([[57, 61], [58.5, 52], [54.5, 42], [55.5, 32], [51, 22], [47.5, 11], [40, 4], [27, 2]], false));
    b.poly(mass, H[2]);
    b.poly([[13, 14], [40, 14], [44, 46], [44, 61], [12, 61], [10, 44]], H[1]); // (in shadow, behind her neck)
    for (const pts of [[[9, 16], [8, 28], [6, 38], [8.4, 48], [5, 60]], [[12, 30], [9, 40], [11, 50], [8, 60]], [[48, 14], [50.4, 25], [53, 34], [51.6, 44], [55, 54], [54, 61]], [[45, 22], [47.6, 32], [48.6, 42], [50.6, 52], [49, 61]]]) trace(b, pts, H[1]);
    for (const pts of [[[7.4, 27], [5.4, 36], [7, 44]], [[46.8, 16], [49.6, 27], [50.6, 36]], [[52, 26], [54.4, 34], [53, 42]]]) trace(b, pts, H[4]);
    // the ends of it
    const paler = new Map([[H[2], T[0]], [H[4], T[1]], [H[1], H[3]]]);
    for (let y = 42; y < 60; y++) for (let x = 0; x < 60; x++) {
      const c = b.get(x, y), k = (y - 42) / 14;
      if (paler.has(c) && (x < 12 || x > 43) && NT.PixelBuffer.bayer(x, y) < k) b.set(x, y, k > 1 && c === H[2] ? T[1] : paler.get(c));
    }
  }

  function elysiaBody(b) {
    const Sk = E.sk, D = E.dress, G = E.green;
    // her shoulders: ivory sleeves, a gold edge at the neck, the green bodice in the middle
    b.poly(smooth([[2, 61], [5, 53.5], [12, 49], [20, 47], [27, 46], [36, 45.6], [44, 47], [51, 50.4], [55.6, 55], [58, 61]], false), D[2]);
    b.poly([[4, 57], [9, 51.4], [14, 49.6], [10, 61], [2, 61]], D[3]);
    b.poly([[48, 50], [54, 54], [57, 61], [50, 61]], D[1]);
    b.poly([[14, 54], [20, 57], [27, 58], [35, 56.6], [42, 53], [44, 61], [13, 61]], G[2]);
    trace(b, [[14, 53.6], [20, 56.4], [27, 57.4], [35, 56], [42, 52.6]], GOLD[1]);
    trace(b, [[15, 52.8], [20, 55.4], [26, 56.4]], GOLD[2]);
    b.vline(27, 58, 60, GOLD[1]); b.vline(22, 58, 60, G[1]); b.vline(33, 57, 60, G[1]);
    // her neck in the shadow of her jaw, and the open neck of the dress
    b.poly([[25.2, 37], [33, 34.6], [33.8, 46], [37, 48], [28, 54], [20, 49], [24.6, 46.6]], Sk[1]);
    b.poly([[25.2, 37], [33, 34.6], [33.6, 40], [25.4, 43]], Sk[3]);
    b.poly([[25.4, 43], [33.6, 40], [33.8, 45.6], [26, 46]], Sk[2]);
    trace(b, [[20, 49], [24, 52], [28, 54], [33, 51.4], [37.4, 48]], GOLD[1]);
    trace(b, [[21, 48.4], [24, 45.6]], D[3]); trace(b, [[34.4, 45.6], [38, 47.4]], D[3]);
    // the strap of her quiver
    b.poly([[41, 47], [45, 48], [36, 61], [31, 61]], E.strap[1]);
    trace(b, [[41, 47], [31.6, 60]], E.strap[2]);
    // a gold leaf at the neck of it
    b.template(['..2..', '.211.', '21110', '.110.', '..0..'], { 0: GOLD[0], 1: GOLD[1], 2: GOLD[2] }, 25, 52);
  }

  function elysiaFace(b) {
    const Sk = E.sk;
    b.poly(smooth(E_FACE), Sk[1]);
    trace(b, [[16, 38.6], [18.8, 41.6], [21.6, 43.2], [24.2, 42.7], [28, 40.6], [32.2, 37.4], [35.6, 33.6]], Sk[3]);
    b.set(19, 33, Sk[3]); b.set(20, 33, Sk[2]); b.set(19, 32, Sk[0]);
  }

  /** Her near ear: long, up and back, out through her hair; a little gold ring in it. */
  function elysiaEar(b) {
    const Sk = E.sk;
    b.poly(smooth([[37.6, 29], [38.6, 24.6], [43, 21], [50, 17.4], [56.4, 14], [53.4, 20.4], [48.6, 26], [43, 30.4], [39, 31.4]]), Sk[1]);
    b.poly([[41, 27.6], [45, 23.6], [51.4, 19], [47.4, 24.8], [43, 28.6]], Sk[2]);
    trace(b, [[41, 27.6], [45, 23.4], [52, 18.4]], Sk[3]);
    b.set(41, 31, GOLD[1]); b.set(42, 31, GOLD[2]); b.set(41, 32, GOLD[1]); b.set(42, 32, GOLD[0]);
  }

  const eBand = (x) => 25 - 15 * Math.sqrt(1 - Math.min(0.97, Math.abs(x - 26) / 20) ** 2);
  const E_CROWN = [
    { L: [[27, 2.5], [17, 5], [12.4, 12]], R: [[12.4, 12], [19, 9.6], [28, 9]] },
    { L: [[27, 2.5], [27, 7], [30, 10]], R: [[30, 10], [38, 9.4], [43, 13], [41, 6], [33, 2.6]] },
  ];
  // parted over her far eye: swept across to one side and the other, her brow left clear; one long lock down either side
  const E_FRONT = [
    { L: [[12.6, 10], [9.6, 19], [9, 29], [11, 38], [9.6, 48], [11.4, 58]], R: [[11.4, 58], [13.4, 48], [13.6, 38], [12.8, 28], [14.8, 18], [19, 9]] },
    { L: [[36, 11], [38.6, 20], [37.6, 32], [39.6, 42], [38.4, 52], [41, 61]], R: [[41, 61], [44, 50], [44.6, 40], [42.6, 30], [44, 20], [42.6, 11]] },
    { L: [[24, 8], [16, 11], [12.4, 17], [12, 23.4]], R: [[12, 23.4], [15.4, 18.6], [21, 15], [27, 9]] },
    { L: [[26, 8], [31, 13], [36.4, 17], [38.8, 24.6]], R: [[38.8, 24.6], [41.6, 17], [38, 9], [30, 6]] },
    { L: [[24.6, 8], [27.6, 13], [33.4, 16.6], [35.8, 21.4]], R: [[35.8, 21.4], [35.4, 14.6], [32, 9.6], [28, 7]] },
    { L: [[24, 8.6], [21.6, 13], [21.8, 18.6]], R: [[21.8, 18.6], [23.8, 14], [26.6, 8.6]] },
  ];

  function elysiaFront(b) {
    const H = E.hair;
    K.locks(b, E, E_CROWN, eBand);
    K.locks(b, E, E_FRONT, eBand);
    // the braid, round the crown of her head
    const arc = smooth([[12.4, 13], [17, 7.6], [25, 5], [33, 5.6], [40, 9.4], [43.6, 14.6]], false, 6);
    arc.forEach(([x, y], i) => {
      const X = Math.round(x), Y = Math.round(y);
      b.set(X, Y - 1, i % 3 === 0 ? H[1] : H[4]);
      b.set(X, Y, i % 3 === 1 ? H[1] : H[5]);
      b.set(X, Y + 1, i % 3 === 2 ? H[1] : H[3]);
    });
  }

  /** The circlet, over her hair and across her brow: a thin stem, leaves on it, the stone hanging in the middle. */
  function circlet(b) {
    trace(b, [[12.6, 15.4], [17, 17], [22, 17.8], [28, 17.4], [34, 15.8], [40, 13]], LEAF[0]);
    for (const [x, y, f] of [[14, 14, -1], [18, 15, -1], [26, 16, 1], [30, 15, 1], [34, 13, 1], [38, 11, 1]]) {
      b.set(x, y, LEAF[1]); b.set(x + f, y, LEAF[1]); b.set(x + f, y - 1, LEAF[2]); b.set(x + f * 2, y - 1, LEAF[1]); b.set(x + f * 2, y - 2, LEAF[2]);
    }
    b.template(['.g.', 'gGg', 'GHG', 'gGG', '.g.'], { g: PALE[0], G: PALE[1], H: PALE[2] }, 21, 17);
  }

  // --- ellia --------------------------------------------------------------------------------------

  const L = Object.assign({}, SKIN, {
    hair: hexes('#784e1c', '#cc9a40', '#f2cb66', '#f8d980', '#fdecae', '#fffae2'),
    brow: C('#ac7830'),
    frock: hexes('#5a4a86', '#9482c8', '#b9a8e6', '#dacff8'), collar: hexes('#a8a498', '#dcd8cc', '#fbf9f2'), bow: hexes('#8a2c2c', '#dc5a4c', '#f88a72'),
  });
  const L_FACE = [[12.6, 20], [10.6, 27], [10.4, 34], [11.8, 39.6], [15, 44], [19, 46.8], [22.4, 47.4], [27, 46.4], [32.6, 43.4], [36.6, 39], [38.8, 33], [39.2, 26], [37.8, 19]];
  const L_EYES = { near: { x: 24, y: 28, w: 8, h: 8, out: 1, iw: 5, ix: 1, pw: 2 }, far: { x: 12, y: 28, w: 6, h: 8, out: -1, iw: 4, ix: 0, pw: 2 } };
  const L_BROWS = { near: [[25, 27, 30, 32], 24], far: [[17, 15, 12], 24] };
  const L_MARKS = { vein: [7, 3], sweat: [33, 8], spark: [50, 6], shock: [[0, 11, 4, 12], [4, 3, 8, 7], [15, 0, 17, 4]], gloom: [14, 38, 14, 26], tears: [[31, 37, 5], [12, 37, 4]], flowers: [[2, 44, '#ffffff'], [52, 48, '#f8c8dc']] };

  /** One of the bows her bunches are tied in: its knot at (x, y). f: which way its bigger loop goes. */
  function bow(b, x, y, f) {
    const B = L.bow;
    b.poly([[x, y], [x + f * 5, y - 5], [x + f * 6, y + 1]], B[1]);
    b.poly([[x, y], [x - f * 4, y - 5], [x - f * 5, y - 0.5]], B[1]);
    b.poly([[x, y], [x + f * 3, y + 6], [x + f * 0.5, y + 6]], B[0]);
    b.line(x + f * 2, y - 2, x + f * 4, y - 4, B[2]);
    b.line(x - f * 2, y - 2, x - f * 3, y - 4, B[2]);
    b.rect(x - 1, y - 1, 2, 3, B[0]);
  }

  function elliaBack(b) {
    const H = L.hair;
    b.ellipse(26, 25, 17.5, 16, H[1]);
    // the two bunches: fat, and coming to a curl; and the bow the far one's tied in (the near one's is in front)
    const near = { L: [[42, 18], [45, 27], [46.4, 37], [51, 46]], R: [[51, 46], [57.4, 40], [59.4, 29], [56, 18], [48, 12.6]] };
    const far = { L: [[9, 15], [2, 20], [0.6, 30], [4, 40]], R: [[4, 40], [7.4, 34], [9.4, 27], [12, 20]] };
    for (const k of [near, far]) b.poly(lockPoly(k.L, k.R), H[2]);
    for (const pts of [[[47, 18], [50, 28], [50.4, 38], [51, 45]], [[52, 17], [55, 27], [54, 38]], [[6.4, 20], [4, 29], [4.6, 38]]]) trace(b, pts, H[1]);
    for (const pts of [[[48.6, 15.6], [53.4, 20], [56.4, 28], [55.6, 35]], [[49.4, 20], [52.4, 27]], [[8, 17.6], [3.4, 23], [2.4, 30]]]) trace(b, pts, H[4]);
    trace(b, [[51, 17.4], [54.6, 23]], H[5]);
    bow(b, 11, 15, -1);
  }

  function elliaBody(b) {
    const Sk = L.sk, F = L.frock, W = L.collar;
    b.poly(smooth([[8, 61], [9.6, 55.6], [14, 52], [21, 50.4], [28, 50], [35, 50.4], [41.6, 52.6], [45.6, 56.4], [47, 61]], false), F[2]);
    b.poly([[10, 57], [13.6, 53.4], [16, 61], [9, 61]], F[3]);
    b.poly([[41, 54], [45.4, 57], [46.6, 61], [42, 61]], F[1]);
    b.poly([[22.4, 44], [31, 42], [31.6, 50.6], [22, 51]], Sk[2]);
    b.poly([[22.4, 44], [31, 42], [31.4, 46], [22.4, 47.6]], Sk[3]);
    // a round white collar, a gap in the middle of it; and the cord and the stone
    b.poly(smooth([[13.6, 53], [18, 50.4], [23, 50.6], [25.6, 53.6], [24, 57.4], [18, 57.4]]), W[2]);
    b.poly(smooth([[27, 53.6], [30, 50.4], [35.6, 50.4], [40, 53.4], [35.4, 57.6], [28.6, 57.4]]), W[2]);
    trace(b, [[14, 54.6], [18.6, 57.6], [24.4, 57.2]], W[1]);
    trace(b, [[28, 57.2], [34.8, 57.6], [39.6, 54]], W[1]);
    trace(b, [[21.4, 49.4], [24, 53.6], [26.4, 56.4]], C('#7a5232'));
    trace(b, [[32, 49], [29.4, 53.4], [26.8, 56.4]], C('#7a5232'));
    b.template(['.ggg.', 'gGGHg', 'gGGGg', 'gDGGg', '.ggg.'], { g: GOLD[1], G: GEM[1], H: GEM[2], D: GEM[0] }, 24, 56);
  }

  function elliaFace(b) {
    const Sk = L.sk;
    b.poly(smooth(L_FACE), Sk[1]);
    trace(b, [[13.4, 42.4], [18.8, 46.7], [22.4, 47.4], [27, 46.4], [32.6, 43.4], [36.6, 39]], Sk[3]);
    b.set(17, 38, Sk[3]); b.set(18, 38, Sk[2]);
    // her ear: short, a point to it
    b.poly(smooth([[38, 32], [39.6, 28], [44, 25.4], [49, 23], [46.4, 28.6], [42.6, 33], [39, 34.6]]), Sk[1]);
    trace(b, [[41, 31], [44, 27.6], [46.6, 25.6]], Sk[3]);
    b.set(42, 31, Sk[2]); b.set(43, 30, Sk[2]);
  }

  const lBand = (x) => 28.4 - 15 * Math.sqrt(1 - Math.min(0.97, Math.abs(x - 25) / 19) ** 2);
  const L_FRONT = [
    { L: [[26, 9], [15, 11], [9.8, 19], [9, 28]], R: [[9, 28], [12.6, 22], [18, 16], [28, 13]] },
    { L: [[24, 9], [30, 14], [38, 18], [40.4, 27]], R: [[40.4, 27], [43.6, 19], [39, 12], [30, 8.4]] },
    { L: [[11, 17], [9.6, 25], [10.4, 33.6]], R: [[10.4, 33.6], [12.6, 27], [15.6, 18]] },
    { L: [[37, 17], [38.4, 26], [38, 36]], R: [[38, 36], [41.4, 28], [42.4, 18]] },
    { L: [[13, 14], [12, 20], [13.6, 26]], R: [[13.6, 26], [17, 20.6], [20, 12]] },
    { L: [[30, 12], [32.4, 19], [35, 25.4]], R: [[35, 25.4], [37.4, 19], [37, 13]] },
    { L: [[24, 11], [26, 18.6], [29.4, 25]], R: [[29.4, 25], [31.6, 18.6], [32, 11]] },
    { L: [[17, 11.6], [17.6, 20], [21.2, 27.4]], R: [[21.2, 27.4], [24.6, 20], [27, 10.6]] },
  ];
  function elliaFront(b) {
    K.locks(b, L, [{ L: [[26, 8.4], [14, 10.6], [9.4, 20]], R: [[9.4, 20], [20, 17], [32, 17], [42.6, 20], [38, 10.6]] }], null);
    K.locks(b, L, L_FRONT, lBand);
    // one tuft that won't lie down
    b.poly([[24, 9.6], [21.4, 4.6], [27.4, 7.4], [29, 3.6], [30.4, 9.6]], L.hair[2]);
    b.line(22, 5, 25, 8, L.hair[4]);
    bow(b, 44, 14, 1);
  }

  // --- their faces ----------------------------------------------------------------------------------

  // [eyes, brows, mouth, marks ('blushed': red in the face)]
  const FACES = {
    elysia: {
      neutral: ['open', 'flat', 'small', []],
      gritted: ['narrow', 'angry', 'teeth', ['vein']],
      grittedAway: ['narrowAway', 'angry', 'teeth', []],
      hurt: ['shut', 'worried', 'teeth', ['sweat']],
      furious: ['narrow', 'angry', 'shout', ['vein']],
      plead: ['big', 'worried', 'shout', ['sweat']],
      cry: ['shut', 'worried', 'wail', ['tears']],
      stunned: ['wide', 'up', 'open', ['shock']],
      dazed: ['wide', 'worried', 'o', []],
      grateful: ['soft', 'worried', 'smile', []],
      gratefulShut: ['calm', 'worried', 'smile', []],
      puzzled: ['open', 'skeptic', 'o', []],
      curious: ['open', 'raised', 'o', []],
      startled: ['wide', 'up', 'O', ['shock', 'sweat']],
      taken: ['wide', 'worried', 'wavy', ['sweat']],
      oh: ['wide', 'up', 'o', []],
      sheepish: ['aside', 'worried', 'wavy', ['blushed', 'sweat']],
      explain: ['open', 'raised', 'small', []],
      serious: ['level', 'low', 'flat', []],
      thinking: ['up', 'skeptic', 'pout', []],
      beaming: ['happy', 'raised', 'grin', ['flowers']],
      proud: ['open', 'raised', 'smile', ['sparkle']],
      wistful: ['down', 'worried', 'small', []],
      playful: ['smug', 'raised', 'cat', []],
      concerned: ['open', 'worried', 'small', []],
      frozen: ['blank', 'up', 'O', ['gloom', 'shock']],
      pale: ['down', 'worried', 'frown', ['gloom']],
      tearful: ['brim', 'worried', 'wavy', ['tears']],
    },
    ellia: {
      neutral: ['open', 'flat', 'small', []],
      scared: ['big', 'worried', 'wavy', ['sweat']],
      scream: ['shut', 'worried', 'wail', ['tears']],
      stunned: ['wide', 'up', 'o', ['shock']],
      hi: ['happy', 'raised', 'grin', ['sparkle']],
      smile: ['open', 'raised', 'smile', []],
      curious: ['open', 'raised', 'o', []],
      worried: ['big', 'worried', 'small', []],
      call: ['big', 'worried', 'shout', ['tears']],
      brave: ['level', 'angry', 'open', []],
      hum: ['calm', 'raised', 'hum', []],
      sob: ['shut', 'worried', 'wavy', ['tears']],
    },
  };

  const WHO = {
    elysia: { P: E, eyes: E_EYES, brows: E_BROWS, marks: E_MARKS, mouth: [21, 0], cheeks: [[27, 32, 5], [13, 32, 3]], under: 46, behind: (b) => { elysiaBack(b); elysiaBody(b); elysiaFace(b); }, front: (b) => { elysiaFront(b); elysiaEar(b); circlet(b); } },
    ellia: { P: L, eyes: L_EYES, brows: L_BROWS, marks: L_MARKS, mouth: [20, 4], cheeks: [[27, 38, 6], [11, 38, 4]], under: 48, behind: (b) => { elliaBack(b); elliaBody(b); elliaFace(b); }, front: elliaFront },
  };
  // the line round each of them: every colour's own
  for (const id in WHO) {
    const P = WHO[id].P, out = (WHO[id].outline = new Map());
    for (const list of [P.hair, P.dress, P.green, P.frock, P.collar, P.bow, P.strap, GOLD, GEM, LEAF, PALE]) if (list) for (const c of list) out.set(c, list[0]);
    for (const c of P.sk.concat(P.blush)) out.set(c, P.sk[4]);
    for (const c of P.tips || []) out.set(c, P.hair[1]);
  }

  const cache = new Map();
  function portrait(id, expression, talking = false) {
    const key = id + '|' + expression + '|' + (talking ? 1 : 0);
    let f = cache.get(key);
    if (!f) {
      const w = WHO[id], P = w.P, [look, brow, mouthKind, marks] = FACES[id][expression] || FACES[id].neutral;
      const b = new PixelBuffer(K.PW, K.PH);
      w.behind(b);
      K.eyes(b, P, w.eyes, look);
      K.mouth(b, P, w.mouth[0], w.mouth[1], mouthKind, talking);
      w.front(b);
      K.shade(b, P, w.under, 34, LEAF);
      K.cheeks(b, P, w.cheeks, marks.includes('blushed'));
      K.brows(b, P, w.brows, brow);
      b.outline((n) => w.outline.get(n) || Color.darkenInt(n, 0.45));
      for (const m of marks) if (m !== 'blushed') K.mark(b, P, m, w.marks);
      f = { canvas: b.toCanvas() };
      cache.set(key, f);
    }
    return f;
  }

  NT.PrincessPortraits = { portrait, FACES };
})(window.NT);
