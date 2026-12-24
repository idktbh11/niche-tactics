/*
 * The playable classes, in the order they slam onto the class select screen.
 *
 * To add to a description, add lines to `description`. `strongest` becomes
 * the highlighted "more <stat> than all other classes." line. Card images
 * are listed in NT.Config.assets.images.classCards (by id). `stats` are the
 * base strength / speed / stamina / intellect (the strongest one is highest).
 */
(function (NT) {
  'use strict';

  const LIST = [
    {
      id: 'fighter',
      name: 'niche fighter',
      short: 'fighter',
      color: '#e2483c', // shockwave + accents
      light: '#ff9c86',
      note: 196, // the chord stab when its card lands
      focus: [0.5, 0.34], // where the final zoom aims (fraction of the card)
      description: ['a guy who punches.', 'can air combo.', 'can parry attacks.'],
      strongest: 'strength',
      stats: { strength: 12, speed: 8, stamina: 8, intellect: 4 },
    },
    {
      id: 'sword-holder',
      name: 'niche sword holder',
      short: 'sword holder',
      color: '#3f7cf0',
      light: '#9cc2ff',
      note: 247,
      focus: [0.57, 0.27],
      description: ['a guy who holds a sword.', 'can deflect projectiles.'],
      strongest: 'speed',
      stats: { strength: 8, speed: 12, stamina: 8, intellect: 5 },
    },
    {
      id: 'archer',
      name: 'niche archer',
      short: 'archer',
      color: '#36b457',
      light: '#9ee8a2',
      note: 294,
      focus: [0.39, 0.24],
      description: ['a guy that shoots arrows.', 'has an ammo system.'],
      strongest: 'stamina',
      stats: { strength: 7, speed: 8, stamina: 12, intellect: 6 },
    },
    {
      id: 'mage',
      name: 'niche mage',
      short: 'mage',
      color: '#9a50e6',
      light: '#d6abff',
      note: 392,
      focus: [0.51, 0.38],
      description: ['a guy that uses magic.', 'has a mana meter.'],
      strongest: 'intellect',
      stats: { strength: 4, speed: 7, stamina: 8, intellect: 12 },
    },
  ];

  NT.Classes = {
    list: LIST,
    get(id) {
      return LIST.find((c) => c.id === id) || null;
    },
  };
})(window.NT);
