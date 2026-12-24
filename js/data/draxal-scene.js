/*
 * Draxal, in the barn: the talk when you find him, and what you can ask him after.
 *
 * Voiced: "Voicelines/Marifad Desert/Draxal/Draxal(1)-(11).mp3" in the order he says them, Draxal(question)
 * when you talk to him again and Draxal(option1)-(option4) for his answers; your side is "Voicelines/
 * Marifad Desert/Boy/Boy(19)-(26)" and Boy(oh). There's no girl's side recorded yet: she says the same lines, unvoiced
 * (they type out at a reading pace). The text was transcribed from the audio (Whisper): change it here
 * and the subtitles follow. Lowercase only (the font has no capitals).
 *
 *   who     'you' | 'draxal'
 *   voice   draxal: his file's number; you: the boy's file (a number, or 'oh')
 *   dur     the file's length in seconds
 *   face    the portrait's expression (yours: NT.Portraits; his: NT.DraxalArt)
 *   act     what draxal does while it's said (his animations: look, talk, glare, shoo)
 *   after   ...and once it's over ('rise': he goes to get up, to show he's fine, and his body gives out)
 */
(function (NT) {
  'use strict';

  const MAIN = [
    { who: 'draxal', voice: 1, dur: 2.19, face: 'glare', act: 'look', text: 'who the hell are you?' },
    { who: 'you', voice: 19, dur: 4.52, face: 'alarmed', text: 'i, uh, {shake}forget about me!{/} what the hell happened to you?!' },
    { who: 'draxal', voice: 2, dur: 8.36, face: 'serious', act: 'talk', text: 'i got ambushed by some unhumanoid-looking entities. they tried to break through the great desert wall, but i shooed them off.' },
    { who: 'you', voice: 'oh', dur: 1.15, face: 'worried', text: 'oh...' },
    { who: 'draxal', voice: 3, dur: 4.99, face: 'stern', act: 'glare', text: 'now answer my question. who the hell are you, and how did you get here?' },
    { who: 'you', voice: 20, dur: 13.24, face: 'earnest', text: 'i got kidnapped by this mysterious person, and he teleported me with this {red}red energy{/}. then i think i was floating in space. next thing i know, i end up in this hot, scorching desert.' },
    { who: 'draxal', voice: 4, dur: 3.4, face: 'serious', act: 'talk', text: 'and who\'s that mysterious person?' },
    { who: 'you', voice: 21, dur: 5.49, face: 'confused', text: 'uh, if i remember, i think his name was... {red}koa{/}?' },
    { who: 'draxal', voice: 5, dur: 2.69, face: 'disgust', act: 'glare', text: 'what a bastard he is.' },
    { who: 'draxal', voice: 6, dur: 13.79, face: 'glare', act: 'talk', text: 'so, what did koa exactly teleport you here for, of all places? this place is one of the most dangerous deserts on the planet, and he decides to bring you here. what a bastard.' },
    { who: 'you', voice: 22, dur: 4.05, face: 'skeptical', text: 'what\'s up with you and koa? do you guys have some beef or something?' },
    { who: 'draxal', voice: 7, dur: 9.48, face: 'disgust', act: 'glare', text: 'i don\'t want to talk about it. it sickens me to even speak his name. i can\'t even utter the words of his name. i don\'t respect him enough for that.' },
    { who: 'you', voice: 23, dur: 9.64, face: 'deadpan', text: 'oh, okay, that\'s fair i guess. well, i want to get past that wall. hopefully so i can find a village somewhere so i can rest.' },
    { who: 'draxal', voice: 8, dur: 12.51, face: 'serious', act: 'talk', text: 'well, if you want to get through, you\'re gonna have to go on top of the wall and walk over to the control center to open the wall. there\'s probably multiple enemies up there, because this wall hasn\'t been opened in decades.' },
    { who: 'draxal', voice: 9, dur: 5.07, face: 'stern', act: 'look', text: 'and i feel something strong up there, so you should probably be careful.' },
    { who: 'you', voice: 24, dur: 4.05, face: 'worried', text: 'wait, but what about you? i can\'t just leave you here.' },
    { who: 'draxal', voice: 10, dur: 7.81, face: 'tired', act: 'talk', after: 'rise', text: 'don\'t worry about me. my healing energy is activating soon. i\'ll be up there once i\'m fully healed.' },
    { who: 'you', voice: 25, dur: 3.16, face: 'alarmed', text: '{shake}whoa, whoa, hey!{/} are you sure you\'re okay?' },
    { who: 'draxal', voice: 11, dur: 3.24, face: 'pained', act: 'shoo', text: 'yes, i\'m fine. now hurry up and go.' },
    { who: 'you', voice: 26, dur: 3.79, face: 'earnest', text: 'alright bro, just don\'t overwork yourself.' },
  ];

  // talking to him again: what he says first, then what you can ask him (only he talks)
  const QUESTION = { who: 'draxal', voice: 'question', dur: 2.51, face: 'stern', act: 'look', text: 'what are you standing around here for?' };
  const OPTIONS = [
    { ask: 'what are you doing here?', who: 'draxal', voice: 'option1', dur: 8.75, face: 'serious', act: 'talk', text: 'i was trying to get past the wall. i don\'t know what\'s past it, but i wanted to know. that\'s when i got ambushed.' },
    { ask: 'when is your healing factor gonna activate?', who: 'draxal', voice: 'option2', dur: 4.68, face: 'tired', act: 'talk', text: 'it\'s gonna take a while. it activates after my body is calmed down.' },
    { ask: 'what if i save up for upgraded equipment, then come back? what if the enemies up there are too strong?', who: 'draxal', voice: 'option3', dur: 15.8, face: 'stern', act: 'talk', text: 'well, where are you gonna get the upgraded equipment from? there\'s no shop here. my only advice is to just stay focused, and don\'t try to rush in blindly, since they know how to {gold}block your attacks{/}. just try to get around their block.' },
    { ask: 'what\'s up with you and koa?', who: 'draxal', voice: 'option4', dur: 3.32, face: 'disgust', act: 'glare', text: 'i\'ll explain it to you when you open the wall.' },
  ];

  /** The file for a line (null: not recorded). */
  function voiceFile(def, gender) {
    const V = NT.Config.assets.voices;
    if (def.who === 'draxal') {
      if (typeof def.voice === 'number') return V.draxal[def.voice - 1] || null;
      return V.draxalMore[def.voice] || null;
    }
    if (gender === 'female') return null; // (her side isn't recorded yet)
    if (def.voice === 'oh') return V.boyEnd.oh || null;
    return V.boy[def.voice - 1] || null;
  }

  /** A line as the dialogue box wants it: who's side, the text, the face, the voice, how long. */
  function line(def, gender) {
    const voice = voiceFile(def, gender);
    const plainLength = def.text.replace(/\{[^}]*\}/g, '').length;
    return {
      who: def.who === 'draxal' ? 'right' : 'left',
      text: def.text, face: def.face, voice,
      dur: voice ? def.dur : Math.max(1.2, plainLength / 30),
      act: def.act, after: def.after,
    };
  }

  NT.DraxalScene = {
    MAIN, QUESTION, OPTIONS, line, voiceFile,
    /** Every voice file the barn needs (to load ahead of time). */
    files(gender) {
      return MAIN.concat([QUESTION], OPTIONS).map((d) => voiceFile(d, gender)).filter(Boolean);
    },
  };
})(window.NT);
