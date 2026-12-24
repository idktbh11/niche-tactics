/*
 * Koa's scene: what's said, in order, with whose voice file it is - one
 * conversation for a boy and another for a girl. They start the same (the
 * monologue, the crash, "my hiding spot was perfect!") and then go their own
 * ways, though in both koa says the village was dust (no blacksmith, a
 * blackrift invasion), explains blackrifts, and his watch goes off. Only the
 * boy hears about the glowing armor.
 *
 * The voicelines are the numbered files in "Voicelines/Koa's Room": Koa
 * (Koa(n).mp3, and Koa(n)[girlv].mp3 for the girl's conversation), Boy and
 * Girl - but for the "huh?" (Boy(9) / Girl(13)) and the screams, which are in
 * "Voicelines/Neutral" (they're used elsewhere too). Each voice's numbers are
 * in order; how koa's and your lines
 * interleave is worked out from what's said. The text was transcribed from
 * the audio (Whisper) - change any line's text here and the subtitles follow;
 * nothing else depends on the wording. Keep it lowercase (the font has no
 * capitals).
 *
 *   id      a name for the line (unique within its conversation)
 *   who     'koa' or 'you' (whose portrait lights up)
 *   voice   [folder, number]: 'koa' -> Koa(n).mp3, 'koag' -> Koa(n)[girlv].mp3,
 *           'you' -> Boy(n).mp3 or Girl(n).mp3 (n can be 'scream', or 'extra' for Girl(extra))
 *   dur     the file's length in seconds (the text types out across it)
 *   face    the talker's portrait (NT.Portraits: koa's and the player's expressions)
 *   react   the listener's portrait while it's said
 *   auto    moves on by itself when it's done (the rest wait for a key)
 *   fx      dramatic beats, [seconds in, kind, ...]: 'shake' (the screen, how hard), 'flash'
 *           (how bright, colour), 'jolt' (knocks the dialogue box about, how far), 'sfx' (a sound)
 *   act     what koa does, [seconds in, what, ...]: 'koa' (an animation, and what to go to
 *           after it), 'offer' / 'give' (the facility recall), 'charge' (the blast), 'cuts'
 *           (the blackrift pictures)
 *   before  a beat before the line: 'watch' (his watch goes off: a flashing white light, an alarm)
 *   after   a beat once the line's over: 'crash' (you come through the ceiling), 'rise' (you
 *           start getting up), 'stood' (until you're up), 'pause' (an awkward silence), 'blast'
 *
 * In the text: {shake}..{/} makes letters jitter ({SHAKE} harder), {wave}..{/} bob, and {red},
 * {gold}, {purple}, {dim} colour them (js/ui/dialogue-box.js).
 */
