/*
 * The talk round the back of the elven kingdom: the two spies, elysia and ellia, and you behind a tree
 * (js/game/play/ambush.js plays it; it comes straight after the cutscene, js/game/films/commotion-film.js).
 *
 * Forty-nine lines, voiced, in the order they were recorded for each voice: yours are "Voicelines/Greenever Forest/Boy/
 * Boy(Greenever Forest9)-(24).mp3", theirs Elysia/Elysia(1)-(16), Ellia/Ellia(1)-(6) and Spies/ (Spy(1)[1]-[3],
 * Spy(2)[1]-[6], and what each says to an arrow, [scream]). There's no girl's side of it recorded: she says the same
 * lines, unvoiced, at the same pace. The text was transcribed from the audio (Whisper); change it here and the
 * subtitles follow. Lowercase only (the font has no capitals).
 *
 *   who     'one' | 'two' (the spies) | 'elysia' | 'ellia' | 'you'
 *   voice   the file's number, in that voice's folder ('scream': a spy's)
 *   dur     the file's length in seconds
 *   said    when it's being said, in the file: [[from, to], ...], a stretch for each bit of the text (the bits are parted
 *           with | in it). The words come up as they're said, with the same gaps between them, and mouths stay shut in
 *           the gaps. The line's over just after the last of them (the files have a second or more of nothing at the end)
 *   text    what's said
 *   face    the speaker's portrait
 *   by      the other side's: [who, face] - whoever's listening
 *   do      what everybody does as it starts: { one, two, elysia, ellia, you: an animation, or [animation, more] } - more
 *           { to: go there first (px across the clearing), speed (px a second), walk (how), face: 1 | -1 }
 *   swing   1 | -1: elysia swings round to face that way, and ellia scuttles round behind her
 *   beats   what changes part way through: [[sec into the file, { any of: face, by, do, swing, sound, fn }], ...]
 *   fn      one of the ambush's own bits of business, by name (an arrow, a shove...)
 *   sound   a sound as it starts
 *   jolt    the box knocked about as it starts (a shout)
 *   gap     how long after it's over before the next one (0.36 if not given)
 *   after   once it's done: one of its scenes between two lines, by name ('grabbed', 'shot1', 'shot2', 'retreat', 'runsOff')
 *
 * Where things are across the clearing (PLACES) is in px from the left of the screen as the talk starts.
 */
