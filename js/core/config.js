/*
 * Centralized configuration. Tweak numbers here instead of hunting through
 * systems. Anything that depends on asset files lives in `assets`.
 */
(function (NT) {
  'use strict';

  // Voice files: Voicelines/<place>/<whose voice>/<name>.mp3 (see `voices` below)
  const NEUTRAL = 'Neutral', ROOM = 'Koa\'s Room', DESERT = 'Marifad Desert', SOUL = 'Black Soul', FROST = 'Glacial Frostlands', FOREST = 'Greenever Forest', KINGDOM = 'Elven Kingdom', ARCANE = 'Arcane Dimension';
  const voice = (place, who, name) => 'Voicelines/' + place + '/' + who + '/' + name + '.mp3';

  NT.Config = {
    title: 'niche tactics',
    version: '0.1.0',
    buildLabel: 'pre-alpha',

    // Internal (virtual) resolution. Everything is drawn at this size and
    // scaled up with nearest-neighbour filtering.
    width: 640,
    height: 360,

    loop: {
      fixedStep: 1 / 60,
      maxFrameTime: 0.25,
      maxStepsPerFrame: 8,
    },

    storage: {
      settingsKey: 'nicheTactics.settings',
      settingsVersion: 1,
      savesKey: 'nicheTactics.saves',
      sessionPrefix: 'nicheTactics.session.',
    },

    saves: {
      maxSlots: 10,
    },

    assets: {
      images: {
        logo: 'assets/ui/logo.png',
        classTitle: 'assets/classes/choose-your-class.png',
        classCards: {
          fighter: 'assets/classes/fighter.png',
          'sword-holder': 'assets/classes/sword-holder.png',
          archer: 'assets/classes/archer.png',
          mage: 'assets/classes/mage.png',
        },
      },
      // The songs that ship with the project (placed in the project root).
      // To move them into assets/music/, only these paths need to change.
      // The menu shuffles these; the `opener` plays first when the game starts.
      music: [
        { id: 'main', title: 'main theme', src: 'main theme.mp3', opener: true },
        { id: 'funktastic', title: 'funktastic', src: 'Funktastic.mp3' },
        { id: 'groove', title: 'get a groove-on', src: 'Get A Groove-On.mp3' },
        { id: 'jazz', title: 'jazz-like', src: 'Jazz-like.mp3' },
      ],
      // Loops on the class select screen.
      classMusic: { id: 'class-select', title: 'class select', src: 'Class Select.mp3' },
      // Loops out in the desert, once the mask is on.
      desertMusic: { id: 'marifad-desert', title: 'marifad desert', src: 'Marifad Desert.mp3' },
      // Loops out in the frostlands, once the blanket is on.
      frostMusic: { id: 'glacial-frostlands', title: 'glacial frostlands', src: 'Glacial Frostlands.mp3' },
      // Loops in the frostlands' cave while the goblins' ring is on (the three waves).
      goblinMusic: { id: 'goblin-wave', title: 'goblin wave', src: 'Goblin Wave.mp3' },
      // Loops out in the forest, once you're on your guard.
      forestMusic: { id: 'greenever-forest', title: 'greenever forest', src: 'Greenever Forest.mp3' },
      // Loops in the elven kingdom (js/game/states/kingdom-state.js) while you're sneaking through it: over its gate,
      // past the guards and past all the townsfolk...
      sneakMusic: { id: 'kingdom-sneak', title: 'sneaking in the kingdom', src: 'The song that plays during the sneaking in that kingdom.mp3' },
      // ...and once you're past them all: the castle district, the castle's hall, the training grounds.
      kingdomMusic: { id: 'elven-kingdom', title: 'elven kingdom', src: 'Elven Kingdom.mp3' },
      // Loops round the back of the kingdom, from when ellia comes along with you (js/game/states/backwoods-state.js):
      // the forest's own song, gone wrong.
      alteredMusic: { id: 'greenever-forest-altered', title: 'greenever forest (altered)', src: 'Greenever Forest(altered).mp3' },
      // Loops out in the arcane dimension, once the barrier's up.
      arcaneMusic: { id: 'arcane-dimension', title: 'arcane dimension', src: 'Arcane Dimension.mp3' },
      // Sound files. Every other sound effect is synthesized (js/systems/audio.js).
      sounds: {
        bwap: 'bwap.ogg',
        bwapmultiple: 'bwapmultiple.ogg',
      },
      // Voiced dialogue, in Voicelines/ - a folder for each place, and in it a folder for each voice:
      //   Neutral             reactions used in more than one place: Boy(9) / Girl(13) (the "huh?") and the screams
      //   Koa's Room          Boy(1-13) / Girl(1-16) and Girl(extra); Koa: Koa(n), and Koa(n)[girlv] for the girl's talk
      //   Marifad Desert      Boy(14-26) / Girl(17-21) - Boy(18) / Girl(21) the wind picking up, Boy(19-26) and Boy(oh)
      //                       the talk with draxal - the refusals, the far end's lines; Draxal: all of his
      //   Black Soul          what you say when it turns up (her scream is her scream from koa's room). The
      //                       frostlands' has its own weakness, (glacial frostlands weakness): the snowballs; and so has
      //                       the forest's, (greenever forest weakness): the sky (the boy's only, so far)
      //   Glacial Frostlands  Boy(Glacial Frostlands1-3) / Girl(Glacial Frostlands1-3): the cold, then the blanket;
      //                       (5-7): a cave!, getting worse - hurry, no going any further than this. (There's no (4).)
      //                       In the cave: (confusion about cave) the blue torches, (8) more goblins, (9) a lock,
      //                       (10)-(11) at the lock, (grunt, breaks lock and jaildoor) and it gives; (woah) in the
      //                       cell, when the torches all come on at once (its cutscene: js/game/films/cell-film.js).
      //                       (12)-(26): the talk with vuka, in the cell (js/data/vuka-scene.js). Vuka: Vuka(1-21),
      //                       all of hers, in the order she says them. (No girl's side of the talk recorded yet.)
      //                       (struggling to get through snowstorm): pushing on into it, past the cave, near the end.
      //                       (Landing there, you say the desert's "damn." / "ow." and "where am i?" too)
      //   Greenever Forest    Boy(Greenever Forest1-4) / Girl(Greenever Forest1-4): too quiet, on your guard, the arrows,
      //                       then (a long way in) something following you. (Landing there: the desert's lines too)
      //                       Boy(5-8), the boy's only: (5) a gate? (its file: "boy(Greenever Forest 5)"), (6) climbing
      //                       over it, then in the kingdom (7) i gotta hide!, (8) populated like hell. And round the back
      //                       of the kingdom, the talk with the princesses (js/data/princess-scene.js): Boy(9-24) ((21)'s
      //                       file: "Boy(Greenever Forest 21)"), Elysia(1-16), Ellia(1-6), and the two spies' in Spies:
      //                       Spy(1)[1-3], Spy(2)[1-6], and what each says to an arrow: [scream]. Then on through the
      //                       trees with ellia, and the sky going black (js/game/play/dark-forest.js): Ellia(7), Boy(25) -
      //                       and at the end of it, the black soul (js/game/play/forest-soul.js): Ellia(scream), Boy(26)
      //   Elven Kingdom       the kingdom past that gate (js/data/kingdom-scene.js), a folder for each voice:
      //                       Boy: the guards seen, caught by the townsfolk (and trampled), the door locked behind you,
      //                       the training grounds (twice), and guard 3 breaking in. (No girl's recorded yet.)
      //                       Elf Guards: guard 1 and guard 2's talk, their lines when they catch you (1[if caught],
      //                       2[if caught]) and when the townsfolk do ([1], [2]); guard 3's, breaking in. (The [1] was
      //                       an mp4: its sound's in the mp3 beside it.)
      //                       Elf Civilians: the townsfolk seeing you (1, 2 the grown-ups', 3 a kid's)
      //   Arcane Dimension    Boy(Arcane Dimension1-4) / Girl(Arcane Dimension1-4): radiation?, no further without a barrier,
      //                       the barrier, then (a long way in) the barrier rattling. (Landing there: the desert's lines too)
      // The numbered files are numbered in the order they're said. (Boy(10) became Koa(17): the slot is empty,
      // the numbers after it stay as they are.)
      voices: {
        koa: Array.from({ length: 17 }, (_, i) => voice(ROOM, 'Koa', 'Koa(' + (i + 1) + ')')),
        koaGirl: Array.from({ length: 12 }, (_, i) => voice(ROOM, 'Koa', 'Koa(' + (i + 1) + ')[girlv]')),
        boy: [1, 2, 3, 4, 5, 6, 7, 8, 9, null, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26].map((n) => (n ? voice(n === 9 ? NEUTRAL : n <= 13 ? ROOM : DESERT, 'Boy', 'Boy(' + n + ')') : null)),
        boyScream: voice(NEUTRAL, 'Boy', 'Boy(scream)'),
        boyRefusal: [voice(DESERT, 'Boy', 'Boy(refusal1)')],
        // the far end of the desert (the wall, shelter, a locked door, the key, the claws, the control room), then the black soul
        boyEnd: {
          wall: voice(DESERT, 'Boy', 'Boy(wall reaction)'), shelter: voice(DESERT, 'Boy', 'Boy(shelter)'), locked: voice(DESERT, 'Boy', 'Boy(locked out)'), key: voice(DESERT, 'Boy', 'Boy(key)'), oh: voice(DESERT, 'Boy', 'Boy(oh)'), claws: voice(DESERT, 'Boy', 'Boy(finding Wall-Climbing Claws)'), buttons: voice(DESERT, 'Boy', 'boy(button complain)'), opened: voice(DESERT, 'Boy', 'boy(wall open reaction)'),
          soul1: voice(SOUL, 'Boy', 'Boy(reaction to black soul)'), scream2: voice(SOUL, 'Boy', 'Boy(scream2)'), soul2: voice(SOUL, 'Boy', 'Boy(reaction to black soul2)'), soulThink: voice(SOUL, 'Boy', 'Boy(thinking about how to beat black soul)'), soulPause: voice(SOUL, 'Boy', 'Boy(pause)'), soulThink2: voice(SOUL, 'Boy', 'Boy(thinking about how to beat black soul 2)'), soulThink3: voice(SOUL, 'Boy', 'Boy(thinking about how to beat black soul 3)'), beforeRoar: voice(SOUL, 'Boy', 'Boy(before roar)'), afterRoar: voice(SOUL, 'Boy', 'Boy(after roar)'),
        },
        girl: Array.from({ length: 21 }, (_, i) => voice(i === 12 ? NEUTRAL : i < 16 ? ROOM : DESERT, 'Girl', 'Girl(' + (i + 1) + ')')),
        girlScream: voice(NEUTRAL, 'Girl', 'Girl(scream)'),
        girlExtra: voice(ROOM, 'Girl', 'Girl(extra)'),
        girlRefusal: [voice(DESERT, 'Girl', 'Girl(refusal1)')],
        girlEnd: {
          wall: voice(DESERT, 'Girl', 'Girl(wall reaction)'), shelter: voice(DESERT, 'Girl', 'Girl(shelter)'), locked: voice(DESERT, 'Girl', 'Girl(locked out)'), key: voice(DESERT, 'Girl', 'Girl(key)'), claws: voice(DESERT, 'Girl', 'Girl(finding wall-climbing claws)'), buttons: voice(DESERT, 'Girl', 'girl(button complain)'), opened: voice(DESERT, 'Girl', 'girl(wall open reaction)'),
          soul1: voice(SOUL, 'Girl', 'Girl(reaction to black soul)'), scream2: voice(NEUTRAL, 'Girl', 'Girl(scream)'), soul2: voice(SOUL, 'Girl', 'Girl(reaction to black soul2)'), soulThink: voice(SOUL, 'Girl', 'Girl(thinking about how to beat black soul)'), soulPause: voice(SOUL, 'Girl', 'Girl(pause)'), soulThink2: voice(SOUL, 'Girl', 'Girl(thinking about how to beat black soul 2)'), soulThink3: voice(SOUL, 'Girl', 'Girl(thinking about how to beat black soul 3)'), beforeRoar: voice(SOUL, 'Girl', 'Girl(before roar)'), afterRoar: voice(SOUL, 'Girl', 'Girl(after roar)'), // (scream2: her scream from koa's room)
        },
        // the glacial frostlands (js/data/frost-scene.js), in the order they're said (no (4): its slot's empty); 12-26 are
        // the talk with vuka (js/data/vuka-scene.js)
        boyFrost: Array.from({ length: 26 }, (_, i) => (i === 3 ? null : voice(FROST, 'Boy', 'Boy(Glacial Frostlands' + (i + 1) + ')'))),
        girlFrost: [1, 2, 3, null, 5, 6, 7, 8, 9, 10, 11].map((n) => (n ? voice(FROST, 'Girl', 'Girl(Glacial Frostlands' + n + ')') : null)),
        // ...and the ones with names: in its cave (js/game/states/cave-state.js), and at its end (js/game/play/frost-end.js:
        // the push through the storm; js/game/play/frost-soul.js: the black soul's weakness, out there). (Her struggling
        // file's name has no ")": that's its name.)
        boyCave: { torches: voice(FROST, 'Boy', 'Boy(confusion about cave)'), breakIn: voice(FROST, 'Boy', 'Boy(grunt, breaks lock and jaildoor)'), woah: voice(FROST, 'Boy', 'boy(woah)'), struggle: voice(FROST, 'Boy', 'boy(struggling to get through snowstorm)'), weakness: voice(SOUL, 'Boy', 'boy(glacial frostlands weakness)') },
        girlCave: { torches: voice(FROST, 'Girl', 'Girl(confusion about cave)'), breakIn: voice(FROST, 'Girl', 'Girl(grunt, breaks lock and jaildoor)'), woah: voice(FROST, 'Girl', 'girl(woah)'), struggle: voice(FROST, 'Girl', 'girl(struggling to get through snowstorm'), weakness: voice(SOUL, 'Girl', 'girl(glacial frostlands weakness)') },
        // the greenever forest (js/data/forest-scene.js), in the order they're said: (5)-(8) the boy's only - the gate at
        // the far end of it, then inside the kingdom (js/data/kingdom-scene.js) - and (9)-(24) the talk with the princesses,
        // round the back of it (js/data/princess-scene.js); (25) and (26), the end of it (js/data/forest-scene.js again).
        // ((5)'s and (21)'s files are named their own way.)
        boyForest: Array.from({ length: 26 }, (_, i) => voice(FOREST, 'Boy', i === 4 ? 'boy(Greenever Forest 5)' : i === 20 ? 'Boy(Greenever Forest 21)' : 'Boy(Greenever Forest' + (i + 1) + ')')),
        girlForest: [1, 2, 3, 4].map((n) => voice(FOREST, 'Girl', 'Girl(Greenever Forest' + n + ')')),
        boyForestSoul: voice(SOUL, 'Boy', 'boy(greenever forest weakness)'), // (what might work on the black soul, in there)
        // ...theirs: elysia's and ellia's, in order, and the two spies' (one's and two's, and what each says to an arrow)
        elysia: Array.from({ length: 16 }, (_, i) => voice(FOREST, 'Elysia', 'Elysia(' + (i + 1) + ')')),
        ellia: Array.from({ length: 7 }, (_, i) => voice(FOREST, 'Ellia', 'Ellia(' + (i + 1) + ')')),
        elliaScream: voice(FOREST, 'Ellia', 'Ellia(scream)'),
        spies: {
          one: [1, 2, 3].map((n) => voice(FOREST, 'Spies', 'Spy(1)[' + n + ']')), oneScream: voice(FOREST, 'Spies', 'Spy(1)[scream]'),
          two: [1, 2, 3, 4, 5, 6].map((n) => voice(FOREST, 'Spies', 'Spy(2)[' + n + ']')), twoScream: voice(FOREST, 'Spies', 'Spy(2)[scream]'),
        },
        // the elven kingdom (js/data/kingdom-scene.js): yours, the guards', the townsfolk's
        boyKingdom: {
          guards: voice(KINGDOM, 'Boy', 'Boy(noticing the 2 guards)'), seen: voice(KINGDOM, 'Boy', 'boy(if caught by the elf civillians)'), trampled: voice(KINGDOM, 'Boy', 'Boy(if caught by the civillians then trampled on by guards)'),
          locked: voice(KINGDOM, 'Boy', 'boy(reaction to locking the door between the hall and the training grounds)'), grounds: voice(KINGDOM, 'Boy', 'Boy(examining the training ground)'), grounds2: voice(KINGDOM, 'Boy', 'Boy(examining the training grounds2)'),
          brokeIn: voice(KINGDOM, 'Boy', 'boy(reaction after elf guard 3 breaks in)'),
        },
        elfGuards: {
          lookout: voice(KINGDOM, 'Elf Guards', 'Elf Guard(1)'), roger: voice(KINGDOM, 'Elf Guards', 'Elf Guard(2)'),
          caught1: voice(KINGDOM, 'Elf Guards', 'Elf Guard(1[if caught])'), caught2: voice(KINGDOM, 'Elf Guards', 'Elf Guard(2[if caught])'),
          getHim: voice(KINGDOM, 'Elf Guards', 'elf guard(if u get caught by civillians)[1]'), seeHim: voice(KINGDOM, 'Elf Guards', 'elf guard(if u get caught by civillians)[2]'),
          handsUp: voice(KINGDOM, 'Elf Guards', 'Elf guard(3[the one that comes in after busting down the locked door])'),
        },
        elfCivilians: [voice(KINGDOM, 'Elf Civilians', 'Random elf cilvillian(if u get caught1)'), voice(KINGDOM, 'Elf Civilians', 'Random elf cilvillian(if u get caught2)'), voice(KINGDOM, 'Elf Civilians', 'Random elf civillian(if u get caught3)')],
        // the arcane dimension (js/data/arcane-scene.js), in the order they're said
        boyArcane: [1, 2, 3, 4].map((n) => voice(ARCANE, 'Boy', 'Boy(Arcane Dimension' + n + ')')),
        girlArcane: [1, 2, 3, 4].map((n) => voice(ARCANE, 'Girl', 'Girl(Arcane Dimension' + n + ')')),
        // vuka, in the cell (js/data/vuka-scene.js): her lines, in order
        vuka: Array.from({ length: 21 }, (_, i) => voice(FROST, 'Vuka', 'Vuka(' + (i + 1) + ')')),
        vukaAgain: voice(FROST, 'Vuka', 'Vuka(if we try to talk to her again)'), // (...and when you talk to her again, after)
        // draxal, in the barn (js/data/draxal-scene.js): his lines in order, then what he says when you talk to him again
        draxal: Array.from({ length: 11 }, (_, i) => voice(DESERT, 'Draxal', 'Draxal(' + (i + 1) + ')')),
        draxalMore: { question: voice(DESERT, 'Draxal', 'Draxal(question)'), option1: voice(DESERT, 'Draxal', 'Draxal(option1)'), option2: voice(DESERT, 'Draxal', 'Draxal(option2)'), option3: voice(DESERT, 'Draxal', 'Draxal(option3)'), option4: voice(DESERT, 'Draxal', 'Draxal(option4)') },
      },
    },

    audio: {
      musicFadeIn: 2.0,
      gapBetweenTracks: 1.2,
      duckLevel: 0.25,
    },

    logo: {
      // Display width (internal pixels) and anchor of the title logo.
      width: 300,
      centerY: 58,
      swayDegrees: 3.4,
      swayPeriod: 4.8,
      // Face features measured in logo.png source pixels.
      artPixel: 22,
      faces: [
        { eyes: [[123, 261, 44, 44], [249, 261, 44, 44]], mouth: [148, 356, 120, 20] },
        { eyes: [[1657, 261, 44, 44], [1782, 261, 44, 44]], mouth: [1681, 356, 120, 20] },
      ],
    },

    menu: {
      buttonWidth: 116,
      buttonHeight: 22,
      buttonGap: 6,
      buttonsTop: 152,
      idleSleepSeconds: 45,
    },

    classSelect: {
      blackSeconds: 2, // black screen before "choose your class" slams in
      slamInterval: 0.6, // between the title and each card
      cardWidth: 132,
      cardHeight: 178,
      cardGap: 18,
      cardTop: 144,
      titleWidth: 164,
      titleCenterY: 56,
      zoomTime: 1.1, // the final zoom into the chosen card (bwapmultiple is ~1.1s)
    },

    reveal: {
      menuDropTime: 0.55,
      descendTime: 2.5,
      ascendTime: 1.7,
      undergroundHeight: 360,
      line: "Get your ass back to the main menu, there ain't nothing here for you to look at yet.",
    },
  };

  /**
   * Every song in the game: the menu's, then the rest, in the order they're listed in `assets` (anything in there with
   * a title and a src). The record room (js/game/states/ost-state.js) goes by this, so a song added up there is on its
   * wall too.
   */
  NT.Config.songs = () => [].concat(...Object.values(NT.Config.assets)).filter((a) => a && a.title && a.src);
})(window.NT);
