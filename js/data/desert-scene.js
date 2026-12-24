/*
 * The marifad desert: where it starts, and what you say to yourself out there.
 *
 * The lines are voiced - "Voicelines/Marifad Desert/Boy" / ".../Girl", the
 * files after koa's room: Boy(14)-(17) and Girl(17)-(20) in the order they're said, a
 * refusal each (Boy(refusal1) / Girl(refusal1)) for when you try to walk the
 * other way, Boy(18) / Girl(21) when the wind picks up (a sandstorm, though
 * nobody says so yet), and at the far end: Boy(wall reaction) / Girl(wall
 * reaction), (shelter), (locked out) and (key). The black soul's lines are in
 * "Voicelines/Black Soul", the "huh?" in "Voicelines/Neutral". The text was transcribed from
 * the audio (Whisper): change a line's text here and the subtitles follow.
 * Keep it lowercase (the font has no capitals).
 *
 *   voice   which file: a number (Boy(n) / Girl(n)), 'refusal', or one of the
 *           far end's (NT.Config.assets.voices.boyEnd / girlEnd: wall, shelter, locked, key)
 *   dur     the file's length in seconds (the text types out across it)
 *   face    your portrait while you say it (NT.Portraits player expressions)
 *   text    with the dialogue box's tags: {shake}..{/}, {wave}..{/}, {dim}..{/}
 *   at      (a few of the black soul's) when things happen while it's said
 *
 * each of them is [boy, girl].
 */
