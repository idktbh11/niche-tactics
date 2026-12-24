/*
 * The greenever forest (where koa's blast sends an archer): where it starts, and what you say to yourself
 * in there.
 *
 * The lines are voiced - "Voicelines/Greenever Forest/Boy" / ".../Girl": (Greenever Forest1)-(8) in the
 * order they're said (the girl's go up to 4: at the gate she isn't voiced yet, and her lines there just type
 * out). Coming down in the moss you say what you said coming down in the desert ("damn." / "ow.", "where am
 * i?": Boy(14)-(15), Girl(17)-(18), in "Voicelines/Marifad Desert"). (7) and (8) are said in the elven
 * kingdom, over the gate: js/data/kingdom-scene.js - and (9)-(24) round the back of it: js/data/princess-scene.js.
 * Then it's here again (BACK): the light going, with ellia there (js/game/states/backwoods-state.js) - (25), and
 * ellia's (7) - and what's in the black fog (js/game/play/forest-soul.js): (26), ellia's (scream), and what you make of
 * how to beat it, (greenever forest weakness) in "Voicelines/Black Soul". (The rest of what you say to that is what you
 * said to the desert's: NT.DesertScene.) The girl's side of all that isn't recorded yet: the same words, unvoiced.
 * The text was transcribed from the audio (Whisper): change a line's text here and the subtitles follow. Keep it
 * lowercase (the font has no capitals).
 *
 *   voice   which file: a number (Boy(n) / Girl(n)), or the forest's own as 'g1'-'g26' ('e7': ellia's; or by name)
 *   dur     the file's length in seconds (the text types out across it)
 *   face    your portrait while you say it (NT.Portraits player expressions)
 *   text    with the dialogue box's tags: {shake}..{/}, {SHAKE}..{/}, {wave}..{/}, {red}..{/}, {dim}..{/}
 *   at      when things happen while it's said (seconds in, from the pauses in the recording)
 *   said    (BACK) when it's being said, in the file: [[from, to], ...], a stretch for each bit of the text (parted by |s)
 *
 * each of them is [boy, girl] (but BACK's: they're the same for both).
 */
