/*
 * Background registry + random selection.
 *
 * Every load picks one registered environment at random. The previous pick
 * is remembered in sessionStorage only (cleared when the tab closes) so a
 * reload never shows the same background twice in a row, without saving
 * anything permanently. `?bg=<id>` forces one (handy for development).
 */
(function (NT) {
  'use strict';

  const registry = new Map();
  const sessionKey = () => NT.Config.storage.sessionPrefix + 'lastBackground';

  NT.Backgrounds = {
    register(id, SceneClass, meta = {}) {
      registry.set(id, { id, SceneClass, meta });
    },

    ids() {
      return Array.from(registry.keys());
    },

    pickId() {
      const forced = NT.query.get('bg');
      if (forced && registry.has(forced)) return forced;
      const ids = this.ids();
      const last = NT.Storage.session.get(sessionKey(), null);
      const pool = ids.filter((id) => id !== last);
      return NT.Utils.pick(pool.length ? pool : ids);
    },

    create(id, game) {
      const entry = registry.get(id);
      if (!entry) throw new Error('Unknown background: ' + id);
      NT.Storage.session.set(sessionKey(), id);
      const scene = new entry.SceneClass(game, Object.assign({ id }, entry.meta));
      return scene.init();
    },
  };
})(window.NT);
