/*
 * The dialogue box for talking scenes: a panel along the bottom of the screen
 * with your portrait on the left and the other speaker's on the right, both
 * turned toward the middle. Whoever is talking is lit (and their portrait
 * talks); the other one is dimmed. (A side can be more than one person, turn
 * about: its name, colour and portrait are asked for every frame.)
 *
 *   say(line)   line: { who: 'left' | 'right', text, face, voice (a file, or
 *               null), dur (its length in seconds), auto }. The text types out
 *               in step with the voice (or at a reading pace without one) and
 *               goes onto a second page if it doesn't fit on one. heard: how
 *               far into the voice the words are over, if that's a good way
 *               short of the end of it (it's all typed out by then). Or, to
 *               follow it word for word: sync ([[sec, letters], ...]: how much
 *               of it's out by when - the same number twice is a gap in it),
 *               said ([[from, to], ...]: when there's anything being said, for
 *               the mouth) and end (sec: that's it over, whatever's left of the
 *               file). With no voice, it keeps to those times all the same.
 *               also: { who, text, face, voice, said }: whoever's on the other
 *               side, at the same time (both of you screaming, say): their words
 *               go along the top line from their own side, over yours.
 *   wait(sec)   hold everything a moment, mid-line: the words and the voice.
 *   advance()   finish the page, or (once it's all out) end the line - which
 *               also cuts the voice off. `auto` lines end by themselves.
 *   hide()      slide away.
 *   top         true: along the top of the screen instead (sliding down from above it) - for somewhere the
 *               people themselves are down where the box would be (the elven kingdom's street).
 *
 * line.done is true once a line is over.
 */
