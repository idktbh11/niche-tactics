/*
 * NT.Hero: a character sheet during play - level and XP, talent points,
 * skill levels, equipment, the bag and arrows - and the stats all of that
 * adds up to. Lives in the save slot as `slot.progress` (see saves.js).
 *
 * Talent points: one per level (you start at level 1 with one to spend);
 * a skill costs NT.Skills.cost(node) points per level.
 */
(function (NT) {
  'use strict';

  const MAX_LEVEL = 99;
  const STORY_SECTIONS = ['security', 'bay', 'junction', 'hallway']; // the breakout's sections, in order (js/game/play/facility.js)
  const BEFORE_HALLWAY = 3; // the first three get you to the main hallway

  // what the next level takes: it climbs steeply (each level is a talent point, and they're meant to be earned)
  function xpToNext(level) {
    const n = level - 1;
    return 120 + 80 * n + 9 * n * n;
  }

  const PHYSICAL = { fighter: true, 'sword-holder': true, archer: true, mage: false };
  // where koa's blast sends each class (the state it lands in): the fighter to the marifad desert, the sword holder
  // to the glacial frostlands, the archer to the greenever forest, the mage to the arcane dimension
  const BIOMES = { fighter: 'desert', 'sword-holder': 'frost', archer: 'forest', mage: 'arcane' };
  const PLACES = { desert: 'the desert', frost: 'the frostlands', forest: 'the forest', arcane: 'the dimension' }; // (what to call them)
  const STORY_FLAGS = ['door', 'hallway', 'koa', 'desert', 'mask', 'storm', 'wall', 'house', 'draxal', 'walltop', 'roof', 'frost', 'blanket', 'blizzard', 'cave', 'cavern', 'inCave', 'ring', 'coat', 'jail', 'vuka', 'forest', 'guard', 'rustle', 'gate', 'kingdom', 'escaped', 'commotion', 'ellia', 'dark', 'arcane', 'barrier', 'rattle'];

  class Hero {
    constructor(slot) {
      this.slot = slot;
      this.classId = slot.classId;
      this.def = NT.Classes.get(slot.classId);
      this.tree = NT.Skills.tree(slot.classId);
      const p = slot.progress || Hero.fresh(slot.classId);
      this.level = p.level;
      this.xp = p.xp;
      this.skills = Object.assign({}, p.skills);
      this.gear = Object.assign({ weapon: null, headwear: null, outfit: null }, p.gear);
      this.bag = p.bag.slice();
      this.arrows = p.arrows;
      this.found = p.found.slice();
      // the story so far: the training room door broken, sections cleared, the main hallway reached, koa met;
      // then the desert landed in, the sun mask on, the wind got up (the storm)... - or, for the sword holder, the
      // frostlands landed in (frost), the blanket on, a long way into the blizzard, the cave seen; then in the cave
      // (cavern: been in; inCave: in there now), the goblins' ring won, the coat found in their camp, the cell broken
      // open (jail), the talk with vuka had (vuka) - or, for the archer,
      // the forest landed in, on your guard, the rustle in the bushes heard, the elven kingdom's gate found at the far end
      // of it (gate), over it and in (kingdom: in there now - or out the other side, escaped), whatever that noise was
      // seen from behind a tree (commotion), and the talk after it had, and ellia with you (ellia), and the light going out
      // of the forest (dark) - or, for the mage, the arcane dimension landed in, the barrier up, the barrier rattling
      const st = p.story || {};
      this.story = { cleared: (st.cleared || []).slice() };
      for (const k of STORY_FLAGS) this.story[k] = !!st[k];
      // every enemy killed, for good: none of them ever comes back (so there's no farming experience). Ids are
      // where each one was placed: f<section>.<n> (the facility), d<spot>.<n> (the desert), c<water hole>.<n>
      // (its crabs), w<lot>.<n> (the top of the wall), i<spot>.<n> (the frostlands), k<lot>.<n> (the frostlands'
      // cave), g<spot>.<n> (the forest), b<spot>.<n> (...round the back of the elven kingdom), s<spot>.<n> (the spies
      // there), a<spot>.<n> (the arcane dimension)
      this.killed = new Set(p.killed || []);
      this._stats = null;
    }

    /** A brand-new character of a class: level 1, holding the class's starting weapon. */
    static fresh(classId) {
      const weapon = NT.Items.startingWeapon(classId);
      const item = NT.Items.get(weapon);
      const story = { cleared: [] };
      for (const k of STORY_FLAGS) story[k] = false;
      return { level: 1, xp: 0, skills: {}, gear: { weapon, headwear: null, outfit: null }, bag: [], arrows: item && item.ammo ? item.ammo : 0, found: [], killed: [], story };
    }

    static xpToNext(level) {
      return xpToNext(level);
    }

    /** The state a class lands in after koa: 'desert', 'frost', 'forest' or 'arcane'. */
    static biome(classId) {
      return BIOMES[classId] || 'desert';
    }

    /** ...and what to call it: 'the desert'... */
    static place(classId) {
      return PLACES[Hero.biome(classId)];
    }

    get name() {
      return this.slot.name;
    }

    // --- talents --------------------------------------------------------------------

    get spent() {
      return spentOn(this.tree, this.skills);
    }

    get points() {
      return Math.max(0, this.level - this.spent);
    }

    rank(id) {
      return this.skills[id] || 0;
    }

    /** Talent points per level of a skill. */
    cost(id) {
      const node = this.tree.byId.get(id);
      return node ? NT.Skills.cost(node) : 1;
    }

    /** Reachable: the root, or linked from a skill that has a level. */
    unlocked(id) {
      const t = this.tree;
      return id === t.root || t.edges.some(([a, b]) => b === id && this.rank(a) > 0);
    }

    canLearn(id) {
      const node = this.tree.byId.get(id);
      return !!node && this.points >= NT.Skills.cost(node) && this.rank(id) < node.max && this.unlocked(id);
    }

    /** The tree's three moves in key order: { id, node, learned }. */
    moves() {
      return this.tree.moves.map((node) => ({ id: node.move, node, learned: this.rank(node.id) > 0 }));
    }

    learn(id) {
      if (!this.canLearn(id)) return false;
      this.skills[id] = this.rank(id) + 1;
      this._stats = null;
      return true;
    }

    /** Every skill in the tree learned, at its top level. */
    get treeMaxed() {
      return this.tree.nodes.every((n) => this.rank(n.id) >= n.max);
    }

    has(flag) {
      return this.stats().flags.has(flag);
    }

    // --- experience -------------------------------------------------------------------

    get xpNeeded() {
      return xpToNext(this.level);
    }

    /** Returns how many levels were gained. */
    addXp(amount) {
      if (this.level >= MAX_LEVEL) return 0;
      this.xp += Math.max(0, Math.round(amount));
      let ups = 0;
      while (this.level < MAX_LEVEL && this.xp >= this.xpNeeded) {
        this.xp -= this.xpNeeded;
        this.level++;
        ups++;
      }
      if (this.level >= MAX_LEVEL) this.xp = 0;
      if (ups) this._stats = null;
      return ups;
    }

    // --- items ---------------------------------------------------------------------

    item(slotName) {
      return NT.Items.get(this.gear[slotName]);
    }

    owns(id) {
      return this.bag.includes(id) || Object.values(this.gear).includes(id);
    }

    /** Equip something from the bag (swapping out whatever was in that slot). */
    equip(id) {
      const it = NT.Items.get(id);
      const i = this.bag.indexOf(id);
      if (!it || i < 0) return { ok: false, reason: 'missing' };
      if (it.classId && it.classId !== this.classId) return { ok: false, reason: 'class', item: it };
      const previous = this.gear[it.slot];
      this.bag.splice(i, 1);
      if (previous) this.bag.splice(i, 0, previous);
      this.gear[it.slot] = id;
      this._stats = null;
      return { ok: true, item: it, previous: NT.Items.get(previous) };
    }

    unequip(slotName) {
      const id = this.gear[slotName];
      if (!id) return { ok: false, reason: 'empty' };
      if (this.bag.length >= NT.Items.BAG_SIZE) return { ok: false, reason: 'full' };
      this.gear[slotName] = null;
      this.bag.push(id);
      this._stats = null;
      return { ok: true, item: NT.Items.get(id) };
    }

    give(id) {
      if (!NT.Items.get(id) || this.bag.length >= NT.Items.BAG_SIZE) return false;
      this.bag.push(id);
      return true;
    }

    /** Wearing the winter coat (from the frostlands' cave): hood up, and the blanket put away while it's on. */
    get coated() {
      const o = this.item('outfit');
      return !!o && !!o.look && !!o.look.winterCoat;
    }

    /** Snow and ice don't hurt you (the winter coat), and the snowstorm doesn't slow you. */
    get coldProof() {
      const o = this.item('outfit');
      return !!o && !!o.coldProof;
    }

    /** What the rig draws: weapon in hand, headwear, outfit - and the sun mask, or the blanket, once it's on (not under the coat). */
    look() {
      const w = this.item('weapon'), h = this.item('headwear'), o = this.item('outfit');
      return {
        gender: this.slot.gender,
        hairColor: this.slot.hairColor,
        classId: this.classId,
        weapon: w && w.visual ? w.visual : null,
        wraps: w && w.wraps ? w.wraps : null,
        headwear: h ? h.look : null,
        outfit: o ? o.look : null,
        mask: this.story.mask ? 'sun' : null,
        blanket: !!this.story.blanket && !this.coated,
      };
    }

    /** Does the class have its own weapon in hand? (Otherwise: fists.) */
    get armed() {
      const w = this.item('weapon');
      return !!w && w.classId === this.classId;
    }

    // --- stats ------------------------------------------------------------------------

    stats() {
      if (this._stats) return this._stats;
      const base = Object.assign({}, this.def.stats);
      for (const slotName of NT.Items.SLOTS) {
        const it = this.item(slotName);
        if (it && it.stats) for (const k in it.stats) base[k] = (base[k] || 0) + it.stats[k];
      }
      const m = {};
      const flags = new Set();
      for (const node of this.tree.nodes) {
        const r = this.rank(node.id);
        if (!r) continue;
        if (node.flag) flags.add(node.flag);
        if (node.mods) for (const k in node.mods) m[k] = (m[k] || 0) + node.mods[k] * r;
      }
      const glass = flags.has('glassCannon');
      const weapon = this.item('weapon');
      const s = {
        strength: base.strength,
        speed: base.speed,
        stamina: base.stamina,
        intellect: base.intellect,
        maxHp: Math.round((80 + base.stamina * 4) * (1 + (m.maxHp || 0)) * (glass ? 0.8 : 1)),
        maxStamina: Math.round((70 + base.stamina * 4) * (1 + (m.maxStamina || 0))),
        maxMana: this.classId === 'mage' ? 60 + base.intellect * 4 + (m.mana || 0) : 0,
        manaRegen: 10 * (1 + (m.manaRegen || 0)),
        moveSpeed: 112 * (1 + (base.speed - 8) * 0.02) * (1 + (m.moveSpeed || 0)),
        atkSpeed: (1 + (base.speed - 8) * 0.015) * (1 + (m.atkSpeed || 0)),
        power: 1 + (PHYSICAL[this.classId] ? base.strength : base.intellect) * 0.05,
        dmg: 1 + (m.dmg || 0) + (glass ? 0.3 : 0),
        crit: 0.05 + (m.crit || 0),
        finisherDmg: m.finisherDmg || 0,
        parryWindow: 1 + (m.parryWindow || 0),
        dashCost: 1 - (m.dashCost || 0),
        blockReduce: Math.min(0.9, 0.6 + (m.blockReduce || 0) * 0.5),
        chargeSpeed: 1 + (m.chargeSpeed || 0),
        keepArrow: m.keepArrow || 0,
        momentum: m.momentum || 0,
        staffDmg: 1 + (m.staffDmg || 0),
        maxArrows: weapon && weapon.ammo ? weapon.ammo + (m.arrows || 0) : 0,
        guardMax: 1 + (m.guard || 0),
        aimWalk: 1 + (m.aimWalk || 0),
        cdRate: 1 + (m.cooldown || 0),
        flags,
      };
      this._stats = s;
      return s;
    }

    /** Plain data for the save slot. */
    toProgress() {
      return {
        level: this.level,
        xp: this.xp,
        skills: Object.assign({}, this.skills),
        gear: Object.assign({}, this.gear),
        bag: this.bag.slice(),
        arrows: this.arrows,
        found: this.found.slice(),
        killed: Array.from(this.killed),
        story: storyCopy(this.story),
      };
    }
  }

  function storyCopy(st) {
    const out = { cleared: st.cleared.slice() };
    for (const k of STORY_FLAGS) out[k] = !!st[k];
    return out;
  }

  function spentOn(tree, skills) {
    let total = 0;
    for (const id in skills) {
      const node = tree.byId.get(id);
      if (node) total += skills[id] * NT.Skills.cost(node);
    }
    return total;
  }

  const KILL_ID = /^[fdcwikgbsa][a-z0-9]{1,16}\.\d{1,2}$/; // (see Hero.killed)

  /** Validate stored progress; anything that doesn't fit the class is dropped. */
  Hero.sanitize = function (raw, classId) {
    const fresh = Hero.fresh(classId);
    if (!raw || typeof raw !== 'object') return fresh;
    const int = (v, lo, hi, d) => (Number.isInteger(v) ? Math.max(lo, Math.min(hi, v)) : d);
    const tree = NT.Skills.tree(classId);
    const level = int(raw.level, 1, MAX_LEVEL, 1);
    const skills = {};
    if (raw.skills && typeof raw.skills === 'object') {
      for (const id in raw.skills) {
        const node = tree.byId.get(id);
        const r = int(raw.skills[id], 0, node ? node.max : 0, 0);
        if (node && r > 0) skills[id] = r;
      }
    }
    // skills got pricier than when they were learned: refund the deepest ones until it adds up
    const deepest = tree.nodes.slice().sort((a, b) => b.col - a.col);
    while (spentOn(tree, skills) > level) {
      const node = deepest.find((n) => skills[n.id]);
      if (!node) break;
      if (--skills[node.id] <= 0) delete skills[node.id];
    }
    const gear = { weapon: null, headwear: null, outfit: null };
    const fits = (id, slotName) => {
      const it = NT.Items.get(id);
      return !!it && it.slot === slotName && (!it.classId || it.classId === classId);
    };
    if (raw.gear && typeof raw.gear === 'object') {
      for (const slotName of NT.Items.SLOTS) if (fits(raw.gear[slotName], slotName)) gear[slotName] = raw.gear[slotName];
    }
    const bag = Array.isArray(raw.bag) ? raw.bag.filter((id) => NT.Items.get(id)).slice(0, NT.Items.BAG_SIZE) : [];
    // never lose the starting weapon
    const start = NT.Items.startingWeapon(classId);
    if (start && gear.weapon !== start && !bag.includes(start)) {
      if (!gear.weapon) gear.weapon = start;
      else if (bag.length < NT.Items.BAG_SIZE) bag.push(start);
    }
    // the story: only known sections count, and nothing past a door that was never broken
    const st = raw.story && typeof raw.story === 'object' ? raw.story : {};
    const door = st.door === true;
    const cleared = door && Array.isArray(st.cleared) ? STORY_SECTIONS.filter((id) => st.cleared.includes(id)) : [];
    const koa = door && st.koa === true && cleared.length === STORY_SECTIONS.length;
    // koa's gift stays with you
    if (koa && !bag.includes('facilityRecall') && bag.length < NT.Items.BAG_SIZE) bag.push('facilityRecall');
    // past koa is where the class lands (Hero.biome): only that place's story counts. (Every class used to go to the
    // desert: a sword holder's, an archer's or a mage's desert story is dropped, and they start again at their own place.)
    const biome = Hero.biome(classId);
    // the frostlands: landed in, then the blanket on, then a long way into the blizzard, then the cave seen (each only after
    // the one before)
    const frost = koa && biome === 'frost' && st.frost === true;
    const blanket = frost && st.blanket === true;
    const blizzard = blanket && st.blizzard === true;
    const cave = blizzard && st.cave === true;
    // ...and in the cave: been in (cavern), in there now (inCave: a save continued starts in there), the goblins' ring won,
    // the coat found in their camp, the cell broken open (jail) - each only after the ring (the coat's yours whatever
    // happens: it's in the bag or on you; and you can walk past the tent and break the cell open without it)
    const cavern = cave && st.cavern === true;
    const inCave = cavern && st.inCave === true;
    const ring = cavern && st.ring === true;
    const coat = ring && st.coat === true;
    const jail = ring && st.jail === true;
    const vuka = jail && st.vuka === true; // (the talk in the cell: had)
    // the forest: landed in, then on your guard, then the rustle in the bushes heard
    const forest = koa && biome === 'forest' && st.forest === true;
    const guard = forest && st.guard === true;
    const rustle = guard && st.rustle === true;
    // ...then (a long way on) the elven kingdom's gate found; over it and into the kingdom (a save continued starts in
    // there: just inside the gate, or - escaped - out the far side of it, over the training grounds' gate)
    const gate = rustle && st.gate === true;
    const kingdom = gate && st.kingdom === true;
    const escaped = kingdom && st.escaped === true;
    // ...and out there, round the back of it: the spies and the two sisters seen, then the talk had (ellia's with you),
    // then the light gone out of the forest
    const commotion = escaped && st.commotion === true;
    const ellia = commotion && st.ellia === true;
    const dark = ellia && st.dark === true;
    // the arcane dimension: landed in, then the barrier up, then (a long way in) the barrier rattling
    const arcane = koa && biome === 'arcane' && st.arcane === true;
    const barrier = arcane && st.barrier === true;
    const rattle = barrier && st.rattle === true;
    // the desert: landed in it, then the mask on (each only after the one before)
    const desert = koa && biome === 'desert' && st.desert === true;
    const mask = desert && st.mask === true;
    const storm = mask && st.storm === true;
    // ...and at the far end of it: the wall seen, then the barn's door opened with the key found under the wall
    const wall = storm && st.wall === true;
    const house = wall && st.house === true;
    if (!wall || house) for (let i = bag.indexOf('strangeKey'); i >= 0; i = bag.indexOf('strangeKey')) bag.splice(i, 1); // (it's only yours in between)
    // in the barn, draxal; then up the wall (the claws for it found in the sand outside), then into its roof
    const draxal = house && st.draxal === true;
    const walltop = draxal && st.walltop === true;
    const roof = walltop && st.roof === true;
    if (!draxal) for (let i = bag.indexOf('climbingClaws'); i >= 0; i = bag.indexOf('climbingClaws')) bag.splice(i, 1);
    return {
      level,
      xp: int(raw.xp, 0, 1e7, 0),
      skills,
      gear,
      bag,
      arrows: int(raw.arrows, 0, 999, fresh.arrows),
      found: Array.isArray(raw.found) ? raw.found.filter((f) => typeof f === 'string' && f.length < 32).slice(0, 32) : [],
      killed: Array.isArray(raw.killed) ? Array.from(new Set(raw.killed.filter((k) => typeof k === 'string' && KILL_ID.test(k)))).slice(0, 1500) : [],
      story: {
        door,
        cleared,
        hallway: door && st.hallway === true && STORY_SECTIONS.slice(0, BEFORE_HALLWAY).every((id) => cleared.includes(id)),
        koa,
        desert,
        mask,
        storm,
        wall,
        house,
        draxal,
        walltop,
        roof,
        frost,
        blanket,
        blizzard,
        cave,
        cavern,
        inCave,
        ring,
        coat,
        jail,
        vuka,
        forest,
        guard,
        rustle,
        gate,
        kingdom,
        escaped,
        commotion,
        ellia,
        dark,
        arcane,
        barrier,
        rattle,
      },
    };
  };

  NT.Hero = Hero;
})(window.NT);
