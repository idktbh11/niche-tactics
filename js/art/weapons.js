/*
 * Weapons, drawn procedurally at any angle so they stay pixel-crisp in every
 * pose. (The fighter's wraps are part of the arms, see characters.js.)
 *
 *   draw(buf, visualId, spec, hand, otherHand, after)
 *     spec: the pose's weapon placement:
 *       a      angle in degrees (0 = forward, 90 = down, -90 = up)
 *       hand   'f' | 'b'  which hand holds it
 *       draw   0..1  how far a bowstring is pulled (toward the other hand)
 *       arrow  true = an arrow is nocked
 *       glow   0..1  extra shine (staff orb, charged arrow)
 *     after: second pass, after the character is outlined, for 1px details
 *            (strings, arrow shafts) that an outline would fatten.
 *
 *   icon(itemId) -> 16x16 canvas for inventory slots (cached).
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer } = NT;
  const C = (hex) => Color.toInt(hex);

  const VISUALS = {
    woodSword: { kind: 'sword', len: 15, blade: ['#7a5232', '#b8854c', '#dcb07a', '#f4dcae'], guard: '#5e3a24', grip: '#3d2418' },
    woodBow: { kind: 'bow', size: 11, wood: ['#5e3a24', '#8a5a36', '#b8854c'], string: '#ece4d2', shaft: '#c9a06a', head: '#a8b2c0', fletch: '#e4e8ee' },
    woodStaff: { kind: 'staff', top: 18, bottom: 8, wood: ['#4a2c1c', '#7a5134', '#9c6c44'], orb: ['#5b2fa8', '#9b6bff', '#d9c4ff', '#ffffff'] },
    // the facility guards' rifles (not something you can pick up)
    guardRifle: { kind: 'gun', body: ['#1f2229', '#3a3f4c', '#5a6070', '#8c93a4'], stock: ['#3a2a1c', '#5e4430'], muzzle: '#14161c' },
    // the frost goblins' (js/art/cave-foes.js; not something you can pick up either): a lump of ice on a bone, and a
    // stick with a sharpened icicle lashed to the end of it
    iceClub: { kind: 'club', len: 12, handle: ['#a8987c', '#d8ccb0'], ice: ['#3f74b0', '#68a4d8', '#a6d8f4', '#e6f8ff'] },
    iceSpear: { kind: 'spear', back: 8, len: 17, shaft: ['#4a3424', '#7a5a3c'], wrap: '#c8bca4', ice: ['#3f74b0', '#68a4d8', '#a6d8f4', '#e6f8ff'] },
    // the elven kingdom's guards' (js/art/elves/guards.js; not yours either): long polearms of pale wood, bound in gold
    // under the head. blade: how long the head is; leaf: 1, it swells out in the middle like a leaf (the officer's glaive),
    // 0, it's a plain point (the recruit's spear); axe: a crescent that long off one side of it (the halberd). (Numbers,
    // all of them: every string or list in here is taken for a colour.)
    elfGlaive: { kind: 'glaive', back: 11, len: 30, blade: 9, leaf: 1, shaft: ['#6a5238', '#a8865c'], gold: ['#9a7420', '#e8c45a'], edge: ['#7c8898', '#c4ced8', '#f2f6fa'], tassel: '#2f6a3c' },
    elfSpear: { kind: 'glaive', back: 9, len: 25, blade: 6, leaf: 0, shaft: ['#5a4430', '#8e7050'], gold: ['#8a6a24', '#d4b04c'], edge: ['#7c8898', '#c4ced8', '#eef2f6'] },
    elfHalberd: { kind: 'glaive', back: 12, len: 28, blade: 7, leaf: 0, axe: 5, shaft: ['#3e3026', '#6a5240'], gold: ['#8a6a24', '#d8b450'], edge: ['#5c6676', '#a4aebc', '#e6ecf2'] },
    // the elven princess's bow (js/art/elves/princesses.js): white wood, a gold grip; and the spies' knives (js/art/spies.js)
    elfBow: { kind: 'bow', size: 12, wood: ['#d8a83c', '#cfc4a4', '#fbf6e6'], string: '#fff2c4', shaft: '#d8c090', head: '#e8c04c', fletch: '#ffffff' },
    spyKnife: { kind: 'sword', len: 9, blade: ['#4a5060', '#9aa4b6', '#d4dce8', '#ffffff'], guard: '#1c1c26', grip: '#2c2c38' },
  };

  const cache = new Map();
  function ints(v) {
    let c = cache.get(v);
    if (!c) {
      c = {};
      for (const k in v) c[k] = Array.isArray(v[k]) ? v[k].map(C) : typeof v[k] === 'string' ? C(v[k]) : v[k];
      cache.set(v, c);
    }
    return c;
  }

  const rad = (deg) => (deg * Math.PI) / 180;

  function sword(buf, v, spec, g, after) {
    if (after) return;
    const a = rad(spec.a || 0);
    const dx = Math.cos(a), dy = Math.sin(a);
    const nx = -dy, ny = dx;
    const P = (k, s = 0) => [Math.round(g[0] + dx * k + nx * s), Math.round(g[1] + dy * k + ny * s)];
    // grip behind the hand, guard across, then the blade
    const [hx0, hy0] = P(-3), [hx1, hy1] = P(0);
    buf.line(hx0, hy0, hx1, hy1, v.grip);
    const [g0x, g0y] = P(1, -2), [g1x, g1y] = P(1, 2);
    buf.limb(g0x, g0y, g1x, g1y, 2, v.guard);
    const [b0x, b0y] = P(2), [b1x, b1y] = P(v.len - 1);
    buf.limb(b0x, b0y, b1x, b1y, 2, [v.blade[1], v.blade[2]]);
    const [e0x, e0y] = P(3, -0.6), [e1x, e1y] = P(v.len - 2, -0.6);
    buf.line(e0x, e0y, e1x, e1y, v.blade[3]);
    const [tx, ty] = P(v.len);
    buf.set(tx, ty, v.blade[2]);
  }

  function bow(buf, v, spec, g, other, after) {
    const a = rad(spec.a || 0);
    const dx = Math.cos(a), dy = Math.sin(a);
    const nx = -dy, ny = dx;
    const s = v.size;
    // the bow bends toward the target; tips curl back a little
    const pt = (t) => {
      const bulge = 3.2 * (1 - t * t) - (Math.abs(t) > 0.85 ? 1 : 0);
      return [g[0] + 1 + dx * bulge + nx * t * s, g[1] + dy * bulge + ny * t * s];
    };
    const tipA = pt(-1), tipB = pt(1);
    const pull = spec.draw || 0;
    const rest = [(tipA[0] + tipB[0]) / 2 - dx * 1, (tipA[1] + tipB[1]) / 2 - dy * 1];
    const nock = pull > 0 && other ? [rest[0] + (other[0] + 1 - rest[0]) * pull, rest[1] + (other[1] + 1 - rest[1]) * pull] : rest;
    if (!after) {
      let prev = pt(-1);
      for (let i = 1; i <= 10; i++) {
        const p = pt(-1 + (2 * i) / 10);
        buf.limb(Math.round(prev[0]), Math.round(prev[1]), Math.round(p[0]), Math.round(p[1]), Math.abs(i - 5) < 4 ? 2 : 1, [v.wood[1], v.wood[2]]);
        prev = p;
      }
      buf.rect(g[0], g[1], 2, 2, v.wood[0]); // grip wrap under the fist
      return;
    }
    buf.line(Math.round(tipA[0]), Math.round(tipA[1]), Math.round(nock[0]), Math.round(nock[1]), v.string);
    buf.line(Math.round(tipB[0]), Math.round(tipB[1]), Math.round(nock[0]), Math.round(nock[1]), v.string);
    if (spec.arrow) {
      const len = 13;
      const tail = [Math.round(nock[0]), Math.round(nock[1])];
      const head = [Math.round(nock[0] + dx * len), Math.round(nock[1] + dy * len)];
      buf.line(tail[0], tail[1], head[0], head[1], v.shaft);
      buf.set(head[0], head[1], v.head);
      buf.set(Math.round(head[0] - dx), Math.round(head[1] - dy), v.head);
      buf.set(Math.round(head[0] - dx + nx), Math.round(head[1] - dy + ny), v.head);
      buf.set(Math.round(head[0] - dx - nx), Math.round(head[1] - dy - ny), v.head);
      buf.set(Math.round(tail[0] + dx + nx), Math.round(tail[1] + dy + ny), v.fletch);
      buf.set(Math.round(tail[0] + dx - nx), Math.round(tail[1] + dy - ny), v.fletch);
      if (spec.glow > 0) {
        const glow = C('#c8ffd0');
        buf.set(head[0] + 1, head[1], glow);
        if (spec.glow > 0.5) {
          buf.set(head[0], head[1] - 1, glow);
          buf.set(head[0], head[1] + 1, glow);
        }
      }
    }
  }

  function staff(buf, v, spec, g, after) {
    const a = rad(spec.a == null ? -90 : spec.a);
    const dx = Math.cos(a), dy = Math.sin(a);
    const P = (k) => [Math.round(g[0] + 1 + dx * k), Math.round(g[1] + 1 + dy * k)];
    const [ox, oy] = P(v.top + 2);
    if (after) {
      if (spec.glow > 0) {
        buf.set(ox, oy, v.orb[3]);
        if (spec.glow > 0.5) {
          buf.set(ox - 2, oy, v.orb[2]);
          buf.set(ox + 2, oy, v.orb[2]);
          buf.set(ox, oy - 2, v.orb[2]);
          buf.set(ox, oy + 2, v.orb[2]);
        }
      }
      return;
    }
    const [x0, y0] = P(-v.bottom), [x1, y1] = P(v.top);
    buf.limb(x0, y0, x1, y1, 2, [v.wood[1], v.wood[2]]);
    const [kx, ky] = P(v.top - 1);
    buf.set(kx, ky, v.wood[0]);
    // the crystal on top
    buf.ellipse(ox + 0.5, oy + 0.5, 2.2, 2.2, v.orb[1]);
    buf.set(ox, oy, v.orb[2]);
    buf.set(ox - 1, oy - 1, v.orb[3]);
    buf.set(ox + 1, oy + 1, v.orb[0]);
  }

  /**
   * A rifle held by its grip: stock back toward the shoulder, receiver, magazine, barrel
   * and sight forward (spec.a = where the barrel points). Its muzzle is 13px out along it.
   */
  function gun(buf, v, spec, g, after) {
    if (after) return;
    const a = rad(spec.a || 0);
    const dx = Math.cos(a), dy = Math.sin(a);
    const nx = -dy, ny = dx;
    const at = (k, s) => [Math.round(g[0] + 1 + dx * k + nx * s), Math.round(g[1] + dy * k + ny * s)];
    const run = (k0, k1, s, c) => {
      const [x0, y0] = at(k0, s), [x1, y1] = at(k1, s);
      buf.line(x0, y0, x1, y1, c);
    };
    run(-7, -2, -1, v.stock[1]); // stock
    run(-7, -4, 0, v.stock[0]); // butt
    run(-2, 6, -2, v.body[3]); // receiver, lit along the top
    run(-2, 6, -1, v.body[1]);
    run(2, 3, 0, v.body[0]); // magazine
    run(2, 3, 1, v.body[0]);
    run(3, 3, 2, v.body[0]);
    run(5, 6, 0, v.body[1]); // fore-grip
    run(7, 12, -2, v.body[2]); // barrel
    run(7, 9, -1, v.body[0]);
    run(11, 11, -3, v.body[2]); // front sight
    run(13, 13, -2, v.muzzle);
  }

  /** A club: a short handle, and a lump of ice on the end of it that gets fatter toward the end (a spike or two out of it). */
  function club(buf, v, spec, g, after) {
    if (after) return;
    const a = rad(spec.a || 0);
    const dx = Math.cos(a), dy = Math.sin(a);
    const nx = -dy, ny = dx;
    const P = (k, s = 0) => [Math.round(g[0] + 1 + dx * k + nx * s), Math.round(g[1] + 1 + dy * k + ny * s)];
    const [h0x, h0y] = P(-2), [h1x, h1y] = P(4);
    buf.line(h0x, h0y, h1x, h1y, v.handle[0]);
    const [k0x, k0y] = P(-3);
    buf.set(k0x, k0y, v.handle[1]); // (the knob of the bone)
    const [i0x, i0y] = P(4), [i1x, i1y] = P(v.len - 3), [i2x, i2y] = P(v.len);
    buf.limb(i0x, i0y, i1x, i1y, 3, [v.ice[1], v.ice[2]]);
    buf.limb(i1x, i1y, i2x, i2y, 4, [v.ice[0], v.ice[1]]);
    const [l0x, l0y] = P(5, -1), [l1x, l1y] = P(v.len - 1, -2);
    buf.line(l0x, l0y, l1x, l1y, v.ice[3]); // (lit along the top)
    const [s0x, s0y] = P(v.len - 2, -3), [s1x, s1y] = P(v.len + 1, 1);
    buf.set(s0x, s0y, v.ice[2]);
    buf.set(s1x, s1y, v.ice[2]);
  }

  /** A spear, held somewhere along it: some of the shaft behind the hand, most of it out in front, and the point. */
  function spear(buf, v, spec, g, after) {
    if (after) return;
    const a = rad(spec.a || 0);
    const dx = Math.cos(a), dy = Math.sin(a);
    const nx = -dy, ny = dx;
    const P = (k, s = 0) => [Math.round(g[0] + 1 + dx * k + nx * s), Math.round(g[1] + 1 + dy * k + ny * s)];
    const [b0x, b0y] = P(-v.back), [b1x, b1y] = P(v.len - 5);
    buf.limb(b0x, b0y, b1x, b1y, 2, v.shaft);
    const [w0x, w0y] = P(v.len - 6), [w1x, w1y] = P(v.len - 5);
    buf.line(w0x, w0y, w1x, w1y, v.wrap); // (lashed on)
    for (let k = v.len - 5; k <= v.len; k++) {
      const w = k < v.len - 1 ? 1 : 0;
      for (let s = -w; s <= w; s++) {
        const [x, y] = P(k, s);
        buf.set(x, y, s < 0 ? v.ice[3] : s > 0 ? v.ice[0] : v.ice[2]);
      }
    }
  }

  /**
   * (the elven kingdom) a glaive, a spear, a halberd: the shaft (some of it behind the hand, the rest out in front),
   * gold binding under the head (and a tassel off it, if it has one), the head - lit along one edge, dark along the
   * other - and, for the halberd, the axe off its back edge and a spike opposite.
   */
  function glaive(buf, v, spec, g, after) {
    if (after) return;
    const a = rad(spec.a || 0);
    const dx = Math.cos(a), dy = Math.sin(a);
    const nx = -dy, ny = dx;
    const P = (k, s = 0) => [Math.round(g[0] + 1 + dx * k + nx * s), Math.round(g[1] + 1 + dy * k + ny * s)];
    const base = v.len - v.blade;
    const [b0x, b0y] = P(-v.back), [b1x, b1y] = P(base - 1);
    buf.limb(b0x, b0y, b1x, b1y, 2, v.shaft);
    for (const k of [base - 2, base - 1]) {
      const [x, y] = P(k), [x2, y2] = P(k, 1);
      buf.set(x, y, v.gold[1]);
      buf.set(x2, y2, v.gold[0]);
    }
    if (v.tassel) {
      const [x, y] = P(base - 2, -1), [x2, y2] = P(base - 4, -2);
      buf.line(x, y, x2, y2 + 2, v.tassel);
    }
    if (v.axe) {
      // the axe: a crescent off the back of the head, and a spike out of the front of it
      for (let k = 0; k < v.axe; k++) {
        const reach = 2 + Math.round(Math.sin((Math.PI * (k + 0.5)) / v.axe) * 3);
        for (let s = 1; s <= reach; s++) {
          const [x, y] = P(base + k, -s);
          buf.set(x, y, s === reach ? v.edge[2] : s === 1 ? v.edge[0] : v.edge[1]);
        }
      }
      for (let s = 1; s <= 2; s++) {
        const [x, y] = P(base + 2, s);
        buf.set(x, y, v.edge[s === 2 ? 0 : 1]);
      }
    }
    for (let i = 0; i < v.blade; i++) {
      const k = base + i, w = i >= v.blade - 1 ? 0 : v.leaf && i >= 2 && i <= v.blade - 4 ? 2 : 1; // (the point; the leaf's swell)
      for (let s = -w; s <= w; s++) {
        const [x, y] = P(k, s);
        buf.set(x, y, s < 0 ? v.edge[2] : s > 0 ? v.edge[0] : v.edge[1]);
      }
    }
  }

  function draw(buf, visualId, spec, hand, other, after) {
    const def = VISUALS[visualId];
    if (!def) return;
    const v = ints(def);
    if (def.kind === 'club') club(buf, v, spec, hand, after);
    else if (def.kind === 'spear') spear(buf, v, spec, hand, after);
    else if (def.kind === 'glaive') glaive(buf, v, spec, hand, after);
    else if (def.kind === 'sword') sword(buf, v, spec, hand, after);
    else if (def.kind === 'bow') bow(buf, v, spec, hand, other, after);
    else if (def.kind === 'staff') staff(buf, v, spec, hand, after);
    else if (def.kind === 'gun') gun(buf, v, spec, hand, after);
  }

  // --- inventory icons -----------------------------------------------------------

  const ICONS = {
    wraps: (b) => {
      const c = ['#7a5236', '#b0855a', '#d8b48a'].map(C);
      b.ellipse(8, 8, 5.2, 5.2, c[1]);
      b.ellipse(8, 8, 2.2, 2.2, c[0]);
      for (let i = 0; i < 5; i++) b.set(4 + i * 2, 5, c[2]);
      b.line(12, 11, 15, 14, c[1]);
      b.line(12, 12, 14, 14, c[0]);
    },
    sword: (b) => {
      draw(b, 'woodSword', { a: -45 }, [3, 11], null, false);
    },
    bow: {
      draw: (b) => draw(b, 'woodBow', { a: -45, draw: 0 }, [4, 9], null, false),
      after: (b) => draw(b, 'woodBow', { a: -45, draw: 0 }, [4, 9], null, true),
    },
    staff: (b) => {
      draw(b, 'woodStaff', { a: -50 }, [5, 9], null, false);
    },
    hardhat: (b) => {
      const c = ['#9c6a1e', '#e8b830', '#ffe27a'].map(C);
      b.ellipse(8, 9, 6, 5, c[1]);
      b.rect(1, 10, 15, 2, c[0]);
      b.rect(2, 10, 13, 1, c[1]);
      b.vline(8, 4, 9, c[0]);
      b.set(5, 6, c[2]);
      b.set(6, 5, c[2]);
      b.rect(0, 12, 16, 4, 0);
    },
    jumpsuit: (b) => {
      const c = ['#8a3e12', '#d8641e', '#f39446', '#f2ede2'].map(C);
      b.poly([[3, 2], [13, 2], [15, 7], [12, 8], [12, 15], [9, 15], [8, 10], [7, 15], [4, 15], [4, 8], [1, 7]], c[1]);
      b.vline(8, 3, 9, c[0]);
      b.rect(6, 2, 5, 1, c[3]);
      b.set(4, 4, c[2]);
      b.set(3, 5, c[2]);
    },
    winterCoat: (b) => {
      // the winter coat, laid out flat: the hood up top with its ruff, the sleeves out, fur at the cuffs and the hem
      const c = ['#7a5414', '#a87420', '#c8942e', '#e2b65a'].map(C), fur = ['#c8bca4', '#f2ead8'].map(C);
      b.poly([[4, 4], [11, 4], [15, 10], [13, 11], [11, 8], [11, 15], [4, 15], [4, 8], [2, 11], [0, 10]], c[2]);
      b.ellipse(7.5, 3, 3.2, 2.6, c[1]);
      b.ellipse(7.5, 3.4, 1.8, 1.4, c[0]);
      b.hline(5, 10, 1, fur[1]);
      b.set(4, 2, fur[1]); b.set(11, 2, fur[1]);
      b.vline(8, 6, 14, c[0]); // (the zip)
      for (const y of [7, 10, 13]) b.hline(5, 10, y, c[1]); // (the quilting)
      b.hline(4, 11, 15, fur[1]);
      b.hline(4, 11, 14, fur[0]);
      b.rect(0, 10, 2, 2, fur[1]); b.rect(14, 10, 2, 2, fur[1]);
      b.set(5, 5, c[3]); b.set(6, 5, c[3]); b.set(4, 6, c[3]);
    },
    recall: (b) => {
      // koa's facility recall: a black handset, a screen with a little crown on it, a big red button
      const body = ['#16141c', '#2c2838', '#48425a'].map(C), red = C('#d8352a'), gold = C('#f5c443');
      b.vline(11, 0, 3, body[2]);
      b.set(11, 0, red);
      b.rect(4, 3, 9, 12, body[1]);
      b.vline(4, 3, 14, body[2]);
      b.vline(12, 3, 14, body[0]);
      b.hline(4, 12, 14, body[0]);
      b.rect(5, 4, 7, 5, C('#2a8a80'));
      b.hline(5, 11, 4, C('#7cf0e0'));
      b.set(6, 6, gold); b.set(8, 5, gold); b.set(10, 6, gold);
      b.hline(6, 10, 7, gold);
      b.rect(6, 10, 5, 3, red);
      b.hline(6, 10, 10, C('#ff8a7a'));
    },
    climbingClaws: (b) => {
      // three hooked blades on a leather strap
      const steel = ['#4a5260', '#8a96a4', '#e8eef4'].map(C), strap = ['#3e2618', '#5a3a2a', '#7a5238'].map(C);
      b.rect(3, 9, 10, 5, strap[1]);
      b.hline(3, 12, 9, strap[2]);
      b.hline(3, 12, 13, strap[0]);
      b.set(5, 11, strap[0]); b.set(10, 11, strap[0]);
      for (const x of [4, 8, 12]) {
        b.vline(x, 4, 8, steel[1]);
        b.set(x - 1, 3, steel[2]);
        b.set(x - 2, 2, steel[2]);
        b.vline(x + 1, 5, 8, steel[0]);
      }
    },
    strangeKey: (b) => {
      // a dark bronze key, its bow a six-sided ring round a violet stone
      const bronze = ['#3e2a18', '#6a4a2a', '#9a6e3a', '#d0a058'].map(C), gem = C('#d6abff');
      b.hline(3, 6, 1, bronze[2]);
      b.set(2, 2, bronze[2]); b.set(7, 2, bronze[1]);
      b.vline(1, 3, 6, bronze[2]); b.vline(8, 3, 6, bronze[1]);
      b.set(2, 7, bronze[1]); b.set(7, 7, bronze[0]);
      b.hline(3, 6, 8, bronze[0]);
      b.rect(3, 3, 4, 4, gem);
      b.set(3, 3, C('#ffffff'));
      b.line(7, 7, 14, 14, bronze[3]);
      b.line(8, 7, 14, 13, bronze[1]);
      b.line(11, 13, 12, 12, bronze[2]);
      b.set(13, 15, bronze[2]);
      b.set(10, 13, bronze[2]);
    },
    arrows: (b) => {
      const v = ints(VISUALS.woodBow);
      for (let i = 0; i < 3; i++) {
        b.line(3 + i * 2, 13, 12 + i * 2 - 2, 3 + i, v.shaft);
        b.set(12 + i * 2 - 2, 3 + i, v.head);
        b.set(3 + i * 2, 13, v.fletch);
        b.set(3 + i * 2, 12, v.fletch);
      }
    },
  };

  const iconCache = new Map();
  function icon(name) {
    let c = iconCache.get(name);
    if (!c) {
      const b = new PixelBuffer(16, 16);
      const def = ICONS[name];
      if (typeof def === 'function') def(b);
      else if (def) def.draw(b);
      b.outline((n) => Color.darkenInt(n, 0.35));
      if (def && def.after) def.after(b);
      c = b.toCanvas();
      iconCache.set(name, c);
    }
    return c;
  }

  NT.Weapons = { VISUALS, draw, icon };
})(window.NT);
