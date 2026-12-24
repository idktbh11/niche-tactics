/*
 * The greenever forest (where koa's blast sends an archer): where it starts, and what you say to yourself
 * in there.
 *
 * The lines are voiced - "Voicelines/Greenever Forest/Boy" / ".../Girl": (Greenever Forest1)-(8) in the
 * order they're said (the girl's go up to 4: at the gate she isn't voiced yet, and her lines there just type
 * out). Coming down in the moss you say what you said coming down in the desert ("damn." / "ow.", "where am
 * i?": Boy(14)-(15), Girl(17)-(18), in "Voicelines/Marifad Desert"). (7) and (8) are said in the elven
 * kingdom, over the gate: js/data/kingdom-scene.js. The text was
 * transcribed from the audio (Whisper): change a line's text here and the subtitles follow. Keep it
 * lowercase (the font has no capitals).
 *
 *   voice   which file: a number (Boy(n) / Girl(n)), or the forest's own as 'g1'-'g8'
 *   dur     the file's length in seconds (the text types out across it)
 *   face    your portrait while you say it (NT.Portraits player expressions)
 *   text    with the dialogue box's tags: {shake}..{/}, {SHAKE}..{/}, {wave}..{/}, {red}..{/}, {dim}..{/}
 *   at      when things happen while it's said (seconds in, from the pauses in the recording)
 *
 * each of them is [boy, girl].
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

  /** The voice file for a line (null if there isn't one). */
  function voiceFile(n, gender) {
    const V = NT.Config.assets.voices;
    const female = gender === 'female';
    if (typeof n === 'string') return (female ? V.girlForest : V.boyForest)[Number(n.slice(1)) - 1] || null;
    return (female ? V.girl[n - 1] : V.boy[n - 1]) || null;
  }

  /** A line as the dialogue box wants it, for this character: { id, text, face, voice, dur, at }. */
  function line(id, gender) {
    const L = LINES[id], k = gender === 'female' ? 1 : 0;
    return { id, text: L.text[k], face: L.face[k], voice: voiceFile(L.voice[k], gender), dur: L.dur[k], at: L.at ? L.at[k] : {} };
  }

  NT.ForestScene = {
    LINES,
    // the place: its name and what it says under it, and its music (NT.Config.assets.forestMusic)
    title: 'greenever forest',
    about: ['a green, luscious and very deep forest.', 'the trees are so long, you can barely see the sky.'],
    line,
    voiceFile,
    /** Every voice file this character's lines use (to load ahead of time). */
    files(gender) {
      return Object.keys(LINES).map((id) => line(id, gender).voice).filter(Boolean);
    },
  };
})(window.NT);
