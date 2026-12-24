/*
 * Side-view character generator.
 *
 * A character = appearance (build, skin, hair, clothes, hat...) + animation.
 * Frames are composed into a 24x44 cell: hand-authored head/hair/hat
 * templates on top of procedural limbs posed by keyframe functions, then a
 * selective outline is added. Frames are cached per character, so drawing
 * a character costs one drawImage.
 *
 * compose() is also used by the player's rig (js/art/hero-rig.js) with a
 * bigger cell, a leaning torso and weapons (NT.Weapons) in its hands - and,
 * out in the frostlands, the blanket wrapped round it (app.blanket), or the winter coat
 * from the cave, hood up (app.winterCoat). In the forest its head turns (pose.turn: 1
 * toward you, 2 looking back behind it). The frost goblins (js/art/cave-foes.js) are
 * built with it too: a build of their own, and ears, a nose and a grin (app.goblin).
 * So is vuka (js/art/vuka-art.js): her ponytail (hairStyle 'tail', its cord app.cord), a
 * kosode (topStyle 'kosode': app.collar, app.himo) and a hakama (app.hakama: wide pleated
 * legs), the sleeve torn off her front arm (app.torn, app.bandage down the forearm), the
 * scar through her eye (app.scar) and the iron cuffs on her wrists (app.cuffs). And the
 * elves of the elven kingdom (js/art/elves/): their ears (app.elf), braids and the like,
 * open helms (the hair let out the back: HATS[..].open), a plate with a tabard down the
 * front (topStyle 'elfPlate', gold-edged in app.trim), a pauldron (app.pauldron), a long
 * tunic (topStyle 'longTunic'). And two of its princesses (js/art/elves/princesses.js): hair
 * down to the hips that goes another colour at the ends (hairStyle 'princess': the ends in
 * app.cord), a circlet of leaves, an archer's dress (topStyle 'archerDress': the bodice in
 * top2, edged in app.trim), a quiver at the hip (app.quiver), a kid's frock (topStyle
 * 'frock') and what's round her neck (app.pendant). And the spies in black
 * (js/art/spies.js): a cloth over the face (MASKS.cloth), a strap across the chest
 * (app.strap).
 *
 * Template symbols (facing right):
 *   S skin  s skin shade  k skin deep  L skin light
 *   H hair  h hair shade  J hair light
 *   A hat   a hat shade   G hat band   Z hat light
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer, Palettes: P, Utils } = NT;
  const TAU = Utils.TAU;
  const C = (hex) => Color.toInt(hex);
  const R = (str) => NT.Sprite.rows(str);

  const CELL_W = 24;
  const CELL_H = 44; // tall hats need headroom above the head

  // Body metrics in cell coordinates (feet on row groundY).
  const BUILDS = {
    normal: { cx: 11, headY: 12, shoulderY: 24, hipY: 33, kneeY: 38, groundY: 43, torsoW: 7, legW: 3, belly: 0, stride: 1 },
    stout: { cx: 11, headY: 13, shoulderY: 25, hipY: 34, kneeY: 39, groundY: 43, torsoW: 9, legW: 3, belly: 1, stride: 0.9 },
    tall: { cx: 11, headY: 9, shoulderY: 21, hipY: 31, kneeY: 37, groundY: 43, torsoW: 7, legW: 3, belly: 0, stride: 1.15 },
    kid: { cx: 11, headY: 20, shoulderY: 32, hipY: 37, kneeY: 40, groundY: 43, torsoW: 6, legW: 2, belly: 0, stride: 0.7 },
    slender: { cx: 11, headY: 12, shoulderY: 24, hipY: 33, kneeY: 38, groundY: 43, torsoW: 6, legW: 3, belly: 0, stride: 1 },
    broad: { cx: 11, headY: 12, shoulderY: 24, hipY: 33, kneeY: 38, groundY: 43, torsoW: 8, legW: 3, belly: 0, stride: 1 },
    // (the frost goblins) short, a big head, a bit of a belly, and arms down past their knees
    goblin: { cx: 11, headY: 19, shoulderY: 31, hipY: 36, kneeY: 39, groundY: 43, torsoW: 6, legW: 2, belly: 1, stride: 0.7 },
  };

  // --- head ------------------------------------------------------------------
  // 12x11 box. The nose pokes out at column 11.
  const HEAD = R(`
    ...SSSSS....
    ..SSSSSSLS..
    .SSSSSSSLLS.
    .SSSSSSSSSS.
    SSSSSSSSSSS.
    SSsSSSSSSSSS
    SskSSSSSSSs.
    SSsSSSSSSSS.
    .SSSSSSSSSS.
    ..sSSSSSSSs.
    ....sssss...
  `);
  const EYE_X = 8, EYE_Y = 4, MOUTH_X = 9, MOUTH_Y = 8;
  // The same head with no nose, for `plain` characters (the player: just eyes).
  const HEAD_PLAIN = HEAD.map((row, y) => (y === 5 ? row.slice(0, 11) + '.' : y === 6 ? row.slice(0, 10) + 'S.' : row));

  // ...and seen from the front: halfway round to looking back over its shoulder (pose.turn 1). Its eyes: EYES_FRONT, EYE_Y.
  const HEAD_FRONT = R(`
    ...SSSSS....
    ..SSSSSLS...
    .SSSSSSLLS..
    .SSSSSSSSS..
    SSSSSSSSSSS.
    SSSSSSSSSSS.
    SSSSSSSSSSS.
    sSSSSSSSSSs.
    .SSSSSSSSS..
    ..sSSSSSs...
    ...sssss....
  `);
  const EYES_FRONT = [3, 7];

  // Hair styles: { dx, dy, rows, back?, front? } relative to the head box (front: the same hair from the front).
  const HAIR = {
    short: {
      dx: 0, dy: -1, rows: R(`
        ...hHHHH....
        ..hHJJHHH...
        .hHJJHHHHHH.
        hHHHHHHHHHH.
        hHHHHHHh....
        hHHHh.......
        hhH.........
        hh..........
      `),
    },
    messy: {
      dx: -1, dy: -3, rows: R(`
        ....H..H......
        ...HH.HHH.H...
        ..hHHHHJHHH...
        ..hHHJJHHHHH..
        .hHHJHHHHHHHH.
        .hHHHHHHHHHHH.
        hhHHHHHHHHh...
        .hHHHHh.H.....
        .hhHHh........
        ..hh..........
      `),
    },
    long: {
      dx: -1, dy: -1, rows: R(`
        ....hHHHH....
        ...hHHJJHHH..
        ..hHHJJHHHHH.
        .hHHHHHHHHHHH
        .hHHHHHHHh...
        .hHHHHH......
        .hHHHH.......
        .hHHHh.......
        .hHHHh.......
        .hHHh........
        ..hHh........
        ..hh.........
      `),
      back: R(`
        hHHH
        hHHH
        hHHh
        hHh.
        .h..
      `),
      backDx: -1, backDy: 10,
      front: R(`
        ....hHHHHh....
        ..hHHHJJHHHh..
        .hHHHJJHHHHHh.
        .hHHHHHHHHHHh.
        hHHhHhHHhHhHHh
        hHH........HHh
        hHH........HHh
        hHh........hHh
        hHh........hHh
        hHh........hHh
        .hh........hh.
        .hh........hh.
      `),
    },
    ponytail: {
      dx: -3, dy: -1, rows: R(`
        ......hHHHH....
        .....hHJJHHH...
        ....hHJJHHHHHH.
        ...hHHHHHHHHHH.
        .hhHHHHHHHh....
        hHHHhHHHh......
        hHHh.hhH.......
        .hHh..hh.......
        ..hh...........
      `),
    },
    // (vuka) a high ponytail, tied up at the back of the crown with a red cord (R): springing up out of the tie and
    // down her back. A fringe down to her brow, and a lock hanging in front of her ear
    tail: {
      dx: -4, dy: -3, rows: R(`
        ...hHh...........
        ..hHJHh..........
        .hHh.RRhHHHH.....
        .hHh.RRHJJHHHH...
        hHh.hHHJJHHHHHH..
        hHh.hHHHHHHHHHHh.
        hHh.hHHHHHh...h..
        hHh.hHHhHh.......
        .hHhh...Hh.......
        .hHhh...Hh.......
        .hHh.....H.......
        ..hHh............
        ..hHh............
        ...hh............
      `),
    },
    bun: {
      dx: -1, dy: -4, rows: R(`
        ..hHH........
        .hHJHH.......
        .hHHHh.......
        ..hHHHHH.....
        ..hHJJHHHH...
        .hHJJHHHHHHH.
        .hHHHHHHHHHH.
        .hHHHHHHh....
        .hHHHh.......
        .hhH.........
      `),
    },
    bald: {
      dx: 0, dy: 3, rows: R(`
        hh..........
        hHh.........
        hh..........
      `),
    },
    slick: {
      dx: -5, dy: -3, rows: R(`
        ........hhHH....
        .....hhHHHHJH...
        ..hhHHHHJJHHHH..
        hhHHHHHHJHHHHHH.
        .hhHHHHHHHHHHHH.
        ...hHHHHHHHHHH..
        .hhHHHHHHHHh....
        hhHHHHHH........
        ...hHHHh........
        .....hh.........
      `),
    },
    // (draxal) a messy mop: tufts every which way on top, a fringe hanging down over the brow with a
    // strand sticking out in front of it, and the back grown out over the nape
    shaggy: {
      dx: -2, dy: -3, rows: R(`
        ...H..hH..H....
        ..hHH.HHHhHH...
        .hHHJHHJJHHHH..
        hHHJJHHHHJHHHH.
        hHHHHHHHHHHHHHH
        .hHHHHHHHHHHHhH
        hhHHHhHHhHHh.h.
        hHHHh..........
        .hHHh..........
        .hHh...........
        ..hh...........
        ..h............
      `),
    },
    mohawk: {
      dx: 1, dy: -4, rows: R(`
        ...HHH....
        ..hHJHH...
        ..hHJHHH..
        .hhHHHHH..
        hhh.......
        hh........
      `),
    },
    curly: {
      dx: -2, dy: -3, rows: R(`
        ....hHHhHH.....
        ..hHHJHHJHHH...
        .hHJJHHHHHHHH..
        .hHHHHHJHHHHHH.
        hHHJHHHHHHHHHH.
        hHHHHHHHHh.HH..
        hHHHHHHh.......
        hhHHHHh........
        .hHHHh.........
        .hhHh..........
        ..hh...........
      `),
    },
  };
  // (the elven kingdom) a long braid down the back, tied off at the end (R: the tie, app.cord), the top swept back
  HAIR.braid = {
    dx: -1, dy: -1, rows: R(`
      ....hHHHH....
      ...hHHJJHHH..
      ..hHHJJHHHHH.
      .hHHHHHHHHHH.
      .hHHHHHHHh...
      .hHHHHh......
      .hhHHh.......
      ..hh.........
    `),
    back: R(`
      hHh.
      hJh.
      .hHh
      .hJh
      .hHh
      ..hJ
      ..hH
      ..R.
    `),
    backDx: -1, backDy: 7,
  };
  // ...cropped close all over, a knot of it tied up on the crown
  HAIR.topknot = {
    dx: 1, dy: -3, rows: R(`
      ...hHh...
      ..hHJHh..
      ...hRh...
      ..hHHHh..
      .hHHJHHHh
      hhHHHHh..
      hh.......
      h........
    `),
  };
  // ...a bob, down to the jaw
  HAIR.bob = {
    dx: -1, dy: -1, rows: R(`
      ....hHHHH....
      ...hHHJJHHH..
      ..hHHJJHHHHH.
      .hHHHHHHHHHHH
      .hHHHHHHHHh..
      .hHHHHHh.....
      .hHHHHh......
      .hHHHHh......
      ..hhhh.......
    `),
  };
  // ...two bunches out behind (a kid's)
  HAIR.twintails = {
    dx: -3, dy: -1, rows: R(`
      ......hHHHH...
      .....hHJJHHH..
      ....hHJJHHHHH.
      ...hHHHHHHHHH.
      hHhRHHHHHHh...
      hHhhHHHHh.....
      hHh.hHHh......
      .hh..hh.......
    `),
  };
  // ...and very long: down past the shoulders, flowing out behind
  HAIR.flowing = {
    dx: -1, dy: -1, rows: HAIR.long.rows,
    back: R(`
      hHHH
      hHJH
      hHHH
      hHHh
      hHHh
      .hHh
      .hHh
      ..h.
    `),
    backDx: -1, backDy: 9,
    front: HAIR.long.front,
  };

  // ...and down to her hips (the elven princess): a braid round the crown of her head, the rest of it loose, in waves,
  // and going another colour toward the ends (R: the cord's)
  HAIR.princess = {
    dx: -2, dy: -2, rows: R(`
      .....hHHHH.....
      ....hHJJHHHH...
      ...hJHhJHhJHhH.
      ..hHHJHhJHhJHhH
      ..hHHHHHHHHHHHH
      .hHHJHHHHHh....
      .hHHJHHHh......
      .hHJHHHh.......
      .hHJHHHh.......
      .hHJHHh........
      .hHHHHh........
      .hHHHh.........
      ..hHHh.........
    `),
    back: R(`
      ..hHHH.
      .hHHJHH
      .hHJHHH
      hHHJHHh
      hHHJHHh
      hHHHJHh
      .hHHJHHh
      .hHRHJHh
      .hRRHHRh
      ..RRRHRR
      ..RhRRRh
      ...R.RR.
      .....R..
    `),
    backDx: -4, backDy: 9,
    front: HAIR.long.front,
  };

  // ...and her little sister's: two fat bunches tied up high, one behind and one this side of her head, with bows on them
  HAIR.bunches = {
    dx: -5, dy: -3, rows: R(`
      ...........hh....
      ..hh.....hHHHH...
      .hHHRR.hHJJHHHH..
      hHJHhRhHJJHHHHHH.
      hHJHHRhHHHHHHHHHh
      hHHJHhhHHHHHHh...
      hHHJHh.hHHHHh....
      .hHHHh.hHHHh.....
      .hHHh..hHHh......
      ..hHh...hh.......
      ...h.............
    `),
    front: R(`
      ....hHHHHh....
      ..hHHHJJHHHh..
      .hHHHJJHHHHHh.
      hhHHHHHHHHHHhh
      HRHhHhHHhHhHRH
      HHh........hHH
      HHh........hHH
      hHh........hHh
      .h..........h.
    `),
  };

  // Long hair on someone with lashes (the player, as a girl): the fringe stops a pixel short of the eye, so
  // the eye, its lashes and the hair don't run together into one dark smudge.
  HAIR.long.lashed = { dx: HAIR.long.dx, dy: HAIR.long.dy, rows: HAIR.long.rows.map((row, y) => (y === 4 ? '.hHHHHHHh....' : row)) };

  // Hats: { dx, dy, rows } relative to the head box. They replace the top of
  // the hair (hair is still drawn; hats sit on top).
  const HATS = {
    cowboy: {
      dx: -3, dy: -5, rows: R(`
        .......aAAAA......
        ......aAZZAAA.....
        ......aAZAAAA.....
        .....aaGGGGGGa....
        aaAAAAAAAAAAAAAAa.
        .aaaaaaaaaaaaaaa..
      `),
    },
    bowler: {
      dx: 0, dy: -4, rows: R(`
        ....aAAAA...
        ...aAZZAAA..
        ...aAZAAAA..
        ..aGGGGGGGa.
        aaaaAAAAAAAa
      `),
    },
    hood: {
      dx: -1, dy: -2, rows: R(`
        ....aAAAAA....
        ...aAAZZAAAA..
        ..aAAZAAAAAAA.
        .aAAAAAAAAAAA.
        .aAAAAAAAa....
        aAAAAAAa......
        aAAAAAa.......
        aAAAAAa.......
        aAAAAAa.......
        aaAAAAa.......
        .aaAAAa.......
        ..aaaa........
      `),
    },
    // the winter coat's hood (the frostlands' cave), up: puffed out round the back of the head, and a fur ruff (G)
    // round the face, standing out past the brow and wrapping under the chin
    coatHood: {
      dx: -2, dy: -2, rows: R(`
        ....aAAAAAa....
        ..aAAAZZAAAAGG.
        .aAAAZAAAAAGGG.
        aAAAAAAAAAGGG..
        aAAAAAAAGGG....
        aAAAAAAGG......
        aAAAAAAGG......
        aAAAAAAGG......
        aAAAAAAGG......
        aAAAAAAGG......
        aaAAAAAGG......
        .aaAAAAGGG.....
        ..aaaaGGGG.....
      `),
      // (from the front, the head turned toward you: the ruff all the way round your face)
      front: R(`
        ....aAAAAAa....
        ..aAAAZZAAAAa..
        .aAAAZAAAAAAAa.
        .aAAGGGGGGGAAa.
        aAAGG.....GGAAa
        aAGG.......GGAa
        aAGG.......GGAa
        aAGG.......GGAa
        aAGG.......GGAa
        aAAGG.....GGAAa
        .aAGGG...GGGAa.
        ..aaGGGGGGGaa..
        ....aaaaaaa....
      `),
    },
    beanie: {
      dx: 0, dy: -3, rows: R(`
        ....aAAA....
        ..aAAZAAAA..
        .aAAZAAAAAA.
        .aGaGaGaGaG.
      `),
    },
    // (draxal) a headband: a band round the forehead (dotted with the band color), its ends hanging off the
    // back of the head; the hair stays out above it and below it
    headband: {
      dx: -3, dy: 1, rows: R(`
        ..aAAAAAAAAAAAa.
        .aAGAAGAAGAAGAa.
        aAa.............
        a...............
      `),
    },
    bandana: {
      dx: -2, dy: -1, rows: R(`
        .....aAAAA....
        ....aAZZAAAA..
        ...aAAZAAAAAA.
        .aaGaGaGaGaG..
        aAa...........
        .a............
      `),
    },
    chef: {
      dx: 0, dy: -8, rows: R(`
        ...ZZAAZ....
        ..ZAAAAAAA..
        ..ZAAAAAAa..
        ..ZAAAAAAa..
        ...AAAAAa...
        ...AAAAAa...
        ..aAAAAAAa..
        ..aaaaaaaa..
      `),
    },
    wizard: {
      dx: -2, dy: -10, rows: R(`
        ..........aa.....
        .........aAa.....
        ........aAAa.....
        .......aAZAa.....
        ......aAZAAa.....
        ......aAAAAA.....
        .....aAAAAAAa....
        .....aGGGGGGa....
        ....aAAAAAAAAa...
        aaAAAAAAAAAAAAAa.
        .aaaaaaaaaaaaaa..
      `),
    },
    helmet: {
      dx: -1, dy: -3, rows: R(`
        .....aAAAA....
        ...aAAZZAAAA..
        ..aAAZAAAAAAA.
        ..aAAAAAAAAAA.
        .aGGGGGGGGGGG.
        .aAAAa........
        .aAAa.........
        ..aa..........
      `),
    },
    straw: {
      dx: -4, dy: -4, rows: R(`
        ........aAAA........
        ......aAAZAAAa......
        ......aGGGGGGa......
        aaAAAAAAAAAAAAAAAAa.
        ..aaaaaaaaaaaaaaa...
      `),
    },
    tophat: {
      dx: 0, dy: -9, rows: R(`
        ...aAAAAAa..
        ...aAZAAAa..
        ...aAZAAAa..
        ...aAAAAAa..
        ...aAAAAAa..
        ...aGGGGGa..
        aaaAAAAAAAAa
      `),
    },
    feather: {
      dx: -3, dy: -6, rows: R(`
        GG...........
        .GG..........
        ..GG.aAAAA...
        ...GaAZZAAAa.
        ...aAAZAAAAAa
        aaaAAAAAAAAAa
      `),
    },
    hardhat: {
      dx: -1, dy: -4, rows: R(`
        .....aAAA.....
        ...aAAZZAAA...
        ..aAAZZAAAAA..
        ..aAAZAGAAAA..
        ..aAAAAGAAAAa.
        aaGGGGGGGGGGGG
      `),
    },
    // --- the elven kingdom's (open: the hair's let out the back of it - a braid, long hair) ---------------------------
    // a guard's helm: a dome, a gold spike off the back of it, a gold band across the brow, a guard down over the cheek;
    // clear of the ear (an elf's: app.elf), so that sticks out
    elfHelm: {
      dx: -1, dy: -5, open: true, rows: R(`
        .G...........
        .GG..........
        ..aAAAAa.....
        .aAAZZAAAa...
        .aAZAAAAAAa..
        .aAZAAAAAAAa.
        ..aAAAAAAAAAa
        ...GGGGGGGGGG
        ...aAa.......
        ...aAa.......
        ....a........
      `),
    },
    // ...an officer's: a leaf of gold standing up off the back of it for a crest (Z: its vein, catching the light)
    elfCrest: {
      dx: -2, dy: -9, open: true, rows: R(`
        ..GG..........
        .GZG..........
        .GZG..........
        ..GZG.........
        ..GZGG........
        ...GaAAAAa....
        ..aAAAZZAAAa..
        ..aAAZAAAAAAa.
        ..aAAZAAAAAAAa
        ...aAAAAAAAAAA
        ....GGGGGGGGGG
        ....aAa.......
        ....aAa.......
        .....a........
      `),
    },
    // ...a recruit's: round, plain, a size too big (down over the brow), a little gold leaf on the front
    elfCap: {
      dx: -2, dy: -4, open: true, rows: R(`
        .....aAAAAa....
        ...aAAZZAAAAa..
        ..aAAZAAAAAAAa.
        ..aAZAAAAAAAAAa
        ..aAAAAAAAAAGAa
        .aGGGGGGGGGGGGG
      `),
    },
    // a thin gold circlet across the brow (G), a stone set in it at the front (Z: hatColor's light)
    circlet: {
      dx: 1, dy: 2, rows: R(`
        .GGGGGGGGZ
      `),
    },
    // (the elven princess) a circlet of little leaves (G), a stone at the front of it (Z); her hair's out from under it
    leafCirclet: {
      dx: 0, dy: 1, open: true, rows: R(`
        ..G..G..GG..
        ...GG.GG.GZG
      `),
    },
    // flowers in the hair: a crown of them (Z, A: two colours of petals; G: their leaves)
    flowerCrown: {
      dx: 0, dy: -2, rows: R(`
        ...ZG.AZA.G.
        ..ZaZGAaAGZ.
        .G.Z.G.A.ZaZ
      `),
    },
    // a little cap with a leaf for a stalk (a kid's)
    leafCap: {
      dx: 0, dy: -4, rows: R(`
        ......GG....
        .....GaAA...
        ...aAAZAAAa.
        ..aAZAAAAAAa
        .aaaaaaaaaaaa
      `),
    },
  };

  // (the elven kingdom) an elf's ear (app.elf): long and pointed, up and back off the side of the head, out through
  // the hair; a kid's is shorter ('short'); and both, seen from the front (the head turned toward you)
  const ELF_EAR = { dx: -2, dy: 1, rows: R(`
    L.....
    sS....
    .sS...
    ..sS..
    ..skS.
    ...skS
    ....s.
  `) };
  const ELF_EAR_SHORT = { dx: -1, dy: 2, rows: R(`
    L....
    sS...
    .skS.
    ..skS
    ...s.
  `) };
  const ELF_EARS_FRONT = { dx: -2, dy: 2, rows: R(`
    L.............L
    sS...........Ss
    .sS.........Ss.
    ..s.........s..
  `) };

  // Masks: worn over the face, under whatever's on your head. { dx, dy, rows, map } relative to the head box.
  //   sun: a rusty iron faceplate with a dark slit of glass to see through, a filter can at the mouth, and a
  //        strap round the back of the head. M/N/m plate (base, lit, dark), r/R rust, V glass, v its glint,
  //        T/t strap, B a rivet.
  const MASKS = {
    sun: {
      dx: 0, dy: 2, rows: R(`
        .....NNMMMm.
        TTTTTMMrMMMm
        tttttMVVVvMm
        .....MVVVVMm
        .....MMMRMMm
        .....mMrMMBM
        ......mMMMMm
        .......mmmm.
      `),
      // (from the front, the head turned toward you: a pane over each eye, the filter can under them, the strap both sides)
      front: R(`
        ..NNNMMMm...
        TNMMMMMMrMT.
        tMVVvMVVvMt.
        .MVVVMVVVm..
        .MMMMMMMMm..
        .mRmBBBmMm..
        ..mMmmmMm...
        ...mmmmm....
      `),
      map: { M: '#8f6a50', N: '#c09a78', m: '#5c4032', r: '#cc6a2c', R: '#8e3f1c', V: '#1d1a26', v: '#8fd8ee', T: '#5a4030', t: '#3a281e', B: '#e0c8a4' },
    },
    // (the spies) a black cloth over the nose and mouth, tied behind: a fold or two in it. M cloth, N the light on it, m its folds
    cloth: {
      dx: 0, dy: 5, rows: R(`
        ...........M
        ....mMMMMMMN
        ...mMMMMMMMN
        ...mMMmMMMM.
        ...mMMMmMMm.
        ....mmMMMm..
        ......mm....
      `),
      map: { M: '#2a2a35', N: '#45455a', m: '#16161e' },
    },
  };

  // Facial hair overlays, relative to head box.
  const FACIAL = {
    mustache: { dx: 7, dy: 7, rows: R('hHHHH') },
    bigmustache: { dx: 6, dy: 7, rows: R(`
      .hHHHHH
      hHh..hH
    `) },
    beard: { dx: 2, dy: 6, rows: R(`
      hh.......
      hHH..hHHH
      hHHHHHHHH
      .hHHHHHH.
      ..hHHHh..
    `) },
    goatee: { dx: 8, dy: 8, rows: R(`
      .Hh
      hH.
    `) },
    // (the elven kingdom's big guard) a short beard along the jaw and under the chin, the mouth clear of it
    jaw: { dx: 2, dy: 8, rows: R(`
      hh.......
      .hH....Hh
      ..hHHHHh.
    `) },
    stubble: { dx: 5, dy: 8, rows: R(`
      ..h.h.
      .h...h
    `) },
  };

  // the blanket in your hands, its check drawn in: L/R/d wool (lit, base, shadow), D/K its bands (and where they
  // cross), f its fringe
  const BLANKET_ITEM = { L: '#dc6450', R: '#c8423c', d: '#9a2c30', D: '#6e2232', K: '#4a1424', f: '#f2dc9a' };

  // Held items. anchor = grip point in the template.
  const ITEMS = {
    // the sun mask, in your hand (MASKS.sun, seen face-on)
    sunMask: { ax: 0, ay: 3, rows: R(`
      .NMMm.
      MVVvMm
      MVVVMm
      MMrMMm
      .mMBm.
      ..mm..
    `), map: MASKS.sun.map },
    // the blanket (the frostlands), before it's round you: folded up small, out of a pocket it can't have fitted in;
    // shaken out, hanging from your hand by a corner; and swung up over your head to come down round you
    blanketFolded: { ax: 0, ay: 2, rows: R(`
      LLLDLLLD
      RRRDRRRD
      DDDKDDDK
      RRRDRRRD
      dddKdddK
    `), map: BLANKET_ITEM },
    blanketOpen: { ax: 1, ay: 0, rows: R(`
      LLLDLLLDL
      RRRDRRRDR
      RRRDRRRDR
      DDDKDDDKD
      RRRDRRRDR
      RRRDRRRDR
      RRRDRRRDR
      DDDKDDDKD
      RRRDRRRDR
      RRRDRRRDR
      RRRDRRRDR
      DDDKDDDKD
      dddDdddDd
      f.f.f.f.f
    `), map: BLANKET_ITEM },
    blanketSwing: { ax: 9, ay: 1, rows: R(`
      ....LLLDLL
      .LLLRRRDRR
      LRRDRRRDRR
      dDDKDDDKD.
      .ddDdddd..
      ...ffff...
    `), map: BLANKET_ITEM },
    // a snowball, packed in your hand (out in the white at the end of the frostlands: what'll bring the black soul down)
    snowball: { ax: 2, ay: 3, rows: R(`
      .ooo.
      oWWwo
      oWwwo
      owwdo
      .ooo.
    `), map: { o: '#6f82ae', W: '#ffffff', w: '#d6e0f0', d: '#a4b4d2' } },
    // a fistful of arrows, held up to count (the forest): not a lot of them
    arrows: { ax: 2, ay: 5, rows: R(`
      h...h
      s.h.s
      s.s.s
      .sss.
      .sSs.
      .sss.
      .s.s.
      f.s.f
      f.f.f
    `), map: { h: '#c8d2de', s: '#c9a06a', S: '#8a5a36', f: '#e4e8ee' } },
    // handcuffs, on (your hands behind your back): the near one, round your wrist, and the links to the other
    cuffs: { ax: 2, ay: 1, rows: R(`
      .XZ.
      XxXZ
      X.cX
      .Xc.
      ..c.
    `), map: { X: '#3c4454', x: '#1e2430', Z: '#e4be4e', c: '#5a6474' } },
    // the wall-climbing claws, held up: three hooked blades on a strap
    climbingClaws: { ax: 1, ay: 4, rows: R(`
      k.k.k
      K.K.K
      KKKKK
      sSSSs
      .sSs.
    `), map: { k: '#e8eef4', K: '#8a96a4', S: '#5a3a2a', s: '#3e2618' } },
    // the strange key, held up to look at
    strangeKey: { ax: 1, ay: 2, rows: R(`
      .bb....
      bgBb...
      bBBkkkk
      .bb.k.k
    `), map: { b: '#6a4a2a', B: '#b08048', g: '#d6abff', k: '#d0a058' } },
    mug: { ax: 0, ay: 2, rows: R(`
      .WWWW
      gAAAAg
      gAZAAg
      .AAAA.
      .gggg.
    `), map: { W: '#f4efe0', A: '#d9962e', Z: '#f0c25a', g: '#9c6a36' } },
    glass: { ax: 0, ay: 2, rows: R(`
      g..g
      gWWg
      gAAg
      .gg.
    `), map: { g: '#bfd8de', W: '#e9f4f6', A: '#c7653a' } },
    bottle: { ax: 1, ay: 3, rows: R(`
      .c.
      .g.
      gGg
      gZg
      gGg
      gGg
      .g.
    `), map: { c: '#8a5a36', g: '#2c5a34', G: '#3f7f48', Z: '#9fd09a' } },
    rag: { ax: 1, ay: 0, rows: R(`
      WWW
      WwW
      .w.
    `), map: { W: '#e8e2d2', w: '#b9b19c' } },
    cards: { ax: 0, ay: 2, rows: R(`
      .WW
      WWr
      WWW
    `), map: { W: '#f4efe0', r: '#c0392b' } },
    hammerUp: { ax: 1, ay: 5, rows: R(`
      XXXX
      XxxX
      .w..
      .w..
      .w..
      .w..
    `), map: { X: '#7c8494', x: '#5a6170', w: '#7a5134' } },
    hammerDown: { ax: 0, ay: 1, rows: R(`
      .....XX
      wwwwwXX
      .....Xx
      .....xx
    `), map: { X: '#7c8494', x: '#5a6170', w: '#7a5134' } },
    book: { ax: 0, ay: 2, rows: R(`
      RRRRR
      RWWWW
      RWWWW
      RRRRR
    `), map: { R: '#7a2f3a', W: '#efe6cf' } },
    bread: { ax: 1, ay: 1, rows: R(`
      .BBBB.
      BZBZBB
      .bbbb.
    `), map: { B: '#c98a3d', Z: '#ecc276', b: '#8d5a26' } },
    canteen: { ax: 1, ay: 0, rows: R(`
      .c.
      GGG
      GZG
      GGG
      .G.
    `), map: { c: '#45291c', G: '#7d8a4a', Z: '#a9b56b' } },
    lute: { ax: 2, ay: 3, rows: R(`
      ..........kk
      .........kk.
      ...BBB..k...
      ..BBZBBk....
      .BBBoBBB....
      .BBBBBB.....
      ..BBBB......
    `), map: { B: '#b0743a', Z: '#e1ad6a', o: '#3a2418', k: '#5e3a24' } },
    spear: { ax: 1, ay: 9, rows: R(`
      .X.
      XZX
      .X.
      .w.
      .w.
      .w.
      .w.
      .w.
      .w.
      .w.
      .w.
      .w.
      .w.
      .w.
      .w.
      .w.
    `), map: { X: '#9aa4b4', Z: '#e1e7ee', w: '#7a5134' } },
    apple: { ax: 0, ay: 1, rows: R(`
      .g.
      RRR
      RZR
      .R.
    `), map: { g: '#3f7f48', R: '#c0392b', Z: '#f08070' } },
    ladle: { ax: 0, ay: 0, rows: R(`
      w...
      .w..
      ..w.
      ..XX
    `), map: { w: '#7a5134', X: '#9aa4b4' } },
    broom: { ax: 1, ay: 4, rows: R(`
      .w.
      .w.
      .w.
      .w.
      .w.
      .w.
      .w.
      .w.
      YYY
      YyYY
      YyYyY
    `), map: { w: '#7a5134', Y: '#d8b25a', y: '#a8843a' } },
    tray: { ax: 3, ay: 1, rows: R(`
      .A..A.
      XXXXXXX
    `), map: { A: '#d9962e', X: '#9aa4b4' } },
    pipe: { ax: 0, ay: 0, rows: R(`
      w....
      .wwBB
      ...BB
    `), map: { w: '#45291c', B: '#6b4128' } },
    sword: { ax: 2, ay: 12, rows: R(`
      ..Z..
      .ZXx.
      .ZXx.
      .ZXx.
      .ZXx.
      .ZXx.
      .ZXx.
      .ZXx.
      .ZXx.
      ..X..
      GGGGG
      ..w..
      ..w..
      ..g..
    `), map: { Z: '#eef3f8', X: '#b8c2d0', x: '#7c8494', G: '#e4b43c', w: '#6b4128', g: '#e4b43c' } },
    bow: { ax: 1, ay: 5, rows: R(`
      .ww...
      w..s..
      w...s.
      w...s.
      w....s
      w....s
      w...s.
      w...s.
      w..s..
      .ww...
    `), map: { w: '#8a5a36', s: '#e6dbc1' } },
    // (the elven kingdom's townsfolk) an old elf's cane; a basket on the arm; a bunch of flowers
    cane: { ax: 1, ay: 0, rows: R(`
      .ww
      w.w
      ..w
      ..w
      ..w
      ..w
      ..w
      ..w
      ..w
      ..w
      ..w
      ..k
    `), map: { w: '#8a6a44', k: '#4a3626' } },
    basket: { ax: 2, ay: 1, rows: R(`
      .h..h.
      hhhhhh
      BbBbBb
      bBbBbB
      .BbBb.
    `), map: { h: '#7a5a3c', B: '#d0a060', b: '#9a6c3a' } },
    flowers: { ax: 1, ay: 3, rows: R(`
      P.Y.P
      .PgY.
      ..g..
      ..g..
    `), map: { P: '#f27aa2', Y: '#ffe27a', g: '#3f8f48' } },
    staff: { ax: 1, ay: 6, rows: R(`
      .O.
      OZO
      .O.
      kwk
      .w.
      .w.
      .w.
      .w.
      .w.
      .w.
      .w.
      .w.
      .w.
      .w.
      .w.
    `), map: { O: '#9b6bff', Z: '#e9dcff', k: '#e4b43c', w: '#6b4128' } },
  };

  // --- palettes ----------------------------------------------------------------

  // the winter coat's colours (app.winterCoat): a mustard shell, cream fur at the hood, the cuffs and the hem
  const COAT = { shell: '#c8942e', fur: '#f2ead8' };

  // the blanket's colours (app.blanket: true for these, or { wool, band } of its own)
  const BLANKET = { wool: '#c8423c', band: '#6e2232', line: '#f2dc9a' };
  const blanketOf = (app) => (app.blanket && app.blanket !== true ? Object.assign({}, BLANKET, app.blanket) : BLANKET);

  function resolvePalette(app) {
    const skin = Color.ramp(app.skin, 2, 1, 0.09);
    const hair = Color.ramp(app.hair, 1, 1, 0.1);
    const top = Color.ramp(app.top, 2, 1, 0.09);
    const top2 = Color.ramp(app.top2 || app.top, 2, 1, 0.09);
    const bottom = Color.ramp(app.bottom, 2, 1, 0.08);
    const shoes = Color.ramp(app.shoes, 1, 1, 0.1);
    const hat = Color.ramp(app.hatColor || '#6b4128', 1, 1, 0.1);
    const ints = (arr) => arr.map(C);
    return {
      skin: ints(skin), hair: ints(hair), top: ints(top), top2: ints(top2),
      bottom: ints(bottom), shoes: ints(shoes), hat: ints(hat),
      hatBand: C(app.hatBand || '#2a2326'),
      eye: C(app.eyeColor || '#1b1420'),
      mouth: C(Color.mix(app.skin, '#2a1418', 0.55)),
      belt: C(app.belt || '#3d2418'),
      buckle: C('#e4b43c'),
      blush: C(Color.mix(app.skin, '#e0607a', 0.35)),
      cloak: app.cloak ? ints(Color.ramp(app.cloak.color, 2, 2, 0.07)) : null,
      lining: app.cloak ? ints(Color.ramp(app.cloak.lining || '#b5261f', 1, 1, 0.1)) : null,
      crown: app.cloak && app.cloak.crown ? ints(Color.ramp(app.cloak.crown, 1, 2, 0.1)) : null,
      // the blanket: its wool, the dark bands of its check, and the rolled edge round the neck (a ramp of its own,
      // so the check doesn't go over it)
      blanket: app.blanket ? ints(Color.ramp(blanketOf(app).wool, 2, 2, 0.08)) : null,
      blanketBand: app.blanket ? ints(Color.ramp(blanketOf(app).band, 1, 2, 0.08)) : null,
      blanketRoll: app.blanket ? ints(Color.ramp(Color.mix(blanketOf(app).wool, '#ffffff', 0.06), 1, 1, 0.1)) : null,
      // the winter coat: its padded shell, and the fur round its edges
      coat: app.winterCoat ? ints(Color.ramp(COAT.shell, 2, 2, 0.08)) : null,
      fur: app.winterCoat ? ints(Color.ramp(COAT.fur, 1, 1, 0.07)) : null,
      // (vuka) the cord tying her hair up, the red of the under-collar, the hakama's white ties, the bandage, the scar
      cord: app.cord ? C(app.cord) : null,
      collar: app.collar ? C(app.collar) : null,
      himo: app.himo ? C(app.himo) : null,
      bandage: app.bandage ? ints(Color.ramp(app.bandage, 1, 1, 0.1)) : null,
      scar: app.scar ? C(app.scar) : null,
      cuffs: app.cuffs ? ['#30364a', '#4a5264', '#7a849a'].map(C) : null,
      // (the elven kingdom) the gold edging on a guard's plate, and its pauldron's
      trim: app.trim ? ints(Color.ramp(app.trim, 1, 1, 0.12)) : null,
    };
  }

  // Template maps per palette.
  function headMap(pal) {
    return { S: pal.skin[2], s: pal.skin[1], k: pal.skin[0], L: pal.skin[3] };
  }
  function hairMap(pal) {
    return { H: pal.hair[1], h: pal.hair[0], J: pal.hair[2], R: pal.cord || pal.hair[1] };
  }
  function hatMap(pal) {
    return { A: pal.hat[1], a: pal.hat[0], Z: pal.hat[2], G: pal.hatBand };
  }

  // --- poses -------------------------------------------------------------------

  function basePose(b) {
    return {
      ux: 0, uy: 0, headDx: 0, headDy: 0,
      legs: {
        back: { knee: [b.cx - 1, b.kneeY], ankle: [b.cx - 1, b.groundY - 1] },
        front: { knee: [b.cx + 1, b.kneeY], ankle: [b.cx + 1, b.groundY - 1] },
      },
      arms: {
        back: { elbow: [b.cx - 1, b.shoulderY + 4], hand: [b.cx - 1, b.shoulderY + 7] },
        front: { elbow: [b.cx, b.shoulderY + 4], hand: [b.cx + 1, b.shoulderY + 7] },
      },
      eyes: 'open',
      mouth: 'closed',
      item: null,
      backItem: null,
    };
  }

  /** Seated pose: hips on a seat at cell row `seatY`. */
  function seated(b, seatY, footY) {
    const p = basePose(b);
    p.uy = seatY - b.hipY;
    const knee = Math.round(b.cx + 4 * (b.stride < 0.8 ? 0.75 : 1));
    const ankleY = Math.min(b.groundY - 1, footY || b.groundY - 1);
    p.legs.front = { knee: [knee + 1, seatY], ankle: [knee + 1, ankleY] };
    p.legs.back = { knee: [knee, seatY + 1], ankle: [knee - 1, ankleY] };
    return p;
  }

  function walkPose(b, i, n, opts = {}) {
    const p = basePose(b);
    const ph = (i / n) * TAU;
    const stride = (opts.stride || 3.5) * b.stride;
    const liftAmt = opts.lift || 2.2;
    const fx = Math.round(stride * Math.sin(ph));
    const bx = Math.round(stride * Math.sin(ph + Math.PI));
    const fl = Math.max(0, Math.round(liftAmt * Math.cos(ph)));
    const bl = Math.max(0, Math.round(liftAmt * Math.cos(ph + Math.PI)));
    p.legs.front.ankle = [b.cx + 1 + fx, b.groundY - 1 - fl];
    p.legs.back.ankle = [b.cx - 1 + bx, b.groundY - 1 - bl];
    p.legs.front.knee = [b.cx + 1 + Math.round(fx / 2 + fl * 0.9), b.kneeY - Math.round(fl * 0.6)];
    p.legs.back.knee = [b.cx - 1 + Math.round(bx / 2 + bl * 0.9), b.kneeY - Math.round(bl * 0.6)];
    p.uy = Math.abs(Math.sin(ph)) < 0.5 ? -1 : 0;
    const swing = Math.sin(ph) * (opts.armSwing === undefined ? 1 : opts.armSwing);
    p.arms.front.elbow = [b.cx - Math.round(swing * 1.5), b.shoulderY + 4];
    p.arms.front.hand = [b.cx + 1 - Math.round(swing * 3), b.shoulderY + 7 - (Math.abs(swing) > 0.7 ? 1 : 0)];
    p.arms.back.elbow = [b.cx - 1 + Math.round(swing * 1.5), b.shoulderY + 4];
    p.arms.back.hand = [b.cx - 1 + Math.round(swing * 3), b.shoulderY + 7 - (Math.abs(swing) > 0.7 ? 1 : 0)];
    return p;
  }

  function runPose(b, i, n) {
    const p = basePose(b);
    const ph = (i / n) * TAU;
    const stride = 5 * b.stride;
    const fx = Math.round(stride * Math.sin(ph));
    const bx = Math.round(stride * Math.sin(ph + Math.PI));
    // swing phase lifts the foot high; trailing foot kicks back
    const lift = (s, c) => Math.max(0, Math.round(4 * c + (s < -0.2 && c > -0.3 ? 2 : 0)));
    const fl = lift(Math.sin(ph), Math.cos(ph));
    const bl = lift(Math.sin(ph + Math.PI), Math.cos(ph + Math.PI));
    p.ux = 1;
    p.legs.front.ankle = [b.cx + 2 + fx, b.groundY - 1 - fl];
    p.legs.back.ankle = [b.cx + bx, b.groundY - 1 - bl];
    p.legs.front.knee = [b.cx + 2 + Math.round(fx * 0.55 + fl * 0.9), b.kneeY - 1 - Math.round(fl * 0.6)];
    p.legs.back.knee = [b.cx + Math.round(bx * 0.55 + bl * 0.9), b.kneeY - 1 - Math.round(bl * 0.6)];
    p.uy = Math.round(-1 - Math.abs(Math.cos(ph * 2)) * 0.9);
    const s = -Math.sin(ph);
    p.arms.front.elbow = [b.cx + Math.round(s * 3), b.shoulderY + 4];
    p.arms.front.hand = [b.cx + Math.round(s * 3) + 3, b.shoulderY + 3 - Math.round(Math.max(0, s) * 2)];
    p.arms.back.elbow = [b.cx - 1 - Math.round(s * 3), b.shoulderY + 4];
    p.arms.back.hand = [b.cx - 1 - Math.round(s * 3) + 3, b.shoulderY + 3 - Math.round(Math.max(0, -s) * 2)];
    p.mouth = 'open';
    return p;
  }

  // Animation library: name -> { frames, fps, pose(i, n, build) }.
  const ANIMS = {
    idle: {
      frames: 4, fps: 1.6,
      pose: (i, n, b) => {
        const p = basePose(b);
        p.uy = i >= 2 ? -1 : 0;
        p.legs.front.knee[1] += p.uy;
        p.legs.back.knee[1] += p.uy;
        return p;
      },
    },
    talk: {
      frames: 4, fps: 6,
      pose: (i, n, b) => {
        const p = basePose(b);
        p.mouth = i % 2 ? 'open' : 'closed';
        if (i >= 2) {
          p.arms.front.elbow = [b.cx + 2, b.shoulderY + 4];
          p.arms.front.hand = [b.cx + 5, b.shoulderY + 3 - (i === 3 ? 1 : 0)];
        }
        return p;
      },
    },
    walk: { frames: 8, fps: 10, pose: (i, n, b) => walkPose(b, i, n) },
    trudge: {
      frames: 8, fps: 5.5,
      pose: (i, n, b) => {
        const p = walkPose(b, i, n, { stride: 2.6, lift: 1.4, armSwing: 0.5 });
        p.ux = 1;
        p.headDy = 1;
        p.uy += 1;
        p.eyes = 'half';
        p.mouth = i % 4 < 2 ? 'open' : 'tongue';
        return p;
      },
    },
    run: { frames: 8, fps: 15, pose: (i, n, b) => runPose(b, i, n) },
    sit: {
      frames: 4, fps: 1.6,
      pose: (i, n, b) => {
        const p = seated(b, b.hipY + 3);
        if (i >= 2) p.uy -= 1;
        p.arms.front.elbow = [b.cx + 2, b.shoulderY + 5];
        p.arms.front.hand = [b.cx + 4, b.shoulderY + 7];
        return p;
      },
    },
    stool: {
      frames: 4, fps: 1.6,
      pose: (i, n, b) => {
        const p = seated(b, b.hipY - 2, b.groundY - 5);
        if (i >= 2) p.uy -= 1;
        p.arms.front.elbow = [b.cx + 2, b.shoulderY + 5];
        p.arms.front.hand = [b.cx + 5, b.shoulderY + 5];
        return p;
      },
    },
    stoolDrink: {
      frames: 6, fps: 3,
      pose: (i, n, b) => {
        const p = seated(b, b.hipY - 2, b.groundY - 5);
        const up = i >= 2 && i <= 4;
        p.arms.front.elbow = up ? [b.cx + 3, b.shoulderY + 2] : [b.cx + 2, b.shoulderY + 5];
        p.arms.front.hand = up ? [b.cx + 5, b.shoulderY - 3] : [b.cx + 5, b.shoulderY + 5];
        p.item = 'mug';
        if (up) {
          p.headDx = -1;
          p.eyes = 'closed';
        }
        return p;
      },
    },
    drink: {
      frames: 6, fps: 3,
      pose: (i, n, b) => {
        const p = basePose(b);
        const up = i >= 2 && i <= 4;
        p.arms.front.elbow = up ? [b.cx + 3, b.shoulderY + 2] : [b.cx + 1, b.shoulderY + 4];
        p.arms.front.hand = up ? [b.cx + 5, b.shoulderY - 3] : [b.cx + 3, b.shoulderY + 6];
        p.item = 'mug';
        if (up) {
          p.headDx = -1;
          p.eyes = 'closed';
        }
        return p;
      },
    },
    wipe: {
      frames: 4, fps: 6,
      pose: (i, n, b) => {
        const p = basePose(b);
        const path = [[4, 5], [5, 6], [4, 7], [3, 6]];
        p.arms.front.elbow = [b.cx + 2, b.shoulderY + 4];
        p.arms.front.hand = [b.cx + path[i][0], b.shoulderY + path[i][1]];
        p.arms.back.elbow = [b.cx + 1, b.shoulderY + 4];
        p.arms.back.hand = [b.cx + 3, b.shoulderY + 6];
        p.item = 'glass';
        return p;
      },
    },
    slide: {
      frames: 3, fps: 8,
      pose: (i, n, b) => {
        const p = basePose(b);
        const reach = [3, 7, 8][i];
        p.ux = i > 0 ? 1 : 0;
        p.arms.front.elbow = [b.cx + Math.round(reach / 2), b.shoulderY + 5];
        p.arms.front.hand = [b.cx + reach, b.shoulderY + 7];
        return p;
      },
    },
    piano: {
      frames: 4, fps: 6,
      pose: (i, n, b) => {
        const p = seated(b, b.hipY + 2);
        p.headDy = i % 2;
        p.arms.front.elbow = [b.cx + 3, b.shoulderY + 4];
        p.arms.front.hand = [b.cx + 6, b.shoulderY + 4 + (i % 2)];
        p.arms.back.elbow = [b.cx + 2, b.shoulderY + 4];
        p.arms.back.hand = [b.cx + 5, b.shoulderY + 5 - (i % 2)];
        return p;
      },
    },
    cards: {
      frames: 4, fps: 1.5,
      pose: (i, n, b) => {
        const p = seated(b, b.hipY + 2);
        p.arms.front.elbow = [b.cx + 2, b.shoulderY + 4];
        p.arms.front.hand = [b.cx + 4, b.shoulderY + 3];
        p.arms.back.elbow = [b.cx + 1, b.shoulderY + 4];
        p.arms.back.hand = [b.cx + 3, b.shoulderY + 4];
        p.item = 'cards';
        if (i >= 2) p.uy -= 1;
        return p;
      },
    },
    slam: {
      frames: 4, fps: 7,
      pose: (i, n, b) => {
        const p = seated(b, b.hipY + 2);
        const poses = [[[3, 4], [4, 3]], [[3, 0], [3, -4]], [[4, 3], [7, 5]], [[4, 3], [7, 5]]];
        p.arms.front.elbow = [b.cx + poses[i][0][0], b.shoulderY + poses[i][0][1]];
        p.arms.front.hand = [b.cx + poses[i][1][0], b.shoulderY + poses[i][1][1]];
        p.mouth = i >= 2 ? 'open' : 'closed';
        p.eyes = i >= 1 ? 'wide' : 'open';
        return p;
      },
    },
    sleepTable: {
      frames: 2, fps: 0.8,
      pose: (i, n, b) => {
        const p = seated(b, b.hipY + 2);
        p.ux = 3;
        p.uy += 3 + i;
        p.headDy = 2;
        p.eyes = 'closed';
        p.mouth = i ? 'open' : 'closed';
        p.arms.front.elbow = [b.cx + 4, b.shoulderY + 4];
        p.arms.front.hand = [b.cx + 7, b.shoulderY + 3];
        return p;
      },
    },
    hammer: {
      frames: 4, fps: 5,
      pose: (i, n, b) => {
        const p = basePose(b);
        const k = [[[3, 4], [5, 6], 'hammerDown'], [[2, 1], [3, -2], 'hammerUp'], [[1, -1], [1, -5], 'hammerUp'], [[3, 3], [6, 5], 'hammerDown']][i];
        p.arms.front.elbow = [b.cx + k[0][0], b.shoulderY + k[0][1]];
        p.arms.front.hand = [b.cx + k[1][0], b.shoulderY + k[1][1]];
        p.item = k[2];
        p.ux = i === 3 ? 1 : 0;
        return p;
      },
    },
    knead: {
      frames: 4, fps: 4,
      pose: (i, n, b) => {
        const p = basePose(b);
        const d = [0, 1, 2, 1][i];
        p.ux = d > 1 ? 1 : 0;
        p.arms.front.elbow = [b.cx + 2, b.shoulderY + 4];
        p.arms.front.hand = [b.cx + 5, b.shoulderY + 5 + d];
        p.arms.back.elbow = [b.cx + 1, b.shoulderY + 4];
        p.arms.back.hand = [b.cx + 4, b.shoulderY + 5 + d];
        return p;
      },
    },
    stir: {
      frames: 4, fps: 4,
      pose: (i, n, b) => {
        const p = basePose(b);
        const path = [[5, 5], [6, 6], [5, 7], [4, 6]];
        p.arms.front.elbow = [b.cx + 2, b.shoulderY + 4];
        p.arms.front.hand = [b.cx + path[i][0], b.shoulderY + path[i][1]];
        p.item = 'ladle';
        return p;
      },
    },
    read: {
      frames: 4, fps: 1,
      pose: (i, n, b) => {
        const p = basePose(b);
        p.headDy = 1;
        p.arms.front.elbow = [b.cx + 2, b.shoulderY + 5];
        p.arms.front.hand = [b.cx + 4, b.shoulderY + 4];
        p.arms.back.elbow = [b.cx + 1, b.shoulderY + 5];
        p.arms.back.hand = [b.cx + 3, b.shoulderY + 5];
        p.item = 'book';
        p.eyes = i === 3 ? 'closed' : 'half';
        return p;
      },
    },
    sweep: {
      frames: 4, fps: 4,
      pose: (i, n, b) => {
        const p = basePose(b);
        const sx = [0, 1, 2, 1][i];
        p.arms.front.elbow = [b.cx + 1 + sx, b.shoulderY + 4];
        p.arms.front.hand = [b.cx + 2 + sx, b.shoulderY + 6];
        p.arms.back.elbow = [b.cx + sx, b.shoulderY + 3];
        p.arms.back.hand = [b.cx + 2 + sx, b.shoulderY + 3];
        p.item = 'broom';
        return p;
      },
    },
    wave: {
      frames: 4, fps: 7,
      pose: (i, n, b) => {
        const p = basePose(b);
        p.arms.front.elbow = [b.cx + 2, b.shoulderY];
        p.arms.front.hand = [b.cx + 2 + (i % 2), b.shoulderY - 5];
        p.mouth = 'smile';
        return p;
      },
    },
    cheer: {
      frames: 2, fps: 6,
      pose: (i, n, b) => {
        const p = basePose(b);
        p.uy = -i;
        p.arms.front.elbow = [b.cx + 2, b.shoulderY - 1];
        p.arms.front.hand = [b.cx + 3, b.shoulderY - 6];
        p.arms.back.elbow = [b.cx - 2, b.shoulderY - 1];
        p.arms.back.hand = [b.cx - 2, b.shoulderY - 6];
        p.mouth = 'open';
        return p;
      },
    },
    shrug: {
      frames: 1, fps: 1,
      pose: (i, n, b) => {
        const p = basePose(b);
        p.arms.front.elbow = [b.cx + 2, b.shoulderY + 4];
        p.arms.front.hand = [b.cx + 4, b.shoulderY + 1];
        p.arms.back.elbow = [b.cx - 2, b.shoulderY + 4];
        p.arms.back.hand = [b.cx - 3, b.shoulderY + 1];
        p.mouth = 'frown';
        return p;
      },
    },
    point: {
      frames: 1, fps: 1,
      pose: (i, n, b) => {
        const p = basePose(b);
        p.arms.front.elbow = [b.cx + 3, b.shoulderY + 2];
        p.arms.front.hand = [b.cx + 7, b.shoulderY + 1];
        p.mouth = 'open';
        return p;
      },
    },
    canteen: {
      frames: 4, fps: 5,
      pose: (i, n, b) => {
        const p = basePose(b);
        p.headDx = -1;
        p.arms.front.elbow = [b.cx + 3, b.shoulderY];
        p.arms.front.hand = [b.cx + 4, b.shoulderY - 5 - (i % 2)];
        p.item = 'canteen';
        p.mouth = 'open';
        p.eyes = 'half';
        return p;
      },
    },
    wipeBrow: {
      frames: 2, fps: 3,
      pose: (i, n, b) => {
        const p = basePose(b);
        p.headDy = 1;
        p.arms.front.elbow = [b.cx + 3, b.shoulderY + 1];
        p.arms.front.hand = [b.cx + 4 - i, b.shoulderY - 9];
        p.eyes = 'closed';
        p.mouth = 'open';
        return p;
      },
    },
    lute: {
      frames: 4, fps: 6,
      pose: (i, n, b) => {
        const p = basePose(b);
        p.arms.back.elbow = [b.cx + 2, b.shoulderY + 3];
        p.arms.back.hand = [b.cx + 5, b.shoulderY + 2];
        p.arms.front.elbow = [b.cx + 1, b.shoulderY + 5];
        p.arms.front.hand = [b.cx + 2, b.shoulderY + 6 + (i % 2)];
        p.item = 'lute';
        p.headDy = i < 2 ? 0 : 1;
        p.mouth = i % 2 ? 'open' : 'smile';
        return p;
      },
    },
    guard: {
      frames: 4, fps: 1.4,
      pose: (i, n, b) => {
        const p = basePose(b);
        p.uy = i >= 2 ? -1 : 0;
        p.arms.front.elbow = [b.cx + 2, b.shoulderY + 4];
        p.arms.front.hand = [b.cx + 3, b.shoulderY + 5];
        p.item = 'spear';
        return p;
      },
    },
    guardWalk: {
      frames: 8, fps: 8,
      pose: (i, n, b) => {
        const p = walkPose(b, i, n, { stride: 3 });
        p.arms.front.elbow = [b.cx + 2, b.shoulderY + 4];
        p.arms.front.hand = [b.cx + 3, b.shoulderY + 5];
        p.item = 'spear';
        return p;
      },
    },
    yawn: {
      frames: 2, fps: 1.5,
      pose: (i, n, b) => {
        const p = basePose(b);
        p.headDx = -1;
        p.eyes = 'closed';
        p.mouth = 'open';
        p.arms.front.elbow = [b.cx + 2, b.shoulderY + 1];
        p.arms.front.hand = [b.cx + 4, b.shoulderY - 3 + i];
        return p;
      },
    },
    carry: {
      frames: 8, fps: 9,
      pose: (i, n, b) => {
        const p = walkPose(b, i, n, { stride: 3 });
        p.arms.front.elbow = [b.cx + 3, b.shoulderY + 3];
        p.arms.front.hand = [b.cx + 5, b.shoulderY + 1];
        p.item = 'tray';
        return p;
      },
    },
    heroFighter: {
      frames: 2, fps: 3,
      pose: (i, n, b) => {
        const p = basePose(b);
        p.uy = i;
        p.legs.front = { knee: [b.cx + 3, b.kneeY + i], ankle: [b.cx + 4, b.groundY - 1] };
        p.legs.back = { knee: [b.cx - 2, b.kneeY + i], ankle: [b.cx - 3, b.groundY - 1] };
        p.arms.front.elbow = [b.cx + 3, b.shoulderY + 4];
        p.arms.front.hand = [b.cx + 5, b.shoulderY];
        p.arms.back.elbow = [b.cx + 1, b.shoulderY + 4];
        p.arms.back.hand = [b.cx + 3, b.shoulderY + 1];
        p.mouth = 'frown';
        return p;
      },
    },
    heroSword: {
      frames: 2, fps: 2,
      pose: (i, n, b) => {
        const p = basePose(b);
        p.uy = i ? -1 : 0;
        p.legs.front = { knee: [b.cx + 3, b.kneeY], ankle: [b.cx + 4, b.groundY - 1] };
        p.arms.front.elbow = [b.cx + 3, b.shoulderY + 3];
        p.arms.front.hand = [b.cx + 4, b.shoulderY + 4];
        p.item = 'sword';
        p.mouth = 'smile';
        return p;
      },
    },
    heroArcher: {
      frames: 2, fps: 2,
      pose: (i, n, b) => {
        const p = basePose(b);
        p.arms.front.elbow = [b.cx + 4, b.shoulderY + 1];
        p.arms.front.hand = [b.cx + 7, b.shoulderY + 1];
        p.arms.back.elbow = [b.cx - 1, b.shoulderY + 1];
        p.arms.back.hand = [b.cx + 2 - i, b.shoulderY + 1];
        p.item = 'bow';
        p.eyes = 'half';
        return p;
      },
    },
    heroMage: {
      frames: 2, fps: 2,
      pose: (i, n, b) => {
        const p = basePose(b);
        p.uy = i ? -1 : 0;
        p.arms.front.elbow = [b.cx + 3, b.shoulderY + 2];
        p.arms.front.hand = [b.cx + 4, b.shoulderY + 2];
        p.item = 'staff';
        p.mouth = 'smile';
        return p;
      },
    },
    jump: {
      frames: 3, fps: 6,
      pose: (i, n, b) => {
        if (i === 1) {
          const p = basePose(b);
          p.legs.front = { knee: [b.cx + 4, b.kneeY - 3], ankle: [b.cx + 2, b.groundY - 3] };
          p.legs.back = { knee: [b.cx + 1, b.kneeY - 2], ankle: [b.cx - 3, b.groundY - 3] };
          p.arms.front.elbow = [b.cx + 2, b.shoulderY + 2];
          p.arms.front.hand = [b.cx + 4, b.shoulderY - 2];
          p.arms.back.elbow = [b.cx - 2, b.shoulderY + 2];
          p.arms.back.hand = [b.cx - 4, b.shoulderY - 1];
          p.mouth = 'open';
          p.eyes = 'wide';
          return p;
        }
        const p = basePose(b);
        p.uy = 2;
        p.legs.front.knee = [b.cx + 3, b.kneeY + 1];
        p.legs.back.knee = [b.cx + 1, b.kneeY + 1];
        p.arms.front.hand = [b.cx + 3, b.shoulderY + 6];
        return p;
      },
    },
  };

  // --- composition ----------------------------------------------------------------

  function drawTemplate(buf, def, map, ox, oy) {
    buf.template(def.rows, map, ox + def.dx, oy + def.dy);
  }

  /**
   * (app.hakama) a hakama's leg: wide and pleated, flaring out to its hem just over the foot (a tabi under it). Both
   * legs together make the skirt of it, standing; apart, it splits, the way they do.
   */
  function drawHakamaLeg(buf, b, hip, leg, cols, shoe, isFront) {
    const ax = leg.ankle[0], ay = leg.ankle[1];
    // the foot, under the hem
    buf.rect(ax - 1, ay, 4, 1, shoe[isFront ? 1 : 0]);
    buf.rect(ax - 1, ay + 1, 4, 1, shoe[0]);
    const pleat = [cols[0], cols[1], cols[0], cols[1], cols[2]];
    buf.limb(hip[0], hip[1], leg.knee[0], leg.knee[1], 4, pleat);
    buf.limb(leg.knee[0], leg.knee[1], ax, ay - 1, 5, pleat);
    // the hem: a little wider still, and darker
    buf.hline(ax - 2, ax + 3, ay - 1, cols[0]);
    buf.hline(ax - 2, ax + 2, ay - 2, cols[isFront ? 1 : 0]);
  }

  /**
   * (app.torn) the front arm's sleeve torn off at the shoulder (a ragged bit of it left), the arm bare under it; and
   * (app.bandage) its forearm bandaged, the hand left out of it.
   */
  function tornArm(buf, pal, shoulder, arm) {
    // the arm's pixels along a segment, as buf.limb lays a 2-wide one down
    const along = (x0, y0, x1, y1, from, to, paint) => {
      const dx = x1 - x0, dy = y1 - y0, steps = Math.max(Math.abs(dx), Math.abs(dy)), vertical = Math.abs(dy) >= Math.abs(dx);
      for (let i = 0; i <= steps; i++) {
        const t = steps ? i / steps : 0;
        if (t < from || t > to) continue;
        const px = Math.round(x0 + dx * t), py = Math.round(y0 + dy * t);
        for (let k = 0; k < 2; k++) paint(vertical ? px + k : px, vertical ? py : py + k, i, k);
      }
    };
    const Sk = pal.skin, e = arm.elbow, h = arm.hand;
    along(shoulder[0], shoulder[1], e[0], e[1], 0.35, 1, (x, y, i, k) => buf.set(x, y, Sk[k ? 2 : 1]));
    if (!pal.bandage) return;
    const Bd = pal.bandage;
    along(e[0], e[1], h[0], h[1], 0.15, 0.8, (x, y, i, k) => buf.set(x, y, i % 2 ? Bd[k ? 2 : 1] : Bd[k ? 1 : 0]));
  }

  function drawLeg(buf, b, hip, leg, cols, shoe, isFront) {
    const w = b.legW;
    buf.limb(hip[0], hip[1], leg.knee[0], leg.knee[1], w, cols);
    buf.limb(leg.knee[0], leg.knee[1], leg.ankle[0], leg.ankle[1], w, cols);
    // boot: lower part of the shin + foot pointing forward
    const ax = leg.ankle[0], ay = leg.ankle[1];
    const half = Math.floor((w - 1) / 2);
    buf.rect(ax - half, ay - 2, w, 2, shoe[1]);
    buf.rect(ax - half, ay, w + 2, 1, shoe[isFront ? 1 : 0]);
    buf.rect(ax - half, ay + 1, w + 2, 1, shoe[0]);
    if (isFront) buf.set(ax - half, ay - 2, shoe[2]);
  }

  function drawArm(buf, shoulder, arm, sleeve, skin, outline, shortSleeve, wraps) {
    // dark rim where the arm crosses the body, so it reads as separate
    const rim = (x0, y0, x1, y1) => {
      const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (let i = 0; i <= steps; i++) {
        const t = steps ? i / steps : 0;
        const x = Math.round(x0 + (x1 - x0) * t), y = Math.round(y0 + (y1 - y0) * t);
        for (const [dx, dy] of [[-1, 0], [2, 0], [0, -1], [1, 1]]) buf.paint(x + dx, y + dy, outline);
      }
    };
    rim(shoulder[0], shoulder[1], arm.elbow[0], arm.elbow[1]);
    rim(arm.elbow[0], arm.elbow[1], arm.hand[0], arm.hand[1]);
    buf.limb(shoulder[0], shoulder[1], arm.elbow[0], arm.elbow[1], 2, sleeve);
    if (wraps) {
      // bandaged forearm and fist: banded wraps
      buf.limb(arm.elbow[0], arm.elbow[1], arm.hand[0], arm.hand[1], 2, [wraps[1], wraps[2]]);
      const dx = arm.hand[0] - arm.elbow[0], dy = arm.hand[1] - arm.elbow[1];
      const steps = Math.max(Math.abs(dx), Math.abs(dy));
      for (let i = 1; i < steps; i += 2) buf.set(Math.round(arm.elbow[0] + (dx * i) / steps), Math.round(arm.elbow[1] + (dy * i) / steps), wraps[0]);
      buf.rect(arm.hand[0], arm.hand[1], 2, 2, wraps[1]);
      buf.set(arm.hand[0] + 1, arm.hand[1], wraps[2]);
      buf.set(arm.hand[0], arm.hand[1] + 1, wraps[0]);
      return;
    }
    buf.limb(arm.elbow[0], arm.elbow[1], arm.hand[0], arm.hand[1], 2, shortSleeve ? skin : sleeve);
    buf.rect(arm.hand[0], arm.hand[1], 2, 2, skin[1]);
    buf.set(arm.hand[0], arm.hand[1], skin[0]);
  }

  /** `lean` shifts the shoulders forward (or back) and shears the torso to match. */
  function drawTorso(buf, app, pal, b, ox, oy, lean = 0) {
    const tw = b.torsoW;
    const left = b.cx - Math.floor(tw / 2) + ox;
    const top = b.shoulderY + oy;
    const bottom = b.hipY - 1 + oy;
    const sh = (y) => (lean ? Math.round((lean * (bottom - y)) / Math.max(1, bottom - top)) : 0);
    const T = pal.top, T2 = pal.top2;
    const style = app.topStyle || 'shirt';
    for (let y = top; y <= bottom; y++) {
      const row = y - top;
      let x0 = left, x1 = left + tw - 1;
      if (row === 0) { x0 += 1; x1 -= 1; }
      if (b.belly && row >= 3) x1 += b.belly + (row >= 5 && row < 8 ? 1 : 0);
      for (let x = x0; x <= x1; x++) {
        let c = T[2];
        if (x === x0) c = T[1];
        if (x >= x1 - 1 && row > 1) c = T[2];
        if (row === 0 && x < x0 + 3) c = T[3];
        if (style === 'vest' && x < x1 - 1) c = x === x0 ? T2[1] : T2[2];
        if (style === 'apron' && x >= x0 + 2 && row >= 2) c = x === x0 + 2 ? T2[1] : T2[2];
        if (style === 'armor') c = row === 1 || x === x1 ? T[3] : x === x0 ? T[1] : T[2];
        if (style === 'jumpsuit' && x === x0 + 3 && row > 0) c = T2[1]; // zipper
        if (style === 'archerDress' && row >= 2) c = x === x0 ? T2[1] : row === 2 && pal.trim ? pal.trim[1] : x === x1 - 2 ? T2[3] : T2[2]; // (the bodice, laced up in front)
        if (style === 'frock' && row === 0) c = T2[2]; // (its collar)
        if (style === 'elfPlate') c = row === 0 || x === x0 + 2 ? T[3] : x === x0 ? T[1] : x >= x1 - 1 ? T[2] : row === 3 ? T[1] : T[2]; // (a ridge down it, catching the light; a seam across)
        buf.set(x + sh(y), y, c);
      }
    }
    // collar / neckline
    if (!app.plain) buf.set(b.cx + ox + sh(top), top, T[0]);
    if (style === 'jumpsuit') {
      buf.set(b.cx + ox + sh(top) - 1, top, T2[2]);
      buf.set(b.cx + ox + sh(top) + 1, top, T2[2]);
    }
    if (style === 'vest') {
      buf.set(left + tw - 2 + sh(top + 3), top + 3, pal.buckle);
      buf.set(left + tw - 2 + sh(top + 5), top + 5, pal.buckle);
    }
    if (style === 'apron') buf.set(left + 3 + sh(top + 1), top + 1, T2[2]);
    if (style === 'armor') {
      buf.set(left + 1 + sh(top + 2), top + 2, T[3]);
      buf.set(left + tw - 2 + sh(top + 4), top + 4, T[0]);
    }
    if (style === 'elfPlate' && pal.trim) {
      // (the elven kingdom) gold at the neck, and a leaf picked out in it on the chest
      for (let x = left + 1; x <= left + tw - 2; x++) buf.set(x + sh(top), top, pal.trim[1]);
      buf.set(left + tw - 3 + sh(top + 2), top + 2, pal.trim[2]);
      buf.set(left + tw - 3 + sh(top + 3), top + 3, pal.trim[1]);
      buf.set(left + tw - 4 + sh(top + 3), top + 3, pal.trim[0]);
    }
    if (style === 'kosode') {
      // (vuka) the kosode: its collar crossing down from the back of the neck to the front of the chest, the red of
      // the under-collar along it; the obi round the waist, and over it the top of the hakama, its white ties
      const front = left + tw - 1;
      for (let i = 0; i <= 4; i++) {
        const x = Math.round(b.cx + ox - 1 + (i * (front - (b.cx + ox - 1))) / 4), y = top + i;
        buf.set(x + sh(y), y, app.collar ? pal.collar : T[0]);
        if (i < 4) buf.set(x + 1 + sh(y), y, T[1]);
      }
      for (let x = left; x <= front; x++) {
        buf.set(x + sh(bottom - 2), bottom - 2, pal.belt);
        buf.set(x + sh(bottom - 1), bottom - 1, pal.belt);
        buf.set(x + sh(bottom), bottom, x === left ? pal.bottom[0] : pal.bottom[1]);
      }
      if (pal.himo) {
        buf.set(front - 1 + sh(bottom), bottom, pal.himo);
        buf.set(front + sh(bottom - 1), bottom - 1, pal.himo);
        buf.set(left + 1 + sh(bottom), bottom, pal.himo);
      }
    }
    // belt
    if (style !== 'robe' && style !== 'dress' && style !== 'kosode' && style !== 'frock' && !app.plain) {
      const beltY = bottom;
      const x1 = left + tw - 1 + (b.belly ? b.belly : 0);
      buf.hline(left, x1, beltY, pal.belt);
      buf.set(x1 - 1, beltY, pal.buckle);
    }
  }

  /** (the elven princess) A quiver slung at the hip, behind her: the arrows' white feathers sticking up out of it. */
  function drawQuiver(buf, app, pal, b, ox, oy, floor) {
    const Q = Color.ramp(app.quiver, 1, 1, 0.1).map(C), hip = b.hipY + oy, x = b.cx - 5 + ox;
    const ex = x - 3 - Math.max(0, hip + 5 - floor), ey = Math.min(hip + 4, floor - 1); // (sat on the ground: it lies along it)
    buf.limb(x, hip - 4, ex, ey, 3, [Q[1], Q[1]]);
    buf.line(x, hip - 4, ex, ey, Q[2]);
    buf.hline(x, x + 2, hip - 4, pal.trim ? pal.trim[1] : Q[0]);
    for (const [dx, dy] of [[0, -6], [1, -7], [2, -6], [1, -5], [3, -5]]) buf.set(x + dx, hip + dy, C('#f6f2e6'));
  }

  /** What's round her neck: a cord, and a stone on it. */
  function drawPendant(buf, app, b, ox, oy, lean) {
    const x = b.cx + ox + lean, y = b.shoulderY + oy, gem = Color.ramp(app.pendant, 1, 1, 0.14).map(C);
    buf.set(x, y, C('#6a4a2c'));
    buf.set(x + 1, y + 1, C('#6a4a2c'));
    buf.set(x + 1, y + 2, gem[1]);
    buf.set(x + 2, y + 2, gem[2]);
    buf.set(x + 1, y + 3, gem[0]);
    buf.set(x + 2, y + 3, gem[1]);
  }

  /** (the spies) A strap across the chest, shoulder to hip, a buckle on it. */
  function drawStrap(buf, app, b, ox, oy, lean) {
    const c = Color.ramp(app.strap, 1, 1, 0.12).map(C), left = b.cx - Math.floor(b.torsoW / 2) + ox;
    const top = b.shoulderY + oy + 1, n = b.hipY - 2 + oy - top;
    for (let i = 0; i <= n; i++) buf.set(left + b.torsoW - 2 - Math.round((i / n) * (b.torsoW - 3)) + Math.round(lean * (1 - i / n)), top + i, i === 3 ? C('#a8b0c0') : c[1]);
  }

  /** Long garments (robes, dresses, apron skirts, tunics) drawn over the legs. */
  function drawSkirt(buf, app, pal, b, ox, oy, gy = 0) {
    const style = app.topStyle;
    const tw = b.torsoW;
    const left = b.cx - Math.floor(tw / 2) + ox;
    const hip = b.hipY + oy;
    let len = 0, flare = 0, cols = pal.top;
    if (style === 'robe' || style === 'dress') { len = b.groundY + gy - 2 - hip; flare = 2; } // (gy: in a bigger cell, the rig's, the floor's that much further down)
    else if (style === 'apron') { len = 5; flare = 0; cols = pal.top2; }
    else if (style === 'tunic') { len = 3; flare = 1; }
    else if (style === 'coat') { len = 5; flare = 1; }
    else if (style === 'longTunic') { len = 6; flare = 1; }
    else if (style === 'archerDress') { len = 6; flare = 3; }
    else if (style === 'frock') { len = 4; flare = 2; }
    if (style === 'elfPlate') {
      // (the elven kingdom) plates hung from the belt over the hips, and the tabard down the front over them to the knee
      const T = pal.top, T2 = pal.top2, front = left + tw - 1;
      for (let r = 0; r < 3; r++) for (let x = left - (r > 1 ? 1 : 0); x <= front; x++) buf.set(x, hip + r, r === 2 ? T[1] : x === left ? T[1] : T[2]);
      for (let r = 0; r < 6; r++) {
        for (let x = front - 3; x <= front - 1; x++) buf.set(x, hip + r, r === 5 ? T2[0] : x === front - 3 ? T2[1] : T2[2]);
        if (pal.trim && r < 5) buf.set(front - 1, hip + r, pal.trim[0]);
      }
      return;
    }
    if (style === 'archerDress' || style === 'frock') {
      const room = Math.max(2, b.groundY + gy - hip); // (sat on the ground: it's spread out over it)
      if (len > room) {
        flare += Math.min(3, len - room);
        len = room;
      }
    }
    if (len <= 0) return;
    for (let r = 0; r < len; r++) {
      const grow = Math.round((r / Math.max(1, len - 1)) * flare);
      let x0 = left - grow, x1 = left + tw - 1 + grow;
      if (style === 'apron') { x0 = left + 2; x1 = left + tw; }
      if (style === 'coat') x1 = left + 2;
      for (let x = x0; x <= x1; x++) {
        let c = cols[2];
        if (x === x0) c = cols[1];
        if (x === x1 && style !== 'coat') c = cols[1];
        if (r === len - 1) c = cols[0];
        if ((style === 'robe' || style === 'dress') && x === x0 + 2 && r > 1) c = cols[1];
        if (style === 'longTunic' && r >= len - 2) c = r === len - 1 ? pal.top2[1] : pal.top2[2]; // (a band of the other colour round the hem)
        if (style === 'archerDress') c = r === len - 1 ? (pal.trim ? pal.trim[(x - x0) % 3 ? 1 : 2] : cols[0]) : x === x0 || (x === x0 + 3 && r > 1) || (x === x1 - 2 && r > 2) ? cols[1] : x === x1 - 1 ? cols[3] : cols[2]; // (folds in it, a gold hem)
        if (style === 'frock') c = r === len - 1 ? pal.top2[2] : x === x0 || (x === x0 + 2 && r > 1) || (x === x1 - 1 && r > 1) ? cols[1] : cols[2];
        buf.set(x, hip + r, c);
      }
    }
    if (style === 'robe') buf.hline(left, left + tw - 1, hip - 1, pal.belt);
  }

  const TEAR = [C('#5cb8f4'), C('#c4ecff')];

  // a small hand on somebody's own face (pose.palms), from the corner of the head's box: over the eyes, fingers up; over
  // them but for a gap to look through; and flat over an ear. (o: an edge to it, there being nothing but her own cheek and
  // hair behind it. The other hand's the far side of her head)
  const PALMS = {
    eyes: { dx: 5, dy: 1, rows: R(`
      .o.o.o.
      oLoLoLo
      oMlMlMo
      oMlMlMo
      oMMMMMo
      .oMMMo.
    `) },
    peek: { dx: 5, dy: 2, rows: R(`
      .oo.oo.
      oMo.oMo
      oLo.oLo
      oMo.oMo
      oMMMMMo
      .oMMMo.
    `) },
    ears: { dx: -1, dy: 2, rows: R(`
      .ooo..
      oLoLo.
      oMlMlo
      oMlMMo
      oMMMMo
      .oMMo.
    `) },
  };

  function drawFace(buf, pal, pose, hx, hy, app) {
    const ex = hx + EYE_X, ey = hy + EYE_Y;
    switch (pose.eyes) {
      case 'closed':
        buf.set(ex - 1, ey + 1, pal.skin[0]);
        buf.set(ex, ey + 1, pal.skin[0]);
        break;
      case 'shut':
        // (dead to the world: a dark curve you can see from across the room - js/art/hero-anims.js, dying)
        buf.set(ex - 2, ey + 1, pal.eye);
        buf.set(ex - 1, ey + 2, pal.eye);
        buf.set(ex, ey + 1, pal.eye);
        break;
      case 'squeezed':
        // (screwed up tight, crying: >)
        buf.set(ex - 1, ey, pal.eye);
        buf.set(ex, ey + 1, pal.eye);
        buf.set(ex - 1, ey + 2, pal.eye);
        break;
      case 'half':
        buf.set(ex, ey + 1, pal.eye);
        buf.set(ex - 1, ey, pal.skin[1]);
        buf.set(ex, ey, pal.skin[1]);
        break;
      case 'wide':
        buf.set(ex, ey - 1, pal.eye);
        buf.set(ex, ey, pal.eye);
        buf.set(ex, ey + 1, pal.eye);
        break;
      default:
        buf.set(ex, ey, pal.eye);
        buf.set(ex, ey + 1, pal.eye);
    }
    if (app.brows) buf.set(ex, ey - 1, pal.hair[0]);
    if (pal.scar) {
      // (vuka) the scar: down through the brow and the lid, and on down onto the cheek
      if (pose.eyes !== 'wide') buf.set(ex, ey - 1, pal.scar);
      buf.set(ex - 1, ey + 2, pal.scar);
      buf.set(ex - 1, ey + 3, pal.scar);
    }
    if (app.lashes && !['closed', 'shut', 'squeezed'].includes(pose.eyes)) {
      // eyelashes: a flick up off the top of the eye, out in front (up, not along the top: that's a lowered lid,
      // and looks annoyed). Her fringe stops a pixel short of the eye for it (lashed, in drawHead), so the hair,
      // the lashes and the eye don't run together.
      const top = pose.eyes === 'wide' ? ey - 1 : pose.eyes === 'half' ? ey + 1 : ey;
      buf.set(ex + 1, top - 1, pal.eye);
    }
    if (pose.tears) {
      // (sobbing: streaming down her cheeks from both corners of her eyes, a bright drop on its way down each)
      for (const [x, y, n] of [[ex - 2, ey + 2, 4], [ex + 1, ey + 2, 3]]) {
        for (let i = 0; i < n; i++) buf.set(x, y + i, TEAR[(i + pose.tears) % 2]);
      }
    }
    if (app.plain) return; // no mouth, no blush: just eyes
    const mx = hx + MOUTH_X, my = hy + MOUTH_Y;
    switch (pose.mouth) {
      case 'open':
        buf.set(mx, my, pal.mouth);
        buf.set(mx, my + 1, pal.mouth);
        buf.set(mx - 1, my, pal.mouth);
        break;
      case 'wail':
        buf.rect(mx - 2, my - 1, 3, 2, C('#7c2e3c'));
        buf.set(mx - 1, my, C('#e0607a'));
        break;
      case 'tongue':
        buf.set(mx, my, pal.mouth);
        buf.set(mx + 1, my + 1, C('#e0607a'));
        break;
      case 'smile':
        buf.set(mx, my, pal.mouth);
        buf.set(mx - 1, my - 1, pal.mouth);
        break;
      case 'frown':
        buf.set(mx, my, pal.mouth);
        buf.set(mx - 1, my + 1, pal.mouth);
        break;
      default:
        buf.set(mx, my, pal.mouth);
    }
    if (app.blush) buf.set(hx + 7, hy + 6, pal.blush);
  }

  function drawItem(buf, name, hand) {
    const it = ITEMS[name];
    if (!it) return;
    if (!it._map) it._map = NT.Sprite.intMap(it.map);
    buf.template(it.rows, it._map, hand[0] + 1 - it.ax, hand[1] - it.ay);
  }

  /**
   * frame (optional): { w, h, gx, gy, shape } - a bigger cell with the character
   * shifted by (gx, gy), for poses and weapons that don't fit 24x44.
   */
  // --- cloaks ---------------------------------------------------------------------
  // app.cloak = { color, lining, hood, crown }: a long cloak hung from the shoulders - its back behind the
  // body (the back arm is under it), its side draped over the torso, a fold of it over the front shoulder
  // (the front arm comes out from under it) - with its lining showing at the hem, the hood up, and, if
  // there's a crown, the crown sat on top of the hood.

  // The hood, over the head box (12x11, facing right): a peak at the back, a red-trimmed opening framing
  // the face, the brim's shadow on the forehead, the back of it running down into the cloak at the shoulders.
  // C/c/L crown (base, dark, lit), Y its gem; A/a/Z hood (base, dark, lit); R trim; s shadow on the skin.
  const CLOAK_HOOD = {
    dx: -4, dy: -6, rows: R(`
      ......L..L..L.....
      ......C..C..C.....
      ......CCCCCCC.....
      ......cCCYCCc.....
      ....aaAAAAAAAa....
      ..aaAAAZZZAAAAa...
      .aAAAAZAAAAAAAARR.
      ..aAAAAAAAAARRRRR.
      ..aAAAAAAAAAR.sss.
      ..aAAAAAAAAR......
      ..aAAAAAAAAR......
      ..aAAAAAAAAR......
      ..aaAAAAAAAR......
      ..aaAAAAAAAR......
      ..aaAAAAAAAAR.....
      ..aaaAAAAAAAR.....
      ...aaAAAAAAAAR....
      ...aaAAAAAAAARR...
      ....aaAAAAAAAAa...
      .....aaAAAAAAa....
      .......aaaaa......
    `),
  };

  function hoodMap(pal) {
    const K = pal.cloak, cr = pal.crown || pal.lining;
    return { A: K[2], a: K[1], Z: K[3], R: pal.lining[1], s: pal.skin[0], C: cr[1], c: cr[0], L: cr[2], Y: pal.buckle };
  }

  /** A hood that's down: bunched up behind the neck, over the top of the cloak's back. */
  function drawHoodDown(buf, pal, hx, hy) {
    const K = pal.cloak;
    buf.ellipse(hx + 2, hy + 10, 3.6, 2.4, K[1]);
    buf.hline(hx, hx + 4, hy + 9, K[2]);
    buf.set(hx + 1, hy + 10, K[3]);
    buf.set(hx + 3, hy + 11, K[0]);
  }

  /** White dots, a staggered scatter of single pixels, over everything in these colors (a black gi, a black cloak). */
  function dotify(buf, ramps, dot) {
    const set = new Set();
    for (const r of ramps) if (r) for (const c of r) set.add(c);
    const { w, h, data } = buf;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!set.has(data[y * w + x])) continue;
        if ((x % 5 === 0 && y % 4 === 0) || ((x + 2) % 5 === 0 && (y + 2) % 4 === 0)) data[y * w + x] = dot;
      }
    }
  }

  /** A roughed-up face: a scuff along the jaw. (Only over skin.) */
  function bruise(buf, pal, hx, hy) {
    const skin = new Set(pal.skin), scuff = pal.skin[0];
    const mark = (x, y) => {
      if (skin.has(buf.get(x, y))) buf.set(x, y, scuff);
    };
    mark(hx + 3, hy + 8);
    mark(hx + 4, hy + 8);
  }

  /** The cloak's hem row: down by the ankles, never through the floor (when kneeling or sitting it piles up there). */
  function cloakHem(b, oy, gy) {
    return Math.min(b.kneeY + 3 + oy, b.groundY - 1 + gy);
  }

  /** The back of the cloak: behind the legs and the back arm, flaring out behind, lining down its open front. */
  function drawCloakBack(buf, pal, b, ox, oy, lean, gy) {
    const K = pal.cloak, cx = b.cx + ox, top = b.shoulderY + oy, hip = b.hipY + oy, hem = cloakHem(b, oy, gy);
    buf.poly([[cx - 3 + lean, top - 1], [cx + 4 + lean, top], [cx + 5, hip], [cx + 5, hem + 1], [cx - 8, hem + 2], [cx - 6, hip - 3]], K[1]);
    buf.vline(cx + 4, hip, hem, pal.lining[0]);
  }

  /** The side of the cloak, over the torso: a fold down from the shoulder, the lining turned up at the hem. */
  function drawCloakSide(buf, pal, b, ox, oy, lean, gy) {
    const K = pal.cloak, cx = b.cx + ox, top = b.shoulderY + oy, hip = b.hipY + oy, hem = cloakHem(b, oy, gy);
    buf.poly([[cx - 4 + lean, top - 1], [cx + 1 + lean, top - 1], [cx + 3 + lean, top + 2], [cx + 2, hip + 1], [cx + 2, hem + 1], [cx - 8, hem + 2], [cx - 6, hip - 2]], K[2]);
    buf.line(cx - 4 + lean, top, cx - 7, hem, K[1]); // the back edge, in shadow
    buf.line(cx - 1 + lean, top + 1, cx - 3, hem - 1, K[3]); // a fold catching the light
    buf.line(cx + lean, top + 2, cx - 2, hem - 1, K[1]);
    buf.hline(cx - 7, cx + 1, hem, pal.lining[1]); // the red lining at the hem
    buf.hline(cx - 6, cx + 1, hem + 1, pal.lining[0]);
  }

  /** The fold over the front shoulder (drawn over the front arm, so it comes out from under the cloak), and the clasp. */
  function drawCloakShoulder(buf, pal, b, ox, oy, lean) {
    const K = pal.cloak, cx = b.cx + ox + lean, top = b.shoulderY + oy;
    buf.poly([[cx - 3, top - 1], [cx + 2, top - 1], [cx + 4, top + 2], [cx + 3, top + 4], [cx - 2, top + 3]], K[2]);
    buf.hline(cx - 2, cx + 2, top - 1, K[3]);
    buf.set(cx + 2, top, pal.buckle);
    buf.set(cx + 3, top + 1, pal.buckle);
  }

  /**
   * (the elven kingdom) a pauldron: a plate over the front shoulder (over the arm: it comes out from under it), its
   * edge in gold if there's a trim. app.pauldron: true, or 'big' (the plate stands up off the shoulder, two layers).
   */
  function drawPauldron(buf, pal, b, ox, oy, lean) {
    const T = pal.top, cx = b.cx + ox + lean, top = b.shoulderY + oy, big = pal.trim && b.torsoW > 7;
    buf.poly([[cx - 2, top - 1 - (big ? 1 : 0)], [cx + 2, top - 1 - (big ? 1 : 0)], [cx + 4, top + 1], [cx + 4, top + 3], [cx - 1, top + 3]], T[2]);
    buf.hline(cx - 1, cx + 2, top - 1 - (big ? 1 : 0), T[3]);
    buf.hline(cx - 1, cx + 4, top + 3, pal.trim ? pal.trim[1] : T[0]);
    if (big) buf.hline(cx, cx + 3, top + 1, pal.trim ? pal.trim[0] : T[1]);
  }

  // --- the winter coat ---------------------------------------------------------------
  // app.winterCoat (the frostlands' cave): a padded parka down to the knees, a bit wider than you all the way down
  // (quilted in bands), zipped up the front, with fur round the hem and the cuffs; its hood's a hat (HATS.coatHood),
  // and its sleeves are the top's (the coat's colours are the top's, in its look: js/data/items.js).

  /** Its hem: at the knees (kneeling or sitting, it piles up on the floor). */
  function coatHem(b, oy, gy) {
    return Math.min(b.hipY + 5 + oy, b.groundY - 2 + gy);
  }

  /** The body of it, over the torso and the tops of the legs (the front arm goes over it, the back arm's behind it). */
  function drawWinterCoat(buf, pal, b, ox, oy, lean, gy) {
    const K = pal.coat, F = pal.fur, cx = b.cx + ox, top = b.shoulderY + oy, hip = b.hipY + oy, hem = coatHem(b, oy, gy);
    const half = Math.ceil(b.torsoW / 2);
    const back = cx - half - 1, front = cx + half;
    const at = (y) => (y >= hip ? 0 : Math.round((lean * (hip - y)) / Math.max(1, hip - top))); // (leaning with you, like the torso)
    for (let y = top - 1; y <= hem; y++) {
      const flare = y > hip ? 1 : 0, s = at(y);
      let x0 = back - flare + s, x1 = front + flare + s;
      if (y === top - 1) { x0 += 2; x1 -= 1; } // (round at the shoulders)
      for (let x = x0; x <= x1; x++) {
        let c = K[2];
        if (x === x0) c = K[1]; // (the back of it, turned away)
        else if (x === x1) c = K[3]; // (the front, catching the light)
        if ((y - top) % 3 === 2 && x > x0 && x < x1 - 1) c = K[1]; // (the quilting)
        if (x === x1 - 1 && y > top) c = K[0]; // (the zip)
        if (y >= hem - 1) c = y === hem ? F[0] : F[1]; // (the fur round the hem)
        buf.set(x, y, c);
      }
    }
    buf.set(front - 1 + at(top), top - 1, F[2]); // (the collar's fur, under the hood's)
  }

  /** A fur cuff at the wrist (just short of the hand). */
  /** (vuka) an iron cuff round the wrist, just short of the hand: what's left of the chains she was hung up by. */
  function ironCuff(buf, pal, arm, k) {
    const x = Math.round(arm.elbow[0] + (arm.hand[0] - arm.elbow[0]) * 0.78), y = Math.round(arm.elbow[1] + (arm.hand[1] - arm.elbow[1]) * 0.78);
    buf.rect(x, y, 2, 2, pal.cuffs[k]);
    buf.set(x + 1, y, pal.cuffs[k + 1]);
  }

  function coatCuff(buf, pal, arm, c) {
    const x = Math.round(arm.elbow[0] + (arm.hand[0] - arm.elbow[0]) * 0.7), y = Math.round(arm.elbow[1] + (arm.hand[1] - arm.elbow[1]) * 0.7);
    buf.rect(x, y, 2, 2, c);
    buf.set(x, y, pal.fur[2]);
  }

  // --- the blanket ------------------------------------------------------------------
  // app.blanket (the frostlands): a wool blanket wrapped round you - its back hanging behind you (over the back
  // arm, the back corner of it blown out a little), its front wrapped across your middle down to your thighs, a
  // fold of it over the front shoulder (the front arm comes out from under it), and the top rolled up round your
  // neck. Red with a dark check (plaid(): put on after, by shade, from the body, so it moves with you).

  /** The blanket's hem: across your thighs (kneeling or sitting, it piles up on the floor). */
  function blanketHem(b, oy, gy) {
    return Math.min(b.hipY + 3 + oy, b.groundY - 2 + gy);
  }

  /** Its back, behind the body and the back arm, the back corner of it out on the wind. */
  function drawBlanketBack(buf, pal, b, ox, oy, lean, gy) {
    const K = pal.blanket, cx = b.cx + ox, top = b.shoulderY + oy, hip = b.hipY + oy, hem = blanketHem(b, oy, gy);
    buf.poly([[cx - 3 + lean, top - 1], [cx + 3 + lean, top - 1], [cx + 4, hip - 2], [cx + 3, hem], [cx - 6, hem + 1], [cx - 7, hem - 1], [cx - 6, hip - 3], [cx - 5 + lean, top + 2]], K[1]);
  }

  /** Its front, wrapped across the body: the side turned away in shadow, the edge of the flap crossing over lit. */
  function drawBlanketSide(buf, pal, b, ox, oy, lean, gy) {
    const K = pal.blanket, cx = b.cx + ox, top = b.shoulderY + oy, hip = b.hipY + oy, hem = blanketHem(b, oy, gy);
    buf.poly([[cx - 4 + lean, top - 1], [cx + 3 + lean, top - 1], [cx + 5 + lean, top + 3], [cx + 4, hip], [cx + 3, hem], [cx - 5, hem], [cx - 6, hip - 3]], K[2]);
    buf.line(cx - 4 + lean, top, cx - 6, hip - 3, K[1]); // the back edge, in shadow
    buf.line(cx - 6, hip - 2, cx - 5, hem, K[1]);
    buf.line(cx + 3 + lean, top + 1, cx - 1, hem - 1, K[3]); // the flap's edge, crossing over
    buf.line(cx + 2 + lean, top + 1, cx - 2, hem - 1, K[1]);
    buf.hline(cx - 5, cx + 3, hem, K[0]);
  }

  /** The top of it rolled up round your neck (over the bottom of the head: it's pulled right up). */
  function drawBlanketRoll(buf, pal, b, ox, oy, lean) {
    const K = pal.blanketRoll, cx = b.cx + ox + lean, top = b.shoulderY + oy;
    buf.hline(cx - 3, cx + 3, top - 1, K[1]);
    buf.hline(cx - 2, cx + 2, top - 2, K[2]);
    buf.set(cx + 3, top - 2, K[1]);
  }

  /** The fold over the front shoulder (drawn over the front arm, so it comes out from under the blanket). */
  function drawBlanketShoulder(buf, pal, b, ox, oy, lean) {
    const K = pal.blanket, cx = b.cx + ox + lean, top = b.shoulderY + oy;
    buf.poly([[cx - 2, top - 1], [cx + 3, top - 1], [cx + 4, top + 2], [cx + 3, top + 4], [cx - 1, top + 3]], K[3]);
    buf.line(cx + 4, top + 2, cx + 3, top + 4, K[2]);
  }

  /**
   * The blanket's check, over everything drawn in its wool: a dark band every fourth row and every fourth
   * column (darker where two cross), counted from the body (ox, oy) so the pattern goes where you go. Each pixel
   * keeps its shade.
   */
  function plaid(buf, pal, ox, oy) {
    const wool = pal.blanket, band = pal.blanketBand, at = new Map();
    wool.forEach((c, i) => at.set(c, i));
    const { w, h, data } = buf;
    for (let y = 0; y < h; y++) {
      const by = (((y - oy) % 4) + 4) % 4 === 3;
      for (let x = 0; x < w; x++) {
        const k = at.get(data[y * w + x]);
        if (k === undefined) continue;
        const bx = (((x - ox) % 4) + 4) % 4 === 3;
        if (!bx && !by) continue;
        data[y * w + x] = band[Math.max(0, Math.min(band.length - 1, k - (bx && by ? 2 : 1)))];
      }
    }
  }

  /**
   * Bandages over everything drawn so far: the seams between the wraps running round the body at a slant,
   * a darker wrap here and there, and a loose end hanging off the back of the head. (The eyes are left alone.)
   */
  function wrapUp(buf, pal, hx, hy) {
    const { w, h, data } = buf;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const c = data[y * w + x];
        if (!c || c === pal.eye) continue;
        // a seam every third row, climbing a row every third pixel: wraps wound round at a slant
        const band = (((y - Math.floor(x / 3)) % 3) + 3) % 3;
        if (band === 0) data[y * w + x] = Color.darkenInt(c, 0.22);
        else if (band === 2 && (x + y) % 7 === 0) data[y * w + x] = Color.darkenInt(c, 0.1);
      }
    }
    // a loose end trailing off the back of the head
    const end = pal.top[1];
    buf.set(hx, hy + 5, end);
    buf.set(hx - 1, hy + 6, end);
    buf.set(hx - 1, hy + 7, end);
    buf.set(hx - 2, hy + 8, pal.top[0]);
  }

  /** The head and everything on it (facing right). */
  function drawHead(buf, app, pal, pose, hair, hx, hy) {
    buf.template(app.plain ? HEAD_PLAIN : HEAD, headMap(pal), hx, hy);
    if (app.facial && FACIAL[app.facial]) drawTemplate(buf, FACIAL[app.facial], hairMap(app.facialColor ? { hair: Color.ramp(app.facialColor, 1, 1).map(C) } : pal), hx, hy);
    drawFace(buf, pal, pose, hx, hy, app);
    if (app.goblin) goblinHead(buf, pal, pose, hx, hy);
    if (app.bruised) bruise(buf, pal, hx, hy);
    const hooded = app.cloak && app.cloak.hood;
    if (!hooded && !(app.hat && (app.hat === 'hood' || app.hat === 'helmet' || app.hat === 'coatHood'))) {
      if (app.hairStyle !== 'none') drawTemplate(buf, app.lashes && hair.lashed ? hair.lashed : hair, hairMap(pal), hx, hy);
    }
    if (app.mask && MASKS[app.mask]) {
      const mask = MASKS[app.mask];
      if (!mask._map) mask._map = NT.Sprite.intMap(mask.map);
      drawTemplate(buf, mask, mask._map, hx, hy);
    }
    if (app.elf) drawTemplate(buf, app.elf === 'short' ? ELF_EAR_SHORT : ELF_EAR, headMap(pal), hx, hy); // (an elf's: out through the hair)
    if (app.elf && app.earring) buf.set(hx + 2, hy + 7, C(app.earring)); // (a ring in the lobe of it)
    if (hooded) drawTemplate(buf, CLOAK_HOOD, hoodMap(pal), hx, hy);
    else if (app.hat && HATS[app.hat]) drawTemplate(buf, HATS[app.hat], hatMap(pal), hx, hy);
  }

  // a frost goblin's ear: long and pointed, sticking out back off the side of its head (k: the inside of it)
  const GOBLIN_EAR = { dx: -5, dy: 1, rows: R(`
    S......
    sSS....
    .ssSSk.
    ...sSSS
    .....sS
  `) };

  /** A frost goblin (app.goblin): the ear, a long nose with a hook to it, and a wide grin with a tooth sticking up out of it. */
  function goblinHead(buf, pal, pose, hx, hy) {
    drawTemplate(buf, GOBLIN_EAR, headMap(pal), hx, hy);
    const S = pal.skin;
    buf.set(hx + 11, hy + 4, S[2]);
    buf.set(hx + 12, hy + 5, S[2]);
    buf.set(hx + 12, hy + 6, S[1]);
    buf.set(hx + 13, hy + 6, S[1]);
    buf.set(hx + 11, hy + 6, S[1]);
    if (pose.mouth === 'open') {
      // (yelling: cheering, jeering, charging in)
      buf.rect(hx + 7, hy + 8, 3, 2, pal.mouth);
      buf.set(hx + 9, hy + 8, C('#f4f0e0'));
      return;
    }
    buf.hline(hx + 7, hx + 10, hy + 8, pal.mouth);
    buf.set(hx + 10, hy + 7, pal.mouth);
    buf.set(hx + 8, hy + 7, C('#f4f0e0'));
  }

  /** The head turned: 2, looking back the way it came (the whole of it, flipped); 1, halfway there, facing you. */
  function drawTurnedHead(buf, app, pal, pose, hair, hx, hy, turn) {
    const on = new PixelBuffer(buf.w, buf.h);
    if (turn === 2) {
      drawHead(on, app, pal, pose, hair, hx, hy);
      for (let y = 0; y < buf.h; y++) for (let x = 0; x < buf.w; x++) if (on.data[y * buf.w + x]) buf.set(hx * 2 + 10 - x, y, on.data[y * buf.w + x]);
      return;
    }
    buf.template(HEAD_FRONT, headMap(pal), hx, hy);
    for (const x of EYES_FRONT) {
      // (both eyes, each drawn as the one in drawFace)
      const ex = hx + x, ey = hy + EYE_Y, out = x < 5 ? -1 : 1;
      if (pose.eyes === 'closed') {
        buf.hline(ex, ex + 1, ey + 1, pal.skin[0]);
        continue;
      }
      if (pose.eyes === 'shut') {
        // (two dark curves, sagging in the middle; and a lash out at the corner)
        buf.set(ex - 1, ey + 1, pal.eye);
        buf.set(ex, ey + 2, pal.eye);
        buf.set(ex + 1, ey + 1, pal.eye);
        if (app.lashes) buf.set(ex + out * 2, ey, pal.eye);
        continue;
      }
      const top = pose.eyes === 'half' ? ey + 1 : pose.eyes === 'wide' ? ey - 1 : ey;
      buf.vline(ex, top, ey + 1, pal.eye);
      if (app.lashes) buf.set(ex + out, top - 1, pal.eye);
    }
    const hat = app.hat && HATS[app.hat];
    // (in the winter coat's hood your hair's inside it, as it is from the side)
    if (app.hairStyle !== 'none' && app.hat !== 'coatHood') buf.template(hair.front || hair.rows, hairMap(pal), hx + (hair.front ? -1 : hair.dx), hy + (hair.front ? -1 : hair.dy));
    const mask = app.mask && MASKS[app.mask];
    if (mask && mask.front) buf.template(mask.front, mask._map || (mask._map = NT.Sprite.intMap(mask.map)), hx + mask.dx, hy + mask.dy);
    if (app.elf) drawTemplate(buf, ELF_EARS_FRONT, headMap(pal), hx, hy); // (both of an elf's)
    if (hat) buf.template(hat.front || hat.rows, hatMap(pal), hx + hat.dx, hy + hat.dy);
  }

  function composeFrame(app, pal, pose, frame) {
    const b = BUILDS[app.build] || BUILDS.normal;
    const gx = frame ? frame.gx : 0, gy = frame ? frame.gy : 0;
    const buf = new PixelBuffer(frame ? frame.w : CELL_W, frame ? frame.h : CELL_H);
    const ox = pose.ux + gx, oy = pose.uy + gy;
    const lean = Math.round(pose.lean || 0);
    const shoulderF = [b.cx + ox + lean, b.shoulderY + 1 + oy];
    const shoulderB = [b.cx - 1 + ox + lean, b.shoulderY + 1 + oy];
    const off = (pt) => [pt[0] + ox + lean, pt[1] + oy];
    const legAt = (l) => ({ knee: [l.knee[0] + gx, l.knee[1] + gy], ankle: [l.ankle[0] + gx, l.ankle[1] + gy] });
    const armF = { elbow: off(pose.arms.front.elbow), hand: off(pose.arms.front.hand) };
    const armB = { elbow: off(pose.arms.back.elbow), hand: off(pose.arms.back.hand) };
    const hipF = [b.cx + 1 + ox, b.hipY + oy];
    const hipB = [b.cx - 1 + ox, b.hipY + oy];
    const legCols = [pal.bottom[1], pal.bottom[2], pal.bottom[2]];
    const legColsBack = [pal.bottom[0], pal.bottom[1], pal.bottom[1]];
    const sleeve = app.topStyle === 'vest' || app.topStyle === 'apron' ? [pal.top[1], pal.top[2]] : [pal.top[1], pal.top[2]];
    const sleeveBack = [pal.top[0], pal.top[1]];
    // line where the front arm crosses the body; softer on all-white characters (and whoever has a rim of their own)
    const outlineInt = app.plain ? C('#a8a6bc') : C(app.rim || '#1b1420');
    const hx = b.cx - 5 + ox + lean + pose.headDx;
    const hy = b.headY + oy + pose.headDy;
    const hair = HAIR[app.hairStyle] || HAIR.short;
    const wraps = app.wraps ? app.wraps.map(C) : null;
    const slung = app.weapon && pose.weapon && pose.weapon.sling ? pose.weapon : null; // (on your back: not in either hand)
    const weapon = app.weapon && pose.weapon && !slung && NT.Weapons ? pose.weapon : null;
    const weaponBehind = weapon && (weapon.back || (weapon.hand === 'b' && !weapon.front));
    const drawWeapon = (after) => {
      const main = weapon.hand === 'b' ? armB.hand : armF.hand;
      const other = weapon.hand === 'b' ? armF.hand : armB.hand;
      NT.Weapons.draw(buf, app.weapon, weapon, main, other, after);
    };

    // back layer
    if (pose.backItem) drawItem(buf, pose.backItem, armB.hand);
    if (weaponBehind) drawWeapon();
    if (slung) for (const after of [false, true]) NT.Weapons.draw(buf, app.weapon, slung, [b.cx - 5 + ox + lean, b.shoulderY + 6 + oy], null, after);
    drawArm(buf, shoulderB, armB, sleeveBack, [pal.skin[0], pal.skin[1]], outlineInt, app.shortSleeves, wraps);
    if (app.winterCoat) coatCuff(buf, pal, armB, pal.fur[0]);
    if (pal.cuffs) ironCuff(buf, pal, armB, 0);
    if (app.blanket) drawBlanketBack(buf, pal, b, ox, oy, lean, gy); // (long hair falls down over it)
    const turn = pose.turn || 0;
    if (hair.back && (!app.hat || (HATS[app.hat] && HATS[app.hat].open)) && !app.cloak) { // (an open helm lets it out the back)
      const flip = turn === 2; // (looking back, it's round the other side of the neck)
      buf.template(hair.back, hairMap(pal), flip ? hx + 11 - hair.backDx - hair.back[0].length : hx + hair.backDx, hy + hair.backDy, flip);
    }
    if (app.cloak) drawCloakBack(buf, pal, b, ox, oy, lean, gy);
    if (app.cloak && app.cloak.hoodDown) drawHoodDown(buf, pal, hx, hy);
    if (app.cape) {
      const capeCols = Color.ramp(app.cape, 1, 0, 0.1).map(C);
      for (let y = b.shoulderY + oy; y < b.groundY - 4; y++) {
        const spread = Math.floor((y - b.shoulderY - oy) / 4);
        buf.hline(b.cx - 4 + ox - spread, b.cx - 2 + ox, y, y % 3 ? capeCols[1] : capeCols[0]);
      }
    }
    if (app.quiver) drawQuiver(buf, app, pal, b, ox, oy, b.groundY - 2 + gy);
    const leg = app.hakama ? drawHakamaLeg : drawLeg;
    leg(buf, b, hipB, legAt(pose.legs.back), legColsBack, pal.shoes, false);
    leg(buf, b, hipF, legAt(pose.legs.front), legCols, pal.shoes, true);
    drawTorso(buf, app, pal, b, ox, oy, lean);
    drawSkirt(buf, app, pal, b, ox, oy, gy);
    if (app.strap) drawStrap(buf, app, b, ox, oy, lean);
    if (app.pendant) drawPendant(buf, app, b, ox, oy, lean);
    if (app.winterCoat) drawWinterCoat(buf, pal, b, ox, oy, lean, gy);
    if (app.cloak) drawCloakSide(buf, pal, b, ox, oy, lean, gy);
    if (app.blanket) drawBlanketSide(buf, pal, b, ox, oy, lean, gy);
    // neck
    buf.rect(b.cx + ox + lean, b.shoulderY - 1 + oy, 2, 1, pal.skin[1]);
    if (turn) drawTurnedHead(buf, app, pal, pose, hair, hx, hy, turn);
    else drawHead(buf, app, pal, pose, hair, hx, hy);
    if (app.blanket) drawBlanketRoll(buf, pal, b, ox, oy, lean);
    if (app.glasses) {
      const frame = C('#2e2433'), lens = C('#cfe6ee');
      buf.set(hx + EYE_X - 1, hy + EYE_Y, frame);
      buf.set(hx + EYE_X - 1, hy + EYE_Y + 1, frame);
      buf.set(hx + EYE_X + 1, hy + EYE_Y, lens);
      buf.set(hx + EYE_X + 1, hy + EYE_Y + 1, frame);
      buf.hline(hx + 4, hx + EYE_X - 2, hy + EYE_Y, frame);
    }
    if (app.eyepatch) {
      buf.set(hx + EYE_X, hy + EYE_Y, C('#1b1420'));
      buf.set(hx + EYE_X, hy + EYE_Y + 1, C('#1b1420'));
      buf.line(hx + 1, hy + 2, hx + EYE_X + 1, hy + EYE_Y - 1, C('#1b1420'));
    }
    if (app.scarf) {
      const sc = Color.ramp(app.scarf, 1, 1, 0.1).map(C);
      buf.hline(b.cx - 3 + ox + lean, b.cx + 2 + ox + lean, b.shoulderY + oy, sc[1]);
      buf.hline(b.cx - 2 + ox + lean, b.cx + 2 + ox + lean, b.shoulderY - 1 + oy, sc[2]);
      buf.set(b.cx - 4 + ox + lean, b.shoulderY + 1 + oy, sc[0]);
      buf.set(b.cx - 5 + ox + lean, b.shoulderY + 2 + oy, sc[1]);
    }
    if (pose.kid) NT.Princesses.inArms(buf, pose.kid, pose.ux, pose.uy); // (ellia, in your arms: this side of you, and behind that arm)
    // front arm + held item
    drawArm(buf, shoulderF, armF, sleeve, [pal.skin[1], pal.skin[2]], outlineInt, app.shortSleeves, wraps);
    if (pose.palms) buf.template(PALMS[pose.palms].rows, { M: pal.skin[2], L: pal.skin[3], l: pal.skin[0], o: outlineInt }, hx + PALMS[pose.palms].dx, hy + PALMS[pose.palms].dy);
    if (app.torn) tornArm(buf, pal, shoulderF, armF);
    if (app.winterCoat) coatCuff(buf, pal, armF, pal.fur[1]);
    if (pal.cuffs) ironCuff(buf, pal, armF, 1);
    if (app.cloak) drawCloakShoulder(buf, pal, b, ox, oy, lean);
    if (app.blanket) drawBlanketShoulder(buf, pal, b, ox, oy, lean);
    if (app.pauldron) drawPauldron(buf, pal, b, ox, oy, lean);
    if (pose.item) drawItem(buf, pose.item, armF.hand);
    if (weapon && !weaponBehind) drawWeapon();

    if (app.wrapped) wrapUp(buf, pal, hx, hy); // (a mummy) bandaged all over
    if (app.dots) dotify(buf, [pal.cloak, pal.top, pal.bottom], C(app.dots)); // (a black gi and cloak, white-dotted)
    if (app.blanket) plaid(buf, pal, ox, oy);
    if (frame && frame.shape) frame.shape(buf); // e.g. tipping the whole figure over, before it gets outlined
    if (frame && frame.bare) return buf; // (going into somebody else's picture: no outline yet)
    // selective outline: each part gets a darker rim of its own color
    buf.outline((n) => Color.darkenInt(n, 0.3));
    if (weapon) drawWeapon(true); // thin details (strings, arrows) stay 1px
    return buf;
  }

  // --- appearance -----------------------------------------------------------------

  const HAIR_STYLES = ['short', 'messy', 'long', 'ponytail', 'bun', 'bald', 'curly', 'mohawk'];

  /** Random villager-ish appearance. `overrides` wins over everything. */
  function randomAppearance(rng, overrides = {}) {
    const r = rng || new Utils.Random((Math.random() * 1e9) | 0);
    const skins = Object.values(P.skin).filter((s) => s !== P.skin.goblin);
    const cloth = Object.values(P.cloth);
    const build = r.pick(['normal', 'normal', 'normal', 'stout', 'tall']);
    const masc = r.chance(0.55);
    const hairStyle = masc ? r.pick(['short', 'short', 'messy', 'bald', 'curly', 'mohawk']) : r.pick(['long', 'ponytail', 'bun', 'curly', 'short']);
    const app = {
      build,
      skin: r.chance(0.04) ? P.skin.goblin : r.pick(skins),
      hair: r.pick(Object.values(P.hair)),
      hairStyle,
      facial: masc && r.chance(0.45) ? r.pick(['mustache', 'beard', 'stubble', 'goatee', 'bigmustache']) : null,
      brows: r.chance(0.5),
      top: r.pick(cloth),
      top2: r.pick(cloth),
      topStyle: r.pick(masc ? ['shirt', 'shirt', 'vest', 'tunic', 'coat'] : ['shirt', 'dress', 'vest', 'tunic', 'robe']),
      bottom: r.pick([P.cloth.brown, P.cloth.denim, P.cloth.black, P.cloth.tan, P.cloth.navy, P.cloth.olive, P.cloth.gray]),
      shoes: r.pick(Object.values(P.leather)),
      hat: r.chance(0.35) ? r.pick(['cowboy', 'bowler', 'beanie', 'bandana', 'straw', 'feather', 'hood']) : null,
      hatColor: r.pick([P.leather.brown, P.leather.tan, P.cloth.black, P.cloth.maroon, P.cloth.olive, P.cloth.navy, P.cloth.cream]),
      hatBand: r.pick([P.leather.dark, P.cloth.red, P.cloth.black, P.metal.brass]),
      shortSleeves: r.chance(0.3),
      blush: !masc && r.chance(0.5),
      glasses: r.chance(0.08),
      scarf: r.chance(0.08) ? r.pick(cloth) : null,
    };
    return Object.assign(app, overrides);
  }

  // --- sprite with lazy frame cache -----------------------------------------------

  class CharacterSprite {
    constructor(appearance) {
      this.app = Object.assign({ build: 'normal' }, appearance);
      this.pal = resolvePalette(this.app);
      this.cache = new Map();
    }

    static get cellWidth() { return CELL_W; }
    static get cellHeight() { return CELL_H; }

    anim(name) {
      return ANIMS[name] || ANIMS.idle;
    }

    /** Get (and cache) a frame canvas. facing: 1 right, -1 left. */
    frame(animName, index, facing = 1, blink = false) {
      const anim = this.anim(animName);
      const i = ((index % anim.frames) + anim.frames) % anim.frames;
      const key = animName + '|' + i + '|' + facing + '|' + (blink ? 1 : 0);
      let c = this.cache.get(key);
      if (!c) {
        const b = BUILDS[this.app.build] || BUILDS.normal;
        const pose = anim.pose(i, anim.frames, b);
        if (blink && pose.eyes !== 'closed') pose.eyes = 'closed';
        const buf = composeFrame(this.app, this.pal, pose);
        c = buf.toCanvas();
        if (facing < 0) c = NT.Sprite.flip(c);
        this.cache.set(key, c);
      }
      return c;
    }

    /** Draw with feet at (x, y). */
    draw(ctx, animName, index, x, y, facing = 1, blink = false) {
      const c = this.frame(animName, index, facing, blink);
      const ax = facing > 0 ? 11 : CELL_W - 1 - 11;
      ctx.drawImage(c, Math.round(x - ax), Math.round(y - (CELL_H - 1)));
    }
  }

  NT.Characters = {
    BUILDS, ANIMS, HAIR, HATS, MASKS, ITEMS, HAIR_STYLES, BLANKET, COAT,
    CELL_W, CELL_H,
    randomAppearance,
    basePose,
    palette: resolvePalette,
    compose: composeFrame,
    CharacterSprite,
    create: (appearance) => new CharacterSprite(appearance),
  };
})(window.NT);
