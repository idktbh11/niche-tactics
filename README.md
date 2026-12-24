# niche tactics

A humorous retro pixel-art RPG. This build contains the **main menu,
character creation, class select and the first gameplay**: four randomized
living backgrounds, the swaying title, working settings, help, credits, and
PLAY, which leads to 10 save slots, character creation (body, hair, name),
the class select, and then you wake up in a weird facility with a training
dummy, an inventory and a skill tree.

## Saves and names

- Up to 10 save slots, stored in `localStorage` (`nicheTactics.saves`). Code:
  `js/systems/saves.js`, `js/ui/screens/slot-screen.js`,
  `js/ui/screens/creator-screen.js`, `js/game/states/slots-state.js`.
- The player character (`js/art/hero.js`) is built with the same character
  generator as the background people (`js/art/characters.js`), so it shares
  their body and animations. It's just plain white with eyes only.
- Names are checked by `js/systems/name-filter.js`, which uses the bundled
  [obscenity](https://github.com/jo3-l/obscenity) library (MIT) in
  `js/vendor/`. It catches slurs and abuse, including leetspeak, spaced-out
  and look-alike spellings. To update the library: `npm install`, then
  `npm run build:vendor`.

## Class select

After a character is made (or when loading a save that has no class yet) the
screen fades to black, "choose your class" slams in, then the four cards slam
in with a shockwave each (fighter red, sword holder blue, archer green, mage
purple) and the "Class Select" song loops. Click a card (or arrows + Enter)
to read about it; CHOOSE asks twice, then the card zooms in, the screen stays
black for 2 seconds and the game starts. The class is saved with the slot.

- Class names, colors and descriptions: `js/data/classes.js` (to add to a
  description, add lines to its `description` list).
- Card art: `assets/classes/*.png`, made from the supplied card images (cropped
  to their frames). Paths are in `NT.Config.assets.images`.
- Timings and layout (2 s of black, 0.6 s between slams...):
  `NT.Config.classSelect` in `js/core/config.js`.
- Code: `js/game/states/class-state.js` (the sequence),
  `js/ui/class-cards.js` (cards + title, drawn at full resolution so they sway
  smoothly), `js/ui/screens/class-info-screen.js` (description + CHOOSE),
  `js/gfx/shockwaves.js`.

## The record room

There's a secret on the main menu: type `ost`. (Nothing says so.) The floor
goes, you fall past the dirt, and the lights flicker on in the room the menu's
music has been coming from all along. Every song in the game is on its wall, a
record each.

- Click a sleeve (or arrows + Enter) and that record comes off the wall and
  goes on. It's on repeat until you put on another. The one that's playing,
  again, or the record itself: the needle up, and back down where it was.
- The arrows on the display (or R) are the other way to be on repeat: all of
  them, one after another, and round again.
- Whatever was playing upstairs is on the deck when you get there. Esc (or the
  button) takes you back up: if it's one of the menu's own songs it comes with
  you, and the playlist goes on from it.
- The room goes by the music. The light takes the song's colour, and the
  speakers, the needles, the lamps, the mirror ball and whoever that is in the
  armchair move to what's really playing: `js/data/song-levels.js` is how much
  bass, middle and treble every song has, twenty times a second.
- Click whoever's in the chair, the cat, or the neighbour in the window.
- Only the menu itself listens for the word: in a name, or over the settings,
  it's just letters. Capitals work, and so does typing it slowly.
- Code: `js/game/states/ost-state.js` (the way there and back, what you
  press), `js/world/record-room.js` (the records going on and off, everything
  that moves), `js/art/record-art.js` (the sleeves and the records),
  `js/art/record-room-art.js` and `record-room-bits.js` (the room, and what
  moves in it), `js/game/states/menu-state.js` (the word).

## Gameplay: the facility

You wake up on the floor of a weird facility while the lights flicker on one
by one, sit up slowly, look around, stand up and pick up your weapon (Esc or
Enter skips the cutscene). Loading a save with a class goes straight here.

- **Classes and M1 (attack).** Every class gets a fourth M1 from its skill
  tree. Fighter: jab, cross, front kick (air combo too), plus a haymaker -
  the hardest-hitting M1s in the game (steady damage is the fighter's
  thing). Sword holder: three slashes, plus a lunging thrust - quicker
  swings that hit lighter (its damage comes in bursts, from its moves). Archer: hold to draw
  the bow (a full draw hits harder and the arrow flies faster), tap for a
  quick shot; you can walk and jump while drawing (you keep aiming the same
  way, so you can back off); arrows stick in things and can be picked back
  up. Power shot makes every fourth arrow in a row glow, go through things
  and hit twice as hard. Mage: attack swings the staff (plus a slam that
  sends a shockwave along the floor), and the purple beam has its own button
  ("mage beam", uses mana, 2 second cooldown: the line under the mana bar
  fills back up).
- **Moves** (keys 1 / 2 / 3, or Q / R / C). Each skill tree has three moves
  in its middle row:

  | class | 1 | 2 | 3 |
  | --- | --- | --- | --- |
  | fighter | quick kick: a taekwondo spinning kick - a step in, a whole turn on the spot, the heel whipping round high; hits hard, stuns | uppercut: launches them and you; in the air it starts the air combo over, even while it's cooling down | aerial kick: air only, a spin in the air, then a dive kick out of it: diagonally while holding left/right, straight down otherwise |
  | sword holder | air cut: a flying cutting wave | whirlwind: a full spin, three cuts all around you | pierce: a thrust through everything in a line |
  | archer | quick shots: four arrows in a burst | volley: one arrow up, a rain of arrows down | wind arrow: hold to charge (you can walk and jump), goes through everything, confuses |
  | mage | blast: a bigger beam after a wind-up, goes through everything (25 mana) | arcane turrets: two turrets that follow you and shoot fire (burn), ice (slow) or lightning (shock) beams (35 mana) | mana shield: nothing hurts you for 4 seconds (30 mana) |

  Moves have cooldowns (`cd` in `js/game/play/abilities.js`; the mage's
  quick study talent shortens them). Moves can't cut into an M1 (a swing,
  a shot or a beam): one pressed right at its end comes out once it's
  over. Status effects (stun, confuse, burn,
  slow, shock) live in `js/game/play/status.js`, the turrets in
  `js/game/play/summons.js`.
- **The emblem** (bottom left): a big circle with your class symbol (fist,
  sword, bow, staff) and three small circles for moves 1-3, all outlined in
  the class color. Unlearned moves show a lock, cooling moves a countdown.
- **Fighter launcher** (skill tree, needs haymaker): hold jump as your
  fourth M1 goes in and the haymaker becomes a rising kick that launches the
  target, and you go up with it, right alongside (DMC style). At the top you
  both hang for a moment; then the air combo: four air M1s, and while
  they're going in you and the target both stay right where you are in the
  air (Vergil style - no drifting). The fourth one slams it back into the
  floor. After a full air combo, air attacks rest for 2 seconds. The
  uppercut skips that rest: uppercut them back up after the slam and you
  can go straight into a fresh air combo; its own 5 second cooldown is what
  keeps it from looping forever.
- **Each class moves differently:** its own idle, run (real strides; the
  weapon hand stays steady), jump, dash (fighter rush, sword holder flash
  step, archer roll, mage blink) and block (fighter parry, sword holder
  deflect, archer guard, mage barrier).
- **Blocking** lets you shuffle slowly (still facing the same way). Each
  class has its own guard meter over its head. Holding block costs nothing;
  every hit you block wears it down, and when it runs out your guard breaks:
  you're stunned for a moment and can't block until it has refilled a bit.
  The numbers are `block.guard` in `js/game/play/kits.js`.
- No mouse cursor in the game. Mouse buttons are bindable like keys (left
  click attacks and right click blocks by default).
- **Sounds.** Every attack, move, dash and hit has its own synthesized sound
  (`SOUNDS` in `js/systems/audio.js`), loud enough to sit over the facility
  hum.
- **Admin panel** (pause > admin, or F9 in the game): give yourself talent
  points (they come as levels, up to 99), refund the whole tree, refill
  health/stamina/mana/arrows, reset every cooldown, and die (on the spot, for
  a look at it).
- **Inventory** (I / Tab): weapon, headwear and outfit slots plus a 12-slot
  bag. Starting weapons: rusty wraps, wooden sword, wooden bow (20 arrows),
  wooden staff. A hard hat and a jumpsuit are lying around the facility.
  Tools (the facility recall) aren't worn: clicking them uses them.
  Without your class weapon you fight with your fists.
