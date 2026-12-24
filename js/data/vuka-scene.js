/*
 * Vuka, in the goblins' cell at the back of the frostlands' cave: the talk when you find her chained to its far wall
 * (js/game/states/cell-state.js plays it), and what she says when you talk to her again after (AGAIN).
 *
 * Voiced, in the order they were recorded: hers are "Voicelines/Glacial Frostlands/Vuka/Vuka(1)-(21).mp3" (and
 * "Vuka(if we try to talk to her again)" for after), yours "Voicelines/Glacial Frostlands/Boy/Boy(Glacial
 * Frostlands12)-(26)". There's no girl's side recorded yet: she says the same lines, unvoiced (they type out at a
 * reading pace, and what happens in them is stretched to fit). The text was transcribed from the audio (Whisper), and
 * three bits of it guessed at where it didn't catch the words: "koa" (twice), "they started taunting me", "free me
 * already" (and "what you still doing here?" after is as Whisper heard it: it may be "what are you"). Change it here
 * and the subtitles follow. Lowercase only (the font has no capitals).
 *
 *   who     'you' | 'vuka'
 *   voice   vuka: her file's number ('again': the one for after); you: the boy's Glacial Frostlands number
 *   dur     the file's length in seconds
 *   face    the speaker's expression (yours: NT.Portraits; hers: NT.VukaArt)
 *   react   ...and the other one's, as it starts
 *   hero    what you do as it starts (your animations: js/art/hero-anims.js, "the cell")
 *   vuka    what she does (hers: js/art/vuka-art.js)
 *   facing  'away': she turns her back on you; 'you': back round to you
 *   beats   what changes part way through: [[seconds into it, { face, react, hero, vuka, facing, sound, to }]]
 *           (to: she walks over - 'you': up to you, to talk; or an x. step: she shifts that far back from you)
 *   jolt    the box knocked about as it starts (a shout)
 *   sound   a sound as it starts
 *   hold    how long after it's over before the next one (0.45 if not given)
 *   after   once it's done: 'daggers' (your two at her chains, and she's down), 'crickets' (a pause: nobody moves)
 */
