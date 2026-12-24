/*
 * Draxal, found in the barn at the end of the marifad desert. He's about twenty.
 *
 *   rig()        on the same rig as everyone else: brown skin, broad in the shoulders, a messy black mop
 *                of hair (a fringe hanging down over the brow, the back grown out), a black cloak with white
 *                dots (its hood down, bunched at his neck) over a black gi with white dots. Roughed up: a
 *                scuffed jaw.
 *   anims        all of them sitting on the floor, his back to the wall, legs out, one arm laid across
 *                his lap and the other hand clamped over it. He's a serious man and he moves like one:
 *                slump (breathing, head down), look (head up, at you), talk, glare, rise (he tries to get
 *                up to show he's fine, gets partway, and his body gives out under him), shoo (the free
 *                hand pointed at the door: go).
 *   portrait()   his head in the dialogue box, turned three-quarters to the left (he's on the right of
 *                it), drawn after the sprite: the messy fringe hanging low over his brows, his eyes dark
 *                and steady in its shadow, a strong young jaw. Eyes + brows + mouth, and every one of them
 *                serious: level, hard, tired; when it hurts, the eyes tighten and the jaw sets, no more.
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer } = NT;
  const H = NT.HeroAnims;
  const { S, mix, Anim, breathe, onFloor, legTo, easeOut, easeInOut } = H;
  const C = (h) => Color.toInt(h);
  const ramp = (hex, dark = 2, light = 2, step = 0.08) => Color.ramp(hex, dark, light, step).map(C);

  const LOOK = {
    build: 'broad', skin: '#8d5a3b', hair: '#1a1820', hairStyle: 'shaggy', eyeColor: '#2a1612',
    hat: 'headband', hatColor: '#3e3a4a', hatBand: '#e6e2ec', // (black cloth, white-dotted, like the rest of him)
    top: '#22202a', top2: '#22202a', topStyle: 'shirt', bottom: '#22202a', shoes: '#16141a', belt: '#34303c',
    cloak: { color: '#1f1d25', lining: '#2c2933', hoodDown: true },
    dots: '#e6e2ec', bruised: true,
  };

  // --- animations (sitting against the wall the whole time) --------------------------------------

  function draxal() {
    // his back to the wall, tipped back a little against it, legs out in front; the hurt arm (the back
    // one) across his lap, the other hand clamped over its forearm
    const base = onFloor(S({ b: [0, 0, -1, 0, 1], af: [3, 4, 3, 8], ab: [2, 5, 5, 8], eyes: 'half', tilt: 16, w: null }));
    const breath = onFloor(S({ b: [0, 0, -1, 0, 2], af: [3, 5, 3, 9], ab: [2, 6, 5, 9], tilt: 14 }, base));
    const a = {};
    a.idle = breathe(base, breath, 18, 10);
    a.slump = new Anim(true).key(onFloor(S({ b: [0, 0, 0, 0, 2], eyes: 'closed' }, base)), 26).key(onFloor(S({ b: [0, 0, 0, 0, 3], eyes: 'closed', tilt: 13 }, base)), 18);
    // his head comes up: he's looking at you (slowly: he's in no hurry for anyone)
    const up = onFloor(S({ b: [0, 0, -1, 0, 0], eyes: 'open', tilt: 18 }, base));
    a.look = new Anim().key(base, 2).to(up, 4, 5, easeOut).key(up, 60);
    // talking: barely moving, a breath now and then
    a.talk = new Anim(true).key(up, 30).key(onFloor(S({ b: [0, 0, -1, 0, 1] }, up)), 20);
    a.glare = new Anim(true).key(onFloor(S({ b: [0, 0, 0, 0, 0], eyes: 'half', tilt: 20 }, up)), 60);
    // trying to get up: knees drawn in, the free hand back against the wall behind him... up the wall
    // a little way, holding there, shaking with it... and it gives: he drops back down against the
    // wall, head hanging, and his hand goes back to the arm
    const gather = S({ b: [0, 7, 0, 0, 1], af: [-2, 4, -4, 8], ab: [2, 5, 5, 8], lf: legTo(1, 40, 8, 42), lb: legTo(-1, 40, 6, 42), eyes: 'closed', tilt: 12, w: null });
    const push = S({ b: [0, 5, 1, 0, 1], af: [-3, 3, -5, 6], ab: [2, 5, 5, 7], lf: legTo(1, 38, 7, 42), lb: legTo(-1, 38, 5, 42), eyes: 'closed', tilt: 6, w: null });
    const shake = S({ b: [0, 6, 1, 0, 1] }, push);
    const drop = onFloor(S({ b: [0, 0, -2, 0, -1], af: [-1, 5, -3, 9], eyes: 'closed', tilt: 20 }, base));
    const hang = onFloor(S({ b: [0, 0, 0, 0, 3], af: [3, 5, 3, 9], eyes: 'closed', tilt: 14 }, base));
    a.rise = new Anim()
      .key(base, 4).to(gather, 4, 4, easeInOut).key(gather, 6)
      .to(push, 5, 4, easeInOut).key(push, 5).key(shake, 4).key(push, 4).key(shake, 4).key(push, 3)
      .mark('give').key(mix(push, drop, 0.5), 2).key(drop, 4).mark('down')
      .to(hang, 3, 5, easeOut).key(hang, 40).to(base, 4, 5, easeInOut);
    // "now hurry up and go": the free hand comes off the arm and points at the door, held a moment
    const point = onFloor(S({ af: [5, 1, 9, 0], eyes: 'half', tilt: 17 }, up));
    a.shoo = new Anim().key(up, 72).to(point, 3, 3, easeOut).key(point, 40).to(up, 4, 4, easeInOut);
    return { anims: a, stance: base };
  }
  H.register('draxal', draxal);

  let dxRig = null;
  function rig() {
    if (!dxRig) dxRig = NT.HeroRig.forActor(LOOK, H.forClass('draxal'));
    return dxRig;
  }

  // --- the portrait ------------------------------------------------------------------------------

  const PW = 60, PH = 60;
  const P = {
    skin: ramp('#8d5a3b', 2, 2, 0.07),
    hair: ramp('#1c1a22', 1, 3, 0.07),
    cloak: ramp('#201e27', 2, 2, 0.06),
    dot: C('#e6e2ec'),
    band: ramp('#36323f', 1, 2, 0.08),
    white: C('#c4b8ac'), iris: C('#2e1a12'), pupil: C('#0c0605'), shine: C('#7a5a4a'),
    brow: C('#141218'), mouth: C('#3e2018'), inside: C('#1e0c0a'), ink: C('#120f16'),
  };

  /**
   * A clump of hair: a wedge that bends on its way from the root (where it's part of the mass) to its
   * tip, along a curve through `ctrl`; its shadowed side darker, a strand of sheen down the lit one.
   */
  function clump(b, root, ctrl, tip, hw, sheen = true) {
    const Hr = P.hair, R = Math.round, N = 10;
    const at = (t) => [
      (1 - t) * (1 - t) * root[0] + 2 * (1 - t) * t * ctrl[0] + t * t * tip[0],
      (1 - t) * (1 - t) * root[1] + 2 * (1 - t) * t * ctrl[1] + t * t * tip[1],
    ];
    const lit = [], dark = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N, [x, y] = at(t), [x2, y2] = at(Math.min(1, t + 0.05)), [x0, y0] = at(Math.max(0, t - 0.05));
      const dx = x2 - x0, dy = y2 - y0, len = Math.hypot(dx, dy) || 1;
      let nx = -dy / len, ny = dx / len;
      if (-nx - ny < 0) { nx = -nx; ny = -ny; } // toward the light (up and left)
      const w = hw * (1 - t) ** 0.9;
      lit.push([x + nx * w, y + ny * w]);
      dark.push([x - nx * w, y - ny * w]);
    }
    b.poly(lit.concat(dark.slice().reverse()).map(([x, y]) => [R(x), R(y)]), Hr[1]);
    for (let i = 2; i < N; i++) b.set(R(dark[i][0] + (lit[i][0] - dark[i][0]) * 0.2), R(dark[i][1] + (lit[i][1] - dark[i][1]) * 0.2), Hr[0]);
    if (sheen) for (let i = 1; i < N * 0.55; i++) b.set(R(lit[i][0] + (dark[i][0] - lit[i][0]) * 0.3), R(lit[i][1] + (dark[i][1] - lit[i][1]) * 0.3), Hr[2]);
  }

  // the face's outline: a strong young jaw, its corner back under the ear, a firm chin
  const FACE = [[15, 18], [37, 16], [40, 23], [41, 31], [40, 37], [35, 43], [28, 47], [20, 47], [16, 44], [15, 40], [13, 37], [12, 35], [12, 32], [14, 29], [14, 23]];

  /** His shoulders and his face, nothing on it yet (the hair goes on last, down over the brows). */
  function face() {
    const b = new PixelBuffer(PW, PH);
    const Sk = P.skin, K = P.cloak;
    // the cloak over broad shoulders, its hood down and bunched behind his neck, the gi's collar crossing
    b.poly([[3, 59], [6, 51], [18, 46], [41, 45], [54, 49], [59, 59]], K[2]);
    b.poly([[37, 45], [54, 48], [59, 59], [44, 59]], K[1]);
    b.ellipse(44, 46, 11, 5, K[1]); // the hood, down
    b.ellipse(43, 45, 9, 3.5, K[2]);
    b.line(36, 45, 50, 44, K[3]);
    b.line(6, 52, 3, 59, K[3]); // the lit edge of the cloak at his front shoulder
    // the neck, in shadow, and the gi's V
    b.poly([[20, 42], [37, 40], [37, 50], [19, 51]], Sk[0]);
    b.poly([[17, 50], [26, 59], [13, 59]], K[3]);
    b.poly([[37, 49], [31, 59], [40, 59]], K[3]);
    b.poly([[22, 50], [36, 50], [29, 58]], Sk[1]);
    b.line(22, 50, 29, 58, K[0]);
    b.line(36, 50, 29, 58, K[0]);
    // the face, three-quarters to the left: its near side (right) in shade, the jaw's edge
    b.poly(FACE, Sk[2]);
    b.poly([[35, 19], [40, 23], [41, 31], [40, 37], [35, 43], [31, 45], [35, 37], [36, 29]], Sk[1]);
    b.line(40, 37, 35, 43, Sk[0]);
    b.line(35, 43, 28, 47, Sk[0]);
    b.line(28, 47, 20, 47, Sk[1]);
    b.line(17, 43, 19, 44, Sk[3]); // the chin, catching the light
    // the nose: a lit ridge on the edge, its side in shadow, the nostril, the shadow under it
    b.line(14, 28, 13, 31, Sk[3]);
    b.set(13, 32, Sk[3]);
    b.line(18, 29, 17, 32, Sk[1]);
    b.set(16, 33, Sk[0]);
    b.set(17, 33, Sk[0]);
    b.line(14, 34, 17, 34, Sk[0]);
    b.set(12, 33, Sk[1]);
    // the cheek falling away under the cheekbone into the shade (a lean face), the cheekbone catching the light;
    // the brow throwing the eyes into shadow
    for (let y = 34; y <= 43; y++) {
      const x0 = Math.round(30 + (y - 34) * 0.45);
      for (let x = x0; x < x0 + 4; x++) if (b.get(x, y) === Sk[2]) b.set(x, y, x === x0 && (x + y) % 2 ? Sk[2] : Sk[1]);
    }
    b.line(19, 31, 21, 31, Sk[3]);
    b.rect(22, 24, 9, 3, Sk[1]);
    b.rect(14, 24, 5, 3, Sk[1]);
    // roughed up: a scuff along the jaw
    for (const [x, y] of [[33, 42], [34, 41], [35, 41]]) b.set(x, y, Sk[0]);
    return b;
  }

  /** The hair, over everything: the mass, the clumps on top and down the back, his ear, the fringe hanging over his brow. */
  function hair(b) {
    const Sk = P.skin, Hr = P.hair;
    b.ellipse(30, 14, 16, 8, Hr[1]);
    b.ellipse(42, 22, 6, 9, Hr[1]);
    // clumps on top going whichever way they like, the back grown out over his neck
    const top = [
      [[19, 10], [13, 7], [9, 10], 4], [[23, 8], [21, 3], [16, 2], 3.5], [[29, 7], [30, 3], [35, 1], 3.5],
      [[36, 8], [41, 4], [46, 5], 3.5], [[41, 11], [48, 9], [52, 12], 3.5], [[44, 16], [51, 16], [53, 21], 3.5],
    ];
    const back = [[[45, 21], [50, 25], [50, 31], 3.5], [[43, 26], [47, 31], [45, 36], 3.5], [[40, 29], [43, 34], [41, 38], 3]];
    for (const [r, c, t, w] of top.concat(back)) clump(b, r, c, t, w);
    for (const [x, y] of [[19, 10], [20, 9], [22, 8], [23, 8], [24, 7], [31, 7], [32, 7], [33, 8]]) b.set(x, y, Hr[3]); // the crown's sheen
    // his ear, in front of the hair behind it
    b.rect(39, 28, 3, 5, Sk[1]);
    b.set(40, 30, Sk[0]);
    b.set(41, 28, Sk[2]);
    // the fringe: long, messy, hanging down over his brow (his eyes in its shadow), one lock down past his ear
    const fringe = [
      [[17, 13], [13, 18], [11, 25], 3], [[21, 13], [20, 19], [18, 25], 3], [[26, 13], [25, 19], [23, 24], 3],
      [[31, 13], [31, 19], [29, 25], 3], [[35, 14], [36, 19], [34, 24], 2.5], [[38, 16], [39, 23], [38, 30], 2],
    ];
    for (const [r, c, t, w] of fringe) clump(b, r, c, t, w);
    // the headband: black cloth, white-dotted, tied round his head over the fringe (two loose strands fall back over
    // it), knotted at the back of his head with its two ends hanging off behind
    const Bd = P.band, bandY = (x) => Math.round(16 + (x - 12) * 0.1);
    for (let x = 12; x <= 46; x++) {
      const y = bandY(x);
      b.set(x, y, Bd[3]);
      b.set(x, y + 1, Bd[2]);
      b.set(x, y + 2, Bd[1]);
      b.set(x, y + 3, Bd[0]);
    }
    b.ellipse(47, bandY(46) + 2, 2.5, 2.5, Bd[1]);
    b.set(46, bandY(46), Bd[3]);
    b.poly([[47, 20], [56, 26], [54, 29], [46, 23]], Bd[2]);
    b.line(48, 21, 55, 26, Bd[3]);
    b.poly([[46, 23], [52, 33], [49, 34], [45, 25]], Bd[1]);
    for (let x = 14; x <= 44; x += 3) b.set(x, bandY(x) + 1 + (Math.round(x / 3) % 2), P.dot);
    for (const [x, y] of [[50, 24], [53, 27], [48, 28], [50, 32]]) b.set(x, y, P.dot);
    clump(b, [21, 12], [21, 17], [19, 24], 2, false);
    clump(b, [32, 12], [33, 18], [31, 24], 2, false);
    // the shadow it throws, down the forehead and into the eyes' corners
    for (let x = 13; x <= 37; x++) {
      for (let y = 17; y <= 26; y++) {
        const c = b.get(x, y), above = b.get(x, y - 1);
        const under = above === Hr[0] || above === Hr[1] || above === Hr[2];
        if (under && (c === Sk[2] || c === Sk[3])) b.set(x, y, Sk[1]);
        else if (under && c === Sk[1]) b.set(x, y, Sk[0]);
      }
    }
  }

  /** The outline round it all, and the white dots on his cloak and collar (after the outline: little specks). */
  function finish(b) {
    const K = P.cloak;
    b.outline((n) => Color.darkenInt(n, 0.5));
    for (let y = 45; y < PH; y++) {
      for (let x = 0; x < PW; x++) {
        const c = b.get(x, y);
        if (c !== K[1] && c !== K[2] && c !== K[3]) continue;
        if ((x % 5 === 1 && y % 4 === 1) || ((x + 3) % 5 === 1 && (y + 2) % 4 === 1)) b.set(x, y, P.dot);
      }
    }
  }

  // eye anchors (the top-left of each): the near eye toward the middle of the face, the far one by the bridge of the nose
  const NEAR = [24, 27], FAR = [15, 27];

  /**
   * Eyes, deep-set, dark and hard (more iris than white, the lids angled down toward his nose: he doesn't look at
   * anyone kindly). kind: level | narrow | half | aside | squint
   */
  function eyes(b, kind) {
    const [nx, ny] = NEAR, [fx, fy] = FAR, ink = P.ink;
    // an eye: a heavy upper lid, a little white, the iris, a glint in it. `inner`: which side its inner corner is
    // (the near eye's is on its left, the far eye's on its right, by the bridge of the nose) - the lid dips there
    const eye = (x, y, w, rows, at, inner) => {
      b.hline(x - 1, x + w - 1, y, ink);
      b.hline(x, x + w - 1, y - 1, P.skin[0]);
      if (inner === 'left') b.set(x + w, y + 1, ink); // (the outer corner, coming down)
      b.rect(x, y + 1, w, rows, P.white);
      const iw = Math.min(3, w - at);
      b.rect(x + at, y + 1, iw, rows, P.iris);
      b.rect(x + at + (iw > 2 ? 1 : 0), y + 1, 1, rows, P.pupil);
      b.set(x + at + iw - 1, y + 1, P.shine);
      b.set(inner === 'left' ? x : x + w - 1, y + 1, ink); // the lid, dipping at the inner corner
      b.hline(x, x + w - 1, y + rows + 1, P.skin[0]);
    };
    const near = (y, rows, at = 0) => eye(nx, y, 4, rows, at, 'left');
    const far = (y, rows, at = 0) => eye(fx, y, 3, rows, at, 'right');
    switch (kind) {
      case 'narrow':
        // a hard stare: the lids pressed down on it
        near(ny + 1, 1);
        far(fy + 1, 1);
        return;
      case 'half':
        // heavy-lidded: worn out, not beaten
        near(ny + 1, 1);
        b.hline(nx - 1, nx + 3, ny, P.skin[1]);
        far(fy + 1, 1);
        b.hline(fx - 1, fx + 2, fy, P.skin[1]);
        return;
      case 'aside':
        // not looking at you: away, at nothing (he won't give the name the time of day)
        near(ny + 1, 1, 1);
        far(fy + 1, 1, 1);
        return;
      case 'squint':
        // it hurts, and that's all that shows: the near eye tightened, the far one level
        near(ny + 1, 1);
        b.hline(nx, nx + 3, ny + 3, P.skin[1]);
        far(fy, 2);
        return;
      default: // level: steady and hard, the way he looks at everything
        near(ny, 2);
        far(fy, 2);
    }
  }

  /** Brows (heavy, straight, set low over the eyes). kind: set | hard (pulled down at the middle) | tense (hard, a crease between) */
  function brows(b, kind) {
    const near = (ys) => ys.forEach((y, i) => b.rect(NEAR[0] - 1 + i, NEAR[1] + y, 1, 2, P.brow));
    const far = (ys) => ys.forEach((y, i) => b.rect(FAR[0] - 1 + i, FAR[1] + y, 1, 2, P.brow));
    switch (kind) {
      case 'hard':
        near([-2, -3, -3, -4, -4, -5]);
        far([-5, -4, -3, -3]);
        break;
      case 'tense':
        near([-3, -3, -4, -4, -4, -5]);
        far([-5, -4, -4, -3]);
        b.vline(21, 23, 25, P.skin[0]); // the crease between them
        break;
      default: // set: level, low, a touch lower at the middle
        near([-3, -4, -4, -4, -4, -4]);
        far([-4, -4, -4, -3]);
    }
  }

  const MOUTH = [16, 39];

  /** Mouths (and the talking frame: the lips just parted). kind: flat | tight | set | down */
  function mouth(b, kind, open) {
    const [x, y] = MOUTH, Sk = P.skin;
    const line = (x0, x1) => b.hline(x0, x1, y, P.mouth);
    switch (kind) {
      case 'tight':
        line(x + 1, x + 4);
        b.set(x + 5, y + 1, Sk[0]);
        break;
      case 'set':
        // pressed shut, the jaw set hard (the muscle standing out at its corner)
        line(x, x + 5);
        b.set(35, 39, Sk[3]);
        b.set(36, 40, Sk[3]);
        break;
      case 'down':
        // one corner pulled down: what he thinks of the name
        line(x, x + 3);
        b.set(x + 4, y + 1, P.mouth);
        b.set(x + 5, y + 1, P.mouth);
        break;
      default: // flat: a firm, straight line
        line(x, x + 5);
    }
    if (open) b.hline(x + 1, x + 4, y + 1, P.inside);
    b.hline(x + 1, x + 4, y + (open ? 3 : 2), Sk[1]); // the shadow under the lower lip
  }

  // his expressions: [eyes, brows, mouth]
  const FACES = {
    serious: ['narrow', 'hard', 'flat'],
    glare: ['narrow', 'tense', 'flat'],
    stern: ['level', 'tense', 'flat'],
    disgust: ['aside', 'hard', 'down'],
    tired: ['half', 'set', 'flat'],
    pained: ['squint', 'tense', 'tight'],
    wince: ['narrow', 'tense', 'set'],
    look: ['level', 'hard', 'flat'],
    startled: ['level', 'hard', 'flat'],
  };

  const cache = new Map();
  function portrait(expression, talking = false) {
    const key = expression + '|' + (talking ? 1 : 0);
    let f = cache.get(key);
    if (!f) {
      const e = FACES[expression] || FACES.serious;
      const b = face();
      eyes(b, e[0]);
      brows(b, e[1]);
      mouth(b, e[2], talking);
      hair(b);
      finish(b);
      f = { canvas: b.toCanvas() };
      cache.set(key, f);
    }
    return f;
  }

  NT.DraxalArt = { LOOK, rig, portrait, EXPRESSIONS: Object.keys(FACES) };
})(window.NT);
