/*
 * The glacial frostlands (where koa's blast sends a sword holder): where it starts, and what you say to
 * yourself out there.
 *
 * The lines are voiced - "Voicelines/Glacial Frostlands/Boy" / ".../Girl": (Glacial Frostlands1)-(3) and
 * (5)-(11) in the order they're said (there's no (4)), and in the cave (js/game/states/cave-state.js) two with
 * names: (confusion about cave) and (grunt, breaks lock and jaildoor) - and (woah), in the cell's cutscene
 * (js/game/films/cell-film.js: its words go along the bottom of the film). Past the cave, pushing on into the storm
 * (js/game/play/frost-end.js): (struggling to get through snowstorm); and at the end of it, the black soul
 * (js/game/play/frost-soul.js): what you say there is what you said to the desert's (NT.DesertScene's lines, in
 * "Voicelines/Black Soul"), but for its weakness - (glacial frostlands weakness), in the same folder. Coming down in
 * the snow you say what you said coming down in the desert ("damn." / "ow.", "where am i?": Boy(14)-(15),
 * Girl(17)-(18), in "Voicelines/Marifad Desert"). The text was transcribed from the audio (Whisper): change a line's
 * text here and the subtitles follow. Keep it lowercase (the font has no capitals).
 *
 *   voice   which file: a number (Boy(n) / Girl(n)), the frostlands' own as 'f1'-'f11' (Glacial Frostlands1-11),
 *           or the ones with names ('torches', 'breakIn', 'woah', 'struggle', 'weakness':
 *           NT.Config.assets.voices.boyCave / girlCave)
 *   dur     the file's length in seconds (the text types out across it)
 *   face    your portrait while you say it (NT.Portraits player expressions)
 *   text    with the dialogue box's tags: {shake}..{/}, {SHAKE}..{/}, {wave}..{/}, {ice}..{/}, {dim}..{/}
 *   at      when things happen while it's said (seconds in, from the pauses in the recording)
 *
 * each of them is [boy, girl].
 */
