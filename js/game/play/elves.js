/*
 * The elven kingdom's people as they go about in it (js/game/states/kingdom-state.js has them): its guards and its
 * townsfolk alike, each on a rig of its own (js/art/elves/guards.js, js/art/elves/civilians.js).
 *
 *   Elf        one of them: where it is, which way it's facing, what it's doing (its routine), and what it makes of
 *              you (doubt: 0-1). Every one of them sees straight ahead of it (eyes: how far, and how long it takes
 *              to be sure of you, close up and at the far end of that) - and a little way behind (it'd hear you)
 *   routine    what it does when nothing's up, over and over: a list of steps, each one
 *                { anim, t: [min, max] seconds, face (-1 / 1: turn that way first), see (false: eyes on what it's
 *                  doing - it sees nothing, not even you slipping past right behind it), look (looking about: it
 *                  turns round and back while it's at it) }
 *              or a walk somewhere: { to: x (or [a, b]: anywhere between), anim, speed, see }. Guards on a walk now
 *              and then stop and look back the way they came (back: the chance of it, a second)
 *   blind      one that won't notice you whatever you do (the townsmen: busy, and with nothing recorded to scream)
 *   doubt      while it can see you (and you're not hidden: in a house, or ducked down behind something) it goes
 *              up - quicker the closer you are, and quick, whoever they are. From a third of the way it stops what
 *              it's doing to stare at where you were ('?' over its head); at the top, it's sure ('!'), and that's you
 *              seen (the state's spotted()). Out of sight it comes down again, slowly
 *   times      how many times it's caught sight of you, and lost you again (the dots under the '?'): popping up and
 *              down in front of one of them's asking for it. Once or twice, it stares, and lets it go. Enough of them
 *              (eyes: enough) and it's coming over ('?!'), to look in the place you're hiding - round the end of its
 *              stall if it's behind one, over to what you're ducked behind, to lean over it; or to the door of the
 *              house you're in, to pull it open (inspect; the place: the state's hidingPlace()). Still in there, and
 *              that's you found. You can be gone before it gets there - but it's looking your way, all the way over,
 *              and halfway sure of you already. Nobody there: a look about, a shrug, and back to what it was doing
 *              (goBack). So long without a sight of you (LET_GO), and it forgets one of them
 *   bubble     a townsperson that's seen you says so over its head (bark(); the state plays the line)
 *   leaving    you've got as far as the castle: nobody's about up there. Off home (leave()), back down the street - the
 *              kids at a run - and gone (away) as soon as it's off the screen; whoever's off it already just is.
 *              They're all back where they were if you've to start again (reset())
 *
 * The state can also take one over (script: true) and move it about itself: walkTo(x, speed, anim), pose(anim).
 */
