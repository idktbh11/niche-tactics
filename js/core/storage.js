/*
 * Safe wrappers around localStorage / sessionStorage. Private browsing modes,
 * file:// quirks and full quotas all degrade to "nothing is saved" instead of
 * throwing.
 */
(function (NT) {
  'use strict';

  function createStore(getBackend) {
    let backend = null;
    try {
      backend = getBackend();
      const probe = '__nt_probe__';
      backend.setItem(probe, '1');
      backend.removeItem(probe);
    } catch (e) {
      backend = null;
    }

    return {
      available: !!backend,
      get(key, fallback = null) {
        if (!backend) return fallback;
        try {
          const raw = backend.getItem(key);
          return raw === null ? fallback : JSON.parse(raw);
        } catch (e) {
          return fallback;
        }
      },
      set(key, value) {
        if (!backend) return false;
        try {
          backend.setItem(key, JSON.stringify(value));
          return true;
        } catch (e) {
          return false;
        }
      },
      remove(key) {
        if (!backend) return;
        try {
          backend.removeItem(key);
        } catch (e) {
          /* ignore */
        }
      },
    };
  }

  NT.Storage = {
    local: createStore(() => window.localStorage),
    // Session storage survives reloads but not closing the tab. Used for
    // "don't repeat the last background/song" without saving it permanently.
    session: createStore(() => window.sessionStorage),
  };
})(window.NT);
