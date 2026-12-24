/*
 * The inside of the metal barn at the end of the marifad desert (js/game/states/barn-state.js).
 *
 *   paint()   the whole room as one canvas, as it'd look in full light (the barn state darkens it with a
 *             light layer): the underside of the roof (rafters, corrugated sheets with rust holes in them),
 *             the lamps hanging down from it on their cords (green enamel shades: their bulbs are the
 *             state's, lit), the corrugated back wall on its timber posts, the doorway at the left with the
 *             storm outside it, hay bales, oil drums, a workbench and its tools, something big under a
 *             tarp, chains, sand blown in across the floor, the end wall at the right (draxal's against it) -
 *             and his blood: a trail of it from the doorway to him, a pool where he's sitting, a bloody
 *             handprint dragged down the end wall over him (as in his cutscene: js/game/films/barn-film.js).
 *   ROOM      where things are: FLOOR, the door, the end wall, the roof holes (where light gets in), the
 *             lamps (x; their bulbs at LAMP_Y).
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer, Utils } = NT;
  const C = (h) => Color.toInt(h);
  const W = NT.Config.width, H = NT.Config.height;

  const FLOOR = 262;
  const ROOM = {
    FLOOR,
    door: { x0: 30, x1: 64, top: 192 }, // the doorway (the storm outside it)
    endWall: 604, // the right-hand wall (draxal sits with his back to it)
    holes: [{ x: 214, y: 34 }, { x: 412, y: 26 }, { x: 480, y: 30 }], // rust holes in the roof
    lamps: [176, 348, 520], // the lamps hanging down the middle (they came on by themselves, as you came in)
    LAMP_Y: 111, // (their bulbs, just under the rims of their shades)
  };

  const STEEL = ['#2a3038', '#363e48', '#444e5a', '#55606c', '#6a7682'].map(C);
  const WOOD = ['#2e2018', '#46301f', '#5e4128', '#7a5634', '#96704a'].map(C);
  const RUST = ['#4e2c1c', '#6e3c22', '#8e5230'].map(C);
  const HAY = ['#7a5a22', '#a07a30', '#c49c46', '#e2c06a'].map(C);
  const DIRT = ['#2e241c', '#3c3024', '#4c3e2e', '#5e4e3a'].map(C);
  const SAND = ['#8a6a44', '#a8845a', '#c8a274'].map(C);

  function paint() {
    const b = new PixelBuffer(W, H);
    const rng = new Utils.Random(7300);
    // --- the back wall: corrugated sheet, ribbed, rust running down it
    for (let y = 60; y < FLOOR; y++) {
      for (let x = 0; x < W; x++) {
        const k = x % 4;
        b.set(x, y, k === 0 ? STEEL[3] : k === 1 ? STEEL[2] : k === 2 ? STEEL[1] : STEEL[2]);
      }
    }
    for (let i = 0; i < 26; i++) {
      const x = rng.int(0, W - 1), y0 = rng.int(62, 200), len = rng.int(10, 50);
      for (let y = y0; y < Math.min(FLOOR, y0 + len); y++) if (PixelBuffer.bayer(x, y) < 0.8 - (y - y0) * 0.012) b.set(x, y, RUST[rng.int(0, 2)]);
    }
    // a girt across it, and the timber posts it hangs on
    b.rect(0, 148, W, 6, WOOD[2]);
    b.hline(0, W - 1, 148, WOOD[3]);
    b.hline(0, W - 1, 153, WOOD[0]);
    for (const px of [100, 228, 356, 484]) {
      b.rect(px, 60, 10, FLOOR - 60, WOOD[2]);
      b.vline(px, 60, FLOOR - 1, WOOD[3]);
      b.vline(px + 9, 60, FLOOR - 1, WOOD[0]);
      for (let y = 70; y < FLOOR; y += 23) b.set(px + 4, y, WOOD[0]); // knots
      b.rect(px - 2, 146, 14, 10, WOOD[1]); // where the girt's bolted on
      b.set(px + 2, 150, STEEL[4]);
      b.set(px + 8, 150, STEEL[4]);
    }
    // --- the underside of the roof: rafters, the sheets on them, holes rusted through
    for (let y = 0; y < 60; y++) {
      for (let x = 0; x < W; x++) {
        const k = (x + Math.floor(y / 2)) % 5;
        b.set(x, y, k === 0 ? STEEL[2] : k < 3 ? STEEL[1] : STEEL[0]);
      }
    }
    for (const rx of [40, 168, 296, 424, 552]) {
      // a rafter coming down to the wall, and the brace under it
      b.poly([[rx, 0], [rx + 10, 0], [rx + 26, 60], [rx + 16, 60]], WOOD[1]);
      b.line(rx + 1, 0, rx + 17, 60, WOOD[2]);
      b.poly([[rx + 16, 56], [rx + 60, 56], [rx + 60, 62], [rx + 16, 62]], WOOD[1]);
    }
    b.rect(0, 56, W, 6, WOOD[2]); // the wall plate
    b.hline(0, W - 1, 56, WOOD[3]);
    for (const h of ROOM.holes) {
      // a hole rusted through: ragged, light at the edge of it
      b.ellipse(h.x, h.y, 4, 2, C('#e8c890'));
      b.set(h.x - 4, h.y - 1, RUST[2]);
      b.set(h.x + 4, h.y + 1, RUST[2]);
      b.hline(h.x - 3, h.x + 3, h.y + 2, RUST[1]);
    }
    // the lamps: down on their cords from the ridge, green enamel shades (the light under them's the state's)
    const ENAMEL = ['#1e2a24', '#2a3a30', '#384c3e', '#4a604e', '#5e7660'].map(C);
    for (const lx of ROOM.lamps) {
      for (let y = 0; y < ROOM.LAMP_Y - 12; y++) b.set(lx, y, y % 7 === 3 ? C('#2a2420') : C('#141210'));
      b.rect(lx - 1, ROOM.LAMP_Y - 14, 3, 3, STEEL[3]); // (its fitting)
      for (let y = ROOM.LAMP_Y - 11; y <= ROOM.LAMP_Y - 2; y++) {
        const half = Math.round(3 + (y - (ROOM.LAMP_Y - 11)) * 0.95);
        for (let x = lx - half; x <= lx + half; x++) {
          const u = (x - lx) / Math.max(1, half);
          const k = y === ROOM.LAMP_Y - 2 ? 4 : u < -0.5 ? 3 : u < 0.2 ? 2 : u < 0.7 ? 1 : 0;
          b.set(x, y, ENAMEL[k]);
        }
      }
    }
    // chains hanging off the rafters
    for (const [cx, len] of [[206, 70], [470, 96]]) {
      for (let y = 4; y < len; y += 3) {
        b.set(cx, y, STEEL[4]);
        b.set(cx + (y % 6 === 4 ? 1 : 0), y + 1, STEEL[3]);
      }
      b.rect(cx - 1, len, 3, 4, STEEL[4]); // a hook
      b.set(cx - 2, len + 3, STEEL[3]);
    }
    // --- the doorway: the storm outside, the door swung back against the wall
    const D = ROOM.door;
    b.rect(D.x0 - 4, D.top - 4, D.x1 - D.x0 + 8, FLOOR - D.top + 4, WOOD[0]);
    b.rect(D.x0, D.top, D.x1 - D.x0, FLOOR - D.top, C('#d8a86c'));
    for (let y = D.top; y < FLOOR; y++) {
      const k = (y - D.top) / (FLOOR - D.top);
      b.hline(D.x0, D.x1 - 1, y, k < 0.5 ? C('#e6bc84') : k < 0.8 ? C('#d8a86c') : C('#c8965a'));
    }
    b.rect(D.x0 - 18, D.top + 2, 14, FLOOR - D.top - 2, WOOD[1]); // the door, open against the wall
    b.vline(D.x0 - 18, D.top + 2, FLOOR - 1, WOOD[2]);
    b.hline(D.x0 - 18, D.x0 - 5, D.top + 20, WOOD[0]);
    b.hline(D.x0 - 18, D.x0 - 5, D.top + 48, WOOD[0]);
    b.set(D.x0 - 7, D.top + 36, STEEL[4]);
    // --- hay bales, stacked
    const bale = (x, y, w, h) => {
      b.rect(x, y, w, h, HAY[1]);
      b.hline(x, x + w - 1, y, HAY[3]);
      b.hline(x, x + w - 1, y + h - 1, HAY[0]);
      for (let i = 0; i < w * h / 6; i++) b.set(x + rng.int(0, w - 1), y + rng.int(1, h - 2), HAY[rng.int(0, 3)]);
      b.vline(x + Math.floor(w * 0.3), y, y + h - 1, HAY[0]); // the twine
      b.vline(x + Math.floor(w * 0.7), y, y + h - 1, HAY[0]);
    };
    bale(96, FLOOR - 18, 36, 18);
    bale(134, FLOOR - 18, 36, 18);
    bale(112, FLOOR - 36, 36, 18);
    for (let i = 0; i < 18; i++) b.set(rng.int(90, 180), FLOOR - rng.int(0, 2), HAY[rng.int(1, 3)]); // straw on the floor
    // a pitchfork leaning on them
    b.line(184, FLOOR - 1, 194, FLOOR - 58, WOOD[3]);
    b.hline(190, 198, FLOOR - 58, STEEL[4]);
    for (const tx of [190, 194, 198]) b.vline(tx, FLOOR - 66, FLOOR - 58, STEEL[4]);
    // --- oil drums: two standing, one on its side
    const drum = (x, y) => {
      b.rect(x, y, 16, 24, RUST[1]);
      b.vline(x, y, y + 23, RUST[0]);
      b.vline(x + 15, y, y + 23, RUST[0]);
      b.vline(x + 4, y, y + 23, RUST[2]);
      b.hline(x, x + 15, y + 6, RUST[0]);
      b.hline(x, x + 15, y + 17, RUST[0]);
      b.hline(x, x + 15, y, C('#a8683a'));
    };
    drum(250, FLOOR - 24);
    drum(268, FLOOR - 24);
    b.ellipse(300, FLOOR - 8, 12, 8, RUST[1]);
    b.ellipse(300, FLOOR - 8, 5, 7, RUST[0]);
    b.rect(300, FLOOR - 16, 18, 16, RUST[1]);
    b.ellipse(318, FLOOR - 8, 4, 8, RUST[2]);
    // --- the workbench, its vice, tools on a board over it
    b.rect(330, FLOOR - 26, 80, 5, WOOD[3]);
    b.hline(330, 409, FLOOR - 26, WOOD[4]);
    for (const lx of [334, 404]) b.rect(lx, FLOOR - 21, 4, 21, WOOD[1]);
    b.rect(338, FLOOR - 12, 66, 3, WOOD[1]); // the shelf under it
    b.rect(392, FLOOR - 34, 10, 8, STEEL[3]); // the vice
    b.rect(394, FLOOR - 37, 6, 3, STEEL[4]);
    b.rect(334, 170, 72, 40, WOOD[1]); // the pegboard
    for (let y = 174; y < 208; y += 4) for (let x = 338; x < 404; x += 4) b.set(x, y, WOOD[0]);
    b.line(344, 176, 344, 200, STEEL[4]); // a wrench
    b.rect(342, 174, 5, 3, STEEL[4]);
    b.rect(356, 178, 18, 6, STEEL[3]); // a saw
    b.line(356, 184, 374, 184, STEEL[4]);
    b.rect(372, 176, 6, 10, WOOD[3]);
    b.line(386, 176, 392, 200, WOOD[3]); // a hammer
    b.rect(384, 174, 8, 4, STEEL[4]);
    b.rect(352, FLOOR - 32, 10, 6, C('#3a6a8a')); // a can on the bench
    b.hline(352, 361, FLOOR - 32, C('#5a8aaa'));
    // --- something big under a tarp (no telling what)
    b.poly([[430, FLOOR], [436, FLOOR - 40], [452, FLOOR - 54], [478, FLOOR - 56], [496, FLOOR - 40], [504, FLOOR - 18], [508, FLOOR]], C('#4a4e3e'));
    b.line(436, FLOOR - 40, 452, FLOOR - 54, C('#5e6250'));
    b.line(452, FLOOR - 54, 478, FLOOR - 56, C('#5e6250'));
    for (const fx of [446, 464, 486]) b.line(fx, FLOOR - 50, fx + 4, FLOOR - 2, C('#3a3e30')); // folds
    b.ellipse(500, FLOOR - 6, 6, 6, C('#1e1e1e')); // a wheel peeking out
    b.ellipse(500, FLOOR - 6, 2, 2, STEEL[3]);
    // --- the end wall at the right: the barn's corner, a post, the sheet turned to face you
    const E = ROOM.endWall;
    for (let y = 0; y < FLOOR; y++) for (let x = E; x < W; x++) b.set(x, y, (x - E) % 4 === 0 ? STEEL[1] : STEEL[0]);
    b.rect(E - 6, 0, 8, FLOOR, WOOD[1]);
    b.vline(E - 6, 0, FLOOR - 1, WOOD[2]);
    b.vline(E + 1, 0, FLOOR - 1, WOOD[0]);
    // --- the floor: packed dirt, boards laid over part of it, sand blown in from the door
    for (let y = FLOOR; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const k = y === FLOOR ? 3 : PixelBuffer.bayer(x, y) < 0.18 ? 2 : y < FLOOR + 6 ? 1 : 0;
        b.set(x, y, DIRT[k]);
      }
    }
    for (let y = FLOOR + 10; y < H; y += 9) {
      b.hline(80, 560, y, WOOD[1]);
      b.hline(80, 560, y + 1, WOOD[2]);
      for (let x = 80 + ((y / 9) % 3) * 30; x < 560; x += 92) b.vline(x, y, y + 8, WOOD[0]);
    }
    for (let x = 0; x < 230; x++) {
      const d = Math.max(0, Math.round(10 - x * 0.05 + Math.sin(x * 0.2) * 2));
      for (let y = FLOOR; y < FLOOR + d; y++) b.set(x, y, y === FLOOR ? SAND[2] : SAND[(x + y) % 2]);
    }
    for (let i = 0; i < 60; i++) b.set(rng.int(0, 300), FLOOR + rng.int(0, 60), SAND[rng.int(0, 2)]);
    // where draxal's been: scuffs; his blood - the trail of it in from the doorway, the pool where he's sat
    for (let i = 0; i < 6; i++) b.hline(530 + rng.int(0, 50), 536 + rng.int(0, 50), FLOOR + rng.int(1, 4), DIRT[0]);
    const BLOOD = ['#2e0a0a', '#4a1416', '#621a1a'].map(C);
    for (let x = 74 + rng.int(0, 10); x < 576; x += rng.int(12, 30)) {
      const y = FLOOR + 3 + Math.round(Math.sin(x * 0.013) * 2 + rng.range(-1, 1) + (x / 576) * 2), big = rng.chance(0.35) ? 2 : 1;
      b.rect(x, y, 1 + big, 1, BLOOD[1]);
      if (big > 1) b.set(x + rng.int(0, 1), y + 1, BLOOD[0]);
      if (rng.chance(0.3)) b.set(x + rng.int(-4, 4), y + rng.int(-1, 2), BLOOD[1]);
    }
    for (let y = FLOOR + 1; y < FLOOR + 8; y++) {
      for (let x = 556; x < 604; x++) {
        const d = Math.hypot((x - 582) / 22, (y - FLOOR - 4) / 3.4) + Math.sin(x * 0.7) * 0.06;
        if (d < 1) b.set(x, y, d < 0.45 && y < FLOOR + 4 ? BLOOD[2] : d < 0.85 ? BLOOD[1] : BLOOD[0]);
      }
    }
    // ...and on the end wall over him, where he steadied himself going down it: a handprint, dragged down, run
    const hx = 619, hy = FLOOR - 74;
    b.ellipse(hx, hy, 3, 3, BLOOD[1]);
    for (const [fx, len] of [[-2, 4], [0, 5], [2, 5], [3, 3]]) b.vline(hx + fx, hy - 2 - len, hy - 2, BLOOD[1]);
    for (let y = hy + 3; y < hy + 30; y++) {
      const k = (y - hy) / 30;
      for (let x = hx - 3; x <= hx + 3; x++) if (PixelBuffer.bayer(x, y) < 0.95 - k * 0.9 && (x + y) % 3 !== 0) b.set(x + Math.round(k * k * -4), y, BLOOD[(x + y) % 2]);
    }
    for (const [rx, len] of [[-1, 44], [2, 36]]) b.vline(hx + rx, hy + 3, hy + len, BLOOD[0]);
    return b.toCanvas();
  }

  NT.BarnArt = { ROOM, FLOOR, paint: ((c) => () => c || (c = paint()))(null) };
})(window.NT);