(function (NT) {
  'use strict';

  // --- the start: the same for everyone ----------------------------------------------------------

  const OPENING = [
    // the monologue, before you drop in
    { id: 'koa1', who: 'koa', voice: ['koa', 1], dur: 11.08, face: 'scheme', auto: true, hold: 0.6, after: 'crash', act: [[1.1, 'koa', 'scheme'], [8.75, 'koa', 'fist']], fx: [[8.8, 'sfx', 'dramaSting'], [8.8, 'shake', 0.25], [8.8, 'flash', 0.22, '#ff3a2a']], text: 'eventually, i can finally achieve my goal of obtaining {gold}that orb{/}. and eventually... i will get my {red}{SHAKE}revenge!{/}{/}' },
    // you come through the ceiling
    { id: 'koa2', who: 'koa', voice: ['koa', 2], dur: 0.68, face: 'huh', auto: true, hold: 0.5, after: 'rise', text: 'huh?' },
    { id: 'koa3', who: 'koa', voice: ['koa', 3], dur: 2.04, face: 'shock', auto: true, hold: 0.2, after: 'stood', act: [[0, 'koa', 'shock'], [0.95, 'koa', 'fallBack', 'sit']], fx: [[0.7, 'jolt', 2], [0.7, 'shake', 0.15]], text: 'huh? {shake}what the...{/}' },
    { id: 'koa4', who: 'koa', voice: ['koa', 4], dur: 5.15, face: 'panic', react: 'deadpan', act: [[0, 'koa', 'sitPanic']], fx: [[0, 'jolt', 2], [0, 'shake', 0.2]], text: '{shake}how the hell did you find me so fast?{/} my hiding spot was {wave}perfect!{/}' },
  ];

  // koa's lines that both conversations use
  const KOA7 = { id: 'koa7', who: 'koa', voice: ['koa', 7], dur: 14.92, face: 'defensive', react: 'angry', act: [[0, 'koa', 'defensive'], [2.8, 'koa', 'explain'], [7.5, 'koa', 'talk']], fx: [[0, 'jolt', 2]], text: '{shake}okay, okay, okay, wait,{/} let me explain. basically, when i kidnapped you, you were glowing in this {purple}mysterious color{/}, and it seemed like it was coming from your armor, and, um, your equipment seemed to be severely damaged anyway.' };
  const KOA8 = { id: 'koa8', who: 'koa', voice: ['koa', 8], dur: 16.85, face: 'explain', react: 'annoyed', act: [[0, 'koa', 'talk'], [11.6, 'koa', 'explain']], text: 'okay, first of all, that village that i kidnapped you from was already reduced to nothing but dust. i don\'t even think there was a blacksmith in the village anyway. second of all, i didn\'t really kidnap you. i technically saved you from that {purple}blackrift invasion{/}.' };
  // (the pictures: js/art/cutaways.js; when each one comes up is in koa-state.js)
  const KOA11 = { id: 'koa11', who: 'koa', voice: ['koa', 11], dur: 27.95, face: 'explain', react: 'curious', act: [[0, 'koa', 'talk'], [0, 'cuts']], text: '{purple}blackrifts{/} are tears between realms. they\'re portals split between multiple dimensions. {red}monsters{/} from other worlds and dimensions pour through them and essentially cause havoc and ruin everyone\'s day. each rift is {shake}worse than the last{/}. the one that i saved you from was only stage one, so it wasn\'t that severe. however, it did leave you {red}pretty badly injured{/}. so you\'ll have to get strong if you want to go on your own and close them all.' };

  // --- a boy -------------------------------------------------------------------------------------

  const BOY = OPENING.concat([
    { id: 'you1', who: 'you', voice: ['you', 1], dur: 8.83, face: 'angry', react: 'panic', act: [[0, 'koa', 'sit']], fx: [[7.0, 'jolt', 2], [7.0, 'shake', 0.25]], text: 'really? kidnapping me and locking me in a facility is just a game of hide and seek to you? not to mention you also took my {SHAKE}damn equipment!{/}' },
    { id: 'you2', who: 'you', voice: ['you', 2], dur: 3.0, face: 'annoyed', react: 'sad', text: 'can you at least act {wave}sorry{/} for what you did?' },
    { id: 'koa5', who: 'koa', voice: ['koa', 5], dur: 7.55, face: 'sheepish', react: 'annoyed', act: [[0, 'koa', 'getUp', 'sheepish']], text: 'ugh... that\'s fair, i suppose. i guess when you put it like that, that does make me look {wave}childish{/}.' },
    { id: 'you3', who: 'you', voice: ['you', 3], dur: 11.96, face: 'angry', react: 'sad', act: [[0, 'koa', 'idle']], fx: [[0, 'jolt', 1], [8.4, 'jolt', 2], [8.4, 'shake', 0.2]], text: 'seriously? {shake}childish{/} is the best word you can come up with? you\'re almost 80% worse than just childish. oh my god, you are actually {red}{shake}the worst person on the planet{/}{/}.' },
    { id: 'koa6', who: 'koa', voice: ['koa', 6], dur: 10.27, face: 'sheepish', react: 'annoyed', after: 'pause', act: [[0, 'koa', 'sheepish'], [7.2, 'koa', 'shrug']], text: 'okay, fine. i\'ll admit it. i kidnapped you. and i did take your equipment. i, uh... {dim}{wave}kind of burned it.{/}{/}' },
    // the big one
    { id: 'you4', who: 'you', voice: ['you', 4], dur: 1.57, face: 'furious', react: 'scared', act: [[0, 'koa', 'defensive']], fx: [[0, 'sfx', 'dramaScratch'], [0.05, 'sfx', 'dramaHit'], [0.05, 'shake', 0.8], [0.05, 'flash', 0.35], [0.05, 'jolt', 4]], text: '{red}{SHAKE}you what?!{/}{/}' },
    KOA7,
    { id: 'you5', who: 'you', voice: ['you', 5], dur: 8.67, face: 'angry', react: 'sheepish', act: [[0, 'koa', 'idle']], fx: [[6.0, 'jolt', 2], [6.0, 'shake', 0.2]], text: 'and you thought that burning my equipment was the best idea, instead of just taking it to a damn blacksmith? {shake}why the hell did you even kidnap me anyway?{/}' },
    KOA8,
    { id: 'you6', who: 'you', voice: ['you', 6], dur: 1.65, face: 'confused', react: 'smug', act: [[0, 'koa', 'idle']], text: 'a {wave}what{/} invasion?' },
    { id: 'koa9', who: 'koa', voice: ['koa', 9], dur: 5.25, face: 'incredulous', react: 'confused', act: [[0, 'koa', 'point']], fx: [[2.3, 'jolt', 1]], text: 'a {purple}blackrift invasion{/}? wait, {shake}you don\'t know{/} what a {purple}blackrift invasion{/} is?' },
    { id: 'you7', who: 'you', voice: ['you', 7], dur: 4.05, face: 'annoyed', react: 'incredulous', act: [[0, 'koa', 'idle']], text: 'if i sounded confused, what makes you think i know what that is, huh?' },
    { id: 'koa10', who: 'koa', voice: ['koa', 10], dur: 9.33, face: 'smug', react: 'deadpan', act: [[0, 'koa', 'shrug'], [1.5, 'koa', 'explain']], text: 'touche. okay. allow me to explain to you what they are, since you somehow don\'t know.' },
    KOA11,
    { id: 'you8', who: 'you', voice: ['you', 8], dur: 5.15, face: 'sad', react: 'talk', act: [[0, 'koa', 'idle']], text: 'so what happened to me when i was in the village, when the {purple}blackrift{/} occurred?' },
    { id: 'koa12', who: 'koa', voice: ['koa', 12], dur: 5.8, face: 'shrug', react: 'sad', act: [[0, 'koa', 'shrug']], text: 'that... i have no idea. i\'d have to assume you got ambushed.' },
    { id: 'koa13', who: 'koa', voice: ['koa', 13], dur: 3.87, face: 'hurried', react: 'confused', before: 'watch', act: [[0, 'koa', 'panic']], fx: [[0, 'sfx', 'dramaHit'], [0, 'shake', 0.4], [0, 'jolt', 3]], text: '{SHAKE}oh, god damn it!{/} welp, there goes my break!' },
    { id: 'you9', who: 'you', voice: ['you', 9], dur: 0.68, face: 'confused', react: 'hurried', text: 'huh?' },
    { id: 'koa14', who: 'koa', voice: ['koa', 14], dur: 20.51, face: 'talk', react: 'curious', act: [[0, 'koa', 'talk'], [16.2, 'offer'], [17.4, 'give']], text: 'okay, listen kid, i\'m gonna let you out of here. but i need you to keep this place, and me, a secret. i don\'t want anyone knowing i\'m here. when you go out into the world, you need to prepare, and close every {purple}blackrift{/} there is. in fact, here, i\'ll give you {gold}this{/}. you can use it whenever you want to come back to this facility.' },
    // (Koa(17) - it used to be Boy(10) - comes here, between Koa(14) and Boy(11))
    { id: 'koa17', who: 'koa', voice: ['koa', 17], dur: 13.87, face: 'sheepish', react: 'neutral', act: [[0, 'koa', 'talk'], [9, 'koa', 'sheepish']], text: 'if you need anything, you can dial me and i\'ll try to help. well, i can only help with specific things. i\'m not really the best at... well, how do i put this? {wave}strict stuff.{/}' },
    { id: 'you11', who: 'you', voice: ['you', 11], dur: 2.27, face: 'deadpan', react: 'sheepish', act: [[0, 'koa', 'idle']], text: 'whatever the hell that means.' },
    { id: 'koa15', who: 'koa', voice: ['koa', 15], dur: 5.25, face: 'happy', react: 'confused', act: [[0, 'koa', 'wave'], [3.0, 'charge']], text: 'okay, well, i gotta bounce. i\'ll see you around, kid. tell me how the world is {wave}up there{/}.' },
    { id: 'you12', who: 'you', voice: ['you', 12], dur: 1.49, face: 'alarmed', react: 'grin', fx: [[0, 'jolt', 2]], text: '{shake}wait, what?{/}' },
    { id: 'koa16', who: 'koa', voice: ['koa', 16], dur: 1.65, face: 'grin', react: 'alarmed', auto: true, hold: 0.1, text: '{wave}adios, amigo!{/}' },
    // you plead... he lets go anyway, and you scream all the way up
    { id: 'you13', who: 'you', voice: ['you', 13], dur: 2.27, face: 'alarmed', react: 'grin', auto: true, hold: 0, after: 'blast', fx: [[0, 'jolt', 3], [0, 'shake', 0.3]], text: '{SHAKE}wait, wait, wait, wait!{/}' },
    { id: 'scream', who: 'you', voice: ['you', 'scream'], dur: 2.04, face: 'scream', react: 'happy', auto: true, hold: 0, text: '{SHAKE}aaaaaaaaaaaah!{/}' },
  ]);

  // --- a girl ------------------------------------------------------------------------------------

  const GIRL = OPENING.concat([
    { id: 'girl1', who: 'you', voice: ['you', 1], dur: 7.89, face: 'angry', react: 'offended', act: [[0, 'koa', 'sit']], fx: [[6.6, 'jolt', 2], [6.6, 'shake', 0.25]], text: 'you call this hunk of space a hiding spot? this is the worst hiding spot i\'ve ever seen in my life, you {SHAKE}girl-kidnapping freak!{/}' },
    { id: 'koag1', who: 'koa', voice: ['koag', 1], dur: 3.87, face: 'amused', react: 'angry', act: [[0, 'koa', 'getUp', 'idle']], text: 'well, you are a {wave}feisty{/} one, aren\'t you?' },
    { id: 'girl2', who: 'you', voice: ['you', 2], dur: 4.83, face: 'angry', react: 'amused', fx: [[2.1, 'jolt', 1]], text: 'yeah, i\'m feisty alright. you kidnapped me while i was {shake}unconscious!{/}' },
    { id: 'girl3', who: 'you', voice: ['you', 3], dur: 3.79, face: 'furious', react: 'nervous', fx: [[2.6, 'jolt', 2], [2.6, 'shake', 0.2]], text: 'and i saw my equipment was burnt to nothing but {SHAKE}coal!{/}' },
    // she doesn't let him finish
    { id: 'koag2', who: 'koa', voice: ['koag', 2], dur: 4.75, face: 'apologetic', react: 'furious', auto: true, hold: 0, act: [[0, 'koa', 'sheepish'], [3.5, 'koa', 'defensive']], text: 'okay, you\'re right. i was wrong for that. but you don\'t have to-' },
    { id: 'girl4', who: 'you', voice: ['you', 4], dur: 10.27, face: 'furious', react: 'scared', act: [[0, 'koa', 'defensive']], fx: [[0.15, 'sfx', 'dramaHit'], [0.15, 'jolt', 3], [0.15, 'shake', 0.4]], text: '{SHAKE}beat your ass{/} to protect myself? i\'ll do anything to protect myself from a kidnapper like you. you probably injected some type of {red}virus{/} into my body while i was still asleep.' },
    { id: 'koag4', who: 'koa', voice: ['koag', 4], dur: 3.79, face: 'offended', react: 'furious', act: [[0, 'koa', 'startle'], [1.4, 'koa', 'defensive']], fx: [[0.1, 'jolt', 2]], text: '{shake}wait, what?{/} you really think i would go {wave}that low?{/}' },
    { id: 'girl6', who: 'you', voice: ['you', 6], dur: 2.93, face: 'skeptical', react: 'offended', act: [[0, 'koa', 'idle']], text: 'i don\'t know! would you do it?' },
    { id: 'girlExtra', who: 'you', voice: ['you', 'extra'], dur: 6.69, face: 'annoyed', react: 'awkward', fx: [[5.6, 'jolt', 1]], text: 'and mind you, i was just in a village, relaxing, minding my business. now you come along and {shake}ruin it.{/}' },
    { id: 'koag3', who: 'koa', voice: ['koag', 3], dur: 4.44, face: 'awkward', react: 'annoyed', act: [[0, 'koa', 'shrug']], text: 'do you do this with every person you meet, or is it just me?' },
    { id: 'girl5', who: 'you', voice: ['you', 5], dur: 6.35, face: 'smug', react: 'awkward', act: [[0, 'koa', 'idle']], text: 'well, i mean, if you mean everyone... everyone that has attempted to, or has kidnapped me before, {wave}of course!{/}' },
    // (no armor for her: he goes straight to the village being dust)
    Object.assign({}, KOA8, { react: 'skeptical' }),
    { id: 'girl7', who: 'you', voice: ['you', 7], dur: 5.49, face: 'confused', react: 'exasperated', act: [[0, 'koa', 'idle']], text: 'a {purple}blackrift invasion{/}? what the hell is that? are you just {wave}making up random words{/} now?' },
    { id: 'koag5', who: 'koa', voice: ['koag', 5], dur: 7.24, face: 'exasperated', react: 'annoyed', act: [[0, 'koa', 'defensive'], [5.0, 'koa', 'point']], fx: [[0.06, 'jolt', 2], [0.06, 'shake', 0.2]], text: '{SHAKE}no!{/} of course i\'m not making up random words! jeez. you\'re a {red}crazy lady{/}, you know that?' },
    { id: 'girl8', who: 'you', voice: ['you', 8], dur: 3.0, face: 'furious', react: 'scared', act: [[0, 'koa', 'defensive']], fx: [[1.4, 'sfx', 'dramaHit'], [1.4, 'shake', 0.6], [1.4, 'jolt', 4], [1.4, 'flash', 0.25]], text: 'you kidnapped me and {red}{SHAKE}i\'m the crazy one!{/}{/}' },
    { id: 'girl9', who: 'you', voice: ['you', 9], dur: 6.43, face: 'smug', react: 'exasperated', act: [[0, 'koa', 'idle']], text: 'and plus, whatever you saved me from, this {purple}blackrift invasion{/}, i could have probably saved myself.' },
    { id: 'koag6', who: 'koa', voice: ['koag', 6], dur: 7.89, face: 'sigh', react: 'smug', act: [[0, 'koa', 'shrug'], [3.4, 'koa', 'explain']], text: '{dim}*sigh*{/} okay, whatever. let me explain to you at least what they are, before you yell at me again.' },
    KOA11,
    { id: 'girl10', who: 'you', voice: ['you', 10], dur: 4.05, face: 'worried', react: 'talk', act: [[0, 'koa', 'idle']], text: 'wait, what happened to the villagers that were in the village?' },
    { id: 'koag7', who: 'koa', voice: ['koag', 7], dur: 11.08, face: 'apologetic', react: 'worried', act: [[0, 'koa', 'shrug'], [3.4, 'koa', 'talk']], text: 'look, i don\'t know what happened to the villagers. all i know is that you were on the ground, injured. so, i took you to my facility so you can rest up.' },
    { id: 'girl11', who: 'you', voice: ['you', 11], dur: 11.08, face: 'angry', react: 'awkward', act: [[0, 'koa', 'idle']], fx: [[6.1, 'jolt', 1]], text: 'yeah right! leaving me on the ground and burning my equipment is your way of helping someone {wave}rest up{/}? and also, i was getting called {red}subject 001{/} by all those weird guys trying to attack me!' },
    { id: 'koag8', who: 'koa', voice: ['koag', 8], dur: 15.23, face: 'awkward', react: 'skeptical', act: [[0, 'koa', 'shrug'], [2.8, 'koa', 'talk'], [13.0, 'koa', 'sheepish']], fx: [[0.9, 'sfx', 'paChime']], text: 'the {gold}facility pa{/} set that up. and before you ask me, "but you\'re the leader! why can\'t you stop them?" they live somewhere in the facility where i can\'t stop him from doing what he wants. it was a part of the {wave}contract{/} he signed.' },
    { id: 'girl12', who: 'you', voice: ['you', 12], dur: 1.88, face: 'deadpan', react: 'awkward', text: 'that\'s a weird contract.' },
    { id: 'koag9', who: 'koa', voice: ['koag', 9], dur: 2.77, face: 'annoyed', react: 'confused', before: 'watch', act: [[0, 'koa', 'shrug']], text: 'oh great, my {dim}break\'s over.{/}' },
    { id: 'girl13', who: 'you', voice: ['you', 13], dur: 0.6, face: 'confused', react: 'annoyed', text: 'huh?' },
    { id: 'koag10', who: 'koa', voice: ['koag', 10], dur: 16.85, face: 'talk', react: 'curious', act: [[0, 'koa', 'talk'], [13.3, 'offer'], [14.4, 'give']], text: 'okay, look. keep me and this place a secret. i\'m not trying to be known to the outside world. when you leave this facility, you need to prepare and close every {purple}blackrift{/} there is. here, take {gold}this{/}. use it whenever you want to come back.' },
    { id: 'girl14', who: 'you', voice: ['you', 14], dur: 2.51, face: 'skeptical', react: 'pout', act: [[0, 'koa', 'idle']], text: 'don\'t know if i want to come back or not.' },
    { id: 'koag11', who: 'koa', voice: ['koag', 11], dur: 4.44, face: 'happy', react: 'deadpan', act: [[0, 'koa', 'wave']], text: 'okay, well, i gotta get going, so see you later!' },
    { id: 'girl15', who: 'you', voice: ['you', 15], dur: 1.49, face: 'confused', react: 'happy', fx: [[0.2, 'jolt', 1]], text: '{shake}wait, huh?{/}' },
    { id: 'koag12', who: 'koa', voice: ['koag', 12], dur: 2.59, face: 'grin', react: 'alarmed', act: [[0.2, 'charge']], text: 'and try to keep that {gold}same energy{/}, you heard?' },
    // she sees it coming... and up she goes, screaming
    { id: 'girl16', who: 'you', voice: ['you', 16], dur: 2.27, face: 'alarmed', react: 'grin', auto: true, hold: 0, after: 'blast', fx: [[0.1, 'jolt', 3], [0.1, 'shake', 0.3]], text: '{SHAKE}wait, wait, what are you about to do?{/}' },
    { id: 'scream', who: 'you', voice: ['you', 'scream'], dur: 1.8, face: 'scream', react: 'happy', auto: true, hold: 0, text: '{SHAKE}aaaaaaaaaaaah!{/}' },
  ]);

  /** The file for a voice ([folder, n]) for this character (no file: the line still shows, unvoiced). */
  function voiceFile(voice, gender) {
    const V = NT.Config.assets.voices;
    const [who, n] = voice;
    if (who === 'koa') return V.koa[n - 1] || null;
    if (who === 'koag') return V.koaGirl[n - 1] || null;
    const female = gender === 'female';
    if (n === 'scream') return female ? V.girlScream : V.boyScream;
    if (n === 'extra') return female ? V.girlExtra : null;
    return (female ? V.girl[n - 1] : V.boy[n - 1]) || null;
  }

  /** The conversation for a character. */
  function route(gender) {
    return gender === 'female' ? GIRL : BOY;
  }

  NT.KoaScene = {
    BOY,
    GIRL,
    route,
    voiceFile,
    /** Every file a character's conversation plays (to start loading them early). */
    files(gender) {
      return route(gender).map((l) => voiceFile(l.voice, gender)).filter(Boolean);
    },
  };
})(window.NT);
