/*
 * What it says when you die (js/ui/screens/death-screen.js): what got you, and a word on the subject.
 *
 *   NT.DeathLines.about(by, place) -> { got, line }
 *     by      what did it: a creature's `kind`, or a word for whatever else can (see BY) - it comes with the hit
 *             (`by` on what's handed to NT.Player.takeHit, hurt or knockOut)
 *     place   where: a key of PLACES (the state's name; the cave's ring is 'ring')
 *
 *   got       always the same for the same thing. Keep it short: it's in the big font
 *   line      any of that thing's, or of the place's, and never one of the last few again
 *
 * Lowercase, all of it (the font has capitals, but nobody in this game does).
 */
(function (NT) {
  'use strict';

  const BY = {
    // --- the facility
    dummy: ['the training dummy got you.', 'it isn\'t even trying.', 'beaten by a training dummy. noted.', 'the dummy gloats, silently.', 'this is what the training was for.'],
    guard: ['a facility guard got you.', 'there\'s a form for this. somebody\'s filling it in.', 'nothing personal. it\'s barely even professional.', 'they\'ll be talking about it at lunch.'],
    robot: ['a security robot got you.', 'it logs you as "resolved".', 'it goes back to its charging dock, satisfied.', 'have you tried turning it off?'],
    // --- the marifad desert, and the wall
    mummy: ['a mummy got you.', 'it only wanted a hug.', 'thousands of years old, and it still won.'],
    cactus: ['a cactus got you.', 'a plant. you lost to a plant.', 'to be fair, it was covered in warnings.'],
    scorpion: ['a scorpion got you.', 'it was the end with the sting on it.', 'claws at one end, sting at the other. you found both.'],
    falcon: ['a falcon got you.', 'it screeched first. that was the warning.', 'death from above. rude.'],
    worm: ['a sand worm got you.', 'the rumbling was the clue.', 'for a moment there, you were lunch.'],
    crab: ['a crab got you.', 'a crab.', 'it\'s gone back to walking sideways.'],
    devil: ['a dust devil got you.', 'that\'s wind. you lost to some wind.', 'it didn\'t even notice.'],
    entity: ['one of the entities got you.', 'it never said a word.', 'draxal did warn you about them.'],
    // --- the glacial frostlands, and the cave
    snowman: ['a snowman got you.', 'it doesn\'t even have legs.', 'somebody built that. for fun.'],
    golem: ['an ice golem got you.', 'it was slow. you were slower.', 'you had all that time to move.'],
    wolf: ['a wolf got you.', 'it growled first. that was polite of it.', 'not the petting kind.'],
    penguin: ['a penguin got you.', 'nobody has to know.', 'it waddled off without looking back.'],
    snowball: ['a rolling snowball got you.', 'big, round, white, and coming straight at you.', 'you can jump over those.'],
    club: ['a goblin with a club got you.', 'bonk.', 'a lump of ice on a bone. it does the job.'],
    spear: ['a goblin with a spear got you.', 'the pointy end, as it happens.', 'it kept its distance. you should have kept yours.'],
    thrower: ['a goblin with a snowball got you.', 'a snowball. a small one.', 'good arm, that one.'],
    // --- the greenever forest
    boar: ['a boar got you.', 'it was on its way somewhere. you were in the way.', 'it never even slowed down.'],
    spider: ['a spider got you.', 'it was above you. it\'s always above you.', 'eight legs, and it only needed the two.'],
    snapper: ['a snapper got you.', 'it was a very pretty flower.', 'stop and smell the flowers, they said.'],
    raccoon: ['a raccoon got you.', 'it slapped you. to death.', 'it only wanted your arrows.'],
    stump: ['a tree stump got you.', 'it was asleep. you could have left it asleep.', 'you lost to most of a table.'],
    spy: ['a spy got you.', 'you never saw it coming. that\'s the idea.', 'nothing personal, apparently.', 'he was behind you. he\'s always behind you.'],
    // --- the arcane dimension
    mite: ['a mana mite got you.', 'it\'s the size of a shoe.', 'one little nip too many.'],
    grimoire: ['a grimoire got you.', 'killed by a book. it wasn\'t even a long one.', 'you can\'t say you weren\'t gripped.'],
    shardback: ['a shardback got you.', 'it curls up into a ball. then it\'s your problem.', 'flattened. in one go.'],
    watcher: ['a watcher got you.', 'it looked at you. that was enough.', 'if looks could kill. they can.'],
    hat: ['a hat got you.', 'a hat.', 'it isn\'t even your size.'],
    rabbit: ['a rabbit got you.', 'out of a hat, and straight for you.', 'it was the fluffy one.'],
    // --- nobody's fault but yours
    water: ['you drowned.', 'you ran out of air.', 'the bubbles were a hint.', 'you were holding your breath. you were holding it very well.'],
    radiation: ['the mana radiation got you.', 'you\'re glowing, if it helps.', 'that\'s what the barrier was for.'],
    // (F9's "die" button: js/ui/screens/admin-screen.js)
    admin: ['you did this to yourself.', 'there was a button. you pressed it.', 'it does what it says on it.'],
    something: ['something got you.', 'whatever it was, it\'s gone quiet now.', 'you never saw it coming.'],
  };

  // ...and what the place has to say about it
  const PLACES = {
    play: ['you have been neatly folded.', 'the facility makes a note of it.'],
    desert: ['the desert doesn\'t care.', 'the sand\'s already covering you up.'],
    walltop: ['it was a long way up, for this.', 'nice view, at least.'],
    frost: ['the snow doesn\'t care.', 'you\'ll keep. it\'s cold enough.'],
    cave: ['you can hear them giggling somewhere.', 'it echoes, down here.'],
    ring: ['the crowd loves it.', 'the crowd goes wild. not for you.', 'that got the biggest cheer of the night.'],
    forest: ['something comes and sniffs you. it loses interest.', 'a leaf lands on you. it\'s the thought that counts.'],
    arcane: ['you fizz gently for a while.', 'the crystals hum. it isn\'t a sad hum.'],
  };

  const REMEMBER = 4; // it won't say any of the last this many again
  const last = [];

  function about(by, place) {
    const [got, ...lines] = BY[by] || BY.something;
    // (a thing's own come up twice as often as the place's)
    const all = lines.concat(lines, PLACES[place] || []);
    const fresh = all.filter((l) => !last.includes(l));
    const line = NT.Utils.pick(fresh.length ? fresh : all);
    last.push(line);
    if (last.length > REMEMBER) last.shift();
    return { got, line };
  }

  NT.DeathLines = { about, BY, PLACES };
})(window.NT);
