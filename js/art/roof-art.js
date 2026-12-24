/*
 * Inside the roof on the great desert wall (js/game/states/roof-state.js): drawn lit (the state darkens it).
 *
 *   hallSegment()   a stretch of the long hallway (it repeats): steel wall panels, a run of pipes along the
 *                   ceiling, caged lamps, vents, a handrail, the grating underfoot
 *   entrance()      where you came in: the opening, the storm bright beyond it
 *   sideDoor(n)     a sealed door in the hallway's wall, stencilled
 *   controlRoom()   the room at the end: a console the whole width of it, buttons by the dozen (BUTTONS:
 *                   where each one is, to light the one you press), monitors over it, cables everywhere
 *   blastDoor()     the heavy door between the hallway and the room (it comes down at the end)
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer, Utils } = NT;
  const C = (h) => Color.toInt(h);
  const H = NT.Config.height;

  const FLOOR = 262;
  const STEEL = ['#14161c', '#1e222a', '#2a3038', '#363e48', '#46505c', '#5a6674'].map(C);
  const PIPE = ['#2a2420', '#4a3a2c', '#6a5038', '#8a6a48'].map(C);
  const HAZ = [C('#d8a82e'), C('#262220')];
  const SEG = 280;

  /** The ceiling, the walls and the floor of the hallway, SEG wide: everything it has, but lights. */
  function hallSegment() {
    const b = new PixelBuffer(SEG, H);
    const rng = new Utils.Random(9100);
    // the wall: riveted steel panels
    for (let y = 60; y < FLOOR; y++) for (let x = 0; x < SEG; x++) b.set(x, y, STEEL[2]);
    for (let x = 0; x < SEG; x += 70) {
      b.vline(x, 60, FLOOR - 1, STEEL[1]);
      b.vline(x + 1, 60, FLOOR - 1, STEEL[3]);
      for (let y = 66; y < FLOOR; y += 12) { b.set(x + 4, y, STEEL[4]); b.set(x + 66, y, STEEL[4]); }
    }
    b.hline(0, SEG - 1, 150, STEEL[1]);
    b.hline(0, SEG - 1, 151, STEEL[3]);
    for (let i = 0; i < 40; i++) b.set(rng.int(0, SEG - 1), rng.int(62, FLOOR - 2), STEEL[rng.int(1, 3)]);
    // the handrail along it
    b.rect(0, 206, SEG, 3, STEEL[4]);
    b.hline(0, SEG - 1, 206, STEEL[5]);
    for (let x = 30; x < SEG; x += 70) b.rect(x, 209, 2, 8, STEEL[3]);
    // a vent low down
    b.rect(180, 228, 30, 16, STEEL[1]);
    for (let y = 230; y < 243; y += 3) b.hline(182, 207, y, STEEL[3]);
    // hazard paint along the foot of the wall
    for (let x = 0; x < SEG; x++) for (let y = FLOOR - 8; y < FLOOR - 3; y++) b.set(x, y, Math.floor((x + y) / 6) % 2 ? HAZ[0] : HAZ[1]);
    // the ceiling, and the pipes run along under it
    for (let y = 0; y < 60; y++) for (let x = 0; x < SEG; x++) b.set(x, y, (x + y) % 9 === 0 ? STEEL[2] : STEEL[1]);
    for (const [y, r] of [[20, 5], [34, 4], [46, 3]]) {
      for (let dy = -r; dy <= r; dy++) {
        const k = dy < -r / 2 ? 3 : dy < r / 3 ? 2 : 1;
        b.hline(0, SEG - 1, y + dy, PIPE[k]);
      }
      for (let x = 25; x < SEG; x += 70) b.rect(x, y - r - 1, 4, r * 2 + 3, PIPE[0]); // flanges
    }
    // the lamp cages (the lamps themselves are lit as it's drawn)
    for (const lx of [70, 210]) {
      b.rect(lx - 7, 64, 14, 10, STEEL[1]);
      for (let x = lx - 6; x < lx + 7; x += 3) b.vline(x, 64, 73, STEEL[4]);
      b.hline(lx - 7, lx + 6, 74, STEEL[4]);
      b.rect(lx - 4, 66, 8, 6, C('#fff0c8'));
    }
    // the grating underfoot
    for (let y = FLOOR; y < H; y++) {
      for (let x = 0; x < SEG; x++) {
        const grid = x % 6 === 0 || y % 6 === 0;
        b.set(x, y, y === FLOOR ? STEEL[5] : grid ? STEEL[3] : STEEL[1]);
      }
    }
    b.hline(0, SEG - 1, FLOOR + 1, HAZ[0]);
    return b.toCanvas();
  }

  /** Where you came in: a bulkhead, the opening in it with the storm going by outside. */
  function entrance() {
    const b = new PixelBuffer(80, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < 80; x++) b.set(x, y, y >= FLOOR ? STEEL[2] : STEEL[1]);
    b.rect(14, 150, 40, FLOOR - 150, C('#d8a86c')); // the storm outside
    for (let y = 150; y < FLOOR; y++) b.hline(14, 53, y, (y - 150) / (FLOOR - 150) < 0.5 ? C('#e6bc84') : C('#c8965a'));
    for (let y = 146; y < FLOOR; y += 4) for (const x of [10, 54]) b.rect(x, y, 4, 4, Math.floor((y - 146) / 4) % 2 ? HAZ[0] : HAZ[1]);
    b.rect(10, 142, 48, 4, STEEL[4]);
    b.rect(60, 0, 20, H, STEEL[2]);
    b.vline(60, 0, H - 1, STEEL[4]);
    return b.toCanvas();
  }

  /** A sealed door in the hallway wall, a code stencilled on it (n picks which). */
  function sideDoor(n) {
    const b = new PixelBuffer(40, 84);
    b.rect(0, 0, 40, 84, STEEL[1]);
    b.rect(3, 3, 34, 81, STEEL[3]);
    b.hline(3, 36, 3, STEEL[5]);
    b.rect(8, 10, 24, 30, STEEL[2]);
    b.rect(8, 46, 24, 30, STEEL[2]);
    b.rect(30, 40, 4, 8, STEEL[5]); // the handle
    for (const y of [20, 60]) for (let x = 6; x < 34; x += 4) b.set(x, y, STEEL[4]);
    const canvas = b.toCanvas();
    const ctx = canvas.getContext('2d');
    if (NT.Fonts && NT.Fonts.small) NT.Fonts.small.draw(ctx, ['c-07', 'c-12', 'd-03', 'd-19'][n % 4], 20, 14, { color: '#d8a82e', align: 'center' });
    return canvas;
  }

  const ROOM_W = 660;
  const BUTTONS = [];

  /** The control room: its back wall of monitors, the long console, the floor, the far wall. */
  function controlRoom() {
    const b = new PixelBuffer(ROOM_W, H);
    const rng = new Utils.Random(9300);
    for (let y = 0; y < FLOOR; y++) for (let x = 0; x < ROOM_W; x++) b.set(x, y, y < 40 ? STEEL[1] : STEEL[2]);
    for (let x = 0; x < ROOM_W; x += 90) b.vline(x, 40, FLOOR - 1, STEEL[1]);
    // cables slung across the ceiling
    for (let i = 0; i < 7; i++) {
      const x0 = rng.int(0, ROOM_W - 120), w = rng.int(80, 200), sag = rng.int(8, 22), c = [C('#1a1a1a'), C('#3a2020'), C('#202a3a')][i % 3];
      for (let x = 0; x <= w; x++) b.set(x0 + x, 30 + Math.round(Math.sin((x / w) * Math.PI) * sag), c);
    }
    // monitors over the console: a wall of them, dark glass (lit as it's drawn)
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 6; col++) {
        const x = 90 + col * 78, y = 60 + row * 52;
        b.rect(x, y, 70, 44, STEEL[0]);
        b.rect(x + 3, y + 3, 64, 38, C('#0c1a1a'));
        b.hline(x, x + 69, y, STEEL[4]);
      }
    }
    // the console: a long sloped desk, packed with buttons, switches and dials
    b.rect(70, 180, 500, 82, STEEL[3]);
    b.poly([[70, 180], [570, 180], [560, 196], [80, 196]], STEEL[4]);
    b.hline(70, 569, 180, STEEL[5]);
    b.rect(70, 196, 500, 4, STEEL[1]);
    BUTTONS.length = 0;
    const COLS = ['#e2483c', '#f5c443', '#5ad06a', '#4aa8e8', '#e8e8e8', '#b07cff', '#ff9a3a'];
    for (let y = 202; y < 252; y += 7) {
      for (let x = 84; x < 556; x += 9) {
        if (rng.chance(0.18)) {
          // a switch
          b.rect(x, y, 2, 5, STEEL[5]);
          b.set(x, y, C('#e8e8e8'));
          continue;
        }
        if (rng.chance(0.08)) {
          // a little dial
          b.ellipse(x + 2, y + 2, 2.5, 2.5, STEEL[1]);
          b.set(x + 2, y + 1, C('#e8e8e8'));
          continue;
        }
        const col = COLS[rng.int(0, COLS.length - 1)];
        b.rect(x, y, 5, 4, C(col));
        b.hline(x, x + 4, y, Color.toInt(Color.mix(col, '#ffffff', 0.4)));
        b.hline(x, x + 4, y + 3, Color.toInt(Color.mix(col, '#000000', 0.45)));
        BUTTONS.push({ x: x + 2, y: y + 2, col });
      }
    }
    b.rect(76, 252, 488, 10, STEEL[1]); // the kick panel
    // chairs at it
    for (const cx of [190, 330, 470]) {
      b.rect(cx - 8, FLOOR - 26, 16, 4, STEEL[0]);
      b.rect(cx - 2, FLOOR - 22, 4, 16, STEEL[1]);
      b.rect(cx - 9, FLOOR - 6, 18, 2, STEEL[1]);
      b.rect(cx + 6, FLOOR - 44, 4, 20, STEEL[0]);
    }
    // the far wall
    b.rect(ROOM_W - 30, 0, 30, FLOOR, STEEL[1]);
    b.vline(ROOM_W - 30, 0, FLOOR - 1, STEEL[4]);
    // the floor: plate, worn
    for (let y = FLOOR; y < H; y++) for (let x = 0; x < ROOM_W; x++) b.set(x, y, y === FLOOR ? STEEL[5] : (x * 7 + y * 3) % 23 === 0 ? STEEL[3] : STEEL[2]);
    return b.toCanvas();
  }

  /** The blast door: a slab of steel with hazard stripes along its foot. */
  function blastDoor() {
    const b = new PixelBuffer(26, FLOOR + 4);
    b.rect(0, 0, 26, FLOOR + 4, STEEL[3]);
    for (let y = 0; y < FLOOR; y += 24) {
      b.hline(0, 25, y, STEEL[5]);
      b.hline(0, 25, y + 1, STEEL[4]);
      b.hline(0, 25, y + 23, STEEL[1]);
    }
    b.vline(0, 0, FLOOR + 3, STEEL[1]);
    b.vline(25, 0, FLOOR + 3, STEEL[1]);
    for (let y = FLOOR - 26; y < FLOOR + 4; y++) for (let x = 1; x < 25; x++) b.set(x, y, Math.floor((x + y) / 5) % 2 ? HAZ[0] : HAZ[1]);
    return b.toCanvas();
  }

  const keep = (fn) => {
    let c = null;
    return () => c || (c = fn());
  };
  const doors = new Map();

  NT.RoofArt = {
    FLOOR, SEG, ROOM_W, BUTTONS,
    hallSegment: keep(hallSegment), entrance: keep(entrance), controlRoom: keep(controlRoom), blastDoor: keep(blastDoor),
    sideDoor(n) {
      if (!doors.has(n)) doors.set(n, sideDoor(n));
      return doors.get(n);
    },
  };
})(window.NT);