(function (NT) {
  'use strict';

  const PLACES = {
    tree: 118, // (the one you're behind: its middle)
    hide: 90, // you, behind it
    out: 152, // ...and out from behind it
    bow: 262, // elysia's bow, in the grass
    one: 290, two: 448, // the spies, either side of them
    elysia: 354, ellia: 13, // (ellia: that far behind her sister)
    down: 340, // where elysia lands
    held: 426, // the second one, with ellia under his arm
    knife: 386, // the first one, with his knife out
    dropped: 374, // where she's dropped
  };

  const MAIN = [
    // --- the two of them, one either side ---------------------------------------------------------
    { who: 'one', voice: 1, dur: 4.75, said: [[0.08, 0.46], [0.62, 1.1], [1.3, 3.24]], face: 'neutral', by: ['elysia', 'gritted'], do: { one: 'talk' }, beats: [[0.62, { do: { one: 'point' }, face: 'doubt' }], [2.5, { do: { one: 'shrug' } }]],
      text: 'this one\'s| feisty.| you sure you think the boss would want this one?' },
    { who: 'two', voice: 1, dur: 3.16, said: [[0.06, 1.46]], face: 'cold', swing: 1, do: { one: 'idle', two: 'shrug' },
      text: 'yeah, the boss would take anyone.' },
    { who: 'one', voice: 2, dur: 5.64, said: [[0.08, 1.5], [1.66, 3.98]], face: 'doubt', by: ['elysia', 'grittedAway'], swing: -1, do: { one: 'think', two: 'idle' }, beats: [[1.66, { face: 'asking', do: { one: 'talk' }, by: ['elysia', 'gritted'] }]],
      text: 'well, if he would take anyone,| wouldn\'t you agree that we need someone less aggressive?' },
    { who: 'two', voice: 2, dur: 5.72, said: [[0.14, 0.52], [0.7, 1.24], [1.6, 2.18], [2.54, 2.9], [3.22, 4.1]], face: 'neutral', do: { one: 'idle', two: 'nod' }, gap: 0.2,
      beats: [[1.6, { face: 'cold', do: { two: 'think' } }], [2.54, { do: { two: ['idle', { to: 432, speed: 26 }] } }], [3.22, { face: 'sly', do: { two: 'point', ellia: ['cling', { face: 1 }] } }], [3.6, { fn: 'turnOn' }]],
      text: 'you know what?| you\'re right.| how about| we take| {red}the kid{/} instead?' },
    // at him - and she's down, and he's got her sister
    { who: 'elysia', voice: 1, dur: 3.4, said: [[0.1, 0.48], [0.98, 1.86]], face: 'gritted', by: ['one', 'startled'], gap: 0, after: 'grabbed',
      beats: [[0.96, { face: 'furious', fn: 'lunge' }], [1.24, { fn: 'shove', face: 'hurt' }]],
      text: 'why| {shake}you...{/}' },
    { who: 'ellia', voice: 1, dur: 2.27, said: [[0.12, 0.76]], face: 'scream', by: ['one', 'neutral'], jolt: 2, gap: 0.3, do: { ellia: 'heldScream', elysia: 'down' },
      text: '{SHAKE}aaah!{/}' },
    { who: 'two', voice: 3, dur: 7.78, said: [[0.16, 0.88], [1.32, 3.28], [4.16, 6.32]], face: 'cold', do: { two: 'holdTalk', ellia: 'held' }, beats: [[4.16, { face: 'sly', do: { one: ['talk', { to: 306, speed: 30 }] } }], [6.3, { do: { two: 'hold', one: 'nod' } }]],
      text: 'yeah,| we\'ll bring her to the boss instead.| we can probably use this other one as labor.' },
    { who: 'one', voice: 3, dur: 5.22, said: [[0.14, 1.96], [2.28, 2.94], [3.08, 3.68]], face: 'asking', by: ['ellia', 'scared'], do: { one: 'point', two: 'hold' }, beats: [[2.28, { face: 'doubt', do: { one: 'think' } }]],
      text: 'don\'t we gotta cut that thing on this one\'s neck?| isn\'t that| like a tracker?' },
    { who: 'two', voice: 4, dur: 3.87, said: [[0.04, 0.82], [1.38, 1.68], [1.82, 2.3]], face: 'cold', do: { one: 'idle', two: 'holdTalk', you: 'nock' }, gap: 0.25, beats: [[1.34, { fn: 'knifeOut', by: ['one', 'cold'] }], [2.25, { do: { one: ['knife', { to: PLACES.knife, walk: 'knifeWalk', speed: 92 }], two: 'hold' } }]],
      text: 'yeah, you\'re right.| {red}let\'s{/}| {red}cut it.{/}' },
    { who: 'ellia', voice: 2, dur: 3.24, said: [[0.2, 1.78]], face: 'scream', by: ['one', 'cold'], jolt: 2, gap: 0.12, do: { ellia: 'heldScream' }, beats: [[0.5, { do: { you: 'draw' } }], [1.2, { do: { one: 'knifeReach' } }]],
      text: '{SHAKE}aaaaaaah!{/}' },
    { who: 'elysia', voice: 2, dur: 3.55, said: [[0.14, 0.66], [0.96, 2.08]], face: 'plead', by: ['one', 'cold'], jolt: 2, gap: 0.2, do: { elysia: 'reach', ellia: 'held' },
      text: '{SHAKE}no!{/}| {shake}leave her alone!{/}' },
    // the shot
    { who: 'elysia', voice: 3, dur: 3.94, said: [[0.1, 0.78], [1.24, 2.38]], face: 'plead', by: ['one', 'cold'], do: { elysia: 'reachHold', one: 'knifeRaise' }, gap: 0, tail: 0, after: 'shot1',
      beats: [[1.2, { face: 'cry', fn: 'stepOut' }], [2.0, { fn: 'shoot1' }]],
      text: 'no.| {SHAKE}nooooo!{/}' },
    { who: 'one', voice: 'scream', dur: 2.35, said: [[0.1, 0.74]], face: 'pain', by: ['two', 'startled'], jolt: 4, gap: 0.24, do: { ellia: 'held', elysia: 'downShock' }, beats: [[0.6, { fn: 'stagger' }]],
      text: '{SHAKE}aagh!{/}' },
    { who: 'two', voice: 5, dur: 2.35, said: [[0.14, 0.54], [0.7, 0.86]], face: 'startled', by: ['one', 'pain'], gap: 0.5, do: { two: 'holdJolt' },
      text: 'what| the...' },
    { who: 'you', voice: 9, dur: 4.28, said: [[0.08, 2.72]], face: 'ruthless', by: ['two', 'glare'], do: { two: 'hold', elysia: ['downShock', { face: -1 }] }, beats: [[0.9, { do: { you: 'nock' } }]], gap: 0.3,
      text: 'hey, how about you go pick on people your own size, huh?' },
    { who: 'two', voice: 6, dur: 3.63, said: [[0.12, 0.84], [1.22, 2.18]], face: 'angry', by: ['you', 'ruthless'], gap: 0, tail: 0, after: 'shot2', do: { two: 'holdTalk' },
      beats: [[0.5, { do: { you: 'draw' } }], [1.2, { fn: 'dropHer' }], [1.86, { fn: 'shoot2' }]],
      text: 'who the hell?| {shake}why you little...{/}' },
    { who: 'two', voice: 'scream', dur: 2.51, said: [[0.12, 0.9]], face: 'pain', by: ['you', 'ruthless'], jolt: 4, gap: 0.45,
      text: '{SHAKE}aaagh!{/}' },
    { who: 'you', voice: 10, dur: 5.15, said: [[0.08, 3.08], [3.22, 3.48]], face: 'ruthless', by: ['two', 'glare'], do: { you: 'nock', elysia: ['downShock', { face: -1 }] }, gap: 0.1, after: 'retreat',
      beats: [[0.5, { do: { you: 'draw' } }], [1.5, { by: ['two', 'scared'], do: { two: 'shoulderLook' } }]],
      text: 'hurry up and leave before i start aiming for {red}the head{/} next time| i shoot.' },

    // --- the three of you ---------------------------------------------------------------------------
    { who: 'elysia', voice: 4, dur: 7.24, said: [[0.18, 1.42], [1.78, 3.02], [3.56, 5.9]], face: 'grateful', by: ['you', 'annoyed'], do: { elysia: 'heart', ellia: 'cling' }, beats: [[1.74, { face: 'gratefulShut', do: { elysia: 'thanks' } }], [3.5, { face: 'grateful', do: { elysia: 'talk' } }]],
      text: 'whoever you are,| thank you so much.| i don\'t know how i can repay you for this.' },
    { who: 'you', voice: 11, dur: 4.44, said: [[0.36, 1.4], [1.62, 2.78]], face: 'annoyed', by: ['elysia', 'grateful'], do: { you: 'waveOff', elysia: 'idle' }, beats: [[1.6, { face: 'angry', by: ['elysia', 'puzzled'] }]],
      text: 'spare me the repayments.| i\'m already pissed off.' },
    { who: 'elysia', voice: 5, dur: 3.47, said: [[0.1, 0.32], [0.8, 1.1], [1.48, 2.08]], face: 'puzzled', by: ['you', 'annoyed'], do: { elysia: 'idle', you: 'easy' }, beats: [[0.76, { do: { elysia: 'lean' } }]],
      text: 'huh?| wait,| why?' },
    // the crash-out: the music scratches off, and a hit for every word of it
    { who: 'you', voice: 12, dur: 13.09, said: [[0.24, 3.56], [3.98, 4.64], [4.7, 5.04], [5.3, 5.72], [6.0, 6.5], [7.48, 8.24], [8.3, 10.2], [10.4, 10.72], [10.84, 11.36]], face: 'annoyed', by: ['elysia', 'curious'], do: { you: 'tell' }, gap: 0.6,
      beats: [[2.1, { face: 'angry' }], [4.64, { fn: 'scratch' }], [4.7, { fn: 'twenty' }], [5.18, { fn: 'breath' }], [5.3, { fn: 'damn' }], [5.88, { fn: 'breath' }], [6.0, { fn: 'minutes' }], [7.4, { face: 'angry', by: ['elysia', 'stunned'], do: { you: 'crashOut' } }], [10.42, { fn: 'punch' }], [11.3, { do: { you: 'easy' }, face: 'annoyed' }]],
      text: 'i just had to crawl and escape all those guards and civilians| for over| {red}{SHAKE}20,{/}{/}| {red}{SHAKE}damn,{/}{/}| {red}{SHAKE}minutes!{/}{/}| you do not understand| how much i want to just| {SHAKE}punch{/}| something right now!' },
    { who: 'elysia', voice: 6, dur: 3.24, said: [[0.08, 0.28], [0.44, 1.88]], face: 'curious', by: ['you', 'annoyed'], do: { elysia: 'lean', ellia: 'idle', you: 'easy' }, sound: null, beats: [[0.4, { fn: 'musicBack' }]],
      text: 'wait,| why were you hiding from them?' },
    { who: 'you', voice: 13, dur: 8.44, said: [[0.32, 2.08], [3.2, 4.28], [4.58, 6.22], [6.4, 6.72]], face: 'annoyed', by: ['elysia', 'curious'], do: { you: 'tell', elysia: 'idle' }, beats: [[3.16, { face: 'deadpan', do: { you: 'waveOff' } }], [4.7, { face: 'skeptical', do: { you: 'hip' }, by: ['elysia', 'thinking'] }], [5.2, { do: { elysia: 'think' } }]],
      text: 'they thought i was some spy or something.| whatever the hell it was,| they clearly are out on guard for| something.' },
    { who: 'elysia', voice: 7, dur: 9.95, said: [[0.04, 1.96], [2.26, 2.84], [3.42, 8.54]], face: 'oh', by: ['you', 'skeptical'], do: { elysia: 'oh' }, beats: [[2.2, { face: 'sheepish', do: { elysia: 'sheepish' } }], [3.36, { face: 'explain', do: { elysia: 'talk' } }], [6.4, { by: ['you', 'curious'], do: { you: 'easy' } }]],
      text: 'oh, right,| i forgot.| my parents recently had set up more stricter security for the spies that try to ambush our kingdom.' },
    { who: 'you', voice: 14, dur: 3.94, said: [[0.1, 0.3], [0.94, 1.22], [1.44, 2.46]], face: 'confused', by: ['elysia', 'neutral'], do: { elysia: 'idle', you: 'scratch' }, beats: [[0.9, { face: 'skeptical', do: { you: 'hip' } }]],
      text: 'wait,| are you| the princess or something?' },
    { who: 'elysia', voice: 8, dur: 5.72, said: [[0.06, 0.82], [1.1, 1.88], [2.16, 4.3]], face: 'beaming', by: ['you', 'curious'], do: { elysia: 'heart' }, beats: [[1.06, { face: 'proud', do: { elysia: 'proud' } }]],
      text: 'i am!| i\'m {gold}elysia{/},| the third princess of the elven kingdom.' },
    { who: 'you', voice: 15, dur: 5.07, said: [[0.3, 0.66], [1.28, 1.9], [2.44, 3.66]], face: 'confused', by: ['elysia', 'proud'], do: { you: 'scratch' }, beats: [[2.4, { face: 'curious', by: ['elysia', 'neutral'], do: { you: 'easy', elysia: 'idle' } }]],
      text: 'third| princess?| how many are there?' },
    { who: 'elysia', voice: 9, dur: 9.14, said: [[0.06, 1.26], [1.64, 2.3], [2.88, 3.5], [3.8, 4.3], [4.92, 7.74]], face: 'thinking', by: ['you', 'curious'], do: { elysia: 'count' }, gap: 0.5, beats: [[2.5, { face: 'wistful', do: { elysia: 'wistful' } }], [4.86, { face: 'explain', do: { elysia: 'count' } }], [5.4, { fn: 'hideAway' }]],
      text: 'there\'s four right now.| the first one.| she...| left.| my older sister is the second, and i\'m the third.' },
    // peekaboo
    { who: 'elysia', voice: 10, dur: 4.28, said: [[0.12, 0.36], [0.54, 1.16], [1.78, 1.98], [2.44, 2.62]], face: 'playful', by: ['you', 'deadpan'], do: { elysia: 'where' }, gap: 0.3,
      text: 'and| where\'s the| fourth| one?' },
    { who: 'elysia', voice: 11, dur: 2.12, said: [[0.12, 0.76]], face: 'beaming', by: ['you', 'deadpan'], do: { elysia: 'reveal' }, gap: 0.12, beats: [[0.3, { fn: 'peekaboo' }]],
      text: 'right here.' },
    { who: 'ellia', voice: 3, dur: 2.04, said: [[0.12, 0.48]], face: 'hi', by: ['you', 'deadpan'], do: { ellia: 'hi' }, gap: 0.8,
      text: '{wave}hi!{/}' },
    { who: 'you', voice: 16, dur: 4.83, said: [[0.06, 0.64], [0.88, 1.36], [1.92, 3.32]], face: 'deadpan', by: ['ellia', 'smile'], do: { you: 'waveOff', elysia: 'idle' }, beats: [[1.1, { do: { ellia: 'sway' } }], [1.86, { face: 'skeptical', do: { you: 'hip' }, by: ['elysia', 'neutral'] }]],
      text: 'okay,| whatever.| what are you two doing out here?' },
    { who: 'elysia', voice: 12, dur: 10.92, said: [[0.06, 0.74], [1.1, 2.66], [3.04, 3.54], [3.72, 4.84], [5.4, 6.9], [7.38, 9.5]], face: 'sheepish', by: ['you', 'skeptical'], do: { elysia: 'sheepish' }, beats: [[3.0, { do: { ellia: 'nod' } }], [5.36, { face: 'concerned', do: { elysia: 'talk', ellia: 'idle' }, by: ['you', 'curious'] }], [7.34, { face: 'serious', do: { elysia: 'point' } }]],
      text: 'we were| trying to sneak out the kingdom,| again,| like we always do.| but we ran into those spies.| i think they were trying to sneak in through the back way.' },
    { who: 'you', voice: 17, dur: 6.5, said: [[0.2, 0.96], [1.38, 2.02], [2.3, 2.54], [3.38, 4.94]], face: 'confused', by: ['elysia', 'sheepish'], do: { you: 'tell', elysia: 'idle' }, beats: [[1.34, { face: 'deadpan', do: { you: 'facepalm' } }], [3.3, { face: 'annoyed', do: { you: 'easy' }, by: ['elysia', 'neutral'] }]],
      text: 'why were you two...| you know what?| whatever.| i need help getting out of here.' },
    { who: 'elysia', voice: 13, dur: 9.14, said: [[0.06, 0.78], [1.4, 1.62], [1.88, 2.42], [2.74, 4.2], [4.66, 6.1], [6.44, 7.78]], face: 'neutral', by: ['you', 'neutral'], do: { elysia: 'idle' }, beats: [[1.36, { face: 'thinking', do: { elysia: 'think' } }], [2.7, { face: 'curious', do: { elysia: 'lean' } }], [4.6, { face: 'explain', do: { elysia: 'talk' } }]],
      text: 'yeah.| wait,| actually,| how did you even get here?| this forest isn\'t really| the best place to visit.' },
    { who: 'you', voice: 18, dur: 9.48, said: [[0.08, 2.66], [3.16, 3.54], [3.74, 4.76], [5.16, 5.98], [6.14, 7.9]], face: 'annoyed', by: ['elysia', 'curious'], do: { you: 'tell', elysia: 'idle' }, beats: [[1.7, { by: ['elysia', 'concerned'] }], [3.7, { face: 'earnest' }], [5.1, { face: 'annoyed', do: { you: 'crashOut' } }], [7.9, { do: { you: 'easy' } }]],
      text: 'some random dude shot me with this {red}red energy{/}.| then| i start floating in space.| now i\'m in| a forest with these tall ass trees.' },
    { who: 'elysia', voice: 14, dur: 3.24, said: [[0.06, 0.34], [0.68, 1.84]], face: 'concerned', by: ['you', 'annoyed'], do: { elysia: 'lean', you: 'easy' }, beats: [[0.64, { face: 'serious' }]],
      text: 'wait,| who shot you here?' },
    { who: 'you', voice: 19, dur: 5.22, said: [[0.06, 0.8], [1.34, 2.38], [2.56, 3.08], [3.28, 3.44]], face: 'confused', by: ['elysia', 'serious'], do: { you: 'scratch', elysia: 'idle' }, beats: [[2.7, { fn: 'theName' }]], gap: 0.7,
      text: 'i don\'t know.| i think his name was| {red}koa{/}| or something.' },
    // that name
    { who: 'elysia', voice: 15, dur: 4.13, said: [[0.1, 0.66], [1.4, 1.48], [1.64, 2.24]], face: 'frozen', by: ['you', 'confused'], do: { you: 'easy' }, gap: 0.7,
      text: '{shake}k-{/}|{shake}k-{/}|{red}{shake}koa?{/}{/}' },
    { who: 'you', voice: 20, dur: 6.11, said: [[0.12, 0.42], [1.32, 1.52], [2.06, 2.66], [3.04, 3.58], [4.04, 4.32]], face: 'confused', by: ['elysia', 'pale'], beats: [[1.3, { face: 'worried', do: { ellia: ['idle', { face: 1 }] } }], [2.0, { do: { you: 'tell', elysia: 'sad' } }], [3.4, { by: ['elysia', 'tearful'] }]],
      text: 'yeah.| wait,| what\'s wrong?| why do you| look like that?' },
    { who: 'elysia', voice: 16, dur: 3.71, said: [[0.16, 0.5], [1.32, 2.2]], face: 'tearful', by: ['you', 'worried'], do: { elysia: 'sad', you: 'easy' }, beats: [[1.2, { do: { elysia: 'sadShut' } }]], gap: 0.1, after: 'runsOff',
      text: 'i...| i have to go.' },
    { who: 'you', voice: 21, dur: 2.19, said: [[0.1, 0.66]], face: 'alarmed', by: ['ellia', 'worried'], do: { you: 'startled' }, gap: 0.1,
      text: 'wait, what?' },
    { who: 'you', voice: 22, dur: 2.74, said: [[0.08, 1.32]], face: 'alarmed', by: ['ellia', 'worried'], fn: 'afterHer', gap: 0,
      text: 'hey, wait, hold on!' },
    { who: 'ellia', voice: 4, dur: 2.59, said: [[0.14, 0.38], [0.56, 0.92]], face: 'call', by: ['you', 'worried'], fn: 'bigSis', gap: 1.0,
      text: 'big| {wave}sis!{/}' },
    { who: 'you', voice: 23, dur: 4.6, said: [[0.1, 1.24], [1.66, 2.2], [2.36, 2.98]], face: 'angry', by: ['ellia', 'worried'], do: { you: 'crashOut' }, beats: [[1.6, { face: 'annoyed', do: { you: 'facepalm' } }]],
      text: '{shake}oh, come on!{/}| now| i gotta find her!' },
    { who: 'ellia', voice: 5, dur: 2.51, said: [[0.06, 0.96]], face: 'brave', by: ['you', 'deadpan'], fn: 'comeAlong', gap: 0.6,
      text: 'i\'m coming with you!' },
    { who: 'you', voice: 24, dur: 4.13, said: [[0.32, 1.2], [1.52, 2.54]], face: 'annoyed', by: ['ellia', 'brave'], do: { you: 'waveOff' }, beats: [[1.5, { face: 'deadpan', do: { you: 'easy' } }]],
      text: 'whatever.| just follow me, alright?' },
    { who: 'ellia', voice: 6, dur: 1.96, said: [[0.06, 0.42]], face: 'hum', by: ['you', 'deadpan'], do: { ellia: 'nod' }, gap: 0.5,
      text: 'mm-hmm.' },
  ];

  /** The file for a line (null: not recorded). */
  function voiceFile(def, gender) {
    const V = NT.Config.assets.voices, n = def.voice;
    if (def.who === 'one') return n === 'scream' ? V.spies.oneScream : V.spies.one[n - 1];
    if (def.who === 'two') return n === 'scream' ? V.spies.twoScream : V.spies.two[n - 1];
    if (def.who === 'you') return gender === 'female' ? null : V.boyForest[n - 1]; // (her side isn't recorded yet)
    return V[def.who][n - 1];
  }

  /** The text without its |s, and how many letters of it (its effects' tags aside) come before each of them. */
  function parted(src) {
    const at = [];
    let text = '', letters = 0, tag = false;
    for (const ch of src) {
      if (ch === '|') {
        at.push(letters);
        continue;
      }
      text += ch;
      if (ch === '{') tag = true;
      else if (ch === '}' && tag) tag = false;
      else if (!tag) letters++;
    }
    return { text, at, letters };
  }

  /** A line as the dialogue box wants it: whose side, the text, the face, the voice - and when each bit of it's said. */
  function line(def, gender) {
    const P = parted(def.text), ends = P.at.concat([P.letters]);
    let from = 0;
    const sync = [];
    def.said.forEach(([a, b], i) => {
      sync.push([a, from], [b, ends[i]]);
      from = ends[i];
    });
    const last = def.said[def.said.length - 1][1];
    return {
      who: def.who === 'you' || def.who === 'one' ? 'left' : 'right',
      text: P.text, face: def.face, voice: voiceFile(def, gender), dur: def.dur,
      sync, said: def.said, end: last + (def.tail === undefined ? 0.12 : def.tail),
    };
  }

  NT.PrincessScene = {
    MAIN, PLACES, line, voiceFile, parted,
    /** Every voice file it needs (to load ahead of time). */
    files(gender) {
      return MAIN.map((d) => voiceFile(d, gender)).filter(Boolean);
    },
  };
})(window.NT);