(function (NT) {
  'use strict';

  const LINES = {
    // flat on your back in the sand, having just tried to get up and not managed it
    land: {
      voice: [14, 17], dur: [1.8, 1.31], face: ['annoyed', 'scream'],
      text: ['{shake}damn.{/}', '{shake}ow.{/}'],
    },
    // on your feet, looking round at a lot of nothing
    where: {
      voice: [15, 18], dur: [1.31, 1.88], face: ['confused', 'confused'],
      text: ['where am i?', 'where am i now?'],
    },
    // a little way in: this is far too slow
    heat: {
      voice: [16, 19], dur: [4.21, 4.21], face: ['worried', 'worried'],
      text: ['it\'s pretty {wave}hot{/}. i should probably stop walking so slow.', 'maybe i should walk a little faster. it\'s way too {wave}hot{/} out here.'],
    },
    // the mask, in your hand
    mask: {
      voice: [17, 20], dur: [4.13, 2.59], face: ['deadpan', 'skeptical'],
      text: ['gonna have to use this for now until i get to a village somewhere.', 'gotta use this rusty old thing.'],
    },
    // the wind getting up, a long way in (a sandstorm coming, but nobody says so)
    storm: {
      voice: [18, 21], dur: [3.71, 3.79], face: ['alarmed', 'worried'],
      text: ['damn, this {SHAKE}wind{/} is {shake}insane{/}!', 'oh no. why is it getting so {wave}windy{/} now?'],
    },
    // deep in the storm: a wall across the way, huge, like the wall round a military base
    wall: {
      voice: ['wall', 'wall'], dur: [3.87, 2.69], face: ['alarmed', 'confused'],
      text: ['what the... why is there a {SHAKE}huge{/} wall here?', 'is this some kind of {wave}wall{/}?'],
    },
    // and then the storm roars
    shelter: {
      voice: ['shelter', 'shelter'], dur: [4.91, 4.99], face: ['worried', 'worried'],
      text: ['i need to take shelter, or else the sandstorm is gonna {shake}dehydrate{/} me.', 'i really need to find shelter. i don\'t want to {shake}die{/} to a sandstorm.'],
    },
    // the barn's door
    locked: {
      voice: ['locked', 'locked'], dur: [2.59, 2.12], face: ['annoyed', 'confused'],
      text: ['the door\'s locked. {dim}great.{/}', 'why is it {shake}locked{/}?'],
    },
    // the key, out of the sand at the foot of the wall
    key: {
      voice: ['key', 'key'], dur: [2.59, 3.0], face: ['curious', 'earnest'],
      text: ['this key must be for the house back there.', 'i hope this key is for that house i just passed.'],
    },
    // out of the barn: something in the sand (the "huh?" from koa's room), and the same when the door slams on you
    huh: {
      voice: [9, 13], dur: [0.68, 0.6], face: ['confused', 'confused'],
      text: ['huh?', 'huh?'],
    },
    // ...the wall-climbing claws, dropped by whatever ambushed draxal
    claws: {
      voice: ['claws', 'claws'], dur: [2.12, 2.85], face: ['smug', 'earnest'],
      text: ['wow, that\'s convenient.', 'oh yes! this is {wave}perfect!{/}'],
    },
    // the control center
    buttons: {
      voice: ['buttons', 'buttons'], dur: [2.35, 2.85], face: ['annoyed', 'confused'],
      text: ['so many {shake}damn{/} buttons!', 'why are there so many of these buttons?'],
    },
    opened: {
      voice: ['opened', 'opened'], dur: [1.8, 2.51], face: ['curious', 'curious'],
      text: ['the wall must have opened.', 'oh, that must have been the wall opening.'],
    },
    // the black soul, in the control room with the lights out (js/game/states/roof-state.js); her scream
    // is her scream from koa's room. `at`: when the camera does things while it's said (seconds into the
    // line, found from the pauses in the recording) - she says the two halves of thinking 2 the other way round
    soul1: {
      voice: ['soul1', 'soul1'], dur: [1.57, 2.69], face: ['alarmed', 'alarmed'],
      text: ['{SHAKE}what the-{/}', '{SHAKE}w-w-what?{/}'],
    },
    scream2: {
      voice: ['scream2', 'scream2'], dur: [1.41, 1.8], face: ['scream', 'scream'],
      text: ['{SHAKE}aaagh!{/}', '{SHAKE}aaagh!{/}'],
    },
    soul2: {
      voice: ['soul2', 'soul2'], dur: [2.35, 2.77], face: ['alarmed', 'alarmed'],
      text: ['what the hell is {red}that{/}?!', 'what is {red}that{/}?!'],
    },
    soulPause: {
      voice: ['soulPause', 'soulPause'], dur: [1.49, 3.0], face: ['skeptical', 'skeptical'],
      text: ['{dim}wait a second.{/}', '{dim}w-w-wait...{/}'],
    },
    // (core: its core lights up - "boss type" / "the soul and body")
    soulThink: {
      voice: ['soulThink', 'soulThink'], dur: [4.75, 5.15], face: ['skeptical', 'skeptical'],
      text: ['it seems like a boss type of enemy. that means i can probably hit it.', 'it seems like an abnormal entity, but it has the soul and body of a boss type.'],
      at: [{ core: 1.8 }, { core: 2.5 }],
    },
    // (float: the shot of it not touching the floor - "jump"; spots: its weak spots light up)
    soulThink2: {
      voice: ['soulThink2', 'soulThink2'], dur: [5.8, 4.99], face: ['curious', 'curious'],
      text: ['it\'s flying, so i might have to jump and hit it. it also looks like it has some {red}weak spots{/}.', 'it also seems to have a lot of {red}weak spots{/}, but i have to jump and hit it.'],
      at: [{ float: 0, spots: 2.9 }, { spots: 2.1, float: 3.0 }],
    },
    soulThink3: {
      voice: ['soulThink3', 'soulThink3'], dur: [3.0, 4.13], face: ['earnest', 'earnest'],
      text: ['if i hit it enough, it\'ll probably drop.', 'maybe if i hit it enough, it\'ll drop. {dim}hopefully.{/}'],
    },
    beforeRoar: {
      voice: ['beforeRoar', 'beforeRoar'], dur: [1.65, 2.85], face: ['worried', 'worried'],
      text: ['but if not...', 'but if everything i just said was wrong...'],
    },
    afterRoar: {
      voice: ['afterRoar', 'afterRoar'], dur: [3.0, 1.8], face: ['alarmed', 'alarmed'],
      text: ['{SHAKE}then i\'m freaking screwed!{/}', '{SHAKE}i\'m gonna die!{/}'],
    },
    // trying to go back the other way
    refusal: {
      voice: ['refusal', 'refusal'], dur: [4.44, 4.36], face: ['deadpan', 'worried'],
      text: ['it\'s way too {wave}hot{/} over there. no point in going this way.', 'on second thought, maybe going this way isn\'t a good idea.'],
    },
  };

  /** The voice file for a line (null if there isn't one). */
  function voiceFile(n, gender) {
    const V = NT.Config.assets.voices;
    const female = gender === 'female';
    if (n === 'refusal') return (female ? V.girlRefusal : V.boyRefusal)[0] || null;
    if (typeof n === 'string') return (female ? V.girlEnd : V.boyEnd)[n] || null;
    return (female ? V.girl[n - 1] : V.boy[n - 1]) || null;
  }

  /** A line as the dialogue box wants it, for this character: { id, text, face, voice, dur, at }. */
  function line(id, gender) {
    const L = LINES[id], k = gender === 'female' ? 1 : 0;
    return { id, text: L.text[k], face: L.face[k], voice: voiceFile(L.voice[k], gender), dur: L.dur[k], at: L.at ? L.at[k] : {} };
  }

  NT.DesertScene = {
    LINES,
    // the place: its name and what it says under it, and its music (NT.Config.assets.desertMusic)
    title: 'marifad desert',
    about: ['a very sunny and hot desert.', 'no travelers come here, mostly for safety reasons.'],
    line,
    voiceFile,
    /** Every voice file this character's lines use (to load ahead of time). */
    files(gender) {
      return Object.keys(LINES).map((id) => line(id, gender).voice).filter(Boolean);
    },
  };
})(window.NT);