(function (NT) {
  'use strict';

  const { rand, clamp, lerp, approach } = NT.Utils;
  const W = NT.Config.width;

  // how each sort takes you in: px ahead, px behind; seconds to be sure of you close up, and at the far end; how many
  // times it'll catch sight of you before it's had enough, and comes to look where you're hiding (a guard doesn't need
  // telling three times); how fast it comes, px/s
  const EYES = {
    guard: { range: 150, back: 16, close: 0.2, far: 0.7, enough: 2, hurry: 76 },
    folk: { range: 84, back: 8, close: 0.48, far: 1.25, enough: 3, hurry: 48 },
    kid: { range: 76, back: 10, close: 0.38, far: 0.95, enough: 3, hurry: 56 },
  };
  const STARE = 0.34; // doubt enough to stop and look
  const FORGET = 0.32; // doubt lost a second, out of sight
  const GLIMPSE = 0.1; // seconds it has to have you in sight for that to be a time it's caught sight of you...
  const APART = 0.4; // ...and out of it, for the next one to be another
  const LET_GO = 16; // seconds without a sight of you, and it forgets one of them
  const WARY = 0.5; // how sure of you it stays, on its way over to look

  class Elf {
    /** opts: { x, facing, routine, eyes ('guard' | 'folk' | 'kid', or its own, as EYES), speed, back (on the far side of the street: true, or how far up the picture that puts it, px), blind } */
    constructor(play, id, opts) {
      this.play = play;
      this.id = id;
      this.guard = NT.ElfGuards.IDS.includes(id);
      this.rig = this.guard ? NT.ElfGuards.rig(id) : NT.ElfFolk.rig(id);
      const build = NT.Characters.BUILDS[this.rig.app.build] || NT.Characters.BUILDS.normal;
      this.height = build.groundY - build.headY + (this.rig.app.hat ? 5 : 2);
      this.x = opts.x;
      this.y = play.level.floor;
      this.facing = opts.facing || 1;
      this.start = { x: opts.x, facing: this.facing };
      this.routine = opts.routine || [{ anim: 'idle', t: [3, 5] }];
      this.eyes = typeof opts.eyes === 'object' ? opts.eyes : EYES[opts.eyes || (this.guard ? 'guard' : this.rig.app.build === 'kid' ? 'kid' : 'folk')];
      this.speed = opts.speed || (this.guard ? 34 : 24);
      this.back = !!opts.back; // (on the far side of the street - behind a stall, on the fountain's rim: you can't walk into it)
      this.high = !opts.back ? 0 : opts.back === true ? 4 : opts.back; // (...and further up the picture for it; a stallholder's stood up on something, to see over what they're selling)
      this.posted = !this.routine.some((s) => s.to !== undefined); // (it does what it does stood in one place: it goes back there)
      this.blind = !!opts.blind; // (never notices you)
      this.anim = 'idle';
      this.tick = rand(0, 90);
      this.rate = 1;
      this.reset();
    }

    /** Back where it started, doing what it does (after you've been caught: everything as it was). */
    reset() {
      this.away = false; // (not there at all, for now: gone home, or the state's got no use for it yet)
      this.x = this.start.x;
      this.y = this.play.level.floor;
      this.lift = this.high; // (how far up the picture it's drawn, just now)
      this.out = false; // (come out from behind its stall, into the street)
      this.over = false; // (drawn over you, and over what's in front of you: it's on top of you)
      this.facing = this.start.facing;
      this.step = 0;
      this.stepT = 0;
      this.stepLen = 0;
      this.target = null;
      this.lookT = 0;
      this.backT = 0; // (a guard looking back over its shoulder: seconds left of it)
      this.see = true;
      this.doubt = 0;
      this.seeing = false;
      this.lastSeen = null;
      this.times = 0; // times it's caught sight of you
      this.sightT = 0; // how long it's had you in sight, this time (and if that's been counted: counted)
      this.counted = false;
      this.unseenT = 9; // ...and how long since it had
      this.mode = 'job'; // 'job' | 'stare' | 'inspect' | 'back' | 'leave' | 'script'
      this.stareT = 0; // (staring: how long since it lost you)
      this.place = null; // (inspecting: where, the state's hidingPlace(); which side of it it's coming from, how far it's got)
      this.side = 1;
      this.stage = null; // 'go' | 'peer' | 'door' | 'about'
      this.stageT = 0;
      this.trail = false; // (inspecting, and it can see you: following you)
      this.turns = 0;
      this.script = false;
      this.walk = null; // (scripted) { x, speed, anim }
      this.bubble = null;
      this.mark = null;
      this.begin(0);
    }

    // --- what it does ----------------------------------------------------------------------------

    /** Start step i of its routine. */
    begin(i) {
      this.step = ((i % this.routine.length) + this.routine.length) % this.routine.length;
      const s = this.routine[this.step];
      this.stepT = 0;
      this.see = s.see !== false;
      if (s.to !== undefined) {
        this.target = Array.isArray(s.to) ? rand(s.to[0], s.to[1]) : s.to;
        this.stepLen = Infinity;
        this.facing = this.target >= this.x ? 1 : -1;
        this.setAnim(s.anim || 'walk');
      } else {
        this.target = null;
        this.stepLen = s.t ? rand(s.t[0], s.t[1]) : 2;
        if (s.face) this.facing = s.face;
        this.lookT = rand(0.6, 1.1);
        this.setAnim(s.anim || 'idle');
      }
    }

    setAnim(name, restart = false) {
      if (this.anim === name && !restart) return;
      this.anim = name;
      this.tick = 0;
    }

    /** The state's: put it in an animation (it's been taken over). (Not play(): this.play is the state.) */
    pose(name, restart = true) {
      this.setAnim(name, restart);
      this.rate = 1;
    }

    /** The state's: walk (or run) to x. Done when this.walk is null again. */
    walkTo(x, speed = this.speed, anim = 'walk') {
      this.walk = { x, speed, anim };
      this.facing = x >= this.x ? 1 : -1;
      this.setAnim(anim);
    }

    update(dt, watching) {
      if (this.away) return;
      this.tick += dt * 60 * this.rate;
      if (this.bubble) {
        this.bubble.t += dt;
        if (this.bubble.t > this.bubble.dur + 0.6) this.bubble = null;
      }
      if (this.mark) {
        this.mark.t += dt;
        if (this.mark.text === '!' && this.mark.t > 2.4) this.mark = null;
      }
      if (this.script) {
        this.updateWalk(dt);
        return;
      }
      if (this.mode === 'leave') {
        this.goHome(dt);
        return;
      }
      this.look(dt, watching);
      if (this.mode === 'stare') this.stare(dt);
      else if (this.mode === 'inspect') this.inspect(dt);
      else if (this.mode === 'back') this.goBack(dt);
      else if (this.mode === 'job') this.job(dt);
    }

    /** A scripted walk. */
    updateWalk(dt) {
      const w = this.walk;
      if (!w) return;
      this.x = approach(this.x, w.x, w.speed * dt);
      this.rate = clamp(w.speed / (w.anim === 'run' ? 90 : 30), 0.6, w.anim === 'run' ? 3 : 1.6);
      if (this.x === w.x) {
        this.walk = null;
        this.rate = 1;
        this.setAnim('idle');
      }
    }

    /** Its routine. */
    job(dt) {
      const s = this.routine[this.step];
      this.stepT += dt;
      if (this.target !== null) {
        // a guard looking back over its shoulder, mid-walk ("what was that?")
        if (this.backT > 0) {
          this.backT -= dt;
          this.setAnim('idle');
          if (this.backT <= 0) {
            this.facing = this.target >= this.x ? 1 : -1;
            this.setAnim(s.anim || 'walk');
          }
          return;
        }
        if (s.back && Math.random() < s.back * dt) {
          this.backT = rand(1, 1.6);
          this.facing = -this.facing;
          return;
        }
        const sp = s.speed || this.speed;
        this.x = approach(this.x, this.target, sp * dt);
        this.rate = clamp(sp / ((s.anim || 'walk') === 'run' ? 90 : 30), 0.5, 1.8);
        if (this.x === this.target) this.begin(this.step + 1);
        return;
      }
      this.rate = 1;
      if (s.look) {
        this.lookT -= dt;
        if (this.lookT <= 0) {
          this.facing = -this.facing;
          this.lookT = rand(0.7, 1.3);
        }
      }
      if (this.stepT >= this.stepLen) this.begin(this.step + 1);
    }

    // --- what it sees ------------------------------------------------------------------------------

    /** Can it see you? (Where you are, which way it's facing; you hidden or not.) */
    canSee(p, hidden) {
      if (this.blind || Math.abs(p.y - this.y) > 40) return false;
      const dx = p.x - this.x, ahead = dx * this.facing;
      if (hidden) return false;
      if (!this.see && this.mode === 'job') return false; // (eyes on what it's doing: you can slip right past behind it)
      return ahead > -this.eyes.back && ahead < this.eyes.range;
    }

    /**
     * Taking you in (or not): doubt up while it can see you, down while it can't - and how many times that's been.
     * watching: is anyone, just now? (Not while you're on your way in or out at a door, or anything else is going on.)
     */
    look(dt, watching) {
      const play = this.play, p = play.player, E = this.eyes;
      this.seeing = watching && this.canSee(p, play.hidden());
      if (!this.seeing) {
        this.unseenT += dt;
        if (this.unseenT > LET_GO && this.times > 0) {
          this.times--;
          this.unseenT -= LET_GO * 0.5;
        }
        if (this.mode !== 'inspect') this.doubt = Math.max(0, this.doubt - FORGET * dt);
        return;
      }
      const d = Math.abs(p.x - this.x) / E.range;
      this.doubt = Math.min(1, this.doubt + dt / lerp(E.close, E.far, clamp(d, 0, 1)));
      this.lastSeen = p.x;
      if (this.unseenT > APART) {
        this.sightT = 0;
        this.counted = false;
      }
      this.unseenT = 0;
      this.sightT += dt;
      if (!this.counted && this.sightT >= GLIMPSE) {
        this.counted = true;
        this.times = Math.min(E.enough, this.times + 1);
      }
      if (this.doubt >= 1) {
        this.found();
        return;
      }
      if ((this.mode === 'job' || this.mode === 'back') && (this.doubt >= STARE || (this.counted && this.times >= E.enough))) {
        this.mode = 'stare';
        this.stareT = 0;
        play.game.audio.play('elfHuh', { volume: 0.7 });
      }
    }

    /** Stopped dead, looking at where it saw you. Lost you: back to what it was doing - unless it's had enough of this, and then it's over to look. */
    stare(dt) {
      const p = this.play.player;
      this.rate = 1;
      if (this.seeing) {
        this.setAnim('idle');
        this.facing = p.x >= this.x ? 1 : -1;
        this.stareT = 0;
        return;
      }
      this.stareT += dt;
      if (this.stareT > 0.3) this.setAnim('wonder');
      if (this.times >= this.eyes.enough) {
        if (this.stareT > 0.6) this.comeToLook();
        return;
      }
      if (this.doubt <= 0.05 || this.stareT > 3) this.resume();
    }

    /** Had enough of it: off to look in the place you're hiding (or as near as it could tell). */
    comeToLook() {
      const place = this.lastSeen === null ? null : this.play.hidingPlace(this.lastSeen);
      this.times = 0; // (it's having its look: whatever comes of it, it starts again after)
      if (!place) {
        this.resume();
        return;
      }
      this.mode = 'inspect';
      this.lookIn(place);
      this.turns = 1;
      this.trail = false;
      this.play.comingToLook(this);
    }

    /** There, then: from the side it's on now. */
    lookIn(place) {
      this.place = place;
      this.side = this.x < place.x ? -1 : 1;
      this.stage = 'go';
      this.stageT = 0;
    }

    /**
     * On its way over, there, and looking: stood at the end of what you're behind, lent right over it - or at the door
     * of the house, pulling it open. If it sees you on the way, it's you it's after (dive into the next place in front
     * of it, and it'll look in there instead - once).
     */
    inspect(dt) {
      const play = this.play, p = play.player, P = this.place;
      this.doubt = Math.max(this.doubt, WARY);
      this.stageT += dt;
      if (this.stage === 'go') {
        if (this.seeing) {
          this.trail = true;
          if (Math.abs(p.x - this.x) > 20) this.stepTo(p.x, dt);
          else this.setAnim('idle');
          return;
        }
        if (this.trail) {
          this.trail = false;
          const next = play.hidingPlace(this.lastSeen);
          if (next && next.x !== P.x && this.turns-- > 0) this.lookIn(next);
          return;
        }
        if (!this.stepTo(P.x + this.side * P.reach, dt)) return;
        if (P.house && !play.pryOpen(P.house)) {
          this.setAnim('idle'); // (you're in the way of it, on your way in or out)
          return;
        }
        this.facing = -this.side;
        this.rate = 1;
        this.stage = P.house ? 'door' : 'peer';
        this.stageT = 0;
        this.setAnim(P.house ? 'tryDoor' : 'peer', true);
        return;
      }
      if (this.stage === 'peer' || this.stage === 'door') {
        if (this.stageT < (P.house ? 0.42 : 0.45)) return;
        if (play.hidingIn(P)) {
          this.found();
          return;
        }
        if (this.stageT < 1.3) return;
        if (P.house) play.pushShut(P.house);
        this.stage = 'about';
        this.stageT = 0;
        this.setAnim('idle');
        return;
      }
      // nobody. A look one way, the other way, a shrug
      const at = (t) => this.stageT > t && this.stageT - dt <= t;
      if (at(0.35) || at(1)) this.facing = -this.facing;
      if (at(1.6)) this.setAnim('shrug', true);
      if (this.stageT > 2.5) this.resume();
    }

    /** A step toward x, at the speed it comes to look at (from behind a stall: round the end of it first). True once it's there. */
    stepTo(x, dt) {
      const sp = this.eyes.hurry;
      let to = x;
      if (this.back && !this.out) {
        const s = this.play.level.stallAt(this.x);
        if (s) to = x < s.x ? s.x0 : s.x1;
        if (!s || Math.abs(this.x - to) < 1) {
          this.out = true;
          to = x;
        }
      }
      this.lift = approach(this.lift, this.out ? 0 : this.high, dt * 30);
      if (Math.abs(this.x - to) < 1) return to === x;
      this.facing = to >= this.x ? 1 : -1;
      this.x = approach(this.x, to, sp * dt);
      this.setAnim('walk');
      this.rate = clamp(sp / 30, 0.6, 2);
      return false;
    }

    /** Back to where it stands (round the end of its stall, and in behind it), and on with what it was doing. */
    goBack(dt) {
      const home = this.start.x, sp = this.eyes.hurry * 0.7;
      let to = home;
      if (this.back && this.out) {
        const s = this.play.level.stallAt(home);
        if (s) to = Math.abs(this.x - s.x0) < Math.abs(this.x - s.x1) ? s.x0 : s.x1;
        if (Math.abs(this.x - to) < 1) {
          this.out = false;
          to = home;
        }
      }
      this.lift = approach(this.lift, this.out ? 0 : this.high, dt * 30);
      if (Math.abs(this.x - to) < 1) {
        if (to !== home) return;
        this.x = home;
        this.lift = this.high;
        this.mode = 'job';
        this.begin(this.step);
        return;
      }
      this.facing = to >= this.x ? 1 : -1;
      this.x = approach(this.x, to, sp * dt);
      this.setAnim('walk');
      this.rate = clamp(sp / 30, 0.6, 1.6);
    }

    /** That's it for the day: off home (whatever it was doing, and whatever it made of you). */
    leave() {
      this.mode = 'leave';
      this.script = false;
      this.walk = null;
      this.mark = null;
      this.bubble = null;
      this.doubt = 0;
      this.times = 0;
      this.goHome(0);
    }

    /** Back down the street, out from behind its stall if it's behind one; gone, once it's off the screen. */
    goHome(dt) {
      const cam = this.play.camX, run = this.eyes === EYES.kid;
      if (this.x < cam - 40 || this.x > cam + W + 40) {
        this.away = true;
        return;
      }
      const s = this.back && !this.out ? this.play.level.stallAt(this.x) : null;
      if (s && this.x - s.x0 > 1) this.lift = this.high; // (along behind it, to the end)
      else {
        this.out = true;
        this.lift = approach(this.lift, 0, dt * 30);
      }
      const sp = run ? 96 : 58;
      this.facing = -1;
      this.x -= sp * dt;
      this.setAnim(run ? 'run' : 'walk');
      this.rate = clamp(sp / (run ? 90 : 30), 0.6, 1.9);
    }

    /** That's you: sure of it (or it's got you, down behind there). */
    found() {
      const p = this.play.player;
      this.doubt = 1;
      this.mode = 'script';
      this.script = true;
      this.rate = 1;
      this.mark = { text: '!', t: 0 };
      this.facing = p.x >= this.x ? 1 : -1;
      this.play.spotted(this);
    }

    /** Back to what it was doing: from where it is, if it goes about doing it; from where it stands, if it doesn't. */
    resume() {
      this.doubt = Math.min(this.doubt, 0.2);
      this.stage = null;
      this.place = null;
      this.rate = 1;
      if (this.posted && (this.out || Math.abs(this.x - this.start.x) > 1)) {
        this.mode = 'back';
        return;
      }
      this.mode = 'job';
      this.begin(this.step);
    }

    /** Is it behind the stalls (for drawing it in amongst them)? */
    get behind() {
      return this.back && !this.out;
    }

    // --- what it says --------------------------------------------------------------------------------

    /** A townsperson's say, over its head. */
    bark(text, dur) {
      this.bubble = { text, dur, t: 0 };
    }

    // --- drawing -----------------------------------------------------------------------------------

    /** The frame it's on. */
    frame() {
      return this.rig.frame(this.anim, this.rig.anim(this.anim).indexAt(this.tick), this.facing);
    }

    render(ctx, ox, oy) {
      if (this.away) return;
      this.rig.drawFrame(ctx, this.frame(), this.x + ox, this.y - Math.round(this.lift) + oy);
    }

    /** (Off the ground, coming down on you: its shadow on the street under it, bigger the nearer it is.) */
    renderShadow(ctx, ox, oy) {
      const floor = this.play.level.floor, up = floor - this.y;
      if (this.away || up < 3) return;
      const w = Math.round(clamp(26 - up * 0.2, 10, 26)), style = NT.Transitions.ditherStyle(ctx, clamp(0.62 - up * 0.004, 0.3, 0.62), '#1c1a20');
      if (!style) return;
      ctx.fillStyle = style;
      const x = Math.round(this.x + ox - w / 2), y = floor + oy;
      ctx.fillRect(x + 2, y - 2, w - 4, 1);
      ctx.fillRect(x, y - 1, w, 2);
      ctx.fillRect(x + 2, y + 1, w - 4, 1);
    }

    /** What it's looking at, on the ground ahead of it: faint - fainter still the less it's taking in. */
    renderSight(ctx, ox, oy) {
      if (this.script || this.blind || (!this.see && this.mode === 'job')) return;
      const x0 = this.x + ox, x1 = x0 + this.facing * this.eyes.range;
      if (Math.max(x0, x1) < 0 || Math.min(x0, x1) > W) return;
      const k = 0.12 + this.doubt * 0.3;
      const col = this.doubt >= STARE ? '#ffb05a' : '#fff4c0';
      const style = NT.Transitions.ditherStyle(ctx, k, col);
      if (!style || this.away) return;
      ctx.fillStyle = style;
      const y = Math.round(this.y + oy); // (along the street, where you are: the far side's folk too)
      const a = Math.round(Math.min(x0, x1)), w = Math.round(Math.abs(x1 - x0));
      ctx.fillRect(a, y - 1, w, 3);
    }

    /** How sure of you it is, a bar over its head. */
    renderSure(ctx, x, y, sure) {
      ctx.fillStyle = NT.UITheme.COLORS.ink;
      ctx.fillRect(x - 7, y - 1, 15, 4);
      ctx.fillStyle = '#4a4258';
      ctx.fillRect(x - 6, y, 13, 2);
      ctx.fillStyle = sure ? '#ff8a3a' : NT.UITheme.COLORS.gold;
      ctx.fillRect(x - 6, y, Math.max(1, Math.round(13 * this.doubt)), 2);
    }

    /** '?' (how sure it's getting, and how many times that's been), '?!' (coming to look) or '!' over its head; a townsperson's bubble. */
    renderOver(ctx, ox, oy) {
      const font = NT.Fonts.small, K = NT.UITheme.COLORS;
      const x = Math.round(this.x + ox), top = Math.round(this.y - this.height - 10 - Math.round(this.lift) + oy);
      if (x < -60 || x > W + 60 || this.away) return;
      if (this.mark && this.mark.text === '!') {
        const pop = Math.min(1, this.mark.t * 8);
        NT.Fonts.large.draw(ctx, '!', x, top - 10 - Math.round((1 - pop) * 4), { color: '#ff5a3a', align: 'center', outline: K.ink, outlineDiagonal: true });
      } else if (this.mode === 'inspect' && !this.script) {
        // (coming over: it hops as it comes, and there's no missing it)
        const hop = Math.round(Math.abs(Math.sin(this.tick * 0.09)) * 2);
        NT.Fonts.large.draw(ctx, '?!', x, top - 12 - hop, { color: '#ff8a3a', align: 'center', outline: K.ink, outlineDiagonal: true });
        this.renderSure(ctx, x, top + 4, true);
      } else if (!this.script && (this.doubt > 0.04 || this.times > 0)) {
        const sure = this.doubt >= STARE;
        if (this.doubt > 0.04) {
          font.draw(ctx, '?', x, top - 6, { color: sure ? '#ffb05a' : '#fff0b0', align: 'center', outline: K.ink });
          this.renderSure(ctx, x, top + 4, sure);
        }
        // a dot for each time it's caught sight of you, out of how many it'll stand for
        const n = this.eyes.enough, x0 = x - Math.floor((n * 4 - 1) / 2);
        for (let i = 0; i < n; i++) {
          ctx.fillStyle = K.ink;
          ctx.fillRect(x0 + i * 4 - 1, top + 7, 5, 4);
        }
        for (let i = 0; i < n; i++) {
          ctx.fillStyle = i < this.times ? (this.times >= n - 1 ? '#ff6a3a' : '#ffc24a') : '#4a4258';
          ctx.fillRect(x0 + i * 4, top + 8, 3, 2);
        }
      }
      if (this.bubble) {
        const B = this.bubble, shown = B.text.slice(0, Math.ceil(B.text.length * Math.min(1, B.t / Math.max(0.4, B.dur * 0.6))));
        const w = font.measure(B.text) + 8, pop = Math.min(1, B.t * 10);
        const bx = clamp(x - Math.round(w / 2), 2, W - w - 2), by = top - 30 + Math.round((1 - pop) * 4);
        ctx.fillStyle = K.ink;
        ctx.fillRect(bx - 1, by - 1, w + 2, 13);
        ctx.fillStyle = K.paper;
        ctx.fillRect(bx, by, w, 11);
        const tx = clamp(x, bx + 3, bx + w - 4);
        ctx.fillStyle = K.ink;
        ctx.fillRect(tx - 1, by + 11, 3, 2);
        ctx.fillRect(tx, by + 13, 1, 1);
        font.draw(ctx, shown, bx + 4, by + 2, { color: K.ink });
      }
    }
  }

  Elf.EYES = EYES;
  Elf.STARE = STARE;
  Elf.LET_GO = LET_GO;
  NT.Elf = Elf;
})(window.NT);
