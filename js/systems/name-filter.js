/*
 * Character-name rules.
 *
 * Slurs and other abuse are detected by the vendored `obscenity` library
 * (js/vendor/obscenity.js, regenerate with `npm run build:vendor`), which
 * also sees through leetspeak, repeated letters, separators and look-alike
 * characters. No word list is kept in the game's own code.
 */
(function (NT) {
  'use strict';

  const MAX_LENGTH = 14;
  const ALLOWED_CHAR = /^[a-z0-9 '\-_.!?]$/i;

  // Roasts for whoever tries to sneak something past the filter.
  const INSULTS = [
    'wow. you really typed that. into a game about helping people.',
    'your character has no mouth, and it still has better manners than you.',
    'the name filter caught that. the name filter is disappointed in you.',
    'bold choice. wrong, but bold.',
    'gary saw that. gary is not mad. just disappointed.',
    'imagine being the one person who tries that. couldn\'t be us.',
    'your keyboard deserves a better owner.',
    'even the goose is ashamed of you, and the goose has no standards.',
  ];

  let matcher = null;
  function getMatcher() {
    if (matcher === null) {
      const O = window.NTObscenity;
      matcher = O ? new O.RegExpMatcher(Object.assign({}, O.englishDataset.build(), O.englishRecommendedTransformers)) : false;
      if (!matcher) console.warn('[niche tactics] name filter library missing; names are only length/character checked.');
    }
    return matcher;
  }

  NT.NameFilter = {
    maxLength: MAX_LENGTH,

    isAllowedChar(ch) {
      return ALLOWED_CHAR.test(ch);
    },

    /** Trim and collapse whitespace. */
    clean(name) {
      return String(name || '').replace(/\s+/g, ' ').trim();
    },

    /** Returns { ok, name } or { ok: false, reason: 'empty' | 'long' | 'chars' | 'blocked' }. */
    check(raw) {
      const name = this.clean(raw);
      if (!name) return { ok: false, reason: 'empty' };
      if (name.length > MAX_LENGTH) return { ok: false, reason: 'long' };
      for (const ch of name) if (!ALLOWED_CHAR.test(ch)) return { ok: false, reason: 'chars' };
      const m = getMatcher();
      // also check with spaces/punctuation squeezed out, so "s p a c e d" or
      // "dot.ted" spellings don't slip through
      const compact = name.replace(/[^a-z0-9]/gi, '');
      if (m && (m.hasMatch(name) || (compact !== name && m.hasMatch(compact)))) return { ok: false, reason: 'blocked' };
      return { ok: true, name };
    },

    /** The roast gets less patient the more someone tries. */
    insult(attempt) {
      if (attempt >= 5) return 'okay. your new name is "try harder". you earned it.';
      if (attempt >= 3) return 'still trying? that\'s a lot of effort to be the worst person in the room.';
      return INSULTS[Math.floor(Math.random() * INSULTS.length)];
    },
  };
})(window.NT);
