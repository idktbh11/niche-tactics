/*
 * Skill trees, one per class: 16 skills on a lattice of 7 columns. Talent
 * points come from levelling up (one per level); deeper skills cost more
 * points per level (COST, by column). Three skills in every tree are moves:
 * abilities you use with the move 1 / 2 / 3 keys (js/game/play/abilities.js),
 * filling those slots in the order they're listed.
 *
 * Node: { id, name, icon, max, col, row, text, cost?, mods?, flag?, move? }
 *   col / row   position in the tree (col 0 = the root, on the left)
 *   cost        talent points per level (default COST[col])
 *   mods        per-level bonuses, summed by NT.Hero (see stats())
 *   flag        a mechanic the combat code switches on (js/game/play/kits.js)
 *   move        an ability id (js/game/play/abilities.js)
 * Links run between neighbouring columns, one row apart; a skill unlocks
 * once a skill linked to it from the left has a level.
 */
(function (NT) {
  'use strict';

  const COST = [1, 1, 1, 2, 2, 3, 3];

  const TREES = {
    fighter: {
      title: 'the way of the fist',
      nodes: [
        { id: 'f1', name: 'iron knuckles', icon: 'fist', max: 3, col: 0, row: 0, mods: { dmg: 0.1 }, text: 'punches and kicks hit 10% harder per level.' },
        { id: 'f2', name: 'quick hands', icon: 'hourglass', max: 2, col: 1, row: -1, mods: { atkSpeed: 0.08 }, text: 'attack 8% faster per level.' },
        { id: 'f3', name: 'thick skin', icon: 'heart', max: 3, col: 1, row: 1, mods: { maxHp: 0.1 }, text: '+10% max health per level.' },
        { id: 'f13', name: 'haymaker', icon: 'haymaker', max: 1, col: 2, row: -2, cost: 2, flag: 'haymaker', text: 'adds a fourth hit to your m1 combo: a wound-up haymaker that sends them flying.' },
        { id: 'f14', name: 'quick kick', icon: 'snap', max: 1, col: 2, row: 0, cost: 2, move: 'quickKick', text: 'a spinning kick: a step in, a whole turn on the spot, and the heel whips round high. hits hard and stuns.' },
        { id: 'f5', name: 'parry master', icon: 'shield', max: 2, col: 2, row: 2, mods: { parryWindow: 0.4 }, text: 'your parry window is 40% longer per level.' },
        { id: 'f4', name: 'heavy kick', icon: 'boot', max: 2, col: 3, row: -1, mods: { finisherDmg: 0.25 }, text: 'the hits that finish your combo hit 25% harder per level and knock back further.' },
        { id: 'f8', name: 'counter punch', icon: 'spark', max: 1, col: 3, row: 1, flag: 'counter', text: 'after a parry, your next hit is a guaranteed critical hit.' },
        { id: 'f12', name: 'launcher', icon: 'launch', max: 1, col: 4, row: -2, flag: 'launcher', text: 'needs haymaker. hold jump while your fourth m1 goes in: a rising kick launches them and you go up with them, ready for your air combo (four hits, the last one slams them into the floor).' },
        { id: 'f15', name: 'uppercut', icon: 'uppercut', max: 1, col: 4, row: 0, cost: 3, move: 'uppercut', text: 'an uppercut that launches them and takes you up with it, for an air combo. in the air it pops them back up and starts the air combo over, even while it\'s cooling down.' },
        { id: 'f9', name: 'second wind', icon: 'bolt', max: 2, col: 4, row: 2, mods: { dashCost: 0.25 }, text: 'dashing costs 25% less stamina per level.' },
        { id: 'f6', name: 'sky dancer', icon: 'wing', max: 1, col: 5, row: -1, flag: 'skyDancer', text: 'air attacks keep you in the air much longer. the air combo never ends. (it does.)' },
        { id: 'f10', name: 'rush punch', icon: 'rush', max: 1, col: 5, row: 1, flag: 'rushPunch', text: 'the first punch right after a dash hits 50% harder and reaches further.' },
        { id: 'f7', name: 'shockwave kick', icon: 'wave', max: 1, col: 6, row: -2, flag: 'shockKick', text: 'your combo kick sends a shockwave forward.' },
        { id: 'f16', name: 'aerial kick', icon: 'dive', max: 1, col: 6, row: 0, cost: 4, move: 'aerialKick', text: 'air only: a spin in the air, then a diving kick out of it. hold left or right to dive diagonally, nothing (or down) to drop straight down. bounce off whatever you hit.' },
        { id: 'f11', name: 'ki burst', icon: 'burst', max: 1, col: 6, row: 2, flag: 'kiBurst', text: 'every 10th hit lets out a burst of ki that hits everything around you.' },
      ],
    },
    'sword-holder': {
      title: 'the edge',
      nodes: [
        { id: 's1', name: 'sharpened edge', icon: 'sword', max: 3, col: 0, row: 0, mods: { dmg: 0.1 }, text: 'slashes hit 10% harder per level. (it\'s still wood.)' },
        { id: 's2', name: 'swift blade', icon: 'hourglass', max: 2, col: 1, row: -1, mods: { atkSpeed: 0.08 }, text: 'attack 8% faster per level.' },
        { id: 's3', name: 'featherweight', icon: 'wing', max: 2, col: 1, row: 1, mods: { moveSpeed: 0.08 }, text: 'move 8% faster per level.' },
        { id: 's4', name: 'fourth slash', icon: 'swords', max: 1, col: 2, row: -2, cost: 2, flag: 'fourthSlash', text: 'adds a fourth hit to your m1 combo: a lunging thrust.' },
        { id: 's12', name: 'air cut', icon: 'aircut', max: 1, col: 2, row: 0, cost: 2, move: 'airCut', text: 'slash the air so hard it flies: a cutting wave that goes through everything in its way.' },
        { id: 's5', name: 'iron guard', icon: 'shield', max: 2, col: 2, row: 2, mods: { blockReduce: 0.25 }, text: 'blocking takes 25% less damage per level.' },
        { id: 's6', name: 'keen eye', icon: 'eye', max: 3, col: 3, row: -1, mods: { crit: 0.05 }, text: '+5% critical hit chance per level.' },
        { id: 's8', name: 'perfect deflect', icon: 'deflect', max: 1, col: 3, row: 1, flag: 'perfectDeflect', text: 'deflected projectiles fly back twice as fast and twice as hard.' },
        { id: 's7', name: 'sword beam', icon: 'wave', max: 1, col: 4, row: -2, flag: 'swordBeam', text: 'your third slash launches a blue wave of air.' },
        { id: 's13', name: 'whirlwind', icon: 'whirl', max: 1, col: 4, row: 0, cost: 3, move: 'whirlwind', text: 'spin with your sword out: three cuts that hit everything around you, with a lot of reach.' },
        { id: 's9', name: 'flash step', icon: 'bolt', max: 1, col: 4, row: 2, flag: 'flashStep', text: 'your dash cuts anything you pass through.' },
        { id: 's10', name: 'momentum', icon: 'rush', max: 2, col: 5, row: -1, mods: { momentum: 0.04 }, text: 'each hit in a combo adds 4% damage per level, up to 4 stacks.' },
        { id: 's14', name: 'steel nerves', icon: 'shield', max: 2, col: 5, row: 1, mods: { guard: 0.2 }, text: 'your guard meter holds 20% more per level.' },
        { id: 's11', name: 'thousand cuts', icon: 'burst', max: 1, col: 6, row: -2, flag: 'thousandCuts', text: 'the last hit of your combo becomes a flurry of five slashes.' },
        { id: 's15', name: 'pierce', icon: 'thrust', max: 1, col: 6, row: 0, cost: 4, move: 'pierce', text: 'a lightning-quick thrust that runs through everything in a line.' },
        { id: 's16', name: 'vigor', icon: 'heart', max: 2, col: 6, row: 2, mods: { maxHp: 0.1 }, text: '+10% max health per level.' },
      ],
    },
    archer: {
      title: 'the quiver',
      nodes: [
        { id: 'a1', name: 'steady aim', icon: 'arrow', max: 3, col: 0, row: 0, mods: { dmg: 0.1 }, text: 'arrows hit 10% harder per level.' },
        { id: 'a2', name: 'quick draw', icon: 'hourglass', max: 2, col: 1, row: -1, mods: { chargeSpeed: 0.15 }, text: 'draw your bow 15% faster per level.' },
        { id: 'a3', name: 'bigger quiver', icon: 'quiver', max: 2, col: 1, row: 1, mods: { arrows: 10 }, text: 'carry 10 more arrows per level.' },
        { id: 'a12', name: 'power shot', icon: 'power', max: 1, col: 2, row: -2, cost: 2, flag: 'powerShot', text: 'every fourth arrow you shoot in a row is a power shot: it glows, goes through things and hits twice as hard.' },
        { id: 'a13', name: 'quick shots', icon: 'rapid', max: 1, col: 2, row: 0, cost: 2, move: 'quickShots', text: 'fire four arrows in a quick burst. (costs four arrows.)' },
        { id: 'a5', name: 'endurance', icon: 'bolt', max: 2, col: 2, row: 2, mods: { maxStamina: 0.15 }, text: '+15% max stamina per level.' },
        { id: 'a4', name: 'piercing shot', icon: 'pierce', max: 1, col: 3, row: -1, flag: 'pierce', text: 'fully drawn arrows go straight through whatever they hit.' },
        { id: 'a8', name: 'scavenger', icon: 'quiver', max: 2, col: 3, row: 1, mods: { keepArrow: 0.2 }, text: '20% chance per level that a shot doesn\'t use up an arrow.' },
        { id: 'a6', name: 'eagle eye', icon: 'eye', max: 3, col: 4, row: -2, mods: { crit: 0.05 }, text: '+5% critical hit chance per level.' },
        { id: 'a14', name: 'volley', icon: 'volley', max: 1, col: 4, row: 0, cost: 3, move: 'volley', text: 'shoot an arrow into the sky. it comes back down as a rain of arrows on whatever is in front of you.' },
        { id: 'a9', name: 'trick roll', icon: 'wing', max: 1, col: 4, row: 2, flag: 'trickRoll', text: 'rolling makes you untouchable for longer and finds you an arrow.' },
        { id: 'a7', name: 'split shot', icon: 'arrows', max: 1, col: 5, row: -1, flag: 'splitShot', text: 'fully drawn shots fire three arrows at once. (still costs one.)' },
        { id: 'a10', name: 'point blank', icon: 'target', max: 1, col: 5, row: 1, flag: 'pointBlank', text: 'arrows hit 30% harder when you\'re up close.' },
        { id: 'a11', name: 'arrow storm', icon: 'burst', max: 1, col: 6, row: -2, flag: 'arrowStorm', text: 'fully drawn shots also make arrows rain down on what they hit.' },
        { id: 'a15', name: 'wind arrow', icon: 'wind', max: 1, col: 6, row: 0, cost: 4, move: 'windArrow', text: 'hold to charge an arrow made of wind: it hits hard and leaves them confused. (no arrow needed.)' },
        { id: 'a16', name: 'light feet', icon: 'wing', max: 2, col: 6, row: 2, mods: { aimWalk: 0.25 }, text: 'walk 25% faster while drawing your bow, per level.' },
      ],
    },
    mage: {
      title: 'the arcane',
      nodes: [
        { id: 'm1', name: 'arcane focus', icon: 'orb', max: 3, col: 0, row: 0, mods: { dmg: 0.1 }, text: 'magic hits 10% harder per level.' },
        { id: 'm2', name: 'mana well', icon: 'droplet', max: 2, col: 1, row: -1, mods: { mana: 25 }, text: '+25 max mana per level.' },
        { id: 'm3', name: 'staff mastery', icon: 'staff', max: 2, col: 1, row: 1, mods: { staffDmg: 0.15 }, text: 'staff hits hit 15% harder per level.' },
        { id: 'm12', name: 'staff slam', icon: 'slam', max: 1, col: 2, row: -2, cost: 2, flag: 'staffSlam', text: 'adds a fourth hit to your staff combo: a slam that sends an arcane shockwave along the floor.' },
        { id: 'm13', name: 'blast', icon: 'blast', max: 1, col: 2, row: 0, cost: 2, move: 'blast', text: 'wind up a bigger, stronger beam that goes through everything in its way. (25 mana.)' },
        { id: 'm5', name: 'staff spark', icon: 'bolt', max: 1, col: 2, row: 2, flag: 'staffSpark', text: 'staff hits give you back 5 mana.' },
        { id: 'm4', name: 'meditation', icon: 'spiral', max: 2, col: 3, row: -1, mods: { manaRegen: 0.3 }, text: 'mana comes back 30% faster per level.' },
        { id: 'm8', name: 'barrier', icon: 'shield', max: 2, col: 3, row: 1, mods: { blockReduce: 0.25 }, text: 'your barrier stops 25% more damage per level.' },
        { id: 'm6', name: 'big beam', icon: 'beam', max: 1, col: 4, row: -2, flag: 'bigBeam', text: 'your beam is thicker and hits 25% harder.' },
        { id: 'm14', name: 'arcane turrets', icon: 'turret', max: 1, col: 4, row: 0, cost: 3, move: 'turrets', text: 'summon two turrets that shoot elemental beams: fire burns, ice slows, lightning shocks. (35 mana.)' },
        { id: 'm9', name: 'far blink', icon: 'wing', max: 1, col: 4, row: 2, flag: 'farBlink', text: 'your blink goes 60% further.' },
        { id: 'm7', name: 'arcane echo', icon: 'spiral', max: 1, col: 5, row: -1, flag: 'echo', text: 'every third beam fires twice.' },
        { id: 'm10', name: 'glass cannon', icon: 'cannon', max: 1, col: 5, row: 1, flag: 'glassCannon', text: 'magic hits 30% harder. you get 20% less health. fair trade.' },
        { id: 'm11', name: 'nova', icon: 'burst', max: 1, col: 6, row: -2, flag: 'nova', text: 'the last hit of your staff combo sets off a purple nova around you.' },
        { id: 'm15', name: 'mana shield', icon: 'bubble', max: 1, col: 6, row: 0, cost: 4, move: 'manaShield', text: 'wrap yourself in a shield of mana: nothing can hurt you for 4 seconds. (30 mana.)' },
        { id: 'm16', name: 'quick study', icon: 'hourglass', max: 2, col: 6, row: 2, mods: { cooldown: 0.15 }, text: 'your moves come back 15% faster per level.' },
      ],
    },
  };

  for (const tree of Object.values(TREES)) {
    tree.byId = new Map(tree.nodes.map((n) => [n.id, n]));
    tree.root = tree.nodes[0].id;
    tree.edges = [];
    for (const a of tree.nodes) {
      for (const b of tree.nodes) if (b.col === a.col + 1 && Math.abs(b.row - a.row) === 1) tree.edges.push([a.id, b.id]);
    }
    tree.moves = tree.nodes.filter((n) => n.move);
  }

  NT.Skills = {
    trees: TREES,
    COST,
    tree: (classId) => TREES[classId] || null,
    /** Talent points per level of a skill. */
    cost: (node) => node.cost || COST[node.col] || 1,
    /** Every skill id that exists, for validating saves. */
    node(id) {
      for (const t of Object.values(TREES)) if (t.byId.has(id)) return t.byId.get(id);
      return null;
    },
  };
})(window.NT);
