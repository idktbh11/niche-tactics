/*
 * Audio.
 *
 * MusicPlayer - shuffles the project's songs forever, never the same song
 *   twice in a row (the main theme opens each session), waits for the first
 *   user gesture if autoplay is blocked, and skips files that fail to load
 *   (one warning, no console spam). It can also fade out, or repeat a single
 *   song outside the shuffle (the class select theme; any of them, in the
 *   record room under the menu), says how far into it it's got, and winds
 *   down to a stop like a record with its plug pulled (dying does that).
 *   Two interchangeable backends:
 *     ElementBackend  - streams through an <audio> element. Default; works in
 *                       browsers, Electron and from file://.
 *     WebAudioBackend - decodes the whole song with Web Audio. Used in NW.js,
 *                       whose <audio> element never starts loading, and as an
 *                       automatic fallback if the element stalls elsewhere.
 *
 * SfxSynth - procedural retro sound effects (Web Audio).
 *
 * SamplePlayer - the few sound effects that are files (config assets.sounds),
 *   played through <audio> elements, or Web Audio in NW.js (same reason as
 *   the music). AudioManager.play() picks a sample if one has that name.
 */
(function (NT) {
  'use strict';

  const { clamp, approach, pick } = NT.Utils;

  const AudioContextClass = window.AudioContext || window.webkitAudioContext;

  // the slowest a song will play (browsers won't go under a sixteenth): under that, it's stopped
  const SLOWEST = 0.07;

  class ElementBackend {
    constructor(onEnded, onError) {
      this.el = new Audio();
      this.el.preload = 'auto';
      this.el.addEventListener('ended', onEnded);
      this.el.addEventListener('error', () => {
        if (this.el.getAttribute('src')) onError();
      });
    }

    load(url) {
      this.el.src = url;
      return Promise.resolve();
    }

    play() {
      return this.el.play();
    }

    pause() {
      this.el.pause();
    }

    setVolume(v) {
      if (Math.abs(this.el.volume - v) > 0.002) this.el.volume = v;
    }

    setLoop(on) {
      this.el.loop = on;
    }

    /** How fast it's going round (1: as it should be) - and how low it sounds with it. */
    setRate(rate) {
      this.el.preservesPitch = false;
      this.el.playbackRate = rate;
    }

    /** How far into the song it is, and how long the song is, in seconds (0 until that's known). */
    get position() {
      return this.el.currentTime || 0;
    }

    get length() {
      return Number.isFinite(this.el.duration) ? this.el.duration : 0;
    }

    /** True while the element hasn't received any data at all. */
    get stalled() {
      return this.el.readyState === 0;
    }

    dispose() {
      this.el.pause();
      this.el.removeAttribute('src');
      this.el.load();
    }
  }

  class WebAudioBackend {
    constructor(onEnded, onError) {
      this.ctx = new AudioContextClass();
      this.gain = this.ctx.createGain();
      this.gain.connect(this.ctx.destination);
      this.onEnded = onEnded;
      this.onError = onError;
      this.buffer = null;
      this.source = null;
      this.offset = 0;
      this.startedAt = 0; // (as if it had been at this rate since the beginning)
      this.rate = 1;
      this.token = 0;
      this.loop = false;
    }

    load(url) {
      this._stopSource();
      this.buffer = null;
      this.offset = 0;
      const token = ++this.token;
      return fetch(url)
        .then((res) => {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.arrayBuffer();
        })
        .then((data) => this.ctx.decodeAudioData(data))
        .then((buffer) => {
          if (token === this.token) this.buffer = buffer;
        });
    }

    play() {
      if (!this.buffer) return Promise.reject(Object.assign(new Error('not loaded'), { name: 'AbortError' }));
      const ready = this.ctx.state === 'suspended' ? this.ctx.resume() : Promise.resolve();
      return ready.then(() => {
        if (this.ctx.state !== 'running') throw Object.assign(new Error('audio blocked'), { name: 'NotAllowedError' });
        this._stopSource();
        const src = this.ctx.createBufferSource();
        src.buffer = this.buffer;
        src.loop = this.loop;
        src.connect(this.gain);
        src.onended = () => {
          if (this.source !== src) return;
          this.source = null;
          this.offset = 0;
          this.onEnded();
        };
        const offset = this.offset % this.buffer.duration;
        src.playbackRate.value = this.rate;
        src.start(0, offset);
        this.startedAt = this.ctx.currentTime - offset / this.rate;
        this.source = src;
      });
    }

    pause() {
      if (!this.source) return;
      this.offset = this.position;
      this._stopSource();
    }

    setRate(rate) {
      const at = this.source ? (this.ctx.currentTime - this.startedAt) * this.rate : 0;
      this.rate = rate;
      if (!this.source) return;
      this.source.playbackRate.value = rate;
      this.startedAt = this.ctx.currentTime - at / rate;
    }

    setLoop(on) {
      this.loop = on;
      if (this.source) this.source.loop = on;
    }

    get position() {
      if (!this.buffer) return 0;
      return (this.source ? (this.ctx.currentTime - this.startedAt) * this.rate : this.offset) % this.buffer.duration;
    }

    get length() {
      return this.buffer ? this.buffer.duration : 0;
    }

    _stopSource() {
      if (!this.source) return;
      const src = this.source;
      this.source = null;
      src.onended = null;
      try {
        src.stop();
      } catch (e) {
        /* never started */
      }
    }

    setVolume(v) {
      this.gain.gain.value = v;
    }

    get stalled() {
      return false;
    }

    dispose() {
      this._stopSource();
      this.ctx.close().catch(() => {});
    }
  }

  class MusicPlayer {
    constructor(tracks, cfg, sessionKey) {
      this.tracks = tracks;
      this.cfg = cfg;
      this.sessionKey = sessionKey;
      this.events = new NT.EventBus();
      this.index = -1; // last song picked from the playlist
      this.track = null; // the song loaded right now (playlist or loop)
      this.loopTrack = null; // set while one song repeats outside the shuffle
      this.volume = 1;
      this.fade = 0;
      this.fadeIn = cfg.musicFadeIn; // how long the song that's on takes to come up, in seconds
      this.fadeOut = 0; // length of a running stop() fade, in seconds
      this.duck = 1;
      this.duckTarget = 1;
      this.state = 'idle'; // idle | starting | playing | blocked | gap | paused | stopped | unavailable
      this.pausedByGame = false;
      this.failed = new Set();
      this.gapTimer = 0;
      this.warned = false;
      this.loadToken = 0;
      this.stallTime = 0;
      this.speed = 1; // how fast it's playing (windDown, windUp), what that's on its way to, and how long the whole way takes
      this.speedTo = 1;
      this.speedSec = 1;
      this.wound = false; // (wound right down, and stopped)
      this.backend = this._makeBackend(typeof window.nw !== 'undefined' && !!AudioContextClass);
    }

    _makeBackend(webAudio) {
      const onEnded = () => {
        if (this.fadeOut > 0) {
          this._halt();
          return;
        }
        this.state = 'gap';
        this.gapTimer = this.cfg.gapBetweenTracks;
      };
      const onError = () => this._fail();
      return webAudio ? new WebAudioBackend(onEnded, onError) : new ElementBackend(onEnded, onError);
    }

    get current() {
      return this.track;
    }

    /** How far into the song that's on it is, and how long that is, in seconds (0 until it's known). */
    get position() {
      return this.backend.position;
    }

    get length() {
      return this.backend.length;
    }

    start() {
      if (!this.tracks.length) {
        this.state = 'unavailable';
        return;
      }
      this._load(this._pickFirst());
    }

    /** The opener (main theme) starts each session, unless it was the last song heard. */
    _pickFirst() {
      const opener = this.tracks.findIndex((t) => t.opener);
      const last = NT.Storage.session.get(this.sessionKey, -1);
      return opener >= 0 && opener !== last ? opener : this._pickNext();
    }

    _pickNext() {
      const last = this.index >= 0 ? this.index : NT.Storage.session.get(this.sessionKey, -1);
      const playable = this.tracks.map((_, i) => i).filter((i) => !this.failed.has(i));
      if (!playable.length) return -1;
      const fresh = playable.filter((i) => i !== last);
      return pick(fresh.length ? fresh : playable);
    }

    _load(i) {
      if (i < 0) {
        this.state = 'unavailable';
        this._warnOnce('no playable music files were found.');
        return;
      }
      this.index = i;
      this.fadeIn = this.cfg.musicFadeIn;
      NT.Storage.session.set(this.sessionKey, i);
      this._loadTrack(this.tracks[i]);
    }

    _loadTrack(track) {
      this._fullSpeed();
      this.track = track;
      this.state = 'starting';
      this.fadeOut = 0;
      this.stallTime = 0;
      const token = ++this.loadToken;
      this.events.emit('track', track);
      const url = track.src.split('/').map(encodeURIComponent).join('/');
      this.backend.setLoop(track === this.loopTrack);
      this.backend
        .load(url)
        .then(() => {
          if (token !== this.loadToken) return;
          if (this.pausedByGame) {
            this.state = 'paused';
            return;
          }
          this._play();
        })
        .catch(() => {
          if (token === this.loadToken) this._fail();
        });
    }

    _play() {
      this.fade = 0;
      this.state = 'starting';
      const token = this.loadToken;
      let promise = null;
      try {
        promise = this.backend.play();
      } catch (e) {
        promise = null;
      }
      if (promise && typeof promise.then === 'function') {
        promise
          .then(() => {
            if (token !== this.loadToken) {
              // stopped (or replaced) while starting
              if (this.state === 'stopped') this.backend.pause();
              return;
            }
            if (this.pausedByGame) {
              this.backend.pause();
              this.state = 'paused';
              return;
            }
            this.state = 'playing';
            this.events.emit('playing', this.current);
          })
          .catch((err) => {
            if (err && err.name === 'NotAllowedError') {
              this.state = 'blocked';
              this.events.emit('blocked');
            }
            // AbortError = the source changed mid-load; the new load handles it.
          });
      } else {
        this.state = 'playing';
      }
    }

    _fail() {
      if (this.track && this.track === this.loopTrack) {
        // the looping song is missing: the playlist will have to do
        this._warnOnce('"' + this.track.src + '" could not be loaded.');
        this.loopTrack = null;
        this._load(this._pickNext());
        return;
      }
      const i = this.index;
      if (i < 0) return;
      this.failed.add(i);
      if (this.failed.size >= this.tracks.length) {
        this.state = 'unavailable';
        this._warnOnce('music files could not be loaded.');
        this.events.emit('unavailable');
        return;
      }
      this._load(this._pickNext());
    }

    _warnOnce(msg) {
      if (this.warned) return;
      this.warned = true;
      console.warn('[niche tactics] ' + msg);
    }

    /** Call inside a user gesture: starts music if autoplay was blocked. */
    unlock() {
      if (this.state === 'blocked') this._play();
    }

    skip() {
      if (this.state === 'unavailable') return;
      this.loopTrack = null;
      this._load(this._pickNext());
    }

    pause() {
      this.pausedByGame = true;
      if (this.state === 'playing' || this.state === 'starting') this.state = 'paused';
      this.backend.pause();
    }

    /** Go on from where pause() left it (fadeIn: how many seconds it takes to come up, if not what it was). */
    resume(fadeIn = this.fadeIn) {
      this.fadeIn = fadeIn;
      this.pausedByGame = false;
      if (this.state === 'paused') this._play();
    }

    /**
     * Repeat one song outside the shuffle (e.g. the class select theme). fadeIn: how many seconds it takes to come up
     * (the config's, unless you say); hold: only get it ready - it waits for resume().
     */
    playLoop(track, { fadeIn = this.cfg.musicFadeIn, hold = false } = {}) {
      if (!track || this.state === 'unavailable') return;
      this.loopTrack = track;
      this.fadeIn = fadeIn;
      this.pausedByGame = hold;
      this._loadTrack(track);
    }

    /** Repeat the song that's on, from wherever it's got to, instead of going on to the next one. */
    keep() {
      if (!this.track || this.state === 'unavailable') return;
      if (this.state === 'gap') this._load(this._pickNext()); // (between two songs: the next one, then)
      this.loopTrack = this.track;
      this.backend.setLoop(true);
    }

    /**
     * The other way about: a song of the playlist's own that's being repeated plays on to its end, and the rest of the
     * playlist after it. False if it isn't one of those (then it's stop() and backToPlaylist(), whenever suits).
     */
    letGo() {
      const i = this.tracks.indexOf(this.track);
      if (i < 0 || this.state === 'stopped' || this.state === 'unavailable') return false;
      this.index = i;
      NT.Storage.session.set(this.sessionKey, i);
      this.loopTrack = null;
      this.backend.setLoop(false);
      this.resume();
      return true;
    }

    /** Back to the shuffled playlist: leaves a loop, undoes stop(), or resumes a pause. */
    backToPlaylist() {
      this.pausedByGame = false;
      if (this.state === 'unavailable') return;
      if (this.loopTrack || this.state === 'stopped') {
        this.loopTrack = null;
        this._load(this._pickNext());
      } else if (this.state === 'paused') {
        this._play();
      }
    }

    /** Fade out over `seconds`, then stay quiet until playLoop() or backToPlaylist(). */
    stop(seconds = 1) {
      if (this.state === 'playing') this.fadeOut = Math.max(0.05, seconds);
      else this._halt();
    }

    /** Wind it down to a stop, getting slower and lower - like a record, with its plug pulled. windUp() starts it off again. */
    windDown(seconds = 1.2) {
      if (this.state !== 'playing' && this.state !== 'starting') return;
      this.speedTo = 0;
      this.speedSec = seconds;
    }

    /** ...and back up to speed, from where it stopped. */
    windUp(seconds = 0.8) {
      if (this.speedTo === 1) return;
      this.speedTo = 1;
      this.speedSec = seconds;
      if (!this.wound) return;
      this.wound = false;
      this.speed = SLOWEST;
      this.backend.setRate(SLOWEST);
      const p = this.backend.play();
      if (p && p.catch) p.catch(() => {});
    }

    _wind(dt) {
      if (this.speed === this.speedTo || this.wound || this.state !== 'playing') return;
      this.speed = approach(this.speed, this.speedTo, dt / this.speedSec);
      if (this.speed > SLOWEST) {
        this.backend.setRate(this.speed);
      } else if (this.speedTo === 0) {
        this.wound = true;
        this.backend.pause();
      }
    }

    _fullSpeed() {
      this.speed = this.speedTo = 1;
      this.wound = false;
      this.backend.setRate(1);
    }

    _halt() {
      this.loadToken++;
      this.fadeOut = 0;
      this.backend.pause();
      this._fullSpeed();
      if (this.state !== 'unavailable') this.state = 'stopped';
    }

    setVolume(v) {
      this.volume = clamp(v, 0, 1);
      this._applyVolume();
    }

    setDuck(level) {
      this.duckTarget = clamp(level, 0, 1);
    }

    update(dt) {
      if (this.state === 'gap') {
        this.gapTimer -= dt;
        if (this.gapTimer <= 0) this._load(this._pickNext());
      }
      // A song that never receives any data has stalled: switch to Web Audio.
      // (Not on file://, where fetch() isn't allowed but <audio> works fine.)
      if (this.state === 'starting' && this.backend.stalled && AudioContextClass && location.protocol !== 'file:') {
        this.stallTime += dt;
        if (this.stallTime > 3) {
          this.backend.dispose();
          this.backend = this._makeBackend(true);
          this._loadTrack(this.track);
        }
      }
      if (this.fadeOut > 0) {
        this.fade = approach(this.fade, 0, dt / this.fadeOut);
        if (this.fade <= 0) this._halt();
      } else if (this.state === 'playing') {
        this.fade = approach(this.fade, 1, dt / Math.max(0.01, this.fadeIn));
      }
      this.duck = approach(this.duck, this.duckTarget, dt * 2.5);
      this._wind(dt);
      this._applyVolume();
    }

    _applyVolume() {
      const slow = Math.min(1, this.speed / 0.4); // (wound down, it's quieter too, by the end)
      this.backend.setVolume(clamp(this.volume * this.fade * this.duck * slow, 0, 1));
    }
  }

  // ---------------------------------------------------------------------------

  const lp = (freq) => ({ type: 'lowpass', freq });
  // recipes for the gameplay sounds
  const whoosh = (s, t, f0, f1, dur, vol, q = 0.8, attack = 0.03) => s.noise(t, { dur, vol, type: 'bandpass', f0, f1, q, attack });
  const thump = (s, t, f0, f1, dur, vol, attack = 0.004) => s.tone(t, { type: 'sine', f0, f1, dur, vol, attack });
  const hiss = (s, t, dur, vol, f0 = 3000, f1) => s.noise(t, { dur, vol, type: 'highpass', f0, f1 });
  const crack = (s, t, vol = 0.4) => s.noise(t, { dur: 0.03, vol, type: 'highpass', f0: 2400, attack: 0.002 });
  const chime = (s, t, freqs, dur, vol, type = 'sine') => freqs.forEach((f, i) => s.tone(t, { type, f0: f, f1: f * 0.985, dur: dur * (1 - i * 0.12), vol: vol / (1 + i * 0.5) }));
  // snow packing down: a few quick squeaky ticks, each a little quieter
  const crunch = (s, t, vol, n = 4, f = 1800) => {
    for (let i = 0; i < n; i++) s.noise(t + i * 0.022 + Math.random() * 0.008, { dur: 0.018, vol: vol * (1 - i * 0.1), type: 'bandpass', f0: f + Math.random() * 900, q: 2.2, attack: 0.002 });
  };
  // leaves, shaken or trodden on: n dry ticks of them scattered over `dur` seconds
  const leaves = (s, t, dur, vol, n) => {
    for (let i = 0; i < n; i++) s.noise(t + Math.random() * dur, { dur: 0.03 + Math.random() * 0.05, vol: vol * (0.4 + Math.random() * 0.6), type: 'bandpass', f0: 2400 + Math.random() * 3200, q: 1.1, attack: 0.004 });
  };
  /**
   * A sound that holds its level instead of dying away (tone() and noise() always fade over their
   * length): filtered noise, or an oscillator, under an envelope given as [seconds in, level]
   * points. For long swells - and for things that stop dead.
   *   noise: { env, dur, type, f0, f1, q }      wave: { env, dur, wave, f0, f1, filter }
   */
  const shaped = (s, t, o) => {
    const ctx = s.ctx;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    for (const [at, level] of o.env) gain.gain.linearRampToValueAtTime(Math.max(0.0001, level), t + at);
    let src, node;
    if (o.wave) {
      src = ctx.createOscillator();
      src.type = o.wave;
      src.frequency.setValueAtTime(o.f0, t);
      if (o.f1) src.frequency.exponentialRampToValueAtTime(o.f1, t + o.dur);
      node = src;
      if (o.filter) {
        const f = ctx.createBiquadFilter();
        f.type = o.filter.type;
        f.frequency.value = o.filter.freq;
        src.connect(f);
        node = f;
      }
      src.start(t);
    } else {
      src = ctx.createBufferSource();
      src.buffer = s.noiseBuffer;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = o.type || 'bandpass';
      f.frequency.setValueAtTime(o.f0, t);
      if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t + o.dur);
      f.Q.value = o.q || 1;
      src.connect(f);
      node = f;
      src.start(t, Math.random() * 0.5);
    }
    node.connect(gain);
    gain.connect(s.out);
    src.stop(t + o.dur + 0.03);
  };

  const SOUNDS = {
    hover: {
      minGap: 0.04,
      play: (s, t, o) => s.tone(t, { type: 'square', f0: 700 * (o.pitch || 1), f1: 860 * (o.pitch || 1), dur: 0.05, vol: 0.045, filter: lp(2600) }),
    },
    click: {
      play: (s, t) => {
        s.tone(t, { type: 'square', f0: 440, f1: 220, dur: 0.07, vol: 0.11, filter: lp(1900) });
        s.noise(t, { dur: 0.03, vol: 0.06, type: 'highpass', f0: 3200 });
      },
    },
    confirm: {
      play: (s, t) => {
        s.tone(t, { type: 'square', f0: 523, dur: 0.07, vol: 0.08, filter: lp(2600) });
        s.tone(t + 0.07, { type: 'square', f0: 784, dur: 0.11, vol: 0.08, filter: lp(2600) });
      },
    },
    back: { play: (s, t) => s.tone(t, { type: 'square', f0: 620, f1: 300, dur: 0.09, vol: 0.08, filter: lp(2000) }) },
    open: {
      play: (s, t) => {
        s.noise(t, { dur: 0.22, vol: 0.1, type: 'bandpass', f0: 500, f1: 2600, q: 1.2 });
        s.tone(t, { type: 'triangle', f0: 260, f1: 520, dur: 0.18, vol: 0.07 });
      },
    },
    close: {
      play: (s, t) => {
        s.noise(t, { dur: 0.2, vol: 0.09, type: 'bandpass', f0: 2400, f1: 500, q: 1.2 });
        s.tone(t, { type: 'triangle', f0: 480, f1: 240, dur: 0.16, vol: 0.06 });
      },
    },
    tick: { minGap: 0.035, play: (s, t, o) => s.tone(t, { type: 'triangle', f0: 300 + (o.value || 0.5) * 700, dur: 0.035, vol: 0.09 }) },
    toggleOn: { play: (s, t) => s.tone(t, { type: 'square', f0: 440, f1: 880, dur: 0.08, vol: 0.07, filter: lp(2400) }) },
    toggleOff: { play: (s, t) => s.tone(t, { type: 'square', f0: 660, f1: 330, dur: 0.08, vol: 0.07, filter: lp(2400) }) },
    error: {
      play: (s, t) => {
        s.tone(t, { type: 'sawtooth', f0: 150, dur: 0.09, vol: 0.07, filter: lp(900) });
        s.tone(t + 0.11, { type: 'sawtooth', f0: 120, dur: 0.12, vol: 0.07, filter: lp(900) });
      },
    },
    bind: {
      play: (s, t) => {
        [660, 880, 1320].forEach((f, i) => s.tone(t + i * 0.055, { type: 'square', f0: f, dur: 0.07, vol: 0.06, filter: lp(3000) }));
      },
    },
    whoosh: { play: (s, t, o) => s.noise(t, { dur: o.dur || 1.6, vol: 0.13, type: 'bandpass', f0: o.up ? 1400 : 280, f1: o.up ? 280 : 1400, q: 0.8, attack: 0.35 }) },
    thud: {
      play: (s, t) => {
        s.tone(t, { type: 'sine', f0: 130, f1: 40, dur: 0.35, vol: 0.32 });
        s.noise(t, { dur: 0.12, vol: 0.1, type: 'lowpass', f0: 500 });
      },
    },
    scratch: {
      play: (s, t) => {
        s.noise(t, { dur: 0.11, vol: 0.22, type: 'bandpass', f0: 500, f1: 3200, q: 5 });
        s.noise(t + 0.11, { dur: 0.18, vol: 0.22, type: 'bandpass', f0: 3200, f1: 300, q: 5 });
        s.tone(t, { type: 'sawtooth', f0: 200, f1: 700, dur: 0.11, vol: 0.05 });
        s.tone(t + 0.11, { type: 'sawtooth', f0: 700, f1: 90, dur: 0.2, vol: 0.05 });
      },
    },
    cricket: {
      minGap: 0.5,
      play: (s, t) => {
        for (let k = 0; k < 2; k++) for (let j = 0; j < 4; j++) {
          s.tone(t + k * 0.32 + j * 0.04, { type: 'sine', f0: 4400, dur: 0.028, vol: 0.045, attack: 0.002 });
        }
      },
    },
    voice: {
      minGap: 0.03,
      play: (s, t, o) => {
        const f = o.pitch || 120;
        s.tone(t, { type: 'square', f0: f, f1: f * 0.9, dur: 0.065, vol: 0.075, filter: lp(1100) });
      },
    },
    blip: {
      minGap: 0.05,
      play: (s, t, o) => s.tone(t, { type: 'square', f0: o.pitch || 520, f1: (o.pitch || 520) * 1.05, dur: 0.04, vol: 0.03, filter: lp(2200) }),
    },
    pop: { play: (s, t) => s.tone(t, { type: 'sine', f0: 500, f1: 1150, dur: 0.06, vol: 0.12 }) },
    boop: { play: (s, t) => s.tone(t, { type: 'sine', f0: 900, f1: 420, dur: 0.13, vol: 0.14 }) },
    alert: {
      play: (s, t) => {
        s.tone(t, { type: 'square', f0: 1046, dur: 0.06, vol: 0.06, filter: lp(3000) });
        s.tone(t + 0.07, { type: 'square', f0: 1568, dur: 0.1, vol: 0.06, filter: lp(3000) });
      },
    },
    clink: {
      play: (s, t) => {
        s.tone(t, { type: 'sine', f0: 2600, dur: 0.18, vol: 0.05 });
        s.tone(t, { type: 'sine', f0: 3900, dur: 0.12, vol: 0.035 });
      },
    },
    crash: {
      play: (s, t) => {
        s.noise(t, { dur: 0.35, vol: 0.14, type: 'highpass', f0: 2200 });
        for (let i = 0; i < 5; i++) s.tone(t + Math.random() * 0.15, { type: 'sine', f0: 2000 + Math.random() * 3000, dur: 0.12, vol: 0.035 });
      },
    },
    honk: {
      minGap: 0.3,
      play: (s, t) => {
        for (let i = 0; i < 2; i++) {
          s.tone(t + i * 0.22, { type: 'sawtooth', f0: 340, f1: 300, dur: 0.16, vol: 0.07, filter: { type: 'bandpass', freq: 900, q: 2 } });
        }
      },
    },
    moo: { minGap: 1, play: (s, t) => s.tone(t, { type: 'sawtooth', f0: 140, f1: 100, dur: 0.9, vol: 0.08, attack: 0.08, filter: lp(520) }) },
    meow: { minGap: 0.5, play: (s, t) => s.tone(t, { type: 'sawtooth', f0: 760, f1: 520, dur: 0.3, vol: 0.045, attack: 0.03, filter: { type: 'bandpass', freq: 1400, q: 3 } }) },
    cluck: { minGap: 0.3, play: (s, t) => s.tone(t, { type: 'square', f0: 900, f1: 600, dur: 0.06, vol: 0.035, filter: { type: 'bandpass', freq: 1200, q: 2 } }) },
    sparkle: {
      play: (s, t) => {
        [784, 988, 1175, 1568, 1976].forEach((f, i) => s.tone(t + i * 0.06, { type: 'square', f0: f, dur: 0.09, vol: 0.05, filter: lp(4000) }));
      },
    },
    dizzy: { play: (s, t) => s.tone(t, { type: 'sine', f0: 700, f1: 260, dur: 0.5, vol: 0.06 }) },
    ding: { minGap: 0.2, play: (s, t) => s.tone(t, { type: 'triangle', f0: 1760, dur: 0.3, vol: 0.025 }) },
    poof: { play: (s, t) => s.noise(t, { dur: 0.3, vol: 0.12, type: 'lowpass', f0: 1800, f1: 200 }) },
    // the record room, under the menu (js/game/states/ost-state.js): the word that gets you in, its neon catching (a
    // switch, a buzz, another, and it stays), a record sliding out of its sleeve, the needle coming off one, and going
    // down on the next (with the crackle before the song)
    secretWord: {
      play: (s, t) => {
        [523, 659, 784, 1175].forEach((f, i) => s.tone(t + i * 0.07, { type: 'triangle', f0: f, dur: i === 3 ? 0.42 : 0.16, vol: 0.12 }));
        s.tone(t + 0.21, { type: 'square', f0: 2350, dur: 0.2, vol: 0.015, filter: lp(4200) });
      },
    },
    neonOn: {
      play: (s, t) => {
        crack(s, t, 0.3);
        thump(s, t, 190, 80, 0.08, 0.2);
        for (const [at, dur, vol] of [[0.12, 0.06, 0.09], [0.27, 0.07, 0.09], [0.46, 0.6, 0.11]]) {
          s.tone(t + at, { type: 'sawtooth', f0: 120, dur, vol, filter: { type: 'bandpass', freq: 960, q: 1.4 } });
          s.noise(t + at, { dur: 0.02, vol: 0.12, type: 'highpass', f0: 3800, attack: 0.002 });
        }
      },
    },
    sleeve: {
      minGap: 0.08,
      play: (s, t) => {
        s.noise(t, { dur: 0.17, vol: 0.16, type: 'bandpass', f0: 1500, f1: 4600, q: 0.9, attack: 0.05 });
        s.noise(t + 0.13, { dur: 0.09, vol: 0.07, type: 'highpass', f0: 5200, attack: 0.02 });
      },
    },
    needleUp: {
      minGap: 0.08,
      play: (s, t) => {
        s.noise(t, { dur: 0.05, vol: 0.13, type: 'bandpass', f0: 2600, f1: 700, q: 1.6, attack: 0.003 });
        thump(s, t + 0.01, 170, 80, 0.06, 0.13);
      },
    },
    needleDown: {
      minGap: 0.08,
      play: (s, t) => {
        thump(s, t, 120, 55, 0.12, 0.26);
        s.noise(t, { dur: 0.04, vol: 0.14, type: 'bandpass', f0: 1200, q: 1.2, attack: 0.002 });
        s.noise(t + 0.03, { dur: 0.7, vol: 0.02, type: 'bandpass', f0: 3000, q: 0.5, attack: 0.05 });
        for (let i = 0; i < 16; i++) {
          s.noise(t + 0.05 + Math.pow(Math.random(), 1.4) * 0.75, { dur: 0.008 + Math.random() * 0.01, vol: 0.05 + Math.random() * 0.13, type: 'bandpass', f0: 1800 + Math.random() * 3600, q: 1.4, attack: 0.001 });
        }
      },
    },
    // something flying at the screen, then hitting it (class select)
    swish: { minGap: 0.05, play: (s, t) => s.noise(t, { dur: 0.24, vol: 0.12, type: 'bandpass', f0: 500, f1: 2800, q: 1.1, attack: 0.18 }) },
    slam: {
      minGap: 0.1,
      play: (s, t, o) => {
        const p = o.pitch || 1;
        s.tone(t, { type: 'sine', f0: 150 * p, f1: 34, dur: 0.6, vol: 0.42 });
        s.tone(t, { type: 'square', f0: 75 * p, f1: 30, dur: 0.24, vol: 0.08, filter: lp(520) });
        s.noise(t, { dur: 0.32, vol: 0.2, type: 'lowpass', f0: 2600, f1: 150 });
        s.noise(t, { dur: 0.07, vol: 0.12, type: 'highpass', f0: 3000 });
      },
    },
    // a dramatic chord stab; `note` is the root in Hz
    stab: {
      minGap: 0.1,
      play: (s, t, o) => {
        const f = o.note || 220;
        [1, 1.5, 2].forEach((k) => s.tone(t, { type: 'sawtooth', f0: f * k, dur: 0.55, vol: 0.035, attack: 0.01, filter: lp(1600) }));
      },
    },

    // --- gameplay: moving ---------------------------------------------------------------
    // (gameplay sounds are mixed loud: they have to cut through the facility's hum)
    step: {
      minGap: 0.08,
      play: (s, t) => {
        s.noise(t, { dur: 0.05, vol: 0.45, type: 'lowpass', f0: 1100, f1: 250 });
        thump(s, t, 115, 60, 0.05, 0.06);
      },
    },
    jump: {
      play: (s, t) => {
        whoosh(s, t, 450, 1600, 0.13, 0.9, 0.9, 0.015);
        s.tone(t, { type: 'square', f0: 200, f1: 330, dur: 0.07, vol: 0.04, filter: lp(1300) });
        thump(s, t, 140, 80, 0.06, 0.09);
      },
    },
    land: {
      play: (s, t, o) => {
        thump(s, t, o.hard ? 120 : 150, 45, o.hard ? 0.18 : 0.12, o.hard ? 0.42 : 0.24);
        s.noise(t, { dur: o.hard ? 0.16 : 0.08, vol: o.hard ? 0.5 : 0.28, type: 'lowpass', f0: 1200, f1: 200 });
      },
    },
    // the dashes, one per class
    dashRush: {
      // the fighter: a stomp and a heavy shove of air
      play: (s, t) => {
        thump(s, t, 135, 45, 0.2, 0.4);
        whoosh(s, t, 250, 2200, 0.28, 0.95, 0.7, 0.03);
        s.noise(t, { dur: 0.08, vol: 0.45, type: 'lowpass', f0: 900, f1: 300 });
        s.tone(t + 0.02, { type: 'square', f0: 90, f1: 55, dur: 0.12, vol: 0.05, filter: lp(500) });
      },
    },
    dashFlash: {
      // the sword holder: a cutting "shhhing" with a whistle and a ping
      play: (s, t) => {
        hiss(s, t, 0.17, 0.6, 2400, 7000);
        s.tone(t, { type: 'sine', f0: 1300, f1: 4200, dur: 0.12, vol: 0.07 });
        chime(s, t + 0.1, [3520, 5274, 7040], 0.35, 0.07, 'triangle');
      },
    },
    roll: {
      // the archer: tumbling cloth, two soft bumps
      play: (s, t) => {
        whoosh(s, t, 1400, 500, 0.26, 0.6, 0.9, 0.02);
        s.noise(t + 0.02, { dur: 0.06, vol: 0.45, type: 'lowpass', f0: 700 });
        s.noise(t + 0.13, { dur: 0.06, vol: 0.45, type: 'lowpass', f0: 600 });
        thump(s, t + 0.13, 120, 60, 0.08, 0.18);
      },
    },
    blink: {
      // the mage: sucked out of the world ("vwip"), popped back in with a sparkle
      play: (s, t) => {
        s.tone(t, { type: 'sine', f0: 1900, f1: 220, dur: 0.11, vol: 0.18 });
        whoosh(s, t, 3200, 500, 0.1, 0.5, 1.4, 0.01);
        s.tone(t + 0.08, { type: 'triangle', f0: 600, f1: 1800, dur: 0.1, vol: 0.1 });
        chime(s, t + 0.1, [2093, 3136], 0.3, 0.07);
      },
    },
    tired: { minGap: 0.3, play: (s, t) => whoosh(s, t, 900, 500, 0.3, 0.35, 1, 0.06) },

    // --- gameplay: swinging --------------------------------------------------------------
    whiffLight: {
      // a jab: a tight, quick snap of air
      minGap: 0.03,
      play: (s, t, o) => {
        const p = o.pitch || 1;
        whoosh(s, t, 1100 * p, 3000 * p, 0.11, 1.5, 0.9, 0.018);
        hiss(s, t + 0.01, 0.05, 0.25, 4000);
        thump(s, t, 200 * p, 120, 0.05, 0.08);
      },
    },
    whiffHeavy: {
      // a kick or a haymaker: a thick, slower whoosh with weight behind it
      minGap: 0.03,
      play: (s, t, o) => {
        const p = o.pitch || 1;
        whoosh(s, t, 400 * p, 2000 * p, 0.22, 1, 0.7, 0.05);
        thump(s, t, 160 * p, 70, 0.16, 0.18, 0.02);
        hiss(s, t + 0.03, 0.12, 0.22, 3000);
      },
    },
    swordSwing: {
      // wood through air, bright, with the blade singing
      minGap: 0.03,
      play: (s, t, o) => {
        const p = o.pitch || 1;
        whoosh(s, t, 1500 * p, 4800 * p, 0.17, 1.25, 1.1, 0.03);
        s.tone(t + 0.02, { type: 'triangle', f0: 3000 * p, f1: 2200 * p, dur: 0.16, vol: 0.06 });
        s.tone(t + 0.03, { type: 'sine', f0: 4600 * p, f1: 3400 * p, dur: 0.1, vol: 0.03 });
        thump(s, t, 180, 100, 0.06, 0.07);
      },
    },
    swordHeavy: {
      play: (s, t) => {
        whoosh(s, t, 800, 4000, 0.26, 1, 0.9, 0.04);
        s.tone(t + 0.04, { type: 'triangle', f0: 2400, f1: 1500, dur: 0.24, vol: 0.07 });
        thump(s, t, 140, 55, 0.2, 0.22, 0.02);
        hiss(s, t + 0.05, 0.14, 0.28, 4500);
      },
    },
    staffSwing: {
      // a duller, woodier whoosh, a creak, and a little magic on the end
      minGap: 0.03,
      play: (s, t, o) => {
        const p = o.pitch || 1;
        whoosh(s, t, 500 * p, 1500 * p, 0.18, 1.35, 0.8, 0.035);
        s.tone(t, { type: 'triangle', f0: 240 * p, f1: 170 * p, dur: 0.1, vol: 0.08 });
        s.tone(t + 0.05, { type: 'sine', f0: 1568, f1: 2093, dur: 0.12, vol: 0.03 });
      },
    },
    bowDraw: {
      // the bow creaking and the string stretching
      play: (s, t) => {
        s.tone(t, { type: 'sawtooth', f0: 90, f1: 135, dur: 0.42, vol: 0.08, attack: 0.08, filter: { type: 'bandpass', freq: 650, q: 3 } });
        whoosh(s, t, 300, 900, 0.42, 0.45, 4, 0.1);
        s.tone(t, { type: 'triangle', f0: 300, f1: 420, dur: 0.4, vol: 0.025, attack: 0.1 });
      },
    },
    bowFull: {
      play: (s, t) => {
        chime(s, t, [1760, 2637], 0.3, 0.1);
        s.noise(t, { dur: 0.04, vol: 0.2, type: 'bandpass', f0: 700, q: 3 });
      },
    },
    bowRelease: {
      // the twang, a snap and the arrow tearing away (bigger the further it was drawn)
      play: (s, t, o) => {
        const k = o.power || 0;
        s.tone(t, { type: 'triangle', f0: 260 + k * 120, f1: 160, dur: 0.2, vol: 0.14 });
        s.tone(t, { type: 'sawtooth', f0: 130 + k * 60, f1: 70, dur: 0.12, vol: 0.06, filter: lp(1500) });
        crack(s, t, 0.4);
        whoosh(s, t + 0.01, 2400, 900, 0.12 + k * 0.1, 0.55 + k * 0.35, 1, 0.01);
      },
    },
    dryFire: {
      play: (s, t) => {
        s.tone(t, { type: 'square', f0: 240, f1: 180, dur: 0.04, vol: 0.09, filter: lp(1500) });
        s.noise(t + 0.05, { dur: 0.04, vol: 0.25, type: 'bandpass', f0: 1500 });
      },
    },
    beamCharge: {
      play: (s, t) => {
        s.tone(t, { type: 'sine', f0: 400, f1: 1000, dur: 0.14, vol: 0.09 });
        s.tone(t, { type: 'triangle', f0: 800, f1: 2000, dur: 0.14, vol: 0.035 });
        whoosh(s, t, 600, 2400, 0.14, 0.3, 1.5, 0.08);
      },
    },
    beamFire: {
      // a sharp electric zap
      play: (s, t, o) => {
        const v = o.echo ? 0.6 : 1;
        s.tone(t, { type: 'square', f0: 1600, f1: 260, dur: 0.2, vol: 0.1 * v, filter: lp(3400) });
        s.tone(t, { type: 'sawtooth', f0: 760, f1: 140, dur: 0.22, vol: 0.07 * v, filter: lp(2200) });
        hiss(s, t, 0.18, 0.45 * v, 2200);
        thump(s, t, 160, 60, 0.12, 0.16 * v);
      },
    },
    fizzle: {
      play: (s, t) => {
        hiss(s, t, 0.25, 0.4, 3200, 700);
        s.tone(t, { type: 'square', f0: 300, f1: 120, dur: 0.15, vol: 0.04, filter: lp(900) });
      },
    },

    // --- gameplay: hitting things ---------------------------------------------------------
    hitPunch: {
      // a meaty smack
      minGap: 0.02,
      play: (s, t, o) => {
        thump(s, t, 210 * (o.pitch || 1), 65, 0.12, o.heavy ? 0.6 : 0.5);
        s.noise(t, { dur: 0.07, vol: 0.75, type: 'lowpass', f0: 3200, f1: 500 });
        crack(s, t, 0.3);
      },
    },
    hitKick: {
      // a deeper boom with a slap on top
      minGap: 0.02,
      play: (s, t) => {
        thump(s, t, 160, 40, 0.2, 0.52);
        s.noise(t, { dur: 0.1, vol: 0.55, type: 'lowpass', f0: 2400, f1: 250 });
        crack(s, t, 0.38);
        s.tone(t, { type: 'square', f0: 95, f1: 50, dur: 0.1, vol: 0.06, filter: lp(500) });
      },
    },
    hitHaymaker: {
      // everything behind it: a huge thud and a rattle
      play: (s, t) => {
        thump(s, t, 190, 38, 0.3, 0.62);
        s.noise(t, { dur: 0.15, vol: 0.6, type: 'lowpass', f0: 2600, f1: 200 });
        crack(s, t, 0.5);
        s.tone(t, { type: 'square', f0: 80, f1: 45, dur: 0.18, vol: 0.07, filter: lp(400) });
        s.noise(t + 0.06, { dur: 0.12, vol: 0.2, type: 'bandpass', f0: 2600, q: 3 });
      },
    },
    hitLaunch: {
      // an upward smack with a rising tail
      play: (s, t) => {
        thump(s, t, 150, 60, 0.15, 0.45);
        crack(s, t, 0.42);
        s.tone(t, { type: 'triangle', f0: 300, f1: 900, dur: 0.2, vol: 0.08 });
        whoosh(s, t + 0.02, 600, 2600, 0.18, 0.4, 1, 0.02);
      },
    },
    hitQuickKick: {
      // a sharp, high crack - the stun one
      play: (s, t) => {
        crack(s, t, 0.6);
        thump(s, t, 260, 90, 0.1, 0.42);
        s.tone(t, { type: 'square', f0: 520, f1: 260, dur: 0.06, vol: 0.06, filter: lp(2600) });
        s.noise(t, { dur: 0.05, vol: 0.4, type: 'bandpass', f0: 1800, q: 1.5 });
      },
    },
    hitUppercut: {
      // a big rising crunch
      play: (s, t) => {
        thump(s, t, 220, 55, 0.18, 0.5);
        crack(s, t, 0.45);
        s.noise(t, { dur: 0.09, vol: 0.5, type: 'lowpass', f0: 2800, f1: 400 });
        s.tone(t + 0.02, { type: 'sawtooth', f0: 180, f1: 520, dur: 0.16, vol: 0.05, filter: lp(1600) });
      },
    },
    hitBlade: {
      // a metallic slice
      minGap: 0.02,
      play: (s, t, o) => {
        hiss(s, t, 0.08, 0.6, 2800);
        s.tone(t, { type: 'triangle', f0: 1250 * (o.pitch || 1), f1: 700, dur: 0.1, vol: 0.12 });
        s.tone(t, { type: 'sine', f0: 2600 * (o.pitch || 1), f1: 1900, dur: 0.12, vol: 0.05 });
        thump(s, t, 180, 70, 0.1, 0.26);
      },
    },
    hitBladeHeavy: {
      play: (s, t) => {
        hiss(s, t, 0.13, 0.7, 2200);
        s.tone(t, { type: 'triangle', f0: 950, f1: 480, dur: 0.18, vol: 0.14 });
        chime(s, t, [2200, 3300], 0.25, 0.06);
        thump(s, t, 140, 38, 0.22, 0.48);
      },
    },
    hitStaff: {
      // a wooden clonk
      minGap: 0.02,
      play: (s, t, o) => {
        s.tone(t, { type: 'triangle', f0: 420 * (o.pitch || 1), f1: 260, dur: 0.07, vol: 0.2 });
        s.noise(t, { dur: 0.06, vol: 0.8, type: 'bandpass', f0: 1100, q: 2.5 });
        thump(s, t, 170, 70, 0.11, 0.46);
      },
    },
    hitStaffHeavy: {
      play: (s, t) => {
        s.tone(t, { type: 'triangle', f0: 330, f1: 180, dur: 0.11, vol: 0.22 });
        s.noise(t, { dur: 0.08, vol: 0.55, type: 'bandpass', f0: 900, q: 2 });
        thump(s, t, 140, 40, 0.22, 0.48);
        chime(s, t + 0.02, [1046, 1568], 0.3, 0.05);
      },
    },
    // the dummy is metal: every hit rings it (a little differently each time)
    hitMetal: {
      minGap: 0.03,
      play: (s, t, o) => {
        const k = o.heavy ? 1.4 : 1;
        const r = 0.9 + Math.random() * 0.2;
        [[820, 0.3], [1290, 0.22], [2110, 0.14], [3370, 0.08]].forEach(([f, d]) => s.tone(t, { type: 'sine', f0: f * r, dur: d * k, vol: 0.05 * k }));
      },
    },
    arrowHit: {
      // a sharp thunk into metal
      minGap: 0.02,
      play: (s, t) => {
        crack(s, t, 0.6);
        thump(s, t, 300, 100, 0.09, 0.46);
        s.tone(t, { type: 'triangle', f0: 1700, f1: 1200, dur: 0.06, vol: 0.06 });
      },
    },
    arrowThunk: {
      minGap: 0.03,
      play: (s, t) => {
        s.noise(t, { dur: 0.06, vol: 0.45, type: 'bandpass', f0: 1100, q: 1.5 });
        thump(s, t, 320, 110, 0.07, 0.18);
      },
    },
    arrowDrop: { minGap: 0.05, play: (s, t) => s.tone(t, { type: 'triangle', f0: 1400, f1: 1100, dur: 0.04, vol: 0.06 }) },
    arrowPickup: { minGap: 0.04, play: (s, t) => s.tone(t, { type: 'square', f0: 880, f1: 1320, dur: 0.06, vol: 0.06, filter: lp(3000) }) },
    beamHit: {
      // a sizzling burn
      minGap: 0.03,
      play: (s, t) => {
        hiss(s, t, 0.16, 0.5, 2500, 900);
        s.tone(t, { type: 'square', f0: 640, f1: 220, dur: 0.12, vol: 0.07, filter: lp(2400) });
        thump(s, t, 200, 80, 0.1, 0.22);
      },
    },

    // --- gameplay: defending -----------------------------------------------------------------
    guardUp: {
      minGap: 0.1,
      play: (s, t) => {
        s.noise(t, { dur: 0.06, vol: 0.32, type: 'bandpass', f0: 1300, q: 1.5 });
        thump(s, t, 160, 100, 0.05, 0.09);
      },
    },
    block: {
      // arms taking it: a dull thwack
      play: (s, t) => {
        thump(s, t, 180, 70, 0.14, 0.4);
        s.noise(t, { dur: 0.07, vol: 0.45, type: 'lowpass', f0: 1500 });
        crack(s, t, 0.22);
      },
    },
    blockBlade: {
      // wood against metal: a clang
      play: (s, t) => {
        chime(s, t, [1250, 1870, 2790], 0.3, 0.13, 'triangle');
        hiss(s, t, 0.05, 0.45, 3000);
        thump(s, t, 160, 60, 0.1, 0.26);
      },
    },
    barrier: {
      // magic soaking it up: a ringing hum
      play: (s, t) => {
        s.tone(t, { type: 'triangle', f0: 600, f1: 900, dur: 0.16, vol: 0.12 });
        chime(s, t, [1240, 1860], 0.3, 0.07);
        whoosh(s, t, 2000, 800, 0.12, 0.3, 2, 0.01);
      },
    },
    parry: {
      play: (s, t) => {
        s.tone(t, { type: 'sine', f0: 2093, dur: 0.6, vol: 0.12 });
        s.tone(t, { type: 'sine', f0: 3136, dur: 0.45, vol: 0.07 });
        s.tone(t, { type: 'triangle', f0: 1046, dur: 0.35, vol: 0.08 });
        crack(s, t, 0.4);
        thump(s, t, 220, 90, 0.12, 0.2);
      },
    },
    deflect: {
      play: (s, t) => {
        chime(s, t, [2349, 3520], 0.35, 0.1);
        whoosh(s, t, 3000, 1500, 0.14, 0.5, 1.5, 0.01);
        crack(s, t, 0.3);
      },
    },
    hurt: {
      play: (s, t) => {
        thump(s, t, 230, 80, 0.2, 0.38);
        s.noise(t, { dur: 0.12, vol: 0.45, type: 'lowpass', f0: 1200 });
        s.tone(t, { type: 'square', f0: 330, f1: 220, dur: 0.1, vol: 0.05, filter: lp(1200) });
      },
    },
    // --- dying (js/game/play/death.js, js/ui/screens/death-screen.js)
    dieBlow: {
      // the one that does it: a crack and a boom, and then your ears ringing in the quiet
      play: (s, t) => {
        crack(s, t, 0.7);
        thump(s, t, 150, 26, 0.75, 0.75);
        s.noise(t, { dur: 0.3, vol: 0.5, type: 'lowpass', f0: 2600, f1: 160 });
        s.tone(t, { type: 'square', f0: 96, f1: 30, dur: 0.3, vol: 0.12, filter: lp(480) });
        shaped(s, t + 0.05, { dur: 2.2, wave: 'sine', f0: 3150, f1: 3080, env: [[0.12, 0.03], [0.7, 0.018], [2.2, 0]] });
        s.tone(t + 0.1, { type: 'sine', f0: 420, f1: 62, dur: 1.1, vol: 0.15, attack: 0.05 });
      },
    },
    dieLand: {
      // all of you, into the ground
      play: (s, t) => {
        thump(s, t, 128, 34, 0.34, 0.75);
        s.noise(t, { dur: 0.16, vol: 0.5, type: 'lowpass', f0: 900, f1: 160 });
        s.noise(t + 0.02, { dur: 0.09, vol: 0.18, type: 'bandpass', f0: 1500, f1: 700, q: 0.8 });
        thump(s, t + 0.09, 90, 40, 0.16, 0.25);
      },
    },
    dieDrop: {
      // a bit of you: a knee, a hand, the rest of you catching up
      minGap: 0.06,
      play: (s, t) => {
        thump(s, t, 140, 52, 0.13, 0.36);
        s.noise(t, { dur: 0.07, vol: 0.22, type: 'lowpass', f0: 800, f1: 220 });
      },
    },
    dieClatter: {
      // your weapon, hitting the ground without you (o.small: settling)
      minGap: 0.05,
      play: (s, t, o) => {
        const v = o.small ? 0.5 : 1;
        [0, 0.055, 0.125].slice(0, o.small ? 2 : 3).forEach((at, i) => {
          const f = 620 - i * 90 + Math.random() * 80;
          s.tone(t + at, { type: 'triangle', f0: f, f1: f * 0.8, dur: 0.07, vol: 0.22 * v * (1 - i * 0.25), attack: 0.002 });
          s.noise(t + at, { dur: 0.03, vol: 0.3 * v * (1 - i * 0.25), type: 'bandpass', f0: 1900, q: 1.4, attack: 0.002 });
        });
      },
    },
    dieStick: {
      // ...or sticking in it, and humming about it
      play: (s, t) => {
        s.noise(t, { dur: 0.05, vol: 0.5, type: 'bandpass', f0: 1300, f1: 600, q: 0.9, attack: 0.002 });
        thump(s, t, 210, 80, 0.09, 0.35);
        for (let i = 0; i < 9; i++) s.tone(t + 0.03 + i * 0.05, { type: 'triangle', f0: 215 - i * 3, dur: 0.05, vol: 0.13 * (1 - i / 9), attack: 0.004 });
      },
    },
    dieYou: {
      // the first word: a slab of something heavy, dropped
      play: (s, t) => {
        thump(s, t, 118, 32, 0.55, 0.7);
        s.noise(t, { dur: 0.22, vol: 0.36, type: 'lowpass', f0: 1500, f1: 120 });
        s.noise(t, { dur: 0.04, vol: 0.24, type: 'bandpass', f0: 2600, q: 0.8, attack: 0.002 });
      },
    },
    dieDied: {
      // the second: a heavier one, a bit of it coming off, and a low chord gone sour under it
      gain: 0.85,
      play: (s, t) => {
        thump(s, t, 98, 24, 0.95, 0.95);
        s.noise(t, { dur: 0.36, vol: 0.5, type: 'lowpass', f0: 1900, f1: 90 });
        crack(s, t, 0.45);
        for (let i = 0; i < 7; i++) s.noise(t + 0.09 + i * 0.05 + Math.random() * 0.04, { dur: 0.03, vol: 0.13 * (1 - i / 9), type: 'bandpass', f0: 1100 + Math.random() * 1600, q: 2.2, attack: 0.002 });
        [65.4, 77.8, 98, 138.6].forEach((f, i) => shaped(s, t + 0.02, { dur: 2.6, wave: i < 3 ? 'sawtooth' : 'triangle', f0: f, f1: f * 0.94, filter: lp(620), env: [[0.03, 0.075], [0.7, 0.045], [2.6, 0]] }));
      },
    },
    dieSlip: {
      // the last letter, not quite holding: a scrape, a tock
      play: (s, t) => {
        s.noise(t, { dur: 0.14, vol: 0.1, type: 'bandpass', f0: 700, f1: 420, q: 2.4, attack: 0.03 });
        thump(s, t + 0.12, 260, 110, 0.07, 0.2);
        s.noise(t + 0.12, { dur: 0.03, vol: 0.14, type: 'bandpass', f0: 1500, q: 1.2, attack: 0.002 });
      },
    },
    ghostUp: {
      // out it comes: a breath in, and something like a saw being bowed, a long way off
      play: (s, t) => {
        shaped(s, t, { dur: 1.3, type: 'bandpass', f0: 500, f1: 1500, q: 1.2, env: [[0.7, 0.07], [1.3, 0]] });
        [0, 0.012].forEach((at, i) => shaped(s, t + at, { dur: 1.5, wave: 'sine', f0: 392 * (1 + i * 0.006), f1: 784 * (1 + i * 0.006), env: [[0.35, 0.05], [1, 0.035], [1.5, 0]] }));
      },
    },
    ghostPerk: {
      minGap: 0.2,
      play: (s, t) => {
        s.tone(t, { type: 'sine', f0: 660, f1: 1180, dur: 0.16, vol: 0.09, attack: 0.02 });
        s.tone(t + 0.1, { type: 'sine', f0: 990, f1: 1480, dur: 0.2, vol: 0.06, attack: 0.02 });
      },
    },
    ghostWave: {
      minGap: 0.2,
      play: (s, t) => {
        s.tone(t, { type: 'sine', f0: 880, f1: 660, dur: 0.18, vol: 0.08, attack: 0.02 });
        s.tone(t + 0.15, { type: 'sine', f0: 700, f1: 480, dur: 0.26, vol: 0.07, attack: 0.02 });
      },
    },
    ghostIn: {
      // back down into you
      play: (s, t) => {
        s.tone(t, { type: 'sine', f0: 1400, f1: 240, dur: 0.34, vol: 0.12, attack: 0.02 });
        whoosh(s, t, 2400, 420, 0.34, 0.5, 1.1, 0.06);
        thump(s, t + 0.31, 160, 60, 0.14, 0.35);
      },
    },
    ghostOff: {
      // off it goes
      play: (s, t) => {
        shaped(s, t, { dur: 1.3, wave: 'sine', f0: 620, f1: 1240, env: [[0.2, 0.05], [1.3, 0]] });
        shaped(s, t, { dur: 1.2, type: 'bandpass', f0: 1200, f1: 3200, q: 1.4, env: [[0.3, 0.05], [1.2, 0]] });
      },
    },
    comeBack: {
      // everything rushing back in, all at once, and stopping: you're here
      play: (s, t) => {
        shaped(s, t, { dur: 0.42, type: 'bandpass', f0: 380, f1: 4200, q: 0.8, env: [[0.36, 0.42], [0.42, 0]] });
        [392, 587.3, 784].forEach((f, i) => s.tone(t + 0.06 + i * 0.05, { type: 'triangle', f0: f, dur: 0.7 - i * 0.1, vol: 0.08 }));
        chime(s, t + 0.3, [1568, 2349], 0.7, 0.045);
      },
    },
    interrupt: {
      play: (s, t) => {
        s.tone(t, { type: 'square', f0: 300, f1: 120, dur: 0.15, vol: 0.09, filter: lp(1000) });
        s.noise(t, { dur: 0.08, vol: 0.35, type: 'bandpass', f0: 1100 });
      },
    },
    // the guard meter ran out: a glassy crack, a thud, and a sad falling whine
    guardBreak: {
      play: (s, t) => {
        hiss(s, t, 0.06, 0.6, 3500);
        [2637, 3951, 1760].forEach((f, i) => s.tone(t + i * 0.015, { type: 'triangle', f0: f, f1: f * 0.72, dur: 0.24 - i * 0.05, vol: 0.07 }));
        thump(s, t, 170, 45, 0.32, 0.5);
        whoosh(s, t + 0.03, 1800, 400, 0.26, 0.4, 1.2, 0.01);
        s.tone(t + 0.08, { type: 'square', f0: 520, f1: 190, dur: 0.3, vol: 0.04, filter: lp(1400) });
      },
    },
    // the mana shield
    shieldUp: {
      play: (s, t) => {
        whoosh(s, t, 400, 1800, 0.3, 0.65, 1, 0.08);
        s.tone(t, { type: 'sine', f0: 220, f1: 440, dur: 0.35, vol: 0.16 });
        chime(s, t + 0.1, [1318, 1760, 2637], 0.6, 0.09, 'triangle');
      },
    },
    shieldDown: {
      play: (s, t) => {
        s.tone(t, { type: 'sine', f0: 990, f1: 440, dur: 0.25, vol: 0.1 });
        crack(s, t, 0.3);
        chime(s, t + 0.04, [1760, 2349], 0.3, 0.05);
      },
    },
    shieldPing: {
      minGap: 0.05,
      play: (s, t) => {
        chime(s, t, [1975, 2960, 3950], 0.3, 0.12, 'triangle');
        crack(s, t, 0.3);
      },
    },

    // --- skills and moves ---------------------------------------------------------------------
    launchJump: {
      play: (s, t) => {
        whoosh(s, t, 350, 3000, 0.26, 0.9, 0.8, 0.02);
        s.tone(t, { type: 'square', f0: 170, f1: 560, dur: 0.17, vol: 0.06, filter: lp(1800) });
      },
    },
    groundSlam: {
      play: (s, t) => {
        thump(s, t, 95, 28, 0.65, 0.65);
        s.noise(t, { dur: 0.45, vol: 0.6, type: 'lowpass', f0: 2600, f1: 140 });
        hiss(s, t + 0.01, 0.1, 0.35, 2600);
        chime(s, t, [1046, 1568, 2349], 0.35, 0.05, 'triangle');
      },
    },
    shockwave: {
      // the fighter's kick wave: rushing air and a rumble
      play: (s, t) => {
        whoosh(s, t, 200, 1100, 0.35, 0.85, 0.7, 0.02);
        thump(s, t, 90, 40, 0.3, 0.32);
      },
    },
    swordBeam: {
      play: (s, t) => {
        hiss(s, t, 0.25, 0.55, 2000, 5500);
        s.tone(t, { type: 'sine', f0: 1500, f1: 2600, dur: 0.22, vol: 0.07 });
        chime(s, t, [3136], 0.3, 0.05, 'triangle');
      },
    },
    arrowStorm: {
      play: (s, t) => {
        for (let i = 0; i < 4; i++) s.tone(t + i * 0.08, { type: 'sine', f0: 2600 - i * 150, f1: 900, dur: 0.25, vol: 0.05 });
        hiss(s, t, 0.4, 0.2, 2500, 1200);
      },
    },
    kiBurst: {
      play: (s, t) => {
        thump(s, t, 110, 40, 0.5, 0.55);
        s.noise(t, { dur: 0.35, vol: 0.55, type: 'lowpass', f0: 2400, f1: 200 });
        [262, 392, 523].forEach((f) => s.tone(t, { type: 'sawtooth', f0: f, dur: 0.35, vol: 0.035, filter: lp(1800) }));
      },
    },
    nova: {
      play: (s, t) => {
        thump(s, t, 180, 50, 0.45, 0.45);
        hiss(s, t, 0.3, 0.4, 2500, 800);
        [523, 659, 784, 1046].forEach((f, i) => s.tone(t + i * 0.03, { type: 'sine', f0: f, dur: 0.4, vol: 0.05 }));
      },
    },
    // fighter moves
    quickKick: {
      play: (s, t) => {
        whoosh(s, t, 1300, 3600, 0.09, 0.9, 1, 0.008);
        crack(s, t + 0.04, 0.45);
        thump(s, t + 0.03, 220, 90, 0.08, 0.16);
      },
    },
    uppercut: {
      play: (s, t) => {
        whoosh(s, t, 300, 2600, 0.24, 1.4, 0.8, 0.03);
        s.tone(t, { type: 'sawtooth', f0: 140, f1: 360, dur: 0.16, vol: 0.08, filter: lp(1400) });
        thump(s, t, 120, 70, 0.12, 0.16);
      },
    },
    diveStart: {
      play: (s, t) => {
        s.tone(t, { type: 'sine', f0: 900, f1: 1700, dur: 0.06, vol: 0.09 });
        whoosh(s, t + 0.04, 2600, 500, 0.32, 0.9, 1, 0.03);
        s.tone(t + 0.05, { type: 'sine', f0: 2200, f1: 700, dur: 0.3, vol: 0.06 });
      },
    },
    diveLand: {
      play: (s, t) => {
        thump(s, t, 110, 30, 0.4, 0.62);
        s.noise(t, { dur: 0.3, vol: 0.62, type: 'lowpass', f0: 2400, f1: 150 });
        crack(s, t, 0.5);
        s.noise(t + 0.05, { dur: 0.08, vol: 0.25, type: 'bandpass', f0: 3000, q: 2 });
      },
    },
    // sword holder moves
    swordDraw: {
      play: (s, t) => {
        hiss(s, t, 0.2, 0.32, 3500, 6000);
        s.tone(t, { type: 'triangle', f0: 2600, f1: 3500, dur: 0.22, vol: 0.06, attack: 0.04 });
      },
    },
    airCut: {
      // the air split clean in half, whistling as it goes
      play: (s, t) => {
        whoosh(s, t, 700, 4200, 0.32, 1, 0.8, 0.03);
        s.tone(t, { type: 'sine', f0: 2000, f1: 800, dur: 0.4, vol: 0.08 });
        hiss(s, t + 0.05, 0.3, 0.32, 4000, 1500);
        thump(s, t, 130, 60, 0.12, 0.16);
      },
    },
    whirlwind: {
      // the spin winding up: a rising swirl
      play: (s, t) => {
        whoosh(s, t, 500, 2600, 0.6, 0.55, 1, 0.2);
        s.tone(t, { type: 'sine', f0: 380, f1: 900, dur: 0.6, vol: 0.04, attack: 0.1 });
      },
    },
    whirlCut: {
      // one turn of the whirlwind, a little higher each time round
      minGap: 0.04,
      play: (s, t, o) => {
        const p = o.pitch || 1;
        whoosh(s, t, 700 * p, 3600 * p, 0.16, 1.45, 1, 0.025);
        s.tone(t + 0.02, { type: 'triangle', f0: 2700 * p, f1: 2000 * p, dur: 0.14, vol: 0.05 });
      },
    },
    pierce: {
      // a stab: a crack, a hiss, a ringing point
      play: (s, t) => {
        crack(s, t, 0.65);
        whoosh(s, t, 2000, 5000, 0.13, 1.45, 1.2, 0.008);
        chime(s, t + 0.04, [4186, 6272], 0.25, 0.06, 'triangle');
        thump(s, t, 160, 80, 0.07, 0.14);
      },
    },
    // archer moves
    quickShot: {
      minGap: 0.03,
      play: (s, t, o) => {
        const p = o.pitch || 1;
        s.tone(t, { type: 'triangle', f0: 320 * p, f1: 220 * p, dur: 0.1, vol: 0.2 });
        crack(s, t, 0.45);
        whoosh(s, t, 2600 * p, 1300 * p, 0.09, 0.95, 1.2, 0.005);
      },
    },
    volleyUp: {
      // the twang, and a whistle climbing out of sight
      play: (s, t) => {
        s.tone(t, { type: 'triangle', f0: 280, f1: 190, dur: 0.18, vol: 0.14 });
        s.tone(t + 0.02, { type: 'sine', f0: 900, f1: 2800, dur: 0.45, vol: 0.07 });
        whoosh(s, t, 1200, 3000, 0.3, 0.55, 1, 0.02);
      },
    },
    volleyRain: {
      // a sky full of whistles coming down
      play: (s, t) => {
        for (let i = 0; i < 7; i++) s.tone(t + i * 0.045, { type: 'sine', f0: 3000 - i * 80, f1: 1100, dur: 0.3, vol: 0.045 });
        hiss(s, t, 0.5, 0.3, 2500, 1200);
      },
    },
    windCharge: {
      // a howl building up round you
      play: (s, t) => {
        whoosh(s, t, 300, 1800, 0.95, 0.8, 1.2, 0.5);
        s.tone(t, { type: 'sine', f0: 260, f1: 720, dur: 0.95, vol: 0.05, attack: 0.4 });
        s.tone(t + 0.2, { type: 'triangle', f0: 520, f1: 1440, dur: 0.75, vol: 0.025, attack: 0.3 });
      },
    },
    windFull: {
      // charged: the wind locks in with a high whistle
      play: (s, t) => {
        chime(s, t, [1568, 2349, 3136], 0.4, 0.09);
        whoosh(s, t, 1800, 900, 0.2, 0.45, 2, 0.01);
      },
    },
    windRelease: {
      // the big one: a gust, a whistle, the twang and a thump in your chest
      play: (s, t, o) => {
        const k = o.power || 0;
        whoosh(s, t, 2400, 400, 0.5 + k * 0.2, 1, 0.7, 0.015);
        s.tone(t, { type: 'sine', f0: 1500, f1: 2600, dur: 0.3, vol: 0.08 });
        s.tone(t, { type: 'triangle', f0: 240, f1: 150, dur: 0.22, vol: 0.15 });
        thump(s, t, 110, 45, 0.25, 0.32 + k * 0.15);
        hiss(s, t + 0.05, 0.4, 0.32, 3000, 900);
      },
    },
    windHit: {
      // a gust hitting home
      minGap: 0.03,
      play: (s, t) => {
        whoosh(s, t, 2600, 300, 0.35, 1, 0.8, 0.008);
        thump(s, t, 140, 50, 0.2, 0.42);
        s.tone(t, { type: 'sine', f0: 2200, f1: 500, dur: 0.3, vol: 0.06 });
      },
    },
    windFade: { play: (s, t) => whoosh(s, t, 1200, 300, 0.4, 0.5, 0.8, 0.02) },
    powerShot: {
      // a heavy twang and a golden ring
      play: (s, t) => {
        s.tone(t, { type: 'triangle', f0: 230, f1: 150, dur: 0.28, vol: 0.18 });
        chime(s, t + 0.02, [1568, 2093, 3136], 0.5, 0.1);
        whoosh(s, t, 2000, 700, 0.25, 0.65, 1, 0.01);
        thump(s, t, 120, 50, 0.2, 0.28);
      },
    },
    // mage moves
    blastCharge: {
      // a hum climbing
      play: (s, t) => {
        s.tone(t, { type: 'sawtooth', f0: 110, f1: 240, dur: 0.42, vol: 0.1, attack: 0.3, filter: lp(1000) });
        s.tone(t, { type: 'sine', f0: 440, f1: 990, dur: 0.42, vol: 0.06, attack: 0.25 });
        whoosh(s, t, 500, 2600, 0.42, 0.45, 2, 0.35);
      },
    },
    blastFire: {
      // a huge crackling beam and a boom
      play: (s, t) => {
        s.tone(t, { type: 'square', f0: 1100, f1: 120, dur: 0.36, vol: 0.11, filter: lp(3000) });
        hiss(s, t, 0.4, 0.65, 1800, 600);
        thump(s, t, 140, 35, 0.45, 0.6);
        s.tone(t, { type: 'sawtooth', f0: 330, f1: 80, dur: 0.4, vol: 0.07, filter: lp(1600) });
      },
    },
    summon: {
      // a rising arpeggio and a shimmer
      play: (s, t) => {
        [523, 659, 784, 1046].forEach((f, i) => s.tone(t + i * 0.06, { type: 'triangle', f0: f, dur: 0.45, vol: 0.08 }));
        hiss(s, t, 0.5, 0.18, 5000);
        thump(s, t, 220, 110, 0.2, 0.12);
      },
    },
    turretFire: {
      // fire: a roaring crackle
      minGap: 0.03,
      play: (s, t) => {
        s.noise(t, { dur: 0.18, vol: 1, type: 'bandpass', f0: 1400, f1: 500, q: 1 });
        s.tone(t, { type: 'sawtooth', f0: 240, f1: 90, dur: 0.14, vol: 0.1, filter: lp(1500) });
        crack(s, t + 0.04, 0.28);
      },
    },
    turretIce: {
      // ice: a crystal zing
      minGap: 0.03,
      play: (s, t) => {
        chime(s, t, [2637, 3520, 5274], 0.3, 0.11);
        hiss(s, t, 0.12, 0.35, 5000);
      },
    },
    turretSpark: {
      // lightning: zzzt
      minGap: 0.03,
      play: (s, t) => {
        s.tone(t, { type: 'square', f0: 120, f1: 90, dur: 0.18, vol: 0.09, filter: lp(5000) });
        hiss(s, t, 0.18, 0.5, 3500);
        crack(s, t + 0.06, 0.32);
        crack(s, t + 0.11, 0.26);
      },
    },
    staffSlam: {
      // the staff hitting the floor, and the magic going out along it
      play: (s, t) => {
        thump(s, t, 110, 32, 0.4, 0.55);
        s.noise(t, { dur: 0.22, vol: 0.55, type: 'lowpass', f0: 1800, f1: 200 });
        chime(s, t + 0.02, [523, 784, 1046], 0.4, 0.07, 'triangle');
        crack(s, t, 0.32);
      },
    },
    moveReady: { minGap: 0.1, play: (s, t) => chime(s, t, [1568, 2349], 0.3, 0.1) },
    // status effects landing on something
    stun: {
      // a bonk and cartoon stars
      play: (s, t) => {
        thump(s, t, 420, 200, 0.11, 0.42);
        s.tone(t + 0.05, { type: 'triangle', f0: 2093, f1: 2637, dur: 0.12, vol: 0.11 });
        s.tone(t + 0.17, { type: 'triangle', f0: 2637, f1: 2093, dur: 0.12, vol: 0.11 });
      },
    },
    shock: {
      // electric buzz with crackles
      play: (s, t) => {
        s.tone(t, { type: 'sawtooth', f0: 75, dur: 0.3, vol: 0.11, filter: { type: 'bandpass', freq: 1400, q: 1 } });
        hiss(s, t, 0.28, 0.42, 3000);
        for (let i = 0; i < 3; i++) crack(s, t + 0.05 + i * 0.07, 0.26);
      },
    },
    confuse: {
      // a wobbly slide whistle
      play: (s, t) => {
        s.tone(t, { type: 'sine', f0: 400, f1: 900, dur: 0.14, vol: 0.09 });
        s.tone(t + 0.14, { type: 'sine', f0: 900, f1: 350, dur: 0.18, vol: 0.09 });
        s.tone(t + 0.32, { type: 'sine', f0: 350, f1: 700, dur: 0.14, vol: 0.07 });
      },
    },
    burn: {
      // catching fire: a whoosh and crackles
      play: (s, t) => {
        whoosh(s, t, 900, 300, 0.45, 0.7, 0.8, 0.05);
        for (let i = 0; i < 4; i++) crack(s, t + 0.05 + i * 0.08, 0.15);
      },
    },
    freeze: {
      // frosting over: an icy crackle
      play: (s, t) => {
        hiss(s, t, 0.25, 0.42, 4500);
        chime(s, t, [2793, 3729, 4978], 0.35, 0.07, 'triangle');
        crack(s, t + 0.03, 0.22);
      },
    },

    // --- the dummy --------------------------------------------------------------------------
    dummyWarn: {
      play: (s, t) => {
        s.tone(t, { type: 'square', f0: 880, dur: 0.08, vol: 0.08, filter: lp(3000) });
        s.tone(t + 0.13, { type: 'square', f0: 880, dur: 0.08, vol: 0.08, filter: lp(3000) });
      },
    },
    dummyPunch: {
      play: (s, t) => {
        whoosh(s, t, 400, 1600, 0.14, 0.7, 1, 0.02);
        s.tone(t, { type: 'square', f0: 140, f1: 60, dur: 0.1, vol: 0.09, filter: lp(600) });
      },
    },
    dummyCharge: { play: (s, t) => s.tone(t, { type: 'sine', f0: 200, f1: 1300, dur: 0.5, vol: 0.08, attack: 0.05 }) },
    dummyShoot: {
      play: (s, t) => {
        s.tone(t, { type: 'square', f0: 950, f1: 220, dur: 0.15, vol: 0.09, filter: lp(2400) });
        hiss(s, t, 0.08, 0.32, 2000);
      },
    },
    orbHit: {
      play: (s, t) => {
        thump(s, t, 600, 200, 0.15, 0.2);
        s.noise(t, { dur: 0.1, vol: 0.4, type: 'bandpass', f0: 1400 });
      },
    },
    orbPop: { minGap: 0.04, play: (s, t) => whoosh(s, t, 1600, 500, 0.12, 0.45, 1, 0.005) },
    // launched: the spring lets go with a boing
    dummyLaunch: {
      play: (s, t) => {
        s.tone(t, { type: 'triangle', f0: 190, f1: 760, dur: 0.22, vol: 0.13 });
        s.tone(t + 0.05, { type: 'triangle', f0: 300, f1: 980, dur: 0.2, vol: 0.07 });
        whoosh(s, t, 900, 2400, 0.12, 0.35, 1.2, 0.01);
      },
    },
    dummyLand: {
      minGap: 0.05,
      play: (s, t, o) => {
        thump(s, t, o.hard ? 140 : 170, 50, 0.2, o.hard ? 0.4 : 0.26);
        s.noise(t, { dur: 0.1, vol: 0.4, type: 'lowpass', f0: 1400, f1: 300 });
        s.tone(t, { type: 'triangle', f0: 1318, f1: 1100, dur: 0.12, vol: 0.04 });
      },
    },
    // --- the breakout: guards ------------------------------------------------------------------
    rifleShot: {
      // a hard crack, a punch, and the corridor throwing it back
      minGap: 0.04,
      play: (s, t, o) => {
        const p = o.pitch || 1;
        crack(s, t, 0.75);
        thump(s, t, 190 * p, 48, 0.18, 0.6);
        s.noise(t, { dur: 0.12, vol: 0.65, type: 'lowpass', f0: 4200 * p, f1: 500 });
        s.noise(t + 0.03, { dur: 0.42, vol: 0.18, type: 'bandpass', f0: 1300, f1: 260, q: 0.9 });
        s.tone(t + 0.05, { type: 'triangle', f0: 2400, f1: 1900, dur: 0.03, vol: 0.05 });
      },
    },
    aimRaise: {
      // the rifle coming up to the shoulder: cloth, then a click
      play: (s, t) => {
        s.noise(t, { dur: 0.12, vol: 0.6, type: 'bandpass', f0: 900, f1: 2200, q: 1.2, attack: 0.03 });
        s.tone(t + 0.1, { type: 'triangle', f0: 1700, f1: 1500, dur: 0.025, vol: 0.14 });
      },
    },
    laserLock: {
      // locked on: two sharp, urgent beeps
      play: (s, t) => {
        s.tone(t, { type: 'square', f0: 1760, dur: 0.045, vol: 0.2, filter: lp(4200) });
        s.tone(t + 0.06, { type: 'square', f0: 2349, dur: 0.07, vol: 0.2, filter: lp(4200) });
      },
    },
    reload: {
      // magazine out, a new one slapped in, the bolt racked
      play: (s, t) => {
        s.noise(t + 0.1, { dur: 0.03, vol: 0.4, type: 'bandpass', f0: 2600, q: 3 });
        s.noise(t + 0.16, { dur: 0.12, vol: 0.22, type: 'bandpass', f0: 1200, f1: 2200, q: 2 });
        thump(s, t + 0.42, 300, 140, 0.05, 0.3);
        s.noise(t + 0.42, { dur: 0.04, vol: 0.4, type: 'bandpass', f0: 1800, q: 2.5 });
        s.noise(t + 0.62, { dur: 0.03, vol: 0.45, type: 'bandpass', f0: 3200, q: 3 });
        s.noise(t + 0.7, { dur: 0.04, vol: 0.45, type: 'bandpass', f0: 2400, q: 3 });
      },
    },
    rifleBashWind: { play: (s, t) => whoosh(s, t, 1500, 500, 0.15, 0.95, 1, 0.02) },
    rifleBash: {
      // the butt swung through, with a grunt behind it
      play: (s, t) => {
        whoosh(s, t, 500, 2200, 0.16, 1.1, 0.8, 0.02);
        s.tone(t, { type: 'square', f0: 130, f1: 90, dur: 0.09, vol: 0.09, filter: lp(900) });
        thump(s, t + 0.03, 170, 80, 0.08, 0.2);
      },
    },
    guardAlert: {
      // "eh!?": a startled rising squawk and a ping
      play: (s, t) => {
        s.tone(t, { type: 'sawtooth', f0: 210, f1: 470, dur: 0.1, vol: 0.22, filter: lp(1600) });
        s.tone(t + 0.04, { type: 'triangle', f0: 1760, f1: 1975, dur: 0.14, vol: 0.18 });
        s.tone(t + 0.04, { type: 'sine', f0: 3520, dur: 0.1, vol: 0.06 });
      },
    },
    guardHurt: {
      minGap: 0.08,
      play: (s, t, o) => {
        const p = o.pitch || 1;
        s.tone(t, { type: 'square', f0: 150 * p, f1: 95 * p, dur: 0.1, vol: 0.26, filter: lp(950) });
        s.noise(t, { dur: 0.05, vol: 0.4, type: 'lowpass', f0: 1200 });
      },
    },
    guardDown: {
      // a body hitting the floor, and a long groan
      play: (s, t, o) => {
        const p = o.pitch || 1;
        s.tone(t, { type: 'sawtooth', f0: 150 * p, f1: 70 * p, dur: 0.45, vol: 0.05, filter: lp(700), attack: 0.03 });
        thump(s, t + 0.28, 150, 45, 0.3, 0.3);
        s.noise(t + 0.28, { dur: 0.18, vol: 0.25, type: 'lowpass', f0: 1400, f1: 200 });
      },
    },
    bodyLand: {
      minGap: 0.05,
      play: (s, t, o) => {
        thump(s, t, 170, 50, 0.2, o.hard ? 0.58 : 0.45);
        s.noise(t, { dur: 0.1, vol: 0.4, type: 'lowpass', f0: 1500, f1: 250 });
        s.noise(t + 0.02, { dur: 0.08, vol: 0.15, type: 'bandpass', f0: 2600, q: 2 }); // the rifle rattling
      },
    },
    guardLaunch: {
      play: (s, t) => {
        whoosh(s, t, 500, 2400, 0.2, 1.2, 0.9, 0.02);
        s.tone(t, { type: 'square', f0: 300, f1: 640, dur: 0.11, vol: 0.09, filter: lp(1600) });
      },
    },
    vanish: {
      play: (s, t) => {
        s.noise(t, { dur: 0.26, vol: 0.5, type: 'lowpass', f0: 1500, f1: 300, attack: 0.02 });
        s.tone(t, { type: 'sine', f0: 620, f1: 220, dur: 0.12, vol: 0.1 });
      },
    },
    ricochet: {
      // "pting"
      minGap: 0.03,
      play: (s, t, o) => {
        const p = o.pitch || 1;
        crack(s, t, 0.45);
        s.tone(t, { type: 'sine', f0: 3300 * p, f1: 1300 * p, dur: 0.24, vol: 0.14 });
        s.tone(t, { type: 'triangle', f0: 4600 * p, f1: 2200 * p, dur: 0.12, vol: 0.045 });
      },
    },
    bulletHurt: {
      play: (s, t) => {
        thump(s, t, 230, 70, 0.1, 0.48);
        s.noise(t, { dur: 0.07, vol: 0.55, type: 'lowpass', f0: 3000, f1: 400 });
        crack(s, t, 0.3);
      },
    },
    bulletHit: {
      // your deflected bullet finding its way home
      play: (s, t) => {
        crack(s, t, 0.5);
        thump(s, t, 260, 90, 0.1, 0.45);
        s.tone(t, { type: 'triangle', f0: 1600, f1: 1250, dur: 0.12, vol: 0.07 });
      },
    },
    // --- the breakout: robots -----------------------------------------------------------------
    robotVoice: {
      minGap: 0.03,
      play: (s, t, o) => {
        const f = o.pitch || 260;
        s.tone(t, { type: 'square', f0: f, f1: f * 1.04, dur: 0.05, vol: 0.11, filter: lp(2400) });
        s.tone(t, { type: 'sawtooth', f0: f * 1.5, f1: f * 1.45, dur: 0.05, vol: 0.05, filter: lp(3000) });
      },
    },
    robotBoot: {
      // powering up: a sweep, a relay, three notes
      play: (s, t, o) => {
        const k = o.quick ? 0.5 : 1;
        s.noise(t, { dur: 0.02, vol: 0.4, type: 'bandpass', f0: 2200, q: 3 });
        s.tone(t, { type: 'sine', f0: 120, f1: 900, dur: 0.6 * k, vol: 0.13, attack: 0.05 });
        s.tone(t, { type: 'sawtooth', f0: 60, f1: 180, dur: 0.6 * k, vol: 0.05, filter: lp(700) });
        [330, 494, 659].forEach((f, i) => s.tone(t + (0.3 + i * 0.08) * k, { type: 'square', f0: f, dur: 0.07, vol: 0.055, filter: lp(2600) }));
      },
    },
    robotAlert: {
      // beep-boop, and a servo turning to face you
      play: (s, t) => {
        s.tone(t, { type: 'square', f0: 1250, dur: 0.07, vol: 0.12, filter: lp(3200) });
        s.tone(t + 0.09, { type: 'square', f0: 830, dur: 0.1, vol: 0.12, filter: lp(3200) });
        s.tone(t + 0.04, { type: 'sawtooth', f0: 300, f1: 620, dur: 0.2, vol: 0.07, filter: lp(1200) });
      },
    },
    robotWindup: {
      // the clamp charging: a climbing electric whine with crackle
      play: (s, t) => {
        s.tone(t, { type: 'sine', f0: 200, f1: 1500, dur: 0.46, vol: 0.12, attack: 0.03 });
        s.tone(t, { type: 'sawtooth', f0: 140, f1: 230, dur: 0.4, vol: 0.05, filter: lp(900) });
        for (let i = 0; i < 4; i++) s.noise(t + 0.08 + i * 0.09, { dur: 0.025, vol: 0.32, type: 'highpass', f0: 4200 });
      },
    },
    robotStrike: {
      // pneumatic lunge: hiss, whoosh, a spit of electricity
      play: (s, t) => {
        whoosh(s, t, 300, 2300, 0.15, 1.1, 0.8, 0.01);
        hiss(s, t, 0.1, 0.4, 3600);
        s.tone(t, { type: 'square', f0: 1900, f1: 300, dur: 0.08, vol: 0.08, filter: lp(4000) });
      },
    },
    robotZap: {
      // the stun clamp landing: a fat electric buzz
      play: (s, t) => {
        s.tone(t, { type: 'sawtooth', f0: 92, f1: 88, dur: 0.22, vol: 0.12, filter: lp(2400) });
        s.tone(t, { type: 'square', f0: 184, f1: 176, dur: 0.22, vol: 0.05, filter: lp(3000) });
        for (let i = 0; i < 5; i++) s.noise(t + i * 0.04, { dur: 0.02, vol: 0.45, type: 'highpass', f0: 3000 });
        crack(s, t, 0.5);
      },
    },
    robotRev: {
      // revving up in place: an engine climbing, the treads chewing the floor
      play: (s, t) => {
        s.tone(t, { type: 'sawtooth', f0: 60, f1: 280, dur: 0.72, vol: 0.1, filter: lp(900), attack: 0.05 });
        s.tone(t, { type: 'square', f0: 120, f1: 560, dur: 0.72, vol: 0.04, filter: lp(1400), attack: 0.05 });
        s.noise(t, { dur: 0.72, vol: 0.3, type: 'lowpass', f0: 300, f1: 1100, attack: 0.1 });
      },
    },
    robotCharge: {
      play: (s, t) => {
        s.tone(t, { type: 'sawtooth', f0: 280, f1: 210, dur: 0.45, vol: 0.09, filter: lp(1100) });
        s.noise(t, { dur: 0.5, vol: 0.55, type: 'bandpass', f0: 700, f1: 320, q: 0.8 });
        whoosh(s, t, 400, 1800, 0.25, 0.6, 0.8, 0.02);
      },
    },
    robotSlam: {
      // it rams you: a heavy crunch and a clang
      play: (s, t) => {
        thump(s, t, 140, 40, 0.25, 0.62);
        crack(s, t, 0.5);
        s.noise(t, { dur: 0.12, vol: 0.5, type: 'lowpass', f0: 2600, f1: 300 });
        s.tone(t, { type: 'triangle', f0: 820, f1: 640, dur: 0.22, vol: 0.08 });
        s.tone(t, { type: 'triangle', f0: 1230, f1: 1100, dur: 0.18, vol: 0.04 });
      },
    },
    robotSkid: {
      play: (s, t) => {
        s.noise(t, { dur: 0.36, vol: 0.8, type: 'bandpass', f0: 2600, f1: 1700, q: 6 });
        s.tone(t, { type: 'square', f0: 920, f1: 680, dur: 0.3, vol: 0.07, filter: lp(2200) });
      },
    },
    robotClank: {
      // shrugging off a light hit
      minGap: 0.05,
      play: (s, t) => {
        s.tone(t, { type: 'triangle', f0: 2300, f1: 1950, dur: 0.09, vol: 0.2 });
        s.tone(t, { type: 'sine', f0: 3400, dur: 0.07, vol: 0.08 });
        crack(s, t, 0.45);
      },
    },
    robotHurt: {
      minGap: 0.06,
      play: (s, t) => {
        s.tone(t, { type: 'square', f0: 950, f1: 380, dur: 0.11, vol: 0.13, filter: lp(2600) });
        s.noise(t, { dur: 0.06, vol: 0.5, type: 'highpass', f0: 3200 });
      },
    },
    robotDying: {
      // sputtering out: a falling tone, crackles, a stutter
      play: (s, t) => {
        s.tone(t, { type: 'square', f0: 640, f1: 70, dur: 0.62, vol: 0.07, filter: lp(2000) });
        for (let i = 0; i < 6; i++) s.noise(t + Math.random() * 0.55, { dur: 0.03, vol: 0.4, type: 'highpass', f0: 3600 });
        for (let i = 0; i < 3; i++) s.tone(t + 0.1 + i * 0.13, { type: 'square', f0: 1100 - i * 220, dur: 0.04, vol: 0.05, filter: lp(3000) });
      },
    },
    robotExplode: {
      play: (s, t) => {
        thump(s, t, 110, 30, 0.6, 0.72);
        s.noise(t, { dur: 0.7, vol: 0.72, type: 'lowpass', f0: 3200, f1: 140 });
        crack(s, t, 0.65);
        hiss(s, t + 0.02, 0.3, 0.3, 2400);
        for (let i = 0; i < 5; i++) s.tone(t + 0.1 + Math.random() * 0.45, { type: 'triangle', f0: 2000 + Math.random() * 2000, dur: 0.06, vol: 0.035 });
      },
    },
    robotLaunch: {
      play: (s, t) => {
        whoosh(s, t, 400, 2000, 0.2, 1.2, 0.9, 0.02);
        s.tone(t, { type: 'triangle', f0: 700, f1: 1250, dur: 0.12, vol: 0.1 });
        s.noise(t, { dur: 0.05, vol: 0.4, type: 'bandpass', f0: 2600, q: 3 });
      },
    },
    robotLand: {
      minGap: 0.05,
      play: (s, t, o) => {
        thump(s, t, 120, 40, 0.25, o.hard ? 0.65 : 0.52);
        s.noise(t, { dur: 0.15, vol: 0.5, type: 'lowpass', f0: 1600, f1: 200 });
        s.tone(t, { type: 'triangle', f0: 900, f1: 700, dur: 0.16, vol: 0.06 });
      },
    },
    scrapBounce: { minGap: 0.05, play: (s, t) => s.tone(t, { type: 'triangle', f0: 1700 + Math.random() * 900, f1: 1400, dur: 0.05, vol: 0.13 }) },
    robotHop: {
      // a pneumatic kick off the floor to get over something
      play: (s, t) => {
        s.noise(t, { dur: 0.12, vol: 0.55, type: 'bandpass', f0: 2400, f1: 900, q: 1.5 });
        thump(s, t, 160, 80, 0.08, 0.4);
        s.tone(t + 0.02, { type: 'square', f0: 420, f1: 700, dur: 0.06, vol: 0.04, filter: lp(2000) });
      },
    },
    // --- the breakout: the door and the facility -----------------------------------------------
    doorHit: {
      // a huge hollow bong that gets lower and rattlier as the door gives
      minGap: 0.03,
      play: (s, t, o) => {
        const st = o.stage || 0;
        thump(s, t, 130 - st * 12, 45, 0.35, o.heavy ? 0.66 : 0.55);
        s.noise(t, { dur: 0.2, vol: 0.55, type: 'lowpass', f0: 2200, f1: 300 });
        s.tone(t, { type: 'triangle', f0: 520 - st * 45, f1: (520 - st * 45) * 0.97, dur: 0.55, vol: 0.06 });
        s.tone(t, { type: 'triangle', f0: 1310 - st * 90, dur: 0.3, vol: 0.03 });
        s.noise(t + 0.04, { dur: 0.1 + st * 0.06, vol: 0.12 + st * 0.06, type: 'bandpass', f0: 3000, q: 4 });
      },
    },
    doorCrunch: {
      // metal bending
      play: (s, t) => {
        s.tone(t, { type: 'sawtooth', f0: 170, f1: 85, dur: 0.32, vol: 0.09, filter: lp(1200) });
        s.noise(t, { dur: 0.32, vol: 0.45, type: 'bandpass', f0: 1600, f1: 500, q: 2 });
        crack(s, t, 0.5);
      },
    },
    doorBreak: {
      // the door gives: a boom, metal screaming, bits raining down
      play: (s, t) => {
        thump(s, t, 100, 28, 0.8, 0.78);
        s.noise(t, { dur: 0.9, vol: 0.78, type: 'lowpass', f0: 3600, f1: 120 });
        crack(s, t, 0.7);
        s.tone(t + 0.02, { type: 'sawtooth', f0: 950, f1: 280, dur: 0.5, vol: 0.07, filter: lp(2600) });
        hiss(s, t + 0.05, 0.4, 0.3, 2600);
        for (let i = 0; i < 8; i++) s.tone(t + 0.12 + Math.random() * 0.6, { type: 'triangle', f0: 1600 + Math.random() * 2600, dur: 0.06, vol: 0.035 });
      },
    },
    doorLand: {
      // the slab slamming down flat, and ringing
      play: (s, t) => {
        thump(s, t, 92, 30, 0.5, 0.72);
        s.noise(t, { dur: 0.4, vol: 0.62, type: 'lowpass', f0: 1800, f1: 150 });
        crack(s, t, 0.45);
        s.tone(t, { type: 'triangle', f0: 310, f1: 290, dur: 0.7, vol: 0.06 });
        s.tone(t, { type: 'triangle', f0: 745, f1: 720, dur: 0.5, vol: 0.03 });
      },
    },
    alarm: {
      // the klaxon: three long falling whoops
      play: (s, t) => {
        for (let i = 0; i < 3; i++) {
          s.tone(t + i * 0.62, { type: 'sawtooth', f0: 620, f1: 380, dur: 0.5, vol: 0.1, filter: lp(1700), attack: 0.03 });
          s.tone(t + i * 0.62, { type: 'square', f0: 310, f1: 190, dur: 0.5, vol: 0.045, filter: lp(1200), attack: 0.03 });
        }
      },
    },
    paChime: {
      // ding... dong
      play: (s, t) => {
        s.tone(t, { type: 'triangle', f0: 1318, dur: 0.55, vol: 0.08 });
        s.tone(t, { type: 'sine', f0: 2636, dur: 0.3, vol: 0.02 });
        s.tone(t + 0.24, { type: 'triangle', f0: 1046, dur: 0.7, vol: 0.08 });
        s.tone(t + 0.24, { type: 'sine', f0: 2093, dur: 0.35, vol: 0.02 });
      },
    },
    gateUnlock: {
      play: (s, t) => {
        thump(s, t, 170, 70, 0.12, 0.4);
        s.noise(t, { dur: 0.06, vol: 0.35, type: 'bandpass', f0: 1500, q: 2 });
        s.tone(t + 0.08, { type: 'square', f0: 784, dur: 0.06, vol: 0.06, filter: lp(3000) });
        s.tone(t + 0.15, { type: 'square', f0: 1175, dur: 0.1, vol: 0.06, filter: lp(3000) });
      },
    },
    blastUnlock: {
      // three heavy bolts sliding back, and a deep horn
      play: (s, t) => {
        for (let i = 0; i < 3; i++) {
          thump(s, t + i * 0.18, 150, 55, 0.14, 0.45);
          s.noise(t + i * 0.18, { dur: 0.07, vol: 0.4, type: 'bandpass', f0: 1200, q: 2 });
        }
        s.tone(t + 0.55, { type: 'sawtooth', f0: 110, dur: 0.9, vol: 0.08, filter: lp(600), attack: 0.08 });
        s.tone(t + 0.55, { type: 'sawtooth', f0: 165, dur: 0.9, vol: 0.04, filter: lp(700), attack: 0.08 });
      },
    },
    gateOpen: {
      // hydraulics: a hiss, a rumble going up, a clunk at the top
      play: (s, t) => {
        s.noise(t, { dur: 0.35, vol: 0.36, type: 'bandpass', f0: 500, f1: 1600, q: 1, attack: 0.04 });
        s.tone(t, { type: 'sawtooth', f0: 70, f1: 95, dur: 1.15, vol: 0.085, filter: lp(420), attack: 0.1 });
        s.noise(t, { dur: 1.15, vol: 0.22, type: 'lowpass', f0: 500, attack: 0.1 });
        thump(s, t + 1.15, 160, 60, 0.15, 0.42);
      },
    },
    blastOpen: {
      // something enormous grinding upward, with steam
      play: (s, t) => {
        s.tone(t, { type: 'sawtooth', f0: 45, f1: 62, dur: 2.7, vol: 0.12, filter: lp(320), attack: 0.3 });
        s.noise(t, { dur: 2.7, vol: 0.45, type: 'lowpass', f0: 420, attack: 0.3 });
        hiss(s, t, 0.9, 0.3, 2800);
        for (let i = 0; i < 5; i++) thump(s, t + 0.3 + i * 0.5, 120, 55, 0.14, 0.35);
        thump(s, t + 2.7, 110, 40, 0.3, 0.55);
      },
    },
    sectionClear: {
      // all clear: a bright little run up
      play: (s, t) => {
        [523, 659, 784, 1046].forEach((f, i) => s.tone(t + i * 0.07, { type: 'triangle', f0: f, dur: 0.26, vol: 0.075 }));
        s.tone(t + 0.28, { type: 'square', f0: 1046, dur: 0.32, vol: 0.035, filter: lp(3000) });
        for (let i = 0; i < 4; i++) s.tone(t + 0.3 + i * 0.05, { type: 'sine', f0: 2400 + Math.random() * 2000, dur: 0.08, vol: 0.025 });
      },
    },
    hallwayReveal: {
      // the hallway: a slow, huge swell, wind, and a shimmer far off
      play: (s, t) => {
        s.tone(t, { type: 'sine', f0: 55, f1: 50, dur: 3.2, vol: 0.28, attack: 1.1 });
        s.tone(t, { type: 'sawtooth', f0: 82, dur: 3, vol: 0.055, filter: lp(500), attack: 1 });
        s.noise(t, { dur: 3.2, vol: 0.2, type: 'bandpass', f0: 300, f1: 650, q: 0.7, attack: 1 });
        [1318, 1760, 2637].forEach((f, i) => s.tone(t + 1 + i * 0.25, { type: 'triangle', f0: f, dur: 1.8, vol: 0.035 }));
      },
    },
    // --- progress + menus ---------------------------------------------------------------------
    xpGain: {
      // experience for a takedown: a bright double ping
      play: (s, t) => {
        s.tone(t, { type: 'triangle', f0: 1175, dur: 0.12, vol: 0.1 });
        s.tone(t + 0.06, { type: 'triangle', f0: 1760, dur: 0.24, vol: 0.1 });
        s.tone(t + 0.06, { type: 'sine', f0: 3520, dur: 0.12, vol: 0.035 });
      },
    },
    levelUp: {
      play: (s, t) => {
        [523, 659, 784, 1046].forEach((f, i) => s.tone(t + i * 0.08, { type: 'square', f0: f, dur: 0.16, vol: 0.06, filter: lp(3200) }));
        s.tone(t + 0.32, { type: 'triangle', f0: 1568, dur: 0.5, vol: 0.05 });
        for (let i = 0; i < 6; i++) s.tone(t + 0.3 + i * 0.05, { type: 'sine', f0: 2000 + Math.random() * 2500, dur: 0.1, vol: 0.02 });
      },
    },
    learn: {
      play: (s, t) => {
        s.tone(t, { type: 'triangle', f0: 880, dur: 0.18, vol: 0.06 });
        s.tone(t + 0.07, { type: 'triangle', f0: 1320, dur: 0.3, vol: 0.05 });
        s.noise(t, { dur: 0.25, vol: 0.04, type: 'highpass', f0: 5000 });
      },
    },
    learnBig: {
      play: (s, t) => {
        [440, 660, 880, 1320].forEach((f, i) => s.tone(t + i * 0.06, { type: 'triangle', f0: f, dur: 0.4, vol: 0.05 }));
        s.tone(t, { type: 'sine', f0: 110, f1: 55, dur: 0.4, vol: 0.2 });
      },
    },
    treeComplete: {
      // the whole tree: a boom, a run up the scale, a big held chord, sparkles raining down
      play: (s, t) => {
        thump(s, t, 95, 40, 0.6, 0.5);
        s.noise(t, { dur: 0.9, vol: 0.12, type: 'highpass', f0: 6000, attack: 0.04 });
        [392, 494, 587, 784, 988, 1175].forEach((f, i) => s.tone(t + i * 0.055, { type: 'square', f0: f, dur: 0.14, vol: 0.055, filter: lp(3600) }));
        const c = t + 0.36;
        [784, 988, 1175, 1568].forEach((f, i) => s.tone(c, { type: 'triangle', f0: f, dur: 1.1 - i * 0.15, vol: 0.07 - i * 0.01 }));
        s.tone(c, { type: 'square', f0: 392, dur: 0.6, vol: 0.04, filter: lp(1800) });
        chime(s, c, [2349, 3136, 4699], 0.9, 0.06);
        for (let i = 0; i < 10; i++) s.tone(c + 0.05 + i * 0.07, { type: 'sine', f0: 2200 + Math.random() * 3000, dur: 0.12, vol: 0.025 });
      },
    },
    pickup: {
      play: (s, t) => {
        s.tone(t, { type: 'square', f0: 660, dur: 0.06, vol: 0.05, filter: lp(3000) });
        s.tone(t + 0.07, { type: 'square', f0: 990, dur: 0.12, vol: 0.05, filter: lp(3000) });
      },
    },
    equip: {
      play: (s, t) => {
        s.noise(t, { dur: 0.1, vol: 0.07, type: 'bandpass', f0: 1100, f1: 2200, q: 1 });
        s.tone(t + 0.08, { type: 'square', f0: 520, f1: 780, dur: 0.06, vol: 0.04, filter: lp(2400) });
      },
    },
    unequip: {
      play: (s, t) => {
        s.noise(t, { dur: 0.1, vol: 0.06, type: 'bandpass', f0: 2200, f1: 1000, q: 1 });
        s.tone(t + 0.06, { type: 'square', f0: 700, f1: 460, dur: 0.06, vol: 0.035, filter: lp(2400) });
      },
    },
    inventoryOpen: { play: (s, t) => s.noise(t, { dur: 0.18, vol: 0.06, type: 'bandpass', f0: 800, f1: 2600, q: 1.5, attack: 0.04 }) },
    treeOpen: {
      play: (s, t) => {
        s.noise(t, { dur: 0.35, vol: 0.06, type: 'bandpass', f0: 400, f1: 2000, q: 1, attack: 0.1 });
        s.tone(t + 0.15, { type: 'sine', f0: 1320, dur: 0.35, vol: 0.03 });
      },
    },
    consoleBeep: {
      play: (s, t) => {
        s.tone(t, { type: 'square', f0: 1200, dur: 0.05, vol: 0.04, filter: lp(3000) });
        s.tone(t + 0.06, { type: 'square', f0: 1600, dur: 0.06, vol: 0.04, filter: lp(3000) });
      },
    },
    locked: {
      play: (s, t) => {
        for (let i = 0; i < 3; i++) s.noise(t + i * 0.07, { dur: 0.05, vol: 0.08, type: 'bandpass', f0: 900 + i * 100, q: 2 });
      },
    },
    goo: {
      play: (s, t) => {
        s.noise(t, { dur: 0.2, vol: 0.08, type: 'lowpass', f0: 500, f1: 180 });
        s.tone(t, { type: 'sine', f0: 220, f1: 140, dur: 0.18, vol: 0.06 });
      },
    },
    // --- the facility -----------------------------------------------------------------------
    flicker: {
      minGap: 0.06,
      play: (s, t, o) => {
        s.tone(t, { type: 'sawtooth', f0: 118 * (o.pitch || 1), dur: 0.09, vol: 0.03, filter: lp(900) });
        s.noise(t, { dur: 0.05, vol: 0.03, type: 'highpass', f0: 5000 });
      },
    },
    zap: {
      minGap: 0.08,
      play: (s, t, o) => {
        s.noise(t, { dur: 0.06, vol: 0.06, type: 'highpass', f0: 3000 });
        s.tone(t, { type: 'square', f0: 3000 * (o.pitch || 1), f1: 800, dur: 0.04, vol: 0.025, filter: lp(5000) });
      },
    },
    // --- the main room, the vent ---------------------------------------------------------------
    lightsOn: {
      // a big breaker thrown: a clunk, then the tubes buzzing up
      play: (s, t) => {
        thump(s, t, 120, 50, 0.22, 0.5);
        s.noise(t, { dur: 0.05, vol: 0.5, type: 'bandpass', f0: 1800, q: 2 });
        s.tone(t + 0.06, { type: 'sawtooth', f0: 60, f1: 120, dur: 0.5, vol: 0.06, filter: lp(900), attack: 0.1 });
        s.noise(t + 0.06, { dur: 0.4, vol: 0.06, type: 'highpass', f0: 5000, attack: 0.08 });
      },
    },
    ventRattle: {
      // something in the vent: a fast tinny rattle
      play: (s, t) => {
        for (let i = 0; i < 9; i++) {
          const k = t + i * 0.045 + Math.random() * 0.015;
          s.noise(k, { dur: 0.025, vol: 0.32 - i * 0.025, type: 'bandpass', f0: 2600 + Math.random() * 900, q: 4 });
          s.tone(k, { type: 'triangle', f0: 1400 + Math.random() * 500, dur: 0.03, vol: 0.05 });
        }
      },
    },
    ventHit: {
      minGap: 0.04,
      play: (s, t, o) => {
        crack(s, t, 0.5);
        thump(s, t, 260, 120, 0.08, o.heavy ? 0.5 : 0.38);
        s.tone(t, { type: 'triangle', f0: 1180, f1: 1100, dur: 0.22, vol: 0.09 });
        s.tone(t, { type: 'triangle', f0: 2950, f1: 2800, dur: 0.12, vol: 0.04 });
      },
    },
    ventBend: {
      // sheet metal bending: a short groan and a pop
      play: (s, t) => {
        s.tone(t, { type: 'sawtooth', f0: 420, f1: 260, dur: 0.22, vol: 0.08, filter: lp(1800) });
        s.noise(t + 0.18, { dur: 0.04, vol: 0.45, type: 'bandpass', f0: 2400, q: 3 });
      },
    },
    ventBreak: {
      // the cover pops off: a bang, a ringing clang, screws pinging away
      play: (s, t) => {
        thump(s, t, 180, 60, 0.25, 0.6);
        crack(s, t, 0.7);
        s.noise(t, { dur: 0.3, vol: 0.5, type: 'lowpass', f0: 4000, f1: 400 });
        s.tone(t, { type: 'triangle', f0: 880, f1: 850, dur: 0.6, vol: 0.09 });
        s.tone(t, { type: 'triangle', f0: 2210, f1: 2150, dur: 0.4, vol: 0.05 });
        for (let i = 0; i < 3; i++) s.tone(t + 0.15 + i * 0.11, { type: 'sine', f0: 3300 - i * 300, f1: 2200, dur: 0.12, vol: 0.06 });
      },
    },
    ventCrawl: {
      // knees and hands on sheet metal: bonk, bonk
      minGap: 0.1,
      play: (s, t) => {
        thump(s, t, 210, 110, 0.07, 0.3);
        s.noise(t, { dur: 0.05, vol: 0.12, type: 'bandpass', f0: 1500, q: 2 });
        thump(s, t + 0.16, 190, 100, 0.06, 0.22);
      },
    },
    // --- koa's facility recall ----------------------------------------------------------------
    recallCharge: {
      // the light coming down: a rising shimmer
      play: (s, t) => {
        s.tone(t, { type: 'sine', f0: 330, f1: 990, dur: 0.65, vol: 0.12, attack: 0.08 });
        s.tone(t, { type: 'triangle', f0: 660, f1: 1980, dur: 0.6, vol: 0.05, attack: 0.1 });
        s.noise(t, { dur: 0.6, vol: 0.12, type: 'bandpass', f0: 2000, f1: 6000, q: 1.5, attack: 0.2 });
      },
    },
    recallArrive: {
      // ...and the drop: a whump and a bright chord
      play: (s, t) => {
        thump(s, t, 160, 50, 0.25, 0.45);
        s.noise(t, { dur: 0.25, vol: 0.3, type: 'lowpass', f0: 3000, f1: 300 });
        chime(s, t + 0.04, [1318, 1976, 2637], 0.6, 0.1, 'triangle');
      },
    },
    recallGet: {
      // got it: a little fanfare
      play: (s, t) => {
        [784, 988, 1175, 1568].forEach((f, i) => s.tone(t + i * 0.09, { type: 'square', f0: f, dur: 0.16, vol: 0.06, filter: lp(3400) }));
        s.tone(t + 0.36, { type: 'triangle', f0: 1568, dur: 0.6, vol: 0.08 });
        s.tone(t + 0.36, { type: 'triangle', f0: 2349, dur: 0.5, vol: 0.04 });
        for (let i = 0; i < 6; i++) s.tone(t + 0.36 + i * 0.05, { type: 'sine', f0: 2400 + Math.random() * 2400, dur: 0.1, vol: 0.025 });
      },
    },
    // --- koa's room ---------------------------------------------------------------------------
    ductCreak: {
      // the duct floor giving under you: a long, low metal groan
      play: (s, t, o) => {
        const p = o.pitch || 1;
        s.tone(t, { type: 'sawtooth', f0: 150 * p, f1: 95 * p, dur: 0.9, vol: 0.12, filter: lp(900), attack: 0.08 });
        s.tone(t, { type: 'sawtooth', f0: 302 * p, f1: 180 * p, dur: 0.8, vol: 0.04, filter: lp(1400), attack: 0.1 });
        s.noise(t + 0.1, { dur: 0.7, vol: 0.08, type: 'bandpass', f0: 600, f1: 300, q: 2, attack: 0.1 });
      },
    },
    ductBreak: {
      // ...and giving way: metal tearing, a bang
      play: (s, t) => {
        s.tone(t, { type: 'sawtooth', f0: 900, f1: 200, dur: 0.35, vol: 0.12, filter: lp(3000) });
        s.noise(t, { dur: 0.3, vol: 0.5, type: 'bandpass', f0: 3000, f1: 800, q: 1.2 });
        thump(s, t + 0.08, 140, 45, 0.4, 0.62);
        crack(s, t + 0.08, 0.6);
        s.noise(t + 0.08, { dur: 0.6, vol: 0.4, type: 'lowpass', f0: 2500, f1: 200 });
      },
    },
    ceilingRattle: {
      // something coming down through the ductwork overhead: muffled bangs, getting closer
      play: (s, t) => {
        for (let i = 0; i < 6; i++) {
          const k = t + i * 0.19 + Math.random() * 0.05;
          thump(s, k, 150 + i * 10, 60, 0.12, 0.12 + i * 0.05);
          s.noise(k, { dur: 0.06, vol: 0.05 + i * 0.03, type: 'lowpass', f0: 900 });
        }
      },
    },
    ceilingCrash: {
      // through the ceiling: a huge crash, a grate clattering, dust
      play: (s, t) => {
        thump(s, t, 110, 30, 0.7, 0.8);
        crack(s, t, 0.8);
        s.noise(t, { dur: 0.8, vol: 0.7, type: 'lowpass', f0: 4200, f1: 150 });
        s.tone(t + 0.02, { type: 'triangle', f0: 760, f1: 700, dur: 0.6, vol: 0.07 });
        hiss(s, t + 0.1, 0.5, 0.18, 2400);
        for (let i = 0; i < 7; i++) s.tone(t + 0.15 + Math.random() * 0.5, { type: 'triangle', f0: 1400 + Math.random() * 2400, dur: 0.05, vol: 0.04 });
      },
    },
    bodySlam: {
      // you, landing flat on the floor from a long way up
      play: (s, t) => {
        thump(s, t, 130, 40, 0.35, 0.7);
        s.noise(t, { dur: 0.2, vol: 0.45, type: 'lowpass', f0: 1600, f1: 200 });
      },
    },
    koaThump: {
      // koa sitting down, very suddenly
      play: (s, t) => {
        thump(s, t, 170, 60, 0.18, 0.5);
        s.noise(t, { dur: 0.1, vol: 0.3, type: 'lowpass', f0: 1400, f1: 300 });
      },
    },
    koaCharge: {
      // power gathering in his hands: a rising hum with crackle on it
      play: (s, t, o) => {
        const d = o.dur || 2.2;
        s.tone(t, { type: 'sawtooth', f0: 70, f1: 210, dur: d, vol: 0.09, filter: lp(800), attack: 0.4 });
        s.tone(t, { type: 'sine', f0: 140, f1: 420, dur: d, vol: 0.12, attack: 0.4 });
        s.noise(t, { dur: d, vol: 0.12, type: 'bandpass', f0: 800, f1: 3200, q: 1.4, attack: 0.5 });
        for (let i = 0; i < 10; i++) s.noise(t + 0.4 + Math.random() * (d - 0.5), { dur: 0.03, vol: 0.2, type: 'highpass', f0: 3500 });
      },
    },
    koaBlast: {
      // the blast: a deep boom, a roar, a rush of air
      play: (s, t) => {
        thump(s, t, 90, 25, 0.9, 0.85);
        crack(s, t, 0.8);
        s.noise(t, { dur: 1.1, vol: 0.7, type: 'lowpass', f0: 5000, f1: 200 });
        s.tone(t, { type: 'sawtooth', f0: 220, f1: 55, dur: 0.8, vol: 0.12, filter: lp(1600) });
        whoosh(s, t + 0.1, 400, 3000, 0.9, 0.5, 0.7, 0.05);
      },
    },
    launchUp: {
      // you, rocketing up and out through the ceiling
      play: (s, t) => {
        whoosh(s, t, 300, 4000, 0.7, 0.75, 0.8, 0.02);
        s.tone(t, { type: 'sine', f0: 200, f1: 900, dur: 0.6, vol: 0.12 });
        thump(s, t + 0.3, 120, 40, 0.3, 0.45);
        crack(s, t + 0.3, 0.5);
      },
    },
    cutIn: {
      // a hard cut to a picture: a swipe and a soft thud
      play: (s, t) => {
        whoosh(s, t, 2400, 600, 0.12, 0.4, 0.9, 0.01);
        thump(s, t + 0.04, 160, 70, 0.12, 0.35);
      },
    },
    watchAlarm: {
      // a digital watch going off: two bursts of four sharp beeps (the light on it flashes with them)
      play: (s, t) => {
        for (let g = 0; g < 2; g++) {
          for (let k = 0; k < 4; k++) {
            const at = t + g * 0.75 + k * 0.13;
            s.tone(at, { type: 'square', f0: 3150, dur: 0.07, vol: 0.22, filter: lp(7000) });
            s.tone(at, { type: 'sine', f0: 6300, dur: 0.05, vol: 0.06 });
          }
        }
      },
    },
    dramaHit: {
      // a shout landing: a deep boom, a crack, and an anime-style "dun" ringing under it
      play: (s, t) => {
        thump(s, t, 120, 35, 0.5, 0.75);
        crack(s, t, 0.6);
        s.noise(t, { dur: 0.35, vol: 0.45, type: 'lowpass', f0: 3000, f1: 200 });
        s.tone(t, { type: 'sawtooth', f0: 98, f1: 92, dur: 0.7, vol: 0.12, filter: lp(900) });
        s.tone(t, { type: 'square', f0: 196, f1: 190, dur: 0.45, vol: 0.05, filter: lp(1400) });
      },
    },
    dramaScratch: {
      // the record scratch, loud enough to cut through a scene
      play: (s, t) => {
        s.noise(t, { dur: 0.11, vol: 0.7, type: 'bandpass', f0: 500, f1: 3200, q: 4 });
        s.noise(t + 0.11, { dur: 0.18, vol: 0.7, type: 'bandpass', f0: 3200, f1: 300, q: 4 });
        s.tone(t, { type: 'sawtooth', f0: 200, f1: 700, dur: 0.11, vol: 0.16, filter: lp(4000) });
        s.tone(t + 0.11, { type: 'sawtooth', f0: 700, f1: 90, dur: 0.2, vol: 0.16, filter: lp(4000) });
      },
    },
    awkwardCricket: {
      // ...the silence after someone says something they shouldn't have
      play: (s, t) => {
        for (let k = 0; k < 2; k++) for (let j = 0; j < 4; j++) {
          s.tone(t + k * 0.36 + j * 0.04, { type: 'sine', f0: 4400, dur: 0.03, vol: 0.2, attack: 0.002 });
          s.tone(t + k * 0.36 + j * 0.04, { type: 'triangle', f0: 2200, dur: 0.03, vol: 0.06, attack: 0.002 });
        }
      },
    },
    dramaSting: {
      // a villain's sting: a low, sour chord swelling up with a rumble under it
      play: (s, t) => {
        [65.4, 69.3, 98, 138.6].forEach((f, i) => s.tone(t + i * 0.02, { type: 'sawtooth', f0: f, f1: f * 0.98, dur: 1.4, vol: 0.07, filter: lp(1100), attack: 0.03 }));
        thump(s, t, 80, 30, 0.6, 0.55);
        s.noise(t, { dur: 1.2, vol: 0.18, type: 'lowpass', f0: 600, f1: 150, attack: 0.05 });
        s.tone(t + 0.05, { type: 'triangle', f0: 1046, f1: 980, dur: 0.6, vol: 0.04 });
      },
    },
    riftTear: {
      // a blackrift tearing open: a low rip and a hum underneath
      play: (s, t) => {
        s.noise(t, { dur: 0.5, vol: 0.4, type: 'bandpass', f0: 300, f1: 1800, q: 1.5, attack: 0.02 });
        s.tone(t, { type: 'sawtooth', f0: 55, f1: 48, dur: 1.2, vol: 0.08, filter: lp(500), attack: 0.1 });
        s.tone(t, { type: 'sine', f0: 880, f1: 120, dur: 0.4, vol: 0.06 });
      },
    },
    // --- after koa: the red, and the desert ---------------------------------------------------
    nebulaRise: {
      // carried up through the red: a roar of rising air that keeps building, a deep rumble under
      // it, a whine climbing with you, far-off glints - and at four seconds it stops dead (a cut to black)
      play: (s, t, o) => {
        const d = o.dur || 4;
        // every layer swells the whole way, then drops to nothing in its last 40 ms
        const env = (a, b, c) => [[0.3, a], [d * 0.6, b], [d - 0.04, c], [d, 0]];
        shaped(s, t, { dur: d, type: 'bandpass', f0: 240, f1: 1500, q: 0.7, env: env(0.4, 0.55, 0.75) });
        shaped(s, t, { dur: d, type: 'highpass', f0: 3200, f1: 5200, q: 0.5, env: env(0.03, 0.07, 0.14) });
        shaped(s, t, { dur: d, wave: 'sawtooth', f0: 46, f1: 72, filter: lp(320), env: env(0.2, 0.26, 0.32) });
        shaped(s, t, { dur: d, wave: 'sine', f0: 170, f1: 780, env: env(0.04, 0.08, 0.14) });
        shaped(s, t, { dur: d, wave: 'sine', f0: 220, f1: 262, env: env(0.05, 0.06, 0.07) });
        shaped(s, t, { dur: d, wave: 'sine', f0: 311, f1: 370, env: env(0.04, 0.05, 0.06) });
        for (let i = 0; i < 18; i++) {
          const at = 0.25 + Math.random() * (d - 0.6);
          s.tone(t + at, { type: 'triangle', f0: 1700 + Math.random() * 2600, dur: Math.min(0.14, d - at - 0.02), vol: 0.05, attack: 0.002 });
        }
      },
    },
    desertBlast: {
      // the red blast setting you down in the desert: a crack, a boom you feel, the air torn open,
      // a fizz of red light going out, you hitting the ground, and thrown sand raining back down
      play: (s, t) => {
        crack(s, t, 0.9);
        thump(s, t, 110, 22, 1.3, 0.95);
        s.noise(t, { dur: 1.4, vol: 0.8, type: 'lowpass', f0: 6000, f1: 160 });
        s.tone(t, { type: 'sawtooth', f0: 320, f1: 40, dur: 0.9, vol: 0.14, filter: lp(1800) });
        for (let i = 0; i < 9; i++) s.noise(t + 0.03 + Math.random() * 0.5, { dur: 0.035, vol: 0.3, type: 'highpass', f0: 3800 });
        thump(s, t + 0.16, 150, 50, 0.25, 0.5);
        s.noise(t + 0.3, { dur: 1.7, vol: 0.24, type: 'bandpass', f0: 3000, f1: 900, q: 0.5, attack: 0.25 });
      },
    },
    sandThud: {
      // dropping back flat in the sand: a soft, heavy thump and a puff of it
      play: (s, t) => {
        thump(s, t, 150, 52, 0.22, 0.55);
        s.noise(t, { dur: 0.3, vol: 0.42, type: 'bandpass', f0: 1800, f1: 560, q: 0.6 });
        hiss(s, t + 0.04, 0.28, 0.12, 3200);
      },
    },
    sunGlare: {
      // the sun, full in the face: a white-hot shimmer swelling up, bright bells in it, a sharp breath
      play: (s, t) => {
        s.noise(t, { dur: 0.9, vol: 0.2, type: 'highpass', f0: 4200, f1: 7000, attack: 0.14 });
        chime(s, t + 0.04, [1568, 2349, 3136], 1.0, 0.14);
        s.tone(t, { type: 'sine', f0: 880, f1: 1760, dur: 0.5, vol: 0.08, attack: 0.08 });
        s.noise(t + 0.02, { dur: 0.32, vol: 0.14, type: 'bandpass', f0: 1600, f1: 700, q: 1.3, attack: 0.04 });
      },
    },
    sandScrape: {
      // hands and elbows digging into sand
      play: (s, t) => {
        s.noise(t, { dur: 0.3, vol: 0.34, type: 'bandpass', f0: 2300, f1: 1300, q: 0.8, attack: 0.08 });
        s.noise(t + 0.22, { dur: 0.26, vol: 0.28, type: 'bandpass', f0: 1900, f1: 1100, q: 0.8, attack: 0.07 });
      },
    },
    sandStep: {
      // a foot going into sand: a short dry crunch (nothing like the facility's floor)
      minGap: 0.08,
      play: (s, t) => {
        s.noise(t, { dur: 0.1, vol: 0.55, type: 'bandpass', f0: 950, f1: 400, q: 0.7, attack: 0.012 });
        hiss(s, t, 0.07, 0.11, 3600);
        thump(s, t, 92, 56, 0.05, 0.05);
      },
    },
    sandLand: {
      play: (s, t, o) => {
        thump(s, t, o.hard ? 110 : 130, 42, o.hard ? 0.2 : 0.14, o.hard ? 0.4 : 0.24);
        s.noise(t, { dur: o.hard ? 0.3 : 0.18, vol: o.hard ? 0.5 : 0.3, type: 'bandpass', f0: 1500, f1: 420, q: 0.6 });
        hiss(s, t + 0.02, o.hard ? 0.3 : 0.16, 0.13, 3000);
      },
    },
    maskRummage: {
      // going through a pocket: cloth, three times
      play: (s, t) => {
        [0, 0.15, 0.3].forEach((at, i) => s.noise(t + at, { dur: 0.11, vol: 0.42, type: 'bandpass', f0: 1500 + i * 350, f1: 900 + i * 200, q: 1.1, attack: 0.03 }));
      },
    },
    maskClink: {
      // old iron coming out into the light: a dull clink with a rusty ring to it
      play: (s, t) => {
        crack(s, t, 0.3);
        s.tone(t, { type: 'triangle', f0: 2140, f1: 2060, dur: 0.3, vol: 0.28, attack: 0.002 });
        s.tone(t, { type: 'sine', f0: 3370, f1: 3300, dur: 0.2, vol: 0.12, attack: 0.002 });
        s.tone(t, { type: 'square', f0: 610, f1: 560, dur: 0.08, vol: 0.1, filter: lp(2400) });
      },
    },
    maskOn: {
      // pressed onto your face: a flat iron clank, and the air going out from under it
      play: (s, t) => {
        thump(s, t, 230, 105, 0.1, 0.45);
        crack(s, t, 0.35);
        s.tone(t, { type: 'square', f0: 640, f1: 540, dur: 0.13, vol: 0.14, filter: lp(2600) });
        s.tone(t, { type: 'triangle', f0: 1490, f1: 1440, dur: 0.24, vol: 0.12, attack: 0.002 });
        s.noise(t + 0.1, { dur: 0.32, vol: 0.22, type: 'bandpass', f0: 2700, f1: 900, q: 1.5, attack: 0.04 });
      },
    },
    maskStrap: {
      // the strap pulled tight: a ratchet clicking up, old leather creaking, a snap
      play: (s, t) => {
        for (let k = 0; k < 5; k++) s.tone(t + k * 0.05, { type: 'square', f0: 900 + k * 150, dur: 0.022, vol: 0.2, attack: 0.001, filter: lp(4200) });
        s.tone(t, { type: 'sawtooth', f0: 170, f1: 250, dur: 0.26, vol: 0.08, filter: lp(900), attack: 0.03 });
        crack(s, t + 0.27, 0.4);
        thump(s, t + 0.27, 300, 150, 0.05, 0.2);
      },
    },
    areaReveal: {
      // somewhere new: a low, warm gong with the fifth over it, air opening out, two far glints
      play: (s, t) => {
        chime(s, t, [196, 294, 392], 1.7, 0.2);
        s.tone(t, { type: 'triangle', f0: 98, f1: 96, dur: 1.9, vol: 0.2, attack: 0.02 });
        s.noise(t, { dur: 1.0, vol: 0.14, type: 'bandpass', f0: 500, f1: 2600, q: 0.6, attack: 0.35 });
        s.tone(t + 0.5, { type: 'sine', f0: 1568, dur: 0.5, vol: 0.05 });
        s.tone(t + 0.72, { type: 'sine', f0: 2093, dur: 0.6, vol: 0.04 });
      },
    },
    tumble: {
      // a tumbleweed touching down: dry twigs
      minGap: 0.1,
      play: (s, t) => {
        s.noise(t, { dur: 0.07, vol: 0.42, type: 'bandpass', f0: 2800, q: 2.2 });
        s.noise(t + 0.03, { dur: 0.06, vol: 0.3, type: 'bandpass', f0: 4200, q: 3 });
      },
    },
    // --- the desert's creatures (each its own voice) ---------------------------------------------
    mummyGroan: { gain: 0.7,
      // a long, dry moan out of a wrapped-up throat
      minGap: 0.4,
      play: (s, t) => {
        shaped(s, t, { dur: 0.9, wave: 'sawtooth', f0: 92, f1: 68, filter: lp(520), env: [[0.12, 0.22], [0.6, 0.2], [0.9, 0]] });
        shaped(s, t, { dur: 0.9, wave: 'sawtooth', f0: 95, f1: 70, filter: lp(380), env: [[0.15, 0.12], [0.6, 0.1], [0.9, 0]] });
        shaped(s, t, { dur: 0.85, type: 'bandpass', f0: 420, f1: 300, q: 1.2, env: [[0.1, 0.18], [0.5, 0.14], [0.85, 0]] });
      },
    },
    mummyGrab: {
      // lunging in, arms out: a heavy cloth whoosh with the wraps flapping
      play: (s, t) => {
        whoosh(s, t, 220, 900, 0.3, 0.55, 0.7, 0.03);
        [0.04, 0.1, 0.17].forEach((at) => s.noise(t + at, { dur: 0.05, vol: 0.3, type: 'bandpass', f0: 1700, q: 1.6 }));
        thump(s, t + 0.2, 120, 60, 0.12, 0.3);
      },
    },
    mummyLash: {
      // a bandage flicked out like a whip: a rising whistle and a crack at the end
      play: (s, t) => {
        whoosh(s, t, 500, 3200, 0.16, 0.45, 1.2, 0.02);
        crack(s, t + 0.15, 0.8);
        s.tone(t + 0.15, { type: 'square', f0: 1800, f1: 900, dur: 0.05, vol: 0.12, filter: lp(5000) });
      },
    },
    mummyHurt: {
      // dry and dusty: a thump with old dust coming off it
      play: (s, t) => {
        thump(s, t, 150, 70, 0.14, 0.4);
        s.noise(t, { dur: 0.22, vol: 0.32, type: 'bandpass', f0: 1100, f1: 500, q: 0.8 });
        s.tone(t + 0.03, { type: 'sawtooth', f0: 120, f1: 90, dur: 0.18, vol: 0.08, filter: lp(600) });
      },
    },
    mummyDie: {
      // a wail sinking away while it all crumbles to dust
      play: (s, t) => {
        shaped(s, t, { dur: 1.1, wave: 'sawtooth', f0: 230, f1: 55, filter: lp(900), env: [[0.05, 0.2], [0.7, 0.14], [1.1, 0]] });
        for (let i = 0; i < 6; i++) s.noise(t + 0.25 + i * 0.09, { dur: 0.12, vol: 0.32 - i * 0.03, type: 'lowpass', f0: 1600, f1: 300 });
        s.noise(t + 0.3, { dur: 0.9, vol: 0.22, type: 'bandpass', f0: 2400, f1: 700, q: 0.6, attack: 0.15 });
      },
    },
    cactusCreak: {
      // a cactus waking up: a woody creak and a squeak
      minGap: 0.3,
      play: (s, t) => {
        s.tone(t, { type: 'square', f0: 170, f1: 130, dur: 0.32, vol: 0.12, filter: lp(900), attack: 0.03 });
        s.tone(t + 0.22, { type: 'triangle', f0: 880, f1: 1320, dur: 0.12, vol: 0.14 });
        s.noise(t, { dur: 0.3, vol: 0.18, type: 'bandpass', f0: 600, q: 3, attack: 0.04 });
      },
    },
    cactusPuff: {
      // swelling up, every spine standing on end
      play: (s, t) => {
        s.noise(t, { dur: 0.55, vol: 0.3, type: 'bandpass', f0: 260, f1: 1500, q: 1.4, attack: 0.2 });
        s.tone(t, { type: 'triangle', f0: 110, f1: 280, dur: 0.55, vol: 0.18, attack: 0.15 });
        for (let i = 0; i < 4; i++) s.tone(t + 0.3 + i * 0.05, { type: 'square', f0: 2600 + i * 300, dur: 0.02, vol: 0.06, attack: 0.001 });
      },
    },
    needleShot: {
      // three needles let fly: sharp little thwips
      play: (s, t) => {
        for (let i = 0; i < 3; i++) {
          s.noise(t + i * 0.035, { dur: 0.06, vol: 0.4, type: 'highpass', f0: 3200, f1: 1800, attack: 0.002 });
          s.tone(t + i * 0.035, { type: 'triangle', f0: 1700 - i * 150, f1: 900, dur: 0.06, vol: 0.12 });
        }
      },
    },
    needleHit: { gain: 2.5,
      play: (s, t) => {
        s.noise(t, { dur: 0.05, vol: 0.35, type: 'highpass', f0: 2600 });
        s.tone(t, { type: 'square', f0: 900, f1: 600, dur: 0.04, vol: 0.08, filter: lp(3000) });
      },
    },
    cactusSwing: {
      // a fat, prickly arm swung round
      play: (s, t) => {
        whoosh(s, t, 700, 260, 0.26, 0.6, 0.8, 0.04);
        s.noise(t + 0.05, { dur: 0.15, vol: 0.12, type: 'highpass', f0: 4000 });
      },
    },
    cactusHurt: {
      // a squelch: it's mostly water in there
      play: (s, t) => {
        s.noise(t, { dur: 0.16, vol: 0.38, type: 'bandpass', f0: 1000, f1: 380, q: 1.6 });
        s.tone(t, { type: 'sine', f0: 320, f1: 160, dur: 0.14, vol: 0.2 });
        thump(s, t, 140, 80, 0.08, 0.2);
      },
    },
    cactusDie: { gain: 0.45,
      // the trunk cracks, it goes over, and splits on the sand
      play: (s, t) => {
        crack(s, t, 0.7);
        s.noise(t, { dur: 0.3, vol: 0.3, type: 'bandpass', f0: 800, f1: 300, q: 1 });
        thump(s, t + 0.32, 110, 40, 0.3, 0.6);
        s.noise(t + 0.32, { dur: 0.3, vol: 0.4, type: 'bandpass', f0: 1200, f1: 400, q: 0.8 });
        s.tone(t + 0.34, { type: 'sine', f0: 260, f1: 110, dur: 0.2, vol: 0.18 });
      },
    },
    scorpionChitter: {
      // a clicking chitter: it's seen you
      minGap: 0.3,
      play: (s, t) => {
        for (let i = 0; i < 9; i++) s.tone(t + i * 0.028, { type: 'square', f0: 2300 + (i % 3) * 400, dur: 0.012, vol: 0.18, attack: 0.001, filter: lp(6000) });
        s.noise(t, { dur: 0.26, vol: 0.12, type: 'highpass', f0: 5000 });
      },
    },
    scorpionSnap: {
      // pincers shutting: two hard clicks
      play: (s, t) => {
        crack(s, t, 0.55);
        crack(s, t + 0.06, 0.45);
        s.tone(t, { type: 'square', f0: 1400, f1: 1100, dur: 0.05, vol: 0.12, filter: lp(4000) });
      },
    },
    scorpionSting: {
      // the tail coming over: a quick stab of air and a hiss
      play: (s, t) => {
        whoosh(s, t, 900, 4000, 0.12, 0.5, 1.4, 0.01);
        hiss(s, t + 0.08, 0.2, 0.2, 5200);
        s.tone(t + 0.1, { type: 'triangle', f0: 1600, f1: 2400, dur: 0.06, vol: 0.1 });
      },
    },
    scorpionHurt: { gain: 2,
      // its shell cracking
      play: (s, t) => {
        crack(s, t, 0.6);
        s.noise(t, { dur: 0.1, vol: 0.3, type: 'bandpass', f0: 2200, f1: 1200, q: 2 });
        s.tone(t, { type: 'square', f0: 620, f1: 420, dur: 0.06, vol: 0.1, filter: lp(2500) });
      },
    },
    scorpionDie: {
      // a crunch, a few dying clicks, a last hiss
      play: (s, t) => {
        crack(s, t, 0.8);
        s.noise(t, { dur: 0.2, vol: 0.35, type: 'bandpass', f0: 1800, f1: 700, q: 1.2 });
        for (let i = 0; i < 5; i++) s.tone(t + 0.15 + i * 0.07 + i * i * 0.01, { type: 'square', f0: 2000 - i * 200, dur: 0.012, vol: 0.14 - i * 0.02, attack: 0.001 });
        hiss(s, t + 0.2, 0.4, 0.12, 4000);
      },
    },
    falconScreech: {
      // a hawk's cry: high, harsh, falling away
      minGap: 0.3,
      play: (s, t) => {
        shaped(s, t, { dur: 0.62, wave: 'sawtooth', f0: 2900, f1: 1700, filter: { type: 'bandpass', freq: 2600 }, env: [[0.03, 0.2], [0.4, 0.14], [0.62, 0]] });
        shaped(s, t, { dur: 0.62, wave: 'square', f0: 2950, f1: 1750, filter: { type: 'bandpass', freq: 3200 }, env: [[0.03, 0.08], [0.4, 0.05], [0.62, 0]] });
        s.noise(t, { dur: 0.5, vol: 0.14, type: 'bandpass', f0: 3500, f1: 2000, q: 2, attack: 0.02 });
      },
    },
    falconDive: {
      // tucked in and falling: a whistle dropping in pitch, and the air tearing past
      play: (s, t) => {
        s.tone(t, { type: 'sine', f0: 1500, f1: 520, dur: 0.6, vol: 0.14, attack: 0.05 });
        whoosh(s, t, 600, 2600, 0.55, 0.45, 0.8, 0.08);
      },
    },
    falconClaw: {
      // talons raking past
      play: (s, t) => {
        s.noise(t, { dur: 0.09, vol: 0.5, type: 'highpass', f0: 2800, f1: 1600, attack: 0.002 });
        s.noise(t + 0.05, { dur: 0.08, vol: 0.4, type: 'highpass', f0: 3200, f1: 1800, attack: 0.002 });
        thump(s, t, 200, 110, 0.06, 0.2);
      },
    },
    falconHurt: {
      // a squawk and a burst of feathers
      play: (s, t) => {
        s.tone(t, { type: 'square', f0: 980, f1: 700, dur: 0.12, vol: 0.18, filter: lp(3000) });
        s.noise(t + 0.02, { dur: 0.2, vol: 0.3, type: 'highpass', f0: 3000, f1: 1500 });
      },
    },
    falconDie: {
      // a last squawk, feathers, and it hits the ground
      play: (s, t) => {
        s.tone(t, { type: 'square', f0: 1100, f1: 500, dur: 0.24, vol: 0.18, filter: lp(3000) });
        s.noise(t, { dur: 0.4, vol: 0.32, type: 'highpass', f0: 2600, f1: 1200 });
        thump(s, t + 0.35, 160, 70, 0.12, 0.3);
      },
    },
    wormRumble: { gain: 0.3,
      // something big moving under the sand
      minGap: 0.5,
      play: (s, t) => {
        shaped(s, t, { dur: 0.9, wave: 'sawtooth', f0: 44, f1: 52, filter: lp(160), env: [[0.2, 0.5], [0.6, 0.5], [0.9, 0]] });
        s.noise(t, { dur: 0.9, vol: 0.4, type: 'lowpass', f0: 240, f1: 160, attack: 0.2 });
        for (let i = 0; i < 4; i++) s.noise(t + 0.1 + i * 0.18, { dur: 0.08, vol: 0.12, type: 'bandpass', f0: 1500, q: 1.4 });
      },
    },
    wormBurst: { gain: 0.7,
      // it comes up: the ground blowing apart, and a roar out of the hole
      play: (s, t) => {
        thump(s, t, 95, 30, 0.7, 0.9);
        crack(s, t, 0.8);
        s.noise(t, { dur: 0.9, vol: 0.7, type: 'lowpass', f0: 4500, f1: 220 });
        shaped(s, t + 0.08, { dur: 0.8, wave: 'sawtooth', f0: 140, f1: 80, filter: lp(800), env: [[0.08, 0.24], [0.5, 0.18], [0.8, 0]] });
        shaped(s, t + 0.08, { dur: 0.8, wave: 'sawtooth', f0: 147, f1: 84, filter: lp(600), env: [[0.08, 0.14], [0.5, 0.1], [0.8, 0]] });
        s.noise(t + 0.25, { dur: 1.2, vol: 0.2, type: 'bandpass', f0: 2800, f1: 800, q: 0.5, attack: 0.2 });
      },
    },
    wormBite: {
      // rings of teeth shutting: a wet chomp
      play: (s, t) => {
        thump(s, t, 180, 60, 0.12, 0.6);
        crack(s, t + 0.02, 0.6);
        s.noise(t + 0.02, { dur: 0.18, vol: 0.38, type: 'bandpass', f0: 900, f1: 400, q: 1.2 });
        thump(s, t + 0.09, 140, 60, 0.1, 0.35);
      },
    },
    wormHurt: {
      // a gurgling roar through the sand
      play: (s, t) => {
        s.tone(t, { type: 'sawtooth', f0: 170, f1: 110, dur: 0.28, vol: 0.18, filter: lp(700) });
        s.noise(t, { dur: 0.24, vol: 0.32, type: 'bandpass', f0: 600, f1: 300, q: 1.6 });
        thump(s, t, 110, 60, 0.12, 0.3);
      },
    },
    wormDive: { gain: 0.55,
      // back under: sand pouring in after it
      play: (s, t) => {
        whoosh(s, t, 1600, 200, 0.5, 0.55, 0.6, 0.05);
        thump(s, t + 0.35, 90, 40, 0.3, 0.45);
        s.noise(t + 0.35, { dur: 0.5, vol: 0.3, type: 'bandpass', f0: 1800, f1: 600, q: 0.6 });
      },
    },
    wormDie: { gain: 0.35,
      // a long screech, and the whole thing coming down into the sand
      play: (s, t) => {
        shaped(s, t, { dur: 1.3, wave: 'sawtooth', f0: 520, f1: 70, filter: lp(1400), env: [[0.05, 0.22], [0.9, 0.16], [1.3, 0]] });
        thump(s, t + 0.7, 80, 28, 0.8, 0.85);
        s.noise(t + 0.7, { dur: 1.2, vol: 0.55, type: 'lowpass', f0: 3000, f1: 200 });
      },
    },
    crabClick: { gain: 2,
      // claws clicking (it's noticed you)
      minGap: 0.3,
      play: (s, t) => {
        for (let i = 0; i < 4; i++) s.tone(t + i * 0.05, { type: 'square', f0: 3000 + (i % 2) * 600, dur: 0.012, vol: 0.18, attack: 0.001, filter: lp(7000) });
      },
    },
    crabPinch: {
      // a pinch: snip-snip
      play: (s, t) => {
        crack(s, t, 0.5);
        s.tone(t, { type: 'square', f0: 2200, f1: 1600, dur: 0.035, vol: 0.12, filter: lp(6000) });
        crack(s, t + 0.07, 0.4);
      },
    },
    crabHurt: { gain: 3.5,
      play: (s, t) => {
        s.tone(t, { type: 'square', f0: 1500, f1: 900, dur: 0.05, vol: 0.14, filter: lp(4000) });
        s.noise(t, { dur: 0.08, vol: 0.3, type: 'bandpass', f0: 2600, q: 2 });
      },
    },
    crabDie: {
      // a crack, and a bubble on its way up
      play: (s, t) => {
        crack(s, t, 0.6);
        s.tone(t + 0.08, { type: 'sine', f0: 300, f1: 900, dur: 0.12, vol: 0.18 });
        s.tone(t + 0.22, { type: 'sine', f0: 420, f1: 1200, dur: 0.1, vol: 0.12 });
      },
    },
    // --- water --------------------------------------------------------------------------------------
    splash: {
      // into the water: a slap, spray, and the bloop of going under
      play: (s, t) => {
        s.noise(t, { dur: 0.32, vol: 0.55, type: 'bandpass', f0: 1400, f1: 500, q: 0.7 });
        hiss(s, t + 0.02, 0.4, 0.25, 3500, 2000);
        s.tone(t + 0.04, { type: 'sine', f0: 220, f1: 520, dur: 0.14, vol: 0.22 });
        thump(s, t, 120, 60, 0.1, 0.3);
      },
    },
    splashOut: {
      // up and out: water pouring off you
      play: (s, t) => {
        s.noise(t, { dur: 0.25, vol: 0.38, type: 'bandpass', f0: 1800, f1: 900, q: 0.8 });
        hiss(s, t + 0.05, 0.3, 0.16, 3800);
      },
    },
    swimStroke: { gain: 1.6,
      // a stroke through the water, bubbles off it
      minGap: 0.12,
      play: (s, t) => {
        s.noise(t, { dur: 0.22, vol: 0.32, type: 'bandpass', f0: 500, f1: 1100, q: 1, attack: 0.05 });
        s.tone(t + 0.08, { type: 'sine', f0: 600, f1: 1100, dur: 0.06, vol: 0.12 });
        s.tone(t + 0.15, { type: 'sine', f0: 800, f1: 1500, dur: 0.05, vol: 0.08 });
      },
    },
    breathLow: {
      // running out of air: two falling tones, again and again
      minGap: 0.6,
      play: (s, t) => {
        s.tone(t, { type: 'triangle', f0: 880, f1: 860, dur: 0.12, vol: 0.2 });
        s.tone(t + 0.16, { type: 'triangle', f0: 660, f1: 640, dur: 0.16, vol: 0.2 });
      },
    },
    drown: {
      // out of air: a choked gasp in a rush of bubbles
      play: (s, t) => {
        s.noise(t, { dur: 0.3, vol: 0.35, type: 'bandpass', f0: 700, f1: 300, q: 1.4 });
        for (let i = 0; i < 6; i++) s.tone(t + i * 0.045, { type: 'sine', f0: 300 + i * 90, f1: 900 + i * 120, dur: 0.05, vol: 0.12 });
        thump(s, t, 140, 80, 0.1, 0.25);
      },
    },
    // --- wind, dust devils, the storm ------------------------------------------------------------
    dustDevil: {
      // a spinning column of sand going by: a swirl that rises and falls
      minGap: 0.6,
      play: (s, t) => {
        shaped(s, t, { dur: 1.1, type: 'bandpass', f0: 500, f1: 1600, q: 1.6, env: [[0.3, 0.32], [0.7, 0.28], [1.1, 0]] });
        shaped(s, t + 0.2, { dur: 0.9, type: 'bandpass', f0: 1800, f1: 700, q: 2, env: [[0.3, 0.16], [0.9, 0]] });
        hiss(s, t, 1.0, 0.1, 4500);
      },
    },
    dustHit: {
      // caught by it: a blast of grit, spun round
      play: (s, t) => {
        s.noise(t, { dur: 0.4, vol: 0.5, type: 'bandpass', f0: 2600, f1: 900, q: 0.6 });
        whoosh(s, t, 300, 1800, 0.35, 0.4, 1, 0.02);
        thump(s, t, 130, 70, 0.1, 0.3);
      },
    },
    gustBig: { gain: 0.7,
      // the wind picking up for real: a long roar rising, a howl in it
      play: (s, t) => {
        shaped(s, t, { dur: 2.4, type: 'lowpass', f0: 300, f1: 1400, env: [[0.6, 0.6], [1.6, 0.7], [2.4, 0]] });
        shaped(s, t, { dur: 2.4, type: 'bandpass', f0: 700, f1: 1300, q: 4, env: [[0.8, 0.18], [1.8, 0.2], [2.4, 0]] });
        hiss(s, t + 0.4, 1.8, 0.2, 3000);
        thump(s, t + 0.5, 90, 50, 0.4, 0.4);
      },
    },
    // --- draxal's barn ---------------------------------------------------------------------------------
    doorBang: {
      // a gust slams the door back against the wall: a big hollow bang, the sheet metal ringing after it
      play: (s, t) => {
        thump(s, t, 150, 50, 0.3, 0.7);
        s.noise(t, { dur: 0.18, vol: 0.6, type: 'lowpass', f0: 2200, f1: 300 });
        chime(s, t + 0.01, [212, 437, 690], 0.8, 0.07, 'triangle');
        for (let i = 0; i < 3; i++) s.noise(t + 0.12 + i * 0.07, { dur: 0.05, vol: 0.2, type: 'bandpass', f0: 1400, q: 3 });
      },
    },
    revealSting: {
      // someone's there: a low hit and a high, wrong note over it, hanging
      play: (s, t) => {
        thump(s, t, 90, 40, 0.6, 0.5);
        shaped(s, t, { dur: 1.6, wave: 'sawtooth', f0: 73.4, f1: 70, filter: lp(500), env: [[0.02, 0.2], [0.6, 0.12], [1.6, 0]] });
        shaped(s, t, { dur: 1.4, wave: 'triangle', f0: 1108, f1: 1046, env: [[0.03, 0.07], [0.8, 0.05], [1.4, 0]] });
        shaped(s, t, { dur: 1.4, wave: 'triangle', f0: 1174, f1: 1108, env: [[0.03, 0.05], [0.8, 0.04], [1.4, 0]] });
      },
    },
    clothShift: {
      gain: 3.5, // (loudness trim)
      // someone moving in a heavy cloak
      play: (s, t) => {
        s.noise(t, { dur: 0.3, vol: 0.18, type: 'bandpass', f0: 600, f1: 900, q: 1, attack: 0.08 });
        s.noise(t + 0.15, { dur: 0.2, vol: 0.12, type: 'bandpass', f0: 800, f1: 500, q: 1, attack: 0.05 });
      },
    },
    bootScuff: {
      gain: 3.5, // (loudness trim)
      // boots dragged in across a dusty floor, getting under yourself
      play: (s, t) => {
        s.noise(t, { dur: 0.22, vol: 0.2, type: 'bandpass', f0: 500, f1: 1300, q: 0.9, attack: 0.04 });
        s.noise(t + 0.2, { dur: 0.16, vol: 0.14, type: 'bandpass', f0: 1100, f1: 600, q: 0.9, attack: 0.03 });
      },
    },
    wallThud: {
      gain: 0.8, // (loudness trim)
      // a man's weight dropping back against the barn wall: a dull, heavy thump, the sheet metal shivering behind it
      play: (s, t) => {
        thump(s, t, 110, 45, 0.28, 0.75);
        s.noise(t, { dur: 0.14, vol: 0.4, type: 'lowpass', f0: 900, f1: 200 });
        chime(s, t + 0.01, [164, 341, 529], 0.55, 0.035, 'triangle');
        s.noise(t + 0.03, { dur: 0.35, vol: 0.06, type: 'bandpass', f0: 1800, f1: 1100, q: 4 });
      },
    },
    // (the barn's cutscene, js/game/films/barn-film.js: the lights come on to doorBang and revealSting, as above)
    barnStep: { gain: 1.4,
      minGap: 0.12,
      // a step on the barn's floor (packed dirt, sand blown over it): a soft scuff, a dull knock, and the tin walls
      // giving a little of it back (o.pitch: higher or lower)
      play: (s, t, o) => {
        const p = o.pitch || 1;
        s.noise(t, { dur: 0.09, vol: 0.22, type: 'bandpass', f0: 1100 * p, f1: 500 * p, q: 0.8, attack: 0.008 });
        thump(s, t, 120 * p, 60, 0.07, 0.2);
        hiss(s, t, 0.05, 0.04, 4200);
        [0.13, 0.27].forEach((at, i) => s.noise(t + at, { dur: 0.08, vol: 0.05 / (1 + i), type: 'bandpass', f0: 700 * p, q: 1.2, attack: 0.01 }));
      },
    },
    lampHum: {
      // the barn's lamps, on: a low electric hum with a buzz in it, steady (20 s - cut short with a group)
      // (no gain trim: a trim is let go after 6 s, and this runs longer)
      play: (s, t) => {
        shaped(s, t, { dur: 20.5, wave: 'sawtooth', f0: 100, filter: lp(600), env: [[0.06, 0.022], [20, 0.022], [20.5, 0]] });
        shaped(s, t, { dur: 20.5, wave: 'sine', f0: 50, env: [[0.05, 0.035], [20, 0.035], [20.5, 0]] });
      },
    },
    hurtBreath: {
      // breathing hard through gritted teeth, hurt: a sharp hiss in, and out again, shaking (o.vol: louder or softer)
      play: (s, t, o) => {
        const k = o.vol || 1;
        shaped(s, t, { dur: 0.42, type: 'bandpass', f0: 2600, f1: 3400, q: 2.2, env: [[0.06, 0.05 * k], [0.3, 0.07 * k], [0.42, 0]] });
        shaped(s, t + 0.5, { dur: 0.75, type: 'bandpass', f0: 900, f1: 650, q: 1, env: [[0.05, 0.07 * k], [0.18, 0.035 * k], [0.3, 0.075 * k], [0.45, 0.03 * k], [0.6, 0.06 * k], [0.75, 0]] });
      },
    },
    bloodDrip: {
      // a drop of blood landing in a lap: a soft, small pat
      play: (s, t) => {
        thump(s, t, 260, 140, 0.03, 0.12);
        s.noise(t, { dur: 0.03, vol: 0.08, type: 'lowpass', f0: 1400, attack: 0.002 });
      },
    },
    // --- the claws, and up the wall ---------------------------------------------------------------------
    glint: {
      // something catching the light
      play: (s, t) => {
        s.tone(t, { type: 'sine', f0: 2600, f1: 2700, dur: 0.18, vol: 0.12 });
        s.tone(t + 0.06, { type: 'sine', f0: 3500, f1: 3550, dur: 0.3, vol: 0.09 });
      },
    },
    sandDig: {
      gain: 1.8, // (loudness trim)
      // scooping sand away with your hands
      play: (s, t) => {
        for (let i = 0; i < 4; i++) s.noise(t + i * 0.09, { dur: 0.09, vol: 0.4, type: 'bandpass', f0: 1800 - i * 150, f1: 900, q: 1.1, attack: 0.01 });
      },
    },
    clawsGet: {
      // the claws, pulled out and shaken off: steel ringing, a leather strap
      play: (s, t) => {
        whoosh(s, t, 4000, 1800, 0.18, 0.5, 2, 0.01);
        chime(s, t + 0.04, [1760, 2637], 0.6, 0.08);
        s.noise(t + 0.2, { dur: 0.1, vol: 0.2, type: 'bandpass', f0: 700, q: 1.5 });
      },
    },
    clawsOn: {
      // strapped on: two buckles, and the blades out with a shing
      play: (s, t) => {
        s.noise(t, { dur: 0.03, vol: 0.4, type: 'highpass', f0: 2600, attack: 0.002 });
        s.noise(t + 0.14, { dur: 0.03, vol: 0.4, type: 'highpass', f0: 2900, attack: 0.002 });
        whoosh(s, t + 0.3, 2400, 5200, 0.22, 0.6, 3, 0.01);
        chime(s, t + 0.32, [2093, 3136], 0.5, 0.06);
      },
    },
    clawScrape: {
      gain: 4, // (loudness trim)
      // claws biting into concrete
      minGap: 0.08,
      play: (s, t) => {
        s.noise(t, { dur: 0.12, vol: 0.45, type: 'bandpass', f0: 3200, f1: 2200, q: 2.5, attack: 0.004 });
        s.noise(t, { dur: 0.06, vol: 0.3, type: 'lowpass', f0: 900 });
      },
    },
    hatchIn: {
      // in through the opening: a step onto steel, the storm cut off behind you
      play: (s, t) => {
        thump(s, t, 120, 70, 0.15, 0.4);
        chime(s, t, [180, 362], 0.5, 0.06, 'triangle');
        shaped(s, t, { dur: 0.7, type: 'lowpass', f0: 1200, f1: 200, env: [[0.02, 0.3], [0.7, 0]] });
      },
    },
    // --- the entities -------------------------------------------------------------------------------------
    entityScreech: {
      // it's seen you: a shrill, warbling screech that isn't any animal's
      play: (s, t) => {
        shaped(s, t, { dur: 0.6, type: 'bandpass', f0: 1800, f1: 3200, q: 9, env: [[0.03, 0.6], [0.3, 0.5], [0.6, 0]] });
        shaped(s, t, { dur: 0.6, wave: 'square', f0: 880, f1: 1500, filter: { type: 'bandpass', freq: 2200 }, env: [[0.03, 0.05], [0.4, 0.04], [0.6, 0]] });
        for (let i = 0; i < 6; i++) s.noise(t + i * 0.08, { dur: 0.04, vol: 0.18, type: 'bandpass', f0: 2600, q: 4 });
      },
    },
    entitySkitter: {
      gain: 2.8, // (loudness trim)
      // it turns: a scrabble of claws
      minGap: 0.2,
      play: (s, t) => {
        for (let i = 0; i < 3; i++) s.tone(t + i * 0.04, { type: 'square', f0: 2400 + i * 300, dur: 0.012, vol: 0.12, attack: 0.001, filter: lp(6000) });
      },
    },
    entityBlock: {
      gain: 1.8, // (loudness trim)
      // turned aside on its claws: a hard, dull clack and a scrape off bone
      play: (s, t, o) => {
        const p = o.pitch || 1;
        s.noise(t, { dur: 0.04, vol: 0.6, type: 'highpass', f0: 1800 * p, attack: 0.002 });
        thump(s, t, 380 * p, 200 * p, 0.08, 0.35);
        s.noise(t + 0.02, { dur: 0.12, vol: 0.25, type: 'bandpass', f0: 2600 * p, f1: 1600 * p, q: 3 });
        s.tone(t, { type: 'triangle', f0: 1240 * p, f1: 1180 * p, dur: 0.15, vol: 0.06 });
      },
    },
    entityWind: {
      gain: 1.5, // (loudness trim)
      // drawing back to strike: a hiss
      play: (s, t) => {
        s.noise(t, { dur: 0.35, vol: 0.3, type: 'bandpass', f0: 3000, f1: 5000, q: 2, attack: 0.1 });
      },
    },
    entitySlash: {
      gain: 2.5, // (loudness trim)
      // the claws raked through the air
      play: (s, t) => {
        whoosh(s, t, 900, 4200, 0.16, 1, 1.4, 0.01);
        for (let i = 0; i < 3; i++) s.noise(t + 0.03 + i * 0.03, { dur: 0.04, vol: 0.25, type: 'bandpass', f0: 3600 - i * 400, q: 4 });
      },
    },
    entityLeap: {
      // it springs: a rush and a shriek
      play: (s, t) => {
        whoosh(s, t, 600, 2600, 0.3, 0.8, 1, 0.03);
        shaped(s, t, { dur: 0.3, type: 'bandpass', f0: 2400, f1: 3600, q: 10, env: [[0.02, 0.35], [0.3, 0]] });
      },
    },
    entityHurt: {
      gain: 6.3, // (loudness trim)
      // hit: a shrill chirp, cut off
      minGap: 0.06,
      play: (s, t) => {
        s.tone(t, { type: 'square', f0: 1800, f1: 2600, dur: 0.07, vol: 0.1, filter: lp(4000) });
        s.noise(t, { dur: 0.06, vol: 0.3, type: 'bandpass', f0: 2400, q: 3 });
      },
    },
    entityDie: {
      gain: 0.55, // (loudness trim)
      // down: a long, falling screech, and a hiss as it comes apart
      play: (s, t) => {
        shaped(s, t, { dur: 0.9, type: 'bandpass', f0: 3000, f1: 700, q: 8, env: [[0.03, 0.55], [0.5, 0.3], [0.9, 0]] });
        shaped(s, t + 0.3, { dur: 1.2, type: 'highpass', f0: 3000, f1: 6000, env: [[0.2, 0.3], [1.2, 0]] });
        thump(s, t + 0.4, 110, 50, 0.3, 0.4);
      },
    },
    // --- the roof -------------------------------------------------------------------------------------------
    buttonPress: {
      gain: 2, // (loudness trim)
      // a fat button pushed home, and the console answering
      play: (s, t) => {
        s.noise(t, { dur: 0.02, vol: 0.5, type: 'highpass', f0: 2600, attack: 0.001 });
        thump(s, t, 260, 180, 0.04, 0.3);
        s.tone(t + 0.08, { type: 'square', f0: 660, dur: 0.08, vol: 0.06, filter: lp(3000) });
        s.tone(t + 0.18, { type: 'square', f0: 990, dur: 0.12, vol: 0.06, filter: lp(3000) });
      },
    },
    wallRumble: {
      gain: 0.75, // (loudness trim)
      // something enormous starting to move: a long, deep rumble, grinding steel, the room shaking
      play: (s, t) => {
        shaped(s, t, { dur: 3.6, type: 'lowpass', f0: 90, f1: 160, env: [[0.4, 1], [2.4, 0.9], [3.6, 0]] });
        shaped(s, t, { dur: 3.6, wave: 'sawtooth', f0: 38, f1: 32, filter: lp(180), env: [[0.5, 0.35], [2.6, 0.3], [3.6, 0]] });
        shaped(s, t + 0.3, { dur: 3, type: 'bandpass', f0: 420, f1: 300, q: 6, env: [[0.6, 0.18], [2, 0.15], [3, 0]] });
        for (let i = 0; i < 8; i++) s.noise(t + 0.4 + i * 0.35, { dur: 0.2, vol: 0.18, type: 'bandpass', f0: 900 + (i % 3) * 400, q: 2.5 });
        thump(s, t, 60, 30, 1.2, 0.8);
      },
    },
    doorSlam: {
      gain: 0.4, // (loudness trim)
      // a blast door dropped: a rush of air, then a slam you feel in your teeth
      play: (s, t) => {
        whoosh(s, t, 300, 1200, 0.25, 0.6, 0.8, 0.05);
        thump(s, t + 0.26, 120, 35, 0.6, 0.9);
        s.noise(t + 0.26, { dur: 0.4, vol: 0.8, type: 'lowpass', f0: 2600, f1: 160 });
        chime(s, t + 0.27, [148, 301, 459], 1.4, 0.09, 'triangle');
      },
    },
    powerDown: {
      // every light in the place cut at once: a whine dropping away, a heavy clunk
      play: (s, t) => {
        shaped(s, t, { dur: 1.4, wave: 'sawtooth', f0: 520, f1: 40, filter: lp(1600), env: [[0.02, 0.18], [1.4, 0]] });
        s.noise(t, { dur: 0.05, vol: 0.5, type: 'highpass', f0: 1600, attack: 0.002 });
        thump(s, t + 0.02, 90, 40, 0.4, 0.6);
      },
    },
    // --- the black soul ------------------------------------------------------------------------------
    soulEyes: {
      gain: 0.25, // (loudness trim)
      // two red eyes opening in the dark across the room: something huge breathing in, and a wrong, high note
      play: (s, t) => {
        shaped(s, t, { dur: 2.2, wave: 'sine', f0: 46, f1: 38, env: [[0.6, 0.5], [1.6, 0.4], [2.2, 0]] });
        shaped(s, t, { dur: 2, type: 'lowpass', f0: 200, f1: 420, env: [[0.8, 0.22], [2, 0]] });
        shaped(s, t + 0.3, { dur: 1.8, wave: 'triangle', f0: 1480, f1: 1440, env: [[0.5, 0.05], [1.2, 0.04], [1.8, 0]] });
        shaped(s, t + 0.3, { dur: 1.8, wave: 'triangle', f0: 1568, f1: 1540, env: [[0.5, 0.04], [1.2, 0.035], [1.8, 0]] });
      },
    },
    soulSting: {
      gain: 0.68, // (loudness trim)
      // the lights back on, and there it is: a deep hit, a low, wrong chord swelling under it, its fire roaring up
      play: (s, t) => {
        thump(s, t, 80, 30, 0.9, 0.85);
        s.noise(t, { dur: 0.25, vol: 0.4, type: 'lowpass', f0: 1400, f1: 200 });
        shaped(s, t, { dur: 2.4, wave: 'sawtooth', f0: 55, f1: 52, filter: lp(420), env: [[0.05, 0.3], [1.2, 0.2], [2.4, 0]] });
        shaped(s, t, { dur: 2.4, wave: 'sawtooth', f0: 58.3, f1: 55, filter: lp(420), env: [[0.05, 0.24], [1.2, 0.16], [2.4, 0]] });
        shaped(s, t + 0.05, { dur: 1.6, type: 'bandpass', f0: 300, f1: 900, q: 1.2, env: [[0.3, 0.3], [1.6, 0]] });
      },
    },
    soulCrackle: {
      gain: 2.4, // (loudness trim)
      // its fire, burning: soft pops in a low rush
      minGap: 0.2,
      play: (s, t) => {
        shaped(s, t, { dur: 0.7, type: 'lowpass', f0: 500, f1: 300, env: [[0.2, 0.14], [0.7, 0]] });
        for (let i = 0; i < 4; i++) s.noise(t + i * (0.07 + Math.random() * 0.1), { dur: 0.025, vol: 0.18, type: 'bandpass', f0: 1800 + Math.random() * 1600, q: 2, attack: 0.002 });
      },
    },
    soulBeamCharge: {
      gain: 0.67, // (loudness trim)
      // red light gathering in its hand: a rising whine, a crackle building round it
      play: (s, t) => {
        shaped(s, t, { dur: 0.6, wave: 'sawtooth', f0: 180, f1: 980, filter: lp(2400), env: [[0.5, 0.22], [0.6, 0]] });
        shaped(s, t, { dur: 0.6, type: 'bandpass', f0: 800, f1: 3600, q: 3, env: [[0.5, 0.18], [0.6, 0]] });
        thump(s, t + 0.45, 120, 60, 0.15, 0.3);
      },
    },
    soulBeam: {
      gain: 0.88, // (loudness trim)
      // the beam, tearing across the room: a heavy roaring zap, a screaming edge on it
      play: (s, t) => {
        thump(s, t, 110, 40, 0.35, 0.8);
        shaped(s, t, { dur: 0.75, wave: 'sawtooth', f0: 130, f1: 90, filter: lp(1800), env: [[0.01, 0.4], [0.5, 0.3], [0.75, 0]] });
        shaped(s, t, { dur: 0.75, wave: 'sawtooth', f0: 196, f1: 140, filter: lp(2600), env: [[0.01, 0.22], [0.5, 0.16], [0.75, 0]] });
        shaped(s, t, { dur: 0.7, type: 'bandpass', f0: 2400, f1: 900, q: 1.5, env: [[0.01, 0.35], [0.7, 0]] });
        hiss(s, t, 0.6, 0.2, 4000);
      },
    },
    soulBeamHit: {
      gain: 1.25, // (loudness trim)
      // it hits the blast door: a clang, steel sizzling
      play: (s, t) => {
        chime(s, t, [312, 487, 731], 0.7, 0.12, 'triangle');
        s.noise(t, { dur: 0.12, vol: 0.5, type: 'lowpass', f0: 2600, f1: 400 });
        hiss(s, t + 0.04, 0.8, 0.16, 3200, 1800);
      },
    },
    diveThud: {
      // throwing yourself flat on a steel floor: a hard landing, cloth
      play: (s, t) => {
        thump(s, t, 95, 42, 0.25, 0.7);
        s.noise(t, { dur: 0.1, vol: 0.32, type: 'lowpass', f0: 900, f1: 220 });
        s.noise(t + 0.02, { dur: 0.18, vol: 0.14, type: 'bandpass', f0: 700, f1: 400, q: 1, attack: 0.02 });
      },
    },
    soulChargeUp: {
      gain: 0.6, // (loudness trim)
      // it draws itself up: a rumble rising and rising, its fire roaring higher, the room starting to shake
      play: (s, t) => {
        shaped(s, t, { dur: 2.5, wave: 'sawtooth', f0: 38, f1: 82, filter: lp(500), env: [[0.3, 0.12], [2.2, 0.45], [2.5, 0]] });
        shaped(s, t, { dur: 2.5, type: 'lowpass', f0: 160, f1: 900, env: [[0.4, 0.12], [2.3, 0.5], [2.5, 0]] });
        shaped(s, t + 0.5, { dur: 2, type: 'bandpass', f0: 600, f1: 2400, q: 4, env: [[0.5, 0.05], [1.8, 0.16], [2, 0]] });
      },
    },
    soulRoar: {
      gain: 0.5, // (loudness trim)
      // the roar: something enormous, everything in the room rattling with it - low, torn, going on and on
      play: (s, t) => {
        thump(s, t, 70, 28, 1.2, 0.9);
        for (const [f0, f1, v] of [[65, 58, 0.36], [69.3, 61, 0.3], [98, 86, 0.22], [131, 112, 0.14]]) {
          shaped(s, t, { dur: 2.9, wave: 'sawtooth', f0, f1, filter: lp(1100), env: [[0.12, v], [1.6, v * 0.9], [2.4, v * 0.6], [2.9, 0]] });
        }
        shaped(s, t, { dur: 2.9, type: 'bandpass', f0: 700, f1: 320, q: 1.4, env: [[0.1, 0.5], [2, 0.4], [2.9, 0]] });
        shaped(s, t + 0.1, { dur: 2.6, type: 'bandpass', f0: 1900, f1: 1200, q: 5, env: [[0.2, 0.14], [1.8, 0.1], [2.6, 0]] });
        hiss(s, t, 2.4, 0.18, 2200);
      },
    },
    impactHit: {
      gain: 0.65, // (loudness trim: it goes off with soulBeam)
      // the impact frame, the instant its beam fires: a huge boom, a crack like the air splitting, a slam under it
      play: (s, t) => {
        thump(s, t, 62, 26, 0.7, 1);
        crack(s, t, 0.7);
        s.noise(t, { dur: 0.22, vol: 0.6, type: 'lowpass', f0: 3200, f1: 180 });
        s.noise(t + 0.01, { dur: 0.12, vol: 0.3, type: 'bandpass', f0: 1600, f1: 600, q: 1.2 });
      },
    },
    weakSpot: {
      // spotting where it's weak: a sharp little ping on each, rising, and a shimmer under them
      play: (s, t) => {
        [0, 0.12, 0.24].forEach((d, i) => s.tone(t + d, { type: 'sine', f0: 1320 * (1 + i * 0.125), f1: 1300 * (1 + i * 0.125), dur: 0.22, vol: 0.12 }));
        s.tone(t, { type: 'triangle', f0: 660, f1: 640, dur: 0.6, vol: 0.06, attack: 0.03 });
        hiss(s, t + 0.02, 0.4, 0.04, 6000);
      },
    },
    glassBreak: {
      gain: 1.3, // (loudness trim)
      // a monitor's screen shattering: a crack, glass going everywhere, tinkling down
      minGap: 0.03,
      play: (s, t, o) => {
        const p = o.pitch || 1;
        s.noise(t, { dur: 0.06, vol: 0.55, type: 'highpass', f0: 2200, attack: 0.001 });
        thump(s, t, 160 * p, 70, 0.08, 0.3);
        for (let i = 0; i < 6; i++) s.tone(t + 0.03 + i * 0.04 + Math.random() * 0.03, { type: 'sine', f0: (3200 + Math.random() * 3200) * p, f1: 3000 * p, dur: 0.12, vol: 0.06 });
        hiss(s, t + 0.02, 0.35, 0.12, 5000);
      },
    },
    kickSpin: {
      // the body coming round in a spinning kick: a swish that turns over, rising, and the cloth snapping round
      minGap: 0.1,
      play: (s, t, o) => {
        const p = o.pitch || 1;
        whoosh(s, t, 500 * p, 1500 * p, 0.13, 0.9, 1.2, 0.03);
        whoosh(s, t + 0.11, 800 * p, 2600 * p, 0.14, 1, 1.2, 0.02);
        s.noise(t + 0.02, { dur: 0.2, vol: 0.14, type: 'bandpass', f0: 300 * p, f1: 700 * p, q: 2 });
      },
    },
    wallReveal: {
      // something enormous, up ahead: a low swell under a brassy chord that hangs there
      play: (s, t) => {
        shaped(s, t, { dur: 3.2, wave: 'sawtooth', f0: 55, f1: 52, filter: lp(380), env: [[0.8, 0.22], [2.4, 0.24], [3.2, 0]] });
        shaped(s, t, { dur: 3.2, wave: 'sawtooth', f0: 82.4, f1: 78, filter: lp(520), env: [[0.9, 0.13], [2.4, 0.15], [3.2, 0]] });
        shaped(s, t + 0.2, { dur: 2.8, wave: 'square', f0: 110, f1: 104, filter: lp(900), env: [[0.15, 0.08], [1.8, 0.07], [2.8, 0]] });
        thump(s, t, 70, 40, 0.8, 0.5);
      },
    },
    stormRoar: { gain: 0.55,
      // the sandstorm roaring up into a gale: a huge rising roar, howls over it, grit
      play: (s, t) => {
        shaped(s, t, { dur: 3.4, type: 'lowpass', f0: 180, f1: 1600, env: [[0.5, 0.7], [1.6, 0.85], [3.4, 0]] });
        shaped(s, t + 0.3, { dur: 3, type: 'bandpass', f0: 520, f1: 1500, q: 6, env: [[0.9, 0.22], [2.2, 0.25], [3, 0]] });
        shaped(s, t + 0.5, { dur: 2.6, type: 'bandpass', f0: 900, f1: 640, q: 8, env: [[0.6, 0.14], [2, 0.12], [2.6, 0]] });
        hiss(s, t + 0.2, 2.8, 0.26, 2600);
        thump(s, t + 0.1, 60, 30, 1.2, 0.6);
      },
    },
    houseReveal: {
      // there: somewhere to shelter. A short, hopeful figure
      play: (s, t) => {
        chime(s, t, [523, 1046], 0.5, 0.12, 'triangle');
        chime(s, t + 0.16, [659, 1318], 0.7, 0.12, 'triangle');
        whoosh(s, t, 600, 1400, 0.4, 0.3, 0.8, 0.1);
      },
    },
    doorRattle: { gain: 2,
      // a metal door that won't open: the handle tried, the door jumping in its frame
      minGap: 0.3,
      play: (s, t) => {
        for (let i = 0; i < 4; i++) {
          s.noise(t + i * 0.075, { dur: 0.06, vol: 0.45, type: 'bandpass', f0: 1400 + (i % 2) * 300, q: 3 });
          s.tone(t + i * 0.075, { type: 'square', f0: 240 - i * 10, f1: 180, dur: 0.05, vol: 0.06, filter: lp(1800) });
        }
        thump(s, t, 140, 90, 0.12, 0.3);
      },
    },
    keyGlow: {
      // something catching the light in the sand: a shimmering chime, a low hum under it
      play: (s, t) => {
        chime(s, t, [880, 1320, 1760], 1.2, 0.09);
        chime(s, t + 0.12, [1175, 1760], 1, 0.07);
        s.tone(t, { type: 'sine', f0: 440, f1: 470, dur: 1.4, vol: 0.05, attack: 0.3 });
      },
    },
    keyGet: {
      // picked up: a bright run of notes, a clink of metal
      play: (s, t) => {
        [784, 988, 1175, 1568].forEach((fr, i) => s.tone(t + i * 0.06, { type: 'triangle', f0: fr, dur: 0.22, vol: 0.12 }));
        s.noise(t, { dur: 0.05, vol: 0.3, type: 'bandpass', f0: 4200, q: 4 });
      },
    },
    keyTurn: {
      // a key into a padlock, and turned: a scrape, a click
      play: (s, t) => {
        s.noise(t, { dur: 0.12, vol: 0.3, type: 'bandpass', f0: 2600, f1: 3200, q: 3 });
        s.noise(t + 0.28, { dur: 0.03, vol: 0.5, type: 'highpass', f0: 3000, attack: 0.002 });
        s.tone(t + 0.28, { type: 'square', f0: 1800, f1: 1200, dur: 0.03, vol: 0.08 });
      },
    },
    doorUnlock: { gain: 1.8,
      // the padlock springing open and dropping off: a clack, then a clink in the sand
      play: (s, t) => {
        s.noise(t, { dur: 0.04, vol: 0.55, type: 'highpass', f0: 2200, attack: 0.002 });
        thump(s, t, 300, 160, 0.06, 0.3);
        s.tone(t + 0.3, { type: 'triangle', f0: 1400, f1: 1300, dur: 0.12, vol: 0.1 });
        s.noise(t + 0.3, { dur: 0.08, vol: 0.2, type: 'lowpass', f0: 1200 });
      },
    },
    doorOpen: {
      // a metal door swinging in on stiff hinges: a long creak, a groan under it
      play: (s, t) => {
        shaped(s, t, { dur: 0.8, wave: 'sawtooth', f0: 220, f1: 330, filter: { type: 'bandpass', freq: 900 }, env: [[0.1, 0.07], [0.6, 0.09], [0.8, 0]] });
        shaped(s, t, { dur: 0.8, type: 'bandpass', f0: 1800, f1: 2600, q: 9, env: [[0.2, 0.16], [0.7, 0.12], [0.8, 0]] });
        thump(s, t + 0.7, 110, 70, 0.18, 0.3);
      },
    },
    doorShut: {
      // shut behind you: a heavy metal clang, the walls ringing with it
      play: (s, t) => {
        thump(s, t, 160, 60, 0.3, 0.6);
        s.noise(t, { dur: 0.25, vol: 0.5, type: 'lowpass', f0: 2400, f1: 300 });
        chime(s, t, [180, 371, 547], 0.9, 0.1, 'triangle');
      },
    },
    tumbleFly: { gain: 2,
      // a tumbleweed going past at speed
      minGap: 0.15,
      play: (s, t) => {
        whoosh(s, t, 2200, 700, 0.3, 0.32, 1, 0.02);
        for (let i = 0; i < 3; i++) s.noise(t + i * 0.07, { dur: 0.04, vol: 0.15, type: 'bandpass', f0: 3400, q: 3 });
      },
    },
    tumbleHit: {
      // a ball of dry twigs hitting you square on
      play: (s, t) => {
        thump(s, t, 170, 80, 0.12, 0.45);
        s.noise(t, { dur: 0.2, vol: 0.45, type: 'bandpass', f0: 2600, f1: 1400, q: 1.2 });
        crack(s, t + 0.02, 0.4);
      },
    },
    tumbleBreak: { gain: 2.2,
      // it bursts apart: twigs everywhere
      play: (s, t) => {
        for (let i = 0; i < 6; i++) s.noise(t + i * 0.025, { dur: 0.05, vol: 0.32, type: 'bandpass', f0: 2400 + i * 300, q: 2.4 });
        crack(s, t, 0.5);
      },
    },
    poisonTick: { gain: 2.8,
      // poisoned: a sour, bubbling sting
      minGap: 0.3,
      play: (s, t) => {
        s.tone(t, { type: 'square', f0: 330, f1: 311, dur: 0.12, vol: 0.08, filter: lp(1400) });
        s.tone(t + 0.04, { type: 'sine', f0: 700, f1: 1200, dur: 0.06, vol: 0.1 });
      },
    },
    gasp: { play: (s, t) => s.noise(t, { dur: 0.38, vol: 0.11, type: 'bandpass', f0: 1500, f1: 650, q: 1.3, attack: 0.05 }) },
    getUp: { play: (s, t) => s.noise(t, { dur: 0.6, vol: 0.035, type: 'bandpass', f0: 700, f1: 900, q: 1, attack: 0.15 }) },
    wrapsTighten: {
      play: (s, t) => {
        s.noise(t, { dur: 0.08, vol: 0.06, type: 'bandpass', f0: 2400, q: 2 });
        s.noise(t + 0.12, { dur: 0.1, vol: 0.06, type: 'bandpass', f0: 2000, q: 2 });
      },
    },
    // --- the glacial frostlands ------------------------------------------------------------------
    frostBlast: {
      // the red blast setting you down in the snow: a crack, a boom (dulled by the snow), everything round you
      // flashing to steam with a long hiss, and the snow it threw up pattering back down
      play: (s, t) => {
        crack(s, t, 0.8);
        thump(s, t, 100, 20, 1.2, 0.9);
        s.noise(t, { dur: 1.0, vol: 0.6, type: 'lowpass', f0: 3000, f1: 120 });
        s.tone(t, { type: 'sawtooth', f0: 300, f1: 40, dur: 0.8, vol: 0.12, filter: lp(1400) });
        shaped(s, t + 0.05, { dur: 2.2, type: 'highpass', f0: 2600, f1: 4200, q: 0.4, env: [[0.08, 0.3], [0.9, 0.18], [2.2, 0]] });
        for (let i = 0; i < 10; i++) s.noise(t + 0.25 + Math.random() * 0.9, { dur: 0.05, vol: 0.12, type: 'bandpass', f0: 1800 + Math.random() * 1400, q: 1.5 });
      },
    },
    snowThud: {
      // dropping back flat in the snow: a soft, deep whump and a crunch
      play: (s, t) => {
        thump(s, t, 130, 48, 0.24, 0.5);
        s.noise(t, { dur: 0.26, vol: 0.36, type: 'bandpass', f0: 1300, f1: 500, q: 0.7 });
        crunch(s, t + 0.02, 0.3, 5, 1500);
      },
    },
    snowScrape: {
      // hands and elbows digging into snow
      play: (s, t) => {
        crunch(s, t, 0.3, 6, 1400);
        crunch(s, t + 0.24, 0.24, 5, 1200);
      },
    },
    snowStep: {
      // a foot pressing into snow: a short squeaky crunch
      minGap: 0.08,
      play: (s, t) => {
        crunch(s, t, 0.28, 3, 1500);
        thump(s, t, 84, 52, 0.05, 0.05);
      },
    },
    snowLand: {
      play: (s, t, o) => {
        thump(s, t, o.hard ? 110 : 125, 42, o.hard ? 0.2 : 0.14, o.hard ? 0.4 : 0.22);
        crunch(s, t, o.hard ? 0.36 : 0.24, o.hard ? 6 : 4, 1300);
        s.noise(t, { dur: o.hard ? 0.24 : 0.14, vol: o.hard ? 0.26 : 0.16, type: 'lowpass', f0: 900 });
      },
    },
    coldGust: {
      // the cold getting in: an icy gust rising, a thin whistle in it, snow hissing past
      play: (s, t) => {
        shaped(s, t, { dur: 1.6, type: 'bandpass', f0: 500, f1: 1400, q: 0.8, env: [[0.3, 0.4], [0.9, 0.3], [1.6, 0]] });
        shaped(s, t, { dur: 1.4, type: 'bandpass', f0: 1800, f1: 2400, q: 9, env: [[0.4, 0.22], [1.0, 0.16], [1.4, 0]] });
        s.noise(t + 0.1, { dur: 1.2, vol: 0.12, type: 'highpass', f0: 5000, attack: 0.3 });
      },
    },
    chatter: { gain: 0.9,
      // teeth chattering
      minGap: 0.5,
      play: (s, t) => {
        for (let i = 0; i < 7; i++) s.noise(t + i * 0.045, { dur: 0.012, vol: 0.22, type: 'bandpass', f0: 3200 + (i % 2) * 400, q: 3, attack: 0.001 });
      },
    },
    blanketRummage: {
      // going through your pockets: cloth, four times
      play: (s, t) => {
        [0, 0.14, 0.3, 0.42].forEach((at, i) => s.noise(t + at, { dur: 0.1, vol: 0.4, type: 'bandpass', f0: 1400 + (i % 2) * 400, f1: 900, q: 1.1, attack: 0.03 }));
      },
    },
    blanketPop: {
      // a whole blanket, out of a pocket it can't have fitted in: a silly pop, and cloth
      play: (s, t) => {
        s.tone(t, { type: 'sine', f0: 380, f1: 960, dur: 0.12, vol: 0.2 });
        s.noise(t, { dur: 0.16, vol: 0.24, type: 'bandpass', f0: 1200, f1: 2200, q: 1 });
      },
    },
    blanketShake: {
      // shaken out: two snaps of wool
      play: (s, t) => {
        [0, 0.15].forEach((at) => {
          s.noise(t + at, { dur: 0.09, vol: 0.4, type: 'bandpass', f0: 900, f1: 2600, q: 0.9, attack: 0.01 });
          crack(s, t + at + 0.06, 0.16);
        });
      },
    },
    blanketWrap: {
      // swung up and down round you: a big soft whoosh, and a muffled flump of wool
      play: (s, t) => {
        whoosh(s, t, 400, 1300, 0.35, 0.4, 0.7, 0.08);
        thump(s, t + 0.28, 160, 90, 0.12, 0.2);
        s.noise(t + 0.28, { dur: 0.2, vol: 0.18, type: 'lowpass', f0: 900 });
      },
    },
    blanketWarm: {
      // warm, at last: a soft chord swelling up
      play: (s, t) => {
        chime(s, t, [262, 330, 392], 1.4, 0.1, 'triangle');
        s.tone(t, { type: 'sine', f0: 131, dur: 1.4, vol: 0.08, attack: 0.3 });
      },
    },
    // the rolling snowballs: rolling (each time one comes down), you swept up inside one, it cracking, and the burst
    snowRoll: {
      minGap: 0.12,
      play: (s, t) => {
        thump(s, t, 90, 50, 0.12, 0.3);
        crunch(s, t, 0.16, 3, 1100);
      },
    },
    snowballEngulf: {
      play: (s, t) => {
        thump(s, t, 120, 40, 0.3, 0.7);
        crunch(s, t, 0.4, 6, 1300);
        s.noise(t + 0.05, { dur: 0.6, vol: 0.3, type: 'lowpass', f0: 600, f1: 200 });
      },
    },
    snowballCreak: {
      minGap: 0.2,
      play: (s, t) => {
        for (let i = 0; i < 3; i++) s.noise(t + i * 0.05, { dur: 0.03, vol: 0.25, type: 'bandpass', f0: 2400 + i * 700, q: 4 });
        s.tone(t, { type: 'triangle', f0: 1800, f1: 2600, dur: 0.12, vol: 0.06 });
      },
    },
    snowballBurst: { gain: 1.2,
      play: (s, t) => {
        crack(s, t, 0.7);
        thump(s, t, 140, 30, 0.5, 0.8);
        s.noise(t, { dur: 0.7, vol: 0.55, type: 'lowpass', f0: 4000, f1: 200 });
        crunch(s, t + 0.02, 0.35, 8, 1600);
        for (let i = 0; i < 8; i++) s.tone(t + 0.08 + Math.random() * 0.5, { type: 'sine', f0: 2600 + Math.random() * 2400, dur: 0.12, vol: 0.05, attack: 0.002 });
      },
    },
    snowPuff: {
      // a snowball (or anything made of snow) hit: a soft whump and a crunch
      minGap: 0.05,
      play: (s, t) => {
        thump(s, t, 150, 70, 0.08, 0.3);
        crunch(s, t, 0.26, 4, 1700);
      },
    },
    iceShatter: { gain: 1.1,
      // ice breaking: a sharp crack and glassy pieces going everywhere
      play: (s, t) => {
        crack(s, t, 0.6);
        s.noise(t, { dur: 0.3, vol: 0.32, type: 'highpass', f0: 3800, f1: 2400 });
        for (let i = 0; i < 9; i++) s.tone(t + Math.random() * 0.35, { type: 'triangle', f0: 2200 + Math.random() * 3000, dur: 0.1, vol: 0.06, attack: 0.001 });
      },
    },
    // --- the frostlands' cave (js/game/play/frost-end.js) --------------------------------------------
    windDrop: {
      // the wind dropping, for a moment: a gust going out like a breath, and the snow's hiss settling
      play: (s, t) => {
        shaped(s, t, { dur: 1.6, type: 'bandpass', f0: 1400, f1: 260, q: 0.8, env: [[0.1, 0.34], [0.6, 0.2], [1.6, 0]] });
        hiss(s, t, 1.4, 0.1, 5000, 2200);
      },
    },
    caveReveal: {
      // there: a way in, out of the wind. A short, hopeful figure, glassy, and a hollow breath from the dark
      play: (s, t) => {
        chime(s, t, [587, 1175], 0.6, 0.11, 'triangle');
        chime(s, t + 0.17, [784, 1568], 0.9, 0.11, 'triangle');
        chime(s, t + 0.34, [1175, 2349], 1.3, 0.05);
        shaped(s, t, { dur: 1.8, type: 'bandpass', f0: 240, f1: 170, q: 3, env: [[0.5, 0.16], [1.2, 0.1], [1.8, 0]] });
      },
    },
    blizzardRoar: { gain: 0.55,
      // the blizzard coming back worse than ever: a huge rising roar, an icy howl over it, the snow hissing
      play: (s, t) => {
        shaped(s, t, { dur: 3.6, type: 'lowpass', f0: 160, f1: 1400, env: [[0.6, 0.7], [1.8, 0.85], [3.6, 0]] });
        shaped(s, t + 0.3, { dur: 3.2, type: 'bandpass', f0: 700, f1: 1900, q: 8, env: [[1, 0.2], [2.3, 0.24], [3.2, 0]] });
        shaped(s, t + 0.6, { dur: 2.8, type: 'bandpass', f0: 1500, f1: 1100, q: 10, env: [[0.7, 0.12], [2, 0.1], [2.8, 0]] });
        hiss(s, t + 0.2, 3, 0.3, 4200);
        thump(s, t + 0.1, 55, 30, 1.3, 0.6);
      },
    },
    whiteGust: { gain: 0.9,
      // a wall of wind, all at once: a shriek in it, snow blasting past
      play: (s, t) => {
        shaped(s, t, { dur: 1.4, type: 'bandpass', f0: 300, f1: 1600, q: 0.7, env: [[0.08, 0.6], [0.5, 0.45], [1.4, 0]] });
        shaped(s, t + 0.05, { dur: 1.1, type: 'bandpass', f0: 2100, f1: 2900, q: 10, env: [[0.15, 0.2], [0.7, 0.14], [1.1, 0]] });
        hiss(s, t, 1.2, 0.3, 4500);
        thump(s, t, 80, 40, 0.4, 0.5);
      },
    },
    // --- the way on past the cave, and the black soul out there (js/game/play/frost-end.js, frost-soul.js) ----------
    snowShove: {
      // a heave on into the storm: a foot driven into deep snow, a heavy crunch, and a breath of wind against you
      minGap: 0.07,
      play: (s, t) => {
        crunch(s, t, 0.34, 5, 1300);
        thump(s, t, 96, 46, 0.09, 0.14);
        s.noise(t, { dur: 0.16, vol: 0.1, type: 'bandpass', f0: 700, f1: 1100, q: 0.9, attack: 0.03 });
      },
    },
    snowPack: {
      // a handful of snow, packed into a ball: two squeezes, squeaking
      play: (s, t) => {
        crunch(s, t, 0.3, 4, 2000);
        crunch(s, t + 0.2, 0.26, 4, 2300);
        crunch(s, t + 0.36, 0.2, 3, 2500);
      },
    },
    meltHiss: { gain: 0.8,
      // the snow where the beam came down, melted in an instant: a burst of steam, hissing away
      play: (s, t) => {
        hiss(s, t, 1.6, 0.34, 3200, 1800);
        shaped(s, t, { dur: 1.4, type: 'bandpass', f0: 5200, f1: 2600, q: 1.2, env: [[0.03, 0.3], [0.4, 0.14], [1.4, 0]] });
      },
    },
    caveIn: {
      // in, out of the wind: two steps crunching on ice, the cave answering each, and the low hum of the dark
      play: (s, t) => {
        [0, 0.38].forEach((at, i) => {
          crunch(s, t + at, 0.3, 4, 1500);
          crunch(s, t + at + 0.16, 0.09, 3, 1200); // (the echo)
          thump(s, t + at, 120 - i * 10, 60, 0.1, 0.2);
        });
        shaped(s, t + 0.3, { dur: 2.2, wave: 'sine', f0: 98, f1: 92, env: [[0.8, 0.07], [1.6, 0.05], [2.2, 0]] });
        shaped(s, t + 0.3, { dur: 2.2, type: 'bandpass', f0: 420, f1: 300, q: 4, env: [[0.9, 0.08], [2.2, 0]] });
      },
    },
    // --- the cell at the back of the cave: its cutscene (js/game/films/cell-film.js) ----------------------------
    cellStep: { gain: 1.2,
      minGap: 0.12,
      // a step on stone, in a cold stone room: the scuff, a dull knock - and the walls giving it back, again and again,
      // darker each time (an echo: what's heard goes round a delay, fed back into it, a little quieter and duller each
      // time round). o.far: further off (quieter, and more of it's the echo)
      play: (s, t, o) => {
        const p = o.pitch || 1, far = o.far || 0, v = 1 - far * 0.5;
        const ctx = s.ctx, dry = s.out;
        const bus = ctx.createGain(), delay = ctx.createDelay(1), back = ctx.createGain(), dull = ctx.createBiquadFilter(), wet = ctx.createGain();
        delay.delayTime.value = 0.17;
        back.gain.value = 0.46;
        dull.type = 'lowpass';
        dull.frequency.value = 1500;
        wet.gain.value = 0.62 + far * 0.3;
        bus.connect(dry);
        bus.connect(delay);
        delay.connect(dull);
        dull.connect(back);
        back.connect(delay);
        dull.connect(wet);
        wet.connect(dry);
        s.out = bus;
        crunch(s, t, 0.15 * v, 3, 1300 * p);
        thump(s, t, 140 * p, 70, 0.08, 0.24 * v);
        s.noise(t, { dur: 0.06, vol: 0.08 * v, type: 'bandpass', f0: 700 * p, q: 1.5, attack: 0.003 });
        s.out = dry;
        setTimeout(() => [bus, delay, back, dull, wet].forEach((n) => n.disconnect()), 3000); // (long gone by then)
      },
    },
    breath: {
      // breathing out, in the cold: a soft hush
      play: (s, t) => shaped(s, t, { dur: 0.7, type: 'bandpass', f0: 900, f1: 600, q: 0.9, env: [[0.12, 0.11], [0.35, 0.08], [0.7, 0]] }),
    },
    torchSputter: {
      // a torch trying to catch: a cough of flame, gone, another, crackling
      play: (s, t) => {
        [0, 0.17, 0.33, 0.5].forEach((at, i) => {
          s.noise(t + at, { dur: 0.05, vol: 0.18, type: 'bandpass', f0: 2600 + i * 300, q: 1.2, attack: 0.002 });
          if (i !== 1) whoosh(s, t + at, 300, 900, 0.12, 0.1, 0.8, 0.01);
        });
        for (let i = 0; i < 6; i++) crack(s, t + Math.random() * 0.6, 0.12);
      },
    },
    torchesAll: { gain: 0.65,
      // all the torches at once: a deep thud, a roar of flame swelling and dying back, crackling
      play: (s, t) => {
        thump(s, t, 90, 32, 0.7, 0.75);
        shaped(s, t, { dur: 1.6, type: 'lowpass', f0: 300, f1: 2400, env: [[0.05, 0.55], [0.4, 0.32], [1.6, 0]] });
        shaped(s, t, { dur: 1.2, type: 'bandpass', f0: 600, f1: 1400, q: 1.2, env: [[0.04, 0.3], [0.5, 0.12], [1.2, 0]] });
        hiss(s, t, 0.8, 0.16, 3500, 2000);
        for (let i = 0; i < 12; i++) crack(s, t + 0.1 + Math.random() * 1.2, 0.14);
      },
    },
    torchIgnite: {
      // one torch catching: a soft whump, the flame taking hold
      play: (s, t) => {
        thump(s, t, 120, 50, 0.35, 0.35);
        whoosh(s, t, 250, 1600, 0.5, 0.26, 0.7, 0.02);
        for (let i = 0; i < 5; i++) crack(s, t + 0.08 + Math.random() * 0.5, 0.1);
      },
    },
    startle: { gain: 0.65,
      // a jolt: a hard, sour hit (low strings, something metal), ringing out
      play: (s, t) => {
        [55, 58.3, 82.4, 116.5].forEach((f) => shaped(s, t, { dur: 1.6, wave: 'sawtooth', f0: f, f1: f * 0.98, filter: lp(900), env: [[0.01, 0.11], [0.3, 0.06], [1.6, 0]] }));
        chime(s, t, [1244, 1318, 1975], 1.2, 0.06, 'triangle');
        thump(s, t, 70, 30, 0.6, 0.6);
      },
    },
    heartbeat: {
      // a heart going hard: lub-dub, three times, slowing a little
      play: (s, t) => {
        [0, 0.62, 1.3].forEach((at, i) => {
          const v = 1 - i * 0.2;
          thump(s, t + at, 62, 38, 0.14, 0.44 * v);
          thump(s, t + at, 150, 70, 0.045, 0.1 * v); // (a knock on top, so small speakers hear it too)
          thump(s, t + at + 0.17, 56, 34, 0.12, 0.3 * v);
          thump(s, t + at + 0.17, 130, 60, 0.04, 0.07 * v);
        });
      },
    },
    drone: {
      // something wrong down here: two low notes rubbing against each other, coming up slowly and holding
      // (no gain trim on this one or reveal: a trim is let go after 6 s, and these run longer)
      play: (s, t) => {
        const env = [[3, 0.045], [10, 0.055], [18, 0.05], [22, 0]];
        shaped(s, t, { dur: 22, wave: 'sawtooth', f0: 49, f1: 47, filter: lp(320), env });
        shaped(s, t, { dur: 22, wave: 'sawtooth', f0: 51.9, f1: 50, filter: lp(300), env });
        shaped(s, t + 1, { dur: 21, type: 'bandpass', f0: 180, f1: 140, q: 6, env: [[4, 0.025], [12, 0.035], [21, 0]] });
      },
    },
    reveal: {
      // there's someone there: a cold, high chord opening out over the drone
      play: (s, t) => {
        [392, 466.2, 587.3].forEach((f, i) => shaped(s, t + i * 0.12, { dur: 6, wave: 'triangle', f0: f, f1: f * 0.995, env: [[1.6, 0.04], [4, 0.028], [6, 0]] }));
        shaped(s, t, { dur: 5, type: 'bandpass', f0: 3200, f1: 2400, q: 5, env: [[1.5, 0.033], [5, 0]] });
        chime(s, t, [1568, 2349], 2.2, 0.033);
      },
    },
    chainClink: {
      // her chains, taking her weight as she breathes: a few links ticking against each other, and the iron groaning
      play: (s, t) => {
        for (let i = 0; i < 5; i++) {
          const at = t + 0.05 + i * 0.11 + Math.random() * 0.04, f = 2200 + Math.random() * 1400;
          s.tone(at, { type: 'triangle', f0: f, f1: f * 0.97, dur: 0.09, vol: 0.03 * (1 - i * 0.12), attack: 0.002 });
          s.tone(at, { type: 'sine', f0: f * 1.48, dur: 0.06, vol: 0.015, attack: 0.002 });
        }
        shaped(s, t, { dur: 0.7, wave: 'sawtooth', f0: 180, f1: 150, filter: { type: 'bandpass', freq: 700 }, env: [[0.2, 0.02], [0.4, 0.025], [0.7, 0]] });
      },
    },

    // --- the cell: vuka (js/game/states/cell-state.js) ------------------------------------------------------
    chainRattle: {
      // her chains, yanked at: links clattering, the cuffs knocking on the ice
      play: (s, t, o) => {
        const v = o.vol || 1;
        for (let i = 0; i < 12; i++) {
          const at = t + Math.random() * 0.4, f = 1800 + Math.random() * 2200;
          s.tone(at, { type: 'triangle', f0: f, f1: f * 0.96, dur: 0.07, vol: 0.05 * v, attack: 0.002 });
        }
        thump(s, t, 180, 90, 0.08, 0.15 * v);
        thump(s, t + 0.2, 170, 80, 0.07, 0.1 * v);
        s.noise(t, { dur: 0.3, vol: 0.05 * v, type: 'bandpass', f0: 3000, q: 2 });
      },
    },
    daggerThrow: {
      // a throwing knife leaving your hand: a quick thin whip of air
      play: (s, t) => {
        whoosh(s, t, 900, 3200, 0.16, 0.22, 1.4, 0.01);
        s.tone(t, { type: 'sine', f0: 1700, f1: 2600, dur: 0.1, vol: 0.02 });
      },
    },
    chainSnap: { gain: 0.9,
      // ...and it goes through a chain, into the ice behind: a bright clang, the link parting, the knife thunking in,
      // the cut end jangling
      play: (s, t) => {
        chime(s, t, [2840, 4170, 5610], 0.5, 0.09, 'triangle');
        s.noise(t, { dur: 0.05, vol: 0.32, type: 'highpass', f0: 2600, attack: 0.001 });
        crack(s, t + 0.02, 0.35);
        thump(s, t + 0.03, 240, 90, 0.12, 0.3);
        s.noise(t + 0.03, { dur: 0.09, vol: 0.12, type: 'bandpass', f0: 900, q: 1.5 });
        for (let i = 0; i < 4; i++) s.tone(t + 0.08 + i * 0.07, { type: 'triangle', f0: 2400 - i * 200, dur: 0.06, vol: 0.04 * (1 - i * 0.2) });
      },
    },
    dropLand: {
      // down onto the stone, in a crouch: a thud, a scuff, the cut chains on her cuffs jingling
      play: (s, t) => {
        thump(s, t, 110, 45, 0.18, 0.4);
        s.noise(t, { dur: 0.1, vol: 0.12, type: 'lowpass', f0: 700 });
        s.noise(t + 0.08, { dur: 0.14, vol: 0.06, type: 'bandpass', f0: 1400, q: 1.2 });
        for (let i = 0; i < 4; i++) s.tone(t + 0.04 + Math.random() * 0.2, { type: 'triangle', f0: 2000 + Math.random() * 1500, dur: 0.06, vol: 0.035 });
      },
    },
    collarGrab: {
      // two fists in your collar: cloth bunched up hard, and you jerked forward by it
      play: (s, t) => {
        s.noise(t, { dur: 0.09, vol: 0.2, type: 'bandpass', f0: 1800, f1: 700, q: 1.3, attack: 0.003 });
        s.noise(t + 0.06, { dur: 0.12, vol: 0.12, type: 'bandpass', f0: 1100, f1: 500, q: 1.1 });
        thump(s, t + 0.04, 150, 80, 0.08, 0.18);
      },
    },
    stomp: {
      // a foot brought down hard on the stone (and the room giving it back)
      play: (s, t) => {
        thump(s, t, 95, 40, 0.22, 0.5);
        s.noise(t, { dur: 0.08, vol: 0.18, type: 'lowpass', f0: 900 });
        thump(s, t + 0.16, 90, 40, 0.15, 0.12);
        thump(s, t + 0.32, 85, 40, 0.12, 0.05);
      },
    },
    crickets: { gain: 0.9,
      // a long awkward silence (somehow, in a cave): crickets, chirping away, for o.dur seconds
      play: (s, t, o) => {
        const dur = o.dur || 2.4;
        for (let at = 0.05, k = 0; at < dur - 0.2; at += 0.5 + Math.random() * 0.12, k++) {
          const f = k % 3 === 2 ? 4100 : 4500;
          for (let j = 0; j < 3; j++) s.tone(t + at + j * 0.045, { type: 'sine', f0: f, dur: 0.03, vol: 0.05, attack: 0.002 });
        }
      },
    },
    eyeOpen: { gain: 0.8,
      // she's awake: a shimmer, glassy, rising out of nothing
      play: (s, t) => {
        [1046.5, 1568, 2093].forEach((f, i) => shaped(s, t + i * 0.35, { dur: 3.2, wave: 'sine', f0: f, f1: f * 1.002, env: [[1.4, 0.03], [2.4, 0.02], [3.2, 0]] }));
        shaped(s, t, { dur: 3, type: 'highpass', f0: 5000, q: 0.7, env: [[1.6, 0.025], [3, 0]] });
      },
    },
    dread: { gain: 0.6,
      // it sinks in - something's there: one heavy beat, and strings sliding up, tight and high (o.pitch: higher or lower)
      play: (s, t, o) => {
        const p = o.pitch || 1;
        thump(s, t, 58 * p, 34, 0.5, 0.5);
        [466.2, 493.9, 698.5].forEach((f, i) => shaped(s, t + i * 0.03, { dur: 1.3, wave: 'sawtooth', f0: f * 0.94 * p, f1: f * p, filter: lp(2200), env: [[0.25, 0.035], [0.9, 0.025], [1.3, 0]] }));
        shaped(s, t, { dur: 1.2, type: 'bandpass', f0: 2400 * p, f1: 3600 * p, q: 6, env: [[0.3, 0.03], [1.2, 0]] });
      },
    },
    filmEnd: { gain: 0.7,
      // into the black: one low note, a long way down
      play: (s, t) => {
        thump(s, t, 55, 40, 2.4, 0.45, 0.05);
        shaped(s, t, { dur: 3, wave: 'triangle', f0: 82.4, f1: 80, env: [[0.3, 0.08], [3, 0]] });
      },
    },
    // --- the frostlands' creatures ----------------------------------------------------------------
    snowmanWake: {
      // a snowman that isn't just a snowman: snow cracking off it as it moves, and a deep, cold "hrrm"
      play: (s, t) => {
        crunch(s, t, 0.3, 6, 1400);
        shaped(s, t + 0.1, { dur: 0.6, wave: 'sawtooth', f0: 82, f1: 70, filter: lp(420), env: [[0.1, 0.2], [0.4, 0.16], [0.6, 0]] });
      },
    },
    snowmanThrow: {
      play: (s, t) => {
        whoosh(s, t, 700, 2000, 0.18, 0.3, 1, 0.02);
        crunch(s, t, 0.14, 2, 1600);
      },
    },
    snowmanSlap: {
      // a stick arm swung round: a swish and a dry thwack
      play: (s, t) => {
        whoosh(s, t, 1200, 3000, 0.12, 0.3, 1.4, 0.01);
        s.noise(t + 0.08, { dur: 0.04, vol: 0.4, type: 'bandpass', f0: 1900, q: 2 });
      },
    },
    snowmanHurt: {
      minGap: 0.08,
      play: (s, t) => {
        crunch(s, t, 0.34, 4, 1500);
        thump(s, t, 160, 90, 0.08, 0.2);
      },
    },
    snowmanDie: {
      // it slumps into a heap; the carrot pops out
      play: (s, t) => {
        crunch(s, t, 0.38, 8, 1200);
        s.noise(t, { dur: 0.5, vol: 0.3, type: 'lowpass', f0: 1200, f1: 300 });
        thump(s, t + 0.1, 110, 50, 0.3, 0.4);
        s.tone(t + 0.35, { type: 'sine', f0: 520, f1: 980, dur: 0.1, vol: 0.12 });
      },
    },
    golemStep: { gain: 0.8,
      // a thing of ice the size of a shed, putting its foot down
      minGap: 0.2,
      play: (s, t) => {
        thump(s, t, 70, 32, 0.32, 0.55);
        s.noise(t, { dur: 0.12, vol: 0.2, type: 'bandpass', f0: 2600, q: 2 });
      },
    },
    golemRoar: {
      // a deep, grinding roar: ice on ice
      minGap: 0.6,
      play: (s, t) => {
        shaped(s, t, { dur: 1.1, wave: 'sawtooth', f0: 58, f1: 44, filter: lp(380), env: [[0.15, 0.3], [0.8, 0.26], [1.1, 0]] });
        shaped(s, t, { dur: 1.0, type: 'bandpass', f0: 900, f1: 600, q: 2, env: [[0.2, 0.22], [0.7, 0.18], [1.0, 0]] });
        for (let i = 0; i < 6; i++) s.noise(t + 0.1 + i * 0.13, { dur: 0.04, vol: 0.14, type: 'bandpass', f0: 2800 + i * 120, q: 3 });
      },
    },
    golemWindup: {
      play: (s, t) => {
        shaped(s, t, { dur: 0.5, type: 'bandpass', f0: 300, f1: 900, q: 1, env: [[0.4, 0.3], [0.5, 0]] });
        for (let i = 0; i < 3; i++) s.noise(t + i * 0.12, { dur: 0.03, vol: 0.18, type: 'bandpass', f0: 3000, q: 3 });
      },
    },
    golemPound: { gain: 1.1,
      // both fists into the ground: a huge thump, the ice under it cracking open
      play: (s, t) => {
        thump(s, t, 80, 22, 0.7, 0.95);
        crack(s, t, 0.7);
        s.noise(t, { dur: 0.6, vol: 0.5, type: 'lowpass', f0: 2400, f1: 120 });
        for (let i = 0; i < 6; i++) s.noise(t + 0.05 + i * 0.06, { dur: 0.04, vol: 0.24, type: 'highpass', f0: 3200 });
      },
    },
    iceSpike: {
      // a spike of ice bursting up out of the ground: a crystal "shing"
      minGap: 0.05,
      play: (s, t) => {
        crack(s, t, 0.35);
        s.tone(t, { type: 'triangle', f0: 1900, f1: 2900, dur: 0.18, vol: 0.12, attack: 0.002 });
        s.tone(t, { type: 'sine', f0: 3800, f1: 4400, dur: 0.14, vol: 0.06, attack: 0.002 });
      },
    },
    golemPunch: {
      play: (s, t) => {
        whoosh(s, t, 200, 900, 0.3, 0.45, 0.9, 0.04);
        thump(s, t + 0.18, 110, 60, 0.14, 0.3);
      },
    },
    golemHurt: {
      // chips flying off it
      minGap: 0.08,
      play: (s, t) => {
        crack(s, t, 0.45);
        for (let i = 0; i < 3; i++) s.tone(t + i * 0.03, { type: 'triangle', f0: 2600 + i * 500, dur: 0.07, vol: 0.07, attack: 0.001 });
        thump(s, t, 120, 70, 0.1, 0.25);
      },
    },
    golemDie: { gain: 1.2,
      // it comes apart: a groan, then all of it shattering and crashing down
      play: (s, t) => {
        shaped(s, t, { dur: 0.7, wave: 'sawtooth', f0: 60, f1: 30, filter: lp(300), env: [[0.1, 0.3], [0.7, 0]] });
        crack(s, t + 0.45, 0.8);
        thump(s, t + 0.45, 90, 24, 0.8, 0.9);
        s.noise(t + 0.45, { dur: 0.9, vol: 0.45, type: 'highpass', f0: 3000, f1: 1800 });
        for (let i = 0; i < 14; i++) s.tone(t + 0.45 + Math.random() * 0.8, { type: 'triangle', f0: 1800 + Math.random() * 3400, dur: 0.12, vol: 0.06, attack: 0.001 });
      },
    },
    wolfHowl: { gain: 0.7,
      // a frost wolf finding you: a long howl
      minGap: 1.5,
      play: (s, t) => {
        shaped(s, t, { dur: 1.3, wave: 'sine', f0: 420, f1: 660, env: [[0.2, 0.16], [1.0, 0.14], [1.3, 0]] });
        shaped(s, t, { dur: 1.3, wave: 'triangle', f0: 425, f1: 668, env: [[0.25, 0.06], [1.0, 0.05], [1.3, 0]] });
        s.noise(t, { dur: 1.2, vol: 0.05, type: 'bandpass', f0: 900, q: 2, attack: 0.2 });
      },
    },
    wolfGrowl: {
      minGap: 0.4,
      play: (s, t) => {
        shaped(s, t, { dur: 0.45, wave: 'sawtooth', f0: 110, f1: 96, filter: lp(700), env: [[0.05, 0.16], [0.35, 0.14], [0.45, 0]] });
        s.noise(t, { dur: 0.4, vol: 0.1, type: 'bandpass', f0: 500, q: 1.5 });
      },
    },
    wolfBite: {
      // the jaws snapping shut
      play: (s, t) => {
        whoosh(s, t, 900, 2200, 0.1, 0.25, 1.2, 0.01);
        s.noise(t + 0.08, { dur: 0.03, vol: 0.5, type: 'bandpass', f0: 2200, q: 2 });
        thump(s, t + 0.08, 220, 120, 0.05, 0.2);
      },
    },
    wolfHurt: {
      // a yelp
      minGap: 0.1,
      play: (s, t) => {
        s.tone(t, { type: 'triangle', f0: 900, f1: 1400, dur: 0.1, vol: 0.18 });
        s.tone(t + 0.08, { type: 'triangle', f0: 1300, f1: 800, dur: 0.12, vol: 0.12 });
      },
    },
    wolfDie: {
      play: (s, t) => {
        s.tone(t, { type: 'triangle', f0: 800, f1: 400, dur: 0.5, vol: 0.14, attack: 0.02 });
        thump(s, t + 0.3, 140, 60, 0.2, 0.3);
        crunch(s, t + 0.3, 0.2, 4, 1300);
      },
    },
    penguinSquawk: {
      // a penguin's honk
      minGap: 0.4,
      play: (s, t) => {
        [0, 0.16].forEach((at) => s.tone(t + at, { type: 'sawtooth', f0: 620, f1: 480, dur: 0.12, vol: 0.12, filter: lp(1800), attack: 0.01 }));
      },
    },
    penguinSlide: {
      // flat on its belly and away across the snow
      play: (s, t) => {
        shaped(s, t, { dur: 0.9, type: 'bandpass', f0: 1400, f1: 900, q: 1.2, env: [[0.05, 0.3], [0.7, 0.24], [0.9, 0]] });
        crunch(s, t, 0.2, 3, 1600);
      },
    },
    penguinHurt: {
      minGap: 0.08,
      play: (s, t) => s.tone(t, { type: 'square', f0: 820, f1: 1100, dur: 0.08, vol: 0.1, filter: lp(2600) }),
    },
    penguinDie: {
      play: (s, t) => {
        s.tone(t, { type: 'sawtooth', f0: 560, f1: 260, dur: 0.45, vol: 0.12, filter: lp(1500), attack: 0.01 });
        crunch(s, t + 0.2, 0.2, 4, 1500);
      },
    },
    // --- the greenever forest ---------------------------------------------------------------------
    forestBlast: {
      // the red blast coming down through the trees: branches splintering on the way, the boom, and everything it
      // shook loose pattering down after it
      play: (s, t) => {
        for (let i = 0; i < 7; i++) crack(s, t + i * 0.022, 0.5);
        thump(s, t + 0.06, 96, 22, 1.1, 0.9);
        s.noise(t + 0.06, { dur: 0.9, vol: 0.55, type: 'lowpass', f0: 2600, f1: 140 });
        s.tone(t + 0.06, { type: 'sawtooth', f0: 280, f1: 40, dur: 0.8, vol: 0.11, filter: lp(1300) });
        leaves(s, t + 0.2, 1.9, 0.34, 26);
      },
    },
    birdsScatter: {
      // every bird for miles, leaving
      play: (s, t) => {
        for (let i = 0; i < 26; i++) s.noise(t + i * 0.045 + Math.random() * 0.03, { dur: 0.035, vol: 0.16 * (1 - i / 30), type: 'bandpass', f0: 900 + Math.random() * 900, q: 1.2 });
        for (let i = 0; i < 9; i++) s.tone(t + Math.random() * 0.8, { type: 'sine', f0: 2600 + Math.random() * 1400, f1: 3600 + Math.random() * 900, dur: 0.07, vol: 0.07 });
      },
    },
    grassThud: {
      // dropping back flat in the moss: a soft whump, leaves
      play: (s, t) => {
        thump(s, t, 125, 46, 0.22, 0.5);
        s.noise(t, { dur: 0.2, vol: 0.3, type: 'lowpass', f0: 900 });
        leaves(s, t + 0.03, 0.3, 0.2, 6);
      },
    },
    grassScrape: {
      // hands and elbows in the leaves
      play: (s, t) => {
        leaves(s, t, 0.2, 0.26, 6);
        leaves(s, t + 0.24, 0.2, 0.22, 5);
      },
    },
    grassStep: {
      // a foot set down in moss and dead leaves, as quietly as you can
      minGap: 0.08,
      play: (s, t) => {
        s.noise(t, { dur: 0.06, vol: 0.2, type: 'bandpass', f0: 1500 + Math.random() * 500, f1: 900, q: 0.8, attack: 0.012 });
        s.noise(t + 0.02, { dur: 0.03, vol: 0.09, type: 'highpass', f0: 4200 });
        thump(s, t, 92, 56, 0.05, 0.07);
      },
    },
    grassLand: {
      play: (s, t, o) => {
        thump(s, t, o.hard ? 110 : 125, 42, o.hard ? 0.2 : 0.14, o.hard ? 0.4 : 0.22);
        leaves(s, t, o.hard ? 0.26 : 0.16, o.hard ? 0.26 : 0.18, o.hard ? 7 : 4);
      },
    },
    bushRustle: { gain: 1.15,
      // something in the bushes
      minGap: 0.2,
      play: (s, t, o) => {
        const k = o.soft ? 0.4 : 1;
        shaped(s, t, { dur: 0.75, type: 'bandpass', f0: 2600, f1: 3600, q: 0.7, env: [[0.04, 0.3 * k], [0.16, 0.08 * k], [0.24, 0.34 * k], [0.4, 0.06 * k], [0.46, 0.22 * k], [0.75, 0]] });
        leaves(s, t, 0.7, 0.3 * k, o.soft ? 7 : 14);
      },
    },
    twigSnap: {
      play: (s, t) => {
        crack(s, t, 0.5);
        s.noise(t, { dur: 0.05, vol: 0.42, type: 'bandpass', f0: 1700, q: 2.4, attack: 0.001 });
        s.noise(t + 0.05, { dur: 0.03, vol: 0.2, type: 'bandpass', f0: 2300, q: 3, attack: 0.001 });
      },
    },
    acornFall: {
      // something very small, coming from a very long way up: a thin whistle, down and down
      play: (s, t, o) => {
        shaped(s, t, { dur: o.dur || 0.9, wave: 'sine', f0: 2500, f1: 780, env: [[0.2, 0.05], [(o.dur || 0.9) * 0.9, 0.12], [o.dur || 0.9, 0]] });
      },
    },
    acornBonk: {
      // tock. (right on the head)
      play: (s, t) => {
        s.tone(t, { type: 'triangle', f0: 980, f1: 620, dur: 0.09, vol: 0.42, attack: 0.001 });
        s.noise(t, { dur: 0.03, vol: 0.5, type: 'bandpass', f0: 1500, q: 3, attack: 0.001 });
        s.tone(t + 0.05, { type: 'sine', f0: 240, f1: 520, dur: 0.24, vol: 0.14 });
      },
    },
    crouchDown: {
      play: (s, t) => {
        s.noise(t, { dur: 0.14, vol: 0.2, type: 'bandpass', f0: 900, f1: 500, q: 0.9, attack: 0.03 });
        leaves(s, t + 0.08, 0.16, 0.14, 4);
      },
    },
    quiverRattle: {
      // going through your quiver: there aren't that many in there
      play: (s, t) => {
        [0, 0.09, 0.17, 0.31, 0.38].forEach((at, i) => s.tone(t + at, { type: 'triangle', f0: 1500 + (i % 3) * 260, f1: 1200, dur: 0.045, vol: 0.2, attack: 0.001 }));
        s.noise(t, { dur: 0.4, vol: 0.1, type: 'bandpass', f0: 2200, q: 1.4, attack: 0.05 });
      },
    },
    birdCall: { gain: 0.55,
      // one bird, somewhere a long way off. (It sounds like it's laughing at you)
      play: (s, t) => {
        const f = 1500 + Math.random() * 500;
        [0, 0.16, 0.3, 0.42, 0.52].forEach((at, i) => s.tone(t + at, { type: 'sine', f0: f * (1.3 - i * 0.06), f1: f * (1.02 - i * 0.05), dur: 0.1, vol: 0.12 - i * 0.015, attack: 0.012 }));
      },
    },
    // ...and what lives in it
    boarSnort: {
      minGap: 0.3,
      play: (s, t) => {
        [0, 0.15].forEach((at, i) => {
          s.tone(t + at, { type: 'sawtooth', f0: 132 - i * 14, f1: 84, dur: 0.13, vol: 0.22, filter: lp(640) });
          s.noise(t + at, { dur: 0.11, vol: 0.28, type: 'bandpass', f0: 760, f1: 420, q: 1.6 });
        });
      },
    },
    boarCharge: {
      // a squeal, and it's off
      play: (s, t) => {
        shaped(s, t, { dur: 0.42, wave: 'sawtooth', f0: 520, f1: 860, filter: lp(2200), env: [[0.06, 0.12], [0.3, 0.1], [0.42, 0]] });
        whoosh(s, t + 0.1, 300, 1100, 0.35, 0.3, 0.8, 0.1);
      },
    },
    boarStep: {
      minGap: 0.05,
      play: (s, t) => {
        thump(s, t, 104, 48, 0.09, 0.34);
        thump(s, t + 0.06, 92, 44, 0.08, 0.26);
        s.noise(t, { dur: 0.06, vol: 0.14, type: 'bandpass', f0: 1200, q: 1 });
      },
    },
    boarHit: {
      // that much pig, at that speed
      play: (s, t) => {
        thump(s, t, 170, 44, 0.26, 0.8);
        s.noise(t, { dur: 0.1, vol: 0.5, type: 'lowpass', f0: 1800, f1: 300 });
        crack(s, t, 0.3);
      },
    },
    boarHurt: { gain: 1.6,
      minGap: 0.1,
      play: (s, t) => {
        s.tone(t, { type: 'sawtooth', f0: 720, f1: 1020, dur: 0.09, vol: 0.11, filter: lp(2600) });
        s.tone(t + 0.08, { type: 'sawtooth', f0: 980, f1: 560, dur: 0.12, vol: 0.09, filter: lp(2600) });
      },
    },
    boarDie: {
      play: (s, t) => {
        s.tone(t, { type: 'sawtooth', f0: 940, f1: 210, dur: 0.55, vol: 0.12, filter: lp(2000), attack: 0.01 });
        thump(s, t + 0.35, 120, 42, 0.24, 0.5);
        leaves(s, t + 0.36, 0.3, 0.24, 7);
      },
    },
    spiderDrop: {
      // down on its thread: a zip, and a screech on top of you
      play: (s, t) => {
        shaped(s, t, { dur: 0.3, wave: 'triangle', f0: 2400, f1: 520, env: [[0.03, 0.14], [0.26, 0.12], [0.3, 0]] });
        leaves(s, t, 0.3, 0.26, 8);
        s.noise(t + 0.2, { dur: 0.3, vol: 0.3, type: 'bandpass', f0: 3400, f1: 2200, q: 3, attack: 0.02 });
        s.tone(t + 0.2, { type: 'sawtooth', f0: 1500, f1: 1900, dur: 0.24, vol: 0.05, filter: lp(4000) });
      },
    },
    spiderHiss: {
      minGap: 0.2,
      play: (s, t) => {
        s.noise(t, { dur: 0.34, vol: 0.2, type: 'bandpass', f0: 4200, f1: 5600, q: 1.8, attack: 0.08 });
        for (let i = 0; i < 5; i++) s.noise(t + i * 0.05, { dur: 0.012, vol: 0.2, type: 'bandpass', f0: 2600, q: 5, attack: 0.001 });
      },
    },
    spiderLeap: { gain: 1.4,
      play: (s, t) => {
        whoosh(s, t, 700, 2600, 0.2, 0.3, 1, 0.03);
        s.tone(t, { type: 'square', f0: 900, f1: 1500, dur: 0.1, vol: 0.04, filter: lp(3000) });
      },
    },
    spiderHurt: { gain: 1.5,
      minGap: 0.1,
      play: (s, t) => {
        for (let i = 0; i < 4; i++) s.tone(t + i * 0.028, { type: 'square', f0: 1900 - i * 180, f1: 1500 - i * 180, dur: 0.024, vol: 0.07, filter: lp(4200) });
        s.noise(t, { dur: 0.08, vol: 0.2, type: 'bandpass', f0: 1400, q: 1.4 });
      },
    },
    spiderDie: {
      play: (s, t) => {
        for (let i = 0; i < 9; i++) s.tone(t + i * 0.05, { type: 'square', f0: 1700 - i * 130, f1: 1400 - i * 130, dur: 0.035, vol: 0.07 * (1 - i / 11), filter: lp(3600) });
        s.noise(t + 0.1, { dur: 0.2, vol: 0.3, type: 'lowpass', f0: 1300, f1: 300 });
      },
    },
    webSpit: {
      play: (s, t) => {
        s.tone(t, { type: 'sine', f0: 300, f1: 900, dur: 0.1, vol: 0.2 });
        whoosh(s, t, 1200, 3200, 0.16, 0.26, 1.2, 0.01);
      },
    },
    webStick: {
      // splat
      minGap: 0.05,
      play: (s, t) => {
        s.noise(t, { dur: 0.09, vol: 0.36, type: 'lowpass', f0: 1500, f1: 400 });
        s.tone(t, { type: 'sine', f0: 420, f1: 160, dur: 0.1, vol: 0.2 });
        s.noise(t + 0.05, { dur: 0.1, vol: 0.12, type: 'highpass', f0: 3600 });
      },
    },
    webTear: {
      minGap: 0.1,
      play: (s, t) => {
        for (let i = 0; i < 7; i++) s.noise(t + i * 0.022, { dur: 0.02, vol: 0.22, type: 'bandpass', f0: 2200 + i * 300, q: 2, attack: 0.001 });
        s.tone(t + 0.1, { type: 'triangle', f0: 700, f1: 260, dur: 0.12, vol: 0.1 });
      },
    },
    snapperWake: {
      // what you thought was a flower
      play: (s, t) => {
        shaped(s, t, { dur: 0.3, wave: 'sawtooth', f0: 130, f1: 320, filter: lp(900), env: [[0.05, 0.12], [0.26, 0.14], [0.3, 0]] });
        s.tone(t + 0.28, { type: 'sine', f0: 320, f1: 880, dur: 0.09, vol: 0.3 });
        leaves(s, t, 0.3, 0.24, 7);
      },
    },
    snapperOpen: {
      minGap: 0.2,
      play: (s, t) => {
        s.noise(t, { dur: 0.36, vol: 0.22, type: 'bandpass', f0: 420, f1: 1300, q: 1.6, attack: 0.16 });
        for (let i = 0; i < 4; i++) s.tone(t + i * 0.07, { type: 'triangle', f0: 180 + i * 46, f1: 160 + i * 46, dur: 0.05, vol: 0.14 });
      },
    },
    snapperBite: {
      // all its teeth at once
      play: (s, t) => {
        whoosh(s, t, 700, 2400, 0.1, 0.34, 1, 0.01);
        s.noise(t + 0.07, { dur: 0.04, vol: 0.6, type: 'bandpass', f0: 1900, q: 2, attack: 0.001 });
        thump(s, t + 0.07, 240, 90, 0.1, 0.5);
      },
    },
    snapperSpit: {
      play: (s, t) => {
        [0, 0.07].forEach((at) => {
          s.tone(t + at, { type: 'sine', f0: 260, f1: 640, dur: 0.07, vol: 0.3 });
          s.noise(t + at, { dur: 0.05, vol: 0.26, type: 'bandpass', f0: 1200, q: 1.2 });
        });
      },
    },
    seedHit: {
      minGap: 0.05,
      play: (s, t) => {
        s.tone(t, { type: 'triangle', f0: 760, f1: 380, dur: 0.05, vol: 0.22, attack: 0.001 });
        s.noise(t, { dur: 0.04, vol: 0.2, type: 'bandpass', f0: 2000, q: 1.6 });
      },
    },
    snapperHurt: {
      minGap: 0.1,
      play: (s, t) => {
        s.tone(t, { type: 'sawtooth', f0: 420, f1: 250, dur: 0.14, vol: 0.12, filter: lp(1500) });
        s.noise(t, { dur: 0.08, vol: 0.24, type: 'bandpass', f0: 1000, q: 1.2 });
      },
    },
    snapperDie: {
      // wilting
      play: (s, t) => {
        shaped(s, t, { dur: 0.9, wave: 'sawtooth', f0: 430, f1: 88, filter: lp(1200), env: [[0.03, 0.15], [0.6, 0.1], [0.9, 0]] });
        leaves(s, t + 0.2, 0.7, 0.22, 10);
        thump(s, t + 0.75, 120, 60, 0.14, 0.3);
      },
    },
    raccoonPop: {
      // out of a bush, chittering
      play: (s, t) => {
        s.tone(t, { type: 'sine', f0: 240, f1: 900, dur: 0.12, vol: 0.2 });
        leaves(s, t, 0.22, 0.34, 10);
        for (let i = 0; i < 6; i++) s.tone(t + 0.12 + i * 0.045, { type: 'triangle', f0: 1000 + (i % 2) * 260, f1: 1180 + (i % 2) * 260, dur: 0.035, vol: 0.13 });
      },
    },
    raccoonHehe: { gain: 1.4,
      minGap: 0.3,
      play: (s, t) => {
        for (let i = 0; i < 5; i++) s.tone(t + i * 0.07, { type: 'triangle', f0: 1240 - i * 60, f1: 1000 - i * 60, dur: 0.045, vol: 0.14 });
      },
    },
    raccoonYoink: {
      play: (s, t) => {
        s.tone(t, { type: 'triangle', f0: 420, f1: 1500, dur: 0.14, vol: 0.26 });
        [0.1, 0.16, 0.2].forEach((at) => s.tone(t + at, { type: 'triangle', f0: 1700, f1: 1300, dur: 0.04, vol: 0.18, attack: 0.001 }));
      },
    },
    raccoonHurt: {
      minGap: 0.1,
      play: (s, t) => {
        s.tone(t, { type: 'triangle', f0: 1500, f1: 900, dur: 0.12, vol: 0.2 });
        s.noise(t, { dur: 0.06, vol: 0.12, type: 'bandpass', f0: 1800, q: 1.4 });
      },
    },
    raccoonDie: {
      play: (s, t) => {
        for (let i = 0; i < 5; i++) s.tone(t + i * 0.09, { type: 'triangle', f0: 1300 - i * 170, f1: 1000 - i * 170, dur: 0.07, vol: 0.18 });
        thump(s, t + 0.42, 140, 60, 0.14, 0.3);
      },
    },
    stumpWake: {
      // a very old tree, that was asleep: creaking, getting up, the ground letting go of it
      play: (s, t) => {
        shaped(s, t, { dur: 1.3, wave: 'sawtooth', f0: 46, f1: 62, filter: lp(300), env: [[0.2, 0.26], [1, 0.22], [1.3, 0]] });
        for (let i = 0; i < 12; i++) s.tone(t + 0.1 + i * 0.07, { type: 'triangle', f0: 210 + i * 12 + Math.random() * 40, f1: 170 + i * 12, dur: 0.05, vol: 0.12, attack: 0.002 });
        leaves(s, t + 0.2, 1, 0.3, 16);
        thump(s, t + 0.55, 90, 34, 0.4, 0.5);
      },
    },
    stumpRoar: {
      // and everything up in the trees, shaken loose
      minGap: 0.6,
      play: (s, t) => {
        shaped(s, t, { dur: 1.3, wave: 'sawtooth', f0: 74, f1: 50, filter: lp(520), env: [[0.35, 0.3], [1, 0.26], [1.3, 0]] });
        shaped(s, t, { dur: 1.2, type: 'bandpass', f0: 480, f1: 320, q: 2, env: [[0.35, 0.28], [0.9, 0.22], [1.2, 0]] });
        leaves(s, t + 0.35, 1.1, 0.34, 20);
      },
    },
    stumpStep: { gain: 0.8,
      minGap: 0.1,
      play: (s, t) => {
        thump(s, t, 84, 34, 0.2, 0.4);
        s.tone(t + 0.03, { type: 'triangle', f0: 230, f1: 170, dur: 0.07, vol: 0.08 });
        leaves(s, t, 0.14, 0.14, 3);
      },
    },
    stumpSwing: { gain: 1.6,
      // a branch, pulled back (wind) and let go
      play: (s, t, o) => {
        if (o.wind) {
          for (let i = 0; i < 8; i++) s.tone(t + i * 0.06, { type: 'triangle', f0: 150 + i * 26, f1: 130 + i * 26, dur: 0.05, vol: 0.13, attack: 0.002 });
          return;
        }
        whoosh(s, t, 240, 1200, 0.3, 0.6, 0.7, 0.04);
        leaves(s, t, 0.3, 0.26, 8);
      },
    },
    stumpSlam: { gain: 1.1,
      play: (s, t) => {
        thump(s, t, 92, 24, 0.6, 0.95);
        crack(s, t, 0.5);
        s.noise(t, { dur: 0.5, vol: 0.46, type: 'lowpass', f0: 1800, f1: 110 });
        leaves(s, t + 0.06, 0.6, 0.3, 12);
      },
    },
    rootRumble: {
      // something coming up, under your feet
      minGap: 0.1,
      play: (s, t) => {
        shaped(s, t, { dur: 0.5, type: 'lowpass', f0: 160, f1: 420, env: [[0.4, 0.5], [0.5, 0]] });
        for (let i = 0; i < 5; i++) s.noise(t + i * 0.09, { dur: 0.03, vol: 0.14, type: 'bandpass', f0: 900 + i * 160, q: 1.8 });
      },
    },
    rootBurst: {
      minGap: 0.05,
      play: (s, t) => {
        thump(s, t, 190, 60, 0.16, 0.55);
        crack(s, t, 0.5);
        s.noise(t, { dur: 0.16, vol: 0.4, type: 'bandpass', f0: 1300, f1: 600, q: 1 });
        leaves(s, t + 0.03, 0.3, 0.2, 6);
      },
    },
    coneThud: {
      minGap: 0.04,
      play: (s, t) => {
        thump(s, t, 210, 96, 0.08, 0.36);
        s.noise(t, { dur: 0.04, vol: 0.26, type: 'bandpass', f0: 1100, q: 2, attack: 0.001 });
      },
    },
    stumpHurt: {
      // like hitting a tree. It is hitting a tree
      minGap: 0.06,
      play: (s, t) => {
        s.tone(t, { type: 'triangle', f0: 330 + Math.random() * 50, f1: 180, dur: 0.08, vol: 0.4, attack: 0.001 });
        s.noise(t, { dur: 0.04, vol: 0.4, type: 'bandpass', f0: 900, q: 2.4, attack: 0.001 });
      },
    },
    stumpDie: {
      // timber
      play: (s, t) => {
        for (let i = 0; i < 14; i++) s.tone(t + i * 0.05 + i * i * 0.002, { type: 'triangle', f0: 340 - i * 14, f1: 240 - i * 12, dur: 0.05, vol: 0.14, attack: 0.002 });
        shaped(s, t, { dur: 1, wave: 'sawtooth', f0: 80, f1: 36, filter: lp(320), env: [[0.1, 0.24], [0.7, 0.18], [1, 0]] });
        thump(s, t + 0.95, 96, 26, 0.6, 0.8);
        leaves(s, t + 0.95, 0.9, 0.34, 18);
      },
    },
    // --- the arcane dimension ----------------------------------------------------------------------
    arcaneBlast: { gain: 0.9,
      // the red blast setting you down on rock, somewhere purple: a crack, a boom, the rock splitting under you
      // and bits of it clattering back down - and the air left ringing, glassy, everything round you knocked loose
      play: (s, t) => {
        crack(s, t, 0.9);
        thump(s, t, 104, 22, 1.2, 0.95);
        s.noise(t, { dur: 1.2, vol: 0.7, type: 'lowpass', f0: 5000, f1: 150 });
        s.tone(t, { type: 'sawtooth', f0: 300, f1: 40, dur: 0.8, vol: 0.13, filter: lp(1600) });
        s.noise(t + 0.02, { dur: 0.16, vol: 0.4, type: 'bandpass', f0: 1400, f1: 700, q: 1.2 });
        for (let i = 0; i < 14; i++) {
          const at = 0.25 + Math.random() * 1.2;
          s.noise(t + at, { dur: 0.025, vol: 0.18 * (1 - at / 2), type: 'bandpass', f0: 1600 + Math.random() * 2200, q: 2.5, attack: 0.001 });
        }
        shaped(s, t + 0.1, { dur: 2.3, wave: 'sine', f0: 1318, f1: 1306, env: [[0.3, 0.05], [1.2, 0.035], [2.3, 0]] });
        shaped(s, t + 0.1, { dur: 2.1, wave: 'sine', f0: 1976, f1: 1960, env: [[0.4, 0.035], [1.1, 0.025], [2.1, 0]] });
        for (let i = 0; i < 8; i++) s.tone(t + 0.4 + Math.random() * 1.4, { type: 'triangle', f0: 2200 + Math.random() * 2600, dur: 0.12, vol: 0.04, attack: 0.002 });
      },
    },
    rockThud: {
      // dropping back flat on the rock: hard, short, gritty (soft: something smaller coming down on it)
      play: (s, t, o) => {
        const v = o.soft ? 0.55 : 1;
        thump(s, t, 140, 50, 0.16, 0.5 * v);
        s.noise(t, { dur: 0.08, vol: 0.3 * v, type: 'bandpass', f0: 1100, f1: 600, q: 1.2, attack: 0.001 });
        for (let i = 0; i < 4; i++) s.noise(t + 0.03 + i * 0.03 + Math.random() * 0.02, { dur: 0.015, vol: 0.12 * v, type: 'bandpass', f0: 2400 + Math.random() * 1600, q: 3, attack: 0.001 });
      },
    },
    rockScrape: { gain: 1.8,
      // hands and elbows on rock: a gritty drag, and a bit of it coming loose
      play: (s, t) => {
        s.noise(t, { dur: 0.22, vol: 0.2, type: 'bandpass', f0: 1800, f1: 1200, q: 1.6, attack: 0.04 });
        s.noise(t + 0.2, { dur: 0.18, vol: 0.16, type: 'bandpass', f0: 1500, f1: 1000, q: 1.6, attack: 0.03 });
        for (let i = 0; i < 3; i++) s.noise(t + 0.1 + i * 0.09, { dur: 0.015, vol: 0.12, type: 'bandpass', f0: 3000 + Math.random() * 1500, q: 3, attack: 0.001 });
      },
    },
    rockStep: {
      // a foot on bare rock: a hard little tap
      minGap: 0.08,
      play: (s, t) => {
        s.noise(t, { dur: 0.03, vol: 0.18, type: 'bandpass', f0: 1700 + Math.random() * 500, q: 2, attack: 0.001 });
        thump(s, t, 110, 60, 0.05, 0.12);
      },
    },
    rockLand: {
      play: (s, t, o) => {
        thump(s, t, o.hard ? 130 : 150, 46, o.hard ? 0.18 : 0.12, o.hard ? 0.42 : 0.24);
        s.noise(t, { dur: o.hard ? 0.12 : 0.06, vol: o.hard ? 0.3 : 0.2, type: 'bandpass', f0: 1300, f1: 700, q: 1.3, attack: 0.001 });
        for (let i = 0; i < (o.hard ? 4 : 2); i++) s.noise(t + 0.03 + i * 0.035, { dur: 0.015, vol: 0.1, type: 'bandpass', f0: 2600 + Math.random() * 1400, q: 3, attack: 0.001 });
      },
    },
    radFizz: {
      // your hands, fizzing: a crackle that won't stop, and something bright in it
      play: (s, t) => {
        for (let i = 0; i < 16; i++) s.noise(t + Math.random() * 0.9, { dur: 0.012, vol: 0.12 + Math.random() * 0.1, type: 'highpass', f0: 3000 + Math.random() * 3000, attack: 0.001 });
        shaped(s, t, { dur: 1, type: 'bandpass', f0: 4200, f1: 5200, q: 3, env: [[0.15, 0.1], [0.7, 0.08], [1, 0]] });
        s.tone(t + 0.1, { type: 'sine', f0: 1400, f1: 2200, dur: 0.6, vol: 0.03, attack: 0.2 });
      },
    },
    radTick: { gain: 1.3,
      // some of it getting in: a little crackle
      minGap: 0.1,
      play: (s, t) => {
        for (let i = 0; i < 3; i++) s.noise(t + i * 0.04 + Math.random() * 0.02, { dur: 0.01, vol: 0.2, type: 'highpass', f0: 2600 + Math.random() * 2000, attack: 0.001 });
        s.tone(t, { type: 'square', f0: 1760, f1: 1500, dur: 0.06, vol: 0.02, filter: lp(4000) });
      },
    },
    radBurn: {
      // all of it getting in (the barrier's gone): a sizzle, and a buzz you can feel in your teeth
      minGap: 0.2,
      play: (s, t) => {
        hiss(s, t, 0.16, 0.24, 3600, 1800);
        s.tone(t, { type: 'sawtooth', f0: 96, f1: 90, dur: 0.18, vol: 0.08, filter: lp(900) });
        for (let i = 0; i < 4; i++) s.noise(t + i * 0.035 + Math.random() * 0.02, { dur: 0.012, vol: 0.2, type: 'highpass', f0: 3000, attack: 0.001 });
      },
    },
    barrierGather: { gain: 0.8,
      // the staff up, and the air's mana drawn in to it: a shimmer, rising, and a hum coming up under it
      // (played in a group of its own, so letting go of making it again cuts it off)
      play: (s, t) => {
        shaped(s, t, { dur: 1.2, wave: 'sine', f0: 220, f1: 440, env: [[0.5, 0.1], [1.0, 0.12], [1.2, 0]] });
        shaped(s, t, { dur: 1.2, wave: 'triangle', f0: 660, f1: 1320, env: [[0.6, 0.04], [1.0, 0.05], [1.2, 0]] });
        shaped(s, t, { dur: 1.2, type: 'bandpass', f0: 1500, f1: 6000, q: 1.4, env: [[0.6, 0.12], [1.0, 0.16], [1.2, 0]] });
        for (let i = 0; i < 10; i++) s.tone(t + 0.1 + i * 0.1, { type: 'sine', f0: 1600 + i * 180 + Math.random() * 200, dur: 0.1, vol: 0.025 + i * 0.003 });
      },
    },
    barrierForm: { gain: 0.7,
      // the barrier, round you: a soft whump outwards, a bright chord, and a glassy ring that hangs there, shimmering
      play: (s, t) => {
        thump(s, t, 150, 60, 0.3, 0.4);
        whoosh(s, t, 300, 2400, 0.35, 0.5, 0.9, 0.02);
        chime(s, t + 0.03, [523, 784, 1046, 1568], 1.2, 0.18, 'triangle');
        shaped(s, t + 0.05, { dur: 1.4, wave: 'sine', f0: 2093, f1: 2090, env: [[0.1, 0.05], [0.6, 0.03], [1.4, 0]] });
        shaped(s, t + 0.05, { dur: 1.4, wave: 'sine', f0: 2100, f1: 2097, env: [[0.1, 0.05], [0.6, 0.03], [1.4, 0]] });
      },
    },
    barrierCrack: {
      // a crack in it: sharp, glassy, and a ring that goes off wrong
      minGap: 0.05,
      play: (s, t) => {
        s.noise(t, { dur: 0.04, vol: 0.45, type: 'highpass', f0: 3000, attack: 0.001 });
        s.tone(t, { type: 'triangle', f0: 2960 + Math.random() * 300, f1: 2400, dur: 0.25, vol: 0.1, attack: 0.001 });
        s.tone(t, { type: 'sine', f0: 3951, f1: 3500, dur: 0.3, vol: 0.05, attack: 0.001 });
        s.tone(t, { type: 'sine', f0: 880, f1: 740, dur: 0.2, vol: 0.08 });
      },
    },
    barrierBreak: {
      // too much: it goes. Glass, everywhere, and the hum of it dropping away to nothing
      play: (s, t) => {
        s.noise(t, { dur: 0.08, vol: 0.6, type: 'highpass', f0: 2400, attack: 0.001 });
        thump(s, t, 180, 50, 0.3, 0.5);
        for (let i = 0; i < 14; i++) s.tone(t + 0.02 + i * 0.035 + Math.random() * 0.05, { type: 'sine', f0: 2600 + Math.random() * 3600, f1: 2400, dur: 0.14, vol: 0.06 });
        hiss(s, t + 0.02, 0.5, 0.18, 4500);
        s.tone(t, { type: 'triangle', f0: 1046, f1: 130, dur: 0.9, vol: 0.12, attack: 0.01 });
        s.tone(t, { type: 'sine', f0: 523, f1: 65, dur: 1.0, vol: 0.12, attack: 0.01 });
      },
    },
    barrierRattle: {
      // the barrier, shaking: a fast glassy chatter and a hum with a wobble in it (soft: just a shiver of it)
      play: (s, t, o) => {
        const n = o.soft ? 7 : 16, v = o.soft ? 0.5 : 1, gap = 0.055, d = n * gap;
        for (let i = 0; i < n; i++) {
          const fall = 1 - i / (n + 4);
          s.tone(t + i * gap + Math.random() * 0.01, { type: 'triangle', f0: 2400 + Math.random() * 900, f1: 2100, dur: 0.04, vol: 0.08 * v * fall, attack: 0.001 });
          s.noise(t + i * gap, { dur: 0.02, vol: 0.12 * v * fall, type: 'bandpass', f0: 3200, q: 3, attack: 0.001 });
        }
        shaped(s, t, { dur: d + 0.3, wave: 'sine', f0: 330, f1: 300, env: [[0.05, 0.08 * v], [d, 0.06 * v], [d + 0.3, 0]] });
        shaped(s, t, { dur: d + 0.3, wave: 'sine', f0: 341, f1: 310, env: [[0.05, 0.08 * v], [d, 0.06 * v], [d + 0.3, 0]] });
      },
    },
    crystalSing: {
      // now and then, somewhere off in it, the crystals: a slow glassy chord, like a wet finger round a glass
      minGap: 4,
      play: (s, t) => {
        const chord = pick([[1318, 1976, 2637], [1175, 1760, 2349], [1397, 2093, 2794]]);
        chord.forEach((f, i) => {
          const at = i * 0.35, d = 3.2 - at, v = 0.035 / (1 + i * 0.4);
          shaped(s, t + at, { dur: d, wave: 'sine', f0: f, f1: f * 1.002, env: [[0.9, v], [d * 0.62, v * 0.85], [d, 0]] });
          shaped(s, t + at, { dur: d, wave: 'sine', f0: f * 1.004, env: [[0.9, v * 0.6], [d * 0.62, v * 0.5], [d, 0]] });
        });
      },
    },
    // --- ...and what lives in it ----------------------------------------------------------------
    miteChitter: { gain: 2.5,
      // it's seen you (and your barrier): a fast, dry chitter
      minGap: 0.3,
      play: (s, t) => {
        for (let i = 0; i < 7; i++) s.tone(t + i * 0.032, { type: 'square', f0: 2600 + (i % 2) * 500, f1: 2200 + (i % 2) * 500, dur: 0.02, vol: 0.05, filter: lp(5000) });
        s.noise(t, { dur: 0.22, vol: 0.08, type: 'bandpass', f0: 3800, q: 3 });
      },
    },
    miteStep: { gain: 2.5,
      // tiny feet on rock
      minGap: 0.06,
      play: (s, t) => {
        for (let i = 0; i < 3; i++) s.noise(t + i * 0.025, { dur: 0.008, vol: 0.08, type: 'bandpass', f0: 3200 + Math.random() * 1200, q: 4, attack: 0.001 });
      },
    },
    miteLeap: { gain: 1.6,
      // hup
      play: (s, t) => {
        s.tone(t, { type: 'square', f0: 900, f1: 2200, dur: 0.08, vol: 0.05, filter: lp(4000) });
        whoosh(s, t, 1200, 3000, 0.12, 0.16, 1.2, 0.01);
      },
    },
    miteLatch: {
      // on: little claws clicking onto the barrier, and it rings
      play: (s, t) => {
        s.noise(t, { dur: 0.02, vol: 0.3, type: 'bandpass', f0: 2800, q: 2, attack: 0.001 });
        s.noise(t + 0.03, { dur: 0.02, vol: 0.22, type: 'bandpass', f0: 3400, q: 2, attack: 0.001 });
        chime(s, t, [1760, 2637], 0.3, 0.06, 'triangle');
      },
    },
    miteGnaw: { gain: 2.8,
      // chewing on the barrier: a crunch of it, and the barrier whining
      minGap: 0.12,
      play: (s, t, o) => {
        const p = o.pitch || 1;
        for (let i = 0; i < 3; i++) s.noise(t + i * 0.035, { dur: 0.025, vol: 0.16, type: 'bandpass', f0: 2600 * p + Math.random() * 600, q: 2.5, attack: 0.002 });
        s.tone(t, { type: 'triangle', f0: 1480 * p, f1: 1240 * p, dur: 0.12, vol: 0.035 });
      },
    },
    miteBite: { gain: 1.5,
      // a nip (no barrier: it's you it's after)
      minGap: 0.08,
      play: (s, t) => {
        s.noise(t, { dur: 0.03, vol: 0.4, type: 'bandpass', f0: 2400, q: 2, attack: 0.001 });
        s.tone(t, { type: 'triangle', f0: 1200, f1: 700, dur: 0.05, vol: 0.12, attack: 0.001 });
      },
    },
    miteHurt: { gain: 1.6,
      // a squeak, and a chip off its crystal
      minGap: 0.08,
      play: (s, t) => {
        s.tone(t, { type: 'square', f0: 2200, f1: 3000, dur: 0.06, vol: 0.05, filter: lp(5000) });
        s.tone(t + 0.02, { type: 'triangle', f0: 3520, f1: 3300, dur: 0.1, vol: 0.06, attack: 0.001 });
        s.noise(t, { dur: 0.04, vol: 0.18, type: 'bandpass', f0: 1800, q: 1.4 });
      },
    },
    miteDie: {
      // pop. Its crystal going out with a little tinkle
      play: (s, t) => {
        s.tone(t, { type: 'square', f0: 2600, f1: 900, dur: 0.14, vol: 0.05, filter: lp(4000) });
        s.noise(t, { dur: 0.06, vol: 0.26, type: 'highpass', f0: 2200, attack: 0.001 });
        for (let i = 0; i < 5; i++) s.tone(t + 0.04 + i * 0.04, { type: 'sine', f0: 2800 + Math.random() * 2400, dur: 0.1, vol: 0.05 });
      },
    },
    bookOpen: {
      // its covers creaking open, and the pages riffling
      minGap: 0.3,
      play: (s, t) => {
        shaped(s, t, { dur: 0.3, wave: 'sawtooth', f0: 38, f1: 64, filter: { type: 'bandpass', freq: 900 }, env: [[0.05, 0.22], [0.25, 0.18], [0.3, 0]] });
        for (let i = 0; i < 9; i++) s.noise(t + 0.08 + i * 0.026, { dur: 0.02, vol: 0.16, type: 'bandpass', f0: 2400 + Math.random() * 1400, q: 1.4, attack: 0.002 });
      },
    },
    bookSnap: {
      // shut! (soft: falling shut, on the ground)
      minGap: 0.08,
      play: (s, t, o) => {
        const v = o.soft ? 0.5 : 1;
        s.noise(t, { dur: 0.05, vol: 0.5 * v, type: 'bandpass', f0: 900, q: 1.2, attack: 0.001 });
        thump(s, t, 220, 90, 0.08, 0.4 * v);
        s.noise(t, { dur: 0.1, vol: 0.12 * v, type: 'bandpass', f0: 2600, q: 1, attack: 0.002 });
      },
    },
    bookGrowl: { gain: 0.6,
      // a growl, out of a book. Papery
      minGap: 0.5,
      play: (s, t) => {
        shaped(s, t, { dur: 0.6, wave: 'sawtooth', f0: 70, f1: 58, filter: lp(700), env: [[0.08, 0.2], [0.45, 0.16], [0.6, 0]] });
        shaped(s, t, { dur: 0.55, type: 'bandpass', f0: 1100, f1: 800, q: 2, env: [[0.08, 0.14], [0.4, 0.1], [0.55, 0]] });
        for (let i = 0; i < 5; i++) s.noise(t + 0.05 + i * 0.1, { dur: 0.03, vol: 0.08, type: 'bandpass', f0: 3000, q: 1.4 });
      },
    },
    runeCast: {
      // a rune, spat out (each one of a volley a little higher: pitch)
      minGap: 0.05,
      play: (s, t, o) => {
        const p = o.pitch || 1;
        s.tone(t, { type: 'triangle', f0: 700 * p, f1: 1400 * p, dur: 0.1, vol: 0.12 });
        s.tone(t + 0.02, { type: 'sine', f0: 1760 * p, dur: 0.18, vol: 0.05 });
        whoosh(s, t, 1500, 3600, 0.12, 0.16, 1.4, 0.01);
      },
    },
    runeHit: {
      // one of its runes, on you: a stinging zap
      minGap: 0.05,
      play: (s, t) => {
        s.tone(t, { type: 'square', f0: 1300, f1: 300, dur: 0.12, vol: 0.07, filter: lp(3000) });
        hiss(s, t, 0.1, 0.25, 2600);
        thump(s, t, 200, 80, 0.08, 0.2);
      },
    },
    runeFizz: {
      // one that missed, going out against the rock
      minGap: 0.05,
      play: (s, t, o) => {
        const p = o.pitch || 1;
        hiss(s, t, 0.18, 0.2, 3000 * p, 900);
        s.tone(t, { type: 'triangle', f0: 1400 * p, f1: 500 * p, dur: 0.14, vol: 0.06 });
      },
    },
    bookSwoop: {
      // down at you, flapping
      play: (s, t) => {
        whoosh(s, t, 400, 1600, 0.4, 0.4, 0.8, 0.12);
        for (let i = 0; i < 4; i++) s.noise(t + i * 0.08, { dur: 0.05, vol: 0.18, type: 'bandpass', f0: 900, f1: 500, q: 1.4, attack: 0.005 });
      },
    },
    bookHurt: { gain: 1.8,
      // a slap on the leather, and its pages flapping
      minGap: 0.08,
      play: (s, t) => {
        s.noise(t, { dur: 0.06, vol: 0.4, type: 'bandpass', f0: 1100, f1: 600, q: 1.4, attack: 0.001 });
        s.tone(t, { type: 'sawtooth', f0: 300, f1: 200, dur: 0.1, vol: 0.06, filter: lp(1200) });
        for (let i = 0; i < 4; i++) s.noise(t + 0.04 + i * 0.03, { dur: 0.02, vol: 0.1, type: 'bandpass', f0: 2800 + Math.random() * 1000, q: 1.4 });
      },
    },
    bookDie: {
      // its pages, everywhere: a long riffle, and a groan going down
      play: (s, t) => {
        for (let i = 0; i < 18; i++) s.noise(t + i * 0.03 + Math.random() * 0.02, { dur: 0.025, vol: 0.16 * (1 - i / 22), type: 'bandpass', f0: 2200 + Math.random() * 2000, q: 1.3, attack: 0.002 });
        shaped(s, t, { dur: 0.7, wave: 'sawtooth', f0: 110, f1: 50, filter: lp(700), env: [[0.05, 0.16], [0.5, 0.1], [0.7, 0]] });
      },
    },
    shardSnort: {
      // a sniff, and a snort
      minGap: 0.3,
      play: (s, t) => {
        s.noise(t, { dur: 0.12, vol: 0.18, type: 'bandpass', f0: 1400, f1: 2000, q: 2, attack: 0.04 });
        s.noise(t + 0.16, { dur: 0.14, vol: 0.3, type: 'bandpass', f0: 800, f1: 450, q: 1.6 });
        s.tone(t + 0.16, { type: 'sawtooth', f0: 120, f1: 80, dur: 0.12, vol: 0.14, filter: lp(600) });
      },
    },
    shardCurl: {
      // into a ball: all its plates clattering shut
      minGap: 0.2,
      play: (s, t) => {
        for (let i = 0; i < 6; i++) s.tone(t + i * 0.04 + Math.random() * 0.015, { type: 'triangle', f0: 1800 + Math.random() * 1400, f1: 1500, dur: 0.06, vol: 0.08, attack: 0.001 });
        s.noise(t, { dur: 0.25, vol: 0.14, type: 'bandpass', f0: 2400, q: 1.6, attack: 0.02 });
        thump(s, t + 0.22, 150, 80, 0.08, 0.2);
      },
    },
    shardRoll: {
      // and off it goes
      play: (s, t) => {
        s.noise(t, { dur: 0.3, vol: 0.3, type: 'bandpass', f0: 600, f1: 1600, q: 1, attack: 0.03 });
        thump(s, t, 120, 60, 0.15, 0.3);
        crunch(s, t, 0.2, 4, 1600);
      },
    },
    shardRumble: {
      // rolling over the rock (a bit of it, every turn)
      minGap: 0.06,
      play: (s, t) => {
        thump(s, t, 90, 50, 0.1, 0.2);
        s.noise(t, { dur: 0.1, vol: 0.12, type: 'lowpass', f0: 600 });
        s.tone(t, { type: 'triangle', f0: 2000 + Math.random() * 800, f1: 1800, dur: 0.04, vol: 0.04, attack: 0.001 });
      },
    },
    shardHit: {
      // bowled over by a ball of crystal (or it rolling into your guard, like a wall)
      minGap: 0.1,
      play: (s, t) => {
        thump(s, t, 160, 40, 0.28, 0.75);
        s.noise(t, { dur: 0.12, vol: 0.45, type: 'lowpass', f0: 2200, f1: 300 });
        chime(s, t, [2349, 3136], 0.25, 0.1, 'triangle');
        crack(s, t, 0.35);
      },
    },
    shardClaw: { gain: 1.6,
      // a swipe, crystal claws first
      play: (s, t) => {
        whoosh(s, t, 500, 2200, 0.16, 0.4, 1, 0.02);
        s.tone(t + 0.06, { type: 'triangle', f0: 2600, f1: 2000, dur: 0.06, vol: 0.06, attack: 0.001 });
      },
    },
    shardTink: {
      // hitting its plates while it's curled up: you're not getting in
      minGap: 0.05,
      play: (s, t, o) => {
        const p = o.pitch || 1;
        s.tone(t, { type: 'triangle', f0: 2093 * p, f1: 2000 * p, dur: 0.18, vol: 0.14, attack: 0.001 });
        s.tone(t, { type: 'sine', f0: 3136 * p, dur: 0.12, vol: 0.06, attack: 0.001 });
        crack(s, t, 0.25);
      },
    },
    shardHurt: {
      // a grunt, and a chip off it
      minGap: 0.08,
      play: (s, t) => {
        s.tone(t, { type: 'sawtooth', f0: 170, f1: 110, dur: 0.14, vol: 0.14, filter: lp(800) });
        s.noise(t, { dur: 0.06, vol: 0.26, type: 'bandpass', f0: 1200, q: 1.4 });
        s.tone(t + 0.01, { type: 'triangle', f0: 2600, f1: 2300, dur: 0.06, vol: 0.05, attack: 0.001 });
      },
    },
    shardDie: {
      // down it goes, and all its crystals with it
      play: (s, t) => {
        shaped(s, t, { dur: 0.7, wave: 'sawtooth', f0: 150, f1: 60, filter: lp(700), env: [[0.05, 0.16], [0.45, 0.12], [0.7, 0]] });
        thump(s, t + 0.45, 120, 40, 0.3, 0.5);
        for (let i = 0; i < 10; i++) s.tone(t + 0.45 + Math.random() * 0.5, { type: 'triangle', f0: 1800 + Math.random() * 2600, f1: 1600, dur: 0.08, vol: 0.05, attack: 0.001 });
      },
    },
    watchSee: {
      // an eye, opening, and looking right at you: a wet blink, and an eerie note
      minGap: 0.4,
      play: (s, t) => {
        s.noise(t, { dur: 0.08, vol: 0.18, type: 'lowpass', f0: 900, f1: 300 });
        shaped(s, t + 0.05, { dur: 0.7, wave: 'sine', f0: 620, f1: 930, env: [[0.2, 0.08], [0.5, 0.06], [0.7, 0]] });
        shaped(s, t + 0.05, { dur: 0.7, wave: 'sine', f0: 627, f1: 941, env: [[0.2, 0.06], [0.5, 0.05], [0.7, 0]] });
      },
    },
    watchAim: { gain: 0.8,
      // its gaze, on you: a whine, climbing, for as long as it takes (dur). In a group: spoil the shot and it's cut off
      play: (s, t, o) => {
        const d = o.dur || 1.2;
        shaped(s, t, { dur: d, wave: 'sine', f0: 700, f1: 1900, env: [[0.1, 0.05], [d - 0.05, 0.09], [d, 0]] });
        shaped(s, t, { dur: d, wave: 'triangle', f0: 1400, f1: 3800, env: [[0.1, 0.012], [d - 0.05, 0.03], [d, 0]] });
      },
    },
    watchLock: { gain: 3,
      // locked on: two sharp pips
      play: (s, t) => {
        [0, 0.09].forEach((at) => s.tone(t + at, { type: 'square', f0: 2637, dur: 0.06, vol: 0.06, filter: lp(5000) }));
      },
    },
    watchBeam: {
      // and it lets go: a hot pink zap, all the way down to the rock
      play: (s, t) => {
        s.tone(t, { type: 'sawtooth', f0: 1800, f1: 200, dur: 0.3, vol: 0.09, filter: lp(3600) });
        s.tone(t, { type: 'square', f0: 900, f1: 120, dur: 0.28, vol: 0.06, filter: lp(2400) });
        hiss(s, t, 0.3, 0.4, 2000);
        thump(s, t + 0.03, 160, 50, 0.2, 0.3);
      },
    },
    watchHurt: {
      // a wince (from an eye): a squelch, and a whine
      minGap: 0.08,
      play: (s, t) => {
        s.noise(t, { dur: 0.07, vol: 0.3, type: 'lowpass', f0: 1200, f1: 400 });
        s.tone(t, { type: 'sine', f0: 1500, f1: 1100, dur: 0.16, vol: 0.1 });
      },
    },
    watchDie: {
      // the light going out of it, and the crystals that went round it coming down
      play: (s, t) => {
        s.tone(t, { type: 'sine', f0: 1200, f1: 180, dur: 0.7, vol: 0.12, attack: 0.01 });
        s.tone(t, { type: 'sine', f0: 1212, f1: 182, dur: 0.7, vol: 0.08, attack: 0.01 });
        s.noise(t, { dur: 0.1, vol: 0.25, type: 'lowpass', f0: 1000, f1: 300 });
        for (let i = 0; i < 8; i++) s.tone(t + 0.1 + i * 0.06 + Math.random() * 0.04, { type: 'triangle', f0: 2400 + Math.random() * 2400, f1: 2200, dur: 0.08, vol: 0.05, attack: 0.001 });
      },
    },
    hatPeek: {
      // a hat, lifting itself a little to look at you. Hm?
      minGap: 0.3,
      play: (s, t) => {
        s.noise(t, { dur: 0.12, vol: 0.14, type: 'bandpass', f0: 700, q: 1.2, attack: 0.03 });
        s.tone(t + 0.1, { type: 'sine', f0: 520, f1: 700, dur: 0.12, vol: 0.12 });
        s.tone(t + 0.24, { type: 'sine', f0: 780, f1: 1040, dur: 0.14, vol: 0.12 });
      },
    },
    hatHop: {
      // boing (land: a soft felt thump)
      minGap: 0.08,
      play: (s, t, o) => {
        if (o.land) {
          thump(s, t, 140, 70, 0.08, 0.22);
          s.noise(t, { dur: 0.05, vol: 0.12, type: 'lowpass', f0: 900 });
          return;
        }
        s.tone(t, { type: 'sine', f0: 260, f1: 620, dur: 0.14, vol: 0.14 });
        s.tone(t + 0.02, { type: 'triangle', f0: 400, f1: 900, dur: 0.12, vol: 0.04 });
      },
    },
    hatBonk: {
      // bonk
      play: (s, t) => {
        s.tone(t, { type: 'triangle', f0: 880, f1: 640, dur: 0.12, vol: 0.3, attack: 0.001 });
        s.tone(t, { type: 'sine', f0: 440, f1: 330, dur: 0.16, vol: 0.2, attack: 0.001 });
        thump(s, t, 200, 90, 0.1, 0.3);
      },
    },
    hatFlip: {
      // over it goes, the brim catching the air
      play: (s, t) => {
        whoosh(s, t, 500, 1800, 0.25, 0.3, 1, 0.04);
        s.tone(t, { type: 'sine', f0: 300, f1: 900, dur: 0.2, vol: 0.1 });
      },
    },
    hatRummage: { gain: 1.4,
      // something in there. A lot of somethings, by the sound of it
      play: (s, t) => {
        for (let i = 0; i < 7; i++) {
          const at = i * 0.09 + Math.random() * 0.04;
          if (i % 2) s.noise(t + at, { dur: 0.06, vol: 0.14, type: 'bandpass', f0: 600 + Math.random() * 600, q: 1.2 });
          else s.tone(t + at, { type: 'triangle', f0: 300 + Math.random() * 500, f1: 200, dur: 0.05, vol: 0.12 });
        }
        s.tone(t + 0.36, { type: 'triangle', f0: 1400, f1: 1300, dur: 0.06, vol: 0.06 });
      },
    },
    hatPop: {
      // out it comes: pop!
      play: (s, t) => {
        s.tone(t, { type: 'sine', f0: 300, f1: 1400, dur: 0.07, vol: 0.3 });
        s.noise(t, { dur: 0.05, vol: 0.3, type: 'bandpass', f0: 1800, q: 1.2, attack: 0.001 });
        hiss(s, t + 0.04, 0.2, 0.06, 5000);
      },
    },
    tada: {
      // ta-da!
      minGap: 0.3,
      play: (s, t) => {
        s.tone(t, { type: 'sine', f0: 400, f1: 1200, dur: 0.05, vol: 0.15 });
        [[523, 659, 784], [784, 988, 1175]].forEach((chord, i) => chord.forEach((f) => s.tone(t + 0.02 + i * 0.12, { type: 'square', f0: f, dur: i ? 0.5 : 0.1, vol: 0.03, filter: lp(2600) })));
        for (let i = 0; i < 5; i++) s.tone(t + 0.16 + i * 0.05, { type: 'sine', f0: 2400 + Math.random() * 2000, dur: 0.08, vol: 0.025 });
      },
    },
    doveFlap: { gain: 1.5,
      // a dove, off and away
      play: (s, t) => {
        for (let i = 0; i < 6; i++) s.noise(t + i * 0.09, { dur: 0.06, vol: 0.2 * (1 - i / 8), type: 'bandpass', f0: 1000, f1: 600, q: 1.2, attack: 0.008 });
        s.tone(t + 0.15, { type: 'sine', f0: 600, f1: 520, dur: 0.18, vol: 0.05 });
      },
    },
    hatHurt: {
      // thwap. It's felt
      minGap: 0.08,
      play: (s, t) => {
        s.noise(t, { dur: 0.06, vol: 0.36, type: 'bandpass', f0: 800, f1: 450, q: 1.2, attack: 0.001 });
        thump(s, t, 180, 90, 0.08, 0.2);
        s.tone(t + 0.02, { type: 'square', f0: 900, f1: 1300, dur: 0.07, vol: 0.04, filter: lp(3000) });
      },
    },
    hatDie: { gain: 2,
      // flattened: pff - and a sad trombone (wah, wah, wah, waaah)
      play: (s, t) => {
        s.noise(t, { dur: 0.16, vol: 0.3, type: 'lowpass', f0: 900, f1: 200 });
        [[392, 0.18], [370, 0.18], [349, 0.18], [330, 0.7]].forEach(([f, d], i) => {
          s.tone(t + 0.2 + i * 0.22, { type: 'sawtooth', f0: f, f1: f * (i === 3 ? 0.94 : 0.98), dur: d, vol: 0.06, attack: 0.03, filter: lp(1200) });
        });
      },
    },
    rabbitHop: {
      minGap: 0.1,
      play: (s, t) => {
        thump(s, t, 160, 90, 0.05, 0.12);
        s.noise(t, { dur: 0.03, vol: 0.06, type: 'bandpass', f0: 1400, q: 1.4 });
      },
    },
    rabbitKick: {
      // both back feet
      play: (s, t) => {
        whoosh(s, t, 600, 2000, 0.1, 0.2, 1, 0.01);
        thump(s, t + 0.05, 220, 90, 0.08, 0.3);
      },
    },
    rabbitHurt: { gain: 2,
      minGap: 0.08,
      play: (s, t) => {
        s.tone(t, { type: 'square', f0: 1800, f1: 2400, dur: 0.07, vol: 0.05, filter: lp(4000) });
      },
    },
    rabbitPoof: {
      // it was never really there: a puff of smoke, and confetti
      play: (s, t) => {
        s.noise(t, { dur: 0.35, vol: 0.3, type: 'lowpass', f0: 2400, f1: 250 });
        s.tone(t, { type: 'sine', f0: 900, f1: 300, dur: 0.16, vol: 0.12 });
        for (let i = 0; i < 4; i++) s.tone(t + 0.05 + i * 0.05, { type: 'sine', f0: 2200 + Math.random() * 2000, dur: 0.08, vol: 0.03 });
      },
    },
    // --- the frost goblins (js/game/play/cave-foes.js) -------------------------------------------------
    goblinChatter: {
      // a goblin talking: a nasal little squeak a syllable (pitch: its voice, in Hz)
      minGap: 0.03,
      play: (s, t, o) => {
        const f = o.pitch || 360;
        s.tone(t, { type: 'square', f0: f, f1: f * 1.18, dur: 0.055, vol: 0.06, filter: lp(2400) });
      },
    },
    goblinCackle: {
      // a giggle, the nasty kind: quick "heh"s, falling (pitch: times higher or lower)
      minGap: 0.3,
      play: (s, t, o) => {
        const k = o.pitch || 1;
        for (let i = 0; i < 6; i++) {
          const f = 640 * k * (1 - i * 0.045);
          s.tone(t + i * 0.075, { type: 'square', f0: f, f1: f * 0.78, dur: 0.06, vol: 0.07, filter: lp(2600), attack: 0.006 });
          s.noise(t + i * 0.075, { dur: 0.04, vol: 0.05, type: 'bandpass', f0: 2600, q: 1.5 });
        }
      },
    },
    goblinYell: {
      // a war whoop: "yaaah!" (pitch: times higher or lower)
      minGap: 0.12,
      play: (s, t, o) => {
        const k = o.pitch || 1;
        shaped(s, t, { dur: 0.42, wave: 'sawtooth', f0: 520 * k, f1: 700 * k, filter: lp(2200), env: [[0.04, 0.09], [0.3, 0.07], [0.42, 0]] });
        shaped(s, t, { dur: 0.42, wave: 'square', f0: 780 * k, f1: 1040 * k, filter: lp(2600), env: [[0.05, 0.03], [0.3, 0.025], [0.42, 0]] });
      },
    },
    goblinHurt: {
      minGap: 0.08,
      play: (s, t) => {
        s.tone(t, { type: 'square', f0: 900, f1: 1350, dur: 0.08, vol: 0.08, filter: lp(2800) });
        s.noise(t, { dur: 0.05, vol: 0.12, type: 'bandpass', f0: 1800, q: 1.4 });
      },
    },
    goblinDie: {
      // a long whine, all the way down, and it's on the floor
      play: (s, t) => {
        s.tone(t, { type: 'square', f0: 1000, f1: 280, dur: 0.45, vol: 0.08, filter: lp(2400) });
        thump(s, t + 0.4, 140, 60, 0.12, 0.25);
        crunch(s, t + 0.4, 0.16, 3, 1500);
      },
    },
    goblinYelp: {
      minGap: 0.1,
      play: (s, t) => s.tone(t, { type: 'square', f0: 1100, f1: 1600, dur: 0.1, vol: 0.07, filter: lp(3000) }),
    },
    goblinSwing: {
      // a club over the head and down
      play: (s, t) => whoosh(s, t, 500, 1700, 0.18, 0.32, 1, 0.03),
    },
    goblinJab: {
      play: (s, t) => whoosh(s, t, 1300, 3200, 0.1, 0.26, 1.6, 0.01),
    },
    goblinLand: {
      minGap: 0.06,
      play: (s, t) => {
        thump(s, t, 160, 70, 0.08, 0.2);
        crunch(s, t, 0.12, 3, 1600);
      },
    },
    goblinHop: {
      minGap: 0.06,
      play: (s, t) => {
        whoosh(s, t, 900, 1800, 0.08, 0.12, 1.2, 0.01);
        s.tone(t, { type: 'square', f0: 700, f1: 900, dur: 0.05, vol: 0.03, filter: lp(2000) });
      },
    },
    snowScoop: {
      // a handful of snow, scooped up and packed
      play: (s, t) => {
        crunch(s, t, 0.2, 3, 1700);
        crunch(s, t + 0.16, 0.14, 4, 2100);
      },
    },
    iceTrickle: {
      // bits of ice coming down off the roof: something's up there
      play: (s, t) => {
        for (let i = 0; i < 9; i++) s.tone(t + Math.random() * 0.5, { type: 'sine', f0: 3000 + Math.random() * 3000, dur: 0.05, vol: 0.03 + Math.random() * 0.03 });
        s.noise(t, { dur: 0.5, vol: 0.08, type: 'highpass', f0: 4500, attack: 0.1 });
      },
    },
    // --- the ring -------------------------------------------------------------------------------------
    crowdCheer: {
      // the crowd going wild: a roar of them, and a lot of squeaky little "yeah!"s in it
      minGap: 0.4,
      play: (s, t) => {
        shaped(s, t, { dur: 1.2, type: 'bandpass', f0: 900, f1: 1300, q: 0.7, env: [[0.15, 0.22], [0.6, 0.16], [1.2, 0]] });
        for (let i = 0; i < 14; i++) {
          const f = 480 + Math.random() * 420, at = t + Math.random() * 0.8;
          s.tone(at, { type: 'square', f0: f, f1: f * 1.3, dur: 0.12 + Math.random() * 0.1, vol: 0.025, filter: lp(2200), attack: 0.02 });
        }
      },
    },
    crowdBoo: {
      // "booo": a lot of them, low (for goblins), and not happy
      minGap: 0.5,
      play: (s, t) => {
        for (let i = 0; i < 7; i++) {
          const f = 250 + Math.random() * 110, at = t + Math.random() * 0.2;
          shaped(s, at, { dur: 0.8, wave: 'sawtooth', f0: f, f1: f * 0.82, filter: lp(800), env: [[0.12, 0.035], [0.6, 0.03], [0.8, 0]] });
        }
        shaped(s, t, { dur: 0.9, type: 'bandpass', f0: 500, f1: 380, q: 1, env: [[0.15, 0.1], [0.9, 0]] });
      },
    },
    crowdGasp: {
      // "ooh!": a sharp breath in, all round the ring
      minGap: 0.3,
      play: (s, t) => {
        s.noise(t, { dur: 0.3, vol: 0.2, type: 'bandpass', f0: 600, f1: 1500, q: 1.2, attack: 0.05 });
        for (let i = 0; i < 6; i++) {
          const f = 380 + Math.random() * 240, at = t + 0.05 + Math.random() * 0.12;
          shaped(s, at, { dur: 0.45, wave: 'sine', f0: f, f1: f * 1.15, env: [[0.06, 0.04], [0.3, 0.03], [0.45, 0]] });
        }
      },
    },
    crowdChant: {
      // stamping and chanting: four stamps, "hey!" on each
      play: (s, t) => {
        for (let i = 0; i < 4; i++) {
          const at = t + i * 0.36;
          thump(s, at, 110, 50, 0.14, 0.35);
          s.noise(at, { dur: 0.08, vol: 0.18, type: 'lowpass', f0: 900 });
          [420, 470, 530].forEach((f) => s.tone(at + 0.03, { type: 'square', f0: f * (0.97 + Math.random() * 0.06), f1: f * 1.12, dur: 0.14, vol: 0.022, filter: lp(2000), attack: 0.01 }));
        }
      },
    },
    crowdFlee: {
      // and they run for it: feet scattering every which way, squeals going off into the dark
      play: (s, t) => {
        for (let i = 0; i < 22; i++) crunch(s, t + Math.random() * 1.4, 0.06 + Math.random() * 0.06, 2, 1400);
        for (let i = 0; i < 7; i++) {
          const f = 800 + Math.random() * 500, at = t + Math.random() * 1;
          s.tone(at, { type: 'square', f0: f, f1: f * 0.6, dur: 0.25, vol: 0.03, filter: lp(2400) });
        }
      },
    },
    warHorn: {
      // a horn (a big goblin's, a long way off in the dark): two notes a fifth apart, swelling, and a growl in it
      minGap: 1,
      play: (s, t) => {
        shaped(s, t, { dur: 1.5, wave: 'sawtooth', f0: 146.8, f1: 141, filter: lp(900), env: [[0.25, 0.13], [1.1, 0.11], [1.5, 0]] });
        shaped(s, t, { dur: 1.5, wave: 'sawtooth', f0: 220, f1: 212, filter: lp(1100), env: [[0.3, 0.06], [1.1, 0.05], [1.5, 0]] });
        shaped(s, t, { dur: 1.5, type: 'bandpass', f0: 300, q: 3, env: [[0.25, 0.05], [1.5, 0]] });
      },
    },
    waveClear: {
      // all of them down: a little fanfare
      play: (s, t) => {
        [523, 659, 784].forEach((f, i) => s.tone(t + i * 0.09, { type: 'square', f0: f, dur: 0.2, vol: 0.05, filter: lp(3000) }));
        chime(s, t + 0.27, [1046, 1318, 1568], 0.7, 0.08, 'triangle');
      },
    },
    // --- the camp ---------------------------------------------------------------------------------------
    tentFlap: {
      // a flap of hide pushed aside: heavy, and flapping back
      play: (s, t) => {
        whoosh(s, t, 300, 900, 0.25, 0.3, 0.9, 0.04);
        [0.18, 0.26, 0.33].forEach((at, i) => s.noise(t + at, { dur: 0.05, vol: 0.18 - i * 0.04, type: 'bandpass', f0: 700, q: 1.2 }));
      },
    },
    chestOpen: {
      // an old chest's lid: the latch, a creak all the way up, and it's open
      play: (s, t) => {
        s.noise(t, { dur: 0.03, vol: 0.3, type: 'bandpass', f0: 2600, q: 3, attack: 0.002 });
        shaped(s, t + 0.04, { dur: 0.55, wave: 'sawtooth', f0: 170, f1: 250, filter: lp(900), env: [[0.05, 0.06], [0.4, 0.05], [0.55, 0]] });
        shaped(s, t + 0.04, { dur: 0.55, type: 'bandpass', f0: 900, f1: 1300, q: 5, env: [[0.05, 0.08], [0.5, 0]] });
        thump(s, t + 0.6, 120, 70, 0.1, 0.22);
      },
    },
    coatRustle: {
      // a heavy coat moved about: thick cloth, and fur
      minGap: 0.15,
      play: (s, t) => {
        [0, 0.09, 0.2].forEach((at, i) => s.noise(t + at, { dur: 0.14, vol: 0.28 - i * 0.05, type: 'bandpass', f0: 900 + i * 250, f1: 600, q: 0.9, attack: 0.03 }));
      },
    },
    coatOn: {
      // into it: a whump of coat round your shoulders, and the zip, all the way up
      play: (s, t) => {
        s.noise(t, { dur: 0.22, vol: 0.4, type: 'lowpass', f0: 1200, f1: 300, attack: 0.02 });
        thump(s, t, 110, 60, 0.12, 0.2);
        for (let i = 0; i < 16; i++) s.noise(t + 0.3 + i * 0.022, { dur: 0.012, vol: 0.12, type: 'bandpass', f0: 2200 + i * 110, q: 4, attack: 0.001 });
      },
    },
    hoodUp: {
      // the hood up over your head: fur round your ears, and it's quieter in there
      play: (s, t) => {
        s.noise(t, { dur: 0.16, vol: 0.26, type: 'bandpass', f0: 1100, f1: 700, q: 1, attack: 0.03 });
        thump(s, t + 0.08, 180, 120, 0.06, 0.08);
      },
    },
    // --- the cell -----------------------------------------------------------------------------------------
    lockRattle: {
      // a padlock yanked at: it clanks about on its hasp
      minGap: 0.06,
      play: (s, t) => {
        for (let i = 0; i < 5; i++) {
          const at = t + i * 0.045 + Math.random() * 0.015;
          s.tone(at, { type: 'triangle', f0: 1800 + Math.random() * 900, dur: 0.06, vol: 0.05 });
          s.noise(at, { dur: 0.025, vol: 0.12, type: 'bandpass', f0: 3800 + Math.random() * 1200, q: 3, attack: 0.001 });
        }
      },
    },
    lockClank: {
      // a fist on the lock (and the door behind it): a dull clank, ringing a little
      minGap: 0.06,
      play: (s, t) => {
        thump(s, t, 160, 70, 0.1, 0.32);
        s.tone(t, { type: 'square', f0: 910, f1: 880, dur: 0.22, vol: 0.04, filter: lp(2400) });
        s.tone(t, { type: 'triangle', f0: 1347, f1: 1320, dur: 0.3, vol: 0.04 });
        s.noise(t, { dur: 0.05, vol: 0.2, type: 'bandpass', f0: 2000, q: 1.5, attack: 0.002 });
      },
    },
    lockKick: {
      // a foot (or a shoulder) into an iron door: a boom, and the door ringing
      minGap: 0.06,
      play: (s, t) => {
        thump(s, t, 95, 45, 0.25, 0.5);
        s.noise(t, { dur: 0.12, vol: 0.3, type: 'lowpass', f0: 1400, f1: 200 });
        [220, 331, 517].forEach((f, i) => s.tone(t, { type: 'triangle', f0: f, f1: f * 0.99, dur: 0.7 - i * 0.15, vol: 0.05 / (1 + i * 0.4) }));
        for (let i = 0; i < 3; i++) s.tone(t + 0.05 + i * 0.05, { type: 'triangle', f0: 2100 + Math.random() * 600, dur: 0.05, vol: 0.03 }); // (the lock, jumping)
      },
    },
    lockStrain: {
      // everything you've got, and the iron giving a little: a creak, a grind
      minGap: 0.2,
      play: (s, t) => {
        shaped(s, t, { dur: 0.7, wave: 'sawtooth', f0: 72, f1: 64, filter: lp(500), env: [[0.1, 0.1], [0.55, 0.08], [0.7, 0]] });
        shaped(s, t, { dur: 0.7, type: 'bandpass', f0: 620, f1: 820, q: 6, env: [[0.1, 0.12], [0.6, 0.1], [0.7, 0]] });
        for (let i = 0; i < 4; i++) s.tone(t + 0.1 + Math.random() * 0.5, { type: 'triangle', f0: 1900 + Math.random() * 800, dur: 0.04, vol: 0.025 });
      },
    },
    lockBreak: {
      // ha: the shackle snaps - a crack, a ping, the iron tearing
      play: (s, t) => {
        crack(s, t, 0.7);
        s.tone(t, { type: 'triangle', f0: 2600, f1: 2500, dur: 0.6, vol: 0.09 });
        s.tone(t, { type: 'triangle', f0: 3900, f1: 3800, dur: 0.4, vol: 0.05 });
        s.noise(t, { dur: 0.25, vol: 0.4, type: 'bandpass', f0: 3000, f1: 900, q: 1.2 });
        thump(s, t, 180, 60, 0.18, 0.5);
      },
    },
    cellDoorCrash: {
      // ...and the door goes with it, right off its hinges: iron screaming, the hinges letting go, everything rattling
      play: (s, t) => {
        shaped(s, t, { dur: 0.4, wave: 'sawtooth', f0: 520, f1: 140, filter: lp(1600), env: [[0.02, 0.14], [0.3, 0.1], [0.4, 0]] });
        shaped(s, t, { dur: 0.35, type: 'bandpass', f0: 1800, f1: 600, q: 4, env: [[0.02, 0.2], [0.35, 0]] });
        crack(s, t + 0.04, 0.5);
        crack(s, t + 0.11, 0.4);
        for (let i = 0; i < 6; i++) s.tone(t + 0.05 + Math.random() * 0.35, { type: 'triangle', f0: 900 + Math.random() * 1600, dur: 0.08, vol: 0.04 });
      },
    },
    lockBit: {
      // a bit of the lock bouncing on the ice
      minGap: 0.05,
      play: (s, t) => {
        s.tone(t, { type: 'triangle', f0: 2300 + Math.random() * 500, dur: 0.07, vol: 0.06 });
        s.noise(t, { dur: 0.02, vol: 0.1, type: 'bandpass', f0: 4000, q: 2, attack: 0.001 });
      },
    },
    // --- the cave -----------------------------------------------------------------------------------------
    caveGust: {
      // the blizzard gusting in at the mouth: a rush of it, and snow hissing in
      minGap: 2,
      play: (s, t) => {
        shaped(s, t, { dur: 2, type: 'bandpass', f0: 380, f1: 900, q: 0.8, env: [[0.5, 0.26], [1.2, 0.16], [2, 0]] });
        s.noise(t + 0.2, { dur: 1.4, vol: 0.06, type: 'highpass', f0: 5000, attack: 0.4 });
      },
    },
    caveDrip: {
      // water dripping somewhere in the dark, and the cave giving it back (pitch: times higher or lower)
      minGap: 0.5,
      play: (s, t, o) => {
        const k = o.pitch || 1;
        [0, 0.21, 0.42].forEach((at, i) => s.tone(t + at, { type: 'sine', f0: 1300 * k, f1: 2500 * k, dur: 0.06, vol: 0.05 / (1 + i * 1.6), attack: 0.002 }));
      },
    },
    // --- the gate at the end of the forest (js/game/play/forest-gate.js) -----------------------------------
    gateReveal: {
      // a gate, of all things: a low swell, a fifth over it, hanging there
      play: (s, t) => {
        shaped(s, t, { dur: 2.6, wave: 'sine', f0: 65.4, f1: 65.4, env: [[0.6, 0.22], [1.8, 0.16], [2.6, 0]] });
        shaped(s, t + 0.1, { dur: 2.4, wave: 'triangle', f0: 98, f1: 98, filter: lp(900), env: [[0.7, 0.1], [1.6, 0.08], [2.4, 0]] });
        shaped(s, t + 0.3, { dur: 2, wave: 'triangle', f0: 392, f1: 392, env: [[0.6, 0.035], [1.4, 0.03], [2, 0]] });
        hiss(s, t, 1.6, 0.03, 5000);
      },
    },
    gateGrab: {
      // a hand on the doors (planks, iron): a knock, a scuff of boots on the wood
      minGap: 0.06,
      play: (s, t, o) => {
        const v = o.volume || 1;
        thump(s, t, 210, 110, 0.06, 0.22 * v);
        s.noise(t, { dur: 0.05, vol: 0.14 * v, type: 'bandpass', f0: 900, q: 1.4, attack: 0.003 });
        s.noise(t + 0.05, { dur: 0.1, vol: 0.1 * v, type: 'bandpass', f0: 1300, f1: 700, q: 0.9, attack: 0.01 });
      },
    },
    gateLeap: {
      // up, a long way, for the next one: a rush of air, and a hand slapping onto it
      play: (s, t) => {
        whoosh(s, t, 500, 1600, 0.22, 0.2, 0.9, 0.02);
        thump(s, t + 0.26, 220, 120, 0.06, 0.26);
        s.noise(t + 0.26, { dur: 0.05, vol: 0.16, type: 'bandpass', f0: 1000, q: 1.4, attack: 0.002 });
      },
    },
    gateSlip: {
      // your hand goes: a scrape down the wood, and you jolt to a stop on the hold under you
      play: (s, t) => {
        s.noise(t, { dur: 0.32, vol: 0.22, type: 'bandpass', f0: 1800, f1: 500, q: 1.1, attack: 0.01 });
        thump(s, t + 0.3, 160, 70, 0.1, 0.32);
        s.noise(t + 0.3, { dur: 0.08, vol: 0.14, type: 'lowpass', f0: 1200, f1: 300 });
      },
    },
    gateHaul: {
      // over the rail: boots scrabbling, the iron taking your weight, a long breath out
      play: (s, t) => {
        for (let i = 0; i < 3; i++) s.noise(t + i * 0.07, { dur: 0.06, vol: 0.12, type: 'bandpass', f0: 1200 - i * 150, q: 1, attack: 0.005 });
        chime(s, t + 0.2, [330, 660], 0.4, 0.05, 'triangle');
        s.noise(t + 0.35, { dur: 0.6, vol: 0.06, type: 'bandpass', f0: 700, f1: 400, q: 0.7, attack: 0.1 });
      },
    },
    castleReveal: { gain: 0.6,
      // you open your eyes, over the top of the gate, and there's the kingdom: a harp run up, the air filling with light -
      // and at `hit` seconds (the cut to it), all of it at once, ringing on. (In D: the kingdom's own song comes in under it)
      play: (s, t, o) => {
        const hit = o.hit || 1.2, run = [220, 293.7, 370, 440, 493.9, 587.3, 740, 880, 987.8, 1174.7];
        run.forEach((f, i) => {
          const at = t + 0.12 + (hit - 0.16) * (i / run.length) ** 0.9, v = 0.05 + i * 0.008;
          s.tone(at, { type: 'triangle', f0: f, f1: f, dur: 0.9, vol: v });
          s.tone(at, { type: 'sine', f0: f * 2, f1: f * 2, dur: 0.5, vol: v * 0.4 });
        });
        shaped(s, t, { dur: hit + 0.5, type: 'highpass', f0: 3200, f1: 6800, q: 0.5, env: [[hit * 0.5, 0.02], [hit, 0.11], [hit + 0.5, 0]] });
        const T = t + hit;
        thump(s, T, 74, 36, 1.3, 0.6);
        s.noise(T, { dur: 2.8, vol: 0.1, type: 'highpass', f0: 5200, f1: 3800, attack: 0.01 });
        [73.4, 110, 146.8, 220].forEach((f, i) => shaped(s, T, { dur: 3, wave: 'sawtooth', f0: f, f1: f, filter: lp(620), env: [[0.05, 0.075 - i * 0.01], [1.2, 0.04], [3, 0]] }));
        [587.3, 740, 880, 1174.7, 1480].forEach((f, i) => s.tone(T + i * 0.035, { type: 'sine', f0: f, f1: f, dur: 3 - i * 0.25, vol: 0.075 - i * 0.008 }));
      },
    },
    // --- the elven kingdom (js/game/states/kingdom-state.js) -----------------------------------------------
    elfHuh: {
      // somebody's noticed something: "hm?" (a little rising note)
      minGap: 0.4,
      play: (s, t, o) => {
        const v = o.volume || 1;
        shaped(s, t, { dur: 0.22, wave: 'triangle', f0: 520, f1: 640, env: [[0.02, 0.06 * v], [0.16, 0.05 * v], [0.22, 0]] });
        shaped(s, t + 0.18, { dur: 0.2, wave: 'triangle', f0: 700, f1: 880, env: [[0.02, 0.07 * v], [0.14, 0.05 * v], [0.2, 0]] });
      },
    },
    spotted: {
      // seen: a hard stab, high and low at once
      play: (s, t) => {
        thump(s, t, 120, 50, 0.3, 0.6);
        shaped(s, t, { dur: 0.5, wave: 'sawtooth', f0: 880, f1: 860, filter: lp(2600), env: [[0.01, 0.12], [0.2, 0.06], [0.5, 0]] });
        shaped(s, t, { dur: 0.5, wave: 'sawtooth', f0: 1318, f1: 1290, filter: lp(3200), env: [[0.01, 0.08], [0.2, 0.04], [0.5, 0]] });
        crack(s, t, 0.3);
      },
    },
    pigeons: {
      // pigeons off the street, all at once: a clatter of wings
      minGap: 0.5,
      play: (s, t) => {
        for (let i = 0; i < 10; i++) s.noise(t + i * 0.042 + Math.random() * 0.02, { dur: 0.05, vol: 0.2 * (1 - i * 0.07), type: 'bandpass', f0: 800 + Math.random() * 800, q: 1.3, attack: 0.004 });
        s.noise(t, { dur: 0.45, vol: 0.06, type: 'bandpass', f0: 1400, f1: 900, q: 0.8, attack: 0.03 });
      },
    },
    houseDoor: {
      // in (or out) through somebody's door, quietly: the latch, the old hinges
      minGap: 0.2,
      play: (s, t) => {
        s.noise(t, { dur: 0.04, vol: 0.14, type: 'bandpass', f0: 2600, q: 2, attack: 0.002 });
        shaped(s, t + 0.05, { dur: 0.35, wave: 'sawtooth', f0: 300, f1: 420, filter: lp(1200), env: [[0.1, 0.025], [0.3, 0.02], [0.35, 0]] });
        thump(s, t + 0.42, 130, 80, 0.08, 0.16);
      },
    },
    boltShut: {
      // the bolt across the door: iron dragged through iron, and home with a clunk
      play: (s, t) => {
        s.noise(t, { dur: 0.3, vol: 0.18, type: 'bandpass', f0: 2400, f1: 3200, q: 3, attack: 0.02 });
        shaped(s, t, { dur: 0.3, wave: 'sawtooth', f0: 180, f1: 220, filter: lp(1400), env: [[0.05, 0.04], [0.28, 0.03], [0.3, 0]] });
        thump(s, t + 0.3, 170, 70, 0.1, 0.4);
        chime(s, t + 0.3, [1240, 2030], 0.3, 0.05, 'triangle');
      },
    },
    doorPound: {
      // something big on the other side of the door, hitting it: a deep boom, the planks and the bolt rattling
      minGap: 0.15,
      play: (s, t) => {
        thump(s, t, 95, 40, 0.32, 0.8);
        s.noise(t, { dur: 0.14, vol: 0.45, type: 'lowpass', f0: 1400, f1: 200 });
        for (let i = 0; i < 4; i++) s.noise(t + 0.06 + i * 0.05, { dur: 0.04, vol: 0.12, type: 'bandpass', f0: 1800 + i * 200, q: 3, attack: 0.002 });
        chime(s, t + 0.04, [880, 1460], 0.2, 0.03, 'triangle');
      },
    },
    elfCheck: {
      // right, that's it: "oh?" - and somebody's coming over to look (two notes, the second one not letting it go)
      minGap: 0.4,
      play: (s, t) => {
        shaped(s, t, { dur: 0.16, wave: 'triangle', f0: 700, f1: 560, env: [[0.02, 0.09], [0.12, 0.06], [0.16, 0]] });
        shaped(s, t + 0.17, { dur: 0.36, wave: 'triangle', f0: 560, f1: 940, env: [[0.03, 0.1], [0.28, 0.08], [0.36, 0]] });
        shaped(s, t + 0.17, { dur: 0.36, wave: 'square', f0: 280, f1: 470, filter: lp(1100), env: [[0.03, 0.03], [0.28, 0.025], [0.36, 0]] });
      },
    },
    bootsRush: {
      // the two of them coming at you flat out: boots, boots, boots, louder and louder
      play: (s, t) => {
        for (let i = 0; i < 13; i++) {
          const at = t + i * 0.052 + Math.random() * 0.012, k = 0.35 + (i / 12) * 0.65;
          thump(s, at, 150 - (i % 2) * 24, 62, 0.07, 0.34 * k);
          s.noise(at, { dur: 0.04, vol: 0.2 * k, type: 'bandpass', f0: 760 + (i % 2) * 180, q: 1, attack: 0.002 });
          if (i % 3 === 0) s.tone(at, { type: 'triangle', f0: 1500 + Math.random() * 700, dur: 0.04, vol: 0.03 * k }); // (mail, jingling)
        }
      },
    },
    leapAt: {
      // off the ground, straight at you: a swish of cape and mail
      minGap: 0.05,
      play: (s, t) => {
        whoosh(s, t, 420, 1500, 0.34, 0.5, 0.9, 0.03);
        thump(s, t, 190, 110, 0.07, 0.22);
        chime(s, t + 0.02, [1720, 2380], 0.12, 0.03, 'triangle');
      },
    },
    pileOn: {
      // a guard, landing on you, armour and all: the wind going out of you, plates clattering (heavy: the second one, on top)
      minGap: 0.05,
      play: (s, t, o) => {
        const k = o.heavy ? 1.15 : 1;
        thump(s, t, 125 / k, 38, 0.3, 0.8 * k);
        s.noise(t, { dur: 0.13, vol: 0.5, type: 'lowpass', f0: 1200, f1: 220 });
        for (let i = 0; i < 5; i++) {
          const at = t + 0.015 + i * 0.035 + Math.random() * 0.015;
          chime(s, at, [900 + Math.random() * 500, 1700 + Math.random() * 700], 0.12, 0.05 * (1 - i * 0.14), 'triangle');
        }
        shaped(s, t + 0.05, { dur: 0.26, wave: 'sawtooth', f0: 230 / k, f1: 110 / k, filter: lp(700), env: [[0.02, 0.09], [0.12, 0.05], [0.26, 0]] }); // ("oof")
      },
    },
    cuffClack: {
      // an iron cuff, snapped shut round a wrist: the ratchet running, and home - clack - and the links swinging
      minGap: 0.05,
      play: (s, t) => {
        for (let i = 0; i < 4; i++) s.noise(t + i * 0.014, { dur: 0.012, vol: 0.2, type: 'bandpass', f0: 3400 + i * 260, q: 3, attack: 0.001 });
        const at = t + 0.062;
        s.noise(at, { dur: 0.05, vol: 0.55, type: 'bandpass', f0: 2300, f1: 1300, q: 1.1, attack: 0.001 });
        thump(s, at, 240, 120, 0.06, 0.4);
        chime(s, at, [1480, 2610, 3890], 0.26, 0.07, 'triangle');
        for (let i = 0; i < 3; i++) s.tone(at + 0.1 + i * 0.07, { type: 'triangle', f0: 2700 - i * 260, dur: 0.05, vol: 0.035 * (1 - i * 0.25), attack: 0.002 });
      },
    },
    cuffTug: {
      // you, pulling at them: the links gone taut, and that's as far as they go
      minGap: 0.1,
      play: (s, t) => {
        for (let i = 0; i < 4; i++) s.tone(t + i * 0.022, { type: 'triangle', f0: 1900 + Math.random() * 900, dur: 0.05, vol: 0.06, attack: 0.002 });
        s.noise(t + 0.08, { dur: 0.05, vol: 0.3, type: 'bandpass', f0: 1700, q: 1.6, attack: 0.001 });
        chime(s, t + 0.08, [1160, 1930], 0.22, 0.05, 'triangle');
      },
    },
    gateRattle: {
      // iron bars, shaken by somebody very angry
      minGap: 0.1,
      play: (s, t) => {
        for (let i = 0; i < 5; i++) {
          const at = t + i * 0.05 + Math.random() * 0.02;
          s.tone(at, { type: 'triangle', f0: 600 + Math.random() * 500, dur: 0.06, vol: 0.05 });
          s.noise(at, { dur: 0.03, vol: 0.12, type: 'bandpass', f0: 2200, q: 2, attack: 0.002 });
        }
        thump(s, t, 160, 90, 0.08, 0.2);
      },
    },
    // --- round the back of it: the cutscene (js/game/films/commotion-film.js), and the ambush (js/game/play/ambush.js) ---
    commotion: {
      // something going on, a way off through the trees: feet in the leaves, two men keeping their voices down, somebody
      // who isn't (all of it round the edges: no words in it) (near: not such a way off)
      play: (s, t, o) => {
        const k = o.near ? 1.5 : 1, lo = lp(o.near ? 1500 : 850);
        // the men: low, and gruff, in turns
        const men = [[0, 118, 0.16], [0.2, 132, 0.12], [0.36, 108, 0.24], [0.98, 92, 0.14], [1.16, 101, 0.3], [1.86, 124, 0.12], [2.02, 112, 0.26]];
        for (const [at, f, d] of men) {
          shaped(s, t + at, { dur: d, wave: 'sawtooth', f0: f, f1: f * 0.86, filter: { type: 'bandpass', freq: 480 }, env: [[0.03, 0.17 * k], [d * 0.7, 0.13 * k], [d, 0]] });
          shaped(s, t + at, { dur: d, wave: 'triangle', f0: f, f1: f * 0.86, filter: lo, env: [[0.03, 0.12 * k], [d * 0.7, 0.09 * k], [d, 0]] });
        }
        // ...and her
        for (const [at, f0, f1, d] of [[0.66, 430, 560, 0.2], [1.52, 520, 640, 0.12], [1.66, 600, 410, 0.24]]) {
          shaped(s, t + at, { dur: d, wave: 'sawtooth', f0, f1, filter: { type: 'bandpass', freq: 1150 }, env: [[0.03, 0.1 * k], [d * 0.6, 0.08 * k], [d, 0]] });
          shaped(s, t + at, { dur: d, wave: 'triangle', f0, f1, filter: lp(1400), env: [[0.03, 0.06 * k], [d * 0.6, 0.05 * k], [d, 0]] });
        }
        leaves(s, t + 0.5, 0.7, 0.13 * k, 10);
        leaves(s, t + 1.5, 0.8, 0.15 * k, 12);
        thump(s, t + 0.72, 130, 60, 0.12, 0.2 * k);
        thump(s, t + 1.74, 120, 55, 0.14, 0.24 * k);
      },
    },
    standoff: {
      // nobody moving: two low notes that don't get on, a pulse under them, and something very thin and high (dur: how long, s)
      play: (s, t, o) => {
        const d = o.dur || 30, hold = (a, b) => [[2.4, a], [d * 0.5, b], [d - 3, a], [d, 0]];
        shaped(s, t, { dur: d, wave: 'sawtooth', f0: 49, f1: 48.4, filter: lp(320), env: hold(0.05, 0.06) });
        shaped(s, t, { dur: d, wave: 'sawtooth', f0: 51.9, f1: 51.6, filter: lp(300), env: hold(0.05, 0.06) });
        shaped(s, t + 2, { dur: d - 2, wave: 'triangle', f0: 880, f1: 932, env: [[6, 0.006], [d * 0.6, 0.011], [d - 5, 0.012], [d - 2, 0]] });
        shaped(s, t + 2, { dur: d - 2, wave: 'triangle', f0: 886, f1: 940, env: [[6, 0.006], [d * 0.6, 0.011], [d - 5, 0.012], [d - 2, 0]] });
        for (let i = 0; 1.6 + i * 1.24 < d - 2; i++) {
          const at = t + 1.6 + i * 1.24;
          thump(s, at, 66, 44, 0.3, 0.13, 0.012);
          thump(s, at + 0.3, 60, 42, 0.26, 0.08, 0.012);
        }
      },
    },
    shoveOff: {
      // two hands in the chest, and off you go backwards
      play: (s, t) => {
        s.noise(t, { dur: 0.07, vol: 0.5, type: 'lowpass', f0: 1500, f1: 400, attack: 0.002 });
        thump(s, t, 170, 62, 0.15, 0.62);
        whoosh(s, t + 0.03, 900, 320, 0.32, 0.34, 0.9, 0.02);
      },
    },
    knifeOut: {
      // a knife, out of its sheath, by somebody who isn't in a hurry
      play: (s, t) => {
        s.noise(t, { dur: 0.13, vol: 0.36, type: 'bandpass', f0: 2600, f1: 5600, q: 2.2, attack: 0.03 });
        chime(s, t + 0.1, [3136, 4699, 6272], 0.42, 0.07, 'triangle');
      },
    },
    arrowStuck: {
      // an arrow, in somebody: the whip of it getting there, a thud, and the shaft going on shivering
      play: (s, t) => {
        crack(s, t, 0.5);
        thump(s, t, 210, 66, 0.15, 0.78);
        s.noise(t, { dur: 0.09, vol: 0.55, type: 'lowpass', f0: 1300, f1: 380, attack: 0.002 });
        for (let i = 0; i < 6; i++) s.tone(t + 0.05 + i * 0.034, { type: 'triangle', f0: 268 - i * 8, dur: 0.032, vol: 0.13 * (1 - i * 0.14), attack: 0.004 });
      },
    },
    knifeFling: {
      // ...and what he had in that hand, going off end over end
      play: (s, t) => {
        chime(s, t, [2217, 3520], 0.2, 0.09, 'triangle');
        for (let i = 0; i < 6; i++) s.noise(t + 0.06 + i * 0.075, { dur: 0.05, vol: 0.24 * (1 - i * 0.13), type: 'bandpass', f0: 1900 + i * 160, q: 2, attack: 0.02 });
      },
    },
    bowCreak: {
      // the string held all the way back: wood and string, complaining
      play: (s, t) => {
        for (let i = 0; i < 7; i++) s.noise(t + i * 0.052 + Math.random() * 0.012, { dur: 0.026, vol: 0.8 * (0.7 + (i % 2) * 0.3), type: 'bandpass', f0: 640 + i * 34, q: 2.4, attack: 0.003 });
        s.tone(t, { type: 'sawtooth', f0: 104, f1: 122, dur: 0.38, vol: 0.16, attack: 0.05, filter: { type: 'bandpass', freq: 620, q: 2 } });
      },
    },
    // --- ...and after it: the rest of the spies (js/game/play/spy-foes.js) ---
    spyStep: {
      // feet that would rather you didn't hear them, in leaves that would rather you did (soft: they've nearly managed it)
      minGap: 0.07,
      play: (s, t, o) => {
        const k = o.soft ? 0.5 : 1;
        leaves(s, t, 0.05, 0.3 * k, 3);
        thump(s, t, 118, 62, 0.05, 0.14 * k);
      },
    },
    spyHop: {
      // off the ground and away: a push, and cloth snapping round after it
      minGap: 0.08,
      play: (s, t) => {
        whoosh(s, t, 420, 1500, 0.2, 0.42, 0.9, 0.03);
        s.noise(t + 0.05, { dur: 0.05, vol: 0.3, type: 'bandpass', f0: 1100, f1: 700, q: 1.4, attack: 0.004 });
        s.noise(t + 0.13, { dur: 0.05, vol: 0.18, type: 'bandpass', f0: 1300, f1: 800, q: 1.4, attack: 0.004 });
      },
    },
    spyDrop: {
      // out of a tree, straight down at you: cloth, going like a flag
      play: (s, t) => {
        whoosh(s, t, 1500, 420, 0.4, 0.5, 0.8, 0.06);
        for (let i = 0; i < 6; i++) s.noise(t + 0.04 + i * 0.052, { dur: 0.03, vol: 0.3 * (0.5 + i * 0.1), type: 'bandpass', f0: 760 + (i % 2) * 260, q: 1.6, attack: 0.004 });
        leaves(s, t, 0.3, 0.2, 7);
      },
    },
    spyEyes: {
      // somebody's looking at you: two very small notes that shouldn't be next to each other
      play: (s, t) => {
        shaped(s, t, { dur: 0.8, wave: 'triangle', f0: 1244, f1: 1232, env: [[0.05, 0.07], [0.3, 0.05], [0.8, 0]] });
        shaped(s, t + 0.08, { dur: 0.8, wave: 'triangle', f0: 1318, f1: 1312, env: [[0.05, 0.06], [0.3, 0.045], [0.8, 0]] });
        thump(s, t, 74, 52, 0.4, 0.3, 0.04);
      },
    },
    spyWind: {
      // here it comes: steel, turned over in a hand
      minGap: 0.12,
      play: (s, t) => {
        chime(s, t, [2637, 3951], 0.2, 0.1, 'triangle');
        s.noise(t, { dur: 0.09, vol: 0.2, type: 'bandpass', f0: 3000, f1: 5200, q: 2.4, attack: 0.02 });
      },
    },
    spyLunge: {
      // right through where you were standing
      play: (s, t) => {
        thump(s, t, 140, 60, 0.09, 0.3);
        whoosh(s, t, 700, 3400, 0.2, 0.62, 1, 0.02);
        s.noise(t + 0.05, { dur: 0.12, vol: 0.24, type: 'highpass', f0: 4600, attack: 0.02 });
      },
    },
    spySlash: {
      // and back up through it: quick, thin
      play: (s, t) => {
        whoosh(s, t, 1500, 4600, 0.13, 0.55, 1.3, 0.015);
        chime(s, t + 0.04, [3322], 0.16, 0.04, 'triangle');
      },
    },
    spyHurt: {
      // through a mask, and not wanting to be heard (pitch: up, for the ones who are higher)
      minGap: 0.12,
      play: (s, t, o) => {
        const p = (o.pitch || 1) * (0.94 + Math.random() * 0.12);
        shaped(s, t, { dur: 0.17, wave: 'sawtooth', f0: 168 * p, f1: 112 * p, filter: { type: 'bandpass', freq: 520 * p }, env: [[0.015, 0.3], [0.08, 0.2], [0.17, 0]] });
        s.noise(t, { dur: 0.1, vol: 0.12, type: 'bandpass', f0: 900 * p, f1: 600 * p, q: 1.4, attack: 0.01 });
      },
    },
    spyDie: {
      // the wind out of them, and down on to their knees
      play: (s, t, o) => {
        const p = o.pitch || 1;
        shaped(s, t, { dur: 0.6, wave: 'sawtooth', f0: 190 * p, f1: 84 * p, filter: { type: 'bandpass', freq: 560 * p }, env: [[0.03, 0.32], [0.22, 0.24], [0.6, 0]] });
        s.noise(t + 0.05, { dur: 0.4, vol: 0.12, type: 'bandpass', f0: 1000 * p, f1: 500 * p, q: 1.2, attack: 0.05 });
        thump(s, t + 0.34, 120, 58, 0.12, 0.34);
        leaves(s, t + 0.34, 0.14, 0.2, 5);
      },
    },
    smokeBomb: {
      // a pop, and smoke going everywhere (soft: not much of one)
      minGap: 0.08,
      play: (s, t, o) => {
        const k = o.soft ? 0.55 : 1;
        s.noise(t, { dur: 0.05, vol: 0.6 * k, type: 'lowpass', f0: 2400, f1: 700, attack: 0.002 });
        thump(s, t, 210, 70, 0.12, 0.6 * k);
        shaped(s, t + 0.02, { dur: 0.7, type: 'bandpass', f0: 2200, f1: 700, q: 0.7, env: [[0.03, 0.34 * k], [0.25, 0.16 * k], [0.7, 0]] });
      },
    },
    knifeThrow: {
      // one knife, on its way (fan: three of them)
      minGap: 0.06,
      play: (s, t, o) => {
        for (let i = 0; i < (o.fan ? 3 : 1); i++) {
          whoosh(s, t + i * 0.028, 2000 + i * 300, 4600, 0.12, 0.42, 1.6, 0.01);
          chime(s, t + i * 0.028, [3136 + i * 330], 0.14, 0.05, 'triangle');
        }
      },
    },
    knifeHit: {
      // it got you
      minGap: 0.05,
      play: (s, t) => {
        s.noise(t, { dur: 0.05, vol: 0.5, type: 'bandpass', f0: 2600, f1: 1200, q: 1.1, attack: 0.001 });
        thump(s, t, 200, 78, 0.1, 0.55);
        s.noise(t + 0.02, { dur: 0.09, vol: 0.26, type: 'lowpass', f0: 1200, f1: 400 });
      },
    },
    knifeStick: {
      // ...it didn't: into the ground, and humming about it
      minGap: 0.05,
      play: (s, t) => {
        thump(s, t, 230, 110, 0.05, 0.4);
        s.noise(t, { dur: 0.03, vol: 0.32, type: 'bandpass', f0: 1900, q: 1.6, attack: 0.001 });
        for (let i = 0; i < 4; i++) s.tone(t + 0.03 + i * 0.03, { type: 'triangle', f0: 620 - i * 20, dur: 0.03, vol: 0.08 * (1 - i * 0.2), attack: 0.003 });
      },
    },
    // --- ...the light going (js/game/play/dark-forest.js), and what was waiting in the dark (js/game/play/forest-soul.js) ---
    skyDark: {
      // every sunbeam there is, going out, and the sky after them: everything sliding down, and something very big under it
      play: (s, t) => {
        [659, 494, 392, 311, 233].forEach((f, i) => shaped(s, t + i * 0.42, { dur: 1.5, wave: 'triangle', f0: f, f1: f * 0.7, filter: lp(1500), env: [[0.08, 0.1], [0.5, 0.06], [1.5, 0]] }));
        shaped(s, t, { dur: 4.6, wave: 'sawtooth', f0: 62, f1: 36, filter: lp(240), env: [[1.6, 0.3], [3.2, 0.36], [4.6, 0]] });
        shaped(s, t + 0.2, { dur: 4.4, wave: 'sawtooth', f0: 65.5, f1: 38.4, filter: lp(240), env: [[1.6, 0.24], [3.2, 0.3], [4.4, 0]] });
        shaped(s, t, { dur: 3.8, type: 'bandpass', f0: 1500, f1: 240, q: 0.8, env: [[0.7, 0.24], [2, 0.18], [3.8, 0]] });
        thump(s, t + 2.3, 52, 26, 1.8, 0.7, 0.05);
      },
    },
    fogRoll: {
      // the fog, all of it at once, shutting: low, and soft, and a lot of it
      play: (s, t) => {
        shaped(s, t, { dur: 3.4, type: 'lowpass', f0: 130, f1: 560, env: [[1.4, 0.75], [2, 0.7], [3.4, 0]] });
        shaped(s, t + 0.2, { dur: 3, wave: 'sine', f0: 44, f1: 34, env: [[1.2, 0.4], [2, 0.36], [3, 0]] });
        shaped(s, t + 0.4, { dur: 2.4, type: 'bandpass', f0: 520, f1: 260, q: 3, env: [[0.9, 0.14], [2.4, 0]] });
      },
    },
    fogBlast: {
      // ...and a hole blown clean through it: a wall of air, and the trees taking it. soft: only torn open
      gain: 0.7, // (it's under the roar, not over it)
      play: (s, t, o) => {
        const k = o.soft ? 0.45 : 1;
        if (!o.soft) thump(s, t, 84, 28, 0.8, 0.85);
        shaped(s, t, { dur: 1.9, type: 'bandpass', f0: 900, f1: 220, q: 0.6, env: [[o.soft ? 0.25 : 0.05, 0.75 * k], [0.5, 0.5 * k], [1.9, 0]] });
        shaped(s, t + 0.1, { dur: 1.7, type: 'highpass', f0: 3000, f1: 1800, env: [[0.1, 0.2 * k], [0.8, 0.12 * k], [1.7, 0]] });
        leaves(s, t + 0.1, 1.5, 0.3 * k, o.soft ? 14 : 30);
      },
    },
    lightDown: {
      // only a thought: light, coming down through all that
      play: (s, t) => {
        [523, 659, 784, 1047, 1319].forEach((f, i) => shaped(s, t + i * 0.09, { dur: 1.8, wave: 'sine', f0: f, f1: f * 1.004, env: [[0.12, 0.09 / (1 + i * 0.2)], [0.8, 0.05], [1.8, 0]] }));
        shaped(s, t, { dur: 1.7, type: 'highpass', f0: 5200, f1: 7600, env: [[0.3, 0.07], [0.9, 0.04], [1.7, 0]] });
      },
    },
  };

  class SfxSynth {
    constructor() {
      this.ctx = null;
      this.out = null;
      this.volume = 0.8;
      this.noiseBuffer = null;
      this.lastPlayed = {};
      this.groups = {}; // sounds played with opts.group, so they can be cut short (stop())
    }

    _ensure() {
      if (this.ctx) return true;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      try {
        this.ctx = new AC();
        this.out = this.ctx.createGain();
        this.out.gain.value = this.volume;
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.ratio.value = 4;
        this.out.connect(comp);
        comp.connect(this.ctx.destination);
        const len = this.ctx.sampleRate;
        this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        return true;
      } catch (e) {
        this.ctx = null;
        return false;
      }
    }

    /** Must be called from a user gesture (creating a context earlier warns). */
    unlock() {
      if (!this._ensure()) return;
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    }

    setVolume(v) {
      this.volume = clamp(v, 0, 1);
      if (this.out) this.out.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }

    get ready() {
      return !!this.ctx && this.ctx.state === 'running';
    }

    play(name, opts = {}) {
      if (!this.ready || this.volume <= 0.001) return;
      const def = SOUNDS[name];
      if (!def) return;
      const now = this.ctx.currentTime;
      const minGap = def.minGap || 0.025;
      if (this.lastPlayed[name] !== undefined && now - this.lastPlayed[name] < minGap) return;
      this.lastPlayed[name] = now;
      // a named group: everything the sound makes goes through a gain of its own, which stop() can fade out
      const out = this.out;
      if (opts.group) {
        this.stop(opts.group);
        const g = this.ctx.createGain();
        g.connect(out);
        this.groups[opts.group] = g;
        this.out = g;
      }
      // (a recipe's gain trims the whole of it, louder or quieter, to sit with the rest)
      const into = this.out;
      if (def.gain && def.gain !== 1) {
        const trim = this.ctx.createGain();
        trim.gain.value = def.gain;
        trim.connect(into);
        this.out = trim;
        setTimeout(() => trim.disconnect(), 6000);
      }
      try {
        def.play(this, now + 0.005, opts);
      } catch (e) {
        /* a sound effect must never break the game */
      }
      this.out = out;
    }

    /** Cut short a sound played with { group }: a quick fade, then it's gone. */
    stop(group, fade = 0.08) {
      const g = this.groups[group];
      if (!g || !this.ctx) return;
      delete this.groups[group];
      const t = this.ctx.currentTime;
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.linearRampToValueAtTime(0, t + fade);
      setTimeout(() => g.disconnect(), (fade + 0.1) * 1000);
    }

    tone(t0, { type = 'square', f0, f1, dur, vol = 0.1, attack = 0.004, detune = 0, filter }) {
      const ctx = this.ctx;
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(f0, t0);
      if (f1 && f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
      osc.detune.value = detune;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(vol, t0 + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      let node = osc;
      if (filter) {
        const f = ctx.createBiquadFilter();
        f.type = filter.type;
        f.frequency.value = filter.freq;
        f.Q.value = filter.q || 0.8;
        osc.connect(f);
        node = f;
      }
      node.connect(gain);
      gain.connect(this.out);
      osc.start(t0);
      osc.stop(t0 + dur + 0.03);
    }

    noise(t0, { dur, vol = 0.1, type = 'bandpass', f0 = 1000, f1, q = 1, attack = 0.005 }) {
      const ctx = this.ctx;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.setValueAtTime(f0, t0);
      if (f1) f.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
      f.Q.value = q;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(vol, t0 + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f);
      f.connect(gain);
      gain.connect(this.out);
      src.start(t0, Math.random() * 0.5);
      src.stop(t0 + dur + 0.03);
    }
  }

  // ---------------------------------------------------------------------------

  /**
   * The background a place makes, under everything else.
   *   facility   its hum: a low, slightly beating drone plus air-conditioning hiss
   *   desert     wind over open sand: a low moan that swells and drops, a thin hiss of blown grit
   *   storm      the same wind turned right up: a roar, sand hissing, and a howl riding over it
   *   gale       the storm at its worst (by the wall): louder, brighter, a second howl, a deep rumble under it
   *   barn       the storm outside, muffled through the barn's walls
   *   heights    the wind on top of the great desert wall: the storm, lighter, a long howl
   *   roof       inside the wall's roof: the facility's kind of hum, lower and emptier
   *   forest     the greenever forest: hardly anything. Leaves, a very long way up
   *   gloom      ...with the light gone out of it: no leaves at all, just something low, breathing - closer, the further into the
   *              black fog you are (force())
   *   frost      the frostlands' blizzard: a cold roar, a hiss of driving snow, howls over it and a rumble under it -
   *              all of it worse the further in you are (worst: what it gets to; see force())
   *   whiteout   the same blizzard once you've seen the cave: worse than ever - louder, more snow in it, both howls
   *              and all the rumble - and worse again the further into the white past the cave you get (force())
   *   cave       in the frostlands' cave: the blizzard blowing in at the mouth (still a roar there), dying away to a low moan
   *              and a rumble the further in you are (force(): 0 at the mouth, 1 a long way in)
   *   arcane     the arcane dimension: no wind at all. A hum that's everywhere, slowly beating, a glassy shimmer over
   *              it that comes and goes, a breath of air under it - louder, and beating faster, the further in you are
   *              (startArcane; force())
   */
  // the winds: how loud, how bright, how gritty, and the howl in it ([freq, q, level]); deep: the gale's extra layers (and how
  // much of them); rise: how long it takes to come in (s: 3, if it doesn't say). worst: one that gets worse as you go, and what
  // it's like when it has (gain: times louder)
  const WINDS = {
    desert: { gain: 0.085, low: 430, grit: 0.07 },
    storm: { gain: 0.17, low: 760, grit: 0.22, howl: [720, 7, 0.55] },
    gale: { gain: 0.23, low: 980, grit: 0.3, howl: [720, 7, 0.55], deep: 1 },
    barn: { gain: 0.08, low: 240, grit: 0.02, howl: [380, 5, 0.3] },
    heights: { gain: 0.15, low: 820, grit: 0.15, howl: [860, 6, 0.42] },
    forest: { gain: 0.05, low: 360, grit: 0.2, rise: 1.6 },
    gloom: { gain: 0.075, low: 250, grit: 0.05, howl: [240, 5, 0.3], rise: 2.4, worst: { gain: 2, low: 170, grit: 0.02, howl: 0.55 } },
    frost: { gain: 0.17, low: 780, grit: 0.11, howl: [650, 7, 0.5], deep: 0.5, rise: 0.8, worst: { gain: 1.35, low: 980, grit: 0.15, howl: 0.6, deep: 1 } },
    whiteout: { gain: 0.2, low: 1000, grit: 0.17, howl: [600, 7, 0.62], deep: 1, rise: 1.2, worst: { gain: 1.5, low: 1300, grit: 0.24, howl: 0.8, deep: 1.35 } },
    cave: { gain: 0.12, low: 560, grit: 0.05, howl: [560, 6, 0.42], deep: 0.35, rise: 1.5, worst: { gain: 0.3, low: 300, grit: 0.01, howl: 0.12, deep: 0.35 } },
    cell: { gain: 0.12, low: 320, grit: 0.02, howl: [420, 6, 0.3], deep: 0.25, rise: 2 }, // (the blizzard, a long way off, through rock)
  };
  const HUSH = 0.16; // how much is left of any of it, hushed
  // the arcane dimension's hum: how loud; and each part of it [just past the barrier, very far in] (beat: the third note's
  // frequency, a little off the low one - the further off, the faster it beats)
  const HUM = { gain: 0.018, hum: [0.55, 0.9], beat: [73.9, 76], shimmer: [0.05, 0.12], air: [0.06, 0.14], out: [1, 1.35] };

  class Ambience {
    constructor(synth) {
      this.synth = synth;
      this.wanted = false;
      this.kind = 'facility';
      this.nodes = null;
      this.k = 0; // (force())
      this.bus = null; // (what it all goes through: out(), hush())
      this.hushed = false;
    }

    /** Where every one of them goes. */
    out() {
      const s = this.synth;
      if (!this.bus) {
        this.bus = s.ctx.createGain();
        this.bus.gain.value = this.hushed ? HUSH : 1;
        this.bus.connect(s.out);
      }
      return this.bus;
    }

    /** Right down to hardly anything, whichever it is (and back). */
    hush(on) {
      if (this.hushed === on) return;
      this.hushed = on;
      if (this.bus) this.bus.gain.setTargetAtTime(on ? HUSH : 1, this.synth.ctx.currentTime, on ? 0.3 : 0.45);
    }

    set(on, kind = 'facility') {
      this.wanted = on;
      if (on) this.kind = kind;
      this.refresh();
    }

    /** A wind that gets worse as you go (WINDS.worst): how far along that it is, 0-1. */
    force(k) {
      this.k = k;
      const n = this.nodes;
      if (!n || !n.worse || Math.abs(k - n.k) < 0.015) return;
      n.k = k;
      const t = this.synth.ctx.currentTime;
      for (const [param, from, to] of n.worse) param.setTargetAtTime(from + (to - from) * k, t, 0.8);
    }

    /** Fade out and drop whatever's playing. */
    stopNodes(t) {
      const n = this.nodes;
      if (!n) return;
      this.nodes = null;
      n.gain.gain.cancelScheduledValues(t);
      n.gain.gain.setValueAtTime(Math.max(0.0001, n.gain.gain.value), t);
      n.gain.gain.exponentialRampToValueAtTime(0.0001, t + 1);
      for (const src of n.sources) src.stop(t + 1.1);
    }

    /** The desert's wind (the gusts are slow oscillators leaning on its level and its tone); in a storm, much more of it. level: 0 desert, 1 storm, 2 gale. */
    startDesert(ctx, s, t, kind) {
      const Wd = WINDS[kind];
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(Wd.gain, t + (Wd.rise || 3));
      const sources = [];
      // what changes as it gets worse: [param, as it is, at its worst]
      const worse = [], worst = Wd.worst;
      const vary = (param, from, to) => {
        param.value = worst ? from + (to - from) * this.k : from;
        if (worst) worse.push([param, from, to]);
      };
      const noise = () => {
        const n = ctx.createBufferSource();
        n.buffer = s.noiseBuffer;
        n.loop = true;
        n.start(t, Math.random() * 0.5);
        sources.push(n);
        return n;
      };
      const lfo = (freq, depth, param) => {
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = freq;
        const g = ctx.createGain();
        g.gain.value = depth;
        o.connect(g);
        g.connect(param);
        o.start(t);
        sources.push(o);
      };
      // the moan
      const low = ctx.createBiquadFilter();
      low.type = 'lowpass';
      vary(low.frequency, Wd.low, worst && worst.low);
      low.Q.value = 0.9;
      const swell = ctx.createGain();
      swell.gain.value = 0.62;
      noise().connect(low);
      low.connect(swell);
      swell.connect(gain);
      lfo(0.11, 0.3, swell.gain);
      lfo(0.043, 0.16, swell.gain);
      lfo(0.07, 150, low.frequency);
      // blown grit
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 2700;
      band.Q.value = 0.7;
      const grit = ctx.createGain();
      vary(grit.gain, Wd.grit, worst && worst.grit);
      noise().connect(band);
      band.connect(grit);
      grit.connect(gain);
      lfo(0.19, 0.05, grit.gain);
      lfo(0.13, 600, band.frequency);
      if (Wd.howl) {
        // the howl: a narrow band of the noise, swept up and down
        const howl = ctx.createBiquadFilter();
        howl.type = 'bandpass';
        howl.frequency.value = Wd.howl[0];
        howl.Q.value = Wd.howl[1];
        const hg = ctx.createGain();
        vary(hg.gain, Wd.howl[2], worst && worst.howl);
        noise().connect(howl);
        howl.connect(hg);
        hg.connect(gain);
        lfo(0.09, 320, howl.frequency);
        lfo(0.23, 0.3, hg.gain);
      }
      if (Wd.deep) {
        // a second howl, higher, out of step with the first; and a rumble under everything
        const howl2 = ctx.createBiquadFilter();
        howl2.type = 'bandpass';
        howl2.frequency.value = 1150;
        howl2.Q.value = 9;
        const hg2 = ctx.createGain();
        vary(hg2.gain, 0.32 * Wd.deep, worst && 0.32 * worst.deep);
        noise().connect(howl2);
        howl2.connect(hg2);
        hg2.connect(gain);
        lfo(0.13, 420, howl2.frequency);
        lfo(0.31, 0.22, hg2.gain);
        const deep = ctx.createBiquadFilter();
        deep.type = 'lowpass';
        deep.frequency.value = 140;
        const dg = ctx.createGain();
        vary(dg.gain, 0.9 * Wd.deep, worst && 0.9 * worst.deep);
        noise().connect(deep);
        deep.connect(dg);
        dg.connect(gain);
        lfo(0.07, 0.35, dg.gain);
      }
      const out = ctx.createGain();
      vary(out.gain, 1, worst && worst.gain);
      gain.connect(out);
      out.connect(this.out());
      return { gain, sources, kind, worse: worst ? worse : null, k: this.k };
    }

    /**
     * The arcane dimension's background (HUM). The hum: two notes a fifth apart, and a third just off the low one so
     * it beats; over it three glassy notes swelling in and out of step, and a hiss of sparkle; under it, a breath of air.
     */
    startArcane(ctx, s, t) {
      const sources = [], worse = [], k = this.k;
      const vary = (param, [from, to]) => {
        param.value = from + (to - from) * k;
        worse.push([param, from, to]);
      };
      const osc = (type, freq, into) => {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.value = freq;
        o.connect(into);
        o.start(t);
        sources.push(o);
        return o;
      };
      const lfo = (freq, depth, param) => {
        const g = ctx.createGain();
        g.gain.value = depth;
        osc('sine', freq, g);
        g.connect(param);
      };
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(HUM.gain, t + 2.5);
      // the hum
      const low = ctx.createBiquadFilter();
      low.type = 'lowpass';
      low.frequency.value = 420;
      const hum = ctx.createGain();
      vary(hum.gain, HUM.hum);
      low.connect(hum);
      hum.connect(gain);
      osc('triangle', 73.4, low);
      osc('triangle', 110, low);
      vary(osc('triangle', HUM.beat[0], low).frequency, HUM.beat);
      lfo(0.05, 0.12, hum.gain);
      // the glassy notes
      const shimmer = ctx.createGain();
      vary(shimmer.gain, HUM.shimmer);
      shimmer.connect(gain);
      for (const [f, rate] of [[1174.7, 0.07], [1760, 0.11], [2349.3, 0.05]]) {
        const g = ctx.createGain();
        g.gain.value = 0.5;
        g.connect(shimmer);
        osc('sine', f, g);
        lfo(rate, 0.5, g.gain);
      }
      // sparkle, and the breath of air
      const noise = ctx.createBufferSource();
      noise.buffer = s.noiseBuffer;
      noise.loop = true;
      noise.start(t, Math.random() * 0.5);
      sources.push(noise);
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 6000;
      band.Q.value = 1.5;
      const sparkle = ctx.createGain();
      vary(sparkle.gain, HUM.air);
      noise.connect(band);
      band.connect(sparkle);
      sparkle.connect(gain);
      lfo(0.13, 0.04, sparkle.gain);
      lfo(0.08, 1500, band.frequency);
      const under = ctx.createBiquadFilter();
      under.type = 'lowpass';
      under.frequency.value = 380;
      const breath = ctx.createGain();
      breath.gain.value = 0.3;
      noise.connect(under);
      under.connect(breath);
      breath.connect(gain);
      lfo(0.06, 0.2, breath.gain);
      const out = ctx.createGain();
      vary(out.gain, HUM.out);
      gain.connect(out);
      out.connect(this.out());
      return { gain, sources, kind: 'arcane', worse, k };
    }

    /** Start/stop to match `wanted` (once the audio context exists). */
    refresh() {
      const s = this.synth;
      if (!s.ready) return;
      const ctx = s.ctx, t = ctx.currentTime;
      if (this.wanted && this.nodes && this.nodes.kind !== this.kind) this.stopNodes(t); // somewhere else now
      if (this.wanted && !this.nodes && this.kind === 'arcane') {
        this.nodes = this.startArcane(ctx, s, t);
      } else if (this.wanted && !this.nodes && WINDS[this.kind]) {
        this.nodes = this.startDesert(ctx, s, t, this.kind);
      } else if (this.wanted && !this.nodes) {
        const roof = this.kind === 'roof';
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(roof ? 0.05 : 0.04, t + 2.5);
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = roof ? 200 : 260;
        const osc = (roof ? [41.2, 41.7, 82.4] : [55, 55.7, 110]).map((f, i) => {
          const o = ctx.createOscillator();
          o.type = i < 2 ? 'sawtooth' : 'sine';
          o.frequency.value = f;
          o.connect(filter);
          o.start(t);
          return o;
        });
        const hiss = ctx.createBufferSource();
        hiss.buffer = s.noiseBuffer;
        hiss.loop = true;
        const band = ctx.createBiquadFilter();
        band.type = 'bandpass';
        band.frequency.value = 700;
        band.Q.value = 0.6;
        const hissGain = ctx.createGain();
        hissGain.gain.value = 0.12;
        hiss.connect(band);
        band.connect(hissGain);
        hissGain.connect(gain);
        hiss.start(t);
        filter.connect(gain);
        gain.connect(this.out());
        this.nodes = { gain, sources: osc.concat([hiss]), kind: this.kind };
      } else if (!this.wanted && this.nodes) {
        this.stopNodes(t);
      }
    }
  }

  // ---------------------------------------------------------------------------

  class SamplePlayer {
    /** sounds: { name: file path }. Shares the synth's volume (and, in NW.js, its AudioContext). */
    constructor(sounds, synth) {
      this.synth = synth;
      this.webAudio = typeof window.nw !== 'undefined' && !!AudioContextClass;
      this.sounds = new Map();
      this.warned = false;
      for (const name of Object.keys(sounds)) {
        const s = { url: sounds[name].split('/').map(encodeURIComponent).join('/'), el: null, data: null, buffer: null, decoding: false, failed: false };
        this.sounds.set(name, s);
        this._preload(s);
      }
    }

    _preload(s) {
      if (this.webAudio) {
        fetch(s.url)
          .then((res) => {
            if (!res.ok) throw new Error('HTTP ' + res.status);
            return res.arrayBuffer();
          })
          .then((data) => {
            s.data = data;
            this._decode(s);
          })
          .catch(() => this._failed(s));
        return;
      }
      s.el = new Audio();
      s.el.preload = 'auto';
      s.el.addEventListener('error', () => this._failed(s));
      s.el.src = s.url;
    }

    _failed(s) {
      s.failed = true;
      if (this.warned) return;
      this.warned = true;
      console.warn('[niche tactics] a sound file could not be loaded: ' + decodeURIComponent(s.url));
    }

    /** Web Audio needs the synth's context, which only exists after a user gesture. */
    _decode(s) {
      const ctx = this.synth.ctx;
      if (!ctx || !s.data || s.buffer || s.decoding) return;
      s.decoding = true;
      ctx.decodeAudioData(s.data.slice(0)).then((buffer) => (s.buffer = buffer), () => this._failed(s));
    }

    warm() {
      if (this.webAudio) for (const s of this.sounds.values()) this._decode(s);
    }

    has(name) {
      return this.sounds.has(name);
    }

    play(name) {
      const s = this.sounds.get(name);
      const volume = this.synth.volume;
      if (!s || s.failed || volume <= 0.001) return;
      if (this.webAudio) {
        if (!this.synth.ready || !s.buffer) {
          this._decode(s);
          return;
        }
        const src = this.synth.ctx.createBufferSource();
        src.buffer = s.buffer;
        src.connect(this.synth.out);
        src.start();
        return;
      }
      // a fresh element if the last play is still going, so sounds can overlap
      const el = s.el.paused || s.el.ended ? s.el : s.el.cloneNode();
      el.volume = clamp(volume, 0, 1);
      try {
        el.currentTime = 0;
      } catch (e) {
        /* not seekable yet */
      }
      const p = el.play();
      if (p && p.catch) p.catch(() => {});
    }
  }

  // ---------------------------------------------------------------------------

  /**
   * Voiced dialogue, one line at a time (a new line stops the last). Files load on demand;
   * preload() a scene's lines ahead of time. Web Audio in NW.js (its <audio> never loads),
   * <audio> everywhere else (works on file://). Rides the effects volume, a bit louder.
   *
   * play(path, fallbackSeconds) -> handle { duration, time(), ended, pause(), resume(), stop() }.
   * A line that can't be heard (muted, missing, not decoded yet) still runs on the clock for
   * its length, so subtitles and cues behave the same either way.
   */
  class VoicePlayer {
    constructor(synth) {
      this.synth = synth;
      this.webAudio = typeof window.nw !== 'undefined' && !!AudioContextClass;
      this.clips = new Map();
      this.current = null;
      this.second = null; // (over(): two at once)
      this.gain = 1.6;
    }

    clip(path) {
      let c = this.clips.get(path);
      if (c) return c;
      c = { url: path.split('/').map(encodeURIComponent).join('/'), el: null, data: null, buffer: null, decoding: false, failed: false, duration: 0 };
      this.clips.set(path, c);
      if (this.webAudio) {
        fetch(c.url)
          .then((r) => {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.arrayBuffer();
          })
          .then((d) => {
            c.data = d;
            this.decode(c);
          })
          .catch(() => (c.failed = true));
      } else {
        c.el = new Audio();
        c.el.preload = 'auto';
        c.el.addEventListener('loadedmetadata', () => (c.duration = c.el.duration || 0));
        c.el.addEventListener('error', () => (c.failed = true));
        c.el.src = c.url;
      }
      return c;
    }

    decode(c) {
      const ctx = this.synth.ctx;
      if (!ctx || !c.data || c.buffer || c.decoding) return;
      c.decoding = true;
      ctx.decodeAudioData(c.data.slice(0)).then((b) => {
        c.buffer = b;
        c.duration = b.duration;
      }, () => (c.failed = true));
    }

    preload(paths) {
      for (const p of paths) if (p) this.clip(p);
    }

    warm() {
      if (this.webAudio) for (const c of this.clips.values()) this.decode(c);
    }

    /** Length in seconds, once known (0 until then). */
    duration(path) {
      const c = this.clips.get(path);
      return c ? c.duration : 0;
    }

    play(path, fallback = 2) {
      this.stop();
      const c = path ? this.clip(path) : null;
      const vol = this.synth.volume * this.gain;
      const h = { path, duration: (c && c.duration) || fallback, stopped: false };
      const clock = () => {
        // silent: just the clock (pausable). `silent` tells whoever's following along to keep their own time.
        h.silent = true;
        let acc = 0, t0 = performance.now(), paused = false;
        h.time = () => acc + (paused ? 0 : (performance.now() - t0) / 1000);
        h.pause = () => { if (!paused) { acc = h.time(); paused = true; } };
        h.resume = () => { if (paused) { t0 = performance.now(); paused = false; } };
        h.stop = () => { h.stopped = true; };
        Object.defineProperty(h, 'ended', { get: () => h.stopped || h.time() >= h.duration });
      };
      if (!c || c.failed || vol <= 0.001) {
        clock();
      } else if (this.webAudio) {
        if (!this.synth.ready || !c.buffer) {
          if (c) this.decode(c);
          clock();
        } else {
          const ctx = this.synth.ctx;
          let src = null, startedAt = 0, offset = 0, paused = false, done = false;
          const start = () => {
            src = ctx.createBufferSource();
            src.buffer = c.buffer;
            const g = ctx.createGain();
            g.gain.value = this.gain;
            src.connect(g);
            g.connect(this.synth.out);
            src.onended = () => { if (!paused) done = true; };
            startedAt = ctx.currentTime - offset;
            src.start(0, offset);
          };
          h.duration = c.buffer.duration;
          h.time = () => (paused ? offset : Math.min(h.duration, ctx.currentTime - startedAt));
          h.pause = () => {
            if (paused || done) return;
            offset = h.time();
            paused = true;
            try { src.stop(); } catch (e) { /* already stopped */ }
          };
          h.resume = () => {
            if (!paused || done || h.stopped) return;
            paused = false;
            start();
          };
          h.stop = () => {
            h.stopped = true;
            paused = true;
            try { src.stop(); } catch (e) { /* already stopped */ }
          };
          Object.defineProperty(h, 'ended', { get: () => h.stopped || done });
          start();
        }
      } else {
        const el = c.el;
        el.volume = clamp(vol, 0, 1);
        try {
          el.currentTime = 0;
        } catch (e) {
          /* not seekable yet */
        }
        let failed = false;
        const p = el.play();
        if (p && p.catch) p.catch(() => (failed = true));
        h.duration = el.duration || c.duration || fallback;
        const t0 = performance.now();
        h.time = () => (failed ? (performance.now() - t0) / 1000 : el.currentTime);
        h.pause = () => el.pause();
        h.resume = () => { if (!h.stopped && !el.ended) { const q = el.play(); if (q && q.catch) q.catch(() => {}); } };
        h.stop = () => { h.stopped = true; el.pause(); };
        Object.defineProperty(h, 'ended', { get: () => h.stopped || el.ended || (failed && h.time() >= h.duration) });
      }
      this.current = h;
      return h;
    }

    /** Somebody else at the same time: said over the top of whoever's talking already (nothing waits for it to finish). */
    over(path, fallback) {
      const main = this.current;
      this.current = null; // (so it isn't cut off)
      const h = this.play(path, fallback);
      this.current = main;
      this.second = h;
      return h;
    }

    stop() {
      if (this.current) this.current.stop();
      if (this.second) this.second.stop();
      this.current = this.second = null;
    }
  }

  // ---------------------------------------------------------------------------

  class AudioManager {
    constructor(settings, config) {
      this.settings = settings;
      this.music = new MusicPlayer(config.assets.music, config.audio, config.storage.sessionPrefix + 'lastTrack');
      this.sfx = new SfxSynth();
      this.samples = new SamplePlayer(config.assets.sounds || {}, this.sfx);
      this.voice = new VoicePlayer(this.sfx);
      this.ambience = new Ambience(this.sfx);
      this.applyVolumes();
      settings.events.on('change', (key) => {
        if (key.indexOf('audio.') === 0) this.applyVolumes();
      });
    }

    applyVolumes() {
      const master = this.settings.get('audio.master');
      this.music.setVolume(master * this.settings.get('audio.music'));
      this.sfx.setVolume(master * this.settings.get('audio.sfx'));
    }

    /** Call from inside user gestures. */
    unlock() {
      this.sfx.unlock();
      this.samples.warm();
      this.voice.warm();
      this.music.unlock();
      this.ambience.refresh();
    }

    play(name, opts) {
      if (this.samples.has(name)) this.samples.play(name);
      else this.sfx.play(name, opts);
    }

    /** Cut short a synthesized sound that was played with { group: name }. */
    stop(group, fade) {
      this.sfx.stop(group, fade);
    }

    /** The in-game background (follows the sfx volume): the 'facility' hum, the 'desert' wind, the 'storm', the 'frost' snowstorm (and its 'whiteout'), the 'forest', the 'arcane' hum... (Ambience) */
    ambient(on, kind) {
      this.ambience.set(on, kind);
    }

    /** How bad it's got, where the background gets worse as you go (0-1: the frostlands' wind - in the whiteout, how far into the white - the arcane dimension's hum). */
    wind(k) {
      this.ambience.force(k);
    }

    update(dt) {
      this.music.update(dt);
    }
  }

  AudioManager.SOUNDS = SOUNDS; // (for tools that render or measure the sounds offline)
  AudioManager.SfxSynth = SfxSynth;
  NT.AudioManager = AudioManager;
  AudioManager.VoicePlayer = VoicePlayer;
})(window.NT);