- **Skill tree** (T / O): a different 16-node tree per class
  (`js/data/skills.js`), with your class's crest behind it: your class
  symbol in a laurel wreath, like a medal, with a shine going over it now
  and then. Taking down enemies gives experience (the training
  dummy gives none: it's for practice); every level is a talent point, and
  you start with one. Each level takes more experience than the last: 120
  for level 2, then 209, 316, 441, 584... (`xpToNext` in
  `js/systems/hero-sheet.js`). Talents cost more further right
  (1, 1, 1, 2, 2, 3, 3 points per rank by column), moves cost 2, 3 and 4,
  and a full tree takes 45-53 points. Saves from before the price change
  get refunded whatever they can no longer afford, deepest first. Learning
  the last skill sets off a "skill tree complete" banner (everything
  unlocked, everything maxed out), and the tree says so from then on.
- **Health regen.** Out of combat (nothing has hit you and you haven't hit
  an enemy for 3 seconds, and nothing awake is after you), your health comes
  back at 7% a second: green pluses drift off you and the health bar's edge
  glows green.
- **The dummy console** (E) switches the metal dummy between a punching
  bag, punching back and shooting orbs, to practise blocking, parrying and
  deflecting. It'll kill you if you let it (see "Dying").
- Progress (level, xp, skills, gear, bag, arrows, how far the story has
  got) saves on its own: every 30 seconds, on level up, on changes and when
  you pause or quit.

Code: `js/game/states/play-state.js` (the facility, cutscene, saving),
`js/game/play/` (player, class kits, moves, status effects, turrets, VFX,
dummy, projectiles, physics, HUD, level layout), `js/art/hero-anims.js`
(every class animation, as key poses with generated in-betweens),
`js/art/hero-rig.js` (draws them), `js/art/weapons.js`,
`js/art/facility-art.js`, `js/data/items.js`, `js/systems/hero-sheet.js`
(stats, xp, skills, equipment), and the inventory, skill tree, pause and
admin screens in `js/ui/screens/`. Most sound effects are synthesized in
`js/systems/audio.js`.

## The story so far: the breakout

The door at the end of the training room (the "coming soon(ish)" one) is a
bulkhead you can break: hit it with anything until it dents, cracks, hangs
off its frame and gets blown out into the corridor. Then the alarm goes off,
and it's a fight through four sections:

| section | who's there |
| --- | --- |
| security checkpoint | two guards (one at the booth, one on patrol) |
| robot maintenance bay | two robots asleep in their charging docks, a guard on the catwalk |
| junction | two guards and two robots (one rolling a beat, one docked), crates for cover |
| main hallway | three guards and two robots (one docked), a couple of crates |

- **Guards** carry rifles. They notice you ("hey!"), keep their distance,
  raise the rifle with a red laser sight that tracks you and then locks on
  (two beeps) just before a two-round burst, reload every third burst, and
  shove you with the rifle butt if you get too close. Block bullets (they
  only chip at the guard meter), parry them as the fighter, dash through
  them, or deflect them back as the sword holder.
- **Robots** sleep in their docks until you come near ("do not wake the
  robots"), then roll at you and jab with a stun clamp after a wind-up, and
  every few seconds rev up and charge. They're armored: light hits don't
  stop them mid-attack, heavy ones do. They blow up when they die.
- Both can be launched, juggled and slammed like the dummy (the fighter's
  launcher rides them up too), take every status effect, and hop over low
  crates. Hits in the middle of an M1 string barely move them, so the
  string stays together - and its last hit (the 3rd, or the 4th once you
  have it: then the 3rd is a plain hit again) knocks them back: a hop
  back out of reach, landing on their feet with a skid - and for a moment
  after, nothing staggers them (hits land, but they get their turn), so a
  string can't just go round and round on one (the fighter's launcher
  sends them up instead). Every class with M1s (the archer's
  is its bow); the mage's beam knocks them away harder still.
- **Experience** only comes from taking enemies down: 60 for a guard, 90
  for a robot. Hitting things gives none, and the training dummy gives none
  at all.
- Each section ends in a security shutter with a red light. It opens once
  everything in the section is down; the junction's is the blast door to
  the main hallway. Walk up to it and the camera looks down the hallway
  first ("it's long. really, really long.").
- Past the hallway's shutter is **the main room**: dark, and empty. The
  lights stutter on to nothing at all... then the vent at the far end
  rattles. Hit its cover off and crawl in ([E]).
- Die past the door, and you come round at the start of the section you
  were in, and that section starts over - without the ones you'd already
  killed (see "No farming" below). Continuing a save that's already
  out of the training room skips the wake-up and starts at the checkpoint
  (with everything cleared: just outside the main room).

Code: `js/game/play/breakout.js` (the door, sections, shutters,
checkpoints, the hallway and main room reveals, the vent),
`js/game/play/enemies.js` (guards and robots), `js/art/guard-anims.js` and
`js/art/enemy-art.js` (their art), the layout in `js/game/play/facility.js`.

## Koa

Through the vent: you crawl along a duct (hold right) until it gives way
under you. Then down into the office of **Koa** (a long black cloak lined
in red, the hood up, a little red crown on it), who is busy monologuing
about an orb when you come through his ceiling. The talk that follows is
voiced, in a dialogue box with expression portraits: yours on the left, his
on the right, both turned toward each other. When he explains blackrifts it
cuts to pictures. He gives you the **facility recall**, runs out of time,
and blasts you up through the ceiling... and on, out to wherever your class
lands (below).

A boy and a girl get different conversations. They start the same and both
end with the recall and the blast, but she gives him a much harder time (he
gets a set of extra expressions for it). The voices are in
`Voicelines/Koa's Room/` (see "Voice lines" below): `Koa` (`Koa(n).mp3`, and
`Koa(n)[girlv].mp3` for her conversation), `Boy` and `Girl`. A girl's
portrait has her hair in her hair colour and eyelashes, and so does her
sprite.

- Press [E] / [J] / space / enter to move the dialogue on (or to finish the
  page it's typing); hold [esc] to skip the whole scene.
- The **facility recall** sits in your bag: click it (or select it and press
  enter) to be beamed back to the facility's training room - and, once
  you're there, back out to wherever you were. The vent is welded shut
  after koa.
- The subtitles are in `js/data/koa-scene.js`, one line per voice file, in
  the order they're said. They were transcribed from the audio (Whisper)
  and can be corrected there; nothing else depends on the wording.
- Big moments hit harder: shouted words shake in the box, some words
  are coloured or wobble, and lines can shake the screen, flash it, knock
  the dialogue box about or play a sting ("you WHAT?!" gets all of it).
  In the text, `{shake}`, `{SHAKE}`, `{wave}`, `{red}`, `{gold}`,
  `{purple}` and `{dim}` style the words up to `{/}`; a line's `fx` list
  times the rest.
- Your scream is saved for the end: you beg him to wait, he doesn't, and
  you scream all the way up through the ceiling.

Code: `js/game/states/koa-state.js` (the duct, the room, the scene),
`js/data/koa-scene.js` (the lines), `js/ui/dialogue-box.js`,
`js/art/portraits.js` (the expression portraits), `js/art/koa-art.js` (koa,
his room, the duct), `js/art/cutaways.js` (the blackrift pictures), and the
voice player in `js/systems/audio.js`.

## Where you land

Koa's blast sends each class somewhere different. Nobody ever mentions it
(not koa, not draxal), and every path ends at the same black soul fight.

| class | lands in |
| --- | --- |
| fighter | the marifad desert |
| sword holder | the glacial frostlands |
| archer | the greenever forest |
| mage | the arcane dimension |

Which class goes where is `BIOMES` in `js/systems/hero-sheet.js`
(`NT.Hero.biome`). What every landing place shares - the trip up through the
red, the black, your weapon, your lines and what happens during them, the
place's name, skipping, the recall - is `js/game/states/biome-state.js`; each
place is a state that builds on it.

## The marifad desert

The fighter's.

Koa's blast carries you up through a red nebula for about four seconds,
then everything cuts to black for three. Then a column of red light slams
down in the middle of a hot, dry, sunny desert and drops you in it, flat on
your back in a scorch mark, your weapon thrown into the sand beside you.
You try to get up ("damn." / "ow."), fall back, get up properly, pick your
weapon up, look round ("where am i?") - and the sun hits you full in the
face.

- At first you can only walk, slowly, with a hand up over your eyes (no
  running, jumping or fighting). Walk back the way you came (left of where
  you landed) and you refuse: it's too hot that way.
- A little way along you decide this is too slow, take a rusty sun mask out
  of your pocket and put it on (it stays on: on your sprite, your dialogue
  portrait and the face in the corner). Then the music starts - "Marifad
  Desert", looping - the place's name comes up ("marifad desert: a very
  sunny and hot desert. no travelers come here, mostly for safety
  reasons."), and you can run, jump and fight again.
- It goes on a long way: buttes, rock spires and pyramids far off, dunes,
  cactus, ocotillo, boulders, dead trees, bones, broken pillars, statues,
  obelisks, an old cart wheel, lizards, tumbleweeds, blowing sand, your
  footprints - and the heat: everything shimmers, a pixel at a time.
- **Things live out there**, each kind in its own places along the way (the
  same every time), turning up just off the screen as you head toward them
  (never more than four at once): scorpions (quick; a snap, and a sting that poisons you
  for a few seconds) and mummies (shambling; up close they grab you, a
  little further off they lash a bandage out that drags you in) from the
  start, then walking cacti (keep their distance and puff out a spread of
  needles; block them, or knock them back with the sword), falcons (circle
  overhead, screech, then dive at you) and, further on, sand worms (a
  mound coming for you under the sand, the ground shaking under your
  feet, then it bursts up and throws you; while it's up, hit it). They
  give 45 (scorpion), 48 (falcon), 65 (cactus), 75 (mummy) and 140 (worm)
  experience; the launcher, air combo and every status effect work on
  them.
- **Dust devils** drift your way every so often; one that catches you
  spins you off your feet (4 damage).
- **Water holes** every so often on the way out: jump in. You float with your head out;
  hold down to dive, jump to kick up (at the top: leap out, toward the way
  you're holding). Under the water you're holding your breath - the
  bubbles over your head, about nine seconds of them - and when they're
  gone you start to drown. Every water hole has sand crabs in it (26
  experience each): they pinch you in the water and leap at you from it
  if you stand right on the edge.
- **The wind.** A long way out from where you landed, the wind gets up
  ("damn, this wind is insane!" / "oh no. why is it getting so windy
  now?") into a sandstorm: the sky goes brown, the distance disappears,
  sand streams past and closes in round the edges of the view, and you're
  down to a slow walk, braced against it with a forearm up over your face
  (as slow as when you first landed - but you can still jump, dash and
  fight). Tumbleweeds come flying through on it: block one and nothing
  happens, let it hit you and you're knocked back (no damage), or smash
  it. It's there from that point on (head back the way you came and you
  walk out of it). Further in, things that shouldn't be out in a desert
  stand in the storm: a factory half under the sand, a water tower, a
  radio mast with its light blinking, a satellite dish, a tank, a plane's
  tail, shipping containers, pylons, a fence.
- **The wall.** Deep in the storm you stop: the camera goes on ahead to a
  huge wall across the way, like the wall round a military base (concrete,
  a sealed steel gate under lamps, a camera, "keep out"). "what the... why
  is there a huge wall here?" / "is this some kind of wall?" Then the storm
  roars into a gale (even less to see, slower still) and you need shelter
  ("i need to take shelter, or else the sandstorm is gonna dehydrate me." /
  "i really need to find shelter..."). Nothing new turns up out there.
- **The barn.** Closer to the wall the camera slides over to a metal barn
  standing back off the way. Its door's locked ("the door's locked.
  great." / "why is it locked?"). At the foot of the wall something's
  glowing in the sand: a strange key ("this key must be for the house back
  there." / "i hope this key is for that house i just passed."). It goes
  in your bag; take it back to the barn and open the door ([E]) - the
  black bars come in, and the cutscene of going in (see "Draxal and the
  great desert wall" below).
- Die in the desert, and you come round where you fell (out of the water, if
  you were in it), and whatever it was has wandered off.
- Hold [esc] to skip the cutscene parts. Continuing a save starts where the
  story is: at the scorch mark if the mask isn't on yet, a little past where
  it went on if it is, where the wind got up, past where you saw the wall,
  or at the barn's door once it's open (an older save that had met koa gets
  the trip through the red first).
- Your lines are in `Voicelines/Marifad Desert/Boy` and `.../Girl`:
  `Boy(14)`-`(18)` / `Girl(17)`-`(21)`, `Boy(refusal1)` / `Girl(refusal1)`,
  and at the far end `(wall reaction)`, `(shelter)`, `(locked out)` and
  `(key)` for each, with their subtitles (transcribed with Whisper) in
  `js/data/desert-scene.js`.

Code: `js/game/states/desert-state.js` (the trip, the landing, the walk, the
mask, what turns up where, the wind, the heat shimmer),
`js/game/play/desert-end.js` (the wall, the barn, the key, the door),
`js/art/storm-art.js` (the strange things in the storm, the wall, the barn,
the key),
`js/game/play/desert.js` (the desert: layers, the ground, what's on it, the
life in it, the water holes, how the wind looks),
`js/game/play/desert-foes.js` (the creatures, dust devils and flying
tumbleweeds), `js/art/desert-foes.js` (their art), `js/art/desert-art.js`
(the desert's art, shared with the menu's desert background),
`js/art/nebula-art.js` (the red), swimming and breath in
`js/game/play/player.js`, and the mask in `js/art/characters.js` /
`js/art/portraits.js`.

## Draxal and the great desert wall

- **The barn.** Open its door and the black bars come in: a cutscene, about
  forty seconds (see "Cutscenes"). Close on the padlock, the sand blowing
  past: your hand brings the strange key up, in, and turns it - a click -
  and the lock springs open and drops off into the sand. Behind you, out in
  the storm: the door swings in on the dark, and in you go, slowly. From
  inside, looking back at the doorway: you come in out of the storm's light,
  stop, and have a good look round. Over your shoulder, down the barn into
  the dark - and the lights come on, all at once, by themselves (the bang,
  and the sting after it), one of them flickering. You flinch, not a word. A
  trail of blood across the floor to the far wall, and a man on the floor
  against it: Draxal (about twenty; brown skin; built - a thick neck, broad
  shoulders and chest, big arms, his chest showing in the V of his gi; a
  messy black mop of hair hanging down over his brow, a black headband with
  white dots tied round it, a black cloak with white dots, hood down, over a
  black gi with white dots - the cloak hangs down his back to the floor,
  behind him, and his legs are out along the floor, the soles of his shoes
  toward you). Closer: slumped over against the wall, his head lolled, his
  right hand clamped over a cut in his bare left forearm, blood coming out
  between his fingers and dripping onto his leg, breathing hard through his
  mouth; up the wall by his head, the print of his bloody hand, dragged down
  it. Close on his face (a gash over one brow, the blood run down from it; a
  trickle from the corner of his mouth; no black eye, and his mouth's a
  plain one): one eye opens, slowly, looking down (the other stays shut)...
  looks up... and slowly goes wide. He doesn't know what he's looking at.
  Then the barn, the lamps on (they stay on), and the talk. Left halfway,
  next time it starts from the door (the padlock's gone); once he's been
  found, the door's just a door. He's serious, and everything about him is
  played straight. You talk (he tells you about the entities that ambushed
  him, how he feels about Koa, and that the way on is up on top of the wall
  to the control center). When you won't leave him there, he tries to get up
  to show he's fine, gets partway up the wall, and his body gives out under
  him. Then he sends you on your way.
- **Talking to him again** ([E] next to him): "what are you standing around
  here for?", then four things you can ask (keyboard: up/down and [E], or
  1-4; [esc] to stop): what he's doing here, when his healing will kick in,
  whether to come back later with better gear, and what's up with him and
  Koa. Only he talks; each answer is voiced, and the ones you've asked are
  dimmed.
- **The claws.** Back outside, something is showing in the sand ("huh?").
  Dig it out: wall-climbing claws, dropped by the entities that ambushed
  him ("wow, that's convenient." / "oh yes! this is perfect!"). With them,
  [E] at the foot of the wall climbs it: you step up to it, the claws go on,
  and up you go facing the wall (from behind, the claws biting in a hand at
  a time, grit coming off where they bite).
- **The top of the wall.** "the great desert wall - it hasn't been opened in
  decades." A walkway along the top of it, round a huge tinted dome that
  turns as you walk (you're going round it). Still a sandstorm up here, a
  lighter one, and it doesn't slow you. Along it: guards (who don't shout
  their facility lines up here), desert creatures, and the entities - tall, thin, glowing things that block anything you
  throw at them from the front (get round behind them, or break their guard
  with three heavy hits). Die up here, and you come round just short of
  the first lot you hadn't finished, and they're back (but not the ones you
  killed). The recall works (and brings you back up where you were).
- **The roof.** A long way along, an opening in the dome's base: [E] goes
  in. A long dark hallway, then the control room - a console of buttons the
  whole width of it ("so many damn buttons!" / "why are there so many of
  these buttons?"). Press one, any of them: a huge rumble, the room shaking
  ("the wall must have opened." / "oh, that must have been the wall
  opening."). On the way back out the blast door slams down in front of
  you ("huh?"), and the lights die.
- **The Black Soul.** Two seconds of dark, then a cutscene (black bars,
  the camera cutting): red eyes across the room ("huh?"). The lights
  stutter back on, and there it is: a tall thing of black fire, a flaming
  body and head, red eyes, floating over the floor ("what the-"). Its arm
  comes up, red light gathering in its hand; you scream and dodge - a dive
  forward under it, a roll out of it, up on one knee - as it fires: an
  impact frame (the screen stark black and white for an instant, lines
  bursting out from its hand), the room jolting, then slow motion as the
  beam tears over you into the blast door. "what the hell is that?!"
  "wait a second." A close look at it: fire, nothing to hit... but for a
  moment its body shows through, ribs and a burning heart ("it seems like
  a boss type of enemy. that means i can probably hit it."); a look under
  it - it isn't touching the floor - and its weak spots, ringed ("it's
  flying, so i might have to jump and hit it. it also looks like it has
  some weak spots." / "if i hit it enough, it'll probably drop."). It
  draws itself up ("but if not..."), and roars: the room shakes, everything goes red, every screen
  on the wall shatters ("then i'm freaking screwed!"). The fight's to
  come: for now it goes back to gary's (the placeholder). Hold [esc] to
  skip it. The girl says it her own way: "w-w-what?", "what is that?!",
  "w-w-wait...", "it seems like an abnormal entity, but it has the soul and
  body of a boss type.", "it also seems to have a lot of weak spots, but i
  have to jump and hit it." (the weak spots first, then the look under it:
  the camera follows what's said, from `at` in `js/data/desert-scene.js`),
  "maybe if i hit it enough, it'll drop. hopefully.", "but if everything i
  just said was wrong..." and "i'm gonna die!". The lines are in
  `Voicelines/Black Soul/Boy` and `/Girl`: `(reaction to black soul)`,
  `Boy(scream2)` (hers is her `Girl(scream)` from koa's room),
  `(reaction to black soul2)`, `(pause)`, `(thinking about how to beat
  black soul)` and its `2` and `3`, `(before roar)` and `(after roar)`
  (and the "huh?" is `Boy(9)` / `Girl(13)`, in `Voicelines/Neutral`).
- Continuing a save starts outside the barn's door (once it's open, until
  you climb), at the top of the wall where you climbed up, or at the start
  of the roof's hallway.
- Voices, in `Voicelines/Marifad Desert/`: `Draxal/Draxal(1)`-`(11)`,
  `Draxal(question)` and `Draxal(option1)`-`(option4)`; yours
  `Boy/Boy(19)`-`(26)` and `Boy(oh)`, and `(finding wall-climbing claws)`,
  `(button complain)` and `(wall open reaction)` for each (the "huh?" is
  `Boy(9)` / `Girl(13)`, in `Voicelines/Neutral`). The girl's side
  of the talk with Draxal isn't recorded yet: her lines type out at a
  reading pace. Subtitles (transcribed with Whisper) are in
  `js/data/draxal-scene.js` and `js/data/desert-scene.js`.

Code: `js/game/states/barn-state.js` (the barn, the talk, the questions),
`js/data/draxal-scene.js` (what's said), `js/art/draxal-art.js` (Draxal:
his look, animations and portrait), `js/art/barn-art.js` (the barn, its
lamps), `js/game/films/barn-film.js` and `js/art/draxal-film.js` (the
cutscene of going in: see "Cutscenes"), `js/ui/choice-box.js` (picking something to say), `js/game/play/desert-end.js`
(the claws and the climb), `js/game/states/walltop-state.js` and
`js/game/play/walltop.js` (the top of the wall, the dome), `js/art/walltop-art.js`,
`js/game/play/entities.js` / `js/art/entity-art.js` (the entities),
`js/game/states/roof-state.js` and `js/art/roof-art.js` (the hallway, the
control room, the black soul's scene), `js/art/blacksoul-art.js` (the Black
Soul).

## The glacial frostlands

The sword holder's: very snowy, very icy and very windy, in the middle of a
blizzard. The same trip up through the red and the same three seconds of
black, then the column of light slams into the snow, melts a crater down to
the dirt and drops you in it. You try to get up ("damn." / "ow."), get up,
pull your weapon out of the snow, look round ("where am i?") - and the cold
gets in.

- At first all you can do is shuffle along, shaking, teeth chattering (26 px
  a second: no running, jumping or fighting). Behind you there's only a wall
  of glacier ice.
- A little way along you go through your pockets and find a spare blanket (he
  decides he's about to freeze to death first; she remembers it as she says
  so). It goes round your shoulders, and stays on: on your sprite, your
  dialogue portrait, the inventory and the face in the corner. Then the music
  starts - "Glacial Frostlands", looping - the place's name comes up ("glacial
  frostlands: a chilly and frosty biome. being here is life-threatening."),
  and you can run, jump and fight again. Even wrapped up you're still a bit
  slow: 74% of your normal pace (`WRAPPED` in `js/game/states/frost-state.js`).
- **It's all deep in snow**: white mountains, glaciers and fir forests far
  off; firs bent under it (some buried to their tops), long drifts, dead
  trees, ice, crystals, berry bushes, snowed-over boulders, and now and then
  a sled, a signpost or a pair of huge tusks. It comes up over your feet (and
  everything else's); your footprints fill back in.
- **Things live out there**, at fixed places along the way, like the desert's.
  You meet one of each to start with, then a shuffled mix (two snowmen, a
  penguin, wolves and a golem in every five):
  - snowmen (55 experience): only a snowman until you get close. Then it hops
    about keeping its distance and lobs snowballs; get up close and it slaps
    you.
  - penguins (40): waddle up, squawk, flop on their bellies and slide at you.
    They bowl you over; up close they peck.
  - frost wolves (50): howl, prowl round you and dart in, then crouch
    (growling) and leap. Often in twos.
  - ice golems (170): huge and slow. Hits don't move it until enough of them
    land to stagger it, and nothing does while it's attacking. It throws a
    big punch, or raises both fists and slams the ground: a line of ice
    spikes comes up at you (jump it). It's wide open right after.
- **The blizzard** is already blowing when you land, and the further in you
  go the worse it gets, all the way (`Frost.stormAt`): thicker, faster and
  louder, harder to see in (the mountains go first, then the forest, then
  nearly everything but what's right by you), and harder to walk in - by the
  end you're braced against it. You can still jump, dash and fight. Head back
  and it eases off.
- **Rolling snowballs** come through on the wind: one every ten seconds or so
  to start with (not for the first stretch), twice as many far in. Block one or
  smash it and it bursts; jump it or dash through it. Let it hit you and you're
  rolled up inside: it cracks, then it bursts, and that hurts (8 plus a tenth
  of your health). Mash anything to break out sooner.
- **The cave.** A long way in, with the blizzard about as bad as it gets, the
  wind drops for a moment and you can see: the camera goes on to a cave - a
  great heap of glacier ice standing back off the way, a dark way in at the
  foot of it - and you're glad to see it ("yes! a cave!" / "finally! a
  cave!"). Then the wind comes back worse than ever, and stays that way: all
  but a whiteout ("shoot, i better hurry." / "uh-oh... i think it's getting
  worse. i gotta get there quick!"). The creatures stop a way short of it.
- **Past the cave** the snow's a wall of white, thicker the further you go,
  and the wind slows you to a stop in it; a little way in there's no going
  on at all. The first time you get into it, a gust throws you back out
  ("this snowstorm is so bad. i can't even go any further." / "it's way too
  bad over here. i can't go any further than this."). It's the cave or
  nothing - till Vuka's told you the way on ("The way on", below).
- **Going in** ([E] at its mouth): up to it and in, out of the wind and
  into the dark (the cave: below). Walk back out of it and you come out of its
  mouth, back in the blizzard.
- Die, and you come round where you fell, and whatever it was has gone.
- Hold [esc] to skip the cutscene parts (not going into the cave). Continuing
  a save starts where the story is: at the crater, past where the blanket went
  on, (once you've got that far) a long way in, or (once you've seen the cave)
  a little way short of it, with the storm as bad as it got - or in the cave,
  if that's where you were. (A sword holder saved out in the desert, from
  before the frostlands, starts again here from the trip through the red.)
- Your lines are in `Voicelines/Glacial Frostlands/Boy` and `.../Girl`
  (`(Glacial Frostlands1)`-`(3)` and `(5)`-`(7)` out here, `(8)`-`(11)` in
  the cave: there's no `(4)`), in `js/data/frost-scene.js`. Coming down in
  the snow you say the desert's landing lines.

### The cave

In from the left, out of the wind - mostly. The mouth's behind you, bright
with the storm, and snow still blows in through it (more in a gust), drifting
over the floor near the mouth; the wind dies away the further in you get.
Past that it's dark, and what light there is is blue: torches on the walls
("why are blue torches here?" / "what's up with the blue torches?"). Then
the name comes up: "the ice cave: out of the wind, at least." (a stand-in
name till it gets a real one). No music in here, bar the goblins'.

- **Frost goblins** live in here. Small, quick, pale green, a long ear and a
  tooth, and never on their own:
  - club goblins (40 experience): scurry up and bring a lump of ice on a bone
    right down on your head (a '!' first).
  - spear goblins (40): keep a spear's length off, draw back, and jab.
  - throwers (35): keep well back, scoop up snow and throw it (block it; the
    sword knocks it back). Get close and they run for it.
- **Ambushed.** A little way in, ice trickles down off the roof, and three of
  them drop on you. Further on there are more, standing about chatting (they
  turn round and see you). About halfway another lot drops off the roof ahead
  of you - and two more come running out of a tunnel behind you.
- **The ring.** In a high chamber they've a ring trampled into the snow,
  banners and blue braziers, and a crowd round it: a row behind, a few right by
  the camera, and its walls are goblins too. The crowd sees you coming ("there's
  more of them? whatever." / "how many of these guys are gonna keep coming?");
  walk in and it closes behind you.
  Then three waves to their music ("Goblin Wave", looping): beat 4 of them,
  then 8, then 12, a few at a time, jumping in over the crowd. The crowd cheers
  them on (and cheers when you get hit), gasps when one of theirs goes down and
  boos when a wave's over. The ring's goblins are worth no experience: it's
  their show. Die in there, and the wave starts again. Win the third and
  the crowd runs for it. (No recall in the ring.)
- **Their camp**, past the ring: tents, a fire, bones, drums, a totem - and
  nobody home. Go into the open tent ([E]): there's a chest in it, and in the
  chest a **winter coat**. You hold it up for a look, swing it on and pull the
  hood up, and wear it from then on - mustard yellow, fur round the hood, on
  your sprite, your dialogue portrait and the face in the corner (it's in the
  inventory if you'd rather not; the blanket's put away while it's on). In it
  snow and ice can't hurt you (snowballs, ice spikes and rolling snowballs
  burst off it), and out in the snowstorm you walk at your normal pace, no
  bracing against it. The white past the cave still stops you (and, once
  you can go on into it, still shoves you back).
- **The cell.** Past the camp, in the back wall, a cell with a padlock on it
  (up at it: "a lock. great." / "a lock? are you serious?"). [E] at it, then
  mash [space]: tugging at it, punching it, kicking the door, shaking it, a
  shoulder into it, and getting nowhere ("come on!" / "come on and break
  already!"). Keep at it and you have one last go, straining - and on the "HA"
  the lock comes apart in your hand and the door goes over backwards into the
  cell, both at once (timed off the recording: `breakIn.at` in
  `js/data/frost-scene.js`). Over your shoulder with the lock - and a word for
  it ("good god!" / "stupid lock!"). In you go: the black bars come in, and it
  goes black.
- **What's in there** (a cutscene, about forty seconds). Your steps in the
  dark, echoing off the stone, then you, from inside, coming in through where
  the door was: the cave's blue light behind you, the bars' shadows striped
  across the floor, your breath in the cold. You stop and have a good look
  round, serious about it, your brows going as you look (what's that, over
  there... and up there?). From up above: it goes back a lot further than a
  cell should, and you go on in - a torch sputters, and then every one of them
  goes up at once, blue, and you nearly jump out of your coat ("woah!": its
  words come up in the black bar along the bottom). Close on you: eyes wide,
  brows up, a drop of sweat, heart going (the hard hat, if you've it on, jumps
  too; you don't shake). You pull yourself together and look round again,
  hard - left, right, then ahead, at the far end - and your eyes go wide, and
  it's not good: brows up in the middle, gone pale, shrinking back from it.
  Over your shoulder, the two torches on the far wall catch, one and then the
  other - and there's someone there (you flinch back a step): a girl, chained
  up by her wrists (an iron cuff on each, and a chain from each up to an iron
  ring in the wall), head down, asleep. Down the chains to her face. Her brows
  draw together and her lashes flicker; she opens her eyes a little, still
  looking down, and her brows shift. That's all (not wide: she's only just
  coming round). Black, and on into the cell (the talk: next). You're as you
  are on your save: girl or boy, the coat and its hood, the hard hat, the
  blanket. Nobody's eyes have a shine in them in here: plain dark, both of
  you.
  She's **Vuka**, seventeen or so: long black hair tied back with a red cord,
  a scar down through her left eye, amber eyes; a samurai's white kosode and
  crimson hakama, half torn off her (the left sleeve gone at the shoulder and
  a bandage round that arm, the side ripped open, the hem torn). No music,
  and nothing said but the "woah!": just the sounds, and the blizzard a long
  way off through the rock.
- **The talk with Vuka** (about three minutes). In the cell, from the
  side: the bars and the way in on the left, stone walls with ice frozen down
  them, icicles, every torch going, and her at the far end against the glacier
  ice, hanging off the ring. You stand a way off, your sword held down (not
  pointed at her). All of it voiced, in the dialogue box, in the order it was
  recorded, her portrait on the right: anime, like the cutscene has her (big
  amber eyes, a bit of blush), and anime faces, from groggy to furious to smug
  (^ ^, > <, eyes gone white with shock, an anger mark, a sweat drop), and
  her mouth plainly opening and shutting as she talks.
  She doesn't keep still through any of it. She comes round ("huh?"),
  yanks at her chains and wants to know who the hell you are; the frost
  goblins stuck her up there (she looks away: they tried to do weird things
  with her); about an hour ago; "free me already, will ya?" (a kick). "oh
  yeah, my fault" - and you throw two knives, one after the other: the first
  cuts a chain and she swings off the other, the second and she drops to her
  feet (the cuffs stay on her, a bit of chain hanging off each). She stretches,
  comes over, bows; you wave it off. How did you get here (she crosses her
  arms through the answer), and who shot you - hand at her chin. "i think his
  name was koa or something" - and she lunges and has you by the collar
  ("koa?!"), "where is he? tell me right now!", and yanks you in.
  A pause. Nobody moves. Crickets. Then you crash out on her ("how the hell am
  i supposed to know where he is?"), and she lets go and backs off. "damn it!"
  (a stomp), then her back to you, arms crossed; she'll tell you about it
  later. Then hands on her hips: the way on, through the frostlands to a
  village past the snowstorm (pointing, explaining, a hand going the whole
  time); your dirty work?; "please?"; she'll show you some things you can do
  with that sword; it had better make you stronger; she'll be behind you once
  she's done looting the cave - "you're also a thief?!" (you jump, then a
  facepalm) - "a girl's gotta get money somehow?" - "whatever." And she
  turns away to rub her hands over the looting to come, and you're free.
  The boy's side is voiced; the girl says the same lines, unvoiced for now.
  Their words are in `js/data/vuka-scene.js`, typed up off the recordings
  (Whisper), and three bits are guesses where it didn't catch them: "koa"
  (both times), "they started taunting me" and "free me already". Once the
  talk's had it's saved (`story.vuka`). Skip it (hold [esc]) and it still
  counts: you're at the end of it, her free, the chains cut.
- **After the talk** the cell's yours to walk about, and she stands about in
  it, turning to keep an eye on you. [E] at her and you step up to her, she
  turns round, hands on her hips: "what you still doing here? i said i'll
  follow you once i'm done." (shooing you on). Every time you ask (`AGAIN` in
  `js/data/vuka-scene.js`). Walk out through the doorway (left) and you're
  back in the cave, coming out of the cell where its door was. Go in again
  and there's no cutscene and no talk: just the cell, and her where you left
  her, the chains cut and the knives still in the ice. And the way on's
  open: out of the cave and on to the right ("The way on", below).
- **Out again**: back to the mouth and keep going left.
- Killed goblins stay dead (`k0.1`: the lot, then which of it). Die
  anywhere but in the ring, and you come round a way short of the first lot you
  hadn't finished, and the rest of that lot is back.
- Hold [esc] to skip the cutscene parts (the cell's and the talk too: hold it a
  second; not going in or out of anywhere, and not the mashing: that's yours to
  do). Continuing a save in here starts inside the mouth, a little way short of the ring once all three lots are dead, past
  the ring once it's won, by the tent once you've the coat, or by the cell once
  it's open. The recall works in here (not in the ring) and brings you back to
  the same spot (from the cell, just outside it).
- Your lines: `(Glacial Frostlands8)`-`(11)`, `(confusion about cave)`,
  `(grunt, breaks lock and jaildoor)` and `(woah)` (in the cell, when the
  torches all go up), in the same folders, and `(Glacial Frostlands12)`-`(26)`
  in the talk with Vuka (the boy's: there's no girl's yet). Hers are
  `Vuka(1)`-`(21)`, and `Vuka(if we try to talk to her again)` for after, in
  `Voicelines/Glacial Frostlands/Vuka`.

### The way on

Once Vuka's told you the way on (`story.vuka`), come back out of the cave and
keep going right. Nothing turns up out there any more, and no snowballs come
(not even far off, just to look at). The white past the cave is no wall now:
walk into it and it closes in round you instead, until all you can see is a
patch of snow round your feet, and you're down to a crawl (`CRAWL` in
`js/game/states/frost-state.js`).

- **The push.** Where it used to stop you, the storm starts shoving you back,
  and walking won't do it: braced, you mash [space] (even if jump's on
  another key, as well as that), each press a heave on into it. Stop and it shoves you back, all the way out if you let
  it (then you can walk again). The further in, the harder it shoves and the
  less you see: the white comes down over you as well. Most of the way in you
  say so ("come on!" / "come on, don't die on me, buddy!"). It's about
  fifteen seconds' mashing at five presses a second (`PUSH` in
  `js/game/play/frost-end.js`). At the end the white covers everything.
- **The black soul**, out in the white, much as the desert's goes. Black
  bars, the music gone, nothing but white. Then, on the right, two red eyes
  in it ("huh?"). A gust tears the white open a bit at a time, and there it is
  ("what the-"): you can still see it (black fire on white), if not much
  else. Its arm goes up, at the sky, and the storm over you goes red. You
  scream and dive forward out from under it as a beam comes straight down
  where you were standing: an impact frame, slow motion, the snow blasted up
  and melted down to the dirt. Up on one knee: "what the hell is that?!",
  "wait a second.", and a close look at it, its body showing through the
  fire ("it seems like a boss type of enemy...").
- **Its weakness**, out here, is the snow. Close on you: down on one knee, a
  handful of snow, packed, and up with a snowball ("since it's snowy, i
  could probably get snowballs to throw at him once he starts to fly." /
  "because it's so snowy, i could probably get snowballs to throw at him if
  he starts flying."). The snowball comes up on "snowballs", and on "fly"
  it's close on it, coming up off the snow (timed off the recordings:
  `weakness.at` in `js/data/frost-scene.js`). "if i hit it enough, it'll
  probably drop." Then it draws itself up ("but if not...") and roars:
  everything red, the snow torn up off the ground all round it and flung at
  you. You brace and get shoved back a step, and the snowball's blown to bits
  ("then i'm freaking screwed!"). The fight's to come: for now it's gary's,
  as from the desert's.
- Hold [esc] to skip the scene (straight to gary's); not the push, which is
  yours to do. Continuing a save starts a little way short of the cave, as
  before, so you push your way back in.
- Your lines: `(struggling to get through snowstorm)` in
  `Voicelines/Glacial Frostlands/Boy` and `/Girl` (hers is
  `girl(struggling to get through snowstorm.mp3`, no closing bracket), and
  `(glacial frostlands weakness)` in `Voicelines/Black Soul/Boy` and
  `/Girl`. The rest is the desert's black soul lines (the girl's too).

Code: `js/game/states/frost-state.js` (the landing, the cold, the blanket,
what turns up where, the blizzard), `js/game/play/frost.js` (the place: layers,
the ground, what's on it, the snowstorm, the cave and the white past it),
`js/game/play/frost-end.js` (seeing the cave, the gust, going in, coming back
out, the push), `js/game/play/frost-soul.js` (the black soul out in the
white; its sky arm is `pose.sky` in `js/art/blacksoul-art.js`; the snowball
is in `js/art/characters.js`, your scoop in `js/art/hero-anims.js`),
`js/game/play/frost-foes.js` (the creatures and the rolling snowballs),
`js/art/frost-art.js` and `js/art/frost-foes.js` (their art, the cave's
outside included), and the blanket in `js/art/characters.js`,
`js/art/hero-anims.js` and `js/art/portraits.js`. In the cave:
`js/game/states/cave-state.js` (what happens where: the ambushes, the ring and
its waves, the tent and the coat, the lock), `js/game/films/cell-film.js` (what's
in the cell: see "Cutscenes"), `js/game/states/cell-state.js` (the talk with
Vuka: who does what through it, the knives, the chains, the collar; then the
cell to walk about, talking to her again, the way out),
`js/data/vuka-scene.js` (what's said in it, who does what when, and what she
says when you talk to her again),
`js/art/cell-art.js` (the cell from the side, and the knives),
`js/art/vuka-art.js` (Vuka: her sprite, her animations and her portrait; her
clothes and cuffs are in `js/art/characters.js`, and your cell animations,
from standing easy to the facepalm, in `js/art/hero-anims.js`; the
cell's sounds, the knives and the crickets included, are in
`js/systems/audio.js`), `js/game/play/cave.js` (the cave
itself: its floor, the snow blowing in, the light), `js/game/play/cave-foes.js`
(the goblins and the crowd), `js/art/cave-art.js` (the cave, the camp, the
tent, the cell) and `js/art/cave-foes.js` (the goblins' looks and
animations). The coat is `winterCoat` in `js/data/items.js` (drawn in
`js/art/characters.js` and `js/art/portraits.js`; what it keeps out:
`landHit` in `js/game/play/player.js`).

## The greenever forest

The archer's: green, luscious and very deep, with trees so long you never see
the tops of them. The same trip up through the red and the same three seconds
of black, then the column of light comes down through the leaves and drops you
in the moss. Every bird in the place leaves. You try to get up ("damn." /
"ow."), get up, pull your weapon out of the moss, look round ("where am i?") -
and there isn't a sound. It's too quiet, and you say so.

- At first you go carefully: a slow walk, looking about you (46 px a second: no
  running, jumping or fighting). Behind you there's only the trunk of one tree,
  as wide as a house.
- A little way along, something gets you. It's an acorn, right on the head. But
  it could have been anything, so from then on you're on your guard: down into a
  crouch, a look at how many arrows you've got (not enough), and oh well. Then
  the music starts - "Greenever Forest", looping - the place's name comes up
  ("greenever forest: a green, luscious and very deep forest. the trees are so
  long, you can barely see the sky."), and you can run, jump and fight again.
- The archer doesn't wear anything for it, only takes care: crouched the whole
  time, looking back and forth now and then, and a bit slow with it. That's 84%
  of your normal pace (`CROUCHED` in `js/game/states/forest-state.js`); wrapped
  up in the frostlands it's 74%.
- **It goes on for miles**, and it's trees. Behind them there are more trees, and
  behind those more again, each lot paler than the last, all going straight up
  out of sight. The only sky is in the gaps between the leaves. The sun comes down
  through them in long beams and lands in pools on the moss, the bushes, ferns,
  flowers, toadstools, mossy rocks, stumps and fallen logs. Butterflies get out
  of your way. Some trees are right up by the camera and go past in front of you
  as you walk (you can see through one while there's something behind it).
- **Things live out there**, at fixed places along the way, and most of them are
  hiding. You meet one of each to start with, then a shuffled mix (three boars,
  three snappers, three spiders, two raccoons and a stump in every twelve, now
  and then two at once):
  - boars (60 experience): paw at the ground, then come straight at you, as fast
    as they can. Only a heavy hit stops one. Jump it, or block it and it's the one
    seeing stars.
  - snappers (55): a pretty pink flower, until you're close. Then it's a mouth on
    a stalk. It can't move, but it bites, and spits seeds at you further off.
    Leave it alone and it's a flower again.
  - spiders (55): eyes in a bunch of leaves overhead. Walk underneath and down it
    comes. It hangs there and spits web at you, and stuck in that you can hardly
    move (struggle, or dash, to tear it off). Hit it and its thread snaps. On the
    ground it jumps at you.
  - raccoons (45): jump out of a bush, and it isn't you they're after, it's your
    arrows. One grabs up to three and is off. Hit it and it drops them. Leave it
    and it gets bored and throws them away.
  - the stump (170): a tree stump, until you get near it. It was asleep. Slow, and
    as hard to stagger as the ice golem. Up close it swings a branch; further off
    it stamps and roots burst up where you're standing (the ground lifts first:
    keep moving), or it roars and giant pinecones come down (watch for their
    shadows). Dead, it's a stump again.
- **Old arrows** stick out of the ground here and there, one to three at a time.
  Somebody's been through before you.
- **The rustle.** A long, long way in (further than the desert is long:
  `RUSTLE_AT` in `js/game/play/forest.js`) the bushes behind you rustle. Then
  again, closer. You whip round, bow drawn, and there's nothing there - so
  something's following you. From then on you go at your normal pace, still
  crouched, and look round a lot more; and every so often a bush behind you
  rustles. You never see what it is.
- Die, and you come round where you fell, and whatever it was has gone.
- **The gate.** A long way on past the rustle (3000 px: `GATE_AT` in
  `js/game/play/forest.js`) there's a wall in the trees, off behind the
  nearest of them, and then the forest just stops. A gate, right across your
  way, and a huge one: two round towers with green copper roofs, doors of
  dark wood and iron with a tree in gold across the two of them, gold leaves
  on spikes along the top. You stop ("what the... a gate?") and look up it -
  the camera goes up with you, past the doors, the towers, the gold leaves,
  into the trees over it - and back down. "uh... i think i'll just climb
  over it, i guess." Nothing lives out by the gate: the creatures stop a way
  short of it.
- **The climb** is a little game of its own, up the middle of the doors a
  hold at a time - you're on the doors, facing them (seen from behind),
  reaching up for each one. The next hold lights up with the key it wants:
  [w] up to it, [space] a jump up to one further off, [a] / [d] across to
  one on the left / right (those keys themselves, or the arrows, whatever
  they're bound to). The right key and you're up to it (a jump's a proper
  one: down, and up off the doors at it). The wrong one, or too long about
  it (the bar under the key runs out: 2.3 seconds a hold at the bottom,
  1.25 at the top), and your hand slips, down to the hold before. Eighteen
  holds (`ROUTE` in `js/game/play/forest-gate.js`); the bar up the side is
  how far you've got. At the top you get a hand to the rail, and it's black.
- **Over the top** is a cutscene (`js/game/films/gate-film.js`): 25 seconds
  or so, and nobody says a word. The top of the gate, from the kingdom's
  side: a hand comes up over the rail and slaps down on it, then another, and
  you haul yourself up between them with your eyes screwed shut. You get your
  breath, you open your eyes, and whatever's out there makes you jump. Then
  it's over your shoulder: rooftops by the hundred, the road winding up
  through them, the old city on its crags a long way off, the great trees,
  doves going up past you - and the castle, all of it. Up it, close to: the
  door with a gold tree on it, the banners, the rose window, the towers and
  the bridges between them, to the gold leaf on the point of its spire. You
  again, looking from one side of it to the other, till your brows come down:
  right, then. And you turn round and climb down the inside, a hold at a
  time, your hands the last things off the rail. The forest's music goes as
  you get to the top; the kingdom's own ("Elven Kingdom") comes in as you
  open your eyes, and goes again as you climb down. You'll hear it next when
  you've got as far as the castle yourself.
- Hold [esc] to skip the cutscene parts (at the gate, its lines, and what's
  over the top; not the climb, which is yours to do). Continuing a save
  starts where the story is: where you landed, past the acorn, where the
  rustle was, or a little way short of the gate once you've seen it (walk up
  to it and [use] it to climb). Once you're over, it's the kingdom. (An
  archer saved out in the desert, from before the forest, starts again here
  from the trip through the red.)
- Your lines are in `Voicelines/Greenever Forest/Boy` and `.../Girl`
  (`(Greenever Forest1)`-`(4)`), in `js/data/forest-scene.js`. At the gate
  it's the boy's `(5)` (the file's `boy(Greenever Forest 5)`) and `(6)`;
  there's no girl's yet, so hers are words only. His `(7)` and `(8)` are
  said in the kingdom. Coming down in the moss you say the desert's landing
  lines.

Code: `js/game/states/forest-state.js` (the landing, the acorn, going about on
your guard, what turns up where, the rustle) and
`js/game/states/woods-state.js` under it (webs, old arrows, and the rest of
what it's got in common with the woods behind the kingdom),
`js/game/play/forest.js` (the
place: layers, the ground, what's on it, the trees in front, the bushes, the
wall in the trees), `js/game/play/forest-gate.js` (the gate: seeing it,
looking up it, the climb), `js/game/films/gate-film.js` (over the top of it:
the cutscene) and `js/art/castle-view.js` (the castle, the town and the sky in
it), `js/game/play/forest-foes.js` (the creatures), `js/art/forest-art.js` and
`js/art/forest-foes.js` (their art), `js/art/gate-art.js` (the gate, the wall
and its tower, what's over the forest), and the crouch, the looking about and
the climbing in `js/art/hero-anims.js` (you from behind, for the climb:
`js/art/hero-back.js`).

## The elven kingdom

Over the forest's gate: a city of elves under the giant trees. Houses with
steep tiled roofs, towers, a market, a castle, more of the city up in the
trees overhead - and nobody's to know you're in it. Everybody in it is an
elf.

- **Over the gate.** You climb down the inside of it, into a quiet lane at
  the edge of the town. The music for sneaking in starts, the place's name
  comes up ("the elven kingdom: an old, rich kingdom of elves, deep in the
  greenever forest. they don't like strangers. they like spies even less."),
  and you creep along, crouched, slowly.
- **The guards.** Round the corner the camera goes on ahead without you: two
  guards, talking. "alright, keep your guard out, mate. we gotta make sure
  none of these spies come into our kingdom, yeah?" "roger that, mate." Back
  to you: "there's guards. great." They split up, one of them coming your
  way - "shoot! i gotta hide!" - and from here you sneak (a bit quicker) and
  hide:
  - **in a house**: [use] at its door (any door without a stall or the
    fountain in front of it: the stalls stand between the doors, so that's
    nearly all of them). You slip in and wait just inside, peeking out
    through the crack you've left; when anybody comes near it's pulled to,
    and opened a crack again once they've gone by. [use] again to go back
    out.
  - **behind something**: hold [down] behind the barrels, crates, hay, carts
    and planters along this side of the street. Down there you're
    see-through, so you can still see where you are.
  - **rolling**: [dash] rolls you along the ground, anywhere in here (about
    seventy px; again a moment later). It's quicker across somebody's
    eyeline than walking it, but it's no harder to see.

  They walk their street up and down, look about at each end, and now and
  then stop and look back the way they came. The strip on the street in
  front of anyone is where they're looking. What they make of you is over
  their heads: a '?' and a little bar while one's making up its mind, '!'
  when it's sure. It doesn't take long (a guard close up, a fifth of a
  second; anyone in the market at the far end of what they can see, one or
  so: `EYES` in `js/game/play/elves.js`). Seen: "i caught my eye on the spy!
  get him!" (or "found one! get on him!"), he comes running, and you're back
  round the corner at the start of their street, and they're back on their
  rounds.
- **Don't play about with them.** Every time one of them catches sight of
  you and loses you again, that's a dot under its '?'. The first time it
  stares, and lets it go. But let a guard see you twice, or anyone in the
  market three times, and they've had enough of it: '?!', and over they come
  to look in the place you're hiding. They lean over the barrels, or pull the
  house's door open on you, and if you're still in there you're found. You've
  got as long as it takes them to walk over to be somewhere else. Nobody
  there: a look about, a shrug, and back to what they were doing. Stay out of
  their sight for a bit (sixteen seconds) and they forget one of the times.
- **The market.** Through the arch at the end of their street: stalls, a
  fountain, people everywhere. "damn, this place is populated like hell. now
  i gotta hide from everyone!" Everyone's got a life of their own: a fruit
  seller; two neighbours gossiping by the bakery, and the baker; the flower
  girl, and a very old sage (short-sighted) shuffling past her stall on his
  cane; a busker playing his lute at the fountain with his eyes shut; a
  sweeper; a mother at the pot stall, her boy running and hopping round her;
  a noble out for a stroll; a scholar with her nose in a book; the smith,
  hammering away; and two kids playing tag, the last thing before the
  district. Busy, they've only got eyes for what they're doing, so you can
  slip right past behind them; then they look up, and about. Kids at play
  don't look where they're going either: they stop dead now and then and
  look about, and that's when they'd see you. The men - the baker, one of
  the neighbours, the sage, the busker, the sweeper, the smith - never
  notice you at all: they're wrapped up in what they're doing (and there's
  no man's scream recorded to give them). Seen by one of the women or the
  kids, they scream about it in their own voice (the women "ah! who is
  that?", the younger ones "aah! a spy!", the kids "mommy! who is that?"),
  everyone near jumps, you go "oh, shit!" and back off with your hands up,
  and the two guards are in at the edge of the screen, flat out. One of them
  shouts it: "get him!" - and the next time it's the other one's turn, "i see
  him! get him!" When they're nearly on you, you scream ("ahhh!"), and they
  jump on you: the new one flat out across you, then the old hand, sat on top
  of the both of you. They've hardly landed and you're up again, straight
  away, at the arch - or at the last place you'd got past: the bakery, the
  fountain, the pot stall or the fish stall (it says which).
- **The castle district.** Past the market it's quiet: gardens, hedges, a
  statue, and the castle at the end, the training grounds' wall off to the
  right of it. The kingdom's own music starts and you walk normally. There's
  nobody about up here. The guards, the whole market, the people on the
  bridges and in the lane behind the houses: they've all gone (anyone you can
  still see hurries off back the way you came), and it's just as empty if you
  come back out of the castle. There's no going back the way you came.
- **The town itself** has plenty going on that's only there to look at.
  - *Far off*: the old city, up on its crags in the haze, waterfalls coming
    down off them and an aqueduct from one to the other. Nearer, the towers:
    balconies, flags, ivy, lights in some of the windows. Nearer again, the
    part of the city that's up in the trees: round houses on platforms round
    the trunks, stairs winding up them, rope bridges in between with people
    crossing them. Paper lanterns hang on long cords out of the leaves, the
    sun comes down through it all, birds go over.
  - *The houses*: tiled roofs with moss on them and the odd tile that doesn't
    match, dormers, weathervanes, flags on the turrets, smoke from the
    chimneys, pigeons in a row down the slope; curtains in the windows (a cat
    in one or two); striped awnings, signs over the shops' doors, swinging a
    little, baskets of flowers; washing and bunting and paper lanterns strung
    from one upstairs window to the next.
  - *The green*: behind the houses it's grass, all the way back to the next
    street, drawn a blade at a time - long and dark close to, short and pale
    further off, daisies and buttercups in it - with hedges, apple trees,
    vegetable beds, haystacks and beehives in it, and a lane that people go
    by on. You see it through the gaps between the houses (a wicket gate
    across one, a woodpile in the next, a rose arch) and over the gardens
    along the street: an orchard, with hives and hens; a kitchen garden, with
    a scarecrow and a well; a green behind the fountain, with a statue and a
    dovecote; a duck pond through the arch; and where the kids play, an old
    oak with a swing on it.
  - *The street*: pots and brooms and benches and baskets by the doors, a cat
    or two on the steps; a gutter down the middle, drains, puddles, leaves,
    what's fallen off the stalls, the kids' hopscotch; pigeons, which go up
    all at once if you get near them (they're only pigeons: nobody minds);
    the district's garden wall and the trees behind it, some in blossom; and
    close up along the bottom, railings and flower boxes and ferns going by.

  None of it gets in your way, and none of it sees you.
- **The hall.** [use] at the castle's door, and this is where you can tell
  they've got money. A long marble hall under a dark blue-green vault with
  gold stars on it, its ribs springing off the tops of the pillars like the
  boughs of a tree. Between one pillar and the next, something different
  every time: a stained-glass window (the golden tree, the white stag, the
  moon over the castle), its colours thrown down across the floor; the fire,
  a king over it, a chair either side and a cat asleep on the hearth; a
  tapestry of a hunt over a long table; the books, and a tall clock. Suits of
  armour, orange trees in tubs, urns, marble heads, portraits, a gallery
  along the top. The floor's polished so you can see it all in it, and
  there's a red carpet the length of the place with gold leaves down the
  middle. The fire, the candles, the chandeliers and the clock are all going,
  and dust turns in the light from the windows. Nobody's in. Out of the door
  at the far end - which you bolt behind you. "phew, no more hiding!"
- **The training grounds**, out the back, with the castle standing over the
  whole length of them: towers, battlements, flags. Along the foot of it a
  covered walk with lamps lit in it, full of shields and spears and helmets
  and armour. Out on the sand, everything a guard could want to hit: straw
  dummies, sandbags swinging, a quintain turning in the wind, a climbing
  wall, targets with arrows in them (and round them), a straw stag; racks, a
  grindstone, a gong; and in the middle a ring marked out with a green leaf
  in it, and the royal box over that, thrones and a striped awning and all.
  Pigeons, two braziers, water out of a lion's mouth. And an iron gate at the
  far end. "woah! a whole training ground?" "i can just tell this is a rich
  kingdom." Then something hits the door you bolted. Again. Again. And it's
  in pieces, and a guard comes through it: the big one. "hey, put your hands
  up!" "oh, come on!" Run for the gate at the far end and [jump] as you get
  there to go over it. You can't outrun him, you've only got a start on him.
- **Caught.** If he gets near enough first, he jumps. He's off the ground at
  your back, your bow goes one way and his halberd the other, and you're flat
  on your front in the sand with him on top of you. Close up, the handcuffs
  go on, one wrist and then the other. Then he stands you up and marches you
  off, and it's all of it again from the gate you came in over (the guards'
  talk too, but you can skip it).
- **Out.** Over, and down the other side: out in the forest again, the
  kingdom's wall behind you and him on the wrong side of the bars. What's
  out there is the next part (see "Round the back of the kingdom").
- **The guards** are three, and no two alike:
  - the old hand: tall and straight-backed, silver hair and a neat silver
    beard, an officer's helm with a crest of gold leaves, a green cape, a
    glaive. He does the talking.
  - the new one: young, freckled, eager, can't keep still; copper hair
    sticking out from under a helm a size too big for him, a plain spear.
  - the big one: broad as a door, dark-skinned, his hair cropped to a knot
    on top, a gold ring in his ear, dark steel, a halberd. He's the one who
    comes through the door.

  Each has a portrait (anime, the way vuka's is) and animations of his own.
  In the dialogue box they're all "elf guard". The townsfolk have no
  portraits: they say it in a bubble. (The box is along the top of the screen
  in here, and so are the tips: along the bottom they'd be over everybody in
  the street.)
- You can't fight in here, and nothing can hurt you: being caught is all
  there is. The HUD's hidden, and the recall doesn't work ("not in here. the
  flash would give you away."). Hold [esc] to skip a cutscene, and being
  caught. Nothing between the one gate and the other is kept (`story.kingdom`
  once you're in, `story.escaped` once you're out): continuing a save starts
  you just down off the front gate, or once you're out, round the back.
- Music: "The song that plays during the sneaking in that kingdom"
  (`sneakMusic`) from coming down off the gate to the end of the market, then
  "Elven Kingdom" (`kingdomMusic`) from the castle district on.
- Lines: yours in `Voicelines/Elven Kingdom/Boy` (and the forest's
  `(Greenever Forest7)` and `(8)`); the girl's aren't recorded yet, so hers
  are words only (and the guards still say "him"). The guards' are in
  `.../Elf Guards` (the second "get him!" came as an mp4: what plays is the
  mp3 made from it, next to it), the townsfolk's in `.../Elf Civilians`
  (each says the one in their voice: the women `(if u get caught1)`, the
  younger women `(2)`, the kids `(3)`; the men have none). All of it is in
  `js/data/kingdom-scene.js`; whose voice is whose, in
  `js/art/elves/civilians.js`.

Code: `js/game/states/kingdom-state.js` (what happens where: the guards'
scene, hiding, being caught and seen, the crowd, the castle, the lock, the
big guard and the chase; who's where in the market and what they do: `FOLK`),
`js/game/play/kingdom.js` (the place: the lane, the guards' street, the
market, the district, the houses' doors and peeking out of them, the castle,
the grounds; what you can hide behind: `COVER`),
`js/game/play/kingdom-street.js` (everything in the town that's only to look
at: where it all goes, and whatever in it moves), `js/game/play/castle.js`
(the same, for the castle's hall and the training grounds),
`js/game/play/elves.js` (everyone in it: what they're doing, which way
they're looking, what they make of you, coming to look where you're hiding,
the '?' and '!', the strips on the street, going home),
`js/data/kingdom-scene.js` (what's said, by whom), `js/art/kingdom-art.js`
(the houses, the stalls, the fountain, what you duck behind),
`js/art/kingdom-views.js` (the old city and the towers far off, the next
street's roofs, the castle from the street, the back gate),
`js/art/castle-hall.js` (the hall, and what's in it),
`js/art/castle-grounds.js` (the training grounds, and what's in them),
`js/art/kingdom-town.js` (the city up in the trees and who's on its bridges,
the lanterns, the signs, the lines, the awnings, what's by the doors and on
the cobbles, the district's gardens, the pigeons), `js/art/kingdom-green.js`
(the grass, and everything growing in it or stood about in it: the gaps, the
gardens, the pond, the oak, the hens), `js/art/gate-art.js` (the gate from
inside), and a folder of their own, `js/art/elves/`: `guards.js` (the guards'
looks and animations), `guard-portraits.js` (their portraits), `civilians.js`
(the townsfolk's looks and animations) and `cuffs.js` (the handcuffs going
on, close up). Your sneaking, hiding, rolling, backing off, being jumped on,
being flattened and cuffed, and getting over both gates are in
`js/art/hero-anims.js` (and you from behind, going in at a door or down the
gate, in `js/art/hero-back.js`); the doors, the bolt, the pounding, the
guards' boots and the pile-on, the handcuffs, the bars and the pigeons in
`js/systems/audio.js`.

## Round the back of the kingdom

Over the back gate and into the forest again: the same one, a long way
further on.

- **Out.** You land, and the big guard gets to the bars too late. He rattles
  them, shakes his fist at you, and goes off to tell someone. And then
  everything's back to normal: your bow's in your hands, your health and your
  face are back in the corner, your moves work. Nobody comes after you. Run.
  (Stand about for five seconds and you're told to.)
- **The commotion.** A good way from the castle there's something going on in
  the trees up ahead, and it's a cutscene. You, running at the camera, the
  forest going by, a look back over your shoulder; then a noise, and it makes
  you jump. Behind the nearest big tree, quick, and a look round the edge of
  it: two men all in black, and between them an elf, her arm out in front of
  a little girl. Their eyes, which is all there is to see of them. Hers, her
  teeth gritted, going from one of them to the other and back, her sister
  hanging on to her arm. And yours, wide - and then your brows come down.
  Nobody says a word in it.
- **The spies.** Then it's all from the side, and it's a talk: forty-nine
  lines, the longest there is. They're after somebody for their boss, and
  this one's feisty. So how about the kid instead? The big sister goes for
  the one who said it, and gets shoved over; next thing, he's got the little
  one under his arm, kicking, and his friend's got a knife out for the green
  stone round her neck ("isn't that like a tracker?"). "no!" And there's an
  arrow in the arm with the knife. "hey, how about you go pick on people your
  own size, huh?" The one who's holding her drops her and comes at you, and
  gets one in the shoulder. The third arrow stays on the string: "hurry up
  and leave before i start aiming for the head next time i shoot." They look
  at that for a bit. They look at each other. They go, a step at a time, and
  then a lot faster. The two sisters just stare.
- **The sisters.** They hang on to each other for a moment, elysia gets her
  bow out of the grass, and they come over to say thank you, which you're in
  no mood for. You tell her what sort of day you've had, and it's the same as
  with koa's "you WHAT?!": the music scratches off, there's a moment of
  nothing, and then a hit for each of "20", "damn" and "minutes", and every
  bird for miles goes up. She's the third princess of four. (The first one
  left.) The fourth's behind her. "right here." "hi!" They sneak out all the
  time, it turns out, and the spies were on their way in. Then she asks who
  shot you all the way out here, and you tell her his name - and she goes
  white, and her eyes fill up, and "i have to go", and she's off into the
  trees. You both shout after her. She doesn't stop.
- **Ellia comes with you**, from then on. She keeps up: a walk if you walk,
  flat out on her little legs if you run, a jump if you've gone up something,
  and if you leave her a long way behind she comes running in from the edge
  of the screen. When you stop, she stops and looks up at you, and if you
  stay stopped she finds something to do (a flower to look at, a hop,
  swinging about with her hands behind her back). In a fight she can't look
  (more of that further down). Nothing can touch her, and nothing goes for
  her. She comes along by the recall as well: she's in the training room with
  you, and back out again after.
- **And on you go**, the two of you, after elysia. That's "The dark", below.
- **Who they are:**
  - elysia: an archer. Blonde, down to her hips, a braid round the crown of
    it and a circlet of little green leaves; long ears, green eyes; an ivory
    dress with a green bodice laced up the front, tall boots, a quiver at
    her hip. Her bow's white wood and gold, and it's in the grass, out of
    her reach, which is why she isn't using it.
  - ellia: her baby sister, about six. The same hair in two bunches, tied up
    in coral, the same eyes twice the size, a lavender frock with a white
    collar, and the green stone on a cord round her neck.
  - spy 1: broad, brows like caterpillars, a nick out of one of them, amber
    eyes. Has his doubts. Has the knife.
  - spy 2: lean, pale eyes, a scarf. Does the deciding.

  The spies' mouths are under their cloths, so when they talk it's the cloth
  that moves. And you've got a face for this that you haven't used before
  (`ruthless`, in `js/art/portraits.js`: all in shadow, your eyes gone hard,
  one edge of light down the front of you).
- The recall works whenever you're free to go. Hold [esc] to skip any of it:
  the landing, the cutscene, the talk. The save keeps how far you've got:
  `story.escaped` once you're down off the gate, `story.commotion` once
  you've seen the cutscene (continuing starts you at the talk), `story.ellia`
  once the talk's over (it starts you in the clearing, the two of you),
  `story.dark` once the light's gone (it starts you there).
- Music: the forest's own (`forestMusic`) from when you start running. It
  goes when you hear the noise, there's none while the spies are there (only
  a low note under it all), and it's back once the sisters have got each
  other. Koa's name stops it again, until you're on your way - and what
  comes back then isn't quite the same song (`alteredMusic`).
- Lines: all of them in `Voicelines/Greenever Forest/`: yours are `Boy`'s
  `(9)` to `(24)`, theirs are in `Elysia`, `Ellia` and `Spies`. The girl's
  aren't recorded yet, so hers are words only, at the same pace. They're in
  `js/data/princess-scene.js`, with who does what while they're said and when
  each bit of a line is said in its file: the words come up as you hear them,
  and nobody's mouth moves while they're only drawing breath.

### The dark

With ellia along the forest's song comes back, only something's happened to
it, and it's that one from here on. To look at, nothing's changed. What lives
out here is what lived in the first forest (you've met). And there's somebody
else.

- **Spies.** The two who ran had friends, and it's ellia they want. They come
  out of anywhere, any time: where they are is laid out along the way, but
  how far on you are when one goes off, and how he does it, is different every
  time you come through. Leaves come down on you, and then so does he. A bush
  goes, and there's somebody jumping out of it. A pair of eyes in between the
  trees, and then the rest of him steps out. Feet in the leaves, behind you.
  Something small lands next to you, and it's all smoke. Stand about too long
  and they'll come to you.
  - a red scarf: a knife, and never still. In, and round about just out of
    your reach, or clean over your head to do it from the other side; then
    down behind the blade, and right through where you were standing. He
    ducks under the odd arrow.
  - a green scarf: a lot of knives. Keeps well off and throws them, one, or
    three at once in a fan (jump it, block it, or be somewhere else). Get in
    close and he's gone over backwards in a puff of smoke.

  Only one of them comes at you at a time: the rest wait for him to finish.
  When they've had it they go up in smoke.
- **Ellia can't look.** As soon as there's anything after you she's off to
  wherever there's least of it, one side of you or the other and never out of
  sight, and there she stands with both hands over her eyes. (Now and then
  there's a gap in the fingers. She wishes she hadn't.) If it comes her way
  she's off somewhere else, her hands still up. Nobody touches her. When it's
  gone quiet: a cheer.
- **The light goes.** There's some black in the mist after a while, and the
  sunbeams aren't what they were. Then every bird in the place goes the other
  way, and the dark comes over the whole forest at once, from up ahead: no
  sun, no sky. "what's going on?" says ellia. "what the... why is the
  sky...?" says you. From there on it's fog, and it's black: in among the
  trees, up behind you, over your feet, down through the leaves. The further
  you go the more of it there is, till all that's left of the forest is the
  bit round the two of you, and that's getting smaller. If something out
  there's after you, its eyes are the first you see of it. It's three or four
  minutes to the end of it, with the fights.
- **The black soul**, in all that, much as the other two go. The last of the
  fog shuts over everything, the two of you too. Then, on the right, two red
  eyes in it ("huh?"). It tears open, and there it is ("what the-"). Its
  hand comes up at you with red light gathering in it, as the desert's did -
  but there's two of you to get out of the way this time. You turn round, get
  both arms round ellia, the both of you screaming, and dive under it with
  her: an impact frame, slow motion, the beam burning a way clean through the
  fog and a hole in the ground behind you, over you go, and up on one knee
  with her still held tight. "what the hell is that?!" And, to her: "it's all
  right! stay behind me!" Round behind you she goes.
- **Its weakness**, out here, is light. After the close look at it ("wait a
  second.", "it seems like a boss type of enemy..."), there's a thought of
  its own: close on you, an arrow aimed straight up ("if i shoot at the sky
  while it's down..."), and close on it, with daylight coming down on it
  through all that ("...i could probably bring light to see better": only
  what you're thinking of, timed off the recording by `at` in
  `js/data/forest-scene.js`). And then, as ever, "if i hit it enough, it'll
  probably drop."
- **The roar.** It draws itself up ("but if not...") and roars, and it blows
  the fog off half the forest, and the leaves with it. You're dug in between
  it and ellia, an arm round her, taking all of it; she's down behind you
  with her hands over her ears, bawling, and the tears going past with
  everything else. (No close shot for it: it's the size of the thing you're
  meant to be looking at. The two of you show through the red, though, so
  you can see what's become of you.) "then i'm freaking screwed!" The
  fight's to come: for now it's gary's, as from the others.
- Hold [esc] to skip the light going, or the black soul (straight to
  gary's). Die out there and you come round where you fell, and whoever you
  hadn't killed is somewhere else by then. The recall works, fog and all.
- The new lines: `Boy(Greenever Forest25)` (the sky) and `(26)` ("stay
  behind me!"), `Ellia(7)` and `Ellia(scream)`, and `boy(greenever forest
  weakness)` in `Voicelines/Black Soul/Boy`. The rest of what you say to it
  is what you said to the desert's. There's no girl's of the new ones yet:
  hers are words only.

Code: `js/game/states/backwoods-state.js` (what happens when: the gate, the
run, the noise, being on your way, the light going), and
`js/game/states/woods-state.js` under it (what's the same about both ends of
the forest: what turns up, webs, old arrows), `js/game/play/backwoods.js`
(the place: the wall and the gate from outside, the clearing, how far it is to
everything),
`js/game/films/commotion-film.js` (the cutscene), `js/game/play/ambush.js`
(the talk, and everything that happens in it), `js/game/play/companion.js`
(ellia, once she's with you), `js/game/play/spy-foes.js` (the rest of the
spies, and where they come out of), `js/game/play/dark-forest.js` and
`js/art/gloom-art.js` (the light going, and the fog),
`js/game/play/forest-soul.js` (the black soul in it) and
`js/game/play/soul-scene.js` (what it does the same way everywhere: the
frostlands' is built on it too), `js/data/princess-scene.js` (what's said, by
whom) and `BACK` in `js/data/forest-scene.js` (the same, in the dark),
`js/art/elves/princesses.js` (the two of them: looks, animations),
`js/art/elves/princess-portraits.js` (their portraits),
`js/art/elves/princess-film.js` (the two of them close up, for the cutscene),
`js/art/spies.js`, `spy-portraits.js` and `spy-film.js` (the same three
things for the spies), `js/art/elves/face-kit.js` (what all four portraits
are made of). Your side of it - out from behind the tree, the arrow held on
the string, all the shouting, and everything you do with ellia in your arms
or behind you - is in `js/art/hero-anims.js`; the noise in the trees, the low
note, the knife, the arrows going in and the shove, the spies, and the fog in
`js/systems/audio.js`.

## The arcane dimension

The mage's: a purple sky, islands floating in it, crystals everywhere, and
magic in the air. Far too much of it. The same trip up through the red and
the same three seconds of black, then the column of light comes down out of
the purple onto bare rock (the top of one of the islands) and drops you in a
crater of your own making. You try to get up ("damn." / "ow."), get up, pick
up your staff and look round ("where am i?" / "where am i now?").

- At first you only walk on (54 px a second: no running, jumping or fighting).
  Behind you the island just stops, and past that there's sky, all the way
  down.
- A few steps on, your hands are fizzing. It's radiation ("this is radiation?
  from where?" / "is this... radiation?"): mana, in the air. The **mana
  radiation meter** comes up under your xp and climbs as you walk on, from 18%
  to 66%. It stings (a point of health now and then), but it won't take you
  under half your health.
- Further on it's too much ("i can't walk any further without a barrier" /
  "walking any further than this is gonna melt me"), so you put up a
  **barrier**: the staff over your head, the air's mana drawn into it, and
  then a bubble of it round you. The meter drops to 0. He puts it up and then
  hopes it lasts; she wonders out loud whether it will, and puts it up as she
  finishes saying so. Then the music starts ("Arcane Dimension", looping), the
  place's name comes up ("arcane dimension: a strange realm of floating
  islands and crystals. the air itself is full of mana. too much of it.") and
  you can run, jump and fight again. Nothing slows you down here.
- **The barrier stays up the whole time.** It's for the radiation, not for
  fighting: anything that hits you still hurts as much as ever. But every hit
  cracks it, and the meter goes up (6, plus 0.7 for each point of damage; a
  third of that if you blocked it; up to twice as much the further in you are).
  The cracks show on the bubble, and it shakes.
  - Over 40% it **leaks**: a little of your health at a time (more the higher
    it is), and your health won't come back on its own.
  - At 100% it **breaks**: glass everywhere, purple closing in round the
    edges of the screen, and the radiation gets you properly (5% of your
    health every half a second). You won't last long like that.
  - Stay out of a fight for 3 seconds and it knits itself back together,
    using up mana as it goes.
  - Or hold [E] to make it again from scratch: 40 mana, standing still, the
    staff planted, for a second and a bit. A hit spoils it. You can do this
    once it's 25% gone, or broken.
  - Die, and you come round where you fell with the barrier made again,
    and whatever it was has gone.
- **It doesn't end** (yet). Clouds a long way down, crystals the size of
  mountains standing up out of them, a ringed planet, rune circles the size of
  towns turning in the sky, and ribbons of mana. On the rock there are
  crystals, standing stones, broken arches, glowing mushrooms and pebbles that
  float. Mana motes drift up out of the ground, more of them the further in you
  are. The place hums (louder the further in), and now and then the crystals
  sing.
- **Things live out there**, at fixed places along the way. You meet one of
  each to start with, then a shuffled mix (three mites, three grimoires, two
  shardbacks, two watchers and two hats in every twelve). Most of them are
  after your barrier one way or another:
  - mana mites (14 experience): gold ticks with a crystal on their back,
    usually in twos. One jumps onto your barrier and eats it: the meter climbs
    fast while it's there, and its crystal fills up. Hit it off, or blink out
    from under it. Making the barrier again throws them off. With the barrier
    broken, they bite you instead.
  - grimoires (50): spellbooks that fly, with teeth. They keep out of reach and
    read at you: three runes at a time, slow, following you a little. Now and
    then one comes down for a bite ("!"). Block that and it's dazed and low
    down, which is your chance. Otherwise you'll have to jump.
  - shardbacks (70): all claws and snout, with crystal plates on their backs.
    Up close they swipe. Further off they curl up and roll at you, and
    nothing hurts them curled up. Jump it, blink through it, or block it (it
    bounces off you). After a roll it's dizzy for a moment.
  - watchers (60): an eye, floating, with crystals going round it. It looks at
    you, a thin pink line that follows you, then stops following ("!") and fires
    down the line. Move. Hit it while it's lining up and the shot's spoilt.
    After firing it has to shut its eye and sinks, low enough for your beam.
  - hats (55): a magician's top hat on the ground, until you get close and
    something under the brim looks at you. It hops about and lands on your head.
    Every so often it turns itself over and pulls something out: a rabbit (it
    kicks; it's worth nothing; they all go in a puff of smoke when the hat
    does), or a dove, or a bunch of flowers. Ta-da.
- **The rattle.** A long way in (`RATTLE_AT` in `js/game/play/arcane.js`), the
  barrier starts to rattle ("shoot, the barrier's starting to rattle. i better
  hurry this up." / "oh no no no, that's not good. i better hurry!"). From then
  on it shakes now and then, wears through on its own (slowly, faster the
  further in), and never quite mends all the way.
- **To come:** six minutes from the rattle to get to where you need to be,
  or the barrier goes for good. There's nowhere to be yet (it doesn't end), so
  there's no clock.
- Hold [esc] to skip the cutscene parts. Continuing a save starts where the
  story is: where you landed (walking on, before the barrier), past where the
  barrier went up, or where the rattle was. The barrier is always good as new
  when you come back. (A mage saved out in the desert, from before the
  dimension, starts again here from the trip through the red.)
- Your lines are in `Voicelines/Arcane Dimension/Boy` and `.../Girl`
  (`(Arcane Dimension1)`-`(4)`), in `js/data/arcane-scene.js`. Coming down on
  the rock you say the desert's landing lines.

Code: `js/game/states/arcane-state.js` (the landing, the radiation, the
barrier and the meter, what turns up where, the rattle), `js/game/play/arcane.js`
(the place: the sky, the islands, the ground, what's on it), `js/game/play/arcane-foes.js`
(the creatures), `js/art/arcane-art.js` and `js/art/arcane-foes.js` (their art),
the meter on the HUD (`renderHudExtra` in `js/game/play/hud.js`), and the
fizzing hands, putting the barrier up and making it again in
`js/art/hero-anims.js`.

## Dying

Your health runs out, anywhere, and it goes like this (`NT.Death`,
`js/game/play/death.js`; every place you can fight in has one):

- **The blow.** Everything stops dead for an eighth of a second: impact
  frames, white on black and then black on white, you and whatever did it cut
  out as flat shapes in a burst of lines. (Not with the visual effects
  setting off.)
- **The fall.** Slow at first, the picture closing in on you to twice its
  size. What hit you decides how you go: from the front, off your feet and
  onto your back; from behind, onto your face; a bounce, a slide, and that's
  you. The mana radiation has nothing to throw you with, so your knees go and
  over you go. In the water (or thrown into it) you go limp and drift up
  through your own bubbles. Your weapon flies out of your hand and lands
  wherever it lands - and in sand, snow or grass a sword sticks in, point
  first. The song winds down like a record with its plug pulled out, and the
  wind drops.
- **The grey.** As you hit the ground the colour drains out of everything,
  from the edges in, till all that's left of it is what's lying round you.
- **The menu** (`js/ui/screens/death-screen.js`). "you" and "died" land one
  after the other, hard enough to crack, and the last letter doesn't quite
  hold. Under you, what got you, and a word on the subject
  (`js/data/death-lines.js`: every creature has a few of its own, and every
  place). Your ghost comes up out of you with a halo on and has a look at
  what it's come up out of. **try again**, and it's fists up, and back down
  into you it goes; **quit to menu**, and it waves you off. (It lets you know
  what it thinks of the choice you're on, too.)
- **Coming back.** Trying again whites out and you wake up with a gulp of
  air, all your health back, wherever that place puts you (each says so in
  its own section). Dying costs you nothing: what you've killed stays dead
  and what you've got you've still got. (Ellia, if she's with you, spends it
  down on the ground with her head in her hands. She's very glad to see you
  up.)

Once you've hit the ground, attack, jump, use, enter or a click hurries all
of it along: about a second and a half till you can try again, instead of
three and a half. There's no pausing, no bag and no recall while it's on. A
recall that's already charging gets you out alive, on your last bit of health.

What a hit's from comes with it (`by`, on whatever's handed to
`NT.Player.takeHit`, `hurt` or `knockOut`: the creature, or a word like
'water'), and a creature's `kind` is what its lines go by. A place says what
it wants to with `onDeath()` (there and then: the ring's crowd cheers),
`comeRound()` (where you wake up, and what's still about) and `deathPlace`
(whose lines). The impact frames are `js/gfx/impact.js`; the letters, the
loose weapon, the ghost and its halo are `js/art/death-art.js`.

## No farming

Every enemy you kill stays dead, everywhere, for good: the facility's
guards and robots, everything out in the desert, the crabs in the water
holes, everything on top of the wall, everything in the frostlands (and the
goblins in its cave), everything in the forest (both ends of it, and the
spies) and everything in the arcane dimension. Dying, the recall, leaving and
coming back, closing the game and continuing the save: none of it brings back
anything you've killed, so there's no grinding the same enemies for
experience. (What you only ran past, or what got you, is still about.)
The save keeps a short id for each kill (`killed` in the progress: where the
enemy was placed, e.g. `fsecurity.0`, `d12.0`, `c3.1`, `w2.0`, `i4.0`,
`g4.0`, `b3.0`, `s2.1`, `a4.0`, `k1.2`). The desert's, the frostlands', the
forest's and the dimension's creatures come from fixed spots along the way for
this (`NT.BiomeState.Spots`: each place has its own), and so do the spies
behind the kingdom, wherever it is they jump out at you from
(`NT.SpyFoes.Lurkers`). The dimension doesn't end yet, so there's always more
further on; the forest's stop a way short of its gate, and in the elven kingdom
over it there's nothing to kill (being caught is all there is).
(The frostlands' run out a way short of the cave; the cave's goblins come in three fixed lots, `CaveState.LOTS`.) (A
hat's rabbits aren't kept track of: they're worth nothing, and they go when the hat does. Nor are the cave ring's
goblins: they're worth nothing either, and dying in the ring brings the wave back.)

## Voice lines

Every voice file is in `Voicelines/`: a folder for each place, and in it a
folder for each voice. The file names are what the code asks for (paths in
`NT.Config.assets.voices`, `js/core/config.js`), so a new line goes in the
folder for where it's said, and its path goes in the config.

| folder | what's in it |
| --- | --- |
| `Neutral/` Boy, Girl | reactions used in more than one place: the "huh?" (`Boy(9)` / `Girl(13)`) and the screams |
| `Koa's Room/` Boy, Girl, Koa | the talk with koa: `Boy(1)`-`(13)`, `Girl(1)`-`(16)` and `Girl(extra)`; his `Koa(n)`, and `Koa(n)[girlv]` for hers |
| `Marifad Desert/` Boy, Girl, Draxal | out in the desert, in the barn and up on the great desert wall |
| `Black Soul/` Boy, Girl | what you say when the black soul turns up (and out in the frostlands, `(glacial frostlands weakness)`: the snowballs; and in the forest, `(greenever forest weakness)`: the light, no girl's yet) |
| `Glacial Frostlands/` Boy, Girl, Vuka | in the frostlands: `Boy(Glacial Frostlands1)`-`(3)` and `(5)`-`(7)` (no `(4)`) out in the snow, `(8)`-`(11)`, `(confusion about cave)`, `(grunt, breaks lock and jaildoor)` and `(woah)` in the cave / `Girl(...)`; the talk in the cell: `Boy(Glacial Frostlands12)`-`(26)` (no girl's yet) and `Vuka(1)`-`(21)`, and talking to her again after: `Vuka(if we try to talk to her again)`; on the way on, pushing through the storm: `(struggling to get through snowstorm)` (hers is missing its closing bracket) |
| `Greenever Forest/` Boy, Girl, Elysia, Ellia, Spies | out in the forest: `Boy(Greenever Forest1)`-`(4)` / `Girl(...)`; at the gate `(5)` (`boy(Greenever Forest 5)`) and `(6)`, and in the kingdom `(7)` and `(8)` (the boy's only, so far); round the back of the kingdom: `Boy(Greenever Forest9)`-`(24)`, and once the light's gone `(25)` and `(26)` (`(21)` has a space in it; no girl's yet), `Elysia(1)`-`(16)`, `Ellia(1)`-`(7)` and `Ellia(scream)`, and the spies' `Spy(1)[1]`-`[3]` and `Spy(2)[1]`-`[6]`, with what each of them says to an arrow in `[scream]` |
| `Elven Kingdom/` Boy, Elf Guards, Elf Civilians | over the gate: your `Boy(noticing the 2 guards)`, `boy(if caught by the elf civillians)`, `Boy(if caught by the civillians then trampled on by guards)`, `boy(reaction to locking the door between the hall and the training grounds)`, `Boy(examining the training ground)` and `(...grounds2)`, `boy(reaction after elf guard 3 breaks in)` (no girl's yet); the guards' `Elf Guard(1)`, `(2)` and their `(1[if caught])` / `(2[if caught])`, `elf guard(if u get caught by civillians)[1]` (an mp4 at first: the mp3 beside it is what plays) and `[2]`, and the big one's `Elf guard(3[...])`; the townsfolk's `Random elf cilvillian(if u get caught1)`, `(...2)` and `Random elf civillian(if u get caught3)` |
| `Arcane Dimension/` Boy, Girl | in the arcane dimension: `Boy(Arcane Dimension1)`-`(4)` / `Girl(...)` |

**Subtitles for new lines.** `npm run transcribe -- "Voicelines/Glacial
Frostlands"` (or `node tools/transcribe.js <mp3 or folder>`) prints each
file's length in seconds (a line's `dur`) and what's said in it, in
lowercase, ready to go into a line's `text`. It's Whisper
(`onnx-community/whisper-small.en`, run by transformers.js on the CPU). Check
the names by ear: it doesn't know koa from cola. Stutters too: one can set
it repeating itself ("w-w-w-w-..."), and when that happens it tries the
line again, holding back from repeats, and says so. The first run sets itself up:
it installs what it needs and downloads the model (about 500 MB) into
`%LOCALAPPDATA%\niche-tactics-whisper`, outside the project, so OneDrive
doesn't sync any of it. `--json` prints JSON; `--model <id>` tries another
Whisper model.

## Cutscenes

The big ones play like a film (`js/game/states/film-state.js`): black bars,
shots cut together, the camera drifting and pushing in over them, their own
sounds, then on to wherever the story goes next. Hold [esc] a second to skip
one. So far there's the cell's (`js/game/films/cell-film.js`), the barn's
(`js/game/films/barn-film.js`), the one over the top of the elven kingdom's
gate (`js/game/films/gate-film.js`) and the commotion round the back of it
(`js/game/films/commotion-film.js`); the black soul's is older, and still
plays inside the roof's own state (`js/game/states/roof-state.js`), and out in
the frostlands inside theirs (`js/game/play/frost-soul.js`).

- **All painted in code**, bigger and finer than the game's sprites: places
  painted as if lit, then each frame's light multiplied over them (torch glows,
  light through bars, shadows laid along the floor), and characters built out
  of shapes that know which way they face (`js/gfx/relief.js`), so they can be
  lit by whatever's in the shot: a rim of torchlight behind you, a fire to one
  side. The barn's inside is worked out ray by ray from wherever the camera
  is - its walls, roof, beams, bales and drums, and the light too: the
  storm's through the doorway (dust in it), the beams down through the rust
  holes, the lamps' once they're on. The castle over the gate
  (`js/art/castle-view.js`) is one set of numbers drawn at two sizes: small
  enough to see all of, and three times that to go up it close to. The ground
  you run over in the woods behind it is a patch of grass seen from above,
  laid down flat a row at a time from wherever you've got to, and everything
  you run past gets smaller as it goes.
- **You** (`js/art/hero-film.js`): from the front or the back, any size, or
  from up above; walking, running flat out, looking round, startled,
  breathing, hauling yourself over a rail, flat up against a tree; in the
  dark or out in the sun; as you are on your save. Your face is acted: the
  eyes (serious, wide, shocked), brows that move, a drop of sweat, shock
  lines, going pale - painted over you after you're lit, so a new look on
  your face costs next to nothing. **Vuka** (`js/art/samurai-art.js`): all of
  her, chains and all, or close on her face, eyes opening (a little, or right
  up to wide: the cell's only has them open a little), brows moving.
  **Draxal** (`js/art/draxal-film.js`): sat against the wall, built, legs
  out, hurt, slumped over or not, his head hanging or lolled; or close on his
  face, one eye shut, opening, looking, going wide, his brows going, his
  mouth parted or not. **Elysia and ellia**
  (`js/art/elves/princess-film.js`): the pair of them, all of them or close:
  elysia's arm out, her head going from one side to the other and her eyes
  going first, her teeth gritted, her hair in the wind; ellia behind the arm,
  looking, gasping, ducking. **The spies** (`js/art/spy-film.js`): from
  behind, closing in, or just their eyes. No shine in anybody's eyes: they're
  plain.
- **Said out loud**: `film.say(line)` plays a voice line and puts its words
  in the black bar along the bottom (no dialogue box in a film).
- **No hitches.** Every frame a film needs is painted before it's wanted,
  under the black at the start, a slice a frame (a second or two: the cell's
  has your steps going on in the dark meanwhile).
- The camera works between pixels, so a slow push-in glides instead of
  stepping a pixel at a time.

## Running it

- **Easiest:** double-click `index.html`. Everything works from `file://`
  (classic scripts, no ES modules, no build step).
- **Or** serve the folder with any static server, e.g. `npx serve .` or
  `python -m http.server`, then open the printed URL.

Browsers block audio until the first click or key press. The music ticker in
the bottom-left says "click anywhere for sound" until then.

## On the web (Vercel)

The game is a plain web page, so Vercel serves the folder as it is: nothing
to install, nothing to build (`vercel.json` says so). `.vercelignore` keeps
the README and the desktop bits off the site. Vercel cares about capital
letters in file names and Windows doesn't, so a path in the code has to match
its file exactly. Saves live in each player's own browser.

## Desktop app (Electron)

- `npm install` once, then `npm start` opens the game in its own window
  (music starts immediately; F11 or Alt+Enter toggles fullscreen).
- `npm run dist` builds a single portable `release/niche tactics 0.1.0.exe`
  you can copy anywhere, e.g. your desktop. `npm run dist:installer` builds
  an installer that adds a desktop shortcut instead.
- The desktop wrapper is just `electron/main.js` + `electron/launch.js`; the
  game code is identical to the browser version.

## NW.js

Drag the project folder onto `nw.exe`. `package.json` keeps
`"main": "index.html"` plus a `"window"` block for NW.js (Electron gets its
entry point from `electron/launch.js` and `build.extraMetadata` instead).
NW.js's `<audio>` element never starts loading, so under NW.js the music and
sound files play through Web Audio automatically (see `js/systems/audio.js`).

If `npm start` ever fails with "Cannot find native binding" after a fresh
`npm install`, install the Microsoft Visual C++ Redistributable (x64).
Electron's first-run downloader needs it; the game itself does not.

Dev helpers (URL parameters):

- `?bg=bar` / `?bg=desert` / `?bg=field` / `?bg=village` forces a background.

Screenshots: `npx electron tools/shots.js <driver.js> [out folder]` plays the
game in a hidden window, anywhere in the story, and saves pictures of it (how
to write a driver is at the top of the file).

## Controls

Menu:

- Mouse: hover/click everything. Many background characters are clickable.
- Keyboard: arrows or WASD to move focus, Enter/Space to select, Esc to go
  back. In settings, Q/E switch tabs.
- There's a word you can type, too (see "The record room").

Game (defaults; rebind them in settings > controls, mouse buttons included):

| action | keys |
| --- | --- |
| move | A / D, arrow keys |
| down (aerial kick) | S / down arrow |
| jump | Space / W |
| attack (M1) | J / left click |
| mage beam | K |
| block | F / right click |
| dash | Left Shift / L |
| moves 1 / 2 / 3 | 1 / 2 / 3, or Q / R / C |
| use / pick up | E |
| inventory | I / Tab |
| skill tree | T / O |
| pause | Esc / P |
| hurry it up (dying) | attack, jump, use, enter, a click |
| admin panel | F9 (not rebindable) |

On the forest's gate the climb wants W, Space, A and D themselves (or the
arrows), whatever they're bound to. In the elven kingdom, hold down to duck
behind something, and use at a door to go in and out of a house.

## Project structure

```
index.html            page shell + script load order
css/style.css         full-window canvas, pixelated scaling
assets/ui/logo.png    the title logo (transparent version of the supplied art)
assets/classes/       class cards + "choose your class" title (from the supplied art)
*.mp3, *.ogg          music and the two sound files (paths are in js/core/config.js)
Voicelines/           the voice lines: a folder per place, a folder per voice in it
                      (see "Voice lines")
tools/transcribe.js   Whisper: what's said in a voice line, for its subtitles (not in the game)
tools/shots.js        screenshots of the game, from anywhere in it (not in the game)
tools/song-levels.js  listens to the songs, for the record room to move to (not in the game)
js/
  core/      namespace, config, utils (math/easing/rng), events, storage,
             game loop (fixed 60 Hz; an error in a frame shows an "oops"
             message with what broke, and the game goes on), state machine,
             coroutines, tweens
  gfx/       color ramps, PixelBuffer (procedural pixel art), sprites,
             bitmap fonts, renderer (scaling/letterboxing), camera,
             particles, pixel lighting, dither transitions, shockwaves,
             relief (figures lit by their shape, for the cutscenes), impact
             frames
  data/      the classes, items, skill trees, what's said in each scene, how
             loud each song is as it goes, and what it says when you die
  systems/   settings (schema + persistence), keybinds, input, audio,
             name filter, hero sheet (stats/xp/skills/gear), save slots
  art/       palettes, side-view character generator, props + critters,
             weapons, the player's animations + rig, the facility, the
             guards' animations, the robots / door / shutters, the
             cutscenes' figures (you up close, vuka in the cell, draxal hurt), the
             cell from the side, vuka herself (sprite + portrait), the forest's
             gate, the elven kingdom (its town and the green behind it, the
             castle's hall and its training grounds, the whole castle from the
             top of the gate), you from behind (climbing, going in at doors),
             the two spies (+ their portraits, and them up close), the record
             room, and a sleeve for every song in it, what dying's drawn with
             (the letters, your ghost, your weapon out of your hand), the
             black fog
    elves/   the elven kingdom's guards (+ their portraits) and townsfolk,
             the handcuffs, and two of its princesses (+ their portraits, and
             them up close)
  world/     actors + speech bubbles, background scene base class,
             background registry, the four scenes, the underground,
             the foreman (the guy under the menu), the record room (under
             the menu too)
  ui/        theme, widgets, cursor, toasts, logo, class cards, humor, screens
  game/      menu, the record room, slots, class select, play and koa
             states, then where you land (biome: what they share; desert,
             frost and its cave and the cell in it, forest, the elven kingdom
             over its gate and the backwoods round the back of that - woods:
             what those have in common with the forest - and arcane),
             the film state (cutscenes), Game (wires every system)
    films/   the cutscenes, a file each (the cell's, the barn's, the gate's,
             the commotion's), and what they paint with
    play/    player, dying, class kits, moves, status effects, turrets, VFX, dummy,
             enemies (guards, robots), projectiles, physics, facility,
             the breakout (door, sections, checkpoints), the desert, the
             frostlands (its cave, and the black soul out in the white), the
             forest (and its gate), the elven kingdom (the place, its castle,
             and everyone in it), the backwoods (the place, the ambush there,
             ellia, who comes with you, the spies who'd rather she didn't,
             the black fog, and the black soul in that), what the black
             soul's scenes have in common, the arcane dimension, HUD
  main.js    entry point
```

## Extending

**Add a background.** Create `js/world/scenes/<name>.js` with a class that
extends `NT.BackgroundScene` (implement `build`, `setup`, `renderBack`,
optionally `tick` and `renderFront`), call
`NT.Backgrounds.register('<name>', YourScene)`, and add a `<script>` tag in
`index.html`. Random selection picks it up automatically.

**Add a setting.** Add one line to `SCHEMA` in `js/systems/settings.js`
(type, default, range/options), then add a row in
`js/ui/screens/settings-screen.js`. Saving/loading/validation is automatic.

**Use keybinds in gameplay.** Actions live in `js/systems/keybinds.js`.
Read them with `game.input.isDown('jump')`, `game.input.wasPressed('attack')`,
etc. Mouse buttons are the codes `Mouse0` / `Mouse1` / `Mouse2`. Rebinding,
conflicts and persistence are already handled.

**Add a game state.** Write a class with `enter/exit/update/renderWorld/
renderUI` plus input handlers (see `js/game/states/`), register it in
`Game.boot()` with `this.states.add('world', new WorldState(this))`.

**Add a landing place.** Copy the shape of `js/game/states/frost-state.js`: a
state that extends `NT.BiomeState` and sets `this.scene` (its lines, name and
description), `this.sounds` and `this.level`. What to press goes in `this.tip`
(never `this.hint`: that's the play state's function for little messages, and
your moves call it). Register it in `Game.boot()`, point the class at it in
`BIOMES` (`js/systems/hero-sheet.js`), and add its story flags there (the first
one has the place's name, and is set on landing: the recall goes by it).

**Add a cutscene.** Make `js/game/films/<name>.js`: `NT.Films.<name> =
{ create(film) { return { *play() {...}, exit() {...} }; } }` - its shots
(layers painted every frame, or images) and its timeline (`play`, a coroutine:
`film.cut(shot)`, tween `film.cam`, `film.shake`, `film.flashOf`, `film.fadeTo`,
`film.sound`, `film.say` for a voice line and its words along the bottom).
Preload the voices it'll use (`g.audio.voice.preload([...])`) and hand what
it'll need painted to `film.prepare([...])` first. How shots and layers work
is at the top of `js/game/states/film-state.js`, and `cell-film.js` has one
of everything. Add its `<script>` after
`film-state.js` in `index.html`, and start it with
`game.states.change('film', { film: '<name>', slot, next: { state, params } })`.

**Credits.** Edit the `CREDITS` array in `js/ui/screens/credits-screen.js`.

**Music.** The menu playlist is `NT.Config.assets.music` in
`js/core/config.js`; the track marked `opener` ("main theme") plays first
each time the game starts, then the songs shuffle. `classMusic` loops on the
class select, `desertMusic` out in the marifad desert, `frostMusic` in the
glacial frostlands, `goblinMusic` ("Goblin Wave") in the cave goblins' ring,
`forestMusic` in the greenever forest (and again round the back of the elven
kingdom, and `alteredMusic` there from when ellia's with you), `sneakMusic`
sneaking into the elven kingdom and `kingdomMusic` in
it from the castle district on (and as you first see it, over the gate),
`arcaneMusic` in the arcane dimension, and `sounds` lists the sound files
("bwap", "bwapmultiple"); every other sound effect is synthesized. To move
the files into `assets/`, only those paths change.

A new song only has to be in there, with an `id`, a `title` and a `src`, to be
on the wall of the record room too (which holds 16). Run
`node tools/song-levels.js` (it needs ffmpeg) and the room keeps its beat;
until then it only sways. Its sleeve's plain stripes until it gets one of its
own, by its id, in `SLEEVES` in `js/art/record-art.js`.

## What persists

Volumes, graphics options and keybinds (`localStorage`, key
`nicheTactics.settings`), and the save slots (`nicheTactics.saves`: name,
body, hair color, class, and once you've played: level, xp, learned skills,
equipped gear, bag, arrows, which pickups you found, which enemies you've
killed, and how far the story has got). The last background
and song are remembered in
`sessionStorage` (cleared when the tab closes) purely to avoid showing the
same one twice in a row.