(function (NT) {
  'use strict';

  const LINES = {
    // flat on your back in the snow, having just tried to get up and not managed it (the desert's line)
    land: {
      voice: [14, 17], dur: [1.8, 1.31], face: ['annoyed', 'scream'],
      text: ['{shake}damn.{/}', '{shake}ow.{/}'],
    },
    // on your feet, looking round at a lot of white (the desert's line)
    where: {
      voice: [15, 18], dur: [1.31, 1.88], face: ['confused', 'confused'],
      text: ['where am i?', 'where am i now?'],
    },
    // and then the cold gets in
    cold: {
      voice: ['f1', 'f1'], dur: [3.55, 3.71], face: ['cold', 'cold'],
      text: ['gosh, it\'s way too {ice}{shake}cold{/}{/} out here.', 'it\'s {shake}so{/} {ice}{shake}cold{/}{/}.'],
    },
    // a little way in: this is no good. (rummage: she starts going through her things, at "don't i have...")
    tooCold: {
      voice: ['f2', 'f2'], dur: [3.97, 5.15], face: ['freezing', 'confused'],
      text: ['at this rate, i\'m gonna {ice}freeze{/} to {SHAKE}death{/}!', 'wait... don\'t i have an extra blanket somewhere?'],
      at: [{}, { rummage: 1.75 }],
    },
    // the blanket: he says it holding it up, and wraps it round at "otherwise..." (wrap); she says it wrapped up in it
    blanket: {
      voice: ['f3', 'f3'], dur: [5.96, 2.93], face: ['earnest', 'earnest'],
      text: ['thank god i have an extra blanket. otherwise i would {shake}die{/} out here.', 'thank god, {wave}thank god{/}.'],
      at: [{ wrap: 3.3 }, {}],
    },
    // a long way into the blizzard, the wind drops for a moment, and there's a cave (js/game/play/frost-end.js)
    cave: {
      voice: ['f5', 'f5'], dur: [2.04, 2.12], face: ['smug', 'earnest'],
      text: ['yes! a {wave}cave{/}!', '{shake}finally!{/} a {wave}cave{/}!'],
    },
    // ...and then the wind comes back, worse than ever
    hurry: {
      voice: ['f6', 'f6'], dur: [2.27, 4.05], face: ['alarmed', 'worried'],
      text: ['{shake}shoot{/}, i better hurry.', 'uh-oh... i think it\'s getting {shake}worse{/}. i gotta get there quick!'],
    },
    // past the cave: a wall of white, and the wind throws you back
    tooFar: {
      voice: ['f7', 'f7'], dur: [4.44, 5.07], face: ['freezing', 'cold'],
      text: ['this snowstorm is {SHAKE}so{/} bad. i can\'t even go any further.', 'it\'s {SHAKE}way{/} too bad over here. i can\'t go any further than this.'],
    },
    // ...and once vuka's told you the way on: shoving on into it, a heave at a time, near the end of it
    struggle: {
      voice: ['struggle', 'struggle'], dur: [3.55, 4.44], face: ['scream', 'cold'],
      text: ['{SHAKE}come on!{/}', '{shake}come on{/}, don\'t {SHAKE}die{/} on me, buddy!'],
    },
    // the black soul's weakness, out there in the white (js/game/play/frost-soul.js: the rest of what's said there is
    // the desert's). up: stood up with the snowball you've packed, at "snowballs"; fly: the shot of it coming up off the
    // snow, at "once he starts to fly" / "if he starts flying"
    weakness: {
      voice: ['weakness', 'weakness'], dur: [6.77, 7.0], face: ['curious', 'curious'],
      text: ['since it\'s {ice}snowy{/}, i could probably get {ice}snowballs{/} to throw at him once he starts to fly.', 'because it\'s so {ice}snowy{/}, i could probably get {ice}snowballs{/} to throw at him if he starts flying.'],
      at: [{ up: 3.0, fly: 4.3 }, { up: 3.4, fly: 4.6 }],
    },

    // --- in the cave (js/game/states/cave-state.js) ---------------------------------------------------
    // in out of the wind, and the cave's lit... blue
    torches: {
      voice: ['torches', 'torches'], dur: [2.04, 2.12], face: ['confused', 'skeptical'],
      text: ['why are {ice}blue{/} torches here?', 'what\'s up with the {ice}blue{/} torches?'],
    },
    // at the ring, a whole crowd of them - and in you go
    more: {
      voice: ['f8', 'f8'], dur: [3.4, 2.77], face: ['deadpan', 'annoyed'],
      text: ['there\'s {shake}more{/} of them? {dim}whatever.{/}', 'how many of these guys are gonna {shake}keep coming?{/}'],
    },
    // past their camp, up at a cell in the wall - and a lock on it
    lock: {
      voice: ['f9', 'f9'], dur: [2.19, 2.51], face: ['deadpan', 'skeptical'],
      text: ['a lock. {dim}great.{/}', 'a lock? are you {shake}serious?{/}'],
    },
    // at the lock, getting nowhere with it
    comeOn: {
      voice: ['f10', 'f10'], dur: [1.57, 2.27], face: ['angry', 'angry'],
      text: ['{shake}come on!{/}', '{shake}come on{/} and {SHAKE}break{/} already!'],
    },
    // the lock and the door down at last - and a word for what's left of it ("stupid luck!", says Whisper: it's the lock)
    stupid: {
      voice: ['f11', 'f11'], dur: [1.57, 1.8], face: ['furious', 'furious'],
      text: ['{SHAKE}good god!{/}', '{SHAKE}stupid lock!{/}'],
    },
    // one last go: heaving on it (heave: each strain, from the recording), and on the "ha" it gives (break: the lock and
    // the door go together, right on it)
    breakIn: {
      voice: ['breakIn', 'breakIn'], dur: [3, 3.87], face: ['scream', 'scream'],
      text: ['{shake}hnngh!{/} {shake}hnnngh!{/} {SHAKE}haaah!{/}', '{shake}mmm!{/} {shake}mmm!{/} {shake}mmm!{/} {SHAKE}ha!{/}'],
      at: [{ heave: [0.2, 0.95], break: 2.02 }, { heave: [0.2, 1.05, 2.1], break: 3.1 }],
    },
    // in the cell (its cutscene: js/game/films/cell-film.js) - every torch in it coming on at once, by itself
    woah: {
      voice: ['woah', 'woah'], dur: [2.04, 2.19], face: ['alarmed', 'alarmed'],
      text: ['{SHAKE}woah!{/}', '{SHAKE}woah!{/}'],
    },
  };

  /** The voice file for a line (null if there isn't one). */
  function voiceFile(n, gender) {
    const V = NT.Config.assets.voices;
    const female = gender === 'female';
    if (typeof n === 'string' && /^f\d+$/.test(n)) return (female ? V.girlFrost : V.boyFrost)[Number(n.slice(1)) - 1] || null;
    if (typeof n === 'string') return (female ? V.girlCave : V.boyCave)[n] || null;
    return (female ? V.girl[n - 1] : V.boy[n - 1]) || null;
  }

  /** A line as the dialogue box wants it, for this character: { id, text, face, voice, dur, at }. */
  function line(id, gender) {
    const L = LINES[id], k = gender === 'female' ? 1 : 0;
    return { id, text: L.text[k], face: L.face[k], voice: voiceFile(L.voice[k], gender), dur: L.dur[k], at: L.at ? L.at[k] : {} };
  }

  NT.FrostScene = {
    LINES,
    // the place: its name and what it says under it, and its music (NT.Config.assets.frostMusic)
    title: 'glacial frostlands',
    about: ['a chilly and frosty biome.', 'being here is life-threatening.'],
    line,
    voiceFile,
    /** Every voice file this character's lines use (to load ahead of time). */
    files(gender) {
      return Object.keys(LINES).map((id) => line(id, gender).voice).filter(Boolean);
    },
  };
})(window.NT);