(function (NT) {
  'use strict';

  const MAIN = [
    // she comes round, and there's someone there
    { who: 'vuka', voice: 1, dur: 0.76, face: 'groggy', vuka: 'hangWake', text: 'huh?' },
    { who: 'vuka', voice: 2, dur: 2.43, face: 'startled', vuka: 'hangTug', sound: 'chainRattle', beats: [[1.2, { face: 'hostile' }]], text: 'what the... who the hell?' },
    { who: 'you', voice: 12, dur: 5.8, face: 'skeptical', react: 'hostile', vuka: 'hangLook', beats: [[2.64, { hero: 'relax', face: 'neutral' }], [4.0, { hero: 'tell', face: 'worried' }]], text: 'i was just about to ask the same thing. relax. what the hell happened to you?' },
    { who: 'vuka', voice: 3, dur: 9.25, face: 'annoyed', hero: 'easy', vuka: 'hangTalk', beats: [[5.76, { vuka: 'hangTug', sound: 'chainRattle', face: 'frustrated' }], [7.3, { vuka: 'hangLook', face: 'annoyed' }]], text: 'well, i\'m assuming you probably ran into those annoying frost goblins, right? well, they captured me and sticked me to this wall.' },
    { who: 'vuka', voice: 4, dur: 6.61, face: 'disgust', react: 'worried', vuka: 'hangAway', text: 'then afterwards, they started taunting me and tried to do weird things with me.' },
    { who: 'you', voice: 13, dur: 4.13, face: 'worried', react: 'annoyed', hero: 'tell', vuka: 'hangLook', beats: [[2.1, { face: 'curious' }]], text: 'sounds pretty traumatizing. how long have you been in here for?' },
    { who: 'vuka', voice: 5, dur: 3.97, face: 'thinking', hero: 'easy', vuka: 'hangThink', beats: [[2.3, { vuka: 'hangLook', face: 'neutral' }]], text: 'i\'ve been in here for about... an hour, i\'d say.' },
    { who: 'you', voice: 14, dur: 2.19, face: 'deadpan', react: 'annoyed', text: 'oh, so pretty recent.' },
    { who: 'vuka', voice: 6, dur: 3.08, face: 'impatient', vuka: 'hangKick', sound: 'chainRattle', text: 'yes! now free me already, will ya?' },
    { who: 'you', voice: 15, dur: 2.04, face: 'earnest', react: 'impatient', hero: 'scratch', vuka: 'hangLook', after: 'daggers', text: 'oh yeah, my fault.' },
    // free, and on her feet
    { who: 'vuka', voice: 7, dur: 4.83, face: 'relief', hero: 'easy', vuka: 'stretch', beats: [[2.4, { to: 'you' }]], text: 'ugh, finally! i can feel my legs and arms again!' },
    { who: 'vuka', voice: 8, dur: 5.15, face: 'grateful', vuka: 'bow', beats: [[2.64, { vuka: 'sheepish', face: 'sheepish' }]], text: 'thank you, whoever you are. i don\'t really know how i can repay you.' },
    { who: 'you', voice: 16, dur: 3.4, face: 'neutral', react: 'grateful', hero: 'waveOff', vuka: 'idle', text: 'eh, it\'s fine. i don\'t really need anything for repayment.' },
    { who: 'vuka', voice: 9, dur: 8.59, face: 'curious', hero: 'easy', vuka: 'finger', beats: [[2.6, { vuka: 'gesture' }], [5.12, { face: 'explain' }]], text: 'wait, actually, i have a question. how did you get here? this place isn\'t really known for being the best for visiting.' },
    { who: 'you', voice: 17, dur: 9.09, face: 'earnest', react: 'curious', hero: 'tell', vuka: 'crossed', beats: [[5.0, { face: 'annoyed' }]], text: 'some guy shot me with this {red}red energy{/}, then i\'m floating in space. then now, i ended up almost damn near freezing to death in this place.' },
    { who: 'vuka', voice: 10, dur: 3.47, face: 'serious', hero: 'easy', vuka: 'chin', text: 'if i can ask, who\'s the guy that shot you here?' },
    { who: 'you', voice: 18, dur: 4.52, face: 'confused', react: 'serious', hero: 'scratch', hold: 0.2, text: 'i forgot his name. i think his name was {red}koa{/} or something.' },
    // the name: she has you by the collar
    { who: 'vuka', voice: 11, dur: 1.07, face: 'shocked', react: 'alarmed', hero: 'easy', vuka: 'lunge', hold: 0.15, text: '{red}koa{/}?!' },
    { who: 'you', voice: 19, dur: 1.65, face: 'alarmed', react: 'furious', hero: 'collared', vuka: 'grab', hold: 0.02, text: 'what? what\'s the-' },
    { who: 'vuka', voice: 12, dur: 2.93, face: 'furious', react: 'alarmed', beats: [[1.25, { vuka: 'yank' }]], after: 'crickets', text: 'where is he? {shake}tell me right now!{/}' },
    // ...and you crash out on her
    { who: 'you', voice: 20, dur: 4.21, face: 'furious', react: 'taken', hero: 'crashOut', jolt: 3, beats: [[0.2, { vuka: 'recoil', step: 10 }], [2.8, { face: 'angry' }]], text: '{SHAKE}how the hell am i supposed to know where he is?{/} he didn\'t come with me!' },
    { who: 'vuka', voice: 13, dur: 1.96, face: 'frustrated', react: 'annoyed', hero: 'easy', vuka: 'stomp', text: 'damn it!' },
    { who: 'vuka', voice: 14, dur: 3.08, face: 'annoyed', vuka: 'crossed', facing: 'away', text: 'i wanted to give that jerk a piece of my mind.' },
    { who: 'you', voice: 21, dur: 2.04, face: 'curious', react: 'annoyed', text: 'why? did he do something to you?' },
    { who: 'vuka', voice: 15, dur: 2.77, face: 'sad', vuka: 'sulk', text: 'i\'ll... i\'ll tell you about it later.' },
    // the way on
    { who: 'vuka', voice: 16, dur: 5.07, face: 'bossy', vuka: 'hips', facing: 'you', beats: [[2.6, { vuka: 'gesture' }]], text: 'okay, look, since you\'re here now, you can go continue what i\'ve been trying to do this whole time.' },
    { who: 'you', voice: 22, dur: 1.65, face: 'deadpan', react: 'bossy', vuka: 'hips', text: '...which is...' },
    { who: 'vuka', voice: 17, dur: 11.08, face: 'explain', vuka: 'point', beats: [[3.5, { vuka: 'explain' }], [5.0, { face: 'serious' }], [7.5, { vuka: 'wave', face: 'explain' }]], text: 'i need you to continue walking through this frostlands and find a village. i know there\'s one somewhere. if you keep walking, you\'ll eventually find it. the snowstorm probably already passed there, so there\'s no storm over there.' },
    { who: 'you', voice: 23, dur: 2.19, face: 'annoyed', react: 'neutral', hero: 'hip', vuka: 'idle', text: 'why do i have to do your dirty work?' },
    { who: 'vuka', voice: 18, dur: 1.65, face: 'pleading', vuka: 'plead', text: 'please?' },
    { who: 'vuka', voice: 19, dur: 4.83, face: 'smug', hero: 'easy', vuka: 'finger', beats: [[1.8, { vuka: 'atSword' }]], text: 'or how about this? i\'ll show you some things you can do with that sword you have.' },
    { who: 'you', voice: 24, dur: 5.15, face: 'skeptical', react: 'smug', hero: 'swordLook', vuka: 'hips', text: 'these things you\'re gonna teach me better make me stronger.' },
    { who: 'vuka', voice: 20, dur: 4.75, face: 'happy', hero: 'easy', vuka: 'hop', beats: [[1.6, { vuka: 'rub', face: 'smug' }]], text: 'thank you! i\'ll be behind you once i\'m done looting this cave.' },
    { who: 'you', voice: 25, dur: 6.03, face: 'confused', react: 'smug', beats: [[1.1, { hero: 'startled', face: 'alarmed', react: 'neutral', vuka: 'idle' }], [3.44, { hero: 'facepalm', face: 'deadpan' }]], text: 'looting this- wait, you\'re also a {shake}thief?!{/} geez, what do i do with you?' },
    { who: 'vuka', voice: 21, dur: 3.16, face: 'cheeky', hero: 'easy', vuka: 'shrug', text: 'what? a girl\'s gotta get money somehow?' },
    { who: 'you', voice: 26, dur: 2.04, face: 'deadpan', react: 'cheeky', text: 'whatever.' },
  ];

  // talking to her again, after (she's busy): what she says, every time - hands on her hips, then shooing you on
  const AGAIN = { who: 'vuka', voice: 'again', dur: 4.91, face: 'annoyed', react: 'deadpan', hero: 'easy', vuka: 'hips', beats: [[1.6, { vuka: 'gesture', face: 'bossy' }]], text: 'what you still doing here? i said i\'ll follow you once i\'m done.' };

  /** The file for a line (null: not recorded). */
  function voiceFile(def, gender) {
    const V = NT.Config.assets.voices;
    if (def.who === 'vuka') return def.voice === 'again' ? V.vukaAgain : V.vuka[def.voice - 1] || null;
    if (gender === 'female') return null; // (her side isn't recorded yet)
    return V.boyFrost[def.voice - 1] || null;
  }

  /** A line as the dialogue box wants it: whose side, the text, the face, the voice, how long. */
  function line(def, gender) {
    const voice = voiceFile(def, gender);
    const plainLength = def.text.replace(/\{[^}]*\}/g, '').length;
    return {
      who: def.who === 'vuka' ? 'right' : 'left',
      text: def.text, face: def.face, voice,
      dur: voice ? def.dur : Math.max(1.2, plainLength / 30),
    };
  }

  NT.VukaScene = {
    MAIN, AGAIN, line, voiceFile,
    /** Every voice file the cell needs (to load ahead of time). */
    files(gender) {
      return MAIN.concat([AGAIN]).map((d) => voiceFile(d, gender)).filter(Boolean);
    },
  };
})(window.NT);