(function (NT) {
  'use strict';

  const LINES = {
    // flat on your back in the moss, having just tried to get up and not managed it (the desert's line)
    land: {
      voice: [14, 17], dur: [1.8, 1.31], face: ['annoyed', 'scream'],
      text: ['{shake}damn.{/}', '{shake}ow.{/}'],
    },
    // on your feet, looking round at a lot of trees (the desert's line)
    where: {
      voice: [15, 18], dur: [1.31, 1.88], face: ['confused', 'confused'],
      text: ['where am i?', 'where am i now?'],
    },
    // and not a sound. (look: over your shoulder; front: and back the other way)
    quiet: {
      voice: ['g1', 'g1'], dur: [5.49, 5.25], face: ['wary', 'wary'],
      text: ['this place is {dim}too quiet{/}. i feel like something is gonna come out and {red}ambush{/} me.', 'okay, this place is {dim}way too quiet{/}. something is {red}definitely{/} here.'],
      at: [{ look: 0.9, front: 2.5, look2: 3.6, front2: 4.9 }, { look: 0.9, front: 2.9, look2: 3.4, front2: 4.7 }],
    },
    // an acorn came down on your head. (crouch: down you go, at "stay on my guard" / "watch myself")
    guard: {
      voice: ['g2', 'g2'], dur: [6.03, 4.28], face: ['earnest', 'worried'],
      text: ['i should probably stay on my guard at all times. otherwise, this could get {red}ugly{/}.', 'i should probably watch myself. hopefully nobody {red}ambushes{/} me.'],
      at: [{ crouch: 0.95, look: 3.2, front: 4.9 }, { crouch: 0.85, look: 2.1, front: 3.5 }],
    },
    // a hand back to the quiver... (whatever: oh well)
    arrows: {
      voice: ['g3', 'g3'], dur: [4.28, 5.8], face: ['worried', 'alarmed'],
      text: ['i don\'t even think i have arrows for this. {dim}whatever.{/}', 'oh my gosh, i\'m gonna {shake}run out of arrows.{/} you know what? {dim}whatever.{/}'],
      at: [{ whatever: 2.75 }, { whatever: 3.6 }],
    },
    // a long way in: the bushes
    follow: {
      voice: ['g4', 'g4'], dur: [4.21, 3.4], face: ['wary', 'alarmed'],
      text: ['okay, yeah, something is {red}100%{/} following me.', 'oh god, something {shake}really is{/} {red}following{/} me!'],
      at: [{ look: 0.8, front: 3.2 }, { look: 1.1, front: 2.8 }],
    },
    // the end of it: a gate, and a big one (there's no girl's recording of this or the next yet: hers are unvoiced)
    gate: {
      voice: ['g5', 'g5'], dur: [3.16, 2.4], face: ['confused', 'confused'],
      text: ['what the... {shake}a gate?{/}', 'what the... {shake}a gate?{/}'],
    },
    // ...well, then
    climb: {
      voice: ['g6', 'g6'], dur: [5.49, 3.6], face: ['deadpan', 'deadpan'],
      text: ['uh... i think i\'ll just climb over it, i guess.', 'uh... i think i\'ll just climb over it, i guess.'],
    },
  };

  // round the back of the elven kingdom, with ellia
  const BACK = {
    // the sun going out, all at once
    going: { who: 'ellia', voice: 'e7', dur: 3.47, face: 'scared', said: [[0.38, 1.96]], text: '{shake}what\'s going on?{/}' },
    // ...and you've noticed (sky: looking at it)
    sky: { voice: 'g25', dur: 3.71, face: 'confused', said: [[0.22, 0.62], [1.09, 2.34]], text: 'what the...| why is the {dim}sky{/}...?', at: { sky: 1.05 } },
    // the black soul's beam, and the two of you out from under it
    scream: { who: 'ellia', voice: 'scream', dur: 2.43, face: 'scream', said: [[0.09, 1.02]], text: '{SHAKE}aaaaah!{/}' },
    // to her, with it stood there (behind: round behind you she goes)
    behind: { voice: 'g26', dur: 3.47, face: 'steady', said: [[0, 0.79], [1.03, 1.9]], text: 'it\'s all right!| {gold}stay behind me!{/}', at: { behind: 1.0 } },
    // what might work on it (sky: up goes the bow; light: what that'd look like)
    weakness: { voice: 'soul', dur: 6.5, face: 'earnest', said: [[0.18, 2.08], [2.91, 5.04]], text: 'if i shoot at the {gold}sky{/} while it\'s down,| i could probably bring {gold}light{/} to see better.', at: { sky: 0.7, light: 3.5 } },
  };

  /** The voice file for a line (null if there isn't one). */
  function voiceFile(n, gender) {
    const V = NT.Config.assets.voices;
    const female = gender === 'female';
    if (n === 'scream') return V.elliaScream;
    if (n === 'soul') return female ? null : V.boyForestSoul;
    if (typeof n === 'string' && n[0] === 'e') return V.ellia[Number(n.slice(1)) - 1] || null;
    if (typeof n === 'string') return (female ? V.girlForest : V.boyForest)[Number(n.slice(1)) - 1] || null;
    return (female ? V.girl[n - 1] : V.boy[n - 1]) || null;
  }

  /** A line as the dialogue box wants it, for this character: { id, text, face, voice, dur, at } (and who, sync, said, end: NT.PrincessScene.line). */
  function line(id, gender) {
    const B = BACK[id];
    if (B) return Object.assign({ id, at: B.at || {} }, NT.PrincessScene.line(Object.assign({ who: 'you' }, B), gender), { voice: voiceFile(B.voice, gender) });
    const L = LINES[id], k = gender === 'female' ? 1 : 0;
    return { id, text: L.text[k], face: L.face[k], voice: voiceFile(L.voice[k], gender), dur: L.dur[k], at: L.at ? L.at[k] : {} };
  }

  NT.ForestScene = {
    LINES, BACK,
    // the place: its name and what it says under it, and its music (NT.Config.assets.forestMusic)
    title: 'greenever forest',
    about: ['a green, luscious and very deep forest.', 'the trees are so long, you can barely see the sky.'],
    line,
    voiceFile,
    /** Every voice file this character's lines use (to load ahead of time): in the forest - or (back) round the back of the kingdom. */
    files(gender, back = false) {
      return Object.keys(back ? BACK : LINES).map((id) => line(id, gender).voice).filter(Boolean);
    },
  };
})(window.NT);