(function (NT) {
  'use strict';

  const { clamp } = NT.Utils;
  const BOX = { x: 8, y: 282, w: 624, h: 74 };
  const TOP = 32; // (y) where it goes along the top: clear of the "hold to skip", with room for the portraits' heads
  const PORT = 64;
  const TEXT_X = 86, TEXT_Y = 18, TEXT_W = 466, ROWS = 4, LH = 11;
  const NAME_COLORS = { left: '#ffffff', right: '#ff8a7a' };

  // Inline effects in a line's text: {shake}..{/} jitters the letters, {SHAKE}..{/} harder, {wave}..{/}
  // bobs them along, {red} {gold} {purple} {ice} {dim} colour them. Tags nest; {/} closes the last one opened.
  const TAGS = {
    shake: { shake: 1 }, SHAKE: { shake: 2 }, wave: { wave: 1 },
    red: { color: '#ff6a5a' }, gold: { color: '#ffd24a' }, purple: { color: '#c890ff' }, ice: { color: '#9ad8ff' }, dim: { color: '#a99db4' },
  };

  /** Text with tags -> { plain, styles } (styles[i]: the effects on plain[i], or null). */
  function parseMarkup(src) {
    let plain = '';
    const styles = [], stack = [];
    for (let i = 0; i < src.length; i++) {
      const ch = src[i];
      if (ch === '{') {
        const j = src.indexOf('}', i);
        if (j > i) {
          const tag = src.slice(i + 1, j);
          if (tag === '/') stack.pop();
          else if (TAGS[tag]) stack.push(TAGS[tag]);
          i = j;
          continue;
        }
      }
      plain += ch;
      styles.push(stack.length ? Object.assign({}, ...stack) : null);
    }
    return { plain, styles };
  }

  /** How much of a line's out, t seconds into it (its sync: [[sec, letters], ...]). */
  function typedBy(sync, t) {
    let t0 = 0, n0 = 0;
    for (const [t1, n1] of sync) {
      if (t < t1) return n0 + (n1 - n0) * ((t - t0) / Math.max(0.01, t1 - t0));
      t0 = t1;
      n0 = n1;
    }
    return n0;
  }

  /** A steady pseudo-random number for a letter at a moment (so shaking letters jitter, not flicker). */
  const jitter = (a, b) => (((a * 73856093) ^ (b * 19349663)) >>> 0);

  class DialogueBox {
    /** sides: { left: { name, portrait(face, talking) -> { canvas }, color (its name's, if not the usual) }, right: {...} } */
    constructor(game, sides) {
      this.game = game;
      this.sides = sides;
      this.line = null;
      this.shown = { left: false, right: false }; // has this side spoken yet (its portrait is up)
      this.faces = { left: 'neutral', right: 'talk' };
      this.bounce = { left: 0, right: 0 };
      this.open = 0;
      this.closing = false;
      this.time = 0;
      this.prompt = 0;
      this.joltAmt = 0;
      this.joltTime = 0;
      this.top = false; // along the top of the screen
    }

    /** Knock the box (and whoever's talking) about for a moment: a shout, a slam. */
    jolt(amount = 2) {
      this.joltAmt = amount;
      this.joltTime = 0.4;
      const L = this.line;
      if (L && !L.done) this.bounce[L.who] = 1;
    }

    get busy() {
      return !!this.line && !this.line.done;
    }

    say(line) {
      const font = NT.Fonts.small;
      const { plain, styles } = parseMarkup(line.text);
      const rows = font.wrap(plain, TEXT_W);
      // pages of up to ROWS rows; each row's first character in the whole text
      const pages = [];
      let at = 0;
      for (let i = 0; i < rows.length; i += ROWS) {
        const page = rows.slice(i, i + ROWS).map((r) => {
          const row = { text: r, start: at };
          at += r.length + 1;
          return row;
        });
        pages.push({ rows: page, start: page[0].start, end: at - 1 });
      }
      const total = Math.max(1, at - 1);
      const voice = line.voice ? this.game.audio.voice.play(line.voice, line.dur || 2) : null;
      this.line = Object.assign({}, line, { plain, styles: styles.some(Boolean) ? styles : null, pages, total, voice, shown: 0, time: 0, typed: false, done: false, ended: 0, blip: 0 });
      this.shown[line.who] = true;
      this.faces[line.who] = line.face || this.faces[line.who];
      this.bounce[line.who] = 1;
      const A = line.also;
      if (A) {
        this.line.also = Object.assign({}, A, parseMarkup(A.text));
        this.shown[A.who] = true;
        this.faces[A.who] = A.face || this.faces[A.who];
        this.bounce[A.who] = 1;
        if (A.voice) this.game.audio.voice.over(A.voice);
      }
      this.closing = false;
      this.prompt = 0;
      return this.line;
    }

    /** Swap a portrait's face (a reaction while someone else is talking). */
    face(who, face) {
      this.faces[who] = face;
      this.shown[who] = true;
    }

    /** How long the line's voice is (or how long the text takes without one). */
    length(L) {
      if (L.end) return L.end;
      if (!L.voice) return L.total / 34;
      return L.dur || L.voice.duration || 2;
    }

    /**
     * How far into the line it is, in seconds: where the voice actually is, if it's being heard;
     * otherwise game time (so a muted or missing line still paces itself, and stops with the game).
     */
    clock(L) {
      return L.voice && !L.voice.silent ? Math.max(0, L.voice.time()) : L.time;
    }

    /** Has the voice finished (or, silent, would it have)? */
    voiceOver(L) {
      if (L.end && this.clock(L) >= L.end) return true;
      if (!L.voice) return !L.end;
      return L.voice.silent ? L.time >= this.length(L) : L.voice.ended;
    }

    /** Hold it there, for sec: the words stop, and so does the voice (a breath before something big). */
    wait(sec) {
      const L = this.line;
      if (!L || L.done) return;
      if (L.voice && !L.voice.silent) L.voice.pause();
      L.wait = sec;
    }

    advance() {
      const L = this.line;
      if (!L || L.done) return;
      if (!L.typed) {
        // finish the page that's showing (or, if it's done, show the next one)
        const page = this.pageOf(L);
        L.shown = L.shown >= page.end ? Math.min(L.total, L.pages[Math.min(L.pages.length - 1, L.pages.indexOf(page) + 1)].end) : page.end;
        if (L.shown >= L.total) L.typed = true;
        return;
      }
      this.finish();
    }

    finish() {
      const L = this.line;
      if (!L || L.done) return;
      if (L.voice) L.voice.stop();
      L.done = true;
    }

    hide() {
      this.closing = true;
      if (this.line && !this.line.done) this.finish();
    }

    /** The page the typing is on (a full page stays up until the next one has a letter on it). */
    pageOf(L) {
      for (const p of L.pages) if (L.shown <= p.end) return p;
      return L.pages[L.pages.length - 1];
    }

    speaking() {
      const L = this.line;
      if (!L || L.done || L.wait > 0) return false;
      if (L.said) {
        const t = this.clock(L);
        return L.said.some(([a, b]) => t >= a - 0.02 && t < b + 0.04);
      }
      if (L.voice) return !this.voiceOver(L) && this.clock(L) > 0.04;
      return !L.typed;
    }

    /** ...and whoever's at it at the same time. */
    speakingToo(who) {
      const L = this.line, A = L && L.also;
      return !!A && A.who === who && !L.done && A.said.some(([a, b]) => L.time >= a - 0.02 && L.time < b + 0.04);
    }

    update(dt) {
      this.time += dt;
      const L = this.line;
      // up while there's a line; once one's over and nothing follows it straight away, it goes
      if (L && L.done) {
        L.idle = (L.idle || 0) + dt;
        if (L.idle > 0.25) this.closing = true;
      }
      this.open = clamp(this.open + (L && !this.closing ? dt : -dt) * 6, 0, 1);
      for (const k of ['left', 'right']) this.bounce[k] = Math.max(0, this.bounce[k] - dt * 5);
      this.joltTime = Math.max(0, this.joltTime - dt);
      if (!L || L.done) return;
      if (L.wait > 0) {
        // (held a moment: nothing moves on till it's up)
        L.wait -= dt;
        if (L.wait <= 0 && L.voice && !L.voice.silent) L.voice.resume();
        return;
      }
      L.time += dt;
      const len = this.length(L);
      // a voice that never gets going (a file that won't load, a blocked play) stops being waited for
      if (L.voice && !L.voice.silent && ((L.time > 1.5 && L.voice.time() <= 0) || L.time > len + 3)) L.voice.silent = true;
      // the typing follows the voice (where it actually is, if it's playing), and finishes a bit before it
      const clock = this.clock(L);
      const cps = L.total / (L.voice && L.heard ? L.heard : Math.max(0.4, len * 0.9));
      const before = Math.floor(L.shown);
      L.shown = Math.min(L.total, Math.max(L.shown, L.sync ? typedBy(L.sync, clock) : clock * cps));
      if (!L.voice) {
        // no voice: little blips instead
        for (let i = before; i < Math.floor(L.shown); i++) {
          if (i % 2 === 0 && /[a-z0-9]/i.test(L.plain[i] || '')) this.game.audio.play('blip', { pitch: L.who === 'left' ? 640 + Math.random() * 80 : 300 + Math.random() * 60 });
        }
      }
      if (L.shown >= L.total) L.typed = true;
      const over = L.typed && this.voiceOver(L);
      if (over) {
        L.ended += dt;
        this.prompt += dt;
        if (L.auto && L.ended > (L.hold !== undefined ? L.hold : 0.35)) this.finish();
      }
    }

    /** Letters with effects on them (styles, from start on), one at a time: shaking, bobbing, coloured. */
    letters(ctx, text, styles, start, x, y) {
      const K = NT.UITheme.COLORS, font = NT.Fonts.small;
      for (let k = 0; k < text.length; k++) {
        const ch = text[k], st = styles[start + k];
        if (ch === ' ') {
          x += font.spaceWidth + font.spacing;
          continue;
        }
        let dx = 0, dy = 0;
        if (st && st.shake) {
          const h = jitter(start + k + 1, Math.floor(this.time * 24));
          dx = ((h % 3) - 1) * st.shake;
          dy = (((h >> 4) % 3) - 1) * st.shake;
        }
        if (st && st.wave) dy += Math.round(Math.sin(this.time * 9 - (start + k) * 0.7) * 1.5);
        font.draw(ctx, ch, x + dx, y + dy, { color: (st && st.color) || K.paper, shadow: '#0c0912', shadowX: 0, shadowY: 1 });
        x += font.glyph(ch).w + font.spacing;
      }
    }

    render(ctx) {
      if (this.open <= 0) return;
      const K = NT.UITheme.COLORS, font = NT.Fonts.small;
      const L = this.line;
      const e = 1 - (1 - this.open) * (1 - this.open);
      const y = Math.round(this.top ? TOP - (1 - e) * (BOX.h + TOP + 4) : BOX.y + (1 - e) * (BOX.h + 12));
      ctx.save();
      if (this.joltTime > 0) {
        // knocked about: the whole box shakes, dying away
        const k = this.joltAmt * (this.joltTime / 0.4), h = jitter(7, Math.floor(this.time * 30));
        ctx.translate(Math.round(((h % 5) / 2 - 1) * k), Math.round((((h >> 3) % 5) / 2 - 1) * k));
      }
      // the panel
      NT.UITheme.frame(ctx, BOX.x, y, BOX.w, BOX.h, 'rgba(20, 16, 28, 0.95)', { outline: K.ink, light: '#3c3250', shade: '#0c0912' });
      ctx.fillStyle = '#2a2236';
      ctx.fillRect(BOX.x + 3, y + 3, BOX.w - 6, 1);
      // portraits: the talker lit and bobbing, the listener dimmed
      const talker = L && !L.done ? L.who : null;
      for (const who of ['left', 'right']) {
        const side = this.sides[who];
        if (!side || !this.shown[who]) continue;
        const px = who === 'left' ? BOX.x + 6 : BOX.x + BOX.w - 6 - PORT;
        const lift = Math.round(Math.sin(this.bounce[who] * Math.PI) * 3);
        const py = y - 12 - lift;
        const lit = talker === who || !talker || (!!L.also && L.also.who === who);
        NT.UITheme.frame(ctx, px, py, PORT, PORT, lit ? '#2e2640' : '#1c1726', { outline: K.ink, light: lit ? '#4a3e62' : null });
        const mouth = ((talker === who && this.speaking()) || this.speakingToo(who)) && Math.floor(L.time * 8.5) % 2 === 0;
        const f = side.portrait(this.faces[who], mouth);
        ctx.save();
        ctx.beginPath();
        ctx.rect(px + 2, py + 2, PORT - 4, PORT - 4);
        ctx.clip();
        if (!lit) ctx.globalAlpha = 0.42;
        ctx.drawImage(f.canvas, px + 2, py + 2);
        ctx.restore();
      }
      if (L) {
        // the name, then the page so far
        const nameX = L.who === 'left' ? BOX.x + TEXT_X - 2 : BOX.x + BOX.w - TEXT_X + 2;
        font.draw(ctx, this.sides[L.who].name, nameX, y + 6, { color: this.sides[L.who].color || NAME_COLORS[L.who], align: L.who === 'left' ? 'left' : 'right', shadow: K.ink, shadowX: 0, shadowY: 1 });
        const page = this.pageOf(L);
        for (let i = 0; i < page.rows.length; i++) {
          const row = page.rows[i];
          const n = Math.min(row.text.length, Math.floor(L.shown) - row.start);
          if (n <= 0) break;
          const ty = y + TEXT_Y + i * LH;
          const styled = L.styles && L.styles.slice(row.start, row.start + n).some(Boolean);
          if (!styled) {
            font.draw(ctx, row.text.slice(0, n), BOX.x + TEXT_X, ty, { color: K.paper, shadow: '#0c0912', shadowX: 0, shadowY: 1 });
            continue;
          }
          this.letters(ctx, row.text.slice(0, n), L.styles, row.start, BOX.x + TEXT_X, ty);
        }
        const A = L.also;
        if (A && !L.done) {
          // (the other one, at the same time: from their side)
          const side = this.sides[A.who], left = A.who === 'left', n = Math.floor(clamp((L.time - A.said[0][0]) / 0.3, 0, 1) * A.plain.length);
          font.draw(ctx, side.name, left ? BOX.x + TEXT_X - 2 : BOX.x + BOX.w - TEXT_X + 2, y + 6, { color: side.color || NAME_COLORS[A.who], align: left ? 'left' : 'right', shadow: K.ink, shadowX: 0, shadowY: 1 });
          this.letters(ctx, A.plain.slice(0, n), A.styles, 0, left ? BOX.x + TEXT_X : BOX.x + BOX.w - TEXT_X - font.measure(A.plain), y + TEXT_Y);
        }
        if (L.pages.length > 1) font.draw(ctx, (L.pages.indexOf(page) + 1) + '/' + L.pages.length, BOX.x + BOX.w / 2, y + BOX.h - 11, { color: K.textFaint, align: 'center' });
        // waiting on you: a bouncing arrow
        if (L.typed && !L.auto && !L.done) {
          const bob = Math.floor(this.time * 3) % 2;
          const ax = BOX.x + TEXT_X + TEXT_W - 8, ay = y + BOX.h - 12 + bob;
          ctx.fillStyle = K.gold;
          ctx.fillRect(ax, ay, 7, 2);
          ctx.fillRect(ax + 1, ay + 2, 5, 1);
          ctx.fillRect(ax + 2, ay + 3, 3, 1);
          ctx.fillRect(ax + 3, ay + 4, 1, 1);
        }
      }
      ctx.restore();
    }
  }

  DialogueBox.BOX = BOX;
  NT.DialogueBox = DialogueBox;
})(window.NT);
