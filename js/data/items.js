/*
 * Items. Three equipment slots: weapon, headwear, outfit; and tools, which aren't worn
 * but used from the bag (`use` says what they do).
 *
 *   slot      'weapon' | 'headwear' | 'outfit' | 'tool'
 *   classId   weapons belong to one class (everyone else just looks at them)
 *   icon      inventory icon (NT.Weapons.icon)
 *   visual    how it's drawn in hand (NT.Weapons.VISUALS), or `wraps` colors
 *   look      appearance overrides when worn (headwear / outfits)
 *   stats     bonus strength / speed / stamina / intellect
 */
(function (NT) {
  'use strict';

  const DEFS = [
    {
      id: 'rustyWraps', name: 'rusty wraps', slot: 'weapon', classId: 'fighter', icon: 'wraps',
      wraps: ['#6e3b22', '#a8643a', '#cf9466'], stats: { strength: 1 },
      text: 'they were white once. so were you.',
    },
    {
      id: 'woodenSword', name: 'wooden sword', slot: 'weapon', classId: 'sword-holder', icon: 'sword',
      visual: 'woodSword', stats: { speed: 1 },
      text: 'technically a sword. legally a stick.',
    },
    {
      id: 'woodenBow', name: 'wooden bow', slot: 'weapon', classId: 'archer', icon: 'bow',
      visual: 'woodBow', ammo: 20, stats: { stamina: 1 },
      text: 'comes with 20 arrows. they come back if you go and get them.',
    },
    {
      id: 'woodenStaff', name: 'wooden staff', slot: 'weapon', classId: 'mage', icon: 'staff',
      visual: 'woodStaff', stats: { intellect: 1 },
      text: 'the crystal hums. it might be magic. it might be a battery.',
    },
    {
      id: 'hardHat', name: 'hard hat', slot: 'headwear', icon: 'hardhat',
      look: { hat: 'hardhat', hatColor: '#e8b830', hatBand: '#9c6a1e' }, stats: { stamina: 2 },
      text: 'says "gary" on the inside. gary isn\'t here.',
    },
    {
      id: 'jumpsuit', name: 'subject jumpsuit', slot: 'outfit', icon: 'jumpsuit',
      look: { top: '#d8641e', top2: '#f2ede2', bottom: '#d8641e', shoes: '#5a3a2a', topStyle: 'jumpsuit' }, stats: { speed: 1, stamina: 1 },
      text: 'bright orange. like a test subject. like you.',
    },
    // (in a chest in the frost goblins' camp, in the frostlands' cave.) coldProof: snow and ice don't hurt you
    // (js/game/play/player.js), and out in the snowstorm you walk as you would anywhere (js/game/states/frost-state.js)
    {
      id: 'winterCoat', name: 'winter coat', slot: 'outfit', icon: 'winterCoat', coldProof: true,
      // (its shell and fur: the same colours as NT.Characters.COAT, which draws the body of it; the sleeves are the top's)
      look: { winterCoat: true, top: '#c8942e', top2: '#c8942e', hat: 'coatHood', hatColor: '#c8942e', hatBand: '#f2ead8' }, stats: { stamina: 2 },
      text: 'thick, fur-lined, hood and all. snow and ice don\'t get through it, and neither does the wind. the goblins had it locked in a chest. they never wore it.',
    },
    // not worn: used, from the bag
    {
      id: 'facilityRecall', name: 'facility recall', slot: 'tool', icon: 'recall', use: 'recall', keep: true,
      text: 'a gift from koa. press the big red button and it takes you back to the facility, whenever you want. press it again there to go back out.',
    },
    {
      id: 'climbingClaws', name: 'wall-climbing claws', slot: 'tool', icon: 'climbingClaws', use: 'claws', keep: true,
      text: 'dug out of the sand by the barn. whatever ambushed draxal must have dropped them. they bite into anything: even that wall.',
    },
    {
      id: 'strangeKey', name: 'strange key', slot: 'tool', icon: 'strangeKey', use: 'key', keep: true,
      text: 'it was glowing in the sand at the foot of the big wall. it might open that barn.',
    },
  ];

  const BY_ID = new Map(DEFS.map((d) => [d.id, d]));
  const STARTING_WEAPON = { fighter: 'rustyWraps', 'sword-holder': 'woodenSword', archer: 'woodenBow', mage: 'woodenStaff' };

  NT.Items = {
    list: DEFS,
    get: (id) => BY_ID.get(id) || null,
    startingWeapon: (classId) => STARTING_WEAPON[classId] || null,
    SLOTS: ['weapon', 'headwear', 'outfit'],
    BAG_SIZE: 12,
  };
})(window.NT);
