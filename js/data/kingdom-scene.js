/*
 * The elven kingdom (over the gate at the end of the greenever forest: js/game/states/kingdom-state.js): what you say
 * in there, what its guards say, and what its people scream when they see you.
 *
 * The lines are voiced. Yours are in "Voicelines/Elven Kingdom/Boy", but for two that are in "Voicelines/Greenever
 * Forest/Boy" (Greenever Forest7, 8: 'g7', 'g8'). There's no girl's recording of any of them yet: hers are the same
 * words, unvoiced (dur: how long they stay up). The guards' are in ".../Elf Guards" (the one that says "get him!" was an
 * mp4: it's been made an mp3 next to it); the townsfolk's in ".../Elf Civilians". The text was transcribed from the
 * audio (Whisper): change a line's text here and the subtitles follow. Keep it lowercase (the font has no capitals).
 *
 *   LINES        yours, as the forest's are (js/data/forest-scene.js): voice (a name in NT.Config.assets.voices.
 *                boyKingdom, 'g7'/'g8', or null), dur, face (NT.Portraits player expressions), text, at - each
 *                [boy, girl]
 *   GUARD_LINES  theirs: who ('g1' the old hand, 'g2' the new one, 'g3' the big one: js/art/elves/guards.js), voice
 *                (a name in voices.elfGuards), dur, face (js/art/elves/guard-portraits.js), text. They say "him"
 *                whoever you are (that's how they were recorded)
 *   FOLK_LINES   a townsperson's, when one sees you (said over their head, not in the box): each townsperson has
 *                the one that's in their own voice (js/art/elves/civilians.js: voice 1, a woman; 2, a younger
 *                woman; 3, a child - 0, none: the men, who don't notice you)
 *
 * heard: (in the lines being caught in the market's cut to; 0 or none: not timed) how far into it, seconds, the words
 * are over - there's a second or more of nothing on the end of every recording, and the guards don't wait for that. go:
 * when he's got as far as "get him!", and they're off.
 */
