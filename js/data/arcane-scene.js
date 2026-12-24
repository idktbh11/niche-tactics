/*
 * The arcane dimension (where koa's blast sends a mage): where it starts, and what you say to yourself in there.
 *
 * The lines are voiced - "Voicelines/Arcane Dimension/Boy" / ".../Girl": (Arcane Dimension1)-(4) in the order
 * they're said. Coming down on the rocks you say what you said coming down in the desert ("damn." / "ow.",
 * "where am i?": Boy(14)-(15), Girl(17)-(18), in "Voicelines/Marifad Desert"). The text was transcribed from the
 * audio (Whisper): change a line's text here and the subtitles follow. Keep it lowercase (the font has no capitals).
 *
 *   voice   which file: a number (Boy(n) / Girl(n)), or 1-4 as 'a1'-'a4' (the dimension's own)
 *   dur     the file's length in seconds (the text types out across it)
 *   face    your portrait while you say it (NT.Portraits player expressions)
 *   text    with the dialogue box's tags: {shake}..{/}, {SHAKE}..{/}, {wave}..{/}, {red}..{/}, {purple}..{/}, {dim}..{/}
 *   at      when things happen while it's said (seconds in, from the pauses in the recording)
 *
 * each of them is [boy, girl].
 */
(function (NT) {
  'use strict';

  const LINES = {
    // flat on your back on the rocks, having just tried to get up and not managed it (the desert's line)
    land: {
      voice: [14, 17], dur: [1.8, 1.31], face: ['annoyed', 'scream'],
      text: ['{shake}damn.{/}', '{shake}ow.{/}'],
    },
    // on your feet, looking round at a purple sky (the desert's line)
    where: {
      voice: [15, 18], dur: [1.31, 1.88], face: ['confused', 'confused'],
      text: ['where am i?', 'where am i now?'],
    },
    // a few steps on, your hands are fizzing. (round: looking about for where it's coming from)
    radiation: {
      voice: ['a1', 'a1'], dur: [3.63, 2.35], face: ['confused', 'worried'],
      text: ['this is {wave}radiation{/}? from where?', 'is this... {wave}radiation{/}?'],
      at: [{ round: 2.5 }, { round: 1.2 }],
    },
    // further on, and it's worse: no further without a barrier
    worse: {
      voice: ['a2', 'a2'], dur: [6.43, 3.79], face: ['worried', 'alarmed'],
      text: ['okay, the radiation\'s getting {red}bad{/} now. i can\'t walk any further without a {purple}barrier{/}.', 'i feel like walking any further than this is gonna {shake}melt{/} me.'],
    },
    // the barrier: he puts it up and then hopes; she wonders out loud, and then puts it up (cast: from here)
    barrier: {
      voice: ['a3', 'a3'], dur: [3.47, 4.21], face: ['wary', 'skeptical'],
      text: ['hopefully this will last, otherwise i\'m {red}cooked{/}.', 'i guess a {purple}mana barrier{/} can protect me... right?'],
      at: [{}, { cast: 3.0 }],
    },
    // a long way in: the barrier rattling. (look: round at it; front: and on)
    rattle: {
      voice: ['a4', 'a4'], dur: [4.91, 4.13], face: ['alarmed', 'scream'],
      text: ['shoot, the barrier\'s starting to {shake}rattle{/}. i better hurry this up.', '{shake}oh no no no{/}, that\'s not good. i better hurry!'],
      at: [{ look: 1.33, front: 3.4 }, { look: 1.42, front: 2.67 }],
    },
  };

  /** The voice file for a line (null if there isn't one). */
  function voiceFile(n, gender) {
    const V = NT.Config.assets.voices;
    const female = gender === 'female';
    if (typeof n === 'string') return (female ? V.girlArcane : V.boyArcane)[Number(n.slice(1)) - 1] || null;
    return (female ? V.girl[n - 1] : V.boy[n - 1]) || null;
  }

  /** A line as the dialogue box wants it, for this character: { id, text, face, voice, dur, at }. */
  function line(id, gender) {
    const L = LINES[id], k = gender === 'female' ? 1 : 0;
    return { id, text: L.text[k], face: L.face[k], voice: voiceFile(L.voice[k], gender), dur: L.dur[k], at: L.at ? L.at[k] : {} };
  }

  NT.ArcaneScene = {
    LINES,
    // the place: its name and what it says under it, and its music (NT.Config.assets.arcaneMusic)
    title: 'arcane dimension',
    about: ['a strange realm of floating islands and crystals.', 'the air itself is full of mana. too much of it.'],
    line,
    voiceFile,
    /** Every voice file this character's lines use (to load ahead of time). */
    files(gender) {
      return Object.keys(LINES).map((id) => line(id, gender).voice).filter(Boolean);
    },
  };
})(window.NT);
