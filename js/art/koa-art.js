/*
 * Koa, and the way to him.
 *
 *   rig()     koa in the world, on the same rig as the player and the guards: a long black
 *             cloak lined in red, its hood up, a little red crown sat on top of the hood.
 *   anims     study + scheme + fist (the monologue), startle, shock, fallBack + sit + sitPanic
 *             (when you drop in on him), getUp, talk, explain, shrug, sheepish, defensive,
 *             point, panic, give, charge, blast, wave, watch (checking it when it goes off).
 *   paint()   the scene's backdrop as one tall canvas: the duct you crawl through at the top,
 *             the dark between the walls under it, and his room at the bottom (a desk, a clock,
 *             a shelf, and a board with a plan for an orb on it).
 *   bits      the duct's floor panel (it gives way), the ceiling grate (you come through it),
 *             the hole it leaves.
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer } = NT;
  const H = NT.HeroAnims;
  const { S, mix, Anim, breathe, onFloor, easeOut, easeInOut } = H;
  const C = (h) => Color.toInt(h);
  const ramp = (hex, dark = 2, light = 2, step = 0.08) => Color.ramp(hex, dark, light, step).map(C);

  // a black cloak (red lining), its hood up, a red crown sat on the hood
  const LOOK = {
    build: 'normal', skin: '#eebd94', hair: '#2d1e22', hairStyle: 'short',
    top: '#2a2734', top2: '#b5261f', topStyle: 'shirt', bottom: '#201e28', shoes: '#16141c', belt: '#b5261f',
    cloak: { color: '#26222f', lining: '#b5261f', hood: true, crown: '#d8352a' },
  };

  // --- animations ----------------------------------------------------------------------------

  function koa() {
    const K = S({ b: [0, 0, 0, 0, 0], af: [1, 4, 2, 8], ab: [-1, 4, -1, 8], lf: [1, 0, 2, 0], lb: [-1, 0, -2, 0], w: null });
    const K2 = S({ b: [0, 1, 0, 0, 0], af: [1, 5, 2, 9], ab: [-1, 5, -1, 9] }, K);
    const a = {};
    a.idle = breathe(K, K2, 14, 9);
    // at the board: a hand on his chin, the other arm across holding the elbow, tapping now and then
    const study = S({ b: [0, 0, 1, 0, 1], af: [3, 2, 4, -2], ab: [0, 5, 3, 6], eyes: 'half' }, K);
    a.study = new Anim(true).key(study, 50).key(S({ af: [3, 2, 4, -1] }, study), 7).key(study, 9).key(S({ af: [3, 2, 4, -1] }, study), 7);
    // scheming: hunched toward it, rubbing his hands together
    const sch = S({ b: [1, 1, 2, 1, 1], af: [3, 3, 5, 2], ab: [2, 3, 4, 3], eyes: 'half' }, K);
    a.scheme = new Anim(true).key(sch, 6).key(S({ af: [3, 3, 4, 3], ab: [2, 3, 5, 2] }, sch), 6);
    // "...my revenge": a fist up in the air
    const fist = S({ b: [0, -1, -1, 0, -1], af: [2, -2, 3, -8], ab: [-1, 4, -2, 8], eyes: 'wide' }, K);
    a.fist = new Anim().key(mix(sch, fist, 0.5), 3).key(S({ b: [0, -2, -1, 0, -1] }, fist), 4).key(fist, 60);
    // something just came through the ceiling behind him: a jolt
    const jolt = S({ b: [0, -3, -2, 0, -1], af: [3, 1, 6, -1], ab: [-3, 1, -6, -1], lf: [2, -2, 2, -1], lb: [-1, -1, -2, -1], eyes: 'wide' }, K);
    a.startle = new Anim().key(jolt, 8).key(mix(jolt, K, 0.6), 4).key(S({ eyes: 'wide' }, K), 60);
    // the full shock: leaning right back, hands up...
    const shock = S({ b: [-1, 0, -3, -1, 0], af: [2, -1, 4, -6], ab: [-1, -1, -2, -6], lf: [2, 0, 3, 0], lb: [-2, 0, -3, 0], eyes: 'wide' }, K);
    a.shock = new Anim().key(shock, 4).key(S({ b: [-1, 1, -4, -1, 0] }, shock), 60);
    // ...and down he goes, onto his backside, propped up on his hands
    const sat = onFloor(S({ b: [0, 0, -1, 0, 0], af: [-3, 3, -6, 5], ab: [-4, 3, -7, 5], eyes: 'wide', tilt: 26 }, K));
    a.fallBack = new Anim().key(shock, 3).key(S({ tilt: 16, b: [-2, 0, -2, -1, 0] }, shock), 3).to(sat, 3, 3, easeOut, onFloor).mark('down').key(sat, 60);
    a.sit = new Anim(true).key(sat, 60);
    // flapping his arms about, still on the floor
    const sp = onFloor(S({ af: [2, 0, 4, -5], ab: [-1, 0, -3, -4], eyes: 'wide', tilt: 10 }, K));
    a.sitPanic = new Anim(true).key(sp, 5).key(onFloor(S({ af: [3, 1, 5, -3], ab: [-1, -1, -2, -6], eyes: 'wide', tilt: 10 }, K)), 5);
    // back up: sitting up, onto a knee, up, a quick brush down
    const upright = onFloor(S({ tilt: 0, af: [2, 4, 4, 8], ab: [-2, 4, -3, 8], eyes: 'half' }, sat));
    const kneel = S({ b: [1, 5, 1, 0, 1], af: [2, 4, 4, 7], ab: [-1, 4, 0, 8], lf: [5, -1, 5, 0], lb: [-1, 4, -5, 0], eyes: 'half' }, K);
    a.getUp = new Anim().key(sat, 4).to(upright, 3, 4, easeOut, onFloor).to(kneel, 4, 5, easeInOut).key(kneel, 10)
      .to(K, 4, 5, easeOut).key(S({ af: [2, 5, 3, 9], ab: [1, 5, 2, 9], eyes: 'half' }, K), 10).key(K, 6);
    // talking with his hands
    const t1 = S({ af: [3, 2, 6, 1] }, K), t2 = S({ af: [3, 3, 5, 3], b: [0, 0, 1, 0, 0] }, K);
    a.talk = new Anim(true).key(t1, 14).key(mix(t1, t2, 0.5), 4).key(t2, 14).key(mix(t2, t1, 0.5), 4);
    // explaining: one finger up, wagging it
    const ex = S({ af: [2, 1, 4, -4] }, K);
    a.explain = new Anim(true).key(ex, 16).key(S({ af: [2, 1, 5, -4] }, ex), 8);
    const sh = S({ af: [3, 2, 6, 0], ab: [-3, 2, -6, 0], b: [0, 0, 0, 0, 1], eyes: 'half' }, K);
    a.shrug = new Anim().key(mix(K, sh, 0.5), 3).key(S({ b: [0, -1, 0, 0, 1] }, sh), 5).key(sh, 60);
    // a hand behind his head
    const shy = S({ af: [2, -1, 0, -6], b: [0, 0, 0, 0, 1], eyes: 'closed' }, K);
    a.sheepish = new Anim(true).key(shy, 12).key(S({ af: [2, -1, 1, -6] }, shy), 12);
    // "whoa whoa whoa": palms out, leaning back
    const df = S({ af: [3, 1, 6, -1], ab: [3, 2, 6, 1], b: [-1, 0, -2, 0, 0], eyes: 'wide' }, K);
    a.defensive = new Anim(true).key(df, 10).key(S({ af: [3, 1, 7, -1] }, df), 10);
    const pt = S({ af: [4, 0, 9, 0], b: [1, 0, 1, 0, 0] }, K);
    a.point = new Anim().key(mix(K, pt, 0.5), 3).key(pt, 60);
    // hands on his head, bouncing on the spot
    const pn = S({ af: [1, -2, 1, -6], ab: [-1, -2, 0, -6], eyes: 'wide' }, K);
    a.panic = new Anim(true).key(pn, 4).key(S({ b: [0, -1, 0, 0, 0] }, pn), 4);
    // holding something out to you
    const gv = S({ af: [3, 1, 8, 2], b: [1, 0, 1, 0, 0] }, K);
    a.give = new Anim().key(mix(K, gv, 0.5), 4).key(gv, 60);
    // gathering it up: low, both hands drawn back to one side, shaking with it
    const ch = S({ b: [-1, 2, -1, 0, 0], af: [-2, 3, -5, 5], ab: [-2, 3, -4, 6], lf: [4, -1, 5, 0], lb: [-3, 0, -5, 0], eyes: 'half' }, K);
    a.charge = new Anim(true).key(ch, 3).key(S({ b: [-2, 2, -1, 0, 0] }, ch), 3);
    // ...and both palms thrust out
    const bl = S({ b: [2, 1, 3, 0, 0], af: [4, 1, 9, -2], ab: [4, 1, 8, -1], lf: [5, -1, 7, 0], lb: [-4, 0, -7, 0], eyes: 'wide' }, K);
    a.blast = new Anim().key(bl, 30).to(K, 4, 4, easeOut);
    const wv = S({ af: [2, -1, 4, -6] }, K);
    a.wave = new Anim(true).key(wv, 7).key(S({ af: [3, -1, 6, -5] }, wv), 7);
    // his watch going off: the forearm brought up across his chest, head tipped down to look at it
    const wt = S({ b: [0, 0, 1, 0, 1], af: [3, 3, 6, -1], ab: [-1, 4, -1, 8], eyes: 'half' }, K);
    a.watch = new Anim().key(mix(K, wt, 0.5), 3).key(S({ af: [3, 2, 6, -2] }, wt), 3).key(wt, 60);
    return { anims: a, stance: K };
  }
  H.register('koa', koa);

  let koaRig = null;
  function rig() {
    if (!koaRig) koaRig = NT.HeroRig.forActor(LOOK, H.forClass('koa'));
    return koaRig;
  }

  // --- the backdrop -----------------------------------------------------------------------------

  // world rows (the canvas is shifted down by OY): the duct's floor, the room's ceiling and floor
  const OY = 400, BOTTOM = 400, W = 640;
  const DUCT = { floor: -200, top: -226, plate: 5, hole: [304, 352] };
  const CEIL = { y: 40, h: 16, vent: [308, 348] };
  const FLOOR = 300;
  const BOARD = { x: 512, y: 100, w: 120, h: 140 };

  function rivets(b, x0, x1, y, step, c) {
    for (let x = x0; x < x1; x += step) b.set(x, y, c);
  }

  /** The dark between the walls: beams, pipes, cable runs, a dim red lamp or two. */
  function cavity(b, y0, y1) {
    const dark = ramp('#15151c', 1, 2, 0.04);
    b.rect(0, y0, W, y1 - y0, dark[1]);
    for (let y = y0; y < y1; y++) for (let x = 0; x < W; x++) if (NT.PixelBuffer.bayer(x, y) < 0.18) b.set(x, y, dark[0]);
    const steel = ramp('#2c303c', 2, 2, 0.06);
    // girders across (the lowest one stops either side of the drop), posts down
    for (const gy of [y0 + 30, y0 + 150, y0 + 310]) {
      for (const [x0, x1] of gy === y0 + 310 ? [[0, 282], [376, W]] : [[0, W]]) {
        b.rect(x0, gy, x1 - x0, 6, steel[1]);
        b.hline(x0, x1 - 1, gy, steel[3]);
        for (let x = x0 + 6; x < x1 - 8; x += 22) b.line(x, gy + 1, x + 8, gy + 4, steel[0]);
      }
    }
    // a red warning lamp on a post
    b.rect(203, y0 + 260, 5, 4, C('#7a2420'));
    b.set(205, y0 + 261, C('#ff6a5a'));
    for (const px of [40, 200, 470, 600]) {
      b.rect(px, y0, 7, y1 - y0, steel[1]);
      b.vline(px, y0, y1 - 1, steel[3]);
      b.vline(px + 6, y0, y1 - 1, steel[0]);
    }
    // pipes running down past the shaft
    const pipe = ramp('#3a3442', 2, 2, 0.07);
    for (const px of [262, 274, 384, 398]) {
      b.rect(px, y0, 5, y1 - y0, pipe[2]);
      b.vline(px + 1, y0, y1 - 1, pipe[4]);
      b.vline(px + 4, y0, y1 - 1, pipe[0]);
      for (let y = y0 + 18; y < y1; y += 46) b.rect(px - 1, y, 7, 3, pipe[1]);
    }
    // a sagging bundle of cables
    const cab = [C('#1d1a22'), C('#2a1a1e')];
    for (let k = 0; k < 2; k++) for (let x = 0; x < W; x++) b.set(x, Math.round(y0 + 96 + k * 3 + Math.sin(x / 70) * 6 + (x % 160 < 80 ? 2 : 0)), cab[k]);
  }

  function duct(b) {
    const metal = ramp('#5a6274', 2, 2, 0.08);
    const top = DUCT.top - DUCT.plate, fl = DUCT.floor;
    // hangers from above
    for (const hx of [70, 250, 470]) {
      b.vline(hx, top - 60, top - 1, metal[0]);
      b.vline(hx + 1, top - 60, top - 1, metal[1]);
      b.rect(hx - 3, top - 3, 8, 3, metal[1]);
    }
    // the plates
    for (const [y, lit] of [[top, true], [fl, false]]) {
      b.rect(0, y, W, DUCT.plate, metal[2]);
      b.hline(0, W - 1, y, lit ? metal[4] : metal[3]);
      b.hline(0, W - 1, y + DUCT.plate - 1, metal[0]);
      for (let x = 24; x < W; x += 48) {
        b.vline(x, y, y + DUCT.plate - 1, metal[0]);
        b.vline(x + 1, y + 1, y + DUCT.plate - 2, metal[3]);
      }
      rivets(b, 6, W, y + 2, 12, metal[4]);
    }
    // inside: dark, a little lighter at the back
    const inside = ramp('#262833', 1, 2, 0.05);
    b.rect(0, DUCT.top, W, fl - DUCT.top, inside[1]);
    b.dither(0, DUCT.top, W, 8, inside[2], 0.5);
    b.hline(0, W - 1, DUCT.top, inside[0]);
    // grime and dust along the floor
    for (let x = 0; x < W; x += 3) if (NT.PixelBuffer.bayer(x, 1) < 0.4) b.set(x, fl - 1, C('#2a2a30'));
    // slats in the roof letting thin light in
    for (const sx of [110, 430, 560]) {
      b.rect(sx, top, 10, DUCT.plate, C('#0a0b0e'));
      for (let k = 0; k < 3; k++) b.vline(sx + 2 + k * 3, top, top + DUCT.plate - 1, metal[1]);
      for (let y = DUCT.top; y < fl; y++) {
        const spread = Math.round((y - DUCT.top) * 0.35);
        for (let x = sx - spread; x < sx + 10 + spread; x++) if (NT.PixelBuffer.bayer(x, y) < 0.18) b.set(x, y, C('#3a3a40'));
      }
    }
    // cobwebs in a corner or two
    const web = C('#4a4a54');
    for (const [wx, dir] of [[180, 1], [620, -1]]) {
      for (let k = 0; k < 6; k++) b.line(wx, DUCT.top, wx + dir * (12 - k * 2), DUCT.top + k * 2, web);
    }
    // under the weak bit there's nothing: just the drop
    const [h0, h1] = DUCT.hole;
    b.rect(h0, fl, h1 - h0, DUCT.plate, C('#0b0b10'));
  }

  /** The ceiling slab of koa's room, with the grate you come through. */
  function ceiling(b) {
    const slab = ramp('#24222c', 2, 2, 0.06);
    b.rect(0, CEIL.y, W, CEIL.h, slab[2]);
    b.hline(0, W - 1, CEIL.y, slab[3]);
    b.hline(0, W - 1, CEIL.y + CEIL.h - 1, slab[0]);
    for (let x = 0; x < W; x += 40) b.rect(x, CEIL.y + 2, 4, CEIL.h - 4, slab[1]);
    const [v0, v1] = CEIL.vent;
    b.rect(v0, CEIL.y + 3, v1 - v0, CEIL.h - 5, C('#0e0e14'));
    for (let x = v0 + 2; x < v1 - 1; x += 4) b.rect(x, CEIL.y + 3, 2, CEIL.h - 5, slab[3]);
    b.hline(v0 - 1, v1, CEIL.y + 2, slab[4]);
    b.hline(v0 - 1, v1, CEIL.y + CEIL.h - 2, slab[0]);
  }

  /** Koa's room: his office in the facility, done up his way. */
  function room(b) {
    const wall = ramp('#2c2834', 2, 2, 0.06);
    const top = CEIL.y + CEIL.h;
    b.rect(0, top, W, FLOOR - top, wall[2]);
    // panels
    for (let y = top + 6; y < FLOOR - 30; y += 60) {
      for (let x = 14; x < W - 14; x += 70) {
        const h = Math.min(54, FLOOR - 32 - y);
        b.rect(x, y, 64, h, wall[1]);
        b.hline(x, x + 63, y, wall[3]);
        b.vline(x, y, y + h - 1, wall[3]);
        b.hline(x, x + 63, y + h - 1, wall[0]);
      }
    }
    // a red stripe along the wall, a kick plate
    b.rect(0, FLOOR - 22, W, 3, C('#7a2420'));
    b.rect(0, FLOOR - 19, W, 19, wall[0]);
    b.hline(0, W - 1, FLOOR - 19, wall[1]);
    // the side walls' edges
    const post = ramp('#24222c', 2, 2, 0.06);
    for (const px of [0, W - 10]) {
      b.rect(px, top, 10, FLOOR - top, post[1]);
      b.vline(px + (px ? 0 : 9), top, FLOOR - 1, post[px ? 3 : 0]);
    }
    // a pipe along the top
    const pipe = ramp('#4a3a44', 2, 2, 0.08);
    b.rect(10, top + 6, W - 20, 5, pipe[2]);
    b.hline(10, W - 11, top + 6, pipe[4]);
    b.hline(10, W - 11, top + 10, pipe[0]);
    // the floor
    const fl = ramp('#3a3644', 2, 2, 0.08);
    b.rect(0, FLOOR, W, 10, fl[2]);
    b.hline(0, W - 1, FLOOR, fl[4]);
    b.hline(0, W - 1, FLOOR + 1, fl[3]);
    b.hline(0, W - 1, FLOOR + 9, fl[0]);
    for (let x = 0; x < W; x += 32) b.vline(x, FLOOR + 2, FLOOR + 8, fl[0]);
    b.rect(0, FLOOR + 10, W, BOTTOM - FLOOR - 10, C('#121118'));
    for (let y = FLOOR + 12; y < BOTTOM; y += 4) for (let x = (y >> 2) % 2 ? 0 : 2; x < W; x += 4) b.set(x, y, C('#1d1b24'));
    // a red rug
    b.rect(214, FLOOR, 236, 3, C('#9a2a24'));
    b.hline(214, 449, FLOOR, C('#c8443a'));
    for (let x = 216; x < 450; x += 6) b.set(x, FLOOR + 2, C('#e4b43c'));
    // a banner: red cloth, a gold crown on it
    const red = ramp('#b5261f', 2, 2, 0.08), gold = C('#f5c443'), goldDark = C('#b8862a');
    b.rect(30, top + 16, 42, 4, C('#3a3040'));
    b.poly([[34, top + 20], [68, top + 20], [68, top + 92], [51, top + 82], [34, top + 92]], red[2]);
    b.vline(35, top + 20, top + 90, red[3]);
    b.vline(67, top + 20, top + 90, red[0]);
    b.rect(42, top + 44, 18, 6, gold);
    b.poly([[42, top + 44], [44, top + 36], [47, top + 44]], gold);
    b.poly([[48, top + 44], [51, top + 34], [54, top + 44]], gold);
    b.poly([[55, top + 44], [58, top + 36], [60, top + 44]], gold);
    b.hline(42, 59, top + 49, goldDark);
    b.set(51, top + 46, red[1]);
    // the desk: a monitor, a mug, papers, a lamp
    const wood = ramp('#4a3428', 2, 2, 0.08);
    b.rect(60, FLOOR - 42, 116, 5, wood[2]);
    b.hline(60, 175, FLOOR - 42, wood[4]);
    b.hline(60, 175, FLOOR - 38, wood[0]);
    b.rect(64, FLOOR - 37, 6, 37, wood[1]);
    b.rect(166, FLOOR - 37, 6, 37, wood[1]);
    b.rect(128, FLOOR - 37, 38, 24, wood[1]);
    b.hline(128, 165, FLOOR - 25, wood[0]);
    b.rect(145, FLOOR - 32, 4, 2, C('#c9a227'));
    b.rect(145, FLOOR - 21, 4, 2, C('#c9a227'));
    const mon = ramp('#2a2a34', 1, 2, 0.08);
    b.rect(72, FLOOR - 74, 38, 28, mon[1]);
    b.hline(72, 109, FLOOR - 74, mon[2]);
    b.rect(75, FLOOR - 71, 32, 21, C('#06100c'));
    b.rect(88, FLOOR - 46, 6, 4, mon[0]);
    b.rect(82, FLOOR - 43, 18, 1, mon[1]);
    b.rect(118, FLOOR - 51, 7, 8, C('#d8d4e4'));
    b.set(125, FLOOR - 48, C('#d8d4e4'));
    b.set(125, FLOOR - 47, C('#d8d4e4'));
    b.hline(119, 123, FLOOR - 51, C('#5a3a20'));
    b.rect(130, FLOOR - 45, 16, 3, C('#e8e2d0'));
    b.rect(132, FLOOR - 47, 14, 2, C('#d0c8b0'));
    const lampC = ramp('#3a3442', 1, 2, 0.08);
    b.rect(154, FLOOR - 45, 12, 3, lampC[1]);
    b.line(160, FLOOR - 45, 156, FLOOR - 64, lampC[2]);
    b.line(161, FLOOR - 45, 157, FLOOR - 64, lampC[1]);
    b.poly([[150, FLOOR - 66], [162, FLOOR - 70], [166, FLOOR - 62], [154, FLOOR - 58]], lampC[2]);
    b.line(154, FLOOR - 58, 166, FLOOR - 62, C('#fff0b0'));
    // the clock
    b.ellipse(222, top + 52, 13, 13, C('#1b1420'));
    b.ellipse(222, top + 52, 11, 11, C('#efe6d4'));
    for (let k = 0; k < 12; k++) {
      const an = (k / 12) * Math.PI * 2;
      b.set(Math.round(222 + Math.sin(an) * 9.5 - 0.5), Math.round(top + 52 - Math.cos(an) * 9.5 - 0.5), C('#5a5060'));
    }
    // a couple of minutes to nine (he has somewhere to be)
    b.line(222, top + 52, 216, top + 51, C('#1b1420'));
    b.line(222, top + 52, 220, top + 44, C('#1b1420'));
    b.set(222, top + 52, C('#d8352a'));
    // a shelf of odds and ends (there's a rubber duck)
    const shelf = ramp('#4a3428', 1, 2, 0.08);
    b.rect(372, top + 98, 92, 4, shelf[1]);
    b.hline(372, 463, top + 98, shelf[2]);
    b.rect(376, top + 102, 3, 6, shelf[0]);
    b.rect(457, top + 102, 3, 6, shelf[0]);
    b.rect(380, top + 84, 9, 14, C('#3aa86a'));
    b.rect(380, top + 82, 9, 3, C('#5a5060'));
    b.vline(382, top + 86, top + 95, C('#9ff0c0'));
    b.rect(394, top + 88, 8, 10, C('#4a6ab0'));
    b.rect(394, top + 86, 8, 3, C('#5a5060'));
    for (let k = 0; k < 5; k++) b.rect(408 + k * 5, top + 78 + (k % 2) * 3, 4, 20 - (k % 2) * 3, C(['#7a2420', '#3a5a8a', '#c9a227', '#4a7a4a', '#6a3a7a'][k]));
    b.ellipse(444, top + 93, 6, 4, C('#e8c23a'));
    b.ellipse(448, top + 87, 4, 4, C('#e8c23a'));
    b.rect(451, top + 87, 3, 2, C('#d8641e'));
    b.set(448, top + 86, C('#1b1420'));
    // a lamp hanging over the middle of the room
    b.vline(420, CEIL.y + CEIL.h, top + 16, C('#2a2830'));
    b.poly([[410, top + 24], [430, top + 24], [426, top + 16], [414, top + 16]], C('#3a3442'));
    b.hline(411, 429, top + 24, C('#fff0b0'));
    // the board, on two legs: navy, with a plan on it (the writing goes on after)
    const B = BOARD, frame = ramp('#8a90a0', 2, 1, 0.1);
    for (const lx of [B.x + 10, B.x + B.w - 14]) {
      b.rect(lx, B.y + B.h, 4, FLOOR - B.y - B.h, frame[0]);
      b.vline(lx, B.y + B.h, FLOOR - 1, frame[1]);
    }
    b.rect(B.x - 3, B.y - 3, B.w + 6, B.h + 6, frame[1]);
    b.hline(B.x - 3, B.x + B.w + 2, B.y - 3, frame[3]);
    b.rect(B.x, B.y, B.w, B.h, C('#1d2a44'));
    b.dither(B.x, B.y, B.w, B.h, C('#22324f'), 0.25);
    for (let x = B.x + 8; x < B.x + B.w; x += 12) for (let y = B.y + 2; y < B.y + B.h; y += 2) b.set(x, y, C('#24365a'));
    // the orb: a big circle with rays round it
    const ink = C('#cfe6ff'), cx = B.x + 46, cy = B.y + 56;
    for (let k = 0; k < 64; k++) {
      const an = (k / 64) * Math.PI * 2;
      b.set(Math.round(cx + Math.cos(an) * 20), Math.round(cy + Math.sin(an) * 20), ink);
    }
    b.ellipse(cx - 6, cy - 7, 4, 4, C('#3a4c70'));
    for (let k = 0; k < 8; k++) {
      const an = (k / 8) * Math.PI * 2 + 0.2;
      b.line(Math.round(cx + Math.cos(an) * 24), Math.round(cy + Math.sin(an) * 24), Math.round(cx + Math.cos(an) * 30), Math.round(cy + Math.sin(an) * 30), ink);
    }
    // arrows to the notes, a little crown doodle
    b.line(cx + 22, cy - 12, B.x + 84, B.y + 26, ink);
    b.line(B.x + 84, B.y + 26, B.x + 80, B.y + 26, ink);
    b.line(B.x + 84, B.y + 26, B.x + 83, B.y + 30, ink);
    const red2 = C('#ff6a5a');
    b.line(cx + 4, cy + 26, B.x + 70, B.y + 104, red2);
    b.hline(B.x + 88, B.x + 112, B.y + 12, C('#f5c443'));
    b.poly([[B.x + 88, B.y + 12], [B.x + 90, B.y + 6], [B.x + 93, B.y + 12]], C('#f5c443'));
    b.poly([[B.x + 96, B.y + 12], [B.x + 100, B.y + 4], [B.x + 104, B.y + 12]], C('#f5c443'));
    b.poly([[B.x + 107, B.y + 12], [B.x + 110, B.y + 6], [B.x + 112, B.y + 12]], C('#f5c443'));
  }

  let painted = null;
  /** The backdrop: { canvas, OY } (world y = canvas y - OY). */
  function paint() {
    if (painted) return painted;
    const b = new PixelBuffer(W, OY + BOTTOM);
    const shift = (fn) => {
      // painters work in world rows; the buffer starts OY rows above the room's top
      const off = new PixelBuffer(W, OY + BOTTOM);
      fn({
        set: (x, y, c) => off.set(x, y + OY, c), get: (x, y) => off.get(x, y + OY), rect: (x, y, w, h, c) => off.rect(x, y + OY, w, h, c),
        hline: (x0, x1, y, c) => off.hline(x0, x1, y + OY, c), vline: (x, y0, y1, c) => off.vline(x, y0 + OY, y1 + OY, c),
        line: (x0, y0, x1, y1, c) => off.line(x0, y0 + OY, x1, y1 + OY, c), ellipse: (cx, cy, rx, ry, c) => off.ellipse(cx, cy + OY, rx, ry, c),
        poly: (pts, c) => off.poly(pts.map(([x, y]) => [x, y + OY]), c), dither: (x, y, w, h, c, lv, f) => off.dither(x, y + OY, w, h, c, lv, f),
      });
      b.blit(off, 0, 0);
    };
    shift((w) => cavity(w, -OY, CEIL.y));
    shift(duct);
    shift(ceiling);
    shift(room);
    const canvas = b.toCanvas();
    // the writing on the board
    const ctx = canvas.getContext('2d'), font = NT.Fonts.small, B = BOARD;
    const at = (str, x, y, color) => font.draw(ctx, str, x, y + OY, { color });
    at('the orb', B.x + 30, B.y + 84, '#cfe6ff');
    at('step 1: get the orb', B.x + 6, B.y + 108, '#cfe6ff');
    at('step 2: ???', B.x + 6, B.y + 118, '#cfe6ff');
    at('step 3: revenge', B.x + 6, B.y + 128, '#ff8a7a');
    at('!!', B.x + 86, B.y + 30, '#f5c443');
    painted = { canvas, OY };
    return painted;
  }

  // --- the bits that move -----------------------------------------------------------------------

  const cache = {};
  function once(key, make) {
    if (!cache[key]) cache[key] = make();
    return cache[key];
  }

  /** The duct's weak floor panel: rusty, dented (stage 1: bowing), hinged at its left end. */
  function ductPanel(stage) {
    return once('panel' + stage, () => {
      const [h0, h1] = DUCT.hole, w = h1 - h0;
      const b = new PixelBuffer(w, DUCT.plate + 4);
      const metal = ramp('#5a6274', 2, 2, 0.08), rust = ramp('#7a4a2a', 1, 2, 0.08);
      for (let x = 0; x < w; x++) {
        const sag = stage ? Math.round(Math.sin((x / (w - 1)) * Math.PI) * 3) : 0;
        for (let y = 0; y < DUCT.plate; y++) b.set(x, y + sag, y === 0 ? metal[3] : y === DUCT.plate - 1 ? metal[0] : metal[2]);
      }
      for (let x = 2; x < w - 2; x++) {
        const sag = stage ? Math.round(Math.sin((x / (w - 1)) * Math.PI) * 3) : 0;
        if (NT.PixelBuffer.bayer(x, 0) < 0.45) b.set(x, 1 + sag, rust[1]);
        if (NT.PixelBuffer.bayer(x, 2) < 0.3) b.set(x, 2 + sag, rust[2]);
      }
      b.set(6, 2, metal[4]);
      b.set(w - 7, 2, metal[4]);
      return b.toCanvas();
    });
  }

  function ceilingGrate() {
    return once('grate', () => {
      const [v0, v1] = CEIL.vent, w = v1 - v0;
      const b = new PixelBuffer(w + 2, CEIL.h - 3);
      const slab = ramp('#24222c', 2, 2, 0.06);
      b.rect(0, 0, w + 2, CEIL.h - 3, slab[1]);
      b.rect(2, 2, w - 2, CEIL.h - 7, C('#0e0e14'));
      for (let x = 3; x < w; x += 4) b.rect(x, 2, 2, CEIL.h - 7, slab[3]);
      b.outline((n) => Color.darkenInt(n, 0.5));
      return b.toCanvas();
    });
  }

  /** The hole in the ceiling once you've come through it: torn edges, dark above. */
  function ceilingHole() {
    return once('hole', () => {
      const [v0, v1] = CEIL.vent, w = v1 - v0 + 8;
      const b = new PixelBuffer(w, CEIL.h);
      b.rect(0, 0, w, CEIL.h, C('#08080c'));
      const edge = C('#3a3644');
      for (let x = 0; x < w; x++) {
        const d = Math.round(Math.abs(Math.sin(x * 1.7)) * 2);
        for (let y = 0; y < d; y++) b.set(x, CEIL.h - 1 - y, edge);
      }
      b.vline(0, 0, CEIL.h - 1, edge);
      b.vline(w - 1, 0, CEIL.h - 1, edge);
      return b.toCanvas();
    });
  }

  NT.KoaArt = { LOOK, rig, paint, ductPanel, ceilingGrate, ceilingHole, W, OY, BOTTOM, DUCT, CEIL, FLOOR, BOARD };
})(window.NT);