(function (NT) {
  'use strict';

  const LINES = {
    // round the corner, two of them, talking
    guards: {
      voice: ['guards', null], dur: [3.47, 2.4], face: ['deadpan', 'deadpan'],
      text: ['there\'s guards. {dim}great.{/}', 'there\'s guards. {dim}great.{/}'],
    },
    // ...and they're coming this way
    hide: {
      voice: ['g7', null], dur: [3.4, 2.4], face: ['alarmed', 'alarmed'],
      text: ['{shake}shoot!{/} i gotta hide!', '{shake}shoot!{/} i gotta hide!'],
    },
    // through the arch, into the market: people everywhere
    crowd: {
      voice: ['g8', null], dur: [6.92, 4.6], face: ['annoyed', 'annoyed'],
      text: ['damn, this place is populated like hell. now i gotta hide from {red}everyone!{/}', 'damn, this place is populated like hell. now i gotta hide from {red}everyone!{/}'],
    },
    // one of them's seen you, and is screaming about it
    seen: {
      voice: ['seen', null], dur: [2.93, 1.8], heard: [1.55, 1.6], face: ['alarmed', 'alarmed'],
      text: ['{shake}oh, shit!{/}', '{shake}oh, shit!{/}'],
    },
    // ...and the guards, both of them, nearly on you - and then on you (the scream's the first three quarters of a second
    // of it: js/game/states/kingdom-state.js lands them on the end of it)
    trampled: {
      voice: ['trampled', null], dur: [2.27, 1.6], heard: [0.6, 0.6], face: ['scream', 'scream'],
      text: ['{SHAKE}ahhh!{/}', '{SHAKE}ahhh!{/}'],
    },
    // the door to the training grounds bolted behind you
    locked: {
      voice: ['locked', null], dur: [3.24, 2.4], face: ['earnest', 'earnest'],
      text: ['phew, no more hiding!', 'phew, no more hiding!'],
    },
    // and what's out here
    grounds: {
      voice: ['grounds', null], dur: [4.83, 2.8], face: ['curious', 'curious'],
      text: ['woah! a whole training ground?', 'woah! a whole training ground?'],
    },
    grounds2: {
      voice: ['grounds2', null], dur: [4.21, 3], face: ['smug', 'smug'],
      text: ['i can just tell this is a {wave}rich{/} kingdom.', 'i can just tell this is a {wave}rich{/} kingdom.'],
    },
    // the bolted door, in pieces, and a guard in it
    brokeIn: {
      voice: ['brokeIn', null], dur: [2.59, 1.6], face: ['annoyed', 'annoyed'],
      text: ['{shake}oh, come on!{/}', '{shake}oh, come on!{/}'],
    },
  };

  const GUARD_LINES = {
    // round the corner: the old hand, putting the new one straight
    lookout: { who: 'g1', voice: 'lookout', dur: 6.35, face: 'explain', text: 'alright, keep your guard out, mate. we gotta make sure none of these {red}spies{/} come into our kingdom, yeah?' },
    roger: { who: 'g2', voice: 'roger', dur: 2.43, face: 'proud', text: 'roger that, mate.' },
    // you, seen
    caught1: { who: 'g1', voice: 'caught1', dur: 4.28, face: 'shout', text: 'i caught my eye on the spy! {red}get him!{/}' },
    caught2: { who: 'g2', voice: 'caught2', dur: 3.32, face: 'shout', text: 'found one! {red}get on him!{/}' },
    // ...seen by somebody in the market, screaming about it: here they come (just the one of them says it - the old hand
    // the first time, the new one the next, and so on, turn about)
    getHim: { who: 'g1', voice: 'getHim', dur: 1.65, heard: 1.1, go: 0.5, face: 'shout', text: '{red}get him!{/}' },
    seeHim: { who: 'g2', voice: 'seeHim', dur: 3.63, heard: 2.1, go: 1.3, face: 'shout', text: 'i see him! {red}get him!{/}' },
    // through the door you bolted
    handsUp: { who: 'g3', voice: 'handsUp', dur: 3, face: 'shout', text: 'hey, {red}put your hands up!{/}' },
  };

  const FOLK_LINES = [
    { voice: 0, dur: 3.16, heard: 1.75, text: 'ah! who is that?' },
    { voice: 1, dur: 3.08, heard: 1.6, text: 'aah! a spy!' },
    { voice: 2, dur: 3.87, heard: 2.45, text: 'mommy! who is that?' },
  ];

  /** The voice file for one of your lines (null if there isn't one). */
  function voiceFile(n, gender) {
    const V = NT.Config.assets.voices;
    if (!n) return null;
    if (/^g\d+$/.test(n)) return (gender === 'female' ? V.girlForest : V.boyForest)[Number(n.slice(1)) - 1] || null;
    return gender === 'female' ? null : V.boyKingdom[n] || null;
  }

  /** One of your lines as the dialogue box wants it: { id, text, face, voice, dur, heard, at }. */
  function line(id, gender) {
    const L = LINES[id], k = gender === 'female' ? 1 : 0;
    return { id, text: L.text[k], face: L.face[k], voice: voiceFile(L.voice[k], gender), dur: L.dur[k], heard: L.heard ? L.heard[k] : 0, at: L.at ? L.at[k] : {} };
  }

  /** One of the guards': { id, who, text, face, voice, dur, heard, go }. */
  function guardLine(id) {
    const L = GUARD_LINES[id];
    return { id, who: L.who, text: L.text, face: L.face, voice: NT.Config.assets.voices.elfGuards[L.voice], dur: L.dur, heard: L.heard || 0, go: L.go || 0 };
  }

  /** A townsperson's (n: 1-3): { text, voice, dur, heard }. */
  function folkLine(n) {
    const L = FOLK_LINES[(n - 1 + 3) % 3];
    return { text: L.text, voice: NT.Config.assets.voices.elfCivilians[L.voice], dur: L.dur, heard: L.heard };
  }

  NT.KingdomScene = {
    LINES,
    GUARD_LINES,
    FOLK_LINES,
    // the place: its name and what it says under it, and its music (sneakMusic while you're sneaking in, kingdomMusic
    // once you're past the market: NT.Config.assets)
    title: 'the elven kingdom',
    about: ['an old, rich kingdom of elves, deep in the greenever forest.', 'they don\'t like strangers. they like spies even less.'],
    line,
    guardLine,
    folkLine,
    voiceFile,
    /** Every voice file this character's lines use, and everyone else's (to load ahead of time). */
    files(gender) {
      const V = NT.Config.assets.voices;
      return Object.keys(LINES).map((id) => line(id, gender).voice).concat(Object.values(V.elfGuards), V.elfCivilians).filter(Boolean);
    },
  };
})(window.NT);
