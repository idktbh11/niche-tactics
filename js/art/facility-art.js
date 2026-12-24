/*
 * Art for the facility you wake up in: the back wall, floor and static props
 * painted once into one wide canvas, plus the parts that change (light
 * tubes, monitors, the training dummy's frames, item pickups).
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer } = NT;
  const { clamp } = NT.Utils;
  const C = (h) => Color.toInt(h);
  const ramp = (hex, dark = 2, light = 2, step = 0.08) => Color.ramp(hex, dark, light, step).map(C);

  const PAL = {
    ceil: '#14161e', beam: '#20232e', wall: '#2a2f3d', panel: '#313747', seam: '#1b1f29', rivet: '#4c5468',
    pipe: '#4c5568', red: '#7a2e2e', floor: '#3a404e', grate: '#262a35', under: '#14161d',
    hazard: '#c9a227', ink: '#15161c', screen: '#0d1a13', text: '#4ef08a', glass: '#7fd8d0', goo: '#3aa86a',
  };

  // --- small painters ---------------------------------------------------------------

  function panelWall(buf, x0, x1, top, bottom, rng) {
    const base = ramp(PAL.wall, 2, 2, 0.07);
    buf.rect(x0, top, x1 - x0, bottom - top, base[2]);
    const pw = 64, ph = 56;
    for (let py = top + 4; py < bottom - 20; py += ph) {
      for (let px = x0 + ((py / ph) % 2 ? 0 : -32); px < x1; px += pw) {
        const w = pw - 4, h = Math.min(ph - 4, bottom - 22 - py);
        if (h < 10) continue;
        buf.rect(px + 2, py + 2, w, h, base[rng.chance(0.12) ? 1 : 2]);
        buf.hline(px + 2, px + w + 1, py + 2, base[3]);
        buf.vline(px + 2, py + 2, py + h + 1, base[3]);
        buf.hline(px + 2, px + w + 1, py + h + 1, base[0]);
        buf.vline(px + w + 1, py + 2, py + h + 1, base[0]);
        for (const [rx, ry] of [[px + 5, py + 5], [px + w - 2, py + 5], [px + 5, py + h - 2], [px + w - 2, py + h - 2]]) {
          buf.set(rx, ry, C(PAL.rivet));
          buf.set(rx + 1, ry + 1, base[0]);
        }
        if (rng.chance(0.25)) buf.dither(px + 6, py + h - 10, w - 8, 8, base[1], 0.35, true); // grime
      }
    }
  }

  function pipe(buf, x0, x1, y, thick, color) {
    const r = ramp(color, 2, 2, 0.08);
    buf.rect(x0, y, x1 - x0, thick, r[2]);
    buf.hline(x0, x1 - 1, y, r[4]);
    buf.hline(x0, x1 - 1, y + 1, r[3]);
    buf.hline(x0, x1 - 1, y + thick - 1, r[0]);
    for (let x = x0 + 20; x < x1; x += 70) {
      buf.rect(x, y - 1, 4, thick + 2, r[1]);
      buf.vline(x, y - 1, y + thick, r[3]);
    }
  }

  function vpipe(buf, x, y0, y1, thick, color) {
    const r = ramp(color, 2, 2, 0.08);
    buf.rect(x, y0, thick, y1 - y0, r[2]);
    buf.vline(x, y0, y1 - 1, r[4]);
    buf.vline(x + thick - 1, y0, y1 - 1, r[0]);
  }

  function hazard(buf, x0, x1, y, h) {
    for (let x = x0; x < x1; x++) {
      for (let yy = 0; yy < h; yy++) buf.set(x, y + yy, ((x + yy) >> 2) % 2 ? C(PAL.hazard) : C(PAL.ink));
    }
  }

  function text(ctx, str, x, y, color, align = 'left') {
    NT.Fonts.small.draw(ctx, str, x, y, { color, align });
  }

  // --- props ---------------------------------------------------------------------------

  function stasisPod(buf, x, floor) {
    const metal = ramp('#5a6274', 2, 2, 0.08);
    // base and cap
    buf.rect(x, floor - 10, 44, 10, metal[1]);
    buf.hline(x, x + 43, floor - 10, metal[3]);
    buf.rect(x + 2, floor - 92, 40, 12, metal[2]);
    buf.hline(x + 2, x + 41, floor - 92, metal[4]);
    buf.hline(x + 2, x + 41, floor - 81, metal[0]);
    // the tube (shattered: jagged glass on the edges, empty inside)
    buf.rect(x + 5, floor - 80, 34, 70, C('#0e1c1f'));
    buf.dither(x + 5, floor - 80, 34, 70, C('#123236'), 0.5);
    const glass = C(PAL.glass), glassDark = C('#3f8f8a');
    const shard = [[0, 0], [0, 10], [2, 16], [0, 24], [3, 34], [0, 44], [1, 56], [0, 70]];
    for (let i = 0; i + 1 < shard.length; i++) {
      buf.line(x + 5 + shard[i][0], floor - 80 + shard[i][1], x + 5 + shard[i + 1][0], floor - 80 + shard[i + 1][1], glass);
      buf.line(x + 38 - shard[i][0], floor - 80 + shard[i][1], x + 38 - shard[i + 1][0], floor - 80 + shard[i + 1][1], glassDark);
    }
    buf.line(x + 8, floor - 78, x + 14, floor - 64, glass);
    buf.line(x + 30, floor - 74, x + 35, floor - 60, glass);
    // goo puddle and cables
    buf.ellipse(x + 22, floor - 1, 30, 2.5, C(PAL.goo));
    buf.ellipse(x + 40, floor - 1, 12, 1.5, C('#5ad08a'));
    vpipe(buf, x + 42, floor - 88, floor - 12, 3, '#3a4152');
    buf.line(x + 44, floor - 40, x + 60, floor - 2, C('#1f2a2a'));
    buf.line(x + 45, floor - 40, x + 62, floor - 2, C('#2c3a3a'));
  }

  function specimenTank(buf, x, floor, content) {
    const metal = ramp('#4a5266', 2, 2, 0.08);
    buf.rect(x, floor - 70, 30, 6, metal[2]);
    buf.hline(x, x + 29, floor - 70, metal[4]);
    buf.rect(x, floor - 8, 30, 8, metal[2]);
    buf.hline(x, x + 29, floor - 8, metal[3]);
    const liquid = ramp('#2f8a5a', 2, 2, 0.08);
    buf.rect(x + 3, floor - 64, 24, 56, liquid[1]);
    buf.dither(x + 3, floor - 64, 24, 56, liquid[2], 0.35);
    buf.vline(x + 5, floor - 62, floor - 10, liquid[4]);
    buf.vline(x + 6, floor - 62, floor - 20, liquid[3]);
    if (content === 'blob') {
      buf.ellipse(x + 15, floor - 34, 7, 10, C('#173a2a'));
      buf.ellipse(x + 13, floor - 38, 2, 2, C('#e8f0a0'));
      buf.ellipse(x + 18, floor - 38, 2, 2, C('#e8f0a0'));
    } else if (content === 'duck') {
      buf.ellipse(x + 15, floor - 30, 7, 5, C('#e8c23a'));
      buf.ellipse(x + 20, floor - 37, 4, 4, C('#e8c23a'));
      buf.rect(x + 23, floor - 37, 3, 2, C('#d8641e'));
      buf.set(x + 20, floor - 38, C('#1b1420'));
    }
  }

  function crate(buf, x, y, w, h) {
    const wood = ramp('#5a6274', 2, 2, 0.08);
    buf.rect(x, y, w, h, wood[2]);
    buf.hline(x, x + w - 1, y, wood[4]);
    buf.vline(x, y, y + h - 1, wood[3]);
    buf.hline(x, x + w - 1, y + h - 1, wood[0]);
    buf.vline(x + w - 1, y, y + h - 1, wood[0]);
    buf.line(x + 2, y + 2, x + w - 3, y + h - 3, wood[1]);
    buf.line(x + w - 3, y + 2, x + 2, y + h - 3, wood[1]);
    buf.rect(x + 3, y + 3, 6, 3, C(PAL.hazard));
  }

  function catwalk(buf, x0, x1, y, floor) {
    const metal = ramp('#4a5266', 2, 2, 0.08);
    buf.rect(x0, y, x1 - x0, 4, metal[2]);
    buf.hline(x0, x1 - 1, y, metal[4]);
    buf.hline(x0, x1 - 1, y + 3, metal[0]);
    for (let x = x0; x < x1; x += 3) buf.set(x, y + 2, metal[1]);
    // railing
    buf.hline(x0, x1 - 1, y - 14, metal[3]);
    buf.hline(x0, x1 - 1, y - 7, metal[1]);
    for (let x = x0; x <= x1 - 2; x += 16) buf.vline(x, y - 14, y - 1, metal[2]);
    // legs
    for (const lx of [x0 + 6, x1 - 10, Math.round((x0 + x1) / 2)]) {
      buf.rect(lx, y + 4, 4, floor - y - 4, metal[1]);
      buf.vline(lx, y + 4, floor - 1, metal[3]);
      for (let yy = y + 10; yy < floor - 4; yy += 14) buf.line(lx + 4, yy, lx + 12, yy + 8, metal[0]);
    }
  }

  function monitorBank(buf, x, y) {
    const metal = ramp('#3a4152', 2, 2, 0.08);
    buf.rect(x, y, 110, 62, metal[1]);
    buf.hline(x, x + 109, y, metal[3]);
    buf.hline(x, x + 109, y + 61, metal[0]);
    for (let i = 0; i < 3; i++) {
      buf.rect(x + 5 + i * 35, y + 6, 31, 22, C('#05090a'));
      buf.rect(x + 6 + i * 35, y + 7, 29, 20, C(PAL.screen));
    }
    buf.rect(x + 5, y + 33, 66, 24, C('#05090a'));
    buf.rect(x + 6, y + 34, 64, 22, C(PAL.screen));
    buf.rect(x + 75, y + 33, 30, 24, C('#05090a'));
    buf.rect(x + 76, y + 34, 28, 22, C('#1a0d0d'));
  }

  // --- past the training room ------------------------------------------------------------

  /** The wall at the end of the training room: a riveted column down to a hazard-striped lintel, posts either side of the door. */
  function bulkhead(buf, B, F) {
    const steel = ramp('#3c4253', 2, 2, 0.07);
    const x = B.x, w = B.w, lin = B.lintel;
    buf.rect(x, 0, w, lin, steel[1]);
    buf.vline(x, 0, lin - 1, steel[3]);
    buf.vline(x + w - 1, 0, lin - 1, steel[0]);
    for (let y = 44; y < lin - 12; y += 24) {
      buf.hline(x + 1, x + w - 2, y, steel[0]);
      buf.hline(x + 1, x + w - 2, y + 1, steel[3]);
    }
    for (let y = 40; y < lin - 12; y += 12) {
      buf.set(x + 3, y, steel[4]);
      buf.set(x + w - 4, y, steel[4]);
    }
    // the lintel: a heavy beam over the door
    buf.rect(x - 4, lin - 10, w + 8, 10, steel[2]);
    buf.hline(x - 4, x + w + 3, lin - 10, steel[4]);
    buf.hline(x - 4, x + w + 3, lin - 1, steel[0]);
    hazard(buf, x - 3, x + w + 3, lin - 7, 4);
    // posts, and the dark passage between them (what you see once the door's gone)
    buf.rect(x, lin, 4, F - lin, steel[2]);
    buf.vline(x, lin, F - 1, steel[4]);
    buf.rect(x + w - 4, lin, 4, F - lin, steel[2]);
    buf.vline(x + w - 1, lin, F - 1, steel[0]);
    buf.rect(x + 4, lin, w - 8, F - lin, C('#101218'));
    buf.dither(x + 4, lin, w - 8, F - lin, C('#1c2029'), 0.3);
    buf.rect(x - 2, F - 2, w + 4, 2, steel[3]);
  }

  /** The security booth: a counter with a monitor and a mug, a window over it. */
  function booth(buf, x, F) {
    const steel = ramp('#424a5e', 2, 2, 0.08), glass = C('#2a4450');
    buf.rect(x, F - 74, 72, 48, steel[1]);
    buf.rect(x + 3, F - 71, 66, 40, glass);
    buf.dither(x + 3, F - 71, 66, 40, C('#1d3038'), 0.45);
    buf.line(x + 10, F - 40, x + 30, F - 68, C('#6a9aa8'));
    buf.line(x + 16, F - 40, x + 36, F - 68, C('#4a7a88'));
    buf.vline(x + 36, F - 71, F - 32, steel[0]);
    buf.hline(x, x + 71, F - 74, steel[4]);
    // the counter
    buf.rect(x - 4, F - 28, 80, 28, steel[2]);
    buf.hline(x - 4, x + 75, F - 28, steel[4]);
    buf.hline(x - 4, x + 75, F - 27, steel[3]);
    buf.rect(x + 4, F - 22, 64, 18, steel[1]);
    buf.hline(x + 4, x + 67, F - 22, steel[0]);
    // a monitor, a mug, a clipboard
    buf.rect(x + 8, F - 40, 14, 11, C('#15161c'));
    buf.rect(x + 9, F - 39, 12, 8, C('#0d1a13'));
    buf.hline(x + 10, x + 18, F - 36, C('#4ef08a'));
    buf.rect(x + 13, F - 29, 4, 1, C('#15161c'));
    buf.rect(x + 52, F - 33, 5, 5, C('#d8d4e4'));
    buf.set(x + 57, F - 31, C('#d8d4e4'));
    buf.hline(x + 53, x + 55, F - 33, C('#5a3a20'));
    buf.rect(x + 34, F - 31, 10, 3, C('#c9a06a'));
  }

  function detector(buf, x, F) {
    const steel = ramp('#59617a', 2, 2, 0.08);
    for (const px of [x, x + 30]) {
      buf.rect(px, F - 60, 6, 60, steel[2]);
      buf.vline(px, F - 60, F - 1, steel[4]);
      buf.vline(px + 5, F - 60, F - 1, steel[0]);
      for (let y = F - 54; y < F - 8; y += 6) buf.hline(px + 2, px + 3, y, steel[0]);
    }
    buf.rect(x - 2, F - 66, 40, 7, steel[3]);
    buf.hline(x - 2, x + 37, F - 66, steel[4]);
    buf.hline(x - 2, x + 37, F - 60, steel[0]);
    buf.rect(x + 16, F - 65, 4, 3, C('#2a1414'));
  }

  function lockers(buf, x, F) {
    const steel = ramp('#4c5a6e', 2, 2, 0.08);
    for (let i = 0; i < 5; i++) {
      const lx = x + i * 15;
      buf.rect(lx, F - 62, 14, 62, steel[2]);
      buf.vline(lx, F - 62, F - 1, steel[3]);
      buf.vline(lx + 13, F - 62, F - 1, steel[0]);
      for (let y = F - 56; y < F - 46; y += 3) buf.hline(lx + 3, lx + 10, y, steel[0]);
      buf.rect(lx + 10, F - 34, 2, 4, steel[4]);
      if (i === 3) {
        // one left open, a spare uniform hanging inside
        buf.rect(lx + 1, F - 61, 12, 60, C('#14161d'));
        buf.rect(lx + 4, F - 54, 6, 14, C('#4a5878'));
        buf.rect(lx + 5, F - 40, 4, 14, C('#2a3042'));
        buf.vline(lx + 7, F - 58, F - 55, C('#8a90a0'));
      }
    }
    // a bench
    buf.rect(x + 6, F - 12, 64, 3, C('#5e4430'));
    buf.hline(x + 6, x + 69, F - 12, C('#8a6440'));
    buf.rect(x + 10, F - 9, 3, 9, C('#3a3f4c'));
    buf.rect(x + 63, F - 9, 3, 9, C('#3a3f4c'));
  }

  /** A robot's charging dock: a back plate with coils and cables, a pad on the floor. */
  function dock(buf, x, F) {
    const steel = ramp('#3e4558', 2, 2, 0.08);
    buf.rect(x - 16, F - 58, 32, 58, steel[1]);
    buf.vline(x - 16, F - 58, F - 1, steel[3]);
    buf.vline(x + 15, F - 58, F - 1, steel[0]);
    buf.hline(x - 16, x + 15, F - 58, steel[4]);
    for (let y = F - 50; y < F - 14; y += 4) {
      buf.hline(x - 10, x + 9, y, C('#2a3a44'));
      buf.hline(x - 9, x + 8, y + 1, C('#4ad0c0'));
    }
    buf.rect(x - 3, F - 64, 6, 6, steel[2]);
    buf.set(x, F - 62, C('#4ef08a'));
    buf.line(x + 15, F - 40, x + 24, F - 2, C('#1f2a2a'));
    buf.line(x + 15, F - 36, x + 22, F - 2, C('#2c3a3a'));
    hazard(buf, x - 18, x + 18, F - 3, 3);
  }

  /** The rails and lamp housing a security shutter runs in (the shutter itself moves; see breakout.js). */
  function gateFrame(buf, x, w, F, blast) {
    const steel = ramp(blast ? '#363c4c' : '#40475a', 2, 2, 0.07);
    const head = blast ? 26 : 16;
    buf.rect(x - (blast ? 8 : 4), 34, w + (blast ? 16 : 8), head, steel[2]);
    buf.hline(x - (blast ? 8 : 4), x + w + (blast ? 7 : 3), 34 + head - 1, steel[0]);
    buf.hline(x - (blast ? 8 : 4), x + w + (blast ? 7 : 3), 35, steel[4]);
    hazard(buf, x - (blast ? 6 : 2), x + w + (blast ? 6 : 2), 34 + head - 5, 3);
    const post = blast ? 7 : 3;
    for (const px of [x - post, x + w]) {
      buf.rect(px, 34 + head, post, F - 34 - head, steel[1]);
      buf.vline(px, 34 + head, F - 1, steel[3]);
      for (let y = 34 + head + 6; y < F - 4; y += 14) buf.set(px + 1, y, steel[4]);
    }
    buf.rect(x + w / 2 - 3, 38, 7, 5, C('#15161c')); // lamp socket
    if (blast) for (let k = 0; k < 2; k++) for (let y = 70 + k * 120; y < 130 + k * 120; y++) for (let px = 0; px < 7; px++) buf.set(x - 7 + px, y, ((px + y) >> 2) % 2 ? C(PAL.hazard) : C(PAL.ink));
  }

  /**
   * The main hallway beyond the blast door: a higher ceiling, big ribbed pillars with lamps,
   * a polished floor with a guide line running all the way down it.
   */
  function hallway(buf, x0, x1, F, lamps) {
    const H = NT.Config.height;
    const wall = ramp('#262b38', 2, 2, 0.07);
    buf.rect(x0, 0, x1 - x0, F, wall[1]);
    // tall plain panels between the pillars
    for (let x = x0; x < x1; x += 84) {
      buf.rect(x + 4, 18, 74, F - 30, wall[2]);
      buf.hline(x + 4, x + 77, 18, wall[3]);
      buf.hline(x + 4, x + 77, F - 13, wall[0]);
      for (let y = 40; y < F - 30; y += 46) buf.hline(x + 8, x + 73, y, wall[1]);
    }
    buf.rect(x0, 0, x1 - x0, 14, C('#0d0e13'));
    for (let x = x0; x < x1; x += 28) buf.rect(x, 0, 4, 14, C('#1a1d26'));
    // big ribbed pillars, a lamp on each
    for (const lx of lamps) {
      const x = lx - 8;
      buf.rect(x, 14, 16, F - 14, wall[3]);
      buf.vline(x, 14, F - 1, wall[4]);
      buf.vline(x + 15, 14, F - 1, wall[0]);
      for (let y = 30; y < F - 16; y += 16) buf.hline(x + 2, x + 13, y, wall[2]);
      buf.rect(x - 4, 14, 24, 8, wall[2]);
      buf.hline(x - 4, x + 19, 14, wall[4]);
      buf.rect(x - 4, F - 14, 24, 14, wall[2]);
      buf.hline(x - 4, x + 19, F - 14, wall[4]);
      buf.rect(x + 3, 58, 10, 6, C('#3a3f4c'));
      buf.rect(x + 4, 63, 8, 2, C('#e8f0ff'));
    }
    // the floor: polished, with a guide line running off into the dark
    const fl = ramp('#2c3140', 2, 2, 0.08);
    buf.rect(x0, F, x1 - x0, 10, fl[2]);
    buf.hline(x0, x1 - 1, F, fl[4]);
    buf.hline(x0, x1 - 1, F + 1, fl[3]);
    for (let x = x0; x < x1; x += 8) buf.hline(x, x + 4, F + 5, C('#c9a227'));
    buf.rect(x0, F + 10, x1 - x0, H - F - 10, C('#0e1015'));
  }

  /**
   * The main room: a tall, bare hall with heavy beams, a big crown in a ring on the back wall,
   * an empty plinth in the middle with its cables going nowhere. Nothing else. (Except the vent.)
   */
  function mainRoom(buf, x0, x1, F) {
    const wall = ramp('#232733', 2, 2, 0.06);
    buf.rect(x0, 0, x1 - x0, F - 18, wall[2]);
    buf.rect(x0, 0, x1 - x0, 22, C('#0d0e14'));
    for (let x = x0; x < x1; x += 48) {
      buf.rect(x, 0, 10, 30, C('#1a1d26'));
      buf.vline(x, 0, 29, C('#262a35'));
    }
    for (let x = x0 + 12; x < x1 - 60; x += 100) {
      const h = F - 70;
      buf.rect(x, 44, 90, h, wall[1]);
      buf.hline(x, x + 89, 44, wall[3]);
      buf.vline(x, 44, 44 + h - 1, wall[3]);
      buf.hline(x, x + 89, 44 + h - 1, wall[0]);
      buf.vline(x + 89, 44, 44 + h - 1, wall[0]);
      for (let y = 70; y < 44 + h - 10; y += 44) buf.hline(x + 4, x + 85, y, wall[2]);
    }
    // the emblem: a ring with a crown in it, faded
    const cx = Math.round((x0 + x1) / 2), cy = 132;
    const ink = C('#3a3446'), inkLight = C('#4a4258');
    for (let y = cy - 50; y <= cy + 50; y++) {
      for (let x = cx - 50; x <= cx + 50; x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if ((d > 44 && d < 50) || (d > 36 && d < 39)) buf.set(x, y, d > 44 ? ink : inkLight);
      }
    }
    buf.rect(cx - 20, cy + 2, 41, 12, ink);
    buf.poly([[cx - 20, cy + 2], [cx - 16, cy - 16], [cx - 10, cy + 2]], ink);
    buf.poly([[cx - 6, cy + 2], [cx, cy - 22], [cx + 6, cy + 2]], ink);
    buf.poly([[cx + 10, cy + 2], [cx + 16, cy - 16], [cx + 21, cy + 2]], ink);
    buf.hline(cx - 20, cx + 20, cy + 7, inkLight);
    // the plinth in the middle, and the cables that used to plug into something
    const steel = ramp('#3c4253', 2, 2, 0.07);
    buf.rect(cx - 44, F - 14, 88, 14, steel[1]);
    buf.hline(cx - 44, cx + 43, F - 14, steel[4]);
    buf.hline(cx - 44, cx + 43, F - 13, steel[3]);
    hazard(buf, cx - 42, cx + 42, F - 4, 3);
    buf.rect(cx - 30, F - 20, 60, 6, steel[2]);
    buf.hline(cx - 30, cx + 29, F - 20, steel[4]);
    buf.ellipse(cx, F - 21, 14, 2.5, C('#14161d'));
    for (const [sx, dir] of [[cx - 30, -1], [cx + 30, 1]]) {
      buf.line(sx, F - 16, sx + dir * 30, F - 2, C('#1f2a2a'));
      buf.line(sx, F - 15, sx + dir * 34, F - 2, C('#2c3a3a'));
    }
  }

  /** The end wall of the facility (in section), with a vent through it down by the floor. */
  function endWall(buf, x, x1, F, vent) {
    const H = NT.Config.height;
    const steel = ramp('#262a35', 2, 2, 0.07);
    buf.rect(x, 0, x1 - x, H, steel[1]);
    buf.vline(x, 0, H - 1, steel[3]);
    buf.vline(x + 1, 0, H - 1, steel[2]);
    for (let y = 40; y < F - 30; y += 24) {
      buf.hline(x + 2, x1 - 1, y, steel[0]);
      buf.hline(x + 2, x1 - 1, y + 1, steel[2]);
    }
    for (let y = 36; y < F - 30; y += 12) buf.set(x + 4, y, steel[4]);
    // the vent: a square duct going right on through, dark inside
    const vy = vent.y, vh = vent.h;
    buf.rect(x, vy - 4, x1 - x, 4, steel[2]);
    buf.hline(x, x1 - 1, vy - 4, steel[4]);
    buf.rect(x, vy, x1 - x, vh, C('#0b0c11'));
    buf.dither(x, vy, 14, vh, C('#171a22'), 0.5);
    for (let xx = x + 8; xx < x1; xx += 12) buf.set(xx, vy + 1, C('#1c1f28'));
    // the floor runs on in; a lip at the mouth
    buf.rect(x - 2, F - 1, 6, 1, steel[3]);
  }

  function rack(buf, x, floor) {
    const metal = ramp('#4a5266', 2, 2, 0.08);
    buf.rect(x, floor - 70, 3, 70, metal[2]);
    buf.rect(x + 27, floor - 70, 3, 70, metal[2]);
    buf.hline(x, x + 29, floor - 70, metal[4]);
    buf.hline(x, x + 29, floor - 69, metal[3]);
    buf.rect(x - 2, floor - 3, 34, 3, metal[1]);
    buf.set(x + 15, floor - 68, metal[4]);
    buf.vline(x + 15, floor - 68, floor - 64, metal[3]);
  }

  function consoleStand(buf, x, floor) {
    const metal = ramp('#3e4558', 2, 2, 0.08);
    buf.rect(x + 6, floor - 22, 12, 22, metal[1]);
    buf.vline(x + 6, floor - 22, floor - 1, metal[3]);
    buf.poly([[x, floor - 40], [x + 24, floor - 44], [x + 26, floor - 22], [x + 2, floor - 20]], metal[2]);
    buf.line(x, floor - 40, x + 24, floor - 44, metal[4]);
    buf.rect(x + 3, floor - 38, 19, 13, C('#05090a'));
    for (let i = 0; i < 5; i++) buf.set(x + 4 + i * 4, floor - 22, C(PAL.hazard));
  }

  // --- the training dummy --------------------------------------------------------------

  const DUMMY_W = 30, DUMMY_H = 58, DUMMY_FOOT = 57;

  function paintDummy(buf, eyes) {
    const steel = ramp('#7a8396', 2, 2, 0.08);
    const dark = C('#2a2e38');
    const cx = 15;
    // base plate + spring + pole
    buf.ellipse(cx, 54, 12, 3.2, steel[0]);
    buf.ellipse(cx, 53, 11, 2.4, steel[2]);
    buf.hline(cx - 8, cx + 8, 52, steel[3]);
    for (let y = 44; y < 51; y++) buf.set(cx - 2 + (y % 2) * 4, y, steel[3]);
    for (let y = 44; y < 51; y++) buf.set(cx - 1 + (y % 2) * 2, y, steel[1]);
    buf.rect(cx - 1, 38, 2, 6, steel[1]);
    // torso: a riveted drum with a target painted on
    buf.rect(cx - 8, 19, 16, 20, steel[2]);
    buf.rect(cx - 7, 18, 14, 22, steel[2]);
    buf.vline(cx - 8, 20, 37, steel[3]);
    buf.vline(cx - 7, 19, 38, steel[4]);
    buf.vline(cx + 7, 20, 37, steel[0]);
    buf.hline(cx - 6, cx + 6, 39, steel[0]);
    buf.ellipse(cx + 0.5, 28.5, 5, 5, C('#c0392b'));
    buf.ellipse(cx + 0.5, 28.5, 3.4, 3.4, C('#f2ede2'));
    buf.ellipse(cx + 0.5, 28.5, 1.6, 1.6, C('#c0392b'));
    for (const [rx, ry] of [[cx - 6, 21], [cx + 5, 21], [cx - 6, 36], [cx + 5, 36]]) buf.set(rx, ry, steel[4]);
    // stubby arms with bolts
    buf.rect(cx - 12, 21, 4, 5, steel[1]);
    buf.rect(cx + 8, 21, 4, 5, steel[1]);
    buf.set(cx - 11, 22, steel[4]);
    buf.set(cx + 10, 22, steel[4]);
    // neck + head
    buf.rect(cx - 2, 15, 4, 3, steel[1]);
    buf.rect(cx - 6, 5, 12, 10, steel[2]);
    buf.rect(cx - 5, 4, 10, 12, steel[2]);
    buf.hline(cx - 5, cx + 4, 4, steel[4]);
    buf.vline(cx - 6, 5, 14, steel[3]);
    buf.vline(cx + 5, 6, 14, steel[0]);
    buf.rect(cx - 4, 8, 8, 4, dark);
    const e = eyes === 'hit' ? C('#ffe27a') : eyes === 'angry' ? C('#ff4a3a') : C('#e8fff0');
    if (eyes === 'hit') {
      buf.set(cx - 3, 9, e); buf.set(cx - 2, 10, e); buf.set(cx - 3, 11, e);
      buf.set(cx + 2, 9, e); buf.set(cx + 1, 10, e); buf.set(cx + 2, 11, e);
    } else {
      buf.rect(cx - 3, 9, 2, 2, e);
      buf.rect(cx + 1, 9, 2, 2, e);
    }
    // antenna
    buf.vline(cx, 0, 3, steel[1]);
    buf.set(cx, 0, C('#ff4a3a'));
    buf.outline((n) => Color.darkenInt(n, 0.4));
  }

  /** Frames: lean -3..3 (the upper body bends over the spring), eyes, plus white flash versions. */
  function dummyFrames() {
    const out = {};
    for (const eyes of ['open', 'hit', 'angry']) {
      const base = new PixelBuffer(DUMMY_W, DUMMY_H);
      paintDummy(base, eyes);
      for (let lean = -3; lean <= 3; lean++) {
        const b = new PixelBuffer(DUMMY_W + 8, DUMMY_H);
        for (let y = 0; y < DUMMY_H; y++) {
          const shift = y < 46 ? Math.round((lean * (46 - y)) / 46) : 0;
          for (let x = 0; x < DUMMY_W; x++) {
            const c = base.data[y * DUMMY_W + x];
            if (c) b.set(x + 4 + shift, y, c);
          }
        }
        const canvas = b.toCanvas();
        out[eyes + lean] = { canvas, white: NT.Sprite.silhouette(canvas, '#ffffff') };
      }
    }
    return out;
  }

  /** The dummy's punching arm (pulled back / thrown), drawn facing right. */
  function dummyArm(extended) {
    const b = new PixelBuffer(30, 12);
    const steel = ramp('#7a8396', 2, 2, 0.08);
    const len = extended ? 22 : 6;
    b.rect(0, 4, len, 4, steel[2]);
    b.hline(0, len - 1, 4, steel[4]);
    b.hline(0, len - 1, 7, steel[0]);
    b.rect(len, 2, 6, 8, steel[1]);
    b.rect(len + 1, 3, 4, 6, steel[3]);
    b.set(len + 2, 4, steel[4]);
    b.outline((n) => Color.darkenInt(n, 0.4));
    return b.toCanvas();
  }

  // --- the vent cover in the main room's end wall ------------------------------------------------

  const ventCache = {};
  /**
   * The vent's cover, 12x26: a frame with louvers, screwed into the wall. stage 1: dented, a slat
   * bent; 2: hanging off one screw; 'welded': a plate welded over the hole (after koa).
   */
  function ventCover(stage) {
    if (ventCache[stage]) return ventCache[stage];
    const b = new PixelBuffer(12, 26);
    const steel = ramp('#7a8396', 2, 2, 0.08);
    if (stage === 'welded') {
      b.rect(0, 0, 12, 26, steel[1]);
      b.vline(0, 0, 25, steel[3]);
      for (let y = 1; y < 26; y += 2) b.set(y % 4 ? 1 : 10, y, C('#ffb04a'));
      for (let y = 0; y < 26; y += 3) { b.set(1, y, C('#c8ccd8')); b.set(10, y + 1, C('#c8ccd8')); }
      b.outline((n) => Color.darkenInt(n, 0.4));
      return (ventCache[stage] = b.toCanvas());
    }
    b.rect(1, 0, 10, 26, steel[1]);
    b.vline(1, 0, 25, steel[3]);
    b.vline(10, 0, 25, steel[0]);
    b.rect(3, 2, 6, 22, C('#0e1015'));
    for (let y = 3; y < 24; y += 3) {
      const bent = stage >= 1 && (y === 9 || y === 15);
      b.hline(3, 8, y, steel[bent ? 0 : 3]);
      b.hline(3, 8, y + 1, steel[2]);
      if (bent) b.set(5, y + 1, steel[4]);
    }
    b.set(2, 1, steel[4]);
    b.set(2, 24, steel[4]);
    if (stage >= 1) b.set(9, 12, C('#c84a1a'));
    b.outline((n) => Color.darkenInt(n, 0.4));
    let canvas = b.toCanvas();
    if (stage >= 2) canvas = NT.EnemyArt.rotated(canvas, -12);
    return (ventCache[stage] = canvas);
  }

  // --- pickups ----------------------------------------------------------------------------

  function floorWeapon(visualId, wraps) {
    const b = new PixelBuffer(28, 12);
    if (wraps) {
      const w = wraps.map(C);
      b.ellipse(8, 8, 4.2, 3.2, w[1]);
      b.ellipse(8, 8, 1.6, 1.4, w[0]);
      b.ellipse(16, 9, 3.6, 2.6, w[1]);
      b.hline(4, 12, 6, w[2]);
      b.line(19, 10, 24, 11, w[1]);
    } else if (visualId) {
      const kind = NT.Weapons.VISUALS[visualId].kind;
      const spec = kind === 'bow' ? { a: -90 } : { a: 0 };
      const hand = kind === 'sword' ? [6, 8] : kind === 'staff' ? [12, 8] : [13, 7];
      NT.Weapons.draw(b, visualId, spec, hand, null, false);
      b.outline((n) => Color.darkenInt(n, 0.35));
      NT.Weapons.draw(b, visualId, spec, hand, null, true);
      return b.toCanvas();
    }
    b.outline((n) => Color.darkenInt(n, 0.35));
    return b.toCanvas();
  }

  function itemPickup(itemId) {
    const icon = NT.Weapons.icon(NT.Items.get(itemId).icon);
    return icon;
  }

  // --- the wall --------------------------------------------------------------------------

  /** Paint the static facility. layout: positions from js/game/play/facility.js. */
  function paint(L) {
    const W = L.width, H = NT.Config.height, F = L.floor;
    const rng = new NT.Utils.Random(707);
    const buf = new PixelBuffer(W, H);
    // ceiling
    buf.rect(0, 0, W, 34, C(PAL.ceil));
    for (let x = 0; x < W; x += 40) buf.rect(x, 0, 6, 34, C(PAL.beam));
    buf.hline(0, W - 1, 33, C('#2c303d'));
    // wall
    panelWall(buf, 0, W, 34, F, rng);
    buf.dither(0, 34, W, 10, C('#1a1d26'), 0.6, true);
    pipe(buf, 0, W, 46, 6, PAL.pipe);
    pipe(buf, 0, W, 56, 4, '#3f4658');
    pipe(buf, 260, 820, 120, 5, PAL.red);
    pipe(buf, 1960, 2560, 128, 6, '#2e5a52');
    pipe(buf, 2640, 3200, 104, 5, PAL.red);
    for (const vx of [236, 520, 836, 1210, 1500, 1870, 2160, 2560, 2830, 3120]) vpipe(buf, vx, 62, F, 5, PAL.pipe);
    // vents
    for (const vx of [300, 640, 900, 1640, 2330, 2700, 3060]) {
      buf.rect(vx, 150, 34, 20, C('#1c1f28'));
      for (let y = 152; y < 168; y += 3) buf.hline(vx + 2, vx + 31, y, C('#3a4152'));
    }
    // bottom of the wall: hazard band and a kick plate
    buf.rect(0, F - 18, W, 18, C('#232733'));
    hazard(buf, 0, W, F - 18, 4);
    buf.hline(0, W - 1, F - 14, C('#151821'));
    // floor
    const fl = ramp(PAL.floor, 2, 2, 0.08);
    buf.rect(0, F, W, H - F, C(PAL.under));
    buf.rect(0, F, W, 10, fl[2]);
    buf.hline(0, W - 1, F, fl[4]);
    buf.hline(0, W - 1, F + 1, fl[3]);
    buf.hline(0, W - 1, F + 9, fl[0]);
    for (let x = 0; x < W; x += 32) {
      buf.vline(x, F + 2, F + 8, fl[0]);
      buf.set(x + 2, F + 3, fl[4]);
    }
    for (let y = F + 12; y < H; y += 4) for (let x = (y >> 2) % 2 ? 0 : 2; x < W; x += 4) buf.set(x, y, C(PAL.grate));
    // training area floor markings
    hazard(buf, L.training.x0, L.training.x1, F, 2);
    // the hallway, the main room and the end wall paint over the plain wall
    hallway(buf, L.hallway.x, L.hallway.x1 + 20, F, L.hallway.lamps);
    mainRoom(buf, L.hallway.x1 + 20, L.maxX, F);
    endWall(buf, L.maxX, W, F, L.mainRoom.vent);
    // props
    stasisPod(buf, L.pod.x, F);
    monitorBank(buf, L.monitors.x, L.monitors.y);
    rack(buf, L.rack.x, F);
    for (const t of L.tanks) specimenTank(buf, t.x, F, t.content);
    booth(buf, L.booth.x, F);
    detector(buf, L.detector.x, F);
    lockers(buf, L.lockers.x, F);
    for (const d of L.docks) dock(buf, d.x, F);
    for (const c of L.crates) crate(buf, c.x, c.y, c.w, c.h);
    catwalk(buf, L.catwalk.x, L.catwalk.x + L.catwalk.w, L.catwalk.y, F);
    catwalk(buf, L.catwalk2.x, L.catwalk2.x + L.catwalk2.w, L.catwalk2.y, F);
    consoleStand(buf, L.console.x, F);
    for (const g of L.gates) gateFrame(buf, g.x, g.w, F, g.kind === 'blast');
    bulkhead(buf, L.bulkhead, F);
    // the wall at the far left
    const bulk = ramp('#262a35', 1, 2, 0.07);
    buf.rect(0, 0, L.minX, H, bulk[1]);
    buf.vline(L.minX - 1, 0, H - 1, bulk[3]);
    const canvas = buf.toCanvas();
    // signs
    const ctx = canvas.getContext('2d');
    const sign = (str, x, y, ink = '#1b1d24', paper = '#c9a227') => {
      const w = NT.Fonts.small.measure(str) + 8;
      ctx.fillStyle = ink;
      ctx.fillRect(x - 1, y - 1, w + 2, 13);
      ctx.fillStyle = paper;
      ctx.fillRect(x, y, w, 11);
      text(ctx, str, x + 4, y + 2, ink);
    };
    sign('subject 001', L.pod.x - 2, 150);
    sign('do not tap the glass', L.tanks[0].x - 4, F - 96, '#1b1d24', '#9aa4b4');
    sign('training area', L.training.x0 + 20, 120);
    sign('hit the dummy. it\'s fine.', L.training.x0 + 20, 136, '#1b1d24', '#9aa4b4');
    const B = L.bulkhead;
    sign('exit', B.x + 3, B.lintel - 30, '#1b1d24', '#e2574c');
    sign('coming soon(ish)', B.x - 92, F - 136, '#3d2418', '#e4b43c');
    sign('security checkpoint', L.booth.x - 8, 112);
    sign('please have your id ready', L.booth.x - 8, 128, '#1b1d24', '#9aa4b4');
    sign('days without incident: 0', L.lockers.x - 30, 150, '#1b1d24', '#9aa4b4');
    sign('no subjects past this point', L.detector.x - 40, F - 96, '#1b1d24', '#e2574c');
    sign('robot maintenance bay', L.sections[1].x0 + 24, 104);
    sign('do not wake the robots', L.sections[1].x0 + 24, 120, '#1b1d24', '#9aa4b4');
    sign('robots are friends (mostly)', L.docks[1].x - 70, 150, '#1b1d24', '#9aa4b4');
    sign('junction', L.sections[2].x0 + 30, 104);
    sign('main hallway \u2192', L.gates[2].x - 120, 120, '#1b1d24', '#e4b43c');
    sign('main hallway', L.hallway.x + 40, 90, '#1b1d24', '#c9a227');
    sign('2.4 km. no running.', L.hallway.x + 40, 106, '#1b1d24', '#9aa4b4');
    sign('you are here: still in the hallway', L.hallway.x + 560, 98, '#1b1d24', '#9aa4b4');
    sign('main room \u2192', L.gates[3].x - 110, 120, '#1b1d24', '#e4b43c');
    sign('main room', L.mainRoom.x0 + 40, 70, '#1b1d24', '#c9a227');
    text(ctx, 'b7', 40, 90, '#3a4152');
    text(ctx, 'b8', 600, 90, '#3a4152');
    text(ctx, 'b9', 1000, 90, '#3a4152');
    text(ctx, 'c1', 1460, 90, '#3a4152');
    text(ctx, 'c2', 2120, 90, '#3a4152');
    text(ctx, 'c3', 2780, 90, '#3a4152');
    text(ctx, 'd1', 3700, 30, '#3a4152');
    text(ctx, 'd2', 4400, 30, '#3a4152');
    return canvas;
  }

  /** A fluorescent tube fixture, lit or dark. */
  function fixture(lit) {
    const b = new PixelBuffer(40, 8);
    const metal = ramp('#3a4152', 1, 2, 0.08);
    b.rect(0, 0, 40, 4, metal[1]);
    b.hline(0, 39, 0, metal[2]);
    b.rect(3, 4, 34, 3, lit ? C('#f4f8ff') : C('#3c4250'));
    if (lit) b.hline(3, 36, 6, C('#c8dcff'));
    return b.toCanvas();
  }

  NT.FacilityArt = {
    paint, fixture, dummyFrames, dummyArm, floorWeapon, itemPickup, ventCover,
    DUMMY: { W: DUMMY_W + 8, H: DUMMY_H, FOOT: DUMMY_FOOT, CX: 19 },
  };
})(window.NT);
